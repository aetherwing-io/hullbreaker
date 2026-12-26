import { get } from '../core/net.js';
import { THREE, U, hook } from './shared.js';
import { Mesher, WARM, CYAN, ACID, PINK, RED } from './mesher.js';
import { Rng, lerp, clamp, smooth } from '../core/math.js';
import { BEVEL } from '../sim/path.js';
import { offset } from '../sim/terrain.js';
import { PROPS } from './props.js';
import { guard } from './load.js';
import { tex, SIZE } from './materials.js';

// Builds everything that doesn't think: the limb, its armor, the walkways, and
// the machinery you see through the gaps. Returns { group, movers, update }.
export class Hull {
  constructor(run, materials, view) {
    this.view = view; this.lights = [];
    this.run = run; this.path = run.path; this.mats = materials; this.level = run.level;
    this.group = new THREE.Group(); this.movers = []; this.spinners = []; this.pumps = []; this.live = []; this.marks = []; this.feet = [];
    this.rng = new Rng(run.level.id.length * 977 + 5);
    const L = this.level;
    this.lo = Math.min(...L.floors.map(f => f.y0)) - 26;
    this.hi = Math.max(...L.floors.map(f => Math.max(f.y0, f.y1))) + 34;
    this.perFace = this.path.faces.map(() => []);   // decks, their posts and what lies about on them, face by face: a theme that puts far walls away puts these away too
    this.route(); const own = this.group.children.length;
    (THEMES[L.theme] || THEMES.leg)(this);
    stencils(this); foreground(this);
    const lots = [];
    for (const q of L.props) {
      if (!PROPS[q.k]) { console.warn('no such prop', q.k); continue; }
      const i = this.path.face(q.x).i, n = this.group.children.length; PROPS[q.k](this, lots[i] ||= this.batch(), q); if (STILL.has(q.k)) this.perFace[i].push(...this.group.children.slice(n));
    }
    lots.forEach((m, i) => this.perFace[i].push(this.add(m)));
    moor(this, own);
  }
  // A fresh batch of geometry. Batches are culled as units, so keep them local.
  batch() { return new Mesher(this.path); }
  add(m, o) { const g = m.build(this.mats, o); if (m.wear || m.marks) decals(this, m, g); this.group.add(g); return g; }
  // Places to split anything long so it follows the corners.
  cuts(x0, x1, step = 3) {
    const xs = [x0, x1];
    for (const b of this.path.bends) if (b.x > x0 + .01 && b.x < x1 - .01) xs.push(b.x);
    xs.sort((a, b) => a - b);
    const out = [];
    for (let i = 0; i < xs.length - 1; i++) { const n = Math.max(1, Math.ceil((xs[i + 1] - xs[i]) / step)); for (let k = 0; k < n; k++) out.push(lerp(xs[i], xs[i + 1], k / n)); }
    out.push(x1);
    return out;
  }

  // Every surface you can touch.
  route() {
    const L = this.level, T = this.run.T, K = THEMES[L.theme] || {}; // a theme may restyle any of these
    const walk = (K.walk || this.walk).bind(this), block = (K.block || this.block).bind(this), ladder = (K.ladder || this.ladder).bind(this), bar = (K.bar || this.bar).bind(this);
    for (const face of this.path.faces) {
      const m = this.batch();
      const mine = o => (o.x0 + o.x1) / 2 >= face.x0 && (o.x0 + o.x1) / 2 < face.x1;
      for (const f of T.floors) if (mine(f) && !f.mv && !f.hp && !f.loose && f.look !== 'none') for (const q of this.laid(f)) walk(m, q);
      for (const b of T.blocks) if (mine(b) && !b.mv && !b.hp && !b.loose && b.look !== 'none') BLOCKS[b.look] ? BLOCKS[b.look](this, m, b) : block(m, b);
      for (const r of T.rungs) if (mine(r)) ladder(m, r);
      for (const b of T.bars) if (mine(b)) bar(m, b);
      this.perFace[face.i].push(this.add(m));
    }
    for (const o of [...T.floors, ...T.blocks]) if ((o.mv || o.hp || o.loose) && o.look !== 'none') {
      const m = this.batch(), solid = T.blocks.includes(o); solid ? (BLOCKS[o.look] || ((H, a, b) => block(a, b)))(this, m, o) : (o.mv || o.hp || o.loose < 60 ? [o] : this.laid(o)).forEach(q => walk(m, q));
      const g = this.add(m); this.movers.push({ o, g, block: solid });
    }
  }

  // Two floors at one height are one floor: the part of f that nothing else already draws.
  laid(f) {
    const at = (q, x) => lerp(q.y0, q.y1, (x - q.x0) / (q.x1 - q.x0 || 1)), rank = q => (q.look === 'plate' ? 3e4 : q.look === 'rib' ? 2e4 : 1e4) + (q.x1 - q.x0) * 10 - q.id / 1e3;
    const same = q => q !== f && !q.mv && !q.hp && q.look !== 'none' && q.gate === f.gate && (q.loose || 0) === (f.loose || 0);
    // Where a ramp runs into a flat they share a line at one end; past it only the upper one shows.
    const hidden = q => { const d = [Math.max(q.x0, f.x0), Math.min(q.x1, f.x1)].map(x => at(q, x) - at(f, x)), flat = d.every(v => Math.abs(v) < .04); return flat ? rank(q) > rank(f) : d.some(v => Math.abs(v) < .04) && d.every(v => v > -.04 && v < .7); };
    return without(f.x0, f.x1, this.run.T.floors.filter(q => same(q) && q.x1 > f.x0 && q.x0 < f.x1 && hidden(q)))
      .map(([x0, x1]) => x0 === f.x0 && x1 === f.x1 ? f : { ...f, x0, x1, y0: at(f, x0), y1: at(f, x1) })
      // A ramp that comes in a hand's width under the deck it leads to: drawn, the two meet halfway.
      .map(g => { const step = (x, s) => { const q = this.run.T.floors.find(q => same(q) && (s > 0 ? q.x0 < x + .01 && q.x1 > x + .3 : q.x1 > x - .01 && q.x0 < x - .3) && Math.abs(at(q, x) - at(f, x)) < .5); return q ? (at(q, x) - at(f, x)) / 2 : 0; }, a = step(g.x0, -1), b = step(g.x1, 1); return Math.abs(a) + Math.abs(b) > .04 ? { ...g, meet: [a, b] } : g; });
  }
  // The stretches of a block's top that no floor lies on.
  bare(x0, x1, y) { return without(x0, x1, this.run.T.floors.filter(q => !q.mv && !q.hp && !q.loose && q.look !== 'none' && q.x1 > x0 && q.x0 < x1 && Math.abs(q.y0 - y) < .04 && Math.abs(q.y1 - y) < .04)); }
  // The bright worn edge that says "stand here".
  lip(m, a, b, y, d, k = 'trim_long') { m.poly(k, [[a, y - .07, d], [b, y - .07, d], [b, y + .004, d - .1], [a, y + .004, d - .1]], { uv: [[a / 12, .93], [b / 12, .93], [b / 12, 1], [a / 12, 1]], tint: 2.1 }); }

  // A ledge that won't hold: crooked, cracked through, its white edge broken, hung from
  // one cable, with a red lamp. It has to look like this before anyone steps on it.
  wreck(m, f) {
    const wide = f.x1 - f.x0, seed = Math.floor(f.x0 * 7 + f.y0 * 13), r = new Rng(seed + 5), tilt = (seed % 2 ? 1 : -1) * .11 / (wide * .5), mid = (f.x0 + f.x1) / 2, n = Math.max(4, Math.round(wide / .75)), deep = .7, back = -3.1;
    const X = Array.from({ length: n + 1 }, (_, i) => f.x0 + wide * i / n + (i && i < n ? r.range(-.18, .18) : 0));
    for (let i = 0; i < n; i++) {
      const sag = r.range(-.07, .03), y = x => lerp(f.y0, f.y1, (x - f.x0) / wide) + (x - mid) * tilt + sag, a = X[i] + (i ? .035 : 0), b = X[i + 1] - (i < n - 1 ? .035 : 0), t = r.range(.26, .5), fd = deep - (r.chance(.3) ? r.range(.08, .24) : 0);
      m.poly('deck_calm', [[a, y(a), fd - .1], [b, y(b), fd - .1], [b, y(b), back], [a, y(a), back]], { shade: [1.3, 1.3, .5, .5], hue: [1, .92, .84] }); r.next();
      // Torn and crooked, but with the same bright edge as everything else that carries you: scrap without it is background.
      m.poly('trim_long', [[a, y(a) - .08, fd], [b, y(b) - .08, fd], [b, y(b) + .005, fd - .1], [a, y(a) + .005, fd - .1]], { uv: [[a / 12, .93], [b / 12, .93], [b / 12, 1], [a / 12, 1]], tint: 2.2 });
      m.poly('plate_dark', [[a, y(a) - t, fd - .14], [b, y(b) - t * r.range(.6, 1), fd - .14], [b, y(b), fd - .08], [a, y(a), fd - .08]], { tint: 1.5, hue: [1.25, .9, .7] });
      m.poly('plate_dark', [[a, y(a) - t, back], [b, y(b) - t, back], [b, y(b) - t, fd - .14], [a, y(a) - t, fd - .14]], { shade: [.3, .3, .7, .7] });
    }
    const hx = seed % 2 ? f.x0 + .35 : f.x1 - .35, hy = lerp(f.y0, f.y1, (hx - f.x0) / wide), lx = f.x0 + f.x1 - hx;
    m.tube('bronze', [[hx, hy, .35], [hx + .06, hy + 1.6, -.9], [hx + .02, hy + 3.4, -2.9]], .045, 5, { tint: 1.3 }); this.feet.push({ x: hx + .02, y: hy + 3.4, d: -2.9, up: 1, r: .045, of: f }); m.at(hx, hy, .35); m.box('bronze', -.14, -.05, -.14, .14, .14, .14, .04, { tint: 1.4 });
    m.at(lx, hy - .5, .3); m.box('dark', -.13, -.05, -.13, .13, .13, .13, .03); m.poly('glow', [[-.1, -.06, .15], [.1, -.06, .15], [.1, .1, .15], [-.1, .1, .15]], { hue: WARM.map(c => c * 6) }); m.at();   // warm, like the work lights on every ledge. Red means keep away
    this.lights.push([lx, hy - .5, .5]);
    if (f.lead) { // the first of them: somebody hung a lantern on it
      m.at(hx, hy + 1.45, -.72); m.box('bronze', -.17, .3, -.17, .17, .38, .17, .03, { tint: 1.4 }); m.box('dark', -.14, -.3, -.14, .14, .3, .06, .03); m.lamp(0, 0, .09, .26, .5, WARM, 9); m.at(); this.lights.push([hx, hy + 1.45, -.4], [mid, hy + .5, .9]);
    }
  }

  walk(m, f) {
    if (f.loose < 60) return this.wreck(m, f);   // 60 and more: only moves when a boss says so
    const look = f.look, wide = f.x1 - f.x0, [ma, mb] = f.meet || [0, 0], y = x => lerp(f.y0, f.y1, (x - f.x0) / wide) + ma * clamp(1 - (x - f.x0) / .8, 0, 1) + mb * clamp(1 - (f.x1 - x) / .8, 0, 1);
    const xs = this.cuts(f.x0, f.x1, 2.4); if (f.meet) { xs.push(...[ma && f.x0 + .8, mb && f.x1 - .8].filter(x => x && !xs.some(q => Math.abs(q - x) < .01))); xs.sort((a, b) => a - b); }
    const deep = look === 'plate' ? 1.25 : look === 'rib' ? .8 : .7, back = look === 'plate' ? -4.6 : -3.1, th = look === 'plate' ? 1.25 : look === 'rib' ? .95 : .6;
    const seed = Math.floor(f.x0 * 7 + f.y0 * 13);
    // Tissue inside the throat; out on the Face, in daylight, it's plain steel again.
    const trim = this.level.theme === 'throat' && this.path.face(f.x0).i < 8 ? 'trim_flesh' : 'trim_long';
    for (let i = 0; i < xs.length - 1; i++) {
      const a = xs[i], b = xs[i + 1], ya = y(a), yb = y(b);
      const taper = x => look === 'rib' ? lerp(.35, 1, Math.min(1, Math.min(x - f.x0, f.x1 - x) / (wide * .3) + .15)) : 1;
      const ta = th * taper(a), tb = th * taper(b);
      const u = q => q / SIZE[trim] + seed * .137; // every ledge starts somewhere else along the strip
      // top
      m.poly('deck_calm', [[a, ya, deep - .1], [b, yb, deep - .1], [b, yb, back], [a, ya, back]], { shade: [1.25, 1.25, .5, .5] });
      // bright worn lip
      m.poly(trim, [[a, ya - .07, deep], [b, yb - .07, deep], [b, yb, deep - .1], [a, ya, deep - .1]], { uv: [[u(a), .93], [u(b), .93], [u(b), 1], [u(a), 1]], tint: 2.1 });
      // painted front
      m.poly(trim, [[a, ya - ta, deep - .12], [b, yb - tb, deep - .12], [b, yb - .07, deep], [a, ya - .07, deep]], { uv: [[u(a), .04], [u(b), .04], [u(b), .93], [u(a), .93]], tint: 1.15 });
      // underside
      m.poly('plate_dark', [[a, ya - ta, back], [b, yb - tb, back], [b, yb - tb, deep - .12], [a, ya - ta, deep - .12]], { shade: [.3, .3, .8, .8] });
    }
    // end caps
    for (const [x, s] of [[f.x0, -1], [f.x1, 1]]) {
      const yy = y(x), t = look === 'rib' ? th * .5 : th;
      const q = [[x, yy - t, back], [x, yy - t, deep - .1], [x, yy, deep - .1], [x, yy, back]];
      m.poly('plate_dark', s < 0 ? q : q.reverse(), { shade: s < 0 ? [.4, 1, 1, .4] : [.4, 1, 1, .4] });
    }
    const slope = Math.atan2(f.y1 - f.y0, wide);
    // Under-structure: joists, brackets to the hull, work lights.
    if (!f.mv) {
      const n = Math.max(2, Math.round(wide / 4.4));
      for (let i = 0; i < n; i++) {
        const x = lerp(f.x0 + .7, f.x1 - .7, n > 1 ? i / (n - 1) : .5);
        if (this.nearBend(x, .5)) continue;
        const yy = y(x) - th * (look === 'rib' ? .8 : 1), reach = look === 'plate' ? 2.2 : 1.7;
        m.at(x, yy, 0, 0);
        m.poly('plate_dark', [[-.14, .05, deep - .45], [.14, .05, deep - .45], [.14, -reach, back + .1], [-.14, -reach, back + .1]].reverse(), { tint: 1.2 });
        m.box('plate_dark', -.16, -.3, back, .16, .08, deep - .4, .04);
        m.tube('bronze', [[0, -.2, deep - .7], [0, -reach + .2, back + .4]], .075, 6);
        m.box('plate_dark', -.1, -reach - .06, back, .1, .1, back + .22, .03, { tint: 1.2 }); this.feet.push({ x, y: yy - reach, d: back + .1, of: f });   // the upright that closes the bracket
        if ((i + seed) % 2) { m.box('dark', -.2, -.2, deep - .5, .2, -.02, deep - .16, .03); m.poly('glow', [[-.14, -.21, deep - .46], [.14, -.21, deep - .46], [.14, -.21, deep - .2], [-.14, -.21, deep - .2]], { hue: WARM.map(c => c * 5) }); this.lights?.push([x, yy - .4, deep - .3]); }
        m.at();
      }
      if (look === 'plate') {
        // Handrail at the back, and someone's ladder up to it.
        for (let i = 0; i < xs.length; i++) { const x = xs[i]; m.at(x, y(x), back + 1.0, 0); m.tube('bronze', [[0, 0, 0], [0, 1.05, 0]], .035, 5); m.at(); }
        for (const h of [.55, 1.05]) m.tube('bronze', xs.map(x => [x, y(x) + h, back + 1.0]), .03, 5);
      }
    }
    if (look === 'rib') { m.at((f.x0 + f.x1) / 2, y((f.x0 + f.x1) / 2) - .5, deep - .1, slope); m.plate('plate', [[-1.1, -.32], [1.1, -.32], [1.3, 0], [1.1, .3], [-1.1, .3], [-1.3, 0]], 0, .16, .07); m.bolt(-.8, 0, .16); m.bolt(.8, 0, .16); m.at(); }
  }

  block(m, b) {
    const { x0, y0, x1, y1 } = b, w = x1 - x0, h = y1 - y0, c = (x0 + x1) / 2;
    const k = b.look === 'crust' ? 'crust' : b.look === 'door' ? 'plate_dark' : b.look === 'duct' ? 'plate_dark' : b.look === 'bone' ? 'bone' : 'plate', d1 = 1.15, d0 = -4.4;
    if (this.path.bends.some(q => q.x > x0 && q.x < x1)) { this.bent(m, b, k); return; }
    m.at(c, y0, 0);
    const hw = w / 2;
    const open = this.bare(x0, x1, y1), all = open.length === 1 && open[0][0] === x0 && open[0][1] === x1;
    m.box('plate_dark', -hw, 0, d0, hw, h - .07, d1 - .22, .1, { top: 'deck' });
    // Armor panels bolted to the front, with a seam of machinery between them.
    const rows = Math.max(1, Math.round(h / 2.9)), gap = .09;
    for (let r = 0; r < rows; r++) {
      const a = h * r / rows + gap, e = h * (r + 1) / rows - gap, q = Math.min(.36, (e - a) * .25), z = r % 2;
      m.plate(k, z ? [[-hw + gap, a + q], [-hw + gap + q, a], [hw - gap, a], [hw - gap, e - q], [hw - gap - q, e], [-hw + gap, e]] : [[-hw + gap, a], [hw - gap - q, a], [hw - gap, a + q], [hw - gap, e], [-hw + gap + q, e], [-hw + gap, e - q]], d1 - .22, d1, .1, { tint: this.rng.range(.85, 1.12), du: this.rng.next(), dv: this.rng.next() });
      for (const [sx, sy] of [[-1, a + .35], [1, a + .35], [-1, e - .35], [1, e - .35]]) if (w > 1.2) m.bolt(sx * (hw - .42), sy, d1, .07);
    }
    // Climbable sides get a row of worn grips; slick ones are bare.
    if (!b.slick && h > 1.4) for (const s of [-1, 1]) for (let y = .5; y < h - .2; y += .62) m.box('bronze', s > 0 ? hw - .02 : -hw - .1, y, -.75, s > 0 ? hw + .1 : -hw + .02, y + .1, .75, .03, { tint: 1.25 });
    if (!all) m.box('trim', -hw - .03, h - .2, d0 + .4, hw + .03, h - .03, d1 + .04, .05, { tint: 1.5, top: 'deck' });   // under a floor
    for (const [p, q] of open) { const a = p === x0 ? -hw - .06 : p - c, e = q === x1 ? hw + .06 : q - c; m.box('trim', a, h - .2, d0 + .4, e, h, d1 + .1, .05, { tint: 1.9, top: 'deck' }); this.lip(m, a, e, h, d1 + .11); }
    m.at();
  }
  bent(m, b, k) {
    const xs = this.cuts(b.x0, b.x1, 3);
    for (let i = 0; i < xs.length - 1; i++) {
      const [a, c] = [xs[i], xs[i + 1]];
      m.poly(k, [[a, b.y0, 1.15], [c, b.y0, 1.15], [c, b.y1, 1.15], [a, b.y1, 1.15]]);
      m.poly('plate_dark', [[a, b.y0, -4.4], [c, b.y0, -4.4], [c, b.y0, 1.15], [a, b.y0, 1.15]], { tint: .7 });
    }
    for (const [p, q] of this.bare(b.x0, b.x1, b.y1)) { const w = this.cuts(p, q, 3); for (let i = 0; i < w.length - 1; i++) { m.poly('deck_calm', [[w[i], b.y1, 1.15], [w[i + 1], b.y1, 1.15], [w[i + 1], b.y1, -4.4], [w[i], b.y1, -4.4]]); this.lip(m, w[i], w[i + 1], b.y1, 1.16); } }
    for (const [x, s] of [[b.x0, -1], [b.x1, 1]]) { const q = [[x, b.y0, -4.4], [x, b.y0, 1.15], [x, b.y1, 1.15], [x, b.y1, -4.4]]; m.poly('plate_dark', s < 0 ? q : q.reverse()); }
  }
  ladder(m, r) {
    const c = (r.x0 + r.x1) / 2, w = (r.x1 - r.x0) / 2, h = r.y1 - r.y0;
    m.at(c, r.y0, 0);
    m.box('plate_dark', -w - .25, -.3, -1.7, w + .25, h + .2, -1.15, .12); for (const s of [-1, 1]) for (let y = .6; y < h; y += 5.5) this.feet.push({ x: c + s * w * .8, y: r.y0 + y, d: -1.7, r: .1, wall: 1, of: r });   // a board, not a slab, stood off from whatever is behind
    for (const s of [-1, 1]) m.tube('bronze', [[s * w, -.4, -.78], [s * w, h + .5, -.78]], .085, 7);
    for (let y = .2; y < h; y += .55) m.tube('bronze', [[-w, y, -.78], [w, y, -.78]], .055, 6, { tint: 1.5 });
    for (let y = .6; y < h; y += 2.75) for (const s of [-1, 1]) m.box('plate_dark', s * w - .12, y, -1.4, s * w + .12, y + .2, -.7, .03);
    for (const s of [-1, 1]) m.lamp(s * (w + .08), h - .3, -1.12, .12, .5, WARM, 4);
    m.at();
  }
  bar(m, b) {
    const xs = this.cuts(b.x0, b.x1, 2.5);
    m.tube('bronze', xs.map(x => [x, b.y, 0]), .1, 8, { tint: 1.6 });
    for (let i = 0; i < xs.length; i += 1) { if (this.nearBend(xs[i], .4)) continue; m.at(xs[i], b.y, 0); m.tube('plate_dark', [[0, 0, 0], [0, .5, -.5], [0, 1.1, -2.8]], .07, 6); this.feet.push({ x: xs[i], y: b.y + 1.1, d: -2.8, up: 1, r: .07, of: b }); m.lathe('bronze', [[.17, -.1], [.17, .1]], 8, { axis: 'x' }); m.at(); }
  }
  nearBend(x, r) { return this.path.bends.some(b => Math.abs(b.x - x) < r) || this.path.corners.some(c => Math.abs(c.x - x) < BEVEL + r); }
  // Lowest and highest walkway between two points along the path.
  span(x0, x1) { const q = this.level.floors.filter(f => f.x1 > x0 && f.x0 < x1); return [Math.min(...q.map(f => f.y0)), Math.max(...q.map(f => f.y1))]; }
  // Shells and girders sit at d around -3. Is anything of the route in this box?
  used(x0, y0, x1, y1) {
    for (const f of this.run.T.floors) if (f.x1 > x0 && f.x0 < x1 && Math.max(f.y0, f.y1) > y0 && Math.min(f.y0, f.y1) < y1) return true;
    for (const b of this.run.T.blocks) if (b.x1 > x0 && b.x0 < x1 && b.y1 > y0 && b.y0 < y1) return true;
    return false;
  }

  // A single overlapping armor scale. Bottom edge stands proud of the one below.
  scute(m, cx, cy, w, h, d, o = {}) {
    const r = this.rng, n = Math.min(w, h) * r.range(.14, .24), hw = w / 2, hh = h / 2;
    let k = o.k || (r.chance(.6) ? 'plate' : r.chance(.45) ? 'painted' : 'plate_dark');
    const at = Math.abs(Math.sin(cx * 12.9898 + cy * 78.233) * 43758.5453) % 1; // decided by place, so nothing else in the level moves
    if (k === 'plate' && at > .5) k = 'plate_b';
    m.at(cx, cy, d, o.rot || 0); const was = m.hue; m.hue = o.hue && k === 'painted' ? o.hue.map((c, i) => c * [.62, .82, 1.25][i]) : o.hue || was;   // that paint is brown: colder still, or it comes out olive
    const lift = (x, y) => -((x / hw) ** 2) * w * .06 + (.5 - (y + hh) / h) * .9;
    const pts = [[-hw + n, -hh], [hw - n, -hh], [hw, -hh + n], [hw, hh - n * .6], [hw - n * .6, hh], [-hw + n * .6, hh], [-hw, hh - n * .6], [-hw, -hh + n]];
    m.plate(k === 'painted' ? 'shell' : k, pts, -1.1, 0, .2, { lift, strips: 7, side: 'plate_dark', tint: (o.tint ?? 1) * r.range(.86, 1.1), du: r.next(), dv: r.next() });
    if (k === 'painted') { // big smooth shells earn their size with fittings
      const z = (x, y) => lift(x, y) + .02;
      for (let i = 0; i < 9; i++) { const x = lerp(-hw + n + .2, hw - n - .2, i / 8); for (const y of [-hh + .32, hh - .32]) m.bolt(x, y, z(x, y) - .02, .075); }
      const sx = r.sign(), hx = sx * hw * r.range(.22, .4), hy = r.range(-hh * .4, hh * .3), hz = z(hx, hy);
      m.plate('plate_dark', [[hx - 1.1, hy - .8], [hx + 1.1, hy - .8], [hx + 1.1, hy + .55], [hx + .8, hy + .85], [hx - 1.1, hy + .85]], hz - .3, hz + .12, .07, { tint: 1.5 });
      m.plate('painted', [[hx - .9, hy - .62], [hx + .9, hy - .62], [hx + .9, hy + .4], [hx + .7, hy + .66], [hx - .9, hy + .66]], hz, hz + .2, .06, { tint: .8 });
      m.tube('bronze', [[hx - .5, hy - .1, hz + .2], [hx - .5, hy - .1, hz + .36], [hx + .5, hy - .1, hz + .36], [hx + .5, hy - .1, hz + .2]], .045, 6);
      const vx = -sx * hw * .4, vy = r.range(-hh * .3, hh * .35);
      for (let i = 0; i < 6; i++) { const y = vy - i * .3, q = z(vx, y); m.plate('plate_dark', [[vx - 1, y - .09], [vx + 1, y - .09], [vx + 1, y + .05], [vx - 1, y + .05]], q - .1, q + .1, .03, { tint: 1.1 }); }
      const ly = hh * r.range(.45, .62); m.plate('plate', [[-hw * .62, ly - .13], [hw * .62, ly - .13], [hw * .62, ly + .13], [-hw * .62, ly + .13]], lift(0, ly) - .6, lift(hw * .62, ly) + .3, .05, { tint: 1.2 });
      (m.marks ||= []).push({ on: m.rigid, x: sx * -hw * .1, y: hh * .12, d: lift(-sx * hw * .1, hh * .12) + .03, w: r.range(1.8, 3), n: PLAIN[r.int(0, 10)] });
    }
    if (DAMAGE && k !== 'bone' && k !== 'membrane' && w * h > 14) damage(m, hw - n * .5, hh - n * .5, lift, at, k);
    if (r.chance(.6)) { const y = -hh + .55, q = lift(0, y); for (let i = -1; i <= 1; i += 2) m.bolt(i * (hw - n - .3), y, lift(i * (hw - n - .3), y), .13); }
    if (r.chance(.45) && k !== 'painted') { // a slit of lit windows: people used to live in here
      const yy = r.range(-hh * .3, hh * .4), c = r.int(3, 7), z = lift(0, yy) + .03;
      for (let i = 0; i < c; i++) if (r.chance(.78)) m.lamp((i - c / 2) * .34, yy, z, .16, .24, WARM, r.range(1.5, 4));
    }
    m.hue = was; m.at();
  }

  // Themes can push functions to H.live: (run, t, dt, cam) => {} for moving scenery.
  update(t, run, dt, cam) {
    for (const f of this.live) guard('scenery ' + this.level.id, () => f(run, t, dt, cam));
    const B = this.run.T.blocks; this.known ??= B.length;
    while (this.known < B.length) { // something built this just now (a platelet, a boss)
      const o = B[this.known++]; if (o.driven || o.look === 'none') continue;
      const m = this.batch(); (BLOCKS[o.look] || ((H, m2, b) => H.block(m2, b)))(this, m, o); const g = this.add(m); this.movers.push({ o, g, block: true, late: true }); g.userData.born = t;
    }
    for (const q of this.movers) {
      const o = q.o; q.g.visible = o.live || o.fall > 0 && o.fall < 1.4; q.g.rotation.z = 0;
      const s = this.path.span((o.x0 + o.x1) / 2);
      q.g.position.set(o.px * s.c, o.py, -o.px * s.s);
      if (o.loose) { if (o.fall > 0) q.g.position.y -= (o.pull || 40) * o.fall ** 2; else if (o.wear > 0) q.g.position.y -= .05 + Math.abs(Math.sin(t * 60)) * .05 * (o.wear / o.loose); }
      if (o.lead && q.g.visible) { const wide = o.x1 - o.x0, hx = Math.floor(o.x0 * 7 + o.y0 * 13) % 2 ? o.x0 + .35 : o.x1 - .35; this.view.draw.glow(hx, o.y0 + 1.45 + q.g.position.y, 1.7, WARM, .34, -.5); this.view.draw.glow(o.x0 + wide / 2, o.y0 + .3 + q.g.position.y, wide * .8, WARM, .1, .6); }
      if (o.loose < 60 && !(o.wear > 0) && !(o.fall > 0) && run.p.on !== o) q.g.position.y += Math.sin(t * 1.9 + o.x0) * .035;   // it hangs, it doesn't stand
      if (o.flash > 0) { o.flash -= 1 / 60; q.g.position.x += Math.sin(t * 90) * .06; }
    }
    for (const s of this.spinners) s.g.rotateOnAxis(s.axis, s.v * (t - (this.last || t)));
    for (const p of this.pumps) { const [, y] = offset(p.mv, t); p.g.position.y = y; }
    this.last = t;
  }
}

// What's left of [a, b] once these have had their share. Slivers don't count.
function without(a, b, list) {
  let out = [[a, b]]; for (const q of list) out = out.flatMap(([p, r]) => q.x1 <= p || q.x0 >= r ? [[p, r]] : [[p, q.x0], [q.x1, r]]).filter(([p, r]) => r - p > .2);
  return out;
}

const STILL = new Set(['suit', 'paint', 'trace']);   // props that never show or hide themselves
// What holds things up. Every strut that reaches back for a wall leaves a note where it ends
// (H.feet). Once the level stands, look at it from the front with the ledges out of the way and
// see what's really there: if the wall is further back, the strut goes on to it; if there's none,
// a post goes up or down to the nearest beam, shell or ledge. Works for any theme.
function moor(H, own) {
  const r = H.view?.r, { path, feet, lo, hi } = H, T = H.run.T; if (!r || !feet.length) return;
  const PX = 4, NEAR = 1.9, DEEP = 9, maps = [], hid = [], room = new THREE.Scene(), kids = H.group.children, cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, DEEP), was = r.getRenderTarget(), color = new THREE.Color(), alpha = r.getClearAlpha(); r.getClearColor(color);
  const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'varying float z; void main(){ vec4 v = modelViewMatrix * vec4(position, 1.); z = -v.z; gl_Position = projectionMatrix * v; }', fragmentShader: `varying float z; void main(){ float v = clamp(z / ${DEEP}., 0., .999) * 255.; gl_FragColor = vec4(floor(v) / 255., fract(v), 0., 1.); }` });
  kids.forEach((o, i) => { if ((i < own || o.userData.soft) && o.visible) { o.visible = false; hid.push(o); } });   // and nothing is tied to a hose
  H.group.traverse(o => { if (o.isMesh && (o.material.transparent || o.material.side === THREE.BackSide) && o.visible) { o.visible = false; hid.push(o); } });
  room.add(H.group); room.overrideMaterial = mat; r.setClearColor(0xffffff, 1); const shade = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
  for (const f of path.faces) {
    const w = Math.ceil((f.w + 6) * PX), h = Math.min(4000, Math.ceil((hi - lo) * PX)), rt = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), px = new Uint8Array(w * h * 4), x = (f.x0 + f.x1) / 2, y = lo + h / PX / 2;
    path.at(x, y, -NEAR, cam.position); cam.rotation.set(0, path.heading(x), 0); cam.left = -w / PX / 2; cam.right = -cam.left; cam.top = h / PX / 2; cam.bottom = -cam.top; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    r.setRenderTarget(rt); r.clear(); r.render(room, cam); r.readRenderTargetPixels(rt, 0, 0, w, h, px); rt.dispose(); maps.push({ w, h, px, x0: x - w / PX / 2 });
  }
  r.setRenderTarget(was); r.setClearColor(color, alpha); r.shadowMap.autoUpdate = shade; room.remove(H.group); for (const o of hid) o.visible = true; mat.dispose();
  // Depth of the scenery behind (x, y), or null for open air.
  const look = (x, y) => { const m = maps[path.face(x).i], i = Math.floor((x - m.x0) * PX), j = Math.floor((y - lo) * PX), k = (j * m.w + i) * 4; if (i < 0 || j < 0 || i >= m.w || j >= m.h || m.px[k] === 255) return null; return -NEAR - (m.px[k] + m.px[k + 1] / 255) / 255 * DEEP; };
  const near = (x, y) => { let best = null; for (const a of [0, -.25, .25]) for (const b of [0, -.25, .25]) { const d = look(x + a, y + b); if (d !== null && (best === null || d > best)) best = d; } return best !== null && H.glows?.some(g => best < g.d && ((x - g.x) / g.rx) ** 2 + ((y - g.y) / g.ry) ** 2 < .85) ? null : best; };   // what's behind a wall of light can't be seen to hold anything
  const firm = (x, y, w) => { let n = 0; for (const a of [0, -.25, .25]) for (const b of [0, -.25, .25]) { const d = look(x + a, y + b); if (d !== null && Math.abs(d - w) < .8) n++; } return n > 3; };   // a wall to bolt a plate to, not the edge of some pipe
  const height = (f, x) => lerp(f.y0, f.y1, (x - f.x0) / (f.x1 - f.x0 || 1)), first = new Map(); for (const q of feet) { const l = first.get(q.of) || first.set(q.of, []).get(q.of); l.push(q); }
  const lots = [], lot = x => lots[path.face(x).i] ||= H.batch(); let n = 0; const posts = new Map(), late = new Map();
  // Two posts carry a ledge. The brackets between them would end in the air, so a beam runs along under them.
  const open = q => { const w = near(q.x, q.y); return !T.solid(q.x, q.y) && (w === null || w < q.d - 5.5); };
  for (const l of first.values()) if (l.length > 2 && !l[0].up && !l[0].wall) {
    const to = l[0].of.gate ? null : lot(l[0].x), hung = l.map((q, i) => i > 0 && i < l.length - 1 && open(q)); if (!to) continue; to.at();
    for (let i = 1; i < l.length; i++) if (hung[i - 1] || hung[i]) { const a = l[i - 1], b = l[i], xs = H.cuts(a.x, b.x, 3); if (b.x - a.x > 12) continue; to.tube('plate_dark', xs.map(x => { const u = (x - a.x) / (b.x - a.x || 1); return [x, lerp(a.y, b.y, u) + .08, lerp(a.d, b.d, u)]; }), .1, 6); n++; }
  }
  for (const l of first.values()) l.forEach((q, i) => {
    const { x, y, d } = q, k = q.r || .1, wall = near(x, y), to = q.of.gate ? late.get(q.of.id) || late.set(q.of.id, H.batch()).get(q.of.id) : lot(x);   // what holds a ledge that isn't there yet comes with the ledge
    if (T.solid(x, y) || (wall !== null && wall > d - .4)) return;
    if (wall !== null && wall > d - 5.5 && firm(x, y, wall)) { // the wall is there, only further back
      to.tube('plate_dark', [[x, y, d], [x, y, wall - .25]], k, 6, { tint: 1.3, cap: false }); to.at(x, y, wall); to.box('bronze', -k * 2.6, -k * 2.6, -.3, k * 2.6, k * 2.6, .1, .04, { tint: 1.1 }); to.at(); n++; return;
    }
    if (q.wall || !q.up && i && i < l.length - 1) return;   // two posts carry a ledge
    let best = null; for (const g of q.up ? [1, -1] : [-1, 1]) for (let s = .5; s < (q.up ? 24 : g > 0 ? 5 : 13) && !best; s += .25) { // the nearest thing to hold on to
      const v = y + g * s, f = T.floors.find(o => o !== q.of && !o.mv && !o.hp && !o.loose && o.look !== 'none' && o.x0 < x - .1 && o.x1 > x + .1 && Math.abs(height(o, x) - v) < .2), z = near(x, v);
      if (f && (f.look === 'plate' || d > -3.2)) { best = [x, height(f, x) - (g > 0 ? .5 : .05), Math.max(d, f.look === 'plate' ? -4.3 : -2.9)]; break; } if (T.blocks.some(b => !b.gate && !b.mv && !b.hp && !b.loose && x > b.x0 && x < b.x1 && v > b.y0 && v < b.y1)) { best = [x, v, d]; break; } if (z !== null && z > d - (q.up ? 6 : 2.6) && z < d + (d < -5 ? 4 : 1)) { best = [x, v + g * .3, z - .3]; break; }
    }
    if (!best) { const o = l[i - 1] || l[i + 1]; if (o && !q.up && !o.up && !q.of.gate && Math.abs(o.x - q.x) < 12 && !(i === 1 && l.length === 2 && l[0].tied)) { q.tied = true; to.at(); to.tube('plate_dark', H.cuts(Math.min(q.x, o.x), Math.max(q.x, o.x), 3).map(x => { const u = (x - q.x) / (o.x - q.x || 1); return [x, lerp(q.y, o.y, u) + .08, lerp(q.d, o.d, u)]; }), .1, 6); n++; } return; }   // nothing to stand on: at least the two hold each other
    const key = [...best.map(v => v.toFixed(1)), best[1] > y, q.of.gate].join(), old = posts.get(key), l2 = Math.abs(best[1] - y);
    if (!old || old.l < l2) posts.set(key, { p: [x, y, d], best, k, l: l2, to });   // shelves in a stack share one post: the longest
  });
  for (const { p, best, k, to } of posts.values()) { const e = Math.min(Math.max(1.2, Math.abs(best[2] - p[2])), Math.abs(best[1] - p[1]) * .6) * Math.sign(p[1] - best[1]); to.tube('plate_dark', Math.abs(best[2] - p[2]) < .15 ? [p, best] : [p, [p[0], best[1] + e, p[2]], best], k, 6, { tint: 1.3 }); to.at(best[0], best[1], best[2]); to.box('bronze', -k * 2.2, -k * 1.6, -k * 2.2, k * 2.2, k * 1.6, k * 2.2, .03, { tint: 1.1 }); to.at(); n++; }
  lots.forEach((m, i) => H.perFace[i].push(H.add(m))); H.moored = n; for (const [id, b] of late) H.movers.find(v => !v.block && v.o.id === id)?.g.add(b.build(H.mats));
}

// Ripped plate and bent bars along the top of a shell, wherever nothing covers it.
function torn(H, m, [cx, cy, w, h, d], covered) {
  const r = new Rng(Math.floor(cx * 131 + cy * 17)), top = h / 2, n = Math.max(5, Math.round(w / 1.15)), s = w / n;
  m.at(cx, cy, d);
  let gap = r.int(0, 2);
  for (let x = -w / 2 + s * .4; x < w / 2 - s * .3; ) {      // uneven: a long rip, a stub, a stretch that held
    const b = s * r.range(.45, 1.9), l = r.chance(.28) ? r.range(1.5, 2.9) : r.range(.12, .8), k = r.range(-1.1, 1.1) * Math.min(1, l), c = x + b / 2; x += b * r.range(.8, 1.15);
    if (covered(cx + c, cy + top + 1.4) || (gap-- === 0 && (gap = r.int(2, 5)) && l < .8)) continue;
    m.plate(r.chance(.75) ? 'plate_dark' : 'plate_b', [[c - b * .5, top - 1.5], [c + b * .5, top - 1.3], [c + b * .42 + k * .3, top + l * r.range(.2, .6)], [c + b * r.range(-.1, .25) + k, top + l], [c - b * .46, top + l * r.range(.05, .4)]], -.5, r.range(.1, .42), .1, { tint: r.range(.42, .72) });
    if (r.chance(.35)) { const q = r.range(.9, 2.6), t = r.range(-1.6, 1.6); m.tube('bronze', [[c, top - .6, 0], [c + t * .2, top + q * .5, .1], [c + t, top + q * .85, r.range(-.3, .6)]], .05, 5, { tint: .6 }); }
  }
  m.at();
}

// Special looks for blocks, by block.look: BLOCKS.crust = (H, m, block) => {...}.
export const BLOCKS = {};

// The end of a dead end: two bars across, a chevron board, a red lamp.
BLOCKS.rail = (H, m, b) => {
  const x = (b.x0 + b.x1) / 2, h = b.y1 - b.y0; m.at(x, b.y0, 0);
  for (const z of [-2.8, -.9, .55]) m.box('bronze', -.09, 0, z - .09, .09, h + .12, z + .09, .03, { tint: 1.2 });
  for (const y of [h * .52, h]) m.tube('bronze', [[0, y, -2.8], [0, y, .6]], .07, 6, { tint: 1.5 });
  m.box('plate_dark', -.13, h * .3, .5, .16, h * 1.12, .72, .03, { tint: 1.4 }); for (let i = 0; i < 3; i++) m.poly('glow', [[-.1, h * (.4 + i * .23), .74], [.12, h * (.46 + i * .23), .74], [.12, h * (.54 + i * .23), .74], [-.1, h * (.48 + i * .23), .74]], { hue: [2.4, .5, .12] });
  m.at();
};

export const STEEL = [.4, .68, .86];
export const THEMES = {
  // Open skeleton: corner spines, cross-girders, shells hung in patches, and a
  // core of pistons thirty metres back that works as the titan walks.
  leg(H) {
    const { path, rng, lo, hi } = H, faces = path.faces;
    // A limb may be circled more than once, so a spine only spans its own faces.
    for (const c of path.corners) { const [a, b] = H.span(faces[c.i].x0, faces[c.i + 1].x1); spine(H, c.x, Math.max(lo, a - 24), Math.min(hi, b + 30));
      // Seen from the face before, further down, it would end in the air: thirty metres more, with dice of its own so that nothing else moves.
      if (c.i < 9 && a - 27 > lo) { H.rng = new Rng(40 + c.i); spine(H, c.x, Math.max(lo, a - 24 - 3.3 * 9), a - 25); H.rng = rng; } }
    { const [a, b] = H.span(faces[0].x0, faces[0].x1); spine(H, -7, a - 24, b + 40, .9); }
    { const e = faces.at(-1), [a, b] = H.span(e.x0, e.x1), was = H.rng; H.rng = new Rng(60); spine(H, e.x1 + 7.4, a - 34, b + 40, .9); H.rng = was; }   // and one at the far end, or the girders stop in the open
    for (const f of faces) {
      const x0 = f.x0 + (f.i ? 2.6 : -5), x1 = f.x1 - (f.i < faces.length - 1 ? 2.6 : -6), w = x1 - x0;
      const near = H.level.floors.filter(q => q.x1 > f.x0 && q.x0 < f.x1), yl = Math.min(...near.map(q => q.y0)) - 20, yh = Math.max(...near.map(q => q.y1)) + 26;
      let m = H.batch();
      for (let y = yl, i = 0; y < yh; y += rng.range(9, 13), i++) {
        girder(H, m, x0, x1, y, y + (i % 2 ? 1 : -1) * rng.range(1, 6));
        if (i % 3 === 2) { H.add(m); m = H.batch(); }
      }
      H.add(m); m = H.batch();
      // Shells: always behind a walkway, sometimes elsewhere.
      const cols = Math.max(2, Math.round(w / 9.5)), cw = w / cols;
      let row = 0; const hung = [];
      for (let y = yl; y < yh; y += 6.6, row++) {
        for (let c = 0; c < cols; c++) {
          const cx = x0 + cw * (c + .5 + (row % 2 ? .22 : -.22)), used = H.used(cx - cw * .45, y - 3, cx + cw * .45, y + 4.4);
          if (!rng.chance(used ? .58 : .17) || (H.level.open || []).some(([a, b, e, g]) => cx > a && cx < e && y > b && y < g)) continue;
          // Rust is for what you stand on and climb. Behind it hangs cold steel, most of it a good way back, and here and there one old plate that kept its paint.
          const near = rng.chance(used ? .4 : .2), warm = rng.chance(.2), d = near ? rng.range(-3.6, -3.2) : rng.range(-8.4, -6.8);
          const q = [clamp(cx, x0 + cw * .5, x1 - cw * .5), y + rng.range(-.5, .5), cw * rng.range(.9, 1.08), rng.range(7.4, 9), d]; hung.push(q); H.scute(m, ...q, warm ? { tint: .8 } : { k: rng.chance(.62) ? 'plate_dark' : 'painted', hue: STEEL, tint: near ? 1.35 : 1.9 });
        }
        if (row % 3 === 2) { H.add(m); m = H.batch(); }
      }
      // A shell with open sky over it looks like something to stand on. Torn, it doesn't.
      for (const q of hung) torn(H, m, q, (x, y) => hung.some(o => o !== q && Math.abs(x - o[0]) < o[2] / 2 && Math.abs(y - o[1]) < o[3] / 2));
      H.add(m); m = H.batch();
      for (const q of hung.filter((_, i) => i % 7 === 3)) { // a wheel here and there, and always on a shell: in the open it would hang on nothing
        const R = Math.min(q[2] * .34, rng.range(1.5, 2.9)); m.at(q[0] + rng.range(-1, 1), q[1] + rng.range(-.6, .6), q[4] + R * .16 + .15); m.hub(rng.chance(.4) ? 'bronze' : 'plate_dark', R); m.at();
      }
      H.add(m); m = H.batch();
      for (let i = 0; i < 6; i++) { // hoses, from under the picture to over it: one that ends in the air was never connected to anything
        const x = lerp(x0 + 2, x1 - 2, (i + rng.next()) / 6), s = rng.range(.6, 1.8), v = rng.range(.16, .3), a = rng.range(0, 6), n = Math.ceil((yh - yl + 24) / 3), r = rng.range(.12, .36);
        const pts = Array.from({ length: n + 1 }, (_, k) => [clamp(x + s * Math.sin(k * 3 * v + a) + .4 * Math.sin(k * 2.1 + a), x0, x1), yl - 12 + k * 3, -5.4 - .7 * Math.sin(k * .8 + a)]); if (f.i < 9) pts.unshift([pts[0][0], pts[0][1] - 30, pts[0][2]]);
        m.tube(rng.chance(.25) ? 'bronze' : 'plate_dark', pts, r, 7);
      }
      H.add(m).userData.soft = true;
    }
    core(H);
  },
};

// Cables, struts and pipes a few metres from the lens: near-black, soft-edged,
// sliding past much faster than the wall. Kept thin and sparse.
function foreground(H) {
  const g = H.front = new THREE.Scene(), r = new Rng(77), P = [], C = [], N = [], I = [], V = new THREE.Vector3(), O = new THREE.Vector3(), L = H.level;
  if (L.front === false) return;
  let face = null;   // which way the wall looks that a cable belongs to: the whole wall, or its end in a bend would still show round the corner
  const strip = (pts, w, d, a) => { // ribbon through hull points, softness across it
    const b = P.length / 3; pts.forEach(([x, y], i) => { const [nx, ny] = pts[Math.min(i + 1, pts.length - 1)], [qx, qy] = pts[Math.max(0, i - 1)], l = Math.hypot(nx - qx, ny - qy) || 1, ox = -(ny - qy) / l * w, oy = (nx - qx) / l * w; const out = .4 + (d - .4) * Math.sin(Math.PI * i / (pts.length - 1)) ** .7; for (const s of [-1, 1]) { H.path.at(x + ox * s, y + oy * s, out, V);   // both ends are tied to the hull
    P.push(V.x, V.y, V.z); C.push(s, a); N.push(...face); } });
    for (let i = 0; i < pts.length - 1; i++) { const k = b + i * 2; I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  };
  for (const f of H.path.faces) {
    if (L.theme === 'throat' && f.i >= 8) continue;   // nothing between you and the dawn
    { const c = (f.x0 + f.x1) / 2; H.path.at(c, 0, 0, V); H.path.at(c, 0, 1, O); face = O.sub(V).normalize().toArray(); }
    const near = L.floors.filter(q => q.x1 > f.x0 && q.x0 < f.x1), y0 = Math.min(...near.map(q => q.y0)) - 6, y1 = Math.max(...near.map(q => q.y1)) + 10;
    for (let y = y0; y < y1; y += 21) { // a loose cable every screen or so
      const w = Math.min(r.range(16, 26), f.x1 - f.x0 - 3), x = r.range(f.x0 + 1.5 + w / 2, f.x1 - 1.5 - w / 2), s = r.range(3, 6.5), h = r.range(-3, 5), d = r.range(3.2, 5.2); if (!r.chance(.8)) continue; const thick = r.range(.06, .13); if (L.props.some(q => q.k === 'lift' && Math.abs(q.x - x) < w / 2 + 2 && y + 5 > q.y && y - 10 < q.y + 20)) continue;   // the air over a lift stays free
      if (y === y0 && H.inside?.face === f) continue;   // under the lung there's only sky, and you'd see both its ends
      strip(Array.from({ length: 21 }, (_, i) => { const u = i / 20; return [x + (u - .5) * w, y + h * u - Math.sin(u * Math.PI) * s]; }), thick, d, .92);
    }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('k', new THREE.Float32BufferAttribute(C, 2)); geo.setAttribute('out3', new THREE.Float32BufferAttribute(N, 3)); geo.setIndex(I);
  // Nothing hides them, so they hide themselves: a cable shows only on a wall that faces you, and not from far across a bend.
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { c: U.fogNear }, vertexShader: 'attribute vec2 k; attribute vec3 out3; varying vec2 q; void main(){ vec3 to = cameraPosition - position; q = vec2(k.x, k.y * smoothstep(.45, .7, dot(normalize(to), out3)) * (1. - smoothstep(50., 70., length(to)))); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 q; uniform vec3 c; void main(){ float e = 1. - smoothstep(.15, 1., abs(q.x)); gl_FragColor = vec4(c * .3 + e * c * .12, e * q.y); }' }));
  m.frustumCulled = false; g.add(m);
}
// What nine hundred years do to a shell: blasts, claws, rust, patches welded on
// by people with small ladders. Wrapped onto the curve of the plate under it.
let DAMAGE = null; const damageMap = tex('art/tex/decals.webp', { repeat: false, fall: '#00000000' }), damageNormal = tex('art/tex/decals_n.webp', { srgb: false, repeat: false, fall: '#8080ff' });
try { DAMAGE = await get('art/tex/decals.json'); } catch { console.warn('no damage atlas'); }
const KINDS = [['rust', 4, 'top'], ['gouge', 2.4], ['scorch', 2.6], ['patch', 2.6], ['dent', 1.8], ['oil', 1, 'top'], ['coolant', 1, 'top'], ['chevron', 1.4, 'low'], ['roller', .7]];
function damage(m, hw, hh, lift, at, k) {
  const r = new Rng(Math.floor(at * 1e6) + 3), n = r.chance(.34) ? 0 : hw * hh > 9 && r.chance(.4) ? 2 : 1;
  for (let i = 0; i < n; i++) {
    let pick = r.next() * KINDS.reduce((s, q) => s + q[1], 0), kind = KINDS[0]; for (const q of KINDS) if ((pick -= q[1]) <= 0) { kind = q; break; }
    const of = Object.keys(DAMAGE).filter(q => q.startsWith(kind[0])), f = DAMAGE[of[r.int(0, of.length - 1)]]; if (!f) continue;
    const s = r.range(.8, 1.15), w = f.metres * s / 2, h = w * f.h / f.w; if (w > hw * .92 || h > hh * .96) continue;
    const x = r.range(-1, 1) * (hw - w), y = kind[2] === 'top' ? hh - h - r.range(.1, .4) : kind[2] === 'low' ? -hh + h + .3 : r.range(-1, 1) * (hh - h);
    (m.wear ||= []).push({ f, on: m.rigid, x, y, w, h, flip: r.chance(.5) && kind[0] !== 'patch', rot: kind[2] ? 0 : r.range(-.2, .2), z: (u, v) => lift(u, v) + .035 + i * .012 });
  }
}
// Paint and damage belong to the mesh they are on: same transform, same group. So a theme that
// puts a wall away puts away what's written on it, and nothing is left hanging in the sky.
function decals(H, m, g) {
  const a = new THREE.Vector3(), was = m.rigid, sheet = () => ({ P: [], N: [], U: [], I: [] });
  const build = (s, mat, order) => { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(s.P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(s.N, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(s.U, 2)); geo.setIndex(s.I); const o = new THREE.Mesh(geo, mat); o.receiveShadow = true; o.renderOrder = order; g.add(o); };
  const put = (s, q, x, y, z, up, u, v) => { m.rigid = q.on; m.map(x, y, z, a); s.P.push(a.x, a.y, a.z); s.N.push(q.on.q.s, up, q.on.q.c); s.U.push(u, v); };
  if (m.wear) { const s = sheet(), G = 4, S = 2048;
    for (const q of m.wear) {
      const b = s.P.length / 3, c = Math.cos(q.rot), e = Math.sin(q.rot), f = q.f;
      for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) { const u0 = (i / G * 2 - 1) * q.w, v0 = (j / G * 2 - 1) * q.h, x = q.x + u0 * c - v0 * e, y = q.y + u0 * e + v0 * c, k = q.flip ? 1 - i / G : i / G; put(s, q, x, y, q.z(x, y), .12, (f.x + f.w * k) / S, 1 - (f.y + f.h * (1 - j / G)) / S); }
      for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const o = b + j * (G + 1) + i; s.I.push(o, o + 1, o + G + 2, o, o + G + 2, o + G + 1); }
    }
    build(s, H.worn ||= hook(new THREE.MeshStandardMaterial({ map: damageMap, normalMap: damageNormal, transparent: true, depthWrite: false, roughness: .75, metalness: .25, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })), -1);
  }
  if (m.marks) { const s = sheet();
    for (const q of m.marks) { const b = s.P.length / 3, w = q.w / 2, u = (q.n % 4) / 4, v = 1 - Math.floor(q.n / 4) / 3; for (const [x, y, uu, vv] of [[-w, -w, u, v - 1 / 3], [w, -w, u + .25, v - 1 / 3], [w, w, u + .25, v], [-w, w, u, v]]) put(s, q, q.x + x, q.y + y, q.d, 0, uu, vv); s.I.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    build(s, ink(H), 0);
  }
  m.rigid = was;
}
// Shipyard stencils: numbers and names. Somebody serviced this once. An arrow means "go here", so
// number 2 is never drawn by chance: a theme asks for it where the way really goes up.
// No words that promise something, either: LIFT stood here, and two newcomers looked for one.
const PLAIN = [0, 1, 3, 4, 5, 6, 7, 8, 9, 10, 11];
function ink(H) {
  if (H.inked) return H.inked; const c = document.createElement('canvas'); c.width = 1024; c.height = 768; const g = c.getContext('2d'), T = ['07', 'A-12', '\u2191\u2191', '64', '33', 'B-4', 'HOT', 'D-3', '119', 'VENT', 'C-9', '21'], r = new Rng(12);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  T.forEach((t, i) => { const x = (i % 4) * 256 + 128, y = Math.floor(i / 4) * 256 + 128; g.font = '900 150px "Hull Plate", "Arial Black", Impact, sans-serif'; g.save(); g.translate(x, y); g.scale(Math.min(1, 220 / g.measureText(t).width), 1); g.fillText(t, 0, 0); g.restore(); });
  g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 2600; i++) { g.globalAlpha = r.range(.2, 1); g.fillRect(r.range(0, 1024), r.range(0, 768), r.range(1, 9), r.range(1, 7)); }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8;
  return H.inked = hook(new THREE.MeshStandardMaterial({ map: t, color: '#e8dcc0', transparent: true, opacity: .78, depthWrite: false, roughness: .9, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }));
}
// H.marks: stencils in level space, { x, y, d, w, n }, for walls that never go away.
function stencils(H) {
  if (!H.marks.length) return; const m = H.batch(), g = new THREE.Group(); m.marks = H.marks.map(q => { m.at(q.x, q.y, q.d); return { on: m.rigid, x: 0, y: 0, d: 0, w: q.w, n: q.n }; }); m.at(); decals(H, m, g); H.group.add(g);
}
// Vertebrae stacked up a corner. This is what the camera swings around.
export function spine(H, x, lo, hi, scale = 1) {
  const r = H.rng; let m = H.batch(), n = 0;
  for (let y = lo; y < hi; y += 3.3 * scale) {
    m.at(x, y, -2.1, 0, scale);
    const w = 1.75 + r.range(-.12, .12);
    m.box('plate_dark', -w * .72, -1.6, -5, w * .72, 1.8, -.7, .2);   // up into the next one: no daylight between them
    m.plate(n % 4 === 1 ? 'painted' : 'plate', [[-w, -.9], [-w * .6, -1.42], [w * .6, -1.42], [w, -.9], [w, .8], [w * .72, 1.36], [-w * .72, 1.36], [-w, .8]], -1.1, .1, .2, { tint: r.range(.9, 1.1), du: r.next(), dv: r.next(), side: 'plate_dark' });
    m.box('bronze', -w * .5, 1.36, -1, w * .5, 1.86, -.12, .08);
    if (n % 3 === 0) { m.lathe('bronze', [[.55, .1], [.55, .3], [.4, .42], [0, .42]], 12); m.lamp(0, 0, .44, .3, .3, n % 2 ? WARM : RED, 5); }
    else for (const s of [-1, 1]) { m.bolt(s * w * .7, .7, .1, .12); m.bolt(s * w * .7, -.7, .1, .12); }
    for (const s of [-1, 1]) m.tube('plate_dark', [[s * w * .95, -1.65, -1.6], [s * w * 1.12, 0, -1.4], [s * w * .95, 1.65, -1.6]], .2, 6);
    m.at();
    if (++n % 8 === 0) { H.add(m); m = H.batch(); }
  }
  H.add(m);
}
// A riveted box beam with lattice, from corner to corner.
export function girder(H, m, x0, x1, ya, yb) {
  const xs = H.cuts(x0, x1, 4.5), y = x => lerp(ya, yb, (x - x0) / (x1 - x0)), h = .55, d = -6.4;
  for (let i = 0; i < xs.length - 1; i++) {
    const a = xs[i], b = xs[i + 1], A = y(a), B = y(b);
    for (const [o, t] of [[1.1, .32], [-1.1, .32]]) {
      m.poly('plate_dark', [[a, A + o - t, d + .5], [b, B + o - t, d + .5], [b, B + o + t, d + .5], [a, A + o + t, d + .5]], { tint: 1.5, hue: STEEL });
      m.poly('plate_dark', [[a, A + o + t, d + .5], [b, B + o + t, d + .5], [b, B + o + t, d - 1], [a, A + o + t, d - 1]], { tint: 1.7, hue: STEEL });
      m.poly('plate_dark', [[a, A + o - t, d - 1], [b, B + o - t, d - 1], [b, B + o - t, d + .5], [a, A + o - t, d + .5]], { tint: .6 });
    }
    m.tube('plate_dark', i % 2 ? [[a, A - h, d], [b, B + h, d]] : [[a, A + h, d], [b, B - h, d]], .17, 6, { tint: 1.2 });
    if (i % 2) continue; m.at(a, A, d + .4); m.plate('plate_dark', [[-.6, -1.2], [.6, -1.2], [.85, 0], [.6, 1.2], [-.6, 1.2], [-.85, 0]], -.2, .16, .08, { tint: 1.7, hue: [1.1, .86, .72] }); m.bolt(0, .7, .16, .1); m.bolt(0, -.7, .16, .1); m.at();
  }
}
export function core(H) {
  const { path, rng, lo, hi } = H, f = path.faces[Math.min(1, path.faces.length - 1)], mid = path.at((f.x0 + f.x1) / 2, 0, -31, new THREE.Vector3());
  // The core has its own little path so the same builder can make it.
  const P = { bends: [], span: () => ({ x: 0, px: 0, pz: 0, c: 1, s: 0 }), mitre: (x, y, d, o) => o.set(x, y, d) };
  const mk = () => new Mesher(P);
  const put = (m, x = 0, z = 0, o) => { const g = m.build(H.mats, { cast: false, ...o }); g.position.set(mid.x + x, 0, mid.z + z); H.group.add(g); return g; };
  let m = mk();
  for (let y = lo - 20; y < hi + 40; y += 14) {
    const R = 8.4; m.at(0, y, 0);
    m.lathe('plate_dark', [[R * .82, 0], [R, 1.4], [R, 9.4], [R * .82, 11], [R * .74, 11.4], [R * .74, 14]], 18, { axis: 'y', tint: 1.5 });
    m.lathe('bronze', [[R * .8, 12.2], [R * .94, 12.35], [R * .94, 12.95], [R * .8, 13.1]], 18, { axis: 'y', tint: 1.2 });
    for (let i = 0; i < 18; i++) { const a = i / 18 * 6.283; for (let k = 0; k < 4; k++) if (rng.chance(.5)) { m.at(Math.cos(a) * R * 1.005, y + 2.4 + k * 1.7, Math.sin(a) * R * 1.005, 0, 1, Math.PI / 2 - a); m.lamp(0, 0, .02, .34, .62, WARM, rng.range(.35, 1.1)); } }
    m.at();
  }
  put(m);
  // Three great pistons stroke with the walk.
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094 + .5, x = Math.cos(a) * 14.5, z = Math.sin(a) * 14.5, s = mk(), c = mk();
    for (let y = lo - 20; y < hi + 40; y += 32) {
      c.at(0, y, 0); c.lathe('plate', [[2.6, 0], [3, .6], [3, 15], [2.4, 16], [1.7, 16.2]], 14, { axis: 'y', tint: 1.1 }); c.lathe('bronze', [[3.2, 13], [3.35, 13.4], [3.35, 14.6], [3.2, 15]], 14, { axis: 'y' });
      s.at(0, y + 10, 0); s.lathe('bronze', [[1.5, 0], [1.5, 19]], 12, { axis: 'y', tint: 1.7 }); s.lathe('plate_dark', [[2.4, 18], [2.7, 18.5], [2.7, 21], [2.4, 21.5]], 12, { axis: 'y', tint: 1.4 });
    }
    put(c, x, z); const g = put(s, x, z); H.pumps.push({ g, mv: { y: 4.5, period: H.level.gait || 8, phase: i / 3 } });
  }
}
