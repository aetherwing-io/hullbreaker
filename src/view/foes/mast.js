import { THREE } from '../shared.js';
import { VIEWS, BOLT_VIEWS } from '../foes.js';
import { when } from '../events.js';
import { thrift } from './bones.js';
import { hide } from './hide.js';
import { surface } from '../materials.js';
import { mesher, once, Limb, Feet, stamp, spring, swing, resist, IVORY } from './parts.js';
import { SMOKE, RING, GLOW } from '../draw.js';
import { ACID } from '../mesher.js';
import { damp, clamp } from '../../core/math.js';

const GAS = [.2, .33, .05], PALE = [.36, .55, .1], BRIGHT = [.8, 1.9, .2], DUST = [.3, .26, .22];

// The throat: dull as an old bruise until it fills. Then a second skin lights up inside it.
let skin = null; const throat = () => (skin ||= surface(new THREE.MeshStandardMaterial({ color: '#5a6a22', emissive: '#24400a', emissiveIntensity: .35, roughness: .3, metalness: 0, vertexColors: true }), false));
let lit = null; const full = () => (lit ||= surface(new THREE.MeshStandardMaterial({ color: '#a8c040', emissive: '#7fc814', emissiveIntensity: .8, roughness: .25, metalness: 0, vertexColors: true }), false));
const sac = r => () => { // a ripe bag with veins and a waist
  const m = mesher(3), R = 9, N = 16, rows = [];
  for (let i = 0; i <= R; i++) { const a = -Math.PI / 2 + Math.PI * i / R; rows.push(Array.from({ length: N + 1 }, (_, j) => { const b = j / N * Math.PI * 2, q = r * Math.cos(a) * (1 + .035 * Math.cos(b * 5)); return [Math.cos(b) * q, Math.sin(a) * r * .92, -Math.sin(b) * q]; })); }
  m.grid('membrane', rows, { hue: [1, 1, 1], shade: (i, j) => (.18 + .95 * (i / R) ** 1.4) * (j % 4 === 0 ? .45 : 1) }); return m;
};
const collar = () => { // bone sepals hold it like an acorn
  const m = mesher(5); m.lathe('plate_dark', [[.0, -.3], [.2, -.28], [.34, -.12], [.4, .02], [.34, .06]].reverse(), 14, { axis: 'y', tint: 1.5 }); m.lathe('bronze', [[.42, -.04], [.45, .0], [.45, .07], [.4, .1]].reverse(), 14, { axis: 'y', tint: 1.4 });
  for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2 + .22, c = Math.cos(a), q = Math.sin(a); m.at(c * .36, .02, q * .36, 0, 1, Math.PI / 2 - a, .34); m.plate('bone', [[-.15, 0], [.15, 0], [.19, .26], [.09, .52], [0, .5], [-.09, .44], [-.19, .26]], -.02, .06, .03, { hue: IVORY, tint: i % 2 ? 1 : 1.1, lift: (x, y) => .16 * Math.sin(y * 2.6), strips: 4 }); }
  m.at(0, 0, 0); return m;
};
const ring = i => () => { const m = mesher(6), a = .17 + i * .022, b = .19 + i * .03; m.lathe('bone', [[a * .8, 0], [a, .03], [b, .19], [b * .86, .2], [a * .7, .05]].reverse(), 12, { axis: 'y', hue: IVORY, tint: 1 + i * .05 }); m.lathe('plate_dark', [[a * .82, -.06], [a * .82, .06]].reverse(), 10, { axis: 'y', tint: 1.4 }); if (i === 3) { m.lathe('glow', [[0, .1], [b * .8, .12]].reverse(), 12, { axis: 'y', hue: ACID.map(c => c * 2.4) }); for (let k = 0; k < 5; k++) { const q = k / 5 * 6.283; m.at(Math.cos(q) * b * .9, .18, Math.sin(q) * b * .9, 0, 1, Math.PI / 2 - q, .3); m.plate('bone', [[-.05, 0], [.05, 0], [0, .16]], -.01, .02, .01, { hue: IVORY, tint: 1.25 }); } m.at(0, 0, 0); } return m; };

// Twice a man's height: a tripod of long shanks, a neck of vertebrae, a mouth at the
// top and a throat that hangs off the front of it. The light is up there, in the throat.
const NECK = 7;
VIEWS.mast = {
  make(v) {
    const g = new THREE.Group(), bag = once('mast.sac', v, sac(.5)), hot = once('mast.sac', v, sac(.5)), col = once('mast.collar', v, collar), pipe = Array.from({ length: NECK }, (_, i) => once('mast.ring' + (i === NECK - 1 ? 3 : i % 3), v, ring(i === NECK - 1 ? 3 : i % 3)));
    bag.traverse(m => { if (m.isMesh) m.material = throat(); }); hot.traverse(m => { if (m.isMesh) m.material = full(); }); const pouch = new THREE.Group(); pouch.add(bag, hot);
    g.add(col, pouch, ...pipe); const legs = [0, 1, 2].map(() => new Limb(v, .98, 1.28, .062)); for (const l of legs) g.add(l.g);
    thrift(v, g); hide(v, g, 1);
    const o = { g, bag, hot, pouch, col, pipe, legs, parts: [col, pipe[1], pipe[3], pipe[NECK - 1], ...legs.map(l => l.g)], bob: { x: 0, v: 0 }, sway: { x: 0, v: 0 }, fat: { x: .4, v: 0 }, aim: 0 };
    o.feet = new Feet([[1.05, .34, 0], [-.05, -.7, 1], [-1.05, .34, 2]], { reach: .5, lift: .34, quick: .24, step: () => { o.bob.v -= .7; } }); return o;
  },
  update(v, f, o, dt) {
    const st = f.st, air = !f.on, t = v.t + f.id; const big = f.big || 1; v.place(o.g, f.x, f.y, f.d || 0); if (f.up) o.g.rotateZ(f.up); if (f.big) o.g.scale.setScalar(big); const s = swing(o.g, o, f.dir, dt, 7, .1);
    if (o.lastN !== f.n && f.n) { o.bob.v -= 3; o.fat.v -= 11; o.kick = 1; } o.lastN = f.n; o.kick = damp(o.kick || 0, 0, 7, dt);
    const bob = spring(o.bob, st === 'swell' ? -.14 : air ? .1 : st === 'flee' ? -.2 : 0, 120, 10, dt), sway = spring(o.sway, clamp(-f.vx * s * .045, -.32, .32) + (air ? clamp(f.vy * .015, -.2, .2) : 0) + Math.sin(t * .9) * .035, 46, 5, dt);
    // Full, it strains: swells past its size, shakes harder and burns brighter until it goes. A shot that holds it back makes it jump.
    const strain = st === 'swell' ? (f.n ? 1 : clamp(f.stT / (f.due || 1), 0, 1)) : 0; if ((f.held || 0) > (o.held || 0)) o.fat.v += 4; o.held = f.held;
    const fat = spring(o.fat, .42 + f.swell * .92 + strain * .14 + Math.sin(t * 2.2) * .02 + Math.sin(t * (30 + strain * 14)) * (st === 'swell' ? .015 + .055 * strain : 0), 170, 12, dt), by = 1.62 + bob;
    o.col.position.set(0, by, 0); o.col.rotation.z = sway * .4;
    // The neck leans where the next one's going, and whips back when it goes.
    const want = st === 'swell' || st === 'set' && f.cool < .5 ? clamp((Math.PI / 2 - f.aim) * s, -1, 1) : .12 + Math.sin(t * 1.1) * .08; o.aim = damp(o.aim, want - o.kick * 1.1, 8, dt);
    let x = 0, y = by + .1, a = sway * .5, tx = 0, ty = 0, ta = 0; o.pipe.forEach((q, i) => { q.position.set(x, y, 0); q.rotation.z = a; q.scale.setScalar(i === NECK - 1 ? 1.35 : 1.1 - i * .045); if (i === 3) { tx = x; ty = y; ta = a; } a -= o.aim * (.05 + i * .035) - sway * .06; const l = .205 + (st === 'swell' ? .02 * Math.sin(t * 20 - i * 1.4) : 0); x -= Math.sin(a) * l; y += Math.cos(a) * l; });
    o.pouch.position.set(tx + Math.cos(ta) * (.12 + fat * .34), ty + Math.sin(ta) * .3 - .04 - fat * .08, .02); o.pouch.rotation.z = ta + sway * .6; o.pouch.scale.set(fat, fat * 1.1, fat);
    o.hot.visible = !!f.ripe; o.bag.visible = !f.ripe;                       // lit means it'll go up
    const F = o.feet.update(v, f, s, dt, !air, big);
    o.legs.forEach((l, i) => { const [rx, rz] = [[.24, .16], [0, -.26], [-.24, .16]][i]; const k = t * 16 + i * 2.1, fx = air ? [.7, .1, -.7][i] + (f.row ? Math.cos(k) * .45 : 0) : (F[i].x - f.x) * s / big, fy = air ? (f.row ? .2 + Math.sin(k) * .4 : f.vy < 0 ? .3 : -.05) : (F[i].y - f.y) / big; l.pose(rx, by - .1, rz, fx, fy, [.38, -.76, .38][i], i === 0 ? 1 : -1); });
    stamp(v, o, f); resist(v, f, 1.5);
    // The light inside is drawn in front of the skin, so a full throat is brighter than an emptying one.
    if (f.swell > .05) { const cu = Math.cos(f.up || 0), su = Math.sin(f.up || 0), lx = o.pouch.position.x * s * big, ly = o.pouch.position.y * big, px = f.x + lx * cu - ly * su, py = f.y + lx * su + ly * cu; v.draw.glow(px, py, .5 + f.swell * 1.5, [.45, 1.1, .1], f.swell * .5, fat * .66); if (strain > 0) v.draw.glow(px, py, .3 + strain * .55 + .07 * Math.sin(t * (20 + strain * 24)), BRIGHT, strain * strain * .85, fat * .68); if (f.swell > .75) v.draw.glow(f.x + x * s, f.y + y + .1, .45, BRIGHT, (f.swell - .75) * 3, .3); }
  },
};
VIEWS.pod = {
  make(v) { const g = new THREE.Group(), b = once('pod.sac', v, sac(.27)), c = once('pod.cap', v, () => { const m = mesher(6); for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283; m.at(Math.cos(a) * .1, .2, Math.sin(a) * .1, 0, 1, Math.PI / 2 - a, -.75); m.plate('bone', [[-.07, 0], [.07, 0], [0, .24]].map(([x, y]) => [x, -y]).reverse(), -.01, .02, .01, { hue: IVORY, tint: 1.2 }); } m.at(0, 0, 0); return m; }); b.traverse(m => { if (m.isMesh) m.material = throat(); }); const q = new THREE.Group(); q.add(b, c); g.add(q); return { g, q, b, parts: [c] }; },
  update(v, f, o) {
    const sp = Math.hypot(f.vx, f.vy), w = 1 + Math.sin(f.t * 26) * .07; v.place(o.g, f.x, f.y + .3, .1); o.q.rotation.z = Math.atan2(-f.vy, -f.vx) - Math.PI / 2 + Math.sin(f.t * 9) * .2; o.b.scale.set(1 / w, 1 + sp * .008 * w, 1 / w); stamp(v, o, f);
    v.draw.glow(f.x, f.y + .3, .75, BRIGHT, .4, .3); v.draw.streak(f.x - f.vx * .1, f.y + .3 - (f.vy + 1) * .1, f.x, f.y + .3, .02, .2, BRIGHT, .4, .1);
    // Where it's coming down: a thin ring on the deck that closes as it falls.
    if (f.mark) { const k = clamp(f.t / f.eta, 0, 1); for (const s of [-1, 1]) v.draw.streak(f.mark.x + s * (2.4 - 1.5 * k), f.mark.y + .06, f.mark.x + s * (1.8 - 1.5 * k), f.mark.y + .06, .03, .06, BRIGHT, .5 + k * .5, .8); v.draw.glow(f.mark.x, f.mark.y + .1, .5 + k * .5, BRIGHT, .16 + k * .22, .8); }
  },
};
// Gas lies on the ledge: thick low billows, a lit rim where it starts to hurt.
BOLT_VIEWS.gas = (v, b) => {
  const D = v.draw, k = b.thick, n = 11, t = v.t;
  for (let i = 0; i < n; i++) {
    const h = i * 2.399 + b.x, u = ((i * 7) % n + .5) / n * 2 - 1, wx = u * b.r * 1.05 + Math.sin(t * .7 + h * 3) * .25, y = .28 + (1 - u * u) * b.r * .34 * (.6 + .4 * Math.sin(h * 5)) + Math.sin(t * .9 + h) * .1;
    D.sprite(SMOKE, b.x + wx, b.y + y, .75 + b.r * .22 + Math.sin(t + h) * .08, i % 3 ? GAS : PALE, .16 + k * .26, (i % 3 - 1) * .5 + .2, h + t * .16 * (i % 2 ? 1 : -1), (h * .37) % 1);
  }
  D.streak(b.x, b.y + .05, b.x - b.r * 1.15, b.y + .05, .05, .02, BRIGHT, .5 * k, .9); D.streak(b.x, b.y + .05, b.x + b.r * 1.15, b.y + .05, .05, .02, BRIGHT, .5 * k, .9);
  for (let i = 0; i < 4; i++) { const u = (t * .5 + i * .27 + b.x) % 1; D.glow(b.x + Math.sin(i * 4.1 + b.x) * b.r * .9, b.y + .1 + u * 1.5, .1, BRIGHT, (1 - u) * k, .6); }
};
// SHOCK: one of them has lost its nerve, and with it everything it had in it. Only smoke: this gas is as frightened as the rest.
// Run into: it staggers, and something gets out.
when('mastBump', (v, e, run, fx) => { const o = v.foes.live.get(e.f); if (!o?.sway) return; const s = Math.sign(e.v) * (e.f.dir || 1); o.sway.v -= s * 7.5; o.bob.v -= 3.4; o.fat.v += 7; o.kick = .7; fx.smoke(e.x, e.y + 1.2, 4, [.34, .5, .16], 2.4, { w: .22, op: .34, life: .6 }); });
when('puff', (v, e, run, fx) => { fx.smoke(e.x, e.y, 2, Math.random() < .5 ? GAS : PALE, 1.4, { vx: e.vx, vy: e.vy, w: .3 + .4 * e.k, grow: 2.2, op: .5, life: .8, d: -2.2 }); });
when('lob', (v, e, run, fx) => { fx.smoke(e.x, e.y, 6, GAS, 1.6, { vx: Math.cos(e.a) * 2, vy: 3, w: .24, op: .5, life: .6 }); fx.flash(fx.at(e.x, e.y + .1, .4), .9, BRIGHT, .07); });
when('throatGone', (v, e) => { const o = v.foes.live.get(e.f); if (o) o.pouch.visible = false; });
when('throat', (v, e, run, fx, cam, near) => { fx.ring(fx.at(e.x, e.y, .4), .6, 6.5, BRIGHT, .4); fx.flash(fx.at(e.x, e.y, .5), 3.4, BRIGHT, .1); fx.burst(e.x, e.y, 30, BRIGHT, 15, { life: .6 }); for (let i = 0; i < 10; i++) fx.smoke(e.x + Math.sin(i * 2.4) * 1.4, e.y - Math.random() * 1.6, 1, i % 2 ? GAS : PALE, 3, { w: .6, op: .55, life: .9 }); cam.shake(.5, near(e.x, e.y)); });
when('gas', (v, e, run, fx) => { fx.burst(e.x, e.y + .2, 14, BRIGHT, 8, { a: Math.PI / 2, arc: 1.4, life: .35 }); for (const s of [-1, 1]) fx.smoke(e.x + s * .4, e.y + .25, 5, GAS, 1.6, { vx: s * 6, w: .5, op: .5, life: .8 }); });
when('podPop', (v, e, run, fx) => { fx.burst(e.x, e.y, 14, BRIGHT, 9, { life: .35 }); fx.smoke(e.x, e.y, 4, GAS, 2, { w: .3, op: .4, life: .5 }); });
