// Won means won: from then on nobody steers him. RIG used to run past the exit and slide about in his victory pose, as long as
// somebody held a key. Here the same climb is won several times over, to the very same step, and then goes on: once with nobody
// at the controls, once with everything held, twice with somebody hammering. He has to be in the same place at every step.
//   node tools/won.mjs [level,level]      a bot climbs each level first; tools/full.mjs --won does it along the way
import { fileURLToPath } from 'node:url';
import { Run, DT } from '../src/sim/run.js';
import { warm } from '../src/sim/brain.js';
import { Rng } from '../src/core/math.js';
import { LEVELS, ORDER } from '../src/levels/index.js';

// From here on he's on his own. SEPSIS and SHOCK are never "won": there it's the shot at the ear, and the last leap.
const free = run => run.won || !!run.level.off || !!run.ending;
// The last life of a climb once more: how it began, and every input since.
function again(id, { god, ...life }, tape) {
  const run = new Run(LEVELS[id](), { ...life, flags: structuredClone(life.flags) }); run.god = god; warm(run);
  for (const i of tape) { if (free(run)) break; while (run.stop > 0) run.step({}); run.step({ x: 0, y: 0, ...structuredClone(i) }); run.events.length = 0; } return run;
}
const hammer = seed => { const r = new Rng(seed), i = {}; let t = 0; return () => { if (--t < 0) { t = r.int(2, 14); for (const k of ['jump', 'fire', 'dash', 'purge']) i[k] = r.chance(.5); i.x = r.int(-1, 1); i.y = r.int(-1, 1); const a = r.range(0, 6.28); i.aim = r.chance(.5) ? { x: Math.cos(a), y: Math.sin(a) } : null; } return { ...i }; }; };
const HANDS = { 'everything held': () => () => ({ x: 1, y: 1, jump: true, fire: true, dash: true, purge: true, aim: { x: -1, y: 0 } }), 'left and down held': () => () => ({ x: -1, y: -1, fire: true }), 'keys hammered': () => hammer(5), 'keys hammered otherwise': () => hammer(77) };
const LONG = 8;   // seconds: the page shows the results after nine, wherever he is

// What's wrong with how he leaves, or nothing. r: what play() gave back, with { tape: true }.
export function won(id, r) {
  const still = again(id, r.life, r.tape), E = still.level.exit || {}, bad = [], way = []; if (!free(still)) return [`${id}: replayed, it isn't won at all`];
  let film = !still.won, played = !!still.ending; let gone = null, pose = null, slid = 0, end = null;
  for (let k = 0; k < (LONG + 1) / DT && end === null; k++) {
    still.step({}); still.events.length = 0; const p = still.p, o = still.out, t = k * DT; way.push([p.x, p.y, p.z || 0]); if (film) { played ||= !!still.ending; if (t > LONG) end = t; continue; }
    if (o?.gone && gone === null) { gone = t; const at = `${p.x.toFixed(1)},${p.y.toFixed(1)}`, near = (a, b) => Math.abs(a - b) < .6;
      if (o.how === 'past' && !near(p.x, E.to)) bad.push(`should walk on to ${E.to} and stops at ${at}`); if ((o.how === 'door' && !(o.st === 'in' && o.k >= 1)) || (o.how === 'lift' && o.st !== 'ride')) bad.push(`never gets into the ${o.how}, he's at ${at}`); if (o.how === 'leap' && o.st !== 'air') bad.push(`never leaps, he's at ${at}`); }
    if (o?.pose && !o.gone && o.how !== 'lift') { pose ??= p.x; slid = p.x - pose; }
    if (o?.done) end = t;
  }
  if (film && !played) bad.push(`nobody steers him any more, and after ${LONG} s there's still no film`);
  if (Math.abs(slid) > .01) bad.push(`slides ${slid.toFixed(2)} m in his pose`);
  if (!still.out && !film) bad.push('won, and nothing takes him out of the level'); else if (end === null) bad.push(`still there after ${LONG} s, at ${way.at(-1).slice(0, 2).map(v => v.toFixed(1))}`);
  for (const [who, make] of Object.entries(HANDS)) { const run = again(id, r.life, r.tape), hand = make(); for (let k = 0; k < way.length; k++) { run.step({ x: 0, y: 0, ...hand() }); run.events.length = 0; const p = run.p, w = way[k]; if (p.x !== w[0] || p.y !== w[1] || (p.z || 0) !== w[2]) { bad.push(`${who}: ${((k + 1) * DT).toFixed(2)} s after winning he's at ${p.x.toFixed(2)},${p.y.toFixed(2)}, without input at ${w[0].toFixed(2)},${w[1].toFixed(2)}`); break; } } }
  return Object.assign([...new Set(bad)].map(b => `${id}: ${b}`), { how: film ? 'film' : still.out?.how || 'pose', took: end });
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { play } = await import('./bot.mjs'); let no = 0;
  for (const id of process.argv[2]?.split(',') || ORDER) { const r = play(id, { seed: 8, human: 'average', skill: .85, time: 600, tape: true }); if (!r.won) { no++; console.log(`${id}: not won, stopped at ${r.end.x},${r.end.y}`); continue; } const b = won(id, r); no += b.length; console.log(b.length ? b.map(q => 'WRONG ' + q).join('\n') : `${id.padEnd(7)} ${b.how}, out after ${b.took?.toFixed(1)} s, the same whatever is pressed`); }
  process.exit(no ? 1 : 0);
}
