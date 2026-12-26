# HULLBREAKER

One marine. One living machine, walking. Six levels straight up, and one down.
It thinks you're an infection.

![HULLBREAKER](art/ui/share.jpg)

## Play

**[hullbreaker.app](https://hullbreaker.app/)**, in any current browser. Turn the sound on.

On your own machine: `npm start`, then open http://127.0.0.1:8820/. There is nothing to install and nothing to build.

| | Mouse and keys | Keys only | Pad |
|---|---|---|---|
| Move, climb | W A S D | arrows | left stick |
| Aim, fire | mouse, left button | aims where you push, X | right stick does both; or X, right trigger |
| Jump, and again in the air | Space | Z | A |
| Dash | Shift | C | B or left trigger |
| Purge | E | V | Y or left bumper |

Purge throws a cell as a bomb that clears the space around you. Hold down and jump to drop
through a ledge. Touch works too. Esc pauses, and CONTROLS in there lists every move.

Five more moves come out of the same few buttons. **Slide:** down while you run. **Long jump:**
dash, then jump, or jump out of a slide. **Wall run:** jump into a wall and keep pushing.
**Dive, heels first:** down and dash in the air; land on an enemy and you bounce, with your
second jump and your dash back. **Catch an edge:** just hold on.

## Five things worth knowing

- **Your gun is two cells.** Pick up a cell and it fuses with the one you hold: four elements, fourteen guns, no menu. Shoot a capsule to change what's inside it before you take it.
- **It learns.** Lean on one element and the titan grows antibodies to it. Purge the dead cell, or pick up another, and for a few seconds you hit twice as hard.
- **You can hang on to almost anything.** Walls, bars, ladders, the fingers of a hand.
- **Every enemy has a soft spot.** A shield beast's is its back. The tall one's is its throat, while it glows.
- **Losing helps.** Every time a boss beats you, you hurt it a little more next time.

## For whoever works on it

- [DESIGN.md](DESIGN.md): what the game is and why. **It gives away the ending**, so play first. [CODE.md](CODE.md): how it's put together, and the rules.
- `node tools/check.mjs`: is it safe to commit? About ten seconds.
- `node tools/full.mjs --seed 1`: a bot plays the whole game, title to ending, no cheats.
- `node tools/bot.mjs rash --seeds 3 --skill .85`: the same for one level.
- `node tools/film.mjs out.mp4 fever --seconds 30`: film what the bot does.
- `node tools/perf.mjs itch --seconds 6`: what a frame costs.
