import assert from 'node:assert/strict';
import test from 'node:test';
import { memoryBudgetStore, type BudgetStore } from './budget.js';
import { createSearchPolicy } from './search-policy.js';

const off = { perCallerPerDay: false, perDay: false, perCallerPerMinute: false } as const;
test('disabled search dimensions do not touch storage, and namespaces isolate shared counters', async () => {
  const calls: string[] = [];
  const source = memoryBudgetStore();
  const store: BudgetStore = { add: async (key, n, ttl) => { calls.push(key); return source.add(key, n, ttl); }, get: async key => { calls.push(key); return source.get(key); } };
  assert.deepEqual(createSearchPolicy({ limits: false, store }), {});
  assert.deepEqual(createSearchPolicy({ limits: off, store }), {});
  assert.equal(calls.length, 0);
  const first = createSearchPolicy({ limits: { ...off, perDay: 1 }, store, namespace: 'first' });
  assert.equal(await first.budget!.reserve('user'), true);
  assert.equal(await first.budget!.reserve('another-user'), false);
  assert.ok(calls.every(key => key.startsWith('first-budget:') && key.endsWith(':all')));
  const second = createSearchPolicy({ limits: { ...off, perDay: 1 }, store, namespace: 'second' });
  assert.equal(await second.budget!.reserve('user'), true);
  calls.length = 0;
  const personal = createSearchPolicy({ limits: { ...off, perCallerPerDay: 1 }, store });
  assert.equal(await personal.budget!.reserve('user'), true);
  assert.equal(await personal.budget!.reserve('user'), false);
  assert.equal(await personal.budget!.reserve('other'), true);
  assert.ok(calls.every(key => key.startsWith('search-budget:') && !key.endsWith(':all') && !key.includes('user')));
});

test('search counters handle concurrent requests, UTC rollover and independent request throttles', async () => {
  let now = Date.parse('2026-12-02T23:59:59Z');
  const store = memoryBudgetStore(() => now);
  const policy = createSearchPolicy({ store, limits: { perCallerPerDay: 3, perDay: 7, perCallerPerMinute: 2 }, now: () => now });
  assert.equal((await Promise.all(Array.from({ length: 20 }, () => policy.budget!.reserve('one')))).filter(Boolean).length, 3);
  assert.equal((await Promise.all(Array.from({ length: 20 }, (_, i) => policy.budget!.reserve(String(i))))).filter(Boolean).length, 4);
  assert.equal((await policy.rateLimiter!.take('one')).allowed, true);
  assert.equal((await policy.rateLimiter!.take('one')).allowed, true);
  assert.equal((await policy.rateLimiter!.take('one')).allowed, false);
  now += 2000;
  assert.equal(await policy.budget!.reserve('one'), true);
  assert.equal((await policy.rateLimiter!.take('one')).allowed, true);
});

test('counter outages fail closed without a memory fallback; bounded memory never evicts active quotas', async () => {
  let failures = 0;
  const broken: BudgetStore = { async add() { throw new Error('private connection details'); }, async get() { throw new Error('private'); } };
  const policy = createSearchPolicy({ store: broken, limits: { perCallerPerDay: false, perDay: 10, perCallerPerMinute: 2 }, onStoreError: () => failures++ });
  await assert.rejects(policy.budget!.reserve('a'));
  assert.equal((await policy.rateLimiter!.take('a')).allowed, false);
  assert.equal(failures, 2);
  let now = 0;
  const store = memoryBudgetStore(() => now, { maxEntries: 1 });
  assert.equal(await store.add('existing', 1, 1), 1);
  await assert.rejects(store.add('new', 1, 1), /capacity/);
  assert.equal(await store.add('existing', 1, 1), 2);
  now = 1000;
  assert.equal(await store.add('new', 1, 1), 1);
  assert.equal(await store.get('existing'), 0);
  assert.equal(await memoryBudgetStore().get('existing'), 0, 'new process-local state starts empty');
  for (const maxEntries of [0, -1, 1.5]) assert.throws(() => memoryBudgetStore(Date.now, { maxEntries }));
});
