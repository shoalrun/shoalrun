---
id: guide.status
title: Project status
summary: Current capabilities, planned features, and known limits.
type: reference
area: project
subarea: project-overview
canonical: /status
---

# Project status

> Documentation index: [llms.min.txt](https://www.shoalrun.com/llms.min.txt) · Document manifest: [documents.json](https://www.shoalrun.com/documents.json)

Navigation section: [Project](https://www.shoalrun.com/.well-known/shoalrun/navigation/project-updates-50f26fe22670.txt) (ID: project-updates). [All sections and pages](https://www.shoalrun.com/llms.min.txt)

Breadcrumbs: [Project](https://www.shoalrun.com/status.md) > Project > Project status

**Updated: 2026-11-22.**

Shoalrun publishes documentation for people and agents from the same source. This site is built with it. Install the public `@shoalrun/cli` npm package through [Getting started](https://www.shoalrun.com/start.md). No account or package token is needed.

This site uses CLI `1.3.1`, from the released 1.x line. The capabilities below describe that version. Experimental features are identified separately; a released package doesn't make every feature stable. Pin an exact release and review the [changelog](https://www.shoalrun.com/changelog.md) before upgrading.

The [features overview](https://www.shoalrun.com/features.md) summarizes the platform on one page.

## What works today

- **One source, two reading formats.** Markdown and supported MDX components produce a browser site and a [Markdown copy of every page](https://www.shoalrun.com/publish/agent-friendliness.md). Generated indexes, manifests, and section resources help agents discover and read the content without running the site’s JavaScript.

- **Structured authoring.** Templates, reusable snippets, custom metadata, and composable configuration support guides and reference pages. Stable page IDs connect links, cards, navigation, and related reading. [Recipes and cookbooks](https://www.shoalrun.com/author/recipes.md) combine reusable instructions into complete workflows. [Agent authoring tools](https://www.shoalrun.com/author/agents.md) provide project discovery, source context, draft previews, and local validation for your existing coding agent.

- **Rich documentation pages.** Built-in [components](https://www.shoalrun.com/author/components.md) include tabs, callouts, tables, code walkthroughs, steps, timelines, and API embeds, with defined Markdown output. [Diagrams](https://www.shoalrun.com/author/components/diagrams.md) render D2 and Mermaid syntax as SVG during the build; Pele renders the Mermaid diagrams. Markdown retains the diagram source and explanation.

- **Code highlighting and PDFs.** Register [custom code languages](https://www.shoalrun.com/author/components/code-blocks.md) and offer [styled page printing or PDF exports](https://www.shoalrun.com/publish/pdf.md), including optional publication manuals and the `shoalrun-pdf` agent skill.

- **Reader controls.** [File trees](https://www.shoalrun.com/author/components/file-tree.md) have expandable folders and keyboard navigation. [Collapsible groups](https://www.shoalrun.com/author/components/collapsible.md) join related disclosures without gaps. Authors can synchronize related [tabs](https://www.shoalrun.com/author/components/tabs.md) and add captions or expanded viewing to [images](https://www.shoalrun.com/author/components/images.md).

- **Configurable sites.** Themes, palettes, layouts, headers, and footers shape the presentation. [Navigation tabs](https://www.shoalrun.com/author/navigation.md) organize larger sites into sections. Explicit [versions and languages](https://www.shoalrun.com/publish/publications.md) publish separate page variants, while reader views tailor navigation and marked content to different audiences.

- **API documentation.** [OpenAPI sources](https://www.shoalrun.com/publish/api-references.md) supply reference pages, named examples, request samples, and contracts for individual operations. Authors can combine generated references with guides and review imported API content before publishing it.

- **SDK references.** [Code API references](https://www.shoalrun.com/api-docs/code-references.md) use Python source and docstrings, [TypeScript declarations and JSDoc](https://www.shoalrun.com/api-docs/typescript-references.md), or a converter snapshot. Choose separate symbols, inline class/module pages, and an optional complete reference, with linked types and field defaults.

- **Search and documentation tools.** Built-in search works in the browser without a model key. Experimental [semantic search and cited answers](https://www.shoalrun.com/search-and-chat.md) use your configured providers. Read-only [Model Context Protocol (MCP) tools](https://www.shoalrun.com/publish/mcp.md) let agents search and read pages or sections. They run through a local stdio process or a public HTTP endpoint on Node or Vercel.

- **Publishing and measurement.** Local previews and checks support static publishing, with Node and Vercel serving options. Optional [browser analytics](https://www.shoalrun.com/author/analytics.md) and [HTTP MCP analytics](https://www.shoalrun.com/publish/mcp-analytics.md) send events through adapters to your chosen service. Both are off by default; their guides describe the event fields, filtering, and configuration.

- **Experimental visual navigation.** [Explore the docs](https://www.shoalrun.com/explore.md) offers circles, expandable branches, arcs, a relationship matrix, and a force layout. The views use declared page categories and reading relationships, including authored explanations. Agents can read the same metadata and relationships through the document manifest without running the visualization.

## Product publications and customer previews

Since 0.1.0-alpha.18

Product publications add independent versions, defaults, and exact product-release selection in customer profiles. They also add a grouped publication dropdown, optional language labels, and `dev --profile` edition previews. Search and content identity retain product scope; MCP adds compact publication discovery, and product-aware delivery uses version 2 contracts. Existing productless identities and version 1 delivery contracts remain supported.

Follow [publications](https://www.shoalrun.com/publish/publications.md) and [customer editions](https://www.shoalrun.com/publish/deployment-profiles.md) for the release-specific configuration. The [features overview](https://www.shoalrun.com/features.md) shows how these capabilities fit together.

## What I want to add next

- **Optional vector-store connections.** Add adapters for customers’ own vector stores for semantic search. Keep file-based indexes as the default, and preserve document identity, publication filtering, updates, and deletions across storage options. Content exports should remain usable without a vector store.
- **Improve visual navigation.** Refine layout sizing, label collisions, dense graph views, filtering, relationship explanations, and accessibility as we try the experimental explorer on larger documentation sets.
- **Custom access control.** Add connectors for customers’ own role-based access control (RBAC) systems, with consistent access decisions across HTML, Markdown, search, downloads, and MCP.

These are intended additions, without a promised release date.

## Current limits

- **Upgrade checks.** Pin exact versions and review release notes before upgrading. Rebuild and verify the site and application content consumers before deploying. Older release lines aren't maintained; experimental features keep their lifecycle labels.
- **Component extensibility.** [Trusted custom components](https://www.shoalrun.com/author/components/custom.md) lower into shared content, with a portable authoring skill. Arbitrary executable MDX remains unsupported. Project CSS, browser modules, and configured build extensions are trusted project code.
- **API coverage.** OpenAPI and JSON Schema support is partial; check the [support reference](https://www.shoalrun.com/api-docs/support.md) against your source. Request examples are copyable, but Shoalrun doesn't provide a live API explorer that sends requests.
- **Private content.** Reader views don't restrict access to published files. Shoalrun has no built-in reader authentication, and its HTTP MCP endpoint currently serves one selected public publication. Host-level authorization is a separate responsibility.
- **Managed services.** Shoalrun doesn't provide managed hosting, translation, or chat. Versions and translations need explicit authored variants. Optional model and analytics services need your own configuration and accounts.

Automatic skill generation and general agent orchestration are [deliberate non-goals](https://www.shoalrun.com/non-goals.md). Authors remain responsible for the accuracy and usefulness of their documentation.

## Related reading

### Reference while working

- [Evaluate agent tasks against your docs](https://www.shoalrun.com/publish/evals.md) — Evaluate realistic tasks against the built documentation.

- [Connect an MCP client](https://www.shoalrun.com/publish/mcp.md) — Configure and test the implemented stdio documentation tools.

### Related topics

- [Non-goals](https://www.shoalrun.com/non-goals.md) — Distinguish deliberate scope limits from deferred features.

- [Changelog](https://www.shoalrun.com/changelog.md) — Check implemented capabilities and the remaining release work.

- [Navigation, page layouts, and browser analytics](https://www.shoalrun.com/changelog/2026-10-16-navigation-layouts.md) — Check the current capabilities and limits.
