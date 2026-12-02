# Serving adapters

The serving adapter APIs and portable discovery bundle require Shoalrun 1.3.0
or newer.

Shoalrun compiles content once for each selected audience. You can serve that
content through the built-in Node MCP server, embed its handler in an application,
or write an independent adapter in another language. Audience selection remains a
build operation; serving adapters receive only the selected artifact.

## Choose the contract

| Reading task | Artifact and contract | Available interfaces |
| --- | --- | --- |
| Search documentation and read pages or contextual sections | Portable discovery bundle, `discovery.json`, [discovery schema](schemas/discovery.schema.json) | Read-only MCP tools or a custom discovery interface |
| Display selected content in an application | Content export, `manifest.json`, [content export schema](schemas/content-export.schema.json) | Static manifest client or [Content REST API](schemas/content-rest.openapi.json) |

These contracts have different section semantics. A discovery section read can
include its page's preamble as context. A content export selects a section only
when the author declares it suitable for standalone use. A discovery section is
not automatically approved as an isolated in-app resource. Content exports also
support named snippet instances and passive HTML fragments.

## Export a discovery bundle

Enable `mcp` for one publication, then build the site normally:

```yaml
mcp:
  enabled: true
  access: public
  path: /mcp
  publication: { channel: production, version: current, language: en }
```

```sh
shoalrun build docs.config.yaml site-dist
shoalrun mcp export site-dist --out discovery-bundle
```

The export consumes an existing MCP-enabled build and validates its scoped
corpus. It doesn't rebuild source files or start a server. The output is data
only: it doesn't copy host/origin configuration or executable analytics modules.
The existing `access: public` setting describes Shoalrun's unauthenticated serving
mode. A deployment containing privileged content still needs host-level access
controls on every exposed content route and asset.

A Node caller can perform the same export:

```ts
import { exportDiscoveryBundle } from '@shoalrun/cli/mcp/server';

await exportDiscoveryBundle('site-dist', 'discovery-bundle');
```

## Embed the Node MCP handler

```ts
import { createMcpHandler } from '@shoalrun/cli/mcp/server';

const handleMcp = await createMcpHandler({
  directory: './discovery-bundle',
  path: '/mcp',
  allowedHosts: ['docs.example.com'],
  allowedOrigins: ['https://app.example.com'],
});

// After your host has routed and authorized an HTTP request:
const response = await handleMcp(request);
```

The handler accepts a standard `Request` and returns a `Response`. It doesn't
start an HTTP listener. The embedding application supplies the listener, routing,
authentication and deployment-level controls. Exact allowed hosts and origins
are request checks, not user authorization. Import this entry point only in
server code. Node remains required for this implementation; an independent
adapter consumes the bundle without importing the Node package.

`openDiscoveryBundle`, exported from the same server entry point, validates and
opens a portable bundle for server-side integrations. Use the published types
rather than importing internal compiler or runtime modules.

The existing `shoalrun serve` and generated Vercel MCP endpoint remain supported.
They use the built-in implementation; a custom host isn't necessary just to run
MCP.

## Host site search

The server-only `@shoalrun/cli/search/server` entry point prepares a built site's
search handler for an existing Node application. It accepts host-supplied caller
identity and counter storage. The standalone `serve --search` command also
supports a single Node process behind an HTTPS gateway when an explicit public
origin is configured. See [Search hosting](SEARCH.md) for configuration,
identity trust, limit behavior, and deployment boundaries.

The existing Vercel search packaging still follows its chat build
workflow; standalone search-only Vercel packaging is a separate capability.

## Implement an independent adapter

Use the published schema and the [Python reference adapter](adapters/serving/python/README.md)
as the implementation boundary. A discovery bundle contains:

- Its schema version, `shoalrun-discovery` kind, exact publication and revision.
- Document and section identities, metadata, references and Markdown files.
- An explicit file inventory with byte lengths, SHA-256 digests and media types.
- A portable search-document feed and declared optional search capabilities.

The portable search feed contains document IDs, titles, summaries, website and
Markdown URLs, and searchable text. An adapter may load that feed into its own
search engine. Native precompiled indexes are an optional capability; they don't
make Shoalrun's current ranking algorithm a requirement for every adapter. Native
term indexes are used only when explicitly declared by `native.searchTerms`; an
inventory entry by itself doesn't enable that index.

An adapter must validate the manifest and selected files, reject unsupported
schema versions, keep paths inside the assigned bundle and enforce the exact
publication bound to that bundle. Missing content must fail rather than falling
back to a neighboring bundle or another publication. Treat digests as integrity
checks against a trusted manifest, not as proof of who published it.

Applications can implement the existing Content REST contract independently too.
Keep resource selection, publication, representation and revision behavior
compatible with that contract. Serving documentation through MCP doesn't require
also exposing Content REST, and Content REST doesn't provide documentation
search or an MCP endpoint.

## Bind each audience to its own artifact

Customer and internal bundles can have identical document IDs and publication
coordinates while containing different bytes. Their content revisions identify
their respective snapshots. Use separate directories and separately bound
handlers or processes; don't select a more privileged bundle using a caller's
audience query parameter.

Export targets select content independently of website builds. A customer
in-app target needs its own explicit audience filter:

```yaml
exports:
  app-help:
    formats: [html, markdown]
    contentFilter: { audience: [customer] }
    documents: [guide.billing]
    publicBase: /help/releases/r1/
```

For a complete runnable source example, see [dual-audience serving](examples/dual-audience-serving/README.md).

## Publish and update

Deploy complete bundles as immutable revisions. Open a replacement handler
against a validated new bundle and switch traffic only after it is ready. Keep
older revisions available if your clients need them; neither the MCP handler nor
the reference Content REST handler supplies a historical archive automatically.
A content client pins its publication and revision. If an old REST revision is no
longer available, the API reports `409 stale_revision`.

Host all referenced assets at the export's configured `publicBase`, or supply
an equivalent host integration. REST responses don't rewrite asset URLs. An
application can also use the browser-safe static manifest client without a REST
service and style passive HTML using its own UI.

The Node Content REST adapter defaults to public immutable caching for pinned
responses. Override that policy before returning privileged responses. Apply
access controls to bundle files and assets as well as API routes.

## Compatibility

Bundle schema versions, Content REST protocol versions, MCP protocol versions,
documentation publication versions and package release versions are separate.
An adapter supports explicit schema versions and capabilities. A producer version
is useful diagnostic information but isn't a substitute for schema negotiation.

Discovery revision calculation uses compact UTF-8 JSON with object keys sorted
recursively by Unicode scalar value (equivalently, their UTF-8 byte order) and
the top-level `revision` field omitted. Preserve array order and non-ASCII
characters rather than converting them to ASCII escape sequences. Counts are
nonnegative integers within JavaScript's safe integer range; floating-point
numbers are not part of this manifest contract. File digests cover the exact
distributed bytes. An adapter must not silently accept
an unknown schema or a missing required capability.

Run the packaged conformance checker against a running adapter and the exact
artifacts it serves. From a project with Shoalrun installed:

```sh
node node_modules/@shoalrun/cli/adapters/serving/conformance.mjs \
  --discovery ./discovery-bundle --mcp-url http://127.0.0.1:8776/mcp \
  --content ./app-help --content-url http://127.0.0.1:8776/content/v1
```

Omit both content arguments to check only MCP. For a host requiring credentials,
supply request headers through the `SHOALRUN_CONFORMANCE_HEADERS` environment
variable as a JSON object; don't place credentials in URL query parameters or
tracked configuration. The checker runs on Node, but the server under test need
not use Node. It verifies the finite-JSON HTTP serving profile and compares reads
to the supplied artifacts. It doesn't certify arbitrary host authentication or
prove the absence of misclassified source content.

Compatibility checks should cover exact reads and references, scope rejection,
path confinement, integrity failures, revision handling, and absence of internal
markers in customer artifacts. Search-result ranking may differ between engines.
The Python reference uses a conservative UTF-8 byte upper bound for output token
budgets; it doesn't claim exact parity with the Node tokenizer or ranking engine.

Audience guards omit marked content; unguarded prose on a selected page remains
included. Custom project audits can require your team's marking conventions, but
this serving contract doesn't classify paragraphs automatically.
