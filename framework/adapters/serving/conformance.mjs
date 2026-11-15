#!/usr/bin/env node
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { openDiscoveryBundle } from '@shoalrun/cli/mcp/server';
import { openRestContentSource } from '@shoalrun/cli/content';

const usage = 'Usage: node conformance.mjs --discovery DIR --mcp-url URL [--content DIR --content-url URL]\nOptional: SHOALRUN_CONFORMANCE_HEADERS contains a JSON object of request headers for your host.';
const known = new Set(['--discovery', '--mcp-url', '--content', '--content-url']);

async function main(args) {
  if (args.length === 1 && args[0] === '--help') { console.log(usage); return; }
  const options = {};
  for (let index = 0; index < args.length; index += 2) {
    const key = args[index], value = args[index + 1];
    if (!known.has(key) || !value || value.startsWith('--') || options[key]) throw new Error(usage);
    options[key] = value;
  }
  if (!options['--discovery'] || !options['--mcp-url'] || !!options['--content'] !== !!options['--content-url']) throw new Error(usage);
  const endpoint = new URL(options['--mcp-url']);
  if (!['http:', 'https:'].includes(endpoint.protocol) || endpoint.username || endpoint.password) throw new Error('MCP URL must be HTTP(S) without embedded credentials.');
  const headers = new Headers();
  if (process.env.SHOALRUN_CONFORMANCE_HEADERS) {
    let configured;
    try { configured = JSON.parse(process.env.SHOALRUN_CONFORMANCE_HEADERS); }
    catch { throw new Error('SHOALRUN_CONFORMANCE_HEADERS must contain valid JSON.'); }
    if (!configured || typeof configured !== 'object' || Array.isArray(configured) || Object.values(configured).some(value => typeof value !== 'string')) throw new Error('SHOALRUN_CONFORMANCE_HEADERS must be a JSON object of string header values.');
    for (const [name, value] of Object.entries(configured)) headers.set(name, value);
  }
  const { manifest, directory } = await openDiscoveryBundle(options['--discovery']);
  const publication = manifest.publication, ids = new Set(manifest.documents.map(doc => doc.id));
  // This runner uses finite JSON HTTP directly; adapter implementations need no
  // JavaScript MCP SDK. The repository tests separately exercise a real SDK.
  let requestId = 0, protocolVersion;
  const rpc = async (method, params, notification = false) => {
    const requestHeaders = new Headers(headers);
    requestHeaders.set('Content-Type', 'application/json');
    requestHeaders.set('Accept', 'application/json, text/event-stream');
    if (protocolVersion) requestHeaders.set('MCP-Protocol-Version', protocolVersion);
    const response = await fetch(endpoint, { method: 'POST', headers: requestHeaders, signal: AbortSignal.timeout(15_000), body: JSON.stringify({ jsonrpc: '2.0', ...(notification ? {} : { id: ++requestId }), method, ...(params === undefined ? {} : { params }) }) });
    if (notification) { await response.arrayBuffer(); assert.ok(response.ok, 'MCP notification was rejected'); return; }
    assert.equal(response.status, 200, `MCP ${method} HTTP response must be 200`);
    assert.match(response.headers.get('Content-Type') ?? '', /application\/json/i, 'Serving profile requires finite JSON MCP responses');
    const message = await response.json();
    assert.equal(message.jsonrpc, '2.0');
    assert.equal(message.id, requestId, 'MCP response ID must match the request');
    assert.ok(!message.error, `MCP ${method} returned a protocol error`);
    assert.ok(message.result && typeof message.result === 'object', `MCP ${method} returned no result`);
    return message.result;
  };
  const client = { listTools: () => rpc('tools/list'), callTool: params => rpc('tools/call', params) };
  let checks = 0;
  const check = (condition, message) => { assert.ok(condition, message); checks++; };
  const call = async (name, arguments_) => {
    const result = await client.callTool({ name, arguments: arguments_ });
    check(!result.isError, `${name} rejected an available resource`);
    check(result.structuredContent && typeof result.structuredContent === 'object', `${name} needs structuredContent`);
    return result.structuredContent;
  };
  try {
    const initialized = await rpc('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'shoalrun-adapter-conformance', version: '1' } });
    assert.equal(typeof initialized.protocolVersion, 'string', 'MCP initialize must select a protocol version');
    protocolVersion = initialized.protocolVersion;
    await rpc('notifications/initialized', undefined, true);
    const tools = (await client.listTools()).tools;
    assert.deepEqual(tools.map(tool => tool.name).sort(), ['get_outline', 'get_page', 'get_publications', 'get_section', 'search_docs']); checks++;
    check(tools.every(tool => tool.annotations?.readOnlyHint === true), 'All documentation tools must declare readOnlyHint');
    const publications = await call('get_publications', {});
    check(publications.publications?.length === 1 && same(publications.publications[0], publication), 'Endpoint must expose exactly the bundle publication');
    for (const doc of manifest.documents) {
      const page = await call('get_page', { id: doc.id, ...publication, maxTokens: 100_000 });
      check(page.id === doc.id, 'Page identity differs from bundle');
      check(same(page.publication, publication), 'Page publication differs from bundle');
      const expected = await readFile(path.join(directory, doc.markdown.path), 'utf8');
      check(typeof page.content === 'string' && (page.budget?.truncated ? expected.startsWith(page.content) : page.content === expected), 'Page bytes differ from bundle');
      const outline = await call('get_outline', { id: doc.id, ...publication, maxTokens: 100_000 });
      check(same((outline.sections ?? []).map(section => section.id), doc.sections.map(section => section.id)), 'Outline section identities differ from bundle');
      for (const section of doc.sections) {
        const part = await call('get_section', { id: doc.id, section: section.id, ...publication, maxTokens: 100_000 });
        const body = await readFile(path.join(directory, section.markdown.path), 'utf8');
        check(part.content === body, 'Contextual section bytes differ from bundle');
      }
      const search = await call('search_docs', { query: doc.title, ...publication, limit: 100, maxTokens: 100_000 });
      check(Array.isArray(search.results) && search.results.length > 0, 'Search must return results for an existing document title');
      check(search.results.every(result => ids.has(result.id)), 'Search exposed a document outside its bundle');
    }
    let absent = 'shoalrun-conformance-unknown'; while (ids.has(absent)) absent += '-x';
    check((await client.callTool({ name: 'get_page', arguments: { id: absent, ...publication } })).isError === true, 'Unknown page must be rejected');
    const outsideVersion = publication.version === 'shoalrun-conformance-outside' ? 'shoalrun-conformance-other' : 'shoalrun-conformance-outside';
    check((await client.callTool({ name: 'get_page', arguments: { id: manifest.documents[0].id, ...publication, version: outsideVersion } })).isError === true, 'Cross-publication read must be rejected');
    if (options['--content']) {
      const contentDirectory = path.resolve(options['--content']);
      const content = JSON.parse(await readFile(path.join(contentDirectory, 'manifest.json'), 'utf8'));
      const fetchWithHeaders = async (input, init) => {
        const merged = new Headers(input instanceof Request ? input.headers : undefined);
        for (const [name, value] of new Headers(init?.headers)) merged.set(name, value);
        for (const [name, value] of headers) merged.set(name, value);
        return fetch(input, { ...init, headers: merged });
      };
      const source = await openRestContentSource({ baseUrl: options['--content-url'], publication: content.publication, revision: content.digest, fetch: fetchWithHeaders });
      try {
        check(source.revision === content.digest, 'Content API revision differs from supplied export');
        check(source.list().length === content.resources.length && content.resources.every(resource => source.list().some(other => same(resource, other))), 'Content API inventory differs from supplied export');
        for (const resource of content.resources) for (const [format, descriptor] of Object.entries(resource.representations)) {
          const result = await source.get(resource.ref, { format });
          check(result.content === await readFile(path.join(contentDirectory, descriptor.path), 'utf8'), 'Content representation bytes differ from export');
        }
      } finally { source.dispose(); }
    }
    console.log(JSON.stringify({ status: 'ok', checks, discoveryRevision: manifest.revision, content: !!options['--content'] }, null, 2));
  } finally { /* The serving profile is stateless: no session teardown is needed. */ }
}
function same(left, right) {
  const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
  return JSON.stringify(canonical(left)) === JSON.stringify(canonical(right));
}
main(process.argv.slice(2)).catch(error => { console.error(`Adapter conformance failed: ${error.message}`); process.exitCode = 1; });
