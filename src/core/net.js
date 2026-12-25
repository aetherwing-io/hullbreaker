// Files that get stuck on their way. A browser waits for ever for an answer that never
// comes, and one such file would be enough to keep the title from showing. So when nothing
// at all has arrived for a while, whatever is still missing is asked for a second time,
// alongside. Nothing is ever cancelled: on a slow line the first one may still win.
//
// Some connections crawl for as long as they live. The packed page (see tools/site.mjs) knows
// several roads to the server, each a connection of its own, and which one was fast: hbRoad. We
// travel on that one. When no road brings more than a trickle, far less than the program came with,
// what's missing is asked for on the next. Unpacked there are two: with and without credentials.
const QUIET = [4000, 6000, 10000, 20000, 40000], TRICKLE = 40, waiting = new Set(), now = () => performance.now();   // TRICKLE: KB a second
const roads = globalThis.hbRoad, page = globalThis.document?.documentElement.dataset || {}, got = Array(8).fill(0);   // bytes, by road
let last = 0, clock = 0, seen = [];
const came = () => { last = now(); };
const crawls = T => {
  seen.push([T, [...got]]); while (seen.length > 1 && T - seen[1][0] >= 2900) seen.shift();
  const [t, was] = seen[0]; return T - t >= 2900 && Math.max(0, ...got.map((n, k) => n - was[k])) / (T - t) < Math.min(TRICKLE, (roads?.speed ?? 1e9) / 5);
};
function look() {
  const T = now(); if (roads?.waiting()) { last = T; seen = []; for (const w of waiting) w.t = T; return; }   // the server asked us to wait: see tools/site.mjs
  const quiet = T - last, crawl = crawls(T), most = roads?.count > 3 ? QUIET.length : 1;
  for (const w of waiting) if (w.n < QUIET.length && quiet > QUIET[w.n] && T - w.t > QUIET[w.n] || w.n < most && crawl && T - w.t > 3500) { w.n++; w.t = T; w.ask(w.n); }
  if (!waiting.size) { clearInterval(clock); clock = 0; }
}

// ask(url, road) promises the thing itself. Its first copy to arrive wins, and if that was a later
// try, everything after it takes the same road; it fails when all have.
function first(url, ask) {
  return new Promise((done, fail) => {
    let open = 0, over = false; const used = [], way = n => { const k = roads ? roads.next(used) : (+(page.road || 0) + n) % 2; used.push(k); return k; };
    const w = { n: 0, t: now(), ask: n => { const k = way(n); open++; ask(n ? url + '?again=' + n : url, k).then(v => { came(); if (!over) { over = true; waiting.delete(w); if (n) page.road = k; done(v); } }, e => {
      came(); open--; if (over) return; if (!e.gone && w.n < QUIET.length) { w.n++; setTimeout(() => over || w.ask(w.n), 400 * w.n); open++; setTimeout(() => open--, 400 * w.n); } else if (open <= 0) { over = true; waiting.delete(w); fail(e); } }); } };
    if (!waiting.size) { came(); seen = []; }
    waiting.add(w); clock ||= setInterval(look, 1000); w.ask(0);
  });
}

// One file by one road, counted as it comes in.
async function load(u, k, as) {
  const o = { priority: u.startsWith('sound/') ? 'low' : 'auto' }, r = await (roads ? roads(k, u, o) : fetch(u, { ...o, credentials: k ? 'omit' : 'same-origin' }));
  if (!r.ok) throw Object.assign(new Error(r.status + ' ' + u), { gone: r.status === 404 }); if (!r.body?.getReader) return r[as]();
  const b = r.body.getReader(), parts = []; for (;;) { const c = await b.read(); if (c.done) break; got[k] += c.value.length; came(); parts.push(c.value); }
  return new Response(new Blob(parts, { type: r.headers.get('content-type') || '' }))[as]();
}
export const get = (url, as = 'json') => first(url, (u, k) => load(u, k, as));

// An image that is really there, or null.
const image = src => new Promise((done, fail) => { const i = new Image(); i.onload = () => done(i); i.onerror = () => fail(new Error(src)); i.src = src; });
export const picture = url => first(url, async (u, k) => { const o = URL.createObjectURL(await load(u, k, 'blob')); try { return await image(o); } finally { URL.revokeObjectURL(o); } }).catch(() => null);

// The same for the graphics card: unpacked away from the main thread and already the right way
// up, so handing it over is a plain copy. An <img> is unpacked the moment it is handed over,
// which costs a big one two or three frames. Older browsers ignore flipY: we try it once.
const FLAT = { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
const flips = (async () => {
  try {
    const c = document.createElement('canvas'); c.width = 1; c.height = 2; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#f00'; g.fillRect(0, 0, 1, 1); g.fillStyle = '#00f'; g.fillRect(0, 1, 1, 1);
    const b = await createImageBitmap(await new Promise(r => c.toBlob(r)), FLAT); g.drawImage(b, 0, 0); return g.getImageData(0, 0, 1, 1).data[2] > 200;
  } catch { return false; }
})();
export const bitmap = async url => {
  if (!await flips) return picture(url);
  try { return await createImageBitmap(await get(url, 'blob'), FLAT); } catch { return picture(url); }
};
