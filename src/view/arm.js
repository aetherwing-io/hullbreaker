import { THREE } from './shared.js';
import { Mesher, WARM, ACID } from './mesher.js';
import { clamp, damp, lerp, smooth } from '../core/math.js';
import { height, line, ARM, curl, CURL } from '../sim/arm.js';
import { LET, FALL } from '../sim/bosses/grip.js';
import { hoop, drawHoops } from './hoop.js';

// BRITTLE's arms. Hundreds of plates, all of them moving, so nothing here is built where it
// lies: each part exists once and is drawn as often as there are plates of it (Flock). Where
// a plate lies is read from its floor in every frame, never from the build.
const V3 = THREE.Vector3, FREE = { bends: [], span: () => ({ x: 0, px: 0, pz: 0, c: 1, s: 0 }), mitre: (x, y, d, o) => o.set(x, y, d) };
export const free = (uvk = 1) => { const m = new Mesher(FREE); m.uvk = uvk; m.at(0, 0, 0); return m; };
export const LINK = 3;   // a plate as it is modelled: 3 m along x, from 0. Its top is y = 0

const TW = new THREE.Matrix4();
// Many of a few things. One draw for each material of a part, one list of places for all of them.
export class Flock {
  constructor(mats) { this.mats = mats; this.g = new THREE.Group(); this.p = {}; this.all = []; this.W = null; }   // W: turns whatever is put in while it's set
  part(k, m, cap, o = {}) {
    const at = new THREE.InstancedBufferAttribute(new Float32Array(cap * 16), 16), hue = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); at.setUsage(THREE.DynamicDrawUsage); hue.setUsage(THREE.DynamicDrawUsage);
    const list = m.build(o.mats || this.mats, o).children.map(q => { const i = new THREE.InstancedMesh(q.geometry, q.material, 1); i.instanceMatrix = at; i.instanceColor = hue; i.castShadow = q.castShadow; i.receiveShadow = q.receiveShadow; i.frustumCulled = false; i.count = 0; this.g.add(i); return i; });
    this.all.push(this.p[k] = { at, hue, list, cap, n: 0 }); return this;
  }
  begin() { for (const p of this.all) p.n = 0; }
  put(k, M, r = 1, g = r, b = r) {
    const p = this.p[k]; if (p.n >= p.cap) return; const i = p.n++, a = p.at.array, e = (this.W ? TW.multiplyMatrices(this.W, M) : M).elements, h = p.hue.array; for (let j = 0, o = i * 16; j < 16; j++) a[o + j] = e[j]; h[i * 3] = r; h[i * 3 + 1] = g; h[i * 3 + 2] = b;
  }
  end() {
    for (const p of this.all) { for (const m of p.list) { m.count = p.n; m.visible = p.n > 0; } if (!p.n) continue;
      p.at.clearUpdateRanges(); p.at.addUpdateRange(0, p.n * 16); p.at.needsUpdate = true; p.hue.clearUpdateRanges(); p.hue.addUpdateRange(0, p.n * 3); p.hue.needsUpdate = true; }
  }
}

// ---- where a plate lies ----------------------------------------------------------
const A = new V3(), B = new V3(), X = new V3(), Y = new V3(), Z = new V3(), M = new THREE.Matrix4();
// From A to B, its front turned toward N, as long as it has to be.
export function between(a, b, nx, nz, s = 1, out = M, link = LINK) {
  X.subVectors(b, a); const l = X.length() || 1; X.multiplyScalar(1 / l); Z.set(nx, 0, nz).addScaledVector(X, -(nx * X.x + nz * X.z)).normalize(); Y.crossVectors(Z, X); X.multiplyScalar(l / link);
  return out.makeBasis(X, Y.multiplyScalar(s), Z.multiplyScalar(s)).setPosition(a);
}
export { A as PA, B as PB };
// A thing on that plate, at (0, y, d) and turned about the edge it sits on.
const E = new THREE.Matrix4();
function edge(m, y, d, a) { const c = Math.cos(a), n = Math.sin(a), e = E.elements; e[0] = 1; e[1] = e[2] = e[3] = e[4] = e[7] = e[8] = e[11] = e[12] = 0; e[5] = c; e[6] = n; e[9] = -n; e[10] = c; e[13] = y; e[14] = d; e[15] = 1; return E.premultiply(m); }

// ---- the parts --------------------------------------------------------------------
// Half a barrel with a flat top: [out, up], from the machinery to the white edge. The seams lean, like scales.
const SIDE = [[.44, -1.74], [.82, -1.55], [1.1, -1.18], [1.2, -.76], [1.13, -.36], [.97, -.1]], BACK = -2.75, lean = y => y * .17;
// Four scales are painted on one sheet, two rust and two ivory (studio/tex/tools/cable.py). [u, v] of the lower left corner.
const CELL = [[0, .5], [.5, .5], [0, 0], [.5, 0]];
function plate(n, bare) {   // bare: carries nobody, so no white edge
  const m = free(), g = n > 1 ? .06 : 0, [cu, cv] = CELL[n], uv = (x, v) => [cu + .004 + x / 3 * .492, cv + .004 + v * .492];
  const xs = [[0, -.2], [.03, -.03], [.14, .02], [1.2, .03], [2.4, .02], [2.45, .1], [2.95, .1], [3, -.14]];      // smooth, then a band that lies over the next one
  m.grid('scales', SIDE.map(([d, y]) => xs.map(([x, o]) => [x + lean(y), y, d + g + o])), { shade: (r, c) => [.5, .72, .95, 1.1, 1.2, 1.3][r] * (c === 0 || c === 7 ? .4 : 1), uv: (r, c) => uv(xs[c][0], [0, .15, .36, .6, .83, .985][r]) });
  // The belt: flat, with the same white edge as everything that carries you.
  const top = (x0, x1, y, k) => m.poly('scales', [[x0, y, .86], [x1, y, .86], [x1, y, BACK], [x0, y, BACK]], { shade: [k, k, k * .4, k * .4], uv: [uv(x0, .9), uv(x1, .9), uv(x1, .25), uv(x0, .25)] }); top(0, 2.42, 0, 1.3); top(2.42, 2.98, .02, 1.5);
  if (bare) m.poly('scales', [[.02, -.1, 1 + g], [2.98, -.1, 1 + g], [2.98, .025, .85], [.02, .025, .85]], { shade: [1, 1, 1.25, 1.25], uv: [uv(.1, .9), uv(2.9, .9), uv(2.9, .98), uv(.1, .98)] }); else m.poly('trim_long', [[.02, -.1, 1 + g], [2.98, -.1, 1 + g], [2.98, .025, .85], [.02, .025, .85]], { uv: [[0, .93], [.25, .93], [.25, 1], [0, 1]], tint: 2.1 });
  m.poly('dark', [[2.9, 0, BACK], [.1, 0, BACK], [.1, -1.5, BACK - .1], [2.9, -1.5, BACK - .1]]);
  return m;
}
// The comb. Stiff, all alike, standing up behind you and hanging down in front. Modelled about its edge, so it can bristle.
const spine = (m, P, r) => m.tube('bone_plain', P, u => lerp(r, .012, u ** 1.3), 6, { hue: [1.55, 1.42, 1.12] });
const combs = { back() { const m = free(); for (let i = 0; i < 4; i++) { const x = .42 + i * .72, h = 1.16 + (i % 2) * .16; spine(m, [[x, -.25, -.1], [x + .03, .28, -.16], [x + .1, .74, -.12], [x + .27, h, 0]], .135); } return m; },
  front() { const m = free(); for (let i = 0; i < 4; i++) { const x = .3 + i * .72, h = 1.12 + (i % 2) * .14; m.lathe('plate_dark', [[.2, -.1], [.2, .08], [.13, .14]], 7, { tint: 1.6 }); spine(m, [[x, .08, -.06], [x - .02, -.34, .17], [x - .1, -.76, .22], [x - .28, -h, .1]], .13); } return m; } };
// What it's made of underneath: dark, piped, with a few windows lit. It reaches into the next plate, so a bend shows more of it, never a hole.
function belly() {
  const m = free(1.2), r = (x, s = 1) => [[.62, -.25], [.94, -.5], [.98, -1.1], [.66, -1.6]].map(([d, y]) => [x, y, d * s]);
  m.grid('guts', [3.42, 2.7, .3, -.42].map(x => r(x)), { shade: (i, j) => [.55, 1, 1, .55][i] * [.8, 1.2, 1, .6][j] });
  m.box('guts', -.3, -2.28, -2.1, 3.3, -1.55, .3, .12, { tint: 1.1 }); m.box('plate_dark', .5, -2.42, -1.8, 1, -1.5, .44, .08, { tint: 1.5 }); m.box('plate_dark', 2, -2.42, -1.8, 2.5, -1.5, .44, .08, { tint: 1.5 });
  m.tube('plate_dark', [[-.1, -2.1, .4], [.75, -2.36, .5], [1.5, -2.44, .46], [2.25, -2.36, .5], [3.1, -2.1, .4]], .1, 6, { hue: [1.3, 1.2, 1.1] }); m.tube('bronze', [[-.1, -1.9, .42], [1.5, -2.08, .58], [3.1, -1.9, .42]], .06, 5);
  for (let i = 0; i < 2; i++) m.lamp(1.36 + i * .28, -1.93, .45, .11, .22, [1, .5, .14], 2.2);
  return m;
}
// The same from far away, and in the dark behind the rings: no white edge, so nobody takes it for a road.
function dim(n) {
  const m = free(), [cu, cv] = CELL[n], uv = (x, v) => [cu + .004 + x / 3 * .492, cv + .004 + v * .492], xs = [0, .08, 2.4, 2.5, 2.98];
  m.grid('scales', [[-.9, -2.1], [.8, -1.6], [1.2, -.76], [.95, 0], [-2.75, 0], [-3, -.76], [-2.6, -1.6], [-.9, -2.1]].map(([d, y]) => xs.map((x, c) => [x + lean(y), y, d + (c === 0 ? -.2 : c > 2 ? .08 : 0) * (d > 0 ? 1 : -1)])), { shade: r => [.16, .5, 1, 1.2, .8, 1, .5, .16][r], uv: (r, c) => uv(xs[c], [0, .1, .5, .95, .6, .5, .1, 0][r]) });
  const o = [[-.9, -2.1], [.8, -1.6], [1.15, -.76], [.9, 0], [-2.75, 0], [-3, -.76], [-2.6, -1.6]]; m.poly('dark', o.map(([d, y]) => [.06 + lean(y), y, d]).reverse(), { hue: [2.2, 1.2, .9] }); m.poly('dark', o.map(([d, y]) => [2.94 + lean(y), y, d]), { hue: [2.2, 1.2, .9] });
  for (let i = 0; i < 4; i++) { const x = .4 + i * .72; for (const [y, d, h] of [[-.05, -2.7, 1.35], [-1.2, 1.1, -1.25]]) m.poly('bone_plain', h > 0 ? [[x - .14, y, d], [x + .14, y, d], [x + .3, y + h, d + .1]] : [[x + .14, y, d], [x - .14, y, d], [x - .3, y + h, d + .25]], { hue: [1.5, 1.4, 1.15] }); }
  return m;
}
// Where the plates are gone there's only this left between two of them.
// The end that was torn off: the plate bent open round what still burns inside it. Torn towards -x.
function torn() {
  const m = free(), P = [[-2.75, 0], [-1.5, .04], [0, .04], [.9, -.06], [1.18, -.7], [.9, -1.45], [.1, -2.2], [-1.2, -2.3], [-2.4, -1.9], [-2.95, -.9]], c = [-.9, -1.05], n = P.length;
  P.forEach((p, i) => { const q = P[(i + 1) % n], mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], l = [.9, .35, 1.25, .5, 1.4, .7, 1.1, .4, 1, .55][i], o = 1.12, tip = [-l * .62, c[1] + (mid[1] - c[1]) * o - (mid[1] > -.4 ? .6 : 0), c[0] + (mid[0] - c[0]) * o], a = [.12, p[1], p[0]], b = [.12, q[1], q[0]];
    m.poly('painted', [a, b, tip], { hue: [1.3, .8, .5], shade: [1, 1, .35] }); m.poly('dark', [b, a, tip], { hue: [2, .8, .3], shade: [1, 1, .3] });
    const f = (v, k) => c[k] + (v - c[k]) * .82; m.poly('glow', [[-.06, f(p[1], 1), f(p[0], 0)], [-.06, f(q[1], 1), f(q[0], 0)], [.05, c[1], c[0]]], { hue: [2.4, .62, .1], shade: [.35, .35, 1.6] }); });
  for (const [y, d, l, b] of [[-.8, -.4, 1.5, -.5], [-1.3, -1.2, 2.1, -.9], [-.6, -1.6, 1.2, .3], [-1.6, -.5, 1.7, -1.3]]) m.tube('plate_dark', [[.2, y, d], [-l * .3, y + b * .3 - .15, d + .1], [-l * .5, y + b - .7, d]], u => lerp(.17, .05, u), 6);
  return m;
}
// ---- hooks. Five claws round a palm; it hangs from the arm by a dark, jointed stalk -------------------
// A claw as it holds: down from its root and round what it's holding, which lies along x behind it.
function claw() {
  const m = free(); m.at(0, 0, 0); m.lathe('bronze', [[0, -.17], [.2, -.17], [.24, -.1], [.24, .1], [.2, .17], [0, .17]], 10, { axis: 'x' }); m.tube('plate_dark', [[0, .02, 0], [0, -.34, .17], [0, -.66, .2]], .15, 8, { hue: [1.4, 1.3, 1.2] });
  m.tube('scales', [[0, -.12, .14], [0, -.34, .26], [0, -.6, .27]], u => .13 + .1 * Math.sin(u * 3.1), 8, { hue: [.8, .8, .8] });
  m.tube('bone_plain', [[0, -.52, .2], [0, -.9, .34], [0, -1.32, .3], [0, -1.7, .04], [0, -1.92, -.38]], u => lerp(.24, .012, u ** 1.5), 9, { hue: [1.6, 1.46, 1.16] }); return m;
}
function palm() {
  const m = free(); m.lathe('plate_dark', [[.5, -.6], [.74, -.3], [.8, .1]], 14, { hue: [1.3, 1.2, 1.1] }); m.lathe('painted', [[.8, .06], [.86, .16], [.8, .34], [.56, .48], [.44, .5]], 14, { hue: [1.8, .92, .48] }); m.lathe('bronze', [[.46, .44], [.47, .6], [.4, .66], [.32, .62], [.31, .5]], 14); m.lathe('dark', [[.33, .5], [0, .46]], 12);
  for (let i = 0; i < 5; i++) { const a = Math.PI * (1.15 + i * .175); m.bolt(Math.cos(a) * .68, Math.sin(a) * .68, .4, .06); } m.box('bone_plain', -.62, .34, -.5, .62, .8, .42, .12, { hue: [1.5, 1.4, 1.15] }); for (const x of [-.4, .4]) m.bolt(x, .57, .42, .07);
  m.at(0, 1.05, -.05); m.lathe('bronze', [[0, -.4], [.26, -.36], [.36, -.16], [.36, .16], [.26, .36], [0, .4]], 12, { axis: 'x' }); m.at(0, 0, 0); return m;
}
// What the hands catch hold of in the fall: a bar that stands out from the cable on two struts. Lies along x, under the fingers.
const bar = () => { const m = free(); m.tube('plate_dark', [[-2.5, 0, 0], [0, 0, 0], [2.5, 0, 0]], .34, 12, { hue: [3.2, 3.3, 3.4] }); for (const x of [-2.4, -1.75, 1.75, 2.4]) { m.at(x, 0, 0); m.lathe('bronze', [[.34, -.17], [.52, -.12], [.52, .12], [.34, .17]], 12, { axis: 'x', tint: 1.9 }); } for (const x of [-2.08, 2.08]) { m.at(x, 0, 0); m.tube('plate_dark', [[0, 0, -.15], [0, .25, -4], [0, .9, -10]], .26, 8, { hue: [2.2, 2.35, 2.5] }); m.box('plate_dark', -.26, -.42, -.6, .26, .42, -.1, .06, { tint: 2.6 }); } m.at(0, 0, 0); return m; };
const FIST = { y: 0 };      // where the rolled-up end was drawn last
const heat = (S, hot, t) => { const dt = Math.min(.05, Math.max(0, t - (S.ht ?? t))); S.ht = t; if (hot) { if (!(S.hk > .1)) S.hb = 1; S.hold = .24; } S.hold = Math.max(0, (S.hold || 0) - dt); S.hk = damp(S.hk || 0, S.hold ? 1 : 0, S.hold ? 30 : 4, dt || 1e-6); S.hb = (S.hb || 0) * Math.exp(-7 * dt); return lerp(S.w || 1, 1.5, S.hk) + .95 * S.hb; };
// Its lid. An eye that's shut can't be hurt, and nobody should think so.
const lid = () => { const m = free(); m.lathe('painted', [[.36, .5], [.33, .61], [.2, .7], [0, .73]], 14, { hue: [1.15, .62, .36] }); m.box('dark', -.31, -.028, .56, .31, .028, .735, .01); for (const x of [-.36, .36]) { m.at(x, 0, .52); m.bolt(0, 0, 0, .06); } m.at(0, 0, 0); return m; };
// A metre of thin cable, along x.
const wire = () => { const m = free(); m.tube('plate_dark', [[-.03, 0, 0], [.5, 0, 0], [1.03, 0, 0]], .085, 6, { hue: [.7, .72, .75] }); return m; };
const eye = () => { const m = free(); m.lathe('glow', [[.3, .5], [.24, .6], [.12, .66], [0, .67]], 12); return m; };
// Half a lid, the upper one. It turns about the eye's own axis (0, 0, HINGE), back into the palm. Only the last hand has two of them: it can half close its eye.
const HINGE = .45, half = () => { const m = free(), P = [[.41, .02], [.4, .1], [.34, .21], [.2, .285], [.03, .31]]; m.grid('painted', P.map(([q, z]) => Array.from({ length: 11 }, (_, i) => { const a = Math.PI * i / 10; return [Math.cos(a) * q, Math.sin(a) * q, z]; })), { hue: [1.25, .68, .38] }); m.tube('dark', [[-.4, .01, .05], [-.3, .01, .24], [0, .01, .315], [.3, .01, .24], [.4, .01, .05]], .022, 5); return m; };
// A metre of stalk, along x.
const stalk = () => { const m = free(); m.tube('plate_dark', [[-.05, 0, 0], [.5, 0, 0], [1.05, 0, 0]], .2, 8, { hue: [1.3, 1.2, 1.1] }); for (const x of [.15, .5, .85]) { m.at(x, 0, 0); m.lathe('bronze', [[.2, -.06], [.27, -.04], [.27, .04], [.2, .06]], 9, { axis: 'x', tint: .8 }); } m.at(0, 0, 0); for (const [y, d] of [[.24, .12], [-.2, .2]]) m.tube('bronze', [[-.05, y, d], [.5, y * 1.25, d], [1.05, y, d]], .05, 5); return m; };
// Dark all over: a light edge means floor.
const cord = () => { const m = free(); for (const [y, d, r, h] of [[-.9, -.5, .2, .5], [-1.25, -1.1, .3, .6], [-.85, -1.6, .17, .5], [-1.5, -.4, .13, .55]]) m.tube('plate_dark', [[-.2, y, d], [.8, y - .16, d + .1], [1.5, y - .2, d + .12], [2.2, y - .16, d + .1], [3.2, y, d]], r, 7, { hue: [h, h, h] }); for (const x of [.6, 1.5, 2.4]) { m.at(x, -1.2, -1); m.lathe('plate_dark', [[.5, -.12], [.62, -.08], [.62, .08], [.5, .12]], 9, { axis: 'x', hue: [.55, .55, .55] }); m.at(0, 0, 0); } return m; };

// Danger on a road that's orange itself: glowing on it is no good, nobody would see. So it stands up from it, in a row of
// small teeth against the dark behind. From (x0, y0) on they're out, as far as k; the others only show where it'll reach.
export function teeth(D, x0, y0, x1, y1, k, t, high = .85, a = 1) {
  const n = Math.max(1, Math.round(Math.abs(x1 - x0) / .36)); for (let i = 0; i < n; i++) { const u = (i + .5) / n, out = clamp((k - u) * n + .5, 0, 1), x = lerp(x0, x1, u), y = lerp(y0, y1, u) - .04, h = lerp(.16, high * (.86 + .14 * Math.sin(t * 27 + i * 1.9)), out); D.streak(x, y, x, y + h, .1 + .06 * out, .03, HOT, a * (.45 + .55 * out), 1.16, 1); }
}
const NOBODY = [];
const SKY = 18;
export class Arms {
  // off: how far the world has moved while the arm stood still (themes/cable.js).
  constructor(H, off) {
    this.H = H; this.off = off; const f = this.f = new Flock(H.mats); H.view.scene.add(f.g);
    ['rust', 'rust_b', 'ivory', 'ivory_b'].forEach((k, i) => f.part(k, plate(i), i > 1 ? 60 : 130)); f.part('bare', plate(0, true), 110).part('bare_i', plate(2, true), 30).part('belly', belly(), 240).part('back', combs.back(), 240).part('front', combs.front(), 240).part('cord', cord(), 70).part('dim', dim(0), 620).part('dim_b', dim(2), 170)
      .part('torn', torn(), 26).part('claw', claw(), 150).part('palm', palm(), 30).part('eye', eye(), 30).part('lid', lid(), 30).part('half', half(), 2).part('wire', wire(), 120).part('stalk', stalk(), 48).part('bar', bar(), 26).part('hoop', hoop(0), 1).part('hoop_b', hoop(1), 1); this.coils(); this.seen = new WeakMap();
  }
  // Two arms, wound round the cable like the threads of a screw. X runs along a thread: every 180 metres it has been round once
  // and is 36 higher. Where one of them is a road the plates of the level lie there. Everywhere else it runs dark: behind
  // the rings where you come past, further out where you don't.
  coils() {
    // Red carries, and where the red ends there's nothing: SKY metres of air on either side of every road. Whoever sees the dark
    // part go on from there takes it for a step. It only comes back further round, behind the rings, and lower.
    const { path, level: L } = this.H, C = path.at(15, 0, -26.38, new V3()), N = 700; this.T = [0, 1].map(p => {
      const road = L.arms.filter(a => a.n % 2 === p).map(a => [a.x0 + 90 * (a.n - p), a.x1 + 90 * (a.n - p), 90 * (a.n - p)]), R = [], J = []; const X0 = p ? -72 : 14, X1 = p ? L.ramp0 ?? 534 : 1e9;
      for (let i = 0; i <= N; i++) { const X = -90 + i * 3, y = 5 + 18 * p + .2 * X, near = [-180, 0, 180, 360].some(q => { const x = ((X % 180) + 180) % 180 + q; return this.H.used(x - 5, y - 13, x + 5, y + 13); }); R.push(near ? 18.6 : 25.5); }
      for (let i = 0; i <= N; i++) {
        const X = -90 + i * 3, y = 5 + 18 * p + .2 * X; let r = 0, w = 0; for (let k = -9; k <= 9; k++) { const q = R[clamp(i + k, 0, N)], v = 10 - Math.abs(k); r += q * v; w += v; } r /= w;
        const a = (X - 15) * Math.PI / 90, v = new V3(C.x + Math.sin(a) * r, y, C.z + Math.cos(a) * r); let on = X >= X0 && X <= X1, inside = false, end = 99;
        for (const [a0, a1] of road) { if (X > a0 - 1 && X < a1 - 2) inside = true; const d = X < a0 ? a0 - X : X > a1 ? X - a1 : 0; if (d < end) end = d; }
        const low = smooth(64, SKY, end); v.y -= 5 * low; v.x = lerp(v.x, C.x + Math.sin(a) * 18.2, low); v.z = lerp(v.z, C.z + Math.cos(a) * 18.2, low); if (end < SKY) inside = true;
        J.push({ v, a, on: on && !inside });
      }
      return J;
    });
  }
  scenery(cam) {
    const lo = cam.y - this.off.y - (this.turn ? 95 : 38), hi = lo + (this.turn ? 190 : 84) + 110 * (this.H.up || 0);
    this.T.forEach((J, p) => { const i0 = Math.max(0, Math.floor(((lo - 5 - 18 * p) / .2 + 90) / 3)), i1 = Math.min(J.length - 1, Math.ceil(((hi - 5 - 18 * p) / .2 + 90) / 3));
      for (let i = i0; i < i1; i++) { const q = J[i], e = J[i + 1]; if (!q.on) continue; A.copy(q.v).add(this.off); B.copy(e.v).add(this.off); const a = (q.a + e.a) / 2; this.f.put(i % 5 === 2 ? 'dim_b' : 'dim', between(A, B, Math.sin(a), Math.cos(a)), .06, .29, .6); } });
  }
  // Click: the comb stands up, joint after joint, and lies down again.
  prickle(q) { const s = q.s, down = s.st === 'up' && !s.o.numb && !s.o.tip && s.t > ARM.hold - ARM.tell; if (down) { const u = (s.t - ARM.hold + ARM.tell) % (ARM.tell / 3) - Math.abs((q.x0 + q.x1 - s.x0 - s.x1) / 2) * .012; return u < 0 ? 0 : Math.exp(-u * 7); } if (s.st !== 'click') return s.st === 'swing' ? .6 * (1 - s.t / ARM.swing) : 0; const u = s.t % (ARM.tell / 3) - Math.abs((q.x0 + q.x1 - s.x0 - s.x1) / 2) * .012; return u < 0 ? 0 : Math.exp(-u * 7); }
  // Where a Rider is up, the two plates at his joint stand ajar until he has pulled them shut. Only in the picture.
  ajar(run, dt) {
    const D = this.doors ||= [], S = this.held ||= new WeakMap(); D.length = 0; for (const f of run.foes) { if (f.k !== 'rider' || f.dead) continue; let r = S.get(f); if (!r) S.set(f, r = { x: 0, y: 0, k: 0 }); const to = AJAR[f.st] ?? 0; r.x = f.x; r.k += (to - r.k) * (1 - Math.exp(-dt * (to < r.k ? 30 : 9))); if (r.k > .004) D.push(r); }
  }
  // One plate with everything on it. bristle: how far its spines are spread, 0 to 1.
  lay(x0, y0, x1, y1, d, i, dim, world, bristle = 0, bare = false) {
    for (const r of this.doors) { if (Math.abs(r.x - x0) < .4) y0 += r.k; if (Math.abs(r.x - x1) < .4) y1 += r.k; }
    const P = this.H.path, o = world ? this.off : NONE, f = this.f; f.W = world ? this.turn : null; P.at(x0, y0, d, A).add(o); P.at(x1, y1, d, B).add(o); const h = (P.heading(x0) + P.heading(x1)) / 2;
    between(A, B, Math.sin(h), Math.cos(h)); f.put(bare ? i % 5 === 2 ? 'bare_i' : 'bare' : i % 5 === 2 ? i % 2 ? 'ivory' : 'ivory_b' : i * 7 % 3 ? 'rust' : 'rust_b', M, dim); f.put('belly', M, dim); f.put('back', edge(M, 0, BACK, -bristle * .5 - .12), dim * .5, dim * .62, dim * .72); f.put('front', edge(M, -1.2, 1.12, bristle * .8), dim); f.W = null;
  }
  // The plates round his feet are a little darker, so that he's what you see first.
  under(run, a) { const p = run.p, x = ((a.x0 + a.x1) / 2 - p.x) / 4.2, y = (p.y - (a.y0 + a.y1) / 2) / 5; return y < -.6 || y > 1.4 ? 1 : 1 - .3 * Math.exp(-x * x - y * y); }
  // One plate from here to there, wherever that is, s times its size.
  link(x0, y0, d0, x1, y1, d1, s, i, dim = 1, bristle = 0) {
    const P = this.H.path, f = this.f, h = P.heading(x0); P.at(x0, y0, d0, A); P.at(x1, y1, d1, B); between(A, B, Math.sin(h), Math.cos(h), s); f.put(i % 5 === 2 ? 'bare_i' : 'bare', M, dim); f.put('belly', M, dim); f.put('back', edge(M, 0, BACK, -.12 - bristle * .5), dim); f.put('front', edge(M, -1.2, 1.12, bristle * .8), dim);
  }
  // Five hooks: what the arm does about it. A ripple is told by its edge glowing, from where it will come;
  // the tip by a mark that fills where it will land. Returns how far each plate bristles.
  // The first hump (sim/hump.js): teeth up in front of it, the brighter the nearer, combs on end where it is. As in the arena, so that he knows it there.
  first(H, q, t) {
    if (q.n !== H.n || q.x0 < H.x0 - .1 || q.x1 > H.x1 + .1 || H.st !== 'tell' && H.st !== 'run') return 0; const D = this.H.view.draw, f = q.f, x = (f.x0 + f.x1) / 2, ahead = (H.at - x) / 3, far = Math.abs(ahead), k = H.st === 'tell' ? 1 - H.left / H.tell : 1;
    const w = ahead < -.8 ? 0 : clamp(1.25 - far * .17, 0, 1) * clamp(.25 + k * 1.2 - (H.st === 'tell' ? far * .16 : 0), 0, 1) * (far < 1.2 ? 1 : .75 + .25 * Math.sin(t * 30 - far * 1.4)); if (w > .02) { teeth(D, f.x0, f.y0, f.x1, f.y1, 2, t, .25 + .75 * w, w); D.glow(x, (f.y0 + f.y1) / 2, 1.5, AMBER, w * .3, 1.1); }
    if (H.st === 'run' && far < .6 && Math.random() < .7) { this.H.view.fx.smoke(x, f.y1 - .2, 1, DUST, 2, { w: .3, op: .4, life: .5, vx: 3 }); this.H.view.fx.burst(x, f.y1, 2, AMBER, 7, { a: 1.57, arc: .7, life: .3 }); }
    return clamp(1.5 - far, 0, 1);
  }
  fight(run, t, dt) {
    const b = run.boss, D = this.H.view.draw, L = run.level, R = L.ramp; this.waves = NOBODY; if (b?.k !== 'grip' || !R || L.fall) return; const P = R.P, y = x => { const q = P[clamp(Math.floor((x - R.x0) / 4), 0, P.length - 1)].f; return lerp(q.y0, q.y1, clamp((x - q.x0) / (q.x1 - q.x0), 0, 1)); };
    const W = this.waves = b.ripples || (b.ripple ? [b.ripple] : NOBODY); for (const q of W) { const k = q.left > 0 ? 1 - q.left / .65 : 1; for (let i = 0; i < 10; i++) { const f = P[i].f, d = (i + .5 - q.at) * q.dir, far = Math.abs(i + .5 - q.at), w = q.left > 0 ? d < -.6 ? 0 : clamp(.35 + k * 2.2 - far * .12, 0, 1) * (.75 + .25 * Math.sin(t * 30 - far * 1.4)) : clamp(1.6 - far, 0, 1); if (w < .02) continue; teeth(D, f.x0, f.y0, f.x1, f.y1, 2, t, .25 + .75 * w, w); D.glow((f.x0 + f.x1) / 2, (f.y0 + f.y1) / 2, 1.5, AMBER, w * .3, 1.1); } if (!q.left && Math.random() < .7) { const x = R.x0 + q.at * 4; this.H.view.fx.smoke(x, y(x) - .2, 1, DUST, 2, { w: .3, op: .4, life: .5, vx: q.dir * -3 }); this.H.view.fx.burst(x, y(x), 2, AMBER, 7, { a: 1.57, arc: .7, life: .3 }); } }
    const at = (m, x) => (m.high ? m.y : y(x)), told = (m, r) => { for (let e = -1; e < 2; e += 2) teeth(D, m.x + e * r, at(m, m.x + e * r), m.x, at(m, m.x), m.k, t, .95); D.glow(m.x, at(m, m.x) + .1, 1 + 1.5 * m.k, AMBER, .16 + .3 * m.k, 1); };
    const m = b.tip; if (m) { const g = at(m, m.x); let h = 0; if (m.st === 'mark') { const top = m.high ? 6.2 : 8.6; h = m.left > .15 ? top + 8 * (1 - smooth(0, .38, 1.05 - m.left)) + 1.2 * smooth(.34, .16, m.left) : (top + 1.2) * (m.left / .15) ** .7; told(m, 1.9); }
      else if (m.st === 'up') h = 15 * smooth(0, 1, m.k); this.fist(m.x, g + h, t, m.st === 'down' ? Math.exp(-m.k * 9) : 0); }
    // The last hook dies while it still hangs over him: then it lets be and swings away, behind the cable.
    { const q = this.hang ||= { run: null, x: 0, y: 0, t: 9 }; if (q.run !== run) { q.run = run; q.t = 9; } if (m) { q.x = m.x; q.y = FIST.y; q.t = 0; } else if (q.t < 1) { q.t += dt; const u = q.t; this.fist(q.x - 5 * u - 16 * u * u, q.y - .5 * Math.sin(Math.min(1, u * 4) * Math.PI) + 20 * u * u, t, 0); } }
    if (b.reach?.st === 'mark') told(b.reach, 1.7);      // a hand on its way down
  }
  // The comb stands up where a ripple is passing.
  ruffle(i) { let k = 0; for (const q of this.waves) if (!q.left) k = Math.max(k, clamp(1.5 - Math.abs(i + .5 - q.at), 0, 1)); return k; }
  // The rolled-up end of the arm, come round from behind the cable.
  fist(x, y, t, jolt) {
    FIST.y = y;     let a = 1.75, r = 1.75, px = x + Math.cos(a) * r, py = y + 1.95 + Math.sin(a) * r, d = -.7; const sx = px, sy = py, sq = 1 - jolt * .14;
    for (let i = 0; i < 13; i++) { a -= .5; r *= .925; const qx = x + Math.cos(a) * r * (2 - sq), qy = y + (1.95 + Math.sin(a) * r) * sq; this.link(px, py, d, qx, qy, d, .5 * .95 ** i, i + 9, 1, jolt); px = qx; py = qy; }
    px = sx; py = sy * 1; for (let i = 0; i < 9; i++) { const u = (i + 1) / 9, qx = lerp(sx, x - 9, u * u) + .25 * Math.sin(t * 1.7 + i), qy = sy + 19 * u - 3 * u * u, qd = lerp(-.7, -9, u); this.link(qx, qy, qd, px, py, d, lerp(.52, 1, u), 8 - i, lerp(1, .5, u), jolt * .5); px = qx; py = qy; d = qd; }
  }
  // It has found something to hold on to: itself. Plates of the road are the lower half; this is the rest, come over from behind.
  ring(run, t, dt) {
    const G = run.level.fall?.ring; if (G && G.k <= .01 && G.open > 0 && G.open < 1) return this.unroll(G, t); if (!G || G.k <= .01) return; const D = this.H.view.draw, n = Math.max(6, Math.round((Math.PI * 2 - 2 * G.rim) * G.r / 4.1)), st = (Math.PI * 2 - 2 * G.rim) / n, end = n * smooth(0, .92, G.k), back = u => -1.4 - 13 * (1 - G.k) * u; let px = 0, py = 0, pd = 0;
    for (let i = 0; i <= Math.ceil(end); i++) { const e = Math.min(i, end), a = G.rim + e * st, r = G.r + 9 * (1 - G.k) * (e / n), x = G.x + Math.sin(a) * r, y = G.y - Math.cos(a) * r, d = back(e / n); if (i && e > i - 1 + .02) { this.link(px, py, pd, x, y, d, 1, i + 2, .5);   /* carries nobody: darker than the half that does */ if (i % 5 === 0) { const N = this.open(this.own ||= {}, 5, .016), c = Math.atan2(y - py, x - px); N.feel = 1; this.hook((x + px) / 2 + Math.sin(c) * 3.1, (y + py) / 2 - Math.cos(c) * 3.1, d - .6, c, .9, N, false, false, false, t + i); } } px = x; py = y; pd = d; }
    // Where the two ends meet, two hooks have hold of each other, very gently.
    if (G.k > .9) { const a = -G.rim, x = G.x + Math.sin(a) * G.r, y = G.y - Math.cos(a) * G.r, F = run.level.fall, going = F.stage === 'spring' && F.st === 'tell'; this.going = going ? (this.going || 0) + dt : 0; const N = this.open(this.pair ||= {}, going ? Math.min(5, 2 * Math.ceil(this.going / (FALL.tell / 3))) : 0, dt);      // two fingers a click, and then they've let go
      for (const s of [-1, 1]) this.hook(x + s * .55, y + 1.1 + s * .15, .5, s * 1.57 + .06 * Math.sin(t * 1.2), 1.15, N, false, false, false, t); D.glow(x, y + 1, 2.4, [1.6, .8, .3], .18, 1.2); }
  }
  update(run, t, dt, cam) {
    const L = run.level, f = this.f, P = this.H.path, oy = this.off.y; f.begin(); this.turn = this.H.turned ? this.H.spin : null; const reach = this.turn ? 90 : 40; if (L.fall && L.fall.s > 260) this.shed = L.fall; const gone0 = L.fall && this.shed === L.fall;      // the arm it threw away is all of this. Nothing of it hangs round the cable any more when the lift goes up
    if (!gone0) { f.W = this.turn; this.scenery(cam); f.W = null; } this.fight(run, t, dt);
    this.ajar(run, dt); for (const q of gone0 ? NOBODY : L.plates || []) { const a = q.f; if (Math.abs((a.y0 + a.y1) / 2 + oy - cam.y) < reach) this.lay(a.x0, a.y0, a.x1, a.y1, 0, q.i, L.fall ? 1 : this.under(run, a), true, q.s ? this.prickle(q, t) : L.first?.plates && !L.fall ? this.first(L.first, q, t) : 0); }
    // The last stretch on face 13 and all that comes after it. That's the piece that falls, so it never moves with the world.
    const gone = L.fall?.stage === 'up'; if (gone) { this.drop(run, t, dt); this.guest(run, t); } else { this.last = null; this.H.lean = 0; } for (const q of gone ? NOBODY : L.ramp?.P || []) { const a = q.f; if (Math.abs((a.x0 + a.x1) / 2 - cam.x) > 70) continue; if (!q.cord) this.lay(a.x0, a.y0, a.x1, a.y1, 0, q.i, this.under(run, a), false, L.fall ? L.fall.st === 'tell' ? .5 + .5 * Math.sin(t * 18 - q.i) : 0 : this.ruffle(q.i), !a.live && !L.fall); else if (!L.ramp.P[q.i - 1]?.cord) this.wires(L.ramp.P, L.ramp.P.indexOf(q), t); }
    if (!gone0) { this.tip(run, t); this.holes(run, t); } this.ends(run, t); this.ring(run, t, dt); drawHoops(this, run, t, dt); this.hooks(run, t, dt, cam); f.end();
  }
  // Where the first arm begins: rolled up like the tail of a cat, and as calm. The curve is the sim's (curl in sim/arm.js): its first plates
  // carry, so they're road, white edge and all. What comes after that goes dark, and behind.
  tip(run, t) {
    const q = run.level.plates?.[0], f = this.f, P = this.H.path; if (!q || Math.abs(q.f.y0 + this.off.y - this.H.view.cam.y) > 40) return; const h = P.heading(q.x0), nx = Math.sin(h), nz = Math.cos(h), busy = run.level.spans?.[0]?.busy, was = this.asleep; this.asleep = busy; if (was && !busy) this.woke = t; const k = busy ? 0 : Math.max(0, Math.sin(t * 1.7) * Math.sin(t * .63) - .45) + 3.4 * Math.exp(-(t - (this.woke ?? -99)) * 5);   // while it's being counted it lies quite still. Then it notices him
    this.nerve = k; this.now = t; const C = curl(q.f, this.sway ||= i => (i < CURL ? 0 : this.nerve * .05 * Math.sin(this.now * 9 - i * .6))); let s = .92, d = 0; P.at(C[0].x, C[0].y, 0, B).add(this.off); f.W = this.turn;
    for (let i = 0; i < C.length - 1; i++) { const on = i < CURL, e = this.bit ||= {}, w = on ? (e.x0 = C[i + 1].x, e.x1 = C[i].x, e.y0 = C[i + 1].y, e.y1 = C[i].y, this.under(run, e)) : .62 - .012 * i, ivory = i % 5 === 2; if (!on) d = Math.max(-2.6, d - .65); P.at(C[i + 1].x, C[i + 1].y, d, A).add(this.off);
      between(A, B, nx, nz, s); if (on) f.put(ivory ? 'ivory' : 'rust', M, w); else f.put(ivory ? 'bare_i' : 'bare', M, w * .8, w, w * 1.25); f.put('belly', M, w); f.put('back', edge(M, 0, BACK, -.12), w * .5, w * .62, w * .72); f.put('front', edge(M, -1.2, 1.12, 0), on ? w : w * .8, w, on ? w : w * 1.2); B.copy(A); s *= .915; } f.W = null;
  }
  // Where the red ends, it's torn: bent plates, the fire in it, and a few cables that hang straight down. Behind that is air.
  // Nothing goes across a hole: whatever spans it gets trusted as a bridge.
  holes(run, t) {
    const L = run.level, f = this.f, P = this.H.path, cam = this.H.view.cam, D = this.H.view.draw, off = this.off, far = this.turn ? 90 : 34;
    const T = this.tears ||= L.arms.flatMap(a => [[a.x0, 1], [a.x1, -1]].map(([x, s]) => ({ x, s, n: a.n, y: line(x, a.n) }))).filter(q => !(q.s > 0 && L.arms[0].x0 === q.x) && Math.abs(q.x - (L.grip.x0 - 6)) > .1);      // not the rolled-up tip, and not where the last road goes on
    for (const q of T) { if (Math.abs(q.y + off.y - cam.y) > far || !this.turn && Math.abs(q.x - cam.x) > 90) continue; f.W = this.turn; const { x, s, y } = q, h = P.heading(x + s * .1), sn = Math.sin(h), cs = Math.cos(h);
      P.at(x, y, 0, A).add(off); P.at(x + s * 3, y + s * .6, 0, B).add(off); between(A, B, s * sn, s * cs, 1, M, A.distanceTo(B)); if (s < 0) M.multiply(BACKWARD); f.put('torn', M, .95);
      for (let k = 0; k < 2; k++) { const w = .16 * Math.sin(t * (1.1 + k * .4) + x), l = k ? 2.6 : 4.2, u = x + s * (.8 + k * .6) + 1.2, z = -.3 - k * 1.1; P.at(u, y - 1.9, z, A).add(off); P.at(u - s * w, y - 1.9 - l, z + .1, B).add(off); f.put('cord', between(A, B, sn, cs, .8)); }
      if (!L.fall) { D.glow(x - s * .4, y - .9, 2.4 + .3 * Math.sin(t * 19 + x), FIRE, .42, .7); if (Math.random() < .06) this.H.view.fx.burst(x - s * .5, y - 1.2, 1, FIRE, 4, { life: .6, g: 20 }); } }
    f.W = null;
  }
  // Every place where it's torn, and the fire in it.
  ends(run, t) {
    const L = run.level, R = L.ramp?.P, F = L.fall; if (!F || !R || F.stage === 'up') return; const D = this.H.view.draw, P = this.H.path;
    const at = (x0, y0, x1, y1, big) => { P.at(x0, y0, 0, A); P.at(x1, y1, 0, B); X.subVectors(B, A).normalize(); const back = x1 < x0; between(A, B, 0, back ? -1 : 1, 1, M, A.distanceTo(B)); if (back) M.multiply(BACKWARD); this.f.put('torn', M); D.glow(x0, y0 - 1, big * (2.6 + .4 * Math.sin(t * 23 + x0)), FIRE, .3, .6); if (Math.random() < .16 * big) this.H.view.fx.burst(x0, y0 - 1.2, 2, FIRE, 5, { life: .7, g: F.st === 'bite' ? 26 : -14 }); };
    at(R[0].f.x0, R[0].f.y0, R[0].f.x1, R[0].f.y1, 1.5); for (let i = 1; i < R.length; i++) { const a = R[i - 1], b = R[i]; if (a.cord === b.cord || Math.abs(b.f.x0 - this.H.view.cam.x) > 45) continue; if (b.cord) at(a.f.x1, a.f.y1, a.f.x0, a.f.y0, .6); else at(b.f.x0, b.f.y0, b.f.x1, b.f.y1, .6); }
  }
  // One hook: its palm at (x, y) in hull space, turned by rz, its claws as open as S.o says.
  // A hit: one bright flash, and then it glows on for as long as he keeps hitting. Seven flashes a second on something this big is more than some people can stand.
  hook(x, y, d, rz, s, S, lit, hot, world, t) {
    const P = this.H.path, f = this.f, h = P.heading(x); P.at(x, y, d, A); if (world) A.add(this.off); f.W = world ? this.turn : null; K.makeRotationFromEuler(EU.set(0, h, rz, 'YXZ')).scale(X.set(s, s, s)).setPosition(A); const w = heat(S, hot, t); f.put('palm', K, w);
    if (lit && S.shut !== undefined) { const k = S.shut, g = lerp(1.9 + .45 * Math.sin(t * 13), .6, k), a = (1 - k) * 1.5 - .02; f.put('eye', K, g * .55, g, g * .14); for (let i = 0; i < 2; i++) f.put('half', Q.makeRotationFromEuler(EU.set(i ? a : -a, 0, i ? Math.PI : 0, 'XYZ')).setPosition(0, 0, HINGE).premultiply(K), w); }
    else if (lit) { const g = 1.5 + .5 * Math.sin(t * 7); f.put('eye', K, g * .55, g, g * .14); } else f.put('lid', K, w);
    for (let i = 0; i < 5; i++) { const o = S.o[i], back = i === 4, wob = S.feel * o * .16 * Math.sin(t * 6.3 + i * 1.9); Q.makeRotationFromEuler(EU.set(-o * .85 + wob, back ? Math.PI : 0, (back ? .3 : (i - 1.5) * .52) * o + wob * .6, 'ZYX')).setPosition(back ? 0 : (i - 1.5) * .42, -.28, back ? -.3 : .3); if (S.long && i === S.one) Q.scale(Y.set(1 - .12 * S.long, 1 + S.long, 1)); f.put('claw', Q.premultiply(K), w); } f.W = null;
  }
  // want: how many claws should be open, 0 to 5. They go one after the other.
  open(h, want, dt, fast = 1) {
    let S = this.seen.get(h); if (!S) this.seen.set(h, S = { o: [0, 0, 0, 0, 0], feel: 0, dead: 0, sway: 0, v: 0 }); for (let i = 0; i < 5; i++) { const to = want > i ? 1 : 0, v = (to ? 11 : 26) * fast; S.o[i] += clamp(to - S.o[i], -v * dt, v * dt); } return S;
  }
  // The stalk from the arm to a palm: up over an elbow.
  arm(x0, y0, d0, x1, y1, d1, bend, world, s = 1) {
    const P = this.H.path, o = world ? this.off : NONE, h = P.heading(x0), nx = Math.sin(h), nz = Math.cos(h); this.f.W = world ? this.turn : null; P.at(x0, y0, d0, A).add(o); P.at((x0 + x1) / 2 + bend[0], (y0 + y1) / 2 + bend[1], (d0 + d1) / 2 + bend[2], B).add(o); this.f.put('stalk', between(A, B, nx, nz, s, M, 1)); P.at(x1, y1, d1, A).add(o); this.f.put('stalk', between(B, A, nx, nz, s, M, 1)); this.f.W = null;
  }
  // A thin arm of its own, plate by plate, from the big one down to a hand: it hangs through, and comes up to the hand from below.
  limb(x0, y0, d0, x1, y1, d1, over = 0) {      // over: how high it goes over the top on its way, instead
    const l = Math.hypot(x1 - x0, y1 - y0), n = clamp(Math.round(l / 1.15), 4, 16), sag = Math.min(2.6, l * .2) ; let px = x0, py = y0, pd = d0;
    for (let i = 1; i <= n; i++) { const u = i / n, b = Math.sin(Math.PI * u), x = lerp(x0, x1, u), y = lerp(y0, y1, u) - (over ? -over : y0 < y1 ? -sag : sag) * b * (over ? 1 : .6), d = lerp(d0, d1, u) - .5 * b; this.link(px, py, pd, x, y, d, .34, i, .95); px = x; py = y; pd = d; }
  }
  // Above the clouds. He let the last hand go by itself, and now one of the others comes up after him, only its tip, as it lay there on the first
  // screen: rolled up like the tail of a cat, and as calm. It lies down beside the lift and leans against it for a moment (H.lean). If he shot it, nobody comes.
  guest(run, t) {
    const c = run.level.fall.cab, T = c.top || 0; if (run.flags.let !== 'go' || T < .15) return; const f = this.f, P = this.H.path, h = P.heading(c.x), nx = Math.sin(h), nz = Math.cos(h);
    const up = smooth(.15, 1.75, T), roll = 1 - .2 * smooth(.5, 1.5, T) * smooth(2.6, 1.7, T) + .05 * Math.exp(-3 * Math.max(0, T - 2.4)) * Math.sin(5 * Math.max(0, T - 2.4)), lean = smooth(2.2, 2.8, T), sleep = smooth(2.6, 3.6, T); this.H.lean = lean * Math.exp(-2.2 * Math.max(0, T - 2.6)) * Math.cos(4.5 * Math.max(0, T - 2.6));
    const at = (x, y, d, v) => { P.at(c.x, c.y + y, d, v); v.x += nz * x; v.z -= nx * x; return v; }; let x = -10.6 + .75 * lean, y = -10.4 - 15 * (1 - up), a = Math.PI / 2 + .12 - .1 * lean, l = 1.75, s = .82, d = -.6 - 4.5 * (1 - up); at(x, y, d, B);
    for (let i = 0; i < 23; i++) { const k = i - 7; if (k >= 0) { a -= (.4 + .022 * k) * roll + (.012 * Math.sin(t * 1.1 - k * .35) + (k > 9 ? .05 * Math.max(0, Math.sin(t * .8) - .86) * Math.sin(t * 13) : 0)) * sleep; l *= .93; s *= .945; d -= .06; } else a -= .02 + .05 * (1 - up) * Math.sin(t * 2.1 + i * .7);
      x += Math.cos(a) * l; y += Math.sin(a) * l; at(x, y, d, A); between(A, B, nx, nz, s); f.put(i % 5 === 2 ? 'bare_i' : 'bare', M, .95); f.put('belly', K.copy(M).scale(X.set(1, .7, .92)), 1.5); f.put('back', edge(M, 0, BACK, -.12), .9); f.put('front', edge(M, -1.45, 1.05, .35), 1.05); B.copy(A); }
    if (T < 1.1 && Math.random() < .5) this.H.view.fx.smoke(c.x - 10.6 + Math.random() * 3 - 1.5, c.y - 7.5, 1, [1.5, 1.32, 1.02], 3, { w: 1.6, op: .3, life: 1.4, vy: 3 });
  }
  // It has let go of itself. The free end springs open first, like a whip, over his head; then it tears off the road as well and is gone behind him.
  unroll(G, t) {
    const u = G.open, n = Math.max(6, Math.round((Math.PI * 2 - 2 * G.rim) * G.r / 4.1)), st = (Math.PI * 2 - 2 * G.rim) / n, q = clamp((u - .42) / .58, 0, 1), off = q * q, dim = .5 * (1 - .75 * smooth(.45, 1, u));
    let a = G.a1 + .35 * smooth(0, .5, u) + .9 * off, x = G.x1 - 46 * off, y = G.y1 + 30 * off, d = -1.4 - 30 * off; if (q > 0) { this.H.view.draw.glow(x, y - 1, 2.8, FIRE, .5 * (1 - q), d + .8); if (q < .35 && Math.random() < .6) this.H.view.fx.burst(x, y - 1, 3, FIRE, 9, { life: .5, g: 8 }); }
    for (let i = 0; i < n; i++) { const late = (1 - i / n) * .32, k = smooth(late, late + .42, u); a += st * (1 - 1.12 * k) + .05 * Math.sin(t * 9 - i * .8) * k * (i / n); const x1 = x + Math.cos(a) * 4.1, y1 = y + Math.sin(a) * 4.1, d1 = d - .35 - 1.2 * k;
      this.link(x, y, d, x1, y1, d1, 1, i + 3, dim); if (i % 5 === 4) { const N = this.open(this.own ||= {}, 5, .016); N.feel = 1.6; this.hook((x + x1) / 2 + Math.sin(a) * 3.1, (y + y1) / 2 - Math.cos(a) * 3.1, d - .6, a, .9, N, false, false, false, t + i); }
      x = x1; y = y1; d = d1; }
  }
  // The last hook has let go. For three seconds you can watch it: it falls away from the cable, small and smaller, past the rings
  // and into the storm, and joint after joint it rolls up, like the tip that lay on the deck this morning.
  drop(run, t, dt) {
    const F = run.level.fall, P = F.P, n = P.length, D = this.H.view.draw; let Q = this.last;
    if (!Q || Q.F !== F) { Q = this.last = { F, t: 0, y0: this.off.y, a: P.map(q => Math.atan2(q.f.y1 - q.f.y0, q.f.x1 - q.f.x0)), x: P[n - 1].f.x1, y: P[n - 1].f.y1 }; }
    Q.t += dt; const T = Q.t, late = Math.max(0, T - .35), up = this.off.y - Q.y0, z = -(6 * late + 13 * late * late), turn = .1 * late * late; let x = Q.x - 5 * late - 1.2 * late * late, y = Q.y - .3 * Math.min(T, .35) - 3 * late - 8.4 * late * late + up, a = 0;
    if (y < this.H.view.cam.y - 150) return;
    for (let k = 0; k < n; k++) { const i = n - 1 - k, roll = clamp(late * .62 - .1 - k * .012, 0, 1), curl = roll * roll * (3 - 2 * roll) * .62 / (1 + k * .035); a -= curl; const b = Q.a[i] + a - turn, x1 = x - Math.cos(b) * 4, y1 = y - Math.sin(b) * 4, d = z - k * .07 * Math.min(1, late), dim = 1 - .35 * smooth(0, 2.6, late);
      if (P[i].cord) { const h = this.H.path; h.at(x1, y1, d, A); h.at(x, y, d, B); this.f.put('cord', between(A, B, 0, 1)); } else this.link(x1, y1, d, x, y, d, 1, i, dim);
      if (i % 5 === 2 && !P[i].cord && k < 40) { const N = this.open(P[i], 5, dt), c = Math.cos(b), s = Math.sin(b); N.feel = 1.2; this.hook((x + x1) / 2 + s * 3.1, (y + y1) / 2 - c * 3.1, d - .5, b, 1, N, false, false, false, t + i); }
      // The hand comes off the roof last, open, and is pulled after the arm.
      if (!k) { const h = F.cab?.hook; if (h) { const N = this.open(h, 5, dt, .5), g = smooth(.1, .8, T), hx = lerp(h.x, x + 1.2 * Math.cos(b), g), hy = lerp(h.y + .9 + .25 * Math.sin(Math.min(1, T * 5) * Math.PI), y + 1.4 + .3 * Math.sin(b), g), hd = lerp(.1, d, g); N.feel = 1.4 * Math.exp(-late); this.hook(hx, hy, hd, (a - turn) * g, 1.2, N, false, false, false, t); this.limb(x - .4, y - .8, d - .5, hx - Math.sin((a - turn) * g) * 1.1, hy + 1.1, hd - .1); } }
      x = x1; y = y1; }
    D.glow(x, y - 1, 4, FIRE, .4, z);
  }
  // A hand needs something to close on. The bars come up with the world, meet the fingers just as it stops (H.stop, themes/cable.js),
  // and are left behind above when it tears loose again.
  bars(F, cam) {
    const left = (this.H.stop ?? 1e9) - this.off.y; if (Math.abs(left) > 80) return; const B = this.held2 ||= new Map(), P = this.H.path, f = this.f; if (this.barsOf !== F) { this.barsOf = F; B.clear(); } if (F.st !== 'loose') B.clear(); f.W = this.turn;
    for (const q of F.P) { if (q.i % 5 !== 2 || q.cord || Math.abs(q.f.x0 - cam.x) > 44) continue; let b = B.get(q.i); if (F.st !== 'loose') { const a = q.f, sl = Math.atan2(a.y1 - a.y0, a.x1 - a.x0), n = Math.sin(sl), c = Math.cos(sl); B.set(q.i, b = { x: (a.x0 + a.x1) / 2 + n * 4.45, y: (a.y0 + a.y1) / 2 - c * 4.45, sl }); } if (!b) continue;
      const h = P.heading(b.x); P.at(b.x, b.y - left, -.72, A); f.put('bar', K.makeRotationFromEuler(EU.set(0, h, b.sl, 'YXZ')).setPosition(A)); } f.W = null;
  }
  // One of the five. Shut it's a fist round the ring, dark. To let go is an effort: each finger tries, slips back, and only then comes off, one after the other.
  // What he has burnt hangs loose, also when the rest shuts. Green only while it can be hurt (h.weak).
  // Its limb grows out of the plate below it, and goes where that goes: up with a wave, down with the whole arm.
  great(run, P, h, t, dt, F) {
    const b = run.boss, D = this.H.view.draw, i = h.i, N = this.open(h, 0, 0), max = h.max || 90, home = h.x0 ?? h.x, on = (N.on ??= Math.max(0, P.findIndex(q => home < q.f.x1))), a = P[on].f, u0 = N.u ??= (home - a.x0) / (a.x1 - a.x0), x0 = lerp(a.x0, a.x1, u0), y0 = lerp(a.y0, a.y1, u0), weak = h.weak ?? !h.dead, burnt = h.dead ? 5 : Math.floor((1 - h.hp / max) * 4.99), tired = b?.ripples ? smooth(38, 50, b.t) : 0;
    // Hit by a hump, he flies, and one that he has shot loose comes up from below, behind the arm and over him, and catches him. It sets him down,
    // and only then opens, one finger after the other. h.come: on its way, h.hold: it has him.
    if (h.come || h.hold && run.p.caught) { const c = h.come || run.p.caught, u = h.come ? smooth(0, 1, h.come.k) : 1, v = 1 - u, low = h.hold?.down || 0, rx = x0 + (i % 2 ? .5 : -.5); if (!N.up) { N.up = true; N.hx = N.lx ?? h.x; N.hy = N.ly ?? y0 - 4; N.hd = N.ld ?? -3.3; }
      for (let k = 0; k < 5; k++) N.o[k] = h.come ? Math.min(1, N.o[k] + dt * 7) : low > .7 ? smooth(.7 + k * .04, .9 + k * .025, low) : Math.max(0, N.o[k] - dt * 11); N.feel = h.come ? .5 : 0; N.w = 1;
      const px = v * v * N.hx + 2 * u * v * lerp(N.hx, c.x, .55) + u * u * c.x, py = v * v * N.hy + 2 * u * v * (y0 + 7.5) + u * u * (c.y + 1.3), d = lerp(N.hd, .1, u * u); N.bx = px; N.by = py; N.bd = d; N.bk = 1;
      this.hook(px, py, d, (h.come ? .5 * Math.sin(u * Math.PI) * Math.sign(N.hx - c.x || 1) : .1 * Math.sin(t * 6)), lerp(1.35, 1, u), N, false, false, false, t); this.limb(rx, y0 - .9, -2.2, px, py + lerp(1.4, 1, u), d - .05, 1.8 * u); return; }
    N.up = false;
    if (h.dead) N.dead += dt; const pull = h.st === 'tell' ? h.open * (1 - h.open) * 4 : 0;
    for (let k = 0; k < 5; k++) { const n = (k + i) % 5; let to; if (h.open === undefined) to = h.dead || (1 - h.hp / max) * 4.99 > k ? 1 : 0; else { const u = clamp(h.open * 5 - n, 0, 1); to = h.dead ? (N.dead < .5 || N.bk > .45 ? 1 : .42 + .16 * Math.sin(k * 2.3 + i)) : u < .5 ? .34 * Math.sin(u * 2 * Math.PI) : smooth(.5, 1, u); if (k < burnt) to = Math.max(to, .58 + .08 * Math.sin(t * 2.1 + k * 2 + i)); } N.o[k] += clamp(to - N.o[k], -dt * (h.dead ? 1.6 : 22), dt * (h.st === 'tell' ? 9 : 14)); }
    N.feel = h.dead ? .12 + Math.exp(-1.6 * N.dead) : h.st === 'open' || h.st === 'last' ? .9 : .15 + pull * .3;
    const m = b?.reach?.h === h ? b.reach : null, sx = x0 + (i % 2 ? .5 : -.5), shiver = h.dead ? 0 : (pull * .05 + tired * .035) * Math.sin(t * 47 + i * 2);
    let down = m ? m.st === 'mark' ? smooth(.1, .85, m.k) : m.st === 'up' ? smooth(1, .15, m.k) : 1 : 0, px = h.x + shiver, py = h.y + h.h / 2 - pull * .12, d = lerp(-1.1, .1, down), rz = Math.PI * (1 - down) + .03 * Math.sin(t * 1.3 + i) + shiver * .6;
    // The fight begins: five hands shoot up from under the arm and grab the ring, one after the other, open, and then shut.
    let k0 = 1; if (!F && !h.dead && (N.born ?? 0) < 1) { N.born = (N.born || 0) + dt; const s = N.born - i * .075; k0 = smooth(0, .3, s); if (s < .42) { const v = 1 - k0; for (let k = 0; k < 5; k++) N.o[k] = 1 - smooth(.3, .4, s); px = lerp(px, sx, v); py = lerp(py, y0 - 3.2, v * v); d = lerp(d, -3.6, v); rz += (i % 2 ? 1 : -1) * .9 * v; N.feel = 1; } }
    if (!h.dead) { N.px = px; N.py = py; N.d = d; N.down = down; }
    else if (N.px !== undefined) {      // it goes limp, tips over backwards, off the road, and swings below from its own limb. Nothing stays standing where he runs
      const s = N.dead, sw = .6 * Math.exp(-.8 * Math.max(0, s - .6)) * Math.cos(2.9 * s + i) * smooth(.35, .9, s) + (F ? .22 : .05) * Math.sin(t * (F ? 2.4 : 1.1) + i), l = 3.9 + .5 * (i % 2), f = clamp((s - .14) / .56, 0, 1);
      down = lerp(N.down, 1, smooth(.1, .7, s)); px = lerp(N.px, sx + Math.sin(sw) * l, smooth(.1, .75, s)); py = lerp(N.py, y0 - .9 - Math.cos(sw) * l, f * f); d = lerp(N.d, -3.3, smooth(0, .34, s)); rz = Math.PI * (1 - down) + sw;
      if (N.bk > 0) { N.bk = Math.max(0, N.bk - dt / .7); const k = N.bk; d = lerp(d, N.bd, smooth(.45, 1, k)); px = lerp(px, N.bx, smooth(.1, .9, k)); py = lerp(py, N.by + 1.2 * smooth(1, .7, k), smooth(0, .68, k)); rz *= 1 - k; }      // back over the edge, and down again to where it hung
      N.lx = px; N.ly = py; N.ld = d;
    }
    const no = this.H.noes?.[i] || 0; if (no) { this.H.noes[i] = Math.max(0, no - dt * 4); N.w = 1 + .5 * no; } else N.w = 1; if (no && !h.dead) px += .07 * no * Math.sin(t * 71 + i);      // a shot on a shut fist: it only grips tighter
    this.hook(px, py, d, rz, 1.35 - .07 * no, N, weak && !h.dead, h.flash > 0 && !h.dead, false, t);
    const up = lerp(-1.35, 1.4, down); if (k0 < .02) return; if (down > .02) this.limb(sx, y0 - .9, -2.2, px, py + up, d - .1, h.dead ? 2.6 * N.down * (1 - smooth(0, .5, N.dead)) : 2.6 * down); else this.arm(sx, y0 - .9, -2.7, px, py + up, d - .1, [(i % 2 ? .5 : -.5) + (px - sx) * .1, .1, -.5], false, 1.5);
    if (weak && !h.dead) D.glow(px, py, (1.9 + .2 * Math.sin(t * 7 + i)) * (h.open === undefined ? 1 : smooth(.5, .9, h.open)), GREEN, .3, .5);
  }
  hooks(run, t, dt, cam) {
    const L = run.level, D = this.H.view.draw, F = L.fall, oy = this.off.y;
    for (const q of F && this.shed === F ? NOBODY : L.spans || []) { const mid = (q.x0 + q.x1) / 2, s = .85; if (Math.abs(mid - run.p.x) > 70) continue;
      for (const h of q.hooks) { const over = h.over, y = over ? h.y + h.h / 2 : this.level(q, h.x) - 3; if (Math.abs(y + oy - cam.y) > 26) continue; const lit = !h.dead && !h.ghost; let want = 0;
        const S = this.seen.get(h); if (h.dead) want = 5; else if (q.st === 'click') want = q.clicks > h.i ? 5 : 0; else if (q.st === 'swing') want = 5; else if (q.st === 'sink') want = 3; else if (h.hp < ARM.hook) want = (1 - h.hp / ARM.hook) * 5;
        const N = this.open(h, want, dt); N.w = over ? 1 : 2.1; N.feel = q.st === 'swing' ? 1 : .15; if (h.dead) { N.dead += dt; N.feel = N.dead < 3 ? 1.4 : .1; } const k = N.dead ? (N.dead < 3 ? 1 : Math.exp((3 - N.dead) * 1.5)) : 0, e = .4, sl = Math.atan2(this.level(q, h.x + e) - this.level(q, h.x - e), e * 2);
        const px = h.x + k * .5 * Math.sin(N.dead * 3.1), g = over && N.dead ? smooth(0, .5, N.dead) : 0, py = y - g * 1.1 + k * .35 * Math.sin(N.dead * 4.3), d = over ? -3 - g * 1.9 : -2.05; this.hook(px, py, d, (over ? Math.PI + .04 * Math.sin(t * 1.3 + h.i) : 0) + sl + k * .5 * Math.sin(N.dead * 2.7), over ? 1 : s, N, lit, lit && h.flash > 0, true, t);
        if (over) this.arm(h.x + (h.i % 2 ? .4 : -.4), this.level(q, h.x) - .8, -2.7, px, py - 1, d - .05, [h.i % 2 ? .4 : -.4, .1, -.5], true, 1.2); else this.arm(h.x, y + 1.75, -1.9, px, py + .85, -2.1, [.12, 0, .1], true, 1.1);
        if (lit) D.glow(px, py + oy, 1.7 + .2 * Math.sin(t * 7), GREEN, .34, over ? -2.2 : -1.2); } }
    if (L.grip?.big && (!F || F.stage !== 'up' && this.shed !== F)) for (const h of L.grip.big) if (!F || h.dead && Math.abs(h.x - cam.x) < 50) this.great(run, (F || L.ramp).P, h, t, dt, F);
    if (!F) return;
    if (F.stage !== 'up') this.bars(F, cam);
    // While it falls: a hook under every ivory plate, feeling for something, and shut with a clack when there is something.
    for (const q of F.stage === 'up' ? NOBODY : F.P) if (q.i % 5 === 2 && !q.cord && Math.abs(q.f.x0 - cam.x) < 40) { const a = q.f, x = (a.x0 + a.x1) / 2, y = (a.y0 + a.y1) / 2, sl = Math.atan2(a.y1 - a.y0, a.x1 - a.x0), n = Math.sin(sl), c = Math.cos(sl), N = this.open(q, F.st === 'bite' ? 0 : F.st === 'tell' ? 2 : 5, dt), z = .8 * (1 - F.tight) ; N.feel = F.st === 'loose' ? 1.3 : .2;
      const l = 3.2 - 1.9 * smooth(.7, .1, F.t), px = x + n * l + z * Math.sin(t * 2.3 + q.i), py = y - c * l + z * .5 * Math.sin(t * 3.1 + q.i); this.hook(px, py, -.6, sl + z * .4 * Math.sin(t * 1.9 + q.i * 2), 1, N, false, false, false, t); this.arm(x + n * 1.5, y - c * 1.5, -.9, px - n * 1, py + c * 1, -.65, [.15, 0, .1], false, 1.1); }
    // The one that has him by the boot.
    const h = F.held, at = h?.at; if (h && at) { const N = this.open(h, h.t < .12 || h.t > (h.for ?? 1.25) - .13 ? 5 : 0, dt), q = F.P[h.k].f, x = (q.x0 + q.x1) / 2, y = (q.y0 + q.y1) / 2; N.feel = .4; this.hook(at.x, at.y + .75, .1, .15 * Math.sin(t * 5), .8, N, false, false, false, t); this.limb(x, y - 1.4, -1.2, at.x, at.y + 1.75, .05); }
    const c = F.cab; if (c && F.stage !== 'up') { const w = c.wait || 0, N = this.open(c.hook, Math.max((1 - c.hook.hp / 40) * 5, (c.touched || c.touch ? clamp((w - LET.touch[2]) / (LET.go - LET.touch[2]), 0, 1) : clamp((w - LET.go + 2.1) / 1.9, 0, 1)) * 5), dt, w > LET.go - 2.2 && !c.touched ? .35 : 1);
      // Nobody shoots. It moves a finger: the first one, twice, as if it were counting; later another, and that one takes longer to come back.
      for (let k = 0; k < 2; k++) { const u = w - LET.signs[k], i = k ? 2 : 0; if (u > 0 && u < 1.5) N.o[i] = Math.max(N.o[i], k ? .62 * smooth(0, .35, u) * smooth(1.5, .9, u) : .55 * Math.max(0, Math.sin(u * 8.4)) * smooth(1.25, 1.12, u)); }
      // And once, if he has never hurt it: one finger comes all the way down and touches the floor beside him. The others hold on.
      // Its eye: wide open and flickering as long as it doesn't know what he'll do. The longer he leaves it alone, the further the lids come down
      // (c.calm); in between it shuts it once, slowly, and opens it again, as a cat does. One shot and it's wide open again.
      const blink = Math.max(0, 1 - Math.abs(w - LET.signs[1] - 1.05) / .42), lids = Math.max(.8 * smooth(.04, .9, c.calm || 0), smooth(0, .8, blink)); N.shut = c.hook.flash > 0 ? 0 : damp(N.shut ?? 0, lids, lids < (N.shut ?? 0) - .3 && !blink ? 24 : 9, dt);
      const q = c.touch || 0, right = (c.at ?? 0) > c.hook.x; N.one = right ? 3 : 0; N.long = q * 1.06; if (q) N.o[N.one] = lerp(N.o[N.one], .12, q); const hx = lerp(c.hook.x, (c.at ?? c.hook.x) - (right ? .72 : -.72), q), hy = c.hook.y + .9 - .5 * q;
      this.hook(hx, hy, .1, 0, 1.15, N, !c.hook.dead && !c.hook.ghost, c.hook.flash > 0 && !c.hook.dead, false, t); const e = F.P.at(-1).f; this.arm(e.x1 - .3, e.y1 - .8, -.9, hx, hy + 1, .05, [-.2, 1.3, -.2], false, 1.4); if (!c.hook.dead && !c.hook.ghost) D.glow(hx, hy, 1.9 - .7 * N.shut, GREEN, .38 * (1 - .8 * N.shut), .6); }
  }
  // A tear in the falling arm: only a few thin cables are left, and they hang right through. Nobody can take that for a bridge.
  wires(P, i, t) {
    let n = 0; while (P[i + n]?.cord) n++; const a = P[i].f, b = P[i + n - 1].f, R = this.H.path, m = n * 3;
    for (let k = 0; k < 3; k++) { const sag = n * (.4 + .27 * k) + .15 * Math.sin(t * (1.3 + k * .3) + i), d = -.5 - k * .6, y = u => lerp(a.y0, b.y1, u) - .8 - k * .3 - sag * 4 * u * (1 - u); for (let j = 0; j < m; j++) { const u = j / m, v = (j + 1) / m; R.at(lerp(a.x0, b.x1, u), y(u), d, A); R.at(lerp(a.x0, b.x1, v), y(v), d, B); this.f.put('wire', between(A, B, 0, 1, 1, M, 1)); } }
  }
  level(s, x) { return height(s.n, s, x); }
}
const AJAR = { gap: .2, out: .42, shut: 0 }, NONE = new V3(), K = new THREE.Matrix4(), Q = new THREE.Matrix4(), EU = new THREE.Euler(), GREEN = ACID.map(c => c * 1.3), AMBER = [2.6, 1.05, .22], HOT = [3, .95, .12], DUST = [.34, .31, .27], FIRE = [2.4, .75, .16], BACKWARD = new THREE.Matrix4().makeTranslation(0, 0, 1.8);
