import { clamp, hypot, angDiff, angTo, lerp } from '../../core/math.js';
import { to, bolt, BOLTS } from './index.js';
import { giveToken } from '../director.js';
import { ahead, role, turn } from '../brain.js';
import { framed } from './frame.js';

// Phage: a sniper on six legs. It draws a line at where you'll be, freezes, and
// fires a needle. Point your gun at it and it leaves. Shot mid-hop, it's helpless.
// opts.frozen: its feet have frozen to the floor it's on. It can't leave until that goes.
// f.x, f.y + .75 is the hip plate. f.rot is where the head points; the needle is opposite.
export const phage = {
  hp: 26, w: 1.5, h: 1.5, points: 180, heat: .07, touch: 0,
  init(run, f, o) {
    BOLTS.needle ||= needle;
    f.jolt = false; f.rot = Math.PI / 2; f.nx = 0; f.ny = 1; f.watched = 0; f.sore = 0; f.stand = .8; f.wait = run.rng.range(.3, .8); f.spin = 0;
    f.shape = (x0, y0, x1, y1, r) => capsule(f.x, f.y + .75, f.x + Math.cos(f.rot) * 1.3, f.y + .75 + Math.sin(f.rot) * 1.3, x0, y0, x1, y1, r + .55);   // as wide as the head looks: a shot that touches it counts
    f.onHit = struck;
    if (o.frozen) { // it may be placed while its floe is still growing back
      const T = run.T, g = T.floors.find(q => q.x0 + q.px <= f.x && q.x1 + q.px >= f.x && Math.abs(T.height(q, f.x) - f.y) < 1); if (g) { f.stuck = g; f.perch = { x: f.x, y: T.height(g, f.x), nx: 0, ny: 1, o: g }; f.rested = f.blind = 0; to(f, 'perch'); return; }
    }
    const q = pick(run, f, true);
    if (q) hop(run, f, q); else fall(run, f, 0, 0);
  },
  step(run, f, dt) {
    const p = run.p, q = f.perch, D = run.diagnosis;
    f.sore = Math.max(0, f.sore - dt * 6);
    if (f.st === 'hop') return flying(run, f, dt);
    if (f.st === 'tumble') return tumbling(run, f, dt);
    if (f.st === 'flop') { if (f.on) f.x += f.on.dx, f.y += f.on.dy; f.rot = angTo(f.rot, Math.cos(f.rot) > 0 ? .12 : Math.PI - .12, 9 * dt); if (f.stT > 1.5 || !f.on?.live) leave(run, f); return; }

    // On a perch. If it breaks or swings away, so do we.
    // (Frozen, and nobody near enough to see: then it's still sitting there when somebody is.)
    if (f.stuck && !f.met) { if (Math.abs(p.x - f.x) < 15 && Math.abs(p.y - f.y + 3) < 9.5) f.met = true; if (!f.met) return; }
    if (!q.o.live) { fall(run, f, 0, 0); return; }
    q.x += q.o.dx; q.y += q.o.dy;
    const cx = f.x, cy = f.y + .75, near = hypot(p.x - cx, p.y + 1 - cy), sees = near < 18 && framed(run, cx, cy) && run.sees(cx, cy, p.x, p.y + 1);   // out of the picture is out of sight, for both of you
    role(run, f); // it holds your eye while something else comes round the side
    const aiming = f.st === 'aim' || f.st === 'lock' || f.st === 'cool';
    f.stand += ((aiming ? 1.25 : f.st === 'coil' ? .42 : .8) - f.stand) * Math.min(1, dt * (f.st === 'coil' ? 22 : 9));
    f.x = q.x + q.nx * f.stand; f.y = q.y + q.ny * f.stand - .75;
    const rest = Math.atan2(q.ny, q.nx);
    f.rot = angTo(f.rot, aiming ? f.aim + Math.PI : rest + Math.sin(f.t * 1.7) * .1, (aiming ? 11 : 7) * dt);

    // Being looked at down a barrel is the one thing it can't stand.
    const e = run.eye(), off = Math.abs(angDiff(p.aim, Math.atan2(cy - e.y, cx - e.x)));
    const barrel = sees && off < Math.atan2(1.1, near) && p.st !== 'down';
    f.watched = clamp(f.watched + (barrel ? (run.gun.firing ? 1.5 : 1) : -1.6) * dt, 0, 1);
    const spooked = f.watched > .52 - D * .07 || near < 3 || f.sore > 9;

    if (f.st === 'coil') { if (f.stT > .15) hop(run, f, f.next); return; }
    if (f.st === 'lock') {
      if (f.stT > .3 - D * .02) fire(run, f);
      return; // committed: this is when to shoot it
    }
    if (f.st === 'cool') { if (f.stT > .55) { to(f, 'perch'); f.wait = run.rng.range(.8, 1.6) - D * .12; } return; }
    if (spooked && f.rested > .3) { if (leave(run, f)) return; f.watched = 0; f.sore = 0; }
    f.rested += dt;
    if (f.st === 'perch') {
      f.lost = 0; f.blind = sees && p.y - cy < 4 ? 0 : (f.blind || 0) + dt;
      if (f.blind > 1.1 && f.rested > 1) { leave(run, f); f.blind = 0; return; }
      if (sees && f.stT > f.wait && p.st !== 'down' && p.st !== 'recover' && turn(run, f)) { to(f, 'aim'); f.aim = f.rot + Math.PI; f.shots = D >= 2 ? 2 : 1; run.emit('phageAim', { f }); }
    } else if (f.st === 'aim') {
      const a = lead(run, f, .3);
      f.aim = angTo(f.aim, a, (f.stT < .3 ? 12 : 3 + D * .5) * dt);
      f.blind = sees ? 0 : f.blind + dt;
      if (f.blind > .35) { giveToken(f); to(f, 'perch'); f.wait = .4; f.blind = 0; }
      else if (f.stT > .95 - D * .1) lock(run, f);
    }
  },
};
function lock(run, f) { to(f, 'lock'); run.emit('phageLock', { x: f.x, y: f.y + .75, f }); }
// Where to point so the needle and RIG arrive together. In the air, that's the landing.
function lead(run, f, delay) {
  const p = run.p, cx = f.x, cy = f.y + .75, t = hypot(p.x - cx, p.y - cy) / 40 + delay;
  const L = p.on || p.st !== 'air' ? { x: p.x + clamp(p.vx, -11, 11) * t, y: p.y + (p.on ? 0 : clamp(p.vy, -8, 8) * t) } : run.landing(Math.max(t, .12));
  return Math.atan2(L.y + .85 - cy, L.x - cx);
}
function fire(run, f) {
  const c = Math.cos(f.aim), s = Math.sin(f.aim), x = f.x + c * .95, y = f.y + .75 + s * .95;
  bolt(run, 'needle', x, y, c * 40, s * 40, { r: .14, life: 1.1 });
  run.emit('phageShot', { x, y, a: f.aim, f });
  if (--f.shots > 0) { f.aim = angTo(f.aim, lead(run, f, .26), .5); to(f, 'lock'); }
  else { giveToken(f); to(f, 'cool'); }
}
function struck(run, f, hurt, at) {
  f.sore += hurt;
  if (f.st === 'hop') { fall(run, f, f.vx * .35 + (at.vx || 0) * .09, 5); f.spin = Math.sign(f.vx || 1) * -13; run.emit('phageTumble', { x: f.x, y: f.y + .75, f }); }
  else if (f.st === 'tumble' || f.st === 'flop') f.hp -= hurt * .7;
}
function leave(run, f) {
  if (f.stuck) { if (f.stuck.live && f.perch) return false; f.stuck = null; }
  const q = pick(run, f); giveToken(f); f.on = null;
  if (!q) return false;
  f.next = q; f.watched = 0; if (f.perch && f.st !== 'flop') to(f, 'coil'); else hop(run, f, q);
  return true;
}
function hop(run, f, q) {
  f.from = { x: f.x, y: f.y + .75, rot: f.rot }; f.perch = q; f.next = null; to(f, 'hop');
  f.T = clamp(hypot(q.x - f.x, q.y - f.y) / 16, .4, .85);
  run.emit('phageHop', { x: f.x, y: f.y + .75, f });
}
function flying(run, f, dt) {
  const q = f.perch; q.x += q.o.dx; q.y += q.o.dy;
  const k = clamp(f.stT / f.T, 0, 1), a = f.from, bx = q.x + q.nx * .8, by = q.y + q.ny * .8, out = Math.sin(k * Math.PI);
  const x = lerp(a.x, bx, k) + (q.nx + f.nx) * out * .7, y = lerp(a.y, by, k) + (q.ny + f.ny) * out * .5 + out * 1.1;
  f.vx = (x - f.x) / dt; f.vy = (y - .75 - f.y) / dt; f.x = x; f.y = y - .75;
  // Head first off the wall, legs first onto the next one.
  f.rot = k < .45 ? angTo(f.rot, Math.atan2(f.vy, f.vx), 14 * dt) : angTo(f.rot, Math.atan2(q.ny, q.nx), 16 * dt);
  if (k >= 1) { f.nx = q.nx; f.ny = q.ny; f.vx = f.vy = 0; f.stand = .5; f.rested = 0; f.blind = 0; f.watched = 0; to(f, 'perch'); f.wait = run.rng.range(.45, .9) - run.diagnosis * .1; run.emit('phageLand', { x: q.x, y: q.y, f }); }
}
function fall(run, f, vx, vy) { giveToken(f); f.perch = null; f.on = null; f.vx = clamp(vx, -9, 9); f.vy = vy; f.spin = 5; to(f, 'tumble'); }
function tumbling(run, f, dt) {
  f.vy = Math.max(f.vy - 46 * dt, -22); const py = f.y;
  const w = run.T.ray(f.x, f.y + .75, f.x + f.vx * dt + Math.sign(f.vx) * .5, f.y + .75); if (w) f.vx *= -.4;
  f.x += f.vx * dt; f.y += f.vy * dt; f.rot += f.spin * dt;
  const g = f.vy < 0 && run.T.ground(f.x, py + .3, .02);
  if (g && f.y + .3 <= g.y) { f.y = g.y - .3; f.on = g.o; f.nx = 0; f.ny = 1; f.vx = f.vy = 0; to(f, 'flop'); run.emit('phageFlop', { x: f.x, y: g.y, f }); }
}

// Everywhere a phage could stand near RIG, and how much it would like to.
const under = o => o.look === 'plate' ? 1.25 : o.look === 'rib' ? .9 : .6;
function pick(run, f, first) {
  const p = run.p, T = run.T, e = run.eye(), cx = f.x, cy = f.y + .75;
  let best = null, bs = -Infinity;
  const next = ahead(run, 2).at(-1); // it wants to be looking down on where you're going
  const mates = run.foes.filter(q => q !== f && q.k === 'phage' && !q.dead && q.perch);
  const near = T.floors.filter(o => o.live && o.x1 + o.px > p.x - 14 && o.x0 + o.px < p.x + 14);
  const go = (x, y, nx, ny, o) => {
    const bx = x + nx * 1.1, by = y + ny * 1.1, dx = bx - p.x, dy = by - (p.y + 1), d = hypot(dx, dy), h = hypot(bx - cx, by - cy);
    if (d > 17 || Math.abs(dx) > 13.5 || dy > 9.5 || dy < -4 || d < 4 || (!first && h < 3)) return;
    if (x < 1.5 || x > run.path.length - 1.5 || run.path.bends.some(b => Math.abs(b.x - x) < 1.5)) return;
    if (T.solid(bx, by) || T.solid(x + nx * 2.1, y + ny * 2.1)) return;
    if (ny < 0) { const g = T.ground(x, y - .1, 0); if (g && g.y > y - 2.7) return; }
    if (ny > 0) { const g = T.ground(x, y + 2.6, 0); if (g && g.y > y + .3) return; }
    let s = -Math.abs(d - 8.5) * .32 + clamp(dy, -4, 6) * .42 + run.rng.range(0, 1.1);
    s += (ny > 0 ? -.9 : .5) + (next ? clamp(9 - hypot(bx - next.x, by - next.y - 4), 0, 5) * .35 : clamp(dx, -5, 5) * .08);
    if (!run.sees(bx, by, p.x, p.y + 1)) s -= 5;
    s -= Math.max(0, .7 - Math.abs(angDiff(p.aim, Math.atan2(by - e.y, bx - e.x)))) * (first ? 1.5 : 7);
    s -= Math.max(0, h - 11) * .5; if (first) s -= h * .5;
    if (T.ray(cx + f.nx * .4, cy + f.ny * .4, bx, by)) s -= 4;
    for (const q of near) if (q !== o || ny < 0 === cy > y) if (crosses(T, q, cx, cy, bx, by)) s -= 1.6;
    for (const q of mates) { if (hypot(q.perch.x - x, q.perch.y - y) < 3.4) s -= 6; if (Math.sign(q.x - p.x) !== Math.sign(dx)) s += .7; }
    if (s > bs) { bs = s; best = { x, y, nx, ny, o }; }
  };
  for (const o of near) {
    const a = o.x0 + o.px, b = o.x1 + o.px;
    const n = Math.max(1, Math.round((b - a - 2) / 2.4));
    for (let i = 0; i <= n; i++) { const x = b - a < 2.4 ? (a + b) / 2 : lerp(a + 1, b - 1, i / n), y = T.height(o, x); go(x, y - under(o), 0, -1, o); go(x, y, 0, 1, o); }
  }
  for (const o of T.blocks) {
    if (!o.live || o.hp) continue;
    const a = o.x0 + o.px, b = o.x1 + o.px, l = o.y0 + o.py, u = o.y1 + o.py; if (b < p.x - 14 || a > p.x + 14 || u < p.y - 5 || l > p.y + 11) continue;
    for (let y = Math.max(l + 1.1, p.y - 3); y < Math.min(u - .8, p.y + 10); y += 1.9) { go(a, y, -1, 0, o); go(b, y, 1, 0, o); }
    for (let x = Math.max(a + 1, p.x - 13); x < Math.min(b - 1, p.x + 13); x += 2.6) go(x, l, 0, -1, o);
  }
  return bs > -9 ? best : null;
}

// Hopping through a deck is allowed, but it looks like cheating.
function crosses(T, o, x0, y0, x1, y1) {
  const a = T.height(o, x0) - y0, b = T.height(o, x1) - y1; if (a * b >= 0) return false;
  const x = x0 + (x1 - x0) * a / (a - b); return x > o.x0 + o.px && x < o.x1 + o.px;
}

// Needles quiver in whatever they hit.
const needle = { wall(run, b, w) { b.x = w.x; b.y = w.y; b.still = b.harmless = b.stuck = true; b.a = Math.atan2(b.vy, b.vx); b.vx = b.vy = 0; b.through = true; b.t = 0; b.life = 1.4; run.emit('needleStick', { x: w.x, y: w.y, nx: w.nx, ny: w.ny }); } };

// Closest approach of a moving circle to a capsule (ax, ay)-(bx, by), or null.
export function capsule(ax, ay, bx, by, x0, y0, x1, y1, r) {
  const n = Math.max(1, Math.ceil(hypot(x1 - x0, y1 - y0) / .3)), ex = bx - ax, ey = by - ay, l = ex * ex + ey * ey || 1;
  for (let i = 0; i <= n; i++) {
    const x = lerp(x0, x1, i / n), y = lerp(y0, y1, i / n), k = clamp(((x - ax) * ex + (y - ay) * ey) / l, 0, 1);
    if (hypot(ax + ex * k - x, ay + ey * k - y) < r) return { x, y };
  }
  return null;
}
