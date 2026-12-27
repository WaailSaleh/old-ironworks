// Loads the data, runs the loop and passes messages between the rules, the view, the interface and the sound.
import { createGame, checkMaterial, checkLevel, parseLevel, readSave, NO_MATERIAL } from "./rules.js";
import { createView } from "./render.js";
import { createUI, clock } from "./ui.js";
import { createSound } from "./sound.js";
import { createTouch } from "./touch.js";
import { createSteering } from "./turn.js";

const stage = document.getElementById("stage"), title = document.getElementById("title"), playButton = document.getElementById("play");
const load = async (name) => { const r = await fetch(new URL(`../data/${name}.json`, import.meta.url)); if (!r.ok) throw new Error(`data/${name}.json didn't load (${r.status})`); return r.json(); };
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* private windows can refuse; the game still works */ } } };
const KEYS = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const SAVES_ON = new Set(["test", "unlock", "block", "lowered", "bridge", "strip", "gate", "crumble", "breach", "wilt", "withered", "cut", "enemy_down", "respawn"]);
const QUALITY = [[0.75, 512], [1, 1024], [1.5, 1024], [2, 1024], [2, 2048]]; // how sharp, and how fine the shadows are: steps down by itself on a slow device
let touching = matchMedia("(hover: none) and (pointer: coarse)").matches;
const FREEZE = { clang: 0.04, hit: 0.07, strip: 0.09, crash: 0.09, hurt: 0.08, crumble: 0.06, cut: 0.05, enemy_down: 0.12, flare: 0.07 };
const sound = createSound(store.get("sound") !== "off");

function run(content, save, open) {
  const { level: levelData, material, metrics, powers, sprites } = content, saveKey = `save/${levelData.id}`;
  const stop = new AbortController(), listen = (on, type, fn) => on.addEventListener(type, fn, { signal: stop.signal });
  const canvas = document.createElement("canvas"); canvas.id = "view"; canvas.setAttribute("aria-label", "The game"); stage.prepend(canvas);
  const game = createGame({ levelData, material, metrics, save }), { state } = game, view = createView(canvas, game, sprites, Number(store.get("camera") ?? NaN));
  const lessons = game.level.studies.filter((s) => !game.level.given.includes(s.layer.power)).map((s) => s.layer); // what there is to learn here
  const keys = new Set(), steer = createSteering(), pointer = { x: 0, y: 0, used: false };
  let paused = !open, helping = false, wanted = 0, slash = 0, slashWith = "pointer", lastUsed = null, aimWith = "pointer", freeze = 0, now = 0, last = 0, frame = 0, saveIn = 3, aim = null;
  const jump = { keys: false, thumb: false, pressed: false }; // pressed stays on until a step has seen it, so a very quick tap still counts

  const keep = () => { if (state.mode !== "won") store.set(saveKey, JSON.stringify(game.toSave())); };
  let quality = touching ? 3 : 4; view.setQuality(...QUALITY[quality]);
  const act = {
    touch: () => touching,
    paused: () => paused,
    auto: () => { if (paused || state.mode !== "play") return; sound.wake(); use("closest"); },
    slot: (p) => { if (act.select(p) && touching) act.auto(); }, // a thumb picks a power and uses it in one tap. With a mouse you still have to point
    swing: () => { if (paused || state.mode !== "play") return; sound.wake(); swing("closest"); },
    select: (p) => { const did = game.select(p); if (did) sound.wake(); return did; },
    openStudy: () => { if (game.openStudy()) ui.drawStudy(); },
    runTest: (t) => { game.runTest(t); ui.drawStudy(); },
    startQuiz: () => { if (game.startQuiz()) ui.drawStudy(); },
    answer: (i) => { if (game.answer(i) !== null) ui.drawStudy(); },
    next: () => { game.next(); ui.drawStudy(); },
    closeStudy: () => { game.closeStudy(); ui.drawStudy(); canvas.focus(); keep(); },
    help: (show) => { if (state.mode === "study" || state.mode === "won") return; helping = paused = show; ui.drawHelp(show); if (!show) canvas.focus(); },
    jump: (on) => { if (!on) { jump.thumb = false; return; } if (paused || state.mode !== "play") return; sound.wake(); jump.thumb = jump.pressed = true; },
    angle: (n) => { view.setAngle(n); store.set("camera", String(n)); },
    turn: () => { if (paused || state.mode !== "play") return; sound.wake(); view.turn(); },
    leave: () => { keep(); end(); title.hidden = false; boot(); },
    sound: () => { sound.wake(); const on = sound.toggle(); store.set("sound", on ? "on" : "off"); ui.setSound(on); },
    restart: () => { store.set(saveKey, null); end(); current = run(content, null, true); },
    summary: () => {
      const s = state.stats, marks = Object.entries(s.marks).map(([k, t]) => `  ${clock(t)} ${k.replace(":", " ")}`);
      return [`${levelData.title}: ${state.mode === "won" ? `finished in ${clock(s.time)}` : `not finished yet, ${clock(s.time)} so far`}`, ...(lessons.length ? [`Right first try: ${s.firstTry} of ${lessons.flatMap((l) => l.facts).length}`, `Missed: ${s.missed.join(", ") || "none"}`] : [`Camera: view ${view.angle + 1}`]), `Falls: ${s.falls}`, "Reached:", ...marks].join("\n");
    },
  };
  const ui = createUI({ stage, game, view, powers, act });
  ui.setSound(sound.on);
  const begin = () => { sound.wake(); title.hidden = true; ui.showHud(true); paused = false; canvas.focus(); };
  canvas.tabIndex = -1;

  // ----- keyboard and mouse -----
  const use = (how) => { wanted = state.selected === "block" && lastUsed === "block" ? 0.2 : Math.min(0.9, Math.max(0.6, state.cool + 0.2)); aimWith = how; }; // a click during the pause between uses waits its turn, except that a double click shouldn't raise a block and lower it again
  const swing = (how) => { slash = Math.max(0.3, state.swung + 0.2); slashWith = how; };
  const aimPoint = (what = state.selected) => { const p = state.player, at = pointer.used && (view.thingAt(pointer.x, pointer.y, game.aimable(what)) ?? view.groundAt(pointer.x, pointer.y)); return at || { x: p.x + p.look.x * 1.5, z: p.z + p.look.z * 1.5 }; };
  listen(window, "keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (KEYS[e.code]) keys.add(e.code); // always track what's held, so walking carries on after a panel closes
    const digit = /^(Digit|Numpad)([1-6])$/.exec(e.code)?.[2] - 1;
    if (!title.hidden) return;
    if (e.repeat && (e.code === "Enter" || e.code === "Space")) return e.preventDefault(); // still held from before a panel opened: that mustn't press its button
    if (state.mode === "study") {
      if (e.repeat) return;
      if (e.code === "Escape") { e.preventDefault(); return act.closeStudy(); }
      if (digit >= 0) return state.study.phase === "quiz" ? ui.press(digit) : ui.pressTest(digit);
      return;
    }
    if (state.mode === "won") return;
    if (e.code === "Escape" || e.code === "KeyH") { if (!e.repeat) act.help(!helping); return; }
    if (paused) return;
    if (KEYS[e.code]) e.preventDefault();
    else if (e.repeat) return;
    else if (e.code === "KeyE") act.openStudy();
    else if (e.code === "KeyM") act.sound();
    else if (e.code === "Space" && !(e.target instanceof HTMLButtonElement)) { sound.wake(); jump.keys = jump.pressed = true; e.preventDefault(); }
    else if (e.code === "KeyF") act.auto();
    else if (e.code === "KeyV") act.swing();
    else if (e.code === "KeyQ") act.turn();
    else if (e.code === "KeyR" && game.level.testRoom) act.restart();
    else if (digit >= 0 && game.powers[digit]) act.select(game.powers[digit]);
  });
  listen(window, "keyup", (e) => { keys.delete(e.code); if (e.code === "Space") jump.keys = false; });
  const letGo = () => { keys.clear(); jump.keys = jump.thumb = jump.pressed = false; };
  listen(window, "blur", letGo);
  const track = (e) => { const r = canvas.getBoundingClientRect(); Object.assign(pointer, { x: e.clientX - r.left, y: e.clientY - r.top, used: true }); };
  const setTouch = (on) => { if (touching === on && document.body.classList.contains("touch") === on) return; touching = on; document.body.classList.toggle("touch", on); game.lighten(on); if (!on) thumb.rest(); };
  const thumb = createTouch({ stage, canvas, listen, tap: (at) => { if (paused || state.mode !== "play" || !state.selected) return; const spot = view.groundAt(at.x, at.y), e = spot && state.enemies.filter((o) => o.alive).find((o) => Math.hypot(o.x - spot.x, o.z - spot.z) < 1.1); Object.assign(pointer, e ? view.screenAt(e.x, e.z) : at, { used: true }); sound.wake(); use("pointer"); } });
  window.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") setTouch(true); }, { signal: stop.signal, capture: true }); // before any button hears it, so the first tap already counts as one
  listen(window, "pointermove", (e) => { if (e.pointerType === "mouse") { if (e.movementX || e.movementY) setTouch(false); track(e); } });
  setTouch(touching);
  // Left button: the sword. Right button: the chosen power. Pressing one while the other is held arrives as a move, not a press.
  const press = (e) => {
    if (e.pointerType !== "mouse" || ![0, 2].includes(e.button) || !(e.buttons & (e.button ? 2 : 1))) return;
    track(e); if (paused || state.mode !== "play") return;
    sound.wake(); canvas.focus(); if (e.button === 0 && !e.ctrlKey) swing("pointer"); else use("pointer"); // on a Mac, holding Control makes it a right click
  };
  listen(canvas, "pointerdown", press); listen(canvas, "pointermove", press);
  listen(stage, "contextmenu", (e) => { if (!e.target.closest(".study, .over, .title")) e.preventDefault(); });
  listen(document, "visibilitychange", () => { if (document.hidden) { letGo(); keep(); } });
  listen(canvas, "webglcontextlost", (e) => { e.preventDefault(); keep(); fault("The graphics stopped. Reload the page to carry on from your last save."); });

  // ----- the loop -----
  function advance(dt, show = true) {
    now += dt;
    const move = { x: 0, z: 0 }; for (const k of keys) { move.x += KEYS[k][0]; move.z += KEYS[k][1]; }
    move.x = Math.sign(move.x) || thumb.move.x; move.z = Math.sign(move.z) || thumb.move.z;
    Object.assign(move, steer(move, view.quarter)); // even while paused, so letting go behind a panel counts
    if (!paused) {
      if (freeze > 0) freeze -= dt; // a blow that lands stops the world for a blink, which is what makes it feel heavy
      else for (let left = dt; left > 1e-6; left -= 1 / 60) { game.step(Math.min(left, 1 / 60), { ...move, jump: jump.keys || jump.thumb || jump.pressed, press: jump.pressed }); jump.pressed = false; }
    }
    const playing = !paused && state.mode === "play" && state.selected;
    if (wanted > 0) { if (playing && state.cool <= 0 && game.usePower(state.selected, aimWith === "closest" ? game.autoAim(state.selected) : aimPoint())) { lastUsed = state.selected; wanted = 0; } else wanted -= dt; } // refused in the middle of a dash or a knock: keep trying until it runs out
    if (slash > 0) { if (!paused && state.mode === "play" && game.swing(slashWith === "closest" ? game.swingAim() : aimPoint("sword"))) slash = 0; else slash -= dt; }
    aim = playing ? game.target(state.selected, touching ? game.autoAim(state.selected) : aimPoint()) : null;
    let save = false;
    for (const e of game.takeEvents()) {
      view.handle(e); sound.handle(e); ui.handle(e, now); save ||= SAVES_ON.has(e.type); freeze = Math.max(freeze, FREEZE[e.type] ?? 0);
      if (e.type === "won") { store.set(saveKey, null); ui.drawEnd(); }
    }
    if (save || (saveIn -= dt) <= 0) { saveIn = 3; if (!paused) keep(); }
    view.draw(dt, now, aim, !title.hidden, show); ui.update(now);
  }
  let slow = 0, counted = 0;
  const tick = (t) => { frame = requestAnimationFrame(tick); const gap = t - (last || t); if (gap < 400) { slow += gap; if (++counted === 50) { if (slow / counted > 27 && quality > 0) view.setQuality(...QUALITY[--quality]); slow = counted = 0; } } const dt = Math.min(0.1, (t - (last || t)) / 1000); last = t; advance(dt); };
  const calm = matchMedia("(prefers-reduced-motion: reduce)"); view.setCalm(calm.matches); listen(calm, "change", () => view.setCalm(calm.matches));
  frame = requestAnimationFrame(tick);

  function end() { cancelAnimationFrame(frame); stop.abort(); thumb.remove(); ui.remove(); view.dispose(); canvas.remove(); }
  if (open) begin();
  // For tests: read the state, find things on screen, and step the clock by hand.
  window.game = { ...game, view, act, begin, advance, pause: () => cancelAnimationFrame(frame), get aim() { return aim; }, get paused() { return paused; } };
  return { begin, snapshot: () => ({ save: state.mode === "won" ? null : game.toSave(), open: title.hidden }), fresh: () => act.restart(), close: end };
}

function fault(text) { const p = document.createElement("p"); p.className = "panel fault"; p.setAttribute("role", "alert"); p.textContent = text; stage.append(p); playButton.textContent = "Can't start"; }

let current = null;
async function boot(carried = {}, wanted = null) { // wanted: which level to open. Only the first and the ones listed in data/game.json do
  try {
    for (const b of playButton.parentElement.children) b.disabled = true; // one thing at a time while it loads
    const [setup, metrics, powers, sprites] = await Promise.all(["game", "metrics", "powers", "sprites"].map(load));
    const rooms = setup.test_rooms ?? [], ask = wanted ?? carried?.save?.level ?? new URLSearchParams(location.search).get("level");
    const level = await load(`levels/${[setup.first_level, ...rooms.map((r) => r.level)].find((l) => l === ask) ?? setup.first_level}`), material = level.material ? await load(`materials/${level.material}`) : NO_MATERIAL;
    const problems = checkMaterial(material); if (problems.length) throw new Error(problems[0]);
    const check = checkLevel(parseLevel(level, material), metrics); if (!check.ok) throw new Error(`the level "${level.id}" can't be finished`);
    const save = readSave(JSON.stringify(carried?.save ?? null), level.id) ?? readSave(store.get(`save/${level.id}`), level.id);
    const content = { level, material, metrics, powers, sprites };
    document.title = document.getElementById("game-name").textContent = level.title; document.getElementById("intro").textContent = level.intro ?? "";
    document.body.classList.toggle("no-powers", !material.layers.length && !level.powers?.length); document.body.classList.toggle("no-study", !material.layers.length); document.body.classList.toggle("test-room", !!level.test_room);
    current = run(content, save, !!carried?.open && !!save);
    playButton.disabled = false; playButton.textContent = save ? "Continue" : "Play"; playButton.onclick = () => current.begin();
    const more = []; // the other buttons on the title screen
    if (save) { const again = document.createElement("button"); again.textContent = "Start over"; again.onclick = () => current.fresh(); more.push(again); }
    for (const r of [{ level: setup.first_level, name: "Main game" }, ...rooms]) if (r.level !== level.id) { const b = document.createElement("button"); b.textContent = r.name; b.onclick = () => { b.disabled = true; current.close(); boot({}, r.level); }; more.push(b); }
    playButton.parentElement.replaceChildren(playButton, ...more);
    if (!title.hidden && !touching && document.hasFocus()) playButton.focus(); // inside another page, focus has to wait for a click
    window.claude?.hot?.snapshot?.(() => current.snapshot());
  } catch (e) { console.error(e); fault(`The game couldn't start: ${e.message}. It needs a desktop browser with WebGL 2 turned on.`); }
}
if (window.claude?.hot?.ready) window.claude.hot.ready(boot); else boot(window.claude?.hot?.data ?? {});
