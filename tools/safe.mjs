// How files get into the shared folder without stopping everybody else. Work in a copy of your own:
//   node tools/safe.mjs --copy <new folder>      makes one, and remembers what you started from (in .base)
//   node tools/safe.mjs --update <your copy>     takes in what the others have changed since. One copy for each is enough
//   node tools/safe.mjs --for hb-xxx "what the player sees now" <file> [<file> ...]
//                                                your files, as they are in your copy: tests them together with
//                                                what's in the shared folder now, and only then puts them in, all at once
//                                                and that's a commit of its own on the branch the shared folder stands on
//   node tools/safe.mjs --back <commit> --for hb-xxx "why"    takes one landing back, whatever has landed since; same test, a commit too
//   node tools/safe.mjs --dry <file> ...         only the test, puts nothing in
//   node tools/safe.mjs --landed                 what has come in since the folder was last closed, and what for
// A clone with a branch of your own instead of a copy: tools/clone.mjs. A trial.
// Exit code 0: in, 1: not in, 4: in, but git didn't take the commit; the next landing makes up for it.
// Only for whoever packs a release: --close "why" shuts the folder, waits until nobody is on his way in any more and says what
// has landed since the last time; --open. Both are lines in landings.jsonl next to the folder, as every landing is.
// They stay out if they break something, or if somebody has changed the shared file since you started from it. Then --update,
// look at what it merged, and again. (--seen <hash> instead, if you've merged by hand: it prints the hash.)
// Tested: both ways into the sim (levels first, run.js first), a second of every level in Node, and in Chrome the title and a
// second of every level with their views and their sound. That's enough for "it runs", not for "it's good": check.mjs is still yours to run.
// One at a time, and it waits in line by itself. It makes no copy for the test: Node and the page get the shared folder, with your files laid over it.
import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:net';
import { createServer as web } from 'node:http';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync, appendFileSync, copyFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, relative, resolve, normalize, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = join(dirname(fileURLToPath(import.meta.url)), '..'), av = process.argv.slice(2), say = (...a) => console.log(...a), stop = (...a) => { say(...a); process.exit(1); };
const sum = b => (b ? createHash('sha256').update(b).digest('hex').slice(0, 10) : 'none'), hash = f => sum(existsSync(f) && readFileSync(f)), LEAVE = new Set(['studio', 'undefined', '.base', '.git', 'node_modules']);
const parts = d => readdirSync(d).filter(n => !LEAVE.has(n) && (!n.startsWith('.') || n === '.github'));
// A clone: takes no space and no time, and what happens to one later doesn't touch the other. Elsewhere an ordinary copy.
const clone = (from, to) => { mkdirSync(to, { recursive: true }); const all = parts(from).map(n => join(from, n)); try { execFileSync('cp', ['-cR', ...all, to], { stdio: 'ignore' }); } catch { execFileSync('cp', ['-R', ...all, to]); } };

// An old copy may have an old one of these. The one in the shared folder knows today's rules.
{ const me = fileURLToPath(import.meta.url), was = join(here, '.base/tools/safe.mjs'), at = join(here, '.base/shared'), now = existsSync(at) && join(readFileSync(at, 'utf8'), 'tools/safe.mjs');
  if (now && existsSync(now) && hash(me) === hash(was) && hash(now) !== hash(me)) { try { execFileSync(process.execPath, [now, ...av], { stdio: 'inherit' }); process.exit(0); } catch (e) { process.exit(e.status || 1); } } }

// ---- The list of landings. It also says whether the folder is closed: the last word on that counts. Nothing in it is ever changed.
const home = existsSync(join(here, '.base/shared')) ? readFileSync(join(here, '.base/shared'), 'utf8') : resolve(here), LIST = join(home, '..', 'landings.jsonl');
const landings = () => (existsSync(LIST) ? readFileSync(LIST, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []), note = o => appendFileSync(LIST, JSON.stringify({ when: clock(), ...o }) + '\n');
const clock = (d = new Date(), p = n => String(n).padStart(2, '0')) => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
const closed = () => { const l = landings().findLast(e => e.closed || e.open); return l?.closed ? l : null; }, shut = l => `CLOSED since ${l.when.slice(11, 16)}: ${l.closed}`;
const since = (L, again) => { const last = L.findLastIndex((e, i) => e.closed && !(again && i >= again)); return L.slice(last + 1).filter(e => e.for).map(e => `  ${e.when.slice(11, 16)}  ${e.for.join(', ')}  ${e.says}  (${Object.keys(e.files).length} file${Object.keys(e.files).length === 1 ? '' : 's'}${e.commit ? ', ' + e.commit : e.commit === null && !L.some(q => q.late?.includes(e.when)) ? ', NOT COMMITTED' : ''})`).join('\n') || '  nothing'; };
// Every landing is a commit: only its own files, whatever else lies around in the folder. Not signed, by the owner's leave: nobody
// looks at these one by one, and their key would ask for them on the screen. Releases are. A limit all the same: nobody waits for git for ever.
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_(DIR|WORK_TREE|INDEX_FILE|OBJECT_DIRECTORY)$/.test(k))), git = (a, o = {}) => execFileSync('git', ['-C', home, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 25000, maxBuffer: 1 << 28, env, ...o });
const tracked = () => { try { return !!git(['ls-files', '--', 'src/main.js']).trim(); } catch { return false; } };
function commit(files, says) {
  try { git(['symbolic-ref', '-q', 'HEAD']); } catch { return { no: 'the shared folder stands on no branch' }; } for (const f of ['MERGE_HEAD', 'REVERT_HEAD', 'CHERRY_PICK_HEAD', 'rebase-merge']) if (existsSync(resolve(home, git(['rev-parse', '--git-path', f]).trim()))) return { no: 'somebody is in the middle of a merge there' };
  for (let k = 0; ; k++) try { git(['add', '--', ...files]); git(['commit', '-q', '--no-gpg-sign', '--only', '-m', says, '--', ...files]); return { id: git(['rev-parse', '--short', 'HEAD']).trim() }; }
    catch (e) { const why = e.code === 'ETIMEDOUT' ? 'git gave no answer for 25 s' : (e.stderr || e.message).trim().split('\n')[0]; if (!/index\.lock|cannot lock ref/.test(e.stderr || '') || k > 20) return { no: why }; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 400); }   // somebody else is committing, wait a moment
}
// Landings that are in but got no commit, because git was stuck or somebody came with an old safe.mjs: they get it now, before the
// next one, each its own, so that nothing is mixed into somebody else's. Two in the same file can't be told apart any more: one for both.
function catchUp() {
  const L = landings(), done = new Set(L.flatMap(e => e.late || [])), dirty = f => existsSync(join(home, f)) && !!git(['status', '--porcelain', '--', f]).trim(); let open = L.filter(e => e.for && !e.commit && !done.has(e.when)).map(e => ({ e, files: Object.keys(e.files).filter(dirty) })).filter(q => q.files.length);
  while (open.length) {
    const all = [open.shift()], files = new Set(all[0].files); for (let k; (k = open.findIndex(q => q.files.some(f => files.has(f)))) >= 0; ) { const [q] = open.splice(k, 1); all.push(q); q.files.forEach(f => files.add(f)); }
    const r = commit([...files], all.map(({ e }) => `${e.for.join(', ')}: ${e.says}`).join('\n\n')); if (!r.id) return; note({ late: all.map(q => q.e.when), commit: r.id }); say(`First the commit that was still missing: ${all.map(q => q.e.for.join(', ')).join(', ')} (${r.id})`);
  }
}
// One landing taken back: each of its files as it was before, with everything that has come in since left standing. What it made anew stays.
function undo(c) {
  let id; try { id = git(['rev-parse', '--verify', '-q', c + '^{commit}']).trim(); git(['merge-base', '--is-ancestor', id, 'HEAD']); } catch { stop(`NOT in. ${c} is no commit of this branch`); }
  const dir = join(tmpdir(), 'hbsafe-back'), show = (r, f) => { try { return git(['show', `${r}:./${f}`], { encoding: 'buffer' }); } catch { return null; } }, put = (n, b) => { const to = join(dir, n); mkdirSync(dirname(to), { recursive: true }); writeFileSync(to, b); return to; }, files = [], left = [], torn = [], now = [];
  for (const f of git(['diff-tree', '-r', '--name-only', '--no-renames', '--no-commit-id', '--relative', id + '^', id]).trim().split('\n').filter(f => f && !LEAVE.has(f.split('/')[0]))) {
    const before = show(id + '^', f), after = show(id, f), cur = existsSync(join(home, f)) ? readFileSync(join(home, f)) : null; if (!before) { left.push(f); continue; } if (cur?.equals(before)) continue; let to = before;
    if (after && cur && !cur.equals(after)) { try { to = /\.(m?js|css|html|md|json)$/.test(f) ? execFileSync('git', ['merge-file', '-p', put('.merge/now', cur), put('.merge/after', after), put('.merge/before', before)], { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 28 }) : null; } catch { to = null; } if (!to) { torn.push(`${f}, changed since by:\n${git(['log', '--format=      %h %s', `${id}..HEAD`, '--', f]).trimEnd()}`); continue; } }
    put('game/' + f, to); files.push(f); now.push(hash(join(home, f)));
  }
  if (torn.length) stop(`NOT in. What came later builds on it:\n  ${torn.join('\n  ')}\nTake those back first, or change it by hand in your copy`); if (!files.length) stop(`Nothing to take back: ${left.length ? `${c} only made new files (${left.join(', ')})` : 'its files are as they were before it'}`);
  say(`Taking back ${git(['log', '-1', '--format=%h %s', id]).trim()}`); if (left.length) say(`These were new then and stay, nothing is deleted here: ${left.join(', ')}`); return { dir: join(dir, 'game'), files, now, id: id.slice(0, 7) };
}
// One at a time: whoever has this door open is at it. It shuts by itself, whatever happens to him.
const door = async () => { for (let told = 0, t = Date.now(); ; ) { const s = createServer(); if (await new Promise(ok => { s.once('error', () => ok(false)); s.listen(DOOR, '127.0.0.1', () => ok(true)); })) return s; if (Date.now() - t > 1000 && !told++) say('somebody else is putting something in, waiting ...'); if (Date.now() - t > 300000) stop('waited five minutes for the others: NOT in, try again'); await new Promise(ok => setTimeout(ok, 300)); } };
const DOOR = +(process.env.SAFE_DOOR || 47311);
// The trial with clones is decided by counting: who was turned away and why, and how many merges had to be done by hand.
const C = await import('./clone.mjs').catch(() => ({ is: () => false })), count = (o, dir) => note({ ...o, how: C.is(dir) ? 'clone' : 'copy' });
const tried = f => { try { return f(); } catch (e) { stop(`NOT done. ${e.message}`); } };
if (av[0] === '--clone') { const to = tried(() => C.make(home, resolve(av[1] || stop('--clone <new folder> <your name>')), av[2])); say(`Your clone: ${to}, branch work/${av[2]}. Commit there as you like. Then: node ${join(resolve(home), 'tools/safe.mjs')} --for hb-xxx "what the player sees now" ${to}`); process.exit(0); }
if (av[0] === '--update' && av[1] && C.is(resolve(av[1]))) {
  const { took, merged, torn, again } = tried(() => C.update(resolve(av[1]))); if (!again && (took || merged.length || torn.length)) count({ update: took, merged: merged.length, torn: torn.length }, resolve(av[1]));
  say(`${took} files brought up to date`); if (merged.length) say(`Merged, look at them:\n  ${merged.join('\n  ')}`); if (torn.length) say(`YOURS TO DECIDE:\n  ${torn.join('\n  ')}`); process.exit(torn.length ? 1 : 0);
}
if (av[0] === '--landed') { const c = closed(); say(`${c ? shut(c) : 'Open'}. Landed since it was last closed:\n${since(landings(), 0)}`); process.exit(0); }
if (av[0] === '--open') { if (!closed()) stop('It is open'); note({ open: true }); say('Open again'); process.exit(0); }
if (av[0] === '--close') {
  if (!av[1] || av[1].startsWith('--')) stop('--close "why": that\'s what everybody will read'); note({ closed: av[1] });   // from this moment nobody gets in, not even who is being tested
  await door(); const L = landings(); say(`Closed, and nobody is on his way in any more. Landed since the last time:\n${since(L, L.findLastIndex(e => e.closed))}`); process.exit(0);
}

if (av[0] === '--copy') {
  const to = resolve(av[1] || stop('node tools/safe.mjs --copy <new folder>')); if (existsSync(to) && readdirSync(to).length) stop(`${to} isn't empty`); if (existsSync(join(here, '.base'))) stop('This is a copy already. Make a new one from the shared folder: ' + readFileSync(join(here, '.base/shared'), 'utf8'));
  clone(here, to); clone(to, join(to, '.base')); writeFileSync(join(to, '.base/shared'), resolve(here)); say(`Your copy: ${to}\nWork there. Then: node ${join(resolve(here), 'tools/safe.mjs')} ${to}/src/...`); process.exit(0);
}
// Everything the others have changed comes into your copy. Where you've changed the same file, the two are merged; where that
// doesn't work out, git's marks stand in your file and you decide.
if (av[0] === '--update') {
  const to = resolve(av[1] || stop('node tools/safe.mjs --update <your copy>')), from = existsSync(join(to, '.base/shared')) ? readFileSync(join(to, '.base/shared'), 'utf8') : stop(`${to} isn't a copy made by --copy`), files = d => readdirSync(d, { withFileTypes: true }).flatMap(e => (LEAVE.has(e.name) || e.name.startsWith('.') ? [] : e.isDirectory() ? files(join(d, e.name)) : [join(d, e.name)]));
  let took = 0; const merged = [], torn = []; for (const p of files(from)) {
    const f = relative(from, p), mine = join(to, f), base = join(to, '.base', f), now = hash(p), was = hash(base), me = hash(mine); if (now === was) continue;
    for (const q of [mine, base]) mkdirSync(dirname(q), { recursive: true });
    if (me === was || me === now) { copyFileSync(p, mine); took++; } else if (was === 'none' || !/\.(m?js|css|html|md|json)$/.test(f)) { torn.push(`${f}: ${was === 'none' ? 'you both have a new file of that name' : 'you both changed it, and it can\'t be merged'}. Yours is still there, theirs is ${p}`); continue; }
    else try { execFileSync('git', ['merge-file', '-L', 'yours', '-L', 'before', '-L', 'theirs', mine, base, p]); merged.push(f); } catch { torn.push(`${f}: doesn't fit together, look for <<<<<<< in it`); }
    copyFileSync(p, base);
  }
  if (took || merged.length || torn.length) count({ update: took, merged: merged.length, torn: torn.length }, to);
  say(`${took} files brought up to date`); if (merged.length) say(`Merged, look at them:\n  ${merged.join('\n  ')}`); if (torn.length) say(`YOURS TO DECIDE:\n  ${torn.join('\n  ')}`); process.exit(torn.length ? 1 : 0);
}
const seen = av.includes('--seen') ? av.splice(av.indexOf('--seen'), 2)[1].split(',') : [], dry = av.includes('--dry') && av.splice(av.indexOf('--dry'), 1);   // --dry: only the test
const take = av.includes('--back') ? av.splice(av.indexOf('--back'), 2)[1] || stop('--back <commit>') : null;
// What for? Whoever packs the release reads it, and later the commit will say it.
const what = av.includes('--for') ? av.splice(av.indexOf('--for'), 3) : null, USE = '--for hb-xxx "what the player sees now" <files>\nNo number yet? bd --no-daemon create "..." -t task. Nothing to see for a player? Then say what it does for us.';
if (!what && !dry && (take || av.length && !av[0].startsWith('-'))) stop(`NOT in. Every landing says what it's for:\n  ${USE}`);
if (what) {
  const [, ids = '', says = ''] = what; if (!/^\w+-[\w.]+(,\w+-[\w.]+)*$/.test(ids)) stop(`NOT in. "${ids}" is no backlog number:\n  ${USE}`); if (existsSync(says) || says.trim().split(/\s+/).length < 3) stop(`NOT in. "${says}" is no sentence:\n  ${USE}`); if (/\/Users\/|\/private\/|\w@\w/.test(says)) stop('NOT in. No private paths or addresses in that sentence: it will be read by everybody');
  for (const id of ids.split(',')) { let out; try { out = execFileSync('bd', ['--no-daemon', 'show', id, '--json'], { cwd: join(home, '..'), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 10000 }); } catch (e) { out = (e.stdout || '') + (e.stderr || '') || String(e.code || e.message); }
    let q = null; try { q = JSON.parse(out)[0]; } catch { /* no answer like that */ } if (q) { if (q.status === 'closed') say(`(${id} is closed already: ${q.title})`); } else if (!out.trim() || /no issue found|not found/i.test(out)) stop(`NOT in. There is no ${id} in the backlog`); else say(`(couldn't ask the backlog about ${id}: ${out.trim().split('\n')[0].slice(0, 100)})`); }
}
if (!take && (!av.length || av[0].startsWith('-'))) stop(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\nimport')[0].replace(/^\/\/ ?/gm, ''));

// A whole clone: everything in it that isn't landed yet.
if (!take && av.length === 1 && C.is(resolve(av[0]))) { const dir = resolve(av[0]), { files, gone } = tried(() => C.yours(dir)); if (gone.length) say(`Gone in your clone, stays in the shared folder: ${gone.join(', ')}`); if (!files.length) stop('Nothing to do: everything in your clone has landed'); say(`Yours: ${files.join(', ')}`); av.splice(0, 1, ...files.map(f => join(dir, f))); }
// Whose copy is it, and which file?
const top = f => { let d = dirname(resolve(f)); while (!existsSync(join(d, 'src/main.js'))) { if (d === dirname(d)) stop(`${f} isn't in a copy of the game`); d = dirname(d); } return d; };
const old = take && undo(take), mine = old ? old.dir : top(av[0]), shared = home, files = old ? old.files : [...new Set(av.map(f => relative(mine, resolve(f))))]; if (old) seen.push(...old.now);
if (resolve(mine) === resolve(shared)) stop('That is the shared folder itself. Work in a copy: node tools/safe.mjs --copy <new folder>');
for (const f of files) { if (f.startsWith('..')) stop(`${f}: all files of one call have to come from one copy`); if (!existsSync(join(mine, f))) stop(`${f} isn't there`); if (LEAVE.has(f.split('/')[0])) stop(`${f}: not this folder`); }

// Has the shared file changed since? Then somebody's work would be lost.
const moved = () => files.flatMap(f => { const now = hash(join(shared, f)), base = C.is(mine) ? sum(C.start(mine, f)) : existsSync(join(mine, '.base')) ? hash(join(mine, '.base', f)) : 'unknown', me = hash(join(mine, f)); if (now === base || now === me || seen.includes(now)) return [];
  return [now === 'none' ? `${f}: gone from the shared folder since you made your copy` : base === 'none' ? `${f}: somebody else has made a file of that name (${now})` : base === 'unknown' ? `${f}: I don't know which version you started from. Compare it with the shared one, take in what's missing, then --seen ${now}` : `${f}: changed by somebody else since you started (${base}, now ${now}).\n    node ${join(resolve(shared), 'tools/safe.mjs')} --update ${mine}\n    then look at it, and again`]; });

// The shared folder as it will be: yours, held in memory, lie over what's there.
const over = new Map(files.map(f => [f, readFileSync(join(mine, f))])), as = new Map(files.map(f => [f, hash(join(mine, f))]));
const LAID = laid => (laid ? `import { registerHooks } from 'node:module'; import { readFileSync } from 'node:fs'; const LAID = new Map(${JSON.stringify(files.filter(f => /\.m?js$/.test(f)).map(f => [pathToFileURL(join(resolve(shared), f)).href, join(mine, f)]))}); registerHooks({ resolve(s, c, next) { if (/^[./]|^file:/.test(s) && c.parentURL) { const url = new URL(s, c.parentURL).href; if (LAID.has(url)) return { url, format: 'module', shortCircuit: true }; } return next(s, c); }, load(url, c, next) { return LAID.has(url) ? { format: 'module', source: readFileSync(LAID.get(url), 'utf8'), shortCircuit: true } : next(url, c); } });\n` : '');
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.m4a': 'audio/mp4', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const show = laid => new Promise(ok => { const s = web((q, r) => { try { let f = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).slice(1) || 'index.html'; const b = laid && over.get(f) || readFileSync(join(shared, f)); r.writeHead(200, { 'content-type': TYPE[extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(b); } catch { r.writeHead(404); r.end('not found'); } }).listen(0, '127.0.0.1', () => ok(s)); });
const run = (args, sec, cwd) => new Promise(done => { const c = spawn(process.execPath, args, { cwd }); let out = ''; c.stdout.on('data', d => { out += d; }); c.stderr.on('data', d => { out += d; }); const t = setTimeout(() => { out += `\nWRONG no answer for ${sec} s`; c.kill('SIGKILL'); }, sec * 1000); c.on('close', code => { clearTimeout(t); done({ code, out }); }); });
// What's wrong with the game in this folder? Every complaint on a line of its own.
const SIM = (first, then, play) => `const say = (w, e) => { console.log('WRONG ' + w + ': ' + [e.message.split('\\n')[0], ...(e.stack || '').split('\\n').filter(l => /src\\//.test(l)).slice(0, 2).map(l => l.trim())].join(' ').replaceAll(process.cwd() + '/', '').replaceAll('file://', '')); }; try { const A = await import('./src/${first}'), B = await import('./src/${then}'), { LEVELS } = A.LEVELS ? A : B, { Run } = A.Run ? A : B; if (${play}) for (const id in LEVELS) try { const r = new Run(LEVELS[id](), { seed: 3 }); for (let k = 0; k < 120; k++) { r.step({ x: 1, y: 0, fire: true, jump: k % 60 < 20 }); r.events.length = 0; } if (!Number.isFinite(r.p.x + r.p.y)) throw new Error('RIG has no place'); } catch (e) { say(id + ' in Node', e); } } catch (e) { say('${first} first', e); }`;
const PAGE = port => `import { chromium } from ${JSON.stringify(join(resolve(here), 'tools/browser.mjs'))}; const { LEVELS } = await import('./src/levels/index.js');
  const within = (sec, what, f) => Promise.race([f, new Promise((_, no) => setTimeout(() => no(new Error(what + ': no answer for ' + sec + ' s')), sec * 1000))]), told = new Set(), say = t => { t = t.replace(/http:\\/\\/127[^/]*\\//g, '').slice(0, 260); if (!told.has(t)) { told.add(t); console.log('WRONG ' + t); } };
  const port = ${port}, b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] }), all = Object.keys(LEVELS);
  const lane = async (list, title) => { let at = 'title'; const p = await b.newPage({ viewport: { width: 480, height: 270 } }); p.on('pageerror', e => say(at + ': ' + e.message + ' ' + ((e.stack || '').split('\\n')[1] || '').trim())); p.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/^Failed to load resource/.test(m.text())) say(at + ': ' + m.text()); }); p.on('response', r => { if (r.status() >= 400) say(at + ': ' + r.status() + ' ' + r.url()); });
    try { await within(25, 'title', (async () => { await p.goto('http://127.0.0.1:' + port + '/' + (title ? '' : '?level=' + list.at(-1)), { waitUntil: 'commit' }); await p.waitForFunction(() => document.documentElement?.dataset.ready === '1', null, { timeout: 20000 }).catch(() => { throw new Error('title: never became ready'); }); await p.evaluate(() => HB.sound.wake?.()); if (title) await p.waitForTimeout(700); })());
      for (const l of list) { at = l; await within(25, l, p.evaluate(async l => { HB.ui.hideTitle(); HB.start(l); HB.run.god = true; HB.advance(1, { x: 1, fire: true }); await new Promise(ok => setTimeout(ok, 120)); if (HB.run.level.id !== l) throw new Error('is ' + HB.run.level.id); }, l)); } } catch (e) { say(e.message.startsWith(at) ? e.message.split('\\n')[0] : at + ': ' + e.message.split('\\n')[0].replace('page.evaluate: ', '')); } };
  const half = Math.ceil(all.length / 2); await Promise.all([lane(all.slice(0, half), true), lane(all.slice(half))]); await Promise.race([b.close(), new Promise(ok => setTimeout(ok, 3000))]); process.exit(0);`;
async function wrong(laid) {
  // The game doesn't load our tools, so nothing below would notice a broken one. And a broken safe.mjs would lock everybody out.
  if (laid) { const no = []; for (const f of files.filter(f => /^tools\/.*\.m?js$/.test(f))) { const r = await run(f === 'tools/safe.mjs' ? [join(mine, f), '--landed'] : ['--check', join(mine, f)], 20, shared); if (r.code) no.push(`${f}: ${(/^\w*Error: .*$/m.exec(r.out)?.[0] || r.out.trim().split('\n')[0] || 'no answer').slice(0, 200)}`); } if (no.length) return no; }
  const js = ['--input-type=module', '-e'], sims = [[SIM('levels/index.js', 'sim/run.js', true)], [SIM('sim/run.js', 'levels/index.js', false)]], bad = [];
  const take = (r, what) => { const l = [...r.out.matchAll(/^WRONG (.*)$/gm)].map(m => m[1]); if (!l.length && r.code) l.push(`${what}: ${r.out.trim().split('\n').slice(-3).join(' ').slice(0, 300)}`); bad.push(...l); };
  for (const r of await Promise.all(sims.map(([s]) => run([...js, LAID(laid) + s], 40, shared)))) take(r, 'Node'); if (bad.length) return bad;   // no page would start
  const srv = await show(laid); take(await run([...js, LAID(laid) + PAGE(srv.address().port)], 70, shared), 'the page'); srv.closeAllConnections(); srv.close(); return [...new Set(bad)];
}

const locked = () => { const c = !dry && closed(); if (c) stop(`NOT in. ${shut(c)}\nYour files are still in your copy. When it's open again: the same line once more.`); }; locked();
const t0 = Date.now(), s = await door(); locked(); const list = files.join(', '); const no = moved(); if (no.length) { if (!dry) count({ no: 'moved', files }, mine); stop(`NOT in.\n  ${no.join('\n  ')}`); }
const same = files.filter(f => hash(join(mine, f)) === hash(join(shared, f))); if (same.length === files.length) stop(`Nothing to do: ${list} ${files.length > 1 ? 'are' : 'is'} in the shared folder just like that`);
const bad = await wrong(true);
if (bad.length) { // Is it him, or was it broken before?
  const before = await wrong(false), key = q => q.replace(/[\d.]+/g, '#'), old = new Set(before.map(key)), his = bad.filter(q => !old.has(key(q)));
  if (!dry) count({ no: his.length || !before.length ? 'broken' : '', theirs: before.length, files }, mine);
  if (his.length || !before.length) stop(`NOT in: ${list} (${((Date.now() - t0) / 1000).toFixed(1)} s)\n  ${his.concat(his.length ? [] : bad).slice(0, 12).join('\n  ')}${before.length ? `\nAnd without your files the shared folder has this already:\n  ${before.slice(0, 6).join('\n  ')}` : ''}`);
  say(`Not yours, the shared folder has this already:\n  ${bad.slice(0, 6).join('\n  ')}`);
}
locked(); const late = [...moved(), ...files.filter(f => hash(join(mine, f)) !== as.get(f)).map(f => `${f}: you changed it while it was being tested`)]; if (late.length) { if (!dry) count({ no: 'moved', files }, mine); stop(`NOT in.\n  ${late.join('\n  ')}`); }
if (dry) { say(`Clean: ${list} (${((Date.now() - t0) / 1000).toFixed(1)} s). --dry, so nothing was put in`); process.exit(0); }
// First everything next to its place, then all names at once: nobody ever sees half a file or half a change.
if (tracked()) catchUp(); const dirty = tracked() ? files.filter(f => { try { return existsSync(join(shared, f)) && git(['status', '--porcelain', '--', f]).trim(); } catch { return false; } }) : [];
const change = Object.fromEntries(files.map(f => [f, [hash(join(shared, f)), as.get(f)]])), put = files.map(f => { const to = join(shared, f), next = join(dirname(to), `.${process.pid}-${f.split('/').at(-1)}`); mkdirSync(dirname(to), { recursive: true }); writeFileSync(next, over.get(f), existsSync(to) ? { mode: statSync(to).mode } : {}); return [next, to]; }); for (const [next, to] of put) renameSync(next, to);
if (existsSync(join(mine, '.base')) && !C.is(mine)) for (const f of files) { mkdirSync(dirname(join(mine, '.base', f)), { recursive: true }); writeFileSync(join(mine, '.base', f), over.get(f)); }
const ids = what[1].split(','), done = tracked() ? commit(files, `${ids.join(', ')}: ${what[2].trim()}${old ? ` (takes back ${old.id})` : ''}`) : null;
note({ for: ids, says: what[2].trim(), files: change, ...(done && { commit: done.id || null }), ...(C.is(mine) && { how: 'clone' }), ...(old && { back: old.id }) });
if (dirty.length) say(`Somebody had changed ${dirty.join(', ')} there without landing it. That is in this commit too: look at it`);
if (done?.no) say(`In, but NOT COMMITTED: ${done.no}\nThe files are in place and tested. Tell the lead, this landing still needs its commit`);
say(`In: ${list} (${done?.id ? done.id + ', ' : ''}${((Date.now() - t0) / 1000).toFixed(1)} s)`); if (done?.id && C.is(mine)) { const no = C.landed(mine, files, done.id); if (no) say(`In your clone: ${no}`); } s.close(); process.exit(done?.no ? 4 : 0);
