// The whole game in one sitting: all four levels in order, no cheats, carrying
// guns, heat and everything the titan remembers from one level to the next.
//   node tools/full.mjs --seed 1 [--human average --skill .85 --time 600]
import { play } from './bot.mjs';
import { ORDER } from '../src/levels/index.js';
import { DIAGNOSIS } from '../src/sim/run.js';
const F = {}; process.argv.slice(2).forEach((a, i, v) => { if (a.startsWith('--')) F[a.slice(2)] = v[i + 1]; });
const seed = +(F.seed || 1); let keep = { seed }, all = 0, dead = 0, ok = true;
for (const id of ORDER) {
  const r = play(id, { ...keep, skill: +(F.skill || .85), human: F.human === true ? 'average' : F.human, time: +(F.time || 600) }), n = r.run; all += r.time; dead += r.deaths.length;
  console.log(`${id.padEnd(7)}${r.won ? 'won ' : 'LOST'} ${String(r.time).padStart(6)}s  deaths ${String(r.deaths.length).padStart(2)}  hits ${String(Object.values(r.hits).reduce((a, b) => a + b, 0)).padStart(3)}  leaves with ${n.cells.join('') || '-'}  ${DIAGNOSIS[n.diagnosis]}  score ${n.score}${r.won ? '' : `  stopped at ${r.end.x},${r.end.y}`}`);
  if (!r.won) { ok = false; break; }
  keep = { cells: n.cells, score: n.score, flags: n.flags, heat: n.heat * .6, seed: (n.rng.s % 997) + 1 };
}
console.log(ok ? `THE WHOLE GAME, seed ${seed}: ${Math.floor(all / 60)} min ${Math.round(all % 60)} s, ${dead} deaths` : `seed ${seed}: not finished`); process.exit(ok ? 0 : 1);
