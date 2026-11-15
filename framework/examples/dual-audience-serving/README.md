# Customer docs, internal docs, and in-app content

This example uses one page source, two explicit audience selections, two MCP
corpora, and a separate customer-only in-app export. Portable discovery APIs and
`shoalrun mcp export` require Shoalrun 1.3.0 or newer.
No provider credentials or model service are required.

Copy this directory into a project with Shoalrun installed. From the copied
directory, build the two websites and export their data-only discovery bundles:

```sh
npx --no-install shoalrun build customer.config.yaml dist/customer-site
npx --no-install shoalrun build internal.config.yaml dist/internal-site
npx --no-install shoalrun mcp export dist/customer-site --out dist/customer-mcp
npx --no-install shoalrun mcp export dist/internal-site --out dist/internal-mcp
npx --no-install shoalrun export customer.config.yaml --target app-help --out dist/app-help
```

Each build selects the same publication: `production/current/en`. Audience is a
build selection, not a publication coordinate or a request-time access decision.
Keep the two directories and serving handlers separate. Export also has its own
explicit `contentFilter`; the website filter doesn't select in-app content.

## Serve the built-in Node MCP endpoints

In separate terminals:

```sh
npx --no-install shoalrun serve dist/customer-site --port 8771
```

```sh
npx --no-install shoalrun serve dist/internal-site --port 8772
```

Open `http://127.0.0.1:8771/` and `http://127.0.0.1:8772/`. The respective MCP
URLs are `http://127.0.0.1:8771/mcp` and `http://127.0.0.1:8772/mcp`. Both websites
show invoice and refund instructions. Only the internal site shows the labeled
**Company Internal Content** callouts. The internal Markdown and MCP reads retain
the labels and instructions too.

For remote hosting, add your actual `site.origin` or explicit MCP allowed hosts
and origins, rebuild, and place the internal deployment behind your own auth.
The example uses `access: public` because that is Shoalrun's current serving
configuration; this setting doesn't implement authentication.

## Serve in another runtime

The portable `dist/customer-mcp` and `dist/internal-mcp` directories can be copied
onto hosts without Node. Use an independent implementation of the
[discovery bundle contract](../../ADAPTERS.md), such as the supplied
[Python reference adapter](../../adapters/serving/python/README.md). The reference
supports MCP and the separate Content REST contract and can be imported by an
application that owns its listener and auth boundary. See its README for current
commands and host integration.

Bind each server instance to exactly one discovery directory. For example, the
customer MCP instance receives only `dist/customer-mcp`; it has no reason to read
`dist/internal-mcp`. Neither a query parameter nor a supplied publication should
switch the bound audience.

## Use content in an application

`dist/app-help` is a content export, not a discovery bundle. Host its complete
contents at `/help/releases/demo/`, including assets, and use the static client:

```ts
import { mountContent, openManifestContentSource } from '@shoalrun/cli/content';

const source = await openManifestContentSource({
  manifestUrl: '/help/releases/demo/manifest.json',
});
const refundHelp = await source.get(
  { kind: 'section', documentId: 'guide.billing', sectionId: 'refunds' },
  { format: 'html' },
);
const panel = document.querySelector('#billing-help');
if (!panel) throw new Error('Missing billing help panel');
const mounted = mountContent(panel, refundHelp);

// When the application removes the panel:
// mounted.unmount();
// source.dispose();
```

The section's explicit `refunds` identity survives a heading rename; its
`standaloneSections` declaration records that an author reviewed it for isolated
use. Your app owns layout, CSS, loading/error states, navigation and focus. HTML
is passive: the export doesn't install website themes or browser components.

For REST delivery, open the same content export and mount
`createContentRestHandler` from `@shoalrun/cli/content/server` in your Node host,
or implement the existing [Content REST API](../../schemas/content-rest.openapi.json)
in another language. Keep its static assets hosted too. See the
[content-delivery example](../content-delivery/README.md) for the complete Node
REST preview and client integration.

## Verify the audience boundary

The source contains synthetic markers `INTERNAL_RETRY_QUEUE` and
`INTERNAL_BILLING_REPLAY`. They must appear in the internal website Markdown and
discovery corpus, and be absent from every distributed customer website,
customer discovery, and in-app export file. Inspect the complete artifacts,
including metadata and search feeds, rather than only checking rendered pages.
Test MCP search and reads on both endpoints; the customer server must not return
the internal instructions even when queried by their exact marker.

The labeled boxes aid review but do not classify unguarded prose. Unguarded
content on this shared page is deliberately customer-facing. A project audit can
require stricter marking conventions, and the publishing workflow must require
that audit to pass.

The serving example adds no authentication. Protect internal routes and assets
with your hosting layer, and override public caching defaults for privileged
REST responses. Use immutable revision directories in production instead of the
fixed `demo` path, then switch clients or handlers to a validated new revision.
