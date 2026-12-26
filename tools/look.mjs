// How things move, close up: 30 pictures a second, in the size a player sees them on a big screen, side by side on one sheet.
// Nobody can see a wrong movement in a picture every second, and a bot sees nothing at all. Before a release somebody who
// built none of it goes through the sheets with one question: what looks wrong here?
//   node tools/look.mjs <folder>                 every strip there is, one sheet each: <folder>/<name>.jpg
//   node tools/look.mjs <folder> rig.run guns    only these: whole names, or how they begin
//   node tools/look.mjs --list
// --zoom 2 comes closer than a player can, --fps 60 shows every picture he gets, --from 1 skips the first second of a strip.
// Under each picture: seconds, what the sim calls it, what the view draws. A few seconds a strip; more than a dozen at a time
// go in pieces. To add one, write it into STRIPS below.
import { chromium } from './browser.mjs';
import { own } from './own.mjs';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// name: { level, at, cells, sec, wait, crop, on, set, play }
//   play(t, p, run)  the player's hands, t seconds after the start: { x, y, jump, fire, dash, purge, aim }
//   set(run)         once before it starts: put somebody there
//   wait, lead       seconds that pass before it starts; lead: that much of play first, with t below 0, unseen
//   fps, scale       fewer or smaller pictures, for what is big and slow
//   crop             metres across and up, or 'all' for the whole picture; on(p, run): its middle. Without `on` it goes along with RIG
//   play0, until     how he gets there: play0(t, p, run) moves him until until(run) says so (a minute at most), nothing is filmed
//   each             one strip under the other, the same scene each time: a list of { name, cells, ... }, laid over the entry
//   cells            his gun; what floats about is taken away then, so that he can't lose it (keep: leave it there)
//   w                how wide the screen is: 2560 if nothing is said, at 1440 up and down
//   crowd            leave the level's own enemies in (they're kept out otherwise, or no two strips could be compared)
const BRIGHT = { level: 'itch', at: '1.5,0' }, DARK = { level: 'fever', at: '17.8,4.6' };
const both = (name, o) => ({ [`rig.${name}.bright`]: { ...BRIGHT, ...o }, [`rig.${name}.dark`]: { ...DARK, ...o, ...o.dark } });
const STRIPS = {
  ...both('stand', { sec: 1, play: () => ({}) }),
  // Off, along, and dead stop.
  ...both('run', { sec: 1.3, play: t => ({ x: t > .1 && t < .95 ? 1 : 0, ...{ aim: { x: 1, y: 0 } } }) }),
  ...both('back', { sec: 1.3, at: '9,0', dark: { at: '26,4.6' }, play: t => ({ x: t > .1 && t < .95 ? -1 : 0, aim: { x: 1, y: 0 } }) }),   // backward, the gun still pointing at them
  ...both('turn', { sec: 1.3, play: t => ({ x: t < .5 ? 1 : t < .95 ? -1 : 1 }) }),
  ...both('jump', { sec: 1, play: t => ({ x: t > .05 ? .001 : 0, jump: t > .1 && t < .45 }) }),
  ...both('leap', { sec: 1.3, play: t => ({ x: 1, jump: t > .25 && t < .6 }) }),   // running jump, and he runs on
  ...both('double', { sec: 1.3, play: t => ({ x: t < 1.1 ? .6 : 0, jump: t > .1 && t < .35 || t > .45 && t < .75 }) }),
  ...both('dash', { sec: 1, play: t => ({ x: 1, dash: t > .25 && t < .35 }) }),
  ...both('slide', { sec: 1.2, play: t => ({ x: 1, y: t > .4 && t < .5 ? -1 : 0 }) }),
  ...both('crouch', { sec: 1, play: t => ({ y: t > .1 && t < .7 ? -1 : 0 }) }),
  ...both('hit', { sec: 1.2, play: (t, p, run) => { if (t > .15 && !run.lookHit) { run.lookHit = true; run.hurt(1, p.x + 1, p.y + .8, 'look'); } return {}; } }),
  ...both('aim', { sec: 1.2, play: t => { const a = -1.3 + t * 2.4; return { aim: { x: Math.cos(a), y: Math.sin(a) }, fire: true }; } }),   // from his boots to straight up, shooting
  'rig.swap': { ...BRIGHT, at: '17.6,5.6', cells: 'R', keep: true, sec: 1, crop: [4.4, 4], play: t => ({ x: t > .1 ? .7 : 0, jump: t > .2 && t < .5, aim: { x: 1, y: 0 } }) },   // he jumps through a cell and has another gun
  'rig.wall.up': { level: 'itch', at: '37.6,2.6', sec: 1.6, crop: [3.4, 3.8], play: (t, p) => ({ x: 1, y: p.st === 'cling' || t > .2 ? 1 : 0, jump: t > .05 && t < .2 }) },
  'rig.wall.down': { level: 'itch', at: '37.6,2.6', sec: 1.3, play0: (t, p) => ({ x: 1, y: p.y > 8 ? 0 : 1, jump: !!p.on }), until: run => run.p.y > 7.6, play: t => ({ x: t < .3 ? 1 : 0, y: t < .3 ? 0 : -1 }) },
  'rig.wall.kick': { level: 'itch', at: '37.6,2.6', sec: 1, play0: (t, p) => ({ x: 1, y: p.y > 6 ? 0 : 1, jump: !!p.on }), until: run => run.p.st === 'cling' && run.p.y > 5.6, play: t => ({ x: t < .15 ? 1 : -1, jump: t > .15 && t < .4 }) },
  // Shooting on the way up: the gun comes out, turns from level to steep up to steep down, and goes back.
  'rig.wall.shoot': { level: 'itch', at: '37.6,2.6', sec: 1.9, crop: [4.4, 3.8], play0: (t, p) => ({ x: 1, y: 1, jump: !!p.on }), until: run => run.p.st === 'cling' && run.p.y > 4, play: (t, p) => { const a = t < .45 ? 0 : t < .8 ? (t - .45) * 3.6 : Math.max(-1.3, 1.26 - (t - .8) * 6); return { x: 1, y: t < 1 ? 1 : 0, fire: t > .2 && t < 1.2, aim: { x: -Math.cos(a), y: Math.sin(a) } }; } },
  // The last hand's breadth of a wall, three ways: gun on his back, shooting, caught out of a jump. Do his hands hold the edge?
  'rig.edge': { level: 'itch', at: '37.6,2.6', sec: .8, fps: 30, cols: 8, crop: [3.4, 3.8], play0: (t, p) => ({ x: 1, y: 1, jump: !!p.on }), until: run => run.p.st === 'cling' && run.p.y > 7.7, play: () => ({ x: 1, y: 1 }),
    each: [{ name: 'back' }, { name: 'fires', play: () => ({ x: 1, y: 1, fire: true, aim: { x: -1, y: .2 } }) }, { name: 'jump', play0: (t, p) => ({ x: p.x > 35.2 && p.on ? -1 : 0 }), until: run => run.time > 1.6 && !!run.p.on, play: (t, p) => ({ x: 1, jump: t < .3 || t > .34 && t < .6 }), sec: 1.3 }].map(v => Object.fromEntries(Object.entries(v).map(([k, f]) => [k, typeof f === 'function' ? String(f) : f]))) },
  // His aim swept slowly from straight down to straight up, standing: does his head nod, does the rifle jump?
  'rig.sweep': { ...BRIGHT, at: '17.6,5.6', sec: 3, fps: 12, cols: 9, crop: [3.6, 3.8], play: t => { const a = -1.5 + 3.05 * Math.min(1, t / 2.9); return { aim: { x: Math.cos(a), y: Math.sin(a) } }; } },
  'rig.wall.top': { level: 'itch', at: '37.6,2.6', sec: 1.3, crop: [4.4, 4.4], play0: (t, p) => ({ x: 1, y: 1, jump: !!p.on }), until: run => run.p.st === 'cling' && run.p.y > 8, play: () => ({ x: 1, y: 1, fire: true, aim: { x: -1, y: .2 } }) },   // over the edge, still shooting
  'rig.ladder.shoot': { level: 'itch', at: '54.3,11', sec: 1.9, crop: [4.4, 3.8], play0: () => ({ y: 1 }), until: run => run.p.y > 12.4, play: t => { const a = t < .45 ? 0 : t < .8 ? (t - .45) * 3.6 : Math.max(-1.3, 1.26 - (t - .8) * 6); return { y: t < 1 ? 1 : 0, fire: t > .2 && t < 1.2, aim: { x: t < 1 ? 1 : -1, y: Math.tan(a) } }; } },
  'rig.ladder.hands': { level: 'itch', at: '54.3,11', sec: .6, crop: [2.6, 5.4], play0: () => ({ y: 1 }), until: run => run.p.y > 13, on: () => [54.3, 16.2], play: () => ({ y: 1 }) },   // the picture stands still: do his hands?
  'rig.ladder.up': { level: 'itch', at: '54.3,11', sec: 1.6, crop: [3.2, 3.8], play: () => ({ y: 1 }) },
  'rig.ladder.down': { level: 'itch', at: '54.3,11', sec: 1, crop: [3.2, 3.8], play0: () => ({ y: 1 }), until: run => run.p.y > 17, play: () => ({ y: -1 }) },
  'rig.ladder.dark': { level: 'fever', at: '55.3,35.2', sec: 1.4, crop: [3.2, 3.8], play: () => ({ y: 1 }) },
  // In the levels where one loses him most easily, as large as a player sees him. Is he the first thing you find?
  'rig.lost': { sec: .8, fps: 5, crop: [14, 9], scale: .7, god: true, play0: (t, p) => ({}), wait: 1.4, play: (t, p, run) => ({ x: run.lookD, y: 1, jump: t > .02 && t < .3 }),
    each: [['nausea', 184.6, 118, 1], ['sepsis', 245, 122.8, 1], ['sepsis', 100.2, 52.4, -1], ['fever', 334.5, 118, 0], ['shock', 0, 0, 1]].map(([level, x, y, d]) => ({ name: level, level, at: x || y ? x + ',' + y : '', set: `run => { run.lookD = ${d}; }` })) },
  'rig.bar': { level: 'itch', at: '93,31.6', sec: 1.6, crop: [3.4, 3.8], play: (t, p) => ({ x: p.st === 'hang' ? 1 : 0, y: 0, jump: t > .05 && t < .5 }) },
  'rig.bar.again': { level: 'itch', at: '93,31.6', sec: 2.4, fps: 20, scale: .85, crop: [3.6, 4.2], play: (t, p) => ({ x: p.st === 'hang' && t < 1.1 || t > 1.6 ? 1 : 0, y: 0, jump: t > .05 && t < .5 || t > 1.1 && t < 1.2, fire: t > 1.9, aim: { x: 1, y: 0 } }) },   // lets go, takes hold again, goes on shooting
  'rig.fall': { level: 'itch', at: '79.3,29', sec: 2, fps: 20, scale: .85, crop: [3.6, 5], wait: .6, set: run => { Object.assign(run.p, { y: run.p.y + 26, on: null, st: 'air', vy: 0 }); }, play: t => ({ x: t < .5 ? .5 : 0 }) },   // far down: scarf, knees, and up again
  // Up a ramp and down again, and standing on it both ways. Do his soles touch, does the floor cut them off?
  'rig.slope': { sec: 1.2, fps: 20, crop: [3.4, 3.4], each: [['up', 'itch', 14.2, 0, 1, .5], ['down', 'itch', 21.6, 2.6, -1, .4], ['steep up', 'fever', 39.2, 9.4, 1, .5], ['steep down', 'fever', 46.6, 12.4, -1, .4]].map(([name, level, x, y, d, T]) => ({ name, level, at: x + ',' + y, play: `t => ({ x: t > .05 && t < ${T} ? ${d} : 0 })` })) },
  'rig.ledge': { level: 'itch', at: '23.8,2.6', sec: 1.3, crop: [3.6, 4], play: t => ({ x: t > .1 ? .8 : 0, jump: t > .05 && t < .5 || t > .55 && t < .75 }) },   // short of an edge, and up by his hands
  'rig.drop': { level: 'itch', at: '27,8.4', sec: 1.2, crop: [3.4, 4], play: t => ({ x: t < .7 ? -.001 : 0, y: t > .1 && t < .2 ? -1 : 0, jump: t > .12 && t < .3 }) },   // down through a thin floor, and a hard landing
  // Next to a hound, for the size and the outline. It's held where it is and runs on the spot.
  ...both('hound', { sec: .6, crop: [6, 3.4], on: p => [p.x + 1.6, p.y + 1.1], set: run => { run.lookAt = run.addFoe('hound', run.p.x + 3.4, run.p.y + .1); }, play: (t, p, run) => { run.lookAt.x = p.x + 3.4; return { aim: { x: 1, y: 0 } }; } }),
};

// All fourteen guns, from the barrel to the hit: the same open knuckle, the same lamp, every time. Two that work on letting go do that at 0.
const GUNS = [['R', 'RR'], ['RA', 'RS'], ['RB', 'A'], ['AA', 'AS'], ['AB', 'S'], ['SS', 'SB'], ['B', 'BB']];
GUNS.forEach(g => {
  const n = g.join('-'), hand = STRIPS['guns.hand.' + n] = { level: 'hand', at: '26.4,0', god: true, lead: .5, sec: .4, crop: [6.2, 6.8], each: g.map(k => ({ name: k, cells: k })),
    play0: (t, p) => ({ x: p.x < 34 ? 1 : 0 }), until: run => { const p = run.p; return run.foes.some(f => f.k === 'part' && f.weak && !f.ghost && !f.dead && Math.abs(f.x - p.x) < 5 && f.y - p.y < 7); },
    on: (p, run) => { const f = run.lookAt; return f ? [(f.x + p.x) / 2, (f.y + f.h / 2 + p.y + 1) / 2 + .3] : [p.x, p.y + 3]; },
    play: (t, p, run) => { const f = run.lookAt ||= run.foes.filter(f => f.k === 'part' && f.weak && !f.ghost && !f.dead).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0]; return { fire: run.gun.key === 'AA' || run.gun.key === 'AS' ? t < 0 : t >= 0, aim: f ? { x: f.x - p.x, y: f.y + f.h / 2 - p.y - 1.2 } : { x: 0, y: 1 } }; } };
  STRIPS['guns.face.' + n] = { ...hand, level: 'sepsis', at: '286.4,148.8', crop: [8, 6],
    play0: (t, p) => ({ x: p.x < 292 ? 1 : 0 }), until: run => { const b = run.boss, f = b?.k === 'face' && b.t > 1 && b.parts.find(f => f.clamp === 1 && !f.dead); if (!f) return false; const e = b.eyes[0]; Object.assign(run.p, { x: e.x + 16.6, y: e.y - 7.9, vx: 0, vy: 0 }); return true; } };
});
// Does every shot stay in front of a closed finger, and of the palm? The hand stops where it is; he hangs in the air before it.
const still = `const b = run.boss, w = run.foes.some(f => f.k === 'part' && f.weak && !f.ghost && !f.dead); if (!b?.f || b.t < 4 || w || b.phase !== 'scratch') { run.held = 0; return false; }`, stop = `b.script = { next: () => ({ done: false }) }; b.over = false; return true;`;
const before = (t, p, run) => { const f = run.lookAt, k = run.gun.key, far = k[0] === 'B' && k !== 'BB' ? 4.4 : 6.2, s = Math.max(-.2, Math.min(.78, (f.y - 1.1) / far)), c = Math.sqrt(1 - s * s); Object.assign(p, { x: f.x - far * c, y: f.y - 1 - far * s, vx: 0, vy: 0, on: null, st: 'air', dir: 1, inv: 1 }); return { fire: k === 'AA' || k === 'AS' ? t < 0 : t >= 0, aim: { x: c, y: s } }; };
const POSES = {
  closed: `run => { ${still} const a = b.f.filter(q => q.body?.armor && !q.body.ghost && !q.body.dead && q.J && Math.abs(q.J[2][2]) < 5 && q.J[2][1] < run.p.y + 9); run.held = a.length ? (run.held || 0) + 1 : 0; if (run.held < 10) return false; const F = a.reduce((m, q) => Math.abs(q.J[2][0] - run.p.x) < Math.abs(m.J[2][0] - run.p.x) ? q : m); run.lookAt = { x: (F.J[1][0] + F.J[2][0]) / 2, y: (F.J[1][1] + F.J[2][1]) / 2 }; ${stop} }`,
  palm: `run => { ${still} const a = b.f.filter(q => q.body?.armor && !q.body.ghost && !q.body.dead && q.J && Math.abs(q.J[2][2]) < 5 && q.J[2][1] < run.p.y + 9); run.held = a.length ? (run.held || 0) + 1 : 0; if (run.held < 10) return false; run.lookAt = { x: b.O[0] + b.F[0] * 8, y: b.O[1] + b.F[1] * 8 }; ${stop} }`,
};
for (const [pose, until] of Object.entries(POSES)) [GUNS.slice(0, 4).flat(), GUNS.slice(4).flat()].forEach((g, i) => { STRIPS[`guns.${pose}.${i + 1}`] = { ...STRIPS['guns.hand.R-RR'], until, play: before, fps: 15, scale: .6, crop: [8.4, 8], on: (p, run) => [run.lookAt.x - 1.2, run.lookAt.y - 1.2], each: g.map(k => ({ name: k, cells: k })) }; });
// The first moments of what comes into the picture.
// Has it an entrance of its own? Put down as a level does it, five metres in front of him, after the first picture.
[['mite', 'hound', 'bulwark', 'mast', 'phage', 'platelet'], ['ywing', 'carrier', 'iris', 'killer', 'kite', 'shoal'], ['whitecell', 'casket', 'lodger', 'scrap', 'rod', 'rider']].forEach((g, i) => {
  STRIPS[`comes.kinds.${i + 1}`] = { ...BRIGHT, god: true, crowd: true, fps: 15, sec: .47, crop: [8, 6], scale: .5, on: (p, run) => [run.lookX + 4, run.lookY + 2.2], each: g.map(k => ({ name: k, set: `run => { run.lookX = run.p.x; run.lookY = run.p.y; }`, play: `(t, p, run) => { if (t > .1 && !run.lookAt) run.lookAt = run.addFoe('${k}', p.x + 5, p.y + ${/ywing|carrier|kite|shoal|platelet|iris/.test(k) ? 3.4 : 1}) || {}; return {}; }` })) };
});
Object.assign(STRIPS, {
  'comes.jaw': { level: 'sepsis', at: '309,151.5', god: true, sec: 1.8, fps: 10, scale: .45, crop: [22, 15], until: run => { const b = run.boss, p = run.p; if (b?.k !== 'face') return false; if (b.jaw.st !== 'warn') Object.assign(p, { x: 309, y: 151.4, vx: 0, vy: 0 }); return b.jaw.st === 'warn'; }, on: (p, run) => [309, 154.5], play: () => ({}) },   // he stands between its teeth, and they close
  'comes.claw': { level: 'sepsis', at: '352,201.6', god: true, sec: 3.6, fps: 8, scale: .42, crop: [26, 17], until: run => { const b = run.boss, p = run.p; if (b?.k !== 'face') return false; if (b.t > .3 && !b.hand.st) { b.turn = 4; Object.assign(p, { x: 341.6, y: 211, vx: 0 }); } return b.hand.st === 'warn'; }, on: (p, run) => { const h = run.boss.hand; run.lookAt ||= [p.x + 3, p.y + 4]; if (h.st === 'warn' && h.t < .2) p.x = h.x - 1.6 - .92; return run.lookAt; }, play: () => ({}) },   // the hand comes down beside the second eye; he stands just next to a finger
  'comes.wait': { level: 'sepsis', at: '396,227.7', sec: 15, fps: 2, scale: .42, crop: [40, 24], until: run => run.boss?.trust > .5, on: (p, run) => { const e = run.lookAt ||= run.boss.eyes[2]; return [e.x - 3, e.y - 1]; }, play: () => ({}) },   // the ten seconds before that: it calms down, bit by bit
  'comes.perch': { level: 'sepsis', at: '334,188.3', god: true, sec: 5.6, fps: 4, scale: .42, crop: [20, 14], until: run => { const b = run.boss, p = run.p, f = run.T.floors.find(f => f.perch); if (b?.k !== 'face' || b.st !== 'idle') return false; Object.assign(p, { x: f.x0 + 3, y: f.y0 + .02, vx: 0, vy: 0 }); return true; }, on: (p, run) => { const f = run.lookAt ||= run.T.floors.find(f => f.perch); return [f.x0 + 5, f.y0 + 2]; }, play: () => ({}) },   // the landing beside the second eye gives way after four seconds
  'comes.spared': { level: 'sepsis', at: '396,227.7', sec: 5.2, fps: 6, scale: .42, crop: [30, 22], until: run => run.boss?.mercy > 11.4, on: (p, run) => { const e = run.lookAt ||= run.boss.eyes[2]; return [e.x, e.y - 1]; }, play: () => ({}) },   // nobody fires: it lays its hand down and lets him by
  'comes.tears': { level: 'sepsis', at: '286.4,148.8', god: true, sec: 1.8, fps: 10, scale: .4, crop: [22, 20], play0: (t, p) => ({ x: p.x < 292 ? 1 : 0 }), until: run => { const b = run.boss, p = run.p; if (b?.k !== 'face') return false; if (p.y < 158 && b.t > .5) Object.assign(p, { x: b.eyes[0].x - 11.5, y: b.eyes[0].y - 7.8, vx: 0, vy: 0 }); return b.tears.length > 0; }, on: p => [p.x + 4, p.y + 7], play: () => ({}) },
  'comes.tears.near': { level: 'sepsis', at: '286.4,148.8', god: true, sec: 3.4, fps: 15, scale: .55, crop: [5, 11], play0: (t, p) => ({ x: p.x < 292 ? 1 : 0 }), until: run => { const b = run.boss, p = run.p; if (b?.k !== 'face') return false; if (p.y < 158 && b.t > .5) Object.assign(p, { x: b.eyes[0].x - 11.5, y: b.eyes[0].y - 7.8, vx: 0, vy: 0 }); return b.tears.length > 0; }, on: (p, run) => { const q = run.lookAt ||= run.boss.tears.filter(q => Math.abs(q.x - run.boss.eyes[0].x) < 9)[0] || run.boss.tears[0]; return [q.x, q.y1 - .6]; }, play: () => ({}) },   // from the first swelling until the last of it is down
  'comes.tears.far': { level: 'sepsis', at: '286.4,148.8', god: true, sec: 3.4, fps: 15, scale: .55, crop: [5, 9], play0: (t, p) => ({ x: p.x < 292 ? 1 : 0 }), until: run => { const b = run.boss, p = run.p; if (b?.k !== 'face') return false; if (p.y < 158 && b.t > .5) Object.assign(p, { x: b.eyes[0].x - 14.6, y: b.eyes[0].y + 8.9, vx: 0, vy: 0 }); return b.tears.length > 0; }, on: (p, run) => { const q = run.lookAt ||= run.boss.tears.filter(q => Math.abs(q.x - run.boss.eyes[0].x) >= 9)[0] || run.boss.tears[0]; return [q.x, q.y1 - 2.4]; }, play: () => ({}) },   // and one out of the brow, beside the eye
  'comes.cell': { level: 'itch', at: '6,0', sec: .8, crop: [4.4, 4.4], set: run => { run.lookAt = run.addFoe('carrier', 11, 2.2, { cell: 'S' }); }, on: () => [11, 3.8], play: (t, p, run) => { if (t > .1 && !run.lookAt.dead) run.slay(run.lookAt); return { aim: { x: 1, y: .3 } }; } },
  'comes.turned': { level: 'itch', at: '14.5,0', cells: 'R', keep: true, sec: .8, crop: [4, 3.4], on: () => [20.5, 7.5], play: () => ({ fire: true, aim: { x: 6, y: 6.35 } }) },   // a floating cell, shot into another colour
  'comes.turned.near': { level: 'itch', at: '18.4,5.6', cells: 'R', keep: true, sec: .4, crop: [4, 3.4], on: () => [20.4, 7.4], play: () => ({ fire: true, aim: { x: 2, y: .95 } }) },   // and from close by, where its colour no longer changes
  'comes.mites': { level: 'itch', at: '10,0', crowd: true, sec: .6, crop: [4, 3], play0: () => ({ x: 1 }), until: run => run.foes.some(f => f.k === 'mite'), on: (p, run) => { const f = run.lookAt ||= run.foes.find(f => f.k === 'mite'); return [f.x, f.y + .8]; }, play: () => ({}) },
  // Does anybody come out of nothing? The whole picture, from an ordinary start.
  'comes.mites.wide': { level: 'itch', at: '1.5,0', crowd: true, sec: .5, crop: [30, 10], scale: .32, play0: () => ({ x: 1 }), until: run => run.p.x > 9.9, on: (p, run) => [HB.view.cam.x, p.y + 4], play: () => ({ x: 1 }) },
  // Three that are put down close to him. He runs in from the left; before and after, one under the other.
  'comes.near': { crowd: true, sec: .4, fps: 15, crop: [16, 10], scale: .5, god: true, on: (p, run) => [p.x + 3, p.y + 2.5], play0: () => ({ x: 1 }), play: () => ({ x: 1 }),
    each: [['itch', 103.2, 42.8, 105.6], ['rash', 94.2, 46.6, 96.6], ['itch', 226.2, 108.3, 228.6]].map(([level, x, y, to]) => ({ name: level, level, at: x + ',' + y, until: `run => run.p.x > ${to}` })) },
  'comes.hound': { level: 'itch', at: '97,33', crowd: true, w: 3440, sec: 1.2, crop: [8, 4.4], play0: () => ({}), until: run => run.foes.some(f => f.k === 'hound'), on: (p, run) => { const f = run.lookAt ||= run.foes.find(f => f.k === 'hound'); return [f.x, f.y + 1]; }, play: () => ({}) },
  // How they come in, where a climb really meets them: he stands, and the wave wakes. Close to the place, then the two of them.
  ...Object.fromEntries([['itch', [['hound, plate', 155.1, 65.7], ['crab, falls', 182.5, 66.6], ['shield, falls', 227.7, 108]]], ['rash', [['crab, plate', 44.9, 9], ['hound, plate', 121, 34.5], ['mast, falls', 110.8, 58], ['hound, plate', 222.5, 142]]]].flatMap(([level, at]) => [['near', [5.6, 4.8], 1.3, 20, 1], ['wide', [17, 10], 1.5, 10, .42]].map(([k, crop, sec, fps, scale]) => [`enter.${level}.${k}`, { crowd: true, god: true, crop, sec, fps, scale,
    until: run => run.foes.some(f => f.lid || f.landing || f.sky), play0: () => ({}), play: () => ({}), on: `(p, run) => { const f = run.lookAt ||= run.foes.find(f => f.lid || f.landing || f.sky), q = run.lookQ ||= f.landing ? { ...f.landing } : { x: f.x, y: f.y }; return ${k === 'near'} ? [q.x, q.y + 1.5] : [(q.x + p.x) / 2, (q.y + p.y) / 2 + 2]; }`,
    each: at.map(([name, x, y]) => ({ name, level, at: x + ',' + y })) }]))),
  // The big ones fall in, and a crab: is the shadow on the deck before they are?
  'enter.fall': { crowd: true, god: true, crop: [8, 8], sec: 1.6, fps: 15, scale: .62, on: (p, run) => { const f = run.lookAt; return [f.landing?.x ?? run.lookQ.x, (f.landing?.y ?? run.lookQ.y) + 3]; }, play: () => ({}),
    each: [['hound', 'itch', 106, 50.1, 1], ['bulwark', 'itch', 226.5, 108, 1], ['mast', 'rash', 107.4, 58, 1], ['mite', 'rash', 97, 53.2, 0], ['bulwark', 'rash', 97.5, 51.9, -1]].map(([k, level, x, y, d]) => ({ name: k + ' ' + level, level, at: x + ',' + y, play0: `() => ({ x: ${d} })`, until: `run => { const f = run.foes.find(f => f.k === '${k}' && f.came === 'fall' && f.landing); if (!f) return false; run.lookAt = f; run.lookQ = { ...f.landing }; return true; }` })) },
  // An eye that's open, the only time it can be hurt.
  'shot.open': { ...BRIGHT, god: true, crowd: true, sec: .5, fps: 30, crop: [5, 4], scale: .8, play0: (t, p, run) => { if (!run.lookAt) { run.director.waves.forEach(w => { w.done = true; }); run.lookAt = run.addFoe('iris', p.x + 6, p.y + 2.6); } return {}; }, until: run => run.lookAt?.open > .9,
    on: (p, run) => [run.lookAt.x, run.lookAt.y + run.lookAt.h / 2], play: (t, p, run) => { const f = run.lookAt; f.hp = Math.max(f.hp, 60); return { fire: true, aim: { x: f.x - p.x, y: f.y + f.h / 2 - p.y - 1.2 } }; }, each: ['R', 'SB', 'A', 'RR'].map(g => ({ name: 'eye ' + g, cells: g })) },
  // Bitten on something that moves: does he stay above it? A lift going up and coming down, and a wheel's plate on either side.
  'floor.bite': { crowd: false, sec: 1.2, fps: 15, scale: .6, crop: [6, 6], play0: (t, p, run) => { const f = run.lookF ||= run.T.floors.filter(f => /lift|wheel/.test(f.mv?.kind || '')).sort((a, b) => Math.abs((a.x0 + a.x1) / 2 - run.lookX) - Math.abs((b.x0 + b.x1) / 2 - run.lookX))[run.lookN]; const x = (f.x0 + f.x1) / 2 + f.px, y = run.T.height(f, x); run.lookUp = y - (run.lookY ?? y); run.lookY = y; Object.assign(p, { x, y: y + .02, vx: 0, vy: 0, hp: 5 }); if (p.st !== 'ground') p.st = 'air'; return {}; },
    on: p => [p.x, p.y + 1], play: (t, p, run) => { if (t > .13 && !run.lookHit) { run.lookHit = true; p.grace = 0; run.hurt(1, p.x + 1, p.y + .8, 'look'); } return {}; },
    each: [['lift up', 'itch', 176, 66, 178.3, 1], ['lift down', 'itch', 176, 66, 178.3, -1], ['wheel up', 'rash', 95, 34.6, 102, 1], ['wheel down', 'rash', 95, 34.6, 102, -1]].map(([name, level, x, y, X, d]) => ({ name, level, at: x + ',' + y, until: `run => { run.lookX ??= ${X}; run.lookN ??= 0; return run.time > 2.5 && run.p.on === run.lookF && run.lookUp * ${d} > .004; }` })) },
  // Jumping up under the Hand's finger while it lies on the deck: he may bump into it, but it mustn't pick him up.
  'floor.hand': { level: 'hand', at: '26.4,0', god: true, sec: 1.4, fps: 15, scale: .6, crop: [9, 8], play0: (t, p) => ({ x: p.x < 34 ? 1 : 0 }), until: run => { const p = run.p; return run.T.driven?.floors?.some(f => f.live && Math.min(f.y0, f.y1) > p.y + .4 && Math.min(f.y0, f.y1) < p.y + 5 && Math.abs((f.x0 + f.x1) / 2 - p.x) < 5) && !!p.on; },
    on: (p, run) => [run.lookX ??= p.x, (run.lookY ??= p.y) + 3], play: (t, p, run) => { const f = run.lookF ||= run.T.driven.floors.filter(f => f.live).sort((a, b) => Math.abs((a.x0 + a.x1) / 2 - p.x) - Math.abs((b.x0 + b.x1) / 2 - p.x))[0]; return { x: f ? Math.sign((f.x0 + f.x1) / 2 - p.x) * .8 : 0, jump: t > .1 && t < .45 || t > .6 && t < .8 }; } },
  // BRITTLE's first hump: a bulwark and two mites go overboard, then it's his turn. Once he jumps it, once it has him.
  'hump.first': { level: 'five', at: '184.8,79.6', crowd: true, god: true, sec: 4.8, fps: 5, scale: .5, crop: [27, 15], play0: (t, p) => ({ x: p.x < 189 ? 1 : 0 }), until: run => run.level.first?.st === 'tell', on: () => [198, 81],
    each: [['jumps', true], ['stands', false]].map(([name, up]) => ({ name, play: `(t, p, run) => { const H = run.level.first, d = H.at - p.x; return { x: 0, jump: ${up} && H.st === 'run' && d < 2.6 && d > -.5 }; }` })) },
  // FEVER's steam: do the lamps count him in, and does the jet show that it carries? One whole breath.
  'steam': { level: 'fever', god: true, sec: 7.2, fps: 2.5, scale: .4, crop: 'all', play0: () => ({}), until: run => run.time > 3 && !!run.p.on, play: () => ({}),
    each: [['narrow', 46, 26], ['next', 106, 39.5], ['wide', 236, 66]].map(([name, x, y]) => ({ name, at: x + ',' + y })) },
  // Fire on the Wyrm's skull: does it wince, and does bone elsewhere say no?
  'wyrm.burn': { level: 'fever', at: '412,179.2', god: true, sec: 1.4, fps: 10, scale: .8, crop: [10, 7], play0: (t, p, run) => { const H = run.boss?.H; return { x: p.x < 424 ? 1 : 0, fire: !!H && Math.hypot(H.x - p.x, H.y - p.y) < 14, aim: H ? { x: H.x - p.x, y: H.y - p.y - 1.2 } : { x: 1, y: 0 } }; }, until: run => run.boss?.scald > .1, on: (p, run) => [run.boss.H.x, run.boss.H.y], play: (t, p, run) => { const H = run.boss.H; return { fire: true, aim: { x: H.x - p.x, y: H.y - p.y - 1.2 } }; },
    each: ['BB', 'A'].map(g => ({ name: g, cells: g })) },
  // The last jump of FEVER, off the end of the rib and away over the clouds.
  'leave.fever': { level: 'fever', at: '639,246.5', god: true, sec: 4.4, fps: 5, crop: 'all', scale: .3, play0: () => ({}), until: run => { if (run.time > 1.6 && run.p.on) run.won = true; return run.won; }, play: () => ({}) },
  'leave.fever.gone': { level: 'fever', at: '639,246.5', god: true, sec: .9, fps: 15, crop: 'all', scale: .36, play0: () => ({}), until: run => { if (run.time > 1.6 && run.p.on) run.won = true; return run.won && run.out?.k > 1; }, play: () => ({}) },
  // RASH: whoever comes in over the top edge, at places where they come for certain.
  'enter.rash.top': { level: 'rash', god: true, crowd: true, sec: 2, fps: 6, crop: 'all', scale: .24, play0: () => ({}), play: () => ({}),
    each: [['crab', 80, 14.6, "run.foes.some(f => f.came === 'fall' && f.landing && Math.abs(f.landing.x - 77) < 4)"], ['crab high', 190, 93.6, "run.foes.some(f => f.came === 'fall' && f.landing && f.landing.x > 185)"], ['ywing', 90, 26, "run.foes.some(f => f.came === 'in')"], ['ywing 2', 107, 58, "run.foes.some(f => f.came === 'in')"], ['phage', 146, 66, "run.foes.some(f => f.came === 'in')"]].map(([name, x, y, q]) => ({ name, at: x + ',' + y, until: `run => ${q}` })) },
  // The Wyrm roars on the ride: do the three plates on its skull stand up, and does one see that it can be hurt there?
  'wyrm.skull': { level: 'fever', at: '412,179.2', god: true, sec: 3.8, fps: 5, scale: .6, crop: [14, 9], play0: (t, p) => ({ x: p.x < 424 ? 1 : 0 }), until: run => { const b = run.boss; if (!b) return false; for (const f of b.nodes) if (!f.dead && b.phase !== 'ride' && b.phase !== 'heave') f.hp = Math.min(f.hp, 1); return b.gates.some(g => g.roar > 0 || g.open > 0); }, on: (p, run) => [run.boss.H.x, run.boss.H.y], play: () => ({}) },
  // CHILLS: a shelf of frost lets go, once with him on it and once beside him.
  'shelf': { level: 'chills', god: true, sec: 1.4, fps: 15, scale: .5, crop: [13, 9], play0: () => ({}), play: () => ({}), until: run => run.time > 3 && run.T.floors.some(f => f.frost && f.fall > 0 && Math.abs((f.x0 + f.x1) / 2 - run.p.x) < 14 && Math.abs(f.y0 - run.p.y) < 6 && f.fall < .02) || run.chill?.tell > .98 && run.time > 3,
    on: (p, run) => run.lookAt ||= [p.x, p.y - .5], each: [['on it', 144.5, 43.5], ['on it, high', 169, 51.7]].map(([name, x, y]) => ({ name, at: x + ',' + y })) },
  // From the corner before ITCH's first gate: do his shots reach the ring in it?
  'gate.shot': { level: 'itch', at: '43,11', cells: 'R', keep: true, god: true, sec: .9, fps: 15, scale: .5, crop: [14, 9], play0: (t, p) => ({ x: p.x < 45.6 ? 1 : 0 }), until: run => run.time > 1.8 && !!run.p.on, on: (p, run) => run.lookAt ||= [p.x + 4, p.y + 2], play: (t, p, run) => { const q = run.locks[0]; return { fire: t > .1, aim: { x: q.x - p.x, y: q.y - p.y - 1.2 } }; } },
  // Bodies under the flamethrower: from the first flame to the ash. And the light: does it get there before the flame?
  'burnt': { god: true, crowd: true, sec: 1.6, fps: 15, scale: .6, crop: [11, 7], play0: (t, p) => ({ x: 0 }), until: run => { const p = run.p, f = run.lookAt ||= run.foes.find(q => q.hp > 0 && !q.b?.boss && Math.abs(q.x - p.x) < 9 && Math.abs(q.y - p.y) < 3); return !!f && !!p.on && run.time > .5; }, on: (p, run) => { const f = run.lookAt, q = run.lookQ ||= { x: f.x, y: f.y }; if (Number.isFinite(f.x) && f.hp > 0) { q.x = f.x; q.y = f.y; } return [(q.x + p.x) / 2, q.y + .8]; }, play: (t, p, run) => { const f = run.lookAt; return { fire: t > .15 && t < 1.2, x: Math.abs(f.x - p.x) > 4.5 && f.hp > 0 ? Math.sign(f.x - p.x) : 0, aim: { x: f.x - p.x, y: f.y - p.y } }; },
    each: [['rash', 'rash', '196,93']].flatMap(([n, level, at]) => ['B', 'BB'].map(g => ({ name: n + '.' + g, level, at, cells: g }))) },
  // The hound on SHOCK's plate when he shoots at it: does it look hurt?
  'dog.shy': { level: 'shock', at: '586.0,-122.30', god: true, crowd: true, sec: 2.4, fps: 15, scale: .6, crop: [13, 7], play0: () => ({ x: 1 }), until: run => run.level.slab?.st === 'go' && run.level.slab.t > 1.2, on: (p, run) => { const f = run.foes.find(f => f.friend); return f ? [(f.x + p.x) / 2, (f.y + p.y) / 2 + 1] : [p.x + 4, p.y + 1]; },
    play: (t, p, run) => { const f = run.foes.find(f => f.friend); return { x: 1, fire: t > .2 && t < 1.6, aim: f ? { x: f.x - p.x, y: f.y - p.y - .3 } : { x: 1, y: 0 } }; } },
  // The first copy of him, on the loose plates in ITCH: shot from afar, shot from close by (then the plate holds), and left alone.
  'try.first': { god: true, crowd: true, sec: 7, fps: 4, scale: .5, crop: [13, 9], cells: 'R', play0: (t, p) => ({ x: 0 }), until: run => run.foes.some(f => f.k === 'killer' && f.b), on: (p, run) => { const f = run.lookAt ||= run.foes.find(f => f.k === 'killer'), now = f.b || f, q = run.lookQ ||= { x: now.x, y: now.y }; if (Number.isFinite(now.y)) { q.x = now.x; q.y = now.y; } return [q.x - 1.5, q.y + 1.2]; },
    each: [['shot', 239.6, 113, 1, 0], ['close', 243.6, 113, 1, 1], ['left alone', 239.6, 113, 0, 0]].map(([name, x, y, fire, walk]) => ({ name, level: 'itch', at: x + ',' + y, ...(fire ? {} : { sec: 2 }), play: `(t, p, run) => { const f = run.lookAt; return { x: ${walk} && t < 1.3 && f?.b && f.b.x - p.x > 3.6 ? 1 : 0, fire: ${fire} && t > .3 && t < 1.5, aim: f?.b ? { x: f.b.x - p.x, y: f.b.y - p.y } : { x: 1, y: 0 } }; }` })) },
  // Flyers and phages come in over the edge of the picture. The whole of it, from the moment they're there.
  'enter.flies': { god: true, crowd: true, sec: 1.6, fps: 8, crop: 'all', scale: .24, play0: () => ({}), play: () => ({}), until: run => run.foes.some(f => f.came === 'in'),
    each: [['ywing', 'itch', 75.6, 27.1], ['ywing', 'itch', 111.9, 56.2], ['phage', 'itch', 208, 102], ['ywing', 'rash', 194.4, 98.9]].map(([k, level, x, y]) => ({ name: k + ' ' + level, level, at: x + ',' + y })) },
  // Shot: pale for a moment, never black, never a white sun. An eye in its hatch and a carrier first, then everybody.
  ...Object.fromEntries([['eye', ['iris'], ['R', 'SB', 'A', 'B']], ['carrier', ['carrier'], ['R', 'SB', 'A', 'B']], ['rest', ['mite', 'hound', 'bulwark', 'platelet', 'phage', 'mast', 'ywing'], ['R']]].map(([n, kinds, guns]) => ['shot.' + n, { ...BRIGHT, god: true, crowd: true, sec: .5, fps: 30, crop: [5, 4], scale: .8, set: run => { run.director.waves.forEach(w => { w.done = true; }); },
    on: (p, run) => { const f = run.lookAt; return f ? [f.x, f.y + f.h / 2] : [p.x + 6, p.y + 2]; }, lead: .35,
    each: kinds.flatMap(k => guns.map(g => ({ name: k + ' ' + g, cells: g, play: `(t, p, run) => { const f = run.lookAt ||= run.addFoe('${k}', p.x + ${/mite|hound|bulwark/.test(k) ? 7 : 6}, p.y + ${/iris|carrier|ywing/.test(k) ? 2.6 : .1}); f.hp = Math.max(f.hp, 40); return { fire: true, aim: { x: f.x - p.x, y: f.y + f.h / 2 - p.y - 1.2 } }; }` }))) }])),
  // The sled in CHILLS, on its fastest stretch: do the sleepers under it flicker? At 60 pictures a second, and as a slower machine shows it, at 30.
  ...Object.fromEntries([['60', 60, .3], ['30', 30, .6]].map(([n, fps, sec]) => ['sled.' + n, { level: 'chills', at: '462,164', god: true, crowd: true, sec, fps, crop: [21, 9], scale: .42, cols: 3, play0: (t, p, run) => ({ x: run.sheet?.st === 'slide' || p.x > 471 ? 0 : 1 }), until: run => run.sheet?.st === 'slide' && run.sheet.x > 655, on: p => [p.x + 2, p.y - 1.6], play: () => ({}) }])),
  // How the big ones bend.
  'joints.hand': { level: 'hand', at: '26.4,0', god: true, sec: 3, fps: 8, scale: .45, crop: [18, 15], play0: (t, p) => ({ x: p.x < 34 ? 1 : 0 }), until: run => run.boss?.phase === 'scratch' && run.boss.t > 6, on: (p, run) => [run.boss.O[0], run.p.y + 6.4], play: () => ({}) },
  // Both hands, the whole picture, in each of their moods. `to` lets them have got that far already.
  ...Object.fromEntries([['arrive', 0, 5], ['rub', 0, 5], ['catch', 1, 6], ['cage', 2, 6], ['cup', 3, 7]].map(([n, gate, sec]) => ['hands.' + n, { level: 'hands', at: '26,0', god: true, sec, crop: 'all', scale: .48, fps: 2.5, play: () => ({}),
    play0: (t, p) => ({ x: p.x < 45 ? 1 : 0 }), until: `run => { const b = run.boss; if (!b) return false; const g = ${gate}; if (b.phase !== 'arrive' && g) b.hp = Math.min(b.hp, g < 3 ? b.gates[g - 1] - 1 : b.phase === 'cage' ? 0 : b.gates[1] - 1); return b.phase === '${n}'; }` }])),
  'hands.first': { level: 'hands', at: '26,0', god: true, sec: 5.2, fps: 5, scale: .42, crop: [34, 20], cells: 'R', play0: (t, p) => ({ x: p.x < 45 ? 1 : 0 }), until: run => run.boss?.t > 4.1, on: (p, run) => [p.x + 2, p.y + 6], play: (t, p, run) => { let q = null, d = 1e9; for (const f of run.foes) if (f.weak && !f.ghost) { const e = Math.hypot(f.x - p.x, f.y - p.y); if (e < d) { d = e; q = f; } } return { fire: true, aim: q ? { x: q.x - p.x, y: q.y + 1.8 - p.y - 1.2 } : { x: .6, y: .8 } }; } },   // somebody who fires all through the entrance: does he see what does nothing, and what counts?
  'hands.near': { level: 'hands', at: '26,0', god: true, sec: 2.4, fps: 6, scale: .62, crop: [17, 11], play0: (t, p) => ({ x: p.x < 45 ? 1 : 0 }), on: p => [p.x, p.y + 2], play: () => ({}),   // RIG in the middle of it: can one still see him, does he stand on something?
    each: [['clap', 1, 'catch', 2.2], ['cup', 3, 'cup', 1.6]].map(([name, gate, phase, lead]) => ({ name, lead, until: `run => { const b = run.boss; if (!b) return false; if (b.phase !== 'arrive') b.hp = Math.min(b.hp, ${gate} < 3 ? b.gates[${gate} - 1] - 1 : b.phase === 'cage' ? 0 : b.gates[1] - 1); return b.phase === '${phase}'; }` })) },
  // The deck goes from under him, and the palms have him: does it look broken before he falls through it?
  'hands.fall': { level: 'hands', at: '26,0', god: true, sec: 1.3, lead: 3, fps: 15, scale: .62, crop: [10, 7], play0: (t, p) => ({ x: p.x < 45 ? 1 : 0 }), on: p => [p.x, p.y + 1], play: () => ({}),
    until: run => { const b = run.boss; if (!b) return false; if (b.phase !== 'arrive') b.hp = Math.min(b.hp, b.phase === 'cage' ? 0 : b.gates[1] - 1); return b.phase === 'cup'; } },
  'joints.hands': { level: 'hands', at: '26,0', god: true, sec: 2, fps: 8, scale: .6, crop: [16, 11], play0: (t, p) => ({ x: p.x < 45 ? 1 : 0 }), until: run => run.boss?.phase === 'rub' && Math.abs(run.boss.h[0].O[0] + run.boss.h[0].F[0] * 12 - run.p.x) < 6, on: (p, run) => { const h = run.boss.h[0]; return [h.O[0] + h.F[0] * 12, h.O[1] + h.F[1] * 12]; }, play: () => ({}) },
  'joints.wyrm.head': { level: 'fever', at: '412,179.2', god: true, sec: 1.2, fps: 15, scale: .8, crop: [9, 6.6], play0: (t, p) => ({ x: p.x < 424 ? 1 : 0 }), until: run => run.boss?.t > 6 && Math.hypot(run.boss.H.x - run.p.x, run.boss.H.y - run.p.y) < 12, on: (p, run) => [run.boss.H.x, run.boss.H.y], play: () => ({}) },
  'joints.wyrm': { level: 'fever', at: '412,179.2', god: true, sec: 3, fps: 8, scale: .4, crop: [26, 15], play0: (t, p) => ({ x: p.x < 424 ? 1 : 0 }), until: run => run.boss?.t > 6 && Math.hypot(run.boss.H.x - run.p.x, run.boss.H.y - run.p.y) < 12, on: (p, run) => [run.boss.H.x, run.boss.H.y], play: () => ({}) },
});

const av = process.argv.slice(2), F = {}, pos = []; for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) F[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith('--') && av[i] !== '--list' ? av[++i] : true; else pos.push(av[i]);
if (F.list || !pos.length) { console.log(Object.keys(STRIPS).join('\n')); process.exit(0); }
const [out, ...want] = pos, names = Object.keys(STRIPS).filter(n => !want.length || want.some(w => n === w || n.startsWith(w + '.'))), W = 2560, H = 1440, FPS = +(F.fps || 30), ZOOM = +(F.zoom || 1);
if (!names.length) { console.log('no such strip, see --list'); process.exit(1); }
mkdirSync(out, { recursive: true });

// In the page: step, draw, and copy the piece around him out of the canvas before it's gone. No screenshots, so a strip takes about a second.
const film = async o => {
  const run = HB.run, view = HB.view, play = (0, eval)('(' + o.play + ')'), set = o.set && (0, eval)('(' + o.set + ')'), on = o.on && (0, eval)('(' + o.on + ')'), V = new HB.THREE.Vector3(), kept = new Set();
  const quiet = () => { if (o.crowd) return; for (const w of run.director.waves) if (!w.boss && !w.do) w.done = true; run.director.pending.length = 0; run.director.ambient = 1e9; if (run.foes.some(f => !kept.has(f) && !f.part)) run.foes = run.foes.filter(f => kept.has(f) || f.part); };
  if (o.zoom !== 1) view.cam.hold = { view: (run.level.view || 17) / o.zoom };
  quiet(); const play0 = o.play0 && (0, eval)('(' + o.play0 + ')'), until = o.until && (0, eval)('(' + o.until + ')');
  if (until) { let T = 0; while (!until(run)) { if (T > 60) throw new Error('it never came to that'); for (let j = 0; j < 2; j++) { quiet(); run.step(run.stop > 0 ? {} : { x: 0, y: 0, ...play0?.(T, run.p, run) }); T += 1 / 120; } HB.flush(1 / 60, false); } }
  else HB.advance(o.wait ?? 1.2, () => (quiet(), play0?.(run.time, run.p, run) || {}));
  if (o.cells) { run.cells = [...o.cells]; run.regun(); if (!o.keep) run.pickups.length = 0; }
  const before = new Set(run.foes); set?.(run); for (const f of run.foes) if (!before.has(f) || o.crowd) kept.add(f);
  const src = view.r.domElement, n = Math.round(o.sec * o.fps), at = (x, y) => { run.path.at(x, y, 0, V).project(view.cam.c); return [(V.x * .5 + .5) * src.width, (-V.y * .5 + .5) * src.height]; };
  const m = src.height / (view.cam.view || 17), K = o.scale || 1, all = o.crop === 'all', [sw, sh] = all ? [src.width, src.height] : (o.crop || [3.2, 3.2]).map(q => Math.round(q * m)), cw = Math.round(sw * K), ch = Math.round(sh * K), cols = Math.max(1, Math.min(o.cols || 99, Math.floor(2570 / (cw + 4)))), rows = Math.ceil(n / cols), T = 18;
  let off = 0;
  const c = document.createElement('canvas'); c.width = cols * (cw + 4); c.height = rows * (ch + T + 4); const g = c.getContext('2d'); g.fillStyle = '#111'; g.fillRect(0, 0, c.width, c.height); g.font = '13px monospace';
  let t = -(o.lead || 0); const step = 1 / 60, per = Math.max(1, Math.round(60 / o.fps));
  for (let k = 0; k < Math.round(((o.from || 0) + (o.lead || 0)) * 60); k++, t += step) HB.advance(step, () => (quiet(), play(t, run.p, run) || {}));
  for (let i = 0; i < n; i++) {
    HB.advance(per * step, () => { quiet(); const q = play(t, run.p, run) || {}; t += step; return q; });
    const p = run.p, [a, b] = on ? on(p, run) : [p.x, p.y + .95], [sx, sy] = all ? [src.width / 2, src.height / 2] : at(a, b), dx = (i % cols) * (cw + 4), dy = Math.floor(i / cols) * (ch + T + 4);
    if (sx < 0 || sy < 0 || sx > src.width || sy > src.height) off++;
    g.drawImage(src, Math.round(sx - sw / 2), Math.round(sy - sh / 2), sw, sh, dx, dy, cw, ch);
    g.fillStyle = '#ddd'; g.fillText(`${o.name ? o.name + ' ' : ''}${t.toFixed(2)} ${p.st} ${view.rig.seen || ''}`.slice(0, Math.floor(cw / 7.9)), dx + 3, dy + ch + 13);
  }
  return { url: c.toDataURL('image/png'), off: off / n };
};

const { port, srv } = await own();
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'] });
let bad = 0;
try {
  for (const name of names) {
    const { each = [{}], ...one } = STRIPS[name], t0 = Date.now(), files = [], errs = new Set(), dir = mkdtempSync(join(tmpdir(), 'hblook-'));
    for (const v of each) {
      const s = { ...one, ...v }, p = await b.newPage({ viewport: { width: s.w || W, height: H } });
      p.on('pageerror', e => errs.add('PAGE ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.add(m.text().slice(0, 300)); });
      try {
        await p.goto(`http://127.0.0.1:${port}/?manual&level=${s.level}${s.at ? '&at=' + s.at : ''}${s.cells ? '&cells=' + s.cells : ''}${s.god ? '&god' : ''}`);
        await p.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 30000 });
        const o = { ...s, fps: F.fps ? FPS : s.fps || FPS, zoom: ZOOM * (s.zoom || 1), from: +(F.from || 0) }; for (const k of ['play', 'play0', 'until', 'set', 'on']) if (s[k]) o[k] = String(s[k]);
        const shot = await p.evaluate(film, o); files.push(join(dir, files.length + '.png')); writeFileSync(files.at(-1), Buffer.from(shot.url.split(',')[1], 'base64')); if (shot.off > .5) console.log(`${name} ${v.name || ''}: mostly outside the picture`);
      } catch (e) { bad++; console.log(`${name} ${v.name || ''}: COULD NOT FILM ${e.message.split('\n')[0]}`); }
      await p.close();
    }
    if (files.length) execFileSync('magick', [...files, '-background', '#111', '-append', '-quality', '90', join(out, name + '.jpg')]);
    if (errs.size) { bad++; console.log([...errs].slice(0, 4).join('\n')); }
    console.log(`${name.padEnd(24)} ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  }
} finally { await b.close(); srv.kill(); }
process.exit(bad ? 1 : 0);
