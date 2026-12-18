---
id: change.maintenance-checks
title: Node.js security updates and release safeguards
summary: Update Node.js separately from the CLI. Shoalrun also tightens checks
  on build dependencies and limits access to release credentials.
type: changelog-entry
area: project
subarea: project-releases
canonical: /changelog/maintenance-checks
date: 2026-12-18
releaseVersion: 1.5.1
---

# Node.js security updates and release safeguards

> Documentation index: [llms.min.txt](https://www.shoalrun.com/llms.min.txt) · Document manifest: [documents.json](https://www.shoalrun.com/documents.json)

Navigation section: [Project](https://www.shoalrun.com/.well-known/shoalrun/navigation/project-updates-50f26fe22670.txt) (ID: project-updates). [All sections and pages](https://www.shoalrun.com/llms.min.txt)

Breadcrumbs: [Project](https://www.shoalrun.com/status.md) > Changelog > 1.5.1: Node.js and release security

**Published: 2026-12-18.**

**Version: 1.5.1.**

Update Node.js separately from Shoalrun to get the [December security fixes](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases). On Node.js 22, use **22.24.0** or later. On Node.js 24, use **24.24.0** or later. Check your local machine, CI runners, and any server where you run Shoalrun. Installing CLI `1.5.1` won't update Node.js. Existing projects need no configuration changes.

## Build and release safeguards

We updated the docs project's Node.js pin to 24.24.0. Our CI workflows check for the latest Node.js 22 patch. They pin actions to exact commits and verify downloaded tools by checksum. Release checks flag unexpected install scripts and packages. Builds use a separate home directory and npm cache. Their environment excludes publishing and deployment credentials.

## [External test dependencies](https://www.shoalrun.com/publish/audit.md)

A Node.js script now runs our quickstart check. Installing the docs project no longer downloads Doc Detective’s optional browser drivers outside the lockfile. You can still use Doc Detective through `audit.tests`.
