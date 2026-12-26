# Testing and measuring

Four kinds of answer. None replaces another.

| question | who knows | how |
|---|---|---|
| Does it run? | `check.mjs` | 10 to 40 s, before every landing: syntax, events, names the display doesn't know, every gun at every enemy and every wall, every level in the real page. In your copy it leaves out the simulation's tests if nothing of it changed, and says so (`--all`: everything). `smoke.mjs itch` takes under a second in between |
| Does it look right? | your eyes | `shot.mjs`, `film.mjs`, `look.mjs` |
| Did it get harder or easier? | bots | `bot.mjs`, same seeds, before and after |
| Is it clear, fair, fun? | somebody who has never seen it | a playtest |

## Pictures
- `shot.mjs` for one place, `film.mjs out.mp4 itch --seconds 20` for a bot playing, `film.mjs x itch --sheet out.jpg --every 1.5` for the same as one sheet.
- `look.mjs <folder> [names]` gives close-up strips at 30 pictures a second. Wrong movement doesn't show in one picture a second. Before a release somebody looks through them who built none of it: most of what the owner found wrong had been there since the first day, and looking was nobody's job.
- `jumps.mjs <folder> sepsis --at 436,262` lays every picture on the one before it and names the places where something appears, vanishes or skips. `jumps.mjs <folder> end` does it for the end of the game. It found the veil behind the last title, which blinked and nobody had noticed.
- `glass.mjs <folder>` climbs through the levels on an iPad's glass and measures every sign: cut off, too small, under a button, under a thumb. `glass.mjs thumbs` tries with two touch points whether the bosses can be done by hand.
- `lies.mjs <level> --pics <folder>` looks at the finished picture along every floor and lists what looks like floor and carries nobody. Run it after every change to a level's look; what may stay stands in `lies.known.js` with a reason. It doesn't see what lies more than 4 m behind the walk line: for that you need somebody who has never been there. `floors.mjs <level>` is the other half: every end, joint, ladder and moving floor carries, also when something bites. `--prove` takes a floor away and has to notice.
- `bosses.mjs [boss]` lets a bot fight every boss: whatever lies in the picture can be fetched, and when it's dead the way on is in the picture. Run it after every change to an arena. It says where a thing lies, not whether it's fun to get.
- Handy in a script: `HB.view.cam.hold = { view: 8 }` zooms in (17 is normal), `HB.run.addFoe('mite', x, y)` puts an enemy anywhere.
- `covered.mjs tenant` counts how many shots and hits something hides in a boss fight, and shows the worst moments. Run it when something large passes over RIG; the cure is `front: 15` in the boss's view (LIFT in `src/view/draw.js`).
- Compare at the player's zoom. Something that's clear in a close-up can be lost in the game.

## Bots
`node tools/bot.mjs <level> --human average --seeds 8`

| player | what they're good for |
|---|---|
| `--human expert`, `average`, `novice` | difficulty. They react late, aim badly and overlook things, but they know the way |
| `--human clumsy` | where people fall: stands about and misjudges every other jump. How often is a guess, not a measurement |
| `--wander tells` | a boss somebody meets for the first time. If `--human` does well and this one badly, the boss's own hints carried the bot |
| no `--human` | whether something is possible at all. Its wins say nothing about fairness |

What bots can't tell you: that a floor doesn't look like one, that nobody finds the way, that a hint misleads, that it's dull. They know every ledge from the list.

If the player has to do something new to get on, teach it to `bot.mjs`, or every whole-game test stops there.

## Numbers you can trust
- **Same seeds, before and after.** One number alone says nothing.
- **Eight climbs still scatter by a third.** The same switch once gave 30 % fewer hits for one kind of bot and 45 % more for another. Put players together, or run more, before you believe 10 %.
- **Touching `body.js`, `player.js` or `terrain.js`? `node tools/apart.mjs <copy from before>` first, then land.** Same seeds, step by step, and it names the place where the climbs part. A repair for falling through a slope also let the Hand snatch RIG out of his jumps: 51 hits before, 51 after, and it was online. Every place where they part has to be one you meant.
- **Let the bot dawdle, too.** One that sets off at once every time only proves one rhythm. A level of ours passed 10 climbs out of 10; with 0 to 30 seconds of waiting first, 50 out of 488 got stuck at the top for good.
- **Decide first what you'd do with each result.** Start with 24 runs, stop when it's clear.
- **Count the cause, not only the effect.** A rule against shots from outside the picture seemed to cost a few hits. Counting volleys showed that in FEVER it silenced three eyes out of four, though only one volley in ten had come from outside.
- **Don't measure in a folder others are changing.** Take a copy.
- **Say what you didn't measure.**
- A gun gets measured with `guns.mjs` (on a bench) and `range.mjs` (in a person's hands), before and after.
- Frame time: count missed frames in the real loop, on a quiet machine. Timing single frames bunches up at 16.6 ms however light they are.

There's no table of today's numbers here, because it's wrong a day later. This makes them: `node tools/bot.mjs <level> --human average --seeds 8`, and for the whole game `node tools/full.mjs --human average`.

For fairness a boss can tell the bots what a player could already see: `danger()` and `stand()`, see [bosses](bosses.md). Report nothing before its warning starts, or the bot cheats for you.

## People
A newcomer is somebody, usually a fresh agent, who has never seen the game and plays the real page. How to send one, word for word: [newcomers](newcomers.md). Change nothing because of a bot's list alone. Let a person climb there first.

### Marks
Open the game once with `?playtest` (until `?playtest=off`), press N while playing, click on what's wrong and say it. Marks land in `playtests/` next to `titan/` if the page came from `tools/serve.mjs`; on any other address they stay in the browser and Options saves them as a file. From there nothing is sent, not even a question to a server; `ready.mjs` counts it on every release. Whatever breaks in the marks, the game goes on without them.

`node tools/mark.mjs` lists them, `<mark>` says what's under each ring, `--live` relives the moment, `--film` films it, `--with <your copy>` shows it with your change beside it, `--bd` makes a ticket. A mark holds only how that life began and the player's input. So whatever the sim gets from outside goes in through the Run's options before its first step, never later.

## Before you say it's done
`check.mjs` says OK. You've looked at it. You've said what nobody has tried, and it has a ticket.
Touched how files load (`src/core/net.js`, `tools/pack.mjs`), or gave a style sheet a picture? `lost.mjs`, about three minutes: it refuses and cuts off files on purpose, in both browsers, and in the end every one has to be there. `ready.mjs` doesn't run it. It found that one lost file took the name off Safari's title.
`ready.mjs` is the release test, about three minutes, and the lead's business.
