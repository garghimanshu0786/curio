import { test } from 'node:test';
import assert from 'node:assert/strict';
process.env.CURIO_NO_LISTEN = '1';
const { checkUrl } = await import('../server.mjs');

test('allows only Curio sources over https', () => {
  assert.ok(checkUrl('https://hn.algolia.com/api/v1/search?tags=story'));
  assert.equal(checkUrl('https://api.spaceflightnewsapi.net/v4/articles/'), null);
  assert.ok(checkUrl('https://en.wikipedia.org/api/rest_v1/feed/featured/2026/12/14'));
  assert.equal(checkUrl('http://en.wikipedia.org/x'), null);
  assert.equal(checkUrl('https://example.com/'), null);
  assert.equal(checkUrl('https://user:pw@en.wikipedia.org/x'), null);
  assert.equal(checkUrl('https://en.wikipedia.org:8443/x'), null);
  assert.equal(checkUrl('not a url'), null);
});

test('swaps in the NASA key when one is set', () => {
  process.env.NASA_API_KEY = 'abc123';
  const u = checkUrl('https://api.nasa.gov/planetary/apod?api_key=DEMO_KEY&thumbs=true');
  assert.equal(u.searchParams.get('api_key'), 'abc123');
  delete process.env.NASA_API_KEY;
});

test('caches each source, then serves a stale copy when it fails', async () => {
  const { getCached } = await import('../server.mjs');
  let calls = 0, fail = false;
  globalThis.fetch = async () => { calls++; if (fail) throw new Error('down'); return new Response('{"n":' + calls + '}', { status: 200 }); };
  const u = checkUrl('https://hn.algolia.com/api/v1/search?tags=front_page&t=cache-test');
  const a = await getCached(u);
  assert.equal(a.state, 'MISS');
  const b = await getCached(u);
  assert.equal(b.state, 'HIT');
  assert.equal(calls, 1);
  fail = true;
  const c = await getCached(u, Date.now() + 11 * 60 * 1000);
  assert.equal(c.state, 'STALE');
  assert.equal(c.body, '{"n":1}');
});

test('rejects answers that are not JSON', async () => {
  const { getCached } = await import('../server.mjs');
  globalThis.fetch = async () => new Response('<html>oops</html>', { status: 200 });
  const u = checkUrl('https://en.wikipedia.org/w/api.php?t=not-json');
  await assert.rejects(getCached(u));
});

test('reads a magazine RSS feed: title, standfirst, image, opening', async () => {
  const { parseFeed } = await import('../server.mjs');
  const body = '<p>' + 'Physicists have long wondered why the arrow of time points one way. '.repeat(6) + '</p><p>' + 'A new proof shows it follows from counting. '.repeat(8) + '</p>';
  const xml = `<rss><channel><item><title>Why Time Has a Direction</title><link>https://www.quantamagazine.org/why-time/</link>
    <description><![CDATA[<p>A simple counting argument explains the arrow of time.</p><p>The post Why Time appeared first on Quanta Magazine.</p>]]></description>
    <content:encoded><![CDATA[${body}]]></content:encoded><media:content url="https://www.quantamagazine.org/img.jpg" medium="image"/>
    <pubDate>Mon, 14 Dec 2026 10:00:00 GMT</pubDate></item><item><title>No link</title></item></channel></rss>`;
  const [a, ...rest] = parseFeed(xml);
  assert.equal(rest.length, 0);
  assert.equal(a.title, 'Why Time Has a Direction');
  assert.equal(a.url, 'https://www.quantamagazine.org/why-time/');
  assert.equal(a.dek, 'A simple counting argument explains the arrow of time.');
  assert.equal(a.img, 'https://www.quantamagazine.org/img.jpg');
  assert.equal(a.date, '2026-12-14T10:00:00.000Z');
  assert.ok(a.opening.length >= 1 && a.opening.join(' ').length <= 660);
});

test('turns Wikipedia "Did you know" hooks into questions with their article', async () => {
  const { parseDyk } = await import('../server.mjs');
  const html = '<ul><li>... that <b><a href="/wiki/Mount_Erebus" title="Mount Erebus">Mount Erebus</a></b> (pictured) spews gold dust?</li><li>Not a hook</li><li>\u2026 that <a href="/wiki/X">x</a> has no bold link?</li></ul>';
  assert.deepEqual(parseDyk(html), [{ hook: 'Did you know that Mount Erebus spews gold dust?', title: 'Mount Erebus' }]);
});

test('reads a page summary and image from its meta tags', async () => {
  const { pageMeta } = await import('../server.mjs');
  const m = pageMeta('<html><head><title>T</title><meta content="An essay on maps &amp; minds." property="og:description"><meta property="og:image" content="https://ex.com/a.jpg"><meta property="og:image" content="http://ex.com/b.jpg"></head>');
  assert.equal(m.description, 'An essay on maps & minds.');
  assert.equal(m.image, 'https://ex.com/a.jpg');
  assert.equal(m.title, 'T');
});

test('strips feed boilerplate from standfirsts', async () => {
  const { parseFeed } = await import('../server.mjs');
  const [a] = parseFeed('<rss><item><title>The whole of capitalism</title><link>https://aeon.co/essays/x</link><description>The economic order that made the modern world is as much Asian as European. Only its full history can explain the present - by Sven Beckert Read on Aeon</description></item></rss>');
  assert.equal(a.dek, 'The economic order that made the modern world is as much Asian as European. Only its full history can explain the present');
});

test('your own sources: only public https addresses', async () => {
  const { publicUrl } = await import('../server.mjs');
  const pub = async () => [{ address: '93.184.216.34', family: 4 }];
  const priv = async () => [{ address: '10.0.0.5', family: 4 }];
  assert.equal((await publicUrl('http://example.com/feed', pub)).toString(), 'https://example.com/feed');
  assert.equal(await publicUrl('https://example.com/feed', priv), null);
  assert.equal(await publicUrl('https://169.254.169.254/latest/meta-data', pub), null);
  assert.equal(await publicUrl('https://localhost/feed', pub), null);
  assert.equal(await publicUrl('https://example.com:8443/feed', pub), null);
  assert.equal(await publicUrl('ftp://example.com/feed', pub), null);
  assert.equal(await publicUrl('https://metadata.internal/x', pub), null);
  assert.equal(await publicUrl('https://example.com/x', async () => [{ address: '::ffff:127.0.0.1', family: 6 }]), null);
});

test('your own sources: finds a site feed, reads Google News headlines', async () => {
  const { feedLink, googleNews, parseFeed } = await import('../server.mjs');
  assert.equal(feedLink('<head><link rel="alternate" type="application/rss+xml" title="RSS" href="/feed.xml"></head>', 'https://blog.example.com/post'), 'https://blog.example.com/feed.xml');
  assert.equal(feedLink('<head><link rel="stylesheet" href="/a.css"></head>', 'https://x.com/'), '');
  const xml = '<rss><channel><title>"isro" - Google News</title><item><title>ISRO launches a new satellite - The Hindu</title><link>https://news.google.com/rss/articles/abc</link><description>&lt;a href="x"&gt;ISRO launches a new satellite&lt;/a&gt;&amp;nbsp;&lt;font&gt;The Hindu&lt;/font&gt;</description><pubDate>Tue, 15 Dec 2026 08:00:00 GMT</pubDate><source url="https://www.thehindu.com">The Hindu</source></item></channel></rss>';
  const [a] = googleNews(parseFeed(xml));
  assert.equal(a.title, 'ISRO launches a new satellite');
  assert.equal(a.site, 'The Hindu');
  assert.equal(a.dek, '');
  assert.equal(a.url, 'https://news.google.com/rss/articles/abc');
  assert.equal(a.srcUrl, 'https://www.thehindu.com/');
  const { pageMeta } = await import('../server.mjs');
  assert.equal(pageMeta('<head><link rel="icon" href="/f.ico"><link rel="apple-touch-icon" sizes="180x180" href="/touch-180.png"></head>').icon, '/touch-180.png');
  assert.equal(pageMeta('<head><title>x</title></head>').icon, '');
  assert.equal(pageMeta('<head><link rel="icon" sizes="32x32" href="/s.png"><link rel="icon" sizes="192x192" href="/b.png"></head>').icon, '/b.png');
});

test('/api/feed reads a feed the person added, and refuses private addresses', async () => {
  const m = await import('../server.mjs');
  m.net.lookup = async h => [{ address: h === 'inside.example' ? '192.168.1.4' : '93.184.216.34', family: 4 }];
  const long = 'A long and well-made story about how rivers carve canyons over millions of years, told by a geologist.';
  globalThis.fetch = async u => new Response(String(u).includes('/feed') ? `<rss><channel><title>River Notes</title><item><title>Canyons</title><link>https://rivers.example/canyons</link><description>${long}</description><enclosure url="https://rivers.example/c.jpg" type="image/jpeg"/></item></channel></rss>` : '<html><head><link rel="alternate" type="application/atom+xml" href="/feed"></head></html>', { status: 200 });
  const call = async q => { let st, body; await m.handle({ method: 'GET', url: '/api/feed?u=' + encodeURIComponent(q) }, { writeHead: s => { st = s; }, end: b => { body = b; } }); return { st, j: JSON.parse(body) }; };
  const a = await call('https://rivers.example/');
  assert.equal(a.st, 200);
  assert.equal(a.j.title, 'River Notes');
  assert.equal(a.j.items[0].title, 'Canyons');
  assert.equal(a.j.items[0].img, 'https://rivers.example/c.jpg');
  assert.equal((await call('https://inside.example/feed')).st, 400);
  assert.equal((await call('file:///etc/passwd')).st, 400);
});

test('quality: drops one-line teasers, sponsored posts and duplicate stories', async () => {
  const { polish, dedupe } = await import('../server.mjs');
  const now = Date.parse('2026-12-16T00:00:00Z');
  const items = [
    { title: 'How bats see around corners', url: 'https://nautil.us/bats/', dek: 'They can use acoustic mirrors', img: 'https://nautil.us/b.jpg', date: '2026-12-15T00:00:00Z' },
    { title: 'Eating your way across the Keys', url: 'https://nautil.us/keys/', dek: 'A long enough standfirst that would otherwise pass every single rule here.', cats: 'Sponsored', img: '', date: '2026-12-15T00:00:00Z' },
    { title: 'An old story', url: 'https://nautil.us/old/', dek: 'A long enough standfirst that would otherwise pass every single rule here.', img: '', date: '2026-01-01T00:00:00Z' },
  ];
  const meta = async u => ({ description: u.includes('bats') ? 'Big brown bats bounce their calls off walls to find insects hiding behind obstacles, a new study finds.' : '', image: '' });
  const out = await polish(items, { site: 'nautil.us', meta, now });
  assert.deepEqual(out.map(x => x.title), ['How bats see around corners']);
  assert.match(out[0].dek, /^Big brown bats/);
  assert.equal(dedupe([{ title: 'GitHub Sponsors took a $1k fee' }, { title: 'GitHub Sponsors is still not paying devs' }]).length, 1);
});

test('batches Wikipedia intros 20 to a request and follows redirects', async () => {
  const m = await import('../server.mjs');
  const titles = Array.from({ length: 25 }, (_, i) => 'Item ' + i);
  const calls = [];
  const get = async u => {
    calls.push(u);
    const asked = decodeURIComponent(u.split('titles=')[1]).split('|');
    return JSON.stringify({ query: {
      redirects: asked.includes('Item 0') ? [{ from: 'Item 0', to: 'Item Zero' }] : [],
      pages: asked.map(t => t === 'Item 0' ? { title: 'Item Zero', extract: 'Item Zero is a long enough opening paragraph about the thing.', pageprops: { 'wikibase-shortdesc': 'A thing' }, original: { source: 'https://upload.wikimedia.org/a.jpg', width: 800 } }
        : t === 'Item 1' ? { title: t, extract: 'Item 1 may refer to several different things in this list.', pageprops: { disambiguation: '' } }
        : t === 'Item 2' ? { title: t, missing: true } : { title: t, extract: t + ' is a long enough opening paragraph about the thing.' })
    } });
  };
  const out = await m.wikiIntros(titles, get);
  assert.equal(calls.length, 2);
  assert.equal(out.get('Item 0').title, 'Item Zero');
  assert.equal(out.get('Item 0').desc, 'A thing');
  assert.equal(out.get('Item 0').img, 'https://upload.wikimedia.org/a.jpg');
  assert.ok(!out.has('Item 1') && !out.has('Item 2'));
  assert.equal(out.size, 23);
});

test('Timeless classics: Wikisource pages cleaned to the essay alone', async () => {
  const m = await import('../server.mjs');
  const html = '<style>.x{}</style><div class="wst-header ws-noexport"><div>Header<p>Not part of the essay at all, just the page header</p></div></div>'
    + '<p><span class="pagenum">[12]</span>L. Of Studies.</p><h2>Heading</h2>'
    + '<p>I T is a melancholy object to those who walk through this great town<sup class="reference">[1]</sup>, and " Boswell: We grow weary when idle. " said Fletcher \'s friend.</p>'
    + '<p>12</p><p>Layout 2</p><dl><dd>Brief is the pain, unending is the joy, says the poet at the very end.</dd></dl>'
    + '<div class="mw-references-wrap"><ol><li>A footnote</li></ol></div>';
  assert.deepEqual(m.wsParas(html), [
    'IT is a melancholy object to those who walk through this great town, and "Boswell: We grow weary when idle." said Fletcher\'s friend.',
    'Brief is the pain, unending is the joy, says the poet at the very end.',
  ]);
  assert.equal(m.dropEls('<div class="a"><div>x</div>y</div>z<br class="a">w', (t, a) => /class="a"/.test(a)), 'zw');
});

test('/api/essay serves only the listed classics, and the app lists the same pages', async () => {
  const m = await import('../server.mjs');
  let st; await m.handle({ method: 'GET', url: '/api/essay?k=../../etc' }, { writeHead: s => { st = s; }, end: () => {} });
  assert.equal(st, 404);
  st = null; await m.handle({ method: 'GET', url: '/api/essay?k=toString' }, { writeHead: s => { st = s; }, end: () => {} });
  assert.equal(st, 404);
  const { readFile } = await import('node:fs/promises');
  const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  const inApp = Object.fromEntries([...html.matchAll(/\['(cl-[a-z0-9]+)','(?:[^'\\]|\\.)*','(?:[^'\\]|\\.)*','[^']*','((?:[^'\\]|\\.)*)',(\d+),/g)].map(x => [x[1], x[2].replace(/\\'/g, "'")]));
  assert.deepEqual(inApp, m.CLASSICS);
});

test('turns a feed article into safe reading blocks', async () => {
  const { articleBlocks, parseFeed } = await import('../server.mjs');
  const html = '<p>First <a href="x">para</a> here.</p><script>alert(1)</script><h2>Part two</h2><figure><img src="https://e.com/a.jpg" alt="A cat"><figcaption>A cat, 1890</figcaption></figure><img src="https://e.com/pixel.gif" width="1"><ul><li>One</li><li>Two</li></ul><p><img src="http://e.com/b.jpg">Second</p><p>The post X appeared first on Y.</p>';
  assert.deepEqual(articleBlocks(html), [{ p: 'First para here.' }, { h: 'Part two' }, { img: 'https://e.com/a.jpg', alt: 'A cat' }, { cap: 'A cat, 1890' }, { li: 'One' }, { li: 'Two' }, { p: 'Second' }]);
  const long = '<p>' + 'word '.repeat(400) + '</p><p>more text</p><p>end text</p>';
  const xml = `<rss><channel><item><title>T</title><link>https://e.com/a</link><description>A short summary that is long enough to keep around here.</description><content:encoded><![CDATA[${long}]]></content:encoded></item><item><title>U</title><link>https://e.com/b</link><description>Only a summary, nothing more in this feed at all.</description></item></channel></rss>`;
  const [a, b] = parseFeed(xml, 10, { withBody: true });
  assert.ok(a.ft >= 350 && a.blocks.length === 3);
  assert.equal(b.ft, 0); assert.equal(b.blocks, undefined);
  assert.equal(parseFeed(xml)[0].blocks, undefined);
});

test('lets a page into the in-app frame only when its headers allow it', async () => {
  const { frameable } = await import('../server.mjs');
  const h = o => k => o[k];
  assert.equal(frameable(h({})), true);
  assert.equal(frameable(h({ 'x-frame-options': 'SAMEORIGIN' })), false);
  assert.equal(frameable(h({ 'x-frame-options': 'DENY' })), false);
  assert.equal(frameable(h({ 'content-security-policy': "default-src 'self'; frame-ancestors 'self'" })), false);
  assert.equal(frameable(h({ 'content-security-policy': "frame-ancestors 'none'" })), false);
  assert.equal(frameable(h({ 'content-security-policy': 'frame-ancestors *', 'x-frame-options': 'DENY' })), true);
  assert.equal(frameable(h({ 'content-security-policy': "frame-ancestors 'self' https:" })), true);
  assert.equal(frameable(h({ 'content-security-policy': "script-src 'self'" })), true);
});

test('article and frame routes refuse bad input', async () => {
  const { handle } = await import('../server.mjs');
  const call = async path => { let status, body = ''; await handle({ url: path, method: 'GET' }, { writeHead: s => { status = s; }, end: b => { body = b; } }); return { status, body }; };
  assert.equal((await call('/api/article?f=quanta&u=http://x.com/a')).status, 400);
  assert.equal((await call('/api/article?f=https://localhost/feed&u=https://x.com/a')).status, 400);
  assert.equal((await call('/api/frame')).status, 400);
  const r = await call('/api/frame?u=https://127.0.0.1/&u=https://localhost/&u=http://x.com/');
  assert.deepEqual(JSON.parse(r.body), { hosts: {} });
});

test('whole article in the description counts as full text, a cut-off one does not; old posts stay for blogs that allow it', async () => {
  const { parseFeed, polish, READS } = await import('../server.mjs');
  const long = '<p>' + 'word '.repeat(400) + '</p><p>more text</p><p>end text</p>';
  const cut = '<p>' + 'word '.repeat(400) + '</p><p>more text</p><p>Read more</p>';
  const xml = `<rss><channel><item><title>T</title><link>https://e.com/a</link><description><![CDATA[${long}]]></description></item><item><title>U</title><link>https://e.com/b</link><description><![CDATA[${cut}]]></description></item></channel></rss>`;
  const [a, b] = parseFeed(xml, 10, { withBody: true });
  assert.ok(a.ft >= 350 && a.blocks.length === 3);
  assert.equal(b.ft, 0);
  const old = [{ title: 'An old essay', url: 'https://e.com/blog/x', dek: 'A summary long enough to keep in the feed for sure here.', img: 'https://e.com/i.jpg', date: '2024-01-01T00:00:00Z' }];
  const meta = async () => ({});
  assert.equal((await polish(old, { meta })).length, 0);
  assert.equal((await polish(old, { meta, age: Infinity, blog: true })).length, 1);
  assert.equal(new Set(READS.map(r => r.k)).size, READS.length);
  const { articleBlocks } = await import('../server.mjs');
  assert.deepEqual(articleBlocks('<p>Body text.</p><p>You are only seeing the long-form articles from my blog. Subscribe to /atom/everything/.</p>'), [{ p: 'Body text.' }]);
  assert.deepEqual(articleBlocks('<p>A place.</p><p>View website · Open in Google Maps</p>'), [{ p: 'A place.' }]);
});
