// Opens every screen at many sizes and measures it: buttons big enough for a thumb, none overlapping or covered, no words cut off, and nothing but Turn and Help over the picture on a phone.
// Usage: node tests/screens.mjs [folder for screenshots]
import { mkdirSync } from "node:fs";
import { openGame } from "../tools/browser.mjs";

const shots = process.argv[2]?.startsWith("--") ? null : process.argv[2], part = process.argv.includes("--part") ? process.argv[process.argv.indexOf("--part") + 1].split("/").map(Number) : [1, 1]; if (shots) mkdirSync(shots, { recursive: true });
// --part 2/5 does every fifth size, starting from the second. GitHub shares them out, because its machines are slow at drawing.
const SIZES = [[320, 568, 1], [360, 640, 1], [390, 780, 1], [430, 932, 1], [568, 320, 1], [667, 375, 1], [740, 330, 1], [800, 360, 1], [932, 430, 1], [768, 1024, 1], [1024, 768, 1], [500, 900, 0], [960, 540, 0], [1280, 720, 0], [1920, 1080, 0]].filter((_, i) => i % part[1] === part[0] - 1); if (!SIZES.length) throw new Error("no sizes in that part");
const SHORT = part[0] === 1 ? [[640, 290, 1], [568, 250, 1], [480, 270, 1]] : []; // sideways phones with a browser bar in the way. Other buttons already overlap this small, so only what you carry is checked
const SCREENS = ["title", "rooms", "settings", "map", "play", "one power", "four powers", "nine powers", "carrying", "nine carrying", "study", "studied", "quiz", "answered", "unlock", "menu", "menu map", "menu powers", "powers", "fell", "end"], TALKS = ["talk", "choices"], LAKE = ["title", "map", "play", "one breath", "study", "unlock", "three powers", "memory", "end"], OASIS = ["map", "play", "washed up", "asked", "named", "reveal", "smith", "six powers", "end"], BACK = ["home", "fire", "finale"], SHORE = { schema_version: 2, here: "oasis", known: ["lake", "oasis"], people: null, carried: { unlocked: ["bubble", "stream", "drift"], learned: [], selected: "bubble", uses: {}, seen: ["oasis.ashore"] }, places: { lake: { done: true } } }, DONE = { schema_version: 2, here: "oasis", known: ["lake", "oasis", "ironworks"], people: "kabilas", carried: { unlocked: ["bubble", "stream", "drift", "root", "dash", "burst", "block", "shape", "break"], learned: [], selected: "bubble", uses: {}, seen: ["oasis.ashore", "oasis.first", "oasis.second", "oasis.third", "oasis.reveal", "oasis.smith_early", "oasis.smith"] }, places: { lake: { done: true }, iron_01: { done: true } } }, WORKS = { schema_version: 2, here: "ironworks", known: ["lake", "ironworks"], people: null, carried: { unlocked: [], learned: [], selected: null, uses: {}, seen: [] }, places: {} };

const measure = (touch) => {
  const out = [], name = (e) => `"${(e.getAttribute("aria-label") || e.textContent || e.className).trim().slice(0, 30)}"`, seen = (e) => e.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true }) ?? e.offsetParent !== null;
  const all = [...document.querySelectorAll("button, .pad, [role=slider]")].filter(seen), scroller = (e) => { for (let p = e.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight + 1) return p; return null; };
  const top = [".sheet", ".menu", ".over", ".map-screen", "#title", ".talk"].map((s) => [...document.querySelectorAll(s)].filter(seen)).flat(), usable = [];
  for (const b of all) {
    const pane = scroller(b); if (pane) b.scrollIntoView({ block: "nearest" }); const r = b.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, hit = document.elementFromPoint(x, y), covered = hit !== b && !b.contains(hit);
    if (covered && top.some((t) => !t.contains(b) && t.contains(hit))) continue; // behind a panel, where nobody can reach it
    if (getComputedStyle(b).pointerEvents === "none") continue; // switched off while your powers are open
    usable.push([b, r, pane]);
    if (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) out.push(`${name(b)} runs off the screen`);
    if (covered) out.push(`${name(b)} is covered by ${hit ? `${hit.tagName} ${hit.className}` : "nothing"}`);
    if (touch && !b.disabled && Math.min(r.width, r.height) < 43.5) out.push(`${name(b)} is only ${r.width.toFixed(0)} by ${r.height.toFixed(0)}`);
    if (b.scrollWidth > b.clientWidth + 2 || b.scrollHeight > b.clientHeight + 2) out.push(`${name(b)} is too full: ${b.scrollWidth}x${b.scrollHeight} in ${b.clientWidth}x${b.clientHeight}`);
  }
  const over = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;
  for (const [i, [a, , p]] of usable.entries()) for (const [b, , q] of usable.slice(i + 1)) if (p === q && !a.contains(b) && !b.contains(a) && !a.matches(".pad") && !b.matches(".pad") && over(a.getBoundingClientRect(), b.getBoundingClientRect())) out.push(`${name(a)} and ${name(b)} overlap`);
  for (const p of document.querySelectorAll(".strip, .talk p, .hero p, .card p, .who p, h2, h3, .ask, .controls *")) if (seen(p) && (p.scrollWidth > p.clientWidth + 2 && getComputedStyle(p).display !== "inline" || p.matches(".strip, .talk p, .ask") && p.scrollHeight > p.clientHeight + 3)) out.push(`the words ${name(p)} don't fit`);
  for (const e of document.querySelectorAll(".talk, .foot")) if (seen(e) && e.scrollHeight > e.clientHeight + 2) out.push(`the box ${name(e)} is too full by ${e.scrollHeight - e.clientHeight}`);
  const bag = document.querySelector(".bag"); if (bag && seen(bag) && !top.length) { // what you carry: all of it on screen, and clear of everything else
    const parts = [...bag.children].map((e) => e.getBoundingClientRect()), others = [...usable.filter(([b]) => !b.matches(".pad")).map(([b]) => b), ...[...document.querySelectorAll(".strip, .hearts, .stick")].filter(seen)];
    for (const r of parts) { if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) out.push("what you carry runs off the screen"); for (const o of others) if (over(r, o.getBoundingClientRect())) out.push(`what you carry is over ${name(o)}`); if (touch && over(r, document.querySelector("#picture").getBoundingClientRect())) out.push("what you carry is over the picture"); }
    const p = window.game.state.player, at = window.game.view.screenAt(p.x, p.z), c = document.querySelector("#view").getBoundingClientRect(), r = bag.getBoundingClientRect(); if (at.x + c.x > r.left - 20 && at.x + c.x < r.right + 20 && at.y + c.y > r.top && at.y + c.y - 60 < r.bottom) out.push("what you carry covers the player");
  }
  if (touch && document.body.dataset.scene === "play" && !top.length) {
    const pic = document.querySelector("#picture").getBoundingClientRect(); for (const [b, r] of usable) if (!b.matches(".turn, .help") && over(pic, r)) out.push(`${name(b)} is over the picture`);
    const p = window.game.state.player, at = window.game.view.screenAt(p.x, p.z), c = document.querySelector("#view").getBoundingClientRect(), hit = document.elementFromPoint(at.x + c.x, at.y + c.y - 10); if (hit?.id !== "view") out.push(`the player is under ${hit?.className ?? "nothing"}`);
  }
  return out;
};

const show = (want) => {
  const press = (text) => [...document.querySelectorAll("#title button")].find((b) => b.textContent === text).click(); if (["title", "rooms", "settings", "map"].includes(want)) return want !== "title" && press({ map: "Start", rooms: "Test rooms", settings: "Settings" }[want]);
  const g = window.game, a = g.act, s = g.state, know = (...p) => { s.unlocked = p; s.selected = p.at(-1); }; g.begin();
  if (want === "one power") know("block"); if (want === "one breath") know("bubble"); if (want === "three powers") { know("bubble", "stream", "drift"); s.stats.used.push("bubble"); s.seen = g.level.scenes.map((o) => o.id); } if (want === "memory") { s.stats.used.push("bubble"); for (let i = 0; i < 120; i++) g.advance(1 / 60, false); } if (want === "four powers") know("block", "shape", "break", "drift"); if (["nine powers", "nine carrying", "powers", "menu powers"].includes(want)) know("block", "shape", "break", "bubble", "stream", "drift", "root", "dash", "burst"); if (/carrying$/.test(want)) window.fill();
  if (["study", "studied", "quiz", "answered", "unlock"].includes(want)) { const o = g.level.studies[0]; Object.assign(s.player, { x: o.x, z: o.z + 1 }); s.player.ground = g.top(g.cellAt(o.x, o.z + 1)); g.advance(1 / 60, false); a.openStudy(); a.runTest("strike"); if (want !== "study") { a.runTest("heat"); a.runTest("look"); } if (!/^stud/.test(want)) a.startQuiz(); if (want === "answered") a.answer((s.study.question.right + 1) % 4); if (want === "unlock") while (s.study.phase === "quiz") { a.answer(s.study.question.right); a.next(); } }
  if (want === "menu") a.menu(); if (want === "menu map") a.menu("Map"); if (want === "menu powers") a.menu("Powers"); if (want === "powers") a.powers(); if (want === "fell") { s.mode = "dead"; s.dead = 0; } if (want === "end") { s.seen = g.level.scenes.map((o) => o.id); s.people ??= "none"; const x = g.level.exit; Object.assign(s.player, { x: x.x, z: x.z, ground: g.top(g.cellAt(x.x, x.z)) }); }
  const talk = { "washed up": ["ashore"], asked: ["second"], named: ["third", 1], reveal: ["reveal"], smith: ["smith", 1], home: ["home"], fire: ["fire"], finale: ["fire"] }[want]; if (talk) { const scene = g.level.scenes.find((o) => o.id === `oasis.${talk[0]}`); s.people = "americus"; s.mode = "talk"; s.talk = { scene, line: 0, picked: [] }; if (talk[1]) s.talk.line = 1; g.act.redraw(); if (want === "finale") { a.talk(); g.advance(1 / 60, false); } }
  if (want === "six powers") { know(...g.powers); s.people = "none"; }
  if (want === "glove" || want === "gather") {
    a.swap();
    if (want === "gather") a.swing();
  }
  if (want === "choices") { g.advance(1 / 60, false); a.skip(); s.player.x = 6.5; }
};

let wrong = 0;
{ // a browser that refuses to save: the game says so on the title, and still plays
  const { page, problems, load, close } = await openGame({ width: 390, height: 780, phone: true }); await load(); if (await page.locator("#unsaved").isVisible()) problems.push("the title says saving is off when it works");
  await page.addInitScript(() => Object.defineProperty(window, "localStorage", { get() { throw new Error("refused"); } })); await load(); if (!(await page.locator("#unsaved").isVisible())) problems.push("the title doesn't say that nothing is saved");
  await page.locator("#play").tap(); await page.locator(".map-screen .main").tap(); await page.waitForFunction(() => !window.game.paused).catch(() => problems.push("the game won't start without saves"));
  for (const p of problems) { wrong++; console.log(`  no saves: ${p}`); } await close();
}
const jobs = SIZES.flatMap((size) => [[...size, null, SCREENS, WORKS], [...size, null, LAKE], [...size, null, OASIS, SHORE], [...size, null, BACK, DONE], [...size, "speech_room", TALKS], [...size, "glove_room", ["glove", "gather"]]]).concat(SHORT.map((size) => [...size, null, ["carrying", "nine carrying"], WORKS, true])), work = async () => { for (let job; (job = jobs.shift()); ) {
  const [width, height, touch, level, screens, trip, bagOnly] = job, where = level ?? (trip?.here ?? "lake");
  const { page, problems, load, tick, close } = await openGame({ width, height, phone: !!touch, level });
  await page.addInitScript((trip) => { try { if (!sessionStorage.getItem("keep")) { localStorage.clear(); if (trip) localStorage.setItem("save/game", trip); } localStorage.setItem("hints", "Always on"); } catch { /* the blank page before the first load */ } }, trip ? JSON.stringify(trip) : null); // each screen starts fresh
  await page.addInitScript(() => { window.fill = () => { const g = window.game; for (const id of g.materials) g.state.inventory[id] = g.metrics.carry; }; }); // the total of every material at once: more than you can hold, so whatever you do hold fits too
  for (const screen of screens) {
    await page.evaluate(() => { if (location.protocol !== "about:") sessionStorage.removeItem("keep"); }); await load(); await page.evaluate(show, screen);
    if (/^(three|four|six|nine|menu p|powers)/.test(screen)) { // buttons are made when a place opens, so arrive knowing them
      await page.evaluate(() => { sessionStorage.setItem("keep", "1"); window.game.act.leave(); }); await load(); await page.evaluate((w) => { window.game.begin(); if (/carrying$/.test(w)) { if (!Object.keys(window.game.state.inventory).length) return; window.fill(); } if (w === "powers") window.game.act.powers(); if (w === "menu powers") window.game.act.menu("Powers"); }, screen);
    }
    await tick(30); await page.evaluate(() => document.fonts.ready);
    const wrongScreen = await page.evaluate((w) => { const g = window.game, n = g.state.unlocked.length, slots = [...document.querySelectorAll(".keys .slot:not([hidden])")].length; const full = g.materials.length, bag = document.querySelectorAll(".bag:not([hidden]) > *").length; if (bag !== (/carrying$/.test(w) ? full : ["home", "fire", "finale"].includes(w) ? 1 : 0)) return true; return { glove: g.state.hand !== "glove", gather: g.cover !== "gather", "nine carrying": n !== 9 || slots < 2, "nine powers": n !== 9 || slots < 2, "four powers": n !== 4 || slots < 3, "six powers": n !== 6 || slots < 4, asked: !document.querySelector(".choices button"), "three powers": n !== 3 || slots < 3, memory: g.state.talk?.scene.place !== "memory" || !g.away?.view, choices: !document.querySelector(".choices button"), powers: g.cover !== "powers", fell: g.cover !== "fell", end: g.cover !== "end", finale: g.cover !== "finale", talk: g.state.mode !== "talk" }[w] ?? false; }, screen); if (wrongScreen) problems.push("this isn't the screen it should be"); if (screen === "map") await page.waitForTimeout(50);
    for (const p of [...(await page.evaluate(measure, !!touch)).filter((p) => !bagOnly || p.startsWith("what you carry")), ...problems.splice(0)]) { wrong++; console.log(`  ${width}x${height}${touch ? " touch" : ""}, ${where}, ${screen}: ${p}`); }
    if (shots) { await tick(1, true); await page.screenshot({ path: `${shots}/${width}x${height}-${where}-${screen.replace(" ", "-")}.png` }); }
  }
  await close();
} };
await Promise.all([work(), work(), work(), work()]); // a few browsers at once
console.log(wrong ? `FAILED: ${wrong} things don't fit` : `PASSED: every screen fits at ${SIZES.length} sizes`); process.exit(wrong ? 1 : 0);
