// What carries between places, what stays behind, and what a reload brings back.
import test from "node:test";
import assert from "node:assert/strict";
import { createGame, readSave, SAVE_VERSION } from "../src/rules.js";
import { newJourney, readJourney, fromOldSave, keepPlace, openPlace, startOver } from "../src/journey.js";
import { playThrough } from "./player.mjs";
import { read } from "./data.mjs";

const metrics = read("metrics"), { start, places } = read("map"), first = read(`levels/${read("game").first_level}`), material = read(`materials/${first.material}`), talk = read("levels/speech_room");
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
