// Curio API: a small, dependency-free Node.js server that Amplify Gen 3 runs
// behind /api (see amplify.jsonc). The static app in public/ calls
// /api/reads, /api/hn and /api/dyk (curated lists, see below) and
// /api/p?u=<source URL>; this server fetches the source once, caches it for
// everyone for a few minutes, and hands back the JSON. Only the free, public
// sources Curio uses are allowed, so this is not an open proxy.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const ALLOWED_HOSTS = new Set([
  'api.nasa.gov',
  'en.wikipedia.org',
  'api.wikimedia.org',
  'hn.algolia.com',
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


// ---------- Curated sources, gathered server-side ----------
// Curio's feed favours deep, well-made pieces over headlines. These helpers turn
// a few free public sources into one small JSON list each:
//   /api/reads  long reads from magazines' own public RSS feeds (title, the
//               magazine's own standfirst, its image, a short opening, a link back)
//   /api/hn     the week's highest-voted Hacker News stories, news sites left out,
//               each with the page's own title, summary and image
//   /api/dyk    Wikipedia's "Did you know" hooks with each article's summary
// Only the hosts named here (and pages those sources link to) are ever fetched.
export const READS = [
  { k: 'quanta', name: 'Quanta Magazine', topic: 'Science', url: 'https://api.quantamagazine.org/feed/', site: 'quantamagazine.org' },
  { k: 'aeon', name: 'Aeon', topic: 'Ideas', url: 'https://aeon.co/feed.rss', site: 'aeon.co' },
  { k: 'atlas', name: 'Atlas Obscura', topic: 'Wonders', url: 'https://www.atlasobscura.com/feeds/latest', site: 'atlasobscura.com' },
  { k: 'nautilus', name: 'Nautilus', topic: 'Science', url: 'https://nautil.us/feed/', site: 'nautil.us' },
  { k: 'psyche', name: 'Psyche', topic: 'Mind', url: 'https://psyche.co/feed.rss', site: 'psyche.co' },
  { k: 'knowable', name: 'Knowable Magazine', topic: 'Science', url: 'https://knowablemagazine.org/rss', site: 'knowablemagazine.org' },
  { k: 'pdr', name: 'The Public Domain Review', topic: 'History', url: 'https://publicdomainreview.org/rss.xml', site: 'publicdomainreview.org' },
  { k: 'noema', name: 'Noema', topic: 'Ideas', url: 'https://www.noemamag.com/feed/', site: 'noemamag.com' },
];
// Headline news sites: left out of the Hacker News picks so the feed stays on essays and deep dives.
// Company launch posts are adverts, not reading, so they are left out too.
const LAUNCHY = /(^|\.)(openai\.com|blog\.google|google\.com|deepmind\.google|anthropic\.com|apple\.com|microsoft\.com|meta\.com|about\.fb\.com|nvidia\.com|aws\.amazon\.com|mistral\.ai|x\.ai|claude\.com)$/i;
const NEWSY = /(^|\.)(nytimes|wsj|bloomberg|reuters|ft|cnbc|cnn|bbc|apnews|washingtonpost|theguardian|theverge|techcrunch|businessinsider|axios|politico|nbcnews|cbsnews|foxnews|forbes|fortune|theinformation|semafor|x|twitter|youtube|github|reddit|linkedin|substack)\.(com|co\.uk|org)$/i;

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', mdash: '—', ndash: '–', hellip: '…', eacute: 'é', copy: '©' };
export const ents = s => String(s || '').replace(/&#(\d+);/g, (m, n) => { try { return String.fromCodePoint(+n); } catch { return ''; } })
  .replace(/&#x([0-9a-f]+);/gi, (m, n) => { try { return String.fromCodePoint(parseInt(n, 16)); } catch { return ''; } })
  .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m);
const uncdata = s => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
export const text = s => ents(ents(uncdata(s)).replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const tag = (x, n) => { const m = x.match(new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`, 'i')); return m ? m[1] : ''; };
const httpsOnly = u => { try { const v = new URL(ents(String(u || '').trim())); return v.protocol === 'https:' ? v.toString() : ''; } catch { return ''; } };
export const clipText = (s, n) => { s = String(s || '').trim(); if (s.length <= n) return s; const c = s.slice(0, n); const i = c.lastIndexOf(' '); return (i > n * 0.6 ? c.slice(0, i) : c).replace(/[,;:.\-\s]+$/, '') + '…'; };
const sentences = (s, max) => { const parts = String(s || '').match(/[\s\S]*?[.!?]+["\u201d\u2019)]*(?:\s+|$)|[\s\S]+$/g) || []; let out = ''; for (const p of parts) { if ((out + p).length > max) break; out += p; } return (out || clipText(s, max)).trim(); };
const cleanDek = s => text(s).replace(/\s*The post .{0,300}? (?:first appeared|appeared first) on .{0,80}?\.?\s*$/i, '').replace(/\s+-\s+(?:by|Directed by|Video by|Film by|Words by)\s.{1,140}?\s(?:Read|Watch|Listen) on \w+\s*$/i, '').replace(/\s+(?:Read|Watch|Listen) on (?:Aeon|Psyche)\s*$/i, '').replace(/\s*(Continue reading|Read more|Read the full).{0,80}$/i, '').trim();

// One RSS 2.0 or Atom feed -> [{title, url, dek, img, date, opening, minutes, author}]
export function parseFeed(xml, max = 10) {
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  return blocks.slice(0, max).map(b => {
    const title = text(tag(b, 'title'));
    let url = text(tag(b, 'link'));
    if (!/^https:/.test(url)) { const m = b.match(/<link[^>]*href="([^"]+)"[^>]*>/i); url = m ? m[1] : url; }
    url = httpsOnly(url);
    const full = uncdata(tag(b, 'content:encoded') || tag(b, 'content'));
    const desc = tag(b, 'description') || tag(b, 'summary');
    let dek = cleanDek(desc);
    const fullText = text(full);
    if (!dek || dek.length < 40 || dek === fullText) dek = '';
    const imgM = b.match(/<media:content[^>]*url="([^"]+)"[^>]*(?:medium="image"|type="image)/i) || b.match(/<media:content[^>]*url="([^"]+\.(?:jpe?g|png|webp)[^"]*)"/i) || b.match(/<media:thumbnail[^>]*url="([^"]+)"/i) || b.match(/<enclosure[^>]*url="([^"]+)"[^>]*type="image/i) || b.match(/<enclosure[^>]*type="image[^"]*"[^>]*url="([^"]+)"/i) || ents(full + ' ' + uncdata(desc)).match(/<img[^>]+src="(https:[^"]+)"/i);
    const img = imgM ? httpsOnly(imgM[1]) : '';
    // A short opening (about 90 words) from the article's first paragraphs, when the feed carries them.
    let opening = [];
    if (fullText.length > 400) {
      let words = 0;
      for (const p of (ents(full).match(/<p[\s>][\s\S]*?<\/p>/gi) || [])) { const t = text(p); if (t.length < 40 || /^(by |photo|image|credit)/i.test(t) || /(?:first appeared|appeared first) on/i.test(t)) continue; opening.push(t); words += t.split(' ').length; if (words > 90) break; }
      if (opening.join(' ').length > 650) opening = [clipText(opening.join(' '), 650)];
    }
    if (!dek && fullText) dek = sentences(fullText, 260);
    const nWords = fullText ? fullText.split(' ').length : 0;
    const date = text(tag(b, 'pubDate') || tag(b, 'published') || tag(b, 'updated') || tag(b, 'dc:date'));
    const author = text(tag(b, 'dc:creator') || tag(tag(b, 'author'), 'name') || '');
    return { title, url, dek: sentences(dek, 300), img, date: isNaN(Date.parse(date)) ? '' : new Date(date).toISOString(), opening, minutes: nWords > 600 ? Math.round(nWords / 230) : 0, author: clipText(author, 60) };
  }).filter(x => x.title && x.url);
}

// <meta> tags of a page -> { title, description, image, site }
export function pageMeta(html) {
  const head = html.slice(0, 200000), m = {};
  for (const t of head.match(/<meta\s[^>]*>/gi) || []) {
    const k = (t.match(/(?:property|name)\s*=\s*["']([^"']+)["']/i) || [])[1];
    const v = (t.match(/content\s*=\s*"([^"]*)"/i) || t.match(/content\s*=\s*'([^']*)'/i) || [])[1];
    if (k && v != null && !(k.toLowerCase() in m)) m[k.toLowerCase()] = text(v);
  }
  return { title: m['og:title'] || m['twitter:title'] || text(tag(head, 'title')), description: m['og:description'] || m['twitter:description'] || m['description'] || '', image: httpsOnly(m['og:image'] || m['og:image:url'] || m['twitter:image'] || ''), site: m['og:site_name'] || '' };
}

// Wikipedia "Did you know" HTML -> [{hook, title}]
export function parseDyk(html, max = 40) {
  const out = [], seen = new Set();
  for (const li of html.match(/<li[\s>][\s\S]*?<\/li>/gi) || []) {
    let hook = text(li);
    if (!/^(\.\.\.|…)\s*that\b/i.test(hook)) continue;
    const b = li.match(/<b>\s*(?:<i>)?\s*<a[^>]*href="\/wiki\/([^"#?]+)"/i);
    if (!b) continue;
    let title; try { title = decodeURIComponent(b[1]).replace(/_/g, ' '); } catch { continue; }
    if (/^(File|Category|Template|Wikipedia|Help|Portal):/i.test(title) || seen.has(title)) continue;
    seen.add(title);
    hook = hook.replace(/^(\.\.\.|…)\s*/, '').replace(/\s*\((pictured|illustrated|shown)[^)]*\)/gi, '').replace(/\s+([,?])/g, '$1').trim();
    if (!/\?$/.test(hook)) hook += '?';
    out.push({ hook: 'Did you know ' + hook, title });
    if (out.length >= max) break;
  }
  return out;
}

const PRIVATE = /^(localhost|.*\.local|.*\.internal|.*\.localhost|\[.*\]|\d+\.\d+\.\d+\.\d+)$/i;
async function fetchText(raw, { max = 2 * 1024 * 1024, ms = TIMEOUT_MS, accept = '*/*' } = {}) {
  const u = new URL(raw);
  if (u.protocol !== 'https:' || PRIVATE.test(u.hostname) || u.username || u.port) throw new Error('blocked url');
  const ac = new AbortController(), timer = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(u, { signal: ac.signal, headers: { 'user-agent': UA, accept }, redirect: 'follow' });
    if (!r.ok) throw Object.assign(new Error('upstream ' + r.status), { status: r.status });
    if (r.url && PRIVATE.test(new URL(r.url).hostname)) throw new Error('blocked redirect');
    const reader = r.body.getReader(), chunks = []; let n = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); n += value.length; if (n >= max) { ac.abort(); break; } }
    return new TextDecoder().decode(Buffer.concat(chunks.map(c => Buffer.from(c))));
  } finally { clearTimeout(timer); }
}
const pool = async (list, n, fn) => { const out = new Array(list.length); let i = 0; await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (i < list.length) { const k = i++; try { out[k] = await fn(list[k], k); } catch { out[k] = null; } } })); return out; };
const metaOf = async url => pageMeta(await fetchText(url, { max: 400 * 1024, ms: 4000, accept: 'text/html' }));

const memoStore = new Map(), memoFlight = new Map();
export async function memo(key, ttl, fn, now = Date.now()) {
  const hit = memoStore.get(key);
  if (hit && now - hit.at < ttl) { stats.hits++; return hit.body; }
  const start = () => { if (!memoFlight.has(key)) memoFlight.set(key, Promise.resolve().then(fn).then(body => { memoStore.set(key, { at: Date.now(), body }); return body; }).finally(() => memoFlight.delete(key))); return memoFlight.get(key); };
  // A copy under a day old is served at once while a fresh one is fetched, so nobody waits on a slow source.
  if (hit && now - hit.at < 24 * 3600e3) { start().catch(() => { stats.errors++; }); stats.stale++; return hit.body; }
  start();
  try { const body = await memoFlight.get(key); stats.misses++; return body; }
  catch (e) { if (hit && now - hit.at < 24 * 3600e3) { stats.stale++; return hit.body; } stats.errors++; throw e; }
}

// Housekeeping posts (fundraisers, year-end lists of a site's own work) are not reading.
const SKIP = /fundrais|top artwork|top \d+ reads|most viral|newsletter|subscribe|gift guide|\bsale\b/i;
async function readsOf(f) {
  return memo('reads:' + f.k, 60 * 60e3, async () => {
    const items = parseFeed(await fetchText(f.url, { accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' }), 8);
    if (!items.length) throw new Error('empty feed');
    // Fill a missing image or standfirst from the article page itself (same site only).
    for (const x of items) { if (x.img && /lede-admin\.nautil\.us/.test(x.img)) x.img = x.img.replace(/\?w=\d+$/, '?w=1200'); if (x.img && /rs:fill:\d{2,3}:\d{2,3}[:/]/.test(x.img)) x.thumb = true; }
    await pool(items.filter(x => (!x.img || x.thumb || !x.dek) && new URL(x.url).hostname.endsWith(f.site)).slice(0, 8), 4, async x => { const m = await metaOf(x.url); if ((!x.img || x.thumb) && m.image) x.img = m.image; delete x.thumb; if (!x.dek) x.dek = sentences(m.description, 300); });
    return items.filter(x => x.dek && !SKIP.test(x.title) && !/\/blog\//.test(x.url)).map(x => ({ ...x, pub: f.name, k: f.k, topic: f.topic, video: /\/videos?\//.test(x.url) }));
  });
}
export const reads = () => memo('reads', 10 * 60e3, async () => {
  const res = await Promise.allSettled(READS.map(readsOf));
  const items = res.flatMap(r => r.status === 'fulfilled' ? r.value : []);
  if (!items.length) throw new Error('no reads');
  return JSON.stringify({ at: new Date().toISOString(), sources: READS.map((f, i) => ({ k: f.k, name: f.name, ok: res[i].status === 'fulfilled' })), items });
});

export const hnBest = () => memo('hn', 30 * 60e3, async () => {
  const since = Math.floor(Date.now() / 1000) - 6 * 86400;
  const j = JSON.parse(await fetchText(`https://hn.algolia.com/api/v1/search?tags=story&numericFilters=points%3E200,created_at_i%3E${since}&hitsPerPage=60`, { accept: 'application/json' }));
  const picks = (j.hits || []).filter(h => h && h.title && h.url && !/^(Ask|Tell|Launch) HN|^Poll:/i.test(h.title)).filter(h => { try { const u = new URL(h.url); const hn0 = u.hostname.replace(/^www\./, ''); return u.protocol === 'https:' && !NEWSY.test(hn0) && !LAUNCHY.test(hn0) && !/\.pdf$/i.test(u.pathname); } catch { return false; } })
    .sort((a, b) => (b.points || 0) - (a.points || 0)).slice(0, 26);
  const metas = await pool(picks, 10, h => metaOf(h.url));
  const items = picks.map((h, i) => { const m = metas[i] || {}; const dek = sentences(m.description, 280); return dek.length < 50 ? null : { id: 'hn' + h.objectID, title: text(h.title), dek, img: m.image || '', url: h.url, site: m.site || new URL(h.url).hostname.replace(/^www\./, ''), points: h.points || 0, comments: h.num_comments || 0, disc: `https://news.ycombinator.com/item?id=${h.objectID}`, date: h.created_at || '' }; }).filter(Boolean).slice(0, 18);
  if (!items.length) throw new Error('no hn picks');
  return JSON.stringify({ at: new Date().toISOString(), items });
});

const wimgOf = p => { const o = p.originalimage, t = p.thumbnail; if (o && o.source && o.width <= 1800 && !/\.(svg|tif)/i.test(o.source)) return o.source; return t && t.source ? t.source.replace(/\/\d+px-/, '/960px-') : ''; };
export const dyk = () => memo('dyk', 3 * 3600e3, async () => {
  // Today's set from the Main Page template, plus the sets of the last few days from its history.
  const W = 'https://en.wikipedia.org/w/api.php?format=json&formatversion=2&';
  const revs = JSON.parse(await fetchText(W + 'action=query&prop=revisions&titles=Template:Did_you_know&rvlimit=60&rvprop=ids%7Ctimestamp', { accept: 'application/json' })).query.pages[0].revisions || [];
  const pick = []; for (const r of revs) { const t = Date.parse(r.timestamp); if (!pick.length || Date.parse(pick[pick.length - 1].timestamp) - t > 10 * 3600e3) pick.push(r); if (pick.length >= 6) break; }
  const pages = await Promise.allSettled(pick.map(r => fetchText(W + 'action=parse&prop=text&oldid=' + r.revid, { accept: 'application/json' }).then(t => JSON.parse(t).parse.text)));
  const html = pages.map(r => r.status === 'fulfilled' ? r.value : '').join('\n');
  const hooks = parseDyk(html, 36);
  if (!hooks.length) throw new Error('no hooks');
  const sums = await pool(hooks, 12, h => fetchText(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(h.title.replace(/ /g, '_'))}`, { accept: 'application/json', ms: 4000 }).then(JSON.parse));
  const items = hooks.map((h, i) => { const p = sums[i]; if (!p || !p.extract || p.type === 'disambiguation') return null; return { id: 'dyk' + Buffer.from(h.title).toString('base64url').slice(0, 24), hook: h.hook, title: text(p.titles && p.titles.normalized || p.title || h.title), desc: text(p.description || ''), extract: text(p.extract), img: httpsOnly(wimgOf(p)), url: httpsOnly(p.content_urls && p.content_urls.mobile && p.content_urls.mobile.page) || `https://en.wikipedia.org/wiki/${encodeURIComponent(h.title.replace(/ /g, '_'))}` }; }).filter(Boolean);
  return JSON.stringify({ at: new Date().toISOString(), items });
});
const ROUTES = { '/api/reads': reads, '/api/hn': hnBest, '/api/dyk': dyk };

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
  if (ROUTES[url.pathname]) {
    try {
      return send(res, 200, await ROUTES[url.pathname](), { 'cache-control': 'public, max-age=600' });
    } catch (e) {
      return send(res, 502, JSON.stringify({ error: 'source unavailable' }), { 'cache-control': 'no-store' });
    }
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
