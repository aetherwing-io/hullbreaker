import { SALVAGE } from '../materials.js';
import { WARM } from '../mesher.js';
import { Rng, lerp } from '../../core/math.js';

// The drowned town: a seaside resort the titan swallowed whole. Streets of narrow houses go on
// below the surface, and some of them still have their lights on. Everything here is real
// geometry, so it goes under where the acid is, and none of it has a pale edge: no floor.
const STONE = [1, .96, .84], CREAM = [1.1, 1, .8], BRICK = [1.15, .62, .46], TEAL = [.55, .74, .72], SLATE = [.66, .72, .74], LIT = [1, .6, .2], DIM = [1, .42, .12];
const WALL = [['stone', STONE], ['enamel', CREAM], ['painted', BRICK], ['planks', TEAL], ['stone', BRICK], ['enamel', TEAL]];

// One house, seen from the front. y: the surface, eave: how far its eaves stand out of it (or lie below).
//   roof 'gable' turns its triangle to us, 'long' its slope, 'step' is a stepped gable, 'flat' a hotel's.
export function house(m, x, d, w, y, eave, o = {}) {
  const r = new Rng(Math.floor(x * 31 + d * 17 + 900)), [k, hue] = WALL[o.wall ?? r.int(0, WALL.length - 1)], deep = o.deep ?? 7, hw = w / 2, e = y + eave, foot = y - 14, tint = o.tint ?? .8, q = { hue, tint }, slate = { hue: SLATE, tint: tint * .95 }, roof = o.roof || r.pick(['gable', 'gable', 'long', 'step']), rise = roof === 'flat' ? 1.1 : roof === 'long' ? w * .42 : w * .62;
  m.at(x, 0, d, o.lean || 0);
  if (roof === 'gable') { m.plate(k, [[-hw, foot], [hw, foot], [hw, e], [0, e + rise], [-hw, e]], -deep, 0, .12, q);
    for (const s of [-1, 1]) { const a = [s * (hw + .4), e - .4 * rise / hw], b = [0, e + rise + .16], L = (z, f = 0) => [[a[0], a[1] + f, z], [b[0], b[1] + f, z]]; const [p0, p1] = L(.4), [p2, p3] = L(-deep); m.poly('hulk', s < 0 ? [p0, p1, p3, p2].reverse() : [p0, p1, p3, p2], slate); m.poly('planks', s < 0 ? [[a[0], a[1] - .34, .4], [b[0], b[1] - .4, .4], p1, p0] : [p0, p1, [b[0], b[1] - .4, .4], [a[0], a[1] - .34, .4]], { tint: tint * 1.5, hue: CREAM }); } }
  else if (roof === 'step') { const n = 4, pts = [[-hw, foot], [hw, foot]]; m.box(k, -hw, foot, -deep, hw, e, 0, .1, q); for (let i = 0; i < n; i++) { const a = hw * (1 - i / n), h = e + rise * (i + 1) / n; m.box(k, -a, e + rise * i / n, -.8, a, h, 0, .08, q); m.box('stone', -a - .1, h - .02, -.9, a + .1, h + .16, .12, .04, { hue: STONE, tint: tint * 1.4 }); } for (const s of [-1, 1]) { const z = [[s * hw, e, -.7], [s * hw, e, -deep], [0, e + rise * .86, -deep], [0, e + rise * .86, -.7]]; m.poly('hulk', s > 0 ? z : z.reverse(), slate); } }
  else if (roof === 'long') { m.box(k, -hw, foot, -deep, hw, e, 0, .1, q); m.poly('hulk', [[-hw - .3, e - .25, .5], [hw + .3, e - .25, .5], [hw + .3, e + rise, -deep * .5], [-hw - .3, e + rise, -deep * .5]], slate); m.box('planks', -hw - .3, e - .42, .2, hw + .3, e - .2, .56, .04, { hue: CREAM, tint: tint * 1.4 }); for (const s of [-1, 1]) m.poly(k, s < 0 ? [[-hw, e, -deep], [-hw, e, 0], [-hw, e + rise, -deep * .5]] : [[hw, e, 0], [hw, e, -deep], [hw, e + rise, -deep * .5]], q);
    const c = r.range(-hw * .4, hw * .4); m.box(k, c - .8, e + .1, -deep * .4, c + .8, e + 1.5, .1, .06, q); m.plate('hulk', [[c - 1.05, e + 1.45], [c + 1.05, e + 1.45], [c, e + 2.4]], -deep * .4, .25, .06, slate); if (o.lit !== 0) { m.lamp(c, e + .85, .14, .8, .9, LIT, 1.5); m.box('dark', c - .04, e + .4, .1, c + .04, e + 1.3, .2, .02); } }
  else { m.box(k, -hw, foot, -deep, hw, e, 0, .12, q); m.box('stone', -hw - .3, e - .1, -deep, hw + .3, e + .4, .35, .1, { hue: STONE, tint: tint * 1.4 }); m.box(k, -hw + .2, e + .4, -.7, hw - .2, e + rise, -.1, .08, q); }
  // Chimneys, their pots, a ridge of iron.
  if (roof !== 'flat') for (let i = r.int(1, 2); i > 0; i--) { const c = r.range(.25, .75) * hw * (i % 2 ? 1 : -1), top = e + rise * (roof === 'long' ? 1 : .75) + r.range(.7, 1.5); m.box('stone', c - .36, e, -deep * .6, c + .36, top, -deep * .6 + .9, .06, { hue: BRICK, tint }); for (const s of [-.17, .17]) m.tube('dark', [[c + s, top, -deep * .6 + .45], [c + s, top + .5, -deep * .6 + .45]], .13, 6); }
  // Windows, storey by storey, down as far as anybody can see.
  const col = Math.max(2, Math.round(w / 1.9)), lit = o.lit ?? .4; for (let y1 = e - 1.75, s = 0; y1 > y - 9; y1 -= 2.7, s++) for (let i = 0; i < col; i++) { const c = lerp(-hw, hw, (i + .5) / col), on = r.chance(lit), ww = .5, hh = .78; m.box('planks', c - ww - .13, y1 - hh - .13, -.1, c + ww + .13, y1 + hh + .13, .09, .04, { hue: CREAM, tint: tint * 1.25 });
    if (on) m.poly('glow', [[c - ww, y1 - hh, .1], [c + ww, y1 - hh, .1], [c + ww, y1 + hh, .1], [c - ww, y1 + hh, .1]], { hue: r.chance(.7) ? LIT : DIM, shade: [1.5, 1.5, 2.1, 2.1].map(v => v * r.range(.6, 1)) }); else m.box('dark', c - ww, y1 - hh, .02, c + ww, y1 + hh, .1, .02); m.box('dark', c - .045, y1 - hh, .08, c + .045, y1 + hh, .15, .02); m.box('dark', c - ww, y1 - .04, .08, c + ww, y1 + .04, .15, .02); }
  if (roof === 'gable' && w > 4) { const y1 = e + rise * .34; m.at(x, y1, d, o.lean || 0); m.lathe('planks', [[.66, -.05], [.66, .12], [.5, .14], [.5, -.05]], 14, { hue: CREAM, tint: tint * 1.2 }); m.lathe(r.chance(.5) ? 'glow' : 'dark', [[.5, .1], [0, .1]], 14, { hue: LIT.map(v => v * 1.4) }); }
  m.at(); return [x, d - deep / 2, hw, deep / 2];
}
// The clock tower of the promenade. It stopped at four minutes to four.
export function clock(m, x, d, y, h, o = {}) {
  const [u0, v0, u1, v1] = SALVAGE.clock, q = { hue: STONE, tint: .85 }, e = y + h; m.at(x, 0, d, o.lean || 0); m.box('stone', -2.1, y - 14, -4.2, 2.1, e, 0, .14, q); for (const z of [h * .45, h - 4.6, h - .3]) m.box('stone', -2.4, y + z, -4.4, 2.4, y + z + .4, .25, .1, { hue: STONE, tint: 1.2 });
  m.poly('salvage', [[-1.7, e - 4, .06], [1.7, e - 4, .06], [1.7, e - .6, .06], [-1.7, e - .6, .06]], { uv: [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], tint: 1.6 });
  for (const s of [-1, 1]) for (const c of [-1, 1]) m.box('stone', s * 1.85 - .3, e, c < 0 ? -4.2 : -.6, s * 1.85 + .3, e + 2.4, c < 0 ? -3.6 : 0, .06, q); m.box('dark', -1.4, e, -3.4, 1.4, e + 2.2, -.9, .1);
  m.lathe('hulk', [[3.5, e + 2.3], [2.2, e + 3.6], [1.5, e + 5.4], [.8, e + 6.3], [.12, e + 8.6]].map(([r, z]) => [r, z]), 4, { axis: 'y', hue: SLATE, tint: 1 }); m.tube('dark', [[0, e + 8.4, 0], [0, e + 10.4, 0]], .07, 4); m.at(); return [x, d - 2.1, 2.1, 2.1];
}
// Iron lamps of the promenade, still burning, with strings of bulbs from one to the next. A lamp
// here always means the same: this is the way. posts: [x, d, how high out of the acid].
export function promenade(m, posts, y, H, S) {
  const cu = [.95, .92, .7]; posts.forEach(([x, d, h], i) => { m.at(x, y, d, ((i * 37) % 5 - 2) * .018);
    m.lathe('bronze', [[.42, -9], [.34, -.2], [.3, .4], [.14, .8], [.1, h - .5], [.16, h - .4], [.07, h]], 9, { axis: 'y', tint: 1, hue: cu }); m.tube('bronze', [[-.62, h - .16, 0], [0, h - .36, 0], [.62, h - .16, 0]], .045, 5, { hue: cu });
    m.lathe('glow', [[0, h + .02], [.2, h + .08], [.27, h + .5], [.22, h + .72], [0, h + .76]], 8, { axis: 'y', hue: WARM.map(v => v * 2.1) }); m.lathe('bronze', [[.4, h + .72], [.24, h + .95], [.05, h + 1.05], [.04, h + 1.3]], 8, { axis: 'y', tint: 1, hue: cu }); m.at(); H.bulbs.push({ x: S.f.x0 + x, y: y + h + .4, d, i: S.i });
    const n = posts[i + 1]; if (!n || n[0] - x > 14) return; const L = u => [lerp(x + .6, n[0] - .6, u), y + lerp(h - .1, n[2] - .1, u) - 1.15 * 4 * u * (1 - u), lerp(d, n[1], u)]; m.tube('dark', Array.from({ length: 13 }, (_, k) => L(k / 12)), .022, 3);
    const c = Math.round((n[0] - x) / 1.05); for (let k = 1; k < c; k++) { const [a, b, e] = L(k / c); m.poly('glow', [[a - .075, b - .22, e + .03], [a + .075, b - .22, e + .03], [a + .06, b - .03, e + .03], [a - .06, b - .03, e + .03]], { hue: (k * 7 + i) % 9 === 4 ? [.12, .07, .03] : WARM.map(v => v * 2.6) }); } });
}
// The big wheel of the pier, half of it under.
export function wheel(m, x, d, y, R) {
  m.at(x, y, d); const P = (a, r) => [Math.cos(a) * r, Math.sin(a) * r, 0]; for (const r of [R, R * .86]) for (const z of [-.7, .7]) m.tube('dark', Array.from({ length: 41 }, (_, i) => { const a = i / 40 * 6.283; return [Math.cos(a) * r, Math.sin(a) * r, z]; }), .1, 4);
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283 + .1, [c, s] = P(a, R); for (const z of [-.7, .7]) m.tube('dark', [[0, 0, z], [c, s, z]], .055, 3); if (i % 5 === 3) continue; m.box('painted', c - .8, s - 1.7, -.75, c + .8, s - .6, .75, .12, { hue: i % 2 ? [1.2, .6, .45] : [1.1, 1, .8], tint: .9 }); m.tube('dark', [[c, s, 0], [c, s - .6, 0]], .06, 3); m.box('dark', c - .75, s - .02, -.8, c + .75, s + .08, .8, .03); if (i % 3 === 0) m.lamp(c, s - 1.1, .8, .5, .3, WARM, 2.2); }
  for (const s of [-1, 1]) for (const z of [-1.4, 1.4]) m.tube('dark', [[0, 0, z], [s * R * .55, -R - 8, z * 1.6]], .16, 5); m.lathe('bronze', [[.7, -1.5], [.7, 1.5], [0, 1.5]], 14, { tint: .8 }); m.at(); return [x, d, R * .8, 1.2];
}
// The church, from its long side: a tower with a spire too tall for it, a nave with its lights on.
// Built at the origin, in metres; the caller scales and leans it.
export function church(m) {
  const q = { hue: STONE, tint: .8 }, trim = { hue: STONE, tint: 1.25 }, slate = { hue: SLATE, tint: .8 }, lancet = (c, y, w, h, d, on) => { const P = (k, z) => [[c - w * k, y, z], [c + w * k, y, z], [c + w * k, y + h * .62, z], [c + w * k * .55, y + h * .86, z], [c, y + h * (k > 1 ? 1.06 : 1), z], [c - w * k * .55, y + h * .86, z], [c - w * k, y + h * .62, z]]; m.poly('stone', P(1.35, d + .05), trim); m.poly(on ? 'glow' : 'dark', P(1, d + .1), on ? { hue: LIT, tint: on } : {}); m.box('dark', c - .05, y, d + .1, c + .05, y + h * .9, d + .18, .02); };
  m.at(0, 0, 0); m.box('stone', -3.2, -16, -6.4, 3.2, 17, 0, .2, q); for (const s of [-1, 1]) { m.box('stone', s * 3.1 - .55, -16, -1, s * 3.1 + .55, 12, .5, .12, q); m.plate('stone', [[s * 3.1 - .55, 12], [s * 3.1 + .55, 12], [s * 3.1, 13.4]], -1, .5, .08, trim); }
  for (const y of [5.4, 11.4, 16.6]) m.box('stone', -3.5, y, -6.6, 3.5, y + .5, .25, .12, trim); for (const c of [-1.3, 1.3]) lancet(c, 12.2, .62, 3.9, 0, 0); lancet(0, 6.6, .8, 3.8, 0, .8);
  for (const s of [-1, 1]) for (const z of [-5.8, -.6]) { m.at(s * 2.8, 0, z); m.lathe('stone', [[.5, 17], [.5, 18.6], [.05, 21]], 6, { axis: 'y', ...trim }); }
  m.at(0, 0, -3.2); m.lathe('hulk', [[3.5, 17], [2.3, 22], [1.3, 28], [.5, 33.4], [.06, 36]], 8, { axis: 'y', ...slate }); m.tube('dark', [[0, 35.6, 0], [0, 38.8, 0]], .11, 5); m.box('dark', -.95, 37.3, -.08, .95, 37.55, .08, .02); m.at(0, 0, 0);
  // The nave.
  m.box('stone', 3.2, -16, -7.4, 21, 5.6, -.9, .16, q); m.box('stone', 3.2, 5.3, -7.6, 21.2, 5.9, -.6, .1, trim); m.poly('hulk', [[3.2, 5.8, -.5], [21.6, 5.8, -.5], [21.2, 12.4, -4.2], [3.2, 12.4, -4.2]], slate); m.plate('stone', [[20.6, 5.6], [21.3, 5.6], [21.3, 12.8], [20.6, 12.8]], -4.6, -3.8, .06, trim);
  for (let i = 0; i < 5; i++) { const c = 5.2 + i * 3.5; lancet(c, -1.4, .75, 5.4, -.9, [.9, .8, 0, .85, .5][i]); if (i) { m.box('stone', c - 2.05, -16, -.9, c - 1.45, 4.4, .1, .08, q); m.plate('stone', [[c - 2.05, 4.4], [c - 1.45, 4.4], [c - 1.75, 5.2]], -.9, .1, .05, trim); } }
}
