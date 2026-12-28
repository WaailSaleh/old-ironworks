// With its armour off, the Clinker breathes out fuel gas, lights it, then steers the flame. Any level can turn this on. Two that do are tried, with normal and touch numbers.
import { seeds } from "./seeds.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { createGame, parseLevel, checkLevel, readSave } from "../src/rules.js";
import { playThrough } from "./player.mjs";
import { read, list } from "./data.mjs";

const material = read("materials/iron"), metrics = read("metrics"), DT = 1 / 60, still = { x: 0, z: 0 }, HEARTS = metrics.player.hearts, WHERE = ["iron_01", "power_room"];
const both = WHERE.flatMap((id) => [false, true].map((light) => ({ id, light, name: `${id}, ${light ? "touch" : "normal"}` })));
const put = (game, x, z) => { const p = game.state.player; Object.assign(p, { x, z }); p.ground = game.top(game.cellAt(x, z)); };
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// Standing dx, dz from it, in the middle of its floor, just after its armour came off.
const meet = ({ id = "power_room", light = false, dx = -3, dz = 0, bare = true } = {}) => {
  const game = createGame({ levelData: read(`levels/${id}`), material, metrics }), e = game.state.enemies[0], p = game.state.player; game.lighten(light); game.state.unlocked = ["block", "shape", "break", "bubble", "root"];
  Object.assign(e, { x: e.home.x + 0.5, z: 6.5 }); put(game, e.x + dx, e.z + dz); if (bare) { assert.equal(game.usePower("break", e).does, "strip"); game.state.cool = 0; } return { game, e, p, F: game.enemyStats.fire };
};
const until = (game, done, move = still, most = 12) => { const seen = []; for (let t = 0; t < most; t += DT) { if (done()) return seen; game.step(DT, typeof move === "function" ? move() : move); seen.push(...game.takeEvents().map((o) => o.type)); } assert.fail(`never happened. Last seen: ${seen.slice(-6)}`); };
const aside = ({ e, p }, after = 0) => { let t = 0; return () => ((["swell", "spark", "ignite"].includes(e.phase) && (t += DT) > after && Math.abs((p.x - e.x) * -e.dir.z + (p.z - e.z) * e.dir.x) < 1.2) ? { x: e.dir.z, z: -e.dir.x } : still); };
const flame = (m, x, z, dir, t = 3) => { Object.assign(m.e, { phase: "steer", t: 0, gas: [], fire: { x, z, y: 1, dir, wait: 0, t, tail: [], under: false } }); return m; };

test("it breathes gas you can see, lights it from its mouth outwards, then steers the flame", () => {
  for (const at of both) {
    const m = meet(at), { game, e, p, F } = m; until(game, () => e.phase === "swell"); until(game, () => e.gas.length === F.puffs || e.phase !== "swell"); assert.ok(e.phase === "swell" && e.t > 0.2, "the last of the gas shows well before it lights"); assert.equal(p.hearts, HEARTS, "gas does nothing until it's lit");
    const move = aside(m); until(game, () => e.gas[0]?.burn > 0, move); assert.equal(e.gas.at(-1).burn, null); until(game, () => !!e.fire, move); assert.equal(e.phase, "steer"); assert.equal(e.gas.length, 0, "the gas has burnt out before the flame moves"); assert.equal(p.hearts, HEARTS, at.name);
  }
});

test("armour on, it never breathes fire. Nor does it in a level without the setting", () => {
  const on = meet({ bare: false }); on.e.phase = "chase"; for (let i = 0; i < 1200; i++) { on.p.hearts = HEARTS; on.game.step(DT, still); assert.ok(!on.e.gas.length && !on.e.fire); }
  const game = createGame({ levelData: read("levels/element_room"), metrics }), e = game.state.enemies[0]; put(game, e.x - 2, e.z); Object.assign(e, { armoured: false, phase: "chase" }); let charged = false;
  for (let i = 0; i < 600; i++) { game.state.player.hearts = HEARTS; game.step(DT, still); charged ||= e.phase === "charge"; assert.ok(!e.gas.length && !e.fire); } assert.ok(charged, "it still charges there");
});

test("any level can turn it on, and says what the gas and the flame are", () => {
  for (const light of [false, true]) { const levelData = { ...read("levels/element_room"), enemy_fire: true }, game = createGame({ levelData, metrics }), e = game.state.enemies[0]; game.lighten(light); assert.equal(e.hp, game.enemyStats.fire.health); Object.assign(e, { armoured: false, phase: "chase" }); put(game, e.x - 2, e.z); until(game, () => e.gas[0]?.burn > 0); }
  for (const name of list("levels")) { const { enemy_fire: on, lines } = read(`levels/${name}`); if (on) { assert.ok(lines.swell && lines.steer, name); assert.match(lines.strip, /fuel gas.*lights/, `${name}: the line that's up when its first gas comes out has to warn of it`); } }
});

test("with only the sword, swinging as fast as you can doesn't beat it before it lights its gas", () => {
  for (const at of both) for (const dx of [-1.2, -2, -3.2]) { const { game, e, p } = meet({ ...at, dx }), seen = until(game, () => { if (gap(p, e) < 2.15) game.swing(e); return !e.alive; }, () => (gap(p, e) > 1.5 ? { x: e.x - p.x, z: e.z - p.z } : still)); assert.ok(seen.includes("ignite"), `${at.name}, from ${dx}`); }
});

test("stepping aside works, even if you take 0.4 seconds to notice", () => {
  for (const at of both) for (const dx of [-1.2, -2, -3.2]) for (const late of [0, 0.2, 0.4]) { const m = meet({ ...at, dx }); until(m.game, () => m.e.phase === "steer", aside(m, late)); assert.equal(m.p.hearts, HEARTS, `${at.name}, from ${dx}, ${late}s late`); }
});

test("standing still costs one heart a breath, with time to get away before the next", () => {
  for (const at of both) { const { game, e, p } = meet(at), hurts = []; let was = HEARTS; for (let t = 0; t < 14 && p.hearts > 1; t += DT) { game.step(DT, still); if (p.hearts < was) hurts.push(t); was = p.hearts; } assert.ok(hurts.length > 1 && e.alive); for (let i = 1; i < hurts.length; i++) assert.ok(hurts[i] - hurts[i - 1] > 3, `${at.name}: hurt at ${hurts.map((t) => t.toFixed(1))}`); }
});

test("stand still and swing when it's in reach, and you win", () => {
  for (const at of both) for (const dx of [-1.5, -2.5, -3.2]) for (const dz of [-1, 0, 1]) { const { game, e, p } = meet({ ...at, dx, dz }); until(game, () => { if (gap(p, e) < 2.1) game.swing(e); return !e.alive; }, still, 40); assert.ok(p.hearts > 0, `${at.name}, from ${dx}, ${dz}`); }
});

test("after a breath it comes into sword reach and stays there long enough to be hit twice", () => {
  for (const at of both) { const m = meet({ ...at, dx: -3 }), { game, e, p } = m; p.hurt = 99; until(game, () => e.phase === "recover"); let close = 0; until(game, () => { if (gap(p, e) < 2.1) close += DT; return e.phase === "swell"; }); assert.ok(close > metrics.sword.cooldown * 2, `${at.name}: ${close.toFixed(2)}s`); }
});

test("with no room to breathe out, it charges instead of trying forever", () => {
  for (const light of [false, true]) { const { game, e, p } = meet({ id: "iron_01", light }); Object.assign(e, { x: 23.4, z: 5.5, phase: "chase", t: 0 }); put(game, 23.7, 5.5); const seen = until(game, () => p.hearts < HEARTS); assert.ok(seen.includes("windup") && !seen.includes("swell")); }
});

test("a raised block is no hiding place: it charges, and the block is gone", () => {
  for (const at of both) { const m = meet({ ...at, dx: -2 }), { game, e, p } = m, cell = game.cellAt(p.x, p.z); cell.block = true; game.state.blocks.push(cell.i); put(game, cell.x, cell.z); const seen = until(game, () => !cell.block); assert.ok(seen.includes("charge") && !seen.includes("swell"), at.name); until(game, () => e.phase === "swell"); }
});

test("the flame turns to follow you, but only so fast, and you can outrun it", () => {
  for (const at of both) {
    const m = flame(meet({ ...at, dx: -4, dz: 0 }), 20, 8.3, { x: -1, z: 0 }), { game, e, F } = m; put(game, 20.3, 4.5); let last = Math.PI, turned = 0;
    for (let i = 0; i < 45 && e.fire; i++) { game.step(DT, still); if (!e.fire) break; const now = Math.atan2(e.fire.dir.z, e.fire.dir.x), by = Math.abs(Math.atan2(Math.sin(now - last), Math.cos(now - last))); assert.ok(by <= F.turn * DT + 1e-9); turned += by; last = now; } assert.ok(turned > 0.5); assert.ok(F.flame_speed < metrics.player.walk_speed * 0.8);
    const run = meet(at), dodge = aside(run); until(run.game, () => !!run.e.fire, dodge); until(run.game, () => !run.e.fire, () => { const f = run.e.fire, q = run.p; return Array.from({ length: 8 }, (_, i) => ({ x: Math.cos((i * Math.PI) / 4), z: Math.sin((i * Math.PI) / 4) })).map((v) => { let far = 0; for (let s = 0.3; s <= 1.8 && !run.game.solid(run.game.cellAt(q.x + v.x * s, q.z + v.z * s)); s += 0.3) far = s; return { v, far: Math.hypot(q.x + v.x * far - f.x - f.dir.x, q.z + v.z * far - f.z - f.dir.z) }; }).sort((a, b) => b.far - a.far)[0].v; }); assert.equal(run.p.hearts, HEARTS, `${at.name}: running away`);
  }
});

test("a block puts the flame out, and touching it costs a heart", () => {
  const wall = meet({ dx: -3 }), q = wall.p; wall.game.state.cool = 0; put(wall.game, 18.5, 6.5); flame(wall, 21.5, 6.5, { x: -1, z: 0 }); assert.equal(wall.game.usePower("block", { x: 19.6, z: 6.5 }).does, "block"); until(wall.game, () => !wall.e.fire); assert.equal(q.hearts, HEARTS); assert.equal(wall.game.state.blocks.length, 1);
  const hit = meet({ dx: -3 }); put(hit.game, 18.5, 6.5); flame(hit, 20, 6.5, { x: -1, z: 0 }); until(hit.game, () => !hit.e.fire); assert.equal(hit.p.hearts, HEARTS - 1);
});

test("jump as the flame reaches you and it runs underneath, whichever way you're going", () => {
  for (const at of both) for (const move of [still, ...[[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, z]) => ({ x, z }))]) {
    const m = meet({ ...at, dx: -3 }), { game, e, p } = m; put(game, at.id === "iron_01" ? 18.5 : 19.5, 6.5); flame(m, p.x + 2, 6.5, { x: -1, z: 0 }, 1.6); let up = 0;
    until(game, () => !e.fire || (up && !p.air && gap(e.fire, p) > 0.7), () => { const d = e.fire ? gap(e.fire, p) : 9; if (!up && d < 1.05) up = 1; return up ? { ...(p.air || up++ < 3 ? move : still), jump: p.air || up < 4 } : still; }); assert.equal(p.hearts, HEARTS, `${at.name}, moving ${move.x}, ${move.z}`);
  }
});

test("Root holds against a charge, but fire burns you loose and throws you back at once", () => {
  for (const burns of ["gas", "flame"]) { const m = meet({ dx: -2 }), { game, e, p } = m; p.rooted = 4; const x = p.x; if (burns === "flame") flame(m, p.x + 1, p.z, { x: -1, z: 0 }); else { until(game, () => e.phase === "swell"); for (let i = 0; i < 20; i++) game.step(DT, still); assert.equal(p.x, x, "the rush of gas can't move you"); } p.rooted = Math.max(p.rooted, 3); until(game, () => p.hearts < HEARTS); assert.equal(p.rooted, 0); for (let i = 0; i < 12; i++) game.step(DT, still); assert.ok(x - p.x > 0.3, burns); }
});

test("hitting it while it steers cuts off the gas, so the flame dies", () => {
  const { game, e, p } = flame(meet({ dx: -3 }), 18, 8.5, { x: 0, z: 1 }); put(game, e.x - 1.2, e.z); game.swing(e); assert.equal(e.hp, game.healthOf(e) - 1); game.step(DT, still); assert.equal(e.fire, null); assert.ok(game.takeEvents().some((o) => o.type === "flame_out")); assert.equal(p.hearts, HEARTS);
  while (e.alive) { game.state.swung = 0; game.swing(e); } assert.deepEqual([e.gas.length, e.fire], [0, null]);
});

test("a pocket of oxygen beside it still blows up, hurts it, and takes its gas along. Unlit gas can't set one off", () => {
  const pocket = (m, x, z) => m.game.state.pockets.push({ x, z, y: 1.7, wet: false, age: 1, t: 5, lit: Infinity });
  for (const at of both) { const m = meet({ ...at, dx: -3.4 }), { game, e } = m; until(game, () => e.phase === "swell" && e.gas.length > 2, () => still); const hp = e.hp; pocket(m, e.x - 0.8, e.z); game.step(DT, still); const seen = game.takeEvents().map((o) => o.type); assert.ok(["flare", "flash", "hit"].every((t) => seen.includes(t)), `${at.name}: ${seen}`); assert.equal(e.hp, hp - m.F.pocket); assert.equal(e.phase, "stagger"); assert.equal(e.gas.length, 0); }
  const thrown = meet({ dx: -2.6 }); until(thrown.game, () => thrown.e.phase === "swell"); const hp = thrown.e.hp; until(thrown.game, () => !thrown.p.push); assert.equal(thrown.game.usePower("bubble", thrown.e).does, "pocket"); until(thrown.game, () => thrown.e.hp < hp, still, 1.5);
  const cold = meet({ dx: -3.4 }); until(cold.game, () => cold.e.gas.length === 5); pocket(cold, cold.e.x - 3, cold.e.z); cold.game.step(DT, still); assert.equal(cold.game.state.pockets.length, 1);
  const lit = flame(meet({ dx: -3, dz: -2 }), 19.4, 8.5, { x: -1, z: 0 }); pocket(lit, 18.2, 8.5); assert.ok(until(lit.game, () => !lit.e.fire).includes("flare"));
});

test("bursting pockets beats it in as many bursts as before it had fire: two on touch, three otherwise", () => {
  for (const at of both) { const { game, e } = meet({ ...at, dx: -4 }); let n = 0; while (e.alive) { game.state.pockets.push({ x: e.x - 0.8, z: e.z, y: 1.7, wet: false, age: 1, t: 5, lit: Infinity }); game.step(DT, still); n++; } assert.equal(n, at.light ? 2 : 3, at.name); const { health } = { ...metrics.enemy, ...(at.light ? metrics.enemy_light : {}) }; assert.equal(n, Math.ceil(health / metrics.powers.pocket.damage)); }
});

test("sword and iron are enough to win, with normal and touch numbers, when you react in 0.3 seconds", () => {
  for (const at of both) for (const react of [0.25, 0.3, 0.35]) { const levelData = { ...read(`levels/${at.id}`), brings: [] }, game = createGame({ levelData, material, metrics }); game.lighten(at.light); const run = playThrough(game, { react }); assert.ok(run.won, `${at.name}: ${run.why}`); assert.ok(run.log.some((o) => o.type === "steer"), "it got to show its flame"); assert.equal(game.state.stats.falls, 0, `${at.name}, ${react}s`); }
  for (const id of WHERE) { const check = checkLevel(parseLevel(read(`levels/${id}`), material), metrics); assert.deepEqual([check.ok, check.skippable, check.traps], [true, [], []]); }
});

test("a flame gives Afterglow heat and pushes the player in its own direction", () => {
  const m = meet(); m.game.state.unlocked.push("afterglow");
  flame(m, m.p.x, m.p.z, { x: 0, z: 1 }); const incoming = m.e.fire;
  until(m.game, () => m.p.hearts < HEARTS);
  assert.equal(m.p.glow?.element, "heat");
  const { x, z } = m.p.push, speed = Math.hypot(x, z); assert.ok(speed > 0);
  assert.ok(Math.abs(x / speed - incoming.dir.x) < 1e-8 && Math.abs(z / speed - incoming.dir.z) < 1e-8);
});

test("you never learn it", () => {
  const { game, e } = meet(); game.state.unlocked = ["block", "shape", "break"]; while (e.alive) { game.state.swung = 0; put(game, e.x - 1.2, e.z); game.swing(e); } assert.deepEqual(game.state.unlocked, ["block", "shape", "break"]); assert.deepEqual(game.powers, ["block", "shape", "break"]);
  assert.deepEqual(Object.keys(metrics.powers).sort(), ["afterglow", "block", "break", "bubble", "burn", "burst", "conduct", "dash", "drift", "lamp", "mark", "pebble", "pocket", "press", "root", "shape", "stream", "transfer", "wire"]);
});

test("a save from before there was fire, halfway through the fight, carries on", () => {
  for (const { id, light, name } of both) for (const armoured of [true, false]) {
    const { game, e } = meet({ id, light, bare: false }); Object.assign(e, { armoured, hp: 3 }); const old = JSON.parse(JSON.stringify(game.toSave())); assert.deepEqual(Object.keys(old.enemies[0]).sort(), ["alive", "armoured", "hp"], "saves hold what they always did");
    const back = createGame({ levelData: read(`levels/${id}`), material, metrics, save: readSave(JSON.stringify(old), id) }), foe = back.state.enemies[0]; back.lighten(light); assert.deepEqual([foe.armoured, foe.hp, foe.phase, foe.gas.length, foe.fire], [armoured, 3, "sleep", 0, null], name); put(back, foe.x - 2, foe.z); if (!armoured) until(back, () => !!foe.fire || foe.burnt); else until(back, () => foe.phase === "charge");
  }
});

test("a damaged enemy in a save never breaks the fight: what a save doesn't write is dropped, and the rest is kept", () => {
  const junk = [{ gas: "no" }, { gas: null }, { gas: [null] }, { gas: [{ x: "a" }] }, { gas: 7, phase: "steer", t: 1 }, { fire: { x: 1 } }, { fire: "x" }, { phase: "zzz" }, { x: null, z: "a" }, { home: null }, { dir: null }, { t: "x" }, { chill: "x" }, { alive: "no" }, { armoured: null }];
  for (const { id, light, name } of both) for (const bad of junk) {
    const { game } = meet({ id, light }); game.state.enemies[0].hp = 3; const save = game.toSave(); Object.assign(save.enemies[0], structuredClone(bad)); const back = createGame({ levelData: read(`levels/${id}`), material, metrics, save: readSave(JSON.stringify(save), id) }), foe = back.state.enemies[0], what = `${name}: ${JSON.stringify(bad)}`; back.lighten(light);
    assert.deepEqual([foe.alive, foe.armoured, foe.hp, foe.phase, foe.gas, foe.fire], [true, "armoured" in bad, 3, "sleep", [], null], what); put(back, foe.x - 2, foe.z); for (let i = 0; i < 600; i++) back.step(1 / 60); assert.ok([foe.x, foe.z, foe.hp].every(Number.isFinite), what);
  }
});
test("no amount of button mashing round the fire breaks anything", () => {
  for (const seed of seeds(Number(process.env.SEEDS ?? 100))) {
    let n = seed * 7919; const random = () => (n = (n * 48271) % 2147483647) / 2147483647, at = both[seed % 4], { game, e: first } = meet({ ...at, dx: -1 - random() * 2.4, dz: random() * 3 - 1.5 }), { state } = game, p = state.player, F = game.enemyStats.fire; let move = still, jump = false; assert.ok(first); for (const c of game.level.cells) if (c.kind === "gap") c.bridge = true;
    for (let i = 0; i < 1200 && state.mode !== "won"; i++) {
      if (random() < 0.05) move = { x: Math.round(random() * 2 - 1), z: Math.round(random() * 2 - 1) }; if (random() < 0.05) jump = !jump; const to = { x: p.x + random() * 6 - 3, z: p.z + random() * 6 - 3 };
      if (random() < 0.05) game.usePower(state.unlocked[Math.floor(random() * state.unlocked.length)], to); if (random() < 0.02) game.swing(to); game.step(DT, { ...move, jump }); const e = state.enemies[0], where = `seed ${seed}, step ${i}`;
      assert.ok(!game.solid(game.cellAt(e.x, e.z)) && !game.solid(game.cellAt(p.x, p.z)), where); assert.ok(p.hearts >= 0 && e.gas.length <= F.puffs, where); if (e.fire) assert.ok(e.alive && !e.armoured && Number.isFinite(e.fire.x + e.fire.z) && !game.solid(game.cellAt(e.fire.x, e.fire.z)), where); if (!e.alive) assert.equal(e.gas.length, 0, where);
    }
    if (state.mode === "study") game.closeStudy(); state.unlocked = ["block", "shape", "break"]; const after = playThrough(game, { seconds: 200, react: 0.2 }); assert.ok(after.won, `seed ${seed}: ${after.why}`);
  }
});
