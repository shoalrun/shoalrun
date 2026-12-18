import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { checkInstall } from '../../.github/scripts/check-install.mjs';
import { releaseEnvironment } from './release-state.mjs';

test('release child processes receive only the credentials for their phase', () => {
  const source = { HOME: '/user', PATH: '/bin', GH_TOKEN: 'git', VOYAGE_API_KEY: 'provider', VERCEL_TOKEN: 'deploy', NPM_TOKEN: 'publish', UNRELATED: 'other' };
  const local = { VOYAGE_API_KEY: 'fallback', JEV_API_KEY: 'local', UNRELATED: 'other' };
  for (const phase of ['checks', 'npm', 'vercel', 'build', 'git']) {
    const env = releaseEnvironment(source, phase, local, '/isolated');
    const isolated = ['build', 'checks'].includes(phase);
    assert.equal(env.HOME, isolated ? '/isolated' : '/user');
    assert.equal(env.npm_config_cache, isolated ? path.join('/isolated', '.npm') : undefined);
    assert.equal(env.PATH, '/bin');
    assert.equal(env.UNRELATED, undefined);
    assert.equal(env.GH_TOKEN, phase === 'git' ? 'git' : undefined);
    assert.equal(env.NPM_TOKEN, phase === 'npm' ? 'publish' : undefined);
    assert.equal(env.VERCEL_TOKEN, phase === 'vercel' ? 'deploy' : undefined);
    assert.equal(env.VOYAGE_API_KEY, phase === 'build' ? 'provider' : undefined);
    assert.equal(env.JEV_API_KEY, phase === 'build' ? 'local' : undefined);
    assert.equal(env.npm_config_userconfig, phase === 'npm' ? undefined : '/dev/null');
  }
});

test('install checks flag lifecycle changes, unreviewed sources and extra packages', t => {
  const root = mkdtempSync(path.join(tmpdir(), 'shoalrun-install-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const save = (file, data) => writeFileSync(path.join(root, file), JSON.stringify(data));
  const pkg = { version: '1.0.0', resolved: 'https://registry.npmjs.org/example', integrity: 'sha512-example' };
  const lock = (key, entry) => save('package-lock.json', { packages: { [key]: entry } });
  save('package.json', { name: 'example' });
  lock('node_modules/example', { ...pkg, hasInstallScript: true });
  assert.throws(() => checkInstall(root), /install script/);
  lock('node_modules/example', { ...pkg, resolved: 'file:extra' });
  assert.throws(() => checkInstall(root), /package source/);
  lock('node_modules/doc-detective', pkg);
  assert.throws(() => checkInstall(root), /Doc Detective/);
  lock('node_modules/example', pkg);
  mkdirSync(path.join(root, 'node_modules/example'), { recursive: true });
  save('node_modules/example/package.json', pkg);
  checkInstall(root, true);
  mkdirSync(path.join(root, 'node_modules/example/node_modules/extra'), { recursive: true });
  assert.throws(() => checkInstall(root, true), /Unexpected installed package/);
});
