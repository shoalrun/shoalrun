import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createSearchRuntime, type SearchRuntimeOptions } from './search-runtime.js';
import { allowedHosts, type FunctionRuntime, type AskFunction } from './function-runtime.js';

export type HostedSearchOptions = Pick<SearchRuntimeOptions, 'store' | 'namespace' | 'clientKey' | 'onFallback' | 'onIdentityError'>;

export async function createHostedSearchFunction(directory: string, env: NodeJS.ProcessEnv = process.env, options: HostedSearchOptions = {}): Promise<AskFunction> {
  const runtime = JSON.parse(await readFile(path.join(directory, 'runtime.json'), 'utf8')) as FunctionRuntime;
  if (runtime?.schemaVersion !== 1 || !runtime.settings) throw new Error('runtime.json is not a Shoalrun search function file');
  // New search settings win. Retain standalone and legacy chat-derived metadata.
  const search = runtime.settings.search as Record<string, unknown> | undefined;
  const legacy = runtime.settings.chat as { budget?: { store?: unknown } } | undefined;
  const legacyStore = runtime.searchStore ?? legacy?.budget?.store;
  const settings = { ...runtime.settings, search: search && typeof search === 'object' && !Array.isArray(search) ? { ...search, ...(search.store === undefined && legacyStore ? { store: legacyStore } : {}) } : search === undefined && legacyStore ? { store: legacyStore } : search };
  return createSearchRuntime({ directory: path.join(directory, 'site'), settings, env, hosts: allowedHosts(runtime, env), execution: 'shared', ...options, clientKey: options.clientKey ?? (request => request.headers.get(runtime.callerHeader ?? 'x-vercel-forwarded-for')?.split(',')[0].trim() || 'unknown'), onFallback: options.onFallback ?? (reason => console.warn(`Search fallback: ${reason}`)) });
}
