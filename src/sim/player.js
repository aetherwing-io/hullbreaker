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
  // The second dimension. Nothing in a level ever asks for any of it.
  slide: .42, slideV: 15, slideMax: 18, skip: 17.5, skipV: 18.5, leapV: 17, glide: 6, hot: .08,
  rush: .34, rushV: 16, dive: 33, bounce: 20,
  hurtTime: .26, grace: 1.35, armor: 5,
};

export function makePlayer(x, y) {
  return {
    x, y, vx: 0, vy: 0, hw: .36, h: 1.7, dir: 1, st: 'air', on: null, wall: 0,
    aim: 0, aimDir: 1, air: 1, airDash: 1, coyote: 0, buffer: 0, soon: 0, lock: 0, kickT: 0, dropT: 0, push: 0, vxWas: 0, swing: 0, sure: 0, duck: 0, slide: 0, slideT: 0, dip: false, peak: y, flat: 0, hot: 0, slam: 0, rush: 0, dive: false, diveT: 0,
    dashT: 0, dashWait: 0, dx: 1, dy: 0, hp: TUNE.armor, grace: 0, hurtT: 0, stride: 0,
    crouch: false, spin: 0, stT: 0, safe: { x, y }, safeT: 0, held: {}, recoil: 0,
    // Nothing yet, but written down: RIG always looks alike to the engine, and it finds his fields much faster (terrain.js, alike).
    press: undefined, low: undefined, cutable: undefined, wallO: undefined, roof: undefined, upT: undefined, downT: undefined, pushT: undefined, upW: undefined, side: undefined, holdO: undefined, away: undefined, rung: undefined, barO: undefined, drop: undefined, dropO: undefined, hotX: undefined,
    crush: undefined, caught: undefined, from: undefined, dim: undefined, z: undefined, wx: undefined, fell: undefined, hicT: undefined, leapt: undefined, shoved: undefined, flying: undefined,
  };
}

export const eye = p => p.caught ? { x: p.caught.x, y: p.caught.y - 1 } : ({ x: p.x, y: p.y + (p.slide > 0 ? .8 : p.crouch ? .72 : p.st === 'hang' ? 1.05 : 1.2) });

function set(p, st) { if (p.st !== st) { p.st = st; p.stT = 0; } }

export function stepPlayer(run, i, dt) {
  const p = run.p, T = run.T, K = TUNE;
  const press = k => i[k] && !p.held[k];
  const jump = press('jump'), dash = press('dash'), release = !i.jump && p.held.jump;
  p.press = { jump, dash, purge: press('purge'), fire: press('fire'), unfire: !i.fire && p.held.fire };
  p.held = { jump: !!i.jump, dash: !!i.dash, purge: !!i.purge, fire: !!i.fire, down0: !!p.held.down, down: false };
  p.stT += dt;
  // Something else is pushing him (a breath, a blast, his own gun): how hard, lately.
  // His hands are quick against his own speed, not against that.
  p.push = damp(p.push, Math.abs(p.vx - p.vxWas) / dt, 14, dt);
  p.grace = Math.max(0, p.grace - dt);
  p.dashWait = Math.max(0, p.dashWait - dt);
  p.lock = Math.max(0, p.lock - dt);
  p.buffer = jump ? K.buffer : Math.max(0, p.buffer - dt);
  p.soon = dash ? K.early : Math.max(0, p.soon - dt); p.kickT = Math.max(0, p.kickT - dt);
  p.dropT = Math.max(0, p.dropT - dt); p.swing = Math.max(0, p.swing - dt); p.flat = Math.max(0, p.flat - dt); p.hot = Math.max(0, p.hot - dt); p.slam = Math.max(0, p.slam - dt);
  if (p.dive && (p.st !== 'air' || p.vy > -20 || p.hurtT > 0)) p.dive = false;   // something threw him
  if (p.slide > 0 && (p.st !== 'ground' || p.hurtT > 0)) p.slide = 0;
  if (p.st !== 'air' || p.hurtT > 0) p.flat = 0;
  if (p.st !== 'cling') p.rush = 0;
  p.peak = p.on || p.st !== 'air' ? p.y : Math.max(p.peak, p.y);
  p.recoil = damp(p.recoil, 0, 14, dt);
  if (p.spin > 0) p.spin = Math.max(0, p.spin - dt);

  if (p.st === 'down') { p.vx = approach(p.vx, 0, 20 * dt); p.vy = Math.max(p.vy - K.gravity * dt, -K.fall); move(T, p, dt, HIM); return; }
  if (p.st === 'recover') return recover(run, p, dt);
  if (p.caught && hanging(run, p, i, dt)) return;

  let ix = Math.abs(i.x) > .3 ? Math.sign(i.x) : 0, iy = Math.abs(i.y) > .4 ? Math.sign(i.y) : 0;
  if (p.hurtT > 0) { p.hurtT -= dt; ix = iy = 0; p.buffer = 0; }

  p.held.down = iy < 0 && i.y < -.5 && -i.y > Math.abs(i.x) * .55;   // a stick that sags a little while he runs is not a slide
  p.duck = p.held.down && !p.held.down0 ? K.buffer : Math.max(0, p.duck - dt);
  p.dip = p.held.down && !p.on && (p.dip || !p.held.down0);   // down pressed in the air, not left over from a slide

  if (!run.dream) aim(run, p, i, ix, iy, dt);   // a bot trying out a jump in its head: where he points decides nothing about where he lands

  const low = x => { const q = T.solid(x, p.y + 1.72); return !!q && q.y0 + q.py > p.y + 1.04; };   // he stands 1.7 tall
  // Dash goes wherever you're pointing the stick. Untouchable while it lasts.
  // With a wing on RIG's back, dash is a spin on the spot: it must never carry him off a ledge.
  if (dash && p.st !== 'dash' && p.hurtT <= 0 && run.foes.some(f => f.st === 'latch' && !f.dead)) {
    p.spin = .42; p.vx = 0; p.vy = Math.max(p.vy, p.on ? 9 : 7); p.on = null; p.coyote = p.soon = 0; p.cutable = false; p.grace = Math.max(p.grace, .3); p.dashWait = .2; if (p.st !== 'air') set(p, 'air');
    run.emit('spin', { x: p.x, y: p.y });
  } else if (p.soon > 0 && p.st === 'air' && !p.on && iy < 0 && (Math.abs(i.x) < Math.abs(i.y) * .8 || i.keys && p.dip) && p.dashWait <= 0 && p.hurtT <= 0 && p.airDash > 0) {
    // Heels first, till something stops him. On keys a direction is nearly always down as
    // well: there it steers the dive. A stick can say which it means, slanted or straight.
    p.airDash--; p.soon = 0; p.dive = true; p.diveT = 0; p.vy = -K.dive; p.spin = 0; p.flat = 0; p.dashWait = K.dashWait; p.grace = Math.max(p.grace, .1);
    run.emit('rigDive', { x: p.x, y: p.y });
  } else if (p.soon > 0 && p.st !== 'dash' && p.dashWait <= 0 && p.hurtT <= 0 && (p.on || p.st !== 'air' || p.airDash > 0)) {
    let dx = ix, dy = p.on && iy < 0 ? 0 : iy;
    if (p.st === 'cling') dx = -p.wall || dx;
    if (p.on && dy > 0 && low(p.x)) dy = 0;   // no way up in a crawl space
    if (!dx && !dy) dx = p.dir;
    const n = Math.hypot(dx, dy);
    p.dx = dx / n; p.dy = dy / n;
    if (!p.on) p.airDash--;
    set(p, 'dash'); p.soon = 0; p.dive = false; p.slide = 0; p.dashT = K.dashTime; p.dashWait = K.dashWait + K.dashTime;
    p.grace = Math.max(p.grace, K.dashTime + .07);
    if (dx) p.dir = Math.sign(dx);
    p.on = null; p.spin = 0;
    run.emit('dash', { x: p.x, y: p.y + .8, dx: p.dx, dy: p.dy });
  }

  if (p.st === 'dash') {
    p.dashT -= dt;
    p.vx = p.dx * K.dash; p.vy = p.dy * K.dash;
    if (p.dy < 0 && !p.on && stomp(run, p, dt)) { set(p, 'air'); p.dashT = 0; p.vx = p.dx * K.sky; return finish(run, p, dt); }   // a slanted one lands on heads too
    if (p.buffer > 0 && Math.abs(p.dx) > .5 && p.dashT < K.dashTime - .025 && (p.on || p.coyote > 0 || p.air > 0) && !low(p.x)) {
      // Jump out of a dash and its speed comes along.
      const foot = p.on || p.coyote > 0; set(p, 'air'); p.on = null; p.coyote = p.buffer = p.dashT = 0; p.cutable = true; p.flat = .7;
      p.vx = Math.sign(p.dx) * Math.max(K.sky, Math.abs(p.dx) * K.leapV); p.vy = foot ? K.jump : K.boost; if (!foot) { p.air--; p.spin = .42; }
      run.emit(foot ? 'jump' : 'spin', { x: p.x, y: p.y, leap: 'dash' });
      return stepAir(run, p, i, ix, iy, dt, release);
    }
    if (p.buffer > 0 && p.dashT < K.dashTime * .55 && (p.on || p.air > 0)) p.dashT = 0;
    p.h = p.on && (low(p.x + Math.sign(p.dx) * .9) || low(p.x)) ? 1.05 : 1.7;
    move(T, p, dt, HIM); shoved(T, p);
    if (p.on && p.dy <= 0) p.airDash = 1;
    if (p.wall && Math.abs(p.dx) > .5) p.dashT = 0;
    if (p.dashT <= 0) {
      set(p, p.on ? 'ground' : 'air');
      p.vx = p.dx * K.run * 1.12; p.vy = p.dy > 0 ? p.dy * 11 : p.dy * 6;
      if (ix && ix * p.dx > 0) p.vx = ix * Math.max(Math.abs(p.vx), p.on ? K.run : K.sky);   // a slanted dash still comes out running
      if (p.on) p.coyote = K.coyote;
      if (Math.abs(p.dx) > .5) { p.hot = K.hot; p.hotX = Math.sign(p.dx); if (p.wall === p.hotX) p.slam = .05; }
    }
    return finish(run, p, dt);
  }

  if (p.st === 'rungs') return rungs(run, p, ix, iy, dt);
  if (p.st === 'hang') return hang(run, p, ix, iy, dt);
  if (p.st === 'cling') return cling(run, p, ix, iy, dt);

  // Up takes hold of a ladder from the ground too, unless RIG is running past it.
  p.upT = p.on && iy > 0 && !ix && !(p.buffer > 0) ? (p.upT || 0) + dt : 0;
  if (p.upT > .06) { const r = T.rungAt(p.x, p.y + 1) || T.rungAt(p.x, p.y + 1.7); if (r && r.y1 > p.y + 1.2) { p.y = Math.max(p.y, r.y0 - .95); set(p, 'rungs'); p.rung = r; p.on = null; p.upT = 0; p.air = 1; p.airDash = 1; p.vx = p.vy = 0; run.emit('cling', { x: p.x, y: p.y + 1 }); return rungs(run, p, ix, iy, dt); } }

  // Down, held for a moment on a thin deck, takes hold of the rungs under it. Not while he's taking a cell with the same key.
  p.downT = p.on && iy < 0 && !ix && !(p.buffer > 0) && !(p.slide > 0) && !run.pick && isFloor(T, p.on) ? (p.downT || 0) + dt : 0;
  if (p.downT > .18) { const r = T.rungAt(p.x, p.y - .9) || T.rungAt(p.x, p.y - 1.7); if (r && r.y0 < p.y - 2) { set(p, 'rungs'); p.rung = r; p.drop = p.on; p.on = null; p.downT = 0; p.air = 1; p.airDash = 1; p.vx = p.vy = 0; run.emit('cling', { x: p.x, y: p.y }); return rungs(run, p, ix, iy, dt); } }

  // And up, pressed into a wall, takes hold of the wall.
  p.pushT = p.on && ix && p.wall === ix ? (p.pushT || 0) + dt : 0;
  const wq = p.wallO, fast = p.pushT > 0 && p.pushT < .1 && Math.abs(p.vx) > 9; p.upW = p.on && iy > 0 && ix && p.wall === ix && wq && !wq.slick && p.lock <= 0 && wq.y1 - wq.y0 > .9 && wq.y1 + wq.py > p.y + 1.9 && !(p.buffer > 0) ? (p.upW || 0) + dt : 0;
  if (p.upW > (fast ? 0 : .08)) { p.upW = 0; p.slide = p.rush = 0; set(p, 'cling'); p.on = null; p.y += .06; p.air = 1; p.airDash = 1; p.spin = 0; p.vx = p.vy = 0; if (fast) rush(run, p, K.run); p.dir = -p.wall; p.side = p.wall; p.holdO = wq; run.emit('cling', { x: p.x + p.wall * p.hw, y: p.y + 1 }); return cling(run, p, ix, iy, dt); }

  return stepAir(run, p, i, ix, iy, dt, release);
}

// Ground and air.
function stepAir(run, p, i, ix, iy, dt, release) {
  const T = run.T, K = TUNE, low = x => { const q = T.solid(x, p.y + 1.72); return !!q && q.y0 + q.py > p.y + 1.04; };
  const grounded = !!p.on;
  p.coyote = grounded ? K.coyote : Math.max(0, p.coyote - dt);
  // Under a low roof RIG ducks without being asked and keeps moving.
  p.low = grounded && (low(p.x - .3) || low(p.x + .3) || (!!ix && low(p.x + ix * .8)));
  if (grounded && p.duck > 0 && ix && p.vx * ix > 7.5 && !(p.slide > 0) && !p.low) { p.slide = K.slide; p.slideT = p.duck = 0; p.vx = ix * Math.max(K.slideV, Math.abs(p.vx)); p.dir = ix; run.emit('slide', { x: p.x, y: p.y, dir: ix }); }
  if (p.slide > 0 && (!grounded || p.wall || ix && ix !== Math.sign(p.vx) || Math.abs(p.vx) < 5)) p.slide = 0;
  p.crouch = grounded && (p.low || p.slide > 0 || (iy < 0 && !ix));
  p.h = p.crouch ? 1.05 : 1.7;
  if (p.slide > 0) skid(run, p, iy, dt);
  else if (p.dive) p.vx = approach(p.vx, ix * 6, 90 * dt);
  else if (p.lock <= 0) {
    const top = grounded || p.vy < -K.drag ? K.run : K.sky, want = p.crouch && !p.low ? 0 : ix * top * (p.low ? .6 : 1), along = p.vx * ix;
    const rate = Math.abs(p.vx) > top && along > 0 ? (p.flat > 0 && !grounded ? K.glide : 12) : grounded ? (!ix ? K.brake : along < 0 ? K.turn : K.accel) : ix ? K.air : K.calm;
    p.vx = approach(p.vx, along < 0 && grounded ? 0 : want, (rate <= 12 ? rate : Math.max(grounded ? 120 : ix ? 72 : 40, rate - p.push)) * dt);
    if (grounded && want && p.vx * ix >= 0 && p.vx * ix < K.kick) p.vx = ix * K.kick;   // the first step is a step, not a slow start
    if (ix) p.dir = ix;
  }

  if (p.dive && p.buffer > 0) p.dive = false;
  // Pressed while he's still pulling himself up: it waits until his feet are there. How
  // long it was held meanwhile (p.sure) is added on afterwards: a tap is a hop, a hold a leap.
  if (p.buffer > 0 && p.swing > 0 && !grounded && p.vy > 0 && ix * p.vx > 0) { p.buffer = K.buffer; p.sure = Math.min(0, p.sure) - (i.jump ? dt : 0); }
  else if (p.buffer > 0) {
    p.sure = Math.max(0, -p.sure);
    const hot = p.hot > 0 && ix === p.hotX;
    if (p.slide > 0 && !p.low && !(p.slideT < .1 && isFloor(T, p.on))) {
      // Out of a slide: long and flat.
      const s = Math.sign(p.vx); p.vx = s * Math.max(K.skipV, Math.abs(p.vx)); p.vy = K.skip; p.flat = .7; p.slide = 0; p.on = null; p.coyote = p.buffer = 0; p.cutable = true; p.crouch = false; p.h = 1.7;
      run.emit('jump', { x: p.x, y: p.y, leap: 'slide' });
    } else if (p.kickT > 0 && !grounded && ix !== p.side) {
      kick(run, p, p.side, ix, iy);   // just let go of a wall: still a kick off it
    } else if (grounded && iy < 0 && isFloor(T, p.on) && lands(run, p)) {
      p.slide = 0; p.drop = p.dropO = p.on; p.dropT = .7; p.on = null; p.coyote = 0; p.buffer = 0; p.vy = -3;
      run.emit('drop', { x: p.x, y: p.y });
    } else if (p.coyote > 0 && !p.low) {
      p.vy = K.jump + (p.on?.dy > 0 ? Math.min(7, p.on.dy / dt * .5) : 0);
      p.on = null; p.coyote = 0; p.buffer = 0; p.cutable = true; p.slide = 0;
      if (hot) { p.vx = ix * K.leapV; p.flat = .7; p.hot = 0; }
      run.emit('jump', { x: p.x, y: p.y });
    } else if (p.air > 0) {
      p.air--; p.vy = K.boost; p.buffer = 0; p.spin = .42; p.cutable = true;
      if (ix) p.vx = ix * Math.max(Math.abs(p.vx), K.run * .92);
      run.emit('spin', { x: p.x, y: p.y });
    }
  }
  let off = release;
  if (p.sure > 0) { off = false; if (!i.jump) { p.sure = Math.max(0, p.sure - dt); off = !p.sure; } }
  if (off && p.vy > 0 && p.cutable) { p.vy *= K.cut; p.cutable = false; }

  const g = p.vy > 0 ? K.gravity : K.gravity * 1.12;
  if (p.dive) { p.diveT += dt; p.vy = -K.dive; if (iy > 0 || p.diveT > 1.1) { p.dive = false; p.vy = -8; } else if (stomp(run, p, dt)) return finish(run, p, dt); }
  else p.vy = Math.max(p.vy - g * dt, -K.fall * (iy < 0 ? 1.25 : 1));
  if (grounded && p.on) p.vy = Math.min(p.vy, 0);

  const fell = p.vy, floor = p.on;
  if (p.vy > 0) nudge(T, p, dt);
  move(T, p, dt, HIM); shoved(T, p);
  if (p.on) {
    if (!floor) {
      p.vy = 0; p.spin = 0;
      if (p.dive) thump(run, p, ix);
      run.emit(fell < -23 ? 'landHard' : 'land', { x: p.x, y: p.y, v: -fell, slam: p.dive });
    }
    p.vy = 0; p.air = 1; p.airDash = 1; p.cutable = p.dive = false; p.flat = 0;
    set(p, 'ground');
    const s = p.stride;
    p.stride += Math.abs(p.vx) * dt;
    if (Math.abs(p.vx) > 2 && Math.floor(p.stride / 1.55) !== Math.floor(s / 1.55)) run.emit('step', { x: p.x, y: p.y });
  } else {
    set(p, 'air'); p.slide = 0;
    if (!p.dive) grabs(run, p, ix, iy);
  }
  if (p.crush) { const q = p.crush, l = q.x0 + q.px - p.hw - .05, r = q.x1 + q.px + p.hw + .05; p.crush = null; run.hurt(1, (l + r) / 2, p.y + 2, 'crush'); p.x = p.x - l < r - p.x ? l : r; }
  finish(run, p, dt);
}

// Held upside down by the ankle, at p.caught: { x, y, f }. Whoever holds him sets it, moves it
// and clears it. He can only aim and fire. Being hurt ends it, and so does the end of f.
function hanging(run, p, i, dt) {
  const { x, y, f } = p.caught;
  if (p.hurtT > 0 || f && (f.dead || f.ghost)) { p.caught = null; if (!(p.hurtT > 0)) p.spin = .3; return false; }
  set(p, 'air'); p.on = null; p.x = x; p.y = y - 1.7; p.h = 1.7; p.crouch = p.cutable = p.dive = false; p.vx = p.vy = p.push = p.slide = p.flat = p.rush = p.spin = p.buffer = p.soon = p.coyote = 0;
  aim(run, p, i, Math.abs(i.x) > .3 ? Math.sign(i.x) : 0, Math.abs(i.y) > .4 ? Math.sign(i.y) : 0, dt); finish(run, p, dt); return true;
}
// Down through the floor only where he comes out on something: another floor, below him or as near to it as he can steer
// in the fall (in the Macrophage's shaft that's a way out of a blow), not too deep to reach alive, not under acid. Else it's a jump.
export const STEER = [0, -1.5, 1.5, -3, 3];
const lands = (run, p) => { const low = Math.max(run.arenaKill ?? -1e9, p.safe.y - 20); for (const d of STEER) { const g = run.T.ground(p.x + d, p.y - .5, 0); if (g && g.y > low && !(run.tide && g.y < run.tide.y) && (!d || g.y < p.y - 1.5)) return true; } return false; };
const HIM = { rig: true };   // for body.js
const none = [], isFloor = (T, o) => !!o && T.floors[o.id] === o;

// Sliding. Downhill it doesn't end, and it gathers speed. Whatever is small and in the way gets both boots.
function skid(run, p, iy, dt) {
  const K = TUNE, s = Math.sign(p.vx), f = p.on, k = isFloor(run.T, f) ? (f.y1 - f.y0) / (f.x1 - f.x0) * s : 0;
  p.slideT += dt; p.slide -= dt;
  if (k < -.06 && iy < 0) { p.slide = Math.max(p.slide, .14); p.vx = approach(p.vx, s * K.slideMax, 24 * dt); } else p.vx = approach(p.vx, s * K.run, (k > .06 ? 24 : 11) * dt);
  for (const f of run.foes) {
    if (f.dead || f.ghost || f.part || f.boss || f.duel || f.w > 1.5 || f.slid > run.time - .5 || !run.strike) continue;
    if (Math.abs(f.x - p.x - s * .5) > f.w * .5 + .7 || f.y > p.y + 1.2 || f.y + f.h < p.y - .1) continue;
    f.slid = run.time; f.stun = Math.max(f.stun || 0, .9); f.vx = s * 11; f.vy = 8; p.grace = Math.max(p.grace, .14);
    run.strike(f, 6, '', { x: f.x, y: f.y + f.h * .5, vx: s * 24, vy: 8, k: 'heel' }); run.emit('stomp', { x: f.x, y: f.y + f.h * .4, f, side: s });
  }
}
// Heels on a head: up again, with everything back in his legs. A crowd is a staircase.
// A floor on the way counts first. Of a boss, whatever is soft counts before the shell,
// and the shell only bounces him. f.heel: what a boot does to it. f.boot(run, f): it has
// seen this before, and true means it dealt with him itself.
function stomp(run, p, dt) {
  const K = TUNE, y1 = p.y + p.vy * dt; if (!run.strike) return false;
  const g = run.T.ground(p.x, p.y + .05, 0); if (g && g.y >= y1 - .05 && g.o !== p.drop) return false;
  let hit = null, top = 0;
  for (const f of run.foes) {
    if (f.b === p) return false;   // Killer T, in RIG's body
    if (f.dead || f.ghost || hit && !(f.weak && !hit.weak)) continue;
    const head = f.y + f.h;
    if (f.shape ? f.shape(p.x, y1 - .1, p.x, p.y + .5, .4) : Math.abs(f.x - p.x) < f.w * .5 + p.hw + .15 && p.y > f.y + f.h * .35 && y1 < head + .05) { hit = f; top = f.shape ? p.y : head; }
  }
  if (!hit) return false;
  p.dive = false; if (hit.boot?.(run, hit)) return true;
  // On a boss it's a way up, not a way to win: little harm, hardly any cover, and the dash has to recover.
  const big = hit.part || hit.duel || hit.boss; if (!big) p.dashWait = 0;
  p.y = Math.max(p.y, top); p.vy = K.bounce; p.air = 1; p.airDash = 1; p.spin = .42; p.cutable = false; p.grace = Math.max(p.grace, big ? .1 : .22);
  run.strike(hit, hit.heel ?? (big ? 3 : 10), '', { x: p.x, y: top, vx: 0, vy: -30, k: 'heel' }); run.emit('stomp', { x: p.x, y: top, f: hit, side: 0 });
  return true;
}
function thump(run, p, ix) {
  p.vx = ix * TUNE.run; if (!run.strike) return;
  for (const f of run.foes) if (!f.dead && !f.ghost && !f.part && !f.boss && !f.duel && Math.abs(f.x - p.x) < 1.7 + f.w * .5 && Math.abs(f.y - p.y) < 1.2) run.strike(f, 4, '', { x: f.x, y: f.y + f.h * .5, vx: Math.sign(f.x - p.x) * 10, vy: 9, k: 'heel' });
}
// Speed into a wall turns into speed up it.
function rush(run, p, v, fell = 0) {
  p.rush = TUNE.rush; p.vy = Math.max(p.vy, Math.min(TUNE.rushV, v * 1.12) + fell * .5); run.emit('wallrun', { x: p.x + p.wall * p.hw, y: p.y, side: p.wall });
}

// body.js lets go of a wall he's more than 2 cm inside, and he'd walk on into it. Whatever
// put him there: a hand's breadth or less, and he's back outside. But a step he can walk up
// (body.js: under half a metre) he's on his way up, not inside.
function shoved(T, p) {
  for (const q of T.bb.get(Math.floor(p.x / T.size)) || none) {   // not the driven ones
    if (!q.live || q.mv || q.driven || p.y + (p.on ? .5 : .3) >= q.y1 + q.py || p.y + p.h - .05 <= q.y0 + q.py) continue;
    const l = p.x + p.hw - q.x0 - q.px, r = q.x1 + q.px - p.x + p.hw, s = l < r ? -1 : 1, d = Math.min(l, r);
    if (d > .001 && d < .12 && !T.solid(p.x + s * (p.hw + d), p.y + p.h * .5)) { p.x += s * d; if (p.vx * s < 0) p.vx = 0; }
  }
}
// A helmet that only clips the corner of something overhead slips round it.
function nudge(T, p, dt) {
  const y = p.y + p.h + p.vy * dt, l = T.solid(p.x - p.hw * .88, y), r = T.solid(p.x + p.hw * .88, y); if (!l === !r) return;
  // Clear of it with his whole width: 3 cm inside, and body.js no longer sees a wall there and lets him walk in.
  const q = l || r, x = l ? q.x1 + q.px + p.hw + .002 : q.x0 + q.px - p.hw - .002; if (Math.abs(x - p.x) > .37 || p.vx * (x - p.x) < -1 || p.y + p.h > q.y0 + q.py + .05) return;
  if (!T.solid(x + (l ? 1 : -1) * p.hw, y) && !T.solid(x + (l ? 1 : -1) * p.hw, p.y + .1)) { if (p.vx * (x - p.x) < 0) p.vx = 0; p.x = x; }   // and his speed mustn't carry him straight back under it
}
function kick(run, p, side, ix, iy) {
  const K = TUNE; p.buffer = p.kickT = p.rush = 0; p.cutable = true;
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
    if (f.dead || f.ghost || f.hidden === true || f.shy === true || (f.part && !f.weak)) continue;   // true: a truce, an ambush. Not ours to point out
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
    else if (p.st === 'ground' && y < 0 && (!x || p.slide > 0)) { x = p.dir; y = 0; }
    if (!x && !y) x = p.dir;
    a = lean(run, p, Math.atan2(y, x));
  }
  if (p.st === 'cling') {
    // The wall is in the way on that side.
    const c = Math.cos(a);
    if (c * p.wall > .2) a = Math.atan2(Math.sin(a) || 1, .2 * p.wall);
  }
  if (!i.aim && Math.cos(a) * Math.cos(p.aim) < -.01) p.aim = Math.PI - p.aim;   // turned round on the keys: the rifle changes sides, it doesn't swing over his head
  p.aim = angTo(p.aim, a, (i.aim ? 60 : 46) * dt);
  const c = Math.cos(p.aim);
  if (Math.abs(c) > .12) p.aimDir = Math.sign(c); else p.aimDir = p.dir;
}

function grabs(run, p, ix, iy) {
  const T = run.T, K0 = TUNE;
  // A boot that nearly made the ledge makes the ledge.
  if (p.vy < 7 && ix) {
    const lip = T.ground(p.x + ix * .34, p.y + .62, 0);
    if (lip && lip.y > p.y + .02 && lip.y - p.y < .62 && lip.o !== p.drop && !(p.dropT > 0 && lip.o === p.dropO) && !T.solid(p.x, lip.y + 1) && !T.solid(p.x + ix * (p.hw + .17), lip.y + .9)) {
      p.y = lip.y + .01; p.x += ix * .16; p.vy = 0; p.on = lip.o; p.vx = Math.max(Math.abs(p.vx), 7) * ix;
      if (!(p.swing > 0)) run.emit('mantle', { x: p.x, y: p.y });
      p.swing = 0; return;
    }
  }
  // And hands that nearly made it catch the edge and swing him up. Only an edge, not the middle of a floor overhead.
  // They reach over his head, and however fast he's falling; but only for an edge that was
  // at his chest at the top of this jump. So nothing is higher than it looks.
  if (p.vy < 14 && ix && iy >= 0 && p.lock <= 0 && !p.dive) for (const reach of [1.9, 1.2]) {
    const lip = T.ground(p.x + ix * .6, p.y + reach, 0), h = lip ? lip.y - p.y : 0, o = lip?.o;
    if (h >= .62 && isFloor(T, o) && (h <= 1.2 || Math.max(lip.y, (ix > 0 ? o.y0 : o.y1) + o.py) <= p.peak + 1.2) && (p.vy < 3 || p.vy * p.vy / 120 < h - .03) && (o !== p.dropO || !(p.dropT > 0)) && (ix > 0 ? p.x < o.x0 + o.px + .7 : p.x > o.x1 + o.px - .7) && !T.solid(p.x, lip.y + .3) && !T.solid(p.x, lip.y + 1.2) && !T.solid(p.x + ix * .6, lip.y + 1)) {
      p.vy = Math.sqrt(2 * K0.gravity * (h + .12)); p.vx = ix * 7; p.lock = .08; p.coyote = .12; p.cutable = false; p.spin = 0; p.flat = 0; p.swing = .3;
      run.emit('mantle', { x: p.x, y: p.y, hands: lip.y }); return;
    }
  }
  if (p.wall && ix === p.wall && p.wallO && !p.wallO.slick && p.vy < 12 && p.lock <= 0) {
    const top = p.wallO.y1 + p.wallO.py;
    if (p.wallO.y1 - p.wallO.y0 > .9 && p.y + p.h * .5 < top + .4) {
      set(p, 'cling'); p.air = 1; p.airDash = 1; p.spin = 0; const v = p.slam > 0 ? K0.dash : Math.abs(p.vx), fell = Math.min(0, p.vy); p.vx = 0; p.vy = Math.max(0, p.vy * .5); p.flat = p.slam = p.rush = 0; if (v > 9 && iy >= 0 && fell > -16) rush(run, p, v, fell); p.dir = -p.wall;
      p.side = p.wall; p.holdO = p.wallO;
      run.emit('cling', { x: p.x + p.wall * p.hw, y: p.y + 1 });
      return;
    }
  }
  if ((iy > 0 || iy < 0 && !ix && p.vy < 0 && !p.dip && !p.dive && p.dropT > 0) && p.vy < 9 && p.stT > .06) {   // dropped through a deck with down still held: he wants the ladder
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
  if (p.rush > 0 && ix === side && iy >= 0) { p.rush -= dt; p.vy = approach(p.vy, K.climb * .5, 28 * dt); } else { p.rush = 0; p.vy = approach(p.vy, v, 160 * dt); }
  p.vx = 0;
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
      set(p, 'air'); p.y = Math.max(p.y, top - .55); p.vy = 9.8; p.vx = side * (p.rush > 0 ? K.sky : 9); p.rush = 0; p.lock = .1; p.dir = side; p.cutable = false; p.coyote = .12; p.swing = .2;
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
  let under = T.ground(p.x, p.y + .02, .02); if (under && under.o === p.drop) under = null;   // the deck he's climbing down through, or back up on
  const deck = p.drop && isFloor(T, p.drop) ? T.height(p.drop, p.x) : null; if (deck !== null && p.y < deck - 1.2 && T.rungAt(p.x, p.y + 1)) p.drop = null;
  p.x += p.vx * dt; p.y += p.vy * dt;
  if (ix) p.dir = ix;
  const s = p.stride; p.stride += (Math.abs(p.vx) + Math.abs(p.vy)) * dt;
  if (Math.floor(p.stride / 1.1) !== Math.floor(s / 1.1)) run.emit('climb', { x: p.x, y: p.y + 1 });
  if (p.buffer > 0) {
    p.buffer = 0; p.vy = iy < 0 ? -4 : K.jump * .96; p.vx = ix * K.run; p.cutable = true; set(p, 'air'); p.stT = iy < 0 ? -.3 : -.18;
    run.emit('jump', { x: p.x, y: p.y });
  } else if (p.vy < 0 && under && p.y <= under.y) { p.y = under.y; p.on = under.o; p.vy = 0; set(p, 'ground'); }
  else if (p.drop && deck !== null && iy > 0 && p.y >= deck) { p.y = deck; p.on = p.drop; p.drop = null; p.vy = 0; set(p, 'ground'); }
  else if (!T.rungAt(p.x, p.y + 1) && !(p.drop && (T.rungAt(p.x, p.y - .9) || T.rungAt(p.x, p.y - 1.7)))) {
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
  p.from = { x: p.x, y: p.y }; clear(run.T, p);
  set(p, 'recover'); p.vx = p.vy = 0; p.on = null; p.hurtT = 0;
  run.emit('reel', { x: p.x, y: p.y });
}
// Something may have come down on that spot since. Then it's the nearest side of it.
function clear(T, p) {
  const q = T.solid(p.safe.x, p.safe.y + .6); if (!q) return;
  const l = q.x0 + q.px - p.hw - .1, r = q.x1 + q.px + p.hw + .1, ok = x => { const g = T.ground(x, p.safe.y + .4, .1); return g && Math.abs(g.y - p.safe.y) < .7 && !T.solid(x, g.y + .6) ? g : null; };
  for (const x of p.safe.x - l < r - p.safe.x ? [l, r] : [r, l]) { const g = ok(x); if (g) { p.safe.x = x; p.safe.y = g.y; return; } }
}
function recover(run, p, dt) {
  const k = clamp(p.stT / .55, 0, 1), e = 1 - (1 - k) ** 3;
  p.x = p.from.x + (p.safe.x - p.from.x) * e;
  p.y = p.from.y + (p.safe.y + (run.T.solid(p.safe.x, p.safe.y + 1.8) ? .02 : 1.2) - p.from.y) * e + Math.sin(k * Math.PI) * 2.2;
  p.grace = 1.2;
  if (k >= 1) { set(p, 'air'); p.vy = 0; p.air = 1; p.airDash = 1; }
}
