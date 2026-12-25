import { get } from '../core/net.js';
import { SMALL } from '../core/device.js';
import { CUES, UI } from './cues.js';

// Everything the player hears. One-shots answer events (cues.js). Loops, music
// and mood are worked out from the run every frame, so a retry from any
// checkpoint sounds right without having seen what came before.
//
//   sfx, loops ─ duck ─┐
//   music ─ tone ─ duck ┴─ muffle ─┐
//   voice ─────────────────────────┴─ glue ─ ceiling ─ out
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), smooth = (a, b, v) => { const u = clamp((v - a) / (b - a)); return u * u * (3 - 2 * u); };
const pickOf = a => a[Math.random() * a.length | 0], semi = n => 2 ** (n / 12);
const AIR = { itch: 'amb_leg', rash: 'amb_knee', fever: 'amb_ribs', sepsis: 'amb_throat', nausea: 'amb_gut', chills: 'amb_ice' };
// What a level can ask the band for, besides its own theme.
const SONGS = { sepsis: ['boss', 'drone', 'face', 'end'], nausea: ['tenant'], chills: ['hands'] }, THEME = { tenant: 'tenant', hands: 'hands' }, FIGHT = new Set(['boss', 'tenant', 'hands']);
const songs = (run, mode) => mode === 'title' ? ['title', 'itch'] : [run.level.id, ...(SONGS[home(run.level.id)] || ['boss'])];
// Lines for any time. The titan is not a chatterbox.
const QUIPS = { adapt: [['adapt_1', 'adapt_2'], .55], mutate: [['mutate_1'], .4], rise: [['rise_1', 'rise_2', 'rise_3'], .7], down: [['down_1', 'down_2'], .4], back: [['back_1', 'back_2', 'back_3'], .4] };
// The hundredth clank in a row says no more than the fourth did. These fade as they repeat.
const WEARY = { resist: .24, hit: .1, dent: .12, hit_shell: .16, tesla: .1, boom_s: .07, maw_crunch: .2, saw_bounce: .15, can_knock: .08, tub: .08, can_shut: .1 };
// Lines the whole scene stops for.
const PLAIN = new Set(['face_2', 'face_3', 'ear_1', 'sepsis_3', 'tenant_2', 'tenant_3', 'tenant_4', 'chills_3', 'both_1', 'both_3', 'both_4']);
// Sounds that only one level makes. They're fetched when it begins, and on a tablet let go of after it.
const ONLY = { nausea: /^(amb_gut|acid_|bob|hull_groan|flare|hiccup|squeeze|bell|ten_|shell_|lamp_loop|foghorn|tram_|gong|fog|can_|tub|boil_up|ship_bell|claw_rear|rattle_all)/, chills: /^(amb_ice|ice_|frost|snow_|hands_|cry$|white_|kite_|scoot)/ };
// The fights can be played on their own; they sound like the place they belong to.
const HOME = { tenant: 'nausea', hands: 'chills' }, home = id => HOME[id] || id;
const whose = n => Object.keys(ONLY).find(k => ONLY[k].test(n));
// A boss's last moments belong to it: nothing about cells, antibodies or RIG's rank then. The same rule as dying() in ui/ui.js, word for word,
// or the voice and the caption would part ways.
const ASIDE = /^(adapt|mutate|rise)_/, dying = (run, buried) => {
  const b = run.boss; if (!b || b === buried || run.over) return false;
  if (b.k === 'hands') return !!b.done || b.phase === 'calm' || b.phase === 'cup' || b.phase === 'gone';
  return b.k === 'hand' ? !b.done && (b.phase === 'die' || b.phase === 'gone') : b.hp <= 0 || b.f?.st === 'dying';
};
const APART = 24, CALM = 1.65;

// A tablet has a fraction of the memory. There, sounds are decoded at 32 kHz, and effects that sit at one place in the world in mono: about a third of the size.
const WIDE = /^(sfx\/)?(amb_|wind|thin|path_|dawn)/;

export class Sound {
  constructor() {
    this.vol = { sfx: 1, music: 1, voice: 1 }; this.buf = {}; this.tracks = new Map(); this.last = {}; this.live = {}; this.held = new Map(); this.want = new Map();
    this.decks = []; this.song = null; this.saying = null; this.queue = []; this.later = []; this.thump = 0; this.barrel = 0; this.beat = 0; this.quiet = 0; this.tender = 0; this.spoke = -99; this.clock = 0; this.mode = '';
    document.addEventListener('visibilitychange', () => { if (this.ctx?.suspend && !this.offline) document.hidden ? this.ctx.suspend() : this.ctx.resume(); });
  }

  // ---- Files. Effects are decoded up front; music and voice when they're needed.
  load() { return this.loading ||= this.fetchAll().catch(e => console.warn('sound:', e.message)); }
  async fetchAll() {
    try { this.decoder = new OfflineAudioContext(2, 1, SMALL ? 32000 : 48000); } catch { this.decoder = new OfflineAudioContext(2, 1, 48000); }
    this.man = await get('sound/manifest.json');
    this.loaded = await this.bring(k => !whose(k)); if (this.run) this.local(this.run.level.id);
  }
  async bring(want) {
    const files = Object.entries(this.man.sfx).filter(([k]) => want(k)).flatMap(([, m]) => m.files).filter(f => !this.buf[f]), n = files.length;
    await Promise.all(Array.from({ length: 6 }, async () => { while (files.length) { const f = files.shift(); try { this.buf[f] = this.slim(f, await this.decode(f)); } catch { /* a missing sound is silence */ } } }));
    return n;
  }
  // This level's own sounds.
  local(level) {
    const id = home(level); if (!this.man || this.here === id) return Promise.resolve(); this.here = id;
    if (SMALL) for (const [k, m] of Object.entries(this.man.sfx)) { const w = whose(k); if (w && w !== id) for (const f of m.files) delete this.buf[f]; }
    return ONLY[id] ? this.bring(k => whose(k) === id) : Promise.resolve();
  }
  async decode(f) { return this.decoder.decodeAudioData(await get('sound/' + f, 'arrayBuffer')); }
  slim(f, b) {
    if (!SMALL || b.numberOfChannels < 2 || WIDE.test(f)) return b;
    const m = new AudioBuffer({ length: b.length, numberOfChannels: 1, sampleRate: b.sampleRate }), o = m.getChannelData(0), l = b.getChannelData(0), r = b.getChannelData(1); for (let i = 0; i < o.length; i++) o[i] = (l[i] + r[i]) * .5; return m;
  }
  track(k) { if (!this.tracks.has(k)) this.tracks.set(k, this.decode(this.man.music[k].file).catch(() => null)); return this.tracks.get(k); }
  parts(name) { const M = this.man.music; return M[name + '_lo'] ? [name + '_lo', name + '_hi'] : M[name] ? [name] : []; }
  // Keep only what this level can ask for: a minute of music is 25 MB once decoded.
  stock(names) {
    this.names = names; if (this.run && this.mode !== 'title') this.local(this.run.level.id);
    const keep = new Set(names.flatMap(n => this.parts(n))); for (const d of this.decks) for (const p of this.parts(d.name)) keep.add(p);
    for (const k of this.tracks.keys()) if (!keep.has(k)) this.tracks.delete(k);
    for (const k of keep) this.track(k);
  }

  // ---- The desk
  wake() {
    const C = window.AudioContext || window.webkitAudioContext; if (!C || document.hidden) return;
    // After a call or a locked screen a tablet can say 'interrupted', or say it's running while its clock stands still. A touch mends both.
    if (this.ctx && !this.stuck) {
      if (this.ctx.state === 'running') { this.asked = 0; return; }
      const n = performance.now(); this.asked ||= n; if (n - this.asked < 1500) { this.ctx.resume?.()?.catch?.(() => { this.stuck = true; }); return; }   // it has been asked nicely
    }
    if (this.ctx) this.scrap(); this.asked = 0;
    this.load(); this.open(new C({ latencyHint: SMALL ? 'balanced' : 'interactive' })); this.ctx.resume?.()?.catch?.(() => {});
  }
  // Start again with a new context. Everything decoded is kept; loops and music pick themselves up on the next frame.
  scrap() {
    try { this.ctx.close?.(); } catch { /* it's gone already */ } this.stuck = false; this.still_ = null; this.held.clear(); this.live = {}; this.last = {}; this.decks = []; this.song = null; this.voice = null; this.ctx = null;
    if (this.saying) { this.saying = null; }
  }
  // Called every frame: is the clock really moving?
  pulse() {
    const c = this.ctx; if (!c || this.offline || document.hidden) return; const n = performance.now(), q = this.still_ ||= { t: -1, at: n };
    if (c.currentTime !== q.t || c.state === 'suspended' || this.hushed) { q.t = c.currentTime; q.at = n; if (c.currentTime > 0) this.stuck = false; } else if (n - q.at > 1500) this.stuck = true;
  }
  open(ctx) {
    this.ctx = ctx; this.offline = typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext;
    const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    const press = (o, to) => { const c = ctx.createDynamicsCompressor(); for (const k in o) c[k].value = o[k]; c.connect(to); return c; };
    const low = (f, to) => { const b = ctx.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = f; b.Q.value = .5; b.connect(to); return b; };
    this.master = gain(this.muted ? 0 : 1, ctx.destination);
    const ceiling = press({ threshold: -3, knee: 0, ratio: 20, attack: .001, release: .09 }, this.master), glue = press({ threshold: -16, knee: 10, ratio: 2.6, attack: .006, release: .2 }, gain(.72, ceiling));
    this.muffle = low(20000, glue);
    this.voiceBus = gain(0, glue); this.sfxDuck = gain(1, this.muffle);
    // Every hit has weight. All of them together is mud, so the bottom is shaved off the sum.
    const lean = ctx.createBiquadFilter(); lean.type = 'lowshelf'; lean.frequency.value = 130; lean.gain.value = -4.5; lean.connect(this.sfxDuck); this.sfxBus = gain(0, lean);
    // The air that's left when everything else stops: past the duck, but still under the player's volume.
    this.airBus = gain(0, this.muffle);
    this.musDuck = gain(1, this.muffle); this.tone = low(20000, this.musDuck); this.musBus = gain(0, this.tone);
    this.mix({});
  }
  get awake() { return this.ctx && this.man && (this.offline || this.ctx.state === 'running'); }
  glide(p, v, tc = .08) { if (p.goal !== undefined && Math.abs(p.goal - v) < Math.abs(v) * .004 + 1e-4) return; p.goal = v; const t = this.ctx.currentTime; p.cancelScheduledValues(t); p.setTargetAtTime(v, t, tc); }
  mix(o) {
    Object.assign(this.vol, o); if (!this.ctx) return; const sq = v => v * v;
    this.glide(this.sfxBus.gain, sq(this.vol.sfx) * .8, .03); this.glide(this.airBus.gain, sq(this.vol.sfx) * .8, .03); this.glide(this.musBus.gain, sq(this.vol.music) * .72, .03); this.glide(this.voiceBus.gain, sq(this.vol.voice) * 1.3, .03);
  }
  mute() { this.muted = !this.muted; if (this.ctx) this.glide(this.master.gain, this.muted ? 0 : 1, .02); }
  // Paused: the world holds its breath, the music goes next door, the line waits.
  hush(on) {
    this.hushed = on; if (!this.ctx) return;
    this.glide(this.tone.frequency, on ? 520 : 20000, .1);
    if (this.voice) { this.voice.src.playbackRate.setValueAtTime(on ? 0 : 1, this.ctx.currentTime + (on ? .05 : 0)); this.glide(this.voice.g.gain, on ? 0 : this.voice.k, .015); }
  }
  jolt(k) { this.thump = Math.max(this.thump, k); }

  // ---- One-shots
  // How loud and how far to the side, heard from where RIG stands.
  place(e, far = 1, side = 0) {
    const p = this.run?.p; if (!e || e.x === undefined || !p) return { g: 1, pan: 0 };
    const dx = e.x - p.x, dy = (e.y ?? p.y) - p.y - 1, d = Math.max(0, Math.hypot(dx, dy) - 6) / (10 * far);
    return { g: 1 / (1 + d * d) * (this.run.path?.bendBetween(p.x, e.x) ? .55 : 1), pan: side ? clamp(dx / (15 / side), -1, 1) * .9 : clamp(dx / 15, -1, 1) * .7 };
  }
  // Nothing at all for a moment, from `wait` seconds on. part() ends it on the spot, so what comes next arrives at full size, even over a line.
  shut(sec, wait = 0) { this.gap = [this.clock + wait, this.clock + wait + sec]; }
  part(sec = 0) { this.gap = null; this.free = sec; if (!this.ctx) return; const g = this.sfxDuck.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(1, t); g.goal = 1; }
  // Everything still ringing stops, now. What follows is heard against nothing.
  stop(tc = .03, only) { if (!this.ctx) return; const t = this.ctx.currentTime; for (const l of only ? [this.live[only] || []] : Object.values(this.live)) for (const v of l) if (v.end > t) { v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, tc); try { v.src.stop(t + tc * 8); } catch { /* already over */ } v.end = t; } }
  play(name, e, g = 1, r = 1, o = {}) {
    if (!this.awake) return; const m = this.man.sfx[name], c = this.ctx, t = c.currentTime; if (!m) return;
    const q = this.last[name] ||= { t: -9, i: -1 }; if (!o.at && t - q.t < (o.gap ?? .02)) return;
    const w = o.self ? { g: 1, pan: 0 } : this.place(e && (e.x === undefined && e.f ? e.f : e), o.far, o.side); g *= m.gain * w.g; if (this.saying && !o.self && o.far > 1) g *= .5; if (g < .012) return;
    let i = o.pick ?? Math.random() * m.files.length | 0; if (o.pick === undefined && i === q.i && m.files.length > 1) i = (i + 1) % m.files.length;
    const b = this.buf[m.files[Math.min(i, m.files.length - 1)]]; if (!b) { const w = whose(name); if (w && this.here && w !== this.here) this.slip('only loaded in ' + w + ', asked for in ' + this.here + ': ', { message: name }); return; } q.i = i; if (WEARY[name]) { q.w = (q.w || 0) * Math.exp((q.t - t) / 1.2) + 1; g /= 1 + Math.max(0, q.w - 4) * WEARY[name]; } q.t = t;
    const list = this.live[name] = (this.live[name] || []).filter(v => v.end > t);
    if (o.near && list.length >= m.max && list.every(v => v.v > g)) return;   // there's one nearer already
    if (list.length >= m.max) { let k = 0; if (o.near) for (let j = 1; j < list.length; j++) if (list[j].v < list[k].v) k = j; const v = list.splice(k, 1)[0];   // the farthest makes room, or else the oldest
      v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, .012); v.src.stop(t + .08); }
    const src = c.createBufferSource(), a = c.createGain(), at = t + (o.at || 0); src.buffer = b; src.playbackRate.value = r = r * (1 + (Math.random() * 2 - 1) * (m.pitchVar || 0));
    a.gain.value = g; src.connect(a); this.pan(a, w.pan).connect(o.clear ? this.airBus : this.sfxBus); src.start(at);   // clear: heard past the duck
    const end = at + (o.cut || b.duration / r); if (o.cut) { a.gain.setTargetAtTime(0, at + o.cut, .05); src.stop(at + o.cut + .3); }
    list.push({ src, g: a, end, v: g });
  }
  pan(node, v) { if (!v || !this.ctx.createStereoPanner) return node; const p = this.ctx.createStereoPanner(); p.pan.value = v; node.connect(p); return p; }
  ui(name) { const u = UI[name]; if (u) { this.wake(); this.play(u[0], null, u[1], u[2] || 1, { self: true, gap: .015 }); } }

  // ---- Loops. Ask every frame for as long as it should sound; stop asking and it goes.
  hold(name, g, o = {}) { if (g > .004) this.want.set(o.key || name, { name, g, ...o }); }
  settle() {
    const c = this.ctx, t = c.currentTime;
    for (const [k, w] of this.want) {
      const m = this.man.sfx[w.name], b = m && this.buf[m.files[0]]; if (!b) continue;
      let h = this.held.get(k);
      if (!h || h.name !== w.name) {
        h?.src.stop(t + .1); h = { name: w.name, src: c.createBufferSource(), g: c.createGain(), p: c.createStereoPanner?.() }; this.held.set(k, h);
        h.src.buffer = b; h.src.loop = true; [h.src.loopStart, h.src.loopEnd] = m.loop; h.g.gain.value = 0; h.src.connect(h.g); (h.p ? (h.g.connect(h.p), h.p) : h.g).connect(w.name === 'thin' ? this.airBus : this.sfxBus);
        h.src.playbackRate.value = w.r || 1; h.src.start(t, w.top ? 0 : m.loop[0] + Math.random() * (m.loop[1] - m.loop[0]));
      }
      const s = w.at ? this.place(w.at, w.far) : { g: 1, pan: 0 };
      this.glide(h.g.gain, w.g * m.gain * s.g, w.tc || .05); this.glide(h.src.playbackRate, w.r || 1, .06); if (h.p) this.glide(h.p.pan, s.pan, .06); h.off = 0; h.out = w.out || .07;
    }
    for (const [k, h] of this.held) if (!this.want.has(k)) { if (!h.off) { h.off = t + h.out * 6; this.glide(h.g.gain, 0, h.out); } else if (t > h.off) { h.src.stop(); this.held.delete(k); } }
    this.want.clear();
  }

  // ---- Music. Each theme is two recordings of the same performance, calm and
  // full, running in step; heat slides between them. A new theme that should hit
  // hard comes in on the old one's next bar.
  music(name, o = {}) {
    if (this.song === name) return; this.song = name; const old = this.decks.filter(d => !d.end);
    if (!name) { for (const d of old) this.fade(d, this.ctx.currentTime, o.out ?? 1.4); return; }
    Promise.all(this.parts(name).map(k => this.track(k))).then(bufs => {
      if (this.song !== name || !bufs.length || bufs.some(b => !b)) return;
      const c = this.ctx, m = this.man.music[this.parts(name)[0]], lead = m.loop ? (m.first_beat || m.loop[0]) - m.loop[0] : 0; let t = c.currentTime + .04;
      const was = o.hit && this.decks.find(d => !d.end && d.m.first_beat);
      if (was) { const bar = 240 / was.m.bpm, one = was.t0 + was.m.first_beat - was.m.loop[0]; t = one + Math.ceil((t + lead - one) / bar) * bar - lead; }
      for (const d of this.decks) if (!d.end) this.fade(d, t + lead * !!was, was ? .05 : o.out ?? 1.4);
      const d = { name, m, t0: t - (o.from || 0), g: c.createGain(), parts: [] }; d.g.gain.setValueAtTime(o.in ? 0 : 1, t); if (o.in) d.g.gain.linearRampToValueAtTime(1, t + o.in); d.g.connect(this.musBus);
      bufs.forEach((b, i) => { const src = c.createBufferSource(), g = c.createGain(); src.buffer = b; if (m.loop) { src.loop = true; [src.loopStart, src.loopEnd] = m.loop; } const k = (this.man.music[this.parts(name)[i]].gain ?? .6) / .6; g.gain.value = k * (bufs.length > 1 ? (i ? this.heat || 0 : (1 - (this.heat || 0)) * CALM) : 1);   // .6 is the level they were all mastered for
        g.gain.goal = g.gain.value; src.connect(g).connect(d.g); src.start(t, (m.loop ? m.loop[0] : 0) + (o.from || 0)); d.parts.push({ src, g, k }); });
      this.decks.push(d);
    });
  }
  fade(d, t, len) { d.end = t + len * 3 + .1; d.g.gain.cancelScheduledValues(t); d.g.gain.setTargetAtTime(0, t, len / 2); for (const p of d.parts) p.src.stop(d.end); }

  // What should be playing right now.
  score(run) {
    const e = run.ending, id = run.level.id, k = run.boss?.k;
    if (this.mode === 'title') return this.music('title', { in: 2, out: 1 });
    if (e) {
      if (e.t < 11) return this.music(null, { out: .8 });
      const from = e.t - 11, d = this.decks.find(q => q.name === 'end' && !q.end); if (d && Math.abs(this.ctx.currentTime - d.t0 - from) > 2) this.song = '';   // skipped ahead
      return this.music('end', { from, in: from > 2 ? .6 : 3 });
    }
    if (run.flags?.still || this.still) return this.music(null, { out: .08 });
    if (k === 'face') return this.music('face', { hit: true });
    if (run.duel?.end || id === 'sepsis' && run.flags?.quiet) return this.music('drone', { in: 3, out: 1.2 });
    if (run.boss?.st === 'fall') return this.music(null, { out: .25 });         // it's a long way down
    // Two that end quietly: the band is gone before the last word.
    if (k === 'tenant' && run.boss.phase === 'die' || k === 'hands' && ['calm', 'cup', 'gone'].includes(run.boss.phase)) return this.music(null, { out: .5 });
    if (k === 'hands' && run.boss.phase === 'arrive' && !run.boss.lost && run.boss.t < 5 && !(this.hug && this.clock > this.hug)) return this.music(null, { out: .7 });
    if (run.boss && !run.boss.done || run.duel) return this.music(THEME[k] || 'boss', { hit: true });
    this.music(id, { out: this.decks.some(q => FIGHT.has(q.name) && !q.end) ? 3 : 1.4, in: this.decks.length ? 1.2 : 0 });
  }

  // ---- The titan's voice. One line at a time, whoever asked for it.
  // The script comes first: it cuts a passing remark short rather than wait for it.
  say(id, o = {}) {
    if (!this.man?.voice[id]) return; if (!o.soft && this.saying?.soft) this.silence(.12); if (!o.soft) { this.later.length = 0; this.biding = null; }
    this.queue.push({ id, t: this.clock, ...o });
  }
  quip(kind, level) {
    const [ids, chance] = QUIPS[kind], r = this.run; if (this.saying || this.queue.length || this.clock - this.spoke < APART || Math.random() > chance) return false;
    if (!r || this.mode !== 'play' || r.ending || r.flags?.quiet || r.flags?.still || r.boss?.k === 'face' || r.won) return false;
    if (['adapt', 'mutate', 'rise'].includes(kind) && this.staged(r)) return false;
    const id = level ? ids[level - 1] : pickOf(ids.filter(q => q !== this.quipped)) || ids[0]; if (!id) return false;
    this.quipped = id; this.spoke = this.clock; if (kind === 'rise') { this.biding = { id, t: 0, still: 0 }; return true; } this.later.push({ id, t: kind === 'back' ? 1.4 : .8, go: () => this.say(id, { soft: true }) }); return true;
  }
  // A boss has begun to die. What's being said about cells stops there, and what was still to come isn't said. Everything else stays.
  // It has the stage: dying, or asking for quiet (boss.quiet: no hints, no banners, look).
  staged(run) { return dying(run, this.buried) || !!run.boss?.quiet && run.boss !== this.buried; }
  solemn(cut) {
    this.later = this.later.filter(q => !ASIDE.test(q.id || '')); this.queue = this.queue.filter(q => !ASIDE.test(q.id)); if (!cut || !this.saying || !ASIDE.test(this.saying.id)) return;
    this.saying = null; const v = this.voice; if (v) { this.glide(v.g.gain, 0, .11); v.src.stop(this.ctx.currentTime + .6); this.voice = null; }
  }
  // RIG's rank goes up in the middle of a fight, but nobody listens in one. So the line waits for a moment of quiet,
  // asks for less the longer it waits, and after five seconds says it anyway. (The rule is NAUSEA's: see speak() there.)
  bide(run, dt) {
    const q = this.biding, p = run.p; if (!q) return;
    if (this.mode !== 'play' || run.over || run.won || run.ending || run.flags?.quiet || run.flags?.still || run.boss?.k === 'face' || this.staged(run)) { this.biding = null; return; }
    const due = run.level.id === 'nausea' && run.level.lines?.some(l => l.wait !== undefined && !l.said);   // one of the level's own is waiting too: it goes first
    const calm = p.on && p.hurtT <= 0 && p.st !== 'down' && !run.foes.some(f => !f.dead && f.token && Math.abs(f.x - p.x) < 15 && Math.abs(f.y - p.y) < 10) && !run.bolts.some(b => Math.abs(b.x - p.x) < 8 && Math.abs(b.y - p.y) < 6);
    q.t += dt; q.still = calm ? q.still + dt : 0; if (q.t < .8 || due || this.saying || this.queue.length) { if (q.t > 8) this.biding = null; return; }
    if (q.still > .25 || q.t > 2 && calm || q.t > 3.5 && p.on || q.t > 5) { this.biding = null; this.say(q.id, { soft: true }); }
  }
  async speak(q) {
    const m = this.man.voice[q.id], line = this.saying = { id: q.id, soft: !!q.soft, text: m.text, dur: m.speech, start: 0, t: 0, wait: true }; let b = null;
    try { b = await this.decode(m.file); } catch { /* no recording: the caption still runs */ }
    if (this.saying !== line || !this.ctx) return;
    const c = this.ctx, src = c.createBufferSource(), g = c.createGain(), k = m.gain; if (b) { src.buffer = b; g.gain.value = this.hushed ? 0 : k; src.playbackRate.value = this.hushed ? 0 : 1; src.connect(g).connect(this.voiceBus); src.start(); this.voice = { src, g, k }; src.onended = () => { if (this.voice?.src === src) this.voice = null; }; }
    line.wait = false; line.start = c.currentTime; this.spoke = this.clock;
  }
  talk(dt) {
    const s = this.saying;
    if (s) { if (!s.wait && !this.hushed) { s.t += dt; if (s.t > s.dur + .55) this.saying = null; } return; }
    // A passing remark that had to wait is no longer worth making.
    this.queue = this.queue.filter(q => !q.soft || this.clock - q.t < 3); const q = this.queue.shift(); if (q) this.speak(q);
  }
  silence(tc = .15) { this.queue.length = 0; this.later.length = 0; this.biding = null; this.saying = null; if (this.voice) { this.glide(this.voice.g.gain, 0, tc); this.voice.src.stop(this.ctx.currentTime + 1); this.voice = null; } }

  // ---- The game talks to this
  enter(run, mode = 'play') {
    const again = this.run?.level.id === run.level.id && this.mode === mode; this.run = run; this.mode = mode; this.gaze = this.gears = null; this.still = this.out = this.lull = this.up = false; this.gasp = this.sizzle = this.sink = this.hug = 0; this.grind = null; this.hole = this.free = this.tender = 0; this.gap = null; this.calm = 2.5; this.inn = false; this.beat = 0; this.barrel = 0; this.hushed = false; this.later.length = 0; this.biding = null;
    if (!this.ctx || !this.man) return;
    if (!again) this.silence();
    this.glide(this.tone.frequency, 20000, .1); this.stock(songs(run, mode));
    if (again && this.fell && !this.mourned) this.quip('back'); this.fell = this.mourned = false;
  }
  slip(where, e) { const k = where + e.message; if (!(this.slips ||= new Set()).has(k)) { this.slips.add(k); console.error('sound:', where, e.message, (e.stack || '').split('\n')[1] || ''); } }
  on(e, run) { try { this.heard(e, run); } catch (x) { this.slip(e.type, x); } }
  heard(e, run) {
    if (!this.awake) return; this.run = run;
    if (this.mode === 'title' && !['footfall', 'creak', 'breath', 'shake'].includes(e.type)) return;
    if (e.type === 'down') { this.fell = true; this.mourned = this.quip('down'); }
    if (e.type === 'jawOut') this.out = true; if (e.type === 'bossDead') this.buried = run.boss;
    if (e.type === 'scorch') { this.sizzle = .14; this.seared = e; return; }
    const q = CUES[e.type]; if (!q) return;
    if (typeof q === 'function') q(this, e, run); else for (const c of Array.isArray(q[0]) ? q : [q]) this.play(c[0], e, c[1], c[2] || 1, c[3]);
  }
  frame(run, dt, mode) {
    this.pulse(); if (!this.awake || !run) return;
    if (mode && mode !== this.mode && mode !== 'done') this.mode = mode; if (run !== this.run) this.run = run;
    if (this.known !== run.level.id + this.mode) { this.known = run.level.id + this.mode; this.stock(songs(run, this.mode)); }
    if (this.staged(run)) this.solemn(dying(run, this.buried));
    this.talk(dt);
    if (!this.hushed) {
      this.clock += dt; for (const q of this.later) if ((q.t -= dt) <= 0) q.go(); this.later = this.later.filter(q => q.t > 0); this.bide(run, dt);
      try { this.world(run, dt); } catch (x) { this.slip('world', x); }
    }
    this.settle(); this.score(run); const n = this.decks.length; this.decks = this.decks.filter(d => !d.end || d.end > this.ctx.currentTime); if (this.decks.length < n && this.names) this.stock(this.names);   // a theme that has faded out is let go of
    // Heat opens the band up. A boss is never calm.
    const want = run.over || this.lull ? 0 : FIGHT.has(this.song) ? (run.boss?.aboard ? 1 : .62 + .38 * smooth(.5, 2.5, run.heat)) : this.song === 'face' ? .5 + .5 * (run.boss?.fear ?? 0) : smooth(.55, 2.3, run.heat); this.heat = (this.heat ?? want) + (want - (this.heat ?? want)) * Math.min(1, dt / 1.1);
    for (const d of this.decks) if (!d.end && d.parts.length > 1) { this.glide(d.parts[0].g.gain, (1 - this.heat) * CALM * d.parts[0].k, .1); this.glide(d.parts[1].g.gain, this.heat * d.parts[1].k, .1); }
    // Make room: for the voice first, then for anything enormous.
    this.thump *= Math.exp(-dt / .38); const line = this.saying && !this.saying.wait, e = run.ending, th = Math.min(1, this.thump); const plain = line && PLAIN.has(this.saying.id); let mus = plain ? .14 : line ? .3 : 1, fx = plain ? .16 : line ? .36 : 1;
    // run.hush: the band stops for a place, not for an event.
    // While the Face's eye is bare, the band holds back: it's looking, or it's leaning, and neither is an attack.
    if (e) { mus = (line ? .32 : 1) * (e.t < 48.4 ? 1 : e.t < 52 ? .22 : e.t < 62 ? .5 : 1); fx = 1; } if (run.won || this.hushed) mus *= .55; if (!run.boss) this.lull = false; if (this.lull) mus = 0; mus *= 1 - (run.hush || 0); const hand = run.boss?.k === 'face' && run.boss.hand; if (hand && (hand.st === 'cover' && hand.open || hand.st === 'press')) mus *= hand.st === 'press' ? .55 : .4; if (this.hole > 0) { this.hole -= dt; mus *= .1; } if (this.sink > 0) mus *= .45; if (this.gasp > 0) { this.gasp -= dt; mus *= .08; fx *= .15; }
    // While it's being kind, the world keeps its voice down: RIG's boots, the great turning, its own tread.
    const soft = this.clock < this.tender; if (soft) fx = Math.min(fx, .3);
    const fly = run.sheet?.st === 'slide' && run.sheet.up === 1; if (fly) { mus *= .03; fx *= .12; }
    const shut = fly || this.gap && this.clock >= this.gap[0]; if (shut && !fly) { mus = fx = 0; if (this.clock > this.gap[1]) this.gap = null; } if (this.free > 0) { this.free -= dt; fx = 1; }
    this.glide(this.musDuck.gain, mus * (1 - .6 * th), th > .3 ? .02 : fly ? .06 : plain ? .05 : line ? .1 : .3); this.glide(this.sfxDuck.gain, this.hushed ? .5 : fx, shut ? .02 : soft ? .3 : plain ? .035 : line ? .07 : .2);
    const inside = run.boss?.k === 'macrophage' && run.boss.st === 'inside';   // swallowed
    this.glide(this.muffle.frequency, run.p.st === 'down' && this.mode === 'play' ? 430 : inside ? 1300 : 20000, run.p.st === 'down' ? .09 : .16);
  }

  // Every loop there is, from the state of the run.
  world(run, dt) {
    const p = run.p, g = run.gun, id = run.level.id, dip = this.sink > 0 ? .25 : 1, c = g.charge || 0, on = g.firing && p.st !== 'down', T = run.titan, e = run.ending, title = this.mode === 'title';
    if (this.sink > 0) this.sink -= dt;   // the world holding its breath
    this.barrel = clamp(this.barrel + (on ? dt / 2.4 : -dt / .7));
    if (!title && !e) {
      const no = this.clock - (this.refused ?? -9) < .22, nk = no ? .4 : 1, nr = no ? .8 : 1;   // closed ice won't have it: the beam goes dull until it bites again
      if (g.key === 'B' && on) this.hold('torch', nk, { tc: .015, r: nr });
      if (g.key === 'BB' && on) this.hold('furnace_loop', (.55 + .45 * c) * nk, { tc: .02, r: (.92 + .12 * c) * nr });
      if (g.key === 'AB' && c > .02) this.hold('sunlance_loop', (on ? 1 : .4) * (.5 + .5 * c) * nk, { tc: .02, r: (.86 + .2 * c) * nr });
      this.full = g.key === 'AA' && c === 1 ? (this.full || 0) + dt : 0;
      if (g.key === 'AA' && g.armed && c > 0) this.hold('rail_charge', Math.max(.4, 1 - Math.max(0, this.full - .5) * .5), { top: true, tc: .01, out: .015, r: 1.05 });
      if (g.key === 'RR' && c > .05) this.hold('saw_loop', (on ? .35 : .22) * c, { key: 'spin', r: .55 + .3 * c });
      const near = k => run.shots.filter(s => s.k === k && !s.gone).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y)).slice(0, 2);
      near('saw').forEach((s, i) => this.hold('saw_loop', .9, { key: 'saw' + i, at: s, r: 1 + i * .06 })); near('wisp').slice(0, 1).forEach(s => this.hold('wisp_loop', .5 + .5 * c, { at: s, r: .85 + .3 * c }));
      if (run.shots.some(s => s.k === 'fire' && !s.gone)) this.hold('torch', .3, { key: 'embers', at: near('fire')[0], r: .8, tc: .2, out: .2 });
      if (this.sizzle > 0) { this.sizzle -= dt; this.hold('weld', .8, { key: 'sizzle', at: this.seared, r: 1.35, tc: .02, out: .06 }); }
      // The gear hall moves one notch each time the titan does.
      this.gears = null; let far = 34; for (const w of run.level.wheels || []) { const k = Math.hypot(w.x - p.x, w.y - p.y); if (k < far) { far = k; this.gears = w; } }
      let n = 0; const loud = [];
      for (const f of run.foes) {
        if (f.dead) continue;
        if (f.k === 'ywing') loud.push(f); else if (f.k === 'platelet' && f.st === 'weld') this.hold('weld', 1, { at: f }); else if (f.k === 'iris' && f.mode === 'beam' && f.st === 'fire') this.hold('sunlance_loop', .7, { key: 'iris', at: f, r: .75 });
        if (f.beam && f.k === 'killer') this.hold('sunlance_loop', .7, { key: 'kt', at: f, r: .8 });
      }
      loud.sort((a, b) => run.dist(a) - run.dist(b)); for (const f of loud.slice(0, 3)) this.hold('ywing_buzz', f.st === 'latch' ? 1.2 : .8, { key: 'buzz' + n, at: f, r: .94 + n++ * .05 + Math.min(.25, Math.hypot(f.vx || 0, f.vy || 0) * .012), tc: .1 });
      const on_ = loud.find(f => f.st === 'latch'); if (on_) this.hold('rattle', 1, { at: on_, tc: .02, out: .03 });
      if (run.tide) { const up = clamp(1.1 - (p.y - run.tide.y) / 34, .16); if (id === 'sepsis') { this.hold('boil', up * 1.3, { tc: .3, r: .85 + .3 * up }); this.hold('maw_loop', up * .5, { key: 'retch', tc: .4, r: 1.15 }); } else if (home(id) === 'nausea') this.hold('acid_loop', (.12 + .9 * clamp(1 - (p.y - run.tide.y) / 9) ** 1.3) * dip, { tc: .1, r: .92 + .12 * clamp(1 - (p.y - run.tide.y) / 9) }); else { const d = p.y - run.tide.y, near = clamp(1 - d / 5) ** 1.2; this.hold('flood', .2 + .3 * clamp(1 - d / 26) + .7 * near, { tc: .2, r: .9 + (run.tide.surge || 0) * .14 + .1 * near }); } }
      if (run.boss?.raking) { const h = run.boss, at = { x: h.front, y: h.ry }; if (h.raking === 1) this.hold('hand_drag', .7 + .4 * clamp(h.v / 14), { at, far: 2.5, tc: .1, r: .68 + .6 * clamp(h.v / 17) }); else this.hold('strain', 1, { at, far: 2.5, tc: .08, r: .85 + .4 * (h.tug || 0) }); }
      if (run.boss?.slip > 0) this.hold('hand_drag', 1.1, { key: 'slip', r: 1.35 + .35 * run.boss.slip, tc: .04 });
      const B = run.boss;
      if (B?.k === 'macrophage' && B.st !== 'fall') this.hold('maw_loop', B.st === 'hush' ? .15 : B.st === 'inside' ? 1.2 : 1, { at: { x: B.x, y: B.y }, far: 2.2, tc: .25, r: .85 + .25 * (B.gape || 0) + (B.st === 'choke' ? .2 : 0) });
      if (B?.k === 'wyrm' && B.J && B.phase !== 'swallowed') { let q = B.J[0], d = 1e9; for (const j of B.J) { const k = Math.hypot(j.x - p.x, j.y - p.y, j.d * .8); if (k < d) { d = k; q = j; } } this.hold('slither', clamp(Math.abs(B.v || 0) / 22, .12) / (1 + (d / 22) ** 2), { at: { x: q.x, y: p.y + 1 }, far: 3, tc: .12, r: .7 + clamp(Math.abs(B.v || 0) / 45, 0, .6) }); }
      // A squeeze on its way: you hear where it is.
      if (home(id) === 'nausea' && run.level.plugs) {
        for (const q of run.level.rings) if (q.f?.live && Math.abs(q.f.y0 - p.y) < 26 && Math.abs((q.x0 + q.x1) / 2 - p.x) < 30) this.hold('squeeze_loop', .9, { key: 'ring', at: { x: (q.x0 + q.x1) / 2, y: q.f.y0 }, far: 1.6, tc: .55, out: .1 });
        // The lift trembles for the last second before it goes.
        for (const q of run.level.rings) { const s = ((run.time / q.period + q.phase) % 1 + 1) % 1 * q.period - q.warn; if (s < 0 && s > -1 && Math.abs(q.a - p.y) < 14 && p.x > q.x0 - 8 && p.x < q.x1 + 8) this.hold('strain', .25 + .75 * (1 + s) ** 1.5, { key: 'lift', at: { x: (q.x0 + q.x1) / 2, y: q.a }, far: 2, tc: .05, out: .04, r: .55 + .2 * (1 + s) }); }
        for (const q of run.level.plugs) if (q.o?.live && Math.abs((q.y0 + q.y1) / 2 - p.y) < 20 && Math.abs(q.o.x0 - p.x) < 34) this.hold('squeeze_loop', .9, { key: 'plug', at: { x: (q.o.x0 + q.o.x1) / 2, y: (q.y0 + q.y1) / 2 }, far: 1.6, tc: .55, out: .1, r: 1.12 });
      }
      this.slid = p.slide > 0 ? (this.slid || 0) + dt : 0; if (this.slid > .36) this.hold('slide_loop', 1.7, { tc: .06, out: .06, r: .8 + .4 * clamp(Math.abs(p.vx) / 20) });
      // The Tenant: its feet when it's out of doors, the road when it comes along it, the lamp when it has one.
      if (B?.k === 'tenant') {
        if (!B.shell && B.moving > .1 && !B.body.gone) this.hold('ten_scuttle', 1.1 * Math.min(1, B.moving), { at: { x: B.body.x, y: B.body.y + 1 }, far: 4, tc: .04, r: 1.12 }); else if (B.shell && Math.abs(B.vx || 0) > 1) this.hold('ten_scuttle', .7, { at: { x: B.x, y: B.Y }, far: 4, tc: .1, r: .74 });
        const m = B.marks?.find(q => (q.kind === 'shove' || q.kind === 'drag') && q.eta <= 0); if (m) this.hold('hand_drag', 1.1, { key: 'road', at: { x: m.kind === 'drag' ? B.tail.tip[0] : m.x, y: B.Y }, far: 4, tc: .04, r: .8 });
        if (B.lamp > .5 && B.beams.length) { let lock = 0; for (const q of B.beams) lock = Math.max(lock, q.lock); this.hold('lamp_loop', .8 + .5 * lock, { at: { x: B.lampX, y: B.lampY }, far: 6, tc: .06, r: 1 + .55 * lock }); }
      }
      // Two palms, as big as a deck each.
      // Before a blow the strain climbs for exactly as long as they give you.
      if (B?.k === 'hands') { const q = B.clap || (B.strip && !B.strip.on ? B.strip : null) || (B.scoop && !B.scoop.on ? B.scoop : null); if (q) this.hold('strain', .25 + .75 * q.k, { key: 'gather', tc: .05, out: .04, r: .62 + .5 * q.k }); }
      if (B?.k === 'hands' && B.strip) this.hold('hands_rub', B.strip.on ? 1 : .22 * (B.strip.k || 0), { tc: .12, r: B.strip.on ? 1 : .8 });
      if (B?.k === 'hands' && B.scoop?.on) this.hold('ice_ride', 1.1, { key: 'plough', at: { x: B.scoop.front, y: p.y + 1 }, far: 5, tc: .06, r: .72 });
      // The sledge: it scrapes for as long as there's a rail under it, at the speed it's going. In the air there's only wind.
      const sled = run.sheet?.st === 'slide' ? run.sheet : null; if (sled && sled.up !== 1) this.hold('ice_ride', clamp(sled.v / 13) * (sled.up ? 1.25 : 1), { tc: sled.up ? .02 : .08, out: .015, r: .75 + .5 * clamp(sled.v / 21) }); else if (sled) this.hold('thin', 1.2, { tc: .18, out: .1, r: .8 + .3 * clamp((sled.x - run.level.sheet.leap[0]) / (run.level.sheet.leap[1] - run.level.sheet.leap[0])) });
      // The Wyrm working its way under your rib: one long tearing that climbs until it gives.
      if (this.grind) { const q = this.grind; if ((q.t -= dt) > 0) { this.hold('hand_drag', .35 + .45 * q.k, { key: 'grind', at: q, far: 3, tc: .1, r: .62 + .3 * q.k }); this.hold('strain', .3 + .6 * q.k, { key: 'rib', tc: .15, r: .75 + .4 * q.k }); } else this.grind = null; }
      if (this.gaze) { this.hold('gaze_loop', 1, { tc: .06 }); this.hold('sunlance_loop', .3, { key: 'gaze', r: .6 }); }
      // One plate left.
      if (p.hp === 1 && p.st !== 'down') { this.beat -= dt; if (this.beat <= 0) { this.beat = .86; this.play('heartbeat', null, .8, 1.35, { self: true }); } } else this.beat = .3;
    }
    // It has stopped fighting. It only breathes, and watches RIG climb past.
    const cup = run.boss?.k === 'hands' && run.boss.phase === 'cup'; if (cup) this.hold('thin', .5, { tc: .8, out: 1 });
    if ((run.flags?.still || cup) && !e && !run.over && p.st !== 'down') { this.calm -= dt; if (this.calm <= 0 && !(this.saying && !this.saying.wait)) { this.inn = !this.inn; this.play(this.inn ? 'breath_in' : 'breath_out', null, this.inn ? .3 : .42, this.inn ? .74 : .68, { self: true }); this.calm = this.inn ? 5.2 : 6.4; } }
    // Air. It thins out to nothing for the ending, and there are birds after.
    if (this.sky && run.boss?.st === 'fall') this.hold('thin', .55, { tc: .1, out: .5 }); else this.sky = false;   // on top of the shaft, under an open sky
    const open = this.out || run.flags?.still || run.boss?.k === 'face' || !!e, low = title ? .8 : 1;
    if (e) { const t = e.t; this.hold('wind', t < 1.2 ? .4 : t < 2.6 ? .16 : t < 48 ? Math.max(.07, .16 - (t - 2.6) * .02) : .13, { tc: .8, r: .8, out: 1 }); if (t > 53) this.hold('dawn', smooth(53, 60, t) * .9, { tc: 1.5, out: 2 }); }
    else if (open) { this.hold('wind', .75, { tc: .6, r: .95, out: .8 }); this.hold('amb_ribs', .5, { tc: 1 }); }
    else if (AIR[home(id)]) this.hold(AIR[home(id)], low * (run.over ? .5 : 1) * (1 - .7 * (run.hush || 0)) * dip, { tc: this.sink > 0 ? .06 : .5, out: .5 });
    const blow = Math.max(Math.abs(T.wind || 0) * .5, run.air ? Math.min(1, Math.hypot(run.air.x, run.air.y) / 22) : 0); if (!e && blow > .05) this.hold('wind', blow * dip, { key: 'breath', tc: .1, r: .8 + .5 * blow, out: .25 });
  }
}
