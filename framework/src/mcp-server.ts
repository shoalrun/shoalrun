import { openDiscoveryBundle, validateDiscoveryManifest } from './discovery.js';
import { createMcpHttpHandler, type McpRuntime } from './mcp-http.js';
import { resolveMcp } from './mcp-config.js';
import { discoveryBackend } from './discovery-reader.js';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
export { openDiscoveryBundle, exportDiscoveryBundle, validateDiscoveryManifest, discoveryRevision } from './discovery.js';
export type * from './discovery-contract.js';

export type McpHandlerOptions = {
  /** An extracted discovery bundle, not a source checkout or arbitrary site. */
  directory: string;
  path?: string;
  allowedHosts: string[];
  allowedOrigins?: string[];
};

/** Open a pinned data-only bundle. The host owns auth, listener and shutdown. */
export async function createMcpHandler(options: McpHandlerOptions): Promise<(request: Request) => Promise<Response>> {
  const opened = await openDiscoveryBundle(options.directory);
  const config = resolveMcp({ enabled: true, access: 'public', publication: opened.manifest.publication, path: options.path ?? '/mcp', allowedHosts: options.allowedHosts, allowedOrigins: options.allowedOrigins ?? [] })!;
  const runtime: McpRuntime = { ...config, schemaVersion: 1, dataDirectory: '', inventory: {}, corpusDigest: opened.manifest.revision, buildId: opened.manifest.revision };
  const handler = createMcpHttpHandler({ runtime, directory: opened.directory, backend: discoveryBackend(opened.directory, opened.manifest, opened.readText) });
  return async request => {
    request.signal.throwIfAborted();
    try {
      const current = JSON.parse(await readFile(path.join(opened.directory, 'discovery.json'), 'utf8'));
      validateDiscoveryManifest(current);
      if (current.revision !== opened.manifest.revision) throw new Error('Discovery revision changed');
    } catch {
      return new Response(JSON.stringify({ error: 'Discovery bundle changed or is unavailable; open a new handler for the new revision' }), { status: 503, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
    }
    return handler(request);
  };
}
