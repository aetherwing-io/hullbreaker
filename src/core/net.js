// Files that get stuck on their way. A browser waits for ever for an answer that never
// comes, and one such file would be enough to keep the title from showing. So when nothing
// at all has arrived for a while, whatever is still missing is asked for a second time,
// alongside. Nothing is ever cancelled: on a slow line the first one may still win.
const QUIET = [4000, 6000, 10000, 20000, 40000], waiting = new Set();
let last = 0, clock = 0;
const came = () => { last = performance.now(); };
function look() {
  const quiet = performance.now() - last;
  for (const w of waiting) if (w.n < QUIET.length && quiet > QUIET[w.n] && performance.now() - w.t > QUIET[w.n]) { w.n++; w.t = performance.now(); w.ask(w.n); }
  if (!waiting.size) { clearInterval(clock); clock = 0; }
}

// ask(url) promises the thing itself. Its first copy to arrive wins; it fails when all have.
function first(url, ask) {
  return new Promise((done, fail) => {
    let open = 0, over = false;
    const w = { n: 0, t: performance.now(), ask: n => { open++; ask(n ? url + '?again=' + n : url).then(v => { came(); if (!over) { over = true; waiting.delete(w); done(v); } }, e => {
      came(); open--; if (over) return; if (!e.gone && w.n < QUIET.length) { w.n++; setTimeout(() => over || w.ask(w.n), 400 * w.n); open++; setTimeout(() => open--, 400 * w.n); } else if (open <= 0) { over = true; waiting.delete(w); fail(e); } }); } };
    if (!waiting.size) came();
    waiting.add(w); clock ||= setInterval(look, 1000); w.ask(0);
  });
}

// There are two roads to the server (see tools/site.mjs): a request without credentials gets a
// connection of its own. We start on the one that was faster, and ask again on the other.
const road = (u, n) => fetch(u, { priority: u.startsWith('sound/') ? 'low' : 'auto', credentials: (+(globalThis.document?.documentElement.dataset.road || 0) + n) % 2 ? 'omit' : 'same-origin' });
const nth = u => +(u.match(/again=(\d+)/)?.[1] || 0);

export const get = (url, as = 'json') => first(url, async u => { const r = await road(u, nth(u)); if (!r.ok) throw Object.assign(new Error(r.status + ' ' + url), { gone: r.status === 404 }); return r[as](); });

// An image that is really there, or null.
const image = src => new Promise((done, fail) => { const i = new Image(); i.onload = () => done(i); i.onerror = () => fail(new Error(src)); i.src = src; });
export const picture = url => first(url, async u => {
  const n = nth(u); if (!n && !+(document.documentElement.dataset.road || 0)) return image(u);
  const r = await road(u, n); if (!r.ok) throw Object.assign(new Error(r.status + ' ' + url), { gone: r.status === 404 });
  const o = URL.createObjectURL(await r.blob()); try { return await image(o); } finally { URL.revokeObjectURL(o); }
}).catch(() => null);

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
