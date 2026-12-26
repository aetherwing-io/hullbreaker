import { clamp, damp, angDiff, hypot, smooth, lerp } from '../../core/math.js';
import { HEAD } from '../../levels/sepsis.js';

// The Face. It isn't fighting; it's frightened, and it is a face, so it does
// what a face does: stares, snaps, blows, weeps, and claws at itself.
//
// Two eyes, one per side of the nose, each under three clamped plates. Shoot the
// clamps off, then the eye, until it can't bear to look. Then the temple, and the
// last eye, hurt already, with nothing to hide it but a hand.
// run.face keeps the state after the fight, because the view (and the ending)
// still need to know what its face is doing.
const CLAMP = 156, EYE = 200, LAST = 340, BAR = [60, 160, 340];   // BAR: what a lamp, an eye and the last eye are worth on the bar, by the time they take. Each act is a third of it
const MOST = .3;                                                  // of the last eye, in one look: no gun ends this in two
const BITE = 58, STARE = 2.35;
const PEACE = 1.5, PEEK = 3.4, SCARE = 1, NAG = 1.5, GAP = 3.2, MERCY = 12, DREGS = .06;    // the hand over the eye: how long it has to be quiet before it looks, how long it dares to, how soon a shot scares it off, how much hammering it takes until it hits back; and the way from one gap between its fingers to the next
const WAY = 2.8, NEXT = 1.15, LIFT = [.6, 2.6], SOLID = .42;          // the ledges to the ear: seconds each, between one and the next, how far up (the first pair comes out right over RIG's head), and when they'll carry you
const PRESS = 1.8, REST = 3, SETTLED = 8;                         // its hand on your ledge: the warning, how long it stays, how long you have to have been there
const SEAR = .16, STING = .9;                                      // how long its own stare needs to burn a lamp off; how often a shot into the held-open eye makes it wince
const TEARY = 270, SPRAY = { wait: .3, on: 2.6, half: 2.1, v: 22, over: 3.4 };   // the second eye: what it takes, and the steam where a tear has landed: how soon, how long, how wide, how fast, how far above the eye
const POSTS = [[-10.4, -4.9], [10.4, -4.9], [0, 10.6]];           // clamps, from the eye's centre
export const DUCTS = [-19.5, -14.6, -5.2, 5.2, 14.6, 19.5];       // where it weeps, from the eye's centre
export const FINGERS = [-4.8, -1.6, 1.6, 4.8];
const STAB = 1.2;   // half as wide as a finger looks, give or take RIG's elbow

function makeEye(run, i, shut) {
  const L = run.level, [dx, y] = [HEAD.eye1, HEAD.eye2, HEAD.eye3][i], last = i === 2;
  return { i, x: L.head[i] + dx, y, R: HEAD.R, gx: 0, gy: -.3, lid: 1, want: 1, pupil: .35, squint: 0, clamps: POSTS.map(() => !shut && i === 0), done: shut, bare: shut || last, hurt: 0, flinch: 0, shake: 0 };
}

export const face = {
  start(run, o) {
    const stage = o.stage || 1;
    const b = {
      name: 'THE FACE', acts: 3, stage, st: 'wake', stT: 0, t: 0, hp: 0, max: (3 * BAR[0] + BAR[1]) * 2 + BAR[2], view: 5.5, focus: null, wait: 1.2, turn: 0,
      eyes: [makeEye(run, 0, stage > 1), makeEye(run, 1, stage > 2), makeEye(run, 2, false)], parts: [], beam: null, jaw: { k: 0, st: '', t: 0, rest: 2 }, breath: { k: 0, st: '', t: 0, x: run.level.head[0] + 22, y: HEAD.lip + 4 },
      tears: [], camp: { s: 0, t: 0 }, broke: {}, hand: { st: '', t: 0, x: 0, y: 0, k: 0, cov: 0, part: 0 }, fear: stage > 1 ? .7 : .35, said: stage > 1,
    };
    { const lost = run.flags.lost?.face || 0, c = b.eyes[0].clamps; if (stage === 1 && lost > 1) c[2] = false; if (stage === 1 && lost > 3) c[1] = false; }   // lost to it twice: the top lamp stays off, later one more
    run.face = b;
    arm(run, b, b.eyes[stage - 1]);
    b.hp = left(run, b);
    run.level.save?.(run, stage); run.emit('faceWake', { stage });
    return b;
  },
  step(run, b, dt) {
    const p = run.p, L = run.level;
    b.t += dt; b.stT += dt;
    const e = b.eyes[b.stage - 1], last = b.stage === 3;
    for (const q of b.eyes) look(run, b, q, dt);
    if (b.stage === 1 && b.t > 1.9 && !b.said) { b.said = true; run.emit('say', { id: 'face_1' }); }
    if (b.mine > 0 && (b.mine -= dt) <= 0) run.emit('say', { id: b.own === 1 ? 'face_4' : 'face_5' });   // it noticed
    if (!b.spared) b.hp = left(run, b) * (1 - (b.sunk || 0) / 4 * .94);   // spared: the bar goes as it is, nobody emptied it
    if (!b.pleaded && last && b.hand.slap) { b.pleaded = true; b.fear = 1; run.emit('say', { id: 'face_2' }); run.emit('faceHalf', {}); }
    b.fightWall = b.st === 'shut' || b.st === 'still' ? undefined : run.path.face(e.x).i;   // the wall this eye is in: seen from the side nobody can read its stare
    b.focus = { x: e.x, y: e.y, k: last ? .45 : .5, ky: last ? .5 : .3 }; b.view = last ? 7 : 5.5; if (b.stage === 2 && below(run, e)) { b.focus.ky = .55; b.view = 13; }   // from down there you have to see who's crying
    // Down at the lip the first lamps would hang behind its name, half out of the picture.
    if (b.stage === 1 && e.clamps.every(Boolean) && p.y < e.y - 14) { b.focus.ky = .46; b.view = 9.5; }
    if (!last && e.clamps[2] && !e.clamps[0] && !e.clamps[1]) { b.focus.y += 5; b.focus.ky = .5; b.view = 9; }
    // One left. It looks at it itself, afraid for it, and the picture goes along, once.
    if (b.seek > 0 && !last) { b.seek -= dt; const f = b.parts.find(f => f.clamp !== undefined && !f.dead); if (f) { const dy = Math.abs(f.y - p.y), k = smooth(0, .4, b.seek); b.focus = { x: lerp(e.x, f.x, k), y: lerp(e.y, f.y + 1, k), k: .5, ky: .3 + .35 * k }; b.view = Math.max(b.view, clamp((dy + 8) / .8, 22.5, 42) - 17); if (b.st === 'idle') { e.tx = clamp((f.x - e.x) / 13, -.8, .8); e.ty = clamp((f.y + 1 - e.y) / 13, -.8, .8); } } }
    shutIn(run, b, dt); jaw(run, b, dt); weep(run, b, dt); spray(run, b, dt); hand(run, b, dt);

    // Between the eyes, and at the end, it does nothing at all.
    if (b.st === 'shut') {
      e.want = 1; e.pupil = damp(e.pupil, .2, 2, dt);
      if (b.stT > 1.6 && !b.opened) { b.opened = true; gate(run, b.stage); }
      if (b.stT > .8) show(run, b, b.stT - .8, dt);   // looking first, so it opens in front of you
      const next = L.head[b.stage];
      const brow = b.stage === 1 ? HEAD.brow1 : HEAD.brow2;
      if (b.stT > 2.4 && (p.x > next + .8 ? p.y > brow - .5 : p.y > brow + 6)) {   // or up the outside of the first ledges, without ever turning the corner
        b.stage++; b.opened = false; b.st = 'wake'; b.stT = 0; b.wait = 1; b.turn = 0; b.fear = 1;
        arm(run, b, b.eyes[b.stage - 1]);
        L.save?.(run, b.stage); run.emit('faceWake', { stage: b.stage });
      }
      return;
    }
    if (b.st === 'still') {
      if (b.stT > (b.spared ? 2.4 : 1.4) && !b.yes) { b.yes = true; run.emit('say', b.spared ? { id: 'face_3', soft: true } : { id: 'face_3' }); }
      if (b.spared) { e.want = b.stT < 2.2 ? .1 : 1; e.pupil = damp(e.pupil, .45, 1.2, dt); b.fear = damp(b.fear, 0, .8, dt); if (b.stT > 1.6) mend(run, dt); if (b.stT > 6) { run.flags.still = true; b.way = way(run); run.boss = null; } return; }
      // It goes in with the eye wide open. One wince. Then it opens again, and it isn't frightened any more.
      if (b.stT < .3) e.lid = .03; e.want = b.stT < .3 ? .03 : b.stT < 1.1 ? .84 : .14; e.pupil = damp(e.pupil, 1, 1.4, dt); b.fear = damp(b.fear, 0, .8, dt);
      if (b.stT > 1.6) mend(run, dt);
      if (b.stT > 4.4) { run.flags.still = true; b.way = way(run); run.boss = null; }
      return;
    }
    if (b.st === 'wake') { e.want = 0; if (last && b.stT > 1.3 && !b.hand.st) cover(b, e); if (b.stT > (b.stage === 1 ? 2.6 : last ? 1.9 : 1.2)) idle(b, .3); return; }

    // Bare, it tires: heavy-lidded after every stare, for longer the longer this goes on.
    // So hiding from each one and shooting in between always gets there.
    { const lash = last && (b.hand.st === 'warn' || b.hand.st === 'rake'); e.want = e.flinch > 0 ? .86 : e.nip > 0 ? .5 : e.nod > .5 ? .94 : .04 + (last ? (b.sunk || 0) * .08 : 0) + b.fear * .06 + (lash ? .7 : last && b.hand.st === 'dug' ? (b.hand.t < .95 ? 0 : .7) : b.rest > 0 ? .24 : 0); e.flinch = Math.max(0, e.flinch - dt); b.rest = Math.max(0, (b.rest || 0) - dt); if (e.bare) e.bareT = (e.bareT || 0) + dt; }
    if (b.st === 'idle') {
      e.pupil = damp(e.pupil, .3 + b.fear * .15 + Math.sin(b.t * 9) * .04, 5, dt);
      b.wait -= dt;
      if (last) { dwell(run, b, e, dt); peek(run, b, e, dt); } else if (b.wait <= 0 && e.flinch <= 0 && !(b.stage === 2 && (b.tears.length || b.spray?.length))) choose(run, b);   // where it's just been a road, it isn't a danger yet
    } else if (b.st === 'gazeWarn') {
      e.pupil = damp(e.pupil, 1, 5, dt);
      const m = b.beam; m.a0 = aimAt(run, e); m.a = m.a0 - m.dir * m.arc;
      if (b.stT > .95) { to(b, 'gaze'); m.on = true; m.a1 = m.a; run.emit('gaze', { eye: e.i, x: e.x, y: e.y }); }
    } else if (b.st === 'gaze') gaze(run, b, e, dt);
    else if (b.st === 'breathIn' || b.st === 'breathOut') breathe(run, b, dt);
    else if (b.stT > 3) idle(b, .4);
  },
};
// What anyone looking at the screen could tell you about standing at (x, y) in t seconds.
face.danger = (run, b, x, y, t) => {
  let d = 0; const e = b.eyes[b.stage - 1], m = b.beam, h = b.hand, j = b.jaw;
  if (m && b.st === 'gaze' && b.stT > m.T) { const dx = x - m.x, dy = y + .85 - m.y; if (dx * Math.cos(m.a) + dy * Math.sin(m.a) > 0 && Math.abs(dx * Math.sin(m.a) - dy * Math.cos(m.a)) < 1.6) d = 1; }
  if (m && (b.st === 'gazeWarn' || b.st === 'gaze')) {
    const u = b.st === 'gaze' ? b.stT + t : t - (.95 - b.stT), T = m.T;
    if (u > -.15 && u < T) {
      const q = m.on ? m : pupilAt(e), a = m.a0 + m.dir * m.arc * (smooth(0, 1, clamp(u / T, 0, 1)) * 2 - 1), dx = x - q.x, dy = y + .85 - q.y, off = Math.abs(dx * Math.sin(a) - dy * Math.cos(a)), l = dx * Math.cos(a) + dy * Math.sin(a);
      if (l > 0 && off < 2.4 && !run.T.ray(q.x, q.y, x, y + .85) && !run.path.bendBetween(q.x, x)) d = Math.max(d, off < 1.1 ? 1 : .5);
    }
  }
  for (const q of b.tears) { const u = q.t + t; if (u > -.12 && u < q.on + .3 && y < q.y1 && y + 1.7 > q.y0) { const o = Math.abs(x - q.x); if (o < 1.5) d = Math.max(d, 1); else if (o < 2) d = Math.max(d, .3); } }
  if (h.st === 'warn' || h.st === 'rake') {
    const u = h.st === 'rake' ? h.t + t : t - (h.W - h.t);
    if (u > -.12 && u < .45) {
      if (h.side) { if (y < h.sy + 1.1 && y + 1.7 > h.sy - .9 && x > Math.min(h.xa, h.xb) - 1.6 && x < Math.max(h.xa, h.xb) + 1.6) d = Math.max(d, 1); }
      else if (y < h.y0 + 2 && y + 1.7 > h.y1 - .5) for (const i of h.on) { const o = Math.abs(x - h.x - FINGERS[i]); if (o < STAB + .2) d = Math.max(d, 1); else if (o < STAB + .6) d = Math.max(d, .35); }
    }
  }
  if (j.st === 'warn' || j.st === 'snap') { const x0 = run.level.head[0] + 15, u = j.st === 'warn' ? t - (.78 - j.t) : j.t + t; if (u > -.15 && u < .35 && x > x0 - .6 && x < x0 + 14.6 && y > HEAD.lip - 1 && y < HEAD.lip + 8.8) d = 1; }
  return d;
};
// Where someone who knows this fight would be: behind a plate while it stares or
// blows, otherwise on the landing that looks straight at the next thing to break.
// null once it shuts, because then the way on is up.
face.stand = (run, b) => {
  const p = run.p;
  if (b.st === 'shut' && b.stage === 2 && b.opened && p.y < HEAD.brow2 - 1) { const G = doorway(run, 2), up = (b.spray || []).some(s => s.y1 > HEAD.brow2 && s.t < s.on - 1.6); return p.y > HEAD.brow1 + 6 && !p.on && up ? { x: G.x + 6, y: HEAD.brow2 } : { x: G.x - (up ? 0 : 3.4), y: HEAD.brow1 }; }
  if (b.st === 'shut' || b.st === 'still') return null;
  const e = b.eyes[b.stage - 1]; let q = null;
  if (b.stage === 2) {
    if (p.y > e.y - 4) return { x: e.x + (p.x < e.x ? -1 : 1) * 17.4, y: HEAD.brow1 + 22.6 };
    const s = (b.spray || []).filter(s => s.t > -.3 && s.t < s.on - .5).sort((a, c) => Math.abs(a.x - p.x) - Math.abs(c.x - p.x))[0]; if (s) return { x: s.x, y: s.y0 };
    return { x: e.x + (p.x < e.x ? -1 : 1) * 11.7, y: HEAD.brow1 };
  }
  for (const f of b.parts) if (!f.dead && !f.ghost && (!q || f.y < q.y)) q = f;
  if (!q) return null;
  let s = q.clamp === 1 ? 1 : q.clamp === 0 ? -1 : p.x < e.x ? -1 : 1;
  // A ledge it has pushed down, or has its hand on, is no place to be. Other side; failing that, the floor.
  const lost = d => b.broke[d] || (b.hand.st === 'press' && b.hand.s === d);
  if (lost(s)) { if (lost(-s)) return { x: e.x + s * (b.beam ? 14.6 : 8.5), y: HEAD.brow2 }; s = -s; }
  if (b.beam || b.st === 'breathIn' || b.st === 'breathOut') return { x: e.x + s * 13.8, y: e.y + (p.y > e.y + 1.5 ? 4.7 : -3.7) };
  // The inner edge of a landing: from there every gun can hit. The top clamp is out of reach of fire and saws except from the perch.
  if (q.clamp === 2) return ['B', 'BB', 'RB', 'RS'].includes(run.gun.key) ? { x: e.x + 5.3, y: e.y + 9.2 } : { x: e.x + (s > 0 ? 11 : -14.6), y: e.y + 8.9 };
  const right = s > 0 || (q.pupil && ['B', 'BB', 'RB'].includes(run.gun.key));
  return { x: e.x + (right ? 11.6 : -15), y: e.y - 7.9 };
};
const to = (b, st) => { b.st = st; b.stT = 0; };
const idle = (b, wait) => { to(b, 'idle'); b.beam = null; b.wait = wait; };
const foe = (run, x, y, r, o) => run.addFoe('part', x, y - r, { w: r * 2, h: r * 2, r, touch: 0, weak: true, shape(x0, y0, x1, y1, q) { return circle(this.x, this.y + this.r, this.r + q, x0, y0, x1, y1); }, ...o });

function circle(cx, cy, r, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0, n = dx * dx + dy * dy, k = n ? clamp(((cx - x0) * dx + (cy - y0) * dy) / n, 0, 1) : 0, x = x0 + dx * k, y = y0 + dy * k;
  return hypot(x - cx, y - cy) < r ? { x, y } : null;
}
function left(run, b) {
  let hp = 0;
  for (const f of b.parts) if (!f.dead && f.hp > 0) hp += f.hp / f.max * f.worth;
  if (b.stage < 2) hp += 3 * BAR[0] + BAR[1];
  if (b.stage < 3) hp += BAR[2];
  return hp;
}

// --- The eyes -------------------------------------------------------------
function arm(run, b, e) {
  b.parts = [];
  POSTS.forEach(([dx, dy], i) => {
    if (!e.clamps[i]) return;
    const f = foe(run, e.x + dx, e.y + dy, 1.25, { hp: CLAMP, worth: BAR[0], points: 800, heat: .12, clamp: i, eye: e.i });
    f.onDie = () => { e.clamps[i] = false; b.fear = Math.min(1, b.fear + .1); e.shake = .6; run.emit('platePop', { x: f.x, y: f.y + 1.2, i, eye: e.i }); run.shake(f.x, f.y, .5); if (!e.clamps.some(Boolean)) bare(run, b, e); else if (e.clamps.filter(Boolean).length === 1) b.seek = 2.6; };
    b.parts.push(f);
  });
  const last = e.i === 2, second = e.i === 1, hp = last ? LAST : second ? TEARY : EYE, h = b.hand; if (second) hold(run, 4);
  const f = b.iris = foe(run, e.x, e.y, 2.9, { hp, worth: last ? BAR[2] : second ? 3 * BAR[0] + BAR[1] : BAR[1], points: last ? 6000 : 3000, heat: .3, ghost: !last && !second, eye: e.i, pupil: true });
  const felt = at => { if (at?.k !== 'burn') e.felt = .12; };   // what goes on burning makes no noise
  // The second one cries with its lower lid drawn up: from underneath there's only lid. You have to be level with it.
  f.guard = (r, q, at) => last && !(b.trig > 0) && b.trig !== undefined || felt(at) || e.lid > .5 || second && below(run, e) || last && ['rake', 'dug'].includes(h.st) && Math.abs(f.x - h.px) < 5 || h.cov > .5 && (h.part < .5 || last && at?.k !== 'burn' && !(b.trust > .3) && !through(h, at?.x ?? f.x));        // shut, or behind its fingers
  f.onHit = (r, q, dmg, at) => {
    felt(at); if (at?.k !== 'burn') e.held = .3; if (last && f.hp < h.least) { f.hp = h.least; h.scare = Math.max(h.scare || 0, SCARE); }
    if (f.hp < f.max * DREGS && !(last && h.least > f.max * DREGS)) f.hp = 0;   // too little left to see on the bar: then it's over
    if (f.hp <= 0) return quietly(run, f, last ? laid : spent);
    e.hurt += dmg; e.shake = Math.max(e.shake, .15);
    if (e.hurt > (last ? BITE * 1.5 : BITE) && f.hp > 0) { e.hurt = 0; e.flinch = last ? .5 : 1.15; e.shake = .5; b.fear = 1; run.emit('eyeHurt', { x: f.x, y: f.y + 2.9, eye: e.i }); if (b.st === 'gaze' || b.st === 'gazeWarn') { run.emit('gazeEnd', {}); idle(b, 1.2); } if ((b.stage === 1 || settled(run, e)) && !b.tears.length) drop(run, b, e); }
  };
  const spent = () => {
    e.done = true; e.want = 1; run.emit('eyeShut', { x: e.x, y: e.y, eye: e.i }); if (second) hold(run, 999);   // they're the way up now
    if (b.beam?.on) run.emit('gazeEnd', {});
    b.beam = null; b.tears = []; b.spray = []; b.hand.st = ''; to(b, 'shut');
  };
  // The last shot. Nothing left to hide, so it stops hiding.
  const laid = () => {
    run.flags.face = 'shot';
    if (b.beam?.on) run.emit('gazeEnd', {});
    b.beam = null; b.tears = []; h.st = 'stop'; h.t = 0; h.side = false; to(b, 'still'); run.bolts.length = 0;
    e.lid = .03; run.emit('faceStill', { x: f.x, y: f.y + f.r });
  };
  b.parts.push(f);
  // While a lamp still holds it, no shot does the eye any harm. But it feels every one: it winces, and the lamps that are left light up.
  const s = b.skin = e.i > 0 || !e.clamps.some(Boolean) ? null : foe(run, e.x, e.y, 2.9, { hp: 1e9, points: 0, weak: false, eye: e.i });
  if (s) s.guard = () => { e.shake = Math.max(e.shake, .3); if (!(e.stung > 0) && b.st !== 'shut') { e.stung = STING; e.nip = .22; b.fear = Math.min(1, b.fear + .04); run.emit('eyeSting', { x: s.x, y: s.y + s.r, eye: e.i }); } return true; };
}
// While it's awake there's no way back to where you came from, and nothing follows you in from there.
export const EDGE = [1.4, 2.3];   // from the corner where its face begins, far enough in that the picture doesn't turn with you; a railing comes up there
function shutIn(run, b, dt) {
  if (b.stage > 2) return;
  const p = run.p, x = run.level.head[b.stage - 1] + EDGE[b.stage - 1], base = b.stage === 1 ? HEAD.lip : HEAD.brow1;
  if (p.x < x && p.x > x - 4 && p.y > base - 3 && !['down', 'recover'].includes(p.st)) { p.x = Math.min(x, p.x + 14 * dt); p.vx = Math.max(p.vx, 0); }
  for (const f of run.foes) if (!f.part && !f.dead && !f.duel && f.x < x) f.dead = f.lost = true;
}
// These don't blow up. They stop.
function quietly(run, f, then) { f.dead = true; run.kills++; run.score += f.points * (1 + run.diagnosis); run.chain++; run.chainT = 2.4; then(); }
function bare(run, b, e) { e.bare = true; b.iris.ghost = false; if (b.skin) b.skin.dead = b.skin.lost = true; b.skin = null; run.emit('eyeBare', { x: e.x, y: e.y, eye: e.i }); }
function look(run, b, e, dt) {
  const p = run.p, a = Math.atan2(p.y + 1 - e.y, p.x - e.x), d = Math.min(1, hypot(p.x - e.x, p.y - e.y) / 13), jit = b.fear * .05;
  // Small quick jumps, then holds, the way eyes really move.
  e.nextLook = (e.nextLook || 0) - dt;
  if (e.nextLook < 0) { e.nextLook = run.rng.range(.12, .5); e.tx = Math.cos(a) * d + run.rng.range(-jit, jit); e.ty = Math.sin(a) * d + run.rng.range(-jit, jit); }
  // The first eye can't help looking at the lamp you're standing by. A short, frightened look, and back to you.
  if (b.stage === 1 && e.i === 0 && !e.bare && b.st === 'idle') {
    let q = null, d = 7.5; for (const f of b.parts) if (f.clamp !== undefined && !f.dead) { const k = hypot(f.x - p.x, f.y + f.r - p.y - 1); if (k < d) { d = k; q = f; } }
    e.dart = (e.dart ?? .5) - dt; if (q && e.dart < 0) { if (e.dart > -.65) { e.tx = clamp((q.x - e.x) / 10, -1, 1); e.ty = clamp((q.y + q.r - e.y) / 10, -1, 1); e.nextLook = .1; q.eyed = .5; b.fear = Math.min(1, Math.max(b.fear, .7)); e.shake = Math.max(e.shake, .12); } else e.dart = 1.3; }
  }
  for (const f of b.parts) if (f.eyed > 0) f.eyed -= dt;
  if (b.st === 'gaze' && b.beam && b.eyes[b.stage - 1] === e) { e.tx = Math.cos(b.beam.a) * .8; e.ty = Math.sin(b.beam.a) * .8; }
  e.gx = damp(e.gx, e.tx || 0, 16, dt); e.gy = damp(e.gy, e.ty || 0, 16, dt);
  e.lid = damp(e.lid, e.want, e.want > e.lid ? (e.done || b.spared && b.stT > 2.2 ? 2.2 : e.nod > 0 ? 5 : 14) : 3.4, dt); e.nod = Math.max(0, (e.nod || 0) - dt); e.shake = Math.max(0, e.shake - dt);
  // Behind the hand only as much of it counts as shows between two fingers. Held against the picture: they leave 2.3 m either side of the pupil.
  const f = b.iris; if (f && e.i === 2 && f.eye === 2) { f.r = b.hand.st === 'cover' ? 2.3 : 2.9; f.w = f.h = f.r * 2; }
  if (f && !f.dead && f.eye === e.i) { f.x = e.x + e.gx * 4.9; f.y = e.y + e.gy * 4.9 - f.r; }
  const s = b.skin; if (s && s.eye === e.i) { s.x = e.x + e.gx * 4.9; s.y = e.y + e.gy * 4.9 - s.r; s.ghost = e.lid > .6; }
  if (e.i === 1 && b.stage === 2 && f) f.hidden = e.lid > .5 || below(run, e);
  e.brim = damp(e.brim || 0, e.i === 1 && b.stage === 2 && !e.done && below(run, e) ? 1 : 0, 7, dt);
  if (peeps(b, e)) { const h = b.hand; if (f) f.hidden = e.lid > .5 || h.cov > .5 && h.part < .5; if (h.open && h.st === 'cover') { e.tx = (h.slotx || 0) * GAP / 4.9; e.ty = -.12; if (b.trust > .85) { const off = b.mercy > MERCY * .46 && b.mercy < MERCY * .58; e.tx = off ? -.75 : clamp((run.p.x - e.x) / 20, -.6, .6); e.ty = off ? .3 : -.5; } } }   // left in peace it looks down at him, and once it dares to look away
  e.stung = Math.max(0, (e.stung || 0) - dt); e.nip = Math.max(0, (e.nip || 0) - dt);
}
// Where the drawn fingers leave a gap, from the middle of the hand, for the left, the middle and the right one. On the way from one to the next a finger goes right across.
const through = (h, x) => { const s = clamp(h.slotx || 0, -1, 1), a = -2.6 + s * (s < 0 ? 3.6 : 3.4), c = 2.2 + s * (s < 0 ? 3.2 : 3.6); return Math.abs(s - Math.round(s)) < .3 && x > h.px + a - .3 && x < h.px + c + .3; };
// The landing on each side of the second eye: how long it carries.
const hold = (run, s) => { for (const f of run.T.floors) if (f.perch) { f.loose = s; f.wear = 0; if (f.gone > 0) f.gone = .01; } };
const below = (run, e) => run.p.y < e.y - 6.5;
// At the second eye: standing on something level with it. Then its tears find you, or the landing up there would be a place to sit the fight out. Riding up on the steam isn't settling.
const settled = (run, e) => e.i === 1 && !!run.p.on && run.p.y > e.y - 4;
// Nobody has fired since it lifted its hand. It gives in by itself: lays the hand down, shuts the eye, and lets you by.
function letBe(run, b, e) {
  const f = b.iris, h = b.hand; run.flags.face = 'spared'; b.spared = true; b.quiet = true; f.dead = f.lost = true; b.beam = null; b.tears = []; run.bolts.length = 0;
  h.st = 'stop'; h.t = 0; h.side = h.open = false; e.flinch = e.nip = 0; to(b, 'still'); run.emit('faceStill', { x: f.x, y: f.y + f.r, spared: true });
}
const peeps = (b, e) => e.i === 2 && b.stage === 3;
const weary = (b, e) => (e.bare ? (b.rest = 1 + Math.min(2.2, (e.bareT || 0) / 22)) : 0);
const pupilAt = e => ({ x: e.x + e.gx * 4.9, y: e.y + e.gy * 4.9 });
const aimAt = (run, e) => { const q = pupilAt(e); return Math.atan2(run.p.y + .9 - q.y, run.p.x - q.x); };

// The stare: a burning line that sweeps across where you are. Plates stop it.
function gaze(run, b, e, dt) {
  const m = b.beam, p = run.p, T = m.T, u = b.stT / T;
  const slip = u >= 1 && m.past && !m.past.dead && b.stT < T + 2.4;   // the first one gets away from it: on past you, into its own lamp
  if (u >= 1 && !slip) { run.emit('gazeEnd', {}); idle(b, (b.stage === 1 ? 1.2 : 1) + weary(b, e)); return; }
  e.pupil = damp(e.pupil, .9, 8, dt);
  if (!slip) m.a0 += clamp(angDiff(m.a0, aimAt(run, e)), -1, 1) * .3 * dt;
  if (slip) m.a += clamp(angDiff(m.a, Math.atan2(m.past.y + m.past.r - m.y, m.past.x - m.x)), -1.5 * dt, 1.5 * dt);
  else m.a = m.a0 + m.dir * m.arc * (smooth(0, 1, u) * 2 - 1) + Math.sin(b.t * 31) * .008 * b.fear;
  cast(run, m, e);
  const own = lampIn(b, m);
  if (own) {   // a lamp stands in it: whoever is behind the lamp is safe, and the lamp isn't
    m.hx = own.x; m.hy = own.y + own.r; m.wall = true; own.sear = (own.sear || 0) + dt; own.flash = .09;
    if (own.sear > SEAR) return seared(run, b, e, own);
  }
  const r = hypot(m.hx - m.x, m.hy - m.y), c = Math.cos(m.a), s = Math.sin(m.a);
  for (const h of [.35, .85, 1.35]) {
    const dx = p.x - m.x, dy = p.y + h * p.h / 1.7 - m.y, l = dx * c + dy * s;
    if (l > 1 && l < r + .3 && Math.abs(dx * s - dy * c) < .5) { run.hurt(1, m.x, m.y, 'gaze'); break; }
  }
}
// Its stare is stronger than you are. Get it to look at you across one of the lamps that hold its own
// lid, and it burns the lamp off. The shock ends the stare, and for a moment it can't look at all.
function lampIn(b, m) {
  const c = Math.cos(m.a), s = Math.sin(m.a), l1 = hypot(m.hx - m.x, m.hy - m.y);
  for (const f of b.parts) { if (f.clamp === undefined || f.dead) continue; const dx = f.x - m.x, dy = f.y + f.r - m.y, l = dx * c + dy * s; if (l > 1 && l < l1 + 1 && Math.abs(dx * s - dy * c) < f.r + .35) return f; }
  return null;
}
function seared(run, b, e, f) {
  b.own = (b.own || 0) + 1; if (b.own < 3) b.mine = .9; run.emit('lampOwn', { x: f.x, y: f.y + f.r, eye: e.i, n: b.own }); run.emit('gazeEnd', {}); e.flinch = .9; e.shake = .6; b.fear = 1; idle(b, .95); b.sob = true;   // it hurt itself, and it cries: water comes next, whatever was due
  run.emit('eyeHurt', { x: e.x + e.gx * 4.9, y: e.y + e.gy * 4.9, eye: e.i }); f.hp = 0; run.slay(f, 'B');
}
function cast(run, m, e) {
  const q = pupilAt(e), F = run.path.face(e.x), c = Math.cos(m.a), s = Math.sin(m.a);
  let l = 46;
  if (c > 0) l = Math.min(l, (F.x1 - 1.6 - q.x) / c); else if (c < 0) l = Math.min(l, (F.x0 + 1.6 - q.x) / c);
  m.x = q.x; m.y = q.y; m.hx = q.x + c * l; m.hy = q.y + s * l; m.wall = false;
  const w = run.T.ray(q.x, q.y, m.hx, m.hy);
  if (w) { m.hx = w.x; m.hy = w.y; m.wall = true; m.o = w.o; }
}

// --- What it does next ----------------------------------------------------
function choose(run, b) {
  const p = run.p, e = b.eyes[b.stage - 1], n = b.turn++;
  const open = e.clamps.filter(q => !q).length, list = b.stage === 1 ? (open < 1 ? ['gaze', 'breath'] : open < 3 ? ['gaze', 'breath', 'tears'] : ['tears', 'gaze', 'breath', 'gaze']) : ['tears', 'tears', 'gaze', 'tears', 'claw'];
  let k = list[n % list.length]; if (b.sob) { b.sob = false; b.turn--; k = 'tears+'; }
  if (k === 'breath' && b.tears.length) { b.turn--; b.wait = .2; return; }   // not while its tears are falling: it would drag you into the water
  if (k === 'gaze') stare(run, b, e, .72, STARE);
  else if (k === 'breath') { to(b, 'breathIn'); run.emit('breathIn', { x: b.breath.x, y: b.breath.y }); }
  else if (k === 'claw') { claw(run, b); b.wait = 2.7; }
  else { tears(run, b, e, k === 'tears+' ? 3 : b.stage === 2 && !(b.ridden > 4) ? 1 : 2); b.wait = b.stage === 1 ? 1.7 : 1.2; }
}

function stare(run, b, e, arc, T) {
  const p = run.p; b.beam = { on: false, dir: p.y < e.y ? run.rng.sign() : -Math.sign(p.x - e.x) || 1, arc, T, a0: aimAt(run, e), a: 0, x: 0, y: 0, hx: 0, hy: 0 };
  if (b.stage === 1 && !b.own) {   // toward the lamp nearest to you
    const m = b.beam, q = pupilAt(e); let d = 9;
    for (const f of b.parts) if (f.clamp !== undefined && !f.dead) { const k = angDiff(m.a0, Math.atan2(f.y + f.r - q.y, f.x - q.x)); if (Math.abs(k) < Math.abs(d)) { d = k; m.past = f; m.dir = Math.sign(k) || m.dir; } }
  }
  to(b, 'gazeWarn'); run.emit('gazeWarn', { eye: e.i, x: e.x, y: e.y });
}

// --- The last eye ---------------------------------------------------------
// It can't look and it can't not look. The hand comes down over the eye. The
// fingers part, to see if you're still there. You are, so it lashes out, and while
// the hand is busy with you there is nothing over the eye at all. Past half, what
// looks out between the fingers is the stare.
function cover(b, e) { const h = b.hand; h.fx = h.st ? h.px : e.x; h.fy = h.st ? h.py : e.y + 26; h.st = 'cover'; h.t = 0; h.side = h.again = h.near = h.open = h.slap = h.stared = h.hurt = false; h.cT = 0; h.scare = 0; b.nag = 0; h.least = b.iris.hp - LAST * MOST; }
// It is afraid of you, and it can't help looking. Leave it in peace and the fingers part, first here, then there. One shot
// too many and they're shut. Charging a gun makes no noise. Go on hammering at the hand and it hits back, with its eye
// squeezed shut; but then it has to see whether it got you.
function noise(run, e) {
  if (e.felt > 0) return true;   // something touched the hand, or the eye. A saw still running along the wall somewhere is no noise
  for (const s of run.shots) { if (s.gone || s.ring || s.t > .7 && !s.pts) continue; const q = s.pts?.length ? s.pts[s.pts.length - 1] : s, x = q.x ?? q[0], y = q.y ?? q[1]; if (hypot(x - e.x, y - e.y) < 7) return true; }
  return false;
}
function peek(run, b, e, dt) {
  // Only what he fires, not what's still flying or burning when he has stopped.
  b.trig = run.gun.firing ? 1.3 : Math.max(0, (b.trig || 0) - dt); const h = b.hand, loud = b.trig > 0 && noise(run, e); e.felt = Math.max(0, (e.felt || 0) - dt); b.peace = loud ? 0 : (b.peace || 0) + dt; if (h.st !== 'cover') { b.calm = b.mercy = 0; b.sunk = damp(b.sunk || 0, 0, 9, dt); return; }
  h.cT += dt;
  // Spare it, and it notices. The fingers stay open, the shaking stops, and the hand lifts off the eye, a little at a time. The first shot, at whatever, brings it back down.
  b.mild = loud || run.gun.firing ? 0 : (b.mild || 0) + dt; b.mercy = h.open && b.trust > .85 ? (b.mercy || 0) + dt : 0; if (b.mercy > MERCY) return letBe(run, b, e);
  // It takes its time, and you can watch it: four times a slow blink, the lid rests lower, the hand sinks further aside, the bar goes out by a quarter.
  { const n = Math.min(4, Math.floor(b.mercy / MERCY * 5)); if (n > (b.calm || 0)) { e.nod = 1.1; run.emit('faceCalm', { x: e.x, y: e.y, n }); } b.calm = n; b.sunk = damp(b.sunk || 0, n, n ? 1.3 : 9, dt); }
  const spared = h.open && b.mild > 3.5; b.trust = damp(b.trust || 0, spared ? clamp((b.mild - 3.5) / 4.5, 0, 1) : 0, spared ? 1.6 : 12, dt);
  if (spared) { h.cT = Math.min(h.cT, PEEK - .5); h.stared = true; h.slot = 0; h.slotT = .6; b.fear = damp(b.fear, 0, .5, dt); if (!b.eased && b.trust > .3) { b.eased = true; run.emit('faceEase', { x: e.x, y: e.y }); } } else b.eased = false;
  if (!h.open) {
    if (loud) b.nag = (b.nag || 0) + dt;
    if (b.nag > NAG || h.hurt && h.cT > .35) { h.hurt = false; b.turn++; if (b.camp.t > SETTLED && !b.broke[b.camp.s]) press(run, b); else claw(run, b); return; }
    if (h.cT > .6 && b.peace > PEACE) { h.open = true; h.least = b.iris.hp - LAST * MOST; h.cT = h.scare = 0; h.stared = false; h.slot = h.slotx = run.rng.int(-1, 1); h.slotT = 1; b.nag = 0; run.emit('facePeek', { x: e.x + h.slot * GAP, y: e.y }); }
    return;
  }
  // From one gap to the next, never the same twice.
  if ((h.slotT -= dt) < 0) { h.slotT = run.rng.range(.75, 1.15); h.slot = h.slot ? (run.rng.chance(.6) ? 0 : -h.slot) : run.rng.sign(); run.emit('faceShift', { x: e.x + h.slot * GAP, y: e.y }); }
  h.slotx = damp(h.slotx, h.slot, 9, dt);
  if (loud || e.flinch > 0 || h.scare > 0) h.scare += dt * (e.held > 0 ? .4 : 1);   // hit it through the gap and it freezes; hit the hand and it's gone
  e.held = Math.max(0, (e.held || 0) - dt);
  if (h.scare > SCARE || h.cT > PEEK) {
    const scared = h.scare > SCARE; h.open = false; h.cT = 0; h.hurt = scared && (b.hides = (b.hides || 0) + 1) % 2 === 0; run.emit('faceHide', { x: e.x, y: e.y });
  } else if (!h.stared && h.cT > .9 && b.iris.hp < LAST * .55 && !h.scare) { h.stared = true; stare(run, b, e, .5, 1.7); }
}

// Stay up on one side too long and it moves you. It doesn't hit: it lays its hand
// on your two ledges, they groan, and it leans until they go. Then it rests there,
// and the eye, with nothing over it, watches where you went.
function dwell(run, b, e, dt) {
  const c = b.camp, p = run.p, s = p.x < e.x ? -1 : 1; if (s !== c.s) { c.s = s; c.t = 0; }
  if (p.on) c.up = p.y > HEAD.brow2 + 3; c.t = Math.max(0, c.t + (c.up ? dt : -dt));
}
function press(run, b) {
  const h = b.hand, l = run.T.floors.filter(f => f.soft === b.camp.s); if (!l.length) return claw(run, b);
  h.ls = l; h.s = b.camp.s; h.top = Math.max(...l.map(f => f.y0)); h.x = l.reduce((a, f) => a + (f.x0 + f.x1) / 2, 0) / l.length;
  h.fx = h.px; h.fy = h.py; h.st = 'press'; h.t = 0; h.side = h.again = h.near = h.fell = false;
  run.emit('facePress', { x: h.x, y: h.top }); for (const f of l) run.emit('creak', { x: (f.x0 + f.x1) / 2, y: f.y0 });
}
// It puts them back.
function mend(run, dt) {
  let n = 0;
  for (const f of run.T.floors) if (f.soft && f.live) { if (f.wear > 1) f.wear = 1; } else if (f.soft) {
    if (f.gone) { f.gone = 0; f.fall = Math.min(f.fall, 1.35); run.emit('faceMend', { x: (f.x0 + f.x1) / 2, y: f.y0, t: f.fall / .62, n: n++ }); }   // t: seconds until it's home
    f.fall -= dt * .62; if (f.fall <= 0) { f.fall = f.wear = 0; f.live = true; }
  }
}

// Then it makes you a path to its ear, a step at a time. Each ledge slides out of the
// wall, low, and lifts into place, and if you're already on it, it lifts you too.
function way(run) {
  run.level.tick = lay;   // the fight is over, so the level carries this on
  return run.T.floors.filter(f => f.gate === 'gate3').sort((a, c) => a.y0 - c.y0 || a.x0 - c.x0).map((f, n) => ({ f, n, t: -n * NEXT - .01, out: 0 }));
}
function lay(run, dt) {
  const W = run.face?.way; if (!W) return;
  // The floor under the eye is no way on: neither end of it opens again. And whoever still stands on it after four seconds is shown the way once more.
  const p = run.p, L = run.level, low = p.y < HEAD.crown - 2;
  if (low && p.y > HEAD.brow2 - 3 && !['down', 'recover'].includes(p.st)) { const a = L.head[2] + .8, b = L.head[3] - .6; if (p.x < a && p.x > a - 4) { p.x = a; p.vx = Math.max(p.vx, 0); } if (p.x > b && p.x < b + 4) { p.x = b; p.vx = Math.min(p.vx, 0); } }
  W.astray = low && p.y < HEAD.brow2 + 4 ? (W.astray || 0) + dt : 0; W.called = Math.max(0, (W.called ?? 5) - dt);   // the first look comes by itself
  if (W.astray > 4 && !W.called) { W.called = 7; run.emit('wayCall', { x: L.head[2] + 38, y: HEAD.crown }); }
  for (const q of W) {
    const f = q.f, was = q.t; f.dy = 0; if (q.home) continue;
    if ((q.t += dt) < 0) continue;
    const u = Math.min(1, q.t / WAY), y = -LIFT[q.n < 2 ? 0 : 1] * (1 - smooth(.22, 1, u)), at = { x: (f.x0 + f.x1) / 2, y: f.y0, w: f.x1 - f.x0, n: q.n, of: W.length };
    if (was < 0) run.emit('facePath', { ...at, t: WAY }); else f.dy = y - f.py;   // t: seconds until it's home
    f.py = y; q.out = smooth(0, SOLID, u); f.live = u > SOLID; f.fall = f.live ? 0 : 1e-6;   // in sight before it's solid
    if (u >= 1) { q.home = true; run.emit('facePathHome', at); }
  }
}

// Tears: hot coolant out of the ducts under its lids. It pours over everything below.
function tears(run, b, e, n) {
  const p = run.p, pool = DUCTS.map(d => e.x + d).sort((a, c) => Math.abs(a - p.x) - Math.abs(c - p.x)).slice(0, n + 1);
  pool.splice(run.rng.int(1, pool.length - 1), 1); // always leave a dry side
  if (settled(run, e)) pool[0] = clamp(p.x, e.x - 20.6, e.x + 19.6);
  const base = b.stage === 1 ? HEAD.lip : HEAD.brow1, top = b.stage === 1 ? HEAD.brow1 : HEAD.brow2;
  pool.forEach((x, i) => {
    const y = Math.abs(x - e.x) < 9 ? rim(e, x) : top - 3.6;
    b.tears.push({ x, y1: y, y0: base, t: -1 - i * .18, on: 1.5, head: y }); run.emit('tearWarn', { x, y });
  });
}
const rim = (e, x) => e.y - Math.sqrt(Math.max(0, e.R ** 2 - (x - e.x) ** 2));   // the lower edge of the eye
// One tear, over wherever you're standing.
function drop(run, b, e) {
  const w = clamp(run.p.x - e.x, -20.6, 19.6), low = Math.abs(w) < 9.2 ? rim(e, e.x + w) : -1e9, x = e.x + w, y = run.p.y + 2 < low ? low : (b.stage === 1 ? HEAD.brow1 : HEAD.brow2) - 2.9;   // over the lid, or if you're higher than that, out of the seam in the brow
  b.tears.push({ x, y1: y, y0: b.stage === 1 ? HEAD.lip : HEAD.brow1, t: -1, on: 1.1, head: y }); run.emit('tearWarn', { x, y });
}
function weep(run, b, dt) {
  const p = run.p;
  for (const q of b.tears) {
    const was = q.t; q.t += dt;
    if (was < 0 && q.t >= 0) run.emit('tear', { x: q.x, y: q.y1 });
    if (q.t < 0) continue;
    q.head = Math.max(q.y0, q.y1 - q.t * 46); q.tail = q.t > q.on ? q.y1 - (q.t - q.on) * 46 : q.y1;
    if (!q.hit && Math.abs(p.x - q.x) < 1.02 && p.y + p.h > q.head && p.y < q.tail && run.hurt(1, q.x, p.y, 'tear')) q.hit = true;   // one tear, one hit: it throws you up, and you may well come down in it again
  }
  if (b.stage === 2) for (const q of b.tears) if (q.t > q.on && q.tail <= q.y0 && !q.up) { q.up = true; (b.spray ||= []).push({ x: q.x, y0: q.y0, y1: q.top || b.eyes[1].y + SPRAY.over, t: -SPRAY.wait, half: q.top ? 2.5 : b.ridden ? SPRAY.half : 2.6, on: q.top ? 4.4 : SPRAY.on }); run.emit('tearSteam', { x: q.x, y: q.y0 }); }
  b.tears = b.tears.filter(q => !(q.t > q.on && q.tail <= q.y0));
}

// Its tears are hot, and the skin they land on is hotter. Where one has come down it goes up again as steam, and takes you along.
function spray(run, b, dt) {
  const p = run.p;
  for (const s of b.spray || []) {
    s.t += dt; if (s.t < 0 || s.t > s.on || ['down', 'recover', 'cling'].includes(p.st) || p.st === 'dash' && s.y1 < HEAD.brow2) continue;
    if (Math.abs(p.x - s.x) < s.half && p.y > s.y0 - .3 && p.y < s.y1) { p.vy = Math.max(p.vy, SPRAY.v * (p.y > s.y1 - 4 ? .6 : 1)); if (s.y1 > HEAD.brow2) p.vx = p.y > HEAD.brow2 - 1.5 ? Math.max(p.vx, 7) : damp(p.vx, (s.x - p.x) * 4, 9, dt); p.on = null; if (p.st === 'ground') p.st = 'air'; p.air = 1; p.airDash = 1; p.cutable = false; if (!s.had) { s.had = true; b.ridden = (b.ridden || 0) + 1; run.emit('tearRide', { x: p.x, y: p.y }); } }
  }
  if (b.spray) b.spray = b.spray.filter(s => s.t < s.on);
  // The last one it sheds comes down through the gap, and goes back up through it.
  if (b.stage === 2 && b.opened && b.st === 'shut' && p.y < HEAD.brow2 - 1) { b.farewell = (b.farewell ?? 1.2) - dt; if (b.farewell < 0) { b.farewell = 7.5; const G = doorway(run, 2); b.tears.push({ x: G.x, y1: G.y - .3, y0: HEAD.brow1, t: -1, on: 1, head: G.y - .3, top: G.y + 2.6 }); run.emit('tearWarn', { x: G.x, y: G.y }); } }
}

// Breath: a long pull toward the mouth, then a gale out of it, along the floor in front of it. Get up off that floor, hold on, or get behind something.
function breathe(run, b, dt) {
  const p = run.p, w = b.breath, out = b.st === 'breathOut';
  w.k = out ? smooth(0, .15, b.stT) * (1 - smooth(1.7, 2.1, b.stT)) : -smooth(0, .3, b.stT) * .5;
  const dx = p.x - w.x, dy = p.y + 1 - w.y, d = Math.max(4, hypot(dx, dy)), safe = d > 32 || p.y > HEAD.lip + 2.8 || run.T.ray(w.x, w.y, p.x, p.y + 1) || run.path.bendBetween(w.x, p.x) || ['cling', 'rungs', 'dash', 'down', 'recover'].includes(p.st);
  b.sheltered = !!safe;
  if (!safe) {
    const k = w.k * (1.2 - d / 40), ux = dx / d, uy = Math.max(.1, dy / d);
    run.air = { x: ux * k * 60, y: uy * k * 60 };
    if (p.st === 'air' || p.st === 'hang') { p.vx = clamp(p.vx + ux * k * 105 * dt, -19, 19); p.vy = Math.min(16, p.vy + uy * k * 58 * dt); }
    else if (p.on) { const nx = p.x + (Math.sign(ux) || 1) * k * 6.4 * dt; if (!run.T.solid(nx + Math.sign(ux * k) * p.hw, p.y + .8)) p.x = nx; }
  }
  if (!out && b.stT > .95) { to(b, 'breathOut'); run.emit('breathOut', { x: w.x, y: w.y }); }
  if (out && b.stT > 2.1) { w.k = 0; run.air = null; run.emit('breathEnd', {}); idle(b, .7 + weary(b, b.eyes[b.stage - 1]) * .7); }
}

// The jaw. Linger between its teeth and they close.
function jaw(run, b, dt) {
  const j = b.jaw, p = run.p, x0 = run.level.head[0] + 15, x1 = x0 + 14, y0 = HEAD.lip + 1, y1 = HEAD.lip + 8.6, inside = p.x > x0 - .3 && p.x < x1 + .3 && p.y > y0 - 1 && p.y < y1;
  j.t += dt; j.rest -= dt;
  if (!j.st) { j.k = damp(j.k, 0, 5, dt); if (b.stage === 1 && b.st !== 'shut' && inside && j.rest < 0) { j.st = 'warn'; j.t = 0; run.emit('jawWarn', { x: (x0 + x1) / 2, y: y1 }); } return; }
  if (j.st === 'warn') { j.k = -.22 * smooth(0, .3, j.t); if (j.t > .78) { j.st = 'snap'; j.t = 0; } return; }
  if (j.st === 'snap') {
    j.k = Math.min(1, j.t / .07);
    if (j.t >= .05 && !j.bit) { j.bit = true; run.emit('jawSnap', { x: (x0 + x1) / 2, y: y0 }); run.shake((x0 + x1) / 2, y0, .7); }
    if (j.t > .03 && j.t < .3 && inside && run.hurt(1, p.x, p.y, 'jaw')) { p.vx = (p.x < (x0 + x1) / 2 ? -1 : 1) * 15; p.vy = 7; }
    if (j.t > .55) { j.st = ''; j.bit = false; j.rest = 2.2; }
  }
}

// --- The hand -------------------------------------------------------------
// It rakes its own face to get you off.
function claw(run, b, again) {
  const h = b.hand, p = run.p, F = run.path.face(b.eyes[b.stage - 1].x);
  const mid = b.eyes[2].x, away = Math.sign(p.x - mid) || 1; h.side = b.stage === 3 && !again && Math.abs(p.x - mid) < 9;   // under the eye it comes across and gets stuck off to one side; at the side it comes down there. Either way what you see of the eye is what you can hit
  h.again = !!again; h.W = again ? .74 : b.stage === 3 ? 1 : 1.12; h.near = b.stage === 3 && !again; h.fx = h.px; h.fy = h.py;   // near: it comes from the eye, not from off the screen
  // A finger comes down on you, so the gap is a step to one side. It stops at your feet.
  h.x = clamp(p.x + clamp(p.vx * .35, -2, 2) + (b.stage === 3 ? away : run.rng.sign()) * FINGERS[2], F.x0 + 6.5, F.x1 - 6.5); h.y0 = p.y + 9.5; h.y1 = p.y - (b.stage === 3 ? .3 : 7);
  // Side by side the four leave no gap anyone could see. So two of them stab, the one over you and the next but one, and the others stay curled.
  { const at = p.x + clamp(p.vx * .35, -2, 2) - h.x; let i = 0; for (let k = 1; k < 4; k++) if (Math.abs(FINGERS[k] - at) < Math.abs(FINGERS[i] - at)) i = k; h.on = i % 2 ? [1, 3] : [0, 2]; }
  h.dir = p.x > (F.x0 + F.x1) / 2 ? -1 : 1; h.xa = clamp(p.x - h.dir * 15, F.x0 + 2, F.x1 - 2); h.xb = clamp(b.stage === 3 ? mid + h.dir * 14 : p.x + h.dir * 13, F.x0 + 2, F.x1 - 2); h.sy = p.y + 1.1;
  h.st = 'warn'; h.t = 0; h.hit = false; if (b.stage === 3 && !again) h.least = b.iris.hp - LAST * MOST;
  run.emit('clawWarn', { x: h.x, y: h.y0, side: h.side });
}
function hand(run, b, dt) {
  const h = b.hand, p = run.p; h.t += dt;
  h.cov = damp(h.cov, h.st === 'cover' && h.t > .25 ? 1 : 0, h.st === 'cover' ? 9 : 14, dt); h.part = damp(h.part, h.open && h.st === 'cover' ? 1 : 0, 10, dt);
  if (!h.st) return;
  if (h.st === 'cover') {
    const e = b.eyes[2], k = smooth(0, .5, h.t); h.px = h.fx + (e.x + e.gx * 3.6 * (1 - h.part) - h.fx) * k;   // over where it's looking; and when it peeks, the hand stays and the eye goes from gap to gap
    h.px -= (b.sunk || 0) / 4 * 13; h.py = h.fy + (e.y - 5.5 - h.fy) * k + (b.trust || 0) * 12 - (b.sunk || 0) / 4 * 9;
    if (k >= 1 && !h.slap) { h.slap = true; run.emit('faceCover', { x: e.x, y: e.y }); run.shake(e.x, e.y, .35); }
    return;
  }
  if (h.st === 'press') {
    const k = smooth(0, .9, h.t), lean = smooth(PRESS, PRESS + .7, h.t); h.px = h.fx + (h.x - h.fx) * k; h.py = h.fy + (h.top + .4 - h.fy) * k - lean * 6;
    if (!h.fell) for (const f of h.ls) f.wear = f.loose * .95 * clamp((h.t - .5) / (PRESS - .5), .001, 1);   // never quite 0: a ledge that isn't worn yet creaks underfoot, every step
    if (h.t > PRESS && !h.fell) { h.fell = b.broke[h.s] = true; b.camp.t = 0; for (const f of h.ls) { f.live = false; f.gone = Infinity; f.fall = 0; run.emit('shear', { x: (f.x0 + f.x1) / 2, y: f.y0, w: f.x1 - f.x0 }); } run.shake(h.x, h.top, .4); }
    if (h.t > PRESS + REST) cover(b, b.eyes[2]);
    return;
  }
  if (h.st === 'warn') {
    h.k = 0; h.px = h.side ? h.xa : h.x; h.py = h.side ? h.sy : h.y0;
    if (h.again || h.near) { const k = smooth(0, .5, h.t); h.px = h.fx + (h.px - h.fx) * k; h.py = h.fy + (h.py - h.fy) * k; }
    if (h.t > h.W) { h.st = 'rake'; h.t = 0; run.emit('claw', { x: h.x, y: h.y0, side: h.side, dir: h.dir }); }
  } else if (h.st === 'rake') {
    h.k = clamp(h.t / .34, 0, 1);
    const k = h.k * h.k;
    if (h.side) {
      h.px = h.xa + (h.xb - h.xa) * k; h.py = h.sy;
      if (Math.abs(p.x - h.px) < 1.5 && p.y < h.sy + 1 && p.y + p.h > h.sy - .8) run.hurt(1, h.px - h.dir, p.y, 'claw');
    } else {
      h.px = h.x; h.py = h.y0 + (h.y1 - h.y0) * k;
      for (const i of h.on) { const d = FINGERS[i]; if (Math.abs(p.x - h.x - d) < STAB && p.y < h.py + 2.4 && p.y + p.h > h.py - .4) run.hurt(1, h.x + d, p.y, 'claw'); }
      // It doesn't care what it tears off, as long as it's you.
      for (const q of b.parts) if (q.clamp !== undefined && !q.dead && !h.hit && Math.abs(q.x - h.x) < 6.2 && Math.abs(q.y + 1.2 - h.py) < 1.6) { h.hit = true; run.strike(q, 60, 'R', { x: q.x, y: q.y + 1.2, vx: 0, vy: -20 }); }
    }
    if (h.k >= 1) { h.st = 'dug'; h.t = 0; run.shake(h.px, h.py, .55); run.emit('clawDug', { x: h.px, y: h.py }); }
  } else if (h.st === 'dug') {
    // Past half it can't stop: down, straight up, down again. Then it's stuck for longer.
    if (b.stage === 3 && !h.side && !h.again && h.t > .3 && b.iris.hp < LAST * .5) { claw(run, b, true); return; }
    if (h.t > (b.stage < 3 ? .7 : h.again ? 1.9 : 1.45)) { if (b.stage === 3) cover(b, b.eyes[2]); else { h.st = 'back'; h.t = 0; } }
  } else if (h.st === 'back') { h.k = 1 - clamp(h.t / .7, 0, 1); if (h.t > .7) h.st = ''; }
}
// The way on is up in a corner, and a shut eye looks like nothing is happening. So the
// picture widens until you and the gap are both in it: once when it opens, and once more
// if you're still down there. Past the gap it leans round the corner instead.
function show(run, b, t, dt) {
  const p = run.p, G = doorway(run, b.stage), dx = Math.abs(p.x - G.x), dy = G.y - p.y; b.view = 5.5;
  if (dy < .5) { b.focus = { x: run.level.head[b.stage] + 5, y: G.y + 3, k: .4, ky: .2 }; return; }
  for (const at of [0, 9]) if (t >= at && t < at + dt && Math.max(dx, dy) > 13) { b.glance = at ? 2 : 2.5; if (at) run.emit('browCall', { x: G.x, y: G.y, stage: b.stage }); }
  const far = b.glance > 0; b.glance -= dt; b.focus = { x: G.x, y: G.y - 3, k: far ? .5 : .25, ky: far ? .6 : .3 };
  if (far) b.view = clamp(Math.max(dx / 1.2 + 3, (dy + 6) / .85), 22.5, 53) - 17;
}
export const doorway = (run, stage) => ({ x: run.level.head[stage - 1] + 40.8, y: stage === 1 ? HEAD.brow1 : HEAD.brow2 });
function gate(run, stage) {
  const id = 'gate' + stage;
  for (const o of run.T.floors) if (o.gate === id) o.live = true;
  for (const o of run.T.blocks) if (o.gate === id) o.live = false;
  run.emit('browLift', { stage, ...doorway(run, stage) });
}
