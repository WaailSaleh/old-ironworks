import test from "node:test";
import assert from "node:assert/strict";
import { createGame, parseLevel, checkLevel, solveLevel, readSave } from "../src/rules.js";
import { storey, packFloor, ride } from "../src/storeys.js";
import { read } from "./data.mjs";

const source = read("levels/mine"), material = read("materials/sodium"), metrics = read("metrics");
const nine = ["bubble", "stream", "drift", "root", "dash", "burst", "block", "shape", "break"];
const all = Object.entries(read("powers")).filter(([, data]) => data.name).map(([id]) => id);
const floor = (index) => storey(source, { floor: index }, null, source.id);
const act = (g, id) => g.usePower(id, g.autoAim(id)).does;
const wait = (g, n = 30) => { for (let i = 0; i < n; i++) g.step(1 / 60); };
const at = (g, c, r) => g.cellAt(c + 0.5, r + 0.5);
function walk(g, c, r) {
  const p = g.state.player;
  for (let i = 0; i < 600; i++) {
    const dx = c + 0.5 - p.x, dz = r + 0.5 - p.z, d = Math.hypot(dx, dz);
    if (d < 0.05 || g.state.mode !== "play") return;
    g.step(1 / 60, { x: dx / d, z: dz / d });
  }
  assert.fail("Stuck at " + [p.x,p.z] + " heading to " + [c,r]);
}
function study(g, id) {
  assert.ok(g.openStudy());
  assert.equal(g.state.study.layer.power, id);
  for (const tool of ["strike", "heat", "look"]) g.runTest(tool);
  assert.ok(g.startQuiz());
  while (g.state.study.phase === "quiz") {
    assert.equal(g.answer(g.state.study.question.right), true);
    g.next();
  }
  g.closeStudy();
  wait(g);
}

// Use the real floor packer and only carry the powers that the preceding trip supplied.
function visit(unlocked = nine, bag = {}) {
  let save = null;
  const load = () => createGame({ levelData: floor(save?.floor ?? 0), material, metrics,
    materials: read("game").materials, carried: { unlocked, inventory: bag }, save });
  const resume = (g, to) => {
    save = packFloor(g.level, save, g.toSave());
    if (to !== undefined) {
      assert.equal(g.atLift()?.to, to);
      save = ride(source, save, to);
    }
    save = readSave(JSON.stringify(save), source.id);
    return load();
  };
  const start = load();
  wait(start);
  assert.ok(start.skipTalk());
  wait(start);
  return { start, resume };
}

test("the shelf and works require all three lessons, even with perfect jumps and every other power", () => {
  assert.deepEqual(source.brings, nine);
  assert.deepEqual(floor(1).brings, [...nine, "lamp", "transfer"]);
  for (const [i, order, required] of [[0, ["lamp","transfer"], ["lamp","transfer"]], [1, ["pebble"], ["pebble","transfer"]]]) {
    const level = parseLevel(floor(i), material), route = checkLevel(level, metrics);
    assert.equal(route.ok, true);
    assert.deepEqual(route.order, order);
    for (const omit of required) {
      const other = { ...level, brings: all.filter(id => id !== omit) };
      assert.equal(solveLevel(other, metrics, omit, true).exit, false, omit);
    }
  }
});

test("walk the studs, take both cage rides and use both heat pairs, with all 20 bag spaces filled", () => {
  const { start, resume } = visit(nine, { iron: metrics.carry });
  let g = start;
  assert.equal(g.closed(), true);
  walk(g, 7, 17);
  study(g, "lamp");
  assert.equal(act(g, "lamp"), "lamp");
  for (const [c,r] of g.level.props.find(p => p.kind === "studTrail").cells) {
    walk(g, c, r);
    if (c === 17 && r === 20) {
      g = resume(g);
      assert.equal(g.state.lit, true);
    }
  }
  assert.equal(g.state.stats.falls, 0);
  walk(g, 26, 17);
  study(g, "transfer");
  walk(g, 28, 17);
  assert.equal(act(g, "transfer"), "pull");
  g = resume(g);
  assert.equal(g.state.link, null);
  assert.ok(g.closed());
  assert.equal(act(g, "transfer"), "pull");
  wait(g);
  assert.equal(g.state.link.cell.kind, "scald");
  assert.equal(g.target("transfer", g.autoAim("transfer")).end.cell.puddle, true);
  assert.equal(act(g, "transfer"), "push");
  assert.equal(g.closed(), false);
  walk(g, 35, 17);
  g = resume(g, 1);
  assert.deepEqual(g.state.unlocked, [...nine, "lamp", "transfer"]);
  assert.equal(g.level.foe.kind.id, "brineback");
  assert.equal(g.level.hooks.length, 0);
  assert.equal(g.level.gloomy.length, 0);
  g = resume(g, 0);
  assert.ok(at(g, 31, 17).broken);
  g = resume(g, 1);
  walk(g, 6, 7);
  study(g, "pebble");
  assert.equal(g.state.stats.firstTry, 9);
  assert.deepEqual(g.state.unlocked, [...nine, "lamp", "transfer", "pebble"]);
  walk(g, 10, 7);
  walk(g, 10, 12);
  walk(g, 21, 12);
  walk(g, 21, 6);
  assert.ok(g.state.enemies[0].alive);
  assert.equal(act(g, "pebble"), "toss");
  wait(g, 60);
  assert.ok(at(g, 24, 9).broken);
  walk(g, 21, 7);
  walk(g, 30, 7);
  assert.equal(act(g, "transfer"), "pull");
  assert.equal(g.state.link.cell.kind, "fire");
  wait(g);
  assert.equal(g.target("transfer", g.autoAim("transfer")).end.cell.kind, "frozen");
  assert.equal(act(g, "transfer"), "push");
  g = resume(g);
  assert.ok(at(g, 32, 7).broken && at(g, 24, 7).broken);
  assert.ok(g.closed());
  walk(g, 34, 7);
  g = resume(g);
  assert.equal(g.state.talk?.scene.id, "mine.housing");
  assert.equal(g.skipTalk(), false);
  assert.equal(g.talkOn(), false);
  assert.ok(g.closed());
  assert.ok(g.talkOn(0));
  assert.equal(g.talkOn(0), false);
  g = resume(g);
  assert.equal(g.closed(), false);
  assert.equal(g.state.seen.filter(id => id === "mine.housing").length, 1);
  assert.equal(g.state.inventory.iron, metrics.carry);
  walk(g, 36, 7);
  assert.equal(g.state.mode, "won");
  assert.ok(g.state.enemies[0].alive);
});

test("a fall in darkness restores solid footing and the lamp, even across reload", () => {
  const { start: g, resume } = visit();
  walk(g, 7, 17);
  study(g, "lamp");
  act(g, "lamp");
  for (let i = 0; i < 120 && !g.state.player.lost; i++) g.step(1 / 60, { x: 1, z: 0 });
  assert.ok(g.state.player.lost);
  const back = resume(g);
  wait(g, 60);
  for (const game of [g, back]) {
    assert.equal(game.state.lit, true);
    assert.equal(game.state.player.lost, 0);
    assert.equal(game.cellAt(game.state.player.x, game.state.player.z).kind, "floor");
    walk(game, 9, 17);
    walk(game, 9, 20);
    walk(game, 17, 20);
    assert.equal(game.state.stats.falls, 1);
  }
});

test("the refused crossings need Wire, then the dry stair stays open without a second reward", () => {
  const shelf = floor(0);
  // Use the dispatch scene itself as the destination so the solver checks all cells in reach of it.
  const window = parseLevel({ ...shelf, exit_needs: "seen:mine.dispatch", brings: all.filter(id => id !== "wire") }, material);
  assert.equal(solveLevel(window, metrics, "wire", true).exit, false);
  assert.equal(solveLevel({ ...window, brings: all }, metrics).exit, true);
  const { start, resume } = visit(all);
  let g = start;
  walk(g, 4, 17);
  walk(g, 4, 13);
  assert.equal(act(g, "wire"), "wire");
  wait(g, 80);
  assert.equal(g.state.talk?.scene.id, "mine.dispatch");
  assert.ok(g.talkOn());
  g = resume(g);
  assert.equal(g.skipTalk(), false);
  assert.equal(at(g, 8, 4).broken, false);
  assert.ok(g.talkOn(0));
  g = resume(g);
  assert.ok(at(g, 8, 4).broken && at(g, 9, 4).broken);
  walk(g, 8, 3);
  walk(g, 8, 17);
  assert.equal(g.state.seen.filter(id => id === "mine.dispatch").length, 1);
  assert.equal(g.state.stats.falls, 0);
  assert.ok(g.closed());
});

for (const dry of [false, true]) test("after an early win and a reload, break the salt with " + (dry ? "one dry Bubble burst" : "the permanent pool"), () => {
  const load = save => createGame({ levelData: floor(1), material, metrics, carried: { unlocked: all }, save });
  const reload = g => load(readSave(JSON.stringify(g.toSave()), source.id));
  let g = load();
  // Resume with the same enemy fields the game saves after a kill.
  const won = g.toSave();
  Object.assign(won.enemies[0], { alive: false, hp: 0 });
  g = load(won);
  assert.equal(g.state.enemies[0].alive, false);
  walk(g, 4, 7);
  walk(g, 4, 2);
  assert.equal(g.state.talk?.scene.id, "mine.rack");
  assert.ok(g.talkOn());
  walk(g, 4, 7);
  walk(g, 20, 7);
  assert.ok(g.state.seen.includes("mine.rack"));
  walk(g, 20, dry ? 9 : 6);
  walk(g, 21, dry ? 9 : 6);
  if (dry) {
    assert.equal(act(g, "bubble"), "pocket");
    g = reload(g);
    assert.deepEqual(g.state.pockets, []);
    assert.equal(at(g, 24, 9).broken, false);
    walk(g, 20, 9);
    walk(g, 21, 9);
    assert.equal(act(g, "bubble"), "pocket");
    const pocket = g.state.pockets[0];
    assert.equal(g.cellAt(pocket.x, pocket.z), at(g, 23, 9));
    wait(g, 90);
  } else {
    const target = g.autoAim("pebble");
    assert.equal(g.cellAt(target.x, target.z).puddle, true);
  }
  assert.equal(act(g, "pebble"), "toss");
  wait(g, 420);
  const events = g.takeEvents().map(e => e.type);
  assert.equal(events.filter(v => v === "paired").length, Number(dry));
  assert.equal(events.filter(v => v === "splosh").length, 1);
  assert.equal(events.filter(v => v === "breach").length, 1);
  g = reload(g);
  assert.ok(at(g, 24, 5).broken && at(g, 24, 9).broken);
  assert.equal(g.state.enemies[0].alive, false);
  assert.ok(at(g, 23, 5).puddle);
  assert.equal(g.closed(), true);
});
