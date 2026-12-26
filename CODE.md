# Working on this codebase

Read DESIGN.md first. This is the short version of how the code fits together.

## Loop

- `node tools/smoke.mjs itch` runs 40 s of simulation in well under a second.
- `node tools/shot.mjs out.jpg "level=itch&god" "HB.advance(1,{x:1})" "HB.advance(.5,{x:1,jump:true,fire:true})"`
  runs the real game on the GPU in about 3 s and saves a contact sheet: one picture
  after each script. **Look at your pictures.** That is the test that matters.
  Scripts are JavaScript; `HB.run` is the sim, `HB.view` the view,
  `HB.advance(seconds, input | t => input)` plays. Query options: `level`, `god`,
  `at=x,y` (spawn there), `cells=RB`, `seed`. `HB.view.cam.hold = {view: 8}` zooms in
  (17 is normal). `HB.run.addFoe('mite', x, y)` drops an enemy anywhere.
  Put your pictures in your own scratch folder, never in the repo.
- `node tools/bot.mjs itch --seeds 4 [--skill .7] [--god] [--at x,y] [--v]` plays a level by itself:
  how far it gets, how long it takes, where it's hit and where it dies.
- `node tools/bot.mjs hands --human average --wander [tells] --seeds 10 --cells RA` is somebody who doesn't know the boss: no `stand`, no `danger`, a new ledge every few seconds, and a line per fight (hits, deaths, seconds of the last try). `--wander` ignores every warning, so read it as the worst case; `--wander tells` does dodge what is announced.
  Compare two bosses with the same option and guns, never one number alone: with 10 seeds the average moves by a hit or two by itself. If `--human` does well and `--wander tells` badly, the boss's own hints were carrying the bot.
- `node tools/guns.mjs [RA ...]` is every gun on a bench; `node tools/range.mjs [RA ...]` is the same guns in a person's hands, against things that move. Run both before and after touching a gun.
- `node tools/film.mjs x itch --sheet out.jpg --seconds 24 --every 1.5` shows the bot playing as a
  contact sheet; without `--sheet`, `node tools/film.mjs out.mp4 itch --seconds 20` makes a video.
- Never start long-running servers or leave browsers open.

## Simulation (`src/sim`)

Pure, deterministic, 120 steps a second. No DOM, no three.js, no `Math.random`
or clocks: use `run.rng` and `run.time`. `Run` in `run.js` holds everything:

- `run.p` RIG: `x, y` (feet), `vx, vy, h, on, st` ('ground' 'air' 'cling' 'rungs'
  'hang' 'dash' 'recover' 'down'), `aim`, `hp`.
- `run.T` terrain: `ground(x, y)`, `solid(x, y)`, `ray(x0, y0, x1, y1)`, `floors`, `blocks`.
- `run.foes`, `run.shots` (ours), `run.bolts` (theirs), `run.pickups`, `run.boss`.
- `run.strike(foe, dmg, els, at)`, `run.hurt(n, x, y, why)`, `run.burst(x, y, r, dmg, els)`,
  `run.landing()` (where RIG will come down), `run.sees(x0, y0, x1, y1)`, `run.shake(x, y, power)`.
- `askToken(run, foe)` / `giveToken(foe)` from `director.js`: hold a token to attack.
- `run.emit(type, data)` tells the view and the sound something happened.
- `run.emit('say', { id })`, or `.say(box, id)` in a level, is the titan talking. Always ask for the known line;
  `src/audio/script.js` swaps in what he says the second time, or keeps him quiet. What he remarks on by himself
  (falls, guns, standing about) is in `src/audio/sound.js`, `QUIPS`. Words and word times: `sound/voice/lines.json`. A theme in `sound/manifest.json` is one recording, two (`_lo`, `_hi`), or a band (`shock_1` to `shock_8`): one player for every leg in SHOCK, and `band()` reads off the level who is still playing. FIVE has no recording at all: `five()` plays its five notes one by one, and a hook that lets go takes its note along.
- `x` runs along the path around the body. Nothing sees or shoots round a corner
  (`run.path.bendBetween`). Walking things use `move()` from `body.js`.

Every attack needs a tell the player can read (at least .3 s, longer for bigger
hits), a way to avoid it by moving, and a window to punish it.

RIG's reach: jump 3.6 up, double jump 6.3 up, running gap 7.5, running double 12.3,
dash adds about 4 in any of 8 directions, climbs block sides at 7.4/s. The main
route should never need more than 3.2 up or 6 across on one jump, or 5.5 up with a
double. RIG runs at 10.2/s and is 1.7 tall, .72 wide. The screen shows about 30 x 17.

## View (`src/view`)

Reads the sim, never writes to it.

- `Mesher` (`mesher.js`) builds painted geometry in hull space: x along the path,
  y up, d out toward the camera. Bent by default; `m.at(x, y, d, rz, scale, ry, rx)` places
  a rigid piece. `box plate grid lathe tube hub bolt lamp poly`. Materials: plate,
  plate_dark, guts, deck, trim, bronze, painted, bone, membrane, crust, glow (light),
  dark. Vertex tint and `hue` colour it. Outlines are counter-clockwise from the front.
- `H` in a theme is the `Hull`: `H.batch()` gives a Mesher, `H.add(m)` puts it in the
  world, `H.scute(...)`, `H.used(box)`, `H.cuts(x0, x1, step)`, `H.live.push(fn)`,
  `H.pumps`. Batches are culled as units, so keep each one local (about a screen).
- Small machines: `foes/parts.js` (`mesher`, `shell`, `orb`, `Limb` with foot IK, `gait`,
  `flash`, `resist`). `foes/mite.js` is the worked example. Real 3D bodies, planted feet.
- `view.draw` is immediate-mode light, pushed each frame in hull space:
  `streak, beam, glow, sprite(shape, ...)`. Colours above 1 bloom.
- `view.fx`: `burst, smoke, boom, chunks, ring, flash, light, spark, puff, ember`.
- `when('event', (view, e, run, fx, cam, near) => {})` from `events.js` reacts to events.
- The camera cuts away everything more than 7 m in front of the play plane.

- The beast's mouth is `mouth.js`: `tusk`, `molar`, `flesh`, and `saying(t)`, which opens on every word it speaks. `Mouth` is the low end of the head
  from outside (CHILLS): tusks that swing one by one, a ring that splits in two. `themes/throat.js` builds the inside from the same parts. The Face is what
  it always was. In SEPSIS inside (`sets.mouth`) and outside (`sets.front`) are never shown together: they swap as the camera turns the corner. The plates
  of the head are laid with `H.rng`: whatever is built before `skull()` has to draw as many numbers as before, or the Face changes.

Look: ivory and acid green for the immune system, rust and gunmetal for the titan,
warm lamps, cyan and orange for RIG, magenta only for mutation. Keep glows small
and tight; bloom does the rest. RIG and incoming fire must always read first.
Budget: 60 fps at 2560x1440 on a laptop. Merge geometry, reuse materials, no
per-frame allocation in hot loops, at most a few hundred draw calls.

## How a level ends, and begins
`src/sim/leave.js`. Whoever ends a level sets `run.won = true`. From that step on the player's input does
nothing, and RIG leaves by himself the way `level.exit.how` says: `past` (on, behind something), `door` (turns
his back and walks in), `lift`, `leap` (off an edge into the wind), or `script`: you move him, and set
`run.out.gone = true` once nobody sees him. Without `how` he stops, stands, and takes his pose. The results wait
for `run.out.done`. `run.taken = true` takes the controls away earlier. `level.enter` brings him in on a fresh start
only, never at a checkpoint. A test that wants him standing at the start passes `from: level.start`.
The view reads `run.stay` (where the camera remains), `p.z` (depth) and `p.dim`. On his way out his outline no longer
shows through walls: behind one, he's gone.
`src/ui/save.js` keeps progress by name. Change the order of the levels and somebody is in the middle of it: see `moved()`.
`far` is what's open to him, `here` is where he is. Nobody loses a level he could start.

## A level that comes apart (SHOCK)
`src/levels/shock.js` lays one road from the ear to the tail, piece by piece: `road(length, fall)`, `gap`, `spire` (a gap that a mast falls
across just in time) and `leg` (a wide gap whose own leg breaks when RIG gets there, whatever his speed: `LEG.tell` before, `LEG.fall` without
weight). `L.wake` is how far it has come apart behind him; `chase()` says how fast it comes: at a pace of its own (`PACE`), so speed is distance you
keep. `L.lead` 0..1 and `L.ahead` say whether he's away from it; then a tower with `ramp` jams halfway and throws him (`ramps()`), and the
breath carries further (`L.breath.more`). Whoever is caught is thrown on: for nothing the first time, for armor after that, and once somebody
has died here (`run.flags.shockOnce`) the last armor stays on. The ends of plates are solid (`WALL`), so a missed gap ends at a wall he can
run up, not in front of a picture. A fall sets him down on the far side, the last metres of tail never peel. Three parts have a rule of their own: in the ribs a last breath
(`L.breath`, `lift()`) carries whoever is in the air from one rib to the next, and no further; on the shell a plate (`L.slab`, `slab()`,
`marks()`) takes him down 280 metres, `track(S, x)` is how high it is with its middle at x, and whoever is on it stays on it; at the tip
`last()` waits for his jump, slows the clock for it and throws him if it doesn't come. `push()` tells the bot's planner about all three, so
change them there too. Then `levels/last.js` takes over (`begin(run, true)`). After moving anything, let somebody play it who does nothing at
all, or only runs: they have to get to the end too. `view/themes/back.js` builds every plate as a piece of its own (`piece`, `pose`, `away`),
found again in each frame by its number in `run.T.floors`. Who flees there: `levels/shock.foes.js`.

`run.ending.into = 'shock'` ends the ear: `pass()` in main.js leaves the last picture on the glass until SHOCK has drawn its
first, `ui.through()` counts and keeps the level that's over. `run.flags.trip` holds what each level of this climb came to, for the last card.

The fleeing creatures don't think, they play a part. `f.flees(run, f, dt)` takes the place of a creature's own `step` (`stepFoes`), moves it
and picks from the states its body already draws; the parts are in `sim/foes/flee.js`, one function each. `cast()` makes them harmless:
no touch, `ghost` (he and his shots pass in front), `shy` (no aim assist, no FIRE hint). More fields for the bodies: `f.d` depth, `f.big` size,
`f.up` tilt, `f.gaze` what it looks at instead of RIG, `f.row` nothing under its feet. Places hang on the level's parts, legs and spires, never
on numbers. One at a time: in the stretches of `L.hush` the hound stays out of the picture. The hound alone feels a shot (it yelps), and
nobody can kill it; `run.flags.hound` is 'alive' once it has jumped after him at the end.

## After dying
A retry makes a new run with a new level, but the drawn level stays. So a theme or a boss view
may never keep a floor, a block, a mover or the level itself from the build: read them from
`H.run` in every frame. `tools/again.mjs <level>` compares a retry with a fresh start.

## Known and left alone
- `Mesher.tube` ignores `tint`; `hue` works. Making `tint` work would change the colours of every finished level.

## Releases
`tools/site.mjs` packs what a player needs (`pack.mjs` does the work; `ready.mjs` serves it from memory); a tag `v*` on `main` puts it on hullbreaker.app
(`.github/workflows/deploy.yml`). Every release lives in its own folder, so a page from the
cache never mixes two of them. Keep the code in the style that's here: small, direct, no
dependencies, no build step, comments only where the why isn't obvious.

Before a release: `node tools/ready.mjs` says READY or NOT READY and why, exit code to match, in about three minutes on a quiet
16-core Mac (up to ten cores; longer when others are at work). Run it in an export of the commit, then a file that was never added
shows. `--quick` takes about a minute, for in between; `--only touch,saves` tries single parts. Neither is a release test.
- It tests the pack, not the source: `check.mjs`; three players through the whole game in Node (`full.mjs`, under a minute each: the
  minutes it prints are the player's); every level played to its end in Chrome and in WebKit, each page coming from a save, through the
  results and CLIMB ON, the last one through the ending; title and levels by hand in real time; an iPad and two thumbs; every kind of
  save there ever was; and three rounds through all levels in one page, where the third may not weigh more than the second (if it does,
  it looks for the lines that made what stays).
- Once a level is won, nobody steers RIG: the end of each climb is lived again with nobody at the controls, with everything held and with
  keys hammered, and he has to be in the same place at every step, and get out (`tools/won.mjs`, or `full.mjs --won`). And whoever goes on
  hitting jump when the results or the menu after the film come up must not start anything.
- `tools/fast.mjs` plays the page about ten times as fast: its own loop, every step and every frame of view, words and sound, only most
  pictures aren't drawn. A twin without picture or sound plays along with the same inputs; if they part ways, something that draws
  writes to the sim. An error, a warning, a missing file, black or a standing picture for seconds, or anything without a place (NaN) is a NO.
- What couldn't be tested says `??` and "could not run", and it isn't READY either (exit code 3 if nothing else was found, 1 for a fault):
  run it again. No part and no run goes on for ever: 9 and 15 minutes at most, then browsers and helpers are killed. `check.mjs` does the same.
- A clock that runs ahead can't show how long the results wait for the titan to finish its line, sounds that crowd each other or come late,
  frames that take too long, or loading on a slow line. For those somebody has to play.
- If the player has to do something new to get on, teach it to `tools/bot.mjs`, or every whole game stops there.
- It can't see how things look, how smoothly they run, a real iPad, or the real server.

## Engine features worth knowing about

- Movers: `mv: { kind: 'sine' | 'lift' | 'piston' | 'wheel', x, y, r, period, phase, dir }` on any
  floor or block. `wheel` rides a circle of radius `r`; author it at the hub.
- `run.T.addBlock({...})` adds a block mid-run and the view draws it. Give a `look` and
  register `BLOCKS[look] = (H, m, block) => {}` (exported by `view/hull.js`) for a custom one.
  Blocks with `hp` can be shot down.
- `run.T.addDriven('floor' | 'block', { x0, y0, x1, y1 })` then `run.T.place(o, x0, y0, x1, y1)` every
  step: terrain a boss moves by hand. RIG rides it. `look: 'none'` leaves drawing to you.
- `face.wind(box, x, y, { breath: true })`: moving air in m/s^2 (gravity is 60).
  `run.air` is what RIG feels now. `level.breathing` sets the breath period.
- `run.tide = { y, v, max }`: something rising from below that burns and bounces RIG.
- `level.view` sets framing height; `run.boss.view` adds to it; `run.boss.focus = { x, y, k }`.
- `run.arenaKill = y` fixes the fall line during a boss.
- `f.lock(x, y0, y1, { el, want })` puts a gate across the way whose lock is a floating cell (sim/lock.js, view/lock.js). `run.lessons`, `run.knowsLock`: what he has learnt already, set from his save by ui.js; both are off for bots.

- A floor with `loose: .55` gives way after that many seconds underfoot and is drawn as a wreck.
  60 or more means it only moves when a boss says so, and it's drawn whole.
- Nothing that looks like floor may lack floor. Bots can't tell you: they read the floors, not the
  picture. After changing how something is drawn, walk it by eye, or have somebody who doesn't know it.
- The camera leans up to a quarter of the turn round the next corner (`PEEK` in `view/camera.js`), so
  a jump round a corner is never blind.
- Railings are placed by rule at corners where nothing is in reach of a double jump (`rails()` in
  `levels/kit.js`). Don't draw them by hand; give the player somewhere to go instead.
- Anything that opens after a boss needs its `gate`, small ledges included. `tools/promises.mjs`
  leaps at the last one a few hundred times.
- `run.beaten` is true while a boss is dying: nothing hurts RIG then. `run.stranded` is true with only
  one cell left, the one the titan is immune to; a new one comes flying after four seconds.

- The title (`ui/attract.js`) is ITCH with nobody at the controls: RIG stands on the ledge at its first corner
  (x 45.6), seen along the hull. That ledge has to stay a floor with open air past it. The titan out in the
  weather is a painting in pieces that walks (`view/strider.js`, cut by `studio/title/pack.py` out of the side view in `studio/beast`); ITCH uses its legs.

## Drawing never changes the game
The same level, seed and inputs always give the same run, in Node and in the browser. View, UI and sound read the sim and never write to it. The one exception is `run.stop = Math.max(run.stop, seconds)`, a freeze-frame on a big hit: the whole sim holds and no input is used up, so nothing after it changes. In `src/sim`, use `run.rng`, never `Math.random` or a clock. Because of this, `tools/film.mjs` shows exactly the run `tools/bot.mjs` reports for the same `--seed`, `--skill`, `--at` and `--god`.

## Bosses tell the bot what a player can see
A boss may export `danger(run, b, x, y, t)` next to `step`: how dangerous the point (x, y) is, t seconds from now (0 to about 1.6), from 0 (safe) to 1 (a hit). Report only what a player can already see: an attack whose tell is showing, a beam and where it is sweeping, a body moving in. Nothing before its tell starts. It must be pure and cheap (called thousands of times a second): no events, no `run.rng`, no writes. The bot then dodges like someone who reads tells, so its win rate says something about fairness.

A level may export the same `level.danger(run, x, y, t)` for hazards that belong to no boss. A boss may also export `stand(run, b)` returning `{ x, y }` (or null): where a sensible player would be right now, to hide, to reach a weak spot or to climb. The bot heads there while the boss lives.

## Tools that open a page
Start the server with `const { port, srv } = await own();` from `tools/own.mjs`, never on a port you
picked yourself: two tools on one port quietly show each other's copy of the game.

## Changing files while others do too
`node tools/safe.mjs --copy <new folder>` makes a copy of your own, `--update <your copy>` brings in what the others have changed since,
`node tools/safe.mjs <files in your copy>` puts yours into the shared folder: only if the game still starts with them in both ways into
the sim, on the title and in every level, all at once, and not over somebody else's change. One copy for each is enough.

## Before you say it's done
Run `node tools/check.mjs` (10 to 30 s; `--times` says what took how long): syntax of every module, that every event says what its listeners read (`tools/names.mjs`: two callers of one name have to send the same things, or the listener has to ask), every gun at every enemy (`tools/hits.mjs`), the sim on every level, that RIG walks up every step and every gun opens every wall, and the real page starting the title and playing every level with its sound on. Node can't see mistakes in drawing code, and one duplicate name in one view file stops the whole game from loading.

## Yardsticks (24 December, evening)
Same seed, same game, so a change that moves these numbers really moved them. Compare
committed versions only (`git archive <commit> . | tar -x -C <folder>`): somebody may be editing.
- **Use `--human expert|average|novice` for difficulty** (reaction time, drifting aim, late thumbs, threats noticed late). The plain bot reads every tell at once, whatever its `--skill`: its wins say something is possible, not that it's fair. Even the human ones know the way and never panic, so expect a person's first run to be harder.
- **Each level, seeds 2001-2020, average / novice, deaths a run**, all 160 climbs finished: ITCH 0 / .1, RASH .8 / 1.3, FEVER .3 / .7, SEPSIS 1.0 / 2.0. FEVER is the soft one, on purpose until people have played it.
- **The whole game**, `tools/full.mjs --human ...`, seeds 41-43: 12 to 14 minutes, 1 or 2 deaths, always finished.
- **Who you kill**, average players, without boss parts and pods: mites and Y-wings 37% (ITCH 37, RASH 36, FEVER 33, SEPSIS 43); they were 67% that morning. Bulwark, mast and platelet each at least 5% on every level.
- **Bosses**, winning fights: the Hand 70-90 s, the Macrophage about 80 s, the Wyrm 80-105 s. Killer T, won within one / two / three tries: average 77 / 94 / 98% (48 duels), novice 55 / 71 / 88% (42 duels; before the mercy for whoever has lost twice). The bots read his recording and know where he'll be: people should find him harder. `run.flags.ktAt = 2` or `3` starts the duel at that part, for pictures.
- **Frame time**: 0.2% of about 9,000 frames missed at 3440x1440 on an M4 Max, in 13 places with every boss among them. Count missed frames in the real loop. Timing single frames with readPixels bunches up at 16.6 ms however light the frame is.
