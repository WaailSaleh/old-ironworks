// Takes a picture of the game at any spot, so you can see a change without playing to it.
// node tools/look.mjs out.png [--at x,z] [--give block,shape,break] [--carry iron:3,oxygen:12] [--size 1280x720] [--phone upright|sideways] [--level movement_room | --place oasis] [--seen all|oasis.reveal,...] [--scene oasis.smith] [--wait frames] [--view 1-3] [--turn 1-3] [--jump frames] [--show title|map|rooms|settings|study|quiz|unlock|menu|menumap|menupowers|powers|talk|fell|end]
import { openGame } from "./browser.mjs";

const args = process.argv.slice(2), out = args[0], flag = (name) => { const i = args.indexOf(`--${name}`); return i < 0 ? null : args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : true; };
if (!out || out.startsWith("--")) { console.log("usage: node tools/look.mjs out.png [--at x,z] [--give block,shape,break] [--carry iron:3,oxygen:12] [--size 1280x720] [--phone upright|sideways] [--level movement_room | --place oasis] [--seen all|oasis.reveal,...] [--scene oasis.smith] [--wait frames] [--view 1-3] [--turn 1-3] [--jump frames] [--show title|map|rooms|settings|study|quiz|unlock|menu|menumap|menupowers|powers|talk|fell|end]"); process.exit(1); }
const phone = flag("phone"), show = flag("show"), [width, height] = (flag("size") ?? { upright: "390x780", sideways: "800x360" }[phone] ?? "1280x720").split("x").map(Number), { page, problems, load, tick, close } = await openGame({ width, height, phone: !!phone, level: flag("level"), place: flag("place"), carried: flag("place") ? ["bubble", "stream", "drift"] : [] });
const calm = async () => { await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))); await tick(1, true); };
await load();
if (["title", "map", "rooms", "settings"].includes(show)) { await tick(60); await page.evaluate((show) => { const press = (text) => [...document.querySelectorAll("#title button")].find((b) => b.textContent === text)?.click(); press({ map: "Start", rooms: "Test rooms", settings: "Settings" }[show]); }, show); } else {
  await page.evaluate(([at, give, view, show, seen, scene, carry]) => {
    const g = window.game, p = g.state.player; g.begin();
    if (give) { g.state.unlocked = give.split(","); g.state.selected = g.state.unlocked.at(-1); }
    if (carry) for (const [id, n] of carry.split(",").map((c) => c.split(":"))) if (g.collect(id, Number(n)) !== Number(n)) throw new Error(`you can't carry ${n} of ${id}`);
    if (at) { [p.x, p.z] = at.split(",").map(Number); p.ground = g.top(g.cellAt(p.x, p.z)); }
    if (view) g.act.angle(view - 1); if (at && g.cellAt(p.x, p.z).wet) { p.lift = Math.max(0, (g.level.water - 0.7 - p.ground) / 2); p.air = p.lift > 0; } // under water, halfway up
    if (seen) { g.state.seen = seen === "all" ? g.level.scenes.map((s) => s.id) : seen.split(","); g.state.people = "none"; } if (scene) { g.state.seen = g.level.scenes.map((s) => s.id).filter((id) => id !== scene); const s = g.level.scenes.find((s) => s.id === scene); g.state.mode = "talk"; g.state.talk = { scene: s, line: 0, picked: [] }; g.advance(1 / 60, false); g.takeEvents(); g.act.redraw(); }
    if (give && show !== "talk") { g.state.stats.used = [...g.state.unlocked]; g.state.seen = g.level.scenes.map((s) => s.id); }
  }, [flag("at"), flag("give"), Number(flag("view")), show, flag("seen"), flag("scene"), flag("carry")]);
  for (let i = 0; i < Number(flag("turn")); i++) { await page.evaluate(() => window.game.act.turn()); await tick(60); } // quarter turns
  if (flag("jump")) { await tick(60); await page.keyboard.down("Space"); await tick(Number(flag("jump"))); } else await tick(Number(flag("wait")) || 90);
  await page.evaluate((show) => {
    const g = window.game, a = g.act, s = g.state;
    if (["study", "quiz", "unlock"].includes(show)) { a.openStudy(); if (!s.study) throw new Error("nothing to study here: use --at"); a.runTest("strike"); if (show !== "study") { a.runTest("heat"); a.runTest("look"); a.startQuiz(); } if (show === "unlock") while (s.study.phase === "quiz") { a.answer(s.study.question.right); a.next(); } }
    if (show === "menu") a.menu(); if (show === "menumap") a.menu("Map"); if (show === "menupowers") a.menu("Powers"); if (show === "powers") a.powers();
    if (show === "talk") { s.stats.used = ["bubble"]; } if (show === "fell") { s.mode = "dead"; s.dead = 0; } if (show === "end") { const x = g.level.exit; Object.assign(s.player, { x: x.x, z: x.z, ground: g.top(g.cellAt(x.x, x.z)) }); }
  }, show);
  await tick(show === "talk" ? 180 : 5);
}
await page.waitForTimeout({ study: 1200, talk: 1700 }[show] ?? 60); await calm(); await page.screenshot({ path: out }); await close();
console.log(problems.length ? `PROBLEMS\n${problems.join("\n")}` : `saved ${out}`); process.exit(problems.length ? 1 : 0);
