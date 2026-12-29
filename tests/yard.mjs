// Play the new story directly and from an older save at the fire.
import assert from "node:assert/strict";
import { openGame } from "../tools/browser.mjs";

for (const [width, height, phone, campaign] of [[390,780,true,false],[568,320,true,true],[1280,720,false,false]]) {
  const { page, load, tick, close, problems } = await openGame({ width, height, phone, level: campaign ? null : "bell_trial", dist: process.argv.includes("--dist") });
  const tap = async (s) => { if (s.startsWith('.talk')) await page.waitForTimeout(550); const b = page.locator(s); await (phone ? b.tap() : b.click()); await tick(4, true); };
  const walk = async (x, z, scene) => {
    const reached = await page.evaluate(([x,z]) => {
      const g = window.game, s = g.state, p = s.player;
      for (let i = 0; i < 350 && s.mode === "play"; i++) {
        const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
        if (d < .08) break;
        g.step(1 / 60, { x: dx / d, z: dz / d });
      }
      return s.talk?.scene.id ?? s.mode;
    }, [x,z]);
    assert.equal(reached, scene); await tick(20, true);
  };
  const finishTalk = async () => {
    for (let i = 0; i < 8 && await page.evaluate(() => !!window.game.state.talk); i++) {
      await tap(".talk:not([hidden]) button");
    }
    assert.equal(await page.evaluate(() => window.game.state.mode), "play");
  };
  try {
    if (campaign) await page.addInitScript(() => {
      if (!localStorage.getItem("save/game")) localStorage.setItem("save/game", JSON.stringify({
        schema_version: 3, here: "oasis", known: ["lake","oasis","ironworks"],
        carried: { unlocked: ["bubble","stream","drift","root","dash","burst","block","shape","break"], seen: ["oasis.reveal","oasis.smith","oasis.fire","oasis.fire.read"] },
        places: { iron_01: { done: true } }
      }));
    });
    await load(); await tap("#play");
    if (campaign) {
      await tap('.map-screen [data-place="yard"]'); await tap(".map-screen .main");
      await page.waitForFunction(() => window.game?.level.id === "bell_yard" && document.querySelector(".map-screen").hidden);
      await page.evaluate(() => window.game.pause()); await tick(10);
    }
    assert.ok(await page.locator(".swap").isHidden());
    await walk(4.5, 6.5, "bell_yard.gift"); await finishTalk();
    assert.ok(await page.locator(".swap").isVisible());
    await walk(6.5, 6.5, "play"); await tap(".swap"); await tap(".swing"); await tap(".yield:nth-child(2)"); await tap(".gather-actions .main");
    await tick(30); const count = campaign ? 2 : 1;
    assert.equal(await page.evaluate(() => window.game.state.inventory.iron), count);
    await walk(8.4, 6.5, "play"); await tick(45, true); // let the automatic power row finish moving before tapping it
    if (campaign && !await page.locator(".slot[data-power=shape]").isVisible()) {
      await tap(".all"); await tap(".sheet .cell[data-power=shape]"); await tap(".all"); await tick(35);
    }
    await tap(".slot[data-power=shape]"); if (!phone) await page.keyboard.press("KeyF");
    await tick(45); await walk(14.6, 6.5, "bell_yard.mina");
    await tap(".talk button");
    if (!campaign) {
      await load(); await tap("#play"); await tick(10);
      assert.equal(await page.evaluate(() => window.game.state.talk.line), 1);
    }
    await finishTalk(); await walk(17.8, 5.5, "bell_yard.rope");
    assert.equal(await page.evaluate(() => window.game.closed()), true);
    await finishTalk(); await walk(24.5, 5.6, "bell_yard.pump"); await finishTalk();
    await walk(14.6, 5.9, "bell_yard.promise"); await finishTalk();
    assert.equal(await page.evaluate(() => window.game.closed()), false);
    await walk(29.5, 6.5, "won");
    const save = await page.evaluate(() => JSON.parse(localStorage.getItem("save/game")));
    if (campaign) { assert.ok(save.places.bell_yard.done); assert.equal(save.carried.inventory.iron, count); }
    else assert.equal(save, null);
    assert.deepEqual(problems, []); console.log("PASSED: bell yard", width, height);
  } finally { await close(); }
}
