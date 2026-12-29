// Plays the whole game in a real browser with real key presses and mouse clicks, reloading the page partway.
// The test steps the game clock itself, so it runs the same on a machine with no graphics card.
// Usage: node tests/playthrough.mjs [folder for screenshots] [--phone upright | --phone sideways] [--second-material] [--level movement_room] [--dist]   (tools/browser.mjs explains how it finds a browser)
import { mkdirSync } from "node:fs";
import { openGame } from "../tools/browser.mjs";
import { toScreen } from "../src/turn.js";
import { read, secondMaterial } from "./data.mjs";

const phone = process.argv.includes("--phone") ? process.argv[process.argv.indexOf("--phone") + 1] : null, shots = process.argv[2]?.startsWith("--") ? null : process.argv[2]; if (shots) mkdirSync(shots, { recursive: true });
const MINE = ["lamp", "pebble", "splosh", "pocket", "paired", "transfer", "push"];
const dist = process.argv.includes("--dist"); // plays the build instead of the source
const other = process.argv.includes("--second-material") && secondMaterial(read(`levels/${read("game").old_level}`)), data = other ? { game: { schema_version: 1, first_level: other.level.id }, map: other.map, [`levels/${other.level.id}`]: other.level, [`materials/${other.material.id}`]: other.material } : {};
const level = process.argv.includes("--level") ? process.argv[process.argv.indexOf("--level") + 1] : null; // a level with nothing to study: jump and swim to the end
const { page, problems, load, tick, close } = await openGame({ data, dist, level, ...(phone === "upright" ? { width: 390, height: 780, phone: true } : phone === "sideways" ? { width: 800, height: 360, phone: true } : { width: 960, height: 540 }) });

const seen = [], note = async (name) => { seen.push(name); if (shots) await tick(1, true); console.log(`  ${name}`); if (shots) await page.screenshot({ path: `${shots}/${String(seen.length).padStart(2, "0")}-${name.replace(/\W+/g, "-")}.png` }); };
const open = async (label) => {
  await load();
  const button = page.locator("#play"), says = level ? label : "Start"; if ((await button.textContent()) !== says) problems.push(`the title button says "${await button.textContent()}", not "${says}"`);
  await page.evaluate(async () => { window.scripted = await import("/tests/player.mjs"); window.memo = {}; });
};
// Ask the scripted player what it wants, and where that is on the screen.
const ask = () => page.evaluate(() => {
  const g = window.game, s = g.state, want = scripted.decide(g, { memo, missFirst: 1 });
  const to = want.at ?? want.swing, at = to && g.view.screenAt(to.x, to.z);
  return { want, at, spot: [s.player.x.toFixed(1), s.player.z.toFixed(1), s.enemies[0]?.hp, s.unlocked.length, s.learned.length, s.stats.asked, s.mode].join(" "), row: g.row(), used: s.stats.used?.length ?? 0, angle: g.view.angle, mode: s.mode, place: g.level.id, away: g.away && { place: g.away.place, drawn: !!g.away.view }, selected: s.selected, unlocked: s.unlocked.length, given: g.level.given.length, lit: s.lit, lamp: g.level.gloomy.length > 0 && g.cellAt(s.player.x, s.player.z).gloom, bridge: g.level.cells.some((c) => c.bridge), gate: g.level.cells.some((c) => c.kind === "gate" && c.broken), foe: s.enemies.every((e) => !e.alive), armoured: s.enemies[0]?.armoured ?? true, cover: g.cover, line: s.talk && `${s.talk.scene.id} ${s.talk.line}`, seen: s.seen.length, air: s.player.air, swim: s.player.swim, lost: s.player.lost > 0, col: Math.floor(s.player.x), blocks: s.blocks.length, stats: s.stats };
});

let failed = null;
try {
  const held = new Set();
  // Two ways to play: a keyboard and mouse, or a thumb on the glass.
  const keys = {
    press: (at) => page.locator(at).click(), talk: (i) => page.keyboard.press(i === null ? "Enter" : `Digit${i + 1}`), study: () => page.keyboard.press("KeyE"), test: (i) => page.keyboard.press(`Digit${i + 1}`), answer: (i) => page.keyboard.press(`Digit${i + 1}`), next: () => page.keyboard.press("Enter"),
    walk: async (m) => { const want = m ? [m.x > 0.05 && "KeyD", m.x < -0.05 && "KeyA", m.z > 0.05 && "KeyS", m.z < -0.05 && "KeyW"].filter(Boolean) : []; for (const k of [...held]) if (k !== "Space" && !want.includes(k)) { held.delete(k); await page.keyboard.up(k); } for (const k of want) if (!held.has(k)) { held.add(k); await page.keyboard.down(k); } },
    jump: async (on) => { if (on === held.has("Space")) return; if (on) { held.add("Space"); await page.keyboard.down("Space"); } else { held.delete("Space"); await page.keyboard.up("Space"); } },
    use: async (power, now) => { if (now.selected !== power) await choose(power); if (await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.id === "view", now.at)) await page.mouse.click(now.at.x, now.at.y, { button: "right" }); else await page.keyboard.press("KeyF"); }, // if a button is in the way, use it on whatever is closest
    swing: async (now) => { if (await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.id === "view", now.at)) await page.mouse.click(now.at.x, now.at.y); else await page.keyboard.press("KeyV"); },
  };
  const cdp = phone && (await page.context().newCDPSession(page)), { height } = page.viewportSize(), rest = phone && { x: 70, y: height - 90 }, on = new Map(); let down = false; // on: every finger touching the glass, by number
  const finger = (type, at, id = 1) => { // Chrome's touchEnd lifts the fingers it's given, and leaves the rest down
    if (type === "touchEnd") { const up = on.get(id); on.delete(id); return cdp.send("Input.dispatchTouchEvent", { type, touchPoints: on.size ? [up] : [] }); }
    on.set(id, { ...at, id }); return cdp.send("Input.dispatchTouchEvent", { type, touchPoints: [...on.values()] });
  };
  const frames = () => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))); // Chrome holds moves, and lifting one finger of two, until the next frame
  const thumb = {
    press: (at) => page.locator(at).tap(), talk: (i) => page.locator(".talk button").nth(i ?? 0).tap(), study: () => page.locator(".prompt").tap(), test: (i) => page.locator(".tests > *").nth(i).tap(), answer: (i) => page.locator(".options button").nth(i).tap(), next: () => page.locator(".study .main").tap(),
    walk: async (m) => { if (!m) { if (down) await finger("touchEnd"); down = false; return; } if (!down) await finger("touchStart", rest); down = true; const l = Math.hypot(m.x, m.z) || 1, to = { x: rest.x + (m.x / l) * 44, y: rest.y + (m.z / l) * 44 }, was = on.get(1); if (Math.hypot(was.x - to.x, was.y - to.y) < 2) return; await finger("touchMove", to); await frames(); }, // Chrome only passes a move on with its next real frame
    jump: async (hold) => { if (hold === on.has(2)) return; if (!hold) return finger("touchEnd", null, 2); const b = await page.locator(".jump").boundingBox(); await finger("touchStart", { x: b.x + b.width / 2, y: b.y + b.height / 2 }, 2); },
    use: async (power, now) => { await thumb.walk(null); if (!now.row.includes(power)) await choose(power); await page.locator(`.slot[data-power=${power}]`).tap(); }, // one tap picks it and uses it
    swing: async () => { await thumb.walk(null); await page.locator(".swing").tap(); },
  };
  // Pick a power without using it: by number if it's in the row, or from the list of them all.
  const choose = async (power) => { const at = (await page.evaluate(() => window.game.row())).indexOf(power); if (at >= 0 && !phone) return page.keyboard.press(`Digit${at + 1}`); await play.press(".all"); await play.press(`.cell[data-power=${power}]`); if ((await page.evaluate(() => window.game.state.selected)) !== power) problems.push(`couldn't choose ${power} from the list`); await play.press(".all"); await tick(2); };
  // From the title to the game. In the main game, Start opens the map, and Go takes you in.
  const begin = async () => { if (phone) await page.locator("#play").tap(); else await page.keyboard.press("Enter"); if (!level) { if (!(await page.locator(".pin").count())) problems.push("the map shows no places"); await note("the map"); if (phone) await page.locator(".map-screen .main").tap(); else await page.keyboard.press("Enter"); } await page.waitForFunction(() => window.game && !window.game.paused); await page.evaluate(() => window.game.pause()); await tick(1); };
  const play = Object.assign(phone ? thumb : keys, { begin }), jumpy = level === "movement_room", moves = level === "element_room", chatty = level === "speech_room", carbon = level === "carbon_room", mine = level === "sodium_room", wired = level === "copper_room", given = level && !jumpy && !chatty; // given: a room where you have every power from the start
  // Turning the view: the player keeps thinking in north and east, so work out what to press from here.
  let quarter = 0; const walk = play.walk; play.walk = (m) => walk(m && toScreen(m, quarter));
  const turn = async () => { await play.jump(false); await play.walk(null); await tick(2); if (phone) await page.locator(".turn").tap(); else await page.keyboard.press("KeyQ"); quarter = (quarter + 1) % 4; await tick(90); if ((await page.evaluate(() => window.game.view.quarter)) !== quarter) problems.push(`turning the view didn't reach quarter ${quarter}`); };
  const turnWhileWalking = async () => { // the other thumb taps Turn, or a finger hits Q: you should keep going the same way in the world
    const at = () => page.evaluate(() => { const p = window.game.state.player; return { x: p.x, z: p.z, q: window.game.view.quarter }; }), a = await at();
    await walk({ x: 1, z: 0 }); await tick(4); const b = await at();
    if (phone) { const r = await page.locator(".turn").boundingBox(); await finger("touchStart", { x: r.x + r.width / 2, y: r.y + r.height / 2 }, 2); await finger("touchEnd", null, 2); await frames();
      const other = await page.evaluate(() => { const s = window.game.state; return window.game.row().find((p) => p !== s.selected); });
      if (other) { const b = await page.locator(`.slot[data-power=${other}]`).boundingBox(); await finger("touchStart", { x: b.x + b.width / 2, y: b.y + b.height / 2 }, 2); await finger("touchEnd", null, 2); await frames(); if (!(await page.evaluate((p) => window.game.state.selected === p, other))) problems.push("a power can't be picked while walking"); }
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
  let triedLocked = false; const quickTaps = async (swimming = false) => { // a locked power does nothing at all, and a second tap soon after a first still counts. Puts the level back afterwards
    const cool = () => page.evaluate(() => window.game.state.cool), tap = async (p) => { const b = await page.locator(`.slot[data-power=${p}]`).boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); };
    await tick(60); await page.evaluate(() => { const g = window.game; window.kept = { blocks: [...g.state.blocks], cells: g.level.cells.map((c) => [c.block, c.bridge]) }; });
    const locked = await page.evaluate(() => window.game.powers.find((p) => !window.game.state.unlocked.includes(p) && document.querySelector(`.slot[data-power=${p}]:not([hidden])`))), open = await page.evaluate(() => window.game.row().filter(window.game.ready));
    if (locked) { triedLocked = true; await tap(locked); await tick(3); if ((await cool()) > 0) problems.push("tapping a locked power used another one"); } if (swimming) return; if (open.length < 2) return problems.push(`not enough powers to tap: ${open}`);
    await tap(open[1]); await tick(6); const before = await cool(); await tap(open[0]); await tick(Math.ceil(before * 60) + 3); if (!(before > 0) || !((await cool()) > 0)) problems.push(`a power tapped soon after another was lost: ${open[1]}, then ${open[0]}, pause ${before}`);
    await page.evaluate(() => { const g = window.game; g.state.blocks = window.kept.blocks; g.level.cells.forEach((c, i) => { [c.block, c.bridge] = window.kept.cells[i]; }); }); await tick(60);
  };
  await open("Play"); await note("title");
  const code = await page.locator("script[src]").getAttribute("src"); if (code.startsWith("assets/") !== dist) problems.push(`this run should play the ${dist ? "build" : "source"}, but the page loaded ${code}`);
  if (jumpy) { await play.press("#title button:text-is('Settings')"); const words = await page.locator(".controls").innerText(); if (!/jump/i.test(words) || /click|study|power/i.test(words)) problems.push(`the controls explain things that aren't in this room: ${words}`); await play.press(".pause .main"); }
  if (other) { const words = await page.locator("#title").innerText(); if (/iron(?!works)/i.test(words)) problems.push(`the title screen still talks about the first material: ${words}`); }
  if ((await page.evaluate(() => Math.round(window.game.view.tilt))) !== 30) problems.push("the camera should start at view 3");
  await play.begin();
  let began = Date.now(), moved = began, spot = "", brought = 0; const places = []; // brought: how many powers you arrived here with. places: the ones you've finished
  const left = new Set(); let was = {}, reloaded = false, now, jumps = 0;
  let works = null; const home = [], holdsSpace = () => page.evaluate(() => { const e = new KeyboardEvent("keydown", { code: "Space", key: " ", repeat: true, bubbles: true, cancelable: true }); document.activeElement.dispatchEvent(e); return e.defaultPrevented; }); // works: how the ironworks went. home: the talks you had when you came back
  for (;;) {
    now = await ask(); const { want } = now;
    if (now.unlocked > (was.unlocked ?? 0)) await note(`unlocked ${now.unlocked}`);
    if (now.blocks && !was.blocks) await note("block raised"); if (now.bridge && !was.bridge) await note("bridge shaped"); if (!now.armoured && was.armoured) await note("armour stripped"); if (now.foe && was.foe === false) await note("enemy beaten"); if (now.gate && !was.gate) await note("gate broken");
    if (given) {
      if (now.unlocked !== (carbon || wired ? 9 : mine ? now.given : moves ? 6 : 3) || now.stats.asked || now.mode === "study") problems.push(`this room should start with every power and no questions: ${now.spot}`);
      if ((moves || carbon || wired || mine) && now.used > (was.used ?? 0)) await note(`used ${now.used}`);
      if ((carbon || wired ? now.used === 2 && !now.air : mine ? now.lamp && now.col > 9 && !now.air && !now.lost : moves ? now.used === 3 && !now.air : now.bridge) && !reloaded) { reloaded = true; await play.walk(null); await open("Continue"); await play.begin(); await tick(30); const back = await ask(); if (back.unlocked !== now.unlocked || (wired ? back.used !== 2 || back.col !== now.col : carbon ? back.used !== 2 : mine ? !back.lit || back.col !== now.col : moves ? back.used !== 3 : !back.bridge)) problems.push(`reloading lost progress: ${JSON.stringify(back)}`); await turn(); await note("reloaded, continued and turned"); was = back; continue; }
    }
    if (jumpy) {
      if (now.air && !now.swim && !was.air) { jumps++; await tick(1, true); const s = await page.evaluate(() => { const { landing } = window.game.view, p = window.game.state.player; return [landing.visible, Math.hypot(landing.position.x - p.x, landing.position.z - p.z)]; }); if (!s[0] || s[1] > 0.001) problems.push(`no landing shadow under the player: ${s}`); if (jumps === 1) await note("in the air"); if (now.col > 20 && !was.pillar) { now.pillar = true; await note("over a pit"); } }
      now.pillar ||= was.pillar; if (now.swim && !was.swim) { await note("swimming"); }
      if (now.lost) problems.push(`fell in at column ${now.col}`);
      if (now.col >= 15 && !now.air && !reloaded) { // change the camera on the way, and come back after a reload
        reloaded = true; await play.jump(false); await play.walk(null); const seenAngles = [], help = page.locator(".help");
        for (const name of ["High", "Middle", "Low"]) { const press = (button) => (phone ? button.tap() : button.click()); await press(help); await press(page.locator('[data-set="camera"] button', { hasText: name })); await press(page.locator(".pause .main")); await tick(90); seenAngles.push(await page.evaluate(() => Math.round(window.game.view.tilt))); await note(`camera at ${seenAngles.at(-1)} degrees`); }
        if (new Set(seenAngles).size !== 3) problems.push(`expected three camera angles, got ${seenAngles}`);
        const col = (await ask()).col; await open("Continue"); await play.begin(); quarter = 0; await tick(30); const back = await ask(); if (back.col !== col) problems.push(`reloading moved the player from column ${col} to ${back.col}`); await note("reloaded and continued"); await lookRound(); await turn(); was = back; continue; // the rest of the room is played from the side
      }
    }
    if (now.cover === "fell") { await play.press(".fell .main"); continue; }
    // Leave in the middle of a lesson, a question or a talk: you come back to exactly the same place.
    const middle = now.mode === "study" && (await page.evaluate(() => { const s = window.game.state, q = s.study.question; return `${s.study.phase} ${s.learned.length} ${s.stats.asked} ${q?.id} ${q?.options} ${q?.picked}`; })), stage = middle ? middle.split(" ")[0] + (now.stats.wrong ? " after a wrong answer" : "") : now.line;
    if (stage && !left.has(stage)) {
      left.add(stage); await play.walk(null); await note(`left in the middle of: ${stage}`); await open("Continue"); await play.begin(); quarter = 0; const back = await ask(), again = now.mode === "study" && (await page.evaluate(() => { const s = window.game.state, q = s.study?.question; return `${s.study?.phase} ${s.learned.length} ${s.stats.asked} ${q?.id} ${q?.options} ${q?.picked}`; }));
      if (back.mode !== now.mode || back.line !== now.line || back.seen !== now.seen || again !== middle) problems.push(`reloading in the middle of ${stage} came back to ${back.mode} ${back.line} ${again}, not ${middle}`); was = back; continue;
    }
    if (now.cover === "finale") { // home, and the end of the story so far
      home.push(...(await page.evaluate(() => window.game.state.seen.filter((id) => ["oasis.home", "oasis.fire"].includes(id))))); await play.walk(null); await tick(20); await note("home by the fire"); await play.press(".finale button:not(.main)"); await note("back on the map"); break;
    }
    if (now.seen > (was.seen ?? now.seen)) { await open("Continue"); await play.begin(); quarter = 0; await tick(30); const back = await ask(); if (back.seen !== now.seen || (back.mode === "talk" && back.line !== now.line)) problems.push("a talk played again after a reload"); }
    was = now;
    if (now.line && now.place === "lake" && !(now.away?.place === "memory" && now.away.drawn)) problems.push(`the memory has no picture: ${JSON.stringify(now.away)}`); if (!now.line && now.away) problems.push("the memory's picture stayed behind");
    if (now.mode === "won") {
      places.push(now.place); const shore = now.place === "lake"; if (level || other) break;
      if (now.place === "iron_01") { // finished, so walk home
        works = now; await play.jump(false); await play.walk(null); await tick(20); await note("the end"); if (!(await holdsSpace())) problems.push("holding Space into the end would press its first button"); await play.press(".end .main"); await page.waitForFunction(() => window.game?.level.id === "oasis" && !window.game.paused); await page.evaluate(() => { window.game.pause(); window.memo = {}; }); await tick(5); await note("back at the oasis");
        reloaded = true; quarter = 0; was = {}; began = moved = Date.now(); continue;
      } // on from the lake to the oasis, and from there to the ironworks, with everything you learned
      const who = await page.evaluate(() => window.game.state.people); if (now.stats.firstTry !== 8 || now.stats.wrong !== 1 || now.unlocked !== brought + 3 || (shore ? now.seen !== 1 || who : now.seen < 7 || who !== "kabilas")) problems.push(`the score is wrong: ${now.place} ${who} ${now.spot} ${now.seen} ${JSON.stringify(now.stats)}`);
      await play.jump(false); await play.walk(null); await tick(20); await note(shore ? "out of the lake" : "the trail east"); const next = shore ? "oasis" : "iron_01"; await play.press(".end .main"); // the lake leads straight on. From the oasis, the map has the new place picked
      if (!shore) { if ((await page.locator('.pin[aria-pressed="true"]').getAttribute("data-place")) !== "ironworks") problems.push("the map didn't pick the new place"); await note("a new place on the map"); await play.press(".map-screen .main"); }
      await page.waitForFunction((next) => window.game?.level.id === next && !window.game.paused, next); await page.evaluate(() => { window.game.pause(); window.memo = {}; }); await tick(5);
      brought = now.unlocked; reloaded = false; quarter = 0; was = {}; began = moved = Date.now(); if ((await ask()).unlocked !== brought) problems.push("your powers didn't come with you"); if ((await page.evaluate(() => window.game.state.people)) !== who) problems.push("who you are didn't come with you"); continue;
    }
    if (`${now.spot} ${now.line}` !== spot) { spot = `${now.spot} ${now.line}`; moved = Date.now(); } // the next line of a talk is progress too
    if (Date.now() - moved > 20000) throw new Error(`no progress for 20 seconds at ${spot}, wanting ${JSON.stringify(want)}`);
    if (Date.now() - began > 240000) throw new Error(`took longer than 4 minutes, at ${spot}, wanting ${JSON.stringify(want)}`);
    if (want.stuck) throw new Error(want.stuck);
    if (!level && now.unlocked === brought + 2 && now.mode === "play" && !reloaded) { // walk away and come back
      reloaded = true; await play.walk(null); await tick(20); if (phone) await quickTaps(now.place === "lake"); const spotWas = (await ask()).col; await open("Continue"); await play.begin(); quarter = 0; await tick(30);
      const back = await ask(); if (back.unlocked !== brought + 2 || (now.place !== "iron_01" && !other ? back.col !== spotWas : !back.blocks)) problems.push(`reloading lost progress: ${JSON.stringify(back)}`); await note("reloaded and continued"); await lookRound(); await turn(); await turn(); continue; // then from behind
    }
    await play.walk(want.move && (want.move.x || want.move.z) ? want.move : null); await play.jump(!!want.move?.jump);
    if (want.study) await play.study(); else if (want.test !== undefined) await play.test(want.test); else if (want.answer !== undefined) await play.answer(want.answer); else if (want.next) await play.next(); else if (want.talk !== undefined) await play.talk(want.talk); else if (want.use) await play.use(want.use, now); else if (want.swing) await play.swing(now);
    await tick();
  }
  await play.jump(false); await play.walk(null); if (!works) { await tick(20); await note("the end"); }
  if (!works && !(await holdsSpace())) problems.push("holding Space into the end would press its first button");
  if (!level) for (const s of ["tests", "quiz"]) if (![...left].some((l) => l.startsWith(s))) problems.push(`never left in the middle of a lesson's ${s}`);
  if (!level && !other && places.join() !== "lake,oasis,iron_01") problems.push(`played ${places}`);
  if (!level && !other && home.join() !== "oasis.home,oasis.fire") problems.push(`coming home went ${home}`); if (works) now = works;
  const s = now.stats; console.log(`  finished: ${JSON.stringify({ time: Math.round(s.time), firstTry: s.firstTry, wrong: s.wrong, falls: s.falls })}`);
  if (wired ? !(now.used === 3 && now.foe && reloaded) : carbon ? !(now.used >= 5 && now.foe && reloaded) : mine ? !(MINE.every(id => s.used.includes(id)) && reloaded) : moves ? !(now.used === 7 && reloaded) : given ? !(now.bridge && now.gate && now.foe && reloaded) : jumpy ? jumps < 5 : chatty ? now.seen !== 2 : s.firstTry !== 8 || s.wrong !== 1) problems.push(`the score is wrong: ${JSON.stringify(s)}`);
  if (!level) { // the main game keeps what you did: back to the map, and in again
    if (works) await play.press('.pin[data-place="ironworks"]'); else { await play.press(".end .main"); await note("back on the map"); } await play.press(".map-screen .main"); await page.waitForFunction(() => window.game && !window.game.paused); await page.evaluate(() => window.game.pause()); await tick(5);
    if (phone && !triedLocked) problems.push("never tapped a locked power"); const kept = () => page.evaluate((n) => { const g = window.game, s = g.state; return s.mode === "play" && s.unlocked.length === n && g.level.cells.some((c) => c.bridge) && s.enemies.every((e) => !e.alive) && Math.hypot(s.player.x - g.level.start.x, s.player.z - g.level.start.z) < 0.5; }, brought + 3);
    if (!(await kept())) problems.push("going back in after finishing lost something"); await note("in again"); await open("Start"); await play.begin(); if (!(await kept())) problems.push("reloading after finishing lost something");
  } else if (await page.evaluate(() => localStorage.getItem("save/" + window.game.level.id))) problems.push("a finished room left its save behind");
  if (level) { const old = await page.evaluateHandle(() => window.game); await play.press(".end .main"); await page.waitForFunction((old) => window.game !== old, old, { timeout: 10000 }).catch(() => {}); } if (level && (await page.evaluate(() => window.game.pause()), true) && (await page.evaluate(() => window.game.state.unlocked.length !== window.game.level.given.length || window.game.level.cells.some((c) => c.bridge || c.broken) || !["play", ...(window.game.level.scenes.some((o) => o.when === "arrive") ? ["talk"] : [])].includes(window.game.state.mode)))) problems.push("Play again didn't start a fresh game");
} catch (e) { failed = e; if (shots) await page.screenshot({ path: `${shots}/failed.png` }).catch(() => {}); }
await close();
if (failed) problems.push(failed.message);
console.log(problems.length ? `FAILED\n${problems.join("\n")}` : "PASSED: finished the game with no errors, and nothing loaded from outside");
process.exit(problems.length ? 1 : 0);
