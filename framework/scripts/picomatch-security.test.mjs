import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checkPicomatch } from './check-picomatch.mjs';

test('release checks query the upstream matcher version and reject findings or incomplete responses', async () => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const check = results => checkPicomatch(root, root, async (url, init) => {
    assert.equal(url, 'https://api.osv.dev/v1/querybatch');
    assert.deepEqual(JSON.parse(init.body).queries, [{ package: { ecosystem: 'npm', name: 'picomatch' }, version: '4.0.7' }]);
    return Response.json({ results });
  });
  await check([{}]);
  await assert.rejects(check([{ vulns: [{ id: 'TEST-1' }] }]), /TEST-1/);
  await assert.rejects(check([]), /Incomplete/);
  await assert.rejects(check([{ next_page_token: 'more' }]), /Incomplete/);
  await assert.rejects(checkPicomatch(root, root, async () => new Response(null, { status: 503 })), /503/);
});

const require = createRequire(import.meta.url);
for (const major of [4]) {
  const entry = fileURLToPath(new URL(`../vendor/picomatch-v${major}/index.js`, import.meta.url));
  const pm = require(entry);
  test(`Picomatch v${major} bounds single-branch wildcard repetitions in match and capture mode`, () => {
    execFileSync(process.execPath, ['-e', `
      const assert = require('node:assert/strict');
      const pm = require(${JSON.stringify(entry)});
      for (const pattern of ['+(*)', '+(*a)', '*(*a)', '+(a*)', '+(a*b)', '*(*.js)', '+(*[ab])', '+(a?*)', 'x+(*a)y', '+(*)c']) {
        for (const options of [{}, { capture: true }, { dot: true }, { windows: true }, { bash: true }]) {
          assert.equal(pm.isMatch('a'.repeat(10000) + 'z', pattern, options), false, pattern);
          assert.equal(pm.isMatch(pattern, pattern, options), true, pattern);
          assert.equal(pm.makeRe(pattern, options).test(pattern), true, pattern);
          assert.equal(pm.makeRe(pattern, options).test('a'.repeat(10000) + 'z'), false, pattern);
        }
      }
    `], { timeout: 3000, stdio: 'pipe' });
  });
  test(`Picomatch v${major} preserves ordinary glob and safe extglob behavior`, () => {
    const patterns = ['content/**/*.{md,mdx}', '**/*.js', 'content/**', '!**/draft/**', '@(foo|bar).md', '+(ab)', '*(ab)', '+(a?)', '?(*a)', '+(*(a))', '+("*a")', '+(\\*a)', '+([*]a)'];
    const inputs = ['content/intro.mdx', 'content/a/install.md', 'content/intro.txt', 'a.js', 'draft/a.md', 'foo.md', 'bar.md', 'baz.md', '', 'a', 'aaa', 'ab', 'abab', '*a', '*a*a', 'a/b'];
    for (const options of [{}, { capture: true }, { dot: true }, { windows: true }, { bash: true }]) {
      for (const pattern of patterns) {
        for (const input of inputs) {
          assert.equal(pm.isMatch(input, pattern, options), pm.isMatch(input, pattern, { ...options, maxExtglobRecursion: false }), JSON.stringify({ major, pattern, input, options }));
        }
      }
    }
    assert.equal(pm.isMatch('file.js', '*.js'), true);
    assert.equal(typeof pm.parse('**/*.md'), 'object');
    assert.equal(pm.scan('**/*.md').isGlob, true);
    assert.equal(pm.makeRe('+(a?)').test('abab'), true);
    assert.equal(require('../vendor/picomatch-v4/lib/utils.js').isWindows({ windows: true }), true);
    assert.equal(require('../vendor/picomatch-v4/lib/utils.js').isWindows({ windows: false }), false);
  });
  test('the repetition guard follows parsed tokens through malformed classes and nested rewrites', () => {
    for (const [pattern, options] of [
      ['+([*a)', {}], ['+([*a])', { nobracket: true }],
      ['+(*a|b)', {}], ['+(x+(*(a)))', {}], ['+(!(a))', {}],
      ['+(a+)', {}], ['+(a\\+)', { unescape: true }],
    ]) {
      const regex = pm.makeRe(pattern, options);
      assert.equal(regex.test(pattern), true, JSON.stringify({ pattern, options, regex: regex.source }));
      assert.ok(regex.source.includes('\\+\\('), regex.source);
    }
    for (const pattern of ['{1..+(2})', '{a..+(z})']) {
      assert.doesNotThrow(() => pm.makeRe(pattern));
    }
  });
}

test('AFDocs resolves the patched development dependency', () => {
  const consumer = createRequire(require.resolve('afdocs'));
  assert.equal(consumer('picomatch/package.json').name, '@shoalrun/picomatch-v4-patched');
  assert.equal(consumer('picomatch').isMatch('content/a.mdx', 'content/**/*.mdx'), true);
});
