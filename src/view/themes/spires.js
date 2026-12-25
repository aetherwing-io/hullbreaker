import { WARM, RED } from '../mesher.js';
import { lerp } from '../../core/math.js';

// What stands along his ridge, from the crown to the tail. No two neighbours alike, and you can
// tell every one of them by its outline alone. All are h metres high and stand on the point the
// mesher is at (m.at). Same few materials as the rest of his back.
// A shaft that doesn't stand in the middle: [[radius, height]...] at x, z.
const shaft = (m, k, x, z, prof, o) => m.tube(k, prof.map(p => [x, p[1], z]), u => prof[Math.min(prof.length - 1, Math.round(u * (prof.length - 1)))][0], 8, o);
const foot = (m, w, h) => { m.box('plate_dark', -w, -2.6, -w, w, h, w, .12, { tint: 1.1 }); m.box('bronze', -w * 1.07, h, -w, w * 1.07, h + .22, w * 1.07, .05, { tint: 1.1 }); };
const rail = (m, x0, x1, y, z) => { for (const q of [.45, .9]) m.tube('bronze', [[x0, y + q, z], [x1, y + q, z]], .035, 5); };
const tip = (m, x, y, z, dim) => m.lamp(x, y, z + .1, .26, .26, RED, dim ? 3 : 6);
const windows = (m, r, x0, x1, y0, y1, z, nx, ny, size) => { for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) if (r.chance(.62)) m.lamp(lerp(x0, x1, nx > 1 ? i / (nx - 1) : .5), lerp(y0, y1, ny > 1 ? j / (ny - 1) : .5), z, size * .6, size, WARM, r.range(1.6, 4)); };

// A needle in steps, from radius a at y0 up to a point at y1: never a smooth cone, that's a hat.
const needle = (m, x, z, a, y0, y1) => { const l = y1 - y0, Y = q => y0 + l * q; shaft(m, 'plate_dark', x, z, [[a, Y(0)], [a * .74, Y(.2)], [a * .92, Y(.21)], [a * .88, Y(.24)], [a * .5, Y(.27)], [a * .4, Y(.46)], [a * .56, Y(.47)], [a * .52, Y(.49)], [a * .24, Y(.52)], [a * .16, Y(.72)], [.03, Y(1)]], { tint: 1.6 }); for (const q of [.21, .47]) m.tube('bronze', [[x, Y(q), z], [x, Y(q + .025), z]], a * (q < .3 ? 1.02 : .64), 8); };

// Four legs and their crosses: you see the sky through it.
function lattice(m, h, r) {
  const w = h * .1, top = h * .7, n = 6, at = (s, u) => s * lerp(w, w * .26, u ** .8), t = .05 + h * .006; foot(m, w * 1.25, h * .03);
  for (const x of [-1, 1]) for (const z of [-1, 1]) m.tube('plate_dark', [0, .33, .66, 1].map(u => [at(x, u), top * u, at(z, u)]), t, 6, { tint: 1.5 });
  for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n; for (const z of [1, -1]) { m.tube('bronze', [[at(-1, a), top * a, at(z, a)], [at(1, b), top * b, at(z, b)]], t * .5, 5); if (z > 0) m.tube('bronze', [[at(1, a), top * a, at(z, a)], [at(-1, b), top * b, at(z, b)]], t * .5, 5); m.tube('plate_dark', [[at(-1, b), top * b, at(z, b)], [at(1, b), top * b, at(z, b)]], t * .6, 5); } for (const x of [-1, 1]) m.tube('bronze', [[at(x, a), top * a, at(-1, a)], [at(x, b), top * b, at(1, b)]], t * .5, 5); }
  const y = top * .5, g = w * .95; m.box('plate_dark', -g, y, -g, g, y + .3, g, .06, { tint: 1.2 }); rail(m, -g, g, y + .3, g); m.box('plate_dark', -w * .5, top, -w * .5, w * .5, top + h * .05, w * .5, .08, { tint: 1.3 }); m.lamp(0, top + h * .025, w * .52, w * .45, h * .016, WARM, 2);
  m.tube('bronze', [[0, top, 0], [0, h, 0]], u => lerp(t * .9, .03, u), 6); for (const [q, l] of [[.79, .8], [.86, .55], [.92, .32]]) m.tube('bronze', [[-w * l, h * q, 0], [w * l, h * q, 0]], t * .4, 5); tip(m, 0, h * .985, .1);
}
// A stack with a hat on struts. The widest thing up there, and the only one that ends flat.
function chimney(m, h, r) {
  const w = h * .092, b = h * .7; foot(m, w * 1.7, h * .05);
  m.lathe('plate_dark', [[w * 1.25, 0], [w * 1.25, h * .09], [w, h * .12], [w * .84, b * .9], [w * 1.1, b * .94], [w * 1.1, b], [w * .86, b + .05]], 10, { axis: 'y', tint: 1.5, hue: [1.12, 1, .9] });
  for (const q of [.3, .52, .74]) { const a = lerp(w, w * .84, q) * 1.05; m.lathe('bronze', [[a, b * q], [a * 1.07, b * q + .1], [a * 1.07, b * q + .34], [a, b * q + .44]], 10, { axis: 'y' }); }
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + .3; m.tube('bronze', [[Math.cos(a) * w * .85, b, Math.sin(a) * w * .85], [Math.cos(a) * w * .95, h * .79, Math.sin(a) * w * .95]], w * .07, 5); }
  m.lathe('plate_dark', [[w * 1.5, h * .775], [w * 1.55, h * .79], [w * .9, h * .845], [w * .22, h * .9], [w * .2, h * .95], [.02, h]], 10, { axis: 'y', tint: 1.6, hue: [1.12, 1, .9] }); m.lamp(0, h * .745, w * .5, w * .5, h * .028, WARM, 1.4);
  const s = r.chance(.5) ? 1 : -1; m.tube('plate_dark', [[s * w * 1.75, 0, w * .3], [s * w * 1.75, h * .36, w * .3], [s * w * 1.5, h * .42, w * .3], [s * w * .9, h * .44, w * .2]], w * .2, 7, { tint: 1.3 }); m.tube('bronze', [[-s * w * 1.55, 0, 0], [-s * w * 1.55, h * .55, 0]], w * .09, 6);
  for (const x of [-.16, .16]) m.tube('bronze', [[x * w, h * .1, w * 1.06], [x * w, b * .92, w * .9]], .03, 4); windows(m, r, -w * .5, w * .5, h * .2, h * .5, w * .99, 2, 4, h * .02);
}
// Two that lean on each other: a tall one, a shorter one, a gallery between them.
function pair(m, h, r) {
  const w = h * .05, s = r.chance(.5) ? 1 : -1, A = -s * h * .1, B = s * h * .115, H2 = h * r.range(.62, .74), y = h * .36; m.box('plate_dark', -h * .19, -2.6, -w * 2, h * .19, h * .03, w * 2, .12, { tint: 1.1 }); m.box('bronze', -h * .2, h * .03, -w * 2, h * .2, h * .03 + .2, w * 2.1, .05);
  for (const [x, H, k] of [[A, h, 1.15], [B, H2, .95]]) { const a = w * k, T = H * .7; shaft(m, 'plate_dark', x, 0, [[a * 1.3, 0], [a * 1.2, T * .3], [a * 1.45, T * .31], [a * 1.4, T * .34], [a, T * .36], [a * .92, T * .72], [a * 1.2, T * .74], [a * 1.15, T * .78], [a * .72, T * .8], [a * .66, T]], { tint: 1.5 }); needle(m, x, 0, a * .74, T, H); windows(m, r, x, x, H * .1, T * .66, a * 1.12, 1, 4, H * .03); tip(m, x, H * .985, .1); }
  const [x0, x1] = A < B ? [A, B] : [B, A]; m.box('plate_dark', x0, y, -w * .8, x1, y + h * .022, w * .8, .06, { tint: 1.3 }); rail(m, x0, x1, y + h * .022, w * .8); m.tube('bronze', Array.from({ length: 7 }, (_, i) => { const u = i / 6; return [lerp(x0, x1, u), y - h * .075 * (1 - Math.sin(u * Math.PI)), w * .5]; }), .09 + h * .003, 6); for (const u of [.3, .5, .7]) m.lamp(lerp(x0, x1, u), y - .02 + h * .008, w * .83, h * .012, h * .012, WARM, 3.5);
}
// Snapped. What was the upper half hangs down beside the stump by its cables.
function broken(m, h, r) {
  const w = h * .075, s = r.chance(.5) ? 1 : -1, b = h * .56; foot(m, w * 1.9, h * .05);
  m.lathe('plate_dark', [[w * 1.35, 0], [w * 1.2, b * .4], [w * 1.42, b * .42], [w * 1.42, b * .48], [w, b * .5], [w * .9, b * .97], [w * .5, b]], 8, { axis: 'y', tint: 1.5, hue: [1.12, 1, .9] }); m.lathe('bronze', [[w * .95, b * .8], [w * 1.06, b * .81], [w * 1.06, b * .86], [w * .94, b * .87]], 8, { axis: 'y' });
  for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283, l = h * r.range(.02, .09), c = Math.cos(a), q = Math.sin(a); m.tube('plate_dark', [[c * w * .84, b * .94, q * w * .84], [c * w * (.9 + r.range(-.2, .3)), b + l, q * w * .84]], u => lerp(w * .24, .02, u), 4, { tint: 1.7 }); }
  // Straight as it ever was, and a gap where it broke: it swung over and hangs by what's left of its cables.
  const A = [s * w * 1.25, b * 1.03], E = [s * h * .27, b * 1.03 - h * .33], P = u => [lerp(A[0], E[0], u), lerp(A[1], E[1], u), w * .35], S = [[.7, 0], [.86, .05], [.8, .3], [1.02, .31], [.98, .36], [.62, .38], [.5, .62], [.68, .63], [.62, .66], [.3, .69], [.02, 1]];
  m.tube('plate_dark', S.map(q => P(q[1])), u => w * S[Math.min(10, Math.round(u * 10))][0], 8, { tint: 1.6 }); m.tube('bronze', [.31, .36].map(P), w * 1.06, 8);
  for (const [u, q] of [[.02, .5], [.34, -.3], [.3, .8]]) { const a = [0, b * .9, w * q], z = P(u); m.tube('bronze', [a, [lerp(a[0], z[0], .5), Math.min(a[1], z[1]) - h * .03, w * q], z], .04, 4); }
  windows(m, r, -w * .4, w * .4, h * .1, b * .36, w * 1.3, 2, 3, h * .022);
}
// A keep: broad, full of lit windows, with four little ones on its corners.
function keep(m, h, r) {
  const w = h * .125, b = h * .46; m.box('plate_dark', -w * 1.2, -2.6, -w * 1.2, w * 1.2, h * .05, w * 1.2, .12, { tint: 1.1 }); m.box('plate_dark', -w, h * .05, -w, w, b, w, .14, { tint: 1.45 });
  for (const q of [.24, .5, .76]) m.box('bronze', -w * 1.04, b * q, -w, w * 1.04, b * q + .18, w * 1.05, .04); for (const x of [-1, 1]) m.box('plate_dark', x * w - w * .16, 0, w * .84, x * w + w * .16, b, w * 1.14, .08, { tint: 1.3 });
  m.box('plate_dark', -w * 1.3, b, -w * 1.3, w * 1.3, b + h * .03, w * 1.3, .08, { tint: 1.4 }); rail(m, -w * 1.28, w * 1.28, b + h * .03, w * 1.28); for (const [j, y] of [.12, .36, .62, .87].entries()) for (const x of j % 2 ? [-.5, 0, .5] : [-.28, .28]) if (r.chance(.75)) m.lamp(x * w, b * y, w * 1.03, w * .11, h * (j % 2 ? .03 : .042), WARM, r.range(1.8, 4));
  for (const x of [-1, 1]) for (const z of [-1, 1]) { const t = h * r.range(.16, .23); shaft(m, 'plate_dark', x * w * 1.08, z * w * 1.08, [[w * .2, b + h * .03], [w * .17, b + t * .5], [w * .24, b + t * .54], [w * .12, b + t * .62], [.03, b + t]]); }
  m.lathe('plate_dark', [[w * .6, b], [w * .52, b + h * .13], [w * .68, b + h * .14], [w * .64, b + h * .17], [w * .36, b + h * .19], [w * .28, h * .76]], 8, { axis: 'y', tint: 1.55, hue: [1.12, 1, .9] }); needle(m, 0, 0, w * .32, h * .74, h); tip(m, 0, h * .985, .1);
}

// Which one stands here. needle: the plain steeple, still the one you see most. Never the same as the two before it.
const KINDS = { crown: ['needle', 'keep', 'pair', 'needle'], neck: ['needle', 'lattice', 'pair', 'keep'], spine: ['needle', 'keep', 'lattice', 'pair', 'chimney', 'needle', 'broken'], ribs: ['needle', 'lattice', 'pair', 'broken', 'chimney'], shell: ['chimney', 'needle', 'broken', 'keep', 'lattice', 'pair'] };
const BUILD = { lattice, chimney, pair, broken, keep };
export function skyline(needle) {
  let a = '', b = ''; return (m, h, r, part) => { const fit = (KINDS[part] || KINDS.spine).filter(k => k !== a && k !== b), k = fit[Math.floor(r.next() * fit.length)]; b = a; a = k; (BUILD[k] || needle)(m, h, r); return k; };
}
