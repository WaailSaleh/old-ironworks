# Working on this game

A small browser game: study a material, prove you understand it, then use it to fight and explore. Read `SPEC.md` for what we're building and what's still undecided, and `TOOLS.md` for what we're allowed to use.

## Commands

```bash
npm run level -- new my_place     # starts drafts/my_place.json, a small level that already works. Git ignores drafts/
npm run level -- check my_place   # says what's wrong. Works on a draft, a level in data/levels or a .json path
npm run level -- map my_place     # draws it with rulers, names, and the ground nobody can reach
npm run level -- play my_place    # plays a draft that isn't registered. Save the file and refresh the page
npm start                 # play at http://127.0.0.1:8080/ (Node 22 or newer, nothing to install)
npm test                  # rules, content and the build, about two seconds
npm run same              # checks every old recording against the pre-split rules and the new mine recordings against the mine baseline
npm run playthrough       # plays the whole game in a real browser: desktop, phone upright, phone sideways, and with a made-up second material. Then the test rooms in the same three layouts, then npm run screens
npm run screens           # opens every screen at 15 sizes and checks that buttons and words fit, then tries double taps and damaged saves. Give the script a folder to keep the pictures
npm run secrets           # looks for keys and passwords in the whole history
npm run build             # writes dist/, the files players get
npm run playthrough:dist  # builds, then plays the build on desktop
npm run start:dist        # builds, then serves the build at http://127.0.0.1:8080/
node tools/smoke.mjs https://ironworks.jidka.org                 # checks the live game, and that it matches dist/
node tools/look.mjs out.png --at 20,5 --give block,shape,break   # a picture of any spot
node tools/look.mjs out.png --level movement_room --at 5,3 --jump 18 --phone upright   # in another level, in mid-air, on a phone
node tools/look.mjs out.png --show menu --phone sideways           # or title, map, rooms, settings, talk, study, quiz, unlock, menumap, menupowers, powers, fell, end
node tools/look.mjs out.png --carry iron:3,oxygen:12                # with some materials in your inventory
node tools/look.mjs out.png --place ironworks --turn 2             # with the view turned, 1 to 3 quarters
node tools/look.mjs out.png --place oasis --at 20,8                # at a place on the map, with what you'd carry there
node tools/playtest.mjs shots/                                   # lets a fresh thread play blind
python3 tools/sprites/build.py sheet.png                         # redraws every sprite
```

`playthrough`, `look` and `playtest` need Playwright and a browser: run `npm install`, then `npx playwright install chromium`. To use copies you already have, set `PLAYWRIGHT_FROM` to a folder whose `node_modules` has Playwright, and `CHROME` to a browser. The contact sheet needs Pillow.

## Where things are

| Path | What it holds |
| --- | --- |
| `data/materials/` | Facts, questions and which power each layer gives |
| `data/levels/` | Ground, heights, goals and spoken lines for each level |
| `data/shared.json` | Words every level with a glove needs. A level's own words win |
| `data/map.json`, `data/people.json` | The places on the map, and who can speak |
| `data/scenes/`, `data/looks.json` | Places only seen in a memory; colours, light and fog |
| `data/game.json` | The name. `materials` lists every material you can carry, in the order they show. `first_level` starts a new game, `old_level` is where saves from before the map belong |
| `data/metrics.json` | Every speed, reach, timing and health number. `carry` is how much you can hold, all materials together. `enemy_light` is the gentler enemy for touch screens. `fire` inside each enemy is for a bare one where the level has `enemy_fire` |
| `data/powers.json` | Names and instructions for the powers |
| `data/sprites.json` | Pixel art as text. Generated: edit `tools/sprites/`, never this file |
| `src/rules.js` | The whole game with no graphics. Runs in Node. It builds the game, sets the order of each step, and holds what every other part calls |
| `src/rules/` | The parts of the rules, one job each. They share `w`, and never import `src/rules.js` |
| `src/enemies/` | One file for each kind of enemy, and `index.js`, which lists them and says what one does if its file doesn't |
| `src/powers/` | One file per power. The index lists them in step order |
| `src/items/` | Main-hand actions. The index lists them in swap order |
| `src/terrain.js` | One table of every kind of ground: what it is, which power beats it, what stops you |
| `src/cells.js` | Small helpers for the grid: the cell at a spot, its neighbours, and everything it touches that's like it |
| `src/level.js` | Reads a level file into cells, enemies and things to study |
| `src/routes.js` | `waysFrom`, `solveLevel` and `checkLevel`: where you can go, and proof a level can be finished |
| `src/authoring.js` | Turns the short way of writing a level (names, shots, heights) into plain numbers |
| `src/render.js` | Sets up the 3D view, runs each frame and handles events. Never changes the game state |
| `src/render/` | Drawing functions share `stage`. Ground, barriers, studies, actors, effects, camera and signs. `enemies/` holds enemy drawings |
| `src/scenery.js` | Props, underwater study objects and moving water. Only for show |
| `src/storeys.js` | Floor selection, landings and the parts of a save that stay on each floor |
| `src/mine.js` | Studs, mine fittings, the dispatch window and the sealed case |
| `src/works.js` | Moving machinery, lifts, shop fittings and the winding house exterior |
| `src/currents.js` | Rails, coils, motors, doors, hooks, and the study objects that go with them. Only for show |
| `src/roof.js` | The roof over a level with a `ceiling`. Only for show |
| `src/hud.js`, `src/screens.js` | The play screen; everything that covers it. `src/ui.js` joins them for one level, and `src/dom.js` has the shared pieces |
| `src/layout.js`, `src/style.css` | Which of the three layouts, and what each looks like |
| `src/map.js`, `src/journey.js` | The map; what you carry between places and the save |
| `src/order.js` | Sorting powers, and which ones get a button |
| `src/sound.js` | Sounds made in code |
| `src/touch.js` | The thumb stick and taps |
| `src/turn.js` | Which way is which when the view is turned |
| `src/main.js` | Loads the data, runs the loop, handles input and saving |
| `tests/player.mjs` | A scripted player, used by both kinds of test |
| `tests/same.mjs`, `tests/same-runs.mjs` | Compares the rules with an older commit after every step; the runs it plays on both |
| `tests/screens.mjs`, `tests/trouble.mjs` | Measures every screen at many sizes; double taps, damaged saves, full storage and two tabs |
| `tools/build.mjs`, `tools/smoke.mjs` | Make `dist/`, and check the live copy of it |
| `tools/secrets.mjs`, `.githooks/` | Stop keys and passwords before they reach GitHub |
| `.github/workflows/check.yml` | Every test, then the deploy |
| `vendor/` | Third-party files, copied in with their licences. Don't edit |

## Rules

- Game code never names a material. Put it in `data/`. A test enforces this.
- Every fact needs a source link and two questions. Only the owner sets `approved` to `true`.
- After writing facts, have a thread that didn't write them check each one against its source.
- Tune numbers in `data/metrics.json`, not in code.
- A new tool, library or action needs a row in `TOOLS.md` and the owner's yes first.
- Text in `data/` can use `{material}` and `{Click}`, which becomes "Right click", or "Tap" on touch screens. Never write "a {material}".
- Never commit a key or password, and never use `--no-verify`. `npm install` turns on hooks that check each commit and push. If one is wrong, tell the owner.
- Words on screen: plain, short, Canadian spelling, no long dashes, no exclamation marks. Length limits are in `tests/content.test.mjs`.
- Nothing from Fullmetal Alchemist: no names, characters, symbols or lines.
- Done means `npm test` and `npm run playthrough` pass, and you've looked at a picture of what changed.

## How we work

- The owner defines scope and acceptance, approves facts, tools and art, and playtests. Ask him early when something is unclear.
- One task per thread. Use subagents where possible, above all for checks: whoever made a thing doesn't approve it.
- Say so when a thread is past its best, then hand over with an updated `SPEC.md`.
- If something is missing, say exactly what and stop. Don't invent a stand-in.

## Common jobs

**A new material.** Copy `data/materials/iron.json`, change the ids, facts and questions, and name three study objects. Add its id to `materials` in `data/game.json`, so it can be carried anywhere. Add a level that uses them. `model` picks how each one looks; a new look is a new function in `shapes` in `src/render/studies.js`. Nothing else in the code should change. If it has to, fix the system first. `node tests/playthrough.mjs --second-material` shows how little it takes.

**A new enemy.** Export an object with an `id` and a `make(w, setup)` in `src/enemies/`. Import it and add it to `ENEMIES` in that folder's index. Give a level one kind by setting its id to an object of settings. Use `null` to turn off an inherited kind. The default is the Clinker. Declare named points or areas in `places` and validate settings in `check(level, setup)`. Set `enemy_armour` to false for a bare enemy.

Return `step(e, dt)` and any overrides of the defaults in the index. Use the enemy passed in each time because respawning replaces it. Read numbers from `w.M` and choose touch timings with `w.light`. Put words in the level. For a custom model, add a drawing in `src/render/enemies/` and register it in `MODELS` there. Handle new sounds in `src/sound.js`. Test mouse and touch controls and see `tests/enemies.test.mjs` for an enemy supplied only by a test.

**A new power.** Add a file in `src/powers/` with `id`, `family` and `make(w)`. Import it and put it in `POWERS` in the index, in the order its effects should advance. Use `build`, `move` or `charged`. The last two cannot start while another move carries you. Return `aim` to preview without changing anything and `use` to act on that result. Add `pick` for a thumb, `things` for tall pointer targets, `miss` for a failed cast that still acts and `tick` for lasting effects as needed. Add numbers in `data/metrics.json`, words in `data/powers.json` and the level, and a lesson or starting power. For a new obstacle update `src/terrain.js` and `src/routes.js`. Test both aiming methods and prove the route with and without the power.

**A new main-hand item.** Add `id` and `make(w)` in `src/items/`. Return `has` for availability and `use` for the action, with `pick` and `things` if needed. Import it and add it to `ITEMS` in swap order. Give it an icon in `tools/sprites/` and words in `data/`. `swapHand` uses the list. `swingAim` and `swing` use the equipped weapon. Return a truthy result from a weapon's `use(at)` on success so the controls stop retrying the buffered input. The glove has a separate picker. Set up the labels and icon in `src/hud.js`. Check `src/main.js` for special controls such as the glove's picker and `src/rules/save.js` for hand restoration. Test swapping, aiming and reloading. Swapping must never attack. The separate Item button stays empty.

**A new level.** Draft the route and views first. Obtain design approval before building. The project skills in `.claude/skills/` cover level, character, enemy and item drafts. Each has a matching entry in `.agents/skills/`. Keep private drafts outside tracked files. After approval, run `npm run level -- new my_place` and edit the drawing. Name places with `spots` or in the legend, and use the names instead of numbers. `SPEC.md` lists everything a level can hold. Run `npm run level -- check` and `map` as you go, and `play` to try it. When it's ready, move the file to `data/levels/`, then add it to `data/map.json` or `test_rooms` in `data/game.json`. It checks the game routes, floor links, landing cells and preview keys. In the current building model, increasing floor indices use `up` to gate progress. The final floor has only return lifts. Exercise actual rides and reloads in the browser too. `npm test` proves it can be finished and that no power can be skipped. Height 0 to 1 is a ledge that needs Block, but only with `low_jump` on: a normal jump clears it. A bridge covers up to three canal cells in a straight line. A gate needs Break.

**A new sprite.** Add its frames in `tools/sprites/`, run the build, and look at the contact sheet.

## Publishing

The repo is public: github.com/WaailSaleh/old-ironworks. Never commit names, emails, keys or paths from someone's computer. The licence is in `LICENSE`. Call the game source-available, never open source.

The game lives on Jidka, the owner's own platform, at https://ironworks.jidka.org. Nobody uploads it by hand:

1. A pull request runs `check.yml`. The job called `check` passes only if all the others did.
2. A push to `main` runs the same tests, then the `deploy` job builds `dist/` and sends it with the Jidka CLI. There's no secret: GitHub vouches for the repo.
3. The `smoke` job checks the live site. If only this one fails, the deploy worked but the site isn't showing it yet. Fix that on Jidka, then re-run the job.

`deploy` and `smoke` are skipped until the repository variable `JIDKA_SITE` is set to `ironworks`. `jidka.json` tells Jidka what to serve. Jidka allows 30 deploys a day, and failed ones count.

`dist/` holds only what players need. `src/`, `data/` and `vendor/` sit in `dist/assets/<hash of their contents>/`, because Jidka lets browsers keep other files for an hour, and a player could get old and new ones mixed. So use relative addresses inside those folders, and add a new top-level file to `tools/build.mjs`. Nothing may load from another site.

To share a copy as a claude.ai artifact, publish `index.html`, `src/`, `data/` and `vendor/`, and leave out `tests/` and `tools/`.

## Traps

- A new kind of ground starts as a row in `src/terrain.js`. The level reader, route check, sword and sight all read it there. Put what a power does in its file in `src/powers/`, shared reactions to flame, water and sparks in `src/rules/reactions.js`, and its looks in `src/render/`.
- The game and the tests read levels after `expandLevel`. If a tool opens a level file itself, expand it first: `openLevel` in `tools/level-review.mjs` does.
- A scene can only wait on another place with `done:`, using the place's id from the map. `seen:` is for scenes in the same level. `variants` can use any scene from the trip.
- Heights in `src/rules.js` are in steps, and one step is 0.9 across. A player's feet are at `ground + lift`: `ground` is what's straight below, even in mid-air.
- `waysFrom` works out jumps from the numbers in `data/metrics.json`. Normally it counts easy jumps, which prove a level can be finished. With `best` on it counts perfect ones, which prove no power can be skipped. If you change how jumping works, change both and run `tests/movement.test.mjs`.
- The sword (`swing` in `src/items/sword.js`) isn't a power: it has its own pause, and works with nothing learned. `ready` decides which power buttons are lit, by asking what a tap would do. Keep it that way, or a lit button will do nothing.
- `stale`, `current` and `undertow` water each need one power (the table in `src/terrain.js`). `waysFrom` knows them too, so change both. `tests/lake.test.mjs` checks each one with and without its power.
- `gust` and `quicksand` floors need Root and Dash (the table in `src/terrain.js`). `waysFrom` knows them, and Burst, so change both. `tests/oasis.test.mjs` checks each one with and without its power.
- `hollow`, `plug` and `timber` need Mark, Press, and Burn with Bubble. `waysFrom` knows them, and `trapsIn` knows a mark gets you out of a hollow. Mark can only take you back to where you've stood, so it never opens a new way. A `crack`, `timber` or `brittle` wall only counts as open if you can reach its ignition spot (flame for rubble, solid ground for charcoal, water or Bubble for Pebble) from your side (`setsOff`), and `trapsIn` also looks for ground you could land on with no mark. `tests/carbon.test.mjs` checks each one with and without its power.
- Charcoal (`tendCoals` in `src/powers/burn.js`) ignites when Bubble touches it. It can also glow near `flames()` in `src/rules/reactions.js`. A new kind of fire goes in there, and Burn works with it.
- Afterglow only goes along with the player's own blows. Anything else that hurts an enemy (a pocket, a splash, a blaze, a tank) calls `strike` with `plain` on.
- `enemy_fire` in a level file lets an enemy that has lost its armour breathe gas, light it and steer the flame. It works in any level. Sword hits stop the enemy only while it steers, so the sword alone can't beat it before it lights its gas. Dash, Burst, Root and oxygen pockets can. After each breath it walks into sword reach and waits (`press`, `close` and `linger`), so somebody who stands still can win too. If a wall or block is in the way, or it has no room to breathe out, it charges instead, so standing on a block is no hiding place. Without it, and while armoured, nothing changes: `tests/fire.test.mjs` checks each of these.
- A cell's `roof` is a height you can't rise past or come in above. `waysFrom` knows it too. The pipes at the ironworks are all that stops Burst from skipping Block: `tests/home.test.mjs` checks it.
- A level's `ceiling` is one height over all of it, and lowers every cell's `roof`. Burst works under it and costs a heart. Only cells under the low `roofs` are marked `low`, and there Burst won't go. So ask for `low`, not for a `roof` below Infinity. `tests/roof.test.mjs` checks both.
- `roofed` in `src/roof.js` decides where the roof is drawn: only over walls with nothing but wall behind them, from each side and in the middle of a turn. Keep it that way, or it will hide the floor.
- Conduct, Wire and Afterglow (`family` is `charged` in each power's file): `waysFrom` swings from hooks with `swingPath`, the same function the game uses, and opens doors with `doorOpens`. If you change how far a glow or a wire takes you, `tests/currents.test.mjs` checks both.
- `solveLevel` also proves that a talk named in `exit_needs` can happen. A scene with `needs` waits until they're all true.
- `data/levels/oasis.json` is the hub: every trip comes back to it, so a finished oasis has to work as a place to walk round.
- Saves keep a swimming spot only in levels where you start in water. Elsewhere they keep the last solid ground.
- A memory is drawn by a second view, `window.game.away`, over the first. Give the fade time before taking a picture.
- `dark_areas` in a level are like walls to anyone without a lit lamp, on foot, in the air or in a dash (`unlit` in `src/rules.js`). `waysFrom` knows them, so change both. The lamp goes out by itself once no dark is near. `tests/sodium.test.mjs` checks it.
- `puddles` are water too shallow to swim in, over plain floor. A brittle wall falls to a Pebble burst in water or in a Bubble. Cast Bubble first or on the last dry throw before it fades.
- Heat transfer takes two uses: the first only remembers a hot thing (`state.link`), and the second changes both ends at once (`moveHeat` in `src/powers/transfer.js`). `scald` gates need water within 3 cells and `frozen` doors need a fire, or `parseLevel` refuses the level. A cooled fire always catches again.
- `gap` stops you at the edge, `pit` is one you fall into, and `water` is for swimming.
- After changing movement or powers, run `SEEDS=5000 npm test`. It mashes buttons at random and then checks the level can still be finished. It has already found three ways to get stuck.
- `npm run same` is for moving code without changing the game, so any difference is a bug. After a change that's meant to alter play it will fail. Give it a newer `--base`, or move `BASE` in `tests/same.mjs` once the change is in `main`. If you add an event, add a run that reaches it: a full run lists the ones that never happened, on either side.
- With no graphics card the browser draws a few frames a second. Tests stop the loop and step time with `game.advance(1 / 60, draw)`, drawing only the frames they need.
- Browsers block sound until the first click or key press.
- Inside claude.ai the page can't take focus before a click, open pop-ups, start downloads or call other sites.
- The view turns in quarters. The rules only know north and east, so anything that means left, right or nearer the camera belongs in `src/render/`, using `right` and `near`. Walls have a height for each quarter, and the tests play part of each level turned.
- Sprites are upright cards. The drawing code in `src/render/` stretches them for the tilted camera and cancels the lean that perspective adds.
- Buttons made with `onTap` act when a thumb lands. The browser still sends a click when it lifts, to whatever is there by then. `guard` in `src/dom.js` swallows it, or a button that opens a panel also presses the panel.
- The buttons for powers are made when a level opens. To test with more powers, save and reload.
- Save files carry `schema_version`. If you change what's saved, raise it and convert or drop old saves. A trip holds a save for each place, with its own version, which can be older than the trip's. `openPlace` brings the place up to date first and adds what you carry after, or the conversion would wipe it.

## Authoring a descending building

Use `data/levels/kiln.json` as a two-floor example. Run `node tools/level-review.mjs kiln` for the route proof and `node tests/kiln.mjs --dist` after a build for the real buttons and reloads.

- A lift's `up` controls its arrow. Set `forward` explicitly if the gated direction leads down. Old lifts default to `up`. Keep the return landing inside the reciprocal lift's trigger.
- Use `marked_lessons` for a study at the bottom of a hollow. Its neighbour must be hollow ground within climbing height. Both the prompt and study action require a live Mark and a safe landing there. Override inherited lists on subsequent floors.
- A scene can open optional `shutter` cells with `opens`, an array of column and row pairs. The seen flag releases them again on load. Leave a guaranteed route around them. Use `pin` with world coordinates if a discovery does not use a proximity trigger.
- `seen:` checks a local scene or a building discovery. `found:` checks a discovery carried from another building. A dialogue line can have `variants`, a list of objects with `seen` and `text`. The first matching line wins. Share a cutaway's `place` across consecutive beats to reuse its camera and renderer.
- `prefer` lists the working powers to put first on a crowded row. The player's own order still wins. Preview links must have distinct save keys.
- A lava rectangle uses a centre, width and depth in tiles. Keep the edges aligned with pit cells. A pitcher needs a bare enemy and a firing zone enclosing it. Put timings in the metrics file. Give players a safe approach and a solution that still works after the enemy is gone.

## Checking the salt mine

- Run `npm run level -- check mine` for both floors. Run `node tests/mine.mjs --dist` after a build to try the touch slots, both cage rides, reloading the housing choice and the hoist. Set `SHOTS` to a local folder for pictures. Run one browser playthrough at a time.
- The story and all-powers previews are `?level=mine_story` and `?level=mine_trial`. A preview with `keep` retains completion until Start over. A finishing floor can set `hoist` with a destination floor and landing, and `end.hoist` for its button. Save the arrival on winning. The persistent done flag also applies to return visits, so it cannot trigger travel on its own.
- The yard reads carried scene ids with `found:`. An installed part can be present before its level is finished. For a scene with `leave_after`, step away from the speaker before another scene with the same trigger. Keep rewards on the last choice of a scene that cannot be skipped.
- Brineback uses the normal enemy and drawing registries. The zone is an inclusive rectangle. The striped warning, stops, hits and wet tiles all come from the same clipped fan. Never store its fan or temporary water in a save. Always leave a permanent solution.
- `tests/mine-story.test.mjs` walks all six building orders with a full bag. `npm run same` needs full Git history. The original 306 runs keep their names and seeds and must cover all original events against `b0c7b40`. The old reader cannot load Brineback. Only mine runs use `667cc75`, the first reviewed mine rules including the blocked-spawn fix. Both groups run the same per-step checks and fail on a missing baseline or a difference. Keep that commit reachable. Use `npm run same -- --only mine` for a focused run.
