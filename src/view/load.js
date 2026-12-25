// Load view modules one by one so a broken one costs only itself: the game
// still starts, that piece is missing, and the console says why.
export async function each(paths) {
  await Promise.all(paths.map(p => import(p).catch(e => console.error('could not load', p, e.message))));
}

// Run a piece of drawing code. If it throws, say so once and carry on without it:
// one bad model must never stop the frame.
const said = new Set();
export function guard(name, fn) {
  try { return fn(); } catch (e) { if (!said.has(name)) { said.add(name); console.error('view:', name, e.message, (e.stack || '').split('\n')[1]?.trim()); } return null; }
}
