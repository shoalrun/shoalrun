import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import test from 'node:test';
import { copyFunctionRuntime } from './function-package.js';
import { prepareSearchPassage } from './search-snippet.js';

test('a copied hosted search runtime starts and searches with limits off and no counter credentials', async t => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'shoalrun-search-package-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await copyFunctionRuntime(path.dirname(fileURLToPath(import.meta.url)), 'search-function.js', directory);
  await writeFile(path.join(directory, 'package.json'), '{"type":"module"}');
  await writeFile(path.join(directory, 'runtime.json'), JSON.stringify({ schemaVersion: 1, hosts: ['docs.example.com'], settings: { search: { limits: false } } }));
  await mkdir(path.join(directory, 'site/ai'), { recursive: true });
  await writeFile(path.join(directory, 'site/ai/chunks.json'), JSON.stringify({ schemaVersion: 1, sourceDigest: 'site', chunks: [{ id: 'guide#start', docId: 'guide', title: 'Harbor guide', type: 'guide', variant: 'production|current|en', headingPath: ['Start'], url: '/guide#start', markdownUrl: '/guide.md', digest: 'guide', text: 'Tie the boat at the harbor.', search: prepareSearchPassage('Tie the boat at the harbor.') }] }));
  const entry = pathToFileURL(path.join(directory, 'lib/search-function.js')).href;
  const script = `
    const {createHostedSearchFunction}=await import(${JSON.stringify(entry)});
    const handler=await createHostedSearchFunction(${JSON.stringify(directory)}, {});
    const response=await handler(new Request('https://docs.example.com/__shoalrun/search', {method:'POST', headers:{origin:'https://docs.example.com','content-type':'application/json'}, body:JSON.stringify({query:'boat',variant:'production|current|en'})}));
    const result=await response.json();
    if(response.status!==200 || !result.results.some(hit=>hit.url==='/guide#start')) throw Error(JSON.stringify({status:response.status,result}));
    console.log('isolated store-free search passed');
  `;
  assert.match(execFileSync(process.execPath, ['--input-type=module', '-e', script], { cwd: os.tmpdir(), env: { PATH: process.env.PATH }, encoding: 'utf8' }), /isolated store-free search passed/);
  const files = await readdir(path.join(directory, 'lib'));
  for (const forbidden of ['config.js', 'compiler.js', 'ask.js', 'ask-setup.js', 'chat-config.js']) assert.ok(!files.includes(forbidden), forbidden);
  assert.ok(!(await readdir(directory)).includes('node_modules'), 'standalone search runtime has no third-party dependency tree');
});

test('the public server entry point provides runtime, store and identity integration without a source config loader', async () => {
  const packageName = '@shoalrun/cli';
  const api = await import(packageName + '/search/server');
  for (const key of ['createSearchRuntime', 'memoryBudgetStore', 'envBudgetStore', 'restBudgetStore', 'clientKeyFromTrustedHeader']) assert.equal(typeof api[key], 'function', key);
  const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  assert.ok(manifest.files.includes('SEARCH.md'));
});
