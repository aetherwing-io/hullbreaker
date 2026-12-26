// Promises to someone holding the game for the first time. Up takes a ladder from
// the ground; a press only hurts on its way down; shaking off a wing never throws
// you off a ledge. Each of these was broken once, and a newcomer paid for it.
//   node tools/promises.mjs
import { Run, DT } from '../src/sim/run.js';
import { LEVELS, ORDER } from '../src/levels/index.js';
import { bolt, FOES } from '../src/sim/foes/index.js';
import { readdirSync, readFileSync } from 'node:fs';
const ids = process.argv.slice(2).filter(a => !a.startsWith('--')), IDS = ids.length ? ids : ORDER;   // node tools/promises.mjs nausea: only that one
const DUEL = !process.argv.includes('--rest'), REST = !process.argv.includes('--duel');   // the duel room takes longer than all the others, so check.mjs runs it alongside
const broken = [], done = () => { if (broken.length) { console.log('BROKEN: ' + broken.join('; ')); process.exit(1); } };
// No STOP signs, nowhere: the only thing written on the hull is one arrow to the way up. Every level and arena, and every line of code that could draw or load one.
if (DUEL === REST) { const bad = []; for (const id of Object.keys(LEVELS)) { let L; try { L = LEVELS[id](); } catch { continue; } for (const q of L.props || []) if (/banner|strung/i.test(q.k) || typeof q.text === 'string' && q.text !== '<UP') bad.push(`${id}: ${q.k} ${q.text || ''}`); }
  const root = new URL('../', import.meta.url), files = d => readdirSync(new URL(d, root), { withFileTypes: true }).flatMap(e => e.isDirectory() ? files(d + e.name + '/') : /\.js$/.test(e.name) ? [d + e.name] : []);
  for (const f of ['index.html', ...files('src/')]) if (/\bSTOP\b|ending\/(stop|banner)|banner_[ab]\b/.test(readFileSync(new URL(f, root), 'utf8'))) bad.push(f);
  if (bad.length) broken.push('a STOP sign is back (' + bad.slice(0, 4).join(', ') + ')'); console.log(`STOP signs: ${bad.length}`); }
if (process.argv.includes('--signs')) { done(); process.exit(0); }   // that one also reads the display, so check.mjs runs it by itself, after every change
// Jump at the duel room from below, anywhere: it never starts with RIG outside.
if (DUEL) { const FLOOR = 122.8, A = new Run(LEVELS.sepsis(), { seed: 1 }).level.arena; let n = 0, out = 0;
  for (let x = A.in - 8; x < A.in + 33; x += 1.7) for (let y = FLOOR - 7; y < FLOOR - .2; y += 1.3) for (const vx of [-9, 9]) { const run = new Run(LEVELS.sepsis(), { seed: 1, from: { x, y, i: 4 } }), p = run.p; run.god = true; run.foes.length = 0; Object.assign(p, { x, y, vy: 21, vx, st: 'air', on: null, air: 1, airDash: 1 }); let t0 = null;
    for (let t = 0; t < 130; t++) { run.step({ x: Math.sign(vx), y: 1, jump: t < 12 || (t >= 14 && t < 34) }); run.events.length = 0; if (run.duel && t0 === null) t0 = t; if (t0 !== null && t > t0 + 50) break; }
    if (run.duel) { n++; out += run.p.y < FLOOR - .3; } }
  if (out) broken.push('the duel can start with RIG outside'); console.log(`duels begun from below ${n}, locked out ${out}`); }
if (!REST) { done(); process.exit(0); }
let ok = 0, all = 0;
for (const id of IDS) { const L0 = LEVELS[id]();
  for (const r of (L0.rungs || [])) { const x = (r.x0 + r.x1) / 2, fl = L0.floors.filter(f => !f.mv && f.x0 < x && f.x1 > x).map(f => f.y0 + (f.y1 - f.y0) * (x - f.x0) / (f.x1 - f.x0)).filter(y => y > r.y0 - 1.4 && y < r.y1 - 3).sort((a, b) => a - b)[0]; if (fl === undefined) continue; all++;
    const run = new Run(LEVELS[id](), { seed: 1, from: { x, y: fl + .05, i: -1 } }); run.god = true; for (let i = 0; i < 40; i++) run.step({ x: 0, y: 0 }); const y0 = run.p.y; for (let i = 0; i < 60; i++) run.step({ x: 0, y: 1 }); const good = run.p.y > y0 + 1; ok += good; if (!good) console.log('  ladder not taken:', id, x.toFixed(1), fl.toFixed(1), run.p.st, run.p.y.toFixed(1)); } }
if (ok < all) broken.push('a ladder ignores up'); console.log(`ladders taken from the ground by holding up: ${ok} of ${all}`);
let down = 0, up = 0, still = 0;
{ const L0 = LEVELS.rash(); const P = L0.blocks.filter(b => b.look === 'hammer'); for (const b of P) for (let k = 0; k < 12; k++) { const x = b.x0 + (b.x1 - b.x0) * ((k % 6) + .5) / 6, run = new Run(LEVELS.rash(), { seed: k + 1, from: { x, y: b.y0 - 5.5, i: -1 } }); run.god = false; run.foes.length = 0; const q = run.T.blocks.find(o => o.look === 'hammer' && Math.abs(o.x0 - b.x0) < .01);
    for (let i = 0; i < 700; i++) { run.p.hp = 5; run.foes.length = 0; run.bolts.length = 0; run.step({ x: Math.abs(run.p.x - x) > .4 ? Math.sign(x - run.p.x) : 0, y: i % 90 < 45 ? -1 : 0 }); for (const e of run.events) if (e.type === 'hurt' && e.why === 'crush') q.dy < 0 ? down++ : q.dy > 0 ? up++ : still++; run.events.length = 0; } } }
if (up + still) broken.push('a press hurts when it is not coming down'); if (!down) broken.push('presses no longer hurt at all'); console.log(`press hits while it falls ${down}, while it rises ${up}, while it rests ${still}`);
{
let off = 0, stay = 0, hurt = 0, n = 0;
for (const at of ['ground', 'air']) for (const dir of [-1, 1]) for (let s = 1; s <= 5; s++) { const L = LEVELS.itch(), fl = L.floors.find(f => f.x1 - f.x0 > 5 && f.y0 === f.y1 && f.x0 > 5), x = dir > 0 ? fl.x1 - .8 : fl.x0 + .8;
  const run = new Run(L, { seed: s, from: { x, y: fl.y0 + .05, i: -1 } }); for (let i = 0; i < 30; i++) run.step({ x: 0, y: 0 }); run.foes.length = 0;
  const f = run.addFoe('ywing', x, run.p.y + 1.2, {}); f.st = 'latch'; f.stT = 0; f.side = -dir; f.token = 0; for (let i = 0; i < 12; i++) run.step({ x: 0, y: 0, jump: at === 'air' }); run.p.dir = dir; run.events.length = 0;
  for (let i = 0; i < 90; i++) { run.step({ x: 0, y: 0, dash: i < 5 }); for (const e of run.events) if (e.type === 'hurt') hurt++; run.events.length = 0; if (i === 20) off += f.st !== 'latch' || f.dead; } n++; stay += !!run.p.on && Math.abs(run.p.x - x) < .6; }
if (off < n || stay < n || hurt) broken.push('shaking off a wing fails, hurts or moves RIG'); console.log(`thrown off ${off} of ${n}, still where he was ${stay} of ${n}, hurt ${hurt}`);
}
// Up and toward a wall takes hold of it from the ground.
{ let ok = 0, n = 0; for (const id of IDS) { const L = LEVELS[id](); for (const b of L.blocks) { if (b.mv || b.hp || b.slick || b.loose || b.y1 - b.y0 < 2.4) continue; for (const s of [1, -1]) { const x = s > 0 ? b.x0 - 1.2 : b.x1 + 1.2, f = L.floors.find(f => !f.mv && !f.loose && f.x0 < x - .4 && f.x1 > x + .4 && f.y0 === f.y1 && f.y0 >= b.y0 - .4 && f.y0 < b.y1 - 2.2); if (!f) continue;
  const run = new Run(LEVELS[id](), { seed: 1, from: { x, y: f.y0 + .05, i: -1 } }); run.god = true; for (let i = 0; i < 20; i++) run.step({ x: 0, y: 0 }); if (Math.abs(run.p.y - f.y0) > .3) continue; const y0 = run.p.y; let top = y0; for (let i = 0; i < 110; i++) { run.foes.length = 0; run.step({ x: s, y: 1 }); top = Math.max(top, run.p.y); } n++; const good = top > y0 + 1.2; ok += good; if (!good) console.log('  not climbed', id, x.toFixed(1), f.y0.toFixed(1), run.p.st); } } }
if (ok < n) broken.push('a wall ignores up'); console.log(`walls climbed from the ground by holding up and toward: ${ok} of ${n}`); }
// The Face can be spared: hold your fire after PLEASE., and it lets you by without a scratch. Fire now and then, and it doesn't.
{ const wait = every => { const run = new Run(LEVELS.sepsis(), { seed: 1, from: { x: 396, y: 227.7, i: -1 } }); run.god = true; for (let i = 0; i < 120 * 60 && !run.flags.still; i++) { const b = run.boss, f = b?.iris; run.step({ x: 0, y: 0, fire: !!every && i % (120 * every) < 10, aim: f ? { x: f.x - run.p.x, y: f.y + 2.9 - run.p.y - 1 } : undefined }); run.events.length = 0; } return run.flags.face; };
  const kind = wait(0), not = wait(6); if (kind !== 'spared') broken.push('the Face cannot be spared'); if (not === 'spared') broken.push('the Face counts being shot at as mercy'); console.log(`holding fire: ${kind}; a shot every six seconds: ${not || 'still fighting'}`); }
// Nobody leaps from the last arena to the ear while the Face lives.
{ let n = 0, ok = 0, best = { y: -9 }, far = { x: 0 };
const run = new Run(LEVELS.sepsis(), { seed: 1, from: { x: 416, y: 250.05, i: -1 } }); run.god = true; for (let i = 0; i < 60; i++) run.step({ x: 0, y: 0 }); const alive = run.boss?.hp;
for (let a = 0; a < 40; a += 2) for (let b = 4; b < 90; b += 3) for (let c = 2; c < 110; c += 3) for (const up of [0, 1]) { if (n++ % 97 !== 0) continue;
  const p = run.p; Object.assign(p, { x: 414, y: 250.02, vx: 0, vy: 0, st: 'ground', on: null, air: 1, airDash: 1, grace: 0, lock: 0, buffer: 0, coyote: 0, held: {}, dashCd: 0, dashT: 0, spin: 0 }); run.foes.length = 0; run.bolts.length = 0; run.stop = 0; run.time = 100;
  let j = -1, top = 0; for (let t = 0; t < 230; t++) { if (run.boss) run.boss.mercy = run.boss.mild = 0;   // whoever spares it long enough is let by: that's meant. Here it lives, and doesn't give in
    const edge = p.x > 418.9 - a * .1; if (j < 0 && edge && p.on) j = t; const k = j < 0 ? -1 : t - j; run.step({ x: 1, y: up && k >= c ? 1 : 0, jump: j >= 0 && (k < b - 1 || (k >= b && k < b + 40)), dash: k >= c && k < c + 4 }); run.events.length = 0; if (p.x > 421 && p.y > best.y) best = { y: p.y, x: p.x }; if (p.y > 256 && p.x > far.x) far = { x: p.x, y: p.y }; if (p.x > 427 && p.y > 255.9 && p.on) { ok++; break; } if (p.y < 244) break; } }
  if (!run.boss || run.flags.face) broken.push('the Face gave in during the leaps: this test no longer tests them');
  if (ok) broken.push('the living Face can be skipped'); console.log(`leaps past the living Face ${ok} of ${Math.ceil(n / 97)}`); }
// Come back at any checkpoint, touch nothing for two seconds: you're still standing there.
{ let n = 0, fell = 0; for (const id of IDS) for (const [i, c] of LEVELS[id]().points.entries()) { n++; const run = new Run(LEVELS[id](), { seed: 1, from: { x: c.x, y: c.y, i } }); let f = 0; for (let t = 0; t < 240; t++) { run.foes.length = 0; run.bolts.length = 0; run.step({ x: 0, y: 0 }); for (const e of run.events) if (e.type === 'hurt' && e.why === 'fall') f = 1; run.events.length = 0; } fell += f; if (f) console.log(`  ${id}: checkpoint ${i} drops you`); }
  if (fell) broken.push('a checkpoint drops you'); console.log(`checkpoints you can stand still at: ${n - fell} of ${n}`); }
// Hold up at the foot of any ladder and nothing else: you end up standing at the top.
{ let n = 0, ok = 0; for (const id of IDS) for (const g of LEVELS[id]().rungs) { n++; const run = new Run(LEVELS[id](), { seed: 1, from: { x: (g.x0 + g.x1) / 2, y: g.y0 + .3, i: 90 } }); run.god = true; let up = 0; for (let t = 0; t < 700 && !up; t++) { run.foes.length = 0; run.bolts.length = 0; run.tide = null; run.step({ x: 0, y: 1 }); run.events.length = 0; up = +!!(run.p.on && run.p.y > g.y1 - 1.2 && run.p.st !== 'rungs'); } ok += up; if (!up) console.log(`  ${id}: ladder at ${g.x0.toFixed(1)} ends short`); }
  if (ok < n) broken.push('a ladder that ends short'); console.log(`ladders that take you to the top by holding up: ${ok} of ${n}`); }
// A shield knocked out of its bearer's hands lies there for a moment and goes. It used to stay, and was drawn larger every second.
{ let stay = 0; for (const id of IDS) { const L = LEVELS[id](), run = new Run(L, { seed: 3, from: L.start }); run.god = true; for (let i = 0; i < 60; i++) run.step({ x: 0, y: 0 }); const b = bolt(run, 'slab', run.p.x + 1, run.p.y + .12, 0, 0, { r: .1, life: 9, through: true, stay: true, harmless: true, air: true, dir: 1, rot: 0, w: 1.15, seed: 1 }); for (let i = 0; i < 1300; i++) { run.step({ x: 0, y: 0 }); run.events.length = 0; } if (run.bolts.includes(b)) stay++; }
  if (stay) broken.push('a dropped shield never goes'); console.log(`dropped shields gone in time: ${IDS.length - stay} of ${IDS.length}`); }
// Whatever stuns an enemy, it keeps its place. A Y-wing that had never crashed before lost its own, and its neighbours' with it: they were gone, and Chrome's sound stood still.
{ const gone = []; let n = 0; for (const k in FOES) { if (k === 'part') continue; const L = LEVELS.itch(), run = new Run(L, { seed: 3, from: L.start }); run.god = true; for (let i = 0; i < 60; i++) run.step({}); const f = run.addFoe(k, run.p.x + 5, run.p.y + 4, {}); if (!f) continue; for (let i = 0; i < 60; i++) run.step({}); if (!Number.isFinite(f.x + f.y)) continue; f.stun = .5; n++; for (let i = 0; i < 300; i++) { run.step({}); run.events.length = 0; } if (!Number.isFinite(f.x + f.y)) gone.push(k); }
  if (gone.length) broken.push('stunned and nowhere: ' + gone.join(', ')); console.log(`stunned enemies that keep their place: ${n - gone.length} of ${n}`); }
done();
