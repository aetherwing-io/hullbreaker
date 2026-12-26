// The Face, acting. The head itself is scenery (themes/throat.js); everything on
// it that can feel something is here. It exists before the fight, asleep, and
// after it. Expression comes from run.face; the attacks are drawn from run.boss.
import { THREE, U, hook } from '../shared.js';
import { BOSS_VIEWS } from './all.js';
import { when } from '../events.js';
import { tex, surface } from '../materials.js';
import { Mesher } from '../mesher.js';
import { GLOW, RING, STAR, ORB, BEAM } from '../draw.js';
import { mesher } from '../foes/parts.js';
import { lerp, clamp, damp, smooth, angDiff } from '../../core/math.js';
import { HEAD, AT } from '../../levels/sepsis.js';
import { DUCTS, FINGERS, EDGE } from '../../sim/bosses/face.js';
import * as HAND from './hand.js';
import { FINGERS as BONES } from '../../sim/bosses/hand.js';
import { Rng } from '../../core/math.js';
import { brow, flat } from '../themes/throat.js';
import { gullet, flesh, saying } from '../mouth.js';

BOSS_VIEWS.face = { make: () => ({ front: 15, update() {}, dispose() {} }) };   // front: shots pass before the hand over the third eye, not behind it (view.js)
const R = HEAD.R, D0 = -12, DEEP = 3.6, rnd = (a, b) => a + (b - a) * Math.random();
const PALE = [1.12, 1.08, .98], AMBER = [3, 1.5, .4], FIRE = [3, .95, .2], TEAR = [1.1, 2.1, 2.3];
let V3 = null;   // the one that's on
// How fast a warning may pulse: 2.4 times a second. More than three large flashes a second can hurt people with photosensitive epilepsy.
const PULSE = 15;
const ASLEEP = { lid: 1, gx: 0, gy: -.45, pupil: .2, clamps: [true, true, true], shake: 0, flinch: 0 };

export class FaceView {
  constructor(H, group) {
    this.H = H; this.group = group; this.falls = []; this.scars = [];
    const L = H.level;
    this.eyes = [HEAD.eye1, HEAD.eye2, HEAD.eye3].map(([dx, y], i) => this.eye(AT.head + i, L.head[i] + dx, y, i === 2));
    this.gates = L.blocks.filter(b => b.gate).map(b => { const m = H.batch(); brow(H, m, b.x0, b.x1, b.y0, b.y1); const g = H.add(m); group.add(g); return { g, id: b.gate, k: 0, t: 9 }; });
    this.ways = [0, 1].map(i => this.signs(i)); this.ways.push(this.lastSigns());
    this.teeth = this.jaw(); this.hand = this.makeHand(); this.breath = 0;
    // A railing at the corner you came round. It comes up when the eye wakes, and goes down when it's shut.
    this.rails = [HEAD.lip, HEAD.brow1].map((y, i) => { const g = this.stand(AT.head + i, L.head[i] + EDGE[i] - .45, y, 0), m = mesher(1.5); for (const z of [-1.5, -.2, 1.1]) m.box('bronze', -.13, -.3, z - .13, .13, 1.9, z + .13, .05, { tint: 1.6 }); for (const h of [.7, 1.5]) m.box('plate', -.09, h - .16, -1.7, .09, h + .16, 1.3, .05, { tint: 1.3 }); this.add(m, g); return { g, y: g.position.y, k: 0 }; });
    this.ducts(); this.water = Array.from({ length: 10 }, () => { const w = water(); group.add(w); return w; }); this.beads = Array.from({ length: 6 }, () => { const w = bead(); group.add(w); return w; }); this.steam = Array.from({ length: 4 }, () => { const w = steam(); group.add(w); return w; }); this.dry = 0;
    V3 = this; H.live.push((run, t, dt, cam) => { if (group.visible) this.update(run, t, dt, cam); });
  }
  add(m, parent, o) { const g = m.build(this.H.mats, o); (parent || this.group).add(g); return g; }
  // A group standing in a face's frame, x along it, z out toward us.
  stand(i, x, y, d) { const q = flat(this.H.path, i), g = new THREE.Group(); q.mitre(x, y, d, g.position); g.rotation.y = q.span().th; this.group.add(g); return g; }

  // last: the one in the temple. Set deeper, so there's room for a hand over it, and cracked.
  eye(i, x, y, last) {
    const g = this.stand(i, x, y, D0 - (last ? DEEP : 0)), e = { g, x, y, blink: 0, wait: 2, tilt: 0, lid: 1, i: i - AT.head };
    const mat = new THREE.MeshStandardMaterial({ map: tex('art/ending/eye.webp', { repeat: false }), roughness: .16, metalness: 0 });
    e.u = { pupil: { value: .2 }, heat: { value: 0 }, wound: { value: last ? 1 : 0 } };
    hook(mat, Object.assign(s => {
      s.uniforms.uPupil = e.u.pupil; s.uniforms.uHeat = e.u.heat; s.uniforms.uWound = e.u.wound;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;').replace('#include <begin_vertex>', `#include <begin_vertex>\n vObj = position / ${R.toFixed(2)};`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj; uniform float uPupil, uHeat, uWound; float vIris, vCrack = 0.;\n#define CR(a, w) smoothstep(w, 0., abs(sin(q.x * a + 1.7 * sin(q.y * 5. + a)) * l - .0) + .02 * sin(l * 40. + a))')
        .replace('#include <map_fragment>', `{ float r = length(vObj.xy), I = .683, P = .217, q = r < uPupil ? r * P * .92 / uPupil : r < I ? P + (r - uPupil) / (I - uPupil) * (I - P) : r;
          vec3 c = texture2D(map, vObj.xy / max(r, 1e-4) * q * .485 + .5).rgb; vIris = smoothstep(I, I - .03, r) * smoothstep(uPupil - .01, uPupil + .03, r);
          c = mix(c, c * vec3(.86, .8, .74), 1. - vIris); c *= mix(1., .22, smoothstep(.66, .98, r)); c *= mix(1., .5 + .7 * smoothstep(.0, .5, abs(r - uPupil) * 3.), vIris); diffuseColor.rgb *= c;
          // A star of cracks low on one side, the white gone red round it.
          if (uWound > 0.) { vec2 q = vObj.xy - vec2(-.34, .3); float l = length(q), th = atan(q.y, q.x), n = 7., id = floor(th * n / 6.2832 + .5), da = abs(th * n / 6.2832 + .5 - id - .5 + .16 * sin(l * 13. + id * 2.4)) * 6.2832 / n * l, reach = .34 + .3 * fract(sin(id * 12.9) * 43.7);
            vCrack = smoothstep(.016, .004, da) * smoothstep(reach, reach * .5, l) + smoothstep(.012, .003, abs(l - .17 - .03 * sin(th * 5.))) * .7; float raw = smoothstep(.62, .1, l);
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.15, .42, .3), raw * (.35 + .5 * (1. - vIris))); diffuseColor.rgb *= 1. - .92 * min(1., vCrack) * uWound; } }`)
        .replace('#include <opaque_fragment>', `{ float n = clamp(dot(normal, normalize(vViewPosition)), 0., 1.); outgoingLight += diffuseColor.rgb * vIris * (.5 + uHeat * 2.4); { float pr = length(vObj.xy) - uPupil; outgoingLight += vec3(1., .42, .1) * uHeat * (exp(-pr * pr * 1400.) * 1.7 + smoothstep(.55, 1., uHeat) * smoothstep(.02, -.12, pr) * 1.4); } outgoingLight += uRim * pow(1. - n, 3.) * .35; }
          #include <opaque_fragment>`);
    }, { key: 'eyeball2' }));
    const ball = new THREE.Mesh(new THREE.SphereGeometry(R, 72, 48, 0, Math.PI, 0, Math.PI), mat); ball.receiveShadow = true;
    e.ball = new THREE.Group(); e.ball.add(ball); g.add(e.ball);
    // Lids: slatted shells that turn about the corners of the eye.
    const lid = s => {
      const m = mesher(5), rr = R * 1.028, n = 6, C = 26, span = s > 0 ? 1.75 : 1.35;
      const at = (th, a, k) => { const q = Math.sin(a) * rr * k; return [-Math.cos(a) * rr * k, Math.sin(th) * q * s, Math.cos(th) * q]; };
      for (let j = 0; j < n; j++) {
        const a0 = span * j / n, a1 = span * (j + 1) / n + .02, rows = [[a0, 1.012], [a0 + .02, 1.03], [a1 - .02, 1.012], [a1, 1]].map(([th, k]) => Array.from({ length: C + 1 }, (_, c) => at(th, .05 + (Math.PI - .1) * c / C, k)));
        m.grid(j % 3 === 1 ? 'plate' : 'bronze', rows, { flip: s < 0, tint: 1.05 + j * .02, shade: (q, c) => (.55 + .5 * Math.sin(Math.PI * c / C)) * (q === 1 ? 1.3 : 1), uv: (q, c, f) => [f[0] / 5, (f[1] + f[2]) / 5 + j * .37] });
      }
      const edge = Array.from({ length: C + 1 }, (_, c) => at(-.005, .05 + (Math.PI - .1) * c / C, 1.022)); m.tube('bronze', edge, .3, 8, { tint: 1.5 });
      for (let c = 2; c < C - 1; c++) { const a = .05 + (Math.PI - .1) * c / C, p = at(.02, a, 1.03), q = at(-.05 - (s > 0 ? .13 : .05) * Math.sin(a), a, 1.09 + (s > 0 ? .07 : .02) * Math.sin(a)); m.tube('plate_dark', [p, q], k => .15 * (1 - k * .75), 6, { tint: 1.5 }); }
      const o = this.add(m, g); return o;
    };
    e.up = lid(1); e.dn = lid(-1);
    // Three plates over it, each held by one clamp at the rim.
    e.plates = (last ? [] : [[-10.4, -4.9], [10.4, -4.9], [0, 10.6]]).map(([cx, cy], k) => {
      const m = mesher(5), mid = Math.atan2(cy, cx) + [-.12, .12, 0][k], half = 1.0, rr = R * 1.075, N = 7, C = 14, sph = (r, a) => [Math.cos(a) * r, Math.sin(a) * r, Math.sqrt(Math.max(1, rr * rr - r * r))];
      const inner = a => 4.7 + 1.5 * Math.abs(a / half) ** 2, outer = 10.6;
      m.grid('plate', Array.from({ length: N + 1 }, (_, i) => Array.from({ length: C + 1 }, (_, c) => { const a = half * (1 - 2 * c / C), r = lerp(inner(a), outer, i / N), p = sph(r, mid + a * lerp(1.0, .95, i / N)); p[2] += .22 * (i > 0 && i < N && c > 0 && c < C ? 1 : 0); return p; })), { tint: 1.25, du: k * .37, dv: k * .21, uv: (i, c, f) => [f[0] / 6 + k * .3, f[1] / 6] });
      const rim = Array.from({ length: C + 1 }, (_, c) => { const a = half * (1 - 2 * c / C); return sph(inner(a) - .05, mid + a); }); m.tube('bronze', rim, .28, 7, { tint: 1.4 });
      for (const s of [-1, 1]) m.tube('bronze', Array.from({ length: 7 }, (_, i) => { const r = lerp(inner(half), outer, i / 6); return sph(r, mid + s * half * lerp(1, .95, i / 6)); }), .2, 6, { tint: 1.2 });
      for (let c = 1; c < C; c += 2) { const a = half * (1 - 2 * c / C), p = sph(9.8, mid + a * .95), q = sph(inner(a) + .8, mid + a); m.at(...p); m.lathe('bronze', [[.2, 0], [.2, .22], [0, .3]].reverse(), 8, { flip: false }); m.at(...q); m.lathe('bronze', [[.16, .1], [.16, .3], [0, .36]].reverse(), 8); }
      m.at(0, 0, 0); // the clamp
      const r = Math.hypot(cx, cy), a = Math.atan2(cy, cx); m.at(cx, cy, 11.2, a - Math.PI / 2);
      m.at(cx, cy, 10); m.lathe('plate_dark', [[1.75, -2.4], [1.75, -.9], [1.45, -.5], [0, -.5]], 18, { tint: 1.7 });   // round, and held by claws: with straight rails it looked like a ramp to jump on
      for (let i = 0; i < 6; i++) { const q = a + (i + .5) / 6 * 6.283; m.at(cx + Math.cos(q) * 1.05, cy + Math.sin(q) * 1.05, 10, q - Math.PI / 2); m.plate('bronze', [[-.46, 0], [.46, 0], [.34, .8], [0, 1.75], [-.34, .8]], -.9, .6, .12, { tint: 1.15 }); }
      m.at(cx, cy, 11.7); m.lathe('bronze', [[1, -1.6], [1.2, -.2], [1.25, .2], [1.1, .42], [.84, .42], [.78, .1]], 20, { tint: 1.5 }); m.lathe('glow', [[.8, .12], [.5, .3], [0, .36]], 16, { hue: [1.7, .72, .16] });
      const o = this.add(m, g); return { g: o, on: true, cx, cy, home: g };
    });
    return e;
  }
  jaw() {
    const f = this.H.path.faces[AT.head], g = this.stand(AT.head, f.x0 + 22, HEAD.lip + 9, 0), m = mesher(5), top = HEAD.lip + 9; this.H.sets.front.add(g);
    { // Behind the teeth: down its throat. It glows, and more when it speaks.
      const G = this.stand(AT.head, f.x0 + 22, HEAD.lip + 4, 0), t = mesher(1), own = flesh(this.H.mats.get('gullet'), this.ember = { value: 1 }, [-9, -22], .3); this.H.sets.front.add(G); gullet(t, 8.9, 6.5, -8.7, -34, 3.4, { hue: [.4, .66, .5] }); G.add(t.build({ get: () => own }, { cast: false })); }
    for (let i = 0; i < 3; i++) hang(m, -4.7 + i * 4.4, -1.2, 3.5, 4.4, 3.7 + (i % 2) * .3);
    for (let i = 0; i < 6; i++) hang(m, -7.6 + i * 3.05, -5.4, 2.9, 2.8, 4.6 + (i % 2) * .4, .7);
    m.at(0, 0, 0); m.tube('membrane', Array.from({ length: 13 }, (_, i) => [-7.6 + i * 1.27, .2 + .2 * Math.sin(i * 1.7), -.7]), 1.05, 10, { tint: 1.45 });
    this.add(m, g); return { g, y: top, k: 0 };
  }
  ducts() {
    const L = this.H.level;
    // Over the first two eyes the whole brow has a seam, and it's wet.
    for (const [i, y] of [[0, HEAD.brow1 - 2.8], [1, HEAD.brow2 - 2.8]]) { const g = this.stand(AT.head + i, this.eyes[i].x - .5, y, .15), m = mesher(1.5); for (const z of [-.34, .22]) m.box('plate_dark', -20.6, -.2, z, 20.6, .1, z + .16, .05, { tint: 1.5 }); this.add(m, g); }
    for (const [i, y] of [[0, HEAD.brow1 - 2.8], [1, HEAD.brow2 - 2.8]]) for (const d of DUCTS) {
      if (Math.abs(d) < 9) continue;
      const g = this.stand(AT.head + i, this.eyes[i].x + d, y, -.4), m = mesher(3);
      m.lathe('bronze', [[1.6, .7], [1.6, 0], [1.25, -.62], [1.42, -.98], [1.06, -.98], [.92, -.3]], 18, { axis: 'y', flip: true, tint: 3.2 }); m.tube('plate_dark', [[0, .2, 0], [0, .3, -2], [0, -.5, -3.4]], 1, 10, { tint: 1.4 }); for (const a of [-1, 0, 1]) m.bolt(a * .95, .3, 1.35 - Math.abs(a) * .5, .15);
      this.add(m, g);
    }
  }
  // Its hand. Fingers point down, spread along x, back of the hand to us.
  makeHand() {
    if (HAND.phalanx && HAND.palm) return this.sameHand();
    const g = new THREE.Group(), H = { g, f: [], vis: 0 }; this.group.add(g);
    const seg = (w, l, k, o = {}) => { const m = mesher(.9); m.box('plate_dark', -w * .42, -l, -w * .4, w * .42, 0, w * .3, .12, { tint: 1.7 }); m.plate(k, [[-w * .5, -l + .5], [-w * .3, -l + .14], [w * .3, -l + .14], [w * .5, -l + .5], [w * .54, -.6], [w * .3, -.2], [-w * .3, -.2], [-w * .54, -.6]], w * .1, w * .56, .16, { tint: o.tint || 1 }); m.lathe('bronze', [[w * .4, -w * .58], [w * .44, -w * .5], [w * .44, w * .5], [w * .4, w * .58], [0, w * .58]], 14, { axis: 'x', tint: 1.3 }); m.tube('bronze', [[-w * .3, -.2, -w * .5], [-w * .3, -l + .2, -w * .45]], .09, 6); m.tube('bronze', [[w * .3, -.2, -w * .5], [w * .3, -l + .2, -w * .45]], .09, 6); return m; };
    const finger = (x, y, s, rz = 0) => {
      const a = new THREE.Group(), b = new THREE.Group(), c = new THREE.Group(); a.position.set(x, y, 0); a.rotation.z = rz; b.position.y = -4.6 * s; c.position.y = -3.6 * s; a.add(b); b.add(c);
      this.add(seg(2.1 * s, 4.6 * s, 'plate'), a); this.add(seg(1.8 * s, 3.6 * s, 'bone', { tint: .95 }), b);
      const m = mesher(1.4); m.lathe('bronze', [[.7 * s, -.95 * s], [.74 * s, .95 * s], [0, 1 * s]], 12, { axis: 'x' });
      m.grid('bone', [[0, 1], [.35, .92], [.7, .55], [.92, .22], [1, .02]].map(([t, w]) => Array.from({ length: 11 }, (_, j) => { const q = j / 10 * 6.283; return [Math.cos(q) * .78 * s * w, -t * 2.9 * s, Math.sin(q) * .62 * s * w - t * t * .5 * s]; })), { wrap: true, hue: PALE, shade: i => 1.05 - i * .1 });
      this.add(m, c); g.add(a); return { a, b, c, s };
    };
    H.f = FINGERS.map((x, i) => finger(x * .97, 10.4 + [0, .7, .5, -.6][i], [1, 1.06, 1.04, .92][i], x * -.004)); H.thumb = finger(-7.2, 12.4, 1.0, -.55);
    const m = mesher(.8), pl = [[-6.6, 9.6], [6.2, 9.6], [6.9, 13], [5.2, 20], [-5, 20], [-7, 14]];
    m.plate('plate_dark', pl.map(([x, y]) => [x * .96, y]), -1.6, .7, .4, { tint: 1.5 });
    for (let i = 0; i < 4; i++) { const x = FINGERS[i]; m.plate(i % 2 ? 'bone' : 'plate', [[x - 1.2, 11.2], [x - .8, 10.4], [x + .8, 10.4], [x + 1.2, 11.2], [x * .84 + 1.1, 18.6], [x * .84, 19.4], [x * .84 - 1.1, 18.6]], .5, 1.5, .3, { du: i * .3 }); m.bolt(x, 12, 1.5, .22); m.bolt(x * .86, 17.4, 1.5, .22); }
    m.at(0, 16, 1.1); m.hub('bronze', 1.9); m.at(0, 0, 0);
    for (let i = 0; i < 5; i++) m.lathe('plate_dark', [[3.2, 20 + i * 2.2], [3.7, 20.4 + i * 2.2], [3.7, 21.6 + i * 2.2], [3.2, 22 + i * 2.2]], 18, { axis: 'y', tint: 1.4 });
    m.lathe('plate', [[3.4, 31], [4.6, 32], [5.2, 44], [4.4, 56]], 18, { axis: 'y' });
    this.add(m, g); g.visible = false; return H;
  }

  // The one that scratched at you down on the leg, up here now.
  sameHand() {
    const g = new THREE.Group(), r = new Rng(41), H = { g, f: [], vis: 0, own: true }, turn = new THREE.Group(); this.group.add(g); g.add(turn); g.visible = false;
    // Their hand lies along x with its back to y; ours hangs, back to us.
    turn.matrixAutoUpdate = false; turn.matrix.makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0));
    const four = BONES.slice(0, 4), mean = four.reduce((a, f) => a + f.side, 0) / 4, wide = Math.max(...four.map(f => f.side)) - Math.min(...four.map(f => f.side)), k = (FINGERS[3] - FINGERS[0]) / wide, reach = f => f.fwd + f.len[0] + f.len[1] + f.len[2];
    const body = new THREE.Group(); body.scale.setScalar(k); body.position.set(-Math.max(...four.map(reach)) * k * .93, 0, -mean * k); turn.add(body); this.add(HAND.palm(r, false, false), body);   // no lit arrows: nobody climbs this one
    if (HAND.forearm) { const a = this.add(HAND.forearm(r, false), body); a.rotation.set(0, Math.PI, 0); a.position.x = -.6; }
    BONES.forEach((q, i) => {
      const a = new THREE.Group(), b = new THREE.Group(), c = new THREE.Group(), thumb = i === 4;
      a.position.set(q.fwd, 0, q.side); if (thumb) a.rotation.set(0, q.side < 0 ? .75 : -.75, 0); b.position.x = q.len[0]; c.position.x = q.len[1]; a.add(b); b.add(c); body.add(a);
      [a, b, c].forEach((p, s) => this.add(HAND.phalanx(i, s, r), p));
      const f = { a, b, c, y0: a.rotation.y, z0: q.side, out: Math.sign(q.side - mean), inner: i === 1 || i === 2, tuck: 0 }; if (thumb) H.thumb = f; else H.f.push(f);
    });
    H.f.slice().sort((p, q) => q.z0 - p.z0).forEach((f, i) => { f.at = i; });   // from left to right, as the sim counts them
    // Dawn on its edges, so rust in front of rust still has a shape.
    const lit = new Map(); g.traverse(o => { if (!o.isMesh || o.material.isMeshBasicMaterial) return; if (!lit.has(o.material)) lit.set(o.material, dawn(o.material)); o.material = lit.get(o.material); });
    return H;
  }

  // A piece of brow gives: it drops a hand's width, stops dead, and heaves up in three pulls.
  lift(run, q, dt, fx, cam) {
    const o = run.T.blocks.find(z => z.gate === q.id), s = this.H.path.span((o.x0 + o.x1) / 2), was = q.t;
    if (o.live) q.t = 0; else q.t += dt;
    const t = q.t, pull = (a, b) => smooth(a, b, t), k = (pull(.3, .5) + pull(.6, .8) + pull(.9, 1.15)) / 3, drop = t > 0 && t < .3 ? -.3 * Math.min(1, t / .07) : -.3 * (t > 0 ? 1 - pull(.3, .42) : 0);
    q.g.position.set(-s.s * k * 2.4, k * 3.9 + drop, -s.c * k * 2.4);
    if (t > 1.6) return;
    for (const at of [.5, .8, 1.15]) if (was < at && t >= at) { cam.shake(at > 1 ? .5 : .28, Math.hypot(o.x0 - run.p.x, o.y0 - run.p.y)); for (const x of [o.x0, o.x1]) { fx.smoke(x, o.y0 + .6, 5, [.62, .55, .46], 3, { w: .8, op: .5, life: 1.2, vy: -2, r: .8 }); fx.burst(x, o.y1, 9, [3, 1.8, .7], 9, { life: .5, g: 24 }); } }
  }
  // What shows you there: a pair of lamps on each landing under the gap, arrows, and past it arrows round the corner. Dark until it opens.
  signs(i) {
    const L = this.H.level, h = L.head[i], brow = [HEAD.brow1, HEAD.brow2][i], base = [HEAD.lip, HEAD.brow1][i], gap = h + 40.8, m = this.H.batch();
    const pairs = L.floors.filter(f => !f.gate && f.x0 > h + 31 && f.x1 < h + 46.5 && f.y0 > base + 12 && f.y0 < brow - 4).sort((a, b) => a.y0 - b.y0).map(f => Object.assign([[f.x0 + .45, f.y0 - .42, .95], [f.x1 - .45, f.y0 - .42, .95]], { on: f }));
    pairs.push([[gap - 3.3, brow - 3.1, 1.25], [gap + 3.3, brow - 3.1, 1.25]]);
    for (const p of pairs) if (!p.on?.perch) for (const [x, y, d] of p) { m.at(x, y, d); m.box('bronze', -.3, -.24, -.3, .3, .24, .1, .06, { tint: 1.5 }); m.lamp(0, 0, .12, .34, .24, [.5, .3, .12], 1); }
    const arrows = [[gap, brow - 5.2, -1.6, 1], [h + 44.3, brow + 2.3, -1.7, 0], [L.head[i + 1] + 2.6, brow + 2.3, -1.7, 0], [L.head[i + 1] + 6.4, brow + 2.3, -1.7, 0]];
    for (const [x, y, d, up] of arrows) {
      m.at(x, y, d); m.plate('plate_dark', [[-1.15, -.85], [1.15, -.85], [1.3, -.7], [1.3, .7], [1.15, .85], [-1.15, .85], [-1.3, .7], [-1.3, -.7]], -.22, 0, .08, { tint: 1.5 });
      for (const [a, b] of [[-1.1, -.65], [1.1, -.65], [1.1, .65], [-1.1, .65]]) m.bolt(a, b, .02, .08);
      if (!up) for (const s of [-.8, .8]) m.box('bronze', s - .07, -2.3, -.2, s + .07, -.8, -.06, .03, { tint: 1.3 });
    }
    m.at(); this.add(m); return { gap, brow, pairs, arrows, k: 0 };
  }
  // After the last one it's up the right side, onto the ledge that comes out over the eye, and round the corner. The same lamps, the same boards.
  lastSigns() {
    const L = this.H.level, h = L.head[2], gap = h + 39.5, brow = HEAD.crown, m = this.H.batch();
    const pairs = L.floors.filter(f => !f.gate && f.x0 > h + 31 && f.x1 < h + 46.5 && f.y0 > HEAD.brow2 + 3 && f.y0 < brow - 2).sort((a, b) => a.y0 - b.y0).map(f => [[f.x0 + .45, f.y0 - .42, .95], [f.x1 - .45, f.y0 - .42, .95]]);
    for (const p of pairs) for (const [x, y, d] of p) { m.at(x, y, d); m.box('bronze', -.3, -.24, -.3, .3, .24, .1, .06, { tint: 1.5 }); m.lamp(0, 0, .12, .34, .24, [.5, .3, .12], 1); }
    const arrows = [[gap, HEAD.brow2 + 3.1, -1.5, 1], [gap, HEAD.brow2 + 11.6, -1.5, 1], [gap, HEAD.brow2 + 20.1, -1.5, 1]];
    for (const [x, y, d] of arrows) { m.at(x, y, d); m.plate('plate_dark', [[-1.15, -.85], [1.15, -.85], [1.3, -.7], [1.3, .7], [1.15, .85], [-1.15, .85], [-1.3, .7], [-1.3, -.7]], -.22, 0, .08, { tint: 1.5 }); for (const [a, b] of [[-1.1, -.65], [1.1, -.65], [1.1, .65], [-1.1, .65]]) m.bolt(a, b, .02, .08); }
    m.at(); this.add(m); return { gap, brow, pairs, arrows, k: 0, last: true };
  }
  // The picture goes up once, wide enough for RIG and the first ledge, and again when he's still down there.
  guide(run, F, dt, cam) {
    const on = run.flags.still && F?.way && run.p.y < HEAD.crown - 2; if (on && this.shown === undefined) { this.shown = 0; this.glance = 4.6; } if (!on) { if (!run.flags.still) this.shown = undefined; this.glance = 0; }
    if (this.glance > 0) { this.glance -= dt; this.shown = Math.min(1, this.shown + dt / .9); } else if (this.shown > 0) this.shown = Math.max(0, this.shown - dt / 1.2);
    if (this.shown > 0) { const k = smooth(0, 1, this.shown); cam.hold = this.held = { x: run.level.head[2] + 37, y: HEAD.crown - 9, k: .65 * k, view: lerp(17, 34, k) }; } else if (this.held) { if (cam.hold === this.held) cam.hold = null; this.held = null; }
  }
  lead(run, w, on, t, dt, D, fx) {
    w.k = damp(w.k, on ? 1 : 0, on ? 5 : 2, dt); if (w.k < .02 || Math.abs(run.p.x - w.gap) > 70) return;
    const { gap, brow, k } = w, run3 = n => Math.max(0, Math.sin(t * 4.4 - n * .8)) ** 3;   // the light runs upward
    w.pairs.forEach((p, n) => { if (p.on && run.T.floors.find(f => f.perch && f.x0 === p.on.x0 && f.y0 === p.on.y0)?.live === false) return; const a = k * (.5 + .9 * run3(n));   // no lamp where the landing has just gone
      for (const [x, y, d] of p) { D.sprite(GLOW, x, y, 1.7, LAMP, a * .55, d + .3); D.beam(x - .17, y, x + .17, y, .13, LAMP, a, d + .16); } });
    w.arrows.forEach(([x, y, d, up], n) => { // flat on their boards, so a corner close by can't fold them
      const s = this.H.path.span(x), e = x - s.x, at = (u, v, o) => { const l = e + (up ? v : u), z = d + .12; o.x = s.px + l * s.c + z * s.s; o.y = y + (up ? u : v); o.z = s.pz - l * s.s + z * s.c; return o; };
      for (let j = 0; j < 2; j++) { const a = k * (.45 + .9 * run3(w.pairs.length + n + j * .5)), c = (j - .5) * .62; for (const g of [-1, 1]) D.worldStreak(at(c - .22, g * .55, P0), at(c + .3, 0, P1), .13, .13, LAMP, a, BEAM); }
      D.world(GLOW, at(0, 0, P0), 2.4, LAMP, k * .16);
    });
    if (w.last) return;
    // Daylight through the gap, down onto the landing under it.
    const f = k * (.9 + .1 * Math.sin(t * 1.7));
    for (let j = 0; j < 5; j++) { const o = (j - 2) * 1.05; D.beam(gap + o + .6, brow + 5, gap + o * 1.25 - 1.6, brow - 7.2, 1.5, SUN, f * (.085 - .015 * Math.abs(j - 2)), -.9, 1); D.beam(gap + o + .6, brow + 5, gap + o * 1.8 - 4, brow - 19, 1.9, SUN, f * .03, -1.2, 1); }
    D.sprite(GLOW, gap, brow - .5, 6.5, SUN, f * .16, -1.4); D.sprite(GLOW, gap - 1.4, brow - 6.8, 4.5, SUN, f * .14, -.4);
    if (Math.random() < .25) fx.puff(fx.at(gap + rnd(-2.6, 2.6), brow + rnd(-6, 2), rnd(-1.5, .6)), fx.dir(gap, rnd(-.2, .2), rnd(-.7, -.2), 0), [1, .86, .62], 2.4, .05, .4, .5);
  }

  // The path to the ear. The sim lifts each ledge; here it comes out of the wall, with the light catching its edge on the way.
  way(run, F, D, fx) {
    this.steps ||= this.H.movers.filter(q => q.o.gate === 'gate3');
    for (const s of this.steps) {
      const q = F?.way?.find(w => w.f.id === s.o.id), k = q && !q.home ? 1 - q.out : 0, a = this.H.path.span((s.o.x0 + s.o.x1) / 2);
      for (const c of s.g.children) c.position.set(-a.s * k * WALL, 0, -a.c * k * WALL);
      if (!q || q.home || q.t < 0) continue;
      const f = q.f, y = f.y0 + f.py, lit = q.out * (1 - smooth(2, 2.8, q.t)), xs = [f.x0, ...this.H.path.corners.map(c => c.x).filter(x => x > f.x0 && x < f.x1), f.x1];
      for (let i = 1; i < xs.length; i++) { D.beam(xs[i - 1], y + .02, xs[i], y + .02, .4, DUSK, lit * .16, .9 - k * WALL); D.beam(xs[i - 1], y + .02, xs[i], y + .02, .05, DUSK, lit * .55, 1 - k * WALL); }
      if (Math.random() < .3) fx.smoke(rnd(f.x0, f.x1), y - .9, 1, [.55, .5, .44], .8, { w: .35, op: .35, life: 1.1, vy: -2, d: -2 });
    }
  }

  update(run, t, dt, cam) {
    const b = run.boss?.k === 'face' ? run.boss : null, F = run.face, V = this.H.view, D = V.draw, fx = V.fx, p = run.p;
    this.eyes.forEach((e, i) => this.act(run, e, i === 2 && run.flags.still ? this.calm(run, e, t) : F?.eyes[i] || ASLEEP, b, F, t, dt));
    for (const q of this.gates) this.lift(run, q, dt, fx, cam);
    this.rails.forEach((q, i) => { q.k = damp(q.k, b && b.stage === i + 1 && b.st !== 'shut' ? 1 : 0, 9, dt); q.g.visible = q.k > .02; q.g.position.y = q.y - 2.3 * (1 - q.k); });
    this.ways.forEach((w, i) => this.lead(run, w, i === 2 ? run.flags.still && run.p.y < HEAD.crown + 2 && run.p.x < run.level.head[3] + 6 : F && F.stage === i + 1 && F.opened, t, dt, D, fx)); this.guide(run, F, dt, cam);
    const j = F && run.boss ? F.jaw.k : 0; this.teeth.g.position.y = this.teeth.y - j * 3.35 + .06 * Math.sin(t * 1.1) + (F?.jaw.st === 'warn' ? Math.sin(t * 60) * .07 : 0);
    if (F?.jaw.st === 'warn' && run.boss) { // the bite, told in the colour of every blow: a band as wide as it hits, closing
      const k = clamp(F.jaw.t / .78, 0, 1), a = (.35 + .6 * k) * (.75 + .25 * Math.sin(t * PULSE)), c = [2.6, .74, .07], x0 = run.level.head[0] + 15, x1 = x0 + 14, lo = HEAD.lip + 1.9, hi = lerp(HEAD.lip + 5.2, HEAD.lip + 2.5, k * k);
      D.beam(x0, (lo + hi) / 2, x1, (lo + hi) / 2, (hi - lo) / 2, c, a * .16, 1.2, 1); for (const y of [lo, hi]) { D.beam(x0, y, x1, y, .4, c, a * .3, 1.25, 1); D.beam(x0, y, x1, y, .09, c, a * 1.3, 1.3, 1); }
    }
    { const k = saying(V.t) || 0; this.word = damp(this.word || 0, k, 10, dt); this.ember.value = 1.25 + .2 * Math.sin(t * 1.5) + .7 * this.word; }
    this.way(run, F, D, fx);
    for (const q of this.falls) { q.t += dt; q.v.y -= 26 * dt; q.g.position.addScaledVector(q.v, dt); q.g.rotation.x += q.w[0] * dt; q.g.rotation.z += q.w[1] * dt; if (q.t > 2.4) q.g.visible = false; }
    this.falls = this.falls.filter(q => q.g.visible);
    this.scars = this.scars.filter(s => (s.t += dt) < .9); for (const s of this.scars) { const a = (1 - s.t / .9) ** 2; D.beam(s.x0, s.y0, s.x1, s.y1, .13, [2.4 * a + .3, .7 * a, .12 * a], .8 * a, -1.6); }
    this.pose(run, F, b, t, dt, D, fx);
    if (!b) { if (this.dry < 4 || this.wet?.length) { this.dry++; this.wet = null; for (const l of [this.water, this.beads, this.steam]) for (const w of l) w.visible = this.dry < 4; } return; }   // drawn once behind the level card, empty, so the first tear doesn't have to build its shader
    // The stare.
    const m = b.beam, e = b.eyes[b.stage - 1], last = b.stage === 3;
    if (m && b.st === 'gazeWarn') {
      const k = Math.min(1, b.stT / .95), c = Math.cos(m.a), s = Math.sin(m.a), x = e.x + e.gx * 4.9, y = e.y + e.gy * 4.9;
      D.beam(x, y, x + c * 34 * k, y + s * 34 * k, .06 + .07 * k, FIRE, .3 + .5 * k * (.6 + .4 * Math.sin(t * PULSE)), 0, 1); D.glow(x, y, 1 + 1.4 * k, [2, .7, .15], .25 + .4 * k, -.6);
      for (let i = 0; i < 2; i++) { const a = rnd(0, 6.28), r = rnd(5, 9) * (1 - k * .4); D.streak(x + Math.cos(a) * r, y + Math.sin(a) * r, x + Math.cos(a) * r * .5, y + Math.sin(a) * r * .5, .02, .06, FIRE, .7 * k, -.4); }
    } else if (m && b.st === 'gaze') {
      const w = .95 + .04 * Math.sin(t * 70);
      D.beam(m.x, m.y, m.hx, m.hy, 1.6 * w, [1.5, .36, .04], .5, 0, 1); D.beam(m.x, m.y, m.hx, m.hy, .7 * w, [2.2, .6, .06], 1, .1, 1); D.beam(m.x, m.y, m.hx, m.hy, .16, [2.4, 1.3, .3], .8, .2, 1);
      D.glow(m.x, m.y, 5.5, [2.2, .8, .2], .8, -.4); D.sprite(STAR, m.hx, m.hy, 2.6 + .5 * Math.sin(t * 90), [3, 1.4, .4], .9, .5, t * 9);
      fx.burst(m.hx, m.hy, 3, FIRE, 15, { a: m.a + Math.PI, arc: 1.2, life: .3 }); if (Math.random() < .5) fx.smoke(m.hx, m.hy, 1, [.12, .1, .1], 2, { w: .5, op: .5, vy: 2 });
      fx.light(fx.at(m.hx, m.hy, 1), FIRE, 60, 15, .06);
    }
    // Clamps say where to shoot. So does an open eye.
    // Until somebody has touched one they call: every seven seconds, and much sooner for someone who shoots and hits nothing that matters.
    if (b.stage === 1 && b.t > .6 && b.eyes[0].clamps.every(Boolean) && t - (this.lampHit ?? -9) > 5) {
      this.vain = Math.max(0, (this.vain || 0) + (run.gun.firing ? dt : -dt * .5)); this.call = this.call === undefined ? 0 : this.call + dt; if (this.call > (this.vain > 1.2 ? 2.4 : 7)) this.call = 0;
    } else { this.call = undefined; this.vain = 0; }
    for (const f of b.parts) {
      if (f.dead || f.ghost) continue;
      const x = f.x, y = f.y + f.r, hot = f.flash > 0 ? 2.2 : 1, pulse = .75 + .25 * Math.sin(t * 6 + f.id);
      if (f.clamp !== undefined) {
        // A shot into the eye while they still hold it: they light up, they're first. And one that stands in the line of its stare shakes.
        if (f.flash > 0 && !(f.sear > 0)) this.lampHit = t; const ask = t - (this.lampHit ?? -9) < .6 ? 0 : clamp((e.stung || 0) * 2, 0, 1), dx = x - (e.x + e.gx * 4.9), dy = y - (e.y + e.gy * 4.9), doom = m && Math.abs(angDiff(m.a0, Math.atan2(dy, dx))) < m.arc + .1 && (b.st === 'gazeWarn' || b.st === 'gaze') ? 1 : 0, near = doom * clamp(1 - Math.abs(angDiff(m?.a ?? 0, Math.atan2(dy, dx))) / .8, 0, 1), eyed = clamp((f.eyed || 0) * 3, 0, 1), j = doom * .14 + near * .2, X = x + rnd(-j, j), Y = y + rnd(-j, j);
        D.glow(X, Y, 1.9 + 1.4 * ask + .8 * doom + 2.6 * near + 1.2 * eyed, doom ? FIRE : AMBER, (.5 + .5 * ask + .4 * eyed) * pulse * hot, .4); D.sprite(RING, X, Y, 1.7 + .9 * near + .6 * eyed * Math.abs(Math.sin(t * PULSE / 2)) + .12 * Math.sin(t * 6) + .8 * ask * Math.abs(Math.sin(t * 9)), doom ? FIRE : AMBER, (.5 + .4 * ask + .3 * doom) * hot, .5, 0, .8);
        // As long as nobody has touched one, they flare up one after the other: when it wakes, and every few seconds. They aren't there for decoration.
        if (this.call !== undefined) { const u = (this.call - f.clamp * .3) / .8; if (u > 0 && u < 1) { D.sprite(RING, X, Y, 1.8 + 4.2 * u ** .6, AMBER, 1.2 * (1 - u), .5, 0, .8); D.glow(X, Y, 3.8, AMBER, 1.1 * (1 - u) ** 2, .45); } }
        // Shot at the eye too early: from where it bounced off, light runs to every lamp that still guards it.
        if (ask > 0) { const n = Math.hypot(dx, dy) || 1, u = 1 - ask; for (let i = 0; i < 3; i++) { const a = clamp(u * 1.5 - i * .12, 0, 1); D.streak(x - dx * (1 - a), y - dy * (1 - a), x - dx * (1 - a) - dx / n * 1.6, y - dy * (1 - a) - dy / n * 1.6, .16, .03, AMBER, ask, .6, 1); } }
        if (f.sear > 0) { fx.burst(x, y, 4, FIRE, 16, { life: .4 }); fx.smoke(x, y, 1, [.1, .08, .07], 2, { w: .6, op: .6, vy: 3 }); }
      }
      else if (last) this.leak(b, e, f, t, hot, D, fx); // no ring: you can see where to shoot, it's looking at you
      else if (e.lid < .5 && !f.hidden) D.sprite(RING, x, y, 3.2 + .15 * Math.sin(t * 5), AMBER, .26 * hot, .2, 0, .9);
    }
    // Breath. Few, dense puffs: twice as many thin ones look the same and cost the
    // graphics card nearly twice the area. So many a second, however fast the screen is.
    if (b.st === 'breathIn' || b.st === 'breathOut') {
      const w = b.breath, out = b.st === 'breathOut', low = HEAD.lip + 1.3, from = () => { const a = Math.random() < .5 ? rnd(-.1, .05) : Math.PI + rnd(-.05, .1), r = out ? rnd(1, 5) : rnd(10, 26); return { x: w.x + Math.cos(a) * r, y: Math.min(low + 1.2, Math.max(low - 1, lerp(w.y, low, Math.min(1, r / 6)) + Math.sin(a) * r)), c: Math.cos(a), s: Math.sin(a), v: out ? rnd(20, 34) * w.k : -rnd(12, 20) }; };
      for (this.gust = Math.min(12, (this.gust || 0) + (out ? 150 : 90) * dt); this.gust >= 1; this.gust--) {
        const q = from(); fx.puff(fx.at(q.x, q.y, rnd(-1.5, 1.5)), fx.dir(q.x, q.c * q.v, q.s * q.v, rnd(-1, 2)), out ? [.72, .56, .44] : [.56, .5, .45], out ? .95 : .6, out ? 1.5 : .8, 2.2, out ? .5 : .31);
      }
      // It pushes out to 32 metres, twice as far as the steam goes. Out there: thin lines of wind,
      // most of them in the draught that has hold of RIG, fewer the weaker the push, and none
      // where something stands in the way.
      if (out) for (this.draught = Math.min(6, (this.draught || 0) + 130 * w.k * dt); this.draught >= 1; this.draught--) {
        const dx = p.x - w.x, dy = p.y + 1 - w.y, d = Math.hypot(dx, dy), him = !b.sheltered && d < 32 && Math.random() < .75, a = him ? Math.atan2(dy, dx) + rnd(-.06, .06) : Math.random() < .5 ? 0 : Math.PI, r = him ? rnd(Math.max(6, d - 13), Math.min(28, d + 3)) : rnd(12, 27);
        const x = w.x + Math.cos(a) * r, y = him ? w.y + Math.sin(a) * r : low + rnd(-1, 1.2), k = 1.2 - r / 40; if (Math.random() > k || run.T.ray(w.x, w.y, x, y) || run.path.bendBetween(w.x, x)) continue;
        fx.spark(fx.at(x, y, rnd(-.6, 1)), fx.dir(x, Math.cos(a) * 80, Math.sin(a) * 80, 0), [1.7 * k, .7 * k, .2 * k], .17, .06 * k, 0, 2);
      }
      // Which floor it's going to sweep. Get off it.
      if (!out) { const k = smooth(0, .9, b.stT) * (.65 + .35 * Math.sin(t * PULSE)); for (const f of run.T.floors) if (f.live && Math.abs(f.y0 - HEAD.lip) < .3 && f.x1 > w.x - 26 && f.x0 < w.x + 26) D.beam(f.x0, f.y0 + .06, f.x1, f.y0 + .06, .16, FIRE, k, 1.2, 1); }
      if (dt > 0) for (let i = 0; i < (out ? 5 : 3); i++) {
        const q = from(), l = out ? 3.2 : 2; D.streak(q.x + q.c * l, q.y + q.s * l, q.x, q.y, .02, .07, [1.7, .7, .18], .35, rnd(-1, 1), 1);
        if (out && Math.random() < 36 * dt) fx.ember(fx.at(w.x, w.y, 0), fx.dir(w.x, q.c * q.v * 1.4, q.s * q.v * 1.4, 0), FIRE, .8, .07);
      }
    }
    // A landing about to give way says so: its edge glows, more and more, and crumbs fall.
    for (const f of this.perches ||= run.T.floors.filter(f => f.perch)) if (f.live && f.loose < 60 && f.wear > f.loose - 1.6) {
      const k = clamp((f.wear - f.loose + 1.6) / 1.6, 0, 1), a = (.3 + .7 * k) * (.6 + .4 * Math.sin(t * PULSE));
      D.beam(f.x0, f.y0 + .04, f.x1, f.y0 + .04, .5, [2.6, .74, .07], a * .35, 1.2, 1); D.beam(f.x0, f.y0 + .04, f.x1, f.y0 + .04, .1, [2.6, .74, .07], a * 1.2, 1.25, 1);
      if (Math.random() < 26 * dt * k) fx.chunks(rnd(f.x0, f.x1), f.y0 - .3, 1, 3, .16);
    }
    this.weep(run, b, t, dt, D, fx);
  }
  // Its tears are water, and each one comes from somewhere: over the rim of the eye, or out of a duct in the brow. It swells there,
  // hangs and trembles while the deck under it glows orange, lets go with a round head, breaks on every ledge in its way,
  // and thins out to nothing behind. In front of the second eye it rises again as steam, and that carries you.
  weep(run, b, t, dt, D, fx) {
    let n = 0, m = 0, l = 0; const W = this.water, S = this.beads, Z = this.steam, put = (o, x, y, d) => { o.visible = true; this.H.path.at(x, y, d, o.position); o.rotation.y = this.H.path.heading(x); };
    const pour = (x, top, low, w, k, d = .35, cut = 0, head = 0) => { const o = W[n++]; if (!o || top - low < .1) return; put(o, x, (top + low) / 2, d); o.scale.set(w, top - low, 1); const u = o.material.uniforms; u.k.value = k; u.size.value.set(w, top - low); u.at.value = x; u.cut.value = cut; u.head.value = head; };
    const hang = (x, y, r, tall, taper, k = 1) => { const o = S[m++]; if (!o || r < .03) return; put(o, x, y, .55); o.scale.set(r, r * tall, r); o.material.uniforms.taper.value = taper; o.material.uniforms.k.value = k; };
    const decks = (x, y0, y1) => run.T.floors.filter(f => f.live && f.x0 < x + .8 && f.x1 > x - .8 && f.y0 <= y1 && f.y0 >= y0 - .3), WET = this.wet ||= [];
    if (b.stage < 3 && b.st !== 'shut') if (b.stage === 1) D.beam(b.eyes[0].x - 21, HEAD.brow1 - 2.95, b.eyes[0].x + 20, HEAD.brow1 - 2.95, .1, TEAR, .3, .5, 1);
    if (b.stage < 3 && b.st !== 'shut') for (const d of DUCTS) if (Math.abs(d) > 9) D.glow(b.eyes[b.stage - 1].x + d, (b.stage === 1 ? HEAD.brow1 : HEAD.brow2) - 3.7, 1.5, TEAR, .16 + .05 * Math.sin(t * 2 + d), .5);   // wet, always: you can see where the next one may come from
    const e = b.eyes[b.stage - 1], from = q => (q.y1 < e.y && !q.top ? 4.6 : 0);   // under the eye it runs down from the lid and over the rim first
    for (const q of b.tears) {
      if (from(q) && q.t < 0) pour(q.x, q.y1 + from(q) * smooth(0, .3, 1 + q.t), q.y1 - .5, .3 + .5 * clamp(1 + q.t, 0, 1), .9, .3, 1, 1);
      if (q.t < 0) {
        const k = clamp(1 + q.t, 0, 1), full = smooth(0, .75, k), go = smooth(.82, 1, k), shy = Math.sin(t * 41 + q.x) * .07 * smooth(.35, .9, k), rad = .18 + .86 * full, sill = from(q) ? 0 : .4;   // out of the brow it comes from under the girder, not in front of it
        hang(q.x + shy, q.y1 - sill - rad * (.35 + .55 * full + .7 * go), rad * (1 - .14 * go), 1 + .16 * full + .42 * go, .25 + .6 * full);
        pour(q.x, q.y1, lerp(q.y1, q.y0, smooth(.1, .8, k)), .16, .55, .2, 0, 1); D.glow(q.x, q.y1 - rad, 1 + 1.2 * k, TEAR, .1 + .14 * k, .2);
        for (const f of decks(q.x, q.y0, q.y1)) { const a = k * (.6 + .4 * Math.sin(t * PULSE)), x0 = Math.max(f.x0, q.x - 1.1), x1 = Math.min(f.x1, q.x + 1.1); D.beam(x0, f.y0 + .06, x1, f.y0 + .06, .16, FIRE, a, 1.2, 1); }
        continue;
      }
      const h = Math.max(q.y0, q.head - 3.2 * (1 - smooth(0, .25, q.t))), u = q.tail; if (!q.ran) { q.ran = true; WET.push({ x: q.x, y0: q.y0, y1: q.y1, t: 0, q }); } if (u <= h) continue;
      const lid = from(q); pour(q.x, lid ? Math.max(h + .2, q.y1 + lid - Math.max(0, q.t - q.on) * 50) : u, h, 2.5, 1, lid ? .35 : .12, 1, h > q.y0 + .05 ? 1 : 0);   // it always begins thin, under the lid or under the girder, and widens on its way down
      for (const f of decks(q.x, Math.max(h, q.y0), u)) { fx.burst(q.x + rnd(-.9, .9), f.y0 + .12, 2, TEAR, 10, { a: Math.PI / 2, arc: 1.5, life: .42, g: 34 }); if (Math.random() < 14 * dt) fx.smoke(q.x + rnd(-1, 1), f.y0 + .4, 1, [.55, .74, .78], 2.2, { w: .7, op: .28, vy: 1 }); }
    }
    for (const q of b.spray || []) {
      const wait = q.t < 0, k = wait ? 0 : smooth(0, .2, q.t) * (1 - smooth(q.on - .4, q.on, q.t)), top = lerp(q.y0 + .5, q.y1 + 1.5, wait ? 0 : smooth(0, .32, q.t));
      if (Math.random() < (wait ? 40 : 16) * dt) fx.smoke(q.x + rnd(-1, 1) * q.half, q.y0 + .3, 1, [.8, .86, .88], 2.4, { w: .8, op: .4, vy: wait ? 2 : 7 });
      const o = Z[l++]; if (!o || k <= 0) continue; put(o, q.x, (q.y0 + top) / 2, -.35); o.scale.set(q.half * 2.1, top - q.y0, 1); const u = o.material.uniforms; u.k.value = k; u.at.value = q.x; u.size.value.set(q.half * 2.1, top - q.y0);
      if (Math.random() < 30 * dt) { const x = q.x + rnd(-.8, .8) * q.half, y = q.y0 + rnd(0, .8) * (top - q.y0); fx.puff(fx.at(x, y, rnd(-1, .3)), fx.dir(x, 0, 19, 0), [.78, .85, .87], .5, .8, 1.7, .2); }
    }
    for (const q of WET) { if (q.q.t < q.q.on) continue; q.t += dt; const k = 1 - q.t / 3; if (k > 0) { pour(q.x, lerp(q.y1 + (from(q.q) || .4), q.y0, (1 - k) ** 1.6), q.y0, .22 + .3 * k, .75 * k, .1, 1, 0); if (Math.random() < 5 * dt * k) fx.burst(q.x, q.y0 + .1, 2, TEAR, 4, { a: Math.PI / 2, arc: 1, life: .25, g: 30 }); } }
    this.wet = WET.filter(q => q.t < 3); for (; n < W.length; n++) W[n].visible = false; for (; m < S.length; m++) S[m].visible = false; for (; l < Z.length; l++) Z[l].visible = false;
  }
  // What runs down from under the lid.
  leak(b, e, f, t, hot, D, fx) {
    const h = b.hand, x = f.x, y = f.y + f.r;
    if (hot > 1 && h.part + 1 - h.cov > .5) D.glow(x, y, 2.6, [2.4, 1.5, .8], .16, -4);
    for (let i = 0; i < 5; i++) { const X = e.x + [-6.4, -3.7, .6, 4.1, 6.9][i], top = e.y - Math.sqrt(R * R - (X - e.x) ** 2) + 1.2, k = (t * (.5 + i * .07) + i * .37) % 1, Y = top - k * k * 7; D.streak(X, Y + .7 + k, X, Y, .02, .09, TEAR, .5 * (1 - k), -2); }
  }
  // It has stopped being afraid of you. It watches you go by.
  calm(run, e, t) {
    const p = run.p, C = this.still ||= { lid: .14, gx: 0, gy: -.4, pupil: .95, clamps: [], shake: 0, flinch: 0, t }, u = t - C.t, down = p.y < HEAD.brow2 + 4, away = down && u > 1.4 && (u % 5.2 < 4.1 || u < 6);
    const X = away ? run.level.head[2] + 38 : p.x, Y = away ? HEAD.crown + 1 : p.y + 1, dx = X - e.x, dy = Y - e.y, l = Math.min(1, Math.hypot(dx, dy) / 13) / (Math.hypot(dx, dy) || 1);
    C.gx += (dx * l - C.gx) * .06; C.gy += (dy * l - C.gy) * .06; C.pupil += (.42 - C.pupil) * .02; C.lid = run.flags.face === 'spared' ? 1 : .14 + .8 * Math.max(0, Math.sin(t * .9) - .985) / .015; return C;
  }
  // Eyes: what makes it a someone.
  act(run, e, s, b, F, t, dt) {
    const fear = F?.fear || 0, live = b && b.stage - 1 === e.i;
    e.wait -= dt; if (e.wait < 0 && s.lid < .4) { e.blink = 1; e.wait = rnd(1.6, 5) * (1 - fear * .5); } e.blink = Math.max(0, e.blink - dt * 5);
    const sh = s.shake > 0 ? s.shake : 0, jx = Math.sin(t * 71) * sh * .25, jy = Math.sin(t * 83 + 1) * sh * .2;
    e.lid = damp(e.lid, Math.max(s.lid, Math.sin(Math.min(1, e.blink) * Math.PI) * .9 * (live && (b.st.startsWith('gaze') || b.hand.open) ? 0 : 1)), 30, dt);
    const tight = s.lid > .9 && fear > .5 && b?.st !== 'shut' ? .1 : 0, open = 1 - e.lid;
    const droop = e.i === 2 ? .24 : 0; e.up.rotation.x = lerp(.22 + tight, -1.06 - fear * .12 + droop + .02 * Math.sin(t * 2.1), open); e.dn.rotation.x = lerp(-.2 - tight, .74 + fear * .08, open * (1 - .6 * (s.brim || 0)));
    // Brows up at the inner corners: that's fear, in anything with a face.
    e.tilt = damp(e.tilt, (e.i ? 1 : -1) * (.05 + fear * .16), 3, dt); e.up.rotation.z = e.tilt; e.dn.rotation.z = -e.tilt * .3;
    e.ball.rotation.set(-s.gy * .48 + jy * .1, s.gx * .48 + jx * .1, 0);
    e.u.pupil.value = damp(e.u.pupil.value, .1 + s.pupil * .34, 12, dt); e.u.heat.value = damp(e.u.heat.value, live && b.st === 'gaze' ? 1 : live && b.st === 'gazeWarn' ? .45 * Math.min(1, b.stT) : live && e.i === 2 && b.st !== 'still' ? .13 : 0, 9, dt);
    e.plates.forEach((q, i) => {
      if (q.on && !s.clamps[i]) { q.on = false; const n = new THREE.Vector3(Math.sin(e.g.rotation.y), 0, Math.cos(e.g.rotation.y)); this.falls.push({ g: q.g, t: 0, v: new THREE.Vector3(0, 6, 9).addScaledVector(new THREE.Vector3(q.cx, 0, 0), .5), w: [rnd(-1.4, 1.4), -Math.sign(q.cx || 1) * rnd(.4, 1.3)] }); void n; }
      else if (!q.on && s.clamps[i]) { q.on = true; q.g.visible = true; q.g.position.set(0, 0, 0); q.g.rotation.set(0, 0, 0); this.falls = this.falls.filter(z => z.g !== q.g); }
      if (q.on) q.g.position.set(jx * .5, jy * .5, 0);
    });
  }
  pose(run, F, b, t, dt, D, fx) {
    const H = this.hand, h = F?.hand, g = H.g, on = h && (h.st || F.st === 'still' || (run.flags.still && H.bye < 9)); g.visible = !!on; if (!on) { H.bye = 0; H.in = 0; H.d = null; return; }
    const cov = h.cov || 0, gap = h.part || 0, over = h.st === 'cover';
    const side = h.side && h.st !== 'stop', W = h.W || 1; let x = h.px ?? h.x, y = h.py ?? h.y0, d = 1.1, curl = .16, open = 0, back = 0;
    if (h.st === 'warn') { const k = clamp(h.t / W, 0, 1); back = h.again || h.near ? 0 : 1 - smooth(0, .45, k); curl = lerp(.05, .5, smooth(.55, 1, k)); const j = .1 + .16 * k; x += Math.sin(t * 47) * j; y += Math.sin(t * 53) * j + 1.4 * smooth(.6, 1, k); }
    else if (h.st === 'rake') curl = .3; else if (h.st === 'dug') { curl = .36; y += Math.sin(t * 37) * .05; }
    else if (h.st === 'back') back = 1 - h.k;
    else if (h.st === 'press') { const k = smooth(.5, 1.8, h.t); curl = lerp(.12, .3, k); x += Math.sin(t * 39) * .05 * k; }
    else if (over) { curl = .16 + .16 * cov * (1 - gap); const j = .05 + .07 * (F.fear || 0) * cov; x += Math.sin(t * 43) * j; y += Math.sin(t * 51) * j; }
    // Between RIG and the eye when it's covering, in front of RIG when it isn't.
    d = H.d = H.d == null ? (over ? -3 : 1.1) : damp(H.d, over ? lerp(-1.4, -3, cov) : F.st === 'still' || run.flags.still ? -1.6 : h.st === 'dug' || h.st === 'back' ? -2.2 : 1.1, over ? 9 : 7, dt);   // it strikes where he walks; stuck, it leans on the wall behind him, and he passes in front
    if (F.st === 'still' || run.flags.still) { // it stops, opens, and goes away
      if (run.flags.face === 'spared') { H.bye = Math.min(8, H.bye + dt); const k = H.bye, E = run.level.head[2] + HEAD.eye3[0], a = smooth(.3, 3.4, k), c = smooth(2.6, 5.2, k); x = lerp(x, E - 15.5, a) + Math.sin(t * 1.1) * .06; y = lerp(y, HEAD.brow2 + 6.5, a) - 5.2 * c; curl = lerp(.16, .52, c); open = .35 * (1 - c); d = lerp(d, -1.7, a); }
      else { H.bye += dt; const k = H.bye; x += Math.sin(t * 41) * .14 * (1 - smooth(0, 1.6, k)); open = smooth(1.1, 3, k); curl = .32 * (1 - open); y += 2.2 * smooth(.6, 3, k) + 44 * smooth(3.2, 8.6, k) ** 1.5; d += 1.5 * open; x += -9 * smooth(2.4, 6, k) * (run.p.x > x ? 1 : -1); }
    }
    const s = this.H.path.at(clamp(x, 1, run.path.length - 1), y, d, g.position), hd = this.H.path.heading(x);
    H.rz = b?.stage === 3 ? damp(H.rz || 0, side ? h.dir * Math.PI / 2 : 0, 13, dt) : side ? h.dir * Math.PI / 2 : 0; g.rotation.set(0, hd, H.rz, 'YXZ'); g.position.y += side ? 0 : back * 24;
    H.inner ||= g.children.slice(); void s;
    const stab = !side && h.on && (h.st === 'warn' || h.st === 'rake' || h.st === 'dug');
    H.f.concat(H.thumb).forEach((f, i) => { const c = curl + .05 * Math.sin(t * 9 + i) * (1 - open); if (f.at !== undefined) f.tuck = damp(f.tuck, stab && !h.on.includes(f.at) ? 1 : 0, 8, dt); const tuck = f.tuck || 0; if (H.own) { if (f.out) { const gap = Math.max(h.part || 0, open);
      if (over && !open) { // it peeks through one gap at a time: the fingers left of it go left, the others right
        const all = H.f, lo = H.zlo ??= Math.min(...all.map(q => q.z0)), hi = H.zhi ??= Math.max(...all.map(q => q.z0)), step = (hi - lo) / 3, away = clamp((f.z0 - ((lo + hi) / 2 - (h.slotx || 0) * step)) / (step * .5), -1, 1);
        f.a.rotation.y = f.y0 - away * gap * .13; f.a.position.z = f.z0 + away * gap * 1.25 - f.out * cov * (1 - gap) * (f.inner ? .25 : .7);
        f.a.rotation.z = c * .5; f.b.rotation.z = -c * 1.1; f.c.rotation.z = -c * 1.0; return; }
      const s = gap * (f.inner ? .17 : .2), z = gap * (f.inner ? 1.5 : 1.7) - cov * (1 - gap) * (f.inner ? .25 : .7); f.a.rotation.y = f.y0 - f.out * s; f.a.position.z = f.z0 + f.out * z; } f.a.rotation.z = c * .5 - open * .12 + tuck * .45; f.b.rotation.z = -c * 1.1 + open * .05 - tuck * 1.75; f.c.rotation.z = -c * 1.0 + open * .1 - tuck * 1.3; return; } f.a.rotation.x = -c * .55 + open * .1; f.b.rotation.x = c * 1.3 - open * .05; f.c.rotation.x = c * 1.2 - open * .12; });
    if (h.st === 'press' && !h.fell) for (const f of h.ls) { // which ledges are going, and how soon
      const k = clamp(h.t / 1.8, 0, 1), a = (.25 + .6 * k) * (.7 + .3 * Math.sin(t * PULSE));
      D.beam(f.x0, f.y0 + .04, f.x1, f.y0 + .04, .5, [2.6, .74, .07], a * .3, .8, 1); D.beam(f.x0, f.y0 + .04, f.x1, f.y0 + .04, .09, [2.6, .74, .07], a, .9, 1);
      if (Math.random() < .5) fx.smoke(rnd(f.x0, f.x1), f.y0 - .5, 1, [.5, .46, .42], 1.2, { w: .35, op: .4, life: .7, vy: -2 });
    }
    if (h.st === 'warn') { // where the claws will go
      const k = clamp(h.t / W, 0, 1), a = .16 + .5 * k * (.6 + .4 * Math.sin(t * PULSE)), c = [2.6, .74, .07];
      if (side) { D.beam(h.xa, h.sy, lerp(h.xa, h.xb, k), h.sy, .9, c, a * .3, .1, 1); D.beam(h.xa, h.sy, lerp(h.xa, h.xb, k), h.sy, .09, c, a * 1.3, .3, 1); }
      else for (const q of h.on.map(i => FINGERS[i])) { D.beam(h.x + q, h.y0, h.x + q, lerp(h.y0, h.y1, k), 1.2, c, a * .3, 1.2, 1); D.beam(h.x + q, h.y0, h.x + q, lerp(h.y0, h.y1, k), .1, c, a * 1.4, 1.25, 1); if (b.stage === 3) { const y = h.y1 + .34, w = .25 + .5 * k; D.beam(h.x + q - w, y, h.x + q + w, y, .16, c, .4 + a, 1.2, 1); } }
    }
    if (h.st === 'rake') for (const q of side ? [0] : h.on.map(i => FINGERS[i])) { const X = h.px + (side ? 0 : q); fx.burst(X, h.py, 3, FIRE, 14, { a: side ? (h.dir > 0 ? Math.PI : 0) : Math.PI / 2, arc: .7, life: .4 }); D.sprite(STAR, X, h.py, 1.6, FIRE, .8, .5, t * 7); }
  }
}
// Cold light along the edges of a thing, from the sky behind it.
function dawn(src) {
  const m = src.clone(); surface(m, src.roughnessMap != null); const base = m.onBeforeCompile;
  m.onBeforeCompile = s => { base(s); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `{ float e = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 2.2); vec3 wn = inverseTransformDirection(normal, viewMatrix);
    outgoingLight = outgoingLight * 1.12 + vec3(.42, .72, .86) * e * (.35 + .65 * clamp(wn.y + .35, 0., 1.)) * 1.15; }
    #include <opaque_fragment>`); };
  m.customProgramCacheKey = () => 'dawn' + (src.roughnessMap ? 1 : 0); return m;
}
function hang(m, x, d, w, dep, h, tint = 1) {
  const prof = [[.86, 0], [.92, .14], [1, .34], [1, .66], [.94, .86], [.78, .97], [.4, 1.01], [0, 1.01]], N = 18;
  m.at(x, 0, d); m.grid('enamel', prof.map(([k, t]) => Array.from({ length: N + 1 }, (_, j) => { const a = j / N * 6.2832, c = Math.cos(a), q = Math.sin(a), X = Math.sign(c) * Math.abs(c) ** .62, Z = Math.sign(q) * Math.abs(q) ** .62; return [X * w * .5 * k, -h * t, Z * dep * .5 * k]; })), { wrap: true, hue: PALE, shade: i => lerp(.45, 1.12, prof[i][1]) * tint, uv: (i, j) => [j / N * 2 + x * .37, .03 + prof[i][1] * .94] });
}

// A drop that hangs: round below, drawn out above. Dark in the middle, light caught all round it, the sky in its shoulder.
const BEAD = new THREE.SphereGeometry(1, 22, 16);
function bead() {
  return new THREE.Mesh(BEAD, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { k: { value: 0 }, taper: { value: 0 } }, vertexShader: `uniform float taper; varying vec3 N, V; varying float h;
    void main(){ vec3 q = position; h = q.y; float s = 1. - taper * smoothstep(-.1, 1., q.y) * .82; q.xz *= s; q.y += taper * .55 * smoothstep(0., 1., q.y); vec4 m = modelViewMatrix * vec4(q, 1.); N = normalize(normalMatrix * normal); V = normalize(-m.xyz); gl_Position = projectionMatrix * m; }`, fragmentShader: `varying vec3 N, V; varying float h; uniform float k;
    void main(){ vec3 n = normalize(N); float f = 1. - clamp(dot(n, V), 0., 1.); vec3 c = mix(vec3(.05, .24, .3), vec3(.42, .95, 1.05), pow(f, 1.8));
      c += vec3(2.2, 1.9, 1.5) * smoothstep(.93, .985, dot(n, normalize(vec3(-.45, .5, .74)))) + vec3(.35, .75, .8) * smoothstep(.35, 1., dot(n, normalize(vec3(.5, -.75, .3)))) * .7;
      gl_FragColor = vec4(c, k * (.72 + .28 * f)); }` }));
}
// Steam that carries: soft at the edges, thick at the foot, and crests running up it so you see which way it goes.
function steam() {
  return new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: U.time, k: { value: 0 }, at: { value: 0 }, size: { value: new THREE.Vector2(1, 1) } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec2 v; uniform float t, k, at; uniform vec2 size;
    float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1., 1.)), f.x), f.y); }
    void main(){ float x = v.x * 2. - 1., y = v.y * size.y, q = t * 17.; float a = n(vec2(x * 1.6 + at, y * .42 - q * .42)) * .55 + n(vec2(x * 3.7 - at, y * .9 - q * .9)) * .3 + n(vec2(x * 8., y * 2. - q * 2.)) * .15;
      float edge = 1. - smoothstep(.45 + .4 * a, .7 + .3 * a, abs(x)), foot = mix(.62, 1., smoothstep(9., 0., y)), end = smoothstep(0., 5., size.y - y);
      float c = fract((y + x * x * 1.7 - q) / 4.6), crest = smoothstep(.0, .06, c) * (1. - smoothstep(.06, .34, c)) * (1. - smoothstep(.3, .75, abs(x)));
      vec3 col = mix(vec3(.5, .62, .66), vec3(.95, 1.02, 1.04), a) + vec3(.5, .52, .5) * crest;
      gl_FragColor = vec4(col, k * edge * foot * end * (.16 + .5 * a * a + .34 * crest)); }` }));
}
// Falling water, seen against the light: dark in the middle, bright where it's thin, with the evening sky running over it.
function water() {
  return new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: U.time, k: { value: 0 }, at: { value: 0 }, size: { value: new THREE.Vector2(1, 1) }, cut: { value: 0 }, head: { value: 0 } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec2 v; uniform float t, k, at, cut, head; uniform vec2 size;
    float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1., 1.)), f.x), f.y); }
    float body(vec2 p){ return n(vec2(p.x * 2.1 + at, p.y * .32 + t * 7.)) * .6 + n(vec2(p.x * 5.3 - at, p.y * .5 + t * 11.)) * .4; }
    void main(){ float x = v.x * 2. - 1.; vec2 p = vec2(v.x * size.x, v.y * size.y); float b = body(p), e = .012 + size.x * .03, dx = body(p + vec2(e, 0.)) - b, up = size.y - p.y, r = size.x * .42, w = (.66 + .16 * n(vec2(at, p.y * .7 + t * 9.))) * mix(1. + .38 * smoothstep(1.7, 0., up), pow(clamp(up / 6., 0., 1.), .6), cut) * mix(1., sqrt(max(0., 1. - pow(1. - min(p.y / r, 1.), 2.))), head) + .0001, a = 1. - smoothstep(w * .74, w, abs(x));
      float thin = smoothstep(.35, .95, abs(x) / w), glint = smoothstep(.10, .26, dx) , cord = smoothstep(.62, .8, b);
      vec3 c = mix(vec3(.03, .17, .22), vec3(.16, .52, .6), thin * .7 + cord * .45); c += vec3(1.5, 1.15, .8) * glint + vec3(.5, 1.1, 1.2) * smoothstep(.1, .24, -dx) * .8 + vec3(.6, .85, .9) * pow(thin, 3.) * .5;
      float foam = (1. - head) * smoothstep(1.6, 0., p.y) * smoothstep(.45, .7, b); c = mix(c, vec3(.75, .95, 1.), foam * .8);
      gl_FragColor = vec4(c, a * k * (.72 + .28 * max(max(thin, glint), foam))); }` }));
}
const DUSK = [1.5, 1.15, .7], WALL = 8, LAMP = [3, 1.75, .6], SUN = [1.7, 1.12, .5], P0 = {}, P1 = {};
const near = (run, x, y) => Math.hypot(x - run.p.x, y - run.p.y);
when('platePop', (v, e, run, fx, cam) => { fx.boom(e.x, e.y, 3.4, [2.6, 1.3, .4], { chunks: 22 }); fx.ring(fx.at(e.x, e.y, 1), 1, 8, [2.6, 1.3, .4], .45); cam.shake(.55, near(run, e.x, e.y)); cam.kick = 1; run.stop = Math.max(run.stop, .06); });
when('eyeSting', (v, e, run, fx, cam) => { fx.burst(e.x, e.y, 14, TEAR, 10, { life: .5, g: 24 }); fx.ring(fx.at(e.x, e.y, .6), .4, 2.6, TEAR, .22); cam.shake(.14); });
when('lampOwn', (v, e, run, fx, cam) => { fx.flash(fx.at(e.x, e.y, 1), 5, FIRE, .16); fx.burst(e.x, e.y, 46, FIRE, 20, { life: .8, g: 20 }); fx.light(fx.at(e.x, e.y, 3), FIRE, 400, 40, .5); cam.shake(.4); run.stop = Math.max(run.stop, .1); });
when('eyeHurt', (v, e, run, fx, cam) => { for (let i = 0; i < 10; i++) fx.puff(fx.at(e.x + rnd(-3, 3), e.y + rnd(-3, 2), .4), fx.dir(e.x, rnd(-3, 3), rnd(-4, 1), rnd(1, 4)), [.55, .75, .8], 1, 1, 1.6, .3); fx.burst(e.x, e.y, 26, TEAR, 11, { life: .7, g: 20 }); cam.shake(.5); });
when('eyeShut', (v, e, run, fx, cam) => { cam.shake(.7); cam.kick = 1; run.stop = Math.max(run.stop, .12); for (let i = 0; i < 26; i++) fx.burst(e.x + rnd(-8, 8), e.y - rnd(2, 9), 2, TEAR, 6, { life: 1, g: 24 }); });
when('browLift', (v, e, run, fx, cam) => { cam.shake(.7, near(run, e.x, e.y) * .6); cam.kick = 1; fx.flash(fx.at(e.x, e.y - 1, 1.2), 3, [2.4, 1.8, 1], .12); fx.chunks(e.x, e.y - 3, 18, 8, .34); for (let i = 0; i < 26; i++) fx.smoke(e.x + rnd(-3.6, 3.6), e.y - rnd(0, 3.4), 1, [.6, .54, .46], 2.4, { w: .9, op: .5, life: 1.6, vy: -2.4 }); });
when('wayCall', (v, e, run, fx) => { if (V3) V3.glance = 2.6; fx.flash(fx.at(e.x, e.y, 1.2), 3, [2.4, 1.8, 1], .14); });
when('browCall', (v, e, run, fx) => { fx.flash(fx.at(e.x, e.y - 1, 1.2), 3, [2.4, 1.8, 1], .16); fx.chunks(e.x, e.y - 3, 7, 5, .24); });
when('facePathHome', (v, e, run, fx, cam) => { for (let i = 0; i < 6; i++) fx.smoke(e.x + rnd(-e.w / 2, e.w / 2), e.y - .8, 1, [.55, .5, .44], 1, { w: .4, op: .3, life: 1, vy: -.8 }); cam.shake(.08, near(run, e.x, e.y)); });
when('jawSnap', (v, e, run, fx, cam) => { for (let i = 0; i < 14; i++) { const x = e.x + rnd(-7, 7); fx.burst(x, e.y + 1.6, 3, [2.4, 2, 1.4], 11, { life: .35, d: 1 }); fx.smoke(x, e.y + 1.6, 1, [.5, .46, .42], 4, { w: .6, op: .45, life: .7 }); } cam.shake(.8, near(run, e.x, e.y)); cam.kick = 1; });
when('faceWake', (v, e, run, fx, cam) => { cam.shake(.35); const q = v.hull.face?.eyes[e.stage - 1]; if (q) for (let i = 0; i < 30; i++) fx.smoke(q.x + rnd(-10, 10), q.y + rnd(-9, 9), 1, [.55, .5, .44], 1.5, { w: 1, op: .4, life: 2, vy: -1.6, d: 0 }); });
when('claw', (v, e, run, fx, cam) => { const h = run.face.hand, S = v.hull.face?.scars; if (!S) return; if (h.side) S.push({ x0: h.xa, y0: h.sy, x1: h.xb, y1: h.sy, t: -.3 }); else for (const q of h.on.map(i => FINGERS[i])) S.push({ x0: h.x + q, y0: h.y0, x1: h.x + q, y1: h.y1, t: -.3 }); cam.shake(.4); });
when('clawDug', (v, e, run, fx, cam) => { fx.chunks(e.x, e.y, 14, 10, .4); for (let i = 0; i < 12; i++) fx.smoke(e.x + rnd(-5, 5), e.y + rnd(-1, 1), 1, [.5, .44, .38], 3, { w: .7, op: .5, life: .9 }); });
when('tear', (v, e, run, fx) => { fx.burst(e.x, e.y, 14, TEAR, 8, { a: -Math.PI / 2, arc: 1 }); });
// Spared, nothing strikes and nothing bursts: the eye and the hand say it.
when('faceStill', (v, e, run, fx, cam) => { if (e.spared) return; cam.shake(.8); cam.kick = 1; run.stop = Math.max(run.stop, .32); fx.ring(fx.at(e.x, e.y, -3), 2, 15, [2, 1.5, .9], .7); for (let i = 0; i < 40; i++) fx.burst(e.x + rnd(-7, 7), e.y + rnd(-7, 4), 2, TEAR, 7, { life: 1.1, g: 20, d: -3 }); });
when('faceCover', (v, e, run, fx, cam) => { cam.shake(.4); for (let i = 0; i < 18; i++) fx.smoke(e.x + rnd(-7, 7), e.y + rnd(-6, 5), 1, [.46, .44, .42], 3.4, { w: .7, op: .4, life: .8, d: -2.4 }); fx.chunks(e.x, e.y - 4, 8, 7, .3); });
