# Working on this codebase

How to run it, land something and build a level is in `docs/`: [start](docs/start.md), [levels](docs/levels.md), [testing](docs/testing.md).
What the game is and how it should feel is in DESIGN.md. This page is the rest: how the code fits together, until each part has its own page.

## Simulation (`src/sim`)

Pure, deterministic, 120 steps a second. No DOM, no three.js, no `Math.random`
or clocks: use `run.rng` and `run.time`. `Run` in `run.js` holds everything:

- `run.p` RIG: `x, y` (feet), `vx, vy, h, on, st` ('ground' 'air' 'cling' 'rungs'
  'hang' 'dash' 'recover' 'down'), `aim`, `hp`.
- `run.T` terrain: `ground(x, y)`, `solid(x, y)`, `ray(x0, y0, x1, y1)`, `floors`, `blocks`.
- `run.foes`, `run.shots` (ours), `run.bolts` (theirs), `run.pickups`, `run.boss`.
- `run.strike(foe, dmg, els, at)`, `run.hurt(n, x, y, why)`, `run.burst(x, y, r, dmg, els)`,
  `run.landing()` (where RIG will come down), `run.sees(x0, y0, x1, y1)`, `run.shake(x, y, power)`.
- Whoever is put down where he could be seen comes in by a door: `greet(run, foe)` in `foes/enter.js`, called by the
  director for waves and visitors. A script that puts one down in the open by itself calls it too, right after `run.addFoe()`.
- `askToken(run, foe)` / `giveToken(foe)` from `director.js`: hold a token to attack.
- `run.emit(type, data)` tells the view and the sound something happened.
- `run.emit('say', { id })`, or `.say(box, id)` in a level, is the titan talking. Always ask for the known line;
  `src/audio/script.js` swaps in what he says the second time, or keeps him quiet. What he remarks on by himself
  (falls, guns, standing about) is in `src/audio/sound.js`, `QUIPS`. Words and word times: `sound/voice/lines.json`. A theme in `sound/manifest.json` is one recording, two (`_lo`, `_hi`), or a band (`shock_1` to `shock_8`): one player for every leg in SHOCK, and `band()` reads off the level who is still playing. FIVE has no recording at all: `five()` plays its five notes one by one, and a hook that lets go takes its note along.
- `x` runs along the path around the body. Nothing sees or shoots round a corner
  (`run.path.bendBetween`). Walking things use `move()` from `body.js`.

Every attack needs a tell the player can read (at least .3 s, longer for bigger
hits), a way to avoid it by moving, and a window to punish it.

RIG's reach, and how much of it a level may ask for, is in [docs/levels.md](docs/levels.md).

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

RIG is painted, and lit by the place he's in (`view/rig.light.js`): the bright edge round him is the level's key light, on its side
only, and closes round him the smaller he is on the screen. On walls, rungs and bars he's one whole picture out of eight
(`art/sprites/rig_climb`), chosen by how high or how far along he is, so his holds stay put; with the gun out its arm is a piece of its own and turns
to any aim. New moves: pose the dummy in `studio/rig/climb`, have it painted, pack it. Killer T has the old climb and his own outline.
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

- `run.T.addBlock({...})` adds a block mid-run and the view draws it. Give a `look` and
  register `BLOCKS[look] = (H, m, block) => {}` (exported by `view/hull.js`) for a custom one.
  Blocks with `hp` can be shot down.
- `run.T.addDriven('floor' | 'block', { x0, y0, x1, y1 })` then `run.T.place(o, x0, y0, x1, y1)` every
  step: terrain a boss moves by hand. RIG rides it. `look: 'none'` leaves drawing to you.
- `run.boss.view` adds to `level.view`; `run.boss.focus = { x, y, k }` draws the picture there. `run.air` is the wind RIG feels now.
- `run.arenaKill = y` fixes the fall line during a boss.
- `run.beaten` is true while a boss is dying: nothing hurts RIG then. `run.stranded` is true with only
  one cell left, the one the titan is immune to; a new one comes flying after four seconds.

- The title (`ui/attract.js`) is ITCH with nobody at the controls: RIG stands on the ledge at its first corner
  (x 45.6), seen along the hull. That ledge has to stay a floor with open air past it. The titan out in the
  weather is a painting in pieces that walks (`view/strider.js`, cut by `studio/title/pack.py` out of the side view in `studio/beast`); ITCH uses its legs.

## Drawing never changes the game
The same level, seed and inputs always give the same run, in Node and in the browser. View, UI and sound read the sim and never write to it. The one exception is `run.stop = Math.max(run.stop, seconds)`, a freeze-frame on a big hit: the whole sim holds and no input is used up, so nothing after it changes. In `src/sim`, use `run.rng`, never `Math.random` or a clock. Because of this, `tools/film.mjs` shows exactly the run `tools/bot.mjs` reports for the same `--seed`, `--skill`, `--at` and `--god`.

## Bosses tell the bot what a player can see
`run.flags.ktAt = 2` or `3` starts Killer T's duel at that part, for pictures.

A boss may export `danger(run, b, x, y, t)` next to `step`: how dangerous the point (x, y) is, t seconds from now (0 to about 1.6), from 0 (safe) to 1 (a hit). Report only what a player can already see: an attack whose tell is showing, a beam and where it is sweeping, a body moving in. Nothing before its tell starts. It must be pure and cheap (called thousands of times a second): no events, no `run.rng`, no writes. The bot then dodges like someone who reads tells, so its win rate says something about fairness.

A level may export the same `level.danger(run, x, y, t)` for hazards that belong to no boss. A boss may also export `stand(run, b)` returning `{ x, y }` (or null): where a sensible player would be right now, to hide, to reach a weak spot or to climb. The bot heads there while the boss lives.
