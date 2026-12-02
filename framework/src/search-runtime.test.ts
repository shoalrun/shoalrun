import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createSearchRuntime, memoryBudgetStore, type BudgetStore } from './search-runtime.js';
import { createHostedSearchFunction } from './search-function.js';
import { buildTermIndex, type TermDocument } from './search-terms.js';
import { prepareSearchRetrieval } from './retrieval-runtime.js';
import { writeEmbeddings } from './embeddings.js';

const origin = 'https://docs.example.com';
const request = () => new Request(`${origin}/__shoalrun/search`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ query: 'boat', variant: 'production|current|en' }) });
const off = { perCallerPerDay: false, perDay: false, perCallerPerMinute: false } as const;
async function fixture(t: test.TestContext) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'shoalrun-search-runtime-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const site = path.join(directory, 'site'); await mkdir(path.join(site, 'ai'), { recursive: true });
  const chunk = { id: 'guide#dock', docId: 'guide', title: 'Harbor guide', type: 'guide', variant: 'production|current|en', headingPath: ['Dock'], url: '/guide#dock', markdownUrl: '/guide.md', text: 'Tie up your boat safely.', digest: 'passage', search: { schemaVersion: 1, paragraphs: ['Tie up your boat safely.'], literalLines: [] } };
  await writeFile(path.join(site, 'ai/chunks.json'), JSON.stringify({ schemaVersion: 1, sourceDigest: 'site', chunks: [chunk] }));
  const doc: TermDocument = { id: 'guide', title: 'Harbor guide', summary: 'Dock safely.', url: '/guide', markdownUrl: '/guide.md', type: 'guide', variant: chunk.variant, headings: [{ id: 'dock', title: 'Dock' }] };
  await writeFile(path.join(site, 'search-terms.json'), JSON.stringify(buildTermIndex([doc], [{ document: 0, kind: 0, text: doc.title }, { document: 0, kind: 3, text: chunk.text }])));
  return { directory, site };
}

test('single-process search starts without shared-store credentials and enforces configured process-local limits', async t => {
  const { site } = await fixture(t);
  const handler = await createSearchRuntime({ directory: site, settings: { search: { limits: { ...off, perCallerPerMinute: 1 } } }, hosts: ['docs.example.com'] });
  assert.equal((await handler(request())).status, 200);
  assert.equal((await handler(request())).status, 429);
  const restarted = await createSearchRuntime({ directory: site, settings: { search: { limits: { ...off, perCallerPerMinute: 1 } } }, hosts: ['docs.example.com'] });
  assert.equal((await restarted(request())).status, 200);
});

test('disabled limits require no store, do not read counter credentials, and preserve compiled lexical search', async t => {
  const { site } = await fixture(t);
  const env = new Proxy({}, { get() { throw new Error('No environment lookup expected'); } });
  const store = new Proxy({} as BudgetStore, { get() { throw new Error('No store access expected'); } });
  const handler = await createSearchRuntime({ directory: site, settings: { search: { limits: false, store: { provider: 'upstash', urlEnv: 'NO_URL', tokenEnv: 'NO_TOKEN' } } }, hosts: ['docs.example.com'], env, store, execution: 'shared' });
  const response = await handler(request());
  assert.equal(response.status, 200);
  const body = await response.json(); assert.equal(body.mode, 'lexical'); assert.equal(body.results[0].url, '/guide');
});

test('hosted search requires shared counters unless off and accepts an injected store without vendor metadata', async t => {
  const { directory } = await fixture(t);
  const writeRuntime = (search: unknown, extra = {}) => writeFile(path.join(directory, 'runtime.json'), JSON.stringify({ schemaVersion: 1, settings: { search }, hosts: ['docs.example.com'], ...extra }));
  await writeRuntime({ limits: { ...off, perCallerPerMinute: 1 } });
  await assert.rejects(createHostedSearchFunction(directory, {}), /shared budget store/);
  const handler = await createHostedSearchFunction(directory, {}, { store: memoryBudgetStore(), clientKey: async () => 'verified-user' });
  assert.equal((await handler(request())).status, 200); assert.equal((await handler(request())).status, 429);
  await writeRuntime({ limits: false });
  assert.equal((await (await createHostedSearchFunction(directory, {}))(request())).status, 200);
  await writeRuntime({ store: { provider: 'memory' } });
  await assert.rejects(createHostedSearchFunction(directory, {}), /single-process/);
});

test('configured counter failures never fall back to memory; invalid host stores fail at startup', async t => {
  const { site } = await fixture(t);
  const base = { directory: site, hosts: ['docs.example.com'], settings: { search: { limits: { ...off, perCallerPerMinute: 1 }, store: { provider: 'upstash', urlEnv: 'ABSENT_URL', tokenEnv: 'ABSENT_TOKEN' } } } };
  const handler = await createSearchRuntime({ ...base, env: {} });
  assert.equal((await handler(request())).status, 429);
  assert.equal((await handler(request())).status, 429);
  for (const store of [null, {}, { add: () => 1 }]) await assert.rejects(createSearchRuntime({ ...base, store: store as unknown as BudgetStore }), /atomic add and get/);
});

test('semantic search uses supplied provider credentials and daily outage preserves lexical fallback', async t => {
  const { site } = await fixture(t);
  await writeEmbeddings(site, { schemaVersion: 1, provider: 'openai', model: 'mock-model', dimension: 2, space: 'mock-model', sourceDigest: 'site', ids: ['guide#dock'], digests: ['passage'] }, [new Float32Array([1, 0])]);
  const authorization: string[] = [];
  t.mock.method(globalThis, 'fetch', async (_url: unknown, init: RequestInit) => { authorization.push(new Headers(init.headers).get('authorization')!); return new Response(JSON.stringify({ data: [{ index: 0, embedding: [1, 0] }] }), { status: 200, headers: { 'content-type': 'application/json' } }); });
  const settings = { retrieval: { embeddings: { provider: 'openai', model: 'mock-model', dimension: 2, keyEnv: 'SEARCH_EMBED_KEY' } }, search: { limits: false } };
  const handle = await createSearchRuntime({ directory: site, settings, env: { SEARCH_EMBED_KEY: 'injected-key' }, hosts: ['docs.example.com'] });
  assert.equal((await (await handle(request())).json()).mode, 'vector');
  assert.deepEqual(authorization, ['Bearer injected-key']);
  const broken: BudgetStore = { async add() { throw new Error('private'); }, async get() { return 0; } };
  const unavailable = await createSearchRuntime({ directory: site, settings: { ...settings, search: { limits: { ...off, perDay: 1 } } }, env: { SEARCH_EMBED_KEY: 'injected-key' }, store: broken, hosts: ['docs.example.com'] });
  const fallback = await (await unavailable(request())).json();
  assert.equal(fallback.mode, 'lexical'); assert.equal(fallback.fallbackReason, 'budget-unavailable');
  assert.equal(authorization.length, 1, 'failed quota reservation never calls the embedding provider');
});

test('retrieval can find a base-path compiled index and rejects traversal in its metadata', async t => {
  const { site } = await fixture(t);
  const terms = await readFile(path.join(site, 'search-terms.json'));
  await rm(path.join(site, 'search-terms.json'));
  await mkdir(path.join(site, 'docs/v1.2'), { recursive: true });
  await writeFile(path.join(site, 'docs/v1.2/search-terms.json'), terms);
  await writeFile(path.join(site, 'documents.json'), JSON.stringify({ basePath: '/docs/v1.2' }));
  assert.equal((await prepareSearchRetrieval(site, {})).compiledSearch?.documents[0].id, 'guide');
  await writeFile(path.join(site, 'documents.json'), JSON.stringify({ basePath: '/../elsewhere' }));
  assert.equal((await prepareSearchRetrieval(site, {})).compiledSearch, undefined);
});
