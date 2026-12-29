---
name: ironworks-level-draft
description: Draft and review Ironworks routes, floor layouts, optional missions, phone views and save boundaries before level implementation.
---

# Ironworks level drafts

Use the current checkout’s CLAUDE.md, SPEC.md and TOOLS.md. Read the owner’s latest private design notes where supplied. Record assumptions separately from approvals. Keep private work outside tracked files and out of dist. Work from the agreed main revision. Prefer Claude Code for the first pass and Astra for independent review when both are available. Record which checks actually ran.

## Start with a route

Draw each floor on a numbered plan. Include entry, safe landings in both directions, usable width, heights in steps, sight lines, lesson, first use, exit condition, optional branches and what the player can see after returning. Give each branch a clue, payoff and way back. Make a cross-route power optional. Walk every permitted order on paper, including an empty bag and a full one. Name the state that survives a fall, a reload and a return. Separate shared trip progress from the local fields in src/storeys.js. Mark stays on its floor. Avoid requiring a transient effect or a living foe after reload.

## Show the view

Use node tools/look.mjs shots/reference.png --level winding_story --seen all --phone upright and the sideways equivalent for reference. Inspect the capture. For stills use the vendored Three.js, createScenery, the current sprite palette and the game's tilted perspective. Compare against src/render.js and data/looks.json. Check the nearest wall from each quarter turn, the smallest phone crop, the warning with sound off and the quiet stretch after combat. Label stills as concepts. Keep them separate from game data, builds and actual screenshots. Include a phone checklist and ask the owner to approve the design before implementation.

## After design approval

Start with npm run level -- new NAME, which makes drafts/NAME.json, ignored by git. Name places instead of repeating numbers; SPEC.md describes the short way to write a level. Use npm run level -- map NAME for a numbered plan and npm run level -- play NAME to try it without registering it. Run npm run level -- check NAME before registering new data, or pass an existing level id or a path. The command reads local data and reports route, lesson, lift and save problems. It cannot prove that a timely shot, moving target, conditional conversation or a handoff between floors works. Script those actions with real inputs. Check practice links and each independent save. When movement changes, update ordinary and best reachability and run the 5,000 seeds. Follow CLAUDE.md for remaining tests, screenshot review and the separate personal playtest gate. Never publish from this skill.
