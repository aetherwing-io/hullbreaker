import { THREE, U } from './shared.js';
import { surface, tex } from './materials.js';
import { weld } from './weld.js';
import { WARM } from './mesher.js';
import { mesher } from './foes/parts.js';
import { get } from '../core/net.js';
import { when } from './events.js';
import { lerp, clamp, damp, smooth, Rng } from '../core/math.js';

// THE MOUTH of the beast: the low end of a skull that hangs nose-down. No lips, no chin. Long tusks stand round the
// throat like the bars of a cage, and each one swings up and out on its own root; what they close on is a ring that
// splits in two. You see it from outside at the end of CHILLS (Mouth, below) and from inside in SEPSIS
// (themes/throat.js), where you walk on the stumps of its low teeth. The Face is the same head, further up.
export const IVORY = [1.12, 1.08, .98], IRON = [1.14, 1.04, .92];
const TAU = Math.PI * 2, rnd = (a, b) => a + (b - a) * Math.random();
const OLD = [1.1, 1, .82], ROOTED = [.56, .37, .24];
// Colour a grid that was just laid, from brown at the root to old ivory: k(row) says how far up it is.
const aged = (m, from, cols, k, n = 0) => { const c = m.bucket('enamel').c, dull = 1 - .06 * (n * 5 % 4); for (let i = from, v = 0; i < c.length; i += 3, v++) { const u = k(Math.floor(v / cols)); for (let q = 0; q < 3; q++) c[i + q] *= lerp(ROOTED[q], OLD[q] * dull, u); } };
const pong = q => { const k = ((q % 2) + 2) % 2; return k < 1 ? k : 2 - k; };

// A low tooth: broad, worn, stained at the root. s = 1 grows up from y, -1 hangs down.
export function molar(m, x, y, d, w, dep, h, s, o = {}) {
  const prof = [[.86, 0], [.9, .12], [.98, .3], [1, .62], [.97, .82], [.88, .94], [.6, 1], [0, .985]], N = 20;
  m.at(x, y, d);
  m.grid(Math.abs(Math.round(x * 7)) % 11 === 4 ? 'enamel_b' : 'enamel', prof.map(([k, t]) => Array.from({ length: N + 1 }, (_, j) => { const a = j / N * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), e = .62, X = Math.sign(c) * Math.abs(c) ** e, D = Math.sign(q) * Math.abs(q) ** e; return [X * w * .5 * k, s * h * t, D * dep * .5 * k * (s > 0 ? -1 : 1)]; })), { wrap: true, hue: IVORY, shade: i => lerp(.42, 1.12, prof[i][1]) * (o.tint || 1), uv: (i, j) => [j / N * 2 + x * .37, .03 + prof[i][1] * .94] });
  m.lathe('bronze', [[w * .5, s * h * .02], [w * .56, s * h * .05], [w * .56, s * h * .1], [w * .48, s * h * .13]], 18, { axis: 'y', flip: s < 0 });
  m.at();
}

// A tusk, hanging from its root at the origin; +z is outward. L long, w wide.
// o: bow (how far the middle stands out), lean (where the tip ends), side, snap (broken off there, 0 to 1), sleeve, n
export function tusk(m, L, w, o = {}) {
  const n = o.n || 0, end = o.snap || 1, S = 22, N = 20, bow = o.bow ?? L * .1, lean = o.lean || 0, side = o.side || 0;
  const mid = t => [side * Math.sin(t * 2.6) + .1 * w * Math.sin(t * 7 + n), -L * t, bow * Math.sin(Math.PI * Math.max(0, t) ** .85) + lean * Math.max(0, t) ** 1.6], thick = t => lerp(.8, 1, smooth(0, .22, t)) * Math.max(0, 1 - Math.max(0, (t - .2) / .8) ** 2.3) ** .8;
  const jag = a => o.snap ? .05 * Math.sin(a * 3 + n) + .035 * Math.sin(a * 7 + n * 2) + .05 * Math.cos(a - 1) : 0;
  const ring = (t, k, hollow = 0) => Array.from({ length: N + 1 }, (_, j) => { const a = j / N * TAU, T = Math.max(0, t + jag(a) * smooth(end - .22, end, t) - hollow), [x, y, z] = mid(T), r = w * .5 * thick(Math.min(1, T)) * k * (1 + .045 * Math.cos(a * 5 + n) * (1 - t)); return [x + Math.cos(a) * r, y, z + Math.sin(a) * r * .92]; });
  const rows = Array.from({ length: S + 1 }, (_, i) => ring(-.02 + (end + .02) * i / S, 1)), v = t => .2 + .7 * pong(t * L / 7 + n * .37);
  const from = m.bucket('enamel').c.length; m.grid('enamel', rows, { wrap: true, shade: i => lerp(.6, 1.12, smooth(0, .3, end * i / S)) * (o.tint || 1), uv: (i, j) => [j / N * 2 + n * .31, v(end * i / S)] }); aged(m, from, N + 1, i => smooth(.02, .52, end * i / S), n);
  if (o.snap) m.grid('enamel', [ring(end, 1), ring(end, .62, .03), ring(end, .3, .13), ring(end, 0, .16)], { wrap: true, hue: IVORY, shade: i => [.9, .5, .22, .15][i], uv: (i, j) => [j / N, .5 + i * .05] });
  // Held in a bronze shoe, bolted; and here and there a hoop, where it has split before.
  const hoop = (t, h, k) => { const [x, y, z] = mid(t), r = w * .5 * thick(t) * k; m.grid('bronze', [[r, h], [r * 1.1, h * .7], [r * 1.1, -h * .7], [r, -h]].map(([q, e]) => Array.from({ length: N + 1 }, (_, j) => { const a = j / N * TAU; return [x + Math.cos(a) * q, y + e, z + Math.sin(a) * q * .92]; })), { wrap: true, flip: true, hue: [1.3, 1.1, .8], shade: i => [.7, 1.4, 1, .6][i] }); };
  // The socket: a collar with lugs, and the cables that feed it.
  hoop(.03, .62, 1.18); for (let i = 0; i < 6; i++) { const a = (i + .5) / 6 * TAU, R = w * .5; m.at(Math.cos(a) * R, -.2, Math.sin(a) * R, 0, 1, Math.PI / 2 - a); m.box('plate_dark', -.3, -1, -.3, .3, .9, .42, .1, { tint: 1.7 }); m.bolt(0, -.55, .42, .13); } m.at(0, 0, 0); for (const q of [-.3, .34]) m.tube('plate_dark', [[q * w, .3, w * .42], [q * w * 1.5, 1.6, w * .7], [q * w * 1.2, 3, .1]], .2, 6, { hue: [1.5, 1.4, 1.3] });
  if (n % 3 === 1) hoop(.34, .28, 1.05); if (o.sleeve) { hoop(.42, 1.5, 1.07); hoop(.42, .3, 1.18); }
}

// What's left of a tusk that broke off short. flat: you stand on it, so its top is level and exactly h high, w wide,
// and it only shows its last six metres: the painting, chipped above and stained at the root, has to fit in there.
export function stub(m, x, y, d, w, dep, h, o = {}) {
  const n = o.n ?? Math.abs(Math.round(x * 3)), N = 32, S = 16, F = o.flat, seen = F ? Math.min(h, 6.2) : h, lean = F ? .55 * Math.sin(n * 2.3) : 0; m.at(x, y, d, o.rz || 0);
  const at = (a, k, e) => { const C = Math.cos(a), Q = Math.sin(a), low = clamp((h - e) / seen, 0, 1.4), g = k * (1 + (k > .98 ? (.016 + .03 * Math.min(1, low * 3)) * Math.cos(a * 11 + n) + .012 * Math.cos(a * 5 + n * 2) : 0)); return [Math.sign(C) * Math.abs(C) ** .82 * w * .5 * g + lean * low * low, e, -Math.sign(Q) * Math.abs(Q) ** .82 * dep * .5 * g]; };
  const jag = a => .1 * Math.sin(a * 3 + n) + .08 * Math.sin(a * 7 + n * 2) + .06 * Math.sin(a * 13 + n), ring = (k, f) => Array.from({ length: N + 1 }, (_, j) => { const a = j / N * TAU; return at(a, k, f(a)); }), foot = h - seen;
  const side = Array.from({ length: S + 1 }, (_, i) => { const t = i / S; return ring(1 + (F ? .13 : .035) * (1 - t) ** 1.6, a => foot + t * (seen - .2 + (F ? .5 : 1.8) * jag(a) - (F ? 0 : .1 * h))); }), from = m.bucket('enamel').c.length;
  m.grid('enamel', side, { wrap: true, shade: i => lerp(.45, 1.05, smooth(0, .7, i / S)) * (o.tint || 1), uv: (i, j) => [j / N * 2 + n * .31, .02 + .93 * i / S] }); aged(m, from, N + 1, i => smooth(.08, .95, i / S), n);
  const f2 = m.bucket('enamel').c.length, top = [side[S], ring(.94, a => (F ? h : h * .9 + jag(a))), ring(.62, () => (F ? h : h * .84)), ring(.3, () => (F ? h : h * .76)), ring(0, () => (F ? h : h * .72))];
  m.grid('enamel', top, { wrap: true, shade: i => (F ? [1.1, 1.05, .98, .84, .7] : [1.1, .9, .6, .35, .25])[i], uv: (i, j) => [.13 + n * .27 + top[i][j][0] * .13, .55 + top[i][j][2] * .12] }); aged(m, f2, N + 1, i => (F ? [1, .95, .8, .7, .7] : [1, .8, .5, .25, .1])[i], n);
  const band = (e, k, g) => { const q = lean * ((h - e) / seen) ** 2; m.lathe('bronze', [[.5, -.1], [.545, .15], [.545, g], [.51, g + .25]].map(([p, u]) => [p * k * Math.max(w, dep) * (dep > w ? w / dep * 1.03 : 1), e + u]), 26, { axis: 'y', hue: [1.3, 1.1, .8] }); return q; };
  band(foot, F ? 1.16 : 1, .75);
  if (F) {
    // Broken, not sawn: along the back, behind where he stands, a shard of the wall is still up.
    const a0 = .62 + .2 * Math.sin(n), a1 = 2.5 + .25 * Math.sin(n * 1.7), C = 22, tall = t => Math.sin(Math.PI * t) ** .5 * (.7 + .55 * Math.sin(t * 5 + n) + .3 * Math.abs(Math.sin(t * 17 + n * 3)) + .22 * Math.abs(Math.sin(t * 31 + n))), wall = (k, e) => Array.from({ length: C + 1 }, (_, c) => { const t = c / C, p = at(lerp(a0, a1, t), k, h); return [p[0], h - .1 + e * Math.max(.05, tall(t)), p[2]]; }), f3 = m.bucket('enamel').c.length;
    m.grid('enamel', [wall(1, 0), wall(1, .6), wall(.97, 1), wall(.9, .92), wall(.8, .3), wall(.74, 0)], { flip: true, shade: i => [.9, 1, 1.12, .8, .5, .42][i], uv: (i, c, f) => [f[0] / 6 + n * .31, .7 + i * .045] }); aged(m, f3, C + 1, i => [1, 1, 1, .7, .4, .3][i], n);
    // The socket: an iron sleeve going down into the dark, cables round it.
    m.at(x + lean, y + foot, d); m.lathe('plate_dark', [[w * .5, -9], [w * .52, -3], [w * .6, -1.6], [w * .6, -.1], [w * .5, .1]], 18, { axis: 'y', tint: 1.5 }); for (let q = 0; q < 5; q++) { const a = -2.9 + q * .62; m.tube('plate_dark', [[Math.cos(a) * w * .62, .3, -Math.sin(a) * w * .62], [Math.cos(a) * w * .72, -1.6, -Math.sin(a) * w * .72], [Math.cos(a) * w * .56 + .3 * Math.sin(q * 3), -7, -Math.sin(a) * w * .56]], .16 + .05 * (q % 2), 6, { hue: q % 2 ? [1.5, .7, .6] : [1.5, 1.4, 1.3] }); m.bolt(Math.cos(a + .3) * w * .6, -.85, -Math.sin(a + .3) * w * .6, .15); }
    m.at(x, y, d);
    if (n % 3 === 1) { const e = h - 2.3; m.at(x, y + e, d); for (const q of [0, .62]) m.tube('plate_dark', Array.from({ length: N + 1 }, (_, j) => { const p = at(j / N * TAU, 1.05, e + q); return [p[0], q, p[2]]; }), .13, 6, { hue: [1.7, 1.5, 1.3] }); for (const q of [-.62, 0, .62]) { const p = at(-Math.PI / 2 + q, 1.05, e); m.at(x + p[0], y + e + .31, d + p[2]); m.bolt(0, 0, .1, .17); } }
    else { const p = at(-Math.PI / 2 - .3, 1.03, h - 3.4); m.at(x + p[0], y + h - 3.4, d + p[2], .12); m.plate('plate_dark', [[-.8, -.55], [.75, -.6], [.8, .5], [-.7, .6]], -.2, .12, .1, { tint: 1.9 }); for (const [u, v] of [[-.55, -.35], [.52, -.38], [.55, .3], [-.48, .37]]) m.bolt(u, v, .12, .1); }
  }
  m.at();
}

// Wet flesh. It carries its own light: the deeper in, the warmer, as long as there's breath behind it. It works, too: a
// slow wave runs inward along z. It is never frosted, and hardly fades, whatever the weather is outside.
export function flesh(src, glow, [near, far] = [-10, -40], haze = .22, wave = .42) {
  const mat = new THREE.MeshStandardMaterial({ map: src.map, normalMap: src.normalMap, roughnessMap: src.roughnessMap, vertexColors: true, roughness: 1, metalness: 1, normalScale: new THREE.Vector2(1.4, 1.4), side: THREE.DoubleSide });
  surface(mat); const base = mat.onBeforeCompile;
  mat.onBeforeCompile = s => {
    base(s); s.uniforms.uRime = { value: 0 }; s.uniforms.uGlow = glow; s.uniforms.uHaze = { value: haze }; s.uniforms.uWave = { value: wave }; s.uniforms.uSpan = { value: new THREE.Vector2(near, far) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vDeep, vLow; uniform vec2 uSpan; uniform float uWave, uBeat;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vDeep = smoothstep(uSpan.x, uSpan.y, position.z); vLow = clamp(normal.y * .5 + .5, 0., 1.); transformed += normal * uWave * sin(uBeat * 1.9 + position.z * .42) * smoothstep(0., .15, vDeep);`);
    s.uniforms.uBeat = U.time;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vDeep, vLow; uniform float uGlow, uHaze;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float d = vDeep * vDeep; totalEmissiveRadiance += diffuseColor.rgb * mix(vec3(.05, .02, .02), vec3(2.5, .6, .11), d) * uGlow * (.4 + .6 * vLow); diffuseColor.rgb *= 1. - .7 * vDeep; roughnessFactor *= .6; }`)
      .replace(/gl_FragColor\.rgb = air\(([^;]+)\);/, 'gl_FragColor.rgb = mix(gl_FragColor.rgb, air($1), uHaze);');
  };
  mat.customProgramCacheKey = () => 'flesh'; return mat;
}

// A ribbed throat, its mouth w wide and h high (half of each), going back from z0 to z1 and up by rise.
export function gullet(m, w, h, z0, z1, rise, o = {}) {
  const N = 40, S = o.rows || 60; m.at(0, 0, 0);
  m.grid('gullet', Array.from({ length: S + 1 }, (_, i) => { const s = i / S, k = s ** .8, W = lerp(w, w * .38, k), H = lerp(h, h * .38, k), rib = .11 * h * Math.abs(Math.sin(s * 19)) ** .6 * (1 - s * .5), y = rise * smooth(.3, 1, s) ** 1.6; return Array.from({ length: N + 1 }, (_, j) => { const a = j / N * TAU; return [Math.cos(a) * (W - rib), y + Math.sin(a) * (H - rib), lerp(z0, z1, s)]; }); }), { wrap: true, hue: o.hue || [.8, .48, .52], shade: i => .25 + 1 * Math.abs(Math.sin(i / S * 19)) ** .7, uv: (i, j) => [j / N * 4, i / S * 2.4] });
}

// ---------------------------------------------------------------- speaking
// When each word starts is written next to the recordings. The mouth opens on every word and half closes after it.
const WORDS = {}; get('sound/voice/lines.json').then(l => { for (const k in l) WORDS[k] = l[k].words || [0]; }, () => {});
const said = { id: '', at: -99 };
when('say', (v, e) => { if (e.id === 'rig_stop' || !WORDS[e.id]) return; said.id = e.id; said.at = v.t; });
// 0 shut to 1 wide, and null while it says nothing.
export function saying(t) {
  const w = WORDS[said.id], u = t - said.at; if (!w || u < 0 || u > w.at(-1) + 1) return null; let k = 0;
  for (const q of w) { const d = u - q - .06; if (d > 0) k = Math.max(k, smooth(0, .16, d) * (1 - smooth(.3, .8, d))); } return k;
}

// ---------------------------------------------------------------- the whole of it, from outside
// Local space: x right, y up, z toward the camera; y = 0 is where RIG goes in. AX is the line the snout hangs along.
// The roots of the tusks stand on an oval at y = ROOT; shut, their points meet the ring at y = RING.
const AX = -15, ROOT = 14.4, RING = -3.4, OVAL = [12.6, 10.4], TIP = [5.4, 4.8], WHEEL = [13.6, 8.6, -12.4], DROP = .8, GULP = .95, EYE = [0, 22.7, -4.4];
const oval = ([A, B], a, k = 0) => { const nx = Math.sin(a) / A, nz = Math.cos(a) / B, l = Math.hypot(nx, nz); return [A * Math.sin(a) + nx / l * k, AX + B * Math.cos(a) + nz / l * k, Math.atan2(nx, nz)]; };
// Angle round the oval (0 in front), length, width, how far it swings; tilt: it leans across its neighbour, out: it stands
// outside the ring, over the low half; and what broke it.
const TUSKS = [[-1.78, 11, 2.1, 1.5], [-1.45, 16.4, 2.7, 1.8, { tilt: .12 }], [-1.13, 13, 2.2, 2, { tilt: -.2 }], [-.8, 20.6, 3.5, 2.12, { out: 1.5, tilt: .06 }], [-.5, 14, 3, 1.8, { snap: .17 }], [-.25, 18.4, 2.6, 1.72, { tilt: -.15 }],
  [-.04, 12.6, 1.8, 1.9, { tilt: .24, out: -1.6 }], [.12, 21.8, 3.4, 1.66, { out: 1.7, tilt: .12 }], [.42, 15, 2.3, 1.8, { tilt: -.17, snap: .7 }], [.72, 19.4, 3.1, 2.1, { out: .7, tilt: .17 }], [.93, 15.6, 2, 2, { tilt: -.26, out: -1.4 }], [1.06, 13, 2.8, 1.9, { snap: .2 }], [1.32, 17.6, 3.2, 1.9, { out: 1.1, tilt: -.1, sleeve: 1 }], [1.74, 10.2, 2, 1.5, { tilt: .08 }]];

export class Mouth {
  constructor(mats) {
    const r = new Rng(31), G = this.g = new THREE.Group(), B = this.body = new THREE.Group(), glow = this.glow = { value: 1 }; G.add(B); this.open = 0; this.lag = 0; this.lamp = 1; this.puffs = 0; this.hang = 0; this.was = 0;
    const own = { gullet: flesh(mats.get('gullet'), glow) }, M = { get: k => own[k] || mats.get(k) }, make = (m, to, cast) => { const g = m.build(M, { cast }); to.add(g); return g; };
    this.tusks = TUSKS.map(([a, L, w, far, o], n) => {
      const [x, z, ry] = oval(OVAL, a, (o?.out || 0) * .5), [x1, z1] = oval(TIP, a, (o?.out || 0) * 1.8), g = new THREE.Group(), q = new THREE.Group(), m = mesher(1), lean = Math.hypot(x1 - x, z1 - z) * -1 * Math.min(1, L / 17.4) * (o?.snap ? .5 : 1);
      g.position.set(x, ROOT + r.range(-.4, .5), z); g.rotation.y = ry; g.add(q); B.add(g); m.at(0, 0, 0); tusk(m, L, w, { bow: 1.9 + r.range(-.5, .9), lean, side: r.range(-.9, .9), n, tint: 1.05, ...o }); const t = make(m, q); t.rotation.z = o?.tilt || 0; t.traverse(o => { if (o.isMesh && o.material !== M.get('enamel')) o.castShadow = false; });
      return { q, far, late: Math.abs(a) / 1.78, ph: r.next() * 6 };
    });
    this.throat(make, B); this.skull(make, B, r); this.halves = [-1, 1].map(s => this.half(make, B, s, r)); this.cords = []; this.strands(make, B, r);
    this.v = [0, 1, 2, 3].map(() => new THREE.Vector3()); this.beyond(mats);
    weld(B, [...this.tusks.map(t => t.q), ...this.halves.map(h => h.g), this.bag, ...this.hoops, this.eye, ...this.lids, ...this.cords.map(c => c.g)]);   // 105 meshes otherwise
  }
  // A ribbed tunnel that bends up and away, as the head hangs down; hoops in it, like further up in the throat.
  throat(make, B) {
    const bag = this.bag = new THREE.Group(), m = mesher(1), N = 40, S = 80, at = s => { const k = s ** .8; return { w: lerp(8.6, 3.4, k), h: lerp(8.4, 3.1, k), y: lerp(4.4, 3, smooth(0, .4, s)) + 13 * smooth(.35, 1, s) ** 1.6, z: lerp(AX + 1, -44, s) }; };
    bag.position.set(0, ROOT, 0); B.add(bag); m.at(0, 0, 0);
    m.grid('gullet', Array.from({ length: S + 2 }, (_, n) => { const s = Math.max(0, n - 1) / S, q = at(s), rib = 1 * Math.abs(Math.sin(s * 21)) ** .6 * (1 - s * .5); return Array.from({ length: N + 1 }, (_, j) => { const a = j / N * TAU, c = Math.cos(a), h = Math.sin(a); return [c * (q.w - rib), q.y + h * (q.h - rib) - ROOT, q.z]; }); }), { wrap: true, hue: [1, .62, .66], shade: i => .25 + 1 * Math.abs(Math.sin(i / S * 21)) ** .7, uv: (i, j) => [j / N * 5, i / S * 2.6] });
    make(m, bag, false);
    // Round the mouth of it an iron barrel in staves, torn off at different lengths, roped together.
    { const b = mesher(.6), r = new Rng(5), n = 22; b.hue = IRON; for (let i = 0; i < n; i++) { const a = (i + .5) / n * TAU, w = TAU / n * .47, l = r.range(.4, 5) * (r.chance(.25) ? .3 : 1), k = r.range(0, .5), P = (u, d, z) => [Math.cos(a + u) * (8.7 + d + (z > 0 ? k * .7 : 0)), 4.4 - ROOT + Math.sin(a + u) * (8.5 + d + (z > 0 ? k * .7 : 0)), AX + z];
        for (const [d, rev, t] of [[1.3, 0, 1.5], [.1, 1, .7]]) { const q = [P(-w, d, -9), P(w, d, -9), P(w * r.range(.5, 1), d, l), P(-w * r.range(.5, 1), d, l + r.range(-.8, .8))]; b.poly(i % 4 === 1 ? 'plate' : 'plate_dark', rev ? q : q.reverse(), { tint: t }); }
        b.poly('plate_dark', [P(-w, .1, l - .4), P(w, .1, l - .4), P(w, 1.3, l - .4), P(-w, 1.3, l - .4)], { tint: .6 }); if (i % 3 === 0) { const [x, y, z] = P(0, .9, l + .2); b.tube('plate_dark', [[x, y, z - 3], [x * 1.03, y + .2, z + .8], [x * 1.08, y - .5, z + 1.9]], .22, 6, { hue: [1.5, 1.4, 1.3] }); } }
      for (const z of [-1.2, -4.5]) b.tube('bronze', Array.from({ length: 41 }, (_, i) => { const a = i / 40 * TAU; return [Math.cos(a) * 10.2, 4.4 - ROOT + Math.sin(a) * 10, AX + z]; }), .42, 8, { hue: [1.35, 1.1, .8] }); make(b, bag, false); }
    // It lies in the dark works of the head: cables and struts from the skull down round it, ragged below.
    { const w = mesher(.7), r = new Rng(12); w.hue = [1.1, 1.05, 1.05]; const edge = a => { const c = Math.cos(a), h = Math.sin(a), j = .5 * Math.sin(a * 7 + 1) + .4 * Math.sin(a * 13) + .25 * Math.sin(a * 29); return [c * (h > 0 ? 13.4 : 13.4 - 2.6 * h * h) + c * j, 4.4 - ROOT + (h > 0 ? h * 12.5 : h * 10.6 + (h < -.3 ? j * 1.5 : 0))]; };
      w.at(0, 0, 0); w.grid('guts', [0, .35, .8, 1, .97].map((k, i) => Array.from({ length: 65 }, (_, j) => { const a = j / 64 * TAU, [x, y] = edge(a), q = [Math.cos(a) * 8.9, 4.4 - ROOT + Math.sin(a) * 8.7]; return [lerp(q[0], x, k), lerp(q[1], y, k), AX + [-.5, -1.2, -2.4, -4.5, -11][i]]; })), { wrap: true, flip: true, shade: i => [.5, .9, 1, .8, .3][i], uv: (i, j, f) => [f[0] / 6, f[1] / 6] });
      for (let i = 0; i < 34; i++) { const a = lerp(-.9, Math.PI + .9, (i + r.next()) / 34), [x, y] = edge(a), k = r.range(.72, .98), q = r.range(.16, .5), dx = r.range(-1, 1), l = r.range(3, 9); w.tube(i % 5 === 0 ? 'bronze' : 'plate_dark', Array.from({ length: 8 }, (_, j) => { const u = j / 7, yy = lerp(ROOT + 1 - ROOT, lerp(4.4 - ROOT, y, k) - l * .6, u), side = Math.sign(x || 1) * Math.sqrt(Math.max(9.4 ** 2 - Math.min(9.4, Math.abs(yy + ROOT - 4.4)) ** 2, 0)), X = lerp(x * k, Math.abs(x * k) < Math.abs(side) ? side : x * k, .8 * Math.sin(u * 3)); return [X + dx * Math.sin(u * 4) * .4, yy, AX - 1 + 1.4 * Math.sin(u * 3)]; }), q, 7, { hue: [1.5, 1.45, 1.4] }); }
      make(w, bag, false); }
    this.hoops = [.2, .42].map(s => { const q = at(s), g = new THREE.Group(), h = mesher(1); h.at(0, 0, 0); h.tube('bronze', Array.from({ length: 41 }, (_, j) => { const a = j / 40 * TAU; return [Math.cos(a) * (q.w - .7), Math.sin(a) * (q.h - .7), .5 * Math.sin(a * 3 + s * 9)]; }), .42, 8, { hue: [1.1, .85, .6] }); for (let j = 0; j < 10; j++) { const a = (j + .5) / 10 * TAU; h.at(Math.cos(a) * (q.w - .75), Math.sin(a) * (q.h - .75), .1, a - Math.PI / 2); if (j % 3 !== 1) h.box('plate_dark', -.9, -.6, -.5, .9, .6, .6, .15, { tint: 1.5 }); } g.position.set(0, q.y - ROOT, q.z); bag.add(g); make(h, g, false); return g; });
    // Its light on the air in there. A thing of its own, not a sprite: those shine through hands.
    for (const [w, y, z, k] of [[13, 6, -33, .3], [30, 3, -15, .1]]) { const g = new THREE.Mesh(new THREE.PlaneGeometry(w, w * .9), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: this.glow, a: { value: k } }, vertexShader: 'varying vec2 v; void main(){ v = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 v; uniform float k, a; void main(){ float f = max(0., 1. - length(v)); gl_FragColor = vec4(vec3(1.2, .34, .08) * f * f * a * k, 1.); }' })); g.position.set(0, y - ROOT, z); g.renderOrder = 2; bag.add(g); }
  }
  // What hangs there: the snout, narrow, wider toward the eyes. Ivory down the middle, rust outside it, works between.
  skull(make, B, r) {
    const wide = y => lerp(OVAL[0] + .4, 19.5, smooth(ROOT, 40, y)), deep = y => lerp(OVAL[1] + .4, 15, smooth(ROOT, 40, y)), at = (a, y, k = 0) => oval([wide(y), deep(y)], a, k); const m = mesher(.62); m.hue = IRON; m.at(0, 0, 0);
    m.grid('plate_dark', Array.from({ length: 12 }, (_, i) => Array.from({ length: 31 }, (_, j) => { const y = ROOT - .6 + i * 2.9, [x, z] = at(lerp(-1.95, 1.95, j / 30), y); return [x, y, z]; })), { tint: 1.05, uv: (i, j) => [j * .42, i * .5] });
    for (const [y, k, w] of [[ROOT + .3, .5, .85], [ROOT + 2, .2, .5]]) m.tube(w > .6 ? 'bronze' : 'plate_dark', Array.from({ length: 41 }, (_, i) => { const [x, z] = at(lerp(-1.95, 1.95, i / 40), y, k); return [x, y, z]; }), w, 9, { hue: [1.25, 1.1, .85] });
    for (let i = 0; i < 24; i++) { const a = r.range(-1.7, 1.7), y0 = ROOT + r.range(.5, 3), l = r.range(10, 24), b = r.range(-.18, .18), w = r.range(.22, .6); m.tube(i % 5 ? 'plate_dark' : 'bronze', Array.from({ length: 8 }, (_, j) => { const u = j / 7, y = y0 + l * u, [x, z] = at(a + b * Math.sin(u * 3), y, .35 + .5 * Math.sin(u * Math.PI)); return [x, y, z]; }), w, 7, { hue: [1.2, 1.2, 1.2] }); }
    // [angle, y, half width low and high, half height, stand-off, material, which way it leans]
    const slab = (k, a, y, w0, w1, h, off, lean, sharp = 0) => {
      const [x, z, ry] = at(a, y, off), c = Math.min(w0, w1) * .34; m.at(x, y, z, lean, 1, ry, -.13);
      m.plate(k, sharp ? [[0, -h - sharp], [w0, -h], [w1, h - c * 2], [w1 - c, h], [-w1 + c, h], [-w1, h - c * 2], [-w0, -h]] : [[-w0 + c, -h], [w0 - c * .4, -h + c * .3], [w0, -h + c], [w1, h - c], [w1 - c, h], [-w1 + c * .5, h - c * .2], [-w1, h - c * 1.4], [-w0, -h + c * 1.3]], -1.6, .25, .3, { lift: (X, Y) => -X * X / 24 - (k === 'enamel' ? .015 : .008) * Y * Y, strips: 6, tint: k === 'enamel' ? r.range(.95, 1.08) : r.range(1.05, 1.3), hue: k === 'enamel' ? IVORY : IRON, du: r.next(), dv: k === 'enamel' ? .3 : r.next(), side: 'plate_dark' });
      for (const [X, Y] of [[-w0 * .55, -h * .72], [w0 * .55, -h * .72], [-w1 * .6, h * .74], [w1 * .6, h * .74]]) m.bolt(X, Y, .22 - X * X / 24, .2); if (k !== 'enamel' && r.chance(.8)) for (let q = 0; q < 3; q++) m.lamp((q - 1) * .62, r.range(-.1, .1) + h * .1, .28, .4, .3, WARM, 3);
    };
    slab('enamel', 0, 15.6, .9, 1.7, 1.7, 1.5, 0, 3);   // the wedge that points down between the tusks
    for (const s of [-1, 1]) {
      slab('enamel', s * .44, 22.6, 1.5, 2.4, 6.6, .9, s * -.1); slab('enamel', s * .74, 33, 2.4, 2.8, 5.2, 1.5, s * -.22); slab('plate', s * .9, 23, 1.7, 3, 7, .5, s * -.08, 1.6); slab('plate', s * 1.3, 25.4, 2, 3.4, 7.6, 1, s * -.14, 2); slab('plate', s * 1.12, 36, 3.4, 3.8, 5.4, 1.7, s * -.2); slab('enamel', s * 1.66, 30.5, 2.4, 3.2, 6.4, 1.3, s * -.1); slab('plate', s * 1.62, 20, 1.6, 2.4, 4.2, .7, 0, 1.2);
      // A gallery on each side, with a rail and lamps: that's how big it is.
      const [x, z, ry] = at(s * 1.2, 17.4, 2.2); m.at(x, 17.4, z, 0, 1, ry); m.box('plate_dark', -4, -.5, -2.4, 4, 0, 1.5, .1, { tint: 1.7 }); for (let q = 0; q < 7; q++) m.tube('bronze', [[-3.9 + q * 1.3, 0, 1.4], [-3.9 + q * 1.3, 1.1, 1.4]], .05, 5); for (const h of [.55, 1.1]) m.tube('bronze', [[-3.9, h, 1.4], [3.9, h, 1.4]], .05, 5); for (const q of [-2.6, 0, 2.6]) m.lamp(q, -.28, 1.53, .5, .2, WARM, 4);
    }
    // The lowest of its three eyes, in its ring, half asleep. It looks at whoever is being brought.
    m.at(0, EYE[1], EYE[2] + 1.6, 0, 1, 0, -.1); m.lathe('plate_dark', [[7.6, -4], [7.6, -.6], [7.1, 0], [6.3, -.3], [5.6, -2.6]], 44, { tint: 1.9 }); m.lathe('bronze', [[7.2, -.1], [7.5, .45], [7.9, .45], [8.2, -.6]].reverse(), 44, { tint: 1.6 });
    for (let i = 0; i < 16; i++) { const a = (i + .5) / 16 * TAU; if (Math.sin(a) < -.75) continue; m.at(Math.cos(a) * 8.4, EYE[1] + Math.sin(a) * 8.4, EYE[2] + .7, a - Math.PI / 2, .86, 0); m.plate(i % 5 === 1 ? 'enamel' : 'plate', [[-1.6, -.6], [1.6, -.6], [2, 1.7 + (i % 3) * .5], [1.2, 2.3 + (i % 3) * .5], [-1.2, 2.3 + (i % 3) * .5], [-2, 1.7 + (i % 3) * .5]], -1.2, .2, .22, { tint: 1.15, side: 'plate_dark', hue: i % 5 === 1 ? OLD : IRON, dv: .3, lift: (X, Y) => -.35 * Y, strips: 3 }); m.bolt(0, .2, .1, .16); }
    this.eyeball(make, B);
    make(m, B, false);
  }
  eyeball(make, B) {
    const R = 5.7, g = this.eye = new THREE.Group(), geo = new THREE.SphereGeometry(R, 48, 32, 0, Math.PI, 0, Math.PI), P = geo.attributes.position, U2 = geo.attributes.uv; for (let i = 0; i < P.count; i++) U2.setXY(i, P.getX(i) / R * .485 + .5, P.getY(i) / R * .485 + .5);   // the painting lies flat on it, as on the Face
    const map = tex('art/ending/eye.webp', { repeat: false }), mat = surface(new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: new THREE.Color(.5, .34, .2), roughness: .2, metalness: 0 }), false); this.iris = mat; g.position.set(...EYE); B.add(g); this.ball = new THREE.Mesh(geo, mat); g.add(this.ball);
    const lid = s => { const m = mesher(1), C = 22, n = 4, span = s > 0 ? 1.5 : 1.1, at = (th, a, k) => { const q = Math.sin(a) * R * k; return [-Math.cos(a) * R * k, Math.sin(th) * q * s, Math.cos(th) * q]; }; m.at(0, 0, 0);
      for (let j = 0; j < n; j++) m.grid(j === 1 ? 'plate' : 'plate_dark', [[span * j / n, 1.035], [span * j / n + .03, 1.07], [span * (j + 1) / n - .02, 1.04], [span * (j + 1) / n + .02, 1.02]].map(([th, k]) => Array.from({ length: C + 1 }, (_, c) => at(th, .05 + (Math.PI - .1) * c / C, k))), { flip: s < 0, tint: 1.4, shade: (q, c) => (.5 + .6 * Math.sin(Math.PI * c / C)) * (q === 1 ? 1.4 : 1), uv: (q, c, f) => [f[0] / 5, (f[1] + f[2]) / 5 + j * .37] });
      m.tube('bronze', Array.from({ length: C + 1 }, (_, c) => at(0, .05 + (Math.PI - .1) * c / C, 1.055)), .2, 7, { hue: [1.3, 1.1, .8] }); const q = new THREE.Group(); make(m, q, false); g.add(q); return q; };
    this.lids = [lid(1), lid(-1)]; this.wink = 2;
  }
  // Where it hangs from. Right behind the tusks the dark of its chest; then, off into the mist, the spine with its ribs over
  // the fire in there, the spires on its back, and the front legs, going down into the clouds. The outline is studio/beast's.
  beyond(mats) {
    const ember = flesh(mats.get('gullet'), this.coals = { value: .5 }, [0, -1], .42, 0), M = { get: k => (k === 'gullet' ? ember : mats.get(k)) }, m = mesher(.22), r = new Rng(44), g = this.far = new THREE.Group(), UPV = new THREE.Vector3(0, 1, 0);
    const path = new THREE.CatmullRomCurve3([[-4, 42, -58], [14, 45, -76], [44, 40, -106], [78, 26, -146], [112, 8, -190]].map(q => new THREE.Vector3(...q))), at = t => { const c = path.getPoint(t), T = path.getTangent(t), side = new THREE.Vector3().crossVectors(T, UPV).normalize(), up = new THREE.Vector3().crossVectors(side, T).normalize(); return { c, side, up, T }; };
    const on = (q, a, k, sag = 0) => { const c = Math.cos(a) * k, h = Math.sin(a) * k; return [q.c.x + q.side.x * c + q.up.x * h, q.c.y + q.side.y * c + q.up.y * h - sag, q.c.z + q.side.z * c + q.up.z * h]; };
    const horn = (mat, P, w, o = {}) => { const S = 18, N = 9, f = Array.from({ length: S + 1 }, (_, i) => new THREE.Vector3(...P(i / S))); m.at(0, 0, 0); m.grid(mat, f.map((c, i) => { const T = f[Math.min(S, i + 1)].clone().sub(f[Math.max(0, i - 1)]).normalize(), x = new THREE.Vector3().crossVectors(T, Math.abs(T.y) > .9 ? new THREE.Vector3(1, 0, 0) : UPV).normalize(), y = new THREE.Vector3().crossVectors(x, T), k = w(i / S); return Array.from({ length: N + 1 }, (_, j) => { const a = j / N * TAU, q = c.clone().addScaledVector(x, Math.cos(a) * k).addScaledVector(y, Math.sin(a) * k); return [q.x, q.y, q.z]; }); }), { wrap: true, uv: (i, j) => [j / N * 2, i * .4], ...o }); };
    m.at(0, 0, 0);
    // The chest: a dark keel behind the head, wide above, narrow below, so there's never sky between its tusks.
    m.grid('guts', [[58, 20, 8], [40, 31, 12], [22, 31, 12], [4, 25, 11], [-12, 16, 9], [-26, 7, 5], [-36, .5, .5]].map(([y, w, d], i) => Array.from({ length: 33 }, (_, j) => { const a = j / 32 * TAU, n = 1 + .05 * Math.sin(a * 9 + i * 2); return [Math.cos(a) * w * n, y + .8 * Math.sin(a * 5 + i), -64 + Math.sin(a) * d * n]; })), { wrap: true, tint: .9, shade: i => [.7, .9, 1, .9, .75, .6, .5][i], uv: (i, j) => [j / 32 * 9, i * 1.1] });
    for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { const y = 46 - i * 10, w = lerp(33, 11, smooth(1, 7, i)); horn(i % 3 === 1 ? 'enamel' : 'plate_dark', u => [s * w * Math.sin(u * 1.9 + .1), y - 16 * u * u, -64 + 16 * Math.cos(u * 1.9)], u => lerp(2, .45, u), { tint: i % 3 === 1 ? .8 : 1.4 }); }   // behind the throat, which bends up and back as far as 44 m
    // The spine and the fire under it, and a pair of ribs to every joint.
    m.grid('gullet', Array.from({ length: 34 }, (_, i) => { const t = .06 + .74 * i / 33, q = at(t), k = lerp(12.5, 8, t) * (1 + .07 * Math.sin(i * 2.1)); return Array.from({ length: 21 }, (_, j) => on(q, j / 20 * TAU, k, 5)); }), { wrap: true, hue: [.62, 1.1, .5], shade: (i, j) => .35 + .65 * Math.abs(Math.sin(i * .9 + Math.sin(j) * .5)), uv: (i, j) => [j / 20 * 4, i * .3] });
    for (let i = 0; i < 9; i++) { const t = .05 + i * .093, q = at(t), k = lerp(20, 13, t); for (const s of [-1, 1]) horn(i % 4 === 2 ? 'enamel' : 'plate_dark', u => on(q, Math.PI / 2 - s * (.1 + 2.55 * u), k * (1 + .12 * Math.sin(u * 3)), 4), u => lerp(2.3, .5, u ** 1.4), { tint: i % 4 === 2 ? .8 : 1.6 });
      const top = on(q, Math.PI / 2, k * .82), h = r.range(9, 19) * (1 - t * .4); for (const [dx, l] of [[0, 1], [-3.4, .55], [3.2, .62]]) { const b = [top[0] + dx, top[1], top[2]]; horn('bronze', u => [b[0], b[1] + h * l * u, b[2]], u => lerp(1.1, .06, u ** .7), { tint: 1.1 }); m.at(b[0], b[1] + h * l * .45, b[2]); m.box('plate_dark', -1.5, -.25, -1.5, 1.5, .25, 1.5, .1, { tint: 1.5 }); if (l === 1) m.lamp(0, -.8, 1.4, .5, .4, WARM, 3); } }
    { const n = 22; m.at(0, 0, 0); for (let i = 0; i < n; i++) { const t = i / n * .84, q = at(t), k = lerp(20, 13, t) * .86, a = on(q, Math.PI / 2, k); m.at(a[0], a[1], a[2], 0, 1, Math.atan2(q.T.x, q.T.z) + Math.PI / 2); m.box(i % 3 === 1 ? 'plate' : 'plate_dark', -2.6, -1.4, -2.5, 2.6, 1.3, 2.5, .5, { tint: 1.3 }); } }
    // Its back, further on: shells, one over the other.
    for (let i = 0; i < 5; i++) { const q = at(.72 + i * .068); m.at(0, 0, 0); m.grid('plate', [0, .5, 1].map(v => Array.from({ length: 15 }, (_, j) => { const p = on(q, lerp(-.25, Math.PI + .25, j / 14), lerp(17, 21, v)); return [p[0] + q.T.x * (v * 13 - 4), p[1] + q.T.y * (v * 13 - 4), p[2] + q.T.z * (v * 13 - 4)]; })), { flip: true, tint: 1.2 - i * .06, uv: (v, j) => [j * .45, v * 2] }); }
    // The front legs. You see them as far as the mist lets you.
    for (const [x, z, k] of [[-62, -96, 1], [52, -84, 1.02], [80, -118, 1], [106, -152, .98], [131, -188, .96]]) {
      const s = Math.sign(x), y = 2 - (z + 84) * -.05; m.at(x, y, z + 6, 0, 1.45 * k, s * -.2); m.hub('bronze', 5.2, { depth: 1.1 }); m.lathe('plate_dark', [[6, -5], [6, -.5], [5.3, 0]].reverse(), 24, { tint: 1.5 });
      m.at(0, 0, 0); // Its thigh goes up into the body: to the chest on the left, to the spine on the right.
      const A = s < 0 ? new THREE.Vector3(-14, 34, -66) : path.getPoint(clamp((-z - 58) / 150, .12, .9)), thigh = (o, d) => u => [lerp(x, A.x, u * u) - s * 3 * Math.sin(u * 3.1) + o, y + (A.y - 6 - y) * Math.sin(u * 1.5708) + d, lerp(z, A.z, u)];
      horn('plate_dark', thigh(0, 0), u => lerp(3.4, 6.5, u), { tint: 1.4 }); horn('plate', thigh(-s * 1.2, 2.4), u => 4.6 * Math.sin(Math.PI * clamp(u * 1.15 + .1, 0, 1)) ** .5 + .05, { tint: 1.1 });
      for (let i = 0; i < 7; i++) { const w = 6.4 - i * .12; m.at(x + s * (2 + i * .5), y - 12 - i * 13.6, z, s * .035, 1); m.plate(i % 3 === 1 ? 'plate' : 'enamel', [[-w, -5.6], [0, -7.8], [w, -5.6], [w, 5.4], [0, 3.4], [-w, 5.4]], -9, 1.2, .7, { tint: i % 3 === 1 ? 1.15 : .8, side: 'plate_dark', lift: X => -X * X / 16 }); m.box('plate_dark', -w * .8, 3, -8, w * .8, 9, -1, .5, { tint: 1.2 }); if (i % 2) for (let j = 0; j < 3; j++) m.lamp(w * .55, -2 + j * 2, .4, .6, .9, WARM, 3); } }
    g.add(m.build(M, { cast: false })); g.traverse(o => { if (o.isMesh) { o.receiveShadow = false; o.frustumCulled = false; } });
    // Mist where it stands, and a veil between it and the head.
    this.mist = [[-62, -44, -88, 74, 40, .8], [62, -40, -76, 100, 40, .75], [110, -46, -130, 150, 52, .8], [30, 6, -56, 190, 90, .16]].map(([x, y, z, w, h, a], i) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: U.time, c: U.fogFar, a: { value: a }, n: { value: i * 7.3 } }, vertexShader: 'varying vec2 v; void main(){ v = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec2 v; uniform vec3 c; uniform float t, a, n;
      float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float s(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1., 1.)), f.x), f.y); }
      void main(){ vec2 p = v * vec2(2.6, 1.8) + vec2(t * .05 + n, n); float q = s(p) * .6 + s(p * 2.3 - t * .04) * .4, r = length(v * vec2(1., 1.1)); gl_FragColor = vec4(c * (.75 + .5 * q), a * smoothstep(1., .15, r + (.5 - q) * .5)); }` })); q.position.set(x, y, z); q.renderOrder = 1; g.add(q); return q; });
    this.g.add(g);
  }
  // One half of the low end, on its wheel: an arm down the cheek, half the ring with its gallery, stumps of teeth on it, half the cone.
  half(make, B, s, r) {
    const g = new THREE.Group(), q = new THREE.Group(); g.position.set(s * WHEEL[0], WHEEL[1], WHEEL[2]); q.position.set(-s * WHEEL[0], -WHEEL[1], -WHEEL[2]); g.add(q); B.add(g); const m = mesher(.62); m.hue = IRON;
    const arc = (n, k, y, w, mat, o) => m.tube(mat, Array.from({ length: n + 1 }, (_, i) => { const [x, z] = oval(TIP, s * lerp(.03, 2.3, i / n), k); return [x, y, z]; }), w, 8, o);
    m.at(0, 0, 0); arc(16, .9, RING, .8, 'bronze', { hue: [1.4, 1.2, .85] }); arc(16, 0, RING - .9, .9, 'plate_dark', { hue: [1.5, 1.5, 1.5] });
    for (const h of [.65, 1.3]) arc(16, 2.3, RING + .3 + h, .06, 'bronze'); m.grid('plate_dark', [[2.5, -.1], [2.5, .3], [.6, .3]].map(([k, h]) => Array.from({ length: 17 }, (_, i) => { const [x, z] = oval(TIP, s * lerp(.03, 2.3, (s > 0 ? i : 16 - i) / 16), k); return [x, RING + h, z]; })), { tint: 1.7 });
    for (let i = 0; i < 9; i++) { const a = s * lerp(.08, 2.2, i / 8), [x, z, ry] = oval(TIP, a, 2.3); m.at(x, RING + .3, z, 0, 1, ry); m.tube('bronze', [[0, 0, 0], [0, 1.35, 0]], .06, 5); if (i % 2 === 0) m.lamp(0, -.22, .24, .5, .24, WARM, 4); }
    for (const [a, w, h, rz] of s > 0 ? [[.3, 1.9, 5.8, .1], [.86, 2.5, 2.6, -.08], [1.45, 1.8, 6.6, .16]] : [[.22, 2.4, 2.2, -.06], [.72, 1.7, 7.2, .13], [1.3, 2.3, 4, -.14], [1.9, 1.6, 5.2, .1]]) { const [x, z] = oval(TIP, s * a, -.7); stub(m, x, RING - .6, z, w, w * .95, h, { rz, n: Math.round(a * 20 + s) }); }
    m.at(0, 0, 0);
    { const P = [[1, -1.2], [.92, -3], [.72, -3.4], [.66, -6], [.4, -6.6], [.34, -9.6], [.05, -11.6]], row = ([k, h]) => Array.from({ length: 17 }, (_, i) => { const a = s * lerp(.02, 2.6, (s > 0 ? i : 16 - i) / 16); return [TIP[0] * k * Math.sin(a), RING + h, AX + TIP[1] * k * Math.cos(a) - .6]; }); m.grid('plate_dark', P.map(row).reverse(), { tint: 1.5 }); for (const [k, h] of [[.96, -2.2], [.7, -4.9], [.38, -8]]) m.tube('bronze', row([k * 1.03, h]), .22, 7, { hue: [1.3, 1.1, .8] });
      for (let i = 0; i < 4; i++) { const a = s * (.3 + i * .42); m.at(TIP[0] * .73 * Math.sin(a), RING - 4.4, AX + TIP[1] * .73 * Math.cos(a) - .3, 0, 1, a); m.lamp(0, 0, .25, .3, .7, WARM, 3); }
      m.at(0, 0, 0); const cut = P.map(([k, h]) => [0, RING + h, AX + TIP[1] * k - .6]), wall = [...cut, [0, RING - 11.6, AX - 1], [0, RING - 1.2, AX - 1]]; m.poly('dark', s > 0 ? wall : wall.reverse(), { tint: 1.5 }); }
    // The arm: ivory over rust over works, along the line of the snout.
    for (const [mat, u0, u1, w0, w1, off, a] of [['plate', -.12, .56, 2.5, 1.9, 1.5, 1.5], ['enamel', .34, 1.02, 1.8, 1.3, 1.9, 1.34], ['plate_dark', -.02, 1, 1.1, .9, .6, 1.02], ['plate', .1, .8, 1.5, 1.1, .8, 1.9]]) {
      const P = u => { const y = lerp(WHEEL[1] + 1, RING, u), [x, z, ry] = oval([lerp(OVAL[0], TIP[0], Math.max(0, u) ** .9), lerp(OVAL[1], TIP[1], u)], s * a, off + 1.1 * Math.sin(u * 3)); return [x, y, z, ry]; }, p = P(u0), e = P(u1), h = Math.hypot(e[0] - p[0], e[1] - p[1]) / 2;
      m.at((p[0] + e[0]) / 2, (p[1] + e[1]) / 2, (p[2] + e[2]) / 2, Math.atan2(e[0] - p[0], p[1] - e[1]), 1, (p[3] + e[3]) / 2 * .8); m.plate(mat, [[-w1 * .6, -h], [w1 * .6, -h], [w1, -h + .9], [w0, h - 1], [w0 * .6, h], [-w0 * .6, h], [-w0, h - 1], [-w1, -h + .9]], -1.2, .2, .28, { lift: (X, Y) => -X * X / 9 - Y * Y / 60, strips: 5, hue: mat === 'enamel' ? IVORY : IRON, dv: .3, tint: 1.15, side: 'plate_dark' }); for (const Y of [-h + 1.2, h - 1.3]) m.bolt(0, Y, .2 - Y * Y / 60, .24);
    }
    make(m, q, false);
    const w = mesher(.6), wh = this.wheel = new THREE.Group(); w.hue = IRON; w.at(0, 0, 0); w.hub('bronze', 3.7, { depth: .75 }); w.lathe('plate_dark', [[4.2, -2.4], [4.2, -.4], [3.75, -.1]].reverse(), 32, { tint: 1.6 }); wh.position.set(s * 1.3, 0, 3.4); wh.rotation.y = s * .32; g.add(wh); make(w, wh, false);
    return { g, s };
  }
  // Cords from half to half and up to the roots: slack when it's shut, drawn out when it opens.
  strands(make, B, r) {
    const cord = (mat, a, b, w, hue) => { const c = mesher(1); c.at(0, 0, 0); c.tube(mat, Array.from({ length: 9 }, (_, i) => [0, i / 8, 0]), 1, 8, { hue, cap: false }); const g = make(c, B, false); g.matrixAutoUpdate = false; this.cords.push({ g, a, b, w }); };
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const a = s * (.7 + i * .32), [x, z] = oval(OVAL, a, -1.6), [x1, z1] = oval(TIP, a, .4); cord(i % 2 ? 'plate_dark' : 'gullet', { s: 0, p: new THREE.Vector3(x, ROOT - .4, z - 1) }, { s, p: new THREE.Vector3(x1, RING + .4, z1 - 1) }, i % 2 ? .3 : .55 - i * .05, i % 2 ? [1.6, 1.6, 1.6] : [1.1, .62, .62]); }
    // Skin between the throat and either half, drawn out in strings as they part.
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const a = -Math.PI / 2 + s * (.1 + i * .2), u = i / 5, [x1, z1] = oval(TIP, s * (.12 + u * 1.1), .2); cord('gullet', { s: 0, p: new THREE.Vector3(Math.cos(a) * 8.6, 4.4 + Math.sin(a) * 8.6, AX - .6) }, { s, p: new THREE.Vector3(x1, RING - .6 - (i % 2) * 1.6, z1 - .8) }, [.95, .6, .8, .45, .75, .5][i], [.85 + .2 * (i % 2), .46, .48]); }
  }
  place(q, out) { out.copy(q.p); if (!q.s) return out; const h = this.halves[q.s < 0 ? 0 : 1].g; h.updateMatrix(); return out.sub(this.v[3].set(q.s * WHEEL[0], WHEEL[1], WHEEL[2])).applyMatrix4(h.matrix); }

  // want: how wide (0 shut, 1 wide). heat: how much light comes from inside. hz: how fast.
  update(view, t, dt, want, heat = 1, hz = 2.2, gulp = -1) {
    const talk = saying(view.t), o = this.open = damp(this.open, clamp(want, 0, 1), hz, dt), idle = Math.sin(t * 1.3); this.lag = damp(this.lag, talk === null ? 0 : talk, 11, dt);
    for (const q of this.tusks) { const k = smooth(0, 1, clamp(o * 1.4 - .4 * q.late, 0, 1)); q.q.rotation.x = -(q.far * k + (.035 * Math.sin(t * 1.3 - q.late * 1.6 + q.ph * .2) + .3 * this.lag * (1 - .5 * q.late)) * smooth(.05, .5, o)); }
    for (const h of this.halves) { const k = smooth(0, 1, clamp(o * 1.15, 0, 1)); h.g.rotation.set(.16 * k, h.s * -.14 * k, h.s * (DROP * k + (.02 * idle + .1 * this.lag) * k)); }
    this.bag.scale.set(lerp(.7, 1, smooth(0, .7, o)), lerp(.86, 1, smooth(0, .7, o)), 1);
    this.hoops.forEach((g, i) => { const shut = gulp >= 0 ? .34 * Math.exp(-(((gulp - .3 - i * .17) / .13) ** 2)) : 0; g.scale.setScalar(1 - .035 * Math.sin(t * 1.9 + g.position.z * .42) - shut); });
    // It is tired, and it looks at him. When it speaks the lid goes up a little.
    this.wink -= dt; if (this.wink < -.22) this.wink = rnd(3, 7); const shut = this.wink < 0 ? Math.sin(-this.wink / .22 * Math.PI) : 0, open2 = (.62 + .25 * this.lag) * (1 - shut); this.lids[0].rotation.x = lerp(.1, -1.05, open2); this.lids[1].rotation.x = lerp(-.1, 1.15, open2);
    this.ball.rotation.set(.62 + .02 * Math.sin(t * .9), clamp((this.look || 0) * .05, -.4, .4) + .015 * Math.sin(t * 1.7), 0); this.iris.emissive.setRGB(.42, .28, .16).multiplyScalar(.8 + .7 * this.lag);
    this.lamp = damp(this.lamp, heat, heat < this.lamp ? 5 : 3, dt); this.glow.value = this.lamp * (.84 + .16 * idle) * (1 + .7 * this.lag);
    this.coals.value = 1.5 + .35 * Math.sin(t * .8); this.far.position.y = .8 * Math.sin(t * .43 - .6); this.far.rotation.z = .004 * Math.sin(t * .43);
    this.g.updateMatrixWorld(true); const [a, b, d] = this.v;
    for (const c of this.cords) { this.place(c.a, a); this.place(c.b, b); d.subVectors(b, a); const l = d.length() || 1; d.divideScalar(l); c.rest ||= l; const w = c.w * clamp((c.rest + 6) / (l + 6), .3, 1), x = this.v[3].set(d.y, -d.x, 0).normalize(); b.crossVectors(x, d); c.g.matrix.makeBasis(x.multiplyScalar(w), d.multiplyScalar(l), b.multiplyScalar(w)).setPosition(a); }
  }

  // Above the shoulder in CHILLS. The head comes down out of the sky while the hands carry RIG up, and opens as they
  // meet. Everything is read from the fight in every frame: a retry starts from nothing hanging there.
  over(view, run, t, dt) {
    const b = run.boss?.k === 'hands' ? run.boss : null, cup = b?.phase === 'cup', gone = b?.phase === 'gone', since = b?.eaten ? b.t - b.eaten : -1;
    this.g.visible = cup || gone || (this.seen = (this.seen || 0) + 1) < 4; if (!this.g.visible) { this.open = 0; return; }   // for the first frames, behind the level card, it's drawn once
    const lift = gone ? 1 : b?.lift || 0; this.body.position.set(.35 * Math.sin(t * .43), 15 * (1 - smooth(.22, .7, lift)) + .3 * Math.sin(t * .7), 0); this.body.rotation.z = .012 * Math.sin(t * .43 + 1);
    if (b) this.look = run.p.x - b.map.mouth.x; const want = cup ? (b.fed ? 1 : .92 * smooth(.66, .93, lift)) : gone ? (since > GULP ? 0 : 1) : 0, was = this.open;
    this.update(view, t, dt, want, since > GULP ? 1.5 * smooth(GULP + .95, GULP + .3, since) : since > 0 ? 1.35 : 1, since > GULP ? 9 : 3, since);
    if (since > GULP && was > .12 && this.open <= .12) { view.cam.trauma = Math.max(view.cam.trauma, .5); view.cam.kick = 1; const m = b.map.mouth; for (let i = 0; i < 16; i++) view.fx.smoke(m.x + rnd(-7, 7), m.y + rnd(-4, 3), 1, [.5, .46, .46], 4, { w: .7, op: .4, life: .8, d: -5 }); }
    if (b) U.fogDepth.value.x += 28 * smooth(.25, .7, lift);   // close to it, there's no haze between you and the head
    if (this.open < .25) return; const fx = view.fx, m = b.map.mouth;
    // Its breath: out, warm and slow; and in, when it takes him.
    for (this.puffs += dt * (2 + 9 * Math.max(0, Math.sin(t * 1.3))); this.puffs > 1; this.puffs--) { const x = m.x + rnd(-7, 7); fx.puff(fx.at(x, m.y + rnd(-1, 8), rnd(-18, -10)), fx.dir(m.x, rnd(-1, 1), rnd(.6, 2.2), rnd(3, 7)), [.5, .3, .25], rnd(1.4, 2.6), rnd(1.2, 2.2), 1.6, .13); }
    if (gone && since < GULP && dt > 0) for (let i = 0; i < 3; i++) { const a = rnd(0, TAU), k = rnd(8, 15); fx.spark(fx.at(m.x + Math.cos(a) * k, m.y + 3 + Math.sin(a) * k, rnd(-4, 3)), fx.dir(m.x, -Math.cos(a) * k * 1.6, -Math.sin(a) * k * 1.6, -26), [.9, .7, .55], .4, .05, 0, 1); }
  }
  // Tipped in over the low teeth, and then it breathes in.
  swallow(view, run, b) {
    const R = view.rig, m = b.map.mouth, u = b.phase === 'gone' ? (this.drop ??= b.t, b.t - this.drop) : (this.drop = undefined, -1), e = b.eaten ? b.t - b.eaten : 0, show = !b.eaten || e < GULP; R.g.visible = show; for (const q of R.ribbons) q.visible = show && u < 0; R.g.scale.setScalar(1);
    if (u < 0 || !show) return; const k = clamp(e / GULP, 0, 1), z = -12 * smooth(0, .42, u) - 29 * k ** 1.8, s = run.path.span(m.x), y = b.eaten ? m.y + lerp(1.6, .2, smooth(0, .35, k)) + 11 * smooth(.42, 1, k) ** 1.5 - run.p.y : 0;
    R.g.position.x += s.s * z; R.g.position.z += s.c * z; R.g.position.y += y; R.g.rotation.z += -3.2 * k * k; R.g.scale.setScalar(1 - .85 * smooth(.76, 1, k));
  }
}
