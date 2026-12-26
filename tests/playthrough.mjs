// Plays the whole game in a real browser with real key presses and mouse clicks, reloading the page partway.
// The test steps the game clock itself, so it runs the same on a machine with no graphics card.
// Usage: node tests/playthrough.mjs [folder for screenshots] [--phone upright | --phone sideways] [--second-material] [--dist]   (tools/browser.mjs explains how it finds a browser)
import { mkdirSync } from "node:fs";
import { openGame } from "../tools/browser.mjs";
import { read, secondMaterial } from "./data.mjs";

const phone = process.argv.includes("--phone") ? process.argv[process.argv.indexOf("--phone") + 1] : null, shots = process.argv[2]?.startsWith("--") ? null : process.argv[2]; if (shots) mkdirSync(shots, { recursive: true });
const dist = process.argv.includes("--dist"); // plays the build instead of the source
const other = process.argv.includes("--second-material") && secondMaterial(read(`levels/${read("game").first_level}`)), data = other ? { game: { schema_version: 1, first_level: other.level.id }, [`levels/${other.level.id}`]: other.level, [`materials/${other.material.id}`]: other.material } : {};
const { page, problems, load, tick, close } = await openGame({ data, dist, ...(phone === "upright" ? { width: 390, height: 780, phone: true } : phone === "sideways" ? { width: 800, height: 360, phone: true } : { width: 960, height: 540 }) });

const seen = [], note = async (name) => { seen.push(name); if (shots) await tick(1, true); console.log(`  ${name}`); if (shots) await page.screenshot({ path: `${shots}/${String(seen.length).padStart(2, "0")}-${name.replace(/\W+/g, "-")}.png` }); };
const open = async (label) => {
  await load();
  const button = page.locator("#play"); if ((await button.textContent()) !== label) problems.push(`the title button says "${await button.textContent()}", not "${label}"`);
  await page.evaluate(async () => { window.scripted = await import("/tests/player.mjs"); window.memo = {}; });
};
// Ask the scripted player what it wants, and where that is on the screen.
const ask = () => page.evaluate(() => {
  const g = window.game, s = g.state, want = scripted.decide(g, { memo, missFirst: 1 });
  const at = want.at && g.view.screenAt(want.at.x, want.at.z);
  return { want, at, spot: [s.player.x.toFixed(1), s.player.z.toFixed(1), s.enemies[0].hp, s.unlocked.length, s.learned.length, s.stats.asked, s.mode].join(" "), mode: s.mode, selected: s.selected, fighting: !!g.fightWith(), unlocked: s.unlocked.length, bridge: g.level.cells.some((c) => c.bridge), gate: g.level.cells.some((c) => c.kind === "gate" && c.broken), foe: s.enemies.every((e) => !e.alive), armoured: s.enemies[0].armoured, blocks: s.blocks.length, stats: s.stats };
});

let failed = null;
try {
  const POWERS = ["block", "shape", "break"], held = new Set();
  // Two ways to play: a keyboard and mouse, or a thumb on the glass.
  const keys = {
    begin: () => page.keyboard.press("Enter"), study: () => page.keyboard.press("KeyE"), test: (i) => page.keyboard.press(`Digit${i + 1}`), answer: (i) => page.keyboard.press(`Digit${i + 1}`), next: () => page.keyboard.press("Enter"),
    walk: async (m) => { const want = m ? [m.x > 0.05 && "KeyD", m.x < -0.05 && "KeyA", m.z > 0.05 && "KeyS", m.z < -0.05 && "KeyW"].filter(Boolean) : []; for (const k of [...held]) if (!want.includes(k)) { held.delete(k); await page.keyboard.up(k); } for (const k of want) if (!held.has(k)) { held.add(k); await page.keyboard.down(k); } },
    use: async (power, now) => { if (now.selected !== power) await page.keyboard.press(`Digit${POWERS.indexOf(power) + 1}`); await page.mouse.click(now.at.x, now.at.y); },
  };
  const cdp = phone && (await page.context().newCDPSession(page)), { height } = page.viewportSize(), rest = { x: 70, y: height - 90 }; let down = false;
  const finger = (type, at) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: at ? [{ ...at, id: 1 }] : [] });
  const thumb = {
    begin: () => page.locator("#play").tap(), study: () => page.locator(".prompt").tap(), test: (i) => page.locator(".tests > *").nth(i).tap(), answer: (i) => page.locator(".options button").nth(i).tap(), next: () => page.locator(".study .main").tap(),
    walk: async (m) => { if (!m) { if (down) await finger("touchEnd"); down = false; return; } if (!down) await finger("touchStart", rest); down = true; const l = Math.hypot(m.x, m.z) || 1; await finger("touchMove", { x: rest.x + (m.x / l) * 44, y: rest.y + (m.z / l) * 44 }); },
    use: async (power, now) => { await thumb.walk(null); if (now.selected !== power && !now.fighting) await page.locator(".slot").nth(POWERS.indexOf(power)).tap(); await page.locator(".action").tap(); },
  };
  const play = phone ? thumb : keys;
  await open("Play"); await note("title");
  const code = await page.locator("script[src]").getAttribute("src"); if (code.startsWith("assets/") !== dist) problems.push(`this run should play the ${dist ? "build" : "source"}, but the page loaded ${code}`);
  if (other) { const words = await page.locator("#title").innerText(); if (/iron(?!works)/i.test(words)) problems.push(`the title screen still talks about the first material: ${words}`); }
  await play.begin();
  const began = Date.now(); let moved = began, spot = "";
  let was = {}, reloaded = false, now;
  for (;;) {
    now = await ask(); const { want } = now;
    if (now.unlocked > (was.unlocked ?? 0)) await note(`unlocked ${now.unlocked}`);
    if (now.blocks && !was.blocks) await note("block raised"); if (now.bridge && !was.bridge) await note("bridge shaped"); if (!now.armoured && was.armoured) await note("armour stripped"); if (now.foe && was.foe === false) await note("enemy beaten"); if (now.gate && !was.gate) await note("gate broken");
    was = now;
    if (now.mode === "won") break;
    if (now.spot !== spot) { spot = now.spot; moved = Date.now(); }
    if (Date.now() - moved > 20000) throw new Error(`no progress for 20 seconds at ${spot}, wanting ${JSON.stringify(want)}`);
    if (Date.now() - began > 90000) throw new Error(`took longer than 90 seconds, at ${spot}, wanting ${JSON.stringify(want)}`);
    if (want.stuck) throw new Error(want.stuck);
    if (now.unlocked === 2 && now.mode === "play" && !reloaded) { // walk away and come back
      reloaded = true; await play.walk(null); await tick(20); await open("Continue"); await play.begin(); await tick(30);
      const back = await ask(); if (back.unlocked !== 2 || !back.blocks) problems.push(`reloading lost progress: ${JSON.stringify(back)}`); await note("reloaded and continued"); continue;
    }
    await play.walk(want.move ?? null);
    if (want.study) await play.study(); else if (want.test !== undefined) await play.test(want.test); else if (want.answer !== undefined) await play.answer(want.answer); else if (want.next) await play.next(); else if (want.use) await play.use(want.use, now);
    await tick();
  }
  await play.walk(null); await tick(20); await note("the end");
  const s = now.stats; console.log(`  finished: ${JSON.stringify({ time: Math.round(s.time), firstTry: s.firstTry, wrong: s.wrong, falls: s.falls })}`);
  if (s.firstTry !== 8 || s.wrong !== 1) problems.push(`the score is wrong: ${JSON.stringify(s)}`);
  if (await page.evaluate(() => localStorage.getItem("save/" + window.game.level.id))) problems.push("a finished game left its save behind");
  await page.locator(".end .main").click(); await page.waitForTimeout(100); if (await page.evaluate(() => window.game.state.unlocked.length || window.game.state.mode !== "play")) problems.push("Play again didn't start a fresh game");
} catch (e) { failed = e; if (shots) await page.screenshot({ path: `${shots}/failed.png` }).catch(() => {}); }
await close();
if (failed) problems.push(failed.message);
console.log(problems.length ? `FAILED\n${problems.join("\n")}` : "PASSED: finished the game with no errors, and nothing loaded from outside");
process.exit(problems.length ? 1 : 0);
