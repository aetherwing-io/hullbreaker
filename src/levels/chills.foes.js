// Who lives in CHILLS. The ground is in chills.js; this only fills it.
// The rule of the house: meet it once alone, then with the weather, then in company.
//   forearm   nobody: the first swing is yours
//   armpit    a hound in ice: what a casket is. Nobody else.
//   hollow    the first white cell, alone on open snow
//   elbow     the same snow, walls either side
//   upper arm the first kite, alone, on an arm you know by now; then one with company
//   overhang  a doorman under a pillar that hasn't come down yet
//   crevasse  company on the way up, and none at the top: that's where the vent is
//   the sheet something frozen at the far end, and you arrive at speed
//   the dome  everyone who's left, and nobody on the last deck: that's the hands' doorstep
const AREAS = { forearm: 0, armpit: 0, hollow: 14, elbow: 50, upper: 78, overhang: 96, crevasse: 133.4, sheet: 0, dome: 0 };   // in the order they come, and how high each one's entrance is in the numbers below
const FLY = ['kite', 'phage', 'ywing', 'carrier', 'iris', 'killer'];
export function fill(L) {
  // Whoever walks is put on the nearest floor and every place keeps its own heights, so
  // the ground can still move. "adrift" is whoever found no floor.
  const adrift = L.adrift = [], solid = o => !(o.frost || o.sheet || o.pillar !== undefined || o.ice), top = (o, x) => L.blocks.includes(o) ? o.y1 : o.y0 + (o.y1 - o.y0) * (x - o.x0) / (o.x1 - o.x0) + Math.max(0, o.mv?.y || 0);   // a floor that moves counts at its highest
  const near = (x, y) => { let b = null; for (const o of [...L.floors, ...L.blocks]) if (x >= o.x0 && x <= o.x1 && solid(o)) { const h = top(o, x); if (b === null || Math.abs(h - y) < Math.abs(b - y)) b = h; } return b; };
  const put = (k, x, y) => { if (FLY.includes(k)) return y; const h = near(x, y); if (h === null || Math.abs(h - y) > 3) { adrift.push([k, x, y, h]); return y + .4; } return h + .4; };
  const F = {}; let x = 0;
  Object.keys(AREAS).forEach((name, i) => {
    const x0 = x, w = L.faces[i].w, P = L.floors.filter(o => o.look === 'snow' && o.x0 <= x0 + 4 && o.x1 >= x0 + 4), up = name === 'forearm' ? 0 : Math.min(...P.map(o => o.y0)) - AREAS[name]; x += w;
    F[name] = { x0, up, wave(b, foes, o = {}) { L.waves.push({ box: [x0 + b[0], b[1] + up, x0 + b[2], b[3] + up], foes: foes.map(([k, fx, y, q]) => [k, x0 + fx, put(k, x0 + fx, y + up), q]), ...o }); return this; } };
  });

  F.armpit.wave([36, 0, 52, 24], [['casket', 55, 14, { holds: 'hound' }]]);

  F.hollow.wave([2, 12, 16, 24], [['whitecell', 25, 14]])
    .wave([26, 12, 47, 20], [['iris', 47.4, 27], ['hound', 45, 14, { wait: 1.6 }]])
    .wave([10, 24, 40, 32], [['phage', 30, 44, { wait: .5 }], ['platelet', 23, 35.4, { wait: .3 }], ['ywing', 14, 42, { wait: 1.6 }]])
    .wave([18, 34, 48, 44], [['casket', 53, 40, { holds: 'platelet' }]]);

  F.elbow.wave([3, 48, 13, 56], [['whitecell', 21, 50]])
    .wave([15, 48, 27, 56], [['bulwark', 37.4, 50, { asleep: 1 }], ['hound', 43, 50, { wait: .6 }]])
    .wave([28, 58, 45, 68], [['mast', 22, 64.6, { post: 1 }], ['iris', 1, 69], ['phage', 12, 76, { wait: .8 }]])
    .wave([4, 63, 26, 74], [['ywing', 14, 84], ['ywing', 18, 86, { wait: .5 }], ['casket', 51, 78, { holds: 'mast' }]]);

  F.upper.wave([9, 74, 24, 88], [['kite', 37, 88]])
    .wave([28, 78, 46, 92], [['carrier', 58, 97], ['hound', 59.4, 90.2], ['hound', 56, 89, { wait: .5 }]])
    .wave([54, 84, 68, 102], [['kite', 74, 101], ['platelet', 82, 96, { wait: .5 }], ['whitecell', 84.6, 96]]);

  F.overhang.wave([-1, 95, 8, 104], [['bulwark', 16.6, 96, { asleep: 1 }]])
    .wave([14, 102, 24, 114], [['whitecell', 30, 107.6], ['whitecell', 35, 107.6]])
    .wave([36, 106, 44, 122], [['mast', 31.4, 119.4], ['phage', 28, 130, { wait: .6 }], ['ywing', 40, 131, { wait: 1.4 }]]);

  // After the second bridge nobody else: you should hear the wind stop.
  F.crevasse.wave([14, 131, 33, 142], [['whitecell', 38, 133.4], ['hound', 45, 133.4, { wait: .8 }]])
    .wave([32, 138, 47, 150], [['iris', 32.6, 154, { mode: 'beam' }], ['ywing', 24, 156, { wait: .8 }]])
    .wave([4, 148, 14, 156], [['phage', 22, 160, { wait: .4 }]]);
  L.waves.push({ box: [L.vent.x0 - 26, L.vent.y - 8, L.vent.x0 - 4, L.vent.y + 8], foes: [['killer', L.vent.x - 1.5, L.vent.y + .1, { mode: 'truce', vent: L.vent.x }]] });

  const Y = L.sheet.y - 17.4 - F.sheet.up;
  // You come in fast. Let them see you land first.
  F.sheet.wave([58, Y - 6, 84, Y + 26], [['casket', 88, Y, { holds: 'bulwark' }], ['hound', 101, Y, { wait: 2.8 }], ['phage', 94, Y + 11, { wait: 3.6 }]]);

  F.dome.wave([4, -2, 20, 10], [['kite', 23, 7.6], ['whitecell', 29.4, 3.4], ['hound', 24, 3, { wait: .8 }]])
    .wave([26, 2, 41, 14], [['bulwark', 46, 8.4], ['ywing', 40, 18, { wait: .7 }], ['ywing', 43, 20, { wait: 1.2 }]]);

  // Past the last deck it's you and the hands. Whoever is still after you stays outside.
  const door = L.faces.slice(0, 9).reduce((n, f) => n + f.w, 0);
  L.waves.push({ box: [door - 3, -1e3, door + 10, 1e3], foes: [], do: r => { for (const f of [...r.foes]) if (!f.dead && !f.part && f.k !== 'part') { if (r.dist(f) > 14) f.dead = f.lost = true; else r.slay(f); } } });

  // One at a time, and it comes with the wind: off the snow, or out of the sky.
  L.ambient = { every: 8, spawn(run) {
    const p = run.p, i = run.path.face(p.x).i, lx = p.x - run.path.faces[i].x0, at = Object.keys(AREAS)[i];
    if (!at || at === 'forearm' || at === 'armpit' || at === 'crevasse' && p.y > L.vent.y - 12 || at === 'sheet' && lx < 82 || at === 'dome' && lx > 30 || at === 'upper' && lx < 48) return;
    const x = p.x + run.rng.sign() * 11, y = p.y + 8, g = !run.path.bendBetween(p.x, x) && run.T.ground(x, y), firm = g && g.y > p.y - 5;
    const l = ['phage', 'platelet', 'ywing', 'mast', 'hound'].filter(k => k !== run.visitor && (firm || k === 'phage' || k === 'ywing'));
    run.addFoe(run.visitor = run.rng.pick(l), x, y);
  } };
}
