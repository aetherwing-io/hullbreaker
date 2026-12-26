# Sending a newcomer

Somebody who has never seen the game finds what bots and builders can't: what's unclear, unfair or dull, and floors that aren't there. Where bots and a newcomer disagreed about a place, the newcomer was right all four times we counted. They have one weak spot: they see a few still pictures a second and hear nothing, so they can't judge movement, sound or speed.

Ask the lead first. One newcomer per question, and always a fresh one.

## Set up, two minutes
1. A frozen copy, or the ground changes under their feet: `node tools/safe.mjs --copy <folder>`.
2. In that copy, in the background: `node tools/player.mjs "level=rash&at=30,9"`. It pauses the game at its start and prints their folder, with `step.sh` and `pics/start.jpg` in it.
3. Look at `start.jpg` yourself. Is that where they should begin? **One scene before what you want to know**, and they play on into the next.

## The brief, word for word
Fill in the brackets, leave the rest alone. It has worked many times.

> You're playtesting a browser action game you've never seen, "Hullbreaker": a small armoured marine climbs and fights a gigantic mechanical monster. You play one stretch [of a level / from its start], and then write an ordinary playtest report. I'm deliberately giving you no hints about what's coming or how to beat it. Please don't read the game's source code, other agents' reports or the project folder: your ignorance is what makes you useful. If your session showed you anything about the project before you began, such as titles of changes, names of files or of other agents, leave it aside and name it at the end of your report.
>
> HOW YOU PLAY. The game is already open and paused in its own Chrome, and time only passes while your steps run. You send steps with `[their folder]/step.sh '<json list of steps>'`:
> `{"down":"d"}` `{"up":"d"}` hold and release a key; `{"tap":"Space","hold":120}` press for that many ms; `{"mouse":[x,y]}` aim (screen 1280 x 720); `{"mdown":true}` `{"mup":true}` hold and release fire; `{"run":400}` let 400 ms pass; `{"film":"a01","n":6,"every":150,"cols":3}` let time pass and take n pictures, joined into one sheet; `{"shot":"b"}` a single picture.
> Pictures land in `[their folder]/pics/`; look at them with the Read tool. Give every sheet a new name. First picture to look at: `pics/start.jpg`.
> Keys: A and D run, W up, S down, Space jumps (again in the air: double jump), Shift dashes, mouse aims, left button fires. S while running slides.
> Example: `step.sh '[{"mouse":[900,300]},{"mdown":true},{"down":"d"},{"film":"a01","n":6,"every":150,"cols":3},{"up":"d"}]'`
> Keep each call to about .5 to 1.5 s of game time in a fight, a little more when nothing's happening. If you die, the game puts you back at a checkpoint: just go on. Play like [somebody impatient who keeps moving and keeps shooting / somebody curious who takes their time and is happy to try something other than shooting]. Use at most about [110] calls. Never start a second browser, and don't stop any process you didn't start. When you're done, send `[{"quit":true}]`. If the tool stops answering, the game shows an error, or you can't find any way on for more than about 20 calls: leave it running and tell me at once.
>
> THE REPORT. Write it to `[their folder]/report.md` and give the same text as your final answer, 60 lines at most, with picture names so that the builders can find each place:
> 1. In three sentences, for a friend: what happened?
> 2. What did the game want from you in each part, and how did it show you? What was unclear or came without warning?
> 3. Every hit and every fall: what caused it, and was it fair?
> 4. Was there a stretch where nothing happened, or too much at once? Roughly how many seconds?
> 5. Were you ever lost, or unsure whether it was over and where to go?
> 6. Best moment and worst moment.
> 7. Anything that looked broken, unfinished or wrong (movement, camera, things passing through each other, labels that promise a key that then does nothing).
> 8. What you can't judge this way, and what you knew beforehand.
>
> [One or two plain questions about what you want to know, asked so that they give nothing away.] Be honest rather than kind: "this was dull" helps more than praise. Say what you saw, and say so where you're guessing.

## Rules, and why
- **Say nothing about what's new or what worries you**, not to them and not in the question. Whoever has been told finds it.
- **Every second one is impatient**, and now and then one plays with the words switched off. The owner runs and shoots, and careful readers understood things the owner never did.
- **Start them from a folder that's no git repository.** Otherwise their session opens with the branch, the last five commit titles and the names of changed files, and one of them wasn't sure whether a word in their report came from there. A helper can't choose its folder, so the lead starts them. The other agents' names stay visible either way, which is why the brief asks what they knew.
- **"Happy to try something other than shooting" gives it away** where that's the very thing you want to know, as with the Face or BRITTLE's cage. There, stop after "takes their time".
- **No diary, in any wording**: no "what do you believe", no "what are you thinking before each step". A safeguard has stopped a player over it. If one stops somebody: stop, don't try again, tell the lead its exact words.
- **What they want shows in what they do.** `guns.txt` in their folder says, with time and place, which half they gave up for which ring and whether they pressed the key for it, what a blow or a thief took, and what they threw. They aren't told. Only "by the key" is a choice; the rest happened to them.
- **Believe the place, check the reason.** One thought they'd been too slow to slide. In truth they stood under a low roof, where sliding is switched off. Play their keys from `log.txt` back before you repair anything.
- **What they find becomes a ticket** with the picture's name, and afterwards somebody new plays the same stretch.
