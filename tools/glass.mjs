// The game on an iPad's glass: WebKit, touch, 1180x820, and it takes itself for a tablet. What a desk never shows.
//   node tools/glass.mjs <folder> [itch rash ...]   a bot climbs, and at every new sign, card and boss phase the page measures its own
//                                                   words: cut off, too small, under a button, under a thumb, on top of others. With a picture
//   node tools/glass.mjs thumbs                     two touch points at the buttons' own places do what the bosses ask for: duck and shoot,
//                                                   slide, throw a way, take in passing, jump while aiming. RIG says what came of it
// Some of what it lists is meant to be: CHECKPOINT hangs in the level and may lie anywhere, a card's small line starts under the stick.
// To turn the page upright, open it without isMobile: Playwright's mobile WebKit keeps the old shape. And no browser tells how a real
// iPad runs it, or where a real hand holds it.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { visit, speed, launch, serve } from './fast.mjs';
import { pack } from './pack.mjs';
import { ORDER } from '../src/levels/index.js';
const PAD = { w: 1180, h: 820, screen: { width: 820, height: 1180 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, userAgent: 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' };
const [dir, ...some] = process.argv.slice(2); if (!dir) { console.log('node tools/glass.mjs <folder> [levels], or node tools/glass.mjs thumbs'); process.exit(2); }

function MEASURE() {
  const W = innerWidth, H = innerHeight, CM = 52, seen = e => { for (let q = e; q && q !== document.body; q = q.parentElement) { const c = getComputedStyle(q); if (c.visibility === 'hidden' || c.display === 'none' || +c.opacity < .15) return false; } return true; };
  const leaf = [], add = e => { const r = document.createRange(); r.selectNodeContents(e); const b = r.getBoundingClientRect(); if (b.width < 2 || b.height < 2 || !seen(e)) return; const k = e.offsetHeight ? e.getBoundingClientRect().height / e.offsetHeight : 1; leaf.push({ e, t: e.textContent.trim().replace(/\s+/g, ' ').slice(0, 60), box: ['hud', 'near', 'say', 'card', 'title', 'done', 'pause', 'turn', 'cut'].find(i => e.closest('#' + i)) || '', l: b.left, r: b.right, a: b.top, b: b.bottom, px: parseFloat(getComputedStyle(e).fontSize) * (k > .2 && k < 5 ? k : 1) }); };
  const line = document.querySelector('#say .line'); if (line && seen(line)) { const q = [...line.querySelectorAll('*')].find(e => [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim())) || line, up = q.parentElement !== line ? q.parentElement : q; add(up); }
  for (const e of document.querySelectorAll('#hud *,#near *,#card *,#title *,#done *,#pause *,#turn *')) if ([...e.childNodes].some(n => n.nodeType === 3 && n.data.trim())) add(e);
  const T = HB.ui.touch, on = getComputedStyle(document.querySelector('#touch')).display !== 'none' && getComputedStyle(document.querySelector('#touch')).visibility !== 'hidden', out = [], say = (o, what) => out.push(`${what}: "${o.t}" (${o.box}, ${o.px.toFixed(0)} px, ${o.l.toFixed(0)}-${o.r.toFixed(0)} x ${o.a.toFixed(0)}-${o.b.toFixed(0)})`);
  // How far a circle reaches into a box.
  const into = (o, x, y, r) => r - Math.hypot(Math.max(o.l - x, 0, x - o.r), Math.max(o.a - y, 0, y - o.b));
  for (const o of leaf) {
    if (o.e.closest('.slab .big') || o.r < 0 || o.l > W || o.b < 0 || o.a > H) continue;   // the level's own word is meant to run over the edges; and what hangs far outside is nobody's business
    if (o.l < -2 || o.r > W + 2 || o.a < -2 || o.b > H + 2) say(o, 'CUT OFF'); if (o.px < 13) say(o, 'SMALL');
    if (on) for (const [k, a] of Object.entries(T.at)) { const d = into(o, a.x, a.y, a.r); if (d > 6) { say(o, 'UNDER ' + k.toUpperCase()); break; } }
    // A thumb: its tip where it rests, and the rest of it down and out to the edge.
    if (on) for (const k of ['stick', 'jump']) { const a = T.at[k], s = a.x < W / 2 ? -1 : 1; let d = -9; for (let i = 0; i < 6; i++) d = Math.max(d, into(o, a.x + s * i * 38, a.y + i * 26, .95 * CM)); if (d > 8) { say(o, 'UNDER THE ' + (s < 0 ? 'LEFT' : 'RIGHT') + ' THUMB'); break; } }
  }
  for (let i = 0; i < leaf.length; i++) for (let j = i + 1; j < leaf.length; j++) { const a = leaf[i], b = leaf[j]; if (a.e.closest('.slab') || b.e.closest('.slab')) continue; if (a.e.contains(b.e) || b.e.contains(a.e)) continue; const x = Math.min(a.r, b.r) - Math.max(a.l, b.l), y = Math.min(a.b, b.b) - Math.max(a.a, b.a); if (x > 5 && y > 5 && y > .22 * Math.min(a.b - a.a, b.b - b.a)) out.push(`ON TOP OF EACH OTHER: "${a.t}" (${a.box}) and "${b.t}" (${b.box}), ${x.toFixed(0)}x${y.toFixed(0)}`); }
  return { out, words: leaf.map(o => `${o.box}:${o.t}`) };
}

async function walk(b, url, level) {
  const D = join(dir, level), log = [], t0 = Date.now(); mkdirSync(D, { recursive: true }); const p = await visit(b, url, { ...PAD, query: `?level=${level}&god&card` });
  try {
    await p.evaluate(() => { HB.ui.touch.input.scheme = 'touch'; }); await speed(p, { seed: 8, every: 10, human: 'average' });
    await p.evaluate(m => { window.MEASURE = new Function('return ' + m)(); const seen = new Set(); let t = 0;
      window.WALK = async () => { for (let i = 0; i < 24; i++) { await FAST.until('time', .25, 60, false); t += .25; const r = HB.run, b = r.boss, g = [], put = (k, v) => { const s = k + ':' + v; if (v && !seen.has(s)) { seen.add(s); g.push(s); } };
        if (b) put('boss', [b.k, b.stage ?? '', b.phase ?? b.f?.st ?? ''].join(' ')); put('line', document.querySelector('#say .line')?.textContent.trim()); put('state', HB.ui.state); if (document.querySelector('#card .slab')) put('card', document.querySelector('#card').textContent.slice(0, 40)); if (r.checkpoint.i >= 0) put('point', String(r.checkpoint.i));
        for (const e of document.querySelectorAll('#near b,#near i,#near span,#hud .word,#hud .name,#hud .boss')) { const s = e.textContent.trim().replace(/[\d:.,]+/g, '#'); if (s && s.length < 70 && getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e).opacity > .3) put('sign', s); }
        if (g.length || r.won || HB.ui.state === 'done') return { g, t, x: +r.p.x.toFixed(1), y: +r.p.y.toFixed(1), won: !!r.won, state: HB.ui.state, ending: !!r.ending }; } return { g: [], t, x: +HB.run.p.x.toFixed(1), y: +HB.run.p.y.toFixed(1), won: !!HB.run.won, state: HB.ui.state, ending: !!HB.run.ending }; }; }, MEASURE.toString());
    let n = 0; for (let done = 0; done < 2;) {
      const s = await p.evaluate(() => WALK()), over = s.state === 'done' || s.state === 'title'; if (over) done++;
      if (s.g.length || over) { await p.waitForTimeout(450); const m = await p.evaluate(() => MEASURE()), f = over || m.out.length || s.g.some(q => /^(boss|card|state|sign)/.test(q)) ? `${String(n++).padStart(3, '0')}.jpg` : ''; if (f) await p.screenshot({ path: join(D, f), type: 'jpeg', quality: 80 }); log.push({ f, ...s, ...m }); }
      if (s.t > 700 || Date.now() - t0 > 540000) { console.log(`  ${level}: gave up after ${s.t} s of play at ${s.x},${s.y}`); break; }
    }
    const told = new Set(); console.log(`${level}: ${log.length} moments, ${n} pictures in ${D}`); for (const e of log) for (const o of e.out) { const k = o.replace(/\d+/g, '#').slice(0, 70); if (!told.has(k)) { told.add(k); console.log(`  ${e.f} ${o}`); } }
    if (p.bad.size) console.log('  the page complains:', [...p.bad].join(' | '));
  } finally { writeFileSync(join(D, 'log.json'), JSON.stringify(log, null, 1)); await p.context().close(); }
}

async function thumbs(b, url) {
  const p = await visit(b, url, { ...PAD, query: '?level=itch&god&at=50,11' }); await p.waitForTimeout(1500);
  const out = await p.evaluate(async () => {
    const T = HB.ui.touch, F = new Map(), out = [], wait = ms => new Promise(ok => setTimeout(ok, ms)), send = (type, ch) => { const e = new Event(type, { bubbles: true, cancelable: true }); const list = [...F.values()]; Object.defineProperty(e, 'touches', { value: list }); Object.defineProperty(e, 'changedTouches', { value: ch }); document.querySelector('#touch').dispatchEvent(e); };
    const down = (id, x, y) => { const t = { identifier: id, clientX: x, clientY: y }; F.set(id, t); send('touchstart', [t]); }, up = id => { const t = F.get(id); F.delete(id); send('touchend', [t]); };
    const go = async (id, x, y, ms = 60) => { const t = F.get(id), x0 = t.clientX, y0 = t.clientY, n = Math.max(1, Math.round(ms / 12)); for (let i = 1; i <= n; i++) { F.set(id, { identifier: id, clientX: x0 + (x - x0) * i / n, clientY: y0 + (y - y0) * i / n }); send('touchmove', [F.get(id)]); await wait(12); } };
    const all = () => { for (const id of [...F.keys()]) up(id); }, A = T.at, run = () => HB.run, P = () => HB.run.p, still = async () => { all(); await wait(700); };
    const shots = [], on = HB.view.on; HB.view.on = function (e, r) { if (e.type === 'purge') shots.push(['purge', +P().aim.toFixed(2)]); return on.call(this, e, r); };
    const ok = (name, yes, more) => out.push(`${yes ? 'yes ' : 'NO  '} ${name}: ${more}`), L = A.stick, R = A.fire, J = A.jump, U = A.purge, D = A.dash; const full = c => { const r = run(); r.cells.length = 0; r.cells.push(...c); r.regun?.(); };
    run().foes.length = 0; run().director.waves = []; run().pickups.length = 0; await still();
    down(1, L.x, L.y); await go(1, L.x, L.y + 60); await wait(120); ok('duck', P().crouch, `crouch ${P().crouch}`);
    down(2, R.x, R.y); await go(2, R.x + 40, R.y - 40); await wait(200); ok('duck and shoot up at the same time', P().crouch && P().held.fire && P().aim > .3, `crouch ${P().crouch}, fires ${P().held.fire}, aim ${P().aim.toFixed(2)}`); await still();
    P().x = 45.5; await wait(200); down(1, L.x, L.y); await go(1, L.x + 60, L.y); await wait(330); await go(1, L.x + 48, L.y + 62, 50); let slid = 0; for (let i = 0; i < 12; i++) { await wait(16); slid = Math.max(slid, P().slide); } ok('slide under, out of a run', slid > 0, `slide ${slid.toFixed(2)}`); await still();
    for (const ms of [120, 300, 500, 740]) for (const [name, dx, dy, good] of [['down', 0, 55, a => a < -1.1], ['up', 0, -55, a => a > 1.1], ['left', -55, 0, a => Math.abs(Math.abs(a) - Math.PI) < .5]]) {
      P().x = 50; full(['R', 'S']); await wait(200); shots.length = 0; down(2, R.x, R.y); await go(2, R.x + dx, R.y + dy, 80); await wait(150); up(2); const t = performance.now(); while (performance.now() - t < ms) await wait(4); const real = performance.now() - t; down(3, U.x, U.y); await wait(60); up(3); await wait(120); const s = shots[0]; ok(`throw ${name}, thumb ${real.toFixed(0)} ms in the air`, s && good(s[1]), s ? `aim ${s[1]}` : 'nothing thrown'); await still(); }
    { P().x = 50; full(['R', 'S']); await wait(200); shots.length = 0; down(2, R.x, R.y); await go(2, R.x, R.y - 55, 80); await wait(150); up(2); await wait(950); down(3, U.x, U.y); await wait(60); up(3); await wait(200); ok('throw a second later: straight ahead again', shots.length === 1 && Math.abs(shots[0][1]) < .3, JSON.stringify(shots[0])); await still(); }
    full(['R', 'S']); await wait(200); shots.length = 0; down(1, L.x, L.y); await go(1, L.x, L.y - 60); await wait(150); down(3, U.x, U.y); await wait(60); up(3); await wait(120); ok('throw where the stick points (up)', shots[0]?.[1] > 1, JSON.stringify(shots[0])); await still();
    down(2, R.x, R.y); await go(2, R.x - 45, R.y - 20); down(1, L.x, L.y); await wait(100); await go(1, L.x, L.y - 60, 40); let vy = 0, f = false; for (let i = 0; i < 10; i++) { await wait(16); vy = Math.max(vy, P().vy); f ||= P().held.fire; } ok('jump (flick up) while aiming', vy > 5 && f, `vy ${vy.toFixed(1)}, fires ${f}`); await still();
    down(3, J.x, J.y); await go(3, J.x + 50, J.y - 30, 90); await wait(80); ok('jump and aim with one thumb', !P().on && P().held.fire, `in the air ${!P().on}, fires ${P().held.fire}`); await still();
    // Take a cell with a full gun: standing in the ring, and in passing.
    const ring = (x, el) => { const p = P(); run().pickups.length = 0; run().pickups.push({ x, y: p.y + 1, el, vx: 0, vy: 0, t: 0, cap: true, loose: false, life: 99, swap: 0, h: .8, x0: x, y0: p.y + 1 }); };
    P().x = 50; full(['R', 'S']); ring(50.4, 'A'); await wait(300); down(1, L.x, L.y); await go(1, L.x, L.y + 55); await wait(350); ok('take: standing in the ring, stick down', run().cells.includes('A'), run().cells.join('')); await still();
    P().x = 46.5; full(['R', 'S']); ring(50.5, 'A'); await wait(200); down(1, L.x, L.y); await go(1, L.x + 60, L.y); for (let i = 0; i < 200 && P().x < 49.6; i++) await wait(8); await go(1, L.x + 60, L.y + 32, 40); await go(1, L.x + 60, L.y + 4, 40); await wait(300); ok('take: in passing, a dip of the stick', run().cells.includes('A'), `${run().cells.join('')} at x ${P().x.toFixed(1)}`); await still();
    P().x = 48; const x0 = P().x; down(4, D.x, D.y); await wait(60); up(4); await wait(150); ok('dash (shakes a wing off)', Math.abs(P().x - x0) > 1.5, `${(P().x - x0).toFixed(1)} m`); await still();
    return out;
  }); console.log(out.join('\n')); if (p.bad.size) console.log('the page complains:', [...p.bad].join(' | ')); if (out.some(l => l.startsWith('NO'))) process.exitCode = 1;
}

const site = await serve(pack().site), b = await launch('webkit');
try { if (dir === 'thumbs') await thumbs(b, site.url); else for (const l of some.length ? some : ORDER) await walk(b, site.url, l); } finally { await b.close(); site.close(); }
