import { THREE, hook } from '../shared.js';
import { VIEWS, BOLT_VIEWS } from '../foes.js';
import { tex } from '../materials.js';
import { clamp, damp, smooth } from '../../core/math.js';
import { STAR, RING, ORB, GLOW, SMOKE } from '../draw.js';
import { when } from '../events.js';
import { Twin } from './killer.twin.js';
import { BOSS_VIEWS } from '../bosses/index.js';
import { drawClap, drawSaw } from '../guns.js';
import { at } from '../../sim/foes/killer.echo.js';
import { foresee } from '../../sim/foes/killer.js';

// Killer T is drawn as RIG is drawn (killer.twin.js). Here is only what RIG hasn't got: the line
// before a shot, how he comes out of the wall, the cords in the voice box, his green shots.
const WAYS = [];   // where his next shots will go
let V0 = null;   // the whole view: he likes to know how you sit
VIEWS.killer = {
  make(v, f) { const g = new THREE.Group(), t = new Twin(g, v.draw, f.v); return { g, twin: t }; },
  update(v, f, o, dt) {
    const b = f.b, D = v.draw, S = f.st, G = f.g || {}; if (!b) return;
    const seat = f.mode === 'truce' && ['sit', 'look', 'share'].includes(S), arms = f.v === 2;
    if (f.mode === 'truce') b.warm = seat ? f.vent + (Math.abs(f.vent - b.x) < .4 ? .8 : 0) : null;
    o.twin.act(v.run, b, v.cam, dt, { crow: (S === 'crow' || S === 'show' && !f.of) && b.on, bow: S === 'rise' || S === 'honor2', firing: G.st === 'fire', scars: f.scars, size: f.size, turn: f.turn, deep: f.deep || 0, skin: SKIN[v.run.level.id], white: f.flash, over: f.mode === 'under' ? f.line : f.v === 3 ? b.y + .9 : undefined,
      looks: seat && S === 'look' || S === 'wait' && f.stT > 1.4, like: seat && S === 'share' && Number.isFinite(v.run.p.warm) ? V0?.rig : null, holds: S === 'hold', calm: seat || S === 'shift' });
    if (f.scars && !(f.deep > .3) && Math.random() < f.scars * dt * 3) v.fx.burst(b.x, b.y + .7 + Math.random() * .6, 1, G1, 1.5, { life: .6, g: 16 });   // it runs out of him
    if (!f.of && claps.length) drawClaps(v, dt);
    if (f.omen && f.st !== 'dying') { if (!o.omen) { o.g.add(o.g2 = new THREE.Group()); o.omen = new Twin(o.g2, v.draw); } o.g2.visible = true; const k = f.st === 'know' ? clamp(f.stT / .3, 0, 1) : 1; o.omen.omen(v.run, f.omen, v.cam, dt, .12 + .22 * k + .05 * Math.sin(v.t * 40)); } else if (o.g2) o.g2.visible = false;   // you, a moment from now
    if (S === 'after' && f.mode === 'duel' && f.age < 13) track(D, f, Math.min(1, (13 - f.age) / 3));
    if (f.mode === 'puffed') lit(v, f, dt);
    const tip = o.twin.tip, up = f.mode === 'under', cx = Math.cos(f.look), sn = Math.sin(f.look); if (f.deep > .3) return; const tx = tip.x, ty = up ? 2 * f.line - tip.y : tip.y;
    if (G.st === 'tell' || S === 'warned' || S === 'aim' || S === 'fire' && up) {
      const k = S === 'warned' ? clamp(f.stT * 2, 0, 1) : G.k || 0, lock = S === 'aim' ? k > .7 : G.lock && G.T - G.t < .2, a = up ? Math.PI / 2 : f.look, x0 = b.x + Math.cos(a) * .3, y0 = up ? 2 * f.line - b.y - .4 : b.y + 1.2 + sn * .3;
      const n = !arms && !up && G.st === 'tell' ? foresee(v.run, f, WAYS) : 0, c = lock ? [1.2, 2.7, .3] : [.7, 1.9, .16];
      // A shot that turns or falls: its real way, fading out where it gets too far off to say.
      for (let i = 0; i < n; i++) { const w = WAYS[i], m = w.length - 2, open = n > 5 ? .7 : 1; for (let j = 0; j < m; j += 2) D.beam(j ? w[j] : tx, j ? w[j + 1] : ty, w[j + 2], w[j + 3], lock ? .03 + .014 * Math.sin(v.t * 80) : .013 + k * .013, c, (lock ? .95 : .25 + .35 * k) * open * (1 - .75 * j / m), .15); D.glow(w[m], w[m + 1], .14 + k * .12, [.9, 2.2, .2], .5 * k * open, .2); }
      if (!arms && !n) { const q = cast(v.run, x0, y0, a, up ? 9 : 24); D.beam(up ? b.x : tx, up ? y0 : ty, q.x, q.y, lock ? .035 + .02 * Math.sin(v.t * 80) : .014 + k * .014, lock ? [1.2, 2.7, .3] : [.7, 1.9, .16], lock ? .95 : .25 + .35 * k, .15); D.glow(q.x, q.y, .22 + k * .2, [.9, 2.2, .2], .6 * k, .2); }
      const mx = arms ? b.x - Math.sign(cx) * 1.35 : up ? b.x : tx, my = arms ? b.y + 1.25 : up ? y0 : ty; D.sprite(STAR, mx, my, .15 + k * .45, [1.1, 2.6, .3], k, .35, v.t * 7); D.sprite(RING, mx, my, .75 - k * .55, [.6, 1.8, .15], k * .6, .35, 0, .8);
    }
    if (S === 'vent' && Math.random() < .5) v.fx.smoke(tx, ty, 1, [.5, .52, .46], .5, { vy: 2.6, w: .3, op: .6, life: .7 });
    if (seat && Math.sin(v.t * 2.1) > .985) v.fx.smoke(b.x + Math.sign(f.vent - b.x || 1) * .3, b.y + 1.05, 1, [.8, .87, 1], .3, { vy: .5, w: .16, op: .55, life: .9 });
    if (f.beam) { const q = f.beam, k = Math.min(1, q.k * 9) * Math.min(1, (1 - q.k) * 9), j = 1 + Math.sin(v.t * 90) * .14; D.beam(tx, ty, q.x1, q.y1, .26 * k * j, [.35, 1.1, .08], .8, .1); D.beam(tx, ty, q.x1, q.y1, .1 * k * j, [.9, 1.8, .25], 1, .2); D.sprite(STAR, q.x1, q.y1, .8 * k, [1, 2.5, .3], .9, .3, v.t * 11); if (q.wall) v.fx.burst(q.x1, q.y1, 2, [1.2, 2.4, .3], 8, { a: f.look + Math.PI, arc: 1.1, life: .3 }); }
    if (o.rail) { const r = o.rail, k = 1 - r.t / .22; r.t += dt; if (k <= 0) o.rail = null; else { D.beam(r.x0, r.y0, r.x1, r.y1, .3 * k * k, [.5, 1.6, .12], k, .15); D.beam(r.x0, r.y0, r.x1, r.y1, .09 * k, [1.2, 2.2, .6], k, .2); } }
  },
  // Nothing in him was ever joined properly.
  gone(v, f, o) { const fx = v.fx; o.twin.shatter(v, f); fx.smoke(f.x, f.y + .9, 10, [.6, .55, .48], 2.4, { w: .4, r: .5, op: .55, life: .9 }); fx.burst(f.x, f.y + .9, 14, [1.5, .2, .16], 8, { life: .5, g: 14 }); fx.flash(fx.at(f.x, f.y + .9, .4), 1.6, G1, .08); },
};
// The first time, you see whose footsteps those are: yours, from him to you.
function track(D, f, k) {
  let q = null; for (let s = Math.min(f.lag, 1.6); s > .06; s -= .07) { const p = at(f.tape, s), u = 1 - s / Math.max(.2, f.lag); if (q && Math.hypot(p.x - q.x, p.y - q.y) < 3) D.beam(q.x, q.y + .5, p.x, p.y + .5, .05, G2, (.1 + .22 * (1 - u)) * k, -.15, 1); if (p.on) D.glow(p.x, p.y + .08, .3, G2, (.12 + .3 * (1 - u)) * k, -.1); q = p; }
}
// Close enough to see what somebody is doing wrong. hold: ours, until it's over (themes have theirs, and leave this one alone).
function closeup(v, run, a, b, y, least, most) {
  const cam = v.cam, up = Math.max(0, run.p.y - y), want = clamp(Math.max((Math.abs(a - b) + 6.5) / (innerWidth / innerHeight), (up + .5) / .53), least, most), h = cam.hold?.kt ? cam.hold : cam.hold = { kt: true, k: .92 }; h.run = run; h.view = want; h.x = (a + b) / 2; h.y = y + want * .24;
}
const release = v => { if (v.cam.hold?.kt) v.cam.hold = null; };
when('step', (v, e, run) => { if (v.cam.hold?.kt && v.cam.hold.run !== run) release(v); });   // somebody went back to the last checkpoint in the middle of it
// At the lift: the picture goes in till the cage goes up, and the lamp in it falls on him.
function lit(v, f, dt) {
  const w = v.run.lift; if (f.dead) { release(v); return; } if (w?.st === 'go' || !w && f.st === 'lies') { closeup(v, v.run, f.goal, f.goal, f.deck, 21, 21); return; }
  closeup(v, v.run, v.run.p.x, f.x, f.deck, 9, 15); if (w && dt > 0) v.fx.light(v.fx.at(f.goal + 2, f.deck + 2.6, 2.2), [1, .74, .42], 46, 11, Math.max(.03, dt * 2.2));
}
// What he comes out of, level by level.
const SKIN = { itch: [.12, .035, .012], rash: [.2, .03, .012], fever: [.2, .15, .1], chills: [.02, .03, .06], sepsis: [.2, .028, .03] };
function cast(run, x, y, a, len) { let ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len; const b = run.path.bendBetween(x, ex); if (b) { ey = y + (ey - y) * (b.x - x) / (ex - x); ex = b.x; } return run.T.ray(x, y, ex, ey) || { x: ex, y: ey }; }

// ---------------------------------------------------------------- its shots

const G1 = [1, 2.5, .25], G2 = [.5, 1.6, .12], DUST = [.3, .26, .22];
const LOOK = {
  rivet(D, b) { D.streak(b.x - b.vx * .04, b.y - b.vy * .04, b.x + b.vx * .008, b.y + b.vy * .008, .03, .15, G1, 1, .15); D.glow(b.x, b.y, .5, G2, .5, .1); },
  flak(D, b) { D.streak(b.x - b.vx * .03, b.y - b.vy * .03, b.x, b.y, .03, .14, G1, 1 - b.t / b.life * .5, .15); },
  bolt(D, b, t) { let x = b.x, y = b.y; const v = Math.hypot(b.vx, b.vy), c = b.vx / v, s = b.vy / v; for (let i = 1; i < 5; i++) { const j = Math.sin(t * 90 + i * 2.7) * .16, nx = b.x - c * i * .42 - s * j, ny = b.y - s * i * .42 + c * j; D.beam(x, y, nx, ny, .06 - i * .008, [.9, 2.6, .9], 1 - i * .18, .15); x = nx; y = ny; } D.glow(b.x, b.y, .5, G1, .7, .2); },
  dart(D, b) { D.streak(b.x - b.vx * .07, b.y - b.vy * .07, b.x + b.vx * .02, b.y + b.vy * .02, .02, .16, [.8, 2, .7], 1, .15); D.glow(b.x, b.y, .3, G1, .7, .2); },
  missile(D, b, t, v) { const q = Math.hypot(b.vx, b.vy), c = b.vx / q, s = b.vy / q; D.streak(b.x - c * .5, b.y - s * .5, b.x + c * .2, b.y + s * .2, .05, .16, [.9, 2.2, .5], 1, .15); D.streak(b.x - c * 1.1, b.y - s * 1.1, b.x - c * .4, b.y - s * .4, .02, .13, G1, .9, .12); if (Math.random() < .4) v.fx.smoke(b.x - c * .6, b.y - s * .6, 1, [.2, .24, .16], .3, { w: .14, op: .4, life: .45 }); },
  flame(D, b, t) { const u = b.t / b.life; D.sprite(SMOKE, b.x, b.y, .22 + u * .6, [.7 * (1 - u) + .1, 1.7 * (1 - u) + .12, .12], .75 * (1 - u * u), .1, t * 3 + b.life * 9, b.x % 1); D.glow(b.x, b.y, .35 + u * .45, [1, 2.2, .2], .55 * (1 - u), .2); },
  ember(D, b, t) { D.glow(b.x, b.y, .5 + Math.sin(t * 30 + b.x) * .08, G1, .8, .15); D.sprite(ORB, b.x, b.y, .22, G1, 1, .2); D.streak(b.x - b.vx * .06, b.y - b.vy * .06, b.x, b.y, .02, .12, G2, .7, .1); },
  // A place that fills up: that's where it lands.
  mark(D, b, t) { const u = clamp(b.t / b.T, 0, 1), hit = b.t > b.T, r = 1.35; if (hit) return; const n = 1 + .5 * Math.max(0, 1 - b.t / .16); D.sprite(RING, b.x, b.y, r * 2 * n, G2, (.45 + .25 * u) * Math.min(1, b.t / .1), .2, 0, .93); D.sprite(ORB, b.x, b.y, r * 2 * u, G2, .05 + .08 * u, .1); for (let i = 0; i < 3; i++) { const a = t * 5 + i * 2.094; D.sprite(STAR, b.x + Math.cos(a) * r, b.y + Math.sin(a) * r, .3 + .3 * u, G1, .9, .3, a); } },
  wisp(D, b, t) { D.sprite(ORB, b.x, b.y, .85 + Math.sin(t * 13) * .06, [.45, 1.3, .4], 1, .2); for (let i = 0; i < 5; i++) { const a = t * 7 + i * 1.257, r = .5 + Math.sin(t * 23 + i * 4) * .16; D.beam(b.x + Math.cos(a) * .2, b.y + Math.sin(a) * .2, b.x + Math.cos(a + .4) * r, b.y + Math.sin(a + .4) * r, .035, [.8, 2.6, 1], .9, .25); } D.glow(b.x, b.y, 1.1, G2, .4, .05); },
  saw(D, b, t, v) { if (b.held > 0) { const k = 1 - b.held / .35; D.glow(b.x, b.y, .8 + k, G1, .3 + .6 * k, .1); D.sprite(RING, b.x, b.y, 2.2 - 1.2 * k, G1, k, .3, 0, .92); } const s = b.look ||= {}; s.x = b.x; s.y = b.y; s.vx = b.vx; s.vy = b.vy; s.t = b.t; s.life = b.life; s.slow = 0; s.o = b.roll ? b : null; s.nx = 0; s.ny = 1; s.tx = 1; s.ty = 0; s.way = Math.sign(b.vx) || 1; drawSaw(D, v.fx, s, t, SAW); },
  nail(D, b, t) {
    if (!b.stuck) { D.streak(b.x - b.vx * .04, b.y - b.vy * .04, b.x, b.y, .02, .11, G1, 1, .15); return; }
    const c = Math.cos(b.na), s = Math.sin(b.na), w = clamp(b.t / b.wait, 0, 1); D.beam(b.x, b.y, b.x + c * .5, b.y + s * .5, .04, [.9, 1.1, .7], .9, .15); D.glow(b.x + c * .5, b.y + s * .5, .2 + w * .3, G1, .4 + w * .5 * (Math.sin(t * (20 + w * 50)) * .5 + .5), .2);
    if (b.arc) { const n = b.arc, k = 6, x0 = b.x + c * .5, y0 = b.y + s * .5, x1 = n.x + Math.cos(n.na) * .5, y1 = n.y + Math.sin(n.na) * .5; let px = x0, py = y0; for (let i = 1; i <= k; i++) { const u = i / k, j = i === k ? 0 : (Math.random() - .5) * .6, x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u + j; D.beam(px, py, x, y, .06, [1, 2.7, 1], 1, .2); px = x; py = y; } }
    else if (b.t < b.wait) { /* a faint thread shows where the arcs will run */ const n = v0.run.bolts.filter(q => q !== b && q.stuck && q.nail === b.nail && q.x > b.x).sort((p, q) => p.x - q.x)[0]; if (n && Math.hypot(n.x - b.x, n.y - b.y) < 7) D.beam(b.x + c * .5, b.y + s * .5, n.x + Math.cos(n.na) * .5, n.y + Math.sin(n.na) * .5, .014, G2, .3 + .4 * w, .15); }
  },
};
const SAW = { trail: G2, edge: G1, hot: [1.6, 2.6, .9] }, CLAP = { deep: [.03, .12, .02], body: G2, core: [1.8, 2.7, 1.2], thread: G1, light: [.9, 2.4, .4] };
let v0 = null;
BOLT_VIEWS.kt = (v, b) => { v0 = v; (LOOK[b.sh] || LOOK.rivet)(v.draw, b, v.t, v); };
BOLT_VIEWS.kfire = (v, b) => { const D = v.draw, k = Math.min(1, (b.life - b.t) * 3); for (let i = 0; i < 4; i++) { const u = (v.t * 1.7 + i * .25 + b.x) % 1; D.sprite(SMOKE, b.x + Math.sin(i * 2.4 + v.t * 3) * .24, b.y - .2 + u * .8, .3 * (1.2 - u), [.8 * (1 - u), 1.9 * (1 - u), .12], .7 * k * (1 - u), .1, u * 3, i * .2); } D.glow(b.x, b.y, .8, [.8, 2, .15], .5 * k, .1); };

// --------------------------------------------------------------- what it does

const q = (v, e) => v.foes.live.get(e.f), near = (run, e) => Math.hypot(e.x - run.p.x, e.y - run.p.y);
when('ktMove', (v, e, run, fx) => {
  const o = q(v, e); if (!o) return; o.twin.hears(e);
  if (e.move === 'land' || e.move === 'landHard') { for (const s of [-1, 1]) fx.smoke(e.x + s * .3, e.y + .08, 3, DUST, 1.2, { vx: s * 3.4, w: .28, op: .4, life: .45 }); }
  if (e.move === 'jump' || e.move === 'kick') { fx.smoke(e.x, e.y + .1, 4, DUST, 2.4, { w: .3, op: .4, life: .4 }); }
  if (e.move === 'spin') { fx.ring(fx.at(e.x, e.y + .3, 0), .2, 1.5, G1, .22, .7); fx.burst(e.x, e.y + .3, 10, G1, 9, { a: -Math.PI / 2, arc: .7, life: .25 }); }
  if (e.move === 'dash') { fx.burst(e.x, e.y, 14, G1, 13, { a: Math.atan2(-e.dy, -e.dx), arc: .5, life: .28 }); fx.ring(fx.at(e.x, e.y, 0), .3, 1.7, G1, .2, .7); }
});
const HIS = { at: -9 };   // his muzzle light
when('ktFire', (v, e, run, fx, cam) => { q(v, e)?.twin.shoots(e); const p = fx.at(e.x, e.y, .3); fx.flash(p, .8 + Math.random() * .4, G1, .05); fx.glow(HIS, p, G1, 26, 10, run.time); if (e.key === 'RB') { fx.smoke(e.x, e.y, 6, DUST, 3, { w: .35, op: .5, life: .5 }); cam.shake(.2, near(run, e)); } });
when('ktRail', (v, e, run, fx, cam) => { const o = q(v, e); if (o) o.rail = { ...e, t: 0 }; const p = fx.at(e.x0, e.y0, .3); fx.flash(p, 1.3, G1, .08); fx.light(p, G1, 45, 12, .14); fx.burst(e.x1, e.y1, 22, G1, 13, { a: e.a + Math.PI, arc: 1.2, life: .4 }); fx.flash(fx.at(e.x1, e.y1, .3), 1.8, G1, .12); cam.shake(.35, Math.hypot(e.x0 - run.p.x, e.y0 - run.p.y)); for (let i = 0; i < 16; i++) { const u = Math.random(), x = e.x0 + (e.x1 - e.x0) * u, y = e.y0 + (e.y1 - e.y0) * u; fx.spark(fx.at(x, y, .2), fx.dir(x, (Math.random() - .5) * 5, (Math.random() - .5) * 5), G1, .4, .04, 2); if (i % 2) fx.ember(fx.at(x, y, .2), fx.dir(x, 0, .8), G2, .5, .12); } });
// It rips your nails out: you see it has worked your gun out, and which one.
when('ktTear', (v, e, run, fx, cam) => {
  const c = v.foes.hue.A; fx.flash(fx.at(e.x, e.y, .5), 1.7, c, .09); fx.ring(fx.at(e.x, e.y, .4), .3, 2.6, c, .3); fx.light(fx.at(e.x, e.y, 1), c, 30, 9, .16);
  for (const [x, y] of e.nails) { const a = Math.atan2(y - e.y, x - e.x || .01); fx.burst(x, y, 9, c, 13, { a, arc: .5, life: .38 }); }
  fx.burst(e.x, e.y, 12, G1, 9, { life: .35 }); fx.chunks(e.x, e.y, Math.min(5, e.nails.length), 6, .12); cam.shake(.16, near(run, e));
});
// The bolt through all three of them: at once, and gone.
const claps = [];
when('ktClap', (v, e, run, fx, cam) => { claps.push({ pts: e.road, t: 0, life: .34, c: .4, a: 0 }); for (const q of e.road.slice(1)) { fx.burst(q.x, q.y, 12, G1, 11, { life: .3 }); fx.flash(fx.at(q.x, q.y, .3), 1.8, G1, .07); } cam.shake(.35, near(run, e)); });
function drawClaps(v, dt) { for (let i = claps.length - 1; i >= 0; i--) { const s = claps[i]; s.t += dt; if (s.t >= s.life) claps.splice(i, 1); else { const u = s.t / s.life, t = s.t; s.t = (u < .2 ? u : .3 + (u - .2) * .875) * s.life; drawClap(v.draw, v.fx, s, v.t, CLAP); s.t = t; } } }   // RIG's strikes twice. His only once, without the blink between: his and RIG's together flickered too fast for some people's eyes (strobe.mjs)
when('ktVent', (v, e, run, fx) => { fx.smoke(e.x, e.y, 5, [.5, .52, .46], 1.6, { vy: 2, w: .35, op: .6, life: .6 }); });
when('ktThrow', (v, e, run, fx, cam) => { fx.smoke(e.x, e.y - 1.6, 6, DUST, 3, { w: .3, op: .55, life: .45 }); cam.shake(.22); });
when('ktReel', (v, e, run, fx) => { fx.burst(e.x, e.y + 1.9, 10, G1, 9, { a: 1.57, arc: .3, life: .3 }); fx.smoke(e.x, e.y + .2, 5, DUST, 2, { w: .3, op: .45, life: .5 }); });
when('ktScar', (v, e, run, fx, cam) => { fx.flash(fx.at(e.x, e.y, .5), 1.2, G1, .07); fx.burst(e.x, e.y, 16, G1, 9, { life: .7, g: 18 }); fx.chunks(e.x, e.y, 7, 6, .13); cam.shake(.25); });
when('ktFlinch', (v, e, run, fx, cam) => { fx.flash(fx.at(e.x, e.y, .5), 1.8, [2.4, 2.4, 1.6], .08); fx.burst(e.x, e.y, 20, G1, 12, { life: .4 }); fx.chunks(e.x, e.y, 4, 7, .14); cam.shake(.25, near(run, e)); });
when('ktFeint', (v, e, run, fx) => { const f = e.f; fx.burst(f.x + Math.cos(f.look) * 1.3, f.y + 1.2 + Math.sin(f.look) * 1.3, 4, G2, 4, { life: .2 }); });
when('ktGun', (v, e, run, fx) => { const f = e.f, el = run.cells.at(-1) || 'R'; fx.ring(fx.at(f.x, f.y + 1, .3), 2.2, .3, v.foes.hue[el], .4); fx.flash(fx.at(f.x, f.y + 1, .5), 1.8, G1, .12); fx.burst(f.x, f.y + 1.2, 14, G1, 9, { life: .3 }); });
when('nemesisPhase', (v, e, run, fx, cam) => { fx.boom(e.x, e.y + 1, 2.2, G1, { chunks: 9 }); cam.shake(.6); cam.kick = 1; run.stop = Math.max(run.stop, .12); });
when('nemesisHurt', (v, e, run, fx, cam) => { fx.boom(e.x, e.y + 1, 1.6, G1, { chunks: 6 }); cam.shake(.4); });
when('nemesisDown', (v, e, run, fx, cam) => { fx.boom(e.x, e.y + 1, 2.6, G1, { chunks: 10 }); cam.shake(.8); cam.kick = 1; run.stop = Math.max(run.stop, .2); });

// ------------------------------------------------------------- the voice box

// Two cords hang in the middle of each half, floor to ceiling: tendon, not light. Touched, they
// go hot and shiver; then they clap. Afterwards they hang slack and grey till they're ready again.
const ROWS = 26, SIDES = 8, TALL = 19.5;
class Cord {
  constructor(v, path, x, side) {
    const g = this.geo = new THREE.BufferGeometry(), n = (ROWS + 1) * (SIDES + 1), uv = [], ix = [];
    for (let i = 0; i <= ROWS; i++) for (let j = 0; j <= SIDES; j++) uv.push(j / SIDES * .5, i / ROWS * TALL * .22);
    for (let i = 0; i < ROWS; i++) for (let j = 0; j < SIDES; j++) { const a = i * (SIDES + 1) + j, b = a + SIDES + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(n * 3, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n * 3, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
    this.mat = hook(new THREE.MeshStandardMaterial({ map: tex('art/tex/membrane.webp'), normalMap: tex('art/tex/membrane_n.webp', { srgb: false, fall: '#8080ff' }), color: '#e06a58', roughness: .3, metalness: 0, emissive: '#ff6a18', emissiveIntensity: 0, side: THREE.DoubleSide }));
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.castShadow = true; v.scene.add(this.mesh); this.path = path; this.x = x; this.side = side; this.at = new THREE.Vector3();
  }
  // gap: half the distance between the two, at the waist. shiver, thick
  pose(Y, gap, shiver, thick, t) {
    const P = this.geo.attributes.position, N = this.geo.attributes.normal, q = this.path.span(this.x); let k = 0;
    for (let i = 0; i <= ROWS; i++) {
      const u = i / ROWS, bow = Math.sin(Math.min(1, u * 1.25) * Math.PI) ** .7, end = Math.max(0, 1 - i / 3) ** 2 + Math.max(0, 1 - (ROWS - i) / 5) ** 2, x = this.x + this.side * (.22 + gap * (.5 + .5 * bow)) + Math.sin(t * 52 + u * 11 + this.side) * shiver * bow, r = thick * (1 + end * 2.4) * (1 + .14 * Math.sin(u * 40 + this.side)), z = -.35 + .75 * bow;
      for (let j = 0; j <= SIDES; j++, k++) { const a = j / SIDES * Math.PI * 2 + u * 5, c = Math.cos(a), s = Math.sin(a); this.path.at(x + c * r, Y + u * TALL, z + s * r, this.at); P.setXYZ(k, this.at.x, this.at.y, this.at.z); N.setXYZ(k, c * q.c + s * q.s, 0, -c * q.s + s * q.c); }
    }
    P.needsUpdate = N.needsUpdate = true;
  }
  free(v) { v.scene.remove(this.mesh); this.geo.dispose(); this.mat.dispose(); }
}
BOSS_VIEWS.killer = {
  make(v, run, b) {
    const all = b.cords.map(c => [-1, 1].map(s => new Cord(v, run.path, c.x, s))), gap = b.cords.map(() => 1), hot = b.cords.map(() => 0); let t = 0;
    return {
      update(run, b, dt) {
        if (b.f.dead) { for (const q of all.flat()) if (q.mesh.visible) { q.mesh.position.y += dt * 20; if (q.mesh.position.y > 22) q.mesh.visible = false; } return; }   // it's over: they're drawn up
        if (b.f.st === 'show') { const f = b.f, far = f.goal.x - f.goal.way * 6; if (run.stay) closeup(v, run, far, far, f.goal.y, 7.6, 7.6); else closeup(v, run, run.p.x, far, f.goal.y, 10, 19); } else release(v);
        t += dt; const Y = run.level.arena?.y0 ?? 0, off = b.phase === 2;   // a mirror has no use for them: they hang there grey
        b.cords.forEach((c, i) => {
          const tell = c.st === 'touched' ? clamp(c.t / c.wait, 0, 1) : 0, shut = c.st === 'shut'; gap[i] = damp(gap[i], shut ? 0 : c.st === 'touched' ? 1.1 + tell * .25 : off ? .5 : c.st === 'slack' ? .7 : .92, shut ? 60 : 7, dt); hot[i] = damp(hot[i], shut ? 1.6 : tell * tell * 1.1, shut ? 60 : 12, dt);
          for (const q of all[i]) { q.pose(Y, gap[i], c.st === 'touched' ? .015 + .06 * tell : shut ? .03 : .008, c.st === 'slack' ? .1 : .13, t); q.mat.emissive.setRGB(.6 + hot[i] * .7, .11 + hot[i] * .24, .08 - .05 * Math.min(1, hot[i])); q.mat.emissiveIntensity = off ? 0 : c.st === 'slack' ? .12 : .42 + hot[i]; q.mat.color.set(off ? '#6d6660' : '#e06a58'); }
          if (c.st === 'touched' || shut) for (const s of [-1, 1]) v.draw.beam(c.x + s * gap[i], Y + .4, c.x + s * gap[i], Y + 15, .05, [2.4, .9, .15], shut ? .9 : .15 + .5 * tell, .5);
        });
      },
      dispose() { release(v); for (const q of all.flat()) q.free(v); },
    };
  },
};
when('foe', (v, e) => { if (e.f.k === 'killer') V0 = v; });
const HOT = [3, 1.3, .3];
when('gagTouch', (v, e, run, fx) => { for (const s of [-1, 1]) fx.burst(e.x + s, e.y, 6, HOT, 5, { life: .3 }); });
when('gagSnap', (v, e, run, fx, cam) => { fx.flash(fx.at(e.x, e.y, .4), 2.6, HOT, .09); fx.ring(fx.at(e.x, e.y, .3), .4, 4, HOT, .3); for (let i = 0; i < 5; i++) fx.smoke(e.x, e.y - 2 + i * 1.6, 2, [.45, .2, .16], 4, { w: .35, op: .5, life: .5 }); cam.shake(.35, near(run, e)); });
when('gagBite', (v, e, run, fx, cam) => { fx.boom(e.x, e.y, 1.3, G1, { chunks: 8 }); cam.shake(.4, near(run, e)); run.stop = Math.max(run.stop, .06); });
when('ktBorn', (v, e, run, fx, cam) => { fx.smoke(e.x, e.y + 1, e.quick ? 6 : 14, [.42, .1, .09], 3, { w: .5, r: .5, op: .6, life: .7 }); fx.burst(e.x, e.y + 1, e.quick ? 8 : 22, [1.6, .25, .2], 8, { life: .5, g: 14 }); if (!e.quick) cam.shake(.25, near(run, e)); });
when('ktWith', (v, e, run, fx) => { fx.ring(fx.at(e.x, e.y + 2, .2), .4, 7, G1, .5); });
when('ktFlail', (v, e, run, fx) => { for (const s of [-1, 1]) fx.smoke(e.x + s * .35, e.y + .3, 2, DUST, 2.4, { vx: s * 2, w: .2, op: .4, life: .35 }); });
// Somebody in the wall, before he's out of it.
when('ktKnock', (v, e, run, fx, cam) => { const k = 1 + e.n * .35; fx.smoke(e.x, e.y, 4 + e.n * 2, [.42, .06, .04], 1.6 * k, { vy: .5, w: .4, op: .6, life: .7, d: -1.2 }); fx.chunks(e.x, e.y + .2, 3 + e.n, 5 * k, .11); fx.light(fx.at(e.x, e.y + .3, .4), [1, .24, .1], 34 * k, 9, .16); cam.shake(.14 * k); });
when('ktDropped', (v, e, run, fx) => { fx.chunks(e.x, e.y, 3, 4, .1); });
when('ktSplat', (v, e, run, fx, cam) => { for (const s of [-1, 1]) fx.smoke(e.x + s * .5, e.y + .1, 7, DUST, 2, { vx: s * 5, w: .45, op: .55, life: .6 }); fx.chunks(e.x, e.y + .2, 5, 6, .12); cam.shake(.3, near(run, e)); });
when('ktKick', (v, e, run, fx) => { fx.ring(fx.at(e.x, e.y, .2), .4, 2.6, G1, .25); fx.smoke(e.x, e.y, 8, [.5, .52, .46], 4, { w: .4, op: .6, life: .5 }); });
when('ktArm', (v, e, run, fx, cam) => { fx.boom(e.x, e.y, 1.3, G1, { chunks: 12 }); fx.burst(e.x, e.y, 20, [1.6, .2, .16], 9, { life: .6, g: 14 }); cam.shake(.35, near(run, e)); });
when('ktPlant', (v, e, run, fx) => { fx.burst(e.x, e.y + 1.2, 8, G1, 4, { a: Math.PI / 2, arc: 1, life: .3 }); });
when('ktSit', (v, e, run, fx) => { fx.smoke(e.x, e.y + .2, 5, DUST, 1.4, { w: .3, op: .4, life: .6 }); });
when('ktBump', (v, e, run, fx, cam) => { fx.ring(fx.at(e.x, e.y, .3), .3, e.glass ? 3.4 : 2.2, e.glass ? [1.4, 1.7, 1.6] : G1, .28); fx.flash(fx.at(e.x, e.y, .4), 1.4, [1.6, 1.8, 1.4], .07); cam.shake(.2, 0); });
when('ktWind', (v, e, run, fx) => { fx.smoke(e.x, e.y - .9, 4, DUST, 1.2, { w: .25, op: .45, life: .5 }); });
when('ktShove', (v, e, run, fx, cam) => { fx.flash(fx.at(e.x, e.y, .4), 1.1, [1.6, 1.8, 1.4], .06); fx.smoke(e.x, e.y, 6, DUST, 3, { vx: e.dir * 5, w: .3, op: .5, life: .45 }); cam.shake(.22, 0); });
// No breath left.
when('ktPuff', (v, e, run, fx) => { const w = Math.sign(e.x - e.f.b.x) || 1; fx.smoke(e.x, e.y, 5, [.85, .86, .82], 1.1, { vx: w * 2.6, vy: -.4, w: .26, r: .3, op: .75, life: .55 }); });
// It makes room for them: you're thrown back, and you can see by what.
when('ktMake', (v, e, run, fx, cam) => { fx.ring(fx.at(e.x, e.y, .3), .5, 7.5, G1, .45); fx.flash(fx.at(e.x, e.y, .4), 2.2, G1, .1); fx.smoke(e.x, e.y - .8, 10, [.42, .1, .09], 5, { w: .5, op: .55, life: .6 }); cam.shake(.45, near(run, e)); });
