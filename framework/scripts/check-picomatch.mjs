import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { directorySeal, json } from './release-state.mjs';

// The local package name and prerelease suffix hide upstream advisories from npm audit.
export async function checkPicomatch(framework, docs, request = fetch) {
  const fork = root => path.join(root, 'vendor/picomatch-v4');
  const { version } = json(path.join(fork(framework), 'package.json'));
  const base = /^(\d+\.\d+\.\d+)-shoalrun\.\d+$/.exec(version)?.[1];
  if (!base) throw new Error('Cannot determine upstream Picomatch version');
  if (directorySeal(fork(framework)).digest !== directorySeal(fork(docs)).digest) {
    throw new Error('Framework and docs Picomatch copies differ');
  }
  const query = { package: { ecosystem: 'npm', name: 'picomatch' }, version: base };
  const response = await request('https://api.osv.dev/v1/querybatch', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ queries: [query] }), signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`Picomatch advisory lookup failed (HTTP ${response.status})`);
  const { results } = await response.json();
  if (!Array.isArray(results) || results.length !== 1 || !results[0] || typeof results[0] !== 'object'
      || Array.isArray(results[0]) || results[0].next_page_token) {
    throw new Error('Incomplete Picomatch advisory response');
  }
  const { vulns = [] } = results[0];
  if (!Array.isArray(vulns)) throw new Error('Invalid Picomatch advisory list');
  if (vulns.length) throw new Error(`Review picomatch@${base} advisories: ${vulns.map(v => v.id).join(', ')}`);
  return query;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const framework = fileURLToPath(new URL('../', import.meta.url));
  const docs = path.resolve(process.argv[2] ?? path.join(framework, '../../docs'));
  console.log(await checkPicomatch(framework, docs));
}
