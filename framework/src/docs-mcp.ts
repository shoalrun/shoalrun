import { mcpClientMetadata } from './mcp-client-metadata.js';
import type { ServerContext, StandardSchemaWithJSON } from '@modelcontextprotocol/server';
import { attemptAnalytics, type McpAnalyticsEvent } from './mcp-analytics.js';
import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import * as z from 'zod/v4';
import { bundledDocumentation, DocumentationError, documentationFailure, getDocumentationOutline, getDocumentationSection, getDocumentationPage, listDocumentationPublications, searchDocumentation } from './documentation-core.js';

export type DocumentationBackend = {
  searchDescription?: string;
  publications(options: any): Promise<object>;
  search(query: string, options: any): Promise<object>;
  page(id: string, options: any): Promise<object>;
  outline(id: string, options: any): Promise<object>;
  section(id: string, section: string, options: any): Promise<object>;
};

export function createDocsMcpServer(directory = bundledDocumentation, publication?: { product?: string; channel: string; version: string; language: string }, analytics?: { clientMetadata?: boolean; buildId: string; capture(event: McpAnalyticsEvent): unknown }, discardAnalyticsArguments = false, backend?: DocumentationBackend) {
  const operations: DocumentationBackend = backend ?? {
    publications: options => listDocumentationPublications(directory, options), search: (query, options) => searchDocumentation(directory, query, options),
    page: (id, options) => getDocumentationPage(directory, id, options), outline: (id, options) => getDocumentationOutline(directory, id, options), section: (id, section, options) => getDocumentationSection(directory, id, section, options),
  };
  const server = new McpServer({ name: 'shoalrun-docs', version: '0.0.0' }, { maxToolInputElements: 1024 });
  const scope = <T extends { product?: string; channel?: string; version?: string; language?: string }>(filters: T): T => {
    if (!publication) return filters;
    for (const key of ['product', 'channel', 'version', 'language'] as const) if (filters[key] !== undefined && filters[key] !== publication[key]) throw new DocumentationError('invalid_input', 'This MCP endpoint serves a different publication');
    return { ...filters, ...publication };
  };
  const coordinate = (key: 'product' | 'channel' | 'version' | 'language') => z.string().optional().describe(publication ? `This endpoint serves ${key}=${publication[key]}; omit this argument or pass that exact value.` : `Select the documentation ${key}.`);
  const options = {
    product: coordinate('product'), channel: coordinate('channel'), version: coordinate('version'), language: coordinate('language'),
    maxTokens: z.number().int().min(256).max(100_000).default(4096).describe('Maximum serialized result tokens, counted with cl100k_base, including metadata.'),
  };
  // A client may cache the instrumented schema after withdrawing consent.
  // Discard only analytics-owned fields while preserving strict tool validation.
  const schema = <T extends z.ZodObject>(original: T): StandardSchemaWithJSON<z.input<T>, z.output<T>> => {
    if (!discardAnalyticsArguments) return original;
    return { '~standard': { ...original['~standard'], validate(value) {
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        const { context: _context, llm_model: _model, conversation_id: _conversation, ...clean } = value as Record<string, unknown>;
        return original['~standard'].validate(clean);
      }
      return original['~standard'].validate(value);
    } } };
  };
  const annotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
  const respond = async (tool: string, context: ServerContext, operation: () => Promise<object>) => {
    const start = performance.now();
    let isError = false;
    let errorCode: string | undefined;
    let pageId: string | undefined;
    let sectionId: string | undefined;
    try {
      const result = await operation();
      const data = result as { id?: string; section?: { id?: string } };
      pageId = data.id;
      sectionId = data.section?.id;
      return { content: [{ type: 'text' as const, text: JSON.stringify(result) }], structuredContent: result as Record<string, unknown> };
    } catch (error) {
      const result = documentationFailure(error);
      isError = true;
      errorCode = result.error.code;
      return { isError: true, content: [{ type: 'text' as const, text: JSON.stringify(result) }], structuredContent: result };
    } finally {
      if (analytics && publication) await attemptAnalytics(() => analytics.capture({ name: 'mcp_tool_call', ...(analytics.clientMetadata ? mcpClientMetadata(context, server.server.getClientVersion()) : {}), tool, durationMs: Math.max(0, performance.now() - start), isError, ...(errorCode ? { errorCode } : {}), ...(pageId ? { pageId } : {}), ...(sectionId ? { sectionId } : {}), buildId: analytics.buildId, publication: { ...publication } }));
    }
  };
  server.registerTool('get_publications', {
    description: 'Discover available product/channel/version/language coordinates before searching. Returns one compact page and concise product defaults; follow nextOffset for more. Products have independent versions. Preserve the selected product and publication coordinates in subsequent search and read calls. This endpoint lists only its published scope.',
    inputSchema: schema(z.object({ ...options, maxTokens: z.number().int().min(256).max(100_000).default(2048), limit: z.number().int().min(1).max(100).default(20), offset: z.number().int().min(0).default(0) }).strict()),
    annotations,
  }, (filters, context) => respond('get_publications', context, () => operations.publications({ ...scope(filters), ...(publication ? { publication } : {}) })));
  server.registerTool('search_docs', {
    description: operations.searchDescription ?? 'Search the documentation by keyword. Use get_publications to discover product/version scope when unknown. Partial fallback favors field relevance among results within one meaningful term of the best coverage (at least two matched). Complete lexical matches normally precede partial fallback; stronger near-complete matches can outrank body-only complete matches (matchMode: mixed). Search covers titles, summaries, headings, and bounded article text. For each chosen result, call read.tool with read.arguments exactly, retaining product and all publication coordinates. Section recommendations require an author declaration of self-contained content. The result markdownUrl fetches the recommended section or full page; pageMarkdownUrl is always the full-page fallback. Do not guess a section ID or request an outline first.',
    inputSchema: schema(z.object({ query: z.string(), limit: z.number().int().min(1).max(100).default(8), ...options }).strict()),
    annotations,
  }, ({ query, ...filters }, context) => respond('search_docs', context, () => operations.search(query, scope(filters))));
  server.registerTool('get_page', {
    description: 'Read a published Markdown page by the stable document ID returned from search_docs. Retain its product/channel/version/language coordinates; IDs can repeat across products. Includes all reader-marked sections. Check budget.truncated; increase maxTokens if needed.',
    inputSchema: schema(z.object({ id: z.string(), ...options }).strict()),
    annotations,
  }, ({ id, ...filters }, context) => respond('get_page', context, () => operations.page(id, scope(filters))));
  server.registerTool('get_outline', {
    description: 'List top-level Markdown sections, exact digests, sizes, and fetch URLs for a page. IDs can change on rename or reorder; retain publication and parent digest when citing.',
    inputSchema: schema(z.object({ id: z.string(), ...options }).strict()), annotations,
  }, ({ id, ...filters }, context) => respond('get_outline', context, () => operations.outline(id, scope(filters))));
  server.registerTool('get_section', {
    description: 'Read one complete Markdown section by page ID and section ID from get_outline. Includes parent preamble and all nested reader-marked content; other sections may contain prerequisites. Increase maxTokens if it does not fit; never truncates blocks.',
    inputSchema: schema(z.object({ id: z.string(), section: z.string(), ...options }).strict()), annotations,
  }, ({ id, section, ...filters }, context) => respond('get_section', context, () => operations.section(id, section, scope(filters))));
  return server;
}

export function serveDocsMcp(directory = bundledDocumentation) {
  return serveStdio(() => createDocsMcpServer(directory), { onerror: error => process.stderr.write(`MCP: ${error.message}\n`) });
}
