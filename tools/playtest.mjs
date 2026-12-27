// Lets someone play blind, from screenshots alone: a fresh AI thread that hasn't seen the code, for example.
// Start it:   node tools/playtest.mjs shots/           (keep it running)
// Then play:  curl -s --data-binary "hold KeyD 500; click 700 320" http://127.0.0.1:47811/
// Each call answers with the path of a new screenshot. Game time only passes while a command runs.
//   press Enter | hold KeyD 600 | hold KeyW+KeyD 400 | click 560 300 | move 700 250 | wait 500 | reload | shot
import http from "node:http";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { openGame } from "./browser.mjs";

const folder = resolve(process.argv[2] ?? "shots"), port = Number(process.argv[3] ?? 47811); mkdirSync(folder, { recursive: true });
const { page, problems, load, tick } = await openGame({ width: 1120, height: 630 }), pass = async (ms) => { await page.evaluate(() => window.game.pause()); return tick(Math.max(1, Math.round((ms * 60) / 1000))); }; let shots = 0; // a place that has just opened runs its own clock, so stop that first
await load();
const commands = {
  press: async (key) => { await page.keyboard.press(key); await pass(50); },
  hold: async (keys, ms = 300) => { const list = keys.split("+"); for (const k of list) await page.keyboard.down(k); await pass(+ms); for (const k of list) await page.keyboard.up(k); await pass(17); },
  click: async (x, y) => { await page.mouse.click(+x, +y); await pass(60); },
  move: async (x, y) => { await page.mouse.move(+x, +y); await pass(17); },
  wait: (ms = 500) => pass(+ms), reload: load, shot: () => {},
};
http.createServer((req, res) => { let line = ""; req.on("data", (d) => (line += d)); req.on("end", async () => {
  const said = [];
  try { for (const part of line.split(";").map((s) => s.trim()).filter(Boolean)) { const [name, ...rest] = part.split(/\s+/); if (commands[name]) await commands[name](...rest); else said.push(`unknown command "${name}"`); } } catch (e) { said.push(`error: ${e.message}`); }
  await tick(1, true); const file = `${folder}/${String(++shots).padStart(3, "0")}.png`; await page.screenshot({ path: file }); said.push(file); if (problems.length) said.push(`problems: ${problems.splice(0).join(" | ")}`); res.end(said.join("\n") + "\n");
}); }).listen(port, "127.0.0.1", () => console.log(`ready on http://127.0.0.1:${port}/, screenshots in ${folder}`));
