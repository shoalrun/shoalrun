import { readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import { fingerprint, mcpDataPath } from './mcp-integrity.js';
import { samePublication, publicationKey } from './publication-identity.js';
import { canonical, within } from './output-location.js';
import { commitArtifacts } from './output-commit.js';
import type { DiscoveryManifest, DiscoveryFile, DiscoveryMarkdown } from './discovery-contract.js';
export type * from './discovery-contract.js';

export const discoveryManifestFile = 'discovery.json';
const object = (value: any): value is Record<string, any> => !!value && typeof value === 'object' && !Array.isArray(value);
const hex = (value: any): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const text = (value: any): value is string => typeof value === 'string' && value.length > 0;
const keys = (value: any, allowed: string[]) => object(value) && Object.keys(value).every(key => allowed.includes(key));
export const safeDiscoveryPath = (value: unknown): value is string => typeof value === 'string' && !!value && !/[\\\x00-\x1f\x7f:%?#]/.test(value) && !value.startsWith('/') && value.split('/').every(part => !!part && part !== '.' && part !== '..');
const safeUrl = (value: any) => typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') && safeDiscoveryPath(value.slice(1));
const descriptor = (value: any) => keys(value, ['path', 'bytes', 'digest', 'mediaType']) && Number.isSafeInteger(value.bytes) && value.bytes >= 0 && hex(value.digest) && ['text/markdown', 'application/json'].includes(value.mediaType);
/** Canonical JSON uses Unicode code-point key order, UTF-8, no whitespace. */
export function canonicalDiscoveryJson(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonicalDiscoveryJson).join(',') + ']';
  if (object(value)) return '{' + Object.keys(value).sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b))).map(key => JSON.stringify(key) + ':' + canonicalDiscoveryJson(value[key])).join(',') + '}';
  const encoded = JSON.stringify(value);
  if (encoded === undefined || typeof value === 'number' && !Number.isFinite(value)) throw new Error('Invalid canonical JSON value');
  return encoded;
}
export function discoveryRevision(manifest: Omit<DiscoveryManifest, 'revision'> | DiscoveryManifest): string {
  const { revision: _revision, ...body } = manifest as DiscoveryManifest;
  return fingerprint(canonicalDiscoveryJson(body));
}

/** Strict shape/reference validation; hashes describe integrity, not authorization. */
export function validateDiscoveryManifest(value: unknown): asserts value is DiscoveryManifest {
  const fail = (message: string): never => { throw new Error(`Invalid discovery bundle: ${message}`); };
  const m = value as any;
  if (!keys(m, ['schemaVersion', 'kind', 'publication', 'revision', 'documents', 'files', 'search', 'capabilities', 'native']) || m.schemaVersion !== 1 || m.kind !== 'shoalrun-discovery') fail('unsupported schema version or kind');
  if (!keys(m.publication, ['product', 'channel', 'version', 'language']) || ['channel', 'version', 'language'].some(key => !text(m.publication[key]) || !/^[A-Za-z0-9._-]{1,128}$/.test(m.publication[key])) || m.publication.product !== undefined && (!text(m.publication.product) || !/^[A-Za-z0-9._-]{1,128}$/.test(m.publication.product))) fail('invalid publication');
  if (!hex(m.revision) || m.revision !== discoveryRevision(m)) fail('revision digest mismatch');
  if (!object(m.files) || !Object.keys(m.files).length) fail('missing file inventory');
  for (const [name, file] of Object.entries(m.files)) if (!safeDiscoveryPath(name) || name === discoveryManifestFile || !keys(file, ['bytes', 'digest', 'mediaType']) || !descriptor(file)) fail('invalid inventory path or descriptor');
  const markdown = (ref: any, url: any) => {
    if (!descriptor(ref) || !safeDiscoveryPath(ref.path) || !safeUrl(url) || ref.path !== url.slice(1) || !ref.path.endsWith('.md') || ref.mediaType !== 'text/markdown' || !m.files[ref.path] || canonicalDiscoveryJson(m.files[ref.path]) !== canonicalDiscoveryJson({ bytes: ref.bytes, digest: ref.digest, mediaType: ref.mediaType })) fail('unknown or inconsistent Markdown reference');
  };
  if (!Array.isArray(m.documents) || !m.documents.length) fail('missing documents');
  const ids = new Set<string>();
  for (const doc of m.documents) {
    if (!keys(doc, ['id', 'title', 'summary', 'url', 'markdownUrl', 'markdown', 'sections']) || !text(doc.id) || doc.id.length > 256 || ids.has(doc.id) || !text(doc.title) || typeof doc.summary !== 'string' || typeof doc.url !== 'string' || !doc.url.startsWith('/') || doc.url.startsWith('//') || /[\\\x00-\x1f]/.test(doc.url) || !Array.isArray(doc.sections)) fail('invalid or duplicate document');
    ids.add(doc.id); markdown(doc.markdown, doc.markdownUrl);
    const sections = new Set<string>();
    for (const section of doc.sections) {
      if (!keys(section, ['id', 'title', 'markdownUrl', 'markdown', 'parentDigest', 'standalone']) || !text(section.id) || !/^[a-z0-9][a-z0-9-]{0,511}$/.test(section.id) || sections.has(section.id) || !text(section.title) || section.parentDigest !== doc.markdown.digest || typeof section.standalone !== 'boolean') fail('invalid section or parent digest');
      sections.add(section.id); markdown(section.markdown, section.markdownUrl);
    }
  }
  if (!keys(m.search, ['format', 'path']) || m.search.format !== 'shoalrun-search-documents-v1' || !safeDiscoveryPath(m.search.path) || m.files[m.search.path]?.mediaType !== 'application/json') fail('invalid search feed');
  if (!keys(m.capabilities, ['contextualSections', 'search']) || m.capabilities.contextualSections !== true || m.capabilities.search !== 'portable-lexical-v1') fail('unsupported capabilities');
  if (m.native !== undefined && (!keys(m.native, ['format', 'documents', 'searchIndex', 'searchTerms']) || m.native.format !== 'shoalrun-node-index-v1' || m.native.documents !== 'documents.json' || m.native.searchIndex !== 'search-index.json' || ['documents', 'searchIndex'].some(key => m.files[m.native[key]]?.mediaType !== 'application/json') || m.native.searchTerms !== undefined && (m.native.searchTerms !== 'search-terms.json' || m.files[m.native.searchTerms]?.mediaType !== 'application/json'))) fail('invalid optional native indexes');
}

/** Construct the portable envelope from an already selected MCP corpus. */
export function buildDiscoveryArtifacts(publication: DiscoveryManifest['publication'], docs: any[], contents: Map<string, string | Buffer>): Map<string, string | Buffer> {
  const output = new Map<string, string | Buffer>();
  const files: Record<string, DiscoveryFile> = {};
  const put = (name: string, data: string | Buffer, mediaType: string) => {
    if (!safeDiscoveryPath(name)) throw new Error(`Unsafe discovery path: ${name}`);
    output.set(name, data); files[name] = { bytes: Buffer.byteLength(data), digest: fingerprint(data), mediaType };
  };
  const md = (resource: any): DiscoveryMarkdown => {
    const name = resource.markdownUrl.slice(1), data = contents.get(name);
    if (data === undefined || fingerprint(data) !== resource.digest) throw new Error(`Missing discovery Markdown: ${name}`);
    put(name, data, 'text/markdown'); return { path: name, ...files[name] };
  };
  const documents = docs.map(doc => ({ id: doc.id, title: doc.title, summary: doc.summary ?? '', url: doc.url, markdownUrl: doc.markdownUrl, markdown: md(doc), sections: (doc.sections ?? []).map((section: any) => ({ id: section.id, title: section.title, markdownUrl: section.markdownUrl, markdown: md(section), parentDigest: section.parentDigest, standalone: section.standalone === true })) }));
  put('search-documents.json', JSON.stringify({ schemaVersion: 1, documents: documents.map(doc => ({ id: doc.id, title: doc.title, summary: doc.summary, url: doc.url, markdownUrl: doc.markdownUrl, text: String(output.get(doc.markdown.path)) })) }) + '\n', 'application/json');
  for (const name of ['documents.json', 'search-index.json', 'search-terms.json']) {
    const bytes = contents.get(name); if (bytes !== undefined) put(name, bytes, 'application/json');
  }
  const body: Omit<DiscoveryManifest, 'revision'> = { schemaVersion: 1, kind: 'shoalrun-discovery', publication, documents, files, search: { format: 'shoalrun-search-documents-v1', path: 'search-documents.json' }, capabilities: { contextualSections: true, search: 'portable-lexical-v1' }, ...(files['documents.json'] && files['search-index.json'] ? { native: { format: 'shoalrun-node-index-v1', documents: 'documents.json', searchIndex: 'search-index.json', ...(files['search-terms.json'] ? { searchTerms: 'search-terms.json' } : {}) } } : {}) };
  const manifest: DiscoveryManifest = { ...body, revision: discoveryRevision(body) };
  validateDiscoveryManifest(manifest);
  output.set(discoveryManifestFile, canonicalDiscoveryJson(manifest) + '\n');
  return output;
}

export async function openDiscoveryBundle(directory: string): Promise<{ directory: string; manifest: DiscoveryManifest; readText: (name: string) => Promise<string> }> {
  const root = await realpath(directory);
  const read = async (name: string) => {
    if (!safeDiscoveryPath(name)) throw new Error('Invalid discovery file path');
    const file = await realpath(path.join(root, name));
    if (!within(root, file) || file === root) throw new Error('Discovery file escapes bundle');
    return readFile(file);
  };
  const utf8 = (bytes: Buffer) => new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const manifest = JSON.parse(utf8(await read(discoveryManifestFile)));
  validateDiscoveryManifest(manifest);
  const bytes = new Map<string, Buffer>();
  for (const [name, ref] of Object.entries(manifest.files)) {
    const data = await read(name);
    if (data.length !== ref.bytes || fingerprint(data) !== ref.digest) throw new Error(`Discovery file digest/size mismatch: ${name}`);
    utf8(data); bytes.set(name, data);
  }
  const feed = JSON.parse(utf8(bytes.get(manifest.search.path)!));
  if (!object(feed) || feed.schemaVersion !== 1 || !Array.isArray(feed.documents) || feed.documents.length !== manifest.documents.length) throw new Error('Invalid discovery search feed');
  for (const [index, item] of feed.documents.entries()) {
    const doc = manifest.documents[index];
    if (!keys(item, ['id', 'title', 'summary', 'url', 'markdownUrl', 'text']) || ['id', 'title', 'summary', 'url', 'markdownUrl'].some(key => item[key] !== (doc as any)[key]) || item.text !== utf8(bytes.get(doc.markdown.path)!)) throw new Error('Discovery search feed differs from document inventory');
  }
  if (manifest.native) {
    const native = JSON.parse(utf8(bytes.get(manifest.native.documents)!));
    if (native.schemaVersion !== 1 || !Array.isArray(native.documents) || native.documents.length !== manifest.documents.length) throw new Error('Invalid native document inventory');
    for (const [index, doc] of native.documents.entries()) {
      const portable = manifest.documents[index];
      if (!samePublication(doc.variant, manifest.publication) || doc.id !== portable.id || doc.digest !== portable.markdown.digest || doc.markdownUrl !== portable.markdownUrl || doc.title !== portable.title || doc.url !== portable.url || !Array.isArray(doc.sections) || doc.sections.length !== portable.sections.length) throw new Error('Native document scope differs from discovery bundle');
      for (const [n, section] of doc.sections.entries()) {
        const part = portable.sections[n];
        if (section.id !== part.id || section.digest !== part.markdown.digest || section.markdownUrl !== part.markdownUrl || section.parentDigest !== portable.markdown.digest || section.parentMarkdownUrl !== portable.markdownUrl) throw new Error('Native section differs from discovery bundle');
      }
    }
    for (const name of [manifest.native.searchIndex, manifest.native.searchTerms].filter((name): name is string => !!name)) {
      const index = JSON.parse(utf8(bytes.get(name)!));
      if (index.schemaVersion !== 1 || !Array.isArray(index.documents) || index.documents.length !== manifest.documents.length) throw new Error('Invalid native search inventory');
      const seen = new Set<string>();
      for (const hit of index.documents) {
        const doc = manifest.documents.find(doc => doc.id === hit.id);
        if (!doc || seen.has(hit.id) || hit.variant !== publicationKey(manifest.publication) || hit.markdownUrl !== doc.markdownUrl || hit.url !== doc.url || hit.title !== doc.title || !Array.isArray(hit.sections) || hit.sections.length !== doc.sections.length) throw new Error('Native search scope differs from discovery bundle');
        seen.add(hit.id);
        for (const section of hit.sections) if (!doc.sections.some(item => item.id === section.id && item.markdownUrl === section.markdownUrl && item.title === section.title)) throw new Error('Native search section differs from discovery bundle');
      }
    }
  }
  const freeze = (value: any) => { if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); } };
  freeze(manifest);
  return { directory: root, manifest, readText: async name => {
    const expected = manifest.files[name];
    if (!expected) throw Object.assign(new Error('Discovery read is outside the pinned inventory'), { code: 'ENOENT' });
    // Missing promised bytes are corruption, not an optional-index fallback.
    const data = await read(name).catch(() => { throw new Error(`Pinned discovery file is unavailable: ${name}`); });
    if (data.length !== expected.bytes || fingerprint(data) !== expected.digest) throw new Error(`Discovery revision bytes changed: ${name}`);
    return utf8(data);
  } };
}

/** Extract only data, never host policy, analytics code, or source files. */
export async function exportDiscoveryBundle(siteDirectory: string, outDirectory: string): Promise<DiscoveryManifest> {
  const site = canonical(siteDirectory), output = canonical(outDirectory);
  if (within(site, output) || within(output, site)) throw new Error('Discovery output must be separate from the built site');
  const { loadMcpRuntime } = await import('./mcp-http.js');
  const loaded = await loadMcpRuntime(site);
  if (!loaded) throw new Error('Build the site with MCP enabled before exporting its discovery bundle');
  const opened = await openDiscoveryBundle(path.join(site, mcpDataPath));
  const artifacts = new Map<string, string | Buffer>();
  artifacts.set(discoveryManifestFile, canonicalDiscoveryJson(opened.manifest) + '\n');
  for (const name of Object.keys(opened.manifest.files)) artifacts.set(name, await opened.readText(name));
  await commitArtifacts(output, artifacts, undefined, 'discovery');
  return opened.manifest;
}
