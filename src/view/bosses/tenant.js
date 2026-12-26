import { THREE, U, hook, AIR_GLSL, airUniforms } from '../shared.js';
import { BOSS_VIEWS } from './all.js';
import { PROPS } from '../props.js';
import { THEMES, BLOCKS } from '../hull.js';
import { MOODS } from '../sky.js';
import { when } from '../events.js';
import { surface } from '../materials.js';
import { mesher, loft, orb } from '../foes/parts.js';
import { WARM } from '../mesher.js';
import { HULL, CAR, TOWER, slabAt } from '../../sim/bosses/tenant.js';
import { clamp, damp, lerp, smooth, Rng } from '../../core/math.js';
import { GLOW, STAR, RING } from '../draw.js';

// THE TENANT, drawn. Everything stands in one group (root) laid along the arena's
// face: x from its left edge, y from the road, z out toward you. RIG plays at z = 0.
// Built once with the level and kept: the crab, a ferry in two halves, three
// streetcars, a lighthouse and a church bell far too small for it.
const PI = Math.PI, TAU = PI * 2, R = (a, b) => a + (b - a) * Math.random();
const CREAM = [1.12, 1.05, .9], NAVY = [.5, .62, .72], LEAD = [1.25, .5, .4], MAROON = [.95, .34, .3], SHELL = [1.2, .62, .6], FLESH = [1.75, 1.02, .9], PALE = [1.35, 1.25, 1.05];
const SOFT = [2.7, 1.35, 1.05], HOT = [3, 1.15, .22], SUN = [2.5, 2.1, 1.25], GO = [1.1, 2.35, .4], SULPHUR = [2.2, 1.24, .2], DUST = [.26, .23, .15], ACID = [.76, .43, .10];
const V = () => new THREE.Vector3(), v1 = V(), v2 = V(), v3 = V(), v4 = V(), v5 = V(), v6 = V(), m4 = new THREE.Matrix4(), m5 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), OUT = new THREE.Vector3(0, 0, 1);

// ---- small helpers ----------------------------------------------------------
const lampMat = () => hook(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
const lit = (m, mats, mat) => { const g = m.build(mats, { cast: false }); g.traverse(o => { if (o.isMesh) o.material = mat; }); return g; };
function many(mats, n, m, o = {}) {
  const g = m.build(mats), list = [], h = new THREE.Group();
  for (const q of g.children) { const i = new THREE.InstancedMesh(q.geometry, q.material, n); i.castShadow = o.cast ?? true; i.receiveShadow = q.receiveShadow; i.frustumCulled = false; list.push(i); } h.add(...list);
  return { g: h, n: 0, add(mat) { for (const q of list) q.setMatrixAt(this.n, mat); this.n++; }, done() { for (const q of list) { q.count = this.n; q.instanceMatrix.needsUpdate = true; q.visible = this.n > 0; } this.n = 0; } };
}
// A piece from a to b, its back toward `up`. len is how long it was built.
function bone(out, a, b, up, len, thick = 1) {
  v1.subVectors(b, a); const l = v1.length() || .01; v1.divideScalar(l); v3.crossVectors(v1, up); if (v3.lengthSq() < 1e-5) v3.crossVectors(v1, OUT); v3.normalize(); v2.crossVectors(v3, v1);
  return out.makeBasis(v1, v2, v3).scale(v4.set(l / len, thick, thick)).setPosition(a);
}
// Two bones from a to c, bending toward pole. The joint goes to out.
function joint(a, c, l1, l2, pole, out) {
  v1.subVectors(c, a); let d = v1.length() || .01; v1.divideScalar(d); const k = clamp((l1 * l1 + d * d - l2 * l2) / (2 * d), -l1, l1), h = Math.sqrt(Math.max(0, l1 * l1 - k * k));
  v2.copy(pole).addScaledVector(v1, -pole.dot(v1)).normalize(); return out.copy(a).addScaledVector(v1, k).addScaledVector(v2, h);
}
// Words on things. Painted once.
function sign(text, w, h, ink, ground, o = {}) {
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w); const g = c.getContext('2d'); g.fillStyle = ground; g.fillRect(0, 0, 512, c.height);
  g.fillStyle = ink; let s = c.height * .74; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 ${s}px "Avenir Next Condensed", "Arial Narrow", Arial, sans-serif`; const q = g.measureText(text).width; if (q > 460) { s *= 460 / q; g.font = `800 ${s}px "Avenir Next Condensed", "Arial Narrow", Arial, sans-serif`; } g.fillText(text, 256, c.height * .54);
  if (!o.clean) { g.globalCompositeOperation = 'multiply'; for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${90 + (i * 37) % 60},${60 + (i * 13) % 40},30,${.05 + (i % 7) * .02})`; const x = (i * 97) % 512; g.fillRect(x, (i * 53) % c.height, 2 + i % 5, c.height); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), o.glow ? hook(new THREE.MeshBasicMaterial({ map: t, toneMapped: false })) : surface(new THREE.MeshStandardMaterial({ map: t, roughness: .7, metalness: .1 }), false)); return m;
}

// ---- the ferry --------------------------------------------------------------
const beam = x => 4.7 * Math.sqrt(Math.max(.02, 1 - Math.abs(x / 12.3) ** 8)), ZC = -3.5;
function ferry(mats, s, r, wins) {
  const m = mesher(1.2), w = mesher(1), X0 = s < 0 ? -12.1 : .02, X1 = s < 0 ? -.02 : 12.1, N = 16, xs = Array.from({ length: N + 1 }, (_, i) => lerp(X0, X1, i / N)), tooth = i => (s < 0 ? N - i : i) < 2 ? 0 : 0;
  const z = (x, y) => ZC + beam(x) * (.84 + .16 * y / HULL.deck), band = (k, y0, y1, o, rag) => m.grid(k, [0, .5, 1].map(v => xs.map((x, i) => { const y = lerp(rag ? -rag[i] : y0, y1, v); return [x, y, z(x, Math.max(0, y))]; })), o);
  const rag = xs.map((_, i) => i % 2 ? r.range(.2, .95) : r.range(-.1, .25)); void tooth;
  band('corroded', 0, 1.25, { hue: LEAD, tint: 1.35, shade: a => [.6, .9, 1][a] }, rag); band('enamel', 1.25, 1.5, { hue: CREAM }); band('corroded', 1.5, 3.12, { hue: NAVY, tint: 1.25 });
  for (let i = 0; i < N; i++) { // the edge you stand on: white, and worn
    const a = xs[i], b = xs[i + 1], za = z(a, 3.6) + .12, zb = z(b, 3.6) + .12, u = q => q / 12 + .3;
    m.poly('trim_long', [[a, 3.1, za - .06], [b, 3.1, zb - .06], [b, 3.53, zb], [a, 3.53, za]], { uv: [[u(a), .04], [u(b), .04], [u(b), .93], [u(a), .93]], tint: 1.1 });
    m.poly('trim_long', [[a, 3.53, za], [b, 3.53, zb], [b, 3.6, zb - .1], [a, 3.6, za - .1]], { uv: [[u(a), .93], [u(b), .93], [u(b), 1], [u(a), 1]], tint: 2.3 });
    m.poly('deck_calm', [[a, 3.6, za - .1], [b, 3.6, zb - .1], [b, 3.6, -7.4], [a, 3.6, -7.4]], { shade: [1.15, 1.15, .4, .4], hue: [1, .95, .85] });
  }
  m.tube('plate_dark', xs.map(x => [x, 2.75, z(x, 2.75) + .1]), .13, 7, { tint: 1.7 });
  // Inside: black, with ribs, where it lives.
  m.poly('dark', [[X0, -.2, -7.6], [X1, -.2, -7.6], [X1, 3.4, -7.6], [X0, 3.4, -7.6]], { tint: .7 }); for (let i = 0; i < 5; i++) { const x = lerp(X0, X1, (i + .5) / 5); m.box('plate_dark', x - .13, -.6, -7.5, x + .13, 3.2, -7, .05, { tint: .8 }); }
  // The house on top.
  const H0 = s < 0 ? -7.6 : 0, H1 = s < 0 ? 0 : 7.6, U0 = s * 6.3 < 0 ? -6.3 : 0, U1 = s < 0 ? 0 : 6.3;
  m.box('enamel', H0, 3.6, -7, H1, 5.62, -1.45, .06, { hue: CREAM }); m.box('enamel_b', U0, 5.62, -6.8, U1, 7.2, -1.75, .06, { hue: CREAM, tint: .95 });
  m.box('painted', H0, 5.5, -7.1, H1, 5.7, -1.3, .04, { hue: LEAD, tint: 1.1 });
  const pane = (x, y, ww, hh, zz, k) => { m.box('plate_dark', x - ww / 2 - .07, y - hh / 2 - .07, zz - .08, x + ww / 2 + .07, y + hh / 2 + .07, zz + .05, .03, { tint: 1.3 }); wins[k].lamp(x, y, zz + .06, ww, hh, [1, .74, .36], r.range(1.1, 2.2)); };
  for (let i = 0; i < 5; i++) { const x = s * (.95 + i * 1.42); if (i !== 2) pane(x, 4.75, .86, .92, -1.45, r.int(0, 3)); else { m.box('plate_dark', x - .5, 3.62, -1.5, x + .5, 5.35, -1.4, .04, { tint: 1.5 }); pane(x, 4.8, .5, .6, -1.38, r.int(0, 3)); } }
  for (let i = 0; i < 6; i++) pane(s * (.6 + i * 1.02), 6.45, .6, .58, -1.75, r.int(0, 3));
  // A canopy over the walk, white at the edge: that's a floor too.
  m.box('plate_dark', U0 - (s < 0 ? .25 : 0), 7.18, -7, U1 + (s > 0 ? .25 : 0), 7.4, .5, .05, { tint: 1.4, top: 'deck_calm' });
  for (let i = 0; i < 4; i++) { const a = lerp(U0, U1, i / 4), b = lerp(U0, U1, (i + 1) / 4), u = q => q / 12; m.poly('trim_long', [[a, 7.12, .5], [b, 7.12, .5], [b, 7.4, .56], [a, 7.4, .56]], { uv: [[u(a), .9], [u(b), .9], [u(b), 1], [u(a), 1]], tint: 2.2 }); }
  for (const x of [1.5, 3.8, 6.1]) m.tube('enamel', [[s * x, 3.6, .3], [s * x, 7.2, .3]], .055, 6, { hue: CREAM, tint: 1.2 });
  // Bridge, funnel, horns, a boat nobody took, two rings.
  m.box('enamel', s * 4.6 - 1.5, 7.4, -6.2, s * 4.6 + 1.5, 9.1, -2.6, .1, { hue: CREAM }); m.box('plate_dark', s * 4.6 - 1.7, 9.05, -6.4, s * 4.6 + 1.7, 9.28, -2.3, .06, { tint: 1.5 }); for (let i = -1; i <= 1; i++) pane(s * 4.6 + i * .92, 8.35, .74, .74, -2.6, 0);
  m.at(s * 1.9, 7.3, -5); m.lathe('painted', [[.72, 0], [.72, 2.5]], 16, { axis: 'y', hue: [1.5, .75, .35] }); m.lathe('plate_dark', [[.74, 2.5], [.8, 3.3], [.62, 3.34], [.55, 2.6]], 16, { axis: 'y', tint: 1.4 }); m.lathe('enamel', [[.75, 1.5], [.75, 1.9]], 16, { axis: 'y', hue: CREAM });
  m.at(s * 1.9 + .3, 9.1, -4.1, 0, 1, 0, 0); m.lathe('bronze', [[.09, -.6], [.1, .1], [.18, .4], [.34, .62]], 10, { tint: 2 }); m.at(s * 1.9 - .2, 9.3, -4.1); m.lathe('bronze', [[.07, -.6], [.08, .1], [.14, .3], [.26, .5]], 10, { tint: 2 }); m.at(0, 0, 0);
  loft(m, 'painted', [[s * 2.9 - 1.5, 6.1, .05, .05], [s * 2.9 - 1.1, 6, .32, .36], [s * 2.9, 5.95, .42, .5], [s * 2.9 + 1.1, 6, .32, .36], [s * 2.9 + 1.5, 6.1, .05, .05]].map(q => [q[0], q[1] - .1, q[2], q[3]]), { hue: [1.4, .7, .32], lo: .6 });
  for (const x of [5.6, 7.1]) { m.at(s * x, 4.75 - (x > 7 ? 0 : 0), -1.3); if (x > 7) { const ring = Array.from({ length: 17 }, (_, i) => [Math.cos(i / 16 * TAU) * .36, Math.sin(i / 16 * TAU) * .36, 0]); m.tube('enamel', ring, .1, 7, { hue: [1.7, .6, .25] }); } m.at(0, 0, 0); }
  // Weed and barnacles: it has been down here a long time.
  for (let i = 0; i < 26; i++) { const x = r.range(X0 + .6, X1 - .4), y = r.range(-.2, 2.6) * r.next(), a = r.range(.09, .24); m.at(x, y, z(x, y) - .02, 0, 1, clamp(x / 12, -1, 1) ** 7); m.lathe('bone_plain', [[a, 0], [a * .8, a * .8], [a * .4, a * 1.2], [a * .3, a * .7]], 7, { hue: PALE, tint: r.range(.6, 1) }); m.at(0, 0, 0); }
  for (let i = 0; i < 9; i++) { const x = r.range(X0 + .5, X1 - .5), l = r.range(.7, 2.1), zz = z(x, 0) - .1; m.tube('stomach', [[x, .5, zz + .12], [x + r.range(-.1, .1), -l * .5, zz + .05], [x + r.range(-.25, .25), -l, zz]], u => .09 * (1 - u * .8), 5, { tint: .8 }); }
  // Where it breaks: decks, a torn edge.
  for (const y of [.9, 2.2, 3.5, 5.6]) m.box('plate_dark', s < 0 ? -.8 : -.35, y, -6.8, s < 0 ? .35 : .8, y + .14, -1.6, .03, { tint: 1.5 });
  const g = new THREE.Group(); g.add(m.build(mats)); void w; return g;
}

// ---- the streetcars -----------------------------------------------------------
// Lying along x, middle at the origin, three metres tall. open: no near side, so
// you can stand in it.
function car(mats, r, wins, open) {
  const m = mesher(1.4), L = CAR.len / 2, h = CAR.tall / 2, D = 1.3;
  const side = z => { const s = Math.sign(z);
    m.at(0, 0, 0, 0, 1, s > 0 ? 0 : PI); m.box('painted', -L + .35, -h + .25, D - .2, L - .35, -.12, D, .05, { hue: MAROON, tint: 1.2 }); m.box('enamel', -L + .35, .98, D - .2, L - .35, h - .18, D - .02, .05, { hue: CREAM }); m.box('enamel', -L + .3, -.2, D - .2, L - .3, .02, D + .04, .03, { hue: CREAM, tint: 1.1 });
    for (let i = 0; i <= 7; i++) { const x = lerp(-L + .45, L - .45, i / 7); m.box('enamel', x - .1, 0, D - .2, x + .1, 1, D - .02, .03, { hue: CREAM }); if (i < 7) wins[r.int(0, wins.length - 1)].at(0, 0, 0, 0, 1, s > 0 ? 0 : PI).lamp(x + .55, .5, D - .12, .94, .94, [1, .8, .42], r.range(.7, 1.6)); }
    m.at(0, 0, 0); };
  if (!open) side(1); side(-1);
  // Ends, roof, trolley pole, wheels.
  for (const s of [-1, 1]) { m.box('painted', s > 0 ? L - .4 : -L, -h + .25, -D + .1, s > 0 ? L : -L + .4, -.1, D - .1, .12, { hue: MAROON, tint: 1.1 }); m.box('enamel', s > 0 ? L - .35 : -L + .05, .95, -D + .15, s > 0 ? L - .05 : -L + .35, h - .2, D - .15, .1, { hue: CREAM }); for (const z of open ? [-1] : [-1, 1]) m.box('enamel', s > 0 ? L - .35 : -L + .05, -.1, z * (D - .2) - .1, s > 0 ? L - .1 : -L + .35, 1, z * (D - .2) + .1, .03, { hue: CREAM }); }
  m.box('plate', -L + .1, h - .22, -D - .05, L - .1, h, D + .02, .1, { tint: 1.1, top: 'deck_calm' }); m.box('plate', -L + 1.4, h, -.7, L - 1.4, h + (open ? 0 : .2), .1, .06, { tint: .9 });
  for (let i = 0; i < 4; i++) { const a = lerp(-L + .1, L - .1, i / 4), b = lerp(-L + .1, L - .1, (i + 1) / 4); m.poly('trim_long', [[a, h - .2, D + .03], [b, h - .2, D + .03], [b, h + .01, D + .05], [a, h + .01, D + .05]], { uv: [[a / 12, .9], [b / 12, .9], [b / 12, 1], [a / 12, 1]], tint: 2.2 }); }
  m.box('plate_dark', -L + .4, -h, -D + .2, L - .4, -h + .3, D - .25, .05, { tint: 1.3 });
  for (const x of [-2.6, 2.6]) for (const q of [-.55, .55]) { m.at(x + q, -h + .05, D - .3); m.lathe('plate_dark', [[.42, -.1], [.46, 0], [.42, .1], [.12, .14], [0, .14]], 14, { tint: 1.7 }); m.at(0, 0, 0); }
  if (open) { for (let i = 0; i < 4; i++) { const x = lerp(-3, 3, i / 3); m.tube('bronze', [[x, -h + .3, -.75], [x, h - .2, -.75]], .035, 5, { tint: 2 }); m.box('corroded', x - .75, -h + .3, -1.1, x + .35, -h + .85, -.6, .06, { hue: MAROON, tint: 1.2 }); } m.tube('bronze', [[-L + .5, h - .5, -.5], [L - .5, h - .5, -.5]], .03, 5, { tint: 2 }); }
  for (let i = 0; i < 12; i++) { const x = r.range(-L + .4, L - .4), y = r.range(-h + .3, -.2), a = r.range(.07, .17); m.at(x, y, open ? -D : D); if (!open) m.lathe('bone_plain', [[a, 0], [a * .8, a * .8], [a * .4, a * 1.2], [a * .3, a * .7]], 7, { hue: PALE, tint: .85 }); m.at(0, 0, 0); }
  return m.build(mats);
}
function nose(mats) {
  const m = mesher(1.6), l = mesher(1.6), h = CAR.tall / 2; // looks along x
  m.at(0, 0, 0, 0, 1, PI / 2); m.box('painted', -1.2, -h + .2, -.3, 1.2, -.05, .28, .16, { hue: MAROON, tint: 1.25 }); m.box('enamel', -1.2, .95, -.3, 1.2, h, .2, .14, { hue: CREAM }); for (const x of [-1.1, 0, 1.1]) m.box('enamel', x - .09, -.1, -.2, x + .09, 1, .16, .03, { hue: CREAM });
  m.box('plate_dark', -1.15, -h - .1, -.2, 1.15, -h + .3, .5, .08, { tint: 1.6 }); for (const s of [-1, 1]) l.lamp(s * .55, .48, .05, .9, .9, [1, .8, .42], .8);
  m.at(.28, -.62, 0, 0, 1, PI / 2); m.lathe('bronze', [[.62, -.1], [.68, .2], [.6, .34], [.5, .3]], 18, { tint: 1.9 }); m.at(0, 0, 0);
  const g = new THREE.Group(), mat = lampMat(), eye = mesher(2); eye.at(.55, -.62, 0, 0, 1, PI / 2); eye.lathe('glow', [[.52, 0], [.3, .1], [0, .14]], 16, { hue: [1, .96, .8] });
  const lens = lit(eye, mats, mat), s = sign('NOT IN SERVICE', 1.5, .36, '#ffdf9a', '#1a120a', { glow: true, clean: true }); s.rotation.y = PI / 2; s.position.set(.24, 1.2, 0); g.add(m.build(mats), l.build(mats), lens, s); return { g, mat };
}

// ---- the lighthouse -------------------------------------------------------------
// Foot at the origin, the lamp TOWER.tall above it.
function tower(mats, r, wins) {
  const m = mesher(1.1), H = 8.5, rad = y => lerp(2.25, 1.42, y / H);
  for (let i = 0; i < 5; i++) { const a = H * i / 5, b = H * (i + 1) / 5; m.lathe(i % 2 ? 'painted' : 'enamel', [[rad(a), a], [rad(b), b]], 26, { axis: 'y', hue: i % 2 ? [1.25, .56, .42] : [1.1, 1.04, .86], tint: i % 2 ? 1.1 : 1.05 }); }
  // The foot it tore off with: a ragged lump of the rock it stood on.
  m.lathe('corroded', [[.3, -2.4], [1.3, -1.9], [2.2, -1], [2.75, -.2], [2.7, .35], [2.3, .5]], 13, { axis: 'y', hue: [1, .9, .75], tint: 1.1, shade: (a, c) => (.6 + .1 * a) * (c % 2 ? 1 : .75) });
  // Door, windows up the stairs.
  m.box('plate_dark', -.62, .45, 1.9, .62, 2.35, 2.3, .08, { tint: 1.7 }); m.box('dark', -.44, .5, 2.1, .44, 2.15, 2.34, .03); for (const [a, y] of [[.5, 3.6], [-.35, 5.1], [.4, 6.7]]) { const q = rad(y); m.at(Math.sin(a) * q, y, Math.cos(a) * q, 0, 1, a); m.box('plate_dark', -.3, -.42, -.1, .3, .42, .06, .04, { tint: 1.6 }); wins[1].at(Math.sin(a) * q, y, Math.cos(a) * q, 0, 1, a).lamp(0, 0, .08, .38, .6, [1, .74, .36], 1.7); } m.at(0, 0, 0);
  // Gallery, rail, lantern.
  m.lathe('plate_dark', [[1.4, H - .5], [2.1, H - .05], [2.15, H + .15], [1.4, H + .16]], 24, { axis: 'y', tint: 1.5 }); m.lathe('enamel', [[2.16, H - .02], [2.18, H + .14]], 24, { axis: 'y', hue: CREAM, tint: 1.6 });
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, x = Math.cos(a) * 2.05, z = Math.sin(a) * 2.05; m.tube('plate_dark', [[x, H + .1, z], [x, H + .95, z]], .035, 5, { tint: 1.8 }); } for (const y of [.55, .95]) m.tube('plate_dark', Array.from({ length: 25 }, (_, i) => [Math.cos(i / 24 * TAU) * 2.05, H + y, Math.sin(i / 24 * TAU) * 2.05]), .035, 5, { tint: 1.8 });
  for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * TAU; m.tube('plate_dark', [[Math.cos(a) * 1.32, H + .1, Math.sin(a) * 1.32], [Math.cos(a) * 1.32, H + 2.9, Math.sin(a) * 1.32]], .06, 5, { tint: 1.5 }); }
  m.lathe('painted', [[1.62, H + 2.85], [1.7, H + 3.05], [1.35, H + 3.6], [.7, H + 4.1], [.22, H + 4.35], [.2, H + 4.6], [0, H + 4.7]], 20, { axis: 'y', hue: [1.25, .56, .42] }); m.lathe('bronze', [[.12, H + 4.6], [.24, H + 4.85], [.12, H + 5.1], [.03, H + 5.2], [.02, H + 6.6]], 8, { axis: 'y', tint: 1.6 });
  for (let i = 0; i < 18; i++) { const a = r.range(-1.2, 1.2), y = r.next() ** 2 * 5, q = rad(y), k = r.range(.09, .24); m.at(Math.sin(a) * q, y, Math.cos(a) * q, 0, 1, a); m.lathe('bone_plain', [[k, 0], [k * .8, k * .8], [k * .4, k * 1.2], [k * .3, k * .7]], 7, { hue: PALE, tint: .85 }); } m.at(0, 0, 0);
  return m.build(mats);
}
// An eye: ball, a hole in it that goes where it looks, two lids that do the talking.
function eye(mats, rr, hue, o = {}) {
  const g = new THREE.Group(), ball = new THREE.Group(), b = mesher(4), mat = lampMat(), p = mesher(4), lids = [];
  orb(b, rr, 0, 0, 0, hue, 1); const white = lit(b, mats, mat); p.lathe('dark', [[rr * .52, rr * .82], [rr * .3, rr * .96], [0, rr * 1.02]], 16, { tint: .25 }); let ir = null; if (o.iris) { const q = mesher(4); q.lathe('glow', [[rr * .74, rr * .68], [rr * .5, rr * .88]], 18, { hue: o.iris }); ir = lit(q, mats, mat); ball.add(ir); } const gl = mesher(4); gl.at(rr * .22, rr * .24, rr * .99); gl.lathe('glow', [[rr * .11, 0], [0, .02]], 8, { hue: [3, 3, 2.8] }); const wet = o.iris ? [] : [gl.build(mats)]; ball.add(white, p.build(mats, { cast: false }), ...wet); g.add(ball);
  for (const s of [1, -1]) { const l = mesher(4), rows = []; for (let i = 0; i <= 5; i++) { const t = i / 5 * PI * .5; rows.push(Array.from({ length: 15 }, (_, k) => { const a = k / 14 * PI; return [Math.cos(a) * Math.cos(t * .98) * rr * 1.12, s * Math.sin(t) * rr * 1.12, Math.sin(a) * Math.cos(t * .98) * rr * 1.12]; })); } l.grid('chitin', rows, { hue: SHELL, tint: 1.5, flip: s > 0, shade: a => lerp(1.3, .6, a / 5) }); const lg = new THREE.Group(); lg.add(l.build(mats)); g.add(lg); lids.push(lg); }
  return { g, ball, lids, mat };
}

// Its own two: old, wet, yellow, too much of it seen. Everything is worked out on the
// ball, in view space, so the shine stays with the light while the eye turns under it.
const eyeMat = seed => new THREE.ShaderMaterial({ uniforms: { pup: { value: .3 }, mad: { value: 0 }, lit: { value: 1 }, lid: { value: .5 }, time: U.time, seed: { value: seed } },
  vertexShader: 'varying vec3 o, N, P, G; void main(){ o = position; N = normalMatrix * normal; G = mat3(modelViewMatrix) * vec3(0., 0., 1.); vec4 q = modelViewMatrix * vec4(position, 1.); P = q.xyz; gl_Position = projectionMatrix * q; }',
  fragmentShader: `varying vec3 o, N, P, G; uniform float pup, mad, lit, lid, time, seed;
    float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1., 1.)), f.x), f.y); }
    float vein(vec2 q, float k, float w){ float e = 0., x = q.x * k + 1.5 * n(q * vec2(3., 4.) + seed) + .8 * n(q * vec2(9., 11.) - seed); e = abs(fract(x) - .5) * 2.; return 1. - smoothstep(w * .35, w, e); }
    void main(){ vec3 p = normalize(o), M = normalize(N), g = normalize(G), V = normalize(-P); float a = acos(clamp(p.z, -1., 1.)), th = atan(p.y, p.x), I = .56; vec2 s = p.xy / (1.2 + p.z);
      vec2 q = vec2(th, a); float b = n(s * 3.5 + seed) * .6 + n(s * 9. + seed) * .4;
      vec3 c = mix(vec3(.86, .76, .47), vec3(.66, .46, .2), b); c = mix(c, vec3(.44, .13, .07), smoothstep(.9, 1.75, a + .3 * b) * .8);
      float v = vein(q, 1.9, .05 + .1 * smoothstep(.7, 1.6, a)) * smoothstep(I + .02, .95, a) + .6 * vein(q + 3.7, 4.3, .1) * smoothstep(I + .2, 1.4, a); c = mix(c, vec3(.42, .03, .02), min(1., v) * .78);
      float f = n(vec2(th * 13., a * 5.)) * .6 + n(vec2(th * 31., a * 9.)) * .4; vec3 ir = mix(vec3(.2, .075, .015), vec3(.86, .45, .07), f * f * 1.5); ir = mix(ir, vec3(.95, .74, .3), .55 * smoothstep(.1, 0., abs(a - pup - .07))); ir *= 1. - .86 * smoothstep(I - .17, I, a);
      c = mix(ir, c, smoothstep(I - .015, I + .05, a)); c = mix(vec3(.004, .003, .002), c, smoothstep(-.02, .025, a - pup * (1. + .05 * sin(th * 5. + seed))));
      vec3 L = normalize(vec3(-.42, .78, .5)); float d = dot(M, L) * .5 + .5; vec3 li = vec3(.98, .82, .53) * d * d + vec3(.27, .21, .1) * (.75 - .25 * M.y); li *= 1. - .62 * smoothstep(.95 - lid, 1.15 - lid * .6, M.y);
      vec3 col = c * li * lit; col = mix(col, vec3(1.9, .62, .1) * (.45 + .55 * d) * (1. - .75 * v) * step(I, a) + c * vec3(2.2, .8, .2) * (1. - step(I, a)), mad * .8);
      float k = smoothstep(I + .14, .1, a); vec3 C = normalize(M + (M - g * dot(M, g)) * k * 1.1 + .02 * vec3(sin(time * 2.1 + p.y * 7.), cos(time * 1.7 + p.x * 6.), 0.));
      float hi = pow(max(0., dot(C, normalize(L + V))), 260.) * 2.8 + pow(max(0., dot(C, normalize(vec3(-.1, .95, .35) + V))), 40.) * .16, lo = pow(max(0., dot(C, normalize(vec3(.35, -.8, .5) + V))), 34.) * .34, rim = pow(1. - max(0., dot(M, V)), 3.);
      gl_FragColor = vec4(col + vec3(1., .96, .84) * hi + vec3(1.1, .78, .2) * lo + vec3(.5, .34, .12) * rim * .5, 1.); }` });
function wetEye(mats, rr, seed) {
  const g = new THREE.Group(), ball = new THREE.Group(), mat = eyeMat(seed), lids = []; ball.add(new THREE.Mesh(new THREE.SphereGeometry(rr, 40, 28), mat)); g.add(ball);
  // Lids like old leather: a fold, a fold, a thick raw edge.
  for (const s of [1, -1]) {
    const l = mesher(3), rows = [], N = 9; for (let i = 0; i <= N; i++) { const t = i / N * PI * .56; rows.push(Array.from({ length: 21 }, (_, k) => { const a = lerp(-.12, 1.12, k / 20) * PI, q = rr * (1.1 + (s > 0 ? .05 : .02) * Math.abs(Math.sin(i * 1.05)) + .015 * Math.sin(k * 1.9 + i * 1.3 + seed)); return [Math.cos(a) * Math.cos(t * .98) * q, s * Math.sin(t) * q, Math.sin(a) * Math.cos(t * .98) * q]; })); }
    l.grid('chitin', rows, { hue: [.95, .55, .5], tint: 1.05, flip: s > 0, shade: a => (a % 3 ? 1 : .55) * lerp(1.15, .6, a / N) });
    const rim = (R, y, w, hue, tint) => l.tube('chitin', Array.from({ length: 17 }, (_, k) => { const a = lerp(-.06, 1.06, k / 16) * PI; return [Math.cos(a) * R, s * y + s * .02 * Math.sin(k * 1.7 + seed), Math.sin(a) * R]; }), w, 7, { hue, tint });
    rim(rr * 1.13, .02, rr * (s > 0 ? .13 : .085), [1, .55, .5], 1.25); rim(rr * 1.05, -.03, rr * .055, [2.4, 1, .75], 1.7);
    const lg = new THREE.Group(); lg.add(l.build(mats)); g.add(lg); lids.push(lg);
  }
  return { g, ball, lids, u: mat.uniforms };
}

// Soft things: a tube of flesh, skinned again every frame.
const FR = 26, FS = 16;
class Flesh {
  constructor(mat) {
    const g = this.geo = new THREE.BufferGeometry(), n = FR * (FS + 1), idx = [], uv = new Float32Array(n * 2), col = new Float32Array(n * 3);
    for (let i = 0; i < FR; i++) for (let j = 0; j <= FS; j++) { const k = i * (FS + 1) + j; uv[k * 2] = j / FS * 1.5; uv[k * 2 + 1] = i / FR * 1.8; const a = j / FS * TAU, sh = .62 + .5 * Math.sin(a); col[k * 3] = FLESH[0] * sh; col[k * 3 + 1] = FLESH[1] * sh; col[k * 3 + 2] = FLESH[2] * sh; if (i < FR - 1 && j < FS) idx.push(k, k + FS + 1, k + 1, k + 1, k + FS + 1, k + FS + 2); }
    this.p = new Float32Array(n * 3); this.n = new Float32Array(n * 3); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
    this.g = new THREE.Mesh(g, mat); this.g.castShadow = true; this.g.receiveShadow = true; this.g.frustumCulled = false; this.c = Array.from({ length: 5 }, V);
  }
  // Through five points, radius by where you are along it.
  set(rad) {
    const { p, n, c } = this; let o = 0;
    for (let i = 0; i < FR; i++) {
      const t = i / (FR - 1) * 3.999, k = Math.floor(t), f = t - k, A = c[Math.max(0, k - 1)], B = c[k], C = c[k + 1], D = c[Math.min(4, k + 2)], f2 = f * f, f3 = f2 * f;
      const w0 = -.5 * f3 + f2 - .5 * f, w1 = 1.5 * f3 - 2.5 * f2 + 1, w2 = -1.5 * f3 + 2 * f2 + .5 * f, w3 = .5 * f3 - .5 * f2, d0 = -1.5 * f2 + 2 * f - .5, d1 = 4.5 * f2 - 5 * f, d2 = -4.5 * f2 + 4 * f + .5, d3 = 1.5 * f2 - f;
      v1.set(A.x * w0 + B.x * w1 + C.x * w2 + D.x * w3, A.y * w0 + B.y * w1 + C.y * w2 + D.y * w3, A.z * w0 + B.z * w1 + C.z * w2 + D.z * w3); v2.set(A.x * d0 + B.x * d1 + C.x * d2 + D.x * d3, A.y * d0 + B.y * d1 + C.y * d2 + D.y * d3, A.z * d0 + B.z * d1 + C.z * d2 + D.z * d3).normalize();
      v3.crossVectors(OUT, v2).normalize(); v4.crossVectors(v2, v3); const r = rad(i / (FR - 1), i);
      for (let j = 0; j <= FS; j++, o += 3) { const a = j / FS * TAU, s = Math.sin(a), q = Math.cos(a), x = v3.x * s + v4.x * q, y = v3.y * s + v4.y * q, z = v3.z * s + v4.z * q; n[o] = x; n[o + 1] = y; n[o + 2] = z; p[o] = v1.x + x * r; p[o + 1] = v1.y + y * r; p[o + 2] = v1.z + z * r; }
    }
    this.geo.attributes.position.needsUpdate = this.geo.attributes.normal.needsUpdate = true;
  }
}

// The light, seen in the haze: a fan of rays from the lamp, each as long as it gets.
const RAYS = 56, HALF = .125;
class Beam {
  constructor() {
    const g = this.geo = new THREE.BufferGeometry(), idx = []; this.p = new Float32Array((RAYS + 1) * 6); this.k = new Float32Array((RAYS + 1) * 6);
    for (let i = 0; i <= RAYS; i++) { this.k[i * 6] = this.k[i * 6 + 3] = i / RAYS * 2 - 1; this.k[i * 6 + 4] = 1; if (i < RAYS) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('k', new THREE.BufferAttribute(this.k, 3)); g.setIndex(idx);
    this.u = { col: { value: new THREE.Color() }, pow: { value: 1 }, time: U.time };
    this.g = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: this.u,
      vertexShader: 'attribute vec3 k; varying vec3 q; varying vec3 w; void main(){ q = k; vec4 a = modelMatrix * vec4(position, 1.); w = a.xyz; gl_Position = projectionMatrix * viewMatrix * a; }',
      fragmentShader: `varying vec3 q, w; uniform vec3 col; uniform float pow, time; float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1., 1.)), f.x), f.y); }
        void main(){ float e = 1. - abs(q.x), a = smoothstep(0., .35, e) * (.55 + .45 * smooth_(e)); float d = q.z; vec2 p = w.xy * .32; float m = n(p + vec2(time * .25, -time * .1)) * .6 + n(p * 2.7 - vec2(time * .3, 0.)) * .4;
          float fall = 1. / (1. + d * .055); a *= fall * (.35 + .9 * m); gl_FragColor = vec4(col * a * pow, 0.); }`.replace('float n(vec2', 'float smooth_(float e){ return e * e; } float n(vec2') }));
    this.g.frustumCulled = false; this.g.renderOrder = 14;
  }
  // cast(angle) says how far the light gets.
  set(x, y, z, a, cast, pow, c) {
    const { p, k } = this; let o = 0; for (let i = 0; i <= RAYS; i++, o += 6) { const q = a + (i / RAYS * 2 - 1) * HALF, d = cast(q), cx = Math.cos(q), sy = Math.sin(q); p[o] = x + cx * 1.1; p[o + 1] = y + sy * 1.1; p[o + 2] = z; p[o + 3] = x + cx * d; p[o + 4] = y + sy * d; p[o + 5] = -.5; k[o + 2] = 0; k[o + 5] = d; }
    this.geo.attributes.position.needsUpdate = this.geo.attributes.k.needsUpdate = true; this.u.pow.value = pow; this.u.col.value.setRGB(c[0], c[1], c[2]);
  }
}
// What lands here lands when it's full.
const markMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { k: { value: 0 }, w: { value: 1 }, time: U.time }, vertexShader: 'varying vec2 v; void main(){ v = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `varying vec2 v; uniform float k, w, time; void main(){ float o, f; vec3 c;
    if (w < 1.5) { float r = length(v), rim = smoothstep(.1, .02, abs(r - .88)), in_ = smoothstep(.13, .02, abs(r - mix(.88, .08, k))); f = smoothstep(.9, .8, r) * (.2 + .55 * k * k); c = vec3(3., .95, .14) * f + vec3(3.2, 1.3, .3) * rim + vec3(3.4, 2.5, 1.4) * in_; o = max(f, max(rim, in_)); }
    else { vec2 q = vec2(v.x * w, v.y); float e = max(smoothstep(w - .25, w - .1, abs(q.x)), smoothstep(.72, .86, abs(v.y))), s = step(.5, fract((abs(q.x) + abs(q.y) * .9) * .42 - time * .9)); f = (.12 + .2 * s) * (1. + 1.6 * k * k) * step(abs(v.x), mix(.0, 1., min(1., k * 1.6 + .25))); c = vec3(3., .95, .14) * f + vec3(3.2, 1.3, .3) * e; o = max(f, e * .9); }
    o *= smoothstep(0., .08, k); if (o < .01) discard; gl_FragColor = vec4(c, o); }` });

// ---- putting it together ---------------------------------------------------------
let KEPT = null;
function build(view) {
  if (KEPT?.mats === view.mats) return KEPT;
  const mats = view.mats, r = new Rng(4711), W = KEPT = { mats, root: new THREE.Group(), feet: [], t: 0 }, root = W.root, put = (g, p = root) => { p.add(g); return g; };
  // Ferry. Windows in four groups, so they come on in turn.
  W.lamps = Array.from({ length: 4 }, lampMat); W.ship = put(new THREE.Group()); W.halves = [-1, 1].map(s => { const ws = W.lamps.map(() => mesher(1)), h = new THREE.Group(), g = ferry(mats, s, r, ws); h.add(g); ws.forEach((m, i) => h.add(lit(m, mats, W.lamps[i]))); if (s < 0) { const n = sign('PATIENCE', 4.9, .92, '#efe6cf', '#1c2a33'); n.position.set(-5.6, 2.3, ZC + beam(-5.6) * .95 + .1); h.add(n); } else { const n = sign('PATIENCE', 4.9, .92, '#efe6cf', '#1c2a33'); n.position.set(5.6, 2.3, ZC + beam(5.6) * .95 + .1); h.add(n); } h.position.y = -HULL.piv; W.ship.add(h); return h; });
  { const m = mesher(1.4), l = mesher(1.4); m.lathe('plate_dark', [[1.75, 0], [1.6, .35], [1.35, .4]], 18, { axis: 'y', tint: 1.7 }); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; m.plate('enamel', [[-.3, 0], [.3, .05], [.12, .55 + .3 * (i % 3)], [-.1, .4]].map(q => [q[0] + Math.cos(a) * 1.45, q[1] + .35]), Math.sin(a) * 1.4 - .05, Math.sin(a) * 1.4 + .05, .02, { hue: CREAM }); } W.sky = m.build(mats); W.sky.position.set(0, HULL.roof - HULL.piv, -2); W.ship.add(W.sky); void l; }
  // Cars: one to wear, two on the tail, two to lie about.
  W.carLamp = lampMat(); const cw = [mesher(1)], cg = car(mats, r, cw, false), cl = lit(cw[0], mats, W.carLamp), ow = [mesher(1)], og = car(mats, r, ow, true); W.dim = lampMat(); W.dim.color.setScalar(.12); const ol = lit(ow[0], mats, W.dim);
  W.cars = [0, 1, 2].map(() => { const g = new THREE.Group(); g.add(cg.clone(), cl.clone()); g.matrixAutoUpdate = false; return put(g); }); W.nose = nose(mats); W.nose.g.matrixAutoUpdate = false; put(W.nose.g);
  W.wrecks = [0, 1, 2].map(() => { const g = new THREE.Group(), a = new THREE.Group(), n = W.nose.g.children[0].clone(); a.add(og.clone(), ol.clone(), n); n.position.x = CAR.len / 2; n.scale.setScalar(.99); g.add(a); g.userData.car = a; return put(g); });
  { const m = mesher(1.2); m.box('enamel', -3.4, 0, -3.2, 3.4, 2.85, -2.2, .06, { hue: CREAM }); for (let i = 0; i < 4; i++) { m.box('plate_dark', -2.9 + i * 1.55, 1.1, -2.25, -1.8 + i * 1.55, 2.2, -2.1, .04, { tint: 1.3 }); m.box('dark', -2.8 + i * 1.55, 1.2, -2.2, -1.9 + i * 1.55, 2.1, -2.06, .02); } for (const s of [-1, 1]) m.box('enamel', s * 3.4 - .12, 0, -2.4, s * 3.4 + .12, 2.85, -.9, .04, { hue: CREAM }); m.box('plate_dark', -3.5, 2.83, -3.4, 3.5, 3.05, .72, .05, { tint: 1.4, top: 'deck_calm' });
    for (let i = 0; i < 4; i++) { const a = -3.5 + i * 1.75, b = a + 1.75; m.poly('trim_long', [[a, 2.8, .73], [b, 2.8, .73], [b, 3.05, .78], [a, 3.05, .78]], { uv: [[a / 12, .9], [b / 12, .9], [b / 12, 1], [a / 12, 1]], tint: 2.2 }); } for (const s of [-1, 1]) m.tube('enamel', [[s * 3.1, 0, .4], [s * 3.1, 2.85, .4]], .07, 6, { hue: CREAM }); m.at(1.2, 0, -1.6); m.box('corroded', -1.2, 0, -.5, 1.1, .75, .3, .08, { hue: MAROON, tint: 1.2 }); m.at(0, 0, 0); W.house = m.build(mats); for (const g of W.wrecks) { const h = W.house.clone(); g.add(h); g.userData.house = h; } }
  // Where a blow went in: the roof's edge in splinters. It won't take another.
  { const m = mesher(1.2), q = new Rng(77); m.plate('dark', [[-1.25, .1], [-.5, -.34], [.1, -.2], [.55, -.42], [1.3, .08], [.6, .2], [-.4, .16]], -.5, .05, .02);
    for (let i = 0; i < 11; i++) { const x = lerp(-1.35, 1.35, i / 10), k = 1 - Math.abs(x) / 1.7, l = q.range(-.3, .3) - x * .35; m.plate(i % 3 ? 'enamel' : 'plate', [[x - .17, -.02], [x + .17, .02], [x + l + .05, .18 + (.3 + q.range(0, .75)) * k], [x + l - .04, .1 + .2 * k]], .02 + .03 * (i % 3), .09 + .03 * (i % 3), .02, i % 3 ? { hue: CREAM, tint: 1.9 } : { tint: 2.4 }); if (i % 2) m.plate('enamel', [[x + .14, 0], [x - .13, -.02], [x - l * .6 + .03, -.25 - (.3 + q.range(0, .8)) * k]], -.04, .04, .02, { hue: CREAM, tint: 1.5 }); }
    for (const s of [-1, 1]) { let x = s * 1.2, y = -.05; for (let i = 0; i < 6; i++) { const x1 = x + s * q.range(.22, .42), y1 = q.range(-.2, .05); const c = [[x, y + .045 - i * .005], [x1, y1 + .035 - i * .005], [x1, y1 - .035 + i * .005], [x, y - .045 + i * .005]]; m.plate('dark', s > 0 ? c.reverse() : c, .05, .075, .005); x = x1; y = y1; } }
    const G = m.build(mats); for (const g of W.wrecks) { const h = G.clone(); g.add(h); g.userData.split = h; } }
  // What joins them: a turntable on the roof and a drum in the bend, grown over. Without it a car would stand on nothing.
  W.knees = [0, 1].map(i => { const m = mesher(2); m.lathe('bronze', [[.2, -1.5], [1.15, -1.45], [1.25, -1.2], [1.25, 1.2], [1.15, 1.45], [.5, 1.5], [.42, 1.7], [0, 1.72]], 22, { tint: 1.5, hue: [1.2, .9, .62] }); for (const z of [-.9, 0, .9]) m.lathe('dark', [[1.24, z - .16], [1.42, z - .1], [1.42, z + .1], [1.24, z + .16]], 22, { tint: 1.6 }); for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; m.at(Math.cos(a) * .86, Math.sin(a) * .86, 1.46); m.lathe('bronze', [[.15, 0], [.12, .1], [0, .11]], 6, { tint: 2 }); m.at(0, 0, 0); } if (!i) { m.lathe('plate_dark', [[1.9, -1.55], [1.9, -1.2], [1.5, -1.05], [1.3, -.6]], 20, { axis: 'y', tint: 1.7 }); m.box('plate_dark', -1.1, -1.4, -1.15, 1.1, -.2, 1.15, .12, { tint: 1.5 }); } return put(m.build(mats)); });
  // Lighthouse.
  W.twLamp = lampMat(); { const w = [mesher(1), mesher(1)]; W.tower = put(new THREE.Group()); W.tower.add(tower(mats, r, w), lit(w[1], mats, W.twLamp)); W.lamp = eye(mats, 1.28, [1.3, 1.16, .72], { iris: [2.6, .9, .5] }); W.lamp.g.position.set(0, TOWER.tall, 0); W.lamp.lids.forEach(l => { l.visible = false; }); W.tower.add(W.lamp.g); W.beams = [new Beam(), new Beam()]; for (const q of W.beams) put(q.g); }
  // Two folds of the gut, out of sight until it clenches.
  W.folds = [-1, 1].map(s => { const m = mesher(.8), k = mats.m.stomach ? 'stomach' : 'membrane', rope = (a, y) => Math.abs(Math.sin(a * 4.5 + .8 * Math.sin(y * .16 + s) + y * .05)) ** .65, H9 = 84;   // ropes of muscle, thickest where they shut round it, open above
    m.grid(k, Array.from({ length: H9 + 1 }, (_, j) => Array.from({ length: 41 }, (_, i) => { const y = lerp(-22, 40, j / H9), a = (i / 40 - .5) * PI * 1.24, w = (6.2 + 5.6 * Math.exp(-(((y - 1.5) / 7) ** 2)) + 2.4 * Math.exp(-(((y - 21) / 6) ** 2)) + .7 * Math.sin(y * .7 + s)) * (.86 + .2 * rope(a, y)); return [Math.sin(a) * w * .84, y, Math.cos(a) * w * .56]; })), { hue: mats.m.stomach ? [1.75, .92, .66] : [1.4, .7, .5], tint: 1.6, shade: (j, i) => (.32 + 1.1 * rope((i / 40 - .5) * PI * 1.24, lerp(-22, 40, j / H9))) * (.4 + .7 * Math.sin(i / 40 * PI)) * (1 + .7 * Math.exp(-(((lerp(-22, 40, j / H9) - 1.5) / 6) ** 2))), uv: (j, i, f) => [i / 40 * 2.4, f[1] / 11] }); const g = m.build(mats, { cast: false }); return put(g); });
  { const m = mesher(1.4); for (let i = 0; i < 6; i++) m.box('deck', -1.75 + i * .6, -.12, -1.9 + (i % 2) * .08, -1.2 + i * .6, 0, .72 - (i % 3) * .06, .03, { tint: 1.05 }); m.poly('trim_long', [[-1.75, -.1, .74], [1.85, -.1, .74], [1.85, .01, .7], [-1.75, .01, .7]], { uv: [[0, .93], [.3, .93], [.3, 1], [0, 1]], tint: 2.2 }); for (const z of [-1.5, .4]) m.box('plate_dark', -1.7, -.3, z - .08, 1.8, -.12, z + .08, .03, { tint: 1.4 }); W.plank = put(m.build(mats)); }
  // Bell.
  { const m = mesher(1.5); m.lathe('bronze', [[1.78, 0], [1.84, .12], [1.6, .35], [1.24, .95], [1.06, 1.7], [.98, 2.1], [.7, 2.45], [.22, 2.58], [0, 2.6]], 26, { axis: 'y', tint: 1.9, hue: [1.5, 1.25, .66] }); for (const y of [.42, 1.75]) m.lathe('bronze', [[1.6 - y * .28 + .02, y], [1.64 - y * .28, y + .05], [1.6 - y * .28 + .02, y + .1]], 26, { axis: 'y', tint: 2.2 }); m.lathe('dark', [[1.72, .02], [1.1, .9], [0, 1.4]], 20, { axis: 'y', tint: .5, flip: true }); m.tube('bronze', Array.from({ length: 9 }, (_, i) => [Math.cos(i / 8 * PI) * .36, 2.5 + Math.sin(i / 8 * PI) * .5, 0]), .1, 7, { tint: 1.6 }); W.bell = put(new THREE.Group()); W.bell.add(m.build(mats)); }

  // The crab itself. x forward, y up.
  W.body = put(new THREE.Group()); W.body.rotation.order = 'YXZ'; {
    const m = mesher(2.2), o = { hue: SHELL, tint: 1.25, around: 18, lo: .4 };
    loft(m, 'chitin', [[-1.75, .1, .62, .85], [-1.3, .22, 1, 1.32, 2.3], [-.55, .34, 1.2, 1.6, 2.5], [-.42, .33, 1.12, 1.52, 2.5], [.5, .32, 1.2, 1.62, 2.6], [1.3, .18, 1, 1.42, 2.6], [1.42, .16, .92, 1.32, 2.6], [1.95, 0, .72, 1.02, 2.4], [2.3, -.1, .42, .7], [2.42, -.12, .08, .2]], o);
    // Plates down its back, a brow over each eye, and years of lime.
    for (let i = 0; i < 5; i++) { m.at(-1.2 + i * .62, 1.28 + .16 * Math.sin((i + .6) * .75), 0, .1 - i * .06); m.box('chitin', -.34, 0, -.5 + i * .02, .3, .2, .5 - i * .02, .09, { hue: SHELL, tint: 1.7 }); }
    for (const s of [-1, 1]) { m.at(1.62, .74, s * .72, -.35, 1, s * .3); m.box('chitin', -.42, -.1, -.36, .5, .26, .36, .12, { hue: SHELL, tint: 1.8 }); }
    m.at(0, 0, 0); for (let i = 0; i < 34; i++) { const a = r.range(.25, PI - .25), x = r.range(-1.4, 1.5), k = r.range(.07, .24), h = 1.18 * Math.sqrt(1 - (x / 2.6) ** 2), y = .3 + Math.sin(a) * h, z = Math.cos(a) * h * 1.32; m.at(x, y, z, 0, 1, Math.atan2(Math.cos(a), .001) * .8, -a + PI / 2 - .0); m.lathe('bone_plain', [[k, 0], [k * .85, k * .8], [k * .45, k * 1.25], [k * .3, k * .7]], 7, { axis: 'y', hue: PALE, tint: r.range(.6, 1.1) }); }
    m.at(0, 0, 0); for (const s of [-1, 1]) loft(m, 'chitin', [[1.6, -.55, .3, .2], [2.2, -.7, .3, .26], [2.65, -.85, .18, .16], [2.75, -.95, .05, .05]].map(q => [q[0], q[1], q[2], q[3]]), { ...o, tint: 1.6 });
    W.body.add(m.build(mats)); const jaw = mesher(3); loft(jaw, 'chitin', [[0, 0, .16, .13], [.5, -.1, .17, .14], [.95, -.4, .1, .09], [1.1, -.65, .03, .03]], { hue: [1.5, .8, .7], tint: 1.5 }); W.jaws = [-1, 1].map(s => { const g = new THREE.Group(); g.add(jaw.build(mats)); g.position.set(2.05, -.42, s * .3); W.body.add(g); return g; }); }
  W.eyes = [-1, 1].map(s => { const q = wetEye(mats, .6, s * 2.3 + 5); put(q.g); return { ...q, s, p: V(), at: V(), rx: 0, ry: 0, jx: 0, jy: 0, jt: 0 }; });
  const bit = (k, L, a, b, o = {}) => { const m = mesher(2.4), n = 5, rings = Array.from({ length: n + 1 }, (_, i) => { const u = i / n, w = lerp(a, b, u) * (1 + .16 * Math.sin(u * PI)); return [u * L, (o.arch || 0) * Math.sin(u * PI), w, w * .86, 2.5]; }); loft(m, k, rings, { hue: o.hue || SHELL, tint: o.tint || 1.35, around: 10, lo: .38 }); if (o.spikes) for (let i = 0; i < o.spikes; i++) { const u = (i + .7) / (o.spikes + .4), w = lerp(a, b, u); m.at(u * L, w * .95 + (o.arch || 0) * Math.sin(u * PI), 0, -.35); m.lathe('bone_plain', [[w * .26, 0], [w * .12, w * .5], [0, w * .8]], 6, { axis: 'y', hue: PALE }); } m.at(0, 0, 0); if (o.ball) m.lathe('chitin', [[a * 1.25, -a], [a * 1.4, -a * .3], [a * 1.4, a * .3], [a * 1.25, a]], 12, { hue: SHELL, tint: 1.7 }); return m; };
  W.thigh = many(mats, 12, bit('chitin', 3, .4, .3, { spikes: 4, ball: true, arch: .1 })); W.shin = many(mats, 12, bit('chitin', 3.6, .3, .05, { spikes: 3, ball: true, arch: .12, tint: 1.5 })); W.arm = many(mats, 4, bit('chitin', 3, .42, .5, { spikes: 3, ball: true, arch: .08 })); W.stalk = many(mats, 24, (() => { const m = mesher(4); m.lathe('chitin', [[.16, -.12], [.23, 0], [.16, .12]], 10, { axis: 'x', hue: SHELL, tint: 1.7 }); return m; })()); for (const q of [W.thigh, W.shin, W.arm, W.stalk]) put(q.g);
  W.claws = [1.05, 1.4].map((k, i) => { // palm, a fixed finger, and one that isn't
    const a = mesher(2.2), f = mesher(2.2), o = { hue: SHELL, around: 14, lo: .42 }; loft(a, 'chitin', [[-.1, 0, .32, .28], [.25, .02, .55, .42, 2.4], [.9, .02, .72, .5, 2.4], [1.35, -.14, .5, .42, 2.3], [1.9, -.3, .3, .27], [2.35, -.22, .14, .13], [2.6, -.06, .03, .03]], { ...o, tint: 1.4 }); loft(f, 'chitin', [[0, 0, .3, .3], [.4, .12, .28, .26], [.95, .08, .2, .2], [1.4, -.12, .1, .1], [1.62, -.28, .02, .02]], { ...o, tint: 1.75 });
    for (let j = 0; j < 4; j++) { a.at(1.42 + j * .27, -.02 - j * .02, 0); a.lathe('bone_plain', [[.1, 0], [.07, .14], [0, .2]], 6, { axis: 'y', hue: PALE }); f.at(.35 + j * .28, -.12 - j * .035, 0, PI); f.lathe('bone_plain', [[.09, 0], [.06, .12], [0, .18]], 6, { axis: 'y', hue: PALE }); } a.at(0, 0, 0); for (let j = 0; j < 9; j++) { const q = r.range(-1, 1), w = r.range(.07, .15); a.at(r.range(.2, 1.1), .1 + q * .4, .44 - Math.abs(q) * .12); a.lathe('bone_plain', [[w, 0], [w * .8, w * .8], [w * .4, w * 1.2], [w * .3, w * .7]], 7, { hue: PALE, tint: .9 }); } a.at(0, 0, 0);
    const g = new THREE.Group(), fg = new THREE.Group(); fg.position.set(1.1, .3, 0); fg.add(f.build(mats)); g.add(a.build(mats), fg); g.matrixAutoUpdate = false; put(g); void i; return { g, f: fg, k }; });
  W.fleshMat = mats.m.softflesh ? mats.get('softflesh') : (() => { const o = mats.get('bone_plain'), m = o.clone(); m.onBeforeCompile = o.onBeforeCompile; m.customProgramCacheKey = o.customProgramCacheKey; m.emissive = new THREE.Color(.5, .2, .15); m.emissiveMap = m.map; return m; })();
  W.rump = new Flesh(W.fleshMat); put(W.rump.g); W.lump = new Flesh(W.fleshMat); put(W.lump.g);
  // Feelers.
  W.feel = many(mats, 40, (() => { const m = mesher(5); m.lathe('bone_plain', [[.045, 0], [.04, 1]], 6, { axis: 'x', hue: [1.5, .8, .6] }); return m; })(), { cast: false }); put(W.feel.g);
  W.marks = Array.from({ length: 4 }, () => { const s = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), markMat()); s.rotation.x = -PI / 2; s.renderOrder = 4; s.visible = false; return put(s); });
  for (let i = 0; i < 6; i++) W.feet.push({ i, side: i < 3 ? -1 : 1, n: i % 3, p: V(), from: V(), to: V(), t: 1, hip: V(), set: false });
  W.kneeV = V(); W.hold = { key: 0, hemi: 0 }; return W;
}
// Stand the whole set where the arena is.
function stage(W, view, run, m) { run.path.at(m.x0, m.y, 0, W.root.position); W.root.rotation.y = run.path.heading(m.x0 + m.w / 2); if (W.root.parent !== view.scene) view.scene.add(W.root); W.m = m; W.view = view; }

// Before it wakes: a dead ship at the bank, a dark lighthouse far back, the end of a
// streetcar out of the acid, a bell. This is all anybody knows.
PROPS.tenant = (H, _, q) => {
  const W = build(H.view), rest = { x: q.map.x0 + 20, Y: q.map.y, m: q.map, asleep: true };
  H.tenant = W; stage(W, H.view, H.run, q.map);
  H.live.push((run, t) => { if (run.boss?.k === 'tenant') return; stage(W, H.view, run, q.map); asleep(W, run, rest, t); });
};
function asleep(W, run, b, t) {
  const gone = run.flags.tenant === 'dead'; for (const o of W.root.children) o.visible = false; if (gone) return;
  W.ship.visible = true; for (const h of W.halves) { h.position.set(0, -HULL.piv, 0); h.rotation.set(0, 0, 0); h.visible = true; } W.ship.position.set(20, -HULL.deck + HULL.piv, 0); W.ship.rotation.z = 0; for (const l of W.lamps) l.color.setScalar(.02); W.sky.visible = true;
  W.plank.visible = true; W.plank.position.set(7.9, 0, 0); W.plank.rotation.z = 0; back(W, t); far(W, t, run.p.x < b.m.x0 ? 0 : 1, -.16); W.bell.visible = true; W.bell.position.set(47.5, 0, -2.4); W.bell.rotation.set(0, .4, -.22); W.bell.scale.setScalar(1);
}
const back = (W, t) => { W.last = 2; const g = W.cars[2]; g.visible = W.nose.g.visible = true; v1.set(20.6, -4.9 + .12 * Math.sin(t * .9), -13.4); v2.set(24.4, 2.9 + .16 * Math.sin(t * .9), -12.8); setCar(W, 2, v1.x, v1.y, v1.z, v2.x, v2.y, v2.z, -1); W.nose.mat.color.setScalar(.04); W.carLamp.color.setScalar(.03); };
const far = (W, t, k, lean) => { if (k < 1) { W.tower.visible = false; return; } W.tower.visible = true; W.tower.position.set(30, -2.2, -14.5); W.tower.rotation.set(0, 0, lean + .012 * Math.sin(t * .6)); W.twLamp.color.setScalar(.02); W.lamp.g.visible = true; W.lamp.mat.color.setScalar(.05); };
// A car from a to b, roof toward side s of the line (seen from the front).
function setCar(W, i, ax, ay, az, bx, by, bz, s) {
  const x = bx - ax, y = by - ay, l = Math.hypot(x, y) || 1, nx = -y / l * s, ny = x / l * s, g = W.cars[i]; v1.set(ny, -nx, 0); v2.set(nx, ny, 0); g.matrix.makeBasis(v1, v2, OUT).setPosition((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2); g.matrixWorldNeedsUpdate = true;
  if (i === (W.last ?? 2)) { v1.set(x / l, y / l, 0); v2.set(nx, ny, 0); v3.crossVectors(v1, v2); W.nose.g.matrix.makeBasis(v1, v2, v3).setPosition((ax + bx) / 2 + x / l * CAR.len / 2, (ay + by) / 2 + y / l * CAR.len / 2, (az + bz) / 2); W.nose.g.matrixWorldNeedsUpdate = true; }
}

BOSS_VIEWS.tenant = {
  make(view, run, b) {
    const W = build(view), sky = view.sky; stage(W, view, run, b.m); Object.assign(W, { t: 0, yaw: -PI / 2, last: 2, warm: false, dark: 0, blink: 2, blinkT: 0, junk: 0, was: null, hemi: sky.hemi.intensity, fill: sky.fill.intensity }); for (const f of W.feet) { f.set = false; f.t = 1; } view.tenant = W;
    return { W, front: 15, update: (run, b, dt) => update(W, run, b, dt), dispose() { sky.hemi.intensity = W.hemi; sky.fill.intensity = W.fill; view.tenant = null; view.gloom = 0; view.scene.remove(W.root); } };
  },
};

function update(W, run, b, dt) {
  const view = W.view, D = view.draw, fx = view.fx, X0 = b.m.x0, Y = b.Y, t = W.t += dt, q = b.body, p = run.p, s = b.shell, lx = x => x - X0, ly = y => y - Y;
  // The room goes dark when it wants to be alone.
  W.dark = damp(W.dark, b.dark, 6, dt); view.gloom = W.dark * (1.05 + .08 * (1 - Math.min(1, b.lamp))); view.sky.key.intensity *= 1 - .86 * W.dark; view.sky.hemi.intensity = W.hemi * (1 - .74 * W.dark); view.sky.fill.intensity = W.fill * (1 - .7 * W.dark);
  for (const o of W.root.children) o.visible = true; for (const o of W.wrecks) o.visible = false; for (const o of W.marks) o.visible = false;

  // --- the ferry, whole or in halves
  const B = b.broke, sinking = B?.shell === 'ferry' && B.t < 2.4 && !['tram', 'light', 'dark'].includes(b.phase); W.ship.visible = s === 'ferry' || sinking; W.sky.visible = s === 'ferry';
  if (s === 'ferry') { W.ship.position.set(lx(b.x) + Math.sin(t * 57) * .04 * b.shiver, b.rim + HULL.piv, 0); W.ship.rotation.z = b.tilt; for (const h of W.halves) { h.position.set(0, -HULL.piv, 0); h.rotation.set(0, 0, 0); } }
  else if (sinking) { const u = B.t; W.ship.position.set(lx(B.x), B.rim + HULL.piv, 0); W.ship.rotation.z = B.tilt; W.halves.forEach((h, i) => { const k = i ? 1 : -1; h.position.set(k * (.6 * smooth(0, .3, u) + 3.6 * u * u), -HULL.piv + 2 * u - 7.5 * u * u, -7 * smooth(0, 1.1, u)); h.rotation.set(-.25 * u, 0, -k * (.12 + .75 * u * u) * smooth(0, .4, u) * 1.4); }); }
  { const u = b.rim + HULL.deck; W.plank.visible = b.phase === 'wake' && u < 7; W.plank.position.set(7.9 + .1 * u, -.9 * u * u, 0); W.plank.rotation.z = -.5 * Math.min(2, u); }
  const glare = b.glare ? 1 : 0; W.lamps.forEach((l, i) => { const on = b.phase === 'wake' ? smooth(i * .2, i * .2 + .12, b.lit) * (b.lit < 1 && Math.random() < .12 ? .2 : 1) : s === 'ferry' ? 1 : Math.random() < .5 ? .3 : .02, k = b.crisis ? .3 : 1; glare ? l.color.setRGB(1.1 * on, .5 * on, .16 * on) : l.color.setRGB(.62 * on * k, .56 * on * k, .46 * on * k); });

  // --- streetcars
  const J = b.tail.J, tr = s === 'tram', cy = ly(b.carY || Y); W.last = b.tail.n > 1 ? 2 : 1; for (const c of W.cars) c.visible = false; for (const g of W.knees) g.visible = false; W.nose.g.visible = false;
  // Over a wreck it stands further back, so there's room to see yourself in there.
  W.deep = damp(W.deep || 0, tr && b.covers.some(c => c.live && b.x > c.x0 - 5 && b.x < c.x1 + 5) ? 2.3 : 0, 5, dt); const zd = -1.9 - W.deep;
  if (tr) {
    W.cars[0].visible = true; const tilt = .03 * Math.sin(t * 2.3) + (b.shiver ? .03 * Math.sin(t * 50) * b.shiver : 0); setCar(W, 0, lx(b.x) - 4.3, cy + 1.5 - tilt * 4, zd, lx(b.x) + 4.3, cy + 1.5 + tilt * 4, zd, 1);
    const mx = (J[0][0] + J[2][0]) / 2, my = (J[0][1] + J[2][1]) / 2;
    for (let i = 0; i < b.tail.n; i++) { const P = J[i], Q = J[i + 1], ex = Q[0] - P[0], ey = Q[1] - P[1], sd = b.tail.n > 1 ? Math.sign(-ey * (J[1][0] - mx) + ex * (J[1][1] - my)) || 1 : -b.tail.turn >= 0 ? 1 : ex > 0 ? 1 : -1; W.cars[i + 1].visible = true; const sgn = b.tail.n > 1 ? sd : (W.side1 = Math.abs(ex) > .8 ? Math.sign(ex) : W.side1 || 1); setCar(W, i + 1, lx(P[0]), ly(P[1]), zd, lx(Q[0]), ly(Q[1]), (i + 1 === W.last ? -1.3 : -1.7) - W.deep * .7, sgn); }
    W.knees.forEach((g, i) => { if (!(g.visible = i < b.tail.n)) return; g.position.set(lx(J[i][0]), ly(J[i][1]), zd + (i ? .1 : 0)); g.rotation.z = i ? Math.atan2(J[2][1] - J[0][1], J[2][0] - J[0][0]) : 0; });
    W.nose.g.visible = true; const a = b.tail.aim, lock = b.tail.lock, tm = b.tail.mode, k = tm === 'aim' ? 1 : tm === 'slam' ? 2 : .25; lock || tm === 'slam' ? W.nose.mat.color.setRGB(3.2, 1.2, .25) : W.nose.mat.color.setRGB(1.6 * k, 1.5 * k, 1.1 * k); { const u = tm === 'aim' || tm === 'slam' ? .62 : .4; W.carLamp.color.setRGB(u, u * .86, u * .62); }
    if (a && tm === 'aim') { const n = J[b.tail.n], c = lock ? HOT : SUN; for (const [w, o] of [[1.5, .05], [.8, .1], [.3, .16]]) D.streak(a[0], a[1] + .1, n[0], n[1], w * 1.3, w * .25, c, o * (lock ? 2.4 : 1), -.4, 1); D.sprite(STAR, n[0], n[1], lock ? 2.6 : 1.7, c, .8, .3, t); }
  } else if (['wake', 'ferry', 'bare'].includes(b.phase) && b.tail.n === 0 && !(b.phase === 'bare' && q.gone)) back(W, t);

  // --- what's left lying about
  b.covers.forEach((c, i) => {
    const g = W.wrecks[i]; if (!g) return; g.visible = c.off > -12; const cr = c.look === 'car', a = g.userData.car, h = g.userData.house; a.visible = cr; h.visible = !cr; const u = smooth(0, 1, c.t / .9), f = c.from, x = lx(c.c), y = c.off;
    if (f && u < 1) { g.position.set(lerp(lx(f[0]), x, u), lerp(ly(f[1]), y + 1.55, u) + Math.sin(u * PI) * 1.6, lerp(-1.6, -.9, u)); let r = f[2]; r = Math.atan2(Math.sin(r), Math.cos(r)); if (r > PI / 2) r -= PI; if (r < -PI / 2) r += PI; g.rotation.z = r * (1 - u); } else { g.position.set(x, y + 1.55 - .25 * c.dent, -.9); g.rotation.z = .02 * Math.sin(t * 1.3 + c.i * 2) + .04 * c.dent * Math.sin(t * 40); }
    // Taken by one end and shaken: next thing, you're off it.
    if (c.shrug) { const q = c.shrug, s = Math.sign((c.edge ?? b.x) - c.c) || 1; g.position.y += .32 * q; g.position.x += .07 * q * Math.sin(t * 51); g.rotation.z += s * .1 * q * q + .035 * q * Math.sin(t * 44); if (Math.random() < dt * 34 * q) { fx.smoke(R(c.x0, c.x1), Y + .4, 1, DUST, 2.4, { w: .6, op: .5 }); fx.chunks(R(c.x0, c.x1), Y + 2.8, 1, 5, .2); } }
    h.position.y = -1.55; const sp = g.userData.split; sp.visible = c.hits > 0 || c.sink > 0;
    if (sp.visible) { const at = clamp((c.at ?? c.c) - c.c, -2.4, 2.4); sp.position.set(at, cr ? 1.43 : 1.42, cr ? 1.4 : .82); sp.scale.set(1.5, 1.45, 1); g.rotation.z -= .035 * Math.sign(at || 1); if (!(c.sink > 0)) { g.rotation.z += .006 * Math.sin(t * 47); if (Math.random() < dt * 9) fx.smoke(c.c + at + R(-1, 1), Y + 2.9 + c.off, 1, DUST, 1, { vy: -3, w: .35, op: .45 }); if (Math.random() < dt * 5) fx.chunks(c.c + at + R(-1.2, 1.2), Y + 2.7 + c.off, 1, 1.5, .16); } }
    if (c.t > .85 && c.t - dt <= .85) { fx.smoke(c.c, Y + .3, 14, DUST, 5, { w: 1, op: .55, r: 3 }); fx.chunks(c.c, Y + 1, 10, 9, .35); view.cam.shake(.4); }
  });

  // --- the lighthouse
  const lh = s === 'light', fell = B?.shell === 'light' && b.phase === 'die'; W.tower.visible = !fell || B.t < 2.2; const LX = lx(b.lampX), LY = ly(b.lampY);
  if (lh) { const z = lerp(-4.7, -14.5, b.back0 || 0), c = Math.cos(b.lean), sn = Math.sin(b.lean); const fwd = .27 * smooth(.45, 1.1, Math.abs(b.lean)); W.tower.position.set(LX - sn * TOWER.tall, LY - c * TOWER.tall, z); v1.set(sn, c, fwd).normalize(); W.tower.quaternion.setFromUnitVectors(UP, v1); W.tz = z + v1.z * TOWER.tall; W.lean3 = fwd; }   // bowing, it comes out in front of its own arm
  else if (fell) { const u = B.t; W.tower.rotation.z = -B.lean - B.side * .9 * u * u * .5; W.tower.position.y -= dt * (2 + 7 * u); W.tower.position.z -= dt * 5; }
  else far(W, t, 1, -.16);
  const L = b.lamp; W.twLamp.color.setScalar(lh ? 1 : .02); W.lamp.g.visible = L > .02 || !fell; const lock = b.beams.reduce((a, c) => Math.max(a, c.lock), 0); const jolt = b.soft.kind === 'lamp' ? b.soft.jolt : 0;
  lock > 0 ? W.lamp.mat.color.setRGB(1.7 * L, .74 * L, .24 * L) : W.lamp.mat.color.setRGB((.86 + jolt) * L + .02, (.8 + jolt * .5) * L + .02, (.68 + jolt * .3) * L + .02);
  if (b.beams[0]) { const a = b.beams[0].a; W.lamp.ball.rotation.set(clamp(-Math.sin(a) * 1.1, -1.2, 1.2), clamp(Math.cos(a) * 1.3, -1.2, 1.2), 0); W.lamp.g.rotation.z = b.lean; W.lamp.ball.scale.setScalar(1 + .12 * jolt); }
  W.beams.forEach((q, i) => {
    const c = b.beams[i]; q.g.visible = !!c && c.on && L > .05 && (lh || b.phase === 'dark'); if (!q.g.visible) return;
    const ox = LX, oy = LY, floor = a => { const sy = Math.sin(a), cx = Math.cos(a); if (sy > -.02) return 60; let d = (oy + 2.2) / -sy; const road = oy / -sy, rx = ox + cx * road; const sl = slabAt(b, X0 + rx); if (rx < 7 || rx > 53 || sl && sl.f.live) d = road; for (const w of b.covers) if (w.live) { const h = (oy - ly(w.y)) / -sy; if (h > 0 && h < d) { const hx = ox + cx * h; if (hx > lx(w.x0) - .1 && hx < lx(w.x1) + .1) d = h; } } return Math.min(60, d); };
    const lk = c.lock, off = b.daze ? .3 + .25 * Math.sin(t * 31) * Math.sin(t * 7) : 1, col = lk > 0 ? [3 * (1 + .3 * Math.sin(t * 30)), 1.05, .2] : [1.9, 1.62, .95]; q.set(ox, oy, (W.tz ?? -4.7) + 2.3, c.a, floor, (lk > 0 ? 1 : .7) * L * off * (.55 + .45 * W.dark), col);
    const d = floor(c.a), gx = b.lampX + Math.cos(c.a) * d, gy = b.lampY + Math.sin(c.a) * d; D.glow(gx, gy + .1, lk > 0 ? 3.4 : 3, lk > 0 ? HOT : SUN, .28 * off, .2); if (t - (c.lt || 0) > .07) { c.lt = t; fx.light(fx.at(gx, gy + 2.2, 1.6), lk > 0 ? HOT : SUN, 46 * off, 11, .16); }
    if (Math.random() < .3) { const e = R(2, d), a = c.a + R(-HALF, HALF) * .8; fx.ember(fx.at(b.lampX + Math.cos(a) * e, b.lampY + Math.sin(a) * e, R(-1, .5)), fx.dir(gx, R(-.5, .5), R(-.2, .6)), lk > 0 ? HOT : [1.4, 1.2, .7], 1.4, .035); }
  });
  if (lh && L > .1) { D.glow(b.lampX, b.lampY, 5, lock > 0 ? HOT : SUN, .16 * L, W.tz - 1.6); D.sprite(STAR, b.lampX, b.lampY, 6 + Math.sin(t * 9) * .3, lock > 0 ? HOT : SUN, .3 * L, W.tz - 1.6, .2); if (b.crack) for (let i = 0; i < 3; i++) { const a = i * 2.1 + .6; D.streak(b.lampX, b.lampY, b.lampX + Math.cos(a) * 1.3, b.lampY + Math.sin(a) * 1.3, .05, .02, [3, 2.6, 2], .9, W.tz + 1.5); } }

  crab(W, run, b, dt, t);

  // --- its bell
  const C = b.bell; W.bell.visible = b.phase !== 'wake' || true; if (C.on) { W.bell.position.set(lx(C.x), ly(C.y), 0); } else W.bell.position.set(lx(C.x), ly(C.y) + (C.lift = damp(C.lift || 0, 0, 5, dt)), W.bz = damp(W.bz ?? -2.2, b.phase === 'die' ? -.4 : -2.2, 4, dt));
  if (C.v) { C.lift = Math.max(0, (C.lift || 0) + C.v * dt); C.v = 0; } if (C.ring > 0) C.ring = Math.max(0, C.ring - dt * 2.5); const rg = C.ring > 0 ? Math.sin(t * 60) * .05 * C.ring : 0; W.bell.rotation.set(0, .4, -.0 + (C.on || b.phase === 'die' || C.rolled !== undefined ? C.rot : -.22) + rg); if (b.phase === 'bare' && C.on) { const d = q.dir, k = q.bell || 0; W.bell.position.set(lx(q.x) + d * 1.25 * k + (1 - k) * (lx(C.x) - lx(q.x)), lerp(ly(C.y), q.hop + 2, k), lerp(-2.2, .1, k)); W.bell.rotation.set(0, 0, -d * 1.72 * k + rg); } W.bell.scale.setScalar(b.phase === 'die' && q.under ? lerp(1, 1.16, q.under) : 1); W.bell.visible = !(b.phase === 'die' && ly(C.y) < -9);

  if (b.phase === 'die' && !q.gone && t - (W.dl || 0) > .12) { W.dl = t; fx.light(fx.at(q.x + 1, Y - (q.sunk || 0) + 4.4, 3.4), SUN, 34, 13, .3); }   // one last light on it

  // --- the gut
  W.folds.forEach((g, i) => { const k = b.clench, d = i ? 1 : -1; g.visible = k > .01 || !W.warm; g.position.set(lx(C.x) + d * lerp(34, 9.5, k) + Math.sin(t * 23 + i) * .12 * k, 0, -8.5); g.scale.setScalar(1 + .05 * Math.sin(t * 9 + i) * k); });

  // --- where the road is gone: it steams up through the hole, in front of whoever stands there, and the torn ends glow
  if (b.phase !== 'die') for (const o of b.slabs) if (o.gone) { const k = .6 + .4 * Math.sin(t * 5 + o.i), c = (o.f.x0 + o.f.x1) / 2; for (const [x, d] of [[o.f.x0, 1], [o.f.x1, -1]]) { D.glow(x, Y - .25, 1.1, HOT, .5 * k, 1.7); D.streak(x + d * .06, Y - .9, x + d * .06, Y + .06, .09, .13, HOT, .7 * k, 1.6, 1); } D.glow(c, Y - 1.7, 2.6, SULPHUR, .34 * k, 1.5); if (Math.random() < dt * 9) fx.smoke(R(o.f.x0 + .5, o.f.x1 - .5), Y - 1.6, 1, [.85, .50, .15], .7, { vy: R(2.4, 4), w: .4, op: .42, life: 1.1, d: R(1.5, 2.2) }); if (Math.random() < dt * 12) fx.spark(fx.at(R(o.f.x0 + .4, o.f.x1 - .4), Y - 1.7, 1.7), fx.dir(c, R(-1, 1), R(5, 9), 0), SULPHUR, .5, .05, 26); }
  // --- it isn't the crab that jumps: the stomach heaves under it. You see it come, and it comes from below.
  if (b.hicK > 0 && b.shell) { const k = b.hicK, w = s === 'light' ? 3.4 : s === 'tram' ? 5 : 10; for (let i = -2; i <= 2; i++) D.glow(b.x + i * w * .42, Y - .7, 1.8 + 2.2 * k, SULPHUR, .5 * k * (.7 + .3 * Math.sin(t * 17 + i * 2)), 1.5); if (Math.random() < dt * (20 + 70 * k)) { const x = b.x + R(-w, w); fx.spark(fx.at(x, Y - 1.4, R(-1.6, 1.7)), fx.dir(x, R(-1.5, 1.5), R(5, 9 + 9 * k), R(-.5, 1)), SULPHUR, R(.4, .8), .07, 34); fx.smoke(x, Y - .4, 1, [.90, .52, .15], 1.4, { vy: 3 + 5 * k, w: .5, op: .45, life: .7, d: R(-1, 1.6) }); } }
  // --- marks on the road
  let n = 0; for (const m of b.marks) {
    if (m.kind === 'spot' || m.kind === 'drop' || m.kind === 'burst') { const g = W.marks[n++]; if (!g) break; g.visible = true; const w = m.kind === 'drop' ? m.x1 - m.x0 : m.r * 2.3, x = m.kind === 'drop' ? (m.x0 + m.x1) / 2 : m.x; g.position.set(lx(x), ly(m.kind === 'drop' ? Y : m.y) + .07, -.7); g.scale.set(w, m.kind === 'drop' ? 3.4 : m.r * 1.9, 1); g.material.uniforms.k.value = m.k; g.material.uniforms.w.value = m.kind === 'drop' ? 7 : 1; for (let i = -2; i <= 2; i++) D.glow(x + i * w * .22, (m.kind === 'drop' ? Y : m.y) - .3, .5, HOT, m.k * (.45 + .35 * Math.sin(t * 14 + i)), 1.4); }
    else { const x1 = m.kind === 'drag' ? m.x1 : m.x + m.dir * m.len, c = Math.ceil(Math.abs(x1 - m.x) / 1.5); for (let i = 0; i <= c; i++) { const x = lerp(m.x, x1, i / c), w = Math.max(0, Math.sin(t * 13 - i * .8)); D.glow(x, Y - .3, .5 + .35 * w * m.k, HOT, m.k * (.45 + .6 * w), 1.5); if (w > .75) D.glow(x, Y + .1, 1.5, HOT, .15 * m.k, .8); } }
  }
  if (b.waves.length) for (const w of b.waves) if (w.wait <= 0) { const x = w.x; for (let i = 0; i < 3; i++) fx.spark(fx.at(x + R(-.4, .4), Y + .1, R(-1.5, .8)), fx.dir(x, w.dir * R(0, 5), R(6, 15), R(-1, 2)), HOT, .42, .075, 40); fx.smoke(x - w.dir * .8, Y + .3, 1, ACID, 1.4, { vy: 3, w: .5, op: .3, life: .45 }); D.glow(x, Y + .6, 2.1, HOT, .75, .3); D.streak(x, Y - .1, x + w.dir * .5, Y + 1.9, .95, .14, HOT, .95, .2, 1); D.streak(x - w.dir * 2.2, Y + .1, x, Y + .4, .1, .5, HOT, .5, .3, 1); }
  if (run.time === 0) for (const o of W.root.children) o.visible = true;   // the loading screen: compile and send everything now
}

// The animal: body, legs that walk, claws, eyes that say how it feels, and the soft part.
function crab(W, run, b, dt, t) {
  const view = W.view, D = view.draw, fx = view.fx, X0 = b.m.x0, Y = b.Y, q = b.body, p = run.p, s = b.shell, lx = x => x - X0, ly = y => y - Y, die = b.phase === 'die', bare = !s, hid = q.gone || die && q.under > .97;
  const front = s === 'ferry' || s === 'light', want = s === 'tram' ? (b.tail.side > 0 ? -.45 : -PI + .45) : front ? -PI / 2 + clamp((p.x - q.x) * .03, -.35, .35) : q.look === 2 ? -PI / 2 : (q.dir > 0 ? -.52 : -PI + .52); W.yaw = damp(W.yaw, want, 9, dt);
  const roll = q.roll || 0, sq = die ? 1 - .55 * (q.under || 0) : 1, cow = q.cower || 0; let bx = lx(q.x), by, bz = q.z;
  by = s === 'ferry' ? b.rim - .5 + .12 * Math.sin(t * 2.1) : s === 'tram' ? ly(b.carY) - .2 : s === 'light' ? 2.3 - 5 * (1 - b.up) + .1 * Math.sin(t * 1.9) : (1.75 - .5 * cow + .06 * Math.sin(t * (b.moving > .3 ? 22 : 3))) * sq + q.hop; if (s === 'ferry') bz = -3; if (s === 'tram') { bz = -1.5 - W.deep; W.out = damp(W.out ?? b.tail.turn, b.tail.side, 6, dt); bx += W.out * 4.6; by += .35; }
  if (q.shake) bx += q.shake * .1; if (cow > .5 && bare) bx += Math.sin(t * 46) * .035 * cow; if (die && q.sunk) by -= q.sunk;
  const bs = (s === 'ferry' ? 1.15 : s === 'light' ? 1.2 : 1) * sq; W.body.visible = !hid; W.body.position.set(bx, by, bz); W.body.rotation.set(roll, W.yaw, bare ? .05 * Math.sin(t * 5) : b.tilt * .4); W.body.scale.setScalar(bs); W.body.updateMatrix();
  W.jaws.forEach((g, i) => { g.rotation.z = .25 * Math.sin(t * 9 + i * 1.7) - .1; g.rotation.y = (i ? 1 : -1) * .2; });

  // Legs: feet stay where they are until they're too far from home.
  const ls = s === 'ferry' ? 1.3 : s === 'light' ? 1.25 : s === 'tram' ? 1 : .8 * sq, cy = Math.cos(W.yaw), sy = Math.sin(W.yaw), vx = b.moving > .1 ? (bx - (W.bx ?? bx)) / (dt || 1) : 0; W.bx = bx; let up = 0; for (const f of W.feet) if (f.t < 1) up++;
  for (const f of W.feet) {
    f.hip.set((.9 - f.n * .85), -.35, f.side * 1.15).applyMatrix4(W.body.matrix); let hx, hz;
    if (front) { hx = bx - f.side * (s === 'ferry' ? 3 + f.n * 2.5 : 2.6 + f.n * 2.1); hz = Math.min(-.7, bz + 1.6 - f.n * 1.3); } else { const a = [.55, 1.45, 2.35][f.n], r = (s === 'tram' ? 3.4 : 2.7 - .8 * cow) * sq; const ox = Math.cos(a) * r, oz = Math.sin(a) * r * f.side; hx = bx + ox * cy + oz * sy; hz = Math.min(s === 'tram' ? -.7 - W.deep : .9, bz - ox * sy + oz * cy); }
    const sl = slabAt(b, X0 + hx), fy = hx > 7 && hx < 53 && sl && !sl.f.live ? -2.5 : (sl?.free ? sl.y : 0) + .05;
    if (!f.set || hid) { f.p.set(hx, fy, hz); f.set = !hid; f.t = 1; }
    if (roll > 1) { const w = t * 17 + f.i * 1.9; v5.set(f.hip.x + (f.hip.x - bx) * .6 + Math.sin(w) * .7, f.hip.y + 2.3 + Math.cos(w * 1.1) * .7, f.hip.z + (f.hip.z - bz) * .7); f.p.lerp(v5, 1 - Math.exp(-16 * dt)); }
    else if (bare && q.hop > .4) { v5.set(hx + (hx - bx) * -.25, by - 1.9 + .3 * Math.sin(t * 20 + f.i), hz); f.p.lerp(v5, 1 - Math.exp(-14 * dt)); f.t = 1; }
    else {
      if (f.t >= 1) { f.p.y = damp(f.p.y, fy, 18, dt); const far = Math.hypot(hx - f.p.x, (hz - f.p.z) * .7), lim = (front ? 1.7 : 1) * ls; if (far > lim && (up < 3 || far > lim * 2)) { f.t = 0; up++; f.from.copy(f.p); } }
      if (f.t < 1) { f.t = Math.min(1, f.t + dt / (bare ? .11 : .2)); f.to.set(hx + clamp(vx * .09, -1.6, 1.6), fy, hz); f.p.lerpVectors(f.from, f.to, smooth(0, 1, f.t)); f.p.y += Math.sin(f.t * PI) * (front ? 1.5 : .7); if (f.t >= 1 && b.phase !== 'wake') { if (front) { fx.smoke(X0 + f.p.x, Y + f.p.y + .2, 3, DUST, 2, { w: .5, op: .4, d: f.p.z, life: .6 }); view.cam.shake(.03); } else if (Math.random() < .4) fx.smoke(X0 + f.p.x, Y + f.p.y + .1, 1, DUST, 1, { w: .25, op: .35, d: f.p.z, life: .4 }); } }
    }
    if (hid) continue; v5.set((f.hip.x - bx) * .35, 1.3, (f.hip.z - bz) * .3 + .1); if (roll > 1) v5.y = .3; const a = 3 * ls, c = 3.7 * ls, d = f.hip.distanceTo(f.p), k = Math.max(1, d / (a + c) * 1.01); joint(f.hip, f.p, a * k, c * k, v5, v6);
    { const w = ls * (s === 'ferry' ? 1.35 : 1.08); W.thigh.add(bone(m4, f.hip, v6, UP, 3, w)); W.shin.add(bone(m4, v6, f.p, UP, 3.6, w)); }
  }
  W.thigh.done(); W.shin.done();

  // Claws. The sim says where the tip is. Bare, it holds them in front of itself.
  b.claws.forEach((c, i) => {
    const o = W.claws[i], k = o.k * (s === 'ferry' ? 1.25 : s === 'light' ? 1.35 : 1) * sq, sd = c.side, act = c.mode !== 'rest'; o.g.visible = !hid; if (hid) return; v5.set(1.5, -.25, (front ? -sd : sd) * -1.05).applyMatrix4(W.body.matrix); const rear = s === 'light' && act && c.z < -2; if (front) v5.set(bx + sd * (s === 'ferry' ? 2.5 : 1.3) * bs, by - .1, bz + (s === 'ferry' ? .5 : rear ? .2 : 1.3));
    const over = s === 'ferry' && act && ly(c.y) > b.rim + 2.6; if (over) v5.set(lx(c.x) + sd * 3.6, b.rim - .4, 1.7);
    let tx = lx(c.x), ty = ly(c.y), tz = c.z; if (bare || s === 'tram' && !act) { const w = t * 2 + i * 2, d = q.dir, u = cow; v6.set(lerp(2.6, 2.2, u), lerp(-.5 + .25 * Math.sin(w), .55 + .06 * Math.sin(t * 40 + i), u), (i ? 1 : -1) * lerp(1.5, .45, u)); if (roll > 1) v6.set(1.6 + .5 * Math.sin(t * 13 + i), -1.2, (i ? 1 : -1) * 1.6); if (b.bell.on) v6.set(1.6 + .5 * Math.sin(t * 15 + i * 3), -.9, (i ? 1 : -1) * 2); v6.applyMatrix4(W.body.matrix); tx = v6.x; ty = Math.max(.25, v6.y); tz = v6.z; void d; }
    o.p = o.p || V(); o.p.set(tx, ty, tz); if (!act) { o.q = o.q || V().copy(o.p); o.q.lerp(o.p, 1 - Math.exp(-14 * dt)); o.p.copy(o.q); } else (o.q ||= V()).copy(o.p);
    // Which way it points: down for a blow, away from the body otherwise.
    v1.subVectors(o.p, v5).normalize(); if (act) v1.lerp(v2.set(sd * -.12, -1, 0), c.mode === 'aim' ? .75 : .85).normalize(); const dir = (o.d ||= V().copy(v1)).lerp(v1, 1 - Math.exp(-16 * dt)).normalize(); v6.copy(o.p).addScaledVector(dir, -2.35 * k);   // the wrist
    const l = 2.6 * k, d = v5.distanceTo(v6), st = Math.max(1, d / (l * 2) * 1.01); over ? v4.set(sd, .3, .8) : s === 'ferry' && !act ? v4.set(sd, .35, -.7) : v4.set(sd * .5, .9, rear ? -.7 : front ? .9 : .5); const pole = (o.pole ||= V()).copy(v4), sh = (o.sh ||= V()).copy(v5), wr = (o.wr ||= V()).copy(v6), el = joint(sh, wr, l * st, l * st, pole, o.el ||= V());
    W.arm.add(bone(m4, sh, el, UP, 3, k * .8)); W.arm.add(bone(m4, el, wr, UP, 3, k * .72));
    v1.copy(dir); v3.crossVectors(v1, act ? v2.set(-sd, .1, 0) : UP).normalize(); v2.crossVectors(v3, v1); o.g.matrix.makeBasis(v1, v2, v3).scale(v4.set(k, k, k)).setPosition(wr); o.g.matrixWorldNeedsUpdate = true; o.f.rotation.z = (1 - c.grip) * .75 + (roll > 1 || cow > .5 ? .2 * Math.sin(t * 25 + i) : 0);
  });
  W.arm.done();

  // Eyes. Wide when it's frightened, narrow when it means it, and now and then a blink.
  W.blink -= dt; if (W.blink < 0) W.blink = R(1.8, 4.6); const pp = b.peep, blink = W.blink < .12 || q.blink || pp?.blink ? 1 : 0, fear = bare || b.phase === 'wake' && pp ? 1 : 0, mean = b.glare || b.beams.some(c => c.lock) || b.tail.lock ? 1 : 0, under = die && q.under > .5;
  W.eyes.forEach((e, i) => {
    v5.set(1.72, .75, (front ? -e.s : e.s) * .52).applyMatrix4(W.body.matrix); let hx = bx, hy = by, hz = bz, z1 = 1; e.g.visible = !(q.gone && !under) && s !== 'light' && (s !== 'ferry' || pp || b.rim > -.3);   // up there it has a better one
    if (under) { hx = lx(b.bell.x) + e.s * .55; hy = ly(b.bell.y) + .5 + .06 * Math.sin(t * 3); hz = 1.15; v5.set(hx, hy + .3, .2); }
    else if (pp) { const e0 = lx(b.x) - 10, e1 = lx(b.x) + 10, x = clamp(lx(pp.x), e0, e1), far = lx(p.x) - x; hx = x + e.s * .72 * (.7 + .3 * pp.k) + clamp(far * .12, -1.6, 1.6); hy = ly(b.deck.y0) - 1.6 + (3.5 + (pp.up = damp(pp.up || 0, clamp(p.y - b.deck.y0, 0, 4.6), 5, dt))) * pp.k + .1 * Math.sin(t * 2.6 + i); hz = 1.7; v5.set(x + e.s * .3 - pp.side * .5, ly(b.deck.y0) - 2.6, 1.6); }
    else if (s === 'ferry') { const w = W.lean = damp(W.lean || 0, b.soft.kind === 'belly' ? (lx(p.x) > bx ? -3.4 : 3.4) : clamp((lx(p.x) - bx) * .4, -4.2, 4.2), 2.4, dt), up = smooth(1.5, 4, b.rim); if (Math.abs(w) < 3 && up > .2) W.lean += (w < 0 ? -1 : 1) * dt * 4; hx = bx + e.s * .85 + w; hy = Math.max(.75, by - .9 + .2 * up) + .12 * Math.sin(t * 2.4 + i * 2); hz = 1; }
    else if (s === 'light') { hx = bx + e.s * .8; hy = by + 1.1 + .1 * Math.sin(t * 2.4 + i * 2); hz = bz + 2.6; z1 = .8; }
    else { v6.set(2.05 + .1 * Math.sin(t * 2 + i), lerp(1.75, 1.2, cow) + .1 * Math.sin(t * 3.1 + i * 2), e.s * .78).applyMatrix4(W.body.matrix); hx = v6.x; hy = v6.y; hz = v6.z + .2; if (b.bell.on && b.phase === 'bare' && q.bell > .5) e.g.visible = false; }
    if (!W.warm || e.p.lengthSq() === 0) e.p.set(hx, hy, hz); e.p.lerp(v6.set(hx, hy, hz), 1 - Math.exp(-15 * dt)); e.g.position.copy(e.p); e.g.scale.setScalar(z1 * (s === 'ferry' ? 1.25 : 1) * (1 + .1 * fear) * (e.s > 0 ? 1.06 : .9)); e.g.rotation.set(0, 0, roll > 1 ? PI : 0);
    const look = b.up2 ? [.3 * Math.sin(t * 2), 9] : q.look === 2 ? [0, .6] : roll > 1 ? [Math.sin(t * 9 + i * 2.6) * 3, Math.cos(t * 9 + i * 2.6) * 3] : [lx(p.x) - e.p.x, ly(p.y + 1) - e.p.y], ll = Math.hypot(look[0], look[1]) + 3; if ((e.jt -= dt) < 0) { e.jt = R(.25, 1.3); e.jx = R(-.07, .07); e.jy = R(-.09, .09); }   // never quite still
    // The lid goes first, the ball after it.
    const px = clamp(-look[1] / ll, -.8, .8), py = clamp(look[0] / ll * 1.25, -1.1, 1.1) + (cow > .5 ? Math.sin(t * 37 + i) * .06 : 0); e.rx = damp(e.rx, px + e.jx, 15, dt); e.ry = damp(e.ry, py + e.jy, 15, dt); e.ball.rotation.set(e.rx, e.ry, 0);
    const shut = blink ? 1 : mean ? .64 : fear ? (die ? .44 : .16) : .5 + .16 * px, low = blink ? .92 : mean ? .36 : fear ? (die ? .16 : .02) : .16; e.up = damp(e.up ?? .5, shut + (e.s < 0 && !fear && !blink ? .07 : 0), blink ? 30 : 17, dt); e.lo = damp(e.lo ?? .1, low, 24, dt); e.lids[0].rotation.set(-(1 - e.up) * 1.35, 0, 0); e.lids[1].rotation.set((1 - e.lo) * 1.35, 0, 0); e.g.rotation.z += (mean ? -e.s * .34 : die || cow > .6 ? e.s * .3 : e.s * .07);
    // Wide in the dark and in fear, a pinprick in the light or when it's hit.
    const wide = pp ? lerp(.46, .2, smooth(.3, .62, pp.k)) : mean ? .17 : b.soft.jolt > .3 ? .15 : fear ? .4 : s === 'ferry' ? lerp(.4, .27, smooth(1, 4, b.rim)) : .27; e.u.pup.value = damp(e.u.pup.value, wide + .012 * Math.sin(t * 1.7 + i), wide < e.u.pup.value ? 7 : 2.6, dt); e.u.mad.value = damp(e.u.mad.value, mean, 14, dt); e.u.lid.value = e.up; e.u.lit.value = s === 'ferry' ? 1.12 : 1; if (!e.g.visible) return;
    if (s === 'ferry' && b.rim < 2.4 || pp) D.glow(X0 + e.p.x, Y + e.p.y, 1.5, mean ? HOT : [1.2, .9, .4], .12, e.p.z + .3);
    if (under) return; const n = 5; for (let j = 0; j < n; j++) { const u = (j + .5) / n, w = 1 - u; v4.lerpVectors(v5, e.p, u); v4.y += Math.sin(u * PI) * .18; v1.subVectors(e.p, v5).normalize(); v2.crossVectors(OUT, v1).normalize(); v3.crossVectors(v1, v2); const k = lerp(1.2, .85, u); m4.makeBasis(v1, v2, v3).scale(v6.set(Math.max(.9, e.p.distanceTo(v5) / n * 4.6), k, k)).setPosition(v4); W.stalk.add(m4); void w; }
  });
  W.stalk.done();
  // Feelers, only when there's a face to put them on.
  if (!hid && (bare || s === 'light' || s === 'tram') && !b.bell.on) for (const e of [-1, 1]) { v5.set(2.2, .25, e * .3).applyMatrix4(W.body.matrix); let a = (front ? PI / 2 - e * .75 : q.dir > 0 ? .75 + e * .2 : PI - .75 - e * .2), z = v5.z; const L = .52; for (let j = 0; j < 9; j++) { a += (front ? -e : q.dir > 0 ? -1 : 1) * .16 + .07 * Math.sin(t * 3 + j * .6 + e); v6.set(v5.x + Math.cos(a) * L, v5.y + Math.sin(a) * L, z += .03 * e); W.feel.add(bone(m4, v5, v6, UP, 1, 1 - j * .08)); v5.copy(v6); } }
  W.feel.done();

  // The soft part. Bare, it's the whole back half of it, curling; dressed, it bulges
  // out wherever its house has a gap.
  const S = b.soft, pulse = .5 + .5 * Math.sin(t * 7); W.rump.g.visible = !hid && (bare || !front && s !== 'tram');
  if (W.rump.g.visible) { const c = W.rump.c, wag = Math.sin(t * (b.moving > .3 ? 15 : 3.2)) * (.18 + .12 * b.moving), P = [[-1.1, .1, 0], [-2.2, .16 + wag * .3, wag * .4], [-3.3, -.1 + wag * .6, wag], [-4.1, .35 + wag, wag * 1.2], [-3.75, 1.25 + wag * 1.1, wag * 1.1]]; P.forEach((v, i) => { c[i].set(v[0] * lerp(1, .82, cow), v[1] * (1 + .3 * cow), v[2]).applyMatrix4(W.body.matrix); c[i].y = Math.max(.55 - .1 * i, c[i].y); }); W.rump.set((u, i) => (1.18 * (1 - u * .62) * (u > .93 ? Math.sqrt(Math.max(0, (1 - u) / .07)) : 1) + .09 * Math.sin(i * 1.9 + t * 5) * (1 - u) + .1 * S.jolt * Math.sin(i * 2.4 + t * 60)) * sq); }
  const on = S.kind && S.kind !== 'rump' && S.kind !== 'lamp', K = on ? S.k : S.kind ? 0 : S.k * .999; if (on) W.lumpAt = S.kind; const show = W.lumpAt && s && s !== 'light' && (on || S.k > .03); W.lump.g.visible = !!show;
  if (show) { const c = W.lump.c, k = Math.max(.02, on ? K : S.k), x = lx(S.x), y = ly(S.y), w = W.lumpAt, z = w === 'belly' ? -1.3 : w === 'tail' ? -.8 : w === 'hatch' ? -.6 : -1 - (W.deep || 0) * .6, g = .18 * Math.sin(t * 6), dx = w === 'belly' || w === 'hatch' ? 1 : .8, n = Math.sin(t * 3) * .12;
    const up = w === 'hatch' ? -1.4 : w === 'belly' ? 1.5 : 0; for (let i = 0; i < 5; i++) { const u = i / 2 - 1; c[i].set(x + u * 1.35 * dx * k, y + (up ? up * u * u * .75 * (2 - k) : 0) + (up ? up * (1 - k) * .9 : 0) + g * (1 - u * u) * .6 + n * u, z + .5 * (1 - u * u)); }
    W.lump.set((u, i) => k * (.28 + .92 * Math.sin(clamp(u, .02, .98) * PI) ** .7 + .075 * Math.sin(i * 2.2 + t * 6) + .14 * S.jolt * Math.sin(i * 2.7 + t * 70)));
  }
  // The same sign every time: shoot here.
  if (S.kind && !(b.phase === 'die')) { const z = S.kind === 'lamp' ? (W.tz ?? -4.7) + 2.1 : .6, big = S.r * (1.42 + .1 * pulse); D.sprite(RING, S.x, S.y, big, GO, (.3 + .3 * pulse + .16 * S.jolt) * S.k, z, 0, .72); D.glow(S.x, S.y, S.r * 1.7, SOFT, (.06 + .08 * pulse + .1 * S.jolt) * S.k, z); if (t - (W.lt || 0) > .1 && S.kind !== 'lamp') { W.lt = t; fx.light(fx.at(S.x, S.y, 2), SOFT, 14 + 8 * S.jolt, 8, .18); } }
  W.fleshMat.emissiveIntensity = .5 + .5 * pulse * (S.kind ? 1 : .3) + S.jolt * .7; W.warm = true;
}

// A gate in here is whatever got stuck: ribs of a bridge, let down like teeth.
BLOCKS.tenGate = (H, m, b) => {
  const x = (b.x0 + b.x1) / 2, h = b.y1 - b.y0, r = new Rng(Math.round(b.x0) + 3); m.at(x, b.y0, 0);
  for (const s of [-.5, .5]) m.box('corroded', s - .16, 0, -.9, s + .16, h, .9, .05, { tint: 1.3 }); for (let y = 1, i = 0; y < h - 2; y += 2.1, i++) { m.box('corroded', -.6, y, -.8, .6, y + .22, .8, .04, { tint: 1.2 }); const q = i % 2 ? 1 : -1; m.poly('corroded', [[-.5 * q - .1, y + .2, .82], [-.5 * q + .12, y + .2, .82], [.5 * q + .12, y + 2.1, .82], [.5 * q - .1, y + 2.1, .82]], { tint: 1.5 }); if (r.chance(.6)) m.bolt(-.5 * q, y + .12, .84, .09); }
  for (const z of [-.6, 0, .6]) m.poly('plate_dark', [[-.4, 0, z], [0, -1.1, z], [.4, 0, z]].reverse(), { tint: 1.6 }); m.at();
};

// A corner of the gut for the test level, so the fight can be looked at without the rest of it.
MOODS.lair = { sky: 'sky_gut', near: '#120e08', far: '#7a5a20', glow: '#dba244', key: '#ffd8a0', keyP: 1.9, hemi: ['#a8966a', '#7a5812'], hemiP: 1.15, rim: '#ffce6c', rain: 0, wet: .5, fog: [28, 105, .88], expo: 1.35, inside: true };
THEMES.lair = H => {
  const L = H.level, w = L.faces.reduce((a, f) => a + f.w, 0), y0 = Math.min(...L.floors.filter(f => f.slab === undefined).map(f => f.y0)), k = H.mats.m.stomach ? 'stomach' : 'membrane'; let m = H.batch();
  m.grid(k, Array.from({ length: 17 }, (_, j) => Array.from({ length: 41 }, (_, i) => { const x = lerp(-20, w + 20, i / 40), y = lerp(-14, 40, j / 16); return [x, y0 + y, -24 - 5 * Math.sin(x * .22 + Math.sin(y * .2)) - 4 * Math.sin(y * .5 + x * .1)]; })), { hue: [.8, .72, .5], shade: j => lerp(.9, .5, j / 16) }); H.add(m, { cast: false });
  m = H.batch(); m.grid('acid', Array.from({ length: 13 }, (_, j) => Array.from({ length: 31 }, (_, i) => { const x = lerp(-20, w + 20, i / 30); return [x, y0 - 2.2 + .12 * Math.sin(x * .3 + j), lerp(7, -30, j / 12)]; })), { shade: (j, i) => lerp(1.25, .28, Math.sqrt(j / 12)) * (.9 + .1 * Math.sin(i * 1.3 + j)), uv: (j, i, f) => [f[0] / 27 + .06 * Math.sin(j * .9), f[2] / 19 + .05 * Math.sin(i * .7)] }); m.poly('acid', [[-20, y0 - 9, 7], [w + 20, y0 - 9, 7], [w + 20, y0 - 2.2, 7], [-20, y0 - 2.2, 7]], { shade: [.1, .1, .7, .7] }); H.lairAcid = H.add(m, { cast: false });
  H.live.push(run => { if (run.tide) H.lairAcid.position.y = run.tide.y - y0 + 2.2; });
  for (const [x, d] of [[-6, -15], [22, -19], [48, -17], [76, -15]]) { m = H.batch(); m.at(x, y0 - 12, d); m.lathe(k, Array.from({ length: 12 }, (_, i) => [2.2 + .9 * Math.abs(Math.sin(i * 1.3 + x)) + (i > 9 ? (i - 9) * 1.4 : 0), i * 5]), 14, { axis: 'y', hue: [.7, .62, .42] }); m.at(); H.add(m, { cast: false }); }
};

// ---- what it does to the world ----------------------------------------------------
const splash = (fx, x, y, n, v, o = {}) => { for (let i = 0; i < n; i++) fx.spark(fx.at(x + R(-1, 1) * (o.r || 1), y, R(-3, 1)), fx.dir(x, R(-.5, .5) * v, R(.4, 1) * v, R(-.2, .3) * v), SULPHUR, R(.5, 1), .08, 34, .6); fx.smoke(x, y + .5, Math.round(n * .3), ACID, v * .3, { w: 1.2, op: .5, r: o.r || 1, vy: v * .2, life: 1.1 }); };
const pour = (fx, b, n) => { for (let i = 0; i < n; i++) { const x = b.x + R(-11, 11); fx.spark(fx.at(x, b.Y + b.rim + R(0, 2.5), R(-1, 1.2)), fx.dir(x, R(-1, 1), R(-4, 0)), [.9, .72, .2], .8, .055, 30, .2); } };
when('hic', (v, e, run, fx, cam) => { const b = run.boss; if (b?.k !== 'tenant' || !b.shell || b.phase === 'wake') return; const w = b.shell === 'light' ? 3.6 : b.shell === 'tram' ? 5 : 11; for (let i = 0; i < 7; i++) { const x = b.x + (i / 3 - 1) * w, h = 1 - .35 * Math.abs(i / 3 - 1); splash(fx, x, b.Y - .8, 26, 25 * h, { r: 1.3 }); fx.smoke(x, b.Y, 6, [.98, .56, .15], 3, { vy: 19 * h, w: 1.1, op: .55, life: .8, grow: 1.6 }); } fx.flash(fx.at(b.x, b.Y - .5, 1), 9, SULPHUR, .16); });
when('tenStir', (v, e, run, fx, cam) => { splash(fx, e.x - 11, e.y - 1.6, 16, 7, { r: 2 }); splash(fx, e.x + 11, e.y - 1.6, 16, 7, { r: 2 }); cam.shake(.25); });
when('tenWake', (v, e, run, fx, cam) => { for (let i = 0; i < 9; i++) splash(fx, e.x - 12 + i * 3, e.y - 1.4, 14, 12, { r: 1.5 }); cam.kick = 1; cam.shake(.7); });
when('tenGate', (v, e, run, fx, cam) => { for (const s of [-1, 1]) fx.smoke(e.x + s, e.y + .4, 9, DUST, 3, { vx: s * 7, w: .8, op: .6 }); fx.burst(e.x, e.y, 22, HOT, 12, { a: PI / 2, arc: 1.4 }); cam.shake(.4); });
when('tenLift', (v, e, run, fx) => { if (run.boss) for (let i = 0; i < 3; i++) pour(fx, run.boss, 22); });
when('tenDrop', (v, e, run, fx, cam) => { for (const s of [-1, 1]) { fx.smoke(e.x + s * 11, e.y + .5, 16, DUST, 5, { vx: s * 12, w: 1.4, op: .6, life: 1.1, grow: 2.2 }); fx.burst(e.x + s * 11, e.y + .2, 22, HOT, 18, { a: s > 0 ? .5 : PI - .5, arc: .6, life: .45 }); splash(fx, e.x + s * 11.5, e.y - .5, 26, 17); } fx.chunks(e.x, e.y + .4, 16, 12, .35); cam.kick = 1; });
when('tenHorn', (v, e, run, fx) => { fx.smoke(e.x - 1, e.y + 13, 14, [.55, .55, .5], 4, { w: .9, op: .5, vy: 7, life: 1.4, d: -4 }); });
when('tenCrash', (v, e, run, fx, cam) => { for (let i = 0; i < 4; i++) { fx.boom(e.x + e.dir * R(-1, 1), e.y + R(-1.6, 4), 2.2, HOT, { chunks: 9 }); } fx.smoke(e.x, e.y, 18, DUST, 7, { vx: -e.dir * 7, w: 1.5, op: .55, life: 1.4 }); cam.kick = 1; cam.roll += .014 * e.dir; });
when('tenPinch', (v, e, run, fx, cam) => { fx.flash(fx.at(e.x, e.y + .4, .6), 2.4, HOT, .07); for (const s of [-1, 1]) { fx.smoke(e.x + s * .6, e.y + .3, 6, DUST, 2.4, { vx: s * 9, w: .7, op: .55, life: .8 }); fx.burst(e.x, e.y + .2, 12, HOT, 14, { a: s > 0 ? .4 : PI - .4, arc: .5 }); } fx.chunks(e.x, e.y + .2, 7, 9, .3); cam.kick = Math.max(cam.kick, .4); });
when('tenHeave', (v, e, run, fx) => { fx.smoke(e.x, e.y, 10, DUST, 5, { w: .8, op: .5 }); if (run.boss && !e.wagon) pour(fx, run.boss, 30); });
when('tenSnap', (v, e, run, fx, cam) => { for (let i = 0; i < 6; i++) fx.boom(e.x + R(-5, 5), e.y + R(-2, 3), R(1.6, 3.2), i % 2 ? HOT : [2.4, 2.1, 1.4], { chunks: 14 }); fx.ring(fx.at(e.x, e.y, 1), 1, 14, SUN, .6); fx.flash(fx.at(e.x, e.y, 2), 15, [2.6, 2.2, 1.4], .15); cam.kick = 1; });
when('tenRumble', (v, e, run, fx, cam) => { splash(fx, e.x, e.y - 1.6, 22, 9, { r: 2 }); cam.shake(.3); });
when('tenRoad', (v, e, run, fx) => { for (const x of e.holes) { splash(fx, x, e.y - 1, 40, 19, { r: 2 }); fx.chunks(x, e.y, 14, 12, .5); fx.smoke(x, e.y, 10, DUST, 5, { w: 1.3, op: .6, r: 2 }); } });
when('tenBump', (v, e, run, fx, cam) => { fx.smoke(e.x, e.y - .4, 6, DUST, 3, { vx: e.dir * 5, w: .5, op: .5, life: .6 }); cam.shake(.18); });
when('tenLand', (v, e, run, fx) => { fx.smoke(e.x, e.y + .2, 7, DUST, 3, { w: .5, op: .5 }); });
when('tenDing', (v, e, run, fx) => { fx.burst(e.x, e.y, 5, [2.6, 2, .8], 12, { life: .25 }); fx.ring(fx.at(e.x, e.y, .8), .2, 1.6, [2, 1.6, .7], .22, .7); });
when('tenClonk', (v, e, run, fx, cam) => { fx.ring(fx.at(e.x, e.y + 1.2, .8), .3, 3.4, [2, 1.6, .7], .34, .8); for (const s of [-1, 1]) fx.smoke(e.x + s * .7, e.y + .25, 5, DUST, 2.4, { vx: s * 6, w: .6, op: .5 }); fx.burst(e.x, e.y + .2, 12, [2.6, 2, .8], 11, { life: .3 }); cam.shake(.22); });
when('tenGong', (v, e, run, fx, cam) => { fx.ring(fx.at(e.x, e.y, 1), 1, 9, [2.4, 1.9, .8], .5); fx.ring(fx.at(e.x, e.y, 1), .5, 15, [1.8, 1.5, .7], .8, .6); fx.smoke(e.x, e.y, 12, DUST, 6, { w: 1, op: .5 }); fx.burst(e.x, e.y, 30, [2.6, 2, .8], 17); cam.shake(.7); cam.roll -= .012; });
when('tenSplash', (v, e, run, fx) => { splash(fx, e.x, e.y, 50, 17, { r: 1.6 }); });
when('tenDon', (v, e, run, fx, cam) => { if (e.shell === 'tram') { for (let i = 0; i < 4; i++) splash(fx, e.x + R(-3, 3), e.y, 34, 22, { r: 2 }); fx.chunks(e.x, e.y + 2, 12, 14, .4); } else for (let i = 0; i < 5; i++) splash(fx, e.x + R(-6, 6), e.y - 2, 20, 14, { r: 2 }); cam.kick = .8; cam.shake(.5); });
when('tenDing2', (v, e, run, fx) => { if (e.n) { const c = e.n > 2 ? HOT : SUN; fx.ring(fx.at(e.x, e.y, .5), .4, 2.6 + e.n * .5, c, .3); fx.flash(fx.at(e.x, e.y, .6), 1.6 + e.n * .5, c, .08); } });
when('tenSting', (v, e, run, fx, cam) => { fx.boom(e.x, e.y + .3, 2.6, HOT, { chunks: 14 }); for (const s of [-1, 1]) fx.smoke(e.x + s, e.y + .4, 9, DUST, 3, { vx: s * 12, w: 1, op: .6 }); for (let i = 0; i < 30; i++) fx.spark(fx.at(e.x + R(-1, 1), e.y + R(.5, 2.5), R(-1, 1)), fx.dir(e.x, R(-12, 12), R(3, 16), R(-3, 8)), [1.7, 1.9, 2], .7, .05, 30); cam.kick = .8; });
when('tenDrag', (v, e, run, fx) => { fx.smoke(e.x, e.y + .4, 14, DUST, 5, { vx: e.dir * 9, w: 1.2, op: .55 }); fx.burst(e.x, e.y + .3, 26, HOT, 16, { a: e.dir > 0 ? .5 : PI - .5, arc: .6 }); });
when('tenCouple', (v, e, run, fx, cam) => { fx.boom(e.x, e.y, 4, SOFT, { chunks: 22 }); fx.ring(fx.at(e.x, e.y, 1), .6, 9, SOFT, .45); cam.kick = 1; });
when('tenDark', (v, e, run, fx, cam) => { cam.shake(.2); });
when('tenLamp', (v, e, run, fx) => { fx.flash(fx.at(e.x, e.y, -13), 5, SUN, .12); });
when('tenFog', (v, e, run, fx, cam) => { fx.flash(fx.at(e.x, e.y, -2), e.first ? 19 : 9, e.first ? SUN : HOT, e.first ? .4 : .16); if (e.first) cam.kick = .7; });
when('tenClaw', (v, e, run, fx, cam) => { fx.boom(e.x, e.y + .2, 2.4, HOT, { chunks: 12 }); for (const s of [-1, 1]) fx.smoke(e.x + s, e.y + .3, 8, DUST, 3, { vx: s * 11, w: 1, op: .55 }); cam.kick = Math.max(cam.kick, .8); });
when('tenStuck', (v, e, run, fx) => { fx.chunks(e.x, e.y - .2, 22, 9, .34); fx.smoke(e.x, e.y - 1, 10, DUST, 2, { vy: -4, w: .7, op: .5, r: 2 }); });
when('tenSink', (v, e, run, fx) => { splash(fx, e.x, e.y - 4, 40, 13, { r: 3 }); });
when('tenCrack', (v, e, run, fx, cam) => { fx.boom(e.x, e.y, 3.4, SUN, { chunks: 6 }); for (let i = 0; i < 60; i++) fx.spark(fx.at(e.x, e.y, R(-2, 1)), fx.dir(e.x, R(-14, 14), R(-3, 15), R(-3, 9)), [2.2, 2.3, 2.1], 1, .05, 24); cam.kick = 1; });
when('tenOut', (v, e, run, fx, cam) => { fx.boom(e.x, e.y, 6, SUN, { chunks: 24 }); fx.ring(fx.at(e.x, e.y, 1), 1, 18, SUN, .8); fx.flash(fx.at(e.x, e.y, 2), 30, [2.8, 2.5, 1.8], .3); for (let i = 0; i < 120; i++) fx.spark(fx.at(e.x, e.y, R(-2, 1)), fx.dir(e.x, R(-18, 18), R(-6, 18), R(-4, 10)), [2.3, 2.3, 2], 1.5, .055, 20); cam.kick = 1; });
when('tenHide', (v, e, run, fx) => { fx.smoke(e.x, e.y + .2, 5, DUST, 2, { w: .4, op: .4 }); });
when('tenSwallow', (v, e, run, fx, cam) => { for (let i = 0; i < 40; i++) { const a = R(0, TAU), q = R(3, 9); fx.puff(fx.at(e.x + Math.cos(a) * q, e.y - 1.5, Math.sin(a) * q * .5 - 2), fx.dir(e.x, -Math.sin(a) * 9 - Math.cos(a) * 6, R(-1, 2), 0), ACID, 1.4, R(.6, 1.6), 1.6, .5); } cam.shake(.8); });
when('tenToll', (v, e, run, fx) => { splash(fx, e.x, e.y + 5, 18, 8, { r: 1 }); fx.ring(fx.at(e.x, e.y + 6, 0), .5, 12, [1.6, 1.3, .6], 1.6, .5); });
