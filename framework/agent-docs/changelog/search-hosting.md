---
id: change.search-hosting
title: Search hosting and caller limits
summary: Run search on one Node process, choose counter storage, and identify
  signed-in callers.
type: changelog-entry
area:
  - discovery
  - publishing
  - project
subarea:
  - discovery-search
  - publishing-hosting
  - project-releases
canonical: /changelog/search-hosting
date: 2026-12-02
releaseVersion: 1.4.0
---

# Search hosting and caller limits

> Documentation index: [llms.min.txt](https://www.shoalrun.com/llms.min.txt) · Document manifest: [documents.json](https://www.shoalrun.com/documents.json)

Navigation section: [Project](https://www.shoalrun.com/.well-known/shoalrun/navigation/project-updates-50f26fe22670.txt) (ID: project-updates). [All sections and pages](https://www.shoalrun.com/llms.min.txt)

Breadcrumbs: [Project](https://www.shoalrun.com/status.md) > Changelog > 1.4: Search hosting and limits

**Published: 2026-12-02.**

**Version: 1.4.0.**

Upgrade to CLI `1.4.0`, rebuild and reindex your site, and restart the search server. Local search now applies the configured limits; set `search.limits: false` if your host already manages usage.

## [Host search on one Node process](https://www.shoalrun.com/publish.md)

Run `serve --search` behind an HTTPS gateway with an explicit public origin. Search uses in-memory counters by default, so a single-process deployment doesn't need an external counter service. Counters reset when the process restarts.

## [Choose limits and caller identity](https://www.shoalrun.com/author/search.md)

Disable all limits or individual dimensions, keep a site-wide daily ceiling, or supply a shared counter store from your Node application. Use a stable signed-in user ID through a trusted gateway header or an asynchronous host callback so people sharing a network have independent allowances.

## Dependency updates

Updated `cross-spawn` and `ws` in the package dependency lock, and the XML parser in the documentation tooling, to address current security advisories. Reinstall from the updated lockfile when maintaining either source project.
