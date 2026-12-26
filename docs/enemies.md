# Enemies

They're the monster's immune system, and each one asks the player one question. The crowd (mites, flyers) is at most about four in ten kills on a level; everybody else is a small fight of their own. Who there is and how each one thinks stands in [DESIGN.md](../DESIGN.md), "Enemies".

## A new one
1. `src/sim/foes/<name>.js`: what it does. `mite.js` for something that crawls, `bulwark.js` for something slow with a weak side.
2. Register it in `src/sim/foes/index.js`.
3. `src/view/foes/<name>.js`: its body, `{ make(view, f), update(view, f, o, dt), gone? }`, imported in `view/foes/all.js`. `mite.js` is the worked example there too. Without a view it's drawn as a glow, so you can try the behaviour first.
4. Its sounds in `src/audio/cues.js`.

```js
export const mite = {
  hp: 7, w: .95, h: .7, points: 60, heat: .03, touch: 1,   // touch: armor it costs to run into it
  init(run, f, o) { ... },                                  // o: what the wave gave it
  step(run, f, dt) { ... },                                 // 120 times a second
};
```
`f.x` is its middle, `f.y` its feet, `f.st` its state and `f.stT` how long it has been in it (`to(f, 'wind')` changes both). It falls over the same floors as RIG through `move()` in `sim/body.js`. `run.rng` for chance, never `Math.random`.

## How it comes in: what everybody forgets
A new kind has no entrance until you say which one, and then it stands there from one picture to the next. One list is enough:

| it ... | goes into | and |
|---|---|---|
| lives where you put it (sleeps, sits, waits) | `LIVES` in `foes/settle.js`, or its wave says `asleep`, `den` or `post` | it's there before RIG can see the place |
| walks | `WIDE` and `HOP` in `foes/enter.js` | it must start in the state `'drop'` and leave it on landing. That's how the game knows it has arrived |
| flies or leaps in | `FLIES` in `foes/enter.js` | it starts beyond the edge of the picture |
| is put down in the open by a script | `bring(run, () => run.addFoe(...))` | |

- `init()` runs before it's in its place: no sound, no dust and no first leap there.
- Under the plate its `step()` doesn't run, and it hurts nobody until it has landed. Its body gets squeezed for that, light it draws itself doesn't: ask for `f.lid` first.
- Set `f.on` to the floor it stands on. A checkpoint waits for fights on its own floor and counts by that.

## What it can use
| call | for |
|---|---|
| `askToken(run, f)`, `giveToken(f)` | leave to attack. Never more than a few hold one, so blows come one after the other. Give it back, also when it dies or is interrupted |
| `run.sees(x0, y0, x1, y1)` | is anything in between? |
| `framed(run, x, y)` | is it in the picture? Whoever shoots from afar asks first: nobody is hit by somebody they couldn't have seen |
| `run.landing()` | where RIG will come down |
| `bolt(run, kind, x, y, vx, vy, o)` | a shot |
| `run.emit('name', { x, y, f })` | tell the view and the sound |

## Rules, and why
- **Announce every blow** at least .3 s ahead, longer for a bigger one. Moving gets out of it, and afterwards there's a moment to hit back. Without the third part a fight is only waiting.
- **The first one is harmless.** The first shield bearer sleeps across a gap with its back to you. Nobody has to learn a rule while being hit by it.
- **Its feet are on something.** Bodies are real and three-dimensional, feet planted. A flat picture sliding along gets noticed at once.
- **Ivory and acid green**, and orange only just before it strikes. Green means "immune system", so nothing friendly is green.
- **Every property needs a name nobody uses yet.** Everybody shares `f` and `run`, so search `src/` first. One gun asked every enemy for `f.plate()`, some lizards already carried `f.plate` as an object, and the level crashed with the torch in hand. All the tests had said OK; `tools/hits.mjs` now tries every gun on everybody.
- **No number may turn into NaN.** A stunned flyer's position once did, in every version so far, until the first whole games in a browser found it: neighbours vanished and the music stood still. Before you divide or take a root, ask what happens at zero.

## Try it
`HB.run.addFoe('mite', x, y)` in a `shot.mjs` script puts one down anywhere. Then `node tools/hits.mjs`, a climb with bots before and after ([testing](testing.md)), and close-up strips with `look.mjs`: bots fought the Wyrm for a day while its head pointed backwards.
