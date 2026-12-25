import { bolt, BOLTS } from '../foes/index.js';
import { dropCell } from '../cells.js';
import { clamp, damp, hypot, lerp, smooth } from '../../core/math.js';

// MACROPHAGE. A mouth as wide as the shaft, climbing after you and eating the
// level. b.y is the height of its lips. It reaches up, tears ledges loose and
// drags them in (ride one too long and you go with it), sweeps with its claws,
// spits what it can't chew and, when it gapes, can be made to swallow things.
//
// The shaft is shut by two valves and a lid. Under each you make a stand; it
// tears the first open when it's hurt enough, or has waited long enough. The
// second it goes straight through, with you in its mouth.
//
//   rise  climb  inhale  stagger  hush  lunge  inside  heave  choke  last  fall
//
// Eyes, elbows, the throat and the hanging canisters are ordinary 'part' foes.
const HP = 3600, REACH = 11.2, FLOOR2 = .6;
const EYES = [[-10.6, 2.6], [-6.6, 4], [-2.4, 2.4], [2.6, 2.7], [6.9, 4.1], [10.8, 2.5]];

BOLTS.scrap = {
  // Thrown up behind the ledges, where it can't touch you, and down on its mark.
  step(run, b, dt) {
    b.vy -= 26 * dt; b.spin = (b.spin || 0) + b.rate * dt; const down = b.vy < 0;
    b.harmless = !down || b.y > b.ty + 2.7;
    if (down && b.y < b.ty) { b.gone = true; run.emit('mawLand', { x: b.tx, y: b.ty }); }
  },
};
BOLTS.acid = { step(run, b, dt) { b.vy = Math.max(b.vy - 20 * dt, -13); if (run.boss && b.y < run.boss.y - 9) { b.gone = true; run.emit('splat', { x: b.x, y: b.y }); } } };

export const macrophage = {
  start(run, o) {
    const T = run.T, b = {
      hp: HP, max: HP, name: 'MACROPHAGE', t: 0, st: 'rise', stT: 0, phase: 1, x: o.x + 16, cx: o.x + 16, x0: o.x + 3.2, x1: o.x + 28.8, y: 150, vy: 0,
      lock: FLOOR2, held: false, gape: .15, want: .15, belch: 0, view: 6.5, focus: { x: o.x + 16, y: 178, k: .45, ky: .6 }, top: 0, seg: 0, segT: 0, rips: [], spit: 4, breath: 11, eaten: 0, chew: 0, lean: 0, hurtT: 9,
      look: null, lookT: .3, eyes: [], arms: [], cans: [], haul: [], hatchY: 0, feed: 1.5, fed: 0,
      ease: clamp((run.flags.lost?.macrophage || 0) * .7, 0, 2),   // each fight lost, it spits less, slower, and winds up for longer
    };
    run.tide = null; run.arenaKill = -1e9; if (run.time < 5) { b.y = 163; b.stT = 1.1; }     // back from the dead: it's already on its way
    // Walking in here is the checkpoint. Nobody climbs back up to this twice.
    if (o.door) { const had = run.checkpoint.i === run.director.points.length - 1; run.checkpoint = { x: o.door[0], y: o.door[1], i: run.director.points.length - 1 }; for (const q of run.director.points) q.done = true; run.heal(5); run.emit(had ? 'heal' : 'checkpoint', { x: run.p.x, y: run.p.y, i: run.checkpoint.i }); }
    // It shuts the way you came.
    T.addBlock({ x0: o.x + 1.6, y0: 171, x1: o.x + 3.2, y1: 176.8, look: 'liner', slick: true });
    b.lid = T.floors.find(f => f.look === 'lid'); b.tongue = T.floors.find(f => f.tongue); b.hatch = T.blocks.find(q => q.look === 'hatch'); b.hatchY = b.hatch.y0;
    b.valves = [0, 1].map(i => T.blocks.filter(q => q.valve === i)); b.tops = [...b.valves.map(v => v[0].y0), b.hatchY].map(y => y - 14.5); b.top = b.tops[0];
    b.food = T.floors.filter(f => f.look === 'food'); b.tongue.live = false;
    EYES.forEach((q, i) => b.eyes.push({ i, ox: q[0], oy: q[1], x: b.x + q[0], y: b.y, shut: 1, f: null, back: 0 }));
    [-1, 1, -1, 1].forEach((side, i) => b.arms.push({ i, side, ox: side * (i < 2 ? 12 : 7.6), st: 'idle', t: 0, cd: 1.5 + i * 1.1, x: b.x + side * 9, y: b.y, ex: 0, ey: 0, vx: 0, vy: 0, grip: 0, f: null, joint: null, claw: null, limp: 0 }));
    for (const [x, y] of o.cans || []) can(run, b, x, y);
    // Lips: armor. Everything bounces off them.
    b.rim = run.addFoe('part', b.x, b.y, { w: 26, h: 3, touch: 0, guard: () => true, shape: (x0, y0, x1, y1, r) => { const dx = Math.abs(x1 - b.x); return b.st !== 'inside' && dx > 8.6 && dx < 13.4 && y1 < b.y + .9 + r && y1 > b.y - 8 ? { x: x1, y: y1 } : null; } });
    b.throat = run.addFoe('part', b.x, b.y - 3, { w: 13, h: 3.4, touch: 0, weak: true, ghost: true, onHit: (r, f, hurt) => wound(r, b, hurt * 1.5, 'throat') });
    arms(run, b, 0); run.emit('mawRumble', { x: b.x, y: 172 });
    return b;
  },
  step(run, b, dt) {
    const p = run.p;
    b.t += dt; b.stT += dt; b.hurtT += dt;
    STATES[b.st](run, b, dt, p);
    b.y += b.vy * dt; b.x = damp(b.x, b.cx + Math.sin(b.t * .7) * .7, 4, dt);
    b.gape = damp(b.gape, b.belch > 0 ? Math.max(b.want, .5) : b.want, 9, dt); b.chew = Math.max(0, b.chew - dt);
    b.throat.x = b.x; b.throat.y = b.y - 3.4; b.throat.ghost = b.gape < .45 || b.st === 'inside' || OVER.includes(b.st); b.rim.x = b.x; b.rim.y = b.y - 2;
    if (b.st === 'fall') { for (const a of b.arms) if (b.stT > .2) { a.y -= 46 * dt; a.ey -= 40 * dt; } } else { eyes(run, b, dt); arms(run, b, dt); cans(run, b, dt); feed(run, b, dt); }
    if (!OVER.includes(b.st)) jaws(run, b, p);
    if (!OVER.includes(b.st)) { p.safe.x = clamp(p.x, b.x0 + 2, b.x1 - 2); p.safe.y = ['inside', 'lunge', 'heave'].includes(b.st) ? b.y - 6 : b.y + 7; } // never reeled back into it
    b.focus.x = lerp(b.cx, p.x, .3); if (!OVER.includes(b.st)) b.focus.y = b.st === 'inside' ? b.y - 4.6 : b.y + 8.4 - 6 * (b.peek || 0);
    // The camera goes down with the first canister, so you see where it ends up.
    const c = b.show, look = c && c.shake && (c.st !== 'gone' || b.t - c.end < 1.5) && ['climb', 'inhale', 'stagger'].includes(b.st);
    if (look || b.peek > .01) { b.peek = damp(b.peek || 0, look ? 1 : 0, look ? 4 : 2.5, dt); if (['climb', 'inhale', 'stagger'].includes(b.st)) b.view = 6.5 + 2.5 * b.peek; }
  },
};
const OVER = ['choke', 'last', 'fall'];
const go = (b, st) => { b.st = st; b.stT = 0; };

const STATES = {
  // Something under the floor. Then no floor.
  rise(run, b, dt, p) {
    b.want = .1; b.vy = b.stT < 1.5 ? 0 : 15;
    if (b.lid.live) { b.lid.flash = .05; if (b.stT > .4 && Math.floor(b.stT * 4) !== Math.floor((b.stT - dt) * 4)) run.shake(p.x, p.y, .12 + b.stT * .1); }
    if (b.y > 169 && b.lid.live) {
      b.lid.live = false; run.emit('mawBurst', { x: b.x, y: 172 }); run.shake(p.x, p.y, 1); run.emit('say', { id: 'rash_4' });
      if (p.y < 176 && p.x > b.x0) { p.vy = 27; p.on = null; p.st = 'air'; p.air = 1; p.airDash = 1; p.hurtT = .2; p.buffer = 0; p.grace = Math.max(p.grace, 1.2); }
    }
    if (b.y > 171) { go(b, 'climb'); b.want = .2; }
  },
  climb(run, b, dt, p) {
    const gap = p.y - b.y, low = [0, .55, .75, 1.15][b.phase], pace = clamp((gap - [0, 11.5, 11, 10][b.phase]) * .6, low, [0, 3.4, 4, 5][b.phase] + Math.max(0, gap - 17));
    b.vy = damp(b.vy, b.y >= b.top ? 0 : pace, 4, dt); b.want = .16 + .06 * Math.sin(b.t * 2.2);
    b.segT += b.y > b.top - 3 ? dt : 0;
    if (b.phase === 1 && b.seg === 1 && b.segT > 14) b.next = 'hush';        // stall, and it comes for you all the same
    if (b.seg === 0 && !b.prying && b.y > b.top - 3 && b.belch <= 0 && (b.hp < HP * .84 || b.segT > 16)) pry(run, b);
    if (b.next === 'hush' && b.seg === 1) { b.next = null; go(b, 'hush'); run.emit('mawHush', { x: b.x, y: b.y }); return; }
    // Spit.
    b.spit -= dt;
    if (b.belch > 0) {
      b.belch -= dt;
      if (b.belch < .42 && b.shotsLeft > 0 && (b.gulp = (b.gulp || 0) - dt) <= 0) {
        b.gulp = .09; b.shotsLeft--; const k = b.shotsLeft - (b.volley - 1) / 2, L = run.landing(.6), m = mark(run, b, clamp(L.x + k * 3.6 + run.rng.range(-.6, .6), b.x0 + 1, b.x1 - 1), L.y + Math.abs(k) * .4);
        if (m) { const x = b.x + k * 1.1, y = b.y + .5, t = run.rng.range(1.2, 1.4) + b.ease * .15; bolt(run, 'scrap', x, y, (m.x - x) / t, (m.y - y) / t + 13 * t, { r: .62, life: 5, rate: run.rng.range(-9, 9), kind: run.rng.int(0, 2), tx: m.x, ty: m.y, fly: t, through: true, harmless: true }); run.emit('mawSpit', { x, y }); }
      }
    } else if (b.spit <= 0) { b.spit = run.rng.range(5.4, 7.2) - b.phase * .5 + b.ease * 1.4; b.belch = 1.25; b.volley = b.shotsLeft = Math.round(2 + b.phase - b.ease); run.emit('mawBelch', { x: b.x, y: b.y }); }
    if (!run.flags.fed && (b.shown || 0) < 2 && (!b.show || b.show.st === 'gone') && b.t > 5 + (b.shown || 0) * 8 && b.seg === 0 && b.belch <= 0 && gap < 18) { b.show = loose(run, b); b.shown = (b.shown || 0) + 1; b.breath = 2.6; b.spit = 8; }
    b.breath -= dt * (b.cans.some(c => c.st === 'hang' && c.y > b.y + 4 && c.y < b.y + 15) ? 1.9 : 1);  // it gapes for a canister
    if (b.breath <= 0 && b.belch <= 0 && gap < 15) { b.breath = [0, 14, 12, 10][b.phase]; go(b, 'inhale'); run.emit('mawInhale', { x: b.x, y: b.y }); }
  },
  // Mouth wide. Everything loose goes in, and so would you. So would a canister.
  inhale(run, b, dt, p) {
    b.want = 1; b.vy = damp(b.vy, b.y >= b.top ? 0 : .5, 4, dt);
    const k = smooth(.6, 1.2, b.stT) * smooth(4.1, 3.6, b.stT), away = b.cx - p.x;
    b.pull = k;
    if (k > 0 && p.st !== 'dash' && p.st !== 'cling') { const near = clamp(1.5 - (p.y - b.y) / 18, .3, 1); if (p.on) p.x += clamp(away * .2, -1, 1) * 2 * k * dt; else { p.vx += clamp(away * .3, -1, 1) * 16 * k * near * dt; p.vy -= 13 * k * near * dt; } }
    for (const c of run.pickups) if (!c.cap) { c.vx += (b.cx - c.x) * k * dt; c.vy -= 16 * k * dt; }
    // Early on, one canister comes off its chain by itself. Now you know what they're for.
    const c = b.show; if (c && c.st === 'hang' && b.stT > .7) { if (!c.shake) run.emit('canLoose', { x: c.x, y: c.y }); c.shake = (c.shake || 0) + dt; c.hit = 1; if (c.shake > .75) { c.st = 'fall'; c.f.dead = c.f.lost = true; run.emit('canDrop', { x: c.x, y: c.y }); } }
    if (b.stT > 4.1) { b.pull = 0; go(b, 'climb'); b.want = .1; run.emit('mawSnap', { x: b.x, y: b.y }); }
  },
  // Something went down wrong.
  stagger(run, b, dt) {
    b.want = 1; b.vy = damp(b.vy, b.stT < .8 ? -3.4 : -.3, 6, dt); b.pull = 0;
    if (b.stT > b.stun) { go(b, 'climb'); b.want = .1; b.spit = Math.max(b.spit, 1.4); run.emit('mawSnap', { x: b.x, y: b.y }); }
  },
  // It goes quiet and sinks out of sight.
  hush(run, b, dt, p) {
    b.want = .02; b.vy = damp(b.vy, b.stT < 1.3 ? -7 : 0, 5, dt); b.pull = 0;
    for (const a of b.arms) drop(b, a);
    if (b.stT > 1.7) { go(b, 'lunge'); run.emit('mawLunge', { x: b.x, y: b.y }); run.shake(p.x, p.y, .8); }
  },
  // Then it's all round you.
  lunge(run, b, dt, p) {
    b.want = 1; b.vy = Math.min(34, b.vy + 130 * dt); for (const c of b.cans) if (c.st !== 'gone' && c.y < b.y + 3) { c.st = 'gone'; c.f.dead = c.f.lost = true; }
    if (p.y < b.y - 7.6 || b.y > b.top + 10) {
      b.vy = 0; b.tongue.live = true; b.gland = run.addFoe('part', b.x, b.y - 5.4, { w: 2.6, h: 2.8, hp: 150, touch: 0, weak: true, points: 1500, heat: .3, cell: '?', onHit: (r, f, hurt) => { wound(r, b, hurt * 2.2, 'gland'); r.emit('mawGag', { x: f.x, y: f.y }); } });
      go(b, 'inside'); b.drip = 1; run.emit('mawSwallow', { x: b.x, y: b.y }); run.shake(p.x, p.y, 1); p.grace = Math.max(p.grace, .8);
    }
  },
  inside(run, b, dt, p) {
    b.want = b.stT < .25 ? 1 : 0; b.vy = 0; b.view = damp(b.view, -2.5, 4, dt);
    const ty = b.y - 9; seat(b.tongue, ty + Math.sin(b.t * 5) * .12, dt);
    p.x = clamp(p.x, b.x - 7.6, b.x + 7.6); if (p.y < ty - .2) { p.y = ty + .3; p.vy = 0; } if (p.y + p.h > b.y - 1.4) { p.y = b.y - 1.4 - p.h; p.vy = Math.min(p.vy, 0); }
    if (p.st === 'recover') p.st = 'air';
    b.gland.x = b.x + Math.sin(b.t * 1.6) * 2.4; b.gland.y = b.y - 5.2 + Math.sin(b.t * 2.3) * .4;
    b.drip -= dt; if (b.drip <= 0 && b.stT < 9.4) { b.drip = lerp(.62, .34, clamp(b.stT / 9, 0, 1)); const x = b.x + run.rng.range(-7.4, 7.4); run.emit('mawDrip', { x, y: b.y - 1.6 }); bolt(run, 'acid', x, b.y - 1.6, 0, 1.5, { r: .32, life: 3 }); }
    if (b.gland.dead || b.stT > 11) {
      if (!b.gland.dead) { b.gland.dead = b.gland.lost = true; run.hurt(1, b.x, p.y, 'maw'); }
      b.tongue.live = false; run.bolts.forEach(q => { if (q.k === 'acid') q.gone = true; }); go(b, 'heave'); run.emit('mawHeave', { x: b.x, y: b.y }); run.shake(p.x, p.y, 1); if (b.seg === 1) rip(run, b);
      Object.assign(p, { vy: 50, vx: 0, on: null, st: 'air', air: 1, airDash: 1, hurtT: .4, buffer: 0, cutable: false }); p.grace = Math.max(p.grace, 1.6);
    }
  },
  // Up you go.
  heave(run, b, dt, p) {
    b.want = 1; b.view = damp(b.view, 6.5, 3, dt); b.vy = damp(b.vy, b.stT < .5 ? -5 : -.5, 8, dt);
    if (b.stT > .9) { b.phase = 2; go(b, 'stagger'); b.stun = 2.6; b.view = 6.5; b.lookT = .8; }
  },
  // Out of health. It jams, the hatch springs, and the line has you out of there
  // before it's finished shaking. Nothing it does from here can hurt.
  choke(run, b, dt, p) {
    p.grace = 1; b.pull = 0; b.belch = 0; b.view = damp(b.view, 8, 3, dt); b.focus.k = .5; b.focus.y = b.hatchY - 1; b.focus.ky = .55;
    b.vy = damp(b.vy, b.stT < .5 ? -4 : b.y > b.hatchY - 19 ? -16 : 0, 6, dt); b.want = b.stT < .5 ? .5 + .5 * Math.sign(Math.sin(b.stT * 26)) : .02;
    if (b.stT > .12 && !b.jam) { b.jam = 1; run.emit('mawJam', { x: b.x, y: b.y }); run.shake(b.x, b.y, .4); }
    if (b.stT > .5 && b.hatch.live) {
      b.hatch.live = false; run.flags.day = true; run.emit('mawDay', { x: b.cx, y: b.hatch.y0 });
      run.level.hold = { x: b.cx, y: b.hatchY + 6.5 }; Object.assign(p, { from: { x: p.x, y: p.y }, safe: { ...run.level.hold }, st: 'recover', stT: 0, vx: 0, vy: 0, on: null, hurtT: 0 }); run.emit('reel', { x: p.x, y: p.y });
    }
    if (b.stT > .62 && b.jam < 2) { b.jam = 2; run.emit('mawHush', { x: b.x, y: b.y }); }
    if (b.stT > 1.3) { go(b, 'last'); run.emit('mawLunge', { x: b.x, y: b.y }); run.shake(p.x, p.y, .6); }
  },
  // Everything it has left, straight up, through whatever's still there.
  last(run, b, dt, p) {
    p.grace = 1; keep(b, p); const top = b.hatchY + 4.5; b.want = 1; b.focus.y = b.hatchY + 2;
    if (!b.up) { b.vy = Math.min(62, b.vy + 260 * dt); if (b.y + b.vy * dt >= top) { b.y = top; b.vy = 0; b.up = b.stT; run.stop = .07; run.emit('mawTop', { x: b.x, y: b.y }); run.shake(p.x, p.y, 1); } return; }
    b.vy = 0; const t = b.stT - b.up; b.y = top + .5 * Math.sin(t * 21) * smooth(.5, .1, t); b.want = t > .2 && t < .34 ? .3 : 1;     // one snap, just under your feet
    b.shut = smooth(.5, .62, t);                                                        // the hatch, coming in from both sides
    if (t > .62) {
      b.shut = 1; b.hatch.live = true; go(b, 'fall'); b.cut = b.y; run.stop = .4;
      for (const f of run.foes) if (f.part && !f.dead) f.dead = f.lost = true; for (const e of b.eyes) e.f = null; for (const a of b.arms) a.joint = a.claw = null; b.throat.dead = b.rim.dead = true;
      run.emit('mawSlam', { x: b.cx, y: b.hatchY + 1 }); run.shake(p.x, p.y, 1); run.score += 5000 * (1 + run.diagnosis);
    }
  },
  // The head comes apart. The rest of it takes a while to reach the bottom.
  fall(run, b, dt, p) {
    p.grace = 1; keep(b, p); b.vy = 0; b.y = b.cut; b.want = 1; b.focus.y = b.hatchY + 4; b.view = damp(b.view, 5, 1.2, dt);
    if (b.stT > .55 && !b.still2) { b.still2 = true; run.emit('mawHush', { x: b.x, y: b.y }); }
    if (b.stT > 1.45 && !b.thump) { b.thump = true; run.emit('mawThump', { x: b.cx, y: b.hatchY - 6 }); run.shake(p.x, p.y, .7); run.emit('say', { id: 'rash_5' }); }
    if (b.stT > 1.95) {
      run.flags.maw = 'dead'; run.arenaKill = undefined; run.boss = null; run.heal(5); run.emit('bossDead', { k: 'macrophage' });
      ['?', 'R', 'A', 'S', 'B'].forEach((el, i) => dropCell(run, b.cx + (i - 2) * 2.4, b.hatchY + 8, el, { vx: (i - 2) * 2, vy: 13 }));
    }
  },
};
// You're on the grating over the hatch, and you stay on it until this is done.
const keep = (b, p) => { p.x = clamp(p.x, b.cx - 6.6, b.cx + 6.6); };

// Somewhere to come down: on a ledge, near where it was meant for, and not on top of another.
function mark(run, b, x, y) {
  let best = null, bs = 5.5;
  for (const f of run.T.floors) {
    if (!f.live || f.haul || f.look === 'none' || f.x0 < b.x0 - 1 || f.x1 > b.x1 + 1 || f.y0 < b.y + 2) continue;
    const q = clamp(x, f.x0 + .5, f.x1 - .5), d = Math.abs(q - x) + Math.abs(f.y0 - y) * .8;
    if (d < bs && !run.bolts.some(o => o.k === 'scrap' && !o.gone && Math.abs(o.tx - q) < 2.3 && Math.abs(o.ty - f.y0) < 1.5)) { bs = d; best = { x: q, y: f.y0 }; }
  }
  return best;
}
// Both long arms go up, get their claws in the seam, and pull the valve down into its mouth.
function pry(run, b) {
  b.prying = true; b.spit = Math.max(b.spit, 3); b.breath = Math.max(b.breath, 3.5);
  for (const a of b.arms) if (a.i < 2) { drop(b, a); if (a.st === 'limp') a.st = 'idle'; arm(a, 'pry'); a.f = null; }
  run.emit('mawPry', { x: b.cx, y: b.valves[b.seg][0].y0 });
}
function rip(run, b) {
  const v = b.valves[b.seg]; for (const o of v) { o.live = false; b.rips.push({ o, t: 0, y: 0, vy: 2, side: o.half ? 1 : -1 }); }
  run.emit('mawRip', { x: b.cx, y: v[0].y0 }); run.shake(run.p.x, run.p.y, .8);
  b.seg++; b.segT = 0; b.top = b.tops[b.seg]; b.prying = false;
}
// The share of its health that can't be touched yet. The bar shows it locked; the gland in its throat is the key.
const locked = b => (b.phase > 1 || b.st === 'heave' ? 0 : b.st === 'inside' ? .5 : FLOOR2);
// Damage that counts. The fight can't skip the part where it swallows you.
function wound(run, b, n, why) {
  if (b.st === 'rise' || OVER.includes(b.st) || run.over) return;   // it never dies to a shot that lands after you have
  b.hurtT = 0; const was = b.hp, floor = HP * locked(b); b.hp -= n;
  if (b.phase === 1 && b.hp <= floor) { b.hp = Math.min(was, floor);   // what's gone stays gone: it never gets any back
    if (b.st === 'climb') b.next = 'hush'; else if (b.st === 'inhale' || b.st === 'stagger') b.after = 'hush'; }
  if (b.phase === 2 && b.hp <= HP * .26) { b.phase = 3; run.emit('mawRage', { x: b.x, y: b.y }); }
  if (b.phase > 1 && b.hp <= 0) {
    b.hp = 0; go(b, 'choke'); b.belch = 0; run.stop = .3; run.emit('mawChoke', { x: b.x, y: b.y });
    run.bolts.length = 0; for (const a of b.arms) drop(b, a); for (const f of run.foes) if (!f.part && !f.dead) run.slay(f);
  }
}
function stagger(run, b, t) { if (['climb', 'inhale', 'stagger'].includes(b.st)) { go(b, 'stagger'); b.stun = t; b.belch = 0; for (const a of b.arms) if (a.st !== 'limp') { drop(b, a); a.cd = t * .6 + a.i * .4; } run.emit('mawStagger', { x: b.x, y: b.y }); } }

// Teeth. Fall in and you're bitten and thrown back out, never lost.
function jaws(run, b, p) {
  if (b.after && b.st === 'climb') { b.next = b.after; b.after = null; }
  if (['inside', 'lunge', 'heave', 'rise'].includes(b.st) || p.st === 'down' || p.y > b.y + .5) return;
  if (b.st === 'climb' || b.st === 'inhale') run.hurt(1, p.x, p.y - 1, 'maw'); // it only bites when it's hunting
  if (p.st === 'down') return;
  // High enough to reach whatever is still there to land on.
  let up = 7; for (const f of b.food) if (f.live && !f.haul && f.y0 > b.y + 1.5) { up = Math.max(up, f.y0 - b.y + 1.6); break; }
  if (b.seg === 2) up = Math.max(up, Math.min(11, b.hatchY - 5.4 - b.y + 1.6));
  Object.assign(p, { vy: Math.sqrt(120 * Math.min(up, 15)), on: null, st: 'air', air: 1, airDash: 1, hurtT: .2, buffer: 0, y: b.y + .55, cutable: false }); b.chew = .5; run.emit('mawChomp', { x: p.x, y: b.y });
}
// Whatever the lips pass is gone.
function feed(run, b, dt) {
  for (const q of b.rips) { q.t += dt; q.vy += 34 * dt; q.y -= q.vy * dt; if (q.o.y0 + q.y < b.y) { q.done = true; b.chew = 1; run.emit('mawCrunch', { x: b.cx + q.side * 5, y: b.y, w: 9, big: true }); } }
  if (b.rips.length) b.rips = b.rips.filter(q => !q.done);
  if (b.st === 'last') for (const f of run.T.floors) if (f.crown && f.live && f.y0 < b.y + 2.4) { f.live = false; run.emit('mawCrunch', { x: (f.x0 + f.x1) / 2, y: f.y0, w: f.x1 - f.x0, big: true }); }
  for (const f of b.food) if (f.live && !f.haul && f.y0 < b.y + .7) { f.live = false; b.eaten++; b.chew = .3; run.emit('mawCrunch', { x: (f.x0 + f.x1) / 2, y: b.y, w: f.x1 - f.x0 }); }
  for (const h of b.haul) {
    const f = h.f, a = h.arm; h.t += dt; h.v = Math.min(15, h.v + 12 * dt);
    const cx = (f.x0 + f.x1) / 2, oy = f.py, ox = f.px;
    f.py -= h.v * dt; f.px += clamp(b.x - cx - f.px, -1, 1) * h.v * .45 * dt; f.dy = f.py - oy; f.dx = f.px - ox; h.rot = damp(h.rot, a.side * .5 * Math.min(1, h.t), 3, dt);
    if (h.t > .55) f.live = false; // tips you off
    a.x = cx + f.px + a.side * (f.x1 - f.x0) * .36; a.y = f.y0 + f.py - .2;
    if (f.y0 + f.py < b.y) { h.done = true; f.live = false; f.haul = null; b.eaten++; b.chew = .7; run.emit('mawCrunch', { x: cx + f.px, y: b.y, w: f.x1 - f.x0, big: true }); arm(a, 'idle', run.rng.range(1.2, 2.4)); }
  }
  b.haul = b.haul.filter(h => !h.done);
}
function seat(f, y, dt) { const o = f.py; f.py = y - f.y0; f.dy = Math.abs(f.py - o) < 1 ? f.py - o : 0; }

// ------------------------------------------------------------------- eyes
// One open at a time, up on its stalk where you can hit it: that's the target.
// The rest stay shut. Put out three and it reels with its mouth open.
function eyes(run, b, dt) {
  const p = run.p, awake = ['climb', 'inhale', 'stagger'].includes(b.st), all = ['choke', 'last'].includes(b.st);
  b.lock = locked(b); b.held = b.lock > 0 && b.hp <= HP * b.lock + 1;   // nothing more to win here: it squeezes its eyes shut (and still knows where you are)
  if (awake && !b.look) { b.lookT -= dt; if (b.lookT <= 0) { let best = null, bs = 1e9; for (const e of b.eyes) { const s = Math.abs(b.x + e.ox - p.x) + (e.i === b.was ? 40 : 0) + run.rng.range(0, 7); if (s < bs) { bs = s; best = e; } } b.look = best; grow(run, b, best); run.emit('mawLook', { x: best.x, y: best.y, e: best }); } }
  for (const e of b.eyes) {
    const me = b.look === e, up = me && awake ? 1 : 0, tx = b.x + e.ox * (1 - .16 * up) + Math.sin(b.t * .9 + e.i * 1.9) * (.7 + .5 * up), ty = b.y + e.oy * (awake || all ? 1 : .4) + 2.7 * up + Math.sin(b.t * 1.3 + e.i * 2.3) * .5 + b.gape * .8;
    e.x = damp(e.x, tx, 6, dt); e.y = b.st === 'climb' || b.st === 'inhale' ? damp(e.y, ty, 8, dt) : damp(e.y, ty, 24, dt);
    e.shut = damp(e.shut, up && !b.held || all ? 0 : 1, 12, dt); e.lit = damp(e.lit || 0, b.held ? 0 : up, 7, dt);
    if (e.f) {
      if (e.f.dead) { e.f = null; b.look = null; b.was = e.i; b.lookT = 1; b.out = (b.out || 0) + 1; wound(run, b, 90); run.emit('mawEye', { x: e.x, y: e.y, left: 3 - b.out % 3 }); if (b.out % 3 === 0) stagger(run, b, 3.8); continue; }
      e.f.x = e.x; e.f.y = e.y - .95; e.f.shut = e.shut;
    }
    e.look = Math.atan2(p.y + 1 - e.y, p.x - e.x);
  }
}
function grow(run, b, e) { e.f = run.addFoe('part', e.x, e.y, { w: 1.9, h: 1.9, hp: 125, touch: 0, weak: true, points: 500, heat: .12, cell: (b.out || 0) % 3 === 1 ? '?' : undefined, shut: 1, guard: (r, f) => f.shut > .55, onHit: (r, f, hurt) => wound(r, b, hurt, 'eye') }); }
const sight = b => b.look ? 1 : .35; // with no eye open it guesses

// ------------------------------------------------------------------- arms
function arm(a, st, cd) { a.st = st; a.t = 0; if (cd !== undefined) a.cd = cd; if (st === 'idle') a.f = null; }
function drop(b, a) { // let go of everything
  if (a.st === 'pry') b.prying = false;
  const h = b.haul.find(q => q.arm === a); if (h) { h.done = true; h.f.live = false; h.f.haul = null; }
  if (a.f && !h) a.f.warn = 0;
  if (a.st !== 'limp') arm(a, 'idle', 2);
}
function arms(run, b, dt) {
  const p = run.p, T = run.T, fighting = b.st === 'climb' || b.st === 'inhale' && b.phase > 1;
  for (const a of b.arms) {
    a.t += dt; a.cd -= dt; const bx = b.x + a.ox, by = b.y - .6; let tx = a.x, ty = a.y, v = 12, grip = .25;
    a.on = a.i < 2 || b.phase > 1;
    if (!a.claw) a.claw = run.addFoe('part', a.x, a.y, { w: 1.9, h: 1.7, touch: 0, ghost: true });
    if (!a.joint && a.st !== 'limp' && a.on && !['rise'].includes(b.st)) a.joint = run.addFoe('part', a.ex, a.ey, { w: 1.5, h: 1.5, hp: 100, touch: 0, weak: true, points: 400, heat: .1, onHit: (r, f, hurt) => wound(r, b, hurt * .8, 'joint') });
    if (a.joint?.dead) { a.joint = null; const h = b.haul.find(q => q.arm === a); if (h) { h.done = true; h.f.live = false; h.f.haul = null; } if (a.f) a.f.warn = 0; arm(a, 'limp', 0); wound(run, b, 50); run.emit('mawArm', { x: a.ex, y: a.ey }); }
    if (b.st === 'last') { // hooked over the edge of the grating, pulling
      a.st = 'idle'; tx = b.cx + a.side * (a.i < 2 ? 7.2 : 4.6); ty = b.hatchY + (a.i < 2 ? 6.9 : 5.6); v = 95; grip = b.up ? 1 : .1;
    } else if (a.st === 'idle') {
      const w = b.t * .8 + a.i * 2; tx = b.x + a.side * (a.i < 2 ? 10.4 : 6.4) + Math.sin(w) * 1.6; ty = b.y + (a.on ? 6.6 : 2.4) + Math.cos(w * 1.3) * 1.2; v = 9;
      if (fighting && a.on && a.cd <= 0 && (!b.show || b.show.st === 'gone')) choose(run, b, a);   // nothing else happens while the first canister falls
    } else if (a.st === 'pry') { // hooked in the seam, hauling
      const gate = b.valves[b.seg] || [], y = gate[0]?.y0 ?? a.y; tx = b.cx + a.side * 1.6; ty = y - .5; v = 30; grip = a.t > .5 ? 0 : 1;
      if (b.prying) for (const o of gate) o.flash = .05;
      if (b.prying && gate.length && a.t > 1.5) rip(run, b); if (a.t > 1.5) arm(a, 'idle', 1.6 + a.i);
    } else if (a.st === 'reach') { // open claw, straight for a ledge. It's shaking already.
      const f = a.f; if (!f.live) { arm(a, 'idle', .6); continue; }
      tx = clamp(a.x, f.x0 + .8, f.x1 - .8); ty = f.y0 - .3; v = 26 * smooth(0, .5, a.t); grip = 1; f.flash = .05;
      if (a.t > .72 && Math.abs(a.y - ty) < 1.2) { arm(a, 'clamp'); run.emit('mawClamp', { x: a.x, y: a.y, f }); }
      if (a.t > 2.2) { f.warn = 0; arm(a, 'idle', .8); }
    } else if (a.st === 'clamp') { grip = 0; a.f.flash = .1; if (a.t > .42) { const f = a.f; f.haul = true; f.warn = 0; b.haul.push({ f, arm: a, t: 0, v: 1.5, rot: 0 }); arm(a, 'haul'); a.f = f; run.emit('mawTear', { x: a.x, y: a.y, f }); } }
    else if (a.st === 'haul') { grip = 0; v = 0; }
    else if (a.st === 'wind') { // back against the wall, at your height, for long enough to see it
      if (a.t < .55) a.at = clamp(p.y + .9 + (1 - sight(b)) * a.miss, b.y + 2.5, b.y + 17);
      tx = b.cx + a.side * 11.6; ty = a.at; v = 34; grip = 1; if (a.t > .92 + b.ease * .2) { arm(a, 'swipe'); a.from = a.x; run.emit('mawSwipe', { x: a.x, y: a.y, side: a.side }); }
    } else if (a.st === 'swipe') {
      const k = smooth(0, .46, a.t); a.x = lerp(a.from, b.cx - a.side * 8.4, k); a.y = damp(a.y, a.at, 20, dt); v = 0; grip = .55; if (a.t > .5) arm(a, 'spent');
    } else if (a.st === 'spent') { tx = a.x; ty = a.y - 1.5; v = 2.4; if (a.t > .75) arm(a, 'idle', run.rng.range(1.9, 3.2)); }
    else if (a.st === 'limp') { tx = b.x + a.side * 13.2; ty = b.y - 5; v = 14; grip = .8; if (a.t > [0, 9, 8, 6.5][b.phase]) arm(a, 'idle', 1); }
    if (v) { const dx = tx - a.x, dy = ty + (b.vy > 0 ? 0 : 0) - a.y, d = hypot(dx, dy), s = Math.min(d, (v * Math.min(1, d / 1.5 + .15)) * dt); if (d > 1e-4) { a.x += dx / d * s; a.y += dy / d * s; } if (a.st !== 'wind') a.y += b.vy * dt * .8; }
    a.grip = damp(a.grip, grip, 14, dt);
    // Two bones; the elbow bows outward.
    const d = Math.min(REACH * 2 - .05, Math.max(1, hypot(a.x - bx, a.y - by))), q = Math.atan2(a.y - by, a.x - bx), k = Math.acos(clamp(d / 2 / REACH, -1, 1)); a.bx = bx; a.by = by;
    const ang = q + k * (a.side > 0 ? -1 : 1); a.ex = clamp(bx + Math.cos(ang) * REACH, b.x0 + .2, b.x1 - .2); a.ey = by + Math.sin(ang) * REACH;
    if (a.joint) { a.joint.x = a.ex; a.joint.y = a.ey - .75; a.joint.ghost = !fighting && b.st !== 'stagger'; }
    a.claw.x = a.x; a.claw.y = a.y - .85; a.claw.touch = a.st === 'swipe' ? 1 : 0;
  }
}
function choose(run, b, a) {
  const p = run.p, busy = k => b.arms.some(q => q !== a && k.includes(q.st));
  if (!busy(['wind', 'swipe']) && run.rng.chance([0, .3, .34, .37][b.phase]) && p.y - b.y < 17) { a.miss = run.rng.range(-5, 5); arm(a, 'wind'); run.emit('mawWind', { x: a.x, y: a.y, side: a.side, arm: a }); return; }
  if (busy(['reach', 'clamp']) && b.phase < 3) { a.cd = .5; return; }
  // The one you're standing on, for choice. Never the last rung above you.
  let best = null, bs = 1e9;
  for (const f of b.food) {
    if (!f.live || f.haul || f.warn || f.tough || f.y0 < b.y + 2.6 || f.y0 > Math.min(b.y + 17, p.y + (b.phase > 2 ? 3.6 : .6))) continue;
    if (f.y0 > p.y + .5 && b.food.filter(q => q.live && !q.haul && Math.abs(q.y0 - f.y0) < .3).length < 2) continue;
    const c = (f.x0 + f.x1) / 2, s = Math.abs(c - (b.x + a.side * 6)) * .35 + (p.on === f ? -9 : 0) + Math.abs(f.y0 - p.y) * .6 + run.rng.range(0, 3) + (1 - sight(b)) * run.rng.range(0, 14);
    if (s < bs) { bs = s; best = f; }
  }
  if (!best) { a.cd = .6; return; }
  a.f = best; best.warn = 1; arm(a, 'reach'); a.f = best; run.emit('mawReach', { x: a.x, y: a.y, f: best });
}

// ------------------------------------------------------------------- canisters
function can(run, b, x, y) {
  const c = { x, y, y0: y, vy: 0, st: 'hang', hp: 14, rot: 0, t: 0 }; b.cans.push(c);
  c.f = run.addFoe('part', x, y - .95, { w: 1.3, h: 1.9, touch: 0, can: true, onHit: (r, f, hurt) => { c.hp -= hurt; c.hit = 1; if (c.hp <= 0 && c.st === 'hang') { c.st = 'fall'; f.dead = f.lost = true; r.emit('canDrop', { x: c.x, y: c.y }); } } });
}
// The one that falls by itself: let down on its chain over the mouth, where the fewest ledges hide it and RIG isn't standing.
function loose(run, b) {
  let x = b.cx, bs = 1e9; for (let q = -5; q <= 5; q++) { const c = b.cx + q, s = Math.abs(q) * .15 + (Math.abs(c - run.p.x) < 3 ? 3 : 0) + run.T.floors.filter(f => f.live && f.x0 < c + 1.2 && f.x1 > c - 1.2 && f.y1 > b.y && f.y1 < b.y + 12).length; if (s < bs) { bs = s; x = c; } }
  can(run, b, x, b.y + 21); const c = b.cans.at(-1); c.to = b.y + 11.5; run.emit('canFeed', { x, y: c.y }); return c;
}
function cans(run, b, dt) {
  // Out of shaft: the hatch's own feed line keeps lowering them, left and right,
  // and the mouth keeps opening for them. That's how you finish it up here.
  if (b.seg === 2 && b.y > b.top - 5 && !['choke', 'last', 'fall', 'hush', 'lunge', 'inside'].includes(b.st)) {
    b.feed -= dt; const up = b.cans.filter(c => c.st === 'hang' && c.y > b.y + 2).length;
    if (b.feed <= 0 && up < 2) { b.feed = 4.5; const x = b.cx + (b.fed++ % 2 ? 3.8 : -3.8); can(run, b, x, b.hatchY - .6); const c = b.cans.at(-1); c.to = b.hatchY - 8.2; run.emit('canFeed', { x, y: c.y }); }
  }
  for (const c of b.cans) {
    if (c.st === 'gone') continue; c.t += dt; c.hit = Math.max(0, (c.hit || 0) - dt * 3);
    if (c.st === 'hang' && c.to < c.y) { c.y = Math.max(c.to, c.y - 5 * dt); c.f.y = c.y - .95; }
    if (c.st === 'fall') { c.vy = Math.max(c.vy - 34 * dt, -24); c.y += c.vy * dt; c.x += clamp(b.x - c.x, -1, 1) * 2.4 * (b.gape > .45 ? 1 : .2) * dt; c.rot += dt * 3; }
    if (c.y < b.y + (b.gape > .45 && c.st === 'fall' ? -2 : 1) && b.st !== 'lunge') {
      const fed = c.st === 'fall' && b.gape > .45 && ['climb', 'inhale', 'stagger'].includes(b.st); c.st = 'gone'; c.end = b.t; if (!c.f.dead) c.f.dead = c.f.lost = true;
      run.emit('boom', { x: c.x, y: b.y - (fed ? 2 : 0), r: fed ? 7 : 4, els: 'B', size: 'l' });
      if (fed) { run.flags.fed = true; wound(run, b, 340, 'can'); run.emit('mawGulp', { x: c.x, y: b.y, can: true }); stagger(run, b, 3.6); } else if (c.vy) wound(run, b, 70, 'can');
    }
  }
  // Purge bombs go down the same way.
  if (b.gape > .45 && b.st !== 'inside') for (const s of run.shots) if (s.k === 'purge' && !s.gone && s.y < b.y - .5 && Math.abs(s.x - b.x) < 9) { s.gone = s.done = true; run.emit('boom', { x: s.x, y: b.y - 2, r: 8, els: s.els, purge: true, size: 'purge' }); run.emit('mawGulp', { x: s.x, y: b.y }); wound(run, b, 240, 'purge'); stagger(run, b, 3.6); }
}

// What a player can see coming: the lips, a claw drawn back against the wall and
// the line it will take, a ledge already shaking, and anything in the air.
macrophage.danger = (run, b, x, y, t) => {
  let k = 0; const feet = y - .85, hunting = b.st === 'climb' || b.st === 'inhale';
  if (hunting) { const lips = b.y + Math.max(0, b.vy) * t; k = feet < lips + .9 ? 1 : .4 * clamp(1 - (feet - lips - .9) / 2.6, 0, 1); }
  for (const a of b.arms) {
    if (a.st === 'wind' && a.t > .15 || a.st === 'swipe') {
      const left = a.st === 'wind' ? .92 + b.ease * .2 - a.t : -a.t, u = t - left; if (u < -.12 || u > .56 || Math.abs(y - a.at) > 1.75) continue;
      const from = a.st === 'wind' ? b.cx + a.side * 11.6 : a.from, cx = lerp(from, b.cx - a.side * 8.4, smooth(0, .46, u)), near = Math.abs(x - cx);
      k = Math.max(k, (near < 1.7 ? 1 : near < 4 ? .5 : .15) * (a.st === 'wind' && a.t < .55 ? .6 : 1));
    } else if ((a.st === 'reach' && a.t > .2 || a.st === 'clamp') && a.f) {
      const f = a.f, left = a.st === 'reach' ? 1.14 - a.t : .42 - a.t; if (t > left && x > f.x0 - .3 && x < f.x1 + .3 && Math.abs(feet - f.y0) < .5) k = Math.max(k, .45);
    }
  }
  for (const h of b.haul) { const f = h.f; if (f.live && x > f.x0 + f.px && x < f.x1 + f.px && Math.abs(feet - f.y0 - f.py) < .8) k = Math.max(k, .5); }
  for (const q of run.bolts) {
    if (q.k === 'scrap') { const left = q.fly - q.t; if (Math.abs(q.tx - x) < 1.25 && feet > q.ty - 1 && feet < q.ty + 2.4 && t > left - .22 && t < left + .1) k = Math.max(k, 1); }
    else if (q.k === 'acid') { const dy = q.y + Math.max(q.vy * t - 10 * t * t, -13 * t) - y; if (Math.abs(q.x - x) < .95) k = Math.max(k, Math.abs(dy) < 1.4 ? 1 : dy > 0 ? .25 : 0); }
  }
  return k;
};

// Where someone who knows this fight would be: a dozen metres above the lips, on
// a ledge nothing has hold of, and not at the height a claw is about to cross.
macrophage.stand = (run, b) => {
  const p = run.p;
  if (b.st === 'inside') return { x: clamp(b.gland.x + (p.x < b.gland.x ? -3 : 3), b.x - 6.5, b.x + 6.5), y: b.y - 9 };
  if (!['climb', 'inhale', 'stagger', 'heave'].includes(b.st)) return null;
  const want = b.y >= b.top - 2 ? b.y + 10 : b.y + 14, roof = b.seg < 2 ? b.valves[b.seg][0].y0 - 1.8 : b.hatchY - 1.8; let best = null, bs = 1e9;
  for (const f of run.T.floors) {
    if (!f.live || f.haul || f.warn || f.tongue || f.x1 < b.x0 || f.y0 < b.y + 5 || f.y0 > roof) continue;
    const x = clamp(p.x, f.x0 + .8, f.x1 - .8); let c = Math.abs(f.y0 - want) + Math.abs(x - p.x) * .3 + (p.on === f ? -1.2 : 0);
    for (const a of b.arms) if ((a.st === 'wind' && a.t > .3 || a.st === 'swipe') && Math.abs(f.y0 + .9 - a.at) < 1.9) c += 6;
    if (c < bs) { bs = c; best = { x, y: f.y0 }; }
  }
  return best;
};
