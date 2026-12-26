// Every painting has a half in art/*/half: shown first while the full one loads, and for good
// on a tablet. Repaint one, forget the other, and RIG starts out in pieces. This finds it.
//   node tools/halves.mjs      mend with: python3 studio/tex/tools/half.py
import { chromium } from './browser.mjs'; import { own } from './own.mjs';
import { readdirSync, existsSync } from 'node:fs'; import { join, dirname } from 'node:path'; import { fileURLToPath } from 'node:url';
const art = join(dirname(fileURLToPath(import.meta.url)), '..', 'art'), all = ['tex', 'sky', 'ending', 'menu', 'sprites'].flatMap(d => readdirSync(join(art, d)).filter(f => f.endsWith('.webp')).map(f => [d, f])), none = all.filter(([d, f]) => !existsSync(join(art, d, 'half', f))), two = all.filter(x => !none.includes(x));
if (!chromium) { console.log('no browser here, halves not compared'); process.exit(0); }
const { port, srv } = await own(), b = await chromium.launch({ channel: 'chrome', headless: true }); let far = [];
try {
  const p = await b.newPage(); await p.goto(`http://127.0.0.1:${port}/art/sprites/rig.json`);
  far = await p.evaluate(async two => {
    const small = async url => { const i = await createImageBitmap(await (await fetch(url)).blob(), { resizeWidth: 128, resizeHeight: 128, resizeQuality: 'high' }), g = new OffscreenCanvas(128, 128).getContext('2d'); g.fillStyle = '#777'; g.fillRect(0, 0, 128, 128); g.drawImage(i, 0, 0); return g.getImageData(0, 0, 128, 128).data; };
    const out = [], q = [...two], lane = async () => { for (let x; (x = q.pop()); ) { const [a, h] = await Promise.all([small(`/art/${x[0]}/${x[1]}`), small(`/art/${x[0]}/half/${x[1]}`)]); let d = 0; for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - h[i]); out.push([x.join('/'), d / a.length / 2.55 * 4 / 3]); } };
    await Promise.all([lane(), lane(), lane(), lane()]); return out.sort((a, b) => b[1] - a[1]);
  }, two);
} finally { await b.close(); srv.kill(); }
const old = far.filter(x => x[1] > 3); console.log(`${far.length} halves, furthest off: ${far.slice(0, 3).map(([n, d]) => n + ' ' + d.toFixed(1) + '%').join(', ')}`);
for (const [n, d] of old) console.log(`OLD HALF ${n}: ${d.toFixed(1)}% off`); for (const x of none) console.log('NO HALF ' + x.join('/')); process.exit(old.length + none.length ? 1 : 0);
