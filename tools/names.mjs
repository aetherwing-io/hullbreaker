// One name, one meaning. What the sim calls out (run.emit('slam', { x, y, v })) is heard all over the views, the words and the
// sound, by name only. Two monsters that call different things by one name spoil each other: FIVE's 'slam' had no `v`, the
// bulwark's view reckoned with it, and the whole camera had no place any more.
//   node tools/names.mjs [--list]     red if somebody reads something from an event that one of its callers doesn't send
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
// An event a listener may find incomplete, on purpose: 'name.key'. Empty so far. Better: ask first (`if (e.v)`, `e.v ?? 1`).
const KNOWN = new Set([]);
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), files = d => readdirSync(join(root, d), { withFileTypes: true }).flatMap(e => (e.isDirectory() ? files(d + '/' + e.name) : e.name.endsWith('.js') ? [d + '/' + e.name] : []));
// From an opening bracket to its closing one, minding strings and comments.
const closes = (s, i) => { const O = '([{', C = ')]}'; let n = 0; for (let q = ''; i < s.length; i++) { const c = s[i]; if (q) { if (c === '\\') i++; else if (c === q) q = ''; else if (q === '`' && c === '$' && s[i + 1] === '{') { i = closes(s, i + 1); } continue; } if (c === "'" || c === '"' || c === '`') { q = c; continue; } if (c === '/' && s[i + 1] === '/') { i = s.indexOf('\n', i); if (i < 0) return s.length; continue; }
  if (c === '/' && /[(,=:!&|?;{}[]\s*$|return\s*$/.test(s.slice(Math.max(0, i - 8), i))) { for (let set = false, k = i + 1; k < s.length && s[k] !== '\n'; k++) { if (s[k] === '\\') k++; else if (s[k] === '[') set = true; else if (s[k] === ']') set = false; else if (s[k] === '/' && !set) { i = k; break; } } continue; } if (O.includes(c)) n++; else if (C.includes(c) && --n === 0) return i; } return s.length; };
// The pieces between the commas of one level.
const split = s => { const out = []; let a = 0; s = s.replace(/(^|[\s,{};])\/\/[^\n]*/g, (m, b) => b + ' '.repeat(m.length - b.length)); for (let i = 0; i < s.length; i++) { if ('([{'.includes(s[i])) i = closes(s, i); else if (s[i] === "'" || s[i] === '"' || s[i] === '`') { const q = s[i]; for (i++; i < s.length && s[i] !== q; i++) if (s[i] === '\\') i++; } else if (s[i] === ',') { out.push(s.slice(a, i)); a = i + 1; } } out.push(s.slice(a)); return out.map(q => q.trim()).filter(Boolean); };
const at = (s, i) => s.slice(0, i).split('\n').length;
export function callers() {
  const all = new Map(); for (const f of [...files('src/sim'), ...files('src/levels')]) { const s = readFileSync(join(root, f), 'utf8');
    for (const m of s.matchAll(/\.emit\(/g)) { const open = m.index + m[0].length - 1, args = split(s.slice(open + 1, closes(s, open))), names = [...(args[0] || '').matchAll(/'(\w+)'/g)].map(q => q[1]); if (!names.length) continue;
      const d = args[1]; let keys = new Set(), open2 = false; if (d?.startsWith('{')) for (const k of split(d.slice(1, -1))) { if (k.startsWith('...')) open2 = true; else keys.add(k.match(/^['"]?(\w+)/)?.[1]); } else if (d) open2 = true;
      for (const n of names) (all.get(n) || all.set(n, []).get(n)).push({ f, line: at(s, m.index), keys, open: open2 }); } } return all; }
// Who reads what: when('name', (v, e) => ...), the ON and CUES tables, and `e.type === 'name'` with what follows it.
export function readers() {
  const all = []; const reads = (name, f, line, body, e) => { const need = new Set(), asked = new Set(); for (const m of body.matchAll(new RegExp(`(?<![\\w.])${e}\\.(\\w+)`, 'g'))) { const k = m[1], after = body.slice(m.index + m[0].length, m.index + m[0].length + 6), before = body.slice(Math.max(0, m.index - 8), m.index); if (k !== 'type') (/^\s*(\|\||\?\?|&&|\?(?!\.)|=(?!=)|===|!==)|^\?\./.test(after) || /!$|\?\?\s*$|[!=]==? $|typeof $|(if|while) \(!?$/.test(before) || /^\s*\)/.test(after) && /(&&|\|\|) $/.test(before) ? asked : need).add(k); }
    for (const k of asked) need.delete(k);   // who asks once knows that it may be missing
    all.push({ name, f, line, need }); };
  for (const f of [...files('src/view'), ...files('src/ui'), ...files('src/audio')]) { const s = readFileSync(join(root, f), 'utf8');
    for (const m of s.matchAll(/\bwhen\(/g)) { const open = m.index + 4, args = split(s.slice(open + 1, closes(s, open))), names = [...(args[0] || '').matchAll(/'(\w+)'/g)].map(q => q[1]), h = args[1] || '', p = /^\(([^)]*)\)/.exec(h)?.[1].split(',').map(q => q.trim()); if (p?.[1]) for (const n of names) reads(n, f, at(s, m.index), h.slice(h.indexOf('=>') + 2), p[1]); }
    for (const t of s.matchAll(/^(?:export )?const (ON|CUES) = \{/gm)) { const open = t.index + t[0].length - 1; let pos = open + 1; for (const e of split(s.slice(open + 1, closes(s, open)))) { const i = s.indexOf(e, pos); pos = i + e.length; const c = e.replace(/^(\s*\/\/[^\n]*\n)+\s*/, ''), fn = /^(\w+)\(([^)]*)\)\s*\{/.exec(c) || /^(\w+):\s*\(?([\w\s,]*)\)?\s*=>/.exec(c); if (!fn) continue; const p = fn[2].split(',').map(q => q.trim()); if (p[1]) reads(fn[1], f, at(s, i), c.slice(fn[0].length), p[1]); } } }
  return all; }
export function clashes() { const E = callers(), bad = []; for (const r of readers()) { const c = E.get(r.name); if (!c) continue; for (const k of r.need) { if (KNOWN.has(r.name + '.' + k)) continue; const no = c.filter(q => !q.open && !q.keys.has(k)), yes = c.filter(q => q.open || q.keys.has(k)); if (no.length) bad.push({ name: r.name, k, r, no, yes }); } } return bad; }
const E = callers(), R = readers(); if (process.argv.includes('--list')) { for (const [n, c] of [...E].sort()) { const fs = new Set(c.map(q => q.f)); if (fs.size > 1) console.log(n.padEnd(14), [...new Set(c.map(q => `${relative('src', q.f)}(${[...q.keys].join(' ')}${q.open ? ' ...' : ''})`))].join('  ')); } }
const bad = clashes(); console.log(`${E.size} names called, ${R.length} listeners, ${bad.length} read what one caller doesn't send`); for (const b of bad) console.log(`  '${b.name}' without ${b.k}: ${b.no.map(q => q.f + ':' + q.line).slice(0, 4).join(', ')}, read in ${b.r.f}:${b.r.line}${b.yes.length ? `, sent by ${b.yes.map(q => q.f + ':' + q.line).slice(0, 3).join(', ')}` : ', and nobody sends it'}`); process.exitCode = bad.length ? 1 : 0;
