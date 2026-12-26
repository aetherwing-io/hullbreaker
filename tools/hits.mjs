// Every gun held for three seconds at every enemy: does anything throw? A gun reads things off what it hits (its armor, its
// plate, whether it's asleep), and one enemy that has them in another shape stops the whole game. Not only the plain ones: every
// way the levels, drafts too, put them there. (After guns' test.)
//   node tools/hits.mjs [--v]
import { Run } from '../src/sim/run.js';
import { FOES } from '../src/sim/registry.js';
import { Level } from '../src/levels/kit.js';
import { LEVELS } from '../src/levels/index.js';
const GUNS = ['R', 'A', 'S', 'B', 'RR', 'AA', 'SS', 'BB', 'RA', 'RS', 'RB', 'AS', 'AB', 'SB'], ways = new Map(), bad = new Map(); let n = 0;
for (const k in FOES) { ways.set(k, [k, {}, 'plain']); ways.set(k + '+', [k, { plate: { x: 1 } }, 'with a plate of its own']); }
for (const id in LEVELS) for (const w of LEVELS[id]().waves) for (const [k, , , o = {}] of w.foes || []) { const key = k + Object.entries(o).map(([a, b]) => a + (typeof b === 'number' ? '' : typeof b === 'object' ? '{}' : b)).sort().join(); if (!ways.has(key)) ways.set(key, [k, o, 'as in ' + id.toUpperCase()]); }
for (const [k, o, as] of ways.values()) for (const g of GUNS) {
  try {
    const L = new Level('hits', { title: 'HITS', theme: 'leg', gait: 0, start: { x: 10, y: 0 } }); L.adapts = false; L.face(70, 0).ledge(-1, 70, 0, 0, { look: 'plate' });
    const run = new Run(L, { cells: [...g], seed: 2 }); run.god = true; for (let i = 0; i < 30; i++) run.step({ x: 0, y: 0 });
    run.addFoe(k, 15, .5, { ...o }); for (let i = 0; i < 360; i++) { run.p.hp = 5; run.step({ x: 0, y: 0, fire: i % 60 < 50, aim: { x: 5, y: .3 } }); run.events.length = 0; } n++;
  } catch (e) { const m = `${k}, ${as}: ${e.message.slice(0, 100)} ${(e.stack.split('\n')[1] || '').replace(/^.*\/(src\/\S+?)\)?$/, '$1')}`; bad.set(m, [...bad.get(m) || [], g]); }
}
if (process.argv.includes('--v')) console.log([...ways.values()].map(([k, , as]) => `${k} ${as}`).join(', '));
for (const [m, g] of bad) console.log(`THROWS ${m} (${g.join(' ')})`); console.log(`${Object.keys(FOES).length} kinds in ${ways.size} ways, ${GUNS.length} guns, ${n} pairs fine`); process.exit(bad.size ? 1 : 0);
