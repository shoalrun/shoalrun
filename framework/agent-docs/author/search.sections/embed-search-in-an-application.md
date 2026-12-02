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

## Embed search in an application

Since 1.4.0

Import `createSearchRuntime` from `@shoalrun/cli/search/server` to mount the endpoint in your existing Node application. The entry point doesn't start a listener or load the source compiler. Given your parsed `siteSettings`, use the same retrieval and search configuration as the build:

```ts
import { createSearchRuntime } from '@shoalrun/cli/search/server';

const handleSearch = await createSearchRuntime({
  directory: './site-dist',
  settings: siteSettings,
  hosts: ['docs.internal.example'],
  execution: 'single-process',
  clientKey: async request => (await sessions.user(request))?.id,
});

// After your host authenticates and routes the request:
const response = await handleSearch(request);
```

`siteSettings`, `sessions`, and `request` come from your application. The host supplies a standard `Request` with its public HTTPS URL and returns the handler's `Response`. It also supplies request-body limits and HTTP timeouts. Allowed hosts and same-origin checks don't replace authentication. The standalone Node bridge limits request bodies to 20,000 bytes.

The `clientKey` hook accepts a synchronous or asynchronous stable user ID. Use a subject scoped to its issuer or tenant when necessary, rather than a display name, mutable email, or session token. User IDs are opaque: case, commas, and internal spaces stay intact; outer whitespace is trimmed. IDs must contain no more than 1,024 characters. A missing identity returns HTTP 401. A failed resolver or an invalid identity returns HTTP 503. Neither failure consumes quota or calls a provider. The identity requirement still applies when limits are disabled.

For a gateway-owned header, use `clientKeyFromTrustedHeader('x-auth-request-user')` from the same entry point. The gateway must overwrite that dedicated user header on every request; don't select an IP, cookie, or authorization header. The helper doesn't verify login tokens. Omitting `clientKey` retains the handler's shared caller identity, so configure the hook when per-person allowances are intended.
