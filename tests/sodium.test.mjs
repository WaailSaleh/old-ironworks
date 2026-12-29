// The sodium powers: a lamp for dark places, a pebble that bursts in water, and heat moved from one thing to another.
import { seeds } from "./seeds.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { SAVE_VERSION, createGame, parseLevel, checkLevel, readSave, solveLevel } from "../src/rules.js";
import { playThrough } from "./player.mjs";
import { read } from "./data.mjs";

const metrics = read("metrics"), room = read("levels/sodium_room"), stuff = room.material ? read(`materials/${room.material}`) : null, P = metrics.powers, DT = 1 / 60;
const put = (game, x, z) => { const p = game.state.player; Object.assign(p, { x, z, firm: { x, z } }); p.ground = game.top(game.cellAt(x, z)); };
const start = (x, z, more = {}) => { const game = createGame({ levelData: room, material: stuff, metrics, ...more }); if (x) put(game, x, z); return game; };
const steps = (game, n, move = {}) => { for (let i = 0; i < n; i++) game.step(DT, { x: 0, z: 0, ...move }); return game.takeEvents().map((e) => e.type); };
const use = (game, power, x, z) => { game.state.cool = 0; const p = game.state.player; return game.usePower(power, x === undefined ? { x: p.x + 1, z: p.z } : { x, z }); };
const reload = (game, change = (s) => s) => start(0, 0, { save: readSave(JSON.stringify(change(game.toSave())), room.id) });
const alone = (game) => { for (const e of game.state.enemies) e.alive = false; return game; };
// A little level drawn row by row, all on one floor.
const small = (ground, more = {}) => ({ schema_version: 1, id: "small", title: "small", powers: ["bubble"], legend: { "#": "wall", ".": "floor", o: "pit", w: "water", "~": "gap", P: "player", E: "enemy", X: "exit", B: "brittle", F: "fire", H: "scald", I: "frozen" }, ground, height: ground.map((r) => [...r].map((c) => (c === "#" ? 3 : 1)).join("")), goals: [], ...more });
const check = (level) => checkLevel(parseLevel(level), metrics), PLACES = ["lake", "oasis", "iron_01"];

test("the room can be finished, and by using everything in it", () => {
  const c = checkLevel(parseLevel(room, stuff), metrics); assert.deepEqual([c.ok, c.traps], [true, []]);
  const game = start(), run = playThrough(game, { seconds: 120 }); assert.equal(run.won, true, run.why); assert.ok(game.goalNow() === undefined || game.goalNow().until === "exit", game.goal());
});

// ----- the lamp -----
const LOW = small(["#########", "#P.....X#", "#########"], { dark_areas: [[3, 0, 5, 2]] });

test("lamp: without it you stop at the edge of the dark, on foot, in the air or in a dash", () => {
  const game = alone(start(5.5, 3.5)); assert.ok(steps(game, 120, { x: 1 }).includes("toodark")); assert.ok(game.state.player.x < 7); steps(game, 60, { x: 1, jump: true }); assert.ok(game.state.player.x < 7);
  const quick = createGame({ levelData: { ...LOW, powers: ["bubble", "dash", "burst"] }, metrics }); use(quick, "dash"); steps(quick, 60, { x: 1 }); assert.ok(quick.state.player.x < 3); use(quick, "burst"); steps(quick, 90, { x: 1 }); assert.ok(quick.state.player.x < 3);
});
test("lamp: lit, you walk in. It stays on in there, and goes out once the dark is behind you", () => {
  const game = alone(start(6, 3.5)); assert.equal(use(game, "lamp").does, "lamp"); steps(game, 60, { x: 1 }); assert.ok(game.state.player.x > 7.5); steps(game, 60 * 60); assert.equal(game.state.lit, true);
  put(game, 1.5, 3.5); game.level.gloomy = game.level.gloomy.filter((c) => c.c > 8); assert.ok(steps(game, 2).includes("dimmed")); assert.equal(game.state.lit, false);
});
test("lamp: refused where it's bright, and when it's already lit. The button only lights up near the dark", () => {
  const far = createGame({ levelData: small(["##############", "#P..........X#", "##############"], { powers: ["lamp"], dark_areas: [[9, 1, 10, 1]] }), metrics }); assert.equal(far.ready("lamp"), false); assert.equal(use(far, "lamp").why, "bright"); assert.equal(far.state.lit, false);
  const game = start(6, 3.5); assert.equal(game.ready("lamp"), true); use(game, "lamp"); assert.equal(game.ready("lamp"), false); assert.equal(use(game, "lamp").why, "lit"); assert.equal(game.state.lit, true);
});
test("a hint goes once its task is done another way, or you've walked on", () => {
  const at = (game, x, z = 3.5) => { put(game, x, z); steps(game, 2); return game.goalNow().until; }, ready = () => { const game = start(); game.state.stats.used.push("lamp"); return game; };
  const beaten = ready(); assert.equal(at(beaten, 18.5), "used:splosh"); beaten.state.enemies[0].alive = false; assert.equal(at(beaten, 18.5), "used:splosh", "that was somebody else"); beaten.state.enemies[1].alive = false; assert.equal(at(beaten, 18.5), "used:paired", "beaten with the sword");
  const walked = ready(); assert.equal(at(walked, 24.5), "used:paired", "walked past the puddle");
  const thrown = ready(); at(thrown, 24.5); assert.equal(use(thrown, "pebble", 27.5, 3.5).does, "toss"); steps(thrown, 60); assert.ok(!thrown.state.stats.used.includes("paired")); assert.equal(at(thrown, 30.5), "scald", "the wall came down without the bubble");
});

test("lamp: someone in the dark is hidden, and nothing aims at them, until your light is on them", () => {
  const game = start(6.5, 3.5), e = game.state.enemies[0]; assert.ok(game.cellAt(e.x, e.z).gloom && game.hiding(e)); assert.ok(!game.aimable("sword").some((t) => t.x === e.x));
  use(game, "lamp"); assert.equal(game.hiding(e), true); put(game, e.x, e.z + 3); assert.equal(game.hiding(e), false); assert.ok(game.aimable("sword").some((t) => t.x === e.x)); assert.ok(P.lamp.see > metrics.enemy.wake_distance, "you should see them before they hear you");
});
test("lamp: it comes back lit after a reload in the dark, and a damaged save never leaves you stuck in there", () => {
  const game = alone(start(6.5, 3.5)); use(game, "lamp"); put(game, 11.5, 4.5); steps(game, 5); const back = reload(game); assert.equal(back.state.lit, true); assert.equal(Math.floor(back.state.player.x), 11); assert.equal("lit" in alone(start()).toSave(), false);
  for (const lit of [undefined, "yes", 7, null, {}]) { const g = reload(game, (s) => ({ ...s, lit })); assert.equal(g.state.lit, true); steps(g, 20, { x: 0, z: 1 }); assert.ok(g.state.player.z > 4.6); }
  const none = reload(game, (s) => ({ ...s, unlocked: ["bubble"], selected: "bubble", checkpoint: { x: 11.5, z: 4.5 } })); assert.equal(none.state.lit, false); assert.equal(none.state.player.x, none.level.start.x); assert.equal(none.state.checkpoint.x, none.level.start.x);
});
test("lamp: falling with your last heart in the dark brings you back lit", () => {
  const game = start(6.5, 3.5); use(game, "lamp"); game.state.checkpoint = { x: 11.5, z: 4.5 }; game.state.lit = false; put(game, 5.5, 3.5); game.state.mode = "dead"; game.state.dead = 0.01; steps(game, 3); assert.equal(game.state.mode, "play"); assert.equal(game.state.lit, true);
});
test("lamp: the level check knows the dark needs it, and that nothing else gets you through", () => {
  assert.equal(check({ ...LOW, powers: ["lamp"] }).ok, true); const others = ["bubble", "stream", "drift", "root", "dash", "burst"]; assert.equal(check({ ...LOW, powers: others }).ok, false); assert.equal(solveLevel(parseLevel({ ...LOW, powers: others }), metrics, null, true).exit, false);
  assert.throws(() => parseLevel({ ...LOW, dark_areas: [[1, 1, 2, 1]] }), /dark/);
});

// ----- the pebble -----
const pond = (more) => createGame({ levelData: small(["#############", "#P....E....X#", "#...........#", "#############"], { powers: ["bubble", "pebble"], enemy_plain: true, puddles: [[5, 1, 7, 2]], ...more }), metrics });
const WALLED = small(["#########", "#P....B.#", "#.....BX#", "#########"], { powers: ["pebble"], puddles: [[5, 1, 5, 2]] });
const throws = (game, x, z, n = 40) => { const t = use(game, "pebble", x, z); return [t, steps(game, n)]; };

test("pebble: it bursts in water, hurts and stuns whoever is close, and wakes them", () => {
  const game = pond(), e = game.state.enemies[0]; put(game, 2.5, 1.5); const [t, said] = throws(game, 6.5, 1.5, 24); assert.equal(t.does, "toss"); assert.ok(said.includes("splosh"));
  assert.equal(e.hp, metrics.enemy.health - P.pebble.damage); assert.equal(e.phase, "stagger"); assert.equal(game.state.player.hearts, metrics.player.hearts);
});
test("Afterglow goes along with your own blows, not with a pebble's splash or a bursting tank", () => {
  const glowing = (game, element) => { game.state.player.glow = { element, t: 5 }; return game; }, harm = (game, act) => { const e = game.state.enemies[0], hp = e.hp; act(game); return hp - e.hp; };
  for (const element of [null, "heat", "spark"]) {
    const pebble = pond(), tank = forge(4.5, 1.5), heat = forge(4.5, 1.5, { enemy_tanks: [] }), sword = pond(); for (const g of [pebble, tank, heat, sword]) if (element) glowing(g, element);
    const push = (g) => { use(g, "transfer", ...GATE); const e = g.state.enemies[0]; assert.equal(use(g, "transfer", e.x, e.z).does, "push"); }; put(pebble, 3, 1.5); put(sword, pebble.state.enemies[0].x - 1, pebble.state.enemies[0].z);
    assert.equal(harm(pebble, (g) => throws(g, 5.5, 1.5)), P.pebble.damage, `pebble, ${element}`); assert.equal(harm(tank, push), Math.min(P.transfer.tank, tank.healthOf(tank.state.enemies[0])), `tank, ${element}`);
    const extra = element ? P.afterglow.damage : 0; assert.equal(harm(heat, push), P.transfer.damage + extra, `heat, ${element}`); assert.equal(harm(sword, (g) => g.swing(g.state.enemies[0])), metrics.sword.damage + extra, `sword, ${element}`);
  }
});
test("pebble: without Bubble a dry throw only fizzles, says why, and hurts nobody", () => {
  const game = pond({ powers: ["pebble"], puddles: [] }), e = game.state.enemies[0]; put(game, 2.5, 1.5); assert.equal(game.ready("pebble"), false); assert.equal(game.whyNot("pebble"), "dry");
  const [t, said] = throws(game, 6.5, 1.5); assert.deepEqual([t.ok, t.why], [false, "dry"]); assert.ok(said.includes("fizzle") && said.includes("dud") && !said.includes("splosh")); assert.equal(e.hp, metrics.enemy.health); assert.equal(game.state.uses.pebble, undefined);
});
test("pebble: a raised block or a finished bridge keeps the water off it", () => {
  const game = pond(); put(game, 2.5, 1.5); assert.equal(game.target("pebble", { x: 5.5, z: 2.5 }).ok, true); game.cellAt(5.5, 2.5).block = true; assert.equal(game.target("pebble", { x: 5.5, z: 2.5 }).why, "dry");
});
test("pebble: a bubble sets it off once, wet or dry, with no second tap", () => {
  for (const puddles of [[], [[5,1,7,2]]]) {
    const g = alone(pond({ puddles })); put(g, 2.5, 1.5); use(g, "bubble", 6.5, 1.5); steps(g, 32);
    const said = throws(g, ...Object.values(g.autoAim("pebble")))[1];
    assert.ok(said.includes("paired")); assert.equal(said.filter(x => x === "splosh").length, 1);
    assert.equal(g.state.pockets.length, 0); assert.ok(!steps(g, 360).includes("splosh"));
  }
});
test("pebble: Bubble also works on the last dry throw until it fades", () => {
  for (const late of [false,true]) {
    const g = alone(pond({ puddles: [] })); put(g, 2.5, 1.5); assert.equal(g.ready("pebble"),true);
    throws(g, 6.5, 1.5); steps(g, late ? 360 : 50);
    use(g, "bubble", ...Object.values(g.autoAim("bubble"))); assert.equal(steps(g, 30).includes("splosh"), !late);
    assert.equal(g.state.loose, null);
  }
});
test("pebble: it brings down a cracked wall of salt with water at its foot. The sword, a flame's pocket and a dry throw don't", () => {
  const game = createGame({ levelData: WALLED, metrics }), wall = game.level.cells.filter((c) => c.kind === "brittle"); put(game, 4.5, 1.5); game.state.swung = 0; game.swing({ x: 6.5, z: 1.5 }); steps(game, 30); assert.ok(wall.every((c) => !c.broken));
  put(game, 2.5, 1.5); throws(game, 3.5, 1.5); assert.ok(wall.every((c) => !c.broken)); const [, said] = throws(game, 5.5, 1.5); assert.ok(said.includes("breach")); assert.ok(wall.every((c) => c.broken));
  const back = createGame({ levelData: WALLED, metrics, save: readSave(JSON.stringify(game.toSave()), "small") }); assert.ok(back.level.cells.filter((c) => c.kind === "brittle").every((c) => c.broken));
});
test("a dry Bubble burst brings down brittle salt without water",()=>{
  const levelData = { ...WALLED, puddles: [], powers:["pebble","bubble"] };
  const g = createGame({levelData,metrics}); put(g,2.5,1.5);
  use(g,"bubble",5.5,1.5); steps(g,45);
  assert.ok(throws(g,...Object.values(g.autoAim("pebble")))[1].includes("breach"));
  assert.ok(g.level.cells.filter(c=>c.kind==="brittle").every(c=>c.broken));
});
test("pebble: it throws you back if you're close, never hurts you, and never throws you into anything", () => {
  const game = alone(pond()); put(game, 4.5, 1.5); throws(game, 5.5, 1.5, 60); assert.ok(game.state.player.x < 4); assert.equal(game.state.player.hearts, metrics.player.hearts);
  const edge = createGame({ levelData: small(["########", "#Po..X.#", "########"], { powers: ["pebble"], puddles: [[4, 1, 5, 1]] }), metrics }); put(edge, 3.5, 1.5); throws(edge, 4.5, 1.5, 60); assert.ok(edge.state.player.x > 3 && !edge.state.player.lost);
});
test("pebble: refused while you swim, and a thumb always finds the water", () => {
  const lake = read("levels/lake"), g = createGame({ levelData: { ...lake, brings: ["bubble", "pebble"] }, material: read(`materials/${lake.material}`), metrics, carried: { unlocked: ["bubble", "pebble"], learned: [], selected: "pebble", uses: {}, seen: [] } }); assert.equal(g.state.player.swim, true); assert.equal(use(g, "pebble").why, "wet"); assert.equal(g.state.pebbles.length, 0);
  const near = alone(pond()); put(near, 3.5, 1.5); near.state.player.look = { x: 1, z: 0 }; use(near, "bubble", ...Object.values(near.autoAim("bubble"))); steps(near, 30); assert.equal(near.cellAt(near.state.pockets[0].x, 1.5).puddle, true); use(near, "pebble", ...Object.values(near.autoAim("pebble"))); assert.ok(steps(near, 40).includes("paired"));
  const game = pond(); put(game, 3.5, 2.5); game.state.player.look = { x: -1, z: 0 }; assert.equal(game.ready("pebble"), true); assert.equal(game.target("pebble", game.autoAim("pebble")).does, "toss");
});
test("pebble: nothing in the air or in a bubble is saved, so a reload never sets one off", () => {
  const game = alone(pond()); put(game, 2.5, 1.5); use(game, "bubble", 6.5, 1.5); steps(game, 30); throws(game, 6.5, 1.5); const save = game.toSave(); assert.ok(!("pebbles" in save) && !("kept" in save)); assert.equal(save.schema_version, SAVE_VERSION);
  for (const bad of [{ pebbles: [{ t: "x" }] }, { kept: 7 }, { broken: [] }]) { const back = createGame({ levelData: pond().level && small(["#############", "#P....E....X#", "#...........#", "#############"], { powers: ["bubble", "pebble"], enemy_plain: true, puddles: [[5, 1, 7, 2]] }), metrics, save: readSave(JSON.stringify({ ...save, ...bad }), "small") }); assert.ok(!steps(back, 120).includes("splosh")); assert.equal(back.state.pebbles.length, 0); }
});
test("pebble: the level check knows a brittle wall needs it, and that one with no water also needs Bubble", () => {
  assert.equal(check(WALLED).ok, true); const others = ["bubble", "stream", "drift", "root", "dash", "burst", "lamp"]; assert.equal(solveLevel(parseLevel({ ...WALLED, powers: others }), metrics, null, true).exit, false);
  const dry = { ...WALLED, puddles: [] }; assert.equal(check(dry).ok, false);
  assert.equal(check({ ...dry, powers: ["bubble","pebble"] }).ok, true); assert.throws(() => parseLevel({ ...WALLED, puddles: [[6, 1, 6, 1]] }), /plain floor/);
});

// ----- heat transfer -----
// A hot gate with water by it, someone with a frozen tank, then a fire by a door that's frozen shut.
const FORGE = small(["################", "#P...H.....F.I.#", "#...oH.......IX#", "#..E.H.......I.#", "################"].map((r) => r.replace("o", ".")), { powers: ["transfer"], enemy_plain: true, puddles: [[4, 2, 4, 2]], enemy_tanks: [[3, 3]] });
const forge = (x, z, more) => { const game = createGame({ levelData: { ...FORGE, ...more }, metrics }); put(game, x, z); return game; }, kinds = (game, kind) => game.level.cells.filter((c) => c.kind === kind), GATE = [5.5, 1.5], FIRE = [11.5, 1.5], DOOR = [13.5, 1.5];

test("heat transfer: both ends change at once. The gate cools and opens, and the enemy's frozen tank bursts", () => {
  const game = forge(2.5, 1.5), e = game.state.enemies[0]; assert.equal(game.tanked(e), true); assert.equal(use(game, "transfer", ...GATE).does, "pull"); steps(game, 5); assert.ok(kinds(game, "scald").every((c) => !c.broken), "nothing moves until you pick the other end"); assert.equal(e.hp, metrics.enemy.health);
  const t = use(game, "transfer", e.x, e.z); assert.equal(t.does, "push"); const said = steps(game, 2); assert.ok(["flow", "cooled", "tankburst"].every((s) => said.includes(s)), said.join()); assert.ok(kinds(game, "scald").every((c) => c.broken)); assert.equal(e.hp, metrics.enemy.health - P.transfer.tank); assert.equal(game.tanked(e), false); assert.equal(e.phase, "stagger"); assert.equal(game.state.link, null);
});
test("heat transfer: a fire's heat thaws the frozen door. The fire goes out for a while, then catches again", () => {
  const game = alone(forge(10.5, 2.5)); use(game, "transfer", ...FIRE); assert.equal(use(game, "transfer", ...DOOR).does, "push"); assert.ok(kinds(game, "frozen").every((c) => c.broken)); const fire = kinds(game, "fire")[0]; assert.ok(fire.chill > 0); assert.equal(use(game, "transfer", ...FIRE).why, "hot");
  assert.ok(steps(game, 60 * (P.transfer.dim + 1)).includes("relit")); assert.equal(use(game, "transfer", ...FIRE).does, "pull");
});
test("heat transfer: with only one end picked, nothing has moved. It lets go by itself, or when you pick the same thing again", () => {
  const game = alone(forge(2.5, 1.5)); use(game, "transfer", ...GATE); const said = steps(game, 60 * (P.transfer.hold + 1)); assert.ok(said.includes("lapsed") && !said.includes("cooled")); assert.equal(game.state.link, null);
  use(game, "transfer", ...GATE); assert.equal(use(game, "transfer", ...GATE).does, "letgo"); assert.equal(game.state.link, null); assert.ok(kinds(game, "scald").every((c) => !c.broken)); assert.ok(!steps(game, 30).includes("cooled"));
});
test("heat transfer: refused with nothing hot to start from, and with nothing colder to give it to", () => {
  const game = alone(forge(8.5, 1.5)); assert.equal(use(game, "transfer", 9.5, 3.5).why, "hot"); assert.equal(use(game, "transfer", ...GATE).does, "pull"); assert.equal(use(game, "transfer", 9.5, 3.5).why, "colder"); assert.ok(game.state.link, "a miss doesn't lose what you picked");
  assert.equal(use(game, "transfer", ...FIRE).does, "pull", "a fire is hotter than the gate, so you pick that instead"); assert.equal(use(game, "transfer", ...GATE).does, "push"); assert.ok(kinds(game, "scald").every((c) => !c.broken), "heating the gate doesn't open it");
  const cold = alone(forge(8.5, 3.5)); cold.level.cells.filter((c) => ["scald", "fire"].includes(c.kind)).forEach((c) => { c.kind === "fire" ? (c.chill = 9) : (c.broken = true); }); assert.equal(cold.ready("transfer"), false); assert.equal(cold.whyNot("transfer"), "hot");
});
test("heat transfer: an enemy on fire can be the hot end. It goes cold for a while, and its flame can't light a pocket", () => {
  const game = forge(2.5, 1.5, { enemy_plain: false, enemy_armour: false, enemy_tanks: [] }), e = game.state.enemies[0]; assert.equal(use(game, "transfer", e.x, e.z).does, "pull"); assert.equal(use(game, "transfer", 4.5, 2.5).does, "push"); assert.ok(steps(game, 2).includes("chilled")); assert.ok(e.chill > 0 && e.phase === "stagger"); assert.equal(use(game, "transfer", e.x, e.z).why, "hot"); steps(game, 60 * (P.transfer.chill + 1)); assert.equal(e.chill, 0);
});
test("heat transfer: a pointer only lands on things that suit this pick", () => {
  const game = forge(10.5, 2.5), at = () => game.aimable("transfer").map((t) => [t.x, t.z].join()); assert.ok(at().includes(FIRE.join()) && !at().includes(DOOR.join()), "the door is no use yet, so it doesn't get in the way of the fire");
  use(game, "transfer", ...FIRE); assert.ok(at().includes(DOOR.join()) && !at().includes(FIRE.join()));
});
test("heat transfer: the source going away lets go of it", () => {
  const game = forge(2.5, 1.5, { enemy_plain: false, enemy_armour: false, enemy_tanks: [] }), e = game.state.enemies[0]; use(game, "transfer", e.x, e.z); e.alive = false; assert.ok(steps(game, 2).includes("lapsed")); assert.equal(game.state.link, null);
});
test("heat transfer: two presses of one button do it on a phone, and it's lit only when a press would do something", () => {
  const press = (game) => { const at = game.autoAim("transfer"); return use(game, "transfer", at.x, at.z).does; }, game = forge(2.5, 1.5); assert.equal(game.ready("transfer"), true); assert.equal(press(game), "pull"); assert.equal(game.ready("transfer"), true); assert.equal(press(game), "push"); assert.equal(game.state.enemies[0].burst, true, "the enemy comes before the water");
  const door = alone(forge(11.5, 2.5)); assert.equal(press(door), "pull"); assert.equal(press(door), "push"); assert.ok(kinds(door, "frozen").every((c) => c.broken));
  const far = alone(forge(11.5, 3.5)); for (const c of [...kinds(far, "scald"), ...kinds(far, "frozen")]) c.broken = true; assert.equal(press(far), "pull"); assert.equal(far.ready("transfer"), false); assert.equal(far.whyNot("transfer"), "colder");
});
test("heat transfer: what it opened and burst is saved. Half done, nothing is, and a damaged save starts whole", () => {
  const game = forge(2.5, 1.5), e = game.state.enemies[0]; use(game, "transfer", ...GATE); const half = game.toSave(); assert.ok(!("link" in half) && half.schema_version === SAVE_VERSION); const again = createGame({ levelData: FORGE, metrics, save: readSave(JSON.stringify(half), "small") }); assert.equal(again.state.link, null); assert.ok(kinds(again, "scald").every((c) => !c.broken)); assert.equal(again.tanked(again.state.enemies[0]), true);
  use(game, "transfer", e.x, e.z); const save = game.toSave(), back = createGame({ levelData: FORGE, metrics, save: readSave(JSON.stringify(save), "small") }); assert.ok(kinds(back, "scald").every((c) => c.broken)); assert.equal(back.tanked(back.state.enemies[0]), false); assert.equal(back.state.enemies[0].hp, e.hp);
  for (const burst of ["yes", 1, null, {}]) { const odd = structuredClone(save); odd.enemies[0].burst = burst; const g = createGame({ levelData: FORGE, metrics, save: readSave(JSON.stringify(odd), "small") }); assert.equal(g.tanked(g.state.enemies[0]), true); }
});
test("heat transfer: the level check knows both doors need it, and that each has what it takes to open it", () => {
  assert.equal(check(FORGE).ok, true); assert.equal(solveLevel(parseLevel({ ...FORGE, powers: ["bubble", "stream", "drift", "root", "dash", "burst", "lamp", "pebble"] }), metrics, null, true).exit, false);
  assert.throws(() => parseLevel({ ...FORGE, puddles: [] }), /needs water/); assert.throws(() => parseLevel({ ...FORGE, ground: FORGE.ground.map((r) => r.replace("F", ".")) }), /needs a fire/); assert.throws(() => parseLevel({ ...FORGE, enemy_tanks: [[1, 1]] }), /no enemy/);
});
test("none of the words about moving heat say which metal does it best", () => { const p = read("powers").transfer; assert.ok(![p.short, ...p.how, ...Object.values(p.fails), ...Object.values(p.says)].some((t) => /conduct|better|best|faster/i.test(t))); });

// ----- coming back with these to places made before them -----
test("none of these powers skips a puzzle in the places you've already been", () => {
  const mine = room.powers.filter((p) => p !== "bubble"); for (const id of PLACES) {
    const level = read(`levels/${id}`), material = read(`materials/${level.material}`), brings = [...(level.brings ?? []), ...mine], c = checkLevel(parseLevel({ ...level, brings }, material), metrics);
    assert.deepEqual([c.ok, c.skippable, c.traps], [true, [], []], `${id}: ${JSON.stringify(c)}`);
    const game = createGame({ levelData: { ...level, brings }, material, metrics, carried: { unlocked: brings, learned: [], selected: "lamp", uses: {}, seen: [] } }); assert.equal(use(game, "lamp").why, "bright");
  }
});
test("no amount of mashing can break the room or leave you stuck", () => {
  for (const seed of seeds(Number(process.env.SEEDS ?? 100))) {
    let n = seed * 7919, move = {}, jump = false; const random = () => (n = (n * 48271) % 2147483647) / 2147483647, game = start(), p = game.state.player; playThrough(game, { seconds: random() * 25 });
    for (let t = 0; t < 20 && game.state.mode !== "won"; t += DT) {
      if (random() < 0.05) move = { x: Math.round(random() * 2 - 1), z: Math.round(random() * 2 - 1) }; if (random() < 0.08) jump = !jump; if (random() < 0.1) game.usePower(room.powers[Math.floor(random() * room.powers.length)], { x: p.x + random() * 10 - 5, z: p.z + random() * 10 - 5 });
      if (random() < 0.05) game.swing({ x: p.x + random() * 4 - 2, z: p.z + random() * 4 - 2 }); steps(game, 1, { ...move, jump });
      const where = `seed ${seed} at ${t.toFixed(2)}s`, cell = game.cellAt(p.x, p.z); assert.ok([p.x, p.z, p.lift, p.vy].every(Number.isFinite) && p.lift >= 0, where); assert.ok(!game.solid(cell) && !(cell.gloom && !game.state.lit), where);
    }
    if (game.state.mode === "won") continue; if (game.state.mode === "study") game.closeStudy();
    const back = reload(game); for (const [g, name] of [[game, "carrying on"], [back, "after a reload"]]) { const after = playThrough(g, { seconds: 150 }); assert.equal(after.won, true, `seed ${seed}, ${name}: ${after.why}, at ${g.state.player.x.toFixed(2)}, ${g.state.player.z.toFixed(2)}`); }
  }
});
