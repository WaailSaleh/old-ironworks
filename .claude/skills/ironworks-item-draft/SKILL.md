---
name: ironworks-item-draft
description: Draft Ironworks tools, crafting recipes, item icons, charge, gathering, rewards and persistence across trips.
---

# Item study

Read CLAUDE.md, data/game.json, data/metrics.json and the relevant paths in src/hud.js, src/rules.js, src/journey.js and src/storeys.js. Use the existing icon palette, nearest-neighbour scaling and a 44 px minimum touch target. Show ready, selected, empty and unavailable states plus the reason the action is unavailable. Reserve the main hand for aimed tools and Item for a separate use unless the owner specifies otherwise. Swapping never attacks.

Draft a transition table with acquisition, capacity, target preview, cancel, invalid target, miss, success, depletion, refill, reload and repeat visit. Say exactly when a resource is committed. Keep a mandatory part obtainable with all 20 spaces occupied. Avoid duplicate rewards on a second trip or a repeated confirmation. Preserve old saves, personal choices, floor-local changes and independent practice slots. Block remains free and single-height.

For a charged tool, draw the shortest path back from an empty state with no other region completed. Make the original recharge point usable for free. For a recipe, distinguish fictional actions from classroom claims. New facts need sources, two questions, independent review and owner approval. Deliver the private icon strip, interaction table, consequence in the world and failure tests. Await design approval before implementation.
