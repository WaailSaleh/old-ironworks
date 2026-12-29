import test from "node:test";
import assert from "node:assert/strict";
import { ITEMS } from "../src/items/index.js";
import { createGame } from "../src/rules.js";
import { read } from "./data.mjs";

test("a third main-hand item can be aimed and used through the same controls", () => {
  const point = { x: 2, z: 3 }, uses = [];
  const example = { id: "probe", make: () => ({ has: () => true, pick: () => point, things: () => [point], use: (at) => uses.push(at) }) };
  ITEMS.push(example);
  try {
    const game = createGame({ levelData: read("levels/movement_room"), metrics: read("metrics") });
    assert.ok(game.swapHand()); assert.equal(game.state.hand, example.id);
    assert.deepEqual(game.aimable(example.id), [point]); assert.deepEqual(uses, []);
    game.useHand(game.handAim()); assert.deepEqual(uses, [point]);
    assert.ok(game.swapHand()); assert.equal(game.state.hand, "sword");
    assert.deepEqual(game.handAim(), game.swingAim()); assert.deepEqual(uses, [point]);
  } finally { ITEMS.pop(); }
});
