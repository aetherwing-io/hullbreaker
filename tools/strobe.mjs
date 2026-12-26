// Does anything flicker so fast and so large that it's dangerous for people with photosensitive epilepsy? The bot plays, every
// picture is measured (60 a second), and what counts is light, not detail: the picture in 32 x 18 patches, the average brightness of each.
// A flash is a patch going up by a tenth of full white and down again (or the other way round), the darker end below .8; red
// has its own count, because saturated red is worse. Too much is more than three flashes within any second, and too large is:
//   2.8 % of the picture   the limit for web pages (WCAG 2.3.1, somebody close to a screen)
//   2 %                    our own rule
//   25 %                   the limit for television (somebody across the room)
// Only what flashes at the same time counts, so that things rushing past don't. The areas are steps: 10 % means 10 to 15. The picture is measured without words and bars. Not a certified test.
//   node tools/strobe.mjs shock [itch ..] [--at x,y] [--from s] [--seconds 40] [--human expert] [--cells BB] [--seed 3] [--all, for every place above 2 %]
//   --do hurt           whatever happens to him comes as often as the game allows: hurt, mutate (pink), or an event by its name (--do sky)
//   --test 12x5        does the tool work? A patch of 12 % that flashes 5 times a second is painted into the picture
//   --shots <folder>   24 pictures in a row, 60 a second, up to each of the four worst moments
import { chromium } from './browser.mjs';
import { own } from './own.mjs';
import { play } from './bot.mjs';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const av = process.argv.slice(2), F = {}, pos = []; for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) F[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith('--') && av[i] !== '--all' ? av[++i] : true; else pos.push(av[i]);
const { port, srv } = await own(), b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), sec = +(F.seconds || 400), from = +(F.from || 0); let bad = 0;
try { for (const level of pos) {
  const at = F.at && (([x, y]) => ({ x, y, i: -1 }))(F.at.split(',').map(Number)), r = play(level, { seed: +(F.seed || 3), skill: .8, human: F.human || 'average', god: true, time: from + sec, tape: true, lives: 0, cells: F.cells?.split(''), at, lessons: 0 });
  const open = async () => {
  const p = await b.newPage({ viewport: { width: 640, height: 360 } }); p.on('pageerror', e => console.log('PAGE', e.message));
  await p.goto(`http://127.0.0.1:${port}/?manual&level=${level}&seed=${F.seed || 3}&god${F.at ? '&at=' + F.at : ''}${F.cells ? '&cells=' + F.cells : ''}`); await p.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 60000 });
  await p.evaluate(([t, TEST, DO]) => {
    const W = 32, H = 18, S = 5, N = W * H, c = document.createElement('canvas'), LIN = Float32Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); c.width = W * S; c.height = H * S; const g = c.getContext('2d', { willReadFrequently: true }), src = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
    const track = need => ({ lo: null, hi: null, way: new Int8Array(N), turns: Array.from({ length: N }, () => []), need }), light = track(.1), red = track(.07); let k = 0, n = 0;
    // Up or down by `need` since the last turning point is one turn. Two turns are a flash.
    const step = (T, v, dark) => { if (!T.lo) { T.lo = v.slice(); T.hi = v.slice(); return 0; } let over = 0; T.x = T.y = T.u = T.d = 0; for (let i = 0; i < N; i++) { T.lo[i] = Math.min(T.lo[i], v[i]); T.hi[i] = Math.max(T.hi[i], v[i]); let w = 0; if (v[i] - T.lo[i] >= T.need && T.lo[i] < dark && T.way[i] <= 0) w = 1; else if (T.hi[i] - v[i] >= T.need && v[i] < dark && T.way[i] >= 0) w = -1; const q = T.turns[i]; if (w) { if (w > 0) T.u++; else T.d++; T.way[i] = w; T.lo[i] = T.hi[i] = v[i]; q.push(n); } while (q.length && q[0] <= n - 60) q.shift(); if (q.length >> 1 > 3) { over++; T.x += i % W; T.y += i / W | 0; } } T.n = over; return over / N; };
    const said = [], DULL = /^(step|foot|land|dust|smoke|shell|stepped|tick)$/;
    window.strobe = (frames, look) => { const out = []; for (let f = 0; f < frames; f++) { let was = 0; for (let j = 0; j < 2 && k < t.length; j++) { if (HB.run.stop > 0) HB.run.step({}); else HB.run.step(t[k++]); const E = HB.run.events; for (let i = was; i < E.length; i++) if (!DULL.test(E[i].type)) said.push([n, E[i].type]); was = E.length; } while (said.length && said[0][0] <= n - 60) said.shift(); if (look && DO) { const R = HB.run, q = R.p; if (DO === 'hurt') { R.god = false; q.hp = 5; R.hurt(1, q.x + 1, q.y + 1, 'test'); R.god = true; } else if (DO === 'mutate') { if (n % 60 === 0) { R.mutate = 6; R.emit('mutate', {}); } } else if (n % 20 === 0) R.emit(DO, { x: q.x + 3, y: q.y + 1, r: 3, els: 'B' }); } HB.flush(1 / 60, look); if (!look) continue; g.drawImage(src, 0, 0, c.width, c.height); if (TEST) { g.fillStyle = n * TEST[1] / 60 % 1 < .5 ? '#bbb' : '#222'; g.fillRect(0, 0, c.width, Math.round(H * TEST[0] / 100) * S); } const d = g.getImageData(0, 0, c.width, c.height).data, L = new Float32Array(N), Q = new Float32Array(N);
      for (let y = 0; y < H * S; y++) for (let x = 0; x < W * S; x++) { const o = (y * W * S + x) * 4, i = (y / S | 0) * W + (x / S | 0), R = LIN[d[o]], G = LIN[d[o + 1]], B = LIN[d[o + 2]]; L[i] += (.2126 * R + .7152 * G + .0722 * B) / (S * S); if (R / (R + G + B + 1e-6) >= .8) Q[i] += Math.max(0, R - G - B) / (S * S); }
      n++; const a = step(light, L, .8), z = step(red, Q, 9), q = HB.run; out.push([+q.time.toFixed(2), a, z, light.u / N, light.d / N, red.u / N, red.d / N, +q.p.x.toFixed(0), +q.p.y.toFixed(0), q.boss?.kind || q.boss?.k || (q.boss ? 'boss' : ''), ...[(T => T.n ? `about ${(T.x / T.n / W * 100).toFixed(0)},${(T.y / T.n / H * 100).toFixed(0)} % across and down. ` : '')(a >= z ? light : red), Object.entries(said.reduce((o, [, e]) => (o[e] = (o[e] || 0) + 1, o), {})).sort((x, y) => y[1] - x[1]).slice(0, 6).map(([e, c]) => `${e} ${c}`).join(', ')]]); } return { out, end: k >= t.length }; };
  }, [r.tape.map(i => ({ x: i.x || 0, y: i.y || 0, jump: !!i.jump, fire: !!i.fire, dash: !!i.dash, purge: !!i.purge, aim: i.aim || null })), F.test ? F.test.split('x').map(Number) : null, F.do || null]);
  return p; };
  const p = await open();
  if (from) await p.evaluate(n => strobe(n, false), Math.round(from * 60)); const rows = []; for (let i = 0; i < sec; i++) { const q = await p.evaluate(() => strobe(60, true)); rows.push(...q.out); if (q.end) break; } await p.close();
  // What flashes together? Something bright sweeping past makes each patch flash at another moment, and that's motion. So: how large an
  // area turns brighter within four pictures, and darker again, more than three times in a second? That's what the limits mean.
  const AREAS = [.01, .02, .028, .04, .05, .075, .1, .15, .2, .25, .3, .4, .5];
  for (const [kind, u, d] of [[1, 3, 4], [2, 5, 6]]) { const net = (i, since) => { let s = 0; for (let j = Math.max(0, i - 3, since + 1); j <= i; j++) s += rows[j][u] - rows[j][d]; return s; }; for (const q of rows) q[kind] = 0; for (const A of AREAS) { let last = 0, since = -1; const turns = []; rows.forEach((q, i) => { const v = net(i, since), w = v >= A && last <= 0 ? 1 : v <= -A && last >= 0 ? -1 : 0; if (w) { last = w; since = i; turns.push(i); } while (turns.length && turns[0] <= i - 60) turns.shift(); if (turns.length >> 1 > 3) q[kind] = A; }); } }
  // One line for every place: the worst moment of each stretch in which it's above the limit.
  const spots = []; for (const kind of [1, 2]) { let s = null; for (const q of rows) { if (q[kind] >= .02) { if (!s || q[0] - s.to > 1) spots.push(s = { kind, max: 0, from: q[0], to: q[0] }); s.to = q[0]; if (q[kind] > s.max) Object.assign(s, { max: q[kind], t: q[0], x: q[7], y: q[8], boss: q[9], where: q[10], said: q[11], n: rows.indexOf(q) }); } } }
  const pct = v => (v * 100).toFixed(1) + ' %', worst = k => rows.reduce((a, q) => Math.max(a, q[k]), 0), big = spots.filter(s => s.max >= .028); bad += big.length;
  console.log(`${level}: ${rows.length} pictures, ${(rows.length / 60).toFixed(0)} s, to ${rows.at(-1)?.[7]},${rows.at(-1)?.[8]}. Flashing together, at worst: light ${pct(worst(1))}, red ${pct(worst(2))} of the picture. Over the limit (2.8 %): ${big.length} places, over ours (2 %): ${spots.length}`);
  for (const s of spots.sort((a, b) => b.max - a.max).slice(0, F.all ? 99 : 8)) console.log(`  ${s.kind === 2 ? 'RED  ' : 'light'} ${pct(s.max).padStart(7)}  at ${s.t} s, ${s.x},${s.y}${s.boss ? ' ' + s.boss : ''}, from ${s.from} to ${s.to} s. ${s.where}${s.said}`);
  if (F.shots) { mkdirSync(F.shots, { recursive: true }); for (const s of [...spots].sort((a, b) => b.max - a.max).slice(0, 4)) { const q = await open(); await q.evaluate(n => strobe(n, false), Math.round(from * 60) + Math.max(0, s.n - 23)); const dir = mkdtempSync(join(tmpdir(), 'st-')), files = []; for (let i = 0; i < 24; i++) { await q.evaluate(() => strobe(1, true)); const f = join(dir, String(i).padStart(2, '0') + '.png'); await q.screenshot({ path: f }); files.push(f); } execFileSync('magick', ['montage', ...files, '-tile', '6x', '-geometry', '+2+2', '-background', '#111', '-quality', '86', join(F.shots, `${level}.${s.t}.jpg`)]); await q.close(); } }
} } finally { await b.close(); srv.kill(); }
process.exit(bad ? 1 : 0);
