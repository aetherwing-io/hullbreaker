import { Level } from './kit.js';
import { stepWind, carry, windAt, airAt } from '../sim/wind.js';
import { smooth, clamp } from '../core/math.js';

// FEVER. Ribs and lungs, above the clouds. The titan breathes: out lifts and
// throws, in drags. Every climb has a quick way that uses the breath and a slower
// one that doesn't, so nobody ever has to stand and wait.
export const BREATH = 7;

// A walkable rib: a smooth curve through points, played as a chain of short
// ramps and drawn by the theme as one great bone. t: thickness. base / tip say
// where the dark bone behind it goes on to: [dx, dy, dd] from the end, or null. Pale bone
// is floor and floor is pale bone: the theme draws the ends dark (see road()).
function rib(f, pts, o = {}) {
  const P = trim(curve(pts.map(([x, y]) => [f.X(x), y]), 1.6), .05), n = f.L.ribs.length;
  for (let i = 1; i < P.length; i++) f.L.floors.push({ x0: P[i - 1][0], y0: P[i - 1][1], x1: P[i][0], y1: P[i][1], look: 'none', rib: n, ...(o.nest && { nest: true }), ...(o.brittle && { brittle: true }), ...(o.half && { half: o.half }) });
  f.L.ribs.push({ p: P, t: 1.9, base: [-9, 3, -16], tip: [7, -2.5, 5.5], ...o });
  return f;
}
// Catmull-Rom through [x, y] points, resampled about every `step` metres of x.
function curve(p, step) {
  const out = [];
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)], w = c[0] - b[0], n = Math.max(1, Math.round(w / step));
    const m0 = (c[1] - a[1]) / (c[0] - a[0]) * w, m1 = (d[1] - b[1]) / (d[0] - b[0]) * w;
    for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; out.push([b[0] + w * t, b[1] * (2 * t3 - 3 * t2 + 1) + m0 * (t3 - 2 * t2 + t) + c[1] * (3 * t2 - 2 * t3) + m1 * (t3 - t2)]); }
  }
  out.push(p.at(-1));
  return out;
}
// Drop every point that's within `tol` of the straight line without it. Walkers
// plan over these floors, so there should be no more of them than the curve needs.
function trim(p, tol) {
  const a = p[0], z = p.at(-1); let far = 0, k = 0;
  for (let i = 1; i < p.length - 1; i++) { const d = Math.abs(p[i][1] - (a[1] + (z[1] - a[1]) * (p[i][0] - a[0]) / (z[0] - a[0]))); if (d > far) { far = d; k = i; } }
  return far > tol ? [...trim(p.slice(0, k + 1), tol), ...trim(p.slice(k), tol).slice(1)] : [a, z];
}
// A shaft of rising air between two heights.
const shaft = (f, x0, x1, y0, y1, up = 22, o = {}) => { f.L.air.push({ x0: f.X(x0), x1: f.X(x1), y0, y1, out: [0, up], in: [0, -5], kind: 'shaft', ...o }); return f; };
const gust = (f, x0, x1, y0, y1, out, back, o = {}) => { f.L.air.push({ x0: f.X(x0), x1: f.X(x1), y0, y1, out: [out, 0], in: [back, 0], kind: 'gust', ...o }); return f; };
// A bag of the lung that fills on the in-breath and lifts whoever stands on it.
const bellow = (f, x0, x1, y, rise) => f.ledge(x0, x1, y, y, { look: 'none', sac: true, mv: { y: rise, period: BREATH, phase: 0 } });
const pad = (f, x0, x1, y) => f.ledge(x0, x1, y, y, { look: 'none', pad: true });

export function fever() {
  const L = new Level('fever', { rim: [.6, 1, 1.12], title: 'FEVER', theme: 'ribs', framed: true, seen: .35, gait: 11, breathing: BREATH, start: { x: 4, y: 0 }, enter: { lift: true, t: 1 }, ribs: [], air: [], views: [], view: 18 });
  const view = (f, x0, y0, x1, y1, v) => L.views.push({ box: [f.X(x0), y0, f.X(x1), y1], v });

  // 0. The waist. Out of the machinery and into the sky.
  let f = L.face(46, 60);
  f.block(-8, -16, 0, 10, { slick: true }).ledge(-1, 12, 0, 0, { look: 'plate' }).ledge(13.2, 15.8, 2.3).ledge(17, 27, 4.6, 4.6, { look: 'plate' }).ledge(3, 9, 9.8)
    .prop('lift', 4, 0).item(6, 11.8, 'A')
    .wave([-2, -2, 24, 12], [['mite', 14.5, 2.5, { den: 2, size: 1, wake: 2.4 }]])   // in the first shaft: see waft()
    .wave([6, -1, 24, 12], [['carrier', 24, 6.4]])
    .wave([26, 0, 46, 16], [['bulwark', 55, 15.2, { asleep: 1 }]])                               // the doorman, asleep on his feet with his back to you
    .wave([28, 4, 46, 16], [['ywing', 44, 17], ['ywing', 47, 19, { wait: .3 }]])
    .say([17, 3, 40, 12], 'fever_1');
  shaft(f, 12.2, 16.8, -9, 12, 20);
  rib(f, [[28.6, 6.2], [34, 7], [40, 9.4], [46, 12.4], [52, 14.6], [58, 15.6]], { base: [-8, 1, -15] });

  // 1. First ribs. A long bow round the corner, back on yourself, up on a breath.
  f = L.face(48, 60);
  rib(f, [[15.5, 17.6], [22, 19], [29, 21.8], [35, 25.4]], { tip: [4, -2, -8] });
  // One bone from the far end of the leap back up to the rungs. It stops well short
  // of the corner: nothing here should look like a way on round it.
  rib(f, [[6, 35], [12, 33], [20, 30.8], [27, 29.2], [32, 28.8], [37, 29.3], [41.5, 30.2]], { base: [-8, 4, -14], tip: [3, -3, -7] });
  f.rungs(8.2, 35, 10.4, 43.8);
  // Here the road doubles back for the first time, and nobody should have to guess:
  // the railing that means "not this way", a painted arrow, lamps back to the rungs.
  f.block(41.1, 30.1, 41.4, 31.2, { look: 'rail', slick: true }).prop('ribWay', 37.2, 29.3, { lamps: [[33, 0], [28.4, 0], [23.6, 0], [18.8, 0], [14.4, 0], [11.3, 38.4], [11.3, 42.4]].map(([x, y]) => [f.X(x), y]) });
  shaft(f, 1.8, 6, 25, 48);
  rib(f, [[6.8, 44.4], [14, 44.2], [24, 45], [36, 47], [48, 49.4], [53, 50]], { base: [-4, 3, -14] });
  f.point(18, 18).point(49.6, 49.65).item(39.6, 32, 'B').item(27, 47.8, 'S').item(38, 50, null, { heal: 1 })          // everything before the first leap, kept
    .wave([12, 15, 36, 28], [['hound', 33, 26], ['phage', 40, 36, { wait: .6 }]])
    .wave([5, 28, 26, 40], [['mast', 9.4, 34.6, { post: 1 }], ['iris', 20, 38.4, { mode: 'beam' }], ['platelet', 20, 31.4, { wait: .4 }]])
    .wave([10, 42, 48, 56], [['bulwark', 47.5, 50, { asleep: 1 }], ['hound', 36, 48, { wait: .3 }], ['ywing', 38, 57, { wait: 2.5 }]], { before: 1 });                 // something fast, and past it somebody asleep at the edge

  // 2. The leap. Too far without the breath behind you; nothing below but cloud.
  f = L.face(72, 60);
  gust(f, 1, 70, 38, 74, 9, -2.5);
  rib(f, [[21.4, 51.6], [24, 51], [28, 50.6], [32, 51]], { t: 1.7, base: [-8, 4, -15], tip: [7, -3, 5.5] });
  rib(f, [[10, 41.6], [16, 40.4], [22.4, 41.2], [27.4, 41.6]], { t: 1.5, base: [-7, -1, -15], tip: [6, 1, 5.5] });
  f.rungs(24.4, 41.6, 26.6, 50.2);
  shaft(f, 11, 16.5, 38, 61, 21);
  pad(f, 8, 14.6, 63.4);
  rib(f, [[47.4, 54.2], [50, 53.6], [54, 53.2], [58.4, 53.8]], { t: 1.7, base: [-8, 5, -15], tip: [7, -3, 5.5] });
  rib(f, [[40.6, 44.6], [46, 43.8], [53.4, 44.8]], { t: 1.5, base: [-7, -1, -15], tip: [6, 1, 5.5] });
  f.rungs(50.4, 44.8, 52.6, 52.8);
  shaft(f, 37.5, 43, 41, 64, 21);
  rib(f, [[65, 56], [72, 57.4], [77.4, 58]], { base: [-7, 5, -14] });
  f.point(69, 56.8).item(11, 65.4, 'R').item(28, 54.4, 'A').item(54, 58.6, 'S')
    .wave([4, 44, 20, 64], [['bulwark', 30.8, 51.2, { asleep: -1, dozy: 1 }], ['ywing', 33, 61, { wait: 1.5 }]])
    .wave([22, 40, 40, 64], [['phage', 55, 62, { wait: .4 }], ['carrier', 53, 54, { cell: 'S' }]])
    .wave([48, 42, 66, 66], [['mast', 71.5, 58, { post: 1 }], ['hound', 67, 57, { wait: .3 }], ['ywing', 74, 66, { wait: 1.2 }]]);
  view(f, -6, 38, 66, 76, 21);

  // 3. The broad rib. Somebody holds it. Somebody else runs under it.
  f = L.face(46, 60);
  rib(f, [[5.4, 58], [7.6, 58.5], [15, 59], [25, 59.4], [34, 60.6], [40, 62.4]], { t: 2.5, base: [-5, -3, -14], tip: [5, 4, 5] });
  rib(f, [[10, 66.6], [18, 65.2], [27, 64.4]], { t: 1.6, base: [-3, 2, -13], tip: [6, -2, 5] });
  f.block(3.4, 65, 6.6, 74.4, { look: 'bone' });
  rib(f, [[9, 76], [18, 76.2], [28, 76.8], [39.4, 78]], { t: 1.7, base: [-6, 3, -13], tip: [2.5, -4, 4.5] });
  shaft(f, 40, 45, 57, 84, 23);
  rib(f, [[20, 86], [27, 85.8]], { t: 1.3, base: [-8, 2, -13], tip: [6, 1, 5] });
  f.item(20, 62.8, 'B').item(20.6, 88, 'S').prop('ribLine', 40.6, 63.2, { to: [f.X(47.4), 84.2], n: 7 })   // up into the lung: its deck is round the corner and out of the picture
    .wave([4, 56, 20, 66], [['bulwark', 34.5, 61.2]])
    .wave([10, 62, 30, 74], [['mast', 14, 67], ['hound', 23, 66, { wait: 1.2 }]])
    .wave([5, 57, 20, 64], [['killer', 10, 58.6, { mode: 'under' }]]);   // sole to sole with you, under the rib, until you jump
  view(f, 37, 60.5, 47, 86, 26); view(f, 2, 56, 46, 92, 19.5);

  // 4. Inside the lung.
  f = L.face(62, 60);
  for (const [x, y] of [[-.9, 84.1], [1.8, 84.1], [59.9, 110.3], [62.5, 110.3]]) f.ledge(x - .6, x + .6, y, y, { look: 'none' });   // the rings of both windpipes: they're there, so they carry
  f.ledge(-1.2, 9, 78, 78, { look: 'none', pad: true, lip: true });
  bellow(f, 10.4, 21, 72, 6.4); bellow(f, 23, 35.4, 73, 7.6);
  pad(f, 38, 45, 82.4); pad(f, 48, 57, 86.8); pad(f, 36.8, 46.4, 91.2); pad(f, 48.4, 57, 95.6); pad(f, 39, 46, 99.6);
  pad(f, 7, 13, 86); pad(f, 15, 20.4, 90.6); pad(f, 7, 13.6, 95);
  pad(f, 47, 52.4, 70.6); pad(f, 39, 44.4, 74.6); pad(f, 47, 52.6, 78.6);
  shaft(f, 24, 34, 65, 107, 22, { in: [0, -4] });
  pad(f, 8, 57, 66.6);
  f.ledge(38.5, 66, 104, 104, { look: 'none', pad: true, lip: true });
  f.point(4, 78).item(10, 97, null, { heal: 2 }).item(29, 91, 'B').item(51, 98, 'A')
    .wave([8, 66, 40, 86], [['iris', 18.6, 83.6], ['mast', 51, 87], ['platelet', 50, 79, { wait: .6 }], ['mite', 41, 82.8, { den: 1, size: 1 }], ['mite', 43, 82.8, { den: 1, size: 1 }]])
    .wave([8, 82, 56, 100], [['iris', 36.4, 95.4], ['hound', 52, 96.2], ['phage', 22, 106, { wait: .6 }]])
    .say([22, 91, 60, 112], 'fever_2');
  view(f, 1, 60, 60, 112, 20.5);

  // 5. The quiet. A long shelf of the shoulder blade, and what's kept on it.
  f = L.face(48, 60);
  rib(f, [[4, 104], [6.6, 104.9], [14, 105.4], [28, 106], [40, 106.6]], { t: 2.2, base: [-6, 4, -14], tip: [5, -3, 5], shelf: true });
  f.point(8, 105.1).prop('ribBoots', 13, 105.3, { to: f.X(36) });
  L.quiet = { x0: f.X(1), x1: f.X(39.5), y0: 101, y1: 114, boots: [f.X(15), f.X(34)] };
  view(f, 9, 103, 38, 111, 12);
  rib(f, [[43.5, 109], [48, 110.8], [52, 112.6], [56.5, 114]], { base: [-3, 4, -13], tip: [5, 2, 5] });
  shaft(f, 40.2, 43.6, 100, 114, 16);

  // 6. The chimney. One long shaft between rib tips. It takes two breaths.
  f = L.face(46, 60);
  rib(f, [[8.5, 114], [10.8, 114.9], [20, 115.6], [31, 116.8]], { t: 2.2, base: [-3, -4, -13], tip: [5, 3, 5] });
  shaft(f, 18.4, 27.6, 113, 155, 24, { in: [0, -9] });
  for (const [y, x] of [[124.6, 16], [135.2, 16.6], [146, 16]]) rib(f, [[5, y - .8], [10, y - .2], [x, y]], { t: 1.5, base: [-6, -3, -13], tip: [4, -3, 5.5] });
  for (const [y, x] of [[129.8, 30], [140.6, 29.6]]) rib(f, [[x, y], [35, y + .2], [40, y + 1]], { t: 1.5, base: [6, 3, -13], tip: [-4, -3, 5.5], flip: true });
  f.rungs(11, 115.4, 13.2, 124.2).rungs(6.6, 124.4, 8.8, 134.6).rungs(11, 135.2, 13.2, 145.6).bar(20.4, 25.6, 152.6).bar(20.6, 25.4, 135.4).rungs(33.4, 140.8, 35.6, 150.8).rungs(36.4, 130.4, 38.6, 140.2);
  rib(f, [[30, 151], [38, 152.2], [46, 154.2], [51, 155]], { base: [-3, 5, -13], tip: [6, 3, 5] });
  f.point(14, 115.2).item(38, 132.8, 'B').item(8, 148.4, 'A')
    .wave([11, 113, 34, 122], [['hound', 29, 118], ['hound', 26, 118, { wait: .8 }], ['phage', 38, 132, { wait: .3 }], ['mite', 12, 125.6, { den: 1, size: 1 }], ['mite', 14, 125.6, { den: 1, size: 1 }]])
    .wave([4, 126, 42, 142], [['iris', 12, 130, { mode: 'beam' }], ['bulwark', 34, 141.2], ['mast', 36.5, 131, { post: 1, wait: .2 }], ['phage', 8, 146, { wait: .3 }]])
    .wave([27, 149, 46, 162], [['iris', 45, 160], ['platelet', 48, 154.8, { wait: .5 }]]);
  view(f, 2, 112, 42, 160, 20.5);

  // 7. Your size, your moves, your gun.
  f = L.face(48, 60);
  rib(f, [[5, 155], [8.4, 156.2], [22, 157], [34.4, 158.6]], { t: 2.3, base: [-3, -4, -13], tip: [4, 4, 5] });
  rib(f, [[6, 165], [14.4, 163.4]], { t: 1.5, base: [-4, 2, -13], tip: [5, -3, 5] });
  rib(f, [[22.4, 163.2], [34, 165.8]], { t: 1.5, base: [-4, -1, -13], tip: [4, 4, 5] });
  f.rungs(7.2, 165, 9.4, 172);
  rib(f, [[4.8, 173.6], [9.6, 172.8], [22, 171.8], [31, 173]], { t: 1.8, base: [-6, 3, -13], tip: [6, 1, 5] });
  // The breath up the gap is the quick way, the ladder on the left the sure one. The same lamps as at the lung, and
  // whoever jumps when it's holding its breath lands on the stub below and waits for the next.
  shaft(f, 35, 40, 151, 178, 23); f.prop('ribLine', 35.4, 160.4, { to: [f.X(41.4), 176.4], n: 7 });
  rib(f, [[32.6, 151.6], [39, 151.1], [47, 152.2]], { t: 1.6, base: [-4, -5, -13], tip: [4, -4, 5] });
  rib(f, [[40.6, 174], [48, 177.2], [54, 178.8]], { t: 2.2, base: [-3, 5, -13], tip: [3, -5, 5] });
  f.point(12, 156.6).item(28, 161.4, 'R').item(12, 168, null, { heal: 1 })
    .wave([4, 150, 36, 165], [['mite', 37.4, 151.6, { den: 2, yard: 1.4, size: 1, wake: 2.4 }]])   // goes up in front of you: see waft()
    .wave([14, 155, 36, 165], [['killer', 24, 163.4, { mode: 'under', fights: true }]])
    .wave([34, 170, 46, 184], [['iris', 50, 184.5], ['phage', 46, 184], ['platelet', 50, 179, { wait: .3 }]])
    .say([8, 170, 46, 183], 'fever_6');

  // 8. The nest. The big rib is the floor, until it isn't.
  f = L.face(46, 60); const nest = f;
  rib(f, [[6, 178.8], [8, 179.1], [18, 179], [32, 179], [43.4, 179.4]], { t: 2.6, base: [-3, 5, -13], tip: [5, 3, 5], nest: true });
  rib(f, [[7, 185.4], [15, 184.4]], { t: 1.4, base: [-6, 3, -13], tip: [6, -2, 5], brittle: true });
  rib(f, [[29, 184.6], [38, 186]], { t: 1.4, base: [-6, -1, -13], tip: [6, 2, 5], brittle: true });
  rib(f, [[17.6, 190.4], [26, 190.6]], { t: 1.4, base: [-8, 3, -13], tip: [6, 1, 5], brittle: true });
  f.point(10, 179.2).item(11, 188, 'A').item(34, 188.6, 'S').wave([-5, 172, 44, 196], [], { boss: 'wyrm' });

  // 9, 10, 11. Only sky, and the thing you're riding.
  L.face(44, 60); L.face(44, 60); L.face(44, 60);

  // 12. The mouth of the last lung, and the way up past it.
  f = L.face(54, 0); const M = 221;
  // Two ribs, end to end. Only one of them sees the end of the fight.
  rib(f, [[5, M + .4], [15, M + .1], [25.6, M]], { t: 2.6, base: [-8, -4, -14], tip: null, half: 1 });
  rib(f, [[25.6, M], [36, M], [47, M + .4]], { t: 2.5, base: null, tip: [4, -5, 5], half: 2 });
  rib(f, [[9.6, M + 5.6], [17, M + 5]], { t: 1.4, base: [-6, 3, -13], tip: [6, -2, 5] });
  rib(f, [[25, M + 5], [33, M + 5.6]], { t: 1.4, base: [-6, 3, -13], tip: [6, 2, 5] });
  rib(f, [[20, M + 22.6], [30, M + 22.8], [42, M + 23.8], [53, M + 25]], { t: 2.4, base: [-7, 4, -14], tip: [4, 3, 4] });
  // Past the end of it one more breath, and the same lamps as at the lung: he isn't jumping off, he's taking it.
  shaft(f, 52.9, 58.4, M + 12, M + 56, 22); f.prop('ribLine', 50.6, M + 26, { to: [f.X(59), M + 45], n: 7 });
  f.point(12, M + .3).item(13.4, M + 8.6, '?').item(29, M + 8.6, '?')
    .wave([4, M - 2, 50, M + 14], [], { do: r => { if (!r.boss && r.flags.wyrm !== 'dead') r.startBoss('wyrm', { phase: 4 }); } })
    .wave([41, M + 22, 54, M + 34], [], { do: r => { if (r.flags.wyrm === 'dead') r.won = true; } });
  L.exit = { x: f.x0 + 51, y: M + 24.9, how: 'leap', edge: f.x0 + 52.4 };   // off the end of it, and the breath takes him
  L.lair = { nest: { x0: nest.x0, x1: nest.x0 + 46, y: 179 }, mouth: { x0: f.x0, x1: f.x0 + 54, y: M, hx: 48, hy: 6.5, seam: 25.6, lift: [21, 37] } };

  // Doing well brings more, one at a time and never the same kind twice running: out
  // of the sky outside, off the walls inside. Never on the shelf with the boots.
  L.ambient = { every: 7, spawn(run) {
    const p = run.p, i = run.path.face(p.x).i; if (i === 5 || i > 7 || p.x < 12) return;
    if ((i === 2 || i === 3) && run.foes.some(f => !f.dead && !f.part && Math.abs(f.x - p.x) < 20 && Math.abs(f.y - p.y) < 13)) return;   // on the two narrow stretches nobody comes to join in
    const x = p.x + run.rng.sign() * 11, y = Math.min(i === 4 ? 108 : 1e9, p.y + 8), g = !run.path.bendBetween(p.x, x) && run.T.ground(x, y), firm = g && g.y > p.y - 5;
    const l = (i === 4 ? ['phage', 'platelet', 'hound', 'mite'] : ['phage', 'platelet', 'ywing', 'mast']).filter(k => k !== run.visitor && (firm || k === 'phage' || k === 'ywing' || k === 'mite'));
    run.addFoe(run.visitor = run.rng.pick(l), x, y);
  } };
  const now = { titan: { wind: 0 }, level: L, gusts: null, ride: null, t: 0, k: 0 };
  L.step = (run, input, dt) => { passed(run); doze(run, dt); still(run, L, dt); stepWind(run, dt); waft(run, dt); topple(run); L.view = zone(L, run.p); now.gusts = run.gusts; now.ride = run.ride; now.t = run.time; now.k = run.titan.breath; };
  // The same wind on a copy of RIG at some moment soon, for anyone planning a leap.
  L.push = (run, dt, time) => { now.titan.wind = windAt((((now.k + (time - now.t) / BREATH) % 1) + 1) % 1); now.p = run.p; now.T = run.T; carry(now, dt);
    // The plates you'd land on move on too. The planner puts them back.
    if (now.ride) for (const f of run.T.driven.floors) if (f.live && f.wyrm !== undefined) { const v = now.ride.v; f.dx = v * dt; f.dy = f.dx * (f.rear ? now.ride.k : (f.y1 - f.y0) / (f.x1 - f.x0)); f.px += f.dx; f.py += f.dy; }
  };
  return L;
}
// A crab in a shaft goes up with the breath, on its back and paddling, and comes down again
// where it was. It's there to show you, before you need one, what a shaft is for.
const AIR = { x: 0, y: 0 };
function waft(run, dt) {
  for (const f of run.foes) if (f.k === 'mite' && !f.dead) {
    const up = airAt(run, f.x, f.y + .3, AIR).y, free = f.st === 'drop' || f.st === 'leap';
    if (free) { if (up > 1) { f.vy += clamp((up * .92 - f.vy) * 10, 0, 130) * dt; f.waft = true; } if (f.waft) { f.up += (f.cw || 1) * dt * (f.vy > 0 ? 11 : 3); f.vx = 0; } }
    else { if (f.waft) f.waft = f.meek = false; if (up > 7 && f.o && f.e === 0) { Object.assign(f, { st: 'drop', stT: 0, o: null, on: null, vx: 0, vy: 7, waft: true, meek: true }); f.y += .1; run.emit('hop', { x: f.x, y: f.y, f }); } }
  }
}
// Nobody should lose a checkpoint for being quick: run, jump or dash past one and it
// moves up to the first solid ground you stand on beyond it.
function passed(run) {
  const p = run.p; if (!p.on || p.on.mv || p.on.hp || p.on.loose || p.on.driven || p.safeT < .12) return;
  for (const q of run.director.points) if (q.i < run.checkpoint.i) q.done = true; else if (!q.done && p.x > q.x + 2 && p.x < q.x + 40 && p.y > q.y - 2.4) { q.x = p.safe.x; q.y = p.safe.y; }
}
// A guard who only looks up once you've stood on his rib for half a second, however
// much lead his shield takes: until then the leap is between you and the wind. Hurt
// him and he's up. Leap on past him and he wakes with a start, whirls round and runs
// after you, off the end of his rib and into the wind that's carrying you.
function doze(run, dt) {
  const p = run.p, on = p.on; for (const f of run.foes) if (f.dozy && f.on) {
    if (on && on.rib !== undefined && on.rib === f.on.rib) f.dozy += dt;
    if (f.asleep && !on && (f.x - p.x) * f.dir > 2 && Math.abs(p.x - f.x) < 12 && p.y > f.y - 1) { Object.assign(f, { st: 'brace', stT: .4, dir: -f.dir, asleep: 0, dozy: 0 }); run.emit('wake', { x: f.x, y: f.y + 1.4, f }); }
    else if (!f.asleep || f.dozy > 1.5) f.dozy = 0; else if (f.sn) f.sn.seenT = 0;
  }
}
// The shelf with the boots. The wind drops, the band stops and nothing follows you
// round the corner. The titan waits to be looked at: it speaks once you slow down
// in front of them, or halfway along if you don't, and never over its own last line.
function still(run, L, dt) {
  const p = run.p, Q = L.quiet, q = p.y > Q.y0 && p.y < Q.y1 ? smooth(Q.x0, Q.x0 + 7, p.x) * smooth(Q.x1, Q.x1 - 3, p.x) : 0;
  run.hush = q; run.titan.wind *= 1 - q; run.flags.quiet = q > .3;
  if (!q) return;
  if (p.x > Q.x0 + 5) for (const f of run.foes) if (!f.dead && f.x < Q.x0) f.dead = f.lost = true;
  const s = run.boots ||= { near: 0, said: false }, by = p.x > Q.boots[0] && p.x < Q.boots[1];
  if (s.said || !by) return;
  s.near += dt;
  if (p.on && Math.abs(p.vx) < 3 && s.near > .35 || p.x > (Q.boots[0] + Q.boots[1]) / 2) { s.said = true; run.emit('say', { id: 'fever_3' }); }
}
// Bait a bulwark's charge to the end of a rib while the titan breathes: teetering there, it's gone.
function topple(run) {
  if (Math.abs(run.titan.wind) > .25) for (const f of run.foes) if (f.k === 'bulwark' && !f.dead && f.st === 'spent' && f.teeter) {
    Object.assign(f, { st: 'drop', stT: 0, teeter: false, on: null, vx: f.dir * 9, vy: 9, swept: f.y }); f.x += f.dir * .6; run.emit('yelp', { x: f.x, y: f.y + 1.4, f });
  }
  for (const f of run.foes) if (f.swept !== undefined && !f.dead) { if (f.on) f.swept = undefined; else if (f.y < f.swept - 7) run.slay(f, 'R'); }
}
function zone(L, p) { for (const v of L.views) { const b = v.box; if (p.x > b[0] && p.x < b[2] && p.y > b[1] && p.y < b[3]) return v.v; } return 18; }
