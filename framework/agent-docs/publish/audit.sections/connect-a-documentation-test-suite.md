---
id: guide.audit
title: Audit a docs project
summary: Run project tests and local API representation checks with one CI command.
type: how-to
area: quality
subarea: quality-audits
canonical: /publish/audit
---

# Audit a docs project

> Documentation index: [llms.min.txt](https://www.shoalrun.com/llms.min.txt) · Document manifest: [documents.json](https://www.shoalrun.com/documents.json)

Navigation section: [Docs](https://www.shoalrun.com/.well-known/shoalrun/navigation/docs-50f26fe22670.txt) (ID: docs). [All sections and pages](https://www.shoalrun.com/llms.min.txt)

Breadcrumbs: [Docs](https://www.shoalrun.com/what-is-shoalrun.md) > Publish and maintain > Audit a docs project

**Updated: 2026-12-18.**

Parent page: [Full Markdown page](/publish/audit.md)

**Page reading path** — these links apply to the full page.

**Next steps**

- [Evaluate agent tasks against your docs](https://www.shoalrun.com/publish/evals.md) — Add task definitions and reviewed result reports to the audit.

- [Use Manni with Shoalrun](https://www.shoalrun.com/publish/manni.md) — Add conditional editorial metadata checks through an audit hook.

Run `shoalrun audit` from a project directory before publishing. The command combines tests that your project configures with Shoalrun's build and API representation checks. It reports each result as JSON and exits with code `1` if any result fails.

From `framework/`, this example needs no extra setup after `npm run build`:

```sh
node dist/cli.js audit example/docs.config.yaml
```

With no `audit` setting, Shoalrun runs the API source and focused-contract audits and builds the site. No project test commands run until you configure them.

## Connect a documentation test suite

Use `audit.tests` with any installed command that exits nonzero on failure. For example, run a Node.js test file relative to your configuration file.

```yaml title="docs.config.yaml"
audit:
  tests:
    - id: quickstart
      run: [node, --test, tests/quickstart.test.mjs]
```

If you already use Doc Detective, set `run` to `[npx, --no-install, doc-detective, --config, .doc-detective.json, --exit-on-fail]`. Include [the failure flag](https://docs.doc-detective.com/docs/ci/reporters-and-artifacts) so failed tests fail the audit.

Doc Detective can [download drivers and browser tools](https://docs.doc-detective.com/docs/get-started/installation) outside your project lockfile. Set `DOC_DETECTIVE_AUTOINSTALL=0` before installing it to skip those downloads during installation. Tests can still download tools on demand. Run trusted tests in an isolated environment without publishing credentials and review any extra dependencies.

Configured test commands run before Shoalrun's temporary site build. If a tool needs a built or deployed site, run it as a separate step after building or deploying. Shoalrun doesn't define a competing documentation assertion format or CLI, HTTP, or browser test engine.
