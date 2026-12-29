// The Glove room and the rules shared with the campaign.
import test from "node:test";
import assert from "node:assert/strict";
import { createGame, checkLevel, parseLevel, readSave, waysFrom, SAVE_VERSION } from "../src/rules.js";
import { readJourney, openPlace, startOver, keepPlace } from "../src/journey.js";
import { read } from "./data.mjs";

const metrics = read("metrics"), setup = read("game"), room = read("levels/glove_room");
const make = (more = {}) => createGame({ levelData: room, metrics, materials: setup.materials, ...more });
function stand(g, x, z) { Object.assign(g.state.player, { x, z, ground: g.top(g.cellAt(x, z)) }); }
const reload = (g) => make({ save: readSave(JSON.stringify(g.toSave()), room.id) });

test("the same patch keeps independent yields, including across reloads", () => {
  const g = make(); assert.equal(g.patchAt(), null); g.swapHand();
  const patch = g.patchAt(); assert.equal(patch.id, "dune");
  assert.equal(g.gather(patch, "silicon"), 4);
  stand(g, 4.5, 3.5); assert.equal(g.gather(g.patchAt(), "silicon"), 0);
  const back = reload(g); assert.equal(back.state.hand, "glove");
  assert.deepEqual(back.choices(back.patchAt()).map((r) => r.fits), [0, 1]);
  assert.equal(back.gather(back.patchAt(), "iron"), 1);
  assert.deepEqual(back.state.inventory, { silicon: 4, iron: 1 });
  back.leavePatches(); assert.deepEqual(back.choices(back.patchAt()).map((r) => r.fits), [4, 1]);
  assert.deepEqual(reload(back).state.inventory, back.state.inventory);
});
test("a partial and a full bag leave the uncollected yield in the ground", () => {
  const g = make(); g.collect("carbon", 18); g.swapHand(); const patch = g.patchAt();
  assert.equal(g.gather(patch, "silicon"), 2); assert.equal(g.gather(patch, "iron"), 0);
  assert.deepEqual(g.choices(patch).map((r) => [r.left, r.fits]), [[2,0],[1,0]]);
  g.spend("carbon", 3); assert.equal(g.gather(patch, "silicon"), 2); assert.equal(g.gather(patch, "iron"), 1);
});
test("only a nearby wall or floor is reachable and switching never swings", () => {
  const g = make(), enemy = g.state.enemies[0]; g.swapHand();
  const wall = g.cellAt(2.5, 0.5); assert.equal(g.patchAt(wall), null);
  stand(g, 2.5, 1.5); assert.equal(g.patchAt(wall).id, "vein"); assert.equal(g.gather(g.patchAt(wall), "iron"), 2);
  stand(g, enemy.x - 1, enemy.z); const hp = enemy.hp;
  assert.equal(g.swing(enemy), null); assert.equal(g.gather(wall.patch, "iron"), 0);
  g.swapHand(); assert.equal(enemy.hp, hp); assert.equal(g.state.swung, 0); assert.ok(g.swing(enemy)); assert.ok(enemy.hp < hp);
});
test("underfoot or carried, free single Blocks and bridges share one supply rule", () => {
  const g = make(); const point = { x: 5.5, z: 4.5 };
  assert.equal(g.usePower("block", point).does, "block"); assert.deepEqual(g.state.inventory, {});
  g.state.cool = 0; assert.equal(g.usePower("block", point).does, "lower"); assert.equal(g.state.blocks.length, 0);
  stand(g, 8.5, 4.5); assert.equal(g.ready("block"), false); assert.equal(g.whyNot("block"), "missing");
  assert.equal(g.whyNot("shape"), "missing"); g.collect("iron");
  g.state.cool = 0; assert.equal(g.usePower("shape", { x: 9.5, z: 4.5 }).does, "bridge");
  g.state.cool = 0; assert.equal(g.usePower("block", { x: 7.5, z: 4.5 }).does, "block");
  assert.equal(g.state.inventory.iron, 1);
});
test("a required step with no source fails, on both easy and perfect paths", () => {
  const data = { id: "step", powers: ["block"], low_jump: true, legend: room.legend,
    ground: ["#####","#P.X#","#####"], height: ["33333","30013","33333"] };
  for (const has of [false, true]) {
    const level = parseLevel({ ...data, holds: has ? ["iron"] : [] });
    assert.equal(checkLevel(level, metrics).ok, has);
    for (const best of [false,true]) assert.equal([...waysFrom(level, metrics, level.cells[7], new Set(["block"]), best)].includes(level.cells[8]), has);
  }
});
test("old trips with Block keep it, including a full bag and older per-place saves", () => {
  const start = read("map").start, source = make().toSave();
  for (const v of [2,3]) for (const full of [false,true]) {
    const inventory = full ? { silicon: 20 } : {};
    const saved = { schema_version: v, carried: { unlocked: ["block"], inventory }, places: { [setup.old_level]: { done: true }, [room.id]: { ...source, schema_version: v } } };
    const load = (s) => readJourney(JSON.stringify(s), start, null, null, setup.legacy_supply, metrics.carry);
    const trip = load(saved); assert.equal(trip.schema_version, SAVE_VERSION);
    assert.deepEqual(trip.carried.inventory, full ? inventory : { iron: 1 });
    const open = (j) => make(openPlace(j, room.id)), game = open(trip); stand(game, 6.5, 4.5);
    assert.equal(game.ready("block"), true);
    const back = open(load(startOver(keepPlace(trip, game.toSave()), room.id))); stand(back, 6.5, 4.5);
    assert.equal(back.ready("block"), true); assert.deepEqual(back.state.inventory, game.state.inventory);
  }
});

test("walk from the dune to the exit with a free step and bridge, then fight with the sword", () => {
  for (const touch of [false, true]) {
    const g = make(), { player, enemies } = g.state;
    g.lighten(touch); g.swapHand();
    g.gather(g.patchAt(), "silicon"); g.gather(g.patchAt(), "iron");
    assert.equal(g.usePower("block", g.autoAim("block")).does, "block");
    for (let i = 0; i < 200 && player.x < 8; i++) g.step(1 / 60, { x: 1, z: 0 });
    assert.equal(g.usePower("shape", g.autoAim("shape")).does, "bridge");
    g.swapHand();
    for (let i = 0; i < 450 && g.state.mode !== "won"; i++) {
      if (player.x > 11 && enemies[0].alive) g.swing(g.swingAim());
      g.step(1 / 60, { x: player.x >= 14 && enemies[0].alive ? 0 : 1, z: 0 });
    }
    assert.equal(enemies[0].alive, false);
    assert.equal(g.state.mode, "won"); assert.equal(g.state.stats.falls, 0);
    assert.deepEqual(g.state.inventory, { silicon: 4, iron: 1 });
  }
});
