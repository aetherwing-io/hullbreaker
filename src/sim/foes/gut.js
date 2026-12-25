// What the gut does to everything loose in it. The level keeps the acid (one surface to
// a face) and the beat; the creatures that live there ask here.
export function acidAt(run, x) { const L = run.level; return L.acid ? L.acid(run, x) : L.pools?.length ? L.pools[run.path.face(x).i]?.y ?? -Infinity : run.tide ? run.tide.y : -Infinity; }
// How hard this hiccup throws, once for each creature and each hiccup.
export function hiccup(run, f) { const t = run.level.hicAt; if (!t || t === f.hicT) return 0; const fresh = run.time - t < .1; f.hicT = t; return fresh ? 8.6 : 0; }
// The first hiccup of a climb is the only one people look at. Nobody attacks around it.
export function calm(run) { const L = run.level; return !L.hics ? L.due - run.time < 2.2 : L.hics === 1 && run.time - L.hicAt < .9; }
// Something fell in. The shoal comes for it.
export function plop(run, x, big = 1) { (run.plops ||= []).push({ x, t: run.time }); if (run.plops.length > 8) run.plops.shift(); run.emit('plop', { x, y: acidAt(run, x), big }); }
