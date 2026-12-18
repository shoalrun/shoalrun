# Release checklist

Shoalrun 1.x is the stable release line. This checklist describes release preparation; checked source and a successful build are not evidence that a package has been published or a site deployed.

## 1.4.0 release scope

Support single-process search with optional external counters, disabled limit
dimensions, host-supplied user identity, and gateway-hosted production serving.
Keep existing shared-store deployments compatible, protect private search data,
and publish the matching configuration, hosting, and API documentation. Keep the
full and production npm audit gates without advisory exemptions.

## Coordinated release command

Run from the framework repository with the documentation checkout beside it:

```sh
npm run release -- 1.4.0
```

This prepares versions, builds a bootstrap compiler, exports and imports the
reviewed docs snapshot with its exact source commit, certifies the final package,
installs that same archive with the website's exact dependency lock, checks
dependency advisories, and checks the full prebuilt site.
It creates local commits for release preparation. Start with a reviewed working
tree; keep independent feature and prose changes in their own commits.

On macOS, the command prevents idle sleep for its own lifetime and releases that
assertion when it exits. The command reads existing provider credentials from the docs `.env.local`
without logging values. Use a normal terminal with network access, a browser
executable, npm authentication, and the existing linked Vercel project. It never
creates hosted CI or a new hosting project. Generated state and logs stay under
`.shoalrun/releases/VERSION/`.

In an interactive terminal, review the summary and `answer-review.json`, then
approve publication, both source pushes, and deployment once. `--prepare` stops
before that approval. For a reviewed noninteractive run, pass `--publish --approve
PLAN_ID` using the exact ID printed by preparation. Approval binds the package
checksum, both commits, site build, and answer-card digest.

Rerun the same command after a failure; completed stages are reused. An ambiguous
npm upload or deployment is verified without repeating the mutation. `--status`
reports progress; `--plan` lists steps without changing source. Source changes
invalidate a checkpoint: use `--new-attempt` after reviewing them. Keep previous
artifacts and reports. `--retry PHASE` repeats that phase and its successors
before any publication attempt, while preserving prior logs.

The snapshot handoff records the actual installed bootstrap archive, rather than
claiming it was built with an older registry pin. The final archive must contain
the identical compiler and package files, with only `agent-docs` changed. Final
site builds use the exact final archive and a registry-form dependency lock.
This removes the package/docs cycle without weakening provenance or publishing
an intermediate package.

## Before the first public release

- Review every Git ref and its reachable history that will become public for credentials, private material, and unintended artifacts. Review findings individually; preserve attribution and license notices.
- Confirm that bundled dependencies, fonts, examples, and documentation carry their applicable licenses and provenance.
- Prepare the security policy before changing repository visibility. GitHub private vulnerability reporting is available for public repositories. Enable it immediately after making the repository public, then verify the reporting action before announcing the launch. Recheck `SECURITY.md`.
- Review the README, contribution policy, package metadata, and public links from a newcomer's perspective. Website-source access must not be required to report documentation problems.
- Complete public package distribution separately: choose the public registry, update installation instructions and package access, then verify installation without credentials or custom registry configuration.
- Ask new users to follow the showcase quickstart, import an API description, and use the bundled skills with their own agent. Record and fix reproducible obstacles; do not substitute maintainer familiarity for these trials.

## Prepare a version

1. Review the final source diff and update the package version, lockfile, and changelog together. Keep dated release notes accurate and include upgrade instructions for changed behavior.
2. Update versioned installation examples. Keep the documentation snapshot pinned to a reviewed source commit; use the explicit import workflow when updating it.
3. Build once for the final source inputs. Run compiled regression tests and skill validation, then certify the isolated package installation with `npm run authoring:package-check`. Check affected HTML, Markdown, accessibility, and output consumers.
4. Inspect the actual package inventory and archive. Exclude credentials, local instructions, caches, test output, and unintended files; retain required notices. Verify the archive's version and integrity.
5. Publish the reviewed artifact through the authorized release process. Confirm the registry version and integrity and test the installed package. Record a matching source tag and release notes; do not label an unpublished artifact as released.
6. Synchronize the reviewed release source to the public default branch through a fast-forward or reviewed PR. Push the tag for the exact artifact source commit. Keep unfinished follow-up work separate. Verify GitHub's package version, install examples, changelog and bundled-documentation provenance; publishing to npm does not update the repository. Do not force-push over intervening work.

Release tooling must treat registry verification and source synchronization as
required completion steps. Create the annotated `vVERSION` tag at the exact
artifact source commit and push it atomically with `main`. After any registry
processing delay, resume source synchronization once the checksum matches;
checking npm alone cannot complete a release. Retry synchronization without
uploading the package again.

For release tooling that records `plan.json`, the reviewed artifact and matching
`verified.json` together, use the resumable finalizer after registry publication:

```sh
node framework/scripts/complete-release.mjs --plan PATH_TO_REVIEWED_PLAN_JSON
```

It requires the full verification receipt, checks both local artifact hashes and
registry integrity, then pushes the source and annotated tag atomically without
force or checkout changes. It verifies the remote state and writes
`completed.json` beside the plan. Rerunning it never uploads an npm package.
Release scripts using this receipt format must invoke this finalizer after
publication, including when resuming after a registry processing delay.

Run the completion check using the reviewed artifact's recorded values:

```sh
node framework/scripts/check-release.mjs --version VERSION --commit FULL_SOURCE_COMMIT --integrity REVIEWED_SHA512
```

This checks registry integrity and the actual remote tag, including its annotated
commit target. Remote `main` must contain that commit. A missing tag, a tag for
different source, or an unpublished package fails the check. Keep its successful
report with the release evidence before reporting the package release complete.
Do not move a published version tag to a later documentation-only commit.

For a coordinated docs release, track website completion separately: upgrade the
exact registry dependency and current installation examples, pass release input
checks, build and check the production bundle, review generated answers, upload
prebuilt output, and verify the live build identity and changed content. Retain
the reviewed build identity with the release evidence. Until those checks pass,
report the package and website states separately.

Repository publication, package publication, and website deployment are separate operations. Hosted workflows remain manual. Do not enable automatic releases or deploy the website as a side effect of a source change.

Check current dependency advisories in both repositories with `npm audit` and `npm audit --omit=dev`. The coordinated command runs both checks for the framework and documentation project, including their development tools. Review findings and their applicability before changing dependencies. A clean advisory report does not replace source review or behavioral tests.

Before each release, review the open [Picomatch upstream watch](framework/vendor/picomatch-v4/PATCH.md#upstream-watch-open).
The coordinated release runs `node framework/scripts/check-picomatch.mjs`
after both npm audits in each repository. It compares the two development forks
and checks their upstream version against OSV under the original package name.
An advisory, incomplete lookup, or mismatch stops preparation. Review upstream
releases and the removal checklist before changing the matcher.

## Verify the result

Confirm the package's quickstart works for its intended audience and its bundled documentation matches that version. If the website is also deployed, verify the live build identity, HTML and Markdown URLs, discovery resources, and any enabled hosted services. Report known limitations explicitly.

## npm distribution tags

Stable releases advance `latest`. Prereleases update their named channel and
advance `latest` only when it is absent or points to an older prerelease. A
stable `latest` and newer named-channel tags aren't moved backwards. Git version
tags remain annotated `vVERSION` tags at the reviewed artifact source commit.

The coordinated runner verifies distribution tags after registry checksum
confirmation. That checkpoint can resume without uploading an existing version
again. It uses the terminal for npm authentication/OTP when a tag update needs it.

## Install and credential checks

Run `node .github/scripts/check-install.mjs framework` before installing and
repeat with `--installed` afterward. In the docs checkout use `.` in place
of `framework`. Keep both scripts in sync. Review new lifecycle scripts,
changes to allowed versions, registry sources, and any package added outside
the lockfile. The docs Node package installs a platform binary separately.
The check covers local dependency trees and can't detect arbitrary downloads
to external caches. Use a clean, isolated runner for untrusted changes.

The release driver passes provider keys only to the production docs build.
It reads those keys from the environment or the docs project's local env file
without importing that file into the parent process. npm publication and
Vercel commands use separate environments. Installation, validation, and production builds use a private home directory
and npm cache for each release attempt. They skip the user's npm configuration. These controls limit inherited credentials
but don't isolate files accessible to the operating system user.
