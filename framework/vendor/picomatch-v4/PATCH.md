# Local Picomatch security fork

Based on upstream Picomatch 4.0.7, https://github.com/micromatch/picomatch/tree/4.0.7.
The original MIT license and author attribution are retained. This private local
version is not an upstream release and is not published to a registry.

Fixes CVE-2026-112366 (GHSA-fc5q-39xc-vjpf): a repeated extglob containing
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
