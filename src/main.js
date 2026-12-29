import { storey, packFloor, ride, departure } from "./storeys.js";
// Loads the data, keeps the trip and its saves, runs the loop, and passes messages between the rules, the view, the interface and the sound.
import { createGame, checkMaterial, checkLevel, parseLevel, readSave, NO_MATERIAL } from "./rules.js";
import { expandLevel } from "./authoring.js";
import { newJourney, readJourney, fromOldSave, keepPlace, openPlace, startOver, showPlaces } from "./journey.js";
import { createView } from "./render.js";
import { createUI } from "./ui.js";
import { ANGLES } from "./screens.js";
import { createMapScreen } from "./map.js";
import { createSound } from "./sound.js";
import { createTouch } from "./touch.js";
import { createSteering } from "./turn.js";
import { createLayout } from "./layout.js";
import { createArt, paintFaces, wide, sure, clock } from "./dom.js";
import { SORTS } from "./order.js";

// Only the title tap has permission to enter fullscreen. Stay in the game if the browser refuses.
function fillPhone() {
  if (!layout.touch || document.fullscreenElement || document.webkitFullscreenElement || navigator.standalone || matchMedia("(display-mode: standalone)").matches) return;
  const root = document.documentElement;
  try {
    if (root.requestFullscreen && document.fullscreenEnabled !== false) root.requestFullscreen({ navigationUI: "hide" }).catch(() => {});
    else if (document.webkitFullscreenEnabled) root.webkitRequestFullscreen?.()?.catch?.(() => {});
  } catch { /* The page can still play in a tab. */ }
}

const stage = document.getElementById("stage"), picture = document.getElementById("picture"), title = document.getElementById("title"), playButton = document.getElementById("play"), titleButtons = playButton.parentElement;
// Keep the data this copy of the game opened, even if a new build replaces it during play.
const loaded = new Map();
async function load(name) {
  if (!loaded.has(name)) {
    const r = await fetch(new URL(`../data/${name}.json`, import.meta.url));
    if (!r.ok) throw new Error(`data/${name}.json didn't load (${r.status})`);
    const data = await r.json();
    loaded.set(name, /^(levels|scenes)\//.test(name) ? expandLevel(data, await load("shared")) : data); // from the way it was written to the way the game reads it
  }
  return loaded.get(name);
}
// Everything is kept in this browser. Private windows can refuse, and then the title says so.
const store = { works: true, locked: false, // locked: another tab has the newer save
  get: (k) => { try { return localStorage.getItem(k); } catch { store.works = false; return null; } }, set: (k, v) => { if (store.locked && k.startsWith("save/")) return; try { if (v === null) localStorage.removeItem(k); else { localStorage.setItem(k, v); store.works = true; } } catch { store.works = false; } } };
store.set("saving", "yes"); store.set("saving", null);
const keepStorage = () => { try { navigator.storage?.persist?.().catch(() => {}); } catch { /* it's only a wish: ask the browser not to clear our saves when it runs short of room */ } };
const KEYS = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const SAVES_ON = new Set(["study", "test", "right", "wrong", "unlock", "talk", "line", "talked", "block", "lowered", "bridge", "strip", "gate", "crumble", "breach", "cooled", "thawed", "tankburst", "wilt", "withered", "cut", "mark", "back", "split", "uncover", "char", "burned", "enemy_down", "respawn", "won", "started"]);
const QUALITY = [[0.75, 512, false], [1, 1024, false], [1.5, 1024, false], [2, 1024], [2, 2048]]; // how sharp, how fine the shadows are, and whether your lamp is a real light: steps down by itself on a slow device
const FREEZE = { clang: 0.04, hit: 0.07, strip: 0.09, crash: 0.09, hurt: 0.08, crumble: 0.06, cut: 0.05, enemy_down: 0.12, flare: 0.07, split: 0.07, uncover: 0.09, splosh: 0.07 };
const JOURNEY = "save/game", calm = matchMedia("(prefers-reduced-motion: reduce)");

const layout = createLayout(matchMedia("(hover: none) and (pointer: coarse)").matches), sound = createSound(store.get("sound") !== "off");
const oneOf = (list, value, other) => (list.includes(value) ? value : other), listIn = (text) => { try { const v = JSON.parse(text); return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []; } catch { return []; } };
const settings = { hints: oneOf(["A few seconds", "Always on", "Off"], store.get("hints"), "A few seconds"), camera: ANGLES[store.get("camera") ?? 2] ?? "Low", sound: sound.on ? "On" : "Off", sort: oneOf(SORTS, store.get("sort"), "Element"), mine: listIn(store.get("mine")) };

const lastPress = { x: 0, y: 0, time: -Infinity }, shut = { x: 0, y: 0, time: -Infinity }, closed = () => Object.assign(shut, lastPress); // where the last press was, and where the one that closed a panel was. Kept from one place to the next

// One level, from the moment it's loaded until it's closed. where: what the rest of the page does for it.
function run(content, { save, carried }, where) {
  const { level: levelData, material, metrics, powers, sprites, people, materials, art, looks, places } = content;
  const stop = new AbortController(), listen = (on, type, fn, more = {}) => on.addEventListener(type, fn, { signal: stop.signal, ...more });
  const canvas = document.createElement("canvas"); canvas.id = "view"; canvas.setAttribute("aria-label", "The game"); canvas.tabIndex = -1; picture.prepend(canvas);
  const game = createGame({ levelData, material, materials: Object.keys(materials), metrics, save, carried }), { state } = game, view = createView(canvas, game, sprites, ANGLES.indexOf(settings.camera), looks, people);
  const keys = new Set(), steer = createSteering(), pointer = { x: 0, y: 0, used: false };
  let cover = "title", behind = null, wanted = 0, wantedPower = null, slash = 0, slashWith = "pointer", lastUsed = null, aimWith = "pointer", freeze = 0, now = 0, last = 0, frame = 0, saveIn = 3, aim = null; // cover: what's in front of the game, which stops it. behind: what's under that
  const jump = { keys: false, thumb: false, pressed: false }; // pressed stays on until a step has seen it, so a very quick tap still counts
  const onTitle = () => cover === "title" || behind === "title", paused = () => cover !== null, playing = () => !paused() && state.mode === "play", focus = () => canvas.focus({ preventScroll: true });
  const keep = () => { if (cover !== "lift") where.keep(game.toSave(), state.mode === "won"); };
  const put = (next) => { cover = next; dress(); };
  function dress() { // style.css gives the picture and the panel their places from these
    const scene = onTitle() ? "title" : { study: "study", talk: "talk" }[state.mode] ?? "play", d = document.body.dataset; if (d.scene !== scene) d.scene = scene;
    const asks = String(!!game.lineNow()?.choices); if (d.asks !== asks) d.asks = asks; ui.hud.show(scene === "play"); ui.hud.rest(cover !== null && cover !== "powers");
  }

  // Some talks happen somewhere else, like a memory. That place gets a picture of its own over this one, for as long as the talk lasts.
  let away = null;
  const veil = document.createElement("div"); veil.className = "veil"; veil.setAttribute("aria-hidden", "true"); picture.append(veil);
  const fade = () => { veil.classList.remove("lift"); void veil.offsetWidth; veil.classList.add("lift"); };
  function goAway() {
    const place = !onTitle() && state.talk?.scene.place; if (away?.place === place || (!away && !place)) return;
    away?.view?.dispose(); away?.canvas.remove(); away = null; fade(); if (!place) return;
    const canvas = document.createElement("canvas"); canvas.className = "elsewhere"; canvas.setAttribute("aria-hidden", "true"); picture.insertBefore(canvas, veil); away = { place, canvas, view: null };
    try {
      const pictureGame = createGame({ levelData: places[place], metrics });
      // A cutaway only draws. Follow the main game’s discoveries without opening a new WebGL context per line.
      pictureGame.state.seen = state.seen;
      away.view = createView(canvas, pictureGame, sprites, 0, looks, people); away.view.setQuality(...QUALITY[Math.min(quality, 3)]); away.view.setCalm(calm.matches); } catch (e) { console.error(e); } // without a picture, the words still work
  }
  let quality = layout.touch ? 3 : 4; view.setQuality(...QUALITY[quality]);
  let eaten = false;
  const act = {
    chart: where.chart, trip: where.trip, paused,
    hoist: levelData.hoist && (() => act.ride(levelData.hoist.floor)),
    auto: () => { if (!playing()) return; sound.wake(); use("closest"); },
    slot: (p) => { if (cover === "powers") { act.select(p); return ui.drawPowers(true); } if (!playing() || !act.select(p)) return; if (!game.ready(p)) ui.whyNot(p); else if (layout.touch) act.auto(); }, // a thumb picks a power and uses it in one tap. With a mouse you still have to point
    swing: () => { if (!playing()) return; sound.wake(); swing("closest"); },
    swap: () => {
      if (!playing() || !game.swapHand()) return;
      slash = 0; wanted = 0;
      ui.hud.answer(state.hand === "glove" && !state.stats.used?.includes("gather") ? game.goal() : game.level.lines[state.hand]);
      ui.update(0, true); keep();
    },
    gather: (at) => {
      if (!playing() || state.hand !== "glove") return;
      const patch = game.patchAt(at);
      if (!patch) return ui.hud.answer(game.level.lines.empty);
      letGo(); thumb.rest(); keys.clear(); put("gather"); ui.drawGather(patch);
    },
    take: (patch, id) => {
      if (cover !== "gather") return;
      const n = game.gather(patch, id);
      act.back(); keep();
      const left = metrics.carry - Object.values(state.inventory).reduce((a, b) => a + b, 0);
      ui.hud.answer(n ? game.level.lines.taken.replace("{count}", n).replace("{name}", materials[id].name.toLowerCase()).replace("{left}", left) : game.level.lines.full);
    },
    select: (p) => { const did = game.select(p); if (did) sound.wake(); return did; },
    ride: async (to) => {
      const finish = state.mode === "won" && levelData.hoist?.floor === to;
      if (!game.level.building || !(finish || (playing() && game.atLift()?.to === to) || (cover === "menu" && game.level.building.express))) return;
      letGo(); keys.clear(); thumb.rest(); ui.drawMenu(null); put("lift");
      try {
        sound.handle({ type: "lift" });
        await where.ride(to, game.toSave(), finish);
      } catch (e) {
        console.error(e);
        if (stop.signal.aborted) return fault("The lift stopped. Reload the page to return to your last save.");
        put("stopped"); ui.drawLiftError(to, finish);
      }
    },
    openStudy: () => { if (playing() && game.atLift()) return act.ride(game.atLift().to); if (playing() && game.openStudy()) { sound.wake(); letGo(); ui.drawStudy(); dress(); } },
    runTest: (t) => { game.runTest(t); ui.drawStudy(true); },
    startQuiz: () => { if (game.startQuiz()) { keep(); ui.drawStudy(); } },
    answer: (i) => { if (game.answer(i) !== null) ui.drawStudy(); },
    next: () => { game.next(); ui.drawStudy(); keep(); },
    closeStudy: () => { game.closeStudy(); closed(); ui.drawStudy(); dress(); focus(); keep(); },
    talk: (pick) => { sound.wake(); game.talkOn(pick); if (state.mode !== "talk") closed(); else ui.drawTalk(); /* now, not next frame, so a slow phone can't take a double tap as two */ }, skip: () => { game.skipTalk(); closed(); },
    menu: (tab = "Game") => { if (!playing()) return; letGo(); put("menu"); ui.drawMenu(tab); },
    settings: () => { behind = "title"; put("menu"); ui.drawMenu("Game", true); },
    powers: () => { if (cover === "powers") return act.back(); if (!playing() || !state.unlocked.length) return; letGo(); put("powers"); ui.drawPowers(true); },
    back: () => { closed(); ui.drawMenu(null); ui.drawPowers(false); ui.clear(); put(behind); behind = null; if (cover === "title") titleButtons.querySelector("button")?.focus({ preventScroll: true }); else focus(); },
    jump: (on) => { if (!on) { jump.thumb = false; return; } if (!playing()) return; sound.wake(); jump.thumb = jump.pressed = true; },
    angle: (n) => act.set({ camera: ANGLES[n] }),
    turn: () => { if (!playing()) return; sound.wake(); view.turn(); },
    set: (more) => {
      Object.assign(settings, more);
      if (more.camera) { view.setAngle(ANGLES.indexOf(more.camera)); store.set("camera", String(ANGLES.indexOf(more.camera))); }
      if (more.sound) { sound.wake(); if (sound.on !== (more.sound === "On")) sound.toggle(); store.set("sound", more.sound === "On" ? "on" : "off"); }
      for (const k of ["hints", "sort"]) if (more[k]) store.set(k, more[k]); if (more.mine) store.set("mine", JSON.stringify(more.mine));
    },
    redraw: () => { ui.drawTalk(); dress(); }, // for tests, after they've put a talk on
    leave: () => { game.leavePatches(); keep(); where.title(); }, map: () => { game.leavePatches(); keep(); where.map(); }, restart: () => where.restart(), onward: where.onward && (() => { closed(); return where.onward(); }), storyRead: () => { game.storyRead(); keep(); }, // onward: the place you walk straight into from here, if there is one
    summary: () => {
      const s = state.stats, marks = Object.entries(s.marks).map(([k, t]) => `  ${clock(t)} ${k.replace(":", " ")}`), { lessons } = ui;
      return [`${levelData.title}: ${state.mode === "won" ? `finished in ${clock(s.time)}` : `not finished yet, ${clock(s.time)} so far`}`, ...(lessons.length ? [`Right first try: ${s.firstTry} of ${lessons.flatMap((l) => l.facts).length}`, `Missed: ${s.missed.join(", ") || "none"}`] : [`Camera: view ${view.angle + 1}`]), `Falls: ${s.falls}`, "Reached:", ...marks].join("\n");
    },
  };
  const ui = createUI({ stage, game, powers, people, materials, art, settings, layout, act });

  // ----- keyboard and mouse -----
  const use = (how) => { wanted = state.selected === "block" && lastUsed === "block" ? 0.2 : Math.min(how === "pointer" ? 0.9 : Infinity /* a pointer moves on, so don't keep it waiting */, Math.max(0.6, state.cool + 0.2)); aimWith = how; wantedPower = state.selected; }; // a click during the pause between uses waits its turn, except that a double click shouldn't raise a block and lower it again
  const swing = (how) => {
    if (state.hand === "glove") return act.gather(how === "pointer" ? patchPoint(pointer) : null);
    slash = Math.max(0.3, state.swung + 0.2); slashWith = how;
  };
  const patchPoint = ({ x, y }) => {
    const walls = game.level.deposits.filter((c) => c.kind === "wall").map((c) => ({ x: c.x, z: c.z, low: state.player.ground, high: c.height, half: .55 }));
    return view.thingAt(x, y, walls) ?? view.groundAt(x, y) ?? { x: -1, z: -1 };
  };
  const aimPoint = (what = state.selected) => { const p = state.player, at = pointer.used && (view.thingAt(pointer.x, pointer.y, game.aimable(what)) ?? view.groundAt(pointer.x, pointer.y)); return at || { x: p.x + p.look.x * 1.5, z: p.z + p.look.z * 1.5 }; };
  listen(window, "keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (cover === "gather") {
      if (e.code === "Escape" && !e.repeat) { e.preventDefault(); act.back(); }
      return;
    }
    if (KEYS[e.code]) keys.add(e.code); // always track what's held, so walking carries on after a panel closes
    const digit = /^(Digit|Numpad)([1-6])$/.exec(e.code)?.[2] - 1;
    if (e.repeat && (e.code === "Enter" || e.code === "Space")) return e.preventDefault(); // still held from before a panel opened: that mustn't press its button
    if (cover === "title") return;
    if (cover === "menu" || cover === "powers") {
      if (e.repeat) return; if (e.code === "Escape" || (e.code === "KeyH" && cover === "menu") || (e.code === "Tab" && cover === "powers")) { e.preventDefault(); act.back(); } else if (cover === "powers" && ui.hud.row()[digit]) act.slot(ui.hud.row()[digit]);
      return;
    }
    if (paused()) return;
    if (state.mode === "study" || state.mode === "talk") {
      if (e.repeat) return;
      if (e.code === "Escape" && state.mode === "study") { e.preventDefault(); return act.closeStudy(); }
      if (digit >= 0) ui.press(digit);
      return;
    }
    if (KEYS[e.code]) e.preventDefault();
    else if (e.repeat) return;
    else if (e.code === "Escape" || e.code === "KeyH") act.menu();
    else if (e.code === "Tab") { e.preventDefault(); act.powers(); }
    else if (e.code === "KeyE") act.openStudy();
    else if (e.code === "KeyM") act.set({ sound: settings.sound === "On" ? "Off" : "On" });
    else if (e.code === "Space" && !(e.target instanceof HTMLButtonElement)) { sound.wake(); jump.keys = jump.pressed = true; e.preventDefault(); }
    else if (e.code === "KeyF") act.auto();
    else if (e.code === "KeyV") act.swing();
    else if (e.code === "KeyX") act.swap();
    else if (e.code === "KeyQ") act.turn();
    else if (e.code === "KeyR" && game.level.testRoom) act.restart();
    else if (ui.hud.row()[digit]) act.select(ui.hud.row()[digit]);
  });
  listen(window, "keyup", (e) => { keys.delete(e.code); if (e.code === "Space") jump.keys = false; });
  const letGo = () => { jump.keys = jump.thumb = jump.pressed = false; wanted = slash = 0; };
  listen(window, "blur", () => { keys.clear(); letGo(); });
  const track = (e) => { const r = canvas.getBoundingClientRect(); Object.assign(pointer, { x: e.clientX - r.left, y: e.clientY - r.top, used: true }); };
  const setTouch = (on) => { layout.setTouch(on); game.lighten(on); if (!on) thumb.rest(); };
  const thumb = createTouch({ pad: ui.hud.pad, stick: ui.hud.stick, canvas, layout, listen, tap: (at) => { if (!playing()) return; if (state.hand === "glove") return act.gather(patchPoint(at)); if (!state.selected) return; const spot = view.groundAt(at.x, at.y), e = spot && state.enemies.filter((o) => o.alive).find((o) => Math.hypot(o.x - spot.x, o.z - spot.z) < 1.1); Object.assign(pointer, e ? view.screenAt(e.x, e.z) : at, { used: true }); sound.wake(); use("pointer"); } });
  window.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") setTouch(true); }, { signal: stop.signal, capture: true }); // before any button hears it, so the first tap already counts as one
  listen(window, "pointermove", (e) => { if (e.pointerType === "mouse") { if (e.movementX || e.movementY) setTouch(false); track(e); } });
  setTouch(layout.touch);
  // The second half of a double tap on a button that closed its panel would land on whatever was behind it. Only that same spot is ignored.
  listen(window, "pointerdown", (e) => { eaten = e.pointerType !== "mouse" && e.timeStamp - shut.time < 450 /* when they were pressed, however late a slow phone gets to them */ && Math.hypot(e.clientX - shut.x, e.clientY - shut.y) < 40; if (eaten) e.stopPropagation(); else { Object.assign(lastPress, { x: e.clientX, y: e.clientY, time: e.timeStamp }); shut.time = -Infinity; /* a press anywhere else means it wasn't a double tap */ } }, { capture: true });
  listen(window, "click", (e) => { if (eaten && e.detail) { eaten = false; e.preventDefault(); e.stopPropagation(); } }, { capture: true });
  // Left button: what you hold. Right button: the chosen power. Pressing one while the other is held arrives as a move, not a press.
  const press = (e) => {
    if (e.pointerType !== "mouse" || ![0, 2].includes(e.button) || !(e.buttons & (e.button ? 2 : 1))) return;
    track(e); if (!playing()) return;
    sound.wake(); focus(); if (e.button === 0 && !e.ctrlKey) swing("pointer"); else use("pointer"); // on a Mac, holding Control makes it a right click
  };
  listen(canvas, "pointerdown", press); listen(canvas, "pointermove", press);
  listen(stage, "contextmenu", (e) => { if (!e.target.closest(".menu, .over, .title")) e.preventDefault(); });
  listen(document, "visibilitychange", () => { if (document.hidden) { keys.clear(); letGo(); if (!onTitle()) keep(); } });
  listen(window, "pagehide", () => { if (!onTitle()) keep(); });
  listen(canvas, "webglcontextlost", (e) => { e.preventDefault(); keep(); fault("The graphics stopped. Reload the page to carry on from your last save."); });

  // ----- the loop -----
  function advance(dt, show = true) {
    now += dt; const running = playing();
    const move = { x: 0, z: 0 }; for (const k of keys) { move.x += KEYS[k][0]; move.z += KEYS[k][1]; }
    move.x = Math.sign(move.x) || thumb.move.x; move.z = Math.sign(move.z) || thumb.move.z;
    Object.assign(move, steer(move, view.quarter)); // even while paused, so letting go behind a panel counts
    if (!paused()) {
      if (freeze > 0) freeze -= dt; // a blow that lands stops the world for a blink, which is what makes it feel heavy
      else for (let left = dt; left > 1e-6; left -= 1 / 60) { game.step(Math.min(left, 1 / 60), { ...move, jump: jump.keys || jump.thumb || jump.pressed, press: jump.pressed }); jump.pressed = false; }
    }
    const armed = playing() && state.selected;
    if (wantedPower !== state.selected) wanted = 0; // choosing another power isn't asking for it
    if (wanted > 0) { if (armed && state.cool <= 0 && game.usePower(state.selected, aimWith === "closest" ? game.autoAim(state.selected) : aimPoint())) { lastUsed = state.selected; wanted = 0; } else wanted -= dt; } // refused in the middle of a dash or a knock: keep trying until it runs out
    if (slash > 0) { if (playing() && game.swing(slashWith === "closest" ? game.swingAim() : aimPoint(state.hand))) slash = 0; else slash -= dt; }
    aim = armed && state.hand !== "glove" ? game.target(state.selected, layout.touch ? game.autoAim(state.selected) : aimPoint()) : null;
    let save = false;
    for (const e of game.takeEvents()) {
      view.handle(e); sound.handle(e); ui.handle(e); save ||= SAVES_ON.has(e.type); freeze = Math.max(freeze, FREEZE[e.type] ?? 0);
      if (e.type === "won") { put("end"); ui.drawEnd(); } else if (e.type === "respawn") { letGo(); put("fell"); ui.drawFell(); } else if (e.type === "talk") letGo(); else if (e.type === "talked") focus();
    }
    if (cover === null && game.storyEnds()) { letGo(); put("finale"); ui.drawFinale(); } // it waits for you, even if you left before reading it
    if (save || (saveIn -= dt) <= 0) { saveIn = 3; if (save || !paused()) keep(); }
    const seen = show && cover !== "menu" && !where.mapOpen(); dress(); goAway(); view.draw(dt, now, aim, cover === "title" || behind === "title", seen && !away?.view); away?.view?.draw(dt, now, null, false, seen); ui.update(dt, running);
  }
  let slow = 0, counted = 0;
  const tick = (t) => { frame = requestAnimationFrame(tick); const gap = t - (last || t); if (gap < 400) { slow += gap; if (++counted === 50) { if (slow / counted > 27 && quality > 0) view.setQuality(...QUALITY[--quality]); slow = counted = 0; } } const dt = Math.min(0.1, (t - (last || t)) / 1000); last = t; advance(dt); };
  view.setCalm(calm.matches); listen(calm, "change", () => view.setCalm(calm.matches));
  dress(); frame = requestAnimationFrame(tick);

  const begin = () => { sound.wake(); keepStorage(); title.hidden = true; put(null); (stage.querySelector(".study:not([hidden]) .main, .talk:not([hidden]) button") ?? canvas).focus({ preventScroll: true }); };
  // For tests: read the state, find things on screen, and step the clock by hand.
  window.game = { ...game, view, act, layout, begin, advance, row: () => ui.hud.row(), pause: () => cancelAnimationFrame(frame), get aim() { return aim; }, get away() { return away; }, get paused() { return paused(); }, get cover() { return cover; } };
  return { begin, keep, settings: act.settings, get level() { return levelData.id; }, get won() { return state.mode === "won"; }, get playing() { return !onTitle(); }, snapshot: () => where.snapshot(game.toSave(), state.mode === "won"), toTitle: () => { ui.drawMenu(null); ui.drawPowers(false); ui.clear(); behind = null; put("title"); }, close() { cancelAnimationFrame(frame); stop.abort(); ui.remove(); away?.view?.dispose(); away?.canvas.remove(); veil.remove(); view.dispose(); canvas.remove(); } };
}

function fault(text) { for (const old of stage.querySelectorAll(".fault")) old.remove(); const p = document.createElement("p"); p.className = "fault"; p.setAttribute("role", "alert"); p.textContent = text; stage.append(p); if (store.locked) return; playButton.textContent = "Can't start"; playButton.disabled = true; }

async function boot(hot = {}) {
  const guard = (fn) => async (...args) => { try { return await fn(...args); } catch (e) { console.error(e); fault(`The game couldn't start: ${e.message}. It needs a browser with WebGL 2 turned on.`); } };
  await guard(async () => {
    const [setup, metrics, powers, sprites, chart, people, looks] = await Promise.all(["game", "metrics", "powers", "sprites", "map", "people", "looks"].map(load)), art = createArt(sprites), rooms = (setup.test_rooms ?? []).flatMap(room => [room, ...(room.shortcuts ?? []).map(stop => ({ ...room, ...stop }))]), materials = Object.fromEntries(await Promise.all((setup.materials ?? []).map(async (id) => [id, await load(`materials/${id}`)]))) /* you can carry some from anywhere */; paintFaces(document.documentElement);
    const powerIds = Object.keys(powers), placeIds = chart.places.map((p) => p.id), placeOf = (levelId) => chart.places.find((p) => p.level === levelId)?.id, levelOf = (id) => chart.places.find((p) => p.id === id)?.level;
    const old = `save/${setup.old_level}`, kept = readJourney(hot?.trip ? JSON.stringify(hot.trip) : store.get(JOURNEY), chart.start, placeIds, powerIds, setup.legacy_supply, metrics.carry) ?? fromOldSave(hot?.save ? JSON.stringify(hot.save) : store.get(old), setup.old_level, chart.start, powerIds, placeOf(setup.old_level));
    let trip = showPlaces(kept ?? newJourney(chart.start), chart) /* a place added since the save was made shows up too */, current = null, room = null, busy = false; const keepTrip = () => store.set(JOURNEY, JSON.stringify(trip)); if (kept) { keepTrip(); store.set(old, null); }
    const known = (s) => (s && Array.isArray(s.unlocked) && s.unlocked.every((p) => powerIds.includes(p)) ? s : null);
    // Two tabs would overwrite each other's saves, so the one that didn't save last stops.
    addEventListener("storage", (e) => { if (store.locked || performance.now() < 4000 /* the page this one replaced, saying goodbye */ || !e.key?.startsWith("save/") || e.key !== (room ? `save/${room.level}` : JOURNEY)) return; store.locked = true; fault("The game is being played in another tab. Reload this page to carry on here."); });
    const started = () => Object.keys(trip.places).length > 0;

    async function open(levelId, arrival = null) {
      // A story preview uses the same level as the campaign with its own save and starting powers.
      const preview = rooms.find((r) => r.level === levelId)?.source;
      const source = await load(`levels/${preview ?? levelId}`);
      const key = "save/" + levelId, inRoom = rooms.find((r) => r.level === levelId) ?? null;
      const entry = inRoom ? { save: known(arrival ?? readSave(store.get(key), levelId)), carried: null } : openPlace(arrival ? keepPlace(trip, arrival, chart) : trip, levelId);
      const level = storey(source, entry.save, preview && inRoom, levelId);
      const material = level.material ? await load(`materials/${level.material}`) : NO_MATERIAL;
      // The whole building travels together. No network requests between landings.
      const scenes = [source, ...(source.upper ?? [])].flatMap((floor) => floor.scenes ?? []);
      const places = Object.fromEntries(await Promise.all([...new Set(scenes.map((s) => s.place).filter(Boolean))].map(async (id) => [id, await load(`scenes/${id}`)])));
      const problems = checkMaterial(material); if (problems.length) throw new Error(problems[0]);
      if (!checkLevel(parseLevel(level, material), metrics).ok) throw new Error(`the level "${level.id}" can't be finished`);
      current?.close(); current = null; room = inRoom;
      const leads = inRoom ? null : chart.places.find((p) => p.level === levelId)?.leads_to;
      const where = {
        onward: leads && once(guard(async () => { current.keep(); await enter(levelOf(leads)); })),
        chart, trip: () => (inRoom ? null : trip), title: showTitle, map: showMap, mapOpen: () => map.isOpen,
        snapshot: (save, won) => departure(source, level, entry.save, save, won),
        ride: once(async (to, snapshot, finish) => {
          // Keep the departure until the new floor has opened successfully.
          const saved = where.keep(snapshot, finish);
          const travel = finish ? saved : ride(source, saved, to);
          if (!calm.matches) {
            stage.classList.add("in-lift");
            await new Promise(done => setTimeout(done, 480));
          }
          try { await open(levelId, travel); current.begin(); current.keep(); }
          finally { stage.classList.remove("in-lift"); }
        }),
        keep: (snapshot, won) => {
          const save = where.snapshot(snapshot, won);
          if (inRoom) store.set(key, save.done && !inRoom.keep ? null : JSON.stringify(save));
          else { trip = keepPlace({ ...trip, here: placeOf(levelId) ?? trip.here }, save, chart); keepTrip(); }
          return save;
        },
        restart: guard(async () => { if (inRoom) store.set(key, null); else { trip = startOver(trip, levelId); keepTrip(); } await open(levelId); current.begin(); }),
      };
      current = run({ level, material, metrics, powers, sprites, people, materials: { ...materials, ...(material.id && { [material.id]: material }) }, art, looks, places }, entry, where);
    }
    // Go somewhere: carry on if it's already open behind the title, or load it.
    async function enter(levelId) { if (current?.level !== levelId || current.won) await open(levelId); map.close(); current.begin(); if (!room) { trip = { ...trip, here: placeOf(levelId) ?? trip.here }; current.keep(); } }
    const map = createMapScreen({ stage, chart, art, layout, calm: () => calm.matches, go: guard((id) => enter(levelOf(id))), back: () => showTitle() });
    function showMap() { title.hidden = true; current?.toTitle(); map.open(trip); }

    const once = (fn) => async (...args) => { if (busy) return; busy = true; try { await fn(...args); } finally { busy = false; } };
    async function showTitle(list = false) {
      map.close(); current?.toTitle(); if (current?.won) await open(current.level); title.hidden = false; const saved = room && readSave(store.get(`save/${room.level}`), room.level);
      document.title = document.getElementById("game-name").textContent = room ? room.name : setup.title ?? "Ironworks"; document.getElementById("intro").textContent = list ? "Small rooms for trying one thing at a time. Nothing here changes your game." : room ? room.intro ?? "A test room. Nothing here changes your game." : setup.intro ?? "";
      document.getElementById("unsaved").hidden = store.works;
      playButton.textContent = room ? (saved ? "Continue" : "Play") : "Start"; playButton.disabled = false; playButton.onclick = () => { fillPhone(); if (room) current.begin(); else showMap(); };
      const toRoom = (r) => wide(r.name, once(guard(async () => { await open(r.level); await showTitle(); })), false, { "data-room": r.level }), main = wide("Main game", once(guard(async () => { await open(levelOf(trip.here) ?? setup.first_level); await showTitle(); })));
      const fresh = sure("New game", "Lose everything and start again?", once(guard(async () => { fillPhone(); trip = newJourney(chart.start); keepTrip(); await open(levelOf(trip.here) ?? setup.first_level); await showTitle(); showMap(); })));
      const more = list ? [...setup.test_rooms.map(toRoom), wide("Back", () => showTitle())] : room ? [saved && wide("Start over", once(guard(async () => { fillPhone(); store.set(`save/${room.level}`, null); await open(room.level); current.begin(); }))), wide("Settings", () => current.settings()), main]
        : [started() && fresh, wide("Settings", () => current.settings()), rooms.length > 0 && Object.assign(wide("Test rooms", () => showTitle(true)), { className: "link" })];
      titleButtons.classList.toggle("many", list); titleButtons.replaceChildren(...(list ? [] : [playButton]), ...more.filter(Boolean)); if (!layout.touch && document.hasFocus()) titleButtons.querySelector("button").focus({ preventScroll: true }); // inside another page, focus has to wait for a click
    }

    const asked = hot?.room ?? new URLSearchParams(location.search).get("level"), first = rooms.find((r) => r.level === asked)?.level ?? levelOf(trip.here) ?? setup.first_level;
    await open(first, hot?.room ? readSave(JSON.stringify(hot.save ?? null), first) : null); await showTitle();
    if (hot?.open) current.begin();
    window.claude?.hot?.snapshot?.(() => { if (current?.playing) current.keep(); return { trip, room: room?.level ?? null, save: room ? current?.snapshot() : null, open: !!current?.playing && !current.won }; });
  })();
}
if (window.claude?.hot?.ready) window.claude.hot.ready(boot); else boot(window.claude?.hot?.data ?? {});
