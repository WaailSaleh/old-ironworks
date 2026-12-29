// Exercise the actual controls and the test room's separate save, including a reload mid-patch.
import assert from "node:assert/strict";
import { openGame } from "../tools/browser.mjs";

for (const [width, height, phone] of [[390, 780, true], [568, 320, true], [1280, 720, false]]) {
  const { page, load, close, tick, problems } = await openGame({ width, height, phone, level: "glove_room", dist: process.argv.includes("--dist") });
  const tap = async (s) => { const b = page.locator(s); await (phone ? b.tap() : b.click()); await tick(3); };
  const begin = async () => { await load(); await tap("#play"); await tick(12, true); };
  const swap = async () => { if (phone) await tap(".swap"); else await page.keyboard.press("KeyX"); };
  const hand = async () => { if (phone) await tap(".swing"); else await page.keyboard.press("KeyV"); };
  const bag = () => page.evaluate(() => window.game.state.inventory);
  const place = async (x, z) => {
    await page.evaluate(([x,z]) => {
      const g = window.game; Object.assign(g.state.player, { x, z, ground: g.top(g.cellAt(x, z)), firm: { x, z } });
    }, [x,z]); await tick(3, true);
  };
  const take = ".gather-actions .main";
  page.setDefaultTimeout(12000);
  try {
    await begin(); await swap(); await hand();
    assert.equal(await page.locator(".yield").count(), 2);
    const time = await page.evaluate(() => window.game.state.stats.time);
    await tick(60); assert.equal(await page.evaluate(() => window.game.state.stats.time), time);
    await tap(".yield:first-child"); await tap(".gather-actions button:first-child"); assert.deepEqual(await bag(), {});
    await hand(); await tap(".yield:first-child");
    if (phone && width < height) {
      // Chromium cannot resize its window while the game is in fullscreen.
      await page.evaluate(async () => { if (document.fullscreenElement) await document.exitFullscreen(); });
      await page.waitForFunction(() => !document.fullscreenElement);
      for (const size of [{ width: height, height: width }, { width, height }]) {
        await page.setViewportSize(size); await tick(4, true);
        assert.match(await page.locator(take).innerText(), /Take 4 /);
        assert.ok(await page.locator(take).isEnabled());
      }
    }
    const box = await page.locator(take).boundingBox(); await tap(take);
    if (phone) await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await tick(4); assert.deepEqual(await bag(), { silicon: 4 });
    assert.equal(await page.evaluate(() => window.game.cover), null);
    await begin(); await hand(); assert.ok(await page.locator(".yield:first-child").isDisabled());
    await tap(".gather-actions button:first-child"); await place(6.5, 4.5);
    await tap(".slot[data-power=block]"); assert.match(await page.locator(".strip").innerText(), /iron/);
    await place(3.5, 4.5); await hand(); await tap(".yield:nth-child(2)"); await tap(take);
    assert.deepEqual(await bag(), { silicon: 4, iron: 1 });
    await place(6.5, 4.5); await tap(".slot[data-power=block]"); if (!phone) await page.keyboard.press("KeyF"); await tick(45);
    assert.equal(await page.evaluate(() => window.game.state.blocks.length), 1);
    await place(8.5, 4.5); await tap(".slot[data-power=shape]"); if (!phone) await page.keyboard.press("KeyF"); await tick(45);
    assert.ok(await page.evaluate(() => window.game.level.cells.some((c) => c.bridge)));
    assert.deepEqual(await bag(), { silicon: 4, iron: 1 });
    await place(14.5, 4.5); await swap(); await tick(3);
    assert.equal(await page.evaluate(() => window.game.state.swung), 0);
    const hp = await page.evaluate(() => window.game.state.enemies[0].hp);
    await hand(); await tick(3); assert.ok(await page.evaluate(() => window.game.state.enemies[0].hp) < hp);
    await place(2.5, 1.5); await swap(); await hand();
    assert.equal(await page.locator(".gather h3").innerText(), "Rusty wall");
    await tap(".gather-actions button:first-child");
    await page.evaluate(() => window.game.act.leave()); await page.waitForSelector("#play"); await tap("#play");
    await place(3.5, 4.5); await hand(); assert.ok(await page.locator(".yield:first-child").isEnabled());
    await tap(".gather-actions button:first-child");
    await page.evaluate(() => window.game.collect("silicon", 14)); await hand();
    await tap(".yield:first-child"); assert.match(await page.locator(take).innerText(), /Take 1 /); await tap(take);
    await hand(); assert.equal(await page.locator(".yield:enabled").count(), 0);
    await tap(".gather-actions button:first-child"); await place(18.5, 4.5);
    assert.equal(await page.evaluate(() => window.game.state.mode), "won");
    assert.equal(await page.evaluate(() => localStorage.getItem("save/game")), null);
    assert.deepEqual(problems, []);
    console.log("PASSED: Glove room", width, height);
  } finally { await close(); }
}
