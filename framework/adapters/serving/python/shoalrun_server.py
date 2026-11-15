#!/usr/bin/env python3
"""Dependency-free reference host for Shoalrun discovery and content bundles.

This demonstrates serving contracts, not authentication or a production deployment.
Open one audience's immutable bundles per instance. Hosts may embed Application
behind their own authorization and lifecycle. Discovery budgets conservatively
count UTF-8 bytes, never claiming parity with the Node cl100k_base tokenizer.
"""

import argparse
import base64
import hashlib
import json
import re
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit


MAX_BODY = 65536
MAX_FILE = 8_000_000
HEX = re.compile(r"^[a-f0-9]{64}$")
COORDINATES = ("product", "channel", "version", "language")


def encoded(value, *, canonical=False):
    return json.dumps(value, ensure_ascii=False, sort_keys=canonical,
                      separators=(",", ":"), allow_nan=False).encode("utf-8")


def sha256(value):
    return hashlib.sha256(value).hexdigest()


def parse_json(value):
    def unique(pairs):
        result = {}
        for key, item in pairs:
            if key in result:
                raise ValueError("Duplicate JSON key")
            result[key] = item
        return result
    return json.loads(value.decode("utf-8", errors="strict"), object_pairs_hook=unique,
                      parse_constant=lambda _: (_ for _ in ()).throw(ValueError("Nonfinite JSON")))


def publication(value):
    if (not isinstance(value, dict) or set(value) - set(COORDINATES)
            or any(not isinstance(value.get(key), str)
                   or not re.fullmatch(r"[A-Za-z0-9._-]{1,128}", value[key]) for key in COORDINATES[1:])
            or "product" in value and (not isinstance(value["product"], str)
                                      or not re.fullmatch(r"[A-Za-z0-9._-]{1,128}", value["product"]))):
        raise ValueError("Invalid publication")
    return value


def safe_path(value):
    if (not isinstance(value, str) or not value or value.startswith("/")
            or re.search(r"[\\\x00-\x1f\x7f:%?#]", value)
            or any(part in ("", ".", "..") for part in value.split("/"))):
        raise ValueError("Invalid inventory path")
    return value


def fields(value, allowed, required=None):
    if (not isinstance(value, dict) or set(value) - set(allowed)
            or set(required if required is not None else allowed) - set(value)):
        raise ValueError("Unknown or missing manifest fields")


def route(value):
    if (not isinstance(value, str) or not value.startswith("/") or value.startswith("//")
            or re.search(r"[\\\x00-\x1f]", value)):
        raise ValueError("Invalid document URL")
    return value


class Bundle:
    """Bounded, verified inventory reader. Unlisted sibling files are inaccessible."""

    def __init__(self, directory, filename):
        self.root = Path(directory).resolve(strict=True)
        self.manifest = parse_json(self._read_path(filename))
        if not isinstance(self.manifest, dict):
            raise ValueError("Manifest must be an object")
        self.files = {}

    def _read_path(self, name):
        safe_path(name)
        resolved = (self.root / name).resolve(strict=True)
        if not resolved.is_relative_to(self.root) or not resolved.is_file():
            raise ValueError("File escapes bundle")
        with resolved.open("rb") as source:
            data = source.read(MAX_FILE + 1)
        if len(data) > MAX_FILE:
            raise ValueError("Bundle file exceeds limit")
        return data

    def register(self, name, descriptor):
        safe_path(name)
        if (not isinstance(descriptor, dict)
                or type(descriptor.get("bytes")) is not int
                or not 0 <= descriptor["bytes"] <= MAX_FILE
                or not isinstance(descriptor.get("digest"), str)
                or not HEX.fullmatch(descriptor["digest"])):
            raise ValueError("Invalid file descriptor")
        self.files[name] = descriptor
        self.read(name)

    def read(self, name):
        descriptor = self.files.get(name)
        if descriptor is None:
            raise ValueError("File is not in bundle inventory")
        data = self._read_path(name)
        if len(data) != descriptor["bytes"] or sha256(data) != descriptor["digest"]:
            raise ValueError("Bundle bytes changed; open a new verified revision")
        return data

    def descriptor(self, value):
        if not isinstance(value, dict) or value.get("path") not in self.files:
            raise ValueError("Representation is not inventoried")
        actual = self.files[value["path"]]
        if any(value.get(key) != actual[key] for key in ("bytes", "digest")):
            raise ValueError("Representation inventory mismatch")
        if actual.get("mediaType") and value.get("mediaType") != actual["mediaType"]:
            raise ValueError("Representation media type mismatch")
        return value


class DiscoverySource(Bundle):
    def __init__(self, directory):
        super().__init__(directory, "discovery.json")
        manifest = self.manifest
        fields(manifest, ("schemaVersion", "kind", "publication", "revision", "documents", "files", "search", "capabilities", "native"),
               ("schemaVersion", "kind", "publication", "revision", "documents", "files", "search", "capabilities"))
        if type(manifest.get("schemaVersion")) is not int or manifest["schemaVersion"] != 1 or manifest.get("kind") != "shoalrun-discovery":
            raise ValueError("Unsupported discovery schema")
        self.publication = publication(manifest.get("publication"))
        self.revision = manifest.get("revision")
        body = {key: value for key, value in manifest.items() if key != "revision"}
        if not isinstance(self.revision, str) or sha256(encoded(body, canonical=True)) != self.revision:
            raise ValueError("Discovery revision mismatch")
        if manifest.get("capabilities") != {"contextualSections": True, "search": "portable-lexical-v1"}:
            raise ValueError("Unsupported discovery capabilities")
        if not isinstance(manifest.get("files"), dict) or not manifest["files"] or len(manifest["files"]) > 100_000:
            raise ValueError("Invalid discovery inventory")
        for name, descriptor in manifest["files"].items():
            fields(descriptor, ("bytes", "digest", "mediaType"))
            if name == "discovery.json" or descriptor["mediaType"] not in ("application/json", "text/markdown"):
                raise ValueError("Invalid discovery file media type or path")
            self.register(name, descriptor)
            self.read(name).decode("utf-8", errors="strict")
        self.documents = {}
        if not isinstance(manifest.get("documents"), list) or not manifest["documents"] or len(manifest["documents"]) > 10_000:
            raise ValueError("Invalid discovery documents")
        for document in manifest["documents"]:
            fields(document, ("id", "title", "summary", "url", "markdownUrl", "markdown", "sections"))
            if (not isinstance(document, dict) or not isinstance(document.get("id"), str)
                    or not document["id"] or len(document["id"]) > 256 or document["id"] in self.documents
                    or any(not isinstance(document.get(key), str) for key in ("title", "summary", "url", "markdownUrl"))):
                raise ValueError("Invalid or duplicate discovery document")
            if not document["title"]:
                raise ValueError("Empty document title")
            route(document["url"])
            self._markdown(document.get("markdown"), document["markdownUrl"])
            sections = document.get("sections")
            if not isinstance(sections, list):
                raise ValueError("Invalid sections")
            seen = set()
            for section in sections:
                fields(section, ("id", "title", "markdownUrl", "markdown", "parentDigest", "standalone"))
                if (not isinstance(section, dict) or not isinstance(section.get("id"), str)
                        or not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,511}", section["id"]) or section["id"] in seen
                        or not isinstance(section.get("title"), str) or not section["title"]
                        or not isinstance(section.get("markdownUrl"), str)
                        or type(section.get("standalone")) is not bool
                        or section.get("parentDigest") != document["markdown"]["digest"]):
                    raise ValueError("Invalid contextual section")
                seen.add(section["id"])
                self._markdown(section.get("markdown"), section["markdownUrl"])
            self.documents[document["id"]] = document
        search = manifest.get("search", {})
        fields(search, ("format", "path"))
        if search.get("format") != "shoalrun-search-documents-v1":
            raise ValueError("Unsupported portable search format")
        feed = parse_json(self.read(search.get("path")))
        if self.files[search["path"]]["mediaType"] != "application/json":
            raise ValueError("Search feed is not JSON")
        fields(feed, ("schemaVersion", "documents"))
        if type(feed.get("schemaVersion")) is not int or feed["schemaVersion"] != 1 or not isinstance(feed.get("documents"), list):
            raise ValueError("Invalid search feed")
        self.search_documents = {}
        for index, document in enumerate(feed["documents"]):
            fields(document, ("id", "title", "summary", "url", "markdownUrl", "text"))
            if (not isinstance(document, dict) or document.get("id") not in self.documents
                    or document["id"] in self.search_documents
                    or any(not isinstance(document.get(key), str) for key in ("title", "summary", "url", "markdownUrl", "text"))):
                raise ValueError("Search feed escapes document inventory")
            original = self.documents[document["id"]]
            if (index >= len(manifest["documents"]) or document["id"] != manifest["documents"][index]["id"]
                    or any(document[key] != original[key] for key in ("title", "summary", "url", "markdownUrl"))
                    or document["text"] != self.read(original["markdown"]["path"]).decode("utf-8", errors="strict")):
                raise ValueError("Search metadata mismatch")
            self.search_documents[document["id"]] = document
        if set(self.search_documents) != set(self.documents):
            raise ValueError("Search feed does not cover the corpus")
        if "native" in manifest:
            native = manifest["native"]
            fields(native, ("format", "documents", "searchIndex", "searchTerms"), ("format", "documents", "searchIndex"))
            if (native["format"] != "shoalrun-node-index-v1" or native["documents"] != "documents.json"
                    or native["searchIndex"] != "search-index.json"
                    or "searchTerms" in native and native["searchTerms"] != "search-terms.json"
                    or any(self.files.get(native[key], {}).get("mediaType") != "application/json"
                           for key in ("documents", "searchIndex", "searchTerms") if key in native)):
                raise ValueError("Invalid optional native index declaration")

    def _markdown(self, descriptor, url):
        fields(descriptor, ("path", "bytes", "digest", "mediaType"))
        self.descriptor(descriptor)
        route(url)
        if (descriptor.get("mediaType") != "text/markdown" or descriptor["path"] != url[1:]
                or not descriptor["path"].endswith(".md") or type(descriptor["bytes"]) is not int):
            raise ValueError("Invalid Markdown media type")
        self.read(descriptor["path"]).decode("utf-8", errors="strict")

    def scope(self, arguments):
        for key in COORDINATES:
            if key in arguments and arguments[key] != self.publication.get(key):
                raise ToolError("invalid_input", "This endpoint serves a different publication")

    def tool(self, name, arguments):
        self.scope(arguments)
        max_tokens = arguments.get("maxTokens", 2048 if name == "get_publications" else 4096)
        if type(max_tokens) is not int or not 256 <= max_tokens <= 100_000:
            raise ToolError("invalid_input", "maxTokens must be an integer from 256 to 100000")
        common = {"status": "ok", "publication": self.publication, "revision": self.revision}
        if name == "get_publications":
            limit = integer(arguments, "limit", 20, 1, 100)
            offset = integer(arguments, "offset", 0, 0, 2**53 - 1)
            values = [self.publication][offset:offset + limit]
            result = {"status": "ok", "total": 1, "offset": offset, "publications": values}
        elif name == "search_docs":
            query = arguments.get("query")
            if not isinstance(query, str) or not query.strip() or len(query) > 8192:
                raise ToolError("invalid_input", "query must be nonempty text of at most 8192 characters")
            limit = integer(arguments, "limit", 8, 1, 100)
            terms = set(re.findall(r"\w+", query.casefold()))
            ranked = []
            for doc in self.search_documents.values():
                words = set(re.findall(r"\w+", " ".join(doc[key] for key in ("title", "summary", "text")).casefold()))
                coverage = len(terms & words)
                if coverage and coverage == len(terms):
                    score = coverage + sum(term in doc["title"].casefold() for term in terms)
                    ranked.append((score, doc["id"], doc))
            ranked.sort(key=lambda item: (-item[0], item[1]))
            matches = [{"id": doc["id"], "title": doc["title"], "summary": doc["summary"],
                        "url": doc["url"], "markdownUrl": doc["markdownUrl"], "publication": self.publication,
                        "read": {"tool": "get_page", "arguments": {"id": doc["id"], **self.publication}}}
                       for _, _, doc in ranked[:limit]]
            result = {**common, "query": query, "total": len(ranked), "results": matches,
                      "searchProfile": "portable-lexical-v1"}
        else:
            document = self.documents.get(arguments.get("id"))
            if document is None:
                raise ToolError("unknown_page", "Unknown page in this corpus")
            result = {**common, "id": document["id"], "title": document["title"],
                      "url": document["url"], "markdownUrl": document["markdownUrl"]}
            if name == "get_outline":
                result["sections"] = [{key: section[key] for key in ("id", "title", "markdownUrl", "parentDigest", "standalone")}
                                      for section in document["sections"]]
            elif name == "get_page":
                result["content"] = self.read(document["markdown"]["path"]).decode("utf-8", errors="strict")
            elif name == "get_section":
                section = next((item for item in document["sections"] if item["id"] == arguments.get("section")), None)
                if section is None:
                    raise ToolError("unknown_section", "Unknown section in this corpus")
                result["section"] = {key: section[key] for key in ("id", "title", "markdownUrl", "parentDigest", "standalone")}
                result["content"] = self.read(section["markdown"]["path"]).decode("utf-8", errors="strict")
            else:
                raise ToolError("invalid_input", "Unknown documentation tool")
        return budget(result, max_tokens)


class ToolError(Exception):
    def __init__(self, code, message):
        super().__init__(message)
        self.code = code


def integer(arguments, key, default, minimum, maximum):
    value = arguments.get(key, default)
    if type(value) is not int or not minimum <= value <= maximum:
        raise ToolError("invalid_input", f"{key} must be an integer from {minimum} to {maximum}")
    return value


def budget(result, maximum):
    result["budget"] = {"maxTokens": maximum, "encoding": "utf8-bytes-upper-bound", "tokens": maximum, "truncated": False}
    # Use a fixed point so the reported size includes its own decimal digits.
    for _ in range(8):
        count = len(encoded(result))
        if count == result["budget"]["tokens"]:
            break
        result["budget"]["tokens"] = count
    if result["budget"]["tokens"] > maximum:
        # No Markdown slicing: contextual sections and pages remain complete.
        raise ToolError("invalid_input", "Result exceeds conservative UTF-8 budget; increase maxTokens")
    return result


def tool_schemas():
    coordinates = {key: {"type": "string"} for key in COORDINATES}
    common = {**coordinates, "maxTokens": {"type": "integer", "minimum": 256, "maximum": 100000}}
    specifications = [
        ("get_publications", "List the publication served by this corpus.", {"limit": {"type": "integer", "minimum": 1, "maximum": 100}, "offset": {"type": "integer", "minimum": 0}}, []),
        ("search_docs", "Search this corpus using portable lexical search, then follow read.tool and read.arguments.", {"query": {"type": "string"}, "limit": {"type": "integer", "minimum": 1, "maximum": 100}}, ["query"]),
        ("get_page", "Read a complete Markdown page within the fixed publication.", {"id": {"type": "string"}}, ["id"]),
        ("get_outline", "List the page's contextual sections.", {"id": {"type": "string"}}, ["id"]),
        ("get_section", "Read a complete section including its compiled parent context.", {"id": {"type": "string"}, "section": {"type": "string"}}, ["id", "section"]),
    ]
    return [{"name": name, "description": description,
             "inputSchema": {"type": "object", "properties": {**common, **extra}, "required": required, "additionalProperties": False},
             "annotations": {"readOnlyHint": True, "destructiveHint": False, "idempotentHint": True, "openWorldHint": False}}
            for name, description, extra, required in specifications]


class McpServer:
    def __init__(self, source):
        self.source = source
        self.tools = {item["name"]: item for item in tool_schemas()}

    def call(self, name, arguments):
        schema = self.tools.get(name)
        if schema is None:
            raise ToolError("invalid_input", "Unknown documentation tool")
        rules = schema["inputSchema"]
        if not isinstance(arguments, dict) or set(arguments) - set(rules["properties"]) or any(key not in arguments for key in rules["required"]):
            raise ToolError("invalid_input", "Unknown or missing tool arguments")
        for key, value in arguments.items():
            kind = rules["properties"][key]["type"]
            if kind == "string" and not isinstance(value, str) or kind == "integer" and type(value) is not int:
                raise ToolError("invalid_input", "Invalid tool argument type")
        return self.source.tool(name, arguments)

    def handle(self, message):
        if (not isinstance(message, dict) or message.get("jsonrpc") != "2.0"
                or not isinstance(message.get("method"), str)
                or "id" in message and (type(message["id"]) not in (int, str))):
            return {"jsonrpc": "2.0", "id": None, "error": {"code": -32600, "message": "Invalid Request"}}
        if "id" not in message:
            return None
        response = {"jsonrpc": "2.0", "id": message["id"]}
        method = message["method"]
        params = message.get("params", {})
        if not isinstance(params, dict):
            return {**response, "error": {"code": -32602, "message": "Invalid params"}}
        if method == "initialize":
            requested = params.get("protocolVersion")
            version = requested if requested in ("2024-11-05", "2025-03-26", "2025-06-18", "2025-11-25") else "2025-03-26"
            return {**response, "result": {"protocolVersion": version, "capabilities": {"tools": {}},
                                          "serverInfo": {"name": "shoalrun-python-reference", "version": "1.0.0"},
                                          "instructions": "Read-only fixed-corpus discovery; search uses portable lexical ranking and budgets count UTF-8 bytes conservatively."}}
        if method == "ping":
            return {**response, "result": {}}
        if method == "tools/list":
            return {**response, "result": {"tools": list(self.tools.values())}}
        if method != "tools/call":
            return {**response, "error": {"code": -32601, "message": "Method not found"}}
        try:
            result = self.call(params.get("name"), params.get("arguments", {}))
            return {**response, "result": {"content": [{"type": "text", "text": encoded(result).decode("utf-8")}], "structuredContent": result}}
        except ToolError as error:
            result = {"status": "error", "error": {"code": error.code, "message": str(error)}}
        except (ValueError, OSError, KeyError, TypeError):
            result = {"status": "error", "error": {"code": "internal_error", "message": "Corpus could not be read; reopen a verified bundle"}}
        return {**response, "result": {"isError": True, "content": [{"type": "text", "text": encoded(result).decode("utf-8")}], "structuredContent": result}}


def content_key(ref):
    kind = ref.get("kind")
    if kind == "page" and set(ref) == {"kind", "documentId"}:
        values = [kind, ref["documentId"]]
    elif kind == "section" and set(ref) == {"kind", "documentId", "sectionId"}:
        values = [kind, ref["documentId"], ref["sectionId"]]
    elif kind == "snippet" and set(ref) == {"kind", "id"}:
        values = [kind, ref["id"]]
    else:
        raise ValueError("Invalid content reference")
    if any(not isinstance(value, str) or not value for value in values):
        raise ValueError("Invalid content identity")
    return "k_" + base64.urlsafe_b64encode(encoded(values)).rstrip(b"=").decode("ascii")


class ContentSource(Bundle):
    def __init__(self, directory):
        super().__init__(directory, "manifest.json")
        manifest = self.manifest
        if (type(manifest.get("schemaVersion")) is not int or manifest["schemaVersion"] not in (1, 2) or manifest.get("kind") != "shoalrun-content-export"
                or manifest.get("review", {}).get("status") != "ok"):
            raise ValueError("Unsupported or unreviewed content manifest")
        self.publication = publication(manifest.get("publication"))
        if manifest["schemaVersion"] == 1 and "product" in self.publication:
            raise ValueError("Product content requires schema 2")
        if manifest["schemaVersion"] == 2 and "product" not in self.publication:
            raise ValueError("Content schema 2 requires product")
        self.revision = manifest.get("digest")
        # Existing content manifests use insertion-order JSON.stringify, not
        # discovery's canonical-key digest. Python preserves decoded key order.
        body = {key: value for key, value in manifest.items() if key != "digest"}
        if not isinstance(self.revision, str) or sha256(encoded(body)) != self.revision:
            raise ValueError("Content manifest digest mismatch")
        self.public_base = manifest.get("publicBase")
        if (not isinstance(self.public_base, str) or not self.public_base.startswith("/")
                or self.public_base.startswith("//") or not self.public_base.endswith("/")):
            raise ValueError("Content mount must be an absolute path ending in slash")
        if self.public_base != "/":
            safe_path(self.public_base[1:-1])
        inventory = manifest.get("files")
        if not isinstance(inventory, list) or len(inventory) > 100_000:
            raise ValueError("Invalid content inventory")
        for descriptor in inventory:
            name = descriptor.get("path")
            if name in self.files or not re.fullmatch(r"(?:NOTICES\.txt|(?:content|assets)/[A-Za-z0-9_.\-/]+)", name or ""):
                raise ValueError("Invalid or duplicate content file")
            self.register(name, descriptor)
        self.asset_types = {}
        for asset in manifest.get("assets", []):
            self.descriptor(asset)
            if (not asset["path"].startswith("assets/") or not isinstance(asset.get("mediaType"), str)
                    or not re.fullmatch(r"[A-Za-z0-9!#$&^_.+\-]+/[A-Za-z0-9!#$&^_.+\-]+", asset["mediaType"])):
                raise ValueError("Invalid asset")
            self.asset_types[asset["path"]] = asset["mediaType"]
        self.resources = {}
        resources = manifest.get("resources")
        if not isinstance(resources, list) or len(resources) > 10_000:
            raise ValueError("Invalid content resources")
        for resource in resources:
            if resource.get("publication") != self.publication:
                raise ValueError("Resource belongs to a different publication")
            key = content_key(resource.get("ref", {}))
            if key in self.resources or not isinstance(resource.get("title"), str) or not isinstance(resource.get("summary"), str):
                raise ValueError("Invalid or duplicate resource")
            for format_, descriptor in resource.get("representations", {}).items():
                self.descriptor(descriptor)
                if (format_ not in ("html", "markdown") or descriptor.get("mediaType") != {"html": "text/html", "markdown": "text/markdown"}[format_]
                        or not descriptor["path"].startswith("content/")):
                    raise ValueError("Invalid content representation")
                self.read(descriptor["path"]).decode("utf-8", errors="strict")
                self.asset_types[descriptor["path"]] = descriptor["mediaType"]
            if not resource.get("representations") or any(asset not in self.asset_types for asset in resource.get("assets", [])):
                raise ValueError("Missing resource assets or representations")
            self.resources[key] = resource
        self.resources = dict(sorted(self.resources.items()))

    def rest(self, method, path, query, headers):
        def error(status, code, message):
            return response(status, {"error": {"code": code, "message": message}}, head=method == "HEAD")
        if method not in ("GET", "HEAD"):
            return error(405, "method_not_allowed", "Use GET or HEAD")
        if set(query) - set(COORDINATES) - {"revision"} or any(len(values) != 1 for values in query.values()):
            return error(400, "invalid_request", "Unknown or repeated query parameter")
        selected = {key: query[key][0] for key in COORDINATES if key in query}
        try:
            publication(selected)
        except ValueError:
            return error(400, "invalid_request", "Exact publication is required")
        if selected != self.publication:
            return error(404, "not_found", "Publication not found")
        prefix = "/content/v1/resources"
        if path != prefix and not path.startswith(prefix + "/"):
            return error(404, "not_found", "Unknown content route")
        parts = path[len(prefix):].split("/")[1:]
        if parts and (len(parts) not in (1, 3) or len(parts) == 3 and parts[1] != "representations"):
            return error(404, "not_found", "Unknown content route")
        revision = query.get("revision", [None])[0]
        if revision is not None and not HEX.fullmatch(revision) or parts and revision is None:
            return error(400, "invalid_request", "A valid revision is required")
        if revision is not None and revision != self.revision:
            return error(409, "stale_revision", "Requested revision is unavailable")
        resource = self.resources.get(parts[0]) if parts else None
        if parts and resource is None:
            return error(404, "not_found", "Resource not found")
        common = {"schemaVersion": self.manifest["schemaVersion"], "revision": self.revision, "publication": self.publication}
        if not parts:
            data = encoded({**common, "resources": [{"key": key, "resource": resource} for key, resource in self.resources.items()]})
            media = "application/json"
        elif len(parts) == 1:
            data = encoded({**common, "key": parts[0], "resource": resource})
            media = "application/json"
        else:
            descriptor = resource["representations"].get(parts[2])
            if descriptor is None:
                return error(406, "unsupported_format", "Representation unavailable")
            try:
                data = self.read(descriptor["path"])
            except (ValueError, OSError):
                return error(409, "stale_revision", "Requested revision bytes changed")
            media = descriptor["mediaType"]
        return bytes_response(200, data, media, head=method == "HEAD", conditional=headers.get("if-none-match"))

    def static(self, method, path, headers):
        if method not in ("GET", "HEAD"):
            return response(405, {"error": "Use GET or HEAD"})
        if not path.startswith(self.public_base):
            return response(404, {"error": "Not found"})
        name = path[len(self.public_base):]
        if name == "manifest.json":
            return bytes_response(200, encoded(self.manifest), "application/json", head=method == "HEAD", conditional=headers.get("if-none-match"))
        if name not in self.files:
            return response(404, {"error": "Not found"})
        try:
            data = self.read(name)
        except (ValueError, OSError):
            return response(409, {"error": "Bundle revision changed"})
        return bytes_response(200, data, self.asset_types.get(name, "text/plain"), head=method == "HEAD", conditional=headers.get("if-none-match"))


def bytes_response(status, data, media_type, *, head=False, conditional=None):
    tag = '"sha256-' + sha256(data) + '"'
    headers = {"Content-Type": media_type + ("; charset=utf-8" if media_type.startswith("text/") or media_type == "application/json" else ""),
               "Content-Length": str(len(data)), "Cache-Control": "no-store", "ETag": tag,
               "X-Content-Type-Options": "nosniff"}
    if conditional and any(value.strip().removeprefix("W/") in (tag, "*") for value in conditional.split(",")):
        headers.pop("Content-Length")
        return 304, headers, b""
    return status, headers, b"" if head else data


def response(status, value, *, head=False):
    return bytes_response(status, encoded(value), "application/json", head=head)


class Application:
    """Embed behind your host's authorization. No caller-controlled roots or audiences."""

    def __init__(self, discovery=None, content=None, allowed_hosts=None, allowed_origins=None):
        if discovery is None and content is None:
            raise ValueError("At least one source is required")
        if discovery and content and discovery.publication != content.publication:
            raise ValueError("Discovery and content publications must match")
        self.mcp = McpServer(discovery) if discovery else None
        self.content = content
        self.allowed_hosts = set(allowed_hosts if allowed_hosts is not None else ("127.0.0.1", "localhost", "::1"))
        self.allowed_origins = set(allowed_origins or ())

    def handle(self, method, target, headers=None, body=b""):
        headers = {key.lower(): value for key, value in (headers or {}).items()}
        try:
            authority = urlsplit("http://" + headers.get("host", ""))
            host = authority.hostname
            if authority.username or authority.password or authority.path or authority.query or authority.fragment:
                raise ValueError("Invalid Host authority")
            # Accessing port validates an explicitly supplied numeric port.
            authority.port
        except ValueError:
            return response(403, {"error": "Host not allowed"})
        if host not in self.allowed_hosts:
            return response(403, {"error": "Host not allowed"})
        origin = headers.get("origin")
        if origin and origin not in self.allowed_origins:
            return response(403, {"error": "Origin not allowed"})
        url = urlsplit(target)
        if any(char in url.path for char in ("%", "\\", "\x00")) or any(part in (".", "..") for part in url.path.split("/")):
            return response(400, {"error": "Invalid path"})
        if url.scheme or url.netloc:
            return response(400, {"error": "Use an origin-relative request target"})
        cors = {"Access-Control-Allow-Origin": origin, "Vary": "Origin"} if origin else {}
        result = self._handle(method, url, headers, body)
        return result[0], {**result[1], **cors}, result[2]

    def _handle(self, method, url, headers, body):
        if method == "OPTIONS":
            return 204, {"Cache-Control": "no-store", "Access-Control-Allow-Methods": "GET, HEAD, POST, OPTIONS",
                         "Access-Control-Allow-Headers": "Content-Type, Accept, MCP-Protocol-Version"}, b""
        if url.path == "/mcp" and self.mcp:
            if method != "POST":
                return 405, {"Allow": "POST, OPTIONS", "Cache-Control": "no-store"}, b""
            if url.query:
                return response(400, {"error": "MCP does not accept query parameters"})
            if len(body) > MAX_BODY:
                return response(413, {"error": "MCP request too large"})
            if headers.get("content-type", "").split(";", 1)[0].strip().lower() != "application/json":
                return response(415, {"error": "Use application/json"})
            try:
                result = self.mcp.handle(parse_json(body))
            except (ValueError, UnicodeError):
                return response(400, {"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "Parse error"}})
            return (202, {"Cache-Control": "no-store"}, b"") if result is None else response(200, result)
        if self.content and (url.path == "/content/v1" or url.path.startswith("/content/v1/")):
            return self.content.rest(method, url.path, parse_qs(url.query, keep_blank_values=True), headers)
        if self.content:
            return self.content.static(method, url.path, headers)
        return response(404, {"error": "Not found"})


def serve_http(application, host="127.0.0.1", port=8776):
    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def serve(self):
            self.connection.settimeout(15)
            if self.headers.get("Transfer-Encoding"):
                self.close_connection = True
                status, headers, body = response(400, {"error": "Chunked requests are not supported by this reference listener"})
            else:
                try:
                    length = int(self.headers.get("Content-Length", "0"))
                    if length < 0 or length > MAX_BODY:
                        raise ValueError()
                except ValueError:
                    self.close_connection = True
                    status, headers, body = response(413, {"error": "Request body limit exceeded"})
                else:
                    try:
                        payload = self.rfile.read(length)
                        if len(payload) != length:
                            raise ValueError()
                        status, headers, body = application.handle(self.command, self.path, dict(self.headers), payload)
                    except (ValueError, OSError, TimeoutError):
                        self.close_connection = True
                        status, headers, body = response(400, {"error": "Request could not be processed"})
            self.send_response(status)
            headers.setdefault("Content-Length", str(len(body)))
            for name, value in headers.items():
                self.send_header(name, value)
            self.end_headers()
            if self.command != "HEAD":
                self.wfile.write(body)

        do_GET = do_HEAD = do_POST = do_OPTIONS = do_DELETE = do_PUT = serve

        def log_message(self, format_, *args):
            # Deliberately omit paths, queries, headers, and bodies from logs.
            pass

    server = ThreadingHTTPServer((host, port), Handler)
    print("Serving Shoalrun reference host on http://%s:%d" % server.server_address[:2], file=sys.stderr, flush=True)
    return server


def serve_stdio(server, source=None, target=None):
    source = source or sys.stdin.buffer
    target = target or sys.stdout.buffer
    while True:
        line = source.readline(MAX_BODY + 1)
        if not line:
            return
        if len(line) > MAX_BODY:
            result = {"jsonrpc": "2.0", "id": None, "error": {"code": -32600, "message": "Request body limit exceeded"}}
            target.write(encoded(result) + b"\n")
            target.flush()
            return
        try:
            result = server.handle(parse_json(line))
        except (ValueError, UnicodeError):
            result = {"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "Parse error"}}
        if result is not None:
            target.write(encoded(result) + b"\n")
            target.flush()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--discovery", help="Directory containing discovery.json")
    parser.add_argument("--content", help="Directory containing content manifest.json")
    parser.add_argument("--stdio", action="store_true", help="Serve discovery MCP on stdin/stdout instead of HTTP")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8776)
    parser.add_argument("--allowed-host", action="append")
    parser.add_argument("--allowed-origin", action="append")
    args = parser.parse_args()
    if not args.discovery and not args.content or args.stdio and not args.discovery:
        parser.error("Supply --discovery or --content; --stdio requires --discovery")
    discovery = DiscoverySource(args.discovery) if args.discovery else None
    content = ContentSource(args.content) if args.content else None
    if args.stdio:
        serve_stdio(McpServer(discovery))
    else:
        application = Application(discovery, content, args.allowed_host, args.allowed_origin)
        with serve_http(application, args.host, args.port) as server:
            try:
                server.serve_forever()
            except KeyboardInterrupt:
                pass


if __name__ == "__main__":
    main()
