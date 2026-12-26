// Is (x, y) in the picture? The simulation never sees the screen, so this goes by what the
// camera does (view/camera.js): its middle a sixth of a picture above RIG's feet. Between a
// wide screen and an iPad, and a little inside the edge.
// Where the level says framed, which is every level but the drafts. ITCH, RASH, FEVER and SEPSIS
// were tuned without it: they also say seen, and take as many hits as before (iris.js).
// Whoever shoots from afar asks this first: nobody is hit by somebody he couldn't have seen.
export function framed(run, x, y, m = .5) {
  if (!run.level.framed) return true;
  const p = run.p, H = run.level.view ?? 17; return Math.abs(y - p.y - H * .17) < H * .5 - m && Math.abs(x - p.x) < H * .78 - m;
}
