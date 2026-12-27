// The sword: in your hands from the start, no alchemy needed. And which powers light up.
import test from "node:test";
import assert from "node:assert/strict";
import { createGame, checkLevel, parseLevel, readSave } from "../src/rules.js";
import { read } from "./data.mjs";

const metrics = read("metrics"), first = read(`levels/${read("game").first_level}`), material = read(`materials/${first.material}`), room = read("levels/element_room"), S = metrics.sword, DT = 1 / 60;
const make = (levelData, x, z, more = {}) => { const game = createGame({ levelData, material: levelData.material ? material : null, metrics, ...more }), p = game.state.player; if (x) { Object.assign(p, { x, z }); p.ground = game.top(game.cellAt(x, z)); } return game; };
const steps = (game, n, move = {}) => { for (let i = 0; i < n; i++) game.step(DT, { x: 0, z: 0, ...move }); return game.takeEvents().map((e) => e.type); };
const bare = (dx, dz = 0) => { const game = make(first, 17.5, 5.5), e = game.state.enemies[0]; Object.assign(e, { x: 17.5 + dx, z: 5.5 + dz, armoured: false, phase: "stagger", t: 9 }); return { game, e }; };
const vines = (game) => game.level.cells.filter((c) => c.kind === "vine");

test("you can swing with nothing learned, and it never touches alchemy", () => {
  const { game, e } = bare(1.4); assert.deepEqual(game.state.unlocked, []); assert.equal(game.state.selected, null);
  game.swing(e); assert.equal(e.hp, metrics.enemy.health - S.damage); assert.equal(game.state.cool, 0, "powers don't wait for the sword");
  const other = bare(1.4); other.game.state.unlocked = ["break"]; other.e.armoured = true; other.game.usePower("break", other.e); assert.ok(other.game.swing(other.e)); assert.equal(other.e.hp, metrics.enemy.health - S.damage, "and the sword doesn't wait for powers");
});

test("the sword has a pause between swings, and only reaches so far, in front of you", () => {
  const { game, e } = bare(1.4); assert.ok(game.swing(e)); assert.equal(game.swing(e), null); steps(game, Math.ceil(S.cooldown * 60) + 1); assert.ok(game.swing(e));
  for (const [dx, aim, hit] of [[S.reach + 0.3, 1, true], [S.reach + 0.5, 1, false], [1.4, -1, false]]) { const { game, e } = bare(dx); game.swing({ x: 17.5 + aim, z: 5.5 }); assert.equal(e.hp < metrics.enemy.health, hit, `${dx} away, swinging ${aim}`); }
});

test("the sword never gets through armour, however long you try", () => {
  const { game, e } = bare(1.2); e.armoured = true;
  for (let i = 0; i < 100; i++) { game.state.swung = 0; game.state.player.hearts = 4; game.swing(e); } assert.equal(e.hp, metrics.enemy.health); assert.equal(e.armoured, true); assert.ok(e.alive);
});

test("the sword can't reach through a hedge or a gate, or up to another floor", () => {
  const game = make(room, 43.6, 3.5), e = game.state.enemies[0]; Object.assign(e, { x: 45.4, z: 3.5, phase: "stagger", t: 9 }); game.swing(e); assert.equal(e.hp, metrics.enemy.health); // the hedge took it
  game.state.swung = 0; game.swing(e); assert.equal(e.hp, metrics.enemy.health - 1);
  const gate = make(first, 22.5, 3.5), foe = gate.state.enemies[0]; Object.assign(foe, { x: 22.5, z: 1.7, armoured: false, phase: "stagger", t: 9 }); gate.swing(foe); assert.equal(foe.hp, metrics.enemy.health); assert.ok(gate.takeEvents().some((o) => o.type === "swing" && o.why === "gate")); assert.ok(gate.level.cells.filter((c) => c.kind === "gate").every(gate.solid));
  const high = bare(1.2); high.game.state.player.lift = 1.5; high.game.state.player.air = true; high.game.swing(high.e); assert.equal(high.e.hp, metrics.enemy.health);
});

test("one swing cuts a whole hedge with no powers at all, and it's still gone after a reload", () => {
  const plain = { ...room, powers: ["root"] }, game = make(plain, 43.5, 3.5); assert.ok(vines(game).every(game.solid)); assert.ok(game.swing({ x: 44.5, z: 3.5 }).hedge); assert.ok(steps(game, 1).includes("cut")); assert.ok(vines(game).every((c) => !game.solid(c)));
  const back = make(plain, 0, 0, { save: readSave(JSON.stringify(game.toSave()), room.id) }); assert.ok(vines(back).every((c) => !back.solid(c)));
  const far = make(plain, 41.5, 3.5); assert.equal(far.swing({ x: 44.5, z: 3.5 }).hedge, null);
  const away = make(plain, 43.5, 3.5); assert.equal(away.swing({ x: 42.5, z: 3.5 }).hedge, null);
});

test("cutting a hedge that's already wilting is fine", () => { const game = make(room, 43.5, 3.5); game.usePower("bubble", { x: 44.5, z: 3.5 }); assert.ok(steps(game, 60).includes("wilt")); game.swing({ x: 44.5, z: 3.5 }); const log = steps(game, 300); assert.ok(log.includes("cut") && !log.includes("withered")); });

test("a hedge doesn't count as needing a power, but a cracked wall does", () => {
  const swap = (from, to) => ({ ...room, powers: ["root"], ground: room.ground.map((r) => r.replaceAll("F", ".").replaceAll(from, to)) });
  const flat = (l) => ({ ...l, ground: l.ground.map((r) => r.replaceAll("o", ".")) });
  assert.equal(checkLevel(parseLevel(flat(swap("C", "."))), metrics).ok, true); assert.equal(checkLevel(parseLevel(flat({ ...room, powers: ["root"] })), metrics).ok, false);
});

test("a thumb's swing goes to whoever is after you, then a hedge, then someone asleep", () => {
  const game = make(room, 43.2, 3.5), e = game.state.enemies[0]; Object.assign(e, { x: 41.8, z: 3.5, phase: "sleep" }); assert.ok(game.swingAim().x > 43.2, "the hedge, not the sleeper"); e.phase = "chase"; assert.equal(game.swingAim().x, 41.8);
  for (const c of vines(game)) c.broken = true; e.phase = "sleep"; assert.equal(game.swingAim().x, 41.8); e.alive = false; game.state.player.look = { x: 0, z: 1 }; assert.deepEqual(game.swingAim(), { x: 43.2, z: 4.5 });
});

test("you can swing in the air and under water, but not while hanging on, dashing, dead or studying", () => {
  const wet = make(room, 10.5, 3.5); steps(wet, 5); assert.equal(wet.state.player.swim, true); assert.ok(wet.swing({ x: 12, z: 3.5 }));
  const air = make(room, 3.5, 3.5); steps(air, 5, { jump: true }); assert.equal(air.state.player.air, true); assert.ok(air.swing({ x: 5, z: 3.5 }));
  for (const [key, value] of [["grab", {}], ["dash", {}], ["leap", {}], ["lost", 1]]) { const g = make(room, 3.5, 3.5); g.state.player[key] = value; assert.equal(g.swing({ x: 5, z: 3.5 }), null, key); }
  for (const mode of ["dead", "study", "won"]) { const g = make(room, 3.5, 3.5); g.state.mode = mode; assert.equal(g.swing({ x: 5, z: 3.5 }), null, mode); }
});

test("powers light up only where they'd do something", () => {
  const at = (x, z, ready, not) => { const game = make(first, x, z); game.state.unlocked = ["block", "shape", "break"]; for (const p of ready) assert.ok(game.ready(p), `${p} at ${x}, ${z}`); for (const p of not) assert.ok(!game.ready(p), `${p} at ${x}, ${z}`); return game; };
  at(3.5, 5.5, ["block"], ["shape", "break"]); at(11.5, 5.5, ["block", "shape"], ["break"]); at(18.5, 3.7, ["break", "shape"], []); at(22.5, 3.6, ["break"], ["shape"]);
  const game = at(18.5, 5.5, [], []), e = game.state.enemies[0]; Object.assign(e, { x: 20, z: 5.5, phase: "chase" }); assert.ok(game.ready("break")); e.armoured = false; for (const s of game.level.studies) s.cell.broken = true; assert.ok(!game.ready("break"));
  const none = make(first, 11.5, 5.5); assert.ok(!none.ready("shape"), "not before you've learned it");
  const wet = make(room, 10.5, 3.5); steps(wet, 5); assert.deepEqual(wet.powers.filter(wet.ready), ["bubble", "stream", "drift"]); const dry = make(room, 3.5, 3.5); assert.deepEqual(dry.powers.filter(dry.ready), ["bubble", "root", "dash", "burst"]);
});

test("a lit power does what it promised, whichever way you're facing", () => {
  for (const look of [{ x: 1, z: 0 }, { x: -1, z: 0 }, { x: 0, z: 1 }]) {
    const game = make(first, 11.5, 6.5); game.state.unlocked = ["shape"]; game.state.player.look = look; assert.ok(game.ready("shape")); assert.equal(game.usePower("shape", game.autoAim("shape")).does, "bridge");
  }
});

test("Block doesn't light up for an armoured enemy, and still raises a barrier beside one", () => {
  const game = make(first, 17.5, 5.5), e = game.state.enemies[0]; game.state.unlocked = ["block"]; Object.assign(e, { x: 18.9, z: 5.5, phase: "chase" }); game.state.player.look = { x: 1, z: 0 };
  assert.ok(!game.ready("block"), "it would only clang"); game.state.player.look = { x: -1, z: 0 }; assert.ok(game.ready("block")); assert.equal(game.usePower("block", game.autoAim("block")).does, "block");
  const soft = bare(1.4); soft.game.state.unlocked = ["block"]; assert.equal(soft.game.target("block", soft.game.autoAim("block")).does, "spike"); assert.ok(soft.game.ready("block"));
});

test("the sword can't cut through the corner of a tall block of floor", () => {
  const game = make(room, 29.69, 4.68), e = game.state.enemies[0]; Object.assign(e, { x: 31.24, z: 3.27, armoured: false, phase: "stagger", t: 9 }); e.ground = game.state.player.ground; game.swing(e); assert.equal(e.hp, metrics.enemy.health);
});
