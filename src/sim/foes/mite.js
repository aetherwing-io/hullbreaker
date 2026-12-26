import { clamp, hypot, angDiff } from '../../core/math.js';
import { to } from './index.js';
import { mind, sense, predict, route, jumpTo, turn, done, nerve, cover, note, lead, know } from '../brain.js';

// Mite: a plate crawler. Every solid thing is a rim it can run all the way
// round, top, sides and underneath. The swarm splits to both sides of you
// (under the ledge, or over your head), then leaps in pairs: one from where
// you're looking, one from behind, timed for where the first makes you go.
// Kill one and the rest break for cover. Big ones carry two small ones: crumbs. Those are easily missed, so
// a crumb bites only in its leap, never by a touch, and glows for all of SAYS before it.
// { den: 1 } circles the ledge it lands on, top and underside, until RIG comes near;
// { den: 2 } keeps to the top and paces.
// { den: 2, yard: 1.2 } no further than that from where it landed: a heap, or a row. It minds RIG only
// once it sees him, so not through a gate, and from { wake: 3.5 } metres. Until then the swarm leaves it be too.
const HOP = know({ jump: 5.2, speed: 12.5, run: 7, g: 46, w: .3, h: .7 });
const G = HOP.g, UP = [0, -Math.PI / 2, Math.PI, Math.PI / 2], NX = [0, 1, 0, -1], NY = [1, 0, -1, 0];
const SAYS = .48;
const THICK = { plate: 1.25, rib: .95 };

export const mite = {
  hp: 7, w: .95, h: .7, points: 60, heat: .03, touch: 1,
  init(run, f, o) {
    const r = run.rng, z = f.size = o.size || (r.chance(.12 + run.diagnosis * .05) ? 1.55 : r.chance(.35) ? .72 : 1);
    f.w *= z; f.h *= z; f.hw = f.w / 2; f.hp *= z > 1.3 ? 3.4 : z < .9 ? .55 : 1; f.points = Math.round(60 * z);
    f.speed = r.range(6.4, 8) * (z > 1.3 ? .72 : z < .9 ? 1.18 : 1); f.side = r.sign(); f.hold = r.range(.1, .45); f.cw = f.dir = r.sign();
    f.up = 0; f.o = null; f.e = 0; f.scare = 0; f.wait = 0; to(f, o.st || 'drop');
  },
  onDie(run, f) {
    done(f);
    if (f.size > 1.3) for (const s of [-1, 1]) run.addFoe('mite', f.x + s * .2, f.y + .3, { size: .72, vx: s * run.rng.range(4, 7), vy: run.rng.range(9, 13), scare: .5, crumb: true, touch: 0 });
    // A quick kill rattles the ones who saw it.
    const n = nerve(run);
    for (const q of run.foes) if (q.k === 'mite' && q !== f && !q.dead && q.o && q.st !== 'wind' && hypot(q.x - f.x, q.y - f.y) < 5.5) { q.scare = run.rng.range(.55, 1) * (1.15 - n * .7); q.cw = q.dir = away(run, q); done(q); }
  },
  step(run, f, dt) {
    const p = run.p, T = run.T, S = swarm(run);
    if (f.st === 'drop' || f.st === 'leap') return fly(run, f, dt);
    const o = f.o;
    if (!o || !o.live) { let g; loose(f); return; }
    f.ax += o.dx; f.ay += o.dy;
    f.up += angDiff(f.up, UP[f.e]) * Math.min(1, dt * 15);
    f.hold -= dt; f.scare -= dt;
    if (f.y < run.kill - 6) { f.dead = f.lost = true; return; }
    if (f.stun > 0) { seat(f); return; }
    if (f.st === 'wind') {
      f.vx = f.vy = 0; seat(f);
      if (f.stT > f.tell) spring(run, f);
      return;
    }
    if (f.st === 'hop') { seat(f); if (f.stT > .13) { const v = f.leap; done(f); launch(run, f, v, 'drop'); run.emit('hop', { x: f.x, y: f.y, f }); } return; }

    if (f.den && !(f.scare > 0)) {
      if (!(run.fusing > 0) && hypot(p.x - f.x, p.y - f.y) < (f.wake || 5.5) && (!f.yard || run.sees(f.x, f.y + .5, p.x, p.y + 1))) f.den = 0;
      else { if (f.den === 2 && f.e === 0) { const R = box(T, f.o), k = f.yard || 99, c = f.yardX ??= f.ax; if ((f.cw > 0 ? Math.min(R.x1, c + k) - f.ax : f.ax - Math.max(R.x0, c - k)) < .5) f.cw = -f.cw; } f.dir = f.cw; crawl(run, f, f.speed * .55 * dt * f.cw); f.vx = f.speed * .55 * f.cw * (f.e === 0 ? 1 : f.e === 2 ? -1 : 0); seat(f); return; }
    }
    // Where to?
    const s = sense(run, f);
    // He's on the move and about to come down in reach: meet him. Otherwise form up.
    if (f.hold < 0 && !(f.scare > 0) && S.snap < 0 && mind(run).camp < .8 && !s.safe && (s.air || Math.abs(p.vx) > 7)) {
      const L = s.land, d = hypot(L.x - f.ax, L.y - f.ay);
      if (d > 1.2 && d < 7.8 && L.y - f.ay < 4.6 && (f.e !== 2 || L.y < f.ay - .5) && s.sees && turn(run, f, .5)) { S.snap = .85 - nerve(run) * .6; note(run, f); f.dir = Math.sign(L.x - f.ax) || 1; wind(f, .3, 1); return; }
    }
    let v = f.speed * (1 + nerve(run) * .25), go = 0;
    if (f.scare > 0) { go = f.cw; v *= 1.45; if (Math.abs(s.dx) > 11 && f.e === 0) f.scare = 0; }
    else {
      const slot = S.slot(f);
      if (slot) go = steer(run, f, slot);
      else { f.ready = false; go = seek(run, f, s, dt); }
      if (f.st !== 'run') return;
    }
    if (go) { f.cw = f.dir = go; crawl(run, f, v * dt * go); }
    f.vx = go * v * (f.e === 0 ? 1 : f.e === 2 ? -1 : 0); f.vy = f.e === 1 ? -go * v : f.e === 3 ? go * v : 0;
    if (!f.ready && !go && f.e === 0) f.dir = Math.sign(s.dx) || 1;
    seat(f);
  },
};

// ---------------------------------------------------------------- the crawl
const low = o => (o.slabby ? o.y0 + o.py : -1);
const isBlock = (T, o) => T.blocks[o.id] === o;
function box(T, o) {
  const b = isBlock(T, o), x0 = o.x0 + o.px, x1 = o.x1 + o.px, th = THICK[o.look] || .6;
  return { b, x0, x1, top: x => (b ? o.y1 + o.py : T.height(o, x)), bot: x => (b ? o.y0 + o.py : T.height(o, x) - th) };
}
// Move d along the rim (positive is clockwise: right on top, down on the right).
function crawl(run, f, d) {
  const T = run.T, s = Math.sign(d); let left = Math.abs(d), guard = 0;
  while (left > 1e-4 && guard++ < 5) {
    const R = box(T, f.o), e = f.e;
    if (e === 0 || e === 2) {
      const dir = e === 0 ? s : -s, nx = f.ax + dir * left, y = e === 0 ? R.top(nx) + .3 : R.bot(nx) - .3;
      const wall = T.solid(nx + dir * .12, y);
      if (wall && wall !== f.o) { f.o = wall; f.e = dir > 0 ? 3 : 1; f.ax = dir > 0 ? wall.x0 + wall.px : wall.x1 + wall.px; f.ay = y; return; }
      const end = dir > 0 ? R.x1 : R.x0, over = (nx - end) * dir;
      if (over <= 0) { f.ax = nx; f.ay = e === 0 ? R.top(nx) : R.bot(nx); return; }
      if (e === 0) { const g = T.ground(end + dir * .15, R.top(end) + .4, 0); if (g && g.o !== f.o && Math.abs(g.y - R.top(end)) < .45) { f.o = g.o; f.ax = end + dir * .16; f.ay = g.y; return; } }
      f.ax = end; f.e = dir > 0 ? 1 : 3; f.ay = e === 0 ? R.top(end) : R.bot(end); left = over;
    } else {
      const dir = e === 1 ? -s : s, x = e === 1 ? R.x1 : R.x0, ny = f.ay + dir * left; f.ax = x;
      const out = e === 1 ? .25 : -.25, wall = T.solid(x + out, ny + dir * .12);
      if (wall && wall !== f.o) { f.o = wall; f.e = dir > 0 ? 2 : 0; f.ax = x + out; f.ay = dir > 0 ? wall.y0 + wall.py : wall.y1 + wall.py; return; }
      if (dir < 0) { const g = T.ground(x + out, f.ay - .02, 0); if (g && g.o !== f.o && g.y >= ny) { f.o = g.o; f.e = 0; f.ax = x + out; f.ay = g.y; return; } }
      const end = dir > 0 ? R.top(x) : R.bot(x), over = (ny - end) * dir;
      if (over <= 0) { f.ay = ny; return; }
      f.ay = end; f.e = dir > 0 ? 0 : 2; left = over;
    }
  }
}
// The box everyone shoots at sits off the surface, whichever way up it is.
function seat(f) { const h = f.h * .5; f.x = f.ax + NX[f.e] * h; f.y = f.ay + NY[f.e] * h - h; f.on = f.o; }
// Distance clockwise round the rim from RIG's feet to a point on it, and the whole way round.
function rim(T, o, e, x, y) {
  const R = box(T, o), w = R.x1 - R.x0, h = Math.max(.5, R.top(R.x1) - R.bot(R.x1)), H = Math.max(.5, R.top(R.x0) - R.bot(R.x0)), L = 2 * w + h + H;
  return [e === 0 ? x - R.x0 : e === 1 ? w + clamp(R.top(R.x1) - y, 0, h) : e === 2 ? w + h + R.x1 - x : 2 * w + h + clamp(y - R.bot(R.x0), 0, H), L];
}
function away(run, f) { const p = run.p, s = Math.sign(f.x - p.x) || 1; return f.e === 0 ? s : f.e === 2 ? -s : f.e === 1 ? 1 : -1; }

// ------------------------------------------------------------------ the swarm

// One plan for all of them, made once a step: who goes to which side, whose turn it is.
function swarm(run) {
  const m = mind(run); let S = m.swarm;
  if (!S) S = m.swarm = { frame: -1, beat: .5, snap: 0, first: 1, alone: 0, ranks: new Map(), slot(f) { return this.ranks.get(f); } };
  if (S.frame === run.frame) return S;
  const p = run.p, T = run.T, dt = Math.min(.1, run.time - (S.t ?? run.time)), n = nerve(run); S.t = run.time; S.frame = run.frame;
  const home = S.home = p.on || T.ground(p.x, p.y + .3)?.o, at = home && T.ground(p.x, p.y + .3);
  S.level = at && p.y - at.y < 4;
  const all = run.foes.filter(f => f.k === 'mite' && !f.dead && f.o && !(f.den && f.wake) && !(f.scare > 0) && f.st !== 'leap' && f.st !== 'drop' && f.st !== 'hop');
  // Anyone on his ledge, or within a jump of him, is in the ring.
  const ring = !S.level ? [] : all.filter(f => f.st === 'wind' || f.o === home && Math.abs(f.ax - p.x) < 13 || f.e === 0 && Math.abs(f.ay - at.y) < .6 && Math.abs(f.ax - p.x) < 9);
  S.ranks.clear();
  if (ring.length) {
    // Your side is the side you're on, unless you've been sent across.
    for (const f of ring) { const s = sideOf(T, home, f, p); if (f.cross > run.time && s !== f.side) continue; f.side = s; f.cross = 0; }
    const open = m.face > 0 ? -1 : 1, right = ring.filter(f => f.side > 0), left = ring.filter(f => f.side < 0);
    // Even up the sides, a little heavier behind him. Whoever's nearest the edge goes round.
    const wantR = Math.round(ring.length * (open > 0 ? .56 : .44));
    if (ring.length === 1) { const f = ring[0]; if (f.side !== open && sense(run, f).aimT > .3 && f.st === 'run') send(run, f); }
    else if ((S.even = (S.even || 0) - dt) <= 0) {
      const a = right.length > wantR + .5 ? right : left.length > ring.length - wantR + .5 ? left : null;
      if (a) { const f = a.filter(q => q.st === 'run').sort((x, y) => Math.abs(y.ax - p.x) - Math.abs(x.ax - p.x))[0]; if (f) { send(run, f); S.even = .4 - n * .2; } }
    }
    for (const side of [1, -1]) {
      const c = side !== open && cover(run, ring[0]); let r = c && (c.x - p.x) * side > 2 ? Math.abs(c.x - p.x) : 3.5 - n * .5;
      // The first on each side stays where it can jump: on top, or on the lip. The rest queue underneath.
      const edge = side > 0 ? home.x1 + home.px - p.x : p.x - home.x0 - home.px; if (r + .5 > edge) r = edge > 2.4 ? edge - .75 : edge + .1;
      ring.filter(f => f.side === side).sort((a, b) => dist(T, home, a, p, side) - dist(T, home, b, p, side)).forEach(f => { r += f.w * .5; S.ranks.set(f, { side, r }); r += f.w * .5 + .35; });
    }
  }
  // Pairs. The one in front goes first and draws his eye.
  S.beat -= dt; S.snap -= dt;
  // Anyone with a clear jump at him counts, whatever they're standing on.
  const pack = S.level ? all.filter(f => f.st === 'run' && f.hold < 0 && (f.ready || f.e !== 2 && hypot(f.ax - p.x, f.ay - p.y) < 7.5 && Math.abs(f.ax - p.x) > 1.4 && p.y - f.ay < 4 && sense(run, f).sees)) : [];
  const set = side => pack.filter(f => (f.ax - p.x) * side > 0).sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0];
  if (S.beat <= 0 && pack.length && !(p.hurtT > 0)) {
    const open = m.face > 0 ? -1 : 1, front = set(-open), back = set(open), one = front || back; S.alone += dt;
    if (front && back) {
      const [a, b] = S.first > 0 ? [front, back] : [back, front];
      if (turn(run, a, .5) && turn(run, b, .5)) {
        wind(a, .36 - n * .08, 1); wind(b, .36 - n * .08 + .27 - n * .1, 2); S.first = -S.first; S.beat = 1.25 - n * .7; S.alone = 0; S.pairs = (S.pairs || 0) + 1;
        run.emit('chitter', { x: a.x, y: a.y, f: a }); note(run, a);
      } else { done(a); done(b); }
    } else if (one && S.alone > (all.length > 1 ? 1.1 : .5) - n * .4 && turn(run, one, .5)) { wind(one, .46 - n * .1, 1); S.beat = 1.4 - n * .6; S.alone = 0; }
  }
  return S;
}
const send = (run, f) => { f.side = -f.side; f.cross = run.time + 2.4; };
function wind(f, t, k) { f.tell = f.crumb ? Math.max(t, SAYS) : t; f.pairK = k; f.ready = false; to(f, 'wind'); }
function sideOf(T, home, f, p) {
  if (f.o !== home || f.e === 0) return Math.sign(f.ax - p.x) || f.side;
  const [a, L] = rim(T, home, f.e, f.ax, f.ay), [b] = rim(T, home, 0, p.x, 0); return ((a - b) % L + L) % L < L / 2 ? 1 : -1;
}
function dist(T, home, f, p, side) {
  if (f.o !== home) return Math.abs(f.ax - p.x);
  const [a, L] = rim(T, home, f.e, f.ax, f.ay), [b] = rim(T, home, 0, p.x, 0), cw = ((a - b) % L + L) % L; return side > 0 ? cw : L - cw;
}

// Along the rim to a place in the ring, never past RIG's boots: round the far
// side and underneath, or over his head if that's a long way.
function steer(run, f, slot) {
  const p = run.p, T = run.T, home = mind(run).swarm.home;
  const D = slot.side * slot.r;
  if (f.o !== home || isBlock(T, home) && home.y1 - home.y0 > 14) {   // same deck, different plate
    const d = p.x + D - f.ax; f.dir = Math.sign(p.x - f.x) || 1;
    f.ready = Math.abs(d) < 1.6 && (f.x - p.x) * slot.side > 1; if (Math.abs(d) < .25) return 0;
    if ((f.x - p.x) * slot.side < 0 && f.e === 0) return over(run, f, slot);
    return f.e === 0 ? Math.sign(d) : f.e === 2 ? -Math.sign(d) : f.e === 1 ? -1 : 1;
  }
  const [a, L] = rim(T, home, f.e, f.ax, f.ay), [b] = rim(T, home, 0, clamp(p.x, home.x0 + home.px, home.x1 + home.px), 0);
  const me = ((a - b) % L + L) % L, r = Math.min(slot.r, L * .44), want = slot.side > 0 ? r : L - r, d = want - me;
  f.ready = Math.abs(d) < 1.3 && f.e !== 2;
  const wrong = slot.side > 0 ? me > L * .5 : me < L * .5;
  if (wrong && f.e === 0 && Math.abs(d) > 13) return over(run, f, slot);
  f.dir = f.e === 0 ? Math.sign(p.x - f.x) || 1 : f.cw;
  return Math.abs(d) < .22 ? 0 : Math.sign(d);
}
function over(run, f, slot) {
  const p = run.p, x = p.x + slot.side * (slot.r + .5), g = run.T.ground(x, p.y + 1.5);
  if (g && f.hold < .4 && Math.abs(f.x - p.x) < 8) { const v = jumpTo({ x: f.ax, y: f.ay }, x, g.y, G, { speed: 14, jump: 7, lift: 4.4 }); if (v) { f.leap = v; f.hold = .3; to(f, 'hop'); return 0; } }
  const d = p.x + -slot.side * 4 - f.ax; return Math.abs(d) < .3 ? 0 : Math.sign(d);
}

// Not there yet: crawl, climb and hop toward him by the ledges.
function seek(run, f, s, dt) {
  const p = run.p, T = run.T, R = box(T, f.o);
  if ((f.wait -= dt) > 0) return f.way || 0;
  f.wait = .12;
  // Close enough to spring straight onto his ledge? From any surface but the underside.
  const L = s.land, sx = L.x + (Math.sign(f.x - L.x) || 1) * run.rng.range(2.6, 4.4), g = T.ground(sx, L.y + .6);
  if (f.e !== 2 && g && f.hold < .5 && Math.abs(g.y - L.y) < .7 && g.o !== f.o && hypot(sx - f.ax, g.y - f.ay) < 9) {
    const v = jumpTo({ x: f.ax, y: f.ay }, sx, g.y, G, { speed: HOP.speed, jump: HOP.jump, lift: .8 });
    if (v && clear(T, f, v, g.o)) { f.leap = v; to(f, 'hop'); f.way = 0; return 0; }
  }
  if (f.e === 1 || f.e === 3) { // on a wall: up if he's up, unless the top's a dead end
    const up = f.e === 1 ? -1 : 1; if (f.climb === undefined || run.rng.chance(.02)) f.climb = p.y > f.ay - 2 ? 1 : -1; return f.way = up * f.climb;
  }
  f.climb = undefined;
  if (f.e === 2) { const a = Math.abs(f.ax - R.x0), b = Math.abs(f.ax - R.x1); return f.way = (p.x > f.ax ? a > 60 || b < a + 6 : b < a) ? -1 : 1; }
  const h = route(run, { x: f.ax, y: f.ay, on: f.o }, { x: p.x, y: L.y }, HOP);
  if (!h) return f.way = 0;
  if (h.kind === 'walk') { const x = h.last ? h.tx : h.tx + (h.side || 0) * .6; return f.way = Math.abs(x - f.ax) < .2 ? (h.partial ? up(run, f, R) : 0) : Math.sign(x - f.ax); }
  if (Math.abs(h.x - f.ax) > .35) return f.way = Math.sign(h.x - f.ax);
  if (h.kind === 'drop') { if (h.through) { f.ay -= .05; f.o = null; f.vx = 0; f.vy = -2; f.skip = R.b ? null : f.on; to(f, 'drop'); return 0; } return f.way = h.side; }
  const v = jumpTo({ x: f.ax, y: f.ay }, h.tx, h.ty, G, { speed: HOP.speed * 1.1, jump: HOP.jump + .5, lift: h.lift || .55 });
  if (v) { f.leap = v; to(f, 'hop'); }
  return f.way = 0;
}
// No way on foot: find a wall and go up it.
function up(run, f, R) { const p = run.p; if (p.y < f.ay + 2) return 0; return f.gone ||= run.rng.sign(); }
function clear(T, f, v, goal) { let x = f.ax + NX[f.e] * .2, y = f.ay + .3; for (let i = 1; i <= 8; i++) { const t = v.t * i / 9, nx = f.ax + v.vx * t, ny = f.ay + .3 + v.vy * t - G * t * t / 2; if (T.ray(x, y, nx, ny)) return false; if (ny < y) { const g = T.ground(nx, y - .3, 0); if (g && g.y > ny - .3 && g.o !== goal) return false; } x = nx; y = ny; } return true; }

// ------------------------------------------------------------------- the leap
function loose(f) { f.o = f.on = null; f.vx ||= 0; f.vy = Math.min(f.vy || 0, 0); to(f, 'drop'); }
function launch(run, f, v, st) {
  f.x = f.ax + NX[f.e] * .15; f.y = f.ay + (f.e === 2 ? -f.h : .05);
  f.vx = v.vx; f.vy = f.e === 2 ? Math.min(v.vy, 2) : v.vy; f.dir = Math.sign(v.vx) || f.dir; f.o = f.on = null; f.from = f.y; if (f.crumb) f.touch = st === 'leap' ? 1 : 0; to(f, st);
}
function spring(run, f) {
  const p = run.p, s = sense(run, f), n = nerve(run), dir = Math.sign(p.x - f.x) || 1, t = clamp(Math.abs(s.dx) / 13, .28, .6);
  let q = s.land.t ? s.land : predict(run, t), x = q.x, y = q.y;
  if (f.pairK === 2 && !s.land.t) x += lead(run, dir).x;            // the second goes where the first sends him
  if (Math.abs(y - p.y) > 3) { x = p.x + p.vx * t; y = p.y; }
  const v = jumpTo({ x: f.ax, y: f.ay }, f.ax + clamp(x - f.ax, -9, 9), y + .5, G, { speed: 14 + n * 3, jump: 5.5, lift: .9 }) || { vx: dir * 11, vy: 13 };
  launch(run, f, v, 'leap'); run.emit('leap', { x: f.x, y: f.y, f });
}
function fly(run, f, dt) {
  const T = run.T, px = f.x, py = f.y;
  f.vy = Math.max(f.vy - G * dt, -26); f.x += f.vx * dt; f.y += f.vy * dt; f.on = f.o = null;
  f.up += angDiff(f.up, 0) * Math.min(1, dt * 8);
  if (f.vy < 0) { const g = T.ground(f.x, py + .02, .02); if (g && f.y <= g.y && g.o !== f.skip) return land(run, f, g.o, 0, f.x, g.y); }
  else { const r = T.solid(f.x, f.y + f.h); if (r) return land(run, f, r, 2, f.x, r.y0 + r.py); }
  const w = T.ray(px, py + .3, f.x + Math.sign(f.vx) * .25, f.y + .3);
  if (w && w.nx) return land(run, f, w.o, w.nx > 0 ? 1 : 3, w.x, clamp(w.y - .3, w.o.y0 + w.o.py, w.o.y1 + w.o.py));
  if (f.y < run.kill - 6) f.dead = f.lost = true;
}
function land(run, f, o, e, x, y) {
  const was = f.st; if (f.crumb) f.touch = 0; f.o = o; f.e = e; f.ax = x; f.ay = y; f.vx = f.vy = 0; f.skip = null; done(f); f.gone = 0; f.ready = false;
  f.hold = was === 'leap' ? run.rng.range(.5, 1) * (1.2 - nerve(run) * .6) : Math.min(f.hold, .35);
  f.side = Math.sign(f.x - run.p.x) || 1; f.cross = 0; seat(f); to(f, 'run');
  if (was === 'leap') run.emit('tap', { x: f.x, y: f.y, f });
}
