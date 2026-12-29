// Walk all three buildings without shortcuts. Carry the actual saves between visits.
import assert from "node:assert/strict";
import test from "node:test";
import * as rules from "../src/rules.js";
import * as floors from "../src/storeys.js";
import { showPlaces, newJourney, readJourney, openPlace, keepPlace } from "../src/journey.js";
import { read } from "./data.mjs";
import { tour, ROUTES } from "./same-runs.mjs";

const map = read("map"), setup = read("game"), metrics = read("metrics"), yard = read("levels/bell_yard");
const before = ["gift", "mina", "rope", "pump", "promise"].map(s => "bell_yard." + s);
const start = () => {
  const trip = newJourney(map.start);
  trip.carried.seen = [...before];
  trip.carried.unlocked = read("levels/mine").brings;
  trip.carried.inventory = { iron: metrics.carry };
  // Simulate a save from before the mine was on the map.
  trip.known.push("yard", "winding", "kiln");
  const g = yardGame(trip);
  g.state.mode = "won";
  const old = keepPlace(trip, g.toSave());
  return showPlaces(readJourney(JSON.stringify(old), map.start, map.places.map(p => p.id)), map);
};
const yardGame = trip => rules.createGame({ levelData: yard, materials: setup.materials, metrics, ...openPlace(trip, yard.id) });
function visit(g, x = 14.6) {
  Object.assign(g.state.player, { x, z: 5.5 });
  const lines = [];
  for (let i = 0; i < 50; i++) {
    g.step(1/60);
    while (g.state.talk) {
      lines.push([g.state.talk.scene.id.slice(10), g.lineNow().text]);
      assert.ok(g.talkOn(g.lineNow().choices ? 0 : null));
    }
  }
  return lines;
}
const choices = ["winding_house", "kiln", "mine"];
const replies = ["", "turn", "star", "both", "housing", "housingDrum", "housingFilter", "allThree"];
for (const first of choices) for (const second of choices.filter(x => x !== first)) {
  const order = [first, second, choices.find(x => x !== first && x !== second)];
  test("journey with a full bag: " + order.join(", "), () => {
    let trip = start(), parts = 0;
    for (const id of order) {
      const place = map.places.find(p => p.level === id);
      assert.ok(trip.known.includes(place.id));
      trip.here = place.id;
      const { carried } = openPlace(trip, id);
      const finish = (g, last) => {
        assert.equal(g.state.mode, "won", id);
        assert.equal(g.state.stats.falls, 0);
        const source = read("levels/" + id);
        const level = floors.storey(source, { floor: g.level.building.floor }, null, id);
        const snapshot = floors.departure(source, level, last, g.toSave(), true);
        if (id === "mine") {
          assert.equal(snapshot.floor, 0);
          assert.deepEqual(snapshot.checkpoint, { x: 3.5, z: 17.5 });
          assert.equal(snapshot.rooms[1].mark, null);
          assert.ok(snapshot.rooms[1].enemies[0].alive);
          assert.ok(snapshot.rooms[0].broken.length && snapshot.rooms[1].broken.length);
          assert.ok(snapshot.seen.includes("mine.housing"));
        }
        trip = keepPlace(trip, snapshot, map);
      };
      const run = tour({ ...rules, ...floors, data: read }, () => 0.37, x => x, { source: id, level: id, carried },
        { touch: first === "mine", route: ROUTES[id], finish });
      for (const g of run) g.takeEvents();
      parts |= 1 << choices.indexOf(id);
      assert.ok(trip.places[id].done);
      assert.equal(trip.carried.inventory.iron, metrics.carry);
      const g = yardGame(trip), speech = visit(g);
      assert.deepEqual(speech.map(([scene]) => scene), [...(id === "mine" ? ["case", "case"] : []), ...(parts === 1 ? ["turn"] : []), replies[parts]]);
      if (parts === 1) {
        assert.match(speech[0][1], /wheel/);
        assert.match(speech[1][1], /filter/);
      }
      if (id === "mine") assert.equal(speech[0][0], "case");
      assert.equal(visit(g).length, 0);
      trip = keepPlace(trip, g.toSave(), map);
      assert.ok(trip.places.bell_yard.done);
      trip = readJourney(JSON.stringify(trip), map.start, map.places.map(p => p.id));
    }
    assert.equal(new Set(trip.carried.unlocked).size, 18);
    assert.equal(trip.carried.seen.filter(s => s === "mine.housing").length, 1);
  });
}

test("loose parts, a dry cup and the smith's second conversation", () => {
  const trip = start();
  trip.carried.seen.push("kiln.take", "winding_house.handover", "mine.housing", "kiln.bunk");
  const g = yardGame(trip);
  assert.deepEqual(visit(g, 4.5).map(([id]) => id), ["seal"]);
  const sameSpot = yardGame(keepPlace(trip, g.toSave()));
  assert.deepEqual(visit(sameSpot, 4.5), []);
  const mina = visit(g);
  assert.deepEqual(mina.map(([id]) => id), ["case", "case", "drumLoose", "filterLoose"]);
  assert.deepEqual(visit(g, 4.5).map(([id]) => id), ["print", "print"]);
  const partial = start();
  partial.carried.seen.push("kiln.fit", "kiln.take");
  assert.match(visit(yardGame(partial))[0][1], /filter.*spare drum/i);
  partial.carried.seen.push("winding_house.return");
  const both = visit(yardGame(partial))[0][1];
  assert.match(both, /dark/);
  assert.doesNotMatch(both, /cup|star/);
});
