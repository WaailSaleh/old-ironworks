// Plays the whole game in a real browser with real key presses and mouse clicks, reloading the page partway.
// The test steps the game clock itself, so it runs the same on a machine with no graphics card.
// Usage: node tests/playthrough.mjs [folder for screenshots] [--phone upright | --phone sideways] [--second-material] [--level movement_room] [--dist]   (tools/browser.mjs explains how it finds a browser)
import { mkdirSync } from "node:fs";
import { openGame } from "../tools/browser.mjs";
import { toScreen } from "../src/turn.js";
import { read, secondMaterial } from "./data.mjs";

const phone = process.argv.includes("--phone") ? process.argv[process.argv.indexOf("--phone") + 1] : null, shots = process.argv[2]?.startsWith("--") ? null : process.argv[2]; if (shots) mkdirSync(shots, { recursive: true });
const dist = process.argv.includes("--dist"); // plays the build instead of the source
const other = process.argv.includes("--second-material") && secondMaterial(read(`levels/${read("game").first_level}`)), data = other ? { game: { schema_version: 1, first_level: other.level.id }, [`levels/${other.level.id}`]: other.level, [`materials/${other.material.id}`]: other.material } : {};
const level = process.argv.includes("--level") ? process.argv[process.argv.indexOf("--level") + 1] : null; // a level with nothing to study: jump and swim to the end
const { page, problems, load, tick, close } = await openGame({ data, dist, level, ...(phone === "upright" ? { width: 390, height: 780, phone: true } : phone === "sideways" ? { width: 800, height: 360, phone: true } : { width: 960, height: 540 }) });

const seen = [], note = async (name) => { seen.push(name); if (shots) await tick(1, true); console.log(`  ${name}`); if (shots) await page.screenshot({ path: `${shots}/${String(seen.length).padStart(2, "0")}-${name.replace(/\W+/g, "-")}.png` }); };
const open = async (label) => {
  await load();
  const button = page.locator("#play"); if ((await button.textContent()) !== label) problems.push(`the title button says "${await button.textContent()}", not "${label}"`);
  await page.evaluate(async () => { window.scripted = await import("/tests/player.mjs"); window.memo = {}; });
};
// Ask the scripted player what it wants, and where that is on the screen.
const ask = () => page.evaluate(() => {
  const g = window.game, s = g.state, want = scripted.decide(g, { memo, missFirst: 1 });
  const to = want.at ?? want.swing, at = to && g.view.screenAt(to.x, to.z);
  return { want, at, spot: [s.player.x.toFixed(1), s.player.z.toFixed(1), s.enemies[0]?.hp, s.unlocked.length, s.learned.length, s.stats.asked, s.mode].join(" "), order: g.powers, used: s.stats.used?.length ?? 0, angle: g.view.angle, mode: s.mode, selected: s.selected, unlocked: s.unlocked.length, bridge: g.level.cells.some((c) => c.bridge), gate: g.level.cells.some((c) => c.kind === "gate" && c.broken), foe: s.enemies.every((e) => !e.alive), armoured: s.enemies[0]?.armoured ?? true, air: s.player.air, swim: s.player.swim, lost: s.player.lost > 0, col: Math.floor(s.player.x), blocks: s.blocks.length, stats: s.stats };
});

let failed = null;
try {
  const held = new Set();
  // Two ways to play: a keyboard and mouse, or a thumb on the glass.
  const keys = {
    begin: () => page.keyboard.press("Enter"), study: () => page.keyboard.press("KeyE"), test: (i) => page.keyboard.press(`Digit${i + 1}`), answer: (i) => page.keyboard.press(`Digit${i + 1}`), next: () => page.keyboard.press("Enter"),
    walk: async (m) => { const want = m ? [m.x > 0.05 && "KeyD", m.x < -0.05 && "KeyA", m.z > 0.05 && "KeyS", m.z < -0.05 && "KeyW"].filter(Boolean) : []; for (const k of [...held]) if (k !== "Space" && !want.includes(k)) { held.delete(k); await page.keyboard.up(k); } for (const k of want) if (!held.has(k)) { held.add(k); await page.keyboard.down(k); } },
    jump: async (on) => { if (on === held.has("Space")) return; if (on) { held.add("Space"); await page.keyboard.down("Space"); } else { held.delete("Space"); await page.keyboard.up("Space"); } },
    use: async (power, now) => { if (now.selected !== power) await page.keyboard.press(`Digit${now.order.indexOf(power) + 1}`); if (await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.id === "view", now.at)) await page.mouse.click(now.at.x, now.at.y, { button: "right" }); else await page.keyboard.press("KeyF"); }, // if a button is in the way, use it on whatever is closest
    swing: async (now) => { if (await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.id === "view", now.at)) await page.mouse.click(now.at.x, now.at.y); else await page.keyboard.press("KeyV"); },
  };
  const cdp = phone && (await page.context().newCDPSession(page)), { height } = page.viewportSize(), rest = { x: 70, y: height - 90 }, on = new Map(); let down = false; // on: every finger touching the glass, by number
  const finger = (type, at, id = 1) => { // Chrome's touchEnd lifts the fingers it's given, and leaves the rest down
    if (type === "touchEnd") { const up = on.get(id); on.delete(id); return cdp.send("Input.dispatchTouchEvent", { type, touchPoints: on.size ? [up] : [] }); }
    on.set(id, { ...at, id }); return cdp.send("Input.dispatchTouchEvent", { type, touchPoints: [...on.values()] });
  };
  const frames = () => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))); // Chrome holds moves, and lifting one finger of two, until the next frame
  const thumb = {
    begin: () => page.locator("#play").tap(), study: () => page.locator(".prompt").tap(), test: (i) => page.locator(".tests > *").nth(i).tap(), answer: (i) => page.locator(".options button").nth(i).tap(), next: () => page.locator(".study .main").tap(),
    walk: async (m) => { if (!m) { if (down) await finger("touchEnd"); down = false; return; } if (!down) await finger("touchStart", rest); down = true; const l = Math.hypot(m.x, m.z) || 1, to = { x: rest.x + (m.x / l) * 44, y: rest.y + (m.z / l) * 44 }, was = on.get(1); if (Math.hypot(was.x - to.x, was.y - to.y) < 2) return; await finger("touchMove", to); await frames(); }, // Chrome only passes a move on with its next real frame
    jump: async (hold) => { if (hold === on.has(2)) return; if (!hold) return finger("touchEnd", null, 2); const b = await page.locator(".jump").boundingBox(); await finger("touchStart", { x: b.x + b.width / 2, y: b.y + b.height / 2 }, 2); },
    use: async (power, now) => { await thumb.walk(null); await page.locator(".slot").nth(now.order.indexOf(power)).tap(); }, // one tap picks it and uses it
    swing: async () => { await thumb.walk(null); await page.locator(".swing").tap(); },
  };
  const play = phone ? thumb : keys, jumpy = level === "movement_room", moves = level === "element_room", given = level && !jumpy; // given: a room where you have every power from the start
  // Turning the view: the player keeps thinking in north and east, so work out what to press from here.
  let quarter = 0; const walk = play.walk; play.walk = (m) => walk(m && toScreen(m, quarter));
  const turn = async () => { await play.jump(false); await play.walk(null); await tick(2); if (phone) await page.locator('.tools [aria-label="Turn the view"]').tap(); else await page.keyboard.press("KeyQ"); quarter = (quarter + 1) % 4; await tick(90); if ((await page.evaluate(() => window.game.view.quarter)) !== quarter) problems.push(`turning the view didn't reach quarter ${quarter}`); };
  const turnWhileWalking = async () => { // the other thumb taps Turn, or a finger hits Q: you should keep going the same way in the world
    const at = () => page.evaluate(() => { const p = window.game.state.player; return { x: p.x, z: p.z, q: window.game.view.quarter }; }), a = await at();
    await walk({ x: 1, z: 0 }); await tick(4); const b = await at();
    if (phone) { const r = await page.locator('.tools [aria-label="Turn the view"]').boundingBox(); await finger("touchStart", { x: r.x + r.width / 2, y: r.y + r.height / 2 }, 2); await finger("touchEnd", null, 2); await frames();
      const other = await page.evaluate(() => { const s = window.game.state; return window.game.powers.findIndex((p) => p !== s.selected && s.unlocked.includes(p)); });
      if (other >= 0) { const b = await page.locator(".slot").nth(other).boundingBox(); await finger("touchStart", { x: b.x + b.width / 2, y: b.y + b.height / 2 }, 2); await finger("touchEnd", null, 2); await frames(); if (!(await page.evaluate((i) => window.game.state.selected === window.game.powers[i], other))) problems.push("a power can't be picked while walking"); }
    } else await page.keyboard.press("KeyQ");
    await tick(4); const c = await at(); await walk(null); if (c.q !== (a.q + 1) % 4) problems.push("couldn't turn the view while walking"); quarter = c.q;
    const s = { x: b.x - a.x, z: b.z - a.z }, t = { x: c.x - b.x, z: c.z - b.z }; if ((s.x * t.x + s.z * t.z) / (Math.hypot(s.x, s.z) * Math.hypot(t.x, t.z)) < 0.99) problems.push(`turning while walking changed direction from ${JSON.stringify(s)} to ${JSON.stringify(t)}`); await tick(90);
  };
  const lookRound = async () => { // all the way round: each time, walking right has to go right on the screen, and the player has to stay in view
    for (let i = 0; i < 4; i++) {
      if (i === 2) await turnWhileWalking(); else await turn(); await note(`turned ${quarter * 90} degrees`);
      const where = () => page.evaluate(() => { const g = window.game, p = g.state.player; window.from ??= { x: p.x, z: p.z }; return [g.view.screenAt(p.x, p.z), g.view.screenAt(from.x, from.z)]; });
      await page.evaluate(() => { window.from = null; }); const [at] = await where(); if (at.x < 0 || at.y < 0 || at.x > page.viewportSize().width || at.y > page.viewportSize().height) problems.push(`the player is off the screen at quarter ${quarter}`);
      for (const [name, m, ok] of [["right", { x: 1, z: 0 }, (a, b) => a.x - b.x > 3], ["left", { x: -1, z: 0 }, (a, b) => b.x - a.x > 3]]) { await page.evaluate(() => { window.from = null; }); await where(); await walk(m); await tick(9); await walk(null); const [a, b] = await where(); if (!ok(a, b)) problems.push(`at quarter ${quarter}, walking ${name} went from ${JSON.stringify(b)} to ${JSON.stringify(a)}`); }
    }
  };
  const quickTaps = async () => { // a locked power does nothing at all, and a second tap soon after a first still counts. Puts the level back afterwards
    const cool = () => page.evaluate(() => window.game.state.cool), tap = async (i) => { const b = await page.locator(".slot").nth(i).boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); };
    await tick(60); await page.evaluate(() => { const g = window.game; window.kept = { blocks: [...g.state.blocks], cells: g.level.cells.map((c) => [c.block, c.bridge]) }; });
    const locked = await page.evaluate(() => window.game.powers.findIndex((p) => !window.game.state.unlocked.includes(p))), open = await page.evaluate(() => window.game.state.unlocked.map((p) => window.game.powers.indexOf(p)));
    await tap(locked); await tick(3); if ((await cool()) > 0) problems.push("tapping a locked power used another one");
    await tap(open[1]); await tick(6); const before = await cool(); await tap(open[0]); await tick(Math.ceil(before * 60) + 3); if (!(before > 0) || !((await cool()) > 0)) problems.push("a power tapped soon after another was lost");
    await page.evaluate(() => { const g = window.game; g.state.blocks = window.kept.blocks; g.level.cells.forEach((c, i) => { [c.block, c.bridge] = window.kept.cells[i]; }); }); await tick(60);
  };
  await open("Play"); await note("title");
  const code = await page.locator("script[src]").getAttribute("src"); if (code.startsWith("assets/") !== dist) problems.push(`this run should play the ${dist ? "build" : "source"}, but the page loaded ${code}`);
  if (jumpy) for (const word of await page.locator("#title .keys dt:visible").allInnerTexts()) if (/click|study/i.test(word)) problems.push(`the title screen explains "${word}", but there's nothing to use it on`);
  if (other) { const words = await page.locator("#title").innerText(); if (/iron(?!works)/i.test(words)) problems.push(`the title screen still talks about the first material: ${words}`); }
  if ((await page.evaluate(() => Math.round(window.game.view.tilt))) !== 30) problems.push("the camera should start at view 3");
  await play.begin();
  const began = Date.now(); let moved = began, spot = "";
  let was = {}, reloaded = false, now, jumps = 0;
  for (;;) {
    now = await ask(); const { want } = now;
    if (now.unlocked > (was.unlocked ?? 0)) await note(`unlocked ${now.unlocked}`);
    if (now.blocks && !was.blocks) await note("block raised"); if (now.bridge && !was.bridge) await note("bridge shaped"); if (!now.armoured && was.armoured) await note("armour stripped"); if (now.foe && was.foe === false) await note("enemy beaten"); if (now.gate && !was.gate) await note("gate broken");
    if (given) {
      if (now.unlocked !== (moves ? 6 : 3) || now.stats.asked || now.mode === "study") problems.push(`this room should start with every power and no questions: ${now.spot}`);
      if (moves && now.used > (was.used ?? 0)) await note(`used ${now.used}`);
      if ((moves ? now.used === 3 && !now.air : now.bridge) && !reloaded) { reloaded = true; await play.walk(null); await open("Continue"); await play.begin(); await tick(30); const back = await ask(); if (back.unlocked !== now.unlocked || (moves ? back.used !== 3 : !back.bridge)) problems.push(`reloading lost progress: ${JSON.stringify(back)}`); await turn(); await note("reloaded, continued and turned"); was = back; continue; }
    }
    if (jumpy) {
      if (now.air && !now.swim && !was.air) { jumps++; await tick(1, true); const s = await page.evaluate(() => { const { landing } = window.game.view, p = window.game.state.player; return [landing.visible, Math.hypot(landing.position.x - p.x, landing.position.z - p.z)]; }); if (!s[0] || s[1] > 0.001) problems.push(`no landing shadow under the player: ${s}`); if (jumps === 1) await note("in the air"); if (now.col > 20 && !was.pillar) { now.pillar = true; await note("over a pit"); } }
      now.pillar ||= was.pillar; if (now.swim && !was.swim) { await note("swimming"); }
      if (now.lost) problems.push(`fell in at column ${now.col}`);
      if (now.col >= 15 && !now.air && !reloaded) { // change the camera on the way, and come back after a reload
        reloaded = true; await play.jump(false); await play.walk(null); const seenAngles = [], help = page.locator(".tools button", { hasText: "Help" });
        for (const name of ["High", "Middle", "Low"]) { const press = (button) => (phone ? button.tap() : button.click()); await press(help); await press(page.locator(".angles button", { hasText: name })); await press(page.locator(".pause .main")); await tick(90); seenAngles.push(await page.evaluate(() => Math.round(window.game.view.tilt))); await note(`camera at ${seenAngles.at(-1)} degrees`); }
        if (new Set(seenAngles).size !== 3) problems.push(`expected three camera angles, got ${seenAngles}`);
        const col = (await ask()).col; await open("Continue"); await play.begin(); quarter = 0; await tick(30); const back = await ask(); if (back.col !== col) problems.push(`reloading moved the player from column ${col} to ${back.col}`); await note("reloaded and continued"); await lookRound(); await turn(); was = back; continue; // the rest of the room is played from the side
      }
    }
    was = now;
    if (now.mode === "won") break;
    if (now.spot !== spot) { spot = now.spot; moved = Date.now(); }
    if (Date.now() - moved > 20000) throw new Error(`no progress for 20 seconds at ${spot}, wanting ${JSON.stringify(want)}`);
    if (Date.now() - began > 90000) throw new Error(`took longer than 90 seconds, at ${spot}, wanting ${JSON.stringify(want)}`);
    if (want.stuck) throw new Error(want.stuck);
    if (!level && now.unlocked === 2 && now.mode === "play" && !reloaded) { // walk away and come back
      reloaded = true; await play.walk(null); await tick(20); if (phone) await quickTaps(); await open("Continue"); await play.begin(); quarter = 0; await tick(30);
      const back = await ask(); if (back.unlocked !== 2 || !back.blocks) problems.push(`reloading lost progress: ${JSON.stringify(back)}`); await note("reloaded and continued"); await lookRound(); await turn(); await turn(); continue; // then from behind
    }
    await play.walk(want.move && (want.move.x || want.move.z) ? want.move : null); await play.jump(!!want.move?.jump);
    if (want.study) await play.study(); else if (want.test !== undefined) await play.test(want.test); else if (want.answer !== undefined) await play.answer(want.answer); else if (want.next) await play.next(); else if (want.use) await play.use(want.use, now); else if (want.swing) await play.swing(now);
    await tick();
  }
  await play.jump(false); await play.walk(null); await tick(20); await note("the end");
  if (!(await page.evaluate(() => { const e = new KeyboardEvent("keydown", { code: "Space", key: " ", repeat: true, bubbles: true, cancelable: true }); document.activeElement.dispatchEvent(e); return e.defaultPrevented; }))) problems.push("holding Space into the end would press Play again");
  const s = now.stats; console.log(`  finished: ${JSON.stringify({ time: Math.round(s.time), firstTry: s.firstTry, wrong: s.wrong, falls: s.falls })}`);
  if (moves ? !(now.used === 7 && reloaded) : given ? !(now.bridge && now.gate && now.foe && reloaded) : jumpy ? jumps < 5 : s.firstTry !== 8 || s.wrong !== 1) problems.push(`the score is wrong: ${JSON.stringify(s)}`);
  if (await page.evaluate(() => localStorage.getItem("save/" + window.game.level.id))) problems.push("a finished game left its save behind");
  await page.locator(".end .main").click(); await page.waitForTimeout(100); if (await page.evaluate(() => window.game.state.unlocked.length !== window.game.level.given.length || window.game.level.cells.some((c) => c.bridge || c.broken) || window.game.state.mode !== "play")) problems.push("Play again didn't start a fresh game");
} catch (e) { failed = e; if (shots) await page.screenshot({ path: `${shots}/failed.png` }).catch(() => {}); }
await close();
if (failed) problems.push(failed.message);
console.log(problems.length ? `FAILED\n${problems.join("\n")}` : "PASSED: finished the game with no errors, and nothing loaded from outside");
process.exit(problems.length ? 1 : 0);
