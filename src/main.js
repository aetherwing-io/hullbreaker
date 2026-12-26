import { THREE, U } from './view/shared.js';
import { Run, DT } from './sim/run.js';
import { warm } from './sim/brain.js';
import { LEVELS, ORDER } from './levels/index.js';
import { Input } from './core/input.js';
import { View } from './view/view.js';
import { Ui } from './ui/ui.js';
import { Sound } from './audio/sound.js';
import { retell } from './audio/script.js';
import { skip } from './ui/skip.js';
import { FINALE } from './core/finale.js';

document.documentElement.dataset.code = '1';   // the watchman in index.html can go home
const q = new URLSearchParams(location.search);
const canvas = document.getElementById('c');
const input = new Input(canvas), sound = new Sound(), view = new View(canvas);
let run = null, acc = 0, last = 0, mode = 'title', levelId = q.get('level') || ORDER[0], paused = false, wait = 0;
const game = { view, sound, input, order: ORDER, start, title, pause, get run() { return run; }, get mode() { return mode; }, get mark() { return mark; }, get level() { return levelId; } };
const ui = new Ui(game);
let mark = null, told = null;   // marks while playtesting (ui/mark.js), and the hands of a life that's lived again (tools/mark.mjs)

// from: true to retry at the checkpoint; 'next' to carry the run into a new level.
// carry: what to walk in with otherwise (a restart keeps the guns it came with).
function start(id, from, carry) {
  ahead = false; levelId = id; const spent = run?.dawn && id !== ORDER[0];   // the last level is still standing there, but it's been through its ending
  const keep = from ? { cells: run?.cells, score: run?.score, flags: run?.flags, heat: 0, seed: (run?.rng.s % 997) + 1, ...(from === 'next' ? { heat: run?.heat * .6, ...carry } : { from: run?.checkpoint }) } : { seed: +(q.get('seed') || 7), ...carry };
  if (q.has('at') && from !== 'next' && !(from === true && run?.checkpoint.i >= 0)) { const [x, y] = q.get('at').split(',').map(Number); keep.from = { x, y, i: -1 }; }
  if (q.has('cells') && !from) keep.cells = q.get('cells').split('');
  // sure: a life that's lived again starts from exactly this. ?manual, for our tools: what he has learnt is what the address says, nothing
  // if it says nothing, as with the bot in Node (tools/bot.mjs). Or a film shows another run than the one that was measured.
  if (!carry?.sure) Object.assign(keep, q.has('manual') ? { lessons: +(q.get('lessons') || 0), knowsLock: q.has('lock') } : ui.knows());
  aside('life', id, keep); run = new Run(LEVELS[id](), keep);
  if (carry?.from && !carry.sure && !footing(run, carry.from)) { delete keep.from; aside('life', id, keep); run = new Run(LEVELS[id](), keep); }
  warm(run);   // every enemy's map of the level, worked out before anyone moves
  if (q.has('god')) run.god = true;
  view.enter(run, from !== true && !(mode === 'title' && view.level === id && !spent)); view.fade = 1; ui.enter(run, from !== true, !into && (!q.has('level') || q.has('card'))); sound.enter(run); mode = 'play'; paused = false; acc = 0; wait = 0; entered = performance.now();
}
// From one level straight into the next, with no card and no black: run.ending.into names it. The last picture stays
// on the glass, as a copy, until the new level has drawn its first; that takes a moment.
let glass = null, into = null, ahead = false;
function pass() {
  if (!into) { into = { to: run.ending.into }; glass ||= Object.assign(document.createElement('canvas'), { className: 'glass' }); glass.width = canvas.width; glass.height = canvas.height; glass.getContext('2d').drawImage(canvas, 0, 0); glass.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none'; canvas.after(glass); return; }
  if (into.on) { if (held()) return; if (view.fade < 1) { view.fade = 1; return; } into = null; glass.remove(); return; }   // no fading up either: it's a cut
  into.on = true; ui.through(run); start(into.to, 'next', { hp: Math.max(3, run.p.hp) });
}
// A saved spot may be from before the level was changed. Is there still a floor there?
function footing(run, at) { const g = run.T.ground(at.x, at.y + .6); return !!g && at.y - g.y < 4 && !run.T.solid(at.x, at.y + .9); }
// ?playtest once, and this browser stays a playtester's until ?playtest=off.
const PLAYTEST = 'hullbreaker.playtest';
function playtest() { const v = q.get('playtest'); try { if (v === 'off') localStorage.removeItem(PLAYTEST); else if (v !== null) localStorage.setItem(PLAYTEST, '1'); return localStorage.getItem(PLAYTEST) === '1'; } catch { return v !== null && v !== 'off'; } }
// What's only for playtesting never stops the game. If it can't be loaded, or breaks on the way, that's said, forgotten, and he plays on.
function unmark(e) { console.error('playtest marks are off:', e); const m = mark; mark = null; try { localStorage.removeItem(PLAYTEST); } catch { /* then not */ } try { m?.bail(); } catch { /* it's broken, after all */ } }
const aside = (k, ...a) => { try { return mark?.[k](...a); } catch (e) { unmark(e); } };
// The title is the first level, already running, with nobody at the controls.
// But once he has fallen it's the morning after (run.dawn, see view/ending.js), until somebody climbs
// again: the last picture of the ending stays where it is, and under the name there's a menu.
function title() {
  const stay = !!run?.ending?.done && ui.dawn; mode = 'title'; paused = false; acc = 0;
  if (stay) { run.ending = null; run.dawn = true; }
  else { run = new Run(LEVELS[ORDER[0]](), { seed: 7 }); run.god = true; run.dawn = ui.dawn; levelId = ORDER[0]; view.enter(run, view.level !== levelId); view.fade = 1; }
  ui.title(run, stay); sound.enter(run, 'title');
}
function pause(on) { if (mark?.frozen || mode !== 'play' || on === paused || run.ending) return; paused = on; if (on) input.flush(); ui.pause(on); }
function events() {
  const list = run.events; run.events = [];
  for (const e of view.cam.events) list.push(e); view.cam.events.length = 0;
  for (let e of list) { if (e.type === 'say' && !(e = retell(e, run))) continue; view.on(e, run); ui.on(e, run); sound.on(e, run); }   // the second time he says something else
}
function menu() {
  for (const k of input.take()) {
    if (k === 'KeyM') sound.mute();
    if (k === 'KeyF') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()?.catch(() => {});
    if (run?.ending) continue;   // see ui/skip.js
    if (ui.key(k)) continue;
    if (k === 'Escape' || k === 'KeyP' || k === 'Pad9') pause(true);
  }
}
// Browser timers wobble. On a 60 or 120 Hz screen treat a near miss as exact, so
// every frame shows the same number of steps and running looks perfectly even.
const steady = dt => { for (const h of [1 / 120, 1 / 60, 1 / 30]) if (Math.abs(dt - h) < h * .14) return h; return dt; };
// A level waits behind its card until its own pictures are here; but not for ever.
let entered = 0;
const held = () => mode === 'play' && view.mats.opening && performance.now() - entered < 15000;
function step(dt) {
  if (!run || paused) return;
  if (held()) { view.fade = 0; acc = 0; return; }
  if (run.dawn) return;   // nobody walks any more
  if (into && !into.on) return;   // on the way over
  const was = told?.(), i = was ? was.i : mode === 'play' ? input.read(view.shoulder(run), run.p) : {}; aside('hands', i, run);
  acc += Math.min(steady(dt), .1) * run.slow * (aside('slow', i, dt) ?? 1);
  let n = 0;
  if (was) { acc = 0; for (const f = run.frame; n < was.n && (run.stop > 0 || run.frame - f < was.m) || run.frame - f < was.m; n++) run.step(i); }
  while (acc >= DT - 1e-6 && n < 14) { run.step(i); acc -= DT; n++; }
  if (n >= 14) acc = 0;
  aside('frame', dt, n, run);
  events();
  if (mode !== 'play') return;
  if (run.ending?.done) { title(); return; }
  if (run.over) { wait += dt; if (wait > 1.15) start(levelId, true); }
  if (run.won && !run.ending) { wait += dt; if (run.out?.done && !(ui.talking && wait < 6) || wait > 9) { if (!ORDER.includes(levelId)) { ui.beaten(run); title(); return; } mode = 'done'; ui.results(run); } }   // once he has left, or stood there for a moment
}
function frame(now) {
  requestAnimationFrame(frame); if (aside('look')) { last = now; return; }
  beat(Math.min(.1, (now - last) / 1000 || .016)); last = now;
}
function beat(dt) {
  menu(); skip(run, input, dt); step(dt); if (mode === 'play' && !paused) view.pace(dt);
  const still = paused || held(); view.frame(run, still ? 0 : dt, mode); ui.frame(run, still ? 0 : dt); sound.frame(run, dt, mode); if (into || run?.ending?.into) pass();
  if (FINALE && !ahead && mode === 'play' && levelId === 'sepsis' && run.flags.still) { ahead = true; view.mats.ahead('shock'); }   // the walk to the ear is long enough
}

// Automation: drive the game deterministically from tools/shot.mjs.
window.HB = {
  get run() { return run; }, view, ui, sound, start, THREE,
  tick: beat, input,   // one frame of the real loop, menus and results included
  told(f) { told = f; },   // f() says for every frame: i his hands, n steps with them, of which m count
  flush(dt, draw = true) { events(); view.frame(run, dt, 'play', !draw); ui.frame(run, dt, 'keys'); },
  // Advance by hand: inputs is a function of time, or a fixed input.
  advance(sec, inp) { const n = Math.round(sec * 60); for (let k = 0; k < n; k++) { const i = typeof inp === 'function' ? inp(run.time, run) : inp; for (let j = 0; j < 2; j++) run.step({ x: 0, y: 0, ...i }); events(); view.frame(run, 1 / 60, 'play', k < n - 1); ui.frame(run, 1 / 60, 'keys'); } },
};
// Our lettering has to be here before a level is built: it gets painted on the hull.
await Promise.race([Promise.all(['Hull Heavy', 'Hull Plate', 'Hull Breath'].map(f => document.fonts.load(`20px "${f}"`).catch(() => {}))), new Promise(r => setTimeout(r, 6000))]);
await view.load();
await ui.ready();
if (playtest()) await Promise.race([import('./ui/mark.js').then(m => { mark = new m.Mark(game); }).catch(unmark), new Promise(ok => setTimeout(ok, 4000))]);   // on a bad line it comes later, and the game doesn't wait
if (q.has('auto') || q.has('level')) { ui.hideTitle(); start(levelId); } else title();
addEventListener('blur', () => { if (!q.has('level')) pause(true); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });
if (!q.has('manual')) requestAnimationFrame(frame);
if (q.has('manual')) await view.mats.opened(true);
document.documentElement.dataset.ready = '1';
if (!q.has('manual')) sound.load();   // the picture first: on a slow line they'd share it
