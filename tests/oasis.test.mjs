// The oasis: washing up, the stranger's three questions, wind and quicksand and a terrace that each need a different power, the reveal, and the smith.
import { seeds } from "./seeds.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { createGame, parseLevel, checkLevel, solveLevel, readSave } from "../src/rules.js";
import { newJourney, keepPlace, openPlace, readJourney, showPlaces } from "../src/journey.js";
import { playThrough, decide } from "./player.mjs";
import { read } from "./data.mjs";

const metrics = read("metrics"), oasis = read("levels/oasis"), material = read(`materials/${oasis.material}`), map = read("map"), LAKE = oasis.brings, POWERS = ["root", "dash", "burst"], DT = 1 / 60;
const ids = oasis.scenes.map((s) => s.id), asked = ["oasis.ashore", "oasis.first", "oasis.second", "oasis.third"], peoples = oasis.choosing.peoples.map((p) => p.id), level = parseLevel(oasis, material);
const HOME = ["oasis.home", "oasis.fire"], start = (more = {}) => createGame({ levelData: oasis, material, metrics, carried: { unlocked: LAKE, learned: [], selected: "bubble", uses: {}, seen: [], people: null }, ...more }), again = (g) => start({ save: readSave(JSON.stringify(g.toSave()), oasis.id) });
const knowing = (more = [], seen = asked, people = "none") => start({ carried: { unlocked: [...LAKE, ...more], learned: [], selected: "bubble", uses: {}, seen, people } });
const put = (g, x, z) => { Object.assign(g.state.player, { x, z, ground: g.top(g.cellAt(x, z)), firm: { x, z } }); return g.state.player; };
const go = (g, seconds, move = { x: 0, z: 0 }) => { const out = []; for (let t = 0; t < seconds; t += DT) { g.step(DT, move); out.push(...g.takeEvents()); } return out; };
const act = (g, w) => { if (w.study) g.openStudy(); else if (w.test !== undefined) g.runTest(g.state.study.layer.facts[w.test].test); else if (w.answer !== undefined) g.answer(w.answer); else if (w.next) { const s = g.state.study; if (s.phase === "tests") g.startQuiz(); else if (s.phase === "quiz") g.next(); else g.closeStudy(); } else if (w.talk !== undefined) g.talkOn(w.talk); else if (w.use) g.usePower(w.use, w.at); else if (w.swing) g.swing(w.swing); g.step(DT, w.move ?? { x: 0, z: 0 }); g.takeEvents(); };
const span = (hazard) => { const cs = level.cells.filter((c) => c.hazard === hazard); return { from: Math.min(...cs.map((c) => c.c)), to: Math.max(...cs.map((c) => c.c)) + 1, z: cs[Math.floor(cs.length / 2)].z, top: Math.min(...cs.map((c) => c.r)), rows: Math.max(...cs.map((c) => c.r)) - Math.min(...cs.map((c) => c.r)) + 1 }; };
const gust = span("gust"), sand = span("quicksand"), terrace = level.cells.filter((c) => c.kind === "floor" && c.height > 4);
const answer = (picks, leave = null) => { // walk up and answer. leave: how many answers to give before walking off
  const g = start(); go(g, 0.1); g.talkOn(); put(g, 13, 7.4); for (const [i, k] of picks.entries()) { if (i === leave) return g; go(g, 1.2); assert.equal(g.state.talk?.scene.id, asked[i + 1]); g.talkOn(k); } return g;
};

test("the oasis can be finished only by learning all three powers", () => {
  const c = checkLevel(level, metrics); assert.deepEqual(c.order, POWERS); assert.deepEqual(c.skippable, []); assert.deepEqual(c.traps, []); assert.ok(c.ok); for (const p of POWERS) assert.equal(solveLevel(level, metrics, p, true).exit, false, p);
});
test("the scripted player does everything, for every people and for none", () => {
  for (const [picks, who] of [[[0, 0, 0], "americus"], [[1, 1, 1], "kabilas"], [[2, 2, 2], "xinguo"]]) { const g = start(), run = playThrough(g, { picks, missFirst: 1 }); assert.equal(run.won, true, run.why); assert.equal(g.state.people, who); assert.deepEqual(g.state.unlocked, [...LAKE, ...POWERS]); assert.deepEqual(ids.filter((id) => !["oasis.smith_early" /* only if you pass by before the reveal */, ...HOME /* only once the ironworks is done */].includes(id) && !g.state.seen.includes(id)), []); assert.equal(g.state.stats.falls, 0); }
  const g = answer([], 0); put(g, 22.5, 11.5); go(g, 0.1); const run = playThrough(g); assert.equal(run.won, true, run.why); assert.equal(g.state.people, "none");
});

test("all 27 ways to answer are taken, most answers win, and the last breaks a tie", () => {
  const got = new Set();
  for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) for (let c = 0; c < 3; c++) {
    const g = answer([a, b, c]), want = new Set([a, b, c]).size === 3 ? c : a === b || a === c ? a : b; assert.equal(g.state.people, peoples[want], `${a}${b}${c}`); assert.equal(g.people(), oasis.choosing.peoples[want].name); got.add(g.state.people);
    assert.equal(g.state.mode, "talk", "then they name your people"); g.talkOn(); assert.equal(g.state.mode, "play"); assert.equal(g.state.stats.asked, 0, "it isn't a real quiz");
  }
  assert.deepEqual([...got].sort(), [...peoples].sort());
});
test("nothing on screen says that you're choosing until it's done", () => {
  const names = oasis.choosing.peoples.map((p) => p.name.toLowerCase()), words = JSON.stringify([oasis.goals, oasis.lines, oasis.scenes]).toLowerCase(); for (const n of names) assert.ok(!words.includes(n), n); assert.ok(!/choose|people you belong|skip/.test(words.replaceAll('"skip"', "")));
});
test("walking off before you've finished gives you no people, without a word, for good", () => {
  for (const n of [0, 1, 2]) {
    let g = answer([1, 1, 1], n); assert.equal(g.state.people, null); const p = put(g, 13, 11.5), said = go(g, 4, { x: 1, z: 0 }); assert.ok(p.x > 20.6 || g.state.people === "none"); assert.equal(g.state.people, "none", `after ${n}`); assert.equal(g.state.mode, "play"); assert.ok(!said.some((e) => ["talk", "chosen"].includes(e.type)));
    g = again(g); put(g, 13, 7.4); assert.ok(!go(g, 3).some((e) => e.type === "talk"), "they asked again"); assert.equal(g.state.people, "none");
  }
});
test("between questions you can move, and they wait until you stand still", () => { const g = answer([1, 1, 1], 1); g.state.mode === "play" || assert.fail(); go(g, 0.2); assert.equal(g.state.mode, "play"); for (let i = 0; i < 6; i++) { go(g, 0.25, { x: 0, z: i % 2 ? 1 : -1 }); assert.equal(g.state.mode, "play"); } go(g, 1); assert.equal(g.state.talk?.scene.id, "oasis.second"); });
test("the stranger can be seen as soon as you wash up", () => { const f = oasis.people.find((o) => o.who === "figure"), goal = start().goalNow(); assert.ok(Math.hypot(f.x - level.start.x, f.z - level.start.z) < 5); assert.deepEqual(goal.mark, [Math.floor(f.x), Math.floor(f.z)]); assert.equal(goal.over, true); });

test("none of the powers work before you've proved you understand, and each works after", () => {
  const g = knowing(); put(g, 17.5, 9.5); go(g, 0.1); for (const p of POWERS) { assert.equal(g.usePower(p, { x: 18, z: 9 }), null, p); assert.equal(g.ready(p), false, p); }
  for (const p of POWERS) { const k = knowing([p]); put(k, 17.5, 9.5); go(k, 0.1); assert.equal(k.ready(p), true, p); assert.ok(k.usePower(p, { x: 18.5, z: 9.5 }).ok, p); }
});
test("the wind throws you back unless you hold on", () => {
  const g = knowing(); put(g, gust.from - 0.5, gust.z); const said = go(g, 15, { x: 1, z: 0 }); assert.ok(said.some((e) => e.type === "blown")); assert.ok(g.state.player.x < gust.to);
  const k = knowing(["root"]), p = put(k, gust.from + 2, gust.z); k.usePower("root", { x: p.x, z: p.z }); go(k, metrics.world.gust.calm + metrics.world.gust.blow - 0.1); assert.equal(p.x, gust.from + 2);
  assert.ok(gust.to - gust.from > metrics.player.walk_speed * metrics.world.gust.calm + 1, "you could run it in one calm");
});
test("quicksand puts you back where you stood, and never hurts you. A dash gets you over", () => {
  const g = knowing(["root"]); put(g, sand.to + 0.5, sand.z); const said = go(g, 6, { x: -1, z: 0 }); assert.ok(said.some((e) => e.type === "swallowed")); assert.ok(g.state.player.x > sand.from); assert.equal(g.state.player.hearts, metrics.player.hearts); assert.equal(g.state.stats.falls, 0);
  const r = knowing(["root"]); put(r, sand.to - 1, sand.z); r.state.player.firm = { x: sand.to + 0.5, z: sand.z }; go(r, 0.1); r.usePower("root", { ...r.state.player }); assert.ok(go(r, 2).some((e) => e.type === "swallowed"), "rooting stopped you sinking");
  const k = knowing(["dash"]); put(k, sand.to + 0.5, sand.z); for (let i = 0; i < 6; i++) { k.usePower("dash", { x: k.state.player.x - 1, z: sand.z }); go(k, 0.6, { x: -1, z: 0 }); } assert.ok(k.state.player.x < sand.from);
});
test("a save made in the wind or the quicksand brings you back to firm ground", () => { for (const [h, z] of [[gust, gust.z], [sand, sand.z]]) { const g = knowing(["root", "dash"]); put(g, h === gust ? h.from - 0.5 : h.to + 0.5, z); go(g, 0.5, { x: h === gust ? 1 : -1, z: 0 }); assert.ok(g.cellAt(g.state.player.x, z).hazard); const b = again(g); assert.equal(b.cellAt(b.state.player.x, b.state.player.z).hazard, null); } });

const random = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646, SEEDS = Math.ceil((Number(process.env.SEEDS) || 300) / 3);
test("nobody gets past the wind, the quicksand or the terrace without the power for it, however they mash", () => {
  for (const [what, have, past, from] of [["gust", LAKE, (p) => p.x >= gust.to, [gust.from - 0.5, gust.top, gust.rows, 1]], ["quicksand", [...LAKE, "root"], (p) => p.x < sand.from, [sand.to + 0.5, sand.top, sand.rows, -1]], ["terrace", [...LAKE, "root", "dash"], (p) => p.ground > 4 && !p.air, [29.5, 2, 3, -1]]]) for (const seed of seeds(SEEDS)) {
    const rnd = random(seed * 7919), g = knowing(have.filter((p) => !LAKE.includes(p))), p = put(g, from[0], from[1] + rnd() * from[2]), way = from[3]; go(g, rnd() * 3.3); let jump = true, move = { x: way, z: 0 };
    for (let i = 0; i < 420; i++) {
      if (rnd() < 0.12) jump = !jump; if (rnd() < 0.03) move = { x: rnd() < 0.88 ? way : -way, z: rnd() < 0.8 ? 0 : rnd() * 2 - 1 }; if (rnd() < 0.2) { const u = have[Math.floor(rnd() * have.length)]; if (u !== "root") g.usePower(u, { x: p.x + way, z: p.z }); }
      g.step(DT, { ...move, jump, press: rnd() < 0.2 || undefined }); g.takeEvents(); assert.ok(!past(p), `${what}: got past with seed ${seed}`);
    }
  }
});
test("mash the buttons anywhere in the oasis, and it can still be finished", () => {
  for (const seed of seeds(SEEDS / 5)) {
    const rnd = random(seed * 104729), g = start(), memo = {}, until = 3 + rnd() * 30; for (let t = 0; t < until && g.state.mode !== "won"; t += DT) { const w = decide(g, { memo }); if (w.stuck) break; act(g, w); }
    let move = { x: 0, z: 0 }, jump = false; for (let i = 0; i < 500 && g.state.mode !== "won"; i++) { if (rnd() < 0.08) move = { x: rnd() * 2 - 1, z: rnd() * 2 - 1 }; if (rnd() < 0.1) jump = !jump; if (g.state.mode === "talk") g.talkOn(g.lineNow().choices ? Math.floor(rnd() * 3) : null); if (g.state.mode === "play" && rnd() < 0.1) g.usePower(g.state.unlocked[Math.floor(rnd() * g.state.unlocked.length)], { x: g.state.player.x + rnd() * 4 - 2, z: g.state.player.z + rnd() * 4 - 2 }); g.step(DT, { ...move, jump }); g.takeEvents(); }
    const run = playThrough(rnd() < 0.5 ? again(g) : g, { seconds: 200 }); assert.ok(run.won || g.state.mode === "won", `seed ${seed}: ${run.why} ${JSON.stringify(g.state.player)}`);
  }
});

test("the lake shows itself once, from the terrace", () => {
  let g = knowing(POWERS); put(g, terrace[5].x, terrace[5].z); go(g, 1); assert.equal(g.state.talk?.scene.id, "oasis.reveal"); g = again(g); assert.equal(g.state.talk?.scene.id, "oasis.reveal", "a reload in the middle lost it"); g.talkOn(); g = again(g); put(g, terrace[5].x, terrace[5].z); assert.ok(!go(g, 3).some((e) => e.type === "talk"));
});
test("the trail stays shut until the smith has marked it", () => {
  const by = (seen) => { const g = knowing(POWERS, seen); put(g, 20.4, 6.5); go(g, 0.2); return g; }, g = by(asked); assert.equal(g.state.talk?.scene.id, "oasis.smith_early"); g.talkOn(); put(g, level.exit.x, level.exit.z); assert.ok(go(g, 0.5).some((e) => e.type === "closed")); assert.equal(g.state.mode, "play");
  const k = by([...asked, "oasis.reveal"]); assert.equal(k.state.talk?.scene.id, "oasis.smith"); while (k.state.talk) k.talkOn(); put(k, level.exit.x, level.exit.z); go(k, 0.1); assert.equal(k.state.mode, "won");
});
test("reloading at any moment loses nothing and replays no talk", () => {
  let g = start(); const memo = {}; for (let i = 0; i < 60 * 60 && g.state.mode !== "won"; i++) { act(g, decide(g, { memo, picks: [2, 0, 2] })); if (i % 25 || g.state.mode === "won") continue; const b = again(g), s = g.state, k = b.state; for (const w of ["people", "picks", "seen", "unlocked", "learned"]) assert.deepEqual(k[w], s[w], w); assert.equal(k.talk?.scene.id, s.talk?.scene.id); assert.equal(k.talk?.line, s.talk?.line); if (i % 100 === 0 && !s.player.rooted && !g.cellAt(s.player.x, s.player.z).hazard) { g = b; for (const m of Object.keys(memo)) delete memo[m]; } }
  assert.equal(g.state.mode, "won"); assert.equal(g.state.people, "xinguo");
});

test("the map fills in as you go: the oasis after the lake, the ironworks after the smith", () => {
  let trip = keepPlace(newJourney(map.start), { ...createGame({ levelData: read("levels/lake"), material: read("materials/oxygen"), metrics, carried: { unlocked: LAKE, learned: [], selected: "bubble", uses: {}, seen: ["lake.memory"] } }).toSave(), done: true }, map); assert.deepEqual(trip.known, ["lake", "oasis"]);
  const g = start(openPlace(trip, oasis.id)), memo = {}; while (!g.state.seen.includes("oasis.smith")) { trip = keepPlace(trip, g.toSave(), map); assert.deepEqual(trip.known, ["lake", "oasis"]); for (let i = 0; i < 30 && !g.state.seen.includes("oasis.smith"); i++) act(g, decide(g, { memo })); }
  trip = keepPlace(trip, g.toSave(), map); assert.deepEqual(trip.known, ["lake", "oasis", "ironworks"]); assert.equal(playThrough(g).won, true); trip = readJourney(JSON.stringify(keepPlace(trip, g.toSave(), map)), map.start);
  const works = read(`levels/${map.places.find((p) => p.id === "ironworks").level}`), next = createGame({ levelData: works, material: read(`materials/${works.material}`), metrics, ...openPlace(trip, works.id) }); assert.equal(next.state.people, "kabilas"); assert.deepEqual(next.state.unlocked, [...LAKE, ...POWERS]); const run = playThrough(next); assert.equal(run.won, true, run.why); assert.equal(next.state.unlocked.length, 9);
  trip = keepPlace(trip, next.toSave(), map); assert.equal(trip.people, "kabilas"); const home = start(openPlace(trip, oasis.id)); go(home, 3); assert.equal(home.state.mode, "play", "a finished oasis is just somewhere to walk round"); assert.deepEqual([home.state.player.x, home.state.player.z], oasis.back_at);
});
test("a save from before there was an oasis finds it, and keeps the ironworks", () => { const old = { ...newJourney(map.start), known: ["lake", "ironworks"], places: { lake: { done: true } } }; assert.deepEqual([...showPlaces(old, map).known].sort(), ["ironworks", "lake", "oasis"]); });
