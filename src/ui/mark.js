import { THREE } from '../view/shared.js';
import { el } from './dom.js';

// Marks while playtesting: ?playtest switches them on for good, ?playtest=off off again. Nobody else ever loads this file.
// N (View on a pad, a third finger on glass) freezes the very picture he saw: no menu, no dimming, no sound. He clicks on what
// is wrong, or drags a box, says it in a few words if he likes. Enter keeps it, Escape goes on without. Then the game comes
// back slowly, until his hands are.
// What's kept is not only the picture but the whole life up to there: how it began, and his hands in every frame. Same start
// and same hands, same game, so tools/mark.mjs can live through the moment again, and see it with changed files.
// Our own server (tools/serve.mjs, on this computer) writes marks into a folder. Anywhere else they wait in the browser until he
// saves them as a file (Options), and nothing is sent, not even a question.
const LONG = 8, WAIT = 1.2, RISE = .35, SLOW = .12, AFTER = 2;   // seconds: a life shorter than that brings the one before along; how slowly he gets it back; how much of what came next is kept
const CSS = `#marksign{position:fixed;left:.7rem;bottom:.5rem;z-index:80;pointer-events:none;font-size:.85rem;letter-spacing:.12em;opacity:.5;text-shadow:0 0 .3em #071218,0 0 .6em #071218}#marksign.new{animation:marknew 1.4s}@keyframes marknew{0%{opacity:1;color:#b9ff3c}70%{opacity:1;color:#b9ff3c}}
#mark{position:fixed;inset:0;z-index:90;cursor:crosshair;touch-action:none;display:none}#mark.on{display:block}#mark svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}#mark .ring{fill:none;stroke:#ff4fd8;stroke-width:max(3px,.22rem);filter:drop-shadow(0 0 2px #071218) drop-shadow(0 0 1px #071218)}
#mark text{fill:#ff4fd8;font:700 max(20px,1.7rem) "Hull Plate",sans-serif;stroke:#071218;stroke-width:max(5px,.4rem);paint-order:stroke}#mark .cross{stroke:#fff;stroke-width:2;fill:none}
#mark .say{position:absolute;left:50%;bottom:1.6rem;transform:translateX(-50%);display:flex;gap:.8rem;align-items:center;width:min(64rem,92vw);cursor:default}#mark input{all:unset;flex:1;box-sizing:border-box;padding:.7rem 1rem;font:500 max(16px,1.35rem) system-ui,sans-serif;color:#fff;background:rgba(7,18,24,.86);border-bottom:2px solid #ff4fd8;user-select:text;-webkit-user-select:text;cursor:text}#mark input::placeholder{color:#fff;opacity:.55}
#mark button{padding:.8rem 1.1rem;font-size:max(13px,1.05rem);letter-spacing:.1em;color:#fff;background:rgba(7,18,24,.86);white-space:nowrap}#mark button.keep{background:#ff4fd8;color:#071218}`;
// The view's own dice (dust, sparks) start each life from a number we know, so that even they fall the same way again.
export const dice = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const round = (v, k = 100) => Math.round(v * k) / k, num = v => (typeof v === 'number' ? round(v) : v);
const brief = (o, keys) => Object.fromEntries(keys.filter(k => o[k] !== undefined && o[k] !== '' && !(Math.abs(o[k]) > 1e6) && typeof o[k] !== 'function' && typeof o[k] !== 'object').map(k => [k, num(o[k])]));
// Where in here is that? 'f[2].knuckle' says more than 'part'.
const find = (root, is, deep = 4) => { const had = new Set(), q = [[root, '', 0]]; for (let n = 0; q.length && n < 9000; n++) { const [o, path, d] = q.shift(); if (!o || typeof o !== 'object' || had.has(o)) continue; had.add(o); if (path && is(o)) return path; if (d >= deep || o.isObject3D || o.isMaterial || o.isBufferGeometry || ArrayBuffer.isView(o)) continue; for (const k of Object.keys(o)) { const v = o[k]; if (v && typeof v === 'object') q.push([v, Array.isArray(o) ? `${path}[${k}]` : path ? `${path}.${k}` : k, d + 1]); } } };
const plain = o => Object.fromEntries(Object.entries(o).filter(([, v]) => ['number', 'string', 'boolean'].includes(typeof v) && v !== '' && !(Math.abs(v) > 1e6)).map(([k, v]) => [k, num(v)]));

export class Mark {
  constructor(game) {
    // Only a page from this very computer can have our server behind it. Anywhere else nobody is even asked: nothing is sent.
    this.g = game; this.server = /^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname) ? '/playtest' : null; this.frozen = false; this.rings = []; this.count = 0; this.dts = []; this.wait = []; this.native = Math.random; this.pad = [];
    document.head.append(el('', CSS, 'style')); this.sign = el(); this.sign.id = 'marksign'; this.box = el('', '<svg></svg><div class="say"><input maxlength="400" placeholder="Click on it, say what\'s wrong. Enter keeps it, Esc goes on without" spellcheck="false" autocomplete="off"><button class="keep">KEEP</button><button class="drop">GO ON</button></div>'); this.box.id = 'mark'; document.body.append(this.sign, this.box);
    this.svg = this.box.querySelector('svg'); this.field = this.box.querySelector('input'); this.tell();
    // Sound rolls dice too, and how often depends on what has arrived. It gets its own, or the view's would never fall the same way.
    for (const k of ['on', 'frame', 'ui', 'enter']) { const f = game.sound[k]; if (f) game.sound[k] = (...a) => { const mine = Math.random; Math.random = this.native; try { return f.apply(game.sound, a); } finally { Math.random = mine; } }; }
    const wake = game.sound.wake; game.sound.wake = (...a) => (this.frozen ? undefined : wake.apply(game.sound, a));
    // First in line for everything he does. Frozen, nothing gets past here.
    const on = (types, f) => { for (const t of types) addEventListener(t, e => { if (this.gone) return; try { f(e); } catch (x) { console.error('playtest marks are off:', x); this.bail(); } }, { capture: true, passive: false }); }, shut = e => e.stopImmediatePropagation();
    on(['keydown'], e => { if (this.frozen) { shut(e); if (e.isComposing) return; if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); this.keep(); } else if (e.code === 'Escape') { e.preventDefault(); this.go(); } else if (e.code === 'Backspace' && !this.field.value) { this.rings.pop(); this.draw(); } else if (document.activeElement !== this.field) this.field.focus(); return; }
      if (e.code === 'KeyN' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) { shut(e); e.preventDefault(); this.freeze(); } });
    on(['keyup', 'keypress', 'wheel', 'contextmenu'], e => { if (this.frozen) { shut(e); if (e.type === 'contextmenu') e.preventDefault(); } });
    on(['touchstart', 'touchmove', 'touchend', 'touchcancel'], e => { if (this.frozen) shut(e); else if (e.type === 'touchstart' && e.touches.length === 3 && ![...e.touches].some(t => t.target.closest?.('.btn'))) { shut(e); this.freeze(); } });
    on(['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'mousedown', 'mouseup', 'mousemove', 'click'], e => { if (!this.frozen) return; shut(e); const q = e.target.closest?.('.say'); if (e.type === 'click') { if (e.target.closest?.('.keep')) this.keep(); else if (e.target.closest?.('.drop')) this.go(); return; }
      if (e.type === 'pointerdown' && !q) { this.from = { x: e.clientX, y: e.clientY }; e.preventDefault(); } else if (e.type === 'mousedown' && !q) e.preventDefault();   // the field keeps the keyboard
      else if (e.type === 'pointermove' && this.from) { this.to = Math.hypot(e.clientX - this.from.x, e.clientY - this.from.y) > 14 ? { x: e.clientX, y: e.clientY } : null; this.draw(); } else if (e.type === 'pointerup' && this.from) { const a = this.from, b = this.to; this.from = this.to = null; this.add(a, b); } });
    // Which game is this? Our server remembers it, down to the last file as it is this minute: everybody works on it while he plays.
    this.hello = (this.server ? this.post({ hello: 1 }) : Promise.reject(new Error('not our server'))).then(r => { this.version = r; this.handOver(); }, async () => { this.server = null; this.version = { id: document.querySelector('script[data-release]')?.dataset.release || 'unknown' }; this.count = (await this.shelf('all').catch(() => [])).length; this.tell(); });
  }
  tell(now) { this.sign.textContent = `PLAYTEST${this.count ? ' · ' + this.count : ''}`; if (now) { this.sign.classList.remove('new'); void this.sign.offsetWidth; this.sign.classList.add('new'); } }

  // ---- The tape. main.js calls these.
  // A life begins: everything it starts from, before anybody has touched it.
  life(level, keep) { this.over(); this.was = this.now; this.now = { level, keep: JSON.parse(JSON.stringify(keep)), seed: (this.native() * 2 ** 32) >>> 0, F: [], C: [] }; this.last = ''; this.ease = null; }
  // His hands in this frame, before the sim gets them. No minus nought: it wouldn't survive being written down.
  hands(i, run) {
    const L = this.now; if (!L) return; i.x += 0; i.y += 0; if (i.aim) { i.aim.x += 0; i.aim.y += 0; }
    if (!L.F.length) { Object.assign(L, { god: !!run.god, t: this.g.view.t }); Math.random = dice(L.seed); }
    this.hand = JSON.stringify(i); this.at = run.frame;
  }
  // n steps were made with them; so many counted (the rest was a freeze-frame). dt to the last digit: how long he lies there is a sum of them.
  frame(dt, n, run) {
    const L = this.now; this.dts.push(dt); if (this.dts.length > 240) this.dts.shift(); if (!L) return; const m = run.frame - this.at, q = [dt, n, this.hand === this.last ? 0 : JSON.parse(this.hand)]; if (m !== n) q.push(m); L.F.push(q); this.last = this.hand;
    if (L.F.length % 300 === 0) L.C.push(this.check(run)); const A = this.after; if (A && (A.t += dt) >= AFTER) this.over();
  }
  check(run) { return [this.now.F.length, run.frame, run.p.x, run.p.y, run.p.hp, run.rng.s, run.foes.length]; }
  // After a mark: slowly, until he does something, or for a second. Then up to full speed.
  slow(i, dt) { const e = this.ease; if (!e) return 1; e.t += dt; if (!e.up) { if (i.x || i.y || i.jump || i.fire || i.dash || i.purge || e.t > WAIT) { e.up = true; e.t = 0; } return SLOW; } const k = e.t / RISE; if (k >= 1) this.ease = null; return Math.min(1, SLOW + (1 - SLOW) * k); }
  // What happened right after it belongs to the mark as well.
  over() { const A = this.after; if (!A) return; this.after = null; this.store({ id: A.id, after: A.life.F.slice(A.from) }).catch(() => {}); }
  // Once a frame, frozen or not.
  look() {
    const g = [...navigator.getGamepads?.() || []].find(q => q?.connected), was = this.pad; this.pad = g ? g.buttons.map(b => b.pressed) : []; const hit = k => this.pad[k] && !was[k]; if (!g) return this.frozen;
    if (!this.frozen) { if (hit(8)) this.freeze(true); return this.frozen; }
    if (!this.cross) return true; const c = this.cross, ax = k => (Math.abs(g.axes[k] || 0) > .2 ? g.axes[k] : 0); c.x = Math.min(innerWidth, Math.max(0, c.x + (ax(0) + ax(2)) * innerWidth * .012)); c.y = Math.min(innerHeight, Math.max(0, c.y + (ax(1) + ax(3)) * innerWidth * .012)); if (hit(0)) this.add({ ...c }); if (hit(8) || hit(9)) this.keep(); else if (hit(1)) this.go(); else this.draw(); return true;
  }

  // ---- Frozen
  freeze(pad) {
    const { view, run, sound, input } = this.g; if (this.frozen || !run) return; this.frozen = true; input.flush();
    // Nothing has moved since the last frame, so drawing once more is that frame. A copy, before the glass is cleared.
    if (!view.ending || !view.ending.frame(run, 0)) view.post.render(view.scene, view.cam.c); const c = view.r.domElement, s = this.shot = document.createElement('canvas'); s.width = c.width; s.height = c.height; s.getContext('2d').drawImage(c, 0, 0);
    this.still = document.getAnimations().filter(a => a.playState === 'running' && !this.sign.contains(a.effect?.target)); for (const a of this.still) a.pause(); this.loud = sound.ctx?.state === 'running'; if (this.loud) sound.ctx.suspend();
    this.rings = []; this.from = this.to = null; this.cross = pad ? { x: innerWidth / 2, y: innerHeight / 2 } : null; this.when = new Date(); this.box.classList.add('on'); this.field.value = ''; this.aside(); if (!matchMedia('(pointer: coarse)').matches) this.field.focus(); this.draw();
  }
  // His line goes where no words are: at the bottom, unless the titan is speaking there, or else at the top, under the boss's name.
  // Not the other way round: the caption is part of the picture, and may be what he wants to point at. On glass the keyboard comes from below.
  aside() {
    const line = this.box.querySelector('.say'), seen = e => e.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) ?? true, words = [...document.querySelectorAll('#hud *, #near *, #say *, #card *, #cut *, #skip, #title *, #done *, #pause *')].filter(e => (e.matches('.bbar') || [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim())) && seen(e)).map(e => e.getBoundingClientRect()).filter(q => q.width && q.height);
    const low = { top: 'auto', bottom: '1.6rem' }, high = ['1.6rem', '7rem', '12rem', '20rem'].map(top => ({ top, bottom: 'auto' })), tries = matchMedia('(pointer: coarse)').matches ? [...high, low] : [low, ...high];
    for (const t of tries) { Object.assign(line.style, t); const a = line.getBoundingClientRect(); if (!words.some(q => q.left < a.right && q.right > a.left && q.top < a.bottom + 4 && q.bottom > a.top - 4)) return; } Object.assign(line.style, tries[0]);
  }
  // Something in here broke. Everything he'd be stuck in is let go of; he plays on without marks until he loads the page again.
  bail() { this.gone = true; this.now = this.was = this.after = this.ease = null; Math.random = this.native; this.box.remove(); this.sign.remove(); if (this.frozen) { this.frozen = false; for (const a of this.still || []) try { a.play(); } catch { /* its element has gone */ } if (this.loud) this.g.sound.ctx.resume(); this.g.input.flush(); } }
  add(a, b) { this.rings.push(b ? { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) } : { x: a.x, y: a.y, r: Math.max(26, innerHeight * .035) }); this.draw(); }
  shapes(R = this.rings) { return R.map((q, i) => (q.r ? `<circle class="ring" cx="${q.x}" cy="${q.y}" r="${q.r}"/>` : `<rect class="ring" x="${q.x}" y="${q.y}" width="${q.w}" height="${q.h}"/>`) + `<text x="${q.r ? q.x + q.r * .8 : q.x + q.w + 6}" y="${q.r ? q.y - q.r * .8 : q.y + 6}">${i + 1}</text>`).join(''); }
  draw() { const c = this.cross, open = this.from && this.to ? [{ x: Math.min(this.from.x, this.to.x), y: Math.min(this.from.y, this.to.y), w: Math.abs(this.from.x - this.to.x), h: Math.abs(this.from.y - this.to.y) }] : []; this.svg.innerHTML = this.shapes([...this.rings, ...open]) + (c ? `<path class="cross" d="M${c.x - 14} ${c.y}h28M${c.x} ${c.y - 14}v28"/>` : ''); }
  go() {
    if (!this.frozen) return; this.box.classList.remove('on'); this.field.blur(); for (const a of this.still) try { a.play(); } catch { /* its element has gone */ } if (this.loud) this.g.sound.ctx.resume(); this.g.input.flush(); this.frozen = false; this.shot = null; if (this.g.mode === 'play') this.ease = { t: 0 };
  }
  keep() {
    if (!this.frozen) return; const run = this.g.run, L = this.now, id = this.stamp(), mark = { ...this.where(), note: this.field.value.trim(), id, when: this.when.toISOString(), rings: this.rings.map(q => ({ ...Object.fromEntries(Object.entries(q).map(([k, v]) => [k, round(v)])), under: this.under(q.r ? q.x : q.x + q.w / 2, q.r ? q.y : q.y + q.h / 2) })) }, shot = this.shot, rings = this.rings;
    const life = l => l && { ...l, F: l.F.slice(), C: l.C.slice() }; if (this.g.mode === 'play' && L?.F.length) { mark.life = life(L); mark.end = this.check(run); if (run.time < LONG && this.was?.F.length) mark.before = life(this.was); this.over(); this.after = { id, life: L, from: L.F.length, t: 0 }; }
    this.count++; this.tell(true); this.go();
    // Making the pictures takes a moment: not while he waits.
    setTimeout(() => this.store({ ...mark, picture: shot.toDataURL('image/jpeg', .93), marked: this.paint(shot, rings, mark.note) }).catch(e => { this.sign.textContent = 'NOT KEPT: ' + e.message.slice(0, 60); console.warn('mark', e); }), 60);
  }
  stamp() { const d = this.when, p = (v, n = 2) => String(v).padStart(n, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}-${p(d.getMilliseconds(), 3)}`; }
  paint(shot, rings, note) {
    const c = document.createElement('canvas'), k = shot.width / innerWidth, x = c.getContext('2d'); c.width = shot.width; c.height = shot.height; x.drawImage(shot, 0, 0); x.scale(k, k); const u = Math.max(1, innerHeight / 760); x.font = `700 ${22 * u}px "Hull Plate", sans-serif`;
    const twice = f => { x.strokeStyle = '#071218'; x.lineWidth = 7 * u; f(); x.strokeStyle = '#ff4fd8'; x.lineWidth = 3 * u; f(); }, say = (t, X, Y) => { x.strokeStyle = '#071218'; x.lineJoin = 'round'; x.lineWidth = 6 * u; x.strokeText(t, X, Y); x.fillStyle = '#ff4fd8'; x.fillText(t, X, Y); };
    rings.forEach((q, i) => { twice(() => { x.beginPath(); if (q.r) x.arc(q.x, q.y, q.r, 0, 7); else x.rect(q.x, q.y, q.w, q.h); x.stroke(); }); say(String(i + 1), q.r ? q.x + q.r * .8 : q.x + q.w + 6, q.r ? q.y - q.r * .8 : q.y + 6); }); if (note) say(note, 24 * u, innerHeight - 24 * u); return c.toDataURL('image/jpeg', .9);
  }

  // ---- Where he is, and what that is he points at
  where() {
    const { run, view, mode } = this.g, p = run.p, b = run.boss, d = [...this.dts].sort((a, c) => a - c), ms = k => round((d[Math.floor(d.length * k)] || 0) * 1000);
    return { version: this.version, mode, ui: document.body.dataset.ui, level: run.level.id, title: run.level.title, at: { x: round(p.x), y: round(p.y) }, face: { from: round(run.path.face(p.x).x0 ?? 0), to: round(run.path.face(p.x).x1 ?? 0) }, seconds: round(run.time), checkpoint: { ...run.checkpoint }, seed: this.now?.keep.seed,
      rig: { ...brief(p, ['st', 'hp', 'vx', 'vy', 'dir']), guns: run.cells.join(''), gun: run.gun.key, score: run.score, heat: round(run.heat), chain: run.chain }, boss: b && { ...plain(b) }, foes: run.foes.map(f => ({ ...brief(f, ['k', 'x', 'y', 'st', 'hp']) })), film: run.ending ? round(run.ending.t) : undefined,
      screen: { w: innerWidth, h: innerHeight, ratio: devicePixelRatio, drawn: round(view.quality), hands: this.g.input.scheme, calm: !!view.calm }, frames: { usual: ms(.5), slow: ms(.95), worst: ms(.999) }, browser: navigator.userAgent };
  }
  // The game's own coordinates for a point on the screen, in the plane RIG walks in.
  spot(X, Y) {
    const { run, view } = this.g, v = new THREE.Vector3(), to = (x, y) => { run.path.at(x, y, 0, v).project(view.cam.c); return [(v.x * .5 + .5) * innerWidth - X, (-v.y * .5 + .5) * innerHeight - Y]; }; let x = run.p.x, y = run.p.y;
    for (let k = 0; k < 12; k++) { const e = .05, [a, b] = to(x, y), [c, d] = to(x + e, y), [f, g] = to(x, y + e), m = (c - a) / e, n = (f - a) / e, o = (d - b) / e, q = (g - b) / e, D = m * q - n * o; if (!Number.isFinite(D) || Math.abs(D) < 1e-6) return null; x -= Math.max(-30, Math.min(30, (a * q - n * b) / D)); y -= Math.max(-30, Math.min(30, (m * b - a * o) / D)); } return Number.isFinite(x + y) ? { x: round(x), y: round(y) } : null;
  }
  under(X, Y) {
    const { run, view } = this.g, w = this.spot(X, Y), out = { place: w };
    if (w) {
      const near = (x, y) => round(Math.hypot(x - w.x, y - w.y)), some = l => l.sort((a, b) => a.away - b.away).slice(0, 4), T = run.T;
      out.foes = some(run.foes.filter(f => !f.dead).map(f => ({ ...brief(f, ['k', 'name', 'st', 'hp', 'x', 'y']), is: f.boss || f.k === 'part' ? find(run.boss || run.level, o => o === f) : undefined, weak: f.weak || undefined, armor: f.armor || undefined, away: near(f.x, f.y + (f.h || 0) / 2) })).filter(f => f.away < 6)); out.bolts = some(run.bolts.map(f => ({ ...brief(f, ['k', 'x', 'y']), away: near(f.x, f.y) })).filter(f => f.away < 3)); out.shots = some(run.shots.map(f => ({ ...brief(f, ['k', 'key', 'x', 'y']), away: near(f.x, f.y) })).filter(f => f.away < 3)); out.rig = near(run.p.x, run.p.y + .9) < 1.4 || undefined;
      out.blocks = T.blocks.filter(b => b.live !== false && w.x >= b.x0 && w.x <= b.x1 && w.y >= b.y0 && w.y <= b.y1).slice(0, 3).map(b => brief(b, ['look', 'hp', 'x0', 'x1', 'y0', 'y1'])); out.floors = some(T.floors.filter(f => f.live !== false && w.x >= f.x0 && w.x <= f.x1).map(f => ({ ...brief(f, ['look', 'x0', 'x1', 'y0', 'y1']), away: round(Math.abs((T.height ? T.height(f, w.x) : f.y0) - w.y)) })).filter(f => f.away < 3)).slice(0, 2);
    }
    // What was drawn there, nearest first: which picture is on it says more than any name.
    try {
      const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(X / innerWidth * 2 - 1, 1 - Y / innerHeight * 2), view.cam.c); const seen = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; }, src = m => ['map', 'normalMap', 'emissiveMap', 'alphaMap'].map(k => m?.[k]?.image?.src || m?.[k]?.name).filter(Boolean).map(s => String(s).replace(/^data:.*/, 'data').replace(/^.*?\/(art\/)/, '$1'))[0], had = new Set(), whose = o => { const line = []; for (let q = o; q && q !== view.scene; q = q.parent) line.push(q); for (const [f, v] of view.foes.live) if (line.includes(v.g)) return `enemy ${f.k}`; if (line.includes(view.rig.g)) return 'RIG'; const { hull, scene, foes, rig, cam, post, mats, r, ...rest } = view, b = find(rest, q => line.includes(q)); if (b) return b; const h = view.hull && find(view.hull, q => q !== view.hull.group && line.includes(q), 3); return h ? `scenery: ${h}` : line.includes(view.hull?.group) ? 'scenery' : undefined; };
      out.drawn = ray.intersectObjects(view.scene.children, true).filter(h => seen(h.object) && (h.object.material?.opacity ?? 1) > .05).map(h => { const m = [].concat(h.object.material)[h.face?.materialIndex || 0] || {}, names = []; for (let o = h.object; o && o !== view.scene; o = o.parent) if (o.name) names.push(o.name); return { of: whose(h.object), picture: src(m), name: names.join(' < ') || undefined, material: m.name || m.type, colour: m.color?.getHexString?.(), shape: h.object.geometry?.type, one: h.instanceId, depth: round(h.distance, 10) }; }).filter(h => { const k = JSON.stringify([h.of, h.picture, h.name, h.material, h.colour, h.shape]); return !had.has(k) && had.add(k); }).slice(0, 6);
    } catch (e) { out.drawn = 'could not look: ' + e.message; }
    out.words = document.elementsFromPoint(X, Y).filter(e => !this.box.contains(e) && !/^(HTML|BODY|CANVAS)$/.test(e.tagName) && getComputedStyle(e).opacity > .05 && e.textContent.trim()).slice(0, 3).map(e => ({ what: e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + [...e.classList].map(c => '.' + c).join(''), says: e.textContent.trim().replace(/\s+/g, ' ').slice(0, 80) })); if (!out.words.length) delete out.words;
    for (const k in out) if (Array.isArray(out[k]) && !out[k].length) delete out[k]; return out;
  }

  // ---- Where it goes
  async post(o) { const r = await fetch(this.server, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(o) }); if (!r.ok) throw new Error('the server says ' + r.status); return r.json(); }
  async store(o) { await this.hello; if (o.level) o.version = this.version; if (this.server) return this.post(o); if (o.after) { const m = await this.shelf('get', o.id); if (m) await this.shelf('put', { ...m, after: o.after }); } else await this.shelf('put', o); }
  shelf(what, x) { return new Promise((ok, no) => { const q = indexedDB.open('hullbreaker-playtest', 1); q.onupgradeneeded = () => q.result.createObjectStore('marks', { keyPath: 'id' }); q.onerror = () => no(q.error); q.onsuccess = () => { const s = q.result.transaction('marks', what === 'put' ? 'readwrite' : 'readonly').objectStore('marks'), r = what === 'put' ? s.put(x) : what === 'get' ? s.get(x) : s.getAll(); r.onsuccess = () => { ok(r.result); q.result.close(); }; r.onerror = () => no(r.error); }; }); }
  async handOver() { for (const { after, sent, ...m } of await this.shelf('all').catch(() => [])) if (!sent) { await this.post(m); if (after) await this.post({ id: m.id, after }); await this.shelf('put', { ...m, after, sent: true }); } }
  // Two rows for the options, only where there's no server of ours to write them down.
  rows() {
    if (this.gone || this.server || !this.count) return []; const row = (label, note, go) => { const r = { label, note, go: () => go(r).catch(e => { r.el.querySelector('.note').textContent = e.message.slice(0, 40).toUpperCase(); }) }; return r; }, say = (r, t) => { r.el.querySelector('.note').textContent = t; };
    return [row('SAVE MARKS AS A FILE', `${this.count} KEPT`, async r => { const all = await this.shelf('all'), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ marks: all })], { type: 'application/json' })); a.download = `hullbreaker-marks-${all.at(-1).id}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); say(r, 'SAVED'); }),
      row('COPY MARKS AS TEXT', '', async r => { const all = await this.shelf('all'); await navigator.clipboard.writeText(all.map(m => `${m.id} ${m.level.toUpperCase()} at ${m.at.x},${m.at.y}, ${m.seconds} s, version ${m.version?.id}: ${m.note || '(no words)'}`).join('\n')); say(r, 'COPIED'); })];
  }
}
