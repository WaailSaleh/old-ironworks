// The short way to write a level, and the tool that starts one.
import test from "node:test";
import assert from "node:assert/strict";
import { expandLevel } from "../src/authoring.js";
import { read, written, list } from "./data.mjs";
import { review } from "../tools/level-review.mjs";
import { plan, play, starter } from "../tools/level.mjs";
import { fileURLToPath } from "node:url";

const small = (more = {}) => ({ id: "t", legend: { "#": "wall", ".": "floor", P: "player", M: { is: "floor", height: 5, spot: "stool" }, "|": { is: "shutter", spot: "way" } }, heights: { "*": 4, wall: 6 }, ground: ["#####", "#PM|#", "#..|#", "#####"], ...more });

test("a level written with plain numbers comes out unchanged", () => {
  for (const id of list("levels")) { const l = read(`levels/${id}`); assert.deepEqual(expandLevel(structuredClone(l), written("shared")), l, id); }
});
test("one drawing gives the ground, the heights and the names", () => {
  const l = expandLevel(small({ people: [{ who: "mina", at: "stool" }], props: [{ kind: "palm", at: "stool", off: [1, -0.5] }], scenes: [{ id: "t.a", when: "by:stool", opens: ["way"], lines: [] }, { id: "t.b", when: "by:stool,2", needs: ["!in:way"], lines: [] }], goals: [{ until: "by:stool", mark: "stool", text: "" }] }));
  assert.deepEqual(l.height, ["66666", "64546", "64446", "66666"]); assert.equal(l.legend.M, "floor");
  assert.deepEqual(l.people, [{ who: "mina", x: 2.5, z: 1.5 }]); assert.deepEqual(l.props, [{ kind: "palm", x: 3.5, z: 1 }]);
  assert.equal(l.scenes[0].when, "by:2.5,1.5,1.5"); assert.deepEqual(l.scenes[0].opens, [[3, 1], [3, 2]]);
  assert.equal(l.scenes[1].when, "by:2.5,1.5,2"); assert.deepEqual(l.scenes[1].needs, ["!in:3,1,3,2"]); assert.deepEqual(l.goals[0].mark, [2, 1]);
});
test("a camera shot is reused, and the scene can still change it", () => {
  const l = expandLevel(small({ shots: { close: { y: 2, far: 12 } }, scenes: [{ id: "t.a", when: "arrive", camera: { on: "stool", shot: "close", far: 9 }, lines: [] }] }));
  assert.deepEqual(l.scenes[0].camera, { y: 2, far: 9, x: 2.5, z: 1.5 });
});
test("a level's own words win over the shared ones, and only glove levels get them", () => {
  const shared = { glove: { lines: { a: "1", b: "2" }, gathering: {} } };
  assert.deepEqual(expandLevel(small({ glove: true, lines: { b: "mine" } }), shared).lines, { a: "1", b: "mine" });
  assert.equal(expandLevel(small(), shared).lines, undefined);
});
test("mistakes say what's wrong and where", () => {
  assert.throws(() => expandLevel(small({ people: [{ who: "mina", at: "stol" }] })), /t: there's no spot called "stol".*stool/);
  assert.throws(() => expandLevel(small({ heights: {} })), /row 0, column 0.*needs a height/);
  assert.throws(() => expandLevel(small({ scenes: [{ id: "t.a", when: "arrive", camera: { shot: "wide" }, lines: [] }] })), /no shot called "wide"/);
  assert.throws(() => expandLevel(small({ spots: { stool: [1, 1] } })), /both drawn and listed/);
});
test("a new draft can be finished, and the map finds ground nobody can reach", () => {
  const l = expandLevel(JSON.parse(starter("draft_place")), written("shared"));
  assert.deepEqual(review(l).errors, []); assert.equal(plan(l).lost.length, 0);
  l.ground[1] = "#......~~....#.#"; l.ground[2] = "#.P..::~~..M..##"; l.height[1] = "6444444444444646"; l.height[2] = "6444444444444466";
  assert.equal(plan(l).lost.length, 1); assert.match(plan(l).text, /1 cells nobody can reach/);
  const cellar = plan(read("levels/kiln"), 1); assert.equal(cellar.lost.length, 0); assert.ok(cellar.extra.length > 0); // the dark bunk room
});
test("playing a draft adds a room for it, and leaves the game's own files alone", async () => {
  const server = await play(fileURLToPath(new URL("../data/levels/bell_yard.json", import.meta.url)), 0), base = server.url.split("?")[0];
  try {
    const setup = await (await fetch(`${base}data/game.json`)).json(); assert.equal(setup.test_rooms[0].source, "bell_yard"); assert.equal(read("game").test_rooms.some((r) => r.level === "draft"), false);
    assert.equal((await (await fetch(`${base}data/levels/bell_yard.json`)).json()).id, "bell_yard");
  } finally { server.close(); }
});
