// Does the sim run? Holds right, jumps, fires, and prints where it got to.
import { Run, DT } from '../src/sim/run.js';
import { LEVELS } from '../src/levels/index.js';
const run = new Run(LEVELS[process.argv[2] || 'itch'](), { seed: 3 });
const t0 = performance.now(); let n = 0; const seen = {};
for (let k = 0; k < 120 * 40; k++) {
  const u = k * DT;
  run.step({ x: 1, y: Math.sin(u * 2) > .7 ? 1 : 0, jump: (u % .8) < .3, fire: true, dash: false, purge: false });
  for (const e of run.events) seen[e.type] = (seen[e.type] || 0) + 1;
  run.events.length = 0; n++;
}
console.log({ x: run.p.x.toFixed(1), y: run.p.y.toFixed(1), st: run.p.st, hp: run.p.hp, kills: run.kills, heat: run.heat.toFixed(2), ms: (performance.now() - t0).toFixed(0), n });
console.log(seen);
