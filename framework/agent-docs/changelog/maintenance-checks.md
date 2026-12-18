---
id: change.maintenance-checks
title: Security checks for Shoalrun releases
summary: This patch strengthens security checks for the CLI package. You can
  upgrade without changing your project.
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

Before publishing the CLI, we now check for unexpected packages and scripts that could run during installation. You can upgrade to 1.5.1 without changing your docs or configuration.

We recommend installing the latest [Node.js security patch](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases) for your supported version of Node.js.
