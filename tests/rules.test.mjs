import { seeds } from "./seeds.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { createGame, parseLevel, checkLevel, readSave } from "../src/rules.js";
import { playThrough } from "./player.mjs";
import { read, list, secondMaterial } from "./data.mjs";

const metrics = read("metrics"), first = read(`levels/${read("game").old_level}`), material = read(`materials/${first.material}`);
const start = (more = {}) => createGame({ levelData: first, material, metrics, ...more });
const nothing = { x: 0, z: 0 };
const place = (game, x, z) => { const p = game.state.player; Object.assign(p, { x, z }); p.ground = game.top(game.cellAt(x, z)); };
const wait = (game, seconds, move = nothing) => { for (let t = 0; t < seconds; t += 1 / 60) game.step(1 / 60, move); return game.takeEvents().map((e) => e.type); };
const give = (game, ...powers) => { game.state.unlocked.push(...powers); game.state.selected = powers[0]; };

for (const name of list("levels")) test(`${name} can be finished, and needs every power`, () => {
  const data = read(`levels/${name}`), result = checkLevel(parseLevel(data, data.material ? read(`materials/${data.material}`) : null), metrics);
  assert.equal(result.exit, true, "the exit can't be reached"); assert.deepEqual(result.skippable, [], "a power can be skipped"); assert.deepEqual(result.traps, [], "there's a spot you can't get out of"); assert.equal(result.ok, true);
});

test("the level check fails when any two study objects swap places", () => {
  const marks = Object.entries(first.legend).filter(([, v]) => material.layers.some((l) => l.study_object === v)).map(([k]) => k);
  for (const a of marks) for (const b of marks) if (a < b) {
    const swapped = { ...first, ground: first.ground.map((row) => [...row].map((c) => (c === a ? b : c === b ? a : c)).join("")) };
    assert.equal(checkLevel(parseLevel(swapped, material), metrics).ok, false, `swapping ${a} and ${b} should break the level`);
  }
});

test("a scripted player finishes the level, even with slow reactions and wrong answers", () => {
  for (const how of [{}, { react: 0.25 }, { react: 0.45 }, { missFirst: 4 }, { dodge: false }]) {
    const game = start(), run = playThrough(game, how);
    assert.equal(run.won, true, `${JSON.stringify(how)}: ${run.why}`);
    assert.deepEqual(game.state.unlocked, ["block", "shape", "break"]);
  }
});

test("a player who dodges isn't hit", () => { const run = playThrough(start(), { react: 0.25 }); assert.equal(run.log.filter((e) => e.type === "hurt").length, 0); });

test("wrong answers never unlock a power, and each one brings a different question", () => {
  const game = start(), s = game.level.studies[0]; place(game, s.x, s.z + 1); wait(game, 0.1);
  assert.equal(game.openStudy(), true); assert.equal(game.startQuiz(), false, "the quiz can't start before the tests are done");
  for (const t of ["strike", "heat", "look"]) game.runTest(t);
  assert.equal(game.startQuiz(), true);
  let last = null;
  for (let i = 0; i < 40; i++) { const q = game.state.study.question; assert.notEqual(q.id, last); last = q.id; assert.equal(game.answer((q.right + 1) % 4), false); assert.equal(game.answer(q.right), null, "one try per question"); game.next(); }
  assert.deepEqual(game.state.unlocked, []); assert.equal(game.state.study.phase, "quiz");
  for (let i = 0; i < 3; i++) { game.answer(game.state.study.question.right); game.next(); }
  assert.deepEqual(game.state.unlocked, ["block"]);
});

test("leaving halfway keeps what you've seen but not the power", () => {
  const game = start(), s = game.level.studies[0]; place(game, s.x, s.z + 1); wait(game, 0.1); game.openStudy(); game.runTest("strike"); game.closeStudy();
  assert.deepEqual(game.state.unlocked, []); wait(game, 0.1); game.openStudy(); assert.equal(game.testsLeft().length, 2);
});

test("progress survives saving and reloading after every single step", () => {
  let game = start(), reloads = 0;
  for (let i = 0; i < 60 && game.state.mode !== "won"; i++) {
    playThrough(game, { seconds: 1 }); if (game.state.mode === "won") break;
    if (game.state.mode === "study") continue;
    const before = game.toSave(), saved = readSave(JSON.stringify(before), first.id); assert.ok(saved);
    game = start({ save: saved }); reloads++; assert.deepEqual(game.toSave(), before);
  }
  assert.equal(game.state.mode, "won"); assert.ok(reloads > 8);
});

test("a broken, old or foreign save is ignored", () => {
  for (const text of [null, "", "not json", "{}", '{"schema_version":0,"level":"iron_01"}', JSON.stringify({ ...start().toSave(), level: "other" })]) assert.equal(readSave(text, first.id), null);
});

test("block: gets you up a ledge you can't climb, from in front of it or right against it", () => {
  for (const x of [6.4, 7.5]) {
    const game = start(); place(game, x, 5.5); wait(game, 1, { x: 1, z: 0 }); assert.ok(game.state.player.x < 8, "the ledge should stop you");
    place(game, x, 5.5); give(game, "block"); assert.equal(game.usePower("block", { x: 8.6, z: 5.5 }).does, "block"); wait(game, 1.5, { x: 1, z: 0 }); assert.ok(game.state.player.x > 9, `standing at ${x}`);
  }
});

test("block: pointing at or past a ledge raises its foot, even while standing on another block", () => {
  const game = start(); give(game, "block"); place(game, 6.5, 5.5); const foot = game.cellAt(7.5, 5.5);
  for (const x of [8.5, 9.4]) { assert.deepEqual(game.target("block", { x, z: 5.5 }).cells, [foot]); game.cellAt(6.5, 5.5).block = true; place(game, 6.5, 5.5); assert.deepEqual(game.target("block", { x, z: 5.5 }).cells, [foot], "from on top of a block"); }
  foot.block = 1; assert.equal(game.target("block", { x: 7.5, z: 5.5 }).does, "block"); foot.block = metrics.powers.block.stack; assert.equal(game.target("block", { x: 7.5, z: 5.5 }).does, "lower", "one more brings a full stack down");
});

test("you can walk back down off a ledge and carry on", () => {
  const game = start(); place(game, 9.5, 5.5); wait(game, 0.8, { x: -1, z: 0 }); assert.ok(game.state.player.x < 7, `stuck at ${game.state.player.x}`); assert.equal(game.state.player.ground, 0);
  place(game, 9.5, 5.5); while (game.state.player.ground > 0) game.step(1 / 60, { x: -1, z: 0 }); // stop right at the edge, then try each way out
  wait(game, 0.3); assert.ok(game.state.player.x <= 8 - metrics.player.radius + 0.001, "you should slide clear of the edge");
  const z = game.state.player.z; wait(game, 0.5, { x: 0, z: 1 }); assert.ok(game.state.player.z > z + 1, "and walk along its foot"); wait(game, 0.5, { x: 1, z: 0 }); assert.ok(game.state.player.x < 8, "but not climb back without a block");
});

test("you can't get wedged in the corner between two ledges", () => {
  const game = start(); place(game, 8.95, 6.24); wait(game, 0.4); const { x, z } = game.state.player, r = metrics.player.radius; assert.ok(x <= 9 - r + 0.001 && z >= 6 + r - 0.001, `still at ${x}, ${z}`);
});

test("shape: bridges the canal, and only once it's unlocked", () => {
  const game = start(); place(game, 11.5, 5.5); assert.equal(game.usePower("shape", { x: 13.5, z: 5.5 }), null);
  wait(game, 1, { x: 1, z: 0 }); assert.ok(game.state.player.x < 13, "the canal should stop you");
  give(game, "shape"); assert.equal(game.usePower("shape", { x: 13.5, z: 5.5 }).does, "bridge"); wait(game, 1.5, { x: 1, z: 0 }); assert.ok(game.state.player.x > 15);
});

test("break: crumbles the thing that taught it, not the others, and that doesn't count as the gate", () => {
  let game = start(); const [ore, , beam] = game.level.studies; give(game, "block", "shape", "break");
  place(game, ore.x, ore.z + 1.4); assert.deepEqual([game.usePower("break", ore).ok, game.target("break", ore).why], [false, "object"]);
  game.state.cool = 0; place(game, beam.x, beam.z + 1.4); wait(game, 0.1); assert.equal(game.state.near, beam); assert.equal(game.usePower("break", beam).does, "crumble"); wait(game, 0.1);
  assert.equal(game.state.near, null); assert.equal(game.solid(beam.cell), false); assert.notEqual(game.goalNow().until, "exit");
  game.state.unlocked = ["block", "shape", "break"]; game = start({ save: JSON.parse(JSON.stringify(game.toSave())) }); assert.equal(game.level.studies[2].cell.broken, true);
});

test("a power that can't work says why", () => {
  const game = start(); give(game, "block", "shape", "break"); const why = (power, x, z) => { const t = game.target(power, { x, z }); return [t.does, t.why ?? null]; };
  place(game, 11.5, 5.5); assert.deepEqual(why("block", 13.5, 5.5), ["nothing", "water"]); assert.deepEqual(why("break", 11.5, 6.5), ["nothing", "other"]); place(game, 9.5, 4.5); assert.deepEqual(why("block", 9.5, 2.5), ["nothing", "wall"]);
  place(game, 22.5, 3.6); assert.deepEqual(why("block", 22.5, 2.5), ["nothing", "gate"]); assert.deepEqual(why("shape", 22.5, 2.5), ["nothing", "other"]);
  game.state.enemies[0].armoured = false; assert.deepEqual(why("break", 22.5, 5.5), ["nothing", "bare"]);
});

test("walking at the edge of an opening slips you through it", () => {
  for (const x of [22.08, 23.92]) { const game = start(); game.state.enemies = []; place(game, x, 3.6); for (const c of game.level.cells) if (c.kind === "gate") c.broken = true; wait(game, 1.5, { x: 0, z: -1 }); assert.equal(game.state.mode, "won", `from ${x}`); }
});

test("closing the study panel gives you a moment, without counting as being hurt", () => {
  const game = start(), s = game.level.studies[0]; place(game, s.x, s.z + 1); wait(game, 0.1); game.openStudy(); game.closeStudy(); assert.equal(game.state.player.hurt, 0); assert.ok(game.state.player.safe > 0);
});

test("break: opens the whole gate", () => {
  const game = start(); place(game, 22.5, 3.6); give(game, "break"); assert.equal(game.usePower("break", { x: 22.5, z: 2.5 }).does, "gate");
  assert.ok(game.level.cells.filter((c) => c.kind === "gate").every((c) => c.broken)); game.state.enemies = []; wait(game, 1.5, { x: 0, z: -1 }); assert.equal(game.state.mode, "won");
});

test("armour stops swords and spikes until break strips it", () => {
  const game = start(), foe = game.state.enemies[0]; place(game, foe.x - 1.3, foe.z); give(game, "shape", "block", "break");
  game.swing(foe); assert.equal(foe.hp, metrics.enemy.health); assert.equal(foe.armoured, true); game.state.cool = 0; game.usePower("block", foe); assert.equal(foe.hp, metrics.enemy.health);
  game.state.cool = 0; assert.equal(game.usePower("break", foe).does, "strip"); game.state.swung = 0; game.swing(foe); assert.equal(foe.hp, metrics.enemy.health - 1);
  game.state.cool = 0; game.usePower("block", foe); assert.equal(foe.hp, metrics.enemy.health - 2);
});

test("a charge smashes into a raised block instead of into you", () => {
  const game = start(), foe = game.state.enemies[0]; Object.assign(foe, { x: 20.5, z: 5.5, phase: "charge", t: metrics.enemy.charge_time, dir: { x: -1, z: 0 } });
  place(game, 17.8, 5.5); game.cellAt(18.5, 5.5).block = true; game.state.blocks.push(game.cellAt(18.5, 5.5).i);
  const seen = wait(game, 0.5); assert.ok(seen.includes("crash")); assert.ok(!seen.includes("hurt")); assert.equal(game.cellAt(18.5, 5.5).block, 0); assert.equal(foe.phase, "stagger");
});

test("losing every heart puts you back where you last proved something", () => {
  const game = start(), foe = game.state.enemies[0]; game.state.checkpoint = { x: 17.5, z: 3.5 }; place(game, 20, 5.5); game.state.player.hearts = 1;
  Object.assign(foe, { phase: "charge", t: 0.45, dir: { x: -1, z: 0 } }); const seen = wait(game, 3);
  assert.ok(seen.includes("fell") && seen.includes("respawn")); assert.equal(game.state.player.hearts, metrics.player.hearts); assert.deepEqual([game.state.player.x, game.state.player.z], [17.5, 3.5]); assert.equal(game.state.stats.falls, 1);
});

test("the enemy gives up if you run, and goes home to sleep", () => {
  const game = start(), foe = game.state.enemies[0]; give(game, "shape"); for (const c of game.level.cells) if (c.kind === "gap") c.bridge = true;
  place(game, 20.6, 5.5); wait(game, 1.2); assert.notEqual(foe.phase, "sleep"); game.state.player.hearts = 4;
  place(game, 11.5, 5.5); wait(game, 12); assert.equal(foe.phase, "sleep"); assert.ok(Math.hypot(foe.x - foe.home.x, foe.z - foe.home.z) < 0.3);
});

test("the enemy never leaves its own floor", () => {
  const game = start(), foe = game.state.enemies[0]; give(game, "shape"); for (const c of game.level.cells) if (c.kind === "gap") c.bridge = true;
  place(game, 4.5, 5.5); foe.phase = "chase"; for (let t = 0; t < 40; t += 1 / 60) { game.step(1 / 60, nothing); assert.equal(game.cellAt(foe.x, foe.z).height, 1); }
});

test("a second material works as data alone", () => {
  const { material: other, level } = secondMaterial(first), game = createGame({ levelData: level, material: other, metrics }), run = playThrough(game);
  assert.equal(run.won, true, run.why); assert.equal(game.state.learned.length, 9); assert.ok(game.state.learned.every((id) => id.startsWith("testglass")));
});

test("no amount of button mashing can leave you stuck", () => {
  for (const seed of seeds(Number(process.env.SEEDS ?? 150))) { // SEEDS=5000 for a longer soak
    let n = seed * 7919; const random = () => (n = (n * 48271) % 2147483647) / 2147483647, game = start({ random }), { state, level } = game;
    playThrough(game, { seconds: random() * 16 }); // get to some random point in the level
    let move = nothing, jump = false;
    for (let t = 0; t < 25 && state.mode !== "won"; t += 1 / 60) {
      if (random() < 0.05) move = { x: Math.round(random() * 2 - 1), z: Math.round(random() * 2 - 1) };
      if (state.mode === "play" && state.unlocked.length && random() < 0.06) { const p = state.player; game.usePower(state.unlocked[Math.floor(random() * state.unlocked.length)], { x: p.x + random() * 8 - 4, z: p.z + random() * 8 - 4 }); }
      if (random() < 0.05) game.swing({ x: state.player.x + random() * 4 - 2, z: state.player.z + random() * 4 - 2 });
      if (random() < 0.004) game.openStudy(); if (state.mode === "study" && random() < 0.05) { if (state.study.phase === "quiz" && state.study.question.picked === null) game.answer(Math.floor(random() * 4)); else game.closeStudy(); }
      if (random() < 0.08) jump = !jump;
      game.step(1 / 60, { ...move, jump });
      const p = state.player, where = `seed ${seed} at ${t.toFixed(2)}s`;
      assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z), where); assert.ok(!game.solid(game.cellAt(p.x, p.z)), `${where}: inside something solid`);
      assert.ok(p.hearts >= 0 && p.hearts <= metrics.player.hearts, where); assert.ok(state.blocks.length <= metrics.powers.block.max_blocks, `${where}: too many blocks`);
      for (const e of state.enemies) if (e.alive) assert.ok(!game.solid(game.cellAt(e.x, e.z)), `${where}: the enemy is inside something solid`);
    }
    if (state.mode === "study") game.closeStudy();
    const after = playThrough(game, { seconds: 120, react: 0.2 });
    assert.equal(after.won, true, `seed ${seed}: stuck afterwards. ${after.why}. You're at ${state.player.x.toFixed(2)}, ${state.player.z.toFixed(2)}, blocks at ${state.blocks.map((i) => `${level.cells[i].c},${level.cells[i].r}`)}`);
  }
});

test("the parallel checks cover every original seed once", () => {
  for (const limit of [1, 100, 5000, Math.ceil(5000 / 3), Math.ceil(5000 / 3) / 5]) {
    const all = Array.from({ length: 8 }, (_, index) => [...seeds(limit, index, 8)]).flat().sort((a, b) => a - b);
    assert.deepEqual(all, Array.from({ length: Math.floor(limit) }, (_, i) => i + 1));
  }
  assert.throws(() => [...seeds(5000, 8, 8)]);
});
