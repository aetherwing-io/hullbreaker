// The same level with the same seed must play out exactly the same, also the
// second time in one process. Every test we have leans on this.
//   node tools/same.mjs [seconds] [seed] [level,level]
import { play } from './bot.mjs';
import { ORDER } from '../src/levels/index.js';
const sec = +(process.argv[2] || 40), seed = +(process.argv[3] || 1); let bad = 0;
const rec = id => { const a = []; play(id, { seed, skill: .85, time: sec, on(e, run, t) { a.push(`${t.toFixed(3)}s ${e.type} ${run.p.x.toFixed(4)},${run.p.y.toFixed(4)} foes ${run.foes.length} bolts ${run.bolts.length}`); } }); return a; };
for (const id of process.argv[4]?.split(',') || ORDER) {
  const A = rec(id), B = rec(id), k = A.length === B.length ? A.findIndex((v, i) => v !== B[i]) : Math.max(0, A.findIndex((v, i) => v !== B[i]));
  if (k >= 0) { bad++; console.log(`${id}: two runs of seed ${seed} differ at ${A[k]}  /  ${B[k]}`); } else console.log(`${id}: identical, ${A.length} events in ${sec} s`);
}
process.exit(bad ? 1 : 0);
