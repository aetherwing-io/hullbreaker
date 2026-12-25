// Balance as a number. Fires every gun for 10 s at a dummy 3, 7 and 14 m away and
// at five spread out in front, and prints damage per second. Then checks the
// rules every gun has to keep.  node tools/guns.mjs [key...]
import { Run, DT } from '../src/sim/run.js';
import { Level } from '../src/levels/kit.js';
import { GUNS } from '../src/sim/guns/index.js';
const KEYS = ['R', 'A', 'S', 'B', 'RR', 'AA', 'SS', 'BB', 'RA', 'RS', 'RB', 'AS', 'AB', 'SB'];
const only = process.argv.slice(2), keys = only.length ? only : KEYS;
// Everyone stands their ground: shoved back, they walk up again.
// How a player works the trigger: hold, except to charge or to throw.
const pull = { AA: t => t % 1.13 < .98, AS: t => t % 4.4 < 4 };

function range(o = {}) {
  const L = new Level('range', { title: 'RANGE', theme: 'leg', gait: 0, start: { x: 10, y: 0 } });
  const f = L.face(60, 60); f.ledge(-1, 60, 0, 0, { look: 'plate' }).bar(5, 15, 11.95);
  if (o.wall) f.block(14, 0, 15, 6);
  if (o.cling) f.block(4, 8, 9.6, 30);
  L.face(40, 0).ledge(-1, 40, 0, 0, { look: 'plate' });
  L.adapts = false;
  const run = new Run(L, { cells: [...o.key], from: o.from }); run.god = true;
  return run;
}
const dummy = (run, x, y, o) => run.addFoe('part', x, y, { hp: 1e9, w: 1.2, h: 1.6, touch: 0, ...o });
function play(run, key, secs, input = {}, each) {
  let sum = 0; const ev = {};
  for (let n = 0; n < secs * 120; n++) {
    const t = n * DT; run.step({ x: input.aim ? 0 : run.p.x < 9.9 && run.p.on ? 1 : 0, y: 0, fire: pull[key] ? pull[key](t) : true, ...input });
    if (each) each(run, t);
    for (const e of run.events) { ev[e.type + (e.type === 'fire' ? ':' + e.k : '')] = (ev[e.type + (e.type === 'fire' ? ':' + e.k : '')] || 0) + 1; if (e.type === 'hit') sum += e.dmg; }
    run.events.length = 0;
  }
  return { sum, dps: sum / secs, ev };
}
const pad = (s, n) => String(s).padEnd(n), num = v => String(Math.round(v)).padStart(6);

console.log(pad('gun', 18), '   3 m   7 m  14 m  five   burst(1s @5m)  fire events');
for (const key of keys) {
  const at = d => { const run = range({ key }); dummy(run, 10 + d, .4); return play(run, key, 10); };
  const a = at(3), b = at(7), c = at(14), five = range({ key });
  for (const [x, y] of [[14.5, .3], [16, .3], [17.5, .3], [16, 3], [18.5, 2.6]]) dummy(five, x, y, { w: 1, h: 1 });
  const e = play(five, key, 10), one = range({ key }); dummy(one, 15, .4);
  console.log(pad(key + ' ' + GUNS[key].name, 18), num(a.dps), num(b.dps), num(c.dps), num(e.dps), num(play(one, key, 1).dps), '       ', Object.keys(a.ev).filter(k => k.startsWith('fire:')).map(k => k.slice(5) + ' x' + a.ev[k]).join(', '));
}

console.log('\n' + pad('gun', 18), ' hang: damage in 2 s, 8 ways (E NE N NW W SW S SE) | clinging, 5 ways | behind wall | round corner | capsule flips in 5 s');
for (const key of keys) {
  const ways = [...Array(8)].map((_, i) => {
    const run = range({ key, from: { x: 10, y: 10 } }), a = i * Math.PI / 4;
    run.p.st = 'hang'; run.p.barO = run.T.bars[0]; run.p.y = 10; run.p.aim = a;
    dummy(run, 10 + Math.cos(a) * 4.5, 11 + Math.sin(a) * 4.5 - .8);
    return Math.round(play(run, key, 2, { aim: { x: Math.cos(a), y: Math.sin(a) } }).sum);
  });
  const cling = [-90, -45, 0, 45, 90].map(d => {
    const run = range({ key, cling: true, from: { x: 9.97, y: 14 } }), a = d * Math.PI / 180;
    Object.assign(run.p, { st: 'cling', side: -1, wall: -1, holdO: run.T.blocks[0], aim: a });
    dummy(run, 10.2 + Math.cos(a) * 4.5, 15 + Math.sin(a) * 4.5 - .8);
    return Math.round(play(run, key, 1.5, { aim: { x: Math.cos(a), y: Math.sin(a) } }).sum);
  });
  const wall = range({ key, wall: true }); dummy(wall, 17.5, .4);
  const bend = range({ key, from: { x: 55, y: 0 } }); dummy(bend, 64, .4);
  const cap = range({ key }); cap.pickups.push({ x: 15, y: 1.4, x0: 15, y0: 1.4, el: 'R', cap: true, t: 0, swap: 0, h: .8, vx: 0, vy: 0, life: 99 });
  console.log(pad(key + ' ' + GUNS[key].name, 18), pad(ways.join(' '), 40), '|', pad(cling.join(' '), 24), '|', pad(Math.round(play(wall, key, 4).sum), 5), '|', pad(Math.round(play(bend, key, 4).sum), 5), '|', play(cap, key, 5).ev.cycle || 0);
}
