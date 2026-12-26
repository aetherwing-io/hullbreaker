import { clamp, damp, hypot } from '../../core/math.js';
import { to, bolt } from './index.js';
import { BOLTS } from '../registry.js';
import { move } from '../body.js';
import { sense, role, turn, done, travel, nerve, stay, know, ahead } from '../brain.js';

// Bulwark: a walking wall. Nothing gets through the front but blasts and arc,
// so go over it or behind it; it turns like a door. Its friends know to walk
// in its shadow. It crowds you toward an edge, and only then rams. Batter the
// shield off and it kicks the thing at you. { asleep: dir } dozes on its feet,
// facing that way, until RIG is in front of it, nearly touches it or shoots it. Caught
// from behind it's startled for a moment first. Its back is soft: harmless to touch,
// and shots there hurt three times as much. { dozy: 1 } sleeps through shots on the shield
// until it's gone; a level may clear the flag sooner.
const HEAVY = know({ jump: 3.6, speed: 8, run: 3.5, g: 50, w: .9, h: 2.5, through: false });
export const SHIELD = 48;

export const bulwark = {
  hp: 58, w: 1.9, h: 2.6, points: 320, heat: .14, touch: 1,
  init(run, f, o) {
    f.hw = HEAVY.w; f.shield = SHIELD * (1 + run.diagnosis * .15); f.full = f.shield; f.cool = 1; f.turnT = 0; f.press = 0; f.recoil = 0; f.on = null;
    f.guard = (r, q, at, els, dmg = 4) => block(r, q, at, els || 'R', dmg);
    f.shieldAt = () => covers(f) ? f.x + f.dir * 1.05 : null;   // where it stands: fire breaks on it
    if (f.asleep) f.dir = Math.sign(f.asleep); to(f, o.st || 'drop');
  },
  onDie(run, f) { done(f); },
  onHit(run, f, hurt, at) { f.asleep = 0; if (at && !at.blast && at.vx * f.dir > 0) f.hp -= hurt * 2; },   // the dark side is the soft side: from behind it hurts three times as much
  step(run, f, dt) {
    const p = run.p, T = run.T, s = sense(run, f), q = role(run, f), n = nerve(run), bare = f.shield <= 0;
    f.cool -= dt; f.recoil = damp(f.recoil, 0, 9, dt); f.touch = ['asleep', 'startled', 'dazed', 'spent', 'shed'].includes(f.st) || s.dx * f.dir < 0 ? 0 : 1;   // only its front hurts to touch
    if (f.y < run.kill - 8) { f.dead = f.lost = true; return; }
    if (f.stun > 0) { f.vx = damp(f.vx, 0, 10, dt); fall(T, f, dt); return; }
    const want = Math.sign(s.dx) || f.dir;
    switch (f.st) {
      case 'drop': fall(T, f, dt); if (f.on) { if (!f.asleep) { run.emit('slam', { x: f.x, y: f.y, f, v: 1 }); run.shake(f.x, f.y, .3); } to(f, f.asleep ? 'asleep' : 'march'); } return;
      case 'asleep': f.vx = 0; stay(T, f, dt); f.cool = .5; if (!f.asleep || !(run.fusing > 0) && s.sees && s.d < (s.dx * f.dir > 0 ? 10 : 2.5) && s.seenT > .25) { f.asleep = 0; run.emit('wake', { x: f.x, y: f.y + 1.4, f }); to(f, s.dx * f.dir < 0 ? 'startled' : 'march'); } return;
      case 'startled': f.vx = 0; stay(T, f, dt); if (f.stT > .6) to(f, 'march'); return;   // caught from behind: awake, and still facing the wrong way

      // Come round like a door: the shield's edge-on for a moment.
      case 'turn': {
        const T0 = (bare ? .3 : .85) - n * .3; f.vx = damp(f.vx, 0, 12, dt); stay(T, f, dt); f.swing = clamp(f.stT / T0, 0, 1);
        if (f.stT > T0 * .5 && f.dir !== f.goal) f.dir = f.goal;
        if (f.stT > T0) { f.swing = 0; f.turnT = 0; to(f, 'march'); }
        return;
      }
      case 'march': {
        const level = Math.abs(s.above) < 2.6 && Math.abs((T.ground(p.x, p.y + .3)?.y ?? p.y) - f.y) < 2.2, v = (bare ? 6.2 : HEAVY.run) + n * 1.3;
        if (f.on && want !== f.dir && Math.abs(s.dx) > .5 && s.above > -1.6) { f.turnT += dt; if (f.turnT > .25 - n * .12) { f.goal = want; to(f, 'turn'); return; } } else f.turnT = 0;
        // He's below and on his way up: this is my deck. Stand off from where he'll arrive and wait.
        if (f.on && !f.nav?.prep && s.above < -1.6) {
          if (!f.post || run.time > f.postT) { f.postT = run.time + .5; const a = ahead(run, 5).find(a => a.o === f.on || Math.abs(a.y - f.y) < .6 && Math.abs(a.x - f.x) < 16); f.post = a ? { x: a.x } : null; f.lost4 = a ? 0 : (f.lost4 || 0) + .5; }
          if (f.post || f.lost4 < 4) {
            const at = f.post ? f.post.x : p.x, side = Math.sign(f.x - at) || 1, d = f.post ? at + side * 4.6 - f.x : 0, face = -side;
            if (face !== f.dir && Math.abs(f.x - at) > .6) { f.turnT += dt; if (f.turnT > .3) { f.goal = face; to(f, 'turn'); return; } } else f.turnT = 0;
            f.vx = damp(f.vx, clamp(d * 2, -v * .7, v * .7), 6, dt); stay(T, f, dt); f.press = 0; return;
          }
        }
        if (!level || !f.on || f.nav?.prep) {
          const r = travel(run, f, { x: s.land.x, y: s.land.y }, dt, { ab: HEAVY, speed: v, prep: .42 - n * .1, accel: 18, stop: 1.2 });
          if (r === 'land') { run.emit('slam', { x: f.x, y: f.y, f, v: .8 }); run.shake(f.x, f.y, .24); f.recoil = 1; }
          f.press = 0; return;
        }
        if (bare) { // nothing left to hide behind but anger
          f.vx = damp(f.vx, Math.abs(s.dx) > 6 ? f.dir * v : 0, 6, dt); stay(T, f, dt);
          if (Math.abs(s.dx) < 7.5 && f.cool < 0 && f.dir === want && turn(run, f)) to(f, 'brace');
          return;
        }
        // Close the gap, a step at a time. How much deck has he left behind him?
        const room = space(T, p.x, f.y, f.dir), gap = Math.abs(s.dx);
        f.vx = damp(f.vx, gap > 3.1 ? f.dir * v * (s.aimed && s.shot ? .8 : 1) : 0, 7, dt); stay(T, f, dt);
        f.press = gap < 8 ? f.press + dt : Math.max(0, f.press - dt);
        f.room = room;
        if (f.cool < 0 && gap < 7.5 && (room < 5.2 || f.press > 1.1 - n * .7) && turn(run, f)) to(f, 'brace');
        return;
      }
      // The tell: rocks back, lifts the wall, vents.
      case 'brace': {
        f.vx = damp(f.vx, -f.dir * 1.2, 5, dt); stay(T, f, dt);
        if (f.stT > (bare ? .42 : .74 - n * .24)) { f.vx = f.dir * (13 + n * 2.5); f.far = clamp(Math.abs(s.dx) + 3.4, 5, 10.5); f.sx = f.x; to(f, 'ram'); run.emit('ram', { x: f.x, y: f.y, f }); }
        return;
      }
      case 'ram': {
        const was = f.vx, ok = stay(T, f, dt), gone = Math.abs(f.x - f.sx);
        if (f.wall) { done(f); run.shake(f.x, f.y, .5); run.emit('slam', { x: f.x + f.dir * f.hw, y: f.y + 1.2, f, v: 1.4, wall: true }); f.recoil = 1; if (f.shield > 0) { f.shield -= f.full * .35; if (f.shield <= 0) shed(run, f); } to(f, 'dazed'); f.vx = -f.dir * 3; return; }
        if (!ok || gone > f.far || f.stT > 1) { done(f); f.vx = ok ? was : 0; f.teeter = !ok; to(f, 'spent'); run.emit('slam', { x: f.x + f.dir, y: f.y, f, v: .8 }); return; }
        f.vx = f.dir * (13 + n * 2.5); return;
      }
      // Shield edge buried in the deck. Its back is all yours.
      case 'spent': case 'dazed': {
        f.vx = damp(f.vx, 0, 6, dt); stay(T, f, dt); if (!f.on) { to(f, 'drop'); return; }
        if (f.stT > (f.st === 'dazed' ? 1.5 : 1.05) - n * .35) { f.cool = 1.2 - n * .6; f.press = 0; f.teeter = false; to(f, 'march'); }
        return;
      }
      // Lost it. Stagger, look at it, and boot it down the deck.
      case 'shed': {
        f.vx = damp(f.vx, 0, 6, dt); stay(T, f, dt);
        if (f.stT > .5 && f.slab && !f.slab.gone) { if (want === f.dir) { f.slab.vx = f.dir * (13 + n * 3); f.slab.hot = true; run.emit('kickSlab', { x: f.x + f.dir, y: f.y + .4, f }); } f.slab = null; }
        if (f.stT > .85) { f.cool = .4; to(f, 'march'); }
        return;
      }
    }
  },
};
function fall(T, f, dt) { f.vy = Math.max(f.vy - HEAVY.g * dt, -28); move(T, f, dt); if (f.on) f.vy = 0; }
// Metres of deck beyond him in the direction we're pushing.
function space(T, x, y, dir) { for (let d = .5; d < 9; d += .5) { if (T.solid(x + dir * d, y + .8)) return d; const g = T.ground(x + dir * d, y + .6, 0); if (!g || y - g.y > 1.6) return d; } return 9; }

const covers = f => f.shield > 0 && !(f.st === 'turn' && f.swing > .2 && f.swing < .8);
function block(run, f, at, els, dmg) {
  if (!covers(f) || at.blast || els === 'A') return false;
  const v = hypot(at.vx, at.vy) || 1, front = (at.x - f.x) * f.dir > -.15 || at.vx * f.dir < -v * .5, above = at.vy < -v * .72 || at.y > f.y + f.h * .93 && at.vy < 0;
  if (!front || above || at.vx * f.dir > 0) return false;
  if (!f.dozy) f.asleep = 0; f.shield -= dmg * .19 * (els.includes('A') ? 1.6 : 1); f.recoil = Math.min(1, f.recoil + .16); f.flashS = .07;
  if (f.shield <= 0) shed(run, f);
  return true;
}
function shed(run, f) {
  f.shield = 0; f.asleep = 0; done(f); f.guard = null; f.flash = .1;
  f.slab = bolt(run, 'slab', f.x + f.dir * 1.5, f.y + .12, 0, 0, { r: .1, life: 9, through: true, stay: true, harmless: true, air: true, dir: f.dir, rot: 0, w: 1.15, seed: f.id });
  run.emit('shed', { x: f.x + f.dir, y: f.y + 1.2, f }); run.stop = Math.max(run.stop, .05); run.shake(f.x, f.y, .35); to(f, 'shed');
}

// The loose shield: slides along the deck, flattens whoever is in the way, drops
// off edges. Shoot it and it goes back the way it came.
BOLTS.slab = {
  step(run, b, dt) {
    const T = run.T, p = run.p;
    for (const s of run.shots) if (!s.gone && !s.harmless && Math.abs(s.x - b.x) < 1.3 && s.y > b.y - .3 && s.y < b.y + .75 && (b.hot || Math.abs(b.vx) > 1)) { b.vx += Math.sign(s.vx) * (s.dmg || 1) * .75; run.emit('ping', { x: s.x, y: s.y, vx: s.vx, vy: s.vy }); if (!(s.pierce > 0)) s.gone = true; }
    if (!b.hot && !b.air && b.vx === 0 && b.t > .1) return false;
    const fast = Math.abs(b.vx);
    b.vx -= Math.sign(b.vx) * Math.min(fast, 5 * dt); b.vy -= 50 * dt; b.dir = Math.sign(b.vx) || b.dir;
    let nx = b.x + b.vx * dt, ny = b.y + b.vy * dt; const wall = T.solid(nx + Math.sign(b.vx) * b.w, b.y + .3);
    if (wall) { b.vx *= -.55; nx = b.x; run.emit('slam', { x: b.x + b.dir * b.w, y: b.y + .3, v: .5 }); }
    const g = T.ground(nx, b.y + .35, 0); b.air = true;
    if (g && ny <= g.y + .12) { ny = g.y + .12; b.vy = 0; b.air = false; }
    b.x = nx; b.y = ny;
    if (fast > 3.5) {
      if (Math.abs(p.x - b.x) < b.w + p.hw * .5 && p.y < b.y + .5 && p.y + p.h > b.y - .2) run.hurt(1, b.x - Math.sign(b.vx) * 2, b.y, 'slab');
      for (const f of run.foes) if (!f.dead && f !== b.last && f.k !== 'part' && f.k !== 'iris' && Math.abs(f.x - b.x) < b.w + f.w * .4 && Math.abs(f.y - b.y) < 1 && b.t > .7) { b.last = f; run.strike(f, 22, 'R', { x: b.x, y: b.y + .3, vx: b.vx, vy: 4, blast: true }); b.vx *= .75; }
    } else if (!b.air) { b.hot = false; b.life = Math.min(b.life, b.t + 2.5); }
    if (b.y < run.kill - 8) b.gone = true;
    return false;
  },
};
