// The guns in a person's hands, where tools/guns.mjs has them bolted to a bench: things that
// fly, somebody on the next ledge, the soft spot of something big; late thumbs, drifting aim.
// 'kept' is what is left of a gun when the aim is bad: near 100% it finds its own way.
// Then the seconds it takes to clear a few real ones.   node tools/range.mjs [key...]
import { Run, DT } from '../src/sim/run.js';
import { Level } from '../src/levels/kit.js';
import { GUNS } from '../src/sim/guns/index.js';
import { Rng } from '../src/core/math.js';
const only = process.argv.slice(2);
const KEYS = only.length ? only : ['R', 'A', 'S', 'B', 'RR', 'AA', 'SS', 'BB', 'RA', 'RS', 'RB', 'AS', 'AB', 'SB'];
const pull = { AA: t => t % 1.13 < .98 };
// lag s, aim error rad (it drifts), ways: only so many directions
const WHO = { perfect: { lag: 0, aim: 0 }, average: { lag: .28, aim: .08 }, sloppy: { lag: .38, aim: .2 }, keys: { lag: .2, aim: 0, ways: 8 } };
function range(key, o = {}) {
  const L = new Level('range', { title: 'RANGE', theme: 'leg', gait: 0, start: { x: 10, y: 0 } }); L.adapts = false;
  const f = L.face(70, 0); f.ledge(-1, 70, 0, 0, { look: 'plate' }); o.build?.(f);
  const run = new Run(L, { cells: [...key], from: o.from, seed: o.seed || 5 }); run.god = true; return run;
}
const dummy = (run, x, y, o) => run.addFoe('part', x, y, { hp: 1e9, w: 1.2, h: 1.6, touch: 0, onHit() {}, ...o });
// aim at the nearest thing that counts, as `who` would
function play(run, key, secs, who, each, done) {
  const W = WHO[who], rng = new Rng(77), q = []; let off = 0, sum = 0, t = 0; const per = new Map();
  const g = () => Math.sqrt(-2 * Math.log(1 - rng.next())) * Math.cos(6.283 * rng.next());
  for (let n = 0; n < secs * 120; n++) {
    t = n * DT; each?.(run, t); const e = run.eye(); let b = null, bd = 1e9;
    for (const f of run.foes) { if (f.dead || f.dull || f.ghost) continue; const d = Math.hypot(f.x - e.x, f.y + f.h / 2 - e.y) - (f === run.mark ? 1.5 : 0); if (d < bd && run.sees(e.x, e.y, f.x, f.y + f.h / 2)) { bd = d; b = f; } }
    run.mark = b; // People lead what moves, by most of their own delay; and keep at a spot where somebody just vanished.
    const v = b && b === run.was?.b ? { x: (b.x - run.was.x) / DT, y: (b.y - run.was.y) / DT } : { x: 0, y: 0 }; if (b) { const s = run.sm ||= { x: 0, y: 0 }; s.x += (v.x - s.x) * DT * 8; s.y += (v.y - s.y) * DT * 8; run.was = { b, x: b.x, y: b.y }; run.lastA = t; }
    let a = b ? Math.atan2(b.y + run.sm.y * W.lag * .8 + b.h / 2 - e.y, b.x + run.sm.x * W.lag * .8 - e.x) : null; if (a !== null) run.keep = a; else if (t - (run.lastA ?? -9) < 1.5) a = run.keep; if (W.aim) off += -off * DT / .5 + W.aim * Math.sqrt(2 * DT / .5) * g();
    if (a !== null) { a += off; if (W.ways) a = Math.round(a / (Math.PI * 2 / W.ways)) * (Math.PI * 2 / W.ways); } q.push(a); const u = q.length > W.lag / DT ? q.shift() : null;
    if (u !== null) run.hold = u; run.step({ x: 0, y: 0, fire: u !== null && (pull[key] ? pull[key](t) : true), aim: { x: Math.cos(run.hold ?? 0), y: Math.sin(run.hold ?? 0) } });
    for (const ev of run.events) if (ev.type === 'hit' && !ev.f.dull) sum += ev.dmg; run.events.length = 0;
    if (done?.(run)) { t += DT; break; }
  }
  return { sum, t, dps: sum / secs };
}
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const S = {
  still: (k, w) => { const r = range(k); dummy(r, 18, .4); return play(r, k, 10, w).dps; },
  far: (k, w) => { const r = range(k); dummy(r, 24, 4); return play(r, k, 10, w).dps; },
  // three in the air, never still
  fly: (k, w) => mean([1, 2, 3].map(s => { const r = range(k, { seed: s }), l = [0, 1, 2].map(i => dummy(r, 18, 6, { w: 1.25, h: 1.25, i })); return play(r, k, 10, w, (_, t) => l.forEach(f => { const a = t * 1.9 + f.i * 2.1 + s; f.x = 18 + Math.cos(a) * 3.4; f.y = 6 + Math.sin(a * 1.31) * 2.2; })).dps; })),
  // somebody pacing on the next ledge up, a solid one: only seen near its edge
  ledge: (k, w) => mean([1, 2].map(s => { const r = range(k, { seed: s, build: f => f.block(16, 3.2, 26, 4.2) }), f = dummy(r, 18, 4.2, { w: 1, h: 1.2 }); return play(r, k, 12, w, (_, t) => { const u = (t * 2.6 + s * 3) % 12; f.x = 16.6 + (u < 6 ? u : 12 - u); }).dps; })),
  // a thin deck, seen through from below
  deck: (k, w) => mean([1, 2].map(s => { const r = range(k, { seed: s, build: f => f.ledge(15, 26, 4.5) }), f = dummy(r, 18, 4.5, { w: 1, h: 1.2 }); return play(r, k, 12, w, (_, t) => { const u = (t * 2.6 + s * 3) % 14; f.x = 16.5 + (u < 7 ? u : 14 - u); }).dps; })),
  // the soft spot of something big that sways, with armour either side
  boss: (k, w) => mean([1, 2].map(s => { const r = range(k, { seed: s }), f = dummy(r, 21, 6, { w: 2.2, h: 2.2, weak: true }), A = [-1, 1].map(i => dummy(r, 21, 6, { w: 2.6, h: 3.4, dull: true, i })); return play(r, k, 12, w, (_, t) => { const x = 20 + Math.sin(t * .9 + s) * 4, y = 6 + Math.sin(t * 1.4 + s) * 1.8; f.x = x; f.y = y; for (const q of A) { q.x = x + q.i * 2.7; q.y = y - .6; } }).dps; })),
};
// Real ones: seconds until all are dead
const wave = list => (k, w) => mean([...Array(8)].map((_, s) => { const r = range(k, { seed: s + 1, build: f => { f.ledge(15, 24, 4.4); f.block(20, 4.4, 21, 5); } }); for (const [n, x, y] of list) r.addFoe(n, x, y, {}); return play(r, k, 25, w, null, q => q.foes.every(f => f.dead)).t; }));
const T = { ywings: wave([['ywing', 17, 8], ['ywing', 19, 9], ['ywing', 15, 9]]), mites: wave([['mite', 17, 4.4], ['mite', 19, 4.4], ['mite', 22, 4.4], ['mite', 18, 0]]), hound: wave([['hound', 22, 4.4]]), mast: wave([['mast', 22.6, 4.4]]) };
const pad = (s, n) => String(s).padEnd(n), num = v => (v < 25 && v % 1 ? v.toFixed(1) : String(Math.round(v))).padStart(7);
console.log(pad('damage a second,', 18) + ['still 8m', 'far 14m', 'flyers', 'ledge', 'deck', 'boss'].map(s => s.padStart(9)).join('') + '  |  aim: ' + ['perfect', 'sloppy', '8 ways', 'kept'].map(s => s.padStart(8)).join('') + '  | seconds: ' + Object.keys(T).map(s => s.padStart(8)).join(''));
for (const k of KEYS) {
  const row = Object.values(S).map(f => num(f(k, 'average')).padStart(9)).join(''), b = ['perfect', 'sloppy', 'keys'].map(w => mean([S.still(k, w), S.fly(k, w), S.boss(k, w)]));
  console.log(pad(k.padEnd(3) + GUNS[k].name, 18) + row + '  |       ' + b.map(v => num(v).padStart(8)).join('') + (Math.round(b[1] / b[0] * 100) + '%').padStart(8) + '  |          ' + Object.values(T).map(f => f(k, 'average').toFixed(1).padStart(8)).join(''));
}
