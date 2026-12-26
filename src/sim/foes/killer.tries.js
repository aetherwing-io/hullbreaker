import { clamp, hypot } from '../../core/math.js';
import { to, bolt } from './index.js';
import { makePlayer, stepPlayer } from '../player.js';
import { dir, memory, perch, prize } from './killer.js';
import { rejoin } from './killer.duel.js';
import { makeTape, record, at, tick, wear, retell, solidNow, DEEP, WALLED } from './killer.echo.js';

// What it made before it got you right. Each is a joke with one rule, and the rule is the way to beat it.
//   first  ITCH   the helmet on back to front. It does with its thumbs what you did with yours a second
//                 ago, wherever that takes it, and it has only one jump.
//   arms   RASH   both on the same side, and the gun by the wrong end. It follows in your steps, and when
//                 you've fired it fires: out behind. The kick throws it at you, and there it lies.
//   under  FEVER  nearly right, but it goes along the underside of what you walk on, sole to sole, in
//                 step. The first time you jump it jumps too, and its up is down. (o.fights: by the
//                 second time it has learned to come back, and it shoots up through the floor.)
export const TRIES = { first: { hp: 26, v: 1 }, arms: { hp: 330, v: 2 }, under: { hp: 40, v: 3 }, body: { hp: 1e6, v: 2 }, puffed: { hp: 1e6, v: 2 }, start, step }, FLY = .5, SPRAWL = 1.05, PLANT = .24, LIES = 4.6, KNOCK = .27;   // LIES: as long as it takes him to say what he thinks of it
function start(run, f, o) {
  const K = TRIES[o.mode]; f.mode = o.mode; f.v = o.v ?? K.v; f.hp = f.max = (o.fights ? 210 : K.hp) * (1 + run.diagnosis * .1); f.fights = !!o.fights; f.mem = memory(run); f.mem.met++; f.key = 'R'; f.phase = 1;
  f.home = perch(run, f); f.x = f.home.x; f.y = f.home.y; f.b = makePlayer(f.x, f.y); f.b.dir = f.b.aimDir = f.dir; f.b.aim = f.look = f.dir > 0 ? 0 : Math.PI; f.b.st = 'ground';
  f.env = Object.create(run, { p: { value: f.b }, god: { value: false }, strike: { value: null }, hurt: { value: () => false }, emit: { value: (t, d) => run.emit('ktMove', { move: t, f, ...d }) } });
  f.tape = makeTape(); record(run, f.tape); f.lag = 0; f.slow = o.mode === 'arms' ? 1.5 : 1; f.deep = 1; f.ghost = true; f.touch = 0; f.shy = o.mode === 'first' || o.mode === 'under' && !o.fights; f.keep = true; f.age = 0; f.poise = 0; f.g = { st: 'ready', t: 1.2, n: 0 }; f.x0 = run.p.x; f.points = o.fights || o.mode === 'arms' ? 2500 : 600;
  // The one with the arms, if you left it behind in the first room. It has run after you all the way up.
  if (o.mode === 'puffed') { f.deep = 0; f.shy = f.ghost = true; f.goal = o.to; f.deck = o.y + 1.7; f.b.y = f.y = o.y; f.b.on = null; f.b.st = 'air'; f.b.vy = 19; f.b.vx = Math.sign(o.to - f.x) * 3; to(f, 'over'); return; }
  if (o.mode === 'body') { f.deep = 0; f.shy = true; f.resist = null; to(f, 'after'); return; }
  f.onHit = pained; f.boot = null; if (o.mode === 'under') { f.plank = run.T.ground(f.x, f.y + .5)?.o; f.line = f.y - 1.2; } to(f, 'hid'); run.emit('nemesis', { f, mode: 'watch', key: f.key, met: f.mem.met });
}
function step(run, f, dt) {
  record(run, f.tape); f.age += dt; f.g.t += f.g.st === 'ready' ? -dt : dt; f.poise = Math.max(0, f.poise - 18 * dt); (TRY[f.mode][f.st] || TRY[f.st])(run, f, dt);
  const b = f.b, u = f.mode === 'under' && f.line !== undefined; b.z = -DEEP * f.deep; f.vx = b.vx; f.vy = u ? -b.vy : b.vy; f.x = b.x; f.h = 1.7; f.y = u ? 2 * f.line - b.y - 1.7 : b.y; f.dir = b.aimDir;   // upside down: his soles are at the top
  if (f.shy && !f.dead && f.mode !== 'puffed') run.gaze = f;   // the view goes in close for that one
}
// One that only runs behind you, for whoever wants it (SHOCK). No mind, no gun, and it can't hurt:
//   f = addFoe('killer', x, y, { mode: 'body', v: 1 the helmet | 2 the arms | 3 the finished one })
// replay() every step puts it where you were `lag` seconds ago, as you were (up to 3.9 s; true once
// there's that much to go by). Its end is yours: afar() takes it wherever you like.
export function replay(run, f, lag, z = -2) {
  const T = f.tape, b = f.b; record(run, T); retell(run, f, T, tick(T, lag)); wear(b, at(T, lag)); f.look = b.aim; f.touch = 0; f.ghost = true; b.z = z; put(f); return T.n > lag * 120;
}
// Somewhere far off, on a way of your own: at x, y, z metres deep, turned by spin (radians), `size` times as big as he is.
// Nothing else happens: no trail, no dust, no sound, for all of those would be on RIG's plane. look: where he looks.
export function afar(f, x, y, z, { vx = 0, vy = 0, size = 1, look, spin = 0, st = 'air' } = {}, dt = 1 / 120) {
  const b = f.b; b.stT = b.st === st ? b.stT + dt : 0; b.st = st; b.on = null; b.x = x; b.y = y; b.z = z; b.vx = vx; b.vy = vy; b.spin = 0; if (look !== undefined) { b.aim = f.look = look; b.dir = b.aimDir = Math.cos(look) < 0 ? -1 : 1; } f.size = size; f.turn = spin; f.ghost = true; f.touch = 0; put(f);
}
const put = f => { const b = f.b; f.vx = b.vx; f.vy = b.vy; f.x = b.x; f.y = b.y; f.h = 1.7; f.dir = b.aimDir; };
// A loose plate gives way under one of them, if you're neither on it nor about to be.
const free = (run, o) => o?.loose < 1 && o.live && (Math.abs(run.p.x - (o.x0 + o.x1) / 2) > (o.x1 - o.x0) / 2 + 2.5 || run.p.y < o.y0 - 2.5 && run.p.vy <= 0);
function snap(run, o) { if (!free(run, o)) return false; o.live = false; o.gone = 2.6; o.fall = 0; run.emit('shear', { x: (o.x0 + o.x1) / 2, y: o.y0, w: o.x1 - o.x0 }); return true; }
const gone = f => { f.dead = f.lost = true; };
const come = (run, f, dt, next) => { f.deep = Math.max(0, f.deep - dt / .5); f.ghost = f.deep > .3; f.touch = 0; if (f.deep <= 0) { f.ghost = false; to(f, next); } };
const TRY = {
  // back into the wall
  sunk(run, f, dt) { if (f.mode === 'arms' && !f.spoke) run.flags.arms = 'left';   // you ran on: it won't let that rest (puffed)
    f.ghost = true; f.touch = 0; f.deep = Math.min(1, f.deep + dt / (f.mode === 'first' ? .9 : .45)); if (f.b.st !== 'down') stepPlayer(f.env, { x: 0, y: 0, aim: dir(f.look) }, dt); if (f.deep >= 1) { gone(f); if (f.mode === 'arms') run.emit('nemesisGone', { f }); } },
  // off the edge, or off the rib, doing his best
  drop(run, f, dt) {
    const b = f.b; f.touch = 0; f.ghost = f.stT > .5; if (f.words && f.stT > .8) { run.emit('say', { id: f.words }); f.words = null; } if (f.stT > .16 && f.stT < .16 + 1.1 && Math.floor(f.stT / .3) !== Math.floor((f.stT - dt) / .3)) run.emit('ktFlail', { f, x: f.x, y: f.y });
    b.st = 'air'; b.on = null; b.stT = f.stT; b.vx *= 1 - .6 * dt; b.vy = f.mode === 'under' ? Math.min(b.vy + 46 * dt, 40) : Math.max(b.vy - 52 * dt, -34); b.x += b.vx * dt; b.y += b.vy * dt;
    if (f.mode === 'first' && b.vy < 0 && b.y < f.fellAt - 3) { const g = run.T.ground(b.x, b.y - b.vy * dt + .05); if (g && !(g.o.loose < 1) && b.y <= g.y) { b.y = g.y; b.on = g.o; b.vx = b.vy = 0; b.st = 'down'; b.stT = .3; to(f, 'flat'); run.emit('ktSplat', { f, x: b.x, y: b.y }); return; } }   // floor is floor, for him too
    if (!f.words && Math.abs(b.y - f.fellAt) > 26 || f.stT > 2.6) gone(f);   // not before he has said it
  },
  // At the lift, much too late: over the edge, along, and no breath left. Then the gun, by the wrong end.
  // It's aimed at you, so the shot goes the other way and it goes at the lift. That's shut by now. Nothing here can hurt you.
  puffed: {
    over(run, f, dt) { const b = f.b, way = Math.sign(f.goal - b.x) || -1; f.look = way > 0 ? 0 : Math.PI; stepPlayer(f.env, { x: way, y: 0, aim: dir(f.look) }, dt); if (b.on) to(f, 'late'); else if (f.stT > 2) gone(f); },
    late(run, f, dt) { const b = f.b, dx = f.goal - b.x; f.look = dx > 0 ? 0 : Math.PI; const near = Math.abs(dx) < 4.6; stepPlayer(f.env, { x: near ? 0 : Math.sign(dx), y: 0, aim: dir(f.look) }, dt); if (near && Math.abs(b.vx) < 1 || f.stT > 3) { b.vx = 0; to(f, 'pant'); } },
    pant(run, f, dt) { const b = f.b; stepPlayer(f.env, { x: 0, y: f.stT > .12 ? -1 : 0, aim: dir(f.look > 1 ? Math.PI + .7 : -.7) }, dt); const n = Math.floor(f.stT / .42); if (n !== f.puffs) { f.puffs = n; run.emit('ktPuff', { f, x: b.x + Math.sign(f.goal - b.x) * .5, y: b.y + .95 }); } if (f.stT > 1.55) { run.emit('ktTell', { f, key: 'RB', T: .6 }); to(f, 'aim'); } },
    aim(run, f, dt) {
      const b = f.b, dx = f.goal - b.x, a = f.look + Math.PI; f.look = dx > 0 ? 0 : Math.PI; f.g.k = f.stT / .6; stepPlayer(f.env, { x: 0, y: 0, aim: dir(f.look) }, dt); if (f.stT < .6) return;
      for (let i = 0; i < 6; i++) bolt(run, 'kt', b.x + Math.cos(a) * 1.1, b.y + 1.3, Math.cos(a + (i - 2.5) * .12) * 20, Math.sin(a + (i - 2.5) * .12) * 20, { r: .17, life: .45, el: 'R', sh: 'flak', harmless: true });
      b.vx = dx / .42; b.vy = 11; b.on = null; b.st = 'air'; b.stT = 0; to(f, 'fly'); run.emit('ktFire', { f, key: 'RB', x: b.x + Math.cos(a) * 1.3, y: b.y + 1.3, a }); run.emit('ktKick', { f, x: b.x, y: b.y + 1, a: f.look });
    },
    fly(run, f, dt) {   // against the gate, and down it
      const b = f.b, on = run.T.ground(f.goal, f.deck + .5); b.stT += dt; b.x += b.vx * dt; b.vy -= 52 * dt; b.y += b.vy * dt; if (!f.met && (f.goal - b.x) * b.vx <= 0) { f.met = true; b.x = f.goal; b.vx *= -.12; b.vy = Math.min(b.vy, 0); run.emit('ktSplat', { f, x: b.x, y: b.y }); }
      if (on && b.y <= on.y && b.vy < 0) { b.y = on.y; b.on = on.o; b.vx = b.vy = 0; b.st = 'down'; b.stT = .3; to(f, 'lies'); if (!f.met) run.emit('ktSplat', { f, x: b.x, y: b.y }); f.words = 'kt_6'; }
    },
    lies(run, f, dt) { f.b.stT += dt; if (f.words && f.stT > .35) { run.emit('say', { id: f.words }); f.words = null; } },
  },
  first: {
    hid(run, f, dt) { const p = run.p; f.b.st = 'ground'; if (f.stT > .2 && Math.abs(p.x - f.b.x) < 21 && Math.abs(p.y - f.b.y) < 9 && !run.path.bendBetween(p.x, f.b.x)) { if (f.deep === 1) run.emit('ktBorn', { f, x: f.b.x, y: f.b.y, quick: true }); come(run, f, dt, 'copy'); } },
    copy(run, f, dt) {
      const b = f.b, p = run.p, T = f.tape, s = at(T, f.stT < 1 ? f.stT : 1), i = { x: Math.abs(s.vx) > 1.5 ? Math.sign(s.vx) : 0, y: s.low2 ? -1 : 0, jump: !!s.hop, aim: dir(f.look = s.aim) }, was = b.on;
      if (f.stT > 9 || Math.abs(p.x - b.x) > 30) i.x = f.b.dir;   // it doesn't look where it's going
      if (i.x || i.jump) f.moved = true; b.air = b.airDash = 0; if (s.ev?.some(e => e.type === 'spin') && !b.on) { f.fellAt = b.y; run.emit('ktFlail', { f, x: b.x, y: b.y }); }
      stepPlayer(f.env, i, dt); b.air = b.airDash = 0; if (was?.loose < 1) f.stood = was; if (f.moved && was?.loose < 1) was.wear = (was.wear || 0) + dt * (free(run, was) ? 1.1 : .55);
      if (b.y < f.home.y - 2.2) { f.fellAt = b.y; to(f, 'drop'); run.emit('ktDropped', { f, x: b.x, y: b.y }); f.words = 'kt_5'; snap(run, f.stood); }
    },
    // On his face, next to you if you went down too. In nobody's way. Once he has been talked about he goes back in.
    flat(run, f, dt) { f.ghost = true; f.touch = 0; f.b.stT += dt; if (f.words && f.stT > .35) { run.emit('say', { id: f.words }); f.words = null; } if (f.stT > 2.4) f.shy = false; if (hypot(run.p.x - f.b.x, run.p.y - f.b.y) > 34) gone(f); else if (f.stT > LIES) { to(f, 'sunk'); run.emit('ktBorn', { f, x: f.b.x, y: f.b.y - .6, quick: true }); } },
  },
  arms: {
    hid(run, f, dt) { const p = run.p, s = f.first ||= { ...at(f.tape, 0) }; wear(f.b, s); 
      if (!f.out) {   // he comes out behind you. So he knocks first, and the picture turns to him
        if (!f.knock && !(f.stT > .6 && hypot(p.x - s.x, p.y - s.y) > WALLED + 1)) return; const n = Math.floor((f.knock ||= .001) / KNOCK); f.shy = true; if (n !== f.knocks && n < 3) { f.knocks = n; run.emit('ktKnock', { f, x: s.x, y: s.y + .9, n }); }
        if ((f.knock += dt) < KNOCK * 3.4) return; f.out = true; run.emit('ktBorn', { f, x: s.x, y: s.y });
      }
      { come(run, f, dt, 'after'); if (f.st === 'after') { f.lag = Math.min(3.9, f.age); f.told = undefined; } } },
    after(run, f, dt) {
      const T = f.tape, p = run.p; if (f.stT > 1.2) f.shy = false; if (f.lag > f.slow) f.lag = Math.max(f.slow, f.lag - .7 * dt); const s = at(T, f.lag); retell(run, f, T, tick(T, f.lag)); wear(f.b, s); solidNow(f, s); f.look = f.b.aim;
      const dx = p.x - f.b.x, d = hypot(dx, p.y - f.b.y); if (Math.abs(p.x - f.x0) > 46 || f.age > 50) { to(f, 'sunk'); return; }
      if (f.g.t <= 0 && (s.fire || f.age > 5 || d < 5) && f.b.on && d > 1.6 && d < 15 && !(p.grace > .7) && p.st !== 'down' && run.sees(f.b.x, f.b.y + 1, p.x, p.y + 1)) { f.b.vx = 0; to(f, 'aim'); run.emit('ktTell', { f, key: 'RB', T: .6 }); }
    },
    aim(run, f, dt) {
      const b = f.b, p = run.p, dx = p.x - b.x; f.touch = 0; f.lag = Math.min(3.9, f.lag + dt); f.look = dx > 0 ? 0 : Math.PI; f.g.k = f.stT / .6; stepPlayer(f.env, { x: 0, y: 0, aim: dir(f.look) }, dt); if (f.stT < .6) return;
      const a = f.look + Math.PI, y = p.y - b.y; for (let i = 0; i < 6; i++) bolt(run, 'kt', b.x + Math.cos(a) * 1.1, b.y + 1.3, Math.cos(a + (i - 2.5) * .12) * 20, Math.sin(a + (i - 2.5) * .12) * 20, { r: .17, life: .45, el: 'R', sh: 'flak' });
      b.vx = clamp(dx * 1.12 / FLY, -24, 24); b.vy = clamp(y / FLY + 30 * FLY, 9, 24); b.on = null; b.st = 'air'; b.stT = 0; to(f, 'fly'); run.emit('ktFire', { f, key: 'RB', x: b.x + Math.cos(a) * 1.3, y: b.y + 1.3, a }); run.emit('ktKick', { f, x: b.x, y: b.y + 1, a: f.look });
    },
    fly(run, f, dt) {
      const b = f.b, T = run.T; f.touch = 1; f.ghost = false; f.lag = Math.min(3.9, f.lag + dt); b.vy -= 60 * dt; b.spin = .2; const nx = b.x + b.vx * dt, ny = b.y + b.vy * dt; if (T.solid(nx + Math.sign(b.vx) * .4, b.y + .9)) b.vx *= -.25; else b.x = nx;
      const g = b.vy < 0 && T.ground(b.x, b.y + .1, .05); if (g && ny <= g.y) { b.y = g.y; b.on = g.o; b.vx = b.vy = 0; b.spin = 0; b.st = 'down'; b.stT = .3; f.touch = 0; to(f, 'sprawl'); run.emit('ktSplat', { f, x: b.x, y: b.y }); if (!f.spoke && hypot(b.x - run.p.x, b.y - run.p.y) < 11) { f.spoke = true; f.words = 'kt_6'; } return; } b.y = ny; if (f.stT > 2 || b.y < run.p.y - 20) { b.spin = 0; to(f, 'after'); f.g.t = 2; }
    },
    sprawl(run, f, dt) { f.touch = 0; if (f.words && f.stT > .8) { run.emit('say', { id: f.words }); f.words = null; } f.lag = Math.min(3.9, f.lag + dt); f.b.stT += dt; if (f.stT > SPRAWL) { f.g = { st: 'ready', t: 1.5, n: 0 }; f.from = { x: f.b.x, y: f.b.y, T: .28 }; to(f, 'join'); } },
    join(run, f, dt) { rejoin(run, f, dt); },
  },
  under: {
    hid(run, f, dt) { const p = run.p, o = p.on, k = o && run.T.floors[o.id] === o && Math.abs(p.y - f.home.y) < (f.fights ? 9 : 40); if (!f.out && !(k && f.stT > .5 && Math.abs(p.vx) > 2)) return; if (!f.out) { f.out = true; hangs(run, f, o); run.emit('ktBorn', { f, x: p.x, y: f.line * 2 - p.y - 1, quick: true }); } inStep(run, f); come(run, f, dt, 'step'); },
    step(run, f, dt) {
      const p = run.p, T = f.tape, s = at(T, 0), g = f.g; if (p.st === 'down') return; if (p.on && p.on !== f.plank && run.T.floors[p.on.id] === p.on) hangs(run, f, p.on);
      if (!f.fights) { if (f.stT > .4 && (!p.on || s.ev?.some(e => e.type === 'jump')) || f.stT > 14) { const b = f.b; inStep(run, f); b.vy = 17; b.vx = clamp(p.vx, -7, 7) || b.dir * 2; f.fellAt = b.y; to(f, 'drop'); run.emit('ktDropped', { f, x: b.x, y: f.y }); f.words = f.beat ? 'kt_4' : 'kt_7'; return; } inStep(run, f); f.touch = 0; f.ghost = false; return; }
      inStep(run, f); f.touch = 0; f.ghost = s.st === 'dash'; if (f.age > 45 || Math.abs(p.x - f.x0) > 40) { f.fights = false; f.beat = true; f.stT = 1; return; }
      if (g.t <= 0 && s.fire && p.on && !(p.grace > .7)) { to(f, 'aim'); run.emit('ktTell', { f, key: 'R', T: .7 }); }
    },
    aim(run, f, dt) { const T = .7, b = f.b; f.ghost = false; f.g.k = Math.min(1, f.stT / T); if (f.stT < T - PLANT) inStep(run, f, true); else { if (!f.planted) { f.planted = true; run.emit('ktPlant', { f, x: b.x, y: f.line }); } b.vx = 0; b.st = 'ground'; b.y = height(run, f, b.x); b.spin = 0; } b.aim = f.look = -Math.PI / 2; void dt; if (f.stT >= T) { f.g = { st: 'fire', t: 0, n: 0 }; to(f, 'fire'); } },
    fire(run, f, dt) { const g = f.g, b = f.b; b.aim = f.look = -Math.PI / 2; while (g.n < 7 && g.t >= g.n * .07) { g.n++; bolt(run, 'kt', b.x + run.rng.range(-.22, .22), 2 * f.line - b.y - 1.2, run.rng.range(-.8, .8), 23, { r: .2, life: .8, el: 'R', sh: 'rivet', through: true }); run.emit('ktFire', { f, key: 'R', x: b.x, y: f.line * 2 - b.y - .6, a: Math.PI / 2 }); } void dt; if (g.t > .95) { f.planted = false; f.g = { st: 'ready', t: 1.1, n: 0 }; f.back = .3; to(f, 'step'); } },
  },
};
// Under the floor o: f.line is the height it's mirrored at, half a bone below your feet.
const thick = (run, o) => (o.rib !== undefined ? (run.level.ribs?.[o.rib]?.t ?? 1.9) * .92 : .7);
function hangs(run, f, o) { const was = f.plank; f.plank = o; if (was && was !== o && (was.rib === undefined || was.rib !== o.rib)) f.slip = 1; f.thick = thick(run, o); }
const height = (run, f, x) => { const o = f.plank, u = clamp(x, o.x0 + o.px, o.x1 + o.px); return run.T.height(o, u); };
function inStep(run, f, slow) {
  const s = at(f.tape, 0), b = f.b, x = b.x; wear(b, s); const to = height(run, f, s.x) - f.thick * .5; f.line = f.line === undefined || !f.slip ? to : f.line + (to - f.line) * .12; if (f.slip && Math.abs(to - f.line) < .05) f.slip = 0; if (f.back > 0) { f.back -= 1 / 120; b.x = x + (s.x - x) * .16; } void slow;
}
// Shot, he doesn't burst: he goes down there like the others, so everybody sees it. It counts as a kill all the same.
// The plate goes with him, unless you're on it or about to be: then it holds, and he's knocked off it.
function topple(run, f, at) {
  const b = f.b, way = Math.sign(at.vx || b.x - run.p.x) || 1; f.hp = 1; if (f.paid) return; f.paid = true;
  run.kills++; run.chain++; run.chainT = 2.4; run.score += f.points * Math.min(8, run.chain) * (1 + run.diagnosis); run.heat = Math.min(3.99, run.heat + .05); run.emit('nemesisHurt', { f, x: f.x, y: f.y });
  if (f.st === 'drop' || f.st === 'flat') return; const g = run.T.ground(b.x, b.y + .1), o = g && b.y - g.y < 3 ? g.o : null, mid = o && (o.x0 + o.x1) / 2, half = o && (o.x1 - o.x0) / 2; b.vy = 9; b.vx = way * 3; b.on = null;
  if (!snap(run, o) && o) b.vx = way * clamp((half + .5 - way * (b.x - mid)) / .34, 3, 14);
  f.fellAt = b.y; to(f, 'drop'); run.emit('ktDropped', { f, x: b.x, y: b.y }); f.words = 'kt_5';
}
function pained(run, f, hurt, at) {
  f.poise += hurt; if (f.mode === 'arms' && f.st === 'sprawl') f.hp -= hurt;   // lying there he takes twice as much: nobody wants to stand and shoot at somebody on the floor for long
  if (f.mode === 'first') { if (f.hp <= 0) topple(run, f, at); return; } const b = f.b, big = f.fights || f.mode === 'arms';
  if (big && f.hp < f.max * .3) { f.hp = Math.max(f.hp, 1); if (['sunk', 'drop'].includes(f.st)) return; prize(run, f);
    if (f.mode === 'under') { b.vy = 12; b.vx = Math.sign(at.vx || 1) * 5; f.fellAt = b.y; to(f, 'drop'); run.emit('ktDropped', { f, x: b.x, y: f.y }); f.words = 'kt_4'; } else { b.spin = 0; b.hurtT = 0; run.emit('ktArm', { f, x: b.x, y: b.y + 1.2, vx: at.vx || 0 }); to(f, 'sunk'); } }
}
