// Everything that covers the play screen: studying, the pause menu, all your powers, talking, falling and finishing.
import { h, clock, wide, card, chips, sure, settling } from "./dom.js";
import { SORTS, grouped, moved } from "./order.js";
import { mapView } from "./map.js";

const TESTS = { strike: ["Strike it", "Hit it with a hammer."], heat: ["Heat it", "Hold it in a flame."], look: ["Look closely", "Get your eye right up to it."] };
export const ANGLES = ["High", "Middle", "Low"]; // the camera angles in data/metrics.json, in order
const HINTS = ["A few seconds", "Always on", "Off"];

export function createScreens({ stage, game, materials, powers, people, art, book, settings, layout, act, fill, hud }) {
  const { state, material, level } = game, { pix } = art;
  const study = h("section", { class: "menu study", role: "dialog", "aria-labelledby": "study-name", hidden: true }), menu = h("section", { class: "menu pause", role: "dialog", "aria-label": "Paused", hidden: true });
  const sheet = h("section", { class: "sheet", role: "dialog", "aria-label": "Your powers", hidden: true }), over = h("div", { class: "over", hidden: true }), box = h("section", { class: "say talk", role: "dialog", "aria-live": "polite", hidden: true }), skip = wide("Skip", () => act.skip()); skip.classList.add("skip"); skip.hidden = true;
  stage.append(sheet, box, skip, study, menu, over);
  const studyShows = settling(study), talkShows = settling(box, 500);
  const frame = (rail, body) => [h("div", { class: "rail" }, rail), h("div", { class: "body" }, body)], focus = (e) => e?.focus({ preventScroll: true });
  const lessons = level.studies.filter((s) => !level.given.includes(s.layer.power)).map((s) => s.layer); // what there is to learn here

  // ----- studying -----
  const head = (title) => [h("h3", { id: "study-name" }, title), h("p", { class: "tip" }, `${material.name}, layer ${material.layers.indexOf(state.study.layer) + 1} of ${material.layers.length}`)];
  const digit = (i) => h("kbd", {}, String(i + 1)), leaveStudy = () => wide("Leave", act.closeStudy, false, { "data-leave": true });
  function notes(s) {
    const left = game.testsLeft();
    const cards = s.layer.facts.map((f, i) => {
      const [name, what] = TESTS[f.test]; if (left.includes(f)) return h("button", { class: "wide", "data-test": f.test, onclick: () => act.runTest(f.test) }, digit(i), `${name}. ${what}`);
      return h("article", { class: "card note", "data-fact": f.id }, h("b", {}, name), h("i", {}, f.observe), h("p", {}, f.text), h("a", { href: f.source, target: "_blank", rel: "noopener" }, f.source_name));
    });
    const rail = s.phase === "review" ? h("p", { class: "tip" }, `You've proven this. It gave you ${powers[s.layer.power].name}.`) : left.length ? h("p", { class: "tip" }, "Run all three tests to see what they show.") : [wide("Prove it", act.startQuiz, true), h("p", { class: "tip" }, "Three questions, notes closed.")];
    return frame([head(s.layer.title), rail, leaveStudy()], h("div", { class: "tests" }, cards));
  }
  function quiz(s) {
    const q = s.question, done = q.picked !== null, facts = s.layer.facts, right = q.picked === q.right, at = facts.length - s.queue.length + (done && right ? 0 : 1);
    return frame([head("Prove it"), h("p", { class: "tip" }, `Question ${at} of ${facts.length}, notes closed`), done && wide(right ? (s.queue.length ? "Next question" : "Finish") : "Try another", act.next, true), leaveStudy()], [
      card(null, h("b", { class: "ask" }, q.prompt)),
      h("div", { class: "choices options" }, q.options.map((o, i) => h("button", { disabled: done, class: !done ? "" : i === q.right ? "right" : i === q.picked ? "wrong" : "rest", onclick: () => act.answer(i) }, digit(i), o))),
      done && h("div", { class: "card verdict", role: "status" }, h("b", {}, right ? "Right" : `It's "${q.options[q.right]}"`), q.why)]);
  }
  function unlocked(s) {
    const p = powers[s.layer.power], how = [p.how[0], state.unlocked.length === 1 && (layout.touch ? "Its key uses it on whatever is closest." : "F uses it on whatever is closest.")].filter(Boolean).map(fill).join(" ");
    return frame([head(`${p.name} unlocked`), wide("Use it", act.closeStudy, true)], h("div", { class: "card won" }, pix(`icon_${s.layer.power}`, 7), h("b", {}, p.name), h("p", {}, fill(p.short)), h("i", {}, how)));
  }
  let newest = null;
  function drawStudy(peek = false) {
    const s = state.study; study.hidden = !s; studyShows(s && [s.name, s.phase, s.question?.id, s.question?.picked != null].join()); if (!s) return void (newest = null);
    study.replaceChildren(...(s.phase === "quiz" ? quiz(s) : s.phase === "unlocked" ? unlocked(s) : notes(s)));
    if (newest) study.querySelector(`[data-fact="${newest}"]`)?.scrollIntoView({ block: "nearest" }); else if (s.question?.picked != null) study.querySelector(".verdict").scrollIntoView({ block: "nearest" });
    study.classList.remove("peek"); if (peek) { void study.offsetWidth; study.classList.add("peek"); } // step aside for a moment, so you see the test happen
    focus(study.querySelector(".main") ?? study.querySelector(".tests button, .options button") ?? study.querySelector("button"));
  }
  study.addEventListener("animationend", () => study.classList.remove("peek"));

  // ----- powers, sorted your way: the same list in the pause menu and over the picture -----
  let lifted = null;
  function powerList(redraw) {
    const ids = book.order(), mine = settings.sort === "Mine", set = (more) => { act.set(more); redraw(); };
    const place = (p) => { if (!lifted) lifted = p; else { const to = moved(ids, lifted, p); lifted = null; act.set({ mine: [...to, ...settings.mine.filter((q) => !to.includes(q))] }); } redraw(); };
    const cell = (p) => { const ready = game.ready(p), on = p === state.selected, name = book.name(p); return h("button", { class: `b cell${name.length > 6 ? " long" : ""}${name.length > 10 ? " wordy" : ""}${ready ? (on ? " hot" : "") : " dim off"}${lifted === p || (on && !ready) ? " picked" : ""}`, "data-power": p, "aria-pressed": String(on), "aria-label": `${name}, ${book.element(p)}`, onclick: () => { if (mine) return place(p); act.select(p); redraw(); } }, h("span", { class: "sym", "aria-hidden": "true" }, book.symbol(p)), pix(`icon_${p}`), h("span", { class: "name" }, name)); };
    const list = h("div", { class: "list" }, mine && h("p", { class: "tip" }, lifted ? `Now tap where ${book.name(lifted)} should go.` : "Tap a power, then tap where it should go."), grouped(ids, settings.sort, { powers, elementOf: book.element }).map(([g, ps]) => h("div", {}, g && h("h4", {}, g), h("div", { class: "grid" }, ps.map(cell)))));
    return [chips("sort", SORTS, settings.sort, (k) => { lifted = null; set(k === "Mine" && !settings.mine.length ? { sort: k, mine: ids } : { sort: k }); }), list];
  }
  const keepingPlace = (root, draw) => { const at = root.querySelector(".list, .body")?.scrollTop ?? 0; draw(); const list = root.querySelector(".list, .body"); if (list) list.scrollTop = at; };
  function drawPowers(open) {
    sheet.hidden = !open; hud.openAll(open); lifted = open ? lifted : null; if (!open) return void sheet.replaceChildren();
    if (state.selected) hud.setTip(fill(powers[state.selected].short));
    keepingPlace(sheet, () => sheet.replaceChildren(h("header", {}, h("h3", {}, "Your powers"), h("span", { class: "tip" }, "Paused")), ...powerList(() => drawPowers(true))));
  }

  // ----- the pause menu, and the settings on the title screen -----
  const controls = () => { if (level.glove) return [level.gathering.keys]; const armed = game.powers.length > 0; return layout.touch ? [`Left thumb to move. Hold Jump to go higher.${armed ? " Tap a lit power to use it. Tap a dim one to see why it won't work." : ""}`, armed && "Tap the picture to use the yellow power right there."]
    : [`WASD to move, Space to jump${armed ? ", left click to swing, right click for the chosen power" : ""}. Q turns the view.`, armed && `${lessons.length ? "E studies what's in front of you. " : ""}Number keys choose a power, and Tab shows them all. V swings and F uses a power on whatever is closest.`, level.testRoom && "R starts the room over."]; };
  function copyButton() { // puts the run's times and missed questions on the clipboard, or on screen if the browser says no
    const b = wide("Copy my run", async () => { try { await navigator.clipboard.writeText(act.summary()); b.textContent = "Copied"; } catch { b.replaceWith(h("textarea", { readonly: true, rows: 8, "aria-label": "Your run" }, act.summary())); } }); return b;
  }
  function gameTab(title) {
    const setting = (name, key, options, value = settings[key]) => card(name, chips(key, options, value, (v) => { act.set({ [key]: v }); drawMenu(tab, title); focus(menu.querySelector(`[data-set="${key}"] [aria-pressed=true]`)); }));
    return h("div", { class: "cols" }, !title && !level.building && card("What to do now", game.goal() || "You've done everything here."),
      !title && level.building && floorGuide(game,act), setting("Hints", "hints", HINTS), setting("Camera", "camera", ANGLES), setting("Sound", "sound", ["On", "Off"]), h("div", { class: "card controls" }, h("b", {}, "Controls"), controls().filter(Boolean).map((t) => h("p", {}, t))),
      !title && h("div", { class: "pair" }, copyButton(), level.testRoom ? wide("Start over", act.restart) : sure("Start over", "Lose your progress here?", act.restart), wide("Title screen", act.leave)), material.layers.some((l) => l.facts.some((f) => !f.approved)) && h("p", { class: "tip" }, "The facts in this version are drafts, still waiting for approval."));
  }
  function powersTab() {
    const p = state.selected; if (!p) return card("No powers yet", "Study something and prove you understand it.");
    const why = game.whyNot(p), says = game.ready(p) ? "Works where you are now." : (why && fill(powers[p].fails?.[why] ?? "")) || "Won't work where you are now.";
    return [...powerList(() => drawMenu("Powers")), h("div", { class: "card about" }, h("b", {}, `${powers[p].name}, ${book.element(p)}`), h("p", {}, fill(powers[p].short)), h("p", {}, powers[p].how.map(fill).join(" ")), h("i", {}, says))];
  }
  let tab = "Game";
  function drawMenu(to, title = false) {
    menu.hidden = !to; lifted = to === "Powers" ? lifted : null; if (!to) return void menu.replaceChildren(); const same = tab === to; tab = to;
    const tabs = ["Game", ...(act.trip() ? ["Map"] : []), "Powers"], back = title ? "Title screen" : "Back to the game";
    const held = document.activeElement, at = menu.contains(held) && (held.dataset.power ? `[data-power="${held.dataset.power}"]` : held.closest("[data-set]") && `[data-set="${held.closest("[data-set]").dataset.set}"] [aria-pressed=true]`); // so the keyboard stays where it was
    const draw = () => menu.replaceChildren(...frame([wide(back, act.back, true), !title && h("div", { class: "tabs", role: "group", "aria-label": "Pages" }, tabs.map((t) => h("button", { "aria-pressed": String(t === to), onclick: () => { drawMenu(t); focus(menu.querySelector(".tabs [aria-pressed=true]")); } }, t)))], to === "Map" ? h("div", { class: "map-view" }) : to === "Powers" ? powersTab() : gameTab(title)));
    if (same) keepingPlace(menu, draw); else draw();
    if (level.building && !same) menu.querySelector(".body").scrollTop = 0;
    if (to === "Map") mapView(menu.querySelector(".map-view"), act.chart, act.trip(), art, layout);
    if (!same || !menu.contains(document.activeElement)) focus((same && at && menu.querySelector(at)) || menu.querySelector(".main"));
  }

  // ----- talking: one box for everybody's words -----
  function drawTalk() {
    const line = game.lineNow(); box.hidden = !line; skip.hidden = !(line && state.talk.scene.skip); talkShows(line && `${state.talk.scene.id} ${state.talk.line}`); if (!line) return;
    const who = people[line.who], face = who && h("div", { class: "face" }, pix(who.sprite, { up: 4, side: 3, desk: 5 }[layout.kind], { rows: 16 }));
    box.classList.toggle("asks", !!line.choices);
    box.replaceChildren(h("div", { class: `who${who ? "" : " solo"}` }, face, h("div", {}, who && h("b", {}, who.name), h("p", {}, fill(line.text)))), line.choices ? h("div", { class: "choices" }, line.choices.map((t, i) => h("button", { onclick: () => act.talk(i) }, digit(i), t))) : h("div", { class: "row2" }, wide("Next", () => act.talk(), true)));
    focus(box.querySelector("button"));
  }

  // ----- falling and finishing -----
  const hero = (name, title, ...kids) => { over.hidden = false; over.replaceChildren(h("section", { class: `hero ${name}`, role: "dialog", "aria-label": title }, h("h3", {}, title), kids)); focus(over.querySelector(".main")); };
  // The panel pauses play. A row only selects, so a stray tap never takes anything.
  function drawGather(patch) {
    const kit = level.gathering, rows = game.choices(patch);
    const total = Object.values(state.inventory).reduce((a, b) => a + b, 0), cap = game.metrics.carry;
    const held = h("div", { class: "load-count" }, kit.bag + "  " + total + " / " + cap);
    const meter = h("div", { class: "load-meter", "aria-hidden": "true" });
    meter.style.setProperty("--count", cap);
    const bars = Array.from({ length: cap }, (_, i) => h("i", { class: i < total ? "filled" : "" }));
    meter.append(...bars);
    let chosen = null;
    const take = wide(kit.choose, () => { if (chosen) act.take(patch, chosen.id); }, true, { disabled: true });
    const options = rows.map((row) => {
      const { id, left, fits } = row, m = materials[id], label = kit.labels[id];
      const name = label ? label + " › " + m.name : m.name;
      const amount = !left ? kit.gone : !fits ? kit.full : fits < left ? fits + " / " + left + " " + kit.fits : kit.take + " " + fits;
      const choose = () => {
        chosen = row;
        for (const b of options) b.setAttribute("aria-pressed", String(b === button));
        take.disabled = false;
        take.textContent = kit.take + " " + fits + " " + m.name.toLowerCase();
        bars.forEach((b, i) => b.classList.toggle("pending", i >= total && i < total + fits));
      };
      const button = h("button", { class: "yield", disabled: !fits, "aria-pressed": "false", onclick: choose },
        h("b", {}, m.symbol), h("span", {}, name), h("strong", {}, amount));
      return button;
    });
    const back = wide(kit.back, act.back);
    const note = rows.every((r) => !r.left) ? kit.refill : total === cap ? level.lines.full : rows.some((r) => kit.labels[r.id]) ? kit.hint : null;
    hero("gather", patch.name, held, meter, h("div", { class: "yields" }, options), note && h("p", {}, note),
      h("div", { class: "gather-actions" }, back, take));
    focus(options.find((b) => !b.disabled) ?? back);
  }
  const away = () => (act.trip() ? wide("Back to the map", act.map) : wide("Title screen", act.leave));
  const drawFell = () => hero("fell", "You fell", h("p", {}, "You wake up where you last proved something. Everything you've learned and built is still there."), level.lines.try && card("Try this", fill(level.lines.try)), wide("Get up", act.back, true), away());
  function drawEnd() {
    const s = state.stats, facts = level.building && !level.building.express ? material.layers.flatMap(l=>l.facts).length : lessons.flatMap((l) => l.facts).length;
    hero("end", level.end?.title ?? "You made it out", level.end?.proved && card(level.end.label ?? "You proved", level.end.proved), h("dl", { class: "score" }, [level.building && ["Discoveries", level.building.visits.filter(([id])=>state.seen.includes(id)).length + " / " + level.building.visits.length], facts && ["Right first try", `${s.firstTry} of ${facts}`], ["Time", clock(s.time)], ["Falls", s.falls]].filter(Boolean).flatMap(([k, v]) => [h("dt", {}, k), h("dd", {}, String(v))])),
      act.hoist ? [wide(level.end.hoist, act.hoist, true), away()] : level.testRoom ? [wide("Play again", act.restart, true), away()] : wide(act.onward ? "Keep going" : "Back to the map", act.onward ?? act.map, true), copyButton());
  }

  const drawFinale = () => hero("end finale", level.finale.title, h("p", {}, fill(level.finale.text)), wide("Stay a while", () => { act.storyRead(); act.back(); }, true), wide("Back to the map", () => { act.storyRead(); act.map(); })); // the end of the story so far

  const stop = layout.watch(() => { if (!study.hidden) drawStudy(); if (!box.hidden) drawTalk(); if (!menu.hidden) drawMenu(tab, menu.dataset.title === "1"); });
  return {
    drawLiftError: (to, finish) => hero("stopped", "The lift stopped", h("p", {}, `Floor ${to + 1} couldn't load. You can try again from here.`), finish ? [wide("Try again", act.hoist, true), away()] : wide("Back to the game", act.back, true)),
    drawGather, drawStudy, drawPowers, drawTalk, drawFell, drawEnd, drawFinale, lessons, drawMenu: (to, title) => { menu.dataset.title = title ? 1 : 0; drawMenu(to, title); }, clear: () => { over.hidden = true; over.replaceChildren(); },
    press: (n) => { if (!box.hidden) return box.querySelectorAll(".choices button")[n]?.click(); const s = state.study; if (s?.phase === "quiz") return study.querySelectorAll(".options button:not(:disabled)")[n]?.click(); const t = s?.layer.facts[n]?.test; study.querySelector(`[data-test="${t}"]`)?.click(); },
    remove: () => { stop(); for (const e of [study, menu, sheet, over, box, skip]) e.remove(); },
  };
}

// Draw the plan from the same grid as the game, including opened gates.
function floorGuide(game, act) {
  const { state, level } = game, { names, floor, visits, express } = level.building;
  const unit=14, seen=id=>state.seen.includes(id);
  const canvas=h("canvas",{class:"floor-plan",width:unit*level.cols,height:unit*level.rows,role:"img","aria-label":names[floor]+" floor plan"});
  const g=canvas.getContext("2d");
  const square=(x,z,c,w=1)=>{g.fillStyle=c;g.fillRect(x*unit,z*unit,w*unit,w*unit)};
  for(const c of level.cells) {
    square(c.c,c.r,c.wet?"#397590":c.metal?"#f49250":c.kind==="pit"||c.kind==="gap"&&!c.bridge?"#130f1b":c.kind==="wall"?"#503239":game.solid(c)?"#774946":"#bf9260");
    if (level.look==="kiln" && c.kind==="pit") square(c.c,c.r,"#e65322");
    if (c.hazard==="hollow") square(c.c,c.r,"#59393b");
    if (c.kind==="motor"||c.kind==="coil") square(c.x-.28,c.z-.28,c.broken?"#91e4ca":"#ffec93",.56);
  }
  function pin(x,z,label,colour) {
    square(x-1,z-1,"#281924",2);
    g.fillStyle=colour;g.textAlign="center";g.font="bold 23px sans-serif";g.fillText(label,x*unit,z*unit+8);
  }
  for (const s of level.scenes.filter(s=>s.find)){
    const [x,z]=s.pin ?? s.when.slice(3).split(",").map(Number);
    pin(x,z,seen(s.id)?"✓":"?",seen(s.id)?"#7ed9c6":"#fdd588");
  }
  for (const l of level.lifts) pin(l.by[0],l.by[1],l.up?"↑":"↓","#ffedbb");
  for (const a of level.hooks) pin(a.x,a.z,"⌒","#7ed9c6");
  const mark=game.goalNow()?.mark;
  if(mark){g.strokeStyle="#ffd23c";g.lineWidth=4;g.strokeRect((mark[0]-.6)*unit,(mark[1]-.6)*unit,unit*2.2,unit*2.2);}
  const p=state.player;g.beginPath();g.arc(p.x*unit,p.z*unit,10,0,2*Math.PI);g.fillStyle="#fffbec";g.fill();g.strokeStyle="#31182b";g.lineWidth=4;g.stroke();
  const found=visits.filter(([id])=>seen(id)).length;
  return [
    express && h("div",{class:"card express"},h("b",{},"Test lift"),names.map((name,i)=>wide(name,()=>act.ride(i),false,{disabled:i===floor}))),
    h("div",{class:"card floor-log"},h("b",{},names[floor]),h("p",{},game.goal()),canvas,
    h("p",{},"White dot = you. Gold outline = goal."),
    h("p",{},"? = discovery. Arrows = lifts.")),
    h("div",{class:"card floor-log"},
    h("b",{},"Crew’s log   "+found+" / "+visits.length),
    ...visits.filter(([,name])=>name.startsWith(String(floor+1))).map(([id,name])=>h("p",{},(seen(id)?"✓ ":"· ")+name.slice(4))),
    express && h("b",{},"Try your powers"),
    express && level.building.practice.map(line=>h("p",{class:"drills"},line)))];
}
