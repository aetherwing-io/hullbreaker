# A new monster, from idea to level

The titan is the first of several. BRITTLE (a brittle star climbing a cable into space) is the second, THE MEAL (a fish being swallowed by something bigger) the third. Both are on the bench while this is written, so the examples are fresh, the mistakes too.

## 1. Half a page
Before anything runs, one table row. If a column stays empty, the idea isn't there yet.

| Body | Place | Which way you go | Its one rule | You kill it by | New work |
|---|---|---|---|---|---|
| five arms, no head | a cable from a storm into space | round, out, down a falling arm | its arms take turns letting go | taking its arms, one by one | arms that bend and stay walkable |
| one monster in another's mouth | open sea | up, with jaws behind you | the gulp | blowing up the one you're in | glass throat, sliding ground |

- **The ground itself does something no other monster's does.** That's the rule, and there's one.
- **It isn't a man in armor.** No head on shoulders, no arms and legs in pairs. Fill its outline with black: if it reads as a person, or as the last monster, start again.
- **Its own voice.** The horror is played straight, the joke is in the situation. BRITTLE only counts: "Five." "Four."
- **One moment** somebody would tell a friend about. "It threw away its own arm with me on it, and I had to run up it while it fell."
- **The risk**, written down by whoever has the idea. "If the arms move like the Wyrm, it's a snake again."
- What stays for all: the controls, the guns, RIG's reach, the signs, and three or four creatures of its own beside the ones everybody knows.

## 2. A grey room
First one sentence that is the whole level: "You shoot the hands off something that's only holding on, and then it catches you with the ones it has left." Then **the hardest part first**, for BRITTLE running on a body that moves and falls, and at once a stranger. Creatures, boss and fine points come after that.

Floors, the rule, stand-ins for everybody else. No drawing, no new enemies. BRITTLE's was about 150 lines. Every number on paper is a guess until this room has settled it.

**Write down the bar before anybody plays it**, or the result will always look good enough. THE MEAL's: *both newcomers understand the gulp before the second one, and at least one of them knows that shooting the lice makes a difference.* Two rounds with two newcomers each missed it, the third met it. No bot could have found out why:
- **The picture said the opposite of the rule.** The fish slides down one length, and the picture went with it. So on the screen fish and marine stayed where they were and the mouth came up, and three of four described it just like that. Then nothing explains why a jump should save you. Now the picture stays with the sea for a moment and he visibly sinks. Three of the next four had it before the second gulp, one at the second, and nobody described a rising mouth any more. The rule hadn't changed at all, only the camera.
- **Something has to stand still in the picture, or nobody can see what's moving.** The sea had been dipping by 3.4 m with every breath the mouth drew. Now moon, horizon and a striped tide gauge stay where they are.
- The lowest ledge was a trap: 1.8 m of room for a marine of 1.7 m. The tests had only ever started on the broad shelf. **Test from every place he can stand.**
- Where the lice first appeared, no shot could hit them. So the first thing one learnt about them was that shooting does nothing.
- An earlier version paid points for shooting them. Points say "right". Whatever is meant to be the player's own choice gets no points, no hint and no music.

Change few things per round, and those the reports name. If it misses the bar a second time, don't polish it: show the rule another way. What works stays as it is. The ending worked for everybody from the start: the little boat comes up from below with its lamp and catches you, and "I lost" turns into "I'm all right", as one of them put it, without a word and in flat paper shapes. A moment can be judged in grey.

**Nobody paints before people who've never seen it have met the bar.** A scripted climber got to the end of THE MEAL every time. That shows it can be done, not that anybody understands it. Painting hides what's wrong and makes it expensive to change.

Keep what people tell you about without being asked. Be suspicious of everything you have to explain.

## 3. The first screen
It says what the rule is, without a word, within ten seconds, and costs nothing. THE MEAL: at the first gulp the fish slides down one length, past things that stand still, and you with it if you're standing on it. So it takes one length at a time, what's below is lost, and there's no way back. The boat with the lamp, where you began, goes with the third.

- **What has to be learnt can't be walked around.** In BRITTLE two ladders led past the moving arm. Bots took them and never rode it, so the ladders went.
- **What has to be shot hangs where every gun reaches it.** Hooks under his feet were out of the torch's reach.
- The first one of everything is slow, and missing it costs nothing.
- **No riddle that nobody notices as one**, and no kindness without a visible reason. A shot-off hand used to take RIG gently by the boot, and it was read as a bug. Now it only comes when he's just been thrown, and catches him.

## 4. From grey to painted
**First settle what lies beyond every end of the road.** BRITTLE's grey room showed where the floor is, but not where it stops being floor. So the ends got decorated: a curled tail, a tendon across the hole, long pipes, dark arms that went on past the last plate. All of it looked like road. Three strangers fell for it, one died in the first minute, and it had been declared solved three times.

- In the grey room, mark three things: carries, doesn't carry, air. **Only what carries gets the light edge**, and whatever a level says carries (in BRITTLE: red) does so always. Every exception cost somebody a fall.
- `node tools/floors.mjs <level>` checks that floors carry, `node tools/lies.mjs <level>` that nothing else looks as if it did. From the first painted screen on, not at the end: it takes seconds and named 25 places.
- One does the simulation, another the picture. Write down the fields and events between the two before anybody draws, then both can work at the same time.
- Where both need the same shape, it's one function for both (`curl()` in `sim/arm.js`). Two copies drifted apart within half an hour.
- **Look at played film, not only at posed pictures.** Dead hands stood on the road like spikes, and only a bot's fight showed it.
- Count whether a new event happens at all. One hand that should catch RIG looked perfect when posed, and came 0 times out of 12.
- One sheet with the body, and nobody else invents its outline. BRITTLE bends plate by plate, never like a snake.
- Then its creatures ([enemies](enemies.md)), its boss ([bosses](bosses.md)), its sound, its words. Three lines were left of BRITTLE's many. If a line explains something one has just seen, it goes.

## 5. Into the game
1. `src/levels/<name>.js`, registered in `levels/index.js`, **not in `ORDER`**. So it can be played with `?level=<name>` and every test covers it, but nobody gets into it by accident.
2. Bots through it: they show that it's possible, how long it takes and where they get stuck. Not whether it's good, and a person takes two to three times as long, we think. Nobody has timed one.
3. A newcomer through the whole level ([newcomers](newcomers.md)), then what they found, then another one.
4. Only then `ORDER`. That moves everybody's save: see `moved()` in `ui/save.js`, and the save is never lost.
