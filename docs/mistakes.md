# Mistakes we made once

All of these really happened, most of them on one single day, to people who were being careful. Each comes with what stops it now. If nothing does, that's what it says.

On that day 51 faults were found. Tests found what crashes or leaks, newcomers what's unclear or unfair, the owner what looks wrong when it moves, and there was hardly any overlap. So no single OK means that it's good.

## "It's fixed"
- **Solved three times.** BRITTLE's false floors were declared solved three times in one afternoon, and each time the next stranger fell. The last repair, cables hanging from the torn ends, very likely made the newest trap itself. *Now:* `floors.mjs` and `lies.mjs`, and it's solved when somebody who doesn't know the place has climbed there, not when its builder says so. Look at what the repair put there, too.
- **One complaint repaired, the next one made.** Somebody lost RIG behind the big hands, so his white outline was made stronger. Sixteen hours later the owner said he looked like paper. *Now:* look at a repair in every kind of place, not only where the complaint came from.
- **The test passed, and tested something else.** "11 of 11 ladders" were fine in FEVER. With W held and nothing else, which is what a person does, they dropped him 8 times out of 24. *Now:* a test first does the plainest thing a person would do.
- **Everybody believed it was being tested.** The "whole games" ran in Node, never in a page. The first ones in a real browser found a broken number that had been in every release so far. *Now:* `ready.mjs` plays the packed game in Chrome and WebKit, and says in its header what it can't show. Do the same in your own tool.

## "Somebody must have noticed"
- **Somebody had.** Shots disappearing behind the hands were written down in a report, half answered and forgotten. The owner stumbled over them sixteen hours later. *Now:* a doubt gets a ticket in the same minute. A sentence in a report belongs to nobody.
- **Filmed four times and never seen.** The one shot into the titan's ear was worked out by the game, but never drawn. Its builder knew that it was flying, and so saw it. *Now:* somebody who built none of it looks, with one question: what looks wrong here?
- **Always started at the same spot.** Every test of the ending began at the ear, or in front of the last boss. The first person to walk from one to the other got stuck in between. *Now:* start one scene earlier and play on into the next.

## One thing, two meanings
- **A switch that did more than it said.** `boss.still` was set to hold the camera, and it also takes the controls away: RIG stood dead for 2.4 s in the middle of a duel. *Nothing catches this.* Search for who else reads a property before you set it. For the camera there's `cam.hold`.
- **Two authors, one name.** One event called `slam` came with a speed, the other without, and the whole camera lost its place. *Now:* `names.mjs` for events, `hits.mjs` for what guns read off an enemy. Both run in `check.mjs`.
- **Two copies of one shape.** Picture and floor each had their own formula for a curled arm, and drifted apart within half an hour. *Now:* one function, used by both.
- **Two files that import each other.** It works from one side and stops the whole game from the other. *Now:* `safe.mjs` loads the sim both ways round.

## Taking something away from the player
- **One tap wiped out the ending.** Whoever has been jumping for an hour goes on hitting the space bar. *Now:* it's held, not tapped (`ui/skip.js`). A key somebody is using anyway must never throw anything away.
- **The picture was covered, the game went on.** Two newcomers were hit at the same spot in ITCH, behind the card that darkens the screen for the first big gun. *Now:* nothing can hurt him while the card is up, and he gets half a second to look afterwards. The same goes for anything else that covers the picture.
- **The clock counted the film.** SEPSIS added a minute of film to the player's time and spoiled the grade. *Now:* only what's played counts.
- **The new order would have eaten a level.** With the levels rearranged, old saves would have lost NAUSEA. Somebody tried it with old saves before the switch, so nobody ever did. *Now:* `ready.mjs` opens saves of every older kind.

## Waiting and measuring
- **Waiting for something that never comes.** A tool without a limit stops everybody behind it. *Now:* every wait has an end, and "could not run" is an answer of its own, neither OK nor a fault. Do it the same way.
- **Hunting a fault that was only a busy machine.** "Late frames" on the title cost an hour and four rounds. *Now:* before you look for the cause, repeat it once when it's quiet.
- **Measuring what's easy to measure.** Bots cost the team about 23 hours of waiting in one day and found 4 of the 51 faults. *Now:* no series unless one of its results would change what you do ([testing](testing.md)).
- **The test set-up was the fault.** A player "kept being thrown back" after every death. It was the address they'd been started with. If a report surprises you, look at how it was set up first.

## Working side by side
- **Overwritten.** `bd update --notes` replaces what others have written, and four tickets were empty until somebody got their text back. *Now:* `bd --no-daemon comments add <id> "..."`.
- **Merge markers.** `--update` can leave `<<<<<<<` in a text file, and the landing test only notices it in code. *Nothing catches this yet* (hb-mm5): search for it after every `--update`.

Those that belong to one kind of work are told there: [enemies](enemies.md), [bosses](bosses.md), [levels](levels.md), [guns](guns.md), [view](view.md), [newcomers](newcomers.md), [monsters](monsters.md).

## What nobody finds yet
How it feels at full speed, how it sounds, how it plays on a real tablet. No test, bot or newcomer can tell, only a person can. So say it every time: "nobody has heard this", "nobody has played this at speed".
