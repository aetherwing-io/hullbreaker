// Whatever can be shot down gives way to every gun: stand close, hold the trigger. Some guns seek, hover or skip and never
// touched a wall, and whoever came with one of those was stuck. Each kind of wall, each gun, from up to four sides.
//   node tools/walls.mjs [level,level]
import { Run, DT } from '../src/sim/run.js';
import { LEVELS, ORDER } from '../src/levels/index.js';
const GUNS = ['R', 'A', 'S', 'B', 'RR', 'AA', 'SS', 'BB', 'RA', 'RS', 'RB', 'AS', 'AB', 'SB'], LONG = 12; let bad = 0;
for (const id of process.argv[2]?.split(',') || ORDER) {
  const kinds = new Map(); LEVELS[id]().blocks.forEach((b, i) => { if (b.hp > 0 && b.hp < 1e6) kinds.set([b.look, b.hp, (b.x1 - b.x0).toFixed(0), (b.y1 - b.y0).toFixed(0)].join(), kinds.get([b.look, b.hp, (b.x1 - b.x0).toFixed(0), (b.y1 - b.y0).toFixed(0)].join()) ?? i); });
  const slow = [], never = [];
  for (const i of kinds.values()) { let rivets = 0; for (const g of GUNS) {
    let best = Infinity, b;
    for (const side of ['left', 'right', 'below', 'above']) {
      const L = LEVELS[id](), run = new Run(L, { seed: 3, cells: [...g], from: L.start }); run.god = true; run.level.waves = []; run.director.waves = []; b = run.T.blocks[i];
      const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, x = side === 'left' ? b.x0 - 1.4 : side === 'right' ? b.x1 + 1.4 : cx, y = side === 'below' ? b.y0 - 2.8 : side === 'above' ? b.y1 + .4 : cy - 1.2; if (run.T.solid(x, y + .9)) continue;
      let t = 0; for (let k = 0; t < Math.min(best, LONG) && b.live; k++, t += DT) { Object.assign(run.p, { x, y, vx: 0, vy: 0 }); run.foes = []; run.over = null; run.stop = 0; run.step({ x: 0, y: 0, fire: g !== 'AA' || k % 150 < 140, aim: { x: cx - x, y: cy - y - 1.2 } }); run.events.length = 0; }
      if (!b.live) best = Math.min(best, t); if (best < 5) break;
    }
    // Nobody shoots at a thing for 4 s that shows no dent: he takes it for a wall and turns back (a newcomer in ITCH, 25 Dec).
    if (g === 'R') rivets = best; const late = 1.2 + 1.5 * rivets, what = `${b.look || 'block'} at ${b.x0.toFixed(0)},${b.y0.toFixed(0)} with ${g}`;
    if (best === Infinity) never.push(what); else { slow.push(best); if (best > late) never.push(`${what}: ${best.toFixed(1)} s, and rivets take ${rivets.toFixed(1)}`); }
  } }
  bad += never.length; console.log(`${id.padEnd(7)} ${kinds.size} kinds, slowest ${slow.length ? Math.max(...slow).toFixed(1) + ' s' : '-'}`); for (const n of never) console.log('  TOO LONG or never: ' + n);
}
process.exit(bad ? 1 : 0);
