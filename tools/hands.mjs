// His hands are his own. In a boss fight nobody loses the controls for more than .3 s, unless he's been hit, is being held, or
// it's over. Killer T once took them for 2.4 s, only to move the camera: no bot minded, a person did.
// Two things are measured, in every fight there is:
//   deaf    what he presses doesn't arrive at all. The input knows whether anybody has read it
//   stuck   it arrives, and he doesn't move: now and then the bot lets go, and somebody goes left, right, left, and taps jump. Whoever
//           stands at a wall can go the other way, so walls needn't be known (some bosses hold him back themselves)
//   node tools/hands.mjs [level,level] [--v]
import { Run, DT } from '../src/sim/run.js';
import { BOSSES } from '../src/sim/bosses/index.js';
import { LEVELS, ORDER } from '../src/levels/index.js';
import { warm } from '../src/sim/brain.js';
import { Human } from './bot.mjs';
const av = process.argv.slice(2), V = av.includes('--v'), only = av.find(a => !a.startsWith('--'))?.split(','), MOST = .3, LONG = 170, EVERY = 2.6, FOR = .9, bad = [], fought = new Set();
// Where the fights are: the levels say so themselves, by name or by what a wave does. One is started by its level (SEPSIS, Killer T).
const starts = w => w.boss || /startBoss\('(\w+)'/.exec(String(w.do || ''))?.[1], off = (p, [x0, y0, x1, y1]) => Math.hypot(Math.max(x0 - p.x, 0, p.x - x1), Math.max(y0 - p.y, 0, p.y - y1));
const FIGHTS = Object.keys(LEVELS).filter(id => (only ? only.includes(id) : ORDER.includes(id) || LEVELS[id]().waves.some(w => w.boss === 'grip'))).flatMap(id => { const L = LEVELS[id]();
  const l = L.waves.filter(w => starts(w) && w.box).map(w => { const i = L.points.reduce((b, p, k) => (off(p, w.box) <= off(L.points[b], w.box) ? k : b), 0); return { id, k: starts(w), from: { ...L.points[i], i: i - 1 } }; }); if (id === 'sepsis') l.push({ id, k: 'killer', from: { x: 226, y: 123.2, i: -1 } }); return l.filter((f, n) => l.findIndex(q => q.k === f.k && q.from.x === f.from.x) === n); });
// Whoever has him, or whatever has just happened: these may.
const may = run => (run.won || run.ending || run.level.off || run.over ? 'it is over' : run.p.st === 'down' || run.p.st === 'recover' ? 'he fell' : run.p.hurtT > 0 ? 'he was hit' : run.p.caught ? 'he is being held' : run.arrival ? 'he is just arriving' : !run.boss || run.boss.done ? 'no fight' : run.boss.cup?.on ? 'two hands have him' : run.taken && run.boss.hp <= 0 ? 'the film at the end' : run.stop > 0 && run.boss.hp <= 0 ? 'the last blow' : '');
function fight({ id, k, from }, seed, cells, human) {
  const run = new Run(LEVELS[id](), { seed, from, cells, flags: {} }); run.god = true; warm(run); const bot = new Human(run, { seed, human, skill: .8 }); let began = 0, deaf = 0, stuck = 0, held = {}, w = null, t = 0; const worst = { deaf: [0], stuck: [0] }, phases = new Set(); let end = 'cut off';
  const tell = (what, n) => { if (n * DT > worst[what][0]) worst[what] = [n * DT, `${what} for ${(n * DT).toFixed(2)} s at ${run.p.x.toFixed(0)},${run.p.y.toFixed(0)}, ${(run.time - began).toFixed(1)} s into it, ${run.boss?.phase !== undefined ? 'phase ' + run.boss.phase + ', ' : ''}he is ${run.p.st}${run.boss?.f?.st ? ', it does ' + run.boss.f.st : ''}`]; };
  for (; t < LONG + 25 && !run.won && !run.ending; t += DT) {   // real time: a freeze-frame costs him just as much
    if (run.boss && !began) { began = run.time || DT; fought.add(run.boss.k); } if (!began && t > 25 || began && run.time - began > LONG) break; if (began && !run.boss && run.time - began > 3) { end = 'to its end'; break; }
    const since = began ? run.time - began : 0, on = began && since % EVERY < FOR, age = since % EVERY, way = Math.floor(age / .2) % 2 ? -1 : 1, frozen = run.stop > 0; let read = false;
    const i = frozen ? {} : on ? { x: way, y: 0, jump: age > .1 && age < .3, fire: false, dash: false, purge: false, aim: { x: way, y: 0 } } : { x: 0, y: 0, jump: false, ...bot.think(run) }, jump = !!i.jump; Object.defineProperty(i, 'jump', { get() { read = true; return jump; }, enumerable: true });
    const last = frozen && may(run); run.step(i); run.events.length = 0; if (run.over) return null; const why = last || may(run); if (run.boss) phases.add(run.boss.phase ?? run.boss.st ?? ''); if (why) { held[why] = (held[why] || 0) + DT; deaf = stuck = 0; continue; } if (!began) continue;
    deaf = read ? 0 : deaf + 1; if (!read) tell('deaf', deaf);
    const p = run.p; stuck = on && p.on && (frozen || Math.abs(p.vx) < .5) ? stuck + 1 : 0; if (stuck) tell('stuck', stuck);
  }
  return { began, t, worst, held, phases, end: run.won || run.ending ? 'to its end' : end };
}
for (const F of FIGHTS) for (const [seed, cells, human] of [[1, ['B', 'B'], 'average'], [2, ['R', 'S'], 'expert']]) {
  const t0 = performance.now(), r = fight(F, seed, cells, human), name = `${F.id.padEnd(7)}${F.k.padEnd(11)}`; if (!r?.began) { if (V) console.log(`${name} ${r ? 'no fight' : 'over at once'} from ${F.from.x.toFixed(0)},${F.from.y.toFixed(0)}`); continue; }
  if (V) console.log(`${name} ${r.t.toFixed(0).padStart(3)} s, deaf ${r.worst.deaf[0].toFixed(2)}, stuck ${r.worst.stuck[0].toFixed(2)}   allowed: ${Object.entries(r.held).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', ')}; ${r.end}, phases: ${[...r.phases].join(' ')} (${((performance.now() - t0) / 1000).toFixed(1)} s)`);
  for (const q of Object.values(r.worst)) if (q[0] > MOST) bad.push(`${F.id} ${F.k}: ${q[1]} (seed ${seed}, ${human})`);
}
if (!only) for (const k in BOSSES) if (!fought.has(k)) bad.push(`${k}: nobody has fought it, so nobody knows`);
for (const b of bad) console.log('TAKEN ' + b); console.log(`${fought.size} bosses, ${bad.length ? bad.length + ' times' : 'nowhere'} the controls are gone for more than ${MOST} s`); process.exit(bad.length ? 1 : 0);
