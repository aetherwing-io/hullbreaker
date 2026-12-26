// Two versions of the game, the same seed, step by step: where do the climbs part, and what was going on there?
// Deaths and hits can stay the same while a boss snatches him out of every other jump. This sees it.
//   node tools/apart.mjs <folder of the version before> [level,level] [--seeds 2] [--seed 1] [--human average]
// Name the levels you mean: every seed costs two whole climbs, in all levels together about a minute of computing. 6 seeds for a decision.
// A climb that parts isn't a fault. Look at the place: is it what you meant to change?
import { existsSync } from 'node:fs'; import { dirname, join, resolve } from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
const av = process.argv.slice(2), flag = (k, d) => av.includes(k) ? av[av.indexOf(k) + 1] : d, [dir, only] = av.filter((a, i) => !a.startsWith('--') && !av[i - 1]?.startsWith('--')), HERE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
if (!dir || !existsSync(join(dir, 'src/sim/run.js'))) { console.error('node tools/apart.mjs <folder of the version before> [level,level] [--seeds 2]'); process.exit(2); }
const load = async d => { const at = f => import(pathToFileURL(join(resolve(d), f)).href); return { ...(await at('tools/bot.mjs')), ...(await at('src/sim/run.js')), ...(await at('src/levels/index.js')) }; }, M = [await load(dir), await load(HERE)];
const list = only?.split(',') || Object.keys(M[1].LEVELS).filter(l => M[0].LEVELS[l] && !existsSync(join(HERE, 'src/levels/arenas', l + '.js'))), n = +flag('--seeds', 2), first = +flag('--seed', 1), human = flag('--human', 'average'); let parted = 0;
for (const id of list) { const tot = [0, 1].map(() => ({ won: 0, dead: 0, hits: 0, reeled: 0 })), say = []; let same = 0;
  for (let seed = first; seed < first + n; seed++) { const R = M.map((m, k) => { const run = new m.Run(m.LEVELS[id](), { seed }); return { run, bot: new m.Human(run, { seed, human }), over: false, t: tot[k] }; }); let him = null, foe = null;
    for (let k = 0; k < 120 * 420 && R.some(r => !r.over); k++) { for (const r of R) { if (r.over) continue; const u = r.run; u.step(u.stop > 0 ? {} : { x: 0, y: 0, ...r.bot.think(u) }); for (const e of u.events) { if (e.type === 'hurt') r.t.hits++; if (e.type === 'reel') r.t.reeled++; } u.events.length = 0; if (u.won || u.ending) { r.t.won++; r.over = true; } else if (u.over) { r.t.dead++; r.over = true; } }
      if (him) continue; const [a, b] = R.map(r => r.run), p = a.p, q = b.p, when = `${(k / 120).toFixed(1)} s`;
      if (!foe) { const i = a.foes.length === b.foes.length ? a.foes.findIndex((f, i) => f.x !== b.foes[i].x || f.y !== b.foes[i].y) : -1; if (i >= 0) foe = `${a.foes[i].k} first, ${when} at ${b.foes[i].x.toFixed(0)},${b.foes[i].y.toFixed(0)}`; }
      if (p.x !== q.x || p.y !== q.y || p.st !== q.st) { const o = q.on, what = r => `${r.st}${r.on ? '' : ` ${r.vy.toFixed(0)} m/s up`}`; him = `#${seed} ${when} at ${q.x.toFixed(0)},${q.y.toFixed(0)}: ${what(p)} | ${what(q)}${q.hurtT > 0 ? ', after a hit' : ''}${o ? `, on ${b.T.driven.floors.includes(o) ? 'something a boss moves' : o.mv ? 'a moving floor' : 'a floor'}, slope ${(((o.y1 - o.y0) / (o.x1 - o.x0)) || 0).toFixed(1)}` : ''}${b.boss ? `, boss ${b.boss.k}` : ''}`; } }
    if (him) { parted++; say.push(him + (foe ? ` (${foe})` : '')); } else same++; }
  const f = t => Object.entries(t).map(([k, v]) => `${k} ${v}`).join(' '); console.log(`${id.padEnd(7)} ${same} of ${n} the same to the last step | before: ${f(tot[0])} | now: ${f(tot[1])}`); for (const l of say) console.log('    ' + l); }
console.log(parted ? `${parted} climbs part. Before | now, each at the first difference.` : 'No climb parts.');
