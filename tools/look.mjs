// Takes a picture of the game at any spot, so you can see a change without playing to it.
// node tools/look.mjs out.png [--at x,z] [--give block,shape,break] [--size 1280x720] [--study] [--title]
import { openGame } from "./browser.mjs";

const args = process.argv.slice(2), out = args[0], flag = (name) => { const i = args.indexOf(`--${name}`); return i < 0 ? null : args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : true; };
if (!out || out.startsWith("--")) { console.log("usage: node tools/look.mjs out.png [--at x,z] [--give block,shape,break] [--size 1280x720] [--study] [--title]"); process.exit(1); }
const [width, height] = (flag("size") ?? "1280x720").split("x").map(Number), { page, problems, load, tick, close } = await openGame({ width, height });
await load();
if (!flag("title")) await page.evaluate(([at, give]) => {
  const g = window.game, p = g.state.player; g.begin();
  if (give) { g.state.unlocked = give.split(","); g.state.selected = g.state.unlocked.at(-1); }
  if (at) { [p.x, p.z] = at.split(",").map(Number); p.ground = g.top(g.cellAt(p.x, p.z)); }
}, [flag("at"), flag("give")]);
await tick(90); if (flag("study")) { await page.keyboard.press("KeyE"); await tick(90); }
await tick(1, true); await page.screenshot({ path: out }); await close();
console.log(problems.length ? `PROBLEMS\n${problems.join("\n")}` : `saved ${out}`); process.exit(problems.length ? 1 : 0);
