import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateSearch } from './search-config.js';

test('search limits default independently and allow partial site overrides', () => {
  assert.deepEqual(validateSearch(undefined).limits, { perCallerPerDay: 100, perDay: 1000, perCallerPerMinute: 10 });
  assert.deepEqual(validateSearch({ synonyms: [['chart', 'graph']], limits: { perCallerPerDay: 250 } }).limits, { perCallerPerDay: 250, perDay: 1000, perCallerPerMinute: 10 });
});

test('search limits reject unknown settings and invalid counts', () => {
  for (const value of [null, [], { limit: 1 }, { limits: [] }, { limits: { perCaller: 10 } }, { synonyms: [['chart']] }]) assert.throws(() => validateSearch(value));
  for (const key of ['perCallerPerDay', 'perDay', 'perCallerPerMinute']) for (const value of [0, -1, 1.5, Infinity, Number.MAX_SAFE_INTEGER + 1, '100', null]) {
    assert.throws(() => validateSearch({ limits: { [key]: value } }), new RegExp(`search.limits.${key}`));
  }
});

test('search can disable all or selected limit dimensions and configure explicit storage scope', () => {
  assert.equal(validateSearch({ limits: false }).limits, false);
  assert.deepEqual(validateSearch({ limits: { perCallerPerDay: false, perCallerPerMinute: false, perDay: 2500 } }).limits, { perCallerPerDay: false, perCallerPerMinute: false, perDay: 2500 });
  assert.deepEqual(validateSearch({ store: { provider: 'memory' }, namespace: 'internal-docs.v1' }).store, { provider: 'memory' });
  assert.deepEqual(validateSearch({ store: { provider: 'upstash', urlEnv: 'COUNTER_URL', tokenEnv: 'COUNTER_TOKEN' } }).store, { provider: 'upstash', urlEnv: 'COUNTER_URL', tokenEnv: 'COUNTER_TOKEN' });
  for (const store of [false, null, [], { provider: 'unknown' }, { provider: 'memory', token: 'private' }, { provider: 'upstash' }, { provider: 'upstash', urlEnv: 'https://example.com', tokenEnv: 'TOKEN' }]) assert.throws(() => validateSearch({ store }), /search.store/);
  for (const namespace of ['', 'a b', '../site', 5, 'x'.repeat(129)]) assert.throws(() => validateSearch({ namespace }), /search.namespace/);
});
