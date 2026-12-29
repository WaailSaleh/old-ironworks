// The whole game with no graphics: level, movement, powers, study, quiz, enemy, save.
// Runs in the browser and in Node, so tests can play it without a screen.
// It never names a material. Everything about one lives in data/.

export { SAVE_VERSION, readSave } from "./rules/save.js";
export { NO_MATERIAL, parseLevel } from "./level.js";
export { circuit, swingPath, bridgeRun, jumpOn, waysFrom, solveLevel, checkLevel } from "./routes.js";
import { SHUT, SOLID, MOVES, CHARGED, BUILDS, GIVES } from "./terrain.js";
import { cellIn, around, clump, nearby } from "./cells.js";
import { NO_MATERIAL, parseLevel, layerFor } from "./level.js";
import { circuit, swingPath, bridgeRun, jumpOn, waysFrom, supplied, HALF_BLOCK } from "./routes.js";
import { makeBodies } from "./rules/bodies.js";
import { LANDED, makePlayer } from "./rules/player.js";
import { makeCombat } from "./rules/combat.js";
import { makeReactions } from "./rules/reactions.js";
import { makeTalk } from "./rules/talk.js";
import { makeStudy } from "./rules/study.js";
import { makeGoals } from "./rules/goals.js";
import { fitCounts, makeSave } from "./rules/save.js";
import { ENEMIES, makeEnemy } from "./enemies/index.js";
import { makeBubble } from "./powers/bubble.js";
import { makeBurst } from "./powers/burst.js";
import { makeMark } from "./powers/mark.js";
import { makePress } from "./powers/press.js";
import { makeBurn } from "./powers/burn.js";
import { makeLamp } from "./powers/lamp.js";
import { makePebble } from "./powers/pebble.js";
import { makeTransfer } from "./powers/transfer.js";

// ---------- content ----------

export function checkMaterial(material) {
  const problems = [], ids = new Set(), powers = new Set([...BUILDS, ...MOVES, ...CHARGED]);
  const id = (x, what) => { if (!x) problems.push(`${what} has no id`); else if (ids.has(x)) problems.push(`${x} is used twice`); ids.add(x); };
  for (const l of material.layers) {
    id(l.id, "a layer");
    if (!powers.has(l.power)) problems.push(`${l.id}: unknown power "${l.power}"`);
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
  Object.assign(w, makeBodies(w), makePlayer(w), makeCombat(w), makeReactions(w), makeTalk(w), makeStudy(w), makeGoals(w), makeSave(w), makeBubble(w), makeBurst(w), makeMark(w), makePress(w), makeBurn(w), makeLamp(w), makePebble(w), makeTransfer(w));
  const foes = makeEnemy(w, level.foe), kindOf = () => foes; w.kindOf = kindOf; // how an enemy behaves. A level has one kind, so for now they all get the same answer
  w.healthOf = healthOf; state.enemies = level.enemies.map(newEnemy);
  const { settle, over, canSee, clearTo, stun, respawn, strike, closed, isMet, goalNow, goal, held, face, listenForJump, rise, pullUp, sink, hollowed, gusty, wind, darkNow, breathe, putBack, shadow, walk, burning, takeIn, fadeGlow, runLive, startMotor, lower, toSave, isWhole, restore, canStudy, openStudy, testsLeft, runTest, startQuiz, answer, next, closeStudy, lineNow, talkOn, storyEnds, storyRead, skipTalk, releaseShutters, pocketSpot, makePocket, movePockets, aimBurn, layCoal, tendCoals, coalSpot, landingBy, aimLamp, tendLamp, aimMark, jumpBack, aimPebble, pebbleAim, toss, movePebbles, aimPress, tanked, heatOf, HOT, sameEnd, aimTransfer, transferAim, moveHeat, tendHeat } = w;

  function arriveWith(c) {
    const taught = level.given.flatMap((p) => layerFor(material, p)?.facts.map((f) => f.id) ?? []), unlocked = [...new Set([...(c?.unlocked ?? []), ...level.given])];
    return { unlocked, learned: [...new Set([...(c?.learned ?? []), ...taught])], selected: c?.selected ?? unlocked[0] ?? null, uses: { ...c?.uses }, seen: [...(c?.seen ?? [])], inventory: fitCounts(c?.inventory, kinds, M.carry) };
  }

  // ----- moves: a dash, a leap at someone, being rooted, and breathing underwater -----

  function aimMove(power, { p, dir, foe, d }) {
    const own = cellAt(p.x, p.z), here = (does, more) => ({ ok: true, does, cells: [own], dir, ...more }), no = (why) => ({ ok: false, does: "nothing", cells: [], dir, why }), at = foe && foe.d < 1.15 && foe.e;
    if (power === "lamp") return aimLamp(here, no);
    if (power === "transfer") return aimTransfer({ x: p.x + dir.x * d, z: p.z + dir.z * d }, here, no);
    if (power === "pebble") return aimPebble({ x: p.x + dir.x * d, z: p.z + dir.z * d }, here, no);
    const path = (length) => { const cells = []; for (let s = 0; s <= length; s += 0.1) { const c = cellAt(p.x + dir.x * s, p.z + dir.z * s); if (solid(c)) break; if (!cells.includes(c)) cells.push(c); } return cells.slice(1, 5); };
    if (power === "bubble") {
      if (p.swim && d < M.powers.bubble.self) return here("bubble");
      const to = at ? { x: at.x, z: at.z } : { x: p.x + dir.x * Math.min(d, M.powers.bubble.reach), z: p.z + dir.z * Math.min(d, M.powers.bubble.reach) }, long = gap2(p, to) || 1e-6, spot = { x: p.x, z: p.z }; let last = own;
      for (let s = 0; s <= long; s += 0.05) { const x = p.x + ((to.x - p.x) / long) * s, z = p.z + ((to.z - p.z) / long) * s; last = cellAt(x, z); if (solid(last) || (last !== own && top(last) > feet(p) + M.powers.pocket.over)) break; Object.assign(spot, { x, z }); } // it stops against whatever is in the way
      return here("pocket", { cells: [!last || last.kind === "wall" || !solid(last) ? cellAt(spot.x, spot.z) : last ?? own], at: spot });
    }
    if (power === "mark") return aimMark(p, here, no);
    if (power === "press") return aimPress(p, dir, d, foe, here, no);
    if (power === "burn") return aimBurn(p, dir, at ? { x: at.x, z: at.z } : null, d, here, no);
    if (power === "stream") return p.swim ? here("stream", { cells: path(M.powers.stream.speed * M.powers.stream.time) }) : no("dry");
    if (power === "drift") return p.air || p.swim ? here("drift") : no("ground");
    if (power === "root" && at) return here("root", { cells: [cellAt(at.x, at.z)], foe: at });
    if (!grounded(p)) return no(p.swim ? "wet" : "air"); // the rest push off from the ground, or hold on to it
    if (power === "root") return here(p.rooted ? "loose" : "anchor");
    if (power === "dash") return here("dash", { cells: path(M.powers.dash.speed * M.powers.dash.time) });
    if (own.low) return no("roof"); const land = at && landingBy(at); if (p.hearts <= 1 && (land ? land.hits : own.roof - T - feet(p) < M.powers.burst.height)) return no("last"); return land ? here("pounce", { cells: [cellAt(land.x, land.z)], foe: at, land }) : here("burst");
  }
  function doMove(t) {
    if (t.does === "lamp") { state.lit = true; return; }
    if (["pull", "push", "letgo"].includes(t.does)) return moveHeat(t);
    if (t.does === "toss") return toss(t.at);
    const p = state.player, spec = M.powers; if (t.does !== "root" && t.does !== "anchor") p.rooted = 0;
    const clearFor = (s) => { p.safe = Math.max(p.safe, s); };
    if (t.does === "bubble") { p.bubble = spec.bubble.time; p.breath = 1; }
    else if (t.does === "pocket") makePocket(t.at);
    else if (t.does === "mark") state.mark = { x: p.x, z: p.z };
    else if (t.does === "back") jumpBack(p);
    else if (t.does === "split") for (const c of t.cells) c.broken = true;
    else if (t.does === "uncover") kindOf(t.foe).uncover(t.foe);
    else if (t.does === "burn") layCoal(t.at);
    else if (t.does === "drift") p.drift = spec.drift.time;
    else if (t.does === "stream") p.dash = { ...t.dir, up: p.holding, wet: true, t: spec.stream.time };
    else if (t.does === "dash") { p.dash = { ...t.dir, t: spec.dash.time, hit: [] }; clearFor(spec.dash.time + 0.1); }
    else if (t.does === "root") { stun(t.foe, spec.root.hold); t.foe.rooted = spec.root.hold; }
    else if (t.does === "anchor") p.rooted = spec.root.self;
    else if (t.does === "pounce") { p.leap = { from: { x: p.x, z: p.z, y: feet(p) }, to: t.land, t: 0, time: 0.25 + gap2(p, t.land) * 0.07 }; clearFor(p.leap.time + 0.25); }
    else if (t.does === "burst") {
      Object.assign(p, { air: true, leaping: true, boost: "burst", vy: Math.sqrt(2 * J.rise_gravity * spec.burst.height), away: Infinity }); clearFor(0.4);
      for (const e of state.enemies) if (e.alive && gap2(e, p) < spec.burst.shock) stun(e, spec.burst.stun);
    }
  }

  // ----- pockets of air: left hanging, they burst on a flame, smother a plant, or give a swimmer a breath -----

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
    movePockets(dt);
    tendCoals(dt);
    movePebbles(dt);
    tendLamp(dt);
    tendHeat(dt);
    runLive(dt); fadeGlow(dt);
    if (state.mode === "play" && level.choosing && state.people === null && gap2({ x: level.choosing.area[0], z: level.choosing.area[1] }, p) > level.choosing.area[2]) state.people = "none"; // you walked off, and nobody says a word about it
    const scene = state.mode === "play" && (!p.air || p.swim) && !p.dash && !p.lost && level.scenes.find((s) => !state.seen.includes(s.id) && (s.when === "arrive" || isMet({ until: s.when })) && !(s.still && p.moving) && (s.needs ?? []).every((w) => isMet({ until: w })));
    state.due = scene && scene === state.next ? state.due + dt : scene ? dt : 0; state.next = scene || null;
    if (scene && state.due >= (scene.after ?? 0)) { state.due = 0; state.mode = "talk"; state.talk = { scene, line: 0, picked: [] }; emit("talk", { scene: scene.id }); return; }
    const shut = cellAt(p.x, p.z).exit && closed(); if (shut && !p.shut) emit("closed", { x: p.x, z: p.z }); p.shut = shut;
    if (state.mode === "play" && cellAt(p.x, p.z).exit && !p.air && !shut && !level.lifts.some(l => l.forward ?? l.up)) { state.mode = "won"; state.stats.marks.exit = Math.round(state.stats.time); emit("won"); }
  }

  // ----- sparks and heat: metal that's live, and what you take in -----

  const sourceInReach = () => Object.keys(GIVES).flatMap((k) => thingsInReach(k)).sort((a, b) => gap2(nearest(a), state.player) - gap2(nearest(b), state.player)), motorInReach = () => (state.player.glow?.element === "spark" ? thingsInReach("motor")[0] : undefined);
  function swingThrough(dir) { // the sword passes through a spark or a flame, or brings one to a motor
    const source = sourceInReach().find((c) => infront(nearest(c), dir, 0.3)), motor = motorInReach();
    if (source) takeIn(GIVES[source.kind]); else if (motor && infront(nearest(motor), dir, 0.3)) startMotor(motor);
  }
  const swingCharged = () => { const c = motorInReach() ?? (state.unlocked.includes("afterglow") && !state.player.glow ? sourceInReach()[0] : null); return c && nearest(c); }; // what a thumb would want to swing at
  function aimCharged(power, point, { p, dir }) {
    const no = (why) => ({ ok: false, does: "nothing", cells: [], dir, why }), spec = M.powers[power], by = (at) => (a, b) => gap2(a, at) - gap2(b, at);
    if (power === "conduct") {
      const rail = level.cells.filter((c) => c.metal && gap2(c, p) <= spec.reach && gap2(c, point) < 1.6 && canSee(c)).sort(by(point))[0]; if (!rail) return no("other");
      const wire = circuit(level, rail); if (!wire.gives) return no("dead"); if (wire.rails.includes(cellAt(p.x, p.z)) && grounded(p)) return no("on"); // you'd be the first to feel it
      return { ok: true, does: "conduct", cells: [rail, ...wire.motors.filter((m) => !m.broken)], dir, wire };
    }
    if (power === "wire") {
      if (!grounded(p)) return no(p.swim ? "wet" : "air");
      const hook = level.hooks.filter((h) => gap2(h, p) <= spec.reach + 3 && (gap2(h, point) < 1.5 || ((h.x - p.x) * dir.x + (h.z - p.z) * dir.z) / (gap2(h, p) || 1) > 0.8)).sort(by(point))[0]; if (!hook) return no("other");
      const path = swingPath(level, M, { x: p.x, z: p.z, y: feet(p) }, hook, solid, top); return path.why ? no(path.why) : { ok: true, does: "wire", cells: [cellAt(path.to.x, path.to.z)], dir: { x: (hook.x - p.x) / gap2(hook, p), z: (hook.z - p.z) / gap2(hook, p) }, hook, path };
    }
    const source = state.swung > 0 ? null : sourceInReach().sort(by(point))[0], at = source && nearest(source), d = at && gap2(at, p); return source ? { ok: true, does: "reach", cells: [source], dir: d > 0.01 ? { x: (at.x - p.x) / d, z: (at.z - p.z) / d } : dir, at } : no("other"); // the rest of it happens by itself
  }
  function doCharged(power, t) {
    const p = state.player;
    if (power === "conduct") { state.live.push({ cells: t.wire.rails, element: t.wire.gives, t: M.powers.conduct.time, hit: [] }); emit("surge", { cells: t.wire.rails.map((c) => c.i), element: t.wire.gives, x: t.wire.from.x, z: t.wire.from.z }); if (t.wire.gives === "spark") for (const m of t.wire.motors) startMotor(m); didUse(power); }
    else if (power === "wire") { p.rooted = 0; p.safe = Math.max(p.safe, t.path.time + 0.25); p.leap = { hook: t.hook, from: { x: p.x, z: p.z, y: feet(p) }, to: t.path.to, lift: t.path.lift, t: 0, time: t.path.time }; didUse(power); }
    else swing(t.at);
  }
  function aimableCharged(power, thing) {
    if (power === "wire") return level.hooks.map((h) => thing(h, h.height - 0.6, 1, 0.5));
    return level.cells.filter((c) => (power === "conduct" ? ["coil", "motor", "fire"] : Object.keys(GIVES)).includes(c.kind)).map((c) => thing(c, c.height, 1.5, 0.5));
  }
  function autoCharged(power) { // the closest thing it would work on. Straight ahead comes first for a wire
    const p = state.player, ahead = { x: p.x + p.look.x * 1.4, z: p.z + p.look.z * 1.4 }, spec = M.powers[power], facing = (o) => ((o.x - p.x) * p.look.x + (o.z - p.z) * p.look.z) / (gap2(o, p) || 1);
    const list = power === "conduct" ? level.cells.filter((c) => c.metal && gap2(c, p) <= spec.reach) : power === "wire" ? level.hooks.filter((h) => gap2(h, p) <= spec.reach + 3) : sourceInReach();
    list.sort(power === "wire" ? (a, b) => facing(b) - facing(a) : (a, b) => gap2(a, p) - gap2(b, p)); const best = list.find((o) => aimCharged(power, o, { p, dir: ahead }).ok) ?? list[0]; return best ? { x: best.x, z: best.z } : ahead;
  }

  // ----- powers -----

  // What would happen if this power were used at this point? The screen shows it, and usePower does it.
  function target(power, point) {
    const p = state.player, spec = M.powers[power];
    const dx = point.x - p.x, dz = point.z - p.z, d = Math.hypot(dx, dz) || 1e-6, dir = d < 0.01 ? { ...p.look } : { x: dx / d, z: dz / d };
    const far = Math.min(d, spec.reach), x = p.x + dir.x * far, z = p.z + dir.z * far, cell = cellAt(x, z);
    const foe = state.enemies.filter((e) => e.alive && !hiding(e)).map((e) => ({ e, d: Math.hypot(e.x - x, e.z - z) })).sort((a, b) => a.d - b.d)[0];
    const along = (test) => { for (let s = 0.2; s <= far + 0.3; s += 0.1) { const c = cellAt(p.x + dir.x * s, p.z + dir.z * s); if (c && test(c)) return c; } return null; };
    const aimed = cellAt(point.x, point.z) ?? cell, none = (why) => ({ ok: false, does: "nothing", cells: cell && !solid(cell) ? [cell] : [], dir, why });
    if (!supplied(level, spec, power, cellAt(p.x, p.z), state.inventory, carried?.reserve)) return none("missing");
    if (MOVES.has(power)) return aimMove(power, { p, dir, foe, d });
    if (CHARGED.has(power)) return aimCharged(power, point, { p, dir });
    if (power === "block") {
      if (foe && foe.d < 0.85) return { ok: true, does: "spike", cells: [cellAt(foe.e.x, foe.e.z)], foe: foe.e, dir };
      if (!cell || solid(cell) || cell.exit || cell.hazard) return none({ gap: "water", wall: "wall", study: "wall", gate: "gate" }[(solid(aimed) ? aimed : cell)?.kind] ?? "other");
      const at = cell.block ? cell : footOfLedge(dir, far) ?? cell;
      if (at.kind === "floor" && !at.block && at.height + HALF_BLOCK + T > at.roof) return none("wall"); // you'd be stuck between it and the roof
      return at.kind === "floor" ? { ok: true, does: at.block ? "lower" : "block", cells: [at], dir } : none("other");
    }
    if (power === "shape") {
      const edge = along((c) => c.kind === "gap" && !c.bridge), run = edge && bridgeRun(level, edge, spec.span);
      return run ? { ok: true, does: "bridge", cells: run, dir } : none("other");
    }
    const opens = foe && foe.d < 1.15 && kindOf(foe.e).opensTo(foe.e, "break"); if (opens === true) return { ok: true, does: "strip", cells: [cellAt(foe.e.x, foe.e.z)], foe: foe.e, dir };
    const gate = along((c) => c.kind === "gate" && !c.broken);
    if (gate) return { ok: true, does: "gate", cells: [gate], dir };
    const lesson = along((c) => c.kind === "study" && !c.broken), worn = lesson && level.studies.find((s) => s.cell === lesson).layer.power === "break";
    if (worn) return { ok: true, does: "crumble", cells: [lesson], dir }; // the thing that taught you how it fails can fail too
    if (cell?.block) return { ok: true, does: "lower", cells: [cell], dir };
    return none(opens ? opens : lesson ? "object" : "other");
  }
  // Follow the walk from the player towards the pointer. If it meets a ledge too high to climb, the step belongs at its foot.
  function footOfLedge(dir, far) {
    const p = state.player; let last = cellAt(p.x, p.z);
    for (let s = 0.1; s <= far + 0.05; s += 0.1) {
      const c = cellAt(p.x + dir.x * s, p.z + dir.z * s);
      if (c === last) continue;
      if (solid(c)) return null;
      if (top(c) > top(last) + M.world.climb + 1e-6) return last;
      last = c;
    }
    return null;
  }

  // ----- the sword: it's in your hands from the start, uses no alchemy, and has a pause of its own -----

  const nearest = (c) => { const p = state.player; return { x: Math.min(c.x + 0.5, Math.max(c.x - 0.5, p.x)), z: Math.min(c.z + 0.5, Math.max(c.z - 0.5, p.z)) }; }; // the closest point of a cell
  const besideWeeds = (c) => c.wet && state.player.swim; // weeds under water reach all the way up
  const levelWith = (y) => Math.abs(y - feet(state.player)) < M.sword.height;
  const foesInReach = (more = 0) => state.enemies.filter((e) => e.alive && gap2(e, state.player) <= M.sword.reach + w.stats.radius + more && levelWith(e.ground) && clearTo(e));
  const thingsInReach = (kind) => level.cells.filter((c) => c.kind === kind && !c.broken && gap2(nearest(c), state.player) <= M.sword.reach - 0.4 && (besideWeeds(c) || levelWith(c.height)) && clearTo(nearest(c), c)).sort((a, b) => gap2(nearest(a), state.player) - gap2(nearest(b), state.player));
  const infront = (at, dir, close) => { const p = state.player, d = gap2(at, p); return d < close || ((at.x - p.x) * dir.x + (at.z - p.z) * dir.z) / d > 0.42; };
  function swing(point) {
    const p = state.player; if (state.hand !== "sword" || state.mode !== "play" || state.swung > 0 || p.lost || p.grab || p.dash || p.leap) return null;
    const dx = point.x - p.x, dz = point.z - p.z, d = Math.hypot(dx, dz), dir = d < 0.01 ? { ...p.look } : { x: dx / d, z: dz / d };
    const foes = foesInReach().filter((e) => infront(e, dir, 0.7)), hedge = thingsInReach("vine").find((c) => infront(nearest(c), dir, 0.3)), bars = !foes.length && !hedge && thingsInReach("gate").some((c) => infront(nearest(c), dir, 0.3));
    face(dir); p.cast = 0.28; state.swung = M.sword.cooldown; swingThrough(dir);
    emit("swing", { power: "sword", why: bars ? "gate" : null, element: p.glow?.element, x: p.x, z: p.z, dir });
    for (const e of foes) strike(e, M.sword.damage * (p.swim && !p.bubble ? M.sword.no_air : 1)); // holding your breath, you can't swing as hard
    if (hedge) { const all = clump(level, hedge).filter((c) => !c.broken); for (const c of all) c.broken = true; emit("cut", { cells: all.map((c) => c.i), x: hedge.x, z: hedge.z }); } // one swing brings the whole hedge down
    return { foes, hedge: hedge ?? null };
  }
  // For a thumb: swing at whoever is after you, then a hedge, then someone asleep, then straight ahead.
  function swingAim() {
    const p = state.player, up = (e) => !["sleep", "return"].includes(e.phase), foes = foesInReach(1).filter((e) => !hiding(e)).sort((a, b) => up(b) - up(a) || gap2(a, p) - gap2(b, p)), hedge = thingsInReach("vine")[0];
    const at = foes.find(up) ?? (hedge && nearest(hedge)) ?? swingCharged() ?? foes[0]; return at && gap2(at, p) > 0.01 ? { x: at.x, z: at.z } : { x: p.x + p.look.x, z: p.z + p.look.z };
  }

  function usePower(power, point) {
    if (state.mode !== "play" || state.cool > 0 || !state.unlocked.includes(power)) return null;
    if (MOVES.has(power) && (state.player.lost || state.player.grab || state.player.push || state.player.dash || state.player.leap)) return null;
    if (CHARGED.has(power) && (state.player.lost || state.player.grab || state.player.push || state.player.dash || state.player.leap)) return null;
    const t = target(power, point), p = state.player;
    face(t.dir); p.cast = 0.28; state.cool = M.powers[power].cooldown;
    if (t.ok) state.uses[power] = (state.uses[power] ?? 0) + 1;
    if (!t.ok && power === "pebble" && t.at) toss(t.at); // it still leaves your hand
    if (!t.ok) { emit("fizzle", { x: p.x + t.dir.x, z: p.z + t.dir.z, power, why: t.why }); return t; }
    if (MOVES.has(power)) { doMove(t); didUse(["pocket", "back"].includes(t.does) ? t.does : power); }
    else if (CHARGED.has(power)) doCharged(power, t);
    else if (t.does === "block") {
      t.cells[0].block = true; state.blocks.push(t.cells[0].i);
      if (state.blocks.length > M.powers.block.max_blocks) {
        const old = state.blocks.find((i) => !over(p, level.cells[i], M.player.radius));
        if (old !== undefined) lower(level.cells[old]);
      }
    } else if (t.does === "lower") lower(t.cells[0]);
    else if (t.does === "spike") strike(t.foe, M.powers.block.damage);
    else if (t.does === "bridge") for (const c of t.cells) c.bridge = true;
    else if (t.does === "strip") kindOf(t.foe).uncover(t.foe);
    else if (t.does === "gate") openGate(t.cells[0]);
    else if (t.does === "crumble") t.cells[0].broken = true;
    emit(t.does, { power, why: t.why, cells: t.cells.map((c) => c.i), x: t.at?.x ?? t.foe?.x ?? t.cells[0]?.x ?? p.x, z: t.at?.z ?? t.foe?.z ?? t.cells[0]?.z ?? p.z, dir: t.dir });
    return t;
  }
  function openGate(cell) { cell.broken = true; for (const n of around(level, cell)) if (n.kind === "gate" && !n.broken) openGate(n); }

  // Tall things a pointer can be on, for the powers that care which one it is.
  function aimable(power) {
    if (CHARGED.has(power)) return aimableCharged(power, (o, low, height, half) => ({ x: o.x, z: o.z, low, high: low + height, half }));
    if (!["bubble", "root", "burst", "sword", "press", "burn", "pebble", "transfer"].includes(power)) return [];
    const p = state.player, thing = (o, low, height, half) => ({ x: o.x, z: o.z, low, high: low + height, half }), out = state.enemies.filter((e) => e.alive && !hiding(e)).map((e) => thing(e, e.ground, 1.1, 0.6));
    if (power === "sword") for (const c of level.cells) if (c.kind === "vine" && !c.broken) out.push(thing(c, c.height, c.wet ? level.water - c.height : 1.5, 0.5));
    if (power === "transfer") { // only what this pick could be, so a door in front of a fire doesn't catch a click meant for the fire
      const from = state.link, suits = (o) => (from ? !sameEnd(from, o) && heatOf(o) < heatOf(from) : heatOf(o) >= HOT);
      return [...state.enemies.filter((e) => e.alive && !hiding(e) && suits({ foe: e })).map((e) => thing(e, e.ground, 1.1, 0.6)), ...level.cells.filter((c) => ["fire", "scald", "frozen"].includes(c.kind) && !c.broken && suits({ cell: c })).map((c) => thing(c, c.height, 1.5, 0.5))];
    }
    if (power === "pebble") for (const c of level.cells) if (c.kind === "brittle" && !c.broken) out.push(thing(c, c.height, 1.5, 0.5));
    if (power === "bubble") { if (p.swim) out.push(thing(p, feet(p), 1.2, 0.5)); for (const c of level.cells) if (c.kind === "fire" || (["vine", "crack"].includes(c.kind) && !c.broken)) out.push(thing(c, c.height, 1.5, 0.5)); }
    if (power === "press") for (const c of level.cells) if (c.kind === "plug" && !c.broken) out.push(thing(c, c.height, 1.5, 0.5));
    return out;
  }
  // For a thumb or the F key: use a power on whatever it makes most sense to use it on.
  function autoAim(power) {
    if (CHARGED.has(power)) return autoCharged(power);
    const p = state.player, spot = goalNow()?.mark && level.cells[goalNow().mark[1] * level.cols + goalNow().mark[0]];
    const reach = (at) => gap2(at, p) <= M.powers[power].reach + 0.6;
    const near = state.enemies.filter((e) => e.alive && !hiding(e) && (e.phase !== "sleep" || state.unlocked.includes(level.wakesOn)) && !level.foe.kind.skips?.includes(power) && reach(e)).sort((a, b) => gap2(a, p) - gap2(b, p))[0];
    if (power === "bubble") { // in water, yourself. Otherwise a flame with something to blow up, a plant, or an enemy that's alight
      const awake = near && burning(near) && !["sleep", "return"].includes(near.phase) ? near : null; // whoever is after you comes first
      const fuel = state.coals.filter(k => !k.hot && gap2(k, p) <= M.powers.bubble.reach)
        .sort((a, b) => gap2(a, p) - gap2(b, p))[0];
      const fresh = state.loose && gap2(p, state.loose) <= M.powers.bubble.reach ? state.loose : null;
      const use = p.swim ? null : fresh ?? fuel ?? awake ?? [...(near && burning(near) ? [near] : []), ...[...level.cells.filter((c) => (c.kind === "vine" && !c.broken && c.wilt === undefined) || (c.kind === "fire" && level.cells.some((o) => o.kind === "crack" && !o.broken && gap2(o, c) < 1.5)))].filter((c) => gap2(c, p) <= M.powers.bubble.reach + 0.3)].sort((a, b) => gap2(a, p) - gap2(b, p))[0];
      return p.swim ? { x: p.x, z: p.z } : use ? { x: use.x, z: use.z } : pocketSpot() ?? { x: p.x + p.look.x * 2, z: p.z + p.look.z * 2 };
    }
    const aim = power === "press" ? [...(near ? [near] : []), ...level.cells.filter((c) => c.kind === "plug" && !c.broken && reach(c))].sort((a, b) => gap2(a, p) - gap2(b, p)).find((o) => target(power, o).ok) : power === "burn" ? coalSpot(near) : null; if (aim) return { x: aim.x, z: aim.z };
    if (power === "transfer") return transferAim();
    if (power === "pebble") return pebbleAim();
    if (MOVES.has(power)) return ["root", "burst"].includes(power) ? (near ? { x: near.x, z: near.z } : { x: p.x, z: p.z }) : { x: p.x + p.look.x * 1.4, z: p.z + p.look.z * 1.4 };
    if (near && { block: !near.armoured, break: near.armoured }[power]) return { x: near.x, z: near.z };
    if (spot && reach(spot) && ["block", "bridge", "gate"].includes(target(power, spot).does)) return { x: spot.x, z: spot.z };
    const suits = { shape: (c) => c.kind === "gap" && !c.bridge, break: (c) => !c.broken && (c.kind === "gate" || c.kind === "study") }[power]; // the closest thing it would work on, whichever way you face
    const best = suits && level.cells.filter((c) => suits(c) && reach(c)).sort((a, b) => gap2(a, p) - gap2(b, p)).find((c) => ["bridge", "gate", "crumble"].includes(target(power, c).does)); if (best) return { x: best.x, z: best.z };
    return { x: p.x + p.look.x * 1.4, z: p.z + p.look.z * 1.4 };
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

  const hasGlove = () => level.glove && (!level.gloveAfter || state.seen.includes(level.gloveAfter));
  function swapHand() {
    if (!hasGlove() || state.mode !== "play") return false;
    state.hand = state.hand === "sword" ? "glove" : "sword";
    return true;
  }
  function patchAt(at) {
    const p = state.player;
    if (state.mode !== "play" || state.hand !== "glove" || !grounded(p) || p.lost || p.dash || p.leap) return null;
    const candidates = at ? [cellAt(at.x, at.z)] : level.deposits;
    const distance = (c) => gap2(nearest(c), p);
    return candidates.filter((c) => c?.patch && !c.block && (c.kind === "wall" || levelWith(c.height)) &&
      distance(c) <= M.gather.reach && clearTo(nearest(c), c)).sort((a, b) => distance(a) - distance(b))[0]?.patch ?? null;
  }
  function choices(patch) {
    return Object.entries(patch.stock).map(([id, stock]) => {
      const left = Math.floor(stock * M.gather.share) - (state.drawn[patch.id]?.[id] ?? 0);
      return { id, left, fits: Math.min(left, roomFor(id)) };
    });
  }
  function gather(patch, id) {
    if (!patch || !level.deposits.some((c) => c.patch === patch && patchAt(c) === patch)) return 0;
    const row = choices(patch).find((o) => o.id === id);
    if (!row?.fits) return 0;
    const n = collect(id, row.fits), drawn = state.drawn[patch.id] ??= {};
    drawn[id] = (drawn[id] ?? 0) + n;
    didUse("gather");
    return n;
  }
  function leavePatches() { state.drawn = {}; }

  // What's left here that those files call.
  Object.assign(w, { kindOf, newEnemy, amount, healthOf });

  if (save && isWhole(save)) restore(save); // a damaged one is left out: you start this place again, with what you carry
  releaseShutters();

  // The test lift can skip a locked gate. Returning to that landing would
  // strand the player on the far side, so use the floor entrance until it opens.
  if (level.building?.express && closed() && level.lifts.some(l =>
    (l.forward ?? l.up) && nearby(l.by.join(), state.checkpoint.x, state.checkpoint.z))) {
    state.checkpoint = { ...level.start };
    Object.assign(state.player, level.start, { ground: top(cellAt(level.start.x, level.start.z)), firm: { ...level.start } });
  }

  return {
    atLift, hasGlove, swapHand, patchAt, choices, gather, leavePatches,
    level, state, material, materials: kinds, metrics: M, powers: [...new Set([...material.layers.map((l) => l.power), ...level.given, ...state.unlocked])], step, target, usePower, openStudy, runTest, testsLeft, startQuiz, answer, next, closeStudy, collect, spend, goal, goalNow, toSave, cellAt, top, solid, feet, shadow, wind, closed, held: () => held(state.player), get dark() { return darkNow(); },
    ways: (cell) => waysFrom(level, M, cell, new Set(state.unlocked.filter((p) => p !== "burst" && !CHARGED.has(p))), false, state.inventory, carried?.reserve), // a burst isn't a jump, and nor is a wire, so whoever asks plans those themselves
    people: () => level.choosing?.peoples.find((o) => o.id === state.people)?.name ?? "",
    select(power) { if (state.unlocked.includes(power)) { state.selected = power; return true; } return false; },
    takeEvents() { const e = events; events = []; return e; },
    layerOf, autoAim, aimable, swing, swingAim, ready, whyNot, hiding, tanked, lineNow, talkOn, skipTalk, storyEnds, storyRead,
    get enemyStats() { return w.stats; }, healthOf,
    lighten(on) { w.light = !!on; w.stats = on ? { ...M.enemy, ...M.enemy_light, fire: { ...M.enemy.fire, ...M.enemy_light.fire } } : M.enemy; for (const e of state.enemies) e.hp = Math.min(e.hp, healthOf(e)); },
  };
}
