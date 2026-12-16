// Temporary: checks candidate sources for the Timeless section. Run in CloudShell.
const UA = { 'user-agent': 'Curio/1.0 (reading app; https://curio.amplify.app)' };
const get = async (u, o = {}) => { const c = new AbortController(); const t = setTimeout(() => c.abort(), 15000); try { const r = await fetch(u, { headers: UA, redirect: 'follow', signal: c.signal, ...o }); const b = await r.text(); return { s: r.status, b, u: r.url }; } catch (e) { return { s: 'ERR ' + e.name, b: '' }; } finally { clearTimeout(t); } };
const mode = process.argv[2];
if (mode === 'ws') {
  const qs = ['Of Studies Bacon 1625', 'Of Truth Bacon essays', 'Self-Reliance Emerson', 'Walking Thoreau Atlantic 1862', 'An Apology for Idlers Stevenson', 'On Going a Journey Hazlitt', 'Of Friendship Montaigne Cotton', 'Advice to Youth Twain', 'Corn-pone Opinions', 'On Running After One\'s Hat', 'The Whistle Franklin', 'A Modest Proposal Swift', 'The American Scholar Emerson', 'Civil Disobedience Thoreau', 'Moral letters to Lucilius Letter 1 On saving time', 'The Energies of Men William James', 'Dream-Children Lamb', 'A Liberal Education Huxley', 'Compensation Emerson', 'On the Pleasure of Hating Hazlitt', 'Of Experience Montaigne', 'El Dorado Stevenson Virginibus', 'Aes Triplex Stevenson', 'Of Great Place Bacon', 'The Over-Soul Emerson', 'History Emerson Essays First Series'];
  for (const q of qs) { const r = await get('https://en.wikisource.org/w/api.php?action=query&list=search&srlimit=4&format=json&srsearch=' + encodeURIComponent(q)); try { console.log(q, '=>', JSON.parse(r.b).query.search.map(x => x.title + ' [' + x.wordcount + ']').join(' | ')); } catch { console.log(q, 'ERR', r.s); } }
}
if (mode === 'page') {
  for (const p of process.argv.slice(3)) { const r = await get('https://en.wikisource.org/w/api.php?action=parse&prop=text%7Ccategories&format=json&formatversion=2&redirects=1&page=' + encodeURIComponent(p)); try { const j = JSON.parse(r.b); if (j.error) { console.log(p, 'ERR', j.error.info); continue; } const h = j.parse.text; const paras = (h.match(/<p[\s>][\s\S]*?<\/p>/g) || []).map(x => x.replace(/<[^>]+>/g, '').trim()).filter(x => x.length > 60); console.log(p, '=>', j.parse.title, 'paras', paras.length, 'words', paras.join(' ').split(/\s+/).length, '| first:', (paras[0] || '').slice(0, 120)); } catch { console.log(p, 'ERR', r.s); } }
}
if (mode === 'hn') {
  const r = await get('https://hn.algolia.com/api/v1/search?tags=story&numericFilters=points%3E1200,created_at_i%3C1700000000&hitsPerPage=100');
  const j = JSON.parse(r.b); console.log('hits', j.nbHits);
  for (const h of j.hits) console.log(h.points, h.created_at.slice(0, 4), h.title, '|', h.url);
}
if (mode === 'links') {
  for (const u of process.argv.slice(3)) { const r = await get(u); const pw = /paywall|subscribe to (continue|read)|already a subscriber|sign in to continue|metered|piano/i.test(r.b) ? 'PAYWALL?' : ''; console.log(r.s, Math.round(r.b.length / 1024) + 'KB', pw, u, r.u && r.u !== u ? '-> ' + r.u : ''); }
}
if (mode === 'rsw') {
  for (const u of ['https://www.readsomethingwonderful.com/', 'https://www.readsomethingwonderful.com/rss.xml', 'https://www.readsomethingwonderful.com/feed', 'https://www.readsomethingwonderful.com/robots.txt', 'https://standardebooks.org/feeds/opds', 'https://standardebooks.org/robots.txt']) { const r = await get(u); console.log(r.s, r.b.length, u, r.b.slice(0, 160).replace(/\s+/g, ' ')); }
}
if (mode === 'se') {
  const r0 = await get('https://standardebooks.org/robots.txt'); console.log('robots', r0.s, r0.b.replace(/\s+/g, ' ').slice(0, 300));
  const books = ['ralph-waldo-emerson/essays', 'francis-bacon/essays', 'robert-louis-stevenson/virginibus-puerisque', 'seneca/dialogues/aubrey-stewart', 'seneca/moral-letters-to-lucilius/richard-mott-gummere', 'michel-de-montaigne/essays/charles-cotton', 'charles-lamb/essays-of-elia', 'william-hazlitt/table-talk', 'g-k-chesterton/all-things-considered', 'henry-david-thoreau/walking', 'henry-david-thoreau/short-works', 'arnold-bennett/how-to-live-on-24-hours-a-day', 'jonathan-swift/short-works', 'mark-twain/short-works', 'virginia-woolf/the-common-reader', 'william-james/essays', 'benjamin-franklin/short-works', 'oscar-wilde/the-soul-of-man-under-socialism', 'max-beerbohm/and-even-now', 'bertrand-russell/the-problems-of-philosophy', 'leo-tolstoy/what-is-art/aylmer-maude'];
  for (const b of books) { const r = await get('https://standardebooks.org/ebooks/' + b + '/text/single-page'); const secs = [...r.b.matchAll(/<section[^>]*id="([^"]+)"[^>]*>\s*(?:<header>\s*)?<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/g)].map(m => m[1] + '=' + m[2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, 30)); console.log(r.s, Math.round(r.b.length / 1024) + 'KB', b, r.u && !r.u.endsWith('single-page') ? '-> ' + r.u : '', secs.length, secs.slice(0, 40).join('; ')); }
}
if (mode === 'ex') {
  for (const p of process.argv.slice(3)) { const r = await get('https://en.wikisource.org/w/api.php?action=query&prop=extracts&explaintext=1&exsectionformat=plain&format=json&formatversion=2&redirects=1&titles=' + encodeURIComponent(p)); try { const pg = JSON.parse(r.b).query.pages[0]; const t = pg.extract || ''; const paras = t.split(/\n+/).filter(x => x.trim().length > 40); console.log('#', pg.title, pg.missing ? 'MISSING' : '', 'paras', paras.length, 'words', t.split(/\s+/).length, '| A:', (paras[0] || '').slice(0, 110), '| Z:', (paras[paras.length - 1] || '').slice(-90)); } catch (e) { console.log(p, 'ERR', r.s, e.message); } }
}
if (mode === 'find') {
  for (const q of process.argv.slice(3)) { const r = await get('https://en.wikisource.org/w/api.php?action=query&list=search&srlimit=5&format=json&srsearch=' + encodeURIComponent(q)); try { console.log(q, '=>', JSON.parse(r.b).query.search.map(x => x.title + ' [' + x.wordcount + ']').join(' | ')); } catch { console.log(q, 'ERR', r.s); } }
}
if (mode === 'clean') {
  process.env.CURIO_NO_LISTEN = '1';
  const S = await import('../server.mjs');
  for (const k of Object.keys(S.CLASSICS)) { try { const j = JSON.parse(await S.essay(k)); const bad = j.paras.filter(p => /mw-parser|\{|\}|talk page|\[\d+\]|Wikisource|license/i.test(p)); console.log(k, 'paras', j.paras.length, 'words', j.words, 'longest', Math.max(...j.paras.map(p => p.length)), 'bad', bad.length, bad.map(b => b.slice(0, 60)).join(' / '), '| A:', j.paras[0].slice(0, 90), '| Z:', j.paras.at(-1).slice(-70)); } catch (e) { console.log(k, 'ERR', e.message); } }
}
console.log('DONE-' + mode);
