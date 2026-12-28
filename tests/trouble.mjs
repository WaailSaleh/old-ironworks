// The things a real player does by accident, with real taps and keys: double taps, tapping into a talk, damaged saves, full storage and a second tab.
// Usage: node tests/trouble.mjs
import { openGame } from "../tools/browser.mjs";

let wrong = 0; const check = (name, ok, more = "") => { if (!ok) wrong++; console.log(`  ${ok ? "ok" : "WRONG"}: ${name}${ok ? "" : ` ${more}`}`); };
const phone = { width: 390, height: 780, phone: true }, state = (page) => page.evaluate(() => { const g = window.game, s = g.state; return { mode: s.mode, cover: g.cover, phase: s.study?.phase, unlocked: s.unlocked.length, seen: s.seen.length, scene: s.talk?.scene.id }; });
const twice = async (page, at, gap = 90) => { const b = await page.locator(at).first().boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2; await page.touchscreen.tap(x, y); await page.waitForTimeout(gap); await page.touchscreen.tap(x, y); };
const run = (page) => page.evaluate(() => { window.clockwork ??= setInterval(() => window.game.advance(1 / 60, false), 16); }); // openGame stops the clock, and these need it running
const enter = async (page) => { await page.locator("#play").tap(); await page.locator(".map-screen .main").tap(); await page.waitForFunction(() => !window.game.paused); await run(page); };
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("save/game")));
const finish = async ({ page, problems, close }, name) => { check(`${name}: no errors`, !problems.length, problems.join(" | ")); await close(); };

// Ask on the title tap only. A declined request must still let the player in.
for (const [name, options, want] of [["map", phone, 1], ["room", { ...phone, level: "power_room" }, 1], ["desktop", {}, 0]]) {
  const g = await openGame(options), { page } = g;
  await page.addInitScript(() => {
    window.asks = [];
    Object.defineProperty(document, "fullscreenEnabled", { value: true });
    Element.prototype.requestFullscreen = (opts) => { window.asks.push(opts.navigationUI); return Promise.reject(new Error("declined")); };
  });
  await g.load();
  check(name + ": no automatic request on load", await page.evaluate(() => !window.asks.length));
  if (options.phone) await page.locator("#play").tap(); else await page.locator("#play").click();
  const asked = await page.evaluate(() => window.asks);
  check(name + ": fullscreen follows the phone tap", asked.length === want && asked.every((v) => v === "hide"));
  check(name + ": declining still leaves the title", await page.locator("#title").isHidden());
  await finish(g, name + " fullscreen");
}

{ // double taps in a lesson, on a new game, and on the menu
  const g = await openGame(phone), { page, load } = g; await load(); await enter(page);
  await page.evaluate(() => { const w = window.game, o = w.level.studies[0]; Object.assign(w.state.player, { x: o.x, z: o.z + 1 }); }); await page.locator(".prompt").tap(); await page.waitForTimeout(500); for (const t of ["strike", "heat", "look"]) await page.locator(`[data-test=${t}]`).tap();
  await page.waitForTimeout(500); await twice(page, ".study .main"); check("a double tap on Prove it stays in the lesson", (await state(page)).phase === "quiz");
  for (let i = 0; i < 3; i++) { await page.waitForTimeout(500); await page.locator(".options button").nth(await page.evaluate(() => window.game.state.study.question.right)).tap(); await page.waitForTimeout(500); await twice(page, ".study .main"); const s = await state(page); check(`a double tap after answer ${i + 1} stays in the lesson`, s.phase === (i < 2 ? "quiz" : "unlocked"), JSON.stringify(s)); }
  await page.waitForTimeout(500); await page.locator(".study .main").tap(); await page.locator(".help").tap(); await page.waitForTimeout(400); check("Help opens the menu and leaves it open", (await state(page)).cover === "menu");
  await page.locator(".pause button", { hasText: "Title screen" }).tap(); await twice(page, "#title button:text-is('New game')"); await page.waitForTimeout(700); check("a double tap on New game doesn't start one", (await saved(page)).carried.unlocked.length === 1);
  await finish(g, "lesson");
}
{ // walking and tapping Jump when somebody starts talking
  const g = await openGame({ ...phone, level: "speech_room" }), { page, load } = g; await load(); await page.locator("#play").tap(); await run(page); await page.waitForTimeout(700); await page.locator(".skip").tap(); await page.waitForTimeout(200);
  const b = await page.locator(".jump").boundingBox(); await page.evaluate(() => { window.game.state.player.x = 5.6; }); await page.keyboard.down("KeyD"); await page.waitForFunction(() => window.game.state.talk, null, { polling: 10 }); await page.keyboard.up("KeyD");
  for (let i = 0; i < 2; i++) { await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await page.waitForTimeout(100); } await page.keyboard.press("Enter"); check("tapping Jump as a question opens doesn't answer it", await page.evaluate(() => window.game.state.talk?.line === 0 && !!window.game.lineNow().choices));
  await page.waitForTimeout(600); await page.locator(".choices button").nth(1).tap(); check("and then an answer counts", await page.evaluate(() => window.game.state.talk?.picked[0] === 1)); await finish(g, "talk");
}
for (const [name, size] of [["upright", phone], ["sideways", { ...phone, width: 800, height: 360 }]]) { // a double tap on a button that closes its panel, a waiting tap, and an old save
  const g = await openGame(size), { page, load } = g; await load(); await enter(page);
  await page.evaluate(() => { const w = window.game, o = w.level.studies[0]; Object.assign(w.state.player, { x: o.x, z: o.z + 1 }); }); await page.locator(".prompt").tap(); await page.waitForTimeout(500); for (const t of ["strike", "heat", "look"]) await page.locator(`[data-test=${t}]`).tap();
  await page.waitForTimeout(500); await page.locator(".study .main").tap(); for (let i = 0; i < 3; i++) { await page.waitForTimeout(500); await page.locator(".options button").nth(await page.evaluate(() => window.game.state.study.question.right)).tap(); await page.waitForTimeout(500); await page.locator(".study .main").tap(); }
  await page.waitForTimeout(500); await twice(page, ".study .main"); await page.waitForTimeout(700); check(`${name}: a double tap on Use it uses nothing`, await page.evaluate(() => window.game.state.mode === "play" && !window.game.state.stats.used?.length && !window.game.state.pockets.length));
  await page.locator(".slot:not([hidden])").first().tap(); await page.waitForFunction(() => window.game.state.mode === "talk"); await page.waitForTimeout(700); await twice(page, ".skip"); await page.waitForTimeout(500); check(`${name}: a double tap on Skip only skips`, await page.evaluate(() => window.game.state.mode === "play" && window.game.cover === null));
  await page.locator(".help").tap(); await page.waitForTimeout(300); check(`${name}: and Help still works after it`, (await state(page)).cover === "menu"); await finish(g, `closing panels, ${name}`);
}
{ // starting a place over, and a test room again
  const g = await openGame(phone), { page, load } = g; await load(); await enter(page); await page.evaluate(() => { window.game.state.player.x += 1; window.game.state.stats.time = 99; });
  await page.locator(".help").tap(); await page.waitForTimeout(500); await page.locator(".pause button", { hasText: "Start over" }).tap(); await page.waitForTimeout(700); await page.locator(".pause .row2 button, .pause button", { hasText: /Lose your progress/ }).first().tap();
  await page.waitForFunction(() => window.game.cover === null && window.game.state.stats.time < 50, null, { timeout: 5000 }).catch(() => {}); check("Start over starts the place again", await page.evaluate(() => window.game.cover === null && window.game.state.stats.time < 50)); await finish(g, "start over");
  const r = await openGame({ width: 960, height: 540, level: "movement_room" }); await r.load(); await r.page.keyboard.press("Enter"); await r.page.waitForFunction(() => !window.game.paused); await r.page.evaluate(() => { window.game.state.stats.time = 99; }); await r.page.keyboard.press("KeyR"); await r.page.waitForTimeout(700); check("R starts a test room again", await r.page.evaluate(() => window.game.state.stats.time < 50)); await finish(r, "room again");
}
{ // the closing panel: Enter works, a double tap does nothing more, and a reload brings it back until you've read it
  const g = await openGame({ ...phone, place: "oasis", carried: ["burst"] }), { page, load } = g; await load(); await page.evaluate(() => { const s = window.game.state; s.seen = window.game.level.scenes.map((o) => o.id); s.people = "none"; s.selected = "burst"; }); await enter(page); await page.waitForTimeout(400); check("the closing panel opens", (await state(page)).cover === "finale"); check("and its button has the focus", await page.evaluate(() => document.activeElement?.matches(".finale .main")));
  await page.waitForTimeout(600); await twice(page, ".finale .main"); await page.waitForTimeout(700); check("a double tap on Stay a while uses nothing", await page.evaluate(() => window.game.cover === null && !window.game.state.uses.burst)); check("it's saved as read", (await saved(page)).carried.seen.includes("oasis.fire.read")); await finish(g, "closing panel");
}
for (const [name, size] of [["upright", phone], ["desktop", { width: 1280, height: 720 }]]) { // the line after the armour comes off stays up long enough to read, and the fire's lines still come
  const g = await openGame({ ...size, level: "power_room" }), { page, load } = g; await load(); const seen = await page.evaluate(() => {
    const w = window.game, s = w.state, p = s.player, e = s.enemies[0], { strip, swell, steer } = w.level.lines, up = { strip: 0, swell: 0, steer: 0, warned: 0 }; let lit = false; w.begin(); Object.assign(p, { x: e.x - 3, z: e.z, ground: 1 }); w.usePower("break", e);
    for (let i = 0; i < 1200; i++) { p.hearts = 4; p.hurt = 1; w.advance(1 / 60, false); const now = document.querySelector(".strip").textContent; lit ||= !!e.fire || e.gas.some((g) => g.burn > 0); if (!lit && /fuel gas/.test(now)) up.warned += 1 / 60; for (const [k, t] of Object.entries({ strip, swell, steer })) if (now === t) up[k] += 1 / 60; } return up;
  });
  console.log(`  ${name}: the line after stripping is up for ${seen.strip.toFixed(1)} s`); check(`${name}: the line after stripping can be read`, seen.strip >= 2.9, JSON.stringify(seen)); check(`${name}: you're warned of the gas well before the first of it lights`, seen.warned > 1.5, JSON.stringify(seen)); check(`${name}: and the gas and the flame are explained`, seen.swell > 1 && seen.steer > 1, JSON.stringify(seen)); await finish(g, `fight lines, ${name}`);
}
{ // a double tap between two slow frames
  const g = await openGame({ ...phone, level: "speech_room" }), { page, load } = g; await load(); await page.locator("#play").tap(); await page.evaluate(() => window.game.advance(1 / 60, false)); await page.waitForFunction(() => window.game.state.talk, null, { timeout: 100 }).catch(() => {});
  await page.evaluate(() => { for (let i = 0; i < 90 && !window.game.state.talk; i++) window.game.advance(1 / 60, false); window.game.advance(1 / 60, false); }); await page.waitForTimeout(700); const line = () => page.evaluate(() => window.game.state.talk?.line), was = await line();
  await twice(page, ".speech .main, .talk .main"); await page.waitForTimeout(200); check("a double tap on Next between slow frames moves on one line", (await line()) === was + 1, `${was} to ${await line()}`); await finish(g, "slow frames");
}
{ // damaged saves always start, and keep what they can
  const g = await openGame(phone), { page, load } = g; await load(); const level = "iron_01", base = { schema_version: 2, here: "ironworks", known: ["ironworks"], people: null, carried: { unlocked: ["block"], learned: [], selected: "block", uses: {}, seen: [] }, places: {} };
  for (const [name, save] of Object.entries({ stub: { ...base, places: { [level]: { schema_version: 2, level } } }, "not json": "{{", "unknown power": { ...base, carried: { ...base.carried, unlocked: ["block", "nope"], selected: "nope" } }, "no carried": { ...base, carried: null }, "impossible counts": { ...base, schema_version: 3, carried: { ...base.carried, inventory: { iron: -4, oxygen: 1.5, silicon: "x", nothing: 3 } } }, "too many": { ...base, schema_version: 3, carried: { ...base.carried, inventory: { iron: 1e9, silicon: 2 } } }, "a list for an inventory": { ...base, schema_version: 3, carried: { ...base.carried, inventory: [1, 2] } } })) {
    await page.addInitScript((s) => localStorage.setItem("save/game", s), typeof save === "string" ? save : JSON.stringify(save)); await load(); await enter(page); await page.waitForTimeout(150); const s = await state(page); check(`a damaged save (${name}) starts`, s.mode === "play" && s.unlocked === (["stub", "unknown power", "impossible counts", "too many", "a list for an inventory"].includes(name) ? 1 : 0), JSON.stringify(s)); if (/count|list/.test(name)) check(`and nothing is carried (${name})`, await page.evaluate(() => !Object.keys(window.game.state.inventory).length && document.querySelector(".bag").hidden)); if (name === "too many") check("and too many is cut down to the limit", (await page.evaluate(() => JSON.stringify(window.game.state.inventory))) === '{"iron":18,"silicon":2}');
  }
  await finish(g, "damaged saves");
}
{ // what you carry comes back after a reload, in the main game and in a test room
  for (const [name, more] of [["the main game", {}], ["a test room", { level: "movement_room" }]]) {
    const g = await openGame({ ...phone, ...more }), { page, load } = g, go = async () => { if (!more.level) return enter(page); await page.locator("#play").tap(); await page.waitForFunction(() => !window.game.paused); await run(page); }, bag = () => page.evaluate(() => [document.querySelector(".bag").hidden, document.querySelector(".bag").textContent, JSON.stringify(window.game.state.inventory)].join()); await load(); await go(); await page.waitForTimeout(150);
    check(`${name}: nothing shows while you carry nothing`, (await bag()) === "true,,{}", await bag()); await page.evaluate(() => { window.game.collect("iron", 3); window.game.collect("silicon", 99); window.game.act.leave(); }); await load(); await go(); await page.waitForTimeout(150);
    check(`${name}: a reload brings back what you carry`, (await bag()) === 'false,Fe3Si17,{"iron":3,"silicon":17}', await bag()); await finish(g, `carrying in ${name}`);
  }
}
{ // storage that's full
  const g = await openGame(phone), { page, load } = g; await page.addInitScript(() => { Storage.prototype.setItem = () => { throw new Error("full"); }; }); await load(); check("full storage: the title says nothing is saved", await page.locator("#unsaved").isVisible()); await enter(page); await finish(g, "full storage");
}
{ // two tabs: the older one stops saving
  const g = await openGame({ width: 960, height: 540 }), { page, load } = g; await load(); await page.keyboard.press("Enter"); await page.keyboard.press("Enter"); await page.waitForFunction(() => !window.game.paused); await page.waitForTimeout(4000);
  const other = await page.context().newPage(); await other.goto(page.url()); await other.waitForFunction(() => window.game); await other.evaluate(() => { const t = JSON.parse(localStorage.getItem("save/game")); t.carried.unlocked = ["block"]; t.carried.selected = "block"; localStorage.setItem("save/game", JSON.stringify(t)); });
  await page.waitForTimeout(300); await page.evaluate(() => { for (let i = 0; i < 300; i++) window.game.advance(1 / 60, false); }); check("an older tab doesn't overwrite a newer save", (await saved(page)).carried.unlocked.length === 1); check("and it says why", await page.locator(".fault").isVisible()); await finish(g, "two tabs");
}
console.log(wrong ? `FAILED: ${wrong} went wrong` : "PASSED"); process.exit(wrong ? 1 : 0);
