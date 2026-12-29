// Builds the game, orders each step and exposes the public API. The files in rules/, enemies/, powers/ and items/ share w.
// Runs in the browser and in Node, so tests can play it without a screen.
// It never names a material. Everything about one lives in data/.

export { SAVE_VERSION, readSave } from "./rules/save.js";
export { NO_MATERIAL, parseLevel } from "./level.js";
export { circuit, swingPath, bridgeRun, jumpOn, waysFrom, solveLevel, checkLevel } from "./routes.js";
import { SHUT, SOLID } from "./terrain.js";
import { cellIn, nearby } from "./cells.js";
import { NO_MATERIAL, parseLevel, layerFor } from "./level.js";
import { jumpOn, waysFrom, supplied, HALF_BLOCK } from "./routes.js";
import { makeBodies } from "./rules/bodies.js";
import { LANDED, makePlayer } from "./rules/player.js";
import { makeCombat } from "./rules/combat.js";
import { makeReactions } from "./rules/reactions.js";
import { makeTalk } from "./rules/talk.js";
import { makeStudy } from "./rules/study.js";
import { makeGoals } from "./rules/goals.js";
import { fitCounts, makeSave } from "./rules/save.js";
import { ENEMIES, makeEnemy } from "./enemies/index.js";
import { POWERS, familyOf, isPower, makePowers } from "./powers/index.js";
import { ITEMS, makeItems } from "./items/index.js";

// ---------- content ----------

export function checkMaterial(material) {
  const problems = [], ids = new Set();
  const id = (x, what) => { if (!x) problems.push(`${what} has no id`); else if (ids.has(x)) problems.push(`${x} is used twice`); ids.add(x); };
  for (const l of material.layers) {
    id(l.id, "a layer");
    if (!isPower(l.power)) problems.push(`${l.id}: unknown power "${l.power}"`);
    if (l.facts.map((f) => f.test).join() !== "strike,heat,look") problems.push(`${l.id}: needs one fact each for strike, heat and look`);
    for (const f of l.facts) {
      id(f.id, "a fact");
      if (f.tool && !["hammer", "flame", "lens", "magnet", "blade"].includes(f.tool)) problems.push(`${f.id}: unknown tool "${f.tool}"`);
      if (!/^https:\/\//.test(f.source ?? "")) problems.push(`${f.id}: no source`);
      if ((f.questions ?? []).length < 2) problems.push(`${f.id}: needs two questions, so a wrong answer can offer another`);
      for (const q of f.questions ?? []) {
        id(q.id, "a question");
        if (q.options.length !== 4 || new Set(q.options.map((o) => o.trim().toLowerCase())).size !== 4) problems.push(`${q.id}: needs four different options`);
        if (!(q.answer >= 0 && q.answer < 4)) problems.push(`${q.id}: the answer must be one of the options`);
        if (!q.prompt || !q.why) problems.push(`${q.id}: needs a prompt and a reason`);
      }
    }
  }
  return problems;
}

// ---------- the game ----------

// carried: what you bring from other places, as { unlocked, learned, selected, uses, seen, people }. A save already holds its own copy.
// materials: the id of every material you can carry, in the order they're shown. The one this level teaches always counts.
export function createGame({ levelData, material: studied, materials = [], metrics: M, save = null, carried = null, random = Math.random, enemies = ENEMIES }) {
  const material = studied ?? NO_MATERIAL, level = parseLevel(levelData, material, enemies), J = jumpOn(level, M), W = M.swim, T = M.player.tall;
  const kinds = [...new Set([...materials, material.id, ...level.patches.flatMap((p) => Object.keys(p.stock))])].filter(Boolean);
  const cellAt = (x, z) => cellIn(level, x, z);
  const top = (cell) => (cell.kind === "pit" ? cell.height - M.world.pit_depth : cell.height + (cell.block ? HALF_BLOCK : 0));
  const feet = (body) => body.ground + (body.lift ?? 0); // ground is whatever is straight below you, and lift is how far above it you are
  const solid = (cell) => !cell || SOLID.has(cell.kind) || ((SHUT.has(cell.kind) || cell.kind === "study") && !cell.broken) || (cell.kind === "gap" && !cell.bridge);
  const layerOf = (id) => material.layers.find((l) => l.id === id);
  let events = [];
  const emit = (type, data = {}) => events.push({ type, ...data });
  const gap2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const hole = (cell) => cell.kind === "pit" || cell.wet;
  const grounded = (p) => !p.air && !p.swim;
  function unlit(cell) { return !!cell?.gloom && !state.lit; }
  // Someone standing in the dark, further off than your light reaches. You can't see them, and nothing aims at them for you.
  function hiding(e) { return !!cellAt(e.x, e.z).gloom && !(state.lit && gap2(e, state.player) < M.powers.lamp.see); }
  function didUse(what) { if (!state.stats.used?.includes(what)) (state.stats.used ??= []).push(what); }

  // What the files in src/rules/ share: the level, the numbers, the state, and every function that another file calls.
  // stats: the numbers in force for enemies: normal, or lighter on touch screens, and then light is on.
  const w = { level, material, kinds, carried, random, M, J, W, T, stats: M.enemy, light: false, cellAt, top, feet, solid, layerOf, emit, gap2, hole, grounded, unlit, hiding, didUse };

  const healthOf = (e) => kindOf(e).health(e);
  const newEnemy = (home) => ({ ...home, home, ground: top(cellAt(home.x, home.z)), hp: healthOf({ home, armoured: level.armour }), armoured: level.armour, rooted: 0, gas: [], end: null, fire: null, burnt: false, press: 0, alive: true, phase: "sleep", t: 0, flash: 0, dir: { x: -1, z: 0 }, flip: true });
  const state = {
    mode: "play", time: 0, hand: "sword", drawn: {},
    player: { ...level.start, ground: top(cellAt(level.start.x, level.start.z)), facing: "down", flip: false, look: { x: 0, z: 1 }, moving: false, hearts: M.player.hearts, hurt: 0, safe: 0, cast: 0, push: null, bubble: 0, breath: 1, beat: 0, ...LANDED(), swim: cellAt(level.start.x, level.start.z).wet, holding: false, firm: { ...level.start }, caught: null, blown: false, shut: false, glow: null },
    enemies: [], pockets: [], coals: [], mark: null, // mark: the one spot you can jump back to, as { x, z }
    live: [], ...arriveWith(carried), cool: 0, swung: 0, blocks: [], highest: 0, furthest: 0, near: null, study: null, talk: null, dead: 0, done: false,
    checkpoint: { ...level.start },
    due: 0,
    people: carried?.people ?? null, picks: [], // who you turned out to be: null until you've been asked, and "none" if you walked off first
    stats: { time: 0, asked: 0, wrong: 0, firstTry: 0, falls: 0, missed: [], tried: [], marks: {}, used: [] },
  };
  w.state = state;
  state.lit = false; // your lamp
  state.link = null; // the hot thing you've picked to take heat from, and for how much longer
  state.pebbles = []; state.loose = null; // the last dry throw stays briefly within reach of a pocket
  state.arrived = { unlocked: [...state.unlocked], learned: [...state.learned], selected: state.selected, uses: { ...state.uses }, seen: [...state.seen] }; // to start the place over
  // ----- the files in src/rules/ -----
  Object.assign(w, makeBodies(w), makePlayer(w), makeCombat(w), makeReactions(w), makeTalk(w), makeStudy(w), makeGoals(w), makeSave(w));
  const foes = makeEnemy(w, level.foe), kindOf = () => foes; w.kindOf = kindOf; // how an enemy behaves. A level has one kind, so for now they all get the same answer
  w.healthOf = healthOf; state.enemies = level.enemies.map(newEnemy);
  w.powers = makePowers(w); w.items = makeItems(w);
  const { settle, respawn, closed, isMet, goalNow, goal, held, face, listenForJump, rise, pullUp, sink, hollowed, gusty, wind, darkNow, breathe, putBack, shadow, walk, toSave, isWhole, restore, canStudy, openStudy, testsLeft, runTest, startQuiz, answer, next, closeStudy, lineNow, talkOn, storyEnds, storyRead, skipTalk, releaseShutters } = w;

  function arriveWith(c) {
    const taught = level.given.flatMap((p) => layerFor(material, p)?.facts.map((f) => f.id) ?? []), unlocked = [...new Set([...(c?.unlocked ?? []), ...level.given])];
    return { unlocked, learned: [...new Set([...(c?.learned ?? []), ...taught])], selected: c?.selected ?? unlocked[0] ?? null, uses: { ...c?.uses }, seen: [...(c?.seen ?? [])], inventory: fitCounts(c?.inventory, kinds, M.carry) };
  }

  const atLift = () => {
    const p = state.player;
    if (!level.building || state.mode !== "play" || !grounded(p) || p.lost || p.leap || p.dash) return null;
    return level.lifts.find(l => nearby(l.by.join(), p.x, p.z) && (!(l.forward ?? l.up) || !closed())) ?? null;
  };
  function step(dt, move = { x: 0, z: 0 }) {
    if (state.mode === "won") return;
    state.stats.time += dt;
    for (const g of level.goals) for (const until of [g.until, ...(g.past ?? []).filter((w) => w.startsWith("column:"))]) if (!(until in state.stats.marks) && isMet({ until })) state.stats.marks[until] = Math.round(state.stats.time);
    if (state.mode === "study" || state.mode === "talk") return;
    const still = !wind().blowing; state.time += dt; if (still && wind().blowing && gusty.some((c) => gap2(c, state.player) < 7)) emit("gust");
    const p = state.player;
    p.hurt = Math.max(0, p.hurt - dt); p.safe = Math.max(0, p.safe - dt); p.cast = Math.max(0, p.cast - dt); state.cool = Math.max(0, state.cool - dt); state.swung = Math.max(0, state.swung - dt);
    if (state.mode === "dead") { if (!p.lost) rise(p, dt, false); state.dead -= dt; if (state.dead <= 0) respawn(); return; }

    p.moving = false; settle(p); if (!p.air && !p.lost && cellAt(p.x, p.z).wet && feet(p) <= level.water - W.deep + 1e-6) p.swim = true; listenForJump(p, dt, move); breathe(p, dt); sink(p, dt); hollowed(p);
    if (p.lost > 0) { if ((p.lost -= dt) <= 0) { p.lost = 0; putBack(p); } }
    else if (p.grab) pullUp(p, dt);
    else walk(p, dt, move);
    state.near = level.studies.filter((s) => !s.cell.broken && canStudy(s)).map((s) => ({ s, d: gap2(s, p) })).filter((o) => o.d <= M.study_reach).sort((a, b) => a.d - b.d)[0]?.s ?? null;
    for (const e of state.enemies) if (e.alive) kindOf(e).step(e, dt);
    for (const { id } of POWERS) w.powers[id].tick?.(dt); // whatever they've left behind
    if (state.mode === "play" && level.choosing && state.people === null && gap2({ x: level.choosing.area[0], z: level.choosing.area[1] }, p) > level.choosing.area[2]) state.people = "none"; // you walked off, and nobody says a word about it
    const waiting = w.waitingForSpace();
    const scene = state.mode === "play" && (!p.air || p.swim) && !p.dash && !p.lost && level.scenes.find((s) => s.when !== waiting && !state.seen.includes(s.id) && (s.when === "arrive" || isMet({ until: s.when })) && !(s.still && p.moving) && (s.needs ?? []).every((w) => isMet({ until: w })));
    state.due = scene && scene === state.next ? state.due + dt : scene ? dt : 0; state.next = scene || null;
    if (scene && state.due >= (scene.after ?? 0)) { state.due = 0; state.mode = "talk"; state.talk = { scene, line: 0, picked: [] }; emit("talk", { scene: scene.id }); return; }
    const shut = cellAt(p.x, p.z).exit && closed(); if (shut && !p.shut) emit("closed", { x: p.x, z: p.z }); p.shut = shut;
    if (state.mode === "play" && cellAt(p.x, p.z).exit && !p.air && !shut && !level.lifts.some(l => l.forward ?? l.up)) { state.mode = "won"; state.stats.marks.exit = Math.round(state.stats.time); emit("won"); }
  }

  // ----- powers -----

  // What would happen if this power were used at this point? The screen shows it, and usePower does it.
  // Each power's own file answers, and is told:
  //   p, own     you, and the cell you're in
  //   dir, d     which way the point is, and how far
  //   point      where it was aimed, and aimed: the cell there
  //   far, cell  as much of d as the power reaches, and the cell there
  //   foe, at    the enemy closest to that, as { e, d }. at is the enemy itself, if it's right there
  //   along      the first cell on the way that passes a test
  //   here, no   the two answers: here("bridge", { cells }) or no("other"), which is a reason in data/powers.json
  function target(power, point) {
    const p = state.player, spec = M.powers[power], own = cellAt(p.x, p.z);
    const dx = point.x - p.x, dz = point.z - p.z, d = Math.hypot(dx, dz) || 1e-6, dir = d < 0.01 ? { ...p.look } : { x: dx / d, z: dz / d };
    const far = Math.min(d, spec.reach), x = p.x + dir.x * far, z = p.z + dir.z * far, cell = cellAt(x, z), aimed = cellAt(point.x, point.z) ?? cell;
    const foe = state.enemies.filter((e) => e.alive && !hiding(e)).map((e) => ({ e, d: Math.hypot(e.x - x, e.z - z) })).sort((a, b) => a.d - b.d)[0], at = foe?.d < 1.15 ? foe.e : null;
    const along = (test) => { for (let s = 0.2; s <= far + 0.3; s += 0.1) { const c = cellAt(p.x + dir.x * s, p.z + dir.z * s); if (c && test(c)) return c; } return null; };
    const none = (why, cells) => ({ ok: false, does: "nothing", cells, dir, why }), spot = cell && !solid(cell) ? [cell] : [];
    if (!supplied(level, spec, power, own, state.inventory, carried?.reserve)) return none("missing", spot);
    const here = (does, more) => ({ ok: true, does, cells: [own], dir, ...more }), no = (why) => none(why, familyOf(power) === "build" ? spot : []);
    return w.powers[power].aim({ p, own, dir, d, point, aimed, far, cell, foe, at, along, here, no });
  }
  function usePower(power, point) {
    const p = state.player; if (state.mode !== "play" || state.cool > 0 || !state.unlocked.includes(power)) return null;
    if (familyOf(power) !== "build" && (p.lost || p.grab || p.push || p.dash || p.leap)) return null;
    const t = target(power, point);
    face(t.dir); p.cast = 0.28; state.cool = M.powers[power].cooldown;
    if (t.ok) state.uses[power] = (state.uses[power] ?? 0) + 1; else w.powers[power].miss?.(t);
    if (!t.ok) { emit("fizzle", { x: p.x + t.dir.x, z: p.z + t.dir.z, power, why: t.why }); return t; }
    w.powers[power].use(t);
    emit(t.does, { power, why: t.why, cells: t.cells.map((c) => c.i), x: t.at?.x ?? t.foe?.x ?? t.cells[0]?.x ?? p.x, z: t.at?.z ?? t.foe?.z ?? t.cells[0]?.z ?? p.z, dir: t.dir });
    return t;
  }

  // Tall things a pointer can be on, for the powers that care which one it is.
  const thing = (o, low, height, half) => ({ x: o.x, z: o.z, low, high: low + height, half });
  const foeThings = (test = () => true) => state.enemies.filter((e) => e.alive && !hiding(e) && test(e)).map((e) => thing(e, e.ground, 1.1, 0.6));
  const aimable = (id) => (w.powers[id] ?? w.items[id])?.things?.() ?? [];
  // For a thumb or the F key: use a power on whatever it makes most sense to use it on. Its pick() is told:
  //   p, near    you, and the closest enemy within reach that's worth aiming at
  //   foes       visible enemies this power can pick, including sleepers
  //   reach      is this close enough?
  //   goal       the spot your goal marks, if using the power there would do one of these
  //   tries      what aiming at something would do
  // With nothing to pick, it goes straight ahead.
  function autoAim(power) {
    const p = state.player, ahead = { x: p.x + p.look.x * 1.4, z: p.z + p.look.z * 1.4 }, q = w.powers[power], reach = (at) => gap2(at, p) <= M.powers[power].reach + 0.6;
    const foes = level.foe.kind.skips?.includes(power) ? [] : state.enemies.filter((e) => e.alive && !hiding(e));
    const near = foes.filter((e) => (e.phase !== "sleep" || state.unlocked.includes(level.wakesOn)) && reach(e)).sort((a, b) => gap2(a, p) - gap2(b, p))[0];
    const goal = (does) => { const g = goalNow()?.mark, spot = g && level.cells[g[1] * level.cols + g[0]]; return spot && reach(spot) && does.includes(target(power, spot).does) ? spot : undefined; };
    const tries = familyOf(power) === "charged" ? (o) => q.aim({ p, dir: ahead, point: o, here: () => ({ ok: true }), no: () => ({ ok: false }) }) : (o) => target(power, o);
    const at = q.pick?.({ p, near, foes, reach, goal, tries }) ?? ahead; return { x: at.x, z: at.z };
  }
  // Would it do something from here, on whatever it would pick? The buttons light up when it would.
  const ready = (power) => { if (!state.unlocked.includes(power)) return false; const t = target(power, autoAim(power)); return t.ok && t.does !== "letgo" && !(t.does === "spike" && t.foe.armoured); }; // a spike only clangs off armour

  const whyNot = (power) => { const t = target(power, autoAim(power)); if (t.does === "letgo") return "colder"; return t.ok ? null : t.why ?? "other"; };

  // ----- what you carry -----

  const amount = (id) => state.inventory[id] ?? 0, whole = (n) => Number.isInteger(n) && n > 0;
  const roomFor = (id) => (kinds.includes(id) ? M.carry - kinds.reduce((sum, k) => sum + amount(k), 0) : 0); // one total, shared by every material
  // Takes as much as there is room for and reports the actual amount.
  function collect(id, n = 1) { const took = whole(n) ? Math.min(n, roomFor(id)) : 0; if (took) state.inventory[id] = amount(id) + took; return took; }
  // All of it or nothing: false if you don't have that much.
  function spend(id, n = 1) { if (!whole(n) || !kinds.includes(id) || amount(id) < n) return false; state.inventory[id] -= n; return true; }

  function swapHand() { // to the next thing you have
    const have = ITEMS.filter((o) => w.items[o.id].has()); if (have.length < 2 || state.mode !== "play") return false;
    state.hand = have[(have.findIndex((o) => o.id === state.hand) + 1) % have.length].id;
    return true;
  }

  // What's left here that those files call.
  Object.assign(w, { newEnemy, amount, thing, foeThings, roomFor, collect });

  if (save && isWhole(save)) { restore(save); w.resumeTalks(); } // a damaged one is left out: you start this place again, with what you carry
  releaseShutters();

  // The test lift can skip a locked gate. Returning to that landing would
  // strand the player on the far side, so use the floor entrance until it opens.
  if (level.building?.express && closed() && level.lifts.some(l =>
    (l.forward ?? l.up) && nearby(l.by.join(), state.checkpoint.x, state.checkpoint.z))) {
    state.checkpoint = { ...level.start };
    Object.assign(state.player, level.start, { ground: top(cellAt(level.start.x, level.start.z)), firm: { ...level.start } });
  }

  const { sword, glove } = w.items;
  // Gathering has its own picker. With the glove on, swingAim still previews the sword and swing refuses to strike.
  const heldWeapon = () => state.hand === "glove" ? sword : w.items[state.hand];
  return {
    atLift, swapHand, swing: (at) => heldWeapon().use(at), swingAim: () => heldWeapon().pick?.() ?? null, hasGlove: glove.has, patchAt: glove.use, choices: glove.choices, gather: glove.gather, leavePatches: glove.leavePatches,
    level, state, material, materials: kinds, metrics: M, powers: [...new Set([...material.layers.map((l) => l.power), ...level.given, ...state.unlocked])], step, target, usePower, openStudy, runTest, testsLeft, startQuiz, answer, next, closeStudy, collect, spend, goal, goalNow, toSave, cellAt, top, solid, feet, shadow, wind, closed, held: () => held(state.player), get dark() { return darkNow(); },
    ways: (cell) => waysFrom(level, M, cell, new Set(state.unlocked.filter((p) => p !== "burst" && familyOf(p) !== "charged")), false, state.inventory, carried?.reserve), // a burst isn't a jump, and nor is a wire, so whoever asks plans those themselves
    people: () => level.choosing?.peoples.find((o) => o.id === state.people)?.name ?? "",
    select(power) { if (state.unlocked.includes(power)) { state.selected = power; return true; } return false; },
    takeEvents() { const e = events; events = []; return e; },
    layerOf, autoAim, aimable, ready, whyNot, hiding, tanked: w.powers.transfer.tanked, lineNow, talkOn, skipTalk, storyEnds, storyRead,
    get enemyStats() { return w.stats; }, healthOf,
    lighten(on) { w.light = !!on; w.stats = on ? { ...M.enemy, ...M.enemy_light, fire: { ...M.enemy.fire, ...M.enemy_light.fire } } : M.enemy; for (const e of state.enemies) e.hp = Math.min(e.hp, healthOf(e)); },
  };
}
