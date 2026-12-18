// Standalone in each repository so CI can check the lock before running npm.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const read = file => JSON.parse(readFileSync(file, 'utf8'));
const hooks = new Set(['esbuild@0.28.2', 'puppeteer@25.16.0']);
const components = ['components/copy-text', 'components/retry-budget', 'docs/analytics', 'components/docs-map'];

export function checkInstall(root, installed = false, compilerVersion) {
  const manifest = read(path.join(root, 'package.json'));
  const docs = manifest.name === 'shoalrun-docs-site';
  const { packages } = read(path.join(root, 'package-lock.json'));
  const postinstall = components.map(dir => 'npm ci --prefix ' + dir + ' --ignore-scripts --no-audit --no-fund').join(' && ');
  for (const hook of ['preinstall', 'install', 'postinstall', 'prepublish', 'preprepare', 'prepare', 'postprepare']) {
    if (manifest.scripts?.[hook] !== (docs && hook === 'postinstall' ? postinstall : undefined)) {
      throw new Error('Review root lifecycle script: ' + hook);
    }
  }
  for (const [key, pkg] of Object.entries(packages)) {
    if (!key) continue;
    if (key === 'node_modules/picomatch' && pkg.link && pkg.resolved === 'vendor/picomatch-v4') continue;
    if (key === 'vendor/picomatch-v4' && !pkg.hasInstallScript) continue;
    const name = key.split('node_modules/').pop();
    if (name === 'doc-detective' || pkg.name === 'doc-detective') throw new Error('Unexpected Doc Detective dependency');
    if (!pkg.resolved?.startsWith('https://registry.npmjs.org/') || !pkg.integrity?.startsWith('sha512-')) {
      throw new Error('Review package source: ' + key);
    }
    if (pkg.hasInstallScript && !hooks.has(name + '@' + pkg.version) &&
        !(docs && key === 'node_modules/node' && pkg.version === '24.24.0')) {
      throw new Error('Review dependency install script: ' + key);
    }
  }
  if (docs) for (const dir of components) checkInstall(path.join(root, dir), installed);
  if (!installed) return;
  // node-bin-setup performs a separate install for the platform-specific binary.
  const extras = new Map();
  if (docs) {
    const prefix = 'node_modules/node/node_modules/';
    const platform = process.platform === 'win32' ? 'win' : process.platform;
    const arch = platform === 'win' && process.arch === 'ia32' ? 'x86' : process.arch;
    const binary = platform === 'darwin' && arch === 'arm64' ? 'node-bin' : 'node';
    extras.set(prefix + [binary, platform, arch].join('-'), packages['node_modules/node'].version);
    extras.set(prefix + 'node-bin-setup', packages['node_modules/node-bin-setup'].version);
  }
  function visit(dir) {
    for (const entry of readdirSync(path.join(root, dir))) {
      if (entry.startsWith('.')) continue;
      const key = dir + '/' + entry;
      if (entry.startsWith('@')) { visit(key); continue; }
      const pkg = packages[key];
      // The release runner temporarily installs its verified candidate over the current pin.
      const expected = docs && compilerVersion && key === 'node_modules/@shoalrun/cli'
        ? compilerVersion
        : pkg?.link ? packages[pkg.resolved]?.version : pkg?.version ?? extras.get(key);
      const location = path.join(root, key);
      if (!expected || read(path.join(location, 'package.json')).version !== expected) {
        throw new Error('Unexpected installed package or version: ' + key);
      }
      if (!pkg?.link && existsSync(path.join(location, 'node_modules'))) visit(key + '/node_modules');
    }
  }
  visit('node_modules');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  checkInstall(path.resolve(process.argv[2]), process.argv.includes('--installed'));
}
