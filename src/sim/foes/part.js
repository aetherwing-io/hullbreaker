// A hittable piece of something bigger. The owner moves it. Damage is passed to
// the owner through o.onHit; o.shape(x0, y0, x1, y1, r) -> {x, y} | null
// overrides the plain box. part.weak marks a glowing weak point.
export const part = {
  hp: 1e9, w: 1, h: 1, points: 0, heat: 0, touch: 1, adapts: false,
  init(run, f) { f.part = true; f.keep = true; f.jolt = false; },
  step() {},
};
