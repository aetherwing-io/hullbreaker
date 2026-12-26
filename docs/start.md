# Start here

No build step, no dependencies to install for playing: plain ES modules, three.js in `vendor/`. Run every command from `titan/`.

## Run it
- `node tools/serve.mjs 9790`, then open `http://127.0.0.1:9790/`. Pick a free port of your own. 8820 is the default and belongs to the owner: they play there while you work. Stop your server when you're done.
- In the address: `?level=fever`, `&at=262,132` (start there), `&cells=RB` (which gun), `&god` (can't die), `&seed=3`. Together they put you anywhere in seconds.
- Without a window, and usually better: `node tools/shot.mjs <your folder>/a.jpg "level=itch&god" "HB.advance(1, {x: 1})" "HB.advance(.5, {x: 1, jump: true})"`. One picture after each script, on one sheet. `HB.run` is the game, `HB.view` the picture, `HB.advance(seconds, input)` plays.
- Playing needs nothing but Node. Tools that open a page also need `playwright-core`; if they don't find it, set `PLAYWRIGHT_CORE` to its folder (`tools/browser.mjs`).

## Where what lives
| folder | what | knows about |
|---|---|---|
| `src/sim/` | the whole game: RIG, enemies, bosses, guns, floors. 120 steps a second, runs in Node | nothing else |
| `src/levels/` | levels as data, bottom to top | the sim |
| `src/view/` | draws a run, three.js | reads the sim, never writes to it |
| `src/ui/`, `src/audio/` | menus, hints, words; sound and voice | read the sim |
| `tools/` | bots, pictures, films, tests | everything |
| `art/`, `sound/` | what ships. `studio/` holds how it was made and never ships | |

Sim and view talk one way: the sim calls out `run.emit('slam', { x, y })`, and whoever draws or plays a sound listens with `when('slam', ...)`. Before you invent an event name, or a property that goes on every enemy, search `src/` for it. Two things under one name have already stopped the whole game.

Units are metres: `x` along the path around the monster's body (it bends in 3D), `y` up, `z` toward the camera. RIG is about 1.7 tall, the screen shows about 30 by 17.

## Change something
1. `node tools/safe.mjs --copy <a new folder outside the repository>` makes your own copy in half a second. Work and look there. One copy is enough: `--update <your copy>` brings in what the others have changed since.
2. Change it. Small, direct, in the style that's there. Comments say why, not what.
3. Look at it, before and after.
4. `node tools/check.mjs` in your copy says OK, in 10 to 40 s. Once before landing, not after every line. If it says COULD NOT RUN, the machine was busy: run it again.
5. `node tools/safe.mjs --for hb-xxx "what the player sees now" <copy>/src/a.js <copy>/src/b.js`, using the `safe.mjs` in the shared folder. It tests your files together with everybody else's newest and puts them in all at once, or not at all.

Never save straight into the shared folder. On one day three such slips stopped everybody, once for eleven minutes.

What `safe.mjs` may answer:
- "changed by somebody else": `--update`, read what it merged, try again.
- CLOSED: a release is being packed. Wait, it takes a few minutes.
- `--landed` says what has come in since the folder was last closed, and `git log -- <file>` who changed what and why. `--back <commit> --for hb-xxx "why"` takes a single landing out again and leaves everything later standing.
- It only says "it runs". Whether it's good is up to `check.mjs` and your eyes.

## Sharing one machine
The owner plays on the computer you work on, so everything heavy goes through the session's queue; the lead's brief says which command. Heavy means bots, films, browsers and `check`, not `safe.mjs`.
- Before a long series, write down which result would change what you do. If none would, don't start it.
- One browser at a time, and close it. A tool that opens a page starts its server with `const { port, srv } = await own();` from `tools/own.mjs`: two tools on one port quietly show each other's game.
- Keep turns short. Messages only reach you when your turn ends; on one day half of them lay unread for 25 minutes or more.

## When something stops you
- A command is refused: don't work around it, tell the lead.
- A test fails in somebody else's file: tell them, wait, run it again.
- Something odd that somebody may have run into before: [mistakes](mistakes.md).
- You aren't sure it's good, or you got something wrong: say so, and give the doubt a ticket. An honest mistake said early has never been a problem here. It happened six times in one day, and each time it saved somebody an hour.

Every landing is a commit of its own, made by `safe.mjs`. All other commits, tags and releases are the lead's.
