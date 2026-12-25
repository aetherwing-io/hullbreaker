// RIG never runs on the spot: whatever is lower than half a metre is a step, and he walks up it
// without jumping. Lets him run both ways on every floor and block of every level, and looks for
// a third of a second without moving while nothing knee-high or taller stands in his way.
//   node tools/steps.mjs [level,level]
import { Run } from '../src/sim/run.js';
import { LEVELS, ORDER } from '../src/levels/index.js';
let bad = 0; const list = process.argv[2]?.split(',') || [...new Set([...ORDER, 'nausea', 'chills'])].filter(l => LEVELS[l]);
for (const id of list) {
  // from: he's standing there already, not on his way in.
  const L = LEVELS[id](), r = new Run(L, { seed: 1, from: L.start }); r.god = true; for (const w of r.director.waves || []) w.done = true; r.level.waves = []; r.step({}); const T = r.T, clean = { ...r.p }, end = Math.max(...T.floors.map(f => f.x1), ...T.blocks.map(b => b.x1)); let n = 0; const stuck = new Map();
  for (const o of [...T.floors, ...T.blocks]) { if (o.live === false || o.mv || o.driven || o.hp || o.loose || o.frost) continue; const w = o.x1 - o.x0; if (w < 1) continue;
    for (const s of [-1, 1]) for (const at of w > 8 ? [.1, .5, .9] : [.5]) {
      const x = o.x0 + w * at, g = T.ground(x, (o.y1 ?? o.y0) + .6, .02); if (!g || g.o !== o || T.solid(x, g.y + .3) || T.solid(x, g.y + 1.5)) continue;
      const p = r.p; for (const k in p) if (!(k in clean)) delete p[k]; Object.assign(p, clean, { x, y: g.y, vx: 0, vy: 0, on: o, st: 'ground', hurtT: 0 }); r.over = null; r.boss = null; n++; let still = 0, px = x;
      for (let k = 0; k < 200; k++) {
        r.step({ x: s, y: 0 }); r.stop = 0; r.foes = []; r.bolts = []; r.events.length = 0; r.over = null; r.boss = null; const q = r.p; if (!q.on || q.st !== 'ground') break;
        const front = q.x + s * (q.hw + .12), tall = [.62, .9, 1.2, 1.6].some(h => T.solid(front, q.y + h)); still = Math.abs(q.x - px) < .004 && !tall && !(q.on.mv || q.on.driven) ? still + 1 : 0; px = q.x;
        if (still > 40 && (s < 0 ? q.x > 1 : q.x < end - 2.5)) {   // the ends of the level hold him, as they should
          stuck.set(`${q.x.toFixed(1)},${q.y.toFixed(1)}`, s > 0 ? 'right' : 'left'); break; }
      } } }
  if (stuck.size) bad++; console.log(id.padEnd(7), `${n} runs, ${stuck.size} places where he runs on the spot`, [...stuck].slice(0, 6).map(([a, d]) => a + ' to the ' + d).join('; '));
}
process.exit(bad ? 1 : 0);
