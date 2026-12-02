/** A stable quota identity supplied by the host, after its authentication checks. */
export type SearchClientKey = (request: Request) => string | undefined | Promise<string | undefined>;

/** Diagnostic categories intentionally omit the identity and the host's exception text. */
export type SearchIdentityError = 'resolver-failed' | 'invalid-identity';

const reservedHeaders = new Set([
  'accept', 'authorization', 'connection', 'cookie', 'forwarded', 'host', 'keep-alive',
  'origin', 'referer', 'set-cookie', 'te', 'trailer', 'transfer-encoding', 'upgrade', 'user-agent',
  'x-forwarded-for', 'x-forwarded-host', 'x-forwarded-port', 'x-forwarded-proto',
  'x-real-ip', 'x-vercel-forwarded-for', 'cf-connecting-ip', 'true-client-ip'
]);

/**
 * Read an opaque user ID from a header the gateway overwrites on every request.
 * The backend must be reachable only through that gateway. This helper does not
 * authenticate the header or verify tokens; the host owns authentication and access.
 * Missing identity is returned as undefined so the search handler refuses it.
 * Use the separate IP reader for forwarded addresses: user IDs are never split.
 */
export function clientKeyFromTrustedHeader(name: string): SearchClientKey {
  if (typeof name !== 'string' || !/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(name) ||
      reservedHeaders.has(name.toLowerCase()) || /^(?:content|proxy|sec)-/i.test(name)) {
    throw new Error('The search caller header must name a dedicated trusted user-identity header.');
  }
  return request => request.headers.get(name)?.trim() || undefined;
}
