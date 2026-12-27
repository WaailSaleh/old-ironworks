// Sorting powers, which of them get a button, the map's data, and which layout each screen gets.
import test from "node:test";
import assert from "node:assert/strict";
import { SORTS, MOST, sorted, rowOf, moved, grouped } from "../src/order.js";
import { layoutFor } from "../src/layout.js";
import { read, list } from "./data.mjs";

const { schema_version, ...book } = read("powers"), powers = Object.fromEntries(Object.entries(book).filter(([, p]) => p?.element && p.type)), all = Object.keys(powers), map = read("map"), setup = read("game");

test("every way of sorting keeps every power, once", () => { for (const sort of [...SORTS, "nonsense"]) assert.deepEqual([...sorted(all, sort, { powers, mine: ["ghost", all[2]] })].sort(), [...all].sort(), sort); });
test("each way of sorting does what it says", () => {
  assert.deepEqual(sorted(all, "Newest", { powers, unlocked: all }), [...all].reverse()); assert.equal(sorted(all, "Most used", { powers, uses: { [all[4]]: 9 } })[0], all[4]); const mine = [...all].reverse(); assert.deepEqual(sorted(all, "Mine", { powers, mine }), mine);
  for (const [sort, of] of [["Element", (p) => powers[p].element], ["Type", (p) => powers[p].type]]) { const names = sorted(all, sort, { powers }).map(of); assert.equal(names.filter((n, i) => n !== names[i - 1]).length, new Set(names).size, `${sort}: a group is split up`); assert.deepEqual(grouped(sorted(all, sort, { powers }), sort, { powers }).flatMap(([, g]) => g), sorted(all, sort, { powers })); }
});
test("up to five powers stay put, whatever works", () => { for (let n = 0; n <= MOST; n++) assert.deepEqual(rowOf(all.slice(0, n), () => false, all[0]), all.slice(0, n)); });
test("past five, the row holds what works here, and always the chosen one", () => {
  assert.deepEqual(rowOf(all, (p) => p === all[8], all[1]), [all[8], all[1]]); const row = rowOf(all, () => true, all[8]); assert.equal(row.length, MOST); assert.ok(row.includes(all[8])); assert.deepEqual(rowOf(all, () => true, all[0], 3), all.slice(0, 3));
});
test("moving a power puts it where the other one was", () => { assert.deepEqual(moved(["a", "b", "c"], "a", "c"), ["b", "c", "a"]); assert.deepEqual(moved(["a", "b", "c"], "c", "a"), ["c", "a", "b"]); assert.deepEqual(moved(["a", "b"], "a", "x"), ["a", "b"]); });

test("each screen gets the layout made for it, with room for thumbs", () => {
  for (const [w, h, touch, kind] of [[390, 780, true, "up"], [320, 568, true, "up"], [800, 360, true, "side"], [568, 320, true, "side"], [768, 1024, true, "up"], [1024, 768, true, "side"], [1280, 720, false, "desk"], [960, 540, false, "desk"], [500, 900, false, "up"]]) {
    const l = layoutFor(w, h, touch); assert.equal(l.kind, kind, `${w} by ${h}`); assert.ok(l.most >= 1 && l.most <= MOST); if (touch) assert.ok(l.zoom >= 1, "a phone never shrinks its buttons");
  }
});

test("the map only leads to levels that exist, and you start somewhere you can go", () => {
  const ids = map.places.map((p) => p.id), levels = list("levels"); assert.equal(new Set(ids).size, ids.length);
  for (const p of map.places) { assert.ok(p.level === null || levels.includes(p.level), p.id); for (const spot of [p.upright, p.wide]) for (const v of spot) assert.ok(v > 0 && v < 1, `${p.id} is off the map`); }
  for (const id of [map.start.here, ...map.start.known, ...map.trails.flat()]) assert.ok(ids.includes(id), id); assert.ok(map.start.known.includes(map.start.here)); assert.ok(map.places.find((p) => p.id === map.start.here).level);
  assert.equal(map.places.find((p) => p.id === map.start.here).level, setup.first_level);
});
