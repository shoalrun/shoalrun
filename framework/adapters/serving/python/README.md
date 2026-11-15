# Python serving reference

This independent, dependency-free reference implementation reads compiled
Shoalrun discovery and content bundles with Python 3.10 or later. It does not
invoke Node. Building those bundles still uses the Shoalrun compiler.

Run a local HTTP service with either or both sources:

```sh
python3 framework/adapters/serving/python/shoalrun_server.py \
  --discovery /path/to/customer-discovery \
  --content /path/to/customer-content \
  --host 127.0.0.1 --port 8776
```

The service exposes MCP at `/mcp`, the Content REST API at `/content/v1/resources`,
and the content bundle at the manifest's `publicBase` path. Startup writes its
actual address to stderr; `--port 0` chooses an available port. Run separate
instances for customer and internal bundles. An absent resource never falls back
to a sibling directory, another publication, or another instance.

For client-launched MCP over stdio:

```sh
python3 framework/adapters/serving/python/shoalrun_server.py \
  --discovery /path/to/customer-discovery --stdio
```

Standard output contains only newline-delimited JSON-RPC responses. Supported
tools are `get_publications`, `search_docs`, `get_page`, `get_outline`, and
`get_section`. HTTP uses stateless JSON responses to POST requests, without an
SSE stream or persistent MCP session. This reference does not implement tools
outside those five, sampling, prompts, editing, or background jobs.

## Embedding in your host

Import `DiscoverySource`, `ContentSource`, and `Application` from
`shoalrun_server.py`. Open explicitly chosen roots at startup, then call:

```python
app = Application(
    discovery=DiscoverySource("/releases/customer/discovery"),
    content=ContentSource("/releases/customer/content"),
    allowed_hosts=["docs.example.com"],
    allowed_origins=["https://app.example.com"],
)
status, headers, body = app.handle(method, request_target, request_headers, body)
```

`handle` returns `(status, headers, bytes)`. Authorize the request in your host
before calling it, including requests to the static asset mount. The CLI offers
repeatable `--allowed-host` and `--allowed-origin` settings. Defaults allow only
loopback hostnames and no browser origins. Forwarded host headers are not used.

The reference listener is Python's `ThreadingHTTPServer`, intended for local
verification and as host-integration example code. Your production host supplies
TLS, authentication, rate/concurrency limits, lifecycle, and request routing.
This listener caps request bodies at 64 KiB, sets a socket timeout, rejects
chunked request bodies, and avoids logging content, headers, and query strings.
All responses default to `Cache-Control: no-store`, including revision-pinned
content, so privileged bytes are not placed in public caches by default.

## Compatibility and integrity

The discovery reader supports the version-1 `shoalrun-discovery` manifest and
`shoalrun-search-documents-v1` portable lexical feed. It verifies the canonical
manifest revision, inventoried file sizes and SHA-256 digests, relative paths,
publication scope, and strict UTF-8 Markdown. File bytes are reverified on reads.
The content reader supports the existing version-1/version-2 content export
manifest and its insertion-order manifest digest. No source pages or executable
analytics modules are loaded. Only inventoried content files and assets can be
served through the static mount.

Portable lexical search requires every query term to occur in a document and
boosts title matches. Ranking intentionally differs from Shoalrun's Node search.
MCP result budgets use the conservative UTF-8 byte length of serialized results,
including metadata, and report `encoding: utf8-bytes-upper-bound`. They do not
claim `cl100k_base` token counts. Oversized pages or contextual sections produce
an actionable budget error instead of slicing Markdown. The Node reference may
offer richer ranking and exact tokenizer capabilities; neither changes corpus
isolation or resource identity.

Open a new source/application when deploying a new immutable revision. If files
in an already opened root change, reads fail verification instead of serving
bytes under an old revision. The reference does not retain historical revisions.

Run its offline checks with:

```sh
python3 -m unittest discover -s framework/adapters/serving/python -p 'test_*.py'
```
