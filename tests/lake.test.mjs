// The lake: waking under water, three kinds of water that each need a different power, and a memory that plays once.
import { seeds } from "./seeds.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { createGame, parseLevel, checkLevel, solveLevel, readSave } from "../src/rules.js";
import { newJourney, keepPlace, readJourney, fromOldSave } from "../src/journey.js";
import { playThrough, decide } from "./player.mjs";
import { read } from "./data.mjs";

const metrics = read("metrics"), lake = read("levels/lake"), material = read(`materials/${lake.material}`), map = read("map"), POWERS = ["bubble", "stream", "drift"], DT = 1 / 60, seen = lake.scenes.map((s) => s.id);
const start = (more = {}) => createGame({ levelData: lake, material, metrics, ...more }), again = (g) => start({ save: readSave(JSON.stringify(g.toSave()), lake.id) });
const knowing = (...unlocked) => { const g = start({ carried: { unlocked, learned: [], selected: unlocked[0] ?? null, uses: {}, seen } }); if (unlocked.length) g.state.stats.used.push("bubble"); for (const c of g.level.cells) if (c.kind === "vine") c.broken = true; return g; };
const float = (g, x, z = 3.5, up = 0) => { const p = g.state.player; Object.assign(p, { x, z, ground: g.top(g.cellAt(x, z)) }); p.lift = Math.max(0, g.level.water - metrics.swim.deep - p.ground - up); p.air = p.lift > 0; p.swim = p.holding = true; p.vy = 0; g.step(DT, { x: 0, z: 0, jump: true }); g.takeEvents(); return p; };
const go = (g, seconds, move) => { const out = []; for (let t = 0; t < seconds; t += DT) { g.step(DT, move); out.push(...g.takeEvents()); } return out; };
const columns = (flow) => { const cs = parseLevel(lake, material).cells.filter((c) => c.flow === flow).map((c) => c.c); return [Math.min(...cs), Math.max(...cs) + 1]; };

test("you wake up in the water, and the lake can be finished only by learning all three powers", () => {
  const level = parseLevel(lake, material), c = checkLevel(level, metrics); assert.ok(level.cells.find((o) => o.x === level.start.x && o.z === level.start.z).wet); assert.deepEqual(c.order, POWERS); assert.deepEqual(c.skippable, []); assert.deepEqual(c.traps, []); assert.ok(c.ok);
  for (const p of POWERS) assert.equal(solveLevel(level, metrics, p, true).exit, false, p);
});
test("the scripted player gets out, and every thing on the way is needed", () => { const g = start(), run = playThrough(g, { missFirst: 1 }); assert.equal(run.won, true, run.why); assert.deepEqual(g.state.unlocked, POWERS); assert.equal(g.state.stats.falls, 0); assert.deepEqual(g.state.seen, seen); });

test("none of the powers work before you've proved you understand, and each works after", () => {
  const g = start(); go(g, 0.2, { x: 0, z: 0 }); for (const p of POWERS) { assert.equal(g.usePower(p, { x: 6, z: 4 }), null, p); assert.equal(g.ready(p), false, p); }
  for (const p of POWERS) { const k = knowing(p); go(k, 0.2, { x: 0, z: 0, jump: true }); assert.equal(k.ready(p), true, p); assert.ok(k.usePower(p, { x: k.state.player.x + (p === "bubble" ? 0 : 1), z: k.state.player.z }).ok, p); }
});

test("stale water turns you back, unless you bring your own air", () => {
  const [from, to] = columns("stale"), g = knowing(); float(g, from - 0.5); const told = go(g, 6, { x: 1, z: 0, jump: true }); assert.ok(g.state.player.x < to); assert.ok(told.some((e) => e.type === "stale")); assert.equal(g.state.player.hearts, metrics.player.hearts);
  const k = knowing("bubble"); float(k, from - 0.5); k.usePower("bubble", { ...k.state.player }); go(k, 2, { x: 1, z: 0, jump: true }); assert.ok(k.state.player.x > to);
});
test("the current beats a swimmer but not a dash", () => {
  const [from, to] = columns("current"), g = knowing("bubble"); float(g, from - 0.5); assert.ok(go(g, 6, { x: 1, z: 0, jump: true }).some((e) => e.type === "current")); assert.ok(g.state.player.x < to);
  const k = knowing("bubble", "stream"); float(k, from - 0.5); for (let i = 0; i < 4; i++) { k.usePower("stream", { x: k.state.player.x + 1, z: 3.5 }); go(k, 0.6, { x: 1, z: 0 }); } assert.ok(k.state.player.x > to);
});
test("the undertow holds you at the bottom until you fall slowly, and you can always swim back", () => {
  const [from, to] = columns("undertow"), g = knowing("bubble", "stream"); float(g, from - 0.5); assert.ok(go(g, 5, { x: 1, z: 0, jump: true }).some((e) => e.type === "undertow")); assert.ok(g.state.player.x < to); assert.ok(g.feet(g.state.player) < 0.2, "it should be on the bed");
  go(g, 6, { x: -1, z: 0, jump: true }); assert.ok(g.state.player.x < from, "stuck in the undertow"); assert.ok(g.feet(g.state.player) > 2, "couldn't swim up again");
  const k = knowing(...POWERS); float(k, from - 0.5); k.usePower("drift", { x: k.state.player.x + 1, z: 3.5 }); go(k, 2.7, { x: 1, z: 0, jump: true }); assert.ok(k.state.player.x > to);
});

const random = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646, SEEDS = Math.ceil((Number(process.env.SEEDS) || 300) / 3);
test("nobody gets past the water without the power for it, however they mash", () => { // with only what you could have learned by then
  for (const [flow, have] of [["stale", []], ["current", ["bubble"]], ["undertow", ["bubble", "stream"]]]) for (const seed of seeds(SEEDS)) {
    const rnd = random(seed * 7919), g = knowing(...have), [from, to] = columns(flow), p = float(g, from - 0.5, 1.5 + rnd() * 5); let jump = true, move = { x: 1, z: 0 };
    for (let i = 0; i < 360; i++) {
      if (rnd() < 0.12) jump = !jump; if (rnd() < 0.03) move = { x: rnd() < 0.85 ? 1 : -1, z: rnd() < 0.8 ? 0 : rnd() * 2 - 1 };
      if (have.length && rnd() < 0.25) { const u = have[Math.floor(rnd() * have.length)]; g.usePower(u, { x: p.x + (u === "bubble" && rnd() < 0.5 ? 0 : 1), z: p.z }); }
      g.step(DT, { ...move, jump, press: rnd() < 0.2 || undefined }); g.takeEvents(); assert.ok(p.x < to, `${flow}: got through with seed ${seed}`);
    }
  }
});
test("mash the buttons anywhere in the lake, and it can still be finished", () => {
  for (const seed of seeds(SEEDS / 5)) {
    const rnd = random(seed * 104729), g = start(), memo = {}; let t = 0;
    while (t < 5 + rnd() * 25 && g.state.mode !== "won") { const w = decide(g, { memo }); if (w.stuck) break; act(g, w); t += DT; }
    let move = { x: 0, z: 0 }, jump = false; for (let i = 0; i < 400 && g.state.mode !== "won"; i++) { if (rnd() < 0.08) move = { x: rnd() * 2 - 1, z: rnd() * 2 - 1 }; if (rnd() < 0.1) jump = !jump; if (g.state.mode === "play" && rnd() < 0.1 && g.state.unlocked.length) g.usePower(g.state.unlocked[Math.floor(rnd() * g.state.unlocked.length)], { x: g.state.player.x + rnd() * 4 - 2, z: g.state.player.z + rnd() * 4 - 2 }); if (rnd() < 0.03) g.swing({ x: g.state.player.x + 1, z: g.state.player.z }); g.step(DT, { ...move, jump }); g.takeEvents(); }
    const run = playThrough(rnd() < 0.5 ? again(g) : g, { seconds: 200 }); assert.ok(run.won || g.state.mode === "won", `seed ${seed}: ${run.why} ${JSON.stringify(g.state.player)}`);
  }
});
function act(g, w) { if (w.study) g.openStudy(); else if (w.test !== undefined) g.runTest(g.state.study.layer.facts[w.test].test); else if (w.answer !== undefined) g.answer(w.answer); else if (w.next) { const s = g.state.study; if (s.phase === "tests") g.startQuiz(); else if (s.phase === "quiz") g.next(); else g.closeStudy(); } else if (w.talk !== undefined) g.talkOn(w.talk); else if (w.use) g.usePower(w.use, w.at); else if (w.swing) g.swing(w.swing); g.step(DT, w.move ?? { x: 0, z: 0 }); g.takeEvents(); }

test("before the first breath it's dark and your heart is loud, but nothing ever hurts you", () => {
  const g = start(); assert.equal(g.dark, true); const heard = go(g, 120, { x: 0, z: 0 }); assert.ok(heard.filter((e) => e.type === "heartbeat").length > 60); assert.equal(g.state.player.hearts, metrics.player.hearts); assert.equal(g.state.player.breath, 1); assert.equal(g.state.mode, "play");
  const k = start({ carried: { unlocked: ["bubble"], learned: [], selected: "bubble", uses: {}, seen } }); k.usePower("bubble", { ...k.state.player }); assert.equal(k.dark, false);
});
test("the memory follows your first breath, plays once, and one press skips it", () => {
  for (const skip of [false, true]) {
    let g = start({ carried: { unlocked: ["bubble"], learned: [], selected: "bubble", uses: {}, seen: [] } }); go(g, 2, { x: 0, z: 0 }); assert.equal(g.state.mode, "play", "it shouldn't start by itself");
    g.usePower("bubble", { ...g.state.player }); go(g, 0.5, { x: 0, z: 0 }); assert.equal(g.state.mode, "play", "first you breathe"); g = again(g); go(g, 2, { x: 0, z: 0, jump: true }); assert.equal(g.state.talk?.scene.id, seen[0], "a reload in between lost it");
    if (skip) assert.equal(g.skipTalk(), true); else for (let i = 0; i < lake.scenes[0].lines.length; i++) { g = again(g); assert.equal(g.state.talk.line, i); g.talkOn(); }
    assert.equal(g.state.mode, "play"); g = again(g); g.usePower("bubble", { ...g.state.player }); assert.ok(!go(g, 4, { x: 0, z: 0 }).some((e) => e.type === "talk"), "it played again");
  }
});
test("the memory is short, and its picture is all data", () => {
  const { lines, place } = lake.scenes[0], words = lines.map((l) => l.text).join(" ").split(/\s+/).length, scene = read(`scenes/${place}`), people = read("people"); assert.ok(words / 2.2 < 60, `${words} words take too long to read`);
  assert.ok(parseLevel(scene).camera); for (const o of scene.people) assert.ok(people[o.who], o.who); assert.ok(read("looks")[scene.look]);
});
test("reloading anywhere in the water brings you back to where you were", () => {
  const g = start(), memo = {}; for (let i = 0; i < 60 * 30 && g.state.mode !== "won"; i++) { act(g, decide(g, { memo })); if (i % 20) continue; const b = again(g), p = g.state.player, q = b.state.player; if (g.state.mode !== "won" && !g.held() && !g.cellAt(p.x, p.z).flow && (!p.air || p.swim)) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) < 0.01, `${p.x} came back to ${q.x}`); assert.ok(!b.cellAt(q.x, q.z).flow, "came back in water that has hold of you"); assert.deepEqual(b.state.unlocked, g.state.unlocked); }
});
test("a new game knows only the lake, and finishing it shows the way on", () => {
  const g = start(); let trip = newJourney(map.start); assert.deepEqual(trip.known, ["lake"]); trip = keepPlace(trip, g.toSave(), map); assert.deepEqual(trip.known, ["lake"]); assert.equal(playThrough(g).won, true); trip = keepPlace(trip, g.toSave(), map); assert.deepEqual(trip.known, ["lake", ...map.places[0].opens]);
  const old = readJourney(JSON.stringify({ ...newJourney(map.start), here: "ironworks", known: ["ironworks"] }), map.start); assert.equal(old.here, "ironworks"); assert.deepEqual([...old.known].sort(), ["ironworks", "lake"]);
});
test("bringing the lake's powers to the ironworks doesn't let you skip anything there", () => {
  const id = map.places.find((p) => p.id === "ironworks").level, works = read(`levels/${id}`), metal = read(`materials/${works.material}`), c = checkLevel(parseLevel({ ...works, powers: POWERS }, metal), metrics); assert.ok(c.ok, JSON.stringify(c));
  const g = createGame({ levelData: works, material: metal, metrics, carried: { unlocked: POWERS, learned: [], selected: "drift", uses: {}, seen } }), run = playThrough(g); assert.equal(run.won, true, run.why); assert.equal(g.state.unlocked.length, 6);
});

test("breathing from a pocket is a first breath too, so the memory still plays", () => {
  const g = start({ carried: { unlocked: ["bubble"], learned: [], selected: "bubble", uses: {}, seen: [] } }); go(g, 0.2, { x: 0, z: 0, jump: true }); assert.equal(g.dark, true);
  const p = g.state.player; assert.equal(g.usePower("bubble", { x: p.x + 2, z: p.z }).does, "pocket"); const k = g.state.pockets[0]; go(g, 0.5, { x: 0, z: 0 }); assert.equal(g.dark, true, "a pocket nobody has breathed isn't a breath"); Object.assign(p, { x: k.x, z: k.z, lift: Math.max(0, k.y - 0.5 - p.ground) });
  const told = go(g, 3, { x: 0, z: 0 }); assert.ok(told.some((e) => e.type === "bubble")); assert.equal(g.dark, false); assert.equal(g.state.mode, "talk");
});
test("what the undertow hint says to do works", () => {
  const [from, to] = columns("undertow"), g = knowing("drift"); float(g, from - 0.5); for (let i = 0; i < 20 && g.state.player.x < to; i++) { g.usePower("drift", { ...g.state.player }); go(g, 0.5, { x: 1, z: 0, jump: true }); } assert.ok(g.state.player.x > to);
});
test("a save from before the map keeps its place on it", () => {
  const { old_level } = read("game"), here = map.places.find((p) => p.level === old_level).id, levelData = read(`levels/${old_level}`), g = createGame({ levelData, material: read(`materials/${levelData.material}`), metrics });
  const trip = fromOldSave(JSON.stringify({ ...g.toSave(), schema_version: 1 }), old_level, map.start, null, here); assert.equal(trip.here, here); assert.deepEqual(trip.known, [...map.start.known, here]);
});
