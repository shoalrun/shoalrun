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

## Hosted semantic search limits

Search limits are separate from the Ask budget. These defaults apply to the standalone search server and the common runtime:

```yaml title="docs.config.yaml"
search:
  limits:
    perCallerPerDay: 100
    perDay: 1000
    perCallerPerMinute: 10
```

`perCallerPerMinute` counts valid endpoint requests. Excess requests receive HTTP 429 with `Retry-After`. Daily limits count attempted semantic work, including failed provider calls, and reset at midnight UTC. Exact indexed queries that take the keyword path don't consume daily semantic quota. These counters aren't a monetary billing meter. Browser keyword search and third-party providers manage their own limits.

### Disable search limits

Since 1.4.0

Disable every counter with `search.limits: false`:

```yaml title="docs.config.yaml"
search:
  limits: false
```

Or keep a site-wide daily ceiling while disabling per-person limits:

```yaml title="docs.config.yaml"
search:
  limits:
    perCallerPerMinute: false
    perCallerPerDay: false
    perDay: 1000
```

Omitted fields retain their defaults. Enabled limits must be positive safe whole numbers; `0`, negative numbers, fractions, strings, and `null` are invalid. Disabled dimensions don't read or write counters. When all dimensions are disabled, search doesn't initialize a counter store or read its credentials. Malformed store settings still fail validation. Provider credentials and host access checks still apply.

When a daily allowance is spent, search returns keyword results. Provider failures and the semantic deadline also retain keyword results. The endpoint reports `mode` and a `fallbackReason`, and the host logs the reason without query text. Daily-counter failures prevent paid work while retaining keyword results; request-counter failures refuse the request. A configured store failure never silently switches to local memory.

### Choose counter storage

Since 1.4.0

Single-process search defaults to in-memory counters and needs no Upstash account. Counters reset when the process restarts and aren't shared across replicas. The default store holds at most 100,000 live counter keys; at capacity it refuses new allocations instead of resetting active allowances. Expired-key cleanup and existing counters continue to work.

You can select memory explicitly:

```yaml title="docs.config.yaml"
search:
  store: { provider: memory }
```

For several processes or serverless instances, use shared counters:

```yaml title="docs.config.yaml"
search:
  namespace: internal-handbook
  store:
    provider: upstash
    urlEnv: SEARCH_COUNTER_URL
    tokenEnv: SEARCH_COUNTER_TOKEN
```

Set those environment variables on the server. The configuration holds their names, never the address or token. Explicit `execution: 'shared'` requires a shared store while any limit is enabled. It doesn't silently use memory. Disabling limits removes the store requirement, including for shared execution.

Set a stable `search.namespace` when projects use the same counter backend. Don't derive it from a preview URL, build ID, or request host: changing those values would reset the scope. Without an explicit namespace, the existing `search-rate` and `search-budget` prefixes remain unchanged. Use separate namespaces or separate stores when sites need independent allowances.

The current [Vercel adapter](https://www.shoalrun.com/publish/vercel.md) still packages search through its chat build workflow. `search.limits: false` doesn't remove that packager's separate chat configuration and store requirements. Existing generated search runtimes with chat-derived Upstash settings remain supported.

### Supply a custom counter store

Since 1.4.0

Pass a `store` object to `createSearchRuntime` to replace built-in storage. For multi-instance hosting, also set `execution: 'shared'`. Import the `BudgetStore` type from `@shoalrun/cli/search/server`. It has these methods:

```ts
type BudgetStore = {
  add(key: string, amount: number, ttlSeconds: number): Promise<number>;
  get(key: string): Promise<number>;
};
```

Implement these methods in your adapter and pass that object as `store`. `add` must atomically apply a signed increment and return the resulting count. New keys receive the supplied expiration; updating a live key must preserve its original expiration. `get` returns zero for an absent or expired key. Returned counts must be nonnegative safe integers. An unprotected read followed by a write doesn't meet the concurrency contract.

Shoalrun supplies namespaced keys and UTC windows. Denied daily reservations can compensate with negative increments. Your adapter must avoid duplicate increments during transport retries and mustn't log user identities or credentials. Failed operations remain failures; Shoalrun doesn't replace the configured store.
