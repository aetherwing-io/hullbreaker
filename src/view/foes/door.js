import { THREE } from '../shared.js';
import { ACID } from '../mesher.js';
import { when } from '../events.js';
import { LID } from '../../sim/foes/enter.js';
import { mesher, once } from './parts.js';
import { clamp, lerp } from '../../core/math.js';

// How they come in (see sim/foes/enter.js). A plate in the deck rattles with a pair of eyes
// under it, flies open on the side away from RIG, so you see who's coming, and claps shut
// behind them. Who falls in has a shadow on the deck, small and then as wide as they are.
// Plates and shadows are drawn in one go each; an empty pool is warmed before the level opens (view.js).
const MAX = 10, SHUT = LID.wait + LID.out + .5, EYES = [.75, 1.6, .2];
const plate = () => {   // hinged at x 0, one wide: it's made as wide as whoever comes out
  const m = mesher(3); m.box('deck_calm', 0, 0, -.56, 1, .085, .56, .03, { tint: 1.3 });
  m.box('plate_dark', .06, -.05, -.46, .94, .01, .46, .02, { tint: 1.5 }); for (const x of [.28, .72]) m.box('plate_dark', x - .04, -.1, -.44, x + .04, -.04, .44, .02, { tint: 2.1 });
  m.tube('bronze', [[0, .02, -.5], [0, .02, .5]], .05, 6); return m;
};
const hole = () => { const m = mesher(3); m.poly('dark', [[-.48, .012, .52], [.48, .012, .52], [.48, .012, -.52], [-.48, .012, -.52]], { tint: .12 }); return m; };
const shade = () => {
  const N = 28, p = [0, 0, 0], c = [0, 0, 0, .86], i = []; for (const [r, a] of [[.62, .78], [1, 0]]) for (let k = 0; k < N; k++) { const t = k / N * Math.PI * 2; p.push(Math.cos(t) * r, 0, -Math.sin(t) * r); c.push(0, 0, 0, a); }
  for (let k = 0; k < N; k++) { const q = (k + 1) % N; i.push(0, 1 + k, 1 + q, 1 + k, 1 + N + k, 1 + N + q, 1 + k, 1 + N + q, 1 + q); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 4)); g.setIndex(i); return g;
};
const M = new THREE.Matrix4(), R = new THREE.Matrix4(), P = new THREE.Vector3(), S = new THREE.Vector3();
const open = (t, w) => {   // how far the plate stands open, in radians. A wide one falls further back
  if (t < LID.wait) return Math.abs(Math.sin(t * 38)) * (.05 + t * .5);
  const a = t - LID.wait, b = t - SHUT, far = w > 2 ? 2.2 : 1.8; if (b > 0) return far * Math.max(0, 1 - (b / .15) ** 2);
  const k = clamp(a / .1, 0, 1); return lerp(.1, far, k) + (k === 1 ? Math.exp(-(a - .1) * 11) * Math.sin((a - .1) * 40) * .3 : 0);
};

// How high the deck is now that somebody's going to land on: a lift doesn't wait.
const deck = L => L.up + (L.o.py || 0);
export class Doors {
  constructor(view) { this.view = view; this.list = []; this.falls = []; this.pools = null; }
  clear() { this.list.length = this.falls.length = 0; for (const a of Object.values(this.pools || {})) for (const m of a) m.count = 0; }
  make() {
    const pool = (geo, mat, cast) => { const m = new THREE.InstancedMesh(geo, mat, MAX); m.count = 0; m.frustumCulled = false; m.castShadow = cast; m.receiveShadow = cast; this.view.scene.add(m); return m; };
    const of = (key, fn, cast) => { const a = []; once(key, this.view, fn).traverse(m => { if (m.isMesh) a.push(pool(m.geometry, m.material, cast)); }); return a; };
    const dark = pool(shade(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), false); dark.renderOrder = 1;
    this.pools = { plate: of('door.plate', plate, true), hole: of('door.hole', hole, false), shade: [dark] };
  }
  put(k, x, y, a, turn, tilt, sx, sy, sz) {
    const q = this.pools[k], n = q[0].count; if (n >= MAX) return; const path = this.view.path; path.at(x, y, 0, P);
    M.makeRotationY(path.heading(x)).multiply(R.makeRotationZ(a)); if (turn) M.multiply(R.makeRotationY(Math.PI)); if (tilt) M.multiply(R.makeRotationZ(tilt)); M.scale(S.set(sx, sy, sz)).setPosition(P);
    for (const m of q) { m.setMatrixAt(n, M); m.count = n + 1; m.instanceMatrix.needsUpdate = true; }
  }
  update(run, dt) {
    if (!this.pools) this.make(); for (const a of Object.values(this.pools)) for (const m of a) m.count = 0;
    const D = this.view.draw; this.list = this.list.filter(q => (q.t += dt) < SHUT + .2);
    for (const q of this.list) {
      const th = open(q.t, q.w), c = Math.cos(q.a), s = Math.sin(q.a), h = q.side * q.w / 2, out = clamp((q.t - LID.wait) / .1, 0, 1) * clamp((SHUT + .1 - q.t) * 9, 0, 1);
      if (q.t > SHUT && !q.shut) { q.shut = true; this.view.fx.smoke(q.x, q.y + .06, 3, [.3, .26, .22], 1.4, { w: .16, op: .3, life: .35 }); }
      this.put('plate', q.x + c * h, q.y + s * h + .015, q.a, q.side > 0, th, q.w, 1, 1);
      if (q.t < SHUT + .15) this.put('hole', q.x, q.y, q.a, false, 0, q.w, 1, 1);
      if (out > 0) D.glow(q.x, q.y + .05, 1.5, ACID, .4 * out * clamp(1.15 - (q.t - LID.wait) * 1.6, .18, 1), .2);
      const e = clamp((q.t - .04) * 20, 0, 1) * clamp((LID.wait - q.t) * 30, 0, 1), x = q.x - q.side * q.w * .3, up = .05 + Math.sin(th) * q.w * .35;   // somebody looks out from under it
      if (e > 0) for (const d of [-.09, .09]) D.glow(x + d, q.y + up, .2, EYES, e, .5);
    }
    // What they've kicked loose, ahead of them: seen from the side it shows where, whatever the camera does with the deck.
    const fx = this.view.fx; this.falls = this.falls.filter(q => (q.t += dt) < 1.6);
    for (const q of this.falls) { q.y = deck(q.on); const gone = q.t * q.t * 15 + q.t * 5.5;   // how far the first of it has come
      while (q.n < 11 && q.t > q.n * .024) { const i = q.n++, x = q.x + Math.sin(i * 12.9) * Math.max(.5, q.w * .5); fx.crumb(x, q.from - Math.random() * .6, () => deck(q.on), .2 + (i * 5 % 4) * .09); }
      if (gone > q.from - q.y && q.hit < 6 && q.t > q.next) { q.hit++; q.next = q.t + .045; const x = q.x + (Math.random() - .5) * Math.max(1, q.w); fx.smoke(x, q.y + .1, 2, [.46, .42, .34], 2.2, { w: .24, op: .5, life: .5 }); } }
    for (const f of run.foes) if (f.landing && !f.lid && !f.dead && f.sky) { const at = deck(f.landing);
      const k = clamp((f.sky - f.y) / Math.max(1, f.sky - at), 0, 1), r = f.w * lerp(.45, .85, k); this.put('shade', f.landing.x, at + .02, 0, false, 0, r, 1, Math.min(.6, r));
    }
  }
}
// Flat, and then more and more itself: how somebody looks who's coming through a hole that's too small.
export function squeeze(view, f, o) {
  const g = o.hole ||= new THREE.Group(); if (o.g.parent !== g) g.add(o.g); if (!g.parent) view.scene.add(g);
  const k = clamp((f.lid.t - LID.wait) / LID.out, 0, 1), y = k ? Math.min(1, .28 + .72 * k) + Math.sin(k * Math.PI) * .16 : 1e-3, x = k ? .66 + .34 * k : 1e-3; view.path.at(f.x, f.y, .1, P);
  g.scale.set(x, y, x); g.position.set(P.x * (1 - x), P.y * (1 - y), P.z * (1 - x)); g.updateMatrix(); g.matrixWorld.copy(g.matrix);
}
export function free(view, o) { view.scene.add(o.g); o.hole.removeFromParent(); o.hole = null; }

when('lid', (v, e) => { v.foes.doors.list.push({ t: 0, x: e.x, y: e.y, w: e.w, a: e.a, side: e.side }); });
when('dropIn', (v, e) => { v.foes.doors.falls.push({ t: 0, x: e.x, y: e.y, on: e.on, from: e.from, w: e.f.w, n: 0, hit: 0, next: 0 }); });
when('lidOpen', (v, e, run, fx) => {
  const p = fx.at(e.x, e.y + .3, .3); fx.light(p, ACID, 18, 6, .18); fx.smoke(e.x, e.y + .1, 5, [.34, .36, .22], 2.4, { w: .24, op: .3, life: .5 });
  for (let i = 0; i < 7; i++) fx.spark(fx.at(e.x + (Math.random() - .5) * e.w, e.y + .1, .5), fx.dir(e.x, (Math.random() - .5) * 7, 4 + Math.random() * 6, 1), [1.5, .9, .35], .35, .04, 30);
});
