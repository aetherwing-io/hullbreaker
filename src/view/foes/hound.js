import { THREE } from '../shared.js';
import { VIEWS } from '../foes.js';
import { when } from '../events.js';
import { thrift } from './bones.js';
import { hide } from './hide.js';
import { mesher, once, shell, orb, loft, Limb, Feet, stamp, swing, spring, resist, IVORY } from './parts.js';
import { ACID } from '../mesher.js';
import { damp, clamp, angDiff } from '../../core/math.js';

// What glows on it: green on the titan's side, and pale blue on RIG's (f.friend: the one that runs with him in SHOCK).
const HIS = [.42, .86, 1]; let LIT = ACID;
const DUST = [.3, .26, .22], HOT = [1.1, 2.6, .25], W = new THREE.Vector3(), W0 = new THREE.Vector3();
const eyes = (m, x, y, z, w, h, p, rz = 0) => { m.at(x, y, z, rz, 1, .25); m.lamp(0, 0, 0, w, h, LIT, p); m.at(x, y, -z, rz, 1, Math.PI - .25); m.lamp(0, 0, 0, w, h, LIT, p); m.at(0, 0, 0); };
// Pieces drawn on both sides of the middle.
const both = (m, x, y, z, rz, fn) => { m.at(x, y, z, rz); fn(1); m.at(x, y, -z, rz, 1, Math.PI); fn(-1); m.at(0, 0, 0); };

const skull = () => {
  const m = mesher(5);
  loft(m, 'plate_dark', [[-.3, -.04, .1, .12], [-.1, -.03, .15, .17], [.3, -.05, .13, .16], [.62, -.07, .07, .1], [.8, -.08, .02, .03]], { around: 9, tint: 1.5, lo: .3 });
  loft(m, 'bone', [[-.12, .05, .04, .1, 2.6], [-.1, .06, .2, .25, 2.6], [.14, .07, .22, .27, 2.6], [.17, .06, .19, .24, 2.6], [.42, .03, .14, .2, 2.4], [.66, -.01, .085, .125, 2.2], [.86, -.05, .045, .06], [.95, -.07, .0, .0]], { around: 14, lo: .5 });
  // Swept crest: two long blades each side, one down the middle.
  for (const [s, y, l, a] of [[1, .15, .62, .42], [1, .04, .46, .12]]) for (const z of [-1, 1]) { m.at(-.02, y, .17 * z, Math.PI - a * s, 1, 0); m.plate('bone', [[0, -.07], [l * .6, -.075], [l, -.01], [l * .55, .035], [0, .06]], -.022, .026, .014, { hue: IVORY, tint: 1.08 }); }
  m.at(0, 0, 0); m.box('bronze', -.2, -.1, -.13, -.08, .14, .13, .03);
  eyes(m, .33, .1, .225, .16, .04, 2.6, -.16);
  for (let i = 0; i < 4; i++) for (const z of [-1, 1]) { m.at(.45 + i * .11, -.07, .11 * z - i * .018 * z, -1.4); m.plate('bone', [[0, -.022], [.1 - i * .012, 0], [0, .022]], -.01, .012, .006, { hue: IVORY, tint: 1.3 }); }
  return m;
};
const jaw = () => {
  const m = mesher(5); loft(m, 'bone', [[0, 0, .05, .12, 3], [.2, -.03, .07, .15, 3], [.5, -.03, .05, .1], [.76, .0, .03, .04], [.82, .02, 0, 0]], { around: 10, lo: .4, tint: .9 });
  m.at(0, 0, 0);
  for (let i = 0; i < 4; i++) for (const z of [-1, 1]) { m.at(.3 + i * .12, .02, (.1 - i * .015) * z, 1.4); m.plate('bone', [[0, -.02], [.09, 0], [0, .02]], -.01, .012, .006, { hue: IVORY, tint: 1.3 }); }
  return m;
};
const chest = () => {
  const m = mesher(5); loft(m, 'plate_dark', [[-.42, 0, .14, .14], [-.2, -.01, .22, .22], [.2, .0, .24, .23], [.46, .04, .13, .14], [.62, .07, .11, .11]], { around: 10, tint: 1.4, lo: .3 });
  m.at(.06, 0, 0); shell(m, 'bone', .46, .3, .34, { seg: 4, y: .0, arch: .05, pow: 2.8 }); m.at(0, 0, 0);
  for (const [x, h] of [[-.2, .34], [.06, .4], [.3, .3]]) { m.at(x, .27, 0, 2.2); m.plate('bone', [[0, -.09], [h, -.02], [h, .01], [0, .09]], -.02, .024, .012, { hue: IVORY, tint: 1.1 }); }
  // Vents along the belly: only seen when it's on its back.
  for (let i = 0; i < 3; i++) { m.at(-.22 + i * .22, -.235, 0, 0, 1, 0, Math.PI / 2); m.lamp(0, 0, 0, .1, .24, LIT, 3.5); }
  return m;
};
const loin = () => { const m = mesher(5); loft(m, 'plate_dark', [[-.3, 0, .13, .13], [0, .02, .15, .15], [.3, 0, .13, .13]], { around: 9, tint: 1.5, lo: .3 }); shell(m, 'bone', .26, .23, .24, { seg: 3, arch: .03, pow: 3 }); m.at(0, .2, 0, 2.3); m.plate('bone', [[0, -.07], [.26, -.02], [.26, .01], [0, .07]], -.02, .02, .01, { hue: IVORY }); m.at(0, -.13, 0, 0, 1, 0, Math.PI / 2); m.lamp(0, 0, 0, .3, .1, LIT, 3); m.at(0, 0, 0); return m; };
const hips = () => { const m = mesher(5); loft(m, 'plate_dark', [[-.4, .02, .05, .06], [-.2, .0, .16, .17], [.1, 0, .19, .2], [.32, 0, .13, .13]], { around: 10, tint: 1.4, lo: .3 }); m.at(-.04, .0, 0); shell(m, 'bone', .38, .26, .29, { seg: 4, arch: .06, pow: 2.5 }); m.at(-.05, .26, 0, 2.3); m.plate('bone', [[0, -.08], [.3, -.02], [.3, .01], [0, .08]], -.02, .022, .012, { hue: IVORY }); m.at(0, 0, 0); return m; };
const tail = i => () => { const m = mesher(6), l = .34 - i * .03, w = .1 - i * .021; m.at(0, 0, 0, Math.PI); m.plate(i % 2 ? 'plate_dark' : 'bone', [[0, -w * .8], [l * .7, -w], [l + .04, 0], [l * .7, w * .75], [0, w * .8]], -w * .6, w * .7, w * .3, { hue: IVORY }); m.at(0, 0, 0, Math.PI, 1, Math.PI); if (i === 3) { m.at(0, 0, 0); orb(m, .05, -l - .02, 0, 0, LIT, 2.4); } m.at(0, 0, 0); return m; };

// The one that runs with him wears a strip of his scarf. Pale lights and good manners weren't enough: people shot at it to the last picture.
function cloth(v, o) {
  const N = 10, mk = (color, glow, wide, z) => { const g = new THREE.BufferGeometry(), ix = []; g.setAttribute('position', new THREE.Float32BufferAttribute(N * 6, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(N * 6).map((_, i) => i % 3 === 2 ? 1 : 0), 3)); for (let i = 0; i < N - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(ix); g.userData.own = true;
    const q = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: glow, roughness: .8, metalness: 0, side: THREE.DoubleSide })); q.frustumCulled = false; q.renderOrder = 1.6; o.body.add(q); return { q, wide, z }; };
  const strips = [mk('#120a08', 0, .024, -.02), mk('#ff4316', .34, 0, 0)], ring = new THREE.Mesh(new THREE.TorusGeometry(.2, .062, 7, 16), strips[1].q.material); ring.geometry.userData.own = true; ring.rotation.y = Math.PI / 2; ring.scale.set(1, 1.15, 1); ring.position.set(.5, .06, 0); ring.frustumCulled = false; o.P.chest.add(ring);   // RIG's has a dark edge, too
  return { strips, N, lift: 0 };
}
// It streams back from the neck as fast as it runs, and hangs down its near side when it stands.
function stream(o, f, t, dt) {
  const q = o.scarf, fast = clamp(Math.abs(f.vx) / 11, 0, 1); q.lift = damp(q.lift, f.on === null || f.ride ? 1 : fast, 6, dt); const L = q.lift;
  for (const { q: m, wide, z } of q.strips) { const P = m.geometry.attributes.position; let x = .84, y = .34, a = Math.PI - .62 * L + 1.15 * (1 - L);
    for (let i = 0; i < q.N; i++) { const u = i / (q.N - 1), end = i === q.N - 1 ? wide : 0, w = .055 + .05 * Math.sin(Math.min(1, u * 1.5) * 2.2) - .02 * u + wide, wave = Math.sin(t * (6 + 12 * L) - i * .85) * (.1 + .3 * u) * (.35 + .65 * L), b = a + wave + .5 * L * u + clamp(f.vy * .02, -.3, .3), c = Math.cos(b), n = Math.sin(b), d = .26 + (1 - L) * .24 * Math.min(1, u * 5) + .05 * Math.sin(t * 9 - i) * L + z;
      P.setXYZ(i * 2, x + c * end - n * w, y + n * end + c * w, d); P.setXYZ(i * 2 + 1, x + c * end + n * w, y + n * end - c * w, d); x += c * .15; y += n * .15; }
    P.needsUpdate = true; }
}

VIEWS.hound = {
  make(v, f) {
    const g = new THREE.Group(), body = new THREE.Group(), P = {}, add = (k, fn, to = body) => { P[k] = once((f?.friend ? 'his.' : 'hound.') + k, v, () => { LIT = f?.friend ? HIS : ACID; const m = fn(); LIT = ACID; return m; }); to.add(P[k]); return P[k]; };
    g.add(body); add('chest', chest); add('loin', loin); add('hips', hips); add('skull', skull); add('jaw', jaw, P.skull); P.jaw.position.set(.02, -.13, 0);
    const tails = [0, 1, 2, 3].map(i => add('tail' + i, tail(i))), legs = [];
    for (let i = 0; i < 6; i++) { const l = new Limb(v, .56, i < 2 ? .84 : .78, .062); legs.push(l); g.add(l.g); }
    const feet = new Feet([[1.12, .42, 0], [1.12, -.42, 1], [.12, .46, 1], [.12, -.46, 0], [-1.05, .42, 0], [-1.05, -.42, 1]], { reach: .5, lift: .24, quick: .19 });
    thrift(v, g); hide(v, g);
    return { g, body, P, tails, legs, feet, parts: [P.skull, P.chest, P.loin, P.hips, tails[1], tails[3], ...legs.map(l => l.g)], low: { x: 0, v: 0 }, pitch: { x: 0, v: 0 }, nod: { x: 0, v: 0 }, roll: 0, jaw: 0, wave: 0, look: 0 };
  },
  update(v, f, o, dt) {
    const p = f.gaze || v.run.p, st = f.st, air = !f.on, { body, P } = o, t = v.t + f.id;
    const big = f.big || 1, D = f.dir || 1, wall = !f.d && v.run.T.ray(f.x, f.y + .75, f.x + D * 1.62 * big, f.y + .75);   // its head reaches further than its body does: with a wall there it draws back
    o.shy = damp(o.shy || 0, wall && wall.nx ? 1.62 * big - Math.abs(wall.x - f.x) : 0, 16, dt); v.place(o.g, f.x - D * Math.min(.95, o.shy), f.y, f.d || 0); if (f.big) o.g.scale.setScalar(big); const s = swing(o.g, o, f.dir, dt, st === 'skid' ? 3 : 10, .16);
    const wind = st === 'wind' || st === 'fake' && f.stT < .3, down = st === 'skid' || st === 'flinch' && f.stT < .3;
    const slope = f.on ? Math.atan2((v.run.T.ground(f.x + .8, f.y + .8)?.y ?? f.y) - (v.run.T.ground(f.x - .8, f.y + .8)?.y ?? f.y), 1.6) * s : 0;
    const run = Math.min(1, Math.abs(f.vx) / 9);
    o.wave += f.ride ? 0 : dt * (3 + Math.abs(f.vx) * 1.5);
    const low = spring(o.low, wind ? -.3 : st === 'lurk' ? -.3 : st === 'gather' || f.nav?.prep ? -.26 : st === 'stalk' ? -.13 : air ? .06 : 0, 260, 20, dt);
    const pitch = spring(o.pitch, wind ? -.2 : air ? clamp(f.vy * .028, -.45, .5) : slope * .9 + (st === 'fake' && f.stT > .3 && f.stT < .43 ? .2 : 0), 220, 19, dt);
    o.roll = damp(o.roll, st === 'skid' ? (f.stT > f.open - .25 ? 0 : 1.9) : 0, st === 'skid' ? 13 : 9, dt);
    const gallop = run * (f.on && !f.ride ? 1 : 0) * Math.sin(o.wave), shake = wind ? Math.sin(t * 74) * .012 : 0;
    body.position.set(shake, .74 + low + gallop * .05 - o.roll * .19, o.roll * .15); body.rotation.set(-o.roll, 0, pitch + gallop * .07);
    const flex = gallop * .16 + (air ? .1 : 0) + (wind ? .3 : 0);
    P.chest.position.set(.42, .02 - flex * .1, 0); P.chest.rotation.z = -flex * .5; P.loin.position.set(-.18, flex * .16, 0); P.hips.position.set(-.76, flex * -.08 + .02, 0); P.hips.rotation.z = flex * .6;
    // The head never stops looking at him.
    const hx = f.x + s * 1.1, hy = f.y + .85, a = Math.atan2(p.y + 1 - hy, (p.x - hx) * s || .01), want = Math.abs(a) > 1.7 ? .3 : clamp(a, f.gaze ? -1.05 : -.7, .85);
    o.look = damp(o.look, down ? .5 : want, 12, dt);
    P.skull.position.set(1.02 - (wind ? .12 : 0), .12 + (wind ? -.02 : 0) + (st === 'stalk' ? Math.sin(t * 1.9) * .03 : 0), 0); P.skull.rotation.set(0, 0, o.look - body.rotation.z * .8);
    o.jaw = damp(o.jaw, f.cue === 'carry' ? .5 : st === 'ride' ? .5 + Math.sin(t * 27) * .14 : wind ? .55 : st === 'pounce' ? .85 : st === 'skid' ? .4 + Math.sin(t * 9) * .1 : .06 + Math.max(0, Math.sin(t * 3.1)) * .05, 18, dt); P.jaw.rotation.z = -o.jaw;
    let tx = -1.12, ty = .05, ta = f.ouch > 0 ? -1.15 : wind ? -.75 : air ? -.1 : -.28 + slope;
    o.tails.forEach((q, i) => { ta += (wind ? -.24 : .1) + Math.sin(t * (st === 'lurk' ? 2 : st === 'ride' ? 17 : f.glad ? 14 : 5) - i * .9) * (.1 + i * .05) * (f.glad ? 1.9 : 1) + (st === 'skid' ? .3 : 0); q.position.set(tx, ty, Math.sin(t * 3.3 - i) * .03 * i); q.rotation.z = ta; const l = .34 - i * .03; tx -= Math.cos(ta) * l; ty -= Math.sin(ta) * l; });
    // Legs: planted on deck, reaching in the air, thrashing on its back.
    const F = o.feet.update(v, f, s, dt, !air && st !== 'skid', big), cb = Math.cos(body.rotation.z), sb = Math.sin(body.rotation.z);
    o.legs.forEach((l, i) => {
      const n = i >> 1, z = i % 2 ? -1 : 1, hx0 = [.62, -.12, -.86][n], hx1 = hx0 * cb, hy1 = body.position.y - .06 + hx0 * sb, bend = n === 2 ? 1 : n === 1 ? (z > 0 ? 1 : -1) : -1;
      let fx, fy, fz = z * .44;
      if (st === 'skid') { const k = t * 13 + i * 1.7; fx = hx1 + [.5, .05, -.5][n] + Math.sin(k) * .16; fy = hy1 + .75 + Math.cos(k * .9) * .16; if (f.stT > f.open - .22) { fy = 0; } fz = z * .3; l.pose(hx1, hy1, z * .2, fx, fy, fz, -bend); return; }
      if (air && f.row) { const k = t * 15 + i * 1.3; fx = hx1 + [.3, .05, -.35][n] + Math.cos(k) * .5; fy = hy1 - .62 + Math.sin(k) * .32; }   // nothing weighs anything: it rows
      else if (air) { const up = clamp(f.vy * .03, -.4, .4), k = st === 'pounce' || st === 'vault' ? 1 : .5; fx = hx1 + (n === 0 ? .85 * k + .2 : n === 1 ? .1 : -.95 * k - .1); fy = hy1 - (n === 0 ? .25 - up * .7 : n === 1 ? .55 : .35 + up * .6); }
      else if (f.ride) { fx = hx0 + [.42, .06, -.3][n]; fy = fx * Math.tan(slope); }   // planted on something that moves
      else { fx = (F[i].x - f.x) * s / big; fy = (F[i].y - f.y) / big; }
      l.pose(hx1, hy1, z * .2, fx, fy, fz, bend);
    });
    if (f.friend) { o.scarf ||= cloth(v, o); stream(o, f, t, dt); }
    stamp(v, o, f); resist(v, f, 1.35);
    // The tell is a light that runs up its back, tail to skull, and arrives as it
    // springs. A feint's light only gets to the shoulder, and dies there.
    const c = Math.cos(o.look), e = Math.sin(o.look), ex = f.x + s * (1.02 + .36 * c), ey = body.position.y + f.y + .16 + .36 * e, fake = st === 'fake', due = f.due || .5;
    let run1 = st === 'wind' ? clamp(f.stT / due, 0, 1.05) : fake ? (f.stT < due ? f.stT / due * .62 : Math.max(0, .62 - (f.stT - due) * 3)) : 0, on = st === 'wind' ? 1 : fake ? clamp(1.35 - f.stT / due * .7, 0, 1) : 0;
    if (st === 'pounce') { run1 = 1.05; on = clamp(1 - f.stT * 2.4, 0, 1); }
    if (on > 0) {
      const line = [o.tails[3], o.tails[2], o.tails[1], o.tails[0], P.hips, P.loin, P.chest, P.skull], N = line.length - 1; let had = false;
      line.forEach((q, i) => { q.getWorldPosition(W); W.y += i < 4 ? .02 : i === N ? .16 : .3; if (i === N) W.addScaledVector(v.fx.dir(f.x, s * .3, 0, 0), 1); const u = i / N, k = clamp((run1 - u) * N + 1, 0, 1) * on; if (k > 0) { const front = clamp(1 - Math.abs(run1 - u) * N * .8, 0, 1); v.draw.world(1, W, .3 + front * .42 + (i === N ? .25 * k : 0), HOT, k * (.5 + front * .5)); if (had) v.draw.worldStreak(W0, W, .09, .11, HOT, k * .95, 7); } W0.copy(W); had = true; });
      if (run1 > .95) v.draw.world(3, W, .75 * on, HOT, on * .9, .4);
    }
    if (st === 'pounce') v.draw.streak(f.x - f.vx * .07, f.y + .7 - f.vy * .07, ex, ey, .05, .3, [.5, 1.3, .1], .35, .2);
    if (st === 'skid' && f.on && Math.abs(f.vx) > 3 && Math.random() < .6) { v.fx.burst(f.x + s * .8, f.y + .06, 2, [2.4, 1.6, .5], 7, { a: Math.atan2(1, Math.sign(f.vx)), arc: .5, life: .22 }); v.fx.smoke(f.x, f.y + .1, 1, DUST, 1.4, { w: .3, op: .4, life: .5 }); }
  },
};
when('pounce', (v, e, run, fx) => { fx.smoke(e.x, e.y - .4, 6, DUST, 2.4, { w: .35, op: .45, life: .5 }); });
when('thud', (v, e, run, fx, cam, near) => { for (const s of [-1, 1]) fx.smoke(e.x + s * .7, e.y + .08, Math.round(2 + e.v * 2), DUST, 1.4, { vx: s * 3, w: .3, op: .4, life: .5 }); if (e.v > .9) cam.shake(.1, near(e.x, e.y)); });
when('feint', (v, e, run, fx) => { fx.smoke(e.x, e.y + .1, 4, DUST, 2, { vx: -e.f.dir * 2, w: .3, op: .4, life: .4 }); });
when('fetch', (v, e, run, fx) => { if (e.from) { for (let i = 0; i < 22; i++) fx.smoke(e.from.x + Math.random() * 7 - 2, e.from.y + 1 + Math.random() * 6, 1, i % 3 ? [.2, .16, .13] : DUST, 4, { vx: 11, vy: 7, w: 1.1, grow: 2, op: .75, life: .55, d: 1.2 }); fx.burst(e.from.x + 2, e.from.y + 4, 16, [2.6, 1.2, .4], 14, { a: .9, arc: .8, life: .4 }); }   // it breaks out of it, nobody sees it stand there
  fx.smoke(e.x - 2, e.y, 8, DUST, 4, { vx: 9, vy: 2, w: .7, grow: 1.8, op: .5, life: .6 }); fx.ring(fx.at(e.x, e.y, .2), .2, 1.6, [2.4, .5, .2], .25, .9); });
when('hop', (v, e, run, fx) => { fx.smoke(e.x, e.y + .06, 2, DUST, 1.4, { w: .22, op: .35, life: .4 }); });
