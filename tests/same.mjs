// Proves that moving code didn't change the game. It plays the rules from an older commit beside
// the ones in src/, with the same seeds and the same inputs, and compares them after every step:
// the state, the cells, the events, the save, and what every power would do. It names the first thing that differs.
//
//   npm run same                       every run, a few at a time
//   npm run same -- --only kiln        only the runs with this in their name
//   npm run same -- --base <commit>    compare with another commit. Normally it's BASE, below
//   npm run same -- --src <folder>     compare that folder's src/ instead of ours, to check that this script notices
//   npm run same -- --first            stop at the first difference
//   SEEDS=20 npm run same              more random runs for each place. Normally 2
import { execFileSync, fork } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { secondMaterial, written } from "./data.mjs";
import { SCRIPTS } from "./same-runs.mjs";

const BASE = "b0c7b40"; // the last commit before the rules were split
const MINE_BASE = "667cc75"; // reviewed mine rules, including the opening shot and blocked-home fixes
const ROOT = fileURLToPath(new URL("..", import.meta.url));
const given = (name) => { const at = process.argv.indexOf(`--${name}`); return at < 0 ? null : process.argv[at + 1]; };

// ---------- the two copies ----------

// Everything a run needs from one copy. Levels are read by that copy too, since reading them is part of the rules.
async function kit(folder) {
  const load = (file) => import(pathToFileURL(join(folder, "src", `${file}.js`)));
  const [rules, storeys, journey, authoring] = await Promise.all(["rules", "storeys", "journey", "authoring"].map(load));
  const shared = written("shared"), kept = new Map(), once = (name, make) => kept.get(name) ?? kept.set(name, make()).get(name);
  const data = (name) => once(name, () => (name.startsWith("levels/") ? authoring.expandLevel(written(name), shared) : written(name)));
  return { ...rules, ...storeys, ...journey, data, second: () => once("second", () => secondMaterial(data("levels/iron_01"))) };
}

// ---------- finding the first difference ----------

const show = (v) => (typeof v === "object" && v ? (Array.isArray(v) ? `a list of ${v.length}` : "an object") : typeof v === "string" ? JSON.stringify(v) : Object.is(v, -0) ? "-0" : String(v));
// met: which object on one side goes with which on the other. If two fields shared one object before, they have to share one now.
function differ(a, b, at, met) {
  if (Object.is(a, b)) return null;
  if (typeof a === "function" && typeof b === "function") return null;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return `${at} was ${show(a)}, and now it's ${show(b)}`;
  if (met.has(a) || met.has(b)) return met.get(a) === b && met.get(b) === a ? null : `${at} points to a different object than before`;
  met.set(a, b); met.set(b, a);
  if (a instanceof Set) return differ([...a], [...b], at, met);
  if (Array.isArray(a) !== Array.isArray(b)) return `${at} was ${show(a)}, and now it's ${show(b)}`;
  if (Array.isArray(a)) {
    for (let i = 0; i < Math.min(a.length, b.length); i++) { const d = differ(a[i], b[i], `${at}[${i}]`, met); if (d) return d; }
    return a.length === b.length ? null : `${at} had ${a.length} in it, and now it has ${b.length}`;
  }
  for (const k of Object.keys(a)) { if (!Object.hasOwn(b, k)) return `${at}.${k} is gone. It was ${show(a[k])}`; const d = differ(a[k], b[k], `${at}.${k}`, met); if (d) return d; }
  for (const k of Object.keys(b)) if (!Object.hasOwn(a, k)) return `${at}.${k} is new. It's ${show(b[k])}`;
  return null;
}

// What the screen asks the rules between steps. None of it may change anything, and all of it has to match.
function questions(game) {
  const { state } = game, out = { goal: game.goal(), goalNow: game.goalNow(), shadow: game.shadow(), wind: game.wind(), held: game.held(), dark: game.dark, closed: game.closed(), lift: game.atLift(), people: game.people(), line: game.lineNow(), ends: game.storyEnds(), glove: game.hasGlove(), patch: game.patchAt(), sword: game.swingAim(), swordAt: game.aimable("sword"), stats: game.enemyStats, hiding: state.enemies.map(game.hiding), tanked: state.enemies.map(game.tanked), health: state.enemies.map(game.healthOf), ways: game.ways(game.cellAt(state.player.x, state.player.z)), powers: {} };
  for (const p of state.unlocked) { const at = game.autoAim(p), l = state.player.look, ahead = { x: state.player.x + l.x * 2.4, z: state.player.z + l.z * 2.4 }; out.powers[p] = { at, there: game.target(p, at), ahead: game.target(p, ahead), ready: game.ready(p), why: game.whyNot(p), things: game.aimable(p) }; }
  return out;
}

// Levels used to keep wing and pitcher, and now they keep foe. Both are turned into the same thing here, so the settings still have to match.
const reshaped = ({ wing, pitcher, foe, ...level }) => ({ ...level, foe: foe ? [foe.kind.id, foe.setup] : pitcher ? ["pitcher", pitcher] : wing ? ["sparkwing", wing] : ["clinker", {}] });
const ASK_EVERY = 12, ALL_EVERY = 240; // steps between asking every question, and between comparing the whole level and not just its cells
function compare(was, now, step, fresh, said, count) {
  const met = new Map(), look = (a, b, at) => differ(a, b, at, met);
  const events = [was.takeEvents(), now.takeEvents()]; for (const e of events[0]) count(e.type);
  const all = fresh || step % ALL_EVERY === 0, first = look(was.state, now.state, "state") ?? look(all ? reshaped(was.level) : was.level.cells, all ? reshaped(now.level) : now.level.cells, all ? "level" : "level.cells") ?? look(...events, "events") ?? look(...said, "what a call returned");
  if (first) return first;
  const saves = [was.toSave(), now.toSave()], texts = saves.map((s) => JSON.stringify(s));
  if (texts[0] !== texts[1]) return differ(...saves, "save", new Map()) ?? "the save has the same things in a different order";
  if (all) { const d = differ({ ...was, state: 0, level: 0 }, { ...now, state: 0, level: 0 }, "game", new Map()); if (d) return d; }
  if (step % ASK_EVERY) return null;
  const answers = differ(questions(was), questions(now), "answers", met); if (answers) return answers;
  return JSON.stringify(was.toSave()) === texts[0] && JSON.stringify(now.toSave()) === texts[1] ? null : "asking a question changed the save";
}

const SAVING = ["readSave", "storey", "packFloor", "ride", "keepPlace", "readJourney", "openPlace"]; // what these hand back has to match too
const lehmer = (seed) => () => ((seed = (seed * 48271) % 2147483647) - 1) / 2147483646;
// Each side runs its own copy of the script with its own dice. A script yields its game after every step.
function race(kits, { name, seed, script }, count) {
  const said = [[], []], turns = kits.map((k, i) => {
    const note = (result) => { said[i].push(result); return result; }, heard = (f) => (...args) => { const out = f(...args); note(structuredClone(out)); return out; };
    return script({ ...k, ...Object.fromEntries(SAVING.map((f) => [f, heard(k[f])])) }, lehmer(seed), note);
  });
  let step = 0, last = null, other = null;
  for (; ; step++) {
    const [a, b] = turns.map((t) => { try { return t.next(); } catch (e) { return { threw: e }; } });
    const where = () => `${name}, step ${step}${last ? ` (${last.state.stats.time.toFixed(2)} s in)` : ""}`;
    if (a.threw || b.threw) return { step, wrong: a.threw?.message === b.threw?.message ? `${where()}: the script itself failed. ${a.threw.stack}` : `${where()}: ${a.threw ? `it used to fail with "${a.threw.message}"` : "it used to work"}, and now ${b.threw ? `it fails with ${b.threw.stack}` : "it works"}` };
    if (a.done !== b.done) return { step, wrong: `${where()}: one side finished before the other` };
    if (a.done) { const wrong = last && differ(reshaped(last.level), reshaped(other.level), "level", new Map()); return wrong ? { step, wrong: `${where()}, at the end: ${wrong}` } : { step, ended: a.value }; }
    const wrong = compare(a.value, b.value, step, a.value !== last, said, count); if (wrong) return { step, wrong: `${where()}: ${wrong}` };
    last = a.value; other = b.value; said[0].length = said[1].length = 0;
  }
}

// ---------- which events there are ----------

// Every name one copy of the rules could give an event: the ones written in an emit, the ones a power passes on, and the kinds of water.
function eventNames(folder) {
  const inside = ["rules", "enemies", "powers", "items"].map((d) => join(folder, "src", d)).filter(existsSync).flatMap((d) => readdirSync(d).map((f) => join(d, f)));
  const source = [join(folder, "src/rules.js"), ...inside].map((f) => readFileSync(f, "utf8")).join("\n"), names = new Set(["stale", "current", "undertow"]);
  const words = (s) => { for (const [, w] of s.replace(/=== "\w+"/g, "").matchAll(/"(\w+)"/g)) names.add(w); };
  for (const [, type] of source.matchAll(/\bemit\(([^,){]*)/g)) words(type);
  for (const [, said] of source.matchAll(/\bopenAll\(\w+, ("\w+")/g)) words(said);
  for (const [, does] of source.matchAll(/\b(?:here|does)\(([^,)]*)/g)) words(does);
  for (const [, does] of source.matchAll(/\bdoes: ([^,}]*)/g)) words(does);
  names.delete("nothing"); return names;
}

// ---------- running them ----------

function unpack(commit) {
  const folder = mkdtempSync(join(tmpdir(), "same-"));
  let tar; try { tar = execFileSync("git", ["archive", commit, "src"], { cwd: ROOT, maxBuffer: 1 << 28 }); } catch { console.error(`Can't read commit ${commit}. A shallow clone may not have it: run git fetch --unshallow.`); process.exit(2); }
  execFileSync("tar", ["-x", "-C", folder], { input: tar }); writeFileSync(join(folder, "package.json"), '{"type":"module"}'); return folder;
}

if (process.send) { // one of several workers: it's handed one run at a time
  const [, , old, src, mine] = process.argv, kits = [await kit(old), await kit(src)], newer = [await kit(mine), kits[1]], runs = new Map(SCRIPTS(kits[0], Number(process.env.SEEDS) || 2).map((r) => [r.name, r]));
  process.on("message", (name) => { const run = runs.get(name), seen = {}, result = race(run.mine ? newer : kits, run, (type) => { seen[type] = (seen[type] ?? 0) + 1; }); process.send({ name, seen, ...result }); });
  process.send({ ready: true });
} else {
  const old = unpack(given("base") ?? BASE), mine = unpack(MINE_BASE), src = given("src") ? resolve(given("src")) : ROOT, began = Date.now();
  process.on("exit", () => { for (const dir of [old, mine]) rmSync(dir, { recursive: true, force: true }); }); process.on("SIGINT", () => process.exit(130));
  const only = given("only"), selected = SCRIPTS(await kit(old), Number(process.env.SEEDS) || 2).filter(r => !only || r.name.includes(only));
  const newer = new Set(selected.filter(r => r.mine).map(r => r.name)), todo = selected.map(r => r.name), total = todo.length;
  console.log(`${total - newer.size} legacy runs against ${given("base") ?? BASE}. ${newer.size} mine-only runs against ${MINE_BASE}. The old game cannot play the mine.`);
  if (!total) { console.error(`No run has "${only}" in its name.`); process.exit(2); }
  const seen = {}, legacy = {}, wrong = []; let steps = 0, finished = 0, stopping = false;
  await Promise.all(Array.from({ length: Math.min(total, Math.max(1, availableParallelism() - 1)) }, () => new Promise((done, fail) => {
    const worker = fork(fileURLToPath(import.meta.url), [old, src, mine]), next = () => (todo.length ? worker.send(todo.shift()) : (worker.disconnect(), done()));
    worker.on("message", (m) => {
      if (m.ready) return next();
      finished++; steps += m.step; for (const [k, n] of Object.entries(m.seen)) seen[k] = (seen[k] ?? 0) + n;
      if (!newer.has(m.name)) Object.assign(legacy, m.seen);
      if (m.wrong) { wrong.push(m.wrong); console.log(`DIFFERENT  ${m.wrong}`); if (process.argv.includes("--first")) { stopping = true; process.exit(1); } } else console.log(`same       ${m.name}: ${m.step} steps${m.ended ? `, ${m.ended}` : ""}`);
      next();
    });
    worker.on("error", (e) => { if (!stopping) fail(e); }); worker.on("exit", (code, signal) => { if (code || signal) { console.error(`A worker stopped early (${signal ?? `code ${code}`}), so this proves nothing.`); process.exit(1); } });
  })));
  const original = eventNames(old), names = new Set([...original, ...eventNames(mine), ...eventNames(src)]), missed = [...names].filter(n => !seen[n]), lost = [...original].filter(n => !legacy[n]), extra = Object.keys(seen).filter((n) => !names.has(n));
  console.log(`\n${finished} runs, ${steps} steps, ${Math.round((Date.now() - began) / 1000)} s. ${wrong.length} came out different.`);
  console.log(`${names.size - missed.length} of ${names.size} kinds of event happened.${missed.length ? ` Never: ${missed.join(", ")}` : ""}${extra.length ? ` Not in the list: ${extra.join(", ")}` : ""}`);
  if (!only) console.log(`Legacy runs alone reached ${original.size - lost.length}/${original.size} original event types.${lost.length ? " Missing: " + lost.join(", ") : ""}`);
  if (finished !== total || wrong.length || (!only && (lost.length || missed.length || extra.length))) process.exitCode = 1;
}
