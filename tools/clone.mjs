// A trial (hb-4g0): instead of a copy a real clone, with a branch of your own. Commit in it as you like; nobody sees it, nothing leaves it.
// Everything goes through safe.mjs as before, which asks here where a clone differs from a copy:
//   node tools/safe.mjs --clone <new folder> <your name>     makes one. The game is in <new folder>/titan, without studio/
//   node tools/safe.mjs --update <new folder>/titan          commits what's lying around, then merges what the others have landed
//   node tools/safe.mjs --for hb-xxx "..." <new folder>/titan     lands everything you have that isn't landed yet, as ONE commit. Or name the files
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/.test(k))), MAIN = 'titan', THEIRS = 'origin/' + MAIN;
const at = dir => (...a) => execFileSync('git', ['-C', dir, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60000, maxBuffer: 1 << 28, env }), lines = s => s.split('\n').filter(Boolean), why = e => (e.stderr || e.stdout || e.message).trim().split('\n')[0];
export const is = mine => existsSync(join(mine, '.base/git'));

export function make(shared, to, name) {
  if (!/^[\w-]+$/.test(name || '')) throw new Error('--clone <new folder> <your name>'); if (existsSync(to) && readdirSync(to).length) throw new Error(`${to} isn't empty`);
  const g = at(to), sub = at(shared)('rev-parse', '--show-prefix').trim().replace(/\/$/, ''), root = at(shared)('rev-parse', '--show-toplevel').trim(); mkdirSync(to, { recursive: true });
  g('clone', '-q', '--local', '--single-branch', '-b', MAIN, '--no-checkout', root, '.'); g('sparse-checkout', 'set', '--no-cone', `/${sub}/`, `!/${sub}/studio/`, '/AGENTS.md');
  // Only in the clone's own settings: nothing can be pushed from here, no key is asked for, and it never repacks 3 GB.
  g('remote', 'set-url', '--push', 'origin', 'nothing-is-pushed-from-a-clone'); g('config', 'commit.gpgsign', 'false'); g('config', 'gc.auto', '0');
  g('checkout', '-q', '-b', 'work/' + name, THEIRS); appendFileSync(join(to, '.git/info/exclude'), '\n.base/\n'); const mine = join(to, sub); mkdirSync(join(mine, '.base'), { recursive: true }); writeFileSync(join(mine, '.base/shared'), resolve(shared)); writeFileSync(join(mine, '.base/git'), name); return mine;
}
// What you started from: the last state of the others that's in your branch.
const root = mine => at(mine)('merge-base', 'HEAD', THEIRS).trim();
export const start = (mine, f) => { try { return execFileSync('git', ['-C', mine, 'show', `${root(mine)}:./${f}`], { stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 28, env }); } catch { return null; } };
const names = (mine, ...a) => lines(at(mine)('-c', 'core.quotepath=off', 'diff', '--name-only', '--no-renames', '--relative', ...a)), fresh = mine => lines(at(mine)('-c', 'core.quotepath=off', 'ls-files', '-o', '--exclude-standard')), busy = mine => existsSync(resolve(mine, at(mine)('rev-parse', '--git-path', 'MERGE_HEAD').trim()));
// Everything that's yours and not landed: committed or not. What you deleted stays there, the gate deletes nothing.
export function yours(mine) { if (busy(mine)) throw new Error('You are in the middle of a merge: finish it, then --update once more'); const all = [...new Set([...names(mine, root(mine)), ...fresh(mine)])]; return { files: all.filter(f => existsSync(join(mine, f))), gone: all.filter(f => !existsSync(join(mine, f))) }; }
const save = (mine, says) => { const g = at(mine); g('add', '-A', '--', '.'); if (g('diff', '--cached', '--name-only').trim()) g('commit', '-q', '--no-gpg-sign', '-m', says); };

export function update(mine) {
  const g = at(mine), torn = () => names(mine, '--diff-filter=U');
  if (busy(mine)) { const open = torn().filter(f => existsSync(join(mine, f)) && /^<<<<<<< /m.test(readFileSync(join(mine, f), 'utf8'))); if (open.length) return { again: true, took: 0, merged: [], torn: open.map(f => `${f}: <<<<<<< still in it`) }; save(mine, 'Merged by hand'); }
  save(mine, 'Before taking in what the others have landed'); g('fetch', '-q', 'origin', MAIN); const from = root(mine), theirs = names(mine, from, THEIRS), my = new Set(names(mine, from, 'HEAD')), both = theirs.filter(f => my.has(f));
  try { g('merge', '-q', '--no-edit', '--no-gpg-sign', THEIRS); return { took: theirs.length - both.length, merged: both, torn: [] }; }
  catch (e) { const t = torn(); if (!t.length) throw new Error(why(e)); return { took: theirs.length - both.length, merged: both.filter(f => !t.includes(f)), torn: t.map(f => `${f}: doesn't fit together, look for <<<<<<< in it. When it's right: --update once more`) }; }
}
// You've landed: many commits here are one commit there. Git has to be told that they're the same, or it holds your own
// change against you the next time you touch the same line. First what came before yours, then yours, which is here already.
export function landed(mine, files, id) {
  const g = at(mine); try { g('add', '--', ...files); if (names(mine, '--cached', '--', ...files).length) g('commit', '-q', '--no-gpg-sign', '--only', '-m', 'Landed', '--', ...files); g('fetch', '-q', 'origin', MAIN);
    try { g('merge', '-q', '--no-edit', '--no-gpg-sign', id + '^'); } catch (e) { if (busy(mine)) g('merge', '--abort'); return `what the others landed doesn't fit your unlanded work yet (${why(e)}): --update`; }
    const off = names(mine, id, 'HEAD', '--', ...files); if (off.length) return `${off.join(', ')} isn't here as it landed: --update`; g('merge', '-q', '-s', 'ours', '--no-gpg-sign', '-m', 'Landed as ' + id, id); return ''; } catch (e) { return `the clone didn't take note of it (${why(e)}): --update`; }
}
