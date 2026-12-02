# Search hosting

## Choose a deployment

| Deployment | Search endpoint | Counter storage |
| --- | --- | --- |
| Static website | Built-in browser keyword search | None |
| Local preview | `shoalrun serve --search` on loopback | In-memory by default |
| Single-node production behind a gateway | `shoalrun serve --search` with an explicit public origin | In-memory by default, or configured Upstash |
| Existing Node application | `createSearchRuntime` mounted after the host's access checks | In-memory for one process, or a host-supplied shared store |
| Multiple processes or serverless instances | Shared-execution runtime | Shared store required while limits are enabled |

Disabling search limits removes the counter-store requirement in every runtime.
It doesn't remove the embedding provider's credential requirements or the
host's responsibility for authentication and access control. The existing
Vercel packager still includes search through its chat build workflow, whose
chat configuration and store requirements remain unchanged. A store-free
runtime doesn't add a standalone search-only Vercel build command.

## Prepare the site

Choose the semantic browser provider and an embedding provider in your normal
configuration. The README's [semantic search example](README.md#enable-semantic-search)
shows the configuration and credential names. Build and index once:

```sh
shoalrun build docs.config.yaml site-dist
shoalrun index site-dist --embed --config docs.config.yaml
shoalrun serve site-dist --search --config docs.config.yaml
```

The last command is a local preview by default. It uses the same compiled term
index, retrieval configuration, reader filters, and optional reranker as hosted
search. Search doesn't require a chat model. Keep the server-side passage and
embedding files with the build; they aren't public HTTP assets. A custom host
must also exclude private search runtime data from its static routes.

Run one immutable build and index per process. After changing content, rebuild,
reindex, and restart the process. Rebuilding a running server's files isn't a
hot-reload deployment strategy. Keep provider credentials in the server
environment, never in public browser configuration.

## Single-node production

Run the server behind your existing HTTPS gateway:

```sh
shoalrun serve site-dist --search --config docs.config.yaml \
  --host 127.0.0.1 --port 8770 \
  --origin https://docs.internal.example \
  --caller-header x-auth-request-user
```

`--origin` explicitly enables gateway-hosted search. It is the public HTTPS
origin, without a path, query, fragment, or credentials; a site base path comes
from the built site. The gateway forwards requests to the HTTP listener and
preserves the public `Host`. Browser search requests must carry that same public
Origin. Shoalrun uses the configured origin when constructing search requests;
client-supplied forwarded host/protocol headers cannot change it.
HTTP origins are accepted only for loopback testing. The configured Host check
also applies to static pages, so gateway health checks must preserve that Host.

The gateway must authenticate the request, remove any incoming value for
`x-auth-request-user`, and write the authenticated user's stable ID in that
header. The backend must be inaccessible to callers who can bypass the gateway.
The header is a trust integration with your existing gateway, not a new login
system. The gateway must protect the documentation pages, assets, and search API.

Use a stable user subject, optionally combined with issuer and tenant. A display
name, session token, or mutable email address isn't a good quota identity. User
IDs remain opaque: case, commas, and internal spaces are preserved. Only outer
whitespace is trimmed. The normalized ID is limited to 1,024 characters.

Missing configured identity returns HTTP 401. A failed identity resolver or an
invalid identity returns HTTP 503. Neither path consumes quota or calls an
embedding or reranking provider. Diagnostic callbacks receive only generic
failure categories. The configured identity requirement still applies when
limits are disabled; quota identity doesn't replace host authentication.

If `--caller-header` is omitted, the CLI uses the connection's actual peer
address and ignores client-supplied forwarded-IP headers. Behind a gateway this
can give everyone the gateway's shared allowance. Configure the trusted user
header when per-person allowances are intended.

The production contract covers one persistent Node process behind a trusted
gateway. The host manages TLS, process supervision, deployment, and access
controls. This mode doesn't add proxy-chain inference, arbitrary token
verification, cross-origin search, or multi-process shared memory. `--ask`
retains its local-only restrictions.

## Configure limits

The default search policy is:

```yaml
search:
  limits:
    perCallerPerMinute: 10
    perCallerPerDay: 100
    perDay: 1000
```

`perCallerPerMinute` counts valid endpoint requests and rejects excess requests
with HTTP 429 and `Retry-After`. The daily limits gate semantic work; an exhausted
daily budget retains lexical results. Exact indexed queries that take the
lexical path don't consume daily semantic quota. Browser keyword search has no
server counter dependency.

Disable every counter with:

```yaml
search:
  limits: false
```

Or keep a daily site-wide ceiling while removing per-person limits:

```yaml
search:
  limits:
    perCallerPerMinute: false
    perCallerPerDay: false
    perDay: 1000
```

Omitted fields retain their defaults. Enabled limits must be positive safe
whole numbers; `0`, negative numbers, fractions, strings, and `null` are invalid.
A disabled dimension doesn't allocate, read, or write its counter. When all
dimensions are disabled, search doesn't initialize a store or read its
credentials. Syntactically invalid configuration still fails validation.

Daily counters use UTC dates. Limits bound attempted semantic work, including
failed provider calls; they aren't a monetary billing meter. Per-minute limits
use fixed windows, so requests on opposite sides of a minute boundary can burst.
Shared-store outages keep paid work closed and retain lexical fallback for daily
budget failures; request-counter outages refuse requests.

## Choose counter storage

Single-process execution defaults to process-local memory. Counters reset on
restart and aren't shared across replicas. Search's default memory store holds
at most 100,000 live counter keys. At capacity it refuses new allocations rather
than resetting active users' counters. Existing counters and expired-key cleanup
continue to work; the host receives a generic store diagnostic.

An explicit memory configuration is:

```yaml
search:
  store: { provider: memory }
```

For shared Upstash-compatible counters:

```yaml
search:
  namespace: internal-handbook
  store:
    provider: upstash
    urlEnv: SEARCH_COUNTER_URL
    tokenEnv: SEARCH_COUNTER_TOKEN
```

Set those variables in the server environment. Values stay out of source and
browser output. Explicit shared execution never silently falls back to memory;
an enabled policy needs a shared store. Existing generated runtime metadata,
including older chat-derived Upstash settings, remains supported.

Set a stable namespace when projects share a backend. Preview URLs, request
hosts, and build IDs aren't suitable namespaces because changing them would
reset quota scope. Without an explicit namespace, existing `search-rate` and
`search-budget` prefixes remain unchanged. Keep those defaults only when their
shared scope is intentional or each site has its own store.

## Embed search in a Node application

The server entry point doesn't start a listener or load the source compiler:

```ts
import {
  createSearchRuntime,
  clientKeyFromTrustedHeader,
} from '@shoalrun/cli/search/server';

const handleSearch = await createSearchRuntime({
  directory: './site-dist',
  settings: {
    search: { namespace: 'internal-handbook' },
    retrieval: {
      embeddings: {
        provider: 'voyage',
        model: 'voyage-4-large',
        queryModel: 'voyage-4-lite',
        dimension: 1024,
      },
    },
  },
  hosts: ['docs.internal.example'],
  execution: 'single-process',
  clientKey: clientKeyFromTrustedHeader('x-auth-request-user'),
});

// After the host authorizes and routes a same-origin search request:
const response = await handleSearch(request);
```

The host supplies a standard `Request` with its actual public HTTPS URL and
returns the handler's `Response`. Allowed hosts and same-origin checks aren't
authentication. The host also supplies request-body limits and HTTP timeouts;
the standalone Node search bridge bounds request bodies at 20,000 bytes. If the
host already has authenticated session middleware, use
`clientKey: async request => (await sessions.user(request))?.id` instead of the
header helper. The callback is resolved once per valid request, before counters
or providers. An omitted callback retains the existing shared caller identity;
configure one when per-person allowances are intended.

## Supply another store

Pass `store` to `createSearchRuntime` to override built-in storage. Use
`execution: 'shared'` for a runtime whose requests can reach multiple instances.
The exported `BudgetStore` interface has two asynchronous methods:

```ts
type BudgetStore = {
  add(key: string, amount: number, ttlSeconds: number): Promise<number>;
  get(key: string): Promise<number>;
};
```

`add` must atomically apply a signed increment and return the resulting count.
Create missing counters with the supplied lifetime; incrementing an existing
counter must not extend its expiration. `get` returns the current count or zero
for an absent or expired key. Search validates returned counts as nonnegative
safe integers. A database `read` followed by an unprotected `write` doesn't
satisfy the concurrency contract. Daily reservation can compensate a denied
attempt with negative increments; transport retries must not duplicate writes.

Namespaces and UTC windows are applied by Shoalrun. Adapter authors shouldn't
parse user IDs out of keys or log identities or credentials. A configured store
failure remains a failure; no automatic local replacement is created.
