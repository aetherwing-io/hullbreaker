import { clamp, damp, hypot } from '../../core/math.js';
import { to, bolt, overlap } from './index.js';
import { BOLTS } from '../registry.js';
import { move } from '../body.js';
import { framed } from './frame.js';
import { sense, role, turn, done, travel, nerve, stay, predict, ahead, jumpTo, nav, route, cover, mind, know } from '../brain.js';

// Mast: a sac of gas on three legs. It doesn't shoot at you, it shoots at where
// you're going to stand: your landing, the end of your run, your next ledge.
// Shoot the pods down. Get close and it backs off, dropping one at your feet.
// Its throat swells before every lob and strains there, lit, till it goes. Lit means
// it's a bomb: shots hold the lob back a little, and killing it then takes everything
// near it along. It stays lit for half a second after a lob, while it drains.
// { post: 1 } never leaves its spot.
const SQUAT = know({ jump: 6, speed: 11.5, run: 5, g: 44, w: .55, h: 2.4 });
const RIPE = .3, HOLD = .2;                                      // how full is a bomb; the longest shots can hold a lob back
const PG = 26;                                                   // pods hang in the air

export const mast = {
  hp: 28, w: 1.5, h: 3.2, points: 220, heat: .1, touch: 0,
  init(run, f, o) { f.hw = SQUAT.w; f.cool = run.rng.range(.2, .6); f.swell = 0; f.held = 0; f.aim = Math.PI / 2; f.on = null; to(f, o.st || 'drop'); },
  onDie(run, f) {
    done(f); if (!f.ripe) return;
    // What it has already let go of still lands: killing it doesn't take back the lob.
    const pods = run.foes.filter(q => q.k === 'pod' && !q.dead); for (const q of pods) q.ghost = true;
    run.emit('throat', { x: f.x, y: f.y + 2.3, f }); run.burst(f.x, f.y + 1.4, 4.6, 80, f.lastHit?.els || 'R'); for (const q of pods) q.ghost = false;
  },
  onHit(run, f, hurt) {
    if (f.ripe && f.hp <= 0) run.emit('throatGone', { x: f.x, y: f.y + 2.3, f });   // before the kill, so the body is left without its throat
    if (f.ripe && f.st === 'swell') { const k = Math.min(hurt * .02, HOLD - f.held); f.held += k; f.stT -= k; } else f.sore = (f.sore || 0) + hurt;
  },
  step(run, f, dt) {
    const p = run.p, T = run.T, s = sense(run, f), q = role(run, f), n = nerve(run);
    f.cool -= dt; f.sore = Math.max(0, (f.sore || 0) - dt * 9);
    if ((f.nudged = Math.max(0, (f.nudged || 0) - dt)) === 0 && Math.abs(p.vx) > 3 && p.st !== 'down' && overlap(f, p)) { f.nudged = .7; run.emit('mastBump', { x: f.x, y: f.y + 1.6, f, v: p.vx }); }   // somebody runs right through its legs: it doesn't hurt him, but it notices
    f.swell = damp(f.swell, f.st === 'swell' ? 1 : 0, f.st === 'swell' ? 4 : 2.4, dt); f.ripe = f.swell > RIPE;
    if (f.y < run.kill - 8) { f.dead = f.lost = true; return; }
    if (f.stun > 0) { f.vx = damp(f.vx, 0, 10, dt); fall(T, f, dt); return; }
    switch (f.st) {
      case 'drop': fall(T, f, dt); if (f.on) { run.emit('thud', { x: f.x, y: f.y, f, v: .7 }); to(f, 'set'); } return;

      case 'set': {
        f.vx = damp(f.vx, 0, 10, dt); stay(T, f, dt); if (!f.on) { to(f, 'drop'); return; }
        f.dir = Math.sign(s.dx) || 1;
        if (!f.post) if (s.d < 5.4 && f.stT > .1 || f.sore > 13 && s.d < 13) { f.goal = retreat(run, f, s); f.sore = 0; if (s.d < 5.4 && n > .2) lob(run, f, f.x + Math.sign(s.dx) * 1.4, f.y, true); to(f, 'flee'); return; }
        const L = shot(run, f, p.x, p.y);
        if (Math.abs(s.dx) > 17 || s.above > 9 || s.above < -13 || !L || !shown(run, f, s, dt)) {
          if (f.stT > .3 && !f.post && !(f.rest > f.t)) { const g = perch(run, f); if (run.level.framed && g && hypot(g.x - f.x, g.y - f.y) < 1.2) f.rest = f.t + 1.5; else { f.goal = g; to(f, 'walk'); } }   // nowhere better than here? Then it stays put for a while
          return;
        }
        if (f.cool < 0 && turn(run, f)) { f.n = 0; f.held = 0; to(f, 'swell'); run.emit('swell', { x: f.x, y: f.y + 1.2, f }); }
        return;
      }
      case 'walk': case 'flee': {
        const flee = f.st === 'flee', r = f.goal ? travel(run, f, f.goal, dt, { ab: SQUAT, speed: SQUAT.run * (flee ? 1.6 : 1) + n * 1.5, prep: flee ? .1 : .2, accel: 34, stop: .4 }) : 'there';
        if (r === 'land') run.emit('thud', { x: f.x, y: f.y, f, v: .4 });
        if (Math.abs(f.vx) > .5) f.dir = Math.sign(f.vx);
        if (f.on && (r === 'there' || f.stT > (flee ? 2.4 : 3.2))) { if (flee) f.cool = Math.min(f.cool, .3); to(f, 'set'); }
        return;
      }
      // The tell: the sac fills, the funnel comes round to where it's going.
      case 'swell': {
        const T0 = f.due = 1 - n * .24; f.vx = damp(f.vx, 0, 12, dt); stay(T, f, dt);
        const G = f.n ? second(run, f) : predict(run, 1.05), a = shot(run, f, G.x, G.y); if (a) { f.aim = Math.atan2(a.vy, a.vx); f.spot = { x: G.x, y: G.y }; }
        if (f.sore > 15) { f.sore = 0; done(f); f.cool = .9; to(f, 'set'); return; }
        if (f.stT > (f.n ? .26 : T0)) {
          if (a) lob(run, f, G.x, G.y); f.n++; f.stT = 0; f.held = 0;
          if (f.n > Math.min(2, run.diagnosis) || !a) { done(f); f.cool = 2.2 - n * 1.2; to(f, 'set'); }
        }
        return;
      }
    }
  },
};
function fall(T, f, dt) { f.vy = Math.max(f.vy - SQUAT.g * dt, -28); move(T, f, dt); if (f.on) f.vy = 0; }
const mouth = f => ({ x: f.x + Math.cos(f.aim) * .5, y: f.y + 3.15 });
function shot(run, f, x, y) {
  const m = mouth(f), T = run.T;
  if (run.path.bendBetween(f.x, x) && Math.abs(f.x - x) > 14) return null;
  for (const lift of [2.2, 4.5]) {
    const v = jumpTo(m, x, y + .2, PG, { speed: 15, jump: 15, lift }); if (!v) continue;
    let ok = true, px = m.x, py = m.y;
    for (let i = 1; i < 12 && ok; i++) { const t = v.t * i / 12, nx = m.x + v.vx * t, ny = m.y + v.vy * t - PG * t * t / 2; if (T.ray(px, py, nx, ny)) ok = false; px = nx; py = ny; }
    if (ok) return v;
  }
  return null;
}
// The second pod goes where the first one sends him: up the route, or behind him.
function second(run, f) {
  const p = run.p, a = ahead(run, 1)[0], m = mind(run);
  if (f.n % 2 && a && Math.abs(a.x - p.x) < 12 && a.y - p.y < 8) return { x: a.x, y: a.y };
  const x = p.x + (m.vx > 1 ? -4 : m.vx < -1 ? 4 : -Math.sign(f.x - p.x) * 4), g = run.T.ground(x, p.y + 1); return { x, y: g ? g.y : p.y };
}
// Ledges near enough to reach, at a good range, out of his line of fire if possible.
// Nobody is hit from outside the picture, where a level asks for that. And when RIG leaps
// up it takes the picture a moment to follow, so it has to have been in it for a while.
function shown(run, f, s, dt) {
  if (!run.level.framed) return true;
  f.inside = framed(run, f.x, f.y + 1) && s.above > -6.5 ? (f.inside || 0) + dt : 0; return f.inside > .4;
}
function perch(run, f, away = 0) {
  const G = nav(run, SQUAT), p = run.p, c = cover(run, f, 14); let best = null, bs = -Infinity;
  if (c && !away && Math.abs(c.x - p.x) > 6) return { x: c.x, y: c.y };
  for (const s of G.S) {
    if (s.o.bar || s.x1 < p.x - 17 || s.x0 > p.x + 17 || Math.abs(s.lo - p.y - 2) > 10) continue;
    for (const x of [clamp(p.x - 10.5, s.x0 + .7, s.x1 - .7), clamp(p.x + 10.5, s.x0 + .7, s.x1 - .7)]) {
      const y = s.lo, d = hypot(x - p.x, y - p.y); if (d < 6 || d > 18) continue;
      const v = -Math.abs(d - 10.5) * .5 - Math.abs(x - f.x) * .22 - Math.abs(y - f.y) * .3 + (y > p.y + 1 ? 1.5 : 0) - (away && Math.sign(x - p.x) !== away ? 6 : 0) + (run.sees(x, y + 1, p.x, p.y + 1) ? 0 : -1);
      if (v > bs) { const r = route(run, f, { x, y, on: s.o }, SQUAT); if (r && !r.partial) { bs = v - r.cost * .3; best = { x, y, on: s.o }; } }
    }
  }
  return best;
}
const retreat = (run, f, s) => perch(run, f, -Math.sign(s.dx) || 1) || { x: f.x - (Math.sign(s.dx) || 1) * 7, y: f.y };

function lob(run, f, x, y, quick) {
  const v = quick ? { vx: (x - f.x) * 1.6, vy: 5 } : shot(run, f, x, y); if (!v) return;
  const m = mouth(f), g = run.T.ground(x, y + .6);
  run.addFoe('pod', m.x, m.y, { vx: v.vx, vy: v.vy, mark: g ? { x, y: g.y } : null, eta: v.t || .5 });
  run.emit('lob', { x: m.x, y: m.y, a: f.aim, f });
}

// The pod is a creature of its own so that everything that can shoot can shoot it.
export const pod = {
  hp: 3, w: .62, h: .62, points: 15, heat: .01, touch: 0, adapts: false,
  init(run, f, o) { f.vx = o.vx; f.vy = o.vy; f.jolt = false; f.keep = true; },
  onDie(run, f) { run.emit('podPop', { x: f.x, y: f.y + .3 }); },
  step(run, f, dt) {
    const px = f.x, py = f.y; f.vy = Math.max(f.vy - PG * dt, -22); f.x += f.vx * dt; f.y += f.vy * dt;
    const p = run.p, w = run.T.ray(px, py + .3, f.x, f.y + .3), g = f.vy < 0 && run.T.ground(f.x, py + .02, .02);
    if (hypot(p.x - f.x, p.y + .85 - f.y - .3) < .85) return splash(run, f, f.x, run.T.ground(f.x, f.y + .5)?.y ?? f.y);
    if (g && f.y <= g.y) return splash(run, f, f.x, g.y);
    if (w) { f.x = w.x + w.nx * .3; f.vx = 0; if (w.ny > 0) return splash(run, f, f.x, w.y); }
    if (f.y < run.kill - 6) f.dead = f.lost = true;
  },
};
function splash(run, f, x, y) { f.dead = f.lost = true; gas(run, x, y, 2.1 + nerve(run) * .5, 4.6 + nerve(run) * 1.6); }

// Gas: rolls out along the ledge, sits, thins. A moment in it is free. Fire sets it off.
export function gas(run, x, y, r, life) {
  for (const b of run.bolts) if (b.k === 'gas' && !b.gone && Math.abs(b.x - x) < 1.4 && Math.abs(b.y - y) < 1) { b.life = b.t + life; b.R = Math.min(3.2, Math.max(b.R, r) + .3); return b; }
  run.emit('gas', { x, y, r }); return bolt(run, 'gas', x, y, 0, 0, { r: .1, R: r, life, through: true, stay: true, still: true, harmless: true, soak: 0 });
}
BOLTS.gas = {
  step(run, b, dt) {
    const p = run.p, end = b.life - b.t; b.r = b.R * clamp(b.t / .55, .05, 1) * clamp(end / .8, 0, 1);
    b.thick = clamp((b.t - .3) / .3, 0, 1) * clamp(end / .8, 0, 1);
    const u = (p.x - b.x) / (b.r * 1.15), v = Math.max(0, p.y - b.y) / (b.r * .75);
    const inside = b.thick > .6 && u * u + v * v < 1 && p.y > b.y - 1.6;
    b.soak = inside ? b.soak + dt : Math.max(0, b.soak - dt * 2);
    if (b.soak > .26) { run.hurt(1, b.x, b.y, 'gas'); b.soak = 0; }
    for (const s of run.shots) if (!s.gone && s.els?.includes('B') && Math.abs(s.x - b.x) < b.r && s.y > b.y - .3 && s.y < b.y + b.r * .8 && b.thick > .3) { b.gone = true; run.burst(b.x, b.y + .6, b.R * 1.3, 20, 'B'); break; }
    if (b.t > b.life) b.gone = true;
    return false;
  },
};
