# Testing and measuring

Four kinds of answer. None replaces another.

| question | who knows | how |
|---|---|---|
| Does it run? | `check.mjs` | 10 to 40 s, before every landing: syntax, events, every gun at every enemy and every wall, every level in the real page. `smoke.mjs itch` takes under a second in between |
| Does it look right? | your eyes | `shot.mjs`, `film.mjs`, `look.mjs` |
| Did it get harder or easier? | bots | `bot.mjs`, same seeds, before and after |
| Is it clear, fair, fun? | somebody who has never seen it | a playtest |

## Pictures
- `shot.mjs` for one place, `film.mjs out.mp4 itch --seconds 20` for a bot playing, `film.mjs x itch --sheet out.jpg --every 1.5` for the same as one sheet.
- `look.mjs <folder> [names]` gives close-up strips at 30 pictures a second. Wrong movement doesn't show in one picture a second. Before a release somebody looks through them who built none of it: most of what the owner found wrong had been there since the first day, and looking was nobody's job.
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
- **Decide first what you'd do with each result.** Start with 24 runs, stop when it's clear.
- **Count the cause, not only the effect.** A rule against shots from outside the picture seemed to cost a few hits. Counting volleys showed that in FEVER it silenced three eyes out of four, though only one volley in ten had come from outside.
- **Don't measure in a folder others are changing.** Take a copy.
- **Say what you didn't measure.**
- A gun gets measured with `guns.mjs` (on a bench) and `range.mjs` (in a person's hands), before and after.
- Frame time: count missed frames in the real loop, on a quiet machine. Timing single frames bunches up at 16.6 ms however light they are.

There's no table of today's numbers here, because it's wrong a day later. This makes them: `node tools/bot.mjs <level> --human average --seeds 8`, and for the whole game `node tools/full.mjs --human average`.

For fairness a boss can tell the bots what a player could already see: `danger()` and `stand()`, described in `CODE.md`. Report nothing before its warning starts, or the bot cheats for you.

## People
A newcomer is a fresh agent, or a person, who has never seen the game and plays the real page. Start one scene before the one you care about and let them play on into the next.
- **Tell them nothing**: not what's new, not what worries you. Whoever has been told finds it.
- Every second one should be impatient and play with the words switched off. Careful readers understand what the owner, who runs and shoots, never did.
- Ask for an ordinary report afterwards: what happened, every hit and whether it was fair, where they were lost, best and worst moment, with picture names. Never ask for a diary of what they think before each step, in any wording: a safeguard has stopped a tester over it.
- Change nothing because of a bot's list alone. Let a person climb there first.

### Marks
Open the game once with `?playtest` (until `?playtest=off`), press N while playing, click on what's wrong and say it. Marks land in `playtests/` next to `titan/` if the page came from `tools/serve.mjs`; on any other address they stay in the browser and Options saves them as a file. From there nothing is sent, not even a question to a server; `ready.mjs` counts it on every release. Whatever breaks in the marks, the game goes on without them.

`node tools/mark.mjs` lists them, `<mark>` says what's under each ring, `--live` relives the moment, `--film` films it, `--with <your copy>` shows it with your change beside it, `--bd` makes a ticket. A mark holds only how that life began and the player's input. So whatever the sim gets from outside goes in through the Run's options before its first step, never later.

## Before you say it's done
`check.mjs` says OK. You've looked at it. You've said what nobody has tried, and it has a ticket.
`ready.mjs` is the release test, about three minutes, and the lead's business.
