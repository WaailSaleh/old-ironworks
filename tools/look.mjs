// Takes a picture of the game at any spot, so you can see a change without playing to it.
// node tools/look.mjs out.png [--at x,z] [--give block,shape,break] [--size 1280x720] [--phone upright|sideways] [--level movement_room] [--view 1-3] [--jump frames] [--study] [--title]
import { openGame } from "./browser.mjs";

const args = process.argv.slice(2), out = args[0], flag = (name) => { const i = args.indexOf(`--${name}`); return i < 0 ? null : args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : true; };
if (!out || out.startsWith("--")) { console.log("usage: node tools/look.mjs out.png [--at x,z] [--give block,shape,break] [--size 1280x720] [--phone upright|sideways] [--level movement_room] [--view 1-3] [--jump frames] [--study] [--title]"); process.exit(1); }
const phone = flag("phone"), [width, height] = (flag("size") ?? { upright: "390x780", sideways: "800x360" }[phone] ?? "1280x720").split("x").map(Number), { page, problems, load, tick, close } = await openGame({ width, height, phone: !!phone, level: flag("level") });
await load();
if (!flag("title")) await page.evaluate(([at, give, view]) => {
  const g = window.game, p = g.state.player; g.begin();
  if (give) { g.state.unlocked = give.split(","); g.state.selected = g.state.unlocked.at(-1); }
  if (at) { [p.x, p.z] = at.split(",").map(Number); p.ground = g.top(g.cellAt(p.x, p.z)); }
  if (view) while (g.view.angle !== view - 1) g.act.angle();
}, [flag("at"), flag("give"), Number(flag("view"))]);
if (flag("jump")) { await tick(60); await page.keyboard.down("Space"); await tick(Number(flag("jump"))); } else
await tick(90);
if (flag("study")) { await page.keyboard.press("KeyE"); await tick(90); }
await tick(1, true); await page.screenshot({ path: out }); await close();
console.log(problems.length ? `PROBLEMS\n${problems.join("\n")}` : `saved ${out}`); process.exit(problems.length ? 1 : 0);
