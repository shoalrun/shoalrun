import { DocumentationError, documentationTokens, listDocumentationPublications, searchDocumentation, getDocumentationPage, getDocumentationOutline, getDocumentationSection, type DocumentationReader } from './documentation-core.js';
import type { DocumentationBackend } from './docs-mcp.js';
import type { DiscoveryManifest, DiscoveryDocument, DiscoverySection } from './discovery-contract.js';

/** Baseline reader for bundles without the optional optimized Node indexes. */
export function discoveryBackend(directory: string, manifest: DiscoveryManifest, reader: DocumentationReader): DocumentationBackend {
  if (manifest.native) {
    // The legacy search reader probes this conventional filename. An inventory
    // entry proves integrity, but only the capability declaration authorizes its
    // use as a scoped native index. Ignore an undeclared file, even if present.
    const nativeReader: DocumentationReader = name => {
      if (name === 'search-terms.json' && !manifest.native!.searchTerms) return Promise.reject(Object.assign(new Error('Native term index is not declared'), { code: 'ENOENT' }));
      return reader(name);
    };
    return {
      publications: options => listDocumentationPublications(directory, options, nativeReader), search: (query, options) => searchDocumentation(directory, query, options, nativeReader),
      page: (id, options) => getDocumentationPage(directory, id, options, nativeReader), outline: (id, options) => getDocumentationOutline(directory, id, options, nativeReader), section: (id, section, options) => getDocumentationSection(directory, id, section, options, nativeReader),
    };
  }
  const scope = (options: any) => {
    if (['product', 'channel', 'version', 'language'].some(key => options[key] !== undefined && options[key] !== manifest.publication[key as keyof typeof manifest.publication])) throw new DocumentationError('invalid_input', 'This bundle serves a different publication');
  };
  const bounded = (body: object, maxTokens = 4096, truncated = false) => {
    const budget = { maxTokens, encoding: 'cl100k_base', tokens: maxTokens, truncated };
    const result = { ...body, budget };
    for (let n = 0; n < 8; n++) {
      const count = documentationTokens(JSON.stringify(result));
      if (count === budget.tokens) break;
      budget.tokens = count;
    }
    return { result, fits: documentationTokens(JSON.stringify(result)) <= maxTokens };
  };
  const complete = (body: object, options: any) => {
    scope(options); const value = bounded(body, options.maxTokens);
    if (!value.fits) throw new DocumentationError('invalid_input', 'maxTokens is too small for the complete result. Increase the budget.');
    return value.result;
  };
  const find = (id: string, options: any) => {
    scope(options); const doc = manifest.documents.find(doc => doc.id === id);
    if (!doc) throw new DocumentationError('unknown_page', `No document with ID ${id}`);
    return doc;
  };
  const markdown = (ref: { path: string }) => reader(ref.path);
  const sectionMetadata = (doc: DiscoveryDocument, section: DiscoverySection) => ({ id: section.id, title: section.title, depth: 2, standalone: section.standalone, markdownUrl: section.markdownUrl, parentMarkdownUrl: doc.markdownUrl, parentDigest: section.parentDigest, digest: section.markdown.digest, markdownBytes: section.markdown.bytes });
  return {
    searchDescription: 'Search this fixed documentation bundle using portable lexical matching. Follow read.tool and read.arguments from each result. Ranking may differ from the native Shoalrun index.',
    async publications(options) {
      const offset = options.offset ?? 0, publications = offset === 0 ? [manifest.publication] : [];
      return complete({ status: 'ok', total: 1, offset, publications }, { ...options, maxTokens: options.maxTokens ?? 2048 });
    },
    async search(query, options) {
      scope(options);
      if (!query.trim() || query.length > 4096) throw new DocumentationError('invalid_input', 'query must contain 1–4096 characters');
      const words = [...new Set(query.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}_-]+/gu) ?? [])];
      const matches = await Promise.all(manifest.documents.map(async doc => {
        const body = (await markdown(doc.markdown)).normalize('NFKC').toLowerCase();
        const title = doc.title.normalize('NFKC').toLowerCase();
        const score = words.reduce((total, word) => total + (title.includes(word) ? 4 : body.includes(word) ? 1 : 0), 0);
        return { doc, score };
      }));
      const ranked = matches.filter(item => item.score > 0).sort((a, b) => b.score - a.score || a.doc.id.localeCompare(b.doc.id));
      let results = ranked.slice(0, options.limit ?? 8).map(({ doc, score }) => ({ id: doc.id, title: doc.title, summary: doc.summary, url: doc.url, markdownUrl: doc.markdownUrl, pageMarkdownUrl: doc.markdownUrl, publication: manifest.publication, score, read: { tool: 'get_page', arguments: { id: doc.id, ...manifest.publication } } }));
      while (true) {
        const value = bounded({ status: 'ok', query, total: ranked.length, results }, options.maxTokens, results.length < ranked.length);
        if (value.fits) return value.result;
        if (!results.length) throw new DocumentationError('invalid_input', 'maxTokens is too small for search metadata');
        results = results.slice(0, -1);
      }
    },
    async page(id, options) {
      const doc = find(id, options), content = await markdown(doc.markdown);
      const metadata = { status: 'ok', id: doc.id, title: doc.title, url: doc.url, markdownUrl: doc.markdownUrl, publication: manifest.publication };
      const value = bounded({ ...metadata, content }, options.maxTokens);
      if (value.fits) return value.result;
      const characters = [...content]; let low = 0, high = characters.length;
      if (!bounded({ ...metadata, content: '' }, options.maxTokens, true).fits) throw new DocumentationError('invalid_input', 'maxTokens is too small for page metadata');
      while (low < high) { const middle = Math.ceil((low + high) / 2); if (bounded({ ...metadata, content: characters.slice(0, middle).join('') }, options.maxTokens, true).fits) low = middle; else high = middle - 1; }
      return bounded({ ...metadata, content: characters.slice(0, low).join('') }, options.maxTokens, true).result;
    },
    async outline(id, options) {
      const doc = find(id, options);
      return complete({ status: 'ok', id, title: doc.title, publication: manifest.publication, markdownUrl: doc.markdownUrl, digest: doc.markdown.digest, sections: doc.sections.map(section => sectionMetadata(doc, section)) }, options);
    },
    async section(id, sectionId, options) {
      const doc = find(id, options), section = doc.sections.find(section => section.id === sectionId);
      if (!section) throw new DocumentationError('unknown_section', `No section ${sectionId}`);
      return complete({ status: 'ok', id, publication: manifest.publication, section: sectionMetadata(doc, section), content: await markdown(section.markdown) }, options);
    },
  };
}
