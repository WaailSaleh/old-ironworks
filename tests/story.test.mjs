// The story as one thread: every place on the map can be reached from the lake, and people know what you've done.
import test from "node:test";
import assert from "node:assert/strict";
import { createGame } from "../src/rules.js";
import { newJourney, openPlace, showPlaces } from "../src/journey.js";
import { read } from "./data.mjs";

const map = read("map"), metrics = read("metrics"), materials = read("game").materials;

test("every place on the map opens from the lake, by things that really happen in places already open", () => {
  const byId = new Map(map.places.map((p) => [p.id, p])), known = new Set(map.start.known), happens = (id) => { const l = read(`levels/${byId.get(id).level}`); return new Set([l, ...(l.upper ?? [])].flatMap((f) => (f.scenes ?? []).map((s) => s.id))); };
  for (const id of known) {
    const p = byId.get(id); for (const next of p.opens ?? []) known.add(next);
    for (const [scene, next] of Object.entries(p.opens_after ?? {})) { assert.ok(happens(id).has(scene), `${id} has no scene called ${scene}`); for (const n of next) known.add(n); }
  }
  assert.deepEqual([...known].sort(), [...byId.keys()].sort());
  assert.ok(byId.get("yard").opens.includes("kiln"));
});

test("Mina knows which trips you've made, in any order", () => {
  const before = ["bell_yard.gift", "bell_yard.mina", "bell_yard.rope", "bell_yard.pump", "bell_yard.promise"];
  const meet = (done, seen) => {
    const trip = showPlaces(newJourney(map.start), map); trip.carried.seen = [...before, ...seen]; trip.places.yard = { done: true };
    for (const id of done) trip.places[id] = { done: true };
    const g = createGame({ levelData: read("levels/bell_yard"), metrics, materials, ...openPlace(trip, "yard") });
    Object.assign(g.state.player, { x: 14.6, z: 5.9 }); for (let i = 0; i < 90 && !g.state.talk; i++) g.step(1 / 60, { x: 0, z: 0 });
    return g.state.talk && [g.state.talk.scene.id, g.lineNow().text];
  };
  assert.equal(meet([], []), null);
  assert.equal(meet(["winding"], ["winding_house.return"])[0], "bell_yard.turn");
  assert.match(meet(["kiln"], ["kiln.fit", "kiln.return"])[1], /spare drum at the winding house/);
  assert.match(meet(["winding", "kiln"], ["winding_house.return", "kiln.fit"])[1], /both here/);
});
