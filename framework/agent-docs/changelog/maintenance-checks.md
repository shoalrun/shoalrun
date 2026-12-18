---
id: change.maintenance-checks
title: Security checks for Shoalrun releases
summary: Shoalrun now checks for unexpected dependencies and install scripts
  before publication. Existing projects need no changes.
type: changelog-entry
area: project
subarea: project-releases
canonical: /changelog/maintenance-checks
date: 2026-12-18
releaseVersion: 1.5.1
---

# Security checks for Shoalrun releases

> Documentation index: [llms.min.txt](https://www.shoalrun.com/llms.min.txt) · Document manifest: [documents.json](https://www.shoalrun.com/documents.json)

Navigation section: [Project](https://www.shoalrun.com/.well-known/shoalrun/navigation/project-updates-50f26fe22670.txt) (ID: project-updates). [All sections and pages](https://www.shoalrun.com/llms.min.txt)

Breadcrumbs: [Project](https://www.shoalrun.com/status.md) > Changelog > 1.5.1: Release security checks

**Published: 2026-12-18.**

**Version: 1.5.1.**

Shoalrun 1.5.1 adds checks to the way we build and publish the CLI. Existing projects need no configuration changes. The minimum Node.js version remains 22.12.0.

Before we publish a release, we check for unexpected packages and install scripts. Builds run without publishing or deployment credentials. Our docs project now uses a Node.js script for the quickstart check, so installing the project no longer downloads extra browser drivers. You can still use [Doc Detective with `audit.tests`](https://www.shoalrun.com/publish/audit.md).

If you manage a build machine or server, check the [December Node.js security updates](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases) separately from the CLI upgrade.
