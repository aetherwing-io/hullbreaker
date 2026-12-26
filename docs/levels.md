# Levels

A level is data: one file in `src/levels/`, built from walls (faces) from bottom to top. `itch.js` is the one to read first, `kit.js` is the whole vocabulary.

```js
const L = new Level('itch', { title: 'ITCH', theme: 'leg', framed: true, seen: .35, view: 17, ... });
let f = L.face(46, 60);                    // a wall 46 m wide; at its end the way turns 60 degrees
f.ledge(-1, 15, 0, 0, { look: 'plate' })   // floor from x -1 to 15 at height 0
 .ledge(15, 21, 0, 2.6)                    // a ramp
 .point(5, 11).item(16.6, 3.2, 'A').wave([12, -2, 26, 9], [['hound', 29, 3]]);
```

Across, every number belongs to its wall (0 is the left edge). Height counts from the bottom of the level. A positive turn goes round the outside of the body, a negative one is an inside corner. `src/levels/index.js` lists the levels and their `ORDER`.

## What RIG can do
| | up | across |
|---|---|---|
| one jump | 3.6 | 7.5 |
| double jump | 6.3 | 12.3 |
| double jump, then FLAK straight down | 8.4, at best 9.4 | |

A dash adds about 4 in any direction, and he climbs walls that aren't `slick` at 7.4 m/s; he runs 10.2 m/s and is .72 wide. The main way asks for less: 3.2 up or 6 across with one jump, 5.5 up with two. That margin is what makes it feel fair, so don't build to the limit. Slide, long jump, wall run, dive and a gun's kick are never needed to get on. (FLAK's kick is a short cut: 7.2 up works in 78 of 100 tries. After a single jump it brings nothing.)

## The pieces
| call | what | worth knowing |
|---|---|---|
| `ledge(x0, x1, y0, y1, o)` | floor; he jumps up through it, and drops through with down and jump | `loose: .55` gives way after that many seconds underfoot and is drawn as a wreck. From 60 up it only falls when a boss says so, and is drawn whole. `mv: { kind, x, y, r, period, phase }` moves it: `sine`, `lift`, `piston`, or `wheel` (put it at the hub) |
| `block(x0, y0, x1, y1, o)` | solid | `slick`: nobody climbs it. `hp`: can be shot down, and every gun has to manage it (`tools/walls.mjs`) |
| `rungs`, `bar` | ladder, pipe to swing on | |
| `lock(x, y0, y1, { el, want })` | a gate that opens when its cell shows the right sign (`sim/lock.js`) | try to get past it: over, under and with a dash. Off for bots: `run.lessons`, `run.knowsLock`, what this player has learnt already |
| `point(x, y)` | checkpoint | anywhere on its floor counts, and it mends 2 armor, once |
| `item(x, y, el, o)` | floating cell: R, A, S, B or '?' | `heal: 1` is armor. `keep: 1` stays what it is when shot, `come: 1` follows whoever has room and runs past it |
| `wave(box, foes, o)` | enemies, once RIG is inside the box | `wait: .4` later, `asleep: 1` for some. `before: n`: not again once checkpoint n is reached |
| `say(box, id)` | the monster speaks | words are in `sound/voice/lines.json` |
| `wind(box, x, y, o)` | moving air in m/s² (gravity is 60) | `breath: true` follows the lungs, `level.breathing` is their period |
| `prop(k, x, y)` | things that only stand there | |

`gate: 'name'` on a floor keeps it away until a boss is beaten. Everything that opens after a boss needs it, small ledges too, or somebody leaps past the fight; `tools/promises.mjs` tries that a few hundred times. `level.view` is how many metres high the picture is. `run.tide = { y, v, max }` is something rising from below that burns and throws him up.

## Falling and dying
A fall costs one armor and the line reels him back to his last firm footing. It only catches him about 15 m down, a little later if there's a floor to land on, and landing there costs nothing but time. Death starts a new run from the last checkpoint. The drawn level stays, so a theme or a boss's view must never remember a floor, a block, a mover or the level itself from when it was built: read them from `H.run` in every frame. `tools/again.mjs <level>` compares a retry with a fresh start.

## Rules, and why
- **Teach once, safely, before it's used against him.** The first shield bearer sleeps across a gap with its back to you. The first gate shows the sign it wants.
- **What he needs hangs where he runs and where he jumps.** A cell at chest height on a ramp was jumped over by 10 of 24 bots; a head higher it was 2.
- **A cell in his line of fire changes before he gets there.** Use `keep` if it has to be this one.
- **No open end that isn't the way.** Railings come by rule at corners with nothing in reach (`rails()`): don't draw them, give him somewhere to go. Close a deck that ends over a pit.
- **Show what a gate has opened.** Two newcomers opened one and didn't know what for. `.prop('lampsUp', x, y, { to, lock })` hangs lamps along the way on that come on from below to above once the lock is open. Climbing lamps mean "this is the way up" everywhere.
- **After a boss, show the way on**: light it, and let the picture go there for a moment. The camera can't look round a corner, so use an arrow there. (Near one it leans up to a quarter of the turn, so a jump round it is never blind.)
- **Nobody appears out of nothing.** One in four once did, the first crab of the game among them. Now the game sees to it (`sim/foes/settle.js`, `enter.js`):
  - Whoever sleeps (`asleep`), has a `den` or stands on a `post`, and every eye and carrier, is in place before RIG can see it, whatever the wave's box says. `den: 2, yard: 1.2` lets crabs wait as a heap. While his first big guns darken the picture (`run.fusing > 0`), nobody asleep wakes up.
  - Any other crab, hound, platelet, bulwark or mast comes when he enters the box. If he could see the spot, it climbs out from under a plate in the deck or falls in over the top edge, perhaps a few metres beside the number you wrote. A plate needs a deck that holds still: `plate`, `girder`, `rib` or `food`, not one that moves, crumbles or can be shot down.
  - Phages and flyers come in over the top edge, or from the side if there's a roof. The spot you write is only roughly where they start.
  - CHILLS and NAUSEA have a stricter rule of their own: `settle(run)` in the level's step.
- **Enemies only shoot from inside the picture**: `framed: true`. `seen: .35` is how long an eye must have been in view. Without `seen` it waits until he stands still, and quick players are hardly shot at.
- **At most about four in ten are crowd** (crabs and flyers), rarely more than six on screen. Everybody else is a small fight with one question.
- **What you put in, take out elsewhere**, and measure ([testing](testing.md)).

## Before you land it
Walk it in pictures, every wall. Climb it with bots, before and after. `node tools/bot.mjs <level> --human clumsy --falls --seeds 8` lists the ledges where somebody clumsy goes down three times or more. Then somebody who has never seen it.
