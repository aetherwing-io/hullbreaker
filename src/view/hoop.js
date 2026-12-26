import { THREE } from './shared.js';
import { free, between } from './arm.js';
import { clamp, lerp, smooth } from '../core/math.js';
import { HOOP } from '../sim/hoop.js';

// What's left of a ring of the tower after the arm has gone through it (sim/hoop.js): a piece of the band, bent like a shaving of
// steel, prow first, its lamps still burning and shining down the road at him. It lies across the spines and skates along on their
// tips; that's why there's light underneath. All that the sim calls solid is drawn, from HOOP.low up, and nothing below that. The edge that hits you glows.
const FIRE = [1, .36, .07], AMBER = [1, .62, .24], V3 = THREE.Vector3, A = new V3(), B = new V3(), M = new THREE.Matrix4(), T = new THREE.Matrix4(), E = new THREE.Euler(), HOT = [2.4, .62, .1], STEEL = [1.25, 1.75, 2.05], FRONT = 1.7, REAR = -2.9;
const CURL = [[[2.6, .5], [1.2, .42], [-.4, .42], [-1.6, .72], [-2.28, 1.5], [-2.36, 2.6], [-1.95, 3.7], [-1, 4.6], [.3, 4.9], [1.5, 4.5], [2.1, 3.6], [1.75, 2.75]], [[2.5, .62], [1.3, .42], [0, .42], [-1.3, .62], [-2.15, 1.25], [-2.45, 2.3], [-2.15, 3.3], [-1.5, 4.25], [-.5, 4.95], [.7, 4.95], [1.5, 4.3]]];
export const LAMPS = CURL.map(c => [[c[4][0] - .5, c[4][1] + .05], [c[6][0] - .42, c[6][1] + .22]]);
export function hoop(k) {
  const m = free(), P = new THREE.CatmullRomCurve3(CURL[k].map(([x, y]) => new V3(x, y + HOOP.low, 0))).getPoints(26).map(v => [v.x, v.y]), n = P.length, thick = .42, N = P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });      // the way the curve runs, outside is on its left hand turned round
  const out = P.map((p, i) => [p[0] + N[i][0] * thick, p[1] + N[i][1] * thick]), inn = P.map((p, i) => [p[0] - N[i][0] * thick, p[1] - N[i][1] * thick]);
  const face = (mat, q, nx, ny, nz, o) => { const u = [0, 1, 2].map(i => q[1][i] - q[0][i]), v = [0, 1, 2].map(i => q[2][i] - q[0][i]); const turn = (u[1] * v[2] - u[2] * v[1]) * nx + (u[2] * v[0] - u[0] * v[2]) * ny + (u[0] * v[1] - u[1] * v[0]) * nz < 0; m.poly(mat, turn ? q.slice().reverse() : q, turn && o.shade ? { ...o, shade: o.shade.slice().reverse() } : o); };
  for (let i = 0; i < n - 1; i++) { const a = out[i], b = out[i + 1], c = inn[i + 1], d = inn[i], nx = N[i][0], ny = N[i][1];
    face('plate_dark', [[...d, FRONT], [...c, FRONT], [...b, FRONT], [...a, FRONT]], 0, 0, 1, { hue: STEEL.map(q => q * 1.25) }); face('plate_dark', [[...a, FRONT], [...b, FRONT], [...b, REAR], [...a, REAR]], nx, ny, 0, { hue: STEEL }); face('plate_dark', [[...d, FRONT], [...c, FRONT], [...c, REAR], [...d, REAR]], -nx, -ny, 0, { hue: STEEL.map(q => q * .5) }); }
  for (const [L, r, h] of [[out, .13, 1.7], [inn, .08, 1.1]]) m.tube('bronze', L.map(([x, y]) => [x, y, FRONT]), r, 7, { tint: h }); for (let i = 2; i < n - 1; i += 2) m.bolt(P[i][0], P[i][1], FRONT + .02, .13);
  // Inside the bend: what held it to the tower, and behind that dark. Nobody should take it for a door.
  const mid = [.1, HOOP.low + 2.6], back = P.map(p => [p[0] * .96, p[1], REAR + .9]); for (let i = 0; i < n - 1; i++) face('dark', [[mid[0], mid[1], REAR + .9], back[i], back[i + 1]], 0, 0, 1, { hue: [.5, .7, .8] });
  for (const [i, l] of [[5, 2.9], [12, 3.3], [20, 2.5]]) { const [x, y] = inn[i], a = Math.atan2(-N[i][1], -N[i][0]) + (i - 12) * .025; m.tube('plate_dark', [[x, y, .4], [x + Math.cos(a) * l * .6, y + Math.sin(a) * l * .6, .3], [x + Math.cos(a + .35) * l, y + Math.sin(a + .35) * l, .1]], .19, 7, { hue: STEEL }); }
  // The two ends, torn off and still hot.
  for (const [i, s] of [[0, 1], [n - 1, 1]]) { const e = i ? [P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]] : [P[0][0] - P[1][0], P[0][1] - P[1][1]], l = Math.hypot(...e), ex = e[0] / l, ey = e[1] / l; for (let q = 0; q < 4; q++) { const z0 = lerp(FRONT, REAR, q / 4), z1 = lerp(FRONT, REAR, (q + 1) / 4), len = [.7, .35, .85, .5][q] * s, tip = [P[i][0] + ex * len, P[i][1] + ey * len, (z0 + z1) / 2];
    for (const [o, side] of [[out, 1], [inn, -1]]) face('glow', [[...o[i], z0], [...o[i], z1], tip], N[i][0] * side, N[i][1] * side, 0, { hue: HOT, shade: [.16, .16, .9] }); if (!q) face('glow', [[...out[i], z0], [...inn[i], z0], tip], 0, 0, 1, { hue: HOT, shade: [.2, .2, .9] }); } }
  // The lamps, on the outside, as on every ring. Here that's the prow.
  for (const [x, y] of LAMPS[k]) { const Y = y + HOOP.low; m.box('dark', x + .02, Y - .5, -.5, x + .34, Y + .5, 1.3, .06); m.box('bronze', x - .04, Y - .58, -.58, x + .1, Y + .58, 1.38, .05, { tint: 1.3 }); for (const z of [-.4, .5]) { const q = [[x - .06, Y - .36, z - .3], [x - .06, Y - .36, z + .3], [x - .06, Y + .36, z + .3], [x - .06, Y + .36, z - .3]]; face('glow', q, -1, 0, 0, { hue: AMBER.map(c => c * 4) }); } face('glow', [[x - .05, Y - .34, 1.4], [x + .2, Y - .34, 1.4], [x + .2, Y + .34, 1.4], [x - .05, Y + .34, 1.4]], 0, 0, 1, { hue: AMBER.map(c => c * 3) }); }
  // Below: what grinds along the spines. Danger glows.
  const L0 = out[0], y0 = HOOP.low; m.poly('glow', [[-1.5, y0, FRONT + .1], [L0[0], y0, FRONT + .1], [L0[0], y0 + .17, FRONT + .14], [-1.5, y0 + .17, FRONT + .14]], { hue: [2.6, .8, .14], shade: [1.2, 1.2, .5, .5] }); return m;
}
// A point of the piece being drawn, in hull space. No garbage: they all share this.
const AT = { x: 0, y: 0, c: 1, s: 0 }, gx = (o, v = HOOP.low) => AT.x + AT.c * o - AT.s * v, gy = (o, v = HOOP.low) => AT.y + AT.s * o + AT.c * v, SPRAY = { a: 0, arc: .7, life: .45, g: 16 };
export function drawHoops(arms, run, t, dt) {
  const S = run.level.fall?.hoops, H = arms.H, P = H.path, D = H.view.draw, fx = H.view.fx; if (!S) return;
  for (const h of S.list) { if (h.st === 'gone') continue; const on = h.st === 'on', tell = h.st === 'tell', off = h.st === 'off', q = off ? h.t : 0, shake = tell ? .05 + .1 * Math.exp(-h.t * 3) : on ? .035 : 0, side = h.i ? 1 : -1;
    const j = shake * Math.sin(t * 61 + h.i * 2), a = h.a + j * .5 + (on ? -.05 * Math.exp(-h.t * 5) : 0) - q * q * 1.5 * side, d = -q * 5 - 9 * q * q, x = h.x + j + (off ? -HOOP.v * .3 * q : 0), y = h.y + h.up + Math.abs(j) * .6;
    const c = AT.c = Math.cos(a), s = AT.s = Math.sin(a); AT.x = x; AT.y = y; P.at(x, y, d, A); T.makeRotationFromEuler(E.set(q * q * .8, P.heading(x), a, 'YXZ')).setPosition(A); const k = off ? 1 - .5 * smooth(.3, 1.4, q) : 1; arms.f.put(h.i ? 'hoop_b' : 'hoop', T, k);
    // Torn wires behind it, in the wind.
    for (let w = 0; w < 3; w++) { let px = x + c * (2.3 - w * .4) - s * (2 + w * 1.5), py = y + s * (2.3 - w * .4) + c * (2 + w * 1.5), b = a + .35 + .16 * w; for (let i = 0; i < 4; i++) { b += .14 * Math.sin(t * 13 - i * 1.3 + w * 2 + h.i); const nx = px + Math.cos(b) * .85, ny = py + Math.sin(b) * .85; P.at(px, py, d - .3 * w, A); P.at(nx, ny, d - .3 * w, B); arms.f.put('wire', between(A, B, 0, 1, 1, M, 1), .9); px = nx; py = ny; } }
    if (off && q > .5) continue; const lo = HOOP.low, hot = on ? 1 : .45 + .25 * Math.sin(t * 11 + h.i), lit = tell ? .75 + .25 * Math.sin(t * 9 + h.i * 3) : 1;      // nothing here goes on and off more than twice a second
    D.glow(gx(-1.4), gy(-1.4), 2.2, FIRE, .3 * hot, 1.9); D.glow(gx(1.7), gy(1.7), 2.2, FIRE, .3 * hot, 1.9); D.glow(x - s * .4, y + c * .4, 2.2, [1, .8, .5], .16, .6);      // and light under it: that's the way
    for (const q of LAMPS[h.i]) { const u = q[0], v = q[1]; D.glow(gx(u - .2, v + lo), gy(u - .2, v + lo), 1.7, AMBER, .5 * lit, 1.4); if (!off) D.streak(gx(u - .1, v + lo), gy(u - .1, v + lo), gx(u - 12, v * .3), gy(u - 12, v * .3), .5, 3.4, AMBER, .2 * lit, .8); }
    if (!off) D.glow(gx(-7, .2), gy(-7, .2), 3.4, AMBER, .16 * lit, .8);
    if (Math.random() < (on ? 60 : 16) * dt) { SPRAY.a = a + .5; fx.burst(gx(-2), gy(-2), on ? 3 : 1, FIRE, on ? 13 : 5, SPRAY); fx.burst(gx(2.4), gy(2.4), on ? 3 : 1, FIRE, on ? 13 : 5, SPRAY); }
  }
}
