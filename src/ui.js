// The words and buttons on top of the scene. It reads the game and asks main.js to change it.
// Everything from the data files goes in as text, never as markup.

const h = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, "");
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  e.append(...kids.flat(2).filter((k) => k != null && k !== false));
  return e;
};
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

const TESTS = { strike: ["Strike it", "Hit it with a hammer."], heat: ["Heat it", "Hold it in a flame."], look: ["Look closely", "Get your eye right up to it."] };
const HEIGHTS = ["High", "Middle", "Low"]; // the camera angles in data/metrics.json, in order

export function createUI({ stage, game, view, powers, act }) {
  const { state, material, powers: ORDER } = game, fill = (t) => t.replaceAll("{material}", material.name.toLowerCase()).replaceAll("{Click}", act.touch() ? "Tap" : "Right click");
  const pixels = (name, frame) => { const from = view.icon(name, frame), c = h("canvas", { width: from.width, height: from.height, "aria-hidden": "true" }); c.getContext("2d").drawImage(from, 0, 0); return c; };

  // ----- always on screen -----
  const goal = h("p", { class: "panel goal", role: "status" }), hearts = h("div", { class: "panel hearts", role: "img" });
  // A second finger never makes a click, so with a thumb on the stick these have to act on the touch itself
  const onTap = (run) => { let touched = false; return { onpointerdown: (e) => { touched = e.pointerType !== "mouse"; if (touched) run(); }, onclick: (e) => { if (!touched || !e.detail) run(); touched = false; e.currentTarget.blur(); } }; };
  for (const k of document.querySelectorAll(".last-power")) k.textContent = ORDER.length;
  const slots = ORDER.map((p, i) => h("button", { class: "slot", "aria-pressed": "false", disabled: true, ...onTap(() => act.slot(p)) }, h("kbd", {}, String(i + 1)), pixels(`icon_${p}`), h("span", {}, "Locked")));
  const turnButton = h("button", { "aria-label": "Turn the view", ...onTap(() => act.turn()) }, "Turn"), soundButton = h("button", { class: "sound", onclick: (e) => { act.sound(); e.currentTarget.blur(); } }, "Sound on"), dim = h("div", { class: "dim", "aria-hidden": "true" });
  const prompt = h("button", { class: "panel prompt", hidden: true, onclick: () => act.openStudy() }), swing = h("button", { class: "swing", "aria-label": "Swing your sword", onpointerdown: (e) => { e.preventDefault(); act.swing(); } }, pixels("icon_sword"), "Swing"), jump = h("button", { class: "jump", "aria-label": "Jump" }, "Jump"), say = h("p", { class: "panel say off", role: "status" });
  jump.addEventListener("pointerdown", (e) => { e.preventDefault(); try { jump.setPointerCapture(e.pointerId); } catch { /* a made-up pointer in a test */ } jump.classList.add("held"); act.jump(true); }); // hold it to go higher
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) jump.addEventListener(type, () => { jump.classList.remove("held"); act.jump(false); });
  const hud = h("div", { class: "hud", hidden: true }, dim, goal, hearts, h("div", { class: `powers${ORDER.length > 3 ? " many" : ""}`, hidden: !ORDER.length, role: "group", "aria-label": "Powers" }, slots), h("div", { class: "tools" }, turnButton, soundButton, h("button", { onclick: () => act.help(true) }, "Help")), prompt, swing, jump, say);
  hearts.hidden = !state.enemies.length;
  const study = h("section", { class: "panel study", role: "dialog", "aria-labelledby": "study-name", hidden: true });
  const over = h("div", { class: "over", hidden: true });
  stage.append(hud, study, over);

  const shown = {}, changed = (key, value) => shown[key] !== value && ((shown[key] = value), true);
  let sayUntil = 0, fresh = null;

  function update(now) {
    if (changed("goal", game.goal())) { goal.textContent = shown.goal; goal.hidden = !shown.goal; }
    if (changed("hearts", state.player.hearts)) {
      hearts.replaceChildren(...Array.from({ length: game.metrics.player.hearts }, (_, i) => pixels("heart", i < state.player.hearts ? "full" : "empty")));
      hearts.setAttribute("aria-label", `${state.player.hearts} of ${game.metrics.player.hearts} hearts`);
    }
    if (changed("powers", state.unlocked.join() + state.selected + fresh)) slots.forEach((s, i) => {
      const p = ORDER[i], open = state.unlocked.includes(p);
      s.disabled = !open; s.lastChild.textContent = open ? powers[p].name : "Locked";
      s.setAttribute("aria-pressed", String(open && state.selected === p)); s.classList.toggle("new", fresh === p);
    });
    if (changed("ready", ORDER.filter(game.ready).join())) slots.forEach((s, i) => s.classList.toggle("off", state.unlocked.includes(ORDER[i]) && !game.ready(ORDER[i]))); // dim: it wouldn't do anything from here
    const fighting = state.enemies.some((e) => e.alive && e.phase !== "sleep" && e.phase !== "return"), near = state.mode === "play" && !(fighting && state.near && state.unlocked.includes(state.near.layer.power)) ? state.near : null;
    if (changed("playing", state.mode === "play" && !act.paused())) stage.classList.toggle("playing", shown.playing);
    const air = Math.round((1 - state.player.breath) * 20) / 20; if (changed("air", air)) dim.style.opacity = air;
    if (changed("near", near && near.name + state.unlocked.length)) {
      prompt.hidden = !near;
      prompt.classList.toggle("again", !!near && state.unlocked.includes(near.layer.power));
      if (near) prompt.replaceChildren(h("kbd", {}, "E"), state.unlocked.includes(near.layer.power) ? "Read your notes" : `Study the ${near.name}`);
    }
    if (near) { const at = view.screenAt(near.x, near.z, view.topOf(near)); const z = hud.currentCSSZoom ?? 1; prompt.style.transform = `translate(calc(${Math.round(at.x / z)}px - 50%), calc(${Math.round(at.y / z)}px - 100%))`; }
    if (now > sayUntil) say.classList.add("off");
  }
  const speak = (text, now) => { if (!text) return; say.textContent = text; say.classList.remove("off"); sayUntil = now + 4.5; };

  // ----- the study panel -----
  const go = (label, onclick, props = {}) => h("button", { class: "main", onclick, ...props }, label);
  function head(title) {
    const n = material.layers.indexOf(state.study.layer) + 1;
    return h("header", {}, h("p", {}, `${material.name}, layer ${n} of ${material.layers.length}`), h("h2", { id: "study-name" }, title), h("button", { class: "leave", onclick: act.closeStudy }, "Leave"));
  }
  function notes(s) {
    const left = game.testsLeft(), review = s.phase === "review";
    const cards = s.layer.facts.map((f, i) => {
      const [name, what] = TESTS[f.test];
      if (left.includes(f)) return h("button", { "data-test": f.test, onclick: () => act.runTest(f.test) }, h("kbd", {}, String(i + 1)), h("div", {}, name, h("span", {}, what)));
      return h("article", { class: "note" }, h("header", {}, h("h3", {}, name), h("a", { class: "source", href: f.source, target: "_blank", rel: "noopener" }, f.source_name)), h("p", { class: "saw" }, f.observe), h("p", { class: "fact" }, f.text));
    });
    return [head(s.layer.title), h("div", { class: "middle tests", "aria-live": "polite" }, cards),
      review ? h("p", { class: "small" }, `You've proven this. It gave you ${powers[s.layer.power].name}.`)
        : left.length ? h("p", { class: "small" }, "Run all three tests to see what they show.")
        : h("div", { class: "row" }, go("Prove it", act.startQuiz), h("p", { class: "small" }, "Three questions, notes closed."))];
  }
  function quiz(s) {
    const q = s.question, done = q.picked !== null, facts = s.layer.facts, right = q.picked === q.right;
    const proven = facts.filter((f) => !s.queue.includes(f.id)).length;
    return [head("Prove it"), h("div", { class: "pips", role: "img", "aria-label": `${proven} of ${facts.length} proven` }, facts.map((_, i) => h("i", { class: i < proven ? "done" : "" }))), h("div", { class: "middle" }, [
      h("p", { class: "ask" }, q.prompt),
      h("div", { class: "options" }, q.options.map((o, i) => h("button", { disabled: done, class: !done ? "" : i === q.right ? "right" : i === q.picked ? "wrong" : "dim", onclick: () => act.answer(i) }, h("kbd", {}, String(i + 1)), h("span", {}, o)))),
      done && h("div", { class: "verdict", role: "status" }, h("h3", { class: right ? "right" : "wrong" }, right ? "Right" : `It's "${q.options[q.right]}"`), h("p", {}, q.why))].filter(Boolean)),
      done && h("div", { class: "row" }, go(right ? (s.queue.length ? "Next question" : "Finish") : "Try another", act.next))];
  }
  function unlocked(s) {
    const p = powers[s.layer.power];
    return [head(`${p.name} unlocked`), h("div", { class: "middle won-power" }, pixels(`icon_${s.layer.power}`), h("ul", {}, p.how.map((t) => h("li", {}, fill(t))), state.unlocked.length === 1 && h("li", { class: "small" }, act.touch() ? "Its button uses it on whatever is closest." : "F uses it on whatever is closest."))), h("div", { class: "row" }, go("Try it", act.closeStudy))];
  }
  function drawStudy() {
    const s = state.study; study.hidden = !s; hud.classList.toggle("quiet", !!s);
    if (!s) return;
    study.replaceChildren(...[s.phase === "quiz" ? quiz(s) : s.phase === "unlocked" ? unlocked(s) : notes(s)].flat().filter(Boolean));
    const middle = study.querySelector(".middle"); middle.scrollTop = s.phase === "review" ? 0 : middle.scrollHeight; // the newest note, or the verdict
    (study.querySelector(".main") ?? study.querySelector(".tests button, .options button") ?? study.querySelector("button"))?.focus({ preventScroll: false });
  }

  // ----- help and the end -----
  function copyButton() { // puts the run's times and missed questions on the clipboard, or on screen if the browser says no
    const copy = h("button", { onclick: async () => { try { await navigator.clipboard.writeText(act.summary()); copy.textContent = "Copied"; } catch { copy.replaceWith(h("textarea", { readonly: true, rows: 8, cols: 44, "aria-label": "Your run" }, act.summary())); } } }, "Copy my run");
    return copy;
  }
  const leave = () => game.level.testRoom && h("button", { onclick: act.leave }, "Title screen");
  function drawHelp(open) {
    over.hidden = !open;
    if (!open) return over.replaceChildren();
    let sure = false;
    const again = h("button", { onclick: () => { if (sure || game.level.testRoom) return act.restart(); sure = true; again.textContent = "Lose your progress and start over?"; } }, "Start over");
    over.replaceChildren(h("section", { class: "panel sheet pause", role: "dialog", "aria-labelledby": "help-name" }, h("h2", { id: "help-name" }, "Paused"),
      h("div", { class: "row" }, go("Back to the game", () => act.help(false)), copyButton(), again, leave()),
      h("div", { class: "row angles", role: "group", "aria-label": "Camera height" }, h("h3", {}, "Camera"), HEIGHTS.map((name, i) => h("button", { "aria-pressed": String(view.angle === i), onclick: (e) => { act.angle(i); for (const b of e.currentTarget.parentElement.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b === e.currentTarget)); } }, name))),
      [...document.querySelectorAll("#title .keys")].map((k) => k.cloneNode(true)),
      state.unlocked.length ? h("ul", { class: "how" }, state.unlocked.map((p) => h("li", { class: "note" }, h("h3", {}, powers[p].element ? `${powers[p].element}: ${powers[p].name}` : powers[p].name), h("p", {}, powers[p].how.map(fill).join(" "))))) : null,
      material.layers.some((l) => l.facts.some((f) => !f.approved)) && h("p", { class: "small" }, "The facts in this version are drafts, still waiting for approval.")));
    over.querySelector(".main").focus({ preventScroll: true });
  }
  function drawEnd() {
    const s = state.stats, lessons = game.level.studies.filter((o) => !game.level.given.includes(o.layer.power)).map((o) => o.layer), facts = lessons.flatMap((l) => l.facts);
    over.hidden = false;
    over.replaceChildren(h("section", { class: "panel sheet end", role: "dialog", "aria-labelledby": "end-name" }, h("h2", { id: "end-name" }, "You made it out"),
      h("dl", { class: "score" }, [["Time", clock(s.time)], ...(facts.length ? [["Right first try", `${s.firstTry} of ${facts.length}`], ["Times you fell", String(s.falls)]] : [])].map(([k, v]) => h("div", {}, h("dt", {}, k), h("dd", {}, v)))),
      h("div", { class: "row" }, go("Play again", act.restart), copyButton(), leave(), facts.length > 0 && h("p", { class: "small" }, "Copies your times and missed questions.")),
      h("div", { class: "proved" }, lessons.map((l) => h("div", {}, h("h3", {}, l.title), h("ul", {}, l.facts.map((f) => h("li", {}, f.text))))))));
    over.querySelector(".main").focus({ preventScroll: true });
  }

  function handle(e, now) {
    const lines = game.level.lines, ready = state.unlocked.includes("break");
    if (e.type === "clang") speak(ready ? lines.clang_break ?? lines.clang : lines.clang, now); else if (e.why && powers[e.power].fails?.[e.why]) speak(fill(powers[e.power].fails[e.why]), now); else speak(lines[e.type], now);
    if (e.type === "unlock") fresh = e.power;
    if (["block", "bridge", "strip", "gate", "crumble"].includes(e.type)) fresh = null;
  }
  return { update, handle, drawStudy, drawHelp, drawEnd, showHud: (v) => (hud.hidden = !v), setSound: (on) => (soundButton.textContent = on ? "Sound on" : "Sound off"), press: (n) => study.querySelectorAll(".tests button, .options button:not(:disabled)")[n]?.click(), pressTest: (i) => { const t = state.study.layer.facts[i]?.test; study.querySelector(`[data-test="${t}"]`)?.click(); }, remove: () => { hud.remove(); study.remove(); over.remove(); } };
}
