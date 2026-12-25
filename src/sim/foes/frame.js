// Is (x, y) in the picture? The simulation never sees the screen, so this goes by what the
// camera does (view/camera.js): its middle a sixth of a picture above RIG's feet. Between a
// wide screen and an iPad, and a little inside the edge.
// Only where the level says framed (CHILLS so far): it takes a quarter of the eyes' and
// phages' shots out of the older ones, and those were tuned with them.
// Whoever shoots from afar asks this first: nobody is hit by somebody he couldn't have seen.
export function framed(run, x, y, m = .5) {
  if (!run.level.framed) return true;
  const p = run.p, H = run.level.view ?? 17; return Math.abs(y - p.y - H * .17) < H * .5 - m && Math.abs(x - p.x) < H * .78 - m;
}
