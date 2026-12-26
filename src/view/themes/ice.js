import { THREE, U, hook } from '../shared.js';
import { THEMES, BLOCKS } from '../hull.js';
import { MOODS } from '../sky.js';
import { shell } from '../shell.js';
import { PROPS } from '../props.js';
import { Mesher, WARM } from '../mesher.js';
import { when } from '../events.js';
import { Rng, lerp, clamp, smooth, damp } from '../../core/math.js';
import { TELL, SHAKE, tip } from '../../sim/chill.js';
import { calm } from '../../ui/dom.js';

// CHILLS. The titan's shoulder half an hour before dawn, above the weather. Dark
// frosted armor, snow on everything you can stand on, and northern lights in violet,
// rose and white. Clear ice holds until it shivers: its cracks light up first.
const V3 = THREE.Vector3, UP = new V3(0, 1, 0);
MOODS.ice = { sky: 'sky_aurora', near: '#0b0d24', far: '#3d3c78', glow: '#c9709a', key: '#d9d6ff', keyP: 2.5, hemi: ['#6d6cc4', '#241630'], hemiP: 1.35, rim: '#b9a2ff', rain: 0, wet: .1, fog: [30, 180, .86], expo: 1.25 };
const FREE = { bends: [], span: () => ({ x: 0, px: 0, pz: 0, c: 1, s: 0 }), mitre: (x, y, d, o) => o.set(x, y, d) };
const free = (uvk = 1) => { const m = new Mesher(FREE); m.uvk = uvk; m.at(0, 0, 0); return m; };
// x: how close the next shiver is, y: how hard it's shaking, z: the lights in the sky
const CHILL = { value: new V3(0, 0, .5) };
const AMBER = [1.25, .5, .16], FROST = [1.19, 1.17, 1.5];

// --- Two surfaces of our own ----------------------------------------------------------
// Ice: dark inside, bright where you look along it. Two kinds: iceSkin stays where it
// is. iceLoose is whatever comes down, and its cracks and edges glow before it does.
function skins(H) {
  const M = H.mats.m, b = M.ice; if (M.iceSkin) return;
  const make = (loose, b = M.ice) => { const ice = s => {
    s.uniforms.uChill = CHILL;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uChill;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        ${loose ? '{ float w = .7 + .3 * sin(uTime * 37. + vWorld.x * 2.1 + vWorld.y * 3.), e = max(totalEmissiveRadiance.b, totalEmissiveRadiance.g); totalEmissiveRadiance = mix(totalEmissiveRadiance * vec3(.5, .45, .9), vec3(3.6, 1.15, .22) * (e * 1.6 + .035) * w, uChill.x); }' : 'totalEmissiveRadiance *= vec3(.4, .36, .75);'}`)
      .replace('#include <opaque_fragment>', `
        { vec3 vv = normalize(vViewPosition); float nv = clamp(dot(normal, vv), 0., 1.), fr = pow(1. - nv, 2.4); vec3 wn = inverseTransformDirection(normal, viewMatrix);
          outgoingLight += vec3(.55, .46, 1.) * fr * .55 + diffuseColor.rgb * vec3(.42, .36, .8) * (.35 + .5 * nv) + vec3(.9, .42, .7) * pow(max(0., -wn.y), 1.5) * .10 + vec3(.75, .8, 1.) * pow(max(0., wn.y), 3.) * .28; ${loose ? 'outgoingLight += vec3(2.3, .74, .14) * pow(1. - nv, 1.6) * uChill.x * .8;' : ''} }
        #include <opaque_fragment>`);
  }; ice.key = loose ? 'iceLoose' : 'iceSkin'; return hook(new THREE.MeshStandardMaterial({ map: b.map, normalMap: b.normalMap, emissiveMap: b.emissiveMap, emissive: new THREE.Color(1, 1, 1), roughness: .2, metalness: 0, vertexColors: true, normalScale: new THREE.Vector2(.9, .9) }), ice); };
  M.iceSkin = make(false); M.iceLoose = make(true); M.iceTall = make(true, M.ice_tall || b);
  const s0 = M.snow, snow = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        { vec3 q = vWorld; float a = sin(q.x * 3.1 + q.z * 2.3 + sin(q.x * .9 + q.z) * 1.7), c = fract(sin(dot(floor(q.xz * 26.), vec2(12.9, 78.2))) * 43758.5); diffuseColor.rgb *= ${s0 ? '1.' : '.9 + .1 * a'}; diffuseColor.rgb += step(.992, c) * .5; }`);
  }; snow.key = 'snowSkin';
  M.snowSkin = hook(new THREE.MeshStandardMaterial({ map: s0?.map || null, normalMap: s0?.normalMap || null, color: s0 ? '#ffffff' : '#ccd3f0', roughness: .92, metalness: 0, vertexColors: true, emissive: '#4b4c8c', emissiveIntensity: .34 }), snow);
}

// --- What you stand on ----------------------------------------------------------------
const slope = f => x => lerp(f.y0, f.y1, (x - f.x0) / (f.x1 - f.x0 || 1));
const wob = (x, k = 1) => (Math.sin(x * 2.3 * k + 1.7) + Math.sin(x * 5.1 * k) * .5 + Math.sin(x * 11.7 * k + .6) * .25) / 1.75;
// A drift lying on a deck: flat where you walk, a soft bright lip over the edge.
function drift(m, f, back = -3.6, front = 1.05, y = slope(f), xs) {
  const X = xs || Array.from({ length: Math.max(2, Math.ceil((f.x1 - f.x0) / .55)) + 1 }, (_, i, a) => lerp(f.x0, f.x1, i / Math.max(2, Math.ceil((f.x1 - f.x0) / .55))));
  const P = [[back, .16, .55], [back * .55, .05, .8], [-.4, 0, 1.12], [front - .3, -.005, 1.35], [front - .06, -.05, 1.9], [front, -.17, 1.6], [front - .12, -.34, .8]];
  m.grid('snowSkin', X.map(x => P.map(([d, dy], j) => { const w = wob(x) * (j > 3 ? .09 : 0), hang = j > 4 ? -.1 * (.5 + .5 * wob(x, .7)) : 0; return [x, y(x) + dy + hang, d + w]; })), { shade: (r, c) => P[c][2] });
}
function walk(m, f) {
  if (f.arm || f.sheet) return;
  const y = slope(f), w = f.x1 - f.x0, c = (f.x0 + f.x1) / 2, xs = this.cuts(f.x0, f.x1, 2.4);
  if (f.look === 'frost') return;   // slabs(): each in two halves
  const warm = f.look === 'warm', th = warm ? .5 : .95, back = -3.6, front = warm ? .95 : .82;
  for (let i = 0; i < xs.length - 1; i++) {
    const a = xs[i], b = xs[i + 1], ya = y(a), yb = y(b);
    if (warm) m.poly('frost', [[a, ya - th, front - .1], [b, yb - th, front - .1], [b, yb - .05, front], [a, ya - .05, front]], { tint: .5, hue: FROST });
    else m.poly('trim_ice', [[a, ya - th, front - .1], [b, yb - th, front - .1], [b, yb - .05, front], [a, ya - .05, front]], { uv: [[a / 6, .05], [b / 6, .05], [b / 6, .82], [a / 6, .82]], tint: .8 });
    m.poly('plate_dark', [[a, ya - th, back], [b, yb - th, back], [b, yb - th, front - .1], [a, ya - th, front - .1]], { shade: [.25, .25, .6, .6] });
    if (warm) { // a grate over something hot: it's never frozen, and it never goes
      m.poly('bronze', [[a, ya, front], [b, yb, front], [b, yb, back], [a, ya, back]], { shade: [1.6, 1.6, .6, .6], hue: [1.25, .9, .6] });
      m.poly('glow', [[a, ya - .11, front + .012], [b, yb - .11, front + .012], [b, yb - .02, front + .012], [a, ya - .02, front + .012]], { hue: [1.9, 1.15, .6] });
      for (let q = a + .2; q < b - .1; q += .42) m.poly('glow', [[q, y(q) - .42, front + .005], [q + .22, y(q) - .42, front + .005], [q + .22, y(q) - .17, front + .005], [q, y(q) - .17, front + .005]], { hue: AMBER });
    }
  }
  for (const [x, s] of [[f.x0, -1], [f.x1, 1]]) { const q = [[x, y(x) - th, back], [x, y(x) - th, front - .1], [x, y(x), front - .1], [x, y(x), back]]; m.poly('plate_dark', s < 0 ? q : q.reverse(), { shade: s < 0 ? [.3, .8, .8, .3] : [.3, .8, .8, .3] }); }
  if (!warm) drift(m, f);
  const n = Math.max(2, Math.round(w / 5)), legs = Array.from({ length: n }, (_, i) => lerp(f.x0 + .8, f.x1 - .8, i / (n - 1))).filter(x => !this.nearBend(x, .5));
  if (legs.length === 1) { const x = legs[0], e = x > c ? f.x1 : f.x0; if (Math.abs(x - e) < 1 && this.level.floors.some(q => q !== f && !q.arm && !q.sheet && Math.min(Math.abs(q.x0 - e), Math.abs(q.x1 - e)) < .1 && Math.abs((Math.abs(q.x0 - e) < .1 ? q.y0 : q.y1) - y(e)) < .1)) legs.pop(); }   // the corner took its partner: alone it would end in the air, and the next piece has legs right beside it
  for (const x of legs) { m.at(x, y(x) - th, 0); m.poly('plate_dark', [[-.17, .05, front - .5], [.17, .05, front - .5], [.17, -2.1, back + .1], [-.17, -2.1, back + .1]].reverse(), { tint: .9 }); m.tube('plate_dark', [[0, -.1, front - .7], [0, -1.9, back + .4]], .11, 6); m.at(); this.feet.push({ x, y: y(x) - th - 1.9, d: back + .4, r: .11, of: f }); }
}
// A shelf of clear ice, ragged underneath. part 0 or 1: only the left or the right half, up to the crack.
function shelf(m, f, th, back = -2.6, part) {
  const y = slope(f), n = Math.max(4, Math.ceil((f.x1 - f.x0) / .42)), r = new Rng(Math.floor(f.x0 * 7 + f.y0 * 13) + 3), low = Array.from({ length: n + 1 }, (_, i) => th * (.7 + .7 * r.next()) * (i === 0 || i === n ? .4 : 1) + (r.chance(.25) ? .35 : 0));
  const rows = Array.from({ length: n + 1 }, (_, i) => { const u = i / n, x = lerp(f.x0, f.x1, u), e = Math.min(1, Math.min(u, 1 - u) * 7 + .55), fr = (.85 + .1 * Math.sin(x * 4)) * e, l = low[i]; return [[x, y(x), back * e], [x, y(x), fr - .12], [x, y(x) - .09, fr], [x, y(x) - l * .6, fr - .1], [x, y(x) - l, fr - .5], [x, y(x) - l * .6, back * e]]; });
  const k = crack(n, f), a = part === 1 ? k : 0, b = part === 0 ? k : n;
  m.grid('iceLoose', rows.slice(a, b + 1), { shade: (i, j) => [1.2, 3.2, 2.6, 1.1, .7, .5][j] });
  for (const [i, s] of [[a, -1], [b, 1]]) m.poly('iceLoose', s < 0 ? rows[i].slice().reverse() : rows[i], { tint: 1.1 });
}
const crack = (n, f) => Math.round(n * (.42 + .16 * Math.abs(Math.sin(f.x0 * 3.7 + f.y0))));
// Two halves on one shelf. While it holds they're one slab, and tremble before it lets go.
// Then it's broken, and looks it: the light goes out of it, and the halves fold inwards and drop.
// Each turns about its outer end, so no corner of it ever rises to where the floor was.
function halves(H, parent, make, pivot, axis) {
  const M = H.mats.m, P = [0, 1].map(i => { const g = make(i), old = []; parent.add(g); g.traverse(o => { if (o.isMesh) old.push([o, o.material, o.material === M.iceLoose ? M.iceSkin : o.material]); }); return { g, old, c: pivot(i), s: i ? 1 : -1 }; });
  const q = new THREE.Quaternion(), v = new V3(); let dead = false;
  return (f, t) => { const u = f.live ? 0 : f.fall || 0, x = f.live ? CHILL.value.x : 0;
    if (dead !== !f.live) { dead = !f.live; for (const p of P) for (const e of p.old) e[0].material = e[dead ? 2 : 1]; }
    for (const p of P) { const a = p.s * (u > 0 ? Math.min(1.9, .1 + 3.4 * u) : x * x * .012); q.setFromAxisAngle(axis, a); v.copy(p.c).applyQuaternion(q); p.g.quaternion.copy(q); p.g.position.copy(p.c).sub(v); p.g.position.y += u > 0 ? -5 * u * u * (p.s > 0 ? 1 : 1.5) : x * Math.sin(t * 70 + p.s + f.x0) * .025; } };
}
function slabs(H) {
  for (const q of H.movers) { const f = q.o; if (!f.frost || f.arm || q.block) continue;
    const c = (f.x0 + f.x1) / 2, a = new V3(), b = new V3(); H.path.at(c, 0, 0, a); H.path.at(c, 0, 1, b); const axis = b.sub(a).normalize();
    const move = halves(H, q.g, i => { const m = H.batch(); shelf(m, f, .5, -2.6, i); return m.build(H.mats); }, i => { const v = new V3(); H.path.at(i ? f.x1 : f.x0, f.y0, 0, v); return v; }, axis.clone());
    H.live.push((run, t) => { if (q.g.visible) move(q.o, t); }); }
}
// What makes a wall a machine: hatches, louvres, pipes, rows of rivets, and a number
// somebody stencilled on. z: how far out the plate is at (x, y).
function fit(H, m, X, Y, d, w, h, r, z = () => 0) {
  const k = r.next(), at = (x, y, q = 0) => m.at(X + x, Y + y, d + z(x, y) + q);
  if (k < .26) { const R = clamp(Math.min(w, h) * .27, .5, 1.5), x = r.range(-.25, .25) * w; at(x, 0, .02); m.lathe('plate_dark', [[R * 1.18, 0], [R * 1.18, .12], [R, .16], [R, .08], [R * .82, .1], [R * .8, .22], [R * .2, .26], [0, .26]], 20, { tint: 1.25 }); for (let i = 0; i < 8; i++) { const a = i * .785 + .2; m.bolt(Math.cos(a) * R * 1.09, Math.sin(a) * R * 1.09, .1, .07); } m.tube('bronze', [[-R * .5, 0, .28], [-R * .5, 0, .42], [R * .5, 0, .42], [R * .5, 0, .28]], .06, 6); }
  else if (k < .5) { const x = r.range(-.28, .28) * w, n = Math.max(3, Math.min(8, Math.floor(h * .62 / .34))), l = Math.min(w * .22, 1.7); for (let i = 0; i < n; i++) { at(x, (i - n / 2) * .34); m.poly('plate_dark', [[-l, 0, .14], [l, 0, .14], [l, .24, .01], [-l, .24, .01]], { tint: 1.7 }); m.poly('plate_dark', [[-l, 0, .02], [l, 0, .02], [l, 0, .14], [-l, 0, .14]], { tint: .3 }); } }
  else if (k < .74) { const x = r.range(-.3, .3) * w, R = r.range(.13, .24), n = r.int(1, 3); for (let i = 0; i < n; i++) { at(x + i * R * 2.7, 0, .12 + R); m.tube(i ? 'plate_dark' : 'bronze', [[0, -h * .5, 0], [0, h * .5, 0]], R, 8, { tint: .8 }); for (const v of [-.3, .22]) { m.lathe('plate_dark', [[R * 1.35, h * v - .12], [R * 1.35, h * v + .12]], 8, { axis: 'y', tint: 1.4 }); } } }
  else if (H.marks && w > 3.4) { const x = r.range(-.2, .2) * w; H.marks.push({ x: X + x, y: Y, d: d + z(x, 0) + .05, w: r.range(1.6, 2.8), n: [0, 1, 4, 5, 8, 10][r.int(0, 5)] }); }   // numbers only: VENT, HOT and the arrows would mean something
  const n = Math.floor(w / .8); for (let i = 0; i <= n; i++) { const x = lerp(-w * .5 + .28, w * .5 - .28, i / n), y = h * .5 - .24; at(x, y); m.bolt(0, 0, 0, .06); }
  m.at();
}
// Everything solid: big frosted plates bolted onto a dark frame.
// A wall you can't climb: glazed. Smooth ice has run down its edge, with nothing to
// hold on to. What you can climb in here is ridged (see icicles()).
function glaze(H, m, b) {
  const h = b.y1 - b.y0; if (!b.slick || h < 2.2 || b.hands) return; const B = H.level.blocks, r = new Rng(Math.floor(b.x0 * 11 + b.y0) + 7);
  for (const [X, s] of [[b.x0, -1], [b.x1, 1]]) {
    if (H.nearBend(X, .8)) continue; const open = y => !B.some(q => q !== b && !q.ice && q.pillar === undefined && q.x0 < X + s * .3 && q.x1 > X + s * .3 && q.y0 < y && q.y1 > y);
    let from = null; const N = Math.ceil(h / .55), runs = []; for (let i = 0; i <= N; i++) { const y = b.y0 + h * i / N, o = i < N && open(y + h / N / 2); if (o && from === null) from = y; if (!o && from !== null) { runs.push([from, y]); from = null; } }
    for (const [a, e] of runs) { if (e - a < 2) continue; const n = Math.ceil((e - a) / .5), lobe = [r.range(1.1, 1.9), r.range(2.3, 3.4), r.range(0, 6), r.range(0, 6)];
      m.grid('iceSkin', Array.from({ length: n + 1 }, (_, i) => { const y = lerp(a, e, i / n), up = i / n, w = (.45 + .5 * up) * (1 + .4 * Math.sin(y * lobe[0] + lobe[2]) + .25 * Math.sin(y * lobe[1] + lobe[3])), t = .13 + .05 * Math.sin(y * 1.3 + lobe[3]); return [[X + s * .03, y, -4.4], [X + s * t, y, -2], [X + s * t * 1.3, y, .5], [X + s * t * .7, y, 1.2], [X - s * w * .5, y, 1.27], [X - s * w, y, 1.13]]; }), { flip: s > 0, shade: (i, j) => [.5, .9, 1.7, 2.7, 1.5, .8][j], uv: (i, j) => [j * .13 + X, lerp(a, e, i / n) / 26] }); }
  }
}
function block(m, b) {
  glaze(this, m, b);
  const { x0, y0, x1, y1 } = b, w = x1 - x0, h = y1 - y0, hw = w / 2, d1 = 1.1, d0 = -4.6;
  if (this.path.bends.some(q => q.x > x0 && q.x < x1)) {
    // Round a corner: the flat part like any wall, the rest in big sheets along the bend.
    const B = this.path.bends.map(q => q.x).filter(q => q > x0 && q < x1), lo = B[0] - 1.2, hi = B.at(-1) + 1.2, xs = [x0, ...(lo > x0 ? [lo] : []), ...B, ...(hi < x1 ? [hi] : []), x1], r = new Rng(Math.floor(x0 * 5 + y0) + 3), n = Math.max(1, Math.round(h / 5.6));
    for (let i = 0; i < xs.length - 1; i++) { const a = xs[i], b = xs[i + 1]; if (b - a < .05) continue; m.uvk = .34;
      for (let j = 0; j < n; j++) { const v0 = y0 + h * j / n + .06, v1 = y0 + h * (j + 1) / n - .06, dark = r.chance(.3); m.poly(dark ? 'plate_dark' : 'frost', [[a + .05, v0, d1], [b - .05, v0, d1], [b - .05, v1, d1], [a + .05, v1, d1]], { tint: dark ? 1.1 : r.range(.38, .46), hue: FROST, dv: j * .37 }); if (b - a > 3) { m.uvk = 1; fit(this, m, (a + b) / 2, (v0 + v1) / 2, d1 + .01, b - a, v1 - v0, r); m.uvk = .34; } }
      m.uvk = 1; m.poly('plate_dark', [[a, y0, d1 - .12], [b, y0, d1 - .12], [b, y1, d1 - .12], [a, y1, d1 - .12]], { tint: .35 }); m.poly('plate_dark', [[a, y0, d0], [b, y0, d0], [b, y0, d1], [a, y0, d1]], { tint: .5 }); }
    for (const [x, s] of [[x0, -1], [x1, 1]]) { const q = [[x, y0, d0], [x, y0, d1], [x, y1, d1], [x, y1, d0]]; m.poly('frost', s < 0 ? q : q.reverse(), { tint: .4, hue: FROST }); } return;
  }
  m.at((x0 + x1) / 2, y0, 0); m.box('plate_dark', -hw, 0, d0, hw, h, d1 - .25, .1, { tint: .9 });
  m.at(); const c0 = (x0 + x1) / 2, rows = Math.max(1, Math.round(h / 5.6)), cols = Math.max(1, Math.round(w / 7)), g = .1, r = new Rng(Math.floor(x0 * 5 + y0 * 3) + 11);
  for (let j = 0; j < rows; j++) for (let c = 0; c < cols; c++) {
    const a = h * j / rows + g, e = h * (j + 1) / rows - g, l = lerp(-hw, hw, c / cols) + g, k = lerp(-hw, hw, (c + 1) / cols) - g, q = Math.min(.7, (e - a) * .2, (k - l) * .2), dark = r.chance(.34); m.at(c0, y0, 0); m.uvk = .36;
    m.plate(dark ? 'plate_dark' : r.chance(.5) ? 'frost' : 'frost_b', [[l + q, a], [k, a], [k, e - q], [k - q, e], [l, e], [l, a + q]], d1 - .25, d1 - (dark ? .08 : 0), .12, { tint: dark ? 1.15 : r.range(.38, .48), hue: FROST, du: r.next(), dv: r.next() }); m.uvk = 1; m.at();
    if (e - a > 1.6 && k - l > 1.6) fit(this, m, c0 + (l + k) / 2, y0 + (a + e) / 2, d1 + .01 - (dark ? .08 : 0), k - l, e - a, r);
  }
  m.at();
}

BLOCKS.pillar = () => {};
// A wall of ice in a doorway. What's behind it glows through.
BLOCKS.iceWall = (H, m, b) => {
  const w = b.x1 - b.x0, h = b.y1 - b.y0, r = new Rng(Math.floor(b.x0 * 3) + 1), n = 9; m.at((b.x0 + b.x1) / 2, b.y0, 0);
  const rows = Array.from({ length: n + 1 }, (_, j) => { const y = h * j / n; return Array.from({ length: 13 }, (_, i) => { const a = i / 12 * Math.PI, bulge = 1 + .16 * Math.sin(y * 2.2 + a * 3) + r.range(-.05, .05); return [-Math.cos(a) * w * .56 * bulge, y, -3 + Math.sin(a) * 4 * bulge]; }); });
  m.grid('iceSkin', rows, { shade: j => 1.1 + .5 * (j / n) }); m.at();
};

// --- Icicles --------------------------------------------------------------------------
function icicle(r, R, l, seg = 7, blunt = false, root = 1.5) { // hangs from the origin
  const m = free(2.2), N = 12, off = Array.from({ length: seg + 1 }, () => r.range(.82, 1.16)); off[seg] = off[0];
  const prof = u => (blunt ? 1 - .12 * Math.sin(u * 9) - .1 * u : (1 - u) ** .8 * (1 + .14 * Math.sin(u * 17)) + .02);
  m.grid('iceTall', Array.from({ length: N + 1 }, (_, j) => { const u = j / N; return Array.from({ length: seg + 1 }, (_, i) => { const a = -i / seg * Math.PI * 2, k = R * prof(u) * off[i] * (j === 0 && !blunt ? root : 1); return [Math.cos(a) * k, -l * u, Math.sin(a) * k]; }); }), { flip: true, wrap: true, shade: j => lerp(1.5, .95, j / N), uv: (j, i) => [i / seg * Math.max(1, Math.round(R * 2.5)) / 3 + R, -l * j / N / 7.5] });
  return m;
}
// One pipe of the organ, hanging from its top like the others: a foot, a mouth, a long clear body, a collar.
function pipe(r, w, h) {
  const m = free(2.2), R = w * .5, seg = 14, F = 1.35, P = [[0, 1.05], [-.16, 1.08], [-.42, 1.06], [-.5, .95]]; for (let y = -1.4; y > -h + F + .2; y -= 1.3) P.push([y, .95 + r.range(-.025, .025)]);
  P.push([-h + F, .96], [-h + F - .08, 1.04], [-h + F - .3, 1.02], [-h + .1, .66], [-h, .74]);
  m.grid('iceTall', P.map(([y, k]) => Array.from({ length: seg + 1 }, (_, i) => { const a = -i / seg * Math.PI * 2, q = R * k * (1 + .035 * Math.cos(a * 7)); return [Math.cos(a) * q, y, Math.sin(a) * q]; })), { flip: true, wrap: true, shade: j => (j < 3 ? 2 : j > P.length - 5 ? 1.5 : 1.15), uv: (j, i) => [i / seg * 2, P[j][0] / 4] });
  m.lathe('snowSkin', [[0, .06], [R * .6, .05], [R, -.03], [R * 1.1, -.2]], 14, { axis: 'y', flip: true, shade: () => 1.7 });
  // The mouth: a dark slit with a bright lip over it.
  const y = -h + F + .12, z = R * .99, u = R * .55; m.poly('plate_dark', [[-u, y, z * .93], [u, y, z * .93], [u, y + .34, z * .93], [-u, y + .34, z * .93]], { tint: .16 }); m.poly('iceLoose', [[-u * 1.15, y + .34, z * .95], [u * 1.15, y + .34, z * .95], [u * .8, y + .95, z * .9], [-u * .8, y + .95, z * .9]], { tint: 2.4 });
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + .3; m.at(Math.cos(a) * R * .8, -h + .05, Math.sin(a) * R * .8, r.range(-.5, .5), 1, 0, r.range(-.4, .4)); m.lathe('iceLoose', [[.26, 0], [.16, .3], [.02, r.range(.5, .9)]], 5, { axis: 'y', tint: 1.5 }); } m.at();
  return m;
}
function icicles(H) {
  const run = H.run, L = H.level, path = H.path, r = new Rng(41), S = L.ice.filter(q => q.k === 'spike'), B = L.ice.filter(q => q.k === 'pillar'), mat = H.mats.m.iceTall;
  const geo = icicle(r, .3, 1, 7).build({ get: () => mat }).children[0].geometry, inst = new THREE.InstancedMesh(geo, mat, Math.max(1, S.length)); inst.frustumCulled = false; inst.castShadow = true; H.group.add(inst);
  const o = new THREE.Object3D(), marks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), markMat(), S.length + B.length); marks.frustumCulled = false; marks.renderOrder = 3; H.group.add(marks); const fill = new THREE.InstancedBufferAttribute(new Float32Array(S.length + B.length), 1); marks.geometry.setAttribute('k', fill);
  const big = B.map(q => { // the one that hangs, and the one that stands
    const b = (q.flat ? L.floors : L.blocks).find(k => k.pillar === q.id), w = q.w || b.x1 - b.x0, h = q.h || b.y1 - b.y0, hang = new THREE.Group(), stand = new THREE.Group();
    let m = icicle(r, w * .5, h * .72, 9, true); hang.add(m.build(H.mats)); m = icicle(r, w * .4, h * .46, 9, false, 1); const t = m.build(H.mats); t.position.y = -h * .69; hang.add(t); m = free(); m.lathe('iceLoose', [[w * .7, .02], [w * .62, -.28], [w * .5, -.66]], 9, { axis: 'y', flip: true, shade: () => 1.4 }); hang.add(m.build(H.mats));
    if (q.flat) { m = free(); const L2 = (b.x1 - b.x0) / 2, s = { x0: -L2 - .5, x1: L2 + .5, y0: 0, y1: 0 }; shelf(m, s, 1.5, -2); const o = icicle(r, 1.15, L2 * 2 + 2, 9, true).build(H.mats); o.rotation.z = Math.PI / 2; o.position.set(-L2 - 1, -1.05, -.5); stand.add(o); stand.add(m.build(H.mats)); }
    else if (q.pipe !== undefined) stand.add(pipe(r, w, h).build(H.mats));
    else { m = icicle(r, w * .53, h, 10, true); m.lathe('snowSkin', [[0, .06], [w * .3, .05], [w * .5, -.05], [w * .56, -.25]], 12, { axis: 'y', flip: true, shade: () => 1.7 }); for (let y = -1.25; y > -h + .7; y -= 1.05) { m.at(0, y, 0, r.range(-.09, .09)); m.lathe('snowSkin', [[w * .46, .16], [w * .6, .1], [w * .67, -.02], [w * .6, -.13], [w * .44, -.2]], 11, { axis: 'y', flip: true, shade: i => [1.6, 1.8, 1.3, .7, .5][i] }); m.at(); } for (let i = 0; i < 7; i++) { const a = i * .9 + .3; m.at(Math.cos(a) * w * .5, -h + .1, Math.sin(a) * w * .5, r.range(-.5, .5), 1, 0, r.range(-.4, .4)); m.lathe('iceLoose', [[.32, 0], [.2, .5], [.02, r.range(.9, 1.5)]], 5, { axis: 'y', tint: 1.5 }); } stand.add(m.build(H.mats)); }
    for (const [g, y] of [[hang, q.y], [stand, b.y1]]) { path.at(q.x, y, 0, g.position); g.rotation.y = path.heading(q.x); H.group.add(g); }
    return { q, b, h, w, hang, stand };
  });
  H.live.push((run, t, dt, cam) => {
    const c = run.chill; if (!c) return; let n = 0, k = 0;
    const mark = (x, y, w, f, h = w) => { path.at(x, y + .05, .1, o.position); o.rotation.set(-Math.PI / 2, 0, path.heading(x), 'YXZ'); o.rotation.set(-1.25, path.heading(x), 0, 'YXZ'); o.scale.set(w, h, 1); o.updateMatrix(); marks.setMatrixAt(k, o.matrix); fill.array[k++] = f; };
    for (const i of c.ice) {
      const near = Math.abs(i.x - cam.x) < 40, sh = i.st === 'fall' && i.stT < 0 ? .09 : (c.tell * .05 + c.k * .05) * (i.st === 'hang' ? 1 : 0), wx = Math.sin(t * 71 + i.x * 9) * sh, warn = i.idle && i.st === 'hang' ? 0 : i.st === 'hang' && c.tell > 0 ? c.tell : i.st === 'fall' || i.st === 'hang' && c.shake > 0 && i.hit !== c.n ? 1 : 0;
      if (i.k === 'spike') { if (!near) continue; path.at(i.x + wx, i.y + i.dy + .1, 0, o.position); o.rotation.set(0, path.heading(i.x) + i.x, wx * .8); const g = Math.max(.02, i.grow); o.scale.set(.55 + .75 * g, i.l * g, .55 + .75 * g); o.updateMatrix(); inst.setMatrixAt(n++, o.matrix); if (warn && i.grow > .3) mark(i.x, i.land, 1.5, warn); }
      else if (warn && near) i.flat ? mark(i.x, i.land, i.b.x1 - i.b.x0 + 1, warn, 4) : mark(i.x, i.land, i.w * 1.75, warn);
    }
    for (const G of big) {
      const i = c.ice.find(v => v.id === G.q.id && v.k === 'pillar'), grow = i.st === 'stand' ? clamp((c.t - 1) / (c.period - TELL - 1), 0, 1) : 1, sh = (i.st === 'hang' || i.st === 'stand') ? c.tell * .06 : .02;
      G.stand.visible = i.st === 'stand'; { const q = clamp((i.melt || 0) / 75, 0, 1), k = 1 - .15 * q; G.stand.scale.set(k, 1 - .02 * q, k); if (q > .04) for (const u of [.22, .5, .78]) H.view.draw.glow(i.x, i.land + i.h * u, 2.1, [1.5, 1, .95], .34 * q * (1 + .12 * Math.sin(t * 9 + u * 7)), .9); if (q > .04 && dt && Math.random() < dt * 55 * q) H.view.fx.smoke(i.x + (Math.random() - .5) * i.w, i.land + Math.random() * i.h * .8, 1, [.95, .92, 1.05], .6, { vy: 2 + Math.random() * 2, w: .6, grow: 2, op: .35, life: .9, d: Math.random() * 1.5 }); } G.hang.visible = Math.abs(i.x - cam.x) < 60 && grow > .04; path.at(i.x + Math.sin(t * 63 + i.x) * sh, i.y + (i.st === 'fall' ? i.dy : 0), 0, G.hang.position); const s = smooth(0, 1, grow); G.hang.scale.set(.35 + .65 * s, .08 + .92 * s, .35 + .65 * s);
      // The next one to go shakes, and its foot is hot.
      if (G.q.pipe !== undefined && G.stand.visible) { const O = run.organ, next = O?.st === 'break' && O.k === G.q.pipe; path.at(i.x + Math.sin(t * 66 + i.x) * (next ? .08 : c.tell * .03), G.b.y1, 0, G.stand.position); if (next) { H.view.draw.glow(i.x, i.land + .6, 2.6, AMBER, .8, 1.2); H.view.draw.glow(i.x, i.land + i.h * .5, 2, AMBER, .35, 1); } }
      if (G.q.flat) { const u = i.st === 'fall' ? clamp((i.y - tip(i) - G.h) / Math.max(1, i.y - G.h - i.land), 0, 1) : 0; G.hang.rotation.z = 1.35 * u * u; }
    }
    inst.count = n; inst.instanceMatrix.needsUpdate = true; marks.count = k; marks.instanceMatrix.needsUpdate = true; fill.needsUpdate = true;
  });
}
// The mark that fills on the floor: it lands when it's full.
const markMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'attribute float k; varying float f; varying vec2 v; void main(){ v = uv * 2. - 1.; f = k; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.); }',
  fragmentShader: 'varying float f; varying vec2 v; void main(){ float r = length(v); if (r > 1.) discard; float rim = smoothstep(.12, 0., abs(r - .9)), in_ = smoothstep(f + .02, f - .04, r) * .55; gl_FragColor = vec4(vec3(1.9, .7, .22) * (rim + in_ * .7), (rim + in_ * .6) * .85); }' });

// Dying builds a new level under the same scenery. Whoever draws a floor asks for it
// here, every frame: keep(H, floor) gives today's one, not the one it was built with.
function keep(H, f) { const id = H.run.T.floors.indexOf(f); let of = H.run, now = f; return run => { if (run !== of) { of = run; now = run.T.floors[id]; } return now; }; }

// --- The arm --------------------------------------------------------------------------
// One limb on one joint, drawn once and turned. px: where the joint is.
function arms(H) {
  const L = H.level, path = H.path; L.arms.forEach((a, n) => {
    const F = H.run.T.floors.filter(f => f.arm === n + 1), y0 = a.y, root = new THREE.Group(); path.at(a.x, y0, 0, root.position); root.rotation.y = path.heading(a.x); const tiltG = new THREE.Group(); tiltG.matrixAutoUpdate = false; root.add(tiltG); H.group.add(root);
    const X = x => x - a.x, line = F.filter(f => !F.some(q => q !== f && q.x0 < f.x1 - .1 && q.x1 > f.x0 + .1 && q.rest[0] < f.rest[0])).sort((u, v) => u.x0 - v.x0), x0 = line[0].x0, x1 = line.at(-1).x1, yl = line[0].rest[0] - y0, yr = line.at(-1).rest[1] - y0, at = x => lerp(yl, yr, (x - x0) / (x1 - x0)), r = new Rng(n * 13 + 7);
    const Rl = 4.6 + n * 1.4, Rr = 7.5 + n * 2, R = x => lerp(Rl, Rr, clamp((x - x0) / (x1 - x0), 0, 1)) * (1 + .05 * Math.sin(x * .7)), ang = Math.atan2(yr - yl, x1 - x0);
    // the limb itself: a dark tube, and on it three rows of long bowed plates, like the
    // splints of a gauntlet, held by rings. skin: a point on it, x along, t round (0 faces you)
    const skin = (x, t, out = 0) => { const rr = R(x) + out; return [X(x), at(x) - 1.3 - R(x) * .86 + Math.sin(t) * rr * .92, -R(x) * .62 + Math.cos(t) * rr]; }, holes = a.holes || [], xa = x0 - (holes.length ? .7 : 3), xb = x1 + 5, seg = 20;
    // whole pieces, and between them the places where it's torn open
    const cuts = holes.length ? [xa, ...holes.flat(), xb] : [xa, lerp(xa, xb, 1 / 3), lerp(xa, xb, 1 / 3), lerp(xa, xb, 2 / 3), lerp(xa, xb, 2 / 3), xb];
    for (let part = 0; part < cuts.length / 2; part++) { const m = free(.6), p0 = cuts[part * 2], p1 = cuts[part * 2 + 1], last = part === cuts.length / 2 - 1;
      m.grid('plate_dark', Array.from({ length: 6 }, (_, i) => Array.from({ length: seg + 1 }, (_, j) => skin(lerp(p0, p1, i / 5), j / seg * Math.PI * 2, -.5))), { flip: true, shade: (i, j) => .5 + .2 * Math.sin(j / seg * Math.PI * 2) });
      [[.5, 1.2, 1], [-.36, .43, 2], [-1.3, -.43, 1]].forEach(([t0, t1, cut], band) => { for (let c = 0; c < cut; c++) { // one plate
        const q0 = lerp(p0, p1, c / cut) + .16, q1 = lerp(p0, p1, (c + 1) / cut) - .16, n = Math.max(3, Math.round((q1 - q0) / 2)), V = [[0, -.4, .35], [.02, .34, 1.5], [.12, .42, 1.15], [.5, .4, 1], [.88, .3, .9], [.98, .16, .75], [1, -.4, .3]], dark = (part * 2 + band + c) % 4 === 1, du = r.next(), dv = r.next(), W = 17;
        m.grid(dark ? 'plate_dark' : 'frost', Array.from({ length: n + 1 }, (_, i) => { const x = lerp(q0, q1, i / n), e = i === 0 || i === n ? -.22 : 0; return V.map(([v, o]) => skin(x, lerp(t0, t1, v), o + e)); }), { flip: true, hue: FROST, shade: (i, j) => V[j][2] * (dark ? 1 : .5), uv: (i, j) => [lerp(q0, q1, i / n) / W + du, lerp(t0, t1, V[j][0]) * Rr / W + dv] });
        for (const x of [q0 + .55, q1 - .55]) for (const v of [.2, .8]) { const [a2, b2, d2] = skin(x, lerp(t0, t1, v), .4); m.at(a2, b2, d2, ang, 1, 0, -lerp(t0, t1, v)); m.lathe('plate_dark', [[.3, -.1], [.3, .14], [.18, .22], [0, .23]], 8, { tint: 1.7 }); m.at(0, 0, 0); }
        if ((part + band + c) % 2 && band < 2) { const x = lerp(q0, q1, .5), tt = lerp(t0, t1, .5), [a2, b2, d2] = skin(x, tt, .4), K = band ? 1.15 : .8; m.at(a2, b2, d2, ang, 1, 0, -tt); m.lathe('plate_dark', [[K * 1.2, -.1], [K * 1.2, .14], [K, .18], [K, .08], [K * .8, .12], [K * .78, .26], [K * .2, .3], [0, .3]], 20, { tint: 1.2 }); m.tube('bronze', [[-K * .5, 0, .3], [-K * .5, 0, .46], [K * .5, 0, .46], [K * .5, 0, .3]], .07, 6); m.at(0, 0, 0); }
      } });
      for (const [x, s] of holes.length ? [[p0, -1], [p1, 1]].filter(e => e[0] !== xb) : []) { // the torn end: you look into it
        const C = (u, k) => Array.from({ length: seg + 1 }, (_, j) => { const [, b2, d2] = skin(x, j / seg * Math.PI * 2, -.4), [, cy, cz] = skin(x, 0, -R(x)); return [X(x - s * u), lerp(cy, b2, k), lerp(cz, d2, k)]; });
        m.grid('plate_dark', [C(0, 1), C(-.25, .93), C(.1, .84), C(2.2, .78), C(2.4, 0)], { flip: s > 0, shade: i => [1.6, 1.9, 1, .4, .22][i] }); }
      for (const x of holes.length ? [p0 + .8, p1 - .8].slice(0, last ? 1 : 2) : last ? [] : [p1]) { const w = .7, P = [[-w, -.2, .4], [-w, .75, 1], [-w * .7, .95, 1.5], [w * .7, .95, 1.2], [w, .75, .8], [w, -.2, .4]]; m.grid('plate_dark', P.map(([dx, o]) => Array.from({ length: 19 }, (_, j) => skin(x + dx, lerp(-1.5, 1.32, j / 18), o))), { shade: (i, j) => P[i][2] * 1.1 }); for (let j = 0; j < 6; j++) { const tt = lerp(-1.2, 1.1, j / 5), [a2, b2, d2] = skin(x, tt, .95); m.at(a2, b2, d2, ang, 1, 0, -tt); m.lathe('bronze', [[.26, -.05], [.26, .12], [0, .14]], 6, { tint: 1.1 }); m.at(0, 0, 0); } }
      tiltG.add(m.build(H.mats)); }
    // what holds it together there: the bone, far back, and a few torn lines
    if (holes.length) { const m = free(), C = (x, dy, dz) => { const [, y, z] = skin(x, 0, -R(x)); return [X(x), y + dy, z + dz]; };
      for (const [h0, h1] of holes) { const S2 = [-3, .18, .5, .82, 3].map(u => Math.abs(u) > 1 ? u < 0 ? h0 - 3 : h1 + 3 : lerp(h0, h1, u)); m.tube('plate_dark', S2.map(x => C(x, -.8, -4.6)), u => .55 + .7 * Math.abs(u * 2 - 1) ** 4, 10, { hue: [.3, .3, .36] }); m.tube('plate_dark', S2.map(x => C(x, 1.2, -5.2)), .2, 7, { hue: [.3, .3, .36] });
        for (let i = 0; i < 3; i++) { const e = i % 2 ? h1 : h0, d = i % 2 ? -1 : 1; m.tube('plate_dark', [C(e - d, -1.5 + i * 1.6, 1 - i), C(e + d * 1.4, -2.2 + i * 1.3, 1.2 - i), C(e + d * (2 + i * .5), -4.6 + i * .8, 1.4 - i)], .16, 6, { tint: 1.2 }); } }
      tiltG.add(m.build(H.mats)); }
    // what moves it: a ram along the flank, its rod sliding with every swing
    const rod = new THREE.Group(); { const r0 = holes.length ? cuts.at(-2) + 2 : x0 + 3, L2 = (u, t, o) => skin(lerp(r0, x1 - 1, u), t, o); let m = free();
      m.tube('plate_dark', [L2(.05, -.62, 1.5), L2(.28, -.62, 1.5), L2(.5, -.62, 1.5)], 1.02, 14, { tint: 1.15 }); for (const u of [.07, .2, .35, .49]) m.tube('plate_dark', [L2(u - .008, -.62, 1.5), L2(u + .008, -.62, 1.5)], 1.24, 14, { tint: 1.7 }); m.tube('bronze', [L2(.08, -.34, 1.3), L2(.3, -.34, 1.3), L2(.48, -.4, 1.4)], .16, 7, { tint: 1.1 }); { const [a2, b2, d2] = L2(.04, -.62, 1.5); m.at(a2, b2, d2); m.hub('plate_dark', 1.7, { depth: .7 }); m.at(0, 0, 0); } tiltG.add(m.build(H.mats));
      m = free(); m.tube('bronze', [L2(.44, -.62, 1.5), L2(.7, -.62, 1.5), L2(.93, -.62, 1.5)], .56, 12, { tint: 1.7 }); const [a2, b2, d2] = L2(.95, -.62, 1.5); m.at(a2, b2, d2); m.hub('plate_dark', 1.5, { depth: .7 }); m.at(0, 0, 0); rod.add(m.build(H.mats)); tiltG.add(rod); }
    // the road along it
    let m = free(); const ice = []; const loc = f => ({ x0: X(f.x0), x1: X(f.x1), y0: f.rest[0] - y0, y1: f.rest[1] - y0 });
    for (const f of F) { const q = loc(f), y = slope(q), on = line.includes(f); if (f.frost) { const o = new THREE.Group(); tiltG.add(o); const move = halves(H, o, i => { const g = free(); shelf(g, q, .55, -3.2, i); return g.build(H.mats); }, i => new V3(i ? q.x1 : q.x0, i ? q.y1 : q.y0, 0), new V3(0, 0, 1)); ice.push({ f: keep(H, f), o, move }); continue; }
      m.poly('frost', [[q.x0, q.y0 - 1.1, .7], [q.x1, q.y1 - 1.1, .7], [q.x1, q.y1 - .05, .84], [q.x0, q.y0 - .05, .84]], { tint: .6, hue: FROST }); m.poly('plate_dark', [[q.x0, q.y0 - 1.1, -3.6], [q.x1, q.y1 - 1.1, -3.6], [q.x1, q.y1 - 1.1, .7], [q.x0, q.y0 - 1.1, .7]], { tint: .5 });
      for (const [x, s] of [[q.x0, -1], [q.x1, 1]]) { const v = [[x, y(x) - 1.1, -3.6], [x, y(x) - 1.1, .7], [x, y(x), .7], [x, y(x), -3.6]]; m.poly('plate_dark', s < 0 ? v : v.reverse(), { tint: .8 }); }
      drift(m, q); if (!on) for (const k of [.2, .8]) { const x = lerp(q.x0, q.x1, k), w = x + a.x; m.tube('plate_dark', [[x, y(x) - .6, -1.6], [x + .3, at(w) - 1, -2.4]], .26, 7, { tint: 1.1 }); } }
    tiltG.add(m.build(H.mats));
    // the joint: a drum as wide as a house. All of it under the road: a top over it would be a hill nobody can stand on.
    m = free(.3); const hub = -R(x1) * 1.08 - .5; m.at(0, hub, -R(x1) * .62 + R(x1) * .8); m.hub('plate_dark', R(x1) * 1.08, { depth: 1.6 }); m.lathe('frost', [[R(x1) * 1.0, 1.55], [R(x1) * .97, 1.8], [R(x1) * .84, 1.8], [R(x1) * .81, 1.55]], 40, { tint: .55, hue: FROST }); m.at(0, hub, -R(x1) * .62); m.lathe('plate_dark', [[R(x1) * 1.05, -R(x1) * .8], [R(x1) * 1.05, R(x1) * .7]], 28); root.add(m.build(H.mats));
    // and beyond the elbow the rest of it, hanging, with its hand open
    const fore = new THREE.Group(); fore.position.set(X(x0) + (holes.length ? 4.5 : -4), yl - Rl, -Rl * .7); m = free(.7); m.lathe('plate_dark', [[Rl * .7, -44], [Rl * .95, -30], [Rl * 1.15, -12], [Rl * .9, 1]], 16, { axis: 'y' }); m.uvk = .32; m.hub('plate_dark', Rl * 1.1, { depth: 1.4 });
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const t = -.7 + j * .7, rr = Rl * 1.12; m.at(Math.sin(t) * rr, -9 - i * 9.4, Math.cos(t) * rr, 0, 1, t); m.plate('frost', [[-2.2, -4.4], [2.2, -4.4], [2.6, 3.6], [1.8, 4.4], [-1.8, 4.4], [-2.6, 3.6]], -.4, .3, .16, { tint: .45, hue: FROST, du: r.next(), side: 'plate_dark' }); m.at(0, 0, 0); }
    for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 1.9; m.tube('plate_dark', [[x, -43, 1], [x * 1.25, -50, 2.4], [x * 1.3, -56, 1.2], [x * 1.2, -60, -1]], u => lerp(1.15, .6, u), 8, { tint: 1.1 }); }
    fore.add(m.build(H.mats)); tiltG.add(fore);
    // Slanted, not turned: the floors only go up and down, and it has to lie on them.
    let lean = 0; const still = calm(), first = keep(H, F[0]); H.live.push((run, t, dt, cam) => {
      const f = first(run), s = f.amp[2] ? (f.py / f.amp[2]) - 1 : 0; root.visible = cam.x > x0 - 60 && cam.x < x1 + 45; if (!root.visible) return;
      { const p = run.p, on = !still && p.x > x0 - 2 && p.x < x1 + 1 ? 1 : 0; if (on || Math.abs(lean) > .0005) { lean = damp(lean, on * a.A * s * .5, 2.6, dt || 1); cam.sway = lean; } }   // half of the swing is yours: the horizon tips (not for whoever asked for less motion)
      tiltG.matrix.elements[1] = -a.A * s; tiltG.matrixWorldNeedsUpdate = true; rod.position.set(Math.cos(ang) * s * 1.3, Math.sin(ang) * s * 1.3, 0); fore.rotation.z = a.A * s * .8 + .06 * Math.sin(t * .7);
      for (const q of ice) { const v = q.f(run); q.o.visible = v.live || v.fall > 0 && v.fall < 1.2; q.o.position.y = v.live ? 0 : -(v.pull || 24) * (v.fall || 0) ** 2; if (q.o.visible) q.move(v, t); }
    });
  });
}

// The sheet: a slab as big as a barge.
function sheet(H) {
  const S = H.level.sheet; if (!S) return; const f = H.run.T.floors.find(q => q.sheet), w = f.x1 - f.x0, m = free(), q = { x0: -w / 2, x1: w / 2, y0: 0, y1: 0 }; shelf(m, q, 1.7, -4.4); drift(m, { x0: -w / 2 + .05, x1: w / 2 - .6, y0: .01, y1: .01 }, -3.8, .8); const back = free(), fore = free(); for (const e of [-1, 1]) { const m2 = e < 0 ? back : fore, x = e * (w / 2 - .25), r2 = new Rng(5 + e); m2.grid('iceLoose', Array.from({ length: 9 }, (_, i) => { const d = lerp(-4, .8, i / 8), t = r2.range(.95, 1.35); return [[x - .5, -.2, d], [x - .3, t * .7, d], [x + e * .05, t, d], [x + .32, t * .65, d], [x + .5, -.2, d]]; }), { shade: (i, j) => [.8, 1.6, 2.8, 1.6, .8][j] }); m2.poly('iceLoose', [[x - .5, -.3, .82], [x + .5, -.3, .82], [x + .3, .75, .82], [x, 1.15, .8], [x - .3, .75, .82]], { shade: [.8, .8, 1.5, 2.8, 1.5] }); } const g = m.build(H.mats), c = (f.x0 + f.x1) / 2, mid = S.pts[0][0], slab = keep(H, f), heel = back.build(H.mats), nose = fore.build(H.mats); heel.visible = false; g.add(heel, nose); H.group.add(g);   // heel: its back edge, whole and flat until it tears loose, and then it stands up behind you
  H.live.push((run, t) => { const s = run.sheet, f = slab(run); g.visible = !!s && f.live; if (!g.visible) return; const up = s.st === 'slide' ? Math.min(1, s.t / .16) * (1 + .5 * Math.exp(-s.t * 6) * Math.sin(s.t * 26)) : 0; heel.visible = up > 0; heel.scale.y = Math.max(.02, up); nose.scale.y = s.blade > 1 && s.st !== 'rest' ? .3 : 1; H.path.at(c + f.px, (f.y0 + f.y1) / 2 + f.py, 0, g.position); const k = CHILL.value.x * (s.st === 'rest' ? 1 : 0); g.position.y += Math.sin(t * 66) * .04 * k; g.rotation.set(0, H.path.heading(mid), Math.atan2(f.y1 - f.y0, w)); });
  // The rail it runs down, too steep and too narrow to stand on, and broken off in the
  // middle: sky where it flies.
  const b = H.batch(), [u0, u1] = S.leap, last = H.path.faces[7].x0 + S.deck + .8, r = new Rng(31);
  for (const part of [S.pts.filter(q => q[0] <= u0 + .1), S.pts.filter(q => q[0] >= u1 - .1 && q[0] < last)]) {
    const thin = part.filter((q, i) => i % 3 === 0 || i === part.length - 1); for (const [d, k] of [[-3.4, .5], [-5.2, .8]]) b.tube('plate_dark', thin.map(([x, y]) => [x, y - 2.3 - k, d]), .3 * k + .12, 7, { tint: 1.1 });
    for (let x = part[0][0] + .6; x < part.at(-1)[0]; x += 1.45) { const i = part.findIndex(q => q[0] >= x), a = part[Math.max(0, i - 1)], z = part[i], y = lerp(a[1], z[1], (x - a[0]) / (z[0] - a[0] || 1)); b.at(x, y - 3.15, -4.3); b.box('plate_dark', -.2, -.34, -1.5, .2, .02, 1.25, .04, { tint: .8 }); b.at(); }   // sleepers: from the side it's a railway, not a deck
    for (let x = part[0][0] + 1; x < part.at(-1)[0]; x += 4.3) { const y = part.find(q => q[0] >= x)[1]; b.at(x, y - 3, -4.4); b.tube('plate_dark', [[0, 0, 0], [.4, -5, -1.4], [.1, -12, -3], [.3, -40, -3.6], [0, -90, -4]], .5, 7); b.at(); }
  }
  for (const [x, s] of [[u0, 1], [u1, -1]]) { const y = S.pts.find(q => q[0] >= x)[1] - 2.9; for (let i = 0; i < 4; i++) b.tube('plate_dark', [[x - s * 1.5, y + r.range(-.5, .3), -3.2 - i * .6], [x + s * r.range(.2, 1), y + r.range(-.4, .5), -3.2 - i * .6], [x + s * r.range(1, 2.2), y + r.range(-1.6, 1), -3 - i * .7]], u => .2 - .14 * u, 5, { tint: 1.3 }); }
  const rails = H.add(b), turns = x => H.path.corners.filter(c => c.x < x).length, here = turns(S.pts[0][0]);   // from two corners away its posts would only be a fence in the sky
  H.live.push((run, t, dt, cam) => { rails.visible = here - turns(cam.x) < 2; });
  // What's left of it when it hits the stump. Some of it stays on the deck, behind you.
  const bits = Array.from({ length: 12 }, (_, i) => { const m = free(2), a = r.range(1, 2.4); shelf(m, { x0: -a, x1: a, y0: 0, y1: r.range(-.3, .3) }, r.range(1, 1.7), -r.range(1.4, 3)); const o = m.build(H.mats), near = i % 3 === 2; o.traverse(q => { if (q.isMesh) q.material = H.mats.m.iceSkin; }); o.visible = false; H.group.add(o); return { o, x: r.range(-6, 6), d: near ? .5 : -1.5, vx: near ? r.range(8, 17) : r.range(2, 12), vy: r.range(9, 19), vd: near ? r.range(7, 11) : -r.range(1.5, 5), s: r.range(-7, 7), q: r.range(-5, 5), near }; });
  let hit = -1, was = null; const end = S.pts.at(-1), deck = S.y - S.drop;
  H.live.push((run, t, dt) => {
    const s = run.sheet; if (!s) return; if (s.st !== was) { if (s.st === 'gone' && was === 'slide') hit = 0; else if (s.st !== 'gone') { hit = -1; for (const b of bits) b.o.visible = false; } was = s.st; }
    if (hit >= 0 && hit < 4) { hit += dt; for (const b of bits) { const T = b.near ? 1.5 : (b.vy + Math.sqrt(b.vy * b.vy + 60 * .6)) / 60 * 2, u = Math.min(hit, T); b.o.visible = !b.near || hit < T; H.path.at(end[0] + b.x + b.vx * u, Math.max(b.near ? -1e9 : deck - .1, end[1] + .6 + b.vy * u - 30 * u * u), b.d + b.vd * u, b.o.position); b.o.rotation.set(b.s * u * .5, 0, b.q * u); } }
    if (s.st === 'slide' && dt) { // its wake
      const fx = H.view.fx, D = H.view.draw, h = w / 2, k = Math.min(1, s.v / 15), y = (f0 => (f0.y0 + f0.y1) / 2 + f0.py)(slab(run)); if (s.up !== 1) for (const e of [-1, 1]) if (Math.random() < dt * 34 * k) fx.smoke(s.x + e * h * .9, y - 1.6 + e * s.m * h, 1, [.86, .88, 1.15], 2, { vy: 1.5 + Math.random() * 3, w: .7, grow: 2.2, op: .34, life: .7, d: -2 + Math.random() * 3 });
      if (s.up !== 1 && Math.random() < dt * 40 * k) fx.burst(s.x + h, y - 1.5 + s.m * h, 2, [1.1, 1.08, 1.7], 5 + s.v * .5, { a: 2.1, arc: .5, life: .6, d: -1 + Math.random() * 2 });   // what its front edge throws up
      if (s.v > 9) for (let i = 0; i < (s.v > 21 ? 7 : 3); i++) { const x = s.x + (Math.random() - .35) * 40, q = y + (Math.random() - .4) * 20, d = Math.random() < .5 ? 2 + Math.random() * 3 : -5 - Math.random() * 6; D.streak(x, q, x + s.v * .13, q + (Math.random() - .5) * .3, .01, .05, [.85, .85, 1.2], .4 * k, d); }
    }
  });
}

// What there is to do on the way, and a picture that shows it early enough.
function moments(H) {
  const S = H.level.sheet; if (!S) return; const { path } = H, r = new Rng(77), at = (x, y) => { const g = new THREE.Group(); path.at(x, y, 0, g.position); g.rotation.y = path.heading(x); H.group.add(g); return g; };
  // The blade: an iron fin standing up between the rails. Its edge glows, because it bites.
  const A = at(S.blade, S.edge); let m = free(1.2); m.plate('plate_dark', [[-.75, -4.2], [.55, -4.2], [.42, -.5], [.05, 0], [-.12, 0], [-.55, -1.6]], -4.4, .75, .08, { tint: 1.9 }); m.plate('bronze', [[-.86, -2.5], [.62, -2.5], [.6, -2.1], [-.8, -2.1]], -4.5, .85, .06, { tint: 1.5 });
  m.poly('glow', [[-.14, .02, -4.3], [.08, .02, -4.3], [.08, .02, .76], [-.14, .02, .76]], { hue: [4, 1.7, .4] }); m.poly('glow', [[-.14, 0, .77], [.08, 0, .77], [.27, -.75, .77], [.14, -.75, .77], [-.03, -.16, .77], [-.25, -.75, .77], [-.37, -.75, .77]], { hue: [3.4, 1.35, .3] });
  for (const d of [-3.4, -5.2]) m.tube('plate_dark', [[-1.6, -4.4, d], [0, -3.6, d], [1.6, -4.4, d]], .22, 7, { tint: 1.4 }); A.add(m.build(H.mats));
  // The tooth: a beam reaching out over the track, and all the ice that has grown on it.
  const B = at(S.tooth, S.tips), low = new THREE.Group(); m = free(); m.tube('plate_dark', [[2.6, -58, -9], [1.5, -14, -8.4], [.9, .5, -7.8], [.5, 3.1, -7], [.1, 3.4, -4], [0, 3.2, 1]], u => .62 - .2 * u, 9, { tint: 1.5 }); m.tube('plate_dark', [[1.2, -5, -8.2], [.7, .6, -5.6], [.2, 3, -3.2]], .2, 7, { tint: 1.3 }); m.at(.05, 3.2, 1); m.hub('bronze', .55, { depth: .3 }); m.at();
  m.lathe('snowSkin', [[0, 3.95], [.5, 3.86], [.92, 3.6], [1.12, 3.2], [1.02, 2.8]], 12, { axis: 'y', flip: true, shade: i => [1.7, 1.8, 1.6, 1, .6][i] }); B.add(m.build(H.mats));
  // Everything that hangs grows out of one crust, and the crust sits on the beam: nothing starts in mid-air.
  const T = [], top = x => 3.15 - .22 * x * x; for (const d of [.55, -1.7, -3.3]) { const c = free(); c.tube('iceLoose', Array.from({ length: 9 }, (_, i) => { const x = (i / 8 - .5) * 3.3; return [x, top(x) - .02, d + Math.sin(i * 2.1) * .08]; }), u => .12 + .34 * Math.sin(Math.PI * clamp(u, .04, .96)) ** .6, 8, { tint: 1.3 }); B.add(c.build(H.mats)); }
  for (let i = 0; i < 13; i++) { const near = i < 6, x = (i % 6 - 2.5) * .5 + r.range(-.12, .12), d = near ? r.range(.35, .75) : r.pick([-1.7, -3.3]) + r.range(-.2, .2), end = near && i === 2 ? 0 : r.range(.02, .3) + Math.abs(x) * .3, y = top(x), q = icicle(r, r.range(.24, .4), y - end, 7).build(H.mats); q.position.set(x, y, d); T.push(q); low.add(q); } B.add(low);
  const hold = { view: 25, x: 0, y: 0, k: .9 }; let mine2 = false, broke = 0, was = null;
  H.live.push((run, t, dt, cam) => {
    const s = run.sheet, D = H.view.draw, p = run.p; if (run !== was || broke && s?.st === 'rest') { was = run; broke = 0; for (const q of T) { q.visible = true; q.position.y = q.userData.y ??= q.position.y; } }
    // Look ahead, the more so the faster it goes.
    if (s?.st === 'slide' && s.v > 5 && !calm()) { const k = clamp((s.v - 5) / 15, 0, 1); hold.view = 25 + 4 * clamp((s.v - 20) / 7, 0, 1); hold.x = p.x + 5 + (6 + s.v * .22) * k; hold.y = p.y + 2 - 1.6 * k; cam.hold = hold; mine2 = true; } else if (mine2) { mine2 = false; if (cam.hold === hold) cam.hold = null; }
    if (Math.abs(cam.x - S.blade) < 60) { const near = s?.blade > 0 && s.blade < 3 ? 1 : .35, k = near * (.75 + .25 * Math.sin(t * 22)); D.glow(S.blade, S.edge - .1, 1.9, AMBER, .9 * k, .8); D.streak(S.blade, S.edge - 2.4, S.blade, S.edge + .1, .02, .16, [3, 1.2, .3], k, .85); if (s?.blade === 1) { const u = t * 2.2 % 1; D.streak(S.blade, S.edge + .5 + u * 1.7, S.blade, S.edge + 1.1 + u * 1.7, .03, .13, [2.6, 1.1, .3], Math.sin(Math.PI * u), .8); } if (s?.blade === 2) for (let i = 0; i < 3; i++) H.view.fx.burst(S.blade + .2, S.edge - .5, 2, [1.1, 1.08, 1.8], 9 + Math.random() * 6, { a: 2 + Math.random() * .6, arc: .5, life: .6, d: -3 + Math.random() * 3.6 }); if (s?.blade === 3 && s.st === 'slide' && s.x - S.w / 2 < S.blade) H.view.fx.smoke(S.blade, S.edge - .4, 2, [.9, .92, 1.15], 4, { vx: 6, vy: 4, w: .7, grow: 2.2, op: .5, life: .7, d: -2 + Math.random() * 2.6 }); }
    if (Math.abs(cam.x - S.tooth) < 60) { const near = s?.tooth === 1 ? 1 : .3, k = near * (.75 + .25 * Math.sin(t * 22)); if (!broke) for (const x of [-1, -.35, .35, 1]) { D.glow(S.tooth + x, S.tips + .15 + Math.abs(x) * .4, .85, AMBER, .75 * k, .9); if (s?.tooth === 1) { const u = (t * 2.2 + x) % 1; D.streak(S.tooth + x, S.tips - u * .9, S.tooth + x, S.tips - .35 - u * .9, .02, .09, [2.6, 1.1, .3], Math.sin(Math.PI * u) * .9, .9); } } if (broke) { broke += dt; for (let i = 0; i < T.length; i++) if (i % 2 < 1) T[i].position.y -= dt * 24 * broke; if (broke > 1) for (let i = 0; i < T.length; i += 2) T[i].visible = false; } }
    if (H.crack) { broke ||= .01; H.crack = false; }
  });
}

// --- Round about ----------------------------------------------------------------------
// One band of the shoulder plate: long, bowed outward, its lower lip hanging over the
// next one down. Ends are cut on the slant, so a gap between two reads as a joint.
function lame(m, x0, x1, y, h, d, k, cut, H, rr) {
  const n = Math.max(3, Math.ceil((x1 - x0) / 2.2)), P = [[-.02, -.5, .3], [0, 1.15, 1.5], [.05, 1.32, 1.25], [.35, 1.05, 1], [.72, .5, .8], [1.08, -.5, .5]], bow = x => 1 - Math.abs((x - x0) / (x1 - x0) * 2 - 1) ** 4 * .5;
  m.uvk = .34; m.grid(Math.sin(x0 * 3.7 + y * 1.9) > 0 ? 'frost' : 'frost_b', Array.from({ length: n + 1 }, (_, i) => { const u = i / n, x = lerp(x0, x1, u); return P.map(([v, o]) => [clamp(x + (u < .01 || u > .99 ? cut * (v - .5) : 0), x0 - 1, x1 + 1), y + h * v - .5 * (1 - bow(x)), d + o * bow(x)]); }), { flip: true, shade: (i, j) => P[j][2] * k, hue: FROST, du: x0 * .137, dv: y * .211 }); m.uvk = 1;
  if (rr && x1 - x0 > 8) for (let i = 0, q = Math.round((x1 - x0) / 9); i < q; i++) { const c = lerp(x0, x1, (i + .5) / q); fit(H, m, c, y + h * .56, d, 7, h * .5, rr, (a, b) => lerp(1.05, .5, clamp((b + h * .21) / (h * .37), 0, 1)) * bow(c + a) + .04); }
  for (const u of [.04, .96]) for (const v of [.2, .55]) { const x = lerp(x0, x1, u); m.at(x, y + h * v, d + 1.02 * bow(x)); m.lathe('plate_dark', [[.34, 0], [.34, .16], [.2, .26], [0, .28]], 8, { tint: 1.5 }); m.at(); }
  m.uvk = 1;
}
// The shoulder: bands of frosted armor, whole where you're down in its shelter, and
// open where the sky belongs.
function body(H) {
  const rail = x => L.sheet.pts.find(q => q[0] >= x)?.[1] ?? L.sheet.pts.at(-1)[1];   // the sledge starts in a gorge, and where it flies there's nothing but sky
  const { path, level: L } = H, r = new Rng(23), open = { 1: .8, 2: .6, 3: .62, 5: .56, 6: .64 }, skirt = { 0: 1, 4: 1, 7: 1, 8: 1, 9: 1 };
  for (const f of path.faces) {
    const near = L.floors.filter(q => q.x1 > f.x0 && q.x0 < f.x1), yl = Math.min(...near.map(q => q.y0)) - 18, yh = Math.max(...near.map(q => Math.max(q.y0, q.y1))) + 26, x0 = f.x0 + 2, x1 = f.x1 - 2, fill = open[f.i] ?? .9;
    const low = (a, b) => Math.min(1e9, ...near.filter(q => !q.arm && q.x1 > a && q.x0 < b).map(q => Math.min(q.y0, q.y1) - (q.sheet ? 22 : 0)), ...L.arms.filter(q => q.x > a - 4 && q.x0 < b + 4).map(q => q.y - 46), ...(f.i === 7 && b > L.sheet.leap[0] - 15 ? [Math.min(rail(a), rail(b)) - 11] : []));
    let m = H.batch(), row = 0; const first = H.group.children.length;
    for (let y = yl; y < yh; row++) {
      const h = r.range(5.2, 7), back = -5.6 - .5 * Math.sin(row * .8 + f.i), cut = row % 2 ? 1.1 : -1.1; let x = x0, last = -1e9;
      const deck = f.i === 1 ? near[0].y0 : 0, wide = f.i === 6 ? 21 : 13, door = f.i === 1 && y + h > deck + 1 && y < deck + 15 ? f.x0 + 38 : f.i === 6 && y + h > 139 && y < 160 ? f.x0 + 12 : 0;   // the sky stands open behind the first pillar, and behind the two that become bridges
      const roof = L.shelter && L.shelter.x0 > f.x0 && L.shelter.x1 < f.x1 && y + h > L.shelter.y0 - 2 && y < L.shelter.y1 + 3, hug = f.i === 9 && y > low(x0, x1) - 8;   // behind the vent and behind the hands: a wall without gaps
      if (hug) { if (y < low(x0, x1) + 13) lame(m, x0 - 1, x1 + 1, y, h, -11.5, .4, 0, H, r); y += h * .86; if (row % 3 === 2) { H.add(m); m = H.batch(); } continue; }
      while (x < x1 - 3) { let w = Math.min(x1 - x, r.range(13, 27)); const gate = f.i === 7 ? L.sheet.leap[0] - 18 : 0; if (x < gate - 3) w = Math.min(w, gate - x > 34 ? w : gate - x > 20 ? (gate - x) / 2 : gate - x); if (door && x < door + wide) { if (x > door - 4) { x = door + wide; continue; } w = Math.min(w, door - x); } const under = low(x, x + w), deep = f.i === 7 && y + h < Math.min(under, rail(x)) - 24; if (roof && x < L.shelter.x1 + 2 && x + w > L.shelter.x0 - 2 || !deep && (skirt[f.i] ? y + h * 1.1 < under - (f.i === 8 ? 8 : 1.6) : r.chance(fill) || y + h < yl + 16)) { lame(m, x + .25, x + w - .25, y, h, back + r.range(-.25, .25), r.range(.34, .5), cut, H, r); if (last === x) m.box('plate_dark', x - 1.9, y + .2, back - 2, x + 1.9, y + h, back - 1.5, .05, { tint: .35 }); last = x + w; } x += w; }   // behind a joint it's dark: a strip of sky in there looks like something hanging in front
      y += h * .86; if (row % 3 === 2) { H.add(m); m = H.batch(); }
    }
    H.add(m); m = H.batch();   // what holds them: struts and hoses behind, seen through the joints
    const legs = []; for (let i = 0; i < (skirt[f.i] ? 0 : 8); i++) { let x = r.range(x0 + 1, x1 - 1); if (f.i === 1 && x > f.x0 + 35 && x < f.x0 + 53) x -= 30; const y = yl - 85, l = yh + 10 - y, s = r.range(-5, 5); legs.push([x, y, l, s]); m.tube('plate_dark', Array.from({ length: 13 }, (_, k) => [clamp(x + s * Math.sin(k / 12 * 6.2), x0, x1), y + l * k / 12, -8.4 - Math.abs(Math.sin(k / 12 * 6.2)) * 1.4]), r.range(.24, .7), 7, { tint: .7 }); }
    if (!skirt[f.i]) for (let i = 0; i < 2; i++) { const [lx, ly, l, s] = legs[i * 3 + 1], u = r.range(.62, .84), x = clamp(lx + s * Math.sin(u * 6.2), x0 + 4, x1 - 4), y = ly + l * u; m.at(x, y, -8.6); m.hub('plate_dark', r.range(4, 7.5)); m.at(); }
    H.add(m);
    // Two corners away you'd see it from behind, and plates have no back: only their pipes
    // and bolts would hang there in the sky.
    const own = H.group.children.slice(first), turns = x => path.corners.filter(c => c.x < x).length, mine = turns(f.x0 + 1); H.live.push((run, t, dt, cam) => { const on = Math.abs(turns(cam.x) - mine) < 2; if (own[0] && own[0].visible !== on) for (const l of [own, H.perFace[f.i]]) for (const o of l) o.visible = on; });   // and its decks with it
  }
  { const f = path.faces[1], y = L.floors.find(q => q.x0 > f.x0 + 38).y0; H.marks.push({ x: f.x0 + 51.5, y: y + 6.9, d: 1.17, w: 1.9, n: 2 }); }   // two arrows, up, beside the first pillar
  // Eaves for the icicles: a lip of old ice on a steep slope, nothing to stand on. Where
  // there's a deck close above, a dark bracket under it instead: anything bright and level
  // would look like floor.
  { const m = H.batch(), f = path.faces[6]; for (const b of L.blocks) if (b.x0 >= f.x0 && b.x1 <= f.x0 + 47 && b.y1 - b.y0 > 20 && b.pillar === undefined) { m.at((b.x0 + b.x1) / 2, b.y0, 0); m.box('plate_dark', (b.x0 - b.x1) / 2 + .1, -75, -4.6, (b.x1 - b.x0) / 2 - .1, .1, .8, .1, { tint: .8 }); m.at(); } H.add(m); }   // the crevasse's towers, seen from the arm far below: they go down into the clouds
  { const b = L.blocks.find(q => q.hands === 'right'), m = H.batch(); if (b) { block.call(H, m, { ...b, y0: b.y0 - 30, y1: b.y0 + .05 }); m.at((b.x0 + b.x1) / 2, b.y0 - 30, 0); m.box('plate_dark', (b.x0 - b.x1) / 2 + .1, -80, -4.6, (b.x1 - b.x0) / 2 - .1, .1, .8, .1, { tint: .8 }); m.at(); H.add(m); } }   // boss-hand's wall stops under its deck; the picture of it doesn't
  const m = H.batch(), G = []; for (const q of L.ice.filter(q => q.pipe === undefined).sort((a, b) => a.x - b.x)) { const w = q.k === 'pillar' ? 2.6 : 1.5, g = G.find(v => Math.abs(v.y - q.y) < .6 && q.x - w < v.x1 + 1.2); if (g) g.x1 = q.x + w; else G.push({ x0: q.x - w, x1: q.x + w, y: q.y, flat: q.flat }); }
  for (const g of G) { const n = Math.max(6, Math.ceil((g.x1 - g.x0) / .5)), over = Math.min(1e4, ...L.floors.filter(q => !q.arm && q.x1 > g.x0 && q.x0 < g.x1 && q.y0 > g.y - .2).map(q => q.y0));
    if (over < g.y + 5.5 && g.flat) { // out in the gap, with a bridge to come above it: it hangs on two cables, and comes to a point. Any edge there would be a step for whoever's in a hurry
      const c = (g.x0 + g.x1) / 2; m.at(c, g.y, 0); m.lathe('iceLoose', [[1.7, 0], [1.15, .55], [.5, 1.35], [.06, 2.2], [0, 2.2]], 9, { axis: 'y', flip: true, shade: i => [.7, .4, .3, .25, .2][i] }); for (const e of [-1, 1]) m.tube('plate_dark', [[e * 1.05, .3, -.1], [e * 1, 6, -1.6], [e * .9, 24, -4.6]], .1, 6, { tint: 1 }); m.at(); continue; }
    if (over < g.y + 5.5 && !g.flat) { const c = (g.x0 + g.x1) / 2, w = (g.x1 - g.x0) * .5 - .5, h = clamp(over - g.y - .9, .5, 3.6); m.at(c, g.y - .15, 0); m.box('plate_dark', -w, 0, -5, w, h, .1, .12, { tint: .55 }); for (const x of [-w * .7, w * .7]) m.tube('plate_dark', [[x, h * .5, -.4], [x, h * .6 + .4, -5]], .16, 7, { tint: .8 }); m.at(); continue; }
    // Ice below, where the icicles come out of it. Above, a hood of dark iron, steep to all sides: whoever could stand on the one over the crevasse would be past its second bridge.
    const c = (g.x0 + g.x1) / 2, rim = (x, u) => Math.sin(Math.PI * clamp(u, .02, .98)) ** .4;
    m.grid('iceSkin', Array.from({ length: n + 1 }, (_, i) => { const u = i / n, x = lerp(g.x0, g.x1, u), e = rim(x, u), w = wob(x); return [[x, g.y - .2, -5], [x, g.y - (.1 + .3 * w) * e, -.2 * e], [x, g.y + .28, (.6 + .14 * w) * e], [x, g.y + .5, (.3 + .1 * w) * e]]; }), { flip: true, shade: (i, j) => [.5, 1.1, .5, .2][j] });
    { const a = (g.x1 - g.x0) / 2 + .12, H2 = Math.min(clamp(a * 1.1, 2, 3.2), over - g.y - .9), B = g.y + .34, T2 = B + H2, k = a * .78, F2 = .74, Z = -4.4;   // one slanted plate of the hull, bolted on
      m.poly('plate_dark', [[c - a, B, F2], [c + a, B, F2], [c + k, T2, Z], [c - k, T2, Z]], { tint: .62 }); m.poly('plate_dark', [[c - a, B, Z], [c - a, B, F2], [c - k, T2, Z]], { tint: .4 }); m.poly('plate_dark', [[c + a, B, F2], [c + a, B, Z], [c + k, T2, Z]], { tint: .4 });
      m.poly('plate_dark', [[c - a, B - .34, F2], [c + a, B - .34, F2], [c + a, B, F2], [c - a, B, F2]], { tint: .85 });
      for (const e of [-1, 1]) { m.tube('plate_dark', [[c + e * (a - .18), B + .05, F2 - .05], [c + e * (k - .1), T2 + .02, Z]], .11, 6, { tint: 1 }); for (const u of [.14, .5]) { m.at(lerp(c + e * (a - .5), c + e * (k - .42), u), lerp(B, T2, u) + .04, lerp(F2, Z, u)); m.box('bronze', -.09, -.06, -.09, .09, .07, .09, .02, { tint: .8 }); m.at(); } } } }
  H.add(m);
}

// The northern lights: three curtains, hung round the sky.
function lights(H) {
  const mat = k => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: U.time, uChill: CHILL, k: { value: k } },
    vertexShader: 'varying vec2 v; uniform float uTime, k; void main(){ v = uv; vec3 p = position; float a = uv.x * 40. + k * 9.; p.x *= 1. + .05 * sin(a * .6 + uTime * .11) + .03 * sin(a * 1.7 - uTime * .17); p.z *= 1. + .05 * sin(a * .6 + uTime * .11); p.y += 26. * sin(a * .45 + uTime * .07 + k * 3.) + 9. * sin(a * 1.3 - uTime * .2); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }',
    fragmentShader: `varying vec2 v; uniform float uTime, k; uniform vec3 uChill; float h(float n){ return fract(sin(n * 127.1) * 43758.5); } float ns(float x){ float i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(h(i), h(i + 1.), f); }
      void main(){ float x = v.x * 90. + k * 31., s = uTime * (.25 + uChill.x * 1.2); float ray = ns(x * 2.3 + s) * .5 + ns(x * 7.1 - s * 1.7) * .32 + ns(x * 19. + s * 2.) * .18; float patch_ = smoothstep(.34, .72, ns(v.x * 11. + k * 5. + uTime * .02) * .7 + ns(v.x * 27. - uTime * .05) * .3) * smoothstep(0., .05, v.x) * smoothstep(1., .95, v.x);   // its end meets its beginning somewhere: it's dark there
        float y = v.y, body = smoothstep(0., .14, y) * exp(-y * (3.2 - ray * 1.6)) * (.3 + ray * 1.05); vec3 c = mix(vec3(.8, .62, .95), vec3(1.05, .3, .66), smoothstep(.0, .12, y)); c = mix(c, vec3(.5, .22, 1.25), smoothstep(.14, .55, y));
        float a = body * patch_ * (.14 + .26 * uChill.z + 1.2 * uChill.x * ray); gl_FragColor = vec4(c * a, 1.); }` });
  const g = new THREE.Group(); [[430, 150, 74, .2], [390, 110, 56, .9], [460, 190, 104, 1.7]].forEach(([R, h, y, k]) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(R, R * .97, h, 160, 10, true), mat(k)); m.position.y = y; m.rotation.y = k * 2; m.frustumCulled = false; m.renderOrder = -9; g.add(m); }); H.group.add(g);
  H.live.push((run, t, dt, cam) => { const p = cam.c.position; g.position.set(p.x, p.y, p.z); for (const k of H.view.sky.cards) if (!k.dyed) { k.dyed = true; k.g.material.uniforms.tint.value.set('#8a78c8'); k.g.material.uniforms.haze.value = .55; } });
}

// Snow in the air. It drifts one way, turns before a gust and streams with it; when a
// shiver is coming it hangs still; and then the front shakes it off every edge.
function weather(H) {
  const R = (a, b) => a + (b - a) * Math.random(), S = Array.from({ length: 190 }, () => ({ x: 0, y: 0, d: 0, t: 9, l: 1, o: 0, w: 1 })), G = Array.from({ length: 46 }, () => ({ x: 0, y: 0, t: 9, l: 1, f: null })), Q = H.level.shelter, inside = (x, y) => Q && x > Q.x0 && x < Q.x1 && y > Q.y0 && y < Q.y1; let flow = -1.6, still = 1, last = 0, of = H.run;
  H.live.push((run, t, dt, cam) => {
    const floors = run.T.floors; if (run !== of) { of = run; for (const s of G) s.t = 9; }
    { const p = run.p; if (dt && p.st === 'air' && p.wall && p.wallO?.slick && Math.random() < dt * 26) { const x = p.x + p.wall * p.hw; H.view.fx.burst(x, p.y + 1.1 + Math.random() * .5, 1, [1.1, 1.1, 1.6], 3, { a: 1.57 + p.wall * .7, arc: .8, life: .35 }); H.view.fx.smoke(x, p.y + .4, 1, [.9, .92, 1.15], .4, { w: .25, grow: 1.6, op: .4, life: .4 }); } }
    const D = H.view.draw, c = run.chill, C = CHILL.value, cx = cam.x, cy = cam.y, g = run.gust; if (c) { const due = c.shake > 0 && (c.frost.some(f => f.live && f.hit !== c.n && Math.abs((f.x0 + f.x1) / 2 + f.px - cx) < 30) || c.ice.some(i => i.st === 'hang' && !i.idle && i.hit !== c.n && Math.abs(i.x - cx) < 30)) || run.organ?.st === 'break'; C.x = c.tell > 0 ? c.tell : due ? 1 : damp(C.x, 0, 5, dt || 1);   // it glows until the front has been, not just until it sets out
      C.y = c.k; C.z = damp(C.z, .4 + .3 * Math.sin(t * .13) + .3 * c.k, 1.5, dt || 1); }
    still = damp(still, c?.tell > 0 ? .05 : 1, c?.tell > 0 ? 3 : 4, dt || 1);
    const blow = g ? Math.abs(g.v) : 0, want = blow > .02 ? g.v * 21 : g && g.soon < 1.1 ? g.dir * lerp(2.6, 0, g.soon / 1.1) : -1.6 - 5 * C.y; flow = damp(flow, want, blow > .02 ? 5 : 2.2, dt || 1);
    for (const s of S) {
      s.t += dt; if (s.t > s.l || Math.abs(s.x - cx) > 26 || Math.abs(s.y - cy) > 15) { s.x = cx + R(-24, 24); s.y = cy + R(-11, 13); s.d = R(-9, 4.5); s.t = 0; s.l = R(2, 5); s.o = R(0, 6); s.w = R(.6, 1.4); }
      const vx = (flow * s.w + Math.sin(t * .9 + s.o) * .8) * still, vy = (-.75 * s.w * (1 + blow * 1.6) + Math.sin(t * 1.4 + s.o * 2) * .35) * still; s.x += vx * dt; s.y += vy * dt; if (inside(s.x, s.y) && s.d > -6) { s.t = 9; continue; }
      const a = Math.min(1, s.t * 2, (s.l - s.t) * 2), v = Math.abs(vx); D.glow(s.x, s.y, .055 + .035 * s.w, [.95, .95, 1.25], .8 * a, s.d); if (v > 5) D.streak(s.x - vx * .07, s.y - vy * .07, s.x, s.y, .01, .045, [.8, .78, 1.1], Math.min(.6, v * .04) * a, s.d);
    }
    if (blow > .1 && g.open) for (const s of G) { // and off the ground: spindrift, streaming low over every deck
      s.t += dt; if (s.t > s.l) { const f = floors[Math.floor(Math.random() * floors.length)]; if (!f.live || f.look === 'warm' || Math.abs((f.x0 + f.x1) / 2 + f.px - cx) > 24 || Math.abs(f.y0 + f.py - cy) > 12) continue; s.f = f; s.x = R(f.x0, f.x1) + f.px; s.t = 0; s.l = R(.25, .6); s.h = R(.04, .5); s.d = R(-2.6, .9); }
      const f = s.f, vx = g.v * 19; s.x += vx * dt; if (s.x < f.x0 + f.px || s.x > f.x1 + f.px + 3) { s.t = 9; continue; } const y = run.T.height(f, s.x) + s.h; D.streak(s.x - vx * .12, y, s.x, y + .03, .02, .1, [.72, .74, 1.05], .42 * Math.sin(Math.PI * s.t / s.l) * blow, s.d);
    }
    for (const f of floors) if (f.look === 'warm' && Math.abs((f.x0 + f.x1) / 2 - cx) < 24 && Math.abs(f.y0 - cy) < 14) { D.glow((f.x0 + f.x1) / 2, f.y0 - .2, 3.4, [1, .42, .14], .22 + .05 * Math.sin(t * 2 + f.x0), -.4); if (Math.random() < dt * 5) H.view.fx.smoke(R(f.x0 + .3, f.x1 - .3), f.y0 + .1, 1, [.6, .52, .6], .4, { vy: R(1, 2.2), w: .5, grow: 1.6, op: .22, life: 1.4, d: R(-2.6, .2) }); }
    if (c?.frost && dt) for (const f of c.frost) if (!f.live && f.gone > 0 && f.gone < 1 && Math.abs((f.x0 + f.x1) / 2 + f.px - cx) < 26 && Math.abs(f.y0 + f.py - cy) < 15) { // where a slab is about to be again
      const u = 1 - f.gone, w = (f.x1 - f.x0) / 2 * (.25 + .75 * u), x = (f.x0 + f.x1) / 2 + f.px, y = f.y0 + f.py - .06; for (const d of [-2.2, -.9, .5]) D.streak(x - w, y, x + w, y, .02, .05 + .1 * u, [.8, .86, 1.5], .25 + .65 * u, d);
      if (Math.random() < dt * 26) { const e = Math.random() < .5 ? -1 : 1; D.glow(x + e * w, y, .5, [.8, .85, 1.5], .8, R(-2, .6)); H.view.fx.burst(x + e * w * Math.random(), y, 1, [1.1, 1.1, 1.7], 1.6, { a: 1.57, arc: 2, life: .4 }); }
    }
    if (c?.front > -1e8 && c.shake > 0) { // where the front is right now
      const x = c.front, was = Math.min(last || x, x + 6); if (Math.abs(x - cx) < 30) for (const f of floors) if (f.live && f.x0 + f.px < was && f.x1 + f.px > x && Math.abs(f.y0 + f.py - cy) < 14) for (let i = 0; i < 2; i++) { const q = clamp(R(x, was), f.x0 + f.px, f.x1 + f.px), y = run.T.height(f, q); H.view.fx.smoke(q, y + .1, 1, [.86, .88, 1.1], 1, { vy: R(1, 3.4), w: .55, grow: 1.9, op: .34, life: .7, d: R(-3.4, -1.3) }); if (Math.random() < .5) H.view.fx.burst(q, y + .1, 2, [1.1, 1.1, 1.5], 5, { a: 1.57, arc: 1, life: .5 }); }
      last = x;
    } else last = 0;
  });
}
const mine = run => run.level.theme === 'ice';
when('chillTell', (v, e, run, fx, cam) => { if (mine(run)) cam.trauma = Math.max(cam.trauma, .16); });
when('chillShake', (v, e, run, fx, cam) => { if (mine(run)) cam.trauma = Math.max(cam.trauma, .62); });
const shards = (fx, x, y, n, s, d = 0) => { for (let i = 0; i < n; i++) { const a = Math.random() * 3.14, k = s * (.3 + .7 * Math.random()); fx.burst(x + (Math.random() - .5) * 1.4, y + Math.random() * .6, 1, [1.1, 1.05, 1.9], k, { a, arc: .2, life: .5 + Math.random() * .4, d }); } fx.smoke(x, y + .3, Math.ceil(n / 5), [.8, .8, 1.05], s * .3, { w: .6, grow: 1.8, op: .4, life: .7 }); };
when('iceLand', (v, e, run, fx, cam, near) => { if (e.flat) for (const k of [-.5, .5]) shards(fx, e.x + k * e.w, e.y, 22, 12); else shards(fx, e.x, e.y, e.big ? 40 : 9, e.big ? 13 : 7); if (e.big) cam.shake(.55, near(e.x, e.y)); });
when('iceBreak', (v, e, run, fx) => { const h = e.h || 1; for (let i = 0; i < (e.big ? 7 : 1); i++) shards(fx, e.x + (e.flat ? (i / 6 - .5) * e.w : 0), e.y + (e.flat ? 0 : h * i / 7), e.big ? 8 : 5, 8); });
when('frostDrop', (v, e, run, fx) => { for (let i = 0; i < 4; i++) shards(fx, e.x + (i / 3 - .5) * e.w, e.y, 3, 5); });
when('sheetEnd', (v, e, run, fx, cam) => { for (let i = 0; i < 12; i++) shards(fx, e.x - 6 + i * 1.3, e.y, 14, 12 + i); for (let i = 0; i < 26; i++) fx.smoke(e.x + 2 + Math.random() * 7, e.y + Math.random() * 1.5, 1, [.9, .92, 1.15], 3, { vx: 4 + Math.random() * 12, vy: 2 + Math.random() * 9, w: 1.4, grow: 2.6, op: .5, life: 1.5, d: -5 + Math.random() * 6 }); cam.trauma = 1; cam.kick = Math.max(cam.kick, .9); });
when('frostLand', (v, e, run, fx) => { for (let i = 0; i < 5; i++) shards(fx, e.x + (i / 4 - .5) * e.w, e.y, 7, 8); });
when('sheetCut', (v, e, run, fx, cam) => { for (let i = 0; i < 5; i++) shards(fx, e.x, e.y + .2 * i, 9, 13); cam.trauma = Math.max(cam.trauma, .5); });
when('sheetTrip', (v, e, run, fx, cam) => { if (e.k === 'tooth') { v.hull.crack = true; for (let i = 0; i < 5; i++) shards(fx, e.x + .5, e.y + .3 * i, 9, 11); } for (let i = 0; i < 12; i++) fx.smoke(e.x + (Math.random() - .3) * 1.6, e.y + (Math.random() - .5) * 1.4, 1, [.93, .95, 1.15], 3, { vx: -4 + Math.random() * 7, vy: Math.random() * 5, w: .7, grow: 2, op: .6, life: .7, d: Math.random() * 1.2 }); cam.trauma = Math.max(cam.trauma, .55); cam.kick = Math.max(cam.kick, .4); });
when('sheetClear', (v, e, run, fx) => { fx.ring(fx.at(e.x, e.y, 0), .5, 3.6, [.9, 1, 1.7], .35, .7); fx.burst(e.x, e.y, 14, [1.2, 1.2, 2], 9, { life: .5 }); });
when('sheetLeap', (v, e, run, fx, cam) => { cam.trauma = Math.max(cam.trauma, .4); });
when('sheetSlam', (v, e, run, fx, cam) => { for (let i = 0; i < 9; i++) shards(fx, e.x - 6 + i * 1.5, e.y - 1.4, 10, 12); cam.trauma = Math.max(cam.trauma, .9); cam.kick = Math.max(cam.kick, .6); });
when('sheetOn', (v, e, run, fx, cam) => { fx.smoke(e.x, e.y + .1, 7, [.86, .88, 1.12], 2, { w: .5, grow: 1.8, op: .4, life: .6 }); for (const k of [-1, 1]) shards(fx, e.x + k * 1.2, e.y, 3, 5); cam.trauma = Math.max(cam.trauma, .3); });
when('sheetGo', (v, e, run, fx, cam) => { const h = run.level.sheet.w / 2; for (let i = 0; i < 5; i++) shards(fx, e.x - h - .3 + Math.random() * .8, e.y - .3 * i, 8, 11); for (let i = 0; i < 12; i++) fx.smoke(e.x - h + Math.random() * 1.5, e.y - Math.random() * 1.6, 1, [.88, .9, 1.14], 3, { vx: -2 + Math.random() * 5, vy: 1 + Math.random() * 4, w: .8, grow: 2.3, op: .5, life: .9, d: -3.4 + Math.random() * 4 }); cam.trauma = Math.max(cam.trauma, .8); });

// The vent two can warm their hands at.
PROPS.vent = (H, m, q) => {
  m.at(q.x, q.y, -.9); m.box('plate_dark', -1.9, -.02, -1.1, 1.9, .2, 1.1, .08, { tint: 1.5 }); for (let i = 0; i < 9; i++) m.poly('glow', [[-1.6 + i * .37, .215, .85], [-1.42 + i * .37, .215, .85], [-1.42 + i * .37, .215, -.85], [-1.6 + i * .37, .215, -.85]], { hue: [3, 1.25, .4] });
  m.tube('bronze', [[-2.3, .1, -.9], [-2.3, .1, .9]], .13, 8, { tint: 1.4 }); m.tube('bronze', [[2.3, .1, -.9], [2.3, .1, .9]], .13, 8, { tint: 1.4 }); m.tube('plate_dark', [[0, .1, -1], [.2, -.4, -2], [.5, -3, -3]], .5, 9, { tint: .9 }); m.at();
  H.live.push((run, t, dt, cam) => { if (Math.abs(cam.x - q.x) > 30 || Math.abs(cam.y - q.y) > 16) return; const D = H.view.draw, k = 1 + .12 * Math.sin(t * 3.1) + .07 * Math.sin(t * 7.7); D.glow(q.x, q.y + .5, 4.6 * k, [1.2, .5, .16], .42, -.8); D.glow(q.x, q.y + 1.8, 8, [1, .4, .13], .14 * k, -1.6); if (Math.random() < dt * 16) H.view.fx.smoke(q.x + (Math.random() - .5) * 2.6, q.y + .3, 1, [.78, .62, .56], .3, { vy: 1.6 + Math.random() * 2, w: .5, grow: 2, op: .2, life: 1.9, d: -1.8 + Math.random() }); if (Math.random() < dt * 5) H.view.fx.ember(H.view.fx.at(q.x + (Math.random() - .5) * 2.4, q.y + .3, -.8), H.view.fx.dir(q.x, (Math.random() - .5) * .6, 1.6 + Math.random()), [2.4, 1, .3], 1.4, .06); });
};

// The first thing you see: how small RIG is in there, and the sky outside. Moving on
// ends it.
function opening(H) {
  let first = null; H.live.push((r, t, dt, cam) => {
    if (first === null && r.time > 0) first = cam.wide > .5 && r.time < 1; if (!first) return;
    if (r.p.x > H.level.start.x + 4 || r.time > 3.6) { first = false; cam.hold = null; } else cam.hold = { view: 42, x: r.p.x + 19, y: r.p.y + 6, k: 1 };
  });
}
// The first pillar, staged: the whole room in the picture, the icicle in the middle of
// it, until one has come down and stood for a moment.
function lesson(H) {
  const f = H.path.faces[1], i0 = H.level.ice.findIndex(q => q.k === 'pillar'), P = H.level.ice[i0], y = H.level.blocks.find(b => b.pillar === P.id).y0; let held = false, seen = 0;
  H.live.push((run, t, dt, cam) => {
    if (seen > 1.5) return; const i = run.chill?.ice[i0], p = run.p; if (i?.st === 'stand') seen += dt;
    const on = seen <= 1.5 && p.x > P.x - 8 && p.x < f.x0 + 50.5 && p.y > y - 3 && p.y < y + 9;
    if (on) { held = true; cam.hold = { view: 21, x: P.x - .5, y: y + 5.1, k: 1 }; } else if (held) { held = false; cam.hold = null; }
  });
}
THEMES.ice = H => { const fill = H.view.sky.fill.color, was = fill.getHex(); fill.set('#8d86e8'); const leave = H.leave; H.leave = () => { leave?.call(H); fill.set(was); };   // the light round the corners: every level shares it
  skins(H); body(H); lights(H); icicles(H); slabs(H); arms(H); sheet(H); shell(H); moments(H); weather(H); opening(H); lesson(H); };
Object.assign(THEMES.ice, { walk(m, f) { skins(this); return walk.call(this, m, f); }, block(m, b) { skins(this); return block.call(this, m, b); } });
