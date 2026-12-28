// What carries between places, what stays behind, and what a reload brings back.
import test from "node:test";
import assert from "node:assert/strict";
import { createGame, readSave, SAVE_VERSION } from "../src/rules.js";
import { newJourney, readJourney, fromOldSave, keepPlace, openPlace, startOver } from "../src/journey.js";
import { playThrough } from "./player.mjs";
import { read, list, secondMaterial } from "./data.mjs";

const metrics = read("metrics"), { start, places } = read("map"), first = read(`levels/${read("game").old_level}`), material = read(`materials/${first.material}`), talk = read("levels/speech_room");
const still = { x: 0, z: 0 }, wait = (game, seconds, move = still) => { for (let t = 0; t < seconds; t += 1 / 60) game.step(1 / 60, move); return game.takeEvents(); };
const again = (game, levelData, m = null) => createGame({ levelData, material: m ?? undefined, metrics, save: readSave(JSON.stringify(game.toSave()), levelData.id) });
const chat = (more) => createGame({ levelData: talk, metrics, ...more });
const second = { ...structuredClone(first), id: "second_place" };

test("what you know comes with you, and what you built stays where it was", () => {
  const one = createGame({ levelData: first, material, metrics }); assert.equal(playThrough(one, {}).won, true);
  let trip = keepPlace(newJourney(start), one.toSave()); trip = readJourney(JSON.stringify(trip), start);
  assert.deepEqual(trip.carried.unlocked, ["block", "shape", "break"]);
  const two = createGame({ levelData: second, material, metrics, ...openPlace(trip, "second_place") });
  assert.deepEqual(two.state.unlocked, ["block", "shape", "break"]); assert.ok(!two.level.cells.some((c) => c.bridge), "the bridge came along"); assert.ok(two.state.enemies.every((e) => e.alive), "a fresh place has its own enemies");
  trip = keepPlace(trip, two.toSave());
  const back = createGame({ levelData: first, material, metrics, ...openPlace(trip, first.id) });
  assert.ok(back.level.cells.some((c) => c.bridge), "the bridge is gone"); assert.ok(back.state.enemies.every((e) => !e.alive), "the enemy came back"); assert.equal(back.state.mode, "play", "a finished place can be walked round again");
});

test("starting a place over keeps what you brought and forgets what you learned there", () => {
  const brought = { unlocked: ["drift"], learned: ["elsewhere.1"], selected: "drift", uses: { drift: 4 }, seen: ["elsewhere.hello"] };
  const game = createGame({ levelData: first, material, metrics, carried: brought }); assert.deepEqual(game.state.unlocked, ["drift"]); assert.equal(playThrough(game, {}).won, true);
  const trip = startOver(keepPlace({ ...newJourney(start), carried: brought }, game.toSave()), first.id);
  assert.deepEqual(trip.carried.unlocked, ["drift"]); assert.deepEqual(trip.carried.learned, ["elsewhere.1"]); assert.deepEqual(trip.carried.seen, ["elsewhere.hello"]); assert.equal(trip.carried.selected, "drift"); assert.equal(trip.places[first.id], undefined);
});

test("a save from before the map is carried over", () => {
  const game = createGame({ levelData: first, material, metrics }); Object.assign(game.state, { unlocked: ["block"], selected: "block" });
  const { done, uses, seen, arrived, study, talk: t, taught, scenes, ...rest } = game.toSave(), trip = fromOldSave(JSON.stringify({ ...rest, schema_version: 1 }), first.id, start);
  assert.deepEqual(trip.carried.unlocked, ["block"]); assert.equal(trip.schema_version, SAVE_VERSION);
  const next = createGame({ levelData: first, material, metrics, ...openPlace(readJourney(JSON.stringify(trip), start), first.id) }); assert.deepEqual(next.state.unlocked, ["block"]); assert.equal(next.state.mode, "play");
});

test("a broken or foreign trip is ignored, and a place that's gone is forgotten", () => {
  for (const bad of [null, "", "nonsense", "[]", "{}", "null", JSON.stringify({ schema_version: 99, carried: {}, places: {} })]) assert.equal(readJourney(bad, start), null);
  const trip = readJourney(JSON.stringify({ ...newJourney(start), here: "atlantis", known: ["atlantis"] }), start, places.map((p) => p.id)); assert.ok(!trip.known.includes("atlantis")); assert.equal(trip.here, start.here);
});

test("reloading at any line of a talk comes back to that line, and a talk never plays twice", () => {
  let game = chat(), lines = 0; wait(game, 0.1); assert.equal(game.state.mode, "talk");
  for (let guard = 0; guard < 2000 && game.state.seen.length < talk.scenes.length; guard++) {
    if (game.state.mode === "talk") { const line = game.lineNow().text; game = again(game, talk); assert.equal(game.state.mode, "talk"); assert.equal(game.lineNow().text, line); lines++; game.talkOn(game.lineNow().choices ? 1 : null); }
    else wait(game, 0.1, { x: 1, z: 0 });
  }
  assert.equal(lines, talk.scenes.flatMap((s) => s.lines).length); game = again(game, talk); assert.ok(!wait(game, 1).some((e) => e.type === "talk"), "a talk played again after a reload");
});

test("a question waits for an answer, and Skip ends only a talk that allows it", () => {
  const game = chat(); wait(game, 0.1); assert.equal(game.skipTalk(), true); assert.equal(game.state.mode, "play"); assert.deepEqual(game.state.seen, [talk.scenes[0].id]);
  for (let i = 0; i < 200 && game.state.mode === "play"; i++) wait(game, 0.1, { x: 1, z: 0 });
  const asked = game.lineNow(); assert.ok(asked.choices); assert.equal(game.skipTalk(), false); game.talkOn(); assert.equal(game.lineNow(), asked, "it went on without an answer"); game.talkOn(99); assert.equal(game.lineNow(), asked, "that isn't one of the answers"); game.talkOn(0); assert.notEqual(game.lineNow(), asked);
});

test("the world stands still during a talk", () => { const game = chat(); wait(game, 0.1); const { x, z } = game.state.player; wait(game, 1, { x: 1, z: 0 }); assert.deepEqual([game.state.player.x, game.state.player.z], [x, z]); });

test("reloading in the middle of a lesson comes back to the same question", () => {
  let game = createGame({ levelData: first, material, metrics }); const s = game.level.studies[0]; Object.assign(game.state.player, { x: s.x, z: s.z + 1 }); wait(game, 0.1); assert.equal(game.openStudy(), true);
  for (const t of game.testsLeft?.() ?? ["strike", "heat", "look"]) game.runTest(t.test ?? t);
  assert.equal(game.startQuiz(), true); const q = game.state.study.question; game = again(game, first, material);
  assert.equal(game.state.mode, "study"); assert.equal(game.state.study.phase, "quiz"); assert.equal(game.state.study.question.id, q.id); assert.deepEqual(game.state.study.question.options, q.options); assert.equal(game.state.study.question.right, q.right);
});

test("studying can teach any power, not only the first three", () => { // moves like these had only ever been handed out by a level
  const taught = structuredClone(material); taught.layers[0].power = "dash"; const level = structuredClone(first), swap = (v) => (typeof v === "string" ? v.replace(/^power:block$/, "power:dash") : v); level.goals = level.goals.map((g) => ({ ...g, until: swap(g.until) }));
  const game = createGame({ levelData: level, material: taught, metrics }), s = game.level.studies.find((o) => o.layer.power === "dash"); Object.assign(game.state.player, { x: s.x, z: s.z + 1 }); wait(game, 0.1); assert.equal(game.openStudy(), true);
  for (const t of ["strike", "heat", "look"]) game.runTest(t); game.startQuiz(); for (let i = 0; i < 20 && game.state.study?.phase === "quiz"; i++) { game.answer(game.state.study.question.right); game.next(); }
  assert.ok(game.state.unlocked.includes("dash")); game.closeStudy(); wait(game, 0.5); assert.ok(game.usePower("dash", { x: s.x + 3, z: s.z + 1 })); assert.ok(game.takeEvents().some((e) => e.type === "dash"));
});

test("a damaged save never stops a place from opening, and you keep what you carry", () => {
  const game = createGame({ levelData: first, material, metrics }); assert.equal(playThrough(game, {}).won, true); const good = keepPlace(newJourney(start), game.toSave()), powers = Object.keys(read("powers"));
  const spoil = [...["blocks", "bridges", "broken", "enemies", "player", "checkpoint", "stats", "highest"].flatMap((k) => [undefined, null, "x", {}].map((v) => (t) => { t.places[first.id][k] = v; })), (t) => { t.places[first.id] = { schema_version: SAVE_VERSION, level: first.id }; }, (t) => { t.places[first.id].blocks = [99999]; }, (t) => { t.places[first.id].player.x = 1e6; }, (t) => { t.places[first.id].enemies = [{}, {}, {}, {}, {}, {}]; }, (t) => { t.places[first.id].study = { name: first.legend.O, phase: "quiz" }; }, (t) => { t.carried.unlocked = null; }, (t) => { t.carried.selected = "nothing"; }, (t) => { t.carried.unlocked.push("nothing"); }, (t) => { t.known = 5; }, (t) => { t.places = { [first.id]: 7 }; }];
  for (const [i, change] of spoil.entries()) { const t = structuredClone(good); change(t); const trip = readJourney(JSON.stringify(t), start, null, powers); assert.ok(trip, `${i}`); const g = createGame({ levelData: first, material, metrics, ...openPlace(trip, first.id) }); wait(g, 0.5, { x: 1, z: 0 }); g.toSave(); assert.ok(g.state.unlocked.every((p) => powers.includes(p)), `${i}`); if (i < 32) assert.deepEqual(g.state.unlocked, ["block", "shape", "break"], `${i}`); }
});

test("leaving a quiz and starting it again doesn't count as a first try twice", () => {
  const game = createGame({ levelData: first, material, metrics }), s = game.level.studies[0]; Object.assign(game.state.player, { x: s.x, z: s.z + 1 }); wait(game, 0.1);
  for (let i = 0; i < 3; i++) { game.openStudy(s); for (const t of ["strike", "heat", "look"]) game.runTest(t); game.startQuiz(); game.answer(game.state.study.question.right); game.closeStudy(); } assert.equal(game.state.stats.firstTry, 1);
});

// ----- how much of each material you carry -----

const most = metrics.carry, ids = read("game").materials, game0 = (more = {}) => createGame({ levelData: first, material, materials: ids, metrics, ...more }), open = (trip, levelData = first) => game0({ levelData, ...openPlace(trip, levelData.id) }), reload = (trip) => readJourney(JSON.stringify(trip), start);

test("there's one limit on what you carry, and the game knows every material", () => {
  assert.ok(Number.isInteger(most) && most > 0); assert.deepEqual([...ids].sort(), list("materials").sort(), "data/game.json has to list them all");
});

test("all your materials share one limit, and you can't spend what you don't have", () => {
  const game = game0(), [a, b, c] = ids; assert.deepEqual(game.state.inventory, {}, "you start with nothing");
  assert.equal(game.collect(a, 3), 3); assert.equal(game.collect(a), 1); assert.equal(game.collect(b, most), most - 4, "only what fits"); for (const id of ids) assert.equal(game.collect(id), 0, "it's full, whatever you pick up"); assert.deepEqual(game.state.inventory, { [a]: 4, [b]: most - 4 });
  assert.equal(game.spend(a, 5), false); assert.equal(game.state.inventory[a], 4, "all of it or nothing"); assert.equal(game.spend(a, 4), true); assert.equal(game.state.inventory[a], 0); assert.equal(game.spend(a), false); assert.equal(game.collect(c, 9), 4, "spending one makes room for another");
  for (const n of [0, -2, 1.5, NaN, Infinity, "2", null]) { game.spend(c, 1); assert.equal(game.collect(a, n), 0, `${n}`); assert.equal(game.spend(b, n), false, `${n}`); game.collect(c, 1); } for (const id of ["nothing", "toString", "__proto__", null]) { assert.equal(game.spend(b, 1), true); assert.equal(game.collect(id), 0); assert.equal(game.spend(id), false); game.collect(b, 1); }
  assert.deepEqual(game.state.inventory, { [a]: 0, [b]: most - 4, [c]: 4 });
});

test("the limit comes from the metrics, and a new material needs no number of its own", () => {
  const game = game0({ materials: [...ids, "something"], metrics: { ...metrics, carry: 5 } }); assert.equal(game.collect("something", 3), 3); assert.equal(game.collect(ids[0], 9), 2);
  const { material: other, level } = secondMaterial(first), alone = createGame({ levelData: level, material: other, metrics }); assert.equal(alone.collect(other.id, 2), 2, "the one a level teaches always counts");
});

test("your inventory comes back after a reload, goes with you, and survives starting a place over", () => {
  const [a, b] = ids, game = game0(); game.collect(a, 3); game.collect(b, 7); const all = { [a]: 3, [b]: 7 };
  let trip = reload(keepPlace(newJourney(start), game.toSave())); assert.deepEqual(trip.carried.inventory, all); assert.equal(trip.places[first.id].inventory, undefined, "it's kept once, not in each place");
  assert.deepEqual(open(trip).state.inventory, all); const two = open(trip, second); assert.deepEqual(two.state.inventory, all); two.spend(a, 2);
  trip = reload(keepPlace(trip, two.toSave())); assert.deepEqual(open(trip).state.inventory, { [a]: 1, [b]: 7 }, "what you spent elsewhere stays spent");
  assert.deepEqual(open(reload(startOver(trip, first.id))).state.inventory, { [a]: 1, [b]: 7 });
  assert.deepEqual(game0({ save: readSave(JSON.stringify(game.toSave()), first.id) }).state.inventory, all, "a test room keeps its own"); // a room's save is a place's save, on its own
});

test("a save from before there was an inventory keeps everything, and starts with an empty one", () => {
  const game = game0(); assert.equal(playThrough(game, {}).won, true); const now = keepPlace(newJourney(start), game.toSave()), old = structuredClone(now); old.schema_version = old.places[first.id].schema_version = 2; delete old.carried.inventory;
  let trip = reload(old); assert.deepEqual({ ...trip, places: { [first.id]: { ...trip.places[first.id], schema_version: SAVE_VERSION } } }, now); const back = open(trip); assert.deepEqual(back.state.unlocked, ["block", "shape", "break"]); assert.ok(back.level.cells.some((c) => c.bridge)); assert.deepEqual(back.state.inventory, {});
  const two = open(trip, second); two.collect(ids[0], 2); trip = reload(keepPlace(trip, two.toSave())); assert.deepEqual(open(trip).state.inventory, { [ids[0]]: 2 }, "going back to a place from an old save emptied it"); assert.ok(open(trip).level.cells.some((c) => c.bridge));
  const { inventory, ...room } = game.toSave(); for (const v of [1, 2]) assert.deepEqual(readSave(JSON.stringify({ ...room, schema_version: v }), first.id).inventory, {}, `a room from version ${v}`);
});

test("what you carry survives a place whose save is older than the trip, or has no version", () => {
  const game = game0(); game.collect(ids[0], 7); const now = keepPlace(newJourney(start), game.toSave()); assert.equal(now.schema_version, SAVE_VERSION);
  for (const v of [1, 2, SAVE_VERSION, undefined, null, "2", 99]) {
    const trip = structuredClone(now); trip.places[first.id].schema_version = v; const back = open(reload(trip)); assert.deepEqual(back.state.inventory, { [ids[0]]: 7 }, `version ${v}`);
    assert.deepEqual(reload(keepPlace(reload(trip), back.toSave())).carried.inventory, { [ids[0]]: 7 }, `version ${v}, saved again`);
  }
});

test("a count that makes no sense is dropped, and the rest of the save is kept", () => {
  const [a, b] = ids, game = game0(); assert.equal(playThrough(game, {}).won, true); const good = keepPlace(newJourney(start), game.toSave());
  const check = (inventory, want) => { const why = JSON.stringify(inventory), text = (o) => JSON.stringify(o).replace('"SPOILT"', why); for (const g of [open(readJourney(text({ ...good, carried: { ...good.carried, inventory: "SPOILT" } }), start)), game0({ save: readSave(text({ ...game.toSave(), inventory: "SPOILT" }), first.id) })]) { assert.deepEqual(g.state.inventory, want, why); assert.deepEqual(g.state.unlocked, ["block", "shape", "break"], why); assert.ok(g.level.cells.some((c) => c.bridge), why); wait(g, 0.2); assert.equal(g.collect(b), 1, why); g.toSave(); } };
  for (const v of [null, 5, "x", true, [], [3], {}]) check(v, {});
  for (const v of [-1, 1.5, "3", null, {}, [2], true]) check({ [a]: v, [b]: 2 }, { [b]: 2 });
  check({ nothing: 3, toString: 1, constructor: 2, [a]: 6, [b]: 0 }, { [a]: 6, [b]: 0 }); check(JSON.parse('{"__proto__": 4}'), {});
});

test("a save with more than you can hold is cut down to fit, and never emptied", () => {
  const [a, b, c] = ids, metrics10 = { ...metrics, carry: 10 }, fit = (inventory) => { const from = { ...game0().toSave(), inventory }, got = game0({ metrics: metrics10, save: readSave(JSON.stringify(from), first.id) }).state.inventory; assert.deepEqual(game0({ metrics: metrics10, carried: { inventory } }).state.inventory, got, "the same for a trip"); return got; };
  assert.deepEqual(fit({ [a]: 5, [b]: 3, [c]: 2 }), { [a]: 5, [b]: 3, [c]: 2 }, "it fits, so nothing changes");
  assert.deepEqual(fit({ [a]: 11 }), { [a]: 10 }); assert.deepEqual(fit({ [a]: 1e300, [b]: 2 }), { [a]: 8, [b]: 2 }, "small amounts are kept whole");
  assert.deepEqual(fit({ [a]: 9, [b]: 1, [c]: 9 }), { [a]: 5, [b]: 1, [c]: 4 }); assert.deepEqual(fit({ [c]: 20, [b]: 20, [a]: 20 }), { [a]: 4, [b]: 3, [c]: 3 }, "what's left over goes to the first in the list");
  assert.deepEqual(fit({ [a]: -1, [b]: 30, nothing: 50 }), { [b]: 10 }, "what's dropped takes up no room");
});
