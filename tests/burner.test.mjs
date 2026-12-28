// The gas toad in the power room: it breathes out its own gas, lights it, then steers the flame. The player can't do any of this.
import test from "node:test";
import assert from "node:assert/strict";
import { createGame, parseLevel, checkLevel, readSave } from "../src/rules.js";
import { playThrough } from "./player.mjs";
import { read, list } from "./data.mjs";

const room = read("levels/power_room"), material = read("materials/iron"), metrics = read("metrics"), B = metrics.burner, DT = 1 / 60, still = { x: 0, z: 0 };
const toadOf = (game) => game.state.enemies.find((e) => e.kind === "burner");
// Standing in its yard, some way to its left, with the toad about to start.
const meet = (dx = -3, dz = 0, more = {}) => { const game = createGame({ levelData: room, material, metrics, ...more }), e = toadOf(game); put(game, e.x + dx, e.z + dz); Object.assign(e, { phase: "chase", t: 0 }); return { game, e, p: game.state.player }; };
const put = (game, x, z) => { const p = game.state.player; Object.assign(p, { x, z }); p.ground = game.top(game.cellAt(x, z)); };
const until = (game, done, move = still, most = 10) => { const types = []; for (let t = 0; t < most; t += DT) { if (done()) return types; game.step(DT, typeof move === "function" ? move() : move); types.push(...game.takeEvents().map((o) => o.type)); } assert.fail(`never happened. Last seen: ${types.slice(-6)}`); };
const pushTo = (e, phase) => () => e.phase === phase;

test("it breathes out gas you can see, then lights it from its mouth outwards, then steers the flame", () => {
  const { game, e } = meet(); until(game, pushTo(e, "swell")); until(game, () => e.gas.length === B.puffs); assert.ok(e.t > 0.2, "the last of the gas shows well before it lights");
  assert.ok(e.gas.every((g) => g.burn === null)); assert.equal(game.state.player.hearts, metrics.player.hearts, "gas does nothing until it's lit");
  put(game, e.x, e.z - 3); until(game, () => e.gas[0]?.burn > 0); assert.equal(e.gas.at(-1).burn, null); until(game, () => e.gas.at(-1)?.burn > 0);
  until(game, () => !!e.fire); assert.equal(e.phase, "steer"); assert.equal(e.fire.wait, B.gather, "it draws the flame together before it moves");
});

test("the flame turns to follow you, but no faster than it can turn", () => {
  const { game, e, p } = meet(); until(game, pushTo(e, "ignite"), () => (e.phase === "swell" ? { x: 0, z: -1 } : still)); until(game, () => e.fire?.wait <= 0);
  let last = Math.atan2(e.fire.dir.z, e.fire.dir.x), turned = 0; put(game, e.fire.x + 0.5, e.fire.z - 3);
  const from = Math.hypot(e.fire.x - p.x, e.fire.z - p.z);
  for (let i = 0; i < 60 && e.fire; i++) { const f = e.fire; game.step(DT, still); if (!e.fire) break; const now = Math.atan2(f.dir.z, f.dir.x), by = Math.abs(Math.atan2(Math.sin(now - last), Math.cos(now - last))); assert.ok(by <= B.turn * DT + 1e-9); turned += by; last = now; }
  assert.ok(turned > 0.5, `it only turned ${turned}`); assert.ok(!e.fire || Math.hypot(e.fire.x - p.x, e.fire.z - p.z) < from);
});

test("stay in the gas and it burns you once. Step aside during the warning and it doesn't", () => {
  const stay = meet(); until(stay.game, pushTo(stay.e, "steer")); assert.equal(stay.p.hearts, metrics.player.hearts - 1);
  for (const light of [false, true]) for (const late of [0, 0.3, 0.6]) { // even someone slow to notice has time
    const go = meet(); go.game.lighten(light); until(go.game, pushTo(go.e, "swell")); const began = go.game.state.time; until(go.game, pushTo(go.e, "steer"), () => (go.game.state.time - began > late && Math.abs(go.p.z - go.e.z) < 1.2 ? { x: 0, z: -1 } : still)); assert.equal(go.p.hearts, metrics.player.hearts, `${late}s late`);
  }
});

test("you can outrun the flame, or put a block in its way", () => {
  const loose = () => { const m = meet(); until(m.game, pushTo(m.e, "steer"), () => (m.e.phase === "swell" && Math.abs(m.p.z - m.e.z) < 1.2 ? { x: 0, z: -1 } : still)); return m; };
  assert.ok(B.flame_speed < metrics.player.walk_speed * 0.8); const run = loose(); until(run.game, () => !run.e.fire, () => { const { p, e, game } = run, f = e.fire; return Array.from({ length: 8 }, (_, i) => ({ x: Math.cos(i * Math.PI / 4), z: Math.sin(i * Math.PI / 4) })).map((v) => { let far = 0; for (let s = 0.3; s <= 1.8 && !game.solid(game.cellAt(p.x + v.x * s, p.z + v.z * s)); s += 0.3) far = s; return { v, far: Math.hypot(p.x + v.x * far - f.x - f.dir.x, p.z + v.z * far - f.z - f.dir.z) }; }).sort((a, b) => b.far - a.far)[0].v; }); assert.equal(run.p.hearts, metrics.player.hearts, "running away");
  const wall = loose(), f = wall.e.fire; until(wall.game, () => !wall.e.gas.length); put(wall.game, f.x + 3, f.z); f.dir = { x: 1, z: 0 }; wall.game.state.cool = 0; assert.equal(wall.game.usePower("block", { x: f.x + 1.3, z: f.z }).does, "block"); const seen = until(wall.game, () => !wall.e.fire); assert.ok(seen.includes("flame_out")); assert.equal(wall.p.hearts, metrics.player.hearts); assert.ok(wall.game.state.blocks.length, "the block stays");
});

test("touching the flame costs one heart and puts it out. A jump at the right moment goes over it", () => {
  for (const [jump, hearts] of [[false, metrics.player.hearts - 1], [true, metrics.player.hearts]]) {
    const { game, e, p } = meet(-4, -3); Object.assign(e, { phase: "steer", t: 3, fire: { x: p.x + 1.4, z: p.z, y: p.ground, dir: { x: -1, z: 0 }, wait: 0, t: 0.7, tail: [] } });
    until(game, () => !e.fire, () => ({ x: jump ? 1 : 0, z: 0, jump: jump && !!e.fire && e.fire.x - p.x < 1.4 })); assert.equal(p.hearts, hearts, `jump: ${jump}`);
  }
});

test("hitting it cuts off the gas, so the flame dies, and it can be beaten", () => {
  const { game, e, p } = meet(); until(game, () => !!e.fire, () => (e.phase === "swell" && Math.abs(p.z - e.z) < 1.2 ? { x: 0, z: -1 } : still)); put(game, e.x - 1.2, e.z); game.swing(e); assert.equal(e.hp, B.health - 1); game.step(DT, still); assert.equal(e.fire, null); assert.ok(game.takeEvents().some((o) => o.type === "flame_out"));
  while (e.alive) { game.state.swung = 0; game.swing(e); } assert.equal(e.gas.length, 0); assert.ok(game.takeEvents().some((o) => o.type === "enemy_down" && o.who === "burner"));
});

test("a careful player beats it unhurt, on a computer and on a phone", () => {
  for (const light of [false, true]) for (const react of [0, 0.15, 0.3]) { const { game, e, p } = meet(-3.5, -1); game.lighten(light); game.state.enemies = [e]; for (const c of game.level.cells) if (["gate", "gap"].includes(c.kind)) c[c.kind === "gate" ? "broken" : "bridge"] = true; game.state.highest = 2; const run = playThrough(game, { seconds: 60, react }); assert.ok(run.won, run.why); assert.ok(!e.alive, `it was left alive: ${run.log.map((o) => o.t + o.type).join(" ")}`); assert.equal(p.hearts, metrics.player.hearts, `light ${light}, ${react}s to react`); }
});

test("a pocket of oxygen makes the flame burn up all at once. On its own the gas doesn't", () => {
  const { game, e } = meet(-3, -3); e.phase = "steer"; e.t = 3; e.fire = { x: 4.5, z: 14.5, y: 1, dir: { x: 1, z: 0 }, wait: 0, t: 3, tail: [] }; game.state.pockets.push({ x: 5.8, z: 14.5, y: 1.7, wet: false, age: 1, t: 5, lit: Infinity });
  const seen = until(game, () => !e.fire); assert.ok(seen.includes("flare") && seen.includes("flame_out"));
  const calm = meet(-3, -3); calm.e.phase = "swell"; calm.e.t = 1; calm.e.gas = [{ x: 5.8, z: 14.5, y: 1, age: 0, burn: null }]; calm.game.state.pockets.push({ x: 5.8, z: 14.5, y: 1.7, wet: false, age: 1, t: 5, lit: Infinity }); for (let i = 0; i < 30; i++) calm.game.step(DT, still); assert.equal(calm.game.state.pockets.length, 1);
});

test("the toad stays in the yard, and leaves you alone if you go", () => {
  const { game, e } = meet(0, -3); for (let i = 0; i < 60 * 25; i++) { game.state.player.hearts = 4; game.step(DT, { x: 0, z: i > 300 && i < 460 ? -1 : 0 }); assert.ok(!game.solid(game.cellAt(e.x, e.z))); } assert.equal(e.phase, "sleep"); assert.equal(e.fire, null);
});

test("nobody can learn it: the player's powers are the same as before, and it's in no other level", () => {
  const { game, e } = meet(); while (e.alive) { e.gas = []; game.state.swung = 0; put(game, e.x - 1.2, e.z); game.swing(e); } assert.deepEqual(game.state.unlocked, ["block", "shape", "break"]); assert.deepEqual(game.powers, ["block", "shape", "break"]);
  assert.deepEqual(Object.keys(read("powers")).filter((k) => read("powers")[k]?.element || ["block", "shape", "break"].includes(k)).sort(), ["block", "break", "bubble", "burst", "dash", "drift", "root", "shape", "stream"]); assert.deepEqual(Object.keys(metrics.powers).sort(), ["block", "break", "bubble", "burst", "dash", "drift", "pocket", "root", "shape", "stream"]);
  for (const name of list("levels")) assert.equal(Object.values(read(`levels/${name}`).legend).includes("burner"), name === "power_room", name);
  assert.ok(checkLevel(parseLevel(room, material), metrics).ok);
});

test("a save from before the toad still opens, with the toad asleep in its yard", () => {
  const game = createGame({ levelData: room, material, metrics }); Object.assign(game.state.enemies[0], { alive: false, armoured: false, hp: 0 }); game.state.highest = 2; const old = JSON.parse(JSON.stringify(game.toSave())); old.enemies.length = 1;
  const back = createGame({ levelData: room, material, metrics, save: readSave(JSON.stringify(old), "power_room") }), [beast, toad] = back.state.enemies; assert.deepEqual([beast.kind, beast.alive, beast.x, beast.z, toad.kind, toad.alive, toad.hp, toad.phase], ["beast", false, 20.5, 6.5, "burner", true, B.health, "sleep"]); assert.equal(back.state.highest, 2);
  const { game: mid, e } = meet(); until(mid, () => !!e.fire); const again = createGame({ levelData: room, material, metrics, save: readSave(JSON.stringify(mid.toSave()), "power_room") }); assert.equal(toadOf(again).fire, null, "a flame isn't saved"); for (let i = 0; i < 120; i++) again.step(DT, still);
});

test("no amount of button mashing in the yard breaks anything", () => {
  for (let seed = 1; seed <= Number(process.env.SEEDS ?? 100); seed++) {
    let n = seed * 7919; const random = () => (n = (n * 48271) % 2147483647) / 2147483647, { game, e: first } = meet(random() * 6 - 3, random() * 3 - 2.5), { state } = game; if (seed % 2) game.lighten(true); let move = still, jump = false; state.enemies[0].alive = false; assert.ok(first);
    for (let i = 0; i < 1200; i++) {
      if (random() < 0.05) move = { x: Math.round(random() * 2 - 1), z: Math.round(random() * 2 - 1) }; if (random() < 0.05) jump = !jump; const p = state.player, at = { x: p.x + random() * 6 - 3, z: p.z + random() * 6 - 3 };
      if (random() < 0.05) game.usePower(["block", "shape", "break"][Math.floor(random() * 3)], at); if (random() < 0.03) game.swing(at); game.step(DT, { ...move, jump });
      const e = toadOf(game), where = `seed ${seed}, step ${i}`; assert.ok(!game.solid(game.cellAt(e.x, e.z)) && !game.solid(game.cellAt(p.x, p.z)), where); if (e.fire) assert.ok(Number.isFinite(e.fire.x + e.fire.z) && !game.solid(game.cellAt(e.fire.x, e.fire.z)) && e.alive && e.phase === "steer", where); assert.ok(p.hearts >= 0 && e.gas.length <= B.puffs, where);
      if (state.mode === "won") break;
    }
    const after = playThrough(game, { seconds: 200, react: 0.2 }); assert.ok(after.won, `seed ${seed}: ${after.why}`);
  }
});
