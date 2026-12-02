import { createHash } from 'node:crypto';
import { SharedRateLimit, type BudgetStore } from './budget.js';
import { validateSearchNamespace, type SearchLimits } from './search-config.js';

export const searchLimitsEnabled = (limits: SearchLimits | false): limits is SearchLimits => limits !== false && Object.values(limits).some(value => value !== false);
const callerHash = (caller: string) => createHash('sha256').update(caller).digest('hex').slice(0, 16);

/** Limits use independent minute-request and daily-semantic counters. Disabled dimensions never touch storage. */
export function createSearchPolicy(options: { limits: SearchLimits | false; store?: BudgetStore; namespace?: string; now?: () => number; onStoreError?: () => void }) {
  const { limits } = options;
  if (!searchLimitsEnabled(limits)) return {};
  if (!options.store) throw new Error('Enabled search limits need a counter store');
  const store = options.store;
  const checked: BudgetStore = {
    async add(key, amount, ttl) { const total = await store.add(key, amount, ttl); if (!Number.isSafeInteger(total) || total < 0) throw new Error('Invalid counter total'); return total; },
    async get(key) { const total = await store.get(key); if (!Number.isSafeInteger(total) || total < 0) throw new Error('Invalid counter total'); return total; }
  };
  const now = options.now ?? Date.now;
  const prefix = options.namespace === undefined ? 'search' : validateSearchNamespace(options.namespace);
  const rateLimiter = limits.perCallerPerMinute === false ? undefined : new SharedRateLimit(checked, limits.perCallerPerMinute, now, () => options.onStoreError?.(), `${prefix}-rate`);
  const daily = limits.perCallerPerDay !== false || limits.perDay !== false;
  const budget = daily ? {
    async reserve(caller: string): Promise<boolean> {
      const day = new Date(now()).toISOString().slice(0, 10);
      const counters: Array<{ key: string; limit: number }> = [];
      if (limits.perCallerPerDay !== false) counters.push({ key: `${prefix}-budget:${day}:${callerHash(caller)}`, limit: limits.perCallerPerDay });
      if (limits.perDay !== false) counters.push({ key: `${prefix}-budget:${day}:all`, limit: limits.perDay });
      try {
        const totals = await Promise.all(counters.map(({ key }) => checked.add(key, 1, 172800)));
        if (totals.every((value, index) => value <= counters[index].limit)) return true;
        await Promise.all(counters.map(({ key }) => checked.add(key, -1, 172800)));
        return false;
      } catch (error) { options.onStoreError?.(); throw error; }
    }
  } : undefined;
  return { ...(rateLimiter ? { rateLimiter } : {}), ...(budget ? { budget } : {}) };
}
