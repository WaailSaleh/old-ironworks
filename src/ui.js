// Puts the play screen and everything that covers it together for one level. It reads the game and asks main.js to change it.
import { createHud } from "./hud.js";
import { createScreens } from "./screens.js";
import { sorted } from "./order.js";

const READ = 3; // seconds

export function createUI({ stage, game, powers, people, materials, art, settings, layout, act }) {
  const { state, material, level } = game, words = (t) => t.replaceAll("{Click}", layout.touch ? "Tap" : "Right click"), layerOf = (p) => material.layers.find((l) => l.power === p);
  // What a power is called and made from. The material you're learning it from knows best.
  const book = {
    name: (p) => powers[p].name, element: (p) => (layerOf(p) ? material.name : powers[p].element), symbol: (p) => (layerOf(p) ? material.symbol ?? material.name.slice(0, 2) : powers[p].symbol),
    order: () => sorted(state.unlocked, settings.sort, { powers, unlocked: state.unlocked, uses: state.uses, mine: settings.mine, elementOf: book.element }),
    next: () => { const left = level.studies.map((s) => s.layer.power).filter((p) => !state.unlocked.includes(p)), goal = level.goals.map((g) => g.until.split(":")).find(([k, p]) => k === "power" && left.includes(p)); return goal?.[1] ?? left[0] ?? null; },
    locked: (p) => { const s = level.studies.find((o) => o.layer.power === p); return `${powers[p].name} is locked. Study the ${s.layer.label ?? s.name}.`; },
  };
  const fillFor = (text, p) => words(text).replaceAll("{people}", game.people()).replaceAll("{material}", (p ? book.element(p) : material.name).toLowerCase());
  const fill = (text) => fillFor(text, null);
  const told = Object.fromEntries(Object.entries(powers).filter(([, o]) => o?.name).map(([p, o]) => [p, { ...o, short: o.short && fillFor(o.short, o.element ? p : null), get how() { return o.how?.map((t) => fillFor(t, p)); }, fails: o.fails && Object.fromEntries(Object.entries(o.fails).map(([k, t]) => [k, fillFor(t, o.element ? p : null)])) }]));
  const hud = createHud({ stage, game, materials, art, book, settings, layout, act }), screens = createScreens({ stage, game, materials, powers: told, people, art, book, settings, layout, act, fill, hud });

  const clang = () => (state.unlocked.includes("break") ? level.lines.clang_break : null) ?? level.lines.clang;
  let held = 0, waiting = null; // the line after the armour comes off can be read before the fire's lines take its place
  function handle(e) {
    if (["strip", "uncover"].includes(e.type)) held = state.time + READ;
    if (["swell", "steer"].includes(e.type) && state.time < held) waiting = e.type; else if (e.type === "clang") hud.answer(clang()); else if (e.why && told[e.power].fails?.[e.why]) hud.answer(told[e.power].fails[e.why]); else if (told[e.power]?.says?.[e.type]) hud.answer(told[e.power].says[e.type]); else hud.speak(level.lines[e.type]);
    if (e.type === "unlock") hud.setFresh(e.power);
    if (["block", "bridge", "strip", "gate", "crumble", "pocket", "split", "uncover", ...Object.keys(powers)].includes(e.type)) hud.setFresh(null);
    if (["talk", "line", "talked"].includes(e.type)) screens.drawTalk();
  }
  const whyNot = (p) => { const why = game.whyNot(p); hud.answer((why ? told[p].fails?.[why] : clang()) ?? "This won't work here."); };
  if (state.study) screens.drawStudy(); if (state.talk) screens.drawTalk();
  function update(dt, running) {
    if (waiting && state.time >= held) { if (state.enemies.some((e) => e.alive && e.phase === waiting)) hud.speak(level.lines[waiting]); waiting = null; } // too late to be any use? Then it waits for the next breath
    hud.update(dt, running);
  }
  return { ...screens, hud, handle, whyNot, update, remove: () => { hud.remove(); screens.remove(); } };
}
