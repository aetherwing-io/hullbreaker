// The same level with the same seed and the same presses must play out exactly the same, also the second time in one
// process. Every test we have leans on this, and every mark from a playtest.
//   node tools/same.mjs [seconds] [seed] [level,level]
// The bot thinks once; the second time what it pressed is pressed again. Thinking is most of the work, and it isn't what's
// asked here. Only the first level on the list is thought through twice, so that the bot stays repeatable too.
// Every step is compared, to the last bit: RIG, the dice, every enemy, bolt and shot, and whatever moves.
// And twice a second it looks for a number that isn't one (NaN), in everything the running game holds. It's the same in
// both runs, and no simulation test minds it, but the picture breaks on it, and only in some levels (hb-d05).
import { play, Bot } from './bot.mjs';
import { Run } from '../src/sim/run.js';
import { ORDER } from '../src/levels/index.js';
const [sec = 40, seed = 1, list] = process.argv.slice(2), ids = list?.split(',') || ORDER; let bad = 0;
const step = Run.prototype.step, think = Bot.prototype.think, sum = l => { let a = 0; for (const o of l) a = a * 1.0000001 + (o.x || 0) + (o.y || 0) * 3 + (o.hp || 0) * 7; return a; };
// Every place in there that holds NaN. The level and its floors are left out: they're big, and whatever moves is summed up in each step anyway.
const holes = run => { const out = new Set(), seen = new WeakSet([run, run.level, run.T, run.path].filter(Boolean)); const look = (o, path, deep) => { if (!o || typeof o !== 'object' || seen.has(o) || deep > 5 || ArrayBuffer.isView(o)) return; seen.add(o);
  for (const k in o) { const v = o[k]; if (v !== v) out.add(path + '.' + k); else if (v && typeof v === 'object') look(v, Array.isArray(o) ? path + (v.k ? ' ' + v.k : '') : path + '.' + k, deep + 1); } };
  for (const k in run) if (run[k] !== run[k]) out.add(k); else look(run[k], k === 'p' ? 'RIG' : k, 0); return out; };
// Known, and waiting for its repair: [level, where, backlog number]. When it's gone, this says so. Then take it out.
const KNOWN = [['chills', /^sheet\.\w\.usual\.\d$/, 'hb-hnwn']];
const rec = (id, pressed) => {
  const steps = [], inputs = [], nan = new Map(), copy = i => ({ ...i, ...(i.aim && { aim: { ...i.aim } }) }); let k = 0;
  Run.prototype.step = function (i, ...a) { const r = step.call(this, i, ...a), p = this.p, T = this.T; let m = 0; for (const o of T.movers) m += o.px + o.py * 3; for (const o of T.driven.floors) m += o.x0 + o.y0 * 3; steps.push(this.time, p.x, p.y, p.vx + p.vy * 3, this.rng.s, this.foes.length + this.bolts.length * 1000, sum(this.foes), sum(this.bolts) + sum(this.shots), m);
    if (!pressed && this.frame % 60 === 0) for (const h of m !== m ? [...holes(this), 'something that moves'] : holes(this)) if (!nan.has(h)) nan.set(h, this.time); return r; };
  Bot.prototype.think = function (run) { if (pressed) return copy(pressed[k++] || {}); const i = think.call(this, run); inputs.push(copy(i)); return i; };
  try { play(id, { seed: +seed, skill: .85, time: +sec }); } finally { Run.prototype.step = step; Bot.prototype.think = think; }
  return { steps, inputs, nan };
};
const WHAT = ['the clock', 'where RIG is', 'where RIG is', 'how fast RIG is', 'the dice', 'how many enemies and bolts', 'an enemy', 'a bolt or a shot', 'something that moves'], W = WHAT.length;
for (const id of ids) {
  const twice = id === ids[0], A = rec(id), B = rec(id, twice ? null : A.inputs), n = Math.max(A.steps.length, B.steps.length); let k = 0; while (k < n && Object.is(A.steps[k], B.steps[k])) k++;
  for (const [l, where, no] of KNOWN) if (l === id) { const n = [...A.nan.keys()].filter(h => where.test(h)); if (!n.length) console.log(`no longer needed in KNOWN: ${id} (${no})`); for (const h of n) A.nan.delete(h); }
  if (A.nan.size) { bad++; console.log(`${id}: NOT A NUMBER: ${[...A.nan].slice(0, 5).map(([h, t]) => `${h} from ${t.toFixed(1)}s`).join(', ')}`); }
  if (k < n) { bad++; const s = Math.floor(k / W) * W; console.log(`${id}: two runs of seed ${seed} differ at ${(A.steps[s] ?? B.steps[s])?.toFixed(3)}s in ${WHAT[k % W]}, RIG at ${A.steps[s + 1]?.toFixed(2)},${A.steps[s + 2]?.toFixed(2)}${twice ? '' : ', with the same presses'}`); }
  else console.log(`${id}: identical, ${A.steps.length / W} steps in ${sec} s${twice ? ', thought through twice' : ''}`);
}
process.exit(bad ? 1 : 0);
