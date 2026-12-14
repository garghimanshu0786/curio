import { test } from 'node:test';
import assert from 'node:assert/strict';
process.env.CURIO_NO_LISTEN = '1';
const { checkUrl } = await import('../server.mjs');

test('allows only Curio sources over https', () => {
  assert.ok(checkUrl('https://api.spaceflightnewsapi.net/v4/articles/?limit=5'));
  assert.ok(checkUrl('https://en.wikipedia.org/api/rest_v1/feed/featured/2026/12/14'));
  assert.equal(checkUrl('http://en.wikipedia.org/x'), null);
  assert.equal(checkUrl('https://example.com/'), null);
  assert.equal(checkUrl('https://user:pw@api.openalex.org/works'), null);
  assert.equal(checkUrl('https://api.openalex.org:8443/works'), null);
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
  const u = checkUrl('https://api.openalex.org/works?t=not-json');
  await assert.rejects(getCached(u));
});
