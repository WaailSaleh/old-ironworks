// The play screen: every button, and the strip where short words go. On a phone, nothing sits over the picture but Turn and Help.
import { h, onTap } from "./dom.js";
import { rowOf } from "./order.js";

const SHOWN = 6, ANSWER = 3, STEADY = 0.3; // seconds: how long a hint stays, how long an answer to a tap stays, and how long the row of powers waits before it changes

export function createHud({ stage, game, materials, art, book, settings, layout, act }) {
  const { state } = game, { pix } = art;
  const cap = (text) => h("kbd", {}, text), key = (cls, label, run, ...kids) => h("button", { class: `b ${cls}`, "aria-label": label, ...onTap(run) }, kids);

  const hearts = h("div", { class: "hearts", role: "img", hidden: !state.enemies.length }), strip = h("p", { class: "strip", role: "status" }), prompt = h("button", { class: "prompt", hidden: true, ...onTap(() => act.openStudy()) });
  const lamp = key("small lamp", "Read the hint again", () => { if (said.lamp && time < said.until) said = NOTHING; else say(game.goal(), SHOWN, true); }, pix("key_lamp"));
  const turn = key("small turn", "Turn the view", () => act.turn(), pix("key_turn"), cap("Q")), help = key("small help", "Help", () => act.menu(), pix("key_help"), cap("H"));
  const swing = h("button", { class: "b round cream swing", "aria-label": "Swing your sword", ...onTap(() => act.swing()) }, pix("icon_sword", 2.4), h("span", { class: "name" }, "Swing"), cap("Left click"));
  const kit = game.level.gathering;
  const swap = game.level.glove && key("swap", kit.swap, () => act.swap());
  function showHand() {
    const using = state.hand === "glove", action = using ? kit.action : kit.blade, next = using ? kit.weapon : kit.tool;
    swing.setAttribute("aria-label", action);
    swing.replaceChildren(pix(using ? "icon_glove" : "icon_sword", 2.25), h("span", { class: "name" }, action), cap("V"));
    swap.setAttribute("aria-label", kit.swap + " " + next);
    swap.replaceChildren(pix(using ? "icon_sword" : "icon_glove", 1.5), h("span", { class: "name" }, next), cap("X"));
  }
  const jumpName = h("span", { class: "name" }, "Jump"), jump = h("button", { class: "b round jump", "aria-label": "Jump" }, pix("key_jump", 2.4), jumpName, cap("Space"));
  jump.addEventListener("pointerdown", (e) => { e.preventDefault(); try { jump.setPointerCapture(e.pointerId); } catch { /* a made-up pointer in a test */ } jump.classList.add("held"); act.jump(true); }); // hold it to go higher
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) jump.addEventListener(type, () => { jump.classList.remove("held"); act.jump(false); });
  const item = h("button", { class: "b round empty item off", "aria-label": "Item, empty", disabled: true }, h("span", { class: "name" }, "Item"), cap("C"));

  const bag = h("div", { class: "bag", role: "img", hidden: true }); // how much of each material you carry. Not there at all while you carry nothing

  const slots = new Map(game.powers.map((p) => {
    const name = book.name(p), lock = pix("key_lock"); lock.classList.add("mark");
    return [p, h("button", { class: `b slot${name.length > 6 ? " long" : ""}${name.length > 10 ? " wordy" : ""}`, "data-power": p, hidden: true, ...onTap(() => { if (still < 0.25 && state.unlocked.length > layout.most) return; if (state.unlocked.includes(p)) act.slot(p); else answer(book.locked(p)); }) }, h("span", { class: "sym", "aria-hidden": "true" }, book.symbol(p)), pix(`icon_${p}`), h("span", { class: "name" }, name), lock, cap(""))];
  }));
  const allName = h("span", { class: "name" }, "All"), grid = pix("key_grid"), close = pix("key_close"), all = key("all", "All your powers", () => act.powers(), grid, close, allName, cap("Tab"));
  const keys = h("div", { class: "keys", role: "group", "aria-label": "Powers" }, [...slots.values()], all);
  const stick = h("div", { class: "stick" }, h("i")), pad = h("div", { class: "pad", "aria-hidden": "true" }, stick);
  const hud = h("div", { class: "hud", hidden: true }, h("div", { class: "deck one" }), h("div", { class: "deck two" }), h("div", { class: "words" }, hearts, strip, prompt, lamp), bag, turn, help, pad, h("div", { class: "line" }, jump, swing, swap, keys, item));
  const dim = h("div", { class: "deep", "aria-hidden": "true" }); stage.querySelector("#picture").append(dim); stage.append(hud);

  // ----- what the strip says: an answer to what you just did, then something to study, then a hint -----
  const NOTHING = { text: "", until: -1 }; let time = 0, said = NOTHING, line = NOTHING, hint = NOTHING, tip = null;
  const say = (text, seconds = ANSWER, lamp = false) => { if (text) said = { text, until: time + seconds, lamp }; }, answer = (text) => say(text);
  const speak = (text) => { if (text) line = { text, until: time + 4.5 }; };
  function fit(e) { for (let size = layout.kind === "desk" ? 17 : 15; size >= 11; size -= 0.5) { e.style.fontSize = `${size}px`; if (e.scrollHeight <= e.clientHeight + 1) return; } }

  const shown = {}, changed = (k, value) => shown[k] !== value && ((shown[k] = value), true);
  let row = [], waiting = null, fresh = null, sinceWait = 0, still = 1; // still: seconds since the row last moved
  function update(dt, running) {
    if (running) time += dt;
    const p = state.player, open = hud.classList.contains("open");
    if (swap) { swap.hidden = !game.hasGlove(); if (changed("hand", state.hand)) showHand(); }
    if (changed("hearts", p.hearts)) { hearts.replaceChildren(...Array.from({ length: game.metrics.player.hearts }, (_, i) => pix("heart", 1.8, { frame: i < p.hearts ? "full" : "empty" }))); hearts.setAttribute("aria-label", `${p.hearts} of ${game.metrics.player.hearts} hearts`); }
    const carried = game.materials.filter((id) => state.inventory[id] > 0).map((id) => [materials[id], state.inventory[id]]);
    if (changed("bag", carried.map(([m, n]) => `${m.name} ${n}`).join())) { bag.hidden = !carried.length; bag.setAttribute("aria-label", `You carry: ${shown.bag}`); bag.replaceChildren(...carried.map(([m, n]) => h("span", {}, h("b", {}, m.symbol ?? m.name.slice(0, 2)), String(n)))); }
    if (changed("swim", p.swim)) { jumpName.textContent = p.swim ? "Swim up" : "Jump"; jump.setAttribute("aria-label", jumpName.textContent); }
    const air = Math.max(game.dark ? 0.6 : 0, Math.round((1 - p.breath) * 20) / 20); if (changed("air", air)) dim.style.opacity = air;
    if (changed("bare", !state.unlocked.length)) document.body.classList.toggle("bare", shown.bare);

    // The row of powers. With more than fit, it holds what works here, and it waits a moment before changing so a key can't jump out from under a thumb.
    const order = book.order(), lit = new Set(order.filter(game.ready)), focus = game.level.building?.focus;
    const front = settings.sort === "Mine" ? [] : (game.level.building?.prefer ?? [focus]).filter(p => lit.has(p));
    const priority = front.length ? [...front, ...order.filter(p => !front.includes(p))] : order;
    const want = rowOf(priority, (q) => lit.has(q), state.selected, layout.most), must = !row.length || row.length > layout.most || order.length <= layout.most || !want.includes(state.selected) || !row.includes(state.selected) || open;
    const before = row.join(); still += dt;
    if (want.join() === row.join()) waiting = null; else if (must) { row = want; waiting = null; } else if (waiting !== want.join()) { waiting = want.join(); sinceWait = 0; } else if ((sinceWait += dt) >= STEADY) { row = want; waiting = null; }
    if (before && row.join() !== before && !open) still = 0;
    const next = state.unlocked.length && row.length < layout.most ? book.next() : null;
    if (changed("keys", [row, next, state.selected, [...lit], fresh, layout.version].join("/"))) {
      for (const [q, b] of slots) {
        const at = q === next ? row.length : row.indexOf(q), on = q === state.selected, ready = lit.has(q); b.hidden = at < 0; if (at < 0) continue;
        b.style.order = at; for (const [c, v] of Object.entries({ hot: ready && on, dim: !ready, off: !ready && q !== next, picked: on && !ready, locked: q === next, new: q === fresh })) b.classList.toggle(c, v);
        b.setAttribute("aria-label", q === next ? `${book.name(q)}, locked` : `${book.name(q)}, ${book.element(q)}${ready ? "" : ", won't work here"}`); b.setAttribute("aria-pressed", String(on)); b.lastChild.textContent = q === next ? "" : on ? `${at + 1} · Right click` : String(at + 1);
      }
      keys.dataset.n = row.length + (next ? 1 : 0); hud.classList.toggle("crowded", keys.dataset.n >= 4);
    }

    const goal = game.goal(); if (running && changed("goal", goal) && settings.hints !== "Off") hint = { text: goal, until: time + SHOWN };
    const fighting = state.enemies.some((e) => e.alive && !["sleep", "return"].includes(e.phase)), near = state.mode === "play" ? state.near : null, known = near && state.unlocked.includes(near.layer.power);
    const live = (o) => time < o.until && o.text, study = (label) => ({ study: label });
    const lift = game.atLift();
    const now = open ? tip ?? "" : lift ? study(lift.label) : live(said) || (near && !known && study(`Study the ${near.layer.label ?? near.name}`)) || live(line) || live(hint) || (near && !fighting && study("Read your notes")) || (settings.hints === "Always on" ? goal : "");
    if (changed("strip", `${now.study ?? ""}/${now.study ? "" : now}/${layout.version}`)) {
      prompt.hidden = !now.study; strip.hidden = !!now.study; prompt.replaceChildren(h("span", { class: "press" }, "E"), now.study ?? ""); strip.textContent = now.study ? "" : now; fit(strip); strip.classList.toggle("none", !strip.textContent);
    }
  }
  function openAll(on) { hud.classList.toggle("open", on); all.classList.toggle("cream", on); allName.textContent = on ? "Close" : "All"; all.setAttribute("aria-label", on ? "Close your powers" : "All your powers"); if (!on) tip = null; }
  return { rest: (on) => { if (hud.inert !== on) hud.inert = on; }, update, answer, speak, openAll, pad, stick, row: () => row, setTip: (t) => (tip = t), setFresh: (p) => (fresh = p), show: (v) => { if (hud.hidden === !v) return; hud.hidden = !v; if (v) fit(strip); }, remove: () => { hud.remove(); dim.remove(); } };
}
