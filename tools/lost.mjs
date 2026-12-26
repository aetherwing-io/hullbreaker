// What if a file doesn't come the first time? A server refuses or cuts off on purpose, and every picture and sound the game asked for
// has to be there in the end, without the player doing anything. And the name on the title: its wear is a mask the style sheet asks for,
// and without it Safari's engine draws no letters. The packed game, in Chrome and Safari's engine.
//   node tools/lost.mjs [folder] [level]     about three minutes. folder: another copy of the game
import { createServer } from 'node:http'; import { extname, join, resolve, dirname } from 'node:path'; import { pathToFileURL, fileURLToPath } from 'node:url';
const T = process.argv[2] ? resolve(process.argv[2]) : join(dirname(fileURLToPath(import.meta.url)), '..'), level = process.argv[3] || 'sepsis', at = p => import(pathToFileURL(join(T, 'tools', p)).href);
const { pack } = await at('pack.mjs'), { launch, within } = await at('fast.mjs'), site = pack().site, short = f => f.replace(/^g\/[^/]+\//, '');
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.m4a': 'audio/mp4', '.svg': 'image/svg+xml', '.woff': 'font/woff', '.woff2': 'font/woff2' };
// ill(file, how often it was asked for before): 503 or 500 to refuse, 'cut' to hang up in the middle, nothing to answer properly.
async function serve(ill) {
  const log = new Map(), t0 = Date.now(), srv = createServer((q, r) => {
    const f = decodeURIComponent(new URL(q.url, 'http://x').pathname).slice(1) || 'index.html', b = site.get(f), k = short(f), seen = log.get(k) || []; log.set(k, seen);
    const how = b ? ill(k, seen.length) : 404; seen.push([how || 200, ((Date.now() - t0) / 1000).toFixed(1)]);
    if (how > 0) { r.writeHead(how, { 'content-type': 'text/html', 'access-control-allow-origin': '*' }); return r.end('no'); }
    r.writeHead(200, { 'content-type': TYPE[extname(f)] || 'application/octet-stream', 'content-length': b.length, 'cache-control': 'max-age=600', 'access-control-allow-origin': '*' });
    if (how === 'cut') { r.write(b.subarray(0, b.length >> 1)); setTimeout(() => r.destroy(), 30); } else r.end(b);
  });
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok)); return { url: `http://127.0.0.1:${srv.address().port}/`, log, close: () => { srv.close(); srv.closeAllConnections?.(); } };
}
const once = (what, how) => (f, n) => what(f) && !n && how, art = f => /^art\/.*\.webp$/.test(f), noise = f => /^sound\/.*\.m4a$/.test(f), one = 'art/tex/plate_dark.webp';
const CASES = [
  ['nothing goes wrong', () => 0],
  ['one picture refused once with 503, as after publishing v2.4.0', once(f => f === one, 503)],
  ['one picture refused three times with 500', (f, n) => f === one && n < 3 && 500],
  ['one sound refused once with 503', (() => { let hit; return (f, n) => { if (!hit && noise(f)) hit = f; return f === hit && !n && 503; }; })()],
  ['every picture and every sound cut off in the middle, once', once(f => art(f) || noise(f), 'cut')],
];
const wear = 'art/ui/worn.webp', NAME = [['nothing goes wrong', () => 0, 1], ['its wear refused once with 503', once(f => f === wear, 503)], ['its wear refused once with 500', once(f => f === wear, 500)], ['its wear cut off once', once(f => f === wear, 'cut')], ['its wear never comes', f => f === wear && 500, 0, true]];
let bad = 0;
for (const e of ['chromium', 'webkit']) { const b = await launch(e);
  for (const [name, ill] of CASES) { const s = await serve(ill), x = await b.newContext({ viewport: { width: 960, height: 540 } }), p = await x.newPage(), said = new Set(), t = Date.now(); p.on('pageerror', q => said.add('error: ' + q.message.slice(0, 160))); p.on('console', m => { if (/missing art|^art|^sound:/.test(m.text())) said.add(m.text().slice(0, 160)); });
    let up = 0, end = []; try { await within(150, name, (async () => {
      await p.goto(`${s.url}?level=${level}`, { waitUntil: 'commit' }); await p.waitForFunction(() => document.documentElement?.dataset.ready === '1', null, { timeout: 90000 }); up = (Date.now() - t) / 1000;
      // Until nothing is outstanding and nobody has asked for anything for a while.
      for (let still = 0, n = -1; still < 14 && Date.now() - t < 120000;) { await p.waitForTimeout(500); const m = [...s.log.values()].reduce((a, l) => a + l.length, 0); still = m === n ? still + 1 : 0; n = m; }
    })()); } catch (q) { said.add(q.message.split('\n')[0].slice(0, 160)); }
    end = [...s.log].filter(([f, l]) => (art(f) || noise(f)) && !l.some(q => q[0] === 200)); const hurt = [...s.log].filter(([f, l]) => l.some(q => q[0] !== 200 && q[0] !== 404));
    const wall = await p.evaluate(() => { const m = HB.view.mats.m.plate_dark, i = m?.map?.image; return !m?.map ? 'no such material' : i?.width === 4 ? 'bare' : 'painted'; }).catch(q => q.message.slice(0, 80));
    const ok = up && !end.length && !said.size && wall === 'painted'; if (!ok) bad++;
    const wait = hurt.map(([, l]) => (l.find(q => q[0] === 200)?.[1] ?? Infinity) - l[0][1]).sort((a, c) => c - a);
    console.log(`${ok ? 'ok ' : 'BAD'} ${e}: ${name}. Up after ${up.toFixed(1)} s, ${hurt.length} files hurt${hurt.length ? `, the slowest there ${wait[0].toFixed(1)} s later` : ''}; the wall: ${wall}${ok ? '' : '\n    ' + JSON.stringify({ never: end.slice(0, 6).map(([f, l]) => f + ' ' + l.map(q => q.join('@')).join(' ')), said: [...said].slice(0, 6) })}`);
    if (process.env.SHOW) for (const [f, l] of hurt.slice(0, 4)) console.log('    ', f, l.map(q => q.join(' at ')).join(', ')); await x.close(); s.close(); }
  // The name: how much of its box is lettering, and is it worn? asks: how often the file may be asked for when all is well.
  for (const [name, ill, asks, never] of NAME) { const s = await serve(ill), x = await b.newContext({ viewport: { width: 1280, height: 720 } }), p = await x.newPage(); let part = -1, worn = '', n = 0;
    try { await within(60, name, (async () => { await p.goto(s.url, { waitUntil: 'commit' }); await p.waitForFunction(() => document.documentElement?.dataset.ready === '1' && HB.ui.state === 'title', null, { timeout: 40000 }); await p.waitForTimeout(3000); const png = (await p.locator('#title h1').screenshot()).toString('base64');
      part = await p.evaluate(async d => { const i = new Image(); i.src = 'data:image/png;base64,' + d; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const q = g.getImageData(0, 0, c.width, c.height).data; let k = 0; for (let j = 0; j < q.length; j += 4) if (q[j] > 200 && q[j + 1] > 190 && q[j + 2] > 160) k++; return k / (q.length / 4); }, png);
      worn = await p.evaluate(() => (document.documentElement.style.getPropertyValue('--art0') || 'as in the style sheet').slice(0, 15)); })()); } catch (q) { worn = q.message.split('\n')[0].slice(0, 120); }
    n = (s.log.get(wear) || []).length; const ok = part > .3 && (!asks || n === asks) && (never ? worn.startsWith('linear') : asks ? worn.startsWith('as in') : worn.startsWith('url(blob')); if (!ok) bad++;
    console.log(`${ok ? 'ok ' : 'BAD'} ${e}: the name on the title, ${name}: ${(part * 100).toFixed(0)} % of its box is lettering, its wear: ${worn}, asked for ${n} times`); await x.close(); s.close(); }
  await Promise.race([b.close(), new Promise(ok => setTimeout(ok, 5000))]); }
console.log(bad ? `${bad} BAD` : 'all ok'); process.exit(bad ? 1 : 0);
