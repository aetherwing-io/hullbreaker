// Record the bot playing, as a video. Deterministic, on the real GPU. 30 pictures a second of a game that runs at its usual 60;
// --fps 60 only where smoothness itself is the question: every picture costs the graphics card and the browser the same again.
//   node tools/film.mjs out.mp4 itch --seconds 30 --from 20 --skill .8 [--human average] [--seed 3] [--god] [--cells RB] [--lessons 3, as for a newcomer] [--lock] [--w 1280 --h 720] [--fps 60] [--sheet out.jpg --every 1.5]
// With --sheet it saves a contact sheet instead (one picture every N seconds).
import { chromium } from './browser.mjs';
import { own } from './own.mjs';
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { play } from './bot.mjs';
const av = process.argv.slice(2), F = {}, pos = []; for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) F[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith('--') ? av[++i] : true; else pos.push(av[i]);
const [out, level = 'itch'] = pos, sec = +(F.seconds || 20), from = +(F.from || 0), w = +(F.w || 1280), h = +(F.h || 720), seed = +(F.seed || 7);
const at = F.at && (([x, y]) => ({ x, y, i: -1 }))(F.at.split(',').map(Number));
const r = play(level, { seed, skill: +(F.skill || .8), human: F.human === true ? 'average' : F.human, god: !!F.god, time: from + sec, tape: true, lives: 0, cells: F.cells?.split(''), at, lessons: +(F.lessons || 0), knowsLock: !!F.lock });
console.log(`bot: ${r.time}s, end ${r.end.x},${r.end.y}, kills ${r.kills}, hits ${JSON.stringify(r.hits)}`);
const { port, srv } = await own();
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'] });
try {
  const p = await b.newPage({ viewport: { width: w, height: h } }); const errs = new Set(); p.on('pageerror', e => errs.add('PAGE ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.add(m.text().slice(0, 300)); });
  await p.goto(`http://127.0.0.1:${port}/?manual&level=${level}&seed=${seed}${F.god ? '&god' : ''}${F.cells ? '&cells=' + F.cells : ''}${F.at ? '&at=' + F.at : ''}${F.lessons ? '&lessons=' + F.lessons : ''}${F.lock ? '&lock' : ''}`); await Promise.race([p.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 15000 }), new Promise((_, no) => { const t = setInterval(() => { const e = [...errs].find(x => x.startsWith('PAGE')); if (e) { clearInterval(t); no(new Error(e)); } }, 100); setTimeout(() => clearInterval(t), 15000); })]);
  const tape = r.tape.map(i => [i.x || 0, i.y || 0, i.jump ? 1 : 0, i.fire ? 1 : 0, i.dash ? 1 : 0, i.purge ? 1 : 0, i.aim ? i.aim.x : null, i.aim ? i.aim.y : null]);
  await p.evaluate(t => { window.TAPE = t.map(q => ({ x: q[0], y: q[1], jump: !!q[2], fire: !!q[3], dash: !!q[4], purge: !!q[5], aim: q[6] === null ? null : { x: q[6], y: q[7] } })); window.K = 0; window.ROLL = (n, draw) => { for (let k = 0; k < n; k++) { for (let j = 0; j < 2 && K < TAPE.length; j++) { if (HB.run.stop > 0) HB.run.step({}); else HB.run.step(TAPE[K++]); } HB.flush(1 / 60, draw && k === n - 1); } }; }, tape);
  if (from) await p.evaluate(n => ROLL(n, false), Math.round(from * 60));
  const dir = mkdtempSync(join(tmpdir(), 'hbfilm-'));
  if (F.sheet) {
    const every = +(F.every || 1.5), files = []; for (let t = 0, i = 0; t < sec; t += every, i++) { await p.evaluate(n => ROLL(n, true), Math.round(every * 60)); const f = join(dir, String(i).padStart(3, '0') + '.jpg'); await p.screenshot({ path: f, type: 'jpeg', quality: 88 }); files.push(f); }
    execFileSync('magick', ['montage', ...files, '-tile', `${F.cols || 4}x`, '-geometry', `${F.tw || 640}x+3+3`, '-background', '#111', '-quality', '86', F.sheet]);
  } else {
    // The Mac has a chip of its own for this: a fourteenth of the processor time of libx264, and one can't tell the pictures apart.
    const fps = +F.fps === 60 ? 60 : 30, code = process.platform === 'darwin' ? ['-c:v', 'h264_videotoolbox', '-q:v', '65'] : ['-c:v', 'libx264', '-crf', '18', '-preset', 'fast'];
    const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-', ...code, '-pix_fmt', 'yuv420p', out], { stdio: ['pipe', 'inherit', 'inherit'] });
    for (let i = 0; i < sec * fps; i++) { await p.evaluate(n => ROLL(n, true), 60 / fps); const s = await p.screenshot({ type: 'jpeg', quality: 92 }); if (!ff.stdin.write(s)) await new Promise(q => ff.stdin.once('drain', q)); }
    ff.stdin.end(); await new Promise(q => ff.on('close', q));
  }
  if (errs.size) console.log([...errs].slice(0, 8).join('\n'));
} finally { await b.close(); srv.kill(); }
