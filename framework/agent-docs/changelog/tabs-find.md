---
id: change.tabs-find
title: Find text in inactive tabs
summary: Browser Find reveals matching tabs in supporting browsers, and
  development tooling includes a Picomatch security fix.
type: changelog-entry
area:
  - components
  - project
subarea:
  - components-procedures
  - project-releases
canonical: /changelog/tabs-find
date: 2026-11-18
releaseVersion: 1.3.1
---

# Find text in inactive tabs

> Documentation index: [llms.min.txt](https://www.shoalrun.com/llms.min.txt) · Document manifest: [documents.json](https://www.shoalrun.com/documents.json)

Navigation section: [Project](https://www.shoalrun.com/.well-known/shoalrun/navigation/project-updates-50f26fe22670.txt) (ID: project-updates). [All sections and pages](https://www.shoalrun.com/llms.min.txt)

Breadcrumbs: [Project](https://www.shoalrun.com/status.md) > Changelog > 1.3.1: Find text in tabs

**Published: 2026-11-18.**

**Version: 1.3.1.**

Upgrade to CLI `1.3.1` and rebuild your site. No authoring or configuration changes are required.

## [Find text in inactive tabs](https://www.shoalrun.com/author/components/tabs.md)

Browser Find (Ctrl+F / Cmd+F) now reveals the tab containing a match in supporting browsers. Keyboard controls, synchronized selections, equal-height layouts, and printing retain their expected behavior.

## [Fix a development-tool vulnerability](https://github.com/advisories/GHSA-fc5q-39xc-vjpf)

Patched Picomatch in the development documentation checks to address **CVE-2026-112366**. Crafted repeated-wildcard patterns now use safe literal handling to prevent excessive regular-expression backtracking.
