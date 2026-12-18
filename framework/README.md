# Shoalrun

Shoalrun builds a documentation website, Markdown pages, and application content from the same Markdown and MDX source. People can browse the site; applications and agents can read stable documents, sections, and snippet instances. Native components keep essential instructions and API details readable in both HTML and Markdown.

This package provides the `shoalrun` CLI, starter projects, agent skills, and offline documentation. It requires Node.js 22.12 or newer. The package is distributed through the public npm registry. Installation requires no npm account or package token.

### Source comments

Pages and snippets accept HTML comments (`<!-- author note -->`) and JSX/MDX
comments (`{/* author note */}`), including multiline block comments. Comments
remain in repository sources and generated recipe drafts, and are omitted from
published HTML, Markdown, search, discovery, and application exports. Links,
components, and file references inside comments are inactive. Comment syntax in
code fences, inline code, and component attribute strings remains literal.

Tools such as Doc Detective can read inline test comments from repository files
and test the built site. Shoalrun treats comment payloads as opaque authoring
content; there is no special test syntax or comment-preservation setting.

## Install

From the project where you want to keep your documentation:

```sh
npm install --save-dev --save-exact @shoalrun/cli@1.5.1
```

## Create and preview a site

Run these commands from the directory where you installed the package:

```sh
npx --no-install shoalrun init my-docs --starter showcase
npx --no-install shoalrun build my-docs/docs.config.yaml my-docs/site-dist
npx --no-install shoalrun serve my-docs/site-dist --port 8770
```

Open <http://127.0.0.1:8770/>. Edit the pages in `my-docs/content/` and the site settings and navigation in `my-docs/docs.config.yaml`. Rebuild to update the preview, or use the development server to rebuild on changes:

```sh
npx --no-install shoalrun dev my-docs/docs.config.yaml my-docs/site-dist --port 8770
```

Stop the existing preview with Ctrl-C before starting the development server on the same port. Choose **Explore the starter**, the first item in the left navigation, to find component examples, diagrams, reader views, themes, and generated API references. The service and API hosts are fictional; replace them before sending requests. Choose `--starter minimal` for a smaller starting point or `--starter api-docs` for a focused OpenAPI example. All three starters build without provider credentials.

## What you can build

The [features overview](https://www.shoalrun.com/features) describes the complete authoring and delivery workflow. Start with the part you need:

| Need | Capability |
| --- | --- |
| A documentation site | Pages, navigation, local preview, themes, palettes, fonts, and project CSS. |
| Reusable procedures | Recipes, shared ingredients, and cookbooks that help readers choose a complete task. |
| HTTP API references | OpenAPI operation pages, code examples, focused contracts, and an explicit source-review gate. |
| Code API references | [Python docstrings, TypeScript declarations, and converter-supplied symbols](CODE-REFERENCES.md), rendered as native reference pages. |
| Several product releases | Independent product versions and defaults, publication routes, and a header publication selector. |
| Build selection | Select pages and `<ForFacet>` sections with configured facets and choices, without customer profiles. |
| Customer editions | External profiles, SKU revisions, feature grants, and conditional pages or sections. |
| Application help | HTML and Markdown exports, stable page/section/snippet references, static and REST clients, and instance-safe mounting. |
| Agent discovery | Markdown twins, compact linked indexes, read-only MCP tools, bundled skills, and offline references. |
| Search and answers | Precompiled keyword search, optional semantic retrieval and decision-model selection, and hosted documentation chat with shared limits. |

Local builds and keyword search need no provider credentials. Semantic retrieval and generated answers use separately configured services; credentials stay server-side. Reader filters are browsing controls, not authorization. Customer profiles select output during compilation; private-edition hosting remains your responsibility.

## Set table column widths

Wrap a Markdown table in `<Table>` and give `widths` one value per column, from left to right. In this example, the description takes the space left after the name and count columns.

```mdx
<Table widths="25% auto 8rem" sort>

| Name | Description | Count |
| --- | --- | ---: |
| Drafts | Pages awaiting review | 12 |

</Table>
```

Separate widths with spaces or commas. Use `auto`, a positive percentage up to 100%, or a positive length in `px`, `em`, `rem`, or `ch`. Multiple `auto` columns share the remaining space. Omit `widths` for content-based sizing. Widths work with `filter`, `sticky`, and `sort` on the website. Markdown keeps the plain table.

## Select pages and sections for a build

Declare choices under `readerFilters.facets` and set `site.contentFilter`, for example `{ audience: [customer] }`. Mark shared pages with `audiences: [customer, internal]`, then wrap additional internal instructions in `<ForFacet audience="internal">` blocks. The customer build omits those blocks from HTML, Markdown, search, discovery, and expanded resources. An unfiltered build includes them.

Unmarked sections remain included; pages without a mark for a selected facet are excluded. Every facet attribute must match, with whitespace-separated alternative choices inside each attribute. This is additive information in selected builds, not replacement text. `<ReaderSection>` remains a browser visibility control and its content ships.

Portable export targets need their own `contentFilter`; PDF exports inherit the site's filter unless overridden. Selection reports stay in `.shoalrun/content-selection.json`, outside public output. See the [runnable audience example](example-configs/facet-sections/README.md) and [authoring selection guidance](skills/shoalrun-author/references/facet-selection.md).

## Match your brand

Use `site.logo`, `site.favicon`, and header settings for site identity. Choose a theme preset and configure `theme.palette`, `theme.mode`, and `theme.fonts`. Use `site.customCss` for changes beyond those settings. Customer profiles can supply deployment-owned branding without storing customer records in the shared source.

Local body and heading fonts registered through `theme.fonts` preload automatically. Custom font URLs include a content digest so browsers can cache them and fetch fresh files after font edits. Preloading starts the download earlier; first-visit layout movement still depends on the font metrics and connection.

Check controls and interactive states as well as article text: a dark header can contain light inputs, menus, and search results. Palette validation doesn't check arbitrary project CSS. See [themes and fonts](https://www.shoalrun.com/styling/themes), the [CSS reference](https://www.shoalrun.com/author/css), and [deployment profiles](DEPLOYMENT-PROFILES.md).

## Export styled PDFs

Export a page with `shoalrun export docs.config.yaml --format pdf --document guide.start --out pdf/page`, or omit `--document` for a complete selected publication. PDF exports respect publication coordinates, customer profiles, and the target's content filter (falling back to the site's filter). Set shared fonts, local print CSS, paper size, margins, cover, linked contents, and page numbering under `outputs.pdf`; named export targets can override those settings.

PDF generation needs an installed Chrome/Chromium executable, selected through `SHOALRUN_PDF_BROWSER` or `outputs.pdf.executablePath`. Ordinary package installation doesn't download a browser. PDF rendering runs offline with page scripts disabled.

Enable `outputs.html.pdf: { mode: print }` for a **Print PDF** page action on a static site. The browser fills a separate branded print view with the current article and uses `outputs.pdf` styling. Scripts, theme CSS, settings, and configured fonts/logo are shared across pages; builds generate no page PDFs or extra print documents and need no Chromium for this action. The action is off by default; an enabled mapping defaults to print mode. Configure its label, placement, include/exclude IDs, and optional `style` target; `pdf: false` suppresses a page. The original page remains unchanged. Native browser printing remains a fallback using website print CSS.

Generate a full manual with the CLI only when you want a downloadable PDF, then deliberately add it and its link to the static deployment. Explicit `{ mode: endpoint }` offers on-demand PDF downloads through the Node server; optional `style` selects a named target's PDF settings without changing page selection. Vercel supports print mode. Keep endpoint-mode private inputs behind the Node server or equivalent authenticated custom handler, never in generic public static serving. See [the runnable PDF example](examples/pdf/README.md).

## Independently versioned products

Projects can give each product its own version catalog and default version. Product publications carry a product, channel, version, and language; routes, document links, navigation, search, and content exports retain that scope. Existing projects without product catalogs keep their publication identities and routes.

Product catalogs and profile-aware development preview are available since `0.1.0-alpha.18`. The product names and versions below are an example configuration.

The header publication dropdown groups the published releases by product. It hides language labels when the edition has one language; set `site.publicationSelector.showLanguage: true` or `false` to override that display without changing publication identity.

```yaml
publications:
  defaults: { channel: production, language: en }
  channels:
    production: {}
  products:
    payments:
      label: Payments
      pathPrefix: /payments
      defaultVersion: v3
      versions:
        v3: { pathPrefix: /v3 }
        v2: { pathPrefix: /v2 }
    reporting:
      label: Reporting
      pathPrefix: /reporting
      defaultVersion: v1
      versions:
        v1: { pathPrefix: /v1 }
  enabled:
    - { product: payments, channel: production, version: v3 }
    - { product: payments, channel: production, version: v2 }
    - { product: reporting, channel: production, version: v1 }
```

Declare a page's product and version in its frontmatter; omitting its version selects that product's `defaultVersion`. To reuse a source across product releases, list explicit product/channel/version entries in `publications` instead of setting those fields at page level. A page with slug `/setup` in the Payments v3 publication above is published at `/payments/v3/setup`. Product selection does not grant feature access: page-level `requires` and section-level `<ForFeature>` still select content from the customer's feature grants.

An existing customer profile can narrow the shared enabled publications independently for each product:

```yaml
schemaVersion: 1
features: [] # Or declare SKU revisions and additional feature grants.
publications:
  enabled:
    - { product: payments, channel: production, version: v3 }
    - { product: reporting, channel: production, version: v1 }
```

The shared configuration must declare `profiles.manifest`, which defines the known features and SKU revisions. Each selected publication must be enabled by that configuration. Preview the customer edition directly:

```sh
npx --no-install shoalrun dev docs.config.yaml site-dist --profile customers/example.yaml --port 8770
```

The development server compiles the selected edition and watches its profile, SKU manifest, and declared assets, including files outside the project. Editing the profile rebuilds the edition and removes output that is no longer selected. The preview identifies the last successful edition. If a rebuild fails, it keeps that output and displays the failure on existing and newly opened pages. Reader views remain browsing controls; customer profile selection applies during compilation to HTML, Markdown, navigation, and indexes.

Agents can discover product scopes through MCP `get_publications` before searching. It returns a short, paginated list (20 publications and a 2,048-token budget by default), with only the relevant product labels and defaults. Search results supply scoped read arguments; catalogs are stored once in `documents.json`, rather than repeated in every page. Product-aware content exports use schema version 2; legacy exports remain version 1.

## Work with an agent

Shoalrun works with your existing coding agent. Its packaged skills cover setup, page authoring, components, recipes, walkthroughs, branding, and styled PDF exports. Use `skills list` to discover the skills included with your installed version:

```sh
npx --no-install shoalrun skills list
npx --no-install shoalrun skills read shoalrun-setup
```

Ask your agent to read the skill for the task. `skills list` returns names, descriptions, and local instruction-file paths. These commands read the skills; installing the npm package does not automatically install them into your agent. Expose complete folders through your agent's discovery directory. Copy complete folders into the skill directory supported by your agent, preserving existing skills and reviewing copied versions when upgrading. Give the project's agent instructions an exact path to load before editing, with direct file reading as a fallback. See [skill setup](https://www.shoalrun.com/contribute/agent-skills).

The editing workflow is to capture a baseline, edit source files, validate the changes, then review a local preview. From your documentation project directory:

```sh
npx --no-install shoalrun docs baseline --out .shoalrun/task-baseline.json
# Edit your pages and configuration.
npx --no-install shoalrun docs validate --baseline .shoalrun/task-baseline.json
```

Validation returns a report path. Pass that path to `shoalrun docs review` and `shoalrun docs preview`. Snapshot validation can render affected draft pages while preserving their draft access; ordinary site builds exclude drafts. Supply your own project writing and review requirements. Configured checks and custom plugins execute trusted project code; a validation copy is not an operating-system sandbox.

## Find documentation

Read the documentation bundled with your installed version without a provider key or website connection:

```sh
npx --no-install shoalrun --help
npx --no-install shoalrun docs search "Steps" --json
npx --no-install shoalrun docs read guide.component.steps --json
```

The bundled documentation is a reviewed, pinned snapshot. Its provenance lives in `agent-docs/SNAPSHOT.json`; it does not automatically follow the live site.

See the [authoring command reference](AUTHORING.md) for project inspection, validation, report schemas, and the public authoring API. Visit [shoalrun.com](https://www.shoalrun.com) for the full documentation; it may describe changes newer than your installed package.

## Build sites from shared content

Use separate entry configs with the same `site.contentDir` and shared `extends`
presets. Each site can have its own title, origin, base path, theme, navigation,
and output directory. `site.contentFilter` selects whole pages using any
configured `readerFilters` facet, including audience, product, area, subarea,
and custom facets. For example:

```yaml
extends: [./base.yaml]
site:
  title: Developer resources
  origin: https://developers.example.com
  contentFilter: { audience: [developer] }
```

Every named facet must match at least one selected choice. Unmarked pages are
excluded; mark shared pages with all applicable choices. Unknown or empty
selectors and selections with no published pages fail. Omit the selector to
publish all otherwise eligible pages. Keep navigation and links inside the
selected set. Selected pages retain their full body; this is page selection,
not section redaction or host authorization.

See [the runnable faceted-sites example](example-configs/faceted-sites/README.md)
for main, developer, and regional sites built from one source directory.

For deployment-owned SKU selections, direct or grandfathered feature grants, and
branding supplied outside the shared repository, see [deployment profiles](DEPLOYMENT-PROFILES.md).

## Enable semantic search

The default search uses a build-time inverted index in the browser, with no server or API key. Browser, CLI, and MCP keyword lookups share that engine. Term postings cover the published HTML article; the existing excerpt-oriented `search-index.json` remains available to custom consumers. To use
Shoalrun's semantic endpoint, select the included provider:

```yaml
outputs:
  html:
    search:
      provider: semantic
retrieval:
  embeddings:
    provider: voyage
    model: voyage-4-large
    queryModel: voyage-4-lite
    dimension: 1024
```

Set `VOYAGE_API_KEY` in the build and server environment, then run:

```sh
shoalrun build docs.config.yaml site-dist
shoalrun index site-dist --embed --config docs.config.yaml
shoalrun serve site-dist --search --config docs.config.yaml
```

No custom browser adapter or chat model is needed. The browser sends the selected
publication and reader view to the same-origin endpoint and uses keyword search
if it is missing or unavailable. Ordinary semantic queries call the embedding
provider; exact indexed symbols can use the keyword path. Keys stay server-side. Reindex changed content and restart the preview
after rebuilding indexes. Existing matching embedding inputs are reused.

Optional `search.rerank` selects a compatible typed-decision endpoint, model, and server credential variable. It can promote one existing search destination after publication and reader filtering. Exact titles, technical identifiers, and release-history queries retain their retrieval order; deadlines and model failures preserve the original results. No model or vendor is selected by default. See the [search configuration](https://www.shoalrun.com/author/search) for fields and limits.

`provider: semantic` configures the browser connection; production hosting still
needs a search endpoint. The current Vercel integration supplies search through
its chat-function deployment, which does not yet support deployment profiles.
A static deployment remains usable through keyword fallback. External search
services can continue to use `provider: custom`.

### Single-process search hosting

`serve --search` uses in-memory counters by default, with no external counter
service. Set `search.limits: false` to disable all search counters, or set an
individual limit to `false`. Custom Node hosts can supply a counter store and a
synchronous or asynchronous caller identity through
`@shoalrun/cli/search/server`.

For production on one persistent Node process behind an HTTPS gateway, opt in
with an explicit public origin and, for signed-in users, a trusted identity
header. See [Search hosting](SEARCH.md) for the exact command, gateway contract,
limit semantics, and restart behavior. The Vercel chat build workflow remains
unchanged; this doesn't
add standalone search-only Vercel packaging.

## Export content into an application

Export pages from the same source into a portable directory for an application's
help drawer, onboarding screens, or other content surfaces:

```sh
npx --no-install shoalrun export docs.config.yaml --out app/public/help --public-base /help/
```

The command writes `manifest.json`, resolved Markdown, passive HTML fragments,
referenced local assets, and `NOTICES.txt`. It does not require navigation,
facets, a previous website build, or a Shoalrun runtime in the app. Your app maps
stable document IDs to the exported files and owns its UI and routing.

For a reusable selection, define an `exports` target:

```yaml
exports:
  app-help:
    formats: [markdown, html]
    documents: [guide.api-keys, guide.billing]
    publicBase: /help/
```

Run `shoalrun export docs.config.yaml --target app-help --out app/public/help`.
Omit both `documents` and `resources` to export all eligible public pages in one enabled publication;
select an explicit publication when more than one is enabled. Export selection
is independent of the website's `site.contentFilter` and navigation. Selected
pages retain all reader sections as labeled static content. Tabs and walkthroughs
keep every panel or step. Interactive browser modules are not exported.

Document links use bundle locations and typed manifest targets for in-app routing.
Omitted documents need an eligible canonical website destination. `publicBase`
must match the bundle's app mount so images work from arbitrary app routes.
`/help/` is an example: choose another root-relative path, such as `/resources/`,
and update the app's manifest URL and server mount to match. The `--out`
filesystem directory can have a different name from the URL path.
Local assets default to the content directory; explicit `assetRoots` extend that
boundary. Remote images remain external and are reported. API material retains
the source-review gate; `--review` produces a review candidate and exits 2 when
approval is needed. Unavailable targets and unsupported content fail before an
older export is replaced.

See [the help-drawer example](examples/help-drawer/README.md) for a plain-JavaScript
consumer and local preview. The [export manifest schema](schemas/content-export.schema.json)
describes the file contract. Direct HTML insertion requires consumer-side ID and
reference rewriting for repeated instances; the content-delivery mount helper
provides that rewriting. Whole-page exports do not include
website navigation, search/chat runtimes, themes, or heuristic section resources.

## Content delivery

Content delivery extends export to selected pages, standalone sections, and named snippet instances. Applications can use the browser-safe client with a static manifest or a read-only REST endpoint. Static delivery requires no server or model provider.

```ts
import { openManifestContentSource } from '@shoalrun/cli/content';

const source = await openManifestContentSource({
  manifestUrl: '/content/releases/r42/manifest.json',
});
const resource = await source.get(
  { kind: 'section', documentId: 'guide.billing', sectionId: 'refunds' },
  { format: 'html' },
);
```

Heading-derived section IDs are the default. Optional explicit IDs preserve references across heading renames. Export comparisons report removed references when a previous manifest is supplied. Each opened source stays on one publication and revision; open a new source to update it.

See the [content-delivery example](examples/content-delivery/README.md) for resource selection, instance-safe HTML mounting, and a complete local preview. The example also runs the REST adapter and demonstrates `openRestContentSource` with the same reading interface. See the [OpenAPI contract](schemas/content-rest.openapi.json) for the HTTP API. Authentication, search, and production hosting remain application concerns.

## Write a serving adapter

Portable discovery bundles let an independent MCP server consume selected
Markdown, publication metadata and a portable search feed without Node at runtime.
Build an MCP-enabled site, then run `shoalrun mcp export site-dist --out discovery-bundle`.
The built-in Node handler can also be embedded through `@shoalrun/cli/mcp/server`.
Keep each audience bound to its own bundle and handler.

The [serving adapter contract](ADAPTERS.md) separates documentation discovery from
the existing in-app content export and REST contracts. See the
[dual-audience example](examples/dual-audience-serving/README.md) for customer and
internal builds plus a separately filtered customer application export, and the
[Python reference adapter](adapters/serving/python/README.md) for an independent runtime.
Serving adapters require Shoalrun 1.3.0 or newer. Existing Node serving remains supported.

## Publish discovery files

Set `site.origin` to the HTTPS origin (for example, `https://example.github.io`)
and `site.basePath` to the mount path (for example, `/my-docs`). With indexing
enabled, the origin enables canonical URLs and an XML sitemap. The generated
`llms.txt` links to that sitemap when available. Without an origin, Shoalrun
still publishes Markdown and documentation indexes, but omits the sitemap.

For a site mounted below a path, the generated `robots.txt` lives under that
path. Crawlers consult `/robots.txt` at the host root; configure that file at
the host level if needed. A project-path robots file does not control the host.

Shoalrun generates `llms.min.txt` and `llms.txt`, not `llms-full.txt`. Any custom
full-document export must rewrite source-relative links to published URLs and
retain each document's public source URL. Write page summaries that describe
which questions the page answers; the generated indexes reuse those summaries.

Compact discovery indexes have a 2,000-token limit (`cl100k_base`). Small sites
list pages directly. Larger sites link to topic indexes, grouped by publication
and primary taxonomy area (or page type when no area is declared). Growing topics
split into narrower indexes automatically. Follow a matching topic or title range
until you reach a page; every published page remains reachable, including pages
outside navigation. Standalone sections retain their sizes and full-page links.
Navigation-section indexes use the same limit. `llms.txt` remains the complete
catalog and is optional for topic-based discovery. Consumers must follow index
links instead of assuming every page appears directly in `llms.min.txt`.

The limit applies to each index response, not an entire multi-step reading session.
An individual title or summary too large to fit an index produces an explicit
build error rather than silently dropping content.

## Verification dates

Set `verified` only after checking a page's technical claims. It is separate from
`updated`, which records content revision. Both appear as labeled `<time>` elements
in the standard HTML page header, and as dates in Markdown and `documents.json`.
Builds never assign `verified`.

```yaml
updated: 2026-10-28
verified: 2026-10-27
showVerified: false
```

`showVerified` defaults to `true`. Set it to `false` to hide the verification date
in HTML only; Markdown and manifest metadata retain it. Set
`frontmatter.defaults.showVerified: false` in project configuration for a shared
default, then override it with `showVerified: true` on individual pages. A layout
with a Hero replaces the standard page header and does not display its dates.

## Upgrade from the earlier private registry

If you previously used the private GitHub Packages alpha, check `npm config get @shoalrun:registry`. Remove or replace any `@shoalrun:registry=https://npm.pkg.github.com` entry in your project or user `.npmrc`. You can explicitly select the public registry for the upgrade:

```sh
npm install --save-dev --save-exact @shoalrun/cli@1.5.1 --@shoalrun:registry=https://registry.npmjs.org
```

Commit the updated package manifest and lockfile together. Check that the lockfile resolves `@shoalrun/cli` from `registry.npmjs.org`. Keep any credentials needed by other private dependencies; Shoalrun itself no longer needs a package token.

## Status and development

Shoalrun 1.0 is the stable release line. Pin exact versions and review release notes for configuration or output-contract changes. Older release lines aren't maintained. Creating and previewing a basic site does not require a model provider or Chrome. Optional provider-backed features require their own configuration.

Shoalrun is maintainer-led and does not accept unsolicited pull requests at this time. The [repository development instructions](https://github.com/shoalrun/shoalrun#develop-the-framework) explain how to build and test your own checkout or fork.

Pin an exact package version and read the [changelog](CHANGELOG.md) before upgrading. Rebuild and check HTML, Markdown, links, and any application consuming exported content before deploying. See the [contribution policy](https://github.com/shoalrun/shoalrun/blob/main/CONTRIBUTING.md) and [security policy](https://github.com/shoalrun/shoalrun/blob/main/SECURITY.md) for reporting problems and project trust boundaries.

## License

Copyright 2026 Casey Smith. This package is licensed under [Apache-2.0](LICENSE). Your authored site content keeps its own license. Built sites contain runtime assets and may contain copied template text; retain applicable licenses and third-party notices when distributing them.
