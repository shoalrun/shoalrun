"""Offline conformance and negative cases for the dependency-free reference host."""

import io
import copy
import json
from pathlib import Path
import tempfile
import unittest

from shoalrun_server import (Application, ContentSource, DiscoverySource, McpServer,
                             ToolError, budget, content_key, encoded, serve_stdio, sha256)


PUBLICATION = {"channel": "production", "version": "current", "language": "en"}


def write_discovery(root, internal=False):
    content = "# Billing\n\nShared setup.\n\n## Refunds\n\nRefund instructions.\n"
    if internal:
        content += "\nCompany Internal Canary\n"
    section = "# Billing\n\nShared setup.\n\n## Refunds\n\nRefund instructions.\n"
    payloads = {"billing.md": content.encode(), "billing/refunds.md": section.encode()}
    feed = {"schemaVersion": 1, "documents": [{"id": "guide.billing", "title": "Billing", "summary": "Billing help",
                                             "url": "/billing", "markdownUrl": "/billing.md", "text": content}]}
    payloads["search-documents.json"] = encoded(feed)
    descriptors = {}
    for name, data in payloads.items():
        (root / name).parent.mkdir(parents=True, exist_ok=True)
        (root / name).write_bytes(data)
        descriptors[name] = {"bytes": len(data), "digest": sha256(data),
                             "mediaType": "application/json" if name.endswith(".json") else "text/markdown"}
    markdown = lambda name: {"path": name, **descriptors[name]}
    document = {"id": "guide.billing", "title": "Billing", "summary": "Billing help", "url": "/billing", "markdownUrl": "/billing.md",
                "markdown": markdown("billing.md"), "sections": [{"id": "refunds", "title": "Refunds", "markdownUrl": "/billing/refunds.md",
                "markdown": markdown("billing/refunds.md"), "parentDigest": descriptors["billing.md"]["digest"], "standalone": True}]}
    manifest = {"schemaVersion": 1, "kind": "shoalrun-discovery", "publication": dict(PUBLICATION),
                "documents": [document], "files": descriptors,
                "search": {"format": "shoalrun-search-documents-v1", "path": "search-documents.json"},
                "capabilities": {"contextualSections": True, "search": "portable-lexical-v1"}}
    manifest["revision"] = sha256(encoded(manifest, canonical=True))
    (root / "discovery.json").write_bytes(encoded(manifest))
    return manifest


def write_content(root):
    html = b'<h2 id="refunds">Refunds</h2><p>Shared help.</p>'
    asset = b'<svg xmlns="http://www.w3.org/2000/svg"/>'
    files = []
    for name, data in (("content/refunds.html", html), ("assets/icon.svg", asset)):
        (root / name).parent.mkdir(parents=True, exist_ok=True)
        (root / name).write_bytes(data)
        files.append({"path": name, "bytes": len(data), "digest": sha256(data)})
    ref = {"kind": "section", "documentId": "guide.billing", "sectionId": "refunds"}
    resource = {"ref": ref, "publication": dict(PUBLICATION), "title": "Refunds", "summary": "Refund help", "type": "section",
                "representations": {"html": {**files[0], "mediaType": "text/html", "anchors": [], "links": []}},
                "assets": ["assets/icon.svg"], "externalDependencies": []}
    manifest = {"schemaVersion": 1, "kind": "shoalrun-content-export", "publicBase": "/help/releases/r1/",
                "publication": dict(PUBLICATION), "review": {"status": "ok", "apis": []}, "resources": [resource],
                "assets": [{**files[1], "mediaType": "image/svg+xml"}], "files": files, "diagnostics": []}
    manifest["digest"] = sha256(encoded(manifest))
    (root / "manifest.json").write_bytes(encoded(manifest))
    return manifest


class ReferenceHostTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        self.discovery = self.root / "discovery"
        self.discovery.mkdir()
        self.manifest = write_discovery(self.discovery)
        self.source = DiscoverySource(self.discovery)

    def call(self, name, arguments=None):
        return McpServer(self.source).handle({"jsonrpc": "2.0", "id": 1, "method": "tools/call",
                                             "params": {"name": name, "arguments": arguments or {}}})["result"]

    def test_search_then_contextual_read_and_outline(self):
        search = self.call("search_docs", {"query": "refun"})
        # Portable search matches whole lexical terms, not the Node engine's stemming.
        self.assertEqual(search["structuredContent"]["results"], [])
        search = self.call("search_docs", {"query": "Refunds"})["structuredContent"]
        instruction = search["results"][0]["read"]
        page = self.call(instruction["tool"], instruction["arguments"])["structuredContent"]
        self.assertIn("Shared setup", page["content"])
        self.assertEqual(page["budget"]["encoding"], "utf8-bytes-upper-bound")
        self.assertEqual(page["budget"]["tokens"], len(encoded(page)))
        outline = self.call("get_outline", {"id": "guide.billing"})["structuredContent"]
        self.assertEqual(outline["sections"][0]["id"], "refunds")
        section = self.call("get_section", {"id": "guide.billing", "section": "refunds"})["structuredContent"]
        self.assertIn("Shared setup", section["content"])
        self.assertIn("Refund instructions", section["content"])

    def test_unknown_and_cross_publication_reads_fail_closed(self):
        self.assertTrue(self.call("get_page", {"id": "guide.billing", "version": "other"})["isError"])
        self.assertTrue(self.call("get_page", {"id": "../private"})["isError"])
        self.assertTrue(self.call("get_page", {"id": "guide.billing", "audience": "internal"})["isError"])
        self.assertTrue(self.call("get_page", {"id": "guide.billing", "maxTokens": True})["isError"])
        self.assertTrue(self.call("get_section", {"id": "guide.billing", "section": "missing"})["isError"])
        self.assertTrue(self.call("unknown")["isError"])
        self.assertEqual(self.call("get_publications")["structuredContent"]["publications"], [PUBLICATION])

    def test_separate_audiences_cannot_fall_back_to_sibling_bundles(self):
        internal = self.root / "internal"
        internal.mkdir()
        write_discovery(internal, internal=True)
        privileged = DiscoverySource(internal)
        self.assertNotEqual(privileged.revision, self.source.revision)
        self.assertNotIn("Internal Canary", self.call("get_page", {"id": "guide.billing"})["structuredContent"]["content"])
        self.assertIn("Internal Canary", McpServer(privileged).call("get_page", {"id": "guide.billing"})["content"])

    def test_integrity_errors_at_open_and_after_open(self):
        (self.discovery / "billing.md").write_text("tampered", encoding="utf-8")
        with self.assertRaises(ValueError):
            DiscoverySource(self.discovery)
        self.assertTrue(self.call("get_page", {"id": "guide.billing"})["isError"])

    def test_unsafe_paths_and_symlink_escape_rejected(self):
        for name in ("../other", "/etc/passwd", "a\\b", "a:b", "a%2fb", "a//b", "a/./b"):
            with self.subTest(name=name), self.assertRaises(ValueError):
                self.source._read_path(name)
        outside = self.root / "outside.md"
        outside.write_text("private", encoding="utf-8")
        (self.discovery / "escape.md").symlink_to(outside)
        with self.assertRaises(ValueError):
            self.source._read_path("escape.md")
        with self.assertRaises(ValueError):
            self.source.read("discovery.json")

    def test_revision_and_duplicate_json_rejected(self):
        self.manifest["publication"]["version"] = "other"
        (self.discovery / "discovery.json").write_bytes(encoded(self.manifest))
        with self.assertRaises(ValueError):
            DiscoverySource(self.discovery)

        (self.discovery / "discovery.json").write_bytes(b'{"schemaVersion":1,"schemaVersion":1}')
        with self.assertRaises(ValueError):
            DiscoverySource(self.discovery)

    def test_signed_invalid_discovery_shapes_are_rejected(self):
        mutations = [
            lambda m: m.update(extra=True),
            lambda m: m.update(schemaVersion=True),
            lambda m: m["publication"].update(version="../private"),
            lambda m: m["documents"][0].update(extra=True),
            lambda m: m["documents"][0].update(markdownUrl="/elsewhere.md"),
            lambda m: m["documents"][0]["sections"][0].update(id="../private"),
            lambda m: m["documents"][0]["sections"][0].update(parentDigest="0" * 64),
            lambda m: m["files"]["billing.md"].update(extra=True),
            lambda m: m["files"]["billing.md"].update(mediaType="application/javascript"),
            lambda m: m["files"].update({"private?.md": m["files"]["billing.md"]}),
            lambda m: m["search"].update(extra=True),
            lambda m: m.update(documents=[]),
            lambda m: m.update(native={"format": "shoalrun-node-index-v1", "documents": "../outside", "searchIndex": "search-index.json"}),
        ]
        for mutate in mutations:
            manifest = copy.deepcopy(self.manifest)
            mutate(manifest)
            manifest.pop("revision", None)
            manifest["revision"] = sha256(encoded(manifest, canonical=True))
            (self.discovery / "discovery.json").write_bytes(encoded(manifest))
            with self.subTest(mutate=mutate), self.assertRaises(ValueError):
                DiscoverySource(self.discovery)

    def test_search_feed_cannot_add_uninventoried_text(self):
        manifest = copy.deepcopy(self.manifest)
        name = manifest["search"]["path"]
        feed = json.loads((self.discovery / name).read_bytes())
        feed["documents"][0]["text"] += " InternalSearchCanary"
        data = encoded(feed)
        (self.discovery / name).write_bytes(data)
        manifest["files"][name].update(bytes=len(data), digest=sha256(data))
        manifest.pop("revision")
        manifest["revision"] = sha256(encoded(manifest, canonical=True))
        (self.discovery / "discovery.json").write_bytes(encoded(manifest))
        with self.assertRaises(ValueError):
            DiscoverySource(self.discovery)

    def test_budget_never_slices_contextual_markdown(self):
        with self.assertRaises(ToolError):
            budget({"content": "\u00e9" * 1000}, 256)

    def test_stdio_has_only_protocol_messages(self):
        source = io.BytesIO(b'{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26"}}\n'
                            b'{"jsonrpc":"2.0","method":"notifications/initialized"}\n'
                            b'{"jsonrpc":"2.0","id":2,"method":"tools/list"}\n')
        target = io.BytesIO()
        serve_stdio(McpServer(self.source), source, target)
        messages = [json.loads(line) for line in target.getvalue().splitlines()]
        self.assertEqual(len(messages), 2)
        self.assertEqual(messages[0]["result"]["protocolVersion"], "2025-03-26")
        self.assertEqual(len(messages[1]["result"]["tools"]), 5)

    def test_http_host_origin_body_and_method_boundaries(self):
        application = Application(self.source)
        request = encoded({"jsonrpc": "2.0", "id": 1, "method": "ping"})
        headers = {"Host": "localhost:8776", "Content-Type": "application/json"}
        self.assertEqual(application.handle("POST", "/mcp", headers, request)[0], 200)
        self.assertEqual(application.handle("GET", "/mcp", headers)[0], 405)
        self.assertEqual(application.handle("POST", "/mcp", {**headers, "Host": "evil.example"}, request)[0], 403)
        self.assertEqual(application.handle("POST", "/mcp", {**headers, "Origin": "https://evil.example"}, request)[0], 403)
        self.assertEqual(application.handle("POST", "/mcp", headers, b"x" * 65537)[0], 413)
        self.assertEqual(application.handle("POST", "/mcp", headers, b"[")[0], 400)
        self.assertEqual(application.handle("POST", "/mcp", {"Host": "localhost"}, request)[0], 415)
        self.assertEqual(application.handle("GET", "/%2e%2e/private", headers)[0], 400)

    def test_content_rest_static_assets_and_pinned_revision(self):
        root = self.root / "content"
        root.mkdir()
        manifest = write_content(root)
        source = ContentSource(root)
        application = Application(self.source, source)
        headers = {"Host": "localhost"}
        query = "?channel=production&version=current&language=en"
        status, response_headers, body = application.handle("GET", "/content/v1/resources" + query, headers)
        self.assertEqual(status, 200)
        self.assertEqual(response_headers["Cache-Control"], "no-store")
        entry = json.loads(body)["resources"][0]
        key = content_key(manifest["resources"][0]["ref"])
        self.assertEqual(entry["key"], key)
        representation = "/content/v1/resources/" + key + "/representations/html"
        self.assertEqual(application.handle("GET", representation + query, headers)[0], 400)
        pinned = query + "&revision=" + manifest["digest"]
        status, response_headers, body = application.handle("GET", representation + pinned, headers)
        self.assertEqual(status, 200)
        self.assertIn(b"Shared help", body)
        self.assertEqual(application.handle("GET", representation + query + "&revision=" + "0" * 64, headers)[0], 409)
        self.assertEqual(application.handle("GET", representation + pinned, {**headers, "If-None-Match": response_headers["ETag"]})[0], 304)
        self.assertEqual(application.handle("HEAD", representation + pinned, headers)[2], b"")
        self.assertEqual(application.handle("GET", "/help/releases/r1/assets/icon.svg", headers)[0], 200)
        self.assertEqual(application.handle("GET", "/help/releases/r1/discovery.json", headers)[0], 404)
        self.assertEqual(application.handle("GET", "/help/releases/r1/manifest.json", headers)[0], 200)
        (root / "content/refunds.html").write_text("changed", encoding="utf-8")
        self.assertEqual(application.handle("GET", representation + pinned, headers)[0], 409)


if __name__ == "__main__":
    unittest.main()
