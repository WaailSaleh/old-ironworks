// The ironworks for a player with nine powers, and coming home from it.
import { seeds } from "./seeds.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { createGame, parseLevel, checkLevel, solveLevel, readSave } from "../src/rules.js";
import { newJourney, keepPlace, openPlace, showPlaces } from "../src/journey.js";
import { playThrough } from "./player.mjs";
import { read } from "./data.mjs";

const metrics = read("metrics"), works = read("levels/iron_01"), material = read(`materials/${works.material}`), oasis = read("levels/oasis"), sand = read(`materials/${oasis.material}`), map = read("map"), SIX = works.brings, DT = 1 / 60;
const carried = (more = {}) => ({ unlocked: SIX, learned: [], selected: SIX[0], uses: {}, seen: [], people: "xinguo", ...more }), random = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const atWorks = (more) => createGame({ levelData: works, material, metrics, carried: carried(more) }), put = (g, x, z) => Object.assign(g.state.player, { x, z, ground: g.top(g.cellAt(x, z)), firm: { x, z } }), go = (g, seconds, move = { x: 0, z: 0 }) => { const out = []; for (let t = 0; t < seconds; t += DT) { g.step(DT, move); out.push(...g.takeEvents()); } return out; };
const SMITH = oasis.scenes.filter((s) => !["oasis.home", "oasis.fire"].includes(s.id)).map((s) => s.id);
const atHome = (done = [works.id], seen = SMITH) => { const g = createGame({ levelData: oasis, material: sand, metrics, carried: carried({ seen, done }) }); return Object.assign(put(g, oasis.back_at[0], oasis.back_at[1] + 1.5), {}), g; };

test("the ironworks needs all three of its powers, with the other six or without them", () => {
  for (const brings of [SIX, []]) { const level = parseLevel({ ...works, brings }, material), c = checkLevel(level, metrics); assert.ok(c.ok, JSON.stringify(c)); for (const p of ["block", "shape", "break"]) assert.equal(solveLevel(level, metrics, p, true).exit, false, p); }
  assert.deepEqual(checkLevel(parseLevel({ ...works, roofs: [] }, material), metrics).skippable, ["block"], "the pipes are what stops a burst from skipping the ledge");
});
test("nobody gets up the ledge without Block, however they mash", () => {
  for (const seed of seeds((Number(process.env.SEEDS) || 300))) {
    const rnd = random(seed * 7919), g = atWorks(), p = put(g, 1.5 + rnd() * 6, 3.4 + rnd() * 5), dir = { x: 1, z: 0 }; if (g.solid(g.cellAt(p.x, p.z))) continue;
    for (let k = 0; k < 700; k++) { if (rnd() < 0.05) Object.assign(dir, rnd() < 0.7 ? { x: 1, z: rnd() - 0.5 } : { x: rnd() - 0.5, z: rnd() - 0.5 }); if (rnd() < 0.08) g.usePower(p.air ? "drift" : SIX[Math.floor(rnd() * SIX.length)], { x: p.x + dir.x * 2, z: p.z + dir.z * 2 }); g.step(DT, { ...dir, jump: rnd() < 0.6 }); g.takeEvents(); assert.ok(p.ground < 1, `seed ${seed}: up at ${p.x}, ${p.z}`); }
  }
});
test("under the pipes a burst says why it won't work, a jump is cut short, and a block still gets you up", () => {
  const g = atWorks(), p = put(g, 7.5, 5.5); assert.equal(g.usePower("burst", { x: 8.5, z: 5.5 }).why, "roof"); assert.ok(read("powers").burst.fails.roof); assert.equal(g.ready("burst"), false, "and its button stays dim");
  put(g, 4.5, 5.5); go(g, 1); assert.equal(g.usePower("burst", { x: 4.5, z: 4.5 }).ok, true, "in the open it's fine");
  const run = playThrough(atWorks(), { missFirst: 1 }); assert.equal(run.won, true, run.why); assert.ok(p);
});
test("swinging a sword under water does half as much, unless you have a bubble of air", () => {
  const room = read("levels/element_room"), hurt = (bubble, swim) => { const g = createGame({ levelData: { ...works, enemy_armour: false }, material, metrics }), e = g.state.enemies[0], p = put(g, e.x - 1, e.z), was = e.hp; Object.assign(p, { swim, bubble }); g.swing({ x: e.x, z: e.z }); return was - e.hp; };
  assert.ok(room); assert.equal(hurt(0, false), metrics.sword.damage); assert.equal(hurt(5, true), metrics.sword.damage); assert.equal(hurt(0, true), metrics.sword.damage * metrics.sword.no_air); assert.equal(metrics.sword.no_air, 0.5);
});
test("the smith only talks about the gate once it's open, and then you can sit by the fire", () => {
  const early = atHome([]); put(early, 21, 7); go(early, 2); put(early, 18.5, 9.5); go(early, 2); assert.equal(early.state.talk, null); assert.ok(!early.state.seen.includes("oasis.home"));
  const g = atHome(); assert.match(g.goal(), /smith/i); put(g, 18.5, 9.5); go(g, 1); assert.equal(g.state.talk, null, "not by the fire yet"); put(g, 21, 7); go(g, 1); assert.equal(g.state.talk.scene.id, "oasis.home"); for (const _ of g.state.talk.scene.lines) g.talkOn(); assert.match(g.goal(), /fire/i);
  put(g, 18.5, 9.5); go(g, 1); assert.equal(g.state.talk.scene.id, "oasis.fire"); g.talkOn(); assert.equal(g.storyEnds(), true); assert.equal(g.state.mode, "play");
  const reopened = () => createGame({ levelData: oasis, material: sand, metrics, save: readSave(JSON.stringify(g.toSave()), oasis.id), carried: carried({ done: [works.id] }) }); assert.equal(reopened().storyEnds(), true, "leaving before you've read it doesn't lose it"); g.storyRead(); assert.equal(g.storyEnds(), false); assert.doesNotMatch(g.goal(), /trail/, "no sending you back to where you have been");
  const again = reopened(); assert.ok(!go(again, 3).some((e) => e.type === "talk")); assert.equal(again.storyEnds(), false, "it doesn't happen twice");
});
test("from the ironworks you walk straight home, with everything you have", () => {
  const place = map.places.find((p) => p.level === works.id); assert.equal(map.places.find((p) => p.id === place.leads_to).level, oasis.id);
  let trip = { ...newJourney(map.start), carried: carried({ seen: SMITH }), people: "xinguo", places: { [oasis.id]: { done: true } } }; const g = createGame({ levelData: works, material, metrics, ...openPlace(trip, works.id) }), run = playThrough(g); assert.equal(run.won, true, run.why);
  trip = keepPlace(trip, g.toSave(), map); const to = openPlace(trip, oasis.id); assert.deepEqual(to.carried.done.sort(), [works.id, oasis.id].sort()); assert.equal(to.carried.unlocked.length, 9); assert.equal(to.carried.people, "xinguo");
});
test("a save from before there was an oasis can always get back to it, and the smith doesn't send you where you've been", () => {
  const old = { ...newJourney(map.start), here: "ironworks", known: ["lake", "ironworks"], places: { [works.id]: { done: true } } }; assert.ok(showPlaces(old, map).known.includes("oasis"));
  const g = atHome([works.id], SMITH.filter((id) => id !== "oasis.smith")); put(g, 21, 7); go(g, 1); assert.equal(g.state.talk.scene.id, "oasis.home"); while (g.state.talk) g.talkOn(); go(g, 2); assert.equal(g.state.talk, null); assert.equal(g.closed(), false, "and the trail is open");
});
test("a block saved under the pipes from before they were there is dropped, so you can walk", () => {
  const g = atWorks(), cell = g.cellAt(8.5, 5.5), save = g.toSave(); save.blocks = [cell.i]; Object.assign(save.player, { x: 8.5, z: 5.5 }); const back = createGame({ levelData: works, material, metrics, save, carried: carried() }); assert.equal(back.state.blocks.length, 0); go(back, 1, { x: 1, z: 0 }); assert.ok(back.state.player.x > 10);
});

test("the bell yard opens at the fire and checks the smith, rope, pump and promise in order", () => {
  const story = read("levels/bell_yard"), trip = newJourney(map.start);
  assert.equal(showPlaces(trip, map).known.includes("yard"), false);
  trip.carried.seen.push("oasis.fire");
  assert.equal(showPlaces(trip, map).known.includes("yard"), true);
  assert.equal(checkLevel(parseLevel(story), metrics).ok, true);
  const g = createGame({ levelData: story, metrics, carried: { ...trip.carried, inventory: { silicon: 20 } } });
  assert.equal(g.swapHand(), false);
  const walk = (x,z) => {
    const p = g.state.player;
    for (let i = 0; i < 440 && g.state.mode === "play"; i++) {
      const dx=x-p.x, dz=z-p.z, d=Math.hypot(dx,dz);
      if (d < .08) break;
      g.step(DT,{ x: dx/d, z: dz/d });
    }
  };
  const speak = (id) => {
    assert.equal(g.state.talk?.scene.id, "bell_yard." + id);
    while (g.state.talk) assert.ok(g.talkOn(g.lineNow().choices ? 0 : null));
  };
  walk(4.5,6.5); speak("gift"); assert.ok(g.swapHand());
  walk(6.5,6.5); assert.equal(g.gather(g.patchAt(),"iron"),0);
  walk(7,10.5); walk(13.5,10.5); walk(24.5,6.5); // a full bag can always go round the end
  assert.equal(g.state.talk,null); assert.ok(g.closed());
  walk(14.6,5.5); speak("mina"); walk(17.8,5.5); speak("rope");
  assert.deepEqual(g.takeEvents().filter(e=>e.type==="cue").map(e=>e.name),["littleBell","woodKnock"]);
  walk(24.5,5.5); speak("pump"); assert.ok(g.closed());
  walk(14.6,5.5); speak("promise"); assert.equal(g.closed(),false);
  walk(29.5,6.5); assert.equal(g.state.mode,"won"); assert.equal(g.state.stats.falls,0);
  assert.deepEqual(g.state.inventory,{ silicon:20 });
});
