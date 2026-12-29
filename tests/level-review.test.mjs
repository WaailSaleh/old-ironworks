import test from "node:test";
import assert from "node:assert/strict";
import { read, list } from "./data.mjs";
import { review } from "../tools/level-review.mjs";

for (const id of list("levels")) {
  const source = read("levels/" + id);
  if (!source.upper) {
    test(id + " passes the draft review", () => assert.deepEqual(review(source).errors, []));
    continue;
  }
  test(id + " has safe landings, return trips and unique saves", () => {
    const result = review(source);
    assert.deepEqual(result.errors, []);
    assert.equal(result.summary.length, source.upper.length + 1);
  });
}

test("a desk review catches a lost floor, unsafe landings and shared save keys", () => {
  const house = read("levels/winding_house"), setup = read("game");
  house.lifts[0].land = [0.5, 0.5];
  house.upper[0].lifts[0].land = [-1, 0];
  house.upper[0].lifts.pop();
  setup.test_rooms[0].shortcuts[0].level = setup.test_rooms[0].level;
  setup.test_rooms[0].shortcuts[1].floor = 99;
  house.upper[0].scenes[0].id = house.scenes[0].id;
  const issues = review(house, setup).errors.join("\n");
  for (const expected of ["unsafe landing", "landing outside", "no lift path", "missing return", "shared save key", "no such floor", "repeated scene"])
    assert.ok(issues.includes(expected), issues);
});

test("a single room needs no registration or floor data", () => {
  const room = read("levels/carbon_room");
  room.id = "draft";
  assert.deepEqual(review(room).errors, []);
  room.ground[2] += ".";
  assert.match(review(room).errors[0], /row 2 is the wrong width/);
});

test("a forward lift gates victory and a return lift cannot hide a second stop", () => {
  const house = read("levels/winding_house"), [hall, roof] = house.upper;
  house.lifts[0].up = false;
  roof.lifts[0].up = true;
  hall.lifts[1].by = hall.lifts[0].by;
  hall.lifts[1].land = hall.lifts[0].land;
  const errors = review(house).errors;
  assert.equal(errors.filter(e => e.includes("wrong lift direction")).length, 2);
  assert.ok(errors.some(e => e.includes("landing masked")));
});

test("the draft review rejects ambiguous starts and a collision with the legacy save", () => {
  const room = read("levels/carbon_room"), setup = read("game");
  room.ground[1] = room.ground[1].replace(".", "P");
  setup.test_rooms[0].level = setup.old_level;
  const issues = review(room, setup).errors.join("\n");
  assert.match(issues, /exactly one player/);
  assert.match(issues, /shared save key/);
});

test("a new glove room needs hand labels before the HUD opens", () => {
  const room = read("levels/carbon_room");
  room.glove = true;
  assert.match(review(room).errors.join("\n"), /missing hand controls.*swap/);
  room.gathering = read("levels/glove_room").gathering;
  assert.deepEqual(review(room).errors, []);
});

test("the kiln plan rejects a misleading lava edge, untethered find, missing lesson or misplaced foe", () => {
  const source = read("levels/kiln"), [floor] = source.upper;
  source.props.find(p => p.kind==="lava").x++;
  source.marked_lessons.push("typo");
  floor.pitcher.zone = [1,1,4,4];
  delete floor.scenes.find(s=>s.id==="kiln.shelter").pin;
  const problems = review(source).errors.join(" ");
  for (const text of ["lava covers","marked lesson missing","pitcher outside","invalid discovery pin"]) {
    assert.ok(problems.includes(text),problems);
  }
});
