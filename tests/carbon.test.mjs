// Mark, Press and Burn: a spot to jump back to, a point that cracks stone, and charcoal that blazes with a pocket and a flame.
import { seeds } from "./seeds.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { createGame, parseLevel, checkLevel, solveLevel, waysFrom, readSave } from "../src/rules.js";
import { playThrough } from "./player.mjs";
import { read } from "./data.mjs";

const metrics = read("metrics"), room = read("levels/carbon_room"), material = read("materials/carbon"), P = metrics.powers, DT = 1 / 60;
const start = (x, z, more = {}) => { const game = createGame({ levelData: room, material, metrics, ...more }), p = game.state.player; if (x) put(game, x, z); return game; };
const put = (game, x, z) => { const p = game.state.player; Object.assign(p, { x, z }); p.ground = game.top(game.cellAt(x, z)); return p; };
const steps = (game, n, move = {}) => { for (let i = 0; i < n; i++) game.step(DT, { x: 0, z: 0, ...move }); return game.takeEvents().map((e) => e.type); };
const use = (game, power, x, z) => { const p = game.state.player; return game.usePower(power, { x: x ?? p.x, z: z ?? p.z }); };
const reload = (game, change = (s) => s) => createGame({ levelData: room, material, metrics, save: readSave(JSON.stringify(change(game.toSave())), room.id) });
const cellsOf = (game, kind) => game.level.cells.filter((c) => c.kind === kind), foe = (game) => game.state.enemies[0], HIGH = 6 * 0.7, LOW = 0.7;
const small = (rows, heights, more = {}) => ({ schema_version: 1, id: "t", title: "t", material: null, height_unit: 0.5, legend: room.legend, ground: rows, height: heights, ...more });

test("the carbon room can be finished, and uses every new power", () => {
  const check = checkLevel(parseLevel(room, material), metrics); assert.deepEqual([check.ok, check.traps], [true, []]);
  const game = start(), run = playThrough(game, { seconds: 120 }); assert.equal(run.won, true, run.why); for (const w of ["mark", "back", "press", "burn", "pocket"]) assert.ok(game.state.stats.used.includes(w), w); assert.equal(game.state.stats.falls, 0);
});
test("a new player can learn all three from the study objects", () => {
  const levelData = { ...small(["##########", "#VDL.....#", "#P......X#", "##########"], ["9999999999", "9555555559", "9555555559", "9999999999"]), material: "carbon" }, game = createGame({ levelData, material, metrics });
  for (const s of game.level.studies) { put(game, s.x, s.z + 1); steps(game, 1); assert.ok(game.openStudy()); for (const t of ["strike", "heat", "look"]) game.runTest(t); game.startQuiz(); while (game.state.study.phase === "quiz") { game.answer(game.state.study.question.right); game.next(); } game.closeStudy(); }
  assert.deepEqual(game.state.unlocked, ["mark", "press", "burn"]);
});

test("a hint goes once its task is done another way, or you've walked on", () => {
  const at = (game, x, z = 3.5) => { put(game, x, z); steps(game, 2); return game.goalNow().until; }, clear = (game, kind) => { for (const c of cellsOf(game, kind)) c.broken = true; };
  const game = start(); assert.equal(at(game, 3.5), "used:mark"); assert.equal(at(game, 9.5), "used:mark"); assert.equal(at(game, 12.5), "plug", "past the hollow without a mark"); assert.equal(at(game, 3.5), "plug", "and it doesn't come back"); clear(game, "plug");
  assert.equal(at(game, 17), "cover"); assert.equal(at(game, 26.5, 2.5), "timber", "beside the timber, with the enemy still up"); assert.equal(at(game, 18), "cover", "back by the enemy"); foe(game).armoured = false; assert.equal(at(game, 18), "enemy"); clear(game, "timber"); assert.equal(at(game, 33), "exit", "the enemy is behind you");
  const early = start(3.5, 3.5); use(early, "mark"); steps(early, 40); use(early, "mark"); assert.equal(at(early, 4.5), "been:6,4,9,5"); assert.equal(at(early, 12.5), "plug", "marked, but never went down");
  const down = start(7.5, 3.5); use(down, "mark"); steps(down, 100, { z: 1 }); assert.equal(down.goalNow().until, "used:back"); steps(down, 40); use(down, "mark"); steps(down, 2); assert.equal(down.goalNow().until, "plug");
  assert.equal(at(reload(game), 3.5), "exit", "after a reload too");
});

// ----- mark -----
test("mark leaves one spot, and using it again jumps back and uses it up", () => {
  const game = start(3.5, 3.5), p = game.state.player; assert.equal(use(game, "mark").does, "mark"); steps(game, 120, { x: 1 }); assert.ok(p.x > 8);
  assert.equal(use(game, "mark").does, "back"); assert.deepEqual([p.x, p.z], [3.5, 3.5]); assert.equal(game.state.mark, null); steps(game, 60); assert.equal(use(game, "mark").does, "mark");
});
test("a mark needs solid ground: not the air, a hollow, a block, a bridge or water", () => {
  const air = start(3.5, 3.5); steps(air, 8, { jump: true }); assert.equal(use(air, "mark").why, "air"); assert.equal(air.state.mark, null); assert.equal(air.ready("mark"), false);
  const on = start(3.5, 3.5); on.cellAt(3.5, 3.5).block = true; steps(on, 1); assert.equal(use(on, "mark").why, "soft");
  const lake = createGame({ levelData: read("levels/element_room"), metrics, carried: { unlocked: ["mark"] } }); put(lake, 10.5, 3.5); steps(lake, 5); assert.equal(use(lake, "mark").why, "wet");
  const wind = small(["#######", "#P...X#", "#######"], ["9999999", "9555559", "9999999"], { powers: ["mark"], legend: { ...room.legend, ".": "gust" } }), windy = createGame({ levelData: wind, metrics }); put(windy, 3.5, 1.5); assert.equal(use(windy, "mark").why, "soft");
});
test("you can jump back in mid-air, and out of a charge", () => {
  const game = start(16.5, 3.5), p = game.state.player, e = foe(game); use(game, "mark"); put(game, 19, 3.5); Object.assign(e, { phase: "charge", t: 0.4, dir: { x: -1, z: 0 } }); steps(game, 1); game.state.cool = 0; assert.equal(use(game, "mark").does, "back"); steps(game, 25); assert.equal(p.hearts, 4);
  const up = start(3.5, 3.5); use(up, "mark"); steps(up, 40, { x: 1 }); steps(up, 10, { x: 1, jump: true }); assert.ok(up.state.player.air); assert.equal(use(up, "mark").does, "back"); assert.equal(up.state.player.air, false);
});
test("a hollow puts you back if you have no mark. With one, you can stay, and the mark is the way out", () => {
  const down = (marked) => { const game = start(7.5, 3.5); game.state.unlocked.push("burst"); if (marked) use(game, "mark"); const log = steps(game, 60, { z: 1 }); return [game, log.concat(steps(game, 120))]; };
  const [without, log] = down(false); assert.ok(log.includes("hollow") && log.includes("rescued")); assert.equal(without.state.player.ground, HIGH); assert.equal(without.state.player.hearts, 4);
  const [game, quiet] = down(true), p = game.state.player; assert.ok(!quiet.includes("hollow")); assert.equal(p.ground, LOW); for (let i = 0; i < 6; i++) { steps(game, 30, { z: -1, jump: true }); steps(game, 10, { z: -1 }); assert.equal(use(game, "burst").ok, true); steps(game, 90, { z: -1, jump: true }); steps(game, 20, { z: -1 }); assert.equal(p.ground, LOW, "no jumping or bursting out"); }
  steps(game, 60); use(game, "mark"); steps(game, 5); assert.equal(p.ground, HIGH);
});
test("a mark survives a reload, even from down in a hollow. A damaged one is dropped, and nothing else", () => {
  const game = start(7.5, 3.5); use(game, "mark"); steps(game, 60, { z: 1 }); const back = reload(game); assert.deepEqual(back.state.mark, { x: 7.5, z: 3.5 }); assert.equal(back.cellAt(back.state.player.x, back.state.player.z).hazard, null); assert.equal(use(back, "mark").does, "back");
  for (const mark of ["x", 7, {}, [], { x: 7.5 }, { x: NaN, z: 1 }, { x: 900, z: 3 }, { x: 0.5, z: 0.5 }, { x: 7.5, z: 4.5 }, { x: "7", z: 3 }]) { const bad = reload(game, (s) => ({ ...s, mark })); assert.equal(bad.state.mark, null, JSON.stringify(mark)); assert.deepEqual(bad.state.stats.used, ["mark"]); steps(bad, 5); }
  const old = game.toSave(); delete old.mark; assert.equal(reload(game, () => old).state.mark, null); assert.equal(old.schema_version, 3);
});
test("a hollow can hold what you need, so Mark can't be skipped, and never traps you", () => {
  // The study object is down in the hollow, and the way on needs what it teaches.
  const levelData = small(["##########", "#P..S...X#", "#.ooS....#", "#.oDS....#", "#.ooS....#", "##########"], ["9999999999", "9555555559", "9511555559", "9515555559", "9511555559", "9999999999"], { material: "carbon", powers: ["mark", "burn"] }), only = { ...material, layers: material.layers.map((l) => l) };
  const level = parseLevel(levelData, only), check = checkLevel(level, metrics); assert.deepEqual([check.ok, check.order, check.traps], [true, ["press"], []]);
  const without = parseLevel({ ...levelData, powers: ["burn"], ground: levelData.ground.map((r) => r.replace("#P..", "#PV.")) }, only); assert.equal(solveLevel(without, metrics, "mark", true).exit, false);
});

test("the room's hollow is too deep to jump, burst or dash out of, even perfectly", () => {
  { const level = parseLevel(room, material), low = level.cells.filter((c) => c.hazard === "hollow"); assert.ok(low.length); for (const c of low) assert.ok([...waysFrom(level, metrics, c, new Set(["burst", "dash", "stream", "drift", "mark", "bubble", "root"]), true)].every((n) => n.hazard === "hollow"), `${c.c},${c.r}`); }
});

// ----- press -----
test("press splits the whole plug from close by, and not from far off", () => {
  const game = start(12.9, 3.5), plug = cellsOf(game, "plug"); assert.ok(plug.every(game.solid)); assert.equal(game.ready("press"), true); assert.equal(use(game, "press", 14.5, 3.5).does, "split"); assert.ok(plug.every((c) => !game.solid(c)));
  const far = start(10, 3.5); assert.equal(far.ready("press"), false); assert.equal(use(far, "press", 14.5, 3.5).why, "other"); assert.ok(cellsOf(far, "plug").every(far.solid)); assert.ok(cellsOf(reload(game), "plug").every((c) => !game.solid(c)));
});
test("nothing else gets through a plug", () => {
  const game = start(12.9, 3.5); game.swing({ x: 14.5, z: 3.5 }); use(game, "bubble", 14.5, 3.5); steps(game, 100); use(game, "burn", 14.5, 3.5); steps(game, 60); use(game, "dash", 15, 3.5); steps(game, 60); assert.ok(cellsOf(game, "plug").every(game.solid)); assert.ok(game.state.player.x < 14);
});
test("an enemy's stone cover stops the sword and Break. Press cracks it, once", () => {
  const game = start(18, 3.5), e = foe(game), hp = e.hp; Object.assign(e, { x: 19.5, z: 3.5, phase: "chase" }); game.swing({ x: 19.5, z: 3.5 }); assert.ok(steps(game, 1).includes("clang")); assert.equal(e.hp, hp);
  game.state.unlocked.push("break"); assert.equal(use(game, "break", e.x, e.z).why, "stone"); game.state.cool = 0; assert.equal(use(game, "press", e.x, e.z).does, "uncover"); assert.equal(e.armoured, false); assert.equal(e.hp, hp); assert.equal(e.phase, "stagger"); game.state.cool = 0; assert.equal(use(game, "press", e.x, e.z).why, "bare");
  assert.equal(foe(reload(game)).armoured, false);
});
test("taking the cover off does the same as taking armour off, with fire or without, on touch or not", () => {
  const works = read("levels/iron_01"), iron = read("materials/iron");
  for (const enemy_fire of [true, false]) for (const touch of [true, false]) {
    const after = (levelData, mat, power) => { const game = createGame({ levelData: { ...levelData, enemy_fire }, material: mat, metrics, carried: { unlocked: [power] } }), e = foe(game); game.lighten(touch); put(game, e.x - 1.5, e.z); assert.ok(use(game, power, e.x, e.z).ok); return { hp: e.hp, phase: e.phase, t: e.t, full: game.healthOf(e), armoured: e.armoured }; };
    const cover = after(room, material, "press"), armour = after(works, iron, "break"); assert.deepEqual(cover, armour); assert.equal(cover.hp, cover.full); assert.equal(cover.t, enemy_fire ? metrics.enemy.fire.stripped : metrics.enemy.stripped);
  }
});
test("press skids off metal: armour and gates. It won't do a pocket's job on a cracked wall either", () => {
  const works = read("levels/iron_01"), iron = read("materials/iron"), game = createGame({ levelData: works, material: iron, metrics, carried: { unlocked: ["press"] } }), e = foe(game); put(game, e.x - 1.5, e.z); assert.equal(use(game, "press", e.x, e.z).why, "metal"); assert.equal(e.armoured, true); assert.equal(game.ready("press"), false);
  const gate = cellsOf(game, "gate")[0]; e.alive = false; put(game, gate.x, gate.z + 1.5); game.state.cool = 0; assert.equal(use(game, "press", gate.x, gate.z).why, "metal"); assert.equal(gate.broken, false);
  const wall = createGame({ levelData: read("levels/element_room"), metrics, carried: { unlocked: ["press"] } }); put(wall, 50.6, 1.5); assert.equal(use(wall, "press", 52.5, 1.5).why, "rubble"); assert.ok(cellsOf(wall, "crack").every(wall.solid));
});

// ----- burn -----
const byFire = () => { const game = start(26.5, 2.5); assert.equal(use(game, "burn", 28.5, 2.5).does, "burn"); return game; };
test("charcoal needs all three. In air a flame only makes it glow, and with a pocket it blazes and burns the timber", () => {
  const cold = start(18, 1.5); foe(cold).alive = false; use(cold, "burn", 20, 1.5); steps(cold, 40); use(cold, "bubble", 20, 1.5); assert.ok(!steps(cold, 200).some((t) => ["glow", "kindle", "flare"].includes(t))); // fuel and air, no flame
  const glowing = byFire(), log = steps(glowing, 300); assert.ok(log.includes("glow") && !log.includes("kindle")); assert.ok(cellsOf(glowing, "timber").every(glowing.solid)); // fuel and a flame, only plain air
  const bare = start(26.5, 2.5); use(bare, "bubble", 28.5, 3.5); assert.ok(steps(bare, 200).includes("flare")); assert.ok(cellsOf(bare, "timber").every(bare.solid)); // air and a flame, no fuel
  const game = byFire(); steps(game, 40); use(game, "bubble", 28.5, 2.5); const all = steps(game, 60 * (P.burn.hot + P.burn.char + 2)); for (const w of ["flare", "kindle", "char", "burned", "ash"]) assert.ok(all.includes(w), w); assert.ok(cellsOf(game, "timber").every((c) => !game.solid(c))); assert.equal(game.state.player.hearts, 4); assert.equal(game.state.coals.length, 0);
});
test("the order doesn't matter: a pocket already going up lights charcoal beside it", () => {
  const game = start(26.5, 2.5); use(game, "bubble", 28.5, 3.5); game.state.cool = 0; use(game, "burn", 28.5, 2.5); assert.ok(steps(game, 60).includes("kindle"));
});
test("an enemy's own fire sets charcoal and a pocket off, and the blaze keeps hurting it. In its cover it isn't alight", () => {
  const fight = (armoured) => { const game = start(17, 3.5), e = foe(game); Object.assign(e, { x: 20, z: 3.5, armoured, phase: "stagger", t: 9 }); use(game, "burn", 20, 3.5); steps(game, 40); game.state.cool = 0; use(game, "bubble", 20, 3.5); return [e, steps(game, 150), game]; };
  const [e, log, game] = fight(false); assert.ok(log.includes("kindle")); const lost = metrics.enemy.health - e.hp; assert.ok(lost > P.pocket.damage && lost <= P.pocket.damage + Math.ceil(P.burn.hot / P.burn.beat) * P.burn.damage, `${lost}`); assert.equal(game.state.player.hearts, 4);
  const [covered, quiet] = fight(true); assert.equal(covered.hp, metrics.enemy.health); assert.ok(!quiet.includes("glow") && !quiet.includes("kindle"));
});
test("a blaze pushes you off without hurting you", () => {
  const game = byFire(); steps(game, 40); use(game, "bubble", 28.5, 2.5); steps(game, 30); const p = put(game, 28.1, 1.6); steps(game, 30); assert.ok(Math.hypot(p.x - 28.5, p.z - 2.5) > P.burn.keep_off - 0.05); assert.equal(p.hearts, 4);
});
test("a blaze can't pin you: in a dead end you can still walk, jump, Dash and Mark, and it never hurts", () => {
  const S = P.burn, dead = small(["########", "#P.....#", "####.X.#", "########"], ["99999999", "95555559", "99995559", "99999999"], { powers: ["dash", "mark"] });
  for (const spots of [[[1.95, 1.5]], [[1.95, 1.3], [2.05, 1.7]], [[1.3, 1.5]]]) {
    const pinned = () => { const game = createGame({ levelData: dead, metrics }); game.state.mark = { x: 5.5, z: 1.5 }; put(game, 1.3, 1.5); for (const [x, z] of spots) game.state.coals.push({ x, z, t: S.time, glow: 0, hot: S.hot, beat: S.beat }); steps(game, 20); assert.equal(game.state.player.push ?? null, null); return game; };
    const walk = pinned(); steps(walk, 60 * (S.hot - 0.5), { x: 1 }); assert.ok(walk.state.coals.some((k) => k.hot > 0), "still ablaze"); assert.ok(walk.state.player.x > 1.7, `walked to ${walk.state.player.x}`);
    const jump = pinned(); steps(jump, 4, { jump: true }); assert.equal(jump.state.player.air, true);
    const dash = pinned(); assert.equal(dash.ready("dash"), true); assert.ok(use(dash, "dash", 5, 1.5).ok); steps(dash, 40); assert.ok(dash.state.player.x > 3, `dashed to ${dash.state.player.x}`);
    const back = pinned(); assert.equal(back.ready("mark"), true); assert.equal(use(back, "mark").does, "back"); assert.ok(Math.abs(back.state.player.x - 5.5) < 0.01);
    for (const game of [walk, jump, dash, back]) assert.equal(game.state.player.hearts, metrics.player.hearts);
  }
});
test("Afterglow adds nothing to a blaze: it isn't your own blow", () => {
  const harm = (glow) => { const game = start(12.9, 3.5), e = foe(game); Object.assign(e, { armoured: false, x: 19.5, z: 3.5, phase: "recover", t: 9 }); game.state.player.glow = glow; game.state.coals.push({ x: 19, z: 3.5, t: 9, glow: 0, hot: P.burn.hot, beat: 0 }); const hp = e.hp; steps(game, 2); return hp - e.hp; };
  assert.equal(harm(null), P.burn.damage); for (const element of ["heat", "spark"]) assert.equal(harm({ element, t: 5 }), P.burn.damage, element);
});
test("charcoal needs dry, solid ground, there's a limit to it, and it doesn't last for ever", () => {
  const lake = createGame({ levelData: read("levels/element_room"), metrics, carried: { unlocked: ["burn"] } }); put(lake, 4.8, 3.5); assert.equal(use(lake, "burn", 7.8, 3.5).why, "wet");
  const game = start(7.5, 3.3); assert.equal(use(game, "burn", 7.5, 4.8).why, "soft"); for (let i = 0; i < 4; i++) { game.state.cool = 0; use(game, "burn", 4 + i, 2.5); } assert.equal(game.state.coals.length, P.burn.most); steps(game, 60 * P.burn.time + 5); assert.equal(game.state.coals.length, 0);
  const wall = start(12.9, 3.5); use(wall, "burn", 16, 3.5); assert.ok(wall.state.coals[0].x < 14);
});
test("a block raised on your mark leaves it be, before a reload and after one: you land on top", () => {
  const game = start(3.5, 5.5); game.state.unlocked.push("block"); game.state.inventory = { iron: 5 }; use(game, "mark"); put(game, 3.5, 3.9); game.state.cool = 0; assert.equal(use(game, "block", 3.5, 5.5).does, "block"); steps(game, 5);
  const again = reload(game); assert.deepEqual(again.state.mark, { x: 3.5, z: 5.5 });
  const landed = [game, again].map((g) => { put(g, 7.5, 3.5); g.state.cool = 0; assert.equal(g.ready("mark"), true); assert.equal(use(g, "mark").does, "back"); steps(g, 10); const p = g.state.player; return [p.x, p.z, p.ground, g.cellAt(p.x, p.z).block]; }); assert.deepEqual(landed[1], landed[0]); assert.equal(landed[0][3], true); assert.equal(landed[0][2], game.cellAt(3.5, 5.5).height + 0.5);
});
test("saved while the timber burns, it has burned by the time you're back", () => {
  const game = byFire(); steps(game, 40); use(game, "bubble", 28.5, 2.5); for (let i = 0; i < 90 && !cellsOf(game, "timber").some((c) => c.char !== undefined); i++) steps(game, 1); assert.ok(cellsOf(game, "timber").some(game.solid)); assert.ok(cellsOf(reload(game), "timber").every((c) => c.broken));
});
test("on touch, one tap aims well: the plug, the cover, then the timber by the flame", () => {
  const plug = start(12.9, 2.5); assert.equal(use(plug, "press", ...Object.values(plug.autoAim("press"))).does, "split");
  const e = start(18, 3.5); Object.assign(foe(e), { x: 19.5, phase: "chase" }); assert.equal(use(e, "press", ...Object.values(e.autoAim("press"))).does, "uncover"); e.state.cool = 0; assert.deepEqual(e.autoAim("burn"), { x: foe(e).x, z: foe(e).z });
  const game = start(26.5, 2.5); use(game, "burn", ...Object.values(game.autoAim("burn"))); steps(game, 40); use(game, "bubble", ...Object.values(game.autoAim("bubble"))); assert.ok(steps(game, 200).includes("burned"));
});

// ----- places that are already there -----
test("coming back with all three opens nothing new in the lake, the oasis or the ironworks", () => {
  for (const id of ["lake", "oasis", "iron_01"]) {
    const data = read(`levels/${id}`), m = read(`materials/${data.material}`), extra = { ...data, brings: [...(data.brings ?? []), "mark", "press", "burn"] }, before = parseLevel(data, m), after = parseLevel(extra, m); assert.deepEqual(checkLevel(after, metrics), checkLevel(before, metrics)); assert.ok(!after.cells.some((c) => ["plug", "timber"].includes(c.kind) || c.hazard === "hollow"));
    for (const c of before.cells) for (const best of [false, true]) assert.deepEqual([...waysFrom(after, metrics, after.cells[c.i], new Set(["bubble", "root", "mark", "press", "burn"]), best)].map((n) => n.i), [...waysFrom(before, metrics, c, new Set(["bubble", "root"]), best)].map((n) => n.i));
  }
});
test("the level check knows a plug needs Press, and timber needs Burn with Bubble and a flame beside it", () => {
  const wall = (ch, powers) => small(["########", `#P.${ch}..X#`, `#.F${ch}...#`, "########"], ["99999999", "95555559", "95555559", "99999999"], { powers }), goes = (ch, ...powers) => checkLevel(parseLevel(wall(ch, powers)), metrics).ok;
  assert.deepEqual([goes("S"), goes("S", "press"), goes("T", "burn"), goes("T", "bubble"), goes("T", "burn", "bubble")], [false, true, false, false, true]);
  assert.throws(() => parseLevel({ ...room, ground: room.ground.map((r) => r.replace("F", ".")) }, material), /flame/);
});
// Little levels to try the level check on: each wall with what sets it off on your side of it, then only on the far side.
const LEGEND = { "#": "wall", ".": "floor", P: "player", X: "exit", F: "fire", T: "timber", K: "crack", B: "brittle", g: "gust", h: "hollow", o: "pit" }, flat = (ground, powers, more = {}) => small(ground, ground.map((r) => r.replace(/[^#]/g, "5").replace(/#/g, "9")), { powers, legend: LEGEND, ...more }), checked = (data) => { const { ok, exit, traps } = checkLevel(parseLevel(data), metrics); return { ok, exit, traps: traps.length }; };
const getsOut = (data, players = 6) => { // does pressing everything at random for a minute ever finish it?
  let won = 0; for (let s = 1; s <= players; s++) { let n = s * 7919, move = { x: 1, z: 0 }, jump = false; const random = () => (n = (n * 48271) % 2147483647) / 2147483647, game = createGame({ levelData: data, metrics }), p = game.state.player;
    for (let i = 0; i < 3600 && game.state.mode !== "won"; i++) { if (random() < 0.05) move = [{ x: 1, z: 0 }, { x: 1, z: 0 }, { x: 0, z: 1 }, { x: 0, z: -1 }, { x: -1, z: 0 }][Math.floor(random() * 5)]; if (random() < 0.07) jump = !jump; if (random() < 0.08) { const q = game.powers[Math.floor(random() * game.powers.length)]; game.usePower(q, random() < 0.6 ? game.autoAim(q) : { x: p.x + random() * 6 - 3, z: p.z + random() * 6 - 3 }); } game.step(DT, { ...move, jump }); } won += game.state.mode === "won"; } return won;
};
test("the level check wants the flame or the water on your side of the wall", () => {
  for (const [what, near, far] of [
    ["timber", flat(["########", "#P..T.X#", "#..FT..#", "########"], ["burn", "bubble"]), flat(["########", "#P..T.X#", "#...TF.#", "########"], ["burn", "bubble"])],
    ["crack", flat(["########", "#P..K.X#", "#..FK..#", "########"], ["bubble"]), flat(["########", "#P..K.X#", "#...KF.#", "########"], ["bubble"])],
    ["brittle", flat(["########", "#P..B.X#", "#...B..#", "########"], ["pebble"], { puddles: [[3, 1, 3, 2]] }), flat(["########", "#P..B.X#", "#...B..#", "########"], ["pebble"], { puddles: [[5, 1, 5, 2]] })],
  ]) { assert.deepEqual(checked(near), { ok: true, exit: true, traps: 0 }, what); assert.equal(getsOut(near), 6, what); assert.equal(checked(far).ok, false, `${what}, far side`); assert.equal(getsOut(far), 0, `${what}, far side`); }
});
test("the level check wants solid ground for the charcoal, by the flame and the timber", () => {
  const gusts = flat(["########", "#P.gT.X#", "#..gT..#", "#..FT..#", "########"], ["burn", "bubble", "root"]), floor = flat(["########", "#P.gT.X#", "#...T..#", "#..FT..#", "########"], ["burn", "bubble", "root"]); assert.equal(checked(gusts).ok, false); assert.equal(getsOut(gusts), 0); assert.equal(checked(floor).ok, true); assert.equal(getsOut(floor), 6);
});
test("a dead end behind a wall you brought down is no trap, but one you can get into another way is", () => {
  const side = flat(["########", "#P..T..#", "#..FT..#", "#X.#####", "########"], ["burn", "bubble"]); assert.deepEqual(checked(side), { ok: true, exit: true, traps: 0 });
  // The room on the right is five half steps down: you can hop in over the low wall of floor, but from in there nothing sets the timber off.
  const hop = small(["########", "#P..T..#", "#..FT..#", "#......#", "#X.....#", "########"], ["99999999", "95555119", "95555119", "95555119", "95555559", "99999999"], { powers: ["burn", "bubble"], legend: LEGEND }); assert.equal(checked(hop).ok, false); assert.ok(checked(hop).traps > 0);
});
test("low ground in the middle of a hollow is a trap: you can land on it with no mark", () => {
  const ground = ["#############", "#P.........X#", "#...hhhhh...#", "#...hh.hh...#", "#...hhhhh...#", "#...........#", "#############"], make = (rows, middle) => small(rows, ground.map((r, z) => [...r].map((c, x) => (c === "#" ? "9" : z === 3 && x === 6 ? middle : c === "h" ? "0" : "8")).join("")), { powers: ["mark"], legend: LEGEND });
  assert.deepEqual(checkLevel(parseLevel(make(ground, "0")), metrics).traps, [[6, 3]]); assert.equal(checked(make(ground, "8")).ok, true, "as high as the rim, you can jump off it"); assert.equal(checked(make(ground.map((r) => r.replace("hh.hh", "hhhhh")), "0")).ok, true, "hollow all the way across puts you back");
});
test("no amount of mashing the powers can break the room or leave you stuck", () => {
  for (const seed of seeds(Number(process.env.SEEDS ?? 100))) {
    let n = seed * 6271, move = {}, jump = false; const random = () => (n = (n * 48271) % 2147483647) / 2147483647, game = start(), p = game.state.player; playThrough(game, { seconds: random() * 40 });
    for (let t = 0; t < 20 && game.state.mode !== "won"; t += DT) {
      if (random() < 0.05) move = { x: Math.round(random() * 2 - 1), z: Math.round(random() * 2 - 1) }; if (random() < 0.06) jump = !jump; if (random() < 0.1) game.usePower(game.powers[Math.floor(random() * game.powers.length)], { x: p.x + random() * 8 - 4, z: p.z + random() * 8 - 4 });
      steps(game, 1, { ...move, jump }); const where = `seed ${seed} at ${t.toFixed(2)}s`; assert.ok([p.x, p.z, p.lift, p.vy, p.ground].every(Number.isFinite) && p.lift >= 0, where); assert.ok(!game.solid(game.cellAt(p.x, p.z)), where);
    }
    if (game.state.mode === "won") continue; const back = reload(game);
    for (const g of [game, back]) { const after = playThrough(g, { seconds: 120 }); assert.equal(after.won, true, `seed ${seed}: ${after.why}, at ${g.state.player.x.toFixed(2)}, ${g.state.player.z.toFixed(2)}`); }
  }
});
