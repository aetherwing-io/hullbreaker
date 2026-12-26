// SEPSIS: the inside of a throat, the inside of a mouth, and the outside of a
// head. Each is its own set, shown only from where it can be seen.
import { THREE, U, hook } from '../shared.js';
import { THEMES, BLOCKS } from '../hull.js';
import { PROPS } from '../props.js';
import { Mesher, WARM, RED } from '../mesher.js';
import { surface } from '../materials.js';
import { Rng, lerp, clamp, damp, smooth, angDiff } from '../../core/math.js';
import { HEAD, RING, FLOOR, AT } from '../../levels/sepsis.js';
import { FaceView } from '../bosses/face.js';
import { when } from '../events.js';
import { GLOW, SMOKE, STAR } from '../draw.js';
import { prepare } from '../ending.js';
import { LastCity } from '../lastcity.js';
import { mesher } from '../foes/parts.js';
import { tusk, stub, molar, flesh, saying } from '../mouth.js';

const EMBER = [2.6, .8, .16], HOT = [1, .3, .07], PALE = [1.12, 1.08, .98], rnd = (a, b) => a + (b - a) * Math.random();

// One face's own flat frame, good past its corners.
export function flat(path, i) {
  const f = path.faces[i], q = path.span((f.x0 + f.x1) / 2);
  return { bends: [], span: () => q, mitre(x, y, d, o) { const e = x - q.x; o.x = q.px + e * q.c + d * q.s; o.y = y; o.z = q.pz - e * q.s + d * q.c; return o; } };
}
const world = { bends: [], span: () => ({ x: 0, px: 0, pz: 0, c: 1, s: 0 }), mitre: (x, y, d, o) => o.set(x, y, d) };

THEMES.throat = Object.assign(H => {
  const set = (H.sets = { throat: new THREE.Group(), silo: new THREE.Group(), mouth: new THREE.Group(), head: new THREE.Group(), front: new THREE.Group() });   // mouth: from inside. front: the same place with the lips and the cheek on
  for (const k in set) H.group.add(set[k]);
  const put = (k, m, o) => { const g = H.add(m, o); set[k].add(g); return g; };
  gullet(H, put); mouth(H, put); skull(H, put); ear(H, put); crown(H, put); first(H, put);
  H.face = new FaceView(H, set.head);
  bile(H, set); machines(H, set); weather(H, set); upward(H, put);
}, {});

// The first wall: up, and at the top round the corner to the right. Nobody can see that from below, and above the last ledge there is only wall.
// The same boards as later on, lit from the start, the light running along the way.
function first(H, put) {
  const m = H.batch(), X = H.path.faces[0].x0, boards = [[26.4, 5.7, 1], [19.5, 10.8, 1], [27, 18.5, 1], [20.5, 27.4, 0], [28.6, 27.3, 0], [35, 27.3, 0]].map(([x, y, up]) => [X + x, y, up]);
  for (const [x, y] of boards) {
    m.at(x, y, -1.7); m.plate('plate_dark', [[-1.15, -.85], [1.15, -.85], [1.3, -.7], [1.3, .7], [1.15, .85], [-1.15, .85], [-1.3, .7], [-1.3, -.7]], -.22, 0, .08, { tint: 1.5 });
    for (const [a, b] of [[-1.1, -.65], [1.1, -.65], [1.1, .65], [-1.1, .65]]) m.bolt(a, b, .02, .08);
    for (const s of [-.8, .8]) m.tube('bronze', [[s, .8, -.1], [s * 1.05, 1.9, -.5], [s * 1.1, 3, -1.4], [s * 1.1, 3.4, -4.4]], .05, 5, { tint: 1.3 });
  }
  m.at(); put('throat', m); const end = X + H.path.faces[0].w;
  H.live.push((run, t) => {
    if (run.p.x > end + 6) return; const D = H.view.draw;
    boards.forEach(([x, y, up], n) => { if (Math.abs(run.p.y - y) > 22) return; for (let j = 0; j < 2; j++) { const a = .4 + .9 * Math.max(0, Math.sin(t * 4.4 - (n + j * .5) * .8)) ** 3; for (const g of [-1, 1]) { const at = (a, b) => (up ? [b, a] : [a, b]), c = (j - .5) * .62, u = at(c - .22, g * .55), v = at(c + .3, 0); D.beam(x + u[0], y + u[1], x + v[0], y + v[1], .13, WAYLIGHT, a, -1.6); } } });
  });
}
// After the duel the way on is up, out of the picture, and it's the only one. So the picture goes up there for a moment,
// and boards and lamps light from below to above, as after each eye of the Face. The boards hang there all along, dark.
const WAYLIGHT = [3, 1.75, .6];
function upward(H, put) {
  const L = H.level, mid = L.arena.mid, m = H.batch(), boards = [[mid - 7, 5.7, 0], [mid + 14.5, 10, 1], [mid + 18.9, 14.9, 1], [mid + 19.3, 20.2, 1], [mid + 25.6, 24.4, 0]].map(([x, y, up]) => [x, FLOOR + y, up]);   // [x, y, up or right]
  const chevron = (up, c, g) => { const at = (a, b) => (up ? [b, a] : [a, b]); return [at(c - .22, g * .55), at(c + .3, 0)]; };
  for (const [x, y, up] of boards) {
    m.at(x, y, -1.7); m.plate('plate_dark', [[-1.15, -.85], [1.15, -.85], [1.3, -.7], [1.3, .7], [1.15, .85], [-1.15, .85], [-1.3, .7], [-1.3, -.7]], -.22, 0, .08, { tint: 1.5 });
    for (const [a, b] of [[-1.1, -.65], [1.1, -.65], [1.1, .65], [-1.1, .65]]) m.bolt(a, b, .02, .08);
    for (const s of [-.8, .8]) m.tube('bronze', [[s, .8, -.1], [s * 1.05, 1.9, -.5], [s * 1.1, 3, -1.4]], .05, 5, { tint: 1.3 });
  }
  m.at(); put('throat', m);
  const lamps = L.floors.filter(f => f.gate === 'duel').sort((a, b) => a.y0 - b.y0).map(f => [[f.x0 + .45, f.y0 - .3], [f.x1 - .45, f.y1 - .3]]); let k = 0, glance = 0, shown = 0, due = false, held = null;
  H.live.push((run, t, dt, cam) => {
    const p = run.p, on = !!run.flags.quiet && !run.duel && !run.boss && p.y < FLOOR + 21.4 && Math.abs(p.x - mid) < 34;
    if (run.duel) due = true; if (due && on && p.x > mid + 1.5 && !cam.turn) { due = false; glance = 3.8; } if (!on) glance = 0;   // from the near half the picture can't look round the corner: there the first board sends him on
    glance = Math.max(0, glance - dt); shown = clamp(shown + (glance > 0 ? dt / .9 : -dt / 1.2), 0, 1);
    if (shown > 0) { const u = smooth(0, 1, shown); cam.hold = held = { x: mid + 19, y: FLOOR + 15, k: .8 * u, view: lerp(17.5, 31, u) }; } else if (held) { if (cam.hold === held) cam.hold = null; held = null; }
    k = damp(k, on ? 1 : 0, on ? 5 : 2, dt); if (k < .02) return;
    const D = H.view.draw, run3 = n => Math.max(0, Math.sin(t * 4.4 - n * .8)) ** 3;   // the light runs upward
    lamps.forEach((q, n) => { const a = k * (.5 + .9 * run3(n + 2)); for (const [x, y] of q) { D.sprite(GLOW, x, y, 1.9, WAYLIGHT, a * .55, 1.2); D.beam(x - .2, y, x + .2, y, .14, WAYLIGHT, a, 1.1); } });
    boards.forEach(([x, y, up], n) => { for (let j = 0; j < 2; j++) { const a = k * (.45 + .9 * run3(n + j * .5)); for (const g of [-1, 1]) { const [u, v] = chevron(up, (j - .5) * .62, g); D.beam(x + u[0], y + u[1], x + v[0], y + v[1], .13, WAYLIGHT, a, -1.6); } } D.glow(x, y, 2.6, WAYLIGHT, k * .18, -1.4); });
  });
}

// ---------------------------------------------------------------- the throat
const W = { gulp: { value: -99 }, k: { value: 0 } };
// Wet muscle: breathes all the time, and bulges where the swallow is passing.
function muscle(H) {
  const src = H.mats.get('membrane');
  const mat = new THREE.MeshStandardMaterial({ map: src.map, normalMap: src.normalMap, roughnessMap: src.roughnessMap, vertexColors: true, roughness: 1, metalness: 1, normalScale: new THREE.Vector2(1.3, 1.3), side: THREE.DoubleSide });
  surface(mat);
  const base = mat.onBeforeCompile;
  mat.onBeforeCompile = s => {
    base(s); s.uniforms.uGulp = W.gulp; s.uniforms.uGulpK = W.k;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uGulp, uGulpK, uTime; varying float vB;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { float g = (transformed.y - uGulp) / 2.6, b = exp(-g * g) * uGulpK; vB = b; transformed += normal * (b * 2.6 + .16 * sin(uTime * 1.5 + transformed.y * .7 + transformed.x * .25 + transformed.z * .25)); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vB;')
      .replace('#include <roughnessmap_fragment>', 'diffuseColor.rgb *= 1. + vB * .9;\n#include <roughnessmap_fragment>');
    s.uniforms.uTime = U.time;
  };
  mat.customProgramCacheKey = () => 'muscle';
  return mat;
}
function furnace(src) {
  const mat = src.clone(); surface(mat); mat.side = THREE.DoubleSide; const base = mat.onBeforeCompile;
  mat.onBeforeCompile = s => { base(s); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
    { float k = smoothstep(13., -25., vWorld.y - uCamY); totalEmissiveRadiance += mix(vec3(.16, .035, .03), diffuseColor.rgb, .35 + .65 * k) * mix(vec3(.34, .05, .035), vec3(4., 1.25, .26), k * k); diffuseColor.rgb *= .3 + .6 * k; }`); };
  mat.customProgramCacheKey = () => 'furnace'; return mat;
}
const wet = (g, mat) => { g.traverse(o => { if (o.isMesh && o.material.map === mat.map) o.material = mat; }); return g; };

function gullet(H, put) {
  H.mats.m.gristle ||= surface(new THREE.MeshStandardMaterial({ color: '#3b2b30', roughness: .62, metalness: 0, vertexColors: true }), false);
  const { path, rng: r } = H, L = H.level, mat = H.muscle = muscle(H), F = path.faces.slice(0, AT.mouth);
  for (const f of F) {
    const wall = [], cords = [];   // where the lining is, row by row: only that can carry a cord, a vein or a rolled edge
    const mine = L.floors.filter(q => q.x1 > f.x0 && q.x0 < f.x1 && q.y0 < FLOOR + 23), yl = Math.min(...mine.map(q => q.y0)) - 16, yh = Math.max(...mine.map(q => q.y1)) + 20;
    const bays = Math.round(f.w / 7.6), bw = f.w / bays;
    for (let y0 = yl - (yl % 3.9), row = 0; y0 < yh; y0 += 7.8, row++) {
      const m = H.batch(), y1 = y0 + 7.8;
      for (let b = 0; b < bays; b++) {
        const a = f.x0 + b * bw, c = a + bw, room = f.i >= AT.room;
        // Some of the lining is gone. That's how you see how deep it goes.
        const open = room ? b > 0 && b < bays - 1 && row > 1 && row < 6 : r.chance(.42);
        (wall[row] ||= [])[b] = open ? null : { a, y0, y1 };
        if (!open) {
          const N = 14, C = 10, bulge = r.range(1.2, 2.3), ph = r.next() * 6;
          const rows = Array.from({ length: N + 1 }, (_, i) => Array.from({ length: C + 1 }, (_, j) => {
            const y = y0 + (y1 - y0) * i / N, u = j / C, fold = Math.sin(y * 1.61 + ph * .1), deep = -5.4 - bulge * Math.sin(u * Math.PI);
            return [a + bw * u, y, deep + .42 * Math.abs(fold) + .22 * Math.sin(u * 9 + y * .5 + ph)];
          }));
          Object.assign(wall[row][b], { foot: rows[0], head: rows[N] });
          m.grid('membrane', rows, { du: r.next(), dv: r.next(), shade: (i, j) => (.62 + .62 * Math.abs(Math.sin((y0 + 7.8 * i / N) * 1.61 + ph * .1))) * (.75 + .5 * Math.sin(j / C * Math.PI)) * (room ? 1.5 : 1.02), hue: room ? [1.02, .98, 1.12] : [.74, .7, .8], uv: (i, j, q) => [q[0] / 13 + ph, q[1] / 13 + ph * .3] });
        } else { // ragged edge, hanging cords, and light from behind
          for (let i = 0; i < 3; i++) { const x = a + r.range(.8, bw - .8), l = r.range(3, 7.8); cords.push({ row, b, p: [[x, y1 + .5, -5.6], [x + r.range(-.7, .7), y1 - l * .5, -5.8], [x + r.range(-.9, .9), y1 - l, -5.4]] }); }
        }
        if (r.chance(.4)) { // an artery, lit by what's in it
          const x = a + r.range(1.4, bw - 1.4), p = Array.from({ length: 25 }, (_, i) => { const k = i / 4, end = 1 - smooth(0, 1, Math.min(k, 6 - k)); return [x + Math.sin(k * 1.1 + b) * .7, y0 + 7.8 * k / 6, -4.7 + .3 * Math.cos(k) - 1.9 * end]; });
          if (!open) m.tube('membrane', p, .3, 8, { tint: 1.5 }); const hue = HOT.map(q => q * r.range(.9, 2)); if (!open) m.tube('glow', p.map(q => [q[0] + .02, q[1], q[2] + .28]), .045, 5, { hue });
        }
      }
      // Cartilage hoops, one on every other fold, with bronze stays.
      for (const y of [y0 + 1.95, y0 + 5.85]) {
        if (f.i >= AT.room || L.rings.some(q => q.x0 === f.x0 && Math.abs(q.y - y) < 1.8)) continue;
        const xs = H.cuts(f.x0, f.x1, 2.2), k = r.range(.9, 1.1);
        m.tube('gristle', xs.map(x => [x, y + .16 * Math.sin(x * .9), -4.55]), .5 * k, 10, { tint: k * .8 });
        for (const x of xs) if (r.chance(.24) && !H.nearBend(x, .6)) { m.at(x, y, -4.5); m.lathe('bronze', [[.52, -.28], [.52, .28]], 10, { axis: 'x' }); m.at(); }
      }
      const g = wet(put('throat', m), mat); void g;
    }
    { // Torn edges are thick and rolled, and what hangs in a gap hangs from the lining over it.
      const m = H.batch();
      for (const c of cords) { const over = wall[c.row + 1]?.[c.b]; if (!over) continue; const [p, q, e] = c.p, [, fy, fd] = over.foot.reduce((a, b) => Math.abs(b[0] - p[0]) < Math.abs(a[0] - p[0]) ? b : a); p[1] = fy + .3; p[2] = fd - .1; m.tube('membrane', Array.from({ length: 9 }, (_, i) => { const u = i / 8, v = 1 - u; return [0, 1, 2].map(j => v * v * p[j] + 2 * u * v * q[j] + u * u * e[j] + (j ? 0 : .12 * Math.sin(u * 7 + p[0]))); }), k => .3 * (1 - k * .82), 8, { tint: 1.1 }); }
      wall.forEach((l, row) => l.forEach((w, b) => { if (!w) return; for (const [e, other] of [[w.foot, wall[row - 1]?.[b]], [w.head, wall[row + 1]?.[b]]]) if (!other && row && row < wall.length - 1) m.tube('membrane', e.map(([x, y, d], i) => [x, y + .14 * Math.sin(x * 2.3 + row), d - .12]), k => .34 + .1 * Math.sin(k * 11 + b), 8, { tint: .95 }); }));
      wet(put('throat', m), mat);
    }
    // Columns between the bays, dark, with a lamp now and then: someone wired this place once.
    const m = H.batch();
    for (let b = 0; b <= bays; b++) {
      const x = f.x0 + b * bw; if (b === bays && f.i < AT.mouth - 1) continue;
      const thick = b === 0 ? .95 : .5;
      m.tube('plate_dark', Array.from({ length: Math.ceil((yh - yl) / 2.6) }, (_, k) => [x + .22 * Math.sin(k * 1.7 + b), yl + k * 2.6, -5.1 + .2 * Math.cos(k + b)]), thick, 9, { tint: 1.5 });
      for (let y = yl; y < yh; y += r.range(5, 9)) if (!H.nearBend(x, .3)) { m.at(x, y, -4.5); m.box('bronze', -.62, -.3, -.6, .62, .3, .12, .06); if (r.chance(.6)) m.lamp(0, 0, .13, .3, .16, WARM, 3); m.at(); }
    }
    put('throat', m);
  }
  // Its voice: a harp of pale cords the height of the room. They shake, and light up, when it speaks.
  H.cords = [];
  for (const f of F.slice(AT.room)) {
    const m = H.batch(), c = (f.x0 + f.x1) / 2, n = 11, top = i => FLOOR + 17.5 + 5 * Math.sin((i + .5) / n * Math.PI), at = (i, k) => c + (i - (n - 1) / 2) * lerp(1.95, 1.1, k ** 1.6);
    for (const [y, k, z] of [[FLOOR + .9, 0, -4.7]]) { m.at(c, y, z); m.box('bronze', -11.4, -1.5, -1.6, 11.4, .5, .3, .2, { tint: 1.5 }); m.box('plate_dark', -10.8, .5, -1.1, 10.8, .8, .1, .1, { tint: 1.6 }); m.at(); void k; }
    m.tube('bronze', Array.from({ length: n + 2 }, (_, i) => [at(i - 1, 1) + (i - (n + 1) / 2) * .16, top(i - 1) + .5, -4.9]), .75, 12, { tint: 1.6 });
    for (const s of [-1, 1]) m.tube('membrane', Array.from({ length: 13 }, (_, k) => [c + s * (11.6 - 4.6 * (k / 12) ** 1.7), FLOOR - 4 + k * 2.4, -5.1 - .5 * Math.sin(k * .5)]), k => 1.9 - .7 * k, 14, { tint: 1.7, hue: [1.05, .9, .95] });
    put('throat', m);
    for (let i = 0; i < n; i++) {
      const g = H.batch(), w = lerp(.24, .1, i / n); g.uvk = .12; const a = [at(i, 0), FLOOR + 1.6], b = [at(i, 1), top(i)];
      g.tube('bone', Array.from({ length: 9 }, (_, k) => [lerp(a[0], b[0], k / 8), lerp(a[1], b[1], k / 8), -4.75]), w, 8, { hue: PALE, tint: 1.25 });
      for (const [x, y] of [a, b]) { g.at(x, y, -4.75); g.lathe('bronze', [[w * 1.9, -.32], [w * 2.4, -.1], [w * 2.4, .2], [w * 1.6, .42]], 10, { axis: 'y', tint: 1.7 }); g.at(); }
      H.cords.push({ g: put('throat', g), s: path.span(c), i, a: 0, l: [...a, ...b] });
    }
  }
  // The rest of the throat, seen through the gaps: a second wall as round as a silo.
  const mid = new THREE.Vector3(); let n = 0; const q = new THREE.Vector3();
  for (const f of F.slice(0, 6)) { path.at((f.x0 + f.x1) / 2, 0, 0, q); mid.add(q); n++; } mid.divideScalar(n);
  H.mid = mid; H.far = [];
  const R = 66, lo = -46, hi = FLOOR + 46, m = new Mesher(world); m.uvk = .24;
  const rows = []; for (let y = lo; y <= hi; y += 2.6) rows.push(Array.from({ length: 73 }, (_, j) => { const a = j / 72 * Math.PI * 2, k = R + 2.4 * Math.sin(y * .42) + 1.4 * Math.sin(a * 9 + y * .05); return [mid.x + Math.cos(a) * k, y, mid.z + Math.sin(a) * k]; }));
  m.grid('membrane', rows, { wrap: true, uv: (i, j) => [j / 72 * 14, i * .13], shade: (i, j) => 2.2 + 4.4 * Math.abs(Math.sin((lo + i * 2.6) * .42)) ** 1.5, hue: [1.25, .8, .72] });
  put('silo', m, { cast: false }).traverse(o => { if (o.isMesh) { o.receiveShadow = false; o.material = furnace(o.material); } });
  for (let y = -30; y < FLOOR + 42; y += 19.5) {
    // An open gantry: rails and posts, so the fire shows through. A solid hoop is a flat sheet of haze at this range.
    const g = new Mesher(world), S = 72, rail = (h, k, w) => g.tube('bronze', Array.from({ length: S + 1 }, (_, j) => { const a = j / S * Math.PI * 2; return [Math.cos(a) * k, h, Math.sin(a) * k]; }), w, 7, { tint: 1.5 });
    g.uvk = .5; rail(-1.9, 59, .4); rail(1.7, 59, .34); rail(-.2, 59.6, .16);
    for (let i = 0; i < 84; i++) { const a = i / 84 * 6.283; g.at(Math.cos(a) * 59, 0, Math.sin(a) * 59, 0, 1, -Math.PI / 2 - a); g.box('plate_dark', -.22, -1.9, -.3, .22, 1.7, .2, .05, { tint: 1.3 }); if (i % 3 === 0) g.box('plate_dark', -2, -2.5, -2.6, 2, -2, .7, .1, { tint: 1.2 }); g.at(); }
    for (let i = 0; i < 28; i++) { const a = i / 28 * 6.283; g.at(Math.cos(a) * 58.4, 0, Math.sin(a) * 58.4, 0, 1, -Math.PI / 2 - a); g.lamp(0, 0, .3, .9, .5, i % 3 ? WARM : RED, 5); g.box('plate_dark', -1.9, -2.3, -1.2, -1.3, 2.3, .5, .12, { tint: 1.4 }); g.at(); }
    const o = put('silo', g, { cast: false }); o.position.set(mid.x, y, mid.z); H.far.push({ g: o, y });
  }
  // Great cords standing in the gap.
  for (let i = 0; i < 16; i++) {
    const g = new Mesher(world), a = i / 16 * 6.283 + r.range(-.1, .1), k = r.range(46, 55), w = r.range(.7, 2.2); g.uvk = .6;
    g.tube(i % 3 ? 'membrane' : 'plate_dark', Array.from({ length: 33 }, (_, j) => [mid.x + Math.cos(a + .04 * Math.sin(j * .7 + i)) * k, lo + j * 6.6, mid.z + Math.sin(a + .04 * Math.sin(j * .7 + i)) * k]), w, 9, { tint: 1.35 });
    put('silo', g, { cast: false });
  }
  // The rings that matter.
  H.rings = L.rings.map((q, i) => {
    const g = H.batch(), x0 = q.x0 + 1.7, x1 = q.x1 - 1.7, n2 = Math.round((x1 - x0) / 3.5), w = (x1 - x0) / n2;
    for (let j = 0; j < n2; j++) {
      const c = x0 + w * (j + .5), h = w / 2 - .06;
      g.at(c, q.y, 0);
      // Open, it rests right behind the floors and level with them. So it has no top to stand on: a dark frame, and teeth.
      g.box('plate_dark', -h + .06, -.42, -7.4, h - .06, .42, -2.7, .2, { tint: 1.2 });
      g.plate('plate_dark', [[-h, -.3], [-h + .3, -.6], [h - .3, -.6], [h, -.3], [h, .2], [h - .3, .42], [h * .3, .3], [0, .42], [-h * .3, .3], [-h + .3, .42], [-h, .2]], -3.1, -2.35, .1, { tint: 1.25 });
      for (const v of [-1, 1]) for (let k = 0; k < 4; k++) { const x = (k - 1.5) * h * .48, l = k % 2 ? .62 : .5; g.at(c + x, q.y + v * .3, -2.7); g.lathe('bone', v > 0 ? [[.42, 0], [.33, l * .4], [.17, l * .78], [0, l]] : [[0, -l], [.17, -l * .78], [.3, -l * .4], [.34, 0]], 6, { axis: 'y', tint: 1.1 }); } g.at(c, q.y, 0);
      g.box('plate_dark', -h * .62, -.4, -2.6, h * .62, .4, -2.18, .1, { tint: 1.3 });
      for (const s of [-1, 1]) { g.bolt(s * h * .82, .3, -2.36, .1); g.bolt(s * h * .82, -.3, -2.36, .1); }
      if (j % 2) g.lamp(0, 0, -2.17, .9, .2, WARM, 4);
    }
    g.at(); const o = put('throat', g); return { g: o, i, s: path.span((q.x0 + q.x1) / 2), n: n2, w, x0 };
  });
  // Grilles and jets.
  for (const v of L.vents) {
    const g = H.batch(), c = (v.x0 + v.x1) / 2, w = (v.x1 - v.x0) / 2;
    if (v.k === 'lift') {
      g.at(c, v.y0, 0); g.box('bronze', -w, -.5, -2.6, w, .07, .82, .06, { tint: 1.4 });
      for (let x = -w + .3; x < w - .1; x += .42) g.box('dark', x, .02, -2.3, x + .22, .1, .6, .02);
      for (const s of [-1, 1]) g.lamp(s * (w - .2), -.2, .84, .22, .22, EMBER, 1.6);
    } else {
      const x = v.dir > 0 ? v.x0 : v.x1; g.at(x, v.y0 + .55, -.2);
      g.lathe('bronze', [[.9, -1.1 * v.dir], [.9, -.3 * v.dir], [.62, 0], [.5, 0], [.44, -.5 * v.dir], [0, -.5 * v.dir]], 14, { axis: 'x', tint: 1.4, flip: v.dir > 0 }); g.tube('plate_dark', [[-.6 * v.dir, 0, 0], [-1.1 * v.dir, .1, -1.6], [-1.2 * v.dir, .3, -4.6]], .5, 9, { tint: 1.6 });
    }
    g.at(); put('throat', g);
  }
}

// What comes up when it gags. A skin of crust over something very hot.
function bile(H, set) {
  const f = H.path.faces[AT.chase], m = H.batch(), xs = H.cuts(f.x0 - 6, f.x1 + 6, .8), g = new THREE.Group(), u = { k: { value: 0 } }; let y = 0, on = 0;
  m.grid('glow', [[-22, 1.7], [-9, 1.7], [-3, 1.75], [-.9, 1.75], [-.2, 1.6], [0, 1.2], [0, -1.6], [0, -4.4], [0, -8]].map(([h, d]) => xs.map(x => [x, h, d])));
  const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { time: U.time, ...u },
    vertexShader: `uniform float time; varying vec3 w; varying float h; void main(){ vec3 p = position; h = p.y; float a = p.x * .9 + p.z * .9;
      p.y += (.32 * sin(a + time * 3.1) + .2 * sin(a * 2.3 - time * 4.3)) * smoothstep(-3., 0., position.y); vec4 q = modelMatrix * vec4(p, 1.); w = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }`,
    fragmentShader: `uniform float time; varying vec3 w; varying float h;
      float r(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 4375.85); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(r(i), r(i + vec2(1., 0.)), f.x), mix(r(i + vec2(0., 1.)), r(i + vec2(1., 1.)), f.x), f.y); }
      void main(){ vec2 p = vec2(w.x + w.z, w.y * 1.2 - time * 1.1) * .55; float a = n(p + n(p * .7 + time * .2) * 1.6) * .62 + n(p * 2.6 - time * .3) * .38, c = smoothstep(.36, .62, a), top = smoothstep(-1.1, -.1, h);
        vec3 q = mix(vec3(.05, .008, .006), vec3(.72, .11, .012), c); q = mix(q, vec3(1.15, .3, .035), smoothstep(.62, .84, a)); q += top * vec3(.85, .26, .04); q *= mix(.35, 1., smoothstep(-20., -1., h)); gl_FragColor = vec4(q, 1.); }` });
  const o = m.build(H.mats, { cast: false }); o.traverse(q => { if (q.isMesh) { q.material = mat; q.castShadow = q.receiveShadow = false; } }); g.add(o); g.position.y = -300; set.throat.add(g);
  H.live.push((run, t, dt, cam) => {
    const q = run.tide; on = damp(on, q ? 1 : 0, q ? 3 : 1.2, dt); if (q) y = q.y; else y -= 7 * dt * (on > .02 ? 1 : 0);
    // Parked, never hidden, and no light of its own: a light switched on mid-game
    // makes every material rebuild, and the game stops dead while it does.
    H.gag = on * (.85 + .15 * Math.sin(t * 9)); if (on <= .02 || !set.throat.visible) { g.position.y = -300; return; }
    g.position.y = y; const p = run.p, x = clamp(p.x, f.x0, f.x1), fx = H.view.fx, D = H.view.draw;
    if (p.y - y > 24) return;
    for (let i = 0; i < 3; i++) { const a = clamp(x + rnd(-17, 17), f.x0, f.x1); fx.ember(fx.at(a, y + .2, rnd(-3, 1.5)), fx.dir(a, rnd(-2, 2), rnd(5, 15), 0), EMBER, 1.1, rnd(.05, .13)); }
    if (Math.random() < .5) { const a = clamp(x + rnd(-16, 16), f.x0, f.x1); fx.puff(fx.at(a, y + .4, rnd(-2, 1)), fx.dir(a, rnd(-1, 1), rnd(3, 6), 0), [.24, .1, .08], 1.3, 1.4, 2, .3); }
    if (Math.random() < .07) { const a = clamp(x + rnd(-14, 14), f.x0, f.x1); fx.burst(a, y + .2, 16, EMBER, 11, { a: Math.PI / 2, arc: .7, life: .9, w: .09, g: 22, d: .8 }); }
    for (let i = 0; i < 5; i++) D.sprite(GLOW, x - 16 + i * 8, y + .4, 6, [.5, .11, .015], .4 * on, -1);
  });
}

// ---------------------------------------------------------------- the mouth
// The low end of the skull, and you're in it (view/mouth.js is the same thing from outside): a cage of tusks. RIG walks on
// the stumps along the near side of the ring they close on. Behind him the throat, across from him the bars, with the morning
// between them. X runs toward the way out, d across; the three stumps are blocks in the level.
const CAGE = { A: 12.5, B: 37, X: 41, d: -17.5, root: 41, ring: 14 };
function mouth(H, put) {
  for (let i = 0; i < 66; i++) H.rng.next();   // the plates of the head are laid with what comes after: they stay where they were
  const f = H.path.faces[AT.mouth], fr = flat(H.path, AT.mouth), r = new Rng(808), O = CAGE, z = FLOOR, make = () => new Mesher(fr), group = H.sets.mouth, th = fr.span().th;
  H.oral = { value: 1 }; const wetness = H.maw = flesh(H.mats.get('gullet'), H.oral, [-1e6, -2e6], .75), lay = m => wet(put('mouth', m, { cast: false }), wetness);
  // Where the oval is, k outside it, and which way is out. 0 is the front, positive the far side; past the back it runs straight on.
  const at = (a, k = 0) => { const nx = Math.sin(a) / O.A, nz = Math.cos(a) / O.B, l = Math.hypot(nx, nz); return [f.x0 + O.X - O.B * (1 - Math.cos(a)) + nz / l * k, O.d - O.A * Math.sin(a) - nx / l * k, Math.atan2(nz, -nx)]; };
  const along = (a0, a1, n, k, y) => Array.from({ length: n + 1 }, (_, i) => { const [x, d] = at(lerp(a0, a1, i / n), k); return [x, typeof y === 'function' ? y(i / n) : y, d]; });
  // The tusks. Each on its own, so the cage can breathe, and part when it speaks.
  const bars = [[-.78, 21, 3], [-.52, 25, 3.2], [-.3, 26.6, 3.4], [-.08, 24, 3.3, { snap: .5 }], [.13, 27, 3.5], [.33, 26, 3.4], [.51, 27.4, 3.5], [.67, 25, 3.2, { sleeve: 1 }], [.815, 26.6, 3.3], [.95, 24.6, 3.1, { snap: .66 }], [1.075, 26, 3.2]].map(([a, L, w, o], n) => {
    const [x, d, ry] = at(a, .4), g = new THREE.Group(), q = new THREE.Group(), m = mesher(1); fr.mitre(x, z + O.root + r.range(-.3, .6), d, g.position); g.rotation.y = th + ry; g.add(q); group.add(g); tusk(m, L, w, { bow: 1.7 + r.range(-.4, .5), lean: -.7, side: r.range(-.4, .4), n: n + 3, tint: .96, ...o }); q.add(m.build(H.mats, { cast: false })); return { q, ph: r.next() * 6 };
  });
  const m = make(); m.hue = [1.14, 1.04, .92]; m.uvk = .6; m.at();
  // What they're rooted in, and the ring they come down to: a street of bronze with a rail, stumps of teeth on it.
  for (const [y, k, w, mat] of [[O.root + .4, .4, 1.1, 'bronze'], [O.root + 2.4, 1, 1.5, 'plate_dark'], [O.ring - .6, .6, 1.15, 'bronze'], [O.ring - 2.5, -.2, 1.4, 'plate_dark']]) m.tube(mat, along(-.95, 1.6, 48, k, z + y), w, 10, { hue: mat === 'bronze' ? [1.1, .95, .7] : [1.3, 1.25, 1.25] });
  for (const h of [.7, 1.35]) m.tube('bronze', along(-.9, 1.5, 48, 1.8, z + O.ring + .2 + h), .06, 5); for (let i = 0; i < 25; i++) { const [x, d] = at(lerp(-.9, 1.5, i / 24), 1.8); m.tube('bronze', [[x, z + O.ring, d], [x, z + O.ring + 1.6, d]], .06, 5); }
  // The near side of the ring carries the three he walks on; and all of it narrows downward to a point, dark.
  m.at(f.x0 + 17.6, z + O.ring, -1.1); m.box('plate_dark', -9.4, -1.7, -3.4, 9.4, .1, 3, .3, { tint: 1.5 }); for (const y of [-.25, -1.35]) m.box('bronze', -9.5, y - .16, -3, 9.5, y + .16, 3.16, .08, { tint: 1.3 }); for (let i = 0; i < 6; i++) m.lamp((i - 2.5) * 3.2, -.8, 3.02, .8, .3, WARM, 3); m.at();
  m.grid('plate_dark', [[1, -1.6], [.86, -5], [.8, -5.4], [.5, -14], [.42, -14.6], [.12, -26]].reverse().map(([k, h]) => Array.from({ length: 41 }, (_, i) => { const a = i / 40 * Math.PI * 2; return [f.x0 + 19 + Math.cos(a) * 17 * k, z + O.ring + h, O.d + 1.5 + Math.sin(-a) * 15 * k]; })), { wrap: true, flip: true, tint: 1.1 });
  put('mouth', m, { cast: false });
  { const t = make(); let n = 0; for (let a = -.62; a < 1.32; a += .13 + .03 * (n++ % 4)) { const [x, d] = at(a, -1.3), w = r.range(1.5, 3); if (n % 5 !== 3) stub(t, x, z + O.ring - .3, d, w, w, r.range(1.6, 8.4), { rz: r.range(-.13, .13), n, tint: .95 }); } put('mouth', t, { cast: false }); }
  // Its palate: ridge after ridge, low at the back where the throat begins. And the cheek at that end: there it's a wall, not bars.
  const P = make(), NX = 96, ND = 20; P.at();
  P.grid('gullet', Array.from({ length: NX + 1 }, (_, i) => { const x = lerp(1, O.X + 1.5, i / NX), a = Math.acos(clamp((x - O.X + O.B) / O.B, 0, 1)), w = (O.A + 1.6) * Math.sin(a) + 1.5, rib = Math.abs(Math.sin(x * .62)) ** .6; return Array.from({ length: ND + 1 }, (_, j) => { const v = j / ND * 2 - 1; return [f.x0 + x, z + O.root - .5 + 6 * (1 - Math.abs(v) ** 2.2) * smooth(-9, 9, x) - 1.5 * rib * (1 - v ** 6), O.d + v * w]; }); }), { hue: [.56, .33, .36], shade: i => .25 + 1 * Math.abs(Math.sin(lerp(1, O.X + 1.5, i / NX) * .62)) ** .7, uv: (i, j) => [j / ND * 2.2, i / NX * 5] });
  P.grid('gullet', Array.from({ length: 25 }, (_, i) => Array.from({ length: 33 }, (_, j) => { const v = i / 24, a = lerp(1.66, 1.0 + .07 * Math.sin(v * 9) + .04 * Math.sin(v * 23), j / 32), [x, d] = at(a, .8 + 3 * Math.sin(v * Math.PI) - .5 * Math.abs(Math.sin(v * 13))); return [x, z + lerp(O.ring - 2, O.root + 2, v), d]; })), { hue: [.47, .27, .3], shade: (i, j) => (.35 + .9 * Math.abs(Math.sin(i / 24 * 13)) ** .7) * (.6 + .4 * j / 32) * smooth(-1, 4, j), uv: (i, j) => [j / 32 * 1.4, i / 24 * 1.2] });
  for (let i = 0; i < 15; i++) { const [x, d] = at(r.range(-.6, 1.3), r.range(-2.4, -.8)), l = r.range(2, 8); P.tube('gullet', [[x, z + O.root, d], [x + .2, z + O.root - l * .6, d + .1], [x, z + O.root - l, d]], k => .2 * (1 - k * .75) + (k > .9 ? .08 : 0), 6, { hue: [.9, .5, .52] }); }
  lay(P);
  // Behind you, when you've turned into the mouth: rings of the throat, cut open toward us, closing on an ember.
  const B = make(); B.grid('gullet', Array.from({ length: 41 }, (_, i) => Array.from({ length: 25 }, (_, j) => { const u = i / 40, a = lerp(-.12, 1.12, j / 24) * Math.PI, k = (1 - u) ** 1.3, rib = 1.1 * Math.abs(Math.sin(u * 15)) ** .6; return [f.x0 + 5 - 27 * u, z + 27 + Math.cos(a) * (3.4 + 15 * k - rib), O.d - 1 - Math.sin(a) * (3 + 13 * k - rib)]; })), { hue: [.54, .31, .34], shade: i => (.3 + .9 * Math.abs(Math.sin(i / 40 * 15)) ** .7) * (1 + 1.3 * (i / 40) ** 3), uv: (i, j) => [j / 24 * 2.4, i / 40 * 2] });
  const back = lay(B); back.visible = false;
  // The rest of the skull behind that: dark, and no sky in it.
  const N = make(); N.grid('guts', Array.from({ length: 5 }, (_, i) => Array.from({ length: 13 }, (_, j) => { const u = j / 12; return [f.x0 + lerp(-95, 9, u), z + lerp(-50, 90, i / 4), -47 - 30 * (1 - u)]; }))); const dark = put('mouth', N, { cast: false }); dark.traverse(o => { if (o.isMesh) o.material = new THREE.MeshBasicMaterial({ color: '#170a0e', side: THREE.DoubleSide }); });
  // The tongue: long and narrow, nearly black, with a spine of plates. It lies there, and lifts when it speaks.
  const T = make(), LN = 46, CN = 18, spine = l => [lerp(33, 1, l), z + 16.6 + 3.4 * smooth(0, .25, l) + 1.1 * Math.sin(l * 7) - 3 * smooth(.85, 1, l) + 1.6 * smooth(.16, 0, l), O.d + 1.5 + 1.6 * Math.sin(l * 5), 4.6 * Math.min(1, .12 + 2.6 * l) * lerp(1, 1.25, l)]; T.at();
  T.grid('gullet', Array.from({ length: LN + 1 }, (_, i) => { const [x, y, d, w] = spine(i / LN); return Array.from({ length: CN + 1 }, (_, j) => { const u = j / CN * 2 - 1; return [f.x0 + x, y - w * .62 * Math.abs(u) ** 2.4 - .5 * Math.exp(-((u / .16) ** 2)), d + u * w]; }); }), { hue: [.72, .36, .4], shade: (i, j) => 1.2 - .5 * Math.abs(j / CN * 2 - 1), uv: (i, j) => { const u = Math.abs(j / CN * 2 - 1); return [.3 + .67 * i / LN, .335 + .15 * (.16 + .7 * (j * 2 < CN ? u : 1 - u))]; } });
  for (let i = 1; i < 15; i++) { const [x, y, d, w] = spine(i / 15), k = Math.min(1, w / 4); T.at(f.x0 + x, y - .35, d, .12, k); T.box('plate_dark', -.75, -.2, -1.5, .75, .34, 1.5, .14, { tint: 1.7 }); T.box('bronze', -.12, .2, -.5, .12, .95 + .3 * (i % 3), .1, .05, { tint: 1.1 }); }
  const tongue = lay(T);
  // Morning between the bars.
  const L = make(); [[-.19, 9, 7], [.03, 11, 8], [.235, 12, 9], [.42, 13, 9.5], [.59, 13, 10], [.745, 12, 9.5], [.885, 11, 9]].forEach(([a, dx, dy], i) => { const [x, d] = at(a, .4), y = z + 34 - (i % 3) * 2.4; L.poly('glow', [[x - .9, y - 6, d], [x + .9, y - 5, d], [x + 1.6 - dx, y - 5.6 - dy, d + 15], [x - 1.8 - dx, y - 7 - dy, d + 15]], { uv: [[0, 0], [1, 0], [1, 1], [0, 1]] }); });
  const rays = put('mouth', L, { cast: false }); rays.traverse(o => { if (o.isMesh) { o.renderOrder = 3; o.receiveShadow = false; o.material = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: U.time }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 v; uniform float t; void main(){ float a = max(0., sin(v.x * 3.1416)), k = smoothstep(0., .08, v.y) * pow(max(0., 1. - v.y), 1.6); gl_FragColor = vec4(vec3(1., .74, .42) * a * a * k * (.3 + .04 * sin(t * .8 + v.x * 4.)), 1.); }' }); } });
  { const k = H.batch(); for (const b of H.level.blocks) if (b.x0 < f.x1 && (b.look === 'tooth' || b.look === 'jam')) BLOCKS[b.look](H, k, b, true); put('mouth', k); }
  let part = 0;
  H.live.push((run, t, dt, cam) => {
    if (!H.sets.mouth.visible) return; const off = Math.abs(angDiff(cam.head, H.path.faceHeading(AT.mouth))); back.visible = run.p.x > f.x0 - 1 && off < .6; dark.visible = !H.sets.silo.visible && off < .42;
    const k = saying(H.view.t); part = damp(part, k || 0, 9, dt); H.oral.value = .8 + .12 * Math.sin(t * 1.5) + .5 * part;
    tongue.position.y = .14 * Math.sin(t * 1.1) + 1.5 * part;
    for (const b of bars) b.q.rotation.x = -.016 * (1 + Math.sin(t * 1.1 + b.ph * .3)) - .085 * part;
    if (back.visible) H.view.draw.sprite(GLOW, f.x0 - 17, z + 28, 11, [1.4, .36, .08], .24 * H.oral.value, O.d);
    if (Math.random() < dt * 5) { const x = f.x0 + rnd(4, 30), d = rnd(-22, -8); H.view.fx.puff(H.view.fx.at(x, z + rnd(22, 30), d), H.view.fx.dir(x, rnd(3, 6), rnd(.2, 1), 0), [.5, .36, .32], rnd(1.6, 3), rnd(2, 3.4), 1.5, .1); }
  });
}

// ---------------------------------------------------------------- the head
const skin = r => { const k = r.next(); return k < .5 ? 'plate' : k < .64 ? 'painted' : k < .87 ? 'bone_plain' : 'plate_dark'; };
function skull(H, put) {
  const { path, rng: r } = H, L = H.level;
  const h = AT.head, zones = [[h, HEAD.lip, HEAD.eye1], [h + 1, HEAD.brow1, HEAD.eye2], [h + 2, HEAD.brow2, HEAD.eye3]];
  for (const [i, y0, e] of zones) {
    const f = path.faces[i], yl = i === h ? y0 - 22 : y0 - 12, yh = i === h + 2 ? HEAD.crown + 1 : y0 + 48, eye = e && [f.x0 + e[0], e[1]], fr = flat(path, i);
    const clear = (x, y, k) => eye && Math.hypot(x - eye[0], y - eye[1]) < HEAD.R + k;
    const lips = (x, y) => i === h && x > f.x0 + 13 && x < f.x0 + 31 && y > y0 - 4 && y < y0 + 11;
    // The skull itself, dark, with its machinery showing at the seams.
    let m = H.batch();
    for (let y = yl; y < yh - (i === h + 2 ? 0 : 6); y += 4) { const xs = H.cuts(f.x0, f.x1, 4); for (let j = 0; j < xs.length - 1; j++) { const x = (xs[j] + xs[j + 1]) / 2; if (clear(x, y + 2, -2.4) || lips(x, y + 2)) continue; for (const z of i < h + 2 ? [-6.2] : clear(x, y + 2, 4.2) ? [-10.4] : [-6.2, -10.4]) m.poly('guts', [[xs[j], y, z], [xs[j + 1], y, z], [xs[j + 1], y + 4, z], [xs[j], y + 4, z]], { tint: z < -7 ? .7 : 1.1 }); } }
    put('head', m); hide(H, put, f, yl, yh, eye, lips, i === h + 2);
    m = H.batch();
    for (let k = 0; k < 16; k++) { // cables in the seams, like tendons
      const x = r.range(f.x0 + 1, f.x1 - 1), y = r.range(yl, yh - 12), l = r.range(7, 15), s = r.range(-2.4, 2.4);
      if (clear(x, y + l / 2, 4) || clear(x, y, 3) || clear(x, y + l, 3) || lips(x, y + l / 2)) continue;
      m.tube(r.chance(.35) ? 'bronze' : 'plate_dark', Array.from({ length: 9 }, (_, j) => [clamp(x + s * Math.sin(j / 8 * 3.1), f.x0 + .3, f.x1 - .3), y + l * j / 8, -3.1 - Math.sin(j / 8 * 3.1) * .5 - (j % 8 ? 0 : 3.3)]), r.range(.12, .3), 7);
    }
    put('head', m);
    if (eye) socket(H, put, fr, eye, i === h + 2);
    if (i === h) jawline(H, (k, q) => put('front', q), fr, f, y0);
  }
  { // The cheek over the mouth. From the face you look down on the roof of the mouth, and it needs a head round it.
    const keep = H.rng, f = path.faces[AT.mouth], lo = FLOOR + 38; H.rng = new Rng(404); const m = H.batch();
    for (const [z, a, b] of [[-6.2, lo, lo + 17], [-10.6, lo - 1, lo + 17]]) { const xs = H.cuts(f.x0, f.x1, 4); for (let j = 0; j < xs.length - 1; j++) m.poly('guts', [[xs[j], a, z], [xs[j + 1], a, z], [xs[j + 1], b, z], [xs[j], b, z]], { tint: .9 }); }
    put('head', m); hide(H, put, f, lo, lo + 17, null, () => false, false);
    // And the cheek below it, down to the jaw. While you're inside the mouth it's cut away.
    { const w = H.batch(), xs = H.cuts(f.x0, f.x1, 4), a = FLOOR + 4; for (let j = 0; j < xs.length - 1; j++) w.poly('guts', [[xs[j], a, -6.2], [xs[j + 1], a, -6.2], [xs[j + 1], lo + 1, -6.2], [xs[j], lo + 1, -6.2]], { tint: .9 }); const on = (k, q, o) => put('front', q, o); on('', w); hide(H, on, f, a + 2, lo, null, () => false, false); }
    H.rng = keep;
  }
  // The bridge of the nose and the ridge of the temple, where the head turns.
  for (const [c, y0, y1, s] of [[h + 1, HEAD.lip - 20, HEAD.brow1 + 36, 2.1], [h + 2, HEAD.brow1 + 4, HEAD.crown, 1.7], [h + 3, HEAD.brow2 - 6, HEAD.crown + 18, 1.5], [h, HEAD.lip - 24, HEAD.lip - 1.4, 1.5], [h, HEAD.lip + 12, HEAD.brow1 + 6, 1.6]]) {
    const x = path.faces[c].x0, to = c > h ? 'front' : 'head'; let m = H.batch(), n = 0; m.uvk = .5; m.hue = [1.14, 1.04, .92];
    for (let y = y1; y > y0;) { // lames: each one tucked under the next, long and short, wide at the brow and the base
      const h = s * r.range(1.9, 4.6), u = (y - y0) / (y1 - y0), w = s * (1.25 + .55 * Math.abs(2 * u - 1) ** 1.6) * r.range(.92, 1.08), k = n % 4 === 1 ? 'bone_plain' : 'plate', dd = -2.9 * s + 1.1 * s;
      m.at(x, y - h / 2, dd, r.range(-.05, .05));
      m.plate(k, [[-w * .8, -h * .56], [w * .8, -h * .56], [w, -h * .3], [w * 1.04, h * .3], [w * .82, h * .56], [-w * .82, h * .56], [-w * 1.04, h * .3], [-w, -h * .3]], -1.6 * s, 0, .3 * s, { lift: (X, Y) => -((X / w) ** 2) * .75 * s - Y / h * .8 * s, strips: 7, tint: r.range(.85, 1.02), du: r.next(), dv: r.next(), side: 'plate_dark' });
      for (const q of [-1, 1]) m.bolt(q * w * .62, -h * .3, .24 * s - .28 * s, .15 * s);
      m.at(); y -= h * .92; if (++n % 5 === 0) { put(to, m); m = H.batch(); m.uvk = .5; m.hue = [1.14, 1.04, .92]; }
    }
    put(to, m);
  }
}
// One slab of it: worn round, bent both ways, no two alike.
function slab(m, r, x, y, d, w, h, rot, k, tint) {
  const hw = w / 2, hh = h / 2, N = 14, e = r.range(.5, .68), pts = Array.from({ length: N }, (_, i) => { const a = (i + .5) / N * 6.2832, c = Math.cos(a), q = Math.sin(a), u = 1 + r.range(-.07, .05); return [Math.sign(c) * Math.abs(c) ** e * hw * u, Math.sign(q) * Math.abs(q) ** e * hh * u]; });
  const lift = (X, Y) => -((X / hw) ** 2) * w * .1 - ((Y / hh) ** 2) * h * .08 - Y / h * .7;
  m.at(x, y, d, rot);
  m.plate(k, pts, -1.6, 0, .3, { lift, strips: 8, side: 'plate_dark', tint, du: r.next(), dv: r.next() });
  if (w > 5) for (const c of [-1, 1]) if (r.chance(.7)) { const X = c * hw * .7, Y = r.range(-.35, .35) * h; m.bolt(X, Y, lift(X, Y), .17); }
  if (w > 8 && r.chance(.3)) { const X = r.range(-.3, .3) * w, Y = r.range(-.2, .2) * h; for (let q = 0; q < 4; q++) m.lamp(X + q * .5, Y, lift(X, Y) + .02, .3, .26, WARM, 3); }
  m.at();
}
// The skin of a face: big slabs first, swept round the eye, then smaller and
// lower ones wherever there's a gap. Cheekbone and bridge are bone, the brow is iron.
const COLD = [.74, .84, .98];
function hide(H, put, f, yl, yh, eye, lips, last) {
  const r = H.rng, all = [];
  for (const [w0, h0, tries, d] of [[14, 7.6, 46, -3.4], [9.6, 5.8, 110, -3.7], [6.4, 4.4, 220, -4.1], [4, 3, 300, -4.6]]) for (let n = 0, most = tries * (f.x1 - f.x0) / 44; n < most; n++) {
    const w = w0 * r.range(.82, 1.18), h = h0 * r.range(.8, 1.2), x = r.range(f.x0 + 1, f.x1 - 1), y = r.range(yl, yh); let a = .32 * Math.sin(x * .11 + y * .07) + r.range(-.1, .1), q = 99, up = 0;
    if (eye) { const ex = x - eye[0], ey = y - eye[1]; q = Math.hypot(ex, ey); up = ey / q; if (q < HEAD.R + 6 + h * .42) continue; const k = 1 - smooth(18, 34, q); let t = Math.atan2(ey, ex) + Math.PI / 2; t = ((t + Math.PI / 2) % Math.PI + Math.PI) % Math.PI - Math.PI / 2; a = lerp(a, t, k); }
    const ox = (Math.abs(Math.cos(a)) * w + Math.abs(Math.sin(a)) * h) * .46; if (x - ox < f.x0 + .2 || x + ox > f.x1 - .2) continue;
    if (lips(x - ox * .7, y) || lips(x + ox * .7, y) || lips(x, y - h * .4) || lips(x, y)) continue;
    if (all.some(o => { const dx = x - o.x, dy = y - o.y, c = Math.cos(o.a), s = Math.sin(o.a), u = (dx * c + dy * s) / (o.w + w * .8), v = (dy * c - dx * s) / (o.h + h * .8); return u * u + v * v < .185; })) continue;
    const pale = last ? 0 : q < 31 && up < .35 ? .74 : .16;
    all.push({ x, y, d: d + r.range(-.2, .25), w, h, a, k: w0 < 5 ? (r.chance(.6) ? 'plate_dark' : 'plate') : r.chance(pale) ? 'bone_plain' : !last && r.chance(.16) ? 'painted' : 'plate', tint: w0 < 5 ? .95 : r.range(1.08, 1.34) });
  }
  all.sort((a, b) => a.y - b.y);
  for (let i = 0; i < all.length; i += 16) { const m = H.batch(); m.uvk = .42; m.hue = last ? COLD : [1.16, 1.04, .9]; for (const o of all.slice(i, i + 16)) slab(m, r, o.x, o.y, o.d, o.w, o.h, o.a, o.k, o.tint * (last ? .58 : 1)); put('head', m); }
}
// last: the one in the temple, deeper and darker, so the hand over it stands out.
function socket(H, put, fr, [x, y], last) {
  const R = HEAD.R, m = new Mesher(fr), r = H.rng, D = last ? -3.6 : 0, dim = last ? .62 : 1; m.uvk = .5; m.hue = last ? COLD : [1.14, 1.04, .92];
  m.at(x, y, D);
  m.lathe('plate_dark', [[R * 1.12, -6.4], [R * 1.12, -2.6], [R * 1.08, -2.1], [R * 1.01, -2.5], [R * .93, -4.4], [R * .9, -7.6]], 64, { tint: 2 });
  m.lathe('bronze', [[R * 1.09, -2.2], [R * 1.13, -1.7], [R * 1.17, -1.7], [R * 1.19, -2.4]].reverse(), 64, { tint: 1.7 });
  for (let i = 0; i < 24; i++) { // the orbit: long worn plates, fanned like petals, heavier over the top
    const a = (i + .5) / 24 * 6.283, c = Math.cos(a), q = Math.sin(a), up = Math.max(0, q), h = 4.6 + up * 1.6 + r.range(-.4, .5), w0 = R * .143, w1 = (R * 1.13 + h) * .1285;
    m.at(x + c * R * 1.13, y + q * R * 1.13, D - 1.7 - (i % 2) * .22, a - Math.PI / 2);
    m.plate(i % 6 === 1 ? 'bone' : i % 7 === 3 ? 'plate_dark' : 'plate', [[-w0, 0], [w0, 0], [w1, h - .8], [w1 * .6, h], [-w1 * .6, h], [-w1, h - .8]], -1.3, .3, .24, { lift: (X, Y) => -.32 * Y - X * X * .09, strips: 4, tint: r.range(1.15, 1.45) * dim, du: r.next(), dv: r.next(), side: 'plate_dark' });
    m.bolt(0, .75, .12, .17); if (i % 3 === 0) m.lamp(0, h * .62, -.2 - h * .18, .5, .22, WARM, 3);
  }
  m.at(); put('head', m);
}
// Chin, gums and lower teeth, running on past the corner so the mouth is a mouth.
function jawline(H, put, fr, f, y) {
  const m = new Mesher(fr), r = H.rng, x0 = f.x0; m.uvk = .5; m.hue = [1.14, 1.04, .92];
  const lip = (yy, d, w, t) => m.tube('membrane', Array.from({ length: 15 }, (_, i) => [x0 + 13 + i * 1.3, yy + .25 * Math.sin(i * 1.3), d]), w, 12, { tint: t });
  lip(y - 1.6, -1.2, 1.9, 1.3); lip(y + 9.4, -2.2, 1.7, 1.2);
  m.grid('membrane', [0, .5, 1].map(k => Array.from({ length: 33 }, (_, j) => { const a = j / 32 * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), e = 1 / Math.max(Math.abs(c), Math.abs(q)); return [x0 + 22 + lerp(c * 8.8, clamp(c * e, -1, 1) * 16, k), y + 4 + lerp(q * 6.4, clamp(q * e, -1, 1) * 14, k), -8.8 - k * 2.2]; })), { wrap: true, flip: true, tint: .55, uv: (i, j, f) => [f[0] / 5, f[1] / 5] });   // round the throat (bosses/face.js)
  for (let i = 0; i < 5; i++) { molar(m, x0 + 15.6 + i * 3.3, y - 3.5, -6.4, 3, 2.6, 6 + r.range(-.4, .5), 1, { tint: .72 }); }
  for (let i = 0; i < 8; i++) r.next();   // the chin below keeps its plates
  // The chin that never was: width, height and depth are swapped in this call, so its plates hung ten metres before the wall, inside out,
  // and one cut edge showed in the sky. The wall behind is covered without it. It's thrown away, but the dice still fall: the face above keeps its plates.
  const away = new Mesher(fr);
  for (let k = 0; k < 4; k++) for (let j = -2; j < 6; j++) { if (r.chance(.12)) continue; slab(away, r, x0 + 4 + j * 8.2 + (k % 2) * 3 + r.range(-1, 1), y - 6.5 - k * 5.4 + r.range(-.8, .8), r.range(8, 13), r.range(5.6, 7.6), -2.4 - k * 1.5 + r.range(-.3, .3), r.range(-.16, .16), skin(r), r.range(1, 1.2)); }
  put('head', m);
}

// ---------------------------------------------------------------- the ear
function ear(H, put) {
  const { path, rng: r } = H, f = path.faces[AT.head + 3], fr = flat(path, AT.head + 3), cx = H.level.earAt[0], cy = H.level.earAt[1], R = 10.4; let m = new Mesher(fr); m.uvk = .5; m.hue = [1.14, 1.04, .92];
  // One long bronze curl, from the rim in to the dark.
  const curl = (k0, w, d, tint, k) => { const P = []; for (let i = 0; i <= 96; i++) { const t = i / 96, a = 2.6 - t * 14.6, q = R * k0 * Math.exp(-t * 1.95); P.push([cx + Math.cos(a) * q, cy + Math.sin(a) * q * 1.06, d - t * 7.5]); } m.tube(k, P, t => w * Math.exp(-t * 1.55), 12, { tint }); };
  curl(1, 1.45, -2.2, 1.35, 'bronze'); curl(.86, .62, -2.7, 1.1, 'bone'); curl(1.13, .5, -2.9, 1.6, 'plate_dark');
  m.at(cx, cy, 0); m.lathe('plate_dark', [[R * 1.1, -3.6], [R * .8, -5.4], [R * .5, -8], [R * .28, -12], [R * .16, -20], [0, -22]], 48, { tint: 1.2 });
  for (let i = 0; i < 9; i++) { const k = R * (.98 - i * .098); m.lathe('bronze', [[k, -3.9 - i * .8], [k - .1, -3.7 - i * .8], [k - .24, -3.9 - i * .8]], 48, { tint: 1.15 - i * .06 }); }
  for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283, c = Math.cos(a), s = Math.sin(a), w = 1.62; m.at(cx + c * R * 1.33, cy + s * R * 1.33 * 1.04, -3.1, a - Math.PI / 2); m.plate(i % 4 === 1 ? 'bone' : 'plate', [[-w * .8, -1.6], [w * .8, -1.6], [w, 1.4], [w * .5, 2], [-w * .5, 2], [-w, 1.4]], -1.2, .4 + r.range(-.1, .15), .24, { tint: r.range(1.1, 1.4), side: 'plate_dark', du: r.next(), dv: r.next() }); }
  m.at(); put('head', m); m = H.batch(); m.uvk = .42; m.hue = [1.16, 1.04, .9];
  const yl = HEAD.crown - 12, yh = HEAD.crown + 26;
  for (let y = yl; y < yh; y += 4) { const xs = H.cuts(f.x0, f.x1 + 38, 4); for (let j = 0; j < xs.length - 1; j++) { const x = (xs[j] + xs[j + 1]) / 2; if (Math.hypot(x - cx, y + 2 - cy) < R * .95) continue; m.poly('guts', [[xs[j], y, -6.4], [xs[j + 1], y, -6.4], [xs[j + 1], y + 4, -6.4], [xs[j], y + 4, -6.4]], { tint: 1 }); } }
  put('head', m); hide(H, put, { x0: f.x0, x1: f.x1 + 36 }, yl, yh, [cx, cy], () => false);
}

// Spires: the crown is a ruined cathedral that somebody, once, built on its head.
function spire(m, x, y, d, h, w, r) {
  m.at(x, y, d);
  let b = 0; const tiers = 4;
  for (let i = 0; i < tiers; i++) { const t = h * [.3, .22, .16, .1][i], k = w * (1 - i * .2); m.box(i % 2 ? 'plate_dark' : 'bone', -k / 2, b, -k, k / 2, b + t, 0, k * .09, { tint: .9 }); m.box('bronze', -k * .58, b + t - .16 * w, -k * 1.05, k * .58, b + t + .05 * w, .06 * w, .04 * w); for (let q = 0; q < 2; q++) if (r.chance(.6)) m.lamp((q - .5) * k * .42, b + t * .5, .02, k * .14, t * .3, WARM, r.range(1, 3)); for (const s of [-1, 1]) m.tube('bone', [[s * k * .5, b, -.1], [s * k * .5, b + t, -.1], [s * k * .44, b + t + h * .05, -.1]], q => k * .06 * (1 - q * .6), 5, { tint: .85 }); b += t; }
  m.lathe('plate_dark', [[w * .3, b], [w * .16, b + h * .1], [.05 * w, b + h * .22], [0, b + h * .24]], 6, { axis: 'y', tint: 1.3 });
  m.at();
}
function crown(H, put) {
  const { path, rng: r } = H;
  for (const [i, n, y, lo, hi] of [[AT.head + 2, 13, HEAD.crown - 3, 13, 34], [AT.head + 3, 13, HEAD.crown + 20, 12, 30], [AT.head + 1, 11, HEAD.crown + 1, 16, 30]]) {
    const f = path.faces[i], fr = flat(path, i), up = []; let m = new Mesher(fr);
    for (let k = 0; k < n; k++) { const x = Math.max(f.x0 + (i === AT.head + 2 ? 4 : -2), f.x0 - 2 + (f.w + 6) * (k + r.range(.1, .9)) / n), h = r.range(lo, hi) * (.7 + .5 * Math.sin((k + .5) / n * Math.PI)), d = r.range(-22, -7); spire(m, x, y - 2, d, h, h * .13 + .6, r); if (i === AT.head + 1) { const q = (h * .13 + .6) * .54; m.at(x, y - 2, d); m.box('bone', -q, -19, -q * 1.8, q, .1, .06, q * .14, { tint: .7 }); m.at(); } up.push({ x, d, h, w: h * .13 + .6 }); if (k % 4 === 3) { put('head', m); m = new Mesher(fr); } }
    // Flying buttresses between them, each from one tower to the next.
    for (let k = 0; k < 7; k++) { const h = r.range(4, 10), a = up[Math.floor(k * (n - 1) / 7)], b = up[Math.floor(k * (n - 1) / 7) + 1], t = Math.min(h, Math.min(a.h, b.h) * .45); m.tube('bone', Array.from({ length: 9 }, (_, j) => [lerp(a.x, b.x, j / 8), y - 2 + t + 2.2 * Math.sin(j / 8 * Math.PI), lerp(a.d - .3, b.d - .3, j / 8)]), .32, 6, { tint: .8 }); }
    put('head', m);
  }
}

// ---------------------------------------------------------------- moving parts
function machines(H, set) {
  const tmp = new THREE.Vector3(), D = () => H.view.draw;
  H.live.push((run, t, dt, cam) => {
    const p = run.p, L = run.level, near = (x, y) => Math.abs(y - p.y) < 20 && Math.abs(x - p.x) < 40;
    if (!set.throat.visible) return;
    // Rings, and the bulge that travels with them.
    let top = -1e9, k = 0;
    for (const o of H.rings) {
      // At rest deep in the wall, on its warning up to the edge of the floors.
      const q = L.rings[o.i], up = Math.max(q.k, Math.min(1, q.warn || 0)), out = q.k * 3.5 - 1.7 * (1 - up), s = o.s; o.g.position.set(s.s * out, 0, s.c * out);
      const u = run.time - q.at;
      if (q.warn > 0 && near(p.x, q.y) && p.x > q.x0 && p.x < q.x1) for (let j = 0; j < o.n; j++) { const x = o.x0 + o.w * (j + .5); D().glow(x, q.y, .5 + q.warn * .9, [2.6, .5, .1], .25 + q.warn * .6 * (.6 + .4 * Math.sin(t * 15)), -1.9); }
      if (u > -.3 && u < .9) { const w = 1 - Math.abs(u - .15) / 1.05; if (w > k) { k = w; } top = Math.max(top, u < .3 ? q.y : top); }
    }
    const go = L.rings.filter(q => run.time - q.at > -1.2 && run.time - q.at < 1);
    if (go.length) { let y = 0, w = 0; for (const q of go) { const c = Math.exp(-(((run.time - q.at - .1) / .2) ** 2)); y += q.y * c; w += c; } if (w > .01) { W.gulp.value = damp(W.gulp.value, y / w, 30, dt); W.k.value = damp(W.k.value, 1, 12, dt); } } else W.k.value = damp(W.k.value, 0, 5, dt);
    for (const f of H.far) { const c = Math.exp(-(((f.y - W.gulp.value) / 11) ** 2)) * W.k.value, s = 1 - .16 * c; f.g.scale.set(s, 1, s); }
    for (const c of H.cords) { c.a = damp(c.a, H.voice > 0 ? .13 : .006, 6, dt); const q = Math.sin(t * (31 + c.i * 5.3)) * c.a, l = c.l; c.g.position.set(c.s.c * q, 0, -c.s.s * q); if (c.a > .02 && near(l[0], FLOOR + 8)) D().beam(l[0] + q, l[1], l[2] + q, l[3], .22 + c.a, [1.5, .95, .7], c.a * 4.5 * (.8 + .2 * Math.sin(t * 8 - c.i * .6)), -4.4); }   // the light runs through the harp as a slow wave: more than three flashes a second can hurt people
    H.voice = Math.max(0, (H.voice || 0) - dt);
    // Jets.
    for (const v of L.vents) {
      const c = (v.x0 + v.x1) / 2; if (!near(c, v.y0) || !v.st) continue;
      const w = v.x1 - v.x0, fx = H.view.fx;
      if (v.k === 'lift') {
        if (v.st === 'warn') { D().glow(c, v.y0 + .2, w * .5, EMBER, .25 + .5 * (1 + v.t / .8), -.3); if (Math.random() < .5) fx.ember(fx.at(c + rnd(-.45, .45) * w, v.y0 + .1, rnd(-1, .5)), fx.dir(c, 0, rnd(2, 6), 0), EMBER, .5, .06); continue; }
        const h = (v.y1 - v.y0) * Math.min(1, v.t / .16), a = 1 - smooth(v.on - .25, v.on, v.t);
        for (let i = 0; i < 9; i++) { const x = v.x0 + w * (i + .5) / 9 + Math.sin(t * 30 + i * 2) * .1; D().streak(x, v.y0, x, v.y0 + h * (.75 + .3 * Math.sin(t * 40 + i * 5)), .3, .05, [1.5, .75, .36], .42 * a, -.4 + (i % 3) * .3); }
        for (let i = 0; i < 2; i++) fx.puff(fx.at(c + rnd(-.45, .45) * w, v.y0 + rnd(0, h), rnd(-1, .4)), fx.dir(c, 0, 16, 0), [.62, .42, .36], .45, .7, 1.6, .2);
        fx.ember(fx.at(c + rnd(-.45, .45) * w, v.y0, rnd(-1, .5)), fx.dir(c, rnd(-1, 1), rnd(16, 26), 0), EMBER, .5, .08);
      } else {
        const x = v.dir > 0 ? v.x0 : v.x1, y = v.y0 + .55;
        if (v.st === 'warn') { const q = 1 + v.t / .8; D().glow(x, y, .5 + q * .8, [3, .9, .15], .3 + q * .6, .2); D().streak(x, y, x + v.dir * w * q, y, .03, .03, [2, .6, .12], .5, 0); continue; }
        const l = w * Math.min(1, v.t / .12) * v.dir, a = 1 - smooth(v.on - .2, v.on, v.t);
        D().streak(x + l, y, x, y, .15, .62, [3, 1, .2], a, 0); D().streak(x + l * .9, y, x, y, .05, .26, [3.4, 2.4, 1.2], a, .1);
        for (let i = 0; i < 7; i++) { const u = (i + (t * 7) % 1) / 7; D().sprite(GLOW, x + l * u, y + Math.sin(t * 40 + i * 3) * .16, .8 + u * .5, [2.2, .62, .1], .5 * a, .1); }
        fx.ember(fx.at(x + l * Math.random(), y, .2), fx.dir(x, v.dir * 14, rnd(-2, 4), 0), EMBER, .5, .08);
        if (Math.random() < .3) fx.puff(fx.at(x + l * Math.random(), y + .3, 0), fx.dir(x, v.dir * 6, 2, 0), [.1, .06, .06], .6, .6, 1.8, .35);
      }
    }
    // Sparks go up. The fire is below, so the light is too.
    for (let i = 0; i < 2; i++) { const x = cam.x + rnd(-20, 20); H.view.fx.ember(H.view.fx.at(clamp(x, .5, run.path.length - 1), cam.y - 11, rnd(-9, 1.5)), H.view.fx.dir(x, rnd(-1, 1), rnd(5, 12), 0), EMBER, 1.6, rnd(.04, .1)); }
    for (let i = 0; i < 4; i++) { const x = clamp(cam.x - 15 + i * 10, 1, run.path.length - 1); D().sprite(GLOW, x, cam.y - 13 + Math.sin(t * 1.3 + i) * .8, 13, [.5, .11, .025], .42, -9); }
  });
}

// ---------------------------------------------------------------- air and light
const MOOD = {
  throat: { near: '#1f080c', far: '#a8391d', glow: '#ff7a30', key: '#fff0dc', keyP: 3.5, hemi: ['#a08f98', '#8a240c'], hemiP: 1.5, rim: '#ff9a72', wet: .55, fog: [30, 130, .8], expo: 1.3, sky: .5, fire: 2.6, side: '#c4603e', sideP: .5 },
  voice: { near: '#17131c', far: '#7d4a45', glow: '#ffb27c', key: '#f4ecff', keyP: 3.9, hemi: ['#a6a4c0', '#5c3030'], hemiP: 1.65, rim: '#ffc6a4', wet: .55, fog: [30, 120, .84], expo: 1.28, sky: .5, fire: .9, side: '#b5807c', sideP: .6 },
  grey: { near: '#22323a', far: '#93a7ab', glow: '#dcb98c', key: '#fbeed6', keyP: 3.3, hemi: ['#b4c8d0', '#6a5140'], hemiP: 1.9, rim: '#b4ced4', wet: .35, fog: [30, 210, .82], expo: 1.2, sky: .72, fire: 0, side: '#7fd6e4', sideP: .9 },
  dawn: { near: '#2b4a58', far: '#e0b27a', glow: '#ffd48a', key: '#ffdca0', keyP: 3.5, hemi: ['#a9ccd4', '#6a4628'], hemiP: 1.45, rim: '#ffe0a8', wet: .2, fog: [34, 260, .8], expo: 1.25, sky: 1.1, fire: 0, side: '#7fd6e4', sideP: .9 },
};
for (const k in MOOD) for (const c of ['near', 'far', 'glow', 'key', 'rim', 'side']) MOOD[k][c] = new THREE.Color(MOOD[k][c]);
for (const k in MOOD) MOOD[k].hemi = MOOD[k].hemi.map(c => new THREE.Color(c));
export function mix(sky, post, a, b, k) {
  const m = sky.m = sky.mine ||= { rain: 0 }, A = MOOD[a], B = MOOD[b], n = q => lerp(A[q], B[q], k);
  U.fogNear.value.lerpColors(A.near, B.near, k); U.fogFar.value.lerpColors(A.far, B.far, k); U.fogGlow.value.lerpColors(A.glow, B.glow, k); U.rim.value.lerpColors(A.rim, B.rim, k);
  U.wet.value = n('wet'); U.fogDepth.value.set(lerp(A.fog[0], B.fog[0], k), lerp(A.fog[1], B.fog[1], k), lerp(A.fog[2], B.fog[2], k), 0);
  sky.key.color.lerpColors(A.key, B.key, k); m.keyP = n('keyP'); sky.hemi.color.lerpColors(A.hemi[0], B.hemi[0], k); sky.hemi.groundColor.lerpColors(A.hemi[1], B.hemi[1], k); sky.hemi.intensity = n('hemiP'); sky.fill.color.lerpColors(A.side, B.side, k); sky.fill.intensity = n('sideP');
  sky.dome.material.uniforms.power.value = n('sky'); if (post) post.final.uniforms.expo.value = n('expo');
  return n('fire');
}
const tv = new THREE.Vector3();
function weather(H, set) {
  let k = null, voice = null, far = false, shelves = null, round = null; const city = new LastCity(H.view.sky.map('below')); H.group.add(city.g); const fire = new THREE.DirectionalLight('#ff5418', 0); H.group.add(fire, fire.target);
  H.live.push((run, t, dt, cam) => {
    const p = run.p, F = run.path.faces, v = H.view; if (!v) return;
    v.sky.dome.position.y = cam.y + 64; // you're at the top of the world: the horizon is below you
    const M = F[AT.mouth].x0; set.throat.visible = p.x < M + 16; set.silo.visible = p.x < M + 1.5; const out2 = p.x > F[AT.head].x0 - 12 && Math.abs(angDiff(cam.head, run.path.faceHeading(AT.head))) < .62 || p.x > F[AT.head].x0 + 8; set.front.visible = out2; set.mouth.visible = p.x > M - 13 && !out2 && p.y < FLOOR + 52; set.head.visible = p.x > M - 6;
    // The hull draws the ledges, so they aren't in a set. Outside, the throat's would hang in the sky.
    if (!shelves) { const box = new THREE.Box3(), own = Object.values(set); shelves = H.group.children.filter(o => !own.includes(o) && !o.isLight && !H.movers.some(m => m.g === o) && !box.setFromObject(o).isEmpty() && box.max.y < FLOOR + 21); }
    for (const o of shelves) o.visible = set.throat.visible;
    // The skull's plates have no back. Two turns on, you'd see right through it to loose rims and decks in the sky: those faces go.
    if (!round) { const box = new THREE.Box3(), c = new THREE.Vector3(), a = new THREE.Vector3(), of = o => { box.setFromObject(o).getCenter(c); let i = AT.mouth, best = 1e9; for (const f of F) if (f.i >= AT.mouth) { const l = run.path.at((f.x0 + f.x1) / 2, c.y, -4, a).distanceToSquared(c); if (l < best) { best = l; i = f.i; } } return i; };
      H.group.updateMatrixWorld(true); round = F.map(() => []); for (const o of [...set.head.children, ...set.front.children]) if (o !== H.face.hand?.g) round[of(o)].push(o); H.perFace.forEach((l, i) => { if (i >= AT.mouth) for (const o of l) if (!shelves.includes(o)) round[i].push(o); }); }
    const seen = i => Math.abs(angDiff(cam.head, run.path.faceHeading(i))) < 1.75 || !far; for (let i = AT.mouth; i < round.length; i++) { const on = seen(i); if (on !== round[i].on) { round[i].on = on; for (const o of round[i]) if (on ? o.userData.away : o.visible) { o.visible = on; o.userData.away = !on; } } }
    // 0 in the throat, 1 in the grey before dawn, 2 with the sun coming.
    const out = smooth(M + 6, F[AT.head].x0 + 3, p.x), want = run.flags.still ? 1 + .25 + .55 * smooth(F[AT.head + 2].x0, F[AT.head + 3].x0 + 24, p.x) : out;
    k = k === null || Math.abs(k - want) > 1.2 ? want : damp(k, want, run.flags.still ? .5 : 3, dt); H.mood = k;
    if (!far) { // behind the loading screen: every set and the hand drawn once, and the ending built, so none of it stops the game later
      far = []; v.sky.dome.material.uniforms.t.value = v.sky.map('sky_dawn'); H.face.hand.g.visible = true; prepare(v, run);
      for (const q in set) if (!set[q].visible) { set[q].visible = true; set[q].scale.setScalar(1e-4); far.push(set[q]); }
    } else if (far.length) for (const q of far.splice(0)) q.scale.setScalar(1);
    const vo = smooth(F[AT.room].x0 - 5, F[AT.room].x0 + 4, p.x) * (p.y > FLOOR - 3 ? 1 : 0); voice = voice === null ? vo : damp(voice, vo, 1.6, dt);
    const heat = k <= 0 ? mix(v.sky, v.post, 'throat', 'voice', voice) : k < 1 ? mix(v.sky, v.post, 'voice', 'grey', k) : mix(v.sky, v.post, 'grey', 'dawn', k - 1), h = run.path.heading(p.x) + .5;
    // The furnace: everything in here is lit from below.
    fire.intensity = heat * (.92 + .08 * Math.sin(t * 7) * Math.sin(t * 3.1)) + (H.gag || 0) * 3.4 * smooth(26, 5, p.y - (run.tide?.y ?? -99)); run.path.at(p.x, p.y, 0, fire.target.position); fire.position.copy(fire.target.position).add(tv.set(Math.sin(h) * 5, -30, Math.cos(h) * 5)); fire.target.updateMatrixWorld();
    city.step(run, v, dt, F[AT.head + 3].x0);
    if (run.flags.still) prepare(v, run); // only if it has been played and put away since
    if (out > .5) { // high wind, thin cloud going past
      if (Math.random() < .16) { const x = p.x + rnd(-24, 24), y = p.y + rnd(-9, 12); v.fx.puff(v.fx.at(clamp(x, 1, run.path.length - 1), y, rnd(-1, 5)), v.fx.dir(x, 9, .6, 0), [.62, .68, .7], 1.8, 2.4, 1.6, .075); }
    }
  });
}

// ---------------------------------------------------------------- blocks
BLOCKS.tooth = (H, m, b, own) => { const x = (b.x0 + b.x1) / 2; if (own) stub(m, x, b.y0, -1.1, b.x1 - b.x0 + .1, 4.4, b.y1 - b.y0, { flat: 1, n: Math.round(b.x0) }); else if (b.x0 > H.level.head[0]) molar(m, (b.x0 + b.x1) / 2, b.y0, -1.1, b.x1 - b.x0 + .1, 4.4, b.y1 - b.y0 + .02, 1); };   // those in the mouth belong to its set
BLOCKS.lip = (H, m, b) => {
  const w = b.x1 - b.x0, h = b.y1 - b.y0, c = (b.x0 + b.x1) / 2, n = 4; m.at(c, b.y0, 0);
  m.box('plate_dark', -w / 2, .4, -5, w / 2, h, .7, .2, { top: 'deck_calm', tint: 1.3 });
  for (let i = 0; i < n; i++) { const a = -w / 2 + w * i / n + .1, e = a + w / n - .2; m.plate(i % 2 ? 'plate' : 'bone_plain', [[a, .5], [a + .4, .15], [e - .4, .15], [e, .5], [e, h - .3], [e - .3, h - .05], [a + .3, h - .05], [a, h - .3]], .2, 1.05, .2, { du: i * .3 }); m.bolt(a + .5, h - .6, 1.05, .1); m.bolt(e - .5, h - .6, 1.05, .1); }
  m.at();
};
BLOCKS.brow = (H, m, b) => {
  if (b.gate) return; // the face view lifts that one itself
  brow(H, m, b.x0, b.x1, b.y0, b.y1);
};
export function brow(H, m, x0, x1, y0, y1) {
  const r = H.rng, h = y1 - y0, xs = H.cuts(x0, x1, 6);
  for (let i = 0; i < xs.length - 1; i++) {
    const a = xs[i], b = xs[i + 1], c = (a + b) / 2, w = (b - a) / 2;
    const free = H.bare(a, b, y1), covered = !free.length; for (const [p, q] of free) { m.poly('deck_calm', [[p, y1, 1.1], [q, y1, 1.1], [q, y1, -5], [p, y1, -5]], { shade: [1.2, 1.2, .5, .5] }); H.lip(m, p, q, y1, 1.32); }
    m.poly('plate_dark', [[a, y0, -5], [b, y0, -5], [b, y0, .5], [a, y0, .5]], { shade: [.3, .3, .8, .8] });
    m.poly('plate_dark', [[a, y0, .5], [b, y0, .5], [b, y1, .9], [a, y1, .9]], { tint: 1.2 });
    if (w < .9 || H.nearBend(c, w - .4)) continue;   // too narrow and the outline folds through itself
    m.at(c, y0, 0);
    m.plate(r.chance(.76) ? 'plate' : 'bone_plain', [[-w + .06, .7], [-w + .8, -.55], [w - .8, -.55], [w - .06, .7], [w - .06, h - .7], [w - .5, h - .12], [-w + .5, h - .12], [-w + .06, h - .7]], -.4, 1.5, .34, { tint: r.range(.88, 1.04), du: r.next(), dv: r.next(), side: 'plate_dark' });
    if (!covered) m.box('trim', -w, h - .16, .9, w, h - .04, 1.3, .05, { tint: 1.9 }); m.bolt(-w + 1, h * .5, 1.5, .18); m.bolt(w - 1, h * .5, 1.5, .18); m.at();
  }
  // Where it turns a corner the plates splay apart; a knuckle covers the gap.
  for (const q of H.path.corners) if (q.x > x0 && q.x < x1) { m.at(q.x, y0, .15); m.plate('plate', [[-2.5, .5], [-1.8, -.75], [1.8, -.75], [2.5, .5], [2.5, h - .6], [1.9, h - .08], [-1.9, h - .08], [-2.5, h - .6]], -1.4, 1.35, .34, { tint: 1.02, du: r.next(), dv: r.next(), side: 'plate_dark', strips: 6, lift: (X, Y) => -(X * X) * .12 }); for (const s of [-1, 1]) m.bolt(s * 1.5, h * .45, 1.1, .18); m.at(); }
  for (const [x, s] of [[x0, -1], [x1, 1]]) { const q = [[x, y0, -5], [x, y0, 1], [x, y1, 1], [x, y1, -5]]; m.poly('plate_dark', s < 0 ? q : q.reverse()); }
}
// What got stuck between two teeth: a splinter as long as a man, a girder, scrap. It holds.
BLOCKS.jam = (H, m, b, own) => {
  if (!own && b.x0 < H.level.head[0]) return; const w = b.x1 - b.x0, c = (b.x0 + b.x1) / 2, h = b.y1 - b.y0, r = new Rng(Math.round(b.x0 * 10)); m.at(c, b.y0, 0);
  m.box('plate_dark', -w / 2 - .06, -.5, -3, w / 2 + .06, h - .1, .55, .08, { tint: 1.3, top: 'deck_calm' }); m.at(c, b.y1 - .42, .5, r.range(-.12, .12)); m.box('bronze', -w / 2 - .3, -.2, -.5, w / 2 + .3, .16, .3, .06, { tint: 1.2 });
  for (let i = 0; i < 3; i++) { m.at(c + r.range(-.3, .3) * w, b.y1 - r.range(.5, 1.1), .62 + i * .1, r.range(-.9, .9)); m.plate(i % 2 ? 'plate' : 'enamel', [[-.32, -.7], [.24, -.8], [.38, .1], [.05, .62], [-.3, .3]], -.3, .16, .07, { tint: 1, hue: i % 2 ? null : [.95, .8, .6], dv: .3 }); }
  m.at(c, b.y1, 0); m.poly('deck_calm', [[-w / 2, 0, .95], [w / 2, 0, .95], [w / 2, 0, -3], [-w / 2, 0, -3]], { shade: [1.25, 1.25, .5, .5] }); H.lip(m, -w / 2, w / 2, 0, 1.02); m.at();
};
// Cover. Reads as a shield from across the screen: orange, framed, scorched.
BLOCKS.cheek = (H, m, b) => {
  const w = (b.x1 - b.x0) / 2, h = b.y1 - b.y0; m.at((b.x0 + b.x1) / 2, b.y0, 0);
  m.box('plate_dark', -w, 0, -3.4, w, h, .9, .1, { top: 'deck_calm', tint: 1.5 });
  m.plate('painted', [[-w + .02, .35], [-w + .3, .05], [w - .3, .05], [w - .02, .35], [w - .02, h - .62], [w - .3, h - .3], [-w + .3, h - .3], [-w + .02, h - .62]], .7, 1.3, .16, { tint: 3 });
  // It's a wall, and its top carries: so it has the head and the white edge of a floor, and where it stands on one, a foot.
  m.box('trim', -w - .14, h - .24, -3.4, w + .14, h, 1.5, .05, { tint: 1.9, top: 'deck' }); H.lip(m, -w - .14, w + .14, h, 1.52); H.lip(m, -w - .14, w + .14, h + .004, 1.5);
  if (H.level.floors.some(f => f.x0 < b.x0 && f.x1 > b.x1 && Math.abs(f.y0 - b.y0) < .3)) m.box('plate_dark', -w - .34, 0, -3.4, w + .34, .34, 1.5, .1, { tint: 1.6 });
  for (const y of [.7, h * .5, h - .8]) { m.box('bronze', -w - .08, y - .13, -.9, w + .08, y + .13, 1.42, .05, { tint: 1.3 }); m.bolt(0, y, 1.42, .11); }
  for (const s of [-1, 1]) for (let y = .4; y < h - .3; y += .6) m.box('bronze', s > 0 ? w - .02 : -w - .09, y, -.7, s > 0 ? w + .09 : -w + .02, y + .1, .7, .03, { tint: 1.3 });
  m.at();
};
// The voice box shuts on you: muscle, with bronze teeth in it.
BLOCKS.valve = (H, m, b) => {
  const w = (b.x1 - b.x0) / 2, h = b.y1 - b.y0, n = Math.round(h / 2.4); m.at((b.x0 + b.x1) / 2, b.y0, 0);
  for (let i = 0; i < n; i++) { const y = h * (i + .5) / n; m.tube('membrane', [[0, y, -5], [0, y, 0], [0, y + .05, 1.2]], k => (h / n) * .62 * (1 - .25 * k), 12, { tint: 1.5 }); m.box('bronze', -w - .12, y - .2, -2, w + .12, y + .2, 1.5, .08, { tint: 1.3 }); }
  m.box('plate_dark', -w, 0, -5, w, h, .3, .2); m.at();
};

// ---------------------------------------------------------------- reactions
when('ringShut', (v, e, run, fx, cam) => {
  for (let i = 0; i < 16; i++) { const x = e.x + rnd(-15, 15); fx.smoke(x, e.y + rnd(-.9, .9), 1, [.4, .2, .18], 2, { d: 1.2, w: .5, op: .4, life: .7 }); fx.burst(x, e.y + rnd(-1, 1), 2, EMBER, 9, { d: 1.3, life: .4 }); }
  cam.trauma = Math.max(cam.trauma, .34); cam.kick = Math.max(cam.kick, .25);
});
when('say', (v, e, run) => { if (v.hull && e.id !== 'rig_stop') v.hull.voice = 2.2; });
when('gag', (v, e, run, fx, cam) => { cam.shake(.9); cam.kick = 1; for (let i = 0; i < 40; i++) fx.smoke(e.x + rnd(-16, 16), run.p.y - rnd(2, 9), 1, [.3, .13, .1], 5, { w: 1.1, op: .5, life: 1.2, vy: 7 }); });
when('quiet', (v, e, run, fx, cam) => { cam.shake(.4); });
when('valve', (v, e, run, fx) => { for (let i = 0; i < 12; i++) fx.smoke(e.x + rnd(-1, 1), e.y - 4 + rnd(0, 7), 1, [.3, .12, .12], 3, { w: .8, op: .5, life: .9 }); });
