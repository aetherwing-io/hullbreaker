import { clamp, damp, hypot, angDiff } from '../../core/math.js';
import { to } from './index.js';
import { turn, done } from '../brain.js';
import { breeze } from './cold.js';

// Kite: five arms and a skin, as broad as a door is high, and nothing that beats. It
// can't fly against the wind. In the calm it rides high and far off, upwind of you. When
// the wind's about to come, so is it: down it drops, nose into it, and as the gust
// comes it tips over and draws its line; and it goes when the wind goes. So the
// snow tells you when, and from where. Knee-high clear under it if you duck, and its
// back is flat and hard: jump, and you're standing on it, and it takes you along.
// It puts up with that for a while. f.x, f.y + f.h / 2 is its middle; f.rot its pitch.
//   states: hang (waits upwind, high up until the gust is near), aim (the line), ride (the strike), spent (downwind, limp, waist high),
//   tack (back upwind, low, past you), carry (somebody on its back), buck (enough of that), fall
const SPAN = 2.1, UP = 5.4, FAR = 9.5, SPEED = 15.5, PATIENCE = 1.9, LOW = 1.25, SOON = 2.7, LOFT = 6.5;
export const kite = {
  hp: 44, w: SPAN * 2, h: .7, points: 240, heat: .1, touch: 0, adapts: false,
  init(run, f) {
    f.jolt = false; f.light = true; f.rot = 0; f.bank = 0; f.bob = run.rng.range(0, 6); f.load = 0; f.far = FAR + run.rng.range(-1.5, 1.5); f.up = UP + run.rng.range(-1, 1.2); f.line = null; f.sick = 0;
    f.back = run.T.addDriven('floor', { x0: f.x - SPAN, y0: f.y + f.h, x1: f.x + SPAN, y1: f.y + f.h, kite: true, live: false });
    f.onHit = (r, q, hurt, at) => { q.vy += (at.vy || 0) * .02; q.vx += (at.vx || 0) * .02; q.sick = Math.min(1, q.sick + hurt * .05); };
    to(f, 'hang');
  },
  onDie(run, f) { f.back.live = false; done(f); },
  onLost(run, f) { f.back.live = false; done(f); },
  step(run, f, dt) {
    if (f.lead) return f.lead(run, f, dt);   // it has somewhere to be (the sledge in chills.js)
    const p = run.p, W = breeze(run), D = W.dir, on = p.on === f.back, cy = f.y + f.h / 2, blow = Math.abs(W.v); let vx = 0, vy = 0, k = 4, rot = 0;
    f.sick = Math.max(0, f.sick - dt * .7); f.face = -D;
    if (f.stun > 0) { f.vx = damp(f.vx, 0, 2, dt); f.vy = damp(f.vy, -6, 3, dt); f.rot += Math.sin(f.t * 21) * dt * 2; if (f.stun < .1) { f.line = null; to(f, 'spent'); } return drift(run, f, dt); }
    // A stumble isn't getting off: only after a moment away does it forget you, and forgive you.
    const away = f.away ?? 9; f.away = on ? 0 : away + dt;
    if (on && f.st !== 'carry' && f.st !== 'buck') { done(f); f.line = null; to(f, 'carry'); if (away > 1.2) { f.load = 0; run.emit('kiteBoard', { x: f.x, y: cy, f }); } }

    follow(run.T, f.line);
    switch (f.st) {
      // Upwind, above, nose into it. Getting there in the calm is all the flying it can do by itself.
      case 'hang': {
        // You've gone in out of the wind. It can't follow you there; the wind has it.
        f.shut = W.open ? 0 : (f.shut || 0) + dt; if (f.shut > 1.2) { vx = D * 9; vy = 5; k = 1.6; rot = -D * .35; if (run.dist(f) > 27 || f.shut > 7) f.dead = f.lost = true; break; }
        const loft = f.loft = damp(f.loft ?? 1, W.soon > SOON ? 1 : 0, 3.4, dt); let wx = p.x + clamp(p.vx, -8, 8) * .45 - D * (f.far + loft * 4); const bend = run.path.bendBetween(wx, p.x); if (bend) wx = bend.x + D * 1.4;   // it won't wait round a corner
        const wy = p.y + f.up + loft * LOFT + Math.sin(f.t * 1.1 + f.bob) * .35, dx = wx - f.x, dy = wy - cy, back = dx * D < -1;   // back: it has to tack upwind
        vx = clamp(dx * 1.5, -12, 12) * (back && blow > .3 ? .15 : 1) + (back ? 0 : W.v * 1.5); vy = clamp(dy * 1.9, -8.5, 5); k = 3.2 + 1.2 * (1 - loft); rot = -D * .1 + clamp(-vx * .02, -.2, .2);
        // Its turn comes with the wind.
        if (W.soon > 0 && W.soon < 1.15 && W.soon > .5 && Math.abs(dx) < 6.5 && Math.abs(dy) < 4.5 && p.st !== 'down' && !run.path.bendBetween(f.x, p.x) && run.sees(f.x, cy, p.x, p.y + 1) && turn(run, f)) { to(f, 'aim'); f.line = plan(run, f, D); run.emit('kiteAim', { x: f.x, y: cy, f, T: W.soon }); }
        break;
      }
      case 'aim': {
        const left = W.soon; if (left > .28) f.line = plan(run, f, D); f.lock = left <= .28;
        vx = -D * 1.6; vy = 1.3; rot = D * -.42 * Math.min(1, f.stT * 2.4); k = 5;
        if (left <= 0) { f.i = 0; to(f, 'ride'); run.emit('kiteRide', { x: f.x, y: cy, f }); }
        else if (left > 1.6) { done(f); to(f, 'hang'); }
        break;
      }
      // Down the line, flat over the deck, and up out of it.
      case 'ride': {
        const L = f.line, v = SPEED * (.55 + .6 * Math.max(blow, .35)), x = f.x + D * v * dt, y = along(L, x, D);
        vx = D * v; vy = (y - cy) / dt; k = 400; rot = clamp(Math.atan2(vy, v), -.6, .6) * D;
        if (!on) strike(run, f, D);
        const w = run.T.ray(f.x + D * SPAN * .6, cy, x + D * (SPAN + .2), cy); if (w && w.nx) { crash(run, f, w, D); return; }
        if ((f.x - p.x) * D > 13 || f.stT > 2.4) { done(f); f.vy = 2; to(f, 'spent'); }
        break;
      }
      // All that wind behind it and none under it. Now is the time.
      case 'spent': {
        const y = floorUnder(run, f) + LOW + Math.sin(f.t * 3.1) * .12; vx = D * Math.max(0, 4 - f.stT * 4) + W.v * 1.5; vy = clamp((y - f.y) * 2.4, -6, 3); k = 3; rot = Math.sin(f.t * 6) * .1;
        if (f.stT > 1.5 && blow < .2) { f.line = null; to(f, 'tack'); }
        break;
      }
      // Back upwind on foot, as it were: low, slow, and right past you.
      case 'tack': {
        const y = floorUnder(run, f) + LOW + Math.sin(f.t * 3.1) * .12; vx = -D * (blow > .3 ? .5 : 5.2); vy = clamp((y - f.y) * 2.4, -4, 4); k = 3; rot = D * .06;
        if ((p.x - f.x) * D > 5 || f.stT > 5) to(f, 'hang');
        break;
      }
      // Somebody's boots. In a gust it goes where the wind goes; in the calm it sags.
      case 'carry': {
        // In the calm it hardly notices you. One gust is what it'll put up with.
        f.load += dt * (blow > .25 ? 1 : .06); vx = D * (blow > .05 ? 1 + 9 * blow : 0); vy = blow > .25 ? 1.2 + blow * 1.8 : clamp((floorUnder(run, f) + .9 - f.y) * 2, -1.5, 1.5); k = 2.6; rot = -D * .06 + Math.sin(f.t * 5) * .03;
        if (f.away > .3) { done(f); to(f, 'spent'); } else if (f.load > PATIENCE) { to(f, 'buck'); run.emit('kiteBuck', { x: f.x, y: cy, f }); }
        const w = run.T.ray(f.x, cy, f.x + D * (SPAN + .3), cy); if (w && w.nx) { crash(run, f, w, D); return; }
        break;
      }
      // Shakes itself for half a second, which is your warning, then rolls over.
      case 'buck': vx = D * 4; vy = -.5; k = 3; rot = Math.sin(f.stT * 44) * .09; f.bank = f.stT > .55 ? Math.min(Math.PI, (f.stT - .55) * 9) : 0; if (f.stT > 1.25) { f.bank = 0; to(f, 'spent'); } break;
    }
    f.vx = damp(f.vx, vx, k, dt); f.vy = damp(f.vy, vy, k, dt); f.rot += angDiff(f.rot, rot) * Math.min(1, dt * 7);
    drift(run, f, dt);
  },
};
// The line: from where it hangs, down to just over a ducked head, along, and out the other side.
function plan(run, f, D) {
  const p = run.p, q = p.on ? { x: p.x + clamp(p.vx, -9, 9) * .3, y: p.y } : run.landing(.8), g = run.T.ground(q.x, q.y + .6), y = (g && q.y - g.y < 3 ? g.y : q.y) + 1.2 + f.h / 2, x0 = f.x, y0 = f.y + f.h / 2;
  const a = clamp(Math.abs(q.x - x0) - 4.2, 2, 8); return { x0, y0, x1: x0 + D * a, y, x2: q.x + D * 3.4, x3: q.x + D * 12, y3: y + 1.6, o: g && q.y - g.y < 3 ? g.o : null, x: q.x, oy: g ? g.y : 0, dy: 0 };
}
const floorUnder = (run, f) => { const g = run.T.ground(f.x, f.y + .6); return g && f.y - g.y < 9 ? g.y : Math.min(f.y, run.p.y + .5); };
const ease = u => u * u * (3 - 2 * u);
// The floor it was drawn over may be moving. Then the line moves with it.
const follow = (T, L) => { if (L?.o?.live) L.dy = T.height(L.o, L.x) - L.oy; };
export function along(L, x, D) {
  const u = (x - L.x0) * D, a = (L.x1 - L.x0) * D, b = (L.x2 - L.x0) * D, c = (L.x3 - L.x0) * D;
  return u < a ? L.y0 + (L.y + L.dy - L.y0) * ease(clamp(u / a, 0, 1)) : u < b ? L.y + L.dy : L.y + L.dy + (L.y3 - L.y) * ease(clamp((u - b) / (c - b), 0, 1));
}
// Its front edge, at chest height. Under it or on top of it there's nothing to hit you.
function strike(run, f, D) {
  const p = run.p, top = p.y + p.h, y0 = f.y, y1 = f.y + f.h; if (p.y > y1 - .35 || top < y0 + .08) return;
  if (Math.abs(p.x - f.x) < SPAN * .82 + p.hw && p.st !== 'dash') run.hurt(1, f.x - D * 2, y0, 'kite');
}
// Into a wall, or the ice: it folds up, and whatever it hit takes it badly too.
function crash(run, f, w, D) {
  done(f); f.stun = 1.7; f.line = null; f.vx = -D * 5; f.vy = 2; if (w.o?.hp) run.crack(w.o, 60); run.emit('kiteCrash', { x: f.x + D * SPAN, y: f.y + f.h / 2, f }); run.shake(f.x, f.y, .3);
}
function drift(run, f, dt) {
  const x = f.x, y = f.y; f.x += f.vx * dt; f.y += f.vy * dt;
  if (f.stun > 0) { const g = run.T.ground(f.x, y + .2, .05); if (g && f.y < g.y + .1) { f.y = g.y + .1; f.vy = 0; } }
  // Solid only for whoever is above it and near, so nobody's map of the level fills up with kites.
  const p = run.p, b = f.back, s = Math.sin(f.rot) * SPAN * .8, up = f.y + f.h, was = b.live;
  b.live = !f.dead && (f.st !== 'buck' || f.stT < .55) && !(f.stun > 0) && Math.abs(p.x - f.x) < SPAN + 2.5 && (p.on === b || p.y > up - .45 && p.y < up + 7);
  if (!was) { b.x0 = f.x - SPAN; b.x1 = f.x + SPAN; b.y0 = up - s; b.y1 = up + s; b.dx = b.dy = 0; } run.T.place(b, f.x - SPAN, up - s, f.x + SPAN, up + s); if (!b.live && p.on === b) p.on = null;
  // The gust pushes at him too, but he's standing on what it carries: where he stands he
  // stays, unless he walks, and never right on the edge. (He gets b.dx with his next step.)
  if (p.on === b) { const at = p.x - (f.x - b.dx); if (f.rel === undefined || Math.abs(p.vx) > .4) f.rel = at; else { f.rel += clamp(clamp(f.rel, .6 - SPAN, SPAN - .6) - f.rel, -1.5 * dt, 1.5 * dt); p.x = f.x - b.dx + f.rel; } } else f.rel = undefined;
  if (f.y < run.kill - 12) f.dead = f.lost = true;
}
