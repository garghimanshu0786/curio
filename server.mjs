// Curio API: a small, dependency-free Node.js server that Amplify Gen 3 runs
// behind /api (see amplify.jsonc). The static app in public/ calls
// /api/reads, /api/hn and /api/dyk (curated lists, see below), /api/essay
// (whole public-domain essays from Wikisource), /api/article (a whole article
// when the publisher's own feed carries it), /api/frame (whether a site lets
// Curio show its pages in an in-app frame) and
// /api/p?u=<source URL>; this server fetches the source once, caches it for
// everyone for a few minutes, and hands back the JSON. Only the free, public
// sources Curio uses are allowed, so this is not an open proxy.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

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
const UA = 'Curio/1.1 (https://curio.amplify.app; open-source learning feed)'; // Wikimedia asks API clients to name a contact URL, and throttles those that don't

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
  { k: 'smithsonian', name: 'Smithsonian Magazine', topic: 'History', url: 'https://www.smithsonianmag.com/rss/latest_articles/', site: 'smithsonianmag.com' },
  { k: 'jstor', name: 'JSTOR Daily', topic: 'History', url: 'https://daily.jstor.org/feed/', site: 'daily.jstor.org' },
  { k: 'undark', name: 'Undark', topic: 'Science', url: 'https://undark.org/feed/', site: 'undark.org' },
  { k: 'sciencenews', name: 'Science News', topic: 'Science', url: 'https://www.sciencenews.org/feed', site: 'sciencenews.org' },
  { k: 'eo', name: 'NASA Earth Observatory', topic: 'Space', url: 'https://earthobservatory.nasa.gov/feeds/image-of-the-day.rss', site: 'nasa.gov' },
  { k: 'colossal', name: 'Colossal', topic: 'Art', url: 'https://www.thisiscolossal.com/feed/', site: 'thisiscolossal.com' },
  { k: 'marginalian', name: 'The Marginalian', topic: 'Ideas', url: 'https://www.themarginalian.org/feed/', site: 'themarginalian.org' },
  { k: 'owid', name: 'Our World in Data', topic: 'Data', url: 'https://ourworldindata.org/atom.xml', site: 'ourworldindata.org' },
  // Added 16 Dec 2026: essays and deep dives that stay worth reading, each checked for a working public feed.
  { k: 'longreads', name: 'Longreads', topic: 'Ideas', url: 'https://longreads.com/feed/', site: 'longreads.com' },
  { k: 'exphist', name: 'Experimental History', topic: 'Mind', url: 'https://www.experimental-history.com/feed', site: 'experimental-history.com' },
  { k: 'conphys', name: 'Construction Physics', topic: 'Tech', url: 'https://www.construction-physics.com/feed', site: 'construction-physics.com' },
  { k: 'asterisk', name: 'Asterisk', topic: 'Ideas', url: 'https://asteriskmag.com/feed', site: 'asteriskmag.com' },
  { k: 'openculture', name: 'Open Culture', topic: 'Culture', url: 'https://www.openculture.com/feed', site: 'openculture.com' },
  // Added 16 Dec 2026 on request: tech, AI and ideas writers with public feeds. Personal blogs post rarely, so their
  // stories stay up to two years (age); Distill has been on hiatus since 2021, so its archive stays with no age limit.
  { k: 'tedium', name: 'Tedium', topic: 'Tech', url: 'https://feed.tedium.co/', site: 'tedium.co' },
  { k: 'ghblog', name: 'The GitHub Blog', topic: 'Tech', url: 'https://github.blog/feed/', site: 'github.blog' },
  { k: 'spectrum', name: 'IEEE Spectrum', topic: 'Tech', url: 'https://spectrum.ieee.org/feeds/feed.rss', site: 'spectrum.ieee.org' },
  { k: 'calpaterson', name: 'Cal Paterson', topic: 'Computer Science', url: 'https://calpaterson.com/calpaterson.rss', site: 'calpaterson.com', age: 730 },
  { k: 'cleberg', name: 'Christian Cleberg', topic: 'Tech', url: 'https://cleberg.net/feed.xml', site: 'cleberg.net', blog: true },
  { k: 'karpathy', name: 'Andrej Karpathy', topic: 'AI', url: 'https://karpathy.bearblog.dev/feed/', site: 'karpathy.bearblog.dev', age: 730 },
  { k: 'stephenson', name: 'Neal Stephenson', topic: 'Ideas', url: 'https://nealstephenson.substack.com/feed', site: 'nealstephenson.substack.com' },
  { k: 'distill', name: 'Distill', topic: 'AI', url: 'https://distill.pub/rss.xml', site: 'distill.pub', age: Infinity },
  { k: 'simonw', name: 'Simon Willison', topic: 'AI', url: 'https://simonwillison.net/atom/entries/', site: 'simonwillison.net' },
  { k: 'lilianweng', name: "Lilian Weng (Lil'Log)", topic: 'AI', url: 'https://lilianweng.github.io/index.xml', site: 'lilianweng.github.io', age: 730 },
  { k: 'danluu', name: 'Dan Luu', topic: 'Computer Science', url: 'https://danluu.com/atom.xml', site: 'danluu.com', age: 730 },
  { k: 'acx', name: 'Astral Codex Ten', topic: 'Ideas', url: 'https://www.astralcodexten.com/feed', site: 'astralcodexten.com' },
];
// Headline news sites: left out of the Hacker News picks so the feed stays on essays and deep dives.
// Company launch posts are adverts, not reading, so they are left out too.
const LAUNCHY = /(^|\.)(\w+\.google|openai\.com|blog\.google|google\.com|deepmind\.google|anthropic\.com|apple\.com|microsoft\.com|meta\.com|about\.fb\.com|nvidia\.com|aws\.amazon\.com|mistral\.ai|x\.ai|claude\.com)$/i;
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
// A standfirst the feed cut off mid-sentence ("... But …") ends on its last whole sentence instead.
export const wholeDek = s => { s = String(s || '').trim(); if (!/(…|\.\.\.|\[…\]|\[\.\.\.\])$/.test(s)) return s; const m = s.match(/^[\s\S]*[.!?]["\u201d\u2019)]*(?=\s)/); return m && m[0].length >= 60 ? m[0].trim() : s.replace(/\s*(\[…\]|\[\.\.\.\])$/, '…'); };
const cleanDek = s => text(s).replace(/\s*The post .{0,300}? (?:first appeared|appeared first) on .{0,80}?\.?\s*$/i, '').replace(/\s+-\s+(?:by|Directed by|Video by|Film by|Words by)\s.{1,140}?\s(?:Read|Watch|Listen) on \w+\s*$/i, '').replace(/\s+(?:Read|Watch|Listen) on (?:Aeon|Psyche)\s*$/i, '').replace(/\s*(Continue reading|Read more|Read the full).{0,80}$/i, '').trim();

// One RSS 2.0 or Atom feed -> [{title, url, dek, img, date, opening, minutes, author}]
// ---------- In-app reading ----------
// A feed's own article HTML -> plain blocks Curio can draw safely: {h}, {p}, {li}, {cap} text and {img} https pictures.
// Nothing else survives: no scripts, styles, embeds, forms, links or attributes.
const FULL_MIN = 350;
const JUNK_P = /(?:first appeared|appeared first) on|^(?:read more|continue reading|share this|subscribe|sign up|advertisement|related)\b/i;
const PIXEL = /pixel|feedburner|gravatar|emoji|\/1x1|tracking|stats\.wp|\/wp-includes\/|doubleclick|feeds\.feedblitz|\.gif(\?|$)/i;
export function articleBlocks(html) {
  let h = uncdata(String(html || ''));
  if (!/<(p|h\d|li|img)\b/i.test(h)) h = ents(h);
  h = h.replace(/<(script|style|noscript|iframe|svg|form|button|select|textarea|object|video|audio)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
  const out = [], seen = new Set();
  const img = t => { const src = httpsOnly((t.match(/\b(?:data-src|src)=["']([^"']+)["']/i) || [])[1]); if (!src || PIXEL.test(src) || seen.has(src) || /\b(width|height)=["']?1["'\s>]/i.test(t) || seen.size >= 30) return; seen.add(src); out.push({ img: src, alt: clipText(text((t.match(/\balt=["']([^"']*)["']/i) || [])[1] || ''), 160) }); };
  const re = /<(h[1-6])\b[^>]*>([\s\S]*?)<\/\1>|<p\b[^>]*>([\s\S]*?)<\/p>|<li\b[^>]*>([\s\S]*?)<\/li>|<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>|<img\s[^>]*>/gi;
  let m;
  while ((m = re.exec(h)) && out.length < 400) {
    if (m[0][1].toLowerCase() === 'i' && /^<img/i.test(m[0])) { img(m[0]); continue; }
    const inner = m[2] ?? m[3] ?? m[4] ?? m[5] ?? '';
    for (const t of inner.match(/<img\s[^>]*>/gi) || []) img(t);
    const t = text(inner);
    if (!t || t.length < 2) continue;
    if (m[1]) out.push({ h: clipText(t, 200) });
    else if (m[4] != null) out.push({ li: t });
    else if (m[5] != null) out.push({ cap: clipText(t, 300) });
    else if (!JUNK_P.test(t)) out.push({ p: t });
  }
  // A trailing "The post … appeared first on …" or a lone link line is the feed's footer, not the article.
  while (out.length && out[out.length - 1].p && /^(the post|source:|via |you are only seeing the long-form|view website\b)/i.test(out[out.length - 1].p)) out.pop();
  return out;
}
// Can Curio show a page inside its own frame? Only when the site's headers allow it:
// CSP frame-ancestors wins when present (browsers ignore X-Frame-Options then); otherwise any X-Frame-Options says no.
export function frameable(get) {
  const csp = String(get('content-security-policy') || ''), m = csp.match(/frame-ancestors\s+([^;]*)/i);
  if (m) { const v = m[1].trim().toLowerCase().split(/\s+/); return v.some(s => s === '*' || s === 'https:' || /(^|\.|\/\/)amplify\.app\/?$/.test(s) || /^(https:\/\/)?\*\.amplify\.app\/?$/.test(s)); }
  return !String(get('x-frame-options') || '').trim();
}
export function parseFeed(xml, max = 10, { withBody = false } = {}) {
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  return blocks.slice(0, max).map(b => {
    const title = text(tag(b, 'title'));
    let url = text(tag(b, 'link'));
    if (!/^https:/.test(url)) { const m = b.match(/<link[^>]*href="([^"]+)"[^>]*>/i); url = m ? m[1] : url; }
    url = httpsOnly(url);
    const desc = tag(b, 'description') || tag(b, 'summary');
    // Some feeds (IEEE Spectrum, Dan Luu, Simon Willison) put the whole article in the description or summary instead.
    const descFull = () => { const h = uncdata(desc), t = text(h); return t.split(' ').length >= FULL_MIN && !/(read more|continue reading|keep reading|…|\.\.\.|\[…\]|\[\.\.\.\])\W*$/i.test(t.slice(-80)) ? h : ''; };
    const full = uncdata(tag(b, 'content:encoded') || tag(b, 'content')) || descFull();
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
    const cats = (b.match(/<category[^>]*>([\s\S]*?)<\/category>|<category[^>]*term="([^"]+)"/gi) || []).map(c => text(c.replace(/^<category[^>]*term="([^"]+)".*$/i, '$1'))).join(' | ');
    const source = text(tag(b, 'source'));
    const srcUrl = httpsOnly((b.match(/<source[^>]*url="([^"]+)"/i) || [])[1] || '');
    // ft: the publisher's own feed carries the whole article (350 words or more), so Curio can show it in-app as feed readers do.
    const ft = nWords >= FULL_MIN && articleBlocks(full).length >= 3 ? nWords : 0;
    const out = { title, url, dek: sentences(wholeDek(dek), 300), cats, source, srcUrl, img, date: isNaN(Date.parse(date)) ? '' : new Date(date).toISOString(), opening, minutes: nWords > 600 ? Math.round(nWords / 230) : 0, author: clipText(author, 60), ft };
    if (withBody && ft) out.blocks = articleBlocks(full);
    return out;
  }).filter(x => x.title && x.url);
}

// <meta> tags of a page -> { title, description, image, site }
// A site's own square icon (apple-touch-icon, about 180px), used as the publisher badge on Google News cards.
const iconOf = head => {
  let touch = '', big = '';
  for (const t of head.match(/<link\s[^>]*>/gi) || []) {
    const h = ents((t.match(/href=["']([^"']+)["']/i) || [])[1] || ''); if (!h) continue;
    if (/rel=["']?[^"'>]*apple-touch-icon/i.test(t)) { if (!touch || /180|192|512/.test(t)) touch = h; }
    // A plain site icon is used only when it is big enough not to blur: 96px and up, or a vector.
    else if (/rel=["']?(shortcut )?icon/i.test(t) && !big && ((+(t.match(/sizes=["']?(\d+)x/i) || [])[1] >= 96) || /\.svg(\?|$)/i.test(h))) big = h;
  }
  return touch || big;
};
export function pageMeta(html) {
  const head = html.slice(0, 200000), m = {};
  for (const t of head.match(/<meta\s[^>]*>/gi) || []) {
    const k = (t.match(/(?:property|name)\s*=\s*["']([^"']+)["']/i) || [])[1];
    const v = (t.match(/content\s*=\s*"([^"]*)"/i) || t.match(/content\s*=\s*'([^']*)'/i) || [])[1];
    if (k && v != null && !(k.toLowerCase() in m)) m[k.toLowerCase()] = text(v);
  }
  return { title: m['og:title'] || m['twitter:title'] || text(tag(head, 'title')), description: m['og:description'] || m['twitter:description'] || m['description'] || '', image: httpsOnly(m['og:image'] || m['og:image:url'] || m['twitter:image'] || ''), site: m['og:site_name'] || '', icon: iconOf(head) };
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
    hook = hook.replace(/\s+(['’]s\b)/g, '$1').replace(/"\s+([^"]*?)\s+"/g, '"$1"').replace(/^(\.\.\.|…)\s*/, '').replace(/\s*\((pictured|illustrated|shown)[^)]*\)/gi, '').replace(/\s+([,?])/g, '$1').trim();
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
const sleep = ms => new Promise(r => setTimeout(r, ms));
const pool = async (list, n, fn) => { const out = new Array(list.length); let i = 0; await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (i < list.length) { const k = i++; try { out[k] = await fn(list[k], k); } catch { out[k] = null; } } })); return out; };
const metaOf = async url => pageMeta(await fetchText(url, { max: 400 * 1024, ms: 4000, accept: 'text/html' }));

const memoStore = new Map(), memoFlight = new Map();
export async function memo(key, ttl, fn, now = Date.now()) {
  const hit = memoStore.get(key);
  if (hit && now - hit.at < ttl) { stats.hits++; return hit.body; }
  const start = () => { if (!memoFlight.has(key)) memoFlight.set(key, Promise.resolve().then(fn).then(body => { memoStore.delete(key); memoStore.set(key, { at: Date.now(), body }); if (memoStore.size > MAX_ENTRIES) memoStore.delete(memoStore.keys().next().value); return body; }).finally(() => memoFlight.delete(key))); return memoFlight.get(key); };
  // A copy under a day old is served at once while a fresh one is fetched, so nobody waits on a slow source.
  if (hit && now - hit.at < 24 * 3600e3) { start().catch(() => { stats.errors++; }); stats.stale++; return hit.body; }
  start();
  try { const body = await memoFlight.get(key); stats.misses++; return body; }
  catch (e) { if (hit && now - hit.at < 24 * 3600e3) { stats.stale++; return hit.body; } stats.errors++; throw e; }
}

// Housekeeping posts (fundraisers, year-end lists of a site's own work) and paid placements are not reading.
const SKIP = /open thread \d|\bhiatus\b|reading list \d|links? roundup|fundrais|top artwork|top \d+ reads|most viral|newsletter|subscribe|gift guide|\bsale\b|giveaway|\bdeals?\b|sponsored|presented by|in partnership with|webinar/i;
// Small thumbnails look blurry on a full-screen card, so Curio asks the page for its share image instead.
export const smallImg = u => /rs:fill:\d{2,3}:\d{2,3}[:/]|[-_/](\d{2,3})x\d{2,3}[._-]|[-_]thumb\d*\.|\/thumbs?\/|[?&](w|width)=([1-5]\d\d)(&|$)/i.test(u || '');
const MAX_AGE = 75 * 86400e3;
// Quality rules for every feed item: a real hook (not a one-line teaser), a sharp picture, nothing stale or sponsored.
export async function polish(items, { site = '', max = 8, meta = metaOf, now = Date.now(), age = 0, blog = false } = {}) {
  const maxAge = age ? age * 86400e3 : MAX_AGE, adPath = blog ? /\/(sponsored|partners?|deals)\// : /\/(blog|sponsored|partners?|deals)\//;
  items = items.filter(x => !SKIP.test(x.title) && !/sponsor|partner content|advertis/i.test(x.cats || '') && !adPath.test(x.url) && (!x.date || now - Date.parse(x.date) < maxAge));
  const own = x => { try { return !site || new URL(x.url).hostname.endsWith(site); } catch { return false; } };
  const need = items.filter(x => own(x) && (!x.img || smallImg(x.img) || !x.dek || x.dek.length < 90)).slice(0, max);
  await pool(need, 4, async x => {
    const m = await meta(x.url);
    if ((!x.img || smallImg(x.img)) && m.image && !smallImg(m.image)) x.img = m.image;
    const d = sentences(wholeDek(m.description), 300);
    if (d && d.length > (x.dek || '').length + 20 && !/^(the post|by )/i.test(d)) x.dek = d;
  });
  return items.map(x => ({ ...x, img: /rs:fill:\d{2,3}:\d{2,3}[:/]/.test(x.img || '') ? '' : x.img })).filter(x => x.dek && x.dek.length >= 50);
}
async function readsOf(f) {
  return memo('reads:' + f.k, 60 * 60e3, async () => {
    const items = parseFeed(await fetchText(f.url, { accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' }), 10);
    if (!items.length) throw new Error('empty feed');
    for (const x of items) if (x.img && /lede-admin\.nautil\.us/.test(x.img)) x.img = x.img.replace(/\?w=\d+$/, '?w=1200');
    const good = (await polish(items, { site: f.site, age: f.age, blog: f.blog })).slice(0, 8);
    if (!good.length) throw new Error('nothing worth reading');
    return good.map(({ cats, source, srcUrl, ...x }) => ({ ...x, pub: f.name, k: f.k, topic: f.topic, video: /\/videos?\//.test(x.url) }));
  });
}
export const reads = () => memo('reads', 10 * 60e3, async () => {
  const res = await Promise.allSettled(READS.map(readsOf));
  const items = res.flatMap(r => r.status === 'fulfilled' ? r.value : []);
  if (!items.length) throw new Error('no reads');
  return JSON.stringify({ at: new Date().toISOString(), sources: READS.map((f, i) => ({ k: f.k, name: f.name, ok: res[i].status === 'fulfilled' })), items });
});

// Two stories on the same event ("GitHub Sponsors took…", "GitHub Sponsors is still…") count once: the higher-voted one stays.
const STOP = new Set('the a an of to in on for and or is are was were be by with at from as it its this that how why what when your you our we i my new into after over about not no can will has have just'.split(' '));
const words = t => String(t).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(w => w.length > 2 && !STOP.has(w));
export function dedupe(list, titleOf = x => x.title) {
  const seen = [], out = [];
  for (const x of list) {
    const w = words(titleOf(x)), pairs = new Set(w.slice(1).map((v, i) => w[i] + ' ' + v));
    if (seen.some(s => [...pairs].some(p => s.pairs.has(p)) || (w.length && w.filter(v => s.w.has(v)).length / Math.min(w.length, s.w.size) >= 0.6))) continue;
    seen.push({ w: new Set(w), pairs }); out.push(x);
  }
  return out;
}
export const hnBest = () => memo('hn', 30 * 60e3, async () => {
  const since = Math.floor(Date.now() / 1000) - 6 * 86400;
  const j = JSON.parse(await fetchText(`https://hn.algolia.com/api/v1/search?tags=story&numericFilters=points%3E200,created_at_i%3E${since}&hitsPerPage=60`, { accept: 'application/json' }));
  const picks = dedupe((j.hits || []).filter(h => h && h.title && h.url && !/^(Ask|Tell|Show|Launch) HN|^Poll:/i.test(h.title)).filter(h => { try { const u = new URL(h.url); const hn0 = u.hostname.replace(/^www\./, ''); return u.protocol === 'https:' && !NEWSY.test(hn0) && !LAUNCHY.test(hn0) && !/\.pdf$/i.test(u.pathname) && u.pathname.replace(/\/+$/, '') !== '' && !/\/(news|press|pricing|docs?|download|careers|jobs)(\/|$)/i.test(u.pathname); } catch { return false; } })
    .sort((a, b) => (b.points || 0) - (a.points || 0)), h => h.title).slice(0, 26);
  const metas = await pool(picks, 10, h => metaOf(h.url));
  const items = picks.map((h, i) => { const m = metas[i] || {}; const dek = sentences(wholeDek(m.description), 280); return dek.length < 50 ? null : { id: 'hn' + h.objectID, title: text(h.title), dek, img: m.image || '', url: h.url, site: m.site || new URL(h.url).hostname.replace(/^www\./, ''), points: h.points || 0, comments: h.num_comments || 0, disc: `https://news.ycombinator.com/item?id=${h.objectID}`, date: h.created_at || '' }; }).filter(Boolean).slice(0, 18);
  if (!items.length) throw new Error('no hn picks');
  return JSON.stringify({ at: new Date().toISOString(), items });
});

const wimgOf = p => { const o = p.originalimage, t = p.thumbnail; if (o && o.source && o.width <= 1800 && !/\.(svg|tif)/i.test(o.source)) return o.source; return t && t.source ? t.source.replace(/\/\d+px-/, '/960px-') : ''; };
// Intro paragraph, short description and lead picture for up to 60 article titles, 20 to a request. Disambiguation pages are left out.
export async function wikiIntros(titles, get = u => fetchText(u, { accept: 'application/json' })) {
  const W = 'https://en.wikipedia.org/w/api.php?format=json&formatversion=2&action=query&redirects=1&prop=extracts%7Cpageimages%7Cpageprops&exintro=1&explaintext=1&exlimit=20&piprop=original%7Cthumbnail&pithumbsize=960&pilimit=20&ppprop=wikibase-shortdesc%7Cdisambiguation&titles=';
  const out = new Map();
  for (let i = 0; i < titles.length; i += 20) {
    const batch = titles.slice(i, i + 20);
    let q; for (let n = 0; n < 2 && !q; n++) { try { q = JSON.parse(await get(W + encodeURIComponent(batch.join('|')))).query || {}; } catch { if (!n) await sleep(1200); } } if (!q) continue;
    const alias = new Map([...(q.normalized || []), ...(q.redirects || [])].map(n => [n.from, n.to]));
    const byTitle = new Map((q.pages || []).map(p => [p.title, p]));
    for (const t of batch) {
      let k = t; for (let n = 0; n < 3 && alias.has(k); n++) k = alias.get(k);
      const p = byTitle.get(k); const pp = (p && p.pageprops) || {};
      if (!p || p.missing || pp.disambiguation !== undefined || !p.extract) continue;
      out.set(t, { title: p.title, desc: pp['wikibase-shortdesc'] || '', extract: p.extract.split('\n').find(x => x.trim().length > 40) || p.extract, img: wimgOf({ originalimage: p.original, thumbnail: p.thumbnail }) });
    }
  }
  return out;
}
export const dyk = () => memo('dyk', 3 * 3600e3, async () => {
  // Today's set from the Main Page template, plus the sets of the last few days from its history.
  const W = 'https://en.wikipedia.org/w/api.php?format=json&formatversion=2&';
  const revs = JSON.parse(await fetchText(W + 'action=query&prop=revisions&titles=Template:Did_you_know&rvlimit=60&rvprop=ids%7Ctimestamp', { accept: 'application/json' })).query.pages[0].revisions || [];
  const pick = []; for (const r of revs) { const t = Date.parse(r.timestamp); if (!pick.length || Date.parse(pick[pick.length - 1].timestamp) - t > 10 * 3600e3) pick.push(r); if (pick.length >= 8) break; }
  // A few at a time: Wikipedia turns away bursts of parse requests.
  const parsed = async r => { for (let n = 0; n < 2; n++) { try { return JSON.parse(await fetchText(W + 'action=parse&prop=text&oldid=' + r.revid, { accept: 'application/json' })).parse.text; } catch { await sleep(1200); } } return ''; };
  const pages = []; for (const r of pick) { pages.push(await parsed(r)); await sleep(250); }
  const html = pages.filter(Boolean).join('\n');
  const hooks = parseDyk(html, 60);
  if (!hooks.length) throw new Error('no hooks');
  // One batched query per 20 articles: the per-page summary API rate-limits bursts of 40+ requests.
  const sums = await wikiIntros(hooks.map(h => h.title));
  const items = hooks.map(h => { const p = sums.get(h.title); if (!p || !p.extract) return null; return { id: 'dyk' + Buffer.from(h.title).toString('base64url').slice(0, 24), hook: h.hook, title: text(p.title || h.title), desc: text(p.desc || ''), extract: text(p.extract), img: httpsOnly(p.img), url: 'https://en.wikipedia.org/wiki/' + encodeURIComponent((p.title || h.title).replace(/ /g, '_')) }; }).filter(Boolean);
  // Lead with hooks that have a picture, and leave out quick bios of living entertainers, athletes and candidates: they read as trivia, not curiosities.
  const ranked = items.filter(x => !ONLINE.test(x.desc) && !(BIO.test(x.desc) && /\b(born \d{4}|\(born)/i.test(x.desc + ' ' + x.extract.slice(0, 200)))).sort((a, b) => (b.img ? 1 : 0) - (a.img ? 1 : 0));
  return JSON.stringify({ at: new Date().toISOString(), items: ranked.length >= 8 ? ranked : items });
});
const ONLINE = /\b(youtuber|vtuber|virtual youtuber|influencer|streamer|tiktoker|podcaster)\b/i;
const BIO = /\b(politician|youtuber|vtuber|influencer|podcaster|actor|actress|singer|rapper|footballer|cricketer|athlete|basketball|baseball|wrestler|model|television presenter|businessman|businesswoman|beauty pageant)\b/i;

// ---------- Timeless classics: whole public-domain essays from Wikisource ----------
// Each key names one Wikisource page. Every text here was published before 1930 (translations included),
// so it is public domain in the US, and Wikisource serves it under that status. Only these pages are fetched.
export const CLASSICS = {
  'cl-studies': 'The Essays of Francis Bacon/L Of Studies',
  'cl-truth': 'The Essays of Francis Bacon/I Of Truth',
  'cl-selfreliance': 'Essays: First Series/Self-Reliance',
  'cl-walking': 'The Atlantic Monthly/Volume 9/Number 56/Walking',
  'cl-idlers': 'Virginibus Puerisque and Other Papers/An Apology for Idlers',
  'cl-aes': 'Virginibus Puerisque and Other Papers/Æs Triplex',
  'cl-eldorado': 'Virginibus Puerisque and Other Papers/El Dorado',
  'cl-hat': "All Things Considered/On Running after One's Hat",
  'cl-whistle': 'The Whistle (Franklin, 1779)',
  'cl-modest': 'The Works of the Rev. Jonathan Swift/Volume 9/A Modest Proposal',
  'cl-seneca1': 'Moral letters to Lucilius/Letter 1',
  'cl-energies': 'The Energies of Men',
  'cl-hating': 'On the Pleasure of Hating',
  'cl-philosophy': 'The Problems of Philosophy/Chapter 15',
  'cl-books': 'On Books and Reading',
};
const VOID = new Set(['br', 'hr', 'img', 'input', 'meta', 'link', 'wbr', 'col', 'area', 'source']);
// Removes every element whose tag and attributes pass test, with all it contains.
export function dropEls(html, test) {
  const re = /<([a-z][a-z0-9]*)\b([^>]*)>/gi; let out = '', i = 0, m;
  while ((m = re.exec(html))) {
    const tag = m[1].toLowerCase();
    if (!test(tag, m[2])) continue;
    let end = re.lastIndex;
    if (!VOID.has(tag) && !/\/\s*$/.test(m[2])) {
      const t = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'gi'); t.lastIndex = re.lastIndex; let depth = 1, x;
      while (depth && (x = t.exec(html))) depth += x[1] ? -1 : (/\/>$/.test(x[0]) ? 0 : 1);
      end = x ? t.lastIndex : html.length;
    }
    out += html.slice(i, m.index); i = end; re.lastIndex = end;
  }
  return out + html.slice(i);
}
// Wikisource page furniture: headers, notices, licence boxes, page numbers, footnote marks and notes.
const WS_JUNK = /\bclass="[^"]*\b(ws-noexport|wst-header|ws-header|header_|licenseContainer|wst-license|mw-references-wrap|references|reference|pagenum|ws-pagenum|wst-pagenum|noprint|mw-editsection|mw-heading|navbox|metadata|wst-sidenote|sidenote|wst-rule|wst-dhr|dhr|prp-pages-output-notes|mw-cite-backlink)\b/i;
// One Wikisource page (parse API HTML) -> the essay's paragraphs as plain text.
export function wsParas(html) {
  let h = String(html || '').replace(/<!--[\s\S]*?-->/g, '');
  h = dropEls(h, (tag, attrs) => /^(style|script|sup|table|h[1-6]|figure|noscript)$/.test(tag) || WS_JUNK.test(attrs) || /\bid="(headerContainer|footer|toc)"/i.test(attrs));
  h = h.replace(/<br\s*\/?>/gi, '\n');
  // Paragraphs, and quoted verse set as indented blocks.
  const paras = [...h.matchAll(/<(p|dd)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map(m => text(m[2].replace(/\n/g, ' ')).replace(/\s+([,.;:!?])/g, '$1').trim())
    .filter(p => p.length > 1 && !/^[\[(]?\d+[\])]?$/.test(p) && !/^Layout \d+$/i.test(p) && !(p.length < 160 && !/[a-z]/.test(p)));
  // Titles, running heads and datelines before the first real paragraph.
  while (paras.length > 1 && paras[0].split(/\s+/).length < 12) paras.shift();
  // A verse epigraph cut from its opening quote mark reads as broken text, so it goes too.
  while (paras.length > 1 && paras[0].split(/\s+/).length < 80 && (paras[0].split('"').length - 1) % 2) paras.shift();
  // Spaces the markup leaves behind: a drop cap split from its word ("I T is"), quotes and possessives set apart.
  return paras.map(p => p.replace(/^([A-Z]) ([A-Z]+\b)/, '$1$2').replace(/“ /g, '“').replace(/ ”/g, '”').replace(/ ?" ?/g, (m, i, all) => { const open = (all.slice(0, i).split('"').length - 1) % 2 === 0; return open ? (m[0] === ' ' ? ' "' : '"') : (m.endsWith(' ') ? '" ' : '"'); }).replace(/(\w) ('s)\b/g, '$1$2'));
}
export const essay = k => memo('essay:' + k, 7 * 86400e3, async () => {
  const page = CLASSICS[k];
  const j = JSON.parse(await fetchText('https://en.wikisource.org/w/api.php?action=parse&prop=text&format=json&formatversion=2&redirects=1&disableeditsection=1&disablelimitreport=1&page=' + encodeURIComponent(page), { accept: 'application/json', ms: 15000 }));
  if (!j.parse || !j.parse.text) throw new Error('no page');
  const paras = wsParas(j.parse.text);
  const words = paras.join(' ').split(/\s+/).length;
  if (words < 300) throw new Error('too short');
  return JSON.stringify({ k, paras, words, url: 'https://en.wikisource.org/wiki/' + encodeURIComponent(page.replace(/ /g, '_')).replace(/%2F/g, '/') });
});
const ROUTES = { '/api/reads': reads, '/api/hn': hnBest, '/api/dyk': dyk };

// ---------- Your own sources: any public RSS or Atom feed, or a Google News topic ----------
// /api/feed?u=<feed or site address> reads one feed the person added in the app and returns
// only what a feed reader shows: title, the feed's own summary, a picture and a link back.
// It is not a proxy: it fetches public https addresses only (each hop of a redirect is checked
// against private and internal networks), passes on nothing but the parsed items, and shares
// each answer for 15 minutes.
const privateIp = ip => {
  if (isIP(ip) === 6) { const v = ip.toLowerCase(); if (v.startsWith('::ffff:')) return privateIp(v.slice(7)); return v === '::1' || v === '::' || /^(fc|fd|fe8|fe9|fea|feb)/.test(v); }
  const [a, b] = ip.split('.').map(Number);
  return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
};
export const net = { lookup }; // swapped in tests
export async function publicUrl(raw, resolve = (h, o) => net.lookup(h, o)) {
  let u; try { u = new URL(String(raw || '').trim()); } catch { return null; }
  if (u.protocol === 'http:') u.protocol = 'https:';
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443') || PRIVATE.test(u.hostname) || !u.hostname.includes('.')) return null;
  try { const addrs = await resolve(u.hostname, { all: true }); if (!addrs.length || addrs.some(a => privateIp(a.address))) return null; } catch { return null; }
  return u;
}
async function fetchPublic(raw, { max = 2 * 1024 * 1024, ms = TIMEOUT_MS, accept = '*/*' } = {}) {
  let u = await publicUrl(raw);
  for (let hop = 0; u && hop < 4; hop++) {
    const ac = new AbortController(), timer = setTimeout(() => ac.abort(), ms);
    try {
      const r = await fetch(u, { signal: ac.signal, headers: { 'user-agent': UA, accept }, redirect: 'manual' });
      if (r.status >= 300 && r.status < 400 && r.headers.get('location')) { u = await publicUrl(new URL(r.headers.get('location'), u)); continue; }
      if (!r.ok) throw Object.assign(new Error('upstream ' + r.status), { status: r.status });
      const reader = r.body.getReader(), chunks = []; let n = 0;
      for (;;) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); n += value.length; if (n >= max) { ac.abort(); break; } }
      return { url: u.toString(), body: new TextDecoder().decode(Buffer.concat(chunks.map(c => Buffer.from(c)))) };
    } finally { clearTimeout(timer); }
  }
  throw Object.assign(new Error('blocked url'), { status: 400 });
}
const isFeed = x => /<(rss|feed|rdf:RDF)[\s>]/i.test(x.slice(0, 5000));
// A site's own page usually names its feed in <link rel="alternate" type="application/rss+xml">.
export const feedLink = (html, base) => { for (const t of html.slice(0, 200000).match(/<link\s[^>]*>/gi) || []) { if (/rel=["']?alternate/i.test(t) && /type=["']?application\/(rss|atom)\+xml/i.test(t)) { const h = (t.match(/href=["']([^"']+)["']/i) || [])[1]; if (h) try { return new URL(ents(h), base).toString(); } catch {} } } return ''; };
const feedTitle = xml => text(tag(xml.replace(/<(item|entry)[\s>][\s\S]*$/i, ''), 'title'));
// Google News items are "Headline - Publisher" with a link list as the summary; Curio keeps the headline and names the publisher.
export function googleNews(items) {
  return items.map(x => { const src = x.source || (x.title.match(/\s-\s([^-]{2,60})$/) || [])[1] || ''; return { ...x, title: src ? x.title.replace(new RegExp('\\s-\\s' + src.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$'), '') : x.title, dek: '', site: src, opening: [] }; });
}
export const logoOf = home => memo('logo:' + home, 24 * 3600e3, async () => {
  const { url, body } = await fetchPublic(home, { max: 300 * 1024, ms: 4000, accept: 'text/html' });
  const m = pageMeta(body);
  if (m.icon) { try { return httpsOnly(new URL(m.icon, url).toString()); } catch {} }
  return '';
});
// The feed itself, found from a feed or site address and shared for 15 minutes by every route that reads it.
export const loadFeed = raw => memo('raw:' + raw, 15 * 60e3, async () => {
  let { url, body } = await fetchPublic(raw, { accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, text/html;q=0.8' });
  if (!isFeed(body)) { const alt = feedLink(body, url); if (!alt) throw Object.assign(new Error('not a feed'), { status: 422 }); ({ url, body } = await fetchPublic(alt, { accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' })); if (!isFeed(body)) throw Object.assign(new Error('not a feed'), { status: 422 }); }
  return { url, body };
});
export const userFeed = raw => memo('feed:' + raw, 15 * 60e3, async () => {
  const { url, body } = await loadFeed(raw);
  const host = new URL(url).hostname.replace(/^www\./, '');
  let items = parseFeed(body, 20);
  const gnews = host === 'news.google.com';
  if (gnews) {
    items = dedupe(googleNews(items)).slice(0, 15);
    // Google News gives no pictures, so each card shows its publisher's own icon, read once a day from the publisher's home page.
    const homes = [...new Set(items.map(x => x.srcUrl).filter(Boolean))].slice(0, 10), logos = {};
    await pool(homes, 4, async h => { try { logos[h] = await logoOf(h); } catch { logos[h] = ''; } });
    items = items.map(x => ({ ...x, logo: logos[x.srcUrl] || '' }));
  }
  else {
    items = items.filter(x => !SKIP.test(x.title) && !/sponsor|advertis/i.test(x.cats || '')).slice(0, 12);
    // Fill in a missing picture or summary from the article's own share tags, as a link preview would.
    await pool(items.filter(x => !x.img || smallImg(x.img) || !x.dek).slice(0, 8), 4, async x => { const m = pageMeta((await fetchPublic(x.url, { max: 400 * 1024, ms: 4000, accept: 'text/html' })).body); if ((!x.img || smallImg(x.img)) && m.image) x.img = m.image; if (!x.dek && m.description) x.dek = sentences(wholeDek(m.description), 300); if (!x.site && m.site) x.site = m.site; });
  }
  let title = feedTitle(body) || host;
  if (gnews) { const q = new URL(url).searchParams.get('q'); title = q ? 'Google News: ' + q : title.replace(/\s*-\s*Google News$/i, '') === title ? title : 'Google News: ' + title.replace(/\s*-\s*Google News$/i, ''); }
  return JSON.stringify({ at: new Date().toISOString(), url, title: clipText(title, 60), site: host, items: items.map(({ cats, source, srcUrl, ...x }) => ({ ...x, site: x.site || host })) });
});

// /api/article?f=<magazine key or feed address>&u=<article address>: the whole article as the publisher's own feed carries it.
// Only articles whose feed holds the full text are served; Curio never fetches or copies an article page.
const sameUrl = (a, b) => { try { const x = new URL(a), y = new URL(b); return x.hostname.replace(/^www\./, '') === y.hostname.replace(/^www\./, '') && x.pathname.replace(/\/+$/, '') === y.pathname.replace(/\/+$/, ''); } catch { return false; } };
export const article = (f, u) => memo('art:' + f + '|' + u, 60 * 60e3, async () => {
  const mag = READS.find(r => r.k === f), { body } = await loadFeed(mag ? mag.url : f);
  const x = parseFeed(body, 40, { withBody: true }).find(i => sameUrl(i.url, u));
  if (!x || !x.blocks) throw Object.assign(new Error('no full text'), { status: 404 });
  return JSON.stringify({ url: x.url, words: x.ft, blocks: x.blocks });
});
// /api/frame?u=…&u=…: for each site, whether its headers let Curio show its pages in an in-app frame. Checked once a day per site.
export const frameOk = host => memo('frame:' + host, 24 * 3600e3, async () => {
  let u = await publicUrl('https://' + host + '/');
  for (let hop = 0; u && hop < 4; hop++) {
    const ac = new AbortController(), timer = setTimeout(() => ac.abort(), 5000);
    try {
      const r = await fetch(u, { signal: ac.signal, headers: { 'user-agent': UA, accept: 'text/html' }, redirect: 'manual' });
      try { await r.body?.cancel(); } catch {}
      if (r.status >= 300 && r.status < 400 && r.headers.get('location')) { u = await publicUrl(new URL(r.headers.get('location'), u)); continue; }
      return r.ok && frameable(k => r.headers.get(k));
    } finally { clearTimeout(timer); }
  }
  return false;
});
export async function frames(urls) {
  const hosts = [...new Set(urls.map(x => { try { const v = new URL(x); return v.protocol === 'https:' && !v.username && (!v.port || v.port === '443') && !PRIVATE.test(v.hostname) && v.hostname.includes('.') ? v.hostname.toLowerCase() : ''; } catch { return ''; } }).filter(Boolean))].slice(0, 40);
  const out = {};
  await pool(hosts, 8, async h => { try { out[h] = await frameOk(h); } catch { out[h] = false; } });
  return JSON.stringify({ hosts: out });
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
  if (ROUTES[url.pathname]) {
    try {
      return send(res, 200, await ROUTES[url.pathname](), { 'cache-control': 'public, max-age=600' });
    } catch (e) {
      return send(res, 502, JSON.stringify({ error: 'source unavailable' }), { 'cache-control': 'no-store' });
    }
  }
  if (url.pathname === '/api/essay') {
    const k = url.searchParams.get('k') || '';
    if (!Object.hasOwn(CLASSICS, k)) return send(res, 404, '{"error":"unknown essay"}');
    try {
      return send(res, 200, await essay(k), { 'cache-control': 'public, max-age=86400' });
    } catch (e) {
      return send(res, 502, JSON.stringify({ error: 'source unavailable' }), { 'cache-control': 'no-store' });
    }
  }
  if (url.pathname === '/api/article') {
    const f = url.searchParams.get('f') || '', u = url.searchParams.get('u') || '';
    if (f.length > 2000 || u.length > 2000 || !/^https:/i.test(u) || !(READS.some(r => r.k === f) || (await publicUrl(f)))) return send(res, 400, '{"error":"bad request"}');
    try {
      return send(res, 200, await article(f, u), { 'cache-control': 'public, max-age=3600' });
    } catch (e) {
      const st = e.status === 404 || e.status === 422 ? 404 : 502;
      return send(res, st, JSON.stringify({ error: st === 404 ? 'no full text in the feed' : 'source unavailable' }), { 'cache-control': 'no-store' });
    }
  }
  if (url.pathname === '/api/frame') {
    const us = url.searchParams.getAll('u').filter(x => x.length <= 2000).slice(0, 60);
    if (!us.length) return send(res, 400, '{"error":"bad request"}');
    return send(res, 200, await frames(us), { 'cache-control': 'public, max-age=3600' });
  }
  if (url.pathname === '/api/feed') {
    const raw = url.searchParams.get('u') || '';
    if (raw.length > 2000 || !(await publicUrl(raw))) return send(res, 400, '{"error":"Use a public https address"}');
    try {
      return send(res, 200, await userFeed(raw), { 'cache-control': 'public, max-age=600' });
    } catch (e) {
      const st = e.status === 422 ? 422 : 502;
      return send(res, st, JSON.stringify({ error: st === 422 ? 'No feed found at that address' : 'Could not reach that source' }), { 'cache-control': 'no-store' });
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
