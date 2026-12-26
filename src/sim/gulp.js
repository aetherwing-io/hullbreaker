import { clamp, lerp, smooth, damp, approach } from '../core/math.js';
import { reel, TUNE } from './player.js';
import { loose, lift, ride } from './arm.js';

// THE MEAL. The one rule: every few seconds it swallows, and what's under the teeth is gone.
// The fish stands still in here, and the mouth comes up it by one length (jaw.y); so nobody's floor moves, whatever
// he's doing. Who holds on to the fish goes down with it. Whoever is in the air stays where he is, and the fish slides away
// under him: a jump at the right moment gains him a whole length, and it's how he gets out again when he's inside.
export const GULP = { len: 9, quiet: 6.5, look: 5, shiver: .9, draw: 1.3, open: .3, wide: 1, slide: .85, hold: 3, first: 5, far: 27, throat: [15, 61], end: 4.5, start: -3.4, one: 6.8, sea: 3 };
const RAD = Math.PI / 180, DOWN = -82 * RAD, UP = 5 * RAD, LIVE = -30 * RAD;

export function startGulp(run, L) {
  const back = run.checkpoint.i >= 0, y = back ? run.p.y - 11.5 : GULP.start;
  L.jaw = { y, st: 'quiet', t: 0, n: 0, open: 0, v: 0, len: GULP.len, wait: back ? 5 : GULP.first, dip: 0, in: false, was: false, x0: GULP.throat[0], x1: GULP.throat[1], last: false, top: -1e9 };
  L.lid = run.T.addDriven('block', { x0: GULP.throat[0] - 3, x1: GULP.throat[1] + 3, y0: y - .7, y1: y + .25, slick: true });
  for (const s of L.spines) { s.k = s.long ? 1 : 0; s.load = 0; s.sag = 0; s.f = Array.from({ length: s.n }, () => run.T.addDriven('floor', { x0: 0, x1: 1, y0: -999, y1: -999, plate: s })); shape(run, s, true); }
}
// A spine from its root (x, y), dir -1 or 1, l long. A short one lies along the fish, tip down, till it swallows. A long one always stands
// out, and it bends: by .rise up on its way, and down under whoever is on it.
export const spot = (s, u) => { if (!s.long) { const a = lerp(DOWN, UP, s.k); return { x: s.x + s.dir * Math.cos(a) * s.l * u, y: s.y + Math.sin(a) * s.l * u }; } return { x: s.x + s.dir * s.l * u, y: s.y + s.rise * Math.sin(Math.min(1, u * 1.15) * Math.PI * .62) - s.sag * u ** 1.5 }; };
function shape(run, s, first) {
  s.f.forEach((f, i) => { const a = spot(s, i / s.n), b = spot(s, (i + 1) / s.n), [l, r] = s.dir > 0 ? [a, b] : [b, a]; run.T.place(f, l.x, l.y, r.x, r.y); if (first) f.dx = f.dy = 0; f.live = !s.gone && (s.long || lerp(DOWN, UP, s.k) > LIVE); });
}

export function stepGulp(run, L, dt) {
  const J = L.jaw, p = run.p, to = st => { J.st = st; J.t = 0; run.emit('gulp', { st, n: J.n, x: p.x, y: J.y }); }; J.t += dt; J.v = 0;
  // The last bit of the fish waits for him: he's to see the end from up there.
  // It feels him: whoever stands about on its lip gets the next gulp early.
  J.felt = J.st === 'quiet' && p.on === L.lid && !J.last ? (J.felt || 0) + dt : 0; if (J.felt > .7) J.wait = Math.min(J.wait, J.t);
  if (J.st === 'quiet') { J.open = approach(J.open, 0, dt * 6); if (!J.done && J.t > J.wait && (J.last || J.y < L.crown - 10)) {      // the last two: up to under the crown, and then, when it has asked, all the rest
    J.n++; to('draw'); if (J.asked) J.after = (J.after || 0) + 1; J.len = J.last ? (J.y < L.crown - 6 ? L.crown - 4.5 - J.y : Math.max(GULP.end, Math.max(...[.3, .5, .6, .7, .8].map(u => spot(L.last, u).y)) + 1.2 - J.y)) : J.y < 4 ? GULP.one : p.y - J.y > GULP.far ? GULP.len * 2 : GULP.len; if (!J.last) J.len = Math.min(J.len, L.crown - 9 - J.y); } }
  else if (J.st === 'draw') { if (J.t > GULP.draw) { to('open'); L.lid.live = false; if (p.on === L.lid && !J.last) nip(run, L); } }
  else if (J.st === 'open') { const T = J.n === 1 ? GULP.wide : GULP.open; J.open = Math.min(1, J.t / T); if (J.t > T) { J.from = J.y; to('slide'); } }
  else if (J.st === 'slide') { const T = GULP.slide * Math.sqrt(J.len / GULP.len), y = J.from + J.len * smooth(0, 1, Math.min(1, J.t / T)); J.v = (y - J.y) / dt; J.y = y; if (J.t >= T && !(J.after > 1 && !J.in && p.y > J.y - 1.2)) { to('quiet'); J.wait = J.last ? (J.asked ? .8 : J.y < L.crown - 6 ? .6 : 1e9) : J.n === 1 ? GULP.look : GULP.quiet; J.bit = run.time; bite(run, L); } }
  // It goes past somebody who's holding on: bitten. Whoever has hopped isn't there.
  if (J.v > 0 && !J.last && p.on && p.on !== L.lid && p.st !== 'recover' && p.x > J.x0 && p.x < J.x1 && J.y > p.y - .1 && J.y - J.v * dt <= p.y + .3) nip(run, L);
  J.x1 = damp(J.x1, J.last ? 92 : GULP.throat[1], .8, dt); if (J.last) { const m = (J.x0 + J.x1) / 2, w = (J.x1 - J.x0) * .57; L.lid.x0 = m - w; L.lid.x1 = m + w; }      // for the last bite it opens as wide as it can
  J.dip = damp(J.dip, J.st === 'draw' || J.st === 'open' ? 1 : 0, J.st === 'draw' ? 2.5 : 5, dt);
  if (J.v && J.t < GULP.slide) for (const b of loose(run)) if (b !== p || !(J.after > 1)) { b.y += J.v * dt; if (b === p) p.vy = Math.max(p.vy, -4); }      // once he may hang there and watch it all go down; the next one takes him, hop or no hop
  if (J.v) for (const c of run.pickups) if (!c.cap && !c.heal) c.y += J.v * dt;
  const up = J.st !== 'quiet' || run.time - (J.bit ?? -9) < GULP.hold, over = loose(run).map(b => [b, under(run, b.x, b.y)]);
  for (const s of L.spines) {
    if (!s.long) { const late = clamp((s.y - J.y) * .02, 0, .6); s.k = clamp(s.k + (up && (!s.from || J.n > s.from || J.n === s.from && J.st === 'quiet') && (J.st !== 'draw' || J.t > late) ? dt / .4 : -dt / .9), 0, 1);
      const left = GULP.hold - (run.time - (J.bit ?? -9)), sh = J.st === 'quiet' && up && s.k > .7 && left < GULP.shiver ? 1 - left / GULP.shiver : 0; if (sh) s.k = Math.min(s.k, 1 - .17 * sh);      // tired: it droops before it folds, and still carries. Trembling alone nobody saw
      if (sh && !s.shiver) run.emit('spineShiver', { x: s.x + s.dir * s.l * .5, y: s.y }); s.shiver = sh; }
    const on = p.on?.plate === s ? clamp(Math.abs(p.x - s.x) / s.l, 0, 1) : 0, want = s.long ? s.load * s.each + 1.1 * on * on : 0; s.sagV = ((s.sagV || 0) + ((want - s.sag) * 60 - (s.sagV || 0) * 9) * dt); s.sag = Math.max(-1, s.sag + s.sagV * dt); shape(run, s);
  }
  ride(run); for (const [b, f] of over) if (f?.o.plate && f.o.live) lift(b, run.T.height(f.o, b.x));
  // His head in the lid, with his feet below it: down he goes. A block would push him out at its nearest end, half the jaw away.
  // In the air he counts as tall as he is standing up: that's what he'll do next.
  const K = L.lid, tall = p.on ? p.h : Math.max(p.h, 1.7); if (K.live && p.st !== 'recover' && p.x + p.hw > K.x0 && p.x - p.hw < K.x1 && p.y + tall > K.y0 && p.y < K.y0 + .3) { p.y = K.y0 - tall - .02; p.vy = Math.min(p.vy, 0); p.on = null; if (p.st === 'ground') p.st = 'air'; }
  // Inside or out. In there it's glass on both sides, and out there it's the sea.
  const beside = !J.last && (p.x < J.x0 - 2 || p.x > J.x1 + 2);      // at the end there's no beside any more: every way leads down, and none hurts
  J.in = p.y < J.y - .4 && !beside && p.st !== 'recover'; if (L.lid.live && !J.done && J.in !== J.was) { J.was = J.in; run.emit(J.in ? 'swallowed' : 'out', { x: p.x, y: p.y }); }
  if (J.in) { const x = clamp(p.x, J.x0 + .6, J.x1 - .6); p.x = Math.abs(x - p.x) < .1 ? x : damp(p.x, x, 12, dt); }      // the glass bends him in, it doesn't snap him in
  // A spine bends and folds: whoever is put back where he stood on one falls past it. Only a shelf is a safe spot, the last one he stood on, or the next above the teeth.
  if (p.on?.shelf) L.stood = { x: clamp(p.x, p.on.x0 + .8, p.on.x1 - .8), y: p.on.y0 };
  if (p.st !== 'recover' && !L.shelves.some(f => Math.abs(p.safe.y - f.y0) < .05)) { const f = L.stood?.y > J.y + 1 ? L.stood : above(run, L, J.y + 1); if (f) { p.safe.x = f.x ?? (f.x0 + f.x1) / 2; p.safe.y = f.y ?? f.y0; } }
  const deep = J.y - GULP.len * 3 - 4;      // three lengths down the line pulls him out, and puts him back above the teeth
  if (p.safe.y < J.y + .3 && (!J.in || p.y < deep + 1)) { const f = above(run, L, J.y + 1); if (f) { p.safe.x = (f.x0 + f.x1) / 2; p.safe.y = f.y0; } }
  // It has stopped, and he's still in there: nothing will open again, so the line pulls him out here too.
  if (J.in && !J.last && J.st === 'quiet' && J.t > J.wait + 3 && p.st !== 'recover' && p.st !== 'down') { const f = above(run, L, J.y + 1); if (f) { p.safe.x = (f.x0 + f.x1) / 2; p.safe.y = f.y0; reel(run); } }
  run.arenaKill = J.in || p.st === 'recover' ? deep : J.y - GULP.sea - 2;
  J.top = Math.max(J.top, p.y);
  // On his way in he's behind the near lip, not in front of it (p.z: how far back he's drawn).
  p.z = !p.on && p.st !== 'recover' && !beside && p.y > J.y - 6.5 && p.y < J.y + (J.st === 'quiet' ? -.6 : .6) ? -.3 : 0;
}
// One block, and up he goes, out in front of it.
function nip(run, L) { const p = run.p, J = L.jaw; run.hurt(1, p.x, J.y, 'teeth'); if (p.st === 'down') return; p.on = null; p.st = 'air'; p.stT = 0; p.coyote = 0; p.y = Math.max(p.y, J.y) + .1; p.vy = 21; p.vx *= .3; p.air = p.airDash = 1; p.cutable = false;
  // As high as the next shelf, however far that is: a bite costs a block, and it's also the way back up. What the slide still gives him comes off.
  const gain = J.st === 'open' ? J.len : J.st === 'slide' ? J.from + J.len - J.y : 0, f = above(run, L, p.y + gain + 1); if (f) p.vy = clamp(Math.sqrt(2 * TUNE.gravity * (f.y0 - p.y - gain + 1.8)), 21, 48); if (p.vy > 21) p.air = 0;      // a jump in the middle of that would only slow him down
  run.emit('nip', { x: p.x, y: J.y }); }
const under = (run, x, y) => run.T.ground(x, y + .05, .05);
const above = (run, L, y) => L.shelves.filter(f => f.y0 > y).sort((a, b) => a.y0 - b.y0)[0];
// The teeth meet. Whoever is between them just then gets hurt, and thrown out; it's not him it wants.
function bite(run, L) {
  const J = L.jaw, p = run.p, k = L.lid; run.T.place(k, k.x0, J.y - .7, k.x1, J.y + .25); k.dx = k.dy = 0; k.live = true; run.shake(p.x, p.y, .6); run.emit('jawBite', { x: p.x, y: J.y });
  for (const f of run.foes) if (!f.dead && !f.part && !f.fly && !f.sp && f.y > J.y - 1.6 && f.y < J.y + .3) f.y = J.y + .3;
  if (p.y > J.y - 2 && p.y < J.y + .7 && p.x > k.x0 && p.x < k.x1) { if (!J.last && p.on) return nip(run, L); const low = J.last || p.y + p.h * .5 < J.y - .3; if (low) { p.y = J.y - .75 - p.h; p.on = null; p.vy = Math.min(p.vy, 0); if (p.st === 'ground') p.st = 'air'; } else nip(run, L); }
}
