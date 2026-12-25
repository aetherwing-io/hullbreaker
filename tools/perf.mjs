// What does a frame cost? Plays the bot's tape with the GPU forced to finish.
//   node tools/perf.mjs itch --seconds 20 [--w 2560 --h 1440 --at 262,132]
import { chromium } from './browser.mjs';
import { own } from './own.mjs';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { play } from './bot.mjs';
const av = process.argv.slice(2), F = {}, pos = []; for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) F[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith('--') ? av[++i] : true; else pos.push(av[i]);
const level = pos[0] || 'itch', sec = +(F.seconds || 20), w = +(F.w || 2560), h = +(F.h || 1440);
const at = F.at && (([x, y]) => ({ x, y, i: -1 }))(F.at.split(',').map(Number)), r = play(level, { seed: 7, skill: .8, god: true, time: sec, tape: true, at });
const { port, srv } = await own();
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync'] });
try {
  const p = await b.newPage({ viewport: { width: w, height: h } }); await p.goto(`http://127.0.0.1:${port}/?manual&level=${level}&god&seed=7${F.at ? '&at=' + F.at : ''}`); await p.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 30000 });
  const out = await p.evaluate(tape => {
    const gl = HB.view.r.getContext(), px = new Uint8Array(4), S = [], C = [], D = []; let k = 0;
    for (let f = 0; f < tape.length / 2; f++) {
      const a = performance.now(); for (let j = 0; j < 2 && k < tape.length; j++) { if (HB.run.stop > 0) HB.run.step({}); else HB.run.step(tape[k++]); } const s = performance.now(); HB.view.r.info.autoReset = false; HB.view.r.info.reset(); HB.flush(1 / 60, true); const c = performance.now(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const e = performance.now();
      if (f > 20) { S.push(s - a); C.push(c - s); D.push([e - a, HB.view.r.info.render.calls, HB.view.r.info.render.triangles, HB.run.time]); }
    }
    const q = (l, p) => l.slice().sort((a, b) => a - b)[Math.floor(l.length * p)]; const T = D.map(d => d[0]);
    return { sim: [q(S, .5), q(S, .99)], cpu: [q(C, .5), q(C, .99)], quiet: q(T, .1), frame: [q(T, .5), q(T, .95), q(T, .99), Math.max(...T)], over16: T.filter(t => t > 16.6).length + '/' + T.length, calls: q(D.map(d => d[1]), .5), tris: q(D.map(d => d[2]), .5), worst: D.slice().sort((a, b) => b[0] - a[0]).slice(0, 5).map(d => `${d[0].toFixed(0)}ms@${d[3].toFixed(1)}s`) };
  }, r.tape.map(i => ({ x: i.x || 0, y: i.y || 0, jump: !!i.jump, fire: !!i.fire, dash: !!i.dash, purge: !!i.purge, aim: i.aim || null })));
  const f = l => l.map(v => v.toFixed(1)).join(' / ');
  console.log(`${level} ${w}x${h}\nsim ms   p50/p99        ${f(out.sim)}\ncpu ms   p50/p99        ${f(out.cpu)}\nframe ms p50/95/99/max  ${f(out.frame)}   over 16.6: ${out.over16}   quietest tenth ${out.quiet.toFixed(1)}\ndraw calls ${out.calls}  triangles ${(out.tris / 1e6).toFixed(2)}M\nworst ${out.worst.join(' ')}`);
} finally { await b.close(); srv.kill(); }
