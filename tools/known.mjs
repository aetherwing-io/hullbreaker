// Whatever the levels and the simulation call by name, the display has to know: how a floor or a wall looks, who an enemy is, what
// flies, the theme, its sky, the stages, the props, the bosses. With a name it doesn't know it stays quiet and draws something
// plain, so a typo (look: 'platte') or an enemy without a view passed every test we had (hb-334).
//   node tools/known.mjs [--list]     red if there's a name nobody in src/view knows
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LEVELS } from '../src/levels/index.js';
import { FOES } from '../src/sim/foes/index.js';
import { BOSSES } from '../src/sim/bosses/index.js';
// Plain on purpose: these looks ARE what's drawn when nobody says otherwise. '*' everywhere, or only in that theme.
const PLAIN = { girder: '*', armor: '*', ladder: '*', none: '*', hulk: 'gut', snow: 'ice', arm: 'ice' };
// Drawn, but not from the table: FIVE's fight is the arm itself (view/arm.js). The plain bolt is an orb (view/foes.js).
const ELSEWHERE = { boss: ['grip'], bolt: ['orb'] };
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), files = d => readdirSync(join(root, d), { withFileTypes: true }).flatMap(e => (e.isDirectory() ? files(d + '/' + e.name) : e.name.endsWith('.js') ? [d + '/' + e.name] : []));
const read = d => files(d).map(f => [f, readFileSync(join(root, f), 'utf8').replace(/(^|[\s,{};)])\/\/[^\n]*/g, '$1')]), VIEW = read('src/view'), OURS = [...read('src/sim'), ...read('src/levels')];
// The names in a table of the display: NAME.key = ..., and what stands two spaces in between `NAME = {` or `assign(NAME, {` and its end.
const table = (name, src = VIEW) => { const all = new Set(); for (const [, s] of src) { for (const m of s.matchAll(new RegExp(`\\b${name}\\.(\\w+) = `, 'g'))) all.add(m[1]);
  for (const m of s.matchAll(new RegExp(`(?:\\b${name} = |assign\\(${name}, )\\{([^\\n]*)`, 'g'))) { const i = m.index + m[0].length, long = !/\}\)?;?\s*$/.test(m[1]); for (const k of (long ? s.slice(i, s.indexOf('\n}', i)) : '  ' + m[1].trim()).matchAll(/^  (\w+)(?=\(|:|,)/gm)) all.add(k[1]); } } return all; };
const T = { foe: table('VIEWS'), bolt: table('BOLT_VIEWS'), boss: table('BOSS_VIEWS'), theme: table('THEMES'), mood: table('MOODS'), prop: table('PROPS'), set: table('SETS') }, BLOCKS = table('BLOCKS');
// Looks are asked for by name as well: `look === 'rib'`. In a theme's own file that only holds for levels of that theme.
const asked = new Map(); for (const [f, s] of VIEW) { const own = f.includes('/themes/') ? [...table('THEMES', [[f, s]])] : ['*']; for (const m of s.matchAll(/\blook [!=]== '(\w+)'/g)) for (const t of own) (asked.get(m[1]) || asked.set(m[1], new Set()).get(m[1])).add(t); }
const looks = (k, theme) => { const w = asked.get(k), p = PLAIN[k]; return BLOCKS.has(k) || w && (w.has('*') || !theme || w.has(theme)) || p && (p === '*' || !theme || p === theme); };
const bad = new Map(), used = {}, need = (kind, k, where, ok) => { if (k === undefined || k === null) return; ((used[kind] ||= {})[k] ||= new Set()).add(where); if (!ok) { const s = `${kind} '${k}'`; (bad.get(s) || bad.set(s, new Set()).get(s)).add(where); } };
const known = (kind, k, where) => need(kind, k, where, T[kind].has(k) || ELSEWHERE[kind]?.includes(k));
for (const id in LEVELS) { const L = LEVELS[id]();
  known('theme', L.theme, id); known('mood', L.theme, id); for (const f of L.faces || []) known('set', f.set, id); for (const q of L.props || []) known('prop', q.k, id);
  for (const o of [...L.floors, ...L.blocks, ...L.rungs || []]) need('look', o.look, id, looks(o.look, L.theme));
  for (const w of L.waves || []) { if (w.boss) need('boss', w.boss, id, BOSSES[w.boss] && (T.boss.has(w.boss) || ELSEWHERE.boss.includes(w.boss))); for (const f of w.foes || []) { const k = Array.isArray(f) ? f[0] : f.k; need('foe', k, id, FOES[k]); } } }
for (const k in FOES) known('foe', k, 'FOES'); for (const k in BOSSES) known('boss', k, 'BOSSES');
// And what comes only while it's being played, from the code itself.
for (const [f, s] of OURS) { for (const m of s.matchAll(/\blook: (?:\w+(?:\.\w+)? (?:\|\||\?) )?'(\w+)'(?: : '(\w+)')?/g)) for (const k of m.slice(1)) need('look', k, f, !k || looks(k));
  for (const m of s.matchAll(/\bbolt\(\w+, '(\w+)'/g)) known('bolt', m[1], f); for (const m of s.matchAll(/\baddFoe\((?:\w+, )?'(\w+)'/g)) need('foe', m[1], f, FOES[m[1]]); for (const m of s.matchAll(/\bstartBoss\('(\w+)'/g)) need('boss', m[1], f, BOSSES[m[1]]); }
if (process.argv.includes('--list')) for (const k in used) console.log(k.padEnd(6), Object.keys(used[k]).sort().join(' '));
const least = { look: 20, foe: 15, bolt: 8, boss: 6, theme: 8, mood: 8, prop: 15, set: 8 }; for (const k in least) if (Object.keys(used[k] || {}).length < least[k]) { console.log(`  UNKNOWN: only ${Object.keys(used[k] || {}).length} names found for ${k}, so this test no longer reads the code rightly`); bad.set(k, new Set()); }
for (const k in PLAIN) if (!used.look[k]) console.log(`no longer needed in PLAIN: ${k}`);
console.log(`${Object.values(used).reduce((n, q) => n + Object.keys(q).length, 0)} names, ${bad.size} nobody in the display knows`); for (const [s, w] of bad) if (w.size) console.log(`  UNKNOWN: ${s} (${[...w].slice(0, 3).join(', ')})`);
process.exit(bad.size ? 1 : 0);
