// A ceiling over a whole level: Burst works under it, and you hit your head. The roof that's drawn for it hides nothing.
import { seeds } from "./seeds.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { createGame, parseLevel, waysFrom, checkLevel, readSave } from "../src/rules.js";
import { roofed, cutAt, CUTS } from "../src/roof.js";
import { read, list } from "./data.mjs";

const metrics = read("metrics"), works = read("levels/iron_01"), material = read(`materials/${works.material}`), powers = read("powers"), SIX = works.brings, NINE = [...SIX, "block", "shape", "break"], DT = 1 / 60, T = metrics.player.tall;
const carried = { unlocked: SIX, learned: [], selected: SIX[0], uses: {}, seen: [], people: "xinguo" }, open = { ...works, ceiling: undefined }, random = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const make = (levelData = works, more = {}) => createGame({ levelData, material, metrics, carried, ...more }), put = (g, x, z) => { Object.assign(g.state.player, { x, z, ground: g.top(g.cellAt(x, z)), firm: { x, z } }); return g.state.player; };
const go = (g, seconds, move = { x: 0, z: 0 }) => { const out = []; for (let t = 0; t < seconds; t += DT) { g.step(DT, move); out.push(...g.takeEvents()); } return out; }, up = (g) => { const p = g.state.player; return g.usePower("burst", { x: p.x, z: p.z - 1 }); };

test("Burst under a ceiling works, costs one heart, and says why the first time only", () => {
  const g = make(), p = put(g, 4.5, 5.5); go(g, 1); assert.equal(g.ready("burst"), true); assert.equal(up(g).does, "burst");
  const first = go(g, 1.5); assert.equal(p.hearts, metrics.player.hearts - 1); assert.equal(first.filter((e) => e.type === "hurt").length, 1); assert.equal(first.find((e) => e.type === "ceiling").why, "ceiling"); assert.ok(powers.burst.fails.ceiling);
  go(g, 3); assert.equal(up(g).ok, true); const second = go(g, 1.5); assert.equal(p.hearts, metrics.player.hearts - 2); assert.equal(second.find((e) => e.type === "ceiling").why, undefined);
  const back = make(works, { save: readSave(JSON.stringify(g.toSave()), works.id) }); go(back, 3); assert.equal(up(back).ok, true); assert.equal(go(back, 1.5).find((e) => e.type === "ceiling").why, undefined, "nor after a reload");
});
test("a jump never costs a heart, and with open sky Burst doesn't either", () => {
  const g = make(), p = put(g, 4.5, 5.5); go(g, 4, { x: 0, z: 0, jump: true }); assert.equal(p.hearts, metrics.player.hearts);
  const sky = make(open), q = put(sky, 4.5, 5.5); go(sky, 1); up(sky); const said = go(sky, 2).map((e) => e.type); assert.ok(!said.includes("bonk") && !said.includes("ceiling")); assert.equal(q.hearts, metrics.player.hearts);
});
test("Burst never takes your last heart: it won't go, its button is dim, and it says why", () => {
  const g = make(), p = put(g, 4.5, 5.5); go(g, 1); p.hearts = 1; assert.equal(g.ready("burst"), false); assert.equal(up(g).why, "last"); assert.equal(g.whyNot("burst"), "last"); assert.ok(powers.burst.fails.last); assert.equal(p.air, false);
  p.hearts = 2; up(g); go(g, 0.1); p.hearts = 1; go(g, 2); assert.equal(p.hearts, 1, "even if you lose one on the way up"); assert.equal(g.state.mode, "play");
  const sky = make(open), q = put(sky, 4.5, 5.5); go(sky, 1); q.hearts = 1; assert.equal(up(sky).ok, true, "with open sky it still goes");
});
test("bursting at an enemy still lands and hits, from as high as the ceiling lets you", () => {
  const leap = (levelData) => { const g = make({ ...levelData, enemy_armour: false }), e = g.state.enemies[0], p = put(g, e.x - 3, e.z), hp = e.hp; go(g, 0.2); assert.equal(g.usePower("burst", { x: e.x, z: e.z }).does, "pounce"); let high = 0; const said = []; for (let i = 0; i < 60 && p.leap; i++) { g.step(DT, { x: 0, z: 0 }); said.push(...g.takeEvents().map((o) => o.type)); high = Math.max(high, g.feet(p)); } return { said, high, lost: metrics.player.hearts - p.hearts, hit: hp - e.hp, phase: e.phase }; };
  const low = leap(works), sky = leap(open); assert.ok(low.said.includes("slam")); assert.equal(low.hit, metrics.powers.burst.damage); assert.equal(low.phase, "stagger"); assert.equal(sky.hit, low.hit);
  assert.equal(low.lost, 1); assert.equal(sky.lost, 0); assert.ok(low.high + T <= works.ceiling + 1e-6 && low.high < sky.high, `${low.high} ${sky.high}`);
  const g = make({ ...works, enemy_armour: false }), e = g.state.enemies[0], p = put(g, e.x - 3, e.z); go(g, 0.2); p.hearts = 1; assert.equal(g.usePower("burst", { x: e.x, z: e.z }).why, "last");
});
test("a ceiling makes nothing new reachable, whichever powers you have", () => {
  for (const bridged of [false, true]) {
    const under = parseLevel(works, material), sky = parseLevel(open, material); if (bridged) for (const l of [under, sky]) for (const c of l.cells) if (c.kind === "gap") c.bridge = true;
    for (let n = 0; n < 2 ** SIX.length; n++) for (const iron of [[], ["block"]]) for (const best of [false, true]) { const has = new Set([...SIX.filter((_, i) => n & (1 << i)), ...iron]);
      for (const c of under.cells) { if (c.kind === "wall") continue; const more = new Set([...waysFrom(sky, metrics, sky.cells[c.i], has, best)].map((o) => o.i)); for (const to of waysFrom(under, metrics, c, has, best)) assert.ok(more.has(to.i), `${[...has]}: ${c.c},${c.r} to ${to.c},${to.r}`); } }
  }
  assert.ok(checkLevel(parseLevel(works, material), metrics).ok);
});
test("nobody has to hit a ceiling to finish: the easy check doesn't count a Burst that hurts", () => {
  const flat = { ...works, roofs: [], low_jump: true }, ledge = (data) => { const l = parseLevel(data, material), c = l.cells.find((o) => o.c === 7 && o.r === 6); for (const o of l.cells) if (o.kind !== "wall" && o.c > 7) o.height = 1; return [...waysFrom(l, metrics, c, new Set(["burst"]))].some((o) => o.height === 1); };
  assert.equal(ledge({ ...flat, ceiling: undefined }), true); assert.equal(ledge(flat), false); assert.equal(ledge({ ...flat, ceiling: metrics.powers.burst.height + T }), true, "high enough, and it doesn't hurt");
});
test("every ceiling leaves room to stand on two blocks, one on the other", () => {
  let found = 0; for (const name of list("levels")) { const data = read(`levels/${name}`); if (data.ceiling === undefined) continue; found++; const l = parseLevel(data, read(`materials/${data.material}`)); for (const c of l.cells) if (!["wall", "study"].includes(c.kind)) assert.ok(c.height + 1 + T <= data.ceiling, `${name}: ${c.c},${c.r}`); }
  assert.ok(found > 0); const without = parseLevel(open, material); assert.ok(without.cells.every((c) => c.low || c.roof === Infinity));
});
test("from every side, the roof only covers walls with nothing but wall behind them", () => {
  const level = parseLevel(works, material), away = [[0, -1], [-1, 0], [0, 1], [1, 0]];
  away.forEach(([dc, dr], q) => {
    const on = level.cells.filter((c) => roofed(level, c.c, c.r, q)); assert.ok(on.length > level.rows, `side ${q}`);
    for (const c of on) for (let x = c.c, z = c.r; x >= 0 && z >= 0 && x < level.cols && z < level.rows; x += dc, z += dr) assert.equal(level.cells[z * level.cols + x].kind, "wall", `side ${q}: ${c.c},${c.r}`);
  });
});
test("as the view turns, the roof keeps only what both sides keep", () => {
  const level = parseLevel(works, material), quarter = Math.PI / 2; for (let n = -5; n < 9; n++) {
    const from = ((n % 4) + 4) % 4, to = (from + 1) % 4; assert.equal(cutAt(n * quarter), from); assert.deepEqual(CUTS[cutAt((n + 0.5) * quarter)], [from, to]); assert.equal(cutAt((n + 0.95) * quarter), to);
    const kept = level.cells.filter((c) => roofed(level, c.c, c.r, cutAt((n + 0.5) * quarter))); assert.ok(kept.length > level.rows); for (const c of kept) assert.ok(roofed(level, c.c, c.r, from) && roofed(level, c.c, c.r, to));
    const near = [[0, 9], [24, 9], [24, 0], [0, 0]][to]; assert.ok(!kept.some((c) => c.c === near[0] && c.r === near[1]), "and not the corner nearest you");
  }
});
test("however you mash, your head stays under the ceiling and Burst alone never beats you", () => {
  for (const seed of seeds(Number(process.env.SEEDS) || 200)) {
    const rnd = random(seed * 7907), g = make({ ...works, powers: NINE }), p = put(g, rnd() < 0.5 ? 1.5 + rnd() * 5 : 14.5 + rnd() * 4, 4 + rnd() * 4), dir = { x: 1, z: 0 }; g.state.enemies[0].alive = false; if (g.solid(g.cellAt(p.x, p.z))) continue;
    for (let k = 0; k < 500; k++) { if (rnd() < 0.08) Object.assign(dir, { x: rnd() * 2 - 1, z: rnd() * 2 - 1 }); if (rnd() < 0.12) g.usePower(rnd() < 0.5 ? "burst" : NINE[Math.floor(rnd() * NINE.length)], { x: p.x + dir.x * 2, z: p.z + dir.z * 2 }); g.step(DT, { ...dir, jump: rnd() < 0.5 }); g.takeEvents(); assert.ok(g.feet(p) + T <= works.ceiling + 0.02, `seed ${seed}: up at ${g.feet(p)}`); assert.ok(p.hearts >= 1 && g.state.mode !== "dead", `seed ${seed}`); }
  }
});
