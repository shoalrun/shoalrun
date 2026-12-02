import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { request as httpRequest, type Server } from 'node:http';
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { memoryBudgetStore, SharedRateLimit } from './budget.js';
import { createSearchHandler } from './search-handler.js';
import { clientKeyFromTrustedHeader } from './search-identity.js';
import { prepareSearchPassage } from './search-snippet.js';
import { Retriever } from './retrieval.js';
import { createSiteServer } from './server.js';

async function fixture(t: test.TestContext, basePath = '/help') {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'shoalrun-search-server-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const site = path.join(directory, 'site'), url = `${basePath}/guide`;
  await mkdir(path.join(site, url), { recursive: true });
  await mkdir(path.join(site, 'ai'));
  const chunk = { id: 'guide#docking', docId: 'guide', title: 'Harbor guide', type: 'guide', variant: 'production|current|en', headingPath: ['Docking'], url, markdownUrl: `${url}.md`, text: 'Tie up the boat here.', digest: 'passage', search: prepareSearchPassage('Tie up the boat here.') };
  const index = { schemaVersion: 1 as const, sourceDigest: 'site', chunks: [chunk] };
  await writeFile(path.join(site, 'documents.json'), JSON.stringify({ buildId: 'site-build', basePath, documents: [{ id: 'guide', url, markdownUrl: `${url}.md` }] }));
  await writeFile(path.join(site, 'resource-headers.json'), '{}');
  await writeFile(path.join(site, url, 'index.html'), '<!doctype html><title>Harbor</title><h1>Harbor</h1>');
  await writeFile(path.join(site, `${url}.md`), '# Harbor');
  await writeFile(path.join(site, 'ai/chunks.json'), JSON.stringify(index));
  await writeFile(path.join(site, 'ai/embeddings.bin'), 'private vectors');
  await writeFile(path.join(site, 'runtime.json'), '{"private":"runtime"}');
  await symlink(path.join(site, 'ai/chunks.json'), path.join(site, 'alias.json'));
  return { directory, site, index, url };
}

function request(port: number, pathname: string, headers: Record<string, string> = {}, body?: string): Promise<{ status: number; text: string; headers: import('node:http').IncomingHttpHeaders }> {
  return new Promise((resolve, reject) => {
    const incoming = httpRequest({ hostname: '127.0.0.1', port, path: pathname, method: body === undefined ? 'GET' : 'POST', headers }, response => {
      let text = ''; response.setEncoding('utf8'); response.on('data', value => { text += value; });
      response.on('end', () => resolve({ status: response.statusCode!, text, headers: response.headers }));
    });
    incoming.setTimeout(5000, () => incoming.destroy(new Error('Search request timed out.')));
    incoming.once('error', reject); incoming.end(body);
  });
}
async function listen(t: test.TestContext, server: Server) {
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise<void>(resolve => { server.closeAllConnections(); server.close(() => resolve()); }));
  return (server.address() as { port: number }).port;
}
const payload = JSON.stringify({ query: 'boat', variant: 'production|current|en' });

test('search server accepts an explicit HTTPS gateway origin and refuses spoofed hosts and origins', async t => {
  const f = await fixture(t);
  const observed: Array<{ url: string; peer: string | undefined }> = [];
  const handler = createSearchHandler({ retriever: new Retriever(f.index), hosts: ['docs.internal'], clientKey: clientKeyFromTrustedHeader('x-auth-user'), rateLimiter: new SharedRateLimit(memoryBudgetStore(), 1) });
  const server = await createSiteServer(f.site, undefined, { searchOrigin: 'https://docs.internal', search: (value, context) => { observed.push({ url: value.url, peer: context?.remoteAddress }); return handler(value); } });
  const port = await listen(t, server);
  const headers = { host: 'docs.internal', origin: 'https://docs.internal', 'content-type': 'application/json', 'x-auth-user': 'Alex' };
  assert.equal((await request(port, '/help/__shoalrun/search', headers, payload)).status, 200);
  assert.equal((await request(port, '/help/__shoalrun/search', { ...headers, 'x-auth-user': 'Blair' }, payload)).status, 200);
  assert.equal((await request(port, '/help/__shoalrun/search', { ...headers, 'x-forwarded-for': '203.0.113.44' }, payload)).status, 429);
  assert.equal((await request(port, '/help/__shoalrun/search', { ...headers, 'x-auth-user': '' }, payload)).status, 401);
  assert.equal((await request(port, '/help/__shoalrun/search', { ...headers, host: 'other.internal', 'x-forwarded-host': 'docs.internal' }, payload)).status, 403);
  assert.equal((await request(port, '/help/__shoalrun/search', { ...headers, origin: 'http://docs.internal', 'x-forwarded-proto': 'https' }, payload)).status, 403);
  assert.equal((await request(port, '/help/__shoalrun/search', { ...headers, origin: 'https://other.internal' }, payload)).status, 403);
  assert.equal(observed[0].url, 'https://docs.internal/help/__shoalrun/search');
  assert.equal(observed[0].peer, '127.0.0.1');
  assert.equal((await request(port, f.url + '/', { host: 'docs.internal' })).status, 200);
  for (const url of ['/ai/chunks.json', '/ai/embeddings.bin', '/runtime.json', '/alias.json', '/help/ai/chunks.json', '/help/runtime.json', '/%61i/chunks.json', '/help/%2fai/chunks.json', '/%5cai%5cembeddings.bin']) assert.equal((await request(port, url, { host: 'docs.internal' })).status, 404, url);
});

test('authored AI pages remain public while generated runtime files and aliases stay private', async t => {
  for (const basePath of ['', '/help']) {
    const f = await fixture(t, basePath);
    const manifest = JSON.parse(await readFile(path.join(f.site, 'documents.json'), 'utf8'));
    for (const suffix of ['/ai', '/ai/overview']) {
      const route = basePath + suffix;
      await mkdir(path.join(f.site, route), { recursive: true });
      await writeFile(path.join(f.site, route, 'index.html'), '<!doctype html><title>AI guide</title><h1>Public AI guide</h1>');
      await writeFile(path.join(f.site, route + '.md'), '# Public AI guide');
      manifest.documents.push({ id: route, url: route, markdownUrl: route + '.md' });
    }
    await writeFile(path.join(f.site, 'documents.json'), JSON.stringify(manifest));
    const privateRoutes = new Set<string>();
    for (const prefix of ['', basePath]) for (const name of ['chunks.json', 'embeddings.json', 'embeddings.bin', 'answers.json']) privateRoutes.add(`${prefix}/ai/${name}`);
    let aliasIndex = 0;
    const aliases: string[] = [];
    for (const route of privateRoutes) {
      await mkdir(path.dirname(path.join(f.site, route)), { recursive: true });
      await writeFile(path.join(f.site, route), 'Private runtime data');
      const alias = `/private-alias-${aliasIndex++}.json`;
      await symlink(path.join(f.site, route), path.join(f.site, alias)); aliases.push(alias);
    }
    const server = await createSiteServer(f.site);
    const port = await listen(t, server);
    for (const suffix of ['/ai', '/ai/overview']) {
      const route = basePath + suffix;
      const html = await request(port, route + '/');
      assert.equal(html.status, 200, route); assert.match(html.text, /Public AI guide/);
      const markdown = await request(port, route + '.md');
      assert.equal(markdown.status, 200, route + '.md'); assert.equal(markdown.text, '# Public AI guide');
      const negotiated = await request(port, route, { accept: 'text/markdown' });
      assert.equal(negotiated.status, 200); assert.equal(negotiated.text, '# Public AI guide');
    }
    for (const route of [...privateRoutes, ...aliases, `${basePath}/%61i/answers.json`, `${basePath}/ai/%65mbeddings.json`]) {
      const response = await request(port, route);
      assert.equal(response.status, 404, route); assert.ok(!response.text.includes('Private runtime data'));
    }
  }
});

async function startCli(t: test.TestContext, site: string, config: string, args: string[]) {
  const cli = fileURLToPath(new URL('./cli.js', import.meta.url));
  const child = spawn(process.execPath, [cli, 'serve', site, '--search', '--config', config, '--port', '0', ...args], { env: { ...process.env, KV_REST_API_URL: '', KV_REST_API_TOKEN: '' } });
  let errors = '';
  child.stderr.on('data', chunk => { errors += chunk; });
  t.after(async () => { if (child.exitCode === null) { child.kill('SIGTERM'); await once(child, 'exit'); } });
  const port = await new Promise<number>((resolve, reject) => {
    let text = '';
    const timeout = setTimeout(() => { child.kill('SIGTERM'); reject(new Error('Search CLI startup timed out: ' + errors)); }, 15000);
    child.once('exit', code => { clearTimeout(timeout); reject(new Error(`Search CLI exited ${code}: ${errors}`)); });
    child.stdout.on('data', chunk => { text += chunk; const match = /Serving [^\n]+ at http:\/\/[^\n]+:(\d+)\//.exec(text); if (match) { clearTimeout(timeout); resolve(Number(match[1])); } });
  });
  return { port };
}

test('standalone search starts without Upstash, uses peer identity locally and supports explicit limits-off', async t => {
  const f = await fixture(t, '');
  const config = path.join(f.directory, 'docs.config.yaml');
  await writeFile(config, 'schemaVersion: 1\nsite: { title: Search test }\nsearch:\n  limits: { perCallerPerMinute: 1 }\n');
  const first = await startCli(t, f.site, config, []);
  const headers = { host: `127.0.0.1:${first.port}`, origin: `http://127.0.0.1:${first.port}`, 'content-type': 'application/json' };
  assert.equal((await request(first.port, '/__shoalrun/search', { ...headers, 'x-forwarded-for': '198.51.100.1' }, payload)).status, 200);
  assert.equal((await request(first.port, '/__shoalrun/search', { ...headers, 'x-forwarded-for': '198.51.100.2' }, payload)).status, 429, 'forwarded addresses cannot evade a local peer cap');
  await writeFile(config, 'schemaVersion: 1\nsite: { title: Search test }\nsearch: { limits: false }\n');
  const second = await startCli(t, f.site, config, ['--host', '0.0.0.0', '--origin', 'https://docs.internal', '--caller-header', 'x-auth-user']);
  const external = { host: 'docs.internal', origin: 'https://docs.internal', 'content-type': 'application/json', 'x-auth-user': 'Alex' };
  for (let count = 0; count < 12; count++) assert.equal((await request(second.port, '/__shoalrun/search', external, payload)).status, 200);
  assert.equal((await request(second.port, '/__shoalrun/search', { ...external, 'x-auth-user': '' }, payload)).status, 401, 'identity enforcement remains active with counters disabled');
});

test('CLI production search requires explicit origin and keeps public chat unsupported', async t => {
  const f = await fixture(t);
  const cli = fileURLToPath(new URL('./cli.js', import.meta.url));
  for (const args of [
    ['--search', '--host', '0.0.0.0'],
    ['--search', '--caller-header', 'x-auth-user'],
    ['--search', '--origin', 'http://docs.internal'],
    ['--search', '--origin', 'https://docs.internal/path'],
    ['--search', '--origin', 'https://user:secret@docs.internal'],
    ['--search', '--origin', 'https://docs.internal', '--ask'],
    ['--origin', 'https://docs.internal'],
  ]) {
    const result = spawnSync(process.execPath, [cli, 'serve', f.site, ...args], { encoding: 'utf8' });
    assert.equal(result.status, 1, args.join(' '));
    assert.match(result.stderr, /origin|search|loopback/);
  }
});
