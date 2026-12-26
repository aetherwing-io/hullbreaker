import { THREE, U, hook } from '../shared.js';
import { THEMES } from '../hull.js';
import { PROPS } from '../props.js';
import { Mesher, WARM, RED } from '../mesher.js';
import { when } from '../events.js';
import { surface, pending, SIZE } from '../materials.js';
import { flash } from '../foes/parts.js';
import { GLOW } from '../draw.js';
import { Rng, lerp, clamp, smooth, damp } from '../../core/math.js';
import { airAt, fill } from '../../sim/wind.js';

// FEVER. A ribcage above the clouds: ivory hoops sweeping round the body with the
// lungs lit up behind them, the spine down the middle, the far ribs in the haze,
// and moonlit cloud to the horizon. Everything here breathes.
const V3 = THREE.Vector3, UP = new V3(0, 1, 0);
const FREE = { bends: [], span: () => ({ x: 0, px: 0, pz: 0, c: 1, s: 0 }), mitre: (x, y, d, o) => o.set(x, y, d) };
const free = (uvk = 1) => { const m = new Mesher(FREE); m.uvk = uvk; return m; };
// Shared by everything that swells or glows: x = how full the lungs are, y = wind
// (-1 in, 1 out), z = how far RIG is inside the lung, w = extra heat (the boss).
export const BREATH = { value: new THREE.Vector4(0, 0, 0, 0) };
// The first breath of the level lights the lungs from the bottom up: nothing
// above x (a height) has caught yet. y dims them all, for the shelf with the boots.
const DAWN = { value: new THREE.Vector2(1e4, 1) };

// Everything alive up here carries a pale edge along its back, moonlight from behind,
// so nothing dark gets lost against the dark ribs. Each enemy gets it as it turns
// up: its own materials over again with one more light in them. The dead lose it
// with the rest of their rim light (see bodies.js).
const EDGE = { value: new THREE.Color(0, 0, 0) }, edges = new Map();
function edged(mat) {
  if (!mat?.isMeshStandardMaterial) return mat; let m = edges.get(mat); if (m) return m;
  m = mat.clone(); edges.set(mat, m); edges.set(m, m); const key = 'edge' + mat.customProgramCacheKey(); m.customProgramCacheKey = () => key;
  m.onBeforeCompile = (s, o) => {
    mat.onBeforeCompile(s, o); s.uniforms.uEdge = EDGE;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uEdge;').replace('#include <opaque_fragment>', `{ vec3 wn = inverseTransformDirection(normal, viewMatrix); float nv = clamp(dot(normal, normalize(vViewPosition)), 0., 1.);
      outgoingLight += uEdge * max(smoothstep(.66, .16, nv) * smoothstep(-.1, .6, wn.y), smoothstep(.7, 1., wn.y) * .4) * step(.02, uRim.r + uRim.g + uRim.b); }
      #include <opaque_fragment>`);
  };
  return m;
}
const edge = o => { if (o.isMesh) { o.material = Array.isArray(o.material) ? o.material.map(edged) : edged(o.material); } };

// Hull space to world, but smooth. Deep behind a corner the plain mapping jumps;
// averaging along the path turns that into a curve.
const t0 = new V3();
export function bend(path, x, y, d, out = new V3()) {
  const r = Math.min(15, Math.abs(d) * 1.1);
  if (r < .6 || !path.bendBetween(x - r, x + r)) return path.at(x, y, d, out);
  out.set(0, 0, 0); let w = 0;
  for (let i = -4; i <= 4; i++) { const k = 1 - Math.abs(i) / 5; path.at(x + r * i / 4, y, d, t0); out.addScaledVector(t0, k); w += k; }
  return out.multiplyScalar(1 / w).setY(y);
}

// --- Bones -------------------------------------------------------------------
// Section of a rib: [out, up] with the walking surface flat along the top.
const SECT = [[.93, 0], [1, -.09], [1.02, -.32], [.9, -.66], [.54, -.92], [0, -1], [-.54, -.92], [-.9, -.66], [-1.02, -.32], [-1, -.09], [-.93, 0]];
const SHADE = [1.5, 1.22, 1, .74, .5, .38, .32, .3, .34, .4, .5];

// Fill in side and up vectors for a run of { p, w, h } world-space top-centres.
function frames(C) {
  for (let i = 0; i < C.length; i++) {
    const c = C[i]; if (c.side) continue;
    const t = new V3().subVectors(C[Math.min(C.length - 1, i + 1)].p, C[Math.max(0, i - 1)].p).normalize();
    c.side = new V3().crossVectors(t, UP); if (c.side.lengthSq() < .02) c.side.copy(C[i - 1]?.side || new V3(0, 0, 1)); c.side.normalize();
    c.up = new V3().crossVectors(c.side, t).normalize();
  }
  return C;
}
export function sweep(m, k, C, o = {}) {
  frames(C);
  const s = (SIZE[k] || 4) / (o.uvk || 1), L = [0], g = o.grow || 0, tint = o.tint ?? 1;
  for (let i = 1; i < C.length; i++) L.push(L[i - 1] + C[i].p.distanceTo(C[i - 1].p));
  const at = (c, a, b) => { const w = c.w + g, h = c.h + g; return [c.p.x + c.side.x * a * w + c.up.x * b * h, c.p.y + c.side.y * a * w + c.up.y * b * h, c.p.z + c.side.z * a * w + c.up.z * b * h]; };
  const uv = (r, j) => [L[r] / s + (o.du || 0), j * .1 * (C[r].w + C[r].h) * 2.4 / s];
  m.grid(k, C.map(c => SECT.map(([a, b]) => at(c, a, b))), { uv, shade: (r, j) => tint * SHADE[j] * (C[r].dim ?? 1), hue: o.hue });
  const T = [-.93, -.2, .5, .93], G = [.55, .95, 1.35, 1.6];
  m.grid(o.top || k, C.map(c => T.map(a => at(c, a, 0))), { uv: (r, j) => [L[r] / s + (o.du || 0), T[j] * C[r].w / s + .4], shade: (r, j) => tint * G[j] * (C[r].dim ?? 1) * (o.lift ?? 1), hue: o.hue });
  return L;
}
// A clamp round a rib: a short band of armor with bolts on its face.
function collar(m, c, o = {}) {
  const t = new V3().crossVectors(c.up, c.side), w = o.w || .55, k = o.k || 'plate', g = o.g ?? .16, mk = (e, gg) => ({ p: c.p.clone().addScaledVector(t, e).addScaledVector(c.up, .035), side: c.side, up: c.up, w: c.w + gg, h: c.h + gg });
  sweep(m, k, [mk(-w, -.1), mk(-w, g * .6), mk(-w * .8, g), mk(w * .8, g), mk(w, g * .6), mk(w, -.1)], { tint: o.tint ?? 1.1, du: c.p.x * .13, top: 'deck' });
}

// Where a rib is broken off: dark marrow, and a ragged edge of splinters.
function snap(m, c, g, seed) {
  const r = new Rng(Math.round(Math.abs(seed) * 13) + 5), out = new V3().crossVectors(c.side, UP).normalize().multiplyScalar(-g), at = (a, b, e, s = 1) => { const v = c.p.clone().addScaledVector(c.side, a * c.w * s).addScaledVector(UP, (b * s - (1 - s) * .5) * c.h).addScaledVector(out, e); return [v.x, v.y, v.z]; };
  m.grid('bone', [[1, 0], [.9, .1], [.55, -.16], [.02, -.1]].map(([s, e]) => [...SECT, [-.45, 0], [.45, 0], SECT[0]].map(([a, b]) => at(a, b, e, s))), { flip: g < 0, hue: [.5, .34, .3], shade: i => [.55, .4, .22, .12][i] });
  for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + r.range(-.2, .2), x = Math.cos(a) * .86, y = -.5 + Math.sin(a) * .42, l = r.range(.16, .5); m.tube('bone', [at(x, y, -.05), at(x * .98, y * .98, l * .5), at(x * .95 + r.range(-.05, .05), y, l)], u => lerp(r.range(.13, .2), .01, u), 5, { hue: [.42, .5, .66] }); }
}

// The ribs you walk on. In the middle they're flat-topped road, exactly under
// your feet; at the ends they curl away behind the body or out past the camera.
// Pale bone means floor. It breaks off at the clamp, splintered, and what carries on
// is another, dark bone it's strapped to, passing well behind you: at play depth
// there's never anything beyond the clamp to land on. Ahead of you it always sinks
// away: a dark bone that climbs looks like the next step.
const COLD = { tint: .3, hue: [.58, .84, 1.3], uvk: .8, lift: .6 };
function road(H, R) {
  const { path } = H, m = new Mesher(FREE), p = R.p, t = R.t, xs = [], out = [], D = -1.12, W = 1.98;
  const y = x => { for (let i = 1; i < p.length; i++) if (x <= p[i][0] + 1e-6) { const a = p[i - 1], b = p[i]; return lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0])); } return p.at(-1)[1]; };
  for (let i = 1; i < p.length; i++) xs.push(...H.cuts(p[i - 1][0], p[i][0], 3).slice(0, -1)); xs.push(p.at(-1)[0]);
  const x0 = xs[0], x1 = xs.at(-1), len = x1 - x0;
  const walk = xs.map((x, i) => {
    const c = path.mitre(x, y(x), D, new V3()), s = path.mitre(x, y(x), D + 1, new V3()).sub(c), u = (x - x0) / len;
    return { p: c, side: s, up: UP, w: W * lerp(1, .93, Math.sin(u * 9) * .5 + .5), h: t * (1 + .14 * Math.sin(u * len * .7 + x0)) * lerp(.72, 1, smooth(0, .25, Math.min(u, 1 - u) + .08)), x, y: y(x) };
  });
  const n = p.length - 1, slopes = [(p[1][1] - p[0][1]) / (p[1][0] - p[0][0]), (p[n][1] - p[n - 1][1]) / (p[n][0] - p[n - 1][0])];
  const beyond = (e, i, back) => { // the bone behind, from under the road out to where it goes
    if (!e) return null; const X = i ? x1 : x0, Y = p[i ? n : 0][1], g = Math.sign(e[0]), under = Math.min(3.2, len * .4), far = -Math.max(6, Math.abs(e[2]) * (back ? 1 : 1.5)), L = [], N = 13;
    for (let k = 0; k <= N; k++) { const q = (Math.abs(e[0]) + under) * k / N - under, u = Math.max(0, q / Math.abs(e[0])), taper = back ? lerp(1, .8, u) : 1 - u ** 1.6; L.push({ p: bend(path, X + g * q, Y - 1.15 + slopes[i] * g * q * (1 - (back ? .5 : 1) * u) + (back ? e[1] : -Math.abs(e[1]) - 1.5) * u * u, D - 3.7 + far * u ** 1.35), w: 1.25 * taper + .04, h: t * .62 * taper + .04, dim: lerp(1, back ? .5 : .85, u) }); }
    return g < 0 ? L.reverse() : L;
  };
  const A = beyond(R.flip ? R.tip : R.base, 0, !R.flip), B = beyond(R.flip ? R.base : R.tip, 1, !!R.flip);
  walk.forEach(c => { c.up = UP; });
  sweep(m, 'bone', walk, { tint: 1.12, du: x0 * .07, uvk: .8 });
  for (const L of [A, B]) if (L) sweep(m, 'bone', L, { ...COLD, du: x0 * .07 });
  for (const [c, g] of [[walk[0], -1], [walk.at(-1), 1]]) snap(m, c, g, x0 + g);
  // Clamps, cable, lamps, and the bright edge that says "stand here".
  const every = 4; let last = null;
  walk.forEach((c, i) => {
    const edge = i === 0 || i === walk.length - 1;
    if ((edge || (i % every === 2 && i < walk.length - 2)) && !H.nearBend(c.x, .7)) {
      collar(m, c, { k: edge ? 'bronze' : 'plate', w: edge ? .22 : .5, g: edge ? .1 : .15, tint: edge ? 1.5 : 1.15 });
      const q = [c.p.x + c.side.x * c.w * .5 - UP.x, c.p.y - c.h * .93, c.p.z + c.side.z * c.w * .5]; if (last) { const mid = last.map((v, j) => (v + q[j]) / 2); mid[1] -= .9; m.tube('plate_dark', [last, last.map((v, j) => lerp(v, mid[j], .55) - (j === 1 ? .22 : 0)), mid, q.map((v, j) => lerp(v, mid[j], .55) - (j === 1 ? .22 : 0)), q], .07, 6, { tint: 1.3 }); } last = q;
    }
  });
  const lip = [], uv = []; walk.forEach(c => { const q = c.w * .93; lip.push([[c.p.x + c.side.x * (q - .22), c.p.y + .03, c.p.z + c.side.z * (q - .22)], [c.p.x + c.side.x * (q + .06), c.p.y - .02, c.p.z + c.side.z * (q + .06)], [c.p.x + c.side.x * (q + .1), c.p.y - .2, c.p.z + c.side.z * (q + .1)]]); });
  m.grid('bone', lip, { shade: (r, j) => [2.6, 3.1, 1.7][j], hue: [1, 1.03, 1.06], uv: (r, j) => [r * .4, .02 * j] });
  H.add(m);
  const b = H.batch(); // small things bolted on, one every few metres
  for (let i = 1; i < walk.length - 1; i += 3) { const c = walk[i]; if (H.nearBend(c.x, .5)) continue; b.at(c.x, c.y - c.h * .5, D + c.w); b.box('plate_dark', -.2, -.16, -.1, .2, .16, .14, .04); b.lamp(0, 0, .145, .22, .1, WARM, 5); b.at(); }
  H.add(b);
}

// Hoops of the great cage, just behind the route, sweeping round several faces.
// Each comes off the spine at one end and tapers to a point at the other.
function cage(H, way) {
  const { path } = H, r = new Rng(21), gap = 15.5, lo = way(0) - 40, hi = way(path.length) + 40;
  for (let k = Math.floor(lo / gap); k * gap < hi; k++) {
    const Y = k * gap; let a = null, z = null;
    for (let x = -30; x < path.length + 30; x += 2) if (Math.abs(way(clamp(x, 0, path.length)) - Y) < 33) { a ??= x; z = x; }
    if (a === null) continue;
    for (const [s, e] of cut(H, a - 8, z + 8, Y)) {
      const len = e - s; if (len < 16) continue;
      const n = Math.ceil(len / 3.2), arch = r.range(3, 7), tilt = r.range(.03, .1), R = r.range(1.4, 2.1), dd = r.range(-12.5, -10.5), C = [], flip = k % 2;
      for (let i = 0; i <= n; i++) {
        const u = i / n, v = flip ? 1 - u : u, x = s + len * u, tip = smooth(.72, 1, v), root = smooth(.22, 0, v);
        const y = Y + Math.sin(v * 2.6) * arch - arch * .6 + (x - (s + e) / 2) * tilt - tip * tip * 7, th = R * (1 + .4 * root) * lerp(1, .1, tip ** 1.4);
        C.push({ p: bend(path, x, y, dd - root * 16 + tip * 5), w: th * .72, h: th * 1.7, dim: lerp(.62, .34, root) });
      }
      const m = free(); sweep(m, 'bone', C, { tint: .4, hue: [.58, .84, 1.3], uvk: .5, lift: .75 });
      for (let i = 3 + (k % 3); i < n - 6; i += 5) { collar(m, C[i], { k: r.chance(.6) ? 'plate' : 'bronze', w: .7, g: .22, tint: .42 }); if (r.chance(.5)) { const c = C[i], q = c.p.clone().addScaledVector(c.side, c.w + .3); m.at(q.x, q.y - c.h * .5, q.z, 0, 1, Math.atan2(c.side.x, c.side.z)); m.lamp(0, 0, 0, .3, .3, r.chance(.8) ? WARM : RED, 3.4); m.at(); } }
      H.add(m, { cast: false });
    }
  }
}
// Leave room: hoops stop either side of the lung you go inside.
function cut(H, a, z, Y) {
  const I = H.inside; if (!I || Y < I.y0 - 6 || Y > I.y1 + 6) return [[a, z]];
  return [[a, Math.min(z, I.x0 - 3)], [Math.max(a, I.x1 + 3), z]].filter(([s, e]) => e > s);
}

// --- Lungs -------------------------------------------------------------------
// Membrane lit from inside. Thin where it faces you, so that's where the light
// comes through; brighter as it fills, hottest as the breath turns. tex: which
// painting. red: keep the light from going yellow. root: where the air comes in, for paintings with vessels: the glow
// runs out along them from there as it fills, and back as it empties.
export function lungSkin(mats, o = {}) {
  const base = mats.get(o.tex || 'membrane'), R = o.root, mat = surface(new THREE.MeshStandardMaterial({ map: base.map, normalMap: base.normalMap, roughnessMap: base.roughnessMap, vertexColors: true, roughness: 1, metalness: 1, normalScale: new THREE.Vector2(o.soft || .7, o.soft || .7), side: o.side || THREE.FrontSide, ...(R && { emissive: '#000000', emissiveMap: base.emissiveMap }) })), was = mat.onBeforeCompile, key = 'lung' + [o.power || 1, o.swell || 0, o.deep || 0, o.side || 0, o.soft || 0, o.red ? 1 : 0, R ? R.toArray().map(Math.round) + ':' + (o.veins ?? 1) : ''].join('_');
  mat.onBeforeCompile = s => {
    was(s); s.uniforms.uBreath = BREATH; s.uniforms.uDawn = DAWN;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 uBreath; varying vec3 vAt; varying vec3 vOut;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vAt = position; vOut = normalize(normalMatrix * normal); transformed += normal * uBreath.x * ${(o.swell || 0).toFixed(2)};`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uBreath; uniform vec2 uDawn; varying vec3 vAt; varying vec3 vOut;')
      .replace('float metalnessFactor = pk.g * .72;', `float metalnessFactor = pk.g * ${o.deep ? '.05' : '.2'};`).replace('float roughnessFactor = clamp(pk.r, .16, 1.);', 'float roughnessFactor = clamp(pk.r + .22, .3, 1.);')
      .replace('#include <opaque_fragment>', `{ // thin where it faces you: that's where the lamp inside shows
          float f = pow(clamp(dot(normalize(vOut), normalize(vViewPosition)), 0., 1.), 1.25), red = smoothstep(.015, .13, diffuseColor.r - diffuseColor.b * .85), lum = dot(diffuseColor.rgb, vec3(.5, .35, .15));
          float cloud = .5 + .5 * sin(vAt.y * .33 + sin(vAt.x * .3 + uTime * .22) * 1.5 + sin(vAt.z * .27 - uTime * .17));
          float k = (${(o.deep ? .36 : .2).toFixed(2)} + .95 * uBreath.x + uBreath.w) * uDawn.y * mix(.06, 1., smoothstep(uDawn.x + 7., uDawn.x - 7., vWorld.y)) + 1.5 * exp(-pow((vWorld.y - uDawn.x) / 4.5, 2.)), warm = f * (.35 + .9 * cloud);
          vec3 inside = mix(vec3(.62, .05, .045), ${o.red ? 'vec3(.92, .2, .07)' : 'vec3(1., .42, .13)'}, clamp(warm * (.55 + .5 * uBreath.x) - ${(o.deep || 0).toFixed(2)}, 0., 1.));
          outgoingLight = outgoingLight * ${o.deep ? 'vec3(.5, .27, .25)' : '.55'} + inside * warm * k * (.2 + red * .95 + lum * .6) * ${(o.power || 1).toFixed(2)};
          ${o.deep ? `vec3 nn = normalize(normal), vv = normalize(vViewPosition); // mucus
          float s1 = pow(clamp(dot(nn, normalize(vv + normalize(vec3(-.5, .85, .35)))), 0., 1.), 110.), s2 = pow(clamp(dot(nn, normalize(vv + normalize(vec3(.75, .2, .5)))), 0., 1.), 22.);
          outgoingLight += (vec3(.8, .75, .8) * s1 * .3 + vec3(1., .36, .2) * s2 * .16) * pk.b * pk.b;
          float edge = pow(1. - clamp(dot(nn, vv), 0., 1.), 2.2); outgoingLight += vec3(.5, .1, .05) * edge * .3;` : ''}
          ${R ? `float ves = texture2D(emissiveMap, vEmissiveMapUv).r, far = distance(vWorld, vec3(${R.toArray().map(v => v.toFixed(1)).join(', ')})), reach = uBreath.x * 82.; // vessels
          float lit = smoothstep(reach + 4., reach - 16., far), crest = exp(-pow((far - reach + 3.) / 6., 2.)) * abs(uBreath.y);
          outgoingLight += mix(vec3(.75, .1, .04), vec3(1., .42, .12), ves) * ves * ves * (.09 + .4 * lit + .95 * crest) * ${(o.veins ?? 1).toFixed(2)};` : ''} }
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => key; return mat;
}
// One lobe: a lumpy egg with folds, taller than wide.
function lobe(H, mat, x, y, d, a, b, c, seed) {
  const g = new THREE.Group(), m = free(), r = new Rng(seed), P = [], R = 30, S = 44, f1 = r.range(0, 6), f2 = r.range(0, 6);
  for (let i = 0; i <= R; i++) {
    const v = i / R * Math.PI - Math.PI / 2, row = [];
    for (let j = 0; j <= S; j++) {
      const q = j / S * Math.PI * 2, fold = Math.abs(Math.sin(v * 2.2 + Math.sin(q * 2 + f1) * .5 + .4)), k = (.8 + .2 * fold ** .45) * (1 + .05 * Math.sin(q * 5 + f2 + v * 3)) * Math.cos(v) ** .82;
      row.push([Math.cos(q) * a * k, Math.sin(v) * b * (1 + .04 * Math.sin(q * 3)), -Math.sin(q) * c * k]);
    }
    P.push(row);
  }
  m.grid('membrane', P, { uv: (i, j) => [j / S * Math.round((a + c) * 3.1 / 14), i / R * b * 2 / 14], wrap: true, shade: () => .9 });
  g.add(m.build({ get: () => mat }, { cast: false }));
  const t = free(); // windpipes plumbed into it
  for (let i = 0; i < 5; i++) { const q = r.range(.5, 2.6), v = r.range(-.6, .7), pts = []; for (let n = 0; n <= 12; n++) { const u = n / 12, vv = lerp(1.25, v, u), qq = q + Math.sin(u * 3 + i) * .35; pts.push([Math.cos(qq) * a * 1.03 * Math.cos(vv) ** .82, Math.sin(vv) * b * 1.02, Math.sin(qq) * c * 1.03 * Math.cos(vv) ** .82]); } t.tube(i % 2 ? 'bronze' : 'plate_dark', pts, u => lerp(.85, .3, u), 8, { tint: .8 }); }
  g.add(t.build(H.mats, { cast: false }));
  bend(H.path, x, y, d, g.position); g.rotation.y = H.path.heading(x); H.group.add(g);
  H.live.push((run, time, dt, cam) => { g.visible = Math.abs(cam.y - y) < 70; if (g.visible) { const k = BREATH.value.x; g.scale.set(1 + .075 * k, 1 + .03 * k, 1 + .1 * k); } });
  return g;
}

// Vertebrae the size of houses, straight up the middle of everything.
function column(H, c, lo, hi) {
  const r = new Rng(8); let m = free(.5), n = 0; const ang = r.range(0, 6);
  for (let y = lo; y < hi; y += 9.5, n++) {
    m.at(c.x, y, c.z, 0, 1, ang + n * .05);
    m.lathe('bone', [[3.6, 0], [5.2, .5], [5.6, 1.6], [4.4, 3.4], [4.4, 4.6], [5.6, 6.3], [5.2, 7.4], [3.6, 7.8]], 18, { axis: 'y', tint: .62, hue: [.86, .95, 1.1] });
    m.lathe('bronze', [[4.2, 7.7], [4.9, 8], [4.9, 9.1], [4.2, 9.4]], 18, { axis: 'y', tint: .7 });
    for (let i = 0; i < 3; i++) { const a = i * 2.094; m.at(c.x + Math.cos(a) * 4, y + 4.2, c.z + Math.sin(a) * 4, 0, 1, -a); m.tube('bone', [[0, 0, 0], [3.4, 1.2, 0], [6.8, .4, 0], [9.4, -1.8, 0]], u => lerp(1.5, .3, u), 8, { tint: .6, hue: [.86, .95, 1.1] }); }
    for (let i = 0; i < 8; i++) if (r.chance(.55)) { const a = r.range(0, 6.28); m.at(c.x + Math.cos(a) * 5.62, y + r.range(1.2, 6), c.z + Math.sin(a) * 5.62, 0, 1, Math.PI / 2 - a); m.lamp(0, 0, .1, .5, .7, WARM, r.range(1.5, 4)); }
    m.at(); if (n % 5 === 4) { H.add(m, { cast: false }); m = free(.5); }
  }
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + .5; m.tube('plate_dark', Array.from({ length: 40 }, (_, j) => { const y = lerp(lo, hi, j / 39); return [c.x + Math.cos(a + j * .16) * 6.6, y, c.z + Math.sin(a + j * .16) * 6.6]; }), .55, 7, { tint: .8 }); }
  H.add(m, { cast: false });
}
// The other side of the cage, seen from the inside through a lot of night air.
function farside(H, c, lo, hi) {
  const r = new Rng(15); let m = free(.35), n = 0;
  for (let y = lo; y < hi; y += 10.4, n++) {
    for (let s = 0; s < 3; s++) {
      const a0 = s * 2.094 + n * .13, C = [], R = 33 + r.range(-2, 2), up = r.range(4, 9);
      for (let i = 0; i <= 22; i++) { const u = i / 22, a = a0 + u * 2.5, tip = smooth(.7, 1, u), th = lerp(2.1, .2, tip ** 1.5) * (1 + .3 * smooth(.25, 0, u)), q = lerp(12, R, smooth(0, .3, u)); C.push({ p: new V3(c.x + Math.cos(a) * q, y + Math.sin(u * 2.7) * up - tip * 6, c.z - Math.sin(a) * q), w: th * .7, h: th * 1.5 }); }
      sweep(m, 'bone', C, { tint: .42, hue: [.62, .86, 1.3], uvk: .35 });
    }
    if (n % 4 === 3) { H.add(m, { cast: false }); m = free(.35); }
  }
  H.add(m, { cast: false });
}

// --- The lung you go inside ----------------------------------------------------
function chamber(H, I) {
  const root = I.root, skin = lungSkin(H.mats, { tex: 'lung', root, veins: 1.5, power: .34, swell: .25, deep: .3, soft: 1 }), veil = lungSkin(H.mats, { tex: 'lung', root, veins: 1.1, power: .34, red: true, deep: .16, side: THREE.DoubleSide, soft: .6 }), TILE = 10;
  const { path } = H, m = free(), N = 64, R = 40, cx = (I.x0 + I.x1) / 2, cy = (I.y0 + I.y1) / 2, a = (I.x1 - I.x0) / 2 + 1, b = (I.y1 - I.y0) / 2 + 2, V = new V3(), P = [], E = 2.7;
  // A deep bowl gathered into folds. It stops behind the route: the front half is
  // cut away, and the cut edge is a thick wet lip.
  const edge = t => (Math.abs(Math.cos(t)) ** E + Math.abs(Math.sin(t)) ** E) ** (-1 / E) * (1 + .018 * Math.sin(t * 11) + .012 * Math.sin(t * 17 + 1));
  const deep = (t, q) => -3.6 - 19 * Math.sqrt(Math.max(0, 1 - q ** 2.4)) - 1.7 * (1 - Math.abs(Math.sin(t * 7 + q * 2.2))) ** 2 * smooth(.12, .6, q) * smooth(1, .85, q) - 1.1 * Math.sin(q * 15) * smooth(1, .8, q);
  const depth = (x, y) => { const X = (x - cx) / a, Y = (y - cy) / b, t = Math.atan2(Y, X), q = Math.min(1, Math.hypot(X, Y) / edge(t)); return deep(t, q); };
  const S = Array.from({ length: N + 1 }, () => ({ s: 0, r: 0, d: deep(0, 0) })), uv = [];
  for (let i = 0; i <= R; i++) { const q = (i / R) ** .8; uv.push([]); P.push(Array.from({ length: N + 1 }, (_, j) => { const t = -j / N * Math.PI * 2, e = edge(t) * q, X = Math.cos(t) * a * e, Y = Math.sin(t) * b * e, d = deep(t, q), h = S[j], r = Math.hypot(X, Y); h.s += Math.hypot(r - h.r, d - h.d); h.r = r; h.d = d; uv[i].push(r ? [X / r * h.s / TILE, Y / r * h.s / TILE] : [0, 0]); path.at(clamp(cx + X, I.x0 - 3, I.x1 + 3), cy + Y, d, V); return [V.x, V.y, V.z]; })); }
  m.grid('membrane', P, { wrap: true, uv: (i, j) => uv[i][j], shade: i => lerp(1.5, .3, smooth(.15, 1, i / R)) });
  const lip = []; for (let i = 0; i <= 96; i++) { const t = i / 96 * Math.PI * 2, e = edge(t), x = cx + Math.cos(t) * a * e, y = cy + Math.sin(t) * b * e, th = 1.5 + .35 * Math.sin(t * 9); lip.push([[-.2, -4.4], [.1, -3], [th * .5, -2.3], [th * 1.1, -2.5], [th * 1.5, -3.6], [th * 1.6, -6]].map(([g, d]) => { path.at(clamp(x + Math.cos(t) * g, I.x0 - 5, I.x1 + 5), y + Math.sin(t) * g, d, V); return [V.x, V.y, V.z]; })); }
  m.grid('membrane', lip, { flip: true, shade: (r, j) => [.6, 1.3, 1.9, 1.5, .8, .4][j], uv: (r, j) => [r * .28, j * .16] });
  H.group.add(m.build({ get: () => skin }, { cast: false }));
  // Curtains of tissue hanging at several depths between you and the back wall.
  // Each sways with the air, and the lamp behind it shows through.
  const veils = [], vault = x => b * Math.max(0, 1 - Math.abs((x - cx) / a) ** E) ** (1 / E) - 1.6;   // how far above (or below) its middle the lung ends at x: that's where they hang from
  for (let n = 0; n < 9; n++) {
    const r = new Rng(n * 13 + 7), x0 = lerp(I.x0 + 5, I.x1 - 5, (n + .5) / 9) + r.range(-2, 2), w = r.range(3.2, 6.2), up = n % 3 !== 1, len = r.range(9, 19), y0 = up ? I.y1 - 1 : I.y0 + 3, d = [-6.4, -9.5, -13][n % 3], v = free(), rows = [];
    for (let i = 0; i <= 14; i++) { const u = i / 14, ww = w * (1 - u ** 2.6 * .82), y = y0 + (up ? -1 : 1) * len * u; rows.push(Array.from({ length: 17 }, (_, j) => { const s2 = j / 16 * 2 - 1, x = clamp(x0 + s2 * ww + Math.sin(u * 3 + n) * .9, I.x0 + 2, I.x1 - 2), q = path.at(x, y - (up ? 1 : -1) * ((1 - s2 * s2) * len * .16 * u + Math.max(0, Math.abs(y0 - cy) - vault(x)) * (1 - u)), Math.max(d + Math.sin(s2 * 7 + n + u * 2) * .75 * (.4 + u) + s2 * s2 * -1.2, depth(x, y) + .3), new V3()); return [q.x, q.y, q.z]; })); }
    v.grid('membrane', rows, { flip: up, uv: (i, j) => [(j / 8 - 1) * w * (1 - (i / 14) ** 2.6 * .82) / 8 + n * .3, i / 14 * len / 8], shade: (i, j) => (.55 + .5 * Math.abs(Math.sin(j * 1.37 + n))) * (i > 11 ? 1.5 : 1) });
    const g = v.build({ get: () => veil }, { cast: false }); H.group.add(g); veils.push({ g, n, out: path.at(x0, 0, 1, new V3()).sub(path.at(x0, 0, 0, V)) });
  }
  H.live.push((run, t) => { const b = BREATH.value; for (const q of veils) { const k = b.y * .9 + Math.sin(t * .9 + q.n * 1.7) * .16; q.g.position.copy(q.out).multiplyScalar(k); q.g.position.y = Math.sin(t * .7 + q.n) * .12; } });
  // Hoops of gristle over the vault.
  const arch = free();
  for (let i = 0; i < 7; i++) {
    const x = lerp(I.x0 + 5, I.x1 - 5, i / 6), C = [], out = path.at(x, 0, 1, new V3()).sub(path.at(x, 0, 0, V));
    for (let j = 0; j <= 26; j++) { const u = j / 26, t = lerp(-1.36, 1.36, u), y = cy + Math.sin(t) * b * .96, xx = x + (x - cx) * -.12 * Math.cos(t) + Math.sin(t * 2 + i) * .8; C.push({ p: path.at(xx, y, depth(xx, y) + .75, new V3()), w: lerp(.34, .62, Math.sin(u * Math.PI)), h: .95 }); }
    C.forEach((c, j) => { const t = new V3().subVectors(C[Math.min(26, j + 1)].p, C[Math.max(0, j - 1)].p).normalize(); c.up = out.clone().addScaledVector(t, -out.dot(t)).normalize(); c.side = new V3().crossVectors(t, c.up).normalize(); });
    sweep(arch, 'bone', C, { tint: .62, uvk: 1.2, hue: [1.05, .8, .7], lift: .7 });
  }
  // Both ways in are windpipes: rings of cartilage you run through.
  for (const [x, y] of [[I.x0 + .3, 80.2], [I.x0 - 2.4, 80.2], [I.x1 - .6, 106.4], [I.x1 + 2, 106.4]]) {
    const C = []; for (let j = 0; j <= 28; j++) { const t = j / 28 * Math.PI * 2; C.push({ p: path.at(x, y + Math.sin(t) * 3.9, -1.2 + Math.cos(t) * 3.5, new V3()), w: .5, h: .7 }); }
    const o = path.at(x, y, -1.2, new V3()); C.forEach((c, j) => { const t = new V3().subVectors(C[(j + 1) % 28].p, C[(j + 27) % 28].p).normalize(); c.up = c.p.clone().sub(o).normalize(); c.side = new V3().crossVectors(t, c.up).normalize(); }); sweep(arch, 'bone', C, { tint: .36, uvk: 1.4, hue: [1.1, .82, .74], lift: .7 });
  }
  H.add(arch, { cast: false });
  // The windpipe comes in at the top and branches down the back wall; every twig
  // ends in a bunch of alveoli that light up as it fills.
  const g = free(1.1), r = new Rng(5), pipe = free(1.2), bunch = (x, y, d) => { for (let j = 0; j < 10; j++) { const s = r.range(.45, 1.35), q = path.at(x + r.range(-1.9, 1.9), y - r.range(-.6, 3), d + r.range(-.2, 1.6), new V3()); g.at(q.x, q.y, q.z); g.lathe('membrane', [[0, -s], [s * .5, -s * .87], [s * .87, -s * .5], [s, 0], [s * .87, s * .5], [s * .5, s * .87], [0, s]], 12, { axis: 'y', tint: 2.6 }); } };
  const airways = [], twig = (x, y, dx, dy, w, n) => {
    const P = [], len = 6 + n * 2.6; for (let i = 0; i <= 8; i++) { const u = i / 8, X = clamp(x + dx * len * u + Math.sin(u * 3 + x) * .6, I.x0 + 4, I.x1 - 4), Y = clamp(y + dy * len * u, I.y0 + 5, I.y1 - 1); P.push([X, Y, Math.min(-3.4 - w, depth(X, Y) + 1 + w * 1.6)]); }
    const W = P.map(q => { const v = path.at(...q, new V3()); return [v.x, v.y, v.z]; }), e = P.at(-1); airways.push({ P, w, n }); pipe.at(0, 0, 0); pipe.tube('plate_dark', W, u => lerp(w, w * .66, u), 10, { tint: 1.1, hue: [1.1, .85, .78] });
    for (let i = 1; i < 8; i += 2) { const A = new V3(...W[i - 1]), B = new V3(...W[i + 1]), t = B.clone().sub(A).normalize(); pipe.tube('bone', [new V3(...W[i]).addScaledVector(t, -.16), new V3(...W[i]).addScaledVector(t, .16)].map(v => [v.x, v.y, v.z]), lerp(w, w * .66, i / 8) * 1.14, 10, { tint: .62, hue: [1.05, .85, .75] }); }
    if (!n) { bunch(...e); return; }
    for (const s of [-1, 1]) { const a = Math.atan2(dy, dx) + s * r.range(.4, .75); twig(e[0], e[1], Math.cos(a), Math.sin(a) * .9 - .12, w * .66, n - 1); }
  };
  twig(I.x1 - 6, Math.min(I.y1 - 3, cy + vault(I.x1 - 6) + 1.2), -.86, -.34, 1.7, 3); twig(I.x0 + 6, I.y0 + 19, .7, .2, 1, 1);
  H.add(pipe, { cast: false });
  g.at(); H.group.add(g.build({ get: () => lungSkin(H.mats, { tex: 'lung', root, veins: 1.3, power: .55, deep: .1, swell: .12 }) }, { cast: false }));
  const total = airways.reduce((a, q) => a + q.w, 0), motes = Array.from({ length: 150 }, (_, i) => { let k = (i * .618 % 1) * total, a = 0; while (a < airways.length - 1 && (k -= airways[a].w) > 0) a++; return { a: airways[a], u: i * .377 % 1, s: .7 + (i * .27 % .6), o: i }; });
  H.live.push((run, t, dt) => { // seen as light sliding under the skin of the pipes
    const b = BREATH.value, D = H.view.draw, w = b.y; if (b.z < .05) return; const v = Math.abs(w);
    for (const m of motes) { m.u += -w * dt * m.s * 1.35; if (m.u > 1) m.u -= 1; if (m.u < 0) m.u += 1; const P = m.a.P, f = m.u * (P.length - 1), i = Math.min(P.length - 2, Math.floor(f)), k = f - i, x = lerp(P[i][0], P[i + 1][0], k), y = lerp(P[i][1], P[i + 1][1], k), d = lerp(P[i][2], P[i + 1][2], k) + m.a.w, j = Math.sin(m.o * 7.1) * m.a.w * .7; D.glow(x, y + j, .3 + m.a.w * (.5 + .5 * v), w < 0 ? [.55, .85, 1.15] : [1.3, .5, .2], b.z * (.1 + .6 * v) * Math.sin(Math.PI * m.u), d + .2); }
    for (const q of airways) { const e = q.P[4]; D.glow(e[0], e[1], 2.2 + q.w * 2.6, [1, .36, .12], b.z * (.1 + .16 * b.x), e[2] - 1.6 - q.w); } // lamp behind each branch
  });
  H.live.push((run, t) => { const b = BREATH.value; if (b.z < .05) return; const D = H.view.draw, k = b.z * (.45 + .55 * b.x); for (let i = 0; i < 5; i++) D.glow(cx + Math.sin(i * 2.3) * 11, cy + Math.cos(i * 1.7) * 9, 15 + 3 * Math.sin(t * .7 + i), [1, .3, .1], .13 * k, -15); for (let i = 0; i < 4; i++) D.beam(I.x1 + 11 - i * .5, I.y1 + 16, I.x1 - 14 - i * 3.4, I.y1 - 24, 1.5 + i * .4, [.35, .55, .75], .05 * b.z, -2 - i); });
}
// Where the wyrm ends up: a lung with its throat open, lying along the path.
function gullet(H, M) {
  const skin = lungSkin(H.mats, { power: 1.3, swell: .2, side: THREE.DoubleSide }), m = free(), g = new THREE.Group(), prof = [[6.1, -1.2], [7.4, -1.9], [7.9, -1], [6.9, .3], [5.6, 1.8], [5.3, 4], [6.6, 7], [10.5, 11], [14, 17], [15, 24], [13, 31], [7, 37], [.1, 39]];
  m.lathe('membrane', prof, 44, { axis: 'x', flip: true, uv: (r, c) => [c / 44 * 4, prof[r][1] / 13], shade: r => (r < 3 ? 1.7 : .95) }); g.add(m.build({ get: () => skin }, { cast: false }));
  const t = free(); for (let i = 0; i < 4; i++) { const x = 1.4 + i * 1.5, R0 = [6.2, 5.8, 5.8, 6.3][i], C = []; for (let j = 0; j <= 40; j++) { const a = j / 40 * Math.PI * 2; C.push({ p: new V3(x, Math.cos(a) * R0, Math.sin(a) * R0), up: new V3(0, Math.cos(a), Math.sin(a)), side: new V3(1, 0, 0), w: .42, h: .7 }); } sweep(t, 'bone', C, { tint: .4, uvk: .8, hue: [1, .86, .8] }); }
  for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + .3; t.at(0, 0, 0); t.tube('bone', [[1.5, Math.cos(a) * 6.4, Math.sin(a) * 6.4], [-1.4, Math.cos(a) * 7.8, Math.sin(a) * 7.8], [-3.6, Math.cos(a) * 6.2, Math.sin(a) * 6.2]], u => lerp(.6, .05, u), 7, { hue: [.46, .41, .38] }); }
  t.at(); g.add(t.build(H.mats, { cast: false }));
  const x = M.x0 + M.hx; bend(H.path, x, M.y + M.hy, -1.5, g.position); g.rotation.y = H.path.heading(x) + .16; H.group.add(g);
  H.live.push((run, time) => { const b = run.boss, k = b?.hold ? -b.blow : 0, h = BREATH.value.w; g.visible = Math.abs(run.p.y - M.y) < 70; const s = 1 + .03 * Math.sin(time * 1.6) - .1 * k + .05 * h; g.scale.set(1 + .06 * h, s, s); });
}
// Round, springy shelves: pale gristle on top, membrane under.
function shelf(H, f, skin) {
  const { path } = H, m = free(.9), w = f.x1 - f.x0, n = Math.max(6, Math.ceil(w / 1.1)), C = [], xs = H.cuts(f.x0 - .15, f.x1 + .15, w / n);
  for (const x of xs) { const u = clamp((x - f.x0) / w, .012, .988), e = Math.sqrt(1 - (2 * u - 1) ** 6), c = path.mitre(x, f.y0, -1.15, new V3()); C.push({ p: c, side: path.mitre(x, f.y0, -.15, new V3()).sub(c), up: UP, w: 1.95 * (.72 + .28 * e), h: (f.lip ? 2 : 1.7) * e * (.8 + .2 * Math.sin(u * w * 1.9)) + .12 }); }
  sweep(m, f.bone ? 'bone' : 'membrane', C, { tint: f.bone ? 1 : 1.25, top: 'bone', lift: 1.1 });
  H.group.add(m.build({ get: k => (k === 'membrane' ? skin : H.mats.get(k)) }));
  const l = free(); l.grid('bone', C.map(c => [[c.p.x + c.side.x * (c.w - .28), c.p.y + .03, c.p.z + c.side.z * (c.w - .28)], [c.p.x + c.side.x * (c.w + .04), c.p.y - .02, c.p.z + c.side.z * (c.w + .04)], [c.p.x + c.side.x * (c.w + .07), c.p.y - .26, c.p.z + c.side.z * (c.w + .07)]]), { shade: (r, j) => [2.3, 2.8, 1.4][j], hue: [1.04, 1, .94], uv: (r, j) => [r * .3, j * .02] }); H.add(l);
}
// A bag of the lung under a moving floor: pleats that stretch as it fills. It
// hangs behind the line you walk, so nobody fights hidden inside it, and only
// comes forward right under its cap.
function sac(H, f, skin) {
  const w = (f.x1 - f.x0) / 2 + .35, m = free(1.3), base = f.y0 - 5.4, n = 7, rows = [], cx = (f.x0 + f.x1) / 2;
  for (let i = 0; i <= n * 4; i++) { const u = i / (n * 4), out = 1 + .055 * Math.cos(u * n * Math.PI * 2 + Math.PI), q = smooth(0, .06, u), front = lerp(-1.05, .95, smooth(.84, 1, u)), deep = (front + 4.6) / 2; rows.push(Array.from({ length: 33 }, (_, j) => { const a = j / 32 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = (Math.abs(c) ** 5 + Math.abs(s) ** 5) ** (-1 / 5); return [c * e * w * out * lerp(1.12, 1, q), u, front - deep - s * e * deep * (1 + (out - 1) * .5) - .1]; })); }
  m.grid('membrane', rows, { wrap: true, uv: (i, j) => [j / 32 * 3, i / (n * 4) * .7], shade: i => .55 + .8 * (.5 - .5 * Math.cos(i / 4 * Math.PI * 2)) });
  const g = new THREE.Group(), body = m.build({ get: () => skin }); g.add(body);
  const t = free(), C = []; for (let i = 0; i <= 12; i++) { const u = i / 12, e = Math.sqrt(1 - (2 * u - 1) ** 8 * .8); C.push({ p: new V3(lerp(-w, w, u), 0, -1.15), side: new V3(0, 0, 1), up: UP, w: 2.05 * e, h: .55 }); }
  sweep(t, 'bone', C, { tint: 1.2, lift: 1.1 }); t.grid('bone', C.map(c => [[c.p.x, .03, c.p.z + c.w - .28], [c.p.x, -.02, c.p.z + c.w + .04], [c.p.x, -.26, c.p.z + c.w + .07]]), { shade: (r, j) => [2.3, 2.8, 1.4][j], uv: (r, j) => [r * .3, j * .02] });
  const cap = t.build(H.mats); g.add(cap); H.path.at(cx, base, 0, g.position); g.rotation.y = H.path.heading(cx); H.group.add(g);
  H.live.push(run => { const o = run.T.floors[f.id], top = o.y0 + o.py - base; body.scale.y = top - .2; cap.position.y = top; });
}

// --- Sky and distance ----------------------------------------------------------
// The painting, wrapped so its horizon sits at eye level and its moon is always
// somewhere in the picture, and a sea of cloud cut-outs with real parallax.
function heavens(H) {
  const sky = H.view.sky, map = sky.map('sky_above'), g = new THREE.Group(); H.group.add(g);
  const dome = new THREE.Mesh(new THREE.CylinderGeometry(560, 560, 1500, 64, 1, true), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { t: { value: map }, uBreath: BREATH, far: U.fogFar, fever: U.fever },
    vertexShader: 'varying vec3 w; void main(){ w = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }',
    fragmentShader: `varying vec3 w; uniform sampler2D t; uniform vec3 far; uniform float fever; uniform vec4 uBreath;
      void main(){ vec3 r = w - cameraPosition; float e = r.y / length(r.xz), a = atan(r.x, -r.z);
        float v = .325 + (e > 0. ? e * 2.05 : e * .8), deep = smoothstep(.11, .02, v); vec2 q = vec2(a * 1.0 + .335 + .0, clamp(v, .004, .996));
        vec3 c = mix(texture2D(t, vec2(q.x, q.y), -1.).rgb, vec3(.006, .043, .062), deep); c = c * c * .6 + c * .75;
        c += vec3(.16, .3, .42) * exp(-abs(e + .01) * 26.) * .5; c = mix(c, vec3(c.r * 1.7 + .02, c.g * .7, c.b * .6), fever * .45);
        gl_FragColor = vec4(c * 1.35 * (1. - .75 * uBreath.z), 1.); }` }));
  dome.renderOrder = -10; dome.frustumCulled = false; g.add(dome);
  const r = new Rng(33), cards = [];
  const put = (k, w, h, a, R, y, o) => { const c = sky.card(k, w, h, 0, 0, 0, o); sky.group.remove(c.g); sky.cards.pop(); c.g.renderOrder = -9 + (600 - R) / 1000; g.add(c.g); cards.push(Object.assign(c, { a, R, y, drift: r.range(.3, 1.4) * (r.chance(.5) ? 1 : -1) })); return c; };
  const ring = [[470, 9, 260, .1], [390, 11, 230, .1], [310, 11, 190, .05], [240, 10, 160, 0], [180, 10, 130, 0], [130, 9, 104, 0], [92, 8, 78, 0], [62, 7, 56, 0]];
  ring.forEach(([R, n, w, haze], i) => { for (let j = 0; j < n; j++) { const k = r.pick(i < 3 ? ['cloud_3', 'cloud_4', 'cloud_1'] : ['cloud_4', 'cloud_2', 'cloud_4', 'cloud_3']), asp = { cloud_1: .274, cloud_2: .333, cloud_3: .142, cloud_4: .247 }[k], s = w * r.range(.85, 1.25); put(k, s, s * asp * 1.25, (j + r.range(-.3, .3)) / n * 6.283, R, r.range(-3, 3) - i * .8, { op: lerp(.96, .8, i / 7), haze, tint: ['#8fb0c4', '#86a8bf', '#7a9db8', '#7096b4', '#6489aa', '#587c9d', '#4b6d8e', '#3f5f80'][i] }); } });
  // The last city, far down the path it's walking.
  const city = put('city', 250, 40, 0, 500, 0, { op: .95, haze: 0, tint: '#ffb27a' }); city.drift = 0; city.a = -Math.PI / 2 + .36; city.g.renderOrder = -9.45;
  H.live.push((run, t, dt, cam) => {
    sky.dome.visible = false; for (const c of sky.cards) c.g.visible = false;
    const p = cam.c.position, depth = clamp(26 + cam.y * .24, 26, 74), y = cam.y - depth; dome.position.set(p.x, cam.y, p.z);
    for (const c of cards) { c.a += (c.drift * (1 + 1.5 * BREATH.value.y) - 9 * (H.view.rush || 0) * (c === city ? 0 : 1)) * dt / c.R; c.g.position.set(p.x + Math.cos(c.a) * c.R, c === city ? cam.y - 17 : y + c.y, p.z + Math.sin(c.a) * c.R); c.g.lookAt(p.x, c.g.position.y, p.z); c.g.visible = BREATH.value.z < .98; }
  });
}
// One of its two arms, out there beyond the body: it hangs from the bend over your head, folded
// like a mantis's, down into the cloud. Low down you see its forearm, from the chimney to the nest
// the elbow. Never more than a pale shape: nobody has to look at it.
const FORE = 86;
function arm(H) {
  // Its haze is the sky's, whatever you're standing in: the lung reddens everything near you, not a thing a hundred metres off.
  const air = Object.fromEntries(['Near', 'Far', 'Glow'].map(k => ['uFog' + k, { value: U['fog' + k].value.clone() }])), own = {}; air.uRim = { value: U.rim.value.clone() };
  const cool = { get: k => own[k] ||= (() => { const was = H.mats.get(k), m = was.clone(); m.customProgramCacheKey = was.customProgramCacheKey; m.onBeforeCompile = (q, o) => { was.onBeforeCompile(q, o); for (const u in air) if (q.uniforms[u]) q.uniforms[u] = air[u]; }; return m; })() };
  const r = new Rng(41), M = () => { const m = free(1.1); m.at(0, 0, 0); return m; }, done = m => m.build(cool, { cast: false });
  // Armor along a limb: plates that overlap like scales, each bent round it. x: where, y0 to y1: from top to bottom.
  const scales = (m, k, x, y0, y1, w0, w1, n, d) => { for (let q = 0; q < n; q++) { const u = (q + .5) / n, h = (y0 - y1) / n * 1.16, w = lerp(w0, w1, u); m.at(x(u), lerp(y0, y1, u), d + (1 - u)); m.plate(k, [[-w * .3, -h * .5], [w * .34, -h * .5], [w * .5, -h * .34], [w * .5, h * .4], [w * .3, h * .5], [-w * .5, h * .5], [-w * .5, -h * .3]], -2, 1.4, .6, { lift: (a, b) => (.5 - b / h) * 1.6 - (a / w) ** 2 * w * .5, strips: 5, side: 'plate_dark', tint: r.range(.85, 1.1), du: r.next() }); } m.at(0, 0, 0); };
  const lamps = (m, n, x, y0, y1, d) => { for (let q = 0; q < n; q++) if (r.chance(.7)) m.lamp(x + (q % 2) * 1.6, lerp(y0, y1, (q >> 1) / (n >> 1)), d, .7, .9, WARM, r.range(3, 6)); };
  // Its joints are the wheels it has everywhere, open between the spokes: in this haze only an outline tells you anything.
  const wheel = (m, x, y, R) => { const t = R * .2; m.at(x, y, 0); m.lathe('plate', [[R, -t], [R, t], [R * .74, t], [R * .74, -t], [R, -t]], 26); m.lathe('bronze', [[R * .26, -t], [R * .26, t * 1.5], [0, t * 1.5]], 14); for (let q = 0; q < 3; q++) { m.at(x, y, 0, Math.PI / 2 + q * 2.0944); m.plate('plate', [[R * .16, -R * .13], [R * .8, -R * .1], [R * .8, R * .1], [R * .16, R * .13]], -t, t * .8, .4); } m.at(0, 0, 0); };
  const upper = () => {   // no flesh on it: a short double strut to a second joint, and from there a mast straight up into the bend
    const m = M(), J = [-15, 41]; wheel(m, 0, 0, 14.5); for (const [a, b, d, R] of [[-6, -7, 2, 3.4], [6, 7, -1, 4.2]]) m.tube('plate_dark', [[a * .7 - 4, 12, d], [J[0] * .5 + a, J[1] * .55, d], [J[0] + b * .8, J[1] - 7, d]], R, 8);
    m.tube('bronze', [[-4.4, 12, 5], [J[0] * .5, J[1] * .5, 6], [J[0] + 1, J[1] - 8, 5]], 1.7, 7);
    wheel(m, J[0], J[1], 10); m.at(J[0], J[1], 0); m.lathe('plate_dark', [[6, 8], [8.6, 16], [9, 52], [14, 82], [19, 96]], 14, { axis: 'y', tint: 1.2 });
    scales(m, 'plate', () => J[0] + 2, J[1] + 88, J[1] + 40, 28, 19, 2, 8); scales(m, 'bone', () => J[0] + 1, J[1] + 36, J[1] + 12, 17, 15, 1, 8.4); lamps(m, 10, J[0] - 9, J[1] + 74, J[1] + 44, 9.6);
    for (let q = 0; q < 3; q++) m.tube('plate_dark', [[J[0] - 9, J[1] + 34 - q * 8, 2], [J[0] - 17 - q * 2.4, J[1] + 4 - q * 5, 2], [-16 - q * 2, 12 - q * 3, 2], [-12, 6, 2]], .6, 5);
    return done(m);
  };
  const fore = () => {   // two long slabs side by side, dark machinery between them
    const m = M(); m.lathe('plate_dark', [[4, -FORE + 7], [6.4, -FORE * .55], [6.8, -20], [5.4, -12]], 12, { axis: 'y', tint: 1.2 });
    scales(m, 'plate', u => 7.5 - u * 3, -14, -FORE * .82, 14, 9, 3, 5.5); scales(m, 'bone', u => -8 + u * 3.5, -24, -FORE + 5, 12, 8.5, 2, 5);
    for (let q = 0; q < 4; q++) m.tube('plate_dark', [[-4, -5 - q * 2, 2], [-13 - q * 1.7, -24 - q * 6, 1], [-12.5 - q, -50 - q * 5, 1], [-4, -FORE + 8 - q, 2]], .55, 5);
    lamps(m, 8, -1, -20, -52, 8.2); wheel(m, 0, -FORE, 8.6); return done(m);
  };
  // Four claws and one against them, longer than a street.
  const hand = () => {
    const m = M(); m.lathe('plate_dark', [[4, -25], [7, -16], [4.4, -7]], 10, { axis: 'y', tint: 1.1 }); scales(m, 'plate', u => 3 + u * 3, -7, -19, 11, 13, 1, 5); scales(m, 'bone', u => 5 + u * 2, -17, -30, 12, 10, 1, 5);
    for (const [x, y, l, k, z] of [[-6, -22, .86, -.12, 3], [0, -26, 1.12, -.02, 6], [6, -26, 1.2, .07, 4], [11, -21, 1, .2, 1]]) {
      const at = (a, b) => [x + k * b + a, y - b * l, z]; m.tube('plate_dark', [at(0, 0), at(3.4, 9), at(3.6, 19)], u => 2.5 - u * .5, 7); m.at(...at(3.4, 9)); m.lathe('bronze', [[2.9, -2], [2.9, 2.6], [0, 2.8]], 10); m.at(0, 0, 0);
      m.tube('bone', [at(3.4, 16), at(4.6, 27), at(3, 40), at(-1.6, 52), at(-8.4, 62)], u => lerp(3.1, .12, u ** 1.5), 7);
    }
    m.tube('plate_dark', [[-3, -8, 3], [-11, -12, 4], [-15, -20, 5]], u => 2.6 - u * .5, 7); m.tube('bone', [[-14.4, -18, 5], [-18, -28, 5], [-18.4, -40, 5], [-14.6, -53, 5]], u => lerp(3, .12, u ** 1.4), 7); return done(m);
  };
  const g = new THREE.Group(), top = upper(), F = new THREE.Group(), K = hand(); F.add(fore(), K); K.position.y = -FORE; K.scale.setScalar(1.22); g.add(top, F); H.group.add(g); let off = null;
  H.live.push((run, t, dt, cam) => {
    // Always on the right, beyond the body, and turned to you. Further off than it can be drawn: it passes
    // more slowly than you climb, with the elbow at your eyes at 145 metres. Whatever part of it is level with you keeps its place in the picture.
    const h = cam.head, sn = Math.sin(h), cs = Math.cos(h), f = H.path.faces[clamp(cam.face, 0, H.path.faces.length - 1)], up = (130 - cam.y) * .4 + 6, side = up > 0 ? Math.min(up, 74) * .5 : Math.min(-up, 41) * .3;
    const to = 88 * Math.min(1, cam.c.aspect / 1.7) + side - clamp(cam.x - (f.x0 + f.x1) / 2, -26, 26) * .25; off = off === null || dt > .2 ? to : damp(off, to, 1.1, dt);
    const s = u => Math.sin(t * .24 - u), sw = .02 * s(0), a = (off + 125 * sw) * (run.level.hand || 1); g.visible = BREATH.value.z < .9; if (BREATH.value.z < .01) { for (const k of ['Near', 'Far', 'Glow']) air['uFog' + k].value.copy(U['fog' + k].value); air.uRim.value.copy(U.rim.value); }
    g.position.set(cam.look.x + cs * a - sn * 158, cam.y + up, cam.look.z - sn * a - cs * 158); g.rotation.y = h;
    top.rotation.z = sw; F.rotation.z = -.48 + .035 * s(.9); K.rotation.z = .42 + .06 * s(1.8);
  });
}

// --- Air you can see -------------------------------------------------------------
// Streaks ride every wind zone at the wind's own speed; loose dust drifts toward
// the lungs on the in-breath and away from them on the out.
function weather(H) {
  const n = 170, S = Array.from({ length: n }, () => ({ x: 0, y: 0, d: 0, l: 0, t: 9 })), a = { x: 0, y: 0 }, R = (p, q) => p + (q - p) * Math.random(), M = Array.from({ length: 90 }, () => ({ x: 0, y: 0, d: 0, t: 9, l: 1 }));
  H.live.push((run, t, dt, cam) => {
    const D = H.view.draw, w = run.titan.wind, cx = cam.x, cy = cam.y, near = [...(run.level.air || []), ...(run.gusts || [])].filter(z => z.x1 > cx - 24 && z.x0 < cx + 24 && z.y1 > cy - 15 && z.y0 < cy + 15);
    for (const s of S) {
      s.t += dt;
      if (s.t > s.l) { if (!near.length || Math.abs(w) < .1 && !run.gusts?.length || Math.random() > .3) continue; const z = near[Math.floor(Math.random() * near.length)]; s.x = R(Math.max(z.x0, cx - 20), Math.min(z.x1, cx + 20)); s.y = R(Math.max(z.y0, cy - 13), Math.min(z.y1, cy + 13)); s.d = R(-3.4, 1.5); s.t = 0; s.l = R(.35, .8); s.h = R(.6, 1); s.o = R(0, 6); }
      airAt(run, s.x, s.y, a); const v = Math.hypot(a.x, a.y); if (v < 1) continue;
      const wx = a.x * 1.5 + Math.sin(t * 5 + s.o) * v * .06, wy = a.y * 1.25 + Math.cos(t * 4 + s.o) * v * .05; s.x += wx * dt; s.y += wy * dt;
      const k = Math.sin(Math.PI * Math.min(1, s.t / s.l)) * Math.min(1, v / 9) * s.h, L = a.y ? .2 : .11; D.streak(s.x - wx * L, s.y - wy * L, s.x, s.y, .015, a.y ? .1 : .055, w > 0 || a.y > 0 ? [.5, .7, .95] : [.9, .5, .34], k * (a.y ? .42 : .75), s.d);
    }
    // While it blows upward, arrows of steam rise in it, beside him if it's wide: it carries.
    for (const z of near) if (z.kind === 'shaft' && (z.v ? z.v[1] > 0 : w > .2)) {
      const x = clamp(run.p.x, z.x0 + Math.min(2, (z.x1 - z.x0) / 2), z.x1 - Math.min(2, (z.x1 - z.x0) / 2)), b = Math.max(z.y0 + 1, cy - 9), h = Math.min(z.y1, cy + 10) - b, k = z.v ? 1 : Math.min(1, w * 1.6), s2 = Math.min(1.25, (z.x1 - z.x0) * .22); if (h < 4) continue;
      for (let n = 0; n < 4; n++) { const u = (run.time * .42 + n / 4) % 1, y = b + h * u, a = Math.sin(Math.PI * u) * .8 * k; for (const e of [-1, 1]) for (const o of [0, .5]) D.streak(x + e * s2, y - s2 * .75 - o, x, y - o, .05, .1, [.62, .86, 1.05], a * (o ? .5 : 1), -.7); }
    }
    for (const z of near) if (z.kind === 'shaft' && (z.v || Math.abs(w) > .25) && Math.random() < .22) { const u = z.v ? 1 : w, x = R(z.x0 + .5, z.x1 - .5), y = R(Math.max(z.y0, cy - 12), Math.min(z.y1, cy + 8)); H.view.fx.smoke(x, y, 1, [.46, .54, .66], .3, { vy: (u > 0 ? 13 : -5) * Math.abs(u), w: .7, grow: 1.3, op: .26, life: .8, d: R(-3, -1) }); }
    for (const s of M) { // dust, everywhere
      s.t += dt; if (s.t > s.l) { s.x = cx + R(-19, 19); s.y = cy + R(-11, 11); s.d = R(-7, 4); s.t = 0; s.l = R(1.4, 3.4); s.o = R(0, 6); }
      s.d += w * 3.4 * dt; s.x += (Math.sin(t * .7 + s.o) * .5 + w * 1.2) * dt; s.y += (Math.cos(t * .6 + s.o) * .4 + Math.max(0, w) * 1.1) * dt;
      D.glow(s.x, s.y, .05 + .03 * Math.sin(s.o), BREATH.value.z > .5 ? [1.6, .7, .3] : [.8, .95, 1.15], .75 * Math.sin(Math.PI * s.t / s.l), s.d);
    }
  });
}

// Where the wind comes from: horns of gristle in the cage under every shaft, that
// gape as the breath comes out. And streamers somebody tied to the ribs to read
// it by. There are fewer of those the higher you get.
function vents(H) {
  const { path, level: L } = H, r = new Rng(17), flags = [], tip = new V3(), skin = lungSkin(H.mats, { power: 1.5, side: THREE.DoubleSide });
  for (const z of L.air) {
    const cx = (z.x0 + z.x1) / 2;
    if (z.kind === 'shaft' && !(H.inside && cx > H.inside.x0 && cx < H.inside.x1)) {
      const w = (z.x1 - z.x0) * .42, g = new THREE.Group(), m = free(1.4), prof = [[w * .5, -9], [w * .62, -5], [w * .74, -2.4], [w * .95, -.6], [w * 1.12, 0], [w * 1.02, .25], [w * .8, -.5], [w * .55, -2.6], [w * .4, -6]];
      m.lathe('membrane', prof, 22, { axis: 'y', shade: i => [.5, .7, 1, 1.5, 2.2, 2, 1.2, .8, .6][i] }); g.add(m.build({ get: () => skin }, { cast: false }));
      const b = free(); for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283; b.tube('bone', [[Math.cos(a) * w * .72, -5, Math.sin(a) * w * .72], [Math.cos(a) * w * 1.08, -1.5, Math.sin(a) * w * 1.08], [Math.cos(a) * w * 1.3, 1.1, Math.sin(a) * w * 1.3]], u => lerp(.34, .05, u), 6, { tint: .85 }); } for (const [y, k] of [[-6.4, .64], [-3.8, .74]]) { b.at(0, y, 0); b.lathe('bronze', [[w * k, -.3], [w * k * 1.12, -.2], [w * k * 1.12, .2], [w * k, .3]], 20, { axis: 'y', tint: 1.1 }); b.at(); }
      g.add(b.build(H.mats, { cast: false })); const y = z.y0 + 2.2; bend(path, cx, y, -5.4, g.position); g.rotation.set(.3, path.heading(cx), 0, 'YXZ'); H.group.add(g);
      const off = H.inside && Math.abs(path.face(cx).i - H.inside.face.i) > 1;   // from inside the lung the cage it sits in is gone
      H.live.push((run, t, dt, cam) => { g.visible = Math.abs(cam.y - y) < 40 && !(off && H.outOn === false); if (!g.visible) return; const o = Math.max(0, BREATH.value.y); g.scale.set(1 + .16 * o, 1 - .05 * o, 1 + .16 * o); if (o > .1) H.view.draw.glow(cx, y + .3, w * 1.7, [1, .42, .16], .3 * o, -4.2);
        // How long until it blows: his lungs fill, and one tip after the other lights up. All of them: now.
        const full = BREATH.value.x * 7.4, D = H.view.draw; for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283, on = clamp(full - i, 0, 1); if (on <= 0) continue; tip.set(Math.cos(a) * w * 1.3, 1.1, Math.sin(a) * w * 1.3).applyMatrix4(g.matrixWorld); D.world(GLOW, tip, .55 + .5 * o, o > .1 ? [.9, 1.2, 1.4] : WARM, (.55 + .35 * o) * on); } });
    }
    let best = []; for (const R of L.ribs) for (const e of [R.p[0], R.p.at(-1)]) if (e[1] > z.y0 - 2 && e[1] < z.y1) { const d = Math.max(z.x0 - e[0], e[0] - z.x1, 0); if (d < 6) best.push([d, e]); }
    best.sort((a, b) => a[0] - b[0]); for (const [, e] of best.slice(0, 3)) if (!path.faces.some(f => f.i > 7 && e[0] > f.x0) && r.next() > path.face(e[0]).i * .07 && !flags.some(q => q.x === e[0] && q.y === e[1])) flags.push({ x: e[0], y: e[1], z, a: -1.5, v: 0, n: r.range(0, 6), l: r.range(.8, 1.25) });
  }
  const m = H.batch(); for (const q of flags) { m.at(q.x, q.y, -2.5); m.tube('bronze', [[0, -.2, 0], [.04, 1.1, .02], [0, 2.3, 0]], .035, 5, { tint: 1.5 }); m.lathe('bronze', [[.07, 2.26], [.07, 2.36], [0, 2.4]], 6, { axis: 'y' }); m.at(); } H.add(m);
  const a = { x: 0, y: 0 }, K = 9, geo = new THREE.BufferGeometry(), n = flags.length * 2 * (K + 1) * 2, P = new Float32Array(n * 3), C = new Float32Array(n * 3), I = [], v = new V3();
  for (let f = 0; f < flags.length * 2; f++) for (let i = 0; i <= K; i++) { const o = (f * (K + 1) + i) * 2; for (const j of [0, 1]) C.set(f % 2 ? [.42, .17, .03] : [.72, .19, .05], (o + j) * 3); if (i < K) I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('color', new THREE.BufferAttribute(C, 3)); geo.setIndex(I);
  const cloth = new THREE.Mesh(geo, hook(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .9, metalness: 0, emissive: '#5a2410', emissiveIntensity: .5 }))); cloth.frustumCulled = false; H.group.add(cloth);
  H.live.push((run, t, dt, cam) => {
    flags.forEach((q, f) => {
      if (Math.abs(q.x - cam.x) > 28 || Math.abs(q.y - cam.y) > 20) return;
      airAt(run, clamp(q.x, q.z.x0 + 1.4, q.z.x1 - 1.4), clamp(q.y + 2, q.z.y0 + 1, q.z.y1 - 1.5), a); const w = run.titan.wind, ax = a.x + w * 2.4, ay = a.y * .8 - 1.6, vv = Math.hypot(ax, ay), to = Math.atan2(ay, ax);
      let d = to - q.a; d = Math.atan2(Math.sin(d), Math.cos(d)); q.a += d * Math.min(1, dt * (2 + vv * .3)); q.v = damp(q.v, vv, 3, dt);
      for (let s = 0; s < 2; s++) { let x = q.x, y = q.y + 2.26 - s * .24; for (let i = 0; i <= K; i++) { const e = Math.sin(t * (5 + q.v * .55) - i * .9 + q.n + s) * (.12 + .32 * Math.min(1, q.v / 14)) * (i + 1) / 6, A = q.a + e, h = .1 * (1 - i / K * .55), o = ((f * 2 + s) * (K + 1) + i) * 2; for (const j of [0, 1]) { path.at(x - Math.sin(A) * h * (j ? 1 : -1), y + Math.cos(A) * h * (j ? 1 : -1), -2.45 + Math.sin(t * 6 - i + q.n) * .08, v); P.set([v.x, v.y, v.z], (o + j) * 3); } x += Math.cos(A) * .27 * q.l; y += Math.sin(A) * .27 * q.l; } }
    });
    geo.attributes.position.needsUpdate = true; if (!((H.tick = (H.tick || 0) + 1) % 2)) geo.computeVertexNormals();
  });
}
when('breath', (v, e, run, fx, cam) => {
  if (run.level.theme !== 'ribs') return;
  for (const z of run.level.air || []) if (z.kind === 'shaft' && z.x1 > cam.x - 20 && z.x0 < cam.x + 20 && z.y1 > cam.y - 14 && z.y0 < cam.y + 14) { const cx = (z.x0 + z.x1) / 2, w = (z.x1 - z.x0) / 2, y = Math.max(z.y0 + 1, cam.y - 10); for (let i = 0; i < (e.dir > 0 ? 12 : 5); i++) fx.smoke(cx + (Math.random() * 2 - 1) * w, y + Math.random() * 2, 1, [.5, .56, .66], .8, { vy: e.dir > 0 ? 9 + Math.random() * 11 : -5, w: .8, op: .34, life: 1.3, d: -2.5 }); }
});

// ----------------------------------------------------------------------------------
THEMES.ribs = H => {
  const { path, level: L, run } = H, N = path.faces.length;
  // How high the route is at any x. The background follows it round the body.
  const hs = path.faces.map(f => { const q = L.floors.filter(o => (o.x0 + o.x1) / 2 > f.x0 && (o.x0 + o.x1) / 2 < f.x1); return q.length ? (Math.min(...q.map(o => o.y0)) + Math.max(...q.map(o => o.y1))) / 2 : null; });
  hs.forEach((h, i) => { if (h === null) { let a = i, b = i; while (hs[a] === null) a--; while (hs[b] === null) b++; hs[i] = lerp(hs[a], hs[b], (i - a) / (b - a)); path.faces[i].bare = true; } });
  const way = x => { let i = path.faces.findIndex(f => x < f.x1); if (i < 0) i = N - 1; const f = path.faces[i], u = (x - f.x0) / f.w - .5, j = clamp(i + Math.sign(u), 0, N - 1); return lerp(hs[i], hs[j], Math.abs(u)); };
  // Middle of the body: average of each face's own idea of it.
  const c = new V3(), q = new V3(); path.faces.forEach(f => c.add(path.at((f.x0 + f.x1) / 2, 0, -40, q))); c.multiplyScalar(1 / N);
  const lung = L.floors.find(f => f.sac), face = lung && path.faces.find(f => lung.x0 >= f.x0 && lung.x0 < f.x1);
  H.inside = face && { x0: face.x0 + 1.5, x1: face.x1 - 1.5, y0: 63, y1: 111, face };
  const skin = lungSkin(H.mats, { power: 1.15, swell: .3 }), soft = lungSkin(H.mats, { power: .5, deep: .12 }), root = H.inside && (H.inside.root = path.at(H.inside.x1 - 6, H.inside.y1 - 3, -4, new V3())), wet = root && lungSkin(H.mats, { tex: 'lung', root, veins: 1.1, power: .24, deep: .22, soft: 1 }), within = f => H.inside && f.x0 > face.x0 - 2 && f.x1 < face.x1 + 5 ? wet : soft;

  heavens(H); arm(H); const roads = [];
  L.ribs.forEach((R, i) => {
    const n = H.group.children.length; road(H, R); roads.push([path.face((R.p[0][0] + R.p.at(-1)[0]) / 2).i, H.group.children.slice(n)]); if (!R.nest && !R.brittle && !R.half) return;
    const parts = H.group.children.slice(n), jolt = (gs, k, t) => { for (const g of gs) g.position.set(Math.sin(t * 71) * .12 * k, Math.sin(t * 83 + 1) * .16 * k - k * k * .3, 0); };
    if (!R.nest) { H.live.push((r, t) => { const f = r.T.floors.find(q => q.rib === i), D = r.boss?.doomed; for (const g of parts) g.visible = f.live; jolt(parts, D?.rib === i && !D.done && D.k || 0, t); }); return; }
    // The nest loses mouthfuls. While one is shaking loose, and after, the rib is
    // drawn as what's left of it.
    const from = R.p[0][0], to = R.p.at(-1)[0], yAt = x => { for (let k = 1; k < R.p.length; k++) if (x <= R.p[k][0]) { const [a, c] = [R.p[k - 1], R.p[k]]; return lerp(a[1], c[1], (x - a[0]) / (c[0] - a[0])); } return R.p.at(-1)[1]; };
    const piece = (a, z) => { const m = H.group.children.length; road(H, { ...R, p: [[a, yAt(a)], ...R.p.filter(q => q[0] > a + .2 && q[0] < z - .2), [z, yAt(z)]], base: a > from + .1 ? null : R.base, tip: z < to - .1 ? null : R.tip }); return H.group.children.slice(m); };
    let sig = '', rest = [], loose = [];
    H.live.push((r, t) => {
      const b = r.boss, D = b?.doomed?.rib === i && !b.doomed.done ? b.doomed : null, holes = b?.holes || [], now = holes.length + (D ? 'x' : '');
      if (now !== sig) {
        for (const g of [...rest, ...loose]) { H.group.remove(g); g.traverse(o => o.geometry?.dispose()); } rest = []; loose = []; sig = now;
        if (now !== '0') { let x = from; for (const h of [...holes, ...(D ? [D] : [])].sort((a, c) => a.x0 - c.x0)) { if (h.x0 - x > .5) rest.push(...piece(x, h.x0)); if (h === D) loose = piece(h.x0, h.x1); x = h.x1; } if (to - x > .5) rest.push(...piece(x, to)); }
      }
      const live = r.T.floors.some(q => q.rib === i && q.live), whole = sig === '' || sig === '0', k = b?.crack || 0;
      for (const g of parts) g.visible = live && whole; for (const g of rest) g.visible = live; for (const g of loose) g.visible = live;
      jolt(parts, k, t); jolt(rest, k, t); jolt(loose, D ? D.k : k, t);
    });
  });
  const mark = H.group.children.length; cage(H, way); column(H, c, H.lo - 20, H.hi + 20); farside(H, c, H.lo - 10, H.hi + 10); const outside = H.group.children.slice(mark);
  const lobes = [];
  path.faces.forEach((f, i) => {
    if (H.inside?.face === f) return;
    const mid = (f.x0 + f.x1) / 2, y = hs[i], r = new Rng(i * 7 + 3), far = L.lair && f.x1 > L.lair.nest.x0 + 1 ? -11 : 0;
    lobes.push(lobe(H, skin, mid - f.w * .22 + r.range(-2, 2), y - 3, -23 + far, 11.5, 17, 9.5, i * 5 + 1),
      lobe(H, skin, mid + f.w * .24 + r.range(-2, 2), y + 11, -24 + far, 10.5, 15, 9, i * 5 + 2));
  });
  if (L.lair) gullet(H, L.lair.mouth);
  if (H.inside) { // the same lung from outside: a skin that comes off as you turn the corner into it
    const I = H.inside, m = (I.x0 + I.x1) / 2, w = (I.x1 - I.x0) / 2, y = (I.y0 + I.y1) / 2, L1 = lobe(H, skin, m - w * .36, y - 2, -11, w * .78, 27, 17, 61), L2 = lobe(H, skin, m + w * .4, y + 6, -12, w * .7, 23, 16.5, 64);
    H.live.push((r, t, dt, cam) => { const near = Math.max(0, I.x0 - r.p.x, r.p.x - I.x1), on = !(cam.face === I.face.i || (cam.turn && near < 6)); L1.visible &&= on; L2.visible &&= on; });
  }
  if (H.inside) { chamber(H, H.inside); const I = H.inside, all = [...outside, ...lobes]; H.live.push((r, t, dt, cam) => { const on = !(cam.face === I.face.i && !cam.turn && r.p.y > I.y0 - 4 && r.p.y < I.y1 + 6); if (on !== H.outOn) { H.outOn = on; for (const g of outside) g.visible = on; for (const [i, l] of [...roads, ...H.perFace.entries()]) if (Math.abs(i - I.face.i) > 1) for (const g of l) g.visible = on; } if (!on) { for (const g of lobes) g.visible = false; for (const [i, l] of roads) if (Math.abs(i - I.face.i) > 1) for (const g of l) g.visible = false; } }); }   // without the cage, roads further off would hang in the sky
  for (const f of run.T.floors) if (f.pad) shelf(H, f, within(f)); else if (f.sac) sac(H, f, within(f));
  vents(H); weather(H);
  const m0 = { ...H.view.sky.m };
  let warm = false, first = null;
  DAWN.value.set(1e4, 1);
  H.live.unshift((r, t, dt, cam) => {
    if (!warm) { // build every shader now, behind the title card, not as you turn into the lung
      warm = true; const V = H.view, hid = []; H.group.traverse(o => { if (!o.visible) { hid.push(o); o.visible = true; } }); const hot = new THREE.Group(); hot.add(new THREE.Mesh(new THREE.BoxGeometry(.01, .01, .01), H.mats.get('bone'))); flash(hot, { flash: 1 }); for (const k of ['bone', 'guts', 'dark']) { const q = edged(H.mats.m[k]), box = new THREE.BoxGeometry(.01, .01, .01); box.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(72).fill(1), 3)); for (const o of [new THREE.Mesh(box, q), new THREE.InstancedMesh(box, q, 1)]) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; hot.add(o); } } hot.position.copy(cam.look); V.scene.add(hot); V.r.setRenderTarget(V.post.main); V.r.compile(V.scene, cam.c); V.scene.remove(hot); V.r.setRenderTarget(null); for (const o of hid) o.visible = false;
      const load = () => { const seen = new Set(), up = q => { if (q?.isTexture && q.image && !seen.has(q)) { seen.add(q); V.r.initTexture(q); } };
      V.scene.traverse(o => { for (const q of [o.material].flat()) if (q) { for (const k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap']) up(q[k]); if (q.uniforms) for (const k in q.uniforms) up(q.uniforms[k]?.value); } }); }; Promise.all(pending).then(load);
      if (L.lair) import('../bosses/wyrm.js').then(w => w.prime(V));
    }
    const b = BREATH.value, I = H.inside, p = r.p, S = H.view.sky; H.view.hull.lung = I;
    // Out of the hatch into the dark, small under the whole cage, and the first
    // breath lights it from below. Moving on ends it.
    if (first === null && r.time > 0) first = cam.wide > .5 && r.time < 1;
    if (first) {
      const go = p.x > L.start.x + 4 || r.time > 4.5; cam.hold = go ? null : { view: 44, x: p.x + 13, y: p.y + 13, k: 1 };
      DAWN.value.x = lerp(-24, 50, clamp((r.time - 1.5) / 3.1, 0, 1)); if (r.time > 4.6) { first = false; DAWN.value.x = 1e4; }
    }
    DAWN.value.y = damp(DAWN.value.y, 1 - .72 * (r.hush || 0), 3, dt || 1);
    b.x = fill(r.titan.breath); b.y = r.titan.wind; b.w = damp(b.w, r.boss?.heat || (first ? .5 : 0), 4, dt || 1);
    b.z = damp(b.z, I && p.x > I.x0 - 1 && p.x < I.x1 + 1 && p.y > I.y0 && p.y < I.y1 + 4 ? 1 : 0, 5, dt || 1);
    EDGE.value.setRGB(lerp(.62, 1.05, b.z), lerp(.8, .74, b.z), lerp(1, .5, b.z));
    for (const [f, o] of H.view.foes.live) if (o.g && !o.edged && !(f.flash > 0)) { o.edged = true; o.g.traverse(edge); }
    const k = b.z, M = S.m; if (M.sky !== 'sky_above') return;
    tint(U.fogNear.value, '#0d1c33', '#2a0a0c', k); tint(U.fogFar.value, '#335a86', '#6a1f14', k); tint(U.fogGlow.value, '#4f8db4', '#ff7a3a', k); tint(U.rim.value, '#8fc0ff', '#ff9a66', k);
    tint(S.hemi.color, '#6f97d0', '#b0605a', k); tint(S.hemi.groundColor, '#2a2230', '#5a1c10', k); tint(S.key.color, '#dfe9ff', '#ffdcc4', k); S.hemi.intensity = lerp(1.5, 1.5 + .7 * b.x, k); S.key.intensity = lerp(M.keyP, 1.7 + .6 * b.x, k);
  });
};
// FEVER's own ledges: a slab of bone on bronze ribs, with the same bright lip as
// everywhere else, so what you can stand on never changes its look.
THEMES.ribs.walk = function (m, f) {
  const wide = f.x1 - f.x0, big = f.look === 'plate', deep = big ? 1.05 : .75, back = big ? -4.4 : -3.1, th = big ? 1.15 : .62, xs = this.cuts(f.x0, f.x1, 1.6), y = x => lerp(f.y0, f.y1, (x - f.x0) / wide), n = xs.length - 1;
  const belly = x => { const u = (x - f.x0) / wide, e = Math.sqrt(Math.max(0, 1 - Math.abs(2 * u - 1) ** 5)); return th * (.45 + .55 * e) * (1 + .1 * Math.sin(x * 2.1)); };
  const row = (d, k) => xs.map(x => [x, y(x) - belly(x) * k, d]);
  m.grid('bone', [row(back, 1), row(-1.2, 1.12), row(deep - .5, .98), row(deep - .1, .62), row(deep, .2), row(deep - .02, .12)], { shade: r => [.3, .4, .55, .9, 1.25, 1.35][r], uv: (r, c) => [xs[c] / 4, r * .16] });
  m.grid('deck_calm', [row(deep - .12, 0), row(-.8, 0), row(back, 0)], { shade: r => [1.3, 1, .5][r], uv: (r, c) => [xs[c] / 6, [.12 - deep, .8, -back][r] / 6], hue: [1.05, 1.1, 1.15] });
  m.grid('bone', [row(deep + .03, .16), row(deep + .02, .02), xs.map(x => [x, y(x) + .025, deep - .26])], { shade: r => [1.7, 3.1, 2.5][r], hue: [1, 1.03, 1.06], uv: (r, c) => [xs[c] * .3, r * .02] });
  for (const [x, s] of [[f.x0, -1], [f.x1, 1]]) { const h = belly(x), q = [[x, y(x) - h, back], [x, y(x) - h * .8, deep - .15], [x, y(x) - .02, deep - .03], [x, y(x), back]]; m.poly('bone', s < 0 ? q : q.reverse(), { tint: .8 }); }
  for (let i = big ? 1 : 0; i < n + 1; i += big ? 2 : Math.max(1, n)) { const x = clamp(xs[i], f.x0 + .22, f.x1 - .22); if (this.nearBend(x, .4)) continue; const h = belly(x); m.at(x, y(x), 0); m.box('bronze', -.17, -h - .07, back + .3, .17, -.1, deep + .06, .05, { tint: 1.25 }); m.bolt(0, -h * .5, deep + .06, .07); m.tube('bone', [[0, -h, deep - .6], [0, -h - .55, -.8], [0, -h - 1.5, back + .2]], u => lerp(.17, .1, u), 6, { tint: .7 }); m.at(); this.feet.push({ x, y: y(x) - h - 1.5, d: back + .2, of: f }); }
  for (let x = f.x0 + 1.1; x < f.x1 - .6; x += 2.2) if (!this.nearBend(x, .3)) { m.at(x, y(x) - belly(x) * .55, deep - .02); m.lamp(0, 0, .07, .14, .07, WARM, 4.5); m.at(); }
  if (big) { for (const h of [.55, 1.05]) m.tube('bronze', xs.map(x => [x, y(x) + h, back + 1]), .03, 5); for (const x of xs) { m.at(x, y(x), back + 1); m.tube('bronze', [[0, 0, 0], [0, 1.05, 0]], .035, 5); m.at(); } }
};
const cA = new THREE.Color(), cB = new THREE.Color();
const tint = (c, a, b, k) => c.copy(cA.set(a)).lerp(cB.set(b), k);

// --- Props --------------------------------------------------------------------------
// The way on, painted by somebody who found it: an arrow that doubles back and up,
// on a plate, and the lamps they strung along the bone behind them to the rungs.
// A string of lamps, from where you stand up to where you can't see yet. While the breath blows
// past it the light runs up it, and that's the moment to go.
PROPS.ribLine = (H, m, q) => {
  const [X, Y] = q.to, n = q.n || 6, d = q.d ?? -1.9, k = free(3), N = 28, at = u => [lerp(q.x, X, u) + 1.5 * Math.sin(Math.PI * u), lerp(q.y, Y, u)], L = Array.from({ length: n }, (_, i) => at((i + .6) / n));
  k.tube('plate_dark', Array.from({ length: N + 1 }, (_, i) => { const p = bend(H.path, ...at(i / N), d); return [p.x, p.y, p.z]; }), .05, 5, { tint: 1.3 });
  for (const [x, y] of L) { const p = bend(H.path, x, y, d); k.at(p.x, p.y, p.z, 0, 1, H.path.heading(x)); k.box('bronze', -.2, .16, -.16, .2, .28, .16, .03, { tint: 1.5 }); k.box('bronze', -.16, -.34, -.12, .16, -.27, .12, .02, { tint: 1.5 }); k.lamp(0, -.06, .1, .28, .38, WARM, 5); k.at(); }
  for (const [x, y] of [[q.x, q.y], [X, Y]]) { const p = bend(H.path, x, y, d); k.at(p.x, p.y, p.z); k.lathe('bronze', [[.2, -.14], [.2, .14]], 9, { axis: 'x' }); k.at(); }
  H.add(k);
  H.live.push((run, t) => {
    if (Math.abs(run.p.x - q.x) > 40 || Math.abs(run.p.y - (q.y + Y) / 2) > 34) return; const D = H.view.draw, w = clamp(run.titan.wind * 1.6, 0, 1), u = t * 1.5 % 1.35;
    L.forEach(([x, y], i) => { const go = w * Math.exp(-((((i + .5) / n - u) / .13) ** 2)); D.glow(x, y - .06, 1.1 + 1.5 * go, WARM, .2 + .12 * w + .75 * go, d + .3); });
  });
};
PROPS.ribWay = (H, m, q) => {
  const c = document.createElement('canvas'); c.width = 768; c.height = 512; const g = c.getContext('2d'), r = new Rng(31); g.strokeStyle = '#f2e6c8'; g.lineCap = g.lineJoin = 'round';
  const brush = (pts, w) => { for (let k = 0; k < 20; k++) { g.lineWidth = 8; g.globalAlpha = r.range(.45, 1); g.beginPath(); pts.forEach(([x, y], i) => { const X = x + (k - 10) * w / 25 + r.range(-2, 2), Y = y + (k - 10) * w / 25 + r.range(-3, 3); i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.stroke(); } };
  brush([[700, 400], [480, 418], [300, 410], [206, 372], [176, 290], [172, 110]], 52); brush([[60, 226], [168, 82], [286, 214]], 52);   // back the way you came, and up
  brush([[400, 110], [408, 240], [470, 290], [534, 236], [540, 106]], 30); brush([[604, 296], [600, 110], [700, 122], [712, 184], [664, 214], [606, 210]], 30);   // UP
  g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 420; i++) { g.globalAlpha = r.range(.2, .9); const s = r.next() ** 4 * 20 + 1; g.beginPath(); g.ellipse(r.range(0, 768), r.range(0, 512), s, s * r.range(.2, 1), r.range(0, 3), 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const w = 3.9, h = 2.6, d = -2.5, y = q.y + 3.1, k = free(4), top = (x, y0) => y0 || (H.run.T.ground(x, q.y + 9, 0)?.y ?? q.y) + 2.7;
  const B = H.path.at(q.x, y, d - .1, new V3()); k.at(B.x, B.y, B.z, -.04, 1, H.path.heading(q.x)); k.plate('plate_dark', [[-w * .54, -h * .5], [w * .5, -h * .52], [w * .55, h * .4], [w * .44, h * .54], [-w * .52, h * .5]], -.4, 0, .12, { tint: 1.3 }); for (const [a, b] of [[-.46, -.42], [.44, -.44], [.42, .42], [-.45, .42]]) k.bolt(a * w, b * h, 0, .09);
  for (const a of [-1.2, 1.2]) k.tube('bronze', [[a, -h * .4, -.3], [a * 1.04, -h - 1.3, -.4]], .1, 6, { tint: 1.1 }); k.at();
  const me = new THREE.Mesh(new THREE.PlaneGeometry(w, h), hook(new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: .9, metalness: 0, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .22, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }))); H.path.at(q.x, y, d + .04, me.position); me.rotation.set(0, H.path.heading(q.x), 0); me.rotateZ(-.04); me.receiveShadow = true; H.group.add(me);
  const at = [[q.x + w * .4, y + h * .62], ...q.lamps.map(([x, v]) => [x, top(x, v)])], P = at.map(([x, v]) => bend(H.path, x, v, d + .2));
  P.forEach((p, i) => { // each on its own bent post, cable between them
    const [x, v] = at[i]; if (i && !q.lamps[i - 1][1]) { const f = bend(H.path, x, v - 3.6, d); k.tube('bronze', [[f.x, f.y, f.z], [p.x, p.y + .25, p.z]], .06, 5, { tint: 1.1 }); }
    if (i) { const o = P[i - 1], mid = o.clone().lerp(p, .5); mid.y -= Math.min(1, o.distanceTo(p) * .16); k.tube('plate_dark', [o, mid.clone().lerp(o, .5).setY(lerp(mid.y, o.y, .3)), mid, mid.clone().lerp(p, .5).setY(lerp(mid.y, p.y, .3)), p].map(v => [v.x, v.y, v.z]), .035, 5, { tint: 1.2 }); }
    k.at(p.x, p.y, p.z, 0, 1, H.path.heading(x)); k.box('bronze', -.2, .1, -.16, .2, .2, .16, .03, { tint: 1.4 }); k.box('bronze', -.16, -.3, -.12, .16, -.24, .12, .02, { tint: 1.4 }); k.lamp(0, -.07, .13, .26, .3, WARM, 7); k.at();
  });
  H.add(k);
  H.live.push(run => { if (Math.abs(run.p.y - q.y) < 22 && Math.abs(run.p.x - q.x) < 48) for (const [x, v] of at) H.view.draw.glow(x, v - .07, 1.5, WARM, .2, d + .4); });
};
// Boots, in pairs, all pointing the way they were going. One long row along the
// walkway, oldest first, and more on the rails behind. The last place is empty.
const AGES = [[.5, .66, .68], [.95, .95, .86], [1.4, 1.16, .82], [1.95, 1.4, .9]], LOOK = { value: new THREE.Vector4() };
PROPS.ribBoots = (H, m, q) => {
  const S = H.view.suitSheet, f = S?.frames?.boots; if (!f) return;
  const r = new Rng(99), y = x => { const o = H.run.T.ground(x, q.y + 3, 0); return o ? o.y : q.y; }, px = S.ppu, W = f.w / px, T = f.h / px, u0 = f.x / S.width, u1 = (f.x + f.w) / S.width, v1 = 1 - f.y / S.height, v0 = 1 - (f.y + f.h) / S.height;
  const sets = AGES.map(() => ({ P: [], N: [], U: [], I: [] })), A = new V3(), B = new V3(), out = new V3();
  const pair = (x, up, d, age, k) => { // a flat painting, standing on its soles
    const g = sets[age], n = g.P.length / 3, h = y(x) + up - (T - (f.ay + f.foot) / px) * k - .02; H.path.at(x - W * k / 2, h, d, A); H.path.at(x + W * k / 2, h, d, B); out.set(-(B.z - A.z), 0, B.x - A.x).normalize(); if (out.dot(H.path.at(x, h, d + 1, new V3()).sub(A)) < 0) out.negate();
    for (const [e, t, u, v] of [[A, 0, u0, v0], [B, 0, u1, v0], [B, T * k, u1, v1], [A, T * k, u0, v1]]) { g.P.push(e.x, e.y + t, e.z); g.N.push(out.x, out.y, out.z); g.U.push(u, v); }
    g.I.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  const n = Math.round((q.to - q.x) / 1.18), age = u => clamp(Math.floor(u * 3.6 + r.range(-.45, .45)), 0, 3);
  for (let i = 0; i < n; i++) pair(lerp(q.x, q.to, (i + .5) / n) + r.range(-.05, .05), 0, -1.12 + r.range(-.05, .05), age(i / n), 1);
  const g = free(4), rails = [[-2.2, .98, .3], [-2.9, 1.86, .1]]; // two rails behind, set back and higher
  for (const [d, up] of rails) {
    const C = []; for (let x = q.x - .8; x <= q.to + 1; x += 1.6) C.push({ p: H.path.at(x, y(x) + up - .03, d - .06, new V3()), w: .34, h: .12 }); sweep(g, 'bone', C, { tint: .7 });
    for (let x = q.x - .2; x < q.to + .6; x += 3.6) { const p = H.path.at(x, y(x), d - .14, new V3()); g.at(p.x, p.y, p.z); g.tube('bone', [[0, 0, 0], [.05, up * .5, -.06], [0, up, 0]], .07, 6, { tint: .65 }); } g.at();
  }
  for (const [d, up, o] of rails) for (let x = q.x + o; x < q.to; x += 1.04) if (!r.chance(.05)) pair(x + r.range(-.08, .08), up, d, clamp(age((x - q.x) / (q.to - q.x)) - 1, 0, 2), .94);
  { const x = q.to + .62, v = H.path.at(x, y(x) + .02, -1.12, new V3()); g.at(v.x, v.y, v.z, 0, 1, H.path.heading(x)); g.box('bronze', -.4, 0, -.2, .4, .035, .2, .01, { tint: 1.6 }); g.lamp(0, .62, -.3, .16, .05, WARM, 5); g.tube('bronze', [[0, .03, -.3], [0, .6, -.3]], .025, 5, { tint: 1.2 }); g.at(); } // one more place
  H.add(g);
  sets.forEach((g, i) => {
    if (!g.I.length) return; const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(g.P, 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute(g.N, 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(g.U, 2)); b.setIndex(g.I);
    const o = new THREE.Mesh(b, hook(new THREE.MeshStandardMaterial({ map: S.map, normalMap: S.normal, color: new THREE.Color(...AGES[i]), alphaTest: .4, roughness: .9, metalness: 0, emissive: new THREE.Color(...AGES[i]), emissiveMap: S.map, emissiveIntensity: .16, side: THREE.DoubleSide }), s => {
      s.uniforms.uLook = LOOK; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uLook;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float n = distance(vWorld.xz, uLook.xz) / 5.; totalEmissiveRadiance *= 1. + uLook.w * vec3(4.6, 3.7, 2.5) * exp(-n * n); }');
    })); o.material.customProgramCacheKey = () => 'ribBoots'; o.castShadow = o.receiveShadow = true; H.group.add(o);
  });
  // Whatever you stand in front of comes up out of the dark a little.
  H.live.push((run, t, dt) => { const p = run.p, v = H.path.at(p.x, p.y, 0, A); LOOK.value.set(v.x, v.y, v.z, damp(LOOK.value.w, run.hush || 0, 3, dt || 1)); });
};
