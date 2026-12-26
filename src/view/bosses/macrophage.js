import { THREE } from '../shared.js';
import { BOSS_VIEWS } from './all.js';
import { VIEWS, BOLT_VIEWS } from '../foes.js';
import { when } from '../events.js';
import { mesher, orb } from '../foes/parts.js';
import { ACID, WARM, RED } from '../mesher.js';
import { chain, gear } from '../themes/knee.js';
import { clamp, damp, lerp, smooth, Rng } from '../../core/math.js';

// MACROPHAGE, drawn. A ring of ivory armor as wide as the shaft, three wheels of
// teeth inside it, a wet funnel inside those and something lit at the bottom.
// The ring leans toward you so you can see all the way in. RIG plays at z = 0;
// the ring's centre is a little behind that.
VIEWS.part ||= { make: () => ({}), update() {} };
const IVORY = [1.62, 1.56, 1.36], WET = [1.15, .86, .82], G1 = [1, 2.3, .2], G2 = [.5, 1.3, .1], COOL = [.35, 2.3, 2.6], HEAT = [2.6, .74, .07], STEAM = [.34, .33, .28], DUST = [.3, .25, .2], KEY = [2.1, 1.95, 1.6];
const RX = 11.3, RZ = 6.6, Z0 = -4.4, LEAN = .46, PI = Math.PI, TAU = PI * 2;
const R = (a, b) => a + (b - a) * Math.random();
// A point on the ring: angle (PI/2 is nearest us), radius as a fraction, height above the lips.
const ring = (a, r, y) => [Math.cos(a) * RX * r, y - Math.sin(a) * RZ * r * LEAN, Z0 + Math.sin(a) * RZ * r];
const V = () => new THREE.Vector3(), v1 = V(), v2 = V(), v3 = V(), v4 = V(), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1);

// The same small piece many times over.
function many(view, n, make, o = {}) {
  const m = mesher(o.uvk || 3); make(m); const g = m.build(view.mats), list = [];
  for (const q of g.children) { const i = new THREE.InstancedMesh(q.geometry, q.material, n); i.castShadow = o.cast ?? false; i.receiveShadow = q.receiveShadow; i.frustumCulled = false; list.push(i); }
  const h = new THREE.Group(); h.add(...list); return { g: h, set(i, m) { for (const q of list) q.setMatrixAt(i, m); }, done(c) { for (const q of list) { if (c !== undefined) q.count = c; q.instanceMatrix.needsUpdate = true; } } };
}
// Sweep a profile [[radius, height]...] part of the way round the ring.
function sweep(m, k, prof, a0, a1, n, o = {}) {
  const rows = prof.map(([r, y]) => Array.from({ length: n + 1 }, (_, i) => { const a = lerp(a0, a1, i / n); return ring(a, r + (o.warp ? o.warp(a, y) : 0), y); }));
  return m.grid(k, rows, { ...o, flip: !o.flip, shade: o.shade || ((r) => 1) });
}
const basis = (out, at, x, y, z, s = 1) => { m4.makeBasis(x, y, z); m4.scale(v4.set(s, s, s)); m4.setPosition(at[0], at[1], at[2]); return m4; };

// Built once and kept: the next fight takes the same body off the shelf.
let KEPT = null;
BOSS_VIEWS.macrophage = {
  make(view, run, b) {
    let W = KEPT; if (!W || W.mats !== view.mats) { W = KEPT = build(view, b); W.mats = view.mats; }
    Object.assign(W, { view, t: 0, jam: 0, hauled: new Map() }); for (const e of W.eyes) e.dead = e.gone = 0; for (const p of W.plates) p.g.position.copy(p.home); for (const g of W.skull) g.scale.set(1, 1, 1); W.door.visible = false; W.burst = 0; for (const a of W.arms) a.dir = undefined; while (W.cans.length < b.cans.length) W.cans.push(W.can()); for (const c of W.cans) c.g.visible = c.chain.visible = false; W.scrap.done(0); W.belly.visible = false;
    view.scene.add(W.root, W.door); view.maw = W;
    return { update: (run, b, dt) => update(W, run, b, dt), dispose: () => { for (const [, q] of W.hauled) q?.g.quaternion.identity(); W.hauled.clear(); view.scene.remove(W.root, W.door); view.maw = null; } };
  },
};
function build(view, b) {
    const root = new THREE.Group(), r = new Rng(77), W = { root, view, front: [], t: 0 }, mats = view.mats, put = (m, o) => { const g = m.build(mats, o); root.add(g); return g; };

    // --- the ring: fourteen plates on hinges, so it can flare
    W.plates = [];
    for (let i = 0; i < 14; i++) {
      const c = (i + .5) / 14 * TAU, d = PI / 14 * .86, m = mesher(3.2), p = [[1.07, -4.6], [1.17, -3.4], [1.2, -1.5], [1.15, .1], [1.04, .85], [.95, .7], [.9, 0], [.91, -.6]];
      sweep(m, 'bone', p, c - d, c + d, 7, { hue: IVORY, tint: r.range(.86, 1.12), shade: (a, k) => [.35, .75, 1, 1.15, 1.35, 1.1, .6, .3][a] * (k === 0 || k === 7 ? .55 : 1), du: r.next(), dv: r.next() });
      for (const s of [-1, 1]) sweep(m, 'plate_dark', p.map(([q, y]) => [q * .985, y - .06]), c + s * d, c + s * d * 1.18, 1, { tint: .9 });
      // rivets and a hinge block at the heel of each plate
      for (const [a, q, y] of [[-.6, 1.19, -1], [.6, 1.19, -1], [-.6, 1.185, -2.6], [.6, 1.185, -2.6]]) { const at = ring(c + a * d, q, y); m.at(at[0], at[1], at[2], 0, 1, Math.atan2(Math.cos(c) * RX, Math.sin(c) * RZ)); m.bolt(0, 0, 0, .2); }
      const h = ring(c, 1.16, -4.1); m.at(h[0], h[1], h[2], 0, 1, Math.atan2(Math.cos(c) * RX, Math.sin(c) * RZ)); m.box('bronze', -.9, -.6, -.8, .9, .5, .34, .12, { tint: 1.2 }); m.box('dark', -.42, -.2, .3, .42, .12, .42, .03); m.lamp(0, -.04, .44, .6, .16, ACID, .7); m.at(0, 0, 0);
      const g = m.build(mats), piv = ring(c, 1.05, -3.8), hold = new THREE.Group(); hold.position.set(...piv); g.position.set(-piv[0], -piv[1], -piv[2]); hold.add(g); root.add(hold); W.plates.push({ g: hold, home: hold.position.clone(), a: c, ax: new THREE.Vector3(-Math.sin(c) * RX, 0, Math.cos(c) * RZ).normalize() }); if (Math.sin(c) > .15) W.front.push(hold);
    }
    // --- gum under the plates, the funnel, and the light at the bottom of it
    let m = mesher(1.6); sweep(m, 'membrane', [[1.12, -4.4], [1.08, -1.2], [1, .2], [.93, .1], [.86, -.7], [.8, -1.6]], 0, TAU, 72, { hue: WET, tint: 1.35, wrap: true, warp: a => .012 * Math.sin(a * 23), shade: a => [.4, .7, 1.2, 1.3, 1, .7][a] }); W.gum = put(m, { cast: false });
    m = mesher(1.4); sweep(m, 'membrane', Array.from({ length: 12 }, (_, i) => { const u = i / 11; return [lerp(.9, .24, u ** .8) + .025 * (i % 2), -.5 - 8.6 * u]; }), 0, TAU, 60, { hue: [1.3, .8, .7], tint: 1.5, wrap: true, warp: (a, y) => .02 * Math.sin(a * 11 + y), shade: a => lerp(1.1, .8, a / 11) * (a % 2 ? 1.15 : .7) }); W.funnel = put(m, { cast: false });
    m = mesher(); m.poly('glow', Array.from({ length: 20 }, (_, i) => { const a = -i / 20 * TAU, p = ring(a, .27, -8.7); return p; }).reverse(), { hue: ACID.map(c => c * 3) }); W.gullet = put(m);
    W.skull = [...root.children];                                   // everything you see from outside
    // --- the bag of it, filling the shaft below
    m = mesher(1.1); const bag = Array.from({ length: 13 }, (_, i) => { const u = i / 12; return [Math.sin(lerp(1.75, 3.05, u)) * 1.13 + .08, -3.6 - 17 * u]; });
    sweep(m, 'membrane', bag, 0, TAU, 72, { hue: WET, tint: 1.15, wrap: true, flip: false, warp: (a, y) => .035 * Math.abs(Math.sin(a * 7 + Math.sin(y * .4) * .6)) - .02 * Math.cos(y * 2.1), shade: (a, c) => lerp(1.1, .25, a / 12) * (.6 + .6 * Math.abs(Math.sin(c / 72 * TAU * 7))) });
    for (let i = 0; i < 26; i++) { const a = r.range(.1, PI - .1), y = r.range(-15, -5.4), u = (-3.6 - y) / 17, q = Math.sin(lerp(1.75, 3.05, u)) * 1.13 + .12, p = ring(a, q, y), w = r.range(.8, 1.7), h = r.range(.7, 1.3), ry = Math.atan2(Math.cos(a) * RX, Math.sin(a) * RZ);
      m.at(p[0], p[1], p[2], r.range(-.4, .4), 1, ry, .35); if (i % 5 === 4) { m.lathe('plate_dark', [[.5, 0], [.5, .3], [.34, .42], [.3, .1]], 12, { tint: 1.6 }); m.at(p[0], p[1], p[2] + .1); orb(m, .3, 0, 0, .06, ACID, 2.6); } else { m.plate('bone', [[-w, -h * .5], [-w * .5, -h], [w * .6, -h * .9], [w, -h * .2], [w * .8, h * .7], [w * .1, h], [-w * .8, h * .6]], -.3, .26, .16, { hue: IVORY, tint: r.range(.65, 1), side: 'plate_dark', du: r.next(), dv: r.next() }); m.bolt(0, 0, .26, .13); } }
    m.at(0, 0, 0); for (let i = 0; i < 9; i++) { const a = lerp(.15, PI - .15, i / 8); m.tube(i % 2 ? 'plate_dark' : 'membrane', Array.from({ length: 7 }, (_, k) => { const u = k / 6; return ring(a + Math.sin(k * 1.4 + i) * .05, 1.14 + .06 * Math.sin(u * PI), -4 - 12 * u); }), .34, 8, { tint: 1.4 }); }
    W.bag = put(m); W.front.push(W.bag);

    // --- teeth: long outside, then two inner wheels turning against each other
    W.teeth = [[24, .93, -.1, 3.5, .5, 1], [20, .72, -2.2, 3, .44, -1.6], [15, .52, -4.4, 2.6, .4, 2.4]].map(([n, r0, y, l, w, spin], k) => {
      const i = many(view, n, m => { // a hooked blade: x along it, y out of its back
        const S = 6, row = (z, f) => Array.from({ length: S + 1 }, (_, i) => { const u = i / S, t = (1 - u) ** .7; return [u * l, Math.sin(u * 1.9) * l * .16 + f * w * .42 * t, z * w * t]; });
        const A = row(1, 0), B = row(0, 1), C = row(-1, 0), D = row(0, -.6), sh = (a, c) => lerp(.5, 1.3, c / S);
        for (const [p, q] of [[A, B], [B, C], [C, D], [D, A]]) m.grid('bone', [q, p], { hue: k ? [1.1, .98, .74] : IVORY, shade: sh });
        m.at(-.1, 0, 0); m.box('bronze', -.5, -w * .9, -w * 1.05, .22, w * .75, w * 1.05, .1, { tint: 1.1 }); m.at(0, 0, 0);
      }, { cast: k === 0 }); root.add(i.g); return { ...i, n, r0, y, l, spin, turn: k * .2 };
    });
    // --- eyes on stalks
    W.eyes = b.eyes.map(e => {
      const g = new THREE.Group(), q = mesher(4), lids = [];
      q.lathe('plate_dark', [[.5, -1.3], [.98, -.8], [1.04, -.1], [.92, .12]], 16, { tint: 1.5 }); q.lathe('bronze', [[1.0, -.3], [1.12, -.22], [1.12, 0], [.98, .1]], 16, { tint: 1.4 }); for (let i = 0; i < 6; i++) { const a = i * 1.047; q.at(Math.cos(a) * 1.05, Math.sin(a) * 1.05, -.5, a - PI / 2); q.plate('bone', [[-.34, -.12], [.34, -.12], [.24, .5], [0, .74], [-.24, .5]], -.2, .16, .07, { hue: IVORY }); } q.at(0, 0, 0);
      g.add(q.build(mats)); const ball = new THREE.Group(), bm = mesher(4); orb(bm, .8, 0, 0, 0, [.5, .82, .16], 1.15); bm.lathe('dark', [[.34, .74], [.2, .8], [0, .815]], 14, { tint: .5 }); bm.lathe('glow', [[.42, .69], [.34, .745]], 16, { hue: ACID.map(c => c * 5) }); ball.add(bm.build(mats)); g.add(ball);
      for (const s of [1, -1]) { const l = mesher(4), rows = []; for (let i = 0; i <= 5; i++) { const t = i / 5 * PI * .5; rows.push(Array.from({ length: 13 }, (_, k) => { const a = k / 12 * PI; return [Math.cos(a) * Math.cos(t * .98) * .93, s * Math.sin(t) * .93, Math.sin(a) * Math.cos(t * .98) * .93]; })); } l.grid('bone', rows, { hue: IVORY, flip: s > 0, shade: a => lerp(1.3, .7, a / 5) }); const lg = new THREE.Group(); lg.add(l.build(mats)); g.add(lg); lids.push(lg); }
      root.add(g); return { g, ball, lids, dead: 0 };
    });
    // --- vertebrae for the arms, gristle for the stalks
    W.neck = many(view, 6 * 9, m => { m.lathe('membrane', [[.6, -.6], [.82, -.2], [.82, .2], [.6, .6]], 10, { axis: 'x', hue: [1.5, .9, .8] }); m.lathe('plate_dark', [[.84, -.14], [.94, -.08], [.94, .08], [.84, .14]], 10, { axis: 'x', tint: 1.5 }); }); root.add(W.neck.g);
    W.bones = many(view, 4 * 17, m => { m.lathe('plate_dark', [[.62, -.6], [.72, -.3], [.72, .3], [.62, .6]], 12, { axis: 'x', tint: 1.3 }); m.lathe('bone', [[.72, -.4], [.98, -.3], [1.02, .14], [.86, .34], [.7, .38]], 12, { axis: 'x', hue: IVORY }); m.box('bone', -.32, .9, -.16, .26, 1.34, .16, .07, { hue: IVORY, tint: 1.1 }); }, { cast: true }); root.add(W.bones.g);
    W.arms = b.arms.map(a => {
      const g = new THREE.Group(), q = mesher(4), fingers = [];
      q.lathe('plate_dark', [[.5, -1.2], [.78, -.7], [.86, 0], [.6, .5], [0, .6]], 14, { axis: 'x', tint: 1.5 }); q.lathe('bone', [[.8, -.7], [1.06, -.5], [1.04, 0], [.84, .16]], 14, { axis: 'x', hue: IVORY }); orb(q, .22, .52, 0, 0, [.35, .3, .22], .5); g.add(q.build(mats));
      for (let i = 0; i < 4; i++) { const f = mesher(4), fg = new THREE.Group(), up = new THREE.Group(); const S = 7, row = (z, h) => Array.from({ length: S + 1 }, (_, k) => { const u = k / S, t = (1 - u) ** .6 * .3; return [u * 2.3, Math.sin(u * PI * .8) * .75 + h * t, z * t]; }), A = row(1, 0), B = row(0, 1), C = row(-1, 0), D = row(0, -.8); for (const [p, o] of [[A, B], [B, C], [C, D], [D, A]]) f.grid('bone', [o, p], { hue: IVORY, shade: (_, k) => lerp(.7, 1.3, k / S) }); f.lathe('bronze', [[.36, -.3], [.36, .3]], 10, { tint: 1.2 }); fg.add(f.build(mats)); fg.position.set(.35, .45, 0); up.rotation.x = i * PI / 2 + PI / 4; up.add(fg); g.add(up); fingers.push(fg); }
      const j = mesher(4), jg = new THREE.Group(); orb(j, .62, 0, 0, 0, [.42, .3, .24], .35); for (let i = 0; i < 3; i++) { j.at(0, 0, 0, i * 1.047); j.lathe('bone', [[.98, -.14], [1.06, 0], [.98, .14], [.86, 0], [.98, -.14]], 18, { axis: 'x', hue: IVORY }); } j.at(0, 0, 0); jg.add(j.build(mats)); root.add(g, jg); return { g, fingers, joint: jg };
    });
    // --- canisters on chains, and what it spits
    W.cans = []; W.can = () => { const g = new THREE.Group(), q = mesher(3); q.lathe('painted', [[.5, -.95], [.62, -.8], [.62, .55], [.5, .74], [.2, .84]], 14, { axis: 'y', tint: 1.5, hue: [.62, .95, 1] }); for (const y of [-.62, .38]) q.lathe('bronze', [[.62, y], [.7, y + .04], [.7, y + .2], [.62, y + .24]], 14, { axis: 'y', tint: 1.4 }); q.lathe('glow', [[.635, -.2], [.635, .16]], 14, { axis: 'y', hue: COOL }); q.lathe('bronze', [[.2, .8], [.2, 1.05], [.08, 1.1]], 8, { axis: 'y' }); g.add(q.build(mats)); root.add(g); const k = mesher(); chain(k, 0, 9, 0, 8.2, .5); const cg = k.build(mats); root.add(cg); return { g, chain: cg }; };
    W.scrap = many(view, 26, m => { m.box('plate', -.62, -.3, -.3, .5, .26, .3, .1, { tint: 1.3 }); m.box('plate_dark', -.2, -.5, -.2, .7, .1, .36, .08, { tint: 1.5 }); m.tube('bronze', [[-.7, .1, .1], [0, .5, 0], [.6, .2, .2]], .07, 6); }, { cast: true }); root.add(W.scrap.g);
    // --- inside: tongue, cheeks, shut teeth overhead, and flesh round the picture
    W.belly = new THREE.Group(); m = mesher(1.5); const rib = (x, y) => .55 * Math.abs(Math.sin(x * .9 + Math.sin(y * .5))) + .3 * Math.sin(y * 1.9);
    const wall = []; for (let j = 0; j <= 16; j++) wall.push(Array.from({ length: 27 }, (_, i) => { const x = lerp(-11, 11, i / 26), y = lerp(-11, 1.2, j / 16); return [x, y, -7.4 + 6.2 * Math.abs(x / 11) ** 3.2 + 2.4 * Math.max(0, y + 1.5) ** 1.3 * .5 + rib(x, y)]; })); m.grid('membrane', wall, { hue: [1.5, .8, .72], shade: (j, i) => lerp(.5, 1.25, j / 16) * (.6 + .5 * Math.abs(Math.sin(i * .9))) });
    const tongue = []; for (let j = 0; j <= 9; j++) { const u = j / 9; tongue.push(Array.from({ length: 23 }, (_, i) => { const x = lerp(-9.6, 9.6, i / 22), d = u < .8 ? lerp(-6.6, 2, u / .8) : lerp(2, 1.9, (u - .8) * 5), y = u < .8 ? -9 + .2 * Math.sin(x * 1.4 + d) * (d < -.8 ? 1 : 0) + Math.max(0, -d - 3) * .3 : -9 - (u - .8) * 14; return [x, y, d]; })); } m.grid('membrane', tongue, { flip: true, hue: [1.9, .85, .7], shade: j => [.35, .5, .7, .95, 1.2, 1.4, 1.45, 1.4, .9, .3][j] });
    for (let i = 0; i < 19; i++) { const x = -9.3 + i * 1.03, l = r.range(1.7, 2.7) * (1 + Math.abs(x) * .05), d = i % 2 ? .6 : -1.4; m.at(x, .2, d, r.range(-.1, .1)); m.lathe('bone', [[0, -l], [.12, -l * .85], [.34, -l * .45], [.5, 0], [.5, .5]], 9, { axis: 'y', hue: IVORY, shade: a => [1.2, 1.2, 1, .7, .4][a] }); } for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { m.at(s * (9.4 - i * .1), -8.4 + i * 1.7, -.4 - i * .7, s * (1.25 - i * .08)); m.lathe('bone', [[.42, 0], [.3, .8], [.1, 1.7], [0, 1.9]], 8, { axis: 'y', hue: IVORY }); } m.at(0, 0, 0);
    const frame = Array.from({ length: 7 }, (_, j) => Array.from({ length: 49 }, (_, i) => { const a = i / 48 * TAU, c = Math.cos(a), q = Math.sin(a), k = (Math.abs(c) ** 4 + Math.abs(q) ** 4) ** -.25, u = j / 6, g = 1 + u * u * 4.2 + u * .12, w = 1 + (j ? .03 * Math.sin(a * 13) : 0); return [c * k * 9.5 * g * w, -4.7 + q * k * 5.5 * g * w, 1.2 + Math.sin(Math.min(1, u * 3) * PI / 2) * 1.5 + .25 * Math.sin(a * 9 + j * 2)]; })); m.grid('membrane', frame, { wrap: true, flip: true, hue: [1.3, .8, .75], shade: j => [.55, 1.05, .6, .3, .14, .07, .04][j] });
    W.belly.add(m.build(mats, { cast: false })); m = mesher(3); orb(m, 1.15, 0, 0, 0, [.62, 1, .16], 1.5); for (let i = 0; i < 5; i++) { const a = i * 1.257; m.tube('membrane', Array.from({ length: 7 }, (_, k) => { const t = -1.35 + k / 6 * 2.7; return [Math.cos(t) * Math.cos(a) * 1.18, Math.sin(t) * 1.18, Math.cos(t) * Math.sin(a) * 1.18]; }), .13, 6, { hue: [1.6, .7, .6] }); } W.gland = m.build(mats); m = mesher(2); m.lathe('membrane', [[.5, 0], [.26, .3], [.2, .7], [.42, 1]], 10, { axis: 'y', hue: [1.7, .8, .7] }); W.cord = m.build(mats); W.belly.add(W.gland, W.cord); W.belly.visible = false; root.add(W.belly);
    // Where each thing it throws will land: an orange disc on the deck that fills as it falls.
    W.marks = Array.from({ length: 10 }, () => { const s = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { k: { value: 0 } }, vertexShader: 'varying vec2 v; void main(){ v = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 v; uniform float k; void main(){ float r = length(v), rim = smoothstep(.09, .02, abs(r - .88)), in_ = smoothstep(.12, .02, abs(r - mix(.88, .12, k))), a = smoothstep(.9, .8, r) * (.22 + .5 * k * k); vec3 c = vec3(2.6, .6, .05) * a + vec3(2.9, 1., .12) * rim + vec3(3., 1.5, .35) * in_; float o = max(a, max(rim, in_)) * smoothstep(0., .06, k); if (o < .01) discard; gl_FragColor = vec4(c, o); }' })); s.renderOrder = 4; s.visible = false; root.add(s); return s; });
    // The hatch in two halves, for the one time it closes on something.
    W.door = new THREE.Group(); W.leaves = [-1, 1].map(s => {
      const q = mesher(1), g = new THREE.Group(); q.box('plate_dark', -6.4, 0, -11, 6.4, 1.8, 1.6, .2, { tint: 1.4 });
      for (let i = 0; i < 4; i++) { const a = lerp(-6.4, 6.4, i / 4), e = lerp(-6.4, 6.4, (i + 1) / 4); q.box(i % 2 ? 'plate' : 'painted', a + .1, -.25, .6, e - .1, 1.6, 1.95, .16, { tint: 1.1 }); q.bolt(a + .5, .8, 1.95, .14); q.bolt(e - .5, .8, 1.95, .14); }
      for (let i = 0; i < 6; i++) q.box('bronze', -s * 6.4 - .7, -.35, -9 + i * 1.9, -s * 6.4 + .7, 2.1, -8 + i * 1.9, .12, { tint: 1.5 });
      g.add(q.build(mats)); W.door.add(g); return { g, s };
    }); W.door.visible = false;
    root.traverse(o => { o.castShadow = false; });   // lit from below in a dark shaft: nobody misses them, and they were 160 draws a frame
    return W;
}

// The first update of all is on the loading screen: everything shows, so nothing has to be compiled or sent later.
function update(W, run, b, dt) { draw(W, run, b, dt); W.warm = true; }
function draw(W, run, b, dt) {
  const view = W.view, D = view.draw, fx = view.fx, cx = b.x, t = b.t, root = W.root; W.t += dt; W.b = b;
  view.path = run.path; run.path.at(cx, b.y, 0, root.position); root.rotation.y = run.path.heading(cx);
  const inside = b.st === 'inside', still = b.st === 'choke' || b.st === 'fall', T = b.st === 'fall' ? b.stT : 0, chew = b.chew > 0 ? 1 : 0, breath = Math.sin(t * 2.2) * .5 + .5;
  root.position.y += Math.sin(t * 1.7) * .12; if (b.st === 'choke') { root.rotation.z = Math.sin(t * 31) * .02 * smooth(.6, .4, b.stT); } else root.rotation.z = Math.sin(t * .8) * .015;
  // Chewing, slower than three times a second: the lit throat behind the mouth is a large light.
  const gape = clamp(b.gape + (chew ? Math.sin(t * 15) * .3 : 0), 0, 1.1); W.gape = gape;

  // Plates flare with the mouth. Inside, it's a different place.
  for (const g of W.outer ||= root.children.filter(c => c !== W.belly)) g.visible = !inside; W.belly.visible = inside;
  if (inside && !b.gland.dead) { const g = b.gland, x = g.x - cx, y = g.y + 1.4 - b.y; W.gland.position.set(x, y, -1.1); const k = 1 + .07 * Math.sin(t * 7) + (g.flash > 0 ? .12 : 0); W.gland.scale.set(k, 2 - k, k); W.gland.visible = W.cord.visible = true; W.cord.position.set(x, y + .9, -1.1); W.cord.scale.set(1, Math.max(.2, .4 - y - .9), 1); } else W.gland.visible = W.cord.visible = false;
  for (const [i, p] of W.plates.entries()) {
    q4.setFromAxisAngle(p.ax, (gape * .3 + .05 * Math.sin(t * 1.9 + p.a * 2)) + T * (6 + i % 5 * 2)); p.g.quaternion.copy(q4);
    if (T) { const h = p.home, k = .7 + (i * 7 % 5) * .14; p.g.position.set(h.x + Math.cos(p.a) * 15 * k * T, h.y + (24 * k * T - 30 * T * T), h.z + Math.sin(p.a) * 5 * k * T + 2 * T); }
  }
  // Shut in the hatch: what was below it is gone from sight, what was above comes apart.
  if (T) { W.gum.scale.y = W.funnel.scale.y = Math.max(.05, 1 - T * 9); W.gum.visible = W.funnel.visible = W.gullet.visible = T < .14; W.bag.visible = false; }
  W.door.visible = b.shut > 0 && b.st === 'last' || !W.warm; if (W.door.visible && b.shut) { run.path.at(b.cx, b.hatchY, 0, W.door.position); W.door.rotation.y = root.rotation.y; for (const l of W.leaves) l.g.position.x = l.s * (6.4 + 15 * (1 - b.shut)); }
  W.gullet.scale.setScalar(1 + gape * .3);

  // Teeth.
  for (const k of W.teeth) {
    k.turn += dt * k.spin * (chew ? 1.6 : still ? .02 : .1 + (b.st === 'inhale' ? .5 : 0));
    for (let i = 0; i < k.n; i++) {
      const a = i / k.n * TAU + k.turn, p = ring(a, k.r0, k.y), far = Math.sin(a) > .22, wave = Math.sin(t * (chew ? 15 : 2.6) + i * 1.7) * (chew ? .22 : .06);
      const f = lerp(.16, 1.42, clamp(gape + wave, 0, 1.15));
      v1.set(-Math.cos(a) * RX, 0, -Math.sin(a) * RZ).normalize(); v2.set(0, 1, 0); v3.copy(v1).multiplyScalar(Math.cos(f)).addScaledVector(v2, Math.sin(f)); // along the blade
      v3.y += -v3.z * LEAN * .7; v3.normalize(); v2.copy(v1).multiplyScalar(-Math.sin(f)).addScaledVector(new THREE.Vector3(0, 1, 0), Math.cos(f)); v1.crossVectors(v3, v2).normalize(); v2.crossVectors(v1, v3);
      if (T) { const h = .6 + (i * 13 % 7) * .13; p[0] += Math.cos(a) * 17 * h * T; p[1] += 27 * h * T - 32 * T * T; p[2] += (Math.sin(a) + .4) * 7 * h * T; q4.setFromAxisAngle(v1, T * (9 + i % 6 * 3)); v3.applyQuaternion(q4); v2.applyQuaternion(q4); }
      k.set(i, basis(0, p, v3, v2, v1, inside && far ? .001 : 1));
    }
    k.done();
  }

  // Arms and stalks: strings of vertebrae along a curve.
  let n = 0, set = W.neck; const link = (x0, y0, z0, x1, y1, z1, x2, y2, z2, count, s0, s1, roll) => {
    let ox = x0, oy = y0, oz = z0;
    for (let i = 1; i <= count; i++) {
      const u = i / count, w = 1 - u, x = w * w * x0 + 2 * w * u * x1 + u * u * x2, y = w * w * y0 + 2 * w * u * y1 + u * u * y2, z = w * w * z0 + 2 * w * u * z1 + u * u * z2, s = lerp(s0, s1, u);
      v1.set(x - ox, y - oy, z - oz); const l = v1.length() || 1; v1.divideScalar(l); v3.set(0, 0, 1); v2.crossVectors(v3, v1).normalize(); if (roll < 0) v2.negate(); v3.crossVectors(v1, v2);
      m4.makeBasis(v1, v2, v3).scale(v4.set(Math.max(s, l * .84), s, s)).setPosition((x + ox) / 2, (y + oy) / 2, (z + oz) / 2); set.set(n++, m4); ox = x; oy = y; oz = z;
    }
  };
  const by = root.position.y - b.y;
  b.eyes.forEach((e, i) => {
    const o = W.eyes[i], x = e.x - cx, y = e.y - b.y - by, a0 = Math.atan2(.5, e.ox / RX * 1.1), base = ring(e.ox > 0 ? .35 + (10.8 - e.ox) * .1 : PI - .35 - (10.6 + e.ox) * .1, 1.02, -.6); void a0;
    if (T > .1 + i * .1 && !o.gone) { o.gone = 1; fx.boom(e.x, e.y, 1.7, G1, { chunks: 7 }); fx.smoke(e.x, e.y, 5, [.3, .42, .1], 4, { w: .5, op: .6, life: .9 }); } o.g.visible = !o.gone && !inside;
    const end = b.st === 'choke' || b.st === 'last' || T > 0; o.dead = damp(o.dead, e.f || !e.born || end ? 0 : 1, end ? 9 : 5, dt); if (o.gone) return; const dy = -2.4 * o.dead, z = -.7;
    link(base[0], base[1], base[2], (base[0] + x) / 2 + e.ox * .12, Math.max(y, base[1]) + 1.4, z - 2.6, x, y + dy - .1, z - 1.3, 8, .74, .46, 1);
    o.g.position.set(x, y + dy, z); const f = e.f?.flash > 0 ? 1 : 0, s = 1 + f * .12; o.g.scale.setScalar(s); o.g.rotation.set(.12, 0, Math.sin(t + i) * .1);
    const lx = Math.cos(e.look || 0), ly = Math.sin(e.look || 0); o.ball.rotation.set(-ly * .75, lx * .75, 0); o.ball.visible = o.dead < .5;
    const open = (1 - e.shut) * (1 - o.dead); o.lids[0].rotation.x = -open * 1.15; o.lids[1].rotation.x = open * 1.15;
    if (o.dead < .4 && open > .3 && !inside) { // the one to shoot: lit, ringed, and the only green thing up here
      const l = e.lit || 0, s = o.sore = damp(o.sore || 0, f, f ? 9 : 2.5, dt);   // hit after hit it burns brighter and sinks slowly: on and off with every one, it flickered (tools/strobe.mjs)
      D.glow(e.x + lx * .3, e.y + ly * .3, 1.9 + l * 1.5 + s * .8, [lerp(G1[0], 3, s * .6), lerp(G1[1], 3, s * .6), lerp(G1[2], 2, s * .6)], (.2 + .32 * l) * open + s * .3, .6);
      if (l > .1) { D.sprite(2, e.x, e.y, 1.75 + .16 * Math.sin(t * 5), [1.6, 2.8, .7], .75 * l, .9, 0, .9); D.streak(e.x - 2.6, e.y, e.x + 2.6, e.y, .02, .02, G1, .25 * l, .8); }
    }
    else if (o.dead > .6 && Math.random() < .06) fx.spark(fx.at(e.x, e.y + dy, .4), fx.dir(e.x, R(-3, 3), R(1, 5)), [2.4, 1.6, .5], .4, .04);
  });
  W.neck.done(n); n = 0; set = W.bones;
  b.arms.forEach((a, i) => {
    if (T && a.y < b.hatchY + 1) { W.arms[i].g.visible = W.arms[i].joint.visible = false; return; }
    const o = W.arms[i], X = q => q - cx, Y = q => q - b.y - by, x = X(a.x), y = Y(a.y), limp = a.st === 'limp', z = a.st === 'swipe' || a.st === 'wind' ? .5 : .2, ez = -1.1;
    link(X(a.bx), Y(a.by), -3.6, lerp(X(a.bx), X(a.ex), .72), lerp(Y(a.by), Y(a.ey), .3), ez - 1.6, X(a.ex), Y(a.ey), ez, 9, 1.15, .84, a.side);
    link(X(a.ex), Y(a.ey), ez, lerp(X(a.ex), x, .4), lerp(Y(a.ey), y, .4) + .7, ez + .4, x, y, z, 8, .84, .58, a.side);
    let dir = Math.atan2(a.y - a.ey, a.x - a.ex); if (['reach', 'clamp', 'haul', 'pry'].includes(a.st)) dir = PI / 2; if (a.st === 'wind' || a.st === 'swipe') dir = a.side > 0 ? PI : 0;
    o.dir = o.dir === undefined ? dir : o.dir + Math.atan2(Math.sin(dir - o.dir), Math.cos(dir - o.dir)) * (1 - Math.exp(-12 * dt)); o.g.position.set(x, y, z); o.g.rotation.set(0, 0, o.dir);
    for (const f of o.fingers) f.rotation.z = lerp(-.62, .72, a.grip);
    o.joint.position.set(X(a.ex), Y(a.ey), ez + .5); o.joint.rotation.z = o.dir * .5; const hit = a.joint?.flash > 0 ? 1.18 : 1; o.joint.scale.setScalar(a.joint ? hit : .01); if (a.joint?.flash > 0 && !inside) D.glow(a.ex, a.ey, 1.7, G2, .4, .4);
    // Dark, until it's about to strike. Then the whole forearm heats up, elbow to claw.
    a.hot = damp(a.hot || 0, ['wind', 'swipe', 'reach', 'clamp', 'pry'].includes(a.st) ? 1 : 0, a.st === 'spent' ? 5 : 9, dt);
    if (a.hot > .04 && !inside) { const q = a.hot * (.8 + .2 * Math.sin(t * 15)); D.glow(a.x, a.y, 2.5, HEAT, .55 * q, .9); D.glow(a.ex, a.ey, 1.7, HEAT, .4 * q, .5); for (let j = 1; j < 8; j++) { const w = j / 8, m = 1 - w; D.glow(m * m * a.ex + 2 * m * w * lerp(a.ex, a.x, .4) + w * w * a.x, m * m * a.ey + 2 * m * w * (lerp(a.ey, a.y, .4) + .7) + w * w * a.y, 1.15, HEAT, .34 * q, .8); } }
    // Tells. The line it's about to take; the ledge it's about to have.
    if (a.st === 'wind') { const k = smooth(.1, .5, a.t), lock = a.t > .55, x1 = b.cx - a.side * 8.4, w = lock ? .24 : .09; D.beam(a.x, a.y, x1, a.y, w, HEAT, k * (lock ? .65 + .35 * Math.sin(t * 15) : .4), .5, 1); }   // 1: orange right through. Burning white at the core it looked like a floor
    if (a.st === 'swipe') for (let q = 0; q < 3; q++) D.streak(a.x + a.side * (4 + q), a.y + (q - 1) * .7, a.x, a.y + (q - 1) * .5, .05, .34, HEAT, .7, .7, 1);
    if (a.st === 'reach' && a.f) { const f = a.f, k = .5 + .5 * Math.sin(t * 15); D.beam(f.x0, f.y0 + .04, f.x1, f.y0 + .04, .2, HEAT, .4 + k * .4, 1.5, 1); if (Math.random() < .4) fx.smoke(R(f.x0, f.x1), f.y0 - .4, 1, DUST, .4, { vy: -2, w: .22, op: .5, life: .6, d: 1 }); }
    if (limp && Math.random() < .2) fx.burst(a.ex, a.ey, 2, [2.4, 1.5, .4], 6, { life: .3 });
  });
  W.bones.done(n);

  if (W.gulp && (W.gulp.t -= dt) > 0) { const k = W.gulp.t / .55, h = 13 * Math.min(1, (1 - k) * 5), w = 2.6 * k * k; D.beam(W.gulp.x, b.y - 3, W.gulp.x, b.y + h, w, COOL, k, .5); D.beam(W.gulp.x, b.y - 3, W.gulp.x, b.y + h * .8, w * .3, [1.6, 2.4, 2.5], k * .7, .6); }
  b.cans.forEach((c, i) => { const o = W.cans[i] ||= W.can(); o.g.visible = o.chain.visible = c.st !== 'gone' && !inside; if (c.st === 'gone') return; const sw = Math.sin(t * 1.3 + i) * .07 + (c.hit || 0) * Math.sin(t * 40) * .1; o.g.position.set(c.x - cx + (c.st === 'hang' ? sw * 6 * .3 : 0), c.y - b.y - by, 0); o.g.rotation.z = c.st === 'hang' ? sw : c.rot; o.chain.visible = c.st === 'hang' && !inside; o.chain.position.set(c.x - cx, (c.to ? c.y : c.y0) - b.y - by, 0); D.glow(c.x, c.y, 1.5 + (c.hit || 0), COOL, .28 + .14 * Math.sin(t * 6 + i) + (c.hit || 0) * .4, .7); if (c.shake && c.st !== 'gone') { D.beam(c.x, c.y - 1, c.x, b.y - 1, .05, COOL, .28 + .2 * Math.sin(t * 15), .4); D.sprite(2, c.x, c.y, 1.7 + .15 * Math.sin(t * 20), COOL, .8, .8, 0, .9); if (c.st === 'hang' && Math.random() < .5) fx.burst(c.x, c.y + 1, 3, [3, 2.6, 2], 7, { life: .3 }); } if (c.st === 'fall' && Math.random() < .7) fx.smoke(c.x, c.y + .8, 1, [.3, .2, .14], .5, { w: .3, op: .5, life: .6 }); });
  let k = 0; for (const s of run.bolts) if (s.k === 'scrap' && k < 26) { const z = scrapZ(s); m4.makeRotationZ(s.spin || 0).scale(v4.set(1.05, 1.05, 1.05)).setPosition(s.x - cx, s.y - b.y - by, z); W.scrap.set(k++, m4); } W.scrap.done(k);
  k = 0; for (const s of run.bolts) if (s.k === 'scrap' && k < W.marks.length) { const q = W.marks[k++], u = clamp(s.t / s.fly, 0, 1); q.visible = true; q.position.set(s.tx - cx, s.ty + .07 - b.y - by, -.7); q.rotation.set(-PI / 2, 0, 0); q.scale.set(2.7, 3.6, 1); q.material.uniforms.k.value = u; } for (; k < W.marks.length; k++) W.marks[k].visible = !W.warm;

  // A ledge on its way down tips as it goes.
  const lug = (f, dx, dy, a) => { let q = W.hauled.get(f); if (!q) { q = view.hull.movers.find(m => m.o === f); W.hauled.set(f, q); } if (!q) return; const c = (f.x0 + f.x1) / 2, s = run.path.span(c), g = q.g; g.visible = true; g.rotation.set(0, 0, 0); run.path.at(c + dx, f.y0 + dy, 0, g.position); q4.setFromAxisAngle(v1.set(s.s, 0, s.c), -a); g.quaternion.copy(q4); run.path.at(c, f.y0, 0, v2).applyQuaternion(q4); g.position.sub(v2); };
  for (const h of b.haul) { const f = h.f; lug(f, f.px, f.py, h.rot); if (Math.random() < .5) fx.smoke((f.x0 + f.x1) / 2 + f.px + R(-2, 2), f.y0 + f.py, 1, DUST, .8, { w: .4, op: .5, life: .7 }); }
  for (const q of b.rips) { lug(q.o, -q.side * q.t * 1.6, q.y, q.side * Math.min(1.1, q.t * 1.5)); if (Math.random() < .7) fx.burst((q.o.x0 + q.o.x1) / 2 + R(-6, 6), q.o.y0 + q.y, 2, [2.6, 1.3, .4], 8, { life: .5 }); }
  for (const [f, q] of W.hauled) if (!f.haul && q && !b.rips.some(r => r.o === f)) { q.g.quaternion.identity(); W.hauled.delete(f); }

  // Light from below, breath, drool.
  const L = view.hull.deep, lit = T ? smooth(.25, 0, T) : 1;
  if (L) { L[0].color.setRGB(.55, 1, .16); L[1].color.setRGB(.9, .86, .74); run.path.at(cx, b.y - 3.4 + gape * 2, -3, L[0].position); run.path.at(cx + Math.sin(t) * 5, b.y + 3.5, 2.5, L[1].position); const up = b.st === 'last' ? 1 : 0; L[0].intensity = (16 + 62 * gape + up * 110) * lit; L[1].intensity = (20 + up * 40) * lit;
    if (inside) { const g = b.gland; L[1].color.setRGB(1, .55, .4); run.path.at(g.x, g.y + 1.2, .6, L[0].position); W.sore = damp(W.sore || 0, g.flash > 0 ? 1 : 0, g.flash > 0 ? 9 : 2, dt || 0); L[0].intensity = g.dead ? 30 : 130 + 70 * W.sore; run.path.at(cx + Math.sin(t * .6) * 3, b.y - 6, 4, L[1].position); L[1].intensity = 70; } }
  if (lit > 0 && !inside) { D.glow(cx, b.y - 4, 9, G2, (.02 + .13 * gape) * lit, -5); if (Math.random() < .3) fx.ember(fx.at(cx + R(-6, 6), b.y - 1, R(-7, -2)), fx.dir(cx, R(-.6, .6), R(1.5, 5) * (1 + gape)), G1, 1.1, .06); if (Math.random() < .1 + gape * .25) fx.smoke(cx + R(-7, 7), b.y - .5, 1, STEAM, .8, { vy: 2 + gape * 2, w: .9, op: .22, life: 1.7, d: R(-7, -3) }); }
  if (b.belch > 0) D.glow(cx, b.y - 1.5, 7 * smooth(1.25, .4, b.belch), HEAT, .3, -2);
  // Nothing more to win down here: the gate it's about to tear open lights up, in the colour of its bar. That's the way on.
  W.way = damp(W.way || 0, b.held && b.seg === 0 && !inside ? 1 : 0, 5, dt); if (W.way > .02) for (const o of b.valves[0]) if (o.live) {
    const k = W.way * (.6 + .4 * Math.sin(t * 5)); D.beam(o.x0 + .2, o.y0 - .06, o.x1 - .2, o.y0 - .06, .11, KEY, k, 1.7); D.glow((o.x0 + o.x1) / 2, o.y0 - .3, 5.5, KEY, .2 * k, 1.4);
    for (let i = 0; i < 3; i++) { const u = (t * .9 + i / 3) % 1, x = (o.x0 + o.x1) / 2, y = Math.min(o.y0 - 4.4, run.p.y + 4.5) + 3.6 * u, a = W.way * Math.sin(PI * u); for (const q of [-1, 1]) D.beam(x + q * .75, y - .5, x, y, .07, KEY, a, 1.2); } }
  // The breath in: everything streams toward the mouth.
  if (b.pull > 0) for (let i = 0; i < 7; i++) { const u = (t * 1.3 + i * .37) % 1, a = i * 2.4 + Math.floor(t * 1.3 + i * .37), x = cx + Math.sin(a) * 13 * (1 - u * .8), y = b.y + 15 * (1 - u); D.streak(x + Math.sin(a) * 2, y + 3.2, x, y, .02, .1, [1.3, .55, .12], .4 * b.pull * Math.sin(u * PI), Math.cos(a) * 1.5 - 1); }
  if (inside) { const g = b.gland; if (!g.dead) { D.glow(g.x, g.y + 1.4, 4.2, G1, .16 + (W.sore || 0) * .22, -.4); } if (Math.random() < .4) fx.ember(fx.at(cx + R(-8, 8), b.y - 9, R(-4, 1)), fx.dir(cx, 0, R(1, 4)), G1, .9, .06); if (Math.random() < .12) fx.smoke(cx + R(-7, 7), b.y - 8.8, 1, [.2, .3, .08], .5, { vy: 1.2, w: .7, op: .3, life: 1.6, d: R(-4, -1) }); }
  if (b.st === 'choke' && b.stT < .55 && Math.random() < .7) fx.burst(cx + R(-9, 9), b.y + R(-1, 1), 4, [2.6, 1.5, .4], 13, { a: PI / 2, arc: 1.2, life: .5 });
  if (b.st === 'last') { // sparks off both walls on the way up; then drool and breath in your face
    if (!b.up) for (const s of [-1, 1]) fx.burst(b.cx + s * 12.6, b.y + R(-2, 3), 5, [3, 1.6, .5], 16, { a: -PI / 2 + s * .4, arc: .5, life: .5, w: .07 });
    else for (let i = 0; i < 3; i++) fx.puff(fx.at(cx + R(-7, 7), b.y - .5, R(-5, 1)), fx.dir(cx, R(-2, 2), R(9, 18)), i ? STEAM : [.36, .5, .14], .9, .7, 2.2, .45);
  }
}

// What it throws: dark metal, edged in the orange of everything that hurts. Up behind the ledges, dim; then
// down in front of them, bright, with a line from it to its mark on the deck.
const RAW = HEAT, scrapZ = s => lerp(-2.6, .1, smooth(.35, .7, s.t / s.fly));
BOLT_VIEWS.scrap = (v, b) => {
  const D = v.draw, u = clamp(b.t / b.fly, 0, 1), z = scrapZ(b), hot = b.harmless ? .3 : 1;
  D.sprite(2, b.x, b.y, .95, RAW, .35 + .6 * hot, z + .5, 0, .75); D.glow(b.x, b.y, 1.5, RAW, .16 + .3 * hot, z + .3);
  D.streak(b.x - b.vx * .06, b.y - b.vy * .06, b.x, b.y, .04, .34, RAW, .12 + .4 * hot, z, 1);
  if (b.vy < 0) D.beam(b.tx, b.ty + .1, b.x, b.y - .6, .05, RAW, .16 + .5 * u * u, .1, 1);
  // The same mark along the ledge's lip, seen edge on: a lit strip, and two posts that close as it comes.
  const w = lerp(1.7, .3, u); D.beam(b.tx - 1.3, b.ty + .08, b.tx + 1.3, b.ty + .08, .19, RAW, .4 + .5 * u, 1.6, 1); D.glow(b.tx, b.ty + .2, 1.7, RAW, .12 + .3 * u, 1.4);
  for (const q of [-w, w]) D.beam(b.tx + q, b.ty + .02, b.tx + q, b.ty + .95, .1, RAW, .5 + .5 * u, 1.6, 1);
};
when('mawLand', (v, e, run, fx, cam) => { fx.burst(e.x, e.y + .1, 15, [2.8, 1.2, .3], 11, { a: PI / 2, arc: 1.2, life: .35 }); fx.chunks(e.x, e.y + .2, 5, 7, .2); fx.smoke(e.x, e.y + .1, 4, DUST, 2, { r: .8, w: .5, op: .5, life: .6 }); fx.ring(fx.at(e.x, e.y + .15, .6), .3, 1.7, RAW, .2); cam.shake(.07); });
BOLT_VIEWS.acid = (v, b) => { const D = v.draw; D.streak(b.x, b.y + .3 + Math.max(0, -b.vy) * .07, b.x, b.y - .1, .06, .28, HEAT, 1, .3, 1); D.glow(b.x, b.y, 1, HEAT, .5, .3); D.sprite(6, b.x, b.y, .2, HEAT, 1, .4); };

const RUST = [2.6, 1.1, .3];
when('mawRumble', (v, e, run, fx, cam) => { cam.shake(.3); });
when('mawBurst', (v, e, run, fx, cam) => {
  cam.kick = 1; run.stop = Math.max(run.stop, .06); for (let i = 0; i < 9; i++) { const x = e.x - 9 + i * 2.5; fx.boom(x, e.y + R(-1, 1), R(1.6, 2.8), i % 2 ? RUST : G1, { chunks: 11 }); } fx.smoke(e.x, e.y, 34, DUST, 9, { vy: 6, w: 1.3, r: 11, op: .55, life: 1.7 }); fx.ring(fx.at(e.x, e.y, .5), 1, 17, [1.6, 2, .5], .6);
});
when('mawCrunch', (v, e, run, fx, cam) => { const x = e.x; fx.chunks(x, e.y + .4, e.big ? 16 : 8, 9, .34); fx.burst(x, e.y + .3, e.big ? 26 : 12, RUST, 13, { a: PI / 2, arc: 1.1, life: .5 }); fx.smoke(x, e.y, 7, DUST, 3, { r: e.w * .4, w: .6, op: .5, life: .9 }); cam.shake(e.big ? .3 : .13); });
when('mawReach', (v, e, run, fx) => { fx.flash(fx.at(e.x, e.y, .8), 1.8, HEAT, .12); });
when('mawClamp', (v, e, run, fx, cam) => { fx.burst(e.x, e.y + .3, 16, RUST, 11, { life: .4 }); fx.flash(fx.at(e.x, e.y, 1), 2, RUST, .08); cam.shake(.2); });
when('mawTear', (v, e, run, fx, cam) => { const f = e.f; for (const x of [f.x0 + .3, f.x1 - .3]) { fx.burst(x, f.y0, 12, RUST, 11, { life: .45 }); fx.smoke(x, f.y0 - .3, 5, DUST, 2, { w: .5, op: .5 }); } fx.chunks(e.x, f.y0 - .4, 7, 6, .22); cam.shake(.28); });
when('mawPry', (v, e, run, fx, cam) => { cam.shake(.35); fx.smoke(e.x, e.y, 14, DUST, 3, { r: 7, vy: -2, w: .5, op: .5 }); });
when('mawRip', (v, e, run, fx, cam) => { cam.shake(1); cam.kick = 1; run.stop = Math.max(run.stop, .07); for (let i = 0; i < 9; i++) fx.boom(e.x + R(-12, 12), e.y, R(1, 2), RUST, { chunks: 9 }); fx.smoke(e.x, e.y, 26, DUST, 6, { r: 11, w: 1, op: .5, life: 1.4 }); });
when('mawSwipe', (v, e, run, fx, cam) => { cam.shake(.16); fx.smoke(e.x, e.y, 5, DUST, 2, { vx: -e.side * 6, w: .5, op: .4, life: .5 }); });
when('mawBelch', (v, e, run, fx, cam) => { cam.shake(.12); fx.smoke(e.x, e.y - 1, 9, STEAM, 2, { r: 6, vy: 3, w: .9, op: .35, life: 1.3, d: -4 }); });
when('mawSpit', (v, e, run, fx, cam) => { fx.flash(fx.at(e.x, e.y, .4), 2.2, [2.6, 1.6, .3], .08); fx.smoke(e.x, e.y, 3, STEAM, 2, { vy: 7, w: .5, op: .5, life: .6 }); fx.burst(e.x, e.y, 7, HEAT, 12, { a: PI / 2, arc: .5, life: .35 }); cam.shake(.08); });
when('mawSnap', (v, e, run, fx, cam) => { cam.shake(.4); cam.kick = Math.max(cam.kick, .6); fx.burst(e.x, e.y, 30, [2.4, 2.2, 1.4], 14, { life: .3 }); fx.smoke(e.x, e.y, 12, STEAM, 5, { r: 8, w: .8, op: .4 }); });
when('mawChomp', (v, e, run, fx, cam) => { cam.shake(.5); cam.kick = 1; fx.flash(fx.at(e.x, e.y, .6), 3.4, [2.6, 2.6, 1.2], .1); fx.burst(e.x, e.y, 26, G1, 14, { a: PI / 2, arc: 1, life: .5 }); fx.ring(fx.at(e.x, e.y, .4), .5, 4.4, G1, .3); });
when('mawEye', (v, e, run, fx, cam) => { fx.boom(e.x, e.y, 2.2, G1, { chunks: 9 }); fx.smoke(e.x, e.y, 9, [.3, .42, .1], 4, { w: .5, op: .6, life: .9 }); cam.shake(.35); run.stop = Math.max(run.stop, .05); });
when('mawArm', (v, e, run, fx, cam) => { fx.boom(e.x, e.y, 2.6, G1, { chunks: 14 }); cam.shake(.4); run.stop = Math.max(run.stop, .05); });
when('mawLook', (v, e, run, fx) => { fx.ring(fx.at(e.x, e.y, .9), 3.4, .8, G1, .4); fx.flash(fx.at(e.x, e.y, .9), 2.2, G1, .14); });
when('canFeed', (v, e, run, fx, cam) => { fx.flash(fx.at(e.x, e.y, .8), 2.4, COOL, .2); fx.burst(e.x, e.y, 12, COOL, 8, { a: -PI / 2, arc: .8, life: .5 }); fx.smoke(e.x, e.y, 6, STEAM, 2, { vy: -3, w: .5, op: .4, life: .8 }); cam.shake(.15); });
when('canLoose', (v, e, run, fx, cam) => { cam.shake(.2); fx.burst(e.x, e.y + 1, 26, COOL, 10, { life: .6 }); fx.ring(fx.at(e.x, e.y, .6), 3.2, .9, COOL, .5); });
when('canDrop', (v, e, run, fx) => { fx.burst(e.x, e.y + 1, 14, COOL, 10, { life: .4 }); fx.flash(fx.at(e.x, e.y + 1, .5), 1.4, COOL, .08); });
// A canister goes off in the throat in its own blue, and comes back up.
when('mawGulp', (v, e, run, fx) => { if (!e.can) return; if (KEPT) KEPT.gulp = { x: e.x, t: .55 }; fx.light(fx.at(e.x, e.y + 2, 2), COOL, 500, 40, .7); fx.flash(fx.at(e.x, e.y, 1), 4.5, COOL, .2); fx.ring(fx.at(e.x, e.y + 1, 1), 1, 13, COOL, .55); fx.burst(e.x, e.y, 70, COOL, 26, { a: PI / 2, arc: .45, life: .9 }); });
when('mawGulp', (v, e, run, fx, cam) => { cam.shake(1); cam.kick = 1; run.stop = Math.max(run.stop, .1); const p = fx.at(e.x, e.y - 2, -3); fx.light(p, [3, 1.6, .3], 420, 34, .6); fx.flash(p, 12, [2.6, 1.6, .4], .2); for (let i = 0; i < 26; i++) fx.puff(fx.at(e.x + R(-8, 8), e.y + R(-2, 1), R(-8, 0)), fx.dir(e.x, R(-3, 3), R(8, 17)), i % 3 ? [.3, .26, .2] : [.36, .5, .14], 1.2, .8, 2.4, .6); fx.burst(e.x, e.y, 60, [2.6, 2, .5], 20, { a: PI / 2, arc: .8, life: .8 }); });
when('mawStagger', (v, e, run, fx, cam) => { cam.shake(.3); });
when('mawHush', (v, e, run, fx) => { fx.smoke(e.x, e.y, 14, STEAM, 2, { r: 10, w: 1.2, op: .3, life: 2 }); });
when('mawLunge', (v, e, run, fx, cam) => { cam.shake(1); cam.kick = 1; });
when('mawSwallow', (v, e, run, fx, cam) => { cam.shake(1); cam.kick = 1; fx.burst(e.x, e.y - 1, 50, [2.4, 2.2, 1.4], 16, { life: .4 }); });
when('mawDrip', (v, e, run, fx) => { fx.flash(fx.at(e.x, e.y, .3), .9, HEAT, .22, false); });
when('splat', (v, e, run, fx) => { fx.burst(e.x, e.y, 7, HEAT, 7, { a: PI / 2, arc: 1, life: .3 }); fx.ring(fx.at(e.x, e.y, .4), .1, 1, HEAT, .2); });
when('mawGag', (v, e, run, fx, cam) => { if (Math.random() < .3) { fx.burst(e.x, e.y + 1.4, 6, G1, 9, { life: .35 }); cam.shake(.05); } });
when('mawHeave', (v, e, run, fx, cam) => { cam.shake(1); cam.kick = 1; run.stop = Math.max(run.stop, .09); for (let i = 0; i < 40; i++) fx.puff(fx.at(e.x + R(-7, 7), e.y - R(0, 8), R(-5, 1)), fx.dir(e.x, R(-3, 3), R(12, 30)), i % 2 ? [.34, .5, .14] : STEAM, 1.3, .9, 2.4, .6); fx.burst(e.x, e.y - 3, 70, G1, 28, { a: PI / 2, arc: .5, life: .8 }); fx.light(fx.at(e.x, e.y, 0), G1, 300, 30, .5); });
when('mawRage', (v, e, run, fx, cam) => { cam.shake(.8); cam.kick = 1; fx.ring(fx.at(e.x, e.y, 0), 2, 20, [2.6, .7, .2], .7); fx.smoke(e.x, e.y, 22, [.3, .2, .16], 6, { r: 10, vy: 6, w: 1.1, op: .5, life: 1.4 }); });
when('mawChoke', (v, e, run, fx, cam) => { cam.shake(1); cam.kick = 1; fx.flash(fx.at(e.x, e.y, 0), 14, [2.6, 2.4, 1.2], .16); });
when('mawJam', (v, e, run, fx, cam) => { cam.shake(.55); fx.chunks(e.x + R(-6, 6), e.y + .5, 9, 10, .3); fx.burst(e.x + R(-7, 7), e.y, 34, [3, 1.8, .5], 17, { a: PI / 2, arc: 1.2, life: .6, w: .07 }); fx.smoke(e.x, e.y, 9, DUST, 4, { r: 8, w: .7, op: .5 }); });
when('mawTop', (v, e, run, fx, cam) => { cam.shake(1); cam.kick = 1; for (let i = 0; i < 7; i++) fx.boom(e.x - 9 + i * 3, e.y + R(-1, 1), R(1.4, 2.4), i % 2 ? G1 : [2.4, 2.2, 1.6], { chunks: 12 }); fx.smoke(e.x, e.y, 24, DUST, 9, { r: 10, vy: 7, w: 1.2, op: .5, life: 1.3 }); });
// The hatch. Everything we have.
when('mawSlam', (v, e, run, fx, cam) => {
  cam.shake(1); cam.kick = 1.6; const W = [1.5, 1.4, 1.25];
  // Bright at both jaws of the hatch: the neck between them has to be seen. So no rings across it.
  for (const s of [-1, 1]) fx.flash(fx.at(e.x + s * 10.5, e.y + .4, 2), 7, W, .12); fx.light(fx.at(e.x, e.y + 3, 3), W, 300, 40, .4);
  for (let i = 0; i < 13; i++) { const x = e.x - 12 + i * 2; fx.boom(x, e.y + R(0, 2), R(1.1, 1.9), i % 3 ? [.6, 1.4, .15] : W, { chunks: 16 }); fx.chunks(x, e.y + 1.5, 9, 21, .42); }
  for (let i = 0; i < 90; i++) fx.puff(fx.at(e.x + R(-11, 11), e.y + 1, R(-6, 2)), fx.dir(e.x, R(-9, 9), R(8, 27)), i % 3 ? [.4, .62, .12] : STEAM, 1.1, .7, 2.2, .6);
  fx.burst(e.x, e.y + 1, 120, G1, 34, { a: PI / 2, arc: 1.2, life: 1, w: .1 }); fx.burst(e.x - 6, e.y + 1, 50, RUST, 28, { a: PI * .75, arc: .5, life: .8 }); fx.burst(e.x + 6, e.y + 1, 50, RUST, 28, { a: PI * .25, arc: .5, life: .8 });
});
when('mawThump', (v, e, run, fx, cam) => { cam.shake(1); cam.kick = .6; for (let i = 0; i < 46; i++) fx.puff(fx.at(e.x + R(-12, 12), e.y - R(0, 6), R(-9, 1)), fx.dir(e.x, R(-1, 1), R(9, 24)), DUST, 2.2, 1.3, 2.6, .5); fx.light(fx.at(e.x, e.y - 4, 0), [2, 1.2, .4], 200, 40, 1); });
when('mawDay', (v, e, run, fx, cam) => { cam.shake(.6); cam.kick = 1; for (let i = 0; i < 9; i++) fx.boom(e.x - 11 + i * 2.8, e.y, 2, [2.6, 2.2, 1.6], { chunks: 9 }); });
