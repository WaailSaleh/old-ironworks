// An enemy is one file. A made-up one, used only here, has to work without the rest of the game knowing its name.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { createGame, parseLevel } from "../src/rules.js";
import { expandLevel } from "../src/authoring.js";
import { ENEMIES } from "../src/enemies/index.js";
import { read } from "./data.mjs";

const DT = 1 / 60, metrics = read("metrics");
// It waits in its burrow until you come near, then nips you. It's safe under its shell until Break opens it.
const mole = {
  id: "mole",
  places: { burrow: "area", way_out: "point" },
  skips: ["root"],
  check(level, { burrow }) { if (burrow?.length !== 4) throw new Error("a mole needs a burrow"); },
  make: (w, { burrow }) => ({
    health: () => 7,
    burns: () => true,
    steady: (e) => e.phase === "under",
    guards: (e, blow) => !e.open && !blow.glow,
    flinches: (e) => e.phase === "nip",
    opensTo: (e, power) => power === "break" && !e.open ? true : "mask",
    uncover(e) { e.open = true; w.emit("popped", { x: e.x, z: e.z }); },
    pocketHarm: () => 3,
    down(e) { e.phase = "gone"; },
    step(e, dt) {
      e.t -= dt; const p = w.state.player, inside = p.x >= burrow[0] && p.x < burrow[2] + 1 && p.z >= burrow[1] && p.z < burrow[3] + 1;
      if (e.phase === "sleep") { if (inside) w.wake(e); } else if (e.phase === "wake" && e.t <= 0) e.phase = "nip";
      else if (e.phase === "nip" && w.gap2(e, p) < 1.2) w.hurt({ x: 1, z: 0 }, "heat");
    },
  }),
};
const kinds = [...ENEMIES, mole];
const room = { id: "mole_room", title: "", goals: [], enemy_armour: false, powers: ["break", "bubble", "root", "press"], spots: { den: [3, 1, 6, 2] }, legend: { "#": "wall", ".": "floor", P: "player", E: "enemy", X: "exit" }, ground: ["##########", "#P...E...#", "#.......X#", "##########"], heights: { wall: 5, "*": 0 }, mole: { burrow: "den", way_out: "den" } };
const open = (more = {}) => createGame({ levelData: { ...expandLevel(room, {}, kinds), ...more }, metrics, enemies: kinds });
const types = (g) => g.takeEvents().map((e) => e.type), run = (g, s) => { for (let t = 0; t < s; t += DT) g.step(DT); };
const stand = (g, x) => Object.assign(g.state.player, { x, z: 1.5 });

test("a level turns an enemy on by its id, and its places can have names", () => {
  assert.deepEqual(expandLevel(room, {}, kinds).mole, { burrow: [3, 1, 6, 2], way_out: [5, 2] });
  assert.equal(open().level.foe.kind.id, "mole"); assert.equal(open({ mole: null }).level.foe.kind.id, "clinker", "null turns it off");
  assert.throws(() => open({ mole: {} }), /burrow/); assert.throws(() => open({ sparkwing: { from: 1, to: 2 } }), /one kind/);
  assert.equal(parseLevel(expandLevel(room, {}, kinds)).foe.kind.id, "clinker", "the game itself has never heard of it");
});
test("it does what its own file says", () => {
  const g = open(), e = g.state.enemies[0]; assert.equal(e.hp, 7); assert.equal(g.healthOf(e), 7);
  run(g, 1); assert.equal(e.phase, "sleep"); stand(g, 4.6); run(g, 1); assert.equal(e.phase, "nip"); assert.equal(g.state.player.hearts, metrics.player.hearts - 1);
  assert.ok(types(g).includes("hurt"));
});
test("a blow clangs until it's opened, and then it can be beaten", () => {
  const g = open(), e = g.state.enemies[0]; stand(g, 4.6); g.swing(e); assert.ok(types(g).includes("clang")); assert.equal(e.hp, 7);
  assert.equal(g.target("press", e).why, "mask"); const t = g.usePower("break", e); assert.equal(t.does, "strip"); assert.ok(types(g).includes("popped"));
  g.state.swung = 0; e.phase = "nip"; g.swing(e); assert.equal(e.hp, 7 - metrics.sword.damage); assert.equal(e.phase, "stagger", "it flinches in the middle of a nip");
  e.hp = 1; g.state.swung = 0; g.swing(e); assert.equal(e.alive, false); assert.equal(e.phase, "gone");
});
test("powers know what it says about them", () => {
  const g = open(), e = g.state.enemies[0]; stand(g, 3.2); g.state.unlocked.push("root"); e.open = true; e.phase = "under";
  g.usePower("root", e); assert.equal(e.phase, "under", "nothing stuns it down there");
  assert.deepEqual(g.autoAim("root"), { x: 3.2, z: 1.5 }, "root isn't aimed at it"); assert.deepEqual(g.autoAim("bubble"), { x: e.x, z: e.z }, "it's alight, so a pocket is");
  e.phase = "nip"; g.state.pockets.push({ x: e.x, z: e.z, y: e.ground + 0.7, wet: false, age: 1, t: 5, lit: 0 }); g.step(DT); assert.equal(e.hp, 4, "its own answer for a pocket");
});
test("an enemy that says almost nothing still works", () => {
  const bare = { id: "stump", make: () => ({ step() {} }) }, g = createGame({ levelData: { ...expandLevel(room, {}, [bare]), stump: true }, metrics, enemies: [bare] }), e = g.state.enemies[0];
  assert.equal(e.hp, metrics.enemy.health); stand(g, 4.6); run(g, 1); assert.equal(e.phase, "sleep"); g.swing(e); assert.equal(e.hp, metrics.enemy.health - metrics.sword.damage); assert.equal(g.target("press", e).why, "bare");
});
test("the shared rules never check for a particular enemy", () => {
  const src = new URL("../src/", import.meta.url), files = ["rules.js", "level.js", "authoring.js", ...["rules", "powers", "items"].filter((d) => existsSync(new URL(d, src))).flatMap((d) => readdirSync(new URL(d, src)).map((f) => `${d}/${f}`))];
  for (const file of files) for (const { id } of ENEMIES) assert.ok(!new RegExp(`\\b${id}\\b`, "i").test(readFileSync(new URL(file, src), "utf8")), `src/${file} names ${id}`);
});

const wing = { sparkwing: { from: 2.5, to: 5.5, row: 1.5, gear: [1, 1] } };
const zone = { pitcher: { zone: [1, 1, 6, 2] } };
const variant = (settings) => open({ mole: null, powers: ["break", "press", "transfer"], ...settings });

test("Break and Press still distinguish Sparkwing's metal and stone covers", () => {
  for (const stone of [false, true]) {
    const g = variant({ ...wing, enemy_armour: true, enemy_cover: stone }), e = g.state.enemies[0];
    stand(g, 4.5);
    assert.equal(g.target(stone ? "break" : "press", e).why, stone ? "stone" : "metal");
    g.usePower(stone ? "press" : "break", e);
    assert.deepEqual(types(g), ["wake", stone ? "uncover" : "strip"]);
    assert.equal(e.armoured, false); assert.equal(e.phase, "stagger");
  }
});
test("plain enemies give no heat, and a firing zone still requires explicit bare armour", () => {
  for (const settings of [wing, zone]) {
    const g = variant({ ...settings, enemy_plain: true }); stand(g, 4.5);
    assert.equal(g.target("transfer", g.state.enemies[0]).why, "hot");
  }
  assert.throws(() => variant({ ...zone, enemy_armour: undefined, enemy_plain: true }), /bare firing zone/);
});
test("the fire settings still control flinching and pocket damage for a rail dive", () => {
  const g = variant({ ...wing, enemy_fire: true }), e = g.state.enemies[0];
  g.lighten(true); stand(g, 4.5); g.swing(e); assert.equal(e.phase, "wake");
  const hp = e.hp;
  g.state.pockets.push({ x: e.x, z: e.z, y: e.ground + 0.7, wet: false, age: 1, t: 5, lit: 0 });
  g.step(DT); assert.equal(e.hp, hp - metrics.enemy_light.fire.pocket);
});

test("an enemy can opt out of automatic Pebble and Heat transfer targets without blocking pointer aim", () => {
  for (const skip of [false, true]) {
    const foe = { ...mole, skips: skip ? ["pebble", "transfer"] : [] };
    const g = createGame({ levelData: { ...expandLevel(room, {}, [foe]), powers: ["pebble", "transfer"], puddles: [[5, 1, 5, 1]] }, metrics, enemies: [foe] });
    const e = g.state.enemies[0]; e.phase = "wake";
    for (const power of ["pebble", "transfer"]) {
      assert.equal(g.target(power, e).ok, true);
      assert.equal(g.autoAim(power).x === e.x, !skip, power);
    }
  }
});
