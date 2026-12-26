import { above } from '../sim/foes/settle.js';

// Who lives in CHILLS. The ground is in chills.js; this only fills it.
// The rule of the house: meet it once alone, then with the weather, then in company.
// And up here: few. People stop to look at this place, and should be let. Never more
// than ROOM around you, and whoever you've left behind stays behind.
//   forearm   nobody: the first swing is yours
//   armpit    a hound in ice: what a casket is. Nobody else.
//   hollow    the first white cell, alone on open snow; a sniper whose feet have frozen to an ice floe
//   elbow     the same snow, walls either side; at the top somebody in ice, and the sky
//   upper arm the first kite, alone, on an arm you know by now; two hounds. And from the
//             great joint on nobody, as far as the first pillar: that's the view.
//   overhang  a doorman under a pillar that hasn't come down yet; the sniper's cousin, floe and all
//   crevasse  a little company in the middle, and none from the second bridge on: that's where the vent is
//   the sheet something frozen at the far end, and you arrive at speed
//   the dome  one more kite, one more doorman, and nobody on the last deck: that's the hands' doorstep
const AREAS = { forearm: 0, armpit: 0, hollow: 14, elbow: 50, upper: 78, overhang: 96, crevasse: 133.4, sheet: 0, dome: 0 };   // in the order they come, and how high each one's entrance is in the numbers below
const FLY = ['kite', 'phage', 'ywing', 'carrier', 'iris', 'killer'];
const ROOM = 4, GUESTS = { hollow: 2, elbow: 1 }, GAP = 18;   // who may drop in by chance, how many in one place, and how long between two
const about = r => r.foes.filter(f => !f.dead && !f.part && f.k !== 'part' && f.k !== 'pod' && f.shy !== true && !f.asleep && Math.abs(f.x - r.p.x) < 18 && Math.abs(f.y - r.p.y) < 11);
// Out of the picture and behind you, or below: left there. (Whoever lives further on has
// been put there long ago, see settle.js, and is still waiting for you.)
const leave = (r, all) => { for (const f of r.foes) if (!f.dead && !f.part && f.k !== 'part' && f.k !== 'killer' && (all || !f.asleep && f.k !== 'casket' && !f.hidden) && (f.x < r.p.x - 19 || f.y < r.p.y - 12)) f.dead = f.lost = true; };
export function fill(L) {
  L.framed = true;   // nobody shoots from outside the picture (sim/foes/frame.js)
  L.seen = .35;      // the one eye up here, over the crevasse: with the slower clock it stayed shut in two climbs out of three
  // Whoever walks is put on the nearest floor and every place keeps its own heights, so
  // the ground can still move. "adrift" is whoever found no floor.
  const adrift = L.adrift = [], solid = o => !(o.frost || o.sheet || o.pillar !== undefined || o.ice), top = (o, x) => L.blocks.includes(o) ? o.y1 : o.y0 + (o.y1 - o.y0) * (x - o.x0) / (o.x1 - o.x0) + Math.max(0, o.mv?.y || 0);   // a floor that moves counts at its highest
  const near = (x, y) => { let b = null; for (const o of [...L.floors, ...L.blocks]) if (x >= o.x0 && x <= o.x1 && solid(o)) { const h = top(o, x); if (b === null || Math.abs(h - y) < Math.abs(b - y)) b = h; } return b; };
  const put = (k, x, y) => { if (FLY.includes(k)) return y; const h = near(x, y); if (h === null || Math.abs(h - y) > 3) { adrift.push([k, x, y, h]); return y + .4; } return h + .4; };
  const F = {}; let x = 0;
  Object.keys(AREAS).forEach((name, i) => {
    const x0 = x, w = L.faces[i].w, P = L.floors.filter(o => o.look === 'snow' && o.x0 <= x0 + 4 && o.x1 >= x0 + 4), up = name === 'forearm' ? 0 : Math.min(...P.map(o => o.y0)) - AREAS[name]; x += w;
    F[name] = { x0, up, wave(b, foes, o = {}) { L.waves.push({ box: [x0 + b[0], b[1] + up, x0 + b[2], b[3] + up], foes: foes.map(([k, fx, y, q]) => [k, x0 + fx, q?.floe ? y + up + .4 : put(k, x0 + fx, y + up), q]), do(r) { leave(r); const n = Math.max(1, ROOM - about(r).length); let i = 0; this.foes = this.foes.filter(([k, , , q]) => k === 'casket' || q?.asleep || i++ < n); }, ...o }); return this; } };
  });

  F.armpit.wave([36, 0, 52, 24], [['casket', 55, 14, { holds: 'hound', home: 2 }]]);

  F.hollow.wave([2, 12, 16, 24], [['whitecell', 25, 14]])
    .wave([26, 12, 47, 20], [['phage', 26.2, 23.4, { floe: 1, frozen: 1, home: 1 }], ['hound', 45, 14, { wait: 3 }]])   // it aims at you from a floor of ice, and its feet have frozen to it. Wait for the shiver.
    .wave([10, 24, 30, 32], [['mast', 23, 35.4, { post: 1 }], ['ywing', 14, 42, { wait: 2.4 }]])
    .wave([28, 36, 48, 44], [['casket', 53, 40, { holds: 'phage' }]]);

  F.elbow.wave([3, 48, 13, 56], [['whitecell', 21, 50]])
    .wave([15, 48, 27, 56], [['bulwark', 37.4, 50, { asleep: 1 }]])
    .wave([28, 58, 45, 68], [['mast', 22, 64.6, { post: 1 }]])
    .wave([4, 63, 26, 74], [['ywing', 14, 84], ['casket', 51, 78, { holds: 'mast' }]]);

  F.upper.wave([9, 74, 24, 88], [['kite', 47, 90]])
    .wave([28, 78, 46, 92], [['hound', 59.4, 90.2, { home: 1, near: 1 }], ['hound', 56, 89, { home: 1, near: 1 }]])
    .wave([67, 84, 88, 112], [], { do: r => leave(r, true) });

  F.overhang.wave([-1, 95, 8, 104], [['bulwark', 16.2, 96, { asleep: 1, safe: 1 }]])
    .wave([14, 102, 24, 114], [['whitecell', 30, 107.6], ['whitecell', 35, 107.6]])
    .wave([17, 117, 31, 126], [['phage', 33.5, 129.4, { floe: 1, frozen: 1, home: 1 }]])
    .wave([44, 131, 57, 142], [], { do: r => leave(r, true) });

  // It stands where the ice comes down. After that nobody else: you should hear the wind stop.
  F.crevasse.wave([22, 131, 34, 142], [['hound', 45, 133.4, { home: 1 }]])
    .wave([32, 143, 47, 158], [], { do: r => leave(r, true) });
  // He has been sitting there since long before you could see him. Or, if you start again
  // from the checkpoint next to him, since before the picture came up.
  const him = [['killer', L.vent.x - 1.5, L.vent.y + .1, { mode: 'truce', vent: L.vent.x }]], once = { do(r) { if (r.foes.some(f => f.k === 'killer' && !f.dead)) this.foes = []; } };
  L.waves.push({ box: [F.crevasse.x0 + 14, L.vent.y - 34, L.vent.x0, L.vent.y - 16.5], foes: him, ...once }, { box: [L.vent.x0 - 26, L.vent.y - 8, L.vent.x0 - 4, L.vent.y + 8], foes: him, ...once });

  // Wherever the ride ends (chills.js says): the sheet comes in over the first fifteen
  // metres of the deck and through whoever stands there, and the crash should have its
  // moment. So nobody, only somebody in ice, well past where you land.
  const D = L.sheet.deck ?? 79, Y = L.sheet.y - (L.sheet.drop ?? 17.4) - F.sheet.up;
  F.sheet.wave([D - 21, Y - 6, D + 5, Y + 26], [['casket', D + 34, Y, { holds: 'bulwark' }]]);

  F.dome.wave([4, -2, 20, 10], [['kite', 30, 9], ['whitecell', 29.4, 3.4]])
    .wave([26, 2, 41, 14], [['bulwark', 46, 8.4], ['ywing', 40, 18, { wait: 1.2 }]]);

  // Past the last deck it's you and the hands. Whoever is still after you stays outside.
  const door = L.faces.slice(0, 9).reduce((n, f) => n + f.w, 0);
  L.waves.push({ box: [door - 3, -1e3, door + 10, 1e3], foes: [], do: r => { for (const f of [...r.foes]) if (!f.dead && !f.part && f.k !== 'part') { if (r.dist(f) > 14) f.dead = f.lost = true; else r.slay(f); } } });

  // Somebody may drop in now and then, if you're alone and it's been a while. The better
  // you play the more often the director asks (heat); up here the answer stays the same.
  const names = Object.keys(AREAS); L.ambient = { every: 6, spawn(run) {
    const p = run.p, i = run.path.face(p.x).i, at = names[i], G = run.guests ||= { t: 0 }; if (!GUESTS[at] || (G[at] || 0) >= GUESTS[at] || run.time - G.t < GAP || about(run).length > 1) return;
    if (at === 'elbow' && p.y > F.elbow.up + 76) return;
    const x = p.x + run.rng.sign() * 11, y = p.y + 8, g = !run.path.bendBetween(p.x, x) && run.T.ground(x, y), firm = g && g.y > p.y - 5, top = above(run, x, g ? g.y : y); if (top === null) return;   // in over the top edge, or not at all
    const l = ['mast', 'hound', 'phage'].filter(k => k !== run.visitor && (firm || k === 'phage')); if (!l.length) return;
    G.t = run.time; G[at] = (G[at] || 0) + 1; run.addFoe(run.visitor = run.rng.pick(l), x, top + 3);
  } };
}
