// The sodium powers: a lamp for dark places.
import test from "node:test";
import assert from "node:assert/strict";
import { createGame, parseLevel, checkLevel, readSave, solveLevel } from "../src/rules.js";
import { playThrough } from "./player.mjs";
import { read } from "./data.mjs";

const metrics = read("metrics"), room = read("levels/sodium_room"), stuff = room.material ? read(`materials/${room.material}`) : null, P = metrics.powers, DT = 1 / 60;
const put = (game, x, z) => { const p = game.state.player; Object.assign(p, { x, z, firm: { x, z } }); p.ground = game.top(game.cellAt(x, z)); };
const start = (x, z, more = {}) => { const game = createGame({ levelData: room, material: stuff, metrics, ...more }); if (x) put(game, x, z); return game; };
const steps = (game, n, move = {}) => { for (let i = 0; i < n; i++) game.step(DT, { x: 0, z: 0, ...move }); return game.takeEvents().map((e) => e.type); };
const use = (game, power, x, z) => { game.state.cool = 0; const p = game.state.player; return game.usePower(power, x === undefined ? { x: p.x + 1, z: p.z } : { x, z }); };
const reload = (game, change = (s) => s) => start(0, 0, { save: readSave(JSON.stringify(change(game.toSave())), room.id) });
const alone = (game) => { for (const e of game.state.enemies) e.alive = false; return game; };
// A little level drawn row by row, all on one floor.
const small = (ground, more = {}) => ({ schema_version: 1, id: "small", title: "small", powers: ["bubble"], legend: { "#": "wall", ".": "floor", o: "pit", w: "water", "~": "gap", P: "player", E: "enemy", X: "exit", B: "brittle", F: "fire", H: "scald", I: "frozen" }, ground, height: ground.map((r) => [...r].map((c) => (c === "#" ? 3 : 1)).join("")), goals: [], ...more });
const check = (level) => checkLevel(parseLevel(level), metrics), PLACES = ["lake", "oasis", "iron_01"];

test("the room can be finished, and by using everything in it", () => {
  const c = checkLevel(parseLevel(room, stuff), metrics); assert.deepEqual([c.ok, c.traps], [true, []]);
  const game = start(), run = playThrough(game, { seconds: 120 }); assert.equal(run.won, true, run.why); assert.ok(game.goalNow() === undefined || game.goalNow().until === "exit", game.goal());
});

// ----- the lamp -----
const LOW = small(["#########", "#P.....X#", "#########"], { dark_areas: [[3, 0, 5, 2]] });

test("lamp: without it you stop at the edge of the dark, on foot, in the air or in a dash", () => {
  const game = alone(start(5.5, 3.5)); assert.ok(steps(game, 120, { x: 1 }).includes("toodark")); assert.ok(game.state.player.x < 7); steps(game, 60, { x: 1, jump: true }); assert.ok(game.state.player.x < 7);
  const quick = createGame({ levelData: { ...LOW, powers: ["bubble", "dash", "burst"] }, metrics }); use(quick, "dash"); steps(quick, 60, { x: 1 }); assert.ok(quick.state.player.x < 3); use(quick, "burst"); steps(quick, 90, { x: 1 }); assert.ok(quick.state.player.x < 3);
});
test("lamp: lit, you walk in. It stays on in there, and goes out once the dark is behind you", () => {
  const game = alone(start(6, 3.5)); assert.equal(use(game, "lamp").does, "lamp"); steps(game, 60, { x: 1 }); assert.ok(game.state.player.x > 7.5); steps(game, 60 * 60); assert.equal(game.state.lit, true);
  put(game, 1.5, 3.5); game.level.gloomy = game.level.gloomy.filter((c) => c.c > 8); assert.ok(steps(game, 2).includes("dimmed")); assert.equal(game.state.lit, false);
});
test("lamp: refused where it's bright, and when it's already lit. The button only lights up near the dark", () => {
  const far = createGame({ levelData: small(["##############", "#P..........X#", "##############"], { powers: ["lamp"], dark_areas: [[9, 1, 10, 1]] }), metrics }); assert.equal(far.ready("lamp"), false); assert.equal(use(far, "lamp").why, "bright"); assert.equal(far.state.lit, false);
  const game = start(6, 3.5); assert.equal(game.ready("lamp"), true); use(game, "lamp"); assert.equal(game.ready("lamp"), false); assert.equal(use(game, "lamp").why, "lit"); assert.equal(game.state.lit, true);
});
test("lamp: someone in the dark is hidden, and nothing aims at them, until your light is on them", () => {
  const game = start(6.5, 3.5), e = game.state.enemies[0]; assert.ok(game.cellAt(e.x, e.z).gloom && game.hiding(e)); assert.ok(!game.aimable("sword").some((t) => t.x === e.x));
  use(game, "lamp"); assert.equal(game.hiding(e), true); put(game, e.x, e.z + 3); assert.equal(game.hiding(e), false); assert.ok(game.aimable("sword").some((t) => t.x === e.x)); assert.ok(P.lamp.see > metrics.enemy.wake_distance, "you should see them before they hear you");
});
test("lamp: it comes back lit after a reload in the dark, and a damaged save never leaves you stuck in there", () => {
  const game = alone(start(6.5, 3.5)); use(game, "lamp"); put(game, 11.5, 4.5); steps(game, 5); const back = reload(game); assert.equal(back.state.lit, true); assert.equal(Math.floor(back.state.player.x), 11); assert.equal("lit" in alone(start()).toSave(), false);
  for (const lit of [undefined, "yes", 7, null, {}]) { const g = reload(game, (s) => ({ ...s, lit })); assert.equal(g.state.lit, true); steps(g, 20, { x: 0, z: 1 }); assert.ok(g.state.player.z > 4.6); }
  const none = reload(game, (s) => ({ ...s, unlocked: ["bubble"], selected: "bubble", checkpoint: { x: 11.5, z: 4.5 } })); assert.equal(none.state.lit, false); assert.equal(none.state.player.x, none.level.start.x); assert.equal(none.state.checkpoint.x, none.level.start.x);
});
test("lamp: falling with your last heart in the dark brings you back lit", () => {
  const game = start(6.5, 3.5); use(game, "lamp"); game.state.checkpoint = { x: 11.5, z: 4.5 }; game.state.lit = false; put(game, 5.5, 3.5); game.state.mode = "dead"; game.state.dead = 0.01; steps(game, 3); assert.equal(game.state.mode, "play"); assert.equal(game.state.lit, true);
});
test("lamp: the level check knows the dark needs it, and that nothing else gets you through", () => {
  assert.equal(check({ ...LOW, powers: ["lamp"] }).ok, true); const others = ["bubble", "stream", "drift", "root", "dash", "burst"]; assert.equal(check({ ...LOW, powers: others }).ok, false); assert.equal(solveLevel(parseLevel({ ...LOW, powers: others }), metrics, null, true).exit, false);
  assert.throws(() => parseLevel({ ...LOW, dark_areas: [[1, 1, 2, 1]] }), /dark/);
});

// ----- coming back with these to places made before them -----
test("none of these powers skips a puzzle in the places you've already been", () => {
  const mine = room.powers.filter((p) => p !== "bubble"); for (const id of PLACES) {
    const level = read(`levels/${id}`), material = read(`materials/${level.material}`), brings = [...(level.brings ?? []), ...mine], c = checkLevel(parseLevel({ ...level, brings }, material), metrics);
    assert.deepEqual([c.ok, c.skippable, c.traps], [true, [], []], `${id}: ${JSON.stringify(c)}`);
    const game = createGame({ levelData: { ...level, brings }, material, metrics, carried: { unlocked: brings, learned: [], selected: "lamp", uses: {}, seen: [] } }); assert.equal(use(game, "lamp").why, "bright");
  }
});
test("no amount of mashing can break the room or leave you stuck", () => {
  for (let seed = 1; seed <= Number(process.env.SEEDS ?? 100); seed++) {
    let n = seed * 7919, move = {}, jump = false; const random = () => (n = (n * 48271) % 2147483647) / 2147483647, game = start(), p = game.state.player; playThrough(game, { seconds: random() * 25 });
    for (let t = 0; t < 20 && game.state.mode !== "won"; t += DT) {
      if (random() < 0.05) move = { x: Math.round(random() * 2 - 1), z: Math.round(random() * 2 - 1) }; if (random() < 0.08) jump = !jump; if (random() < 0.1) game.usePower(room.powers[Math.floor(random() * room.powers.length)], { x: p.x + random() * 10 - 5, z: p.z + random() * 10 - 5 });
      if (random() < 0.05) game.swing({ x: p.x + random() * 4 - 2, z: p.z + random() * 4 - 2 }); steps(game, 1, { ...move, jump });
      const where = `seed ${seed} at ${t.toFixed(2)}s`, cell = game.cellAt(p.x, p.z); assert.ok([p.x, p.z, p.lift, p.vy].every(Number.isFinite) && p.lift >= 0, where); assert.ok(!game.solid(cell) && !(cell.gloom && !game.state.lit), where);
    }
    if (game.state.mode === "won") continue; if (game.state.mode === "study") game.closeStudy();
    const back = reload(game); for (const [g, name] of [[game, "carrying on"], [back, "after a reload"]]) { const after = playThrough(g, { seconds: 150 }); assert.equal(after.won, true, `seed ${seed}, ${name}: ${after.why}, at ${g.state.player.x.toFixed(2)}, ${g.state.player.z.toFixed(2)}`); }
  }
});
