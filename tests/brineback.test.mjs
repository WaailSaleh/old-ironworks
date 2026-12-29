import test from "node:test";
import assert from "node:assert/strict";
import { createGame, readSave } from "../src/rules.js";
import { expandLevel } from "../src/authoring.js";
import { read } from "./data.mjs";

const M = read("metrics"), S = M.brineback, DT = 1 / 60;
const room = expandLevel({
  id: "spray_test", title: "", enemy_armour: false, brineback: { zone: "floor" }, spots: { floor: [3, 3, 13, 11] },
  legend: { "#": "wall", ".": "floor", P: "player", E: "enemy", X: "exit" }, heights: { wall: 5, "*": 1 },
  ground: Array.from({ length: 15 }, (_, r) => !r || r === 14 ? "#".repeat(19) : r === 7 ? "#P......E........X#" : "#.................#"),
  powers: ["pebble", "block", "bubble", "transfer"], holds: ["iron"], puddles: [[15, 5, 16, 6]],
});
function meet({ touch = false, demo = false, save = null, more = {} } = {}) {
  const g = createGame({ levelData: { ...room, ...more }, metrics: M, materials: read("game").materials, save }), e = g.state.enemies[0], p = g.state.player;
  g.lighten(touch);
  if (!demo && !save) e.shown = true;
  const stand = (x, z) => Object.assign(p, { x, z, ground: g.top(g.cellAt(x, z)) });
  const step = (move) => g.step(DT, move);
  const wait = (done) => { for (let i = 0; i < 720; i++) { if (done()) return; step(); } assert.fail("timed out in " + e.phase); };
  const until = (phase) => wait(() => e.phase === phase);
  return { g, e, p, stand, step, wait, until };
}

test("a spray floor has one bare enemy inside a named, bounded area", () => {
  assert.deepEqual(meet().g.level.foe.setup.zone, [3, 3, 13, 11]);
  for (const more of [{ enemy_armour: true }, { enemy_cover: true }, { enemy_fire: true },
    ...[[], [0, 1, 6, 5], [1, 1, 20, 11], [1, 2.5, 10, 11]].map((zone) => ({ brineback: { zone } })),
    { ground: room.ground.map((r) => r.replace("E", ".")) }, { ground: room.ground.map((r) => r.replace("E.", "EE")) }])
    assert.throws(() => meet({ more }), /spray floor/);
});

for (const touch of [false, true]) {
  const name = touch ? "touch" : "desktop", pace = touch ? S.light : S;
  test(name + ": even walking into the demonstration spray is harmless", () => {
    const { g, e, p, stand, step, until } = meet({ touch, demo: true });
    step(); assert.equal(e.phase, "sleep"); assert.equal(e.hp, 4);
    stand(3.5, 7.5); step(); assert.equal(e.demo, true); assert.equal(e.t, pace.track);
    until("lock"); assert.equal(e.t, pace.lock);
    stand(e.x + 2 * e.dir.x, e.z + 2 * e.dir.z); until("spray");
    assert.equal(p.hearts, M.player.hearts); assert.equal(e.demo, true);
    assert.ok(e.wet.length && e.wet.every((o) => o.t === pace.wet && g.level.cells[o.i].puddle));
    assert.deepEqual(g.takeEvents().filter((o) => o.demo).map((o) => o.type), ["sprayLock", "spray"]);
    until("recover"); assert.equal(e.t, pace.recover); until("track"); assert.equal(e.demo, false);
  });
  test(name + ": track turns, lock holds, walking sideways clears the lane", () => {
    const { g, e, p, stand, step, until } = meet({ touch });
    stand(5.5, 7.5); step(); assert.equal(e.dir.x, -1);
    stand(8.5, 4.5); until("lock"); assert.equal(e.dir.z, -1);
    const marked = structuredClone(e.fan);
    for (let i = 0; i < 24; i++) step({ x: 1, z: 0 });
    assert.deepEqual(e.fan, marked); until("spray"); assert.deepEqual(e.fan, marked);
    assert.equal(p.hearts, M.player.hearts); assert.equal(g.target("transfer", e).why, "hot");
  });
  test(name + ": lure it across the puddle and land two throws after a miss, with a full bag", () => {
    const { g, e, p, stand, until, wait } = meet({ touch });
    assert.ok(g.materials.includes("iron")); assert.equal(g.state.inventory.iron ?? 0, 0);
    assert.equal(g.collect("iron", 20), 20); stand(4.7, 7.5); until("lock");
    stand(4.7, 6.1); until("spray"); stand(4.7, 7.5); until("chase");
    assert.equal(g.usePower("pebble", { x: 4.5, z: 5.5 }).does, "toss");
    wait(() => !g.state.cool); assert.equal(e.phase, "chase"); assert.ok(g.cellAt(e.x, e.z).puddle);
    assert.ok(g.takeEvents().some((o) => o.type === "dud"));
    for (const hp of [2, 0]) {
      const to = g.autoAim("pebble"); assert.ok(g.cellAt(to.x, to.z).puddle);
      assert.equal(g.usePower("pebble", to).does, "toss"); wait(() => !g.state.cool); assert.equal(e.hp, hp);
    }
    assert.equal(e.alive, false); assert.equal(e.phase, "down"); assert.equal(e.wet.length, 0);
    assert.equal(p.hearts, M.player.hearts); assert.equal(g.state.inventory.iron, 20);
    const back = meet({ save: readSave(JSON.stringify(g.toSave()), room.id) });
    assert.equal(back.e.alive, false); assert.ok(back.g.cellAt(15, 5).puddle);
  });
}

test("one low spray hits once in each direction and stops at the edge of the marked floor", () => {
  for (const [x, z] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
    const { g, e, p, stand, until } = meet();
    stand(e.x + 3 * x, e.z + 3 * z); until("lock");
    const a = e.fan[1], b = e.fan.at(-1);
    assert.equal(Math.hypot(a.x - b.x, a.z - b.z), S.width);
    assert.equal(Math.hypot((a.x + b.x) / 2 - e.x, (a.z + b.z) / 2 - e.z), S.reach);
    until("spray"); until("chase"); assert.equal(p.hearts, M.player.hearts - 1);
    assert.equal(g.takeEvents().filter((o) => o.type === "hurt").length, 1);
  }
  const { e, stand, until } = meet();
  e.x = 12.5; stand(13.5, 7.5); until("lock");
  assert.ok(e.fan.every((o) => o.x <= 14));
});

test("a late Block clips the stripes and keeps the floor behind it dry, losing sight cancels", () => {
  const { g, e, p, stand, until, step } = meet();
  stand(4.5, 7.5); until("lock");
  assert.equal(g.usePower("block", { x: 6.5, z: 7.5 }).does, "block");
  stand(5.5, 5.5); step(); assert.equal(e.phase, "lock");
  assert.ok(e.fan.every((v) => v.x >= 7)); until("spray");
  assert.ok(!g.cellAt(5, 7).puddle); assert.equal(p.hearts, M.player.hearts);
  stand(1.5, 7.5); step(); stand(4.5, 7.5); step(); assert.equal(e.phase, "sleep"); assert.equal(e.fan, null);
});

test("a jump clears the low stream and a raised player is safe", () => {
  for (const block of [false, true]) {
    const { g, e, p, stand, step, until } = meet();
    stand(5.5, 7.5); until("lock");
    while (e.t > 0.22) step();
    if (block) assert.equal(g.usePower("block", p).does, "block");
    else { step({ x: 0, z: 0, jump: true }); assert.ok(p.air && p.holding); }
    for (let i = 0; i < 15; i++) step({ x: 0, z: 0, jump: !block });
    if (!block) { assert.ok(p.air && p.holding); assert.equal(e.phase, "spray"); }
    assert.ok(g.feet(p) >= e.ground + S.height); assert.equal(p.hearts, M.player.hearts);
  }
});

test("the sword clangs while closed and four patient swings defeat it", () => {
  const { g, e, stand, until, wait } = meet({ demo: true });
  stand(7.5, 7.5); until("track"); g.swing(e); assert.equal(e.hp, 4); assert.ok(g.takeEvents().some((o) => o.type === "clang"));
  until("recover");
  for (const hp of [3, 2, 1, 0]) {
    wait(() => !g.state.swung); g.swing(e); assert.equal(e.hp, hp);
  }
  assert.equal(e.alive, false);
});

test("retreat, falling, death and reloading during a shot clear temporary water without touching permanent pools", () => {
  for (const reason of ["retreat", "fall", "death", "reload"]) {
    const { g, e, p, stand, step, until } = meet();
    stand(5.5, 7.5); until("lock"); if (reason === "death") p.hearts = 1;
    assert.equal(e.phase, "lock"); until(reason === "death" ? "sleep" : "spray");
    let back = g;
    if (reason === "death") { assert.equal(g.state.mode, "dead"); for (let i = 0; i < 95; i++) step(); assert.notEqual(g.state.enemies[0], e); }
    else {
      assert.ok(e.wet.length);
      if (reason === "reload") back = meet({ save: g.toSave() }).g;
      else { if (reason === "fall") p.lost = 0.3; else stand(14.5, 7.5); step(); }
    }
    assert.ok(!back.state.enemies[0].fan);
    assert.equal(back.level.cells.filter((c) => c.puddle).length, 4);
  }
});

test("overlapping shots refresh each wet tile once and never dry a permanent puddle", () => {
  const { g, e, p, stand, until, step } = meet({ more: { puddles: [[6, 7, 6, 7]] } });
  stand(4.5, 7.5); until("lock"); stand(4.5, 5.5); until("spray");
  const cell = g.cellAt(4, 7);
  assert.ok(cell.puddle); assert.ok(!e.wet.some((o) => o.i === g.cellAt(6, 7).i));
  stand(4.5, 7.5); until("lock"); stand(4.5, 5.5); until("spray");
  assert.deepEqual(e.wet.filter((o) => o.i === cell.i), [{ i: cell.i, t: S.wet }]);
  assert.equal(g.usePower("block", p).does, "block");
  for (let i = 0; i <= S.wet / DT; i++) step();
  assert.equal(e.wet.length, 0); assert.ok(!cell.puddle); assert.ok(g.cellAt(6, 7).puddle);
});

test("withdrawal, broken sight and reload before release cancel the locked shot", () => {
  for (const reason of ["outside", "block", "reload"]) {
    const { g, e, stand, until } = meet(); stand(4.5, 7.5); until("lock");
    if (reason === "outside") stand(2.5, 7.5);
    if (reason === "block") assert.equal(g.usePower("block", { x: 6.5, z: 7.5 }).does, "block");
    const after = reason === "reload" ? meet({ save: g.toSave() }).g : g;
    for (let i = 0; i < 60; i++) after.step(DT);
    assert.ok(!after.takeEvents().some((o) => o.type === "spray"));
    if (reason === "reload") assert.ok(after.state.enemies[0].demo);
    else { assert.equal(e.phase, "sleep"); assert.equal(e.fan, null); }
  }
});

test("a fifth Block lowers the first shield and restores sight without consuming the bag", () => {
  const { g, e, p, stand, wait, until } = meet();
  stand(4.5, 7.5); until("lock");
  for (const [x, z] of [[6.5, 7.5], [4.5, 5.5], [4.5, 9.5], [3.5, 5.5]]) {
    assert.equal(g.usePower("block", { x, z }).does, "block"); wait(() => !g.state.cool);
    assert.equal(e.phase, "sleep"); assert.ok(!e.fan);
  }
  assert.equal(g.state.blocks.length, 4);
  assert.equal(g.usePower("block", { x: 3.5, z: 9.5 }).does, "block");
  assert.equal(g.state.blocks.length, 4); assert.ok(!g.cellAt(6, 7).block);
  until("track"); assert.equal(p.hearts, M.player.hearts); assert.deepEqual(g.state.inventory, {});
});

test("a reload chooses a dry lane away from the player and never follows a walk-in", () => {
  for (const [x, z] of [[5.5, 5.5], [6.5, 6.5]]) {
    const before = meet({ demo: true });
    before.stand(x, z);
    const { g, e, p, stand, until, step } = meet({ save: before.g.toSave() });
    until("track");
    const start = structuredClone(e.fan);
    stand(e.x + 2 * e.dir.x, e.z + 2 * e.dir.z); step();
    assert.deepEqual(e.fan, start);
    stand(x, z); until("spray");
    assert.deepEqual(e.fan, start);
    assert.ok(e.demo && e.shown && e.wet.length);
    assert.ok(!g.cellAt(x, z).puddle);
    assert.equal(p.hearts, M.player.hearts);
  }
});

test("an early Block redirects the demo, a late one that leaves it dry earns a retry", () => {
  for (const late of [false, true]) {
    const { g, e, p, stand, until } = meet({ demo: true });
    stand(5.5, 7.5);
    if (late) until("lock");
    assert.equal(g.usePower("block", { x: 6.5, z: 6.5 }).does, "block");
    until("spray");
    if (late) {
      assert.equal(e.wet.length, 0);
      assert.ok(e.demo && !e.shown);
      const first = e.dir;
      until("track"); assert.ok(e.demo); assert.notDeepEqual(e.dir, first);
      until("spray");
    }
    assert.ok(e.demo && e.shown && e.wet.length);
    assert.ok(!g.cellAt(p.x, p.z).puddle);
    assert.equal(p.hearts, M.player.hearts);
    until("track"); assert.equal(e.demo, false);
  }
});

test("covering the vacated starting tile cannot strand the enemy after retreat or reload", () => {
  const first = meet({ demo: true });
  first.stand(5.5, 7.5); first.until("recover");
  assert.equal(first.g.usePower("block", first.e.home).does, "block");
  const reloaded = meet({ save: first.g.toSave() });
  first.stand(2.5, 7.5); first.until("sleep"); first.stand(5.5, 7.5);
  for (const { g, e, until } of [first, reloaded]) {
    until("track");
    assert.ok(g.cellAt(e.home.x, e.home.z).block);
    assert.ok(!g.cellAt(e.x, e.z).block);
    assert.equal(Math.hypot(e.x - e.home.x, e.z - e.home.z), 1);
    assert.equal(e.demo, g === reloaded.g);
    until("spray");
    assert.ok(e.wet.length);
    assert.equal(g.state.blocks.length, 1);
  }
});

test("a reload beside a blocked starting tile leaves the player's own cell clear", () => {
  const first = meet({ demo: true });
  first.stand(5.5, 7.5); first.until("recover");
  assert.equal(first.g.usePower("block", first.e.home).does, "block");
  first.stand(7.5, 7.5);
  const { g, e, p, until } = meet({ save: first.g.toSave() });
  until("track");
  assert.notEqual(g.cellAt(e.x, e.z), g.cellAt(p.x, p.z));
  assert.ok(!g.cellAt(e.x, e.z).block);
  until("spray"); assert.ok(e.demo && e.wet.length);
});
