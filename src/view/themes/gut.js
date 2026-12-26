import { THREE, U } from '../shared.js';
import { THEMES, Hull } from '../hull.js';
import { MOODS } from '../sky.js';
import { Mesher, WARM } from '../mesher.js';
import { SALVAGE, SWALLOWED } from '../materials.js';
import { when } from '../events.js';
import { Rng, lerp, clamp, smooth, damp } from '../../core/math.js';
import { offset } from '../../sim/terrain.js';
import { squeeze, slope, THROAT, GULLET } from '../../levels/nausea.js';
import { stage, skin, folds, crease, FLAT, pipe, chain } from './knee.js';
import { SEA, drown, sea, lather, skirt, fumes, running } from './sea.js';
import { house, clock, promenade, wheel, church } from './town.js';
import { vault } from './vault.js';

// NAUSEA: the gut. One enormous cave full of yellow light, and everything the
// titan ever swallowed standing in it as a black shape. Light behind, dark in
// front: the haze is the lamp here. Sulphur yellow, olive flesh, soot black.
const SULPHUR = [1.6, .92, .16], PALE = [1.35, 1.2, .82], TOLD = [2.8, .95, .12];
const AIR = {
  shore:   { near: '#150e0b', far: '#643c16', glow: '#ffb244', key: '#ffe0ae', keyP: 2.3, sky: '#8fa39c', gnd: '#6e4c12', hemi: 1.15, rim: '#ffd27a', fog: [28, 135, .9], fill: 1.0 },
  trams:   { near: '#140d0a', far: '#5e3814', glow: '#ffae40', key: '#ffdaa4', keyP: 2.2, sky: '#8a9d98', gnd: '#6a4810', hemi: 1.1, rim: '#ffcb6c', fog: [28, 125, .9], fill: 1.0 },
  gullet:  { near: '#0d0d0a', far: '#5a3a16', glow: '#e08c30', key: '#ffcc90', keyP: 1.9, sky: '#8c8a72', gnd: '#6e4410', hemi: 1.1, rim: '#ffbe5a', fog: [27, 70, .88], fill: .7 },
  church:  { near: '#160e0c', far: '#664018', glow: '#ffb648', key: '#ffdcaa', keyP: 2.1, sky: '#90a4a2', gnd: '#6a4816', hemi: 1.05, rim: '#ffd680', fog: [28, 140, .88], fill: 1.0 },
  passage: { near: '#0c0b09', far: '#4c3012', glow: '#c87c28', key: '#ffc88a', keyP: 1.7, sky: '#8a8068', gnd: '#6e460e', hemi: 1.1, rim: '#ffba54', fog: [27, 60, .88], fill: .5 },
  rising:  { near: '#140d0a', far: '#5a3512', glow: '#ffac3e', key: '#ffd8a0', keyP: 2.1, sky: '#8a9b94', gnd: '#745010', hemi: 1.15, rim: '#ffc968', fog: [28, 105, .9], fill: .9 },
  vista:   { near: '#17100c', far: '#72491c', glow: '#ffc25c', key: '#ffe2b4', keyP: 2.0, sky: '#98aaa6', gnd: '#6e5018', hemi: 1.05, rim: '#ffdc90', fog: [44, 230, .88], fill: 1.1 },
  throat:  { near: '#16060a', far: '#5c1a16', glow: '#ff6a2a', key: '#ffa070', keyP: 2.2, sky: '#a45a50', gnd: '#4a120c', hemi: 1.2, rim: '#ff7a50', fog: [27, 80, .9], fill: .7 },
  lake:    { near: '#140d0a', far: '#583412', glow: '#ffb444', key: '#ffd4a0', keyP: 1.9, sky: '#84908a', gnd: '#5e4210', hemi: 1.1, rim: '#ffc66c', fog: [28, 115, .88], fill: .8 },
};
for (const k in AIR) for (const c of ['near', 'far', 'glow', 'key', 'sky', 'gnd', 'rim']) { AIR[k][c] = new THREE.Color(AIR[k][c]); AIR[k][c].g *= .93; }   // sulphur, never lime
MOODS.gut = { sky: 'sky_gut', near: '#150e0b', far: '#643c16', glow: '#ffb244', key: '#ffe0ae', keyP: 2.3, hemi: ['#8fa39c', '#6e4c12'], hemiP: 1.15, rim: '#ffd27a', rain: 0, wet: .55, fog: [28, 135, .9], expo: 1.3, inside: true };

// Painted for this level: stomach wall, corroded steel, church stone, wet planks. The
// flesh is dyed a little warmer than it was painted: green belongs to somebody else.
const DYE = { gut: [1.32, .95, .66], stone: [1, .96, .84] };
const K = k => k, HU = k => DYE[k], O = (k, o = {}) => ({ hue: HU(k), ...o });
// One of the whole pictures: a billboard, a clock, the side of a streetcar.
const poster = (m, k, w, h, d, o = {}) => { const [u0, v0, u1, v1] = SALVAGE[k]; m.poly('salvage', [[-w / 2, 0, d], [w / 2, 0, d], [w / 2, h, d], [-w / 2, h, d]], { uv: [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], ...o }); };

// Everything at once, but only while it loads. In the pause menu time stands still too.
const loading = (H, dt) => dt > 0 ? !(H.began = true) : !H.began;
THEMES.gut = H => {
  H.wade = []; H.bulbs = []; H.mats = drown(H.mats); H.paved = H.group.children.slice(0, H.path.faces.length);   // what route() laid, a group to a face
  H.far = H.path.faces.map(() => []); H.lamps = H.lights.map(([x, y, d]) => ({ x, y, d, c: WARM, p: 11, r: 8, soft: 4 })); H.sets = H.path.faces.map(() => []); H.stages = H.path.faces.map((f, i) => stage(H, i));
  vault(H); H.stages.forEach(S => SETS[S.set]?.(H, S));
  pillars(H); H.stages.forEach((S, i) => { const l = (H.slick || []).filter(q => H.path.face((q[0] + q[1]) / 2).i === i); if (l.length) { const x = S.f.x0; (S.set === 'passage' ? H.far : H.sets)[i].push(running(H, S, l.map(([a, b, lo, hi, at]) => [a - x, b - x, lo, hi, (u, y) => { const [c, d] = at(u + x, y); return [c - x, d]; }, S.set === 'passage' ? 1.05 : 0]))); } }); H.slick = null; floats(H); trams(H); lost(H); squeezes(H); acid(H);
  beacon(H); lights(H); air(H); H.live.push((run, t, dt) => tend(H, run, t, dt));
};

// ---------------------------------------------------------------- the cave itself
// What closes it in is the wall (vault.js). In front of that, stage by stage:
// Far things, all of them black and all of them real: haze does the rest. They show
// only from their own stage: round a corner, one stage's distance is another's foreground.
const off = (H, S, g) => { H.far[S.i].push(g); return g; };
const dark = (S, uvk = .5) => S.mesh(uvk);

// The lighthouse: the very one the Tenant puts on in the end (see view/bosses/tenant.js),
// here still whole and two and a half times as large as what it tears off.
const TALL = 27;
function lighthouse(H, S, x, y, d, s = 1, lean = 0) {
  const g = S.part(m => { const h = 22, R = z => lerp(5, 3.15, z / h), C = [1.1, 1.04, .86], E = [1.25, .56, .42];
    m.lathe(K('stone'), [[9.5, -9], [8.6, -3], [6.4, -.4], [5, .3]], 13, { axis: 'y', ...O('stone', { tint: .7 }), shade: (a, c) => c % 2 ? 1 : .7 });
    for (let i = 0; i < 5; i++) { const a = h * i / 5, b = h * (i + 1) / 5; m.lathe(i % 2 ? 'painted' : 'enamel', [[R(a), a], [R(b), b]], 26, { axis: 'y', hue: i % 2 ? E : C, tint: .9 }); }
    for (const [a, z] of [[.5, 8], [-.35, 12], [.4, 16.4]]) { const q = R(z); m.at(Math.sin(a) * q, z, Math.cos(a) * q, 0, 1, a); m.box('dark', -.6, -.9, -.3, .6, .9, .14, .08); } m.at(0, 0, 0);
    m.lathe('dark', [[3.1, h - 1.2], [4.7, h - .1], [4.8, h + .35], [3.1, h + .36]], 24, { axis: 'y' }); m.lathe('enamel', [[4.82, h - .05], [4.86, h + .32]], 24, { axis: 'y', hue: C });
    for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, c = Math.cos(a) * 4.6, e = Math.sin(a) * 4.6; m.tube('dark', [[c, h + .2, e], [c, h + 2.1, e]], .07, 4); } for (const z of [1.2, 2.1]) m.tube('dark', Array.from({ length: 25 }, (_, i) => { const a = i / 24 * 6.283; return [Math.cos(a) * 4.6, h + z, Math.sin(a) * 4.6]; }), .07, 4);
    for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * 6.283; m.tube('dark', [[Math.cos(a) * 2.95, h + .2, Math.sin(a) * 2.95], [Math.cos(a) * 2.95, h + 6.5, Math.sin(a) * 2.95]], .14, 5); }
    m.lathe('painted', [[3.6, h + 6.4], [3.8, h + 6.8], [3, h + 8.1], [1.55, h + 9.2], [.5, h + 9.8], [.45, h + 10.3], [0, h + 10.5]], 20, { axis: 'y', hue: E }); m.lathe('dark', [[.27, h + 10.3], [.54, h + 10.9], [.27, h + 11.5], [.06, h + 11.7], [.05, h + 14.6]], 8, { axis: 'y' });
  }, x, y, d);
  g.scale.setScalar(s); g.rotation.z = lean; off(H, S, g.parent); return g;
}
// The church: tower, broken spire, a nave going under.
function spire(H, S, x, y, d, s = 1, lean = 0) {
  const g = S.part(church, x, y, d);
  g.scale.setScalar(s); g.rotation.z = lean; off(H, S, g.parent); return g;
}
// The ferry, seen from far enough away to be taken for scenery.
function ferry(H, S, x, y, d, s = 1, lean = 0) {
  const g = S.part(m => { const k = K('hulk'), q = O('hulk', { tint: .7 });
    m.plate(k, [[-13, 0], [-11, -3.4], [11, -3.4], [15, 1.4], [-13.4, 1.4]], -3, 3, .3, q); m.box(k, -11.4, 1.4, -2.6, 9.6, 4.4, 2.6, .15, q); m.box(k, -9.6, 4.6, -2.2, 6.4, 7.2, 2.2, .15, q); m.box(k, 1.6, 7.3, -1.8, 6, 9.6, 1.8, .15, q);
    for (let i = 0; i < 9; i++) m.box('dark', -10.4 + i * 2.2, 2.2, 2.5, -9 + i * 2.2, 3.6, 2.72, .06); for (let i = 0; i < 6; i++) m.box('dark', -8.6 + i * 1.6, 5.3, 2.1, -7.6 + i * 1.6, 6.4, 2.3, .06);
    m.lathe(k, [[1.3, 7], [1.2, 12.4], [1.36, 12.5], [1.36, 13]], 12, { axis: 'y', ...q }); m.tube('dark', [[4, 9.6, 0], [4, 14.4, 0]], .08, 4); m.tube('dark', [[14.4, 1.4, 0], [14, 6, 0], [4, 14, 0]], .04, 3);
  }, x, y, d);
  g.scale.setScalar(s); g.rotation.z = lean; off(H, S, g.parent); return g;
}
// A billboard on its legs: a flat black page in the haze.
function sign(H, S, key, x, y, d, a = 0, s = 1.1, hung = false) {
  const m = S.mesh(), w = 10 * s, h = 5 * s, foot = Math.min(-14, H.level.faces[S.i].acid - y - 3);   // it stands in the acid, however high it is
  m.at(x, y, d, a); m.box(K('planks'), -w / 2 - .25, -.25, -.5, w / 2 + .25, h + .25, -.06, .08, { tint: .8 }); poster(m, key, w, h, 0, { tint: 1.7 }); m.box(K('planks'), -w / 2 - .4, -.55, -.3, w / 2 + .4, -.32, 1, .04, { tint: 1.1 });
  if (hung) for (const e of [-.42, .42]) m.tube('dark', [[e * w, h, -.2], [e * w * .9, h + 40, -5]], .07, 5); else for (const e of [-.4, 0, .4]) { m.tube('dark', [[e * w, h, -.5], [e * w, foot, -.7]], .2, 6); m.tube('dark', [[e * w, h * .5, -.6], [e * w + .3, foot, -4.6]], .12, 5); }
  for (const e of [-.3, .3]) { m.tube('dark', [[e * w, -.4, .2], [e * w, -.5, 1.7]], .05, 4); m.box('dark', e * w - .4, -.62, 1.5, e * w + .4, -.36, 1.9, .05); if (e < 0 || key === 'see') m.lamp(e * w, -.35, 1.72, .5, .06, WARM, 4); }
  m.at(); S.add(m); H.lamps.push({ x: S.f.x0 + x - w * .3, y: y + 1, w: S.world(x - w * .3, y + 1.2, d + 3), c: [1, .74, .36], p: 24, r: 13, soft: 2 });
}
// Streets of the drowned town, and the lamps along the promenade. eave: how far out of the acid.
function street(H, S, list) { const y = H.level.faces[S.i].acid, m = S.mesh(); for (const [x, d, w, eave, o] of list) { const q = house(m, x, d, w, y, eave, o); if (eave > -.2) H.wade.push([S, ...q]); } return off(H, S, S.add(m, { cast: false })); }
function lamps(H, S, posts) { const y = H.level.faces[S.i].acid, m = S.mesh(); promenade(m, posts, y, H, S); for (const [x, d] of posts) { H.wade.push([S, x, d, .3, .3]); H.lamps.push({ x: S.f.x0 + x, y: y + 3, w: S.world(x, y + 4, d + 1.4), c: [1, .66, .28], p: 26, r: 14, soft: 3 }); } off(H, S, S.add(m, { cast: false })); }
function tower(H, S, x, d, h, lean = 0) { const m = S.mesh(); H.wade.push([S, ...clock(m, x, d, H.level.faces[S.i].acid, h, { lean })]); off(H, S, S.add(m, { cast: false })); }
function rides(H, S, x, d, up, R) { const m = S.mesh(); wheel(m, x, d, H.level.faces[S.i].acid + up, R); off(H, S, S.add(m, { cast: false })); }
function board(S, m, x, y, d, w = 10, h = 5, a = 0) {
  const foot = Math.min(-12, S.y0 - y - 9); m.at(x, y, d, a); const q = O('hulk', { tint: .75 }); m.box(K('hulk'), -w / 2, 0, -.3, w / 2, h, .25, .1, q); m.box('dark', -w / 2 - .2, -.3, -.2, w / 2 + .2, .05, .7, .05);
  for (const e of [-.36, 0, .36]) { m.tube('dark', [[e * w, h * .8, -.3], [e * w, foot, -.5]], .16, 5); m.tube('dark', [[e * w, h * .3, -.3], [e * w + .2, foot, -4]], .1, 4); } m.at();
}
const pole = (m, x, y, d, h, a = 0) => { m.at(x, y, d, a); m.tube('dark', [[0, -10, 0], [0, h, 0]], .14, 5); m.tube('dark', [[-1.6, h - .8, 0], [1.6, h - .8, 0]], .09, 4); m.tube('dark', [[-1.1, h - 1.9, 0], [1.1, h - 1.9, 0]], .08, 4); m.at(); };

// A place in the haze where the light comes from.
function halo(H, S, x, y, d, R, k) {
  const g = new THREE.Mesh(new THREE.PlaneGeometry(R * 2, R * 2), new THREE.ShaderMaterial({ uniforms: { uTm: U.time, glow: U.fogGlow, k: { value: k } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 v; void main(){ v = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec2 v; uniform float uTm, k; uniform vec3 glow; void main(){ float r = length(v * vec2(1., 1.1)), a = atan(v.y, v.x), ray = .75 + .25 * sin(a * 7. + sin(a * 3. + uTm * .1) * 2. + uTm * .07); gl_FragColor = vec4(glow * k * pow(max(0., 1. - r), 1.8) * ray * (.93 + .07 * sin(uTm * 5.)), 1.); }' }));
  S.P.mitre(x, y, d, g.position); g.rotation.y = S.th; g.renderOrder = -8; H.group.add(g); H.sets[S.i].push(g); if (S.set === 'lake') H.live.push((run, t, dt, cam) => { g.material.uniforms.k.value = k * smooth(17, 9, cam.look.y - y); });   // from high above it would lie on the water like a star
  return off(H, S, g);
}
// Flesh columns: folds hanging from the roof into the acid, a long way apart.
function column(H, S, x, d, r, y0, y1, o = {}) {
  const s = (x * 7.7 + d) % 6, n = Math.max(8, Math.ceil((y1 - y0) / 1.7)), N = 40, m = S.mesh(.7), mid = o.waist ?? y0 + (y1 - y0) * .42, rope = (a, y) => Math.abs(Math.sin(a * 3.5 + .9 * Math.sin(y * .07 + s) + y * .035));
  const rows = Array.from({ length: n + 1 }, (_, i) => { const u = i / n, y = lerp(y0, y1, u), v = Math.abs(y - mid) / (y > mid ? y1 - mid : mid - y0), R = r * (o.tip ? Math.sqrt(Math.max(.004, 1 - u ** 14)) : 1) * (.42 + .85 * v ** 2.1 + .05 * Math.sin(y * .31 + s)); return Array.from({ length: N + 1 }, (_, c) => { const a = c / N * 6.2832, q = R * (.84 + .24 * rope(a, y) ** .7); return [Math.cos(a) * q, y, -Math.sin(a) * q]; }); });
  m.at(x, 0, d); m.grid(K('gut'), rows, { wrap: true, ...O('gut'), shade: (j, c) => (o.tint ?? 1.15) * (.4 + .75 * rope(c / N * 6.2832, lerp(y0, y1, j / n))), uv: (j, c) => [c / N * 3, lerp(y0, y1, j / n) / 11] }); m.at(); off(H, S, S.add(m, { cast: false }));
  H.wade.push([S, x, d, r * .62, r * .62]);
}
// And folds that hang from so high up that you never see where: they swell, and end in a drop.
//   [x, depth, radius, tip, how far up]
function hang(H, S, list, tint = 1.05) {
  const m = S.mesh(.7), N = 26; for (const [x, d, r, tip, top] of list) { const s = (x * 3.7 + d) % 6, n = Math.ceil((top - tip) / 1.5) + 4, Y = i => tip + (top - tip) * (i / n) ** 1.25, rope = (a, y) => Math.abs(Math.sin(a * 3 + .8 * Math.sin(y * .09 + s) + y * .03)), sway = y => r * .5 * Math.sin((y - tip) * .07 + s);
    m.at(0, 0, 0); m.grid(K('gut'), Array.from({ length: n + 1 }, (_, i) => { const y = Y(i), v = y - tip, R = r * Math.sqrt(1 - Math.exp(-v / (r * 1.7))) * (1 + .12 * Math.sin(v * .5 + s)) + .02; return Array.from({ length: N + 1 }, (_, c) => { const a = c / N * 6.2832, q = R * (.8 + .28 * rope(a, y) ** .7); return [x + sway(y) + Math.cos(a) * q, y, d - Math.sin(a) * q]; }); }), { wrap: true, ...O('gut'), shade: (j, c) => tint * (1 + .9 * Math.exp(-(Y(j) - tip) / 2.6)) * (.4 + .75 * rope(c / N * 6.2832, Y(j))), uv: (j, c) => [c / N * 3, Y(j) / 11] }); }
  m.at(); return off(H, S, S.add(m, { cast: false }));
}
// A wall of it, some way behind the play plane, open where the light should come through.
function curtain(H, S, x0, x1, y0, y1, d, o = {}) {
  // Never past a corner that turns toward you: you'd see its edge from the next face.
  const F = H.level.faces; x0 = Math.max(x0, S.lo, S.i && F[S.i - 1].turn < 0 ? -1 : -99); x1 = Math.min(x1, S.hi, F[S.i].turn < 0 ? S.w + 1 : 1e3); if (x1 - x0 < 2) return;
  const s = o.seed ?? S.r.range(0, 9), fo = folds(s, o.w || 3.4, o.amp || 1.3, 9), cr = crease(s, o.w || 3.4), h = o.hole, k = K('gut');
  const sheet = (lo, hi, sag) => { const m = S.mesh(.8), nx = Math.ceil((x1 - x0) / 1), ny = Math.max(3, Math.ceil((y1 - y0) / 1.7)), rows = [], T = [];
    for (let j = 0; j <= ny; j++) { const row = [], t = []; for (let i = 0; i <= nx; i++) { const e = Math.max(0, 1 - Math.min(i, nx - i) * (x1 - x0) / nx / 3.4), q = i * 2 < nx ? 1 : -1, x9 = lerp(x0, x1, i / nx), a = lo(x9), b = hi(x9), y = lerp(a, b, j / ny), x = x9 + q * e * (.9 + .9 * Math.sin(y * .31 + s) + .5 * Math.sin(y * .83 + s * 3)), rim = sag > 0 ? smooth(.12, 0, j / ny) : sag < 0 ? smooth(.88, 1, j / ny) : 0; row.push([x, y, d + fo(x, y) - rim * 1.8 - 5 * e * e]); t.push(cr(x, y) * (o.tint ?? .9) * (1 + rim * .9) * (1 - .55 * e)); } rows.push(row); T.push(t); }
    m.grid(k, rows, { hue: HU('gut'), shade: (r, c) => T[r][c] }); off(H, S, S.add(m, { cast: false })); };
  if (!h) return sheet(() => y0, () => y1, 0);
  // Hung like a theatre's: an arch above, a sill below, tatters along both.
  const [cx, cy, rx, ry] = h, arc = x => ry * Math.sqrt(Math.max(0, 1 - ((x - cx) / rx) ** 2)), rag = x => (.7 * Math.sin(x * 1.9 + s) + .5 * Math.sin(x * 4.3 + s * 2)) * Math.min(1, arc(x) / 5);
  sheet(x => Math.min(y1 - .5, cy + arc(x) + rag(x)), o.torn ? x => Math.max(cy + arc(x) + rag(x) + .2, y1 + 2.6 * Math.sin(x * .31 + s) + 1.7 * Math.sin(x * .83 + s * 2) + .7 * Math.sin(x * 2.3) - (o.flank ? (y1 - cy) * smooth(x0 + o.flank, x0, x + .8 * Math.sin(x * 1.7)) : 0)) : () => y1, 1); sheet(() => y0, x => Math.max(y0 + .5, cy - arc(x) + rag(x + 7) * .6), -1);
}
// The titan's own plumbing, long grown over: copper ribs coming out of the flesh and going
// back in, a riveted seam, a valve nobody has turned for years, a ladder with rungs missing.
function works(H, S, x0, x1, y0, y1, d, o = {}) {
  const r = new Rng(x0 * 13 + y0 * 7 + 5 | 0), m = S.mesh(), w = x1 - x0, h = y1 - y0, bulge = u => d - .9 + 1.7 * Math.pow(Math.abs(Math.sin(u * 5.2 + x0)), .6), cu = [.95, .92, .66], brass = [.62, .66, .5];
  for (let i = 0; i < (o.ribs ?? 3); i++) { const x = lerp(x0 + 1.5, x1 - 1.5, (i + .5 + r.range(-.2, .2)) / (o.ribs ?? 3)), n = Math.max(5, Math.ceil(h / 2.4)); m.tube('bronze', Array.from({ length: n + 1 }, (_, k) => [x + Math.sin(k * .8 + i) * .35, lerp(y0, y1, k / n), bulge(k / n + i * .3)]), .3, 9, { tint: 1.5, hue: cu }); for (let k = 1; k < n; k += 2) { m.at(x + Math.sin(k * .8 + i) * .35, lerp(y0, y1, k / n), bulge(k / n + i * .3)); m.box('plate_dark', -.6, -.36, -.5, .6, .36, .42, .1, { tint: 1.7 }); for (const s of [-.4, .4]) m.bolt(s, 0, .42, .1); m.at(); } }
  if (o.seam !== false) { const y = y0 + h * r.range(.3, .7), a = r.range(-.12, .12); m.at((x0 + x1) / 2, y, d + 1.1, a); m.box('corroded', -w * .42, -.55, -.5, w * .42, .55, .06, .1, { tint: 1.3, hue: [1, .92, .7] }); for (let x = -w * .4; x < w * .4; x += .7) for (const z of [-.36, .36]) m.bolt(x, z, .06, .09); m.at(); }
  if (o.valve !== false) { const x = lerp(x0, x1, r.range(.3, .7)), y = y0 + h * r.range(.2, .85); m.at(x, y, d + 1.4); m.lathe('bronze', [[.5, -1.6], [.5, 0], [.34, .1], [.34, .5]], 12, { tint: 1.2, hue: cu }); m.lathe('bronze', Array.from({ length: 9 }, (_, i) => { const a = i / 8 * 6.283; return [1.15 + Math.cos(a) * .13, .5 + Math.sin(a) * .13]; }), 26, { tint: 1.6, hue: brass }); for (let i = 0; i < 3; i++) { m.at(x, y, d + 1.9, i * 1.047 + .3); m.box('bronze', -1.1, -.09, -.08, 1.1, .09, .08, .03, { tint: 1.4, hue: brass }); } m.at(); }
  if (o.ladder !== undefined) { const x = o.ladder; for (const s of [-.42, .42]) m.tube('bronze', Array.from({ length: 9 }, (_, k) => [x + s, lerp(y0, y1, k / 8), d + 1.5 - .7 * Math.pow(Math.abs(Math.sin(k * 1.3)), 3)]), .06, 5, { tint: 1.7 }); for (let y = y0 + .4; y < y1; y += .55) if (r.chance(.72)) m.tube('bronze', [[x - .42, y, d + 1.45], [x + .42, y + (r.chance(.15) ? .2 : 0), d + 1.45]], .045, 4, { tint: 1.7 }); }
  return S.add(m, { cast: false });
}
// Bodies of flesh beside a passage, cut open where you look in.
function mass(H, m, b) {
  let { x0, y0, x1, y1 } = b; for (const q of H.path.bends) { if (q.x > x0 && q.x < x0 + .6) x0 = q.x + .04; if (q.x < x1 && q.x > x1 - .6) x1 = q.x - .04; }   // deep things fold up if they straddle a bend
  const T = H.run.T, passage = H.level.faces[H.path.face((x0 + x1) / 2).i].set === 'passage', s = (x0 * .37 + y0 * .11) % 7, fo = folds(s, 2.7, .9, 5.2), cr = crease(s, 2.7), h = O('gut').hue, k = K('gut'), top = y1, d0 = -10, first = passage && b.look === 'flesh' && !T.solid(x0 - .4, y0 + 1);
  const hangs = !T.solid((x0 + x1) / 2, y0 - .3), hem = d => .1 + (.9 + .5 * Math.sin(d * .31 + s * 2)) * Math.abs(Math.sin(d * .62 + s)) ** .55 * smooth(.9, -1.6, d);   // round a corner you look along its side: that ends in folds as well
  m.at(); const cut = (y, f) => { for (let a = y0; a < top; a += 16) f(a, Math.min(top, a + 16)); };
  cut(y0, (a, e) => skin(m, k, x0, x1, a, e, (x, y) => { const q = Math.min(x - x0, x1 - x, y - y0, top - y); return .9 + (q < .05 ? -.2 : fo(x, y) * .8); }, { sx: .9, sy: 1.1, tint: (x, y) => cr(x, y) * (first ? lerp(.22, 1, smooth(0, 3, x - x0)) : 1) * lerp(1.35, passage ? .16 : .42, smooth(.4, passage ? 2.6 : 5, Math.min(T.solid(x0 - .4, y) ? 99 : x - x0, T.solid(x1 + .4, y) ? 99 : x1 - x, T.solid(x, y0 - .4) ? 99 : y - y0, T.solid(x, y1 + .4) ? 99 : y1 - y))), hue: h }));
  const side = (x, s2, to = top) => cut(y0, (a, e) => { if (a >= to) return; e = Math.min(e, to); const M9 = hangs && a === y0 ? 26 : 7, n = Math.max(2, Math.ceil((e - a) / .9)), rows = Array.from({ length: n + 1 }, (_, j) => Array.from({ length: M9 + 1 }, (_, i) => { const d = lerp(.75, d0, i / M9), y = lerp(a, e, j / n) - (hangs && a === y0 && !j ? hem(d) : 0), far = smooth(-1.6, -9, d); return [x - s2 * ((.02 + .3 * Math.pow(Math.abs(Math.sin(y * 1.15 + Math.sin(d * .5) * .6)), 2)) * (i ? 1 : .2) + far * Math.max(.12, (x1 - x0) * .34 + .8 * Math.sin(y * .37 + d * .4))), y, d]; })); m.grid(k, s2 > 0 ? rows : rows.map(r => [...r].reverse()), { hue: h, uv: (r, c, f) => [f[2] / 11, f[1] / 11], shade: (r, c) => lerp(1.25, .35, (s2 > 0 ? c : M9 - c) / M9) }); });
  const mid = (y0 + Math.min(y1, y0 + 40)) / 2, open = (e, s2) => { if (!T.solid(e + s2 * .3, mid)) return y1; let y = y0 + .2; while (y < y1 && !T.solid(e + s2 * .3, y)) y += .25; return y - y0 > 1.5 ? y : 0; }, oa = open(x0, -1), ob = open(x1, 1);   // a niche beside it is open for its lowest few metres only
  if (oa) side(x0, -1, oa); if (ob) side(x1, 1, ob);
  // What's wet is no ground, and no grip either. A wall you slide off has acid running down it, all the way (see running, sea.js).
  if (b.slick) (H.slick ||= []).push([x0, x1, y0, top, (x, y) => [x, 1 + fo(x, y) * .8 + (x - x0 < .05 || x1 - x < .05 ? -.2 : .05)]]);
  const flat = (y, s2) => { const n = Math.max(2, Math.ceil((x1 - x0) / .9)), rows = Array.from({ length: 6 }, (_, j) => Array.from({ length: n + 1 }, (_, i) => { const x = lerp(x0, x1, i / n), d = lerp(1.05, -7, j / 5); return [x, y - s2 * (.01 + (j ? .16 * Math.pow(Math.abs(Math.sin(x * 1.1 + d * .4)), 2) : .02)), d]; })); m.grid(k, s2 > 0 ? rows : [...rows].reverse(), { hue: h, uv: (r, c, f) => [f[0] / 11, f[2] / 11], shade: r => lerp(1.3, .35, (s2 > 0 ? r : 5 - r) / 5) }); };
  if (!T.solid((x0 + x1) / 2, y1 + .3)) { flat(y1, 1); lip(m, [x0, x1], () => y1, 1.06); } if (!T.solid((x0 + x1) / 2, y0 - .3)) { flat(y0, -1); if (b.look !== 'wall') return; const n = 14, c = (x0 + x1) / 2, w = (x1 - x0) / 2, L = Math.min(1.5, w * .9); m.grid(k, Array.from({ length: 7 }, (_, j) => { const u = 1 - j / 6, R = Math.sqrt(Math.max(0, 1 - u * u)); return Array.from({ length: n + 1 }, (_, i) => { const a = i / n * Math.PI; return [c - Math.cos(a) * w * (.12 + .88 * R), y0 - L * u, -.4 + Math.sin(a) * 1.35 * R - 1.2 * u]; }); }), { hue: h, shade: (j, i) => (.5 + .8 * j / 6) * (.6 + .5 * Math.sin(i / n * Math.PI)) }); }   // it hangs: so it ends in a drop
}

// ---------------------------------------------------------------- what you touch
// The edge you can stand on is pale in here too.
// Against a sky this bright a painted edge goes grey, so this one carries its own light, a little worn.
const EDGE = [1.02, .93, .7], worn = x => .8 + .2 * Math.sin(x * 2.3) * Math.sin(x * .7 + 1);
function lip(m, xs, y, d) { for (let i = 0; i < xs.length - 1; i++) { const a = xs[i], b = xs[i + 1];
  m.poly('trim', [[a, y(a) - .16, d], [b, y(b) - .16, d], [b, y(b) + .005, d - .22], [a, y(a) + .005, d - .22]], { uv: [[a / 3, .93], [b / 3, .93], [b / 3, 1], [a / 3, 1]], tint: 2.6, hue: [1.12, 1.06, .8] });
  m.poly('glow', [[a, y(a) - .15, d + .02], [b, y(b) - .15, d + .02], [b, y(b) - .01, d + .02], [a, y(a) - .01, d + .02]], { hue: EDGE, shade: [worn(a) * .7, worn(b) * .7, worn(b), worn(a)] }); } }
const edge = (m, x0, x1, y = 0, d = 1.42) => lip(m, Array.from({ length: 7 }, (_, i) => lerp(x0, x1, i / 6)), () => y, d);
function slab(H, m, f, k, th, deep, back, o = {}) {
  const wide = f.x1 - f.x0, y = x => lerp(f.y0, f.y1, (x - f.x0) / wide), xs = H.cuts(f.x0, f.x1, 2.2), h = O(k).hue, q = K(k);
  for (let i = 0; i < xs.length - 1; i++) { const a = xs[i], b = xs[i + 1], ya = y(a), yb = y(b), t = o.rough ? th * (1 + .25 * Math.sin(a * 3.1)) : th, t2 = o.rough ? th * (1 + .25 * Math.sin(b * 3.1)) : th;
    m.poly(q, [[a, ya, deep - .1], [b, yb, deep - .1], [b, yb, back], [a, ya, back]], { shade: [2.3, 2.3, 1.05, 1.05], hue: (h || [1, 1, 1]).map((v, n) => v * [1.06, 1.02, .98][n]) });
    if (o.trim) { const u = z => z / 6 + f.y0 * .137; m.poly('trim_wreck', [[a, ya - t, deep - .1], [b, yb - t2, deep - .1], [b, yb - .08, deep], [a, ya - .08, deep]], { uv: [[u(a), .03], [u(b), .03], [u(b), .93], [u(a), .93]], tint: o.tint ?? 1.2 }); }
    else m.poly(q, [[a, ya - t, deep - .14], [b, yb - t2, deep - .14], [b, yb - .1, deep], [a, ya - .1, deep]], { tint: o.tint ?? 1.05, hue: h });
    m.poly(q, [[a, ya - t, back], [b, yb - t2, back], [b, yb - t2, deep - .14], [a, ya - t, deep - .14]], { shade: [.2, .2, .7, .7], hue: h }); }
  lip(m, xs, y, deep);
  for (const [x, s] of [[f.x0, -1], [f.x1, 1]]) { const yy = y(x), z = [[x, yy - th, back], [x, yy - th, deep - .1], [x, yy, deep - .1], [x, yy, back]]; m.poly(q, s < 0 ? z : z.reverse(), { hue: h, shade: s < 0 ? [.4, 1, 1, .4] : [.4, 1, 1, .4] }); }
  return { y, xs, wide };
}
// Where one kind of floor goes on as another at the same height, wood as steel or stone, somebody has
// bolted an iron strap across the joint: it's been put together, and it's meant to look it.
function joint(H, m, f) {
  if (f.pillar || f.slab !== undefined) return; const y = f.y0; let x = f.x0;
  if (!H.run.T.floors.some(q => q.id !== f.id && !q.mv && !q.loose && !q.pillar && q.look !== f.look && q.look !== 'none' && q.x0 < x - .3 && q.x1 > x - .05 && Math.abs(lerp(q.y0, q.y1, (x - q.x0) / (q.x1 - q.x0)) - y) < .06)) return;
  for (const b of H.path.bends) if (Math.abs(b.x - x) < .5) x = b.x + (x < b.x ? -.5 : .5);
  m.at(x, y, 0); m.box('plate_dark', -.36, -.03, -3.3, .36, .035, 1.36, .03, { tint: 1.5 }); m.box('plate_dark', -.36, -.62, 1.3, .36, -.17, 1.54, .04, { tint: 1.7 }); for (const s of [-1, 1]) { m.bolt(s * .2, -.3, 1.54, .06); m.bolt(s * .2, -.49, 1.54, .06); } m.at();
}
// A band of stone or wood along the front, round every bend with the floor it belongs to.
function band(H, m, k, x0, x1, y, lo, hi, d0, d1, o) { const xs = H.cuts(x0, x1, 2.4); for (let i = 0; i < xs.length - 1; i++) { const a = xs[i], b = xs[i + 1], ya = y(a), yb = y(b); m.poly(k, [[a, ya + lo, d1], [b, yb + lo, d1], [b, yb + hi, d1], [a, ya + hi, d1]], o); m.poly(k, [[a, ya + hi, d1], [b, yb + hi, d1], [b, yb + hi, d0], [a, ya + hi, d0]], o); m.poly(k, [[a, ya + lo, d0], [b, yb + lo, d0], [b, yb + lo, d1], [a, ya + lo, d1]], { ...o, tint: (o.tint || 1) * .4 }); } }
// Flesh to stand on: a shelf of it, not a board. Its front hangs down in folds, and it's rounded off at both ends.
function shelf(H, m, f, deep, back, hang, o = {}) {
  const y = x => lerp(f.y0, f.y1, (x - f.x0) / (f.x1 - f.x0)), xs = H.cuts(f.x0, f.x1, .42), h = O('gut').hue, k = K('gut'), T = o.tint ?? 1.2, s = f.x0 * .7, end = x => smooth(0, Math.min(1.5, (f.x1 - f.x0) * .28), Math.min(x - f.x0, f.x1 - x)), rope = x => Math.abs(Math.sin(x * 1.05 + s + .5 * Math.sin(x * .6))) ** .7, fall = x => hang * (.30 + .70 * end(x)) * (.55 + .62 * rope(x));
  const V = [0, .14, .34, .58, .8, .94, 1], front = V.map(v => xs.map(x => { const drop = fall(x) * v; return [x, y(x) - .015 - drop, deep - .03 + (.05 + .34 * rope(x)) * Math.sin(Math.min(1, v * 1.25) * Math.PI) * end(x) * smooth(.17, .6, drop) - .81 * Math.max(0, v - .72) / .28]; }));   // the bright edge stays in front of it
  m.grid(k, [...front].reverse(), { hue: h, uv: (r, c, q) => [q[0] / 9, q[1] / 9 + q[2] / 14], shade: (r, c) => T * [1.5, 1.35, 1.05, .82, .6, .42, .22][V.length - 1 - r] * (.45 + .75 * rope(xs[c])) });
  m.grid(k, Array.from({ length: 7 }, (_, j) => { const u = j / 6, d = lerp(deep - .02, back, u); return xs.map(x => [x, y(x) - (j ? .10 * Math.abs(Math.sin(x * .9 + d * .8 + s)) * Math.min(1, u * 5) : 0), d]); }), { hue: h, uv: (r, c, q) => [q[0] / 10, q[2] / 10], shade: r => T * lerp(1.75, .55, r / 6) });
  lip(m, xs, y, deep); return { y };
}
THEMES.gut.walk = function (m, f) {
  this.mats = drown(this.mats);   // the hull asks for floors before it asks for the theme
  const H = this; joint(H, m, f);
  const look = f.look, wide = f.x1 - f.x0, c = (f.x0 + f.x1) / 2, seed = Math.floor(f.x0 * 7 + f.y0 * 13), r = new Rng(seed + 3);
  if (look === 'ring') { // the chandelier: an iron hoop on a chain, candles long gone
    m.at(c, f.y0, 0); m.box('bronze', -wide / 2, -.3, -2.6, wide / 2, 0, 1.3, .08, { top: 'deck', tint: .8 }); edge(m, -wide / 2, wide / 2, 0, 1.34);
    for (let i = 0; i < 9; i++) { const x = lerp(-wide / 2 + .3, wide / 2 - .3, i / 8); m.lathe('bronze', [[.05, -1.1], [.2, -.7], [.1, -.35]], 7, { axis: 'y', tint: 1 }); m.tube('bronze', [[x, -.3, 1.1], [x, -.75, 1.3], [x, -.55, 1.55]], .05, 4); m.box('bone', x - .09, -.55, 1.46, x + .09, -.15, 1.64, .02, { tint: 1.1 }); }
    for (const s of [-1, 1]) m.tube('dark', [[s * wide * .42, 0, -.6], [0, 6, -.6]], .07, 5); m.tube('dark', [[0, 6, -.6], [0, 24, -.6]], .09, 5); m.at(); return;
  }
  if (look === 'stone') { const { y } = slab(H, m, f, 'stone', .85, 1.35, -3.6, { tint: 1.25 }), n = Math.max(1, Math.round(wide / 4));
    band(H, m, K('stone'), f.x0 - .06, f.x1 + .06, y, -.42, -.16, 1.2, 1.5, O('stone', { tint: 1.5 }));
    const S9 = H.level.faces[H.path.face(c).i], glass = S9.set === 'church' && Math.hypot(c - H.path.faces[H.path.face(c).i].x0 - 23, f.y0 - 1.6 - S9.y0 - 21.5) < 9;
    if (glass) { for (const x of [f.x0 + .5, f.x1 - .5]) { m.tube('dark', [[x, y(x), -1.2], [x, y(x) + 5, -2.6], [x, y(x) + 17, -5.6]], .06, 5); m.at(x, y(x), 0); m.box('plate_dark', -.2, -.5, -1.4, .2, .05, -.95, .03, { tint: 1.4 }); m.at(); } return; }
    for (let i = 0; i < n; i++) { const x = lerp(f.x0, f.x1, (i + .5) / n); m.at(x, y(x) - .85, 0); m.plate(K('stone'), [[-.22, -1.9], [.22, -1.9], [.42, -1], [.9, 0], [-.9, 0], [-.42, -1]], -.75, .72, .1, O('stone', { tint: 1.1 })); m.at(); } return; }
  if (look === 'flesh') { shelf(H, m, f, 1.5, -6, 2.1); return; }
  if (f.slab !== undefined) { slab(H, m, f, 'stone', .7, 1.4, -4.2, { rough: true, tint: 1.1 }); m.at(c, f.y0, 0); for (let x = -wide / 2 + .5; x < wide / 2 - .4; x += 1.5) m.box('enamel', x, -.02, -1.55, x + .8, .012, -1.38, .005, { tint: .9 }); for (let k = 0; k < 4; k++) { const x = r.range(-wide / 2 + .4, wide / 2 - .4); m.tube('dark', [[x, -.4, 1.2], [x + r.range(-.3, .3), -1.1, 1.3], [x + r.range(-.5, .5), -r.range(1.5, 2.1), 1.1]], .035, 4); } m.at(); return; }
  const wood = look === 'planks', th = wood ? .34 : .62, { y } = slab(H, m, f, wood ? 'planks' : 'hulk', th, 1.4, -3.4, { tint: wood ? 1.3 : 1.5, trim: !wood });
  if (wood) { // Over the acid it stands on posts, and they go in. High above it there's nothing to stand on: short posts, and a beam slung under them from end to end.
    const at = []; for (let x = f.x0 + 1; x < f.x1 - .5; x += 3.2) { const l = r.range(2.5, 5.5), sea = y(x) - th - (H.level.pools?.[H.path.face(x).i]?.rest ?? 1e9), a = r.range(-.05, .05), wet = sea < 6.5; at.push({ x, l: wet ? Math.max(l, sea + 1.2) : 1.3, wet }); if (H.nearBend(x, .5)) continue; const q = at.at(-1);
      m.at(x, y(x) - th, 0, wet ? a : 0); m.box(K('planks'), -.17, -q.l, -1.9, .17, .05, -1.5, .04, O('planks', { tint: .8 })); m.box(K('planks'), -.13, wet ? -Math.max(q.l * .8, sea + .6) : -q.l, .3, .13, .05, .62, .04, O('planks', { tint: 1 })); m.at(); }
    for (let i = 0; i < at.length; i++) { const q = at[i], n = at[i + 1]; if (q.wet && (!n || n.wet)) continue; const up = x => [x, .05], lo = k => [k.x, k.l > 1.3 ? 1.3 : k.l], legs = [i ? null : [up(f.x0 + .1), lo(q)], n ? [lo(q), lo(n)] : [lo(q), up(f.x1 - .1)]];
      for (const g of legs) if (g) for (const [d, k] of [[-1.7, .8], [.46, 1]]) { const [[a, ha], [b, hb]] = g; m.tube(K('planks'), H.cuts(a, b, 3).map(x => [x, y(x) - th - lerp(ha, hb, (x - a) / (b - a || 1)), d]), .13, 4, O('planks', { tint: k })); } }
    return; }
  // Torn steel: angle iron along the front, a bent stay, a cable up to something you can't see.
  
  for (const s of [-1, 1]) { const x = s < 0 ? f.x0 + .3 : f.x1 - .3; if (H.nearBend(x, .5)) continue; m.at(x, y(x), 0); const shut = H.level.faces[H.path.face(x).i].set === 'gullet', up = shut ? 13 : 80;   // in the gullet into its wall, elsewhere up out of sight, and back, so that they don't cross every ledge above
    m.tube('dark', [[0, 0, -.9], [s * .12, 5 + r.range(0, 3), -1.5], [s * .3, shut ? 8 : 25, shut ? -7 : -5.5], [s * .5, up, shut ? -13 : -16]], .05, 4); m.tube('dark', [[0, -.4, 1], [s * -.5, -1.3, -.4], [s * -1, -1.25, -1.8], [s * -1.3, -.5, -2.9]], .08, 5); m.at(); }
  if (seed % 3 === 0) { const x = f.x0 + wide * .3; m.at(x, y(x) - .75, 1.35); m.box('dark', -.2, -.1, -.3, .2, .12, .02, .03); m.lamp(0, -.02, .03, .28, .1, WARM, 5); m.at(); H.lights.push([x, y(x) - 1, 1.6]); }
};
THEMES.gut.block = function (m, b) {
  const H = this, { x0, y0, x1, y1 } = b, w = x1 - x0, h = y1 - y0, c = (x0 + x1) / 2, r = H.rng;
  if (b.look === 'flesh') return;   // the passage's own: see way
  if (b.look === 'wall') return mass(H, m, b);
  if (b.look === 'wreck') { // half a car, a beam and a door, jammed across
    m.at(c, y0, 0); m.box(K('hulk'), -w / 2, .1, -4.4, w / 2, h, 1.2, .18, O('hulk', { tint: 1.5 })); m.box('dark', -w / 2 + .5, .35, 1.1, w / 2 - .5, h - .35, 1.3, .06); for (let i = 0; i < 4; i++) m.box(K('hulk'), lerp(-w / 2 + .6, w / 2 - .6, i / 4) + .1, .42, 1.2, lerp(-w / 2 + .6, w / 2 - .6, (i + 1) / 4) - .1, h - .42, 1.4, .05, O('hulk', { tint: 1.1 })); m.at(); lip(m, [x0, x1], () => y1, 1.24); return; }
  if (b.look === 'crust') { m.at(c, y0 + h / 2, 0); m.box('crust', -w / 2, -h / 2, -3, w / 2, h / 2, 1, .3, { hue: [1.7, 1.35, .35] }); for (let i = 0; i < w * 2; i++) { const R = r.range(.3, .7); m.at(c + r.range(-w / 2 + .3, w / 2 - .3), y0 + r.range(.2, h - .1), .9, r.range(-1, 1)); m.plate('crust', [[-R * .5, -R * .4], [R * .5, -R * .4], [R * .3, R], [-R * .1, R * 1.3], [-R * .6, R * .5]], 0, R * .8, .1, { hue: [2, 1.5, .35], tint: r.range(.8, 1.2) }); }
    if (b.lid) { const s2 = Math.floor(x0) % 2 ? 1 : -1, hx = c + s2 * (w / 2 - .5), lx = c - s2 * (w / 2 - .7); m.at();
      for (let i = 1; i < w / 1.5; i++) { const x = x0 + i * 1.5 + r.range(-.3, .3), z = r.range(-.35, .35); m.poly('dark', [[x - .05, y0 - .02, 1.16], [x + .09, y0 - .02, 1.16], [x + z + .16, y0 + h * .55, 1.2], [x + z - .1, y0 + h * .5, 1.2]], { tint: .2 }); m.poly('dark', [[x + z - .1, y0 + h * .5, 1.2], [x + z + .16, y0 + h * .55, 1.2], [x + z * .3 + .12, y1 + .02, 1.16], [x + z * .3 - .06, y1 + .02, 1.16]], { tint: .2 }); }
      m.tube('bronze', [[hx, y1 - .1, .3], [hx + .08, y1 + 2.4, -.9], [hx + .02, y1 + 13, -3.4]], .06, 5, {}); m.at(hx, y1, .3); m.box('bronze', -.2, -.05, -.2, .2, .2, .2, .05, { tint: 1.4 });
      m.at(lx, y0 - .02, 1.05); m.box('dark', -.24, -.34, -.16, .24, .06, .16, .05); m.lamp(0, -.14, .18, .3, .2, [1, .06, .03], 6); m.at(); H.lights.push([lx, y0 - .5, 1.6]); }
    m.at(); return; }
  Hull.prototype.block.call(H, m, b);
};

// ---------------------------------------------------------------- the stages
const SETS = {
  shore(H, S) {
    const w = S.w; curtain(H, S, -14, 9, S.y0 - 16, S.y0 + 27, -6.5, { seed: 1.3 }); gorge(H, S, 4, S.y0 + GULLET.mouth, true);
    works(H, S, 1, 8.6, S.y0 + 1, S.y0 + 26, -6.4, { ribs: 1 });
    let m = dark(S); pole(m, 38, 0, -13, 13, -.05); pole(m, 60, 0, -34, 15, .1); off(H, S, S.add(m, { cast: false }));
    sign(H, S, 'see', 27, 1.4, -8, .05);
    column(H, S, 22, -58, 6, -22, 60); column(H, S, 68, -40, 5, -22, 60);
    street(H, S, [[12.6, -19, 6, 3.4, { roof: 'step' }], [18.8, -20, 5, 1.6], [40.6, -21, 6.4, 1, { roof: 'long' }], [47.4, -19, 5.4, 4.2, { roof: 'gable', wall: 1, lit: .7 }], [53.2, -20, 5, 2, { roof: 'step', wall: 2 }], [59.6, -22, 7, 5.6, { roof: 'flat', wall: 1, lit: .5 }]]);
    street(H, S, [[11.4, -9, 6, -3.4, { lit: .8 }], [18.6, -8, 5.4, -4.6, { lit: .6 }], [25.4, -13, 6, -2.8, { lit: .7, roof: 'long' }], [33.4, -9, 6, -4.2, { lit: .8 }], [40.4, -11, 5.4, -3.2, { lit: .5, roof: 'step' }], [47.6, -9.5, 6.4, -4.4, { lit: .8 }], [55, -10, 6, -3.4, { lit: .7 }], [62, -8, 5.6, -4.6, { lit: .6 }], [15, -1, 5, -6.4, { lit: .7 }], [29.6, -2, 6, -6, { lit: .7 }], [44, -1, 6, -6.6, { lit: .8 }], [57, -2, 6, -6.4, { lit: .7 }]]);
    tower(H, S, 35, -34, 17, -.03); rides(H, S, 58, -50, 5, 15); spire(H, S, -2, S.y0 - 3, -52, 1.05, .04);
    lamps(H, S, [[11.2, -7.4, 5.4], [20, -7.4, 5], [36.8, -7.6, 5.2], [45.4, -7.8, 5.6], [54, -7.4, 5.8]]);
  },
  trams(H, S) {
    const w = S.w; hang(H, S, [[-7, -12, 4.4, S.y0 + 15, S.y0 + 90], [1.5, -15, 3, S.y0 + 31, S.y0 + 90], [9, -13, 3.6, S.y0 + 39, S.y0 + 96], [17, -17, 3.4, S.y0 + 45, S.y0 + 96], [26, -14, 4, S.y0 + 41, S.y0 + 96], [34.5, -16, 3, S.y0 + 47, S.y0 + 96], [43, -13, 4.2, S.y0 + 33, S.y0 + 96]]);
    let m = dark(S); for (let i = 0; i < 6; i++) { const y = S.y0 + 14 + i * 7; m.tube('dark', Array.from({ length: 13 }, (_, k) => [lerp(-40, w + 40, k / 12), y + 9 * (k / 6 - 1) ** 2 + (i % 2) * 2, -7 - i * 2]), .07, 4); } pole(m, 5, S.y0 - 2, -9, 24, .1); pole(m, 39, S.y0 - 2, -10, 20, -.08); off(H, S, S.add(m, { cast: false }));
    sign(H, S, 'stay', 8, S.y0 + 21.4, -8.4, -.07, 1.05, true); column(H, S, 38, -44, 5, S.y0 - 30, S.y1 + 50);
    street(H, S, [[7.4, -18, 6, 3, { roof: 'gable', wall: 1, lit: .6 }], [14, -20, 5.4, 6, { roof: 'step' }], [27.4, -19, 6, 2.2, { roof: 'long', lit: .7 }], [34, -21, 5.6, 5.4, { roof: 'step', wall: 2, lit: .6 }], [40.6, -18, 6, 3.4]]);
    street(H, S, [[6, -7, 5.6, -3.4, { lit: .7 }], [13, -8, 6, -4.4, { lit: .8 }], [20.4, -7, 5.4, -3.2, { lit: .6, roof: 'step' }], [27.6, -8, 6.4, -4.6, { lit: .8 }], [35, -7, 6, -3.6, { lit: .7 }], [17, 1, 6, -6.4, { lit: .8 }], [31, 1, 6, -6.6, { lit: .7 }]]);
    spire(H, S, 20.5, S.y0 - 5, -40, 1.25, -.035); lamps(H, S, [[4.4, -6.4, 5.2], [21, -6.2, 5.6], [36.4, -6.6, 5.2]]);
  },
  gullet(H, S) { tube(H, S, S.y0 - 16, S.y1 + 14, 3.4, 26.6); for (let i = 0; i < 4; i++) works(H, S, i % 2 ? 5.5 : 13, i % 2 ? 17 : 24.5, S.y0 + 1 + i * 11, S.y0 + 11.5 + i * 11, -9.4, { ribs: 2, valve: i % 2 > 0 }); },
  church(H, S) {
    const w = S.w, y0 = S.y0; let m = S.mesh();
    // Piers and pointed arches, black against the window.
    for (const x of [3, 12.6, 33.4, 43]) for (let y = y0 - 12; y < y0 + 44; y += 14) { m.at(x, y, -6); m.lathe(K('stone'), [[1.25, 0], [1.25, 14]], 10, { axis: 'y', ...O('stone', { tint: .8 }) }); for (const s of [-1, 1]) m.lathe(K('stone'), [[.4, 0], [.4, 14]], 8, { axis: 'y', ...O('stone', { tint: .8 }) }); m.lathe(K('stone'), [[1.3, 12.6], [1.75, 13.1], [1.75, 13.8], [1.3, 14]], 10, { axis: 'y', ...O('stone', { tint: 1 }) }); } m.at(); S.add(m, { cast: false });
    m = S.mesh(); for (const [a, b, y] of [[3, 12.6, y0 + 12], [33.4, 43, y0 + 12], [12.6, 33.4, y0 + 30], [3, 12.6, y0 + 32], [33.4, 43, y0 + 32]]) for (const s of [0, 1]) { const mid = (a + b) / 2, l = (b - a) / 2; m.tube(K('stone'), Array.from({ length: 9 }, (_, i) => { const u = i / 8, x = s ? b - l * u : a + l * u; return [x, y + l * 1.25 * Math.sin(u * 1.25) / Math.sin(1.25), -6.2]; }), .62, 7, O('stone', { tint: .9 })); } S.add(m, { cast: false });
    rose(H, S, 23, y0 + 21.5, -8.4, 7.4); bell(H, S, 21.5, y0 + 48.6, -1.2);
    column(H, S, 4, -46, 5, y0 - 40, y0 + 80); column(H, S, 52, -38, 5, y0 - 40, y0 + 80);
    street(H, S, [[14, -20, 5.6, 2.2, { roof: 'step', lit: .6 }], [33.4, -21, 6, 3.4, { roof: 'gable', wall: 1, lit: .6 }], [40, -19, 5.4, 1.4, { roof: 'long' }], [7, -21, 6, 4, { roof: 'step', wall: 2 }], [18.6, -13, 5.4, -3.4, { lit: .8 }], [26, -14, 6, -4, { lit: .7 }], [12, -2, 6, -6, { lit: .7 }], [24, -1, 6, -6.4, { lit: .8 }], [36, -2, 6, -6, { lit: .7 }]]);
    lamps(H, S, [[14.8, -10.6, 4.6], [31.4, -10.6, 4.6]]);
  },
  passage(H, S) { way(H, S); },
  rising(H, S) {
    const w = S.w; hang(H, S, [[-5, -13, 4.6, S.y0 + 26, S.y1 + 60], [4, -15, 3, S.y0 + 50, S.y1 + 60], [11.5, -12, 3.4, S.y0 + 57, S.y1 + 60], [20, -16, 3.2, S.y0 + 53, S.y1 + 60], [28, -13, 3.8, S.y0 + 59, S.y1 + 60], [38, -14, 4.6, S.y0 + 40, S.y1 + 60]]);
    column(H, S, 8, -46, 5, S.y0 - 40, S.y1 + 60);
    street(H, S, [[9.6, -17, 5.4, 6, { roof: 'gable', wall: 1, lit: .6 }], [23.8, -18, 5.4, 8.4, { roof: 'step', wall: 2, lit: .6 }], [8, -4, 5, -5, { lit: .8 }], [25, -4, 5.4, -5.4, { lit: .8 }], [17, 0, 6, -7, { lit: .8 }]]); tower(H, S, 16, -26, 26, .04);
  },
  vista(H, S) {
    const w = S.w, y0 = S.y0;
    halo(H, S, 27, y0 + 17, -90, 46, .4);
    let m = dark(S); pole(m, 2, y0 - 4, -20, 12, .12); pole(m, 44, y0 - 4, -26, 13, -.1); off(H, S, S.add(m, { cast: false }));
    column(H, S, -6, -44, 5, y0 - 40, y0 + 70); column(H, S, 60, -44, 6, y0 - 40, y0 + 70);
    street(H, S, [[5, -22, 6, 4, { roof: 'step', wall: 2, lit: .5 }], [11.6, -23, 5.6, 2, { roof: 'gable', wall: 1, lit: .7 }], [41, -26, 6, 3, { roof: 'long', lit: .6 }], [48, -24, 6, 5, { roof: 'step', lit: .5 }]]);
    street(H, S, [[7, -9, 6, -3.2, { lit: .7 }], [14, -10, 6, -4.4, { lit: .8 }], [21.4, -9, 5.6, -3.6, { lit: .7, roof: 'step' }], [28.6, -12, 6, -4.6, { lit: .8 }], [36, -10, 6, -3.4, { lit: .6 }], [43, -11, 6, -4.4, { lit: .8 }], [11, 0, 6, -6.4, { lit: .8 }], [25, 0, 6, -6.4, { lit: .8 }], [39, -1, 6, -6.8, { lit: .8 }]]);
    ferry(H, S, 57, H.level.faces[S.i].acid + 1.6, -40, 1.15, -.05); lamps(H, S, [[4.4, -7, 6], [13, -7.2, 5.6], [21.6, -7, 5.8]]); hang(H, S, [[-9, -12, 5, y0 + 12, y0 + 80], [1, -16, 3.4, y0 + 24, y0 + 80], [11, -14, 3.8, y0 + 31, y0 + 80], [21, -18, 3, y0 + 34, y0 + 80], [31, -15, 4, y0 + 30, y0 + 80], [42, -17, 3.4, y0 + 26, y0 + 80], [52, -13, 4.6, y0 + 18, y0 + 80]], .8);
  },
  lake(H, S) {
    const w = S.w, y0 = S.y0; halo(H, S, 30, y0 + 9, -60, 34, .3);
    hang(H, S, [[-4, -26, 5, y0 + 10, S.y1 + 14], [7, -30, 3.6, y0 + 20, S.y1 + 14], [15, -27, 3, y0 + 25, S.y1 + 14], [46, -28, 3.2, y0 + 24, S.y1 + 14], [54, -30, 4, y0 + 18, S.y1 + 14], [65, -26, 5.4, y0 + 7, S.y1 + 14]], .8);
    column(H, S, 2, -22, 3, y0 - 30, y0 + 45, { tip: true }); column(H, S, 60, -24, 3.4, y0 - 30, y0 + 48, { tip: true }); gorge(H, S, 30, S.y1 + THROAT.y);
  },
};
// The passage: a gut that climbs toward the light. Everything else in it is dark, so the
// light is the way, and when it goes the squeeze has it.
function way(H, S) {
  const L = H.level.faces[S.i], q = H.level.plugs.find(p => p.i === S.i), R = L.ramp, at = slope(R), y0 = S.y0, [a, , b] = R, k = K('gut'), hue = HU('gut'), fo = folds(3.1, 2.9, .9, 5), cr = crease(3.1, 2.9), n = 28, xs = Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n)), Y = x => y0 + at(x), J = 22, YV = (x, j) => lerp(y0 - 58, Y(x), 1 - (1 - j / J) ** 2.2), belly = (x, y) => smooth(.1, 3.4, Y(x) - y) * (.55 + .75 * Math.abs(Math.sin(y * .47 + x)) ** .7);   // its ends swell and hang like the rest of it: no ruled edge
  curtain(H, S, -6, S.w + 4, y0 - 14, S.y1 + 14, -6.4, { seed: 2.6, tint: .5 });
  // The floor it's all lying on.
  let m = S.mesh(); const rows = Array.from({ length: J + 1 }, (_, j) => xs.map((x, i) => { const y = YV(x, j); return [x + (i ? i === n ? belly(x, y) : 0 : -belly(x, y)), y, 1 + (j === J ? 0 : fo(x, y) * .7 * smooth(.2, 1.5, Y(x) - y)) - (i && i < n ? 0 : .5 * belly(x, y))]; }));
  m.grid(k, rows, { hue, shade: (j, i) => cr(xs[i], j) * lerp(.12, 1.4, (j / J) ** 9) }); m.grid(k, Array.from({ length: 6 }, (_, j) => xs.map(x => [x, Y(x) - (j ? .12 * Math.abs(Math.sin(x * 1.3 + j)) : 0), lerp(1.02, -6.2, j / 5)])), { hue, uv: (r, c, f) => [f[0] / 11, f[2] / 11], shade: (j, i) => lerp(1.7, .5, j / 5) * lerp(.7, 1.25, i / n) });
  for (const [x, s] of [[a, -1], [b, 1]]) { const c = Array.from({ length: J + 1 }, (_, j) => Array.from({ length: 6 }, (_, i) => { const y = YV(x, j), q = belly(x, y); return [x + s * q * (1 - .12 * i), y, i ? lerp(.6, -6, i / 5) : 1 + (j === J ? 0 : fo(x, y) * .7 * smooth(.2, 1.5, Y(x) - y)) - .5 * q]; })); m.grid(k, s < 0 ? c : c.map(z => [...z].reverse()), { hue, uv: (r, c2, f) => [f[2] / 11, f[1] / 11], shade: (j, i) => lerp(.2, 1.1, (j / J) ** 3) }); }
  lip(m, xs, Y, 1.06); for (const g of [S.add(m), works(H, S, 10, 22, y0 - 8.4, y0 - 2, .3, { ribs: 2 }), works(H, S, 24, 33, y0 - 7, y0 + .4, .3, { ribs: 2, valve: false })]) g.userData.late = true;   // from the church the camera would only cut slices out of it
  m = H.batch(); for (const b of H.run.T.blocks) if (b.look === 'flesh') mass(H, m, b); H.roof = { g: H.add(m), i: S.i };   // before you're in there the camera cuts it down to one scrap in mid-air: see below
  m = H.batch(); for (const f of H.run.T.floors) if (f.fold) shelf(H, m, f, 1.1, -5.4, .62, { tint: 1.5 }); H.far[S.i].push(H.add(m));   // from round the corner the camera cuts the tunnel away and would leave these hanging
  // Its upper lip hangs over the light in folds, or it would end in a ruled line.
  { const m2 = S.mesh(); let x0 = 9.6; for (const [e, f1] of [...L.niches, [R[2]]]) { const c = y0 + at(e) + 3.05, n = Math.ceil((e - x0) / .22), xs2 = Array.from({ length: n + 1 }, (_, i) => lerp(x0, e, i / n)), rope = x => Math.abs(Math.sin(x * 1.16 + .5 * Math.sin(x * .7))), edge2 = x => smooth(0, .8, Math.min(x - x0, e - x)), dip = x => .04 + .46 * rope(x) ** .8 * (.35 + .65 * edge2(x));
    // where the flesh above it really is (see mass): the fringe comes out of that and goes back into it, so there's no patch to see
    const X0 = S.f.x0 + x0, B = H.run.T.blocks.find(q => q.look === 'flesh' && Math.abs(q.x0 - X0) < .1), s9 = B ? (B.x0 * .37 + B.y0 * .11) % 7 : 0, fo9 = folds(s9, 2.7, .9, 5.2), cr9 = crease(s9, 2.7), skin9 = (x, y) => .9 + fo9(x + S.f.x0, y) * .8, V = [0, .2, .45, .72, 1], H9 = 1.5;
    m2.grid(k, V.map(v => xs2.map(x => { const y = lerp(c - dip(x), c + H9, v); return [x, y, v < .3 ? .98 + 1.2 * v * rope(x) : lerp(1.02 + .2 * rope(x), skin9(x, Math.max(c + .06, y)) - .16, smooth(.3, 1, v))]; })), { hue, uv: (j, i, f) => [f[0] / 11, f[1] / 11], shade: (j, i) => lerp([2, 1.6, 1.25, .95, .62][j] * (.45 + .75 * rope(xs2[i])), cr9(xs2[i] + S.f.x0, c + H9 * V[j]) * [1.35, 1.35, 1.2, .95, .7][j], V[j]) }); x0 = f1; } H.far[S.i].push(S.add(m2)); }
  // Each niche is a pocket with a fat rim, all the way round: what you stand behind is in front of you, so you see it's a wall.
  { const m2 = S.mesh(); for (const [n0, n1] of L.niches) { const yt = y0 + at((n0 + n1) / 2) + 3.15 + 3.4, yl = y0 + at(n0) + 3.2, yr = y0 + at(n1 + 3.8) + 3.2, P = []; for (let i = 0; i <= 6; i++) P.push([n0 - .02 + .07 * Math.sin(i * 2.1), lerp(yl, yt - .8, i / 6), 1.12]); for (let i = 1; i < 6; i++) { const z = Math.PI * i / 6; P.push([(n0 + n1) / 2 - Math.cos(z) * (n1 - n0) / 2, yt - .8 + .85 * Math.sin(z), 1.16]); } for (let i = 0; i <= 6; i++) P.push([n1 + .02 + .07 * Math.sin(i * 1.7), lerp(yt - .8, yr, i / 6), 1.12]);
    m2.tube(k, P, u => .27 + .07 * Math.sin(u * 40) + .05 * Math.sin(u * 13), 9, { hue: [1.75, 1.02, .66], tint: 2 }); } H.far[S.i].push(S.add(m2)); }
  // The light in the tunnel: strongest at the way out, gone behind the plug.
  const uni = { uTm: U.time, plug: { value: 99 }, k: { value: 1 }, skin: { value: H.mats.get('gut').map } }, P = [], C = [], I = [], v = new THREE.Vector3(); xs.forEach((x, i) => { for (const z of [0, 1]) { S.P.mitre(x, Y(x) + z * 3.25, -5.2, v); P.push(v.x, v.y, v.z); C.push(x, z, (x - a) / (b - a)); } if (i) { const o = i * 2; I.push(o - 2, o, o - 1, o, o + 1, o - 1); } });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('loc', new THREE.Float32BufferAttribute(C, 3)); geo.setIndex(I);
  const g = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: uni, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'attribute vec3 loc; varying vec3 l; void main(){ l = loc; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 l; uniform float uTm, plug, k; uniform sampler2D skin; void main(){ float grain = clamp(dot(texture2D(skin, vec2(l.x, l.y * 3.25 + l.x * .16) / 7.).rgb, vec3(.4, .4, .2)) * 5.2, .16, 1.5); float fold = .55 + .45 * pow(abs(sin(l.x * 1.35 + sin(l.y * 3. + l.x) * .35)), .7), u = clamp(l.z, 0., 1.), lit = l.x > plug ? 1. : k; vec3 c = mix(vec3(.24, .10, .015), vec3(1.35, .80, .20), u * sqrt(u)) * fold * lit * (grain + .12); c *= .8 + .2 * smoothstep(0., .25, l.y) * smoothstep(1., .7, l.y); c *= .94 + .06 * sin(uTm * 2.2 - l.x * .8); gl_FragColor = vec4(c, 1.); }` })); H.group.add(g); H.far[S.i].push(g);
  // A ship's lantern somebody hung at the way out.
  m = S.mesh(); const lx = b + 1.5, ly = y0 + 9.2; m.at(lx, ly, .2); m.tube('dark', [[0, 14, -1], [0, 1, 0]], .07, 5); m.lathe('bronze', [[.12, 1.1], [.5, .85], [.62, .7], [.4, .62]], 12, { axis: 'y', tint: 1.5 }); m.lathe('glow', [[0, -.62], [.34, -.5], [.46, 0], [.36, .55], [0, .6]], 12, { axis: 'y', hue: [3.4, 2.2, .8] }); for (let i = 0; i < 6; i++) { const z = i * 1.047; m.tube('dark', [[Math.cos(z) * .5, -.6, Math.sin(z) * .5], [Math.cos(z) * .5, .66, Math.sin(z) * .5]], .035, 4); } m.lathe('bronze', [[.3, -.95], [.58, -.7], [.5, -.58]], 12, { axis: 'y', tint: 1.4 }); m.at(); H.far[S.i].push(S.add(m));
  H.lamps.push({ x: S.f.x0 + lx, y: ly - .4, d: 1.8, c: [1, .72, .3], p: 130, r: 22, only: 'passage' }, ...[12, 22, 31].map(x => ({ x: S.f.x0 + x, y: Y(x) + 2.2, d: -1.5, c: [1, .7, .26], p: 18 + x, r: 11 })));
  H.live.push((run, t, dt) => { if (!g.visible) return; const s = squeeze(q, run.time), D = H.view.draw; uni.plug.value = s?.go ? s.at - S.f.x0 : 99; uni.k.value = damp(uni.k.value, s ? s.go ? .16 : 1 - .8 * s.u ** 1.5 : 1, 10, dt || .01); H.dusk = 1 - uni.k.value; if (dt <= 0 || run.path.face(run.p.x).i !== S.i) return;
    D.glow(S.f.x0 + lx, ly, 3.4, [2.6, 1.7, .6], .55, .3); const sh = .13 * uni.k.value; for (let i = 0; i < 3; i++) D.streak(S.f.x0 + a + 3 + i * 5, Y(a + 3 + i * 5) + 1, S.f.x0 + lx - 1, ly - 1.4, .5, 2.6, [1.5, 1, .36], sh, -2.4 - i * .7); });
}
// The gullet: a tube of muscle, rib after rib.
function tube(H, S, y0, y1, a, b) {
  const c = (a + b) / 2, R = (b - a) / 2 + .4; for (let y = y0; y < y1; y += 12) { const m = S.mesh(.9), rows = [], T = [], n = 22, M = 14;
    for (let j = 0; j <= M; j++) { const z = lerp(y, y + 12.05, j / M), rib = Math.pow(Math.abs(Math.sin(z * .785)), .7), hem = y > y0 ? 0 : (1 - j / M) ** 2;   /* seen from the trams it has a lower end: folds, not a ruled line */ rows.push(Array.from({ length: n + 1 }, (_, i) => { const t = Math.PI * i / n, rr = R * (1 - .1 * rib) + .3 * Math.sin(t * 7 + z * .4); return [c - Math.cos(t) * rr, z - hem * (1 + 5.5 * Math.abs(Math.sin(t * 5.3 + .4)) ** .8), -1.6 - Math.sin(t) * rr * .78]; })); T.push(hem ? lerp(rib, -.35, hem) : rib); }
    m.grid(K('gut'), rows, { hue: HU('gut'), shade: (r, i) => (1.0 + 1.5 * T[r]) * (.7 + .6 * Math.sin(Math.PI * i / n)), uv: (r, i, f) => [i / n * 3, f[1] / 11] }); S.add(m, { cast: false }); }
}
// The way out: the lake's roof narrows into a throat. It isn't yellow any more in there. Rings of
// muscle bound in bronze, as in SEPSIS, open as you come and shut behind you.
// down: the same thing the other way, above the shore, as it swallows you. It's gone once you're out of it.
function gorge(H, S, cx, yr, down) {
  const all = down ? new THREE.Group() : null, top = down ? 92 : 74, k = K('gut'), wide = y => 6.6 + 19 * Math.max(0, 1 - y / 7) ** 1.8, RED = [1.25, .5, .38], rib = y => Math.abs(Math.sin(y * .52)) ** .7;
  for (let a = 0; a < top; a += 18.5) { const m = S.mesh(.8), n = 48, J = Array.from({ length: 21 }, (_, j) => a + 18.55 * j / 20);
    m.grid(k, J.map(y => Array.from({ length: n + 1 }, (_, i) => { const t = Math.PI * i / n, R = wide(y) * (1 - .13 * rib(y)) + .25 * Math.sin(t * 7 + y * .4) + .9 * Math.abs(Math.cos(t)) ** 9; return [cx - Math.cos(t) * R, yr + y - (y < 1 ? 1.4 + 1.1 * Math.sin(t * 9) + .8 * Math.sin(t * 23 + 1) : 0), -1 - Math.sin(t) * Math.min(R, 11) * .9]; })), { hue: RED, shade: (r, i) => (.5 + 1.6 * rib(J[r])) * (.45 + .8 * Math.sin(Math.PI * i / n)) * lerp(.45, 1.5, clamp(J[r] / 45, 0, 1)), uv: (r, i, f) => [i / n * 3, f[1] / 11] });
    // Where it's cut open towards us: thick flesh either side, lit along the edge.
    for (const s of [-1, 1]) { const fo = folds(3.3 + s, 2.8, .9, 6), C = 34, rows = J.map(y => Array.from({ length: C + 1 }, (_, i) => { const u = i / C, w = wide(y) * (1 - .13 * rib(y)) + 34 * u ** 1.5; return [cx + s * w, yr + y + (y < 1 ? 2.2 * Math.sin(w * .31) + 1.2 * Math.sin(w * .8) : 0), i ? .7 + fo(w, y) * .8 : -1.6]; }));
      m.grid(k, s > 0 ? rows : rows.map(r => [...r].reverse()), { hue: RED, shade: (r, c) => { const u = (s > 0 ? c : C - c) / C; return lerp(1.7, .05, smooth(0, .42, u)) * (.6 + .6 * rib(J[r])); } }); }
    const g = off(H, S, S.add(m, { cast: false })); all?.add(g); }
  // A light a long way up, and the rings.
  const N = 30, hoop = THROAT.rings.map(y => { const g = S.part(b => { const arc = (R, r, key, o) => b.tube(key, Array.from({ length: N + 1 }, (_, i) => { const t = Math.PI * i / N; return [-Math.cos(t) * R, .12 * Math.sin(t * 9), -Math.sin(t) * R * .9]; }), r, 9, { cap: false, ...o }); arc(6.5, 1.15, k, { hue: [2.2, .8, .6] }); arc(5.5, .34, 'bronze', { hue: [1.2, .95, .7], tint: 1.5 }); for (let i = 1; i < 8; i++) { const t = Math.PI * i / 8; b.at(-Math.cos(t) * 5.15, 0, -Math.sin(t) * 4.6, 0, 1, Math.PI / 2 - t); b.box('plate_dark', -.4, -.62, -.2, .4, .62, .3, .08, { tint: 1.7 }); b.at(0, 0, 0); } }, cx, yr + y, 0); off(H, S, g.parent); all?.add(g.parent); return { g, y: yr + y }; }); if (all) H.group.add(all);
  H.lamps.push(...[12, 30, 48].map(y => ({ x: S.f.x0 + cx, y: yr + y, w: S.world(cx, yr + y, 3), c: [1, .32, .14], p: 150, r: 24 })));
  H.live.push((run, t, dt, cam) => { const p = run.p; if (all) { if (run.arrival && all.of !== run) { all.of = run; if (run.level.sunk === undefined && !run.flags.sunk) run.stay = { x: run.stay.x, y: run.stay.y + GULLET.from - 10 }; cam.snap(run); } if (run.arrival && cam.wide) { cam.wide = 0; cam.snap(run); }   /* nobody sees the shore before he's fallen to it */ all.visible = loading(H, dt) || !!run.arrival || run.time < 3.5 && cam.look.y > yr - 12; if (!all.visible) return; } if (!hoop[0].g.parent.visible || p.y < yr - 40) return; for (const q of hoop) { const d = (q.y - p.y) * (down ? -1 : 1), s = d > 0 ? lerp(1, .34, smooth(3, 13, d)) : lerp(1, .5, smooth(2, 7, -d)); q.g.scale.set(s, 1, s); }
    if (p.y < yr - (down ? 2 : 14)) return; const D = H.view.draw, x = S.f.x0 + cx, k = down ? -1 : 1; D.glow(x, p.y + 13 * k, 15, [1.6, .5, .16], .5, -5); D.glow(x, p.y + 9 * k, 7, [2.2, .9, .3], .35, -4); });
}
// The rose window. Whatever light there is in here comes through it.
function rose(H, S, x, y, d, R) {
  const m = S.mesh(), k = K('stone'), q = O('stone', { tint: .75 }); m.at(x, y, d);
  m.lathe(k, [[R + 1.5, -1], [R + 1.5, .5], [R + .9, .9], [R + .2, .6], [R, -.6]], 40, q); m.lathe(k, [[R * .56, -.4], [R * .56, .3], [R * .5, .4], [R * .48, -.4]], 32, q); m.lathe(k, [[R * .2, -.4], [R * .2, .5], [R * .13, .6], [R * .1, -.4]], 20, q);
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, p = (r, o) => [Math.cos(a) * r - Math.sin(a) * o, Math.sin(a) * r + Math.cos(a) * o]; m.plate(k, [p(R * .18, -.16), p(R * 1.02, -.22), p(R * 1.02, .22), p(R * .18, .16)], -.4, .35, .08, q); const z = a + 6.283 / 24; m.at(x + Math.cos(z) * R * .79, y + Math.sin(z) * R * .79, d); m.lathe(k, [[R * .185, -.4], [R * .185, .25], [R * .15, .3], [R * .145, -.4]], 14, q); m.at(x, y, d); }
  m.at(); S.add(m, { cast: false });
  // The wall it's set in: a gable above, a great arch below with the sea coming in under it.
  const w = S.mesh(), a0 = x - 10.4, a1 = x + 10.4, Rh = R + 1.2, lo = z => S.y0 + 2 + 9.4 * Math.sin(Math.min(1, (1 - Math.abs(z - x) / 10.4) * 1.12) * 1.4) , hi = z => y + 21 - Math.abs(z - x) * 1.05 + .7 * Math.sin(z * 2.7) + (z > x + 4 ? -2.4 : 0), hh = z => Math.sqrt(Math.max(0, Rh * Rh - (z - x) ** 2)), n2 = 40;
  for (let i = 0; i < n2; i++) { const p = lerp(a0, a1, i / n2), e = lerp(a0, a1, (i + 1) / n2), wall = (f0, f1, dd) => { for (let c = 0; c < 4; c++) { const y0a = lerp(f0(p), f1(p), c / 4), y0b = lerp(f0(e), f1(e), c / 4), y1a = lerp(f0(p), f1(p), (c + 1) / 4), y1b = lerp(f0(e), f1(e), (c + 1) / 4); if (y1a - y0a > .02 || y1b - y0b > .02) w.poly(k, [[p, y0a, dd], [e, y0b, dd], [e, y1b, dd], [p, y1a, dd]], q); } };
    if (hh(p) || hh(e)) { wall(lo, z => y - hh(z), d - .3); wall(z => y + hh(z), hi, d - .3); } else wall(lo, hi, d - .3); w.poly(k, [[p, lo(p), d - 1.6], [e, lo(e), d - 1.6], [e, lo(e), d - .3], [p, lo(p), d - .3]], { ...q, tint: 1.3 }); }
  S.add(w, { cast: false });
  glowPane(H, S, x, y, d - 1.4, R + .6);
  H.lamps.push({ x: S.f.x0 + x, y: y - 2, w: S.world(x, y - 2, d + 5), c: [1, .72, .24], p: 120, r: 26 });
}
// The bell, still in its frame. Every hiccup swings it.
function bell(H, S, x, y, d) {
  const m = S.mesh(), k = K('planks'), q = { tint: 1 }; for (const s of [-1, 1]) { m.at(x + s * 3.4, y - 7.2, d - .4, s * -.03); m.box(k, -.28, 0, -.6, .28, 8.2, 0, .06, q); m.box(k, -.2, 3, -.4, .2, 7.4, .1, .05, q); m.at(); }
  m.at(x, y + .5, 0); m.box(k, -4.4, -.3, d - .9, 4.4, .3, .9, .07, { tint: 1.2 }); edge(m, -4.4, 4.4, .3, .94); m.at(); S.add(m);   // the beam comes forward to the line he walks on: it's a floor
  const g = S.part(b => { b.lathe('bronze', [[1.55, -3.1], [1.42, -2.9], [1.16, -2.2], [.98, -1.3], [.86, -.7], [.6, -.36], [.2, -.24], [0, -.22]], 22, { axis: 'y', tint: .75, hue: [.9, .95, .8] }); b.lathe('dark', [[0, -2.9], [1.38, -2.9]], 20, { axis: 'y' }); for (const [z, R] of [[-2.86, 1.45], [-1.5, 1.04], [-.72, .9]]) b.lathe('bronze', [[R, z - .07], [R + .09, z], [R, z + .07]], 22, { axis: 'y', tint: 1.2 }); b.box('dark', -.22, -.3, -.2, .22, .1, .2, .05); }, x, y, d, { cast: true });
  const c = S.part(b => { b.tube('dark', [[0, 0, 0], [0, -2.5, 0]], .06, 5); b.lathe('dark', [[0, -3.3], [.26, -3.15], [.3, -2.9], [.2, -2.6], [0, -2.5]], 10, { axis: 'y' }); }, x, y, d);
  const B = H.bell = { a: 0, v: 0, c: 0, cv: 0 }; H.live.push((run, t, dt) => { if (dt <= 0) return; const h = Math.min(dt, .03); B.v += (-7 * B.a - .35 * B.v) * h; B.a += B.v * h; B.cv += (-11 * (B.c - B.a * .4) - .5 * B.cv) * h; B.c += B.cv * h; if (Math.abs(B.c - B.a) > .3) { B.c = B.a + .3 * Math.sign(B.c - B.a); B.cv = B.v * 1.2; } g.rotation.z = B.a; c.rotation.z = B.c; });
}
function glowPane(H, S, x, y, d, R) {
  const uni = { uTm: U.time, glow: U.fogGlow }, g = new THREE.Mesh(new THREE.CircleGeometry(R, 40), new THREE.ShaderMaterial({ uniforms: uni, vertexShader: 'varying vec2 v; void main(){ v = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 v; uniform float uTm; uniform vec3 glow; float h1(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1., 0.)), f.x), mix(h1(i + vec2(0., 1.)), h1(i + vec2(1., 1.)), f.x), f.y); }
      void main(){ float r = length(v), a = atan(v.y, v.x), seg = floor(a * 12. / 6.283), pane = h1(vec2(seg, floor(r * 3.4))); float m = .6 * ns(v * 2.2 + vec2(0., -uTm * .1)) + .4 * ns(v * 5. - vec2(uTm * .06, uTm * .12));
        vec3 c = pane < .34 ? vec3(.95, .26, .03) : pane < .58 ? vec3(.5, .05, .02) : pane < .88 ? vec3(1.0, .5, .08) : vec3(1.05, .78, .3); gl_FragColor = vec4(c * (.45 + .8 * m) * mix(1.2, .6, r), 1.); }` }));
  S.P.mitre(x, y, d, g.position); g.rotation.y = S.th; H.group.add(g); H.sets[S.i].push(g);
}

function pillars(H) {
  // The pillars between two seas. They look like ground and they are: the capstone is a floor like any other (see walk).
  for (const q of H.run.T.floors) if (q.pillar) { const m = H.batch(), y = q.y0, k = K('gut'); m.at((q.x0 + q.x1) / 2, 0, .1); m.lathe(k, [[3, y - 60], [2.75, y - 14], [2.95, y - 6], [2.7, y - 2.2], [2.3, y - 1.15], [0, y - .9]], 18, { axis: 'y', hue: HU('gut'), shade: (a, n) => [.08, .3, .7, 1.1, 1.3, .6][a] * (.7 + .3 * Math.sin(n / 18 * 25)) }); m.at();
    const dry = y - 6.5, foot = H.run.T.blocks.find(b => b.slick && b.x0 === q.x0 && b.y1 < y)?.y0 ?? dry, c0 = (q.x0 + q.x1) / 2;   // as in the level: only the last few metres can be climbed
    if (dry - foot > 1) (H.slick ||= []).push([q.x0 + .06, q.x1 - .06, foot, dry, (x, h) => { const z = clamp((x - c0) / 2.6, -1, 1) * 1.5, R = lerp(3.04, 2.86, clamp((y - 6 - h) / 8, 0, 1)); return [c0 + Math.sin(z) * R, .1 + Math.cos(z) * R]; }]);
    // And up there somebody has hammered in irons to hold on to, on both sides.
    for (const s2 of [-1, 1]) for (let v = y - 1.5; v > Math.max(foot, dry) - .1; v -= .92) { const R = v > y - 2.4 ? 2.72 : 2.9, z = s2 * (1.2 + .08 * Math.sin(v * 5)), P = (a, o) => [Math.sin(a) * (R + o), v, .1 + Math.cos(a) * (R + o)]; m.at(c0, 0, 0); m.tube('bronze', [P(z - .15, -.2), P(z - .15, .24), P(z + .16, .24), P(z + .16, -.2)], .06, 5, { tint: 2.1 }); m.at(); }
    H.add(m, { cast: false }); }
}

// ---------------------------------------------------------------- what floats
const WALK = (m, w, k, th, o = {}) => { m.box(K(k), -w / 2, -th, -3.2, w / 2, 0, 1.4, .06, O(k, { tint: o.tint ?? 1.3 })); edge(m, -w / 2, w / 2); };
// b: how far the deck stands out of the acid. Every hull goes on below the waterline.
const FLOAT = {
  board(m, w, b) { // a billboard on its back, lashed to a crate and four drums
    WALK(m, w, 'planks', .36); m.box(K('planks'), -w * .36, -b * .72, -2.6, w * .36, -.36, .9, .06, { tint: .75 }); for (const s of [-1, 1]) { m.box('dark', s * w * .4 - .1, -b * .8, -3, s * w * .4 + .1, -.34, 1.15, .04); m.tube('dark', [[s * w * .47, -.1, 1.3], [s * w * .2, -b + .3, 1.2]], .035, 4); }
    for (const s of [-1, 1]) m.lathe(K('hulk'), [[.1, -w * .2], [.68, -w * .2], [.74, -w * .17], [.68, -w * .14], [.68, w * .14], [.74, w * .17], [.68, w * .2], [.1, w * .2]].map(([r, z]) => [r, z + s * w * .25]), 14, { axis: 'x', ...O('hulk', { tint: 1.2 }) }); },
  car(m, w, b) { const h = b + .7; WALK(m, w, 'hulk', .3); m.plate(K('hulk'), [[-w / 2 + .1, -h], [w / 2 - .1, -h], [w / 2, -h + .5], [w / 2 - .2, -.28], [-w / 2 + .2, -.28], [-w / 2, -h + .5]], -2.6, 1.1, .16, O('hulk', { tint: 1.3 })); m.box('dark', -w * .4, -1.2, 1, w * .4, -.45, 1.18, .08); for (const x of [-.13, .13]) m.box(K('hulk'), x * w - .07, -1.2, 1.1, x * w + .07, -.45, 1.24, .03, O('hulk')); m.lamp(-w * .43, -b + .55, 1.13, .26, .2, WARM, 3); m.box('dark', -w * .3, -1.75, 1.08, w * .3, -1.62, 1.16, .02); },
  bus(m, w) { // the last bus: the roof is out of the acid, the lights are on, the seats are still in there
    const h = w * .313, [u0, v0, u1, v1] = SWALLOWED.bus; WALK(m, w, 'hulk', .16, { tint: 1.2 });
    m.poly('swallowed', [[-w / 2 - .12, .12 - h, 1.38], [w / 2 + .12, .12 - h, 1.38], [w / 2 + .12, .12, 1.38], [-w / 2 - .12, .12, 1.38]], { uv: [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], tint: 1.9 });
    // The light sits right behind the panes: from up here you'd look over anything deeper.
    m.poly('glow', [[-w / 2 + 1.5, -2.7, .5], [w / 2 - 1.5, -2.7, .5], [w / 2 - 1.7, -.3, .5], [-w / 2 + 1.7, -.3, .5]], { hue: [1.5, .78, .16], shade: [.5, .5, 1, 1] });
    for (let i = 0; i < 9; i++) { const x = lerp(-w * .43, w * .4, i / 8); if (i !== 3) m.box('dark', x - .3, -2.8, .55, x + .1, -1.36 - (i % 3) * .07, .95, .08); } },
  boat(m, w, b) { const h = b + .5; WALK(m, w, 'planks', .2); m.plate(K('hulk'), [[-w / 2 + 1, -h], [w / 2 - 1.3, -h], [w / 2 + .15, -.16], [-w / 2 - .1, -.16]], -2.6, 1.3, .22, O('hulk', { tint: 1.5 })); for (const z of [.34, .62]) m.box(K('planks'), -w / 2 + z * .9, -z * h - .06, 1.26, w / 2 - z * 1, -z * h + .06, 1.4, .03, { tint: 1.2 }); m.tube('dark', [[w / 2 - .1, -.3, 1.4], [w / 2 + .5, -1, 1.5], [w / 2 + .3, -b - .2, 1.4]], .04, 4); },
  pew(m, w, b) { WALK(m, w, 'planks', .34); m.box(K('planks'), -w * .45, -b - .5, -2.8, w * .45, -.34, 1.15, .08, { tint: .9 }); for (let i = 0; i < 4; i++) { const a = lerp(-w * .43, w * .43, i / 4) + .08, e = lerp(-w * .43, w * .43, (i + 1) / 4) - .08; m.plate(K('planks'), [[a, -b + .1], [e, -b + .1], [e, -1], [(a + e) / 2, -.55], [a, -1]], 1.12, 1.24, .05, { tint: .55 }); } m.box('bronze', -w * .47, -.62, 1.1, w * .47, -.48, 1.3, .03, { tint: .9 }); },
  raft(m, w, b) { // the ferry's own car deck, torn off whole
    WALK(m, w, 'hulk', .5); m.plate(K('hulk'), [[-w * .44, -b - 1], [w * .44, -b - 1], [w * .49, -.5], [-w * .49, -.5]], -3, 1.2, .2, O('hulk', { tint: 1.25 })); m.box('dark', -w * .47, -b * .52, 1.12, w * .47, -b * .47, 1.34, .04); for (let i = 0; i < 6; i++) { const x = lerp(-w * .4, w * .4, i / 5); m.at(x, -b * .3, 1.18); m.lathe('bronze', [[.42, -.05], [.42, .1], [.32, .12], [.3, 0]], 16, { tint: 1 }); i % 3 === 1 ? m.lathe('glow', [[.3, .02], [0, .02]], 14, { hue: [1.6, .95, .3] }) : m.lathe('dark', [[.3, .02], [0, .02]], 14); m.at(0, 0, 0); }
    for (const x of [-.46, -.16, .16, .46]) { m.at(x * w, -b * .66, 1.34); m.lathe('dark', [[.34, -.12], [.5, -.05], [.5, .1], [.34, .16], [.26, 0]], 14, { tint: 1.4 }); m.at(0, 0, 0); m.tube('dark', [[x * w, -.4, 1.3], [x * w, -b * .66 + .4, 1.4]], .03, 4); }
    for (let i = 0; i <= 8; i++) { const x = lerp(-w / 2 + .3, w / 2 - .3, i / 8); m.tube('dark', [[x, 0, -2.9], [x, 1.05, -2.9]], .045, 4); } for (const h of [.55, 1.05]) m.tube('dark', [[-w / 2 + .3, h, -2.9], [w / 2 - .3, h, -2.9]], .04, 4); },
  tram(m, w) { car(m, w); },
};
FLOAT.raft2 = FLOAT.raft;
// A streetcar, front side gone, so you see who's in it. Floor at 0, roof at 3.7.
function car(m, w, o = {}) {
  const k = K('hulk'), q = O('hulk', { tint: o.dark ? .9 : 1.25 }), h = 3.7, hw = w / 2;
  m.box(k, -hw + .4, -.55, -2.7, hw - .4, 0, 1.3, .08, { ...q, top: K('planks') }); edge(m, -hw + .5, hw - .5, 0, 1.34);
  m.plate(k, [[-hw, h - .5], [hw, h - .5], [hw - .1, h - .02], [-hw + .1, h - .02]], -2.9, 1.42, .1, q); edge(m, -hw, hw, h, 1.46);
  { const [u0, , u1, v1] = SALVAGE.tram, v0 = lerp(SALVAGE.tram[1], v1, .62); m.poly('salvage', [[-hw, h - 1, 1.44], [hw, h - 1, 1.44], [hw, h - .1, 1.44], [-hw, h - .1, 1.44]], { uv: [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], tint: o.dark ? 1 : 1.5 }); m.box(k, -hw, h - 1.04, -2.6, hw, h - .4, 1.42, .04, q); }
  m.box(k, -hw + .1, 0, -2.9, hw - .1, 1.05, -2.6, .06, q); m.box(k, -hw + .1, 2.7, -2.9, hw - .1, h - .4, -2.6, .06, q);   // the far side: a sill, posts, light between them
  const n = Math.max(4, Math.round(w / 1.7)); for (let i = 0; i <= n; i++) { const x = lerp(-hw + .18, hw - .18, i / n); m.box(k, x - .09, 1, -2.86, x + .09, 2.75, -2.64, .03, q); }
  for (const s of [-1, 1]) { m.box(k, s * hw - .14 - (s > 0 ? .1 : 0), 2.5, -2.6, s * hw + .14 - (s > 0 ? 0 : -.1), h - .4, 1.2, .05, q); m.tube('dark', [[s * (hw - .5), 0, 1.1], [s * (hw - .5), h - .4, 1.1]], .045, 4); m.at(s * hw * .55, -.95, .4); m.lathe('dark', [[.5, -.6], [.5, .5], [.36, .56], [0, .5]], 12); m.at(0, 0, 0); }
  m.tube('bronze', [[-hw + .6, 2.95, -.7], [hw - .6, 2.95, -.7]], .035, 4, { tint: 1.4 }); if (!o.dark) for (const x of [-.28, .28]) m.lamp(x * w, h - .62, -.5, .5, .12, WARM, 5);
}
function floats(H) {
  H.boats = H.level.floats.map(q => {
    if (!FLOAT[q.kind]) return null; const S = H.stages[q.i], f = H.level.floors[q.n], m = new Mesher(FLAT), x = (f.x0 + f.x1) / 2; m.at(0, 0, 0); FLOAT[q.kind](m, q.w, q.base);
    const g = m.build(H.mats), at = new THREE.Group(); H.path.at(x, f.y0, 0, at.position); at.rotation.y = S.th; at.add(g); H.group.add(at); H.sets[q.i].push(at); return { at, g };
  });
  H.live.push(run => run.level.floats.forEach((q, i) => { const b = H.boats[i]; if (!b || q.y === undefined || !b.at.visible) return; b.at.position.y = q.y; b.g.rotation.z = Math.atan2(q.tip * 2, q.w); b.g.rotation.x = .035 * Math.sin(run.time * .9 + i * 1.7); b.g.visible = !q.off; }));
}
function trams(H) {
  H.level.trams.forEach(q => { const S = H.stages[q.i], w = q.x1 - q.x0, m = new Mesher(FLAT), x = (q.x0 + q.x1) / 2; m.at(0, 0, 0); car(m, w, q); for (const s of [-1, 1]) for (const d of [-2, .6]) m.tube('dark', [[s * w * .36, 3.7, d], [s * w * .3, 12, d * .6 - .6], [s * w * .26, 34, -1.4]], .06, 5);
    const g = m.build(H.mats), at = new THREE.Group(); H.path.at(x, q.y, 0, at.position); at.rotation.y = S.th; at.add(g); H.group.add(at); H.sets[q.i].push(at);
    H.live.push((run, t) => { const [a, b] = offset(q.mv, t); g.position.set(a, b, 0); g.rotation.z = (q.mv.x || 0) * .008 * Math.sin(t / q.mv.period * 6.283); }); });
}

// Small things that were somebody's. They lie between and behind the floats, never at the
// play plane, and never with a pale edge: nobody should try to stand on a piano.
//   [what, x, depth, size, lean, how high out of the acid (or, with y, where it's stuck)]
const LOST = {
  shore: [['bus', 15, -15, 1.25, .16, -.9], ['piano', 34.2, -5.4, 1.5, -.06], ['angel', 49.4, -7, 1.9, .03], ['boat', 42, -10, 1.3, .05], ['buoy', 57, -9, 1.6, 0]],
  trams: [['lamp', 5.6, -6, 1.7, .08, -.2], ['car', 38, -7, 1.25, -.2, -.7], ['horse', 21, -5.4, 1.4, .05]],
  gullet: [['bus', 13, -8.2, 1.15, 1.16, 0, 24], ['car', 22.4, -6.6, 1.1, -2.5, 0, 31], ['anchor', 7.2, -6.4, 1.3, .3, 0, 14.6]],
  church: [['angel', 8.2, -8, 2.5, -.03], ['horse', 29, -5, 1.4, -.06], ['boat', 40.6, -6.4, 1.3, .06], ['piano', 19.4, -6, 1.4, .07]],
  rising: [['buoy', 6.6, -7, 1.4, 0], ['horse', 27.4, -7, 1.4, .06]],
  vista: [['angel', 3.6, -7, 2.2, .04], ['boat', 15, -7, 1.4, -.05], ['lamp', 36.4, -9, 2, -.05, -.2], ['buoy', 47.6, -13, 1.9, 0], ['piano', 28.8, -6, 1.4, -.08]],
};
function lost(H) {
  const L = []; H.stages.forEach((S, i) => { for (const [k, x, d, s, lean, sink = 0, y] of LOST[S.set] || []) { const [u0, v0, u1, v1, w, h] = SWALLOWED[k];
    const g = S.part(m => m.poly('swallowed', [[-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, h, 0], [-w / 2, h, 0]], { uv: [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], tint: 1.5 }), x, 0, d); g.scale.setScalar(s); g.rotation.z = lean; if (y !== undefined) { g.position.y = S.y0 + y; continue; } off(H, S, g.parent);
    L.push({ g, i, lean, sink: sink * s, p: x * 1.7, a: k === 'angel' ? .3 : k === 'bus' || k === 'car' ? .4 : 1 }); } });
  H.live.push((run, t) => { for (const q of L) { if (!q.g.parent.visible) continue; q.g.position.y = run.level.pools[q.i].y - .12 + q.sink + .16 * q.a * Math.sin(t * 1.25 + q.p) - .5 * (H.gulp || 0); q.g.rotation.z = q.lean + .07 * q.a * Math.sin(t * .85 + q.p * 2); } });
}

// ---------------------------------------------------------------- the squeeze
const HOT = [1.75, .98, .62];
// Muscle shutting: a fat ring that travels, and before it goes, the walls it comes from swell and glow.
function squeezes(H) {
  H.level.rings.forEach((q, n) => { const S = H.stages[q.i], w = q.x1 - q.x0, m = new Mesher(FLAT), k = K('gut'); m.at(0, 0, 0);
    const rows = [], N = 26; for (let j = 0; j <= 10; j++) { const u = j / 10, a = lerp(-.2, 3.3, u); rows.push(Array.from({ length: N + 1 }, (_, i) => { const x = lerp(-w / 2, w / 2, i / N), e = Math.pow(Math.abs(x) / (w / 2), 6), z = Math.sin(a); return [x, -1.5 + 1.5 * Math.cos(a) - (j < 2 ? 0 : .12 * Math.abs(Math.sin(x * 1.7))) - e * .2, 1.95 * Math.sign(z) * Math.abs(z) ** .55 - .1 + .14 * Math.sin(x * 1.3)]; })); }   // thick enough to swallow the front edges of the boards it passes
    m.grid(k, [...rows].reverse(), { hue: HOT, shade: r => .8 + 2.2 * (r / 10), uv: (r, i, f) => [f[0] / 7, r / 10 * .6] });
    const top = Array.from({ length: 5 }, (_, j) => Array.from({ length: N + 1 }, (_, i) => { const x = lerp(-w / 2, w / 2, i / N); return [x, 0 - .1 * j / 4 * Math.abs(Math.sin(x * 1.1)), lerp(.1, -9, j / 4)]; })); m.grid(k, top, { hue: HOT, shade: r => lerp(3, .9, r / 4), uv: (r, i, f) => [f[0] / 6, f[2] / 6] });
    edge(m, -w / 2, w / 2, 0, 1.5);
    const g = m.build(H.mats), at = new THREE.Group(); H.path.at((q.x0 + q.x1) / 2, q.a, 0, at.position); at.rotation.y = S.th; at.add(g); H.group.add(at); H.sets[q.i].push(at);
    let last = -9;   // it trembles before it lets go, and then you see it go: back into the wall
    H.live.push((run, t) => { const s = squeeze(q, run.time), u = (run.time - last) / .55; if (s?.go) { last = run.time; const left = (q.b - s.at) / q.v; at.position.y = s.at + (left < 1 ? .09 * (1 - left) * Math.sin(run.time * 55) : 0); g.position.z = 0; g.scale.set(1, 1, 1); g.visible = true; } else if (g.visible = u >= 0 && u < 1) { g.position.z = -9 * u * u; at.position.y = q.b - 2.6 * u * u; g.scale.set(1, 1 - .75 * u, 1 - .85 * u); } }); });
  H.level.plugs.forEach(q => { const S = H.stages[q.i], h = q.h + .25, m = new Mesher(FLAT), k = K('gut'), M = 14, prof = u => q.w / 2 * (.35 + .75 * Math.sin(Math.PI * u)); m.at(0, 0, 0);
    for (const s of [-1, 1]) { const rows = Array.from({ length: M + 1 }, (_, j) => { const u = j / M; return Array.from({ length: 9 }, (_, i) => { const a = lerp(1.57, -1.2, i / 8), R = prof(u) * (1 + .06 * Math.sin(u * 19 + i)); return [s * R * Math.cos(a), u * h, 1.4 * Math.sin(a) * (i > 5 ? 4 : 1) - .1]; }); }); m.grid(k, s > 0 ? rows : rows.map(r => [...r].reverse()), { hue: HOT, shade: (r, c) => 2.8 - .2 * (s > 0 ? c : 8 - c), uv: (r, c, f) => [f[2] / 6 + f[0] / 9, f[1] / 6] }); }
    const g = m.build(H.mats), at = new THREE.Group(); H.path.at(q.a, q.floor(q.a), 0, at.position); at.rotation.y = S.th; at.add(g); H.group.add(at); off(H, S, at);
    const c = Math.cos(S.th), z = Math.sin(S.th), x0 = q.a; H.live.push((run, t) => { const s = squeeze(q, run.time); g.visible = !!s; if (s) { const u = s.go ? 1 : smooth(.15, 1, s.u); g.position.set(s.at - x0, q.floor(s.at) - q.floor(q.a) - .1 + (1 - u) * h * .5, 0); g.scale.set((1 + .08 * Math.sin(t * 11)) * (.5 + .5 * u), .04 + .96 * u, 1); } }); });
}

// ---------------------------------------------------------------- light and air
function lights(H) {
  const pool = Array.from({ length: 3 }, () => { const l = new THREE.PointLight('#fff', 0, 14, 1.5); H.group.add(l); return { l, q: null, k: 0 }; }), v = new THREE.Vector3(), own = new THREE.PointLight('#ffe2b0', 0, 11, 1.4); H.group.add(own);
  let tick = 0, known = 0;
  H.live.push((run, t, dt, cam) => {
    for (; known < H.lamps.length; known++) { const q = H.lamps[known]; q.w ||= H.path.at(q.x, q.y, q.d ?? 0, new THREE.Vector3()); q.col = new THREE.Color(...q.c); }
    const p = run.p, set = H.level.faces[run.path.face(p.x).i].set; H.path.at(p.x + p.dir * 1.4, p.y + 2, 3.2, v);
    if (tick++ % 5 === 0) { for (const q of H.lamps) q.s = q.w.distanceTo(cam.look) + (q.soft || 0);
      const best = H.lamps.filter(q => q.s < 28 && (!q.only || q.only === set)).sort((a, b) => a.s - b.s).slice(0, pool.length);
      for (const s of pool) if (s.q) s.out = !best.includes(s.q);
      for (const q of best) if (!pool.some(s => s.q === q)) { const s = pool.find(s => !s.q); if (!s) break; s.q = q; s.k = 0; s.out = false; s.l.position.copy(q.w); s.l.color.copy(q.col); s.l.distance = q.r || 13; } }
    for (const s of pool) { if (!s.q) continue; s.k = damp(s.k, s.out ? 0 : 1, s.out ? 9 : 6, dt); s.l.intensity = (s.q.p || 30) * s.k * (1 + .05 * Math.sin(t * 3 + s.q.x)) * smooth(29, 19, s.q.s ?? 0); if (s.out && s.k < .03) { s.q = null; s.l.intensity = 0; } }
    own.position.copy(v); own.intensity = damp(own.intensity, { gullet: 13, passage: 14, lake: 12 }[set] || 8, 3, dt);
  });
}
function air(H) {
  H.leave = () => { const V = H.view, S = V.sky; if (V.cam.hold?.gut) V.cam.hold = null; S.dome.visible = true; S.fill.intensity = .9; S.fill.color.set('#7fd6e4'); V.scene.background.set('#0c2630'); };
  const C = Object.fromEntries(['near', 'far', 'glow', 'key', 'sky', 'gnd', 'rim'].map(k => [k, new THREE.Color()])); Object.assign(C, { keyP: 2, hemi: 1, fill: .5, fog: [27, 80, .9] }); let first = true;
  H.live.push((run, t, dt) => {
    const V = H.view, S = V.sky; if (!S) return; const F = H.level.faces[run.path.face(run.p.x).i], set = F.set, gorge = set === 'lake' ? run.p.y > F.y1 + THROAT.y + 2 : set === 'shore' && !!run.arrival && run.p.y > F.y0 + GULLET.mouth - 3, A = AIR[gorge ? 'throat' : set], k = first ? 1 : 1 - Math.exp(-(gorge ? 5 : set === 'shore' && run.time < 4 ? 8 : 2) * dt); first = false;
    for (const c of ['near', 'far', 'glow', 'key', 'sky', 'gnd', 'rim']) C[c].lerp(A[c], k); for (const n of ['keyP', 'hemi', 'fill']) C[n] = lerp(C[n], A[n], k); for (let i = 0; i < 3; i++) C.fog[i] = lerp(C.fog[i], A.fog[i], k);
    U.fogNear.value.copy(C.near); const g = Math.max(H.gulp || 0, 1.5 * (V.gloom || 0)), dim = Math.max(.08, 1 - g * .5); U.fogFar.value.copy(C.far).multiplyScalar(dim); U.fogGlow.value.copy(C.glow).multiplyScalar(dim); U.rim.value.copy(C.rim); U.fogDepth.value.set(...C.fog, 0); U.wet.value = .55;
    S.key.color.copy(C.key); MOODS.gut.keyP = C.keyP; S.hemi.color.copy(C.sky); S.hemi.groundColor.copy(C.gnd); S.hemi.intensity = C.hemi * (1 - Math.max(0, g) * .4) * (1 + 1.3 * (H.flare || 0)); S.fill.intensity = C.fill; S.fill.color.copy(C.rim);
    S.dome.visible = loading(H, dt); V.scene.background.copy(C.near);
    const H2 = V.cam.hold, x = run.p.x - run.path.face(run.p.x).x0, wide = set === 'vista' && x > 9 && x < 36; if (!H2 || H2.gut) V.cam.hold = { gut: true, view: { shore: 18.5, trams: 19.5, gullet: 18.5, church: 20, passage: 19, rising: 19.5, vista: wide ? 27 : 19, lake: 21 }[set] || 18, ...(wide ? { y: run.p.y + 8, k: .55 } : set === 'passage' && x < 34 ? { x: run.p.x - x + 23, k: .35 } : {}) };
  });
}
// The lighthouse. You see it from the first screen, small, its beam going round, and
// every stage you climb it's nearer. At the last it stops turning: it has found you.
// Then the light goes out. It has left home to come and look at you.
const EYE = [2.5, 1.95, 1.0], v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), LAMP = 25.2;
const FAR = { shore: [33, -118, .68, .03], trams: [30, -108, .74, -.03], church: [23, -96, .78, .04], rising: [17, -84, .84, -.05], vista: [27, -40, .98, -.07] };
function beacon(H) {
  SEA.lamp.value.w = 0; const L = H.stages.map(S => { const q = FAR[S.set]; if (!q) return null; const [x, d, s, lean] = q, y = S.set === 'vista' ? S.y0 - 7 : H.level.faces[S.i].acid - 1.4 * s, g = lighthouse(H, S, x, y, d, s, lean); return { S, x: x - Math.sin(lean) * LAMP * s, y: y + LAMP * s * Math.cos(lean), d, s, g: g.parent, y0: y }; });
  const B = { a: 2.2, on: 1, hold: 0, done: false };
  H.live.push((run, t, dt, cam) => { const i = run.path.face(run.p.x).i, q = L[i], D = H.view.draw; if (i < 6) { B.done = false; B.hold = 0; } if (!q) SEA.lamp.value.w = 0; if (!q || dt <= 0) return;
    const up = run.level.pools[i].y - run.level.pools[i].rest; q.g.position.y = q.y0 + up; q.S.P.mitre(q.x, q.y + up, q.d, v0); SEA.lamp.value.set(v0.x, v0.y, v0.z, B.on * (.35 + .65 * (H.glare || 0)));
    const c = cam.c.position, to = Math.atan2(c.z - v0.z, c.x - v0.x), vista = q.S.set === 'vista', lx = run.p.x - q.S.f.x0;
    if (vista && lx > 27 && !B.done) { let e = to - B.a; e -= Math.round(e / 6.2832) * 6.2832; B.a += Math.max(-1.6, Math.min(1.6, e * 3)) * dt; if (Math.abs(e) < .06) B.hold += dt; if (B.hold > 2.1) { B.done = true; } } else B.a += dt * .62;
    B.on = damp(B.on, B.done ? 0 : 1, B.done ? 14 : 2, dt); if (B.on < .01) return;
    // Two beams, back to back. One that comes toward you must stop short of the lens.
    const fx = -Math.sin(cam.head), fz = -Math.cos(cam.head), far0 = (v0.x - c.x) * fx + (v0.z - c.z) * fz; let glare = 0;
    for (const s of [0, Math.PI]) { const a = B.a + s, cx = Math.cos(a), cz = Math.sin(a), toward = -(cx * fx + cz * fz), len = Math.min(110, toward > .05 ? (far0 - (vista ? 16 : 84)) / toward : 110), face = smooth(.965, 1, Math.cos(a - to)); glare = Math.max(glare, face);
      v1.set(v0.x + cx * len, v0.y - len * (.02 + .05 * Math.max(0, toward)), v0.z + cz * len); const k = .16 * B.on * (1 - .5 * face); D.worldStreak(v1, v0, 2 + len * .085, .5 * q.s, EYE, k); v2.copy(v1).lerp(v0, .45); D.worldStreak(v2, v0, 1 + len * .04, .35 * q.s, EYE, k * 1.1); }
    D.world(1, v0, (3 + 7 * glare) * (.6 + q.s * .6), EYE, B.on * (.45 + .3 * glare)); D.world(1, v0, 1.5 * q.s, EYE, B.on); if (glare > .05) D.world(3, v0, Math.min(15, 24 * q.s) * glare, EYE, .5 * glare * B.on);
    H.glare = glare * B.on; });
}
// Which face you're looking at. Mostly the one RIG is on, but the camera turns a little early,
// and late when you step back: what you see has to match the camera. In a turn it changes once,
// in the first slam, wherever RIG is: run to and fro on a corner and nothing flickers.
function facing(H, run) { const c = H.view.cam, i = run.path.face(run.p.x).i; if (!c || c.free) return i; const f = c.turn && c.turn.t > .17 ? c.face + c.turn.way : c.face; return Math.abs(f - i) > 1 ? i : f; }
// The hull hangs loose cables close to the lens and draws them over everything, so one from
// round the corner would curl in mid-air. In here they fade once they're behind the play plane.
function cables(H) {
  const g = H.cables ??= H.front?.children.find(o => o.geometry?.attributes.k && o.material.uniforms?.c); if (!g) return;
  const u = g.material.uniforms, V = H.view.cam?.c; if (!u.away) { u.away = { value: 40 }; g.material.vertexShader = 'attribute vec2 k; varying vec2 q; uniform float away; void main(){ vec4 v = modelViewMatrix * vec4(position, 1.); q = vec2(k.x, k.y * (1. - smoothstep(away + 2., away + 9., -v.z))); gl_Position = projectionMatrix * v; }'; g.material.needsUpdate = true; }
  if (V) u.away.value = V.near + 7;
  // And where there's only sky behind them, there's nothing they could hang from.
  if (!g.userData.hung) { g.userData.hung = true; const P = g.geometry.attributes.position, K = g.geometry.attributes.k, on = new Set(), O = [0, 0, 0]; for (let j = 0; j < g.geometry.index.count; j += 6) on.add(g.geometry.index.getX(j));
    for (let a = 0, b; a < P.count; a = b) { b = a + 2; while (b < P.count && on.has(b - 2)) b += 2; const m = a + ((b - a) >> 2) * 2; let best = 99, at = 0;
      H.stages.forEach((S, i) => { S.world(0, 0, 0).toArray(O); const dx = P.getX(m) - O[0], dz = P.getZ(m) - O[2], x = dx * Math.cos(S.th) - dz * Math.sin(S.th), d = Math.abs(dx * Math.sin(S.th) + dz * Math.cos(S.th) - 4); if (x > 0 && x < S.w && d < best) { best = d; at = i; } });
      if (['church', 'passage', 'rising', 'vista', 'lake'].includes(H.stages[at].set)) for (let j = a; j < b; j++) K.setY(j, 0); } K.needsUpdate = true; }
}
function tend(H, run, t, dt) {
  cables(H);
  const p = run.p, i = run.path.face(p.x).i, v = facing(H, run), key = loading(H, dt) ? -1 : v, L = run.level;
  if (key !== H.on) { H.on = key; if (H.roof) H.roof.g.visible = key < 0 || v === H.roof.i; H.paved.forEach((g, j) => { g.visible = key < 0 || j > v - 2; }); /* walls two corners back would stand in the sky */ H.sets.forEach((l, j) => { for (const g of l) g.visible = key < 0 || Math.abs(j - v) < 2 && !(g.userData.late && v < j); }); H.far.forEach((l, j) => { for (const g of l) g.visible = key < 0 || j === v; }); for (const q of H.movers) { const j = run.path.face((q.o.x0 + q.o.x1) / 2).i; if (key < 0 || Math.abs(j - v) < 2) { if (!q.g.parent) H.group.add(q.g); } else q.g.removeFromParent(); } }
  { const set = H.level.faces[i].set, k = { gullet: .2 * smooth(38, 33, p.y - H.level.faces[i].y0), trams: .1 * smooth(18, 28, p.y - H.level.faces[i].y0), rising: .06, passage: .05 }[set] || 0; H.haloK = damp(H.haloK || 0, k, 2, dt || .01); if (dt > 0 && H.haloK > .01) { const D = H.view.draw; D.glow(p.x + p.dir * 1.2, p.y + 1.6, 9.5, [1, .66, .26], H.haloK, -4.4); D.glow(p.x, p.y + 1, 4.5, [1, .74, .36], H.haloK * .7, -3.4); } }
  // The breath before a hiccup: the light swells and everything holds still.
  const u = 1 - (L.hicT ?? 9) / 1.05; H.gulp = L.hicHold && !L.out ? 0 : u > 0 ? smooth(0, .85, u) : Math.max(-1.1, -1.1 + (t - (H.hicAt ?? -9)) * 2.2) * (t - (H.hicAt ?? -9) < .5 ? 1 : 0);   // sinks and darkens, then leaps and flares
  if (dt <= 0 || !H.view.fx) return; const V = H.view, D = V.draw, fx = V.fx, F = run.path.face(p.x), y = L.pools[i].y;
  if (u > 0 && !L.hicHold) { V.cam.roll += Math.sin(t * 9) * .0012 * u; for (const q of L.floats) if (q.i === i && Math.random() < u * .25) { const f = run.T.floors[q.n], x = R(f.x0, f.x1); fx.smoke(x, y + .1, 1, [.82, .50, .16], 1, { vy: 1 + u * 2, w: .3, op: .5, life: .5, d: 1.5 }); } }
  if (u > 0 && !L.hicHold && Math.random() < u) { const x = clamp(p.x + (Math.random() - .5) * 30, F.x0 + 1, F.x1 - 1); fx.smoke(x, y + .1, 1, [.72, .44, .14], 1.2, { vy: 1.6 + u * 3, w: .35, op: .4, life: .7, d: Math.random() * 3 - 2 }); }
  // Swelling where a squeeze is gathering.
  for (const q of L.rings) { const s = squeeze(q, run.time); if (!s || Math.abs(p.y - (s.at ?? 0)) > 26 || i !== q.i) continue; const c = (q.x0 + q.x1) / 2; if (!s.go) { const k = s.u * (.6 + .4 * Math.sin(t * 22)); for (const e of [q.x0 + .4, q.x1 - .4]) D.glow(e, q.a + 5, 3.4, TOLD, .4 * k, .2); D.beam(q.x0, q.a + 4.2, q.x1, q.a + 4.2, .16, TOLD, .5 * k, .8); } else if ((q.b - s.at) / q.v < 1) { const k = (1 - (q.b - s.at) / q.v) * (.6 + .4 * Math.sin(t * 22)); for (const e of [q.x0 + .4, q.x1 - .4]) D.glow(e, s.at + .3, 2.6, TOLD, .5 * k, .6); D.streak(q.x0, s.at - .5, q.x1, s.at - .5, .7, .7, [1.5, .34, .03], .6 * k, 1.8); } else if (Math.random() < .5) fx.smoke(q.x0 + Math.random() * (q.x1 - q.x0), s.at + .2, 1, [.6, .48, .2], 1, { vy: 3, w: .3, op: .35, life: .6 }); }
  // Sliding down a wall that won't hold him: it sprays (as in CHILLS).
  if (dt && p.st === 'air' && p.wall && p.wallO?.slick && Math.random() < dt * 40) { const x = p.x + p.wall * (p.hw - .1); fx.burst(x, p.y + 1.2 + Math.random() * .5, 3, [2.4, 1.9, .9], 6.5, { a: 1.57 + p.wall * .95, arc: 1, life: .4, w: .07, g: -14 }); fx.smoke(x - p.wall * .15, p.y + 1.7, 1, [1.1, .85, .34], .55, { w: .3, grow: 2, op: .55, life: .45, vy: 2 }); }
  if (run.T.lids && L.faces[i].set === 'rising') for (const b of run.T.lids) { if (!b.live || p.x < b.x0 - .3 || p.x > b.x1 + .3) continue; const k = smooth(3.4, .6, b.y0 - p.y - 1.72) * (b.y0 > p.y ? 1 : 0); if (k > .02) { D.streak(b.x0, b.y0 - .1, b.x1, b.y0 - .1, .5, .5, [1.5, .34, .03], .75 * k * (.7 + .3 * Math.sin(t * 22)), 1.7); D.glow(p.x, b.y0, 2.4, TOLD, .45 * k, 1.4); } }
  for (const q of L.plugs) { const s = squeeze(q, run.time); if (!s || s.go || i !== q.i) continue; const k = s.u * (.6 + .4 * Math.sin(t * 22)); for (const z of [.12, q.h - .1]) D.beam(q.b, q.floor(q.b) + z, q.a, q.floor(q.a) + z, .1, TOLD, .35 * k, .9); D.glow(q.a, q.floor(q.a) + q.h / 2, 3, TOLD, .5 * k, .4); }
}
const R = (a, b) => a + (b - a) * Math.random();
when('hic', (v, e, run, fx, cam) => { const H = v.hull; if (!H?.boats) return; H.hicAt = run.time; if (H.bell) { H.bell.v += 1.9 * (run.level.hics % 2 ? 1 : -1); H.bell.cv -= 2.4 * (run.level.hics % 2 ? 1 : -1); } cam.shake(.55 * e.power); cam.kick = Math.max(cam.kick, .9); const F = run.path.face(run.p.x), y = run.level.pools[F.i].y;
  for (let i = 0; i < 16; i++) { const x = clamp(e.x + (i - 7.5) * 2.2 + R(-.5, .5), F.x0 + .6, F.x1 - .6); fx.smoke(x, y + .2, 1, [.82, .50, .16], 1.6, { vy: R(7, 13), w: .45, op: .5, life: .8, d: R(-2.5, 1) }); fx.burst(x, y + .2, 3, SULPHUR, 13, { a: 1.57, arc: .4, life: .7 }); } });
// He comes down like a piece of the pier: two walls of acid, spray over the planks, rings running out.
when('plunge', (v, e, run, fx, cam) => { if (!v.hull?.boats) return; const p = run.p; cam.shake(.5); cam.kick = Math.max(cam.kick, 1);
  for (const s of [-1, 1]) for (let i = 0; i < 12; i++) { const x = e.x + s * (1.5 + i * .55), h = 1 - i / 13; fx.smoke(x, e.y + .3, 1, [1.1, .74, .24], 1.4, { vx: s * R(1, 4), vy: R(9, 17) * h, w: .3 + .2 * h, op: .4, life: .6, d: R(-2.4, 2.2) }); fx.burst(x, e.y + .2, 9, i % 3 ? SULPHUR : PALE, 19 * h + 4, { a: 1.57 - s * .25, arc: .3, life: 1, g: 30, d: R(-2, 2) }); }
  fx.smoke(p.x, p.y + .2, 12, [.5, .42, .3], 3, { w: .5, op: .6, life: .7 }); fx.burst(p.x, p.y + .1, 26, [.6, .42, .2], 13, { a: 1.57, arc: 1.3, life: .7, g: 24 }); });
when('hicLeap', (v, e, run, fx, cam) => { fx.ring(fx.at(e.x, e.y + .2, .2), .4, 4.6, PALE, .4); fx.burst(e.x, e.y + .2, 24, PALE, 15, { a: -1.57, arc: .7, life: .4 }); cam.kick = Math.max(cam.kick, .8); });
when('squeeze', (v, e, run, fx, cam, near) => { if (v.hull?.boats) cam.shake(.4, near(e.x, e.y)); });
when('acidEat', (v, e, run, fx) => { fx.smoke(e.x, e.y + .2, 5, [.6, .48, .18], 2, { vy: 3, w: .4, op: .5, life: .9 }); fx.burst(e.x, e.y + .2, 10, SULPHUR, 9, { a: 1.57, arc: .6, life: .5 }); });

// ---------------------------------------------------------------- the acid
function acid(H) {
  const mat = lather(), S0 = H.stages, F = H.level.floats;
  H.sea = sea(H);
  // Foam round everything afloat, and round everything that stands in it.
  H.foams = F.map(q => { if (q.with || !FLOAT[q.kind]) return null; const S = S0[q.i], f = H.level.floors[q.n], g = skirt(H, [[S, (f.x0 + f.x1) / 2 - S.f.x0, -.9, q.w / 2 * (q.kind === 'boat' ? .84 : .97), 2.3]], mat); H.group.add(g); return g; });
  H.shores = S0.map((S, i) => { const L = H.level.faces, list = H.wade.filter(q => q[0] === S); for (const b of H.run.T.blocks) if (b.look === 'wall' && H.path.face((b.x0 + b.x1) / 2).i === i && b.y0 < L[i].acid) list.push([S, (b.x0 + b.x1) / 2 - S.f.x0, -4.4, (b.x1 - b.x0) / 2, 5.4]);
    for (const f of H.run.T.floors) if (f.pillar) { const x = (f.x0 + f.x1) / 2 - S.f.x0; if (Math.abs(x) < .1 || Math.abs(x - S.w) < .1) list.push([S, x, .1, 2.75, 2.75]); }
    if (!list.length) return null; const g = skirt(H, list, mat); H.group.add(g); H.far[i].push(g); return g; });
  // What it's working on, it smokes and spits at.
  S0.forEach((S, i) => { const L = H.level.faces, list = [...F.filter(q => q.i === i && !q.with && FLOAT[q.kind]).map(q => { const f = H.level.floors[q.n]; return [(f.x0 + f.x1) / 2 - S.f.x0, -.6, q.w / 2]; }), ...H.wade.filter(q => q[0] === S && q[2] > -24).map(q => [q[1], q[2] + (q[4] || 0), q[3]]), ...H.run.T.floors.filter(f => f.pillar && Math.abs((f.x0 + f.x1) / 2 - S.f.x0 - S.w / 2) < S.w / 2 + 1).map(f => [(f.x0 + f.x1) / 2 - S.f.x0, 1, 2.8])]; if (S.set !== 'passage') H.far[i].push(fumes(H, S, list)); });
  const glow = [0, 1].map(() => { const l = new THREE.PointLight('#ffb23a', 0, 26, 1.25); H.group.add(l); return l; });
  H.live.push((run, t, dt, cam) => { const p = run.p, i = facing(H, run), L = run.level, y = L.pools[i].y; SEA.gulp.value = H.gulp || 0; H.sea.move(run, cam, i, loading(H, dt));
    const all = loading(H, dt); F.forEach((q, k) => { const g = H.foams[k], a = L.pools[q.i].y; if (g) { g.position.y = a; g.visible = all || Math.abs(q.i - i) < 2 && a > y - .2; } }); H.shores.forEach((g, k) => { if (g) g.position.y = L.pools[k].y; });
    glow.forEach((l, k) => { l.intensity = 46 * smooth(24, 2, p.y - y) * (1 + .1 * Math.sin(t * 2 + k * 2)); H.path.at(p.x + (k ? 6 : -6), y + .4, 6, l.position); });   /* in front of the floors and lower than they are: closer in it laid a hot spot on every deck, like a lamp nobody hung there */
    if (dt > 0 && p.y - y < 20 && Math.random() < .2) { const F = run.path.face(p.x), x = F.x0 + 1 + Math.random() * (F.w - 2); H.view.fx?.smoke(x, y + .1, 1, [.6, .48, .18], .6, { vy: 1.4, w: .3, op: .3, life: .9, d: R(-3, 1) }); } });
}
