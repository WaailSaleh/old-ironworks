// The whole game with no graphics: level, movement, powers, study, quiz, enemy, save.
// Runs in the browser and in Node, so tests can play it without a screen.
// It never names a material. Everything about one lives in data/.

export const SAVE_VERSION = 1;

const OPEN = new Set(["floor", "moss", "player", "enemy", "exit"]);
const STRUCTURE = new Set(["wall", "gap", "gate"]);
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const HALF_BLOCK = 0.5;

// ---------- level ----------

export function parseLevel(data, material) {
  const layers = new Map(material.layers.map((l) => [l.study_object, l]));
  const rows = data.ground.length, cols = data.ground[0].length;
  if (data.height.length !== rows) throw new Error("ground and height need the same number of rows");
  const level = { id: data.id, title: data.title, goals: data.goals ?? [], lines: data.lines ?? {}, wakesOn: data.enemy_wakes_on, rows, cols, cells: [], studies: [], enemies: [], start: null, exit: null };
  for (let r = 0; r < rows; r++) {
    if (data.ground[r].length !== cols || data.height[r].length !== cols) throw new Error(`row ${r} is the wrong width`);
    for (let c = 0; c < cols; c++) {
      const mark = data.ground[r][c], name = data.legend[mark], height = Number(data.height[r][c]);
      if (!name) throw new Error(`row ${r}, column ${c}: "${mark}" isn't in the legend`);
      if (!Number.isInteger(height)) throw new Error(`row ${r}, column ${c}: height must be a digit`);
      const at = { x: c + 0.5, z: r + 0.5 };
      const cell = { i: level.cells.length, r, c, ...at, height, kind: name, moss: name === "moss", exit: name === "exit", block: false, bridge: false, broken: false };
      if (OPEN.has(name)) cell.kind = "floor";
      else if (!STRUCTURE.has(name)) {
        const layer = layers.get(name);
        if (!layer) throw new Error(`"${name}" isn't a study object of ${material.id}`);
        cell.kind = "study";
        level.studies.push({ name, layer, cell, ...at });
      }
      if (name === "player") level.start = at;
      if (name === "enemy") level.enemies.push(at);
      if (name === "exit") level.exit = at;
      level.cells.push(cell);
    }
  }
  if (!level.start || !level.exit) throw new Error("a level needs a player and an exit");
  for (const l of material.layers) if (!level.studies.some((s) => s.layer === l)) throw new Error(`nothing in the level teaches ${l.id}`);
  return level;
}

const cellIn = (level, x, z) => {
  const c = Math.floor(x), r = Math.floor(z);
  return r < 0 || c < 0 || r >= level.rows || c >= level.cols ? null : level.cells[r * level.cols + c];
};
const around = (level, cell) => SIDES.map(([dc, dr]) => cellIn(level, cell.x + dc, cell.z + dr)).filter(Boolean);

// The shortest straight run of gap cells through this one with ground at both ends.
export function bridgeRun(level, cell, span) {
  const runs = [[1, 0], [0, 1]].map(([dc, dr]) => {
    const run = [cell];
    for (const s of [1, -1]) {
      let n = cellIn(level, cell.x + dc * s, cell.z + dr * s);
      while (n && n.kind === "gap") { s > 0 ? run.push(n) : run.unshift(n); n = cellIn(level, n.x + dc * s, n.z + dr * s); }
      if (!n || n.kind !== "floor") return null;
    }
    return run.length <= span ? run : null;
  }).filter(Boolean);
  return runs.sort((a, b) => a.length - b.length)[0] ?? null;
}

// Can the level be finished? Start with no powers, walk everywhere, add the power of each
// study object in reach, and repeat. Then check that no power could have been skipped.
export function solveLevel(level, metrics, without = null) {
  const has = new Set(), order = [];
  for (;;) {
    const first = cellIn(level, level.start.x, level.start.z), seen = new Set([first.i]), todo = [first];
    while (todo.length) {
      const from = todo.pop();
      for (const to of around(level, from)) {
        if (seen.has(to.i) || to.kind === "wall" || to.kind === "study") continue;
        if (to.kind === "gap" && !(has.has("shape") && bridgeRun(level, to, metrics.powers.shape.span))) continue;
        if (to.kind === "gate" && !has.has("break")) continue;
        const rise = to.height - from.height;
        if (rise > 1 || (rise === 1 && !has.has("block"))) continue;
        seen.add(to.i); todo.push(to);
      }
    }
    const found = level.studies.find((s) => !has.has(s.layer.power) && s.layer.power !== without && around(level, s.cell).some((c) => seen.has(c.i)));
    if (!found) return { exit: seen.has(cellIn(level, level.exit.x, level.exit.z).i), order };
    has.add(found.layer.power); order.push(found.layer.power);
  }
}
export function checkLevel(level, metrics) {
  const run = solveLevel(level, metrics);
  const skippable = run.order.filter((p) => solveLevel(level, metrics, p).exit);
  return { ok: run.exit && !skippable.length && run.order.length === level.studies.length, ...run, skippable };
}

// ---------- content ----------

export function checkMaterial(material) {
  const problems = [], ids = new Set(), powers = new Set(["block", "shape", "break"]);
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

export function createGame({ levelData, material, metrics: M, save = null, random = Math.random }) {
  const level = parseLevel(levelData, material);
  const cellAt = (x, z) => cellIn(level, x, z);
  const top = (cell) => cell.height + (cell.block ? HALF_BLOCK : 0);
  const solid = (cell) => !cell || cell.kind === "wall" || (cell.kind === "study" && !cell.broken) || (cell.kind === "gap" && !cell.bridge) || (cell.kind === "gate" && !cell.broken);
  const layerOf = (id) => material.layers.find((l) => l.id === id);
  let events = [], enemyStats = M.enemy; // the numbers in force for enemies: normal, or lighter on touch screens
  const emit = (type, data = {}) => events.push({ type, ...data });

  const newEnemy = (home) => ({ ...home, home, ground: top(cellAt(home.x, home.z)), hp: enemyStats.health, armoured: true, alive: true, phase: "sleep", t: 0, flash: 0, dir: { x: -1, z: 0 }, flip: true });
  const state = {
    mode: "play", time: 0,
    player: { ...level.start, ground: top(cellAt(level.start.x, level.start.z)), facing: "down", flip: false, look: { x: 0, z: 1 }, moving: false, hearts: M.player.hearts, hurt: 0, safe: 0, cast: 0, push: null },
    enemies: level.enemies.map(newEnemy),
    unlocked: [], learned: [], selected: null, cool: 0, blocks: [], highest: 0, near: null, study: null, dead: 0,
    checkpoint: { ...level.start },
    stats: { time: 0, asked: 0, wrong: 0, firstTry: 0, falls: 0, missed: [], marks: {} },
  };
  if (save) restore(save);

  // ----- moving around -----

  // Bodies can step up by their climb. Enemies won't step off a ledge either, so they stay on their own floor.
  const inWay = (body, cell, climb, drop) => solid(cell) || top(cell) > body.ground + climb + 1e-6 || top(cell) < body.ground - drop;
  function touching(x, z, radius) {
    const list = [], reach = radius - 1e-4; // standing exactly against a wall isn't touching it
    for (let r = Math.floor(z - reach); r <= Math.floor(z + reach); r++) for (let c = Math.floor(x - reach); c <= Math.floor(x + reach); c++) list.push(cellAt(c + 0.5, r + 0.5));
    return list;
  }
  // A body already overlapping something, like the edge it just stepped down from, can move any way that doesn't press it in deeper.
  const depth = (x, z, cell, radius) => 0.5 + radius - Math.max(Math.abs(x - cell.x), Math.abs(z - cell.z));
  const fits = (body, x, z, radius, climb, drop) => touching(x, z, radius).every((cell) => !inWay(body, cell, climb, drop) || (cell && depth(body.x, body.z, cell, radius) > 1e-4 && depth(x, z, cell, radius) <= depth(body.x, body.z, cell, radius) + 1e-9));
  function clear(body, radius, climb, drop, most) { // and it slides clear by itself
    for (const cell of touching(body.x, body.z, radius)) {
      if (!cell || !inWay(body, cell, climb, drop)) continue;
      const dx = body.x - cell.x, dz = body.z - cell.z, ox = 0.5 + radius - Math.abs(dx), oz = 0.5 + radius - Math.abs(dz);
      if (ox < 1e-4 || oz < 1e-4) continue;
      const x = ox <= oz ? body.x + Math.sign(dx) * Math.min(ox, most) : body.x, z = ox <= oz ? body.z : body.z + Math.sign(dz) * Math.min(oz, most);
      if (fits(body, x, z, radius, climb, drop)) { body.x = x; body.z = z; body.ground = top(cellAt(x, z)); }
    }
  }
  function slide(body, dx, dz, radius, climb = M.world.climb, drop = Infinity) {
    const x = body.x, z = body.z;
    if (dx && fits(body, body.x + dx, body.z, radius, climb, drop)) body.x += dx;
    if (dz && fits(body, body.x, body.z + dz, radius, climb, drop)) body.z += dz;
    body.ground = top(cellAt(body.x, body.z));
    return Math.hypot(body.x - x - dx, body.z - z - dz) < 1e-6; // false when something was in the way
  }
  const over = (body, cell, radius) => Math.abs(body.x - cell.x) < 0.5 + radius && Math.abs(body.z - cell.z) < 0.5 + radius;
  // Walking straight at the edge of an opening slips you into it instead of catching on the corner.
  function roundCorner(body, dx, dz, radius) {
    for (const off of [0.08, 0.16, 0.24, 0.32]) for (const s of [1, -1]) {
      const x = body.x + (dx ? 0 : s * off), z = body.z + (dx ? s * off : 0), open = (to) => fits(body, to.x, to.z, radius, M.world.climb, Infinity);
      if (!open({ x, z }) || !open({ x: x + dx * 3, z: z + dz * 3 })) continue;
      const by = Math.min(off, Math.hypot(dx, dz)) * s; return slide(body, dx ? 0 : by, dx ? by : 0, radius);
    }
  }
  const gap2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

  function face(dir) {
    const p = state.player;
    p.look = dir;
    if (Math.abs(dir.x) > Math.abs(dir.z) * 0.9) { p.facing = "side"; p.flip = dir.x < 0; } else p.facing = dir.z < 0 ? "up" : "down";
  }

  function step(dt, move = { x: 0, z: 0 }) {
    if (state.mode === "won") return;
    state.stats.time += dt;
    for (const g of level.goals) if (!(g.until in state.stats.marks) && isMet(g)) state.stats.marks[g.until] = Math.round(state.stats.time);
    if (state.mode === "study") return;
    state.time += dt;
    const p = state.player;
    p.hurt = Math.max(0, p.hurt - dt); p.safe = Math.max(0, p.safe - dt); p.cast = Math.max(0, p.cast - dt); state.cool = Math.max(0, state.cool - dt);
    if (state.mode === "dead") { state.dead -= dt; if (state.dead <= 0) respawn(); return; }

    const n = Math.hypot(move.x, move.z);
    p.moving = false;
    if (p.push) {
      slide(p, p.push.x * dt, p.push.z * dt, M.player.radius);
      if ((p.push.t -= dt) <= 0) p.push = null;
    } else if (n > 0) {
      const dir = { x: move.x / n, z: move.z / n };
      if (!p.cast) face(dir);
      const before = { x: p.x, z: p.z };
      const stride = M.player.walk_speed * dt; slide(p, dir.x * stride, dir.z * stride, M.player.radius);
      if (gap2(before, p) < stride * 0.1 && (!move.x || !move.z)) roundCorner(p, dir.x * stride, dir.z * stride, M.player.radius);
      p.moving = gap2(before, p) > 1e-5;
    }
    clear(p, M.player.radius, M.world.climb, Infinity, 4 * dt);
    state.highest = Math.max(state.highest, Math.floor(p.ground));
    state.near = level.studies.filter((s) => !s.cell.broken).map((s) => ({ s, d: gap2(s, p) })).filter((o) => o.d <= M.study_reach).sort((a, b) => a.d - b.d)[0]?.s ?? null;
    for (const e of state.enemies) if (e.alive) moveEnemy(e, dt);
    if (state.mode === "play" && cellAt(p.x, p.z).exit) { state.mode = "won"; state.stats.marks.exit = Math.round(state.stats.time); emit("won"); }
  }

  // ----- the enemy -----

  function nextCell(e, to) { // breadth-first from the target outwards, so the answer is the next cell to walk to
    const goal = cellAt(to.x, to.z), from = cellAt(e.x, e.z), came = new Map([[goal.i, null]]), todo = [goal];
    for (const cell of todo) {
      if (cell === from) return came.get(cell.i) ?? goal;
      for (const n of around(level, cell)) if (!came.has(n.i) && !solid(n) && Math.abs(top(cell) - top(n)) <= enemyStats.climb + 1e-6) { came.set(n.i, cell); todo.push(n); }
    }
    return null;
  }
  function moveEnemy(e, dt) {
    const p = state.player, d = gap2(e, p), E = enemyStats;
    const go = (phase, t) => { e.phase = phase; e.t = t; }, stride = (v, speed) => slide(e, v.x * speed * dt, v.z * speed * dt, E.radius, E.climb, E.climb);
    const toPlayer = () => ({ x: (p.x - e.x) / (d || 1), z: (p.z - e.z) / (d || 1) });
    const walk = (goal) => { // in the same cell, or with no way there, it heads straight for the spot
      const next = nextCell(e, goal), to = next && next !== cellAt(e.x, e.z) ? next : goal, x = to.x - e.x, z = to.z - e.z, l = Math.hypot(x, z) || 1;
      e.dir = { x: x / l, z: z / l }; stride(e.dir, E.chase_speed);
    };
    e.t -= dt; e.flash = Math.max(0, e.flash - dt); clear(e, E.radius, E.climb, E.climb, 4 * dt);
    if (Math.abs(e.dir.x) > 0.15) e.flip = e.dir.x < 0;
    if (e.phase === "sleep") { if (d < E.wake_distance) wake(e); }
    else if (e.phase === "return") { // you got away: it walks home and goes back to sleep
      if (d < E.wake_distance && gap2(p, e.home) < E.give_up) return go("chase", 0);
      if (gap2(e, e.home) < 0.2) { go("sleep", 0); e.flip = true; } else walk(e.home);
    } else if (e.phase === "chase") {
      if (gap2(p, e.home) > E.give_up) return go("return", 0);
      if (d < E.charge_distance) { e.dir = toPlayer(); go("windup", E.windup); emit("windup", { x: e.x, z: e.z }); return; }
      walk(p);
    } else if (e.phase === "windup") {
      if (e.t > E.commit) e.dir = toPlayer(); // after this it has picked its line, so stepping aside works
      if (e.t <= 0) { go("charge", E.charge_time); emit("charge", { x: e.x, z: e.z }); }
    } else if (e.phase === "charge") {
      const moved = stride(e.dir, E.charge_speed);
      if (gap2(e, p) < E.radius + M.player.radius + 0.12) { hurt(e); go("recover", E.recover); }
      else if (!moved) { // it ran into something. A block takes the blow and is gone.
        const ahead = around(level, cellAt(e.x, e.z)).find((c) => c.block && over({ x: e.x + e.dir.x * 0.25, z: e.z + e.dir.z * 0.25 }, c, E.radius));
        if (ahead) lower(ahead);
        go("stagger", ahead ? E.crash : E.recover); emit(ahead ? "crash" : "thud", { x: e.x, z: e.z });
      } else if (e.t <= 0) go("recover", E.recover);
    } else if (e.t <= 0) go("chase", 0); // wake, recover and stagger all end in a chase
  }
  function wake(e) { if (e.phase === "sleep") { e.phase = "wake"; e.t = 0.7; emit("wake", { x: e.x, z: e.z }); } }
  function hurt(e) {
    const p = state.player;
    if (p.hurt > 0 || p.safe > 0 || state.mode !== "play") return;
    p.hearts -= 1; p.hurt = M.player.hurt_pause;
    p.push = { x: e.dir.x * 6, z: e.dir.z * 6, t: 0.18 };
    emit("hurt", { x: p.x, z: p.z });
    if (p.hearts <= 0) { state.mode = "dead"; state.dead = 1.5; state.stats.falls += 1; emit("fell", { x: p.x, z: p.z }); }
  }
  function respawn() {
    Object.assign(state.player, state.checkpoint, { hearts: M.player.hearts, hurt: 1.5, push: null, cast: 0 });
    state.player.ground = top(cellAt(state.player.x, state.player.z));
    state.enemies = state.enemies.map((e) => (e.alive ? newEnemy(e.home) : e));
    state.mode = "play"; emit("respawn", { x: state.player.x, z: state.player.z });
  }
  function strike(e, amount) { // a blade or a block hits an enemy
    const at = { x: e.x, z: e.z };
    wake(e);
    if (e.armoured) { emit("clang", at); return; }
    e.hp -= amount; e.flash = 0.2; emit("hit", at);
    if (e.phase === "chase" || e.phase === "wake") { e.phase = "stagger"; e.t = enemyStats.stagger; } // it can't be stopped mid-attack
    if (e.hp <= 0) { e.alive = false; emit("enemy_down", at); }
  }

  // ----- powers -----

  // What would happen if this power were used at this point? The screen shows it, and usePower does it.
  function target(power, point) {
    const p = state.player, spec = M.powers[power];
    const dx = point.x - p.x, dz = point.z - p.z, d = Math.hypot(dx, dz) || 1e-6, dir = { x: dx / d, z: dz / d };
    const far = Math.min(d, spec.reach), x = p.x + dir.x * far, z = p.z + dir.z * far, cell = cellAt(x, z);
    const foe = state.enemies.filter((e) => e.alive).map((e) => ({ e, d: Math.hypot(e.x - x, e.z - z) })).sort((a, b) => a.d - b.d)[0];
    const along = (test) => { for (let s = 0.2; s <= far + 0.3; s += 0.1) { const c = cellAt(p.x + dir.x * s, p.z + dir.z * s); if (c && test(c)) return c; } return null; };
    const aimed = cellAt(point.x, point.z) ?? cell, none = (why) => ({ ok: false, does: "nothing", cells: cell && !solid(cell) ? [cell] : [], dir, why });
    if (power === "block") {
      if (foe && foe.d < 0.85) return { ok: true, does: "spike", cells: [cellAt(foe.e.x, foe.e.z)], foe: foe.e, dir };
      if (!cell || solid(cell) || cell.exit) return none({ gap: "water", wall: "wall", study: "wall", gate: "gate" }[(solid(aimed) ? aimed : cell)?.kind] ?? "other");
      const at = cell.block ? cell : footOfLedge(dir, far) ?? cell;
      return at.kind === "floor" ? { ok: true, does: at.block ? "lower" : "block", cells: [at], dir } : none("other");
    }
    if (power === "shape") {
      const inArc = state.enemies.some((e) => e.alive && canCut(e, dir));
      const edge = !inArc && along((c) => c.kind === "gap" && !c.bridge), run = edge && bridgeRun(level, edge, spec.span);
      const bars = !inArc && along((c) => c.kind === "gate" && !c.broken && gap2(c, p) < spec.blade_reach + 0.4);
      return run ? { ok: true, does: "bridge", cells: run, dir } : { ok: true, does: "blade", cells: [], dir, why: bars ? "gate" : null };
    }
    if (foe && foe.d < 1.15 && foe.e.armoured) return { ok: true, does: "strip", cells: [cellAt(foe.e.x, foe.e.z)], foe: foe.e, dir };
    const gate = along((c) => c.kind === "gate" && !c.broken);
    if (gate) return { ok: true, does: "gate", cells: [gate], dir };
    const lesson = along((c) => c.kind === "study" && !c.broken), worn = lesson && level.studies.find((s) => s.cell === lesson).layer.power === "break";
    if (worn) return { ok: true, does: "crumble", cells: [lesson], dir }; // the thing that taught you how it fails can fail too
    if (cell?.block) return { ok: true, does: "lower", cells: [cell], dir };
    return none(foe && foe.d < 1.15 ? "bare" : lesson ? "object" : "other");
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
  const canCut = (e, dir) => {
    const d = gap2(e, state.player);
    if (d > M.powers.shape.blade_reach + enemyStats.radius) return false;
    return d < 0.7 || ((e.x - state.player.x) * dir.x + (e.z - state.player.z) * dir.z) / d > 0.42;
  };

  function usePower(power, point) {
    if (state.mode !== "play" || state.cool > 0 || !state.unlocked.includes(power)) return null;
    const t = target(power, point), p = state.player;
    face(t.dir); p.cast = 0.28; state.cool = M.powers[power].cooldown;
    if (!t.ok) { emit("fizzle", { x: p.x + t.dir.x, z: p.z + t.dir.z, power, why: t.why }); return t; }
    if (t.does === "block") {
      t.cells[0].block = true; state.blocks.push(t.cells[0].i);
      if (state.blocks.length > M.powers.block.max_blocks) {
        const old = state.blocks.find((i) => !over(p, level.cells[i], M.player.radius));
        if (old !== undefined) lower(level.cells[old]);
      }
    } else if (t.does === "lower") lower(t.cells[0]);
    else if (t.does === "spike") strike(t.foe, M.powers.block.damage);
    else if (t.does === "bridge") for (const c of t.cells) c.bridge = true;
    else if (t.does === "blade") { for (const e of state.enemies) if (e.alive && canCut(e, t.dir)) strike(e, M.powers.shape.damage); }
    else if (t.does === "strip") { t.foe.armoured = false; wake(t.foe); t.foe.phase = "stagger"; t.foe.t = enemyStats.stripped; }
    else if (t.does === "gate") openGate(t.cells[0]);
    else if (t.does === "crumble") t.cells[0].broken = true;
    emit(t.does, { power, why: t.why, cells: t.cells.map((c) => c.i), x: t.foe?.x ?? t.cells[0]?.x ?? p.x, z: t.foe?.z ?? t.cells[0]?.z ?? p.z, dir: t.dir });
    return t;
  }
  function lower(cell) { cell.block = false; state.blocks = state.blocks.filter((i) => i !== cell.i); emit("lowered", { cells: [cell.i], x: cell.x, z: cell.z }); }
  function openGate(cell) { cell.broken = true; for (const n of around(level, cell)) if (n.kind === "gate" && !n.broken) openGate(n); }

  // For a thumb or the space bar: use a power on whatever it makes most sense to use it on.
  function autoAim(power) {
    const p = state.player, spot = goalNow()?.mark && level.cells[goalNow().mark[1] * level.cols + goalNow().mark[0]];
    const reach = (at) => gap2(at, p) <= M.powers[power].reach + 0.6;
    const near = state.enemies.filter((e) => e.alive && (e.phase !== "sleep" || state.unlocked.includes(level.wakesOn)) && reach(e)).sort((a, b) => gap2(a, p) - gap2(b, p))[0];
    if (near && { block: true, shape: gap2(near, p) < M.powers.shape.blade_reach + enemyStats.radius, break: near.armoured }[power]) return { x: near.x, z: near.z };
    if (spot && reach(spot) && ["block", "bridge", "gate"].includes(target(power, spot).does)) return { x: spot.x, z: spot.z };
    return { x: p.x + p.look.x * 1.4, z: p.z + p.look.z * 1.4 };
  }
  // In a fight on a touch screen, one button picks the power too: strip the armour, then blade up close or spike from further off.
  function fightWith() {
    const p = state.player, e = state.enemies.filter((o) => o.alive && !["sleep", "return"].includes(o.phase)).sort((a, b) => gap2(a, p) - gap2(b, p))[0], has = (power) => state.unlocked.includes(power), within = (power) => gap2(e, p) <= M.powers[power].reach + 0.5;
    if (!e) return null;
    if (e.armoured) return has("break") && within("break") ? "break" : null;
    return has("shape") && gap2(e, p) < M.powers.shape.blade_reach + enemyStats.radius ? "shape" : has("block") && within("block") ? "block" : null;
  }

  // ----- study and quiz -----

  function openStudy(s = state.near) {
    if (!s || state.mode !== "play") return false;
    state.mode = "study";
    state.study = { name: s.name, layer: s.layer, x: s.x, z: s.z, phase: state.unlocked.includes(s.layer.power) ? "review" : "tests", queue: [], asked: {}, question: null };
    emit("study", { x: s.x, z: s.z });
    return true;
  }
  const testsLeft = () => state.study.layer.facts.filter((f) => !state.learned.includes(f.id));
  function runTest(test) {
    const fact = state.study.layer.facts.find((f) => f.test === test);
    if (!state.learned.includes(fact.id)) state.learned.push(fact.id);
    emit("test", { test, tool: fact.tool ?? { strike: "hammer", heat: "flame", look: "lens" }[test], name: state.study.name, x: state.study.x, z: state.study.z });
    return fact;
  }
  function startQuiz() {
    if (testsLeft().length) return false;
    Object.assign(state.study, { phase: "quiz", queue: state.study.layer.facts.map((f) => f.id) });
    ask();
    return true;
  }
  function ask() {
    const s = state.study, fact = s.layer.facts.find((f) => f.id === s.queue[0]), n = s.asked[fact.id] ?? 0;
    const q = fact.questions[n % fact.questions.length], order = q.options.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    s.asked[fact.id] = n + 1;
    s.question = { id: q.id, fact, prompt: q.prompt, options: order.map((i) => q.options[i]), right: order.indexOf(q.answer), why: q.why, picked: null };
  }
  function answer(slot) {
    const s = state.study, q = s.question;
    if (q.picked !== null) return null;
    q.picked = slot;
    const right = slot === q.right;
    state.stats.asked += 1;
    if (!right) { state.stats.wrong += 1; state.stats.missed.push(q.id); }
    else { if (s.asked[q.fact.id] === 1) state.stats.firstTry += 1; s.queue.shift(); }
    emit(right ? "right" : "wrong");
    return right;
  }
  function next() { // after an answer: the next fact, another question on the same fact, or the power
    const s = state.study;
    if (s.question?.picked === null) return;
    if (s.queue.length) return ask();
    s.phase = "unlocked"; s.question = null;
    state.unlocked.push(s.layer.power); state.selected = s.layer.power;
    state.checkpoint = { x: state.player.x, z: state.player.z };
    emit("unlock", { power: s.layer.power });
  }
  function closeStudy() {
    const got = state.study?.phase === "unlocked" ? state.study.layer.power : null;
    state.study = null; state.mode = "play"; state.cool = 0.25;
    state.player.safe = 0.7; // a moment to get your bearings
    if (got && got === level.wakesOn) for (const e of state.enemies) wake(e);
  }

  // ----- progress -----

  const met = {
    power: (v) => state.unlocked.includes(v), height: (v) => state.highest >= Number(v),
    bridge: () => level.cells.some((c) => c.bridge), gate: () => level.cells.some((c) => c.kind === "gate" && c.broken),
    enemy: () => state.enemies.every((e) => !e.alive), exit: () => state.mode === "won",
  };
  const isMet = (g) => { const [k, v] = g.until.split(":"); return met[k](v); };
  const goalNow = () => level.goals.find((g) => !isMet(g)), goal = () => goalNow()?.text ?? "";

  function toSave() {
    const list = (key) => level.cells.filter((c) => c[key]).map((c) => c.i);
    return { schema_version: SAVE_VERSION, level: level.id, unlocked: [...state.unlocked], learned: [...state.learned], selected: state.selected, highest: state.highest, blocks: [...state.blocks], bridges: list("bridge"), broken: list("broken"), enemies: state.enemies.map((e) => ({ alive: e.alive, armoured: e.armoured, hp: e.hp })), player: state.mode === "dead" ? { ...state.checkpoint, hearts: M.player.hearts } : { x: state.player.x, z: state.player.z, hearts: state.player.hearts }, checkpoint: { ...state.checkpoint }, stats: structuredClone(state.stats) };
  }
  function restore(s) {
    for (const i of s.blocks) level.cells[i].block = true;
    for (const i of s.bridges) level.cells[i].bridge = true;
    for (const i of s.broken) level.cells[i].broken = true;
    Object.assign(state, { unlocked: [...s.unlocked], learned: [...s.learned], selected: s.selected, highest: s.highest, blocks: [...s.blocks], checkpoint: { ...s.checkpoint }, stats: structuredClone(s.stats) });
    s.enemies.forEach((e, i) => Object.assign(state.enemies[i], e));
    Object.assign(state.player, s.player);
    state.player.ground = top(cellAt(s.player.x, s.player.z));
  }

  return {
    level, state, material, metrics: M, step, target, usePower, openStudy, runTest, testsLeft, startQuiz, answer, next, closeStudy, goal, goalNow, toSave, cellAt, top, solid,
    select(power) { if (state.unlocked.includes(power)) { state.selected = power; return true; } return false; },
    takeEvents() { const e = events; events = []; return e; },
    layerOf, autoAim, fightWith,
    get enemyStats() { return enemyStats; },
    lighten(on) { enemyStats = on ? { ...M.enemy, ...M.enemy_light } : M.enemy; for (const e of state.enemies) e.hp = Math.min(e.hp, enemyStats.health); },
  };
}

// A save is only used if it's this version and this level.
export function readSave(text, levelId) {
  try { const s = JSON.parse(text); return s?.schema_version === SAVE_VERSION && s.level === levelId ? s : null; } catch { return null; }
}
