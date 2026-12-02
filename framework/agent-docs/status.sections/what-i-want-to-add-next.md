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

Parent page: [Full Markdown page](/status.md)

Shoalrun publishes documentation for people and agents from the same source. This site is built with it. Install the public `@shoalrun/cli` npm package through [Getting started](https://www.shoalrun.com/start.md). No account or package token is needed.

This site uses CLI `1.3.1`, from the released 1.x line. The capabilities below describe that version. Experimental features are identified separately; a released package doesn't make every feature stable. Pin an exact release and review the [changelog](https://www.shoalrun.com/changelog.md) before upgrading.

The [features overview](https://www.shoalrun.com/features.md) summarizes the platform on one page.

## What I want to add next

- **Optional vector-store connections.** Add adapters for customers’ own vector stores for semantic search. Keep file-based indexes as the default, and preserve document identity, publication filtering, updates, and deletions across storage options. Content exports should remain usable without a vector store.
- **Improve visual navigation.** Refine layout sizing, label collisions, dense graph views, filtering, relationship explanations, and accessibility as we try the experimental explorer on larger documentation sets.
- **Custom access control.** Add connectors for customers’ own role-based access control (RBAC) systems, with consistent access decisions across HTML, Markdown, search, downloads, and MCP.

These are intended additions, without a promised release date.
