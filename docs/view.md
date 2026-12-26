# What it looks like

The view reads the game and draws it. It never writes to it: the same seed gives the same game with and without a picture. The one exception is `run.stop = Math.max(run.stop, seconds)`, a short freeze on a big hit.

Painted, not grey boxes: deep teal air, rust-orange armor, near-black metal underneath, warm lamps. Ivory and acid green for the immune system, cyan and orange for RIG, magenta only for mutation. Something enormous is always in the picture, and something human-sized beside it. FEVER is the yardstick; put your place next to it.

## The tools
| | |
|---|---|
| `Mesher` (`mesher.js`) | builds painted geometry: `box plate grid lathe tube hub bolt lamp poly`. x along the path, y up, d toward the camera. `m.at(x, y, d, rz, scale, ry, rx)` places a rigid piece, without it things bend with the wall. Outlines run counter-clockwise from the front |
| materials | plate, plate_dark, guts, deck, trim, bronze, painted, bone, membrane, crust, dark, glow (light). `hue` and `tint` colour them, except that `tube` ignores `tint`: use `hue` |
| `H`, the hull (`hull.js`) | `H.batch()` a Mesher, `H.add(m)` into the world, `H.live.push((run, t, dt, cam) => ...)` every frame, `H.perFace[i]` what belongs to wall i |
| `PROPS.name = (H, m, q) => ...` | something a level places with `.prop('name', x, y, o)`. `BLOCKS.look` the same for solid blocks |
| `foes/parts.js` | for bodies: `shell`, `orb`, `Limb` with feet that stay put, `gait`, `flash` |
| `H.view.draw` | light, pushed anew each frame: `streak beam glow sprite`. Colours above 1 bloom |
| `fx` | `burst smoke boom chunks ring flash light spark` |
| `when('event', (view, e, run, fx, cam) => ...)` | react to something the game calls out |
| `cam.hold = { x, y, k, view }` | lets the picture lean somewhere for a moment. Set it back to null yourself |

The picture is normally 17 m high. Whatever is more than 7 m in front of RIG gets cut away.

## Rules, and why
- **RIG first, then what's coming at him.** Glows small and tight.
- **One sign, one meaning** ([AGENTS.md](../../AGENTS.md), rule 4). A lamp, an arrow or a word means something or it goes. LIFT once stood on the hull as decoration, and two newcomers looked for a lift.
- **Nothing hangs in the air, nothing is cut off flat.** Struts reach a wall, cables end somewhere, pipes go on past the edge of the picture. `moor()` in `hull.js` ties most of it by itself.
- **Nothing that looks like floor lacks floor.** The other way round too.
- **What repeats gets noticed.** Vary with the hull's own dice (`H.rng`), never with `Math.random`, or every start looks different and no picture can be compared. In SEPSIS the Face is laid with the same dice: whatever is built before it has to draw as many numbers as before, or the Face changes.
- **Nothing pops.** What comes or goes does so out of sight, or with a movement.
- **Nothing big flickers.** Whatever covers more than about 2 % of the picture in one piece flashes three times within any second at most (W3C draws the line at 2.8 %, technique G176), and saturated red not even that. Flicker can set off a seizure in people with photosensitive epilepsy. That goes for lightning, explosions, alarms and blinking bosses, and for several of them at once. There's no test for it in `check.mjs`: whoever builds light checks it, frame by frame.

## Five mistakes that come back
1. **Remembering the level.** A retry makes a new run while the picture stays. Whoever kept a floor from when it was built draws it in the old place. Read from `H.run` every frame. Check: `node tools/again.mjs <level>`.
2. **Leaving things behind.** Every shape, texture and skeleton made for one level or one creature has to be thrown out with it (`dispose()`; a body's own shapes say `userData.own`). At one time each level start left 281 shapes in memory. Three new leaks came in on a single day, and two of them stopped a release. Check: `node tools/ready.mjs --only evening`.
3. **Making garbage in every frame.** No new arrays, vectors or colours in `update` and `live`; make them once and reuse them. Merge what doesn't move, reuse materials, a few hundred draw calls at most.
4. **Building it when it's first seen.** A new material in the middle of a fight is a hitch. Let it be drawn once behind the level card.
5. **A value that's no number.** It shows as a black body in a white glow, or the picture is gone. The flash of a hit once painted a mesh that had no normals. Check: `node tools/flashes.mjs`, about 16 s, hits every kind of enemy once.

60 pictures a second at 3440 x 1440 and on a tablet is the limit. Paintings have a half-size copy in `art/*/half`, shown first; repaint one and forget the other, and RIG starts out in pieces (`node tools/halves.mjs`). No big new texture without saying so.

## Look at it
At the player's zoom, beside what it was before, in a bright place and a dark one, and in motion: `node tools/look.mjs <folder> [names]`. Of the 15 things the owner found wrong in one day, 10 were about look and movement, and 9 of those had been there since the first day. Tests find crashes, newcomers find what's unclear. Nobody finds a hand that bends backwards unless somebody looks.
