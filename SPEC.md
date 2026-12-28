# Spec: Ironworks

Draft for your approval, first written 25 December 2026. The main game can be played from start to end in a browser, on desktop and phone: the lake, where you wake under water and learn oxygen; the oasis, where you find your people and learn silicon; the ironworks, where you learn iron and fight; and home to the oasis. It waits for your playtest. The repo is public, and a workflow tests every pull request.

A fresh AI thread needs only this file, `TOOLS.md` and the repo.

## What we're building

A small game that proves one idea: understanding a material is what gives you power over it.

**Out for now:** image generators.

**Decided or reopened, but not built:** new materials, crafting, multiplayer and levels drafted by a generator. The decisions table says how far each has got.

## Decisions

| Decision | Status |
|---|---|
| Runs in the browser, mainly on desktop computers | Agreed 25 December 2026 |
| Phones too: lighter combat, everything else the same | Agreed 25 December 2026 |
| The game is called Ironworks | You chose it 27 December 2026 |
| Iron first, with layers that every material reuses | Agreed |
| Quiz on materials and how they're made, written with AI | Agreed |
| Pixel sprites in a real 3D world | Agreed |
| Built mostly by Claude Code, and every process can be handed to a fresh AI thread | Agreed |
| Use subagents where possible, one task per thread, and the thread says when it's past its best | Agreed |
| You playtest and sign off | Agreed |
| The repo is public, on GitHub | Agreed 26 December 2026 |
| The licence is MITNC-1.0: MIT-style rights for everyone except Anthropic. Source-available, not open source | Agreed 26 December 2026 |
| Hosted on Jidka, your own platform, at ironworks.jidka.org | Agreed 26 December 2026 |
| Jumping and swimming, with numbers in `data/metrics.json` | Built 26 December 2026 as a test room. Waiting for your playtest |
| One key turns the view a quarter turn, in every level | You asked for it 26 December 2026. Built, waiting for your playtest |
| One tilted camera, 30 degrees by default. 45 and 60 are options in the Help menu | Agreed 27 December 2026 |
| Oxygen gives Bubble, Dash and Slow fall. Silicon gives Root, Dash and Burst | You chose these 27 December 2026. They replace the oxygen and sand abilities in the brief. Built in the element room, waiting for your playtest |
| Bubble also leaves pockets of oxygen, made from water or air. Flames make them burst, which hurts enemies and brings down cracked walls. Plants wilt in them | You asked for it 27 December 2026. Built in the element room, waiting for your playtest. Oxygen feeds a flame but doesn't burn, and plants die because it pushes out carbon dioxide. Study facts on both need sources |
| Fire belongs to the Clinker once its armour has rusted off: it breathes out its own fuel gas, lights it, then steers the flame. The player never gets this power | You chose the Clinker 27 December 2026, over a separate creature. Built in the ironworks fight and the power room, waiting for your playtest. It may appear in other places later: a level turns it on. The gas does nothing until it's lit, and a lit flame bursts oxygen pockets |
| The player has a sword from the start. It never uses alchemy, does nothing to armour, and cuts a hedge in one swing | Agreed 27 December 2026. Built. Under water it does half as much damage unless you have a bubble, which you decided 27 December 2026. A hedge still takes one swing |
| Shape only makes bridges | Agreed 27 December 2026. Built |
| Screen layout: Handheld. A panel holds every button and word, with nothing written over the picture on a phone. Powers can be sorted by element, type, newest, most used or your own order | You picked it 27 December 2026 from mock-ups. Built, waiting for your playtest |
| The main game runs lake, oasis, ironworks and back. The oasis is the hub, and replaces the town in the brief | Drafts approved 27 December 2026. The lake and the oasis are built, waiting for your playtest. Finishing the lake leads straight to the oasis, and the smith there opens the ironworks. Finishing that leads home: the smith hears the gate is open, and you rest by the fire |
| A stranger's three questions decide which people you belong to. The world has many: these three are the main cast. Leaving before the end means none, for good, and nothing warns you | Agreed. Built 27 December 2026, waiting for your playtest. The choice is saved, but doesn't change your strengths yet |
| Each silicon power is needed at the oasis: Root for the wind, Dash for quicksand, Burst for the terrace | Built 27 December 2026. The wind and the quicksand are additions of ours, waiting for your playtest |
| Waking under water never hurts you. Each kind of bad water gives way to one oxygen power | Built 27 December 2026, waiting for your playtest |
| The first breath brings back a short memory of a kind woman. It plays once and can be skipped | You corrected the line about peoples 27 December 2026: there are many, not three. The rest of the script waits for your approval |
| Pressing Start opens a map that shows only the places you know | Drafts approved 27 December 2026. Built, waiting for your playtest. The lake, the oasis and the ironworks can be visited so far |
| Everyone's words go in one shared box. Pausing has three tabs: Game, Map and Powers | Drafts approved 27 December 2026. Built, waiting for your playtest. The memory, the stranger and the smith use it |
| Progress is kept in the player's browser, and carries between places. The game asks the browser not to clear it, and the title says so when a browser refuses to save | You asked for it 27 December 2026. Built. It doesn't follow a player to another browser or device |
| An inventory: how much of each material you carry. One total, in `data/metrics.json`, is shared by them all | You asked for it, and chose one total, on 27 December 2026. Built, waiting for your playtest. Nothing in the game can be collected or spent yet, so it shows nothing until a later milestone fills it. The total of 20 is a guess. Later, a menu will let the player set how it's split between materials |
| Oxygen is learned from water weed, a bubble vent and a rusted anchor. Silicon is learned from sand, lightning glass and sandstone | Drafts approved 27 December 2026. A second reader checked the 18 facts, and you approved them 27 December 2026 |
| Carbon gives Mark, Press and Burn, learned from a graphite vein, a rough diamond and a charred log | You approved the powers and the nine facts 27 December 2026. Built in the carbon room, waiting for your playtest. The numbers, the hollow ground and the enemy's stone cover are ours. Burn's charcoal comes from the power until carried materials can be spent |
| Power buttons light up when they'd do something from where you stand | Agreed 27 December 2026 for the normal game. Built. A later hard mode won't light them: players have to know |
| The three layers and powers below | Proposed. Playable, waiting for your playtest |
| Questions written before release, with no live AI yet | Proposed |
| An original world, with no names or characters from Fullmetal Alchemist | Proposed |
| What comes next | Decided 27 December 2026: new materials first, then crafting once there are six materials. Built for people who want to learn |
| Three new materials: copper, carbon and sodium | Decided 27 December 2026. Built side by side. You approved all 27 facts 27 December 2026, after a second reader checked them against their sources. Each new level uses a fact in play at least once |
| Copper's powers | Decided 27 December 2026: Conduct passes a spark or heat along metal that's already there, so the metal is the path. Wire is something to swing on. The third is Afterglow: when an element hits you, or your sword passes through one, your attacks deal it for a few seconds. Copper can't really do that, so the game doesn't call it a fact |
| Carbon's powers | Decided 27 December 2026: Burn uses carbon, oxygen from Bubble and a spark. Mark leaves a trail you can jump back to, and holds one spot, on solid ground. Press makes one very hard point that cracks stone |
| Sodium's powers | Decided 27 December 2026: Pebble is thrown. It fizzles on dry ground and bursts in water, and Bubble keeps it dry until you pop it, so you choose when. Lamp lights the dark, with a cheap and a better version depending on the phone. Heat transfer is aimed, and needs no metal: you pull heat out of one thing and push it into something colder, such as cooling a hot gate to heat an enemy |
| What the nine powers do | You approved what each does in a fight and what it gets you past, 27 December 2026. Conduct and Heat transfer stay separate: copper conducts heat better in place, while liquid sodium carries it by flowing, as a reactor coolant does |
| Where the new levels are | Decided 27 December 2026: all three open from the oasis at once, in different directions and in any order. Sodium is a cold salt mine underground, copper is a mine or a power plant, and carbon is a volcano. All are roomy. A new level can need a power from another new material. Proposed, so any order still works: only side areas do, and the way to the end never does |
| Enemies in the new levels | Decided 27 December 2026: each has its own, and none are reused. Copper has a lightning bug with copper wings, carbon a fire thrower, and sodium a water sprayer that sets off the sodium around you |
| The fire creature | Decided 27 December 2026: it's the Clinker once its armour has rusted off. Later it also appears in the dungeons drafted by a generator |
| Two powers called Dash | Decided 27 December 2026: keep the name, and show which element each belongs to |
| How powers fit on a phone | Decided 27 December 2026: up to five in the row, plus All. Look again after playing |
| Wrong answers | Decided 27 December 2026: no penalty, and a different question. It already works this way: each fact has two questions, which take turns |
| The places | Decided 27 December 2026: keep the look, the layouts and the puzzles. Each place needs a backdrop that shows what's around it. The lake is wide, with a far shore you can see |
| The roof on the ironworks | Decided 27 December 2026, from pictures: a solid roof that's cut away, with beam ends showing and dimmer light. It's low enough that Burst hurts you |
| Burst indoors | Decided 27 December 2026: not in friendly places such as homes. Allowed in hostile ones where it suits. A low ceiling hurts you |
| Your people | Decided 27 December 2026: only a new game asks again. What they change comes after the new materials |
| Lighting | Decided 27 December 2026: a better-lit toy, not realism. No bloom or blur for now. Surface maps and clearer particles, all made in code. You test each change on your own phone before it's merged, at 30 frames a second. If it's slow, shadows go first, then lights, then the new surfaces, and never the sharpness of words |
| Test rooms | Decided 27 December 2026: one room for everything |
| Engine | Decided 27 December 2026: the web, in JavaScript |
| Carrying things | Decided 27 December 2026: a glove takes Swing's place on the button. It picks up loose pieces first, or draws elements from the ground or wall you're on, up to half of what's there. One total limit, which the player splits between materials in a menu. What doesn't fit stays on the ground. Iron is scarce at first |
| Powers that spend what you carry | Decided 27 December 2026: Block first. The spent piece drops, and going back for it is the cost. Block stacks two high for now, and that part is built. Players will be able to raise the limit later, but how isn't decided. Puzzle walls get built taller than that. Starting a place over keeps what you collected there. Proposed: pieces you've already taken don't come back, so nobody can collect them twice |
| Crafting | Reopened 27 December 2026. Decided 27 December 2026: soap first, then flint and steel, then a sodium battery whose first use is bringing power back to the oasis. Soap comes from the oasis, free for now. Each of its first five uses shows a short scene about what's in it. Tools should combine with each other |
| Multiplayer | Reopened 27 December 2026, and it won't be dropped. Decided 27 December 2026: friends join with a code. Groups under four scale to your level. Encounters for 20 or more come later, are optional, and give everyone every power. Trade is with characters, not players, until co-op with friends is fun |
| Saves on other devices | Waiting until multiplayer is planned. A code is likelier than an account |
| Levels drafted by a generator | Reopened 27 December 2026. Decided 27 December 2026: AI drafts levels, and those that pass the level check go to a private preview you can play before anything is published. A trial comes first: at least 1 in 5 has to pass, and you'd have to enjoy 1 in 10 of those |
| Outside playtesters | Decided 27 December 2026: none until there's online multiplayer and about five levels. Until then nobody can say if the game teaches |

## Blocks that stack

Proposed, for you to judge by playing:

- Each Block adds half a step. Using Block on the same spot goes higher, up to two. Stand on it and you ride up.
- One more on a full stack brings it all down. So do Break and an enemy's charge: a stack falls as one. Flame stops at it, and Burst and Press leave it alone.
- Every Block in a stack counts towards the four that can stand. One too many brings down the oldest stack, but never one you're on. If you're on all the others, the button goes dark.
- A Block can't go up into a roof, or lift an enemy that's already on one.
- Two Blocks and a normal jump reach 2.8 steps, and Burst is only sure of 2.7. So where Block works and the jump is the normal one, a ledge can't be what makes Burst needed.

Waiting for you: start the oasis over after the ironworks, and you keep Block but lose Root, Dash and Burst. Two Blocks then get you up the terrace without Burst. A test named "WAITING FOR THE OWNER'S DECISION" in `tests/stack.test.mjs` records it.

## The loop

1. **Study** an object: strike it, heat it, look closely. Each test reveals one fact.
2. **Prove** it: one question per fact, notes closed. A wrong answer is explained, then you get a different question.
3. **Use** it: passing a layer unlocks its power.

| Layer | Study | Power | In a fight | Exploring |
|---|---|---|---|---|
| What is it? | Ore | Block | Spike under the enemy, or shield that its charge smashes | Step up a ledge, or stack two for a taller one |
| How is it made? | Forge | Shape | Nothing. The sword does the hitting | Bridge a gap |
| How does it fail? | Rusted beam | Break | Strips armour | Crumble a gate |

**In the lake,** the same loop with oxygen, and no enemy:

| Layer | Study | Power | Gets you through |
|---|---|---|---|
| What is it? | Water weed | Bubble | Stale water, which has no oxygen left to breathe |
| How is it made? | Bubble vent | Dash | A current that's faster than you can swim |
| How does it fail? | Rusted anchor | Slow fall | Water that drags you to the bottom |

- It's dark, with a heartbeat, until the first bubble. You can't die: bad water turns you back or carries you back.
- A hedge of weeds teaches the sword before any power is needed.

**In the ironworks,** you arrive with the powers of the lake and the oasis. Old pipes run low over the way to the ledge, so Burst can't skip Block. The level can still be finished with only the sword and iron.

**In the oasis,** the same loop with silicon, and still no enemy:

| Layer | Study | Power | Gets you through |
|---|---|---|---|
| What is it? | Sand | Root | Wind that blows in gusts and throws you back |
| How is it made? | Lightning glass | Dash | Quicksand, which swallows anyone who walks |
| How does it fail? | Sandstone | Burst | A terrace too high to jump |

- You wash up, and a hooded stranger is marked on screen. They ask three questions, each with three answers. The people picked most wins, and the last answer breaks a tie. The people are named only afterwards.
- You can walk between questions. Leaving the stranger's area before the last answer means no people for that game.
- The stranger's questions aren't the study quiz, and share no code with it but the box the words go in.
- From the terrace you see that the sea was one lake in a desert. Then the smith marks the ironworks on your map, and the trail opens.
- Nothing here can hurt you. Wind and quicksand only put you back.

## World and look

- A real 3D scene, drawn with three.js. Blocks, iron shapes, textures and sounds are made in code, with no 3D models.
- Characters are flat pixel cards, drawn by Claude. They cast shadows but don't take light.
- `data/looks.json` holds the colours, light and fog of each kind of place. A level names one with `look`. `src/scenery.js` makes the plants, rocks and other props, which are only for show.
- A memory shows its own small place, described in `data/scenes/`. The pictures can be changed there without touching code.
- Later art needs a style guide first. Record each file's tool, prompt, date and licence.

## Content is data

```text
index.html                 page and title screen
404.html                   what a wrong address shows
package.json               npm start, npm test, npm run playthrough, npm run build
jidka.json                 what the host serves
.github/workflows/         the checks, then the deploy
data/game.json             the name, which level a new game and an old save load, and which test rooms the title screen offers
data/materials/iron.json   facts and questions
data/levels/iron_01.json   the level
data/materials/oxygen.json    learned in the lake
data/materials/silicon.json   learned at the oasis
data/levels/lake.json      the lake, where a new game starts
data/levels/oasis.json     the oasis, where every trip starts and ends
data/scenes/memory.json    the place shown in the memory
data/looks.json            colours, light and fog
data/map.json              the places, where they are, and which one you start at
data/people.json           who can speak, and their pictures
data/levels/speech_room.json     a room for the box everyone's words go in
data/levels/sodium_room.json     a room for the powers that sodium gives
data/levels/movement_room.json   a room for trying jumps, swimming and camera angles
data/levels/power_room.json      a room with every power from the start
data/levels/element_room.json    a room for the oxygen and silicon moves
data/levels/carbon_room.json     a room for Mark, Press and Burn
data/levels/copper_room.json     a room for the copper powers
data/powers.json           power names and instructions
data/metrics.json          speeds, reaches, timings, how much you can carry, and lighter enemy numbers for touch screens
data/sprites.json          pixel art as rows of letters
src/                       rules.js is the game without graphics, render.js draws it, journey.js carries progress between places, and CLAUDE.md lists the rest
tests/                     checks, scripted player, local server
tools/                     the build, the live check, screenshots, blind playtests, sprite drawing
CLAUDE.md                  commands, rules and traps for a new thread
vendor/                    three.js and two fonts
```

- Game code never names a material. `tests/content.test.mjs` splits names in `src/` into words, so `iron_spike`, `IronGate` and `IRON_COST` fail but `Environment` passes.
- Every data file and save has a `schema_version`. Saves from version 1, before there was a map, and version 2, before there was an inventory, are converted. Saves from any other version are ignored.

A material, cut to one fact and question:

```json
{
  "schema_version": 1, "id": "iron", "name": "Iron",
  "layers": [{
    "id": "iron.1", "title": "What it is", "study_object": "ore", "model": "rock", "power": "block",
    "facts": [{
      "id": "iron.1.a", "test": "strike", "observe": "What you see", "text": "The fact",
      "source": "https://example.com/", "source_name": "Example", "approved": false,
      "questions": [{
        "id": "iron.1.a.q1", "prompt": "The question",
        "options": ["Right", "Wrong", "Worse", "Worst"], "answer": 0, "why": "The reason"
      }]}]}]}
```

A real layer has three facts (`strike`, `heat`, `look`, in order) with two questions each. The game shuffles the options. `model` picks how the study object looks: `rock`, `hearth` or `girder`, or `weed`, `vent` or `anchor` under water, or `sand`, `glass` or `stone` in the desert, or `nugget`, `drawbench` or `joint` for copper.

## Quiz and AI

1. Claude drafts a fact sheet. Every fact has a source.
2. You approve the facts.
3. Claude writes questions from approved facts only.
4. A session that didn't write them checks each question against its fact.
5. The tests reject a question without a sourced fact or exactly one right answer. Unapproved facts only show as a to-do.

Iron's questions were drafted before step 2. You approved its 9 facts on 26 December 2026.

Verify at release: Steam asks developers to disclose AI-made content created before release (questions, art), not just live AI.

## Levels

Each level gets a chart row (material, layer, enemy, one new idea), a one-page brief, a layout file, a check, then your playtest before more art. The chart and briefs aren't started. This tiny layout passes the check:

```json
{
  "schema_version": 1, "id": "tiny_01", "title": "A tiny level",
  "material": "iron", "enemy_wakes_on": "break", "low_jump": true,
  "legend": {
    "#": "wall", ".": "floor", "~": "gap", "G": "gate", "X": "exit",
    "P": "player", "E": "enemy", "O": "ore", "F": "forge", "R": "beam"
  },
  "ground": [
    "##############",
    "#PO.F~R....GX#",
    "#....~....EG.#",
    "##############"
  ],
  "height": [
    "33333333333333",
    "30011111111113",
    "30011111111113",
    "33333333333333"
  ],
  "goals": [{ "until": "power:block", "text": "Study the ore.", "mark": [2, 1] }],
  "lines": { "wake": "The enemy is awake." }
}
```

- `height` is in steps, or in parts of a step if `height_unit` is set. An easy jump gets up 1.3 steps, or crosses 2 cells.
- `low_jump` gives a level the lower jump, which can't get up one step. Levels from before there was jumping need it, or Block can be skipped.
- `pit` cells put you back on the last solid ground. `water` cells need `water_level`, in steps, and their height is the bed.
- `stale`, `current` and `undertow` cells are water that only Bubble, Dash and Slow fall get through. `current` in the level is the way it pushes, as `[x, z]`. Its speeds are in `data/metrics.json`.
- `gust` cells blow you along `wind`, as `[x, z]`, and only Root holds. `quicksand` cells swallow anyone who doesn't Dash.
- `hollow` cells are low ground with no way up but Mark. Go down without a mark and you're put back. Make them deeper than Burst's 3 steps, or it gets you out too. `plug` cells are solid stone that only Press splits. `timber` cells are charred logs that only a blaze burns, so they need Burn, Bubble, and a `fire` cell beside them with solid floor to leave the charcoal on, all on the side you come from. One go clears every cell that touches.
- `enemy_cover` set to `true` makes an enemy's armour stone, so Press cracks it and Break doesn't.
- `roofs` are low roofs, each with an `area` as `[column, row, column, row]` and a height `at`, in steps. There's no bursting under one, and you can't come in from above it.
- `rail` cells are floor with metal in it. A rail that touches a `coil` carries a spark, and one that touches a `fire` carries heat.
- A `motor` starts when a spark reaches it, along a rail or on your sword, and opens every `door` it touches. A door with no motor beside it is refused.
- `hooks` are places to hang a wire, each with `at` as `[column, row]` and a `height`, in steps. You land about as far past one as you started in front of it.
- A goal can have `needs`, like a scene. `finale` is the closing panel, shown after the scene marked `finale`. `lit` on a prop lights its fire once that scene has played.
- `brings` lists powers you carry in from another place. `exit_needs` keeps the exit shut until a scene has played. `back_at` is where you start when you come back. `choosing` is the area you have to stay in while your people are decided.
- `dark_until_breath` keeps a level dark until the first bubble. `props` and `people` are only for show.
- `vine` cells are plants that block the way until the sword cuts them or a pocket smothers them. They never need a power. `crack` cells are walls that a burst brings down, and need a `fire` cell beside them.
- `material` can be `null` in a level with nothing to study. The camera's angles, and which one it starts with, are in `data/metrics.json`.
- `powers` lists the powers you have from the start. Nothing in the level has to teach those. The level check knows the sword clears plants, and a pocket clears cracked walls. It ignores the other oxygen and silicon moves, so a level that gives them has to be possible without them. `enemy_armour` set to `false` starts enemies without armour.
- `enemy_wakes_on` is the power whose unlock wakes the enemy. Coming close does too.
- `goals` are hints, in order. `until` takes `power:`, `height:`, `column:` or `used:` plus a value, `bridge`, `enemy`, `gate`, `vine`, `crack`, `plug`, `timber`, `cover` or `exit`, or `open:column,row` for a door. The scripted player follows them, so list every step. `mark` is the column and row the arrow points at. With `close`, a hint shows whenever you're that near its mark, ahead of earlier ones. `past` lists anything else that makes a hint pointless, such as `column:` once you've walked on, or `foe:column,row` once the enemy that started there is beaten: any one of them and it goes.
- `lines` are messages for events such as `wake`, and `try` is the advice after a fall. `end` is what the last screen says.
- `scenes` are talks. `when` is `arrive`, or anything `until` takes. Each line has `text`, and may have `who` and up to three `choices`. `skip` allows skipping. `after` waits that many seconds, and `place` shows a place from `data/scenes/` instead of the level. `needs` holds a scene back until its conditions are true: `in:`, `by:`, `been:`, `seen:`, `done:` (another place you've finished), `chosen`, or any of them after `!` for not. A choice can count towards a people with `counts`. `camera` moves the view for a scene. Each scene plays once, and its `id` starts with the level's.

A level passes if the exit can be reached with easy jumps, every power is needed even with perfect ones, and there's nowhere to get trapped.

## Done when

For tests to confirm:

- [x] Every question traces to an approved, sourced fact and has exactly one right answer. A second reader checked the 9 facts, and you approved them on 26 December 2026.
- [x] Passing a layer unlocks its power, failing doesn't, and progress survives a save and reload.
- [x] The level check passes.
- [x] A scripted player finishes the level, and the log has no errors.
- [x] A made-up second material, added only as data, works with no code change, both in the rules and on screen.
- [x] Every add-on is listed in `TOOLS.md`. The check covers GitHub actions too.
- [x] Every merge produces a build you can play, at https://ironworks.jidka.org.

For you to confirm by playing, all waiting:

- [ ] Iron won you a fight and got you past an obstacle.
- [ ] Someone who hasn't heard the idea finished it without help.
- [ ] You learned something about steel.
- [ ] You want to study another material.

If the last is a no, we fix the loop before adding content.

## Handing off work

Each process (new material, level, asset, bug fix, release) gets:

1. A skill with the steps. None exists yet.
2. An input file, such as a level brief.
3. A script that passes or fails.
4. A pull request with screenshots and test output.
5. A stop rule: if something is missing, say exactly what and stop. Don't guess.

Do each once together, then write the skill. It's handed off when a fresh thread finishes it from the repo alone and CI passes.

You approve facts, art and tools, judge the fun, and merge.

## Known traps

- `index.html` doesn't work from disk. Run `npm start`.
- With no graphics card, the game draws only a few frames a second. Tests step the clock with `game.advance()` and draw only the frames they need.
- Browsers block sound until the first click or key press.
- The claude.ai artifact frame blocks page focus before a click, pop-up dialogs, downloads and outside network calls.
- The scripted player's choices must be steady, or it dithers forever.
- [Cloud project threads](https://code.claude.com/docs/en/claude-projects) read `CLAUDE.md` and skills, but skip hooks and MCP settings. Unbreakable rules belong in CI.

## Saves

- One save holds the whole trip, under `save/game` in the browser's `localStorage`: what you know, the people you chose, and how you left each place. Each test room has its own.
- What you carry (powers, facts, scenes you've seen, and your inventory) goes everywhere. What you built or beat stays where it was.
- `inventory` holds a count for each material's id. A save from before it was added starts with an empty one and loses nothing else. A count that isn't a whole number, is below 0, or isn't for a material in the game is dropped. If the rest add up to more than the total, they're dealt out again, one of each in turn, until it's full. So small amounts are kept whole, and the big ones are cut.
- Starting a place over keeps your whole inventory. Look at this again once a place has something to collect, or players could collect it twice.
- A lesson, a question and a talk are saved halfway, and come back at the same spot with the same answers in the same order.
- The spot you've marked is saved in `mark`, which can be left out. A mark that's damaged, or isn't on solid ground, is dropped. Blocks raised on it don't count against it. Charcoal isn't saved. Timber that had caught comes back burned.
- `blocks` lists the spot of every Block, so a stack of two is the same spot twice. Any that don't fit any more are left out. The limit itself isn't saved.
- Finishing a place keeps it. You can walk round it again.
- A damaged save never stops the game. What can't be read is dropped, and the rest is kept.
- With the game open in two tabs, the one that didn't save last stops saving and says so.

## If we move to Godot

- GDScript on 4.7.2 is proposed for this case only. C# can't be exported to the web in Godot 4.
- The level, material, metrics and power files carry over. So does the scripted player's logic. Edit the level file, never the built scene.
- Web export uses WebGL 2.0 through the Compatibility renderer only, and is single-threaded by default.
- `Sprite3D` needs `shaded` on to take light.
- A fresh clone runs `godot --headless --path . --import` before any other check.
- Godot can [exit with code 0](https://forum.godotengine.org/t/things-that-exit-0-in-godot-4-headless-even-though-they-failed-measured-reproducible/145990) after a script fails to load, so read the log.
- In 4.7.2, [headless clicks don't press buttons](https://ziva.sh/blogs/godot-gut-gdunit4-simulate-input). Those tests need a virtual display.

## Next tasks

One thread each, in order.

1. **Playtest.** Play it and paste the copied run summary. *Done when* the four playtest items above have your answer.
2. **Engine.** Done: the web.
3. **Repo and CI.** The workflow runs `npm test`, the build and the playthrough on every pull request, then deploys `main` to Jidka. `main` is protected by the job called `check`, and the site is live. *Done when* a broken test blocks a merge, and a good merge gives you a build.
4. **Tools and skills.** Finish vetting the held tools and choose the skills set. *Done when* you've said yes or no to each.
5. **Fight and pacing.** Tune `data/metrics.json` from your playtest, on desktop and on a phone. No real phone has run it yet, only a browser pretending to be one. *Done when* you say it feels right and the tests pass.
6. **Second material.** Data only, plus models for its study objects in `src/render.js`. *Done when* you can play it to the end.

**Now:** the main game, in four milestones, described in `briefs/main-game.md`. The owner keeps that file outside the repo. It's newer than this one, and wins where they disagree. In order: the frame (the new look, map, menus and saves that carry between places), the lake, the oasis, then the ironworks and home.

**Next, agreed with the owner on 27 December 2026.** Steps 1 and 2 are done, and the owner has played step 2. Step 3 is part of the frame. All four are built and waiting to be played. What comes after isn't planned yet.

1. **Mock-ups** of the whole screen, in this order: phone upright in a fight, phone sideways, desktop, choosing between many powers, then the Help and powers screen.
2. **Hands apart from alchemy**, built to the layout the owner picked:
   - The player has a sword from the start. Swinging it is its own action, needs no powers and never uses alchemy.
   - It hurts enemies but does nothing to armour, so Break is still needed.
   - One swing cuts a hedge (`vine` cells). Pockets still smother them, and can do it from further off.
   - Shape only makes bridges. Done.
   - Leave room for an item button, but don't build items. The inventory only counts materials, and has nothing to do with this button.
3. **The new look**, from the mock-ups the owner picked. Built, waiting for the owner's playtest:
   - Phone: a panel below the picture, or a grip on each side when it's sideways. The camera keeps characters the same size and shows less around them.
   - Hints show in the panel for a few seconds, then go. A lamp brings them back. Help can keep them on or turn them off.
   - Near something to study, the hint becomes the Study button. With no powers yet, there's no power row.
   - Up to five powers stay put and dim. Past that, the row shows the first five that work here, in the player's order, and always the chosen one.
   - All opens every power, with the game paused: sort by element, type, newest, most used, or your own order. Help has the same list.
   - The stick, Swing, Jump and the empty item slot never move.

Later: ten materials, plus combinations such as bronze. Different strengths for each people.

Also later, asked for by the owner on 26 December 2026:

- AI-generated cutscene sprites in higher detail, to show emotion. The tool still needs approval.
- Higher-level abilities, and ways to customize them.
- Saves that follow a player to another device. That needs accounts or codes, and somewhere to keep them.
- A hard mode where power buttons don't light up, so players have to know what works (asked for 27 December 2026).
- Tools made with alchemy from several elements, once a player has mastered all of them.

Ideas from 27 December 2026, not planned: rebuilding society, automatic fast travel, currency, trading between players, rankings, a lithium battery, more uses for carbon (pencils, filters, steel), and every element of the periodic table.

What the code can't do yet, checked on 27 December 2026:

- Each spot in a level has one floor. There can be ledges and ceilings, but nobody can walk above and below the same spot. Several floors need a change to the rules, the camera and the level check, or separate areas joined together.
- Blocks stack two high, and at most four stand at a time. Nothing in the game raises that limit yet, and they don't cost any iron.
- Burst does nothing under any roof. It doesn't hurt.

## Still open

- **Should the burning Clinker always show its fire once?** Strong powers can beat it before it does.
- **What should players tell a friend about the game,** in one sentence?
- **Does any enemy use cold?** The salt mine is cold, and copper could catch frost, but nothing planned deals it.
- **How many enemies are in each new level?** The plan says two or three, but only one kind each has been named.
- **What should the new lighting look like?** There's no reference picture yet.
