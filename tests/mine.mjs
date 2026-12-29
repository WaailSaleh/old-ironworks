// Real phone controls, the return hoist and two independent previews.
import assert from "node:assert/strict";
import { openGame } from "../tools/browser.mjs";
import { createGame } from "../src/rules.js";
import { newJourney, keepPlace } from "../src/journey.js";
import { read } from "./data.mjs";

const shots = process.env.SHOTS ?? (process.argv[2]?.startsWith("-") ? null : process.argv[2]);
function oldTrip() {
  const map = read("map"), trip = newJourney(map.start);
  trip.known = map.places.map(p => p.id).filter(id => id !== "mine");
  trip.here = "yard";
  const g = createGame({ levelData: read("levels/bell_yard"), metrics: read("metrics"), materials: read("game").materials,
    carried: { unlocked: read("levels/mine").brings, seen: ["oasis.reveal", "bell_yard.gift", "bell_yard.mina", "bell_yard.rope", "bell_yard.pump", "bell_yard.promise"], inventory: { iron: 20 } } });
  g.state.mode = "won";
  return keepPlace(trip, g.toSave());
}

for (const [width, height] of [[390, 780], [568, 320]]) {
  const { page, load, tick, close, problems } = await openGame({ width, height, phone: true, level: "mine_story", dist: process.argv.includes("--dist") });
  page.setDefaultTimeout(15000);
  const tap = async selector => { await page.locator(selector).tap(); await tick(6, true); };
  const shot = async name => {
    if (shots) await page.screenshot({ path: shots + "/" + name + "-" + width + ".png", scale: "css" });
  };
  const walk = async (...points) => {
    await page.evaluate(points => {
      const g = window.game, p = g.state.player;
      for (const [x,z] of points) {
        for (let i = 0; i < 600 && g.state.mode === "play"; i++) {
          const d = Math.hypot(p.x - x, p.z - z);
          if (d < .065) break;
          g.step(1/60, { x: (x - p.x)/d, z: (z - p.z)/d });
        }
        if (g.state.mode === "play" && Math.hypot(p.x - x, p.z - z) > .1) throw Error("stuck walking to " + [x,z]);
      }
    }, points);
    await tick(46, true);
  };
  const study = async power => {
    await tap(".prompt");
    assert.equal(await page.evaluate(() => game.state.study?.layer.power), power);
    await page.evaluate(() => {
      const g = window.game, a = g.act;
      for (const id of ["strike","heat","look"]) a.runTest(id);
      a.startQuiz();
      while (g.state.study.phase === "quiz") { a.answer(g.state.study.question.right); a.next(); }
      a.closeStudy();
    });
    await tick(50, true);
  };
  const cast = async id => {
    const key = ".slot[data-power=" + id + "]";
    assert.ok(await page.locator(key).isVisible(), "missing power " + id);
    await tap(key); await tick(60, true);
  };
  const floor = async n => {
    await page.waitForFunction(i => game.level.building.floor === i && game.cover === null, n);
    await page.evaluate(() => game.pause()); await tick(18, true);
  };
  try {
    await page.addInitScript(() => { try { localStorage.setItem("sound", "off"); } catch {} });
    if (width === 568) await page.emulateMedia({ reducedMotion: "reduce" });
    await load(); await tap("#play");
    assert.equal(await page.evaluate(() => game.state.unlocked.length), 9);
    await page.evaluate(() => game.act.skip()); await tick(40,true);
    await shot("bench");
    await walk([7.5,17.5]); await study("lamp"); await walk([9.5,17.5]); await cast("lamp");
    assert.ok(await page.evaluate(() => game.state.lit));
    await walk([9.5,20.5],[15.5,20.5]); await shot("studs");
    await walk([17.5,20.5],[17.5,14.5],[24.5,14.5],[24.5,17.5],[26.5,17.5]); await study("transfer");
    await walk([28.5,17.5]); await cast("transfer"); await shot("gate"); await cast("transfer"); await walk([35.5,17.5]);
    const files = "**/data/**/*.json";
    await page.route(files, route => route.fulfill({ status: 404, body: "Build replaced" }));
    await tap(".prompt"); await floor(1); await tap(".prompt"); await floor(0); await tap(".prompt"); await floor(1);
    await page.unroute(files);
    await walk([6.5,7.5]); await study("pebble");
    await walk([10.5,7.5]);
    await page.evaluate(() => {
      const g = window.game;
      for (let i=0; i<180 && g.state.enemies[0].phase !== "lock"; i++) g.advance(1/60, false);
    });
    await tick(4,true);
    assert.deepEqual(await page.evaluate(() => { const e=game.state.enemies[0]; return [e.phase,e.demo]; }), ["lock",true]);
    await shot("locked");
    await tick(65,true);
    assert.ok(await page.evaluate(() => game.state.enemies[0].wet.length > 0)); await shot("splash");
    await walk([10.5,12.5],[21.5,12.5],[21.5,6.5]); await shot("wall"); await cast("pebble");
    await walk([21.5,7.5],[30.5,7.5]); await cast("transfer"); await shot("ice"); await cast("transfer");
    await walk([34.5,7.5]); await shot("sling");
    assert.equal(await page.evaluate(() => game.state.talk?.scene.id), "mine.housing");
    await load(); await tap("#play");
    await page.waitForTimeout(550); // the talk panel ignores taps for its first half-second
    await page.locator(".talk .choices button").tap(); await tick(42,true);
    await walk([36.5,7.5]); await shot("hoist");
    assert.equal(await page.evaluate(() => game.state.mode), "won");
    // The scripted walk takes less real time than a player needs to reach the hoist.
    // The two buttons share a thumb position, protected against double taps for 450 ms.
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("save/mine_story")));
    assert.deepEqual([saved.done, saved.floor, saved.player.x, saved.player.z], [true, 0, 3.5, 17.5]);
    await page.waitForTimeout(500);
    await page.getByRole("button", {name:"Ride to the entrance"}).tap(); await floor(0);
    assert.deepEqual(await page.evaluate(() => [game.state.player.x, game.state.player.z, game.state.done]), [3.5,17.5,true]);
    await load(); await tap("#play"); await floor(0);
    const story = await page.evaluate(() => JSON.parse(localStorage.getItem("save/mine_story")));
    assert.equal(story.unlocked.length,12); assert.equal(story.seen.filter(id => id === "mine.housing").length,1);
    const trial = new URL(page.url()); trial.searchParams.set("level","mine_trial");
    await page.goto(trial.href); await page.waitForFunction(() => window.game); await page.evaluate(() => game.pause());
    await tap("#play"); await page.evaluate(() => { game.act.skip(); window.dispatchEvent(new Event("pagehide")); }); await tick(40,true);
    await tap(".all"); assert.equal(await page.locator(".sheet .cell").count(),18); await tap(".all");
    assert.deepEqual(await page.evaluate(() => ["game","mine_story","mine_trial"].map(k => JSON.parse(localStorage.getItem("save/"+k))?.unlocked.length ?? 0)),[0,12,18]);
    // An older, finished yard gains a seventh pin. The story and practice saves must stay separate.
    await page.evaluate(trip => localStorage.setItem("save/game", JSON.stringify(trip)), oldTrip());
    await page.goto(new URL("/", trial).href);
    await page.waitForFunction(() => window.game); await page.evaluate(() => game.pause());
    await tap("#play");
    await page.locator('.map-screen [data-place="mine"]').tap();
    const pins = page.locator(".map-screen .pin");
    assert.equal(await pins.count(), 7);
    assert.ok(await pins.evaluateAll(nodes => {
      const rects = nodes.map(el => el.getBoundingClientRect());
      return rects.every((a,i) => rects.slice(i+1).every(b => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top));
    }));
    await shot("map");
    await page.locator(".map-screen .main").tap();
    await page.waitForFunction(() => window.game?.level.id === "mine");
    await floor(0);
    assert.equal(await page.evaluate(() => game.state.inventory.iron), 20);
    assert.equal(await page.evaluate(() => game.state.unlocked.length), 9);
    assert.equal(await page.evaluate(() => game.state.seen.includes("mine.housing")), false);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("save/mine_story")).done), true);
    assert.deepEqual(problems,[]);
    console.log("PASSED: mine, both rides, hoist, separate saves, muted", width, height);
  } catch (error) {
    await shot("failed");
    console.error(problems,await page.evaluate(() => window.game && [game.state.mode, game.cover, game.level.building?.floor, game.state.player.x, game.state.player.z, game.state.talk?.scene.id, game.row(), game.goal()]));
    throw error;
  } finally { await close(); }
}
