---
id: guide.home
title: Shoalrun
summary: Build a documentation site for people and readable Markdown for agents
  from one source.
type: overview
area: project
subarea: project-overview
canonical: /
---

# Shoalrun

> Documentation index: [llms.min.txt](https://www.shoalrun.com/llms.min.txt) · Document manifest: [documents.json](https://www.shoalrun.com/documents.json)

**Updated: 2026-11-22.**

**Docs for people. Context for agents.**

Shoalrun compiles product and API docs into a website for people and readable Markdown for agents. One source, with checks before you publish.

- [Get started](https://www.shoalrun.com/start.md)
- [How it works](https://www.shoalrun.com/what-is-shoalrun.md)
- [Status and limits](https://www.shoalrun.com/status.md)

## Readable output, with checks you can inspect

Write Markdown, supported MDX, and optional local OpenAPI. People get navigation and interactive components. Agents get readable pages, discovery indexes, and manifests with stable document IDs and byte digests.

Tabs become labeled sections in Markdown. A component without a Markdown representation stops the build. [See what an agent gets](https://www.shoalrun.com/publish/agent-friendliness.md).

## Check both audiences before you publish

A normal build makes no model calls or network requests. Install the public npm package without an account or token. Pin an exact release and review [upgrade notes](https://www.shoalrun.com/changelog.md) before updating.

[Project checks](https://www.shoalrun.com/publish/audit.md) find structural problems such as broken links and unsupported components. Review the facts and both reading formats yourself; a passing check doesn't establish accuracy.

## Put your docs inside your product

The same source can supply a help drawer, complete task recipes, or several documentation sites. Stable document IDs keep internal links connected when source files move; composable configuration lets sites share settings.

Follow a guide for the task you need, or browse the [features overview](https://www.shoalrun.com/features.md).

- [Content delivery](https://www.shoalrun.com/content-delivery.md)

  Deliver pages, sections, and snippet instances to applications from one reviewed content bundle.

- [Understand ingredients, recipes, and cookbooks](https://www.shoalrun.com/author/recipes.md)

  See how reusable source instructions become complete recipe pages that a cookbook helps readers choose.

- [Organize project configuration](https://www.shoalrun.com/configuration.md)

  Learn how Shoalrun resolves config files, layers presets, tracks path origins, and applies page defaults before building publications.
