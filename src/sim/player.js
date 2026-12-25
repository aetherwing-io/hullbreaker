import { clamp, approach, angTo, angDiff, damp } from '../core/math.js';
import { move } from './body.js';

// RIG. Everything here is tuned for one feeling: scrambling up something huge,
// fast, without ever fighting the controls. Generous coyote time, buffered
// jumps, automatic mantles, and every grab wants to become another launch.
// A leap goes a touch faster than a run and doesn't hang at the top: as high and as
// far as ever, in less time. Every level is built on that reach, so never less of it.
export const TUNE = {
  run: 10.2, kick: 4, accel: 130, brake: 200, turn: 240, sky: 11.3, drag: 22, air: 115, calm: 80,
  gravity: 60, fall: 27, jump: 21.45, cut: .45, boost: 19.1,
  coyote: .1, buffer: .13, early: .1,
  dash: 25, dashTime: .16, dashWait: .34,
  climb: 7.4, slip: 1.4, wallX: 11.3, wallY: 20.1, wallLock: .13,
  rung: 6.8, step: 9, bar: 7,
  hurtTime: .26, grace: 1.35, armor: 5,
};

export function makePlayer(x, y) {
  return {
    x, y, vx: 0, vy: 0, hw: .36, h: 1.7, dir: 1, st: 'air', on: null, wall: 0,
    aim: 0, aimDir: 1, air: 1, airDash: 1, coyote: 0, buffer: 0, soon: 0, lock: 0, kickT: 0, dropT: 0, push: 0, vxWas: 0,
    dashT: 0, dashWait: 0, dx: 1, dy: 0, hp: TUNE.armor, grace: 0, hurtT: 0, stride: 0,
    crouch: false, spin: 0, stT: 0, safe: { x, y }, safeT: 0, held: {}, recoil: 0,
  };
}

export const eye = p => ({ x: p.x, y: p.y + (p.crouch ? .72 : p.st === 'hang' ? 1.05 : 1.2) });

function set(p, st) { if (p.st !== st) { p.st = st; p.stT = 0; } }

export function stepPlayer(run, i, dt) {
  const p = run.p, T = run.T, K = TUNE;
  const press = k => i[k] && !p.held[k];
  const jump = press('jump'), dash = press('dash'), release = !i.jump && p.held.jump;
  p.press = { jump, dash, purge: press('purge'), fire: press('fire'), unfire: !i.fire && p.held.fire };
  p.held = { jump: !!i.jump, dash: !!i.dash, purge: !!i.purge, fire: !!i.fire };
  p.stT += dt;
  // Something else is pushing him (a breath, a blast, his own gun): how hard, lately.
  // His hands are quick against his own speed, not against that.
  p.push = damp(p.push, Math.abs(p.vx - p.vxWas) / dt, 14, dt);
  p.grace = Math.max(0, p.grace - dt);
  p.dashWait = Math.max(0, p.dashWait - dt);
  p.lock = Math.max(0, p.lock - dt);
  p.buffer = jump ? K.buffer : Math.max(0, p.buffer - dt);
  p.soon = dash ? K.early : Math.max(0, p.soon - dt); p.kickT = Math.max(0, p.kickT - dt); p.dropT = Math.max(0, p.dropT - dt);
  p.recoil = damp(p.recoil, 0, 14, dt);
  if (p.spin > 0) p.spin = Math.max(0, p.spin - dt);

  if (p.st === 'down') { p.vx = approach(p.vx, 0, 20 * dt); p.vy = Math.max(p.vy - K.gravity * dt, -K.fall); move(T, p, dt); return; }
  if (p.st === 'recover') return recover(run, p, dt);

  let ix = Math.abs(i.x) > .3 ? Math.sign(i.x) : 0, iy = Math.abs(i.y) > .4 ? Math.sign(i.y) : 0;
  if (p.hurtT > 0) { p.hurtT -= dt; ix = iy = 0; p.buffer = 0; }

  aim(run, p, i, ix, iy, dt);

  const low = x => { const q = T.solid(x, p.y + 1.72); return !!q && q.y0 + q.py > p.y + 1.04; };   // he stands 1.7 tall
  // Dash goes wherever you're pointing the stick. Untouchable while it lasts.
  // With a wing on RIG's back, dash is a spin on the spot: it must never carry him off a ledge.
  if (dash && p.st !== 'dash' && p.hurtT <= 0 && run.foes.some(f => f.st === 'latch' && !f.dead)) {
    p.spin = .42; p.vx = 0; p.vy = Math.max(p.vy, p.on ? 9 : 7); p.on = null; p.coyote = p.soon = 0; p.cutable = false; p.grace = Math.max(p.grace, .3); p.dashWait = .2; if (p.st !== 'air') set(p, 'air');
    run.emit('spin', { x: p.x, y: p.y });
  } else if (p.soon > 0 && p.st !== 'dash' && p.dashWait <= 0 && p.hurtT <= 0 && (p.on || p.st !== 'air' || p.airDash > 0)) {
    let dx = ix, dy = p.on && iy < 0 ? 0 : iy;
    if (p.st === 'cling') dx = -p.wall || dx;
    if (!dx && !dy) dx = p.dir;
    const n = Math.hypot(dx, dy);
    p.dx = dx / n; p.dy = dy / n;
    if (!p.on) p.airDash--;
    set(p, 'dash'); p.soon = 0; p.dashT = K.dashTime; p.dashWait = K.dashWait + K.dashTime;
    p.grace = Math.max(p.grace, K.dashTime + .07);
    if (dx) p.dir = Math.sign(dx);
    p.on = null; p.spin = 0;
    run.emit('dash', { x: p.x, y: p.y + .8, dx: p.dx, dy: p.dy });
  }

  if (p.st === 'dash') {
    p.dashT -= dt;
    p.vx = p.dx * K.dash; p.vy = p.dy * K.dash;
    if (p.buffer > 0 && p.dashT < K.dashTime * .55 && (p.on || p.air > 0)) p.dashT = 0;
    p.h = p.on && (low(p.x + Math.sign(p.dx) * .9) || low(p.x)) ? 1.05 : 1.7;
    move(T, p, dt);
    if (p.on && p.dy <= 0) p.airDash = 1;
    if (p.wall && Math.abs(p.dx) > .5) p.dashT = 0;
    if (p.dashT <= 0) {
      set(p, p.on ? 'ground' : 'air');
      p.vx = p.dx * K.run * 1.12; p.vy = p.dy > 0 ? p.dy * 11 : p.dy * 6;
      if (ix && ix * p.dx > 0) p.vx = ix * Math.max(Math.abs(p.vx), p.on ? K.run : K.sky);   // a slanted dash still comes out running
      if (p.on) p.coyote = K.coyote;
    }
    return finish(run, p, dt);
  }

  if (p.st === 'rungs') return rungs(run, p, ix, iy, dt);
  if (p.st === 'hang') return hang(run, p, ix, iy, dt);
  if (p.st === 'cling') return cling(run, p, ix, iy, dt);

  // Up takes hold of a ladder from the ground too, unless RIG is running past it.
  p.upT = p.on && iy > 0 && !ix && !(p.buffer > 0) ? (p.upT || 0) + dt : 0;
  if (p.upT > .06) { const r = T.rungAt(p.x, p.y + 1) || T.rungAt(p.x, p.y + 1.7); if (r && r.y1 > p.y + 1.2) { p.y = Math.max(p.y, r.y0 - .95); set(p, 'rungs'); p.rung = r; p.on = null; p.upT = 0; p.air = 1; p.airDash = 1; p.vx = p.vy = 0; run.emit('cling', { x: p.x, y: p.y + 1 }); return rungs(run, p, ix, iy, dt); } }

  // And up, pressed into a wall, takes hold of the wall.
  const wq = p.wallO; p.upW = p.on && iy > 0 && ix && p.wall === ix && wq && !wq.slick && p.lock <= 0 && wq.y1 - wq.y0 > .9 && wq.y1 + wq.py > p.y + 1.9 && !(p.buffer > 0) ? (p.upW || 0) + dt : 0;
  if (p.upW > .08) { p.upW = 0; set(p, 'cling'); p.on = null; p.y += .06; p.air = 1; p.airDash = 1; p.spin = 0; p.vx = p.vy = 0; p.dir = -p.wall; p.side = p.wall; p.holdO = wq; run.emit('cling', { x: p.x + p.wall * p.hw, y: p.y + 1 }); return cling(run, p, ix, iy, dt); }

  // Ground and air.
  const grounded = !!p.on;
  p.coyote = grounded ? K.coyote : Math.max(0, p.coyote - dt);
  // Under a low roof RIG ducks without being asked and keeps moving.
  p.low = grounded && (low(p.x - .3) || low(p.x + .3) || (!!ix && low(p.x + ix * .8)));
  p.crouch = grounded && (p.low || (iy < 0 && !ix));
  p.h = p.crouch ? 1.05 : 1.7;
  if (p.lock <= 0) {
    const top = grounded || p.vy < -K.drag ? K.run : K.sky, want = p.crouch && !p.low ? 0 : ix * top * (p.low ? .6 : 1), along = p.vx * ix;
    const rate = Math.abs(p.vx) > top && along > 0 ? 12 : grounded ? (!ix ? K.brake : along < 0 ? K.turn : K.accel) : ix ? K.air : K.calm;
    p.vx = approach(p.vx, along < 0 && grounded ? 0 : want, (rate <= 12 ? rate : Math.max(grounded ? 120 : ix ? 72 : 40, rate - p.push)) * dt);
    if (grounded && want && p.vx * ix >= 0 && p.vx * ix < K.kick) p.vx = ix * K.kick;   // the first step is a step, not a slow start
    if (ix) p.dir = ix;
  }

  if (p.buffer > 0) {
    if (p.kickT > 0 && !grounded && ix !== p.side) {
      kick(run, p, p.side, ix, iy);   // just let go of a wall: still a kick off it
    } else if (grounded && iy < 0 && isFloor(T, p.on)) {
      p.drop = p.dropO = p.on; p.dropT = .7; p.on = null; p.coyote = 0; p.buffer = 0; p.vy = -3;
      run.emit('drop', { x: p.x, y: p.y });
    } else if (p.coyote > 0 && !p.low) {
      p.vy = K.jump + (p.on?.dy > 0 ? Math.min(7, p.on.dy / dt * .5) : 0);
      p.on = null; p.coyote = 0; p.buffer = 0; p.cutable = true;
      run.emit('jump', { x: p.x, y: p.y });
    } else if (p.air > 0) {
      p.air--; p.vy = K.boost; p.buffer = 0; p.spin = .42; p.cutable = true;
      if (ix) p.vx = ix * Math.max(Math.abs(p.vx), K.run * .92);
      run.emit('spin', { x: p.x, y: p.y });
    }
  }
  if (release && p.vy > 0 && p.cutable) { p.vy *= K.cut; p.cutable = false; }

  const g = p.vy > 0 ? K.gravity : K.gravity * 1.12;
  p.vy = Math.max(p.vy - g * dt, -K.fall * (iy < 0 ? 1.25 : 1));
  if (grounded && p.on) p.vy = Math.min(p.vy, 0);

  const fell = p.vy, floor = p.on;
  if (p.vy > 0) nudge(T, p, dt);
  move(T, p, dt);
  if (p.on) {
    if (!floor) {
      p.vy = 0; p.spin = 0;
      run.emit(fell < -23 ? 'landHard' : 'land', { x: p.x, y: p.y, v: -fell });
    }
    p.vy = 0; p.air = 1; p.airDash = 1; p.cutable = false;
    set(p, 'ground');
    const s = p.stride;
    p.stride += Math.abs(p.vx) * dt;
    if (Math.abs(p.vx) > 2 && Math.floor(p.stride / 1.55) !== Math.floor(s / 1.55)) run.emit('step', { x: p.x, y: p.y });
  } else {
    set(p, 'air');
    grabs(run, p, ix, iy);
  }
  if (p.crush) { const q = p.crush, l = q.x0 + q.px - p.hw - .05, r = q.x1 + q.px + p.hw + .05; p.crush = null; run.hurt(1, (l + r) / 2, p.y + 2, 'crush'); p.x = p.x - l < r - p.x ? l : r; }
  finish(run, p, dt);
}

const isFloor = (T, o) => T.floors[o.id] === o;

// A helmet that only clips the corner of something overhead slips round it.
function nudge(T, p, dt) {
  const y = p.y + p.h + p.vy * dt, l = T.solid(p.x - p.hw * .88, y), r = T.solid(p.x + p.hw * .88, y); if (!l === !r) return;
  const q = l || r, x = l ? q.x1 + q.px + p.hw * .92 : q.x0 + q.px - p.hw * .92; if (Math.abs(x - p.x) > .34 || p.vx * (x - p.x) < -1 || p.y + p.h > q.y0 + q.py + .05) return;
  if (!T.solid(x + (l ? 1 : -1) * p.hw, y) && !T.solid(x + (l ? 1 : -1) * p.hw, p.y + .1)) p.x = x;
}
function kick(run, p, side, ix, iy) {
  const K = TUNE; p.buffer = p.kickT = 0; p.cutable = true;
  if (ix === side && iy > 0) { p.vy = K.boost; p.vx = side * 1.5; p.lock = .16; }
  else { p.vx = -side * K.wallX; p.vy = K.wallY; p.lock = K.wallLock; p.dir = -side; }
  set(p, 'air');
  run.emit('kick', { x: p.x + side * p.hw, y: p.y + .5, side });
}

// Eight directions aren't enough for things that fly. Without a mouse or a right
// stick, the gun leans toward the best visible target near the line you chose.
const LEAN = 15 * Math.PI / 180;
function lean(run, p, a) {
  const e = eye(p); let best = 0, bs = 1;
  for (const f of run.foes) {
    if (f.dead || f.ghost || (f.part && !f.weak)) continue;
    const dx = f.x - e.x, dy = f.y + f.h * .5 - e.y, d = Math.hypot(dx, dy); if (d > 15 || d < .8) continue;
    const q = angDiff(a, Math.atan2(dy, dx)), slack = LEAN + Math.min(.12, f.w * .3 / d);
    if (Math.abs(q) > slack) continue;
    const s = Math.abs(q) / slack * .7 + d / 15 * .3; if (s < bs && run.sees(e.x, e.y, f.x, f.y + f.h * .5)) { bs = s; best = q; }
  }
  return a + best;
}
function aim(run, p, i, ix, iy, dt) {
  let a;
  if (i.aim) a = Math.atan2(i.aim.y, i.aim.x);
  else {
    let x = ix, y = iy;
    if (p.st === 'cling') { x = ix === p.wall ? 0 : ix || (y ? 0 : -p.wall); if (!x && !y) x = -p.wall; }
    else if (p.st === 'ground' && y < 0 && !x) { x = p.dir; y = 0; }
    if (!x && !y) x = p.dir;
    a = lean(run, p, Math.atan2(y, x));
  }
  if (p.st === 'cling') {
    // The wall is in the way on that side.
    const c = Math.cos(a);
    if (c * p.wall > .2) a = Math.atan2(Math.sin(a) || 1, .2 * p.wall);
  }
  p.aim = angTo(p.aim, a, (i.aim ? 60 : 46) * dt);
  const c = Math.cos(p.aim);
  if (Math.abs(c) > .12) p.aimDir = Math.sign(c); else p.aimDir = p.dir;
}

function grabs(run, p, ix, iy) {
  const T = run.T;
  // A boot that nearly made the ledge makes the ledge.
  if (p.vy < 7 && ix) {
    const lip = T.ground(p.x + ix * .34, p.y + .62, 0);
    if (lip && lip.y > p.y + .02 && lip.y - p.y < .62 && lip.o !== p.drop && !(p.dropT > 0 && lip.o === p.dropO) && !T.solid(p.x, lip.y + 1) && !T.solid(p.x + ix * (p.hw + .17), lip.y + .9)) {
      p.y = lip.y + .01; p.x += ix * .16; p.vy = 0; p.on = lip.o; p.vx = Math.max(Math.abs(p.vx), 7) * ix;
      run.emit('mantle', { x: p.x, y: p.y });
      return;
    }
  }
  if (p.wall && ix === p.wall && p.wallO && !p.wallO.slick && p.vy < 12 && p.lock <= 0) {
    const top = p.wallO.y1 + p.wallO.py;
    if (p.wallO.y1 - p.wallO.y0 > .9 && p.y + p.h * .5 < top + .4) {
      set(p, 'cling'); p.air = 1; p.airDash = 1; p.spin = 0; p.vx = 0; p.vy = Math.max(0, p.vy * .5); p.dir = -p.wall;
      p.side = p.wall; p.holdO = p.wallO;
      run.emit('cling', { x: p.x + p.wall * p.hw, y: p.y + 1 });
      return;
    }
  }
  if (iy > 0 && p.vy < 9 && p.stT > .06) {
    const r = T.rungAt(p.x, p.y + 1);
    if (r) { set(p, 'rungs'); p.rung = r; p.air = 1; p.airDash = 1; p.vx = p.vy = 0; p.spin = 0; run.emit('cling', { x: p.x, y: p.y + 1 }); return; }
  }
  if (p.vy < 3 && iy >= 0 && p.lock <= 0) {
    const b = T.barAt(p.x, p.y + 1.95, .34);
    if (b) { set(p, 'hang'); p.barO = b; p.y = b.y - 1.95; p.air = 1; p.airDash = 1; p.vx *= .4; p.vy = 0; p.spin = 0; run.emit('cling', { x: p.x, y: b.y }); }
  }
}

function cling(run, p, ix, iy, dt) {
  const K = TUNE, T = run.T, q = p.holdO, side = p.side;
  p.wall = side; p.h = 1.7; p.crouch = false;
  if (!q.live) { set(p, 'air'); return finish(run, p, dt); }
  p.x += q.dx; p.y += q.dy;
  p.x = side > 0 ? q.x0 + q.px - p.hw : q.x1 + q.px + p.hw;
  const top = q.y1 + q.py, bottom = q.y0 + q.py;
  const v = iy > 0 ? K.climb : iy < 0 ? -K.climb * 1.7 : p.stT > .5 ? -K.slip : 0;
  p.vy = approach(p.vy, v, 160 * dt); p.vx = 0;
  const was = p.y;
  p.y += p.vy * dt;
  const roof = T.solid(p.x, p.y + p.h);
  if (roof && p.vy > 0) { p.y = was; p.vy = 0; }
  const s = p.stride; p.stride += Math.abs(p.vy) * dt;
  if (Math.floor(p.stride / 1.1) !== Math.floor(s / 1.1)) run.emit('climb', { x: p.x + side * p.hw, y: p.y + 1 });
  // Stay with stacked blocks; otherwise go over the top or off the bottom.
  if (p.y + .7 > top || p.y + p.h * .7 < bottom) {
    const next = T.solid(p.x + side * (p.hw + .1), p.y + .8);
    if (next && !next.slick) p.holdO = next;
    else if (p.vy > 0 && p.y + .7 > top) {
      set(p, 'air'); p.y = Math.max(p.y, top - .55); p.vy = 9.8; p.vx = side * 9; p.lock = .1; p.dir = side; p.cutable = false; p.coyote = .12;
      run.emit('mantle', { x: p.x, y: p.y }); return finish(run, p, dt);
    } else if (p.vy < 0) { set(p, 'air'); return finish(run, p, dt); }
  }
  const g = T.ground(p.x, was + .02, .02);
  if (p.vy < 0 && g && p.y <= g.y) { p.y = g.y; p.on = g.o; p.vy = 0; set(p, 'ground'); return finish(run, p, dt); }
  if (p.buffer > 0) kick(run, p, side, ix, iy);
  // Away is away at once. The kick still works for a moment after, so nobody has to be quick.
  else if (ix === -side && p.stT > .05) { p.away = (p.away || 0) + dt; if (p.away > .03) { set(p, 'air'); p.vx = -side * K.kick; p.away = 0; p.kickT = .14; } }
  else p.away = 0;
  p.dir = -side;
  finish(run, p, dt);
}

function rungs(run, p, ix, iy, dt) {
  const K = TUNE, T = run.T;
  p.h = 1.7; p.crouch = false; p.on = null;
  p.vx = approach(p.vx, ix * (iy ? K.rung : K.step), 150 * dt); p.vy = approach(p.vy, iy * K.rung, 150 * dt);
  const under = T.ground(p.x, p.y + .02, .02);
  p.x += p.vx * dt; p.y += p.vy * dt;
  if (ix) p.dir = ix;
  const s = p.stride; p.stride += (Math.abs(p.vx) + Math.abs(p.vy)) * dt;
  if (Math.floor(p.stride / 1.1) !== Math.floor(s / 1.1)) run.emit('climb', { x: p.x, y: p.y + 1 });
  if (p.buffer > 0) {
    p.buffer = 0; p.vy = iy < 0 ? -4 : K.jump * .96; p.vx = ix * K.run; p.cutable = true; set(p, 'air'); p.stT = iy < 0 ? -.3 : -.18;
    run.emit('jump', { x: p.x, y: p.y });
  } else if (p.vy < 0 && under && p.y <= under.y) { p.y = under.y; p.on = under.o; p.vy = 0; set(p, 'ground'); }
  else if (!T.rungAt(p.x, p.y + 1)) {
    set(p, 'air'); if (ix && !iy) p.vx = ix * K.run;
    // Out at the top, as high as the edge above needs. Up is up: nobody should have to know about a jump.
    if (p.vy > 0) { let h = Infinity; for (const f of T.floorsNear(p.x)) if (f.live && p.x >= f.x0 + f.px && p.x <= f.x1 + f.px) { const y = T.height(f, p.x); if (y > p.y - .2 && y < h) h = y; }
      p.vy = Math.max(13, h < p.y + 4.6 ? Math.sqrt(124 * (h - p.y + .45)) : 0); p.cutable = false;
      // Nothing above, but an edge beside it: step across to that.
      if (h === Infinity && !ix) for (const s of [1, -1]) { const g = [.8, 1.4, 2].map(d => T.ground(p.x + s * d, p.y + 2.4)).find(g => g && g.y > p.y - .8); if (g) { p.vx = s * 9; p.vy = Math.max(p.vy, 16); p.dir = s; p.lock = .22; break; } } }
  }
  finish(run, p, dt);
}

function hang(run, p, ix, iy, dt) {
  const K = TUNE, b = p.barO;
  p.h = 1.7; p.crouch = false; p.on = null;
  p.vx = approach(p.vx, ix * K.bar, 120 * dt); p.vy = 0;
  p.x += p.vx * dt; p.y = b.y - 1.95;
  if (ix) p.dir = ix;
  p.stride += Math.abs(p.vx) * dt;
  if (p.buffer > 0) {
    p.buffer = 0; p.cutable = true; set(p, 'air'); p.lock = .12;
    if (iy < 0) p.vy = -4; else { p.vy = K.jump; p.vx = ix * K.run; run.emit('jump', { x: p.x, y: p.y }); }
  } else if (p.x < b.x0 || p.x > b.x1) { set(p, 'air'); p.vy = 5; p.vx = p.dir * K.run; }
  finish(run, p, dt);
}

function finish(run, p, dt) {
  p.vxWas = p.vx;
  if (p.st !== 'dash') p.x = clamp(p.x, .6, run.path.length - .6);
  const stable = p.on && !p.on.mv && !p.on.hp && !p.on.loose;
  if (stable && p.hurtT <= 0) {
    p.safeT += dt;
    if (p.safeT > .12) { // well in from the edge: the line must never set him down on air
      const o = p.on, m = clamp((o.x1 - o.x0) * .3, .7, 1.8), a = o.x0 + m, b = o.x1 - m, x = a < b ? clamp(p.x, a, b) : (o.x0 + o.x1) / 2;
      p.safe.x = x; p.safe.y = run.T.floors[o.id] === o ? run.T.height(o, x) : o.y1;
    }
  } else p.safeT = 0;
}

// Missed everything. The suit's line reels you back to the last solid footing.
export function reel(run) {
  const p = run.p;
  if (p.st === 'recover' || p.st === 'down') return;
  run.hurt(1, p.x, p.y, 'fall');
  if (p.st === 'down') return;
  p.from = { x: p.x, y: p.y };
  set(p, 'recover'); p.vx = p.vy = 0; p.on = null; p.hurtT = 0;
  run.emit('reel', { x: p.x, y: p.y });
}
function recover(run, p, dt) {
  const k = clamp(p.stT / .55, 0, 1), e = 1 - (1 - k) ** 3;
  p.x = p.from.x + (p.safe.x - p.from.x) * e;
  p.y = p.from.y + (p.safe.y + 1.2 - p.from.y) * e + Math.sin(k * Math.PI) * 2.2;
  p.grace = 1.2;
  if (k >= 1) { set(p, 'air'); p.vy = 0; p.air = 1; p.airDash = 1; }
}
