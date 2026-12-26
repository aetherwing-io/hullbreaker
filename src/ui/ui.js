import { damp } from '../core/math.js';
import { $, el, kick, calm, choose, clock, commas } from './dom.js';
import { save } from './save.js';
import { FINALE, MENU } from '../core/finale.js';
import { Hud, capsule, dose } from './hud.js';
import { Voice } from './voice.js';
import { Teach, hushed } from './teach.js';
import { Offer } from './offer.js';
import { Fuse } from './fuse.js';
import { busy } from './room.js';
import { Cards, GRADES, PLACE, grade, journey } from './cards.js';
import { Menu, way, meant } from './menu.js';
import { Ridge } from './ridge.js';
import { FIRST as TITAN, beastOf } from '../levels/beasts.js';
import { Touch, TABLET, auto, hops } from './touch.js';
import { Arrange } from './arrange.js';
import { Attract } from './attract.js';
import { glyph, line, moves, news, picture, press, turn } from './glyphs.js';

// A boss's last moments belong to it: from no health left until it says it's over
// (bossDead) or is simply gone. Two are different. The Hand can still land a blow
// before its valve goes, and is over when the door opens. KILLER T dies on its feet
// with a sliver left. And if RIG went down with it, he needs to see that.
const dying = (run, buried) => {
  if (run.won) return true;   // he's on his way out: no numbers, no hints, no buttons
  const b = run.boss; if (!b || b === buried || run.over) return false;
  if (b.k === 'hands') return !!b.done || b.phase === 'calm' || b.phase === 'cup' || b.phase === 'gone';   // from the last blow to RIG going down the throat
  return b.k === 'hand' ? !b.done && (b.phase === 'die' || b.phase === 'gone') : b.hp <= 0 || b.f?.st === 'dying';
};

const meet = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

// Everything drawn over the game: title, HUD, captions, cards, pause, touch.
// `game` is what main.js offers: { run, mode, level, order, view, sound, input,
// start(id, from, carry), title(), pause(on) }.
export class Ui {
  constructor(game) {
    this.game = game; const { view, sound, input } = game, body = this.body = document.body;
    this.near = $('#near'); this.hud = new Hud($('#hud'), input); this.voice = new Voice($('#say'), sound); this.voice.look = (run, x, y) => this.screen(run, x, y); this.script = this.voice.load(); this.teach = new Teach(this.near, input); this.offer = new Offer(this.near, input); this.fuse = new Fuse(this.near, this.hud);
    this.cards = new Cards($('#card'), $('#cut'), sound); this.attract = new Attract(view); this.ridge = new Ridge($('#title'), by => { if (this.state === 'title') this.other(by); }); $('#title').addEventListener('click', () => this.fold()); this.settle(); matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => this.settle());
    this.menu = new Menu($('#title .menu'), sound); this.menu.side = by => this.other(by); view.onFlash = x => { if (this.state === 'title') sound.flash?.(x); }; this.sheetMenu = new Menu($('#pause .menu'), sound);
    this.scheme = null; this.state = 'boot'; this.dead = 0;
    const size = () => { this.rem = parseFloat(getComputedStyle(document.documentElement).fontSize); }; size(); addEventListener('resize', () => { size(); if (this.state === 'title') { this.sentence(); this.fits(); } });
    this.touch = input.touch = new Touch($('#touch'), input); this.touch.game = game; this.arrange = new Arrange(this.touch, sound); body.classList.toggle('tablet', TABLET);
    // Turned upright, or squeezed into a narrow window: nothing goes on without you.
    const upright = matchMedia('(max-aspect-ratio:17/20) and (pointer:coarse)'), turn = () => { $('#turn b').textContent = /^land/.test(screen.orientation?.type || '') ? 'MAKE THIS WINDOW WIDER' : 'TURN IT SIDEWAYS'; if (upright.matches) game.pause(true); }; upright.addEventListener?.('change', turn); addEventListener('resize', turn); setTimeout(turn);
    this.cards.onGone = () => { this.hud.root.classList.add('live'); for (const k of ['armor', 'gun', 'tr']) this.hud.show(k, 3.4); };
    this.hud.sees = (x, y) => { const r = this.game.run, q = r && this.screen(r, x, y); return !!q && q.x > 0 && q.x < innerWidth && q.y > 0 && q.y < innerHeight; };
    this.hud.onDry = run => this.dry(run);
    this.hud.onCrust = (run, bad, late) => { if (late) sound.ui?.('crust'); this.crust(run, bad); };
    // Browsers only let sound start inside a real gesture.
    const wake = () => sound.wake?.(); for (const t of ['pointerdown', 'pointerup', 'touchend', 'keydown']) addEventListener(t, wake, { capture: true, passive: true });
    addEventListener('touchstart', e => { input.scheme = 'touch'; }, { capture: true, passive: true });
    for (const t of ['gesturestart', 'dblclick']) document.addEventListener(t, e => e.preventDefault());
    document.addEventListener('touchmove', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
    $('#title').addEventListener('click', e => { if (this.state === 'title' && !this.wanted()) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
    $('#title').addEventListener('click', e => { if (this.state === 'title' && this.first() && !e.target.closest('.row')) this.menu.rows[0].go(); });
    $('#done').addEventListener('click', () => this.next?.());
    $('#turn').innerHTML = '<svg viewBox="0 0 80 80"><path d="M26 8h28l4 4v56l-4 4H26l-4-4V12z"/></svg><b>TURN IT SIDEWAYS</b>';
    const mix = () => sound.mix?.({ sfx: save.set.sfx, music: save.set.music, voice: save.set.voice }); mix();
    // Another tab has written (save.look). The title shows it, and if the titan has been beaten there, it's another title.
    save.changed = () => {
      if (this.state === 'boot') return; mix(); this.settle(); if (this.state !== 'title' || $('#title .trip')) return;
      if (this.dawn !== !!this.game.run.dawn) this.game.title(); else { this.pick = Math.min(save.here, this.game.order.length - 1); this.titleRows(this.menu.i); }
    };
    this.set('boot');
  }
  // The script is a few KB; wait for it, but never let it hold up the game.
  async ready() { await Promise.race([this.script, new Promise(r => setTimeout(r, 2500))]); this.body.classList.add('ready'); }
  set(s) { this.state = s; this.body.dataset.ui = s; }
  // Nobody asked for a title: a tool or a link went straight to a level.
  hideTitle() { this.attract.stop(); this.set('play'); }

  // ---- Title
  // He's down, and nobody has begun again. stay: we come straight from the ending, and its picture and the name stay.
  get fallen() { return save.done && !save.climb; }
  // Whoever has beaten him once sees the morning, also while he's climbing him again (the same question as in materials.js).
  get dawn() { return MENU ? save.done : this.fallen; }
  title(run, stay) {
    this.set('title'); this.sure = stay ? meant() : null; if (run.dawn && save.hound) run.flags.hound = 'alive'; this.hud.root.classList.remove('live'); this.voice.clear(); this.cards.clear(); this.cards.black(false); this.next = null;
    Object.assign(run.director, { waves: [], lines: [], items: [] }); run.level.ambient = null;   // RIG, rain and the leg, nothing else
    if (run.dawn) this.attract.stop(); else this.attract.start(run); this.pick = Math.min(save.here, this.game.order.length - 1); const fresh = this.game.order.findIndex(id => save.fresh(id)); if (fresh >= 0) this.pick = fresh; this.ridge.back();
    this.body.classList.remove('credits'); this.body.classList.toggle('dawn', !!run.dawn); this.past(this.fallen);
    this.titleRows(0); $('#title').classList.remove('go'); if (!stay) { this.unroll(null); kick($('#title'), 'in'); } this.since = performance.now();
  }
  // What the whole climb came to, under the name in the morning picture. It stays until he presses something; then the menu.
  unroll(run) { $('#title .trip')?.remove(); const t = FINALE && run?.flags.trip, on = !!t && Object.keys(t).length > 0; if (on) $('#title .tag').after(journey(t, run.score)); this.body.classList.toggle('toll', on); this.scheme = null; }
  // A key, a button, a click or a thumb, anywhere. Not in the first moment: he may still be hammering at the ending.
  fold() { if (this.state !== 'title' || !$('#title .trip') || performance.now() - this.since < 700) return; this.game.sound.ui?.('go'); this.unroll(null); this.sure = meant(); }   // and the menu under it takes a moment again
  past(was = true) { const t = $('#title .tag'); t.textContent = `YOU ${was ? 'WERE' : 'ARE'} THE INFECTION.`; t.classList.toggle('past', was); }
  // Never been here: one big word, and anywhere on the screen will do.
  // Straight from the ending into this: did he mean it?
  wanted() { if (this.sure && !this.sure()) return false; this.sure = null; return true; }
  first() { return !save.far && !save.climb && !save.done; }
  // The next monster to the left or right (ui/ridge.js). Nothing happens while the tally hangs there, or in the first moment after the ending.
  other(by) { if (!this.wanted()) return; if ($('#title .trip')) { this.fold(); return; } if (this.ridge.turn(by)) { this.game.sound.ui?.('move'); this.titleRows(0); } }
  // The page behind it (view/pages.js), and the names at its foot: the one he's on, and who stands left and right of it.
  who(b) {
    const { view, sound } = this.game, L = this.ridge.list, n = this.ridge.at; view.page = n; sound.page?.(this.game.run?.dawn ? b.id : null); this.past(this.fallen && b.id === TITAN); $('#title .tag').classList.toggle('hush', !b.levels.length); this.sentence();
    let e = $('#title .ridge'); if (L.length < 2) { e?.remove(); return; }
    if (!e) { e = el('ridge'); $('#title').append(e); e.addEventListener('click', ev => { const q = ev.target.closest('[data-by]'); if (!q) return; ev.stopPropagation(); this.other(+q.dataset.by); }); }
    const side = (q, by) => (q ? `<button type="button" tabindex="-1" data-by="${by}">${by < 0 ? `<i>${q.name}</i>${turn(-90)}` : `${turn(90)}<i>${q.name}</i>`}</button>` : '<span></span>');
    e.innerHTML = side(L[n - 1], -1) + `<b>${b.name}</b>` + side(L[n + 1], 1);
  }
  // Where the sentence under the name ends, as parts of the screen, y from below: the picture makes room for it.
  sentence() { const q = $('#title .tag').getBoundingClientRect(); this.game.view.sentence = { x: q.right / innerWidth, y: 1 - (q.top + q.bottom) / 2 / innerHeight, h: 1.15 * q.height / innerHeight }; }
  // The line of controls gives way where a small screen has no room for it, under the last row or beside the monsters' names: whoever has so much to choose from knows the controls.
  fits() {
    const k = $('#title .keys'), q = k.getBoundingClientRect(), last = this.menu.root.querySelector('.row:last-child .lab')?.getBoundingClientRect(), names = $('#title .ridge')?.getBoundingClientRect();
    k.classList.toggle('off', this.state === 'title' && (!!last && last.bottom + 5 > q.top && last.left < q.right || !!names && names.left < q.right + 8 && names.top < q.bottom));
  }
  // Another monster than the titan: go on where he was, or begin.
  beastRows(b) {
    if (!b.levels.length) return [{ label: 'NOT YET', shut: true, go: () => { this.game.view.ending?.pages?.poke(); this.game.sound.ui?.('back'); } }, { label: 'OPTIONS', go: () => this.options(true) }];
    const C = save.of(b.id), start = { label: C ? 'FROM THE START' : 'CLIMB', go: () => this.climb(b.levels[0]) };
    return [...(C ? [{ label: 'CONTINUE', note: `<span>${[C.level.toUpperCase(), PLACE[C.level]].filter(Boolean).join(', ')}${C.from ? `<i>${clock(C.tally?.time || 0)}</i>` : ''}${C.score ? `<i>${commas(C.score)}</i>` : ''}</span>`, go: () => this.resume() }] : []), start, { label: 'OPTIONS', go: () => this.options(true) }];
  }
  // He has come to the end of a level that isn't the titan's: there's nothing to go on with, and if it was the last one that monster is down.
  beaten(run) { const id = run.level.id, b = beastOf(id); if (!b) return; if (b.end === id) save.felled[b.id] = true; save.hold(null, b.id); }
  titleRows(i) {
    const { order, sound } = this.game, id = order[this.pick], b = save.best[id], C = save.climb, far = save.far > 0, name = k => `${k.toUpperCase()}, ${PLACE[k]}`;
    const turn = far ? by => { const L = save.open(), n = L.length; this.pick = order.indexOf(L[(Math.max(0, L.indexOf(id)) + by + n) % n]); sound.ui?.('move'); this.titleRows(this.menu.i); } : null;
    const levels = { note: `<u>‹</u><span>${name(id)}${save.fresh(id) ? '<i style="padding:.25em .45em .15em;line-height:1;background:var(--orange);color:var(--ink);opacity:1;text-shadow:none">NEW</i>' : ''}${b?.time ? `<i>${clock(b.time)}</i><i>${GRADES[b.grade] || ''}</i>` : ''}</span><u>›</u>`, go: () => this.climb(id), turn };
    const fresh = (save.news & 3) < 3 ? [{ label: 'NEW MOVES', go: () => this.newMoves() }] : [];
    const start = { label: 'FROM THE START', go: () => this.climb(order[0]) }, dawn = this.fallen;   // after the ending that comes first: there's nothing left to continue
    const B = this.ridge.beast; this.who(B); if (B.id !== TITAN) this.menu.open(this.beastRows(B), i); else this.menu.open(this.first() ? [{ label: 'CLIMB', note: '<span class="okkey"></span>', go: () => this.climb(order[0]) }, ...fresh, { label: 'OPTIONS', go: () => this.options(true) }] : [
      ...(C ? [{ label: 'CONTINUE', note: `<span>${name(C.level)}${C.from ? `<i>${clock(C.tally?.time || 0)}</i>` : ''}${C.score ? `<i>${commas(C.score)}</i>` : ''}</span>`, go: () => this.resume() }, ...fresh] : []),
      ...(dawn ? [start] : []), ...(far ? [{ label: C || dawn ? 'START AT' : 'CONTINUE', ...levels }, ...(C ? [] : fresh)] : []),
      ...(C && far || dawn ? [] : [start]),
      { label: 'OPTIONS', go: () => this.options(true) },
    ], i);
    this.menu.root.classList.toggle('one', this.first()); $('#title').classList.toggle('many', this.menu.rows.length > 3); this.scheme = null;
    const u = this.menu.root.querySelectorAll('u'); u.forEach((q, n) => q.addEventListener('click', e => { e.stopPropagation(); turn(n ? 1 : -1); }));
  }
  // Back to the last checkpoint, exactly as a death would put you there.
  resume() {
    const C = save.of(this.ridge.beast.id); if (!C || this.state !== 'title') return;
    this.leave(); this.restored = C;
    setTimeout(() => this.cutTo(C.level, false, { cells: C.cells, score: C.score, flags: structuredClone(C.flags || {}), seed: C.seed, heat: C.from ? 0 : C.heat || 0, from: C.from || undefined }), 260);
  }
  leave() { this.attract.leap(); this.set('leaving'); $('#title').classList.remove('in'); $('#title').classList.add('go'); }
  climb(id) {
    if (this.state !== 'title') return;
    this.leave(); const here = id === this.game.order[0] && !this.game.run.dawn; if (id === this.game.order[0]) save.again();
    // The leg is already standing there: fly in. Anywhere else has to be built first.
    if (here) setTimeout(() => { this.attract.dive(); this.game.start(id); }, calm() ? 0 : 300);
    else setTimeout(() => this.cutTo(id), 260);
  }
  cutTo(id, from, carry) {
    this.attract.stop(); this.cards.black(true); this.set('cut');
    requestAnimationFrame(() => setTimeout(() => { this.game.start(id, from, carry); }, 60));
  }

  // ---- Play
  // What he has learnt so far, for a new run to start with (sim/run.js).
  knows() { return { lessons: Math.max(0, 3 - (save.taught.fuse || 0)), knowsLock: !!save.taught.lock, made: Object.keys(save.guns) }; }
  enter(run, fresh = true, card = true) {
    this.set('play'); this.dead = 0; this.next = null; const L = run.level;
    this.stage(run);
    const back = fresh && this.restored?.level === L.id ? this.restored : null; this.restored = null;
    if (fresh || this.tally?.id !== L.id) this.tally = back?.tally ? { ...back.tally } : { id: L.id, time: 0, hits: 0, chain: 0, kills: 0, deaths: 0, base: run.score };
    if (fresh) this.carry = back?.carry || { cells: [...run.cells], score: run.score, flags: structuredClone(run.flags || {}) };
    this.hud.root.classList.toggle('live', !(fresh && card)); this.fuse.stop(); this.hud.enter(run); this.teach.enter(run); this.near.querySelectorAll('.cap.loose,.empty').forEach(e => e.remove());
    save.begun(L.id); save.who = beastOf(L.id)?.id || save.who; this.point = run.checkpoint;
    if (this.advance || !fresh) this.keep(run); this.advance = false;
    if (fresh) this.voice.clear();
    if (fresh && card) this.cards.level(L.title, PLACE[L.id] || '', () => { const c = this.game.view.cam; if (!calm()) c.trauma = Math.min(1, c.trauma + .55); });
    this.cards.black(false);
  }
  on(e, run) {
    if (this.state !== 'play') return;
    if (e.type === 'say') this.voice.cue(e.id);
    if (e.type === 'bossDead') this.buried = run.boss;
    if (e.type === 'checkpoint') this.stamp(run, e);
    if (e.type === 'endShot') this.voice.hush();   // answered
    if (e.type === 'lampOwn' && e.n === 1) this.voice.breakOff('face_1');
    if (e.type === 'endTitle') this.credits(run);
    if (e.type === 'down') { const t = this.tally; t.deaths++; if (run.boss) t.tries = (t.tries || 1) + 1; this.add(run); this.dead = .0001; }
    if (e.type === 'gun' && run.cells.length > 1 && !(save.taught.mix >= 3)) { save.taught.mix = (save.taught.mix || 0) + 1; save.put(); }
    if (e.type === 'fuse') save.had(e.key);
    if (e.type === 'fuse' && e.lesson) { save.taught.fuse = (save.taught.fuse || 0) + 1; save.put(); }   // the first three in his life are an event (sim/cells.js)
    if (e.type === 'lockOpen' && e.shot) save.taughtOne('lock');
    if (e.type === 'cell' && e.out && e.asked) save.taughtOne('take');   // changed one on purpose: nobody has to tell him again
    this.hud.event(e, run); this.teach.event(e, run); if (e.type === 'fuse' && e.big) this.fuse.start(e, run, (x, y) => this.screen(run, x, y), this.rem, this.voice.line?.box);
  }
  // Write the climb down: here, with these guns, and this much behind you.
  keep(run) {
    const t = this.tally, L = run.level, at = run.checkpoint, start = L.start || {}, from = at.i >= 0 || at.x !== start.x || at.y !== start.y ? { x: at.x, y: at.y, i: at.i } : null, live = run.over ? 0 : 1;
    save.hold({ level: L.id, from, cells: run.cells, score: run.score, flags: run.flags, seed: (run.rng.s % 997) + 1, heat: run.heat, carry: this.carry, tally: { ...t, time: t.time + run.time * live, hits: t.hits + run.hits * live, kills: t.kills + run.kills * live } });
  }
  add(run) { const t = this.tally; t.time += run.time - (run.out?.t || 0);   // the walk out is nobody's time
    t.hits += run.hits; t.kills += run.kills; t.score = run.score - t.base; }
  // What the whole climb came to, level by level. It travels with his flags, so a climb that's put away keeps it, and the last card can read it.
  toll(run) { if (!FINALE) return; const t = this.tally; (run.flags.trip ||= {})[t.id] = { time: +t.time.toFixed(3), hits: t.hits, kills: t.kills, deaths: t.deaths, chain: t.chain, score: t.score, grade: grade(t, run.level) }; }
  // One level goes over into the next without a card (the ear into SHOCK): it's counted and kept all the same.
  through(run) {
    this.add(run); const t = this.tally; t.time -= run.ending?.t || 0; this.toll(run); save.score(t.id, { time: t.time, score: t.score, grade: grade(t, run.level) }); save.after(t.id); this.advance = true;
  }
  // It stopped. The name again, and one word of the tagline changed.
  credits(run) {
    this.voice.hush();
    this.add(run); if (run.ending?.since) this.tally.time -= run.time - run.ending.since; this.toll(run); const t = this.tally; save.score(t.id, { time: t.time, score: t.score, grade: grade(t, run.level) }); save.done = true; save.hound = run.flags.hound === 'alive'; save.hold(null);   // the hound: who sleeps behind RIG in the morning
    this.unroll(run); this.past(); this.body.classList.add('credits'); $('#title').classList.remove('go'); kick($('#title'), 'in');
  }
  // The dead half slams on beside RIG, then flies home to its corner, so the eye
  // learns where to look.
  crust(run, bad) {
    if (calm()) return;
    const at = this.game.view.shoulder(run), home = this.hud.cap.getBoundingClientRect(), c = el('', capsule()).firstChild, k = home.width || 90;
    c.setAttribute('class', 'cap loose slam'); c.style.width = k + 'px'; dose(c, run.cells, bad); this.near.append(c); this.loose = c;
    const x = at.x - k * 1.5, y = at.y - k * 1.05;
    c.animate([
      { transform: `translate(${x}px,${y}px) scale(2.1)`, opacity: 0 }, { transform: `translate(${x}px,${y}px) scale(1.25)`, opacity: 1, offset: .1 },
      { transform: `translate(${x}px,${y}px) scale(1.25)`, opacity: 1, offset: .66, easing: 'cubic-bezier(.6,0,.9,.4)' }, { transform: `translate(${home.left}px,${home.top}px) scale(1)`, opacity: 1 },
    ], { duration: 1050, fill: 'both' }).finished.then(() => c.remove(), () => c.remove());
  }
  // Nothing to throw: the same capsule, over his head, rattling its empty half.
  dry(run) {
    this.near.querySelector('.cap.empty')?.remove();
    const at = this.game.view.shoulder(run), box = el('cap empty', capsule() + '<b>YOUR LAST CELL</b>'), c = box.firstChild, k = (this.hud.cap.getBoundingClientRect().width || 90) * 1.7;
    c.setAttribute('class', 'cap dry'); c.style.width = k + 'px'; box.style.transform = `translate(${at.x}px,${at.y - k * .62}px)`; dose(c, run.cells, this.hud.bad); this.near.append(box);
    this.rattle = 1.1;
  }
  // The one word that says you won't have to climb this again.
  stamp(run, e) { this.flag?.el.remove(); const c = el('stamp', '<b>CHECKPOINT</b>'); this.near.append(c); this.flag = { el: c, x: e.x, y: e.y + 4.1, t: 1.9 }; }
  // The height for CHECKPOINT at x: as near to y as it can be without printing over the corners, the boss's name or the titan.
  aside(x, y) {
    const h = this.hud, u = this.rem, w = 11.5 * u, k = 1.8 * u, box = e => e.getBoundingClientRect(), taken = [h.armor, h.gun, h.name, h.word, h.tr].map(box); if (h.bossOn) taken.push(box(h.boss)); if (this.voice.line) taken.push(this.voice.line.box);
    for (const r of taken.sort((a, b) => a.top - b.top)) if (r.width && meet(r, { left: x - w, right: x + w, top: y - k, bottom: y + k })) y = r.top > innerHeight / 2 ? r.top - k : r.bottom + k;
    return y;
  }
  // Where a point of the level is on the screen.
  screen(run, x, y) { const v = this.game.view, q = run.path.at(x, y, 0, this.spot ||= v.cam.look.clone()).project(v.cam.c); return { x: (q.x * .5 + .5) * v.w, y: (.5 - q.y * .5) * v.h }; }
  // Who has the stage? A dying boss, for a moment. And from the Face's last breath on, nobody but
  // the titan and RIG, to the end of the game: no numbers, no names, and one key if he's lost.
  stage(run) {
    const on = !!run && (this.state === 'play' || this.state === 'paused'), last = on && dying(run, this.buried);
    if (last !== this.last) { this.last = this.hud.hold = this.teach.mute = this.voice.solemn = last; this.body.classList.toggle('dying', last); if (!last) this.hud.show('tr', 4); }
    this.body.classList.toggle('farewell', on && (!!run.flags.still || last && run.boss?.k === 'face'));
    return last;
  }
  frame(run, dt) {
    const { input, view, mode } = this.game;
    if (input.scheme !== this.scheme || input.padKind !== this.padKind) this.dress();
    const last = this.stage(run);
    this.body.classList.toggle('ending', !!run?.ending || run?.level.sink?.dark > 0); this.voice.frame(run, dt); this.cards.frame(dt);
    if (!run || this.state !== 'play') return;
    const t = this.tally; if (run.chainT > 0 && run.chain > t.chain) t.chain = run.chain; if (run.boss) { t.tries ||= 1; if ((t.boss ||= run.boss.k) !== run.boss.k) t.two = true; }   // how often he's been at the boss, and whether it's always the same one
    const L = this.voice.line; this.hud.stamped = !!this.flag; this.hud.said = L?.el.classList.contains('high') ? L.box : null;
    this.hud.frame(run, dt); this.touch.frame(run, dt); if (input.scheme === 'touch') { const on = (x, y) => this.screen(run, x, y); this.touch.thin(run, dt, on); this.touch.line(run, on); } if (this.loose && !this.hud.bad) { this.loose.remove(); this.loose = null; }
    // One hint and one message at a time. An order in the corner, or a picture beside RIG, and the hints wait.
    const at = (x, y) => this.screen(run, x, y), H = this.hud, thumbs = input.scheme === 'touch' && !!this.touch.ghosts?.on, pic = !!this.loose?.isConnected || this.rattle > 0; this.teach.busy = H.told() || !!H.later || pic || !!this.flag;
    // The row beside a bubble is there whenever he's near one. While his gun has room the hints wait for it; with a full gun he may not want it, and they don't.
    this.teach.row = !!this.offer.c && run.cells.length < 2;
    this.teach.frame(run, dt, view.shoulder(run), at, this.rem); this.fuse.frame(run); this.offer.frame(run, last || run.ending || run.won || run.flags.still || this.fuse.on || pic ? true : hushed(run) || this.flag ? 'key' : false, at, dt, this.rem, L?.box); this.game.sound.prompt = !!this.teach.k || this.teach.row || this.teach.busy || thumbs;   // he doesn't chat while somebody is being told something
    // The titan's words come first. A prompt that would sit on them waits, unless it's a wing on his back.
    const said = this.voice.line?.box, u = this.rem, T = this.teach; T.cover(!!said && !!T.k && T.k !== 'shake' && meet(said, T.area(u)) || T.k === 'cell' && this.offer.told);   // the row has a key of its own to show, and in the same place
    this.offer.box.classList.toggle('under', !!this.offer.c && (!!said && meet(said, this.offer.area(u)) || !!T.k && T.k !== 'cell' && meet(T.area(u), this.offer.area(u))));
    if (run.checkpoint !== this.point) { this.point = run.checkpoint; if (!run.over) this.keep(run); }
    if (this.flag) {
      const f = this.flag, q = this.screen(run, f.x, f.y), y = Math.max(90, q.y), off = this.aside(q.x, y) - y; f.off = Math.abs(off) >= Math.abs(f.off || 0) ? off : this.aside(q.x, y + damp(f.off, off, 9, dt)) - y;   // out of the way at once, back gently, and never back through the words
      f.el.style.transform = `translate(${q.x.toFixed(1)}px,${(y + f.off).toFixed(1)}px)`; f.el.classList.toggle('dim', busy(run, at, { left: q.x - 11 * u, right: q.x + 11 * u, top: y + f.off - 1.5 * u, bottom: y + f.off + 1.5 * u }) > 0); if ((f.t -= dt) <= 0) { f.el.remove(); this.flag = null; }
    }
    if (this.rattle > 0 && (this.rattle -= dt) <= 0) this.near.querySelector('.cap.empty')?.remove();
    if (this.dead) { const was = this.dead; this.dead += dt; if (was < .72 && this.dead >= .72) this.cards.black(true, true); }
  }
  // Every key on screen follows whatever was touched last.
  dress() {
    const { input } = this.game; this.scheme = input.scheme; this.padKind = input.padKind; this.body.dataset.scheme = input.scheme;
    $('#title .keys').innerHTML = line(input); this.fits(); $('#pause').classList.toggle('book', !!this.up); $('#pause .how').innerHTML = !this.up ? picture(input) : this.fresh ? news(input) : moves(input); this.body.querySelectorAll('.okkey').forEach(e => { e.innerHTML = glyph(input, 'ok') || press(input); });
    $('#pause .menu').classList.toggle('touch', input.scheme === 'touch');
  }

  // The titan is still in the middle of a sentence: it gets to finish it.
  get talking() { const L = this.voice.line; return !!L && L.cut === undefined && L.t < L.end - .5; }

  // ---- Between levels
  results(run) {
    this.set('done'); this.add(run); this.toll(run); const { order, level } = this.game, i = order.indexOf(level), last = i === order.length - 1;
    this.voice.hush();
    const next = last ? null : save.after(level); if (next) { save.hold({ level: next, from: null, cells: run.cells, score: run.score, flags: run.flags, seed: (run.rng.s % 997) + 1, heat: run.heat * .6 }); }
    const { s, fit } = this.cards.results(this.tally, run.level); $('#done').replaceChildren(s);
    $('.on', s).innerHTML = `<span class="okkey"></span><b>CLIMB ON</b>${last ? '' : `<i>${PLACE[next]}</i>`}`; this.scheme = null; fit();
    // One press. But not one that was still meant for the game: whoever is hammering a button hears nothing until he pauses, or until it has all been there to read.
    const yes = meant(); this.next = () => { if (!yes()) return; this.next = null; this.game.sound.ui?.('go'); if (last) this.game.title(); else { this.advance = true; this.cutTo(next, 'next'); } };
  }

  // ---- Pause, and options, which are the same sheet
  anchored(run) { const c = run.checkpoint, s = run.level.start || {}; return c.i >= 0 || c.x !== s.x || c.y !== s.y; }
  settings() {
    const { sound, input } = this.game, S = save.set, bar = k => ({ get: () => S[k], set: v => { S[k] = v; save.put(); sound.mix?.({ [k]: v }); } });
    const hints = { label: 'SHOW HINTS AGAIN', go: () => { save.forget(); this.teach.again(); hints.el.querySelector('.lab').textContent = 'HINTS ARE BACK'; } };
    return [{ label: 'SOUND', gap: true, bar: bar('sfx') }, { label: 'MUSIC', bar: bar('music') }, { label: 'VOICE', bar: bar('voice') },
      { label: 'CAMERA', flag: { words: ['NORMAL', 'CALM'], get: calm, set: v => { S.calm = v; save.put(); this.settle(); } } }, { label: 'CONTROLS', go: () => this.controls() }, hints, ...(this.game.mark?.rows() || [])];
  }
  // CAMERA. Views read view.calm, the camera cam.still: it works at once, also from the pause sheet.
  settle() { choose(save.set.calm); const v = this.game.view; v.calm = v.cam.still = calm(); }
  // Once, for whoever climbed before RIG learnt these. Opening it is enough.
  newMoves() {
    save.told(3); this.set('options'); this.fresh = true; this.up = () => { this.up = null; this.options(false); this.titleRows(0); };
    this.sheetMenu.open([{ label: 'ALL CONTROLS', go: () => this.controls() }, { label: 'BACK', gap: true, go: this.up }]);
    $('#pause .where').innerHTML = '<b>NEW MOVES</b>'; this.scheme = null; kick($('#pause'), 'in');
  }
  // Every move, for whoever looks it up, and for thumbs where the buttons go. Opens in place of the sheet it was on, and goes back to it.
  controls() {
    this.fresh = false; const S = save.set, from = this.state, back = this.up = () => { this.up = null; if (from === 'paused') { this.set('paused'); this.sheet(); } else this.options(true); };
    this.sheetMenu.open([...(this.game.input.scheme !== 'touch' ? [] : [{ label: 'MOVE THE BUTTONS', go: () => { this.set('arrange'); this.arrange.show(() => { this.set(from); this.controls(); }); } },
      { label: 'LEFT-HANDED', flag: { get: () => !!S.lefty, set: v => { S.lefty = v; save.put(); this.touch.place(); this.scheme = null; } } },
      { label: 'FLICK UP TO JUMP', flag: { get: hops, set: v => { S.flickup = v; save.put(); } } },
      { label: 'AUTO FIRE', flag: { get: auto, set: v => { S.autofire = v; save.put(); } } }]), { label: 'BACK', gap: true, go: back }]);
    $('#pause .where').innerHTML = '<b>CONTROLS</b>'; this.scheme = null;
  }
  options(on) {
    this.up = null; this.fresh = false;
    this.set(on ? 'options' : 'title');
    if (!on) { this.titleRows(this.menu.rows.length - 1); return; }
    this.sheetMenu.open([...this.settings(), { label: 'BACK', gap: true, go: () => this.options(false) }]);
    $('#pause .where').innerHTML = '<b>OPTIONS</b>'; this.scheme = null; kick($('#pause'), 'in');
  }
  pause(on) {
    if (this.arrange.open) { this.arrange.done = null; this.arrange.hide(); } this.up = null;
    this.set(on ? 'paused' : 'play'); this.game.sound.hush?.(on); if (on) this.sheet();
  }
  sheet() {
    const g = this.game, run = g.run, again = g.input.scheme === 'touch' ? 'TAP AGAIN.' : 'PRESS AGAIN.', b = beastOf(g.level), saved = !!save.of(b?.id);
    this.restart = { label: 'RESTART LEVEL', ask: { label: 'RESTART LEVEL?', note: `${again} YOU LOSE THIS CLIMB.` }, go: () => { g.pause(false); if (!this.carry.score && g.level === b?.levels[0]) save.hold(null, b.id); else this.advance = true; this.cutTo(g.level, false, this.carry); } };
    this.sheetMenu.open([
      { label: 'RESUME', go: () => g.pause(false) },
      ...(this.anchored(run) ? [{ label: 'LAST CHECKPOINT', go: () => { g.pause(false); this.add(run); this.cutTo(g.level, true); } }] : []),
      this.restart, ...this.settings(),
      { label: 'QUIT', gap: true, ask: { label: 'QUIT?', note: `${again} ${saved ? 'YOUR LAST CHECKPOINT IS SAVED.' : 'NO CHECKPOINT YET.'}` }, go: () => { g.pause(false); g.title(); } },
    ]);
    const r = this.game.run, L = r.level; $('#pause .where').innerHTML = `<b>${L.title}</b><span>${PLACE[L.id] || ''}</span><span>${clock(this.tally.time + r.time)}</span>`;
    this.scheme = null; kick($('#pause'), 'in');
  }

  // Returns true if the key was for a menu.
  key(k) {
    const w = way(k), s = this.state;
    if (s === 'title' && !this.wanted()) return true;
    if (s === 'title' && $('#title .trip')) { this.fold(); return true; }
    if (s === 'title') { if (k === 'Click') { if (this.first()) this.menu.rows[0].go(); return true; } if (w === 'start') { this.menu.ok(); return true; } return this.menu.key(k); }
    if (s === 'arrange') { if (w === 'back' || w === 'start') this.arrange.act('done'); return true; }
    if (this.up && w === 'back') { this.game.sound.ui?.('back'); this.up(); return true; }
    if (s === 'paused') { if (w === 'back' || w === 'start') { this.game.sound.ui?.('back'); this.game.pause(false); } else if (k === 'KeyR') this.sheetMenu.press(this.restart); else this.sheetMenu.key(k); return true; }
    if (s === 'options') { if (w === 'back' || w === 'start') { this.game.sound.ui?.('back'); this.options(false); } else this.sheetMenu.key(k); return true; }
    if (s === 'done') { if (w === 'ok' || w === 'start' || k === 'Click') this.next?.(); return true; }
    return s === 'cut' || s === 'leaving';
  }
}
