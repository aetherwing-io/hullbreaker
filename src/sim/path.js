// The line around the titan's body. The game is played in (x, y): x is distance
// along this line, y is up. The line itself bends in 3D: each face is flat, and
// each corner is two half-turns a short bevel apart, so it reads as a chamfered
// edge on a machine. Positive turns go around the outside of a limb (the next
// face recedes). Negative turns are inside corners (the next face comes at you).
export const BEVEL = 1.5;

export class Path {
  constructor(faces) {
    this.faces = [];
    this.corners = [];
    this.bends = [];
    this.spans = [{ x: 0, px: 0, pz: 0, th: 0, c: 1, s: 0 }];
    let x = 0;
    faces.forEach((f, i) => {
      const face = { i, x0: x, x1: x + f.w, w: f.w, y: f.y || 0, name: f.name, inside: !!f.inside };
      this.faces.push(face);
      x += f.w;
      if (f.turn && i < faces.length - 1) {
        const a = f.turn * Math.PI / 180;
        this.corners.push({ i, x, a });
        for (const bx of [x - BEVEL, x + BEVEL]) {
          const q = this.spans.at(-1), d = bx - q.x, th = q.th + a / 2;
          this.spans.push({ x: bx, px: q.px + d * q.c, pz: q.pz - d * q.s, th, c: Math.cos(th), s: Math.sin(th) });
          this.bends.push({ x: bx, a: a / 2 });
        }
      }
    });
    this.length = x;
  }
  span(x) {
    const S = this.spans;
    let lo = 0, hi = S.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (S[m].x <= x) lo = m; else hi = m - 1; }
    return S[lo];
  }
  heading(x) { return this.span(x).th; }
  // World position of (x, y) pushed d units out from the play plane.
  at(x, y, d, out) {
    const q = this.span(x), e = x - q.x;
    out.x = q.px + e * q.c + d * q.s;
    out.y = y;
    out.z = q.pz - e * q.s + d * q.c;
    return out;
  }
  // Same, but depth is mitred at a bend so swept geometry stays watertight.
  mitre(x, y, d, out) {
    for (const b of this.bends) {
      if (Math.abs(b.x - x) < 1e-4) {
        const q = this.span(x), th = q.th - b.a / 2, k = d / Math.cos(b.a / 2);
        out.x = q.px + Math.sin(th) * k; out.y = y; out.z = q.pz + Math.cos(th) * k;
        return out;
      }
    }
    return this.at(x, y, d, out);
  }
  face(x) {
    for (const f of this.faces) if (x < f.x1) return f;
    return this.faces.at(-1);
  }
  // The heading the camera should hold on a face (between its bends).
  faceHeading(i) {
    const f = this.faces[i];
    return this.heading((f.x0 + f.x1) / 2);
  }
  // First bend strictly between two points, or null. Shots and sight stop there.
  bendBetween(a, b) {
    if (a <= b) { for (const q of this.bends) if (q.x > a && q.x <= b) return q; }
    else for (let i = this.bends.length - 1; i >= 0; i--) if (this.bends[i].x < a && this.bends[i].x >= b) return this.bends[i];
    return null;
  }
}
