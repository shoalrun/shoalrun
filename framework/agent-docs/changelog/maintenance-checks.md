---
id: change.maintenance-checks
title: Documentation checks and dependency verification
summary: Run the quickstart check with Node.js and review external test dependencies.
type: changelog-entry
area: project
subarea: project-releases
canonical: /changelog/maintenance-checks
date: 2026-12-18
releaseVersion: 1.5.1
---

# Documentation checks and dependency verification

> Documentation index: [llms.min.txt](https://www.shoalrun.com/llms.min.txt) · Document manifest: [documents.json](https://www.shoalrun.com/documents.json)

Navigation section: [Project](https://www.shoalrun.com/.well-known/shoalrun/navigation/project-updates-50f26fe22670.txt) (ID: project-updates). [All sections and pages](https://www.shoalrun.com/llms.min.txt)

Breadcrumbs: [Project](https://www.shoalrun.com/status.md) > Changelog > 1.5.1: Documentation checks

**Published: 2026-12-18.**

**Version: 1.5.1.**

Upgrade to CLI `1.5.1` to get the updated bundled guides. Existing projects need no configuration changes.

## [Review external test dependencies](https://www.shoalrun.com/publish/audit.md)

Shoalrun’s documentation project now checks its quickstart with Node.js and the installed CLI. It no longer installs Doc Detective or its browser drivers. You can still use Doc Detective or another test suite through `audit.tests`.

The project also verifies CI downloads and checks for unexpected dependencies during release preparation.
