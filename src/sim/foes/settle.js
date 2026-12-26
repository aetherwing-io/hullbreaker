// Nobody appears in the picture out of nothing. Whoever lives somewhere is put there
// while the place is still out of sight, and waits; whoever comes from elsewhere comes in
// over the top edge when RIG enters their wave's box. A level that wants this calls
// settle(run) every step, and the director keeps what's left: bosses, scripts, the Killer.
const LIVES = new Set(['iris', 'carrier']);   // these two live where they are in every level, and hurt nobody until they've been seen
const HOME = new Set(['lodger', 'shoal', 'mast', 'bulwark', 'platelet', 'iris', 'casket', 'whitecell']), GUEST = new Set(['hound', 'phage', 'carrier', 'ywing', 'kite', 'mite']);
// How far from RIG's feet the widest screen can show something, camera lag and all.
// Round a corner you look along the next face, so there it's further.
const SIDE = 27.5, UP = 15.5, DOWN = 14, NEAR = 36, HIGH = 28, ROUND = 40;
const bend = (run, x) => run.path.bendBetween(run.p.x, x) ? ROUND : 0;
export const seen = (run, x, y) => { const p = run.p; return y - p.y < UP && p.y - y < DOWN && Math.abs(x - p.x) < SIDE + bend(run, x); };
// Just over the top edge at x, or null where something solid is in the way.
export function above(run, x, y = run.p.y) {
  const p = run.p, top = p.y + UP; if (Math.abs(x - p.x) > SIDE + bend(run, x)) return top; for (let h = Math.max(y, p.y - DOWN) + 1.5; h < top + 1; h += 1) if (run.T.solid(x, h)) return null; return top;
}
// settle(run, true): only who lives there, the sentries who sleep, crabs with a den, masts on a post, hatches, and carriers, who doze till he comes. Every level gets that much (run.js); the rest come in by enter.js.
// They stay in their wave until they're in place: if it wakes first they come with it, and if somebody calls it off, so are they.
export function settle(run, sleepers) {
  const d = run.director, p = run.p; if (sleepers && d.homes && !d.sleepers) return; if (sleepers) d.sleepers = true;
  if (!d.homes) {
    d.homes = []; d.guests = []; d.far = []; d.safe = [];
    for (const w of d.waves) if (!w.done && !w.boss && w.foes?.length) {
      const stay = q => sleepers ? (LIVES.has(q[0]) || q[3]?.asleep || q[3]?.den || q[3]?.post) && !w.heat : (HOME.has(q[0]) || q[3]?.home) && !q[3]?.fall, come = q => GUEST.has(q[0]) || q[3]?.fall;
      d.homes.push(...w.foes.filter(stay)); if (sleepers) { for (const q of w.foes) if (stay(q)) (d.waveOf ||= new Map()).set(q, w); continue; } const g = w.foes.filter(q => !stay(q) && come(q)); if (g.length) d.guests.push({ box: w.box, foes: g, t: -1 }); w.foes = w.foes.filter(q => !stay(q) && !come(q));
    }
  }
  const first = run.time < .1;   // the picture is still dark
  d.homes = d.homes.filter(q => {
    const [k, x, y, o] = q, w = d.waveOf?.get(q); if (w?.done) return false;
    if (w && k === 'iris' && run.flags.fell?.[x.toFixed(1) + ' ' + y.toFixed(1)]) { w.foes = w.foes.filter(z => z !== q); return false; }   // shot off the wall: it stays off
    if (w && !LIVES.has(k) && Math.hypot(x - p.x, y - p.y) < 7) return true;   // he wakes up right here, at a checkpoint: then they come with their wave, by a door
    if (o?.near && bend(run, x)) return true;   // not before he's round that corner himself
    // home: 2 is there from the start: a wide screen sees a long way round some corners.
    if (!(first && o?.home === 2) && (Math.abs(x - p.x) > NEAR + bend(run, x) || y - p.y > HIGH || p.y - y > DOWN + 8 || seen(run, x, y) && !first)) return true;
    if (w) w.foes = w.foes.filter(z => z !== q); const f = run.addFoe(k, x, y, o); if (f && o?.safe) { f.ghost = true; f.jolt = false; d.safe.push(f); } if (f && !f.keep && Math.abs(x - p.x) > 50) { f.keep = true; d.far.push(f); } return false;   // kept, or it would be dropped as a straggler
  });
  if (d.far.length) d.far = d.far.filter(f => { if (Math.abs(f.x - p.x) > 50) return !f.dead; f.keep = false; return false; });
  // safe: something up there is going to fall on it, and that's only worth it if you're looking.
  if (d.safe.length) d.safe = d.safe.filter(f => { if (Math.abs(f.x - p.x) > 14 || Math.abs(f.y - p.y) > 8) return !f.dead; f.ghost = false; delete f.jolt; f.iced = null; return false; });   // iced: whatever has fallen on it so far didn't count
  for (const w of d.guests) {
    if (w.t < 0) { const b = w.box; if (p.x < b[0] || p.y < b[1] || p.x > b[2] || p.y > b[3]) continue; w.t = run.time; }
    w.foes = w.foes.filter(([k, x, y, o]) => {
      if (run.time - w.t < (o?.wait || 0)) return true; const top = seen(run, x, y) ? above(run, x, y) : y; if (top === null) return true;   // a roof in the way: not while anyone's looking
      run.addFoe(k, x, top, o); return false;
    });
  }
  if (d.guests.some(w => !w.foes.length)) d.guests = d.guests.filter(w => w.foes.length);
}
