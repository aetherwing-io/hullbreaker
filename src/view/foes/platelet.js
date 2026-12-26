import { THREE } from '../shared.js';
import { VIEWS } from '../foes.js';
import { when } from '../events.js';
import { thrift } from './bones.js';
import { hide } from './hide.js';
import { mesher, build, once, orb, loft, Limb, Feet, stamp, spring, swing, resist, IVORY } from './parts.js';
import { Mesher, ACID } from '../mesher.js';
import { Rng, damp, clamp } from '../../core/math.js';

const ARC = [1.3, 2.4, 1.5], HOTW = [3, 1.5, .4], HOTC = [1.5, .6, .12], CR = [.28, .36, .16], G = [.8, 1.9, .2];

// A hoop on stilts: a wide open ring of bone you can see straight through, with
// a spool at the middle on three thin spokes. Nothing else here has a hole in it.
const drum = () => {
  const m = mesher(4), n = 3; m.lathe('bone', [[.5, -.1], [.62, -.13], [.74, -.09], [.77, 0], [.74, .09], [.62, .13], [.5, .1], [.47, 0], [.5, -.1]], 30, { hue: IVORY, tint: 1.12 });
  m.lathe('plate_dark', [[.49, .085], [.45, 0], [.49, -.085]], 30, { tint: 1.3 });
  for (let i = 0; i < n; i++) { const a = i / n * 6.283 + .4; m.tube('plate_dark', [[Math.cos(a) * .1, Math.sin(a) * .1, 0], [Math.cos(a) * .5, Math.sin(a) * .5, 0]], .026, 5, { tint: 1.6 }); for (const z of [0, Math.PI]) { m.at(0, 0, 0, 0, 1, z); const q = .16, P = (r, d) => [Math.cos(a + d) * r, Math.sin(a + d) * r]; m.plate('bronze', [P(.52, -q), P(.72, -q), P(.79, 0), P(.72, q), P(.52, q)], .06, .15, .03, { tint: 1.4 }); } m.at(0, 0, 0); }
  return m;
};
const hub = () => { const m = mesher(4); m.lathe('bronze', [[.05, -.16], [.13, -.14], [.13, .14], [.05, .16]], 12, { tint: 1.5 }); m.lathe('glow', [[.05, .165], [0, .175]], 10, { hue: ACID.map(c => c * 2) }); return m; };
const tank = () => { const m = mesher(5); m.at(0, 0, 0, .35); m.lathe('bone', [[0, -.3], [.1, -.28], [.15, -.18], [.15, .16], [.1, .27], [0, .3]].reverse(), 12, { axis: 'y', hue: IVORY, tint: .9 }); m.lathe('bronze', [[.165, -.1], [.165, -.03]].reverse(), 12, { axis: 'y', tint: 1.5 }); m.lathe('bronze', [[.165, .06], [.165, .12]].reverse(), 12, { axis: 'y', tint: 1.5 }); m.at(0, 0, 0); return m; };
const torch = () => { const m = mesher(6); m.at(0, 0, 0); m.lathe('bronze', [[.045, -.04], [.055, .1], [.03, .16], [.02, .3], [0, .31]].reverse(), 9, { axis: 'x', tint: 1.6 }); return m; };
const eye = () => { const m = mesher(6); loft(m, 'bone', [[-.1, 0, .05, .06], [0, .01, .09, .1], [.1, 0, .07, .08], [.14, 0, .0, .0]], { around: 9 }); orb(m, .035, .12, .01, 0, ACID, 2.5); return m; };

VIEWS.platelet = {
  make(v) {
    const g = new THREE.Group(), body = new THREE.Group(), D = once('pl.drum', v, drum), H = once('pl.hub', v, hub), K = once('pl.tank', v, tank), T = once('pl.torch', v, torch), E = once('pl.eye', v, eye); body.add(D, H, K, E); K.position.set(-.16, -.86, 0); K.scale.setScalar(.8); g.add(body, T);
    const legs = [0, 1].map(() => new Limb(v, .72, .94, .05)), arm = new Limb(v, .46, .5, .036); for (const l of [...legs, arm]) g.add(l.g);
    thrift(v, g); hide(v, g, 1);
    // Resistance plates sit on the flat of the hoop, two in each gap between clamps, on both faces.
    const spots = []; for (let i = 0; i < 6; i++) for (const z of [-1, 1]) { const a = .4 + (i >> 1) * 2.094 + (i % 2 ? 1.36 : .73); spots.push([D, Math.cos(a) * .62, Math.sin(a) * .62, .13 * z, 0, 0, z]); }
    const o = { spots, g, body, D, K, T, E, legs, arm, parts: [D, H, K, E, legs[0].g, legs[1].g, arm.g], bob: { x: 0, v: 0 }, lean: { x: 0, v: 0 }, roll: 0, ax: .5, ay: .3, look: 0 };
    o.feet = new Feet([[.3, .2, 0], [-.34, -.2, 1]], { reach: .55, lift: .42, quick: .17, step: () => { o.bob.v -= .9; } }); return o;
  },
  update(v, f, o, dt) {
    const st = f.st, air = !f.on, t = v.t + f.id, p = v.run.p, scared = st === 'panic'; v.place(o.g, f.x, f.y, .1); const s = swing(o.g, o, f.dir, dt, 13, .28);
    o.roll -= f.vx * s * dt * 2; const run = Math.min(1, Math.abs(f.vx) / 8);
    const bob = spring(o.bob, scared ? -.12 : st === 'weld' ? -.08 : air ? .06 : 0, 260, 15, dt), lean = spring(o.lean, clamp(-Math.abs(f.vx) * .035, -.4, 0) + (st === 'weld' ? .12 : 0), 130, 11, dt), by = 1.72 + bob + (scared ? Math.sin(t * 60) * .012 : 0);
    o.body.position.set(0, by, 0); o.body.rotation.z = lean; o.D.rotation.z = o.roll; o.K.rotation.z = Math.sin(t * 7) * .05 * run;
    // One eye on a stalk. It looks at its work, and back over its shoulder at you.
    const back = scared || st === 'go' && !f.job ? Math.sign(p.x - f.x) * s : 1; o.look = damp(o.look, back, 8, dt); o.E.position.set(.12 * o.look, .83 + Math.sin(t * 5) * .015, 0); o.E.scale.set(o.look < 0 ? -1 : 1, 1, 1); o.E.rotation.z = -lean + (st === 'weld' && f.tip ? clamp(Math.atan2(f.tip.y - f.y - 1.6, Math.abs(f.tip.x - f.x) + .01), -.9, .9) * .7 : 0);
    const F = o.feet.update(v, f, s, dt, !air);
    o.legs.forEach((l, i) => { const z = i ? -.13 : .13, fx = air ? (i ? -.5 : .45) : (F[i].x - f.x) * s, fy = air ? .2 : F[i].y - f.y; l.pose(i ? -.1 : .06, by - .72, z, fx, fy, z * 1.5, 1); });
    // The arm folds away when it runs and stretches out to work.
    let tx = .5 + Math.sin(t * 9) * .04 * run, ty = by - .1, on = false; const shx = .2, shy = by + .12;
    if (st === 'weld' && f.tip) { const dx = (f.tip.x - f.x) * s, dy = f.tip.y - f.y, d = Math.hypot(dx - shx, dy - shy) || 1, r = Math.min(.86, d - .1); tx = shx + (dx - shx) / d * r + Math.sin(t * 23) * .04; ty = shy + (dy - shy) / d * r + Math.cos(t * 19) * .04; on = true; }
    o.ax = damp(o.ax, tx, 14, dt); o.ay = damp(o.ay, ty, 14, dt); const el = Math.atan2(o.ay - shy, o.ax - shx); o.arm.pose(shx, shy, .22, o.ax, o.ay, .24, 1); o.T.position.set(o.ax, o.ay, .24); o.T.rotation.z = el;
    stamp(v, o, f); resist(v, f, 1);
    const gx = f.x + s * (o.ax + Math.cos(el) * .32), gy = f.y + o.ay + Math.sin(el) * .32;     threads(v, f, f.x, f.y + by, s, t, on);
    if (on && f.tip) weld(v, gx, gy, f, t);
  },
};
// The thread. It pays out from the hub to everything this one has welded, with
// beads of light running along it: cut the hoop down and you've cut them all.
// With nothing welded yet, a loose end streams out behind.
function threads(v, f, x, y, s, t, busy) {
  if (f.lid) return;   // still squeezing out of the deck
  const D = v.draw; let n = 0;
  for (const b of v.run.T.blocks) if (b.live && b.crust === f.id) {
    const bx = clamp(x, b.x0 + .2, b.x1 - .2), by = clamp(y, b.y0 + .2, b.y1 - .2), d = Math.hypot(bx - x, by - y); if (d > 26 || d < .8) continue; n++;
    strand(D, x, y, bx, by, Math.min(1.4, d * .1), .04, .75); for (let i = 0; i < 3; i++) { const u = (t * .55 + i / 3) % 1; D.glow(x + (bx - x) * u, y + (by - y) * u - Math.sin(u * Math.PI) * Math.min(1.4, d * .1), .2, ARC, .9, .5); } D.glow(bx, by, .4, ARC, .5, 1.2);
  }
  if (!n && !busy) { let px = x, py = y; for (let i = 1; i < 7; i++) { const qx = x - s * i * .3 - f.vx * .012 * i, qy = y + Math.sin(t * 7 - i * .9) * .05 * i - i * .05 * (1 - Math.min(1, Math.abs(f.vx) / 8)); D.beam(px, py, qx, qy, .035 - i * .003, ARC, .8 - i * .1, .5); px = qx; py = qy; } }
}
function strand(D, x0, y0, x1, y1, sag, w, a) { let px = x0, py = y0; for (let i = 1; i <= 8; i++) { const u = i / 8, x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u - Math.sin(u * Math.PI) * sag; D.beam(px, py, x, y, w, ARC, a, .5); px = x; py = y; } }
function weld(v, gx, gy, f, t) {
  const j = f.job, D = v.draw, fl = .7 + Math.random() * .6; D.sprite(3, gx, gy, .4 * fl, ARC, .9, .4, t * 7); if (!j) return;
  if (j.k === 'mend') { D.beam(gx, gy, j.x, j.y, .075, ARC, .75 + .25 * fl, .4); for (let i = 0; i < 3; i++) { const u = (t * 2 + i / 3) % 1; D.glow(gx + (j.x - gx) * u, gy + (j.y - gy) * u, .3, ARC, .9, .45); } D.glow(j.x, j.y, 1, G, .3, .4); if (Math.random() < .4) v.fx.burst(j.x, j.y, 2, ARC, 5, { life: .25 }); return; }
  if (j.k === 'socket') { D.beam(gx, gy, j.x, j.y, .07, ARC, .75 + .25 * fl, .1); if (Math.random() < .5) v.fx.burst(j.x, j.y, 3, HOTW, 6, { life: .3 }); return; }
  // Drawing the seam: a bead runs round the edge of what's about to be there.
  const b = j.box, w = b.x1 - b.x0, h = b.y1 - b.y0, L = 2 * (w + h), at = q => { q = ((q % L) + L) % L; return q < w ? [b.x0 + q, b.y1] : q < w + h ? [b.x1, b.y1 - q + w] : q < 2 * w + h ? [b.x1 - q + w + h, b.y0] : [b.x0, b.y0 + q - 2 * w - h]; };
  const k = clamp(j.t || 0, 0, 1), n = 22; for (let i = 0; i < n * k; i++) { const [x0, y0] = at(L * i / n), [x1, y1] = at(L * (i + 1) / n); D.beam(x0, y0, x1, y1, .035, HOTW, .35 + .25 * Math.sin(t * 30 + i), 1.1); }
  const [hx, hy] = at(L * k); D.beam(gx, gy, hx, hy, .07, ARC, .75 + .25 * fl, .8); D.sprite(3, hx, hy, .6 * fl, ARC, 1, 1.2, t * 11); D.glow(hx, hy, .8, ARC, .3, 1.1); if (Math.random() < .7) v.fx.burst(hx, hy, 2, HOTW, 6, { a: Math.PI / 2, arc: 1.6, life: .4, d: 1.1 });
}

// ------------------------------------------------------------------- the crust
// Scab over a wound: lumps of it, chips of bone set in, seams still hot.
function scab(view, b) {
  const P = view.hull.path, m = new Mesher(P), r = new Rng(Math.floor(b.x0 * 31 + b.y0 * 17) + 3), w = b.x1 - b.x0, h = b.y1 - b.y0, cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2; m.uvk = 1.6; m.at(cx, cy, 0);
  const lump = (x, y, d, a, c, e, k = 'crust', tint = 1) => { const R = 6, N = 10, q = r.next() * 9, rows = []; for (let i = 0; i <= R; i++) { const f = -Math.PI / 2 + Math.PI * i / R; rows.push(Array.from({ length: N + 1 }, (_, j) => { const u = (j % N) / N * Math.PI * 2, s = 1 + .16 * Math.sin(u * 3 + q + i) + .1 * Math.sin(u * 5 - q + i * 2), z = Math.abs(Math.cos(f)) ** .7; return [x + Math.cos(u) * z * a * s, y + Math.sin(f) * c * (1 + .1 * Math.sin(q + j)), d - Math.sin(u) * z * e * s]; })); } m.grid(k, rows, { hue: [tint, tint * 1.05, tint * .92], shade: i => .45 + .75 * i / R }); };
  const nx = Math.max(1, Math.round(w / .95)), ny = Math.max(1, Math.round(h / .85)); m.box('crust', -w / 2, -h / 2, -3.2, w / 2, h / 2, .7, .22, { tint: .8 });
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) lump(-w / 2 + w * (i + .5) / nx + r.range(-.12, .12), -h / 2 + h * (j + .5) / ny + r.range(-.1, .1), r.range(.55, .8), w / nx * .62, h / ny * .62, r.range(.45, .65), 'crust', r.range(1.1, 1.7));
  for (let i = 0; i < 2 + nx; i++) { m.at(cx + r.range(-w, w) * .42, cy + r.range(-h, h) * .4, r.range(1.0, 1.3), r.range(0, 6), 1, r.range(-.5, .5), r.range(-.5, .5)); const q = r.range(.16, .32); m.plate('bone', [[-q, -q * .6], [q * .8, -q * .7], [q, q * .3], [0, q * .9], [-q * .8, q * .4]], -.12, .06, .04, { hue: IVORY, tint: r.range(.9, 1.2) }); }
  const g = m.build(view.mats); return g;
}
when('seal', (view, e, run, fx, cam, near) => {
  const H = view.hull, b = e.b, w = b.x1 - b.x0, h = b.y1 - b.y0; if (!H) return;
  const g = scab(view, b), c = H.path.at((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, 0, new THREE.Vector3()), q = new THREE.Group(); g.position.copy(c).negate(); q.position.copy(c); q.add(g); H.group.add(q); let t0 = null;
  // Where it cracks: short crooked lines from the middle outwards.
  const cracks = Array.from({ length: 5 }, (_, i) => { let x = (b.x0 + b.x1) / 2 + (i - 2) * w * .16, y = (b.y0 + b.y1) / 2 + ((i * 7) % 3 - 1) * h * .16, a = i * 2.4 + b.x0; return Array.from({ length: 4 }, () => { const p = [x, y]; a += Math.sin(a * 9.1) * 1.1; x = clamp(x + Math.cos(a) * w * .1, b.x0, b.x1); y = clamp(y + Math.sin(a) * h * .16, b.y0, b.y1); return p; }); });
  const fn = (r, t, dt) => {
    if (r.T.blocks[b.id] !== b || !b.live) { H.group.remove(q); g.traverse(m => m.geometry?.dispose()); q.visible = false; queueMicrotask(() => { const i = H.live.indexOf(fn); if (i >= 0) H.live.splice(i, 1); }); return; }
    t0 ??= t; const u = clamp((t - t0) / .22, 0, 1), s = 1 + 1.7 * (u - 1) ** 3 + .7 * (u - 1) ** 2 * 1.0; if (b.flash > 0) b.flash -= dt; const hit = b.flash > 0 ? 1 : 0; q.scale.setScalar(Math.max(.05, s)); q.position.x = c.x + hit * Math.sin(t * 95) * .05;
    // Seams cool from white to green, and split again as it takes damage.
    const hot = Math.max(0, 1 - (t - t0) / 1.6), hurt = 1 - b.hp / b.max; if (hot > 0 || hurt > .05) for (const c of cracks) for (let i = 0; i < 3; i++) view.draw.beam(c[i][0], c[i][1], c[i + 1][0], c[i + 1][1], .045 - i * .01, hot > 0 ? HOTC : G, Math.max(hot * .55, hurt * .6), 1.42);
  };
  H.live.push(fn);
  fx.flash(fx.at(e.x, e.y, 1.2), Math.max(w, h) * .7, ARC, .1); fx.burst(e.x, e.y, 24, HOTW, 10, { life: .5, d: 1.2 }); for (let i = 0; i < 6; i++) fx.smoke(b.x0 + Math.random() * w, b.y0 + Math.random() * h, 1, [.4, .42, .38], 1.4, { d: 1.2, w: .4, op: .5, life: .8 }); cam.shake(.14, near(e.x, e.y));
});
// Scab, not steel: it goes to crumbs and green sparks.
when('break', (v, e, run, fx, cam, near) => {
  const b = e.b; if (!b.crust) return; const w = b.x1 - b.x0, h = b.y1 - b.y0, n = Math.ceil(w * h * 1.6);
  for (let i = 0; i < n; i++) { const x = b.x0 + Math.random() * w, y = b.y0 + Math.random() * h; fx.smoke(x, y, 1, i % 3 ? [.3, .32, .26] : [.24, .4, .07], 2, { d: 1, w: .45, op: .55, life: .7 }); if (i % 2) fx.burst(x, y, 4, G, 8, { life: .4, d: 1 }); }
  fx.chunks(e.x, e.y, Math.min(16, n + 4), 7, .26); fx.flash(fx.at(e.x, e.y, 1.2), Math.max(w, h) * .5, G, .07); cam.shake(.22, near(e.x, e.y));
});
when('unseal', (v, e, run, fx, cam) => { cam.shake(.25); });
when('squeal', (v, e, run, fx) => { fx.ring(fx.at(e.x, e.y + .3, .3), .2, 1.3, G, .22, .8); for (const s of [-.6, 0, .6]) fx.burst(e.x, e.y + .6, 1, G, 8, { a: Math.PI / 2 + s, arc: .1, life: .22 }); });
when('refit', (v, e, run, fx) => { fx.ring(fx.at(e.x, e.y, .2), .4, 2.6, G, .4); fx.burst(e.x, e.y, 20, HOTW, 9, { life: .4 }); });
