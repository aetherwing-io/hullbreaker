// The whole game in one sitting: all levels in order, no cheats, carrying
// guns, heat and everything the titan remembers from one level to the next.
//   node tools/full.mjs --seed 1 [--human average --skill .85 --time 600] [--saves] [--won] [--level fever]
// It takes under a minute; the minutes it prints are the player's. --saves also prints, for each level, the save
// he'd have had before its last boss (tools/ready.mjs goes on from those in the browser). --level: only that one.
// --won looks at how he leaves each level: nobody may steer him any more, and he has to get where he's going (tools/won.mjs).
import { play } from './bot.mjs';
import { ORDER } from '../src/levels/index.js';
import { DIAGNOSIS } from '../src/sim/run.js';
import { won } from './won.mjs';
const F = {}; process.argv.slice(2).forEach((a, i, v) => { if (a.startsWith('--')) F[a.slice(2)] = v[i + 1]; });
const seed = +(F.seed || 1); let keep = { seed }, all = 0, dead = 0, ok = true, at = null; const SAVES = process.argv.includes('--saves'), WON = process.argv.includes('--won'); let odd = 0;
for (const id of F.level ? [F.level] : ORDER) {
  const r = play(id, { ...keep, skill: +(F.skill || .85), human: F.human === true ? 'average' : F.human, time: +(F.time || 600), tape: WON, on: SAVES && ((e, run) => { if (e.type === 'boss' || id === 'shock' && e.type === 'checkpoint') at = JSON.stringify({ level: id, from: run.checkpoint, cells: run.cells, score: run.score, flags: run.flags, seed: (run.rng.s % 997) + 1, heat: 0 }); }) }), n = r.run; all += r.time; dead += r.deaths.length;
  console.log(`${id.padEnd(7)}${r.won ? 'won ' : 'LOST'} ${String(r.time).padStart(6)}s  deaths ${String(r.deaths.length).padStart(2)}  hits ${String(Object.values(r.hits).reduce((a, b) => a + b, 0)).padStart(3)}  leaves with ${n.cells.join('') || '-'}  ${DIAGNOSIS[n.diagnosis]}  score ${n.score}${r.won ? '' : `  stopped at ${r.end.x},${r.end.y}`}`);
  if (at) console.log('SAVE ' + at); at = null;
  if (!r.won) { ok = false; break; }
  if (WON) for (const w of won(id, r)) { odd++; console.log('WRONG ' + w); }
  keep = { ...(id === 'sepsis' && { hp: Math.max(3, n.p.hp) }), cells: n.cells, score: n.score, flags: n.flags, heat: n.heat * .6, seed: (n.rng.s % 997) + 1 };
}
if (F.level) process.exit(ok && !odd ? 0 : 1);
console.log(ok ? `THE WHOLE GAME, seed ${seed}: ${Math.floor(all / 60)} min ${Math.round(all % 60)} s, ${dead} deaths` : `seed ${seed}: not finished`); process.exit(ok && !odd ? 0 : 1);
