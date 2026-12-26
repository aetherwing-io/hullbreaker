import { THREE } from './shared.js';
import { SIZE } from './materials.js';

// Collects painted geometry in hull space: x along the path, y up, d out from
// the play plane. "Bent" pieces follow the corners vertex by vertex; "rigid"
// pieces are placed whole, so a gear near a corner stays round.
const v = new THREE.Vector3(), a3 = new THREE.Vector3(), b3 = new THREE.Vector3(), n3 = new THREE.Vector3();

export class Mesher {
  constructor(path) { this.path = path; this.g = {}; this.tint = 1; this.uvk = 1; this.hue = null; this.rigid = null; this.ox = 0; this.oy = 0; }
  bucket(k) { return (this.g[k] ||= { p: [], n: [], u: [], c: [], i: [] }); }
  // Place following pieces as a whole at (x, y, d), turned rz about the view
  // axis and ry about vertical, scaled s. Pass nothing to go back to bent.
  at(x, y, d = 0, rz = 0, s = 1, ry = 0, rx = 0) {
    if (x === undefined) { this.rigid = null; return this; }
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).scale(v.set(s, s, s));
    // On a bend it stands on the line halfway round, where swept pieces are mitred, so a post meets its rail.
    const b = this.path.bends.find(q => Math.abs(q.x - x) < 1e-4); let q = this.path.span(x);
    if (b) { const th = q.th - b.a / 2; q = { ...q, th, c: Math.cos(th), s: Math.sin(th) }; d /= Math.cos(b.a / 2); }
    this.rigid = { x, y, d, m, q };
    return this;
  }
  map(x, y, d, out) {
    if (this.rigid) {
      const r = this.rigid;
      v.set(x, y, d).applyMatrix4(r.m);
      const q = r.q, e = r.x - q.x + v.x, dd = r.d + v.z;
      return out.set(q.px + e * q.c + dd * q.s, r.y + v.y, q.pz - e * q.s + dd * q.c);
    }
    const o = this.path.mitre(x, y, d, out);
    return o;
  }
  // Hull-space position used for texture coordinates and shading.
  flat(x, y, d) {
    if (!this.rigid) return [x, y, d];
    const r = this.rigid; v.set(x, y, d).applyMatrix4(r.m);
    return [r.x + v.x, r.y + v.y, r.d + v.z];
  }
  // One polygon (convex, counter-clockwise seen from outside), flat shaded.
  poly(k, pts, o = {}) {
    const g = this.bucket(k), base = g.p.length / 3, s = (SIZE[k] || 4) / this.uvk;
    const w = pts.map(p => this.map(p[0], p[1], p[2], new THREE.Vector3()));
    n3.crossVectors(a3.subVectors(w[1], w[0]), b3.subVectors(w[2], w[0]));
    if (n3.lengthSq() < 1e-12 && w[3]) n3.crossVectors(a3.subVectors(w[2], w[0]), b3.subVectors(w[3], w[0]));
    n3.normalize();
    const f = pts.map(p => this.flat(p[0], p[1], p[2]));
    // Box projection from the face's own orientation in hull space.
    const e1 = f[1].map((q, i) => q - f[0][i]), e2 = f.at(-1).map((q, i) => q - f[0][i]);
    const hn = [Math.abs(e1[1] * e2[2] - e1[2] * e2[1]), Math.abs(e1[2] * e2[0] - e1[0] * e2[2]), Math.abs(e1[0] * e2[1] - e1[1] * e2[0])];
    const ax = hn[2] >= hn[0] && hn[2] >= hn[1] ? 2 : hn[1] >= hn[0] ? 1 : 0;
    const tint = this.tint * (o.tint ?? 1), h = o.hue || this.hue || [1, 1, 1];
    pts.forEach((p, i) => {
      const q = f[i], t = tint * (o.shade ? o.shade[i] : 1);
      g.p.push(w[i].x, w[i].y, w[i].z); const nn = o.normals ? o.normals[i] : n3; g.n.push(nn.x, nn.y, nn.z);
      if (o.uv) g.u.push(o.uv[i][0], o.uv[i][1]);
      else g.u.push((ax === 0 ? q[2] : q[0]) / s + (o.du || 0), (ax === 1 ? -q[2] : q[1]) / s + (o.dv || 0));
      g.c.push(h[0] * t, h[1] * t, h[2] * t);
    });
    for (let i = 1; i < pts.length - 1; i++) g.i.push(base, base + i, base + i + 1);
    return this;
  }
  // Smooth-shaded grid of points [row][col] -> [x, y, d].
  grid(k, rows, o = {}) {
    const g = this.bucket(k), base = g.p.length / 3, s = (SIZE[k] || 4) / this.uvk, R = rows.length, C = rows[0].length;
    const w = rows.map(r => r.map(p => this.map(p[0], p[1], p[2], new THREE.Vector3())));
    const h = o.hue || this.hue || [1, 1, 1];
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
      const l = w[r][o.wrap ? (c ? c - 1 : C - 2) : Math.max(0, c - 1)], q = w[r][o.wrap ? (c < C - 1 ? c + 1 : 1) : Math.min(C - 1, c + 1)];
      const d = w[Math.max(0, r - 1)][c], u = w[Math.min(R - 1, r + 1)][c];
      n3.crossVectors(a3.subVectors(q, l), b3.subVectors(u, d));
      if (n3.lengthSq() < 1e-9) { // a pole: take it from the next ring over
        const rr = r > 0 ? r - 1 : r + 1, s2 = r > 0 ? 1 : -1;
        n3.crossVectors(a3.subVectors(w[rr][(c + 1) % (C - 1)], w[rr][c % (C - 1)]), b3.subVectors(w[r][c], w[rr][c]).multiplyScalar(s2));
        if (n3.lengthSq() < 1e-12) n3.set(0, 0, 1);
      }
      n3.normalize();
      if (o.flip) n3.negate();
      const p = w[r][c], f = this.flat(...rows[r][c]);
      g.p.push(p.x, p.y, p.z); g.n.push(n3.x, n3.y, n3.z);
      if (o.uv) { const q2 = o.uv(r, c, f); g.u.push(q2[0], q2[1]); } else g.u.push(f[0] / s + (o.du || 0), f[1] / s + (o.dv || 0));
      const t = this.tint * (o.shade ? o.shade(r, c) : 1); g.c.push(h[0] * t, h[1] * t, h[2] * t);
    }
    for (let r = 0; r < R - 1; r++) for (let c = 0; c < C - 1; c++) {
      const i = base + r * C + c;
      if (o.flip) g.i.push(i, i + C, i + 1, i + 1, i + C, i + C + 1); else g.i.push(i, i + 1, i + C, i + 1, i + C + 1, i + C);
    }
    return this;
  }
  // Box with chamfered front edges. No back face: nobody sees it.
  box(k, x0, y0, d0, x1, y1, d1, b = .08, o = {}) {
    const X0 = x0 + b, X1 = x1 - b, Y0 = y0 + b, Y1 = y1 - b, D = d1 - b, hi = { ...o, tint: (o.tint ?? 1) * 1.45 }, lo = { ...o, tint: (o.tint ?? 1) * .5 };
    const kt = o.top || k, ks = o.side || k;
    this.poly(k, [[X0, Y0, d1], [X1, Y0, d1], [X1, Y1, d1], [X0, Y1, d1]], o);
    this.poly(k, [[X0, Y1, d1], [X1, Y1, d1], [x1, y1, D], [x0, y1, D]], hi);
    this.poly(k, [[x0, y0, D], [x1, y0, D], [X1, Y0, d1], [X0, Y0, d1]], lo);
    this.poly(k, [[x0, y0, D], [X0, Y0, d1], [X0, Y1, d1], [x0, y1, D]], hi);
    this.poly(k, [[X1, Y0, d1], [x1, y0, D], [x1, y1, D], [X1, Y1, d1]], o);
    this.poly(kt, [[x0, y1, D], [x1, y1, D], [x1, y1, d0], [x0, y1, d0]], { ...o, tint: (o.tint ?? 1) * 1.1 });
    this.poly(ks, [[x0, y0, d0], [x1, y0, d0], [x1, y0, D], [x0, y0, D]], lo);
    this.poly(ks, [[x0, y0, d0], [x0, y0, D], [x0, y1, D], [x0, y1, d0]], { ...o, shade: [.45, 1, 1, .45] });
    this.poly(ks, [[x1, y0, D], [x1, y0, d0], [x1, y1, d0], [x1, y1, D]], { ...o, shade: [1, .45, .45, 1] });
    return this;
  }
  // Convex plate: outline [[x, y]...] counter-clockwise, chamfered toward us.
  // lift(x, y) bends it: returns extra depth, which curves big shells.
  plate(k, pts, d0, d1, b = .16, o = {}) {
    const n = pts.length, inner = [], L = o.lift || (() => 0);
    for (let i = 0; i < n; i++) {
      const p = pts[(i + n - 1) % n], q = pts[i], r = pts[(i + 1) % n];
      let ax = q[0] - p[0], ay = q[1] - p[1], bx = r[0] - q[0], by = r[1] - q[1];
      const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by); ax /= la; ay /= la; bx /= lb; by /= lb;
      const mx = -(ay + by), my = ax + bx, c = 1 + ax * bx + ay * by;
      inner.push([q[0] + mx * b / c, q[1] + my * b / c]);
    }
    const P = (q, d) => [q[0], q[1], d + L(q[0], q[1])];
    if (o.lift) this.fanCurved(k, inner, d1, L, o.fan ? { ...o, shade: o.fan } : o);   // fan(row): how bright, from the foot (0) to the top (4)
    else this.poly(k, inner.map(q => P(q, d1)), o);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ex = pts[j][0] - pts[i][0], ey = pts[j][1] - pts[i][1], l = Math.hypot(ex, ey);
      const up = -ex / l, lf = ey / l; // outward normal is (ey, -ex)
      const t = (o.tint ?? 1) * (up > 0 ? 0 : 0) + (o.tint ?? 1) * (1 + (-ex / l) * -.0 + (ex < 0 ? .7 : ex > 0 ? -.45 : 0) * Math.abs(ex / l) + (lf < 0 ? .25 : -.1) * Math.abs(ey / l));
      this.poly(k, [P(pts[i], d1 - b * .9), P(pts[j], d1 - b * .9), P(inner[j], d1), P(inner[i], d1)], { ...o, tint: t });
      if (!o.thin) this.poly(o.side || k, [P(pts[i], d0), P(pts[j], d0), P(pts[j], d1 - b * .9), P(pts[i], d1 - b * .9)], { ...o, shade: [.35, .35, 1, 1], tint: (o.tint ?? 1) * .75 });
    }
    return this;
  }
  fanCurved(k, pts, d, L, o) {
    // Slice the outline into vertical strips so the shell can curve.
    const xs = pts.map(p => p[0]), lo = Math.min(...xs), hi = Math.max(...xs), N = o.strips || 6;
    const cut = x => {
      let a = Infinity, b = -Infinity;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i], q = pts[(i + 1) % pts.length];
        if ((p[0] <= x && q[0] >= x) || (q[0] <= x && p[0] >= x)) {
          const t = Math.abs(q[0] - p[0]) < 1e-6 ? 0 : (x - p[0]) / (q[0] - p[0]), y = p[1] + (q[1] - p[1]) * t;
          a = Math.min(a, y); b = Math.max(b, y);
          if (Math.abs(q[0] - p[0]) < 1e-6) { a = Math.min(a, q[1]); b = Math.max(b, q[1]); }
        }
      }
      return [a, b];
    };
    const stops = [...new Set([...Array.from({ length: N + 1 }, (_, i) => lo + (hi - lo) * i / N), ...xs])].sort((a, b) => a - b).filter((x, i, l) => !i || x - l[i - 1] > .02);
    const rows = 4, grid = Array.from({ length: rows + 1 }, () => []);
    for (const x of stops) { const [a, b] = cut(Math.min(hi - 1e-4, Math.max(lo + 1e-4, x))); for (let r = 0; r <= rows; r++) { const y = a + (b - a) * r / rows; grid[r].push([x, y, d + L(x, y)]); } }
    this.grid(k, grid, o);
  }
  // Spin a profile [[radius, depth]...] about the view axis (default), or stand
  // it up along y with axis 'y', or lay it along x with axis 'x'.
  lathe(k, prof, seg = 16, o = {}) {
    const ax = o.axis || 'd', rows = prof.map(([r, z]) => Array.from({ length: seg + 1 }, (_, i) => {
      const t = i / seg * Math.PI * 2, c = Math.cos(t) * r, s = Math.sin(t) * r;
      return ax === 'd' ? [c, s, z] : ax === 'y' ? [c, z, -s] : [z, c, s];
    }));
    const len = prof.reduce((a, q, i) => { a.push(i ? a[i - 1] + Math.hypot(q[0] - prof[i - 1][0], q[1] - prof[i - 1][1]) : 0); return a; }, []);
    const s = (SIZE[k] || 3) / this.uvk, R = Math.max(...prof.map(q => q[0]));
    return this.grid(k, rows, { ...o, wrap: true, uv: (r, c) => [c / seg * Math.max(1, Math.round(R * 6.28 / s)), len[r] / s], shade: o.shade });
  }
  tube(k, pts, r, seg = 8, o = {}) {
    const P = pts.map(p => new THREE.Vector3(...p)), rows = [], up = new THREE.Vector3(0, 0, 1);
    let len = 0; const L = [];
    for (let i = 0; i < P.length; i++) {
      const t = new THREE.Vector3().subVectors(P[Math.min(P.length - 1, i + 1)], P[Math.max(0, i - 1)]).normalize();
      const u = Math.abs(t.dot(up)) > .95 ? new THREE.Vector3(1, 0, 0) : up, s = new THREE.Vector3().crossVectors(t, u).normalize(), q = new THREE.Vector3().crossVectors(s, t);
      if (i) len += P[i].distanceTo(P[i - 1]); L.push(len);
      const rr = typeof r === 'function' ? r(i / (P.length - 1)) : r;
      rows.push(Array.from({ length: seg + 1 }, (_, j) => { const a = j / seg * Math.PI * 2, c = Math.cos(a) * rr, d = Math.sin(a) * rr; return [P[i].x + s.x * c + q.x * d, P[i].y + s.y * c + q.y * d, P[i].z + s.z * c + q.z * d]; }));
    }
    const sz = (SIZE[k] || 3) / this.uvk;
    if (o.cap !== false && P[0].distanceTo(P.at(-1)) > .01) for (const [row, back] of [[rows[0], 0], [rows.at(-1), 1]]) { // closed ends: nobody should look into a pipe
      if (Math.hypot(row[0][0] - row[seg >> 1][0], row[0][1] - row[seg >> 1][1], row[0][2] - row[seg >> 1][2]) < .11) continue; const c = row.slice(0, seg); this.poly(k, back ? c.reverse() : c, { tint: .8, hue: o.hue });   // a tube is drawn without its tint, so its end is too
    }
    return this.grid(k, rows, { ...o, wrap: true, flip: !o.flip, uv: (i, j) => [j / seg * .8, L[i] / sz] });
  }
  // The Meridian's mark: a wheel with a three-bladed hub.
  hub(k, R, o = {}) {
    const m = o.dark || 'plate_dark', t = o.depth ?? R * .16;
    this.lathe(k, [[R, -t], [R, t * .55], [R * .95, t], [R * .78, t], [R * .74, t * .5], [R * .72, -t * .4]], 28);
    this.lathe(m, [[0, -t * .3], [R * .73, -t * .3]].reverse(), 20, { flip: false });
    this.lathe('bronze', [[0, t * .95], [R * .17, t * .95], [R * .22, t * .7], [R * .22, -t * .3]].reverse(), 14);
    for (let i = 0; i < 3; i++) {
      const a = Math.PI / 2 + i * Math.PI * 2 / 3, c = Math.cos(a), s = Math.sin(a), q = (r, w) => [c * r - s * w, s * r + c * w];
      this.plate(k, [q(R * .1, -R * .14), q(R * .62, -R * .17), q(R * .72, -R * .08), q(R * .72, R * .08), q(R * .62, R * .17), q(R * .1, R * .14)], -t * .2, t * .62, R * .045);
    }
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; this.bolt(Math.cos(a) * R * .865, Math.sin(a) * R * .865, t, R * .035); }
    return this;
  }
  bolt(x, y, d, r = .06) {
    const p = Array.from({ length: 6 }, (_, i) => [x + Math.cos(i * 1.047) * r, y + Math.sin(i * 1.047) * r]);
    return this.plate('bronze', p, d, d + r * .8, r * .3, { thin: true });
  }
  lamp(x, y, d, w, h, rgb, power = 4) { return this.poly('glow', [[x - w / 2, y - h / 2, d], [x + w / 2, y - h / 2, d], [x + w / 2, y + h / 2, d], [x - w / 2, y + h / 2, d]], { hue: rgb.map(c => c * power) }); }

  build(materials, o = {}) {
    const group = new THREE.Group();
    for (const k in this.g) {
      const g = this.g[k]; if (!g.i.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(g.n, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.u, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(g.c, 3));
      geo.setIndex(g.i);
      const m = new THREE.Mesh(geo, materials.get(k));
      m.castShadow = k !== 'glow' && o.cast !== false; m.receiveShadow = k !== 'glow';
      group.add(m);
    }
    return group;
  }
}
export const WARM = [1, .62, .26], CYAN = [.3, .9, 1], ACID = [.62, 1, .14], PINK = [1, .16, .6], RED = [1, .12, .06];
