import { seeds } from "./seeds.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { createGame, parseLevel, checkLevel, readSave, waysFrom } from "../src/rules.js";
import { toWorld, toScreen, createSteering } from "../src/turn.js";
import { playThrough, moveTo } from "./player.mjs";
import { read } from "./data.mjs";

const metrics = read("metrics"), room = read("levels/movement_room"), old = read("levels/iron_01"), material = read("materials/iron"), DT = 1 / 60;
const start = (more = {}) => createGame({ levelData: room, metrics, ...more });
const place = (game, x, z) => { const p = game.state.player; Object.assign(p, { x, z }); p.ground = game.top(game.cellAt(x, z)); };
const steps = (game, n, move = {}) => { for (let i = 0; i < n; i++) game.step(DT, { x: 0, z: 0, ...move }); return game.takeEvents().map((e) => e.type); };
const until = (game, test, move, most = 600) => { for (let i = 0; i < most; i++) { if (test(game.state.player)) return i; steps(game, 1, move); } assert.fail("it never happened"); };
const column = (kind) => parseLevel(room).cells.find((c) => c.kind === kind).c;
const PIT = column("pit"), WATER = column("water"), BANK = PIT - 1; // the ground just before the first pit
const peak = (game, held) => { let top = 0; for (let i = 0; i < 90; i++) { game.step(DT, { x: 0, z: 0, jump: i < held }); top = Math.max(top, game.state.player.lift); } return top; };

test("a tap jumps lower than a hold, and a hold reaches the height in the metrics", () => {
  const tap = peak(start(), 1), some = peak(start(), 8), hold = peak(start(), 60);
  assert.ok(tap > 0.3 && tap < some && some < hold, `${tap}, ${some}, ${hold}`); assert.ok(Math.abs(hold - metrics.jump.height) < 0.03, `${hold}`); assert.ok(tap < hold * 0.6);
});

test("a press too quick to show up as held still jumps, and holding the button doesn't jump twice", () => {
  const game = start(); steps(game, 1, { jump: true, press: true }); assert.ok(game.state.player.air);
  const held = start(); assert.equal(steps(held, 240, { jump: true }).filter((e) => e === "jump").length, 1);
});

test("a press up to 0.1 seconds after leaving an edge still jumps, and later ones don't", () => {
  for (const [late, works] of [[0, true], [3, true], [6, true], [8, false], [15, false]]) {
    const game = start(), p = game.state.player; place(game, BANK + 0.5, 3.5); until(game, () => p.air, { x: 1 }); assert.equal(p.vy <= 0, true);
    steps(game, Math.max(0, late - 1), { x: 1 }); assert.equal(steps(game, 1, { x: 1, jump: true }).includes("jump"), works, `${late} steps after`);
  }
});

test("a press up to 0.1 seconds before landing still jumps, and earlier ones don't", () => {
  const fall = () => { const game = start(); steps(game, 1, { jump: true }); return game; }, air = until(fall(), (p) => !p.air);
  for (const [early, works] of [[1, true], [3, true], [6, true], [8, false], [15, false]]) {
    const game = fall(); steps(game, air - early); steps(game, 1, { jump: true }); assert.equal(steps(game, 20).includes("jump"), works, `${early} steps before`);
  }
});

test("walking off a high edge is a fall, not a snap to the ground", () => {
  const game = start(), p = game.state.player; place(game, 9.5, 3.5); const high = game.feet(p); until(game, () => p.air, { x: 1 });
  assert.ok(high - game.feet(p) < 0.1); assert.ok(until(game, () => !p.air, { x: 1 }) > 10); assert.equal(game.feet(p), 2.5);
});

test("just short of a ledge, you pull yourself up", () => {
  const low = { ...metrics, jump: { ...metrics.jump, height: 0.8 } }, short = createGame({ levelData: room, metrics: low }); place(short, 5.5, 3.5);
  const seen = []; for (let i = 0; i < 60; i++) seen.push(...steps(short, 1, { x: 1, jump: true })); assert.ok(seen.includes("grab")); assert.equal(short.feet(short.state.player), 3.5);
  const none = createGame({ levelData: room, metrics: { ...low, jump: { ...low.jump, grab: 0 } } }); place(none, 5.5, 3.5); steps(none, 60, { x: 1, jump: true }); assert.equal(none.feet(none.state.player), 2.5);
});

test("a press in the last moments of a pull-up or a knockback still jumps", () => {
  const low = createGame({ levelData: room, metrics: { ...metrics, jump: { ...metrics.jump, height: 0.8 } } }), p = low.state.player; place(low, 5.5, 3.5);
  for (let i = 0; i < 60 && !p.grab; i++) steps(low, 1, { x: 1, jump: true }); assert.ok(p.grab); while (p.grab.t < 0.6) steps(low, 1); assert.ok(steps(low, 1, { jump: true }).length === 0); assert.ok(steps(low, 6).includes("jump"));
  const game = start(), q = game.state.player; q.push = { x: 1, z: 0, t: 0.05 }; steps(game, 1, { jump: true }); assert.ok(steps(game, 5).includes("jump"));
});

test("wherever you start from, pushing at a ledge in reach grabs it", () => {
  for (let x = 4; x < 5.7; x += 0.003) { const game = createGame({ levelData: room, metrics: { ...metrics, jump: { ...metrics.jump, height: 0.8 } } }); place(game, x, 3.5); steps(game, 45, { x: 1 }); assert.ok(steps(game, 40, { x: 1, jump: true }).includes("grab"), `from ${x}`); }
});

test("losing your last heart in mid-air drops you to the ground", () => {
  const game = createGame({ levelData: old, material, metrics }), p = game.state.player; steps(game, 8, { jump: true }); assert.ok(p.lift > 0); Object.assign(game.state, { mode: "dead", dead: 1.5 }); steps(game, 40); assert.equal(p.lift, 0); steps(game, 60); assert.equal(game.state.mode, "play");
});

test("falling into any pit, from any side, puts you back on solid ground within 2 seconds", () => {
  const level = parseLevel(room), pits = level.cells.filter((c) => c.kind === "pit"); let tried = 0;
  for (const pit of pits) for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const from = level.cells[(pit.r - dr) * level.cols + pit.c - dc]; if (from.kind !== "floor") continue; tried++;
    const game = start(), p = game.state.player; place(game, from.x, from.z); steps(game, 1);
    until(game, () => p.air, { x: dc, z: dr }); const took = until(game, () => !p.air && !p.lost); // let go, and wait
    assert.ok(took * DT < 2, `${took * DT} seconds`); const cell = game.cellAt(p.x, p.z); assert.equal(cell.kind, "floor"); assert.equal(p.lift, 0);
    steps(game, 60); assert.equal(p.air, false, "and it stays there"); assert.equal(p.hearts, metrics.player.hearts); assert.equal(game.state.stats.falls, 1);
    assert.equal(playThrough(game, { seconds: 60 }).won, true, "and can carry on");
  }
  assert.ok(tried > 10);
});

test("the landing shadow is straight below you all the time you're in the air, on whatever is there", () => {
  const over = new Set(); let n = 5; const random = () => (n = (n * 48271) % 2147483647) / 2147483647;
  for (let run = 0; run < 40; run++) {
    const game = start(), p = game.state.player, at = game.level.cells.filter((c) => c.kind === "floor"); const c = at[Math.floor(random() * at.length)]; place(game, c.x, c.z); let move = {};
    for (let i = 0; i < 400; i++) {
      if (random() < 0.05) move = { x: Math.round(random() * 2 - 1), z: Math.round(random() * 2 - 1), jump: random() < 0.6 };
      steps(game, 1, move); if (!p.air) continue;
      const s = game.shadow(), cell = game.cellAt(p.x, p.z); over.add(s.over); assert.deepEqual([s.x, s.z], [p.x, p.z]);
      if (s.over !== "pit") assert.ok(s.y <= game.feet(p) + 1e-6, "never above your feet"); assert.equal(s.y, s.over === "water" ? game.level.water : cell.height);
    }
  }
  assert.deepEqual([...over].sort(), ["ground", "pit", "water"]);
});

test("you can swim in every direction", () => {
  for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]]) {
    const game = start(), p = game.state.player; place(game, WATER + 2.5, 3.5); p.lift = 0.6; p.air = true; steps(game, 1); assert.ok(p.swim); const from = { x: p.x, z: p.z };
    steps(game, 15, { x, z }); assert.ok((p.x - from.x) * x + (p.z - from.z) * z > 0.4, `${x}, ${z}`);
  }
  const game = start(), p = game.state.player; place(game, WATER + 2.5, 3.5); steps(game, 5); const bed = game.feet(p);
  steps(game, 90, { jump: true }); const skin = game.level.water - metrics.swim.deep; assert.ok(game.feet(p) > bed + 1 && Math.abs(game.feet(p) - skin) < 0.01, "up to the surface"); assert.ok(p.swim);
  steps(game, 30); assert.ok(game.feet(p) < skin - 0.3, "and down again");
});

test("you can get in and out of the water on both sides, by swimming at the bank or by jumping out", () => {
  const level = parseLevel(room), last = Math.max(...level.cells.filter((c) => c.kind === "water").map((c) => c.c));
  for (const [bank, dir] of [[WATER - 1, 1], [last + 1, -1]]) for (let r = 1; r <= 5; r++) {
    const game = start(), p = game.state.player; place(game, bank + 0.5, r + 0.5); assert.ok(until(game, () => p.swim, { x: dir }) < 60);
    steps(game, 40, { x: dir }); assert.ok(p.swim || !p.air); until(game, () => game.cellAt(p.x, p.z).c === bank && !p.air, { x: -dir, jump: true }); assert.equal(p.lift, 0); assert.equal(p.swim, false);
  }
  const game = start(), p = game.state.player; place(game, WATER + 2.5, 3.5); steps(game, 90, { jump: true }); steps(game, 1); assert.ok(steps(game, 1, { jump: true }).includes("jump")); let top = 0; for (let i = 0; i < 40; i++) { steps(game, 1, { jump: true }); top = Math.max(top, game.feet(p)); } assert.ok(top > game.level.water, "a fresh press at the surface leaps out");
});

test("the level check fails a room with a gap that's too wide, or a ledge that's too high", () => {
  const check = (change) => { const r = structuredClone(room); change(r); return checkLevel(parseLevel(r), metrics); }, swap = (s, i, ch) => s.slice(0, i) + ch + s.slice(i + 1);
  assert.equal(check(() => {}).ok, true); const wide = room.ground[3].indexOf("oo");
  const three = check((r) => { for (let i = 1; i <= 5; i++) r.ground[i] = swap(r.ground[i], wide + 2, "o"); }); assert.equal(three.exit, false); assert.equal(three.ok, false);
  const high = check((r) => { for (let i = 1; i <= 5; i++) for (const c of [6, 7]) r.height[i] = swap(r.height[i], c, "9"); }); assert.equal(high.ok, false);
});

test("every move the level check counts on can really be made", () => {
  const level = parseLevel(room); let jumps = 0;
  for (const from of level.cells) if (from.kind === "floor") for (const to of waysFrom(level, metrics, from)) {
    if (from.exit || to.exit) continue; const game = start(), p = game.state.player, memo = {}; place(game, from.x, from.z); let there = false;
    for (let i = 0; i < 240 && !there; i++) {
      const at = game.cellAt(p.x, p.z), dx = to.x - p.x, dz = to.z - p.z, flying = p.grab || (p.air && !p.swim);
      const { move } = flying || at.i !== from.i ? { move: { x: Math.abs(dx) > 0.06 ? dx : 0, z: Math.abs(dz) > 0.06 ? dz : 0, jump: flying } } : moveTo(game, game.cellAt(from.x, from.z), game.cellAt(to.x, to.z), memo);
      game.step(DT, move); there = game.cellAt(p.x, p.z).i === to.i && (!p.air || p.swim); assert.ok(!p.lost, `${from.c},${from.r} to ${to.c},${to.r}: fell`);
    }
    assert.ok(there, `${from.c},${from.r} to ${to.c},${to.r}`); if (Math.abs(to.c - from.c) + Math.abs(to.r - from.r) > 1) jumps++;
  }
  assert.ok(jumps > 50);
});

test("nobody can jump further than the level check thinks is possible", () => {
  let n = 99, landed = 0; const random = () => (n = (n * 48271) % 2147483647) / 2147483647;
  for (const [levelData, m] of [[room, null], [old, material]]) for (let run = 0; run < 250; run++) {
    const game = createGame({ levelData, material: m, metrics }), { level } = game, p = game.state.player; game.state.enemies = [];
    const floors = level.cells.filter((c) => c.kind === "floor" && !c.exit), c = floors[Math.floor(random() * floors.length)]; place(game, c.x, c.z);
    let from = game.cellAt(p.x, p.z), move = {}, swam = false;
    for (let i = 0; i < 400 && game.state.mode === "play"; i++) {
      if (random() < 0.04) { const a = random() * 6.283; move = { x: Math.cos(a), z: Math.sin(a) }; if (random() < 0.5) move = { x: Math.sign(move.x), z: 0 }; }
      const lip = p.away >= 0.08 && p.away < 0.1; steps(game, 1, { ...move, jump: p.air ? !p.holding || p.vy > 0 || lip : random() < 0.1 }); // mostly full jumps, often at the last moment
      if (p.lost || p.push) { from = null; continue; } if (p.swim) { swam = true; continue; } if (p.air) continue;
      const at = game.cellAt(p.x, p.z); if (from && !swam && at !== from) { assert.ok(waysFrom(level, metrics, from, new Set(), true).has(at), `${level.id}: ${from.c},${from.r} to ${at.c},${at.r}`); landed++; } from = at; swam = false;
    }
  }
  assert.ok(landed > 1000, `${landed}`);
});

test("in the ironworks, jumping gets nobody past the ledge or the canal", () => {
  const ways = (x, z) => { const game = createGame({ levelData: old, material, metrics }), p = game.state.player; game.state.enemies = []; place(game, x, z); for (let i = 0; i < 900; i++) steps(game, 1, { x: 1, z: i % 300 < 100 ? 0 : i % 300 < 200 ? 0.4 : -0.4, jump: i % 41 < 30 }); return p; };
  assert.equal(ways(5.5, 5.5).ground, 0); assert.ok(ways(11, 5.5).x < 13);
});

test("a scripted player finishes the room", () => { const run = playThrough(start(), { seconds: 60 }); assert.equal(run.won, true, run.why); assert.ok(run.log.some((e) => e.type === "splash")); assert.ok(!run.log.some((e) => e.type === "lost")); });

test("saving in mid-air over a pit, in the water or while falling brings you back to solid ground", () => {
  const spots = []; const game = start(), p = game.state.player; place(game, BANK + 0.5, 3.5); steps(game, 1); until(game, () => game.cellAt(p.x, p.z).kind === "pit", { x: 1 }); spots.push(game.toSave());
  place(game, WATER - 0.5, 3.5); Object.assign(p, { lift: 0, air: false }); steps(game, 1); until(game, () => p.swim, { x: 1 }); steps(game, 30, { x: 1 }); spots.push(game.toSave());
  for (const saved of spots) { const back = start({ save: readSave(JSON.stringify(saved), room.id) }), q = back.state.player; assert.equal(back.cellAt(q.x, q.z).kind, "floor"); steps(back, 30); assert.equal(q.air, false); assert.equal(playThrough(back, { seconds: 60 }).won, true); }
});

test("enemies stay out of pits and water", () => {
  const levelData = { schema_version: 1, id: "t", title: "t", water_level: 1, legend: { "#": "wall", ".": "floor", P: "player", E: "enemy", X: "exit", o: "pit", w: "water" }, ground: ["##########", "#P.o.E.w.#", "#..o...w.#", "#..o...wX#", "##########"], height: ["3333333333", "3111111013", "3111111013", "3111111013", "3333333333"] };
  for (const x of [2.5, 8.5]) { const game = createGame({ levelData, metrics }), e = game.state.enemies[0]; place(game, x, 2.5); for (let i = 0; i < 1200; i++) { if (e.phase === "sleep" || e.phase === "return") Object.assign(e, { phase: "chase" }); game.state.player.hearts = 4; steps(game, 1); assert.equal(game.cellAt(e.x, e.z).kind, "floor"); } }
});

test("no amount of button mashing in the room can leave you stuck", () => {
  for (const seed of seeds(Number(process.env.SEEDS ?? 150))) {
    let n = seed * 7919, move = {}, jump = false; const random = () => (n = (n * 48271) % 2147483647) / 2147483647, game = start(), p = game.state.player; playThrough(game, { seconds: random() * 12 });
    for (let t = 0; t < 15 && game.state.mode === "play"; t += DT) {
      if (random() < 0.05) move = { x: Math.round(random() * 2 - 1), z: Math.round(random() * 2 - 1) }; if (random() < 0.08) jump = !jump;
      steps(game, 1, { ...move, jump }); const where = `seed ${seed} at ${t.toFixed(2)}s`;
      assert.ok([p.x, p.z, p.lift, p.vy, p.ground].every(Number.isFinite) && p.lift >= 0, where); assert.ok(!game.solid(game.cellAt(p.x, p.z)), where);
    }
    const after = playThrough(game, { seconds: 90 }); assert.equal(after.won || game.state.mode === "won", true, `seed ${seed}: ${after.why}, at ${p.x.toFixed(2)}, ${p.z.toFixed(2)}`);
  }
});

test("turning the view turns the controls with it, and four turns come back round", () => {
  const right = [0, 1, 2, 3].map((q) => toWorld({ x: 1, z: 0 }, q)).map((v) => [v.x + 0, v.z + 0]); assert.deepEqual(right, [[1, 0], [0, -1], [-1, 0], [0, 1]]);
  for (let q = 0; q < 4; q++) { const v = { x: 0.6, z: -0.8 }, back = toScreen(toWorld(v, q), q); assert.ok(Math.hypot(back.x - v.x, back.z - v.z) < 1e-9); }
});

test("turning the view while walking doesn't change where you're going until you steer", () => {
  const steer = createSteering(), way = (m, q) => { const v = steer(m, q); return [v.x + 0, v.z + 0]; }, right = { x: 1, z: 0 };
  assert.deepEqual(way(right, 0), [1, 0]); assert.deepEqual(way(right, 1), [1, 0]); assert.deepEqual(way(right, 2), [1, 0]);
  assert.deepEqual(way({ x: 0, z: 1 }, 2), [0, -1]); assert.deepEqual(way(right, 2), [-1, 0]); // steering, then back
  assert.deepEqual(way(right, 3), [-1, 0]); assert.deepEqual(way({ x: 0, z: 0 }, 3), [0, 0]); assert.deepEqual(way(right, 3), [0, 1]); // letting go
});

test("the power room starts with every power, can be finished, and starts afresh with them too", () => {
  const levelData = read("levels/power_room"), level = parseLevel(levelData, material), check = checkLevel(level, metrics); assert.deepEqual([check.ok, check.order, check.traps], [true, [], []]);
  for (let i = 0; i < 20; i++) {
    const game = createGame({ levelData, material, metrics }); assert.deepEqual(game.state.unlocked, ["block", "shape", "break"]); if (i % 2) game.lighten(true);
    const run = playThrough(game, { seconds: 120, react: (i % 5) * 0.05 }); assert.equal(run.won, true, run.why); assert.equal(game.state.stats.asked, 0); for (const does of ["block", "bridge", "strip", "gate"]) assert.ok(run.log.some((e) => e.type === does), does);
  }
  const back = createGame({ levelData, material, metrics }); place(back, 7.5, 4.6); steps(back, 1); assert.ok(back.usePower("break", { x: 7.5, z: 3.5 }).does === "crumble"); assert.equal(createGame({ levelData, material, metrics, save: readSave(JSON.stringify(back.toSave()), "power_room") }).state.unlocked.length, 3);
});
