// Blocks that stack: raising, riding, what brings them down, saves, and whether a level is still safe at any limit.
import test from "node:test";
import assert from "node:assert/strict";
import { createGame, parseLevel, checkLevel, solveLevel, waysFrom, stackLimit, withStack, readSave, SAVE_VERSION, NO_MATERIAL } from "../src/rules.js";
import { newJourney, keepPlace, openPlace, startOver } from "../src/journey.js";
import { read, list } from "./data.mjs";
import { seeds } from "./seeds.mjs";

const metrics = read("metrics"), iron = read("materials/iron"), DT = 1 / 60, still = { x: 0, z: 0 }, LIMIT = metrics.powers.block.stack, MOST = metrics.powers.block.max_blocks;
const legend = { "#": "wall", ".": "floor", P: "player", X: "exit", E: "enemy" };
const field = (more = {}) => ({ id: "field", powers: ["block", "shape", "break"], low_jump: true, height_unit: 0.5, legend, ground: ["#############", "#...........#", "#.P......E..#", "#..........X#", "#############"], height: ["9999999999999", "9222225555559", "9222222222229", "9222222222229", "9999999999999"], ...more });
const start = ({ stack = LIMIT, save = null, more, ...rest } = {}) => createGame({ levelData: field(more), material: iron, metrics: withStack(metrics, stack), save, ...rest });
const steps = (g, seconds, move = still) => { const out = []; for (let t = 0; t < seconds; t += DT) { g.step(DT, move); out.push(...g.takeEvents()); } return out; };
const put = (g, x, z) => Object.assign(g.state.player, { x, z, ground: g.top(g.cellAt(x, z)), lift: 0, air: false, vy: 0, firm: { x, z } }), use = (g, power, x, z) => { g.state.cool = 0; const t = g.usePower(power, { x, z }); steps(g, DT); return t; };
const raise = (g, x, z, n) => { for (let i = 0; i < n; i++) assert.equal(use(g, "block", x, z).does, "block"); }, high = (g, x, z) => g.cellAt(x, z).block, asleep = (g) => { g.state.enemies[0].alive = false; return g; };

test("there's one number for how high a stack can be, and it's never more than can stand", () => {
  assert.equal(LIMIT, 2); assert.equal(stackLimit(metrics), 2); assert.equal(stackLimit(withStack(metrics, 9)), MOST); assert.equal(stackLimit(metrics), 2, "asking about another limit doesn't change this one");
  const g = asleep(start()); assert.equal(g.state.stack, 2); assert.ok(!("stack" in g.toSave()), "the limit isn't saved");
  put(g, 3.5, 3.5); raise(g, 5.5, 3.5, 2); assert.equal(g.target("block", { x: 5.5, z: 3.5 }).does, "lower"); g.state.stack = 3; raise(g, 5.5, 3.5, 1); assert.equal(high(g, 5.5, 3.5), 3, "changing that one number is all an upgrade needs");
});

test("each layer is half a step, one more on a full stack brings it down, and at a limit of one nothing has changed", () => {
  for (const n of [1, 2, 3, 4]) {
    const g = asleep(start({ stack: n })); put(g, 3.5, 3.5);
    for (let i = 1; i <= n; i++) { raise(g, 5.5, 3.5, 1); assert.equal(g.top(g.cellAt(5.5, 3.5)), 1 + i / 2); assert.equal(g.state.blocks.length, i); }
    assert.ok(g.ready("block")); assert.equal(use(g, "block", 5.5, 3.5).does, "lower"); assert.deepEqual([high(g, 5.5, 3.5), g.state.blocks.length, g.top(g.cellAt(5.5, 3.5))], [0, 0, 1]);
  }
});

test("you ride up a stack you're standing on, and step off onto a ledge that one Block can't reach", () => {
  const g = asleep(start()); put(g, 7.5, 2.5); use(g, "block", 7.5, 1.5); assert.equal(high(g, 7.5, 2.5), 1, "it goes at the foot of the ledge, under you"); assert.equal(g.feet(g.state.player), 1.5); steps(g, 1, { x: 0, z: -1 }); assert.ok(g.state.player.z > 2, "one isn't enough");
  put(g, 7.5, 2.5); use(g, "block", 7.5, 1.5); assert.equal(g.feet(g.state.player), 2); assert.ok(!g.state.player.air); steps(g, 1, { x: 0, z: -1 }); assert.ok(g.state.player.z < 2); assert.equal(g.state.player.ground, 2.5);
});

test("every layer counts towards the four, and one too many brings down the oldest whole stack, but not one you're on", () => {
  const g = asleep(start()); put(g, 4.5, 2.5); raise(g, 3.5, 3.5, 2); raise(g, 5.5, 3.5, 2); assert.equal(g.state.blocks.length, MOST);
  raise(g, 6.5, 2.5, 1); assert.deepEqual([high(g, 3.5, 3.5), high(g, 5.5, 3.5), high(g, 6.5, 2.5)], [0, 2, 1]);
  put(g, 5.5, 3.5); raise(g, 6.5, 2.5, 1); raise(g, 4.5, 2.5, 1); assert.deepEqual([high(g, 5.5, 3.5), high(g, 6.5, 2.5), high(g, 4.5, 2.5)], [2, 0, 1], "the one you're on is older, but it stays");
  const full = asleep(start()); for (const [x, z] of [[3.5, 2.5], [4.5, 2.5], [3.5, 3.5], [4.5, 3.5]]) { put(full, 6.5, 2.5); raise(full, x, z, 1); }
  put(full, 4, 3); for (const [x, z, n] of [[6.5, 2.5, 0], [4.5, 3.5, 1]]) { const t = full.target("block", { x, z }); assert.deepEqual([t.ok, t.does, t.why], n ? [true, "lower", undefined] : [false, "nothing", "full"]); }
  assert.ok(read("powers").block.fails.full); assert.equal(use(full, "block", 6.5, 2.5).ok, false); assert.equal(full.state.blocks.length, 4, "nothing drops from under you");
});

test("a stack falls as one: to Break, and to a charge, which it takes for you", () => {
  const g = asleep(start()); put(g, 3.5, 3.5); raise(g, 5.5, 3.5, 2); assert.equal(use(g, "break", 5.5, 3.5).does, "lower"); assert.equal(high(g, 5.5, 3.5), 0);
  for (const on of [false, true]) { // behind one, and up on top of it
    const m = start(), e = m.state.enemies[0]; put(m, 4.5, 2.5); raise(m, 6.5, 2.5, 2); if (on) put(m, 6.5, 2.5); Object.assign(e, { x: 8, z: 2.5, phase: "charge", t: 0.45, dir: { x: -1, z: 0 } });
    const seen = steps(m, 0.4).map((o) => o.type); assert.ok(seen.includes("crash") && !seen.includes("hurt")); assert.equal(high(m, 6.5, 2.5), 0); assert.equal(e.phase, "stagger"); if (on) assert.equal(m.feet(m.state.player), 1, "no hiding place");
  }
});

test("a flame stops at a stack, and Burst and Press leave it standing", () => {
  const g = start({ more: { enemy_fire: true } }), e = g.state.enemies[0]; g.state.unlocked.push("burst", "press"); put(g, 3.5, 2.5); raise(g, 5.5, 2.5, 2);
  Object.assign(e, { x: 9.5, z: 2.5, armoured: false, phase: "steer", t: 9, dir: { x: -1, z: 0 }, fire: { x: 7.5, z: 2.5, y: 1, dir: { x: -1, z: 0 }, wait: 0, t: 3, tail: [], under: false } });
  const seen = []; for (let i = 0; i < 90 && e.fire; i++) { g.step(DT, still); seen.push(...g.takeEvents().map((o) => o.type)); } assert.ok(seen.includes("flame_out") && !seen.includes("hurt")); assert.equal(high(g, 5.5, 2.5), 2);
  e.alive = false; use(g, "press", 5.5, 2.5); assert.equal(high(g, 5.5, 2.5), 2); put(g, 5.5, 2.5); assert.equal(use(g, "burst", 5.5, 2.5).does, "burst"); steps(g, 2); assert.deepEqual([high(g, 5.5, 2.5), g.feet(g.state.player)], [2, 2]);
});

test("you can't lift an enemy any higher than one Block does now", () => {
  const g = start(), e = g.state.enemies[0]; put(g, 4.5, 2.5); raise(g, 6.5, 2.5, 1); Object.assign(e, { x: 6.5, z: 2.5, ground: 1.5, phase: "stagger", t: 9 }); assert.equal(g.target("block", { x: 6.5, z: 2.5 }).does, "spike");
  put(g, 6.5, 3.5); assert.equal(g.target("block", { x: 6.5, z: 1.5 }).does, "lower", "pointing at the ledge behind it picks the Block it's on"); e.alive = false; assert.equal(g.target("block", { x: 6.5, z: 1.5 }).does, "block");
});

test("a stack stops short of a roof, whatever the limit", () => {
  for (const [at, fits] of [[2.2, 0], [2.5, 1], [2.9, 1], [3, 2], [3.4, 2], [3.5, 3], [9, 4]]) {
    const g = asleep(start({ stack: 4, more: { roofs: [{ area: [5, 2, 5, 3], at }] } })); put(g, 3.5, 3.5); raise(g, 5.5, 3.5, fits); const t = g.target("block", { x: 5.5, z: 3.5 });
    assert.deepEqual([t.does, t.why], fits ? ["lower", undefined] : ["nothing", "wall"], `a roof at ${at}`);
  }
});

test("a save holds the height of each stack, with the same version, and leaves out what doesn't fit", () => {
  const g = asleep(start()); put(g, 4.5, 2.5); raise(g, 6.5, 2.5, 2); raise(g, 3.5, 3.5, 1); const save = JSON.parse(JSON.stringify(g.toSave())), i = g.cellAt(6.5, 2.5).i, open = (blocks, more) => start({ save: readSave(JSON.stringify({ ...save, blocks }), "field"), ...more });
  assert.equal(save.schema_version, SAVE_VERSION); assert.deepEqual(save.blocks, [i, i, g.cellAt(3.5, 3.5).i]);
  const back = open(save.blocks); assert.deepEqual([high(back, 6.5, 2.5), high(back, 3.5, 3.5)], [2, 1]); assert.deepEqual(back.toSave().blocks, save.blocks); put(back, 4.5, 2.5); assert.equal(use(back, "block", 6.5, 2.5).does, "lower");
  assert.equal(high(open([i]), 6.5, 2.5), 1, "one from before there were stacks"); assert.equal(high(open([]), 6.5, 2.5), 0);
  const many = open(Array(50).fill(i)); assert.deepEqual([high(many, 6.5, 2.5), many.state.blocks.length], [2, 2]);
  const low = open([i, i], { more: { roofs: [{ area: [6, 2, 6, 2], at: 2.6 }] } }); assert.deepEqual([high(low, 6.5, 2.5), low.state.blocks.length], [1, 1]); assert.equal(open([g.cellAt(11.5, 3.5).i]).state.blocks.length, 0, "never on the way out");
  const on = asleep(start()); put(on, 6.5, 2.5); raise(on, 6.5, 2.5, 2); const up = start({ save: readSave(JSON.stringify(on.toSave()), "field") }); steps(up, 0.2); assert.equal(up.feet(up.state.player), 2, "you come back on top of it");
  for (const bad of [null, "x", [9999], [[i]], [null]]) assert.ok(open(bad).state.blocks.every(Number.isInteger));
});

test("a mark under a stack stays, before a reload and after one: you land on top", () => {
  const g = asleep(start()); g.state.unlocked.push("mark"); put(g, 5.5, 2.5); assert.equal(use(g, "mark", 5.5, 2.5).does, "mark"); put(g, 3.5, 2.5); raise(g, 5.5, 2.5, 2);
  for (const o of [g, start({ save: readSave(JSON.stringify(g.toSave()), "field") })]) { put(o, 2.5, 3.5); assert.ok(o.ready("mark")); assert.equal(use(o, "mark", 2.5, 3.5).does, "back"); steps(o, 0.2); assert.deepEqual([o.state.player.x, o.state.player.z, o.feet(o.state.player), high(o, 5.5, 2.5)], [5.5, 2.5, 2, 2]); }
});

test("the button lights only when a tap does something, up to a full stack and back down", () => {
  const g = asleep(start()); put(g, 3.5, 3.5); g.state.player.look = { x: 1, z: 0 };
  for (const [does, n] of [["block", 1], ["block", 2], ["lower", 0], ["block", 1]]) { g.state.cool = 0; assert.ok(g.ready("block")); assert.equal(g.usePower("block", g.autoAim("block")).does, does); steps(g, DT); assert.equal(high(g, 4.5, 3.5), n); }
});

test("you can't get stuck on stacks or between them, however you mash", () => {
  for (const seed of seeds(Number(process.env.SEEDS ?? 60))) {
    let n = seed * 7919; const random = () => (n = (n * 48271) % 2147483647) / 2147483647, stack = 1 + (seed % 4), g = asleep(start({ stack })), p = g.state.player; let move = still, jump = false; put(g, 4.5, 2.5);
    for (let i = 0; i < 600 && g.state.mode === "play"; i++) {
      if (random() < 0.05) move = { x: Math.round(random() * 2 - 1), z: Math.round(random() * 2 - 1) }; if (random() < 0.08) jump = !jump; if (random() < 0.12) { g.state.cool = 0; g.usePower(random() < 0.9 ? "block" : "break", { x: p.x + random() * 4 - 2, z: p.z + random() * 4 - 2 }); }
      g.step(DT, { ...move, jump }); const where = `seed ${seed}, step ${i}`; assert.ok(!g.solid(g.cellAt(p.x, p.z)) && Number.isFinite(g.feet(p)), where); assert.ok(g.state.blocks.length <= MOST, where);
      for (const c of g.level.cells) assert.equal(g.state.blocks.filter((k) => k === c.i).length, c.block, where); assert.ok(g.level.cells.every((c) => c.block <= stack), where);
    }
    if (g.state.mode !== "play") continue; steps(g, 1); const from = { x: p.x, z: p.z }; let far = 0; // with no power at all, you can always walk off, even if it's only to the edge of the next stack
    for (const v of [{ x: 1, z: 0 }, { x: -1, z: 0 }, { x: 0, z: 1 }, { x: 0, z: -1 }]) { steps(g, 0.3, v); far = Math.max(far, Math.hypot(p.x - from.x, p.z - from.z)); } assert.ok(far > 0.15, `seed ${seed}: can't move`);
  }
});

// ---------- the level check ----------

test("what the level check says about ledges is what really happens, at every limit", () => {
  for (const stack of [1, 2, 3, 4]) for (let up = 1; up <= 7; up++) for (const low of [true, false]) {
    const data = { ...field({ low_jump: low }), height: ["9999999999999", `922222${String(2 + up).repeat(6)}9`, "9222222222229", "9222222222229", "9999999999999"] }, M = withStack(metrics, stack), level = parseLevel(data, iron), foot = level.cells.find((c) => c.c === 7 && c.r === 2), ledge = level.cells.find((c) => c.c === 7 && c.r === 1), has = new Set(["block"]);
    const g = asleep(createGame({ levelData: data, material: iron, metrics: M })), p = g.state.player; put(g, 7.5, 2.5); raise(g, 7.5, 2.5, stack); const walked = (steps(g, 0.6, { x: 0, z: -1 }), p.z < 2 && g.cellAt(p.x, p.z) === g.cellAt(7.5, 1.5)); let jumped = walked;
    if (!walked) { g.step(DT, { x: 0, z: -1, jump: true, press: true }); steps(g, 1, { x: 0, z: -1, jump: true }); jumped = p.z < 2; }
    const where = `${stack} high, a ledge of ${up / 2}, ${low ? "low" : "normal"} jump`; assert.equal(waysFrom(level, M, foot, has).has(ledge), walked || waysFrom(level, M, foot).has(ledge), `${where}, easy`); if (jumped) assert.ok(waysFrom(level, M, foot, has, true).has(ledge), `${where}: somebody can do it, so the check has to know`);
    if (low) assert.equal(waysFrom(level, M, foot, has, true).has(ledge), jumped, `${where}, at best`);
  }
});

const LEVELS = list("levels"), learn = (d) => (d.material ? read(`materials/${d.material}`) : NO_MATERIAL);
test("every level is still safe at the limit players start with, and would be at 3 and 4", () => {
  for (const id of LEVELS) for (const stack of [LIMIT, 3, 4]) { const d = read(`levels/${id}`), c = checkLevel(parseLevel(d, learn(d)), withStack(metrics, stack)); assert.ok(c.ok, `${id} at ${stack}: ${JSON.stringify(c)}`); }
  const d = read("levels/iron_01"); for (const stack of [LIMIT, 3, 4]) for (const brings of [d.brings, []]) for (const p of ["block", "shape", "break"]) assert.equal(solveLevel(parseLevel({ ...d, brings }, iron), withStack(metrics, stack), p, true).exit, false, `${p} at ${stack}`);
});
test("the level check notices what a taller stack gets you up", () => { // the gate and the way out are up on a ledge
  const level = (h) => parseLevel({ id: "up", low_jump: true, height_unit: 0.5, legend: { ...legend, O: "ore", F: "forge", R: "beam", "~": "gap", G: "gate" }, ground: ["##########", "#O.F..R###", "#P......G#", "#.....#~X#", "##########"], height: ["9999999999", "9222222999", `922222${h}${h}${h}9`, `92222292${h}9`, "9999999999"] }, iron), done = (h, n) => checkLevel(level(h), withStack(metrics, n)).exit;
  assert.deepEqual([3, 4, 5, 6, 7].map((h) => [1, 2, 3, 4].find((n) => done(h, n))), [1, 1, 2, 3, 4]);
});

test("the power room has a ledge that takes a stack of two, and nothing less", () => {
  const level = parseLevel(read("levels/power_room"), iron), on = (stack, best) => { const M = withStack(metrics, stack), seen = new Set([level.cells.find((c) => c.x === level.start.x && c.z === level.start.z)]); for (const c of seen) for (const to of waysFrom(level, M, c, new Set(level.given), best)) seen.add(to); return [...seen].some((c) => c.r === 4 && c.c === 12); };
  assert.deepEqual([on(1, false), on(1, true), on(2, false)], [false, false, true]);
});

// WAITING FOR THE OWNER. Finish the oasis, learn Block at the ironworks, then start the oasis over: you keep Block and lose Root, Dash and Burst.
// Two Blocks and a jump then get you up the terrace that's there to teach Burst. This only records what happens today. It isn't a rule: change it once that's decided.
test("WAITING FOR THE OWNER'S DECISION: starting the oasis over with Block, a stack of two gets you up the terrace without Burst", () => {
  const oasis = read("levels/oasis"), sand = read("materials/silicon"), works = read("levels/iron_01"), seen = oasis.scenes.map((s) => s.id).filter((id) => !["oasis.home", "oasis.fire"].includes(id));
  let trip = { ...newJourney({ here: "oasis", known: ["lake", "oasis"] }) }; trip.carried.unlocked = [...oasis.brings]; trip.carried.selected = oasis.brings[0];
  const first = createGame({ levelData: oasis, material: sand, metrics, ...openPlace(trip, "oasis") }); first.state.unlocked.push("root", "dash", "burst"); first.state.seen.push(...seen); trip = keepPlace(trip, first.toSave());
  const forge = createGame({ levelData: works, material: iron, metrics, ...openPlace(trip, "iron_01") }); forge.state.unlocked.push("block", "shape", "break"); trip = startOver(keepPlace(trip, { ...forge.toSave(), done: true }), "oasis"); assert.deepEqual(trip.carried.unlocked, [...oasis.brings, "block", "shape", "break"]);
  const climbs = (stack) => { const g = createGame({ levelData: oasis, material: sand, metrics: withStack(metrics, stack), ...openPlace(trip, "oasis") }); g.state.people = "none"; g.state.seen = seen.filter((id) => id !== "oasis.reveal"); put(g, 24.5, 3.5); g.state.player.swim = false; raise(g, 25.5, 3.5, stack); steps(g, 1, { x: 1, z: 0 }); g.step(DT, { x: 1, z: 0, jump: true, press: true }); steps(g, 1.2, { x: 1, z: 0, jump: true }); return g.state.player.ground === g.cellAt(25.5, 3.5).height; };
  assert.deepEqual([climbs(1), climbs(2)], [false, true]);
  const skips = (stack) => checkLevel(parseLevel({ ...oasis, brings: [...oasis.brings, "block"] }, sand), withStack(metrics, stack)).skippable.sort(); assert.deepEqual(skips(1), ["root"], "one Block already skipped this on a second go"); for (const n of [2, 3, 4]) assert.deepEqual(skips(n), ["burst", "dash", "root"]);
  assert.deepEqual(checkLevel(parseLevel(oasis, sand), metrics).skippable, [], "the first time through, nobody has Block yet, and nothing can be skipped");
});
