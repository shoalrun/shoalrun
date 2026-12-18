# Local Picomatch security fork

Based on upstream Picomatch 4.0.7, https://github.com/micromatch/picomatch/tree/4.0.7.
The original MIT license and author attribution are retained. This private local
version is not an upstream release and is not published to a registry.

GitHub withdrew GHSA-fc5q-39xc-vjpf (CVE-2026-112366) on November 18, 2026.
Shoalrun retains the local behavior for compatibility with its glob checks.
A repeated extglob containing
an emitted wildcard or a nested repetition now uses the parser's existing
literal fallback. For example, `+(*a)` matches the literal `+(*a)` rather than
generating a nested unbounded regular expression. The guard reads parser tokens,
so malformed brackets and parser options cannot hide an emitted wildcard.
Repetition markers survive safe rewrites inside enclosing groups. The existing
safe rewrite for the currently closing group is preserved. Matching and capture
mode use the same safeguard. Ordinary wildcards, braces, single-character
wildcards, and safe literal repetitions retain their behavior.

With `unescape: true`, repeated groups containing a backslash are conservatively
treated as literal text too. For example, `+(\.js)` no longer matches `.js.js`
in that mode. This avoids escaped text introducing untracked regex quantifiers.

The security change is in `lib/parse.js`. `lib/utils.js` also preserves the v2
`isWindows(options)` utility contract used by micromatch.capture. Other runtime
files are unchanged. The explicit `maxExtglobRecursion: false` opt-out still
disables the upstream safeguard; Shoalrun does not use that opt-out.

The development override also replaces Picomatch v2 beneath micromatch. Its
callers use the same scan/parse/matcher API; the documentation integration suite
checks their file discovery and editorial checks after the override.

Regression tests live in `framework/scripts/picomatch-security.test.mjs` in the
framework repository. These source dependencies are for development tooling and
are excluded from the published Shoalrun CLI archive.

## Upstream watch (open)

This is a temporary fork introduced with Shoalrun 1.3.1. Before each release,
and whenever AFDocs, Manni, or micromatch changes, review:

- [The CVE advisory](https://github.com/advisories/GHSA-fc5q-39xc-vjpf).
- [Upstream fix and release tracking](https://github.com/micromatch/picomatch/issues/247).
- [Upstream releases](https://github.com/micromatch/picomatch/releases), including
  any newer advisories that affect the 4.0.7 code this fork derives from.

The coordinated release checks both copies for identical contents and queries
OSV for the upstream version encoded in the local package version. The renamed
fork does not automatically inherit upstream npm audit findings.

Remove the fork when published upstream versions pass the repetition and
compatibility checks on every dependency path. Prefer
each caller's supported Picomatch major rather than retaining a cross-major
override. Update both repositories together:

1. Remove the local dependency and override once their replacements are verified.
2. Refresh the lockfiles and run clean installs. Check for vulnerable nested
   copies with `npm ls picomatch --all` and verify the actual runtime resolution.
3. Run the repetition, ordinary-glob, Windows capture, and documentation integration
   checks, plus full and production dependency audits in both repositories.
4. Retire both fork directories and the upstream audit script together once
   the registry dependencies are covered by npm audit and those checks pass.
