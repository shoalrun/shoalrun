import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clientKeyFromTrustedHeader } from './search-identity.js';

test('trusted caller header preserves opaque user identities and distinguishes missing values', async () => {
  const identity = clientKeyFromTrustedHeader('X-Auth-Request-User');
  const request = (value?: string) => new Request('https://docs.example/search', { headers: value === undefined ? {} : { 'x-auth-request-user': value } });
  assert.equal(await identity(request('  tenant:Research, user:Alex  Smith  ')), 'tenant:Research, user:Alex  Smith');
  assert.equal(await identity(request()), undefined);
  assert.equal(await identity(request('   ')), undefined);
  const forwardedUser = clientKeyFromTrustedHeader('x-forwarded-user');
  assert.equal(await forwardedUser(new Request('https://docs.example/search', { headers: { 'x-forwarded-user': 'alice,bob' } })), 'alice,bob');
});

test('trusted caller header rejects transport, token, IP, and invalid header names', () => {
  for (const name of ['', 'x user', ' x-user', 'x-user\n', 'Host', 'Authorization', 'Cookie', 'X-Forwarded-For', 'X-Forwarded-Proto', 'cf-connecting-ip', 'Content-Type', 'Sec-Fetch-Site', 'Proxy-Authorization']) {
    assert.throws(() => clientKeyFromTrustedHeader(name), /dedicated trusted user-identity header/);
  }
});
