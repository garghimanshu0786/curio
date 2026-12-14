// Curio API: a small, dependency-free Node.js server that Amplify Gen 3 runs
// behind /api (see amplify.jsonc). The static app in public/ calls
// /api/p?u=<source URL>; this server fetches the source once, caches it for
// everyone for a few minutes, and hands back the JSON. Only the free, public
// sources Curio uses are allowed, so this is not an open proxy.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const ALLOWED_HOSTS = new Set([
  'api.spaceflightnewsapi.net',
  'api.nasa.gov',
  'en.wikipedia.org',
  'api.wikimedia.org',
  'hn.algolia.com',
  'api.openalex.org',
]);
const TTL_MS = 10 * 60 * 1000;      // share each upstream answer for 10 minutes
const STALE_MS = 6 * 60 * 60 * 1000; // serve an older copy if the source is down
const MAX_ENTRIES = 300;
const MAX_BYTES = 4 * 1024 * 1024;
const TIMEOUT_MS = 9000;
const UA = 'Curio/1.0 (open-source learning feed; AWS Amplify hackathon entry)';

const cache = new Map(); // url -> { at, body }
const inflight = new Map(); // url -> Promise
const stats = { started: new Date().toISOString(), hits: 0, misses: 0, stale: 0, errors: 0 };

export function checkUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== 'https:' || !ALLOWED_HOSTS.has(u.hostname) || u.username || u.password || u.port) return null;
  // Use the deployment's own NASA key when one is set (an Amplify secret), else NASA's public demo key.
  if (u.hostname === 'api.nasa.gov' && process.env.NASA_API_KEY) u.searchParams.set('api_key', process.env.NASA_API_KEY);
  return u;
}

async function fetchUpstream(u) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(u, { signal: ac.signal, headers: { 'user-agent': UA, accept: 'application/json' }, redirect: 'follow' });
    if (!r.ok) throw Object.assign(new Error('upstream ' + r.status), { status: r.status });
    const text = await r.text();
    if (text.length > MAX_BYTES) throw new Error('upstream too large');
    JSON.parse(text); // only pass on real JSON
    return text;
  } finally { clearTimeout(timer); }
}

export async function getCached(u, now = Date.now()) {
  const key = u.toString();
  const hit = cache.get(key);
  if (hit && now - hit.at < TTL_MS) { stats.hits++; return { body: hit.body, state: 'HIT' }; }
  if (!inflight.has(key)) {
    inflight.set(key, fetchUpstream(u).then(body => {
      cache.set(key, { at: Date.now(), body });
      if (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value);
      return body;
    }).finally(() => inflight.delete(key)));
  }
  try {
    const body = await inflight.get(key);
    stats.misses++;
    return { body, state: 'MISS' };
  } catch (e) {
    if (hit && now - hit.at < STALE_MS) { stats.stale++; return { body: hit.body, state: 'STALE' }; }
    stats.errors++;
    throw e;
  }
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'x-content-type-options': 'nosniff', ...headers });
  res.end(body);
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
async function serveStatic(req, res, path) {
  // Only used locally (npm run dev). On Amplify the CDN serves public/ itself.
  const root = join(process.cwd(), 'public');
  const file = normalize(join(root, path === '/' ? 'index.html' : decodeURIComponent(path)));
  if (!file.startsWith(root)) return send(res, 403, '{"error":"forbidden"}');
  try {
    const data = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
    res.end(data);
  } catch { send(res, 404, '{"error":"not found"}'); }
}

export async function handle(req, res) {
  const url = new URL(req.url, 'http://local');
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, '{"error":"method not allowed"}', { allow: 'GET, HEAD' });
  if (url.pathname === '/api/health') {
    return send(res, 200, JSON.stringify({ ok: true, cached: cache.size, ...stats }), { 'cache-control': 'no-store' });
  }
  if (url.pathname === '/api/p') {
    const u = checkUrl(url.searchParams.get('u') || '');
    if (!u) return send(res, 400, '{"error":"source not allowed"}');
    try {
      const { body, state } = await getCached(u);
      return send(res, 200, body, { 'cache-control': 'public, max-age=300', 'x-curio-cache': state });
    } catch (e) {
      return send(res, 502, JSON.stringify({ error: 'source unavailable', status: e.status || null }), { 'cache-control': 'no-store' });
    }
  }
  if (process.env.CURIO_SERVE_STATIC === '1' && !url.pathname.startsWith('/api/')) return serveStatic(req, res, url.pathname);
  return send(res, 404, '{"error":"not found"}');
}

if (process.env.CURIO_NO_LISTEN !== '1') {
  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST || '0.0.0.0';
  http.createServer((req, res) => handle(req, res).catch(() => send(res, 500, '{"error":"server error"}'))).listen(port, host, () => {
    console.log(`Curio API listening on http://${host}:${port}`);
  });
}
