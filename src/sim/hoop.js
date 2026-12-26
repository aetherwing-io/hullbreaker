import { clamp, lerp } from '../core/math.js';

const FALL_LINK = 4;      // metres a plate (sim/bosses/grip.js, FALL.link)

// Through a ring of the tower. FIVE, the fall, after the arm has let go of itself: a long run with nothing on it. There the arm
// goes through one of the big rings, far ahead of him, and two pieces of it stay caught in the spines and come skating down the road
// towards him, lamps still burning. There's light under them: just enough for somebody who lies down. SLIDE is in this
// level from the start, and here it's needed at last. Too tall to jump, unless he's very good. One that catches him knocks him over and costs him half a second (daze), no more.
// at: where the two hang after the crash, just before the last hole. He's in the air then, thrown by the arm; the first comes loose when he lands,
// the second when the first is past him. Whoever the first one catches is thrown back a good way, and has the second to do better. till: whoever lands further on than that has no time left for it, and it goes by itself. low: how high it hangs.
export const HOOP = { at: [64.4, 66.4], till: [61.6, 64], wait: .3, breath: .15, back: 14, toss: 8.5, daze: .55, v: 9.5, long: 5.4, low: 1.25, high: 6.6, tell: .9, view: 30 };

// Where plate u lies just now, and how steep.
export function onArm(F, u, o = {}) { const i = clamp(Math.floor(u), 0, F.P.length - 1), a = F.P[i].f, k = clamp(u - i, 0, 1); o.x = lerp(a.x0, a.x1, k); o.y = lerp(a.y0, a.y1, k); o.a = Math.atan2(a.y1 - a.y0, a.x1 - a.x0); return o; }

export function stepHoops(run, L, dt) {
  const F = L.fall, p = run.p; if (!F || F.stage !== 'spring' && !F.hoops) return;
  const S = F.hoops ||= { st: 'wait', t: 0, feet: 0, list: [], hits: 0 }, r = F.r + (p.on?.plate ? clamp((p.x - F.P[F.r].f.x0) / FALL_LINK, 0, 1) : .5);
  if (S.st === 'wait') { if (F.stage !== 'spring') { S.st = 'done'; return; } if (F.st !== 'loose' || (S.t += dt) < HOOP.wait) return;
    if (r > HOOP.till[1] - 2) { S.st = 'done'; return; } S.st = 'on'; S.t = 0; L.view = HOOP.view;
    for (let i = 0; i < 2; i++) { const at = onArm(F, HOOP.at[i]); S.list.push({ i, u: HOOP.at[i], x: at.x, y: at.y, a: at.a, st: 'tell', t: 0, hit: false, up: 0 }); }
    run.emit('hoopHit', { x: S.list[1].x, y: S.list[1].y }); run.shake(p.x, p.y, .5); }
  if (S.st === 'done') return; S.t += dt; const [A, B] = S.list, stands = (S.feet = p.on?.plate ? S.feet + dt : S.hits ? 0 : S.feet) > (S.hits ? HOOP.breath : 0);      // knocked over: the other one waits till he's on his feet again
  if (S.t > HOOP.tell && stands) for (const h of S.list) if (h.st === 'tell' && (h === A || A.st === 'off' || A.st === 'gone' || A.u < r - .4)) { h.t = 0; h.st = r > HOOP.till[h.i] ? 'off' : 'on'; run.emit('hoopGo', { x: h.x, y: h.y, f: h, off: h.st === 'off' }); }
  for (const h of S.list) { h.t += dt; if (h.st === 'gone') continue;
    if (h.st === 'on') { h.u -= HOOP.v / FALL_LINK * dt; if (h.u < r - 5.5 || h.u < 41) { h.st = 'off'; h.t = 0; } }      // behind him: it comes loose, and stays behind above, like everything
    if (h.st !== 'off' && F.st !== 'loose') { h.st = 'off'; h.t = 0; }      // the arm has got hold of something: everything on it flies
    const at = onArm(F, h.u); h.x = at.x; h.y = at.y; h.a = at.a;
    if (h.st === 'off') { h.up = 9 * h.t + 34 * h.t * h.t; h.u -= HOOP.v / FALL_LINK * dt; if (h.t > 1.6) h.st = 'gone'; continue; }
    if (h.st !== 'on' || h.hit || p.caught || p.st === 'recover' || p.st === 'down') continue;
    const along = (p.x - h.x) * Math.cos(h.a) + (p.y - h.y) * Math.sin(h.a), over = (p.y - h.y) * Math.cos(h.a) - (p.x - h.x) * Math.sin(h.a);
    const under = Math.abs(along) < HOOP.long / 2 + p.hw * .6; if (under && p.on && p.slide > 0) p.slide = Math.max(p.slide, 3 * dt);      // as under any low roof: once in, he stays down till he's through (player.js, low)
    if (under && over + p.h > HOOP.low && over < HOOP.high) { h.hit = true; S.hits++; p.on = null; p.st = 'air'; p.stT = 0; p.slide = 0; p.coyote = 0; p.y += .05; p.vx = -HOOP.back; p.vy = HOOP.toss; p.lock = Math.max(p.lock, HOOP.daze); p.spin = .62; p.air = p.airDash = 1; run.emit('flung', { x: p.x, y: p.y, hoop: true }); run.shake(p.x, p.y, .6); }
  }
  if (S.list.every(h => h.st === 'gone' || h.st === 'off')) { S.st = 'done'; if (L.view === HOOP.view) L.view = 22; }
}
// For whoever looks ahead: whoever stands is hit, whoever lies down isn't.
export function hoopDanger(run, x, y, t) { const F = run.level.fall, S = F?.hoops; if (!S) return 0; for (const h of S.list) if (h.st === 'on' && !h.hit) { const at = h.x - HOOP.v * Math.cos(h.a) * t; if (Math.abs(at - x) < HOOP.long / 2 + .5) { const road = h.y - (h.x - x) * Math.tan(h.a); if (y > road - .5 && y < road + HOOP.high) return .7; } } return 0; }
