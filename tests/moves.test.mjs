// The moves that carry you about: bubble, water dash, slow fall, root, dash and burst.
import { seeds } from "./seeds.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { createGame, parseLevel, checkLevel, readSave } from "../src/rules.js";
import { playThrough } from "./player.mjs";
import { read } from "./data.mjs";

const metrics = read("metrics"), room = read("levels/element_room"), P = metrics.powers, DT = 1 / 60;
const start = (x, z, more = {}) => { const game = createGame({ levelData: room, metrics, ...more }), p = game.state.player; if (x) { Object.assign(p, { x, z }); p.ground = game.top(game.cellAt(x, z)); } return game; };
const steps = (game, n, move = {}) => { for (let i = 0; i < n; i++) game.step(DT, { x: 0, z: 0, ...move }); return game.takeEvents().map((e) => e.type); };
const deep = () => { const game = start(10.5, 3.5); steps(game, 5); assert.equal(game.state.player.swim, true); return game; };
const use = (game, power, dx = 1, dz = 0) => { const p = game.state.player; return game.usePower(power, { x: p.x + dx, z: p.z + dz }); };
const foe = (game) => game.state.enemies[0], fighting = (dx = 2) => { const game = start(34.5, 3.5), e = foe(game); Object.assign(e, { x: 34.5 + dx, z: 3.5, phase: "chase" }); return game; };

test("the room can be finished on foot, and by using every move", () => {
  const check = checkLevel(parseLevel(room), metrics); assert.deepEqual([check.ok, check.traps], [true, []]);
  const game = start(), run = playThrough(game, { seconds: 90 }); assert.equal(run.won, true, run.why); assert.equal(game.state.stats.used.length, 7); assert.equal(game.state.stats.falls, 0);
});

test("water moves need water, and ground moves need ground", () => {
  const land = start(3.5, 3.5), water = deep();
  for (const m of ["stream", "drift"]) { assert.equal(use(land, m).ok, false, m); steps(land, 60); }
  for (const m of ["root", "dash", "burst"]) { assert.equal(use(water, m).why, "wet", m); steps(water, 60); }
  assert.ok(!land.state.player.bubble && !land.state.player.dash && !water.state.player.dash && !water.state.player.rooted);
});

test("breath runs out underwater without hurting, slows you, and a bubble brings it back", () => {
  const game = deep(), p = game.state.player, log = steps(game, 60 * (metrics.swim.breath + 1)); assert.equal(p.breath, 0); assert.equal(p.hearts, 4); assert.ok(log.includes("gasp") && log.includes("heartbeat"));
  const x = p.x; steps(game, 30, { x: 1 }); const tired = p.x - x; assert.ok(use(game, "bubble").ok); const y = p.x; steps(game, 30, { x: 1 }); assert.ok(p.x - y > tired * 1.4); assert.equal(p.breath, 1);
});

test("in a bubble you float, and it pops when its time is up or you're back on land", () => {
  const game = deep(), p = game.state.player; steps(game, 40, { jump: true }); steps(game, 1); use(game, "bubble"); steps(game, 30); const y = game.feet(p); steps(game, 60); assert.ok(Math.abs(game.feet(p) - y) < 0.02);
  assert.ok(steps(game, 60 * P.bubble.time).includes("pop")); steps(game, 120); assert.ok(game.feet(p) < y - 0.3);
});

test("the water dash is far quicker than swimming, and holding jump shoots you out of the lake", () => {
  const swim = deep(), a = swim.state.player.x; steps(swim, 17, { x: 1 }); const dash = deep(), b = dash.state.player.x; use(dash, "stream"); steps(dash, 17); assert.ok(dash.state.player.x - b > 2.5 * (swim.state.player.x - a));
  const up = deep(), p = up.state.player; let top = 0; steps(up, 30, { jump: true }); use(up, "stream"); for (let i = 0; i < 90; i++) { steps(up, 1, { jump: i < 20 }); top = Math.max(top, up.feet(p)); } assert.ok(top > room.water_level + 1.2, `${top}`);
});

test("a slow fall catches you even at full speed, and ends when you land", () => {
  const fall = (slow) => { const game = start(18, 3.5), p = game.state.player; use(game, "burst"); let t = 0, most = 0; for (; t < 600 && (t < 5 || p.air); t++) { if (slow && p.vy < -6) use(game, "drift"); steps(game, 1); if (p.drift && p.air) most = Math.max(most, -p.vy); } assert.equal(p.drift, 0); return [t, most]; };
  const [quick] = fall(false), [slow, speed] = fall(true); assert.ok(slow > quick + 40, `${quick}, ${slow}`); assert.ok(speed <= P.drift.fall + 1e-6);
});

test("the dash crosses the pit from its hint, and a jump in mid-dash can't be added", () => {
  const [c, r] = room.goals.find((g) => g.until === "used:dash").mark, game = start(c + 0.5, r + 0.5), p = game.state.player; assert.equal(game.cellAt(c + 1.5, r + 0.5).kind, "pit"); use(game, "dash"); const log = steps(game, 60); assert.ok(!log.includes("lost")); assert.equal(game.cellAt(p.x, p.z).kind, "floor"); assert.ok(p.x > c + 3);
  const short = start(c - 0.6, r + 0.5); use(short, "dash"); assert.ok(!steps(short, 40, { jump: true }).includes("jump")); // from too far back you fall, and jumping off thin air doesn't help
});

test("a dash that grazes a wall slides along it, and one straight into it stops", () => {
  for (const [z, dz] of [[1.3, -1], [1.3, -0.02]]) { const game = start(20.4, z), p = game.state.player; use(game, "dash", 1, dz); const log = steps(game, 60); assert.ok(!log.includes("lost") && p.x > 23.9, `${dz}: ${p.x}`); }
  const head = start(20.4, 1.3), q = head.state.player; use(head, "dash", 0.05, -1); steps(head, 30); assert.ok(Math.abs(q.x - 20.4) < 0.1 && !q.dash);
  for (const [dx, dz] of [[0, -1], [1, -1], [1, -0.1]]) { const wet = start(10, 1.28), s = wet.state.player; let top = 0; steps(wet, 5); steps(wet, 5, { jump: true }); use(wet, "stream", dx, dz); for (let i = 0; i < 90; i++) { steps(wet, 1, { jump: true }); top = Math.max(top, wet.feet(s)); } assert.ok(top > room.water_level + 1.2, `${dx},${dz}: ${top}`); }
});

test("the dash hits each enemy once, and nothing can hurt you during it", () => {
  const game = fighting(1.5), e = foe(game), hp = e.hp; e.phase = "charge"; e.t = 0.4; e.dir = { x: -1, z: 0 }; use(game, "dash"); steps(game, 20); assert.equal(e.hp, hp - P.dash.damage); assert.equal(e.phase, "stagger"); assert.equal(game.state.player.hearts, 4);
});

test("root holds an enemy still, then lets it go", () => {
  const game = fighting(3), e = foe(game), x = e.x; assert.equal(use(game, "root", 3).does, "root"); steps(game, 60 * (P.root.hold - 0.3)); assert.ok(Math.abs(e.x - x) < 0.01); steps(game, 60); assert.ok(Math.abs(e.x - x) > 0.05 || e.phase !== "stagger");
});

test("rooted, you can't be moved: a charge breaks on you. Jump lets go", () => {
  const game = fighting(2), p = game.state.player, e = foe(game); assert.equal(use(game, "root", 0, 3).does, "anchor"); Object.assign(e, { phase: "charge", t: 0.45, dir: { x: -1, z: 0 } }); const log = steps(game, 40, { x: 1 }); assert.ok(log.includes("brace")); assert.equal(p.hearts, 4); assert.equal(e.phase, "stagger");
  const free = start(18, 3.5), q = free.state.player; use(free, "root", 0, 0); steps(free, 30, { x: 1 }); assert.equal(q.x, 18); steps(free, 1, { jump: true }); steps(free, 10, { x: 1 }); assert.ok(q.x > 18.2);
});

test("burst reaches the high ledge, which a jump can't", () => {
  const climb = (burst) => { const game = start(27.6, 3.5), p = game.state.player; if (burst) use(game, "burst", 0, 0); let top = 0; for (let i = 0; i < 90; i++) { steps(game, 1, { x: 1, jump: !burst && i % 45 < 40 }); if (!p.air) top = Math.max(top, p.ground); } return top; };
  assert.equal(climb(false), 2.5); assert.equal(climb(true), 4.5);
});

test("burst at an enemy lands beside it and hits. With a wall between you, it goes straight up", () => {
  const game = fighting(4), p = game.state.player, e = foe(game), hp = e.hp; assert.equal(use(game, "burst", 4).does, "pounce"); assert.ok(steps(game, 45).includes("slam")); assert.equal(e.hp, hp - P.burst.damage); assert.ok(Math.hypot(p.x - e.x, p.z - e.z) < 1.3); assert.equal(p.hearts, 4);
  const levelData = { ...room, id: "t", ground: ["#######", "#P.#.E#", "#..#..#", "#....X#", "#######"], height: ["9999999", "9559559", "9559559", "9555559", "9999999"], goals: [] }, walled = createGame({ levelData, metrics }); assert.equal(walled.usePower("burst", { x: 5.5, z: 1.5 }).does, "burst");
});

// ----- pockets -----
const cellsOf = (game, kind) => game.level.cells.filter((c) => c.kind === kind), sendTo = (game, at) => game.usePower("bubble", { x: at.x, z: at.z });

test("in water, close by is a bubble for you, and further off is a pocket. On land it's always a pocket", () => {
  const wet = deep(); assert.equal(use(wet, "bubble", 1).does, "bubble"); steps(wet, 60); assert.equal(use(wet, "bubble", 3).does, "pocket"); assert.ok(wet.state.pockets[0].wet);
  const land = start(18, 3.5); assert.equal(use(land, "bubble", 2).does, "pocket"); assert.ok(!land.state.pockets[0].wet && !land.state.player.bubble); assert.ok(steps(land, 60 * P.pocket.time + 2).includes("fade")); assert.equal(land.state.pockets.length, 0);
});

test("a pocket left in the water rises, and swimming into it gives you a bubble", () => {
  const game = deep(), p = game.state.player; steps(game, 200); const breath = p.breath; assert.ok(breath < 0.9); use(game, "bubble", 2); const y = game.state.pockets[0].y; steps(game, 25); assert.ok(game.state.pockets[0].y > y);
  steps(game, 60, { x: 1 }); assert.ok(p.bubble > 0); assert.equal(game.state.pockets.length, 0); assert.equal(p.breath, 1);
});

test("only so many pockets can hang about, and none go through walls", () => {
  const game = start(18, 3.5); for (let i = 0; i < 6; i++) { use(game, "bubble", 2, i % 3 - 1); steps(game, 90); } assert.ok(game.state.pockets.length <= P.pocket.most);
  const wall = start(18, 1.5); use(wall, "bubble", 0, -4); assert.ok(wall.state.pockets[0].z >= 1);
});

test("a pocket bursts on a flame: the cracked wall falls, and you're thrown back unhurt", () => {
  const game = start(48.5, 3.5), p = game.state.player, fire = cellsOf(game, "fire")[0]; assert.ok(cellsOf(game, "crack").every(game.solid)); assert.equal(sendTo(game, fire).does, "pocket"); const log = steps(game, 60); assert.ok(log.includes("flare") && log.includes("breach")); assert.ok(cellsOf(game, "crack").every((c) => !game.solid(c))); assert.ok(game.solid(fire));
  const close = start(50.6, 3.5), q = close.state.player; sendTo(close, fire); steps(close, 60); assert.ok(q.x < 50); assert.equal(q.hearts, 4); assert.equal(p.x, 48.5);
  const far = start(47, 1.5); use(far, "bubble", 1.5); assert.ok(!steps(far, 60 * P.pocket.time + 5).includes("flare")); // away from a flame, it only fades
});

test("a pocket smothers a plant slowly, and the whole hedge goes. It's still gone after a reload", () => {
  const game = start(42, 3.5), vines = cellsOf(game, "vine"); sendTo(game, vines[2]); assert.ok(steps(game, 40).includes("wilt")); assert.ok(vines.every(game.solid)); steps(game, 60 * (P.pocket.wilt + 5 * P.pocket.spread)); assert.ok(vines.every((c) => !game.solid(c)));
  const back = start(0, 0, { save: readSave(JSON.stringify(game.toSave()), room.id) }); assert.ok(cellsOf(back, "vine").every((c) => !back.solid(c)));
});

test("an enemy with its armour off is alight, so a pocket bursts on it. With armour on it doesn't", () => {
  const game = fighting(3), e = foe(game), hp = e.hp; e.phase = "stagger"; e.t = 3; sendTo(game, e); assert.ok(steps(game, 40).includes("flare")); assert.equal(e.hp, hp - P.pocket.damage); assert.equal(e.phase, "stagger");
  const armoured = fighting(3), a = foe(armoured); Object.assign(a, { armoured: true, phase: "stagger", t: 9 }); sendTo(armoured, a); assert.ok(!steps(armoured, 60).includes("flare"));
});

test("a pocket can't pass through a cliff, and whoever is after you is aimed at before a plant", () => {
  const foot = start(26.9, 2.5); foot.usePower("bubble", { x: 31.4, z: 2.5 }); assert.ok(foot.state.pockets[0].x < 28);
  const game = start(43, 3.5), e = foe(game); Object.assign(e, { x: 40.6, z: 3.5, phase: "chase" }); assert.equal(game.autoAim("bubble").x, 40.6); e.phase = "sleep"; e.x = 37; assert.equal(game.autoAim("bubble").x, 44.5);
});

test("the hedge explains itself even if you skipped the moves before it, and a reload finishes the wilting", () => {
  const game = start(3.5, 3.5); assert.equal(game.goalNow().until, "used:bubble"); game.state.player.x = 42.5; assert.equal(game.goalNow().until, "vine");
  const vines = cellsOf(game, "vine"); sendTo(game, vines[2]); steps(game, 40); const back = start(0, 0, { save: readSave(JSON.stringify(game.toSave()), room.id) }); assert.ok(cellsOf(back, "vine").every((c) => !back.solid(c)));
});

test("one burst sets off the pockets around it", () => {
  const game = start(48, 3.5); game.usePower("bubble", { x: 49.4, z: 3.5 }); steps(game, 90); sendTo(game, cellsOf(game, "fire")[0]); assert.equal(steps(game, 60).filter((e) => e === "flare").length, 2);
});

test("a level needs a flame beside a cracked wall, and the power to use it", () => {
  assert.throws(() => parseLevel({ ...room, ground: room.ground.map((r) => r.replace("F", ".")) }), /flame/);
  assert.equal(checkLevel(parseLevel({ ...room, powers: room.powers.filter((p) => p !== "bubble") }), metrics).ok, false);
});

test("no amount of mashing the moves can break the room or leave you stuck", () => {
  for (const seed of seeds(Number(process.env.SEEDS ?? 150))) {
    let n = seed * 7919, move = {}, jump = false; const random = () => (n = (n * 48271) % 2147483647) / 2147483647, game = start(), p = game.state.player; playThrough(game, { seconds: random() * 34 });
    for (let t = 0; t < 20 && game.state.mode !== "won"; t += DT) {
      if (random() < 0.05) move = { x: Math.round(random() * 2 - 1), z: Math.round(random() * 2 - 1) }; if (random() < 0.08) jump = !jump; if (random() < 0.08) use(game, game.powers[Math.floor(random() * 6)], random() * 10 - 5, random() * 10 - 5);
      if (random() < 0.05) game.swing({ x: p.x + random() * 4 - 2, z: p.z + random() * 4 - 2 });
      steps(game, 1, { ...move, jump }); const where = `seed ${seed} at ${t.toFixed(2)}s`;
      assert.ok([p.x, p.z, p.lift, p.vy, p.ground, p.breath].every(Number.isFinite) && p.lift >= 0, where); assert.ok(!game.solid(game.cellAt(p.x, p.z)), where);
    }
    const back = start(0, 0, { save: readSave(JSON.stringify(game.toSave()), room.id) }); if (game.state.mode === "won") continue;
    for (const g of [game, back]) { const after = playThrough(g, { seconds: 90 }); assert.equal(after.won, true, `seed ${seed}: ${after.why}, at ${g.state.player.x.toFixed(2)}, ${g.state.player.z.toFixed(2)}`); }
  }
});
