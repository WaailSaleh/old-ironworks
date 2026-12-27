// Opens the game in a real browser for the tools and tests. Works without a graphics card.
// level: open this one instead of the first. It has to be listed in data/game.json.
// place: start in this place on the map, bringing the powers in carried.
// dist: play the build in dist/ instead of the source.
// PLAYWRIGHT_FROM: a folder whose node_modules has playwright, if it isn't installed here. CHROME: a browser to use instead of Playwright's own.
import { createRequire } from "node:module";
import { serve } from "../tests/serve.mjs";

export async function openGame({ width = 1280, height = 720, phone = false, data = {}, dist = false, level = null, place = null, carried = [] } = {}) {
  const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM ?? import.meta.url)("playwright"), site = await serve(0, { dist });
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  const page = await (await browser.newContext({ viewport: { width, height }, ...(phone && { isMobile: true, hasTouch: true, deviceScaleFactor: 2 }) })).newPage(), problems = [], origin = new URL(site.url).origin;
  page.on("console", (m) => { if (m.type() === "error" || (m.type() === "warning" && !m.text().includes("GPU stall"))) problems.push(`console ${m.type()}: ${m.text()}`); });
  page.on("pageerror", (e) => problems.push(`page error: ${e.message}`));
  page.on("requestfailed", (r) => problems.push(`request failed: ${r.url()}`));
  page.on("request", (r) => { if (!r.url().startsWith(origin) && !/^(data|blob):/.test(r.url())) problems.push(`loaded something from outside: ${r.url()}`); });
  page.on("response", (r) => { if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`); });
  for (const [name, body] of Object.entries(data)) await page.route(`**/data/${name}.json`, (r) => r.fulfill({ json: body })); // stand-in data files
  if (place) await page.addInitScript((trip) => { try { if (!localStorage.getItem("save/game")) localStorage.setItem("save/game", trip); } catch { /* the blank page before the first load */ } }, JSON.stringify({ schema_version: 2, here: place, known: [place], people: null, carried: { unlocked: carried, learned: [], selected: carried[0] ?? null, uses: {}, seen: [] }, places: {} }));
  // Load the page and take over its clock: from here on, time only passes when tick() is called.
  const load = async () => { await page.goto(site.url + (level ? `?level=${level}` : "")); await page.waitForFunction(() => window.game || document.querySelector(".fault"), null, { timeout: 60000 }); await page.evaluate(() => window.game?.pause()); await tick(2); };
  const tick = async (frames = 2, show = false) => { for (let left = frames; left > 0; left -= 60) await page.evaluate(([n, show]) => { for (let i = 0; i < n; i++) window.game.advance(1 / 60, show && i === n - 1); }, [Math.min(60, left), show && left <= 60]); };
  return { page, problems, load, tick, close: async () => { await browser.close(); site.close(); } };
}
