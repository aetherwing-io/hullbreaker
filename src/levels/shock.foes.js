import '../sim/foes/index.js';   // first: flee.js and the list of creatures need each other, and only this way round does it work
import { cast, fetch, late, hug, hound, stream, can, nerves, line, peg, slip } from '../sim/foes/flee.js';

// Who runs with you in SHOCK. The road is in shock.js; this only puts people on it. Everything
// hangs on the road's own edges and spires, so whoever moves those moves them too.
// The rule: one at a time, one big gesture, read in half a second at full speed, beside the way
// or above it, never in it. Nobody attacks. Everybody has his own trouble.
//   the crown   one of Killer T's bad copies: everything he does, half a second late
//   the neck    a hound that can't decide about a gap, and stays with you from there on;
//               a bulwark who trusts a spire
//   the spine   a lodger rolls past in its can, and then all the mites
//               at its end Y-wings on a washing line, across the gap where nothing weighs anything.
//               One lets go, and remembers that it can fly
//   the ribs    a mast that loses its nerve; and the can again, on the breath
//   the shell   the hound rides down on the plate, nose in the wind
//   the tail    the hound again, at the last gap of all
const AHEAD = 46;   // how far off somebody is put there: outside the widest picture

export function people(L) {
  const F = L.floors.filter(f => f.road).sort((a, b) => a.x0 - b.x0), part = n => L.parts.find(p => p.name === n), inside = (n, x) => x > part(n).x0 && x < part(n).x1, wide = L.legs.map(l => l.edge);
  // The gaps that are only gaps: no leg breaks there, and nothing comes down across them.
  const gaps = F.slice(1).map((f, i) => ({ edge: F[i].x1, y: F[i].y1, to: f.x0 })).filter(g => g.to - g.edge > .5 && !wide.some(x => Math.abs(x - g.edge) < 1) && !L.spires.some(s => Math.abs(s.edge - g.edge) < 3));
  const acts = [], add = (x, go, ahead = AHEAD) => acts.push({ x, go, ahead }), neck = gaps.filter(g => inside('neck', g.edge)), post = L.spires.findIndex(s => inside('neck', s.x)), leg = n => L.legs.find(l => inside(n, l.edge)), on = (T, x) => { const o = T.floors.find(f => f.road && x >= f.x0 && x <= f.x1); return o && { o, x, y: T.height(o, x) }; };
  // Killer T's copy: with him from the first step, seen from the first blow on, and only as far as the first wide gap.
  if (L.legs[1]) add(L.start.x, run => cast(run, 'killer', run.p.x, run.p.y, late, { deep: 1 }, { mode: 'body', v: 2 }), 60);
  if (neck[0]) { L.save = run => fetch(run, neck[0].edge); add(neck[0].edge, run => { if (!run.foes.some(f => f.friend && !f.dead)) hound(run, neck[0].edge - 2.1, neck[0].y + .8, { edge: neck[0].edge }); }); }   // unless it's here already: it has fetched him before
  if (post >= 0) add(L.spires[post].x, run => cast(run, 'bulwark', 0, 0, hug, { spire: run.level.spires[post], r: 6.6, wide: 2.9, big: 1.55, shield: 0, full: 1 }));
  // The mites: from the start of the spine, where the small gaps come, so that they go over them like a wave.
  { const S = [[1.3, 0, -1], [1, .16, -2.4], [1.25, .3, -1.7], [1.6, .52, -2.9], [.95, .66, -1.1], [1.2, .84, -2.1], [1.3, 1.05, -1.4], [.8, 1.95, -1.2]]; add(part('spine').x0 + 21, run => { for (const [size, wait, d] of S) cast(run, 'mite', run.p.x - 21, run.p.y - 30, stream, { wait, d, fast: size < .9 ? 11 : 8.5 + (size > 1.5 ? -.6 : 0), spry: size < .9 ? 1.6 : 1 }, { size }); }, 0); }
  // The can: first of all, out of the dust of the leg that ends the neck. The mites come after it.
  { const l = leg('neck'); if (l) add(l.to + 3, run => cast(run, 'lodger', run.p.x - 21, run.p.y - 30, can, { d: -1.7, big: 1.6 }, { skin: 'can' }), 0); }
  // The washing line: right across the last wide gap of the spine, so that he falls past it, and they all stand up.
  const sheet = L.legs.findLast(l => inside('spine', l.edge) && !l.ride);
  { const l = sheet, a = l && F.findLast(f => f.x1 < l.edge + .5), b = l && F.find(f => f.x0 > l.to - .5); if (a && b) add(a.x0, run => { const A = on(run.T, a.x1 - 1.6), B = on(run.T, b.x0 + 1.8), rope = cast(run, 'washing', A.x, A.y, line, { a: A, b: B, tall: 7.4, sag: 1.3, d: -2.7 }); [3, 6, 9, 12].forEach(node => cast(run, 'ywing', A.x, A.y, node === 9 ? slip : peg, { rope, node, d: -2.4, big: 1.35 })); }); }
  // The mast: at the head of the ribs, before he breathes out.
  { const x = part('ribs').x0 + 6.5; add(x, run => { const q = on(run.T, x); if (q) cast(run, 'mast', x, q.y, nerves, { d: -2.1, big: 1.5, fly: true }); }); }
  L.brim = Math.max(...L.legs.filter(l => l.to < L.tip.x && !l.ride).map(l => l.edge));
  const hole = L.breath?.holes[2];   // where the breath carries him: there it's over before he is, and waits
  L.hush = [[leg('neck')?.to + 1, part('spine').x0 + 90], [sheet?.edge - 30, part('ribs').x0 + 34], hole ? [hole[0] - 14, hole[1] + 14] : [0, 0]];   // never two jokes in one picture: here the hound has run on
  acts.sort((a, b) => a.x - a.ahead - b.x + b.ahead);
  const tick = L.tick; let n = null;
  L.tick = function (run, dt) {
    tick?.call(this, run, dt);
    if (n === null) { n = 0; while (acts[n] && acts[n].x < run.p.x + (acts[n].ahead ? 12 : 0) && !(acts[n].x === L.start.x && run.p.x < L.start.x + 3)) n++; if (neck[0] && run.p.x > neck[0].edge) hound(run, run.p.x - 13, run.p.y - 26, { cue: 'lost', away: .1 }); }   // back at a checkpoint: whoever you'd passed is gone. The hound isn't
    while (acts[n] && acts[n].x - run.p.x < acts[n].ahead) acts[n++].go(run);
  };
  return L;
}
