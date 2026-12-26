// Packs what a player needs: pack() hands it over in memory, path by path. tools/site.mjs writes it into a folder for a
// release, tools/ready.mjs serves it from where it is and leaves nothing on the disk.
// The game goes into its own folder, named after its content, and the page at the top
// points there. So a page from the cache never mixes files of two releases. The release
// before can be packed along for those who still have its page open.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
// The program is some hundred files that ask for each other, and any one of them can get stuck
// on its way. So they travel as one, code.json, and the page starts them from there: each file
// is a blob, and an import map says which is which. Browsers from before import maps load the
// files one by one.
//
// Some connections crawl for as long as they live while the next one flies. Asking again is no
// help if the new request lands on the same connection, and it nearly always does. A browser only
// opens another one to the same server for a request it has to keep apart from the rest. In Chrome
// that makes six roads: 0 the page's own; 1 without credentials; 2 from a sandboxed frame; 3 and 4
// from a credentialless frame, without and with; 5 from a frame that is both. A second frame of the
// same kind lands on the first one's connection. Safari puts everything on one: no way out there.
//
// ROADS makes hbRoad(k, url, options), which is fetch() by road k; core/net.js uses it as well.
// The frames are ours, made when they're needed, and only talk through a port we hand them.
//
// A server that has had enough of us says 429 (or 503). Then more roads and quick tries only make it
// worse, so there is one gate for everything. It shuts, for as long as the server asks or for 5, 10,
// 15, 20 and then 30 seconds at a time, and whatever is wanted meanwhile stands in line. Then ONE knocks.
// Refused: shut again. Let in: the others follow, a few at a time. We never give up: two knocks
// a minute hurt nobody. data-wait says that we're waiting (index.html tells the player).
const ROADS = `(() => { const D = document.documentElement.dataset, KIND = 'credentialless' in HTMLIFrameElement.prototype ? ['', '', 's', 'c', 'c', 'sc'] : ['', '', 's'], frames = {}, bad = new Set(); let ids = 0;
  const inner = () => { onmessage = e => { if (e.source !== parent || !e.ports[0]) return; onmessage = null; const p = e.ports[0], on = {}; p.onmessage = async m => { const [id, url, o] = m.data; if (!url) { if (on[id]) on[id].abort(); return; } const s = on[id] = new AbortController();
    try { const r = await fetch(url, { ...o, signal: s.signal }), b = r.body.getReader(); p.postMessage([id, 'head', r.status, r.headers.get('content-type') || '']); for (;;) { const c = await b.read(); if (c.done) break; const v = c.value.slice(); p.postMessage([id, 'part', v], [v.buffer]); } p.postMessage([id, 'end']); } catch (x) { p.postMessage([id, 'lost']); } delete on[id]; }; }; };
  const frame = kind => frames[kind] || (frames[kind] = new Promise((ok, no) => { const f = document.createElement('iframe'), on = {}; if (kind.includes('s')) f.setAttribute('sandbox', 'allow-scripts'); if (kind.includes('c')) f.setAttribute('credentialless', ''); f.style.display = 'none'; f.setAttribute('aria-hidden', 'true');
    f.srcdoc = '<script>(' + inner + ')()<' + '/script>'; f.addEventListener('load', () => { const c = new MessageChannel(); c.port1.onmessage = m => { const h = on[m.data[0]]; if (h) h(m.data); }; f.contentWindow.postMessage('', '*', [c.port2]); ok({ port: c.port1, on }); }, { once: true }); setTimeout(() => no(new TypeError('no frame')), 3000); document.body.append(f); }));
  const PAUSE = [5, 10, 15, 20, 30], line = []; let gate = '', turn = 0, shuts = 0, timer = 0, free = 0, still = 0;   // gate: '' open, 'shut', 'ajar' (one may knock), 'knocked', 'filing' (in they come)
  const next = () => { const f = line.shift(); if (f) f(); return !!f; }, later = (f, ms) => { clearTimeout(timer); timer = setTimeout(f, ms); };
  const knock = () => { gate = 'ajar'; if (line.length) { gate = 'knocked'; next(); later(knock, 10000); } };
  const shut = r => { const a = (r.headers.get('retry-after') || '').trim(), s = /^\\d+$/.test(a) ? +a : (Date.parse(a) - Date.now()) / 1000, w = s > 0 ? Math.min(s, 300) : PAUSE[Math.min(shuts, 4)]; shuts++; turn++; gate = 'shut'; go.refused = true; D.wait = '1'; later(knock, w * 1000 + 300); };
  const file = () => { if (gate !== 'filing') { gate = 'filing'; still = 0; delete D.wait; } still = free === 8 ? still + 1 : 0; for (free = 8; free && next(); free--); if (still > 10) { gate = ''; shuts = 0; } else later(file, 200); };
  const queue = signal => { if (gate === 'ajar') { gate = 'knocked'; later(knock, 10000); return; } if (gate === 'filing' && free) { free--; return; } return new Promise((ok, no) => { line.push(ok); if (signal) signal.addEventListener('abort', () => { const i = line.indexOf(ok); if (i >= 0) line.splice(i, 1); no(new DOMException('stopped', 'AbortError')); }); }); };
  const go = async (k, url, o = {}) => { for (let again = false; ; again = true) { if (gate) await queue(o.signal); const mine = turn; let r;
    try { r = await send(k, url, again ? { ...o, cache: 'reload' } : o); } catch (e) { if (gate === 'knocked' && mine === turn) later(knock, 1000); throw e; }
    if (r.status !== 429 && r.status !== 503) { if (gate === 'knocked' && mine === turn) file(); return r; }
    if (r.body) r.body.cancel().catch(() => {}); if (mine === turn) shut(r); } };
  const send = async (k, url, o) => { const { signal, ...rest } = o, omit = k !== 0 && k !== 4; if (k < 2) return fetch(url, { ...o, credentials: omit ? 'omit' : 'same-origin' });
    const { port, on } = await frame(KIND[k]), id = ++ids; return new Promise((ok, no) => { let out; const body = new ReadableStream({ start(c) { out = c; } }), lose = e => { delete on[id]; no(e); try { out.error(e); } catch (x) { /* it's over already */ } };
      on[id] = ([, what, v, type]) => { if (what === 'head') ok(new Response(body, { status: v, headers: type ? { 'content-type': type } : {} })); else if (what === 'part') out.enqueue(v); else if (what === 'end') { delete on[id]; out.close(); } else lose(new TypeError('lost ' + url)); };
      if (signal) signal.addEventListener('abort', () => { if (on[id]) { port.postMessage([id]); lose(new DOMException('stopped', 'AbortError')); } }); port.postMessage([id, new URL(url, document.baseURI).href, { ...rest, credentials: omit ? 'omit' : 'same-origin' }]); }); };
  // The road for the next try of a file: the one that won, then those it hasn't been on, the ones that crawled last.
  const order = () => { const w = +(D.road || 0), all = KIND.map((_, k) => k).filter(k => k !== w); return [w, ...all.filter(k => !bad.has(k)), ...all.filter(k => bad.has(k))]; };
  return Object.assign(go, { bad, waiting: () => !!gate, count: KIND.length, next: used => { const l = order(); return l.find(k => !used.includes(k)) ?? l[used.length % l.length]; } }); })()`;
// The program: start on road 0. If it would take much longer, try the next road alongside for a
// second. Clearly faster: that's our road now. No faster: it crawls as well, on to the next. And if
// the first gets slower for it, the line is the limit and not the road: then we leave it alone.
const FETCH = size => `(async main => { const d = document.documentElement, put = o => document.body.append(Object.assign(document.createElement('script'), o)), now = () => performance.now(), SIZE = ${size}, roads = window.hbRoad = ${ROADS};
  const pull = (n, road) => { const s = { n: 0, road, t: now(), at: now(), log: [], stop: new AbortController() }; s.text = (async () => { const r = await roads(road, 'code.json' + (n ? '?again=' + n : ''), { signal: s.stop.signal }), parts = []; if (!r.ok) throw r.status; const b = r.body.getReader();
    for (;;) { const c = await b.read(); if (c.done) break; s.n += c.value.length; s.at = now(); s.first = s.first || s.at; parts.push(c.value); } const t = JSON.parse(await new Blob(parts).text()); d.dataset.road = road; roads.speed = s.n / Math.max(1, s.at - s.t); return t; })(); return s; };
  // The wear on the lettering is a mask, and the style sheet asks for it by itself. If that one request fails, Safari doesn't try again, and
  // without its mask a word isn't drawn at all: the title had no name. The page's first line asks for the same file (hbArt), so we hear of it:
  // from then on the letters are clean, and we go and get the wear ourselves.
  const lettering = (window.hbArt || []).map((p, i) => { const set = v => d.style.setProperty('--art' + i, v); let on = false;
    const go = (n = 0) => roads(+d.dataset.road || 0, p.getAttribute('src'), n ? { cache: 'reload' } : {}).then(r => { if (!r.ok) throw r.status; return r.blob(); }).then(b => { const q = new Image(); q.src = URL.createObjectURL(b); return q.decode().then(() => set('url(' + q.src + ')')); }).catch(() => { if (n < 5) setTimeout(go, 500 * (n + 1), n + 1); });
    const lost = () => { if (on || p.naturalWidth) return; on = true; set('linear-gradient(#000,#000)'); go(); }; if (p.complete) lost(); else p.onerror = lost; return lost; });
  let code;
  if (HTMLScriptElement.supports && HTMLScriptElement.supports('importmap')) { d.dataset.fetching = '1';
    code = await new Promise(done => { const live = new Set(), T0 = now(), nav = performance.getEntriesByType('navigation')[0]; let begun = T0, asked = 0, k = 0, test = null, line = 0, wait = 0;
      const end = c => { clearInterval(w); for (const s of live) s.stop.abort(); done(c); }, drop = (s, bad) => { live.delete(s); if (bad) roads.bad.add(s.road); s.stop.abort(); if (test && (test.s === s || test.old === s)) test = null; };
      const ask = () => { for (let i = 0; i < roads.count && [...live].some(s => s.road === k % roads.count); i++) k++; const s = pull(asked++, k++ % roads.count); live.add(s); s.text.then(end, () => { if (live.has(s)) { drop(s, true); wait = now() + (asked < 2 ? 0 : 200 * asked); look(); } }); return s; };
      const rate = (s, T) => { const l = s.log.filter(q => q[0] >= T - 1500); return l.length > 1 && T - l[0][0] > 400 ? (s.n - l[0][1]) / (T - l[0][0]) : s.first ? s.n / Math.max(200, T - s.first) : 0; };   // bytes a millisecond
      const look = () => { const T = now(); if (roads.waiting()) { if (test && !test.old.n) drop(test.s); for (const s of live) if (s.n) s.log.push([T, s.n]); else { s.t = s.at = T; s.log = []; } if (test) test.n = test.old.n; begun = T; return; } for (const s of [...live]) { s.log.push([T, s.n]); if (T - s.at > 6000) drop(s, true); }
        if (!live.size) { if (T < wait) return; if (asked >= 16) return end(null); ask(); return; }
        if (test) { const { s, old } = test; if (!test.from && s.first) test.from = [s.first, old.n]; if (test.from ? T - test.from[0] < 1000 : T - s.t < 3000) return;
          const [t, n] = test.from || [s.t, test.n], x = s.n, y = old.n - n, span = T - t; if (x > 2 * y && x) drop(old, true); else if (x < 1.3 * y || !x || x < 100 * span) { if (test.was && y / span < .7 * test.was) line = T; drop(s, !line); } test = null; return look(); }
        if (live.size > 1 || asked >= roads.count || (line && T - line < 15000)) return; const [s] = live; if (s.n >= SIZE) return; const r = rate(s, T), left = r ? (SIZE - s.n) / r : Infinity, page = nav ? (nav.responseEnd || T) - nav.responseStart : 0;
        if (asked > 1 ? left > 3000 : left > 1500 && T - begun > (page > 700 ? 300 : 2000)) test = { old: s, n: s.n, was: r, s: ask() }; };
      const w = setInterval(look, 200); ask(); });
    delete d.dataset.fetching; }
  if (!code) return put({ type: 'module', src: main });
  // The first road crawls, or the server refused us? Then what the style sheet asked for isn't here either.
  if (+d.dataset.road || roads.refused) lettering.forEach(f => f());
  const imports = {}; for (const k in code) imports['hb/' + k] = URL.createObjectURL(new Blob([code[k], '\\n//# sourceURL=hb/' + k], { type: 'text/javascript' }));
  put({ type: 'importmap', textContent: JSON.stringify({ imports }) }); put({ type: 'module', textContent: 'import ' + JSON.stringify('hb/' + main) }); })`;

// old: the folder of the release before, if it's to be packed along.
export function pack(old) {
  const PARTS = ['src', 'art', 'sound', 'vendor', 'style.css'], SKIP = /(^|\/)\.|_preview\.|\.(md|map|psd|wav|py)$/i;
  const files = d => (statSync(d).isDirectory() ? readdirSync(d).sort().flatMap(n => files(join(d, n))) : [d]), all = PARTS.flatMap(p => files(join(root, p))).filter(f => !SKIP.test(relative(root, f)));
  const h = createHash('sha256'); for (const f of [...all, join(root, 'index.html'), fileURLToPath(import.meta.url)]) h.update(relative(root, f)).update(readFileSync(f));
  const id = h.digest('hex').slice(0, 10), base = `g/${id}/`; let bytes = 0; const site = new Map();
  for (const f of all) { const b = readFileSync(f); site.set(base + relative(root, f), b); bytes += b.length; }
  if (old && existsSync(join(old, 'g'))) for (const d of readdirSync(join(old, 'g'))) if (d !== id) for (const f of files(join(old, 'g', d))) site.set(relative(old, f), readFileSync(f));
  const page = readFileSync(join(root, 'index.html'), 'utf8'), n = page.split('<head>').length - 1; if (n !== 1) throw new Error('index.html: no single <head>');
  const code = {}, name = (f, to) => 'hb' + new URL(to, 'http://x/' + f).pathname;
  for (const f of all.map(f => relative(root, f)).filter(f => /^(src|vendor)\/.*\.js$/.test(f))) code[f] = readFileSync(join(root, f), 'utf8')
    .replace(/(\bfrom\s*|\bimport\s*\(?\s*)(['"])(\.\.?\/[^'"\n]+\.js)\2/g, (_, a, q, to) => a + q + name(f, to) + q)
    .replace(/\bimport\((\w+)\)/g, (_, v) => `import('hb' + new URL(${v}, 'http://x/${f}').pathname)`);
  for (const [f, c] of Object.entries(code)) for (const [, , k] of c.matchAll(/(\bfrom\s*|\bimport\s*\(?\s*)['"]hb\/([^'"]+)['"]/g)) if (!code[k]) throw new Error(`${f} imports ${k}, which isn't there`);
  const packed = JSON.stringify(code); site.set(base + 'code.json', Buffer.from(packed));
  if (!page.includes('<link rel="stylesheet" href="style.css">')) throw new Error('index.html: style.css not where we expect it');   // inline: a style sheet that gets stuck holds up everything after it
  if (!page.includes('<script type="module" src="src/main.js"></script>')) throw new Error('index.html: main.js not where we expect it');
  // In the page itself: the three fonts (11 KB; the game waits for them, and on a crawling road that takes seconds)
  // and the style sheets. The pictures in those get a variable each, so that another road can bring them.
  const ART = [], css = f => readFileSync(join(root, f), 'utf8').replace(/url\((art\/[^)]+\.woff)\)/g, (_, u) => `url(data:font/woff;base64,${readFileSync(join(root, u)).toString('base64')})`).replace(/url\((art\/[^)]+\.webp)\)/g, (u, f) => { if (!ART.includes(f)) ART.push(f); return `var(--art${ART.indexOf(f)},${u})`; });
  const sheets = page.replace(/<link rel="preload" href="[^"]+\.woff"[^>]*>/g, '').replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, f) => `<style>\n${css(f)}</style>`);
  site.set('index.html', Buffer.from(sheets.replace('<head>', `<head><base href="${base}"><script>window.hbArt=${JSON.stringify(ART)}.map(u=>{const i=new Image();i.crossOrigin='anonymous';i.src=u;return i})</script>`).replace('<script type="module" src="src/main.js"></script>', () => `<script data-release="${id}">\n${FETCH(Buffer.byteLength(packed))}\n('src/main.js');\n</script>`)));
  if (existsSync(join(root, 'art/ui/share.jpg'))) site.set('share.jpg', readFileSync(join(root, 'art/ui/share.jpg')));
  site.set('404.html', Buffer.from('<!doctype html><meta charset="utf-8"><title>HULLBREAKER</title><meta http-equiv="refresh" content="0;url=/">'));
  site.set('release.json', Buffer.from(JSON.stringify({ id, files: all.length, bytes }) + '\n'));
  return { site, base, said: `release ${id}: ${all.length} files, ${(bytes / 1e6).toFixed(1)} MB` };
}
