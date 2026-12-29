// The powers that work with sparks, heat and wire: conduct, wire and afterglow.
import { seeds } from "./seeds.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { SAVE_VERSION, createGame, parseLevel, checkLevel, solveLevel, circuit, readSave } from "../src/rules.js";
import { playThrough } from "./player.mjs";
import { read, list } from "./data.mjs";

const metrics = read("metrics"), room = read("levels/copper_room"), material = read(`materials/${room.material}`), P = metrics.powers, NEW = ["conduct", "wire", "afterglow"], DT = 1 / 60, WAYS = [["desktop", false], ["touch", true]];
const start = (x, z, more = {}, touch = false) => { const game = createGame({ levelData: room, material, metrics, ...more }), p = game.state.player; game.lighten(touch); if (x) { Object.assign(p, { x, z, firm: { x, z } }); p.ground = game.top(game.cellAt(x, z)); } return game; };
const steps = (game, n, move = {}) => { const out = []; for (let i = 0; i < n; i++) { game.step(DT, { x: 0, z: 0, ...move }); out.push(...game.takeEvents()); } return out; }, types = (log) => log.map((e) => e.type);
const cell = (game, c, r) => game.level.cells[r * game.level.cols + c], kind = (game, k) => game.level.cells.filter((c) => c.kind === k), reopen = (game, spoil = () => {}) => { const s = JSON.parse(JSON.stringify(game.toSave())); spoil(s); return createGame({ levelData: room, material, metrics, save: readSave(JSON.stringify(s), room.id) }); };
const foe = (game, x, z = 3.5, more = {}) => Object.assign(game.state.enemies[0], { x, z, phase: "stagger", t: 9, ...more }), tap = (game, power) => game.usePower(power, game.autoAim(power)); // tap: what a thumb, or the F key, does
const tiny = (ground, more = {}) => createGame({ levelData: { ...room, id: "t", ground, height: ground.map((r) => r.replace(/[^#]/g, "4").replace(/#/g, "9")), hooks: [], roofs: [], goals: [], ...more }, material, metrics });

test("the room can be finished, and each new power opens a way that nothing else does", () => {
  const level = parseLevel(room, material), check = checkLevel(level, metrics); assert.deepEqual([check.ok, check.traps], [true, []]); assert.deepEqual(room.powers.slice(0, 3), NEW);
  const without = (gone) => { const l = parseLevel(room, material); l.given = l.given.filter((p) => !gone.includes(p)); l.studies = []; return solveLevel(l, metrics, null, true).exit; };
  assert.equal(without([]), true); assert.equal(without(["wire"]), false, "the pit"); assert.equal(without(["afterglow"]), false, "the motor with no metal"); assert.equal(without(["conduct", "afterglow"]), false, "the first door");
  for (const [name, touch] of WAYS) { const game = start(0, 0, {}, touch), run = playThrough(game, { seconds: 90 }); assert.equal(run.won, true, `${name}: ${run.why}`); assert.deepEqual([...game.state.stats.used].sort(), [...NEW].sort()); assert.equal(game.state.stats.falls, 0); }
});

test("none of them can skip a puzzle in the places that were here first", () => {
  for (const id of list("levels").filter((l) => l !== room.id && l !== "winding_house")) {
    const data = read(`levels/${id}`), stuff = data.material ? read(`materials/${data.material}`) : undefined, plain = checkLevel(parseLevel(data, stuff), metrics), more = checkLevel(parseLevel({ ...data, brings: [...(data.brings ?? []), ...NEW] }, stuff), metrics);
    assert.deepEqual([more.ok, more.order, more.skippable, more.traps], [plain.ok, plain.order, plain.skippable, plain.traps], id); assert.equal(more.ok, true, id);
    const game = createGame({ levelData: data, material: stuff, metrics, carried: { unlocked: [...NEW], learned: [], selected: null, uses: {}, seen: [] } }), p = game.state.player; assert.ok(NEW.every((n) => game.state.unlocked.includes(n)), id);
    for (const c of game.level.cells) if (!game.solid(c)) {
      Object.assign(p, { x: c.x, z: c.z, ground: game.top(c), lift: 0, air: false, swim: false });
      // Only the three launch tiles on each bank of the optional dispatch shaft line up with its hook.
      const bank = id === "mine" && [3, 13].includes(c.r) && [3, 4, 5].includes(c.c);
      assert.equal(game.ready("conduct"), false, `${id}: conduct at ${c.c}, ${c.r}`);
      assert.equal(game.ready("wire"), bank, `${id}: wire at ${c.c}, ${c.r}`);
    }
  }
});

// ----- conduct -----
for (const [name, touch] of WAYS) test(`conduct, ${name}: a spark runs down the rail, starts the motor and opens the door`, () => {
  const game = start(6.5, 3.2, {}, touch), door = kind(game, "door")[0]; assert.ok(game.solid(door)); assert.equal(game.ready("conduct"), true);
  const t = touch ? tap(game, "conduct") : game.usePower("conduct", { x: 6.5, z: 4.5 }); assert.equal(t.does, "conduct"); const log = game.takeEvents(), run = log.find((e) => e.type === "surge"); assert.equal(run.element, "spark"); assert.deepEqual(run.cells.map((i) => game.level.cells[i].c), [4, 5, 6, 7, 8, 9], "it runs from the coil to the motor"); assert.ok(types(log).includes("started"));
  assert.ok(!game.solid(door) && !game.solid(cell(game, 10, 3))); assert.ok(game.solid(cell(game, 10, 4)), "you still can't walk through the motor"); assert.ok(game.solid(cell(game, 35, 3)), "the other door has nothing to do with it");
  const back = reopen(game); assert.ok(!back.solid(cell(back, 10, 2))); assert.equal(back.goalNow().until, "column:23");
});

test("conduct says why it won't work", () => {
  const why = (game) => [game.ready("conduct"), game.whyNot("conduct")]; assert.deepEqual(why(start(12.5, 3.5)), [false, "other"]); assert.deepEqual(why(start(6.5, 4.5)), [false, "on"], "you'd be standing in it");
  const dead = tiny(["#######", "#P.==X#", "#.....#", "#######"]); assert.deepEqual(why(dead), [false, "dead"]); assert.equal(tap(dead, "conduct").ok, false); assert.ok(types(dead.takeEvents()).includes("fizzle")); assert.equal(dead.state.live.length, 0); assert.equal(dead.state.uses.conduct, undefined);
  const wall = tiny(["#######", "#P#=KX#", "#.....#", "#######"]); assert.equal(wall.target("conduct", { x: 3.5, z: 1.5 }).why, "other", "it can't reach through a wall");
});

test("a live rail hurts whoever is on it once, armour or not, and it soon goes dead", () => {
  const game = start(38.5, 3.5), e = foe(game, 40.5), hp = e.hp; e.t = 0; assert.equal(tap(game, "conduct").ok, true); assert.ok(types(steps(game, 2)).includes("shock")); assert.equal(e.hp, hp - P.conduct.damage); assert.equal(e.phase, "stagger"); steps(game, 40); assert.equal(e.hp, hp - P.conduct.damage, "only once");
  steps(game, 60 * P.conduct.time); assert.equal(game.state.live.length, 0);
  const iron = start(38.5, 3.5), a = foe(iron, 40.5, 3.5, { armoured: true, t: 0 }), full = a.hp; tap(iron, "conduct"); steps(iron, 2); assert.equal(a.hp, full, "armour carries a spark, but isn't broken by it"); assert.ok(a.phase === "stagger" && a.t > P.conduct.stun - 0.1);
});

test("metal that touches a flame carries heat, which does nothing to armour", () => {
  const at = (armoured) => { const game = start(43.5, 3.6), e = foe(game, 43.5, 5.5, { armoured }), hp = e.hp; e.phase = "sleep"; assert.equal(game.usePower("conduct", { x: 43.5, z: 5.5 }).ok, true); const log = steps(game, 2); assert.equal(log.find((o) => o.type === "shock").element, "heat"); return [hp - e.hp, types(log).includes("clang")]; };
  assert.deepEqual(at(false), [P.conduct.damage, false]); assert.deepEqual(at(true), [0, true]);
});

test("stepping on live metal hurts you once, and you can jump over it", () => {
  const game = start(39.6, 3.5), p = game.state.player; foe(game, 46.5, 1.5); tap(game, "conduct"); const log = steps(game, 20, { x: 1 }); assert.equal(p.hearts, 3); assert.equal(types(log).filter((t) => t === "hurt").length, 1);
  const hop = start(39.3, 3.5), q = hop.state.player; foe(hop, 46.5, 1.5); tap(hop, "conduct"); steps(hop, 30, { x: 1, jump: true }); assert.ok(q.x > 41 && q.hearts === 4, `${q.x}`);
});

test("only joined-up metal counts, and a level can't have a door that nothing opens", () => {
  const level = parseLevel(room, material), at = (c, r) => level.cells[r * level.cols + c]; assert.equal(circuit(level, at(6, 4)).motors.length, 1); assert.equal(circuit(level, at(40, 3)).gives, "spark"); assert.equal(circuit(level, at(43, 5)).gives, "heat");
  assert.throws(() => tiny(["######", "#P.DX#", "######"]), /motor/);
});

// ----- wire -----
for (const [name, touch] of WAYS) test(`wire, ${name}: swings you over the pit, and lands you on solid ground`, () => {
  const game = start(13.5, 3.5, {}, touch), p = game.state.player; p.look = { x: 1, z: 0 }; assert.equal(game.ready("wire"), true); const t = touch ? tap(game, "wire") : game.usePower("wire", { x: 18.5, z: 3.5 }); assert.equal(t.does, "wire");
  let low = Infinity, high = 0; for (let i = 0; i < 90 && p.leap; i++) { steps(game, 1); if (game.cellAt(p.x, p.z).kind === "pit") low = Math.min(low, game.feet(p)); high = Math.max(high, game.feet(p)); } assert.ok(low >= 2 && high + metrics.player.tall <= room.roofs[0].at + 1e-6, `${low} to ${high}`);
  const log = steps(game, 30); assert.ok(!types(log).includes("lost")); assert.ok(p.x > 23.3 && !p.air, `${p.x}`); assert.equal(p.hearts, 4);
});

test("wire says why it won't work", () => {
  const why = (x, z, look = 1) => { const game = start(x, z); game.state.player.look = { x: look, z: 0 }; return [game.ready("wire"), game.whyNot("wire")]; };
  assert.deepEqual(why(3.5, 3.5), [false, "other"]); assert.deepEqual(why(12.4, 3.5), [false, "far"]); assert.deepEqual(why(40.5, 3.5), [false, "under"]);
  const shut = tiny(["#########", "#P..###X#", "#.......#", "#########"], { hooks: [{ at: [3, 1], height: 4 }] }); assert.equal(shut.whyNot("wire"), "land", "there's a wall on the far side");
  const air = start(38.5, 3.5); steps(air, 5, { jump: true }); assert.equal(air.whyNot("wire"), "air");
  const game = start(12.4, 3.5); tap(game, "wire"); steps(game, 60); assert.ok(Math.abs(game.state.player.x - 12.4) < 0.01 && !game.state.player.leap); assert.equal(game.state.uses.wire, undefined);
});

test("you swing right over a charge, unhurt", () => {
  const game = start(38.5, 3.5), p = game.state.player; p.look = { x: 1, z: 0 }; foe(game, 41, 3.5, { phase: "charge", t: 0.45, dir: { x: -1, z: 0 } }); assert.equal(tap(game, "wire").ok, true); steps(game, 60); assert.equal(p.hearts, 4); assert.ok(p.x > 42 && game.state.enemies[0].x < 40, `${p.x}, ${game.state.enemies[0].x}`);
});

test("leaving in the middle of a swing puts you back where you jumped off", () => {
  const game = start(13.5, 3.5), p = game.state.player; steps(game, 2); game.usePower("wire", { x: 18.5, z: 3.5 }); steps(game, 30); assert.ok(p.leap && game.cellAt(p.x, p.z).kind === "pit"); const back = reopen(game), q = back.state.player; assert.ok(Math.abs(q.x - 13.5) < 0.2 && !q.leap); assert.equal(back.ready("wire"), true);
});

test("nothing else gets you over the pit", () => {
  let seed = 7; const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647, tries = Math.ceil((Number(process.env.SEEDS) || 300) / 3);
  for (let i = 0; i < tries; i++) { const game = start(11.6 + random() * 2.3, 1.4 + random() * 4), p = game.state.player; game.state.unlocked = game.state.unlocked.filter((o) => o !== "wire"); let jump = false;
    for (let n = 0; n < 240; n++) { if (random() < 0.1) jump = !jump; if (random() < 0.15) game.usePower(["dash", "drift", "burst", "bubble"][Math.floor(random() * 4)], { x: p.x + 2, z: p.z }); steps(game, 1, { x: random() < 0.95 ? 1 : 0, jump }); assert.ok(p.x < 23, `try ${i}`); } }
});

// ----- afterglow -----
for (const [name, touch] of WAYS) test(`afterglow, ${name}: carry a spark to a motor no metal reaches`, () => {
  const game = start(26.5, 4.4, {}, touch), p = game.state.player, door = cell(game, 35, 3); assert.equal(game.ready("afterglow"), true);
  if (touch) game.swing(game.swingAim()); else tap(game, "afterglow"); assert.equal(p.glow?.element, "spark"); assert.ok(types(game.takeEvents()).includes("afterglow"));
  steps(game, 60); Object.assign(p, { x: 34.5, z: 2.5 }); assert.ok(p.glow); game.swing(touch ? game.swingAim() : { x: 35.5, z: 2.5 }); assert.ok(types(game.takeEvents()).includes("started")); assert.ok(!game.solid(door)); assert.ok(!reopen(game).solid(cell(game, 35, 3)));
});

test("the glow fades, and without it your sword does nothing to a motor", () => {
  const game = start(26.5, 4.4), p = game.state.player; tap(game, "afterglow"); assert.ok(types(steps(game, 60 * P.afterglow.time + 5)).includes("faded")); assert.equal(p.glow, null); Object.assign(p, { x: 34.5, z: 2.5 }); game.swing({ x: 35.5, z: 2.5 }); assert.ok(game.solid(cell(game, 35, 3)));
  Object.assign(p, { glow: { element: "heat", t: 3 } }); steps(game, 60); game.swing({ x: 35.5, z: 2.5 }); assert.ok(game.solid(cell(game, 35, 3)), "heat doesn't turn a motor");
});

test("afterglow needs something to swing through, and says so", () => {
  const game = start(30.5, 3.5); assert.deepEqual([game.ready("afterglow"), game.whyNot("afterglow")], [false, "other"]); assert.equal(tap(game, "afterglow").ok, false); assert.equal(game.state.player.glow, null);
  const plain = start(26.5, 4.4); plain.state.unlocked = ["conduct"]; plain.swing({ x: 26.5, z: 5.5 }); assert.equal(plain.state.player.glow, null, "nobody gets it without the power");
});

test("your blows carry what touched you: a spark stuns and hurts more, and armour only stops the hurt", () => {
  const blow = (glow, armoured = false) => { const game = start(38.5, 3.5), e = foe(game, 39.6, 3.5, { armoured, phase: "windup", t: 0.5 }), hp = e.hp; game.state.player.glow = glow && { element: glow, t: 3 }; game.swing({ x: e.x, z: e.z }); return [hp - e.hp, e.phase]; };
  assert.deepEqual(blow(null), [1, "windup"]); assert.deepEqual(blow("spark"), [2, "stagger"]); assert.deepEqual(blow("heat"), [2, "windup"]); assert.deepEqual(blow("spark", true), [0, "stagger"]); assert.deepEqual(blow("heat", true), [0, "windup"]);
});

test("whatever hurts you can go back where it came from", () => {
  const game = start(39.6, 3.5), p = game.state.player; foe(game, 46.5, 1.5); tap(game, "conduct"); steps(game, 12, { x: 1 }); assert.equal(p.glow?.element, "spark");
  for (const [armoured, want] of [[false, "heat"], [true, undefined]]) { const hit = start(42.5, 3.5), q = hit.state.player; foe(hit, 44.2, 3.5, { armoured, phase: "charge", t: 0.45, dir: { x: -1, z: 0 } }); steps(hit, 30); assert.equal(q.hearts, 3); assert.equal(q.glow?.element, want); }
});

test("falling takes the glow away, and so does a reload. Nothing else is lost", () => {
  const game = start(26.5, 4.4), p = game.state.player; tap(game, "afterglow"); const back = reopen(game); assert.equal(back.state.player.glow, null); assert.equal(back.state.uses.afterglow, 1); assert.equal(back.toSave().schema_version, SAVE_VERSION);
  p.hearts = 1; p.hurt = p.safe = 0; foe(game, 27.8, 4.4, { phase: "charge", t: 0.45, dir: { x: -1, z: 0 } }); steps(game, 30); assert.equal(game.state.mode, "dead"); steps(game, 120); assert.equal(game.state.mode, "play"); assert.equal(p.glow, null);
});

// ----- saves -----
test("a damaged save can't shut you in", () => {
  const game = start(6.5, 3.2); tap(game, "conduct"); const motor = cell(game, 10, 4).i, coil = cell(game, 3, 4).i, door = cell(game, 10, 2).i;
  const half = reopen(game, (s) => { s.broken = [motor]; }); assert.ok(!half.solid(half.level.cells[door]), "a motor that's running has its door open");
  const odd = reopen(game, (s) => { s.broken = [coil]; }); Object.assign(odd.state.player, { x: 6.5, z: 3.2 }); assert.equal(odd.ready("conduct"), true, "a coil never runs out");
  for (const bad of ["x", null, [9999], [-1], {}]) { const g = reopen(game, (s) => { s.broken = bad; }); assert.equal(playThrough(g, { seconds: 90 }).won, true, JSON.stringify(bad)); }
});

test("no amount of mashing these can break the room or leave you stuck", () => {
  for (const seed of seeds(Number(process.env.SEEDS ?? 50))) {
    let n = seed * 7919, move = {}, jump = false; const random = () => (n = (n * 48271) % 2147483647) / 2147483647, game = start(0, 0, {}, seed % 2 === 0), p = game.state.player; playThrough(game, { seconds: random() * 14 });
    for (let t = 0; t < 20 && game.state.mode !== "won"; t += DT) {
      if (random() < 0.05) move = { x: Math.round(random() * 2 - 1), z: Math.round(random() * 2 - 1) }; if (random() < 0.08) jump = !jump;
      if (random() < 0.1) { const power = game.powers[Math.floor(random() * game.powers.length)]; if (random() < 0.5) tap(game, power); else game.usePower(power, { x: p.x + random() * 10 - 5, z: p.z + random() * 10 - 5 }); }
      if (random() < 0.05) game.swing({ x: p.x + random() * 4 - 2, z: p.z + random() * 4 - 2 });
      steps(game, 1, { ...move, jump }); const c = game.cellAt(p.x, p.z), where = `seed ${seed} at ${t.toFixed(2)}s`; assert.ok(c && !game.solid(c), `${where}: inside something`); assert.ok(p.lift >= 0 && Number.isFinite(p.x + p.z + p.lift), where);
    }
    const back = reopen(game); if (game.state.mode === "won") continue; const run = playThrough(back, { seconds: 90 }); assert.equal(run.won, true, `seed ${seed}: ${run.why} from ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
  }
});
