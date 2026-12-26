import { THREE } from '../shared.js';
import { BOSS_VIEWS } from './all.js';
import { BOLT_VIEWS } from '../foes.js';
import { when } from '../events.js';
import { mesher, build, orb, flash, IVORY } from '../foes/parts.js';
import { ACID, WARM } from '../mesher.js';
import { GLOW, RING, STAR, ORB } from '../draw.js';
import { bend } from '../themes/ribs.js';
import { SEGS, LINK, BACK, mouth, skull as brow } from '../../sim/bosses/wyrm.js';
import { clamp, lerp, damp, smooth, TAU } from '../../core/math.js';

// THE WYRM, drawn. Local space of every piece: x toward the head, y up its back,
// z toward the camera when it swims past to the right. The sim owns the joints;
// this only bends them round the body, banks them, and dresses them.
const V3 = THREE.Vector3, UP = new V3(0, 1, 0), GREEN = [.62, 2.2, .2], HOT = [1.7, 2.8, .5], AMBER = [2.6, 1.05, .16], FIRE = [3.4, 1.9, .5], POINT = [1.9, .52, .05];   // green: shoot it. Amber: it's about to strike

// Lobster plate: a saddle over the back, flat enough to run on, flared at the
// trailing edge so it rides over the plate behind. Built as two halves that
// open like gills.
function saddle(m, s, k = 1) {
  const rows = [], N = 9, prof = [[1.72, 1.02, -.1], [1.55, 1.16, 0], [.9, 1.24, 0], [.2, 1.3, 0], [-.7, 1.37, 0], [-1.45, 1.45, 0], [-1.72, 1.5, 0], [-1.8, 1.42, -.04], [-1.66, 1.2, -.12]];
  for (const [x, r, dy] of prof) rows.push(Array.from({ length: N + 1 }, (_, j) => { const a = Math.PI / 2 - (j / N) * 1.95, c = Math.cos(a), q = Math.sin(a), e = (Math.abs(c) ** 2.9 + Math.abs(q) ** 2.9) ** (-1 / 2.9); return [x - Math.max(0, -q) * .5, q * e * r * k + dy, c * e * r * 1.02 * k * s]; }));
  m.grid('bone', rows, { hue: IVORY, flip: s > 0, shade: (r, j) => (r > 5 ? 1.55 : r === 0 ? .6 : 1.08) * lerp(1.15, .62, j / N), uv: (r, j) => [r * .13, j * .09 + (s > 0 ? 0 : .5)] });
  m.grid('plate_dark', rows.slice(1, -1).map(R => R.map(([x, y, z]) => [x, y * .955, z * .955])), { flip: s < 0, tint: .4 });   // its inside: at a bend you look in from behind
}
// Seen from in front and from behind.
const both = (m, k, rows, o) => { m.grid(k, rows, { ...o, flip: true }); m.grid(k, rows, { ...o, flip: false }); };
// Seen from both sides, so everything sharp is solid: a tapering, slightly bent cone.
const fang = (m, x, y, z, dx, dy, dz, r, o = {}) => { m.at(0, 0, 0); m.tube('bone', [[x, y, z], [x + dx * .45, y + dy * .5, z + dz * .5], [x + dx, y + dy, z + dz]], u => r * (1 - u) ** .8 + .012, 6, { hue: IVORY, ...o }); };
function segment(v, i) {
  const t = i / (SEGS - 1), k = lerp(1, .42, smooth(.55, 1, t)), g = new THREE.Group(), o = { g, k, up: new V3(0, 1, 0), roll: 0, p: new V3(), q: new THREE.Quaternion() };
  const core = mesher(2.4); core.at(0, 0, 0);
  core.lathe('guts', [[.5, -1.6], [.86, -1.2], [.98, -.4], [.98, .5], [.84, 1.2], [.5, 1.6]].map(([r, x]) => [r * k, x]), 14, { axis: 'x', tint: 1.5, flip: true });
  core.lathe('bronze', [[.86, -1.62], [1.02, -1.5], [1.02, -1.28], [.86, -1.16]].map(([r, x]) => [r * k, x]), 14, { axis: 'x', tint: 1.2, flip: true });
  core.lathe('glow', [[.66 * k, -1.86], [.66 * k, -1.6]], 12, { axis: 'x', hue: ACID.map(c => c * 1.5), flip: true });
  for (const s of [-1, 1]) { // side plates and the swept legs under them
    core.at(0, 0, 0); core.grid('bone', [[[1.2, -.28, 1.18], [.2, -.3, 1.3], [-1.4, -.34, 1.34]], [[1.1, -.78, 1.26], [.1, -.85, 1.42], [-1.7, -.86, 1.46]], [[.7, -1.26, 1.08], [-.4, -1.42, 1.24], [-2.2, -1.36, 1.3]]].map(r => r.map(([x, y, z]) => [x, y * k, z * k * s])), { hue: IVORY, flip: s > 0, tint: .8, shade: (r, c) => [1.1, .9, .6][r] * (c === 2 ? 1.4 : 1) });
    for (let n = 0; n < 2; n++) { const x = .55 - n * 1.1, l = 1.5 - .25 * n; core.tube('bone', [[x, -.72 * k, 1.0 * k * s], [x - .5 * l, -1.42 * k, 1.75 * k * s], [x - 1.25 * l, -1.9 * k, 1.7 * k * s], [x - 2 * l, -2.05 * k, 1.35 * k * s]], u => lerp(.17, .02, u) * k, 6, { hue: IVORY, tint: .85 }); }
    core.at(.2, .1, 0); core.tube('plate_dark', [[-1.6, .5 * k, .95 * k * s], [0, .1, 1.12 * k * s], [1.6, .5 * k, .92 * k * s]], .1, 6, { tint: 1.5 });
  }
  g.add(build(core, v));
  o.half = [1, -1].map(s => { const m = mesher(2.2), h = new THREE.Group(); m.at(0, 0, 0); saddle(m, s, k); m.at(0, 0, 0); for (const x of [.9, -.9]) { m.at(x, 1.24 * k, .62 * k * s, 0, 1, 0, -Math.PI / 2); m.lathe('bronze', [[.11, 0], [.11, .1], [.06, .14], [0, .14]], 7); } m.at(0, 0, 0); h.add(build(m, v)); g.add(h); return h; });
  // What's under it once the plate has gone.
  const w = mesher(3); for (let n = 0; n < 4; n++) { const x = 1.1 - n * .75; w.at(0, 0, 0); w.tube('bone', Array.from({ length: 9 }, (_, j) => { const a = lerp(-.5, 3.64, j / 8); return [x - .2 * Math.sin(a), Math.sin(a) * 1.18 * k, Math.cos(a) * 1.16 * k]; }), u => (.1 + .05 * Math.sin(u * 3.14)) * k, 6, { hue: IVORY, tint: .7 }); }
  w.at(0, 0, 0); w.lathe('membrane', [[.3, -1.3], [.7, -.6], [.74, .5], [.3, 1.3]].map(([r, x]) => [r * k, x]), 10, { axis: 'x', flip: true, tint: 1.6 }); w.poly('deck', [[-1.5, 1.24 * k, .5], [1.4, 1.24 * k, .5], [1.4, 1.24 * k, -.5], [-1.5, 1.24 * k, -.5]], { tint: 1.2 });
  o.wreck = build(w, v); o.wreck.visible = false; g.add(o.wreck);
  // Blades that stand up out of the back.
  const b = mesher(5); for (let n = 0; n < 5; n++) for (const z of [-.45, .45]) { const x = 1.15 - n * .56 + (z > 0 ? .2 : 0), h = 1.15 + (n % 2) * .3; fang(b, x, -.1, z * k, -.18, h, z * .2, .17, { hue: [1.1, 1.3, .8], tint: 1.3 }); b.at(0, 0, 0); b.lathe('glow', [[.2, 0], [.2, .1]], 7, { axis: 'y', hue: ACID.map(c => c * 2.4) }); }
  o.blades = build(b, v); o.blades.visible = false; g.add(o.blades);
  v.scene.add(g); return o;
}

function skull(v) {
  const g = new THREE.Group(), m = mesher(2), o = { g, up: new V3(0, 1, 0), p: new V3(), q: new THREE.Quaternion() }; m.at(0, 0, 0);
  // Cranium: a long wedge, plated, with a brow that hides the eyes.
  const N = 14, prof = [[-1.9, 1.35, 1.4, .1], [-1.2, 1.62, 1.62, .16], [-.1, 1.66, 1.62, .2], [1.0, 1.42, 1.36, .12], [2.1, 1.0, 1.05, -.06], [3.1, .62, .72, -.26], [3.75, .3, .4, -.44], [3.9, .06, .08, -.52]];
  const ring = ([x, h, w, y], q = 1) => Array.from({ length: N + 1 }, (_, j) => { const a = -.35 + (Math.PI + .7) * j / N, c = Math.cos(a), s = Math.sin(a), e = (Math.abs(c) ** 2.5 + Math.abs(s) ** 2.5) ** (-1 / 2.5); return [x, s * e * h * q * (s < 0 ? .6 : 1) + y, c * e * w * q]; });
  m.grid('plate_dark', prof.map(q => ring(q, .94)), { flip: false, tint: .35 }); { const R = ring(prof[0]), C = R.concat([R[0]]), to = (k, x) => C.map(([, y, z]) => [x, .12 + (y - .12) * k, z * k]); both(m, 'plate_dark', [C, to(.86, -2.02), to(.7, -1.9), to(.62, -1.2)], { shade: r => [.9, .75, .4, .2][r] }); }   // the back of the skull, drawn in round the gullet
  m.grid('bone', prof.map(q => ring(q)), { hue: IVORY, flip: true, shade: (r, j) => (.55 + .65 * Math.sin(Math.PI * j / N)) * (r === 0 ? 1.4 : 1.05) });
  m.grid('membrane', [[[-1.4, -.62, 1.2], [-1.4, -.5, 0], [-1.4, -.62, -1.2]], [[1.2, -.52, 1.0], [1.2, -.36, 0], [1.2, -.52, -1.0]], [[3.6, -.62, .2], [3.6, -.56, 0], [3.6, -.62, -.2]]], { flip: false, tint: 1.4 });
  for (const s of [-1, 1]) {
    m.at(0, 0, 0); m.tube('bone', [[-1.6, 1.0, 1.35 * s], [-.2, 1.34, 1.5 * s], [1.3, .98, 1.26 * s], [2.5, .44, .84 * s]], u => .2 + .12 * Math.sin(u * 3.14), 7, { hue: IVORY, tint: 1.3 });
    for (let i = 0; i < 4; i++) { m.at(0, 0, 0); m.tube('bone', [[-1.3 - i * .1, .9 - i * .55, 1.3 * s], [-2.4 - i * .1, 1.7 - i * .95, 1.95 * s], [-3.9 + i * .2, 2.2 - i * 1.25, 2.1 * s]], u => lerp(.24, .02, u), 6, { hue: IVORY, tint: .95 }); }
    for (let i = 0; i < 9; i++) { const x = .3 + i * .37, y = lerp(-.62, -.56, i / 8), z = lerp(1.14, .28, i / 8), h = .34 + .22 * Math.abs(Math.sin(i * 1.9)) + (i === 7 ? .35 : 0); fang(m, x, y + .1, z * s, .06, -h * 1.35, -.02 * s, .15, { hue: [1.2, 1.2, 1.02], tint: 1.25 }); }
    m.at(0, 0, 0); m.tube('plate_dark', [[-1.5, -.3, 1.36 * s], [0, -.1, 1.5 * s], [1.2, -.2, 1.22 * s]], .13, 6, { tint: 1.6 });
    o.eyes ||= []; for (const [x, y, z, r] of [[1.05, .5, 1.3, .2], [1.6, .3, 1.12, .15], [.5, .56, 1.46, .13], [2.05, .1, .96, .1]]) { orb(m.at(0, 0, 0), r, x, y, z * s, ACID, 2.6); o.eyes.push([x, y, z * s, r]); }
  }
  for (let i = 3; i < 5; i++) { fang(m, -1.2 + i * .7, 1.58 - i * i * .05, 0, -.7, .95 - i * .13, 0, .26 - i * .02, { tint: 1.15 }); }
  // Three plates over the back of the head. When it roars they stand up, and what's under them glows.
  const at = (x, a, out) => { let i = 1; while (i < prof.length - 1 && prof[i][0] < x) i++; const A2 = prof[i - 1], B2 = prof[i], u = (x - A2[0]) / (B2[0] - A2[0]), [h, w, y] = [1, 2, 3].map(n => lerp(A2[n], B2[n], u)), c = Math.cos(a), s2 = Math.sin(a), e = (Math.abs(c) ** 2.5 + Math.abs(s2) ** 2.5) ** (-1 / 2.5); return [x, s2 * e * (h + out) + y, c * e * (w + out)]; };
  const patch = (x0, x1, out, q = .3) => [0, .5, 1].map(u => Array.from({ length: 11 }, (_, j) => at(lerp(x0, x1, u), lerp(q, Math.PI - q, j / 10), out)));
  m.grid('membrane', patch(-1.75, .55, .02, .36), { flip: false, tint: .8 }); m.grid('membrane', patch(-1.75, .55, .02, .36), { flip: true, tint: .8 });
  g.add(build(m, v));
  o.brain = (() => { const b = mesher(2); b.at(0, 0, 0); both(b, 'glow', patch(-1.7, .5, .05, .5), { hue: ACID.map(c => c * 1.5) }); const q = new THREE.Group(); q.add(build(b, v)); q.visible = false; g.add(q); return q; })();
  o.plates = [.55, -.2, -.95].map((x1, i) => { const b = mesher(2.2), x0 = x1 - .86, [, py] = at(x1, Math.PI / 2, .1), rows = patch(x1, x0, .1 + .02 * i).map((R, r) => R.map(([x, y, z]) => [x - x1, y - py + (r === 2 ? .07 : 0), z])); b.at(0, 0, 0); b.grid('bone', rows, { hue: IVORY, flip: false, shade: r => [.8, 1.1, 1.5][r] }); b.grid('plate_dark', rows.map(R => R.map(([x, y, z]) => [x, y - .05, z * .97])), { flip: true, tint: .5 }); fang(b, -.5, .04, 0, -.7, .95 - (2 - i) * .13, 0, .26 - (2 - i) * .02, { tint: 1.15 }); const q = new THREE.Group(); q.position.set(x1, py, 0); q.add(build(b, v)); g.add(q); return q; });
  const j = mesher(2), J = o.jaw = new THREE.Group(); j.at(0, 0, 0);
  const bowl = q => [[0, .5, 1.24, -.1], [.9, .66, 1.22, -.16], [2, .56, .98, -.2], [3.1, .36, .6, -.1], [3.8, .1, .16, .08]].map(([x, h, w, y]) => Array.from({ length: 11 }, (_, n) => { const a = Math.PI + (Math.PI) * n / 10; return [x, Math.sin(a) * h * q + y, Math.cos(a) * w * q]; }));
  j.grid('plate_dark', bowl(.93), { flip: false, tint: .4 }); { const R = bowl(1)[0]; both(j, 'plate_dark', [R, R.map(([, , z]) => [0, -.08, z])], { tint: .55 }); }
  j.grid('bone', bowl(1), { hue: IVORY, flip: true, shade: (r, n) => .5 + .5 * Math.abs(Math.cos(n / 10 * 3.14)) });
  j.grid('membrane', [[[0, -.1, 1.15], [0, -.2, 0], [0, -.1, -1.15]], [[2, -.18, .92], [2, -.32, 0], [2, -.18, -.92]], [[3.7, .06, .14], [3.7, .02, 0], [3.7, .06, -.14]]], { flip: true, tint: 1.6 });
  for (const s of [-1, 1]) { for (let i = 0; i < 9; i++) { const x = .5 + i * .37, z = lerp(1.14, .26, i / 8), h = .28 + .24 * Math.abs(Math.sin(i * 2.3)) + (i === 8 ? .3 : 0); fang(j, x, -.2, z * s, .05, h * 1.4, -.02 * s, .14, { hue: [1.2, 1.2, 1.02], tint: 1.25 }); } j.at(0, 0, 0); j.lathe('bronze', [[.34, 1.1], [.34, 1.42], [.2, 1.5], [0, 1.5]], 10, { tint: 1.3 }); }
  J.add(build(j, v)); J.position.set(-.35, -.62, 0); g.add(J);
  v.scene.add(g); return o;
}
// Soft places: a lamp in a bronze socket, or on the hooks, a grip.
function bulb(v, f) {
  const g = new THREE.Group(), m = mesher(3), r = f.r * .86; m.at(0, 0, 0);
  if (f.k2 === 'flank') { m.lathe('bronze', [[r * 1.25, -.5], [r * 1.35, 0], [r * 1.2, .18], [r * .95, .1], [r * .9, -.2]], 16, { tint: 1.4 }); for (let i = 0; i < 6; i++) { const a = i * 1.047; m.at(Math.cos(a) * r * 1.22, Math.sin(a) * r * 1.22, .1, a - Math.PI / 2); m.plate('bone', [[-.22, -.1], [.22, -.1], [.05, .5], [-.05, .5]], -.05, .12, .04, { hue: IVORY }); } }
  else if (f.k2 === 'hook') { m.lathe('bronze', [[r * 1.25, -.5], [r * 1.35, 0], [r * 1.2, .18], [r * .95, .1], [r * .9, -.2]], 16, { tint: 1.4 }); for (const s of [-1, 1]) for (const z of [-.7, .7]) { m.at(0, 0, 0); m.tube('bone', [[0, s * .9, z * .8 - 1], [.5, s * 2.2, z * 1.5 - 1], [1.5, s * 3.3, z * 1.2 - 1], [2.6, s * 3.7, z * .5 - 1]], u => lerp(.34, .05, u), 8, { hue: IVORY }); m.at(.3, s * 1.7, z * 1.25 - 1); m.lathe('bronze', [[.42, -.2], [.42, .2], [.2, .3], [0, .3]], 9, { tint: 1.3 }); } }
  else { m.lathe('bronze', [[r * 1.15, -.9], [r * 1.25, -.7], [r * 1.05, -.5]], 14, { axis: 'y', tint: 1.4 }); for (let i = 0; i < 7; i++) { const a = i * .9; m.at(0, 0, 0); m.tube('bone', [[Math.cos(a) * r * 1.1, -.8, Math.sin(a) * r * 1.1], [Math.cos(a) * r * 1.3, 0, Math.sin(a) * r * 1.3], [Math.cos(a) * r * .8, r * 1.0, Math.sin(a) * r * .8]], u => lerp(.17, .03, u), 5, { hue: IVORY }); } }
  const c = mesher(3), lamp = new THREE.Group(); orb(c.at(0, 0, 0), r * .8, 0, 0, 0, [.5, 1, .1], 1.5); lamp.add(build(c, v)); g.add(build(m, v), lamp); v.scene.add(g); return { g, lamp };
}

// The body is a lot of bone. It's built once, while nobody's looking, and kept, with
// its bulbs and the ribs it breaks. The level's warm-up pass makes a Wyrm and draws
// it: that first time every part is shown, so all of it is on the card already.
// A soft patch of shadow to go between RIG and pale bone.
const veil = () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { k: { value: 0 } }, vertexShader: 'varying vec2 q; void main(){ q = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 q; uniform float k; void main(){ float a = smoothstep(1., .25, length(q)); gl_FragColor = vec4(.006, .012, .022, a * k); }' })); m.renderOrder = 1.5; m.frustumCulled = false; m.scale.set(7.4, 6.4, 1); return m; };
let kit = null;
// What joins the head to the rest: rings of gristle, each half in the next, strung between the inside
// of the skull and the inside of the first plate. However it turns, there's something in between.
const GULLET = 7;
function gullet(v) {
  const g = new THREE.Group(), p = Array.from({ length: GULLET }, (_, i) => { const m = mesher(2.4), k = 1 + .05 * Math.sin(i * 2.1); m.at(0, 0, 0); m.lathe('membrane', [[.5, -.66], [.86, -.5], [.99, -.16], [.99, .16], [.86, .5], [.5, .66]].map(([r, x]) => [r * k, x]), 14, { axis: 'x', flip: true, tint: 1.15, shade: r => [.4, .7, 1, 1, .7, .4][r] }); m.lathe('plate_dark', [[.97, -.17], [1.07, -.1], [1.07, .1], [.97, .17]].map(([r, x]) => [r * k, x]), 14, { axis: 'x', flip: true, tint: 1.3 }); const o = new THREE.Group(); o.add(build(m, v)); g.add(o); return o; });
  v.scene.add(g); return { g, p };
}
export function prime(v) { if (kit?.v !== v) { kit = { v, S: Array.from({ length: SEGS }, (_, i) => segment(v, i)), H: skull(v), G: gullet(v), bits: debris(v), veil: veil(), bulbs: {}, gates: new Map(), shown: false }; shelve(); v.r.compile(kit.veil, v.cam.c, v.scene); } return kit; }
const CALM = { flash: 0 };
const shelve = () => { for (const o of [...kit.S, kit.H, kit.G]) kit.v.scene.remove(o.g); kit.v.scene.remove(kit.veil); kit.bits.clear(); };

BOSS_VIEWS.wyrm = {
  make(v, run, b) {
    const { S, H, G, bits, veil } = prime(v), n0 = new V3(), n1 = new V3(), n2 = new V3(), n3 = new V3(), X1 = new V3(1, 0, 0), used = {}, N = new Map(b.nodes.map(f => { const n = used[f.k2] = (used[f.k2] ?? -1) + 1, pool = kit.bulbs[f.k2] ||= [], o = pool[n] ||= bulb(v, f); v.scene.add(o.g); return [f, o]; })), W = Array.from({ length: SEGS + 1 }, () => new V3()), t = new V3(), side = new V3(), up = new V3(), M = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new V3(), N3 = new V3(), ax = new V3(), nose = new V3(); v.scene.add(veil); v.scene.add(G.g); for (const o of [...S, H]) { v.scene.add(o.g); o.roll = 0; o.up.set(0, 1, 0); }
    // Ribs across its path: a stump above, a stump below, and a span that goes.
    const gates = b.gates.map(g => {
      const key = g.x.toFixed(1) + ',' + g.y.toFixed(1), was = kit.gates.get(key); if (was) { v.scene.add(was.g); return { ...was, q: g }; }
      const G = new THREE.Group(), P = [[-7, -19, -13], [-5, -12, -5], [-2.2, -6, -.4], [0, 0, .9], [1.8, 6, -.2], [3.4, 12, -5], [4.4, 19, -14]].map(([x, y, d]) => bend(run.path, g.x + x, g.y + y, d)), C = new THREE.CatmullRomCurve3(P), part = (a, z, taper) => { const m = mesher(.55), n = 12, T = Array.from({ length: n + 1 }, (_, i) => C.getPoint(lerp(a, z, i / n)).toArray()); m.at(0, 0, 0); m.tube('bone', T, u => 1.5 * (1 + .12 * Math.sin(u * 9 + g.n)) * (taper > 0 && u > .8 ? lerp(1, .35, (u - .8) * 5) : taper < 0 && u < .2 ? lerp(.35, 1, u * 5) : 1), 11, { hue: IVORY, tint: .95 }); const q = C.getPoint(lerp(a, z, .5)); const o = build(m, v); G.add(o); return o; };
      let tip = .5; while (tip < .64 && C.getPoint(tip).y < g.Y - .05) tip += .002; part(0, .37, 1); part(tip + .085, 1, 0); const low = part(tip, tip + .105, -1), mid2 = part(.35, tip + .02, 0); v.scene.add(G); kit.gates.set(key, { g: G, mid: mid2, low }); return { g: G, mid: mid2, low, q: g };   // low: how far down the upper stump hangs. Whoever runs into it breaks that off
    });
    let spin = 0, dust = 0, rush = 0, bare = 0, gape = 0; v.wyrm = { bits }; const back = new Float32Array(SEGS + 1);
    const out = x => { const h = (run.path.heading(x - 1.5) + run.path.heading(x + 1.5)) / 2; return N3.set(Math.sin(h), 0, Math.cos(h)); };   // straight out of the picture, at x
    const place = (o, a, z, along, dt, roll, rear) => { // origin between two joints, x from z to a. rear: its back stays its back, even past the vertical
      t.subVectors(a, z).normalize(); if (rear) up.crossVectors(rear, t); else up.copy(UP).addScaledVector(t, -t.y); if (up.lengthSq() < .06) up.copy(o.up).addScaledVector(t, -o.up.dot(t)); up.normalize(); o.up.lerp(up, dt ? 1 - Math.exp(-14 * dt) : 1).addScaledVector(t, -o.up.dot(t)).normalize();
      side.crossVectors(t, o.up).normalize(); M.makeBasis(t, o.up, side); o.g.quaternion.setFromRotationMatrix(M); if (roll) o.g.quaternion.multiply(q.setFromAxisAngle(c.set(1, 0, 0), roll)); o.g.position.lerpVectors(z, a, along);
    };
    // The gullet, along a curve that leaves the skull straight back and goes into the first plate straight on.
    const neck = b => {
      n0.set(-.75, .06, 0).applyQuaternion(H.g.quaternion).add(H.g.position); n1.set(-1.7, .02, 0).applyQuaternion(H.g.quaternion).add(H.g.position); t.subVectors(W[1], W[2]).normalize(); n2.copy(W[1]).addScaledVector(t, .3); n3.copy(W[1]).addScaledVector(t, -1.3);
      for (let i = 0; i < GULLET; i++) {
        const u = i / (GULLET - 1), w = 1 - u, o = G.p[i]; o.position.set(0, 0, 0).addScaledVector(n0, w * w * w).addScaledVector(n1, 3 * w * w * u).addScaledVector(n2, 3 * w * u * u).addScaledVector(n3, u * u * u);
        c.set(0, 0, 0).addScaledVector(n0, -w * w).addScaledVector(n1, w * w - 2 * w * u).addScaledVector(n2, 2 * w * u - u * u).addScaledVector(n3, u * u); if (c.lengthSq() > 1e-6) o.quaternion.setFromUnitVectors(X1, c.normalize().negate());
      }
    };
    return {
      front: 15,   // shots pass before its neck and skull (view.js)
      dispose() { shelve(); for (const o of [...N.values(), ...gates]) v.scene.remove(o.g); v.wyrm = null; },
      update(run, b, dt) {
        const D = v.draw, P = run.path, T = v.t; bits.update(dt); for (const o of gates) {
          const g = o.q, L = o.low; o.mid.visible = !g.hit; L.visible = !g.off || !!g.drop;
          // Shot off, it dangles, swings, and drops: turned about its own middle, moved along the way it falls.
          if (g.drop) { const q2 = g.drop, a = q2.u ? .5 + 1.5 * q2.u : .28 * Math.sin(T * 9) + .16; o.at ??= bend(P, g.X, g.Y + 1.6, .4); q.setFromAxisAngle(out(g.X), -a); L.quaternion.copy(q); L.position.copy(bend(P, q2.x, q2.y + 1.6, .4, t)).sub(c.copy(o.at).applyQuaternion(q)); } else if (L.position.x || L.position.y || L.position.z) { L.position.set(0, 0, 0); L.quaternion.identity(); }
          flash(L, g.f && !g.f.dead ? g.f : CALM);
        }
        // Riding: the air comes past you, and the horizon leans into the turns.
        rush = damp(rush, b.riding && b.aboard ? 1 : 0, 2, dt); v.rush = rush;
        if (rush > .05) { const X = v.cam.x, Y = v.cam.y, W2 = v.cam.view, slope = Math.atan2(b.J[2].y - b.J[8].y, b.J[2].x - b.J[8].x); v.cam.roll += (Math.sin(b.u * .07) * .035 - slope * .02) * rush * dt * 7; for (let i = 0; i < 3; i++) { const x = X + (Math.random() - .5) * W2 * 2, y = Y + (Math.random() - .5) * W2, l = 2.5 + Math.random() * 4; D.streak(x + l, y + l * Math.tan(slope), x, y, .01, .05, [.55, .75, 1], .55 * rush, -4 + Math.random() * 8); } }
        spin = b.smooth ? spin + dt : 0; const roll = spin > 0 && spin < 1.5 ? smooth(0, 1.5, spin) * TAU : 0;
        // RIG is never lost behind it: wherever the body would cross him it bends back
        // out of the way. The head comes all the way in; that's the part to fear.
        const rig = run.p, free = !b.riding && rig.on?.wyrm === undefined;
        for (let i = 0; i <= SEGS; i++) {
          const j = b.J[i], e = Math.hypot(j.x - rig.x, (j.y - rig.y - .9) * 1.1), want = free && i > 0 && j.d > -4.5 ? smooth(6.4, 3, e) * Math.min(1, i / 3) * (j.d + 4.5) : 0;
          back[i] = dt ? damp(back[i], want, 11, dt) : want; bend(P, j.x, j.y, j.d - back[i], W[i]);
        }
        veil.material.uniforms.k.value = .86 * Math.min(1, Math.max(...back) / 2.4); veil.visible = veil.material.uniforms.k.value > .02; P.at(rig.x, rig.y + .95, -1.2, veil.position); veil.quaternion.copy(v.cam.c.quaternion);
        for (let i = 0; i < SEGS; i++) {
          const o = S[i], s = b.segs[i], a = b.J[i], z = b.J[i + 1], dA = i > 1 ? b.J[i - 1].d - a.d : 0, bank = clamp((dA - (a.d - z.d)) * .5, -.7, .7) * (b.riding ? 0 : 1);
          o.g.visible = !s.gone && i > 0; if (!o.g.visible) continue; o.roll = damp(o.roll, bank, 5, dt); place(o, W[i], W[i + 1], .5, dt, o.roll + (roll ? Math.max(0, roll - i * .12) : 0), b.riding && i < 4 ? out(a.x) : null);
          for (let h = 0; h < 2; h++) { o.half[h].visible = !s.broken; o.half[h].rotation.x = (h ? -1 : 1) * (s.open * 1.15 + (s.shut > 0 ? .1 + Math.sin(T * 60) * .04 : 0)); }
          o.wreck.visible = s.broken; const sp = Math.max(s.spine, s.warn > 0 ? .16 + .2 * s.warn + .03 * Math.sin(T * 55) : 0); o.blades.visible = sp > .03; o.blades.position.y = (BACK - .16) * o.k - 1.1 * (1 - sp); o.blades.scale.y = Math.max(.02, sp);
          const m = { x: (a.x + z.x) / 2, y: (a.y + z.y) / 2, d: (a.d + z.d) / 2 }, near = Math.abs(m.d) < 2;
          if (near && s.warn > 0) { // the spikes' own outline, growing where they'll stand. Pointed, and nothing round or flickering: that's what his fire looks like
            const w = s.warn, y = BACK - .02; D.beam(z.x, z.y + y + .06, a.x, a.y + y + .06, .05 + .05 * w, POINT, .5 + .5 * w, 1.05); for (let n = 0; n < 5; n++) { const e = (n + .5) / 5, x = lerp(z.x, a.x, e), q = lerp(z.y, a.y, e) + y, h2 = (.35 + 1.15 * w) * (n % 2 ? .82 : 1); for (const o2 of [-.13, 0, .13]) D.streak(x + o2, q, x + o2 * .15 - .1 * w, q + h2, .11, .02, POINT, .5 + .5 * w, 1.05); }
          }
          if (near && s.shut > 0) { D.glow(m.x, m.y + 1.3, 1.7, WARM, .55, .4); if (Math.random() < .5) v.fx.smoke(m.x, m.y + 1.4, 1, [.5, .55, .5], 1, { vy: 4, w: .4, op: .4, life: .5 }); }
          if (near && s.shedT > 0) D.glow(m.x, m.y - 1.3, .4 + 1.1 * (1 - s.shedT * 2), AMBER, .9, .6);
          if (s.broken && Math.random() < .3 && near) v.fx.spark(v.fx.at(m.x, m.y + .4, .6), v.fx.dir(m.x, (Math.random() - .5) * 3, 3 + Math.random() * 3, 2), [1.2, 2, .3], .5, .04, 18);
          c.copy(o.g.position); D.world(GLOW, c.addScaledVector(up.set(0, -1, 0), .3), 1.3, ACID, .02 + .05 * Math.max(0, Math.sin(T * 3 - i * .7)));
        }
        for (let i = b.left - 1; i > 0; i--) if (!b.segs[i].gone) { const w = W[i + 1]; if (b.left < SEGS) D.world(GLOW, w, 1.4, [1, .5, .1], .3); break; }
        H.g.visible = !b.segs[0].gone; G.g.visible = H.g.visible && !b.segs[1].gone;
        S[0].g.visible = false;
        if (H.g.visible) {
          // Its neck points it (see curl in the sim); past the vertical it rolls over, so
          // that it looks at you the right way up.
          const A = b.axis, n = out(b.J[0].x), turned = b.bend[0], over = b.riding ? Math.PI * smooth(1.3, 2.2, Math.atan2(b.face.y, b.face.x)) : 0;
          ax.set(n.z * A.x + n.x * A.d, A.y, -n.x * A.x + n.z * A.d); nose.subVectors(W[0], W[1]).normalize(); if (turned > .001) nose.applyAxisAngle(ax.normalize(), turned);
          place(H, nose.add(W[1]), W[1], 0, dt, over, b.riding ? n : null); H.g.position.lerpVectors(W[1], W[0], .82); if (b.nod > .01) H.g.position.y -= .8 * b.nod;
          neck(b);
          // Open: the plates stand up one behind the other, and shiver. The ones it has lost stay lost.
          { const on = b.open > 0; gape = on ? Math.min(1, gape + (dt || 0) * 7) : Math.max(0, gape - (dt || 0) * 9); H.brain.visible = gape > .04; H.plates.forEach((q, i) => { q.visible = i < 3 - (b.bald || 0); q.rotation.z = -gape * (1.05 - .16 * i) - (gape > .3 ? .05 * Math.sin(T * 38 + i * 2) : 0); }); }
          const k0 = smooth(.08, .5, turned), o = S[0]; o.g.visible = k0 > 0; // the piece of neck the skull covers while it looks ahead
          if (o.g.visible) { o.wreck.visible = o.blades.visible = false; for (const h of o.half) { h.visible = true; h.rotation.x = 0; } place(o, W[0], W[1], lerp(.55, .4, k0), dt, 0, b.riding ? n : null); o.g.scale.set(.66, 1, 1).multiplyScalar(lerp(.55, .92, k0)); }
          H.jaw.rotation.z = -.78 * b.jaw - .1 * (b.scald || 0) * (1 + Math.sin(T * 31)) - (b.shudder ? Math.sin(T * 70) * .06 * b.shudder : 0);
          const E = .5 + .5 * (b.glow || 0) + b.eye * .3 + 1.6 * bare; for (const [x, y, z, r] of H.eyes) { c.set(x, y, z).applyMatrix4(H.g.matrixWorld.compose(H.g.position, H.g.quaternion, H.g.scale)); D.world(GLOW, c, r * 4, GREEN, E * .4); }
          if (b.jaw > .2) { c.set(1.5, -.7, 0).applyMatrix4(H.g.matrixWorld); D.world(GLOW, c, 1 + 2.4 * b.jaw, GREEN, .35 * b.jaw + .5 * (b.glow || 0)); if (b.glow > 0) D.world(ORB, c, .5 + .8 * b.glow, HOT, b.glow); }
        }
        for (const [f, o] of N) {
          const nape = f.k2 === 'nape', i = Math.max(0, f.seg), s = b.segs[i], base = nape ? S[1] : S[i]; o.g.visible = !f.dead && !s.gone && (f.k2 !== 'ride' || b.phase !== 'arrive') && (f.k2 !== 'hook' || b.phase === 'mouth'); if (f.k2 === 'hook') { o.out = f.bare ? Math.min(1, (o.out ?? 0) + dt * 1.8) : 0; if (o.out <= 0) o.g.visible = false; o.g.scale.setScalar(smooth(0, 1, o.out) || 1); } if (!o.g.visible) continue;
          o.g.quaternion.copy(base.g.quaternion); if (f.k2 === 'flank' || f.k2 === 'hook') { c.set(0, .05, 1.25); const s2 = Math.sign(c.clone().applyQuaternion(o.g.quaternion).dot(t.subVectors(v.cam.c.position, base.g.position))) || 1; c.z *= s2; if (s2 < 0) o.g.quaternion.multiply(q.setFromAxisAngle(up.set(0, 1, 0), Math.PI)); } else c.set(nape ? 1.5 : 0, f.out * (nape ? .95 : 1), 0);
          o.g.position.copy(c.applyQuaternion(base.g.quaternion)).add(base.g.position); const u = f.hp / f.max, beat = .5 + .5 * Math.sin(T * (9 - 5 * u) + i), live = !f.ghost, wide = o.wide = dt ? damp(o.wide ?? 0, live ? 1 : 0, live ? 13 : 7, dt) : +live, k = 1 + .1 * beat + .35 * (f.charge || 0) + (b.lies ? .25 * beat : 0); o.lamp.scale.setScalar(lerp(.34, k, wide)); flash(o.lamp, f);   // out of reach it shuts them: a small dark bead
          D.world(GLOW, o.g.position, f.r * lerp(.8, 2.3, wide) * k, u < .35 && wide > .5 ? [2.4, .9, .15] : GREEN, lerp(.05, .38 + .25 * beat + .4 * (f.charge || 0), wide));
          if (f.k2 === 'hook' && b.hold) for (const s2 of [-1, 1]) if (Math.random() < .35) v.fx.spark(v.fx.at(f.x + 1.6, f.y + f.r + s2 * 3.4, .3), v.fx.dir(f.x, 6 + Math.random() * 7, (Math.random() - .5) * 5, 1), [2.2, 1.5, .5], .4, .04, 8);
        }
        if (!kit.shown) { kit.shown = true; for (const o of [...S, H, ...N.values(), ...gates]) o.g.traverse(x => { x.visible = true; }); veil.visible = true; bits.show(); }
        // Tells on the ground.
        if (b.lane) { const L = b.lane, k = L.k, y = L.y + .12, a = Math.min(L.from, L.to), z = Math.max(L.from, L.to); /* No blinking: they're as wide as the picture (tools/strobe.mjs). They swell, and light runs along them the way it will come. */ for (const [e, w] of [[.1, .05], [2.6, .03]]) { D.beam(a, y + e, z, y + e, w + .07 * k, AMBER, .16 + .62 * k, .8); for (let n = 0; n < 4; n++) { const u = (T * 1.6 + n / 4) % 1, x = lerp(L.from, L.to, u), h = L.s * 2.6; D.beam(x - h, y + e, x, y + e, w + .05 + .1 * k, FIRE, .9 * k * Math.sin(Math.PI * u), .7); } } for (let n = 0; n < 5; n++) { const u = (T * 2.2 + n / 5) % 1, x = lerp(L.from, L.to, u); D.streak(x - L.s * 3, y + .5 + (n % 3) * .8, x, y + .5 + (n % 3) * .8, .02, .12, FIRE, .8 * k * (1 - u), .4); } dust -= dt; if (dust < 0) { dust = .035; const x = lerp(a, z, Math.random()); v.fx.smoke(x, y, 1, [.55, .52, .48], 1, { vx: L.s * 5, vy: 1.5, w: .4, op: .5 * k, life: .6 }); } D.sprite(STAR, L.from + L.s, y + 1.2, 1 + 3.5 * k, FIRE, k, .5, T * 3); }
        if (b.doomed && !b.doomed.done) { const q = b.doomed, y = q.y + .16; for (const [e, w] of [[0, .07], [.5, .03]]) D.beam(q.x0 + .3, y + e, q.x1 - .3, y + e, w + .08 * q.k, AMBER, (.22 + .68 * q.k) * (.85 + .15 * Math.sin(T * 14)), .8); }
        if (b.mark) {
          const m = b.mark, r = lerp(3.4, 1.3, m.k); for (let n = m.up === null ? 1 : 0; n < 2; n++) { const y = n ? m.y : m.up; D.sprite(RING, m.x, y + .5, r, FIRE, .4 + .6 * m.k, .4, 0, .6); D.streak(m.x - r, y + .08, m.x + r, y + .08, .1, .1, AMBER, .5 + .5 * m.k, .7); D.glow(m.x, y + .4, 1.6, AMBER, .5 * m.k, .3); }
          // From below: sparks show how far up it goes, through whatever's there.
          if (m.rise) for (let n = 0; n < 8; n++) { const u = (T * (.9 + m.k) + n / 8) % 1; D.glow(m.x + Math.sin(n * 2.4) * .8, m.y + .4 + u * 8.4, .34 + .3 * m.k, AMBER, (.3 + .7 * m.k) * Math.sin(Math.PI * u), .9); }
        }
        // Its teeth are stuck: the skull is the lamp now, and rings close in on it. Green: shoot it.
        bare = b.stuck ? Math.min(1, bare + dt * 9) : Math.max(0, bare - dt * 5);
        if (bare > .01) {
          const m = brow(b), p = .75 + .25 * Math.sin(T * 17); D.glow(m.x, m.y, 3.6, GREEN, .3 * bare * p, -1.4); D.glow(m.x, m.y + .5, 1.5, HOT, .3 * bare * p, 1.7);
          for (let n = 0; n < 2; n++) { const u = (T * 1.7 + n * .5) % 1; D.sprite(RING, m.x, m.y, lerp(4.2, 1.9, u), HOT, Math.sin(Math.PI * u) * .6 * bare, 1.8, 0, .9); }
        }
        // It roars at the rib in front of it: rings run ahead, and the rib shakes.
        for (const o of gates) if (o.q.roar > 0) { const g = o.q, m = mouth(b), u = 1 - g.roar / .45; for (let n = 0; n < 3; n++) { const w = clamp(u * 1.5 - n * .16, 0, 1); if (w > 0 && w < 1) D.sprite(RING, lerp(m.x, g.x, w), lerp(m.y, g.y, w), 1 + 2.4 * w, HOT, .8 * (1 - w * .6), .8, 0, .7); } D.glow(g.x, g.y, 3.4, AMBER, .6 * u, 1.2); }
        // Its head feels the fire: cracks light up in the skull, and it winces. A little, but one sees it.
        if (b.scald > .02 && H.g.visible) for (let n = 0; n < 5; n++) { const A2 = n * 1.7 + .6, r0 = .25 + .12 * n, r1 = r0 + .5 + .5 * b.scald, z2 = n % 2 ? 1.28 : -1.28; c.set(-.5 + Math.cos(A2) * r0, .55 + Math.sin(A2) * r0 * .7, z2).applyMatrix4(H.g.matrixWorld); t.set(-.5 + Math.cos(A2 + .25) * r1, .55 + Math.sin(A2 + .25) * r1 * .7, z2 * .98).applyMatrix4(H.g.matrixWorld); D.world(GLOW, c, .8, HOT, .9 * b.scald); D.world(GLOW, t, .5, GREEN, .8 * b.scald); c.lerp(t, .5); D.world(GLOW, c, .62, HOT, .8 * b.scald); }
        // The skull is open: light comes out of it, and small rings close in on it. Fire counts now, and one sees for how long.
        if (gape > .05 && b.riding) { const m = brow(b), y = m.y + 1.2, p = .7 + .3 * Math.sin(T * 19), left = clamp(b.open / 3, 0, 1); D.glow(m.x - .5, y, 1.7 * gape, GREEN, .4 * p * gape, 1.4); D.glow(m.x - .4, y - .1, .7 * gape, HOT, .5 * p * gape, 1.6); D.sprite(RING, m.x - .5, y - .1, .9 + 1.5 * left, HOT, .75 * gape, 1.7, 0, .88); }
        // A stump in your way. Orange, at head height, all the way to you: whatever's above that line gets hit.
        // Its green heart is the other answer: shoot it off.
        if (b.low) {
          const L = b.low, k = L.k, p = .7 + .3 * Math.sin(T * 22), x0 = rig.x + 1.3, y0 = rig.y + 1.45, x1 = L.x - .9, y1 = L.y + .12;
          if (x1 > x0) {
            // It comes from the stump and is gone before it gets to him: one that starts at his gun would be his own.
            for (let n = 0; n < 8; n++) { const u = (T * 1.1 + n / 8) % 1, e = Math.min(1, u * 8) * (1 - u); D.glow(lerp(x1, x0, u * .8), lerp(y1, y0, u * .8), .4 + .35 * k * (1 - u), AMBER, (.45 + .55 * k) * Math.min(1, e * 1.7), 1.2); }   // the same sparks as before the spikes
            for (let n = 0; n < 4; n++) { const u = (T * 1.9 + n / 4) % 1, v0 = Math.max(0, u - .16); D.streak(lerp(x1, x0, v0), lerp(y1, y0, v0) + .17, lerp(x1, x0, u), lerp(y1, y0, u) + .17, .02, .15, FIRE, k * Math.sin(Math.PI * u), 1.2); }
          }
          if (L.hp > 0) { const r = 1 + .5 * (1 - L.hp); D.glow(L.x, L.y + 1.25, 1.5 * r, GREEN, .75 * p, 2); D.glow(L.x, L.y + 1.25, .6 * r, HOT, .9, 2.1); const u = (T * 1.6) % 1; D.sprite(RING, L.x, L.y + 1.25, lerp(2.4, 1, u), HOT, Math.sin(Math.PI * u) * .7, 2, 0, .85); }
          for (const e of [-.75, 0, .75]) D.glow(L.x + e, L.y + .2 + Math.abs(e) * .3, .85, AMBER, .95 * k * p, 1.5);
          D.streak(L.x - .95, L.y + .22, L.x + .95, L.y + .22, .1, .1, FIRE, k, 1.6);
          for (let n = 0; n < 5; n++) { const u = (T * 2.1 + n * .37) % 1, x = L.x + (n - 2) * .42; D.streak(x, L.y - u * 1.2, x, L.y - .4 - u * 1.2, .02, .1, FIRE, Math.sin(Math.PI * u) * k, 1.5); }
        }
        // Its back, waiting: the edge you can stand on, and light falling into the gap.
        if (b.lies) {
          const L = b.lies, on = Math.min(1, L.k * 9), pulse = .6 + .4 * Math.sin(T * 7); for (const f of b.floors) if (f.live && f.x1 > L.x0 - 2 && f.x0 < L.x1 + 2) D.beam(f.x0, f.y0 + .06, f.x1, f.y1 + .06, .05, [2.2, 2.3, 2.1], .85 * on * pulse, .9);
          for (let n = 0; n < 4; n++) { const u = (T * 1.5 + n * .25) % 1, x = lerp(L.x0 + 1, L.x1 - 1, (n + .5) / 4), y = b.L.nest.y + 2.4 - u * 5.2; D.streak(x, y + .8, x, y, .02, .1, [2, 2.1, 1.9], Math.sin(Math.PI * u) * .8 * on, .9); }
        }
        if (b.hold) { const M2 = b.L.mouth, x = M2.x0 + M2.hx, y = M2.y + M2.hy, k = -b.blow; for (let n = 0; n < 5; n++) { const a = Math.random() * TAU, r = 5 + Math.random() * 7; D.streak(x - 15 - Math.random() * 12, y + Math.sin(a) * r, x - 2, y + Math.sin(a) * r * .5, .01, .06, [1.1, .62, .4], .6 * k, Math.cos(a) * 4); } }
        if (b.way) { const M2 = b.L.mouth, x = M2.x0 + (M2.lift[0] + M2.lift[1]) / 2; D.glow(x, M2.y + .3, 3, [.5, 1.2, 1.6], .35 + .15 * Math.sin(T * 4), 0); }
      },
    };
  },
};

// Big pieces that come off and tumble: long splinters of rib, pale where they broke.
function splinter(i) {
  const m = mesher(2.4), L = 1.7 + (i * .77 % 1) * 1.1, r = n => .5 + .5 * Math.sin(i * 12.9 + n * 7.7), N = 6;
  const bone = (x0, x1, w, h, y, z, n) => { // a shaft with flat broken faces, running out to a point at both ends
    const U = [0, .07, .2, .45, .7, .88, 1], R = [.02, .5, .92, 1, .84, .42, .015]; m.at(0, 0, 0);
    m.grid('bone', U.map((u, k) => Array.from({ length: N + 1 }, (_, j) => { const a = (j % N) / N * 6.283 + n, q = R[k] * (.72 + .5 * r(j % N + k * .4 + n)); return [lerp(x0, x1, u) + (k > 3 || k < 2 ? (r(j % N + n * 3) - .5) * .5 : 0), y + Math.sin(a) * h * q + (u - .5) ** 2 * .5, z + Math.cos(a) * w * q]; })), { wrap: true, flip: true, hue: [1.08, 1.05, .96], tint: 2.5, shade: (k, j) => (j % 2 ? .85 : 1.15) });
  };
  bone(-L, L, .34, .44, 0, 0, i); bone(-L * .15, L * 1.25, .13, .17, .24, .12, i + 2); bone(-L * 1.2, -L * .1, .12, .15, -.2, -.1, i + 5);
  return m;
}
function debris(v) {
  const kinds = Array.from({ length: 5 }, (_, i) => build(splinter(i), v)), pool = []; for (let i = 0; i < 26; i++) { const g = kinds[i % 5].clone(); g.visible = false; pool.push({ g, t: 9, life: 0, v: new V3(), w: new V3() }); }
  let k = 0;
  return {
    throw(p, vel, s = 1, life = 2.2) { const o = pool[k++ % pool.length]; v.scene.add(o.g); o.g.position.copy(p); o.v.copy(vel); o.w.set(Math.random() * 6 - 3, Math.random() * 6 - 3, Math.random() * 6 - 3); o.g.scale.set(s * (1 + Math.random() * .6), s * .8, s); o.t = 0; o.life = life; o.g.visible = true; },
    update(dt) { for (const o of pool) if (o.g.visible) { o.t += dt; if (o.t > o.life) { o.g.visible = false; continue; } o.v.y -= 26 * dt; o.g.position.addScaledVector(o.v, dt); o.g.rotation.x += o.w.x * dt; o.g.rotation.y += o.w.y * dt; o.g.rotation.z += o.w.z * dt; } },
    clear() { for (const o of pool) o.g.visible = false; },
    show() { for (const o of pool) { v.scene.add(o.g); o.g.visible = true; } },
  };
}

// Spat over its shoulder: a wet lump, and the string it draws.
BOLT_VIEWS.gob = (v, b) => { const D = v.draw, l = Math.hypot(b.vx, b.vy) || 1, w = .5 + .06 * Math.sin(b.t * 31), x = b.vx / l, y = b.vy / l; D.streak(b.x - x * 1.5, b.y - y * 1.5, b.x, b.y, .02, .3, GREEN, .8, .3); D.sprite(ORB, b.x, b.y, w, HOT, 1, .3); D.glow(b.x, b.y, 1, GREEN, .6, .3); };
BOLT_VIEWS.quill = (v, b) => { const D = v.draw; D.streak(b.x, b.y + 1.1, b.x, b.y - .3, .02, .16, GREEN, 1, .3); D.glow(b.x, b.y, .7, GREEN, .5, .3); };
BOLT_VIEWS.shard = (v, b) => { const D = v.draw, a = b.t * (b.spin || 4), c = Math.cos(a) * .55, s = Math.sin(a) * .55; D.beam(b.x - c, b.y - s, b.x + c, b.y + s, .3, [1.5, 1.35, 1.1], 1, .3); D.streak(b.x - 2.4, b.y, b.x, b.y, .02, .34, [1.4, .7, .35], .7, .2); D.glow(b.x, b.y, .9, [1.5, .7, .3], .5, .3); };

const R = (a, b) => a + (b - a) * Math.random(), BONE = [.62, .58, .5], DUST = [.5, .47, .43];
when('wyrmPop', (v, e, run, fx, cam) => { fx.boom(e.x, e.y, 2.9, GREEN); fx.burst(e.x, e.y, 40, HOT, 17, { life: .7 }); fx.ring(fx.at(e.x, e.y, 1), .4, 7, GREEN, .5); fx.light(fx.at(e.x, e.y, 3), GREEN, 90, 15, .3); for (let i = 0; i < 4; i++) v.wyrm?.bits.throw(fx.at(e.x, e.y, e.d || 0), fx.dir(e.x, R(-8, 8), R(4, 13), R(2, 8)), .55); cam.kick = 1; });
when('wyrmGate', (v, e, run, fx, cam) => {
  for (let i = 0; i < 9; i++) v.wyrm?.bits.throw(fx.at(e.x + R(-1.5, 1.5), e.y + R(-5, 5), R(-1, 2)), fx.dir(e.x, R(2, 16), R(-3, 12), R(1, 9)), R(.6, 1.25), 2.6);
  for (let i = 0; i < 4; i++) fx.boom(e.x + R(-1, 1), e.y + R(-4, 4), 2.2, WARM, { chunks: 0 }); for (let i = 0; i < 9; i++) v.wyrm?.bits.throw(fx.at(e.x + R(-1, 1), e.y + R(-4, 4), R(0, 2)), fx.dir(e.x, R(-2, 18), R(-2, 14), R(2, 9)), R(.28, .5), 1.8); fx.smoke(e.x, e.y, 26, BONE, 9, { w: 1.5, op: .55, life: 1.6, r: 4 }); fx.ring(fx.at(e.x, e.y, 0), 1, 12, [1.2, 1.1, .9], .45, .8); cam.kick = 1; });
when('wyrmTail', (v, e, run, fx) => { v.wyrm?.bits.throw(bend(run.path, e.x, e.y, e.d), new V3(R(-4, 4), R(0, 5), R(-4, 4)), .8, 3); fx.boom(e.x, e.y, 1.6, GREEN, { chunks: 0 }); });
when('ribSnap', (v, e, run, fx, cam) => {
  const F = run.T.floors.filter(f => (e.nest ? f.nest : f.rib === e.rib)), x0 = e.x0 ?? Math.min(...F.map(f => f.x0)), x1 = e.x1 ?? Math.max(...F.map(f => f.x1)), n = e.nest ? 14 : 5;
  for (let i = 0; i < n; i++) { const x = lerp(x0, x1, (i + .5) / n), f = F.find(q => x >= q.x0 && x <= q.x1) || F[0], y = run.T.height(f, x) - .8; v.wyrm?.bits.throw(fx.at(x, y, R(-1.5, .5)), fx.dir(x, R(-3, 3), R(-1, 5), R(-2, 4)), e.nest ? 1.15 : .85, 2.6); if (i < 9) v.wyrm?.bits.throw(fx.at(x + R(-1, 1), y, R(-.5, 1)), fx.dir(x, R(-6, 6), R(2, 9), R(0, 5)), .34, 1.6); fx.smoke(x, y, 5, BONE, 3, { w: 1.1, op: .55, life: 1.3, r: 1.2 }); if (i % 3 === 0) fx.boom(x, y, 1.5, WARM, { chunks: 0 }); }
  cam.shake(e.nest ? 1 : .5); });
when('wyrmGrind', (v, e, run, fx) => { const q = run.boss?.doomed; for (let i = 0; i < (q ? 9 : 6); i++) { const x = q ? R(q.x0 + .5, q.x1 - .5) : run.p.x + R(-12, 12); fx.smoke(x, e.y - 1.6, 1, BONE, .8, { vy: -4, w: .5, op: .5, life: .9 }); fx.spark(fx.at(x, e.y + .1, R(-2, 1)), fx.dir(x, 0, R(2, 6)), [1.6, 1.4, 1], .4, .04, 26); } });
when('wyrmBreach', (v, e, run, fx, cam) => { fx.smoke(e.x, e.y, 14, [.42, .5, .6], 5, { w: 1.6, op: .4, life: 1.2, r: 2, d: -3 }); cam.shake(.3); });
when('wyrmCharge', (v, e, run, fx, cam) => { cam.shake(.35); cam.kick = Math.max(cam.kick, .4); });
when('wyrmBite', (v, e, run, fx, cam) => { fx.smoke(e.x, e.y + .2, 14, DUST, 5, { w: .9, op: .6, life: .9 }); fx.chunks(e.x, e.y + .4, 12, 9, .3); fx.ring(fx.at(e.x, e.y + .3, .5), .5, 6, AMBER, .35); fx.light(fx.at(e.x, e.y + 1.6, 3), AMBER, 45, 12, .2); });
when('wyrmOpen', (v, e, run, fx) => { fx.ring(fx.at(e.x, e.y, (e.d || 0) + 1), .3, 3.4, GREEN, .4); fx.burst(e.x, e.y, 14, GREEN, 8, { life: .4 }); });
when('wyrmNow', (v, e, run, fx) => { fx.ring(fx.at(e.x, e.y, 1.5), .6, 6, HOT, .4); fx.burst(e.x, e.y, 16, HOT, 11, { life: .45 }); fx.light(fx.at(e.x, e.y, 3), GREEN, 80, 13, .35); });
// Bone says no: a small pale ring that closes at once, and chips. Never a flame.
let no = 0;
when('ping', (v, e, run, fx) => { if (run.boss?.k !== 'wyrm' || e.f?.seg === undefined || !e.f?.armor || Math.abs(v.t - no) < .12) return; no = v.t; fx.ring(fx.at(e.x, e.y, .8), .5, .12, [1.5, 1.6, 1.7], .16, .9); fx.chunks(e.x, e.y, 2, 5, .1); });
when('wyrmBare', (v, e, run, fx) => { fx.burst(e.x, e.y, 14, HOT, 10, { life: .4 }); fx.light(fx.at(e.x, e.y, 2), GREEN, 60, 11, .35); });
when('wyrmPlate', (v, e, run, fx, cam) => { fx.boom(e.x, e.y, 2.2, GREEN); fx.burst(e.x, e.y, 26, HOT, 15, { life: .55 }); for (let i = 0; i < 7; i++) v.wyrm?.bits.throw(fx.at(e.x + R(-.7, .7), e.y + R(0, .8), R(-.8, .8)), fx.dir(e.x, R(-14, 2), R(8, 18), R(-2, 9)), i < 2 ? .8 : R(.25, .5), 1.8); cam.kick = Math.max(cam.kick, .8); });
when('wyrmBellow', (v, e, run, fx, cam) => { cam.shake(.3); fx.ring(fx.at(e.x, e.y, 1), .5, 7, HOT, .4); fx.flash(fx.at(e.x, e.y, .8), 3, GREEN, .12); });
when('wyrmCrack', (v, e, run, fx, cam) => { fx.burst(e.x, e.y, 26, HOT, 13, { life: .5 }); fx.ring(fx.at(e.x, e.y, 1), .4, 4.5, GREEN, .35); fx.smoke(e.x, e.y + .8, 8, BONE, 4, { w: .7, op: .5, life: .8 }); cam.kick = Math.max(cam.kick, .4); });
when('wyrmCrown', (v, e, run, fx, cam) => { fx.boom(e.x, e.y, 3, GREEN); fx.ring(fx.at(e.x, e.y, 1), .5, 8, HOT, .5); for (let i = 0; i < 11; i++) v.wyrm?.bits.throw(fx.at(e.x + R(-.8, .8), e.y + R(0, 1.5), R(-.5, 1)), fx.dir(e.x, R(-9, 12), R(4, 14), R(1, 8)), R(.35, .8), 1.7); fx.smoke(e.x, e.y + .6, 14, BONE, 6, { w: 1, op: .55, life: 1 }); fx.light(fx.at(e.x, e.y, 3), GREEN, 90, 15, .3); cam.kick = 1; });
when('wyrmStump', (v, e, run, fx, cam) => { for (let i = 0; i < 9; i++) v.wyrm?.bits.throw(fx.at(e.x + R(-.6, .6), e.y + R(0, 2), R(-.5, 1)), fx.dir(e.x, R(-12, 3), R(1, 10), R(0, 6)), R(.25, .55), 1.4); fx.smoke(e.x, e.y + .8, 12, BONE, 5, { w: .8, op: .55, life: .9 }); fx.ring(fx.at(e.x, e.y + .4, .5), .4, 4, [1.6, 1.5, 1.2], .3); cam.kick = Math.max(cam.kick, .7); });
when('wyrmUnder', (v, e, run, fx) => { fx.ring(fx.at(e.x, e.y, .3), .4, 3.2, [1.6, 1.55, 1.3], .32, .7); });
when('wyrmLie', (v, e, run, fx) => { for (let i = 0; i < 18; i++) fx.smoke(e.x + R(-9, 9), e.y + R(-.5, 1.5), 1, DUST, 2, { vy: R(1, 4), w: .8, grow: 1.8, op: .45, life: 1.1 }); });
when('wyrmBoard', (v, e, run, fx, cam) => { fx.ring(fx.at(e.x, e.y + .3, .5), .5, 5, [2, 2.1, 1.9], .4); fx.smoke(e.x, e.y + .2, 10, DUST, 4, { w: .7, op: .5, life: .7 }); cam.kick = Math.max(cam.kick, .4); });
when('wyrmSpine', (v, e, run, fx) => fx.burst(e.x, e.y + 1.4, 7, AMBER, 9, { a: Math.PI / 2, arc: .5, life: .25 }));
when('wyrmSpit', (v, e, run, fx) => { fx.flash(fx.at(e.x, e.y, .6), 2.2, GREEN, .1); fx.burst(e.x, e.y, 10, GREEN, 10, { a: e.a, arc: .5, life: .3 }); });
when('wyrmFlinch', (v, e, run, fx, cam) => { fx.boom(e.x, e.y, 2.2, GREEN); cam.shake(.4); });
when('wyrmBuck', (v, e, run, fx) => { fx.ring(fx.at(e.x, e.y, 0), .4, 3, [1.4, 1.5, 1.2], .3); fx.smoke(e.x, e.y, 6, DUST, 3, { w: .5, op: .5 }); });
when('wyrmRoar', (v, e, run, fx, cam) => { cam.shake(.5); fx.ring(fx.at(e.x, e.y, 0), 1, 14, [.5, .8, .5], .6, .5); });
when('wyrmCrunch', (v, e, run, fx, cam) => { for (let i = 0; i < 3; i++) v.wyrm?.bits.throw(fx.at(e.x - 2, e.y + R(-2, 2), R(-1, 2)), fx.dir(e.x, R(-14, -4), R(2, 11), R(0, 7)), .5, 1.6); fx.boom(e.x - 1.5, e.y + R(-2, 2), 2, e.i % 2 ? GREEN : WARM, { chunks: 5 }); cam.kick = Math.max(cam.kick, .5); });
when('wyrmCough', (v, e, run, fx, cam) => { const n = e.small ? 10 : 46; for (let i = 0; i < n; i++) { const a = R(-.55, .55), s = R(10, 30); fx.puff(fx.at(e.x - 2, e.y + R(-3, 3), R(-3, 3)), fx.dir(e.x, -Math.cos(a) * s, Math.sin(a) * s, R(-6, 6)), i % 3 ? [.6, .4, .32] : [.4, .45, .4], 1.4, 1.3, 2.4, .5); } if (e.small) return; for (let i = 0; i < 12; i++) v.wyrm?.bits.throw(fx.at(e.x - 2, e.y + R(-3, 3), R(-2, 2)), fx.dir(e.x, R(-34, -14), R(-2, 13), R(-4, 6)), R(.4, 1), 3); fx.light(fx.at(e.x - 5, e.y, 4), WARM, 420, 34, .7); fx.flash(fx.at(e.x - 2, e.y, 1), 11, WARM.map(c => c * 2), .16); cam.kick = 1; });
