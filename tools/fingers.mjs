// A boss's body isn't a road: whoever flies past or into something steep that a boss moves is never lifted onto it. (v2.3.2: the
// Hand's fingers count as floors, and a rule against falling through snatched him out of a jump, in ITCH's fight
// by up to .9 m in one step. hb-c90)
// No bot: the boss fights somebody who stands there, and twice a second RIG's own physics throws a copy of him at every steep piece.
//   node tools/fingers.mjs [arena,arena] [--v]
import { pathToFileURL } from 'node:url'; import { existsSync } from 'node:fs'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url';
const av = process.argv.slice(2), V = av.includes('--v'), root = process.env.GAME || join(dirname(fileURLToPath(import.meta.url)), '..'), at = f => import(pathToFileURL(join(root, f)).href);
const { Run, DT } = await at('src/sim/run.js'), { stepPlayer } = await at('src/sim/player.js'), { LEVELS } = await at('src/levels/index.js'), S = 1 / 60, SEC = 45;
let bad = 0; for (const id of av.find(a => !a.startsWith('--'))?.split(',') || ['hand', 'hands']) {
  const run = new Run(LEVELS[id](), { seed: 1 }), T = run.T; run.god = true; let throws = 0, caught = 0, worst = 0, first = null; const seen = new Set();
  for (let n = 0; n < SEC / DT; n++) {
    const x = run.p.x; run.step(n * DT < 8 ? { x: 1, y: 0, jump: n % 90 < 30 } : { x: Math.sin(n / 200) > 0 ? .5 : -.5, y: 0 }); run.events.length = 0; if (run.stop) run.stop = 0; if (n % 60) continue;
    for (const f of T.driven.floors) { const w = f.x1 - f.x0, k = (f.y1 - f.y0) / (w || 1e-6); if (!f.live || f.plate || Math.abs(k) < 1.2 || !(Math.abs(w) > .05) || !Number.isFinite(k)) continue; seen.add(f.id);
      for (const s of [1, -1]) for (const u of [.25, .5, .75]) for (const vy of [21, 14]) {   // from either side, low, middle and high, just off the ground and near the top of a jump
        const from = s > 0 ? Math.min(f.x0, f.x1) + f.px - .5 : Math.max(f.x0, f.x1) + f.px + .5, y = Math.min(f.y0, f.y1) + f.py + Math.abs(f.y1 - f.y0) * u; if (T.solid(from, y + .3) || T.solid(from, y + 1.5)) continue;
        const p = { ...run.p, x: from, y, vx: s * 11, vy, on: null, st: 'air', wall: 0, wallO: null, holdO: null, drop: null, dropO: null, dropT: 0, coyote: 0, buffer: 0, dashT: 0, dive: false, slide: 0, caught: null, hurtT: 0, lock: .5, held: { jump: true }, safe: { ...run.p.safe } };
        const fake = { dream: true, foes: [], sees() { return false; }, T, path: run.path, p, kill: -1e9, emit() {}, hurt() {}, rng: run.rng, tide: null }; throws++;
        for (let i = 0; i < 12; i++) { const y0 = p.y, v = p.vy; if (v < 8.5) break; stepPlayer(fake, { x: s, y: 0, jump: true }, S); const up = p.y - y0 - v * S; if (p.on === f) {   // so fast on his way up nothing may be under his feet. Slower than 7 a boot may still find a ledge, and falling he may land: old, and meant to be
          caught++; if (up > worst) worst = up; first ||= `${run.time.toFixed(1)} s, at ${p.x.toFixed(1)},${p.y.toFixed(1)}`; break; } if (p.on || p.st !== 'air') break; }
      } }
  }
  if (!throws) { console.log(`${id}: NOTHING STEEP MOVED, nothing tested`); bad++; } else if (caught) bad++;
  console.log(`${id}: ${seen.size} steep pieces, ${throws} throws, ${caught ? `CAUGHT ${caught} times, lifted by up to ${worst.toFixed(2)} m, first ${first}` : 'never caught'}`);
}
process.exit(bad ? 1 : 0);
