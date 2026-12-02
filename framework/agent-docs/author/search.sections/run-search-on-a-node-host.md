---
id: guide.search
title: Site search
summary: Search settings, keyboard behavior, provider interfaces, and index fields.
type: reference
area: discovery
subarea: discovery-search
canonical: /author/search
---

# Site search

> Documentation index: [llms.min.txt](https://www.shoalrun.com/llms.min.txt) · Document manifest: [documents.json](https://www.shoalrun.com/documents.json)

Navigation section: [Docs](https://www.shoalrun.com/.well-known/shoalrun/navigation/docs-50f26fe22670.txt) (ID: docs). [All sections and pages](https://www.shoalrun.com/llms.min.txt)

Breadcrumbs: [Docs](https://www.shoalrun.com/what-is-shoalrun.md) > Search, chat, and agent access > Site search

**Updated: 2026-12-02.**

**Verified: 2026-10-01.**

Parent page: [Full Markdown page](/author/search.md)

**Page reading path** — these links apply to the full page.

**Next steps**

- [Preview semantic search in this checkout](https://www.shoalrun.com/recipes/preview-hybrid-search.md) — Build the passage index and verify hybrid search and lexical fallback in this checkout.

Site search returns links to pages and sections. It's enabled by default and matches words in the browser, with no provider account or server required.

Shoalrun supplies the search box and keyboard controls. A **search provider** supplies results; you can replace the built-in provider with your own module. [Search and chat](https://www.shoalrun.com/search-and-chat.md) explains when to add semantic search or cited answers.

## Run search on a Node host

Since 1.4.0

`serve --search` supports one persistent Node process behind an HTTPS gateway. Prepare the built site and passage index as above, then run this command from your documentation project:

```sh
npx --no-install shoalrun serve site-dist --search --config docs.config.yaml \
  --host 127.0.0.1 --port 8770 \
  --origin https://docs.internal.example \
  --caller-header x-auth-request-user
```

Replace the origin and identity header with your gateway's values. The origin has no path, credentials, query, or fragment; the built site's base path determines the endpoint path. The gateway forwards traffic to port 8770 and preserves the public `Host`. Browser requests must have the matching public Origin. Shoalrun uses the configured origin and ignores client-supplied forwarded host and protocol headers. HTTP origins are accepted only for loopback testing.

The gateway must protect both the documentation and search endpoint, remove incoming copies of `x-auth-request-user`, and set that header to the authenticated user's stable ID. Keep the Node listener inaccessible to callers who can bypass the gateway. Header configuration doesn't authenticate a request by itself. If you omit `--caller-header`, the CLI uses the connection's actual peer address and ignores forwarded-IP headers. Behind a gateway, that can give everyone the gateway's shared allowance.

Without `--origin`, search remains a loopback preview. `--caller-header` requires `--origin`; `--ask` remains local-only and can't be combined with this gateway-hosted search mode. Your host manages TLS, process supervision, and access control. Run one immutable build and index per process; rebuild, reindex, and restart after edits. This mode doesn't add hot reload or shared memory across processes.

The Node server refuses public access to generated passage, embedding, and runtime files. A custom host must also exclude those files from static routes. Keep provider keys in the server environment. See [Deploy your documentation](https://www.shoalrun.com/publish.md) for the Node hosting workflow.
