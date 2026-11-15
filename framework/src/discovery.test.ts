import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cp, mkdtemp, mkdir, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { compile } from './compiler.js';
import { exportContent } from './content-export.js';
import { canonicalDiscoveryJson, exportDiscoveryBundle, openDiscoveryBundle } from './discovery.js';
import { createMcpHandler } from './mcp-server.js';
import { openRestContentSource } from './content-delivery.js';
import { discoveryBackend } from './discovery-reader.js';
import { loadMcpRuntime, createMcpHttpHandler } from './mcp-http.js';

const publication = { channel: 'production', version: 'current', language: 'en' };
const hash = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
const canonical = (value: any): any => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
const sign = (manifest: any) => { const { revision: _revision, ...body } = manifest; manifest.revision = hash(JSON.stringify(canonical(body))); return manifest; };

test('discovery canonical JSON preserves numeric-key and Unicode code-point ordering', () => {
  const value = { '2': 2, '10': 10, '\ue000': 'café', '😀': 'emoji', nested: { '2': 2, '10': 10 } };
  assert.equal(canonicalDiscoveryJson(value), '{"10":10,"2":2,"nested":{"10":10,"2":2},"\ue000":"café","😀":"emoji"}');
  const python = spawnSync('python3', ['-c', 'import json,sys; print(json.dumps(json.load(sys.stdin),sort_keys=True,ensure_ascii=False,separators=(",",":")))'], { input: JSON.stringify(value), encoding: 'utf8' });
  if (!python.error) { assert.equal(python.status, 0, python.stderr); assert.equal(canonicalDiscoveryJson(value), python.stdout.trim()); }
});

async function files(directory: string): Promise<string[]> {
  return (await Promise.all((await readdir(directory, { withFileTypes: true })).map(async entry => {
    const relative = entry.name;
    return entry.isDirectory() ? (await files(path.join(directory, relative))).map(file => `${relative}/${file}`) : [relative];
  }))).flat().sort();
}
async function bytes(directory: string) {
  return (await Promise.all((await files(directory)).map(async file => file + '\n' + await readFile(path.join(directory, file), 'utf8')))).join('\n');
}
async function fixture(t: any, product?: string) {
  const selectedPublication = product ? { ...publication, product } : publication;
  const root = await mkdtemp(path.join(os.tmpdir(), 'shoalrun-discovery-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, 'content'));
  const config = path.join(root, 'docs.config.yaml');
  const settings: any = {
    schemaVersion: 1,
    site: { title: 'Adapter fixture', origin: 'https://docs.example.test', contentFilter: { audience: ['customer'] } },
    publications: { defaults: publication, channels: { production: {} }, versions: { current: {} }, enabled: [publication] },
    frontmatter: { defaults: { type: 'reference', ...publication, access: { policy: 'public' } } },
    readerFilters: { facets: { audience: { label: 'Audience', options: { customer: 'Customers', internal: 'Internal' } } } },
    outputs: { html: { shareImages: false, highlighting: { provider: 'none' } } },
    snippets: { 'internal.detail': { file: './internal-detail.md' } },
    mcp: { enabled: true, access: 'public', publication: selectedPublication },
    exports: { customer: { contentFilter: { audience: ['customer'] }, publicBase: '/help/customer/', formats: ['html', 'markdown'], resources: [{ kind: 'page', documentId: 'guide.shared' }, { kind: 'section', documentId: 'guide.shared', sectionId: 'shared-details' }] } },
  };
  if (product) settings.publications = { defaults: { channel: publication.channel, language: publication.language }, channels: { production: {} }, products: { [product]: { pathPrefix: `/${product}`, defaultVersion: publication.version, versions: { [publication.version]: {} } } }, enabled: [selectedPublication] };
  await writeFile(path.join(root, 'internal-detail.md'), 'InternalSnippetCanary');
  await writeFile(path.join(root, 'content', 'internal-image.svg'), '<svg xmlns="http://www.w3.org/2000/svg"><text>InternalAssetCanary</text></svg>');
  await writeFile(path.join(root, 'content', 'shared.mdx'), `---\n${JSON.stringify({ id: 'guide.shared', title: 'Shared guide', summary: 'A shared adapter guide.', slug: '/guide', ...(product ? { product } : {}), audiences: ['customer', 'internal'], standaloneSections: [{ id: 'shared-details', context: 'section' }] })}\n---\nSharedPreambleCanary\n\n## Shared details\n\nCustomer-visible setup instructions.\n\n${[1, 2, 3].map(index => `## Published context ${index}\n\n${'Published adapter context helps readers use the service safely. '.repeat(140)}`).join('\n\n')}\n\n<ForFacet audience="internal">\n\n## InternalHeadingCanary\n\nInternalBodyCanary\n\n<Snippet id="internal.detail" />\n\n![InternalImageCanary](./internal-image.svg)\n\n</ForFacet>\n`);
  await writeFile(path.join(root, 'content', 'internal.mdx'), `---\n${JSON.stringify({ id: 'guide.internal', title: 'InternalPageCanary', summary: 'InternalSummaryCanary', slug: '/internal', ...(product ? { product } : {}), audiences: ['internal'] })}\n---\nInternalOnlyPageCanary\n`);
  const build = async (audience: 'customer' | 'internal', output = path.join(root, `site-${audience}`)) => {
    settings.site.contentFilter = { audience: [audience] };
    await writeFile(config, JSON.stringify(settings));
    await compile(config, output);
    return output;
  };
  const customerSite = await build('customer');
  const internalSite = await build('internal');
  const customer = path.join(root, 'discovery-customer'), internal = path.join(root, 'discovery-internal');
  const customerManifest = await exportDiscoveryBundle(customerSite, customer);
  const internalManifest = await exportDiscoveryBundle(internalSite, internal);
  return { root, config, settings, build, customerSite, internalSite, customer, internal, customerManifest, internalManifest };
}

test('discovery bundles contain scoped data, omit host runtime and stay isolated across rebuilds', async t => {
  const f = await fixture(t);
  assert.equal(f.customerManifest.kind, 'shoalrun-discovery');
  assert.equal(f.customerManifest.schemaVersion, 1);
  const schema = JSON.parse(await readFile(new URL('../schemas/discovery.schema.json', import.meta.url), 'utf8'));
  const validate = new Ajv2020({ strict: false, validateFormats: false }).compile(schema);
  assert.ok(validate(f.customerManifest), JSON.stringify(validate.errors));
  assert.ok(validate(f.internalManifest), JSON.stringify(validate.errors));
  assert.deepEqual(f.customerManifest.publication, publication);
  assert.notEqual(f.customerManifest.revision, f.internalManifest.revision, 'same publication can have separate audience revisions');
  const customerText = await bytes(f.customer);
  assert.match(customerText, /SharedPreambleCanary/);
  assert.doesNotMatch(customerText, /Internal(?:Body|Heading|Snippet|Asset|Image|Page|Summary|OnlyPage)Canary|internal-detail\.md/);
  assert.match(await bytes(f.internal), /InternalBodyCanary/);
  const bundleFiles = await files(f.customer);
  assert.ok(bundleFiles.includes('discovery.json'));
  assert.ok(bundleFiles.every(file => !/\.(?:[cm]?js|py|ya?ml|env)$/i.test(file)), 'portable discovery contains no executable runtime or source config');
  assert.ok(bundleFiles.every(file => !file.includes('.shoalrun') && !file.includes('analytics')));
  assert.deepEqual(bundleFiles, ['discovery.json', ...Object.keys(f.customerManifest.files)].sort());
  for (const [file, descriptor] of Object.entries(f.customerManifest.files) as Array<[string, any]>) {
    const content = await readFile(path.join(f.customer, file));
    assert.equal(descriptor.bytes, content.byteLength);
    assert.equal(descriptor.digest, hash(content));
    assert.equal(typeof descriptor.mediaType, 'string');
  }
  assert.equal((await openDiscoveryBundle(f.customer)).manifest.revision, f.customerManifest.revision);
  const cliDirectory = path.join(f.root, 'cli-discovery');
  const cli = spawnSync(process.execPath, [fileURLToPath(new URL('./cli.js', import.meta.url)), 'mcp', 'export', f.customerSite, '--out', cliDirectory], { encoding: 'utf8' });
  assert.equal(cli.status, 0, cli.stderr);
  assert.equal(JSON.parse(cli.stdout).revision, f.customerManifest.revision);
  assert.equal((await openDiscoveryBundle(cliDirectory)).manifest.revision, f.customerManifest.revision);
  const internalBefore = await bytes(f.internal);
  const replacement = path.join(f.root, 'replacement');
  await exportDiscoveryBundle(f.internalSite, replacement);
  assert.match(await bytes(replacement), /InternalBodyCanary/);
  await exportDiscoveryBundle(f.customerSite, replacement);
  assert.doesNotMatch(await bytes(replacement), /InternalBodyCanary|InternalSnippetCanary|InternalOnlyPageCanary/);
  assert.equal(await bytes(f.internal), internalBefore, 'replacing another audience output leaves sibling bundle unchanged');
  await assert.rejects(exportDiscoveryBundle(f.customerSite, f.customerSite), /source|overlap|directory|output|inside|replace/i);
  const unrelated = path.join(f.root, 'unrelated'); await mkdir(unrelated);
  await writeFile(path.join(unrelated, 'keep.txt'), 'UnrelatedOwnerMarker');
  await assert.rejects(exportDiscoveryBundle(f.customerSite, unrelated));
  assert.equal(await readFile(path.join(unrelated, 'keep.txt'), 'utf8'), 'UnrelatedOwnerMarker');
});

test('discovery opening rejects corruption, unsupported contracts and unsafe inventories', async t => {
  const f = await fixture(t);
  async function corrupt(name: string, mutate: (manifest: any, directory: string) => Promise<void> | void) {
    const directory = path.join(f.root, name);
    await cp(f.customer, directory, { recursive: true });
    const manifest = JSON.parse(await readFile(path.join(directory, 'discovery.json'), 'utf8'));
    await mutate(manifest, directory);
    await writeFile(path.join(directory, 'discovery.json'), JSON.stringify(sign(manifest)));
    await assert.rejects(openDiscoveryBundle(directory), name);
  }
  await corrupt('unsupported-version', manifest => { manifest.schemaVersion = 999; });
  await corrupt('wrong-kind', manifest => { manifest.kind = 'unrelated'; });
  await corrupt('unsafe-path', manifest => { const descriptor = Object.values(manifest.files)[0]; manifest.files['../escape.md'] = descriptor; });
  await corrupt('missing-file', async (manifest, directory) => { await rm(path.join(directory, Object.keys(manifest.files)[0])); });
  await corrupt('wrong-body-hash', async (manifest, directory) => { await writeFile(path.join(directory, Object.keys(manifest.files)[0]), 'tampered'); });
  await corrupt('invalid-publication', manifest => { manifest.publication.language = ''; });
  await corrupt('numeric-product', manifest => { manifest.publication.product = 7; });
  await corrupt('missing-reference', manifest => { manifest.documents[0].markdown.path = 'missing-resource.md'; });
  await corrupt('duplicate-document', manifest => { manifest.documents.push(structuredClone(manifest.documents[0])); });
  await corrupt('mismatched-section-parent', manifest => { manifest.documents[0].sections[0].parentDigest = '0'.repeat(64); });
  const rewriteFile = async (manifest: any, directory: string, file: string, mutate: (value: any) => void) => {
    const value = JSON.parse(await readFile(path.join(directory, file), 'utf8')); mutate(value);
    const text = JSON.stringify(value);
    await writeFile(path.join(directory, file), text);
    manifest.files[file] = { ...manifest.files[file], bytes: Buffer.byteLength(text), digest: hash(text) };
  };
  await corrupt('native-search-foreign-publication', (manifest, directory) => rewriteFile(manifest, directory, manifest.native.searchIndex, value => { value.documents[0].variant = 'production|other|en'; }));
  await corrupt('native-search-unknown-document', (manifest, directory) => rewriteFile(manifest, directory, manifest.native.searchIndex, value => { value.documents[0].id = 'guide.outside'; }));
  await corrupt('native-terms-foreign-document', (manifest, directory) => rewriteFile(manifest, directory, manifest.native.searchTerms, value => { value.documents[0].id = 'guide.outside'; }));
  await corrupt('native-documents-foreign-publication', (manifest, directory) => rewriteFile(manifest, directory, manifest.native.documents, value => { value.documents[0].variant.version = 'other'; }));
  await corrupt('symlink-escape', async (manifest, directory) => {
    const file = Object.keys(manifest.files)[0], original = await readFile(path.join(directory, file));
    const outside = path.join(f.root, 'outside.md'); await writeFile(outside, original);
    await rm(path.join(directory, file)); await symlink(outside, path.join(directory, file));
  });
  const revision = path.join(f.root, 'bad-revision'); await cp(f.customer, revision, { recursive: true });
  const manifest = JSON.parse(await readFile(path.join(revision, 'discovery.json'), 'utf8')); manifest.revision = '0'.repeat(64);
  await writeFile(path.join(revision, 'discovery.json'), JSON.stringify(manifest));
  await assert.rejects(openDiscoveryBundle(revision));
});

test('undeclared native indexes cannot inject results through portable, embedded, or built-in MCP serving', async t => {
  for (const product of [undefined, 'payments']) await t.test(product ?? 'productless', async t => {
    const f = await fixture(t, product);
    const pub = f.customerManifest.publication;
    const requests = [
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'optional-index-regression', version: '1' } } },
      { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'search_docs', arguments: { query: 'setup instructions', ...pub, maxTokens: 100_000 } } },
      { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'get_page', arguments: { id: 'guide.outside', ...pub } } },
    ];
    const inject = async (directory: string, portable = false) => {
      const manifest = JSON.parse(await readFile(path.join(directory, 'discovery.json'), 'utf8'));
      const terms = JSON.parse(await readFile(path.join(directory, 'search-terms.json'), 'utf8'));
      terms.documents[0].id = 'guide.outside';
      terms.documents[0].title = 'OutsideIndexCanary';
      const body = JSON.stringify(terms);
      await writeFile(path.join(directory, 'search-terms.json'), body);
      manifest.files['search-terms.json'] = { ...manifest.files['search-terms.json'], bytes: Buffer.byteLength(body), digest: hash(body) };
      if (portable) delete manifest.native;
      else delete manifest.native.searchTerms;
      await writeFile(path.join(directory, 'discovery.json'), JSON.stringify(sign(manifest)));
    };
    const checkSearch = (value: any) => {
      assert.ok(Array.isArray(value.results) && value.results.length > 0, JSON.stringify(value));
      assert.ok(value.results.every((hit: any) => f.customerManifest.documents.some(doc => doc.id === hit.id)), JSON.stringify(value));
      assert.doesNotMatch(JSON.stringify(value), /guide\.outside|OutsideIndexCanary|InternalBodyCanary/);
    };
    const checkHandler = async (handler: (request: Request) => Promise<Response>) => {
      const client = new Client({ name: 'optional-index-regression', version: '1' });
      await client.connect(new StreamableHTTPClientTransport(new URL('https://docs.example.test/mcp'), { fetch: async (input, init) => handler(new Request(input, init)) }));
      try {
        const search = await client.callTool(requests[1].params as any);
        assert.ok(!search.isError, JSON.stringify(search)); checkSearch(search.structuredContent);
        assert.equal((await client.callTool(requests[2].params as any)).isError, true);
      } finally { await client.close(); }
    };
    const python = spawnSync('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' });
    const pythonMissing = (python.error as NodeJS.ErrnoException | undefined)?.code === 'ENOENT';
    for (const portable of [false, true]) {
      const directory = path.join(f.root, portable ? 'injected-portable' : 'injected-optional');
      await cp(f.customer, directory, { recursive: true }); await inject(directory, portable);
      const opened = await openDiscoveryBundle(directory);
      assert.ok(opened.manifest.files['search-terms.json'], 'reproduce an inventoried but undeclared term index');
      const reads: string[] = [];
      const backend = discoveryBackend(opened.directory, opened.manifest, name => { reads.push(name); return opened.readText(name); });
      checkSearch(await backend.search('setup instructions', { ...pub, maxTokens: 100_000 }));
      assert.ok(!reads.includes('search-terms.json'), 'an undeclared index must never reach the verified file reader');
      await checkHandler(await createMcpHandler({ directory, allowedHosts: ['docs.example.test'] }));
      await t.test(`${portable ? 'portable' : 'optional native'} Python stdio`, { skip: pythonMissing ? 'Python 3 is unavailable' : false }, () => {
        assert.equal(python.status, 0, python.stderr);
        const proof = spawnSync(python.stdout.trim(), [fileURLToPath(new URL('../adapters/serving/python/shoalrun_server.py', import.meta.url)), '--discovery', directory, '--stdio'], {
          input: requests.map(request => JSON.stringify(request) + '\n').join(''), encoding: 'utf8', timeout: 15_000,
          env: { ...process.env, PATH: path.join(f.root, 'no-node-runtime'), PYTHONDONTWRITEBYTECODE: '1' },
        });
        assert.equal(proof.status, 0, `${proof.stderr}\n${proof.error ?? ''}`);
        const responses = proof.stdout.trim().split('\n').map(line => JSON.parse(line));
        assert.equal(responses.length, 3);
        assert.ok(!responses[1].result.isError); checkSearch(responses[1].result.structuredContent);
        assert.equal(responses[2].result.isError, true);
      });
    }
    // The website/Vercel loader binds the same capability-aware backend, not
    // merely the public embedding API. Keep both inventory layers consistent.
    const site = path.join(f.root, 'injected-site'); await cp(f.customerSite, site, { recursive: true });
    const runtimeFile = path.join(site, 'mcp-runtime.json');
    const runtime = JSON.parse(await readFile(runtimeFile, 'utf8'));
    const corpus = path.join(site, runtime.dataDirectory); await inject(corpus);
    for (const name of ['discovery.json', 'search-terms.json']) runtime.inventory[name] = hash(await readFile(path.join(corpus, name)));
    runtime.corpusDigest = hash(JSON.stringify(runtime.inventory));
    await writeFile(runtimeFile, JSON.stringify(runtime));
    const loaded = await loadMcpRuntime(site); assert.ok(loaded);
    await checkHandler(createMcpHttpHandler(loaded));
  });
});

async function checkMcp(client: Client, internal = false, product?: string) {
  assert.deepEqual((await client.listTools()).tools.map(tool => tool.name).sort(), ['get_outline', 'get_page', 'get_publications', 'get_section', 'search_docs']);
  const search = await client.callTool({ name: 'search_docs', arguments: { query: 'setup instructions' } });
  assert.ok(!search.isError, JSON.stringify(search));
  const results = search.structuredContent as any;
  assert.equal(results.results[0].id, 'guide.shared');
  const page = await client.callTool({ name: 'get_page', arguments: { id: 'guide.shared', maxTokens: 100_000 } });
  assert.ok(!page.isError, JSON.stringify(page));
  assert.match(JSON.stringify(page.structuredContent), /SharedPreambleCanary/);
  assert.equal((page.structuredContent as any).publication.product, product);
  if (internal) assert.match(JSON.stringify(page.structuredContent), /InternalBodyCanary/);
  else assert.doesNotMatch(JSON.stringify(page.structuredContent), /InternalBodyCanary/);
  const outline = await client.callTool({ name: 'get_outline', arguments: { id: 'guide.shared', maxTokens: 100_000 } });
  assert.ok(!outline.isError, JSON.stringify(outline));
  const section = await client.callTool({ name: 'get_section', arguments: { id: 'guide.shared', section: 'shared-details', maxTokens: 100_000 } });
  assert.ok(!section.isError, JSON.stringify(section));
  assert.match(JSON.stringify(section.structuredContent), /Customer-visible setup/);
  assert.equal((await client.callTool({ name: 'get_page', arguments: { id: 'guide.shared', version: 'other' } })).isError, true);
  if (!internal) assert.equal((await client.callTool({ name: 'get_page', arguments: { id: 'guide.internal' } })).isError, true);
}

test('the supported Node MCP facade serves a pinned product discovery bundle to SDK clients', async t => {
  const f = await fixture(t, 'payments');
  const handler = await createMcpHandler({ directory: f.customer, path: '/mcp', allowedHosts: ['docs.example.test'], allowedOrigins: [] });
  const transport = new StreamableHTTPClientTransport(new URL('https://docs.example.test/mcp'), { fetch: async (input, init) => handler(new Request(input, init)) });
  const client = new Client({ name: 'discovery-conformance', version: '1' });
  t.after(() => client.close());
  await client.connect(transport);
  await checkMcp(client, false, 'payments');
  assert.equal(((await client.callTool({ name: 'get_page', arguments: { id: 'guide.shared', product: 'other' } })).isError), true);
  assert.equal((await handler(new Request('https://evil.example/mcp'))).status, 403);
  const response = await handler(new Request('https://docs.example.test/mcp'));
  assert.equal(response.status, 405);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  const legacyDirectory = path.join(f.root, 'native-without-term-index');
  await cp(f.customer, legacyDirectory, { recursive: true });
  const legacy = JSON.parse(await readFile(path.join(legacyDirectory, 'discovery.json'), 'utf8'));
  delete legacy.native.searchTerms; delete legacy.files['search-terms.json'];
  await writeFile(path.join(legacyDirectory, 'discovery.json'), JSON.stringify(sign(legacy)));
  const legacyHandler = await createMcpHandler({ directory: legacyDirectory, allowedHosts: ['docs.example.test'] });
  const legacyClient = new Client({ name: 'legacy-index-conformance', version: '1' });
  t.after(() => legacyClient.close());
  await legacyClient.connect(new StreamableHTTPClientTransport(new URL('https://docs.example.test/mcp'), { fetch: async (input, init) => legacyHandler(new Request(input, init)) }));
  await checkMcp(legacyClient, false, 'payments');
  const portableDirectory = path.join(f.root, 'minimal-portable');
  await cp(f.customer, portableDirectory, { recursive: true });
  const portable = JSON.parse(await readFile(path.join(portableDirectory, 'discovery.json'), 'utf8'));
  delete portable.native;
  await writeFile(path.join(portableDirectory, 'discovery.json'), JSON.stringify(sign(portable)));
  const portableHandler = await createMcpHandler({ directory: portableDirectory, allowedHosts: ['docs.example.test'] });
  const portableClient = new Client({ name: 'portable-fallback-conformance', version: '1' });
  t.after(() => portableClient.close());
  await portableClient.connect(new StreamableHTTPClientTransport(new URL('https://docs.example.test/mcp'), { fetch: async (input, init) => portableHandler(new Request(input, init)) }));
  await checkMcp(portableClient, false, 'payments');
  assert.equal(((await portableClient.callTool({ name: 'get_page', arguments: { id: 'guide.shared', product: 'other' } })).isError), true);
  await writeFile(path.join(portableDirectory, portable.documents[0].markdown.path), 'ChangedBodyCanary');
  assert.equal((await portableClient.callTool({ name: 'get_page', arguments: { id: 'guide.shared' } })).isError, true, 'each read verifies bytes against its pinned inventory');
  await writeFile(path.join(portableDirectory, 'discovery.json'), JSON.stringify(f.internalManifest));
  assert.equal((await portableHandler(new Request('https://docs.example.test/mcp'))).status, 503, 'a pinned handler fails closed after its bundle revision changes');
  await writeFile(path.join(f.customer, f.customerManifest.documents[0].markdown.path), 'ChangedNativeBodyCanary');
  assert.equal((await client.callTool({ name: 'get_page', arguments: { id: 'guide.shared' } })).isError, true, 'native reads use the same pinned integrity checks');
  await rm(path.join(f.customer, 'search-terms.json'));
  assert.equal((await client.callTool({ name: 'search_docs', arguments: { query: 'setup' } })).isError, true, 'missing promised index bytes cannot fall back silently');
});

test('the Python reference adapter serves MCP and Content REST without a Node runtime', async t => {
  const python = spawnSync('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' });
  if (python.error && (python.error as NodeJS.ErrnoException).code === 'ENOENT') { t.skip('Python 3 is unavailable'); return; }
  assert.equal(python.status, 0, python.stderr);
  const f = await fixture(t, 'payments');
  const selectedPublication = f.customerManifest.publication;
  const content = path.join(f.root, 'content-export');
  await exportContent(f.config, content, { target: 'customer' });
  assert.doesNotMatch(await bytes(content), /InternalBodyCanary|InternalSnippetCanary/);
  const executable = python.stdout.trim();
  const script = fileURLToPath(new URL('../adapters/serving/python/shoalrun_server.py', import.meta.url));
  const child = spawn(executable, ['-u', script, '--discovery', f.customer, '--content', content, '--port', '0', '--host', '127.0.0.1'], {
    cwd: f.root, env: { ...process.env, PATH: path.join(f.root, 'no-node-runtime'), PYTHONDONTWRITEBYTECODE: '1' }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stderr = '', stdout = '';
  child.stderr.on('data', chunk => { stderr += chunk.toString(); });
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = new Promise<void>(resolve => child.once('exit', () => resolve()));
      child.kill('SIGTERM'); await exited;
    }
  });
  const base = await new Promise<string>((resolve, reject) => {
    const deadline = setTimeout(() => reject(new Error(`Python adapter did not start: ${stderr}${stdout}`)), 15_000);
    const finish = (value: string | Error) => { clearTimeout(deadline); value instanceof Error ? reject(value) : resolve(value); };
    child.once('error', finish);
    child.once('exit', code => finish(new Error(`Python adapter exited ${code}: ${stderr}${stdout}`)));
    const ready = () => {
      const address = `${stdout}\n${stderr}`.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
      if (address) finish(address);
      else {
        try { const ready = JSON.parse(stdout.trim().split('\n')[0]); if (Number.isInteger(ready.port) && ready.port > 0) finish(`http://127.0.0.1:${ready.port}`); } catch { /* wait for complete readiness line */ }
      }
    };
    child.stderr.on('data', ready);
    child.stdout.on('data', chunk => { stdout += chunk.toString(); ready(); });
  });
  const client = new Client({ name: 'python-conformance', version: '1' });
  t.after(() => client.close());
  await client.connect(new StreamableHTTPClientTransport(new URL('/mcp', base)));
  await checkMcp(client, false, 'payments');
  const source = await openRestContentSource({ baseUrl: `${base}/content/v1`, publication: selectedPublication });
  t.after(() => source.dispose());
  const page = await source.get({ kind: 'page', documentId: 'guide.shared' }, { format: 'html' });
  assert.match(page.content, /SharedPreambleCanary/);
  assert.doesNotMatch(page.content, /InternalBodyCanary/);
  const section = await source.get({ kind: 'section', documentId: 'guide.shared', sectionId: 'shared-details' }, { format: 'markdown' });
  assert.match(section.content, /Customer-visible setup/);
  assert.doesNotMatch(section.content, /InternalBodyCanary/);
  const manifest = JSON.parse(await readFile(path.join(content, 'manifest.json'), 'utf8'));
  assert.equal(manifest.schemaVersion, 2);
  assert.equal(source.publication.product, 'payments');
  await assert.rejects(openRestContentSource({ baseUrl: `${base}/content/v1`, publication: { ...selectedPublication, product: 'other' } }));
  const query = new URLSearchParams({ ...selectedPublication, revision: '0'.repeat(64) });
  assert.equal((await fetch(`${base}/content/v1/resources?${query}`)).status, 409);
  assert.equal((await fetch(`${base}/content/v1/resources?${new URLSearchParams(selectedPublication)}`)).headers.get('Cache-Control'), 'no-store');
  assert.equal((await fetch(`${base}${manifest.publicBase}manifest.json`)).status, 200);
  assert.equal((await fetch(`${base}/discovery.json`)).status, 404, 'server exposes approved routes, not the discovery directory');
  assert.equal((await fetch(`${base}/mcp`)).status, 405);
  assert.equal((await fetch(`${base}/mcp`, { method: 'POST', headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json' }, body: '{}' })).status, 403);
  const conformance = spawnSync(process.execPath, [fileURLToPath(new URL('../adapters/serving/conformance.mjs', import.meta.url)), '--discovery', f.customer, '--mcp-url', `${base}/mcp`, '--content', content, '--content-url', `${base}/content/v1`], { encoding: 'utf8', timeout: 30_000 });
  assert.equal(conformance.status, 0, `${conformance.error ?? ''}\n${conformance.stderr}\n${conformance.stdout}`);
  assert.equal(JSON.parse(conformance.stdout).status, 'ok');
});
