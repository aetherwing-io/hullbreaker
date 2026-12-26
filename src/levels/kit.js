// Levels are built face by face, bottom to top. Coordinates passed to a face are
// local to it across (0 = its left edge) and absolute in height.
// The thin edge of light on everything that lives, where the ground is as dark as they are (view/foes/edge.js).
// Yellow-green, theirs: a white one is RIG's.
export const RIM = [.5, .74, .2];
export class Level {
  constructor(id, o = {}) {
    Object.assign(this, { id, faces: [], floors: [], blocks: [], rungs: [], bars: [], waves: [], points: [], items: [], lines: [], props: [], winds: [], locks: [], gait: 8.5, theme: 'leg' }, o);
    this.x = 0;
  }
  face(w, turn = 0, o = {}) {
    const f = new Face(this, this.x, w, this.faces.length);
    this.faces.push({ w, turn, ...o });
    this.x += w;
    return f;
  }
}
class Face {
  constructor(L, x0, w, i) { this.L = L; this.x0 = x0; this.w = w; this.i = i; }
  X(x) { return this.x0 + x; }
  // A ledge you can jump up through. y1 makes it a ramp. look: rib, girder, pipe, plate, grate
  ledge(x0, x1, y0, y1 = y0, o = {}) { const f = { x0: this.X(x0), x1: this.X(x1), y0, y1, look: 'girder', ...o }; this.L.floors.push(f); return this; }
  // A solid box from (x0, y0) to (x1, y1). look: armor, duct, piston, door, crate
  block(x0, y0, x1, y1, o = {}) { const b = { x0: this.X(x0), y0, x1: this.X(x1), y1, look: 'armor', ...o }; this.L.blocks.push(b); return this; }
  // A gate from y0 (the deck) to y1, opened by shooting the cell in it until it is what's wanted (sim/lock.js).
  // Nobody climbs it, so y1 has to be out of reach.
  lock(x, y0, y1, o = {}) { const lock = this.L.locks.length; this.L.locks.push({ el: 'A', want: 'B', ...o, x: this.X(x), y: y0 + 1.45, y0, y1 }); return this.block(x - .45, y0, x + .45, y1, { look: 'gate', slick: true, hp: 1000, lock }); }
  rungs(x0, y0, x1, y1, o = {}) { this.L.rungs.push({ x0: this.X(x0), y0, x1: this.X(x1), y1, look: 'ladder', ...o }); return this; }
  bar(x0, x1, y, o = {}) { this.L.bars.push({ x0: this.X(x0), x1: this.X(x1), y, ...o }); return this; }
  point(x, y) { this.L.points.push({ x: this.X(x), y }); return this; }
  item(x, y, el, o = {}) { this.L.items.push({ x: this.X(x), y, el, ...o }); return this; }
  // foes: [kind, x, y, opts]. box: [x0, y0, x1, y1], entered by RIG.
  wave(box, foes, o = {}) {
    this.L.waves.push({ box: [this.X(box[0]), box[1], this.X(box[2]), box[3]], foes: foes.map(([k, x, y, q]) => [k, this.X(x), y, q]), ...o });
    return this;
  }
  say(box, id, o = {}) { this.L.lines.push({ box: [this.X(box[0]), box[1], this.X(box[2]), box[3]], id, ...o }); return this; }
  // Moving air: x, y in m/s^2; { breath: true } follows the lungs. See titan.js.
  wind(box, x, y, o = {}) { this.L.winds.push({ box: [this.X(box[0]), box[1], this.X(box[2]), box[3]], x, y, ...o }); return this; }
  prop(k, x, y, o = {}) { this.L.props.push({ k, x: this.X(x), y, ...o }); return this; }
}

// A floor that stops at a corner with nothing in reach looks like the way on until
// you are in the air. Those ends get a railing: too low to stop a jump, high enough
// to stop a run, and always the same, so it comes to mean "not this way".
export function rails(L) {
  const F = L.floors.filter(f => !f.mv && f.look !== 'none'), at = (f, x) => f.y0 + (f.y1 - f.y0) * (x - f.x0) / (f.x1 - f.x0 || 1), done = new Set(); let c = 0;
  for (const face of L.faces.slice(0, -1)) { c += face.w;
    for (const f of F) { if (f.x0 > c - 1.5 || f.x1 < c - 2.8 || f.loose || f.hp) continue;
      let g = f, x = f.x1; for (;;) { const y = at(g, x), n = F.find(q => q !== g && q.x0 <= x + .1 && q.x1 > x + .1 && Math.abs(at(q, Math.max(q.x0, x)) - y) < .5); if (!n) break; g = n; x = n.x1; }
      const y = at(g, x), id = x.toFixed(1) + ',' + y.toFixed(1); if (x > c + 5 || g.loose || g.hp || done.has(id)) continue; done.add(id);
      const near = (x0, x1, lo, hi) => x1 > x - 1 && x0 < x + 6.5 && hi > y - 6 && lo < y + 5.4;   // in reach of a double jump
      if (L.floors.some(q => q !== g && q.x0 > x - 1 && near(q.x0, q.x1, Math.min(at(q, q.x0), q.y1), Math.max(q.y0, q.y1)))) continue;
      if (L.blocks.some(b => b.x0 > x - 1 && near(b.x0, b.x1, b.y0, b.y1))) continue;
      if ((L.bars || []).some(b => near(b.x0, b.x1, b.y - 2.5, b.y)) || (L.rungs || []).some(r => near(r.x0, r.x1, r.y0, r.y1))) continue;
      L.blocks.push({ x0: x - .5, y0: y, x1: x - .2, y1: y + 1.1, look: 'rail', slick: true });
    } }
  return L;
}
