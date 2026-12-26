// Does anything jump? Takes every picture of a stretch of the game, a bot at the controls, and lays each on the one before it:
// where two in a row differ far more than their neighbours do, something appeared, vanished or skipped. A cut is one too, so look
// at what it names; anything you didn't put there is a fault. Fades that start too late and veils that blink are found this way,
// and nobody sees them in a film. The game's clock is ours, so it says nothing about how smoothly a machine runs it.
//   node tools/jumps.mjs <folder> <level> [--at 436,262] [--seconds 10] [--fps 30] [--webkit] [--w 960 --h 540]
//   node tools/jumps.mjs <folder> end [--webkit]      SHOCK from its last checkpoint, the end, the morning, the menu
// CSS runs in real time and the game doesn't: words may fade faster in these pictures than they do for a player.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { visit, speed, launch, serve, press } from './fast.mjs';
import { pack } from './pack.mjs';
import { LEVELS } from '../src/levels/index.js';
const F = {}, pos = [], av = process.argv.slice(2); for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) F[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith('--') ? av[++i] : true; else pos.push(av[i]);
const [dir, what] = pos; if (!dir || !what) { console.log('node tools/jumps.mjs <folder> <level, or end> [--at x,y] [--seconds 10] [--fps 30] [--webkit]'); process.exit(2); }
const end = what === 'end', fps = +(F.fps || (end ? 15 : 30)), w = +(F.w || 960), h = +(F.h || 540), most = Math.round((end ? 100 : +(F.seconds || 10)) * fps); mkdirSync(dir, { recursive: true });
let save; if (end) { const P = LEVELS.shock().points, i = P.length - 1; save = { v: 3, at: 'shock', here: 'shock', done: false, past: {}, best: {}, taught: {}, heard: {}, news: 15, set: { sfx: 1, music: .8, voice: 1 }, climb: { level: 'shock', from: { x: P[i].x, y: P[i].y, i }, cells: ['R', 'S'], score: 540000, flags: {}, seed: 8, heat: 0, tally: { id: 'shock', time: 58, hits: 1, kills: 0, deaths: 0, chain: 0, base: 520000 } } }; }
const site = await serve(pack().site), b = await launch(F.webkit ? 'webkit' : 'chrome'), log = [];
try {
  const p = await visit(b, site.url, { w, h, ...(end ? { save } : { query: `?level=${what}&god${F.at ? '&at=' + F.at : ''}` }) }); await speed(p, { seed: 8, every: 1 }); if (end) { await press(p); await p.evaluate(() => FAST.leave()); }
  const table = await (await b.newContext()).newPage(); await table.evaluate(() => { window.lay = async s => { const m = await createImageBitmap(await (await fetch('data:image/jpeg;base64,' + s)).blob()), c = new OffscreenCanvas(240, 135), g = c.getContext('2d'); g.drawImage(m, 0, 0, 240, 135); const d = g.getImageData(0, 0, 240, 135).data, l = window.last; window.last = d; if (!l) return 0; let n = 0; for (let i = 0; i < d.length; i++) if (i % 4 < 3) n += Math.abs(d[i] - l[i]); return n / (240 * 135 * 3); }; });
  let after = 0; for (let k = 0; k < most; k++) {
    await p.evaluate(dt => FAST.until('time', dt, 60, false), 1 / fps); const s = await p.evaluate(() => { const r = HB.run, c = HB.view.cam; return { level: r.level.id, time: +r.time.toFixed(2), end: r.ending ? +r.ending.t.toFixed(2) : null, st: r.p.st, x: +r.p.x.toFixed(1), y: +r.p.y.toFixed(1), view: +c.view.toFixed(1), ui: HB.ui.state }; });
    const f = `${String(k).padStart(4, '0')}.jpg`, pic = await p.screenshot({ path: join(dir, f), type: 'jpeg', quality: 82 }); log.push({ f, ...s, d: await table.evaluate(q => lay(q), pic.toString('base64')) }); if (end && s.ui === 'title' && ++after > fps * 2) break;
  }
  const mid = a => a.sort((x, y) => x - y)[a.length >> 1]; let n = 0; console.log(`${log.length} pictures in ${dir}, ${fps} a second; usual change ${mid(log.slice(1).map(q => q.d)).toFixed(1)}`);
  for (let i = 1; i < log.length; i++) { const near = mid(log.slice(Math.max(1, i - 4), i).concat(log.slice(i + 1, i + 5)).map(q => q.d)) + .4, a = log[i - 1], q = log[i]; if (q.d > 3 && q.d > 4 * near) { n++; console.log(`  ${a.f} > ${q.f}: ${q.d.toFixed(0)}, around it ${near.toFixed(1)}   ${q.level} ${q.end === null ? `after ${q.time} s` : `ending at ${q.end}`}, RIG ${a.st} > ${q.st} at ${q.x},${q.y}, view ${a.view} > ${q.view}, ${a.ui} > ${q.ui}`); } }
  console.log(n ? `${n} to look at` : 'nothing jumps'); if (p.bad.size) console.log('the page complains:', [...p.bad].join(' | '));
} finally { writeFileSync(join(dir, 'log.json'), JSON.stringify(log)); await b.close(); site.close(); }
