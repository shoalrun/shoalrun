import { memoryBudgetStore, type BudgetStore } from './budget.js';
import { envBudgetStore } from './budget-store.js';
import { validateReaderFilters } from './reader-filters.js';
import { prepareSearchRetrieval } from './retrieval-runtime.js';
import { createSearchHandler, type SearchHandlerOptions } from './search-handler.js';
import { validateSearch, validateSearchNamespace } from './search-config.js';
import { createSearchPolicy, searchLimitsEnabled } from './search-policy.js';
import type { SearchClientKey } from './search-identity.js';

export { memoryBudgetStore } from './budget.js';
export type { BudgetStore } from './budget.js';
export { envBudgetStore, restBudgetStore } from './budget-store.js';
export { clientKeyFromTrustedHeader } from './search-identity.js';
export type { SearchClientKey, SearchIdentityError } from './search-identity.js';
export type { SearchHandlerOptions } from './search-handler.js';

export type SearchRuntimeOptions = {
  directory: string;
  settings: Record<string, unknown>;
  hosts: string[];
  env?: NodeJS.ProcessEnv;
  /** A single process owns memory counters. Shared execution never silently falls back to memory. */
  execution?: 'single-process' | 'shared';
  store?: BudgetStore;
  namespace?: string;
  clientKey?: SearchClientKey;
  onFallback?: SearchHandlerOptions['onFallback'];
  onIdentityError?: SearchHandlerOptions['onIdentityError'];
};

/** Mount lexical and semantic search in a host-owned Node application. The host supplies authentication and HTTPS. */
export async function createSearchRuntime(options: SearchRuntimeOptions): Promise<(request: Request) => Promise<Response>> {
  const search = validateSearch(options.settings.search);
  if (options.execution !== undefined && options.execution !== 'single-process' && options.execution !== 'shared') throw new Error('Search execution must be single-process or shared');
  const namespace = options.namespace === undefined ? search.namespace : validateSearchNamespace(options.namespace);
  let store: BudgetStore | undefined;
  if (searchLimitsEnabled(search.limits)) {
    if (options.store !== undefined) {
      if (!options.store || typeof options.store.add !== 'function' || typeof options.store.get !== 'function') throw new Error('A custom search store must implement atomic add and get');
      store = options.store;
    }
    else if (search.store?.provider === 'upstash') store = envBudgetStore(search.store, options.env ?? process.env);
    else {
      if (options.execution === 'shared') throw new Error('Hosted semantic search needs a shared budget store, or search.limits: false; memory counters require single-process execution');
      store = memoryBudgetStore(Date.now, { maxEntries: 100000 });
    }
  }
  const policy = createSearchPolicy({ limits: search.limits, store, namespace, onStoreError: () => console.error('Search counter store is unavailable') });
  const setup = await prepareSearchRetrieval(options.directory, options.settings, options.env);
  return createSearchHandler({ ...setup, ...policy, hosts: options.hosts, readerFilters: validateReaderFilters(options.settings.readerFilters), ...(options.clientKey ? { clientKey: options.clientKey } : {}), ...(options.onFallback ? { onFallback: options.onFallback } : {}), ...(options.onIdentityError ? { onIdentityError: options.onIdentityError } : {}) });
}
