// What each event sounds like. An entry is [sample, gain, rate, options] or a
// function (S, e, run) for anything that needs a decision. A list of entries
// plays them together. Position comes from the event, or from e.f, whoever did it.
// options: far (carries this many times further), self (RIG's own: no pan or
// falloff), at (seconds late), gap (seconds before it may sound again), cut.
const NEAR = { near: true, gap: 0 }, self = { self: true }, wide = { far: 3 }, vast = { far: 9 }, miles = { far: 30 };
// Damage that arrives many times a second already has a loop to its name.
const TICK = new Set(['burn', 'fire', 'flame', 'sun', 'web', 'saw']);
// Killer T's copies: the same guns, too low and too rough.
const UGLY = { R: 'rivet', A: 'bolt', S: 'dart', B: 'torch', RR: 'hammerstorm', RA: 'nailbomb', RS: 'ripsaw', RB: 'flak', AS: 'wisp', AB: 'sunlance', SS: 'swarm', SB: 'firefly', BB: 'furnace' };
// It moves like RIG because it is built like RIG. Slightly wrong.
const GAIT = { jump: ['jump', .6, .8], spin: ['spin_jump', .6, .8], kick: ['jump', .6, .9], dash: ['dash', .6, .82], land: ['land', .5, .82], landHard: ['land_hard', .7, .85], step: ['step', .6, .8], climb: ['climb', .5, .8], cling: ['cling', .5, .8], mantle: ['climb', .5, .75] };
// Descending D minor, moved up to where the throat's music sits.
const FALL = [0, -2, -4, -5, -7, -9, -10], RISE = [-12, -10, -9, -7, -5, -4, -2, 0], semi = n => 2 ** (n / 12);

// Guns that speak shot by shot. The rest are held loops, in sound.js.
export const GUN = {
  rivet: ['rivet', .6], bolt: ['bolt', .9], dart: ['dart', .85], hammerstorm: ['hammerstorm', .72], nailbomb: ['nail', 1], ripsaw: ['saw_throw', .9], flak: ['flak', 1],
  swarm: ['swarm', .9], firefly: ['firefly', .8], wisp: ['tesla', .5, .8], sunlance: ['tesla', .55, .7], spinup: ['spinup', .8], torch: ['firefly', .8, .8], furnace: ['mast_lob', .8, .8],
};

// A kill sounds like the gun that made it: the first instant now, and the rest when the picture gets there (view/bodies.js).
// Big ones freeze the game for a moment as they die, so everything after the hit waits for that, and their weight comes with it.
const HEAVY = new Set(['hound', 'bulwark', 'carrier', 'mast']), FREEZE = .045;
const DIE = { pin: 'die_pin', bones: 'die_zap', cut: 'die_cut', husk: 'die_husk' }, THEN = { bones: ['die_drop', .33], cut: ['die_halves', .08], husk: ['crumble', .5] };
const BIG = { pin: ['debris', .16, .8, .85, .75], bones: [null, 0, 0, 1, .15, 'die_short'], cut: ['die_halves', .125, 1.1, .85, .25, 'die_part'], husk: [null, 0, 0, 1, .15, 'die_burn'] };   // sample, when, gain, rate, how much of the low end, and its own first instant
function kill(S, e) {
  const f = e.f || {}, h = (f.w || 1) * (f.h || 1), way = DIE[e.way] && e.way;
  if (e.els === '') { S.play('splat', e, .8, 1.1); S.play('debris', e, .6, 1.1, { at: .05 }); return; }   // no gun in it
  if (!way) { if (h > 3) S.play('boom_m', e, .9); else S.play('boom_s', e, .55 + Math.min(.35, h * .2), 1.12 - Math.min(.2, h * .06)); if (h > 1) S.play('debris', e, .5, 1, { at: .1 }); return; }
  const big = HEAVY.has(f.k), then = THEN[way], g = big ? 1.3 : .62 + Math.min(.3, h * .13), r = big ? .82 : 1.14 - Math.min(.16, h * .07), crowd = S.clock - (S.died ?? -9) < .05; S.died = S.clock;
  S.play(big && BIG[way][5] || DIE[way], e, g, way === 'bones' || big && way !== 'pin' ? 1 : r);
  // What killed it goes in front and its weight behind, or every big one is just a big bang.
  // It lands, or falls apart, only at the bottom.
  // The weight comes with the blow, when the halves fly, or as a burning one goes over the edge: any thump at the start of a fire makes it an explosion.
  if (big) {
    S.jolt(.35); const [n, a, v, q, low] = BIG[way]; if (n) S.play(n, e, v, q, { at: a + FREEZE }); S.play('die_low', e, low, 1, { at: { cut: .12, husk: .365 }[way] || FREEZE }); (S.falls ||= []).push({ x: e.x, t: S.clock, way }); if (S.falls.length > 8) S.falls.shift(); return;
  }
  if (crowd) return; if (then) S.play(then[0], e, g, r, { at: then[1] }); else if (h > 1) S.play('debris', e, .5, 1.05, { at: .14 });
}
const PIPES = [1.5, 1.335, 1.19, 1, .89, .75, .667];   // five notes to the octave, the shortest pipe first
export const CUES = {
  // ---- RIG
  step: (S, e, run) => { const k = run?.p?.on?.look; S.play(k === 'snow' || k === 'frost' ? 'snow_step' : 'step', e, k === 'snow' || k === 'frost' ? 1 : .8, 1, self); }, climb: ['climb', .8, 1, self], jump: (S, e) => { S.play('jump', e, .9, 1, self); if (e.leap) S.play('leap_air', e, 1, 1, self); }, spin: (S, e) => { S.play('spin_jump', e, .9, 1, self); if (e.leap) S.play('leap_air', e, 1, 1, self); }, drop: ['jump', .4, .8, self], land: (S, e, run) => { S.play('land', e, Math.min(1, .35 + e.v * .03), 1, self); if (run?.level?.floats?.some(q => q.f && q.f === run.p.on)) S.play('bob', e, .8, 1, self); },
  landHard: (S, e) => { if (!e.slam) return S.play('land_hard', e, 1, 1, self); S.play('dive_hit', e, 1, 1, self); S.jolt(.35); }, mantle: ['mantle', 1, 1, { ...self, gap: .2 }], cling: (S, e) => { if (S.clock - (S.onWall ?? -9) > .06) S.play('cling', e, .8, 1, { ...self, gap: .12 }); }, kick: ['jump', .9, 1.1, self], dash: ['dash', 1, 1, self], reel: ['dash', .8, .7, self],
  heal: [['revive', .55, 1.5, self], ['plate_in', .8, 1, self]], healFull: ['plate_in', .4, .7, self], checkpoint: [['ui_ok', 1, .9, self], ['plate_in', .8, 1, { ...self, at: .12 }], ['plate_in', .8, 1.06, { ...self, at: .2 }]],
  hurt: (S, e) => { S.play('hurt', e, 1, 1, self); S.jolt(.5); }, down: (S, e) => { S.play('down', e, 1, 1, self); S.jolt(.8); },
  // The new moves. wallRun is one footfall on the wall; diveHit is the landing.
  slide: S => { S.play('slide', null, 2, 1, self); S.jolt(.22); }, wallrun: (S, e) => { S.onWall = S.clock; for (let i = 0; i < 3; i++) S.play('wallrun', e, 1 - i * .12, 1 + i * .06, { ...self, gap: 0, at: i * .11 + .001 }); },
  // Boots on something alive: the happy one, and it climbs a little each time in a row.
  stomp: (S, e) => { if (e.side) return S.play('stomp', e, .7, 1.2, self); S.row = S.clock - (S.trod ?? -9) < 1.6 ? Math.min(4, (S.row || 0) + 1) : 0; S.trod = S.clock; const up = 1.1 ** S.row; S.play('stomp', e, 1 + S.row * .05, up, self); S.play('jump', e, .75, 1.1 * up, { ...self, at: .05 });
    if (S.row > 1) S.play('leap_air', e, .8, .9 * up, { ...self, at: .04 }); if (S.row > 2) S.play('crit', e, .35 + .15 * S.row, .8 * up, { ...self, at: .01 }); S.jolt(.2 + .06 * S.row); },
  // ---- the gun
  fire: (S, e) => {
    if (e.k === 'railsplitter') { S.play('rail_fire', e, .35 + .65 * e.charge, 1.25 - .25 * e.charge, self); if (e.charge > .6) S.jolt(.45); return; }
    if (e.big) return S.play('rivet_big', e, .85, 1, self);
    if (e.k === 'thunderclap') { const c = e.charge; S.play('rail_fire', e, .3 + .55 * c, 1.35 - .4 * c, self); S.play('tesla', e, .6 + .4 * c, 1.05 - .35 * c, self); if (c > .4) S.play('boom_s', e, .5 * c + .2, .8, { ...self, at: .03 }); if (c > .7) S.jolt(.35); return; }
    if (e.k === 'swarm') { for (let i = 0; i < 4; i++) S.play('swarm', e, .8 - i * .12, 1 + i * .05, { ...self, at: i * .055 + .001 }); return; }
    const g = GUN[e.k]; if (g) S.play(g[0], e, g[1] * (1 - .28 * S.barrel), (g[2] || 1) * (e.spin ? .92 + .14 * e.spin : 1), self);
  },
  charged: ['cycle', .9, 1.3, self], cell: ['pickup', 1, 1, self], cycle: ['cycle', .9], dry: S => { S.play('dry', null, 1, 1, { ...self, gap: .1 }); S.jolt(.45); }, purge: ['purge_throw', 1, 1, self],
  gun: (S, e, run) => { const big = run?.fusing > 0; if (e.key.length > 1) S.play('fuse', null, big ? 1 : .75, big ? .92 : 1, { ...self, at: big ? .15 : .05 }); }   // the first few times you see the halves meet (ui/fuse.js)
 , mutate: S => { S.play('mutate', null, 1, 1, self); S.jolt(.4); S.quip('mutate'); }, mutateEnd: ['revive', .25, .6, self],
  stick: ['nail_stick', .9], web: ['tesla', .8, 1.1, { gap: .06 }], mark: (S, e) => S.play('cycle', e, .4 + e.n * .03, semi([0, 2, 3, 5, 7, 8, 10, 12][e.n - 1] ?? 12), self), sawSpring: ['saw_bounce', .55, 1.25, { gap: .05 }], sawClank: ['dent', 1, .5, { gap: .08 }], half: [['can_knock', .8, 1.7, self], ['can_knock', .5, 2, { ...self, at: .42 }]], lockOpen: (S, e) => { S.play('five_click', e, 1, .8, wide); S.play('chain', e, .9, 1.1, { ...wide, at: .28 }); }, lockUp: ['stomp', .7, .8, wide], dive: ['firefly', .6, 1.3], swarmTurn: ['dart', .3, 1.4, { gap: .08 }],
  pop: (S, e) => S.play(e.k === 'nail' ? 'tesla' : 'boom_s', e, e.k === 'missile' ? .75 : e.k === 'flak' ? .4 : e.half ? .3 : .5, e.half ? 1.7 : e.k === 'firefly' ? 1.35 : 1.1, { gap: e.k === 'flak' ? .035 : .04 }),
  // A rivet stopping on a wall sends a spark and a dent. The dent does the talking.
  spark: (S, e) => { if (e.saw) S.play('saw_bounce', e, .9); else if (e.skip) S.play('saw_bounce', e, .3, 1.5, { gap: .06 }); else if (e.els !== 'R') S.play('hit', e, e.big ? .6 : .32, 1.15, { gap: .045 }); },
  dent: (S, e) => S.play('dent', e, e.big ? 1 : .6, (e.big ? .68 : 1) * (e.through ? 1.18 : 1), { gap: .05 }), stray: () => {}, strayFlame: () => {},
  // ---- hits
  hit: (S, e) => {
    if (e.k === 'heel') return;   // his own boots: 'stomp' has said it
    if (TICK.has(e.k)) { if (e.shrug) S.play('resist', e, .3, 1.1, { gap: .4 }); else if (e.k === 'saw') S.play('hit', e, .22, .85, { gap: .13 }); return; }
    if (e.shrug) return S.play('resist', e, .65, e.k === 'rivetBig' ? .85 : 1, { gap: .13 });
    const big = e.dmg > 14 || e.k === 'rivetBig'; S.play(e.f?.shield > 0 || e.f?.k === 'bulwark' ? 'hit_shell' : 'hit', e, big ? 1 : .75, 1, { gap: .035 }); if (e.dmg > 14) S.play('crit', e, Math.min(.9, e.dmg / 45), 1, { gap: .12 });
  },
  // On the hands it's closed ice, and it has to say so: a dull clink, no crack in it.
  ping: (S, e) => {
    if (e.f?.boss?.k === 'hands') {   // held on it for seconds: clear at first, and then only a reminder now and then
      const t = S.clock, c = S.clinks ||= { n: 0, t: -9, last: -9 }; if (t - c.last > .7) c.n = 0; c.last = S.refused = t; if (t - c.t < (c.n < 5 ? .14 : .5)) return;
      c.t = t; c.n++; S.play('ice_clink', e, c.n < 6 ? 1.6 : 1, 1, wide); return;
    }
    // A shut fist in FIVE: thick horn. Dull and short, so that a hit on an open one sounds like something else altogether. Not for every single shot.
    if (e.f?.hook) return S.play('fist_no', e, 1, 1, { ...wide, gap: .17 });
    S.play('resist', e, .8, 1.15, { gap: .07 }); }, ktPlate: ['resist', .8],
kill, crash: (S, e) => {
    S.play('crash', e, .8, 1, wide); S.jolt(.4);
    const b = (S.falls ||= []).findIndex(q => Math.abs(q.x - e.x) < 9 && S.clock - q.t < 3); if (b < 0) return;   // whose body was this?
    if (S.falls[b].way === 'husk') S.play('crumble', e, 2, .72, { ...wide, at: .22 }); S.falls.splice(b, 1);
  },
  boom: (S, e) => {
    if (e.size === 'purge') { S.play('purge_blast', e, 1, 1, wide); S.jolt(1); return; }
    S.play('boom_' + e.size, e, e.size === 's' ? .8 : 1, 1, e.size === 'l' ? wide : undefined); if (e.size !== 's') S.jolt(e.size === 'l' ? .8 : .3);
  },
  break: (S, e) => { if (e.b?.ice || e.ice) { S.play('ice_break', e, 1, .9); S.play('ice_melt', e, .8); return; } S.play('shield_break', e, .8); S.play('debris', e, .8, 1, { at: .15 }); }, chip: (S, e) => S.play(e.b?.ice || e.ice ? 'ice_tell' : 'hit_shell', e, .5, .9, { gap: .06 }), shed: ['shield_break', .9, .9],
  // ---- the immune system
  foe: (S, e) => { const f = e.f; if (f.k === 'hound') S.play('hound_growl', f, .5); else if (f.k === 'ywing') S.play('ywing_latch', f, .25, 1.4, { gap: .3 }); else if (f.k === 'carrier') S.play('carrier', f, .8); },
  // Somebody's under that plate. Then it flies open, and behind them it falls shut (view/foes/door.js).
  lid: (S, e) => { S.play(e.w > 2 ? 'lid_rattle_big' : 'lid_rattle', e, 2.8, 1, { gap: .06, side: 1.3, far: 1.8 }); if (e.f?.k === 'mite') S.play('mite_chitter', e, .35, 1.2, { gap: .2 }); },
  lidOpen: (S, e) => { const big = e.w > 2 ? '_big' : ''; S.play('lid_open' + big, e, 2, 1, { gap: .05, far: 1.6 }); S.play('lid_shut' + big, e, 1, 1, { at: .82, gap: .05 }); },
  dropIn: ['debris', .28, 1.35, { gap: .2 }],   // it trickles down ahead of whoever falls in
  chitter: ['mite_chitter', .9, 1, { gap: .15 }], leap: ['mite_leap', 1], tap: ['tap', .5, 1, { gap: .05 }], hop: ['mite_leap', .35, .7, { gap: .1 }], fizz: ['orb', .4, 1.2, { gap: .06 }],
  phageAim: ['phage_aim', .9], phageLock: (S, e) => { S.play('lock', e, 1, 1, wide); S.jolt(.2); }, phageShot: ['phage_shot', 1], phageHop: ['phage_perch', .8, 1.1], phageLand: ['phage_perch', .8], phageTumble: ['yelp', .5, .7], phageFlop: ['land', .7, 1.1], needleStick: ['stick', .8],
  feint: ['hound_growl', .7, 1.15], pounce: ['hound_pounce', 1], skid: ['hand_drag', .25, 1.5, { cut: .7 }], yelp: ['yelp', .9], thud: (S, e) => S.play(e.f?.k === 'bulwark' ? 'bulwark_step' : 'land', e, .5 * e.v, .85),
  // The thief: three pulls, each more desperate than the last. Then it has it, and shows everybody.
  ywingTug: (S, e) => { S.play('thief_tug_' + (e.k < .4 ? 1 : e.k < .7 ? 2 : 3), null, 1, 1, { self: true }); S.play('rivet', null, .3, 1.5, { self: true }); }, ywingSteal: (S, e) => { S.play('thief_got', null, 1, 1, { self: true }); S.play('rip', null, .45, 1.25, { self: true }); S.play('thief_proud', e, 1, 1, { far: 3, at: .32 }); S.jolt(.5); },
  ywingAway: ['thief_smug', 1, 1, { far: 3 }], ywingGone: [['thief_smug', .6, .82, { far: 5 }], ['doppler', .3, 1.4, { far: 4 }]], ywingBack: (S, e) => { S.stop(.05, 'thief_proud'); S.stop(.05, 'thief_smug'); S.play('gun_back', null, 1, 1, { self: true }); S.play('pickup', null, .7, e.hand ? 1.15 : .95, { self: true, at: .08 }); },
  ywingDive: ['ywing_latch', .8, 1.25], ywingLatch: ['ywing_latch', 1], ywingBind: ['mast_lob', .7, 1.2], ywingCrash: ['boom_s', .7, 1.1], ywingDodge: ['dash', .25, 1.6, { gap: .15 }], ywingFling: [['ywing_latch', .7, 1.3], ['saw_bounce', .6]], ywingSplit: ['alert', .6, 1.2], ywingPeel: ['alert', .35, 1.5],
  armSlam: ['hammer', 1, 1, { gap: .08 }],   // BRITTLE's arm bites and RIG comes down on it. 'slam' is the bulwark's
  slam: (S, e) => e.f || e.v ? S.play(e.wall ? 'door_slam' : 'bulwark_step', e, Math.min(1, .75 * (e.v || 1)), 1) : S.play('hammer', e, 1, 1, { gap: .08 }),
  mastBump: [['bounce', .4, 1.4], ['steam', .3, 1.7, { cut: .22 }]], ram: [['bulwark_step', 1, 1.2], ['dash', .5, .7]], kickSlab: ['resist', 1, .7], swell: ['steam', .5, .7], lob: ['mast_lob', 1], podPop: ['mast_lob', .7, 1.5], gas: ['gas', .8],
  weld: ['tesla', .3, 1.4, { gap: .3 }], refit: ['ui_ok', .5, 1.3], unseal: ['door_open', .5, 1.3], seal: ['door_slam', .8, 1.1], squeal: ['carrier', .8, 1.35],
  irisOpen: ['iris_open', 1], irisBeam: [['tesla', .6, .6], ['gaze_warn', .3, 1.6, { cut: .3 }]], irisShot: ['iris_shot', .9], orbPop: ['orb', .7, 1, { gap: .05 }],
  carrierYelp: ['yelp', .9, 1.3], carrierCaught: [['carrier', .9, 1.2], ['pickup', .7]], carrierTaunt: ['carrier', .6, .9], carrierPant: ['carrier', .2, .7, { gap: 1.4 }], raspberry: ['raspberry', 1], carrierBolt: ['carrier', .8, 1.15], carrierStartle: ['yelp', .8, 1.1],
  // ---- the other marine
  nemesis: (S, e) => { if (e.mode === 'watch') return S.play('watch', null, 1, 1, self); S.play('killer_in', null, 1, 1, self); S.jolt(.6); }, ktLand: ['land_hard', .9], ktTell: (S, e) => S.play('phage_aim', e, .85, Math.min(1.9, Math.max(.6, .9 / (e.T || .9))), wide),
  ktFire: (S, e) => { const g = GUN[UGLY[e.key]] || GUN.rivet; S.play(g[0], e, g[1] * .95, (g[2] || 1) * .74, { gap: .04, far: 1.6 }); S.play('resist', e, .3, .7, { gap: .08 }); },
  ktRail: (S, e) => { S.play('rail_fire', { x: e.x0, y: e.y0 }, .95, .82, wide); S.jolt(.4); }, ktGun: ['cycle', .8, .8], ktMend: ['revive', .5, .8], ktDodge: ['dash', .6, .85], ktTear: (S, e) => { S.play('rip_s', e, .6, 1.15, { far: 1.6 }); e.nails.slice(0, 4).forEach(([x, y], i) => S.play('ping', { x, y }, .4, semi(i * 2 - 3), { at: i * .045 })); }, ktFlinch: ['hurt', .5, .85], ktReel: ['dash', .8, .65], ktFeint: ['ui_move', .8, .8], ktVent: ['steam', .45, 1.3], ktSalute: ['plate_in', .9, .8],
  nemesisHurt: ['hurt', .7, .8, { gap: .2 }], nemesisPhase: (S, e) => { S.play('shield_break', e, 1); S.play('sting_up', null, .8, 1, self); S.jolt(.5); }, nemesisDown: (S, e) => { S.play('down', e, 1, .8); S.play('boom_m', e, .8, .8); S.jolt(.7); }, nemesisGone: ['dash', .8, .6],
  // ---- the body
  footfall: (S, e, run) => { const b = run?.boss, mild = b?.eased || b?.spared; S.play('footfall', null, mild ? .2 : S.mode === 'title' ? .55 : .85, 1, self); if (!mild) S.jolt(.18); if (S.gears) S.play('turn_wind', S.gears, .5, .75, { far: 1.5, at: .06 }); }, // Once the Face has given up (flags.still), the turning is only a murmur under the notes and the wind.
  turnWind: (S, e, run) => S.play('turn_wind', null, run.flags?.still ? .2 : .8, run.flags?.still ? 1.2 : 1.5, self),
  turnClank: (S, e, run) => { const q = run.flags?.still; S.play('turn_clank', e, (e.n ? 1 : .85) * (q ? .14 : 1), q ? .8 : 1, { ...self, pick: e.n }); if (!q) S.jolt(.25 + .2 * e.n); },
  breath: (S, e) => S.play(e.dir < 0 ? 'breath_in' : 'breath_out', null, .8, 1.12, self), creak: ['creak', .9, 1, { gap: .45 }], shear: (S, e, run) => { const sad = run.boss?.hand?.st === 'press'; S.play('shear', e, sad ? .45 : 1, sad ? .82 : 1); S.play('debris', e, sad ? .22 : .5, sad ? .85 : 1, { at: .3 }); },
  adapt: S => { S.play('crust', null, 1, .8, self); S.play('sting_up', null, .7, .9, self); S.quip('adapt'); }, adaptEnd: ['shield_break', .4, 1.3, self],
  diagnosis: (S, e) => { if (!e.up || S.saying) return; S.play('sting_up', null, .8, semi([0, -2, -1, 2][e.level] ?? 0), self); S.play('groan', null, .5, 1, self); S.play('shiver', null, .6, 1, { ...self, at: .35 }); S.quip('rise', e.level); },
  flood: (S, e, run) => { if (run?.level?.pools) { S.play('squeeze', null, 1, .75, self); S.play('acid_splash', null, 1, .6, { ...self, at: .3 }); S.jolt(.5); return; } S.play('valve', null, .9, 1, self); S.play('alert', null, .7, .8, self); S.jolt(.6); }, surge: ['vent', .7, .6, vast], ebb: S => { S.play('ebb', null, 1, 1, self); S.jolt(.3); }, hammerTell: ['hammer_tell', .7], say: (S, e) => S.say(e.id, e.soft ? { low: true } : {}),
  shake: (S, e) => { if (e.power > .7) S.jolt(e.power * .3); },
  // ---- the Hand
  handKick: (S, e) => { S.play('hand_whoosh', e, 1.1, 1.5, wide); S.play('turn_clank', e, .7, 1.4, { ...wide, pick: 1 }); S.jolt(.5); },   // the roll lets go of him
  handNear: [['groan', 1, .8, self], ['breath_out', .8, .7, self]], handGate: ['door_slam', 1, .8, wide], handTell: (S, e, run) => { const ice = run?.boss?.k === 'hands'; S.play('servo', e, ice ? .8 : 1, ([1.12, 1.04, .97, 1.2, .8][e.f] || 1) * (ice ? .68 : 1), wide); if (ice) S.play('ice_tell', e, .8, .8, wide); }, handRoll: [['servo', 1, .88, wide], ['servo', .7, 1.02, { ...wide, at: .12 }], ['servo', .6, 1.18, { ...wide, at: .24 }]],
  handSlam: (S, e) => { S.play('hand_slam', e, [.92, .97, 1, .82, 1.1][e.f] ?? 1, [1.06, 1, .95, 1.16, .84][e.f] ?? 1, wide); if (e.self) S.play('eye_hurt', e, .6, 1.35, wide); S.jolt(.45); }, handSwat: [['hand_whoosh', 1, 1.3, wide], ['bulwark_step', 1, .8, wide]], handPhase: [['groan', 1, 1.25, self], ['roar', .7, .8, self]], handHook: ['claw', 1, .9, wide], handSnag: [['door_slam', 1, .8, wide], ['knuckle', 1, .8, wide]],
  handFree: ['rip', 1, 1, wide], handYelp: ['eye_hurt', .8, 1.2, wide], handClang: (S, e) => { S.play('turn_clank', e, 1, .9, { ...wide, pick: 1 }); S.jolt(.6); }, handReach: ['hand_whoosh', 1, .9, wide], handRide: ['land_hard', .6, .9, self],
  handRollTell: [['alert', .8, .75, wide], ['alert', .8, .8, { ...wide, at: .42 }], ['servo', 1, .8, wide]], handFlip: [['hand_whoosh', 1, .8, wide], ['groan', .8, 1.1, wide]], handBuck: ['knuckle', .9, .8, wide], handHeave: ['hand_whoosh', 1, 1.1, wide], handValve: ['valve', .8, 1.1, wide], handPop: [['knuckle', 1, 1, wide], ['steam', .8, .8, wide]],
  handBurst: (S, e) => { S.play('boom_m', e, 1, .9, wide); S.play('vent', e, .9, .8, wide); S.jolt(.5); }, handClutch: [['claw', 1, .8, wide], ['hand_slam', .7, 1.2, wide]], handTear: (S, e) => S.play(e.how === 2 ? 'rip' : 'rip_s', e, e.how ? 1 : .7, e.how ? .92 : 1.1, { ...wide, gap: .09 }), handTorn: (S, e) => { S.play('rip', e, 1, .75, wide); S.play('hand_slam', e, 1, .85, wide); S.play('boom_l', e, .9, .85, wide); S.jolt(1); }, handOpen: (S, e) => { S.lull = false; S.play('valve', e, .9, 1.1, vast); },
  handScrape: (S, e) => { S.play('scrape', e, 1.1, 1.25 / (e.t || 1.2), vast); S.play('servo', e, .8, .75, wide); },
  handSweep: (S, e) => { S.play('rip', e, .9, 1.1, { ...wide, cut: .62 }); S.play('claw', e, .7, .9, { ...wide, cut: .62 }); },
  // The band stops while it's in the air, so the biggest blow of the fight lands in a gap.
  handVault: (S, e) => { S.play('hand_whoosh', e, 1, .7, vast); S.play('groan', null, .7, .9, self); S.hole = 1.5; },
  handPounce: (S, e) => { S.play('hand_slam', e, 1, .8, vast); S.play('door_slam', e, 1, .7, vast); S.play('claw', e, .8, .9, { ...vast, at: .03 }); S.play('boom_l', e, .5, .85, vast); S.jolt(.9); },
  wake: (S, e) => { S.play('vent', e, .45, 1.35); S.play('alert', e, .4, .7, { at: .08 }); },
  throatGone: () => {},   // the burst is `throat`, in the same instant
  throat: (S, e) => { S.play('splat', e, 1, .7); S.play('boom_m', e, .8, 1.12); S.play('screech', e, .35, 1.5); },
  handLetGo: (S, e) => { S.play('ping', e, 1, semi(3 * (e.left - 4)), wide); S.play('hit_shell', e, .6, .7, wide); }, handCloud: ['breath_out', .35, .6, self], handHush: S => { S.lull = true; },
  handPass: S => { S.play('doppler', null, 1, 1.15, self); S.jolt(.8); }, handFlick: ['hand_whoosh', .7, 1.4, wide], handLunge: [['hand_whoosh', 1, 1, wide], ['claw', .8, .9, wide]], handFlinch: ['knuckle', .8, 1.2, wide],
  hammerSlam: ['hammer', 1, 1, { gap: .08 }], scorch: ['firefly', .3, .7, { gap: .08 }], ktMove: (S, e) => { const m = GAIT[e.move]; if (m) S.play(m[0], e, m[1], m[2], { gap: .05 }); }, ktSmoke: ['steam', .4, 1.2, { gap: .5 }], ktMendEnd: (S, e) => S.play(e.broken ? 'shield_break' : 'ui_ok', e, .6, 1.1), ktPunish: ['cycle', .7, .7], boss: (S, e, run) => { S.jolt(.4); const b = run?.boss; if (b?.k !== 'grip') return;      // BRITTLE: five hands shoot up from under the arm and grab the ring, one after the other (view/arm.js). The same grab as later in the fight, and the last one takes a firm hold
    // Short, and no two alike: at full length five of them were one ratchet, and in a gunfight a machine gun.
    S.play('hand_whoosh', null, .8, 1.15, self); b.hooks.forEach((h, i) => S.play('five_bite', h, [.5, .4, .5, .4, .95][i], [1.25, .98, 1.2, .94, .86][i], { ...vast, at: .33 + i * .075, cut: i < 4 ? .07 : 0 })); },
  bossDead: S => { S.lull = false; S.play('sting_up', null, .7, 1.12, self); },
  // ---- the Macrophage
  mawRumble: (S, e) => { S.play('footfall', null, 1, .9, self); S.play('maw_groan', e, .6, .8, vast); }, mawBurst: (S, e) => { S.play('boom_l', e, 1, 1, vast); S.play('maw_groan', e, 1, 1, vast); S.jolt(1); }, mawSpit: ['mast_lob', 1, .8, wide], mawBelch: ['maw_belch', 1, 1, vast],
  mawInhale: [['maw_groan', 1, .85, vast], ['breath_in', .9, 1, self]], mawSnap: ['jaw_snap', .8, 1.15, vast], mawHush: (S, e, run) => { S.lull = true; if (run.boss?.st === 'fall') { S.stop(); S.shut(.98); S.sky = true; } else S.play('maw_belch', null, .35, .6, self); }, mawLunge: (S, e) => { S.lull = false; S.play('maw_groan', e, 1, 1.25, vast); S.play('rip', e, .8, .9, vast); S.jolt(.7); },
  mawPry: [['creak', 1, .55, vast], ['maw_groan', .8, 1.1, vast]], mawRip: (S, e) => { S.play('rip', e, 1, .8, vast); S.play('boom_m', e, .9, .8, vast); S.jolt(.6); },
  mawGag: ['maw_gag', 1, 1, { ...vast, gap: 2.4 }], canFeed: [['servo', .8, .7, vast], ['plate_in', .7, .8, { ...vast, at: .5 }]], mawSwallow: (S, e) => { S.play('gulp', e, 1, 1, vast); S.play('door_slam', e, .7, .7, vast); S.jolt(.8); }, mawDrip: ['splat', .5, .8, { gap: .1 }], splat: ['splat', .8, 1, { gap: .06 }], mawHeave: (S, e) => { S.play('maw_gag', e, 1, .9, vast); S.play('maw_belch', e, .9, 1.2, vast); S.jolt(.6); },
  mawJam: ['door_slam', .9, .75, vast], mawDay: [['valve', .9, 1.2, vast], ['breath_out', .5, 1.4, self]], mawThump: S => { S.part(.45); S.play('footfall', null, 1.1, .8, self); S.play('boom_l', null, .45, .7, self); S.play('die_low', null, .8, .75, self); S.jolt(.7); },
  mawRage: ['maw_groan', 1, 1.15, vast], mawChoke: (S, e) => { S.play('maw_gag', e, 1, .8, vast); S.jolt(.6); }, mawStagger: ['maw_gag', .7, 1.15, { ...vast, gap: 1.2 }], mawChomp: [['maw_crunch', 1], ['jaw_snap', .7, 1.3]], mawCrunch: (S, e) => S.play('maw_crunch', e, e.big ? 1 : .75, e.big ? .88 : 1.05, { ...wide, gap: .16 }), mawGulp: (S, e) => { S.play('gulp', e, 1, 1.1, vast); if (e.can) S.play('maw_crunch', e, .8, .8, { ...vast, at: .12 }); },
  mawEye: [['plate_pop', .8, 1, wide], ['maw_groan', .7, 1.35, vast]], mawArm: [['rip', .9, 1, wide], ['maw_groan', .7, 1.2, vast]], mawClamp: ['claw', .6, 1.2, wide], mawTear: ['rip', .8, 1.1, wide], mawWind: ['knuckle', .8, .8, wide], mawSwipe: ['hand_whoosh', .9, 1.25, wide], mawReach: ['creak', .8, .7, wide], canDrop: (S, e) => { if (Math.abs(e.x - S.loose) < .3) { S.stop(.012, 'chain'); S.loose = NaN; } S.play('shear', e, .7, 1.2); },
  // ---- the Wyrm
  wyrmFar: ['screech', .5, .75, vast], wyrmRoar: (S, e) => { S.play('screech', e, 1, .9, vast); S.jolt(.4); }, wyrmBreach: (S, e) => { S.play('screech', e, .8, 1.1, vast); S.play('hand_whoosh', e, .9, .9, vast); }, wyrmLane: ['wyrm_breath', .9, .8, vast], wyrmCharge: ['screech', 1, 1.2, vast],
  wyrmGape: ['wyrm_breath', 1, 1, vast], wyrmSpit: ['mast_lob', 1, .75, wide], wyrmFlinch: ['screech', .9, 1.35, vast], wyrmHeave: ['groan', 1, .9, self], wyrmGrind: (S, e) => { S.grind = { t: .5, x: e.x, y: e.y, k: Math.min(1, (S.grind?.k || 0) + .07) }; }, ribSnap: (S, e) => { S.play('rib_snap', null, 1, 1, self); S.jolt(.9); },
  wyrmBare: ['iris_open', 1.1, .7, vast], wyrmShut: ['plate_in', .9, .75, vast], wyrmPlate: (S, e) => { S.play('rip', e, 1, .9, vast); S.play('screech', e, .8, 1.25, vast); S.play('plate_in', e, .8, 1.3, wide); S.jolt(.4); },
  wyrmBellow: (S, e) => { S.play('screech', e, 1, .8, vast); S.play('wyrm_breath', e, .9, 1.2, vast); S.jolt(.3); }, wyrmCrack: (S, e) => { S.play('rip', e, 1, 1.15, vast); S.play('stick', e, .8, .7, wide); },
  wyrmCrown: (S, e) => { S.play('boom_m', e, 1, .95, vast); S.play('jaw_snap', e, .9, .9, vast); S.play('screech', e, .8, 1.3, vast); S.jolt(.6); },
  wyrmNow: ['iris_open', 1, .8, vast], wyrmStump: (S, e) => { S.play('plate_in', e, 1, .8, vast); S.play('rip', e, .5, 1.3, vast); S.jolt(.4); }, wyrmUnder: ['hand_whoosh', .6, 1.4, self],
  wyrmOpen: ['iris_open', 1, 1.15, vast], wyrmLie: [['wyrm_breath', 1.2, .7, vast], ['groan', .6, .8, vast]], wyrmBoard: [['land_hard', .8, .9, self], ['wyrm_breath', .7, 1.2, wide]],
  wyrmGate: (S, e) => { S.play('turn_clank', e, 1, 1.05, { ...vast, pick: 1 }); S.play('rip', e, .7, 1, vast); S.jolt(.5); }, ktRam: [['dash', .8, .75], ['bulwark_step', .6, 1.2]],
  wyrmRipple: ['tap', 1, .6, { ...wide, gap: .05 }], wyrmGill: ['iris_open', .8, .8, wide], wyrmSpine: ['stick', .7, .8, { gap: .05 }], wyrmShed: ['plate_in', .5, .8, { gap: .06 }], wyrmTail: ['shear', .8, .9, wide], wyrmPop: (S, e) => { S.play('boom_m', e, .9, 1.05, wide); S.play('screech', e, .7, e.left ? 1.2 : 1, vast); S.jolt(.4); },
  wyrmRoll: [['groan', .7, 1.2, self], ['hand_whoosh', 1, .8, self]], wyrmBuck: ['bulwark_step', .8, .8, self], wyrmStrike: ['screech', .9, 1.25, vast], wyrmBite: (S, e) => { S.play('jaw_snap', e, 1, 1.05, vast); S.jolt(.5); }, wyrmAnchor: ['claw', 1, .8, vast], wyrmInhale: ['breath_in', 1, .8, self], wyrmSlip: ['skitter', .8, 1.1, vast],
  wyrmTorn: (S, e) => { S.play('screech', e, 1, .8, vast); S.play('rip', e, 1, .8, vast); S.jolt(.7); }, wyrmCrunch: (S, e) => S.play('maw_crunch', e, .8, 1.1 - (e.i || 0) * .015, vast), wyrmCough: (S, e) => { S.play('maw_gag', e, e.small ? .5 : 1, .75, vast); S.play('breath_out', null, .9, 1.4, self); }, wyrmWay: ['breath_out', .6, 1.2, self],
  // ---- the throat
  gag: S => { S.play('maw_gag', null, 1, .8, self); S.play('gulp', null, .8, .8, self); S.jolt(.6); }, gagEnd: ['breath_out', .8, .9, self],
  swallow: (S, e) => { S.up = e.up; S.play('gulp', null, 1, e.up ? 1.25 : 1, self); }, ringWarn: (S, e) => S.play('ring_warn', e, .55, 1 - e.n * .05, { ...wide, gap: .05 }), ringShut: (S, e) => { S.play('ring_slam', e, 1, semi((S.up ? RISE[Math.min(e.n, 7)] : FALL[e.n] ?? -12) + 3), { ...wide, gap: 0, pick: 0 }); S.jolt(.22); }, ringOpen: ['creak', .6, .6, wide],
  // The ways in and out (sim/leave.js): a slab that falls shut behind him, and an old lift.
  wayShut: [['door_slam', 1, .8, vast], ['debris', .4, .8, { ...wide, at: .12 }]], liftCome: ['servo', .8, .62, vast], liftGate: ['door_slam', .5, 1.5, wide], liftGo: [['servo', 1, .7, vast], ['creak', .5, .8, wide]],
  liftHere: (S, e) => { S.play('door_slam', e, e.soft ? .35 : .85, e.soft ? 1.3 : 1.05, wide); S.play('creak', e, .6, .8, { ...wide, at: .22 }); },
  ventWarn: ['vent_warn', .7], vent: ['vent', .8], valve: ['valve', 1, 1, vast], duel: S => S.jolt(.4), quiet: S => S.jolt(1), jawOut: ['breath_out', .7, .9, self],
  // ---- the Face
  faceWake: (S, e) => { S.still = false; S.play('face_wake', null, 1, 1 - (e.stage || 1) * .04, self); S.jolt(.7); }, gazeWarn: ['gaze_warn', 1, 1, vast], gaze: (S, e) => { S.gaze = e; }, gazeEnd: S => { S.gaze = null; },
  jawWarn: ['jaw_warn', 1, 1, vast], jawSnap: (S, e) => { S.play('jaw_snap', e, 1, 1, vast); S.jolt(.5); }, breathIn: ['breath_in', 1, 2.6, self], breathOut: ['breath_out', 1, 1.3, self], breathEnd: () => {}, tearWarn: ['steam', .5, .6, vast], tear: ['tear', .9, 1, wide],
  clawWarn: ['hand_whoosh', 1, .8, vast], claw: (S, e) => { S.play('claw', e, 1, 1, vast); S.jolt(.4); }, clawDug: ['knuckle', 1, .8, wide], platePop: ['plate_pop', 1, 1, wide], eyeHurt: ['eye_hurt', 1, 1, vast],
  // Its own beam goes through its own lamp, and it stops in the middle of what it was saying. A shot into the eye while the lamps still hold it only stings. Behind the fingers the gap moves on.
  lampOwn: (S, e) => { if (e.n === 1 && S.saying?.id === 'face_1') S.silence(.05); S.sizzle = .7; S.seared = e; S.play('crust', e, .9, 1.3, { ...vast, at: .06 }); }, eyeSting: ['eye_hurt', .35, 1.35, vast], faceShift: ['servo', .4, .6, vast],
  // He has said please, and nobody shoots any more. The hand comes off the eye, and it lets out the breath it has been holding.
  // And as long as nobody shoots it gets calmer from blink to blink: the same breath, four times, each softer and slower than the last.
  faceCalm: (S, e) => S.play('face_calm', null, [.8, .62, .46, .34][e.n - 1] ?? .34, 1, { ...self, clear: true, at: .15, pick: Math.min(3, e.n - 1) }),
  faceEase: S => S.play('face_ease', null, 1.5, 1, { ...self, clear: true, at: .35 }),
  // A tear has landed: it hisses, and the steam stands for as long as it lasts (sound.js). Whoever steps in gets a warm push from below.
  tearSteam: [['steam', 1.6, .8, { ...vast, at: .25 }], ['splat', .6, .7, vast]], tearRide: [['gust', 1.4, .7, self], ['leap_air', 1, .75, self], ['aloft', .8, 1.35, { ...self, cut: 1.1 }]],
  eyeBare: (S, e) => { S.gasp = .5; S.play('eye_shut', e, .4, 1.6, vast); }, eyeShut: ['eye_shut', 1, 1, vast],
  // The hurt sound comes after the word, never over it.
  nailed: ['nailed', 1, 1, { far: 1.6 }],
  mawLand: ['nailed', .4, .72, { ...wide, gap: .05 }], mawLook: [['splat', 1, 1.45, vast], ['iris_open', .45, 1.25, { ...vast, at: .04 }]],
  // Out it comes, one snap, and then nothing at all for the moment before the hatch: the slam can't be louder than the fight, so the fight gets out of its way.
  mawTop: (S, e) => { S.play('maw_groan', e, 1, 1.35, { ...vast, cut: .5 }); S.play('boom_m', e, .9, .8, { ...vast, cut: .5 }); S.play('rip', e, .8, .85, { ...vast, cut: .45 }); S.play('jaw_snap', e, 1, 1.05, { ...vast, at: .22, cut: .24 }); S.hole = 1.2; S.shut(.4, .56); },
  mawSlam: (S, e) => {
    S.part(.95); S.play('guillotine', e, 1, 1, { far: 30 }); S.jolt(1);
    // The game holds its breath for .4 s, and then the head comes apart.
    [['debris', .42, 1.6, .7], ['splat', .46, 1.2, .8], ['plate_pop', .55, .7, .8], ['debris', .64, 1.3, .9], ['splat', .72, 1, 1.1], ['die_drop', .8, 1, .8]].forEach(([n, at, g, q]) => S.play(n, e, g, q, { ...vast, at }));
  },
  // It doesn't hit. It lays its weight on your ledges and leans; later it puts them back.
  facePress: (S, e) => { S.play('hand_whoosh', e, .55, .5, vast); S.play('hand_slam', e, .3, .66, { ...vast, at: .9 }); S.play('groan', null, 1.5, .7, { ...self, at: .95 }); S.play('breath_out', null, .7, .75, { ...self, at: 1.5 }); },
  // Up to four at once: the first speaks for them. The servo stays well under "All right.", and the click, as the ledge gets home, answers it.
  faceMend: (S, e) => { if (e.n) return; S.play('servo', e, .28, .6, vast); S.play('plate_in', e, 1.5, .75, { ...vast, at: e.t ?? 2.2, clear: true }); },
  browLift: (S, e) => { S.play('brow', e, 2, 1, miles); S.play('groan', e, .35, .85, { ...miles, at: .1 }); S.jolt(.8); },
  // The way on, opening far above, and the same iron again if RIG is still down there: up here. Both have to carry fifty metres.
  browCall: (S, e) => { S.play('brow_knock', e, 1.9, 1, miles); S.play('debris', e, .7, .9, { ...miles, at: .55 }); S.jolt(.6); },
  // A canister works loose, rattling on its chain for .75 s before it drops.
  canLoose: (S, e) => { S.loose = e.x; S.play('chain', e, 1, 1, vast); },
  // It makes RIG a way to its ear. Each ledge has a note, the opening of the tune the rest of the score is built on,
  // hummed for 1.4 s before the ledge is home and landing when it is. Its slow breathing waits until it's done.
  facePath: (S, e) => { S.calm = Math.max(S.calm, e.t + 3); S.tender = S.clock + (e.t ?? 2.8) + 2; S.play('path_slide', e, .8, 1, { ...vast, clear: true }); S.play('path_note', null, 1, 1, { ...self, at: Math.max(0, (e.t ?? 2.8) - 1.4), pick: Math.min(4, e.n || 0), clear: true, gap: 0 }); },
  facePathHome: () => {},   // its note has just landed
  // The hand claps over the eye, two fingers part to look, and they shut again.
  faceCover: (S, e) => { S.play('hand_slam', e, .55, .8, vast); S.play('splat', e, 1, .55, vast); S.jolt(.25); },
  facePeek: (S, e) => { S.play('peek', e, 1.1, 1, vast); S.jolt(.6); }, faceHide: (S, e) => { S.stop(.12, 'face_ease'); S.stop(.12, 'face_calm'); S.play('knuckle', e, 1, .8, vast); S.play('servo', e, .9, 1.35, { ...vast, cut: .3 }); },
  // The look is over: its guard goes up, and it starts.
  ktBegin: (S, e) => { S.play('cycle', e, 1, .7, wide); S.play('alert', e, .6, .75, { ...wide, at: .06 }); S.jolt(.3); },
  faceHalf: S => S.play('eye_hurt', null, .55, .8, { ...self, at: 2.4 }), faceStill: (S, e) => {
    S.gaze = null; if (!e?.spared) { S.still = true; S.stop(); S.gasp = 1.1; return; }
    // Nobody shot. It lets go by itself: everything sinks away slowly, the hand moves aside and lies down.
    S.still = 'slow'; S.stop(.5); S.play('servo', e, .5, .5, { ...vast, at: .3 }); S.play('creak', e, .6, .6, { ...vast, at: 1.4 }); S.play('footfall', null, .5, .6, { ...self, at: 4.4 });
  },
  // ---- the ending
  // The shot, then nothing: whatever comes after it has to come out of silence.
  endGather: S => { S.play('rail_charge', null, 1, .8, { ...self, cut: .55 }); }, endShot: S => { S.play('rail_fire', null, 1.3, .7, self); S.jolt(.8); }, endHit: S => { S.play('purge_blast', null, 1, .7, self); S.play('boom_l', null, 1.1, .7, self); S.jolt(1.6); }, endWhite: S => { S.stop(.25); },
  endOut: S => { S.play('groan', null, .7, .5, { ...self, pick: 0, at: .3 }); }, endDark: (S, e) => { S.play('eye_shut', null, .7 - .15 * e.n, .7 - .1 * e.n, self); S.play('eye_hurt', null, .25, .5, self); }, endRide: () => {},
  // His heart. Once more; and then once.
  endBeat: (S, e) => { S.play('heartbeat', null, 1.5 - e.n * .35, .72 - e.n * .1, { ...self, gap: 0 }); if (e.last) S.play('groan', null, .6, .42, { ...self, pick: 1, at: .9 }); },
  endKnee: S => { S.play('ping', null, .28, .7, { ...self, at: .4 }); S.play('ping', null, .34, .6, { ...self, at: 1.2 }); S.play('creak', null, .8, .6, { ...self, at: 1.4 }); }, endWide: S => { S.play('gust', null, .35, .6, self); },
  // Far away: no top end, and it comes a second after the picture.
  endLeg: (S, e) => { const g = e.n ? .5 : 1.25; S.play('crash', null, g, e.n ? .62 + .04 * (e.n % 3) : .5, { ...self, gap: 0 }); S.play('boom_l', null, g * .9, e.n ? .7 : .55, { ...self, gap: 0, at: .04 }); if (!e.n) { S.play('sit_groan', null, .9, .7, { ...self, at: .7 }); S.jolt(1.1); } else S.jolt(.5); },
  endPillar: (S, e) => { S.play('hand_slam', null, e.near ? .55 : .35, .6, { ...self, gap: .08 }); S.jolt(.3); },
  endSpire: (S, e) => { S.play('crash', null, .28, .8 + .05 * (e.n % 4), { ...self, gap: .06 }); },
  endHead: S => { S.play('sit_down', null, 1.25, .9, self); S.play('quake', null, 1.1, .7, self); S.play('crash', null, .8, .45, { ...self, gap: 0, at: .25 }); S.jolt(1.8); }, endNose: S => { S.play('boom_l', null, 1.1, .6, self); S.jolt(1); },
  endTail: S => { S.play('sit_down', null, 1.4, .72, self); S.play('boom_l', null, 1.2, .45, self); S.play('debris', null, .9, .5, { ...self, at: .5 }); S.play('debris', null, .7, .42, { ...self, at: 1.6 }); S.jolt(2); }, endHush: S => { S.stop(1.1, 'sit_down'); S.stop(1.1, 'sit_groan'); },   // slowed down like this they'd ring on for another fifteen seconds, under the silence and under his last words
 
  // The dust gets to whoever is watching: wind, and grit in it. In there somebody draws a breath, slowly, before one sees whose it is.
  endDust: S => { S.play('gust', null, .55, .5, self); S.play('gust', null, .45, .4, { ...self, at: 1 }); S.play('debris', null, .3, .6, { ...self, at: .6 }); },
  endEye: S => { S.play('end_inhale', null, .8, 1, self); }, endLast: S => { S.play('eye_shut', null, .6, .5, self); S.play('breath_out', null, .3, .5, { ...self, at: .2 }); }, endMorning: () => {}, endTitle: () => {}, endDone: () => {},
};
// ---- NAUSEA, CHILLS and who lives there.
const church = run => { const F = run?.level?.faces, i = F?.findIndex(f => f.set === 'church') ?? -1; if (i < 0) return null; let x = 21.5; for (let k = 0; k < i; k++) x += F[k].w; return { x, y: F[i].y0 + 46 }; };
const skin = (S, e, g, r = 1) => { const k = e.skin || e.f?.skin; if (k === 'lamp') S.play('tesla', e, g * .5, 1.5 * r, { gap: .1 }); else if (k === 'tub') S.play('tub', e, g * 1.5, r, { gap: .08 }); };
Object.assign(CUES, {
  // The hiccup is the level's drum: the gulp of air a second ahead, then everything jumps.
  // The breath lasts exactly as long as the warning does, with the world holding still under it, so it can be learned by ear.
  hicTell: (S, e) => { S.sink = e.big ? .9 : 1.05; S.play('hiccup_tell', null, (e.big ? 1.3 : 1) * (S.saying && !S.saying.wait && S.saying.t < S.saying.dur ? .3 : 1),   // never over a word
     e.big ? .8 : 1, { ...self, clear: true, ...(e.big && { cut: .88 }) }); },
  // Every other heave is also a swallow. The titan groans on those and not on the others, so the count can be learned with your eyes shut.
  hic: (S, e, run) => { const k = e.power || 1, sw = S.clock - (S.gulping ?? -9) < 2.2, B = church(run); S.sink = 0; S.play('hiccup', null, k, 1, self); if (sw) S.play('groan', null, 1.35, .9, { ...self, pick: 0, at: .05 });
    if (B) S.play('bell', B, .9, 1, { far: 4.5, at: .07 });   // when the clapper hits it, in the picture
    S.play('rattle_all', null, .7 * k, 1, { ...self, at: .06 }); S.play('acid_splash', null, .7 * k, .7, { ...self, at: .16 }); S.jolt(.35); }, hicLeap: [['stomp', .55, 1.25, self], ['jump', .9, 1.15, self], ['leap_air', 1, .9, self]],
  // It starts on the knock, so it stays under it: the loop that travels with it says the rest.
  plunge: S => { S.play('acid_splash', null, 1.2, .62, self); S.play('rattle_all', null, .5, 1, { ...self, at: .05 }); S.play('hull_groan', null, .5, .9, { ...self, at: .3 }); S.jolt(.5); },   // down out of the mouth
  squeezeTell: (S, e) => { S.gulping = S.clock; S.play('squeeze_tell', e, .6, 1, { ...wide, gap: .2 }); }, squeeze: (S, e) => S.play('squeeze', e, e.boss ? 1.3 : .5, e.boss ? .75 : 1, { ...(e.boss ? vast : wide), gap: .2, at: e.boss ? 0 : .22 }), squeezeEnd: [['splat', .8, .6, { ...wide, gap: .1 }], ['gust', .5, .8, { ...wide, gap: .1 }]],
  plop: (S, e) => S.play('acid_splash', e, .35 + .5 * (e.big || 1), 1.25 - .3 * (e.big || 1), { gap: .05 }), acidEat: [['acid_burn', 1, .9, { gap: .08 }], ['acid_splash', .7, .9, { gap: .08 }]],
  // Lodgers: a claw in a tin can.
  // It sounds like what it lives in: a can, a bathtub, a street lamp. The lamp goes twice, and the second warning is short.
  rear: (S, e) => S.play('claw_rear', e, 1.1, e.f?.again ? 1.35 : 1, { ...wide, ...(e.f?.again && { cut: .3 }) }), lunge: ['mite_leap', 1, .7], shut: (S, e) => { S.play('can_shut', e, 1, 1, { gap: .06 }); skin(S, e, .3); }, shove: (S, e) => { S.play('can_knock', e, .8, 1, { gap: .05 }); skin(S, e, .16); }, clank: (S, e) => { const v = e.v ?? .5; S.play('nailed', e, .3 + .45 * v, 1.25 - .2 * v, { gap: .06 }); skin(S, e, .25 + .6 * v); },
  kickShell: (S, e) => { S.play('stomp', e, .9, 1.1); skin(S, e, .9); }, cooked: [['acid_burn', .8, 1.1], ['yelp', .7, 1.2]], crackShell: (S, e) => { S.play('dent', e, 1.1, .7); S.play('debris', e, .8, 1.2); S.play('yelp', e, .5, 1.4, { at: .08 }); skin(S, e, 1, .7); }, lodgerDie: (S, e) => { S.play('splat', e, .9, 1.15); if (!e.bare) S.play('debris', e, .6, 1.1); },
  // One of them is only looking at the ferry. Then the ferry looks back.
  gasp: [['breath_in', .55, 2.8, { ...wide, cut: .22 }], ['yelp', .35, 1.75, { ...wide, at: .06 }], ['can_shut', .8, 1.2, { ...wide, at: .1 }]], flee: (S, e) => { S.play('skitter', e, .9, 1.2, wide); for (let i = 0; i < 3; i++) S.play('can_knock', e, .7 - i * .14, 1.15, { ...wide, gap: 0, at: .12 + i * .16 }); },
  // Fish. The boil is the warning.
  boil: (S, e) => { const t = e.t || .55; S.play('boil_up', e, 1, Math.min(1.45, Math.max(.92, .6 / t)), { ...wide, gap: .05 }); if (Math.abs(e.x - (S.run?.p.x ?? e.x)) < 16) S.jolt(.4); },   // the last bubble lands on the leap
  fishUp: ['acid_splash', .7, 1.2, { gap: .05 }], flop: ['splat', .35, 1.7, { gap: .09 }], fishDie: ['splat', .6, 1.5], feast: [['acid_splash', 1, .85], ['maw_crunch', .4, 1.5, { at: .1 }]],
  // ---- the Tenant
  tenPhase: () => {}, tenGone: () => {}, tenDing: (S, e) => S.play('bell', e, .14 + .16 * e.v, 1.35, { gap: .09, cut: .8 }),
  tenStir: ['hull_groan', 1, .8, vast], tenWake: (S, e) => { S.play('foghorn', e, .85, .84, { ...vast, at: .15, cut: 2.2 }); S.play('shell_on', e, 1, .72, vast); S.play('hull_groan', e, 1, .65, { ...vast, at: .25 }); S.play('acid_splash', e, 1, .6, { ...vast, at: .4 }); S.jolt(.6); },
  // Out of its house it's a frightened little thing, and it sounds like one.
  tenSqueak: (S, e) => S.play('ten_call', e, [.45, .6, .5, .55][e.k] ?? .6, [1.08, 1.2, .95, 1.28][e.k] ?? 1.1, vast), tenScurry: (S, e) => { if (!e.back) S.play('ten_call', e, .3, e.hurt ? 1.34 : 1.22, { ...vast, gap: 3 }); }, tenHop: ['ten_step', .9, 1.3, wide], tenLand: ['ten_step', 1, .95, wide], tenKick: ['ten_call', .45, 1.3, { ...vast, at: .25 }],
  tenLift: ['hull_groan', 1, 1.15, vast], // It waits longer the further RIG has to run: a second, higher call .45 s before the fall says when.
  tenSee: (S, e) => { const t = e.t || 1; S.play('gaze_warn', e, .8, .85, vast); S.play('ten_call', e, .9, .85, { ...vast, pick: 1, cut: Math.min(.55, t - .5) }); S.play('ten_call', e, 1.1, 1.22, { ...vast, pick: 0, at: t - .45, cut: .4 }); }, tenDrop: (S, e) => { S.play('hand_slam', e, 1, .72, vast); S.play('shell_on', e, .7, .8, vast); S.jolt(.85); }, tenWave: ['debris', .8, .8, vast],
  tenHorn: ['foghorn', .95, 1.32, { ...vast, cut: .95 }], tenShove: ['hand_whoosh', 1, .7, vast], tenCrash: (S, e) => { S.play('shell_break', e, .85, .82, vast); S.play('hand_slam', e, .8, .8, vast); S.jolt(1); },
  tenReach: ['servo', 1, .8, wide], tenPinch: (S, e) => { S.play('ten_claw', e, .95, 1.05, vast); S.jolt(.4); }, tenBuck: ['hull_groan', 1, 1.35, vast], tenHeave: [['hand_whoosh', 1, 1.1, vast], ['land_hard', .8, .8, vast]],
  tenSnap: (S, e) => { S.stop(.05); S.play('shell_break', e, 1, 1, vast); if (e.shell === 'ferry') S.play('foghorn', e, .7, .6, { ...vast, at: .35, cut: 1.6 }); else if (e.shell === 'tram') S.play('gong', e, .8, .7, { ...vast, at: .3 }); S.hole = 1.6; S.jolt(1); }, tenRoad: (S, e) => { S.play('debris', e, 1.2, .7, { ...vast, at: .25 }); S.play('acid_splash', e, 1.1, .6, { ...vast, at: .6 }); S.play('acid_splash', e, .9, .75, { ...vast, at: .78 }); },
  // The church bell: too small for it, and it can't see.
  tenBell: ['bell', .35, 1.18, vast], tenGong: (S, e) => { S.play('bell', e, 1, 1, vast); S.jolt(.6); }, tenHide: ['bell', .3, 1.18, vast], tenSplash: ['acid_splash', 1.2, .65, vast], tenDon: (S, e) => { S.play('shell_on', e, 1, e.shell === 'light' ? .75 : .95, vast); S.play('acid_splash', e, 1, .7, { ...vast, at: .1 }); S.jolt(.5); },
  // Ding. Ding. Ding. Each a little louder than the last.
  tenDing2: (S, e) => S.play('gong', e, .75 + .15 * (e.n || 0), 1, { ...vast, gap: .05 }), tenLock: ['cycle', .9, .6, vast], tenSting: (S, e) => { S.play('ten_claw', e, 1, .85, vast); S.play('shell_on', e, .5, 1.1, vast); S.jolt(.5); }, tenFree: ['hull_groan', .5, 1.5, vast], tenDrag: ['hand_whoosh', .8, .8, vast],
  // It shoulders RIG aside. It didn't mean to.
  tenBump: [['bulwark_step', .7, 1.25, wide], ['splat', .35, 1.2, wide], ['ten_call', .32, 1.2, { ...wide, at: .05, gap: 1.5 }]],
  tenRumble: [['quake', .8, .8, vast], ['hull_groan', .7, .75, { ...vast, at: .3 }]],
  // The whole bell coming down, not a shot against it.
  tenClonk: (S, e) => { S.play('bell', e, 1.35, .88, { ...vast, cut: 3 }); S.play('gong', e, .3, .5, vast); S.play('nailed', e, .55, .8, vast); S.jolt(.55); },
  tenCouple: (S, e) => { S.play('shell_break', e, .8, 1.2, vast); S.play('plate_pop', e, 1, .8, vast); S.jolt(.8); }, tenSink: [['acid_splash', 1.1, .6, vast], ['hull_groan', .8, .9, vast]],
  // Every light goes out, and the band with them. Then one comes on.
  tenDark: (S, e) => { S.stop(.1); S.play('cycle', e, 1, .45, miles); S.play('hull_groan', e, .7, .6, { ...miles, at: .3 }); S.hole = 2.6; }, tenLamp: [['cycle', 1, .7, miles], ['spinup', .5, .6, miles]],
  // The horn a second before the blow has to cut through any gunfire: everything else steps back for it.
  tenFog: (S, e) => { S.tender = S.clock + (e.first ? 1.4 : .75); S.jolt(.5); S.play('fog', null, e.first ? 1 : .95, e.first ? .86 : 1, { ...self, clear: true, ...(!e.first && { cut: 1.1 }) }); }, tenClaw: (S, e) => { S.play('ten_claw', e, 1, e.wreck ? .9 : 1, vast); if (e.wreck) S.play('shell_on', e, .8, 1.15, vast); S.jolt(.5); }, tenStuck: (S, e) => { S.play('debris', e, 1, 1.1, vast); S.play('splat', e, .3, .8, vast); [[.25, .8, 1.3], [1.15, .9, 1.45], [2.1, 1.1, 1.62]].forEach(([at, g, r]) => S.play('hull_groan', e, g, r, { ...vast, at, cut: .9 })); },   // the roof over RIG's head splinters, and then it's a matter of seconds
 
  tenCrack: (S, e) => { S.play('icicle', e, 1.6, .7, miles); S.play('ten_call', e, .7, 1.1, { ...miles, at: .1 }); S.jolt(.6); }, tenOut: (S, e) => { S.stop(.05); S.play('shell_break', e, 1, .85, miles); S.play('icicle', e, 1.6, .6, { ...miles, at: .05 }); S.play('foghorn', e, .6, .55, { ...miles, at: .3, cut: 1.2 }); S.hole = 4; S.jolt(1); },
  tenSwallow: (S, e) => { S.play('maw_groan', null, .7, .7, self); S.play('gulp', null, 1.2, .62, { ...self, at: 1.95 }); S.jolt(.5); }, tenToll: (S, e) => { S.tender = S.clock + 7; S.play('bell', null, .75, .8, { ...self, clear: true }); }, tenGate: ['door_slam', 1, .7, vast],
  // ---- CHILLS. A tremor you hear coming, teeth first.
  chillTell: ['quake_tell', 1, 1, self], chillShake: (S, e, run) => { if (run?.boss?.k === 'hands' && run.boss.phase === 'arrive') return S.play('quake', null, .3, .85, self); S.play('quake', null, 1, 1, self); S.jolt(.45); },   // under the drumming fingers it stays out of the way
  frostDrop: [['frost', 1, 1, NEAR], ['ice_tell', .7, .9, NEAR]], frostLand: ['icicle', .75, .9, NEAR], frostGrow: [['ice_tick', 1, 1, NEAR], ['frost', .45, 1.25, NEAR]],   // the tick is the moment you can stand on it again
  iceDrop: (S, e) => e.big ? S.play('ice_break', e, .6, 1.25, { ...NEAR, far: 2 }) : S.play('ice_tell', e, .8, 1.15, NEAR),
  // The organ in the crevasse: the tall ones low, the short ones high. Up the scale when it's built, down again as it breaks.
  organ: (S, e) => { if (e.st === 'stand') S.play('path_note', null, .75, .75, { ...self, pick: 0, cut: 7 }); },
  iceBreak: (S, e) => { if (e.pipe !== undefined) { S.play('ice_break', e, .95, 1.15 - .08 * e.pipe, { ...NEAR, far: 2.4 }); return S.play('ice_clink', e, 1, PIPES[e.pipe], { ...NEAR, far: 2.4, pick: 0 }); } S.play(e.big ? 'ice_break' : 'icicle', e, e.big ? 1.1 : .8, e.big ? .9 : 1, { ...NEAR, far: e.big ? 2.4 : 1 }); if (e.big) S.play('icicle', e, .8, .8, { ...NEAR, far: 2, at: .06 }); }, iceLand: (S, e) => { if (e.pipe !== undefined) { S.play('ice_break', e, 1, 1 - .075 * e.pipe, { ...NEAR, far: 2.4 }); S.play('ice_clink', e, 1.1, PIPES[e.pipe], { ...NEAR, far: 2.4, pick: 0 }); S.play('land_hard', e, .5, .7, { ...NEAR, far: 2.4 }); return S.jolt(.25); } if (!e.big) return S.play('icicle', e, .8, 1.05, NEAR); S.play('ice_break', e, 1.2, .72, { ...NEAR, far: 2.4 }); S.play('land_hard', e, .8, .7, { ...NEAR, far: 2.4 }); if (Math.abs(e.x - (S.run?.p.x ?? e.x)) < 22) S.jolt(.3); },
  sheetGo: (S, e) => { S.play('ice_break', e, 1.2, .7, vast); S.play('ice_slide', e, 1, .9, { ...vast, at: .1 }); S.jolt(.5); }, // The rail ends, and so does every sound but the wind (sound.js keeps it that way until it's down). Then all of it at once.
  sheetLeap: S => { S.stop(.05); S.play('icicle', null, .2, .8, { ...self, clear: true }); S.play('aloft', null, 1, 1, { ...self, clear: true }); }, sheetSlam: (S, e) => { S.stop(.05, 'aloft'); S.part(.6); S.hole = .45; S.play('hand_slam', e, .35, 1.3, vast); S.play('ice_break', e, 1.1, .85, vast); S.play('icicle', e, .9, .8, { ...vast, at: .07 }); S.jolt(.5); },
  sheetOn: [['ice_tell', .7, .8, self], ['snow_step', 1.4, .6, self]], sheetTell: ['ice_tell', 1.2, 1.15, { ...vast, side: 4 }],   // something ahead, a good second before it's there
  sheetCut: [['ice_break', .9, 1.15, vast], ['ice_slide', .7, 1.3, vast]], sheetClear: [['icicle', .7, 1.35, self], ['pickup', .3, 1.35, self]],
  sheetTrip: (S, e) => { S.play('ice_break', e, .8, 1.2, vast); S.play('snow_step', e, 2, .55, { ...vast, at: .04 }); if (e.k === 'tooth') S.play('icicle', e, 1, .9, { ...vast, at: .05 }); S.jolt(.3); },
  sheetEnd: (S, e) => { S.stop(.03); S.hole = 1.5; S.play('ice_crash', e, 1.35, 1, vast); S.play('hand_slam', e, .7, .8, vast); S.jolt(1); },   // the band waits for the last piece to land
 
  // It breathes, every two seconds, somewhere in the snow. When it stops, it has seen you.
  whiteBreath: ['white_breath', 2.6, 1, { side: 4, far: 1.7, clear: true }], whiteHush: (S, e) => { S.play('white_hush', e, 1.9, 1, { side: 4, clear: true }); S.sink = e.T || .55; }, whiteLeap: (S, e) => { S.sink = 0; S.play('white_leap', e, 1, 1, { side: 2 }); }, whiteSplat: [['snow_step', 1.4, .8], ['splat', .4, .9]], whiteFound: ['white_found', 1],
  casketChip: ['ice_tell', .5, 1.2, { gap: .07 }], casketCrack: ['ice_tell', 1.1, .75, wide], casketThud: [['ice_break', .6, 1.1], ['land_hard', .7, .9]], casketOpen: [['ice_break', 1, 1.05, wide], ['icicle', .9, .9, { at: .06 }]],
  kiteAim: (S, e) => S.play('kite_hum', e, 1, Math.min(1.5, Math.max(.8, 1.15 / (e.T || 1.1))), wide), kiteRide: ['kite_ride', 1, 1, wide], kiteBoard: ['kite_drum', 1, 1, { gap: 1.2 }], kiteBuck: ['kite_buck', 1, 1, wide], kiteCrash: [['ice_break', .7, 1.2, wide], ['kite_buck', .8, .8, wide], ['yelp', .5, .8, { ...wide, at: .06 }]],
  // It has learned about the boots: it takes hold of them, and throws.
  // It holds RIG by the boot for half a second and has a look (f.grip), and the heave comes with the throw. Without a grip the two are one.
  ktCatch: (S, e) => { S.play('latch', e, 1.4, .8, wide); S.play('nailed', e, .7, .8, wide); if (!e.f?.grip) S.play('dash', e, .9, .8, { ...wide, at: .08 }); S.jolt(.4); },
  ktThrow: (S, e) => { S.play('dash', e, 1, .76, wide); S.play('hand_whoosh', e, .5, 1.5, wide); S.jolt(.2); },
  ktFree: (S, e) => { S.play('latch', e, .8, 1.2, wide); S.play('spin_jump', e, 1, 1.05, self); }, ktSetDown: ['land', .4, .75, self],   // since the vent it puts RIG down, and hardly makes a sound
  // Two of you, one fire. Hardly a sound.
  ktNotice: ['cycle', .3, .75], ktShift: ['scoot', .8], truceAsk: () => {}, ktHonor: ['plate_in', .5, .72], truceKept: () => {}, ktWarned: [['latch', 1.3, .85, wide], ['cycle', .6, .8, { ...wide, at: .05 }]], truceBroken: (S, e) => { S.play('alert', e, 1, .75, wide); S.play('cycle', e, 1, .7, { ...wide, at: .12 }); S.jolt(.4); },
  // ---- BOTH HANDS
  handsNear: [['groan', 1, .75, self], ['breath_out', .8, .65, self]], // Fingers over the far edge, a hand on either side.
  handsPeek: ['hands_peek', 1, 1, { far: 5, gap: 0 }],
  // They slip away, and for a moment there's nothing at all. Then the arms, and the band with them.
  handsHug: (S, e) => { S.stop(.07); S.sink = .75; S.hug = S.clock + .78; S.play('hand_whoosh', null, 1, .56, { ...self, at: .5 }); S.play('hands_scoop', null, .7, .62, { ...self, at: .9 }); }, handsRubTell: [['hands_scoop', .8, .85, miles], ['hand_whoosh', .8, .7, miles]], handsRub: S => S.jolt(.3), handsSpent: ['breath_out', .6, .8, self], handsNotice: ['groan', .9, .7, self],
  // They always hit each other. The clap has the blow; the crash that follows in the same instant has only the ice.
  handsClapTell: (S, e) => { S.play('hand_whoosh', e, .55, .55, miles); S.play('servo', e, .7, .8, vast); S.play('breath_in', null, 1.7, 1.15, { ...self, clear: true, cut: (e.t || 1.1) + .05 }); },   // it draws breath, and the breath stops
  handsClapGo: ['hand_whoosh', 1.1, 1.3, miles], handsClap: (S, e) => { S.clapped = S.clock; S.play('hands_clap', e, 1.1, 1, miles); S.jolt(1); },
  handsCrash: (S, e) => { S.play('turn_clank', e, 1.1, .86, { ...vast, pick: 1 }); if (S.clock - (S.clapped ?? -9) > .1) S.play('hands_clap', e, .75, 1.25, miles); S.play('ice_break', e, 1.3, .7, vast); S.play('icicle', e, 1, .75, { ...vast, at: .08 }); S.play('eye_hurt', e, .5, .8, { ...vast, at: .18 }); S.jolt(.9); },
  // Ploughing snow, and the heap goes into the other palm.
  handsScoopTell: [['hand_whoosh', .9, .65, miles], ['ice_slide', .5, .7, vast]], handsScoop: S => S.jolt(.35), handsDump: (S, e) => { S.play('ice_break', e, 1, .8, vast); S.play('snow_step', e, 2, .55, vast); S.jolt(.5); }, handsUp: ['snow_step', 1.6, .75, self], handsShiver: ['quake', .7, 1, self],
  // Another cell breaks loose from the ice, for a RIG who has nothing left to fire.
  handsSpare: [['ice_tell', .7, 1.2, wide], ['icicle', .8, 1.1, { ...wide, at: .04 }], ['pickup', .35, 1.3, { ...wide, at: .12 }]],
  // The finger has made up its mind: a knuckle cracks, and that's when to step off.
  // Brighter when what it's about to hit is the other hand.
  handsSet: (S, e) => { S.play('latch', e, e.prey ? 1.5 : 1.3, e.prey ? 1.3 : .88, vast); if (e.prey) S.play('icicle', e, .55, 1.5, wide); S.jolt(.12); },
  handsPin: ['hand_whoosh', 1, .8, vast], handsCage: (S, e) => S.play('hands_lace', e, 1, 1, { ...miles, cut: (e.t || 1.2) + .05 }), handsShut: ['hands_lace', .9, 1.2, miles],
  handsBroken: (S, e) => { S.stop(.05); S.play('hands_clap', e, 1, .8, miles); S.play('ice_break', e, 1.2, .6, miles); S.play('hands_clap', null, .22, .55, { ...self, clear: true, at: .03 }); S.hole = 6; S.shut(.6, .36); S.jolt(1); },   // everything stands still, and so does the sound
  // The one time it screams, out of nothing at all. It isn't angry: it hurts, and it's cold, and it can't do it any more.
  handsRoar: (S, e) => { S.gap = null; S.tender = S.clock + 2.6; S.play('cry', null, 1.15, 1, { ...self, clear: true }); [[.12, .8, .7], [.38, .55, .85], [.7, .4, 1]].forEach(([at, g, q]) => S.play('icicle', null, g, q, { ...self, at, clear: true })); S.jolt(1); },
  // Struck, but not finished: smaller than the crash, and a little higher each time.
  handsKnock: (S, e) => { const k = Math.min(3, e.n || 0); S.play('turn_clank', e, .75, 1.2 + .08 * k, { ...vast, pick: 1 }); S.play('hands_clap', e, .45, 1.35 + .06 * k, vast); S.play('ice_tell', e, 1.1, .8 + .06 * k, vast); S.play('eye_hurt', e, .28, 1 + .05 * k, { ...vast, at: .1 }); S.jolt(.35); },
  // And then it's only cold, and tired. RIG is lifted past the jaw, and there's nothing to hear but its breath and the wind.
  handsCatch: (S, e) => { S.play('ice_break', e, 1.1, .85, vast); S.play('strain', e, .7, 1.1, { ...vast, at: .12 }); },   // caught in each other by mistake, on top of handsKnock
  handsGroan: (S, e) => { S.play('strain', e, 1, .8, { ...vast, cut: .75 }); S.play('ice_tell', e, .8, .8, vast); }, handsGive: (S, e) => { S.stop(.04); S.play('ice_break', e, 1.3, .7, vast); S.play('shear', e, .8, .8, { ...vast, at: .05 }); S.jolt(.6); },   // the deck, before it lets him go and when it does
  handsBrush: (S, e) => { S.play('ice_break', e, .55, .8, { ...vast, gap: .1 }); S.play('snow_step', e, 1.4, .6, vast); }, handsRob: (S, e) => { S.play('ice_slide', e, 1.1, 1.3, wide); S.play('cycle', e, 1, .7, { ...self, at: .05 }); S.jolt(.4); },   // shelves coming off in their way; a cell swept out of his gun
  handsHush: S => { S.tender = S.clock + 26; S.calm = 3.5; S.play('breath_out', null, .5, .66, { ...self, clear: true }); }, handsCup: S => S.play('hands_close', null, 1.1, 1, { ...self, clear: true }), handsLift: S => S.play('groan', null, .4, .55, { ...self, clear: true }), handsOpen: S => S.play('hands_close', null, .9, 1.15, { ...self, clear: true }),
  handsDrop: S => { S.tender = 0; S.play('hand_whoosh', null, .7, .9, self); }, handsSwallow: S => { S.play('gulp', null, 1.3, .6, self); S.play('maw_groan', null, .5, .6, { ...self, at: .1 }); S.jolt(1); },
});
// SHOCK. The leg that breaks is the drum of it: a crack that comes up the body, then nothing, because
// nothing has any weight, then the blow. Behind you it never stops (sound.js holds that).
Object.assign(CUES, {
  legTell: (S, e) => { S.play('quake_tell', null, 1.25, .92, self); S.play('strain', null, .7, .62, { ...self, cut: 1.1 }); S.play('rib_snap', null, .55, .7, { ...self, at: .95 }); },
  legFall: S => { S.sink = 1.05; S.play('aloft', null, 1.15, .82, self); S.play('rip', null, .5, .5, self); },
  legLeap: [['leap_air', 1.1, .9, self], ['gust', .7, .9, self]],
  legBlow: (S, e) => { S.sink = 0; S.play('boom_l', null, 1.2, .62, self); S.play('quake', null, 1.15, .82, self); S.play('footfall', null, 1.1, .62, self); S.play('crash', null, .6, .6, { ...self, at: .08 }); S.play('debris', null, .9, .7, { ...self, at: .3 }); if (e.n % 3 === 1) S.play('groan', null, .8, .72, { ...self, at: .5 }); S.jolt(1); },
  frontGo: [['roar', .8, .6, self], ['rip', .8, .7, self]],
  peel: (S, e) => { S.play('crumble', e, e.soft ? 1.1 : .75, .8, { ...wide, gap: .11 }); S.play(e.f.id % 3 ? 'shear' : 'rip_s', e, .55, .78, { ...wide, gap: .34 }); },
  spireGo: (S, e) => { S.play('shear', e, 1.1, .6, vast); S.play('creak', e, 1.3, .5, vast); S.play('strain', e, .8, .8, { ...vast, cut: 1.1 }); }, spireHit: (S, e) => { S.play('crash', e, 1.1, .75, vast); S.play('door_slam', e, 1, .55, vast); S.play('debris', e, .8, .8, { ...vast, at: .15 }); S.jolt(.5); },
  // His last breath: it gathers, and then it comes, from everywhere.
  breathTell: S => { S.play('groan', null, .8, .6, self); S.play('strain', null, .5, .5, { ...self, cut: 1.2 }); }, breathOut: S => { S.sink = 0; S.play('breath_out', null, 1.5, .62, self); S.play('roar', null, .7, .5, self); S.play('gust', null, 1.1, .7, { ...self, at: .15 }); }, breathEnd: [['groan', .45, .45, self]],
  // The plate: it tears loose, it screams all the way down (sound.js), and past the rim there's nothing under it.
  slabGo: (S, e) => { S.play('shear', e, 1.2, .7, vast); S.play('rip', e, .8, .8, { ...vast, at: .08 }); S.jolt(.5); }, slabTell: ['alert', .5, .7, self], slabCut: [['shear', .9, 1.1, vast], ['crash', .5, 1.1, vast]], slabSlam: (S, e) => { S.play('door_slam', e, 1.2, .6, vast); S.play('crash', e, .9, .8, vast); S.jolt(.5); },
  slabTrip: (S, e) => { S.play('dent', e, 1.2, .8, vast); S.play('land_hard', e, .9, .8, vast); S.jolt(.3); }, slabClear: [['gust', .6, 1.4, self], ['pickup', .3, 1.35, self]], slabBreak: (S, e) => { S.play('rip', e, 1.1, .7, vast); S.play('debris', e, .8, .9, { ...vast, at: .2 }); S.jolt(.4); },
  slabLeap: S => { S.play('spin_jump', null, 1, .8, self); S.play('gust', null, 1, 1.15, self); }, slabRim: S => { S.sink = 1.1; S.play('aloft', null, 1.1, .75, self); }, slabEnd: (S, e) => { S.sink = 0; S.play('crash', e, 1.3, .6, vast); S.play('boom_l', e, 1, .7, vast); S.play('debris', e, .9, .8, { ...vast, at: .2 }); S.jolt(1); },
  // Away from it, or by the heels.
  ramp: S => { S.play('rip', null, .8, 1.1, self); S.play('spin_jump', null, 1, .8, self); S.play('gust', null, 1, 1.1, self); S.jolt(.4); },
  // The last two sounds he ever makes, so everything else holds its breath for them. The first lung wheezes like an accordion somebody sits on. The second only lets go: pfff. n 0: only the soft bottom under it all.
  lungBounce: (S, e) => { S.play('bounce', null, e.last ? .4 : .7, e.last ? .55 : .7, { ...self, clear: true }); if (!e.n) return;
    if (!e.last) { S.hole = 1.2; S.play('lung_wheeze', null, 1, e.n > 1 ? 1.12 : 1, { ...self, clear: true }); } else if (e.n === 1) { S.gasp = 2.3; S.stop(.15, 'lung_wheeze'); S.play('lung_pfff', null, 1.15, 1, { ...self, clear: true, at: .05 }); } },
  leadOn: [['gust', .5, 1.3, self]], leadOff: [['roar', .45, .7, self]],
  caught: (S, e) => { S.play('crash', e, 1, .7, vast); S.play('crumble', e, 1, .7, vast); S.play('debris', e, .8, .8, { ...vast, at: .1 }); S.jolt(.6); },
  tipTell: (S, e, run) => { const five = run.level.id === 'five'; S.play('strain', five ? e : null, .7, five ? .9 : .55, { ...self, cut: five ? 1 : 2 }); },
  lastLeap: S => { S.stop(.1); S.sink = 6; S.play('aloft', null, 1.3, .7, self); S.play('breath_out', null, .6, .7, { ...self, at: .4 }); },
});
// FIVE. Three clicks are the drum of it: they climb, and then what you stand on changes. Nothing else in there may click.
const fall = (e, run) => !!run?.level?.fall;
Object.assign(CUES, {
  clicks: (S, e, run) => { if (!e.n) S.stop(.06, 'five_breath'); S.play('five_click', fall(e, run) ? null : e, 1, (e.down ? [.84, .75, .67] : [1, 1.12, 1.26])[e.n] || 1, { ...(fall(e, run) ? self : vast), gap: 0, clear: true }); },
  swing: (S, e) => { S.play('hand_whoosh', e, .8, .7, vast); S.play('strain', e, .6, .85, { ...vast, cut: .85 }); },
  bite: (S, e) => { S.play('five_bite', e.fall ? null : e, e.fall ? 1.25 : .6, e.fall ? .86 : 1.15, e.fall ? self : vast); if (e.fall) { S.play('boom_l', null, .7, .8, self); S.play('strain', null, .7, 1.1, { ...self, cut: e.n > 2 ? 3 : 1.6, at: .1 }); S.jolt(1); } },
  hookOff: (S, e) => { if (e.f?.big) { S.note(e.f.i, 1.4, 1, true); S.note(e.f.i, 1.2, .5, true); } if (e.let === 'go') return S.play('creak', e, .35, 1.3, wide); S.play('five_click', e, .8, .8, vast); S.play('chain', e, .8, .8, { ...vast, at: .05 }); if (e.f?.big) { S.play('creak', e, 1.2, .5, { ...vast, at: .15 }); S.jolt(.3); } },
  gripOn: (S, e) => S.play('sit_groan', e, .8, 1.2, vast), gripStill: S => S.stop(.25),
  rippleTell: (S, e) => S.play('strain', e, .5, 1.25, { ...vast, cut: .6 }), ripple: (S, e) => { S.play('chain', e, 1.2, .8, vast); S.play('skitter', e, 1, .7, { ...vast, cut: 2.2 }); },
  // Far ahead the arm tears through a ring of the tower: the biggest crash of the fall, but a long way off. A piece of it comes skating over the spines, nearer and nearer, and over his head (sound.js).
  hoopHit: S => { S.play('five_hoop', null, 1.2, 1, { ...self, at: .3 }); S.jolt(.3); }, hoopGo: (S, e) => { S.play('chain', e, .7, 1, vast); if (e.f && !e.off) (S.skates ||= []).push(e.f); },
  // Its hands. One opens, green, and feels along the ring: that's when it can be hurt. Shutting is the jerk that sends the ripple. And one comes down for him.
  hookTell: ['creak', .9, 1.15, vast], hookOpen: (S, e) => { S.play('servo', e, .7, .7, vast); S.play('strain', e, .35, 1.3, { ...vast, cut: .7 }); }, hookShut: (S, e) => { S.play('five_bite', e, e.flinch ? .3 : .6, 1.3, vast); }, hookLast: ['creak', 1.2, .6, vast],
  reachTell: ['strain', .7, 1.05, { ...vast, cut: .95 }], reachDown: (S, e) => { S.play('hand_slam', e, .9, 1.25, vast); S.jolt(.3); }, reachUp: ['servo', .5, .85, vast],
  tipDown: (S, e) => { S.play('hand_slam', e, 1, 1.15, vast); S.play('crust', e, 1, .7, { ...vast, at: .04 }); S.jolt(.4); }, tipUp: (S, e) => S.play('shear', e, .4, .7, vast),
  hookBoot: (S, e) => S.play(e.done ? 'five_click' : 'latch', null, e.done ? .4 : 1, e.done ? .7 : .7, self),
  // The crack. Then nothing weighs anything.
  thrown: S => { S.stop(.03); S.play('rib_snap', null, 1.7, .55, { ...self, clear: true }); S.play('crash', null, .8, .7, { ...self, clear: true, at: .05 }); S.play('rip', null, 1.1, .6, { ...self, clear: true }); S.play('boom_l', null, 1, .6, { ...self, clear: true }); S.jolt(1.2); },
  flung: (S, e) => { if (e?.hoop) { S.play('dent', null, 1.2, .55, self); S.play('turn_clank', null, .5, 1.5, { ...self, pick: 1 }); } S.play('hand_whoosh', null, 1.2, .8, self); S.play('aloft', null, 1, .9, self); }, torn: (S, e) => { S.play('rip_s', null, 1, .7, self); S.play('chain', null, .7, .7, { ...self, at: .1 }); S.play('gust', null, .6, .9, { ...self, at: .1 }); },
  spring: S => { S.play('shear', null, 1.1, .7, self); S.play('leap_air', null, 1, .8, self); S.play('gust', null, 1, 1, self); S.jolt(.4); },
  ding: S => S.play('five_ding', null, 1, 1, self),
  // The last hook. It makes a sign that he can go, twice, and nobody has to notice. Then it's shot, or it lets go of its own accord (hookOff), and
  // while he watches the arm fall there's nothing to hear but what's left of the wind (sound.js, shaft).
  // Whoever never shot at it at all: one finger touches the floor beside him. And in the empty tea place the lamp swings when he looks at it.
  handTouch: (S, e, run) => run?.level.id === 'five' ? S.play('five_nail', e, 1, 1, { ...wide, clear: true }) : S.play('bulwark_step', e, .8, .7, wide), teaLamp: (S, e) => { S.play('creak', e, .3, 1.5, vast); S.play('five_cup', e, .8, 1, { ...vast, at: .35 }); },
  handSign: ['creak', .3, 1.7, wide], liftOff: S => { S.stop(.12, 'five_breath'); S.stop(.12, 'five_wood'); },
  // The one on the rail. What he does has to be heard before it's felt: a hum that climbs for as long as the steel is blue.
  rodSpike: (S, e) => S.play('alert', e, .45, 1.5, wide), rodHum: (S, e) => { S.play('vent_warn', e, .7, 1.4, vast); S.play('gaze_warn', e, .5, 1.3, vast); }, rodBolt: (S, e) => { S.play('tesla', e, 1.2, .7, vast); S.play('crash', e, .45, 1.3, vast); S.jolt(.3); }, rodPolite: ['servo', .25, 1.6, wide],
  // Somebody in the bends who wants his door shut.
  riderGap: ['creak', .5, 1.5, wide], riderOut: ['iris_open', .6, .9, wide], riderShut: (S, e) => { S.play('door_slam', e, .55, 1.5, wide); S.play('jaw_snap', e, .5, 1.2, wide); }, riderDie: ['die_short', .8, .9, wide],
  scrapCoil: ['strain', .3, 1.6, { ...wide, cut: .4 }], scrapLeap: ['mite_leap', .8, .8, wide], scrapTwo: ['crust', .9, 1.2, wide], scrapKick: (S, e) => { S.play('dent', e, .8, 1.2, wide); S.play('doppler', e, .5, 1.3, wide); }, scrapDie: (S, e) => S.play(e.burnt ? 'die_burn' : 'die_part', e, .7, 1.2, wide), scrapOff: ['doppler', .4, .8, vast],
});
// RIG's moves, under either set of names.
Object.assign(CUES, { rigSlide: CUES.slide, rigWall: CUES.wallrun, rigDive: ['dive', 1, 1, self], rigBounce: CUES.stomp, rigLeap: ['leap_air', 1, 1, self], rigMantle: CUES.mantle });
// Killer T. What he does sounds like you, too low and too rough (ktMove, above). These are what isn't you:
// the wall he comes out of, the cords in the voice box, and everything that goes wrong with the ones before him.
Object.assign(CUES, {
  ktBorn: (S, e) => { S.play('splat', e, e.quick ? .5 : 1, .8, wide); if (!e.quick) S.play('rip_s', e, .6, .7, wide); },
  gagTouch: (S, e) => { S.play('ring_warn', e, 1, 1.2, wide); S.play('strain', e, .6, 1.5, { ...wide, cut: .8 }); }, gagSnap: (S, e) => { S.play('ring_slam', e, 1, 1.15, wide); S.jolt(.5); }, gagBite: (S, e) => { S.play('maw_crunch', e, 1, 1.1, wide); S.play('rib_snap', e, .8, 1.2, wide); }, gagReady: ['creak', .4, 1.4],
  ktWith: [['sting_up', .7, .7, self], ['latch', .9, .7, self]], ktLine: ['sting_up', .9, .6, self], ktKnow: (S, e) => S.play('gaze_warn', e, .7, 1.4, wide), ktBump: (S, e) => { S.play(e.glass ? 'ping' : 'land_hard', e, 1, e.glass ? .6 : .8, wide); },
  ktMark: ['ping', .6, .8, { gap: .02 }], ktClap: (S, e) => { S.play('rail_fire', e, .7, 1, wide); S.play('tesla', e, .8, .75, wide); S.jolt(.4); }, ktWind: ['strain', .5, 1.3], ktShove: [['land_hard', .9, 1.1], ['latch', .7, .8]],
  fetch: [['hound_pounce', .8, .9], ['gust', .6, 1.2, self]], ktFlat: [['splat', 1, .8, vast], ['dent', .8, .7, vast]], ktFlail: ['spin_jump', .4, .5, { gap: .12 }], ktPuff: ['breath_out', .5, 1.7, { gap: .1 }], ktMake: [['purge_blast', .6, .7], ['splat', .8, .7]], ktCut: (S, e) => { S.shut(.34, .1); S.play('blow_tail', null, 1, 1, { ...self, at: .1, clear: true }); S.play('spin_jump', e, 2.4, .8, { ...vast, at: .14, cut: .13, clear: true }); },   // the late copy hangs in the air, and so does everything else: only the room still rings from the blow (bare silence sounded like a fault), and one more jump that breaks off
  ktDropped: [['doppler', .8, .9], ['doppler', .3, .62, { at: .35 }]],   // nothing to land on: it only gets longer and thinner
  ktSplat: [['splat', 1, .9], ['land_hard', .9, .7]], ktKick: ['flak', 1, .7, { far: 1.6 }], ktArm: [['rip', .8, 1.2], ['die_part', 1, .9]], ktPlant: ['latch', .8, 1], heave: (S, e) => { if (e.to - e.y > .7) S.play('vent', null, .32, .5, vast); }, scald: (S, e) => { S.play('steam', e, 1, 1.1, wide); S.play('die_burn', e, .7, 1.2, wide); }, ktKnock: (S, e) => { S.play('land_hard', e, 1, .5 + e.n * .05, wide); S.play('rib_snap', e, .4 + e.n * .15, .6, wide); }, ktScar: [['rib_snap', 1, .8], ['shell_break', .7, .9]], ktSit: ['plate_in', .4, .7],
});

// ---- THE MEAL. A mouth as wide as the sea. Every gulp sounds the same, so that after two of them you hear it coming: for a second and a half
// it draws breath, everything goes down, and the lips close. Nothing here bangs: it's soft, and it's in no hurry. (bite_...: loaded in this level only)
Object.assign(CUES, {
  gulp: (S, e, run) => {
    // The last time it still has its question to finish: the mouth moves already, but its breath is only heard behind "off?" (across the word, that was understood 4 to 6 of 10)
    if (e.st === 'draw') S.play('bite_draw', null, run.level.jaw?.asked ? 1 : 1.5, 1, run.level.jaw?.asked ? { ...self, at: .8, cut: .75 } : self);
    else if (e.st === 'open') { if (e.n === 1) S.play('maw_groan', null, .5, .6, { ...self, cut: 1 }); }      // the first time it opens slowly, so that he sees what it is
    else if (e.st === 'slide') { S.play('bite_slide', null, 1.3, 1, self); }
  },
  jawBite: (S, e, run) => { const last = run.level.jaw?.asked; S.play('bite_shut', e, last ? 1.7 : 1.1, last ? .84 : 1, vast); S.jolt(last ? .8 : .4); },      // the last one closes for good: lower, heavier
  spineShiver: (S, e, run) => { if (!run.level.sink) S.play('bite_spines', e, run.level.jaw?.asked ? .3 : .9, 1, { ...vast, gap: .5 }); },      // all of them at once, one sound
  nip: (S, e) => S.play('maw_crunch', e, .8, 1.15, wide), swallowed: ['bite_slide', .8, .8, self], out: ['ebb', .5, 1.25, self],
  // It looks round and sees what has hold of it. And at the end it asks.
  fishLook: ['bite_fish', 1.2, 1, { ...self, pick: 0 }], fishAsk: S => { if (!S.man.voice.bite_3) S.play('bite_fish', null, .8, 1.05, { ...self, pick: 1 }); },      // its own throat is in the recording: it draws breath, then it asks
  // The lice: feet, luggage. No splendour when one is shot, only its suitcase falls open.
  louseHop: ['bite_hop', 1, 1, { ...wide, gap: .05 }], louseSit: ['bite_sit', .9, 1, { ...wide, gap: .06 }], louseLand: ['bite_sit', 1, .8, { ...self, gap: .06 }],
  louseDie: ['bite_case', 1.2, 1, wide],
});

// A level still being built can play anything by name: run.emit('sfx', { n: 'roar', x, y, g, r }).
CUES.sfx = (S, e) => S.play(e.n, e.x === undefined ? null : e, e.g ?? 1, e.r ?? 1, e.x === undefined ? self : { far: e.far || 1 });

// The menus.
export const UI = { move: ['ui_move', 1], go: ['ui_ok', 1], back: ['ui_move', 1, .75], slam: ['card', 1], row: ['ui_move', 1.4, .8], grade: ['card', .8, 1.12], plate: ['plate_in', 1], crust: ['crust', .7] };
