import { clamp } from '../../core/math.js';

// The recording. The titan has never seen you. It has felt you walk on its skin, so what it
// can make of you is a playback: the last four seconds of RIG, tick by tick, and somebody
// who acts them out. A second later (AFTER), at the same moment in a mirror (WITH), or, once
// it thinks it knows you, before you do (killer.js).
const LEN = 480, RATE = 120;
const KEEP = ['x', 'y', 'vx', 'vy', 'st', 'stT', 'on', 'wall', 'side', 'dir', 'aim', 'aimDir', 'h', 'crouch', 'low', 'slide', 'spin', 'dive', 'flat', 'rush', 'stride', 'hurtT', 'recoil', 'dx', 'dy', 'holdO', 'rung', 'barO', 'swing', 'dashT'];
const MOVES = new Set(['jump', 'spin', 'land', 'landHard', 'dash', 'kick', 'mantle', 'cling', 'climb', 'step', 'slide', 'rigDive', 'wallrun', 'stomp']);
export const makeTape = () => ({ n: 0, a: Array.from({ length: LEN }, () => ({ ev: null })) });

export function record(run, T) {
  const p = run.p, q = T.a[T.n++ % LEN]; for (const k of KEEP) q[k] = p[k];
  q.fire = !!run.gun.firing; q.key = run.gun.key; q.hop = !!p.held.jump; q.low2 = !!p.held.down; q.ev = null;
  for (const e of run.events) if (!e.heard && MOVES.has(e.type)) { e.heard = true; (q.ev ||= []).push(e); }
}
// What was `lag` seconds ago.
export const tick = (T, lag) => clamp(T.n - 1 - Math.round(lag * RATE), Math.max(0, T.n - LEN), T.n - 1);
export const at = (T, lag) => T.a[tick(T, lag) % LEN];

// Put on one tick of it: s, or a reflection of s in a mirror at x = m.
export function wear(b, s, m) {
  for (const k of KEEP) b[k] = s[k];
  if (m === undefined) return;
  b.x = 2 * m - s.x; b.vx = -s.vx; b.dir = -s.dir; b.aimDir = -s.aimDir; b.aim = Math.PI - s.aim; b.wall = -(s.wall || 0); b.side = -(s.side || 0); b.dx = -s.dx;
}
// The sounds and the dust of it, from tick f.told on.
export function retell(run, f, T, to, m) {
  for (let n = Math.max(f.told ?? to, T.n - LEN, to - 12) + 1; n <= to; n++) for (const e of T.a[n % LEN].ev || []) {
    const s = m === undefined ? 1 : -1, turn = {}; for (const k of ['dx', 'side', 'dir']) if (e[k] !== undefined) turn[k] = e[k] * s; run.emit('ktMove', { ...e, type: 'ktMove', heard: false, move: e.type, f, x: s > 0 ? e.x : 2 * m - e.x, ...turn });
  }
  f.told = to;
}

// Whoever acts it out can't be hit while you couldn't, and touching him hurts.
export const solidNow = (f, s) => { f.ghost = s.st === 'dash' || s.st === 'recover' || f.deep > .3; f.touch = f.ghost ? 0 : 1; };
export const DEEP = 2.4, WALLED = 2.7;   // how far back in the wall they wait, and how far off you have to be before they come out

// ---------------------------------------------------------------- the gag reflex

// Two cords the height of the room, in the middle of each half of the voice box. Touch them
// and they shiver; not quite a second later they clap together. You're through by then.
// Somebody who does everything you do, a second later, is not.
export const GAG = { near: .95, tell: .93, shut: .32, half: 1.3, slack: 4.6, y: 26 };
export const makeCords = xs => xs.map(x => ({ x, st: 'idle', t: 9, n: 0, k: 0 }));
// wait: how long till they clap, if somebody is known to be on his way. armed: is anybody? If nobody
// follows you through, they don't stir: whatever flares has to do something.
export function stepCords(run, cords, dt, bodies, bite, wait, armed) {
  const p = run.p;
  for (const c of cords) {
    c.t += dt; const mine = Math.abs(p.x - c.x) < GAG.half && p.st !== 'recover';
    if (!armed && c.st === 'touched') { c.st = 'idle'; c.t = 0; }
    if (c.st === 'idle') { if (armed && Math.abs(p.x - c.x) < GAG.near) { c.st = 'touched'; c.t = 0; c.wait = wait || GAG.tell; c.left = c.times || 1; c.dir = Math.sign(p.vx) || p.dir; run.emit('gagTouch', { x: c.x, y: p.y + 1 }); } }
    else if (c.st === 'touched') { if (c.t >= c.wait) { c.st = 'shut'; c.t = 0; c.n++; c.hit = 0; run.emit('gagSnap', { x: c.x, y: p.y + 1, n: c.n }); run.shake(c.x, p.y, .5); } }
    else if (c.st === 'shut') {
      if (mine && c.t < .2) { const away = Math.sign(p.x - c.x) || -c.dir; if (run.hurt(1, c.x, p.y, 'gag') || !(p.grace > 0)) p.vx = away * 9; }
      for (const f of bodies) if (!f.dead && !(f.deep > .3) && f.gagged !== c.n * 10 + c.left && Math.abs(f.x - c.x) < GAG.half) { f.gagged = c.n * 10 + c.left; c.hit++; bite(f, c); run.emit('gagBite', { x: c.x, y: f.y + 1, f }); }
      if (c.t >= GAG.shut) { c.t = 0; if (--c.left > 0) { c.st = 'touched'; c.t = c.wait - GAG.again; } else c.st = 'slack'; }
    } else if (c.t > GAG.slack) { c.st = 'idle'; c.t = 0; run.emit('gagReady', { x: c.x }); }
    c.k = c.st === 'shut' ? 1 : c.st === 'touched' ? .12 * Math.min(1, c.t / c.wait) : Math.max(0, c.k - dt * 1.4);
  }
}
GAG.again = .43;   // three in a row, for three in a row: with GAG.shut that's one every .75 s
// Where they'll be shut, t seconds from now, as far as anyone can tell.
export function gagged(cords, x, t) {
  for (const c of cords) if (Math.abs(x - c.x) < GAG.half + .3) { if (c.st === 'touched' && t > c.wait - c.t - .08 && t < c.wait - c.t + .25) return 1; if (c.st === 'shut' && c.t + t < .25) return 1; }
  return 0;
}
