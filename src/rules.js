// The whole game with no graphics: level, movement, powers, study, quiz, enemy, save.
// Runs in the browser and in Node, so tests can play it without a screen.
// It never names a material. Everything about one lives in data/.

export const SAVE_VERSION = 4; // 2: powers carry between places, and a lesson or a talk is saved halfway. 3: inventory. 4: hand and patch yields

const OPEN = new Set(["floor", "moss", "player", "enemy", "exit"]);
// Water with a will of its own, and the power that beats each kind. Stale water turns you back unless you bring your own air, a current is faster than you can swim, and an undertow drags you to the bed.
const FLOWS = { stale: "bubble", current: "stream", undertow: "drift" };
// Ground that won't let you by, and the power that beats each kind. A gust throws you back unless you hold on, and quicksand swallows you unless you're too quick for it.
const HAZARDS = { gust: "root", quicksand: "dash", hollow: "mark" }; // a hollow has no way up, so you can only go down with a mark to jump back to
const RAIL = "rail"; // floor with a strip of metal in it
const STRUCTURE = new Set(["shutter", "coil", "motor", "door", "wall", "gap", "gate", "pit", "water", "fire", "vine", "crack", "plug", "timber", ...Object.keys(FLOWS)]); // a gap stops you at its edge. You can fall into a pit, and swim in water
const clampTo = (v) => Math.min(1, Math.max(0, v));
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const HALF_BLOCK = 0.5;
// Powers that move bodies about instead of making things. A level can hand these out without anything teaching them.
const MOVES = new Set(["bubble", "stream", "drift", "root", "dash", "burst", "mark", "press", "burn"]);
MOVES.add("lamp"); // light to walk by
MOVES.add("pebble"); STRUCTURE.add("brittle"); // a thrown pebble that bursts in water or a pocket, and the cracked wall it brings down
const GLOOM = "lamp"; // some stretches are too dark to set foot in without this power
MOVES.add("transfer"); STRUCTURE.add("scald"); STRUCTURE.add("frozen"); // heat moved from one thing to another, a gate too hot to touch, and a door frozen shut
// Powers that work with sparks, heat and wire. Like the moves above, a level can hand these out.
const CHARGED = new Set(["conduct", "wire", "afterglow"]);
const GIVES = { coil: "spark", fire: "heat" }; // what you can take an element from. A coil always has a spark in it
const POWERED = new Set(["coil", "motor", "door"]); // a motor wants a spark, and opens the doors it touches
export const NO_MATERIAL = { id: null, name: "", layers: [] }; // for a level with nothing to study

// ---------- level ----------

export function parseLevel(data, from) {
  const material = from ?? NO_MATERIAL, unit = data.height_unit ?? 1; // what one digit of height is worth, in steps
  const layers = new Map(material.layers.map((l) => [l.study_object, l]));
  const rows = data.ground.length, cols = data.ground[0].length;
  if (data.height.length !== rows) throw new Error("ground and height need the same number of rows");
  const level = { id: data.id, title: data.title, goals: data.goals ?? [], lines: data.lines ?? {}, end: data.end ?? null, finale: data.finale ?? null, scenes: data.scenes ?? [], wakesOn: data.enemy_wakes_on, lowJump: !!data.low_jump, water: data.water_level ?? null, dark: !!data.dark_until_breath, pull: data.current ?? [-1, 0], armour: data.enemy_armour ?? true, cover: !!data.enemy_cover, fire: !!data.enemy_fire, look: data.look ?? null, props: data.props ?? [], people: data.people ?? [], camera: data.camera ?? null, testRoom: !!data.test_room, given: data.powers ?? [], brings: data.brings ?? [], wind: data.wind ?? [-1, 0], exitNeeds: data.exit_needs ?? null, roofs: data.roofs ?? [], back: data.back_at ? { x: data.back_at[0], z: data.back_at[1] } : null, choosing: data.choosing ?? null, rows, cols, cells: [], studies: [], enemies: [], start: null, exit: null };
  level.building = data.building;
  level.lifts = data.lifts ?? [];
  level.wing = data.sparkwing;
  level.pitcher = data.pitcher;
  if (level.pitcher && (level.armour || level.wing || level.fire || level.pitcher.zone?.length !== 4)) throw new Error("a pitcher needs its own bare firing zone");
  level.glove = !!data.glove;
  level.gloveAfter = data.glove_after;
  level.gathering = data.gathering;
  level.holds = new Set([...(data.holds ?? []), material.id].filter(Boolean));
  level.taughtHere = new Set(material.layers.map((l) => l.power));
  for (let r = 0; r < rows; r++) {
    if (data.ground[r].length !== cols || data.height[r].length !== cols) throw new Error(`row ${r} is the wrong width`);
    for (let c = 0; c < cols; c++) {
      const mark = data.ground[r][c], name = data.legend[mark], height = Number(data.height[r][c]) * unit;
      if (!name) throw new Error(`row ${r}, column ${c}: "${mark}" isn't in the legend`);
      if (!/^\d$/.test(data.height[r][c])) throw new Error(`row ${r}, column ${c}: height must be a digit`);
      const at = { x: c + 0.5, z: r + 0.5 };
      const cell = { i: level.cells.length, r, c, ...at, height, kind: name, moss: name === "moss", exit: name === "exit", block: false, bridge: false, broken: false, flow: FLOWS[name] ? name : null, hazard: HAZARDS[name] ? name : null, wet: false, roof: Infinity };
      const below = level.water !== null && height < level.water;
      cell.metal = name === RAIL;
      if (cell.hazard) cell.kind = "floor";
      else if (OPEN.has(name)) cell.kind = name === "player" && below ? "water" : "floor"; // you can wake up under water
      else if (cell.flow) cell.kind = "water";
      else if (cell.metal) cell.kind = "floor";
      else if (!STRUCTURE.has(name)) {
        const layer = layers.get(name);
        if (!layer) throw new Error(`"${name}" isn't a study object of ${material.id}`);
        cell.kind = "study";
        level.studies.push({ name, layer, cell, ...at, marked: data.marked_lessons?.includes(layer.power) });
      }
      cell.wet = cell.kind === "water" || (cell.kind === "vine" && below); // a hedge can grow under water, and once it's cut you can swim there
      if (name === "player") level.start = at;
      if (name === "enemy") level.enemies.push(at);
      if (name === "exit") level.exit = at;
      level.cells.push(cell);
    }
  }
  for (const scene of level.scenes) for (const [x,z] of scene.opens ?? []) {
    const cell = level.cells[z * cols + x];
    if (cell?.kind !== "shutter" || cell.latch) throw new Error(scene.id + " needs a free shutter");
    cell.latch = scene.id;
  }
  for (const cell of level.cells) if (cell.kind === "shutter" && !cell.latch) throw new Error("shutter has no latch");
  // hooks: { at: [column, row], height }: something overhead to hang a wire from.
  level.hooks = (data.hooks ?? []).map(({ at: [c, r], height }) => ({ x: c + 0.5, z: r + 0.5, height }));
  for (const c of level.cells) if (c.kind === "door" && !motorsOf(level, c).length) throw new Error(`row ${c.r}, column ${c.c}: a door needs a motor beside it, or nothing can open it`);
  // A patch has one shared yield across all its cells. Only a floor can supply a power underfoot.
  level.patches = data.patches ?? [];
  const ids = new Set();
  for (const patch of level.patches) {
    const cells = level.cells.filter((c) => within(patch.area.join(), c.x, c.z));
    if (!patch.id || ids.has(patch.id) || !cells.length || !Object.keys(patch.stock).length ||
        Object.values(patch.stock).some((n) => !Number.isSafeInteger(n) || n < 1)) throw new Error("invalid gathering patch");
    ids.add(patch.id);
    for (const c of cells) {
      if (c.patch || !["floor", "wall"].includes(c.kind) || c.wet || c.hazard || c.exit) throw new Error("a patch needs bare ground or a wall");
      c.patch = patch;
    }
  }
  level.deposits = level.cells.filter((c) => c.patch);
  // roofs: { area: [column, row, column, row], at } with at in steps.
  for (const o of level.roofs) for (const c of level.cells) if (within(o.area.join(), c.x, c.z)) c.roof = o.at;
  // dark_areas: [column, row, column, row]. Pits in there can't be seen until your light is on them. enemy_plain: a stand-in that has no armour and no fire inside.
  for (const a of data.dark_areas ?? []) for (const c of level.cells) if (within(a.join(), c.x, c.z)) c.gloom = true;
  level.gloomy = level.cells.filter((c) => c.gloom && c.kind !== "wall"); level.plain = !!data.enemy_plain; if (level.plain) level.armour = false;
  // puddles: [column, row, column, row]. Too shallow to swim in, and it doesn't slow anyone down, but it's water.
  level.puddles = data.puddles ?? []; for (const a of level.puddles) for (const c of level.cells) if (within(a.join(), c.x, c.z)) { if (c.kind !== "floor" || c.hazard) throw new Error(`row ${c.r}, column ${c.c}: a puddle needs plain floor under it`); c.puddle = true; }
  // Both ends have to be there for good, or a door could stay shut: a fire by anything frozen, and water by anything too hot to touch. enemy_tanks: [column, row] of each enemy that carries a frozen tank.
  for (const cell of level.cells) if (["frozen", "scald"].includes(cell.kind) && !clump(level, cell).some((c) => level.cells.some((o) => (cell.kind === "frozen" ? o.kind === "fire" : o.puddle || o.wet) && Math.hypot(o.x - c.x, o.z - c.z) < 3))) throw new Error(`row ${cell.r}, column ${cell.c}: ${cell.kind === "frozen" ? "a frozen door needs a fire" : "a hot gate needs water"} within 3, or nothing can open it`);
  level.tanks = data.enemy_tanks ?? []; for (const [c, r] of level.tanks) if (!level.enemies.some((e) => Math.floor(e.x) === c && Math.floor(e.z) === r)) throw new Error(`row ${r}, column ${c}: there's no enemy here to carry a tank`);
  if (level.pitcher && level.enemies.length !== 1) throw new Error("a firing zone needs one pitcher");
  if (level.start && cellIn(level, level.start.x, level.start.z).gloom) throw new Error("you can't start in the dark: nobody could take a step");
  if (!level.start || !level.exit) throw new Error("a level needs a player and an exit");
  for (const p of level.given) if (!MOVES.has(p) && !CHARGED.has(p) && !["block", "shape", "break"].includes(p) && !layerFor(material, p)) throw new Error(`the level gives "${p}", but ${material.id} has no such power`);
  for (const s of level.scenes) for (const w of [s.when, ...(s.needs ?? [])]) if (/^!?seen:/.test(w) && !level.scenes.some((o) => o.id === w.split(":")[1]) && !level.building?.visits.some(([id]) => id === w.split(":")[1])) throw new Error(`${s.id} waits for a scene that isn't there: ${w}`);
  for (const l of material.layers) if ((!data.lesson || data.lesson === l.power) && !level.given.includes(l.power) && !level.studies.some((s) => s.layer === l)) throw new Error(`nothing in the level teaches ${l.id}`);
  for (const cell of level.cells) if (cell.wet) {
    const where = `row ${cell.r}, column ${cell.c}`;
    if (!(cell.height < level.water)) throw new Error(`${where}: the bed has to be lower than water_level`);
    for (const n of around(level, cell)) if (n.kind === "pit" || (n.kind === "floor" && n.height < level.water)) throw new Error(`${where}: the water would run out at row ${n.r}, column ${n.c}`);
  }
  for (const cell of level.cells) if (cell.kind === "crack" && !clump(level, cell).some((c) => level.cells.some((f) => f.kind === "fire" && Math.hypot(f.x - c.x, f.z - c.z) < 1.5))) throw new Error(`row ${cell.r}, column ${cell.c}: a cracked wall needs a flame beside it, or nothing can bring it down`);
  return level;
}
function clump(level, cell) { const all = new Set([cell]); for (const c of all) for (const n of around(level, c)) if (n.kind === cell.kind) all.add(n); return [...all]; } // this cell and every one like it that it touches

// ---------- sparks, heat and wire ----------

const beside4 = (level, cells, kind) => [...new Set(cells.flatMap((c) => around(level, c)))].filter((n) => n.kind === kind);
const motorsOf = (level, door) => beside4(level, clump(level, door), "motor"), doorsOf = (level, motor) => beside4(level, clump(level, motor), "door").flatMap((d) => clump(level, d));
// Every rail joined to this one, nearest the source first. gives: what's touching it to pass on. motors: what it would reach.
export function circuit(level, rail) {
  const rails = new Set([rail]); for (const c of rails) for (const n of around(level, c)) if (n.metal) rails.add(n);
  const all = [...rails], from = beside4(level, all, "coil")[0] ?? beside4(level, all, "fire")[0] ?? null, path = new Set(from ? around(level, from).filter((n) => rails.has(n)) : all);
  for (const c of path) for (const n of around(level, c)) if (rails.has(n)) path.add(n);
  return { rails: [...path], from, gives: from && GIVES[from.kind], motors: beside4(level, all, "motor") };
}
// Where you can stroll to from here on dry, open ground, and how many cells it takes.
function strolls(level, metrics, from) {
  const far = new Map([[from, 0]]); for (const [c, n] of far) for (const to of around(level, c)) if (!far.has(to) && to.kind === "floor" && !to.hazard && Math.abs(to.height - c.height) <= metrics.world.climb) far.set(to, n + 1);
  return far;
}
// Could this door be opened by someone standing here? Either metal brings the spark, or you carry it over yourself in time.
// With best on, any wired motor or any coil at all will do, so no skipped puzzle is missed.
function doorOpens(level, metrics, door, from, has, best) {
  if (door.broken) return true;
  const { conduct, afterglow } = metrics.powers, motors = motorsOf(level, door), wired = !has.has("conduct") ? [] : motors.flatMap((m) => around(level, m).filter((n) => n.metal)).map((n) => circuit(level, n)).filter((o) => o.gives === "spark"), coils = has.has("afterglow") ? level.cells.filter((c) => c.kind === "coil") : [];
  if (best || (!wired.length && !coils.length)) return wired.length + coils.length > 0;
  const near = strolls(level, metrics, from); if (wired.some((o) => o.rails.some((r) => near.has(r) && around(level, r).some((n) => !n.metal && near.has(n) && conduct.reach >= 1)))) return true;
  const most = metrics.player.walk_speed * afterglow.time * EASY_CARRY;
  return coils.some((k) => around(level, k).some((a) => { if (!near.has(a)) return false; const walk = strolls(level, metrics, a); return motors.some((m) => around(level, m).some((b) => walk.get(b) <= most)); }));
}
const EASY_CARRY = 0.7; // anyone can cover this much of the way before the glow runs out

// ---------- walls that need two things brought together ----------

// These come down only if you get something to a flame or to water, so both have to be on the side you're coming from.
const SET_OFF = new Set(["crack", "timber", "brittle"]), AIRY = new Set(["floor", "pit", "water"]);
const besideBy = (k, c) => Math.hypot(Math.max(0, Math.abs(k.x - c.x) - 0.5), Math.max(0, Math.abs(k.z - c.z) - 0.5)); // how far from the edge of this cell
function lobs(from, to, level, reach, over) { // from the middle of one cell to the middle of another, with room to spare
  const d = Math.hypot(to.x - from.x, to.z - from.z); if (d > reach * EASY) return false;
  for (let s = 0.1; s <= d; s += 0.1) { const c = cellIn(level, from.x + ((to.x - from.x) / d) * s, from.z + ((to.z - from.z) / d) * s); if (!c || !(AIRY.has(c.kind) || c.broken) || c.height - from.height > over) return false; }
  return true;
}
// Could an ordinary player bring this wall down from here, the way the hints teach it?
function setsOff(level, metrics, wall, from, has) {
  if (wall.broken) return true;
  const { pocket, bubble, burn, pebble } = metrics.powers, all = clump(level, wall), stand = [...strolls(level, metrics, from).keys()].filter((c) => !c.wet), lands = (to, reach) => stand.some((c) => lobs(c, to, level, reach, pocket.over)), flush = (a, b, off = 0) => Math.abs(a.height - b.height + off) < 1.3;
  if (wall.kind === "brittle") return all.some((b) => around(level, b).some((w) => lands(w, pebble.reach) &&
    (w.puddle || w.wet || (has.has("bubble") && w.kind === "floor" && lands(w, bubble.reach)))));
  const fires = level.cells.filter((c) => c.kind === "fire");
  if (wall.kind === "crack") return fires.some((f) => around(level, f).some((c) => AIRY.has(c.kind) && flush(c, f) && lands(c, bubble.reach) && all.some((b) => flush(c, b) && besideBy({ x: (c.x + f.x) / 2, z: (c.z + f.z) / 2 }, b) < pocket.blast - 0.5))); // the pocket stops against the flame
  return level.cells.some((c) => c.kind === "floor" && !c.hazard && lands(c, bubble.reach) && all.some((b) => flush(b, c, 0.3) && besideBy(c, b) < burn.scorch) && lands(c, burn.reach)); // solid ground for the charcoal, beside the timber
}

// Swinging from a hook: up off the ground, through under the hook, and down as far beyond it as you started. at: x, z and y, the height of your feet.
// solid and top say what's in the way, so the level check and the game can ask about their own idea of the ground.
export function swingPath(level, metrics, at, hook, solid, top) {
  const S = metrics.powers.wire, r = metrics.player.radius, d = Math.hypot(hook.x - at.x, hook.z - at.z), up = hook.height - at.y, no = (why) => ({ why });
  if (d > S.reach || up > S.high || up < S.low) return no("far"); if (d < S.near) return no("under");
  const dir = { x: (hook.x - at.x) / d, z: (hook.z - at.z) / d }, spot = (s) => ({ x: at.x + dir.x * s, z: at.z + dir.z * s }), under = (x, z) => [[-r, -r], [r, -r], [-r, r], [r, r], [0, 0]].map(([a, b]) => cellIn(level, x + a, z + b));
  for (const off of [0, 0.2, -0.2, 0.4, -0.4, 0.6, -0.6, 0.8, -0.8, 1, -1]) { // straight across is best. A step longer or shorter will do
    const long = 2 * d + off, to = spot(long), foot = cellIn(level, to.x, to.z); if (long < d + 0.6 || !under(to.x, to.z).every((c) => c && !solid(c) && c.kind !== "pit" && !c.wet && !c.hazard && Math.abs(top(c) - top(foot)) <= metrics.world.climb)) continue;
    const y = top(foot), marks = Array.from({ length: 41 }, (_, i) => i / 40), room = Math.min(...marks.flatMap((k) => { const s = spot(long * easeOf(k)); return under(s.x, s.z).map((c) => (c ? c.roof : Infinity) - metrics.player.tall - Math.max(at.y, y)); })), lift = Math.min(S.lift, room); if (lift < 0.5 || y - at.y > lift) continue;
    const clear = marks.every((k) => { const s = spot(long * easeOf(k)), feet = swingHeight(S, at.y, y, lift, k); return under(s.x, s.z).every((c) => c && !(solid(c) && c.kind !== "gap") && (c.kind === "pit" || c.kind === "gap" || (c.wet ? Math.max(level.water, c.height) : top(c)) <= feet + metrics.world.climb * 0.5)); });
    if (clear) return { to: { ...to, y }, lift, time: S.start + long * S.pace };
  }
  return no("land");
}
const easeOf = (k) => k * k * (3 - 2 * k), swingHeight = (S, from, to, lift, k) => from + (to - from) * easeOf(k) + lift * (k < 0.2 ? Math.sin((k / 0.2) * (Math.PI / 2)) : k > 0.8 ? Math.cos(((k - 0.8) / 0.2) * (Math.PI / 2)) : 1 - S.sag * Math.sin(((k - 0.2) / 0.6) * Math.PI));
// The cells you could swing to from this one: from its middle, or with best on, from anywhere in it.
function swingsFrom(level, metrics, from, y, best, solid, top) {
  const out = new Set(), spots = best ? [-0.45, -0.2, 0, 0.2, 0.45] : [0];
  for (const hook of level.hooks) for (const a of spots) for (const b of spots) { const s = swingPath(level, metrics, { x: from.x + a, z: from.z + b, y }, hook, solid, top); if (s.to) out.add(cellIn(level, s.to.x, s.to.z)); }
  return out;
}

const layerFor = (material, power) => material.layers.find((l) => l.power === power);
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

// The jump in force on a level: the normal one, or the lower one for places built before there was jumping.
export const jumpOn = (level, metrics) => (level.lowJump ? { ...metrics.jump, ...metrics.low_jump } : metrics.jump);
// How far a full jump carries you before you come down on something this much higher. Less than 0 means never.
const carry = (J, speed, rise) => (rise > J.height ? -1 : speed * (Math.sqrt((2 * J.height) / J.rise_gravity) + Math.sqrt((2 * (J.height - rise)) / J.fall_gravity)));
const EASY = 0.9, SPARE = 0.1; // a jump anyone can make uses at most this much of its height and length, with this much room left over

// Every cell you can get to from this one in a single move: a walk, a swim or a jump.
// Normally it only counts straight jumps with room to spare. With best on, it counts anything a perfect player might manage.
function supplied(level, spec, power, from, inventory, reserve) {
  const id = spec.needs;
  return !id || level.taughtHere.has(power) || level.holds.has(id) || from?.patch?.stock[id] > 0 || inventory?.[id] > 0 || reserve === id;
}

export function waysFrom(level, metrics, from, has = new Set(), best = false, inventory = null, reserve = null) {
  // The level proof starts empty. Play can also use something already in the bag.
  const canBuild = (power) => has.has(power) && supplied(level, metrics.powers[power], power, from, inventory, reserve);
  const J = jumpOn(level, metrics), W = metrics.swim, speed = metrics.player.walk_speed, out = new Set();
  const shut = (c) => c.gloom && !has.has(GLOOM); // you turn back at the edge of the dark, on foot or in the air
  const tall = metrics.player.tall, open = (c) => !shut(c) && c.height + tall <= c.roof && canPass(c), sets = (c) => best || setsOff(level, metrics, c, from, has), canPass = (c) => (c.kind === "floor" && (!c.hazard || has.has(HAZARDS[c.hazard]))) || (c.kind === "water" && (!c.flow || c.flow === "undertow" || has.has(FLOWS[c.flow]))) || (c.kind === "gap" && canBuild("shape") && !!bridgeRun(level, c, metrics.powers.shape.span)) || (c.kind === "gate" && has.has("break")) || c.kind === "vine" || (c.kind === "crack" && has.has("bubble") && sets(c)) || (c.kind === "plug" && has.has("press")) || (c.kind === "timber" && has.has("burn") && has.has("bubble") && sets(c)) || (c.kind === "brittle" && has.has("pebble") && sets(c)) || (["scald", "frozen"].includes(c.kind) && has.has("transfer")) || (c.kind === "door" && doorOpens(level, metrics, c, from, has, best)); // the sword cuts plants, and everyone has that from the start
  const wet = (c) => c.wet, sunk = (c) => c.flow === "undertow" && !has.has("drift"), stand = (c) => (wet(c) && !sunk(c) ? Math.max(c.height, level.water - W.deep) : c.height); // in water you can be at the surface, unless something holds you at the bottom
  const base = stand(from), lift = canBuild("block") && !wet(from) ? HALF_BLOCK : 0;
  for (const to of around(level, from)) if (open(to) && (sunk(from) ? to.height - base <= metrics.world.climb + 1e-6 : stand(to) - base <= (wet(from) ? W.deep + W.reach : metrics.world.climb + lift) + 1e-6)) out.add(to);
  if (has.has("wire") && level.hooks.length && !wet(from)) for (const to of swingsFrom(level, metrics, from, base + (best ? lift : 0), best, (c) => !(["floor", "pit", "water"].includes(c.kind) || canPass(c)), (c) => c.height)) if (open(to)) out.add(to);
  const { burst, dash: slide } = metrics.powers, launch = has.has("burst") && !wet(from) && from.roof === Infinity ? burst.height : 0, room = from.roof - tall - base; // straight up, then over the edge. room: how far up you can go from here
  if (!best) {
    if (launch) for (const to of around(level, from)) if (open(to) && to.roof === Infinity && stand(to) - base <= launch * EASY) out.add(to);
    if (!wet(from)) for (const [dc, dr] of SIDES) for (let n = 1; ; n++) {
      const to = cellIn(level, from.x + dc * n, from.z + dr * n); if (!to || shut(to) || !(open(to) || to.kind === "pit")) break;
      const rise = stand(to) - base;
      if (to.kind !== "pit" && rise <= Math.min(room, J.height * EASY) && (n === 1 || carry(J, speed, rise) * EASY >= n - 1 + SPARE)) out.add(to);
      if (n > 8 || (to.kind !== "pit" && rise > 0)) break; // nothing you'd have to fly over
    }
    return out;
  }
  if (sunk(from)) return out;
  const { stream, drift } = metrics.powers, dash = has.has("stream") && wet(from), high = Math.min(Math.max(room, 0), Math.max(J.height, launch, dash ? stream.leap : 0)), skim = has.has("dash") && !wet(from) ? slide.speed * slide.time : 0; // a dash can throw you out of the water, and carry you on where you come down
  const fly = (rise) => { const up = Math.max(carry({ ...J, height: high }, speed, rise), has.has("drift") && rise <= high ? speed * (Math.sqrt((2 * high) / J.rise_gravity) + (high - rise) / drift.fall) : -1); return up < 0 ? up : Math.max(skim, up + (dash ? stream.speed * stream.time : 0)); };
  // You come in under a roof no higher than it lets you, and from there you can only fall.
  const deep = new Map([[from, 0]]), under = (to, rise, cells) => { if (to.roof === Infinity || from.roof < Infinity) return true; const drop = to.roof - tall - base - rise + lift; return drop >= 0 && speed * (has.has("drift") ? drop / drift.fall : Math.sqrt((2 * drop) / J.fall_gravity)) + metrics.player.radius + SPARE >= cells - 1; }; // deep: how many cells under it you've come
  const extra = J.grab + lift, seen = new Map([[from, 0]]), todo = [from]; // seen: how many cells it takes to get round to each, since you can't fly through walls
  for (const cell of todo) for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    const to = cellIn(level, cell.x + dc, cell.z + dr); if (!to || seen.has(to) || shut(to) || !(open(to) || to.hazard || to.kind === "pit" || to.kind === "water")) continue; // you can fly over water you can't swim in, and ground you can't cross
    const rise = to.kind === "pit" ? -Infinity : stand(to) - base; const cells = to.roof < Infinity ? (deep.get(cell) ?? 0) + 1 : 0; if (rise > high + extra || !under(to, rise, cells)) continue; deep.set(to, cells);
    const steps = seen.get(cell) + 1, far = Math.max(steps - 1, Math.hypot(Math.max(0, Math.abs(to.c - from.c) - 1), Math.max(0, Math.abs(to.r - from.r) - 1))); if (far > 12) continue;
    seen.set(to, steps); todo.push(to);
    if (open(to) && fly(rise - extra) + speed * J.grace + metrics.player.radius + SPARE >= far) out.add(to);
  }
  return out;
}
function reachable(level, metrics, has, best) {
  const seen = new Set([cellIn(level, level.start.x, level.start.z)]);
  for (const from of seen) for (const to of waysFrom(level, metrics, from, has, best)) seen.add(to); // a set hands you what's added while you go through it
  return seen;
}

// Can the level be finished? Start with no powers, go everywhere, add the power of each
// study object in reach, and repeat. Then check that no power could have been skipped.
export function solveLevel(level, metrics, without = null, best = false) {
  const has = new Set([...level.given, ...level.brings]), order = []; // given: powers you have from the start
  for (;;) {
    const seen = reachable(level, metrics, has, best);
    const found = level.studies.find((s) => !has.has(s.layer.power) && s.layer.power !== without &&
      around(level, s.cell).some(c => seen.has(c) && (!s.marked || (has.has("mark") && c.hazard === "hollow" && Math.abs(c.height - s.cell.height) <= metrics.world.climb))));
    if (!found) return { exit: seen.has(cellIn(level, level.exit.x, level.exit.z)) && canHappen(level, level.exitNeeds, seen), order };
    has.add(found.layer.power); order.push(found.layer.power);
  }
}
// Could this come about, if you can only get to these cells? Only talks and places are worked out. Anything else is taken as done.
const within = (v, x, z) => { const [c0, r0, c1, r1] = v.split(",").map(Number); return x >= c0 && x < c1 + 1 && z >= r0 && z < r1 + 1; };
const nearby = (v, x, z) => { const [px, pz, d] = v.split(",").map(Number); return Math.hypot(px - x, pz - z) < d; };
function canHappen(level, what, seen, asked = new Set()) {
  if (!what || what.startsWith("!") || asked.has(what)) return !asked.has(what);
  const [k, v] = what.split(":"), scene = k === "seen" && level.scenes.find((s) => s.id === v);
  if (k === "in" || k === "by") return [...seen].some((c) => (k === "in" ? within : nearby)(v, c.x, c.z));
  return !scene || [scene.when, ...(scene.needs ?? [])].every((w) => canHappen(level, w, seen, new Set([...asked, what])));
}
// The ways out of each cell, for looking for traps. If the only way to a cell was through a wall you brought down, then that wall is down.
function behindWalls(level, metrics, has) {
  const walls = []; for (const c of level.cells) if (SET_OFF.has(c.kind) && !walls.some((w) => w.includes(c))) walls.push(clump(level, c));
  const easy = walls.length ? reachable(level, metrics, has) : null, as = (cells, change) => ({ ...level, cells: level.cells.map((c) => (cells.includes(c) ? { ...c, ...change } : c)) });
  const down = walls.filter((w) => w.some((c) => easy.has(c))).map((w) => ({ w, round: new Set([...reachable(as(w, { kind: "wall" }), metrics, has, true)].map((c) => c.i)) })), views = new Map();
  return (from) => {
    const gone = down.filter((o) => !o.round.has(from.i)), key = gone.map((o) => o.w[0].i).join(); if (!key) return waysFrom(level, metrics, from, has);
    if (!views.has(key)) views.set(key, as(gone.flatMap((o) => o.w), { broken: true })); const view = views.get(key);
    return [...waysFrom(view, metrics, view.cells[from.i], has)].map((c) => level.cells[c.i]);
  };
}
// Places a very good jump could put you that an ordinary one can't get you out of.
function trapsIn(level, metrics, has) {
  const seen = reachable(level, metrics, has, true), back = new Map([...seen].map((c) => [c, []])), leave = behindWalls(level, metrics, has);
  for (const from of seen) for (const to of leave(from)) back.get(to)?.push(from);
  const exits = (jump) => { const out = new Set([cellIn(level, level.exit.x, level.exit.z)]); for (const c of out) for (const b of [...(back.get(c) ?? []), ...(jump && c === start ? hollows : [])]) out.add(b); return out; };
  const start = cellIn(level, level.start.x, level.start.z), hollows = has.has("mark") ? [...seen].filter((c) => c.hazard === "hollow") : []; // from a hollow you jump back to somewhere you'd already been. Wherever that was is checked by itself, so the start stands in for it
  const out = exits(true), afoot = hollows.length && exits(false), bare = hollows.length && reachable(level, metrics, new Set([...has].filter((p) => p !== "mark")), true); // bare: where you could turn up with no mark. A mark made there only brings you back there, so there has to be a way out without one
  return [...seen].filter((c) => !out.has(c) || (bare && bare.has(c) && !afoot.has(c))).map((c) => [c.c, c.r]);
}
export function checkLevel(level, metrics) {
  const run = solveLevel(level, metrics);
  const skippable = run.order.filter((p) => solveLevel(level, metrics, p, true).exit), lessons = level.studies.filter((s) => !level.given.includes(s.layer.power)), traps = run.exit ? trapsIn(level, metrics, new Set([...level.given, ...level.brings, ...run.order])) : [];
  return { ok: run.exit && !skippable.length && !traps.length && run.order.length === lessons.length, ...run, skippable, traps };
}

// ---------- content ----------

export function checkMaterial(material) {
  const problems = [], ids = new Set(), powers = new Set(["block", "shape", "break", ...MOVES, ...CHARGED]);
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

// Standing still on the ground: not falling, swimming, holding a ledge or waiting to be put back.
const LANDED = () => ({ lift: 0, vy: 0, air: false, swim: false, leaping: false, away: 0, asked: Infinity, grab: null, lost: 0, dash: null, leap: null, drift: 0, boost: false, rooted: 0, sunk: 0 });

// carried: what you bring from other places, as { unlocked, learned, selected, uses, seen, people }. A save already holds its own copy.
// materials: the id of every material you can carry, in the order they're shown. The one this level teaches always counts.
export function createGame({ levelData, material: studied, materials = [], metrics: M, save = null, carried = null, random = Math.random }) {
  const material = studied ?? NO_MATERIAL, level = parseLevel(levelData, material), J = jumpOn(level, M), W = M.swim;
  const kinds = [...new Set([...materials, material.id, ...level.patches.flatMap((p) => Object.keys(p.stock))])].filter(Boolean);
  const cellAt = (x, z) => cellIn(level, x, z);
  const top = (cell) => (cell.kind === "pit" ? cell.height - M.world.pit_depth : cell.height + (cell.block ? HALF_BLOCK : 0));
  const feet = (body) => body.ground + (body.lift ?? 0); // ground is whatever is straight below you, and lift is how far above it you are
  const solid = (cell) => !cell || cell.kind === "wall" || (cell.kind === "study" && !cell.broken) || (cell.kind === "gap" && !cell.bridge) || cell.kind === "fire" || (POWERED.has(cell.kind) && !(cell.kind === "door" && cell.broken)) || (["shutter", "gate", "vine", "crack", "plug", "timber", "brittle", "scald", "frozen"].includes(cell.kind) && !cell.broken);
  const layerOf = (id) => material.layers.find((l) => l.id === id);
  let events = [], enemyStats = M.enemy; // the numbers in force for enemies: normal, or lighter on touch screens
  const emit = (type, data = {}) => events.push({ type, ...data });

  const healthOf = (e) => (level.fire && !e.armoured ? enemyStats.fire : enemyStats).health; // breathing fire, it lasts long enough to show it, on a phone too
  const newEnemy = (home) => ({ ...home, home, ground: top(cellAt(home.x, home.z)), hp: healthOf({ armoured: level.armour }), armoured: level.armour, rooted: 0, gas: [], end: null, fire: null, burnt: false, press: 0, alive: true, phase: "sleep", t: 0, flash: 0, dir: { x: -1, z: 0 }, flip: true });
  const state = {
    mode: "play", time: 0, hand: "sword", drawn: {},
    player: { ...level.start, ground: top(cellAt(level.start.x, level.start.z)), facing: "down", flip: false, look: { x: 0, z: 1 }, moving: false, hearts: M.player.hearts, hurt: 0, safe: 0, cast: 0, push: null, bubble: 0, breath: 1, beat: 0, ...LANDED(), swim: cellAt(level.start.x, level.start.z).wet, holding: false, firm: { ...level.start }, caught: null, blown: false, shut: false, glow: null },
    enemies: level.enemies.map(newEnemy), pockets: [], coals: [], mark: null, // mark: the one spot you can jump back to, as { x, z }
    live: [], ...arriveWith(carried), cool: 0, swung: 0, blocks: [], highest: 0, furthest: 0, near: null, study: null, talk: null, dead: 0, done: false,
    checkpoint: { ...level.start },
    due: 0,
    people: carried?.people ?? null, picks: [], // who you turned out to be: null until you've been asked, and "none" if you walked off first
    stats: { time: 0, asked: 0, wrong: 0, firstTry: 0, falls: 0, missed: [], tried: [], marks: {}, used: [] },
  };
  state.lit = false; // your lamp
  state.link = null; // the hot thing you've picked to take heat from, and for how much longer
  state.pebbles = []; state.loose = null; // the last dry throw stays briefly within reach of a pocket
  state.arrived = { unlocked: [...state.unlocked], learned: [...state.learned], selected: state.selected, uses: { ...state.uses }, seen: [...state.seen] }; // to start the place over
  if (save && isWhole(save)) restore(save); // a damaged one is left out: you start this place again, with what you carry
  function arriveWith(c) {
    const taught = level.given.flatMap((p) => layerFor(material, p)?.facts.map((f) => f.id) ?? []), unlocked = [...new Set([...(c?.unlocked ?? []), ...level.given])];
    return { unlocked, learned: [...new Set([...(c?.learned ?? []), ...taught])], selected: c?.selected ?? unlocked[0] ?? null, uses: { ...c?.uses }, seen: [...(c?.seen ?? [])], inventory: fitCounts(c?.inventory, kinds, M.carry) };
  }

  // ----- the lamp: a sealed light, for places too dark to walk in. It goes out by itself once the dark is behind you -----

  function unlit(cell) { return !!cell?.gloom && !state.lit; }
  // Someone standing in the dark, further off than your light reaches. You can't see them, and nothing aims at them for you.
  function hiding(e) { return !!cellAt(e.x, e.z).gloom && !(state.lit && gap2(e, state.player) < M.powers.lamp.see); }
  const darkWithin = (reach) => level.gloomy.some((c) => gap2(c, state.player) < reach);
  function aimLamp(here, no) { return state.lit ? no("lit") : darkWithin(M.powers.lamp.near) ? here("lamp") : no("bright"); }
  function tendLamp(dt) {
    if (state.lit && !darkWithin(M.powers.lamp.near + 2)) { state.lit = false; emit("dimmed", { x: state.player.x, z: state.player.z }); }
    state.groped = Math.max(0, (state.groped ?? 0) - dt);
  }
  function grope(p, dir) { // you walked up to the dark with no light
    const ahead = cellAt(p.x + dir.x * (M.player.radius + 0.15), p.z + dir.z * (M.player.radius + 0.15));
    if (unlit(ahead) && !state.groped) { state.groped = 4; emit("toodark", { x: p.x, z: p.z }); }
  }
  function seeAround() { // after a reload or a fall: nobody is ever left standing in the dark
    const p = state.player; if (!unlit(cellAt(p.x, p.z))) return;
    if (state.unlocked.includes(GLOOM)) state.lit = true; else { state.checkpoint = { ...level.start }; Object.assign(p, level.start, { ground: top(cellAt(level.start.x, level.start.z)), firm: { ...level.start } }); }
  }

  // ----- the pebble: thrown. It fizzles on dry ground and bursts in water. A pocket sets it off, even on dry stone -----

  function moist(c) { return !!c && (c.wet || (!!c.puddle && !c.block) || (c.kind === "gap" && !c.bridge)); }
  const pocketBy = (at) => state.pockets.find((k) => gap2(k, at) < 0.9 && Math.abs(k.y - (at.y ?? surface(cellAt(at.x, at.z))) - 0.7) < 1.3);
  function flightTo(point) { // it goes over water, and stops against anything solid or too high
    const p = state.player, P = M.powers.pebble, d = gap2(p, point) || 1e-6, far = Math.min(d, P.reach), at = { x: p.x, z: p.z };
    for (let s = 0; s <= far + 1e-6; s += 0.05) { const x = p.x + ((point.x - p.x) / d) * s, z = p.z + ((point.z - p.z) / d) * s, c = cellAt(x, z); if (!c || (c.kind !== "gap" && solid(c)) || top(c) > feet(p) + P.over) break; Object.assign(at, { x, z }); }
    return at;
  }
  function aimPebble(point, here, no) {
    if (state.player.swim) return no("wet");
    const at = flightTo(point), pocket = pocketBy(at), cell = cellAt(at.x, at.z);
    if (pocket) return here("toss", { cells: [cellAt(pocket.x, pocket.z)], at: { x: pocket.x, z: pocket.z } });
    return moist(cell) || (cell.kind === "floor" && !cell.block && state.unlocked.includes("bubble")) ? here("toss", { cells: [cell], at }) : { ...no("dry"), cells: [cell], at };
  }
  // For a thumb: a pocket, whoever is by the water, and a wall with water at its foot.
  function pebbleAim() {
    const p = state.player, P = M.powers.pebble, up = (e) => !["sleep", "return"].includes(e.phase), lands = (at) => { const to = flightTo(at); return gap2(to, at) < 0.3; };
    const wet = level.cells.filter((c) => moist(c) && gap2(c, p) <= P.reach && lands(c)), nearest = (o, most) => wet.filter((c) => gap2(c, o) < most).sort((a, b) => gap2(a, o) - gap2(b, o))[0];
    const pocket = state.pockets.find((k) => gap2(k, p) <= P.reach && lands(k)), foes = state.enemies.filter((e) => e.alive && !hiding(e)).sort((a, b) => up(b) - up(a) || gap2(a, p) - gap2(b, p));
    const by = foes.map((e) => (moist(cellAt(e.x, e.z)) && gap2(e, p) <= P.reach && lands(e) ? e : nearest(e, P.blast - 0.5))).find(Boolean), wall = level.cells.filter((c) => c.kind === "brittle" && !c.broken).map((c) => nearest(c, 1.1)).find(Boolean);
    const at = pocket ?? by ?? wall ?? { x: p.x + p.look.x * 2, z: p.z + p.look.z * 2 }; return { x: at.x, z: at.z };
  }
  function pocketSpot() { // for a thumb: the puddle you're looking at
    const p = state.player, ahead = { x: p.x + p.look.x * 3, z: p.z + p.look.z * 3 }, c = state.unlocked.includes("pebble") && level.cells.filter((o) => o.puddle && !o.block && gap2(o, p) <= M.powers.bubble.reach && gap2(o, ahead) < 2).sort((a, b) => gap2(a, ahead) - gap2(b, ahead))[0]; return c ? { x: c.x, z: c.z } : null;
  }
  function toss(to) { const p = state.player, cell = cellAt(to.x, to.z); state.pebbles.push({ from: { x: p.x, z: p.z, y: feet(p) + 1 }, to: { ...to, y: surface(cell) }, t: 0, time: 0.16 + gap2(p, to) * 0.05 }); }
  function surface(c) { return c.wet ? level.water : c.kind === "gap" && !c.bridge ? c.height - 0.5 : c.kind === "pit" ? c.height - 1 : top(c); }
  function movePebbles(dt) {
    for (const b of [...state.pebbles]) if ((b.t += dt) >= b.time) { state.pebbles.splice(state.pebbles.indexOf(b), 1); landPebble(b.to); }
    const at = state.loose;
    if (at && (pair(at) || (at.left -= dt) <= 0)) state.loose = null;
  }
  function pair(at) {
    const k = pocketBy(at);
    if (!k) return false;
    state.pockets.splice(state.pockets.indexOf(k), 1);
    didUse("paired"); emit("paired", at); splosh(at.x, at.z, at.y);
    return true;
  }
  function landPebble(at) {
    if (pair(at)) return;
    const cell = cellAt(at.x, at.z);
    if (moist(cell)) splosh(at.x, at.z, surface(cell));
    else {
      if (cell.kind === "floor") state.loose = { ...at, left: M.powers.pebble.rest };
      emit("dud", { x: at.x, z: at.z });
    }
  }
  function splosh(x, z, y) {
    const P = M.powers.pebble, p = state.player, at = { x, z, y: y + 0.5 }; didUse("splosh"); emit("splosh", at);
    for (const e of state.enemies) if (e.alive && near3({ ...e, y: e.ground + 0.7 }, at, P.blast)) { strike(e, P.damage, true); if (e.alive && !e.armoured) stun(e, P.stun); }
    for (const c of level.cells) if (c.kind === "brittle" && !c.broken && beside(at, c) < P.crack) { const all = clump(level, c); for (const o of all) o.broken = true; emit("breach", { cells: all.map((o) => o.i), x: c.x, z: c.z }); }
    const d = gap2(p, at), away = d < 0.05 ? { x: -p.look.x, z: -p.look.z } : { x: (p.x - x) / d, z: (p.z - z) / d }, plain = (c) => !c || solid(c) || (c.kind === "floor" && !c.hazard && !unlit(c) && Math.abs(top(c) - p.ground) <= M.world.climb);
    if (d >= P.shove_range || !grounded(p) || p.rooted || p.lost || p.grab || p.leap || p.dash || state.mode !== "play") return;
    for (let s = 0; s <= P.shove * 0.18 + 0.1; s += 0.1) if (!touching(p.x + away.x * s, p.z + away.z * s, M.player.radius).every(plain)) return; // it never throws you off a ledge or into anything
    p.push = { x: away.x * P.shove, z: away.z * P.shove, t: 0.18 }; // it throws you back, but never hurts you
  }

  // ----- moving heat: pick something hot, then something colder. Both change at once, and until you pick the second nothing has moved -----

  // How hot is it? From 0, frozen, to 4, on fire. null: nothing you could move heat into or out of.
  const tanked = (e) => !e.burst && level.tanks.some(([c, r]) => cellAt(e.home.x, e.home.z) === level.cells[r * level.cols + c]);
  function heatOf({ foe, cell: c }) {
    if (foe) return tanked(foe) ? 0 : foe.alive && !foe.armoured && !level.plain ? (foe.chill > 0 ? 1 : 2) : 1;
    return c.kind === "fire" ? (c.chill > 0 ? 1 : 4) : c.broken ? null : c.kind === "scald" ? 3 : c.kind === "frozen" ? 0 : moist(c) ? 1 : null;
  }
  const HOT = 2, sameEnd = (a, b) => (a.foe ? a.foe === b.foe : !b.foe && (a.cell === b.cell || (["scald", "frozen"].includes(a.cell.kind) && clump(level, a.cell).includes(b.cell))));
  const ends = () => [...state.enemies.filter((e) => e.alive && !hiding(e)).map((foe) => ({ foe, x: foe.x, z: foe.z })), ...level.cells.filter((c) => !unlit(c) && heatOf({ cell: c }) !== null).map((cell) => ({ cell, x: cell.x, z: cell.z }))].filter((o) => gap2(o, state.player) <= M.powers.transfer.reach);
  function endAt(point) { const by = (o) => gap2(o, point) - (o.foe ? 0.5 : 0); return ends().filter((o) => gap2(o, point) < (o.foe ? 1.15 : 0.75)).sort((a, b) => by(a) - by(b))[0]; } // an enemy comes before the water it stands in
  function aimTransfer(point, here, no) {
    const from = state.link, to = endAt(point), does = (what) => here(what, { cells: [cellAt(to.x, to.z)], at: { x: to.x, z: to.z }, end: to });
    if (!from) return to && heatOf(to) >= HOT ? does("pull") : no("hot");
    if (to && sameEnd(from, to)) return does("letgo");
    if (to && heatOf(to) < heatOf(from)) return does("push");
    return to && heatOf(to) >= HOT ? does("pull") : no("colder");
  }
  // For a thumb: first a hot gate, or the closest thing that's hot. Then whoever is after you, a frozen door, anyone else, or water.
  function transferAim() {
    const p = state.player, from = state.link, near = ends().sort((a, b) => gap2(a, p) - gap2(b, p)), up = (o) => o.foe && !["sleep", "return"].includes(o.foe.phase), kind = (k) => (o) => o.cell?.kind === k;
    const colder = from ? near.filter((o) => !sameEnd(from, o) && heatOf(o) < heatOf(from)) : [], hot = near.filter((o) => heatOf(o) >= HOT);
    const at = from ? colder.find(up) ?? colder.find(kind("frozen")) ?? colder.find((o) => o.foe) ?? colder[0] : hot.find(kind("scald")) ?? hot[0]; return at ? { x: at.x, z: at.z } : { x: p.x + p.look.x * 1.4, z: p.z + p.look.z * 1.4 };
  }
  function moveHeat(t) {
    if (t.does === "letgo") { state.link = null; return; }
    if (t.does === "pull") { state.link = { ...t.end, t: M.powers.transfer.hold }; return; }
    const from = state.link, to = t.end; state.link = null; didUse("push"); emit("flow", { from: { x: from.x, z: from.z }, to: { x: to.x, z: to.z } }); cool(from); warm(to);
  }
  const openAll = (cell, said) => { const all = clump(level, cell); for (const c of all) c.broken = true; emit(said, { cells: all.map((c) => c.i), x: cell.x, z: cell.z }); };
  function cool({ foe, cell }) { // where the heat came from
    const X = M.powers.transfer;
    if (foe) { foe.chill = X.chill; stun(foe, X.stun); emit("chilled", { x: foe.x, z: foe.z }); } else if (cell.kind === "scald") openAll(cell, "cooled"); else { cell.chill = X.dim; emit("chilled", { x: cell.x, z: cell.z }); }
  }
  function warm({ foe, cell }) { // where it went
    const X = M.powers.transfer;
    if (foe) {
      const tank = tanked(foe); foe.chill = 0; if (tank) { foe.burst = true; emit("tankburst", { x: foe.x, z: foe.z }); }
      strike(foe, tank ? X.tank : X.damage, tank); if (foe.alive) stun(foe, X.stun); // a tank does its own damage, but the heat you push in is your own blow
    } else if (cell.kind === "frozen") openAll(cell, "thawed"); else if (cell.kind === "fire") { cell.chill = 0; emit("relit", { x: cell.x, z: cell.z }); } else emit("steam", { x: cell.x, z: cell.z });
  }
  function tendHeat(dt) {
    for (const c of level.cells) if (c.chill > 0 && (c.chill = Math.max(0, c.chill - dt)) === 0) emit("relit", { x: c.x, z: c.z }); // a fire always catches again, so nothing that needs it is lost
    for (const e of state.enemies) if (e.chill > 0) e.chill = Math.max(0, e.chill - dt);
    const from = state.link; if (!from) return; if (from.foe) Object.assign(from, { x: from.foe.x, z: from.foe.z });
    if ((from.t -= dt) <= 0 || (from.foe && !from.foe.alive) || !(heatOf(from) >= HOT)) { state.link = null; emit("lapsed", { power: "transfer", x: from.x, z: from.z }); }
  }
  function feelHeat(p, dir) { // you walked into a hot gate or a frozen door
    const ahead = cellAt(p.x + dir.x * (M.player.radius + 0.15), p.z + dir.z * (M.player.radius + 0.15)); if (state.groped || !ahead || ahead.broken || !["scald", "frozen"].includes(ahead.kind)) return;
    state.groped = 4; emit(ahead.kind === "scald" ? "toohot" : "iced", { x: ahead.x, z: ahead.z });
  }

  // ----- moving around -----

  // Bodies can step up by their climb. Enemies won't step off a ledge either, so they stay on their own floor.
  const hole = (cell) => cell.kind === "pit" || cell.wet;
  const held = (p) => { const f = cellAt(p.x, p.z).flow; return p.swim && ((f === "stale" && !p.bubble) || f === "current" || (f === "undertow" && !p.drift)) ? f : null; }; // the water that has hold of you, if any
  const T = M.player.tall, inWay = (body, cell, climb, drop) => solid(cell) || (body === state.player && unlit(cell)) || (body === state.player && Math.max(feet(body), top(cell)) + T > cell.roof + 1e-6) || (body !== state.player && hole(cell)) || top(cell) > feet(body) + climb + 1e-6 || top(cell) < feet(body) - drop;
  const pace = (p) => (p.swim ? W.speed * (p.breath ? 1 : W.tired) : M.player.walk_speed * (inSand(p) ? M.world.quicksand.slow : 1)); // how fast you go on foot or swimming
  const climbNow = (p) => (p.air && !p.swim ? 0 : M.world.climb); // no stepping up in mid-air
  function settle(body) { // after any move: what's underfoot now? Step down a little, but fall off anything higher.
    const y = feet(body); body.ground = top(cellAt(body.x, body.z));
    if (body !== state.player) return;
    const above = y - body.ground;
    if (!body.air && above > M.world.climb + 1e-6) Object.assign(body, { air: true, away: 0, vy: 0 });
    body.lift = body.air ? Math.max(0, above) : 0;
  }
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
      if (fits(body, x, z, radius, climb, drop)) { body.x = x; body.z = z; settle(body); }
    }
  }
  function slide(body, dx, dz, radius, climb = M.world.climb, drop = Infinity) {
    const x = body.x, z = body.z;
    if (dx && fits(body, body.x + dx, body.z, radius, climb, drop)) body.x += dx;
    if (dz && fits(body, body.x, body.z + dz, radius, climb, drop)) body.z += dz;
    settle(body);
    return Math.hypot(body.x - x - dx, body.z - z - dz) < 1e-6; // false when something was in the way
  }
  const over = (body, cell, radius) => Math.abs(body.x - cell.x) < 0.5 + radius && Math.abs(body.z - cell.z) < 0.5 + radius;
  // Walking straight at the edge of an opening slips you into it instead of catching on the corner.
  function roundCorner(body, dx, dz, radius, climb) {
    for (const off of [0.08, 0.16, 0.24, 0.32]) for (const s of [1, -1]) {
      const x = body.x + (dx ? 0 : s * off), z = body.z + (dx ? s * off : 0), open = (to) => fits(body, to.x, to.z, radius, climb, Infinity);
      if (!open({ x, z }) || !open({ x: x + dx * 3, z: z + dz * 3 })) continue;
      const by = Math.min(off, Math.hypot(dx, dz)) * s; return slide(body, dx ? 0 : by, dx ? by : 0, radius, climb);
    }
  }
  const gap2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

  function face(dir) {
    const p = state.player;
    p.look = dir;
    if (Math.abs(dir.x) > Math.abs(dir.z) * 0.9) { p.facing = "side"; p.flip = dir.x < 0; } else p.facing = dir.z < 0 ? "up" : "down";
  }

  // ----- jumping, falling and swimming -----

  // Heights are in steps, like the level's. move.jump is whether the button is down. move.press marks a new press, for a tap too quick to show up as down and up again.
  function listenForJump(p, dt, move) { // every step, even while you're busy pulling yourself up, so no press is lost
    const pressed = move.press ?? (!!move.jump && !p.holding); p.holding = !!move.jump;
    p.asked = pressed ? 0 : p.asked + dt;
  }
  function jump(p) {
    if (p.asked > J.early + 1e-6) return; // a press just before landing still counts
    if (held(p) || inSand(p)) return; // no jumping out of water or ground that has hold of you
    const ready = p.swim ? feet(p) >= level.water - W.deep - W.leap : !p.air || p.away <= J.grace + 1e-6; // and so does one just after leaving an edge
    if (!ready) return;
    Object.assign(p, { air: true, swim: false, leaping: true, vy: Math.sqrt(2 * J.rise_gravity * J.height), away: Infinity, asked: Infinity });
    emit("jump", { x: p.x, z: p.z });
  }
  const dragged = (p) => held(p) === "undertow";
  function rise(p, dt, held) {
    const cell = cellAt(p.x, p.z), skin = level.water - W.deep, was = p.swim; // skin is where your feet are when you float
    if (p.vy <= 0) p.leaping = p.boost = false;
    p.swim = cell.wet && feet(p) <= skin + 1e-6 && !p.leaping;
    if (p.swim) {
      if (!was) { p.vy = Math.max(p.vy, -W.plunge); emit("splash", { x: p.x, z: p.z }); }
      p.vy += (dragged(p) ? -W.undertow - p.vy : 0) * Math.min(1, W.ease * dt); if (!dragged(p)) p.vy += ((held ? W.up : p.bubble ? 0 : p.drift ? -M.powers.drift.sink : -W.sink) - p.vy) * Math.min(1, W.ease * dt);
      const y = Math.min(skin, feet(p) + p.vy * dt); if (y === skin) p.vy = Math.min(0, p.vy);
      p.lift = Math.max(0, y - p.ground); p.air = p.lift > 0; if (!p.air) p.vy = 0;
      p.away = Infinity; return;
    }
    if (!p.air) return;
    const g = p.vy > 0 ? J.rise_gravity * (held || p.boost ? 1 : J.cut) : J.fall_gravity; // let go early and the jump is cut short
    const most = p.drift ? M.powers.drift.fall : J.max_fall; p.vy = Math.max(-most, p.vy); // a slow fall catches you even if you were already falling fast
    p.lift += Math.max(-most * dt, p.vy * dt - (g * dt * dt) / 2); p.vy = Math.max(-most, p.vy - g * dt); p.away += dt;
    const room = cell.roof - T - p.ground; if (p.lift > room) { p.lift = Math.max(0, room); if (p.vy > 0) { p.vy = 0; p.boost = false; emit("bonk", { x: p.x, z: p.z }); } }
    if (p.lift > 0) return;
    Object.assign(p, LANDED(), { asked: p.asked });
    if (cell.kind === "pit") { p.lost = M.world.lost; state.stats.falls += 1; emit("lost", { x: p.x, z: p.z }); } else emit("land", { x: p.x, z: p.z });
  }
  // Just short of a ledge, or floating beside a bank: push towards it and you pull yourself up.
  function reachUp(p, dir) {
    if ((!p.air && !p.swim) || (p.swim ? feet(p) < level.water - W.deep - W.leap : p.vy > 0)) return;
    const range = p.swim ? W.deep + W.reach : J.grab, r = M.player.radius;
    for (const [ax, az] of [[Math.sign(dir.x), 0], [0, Math.sign(dir.z)]].filter(([x, z]) => x * dir.x + z * dir.z > 0.35)) {
      const cell = cellAt(p.x + ax * (r + 0.08), p.z + az * (r + 0.08)); if (solid(cell) || hole(cell) || unlit(cell)) continue;
      const up = top(cell) - feet(p); if (up <= climbNow(p) || up > range + 1e-6) continue;
      const to = { x: ax ? cell.x - ax * 0.4 : p.x, z: az ? cell.z - az * 0.4 : p.z, y: top(cell) };
      if (!touching(to.x, to.z, r).every((c) => !solid(c) && !unlit(c) && top(c) <= to.y + M.world.climb)) continue;
      p.grab = { from: { x: p.x, z: p.z, y: feet(p) }, to, t: 0 }; p.swim = false; emit("grab", { x: to.x, z: to.z }); return;
    }
  }
  function pullUp(p, dt) {
    const { from, to } = p.grab, k = (p.grab.t = Math.min(1, p.grab.t + dt / J.grab_time)), y = from.y + (to.y - from.y) * Math.min(1, k * 1.5);
    p.x = from.x + (to.x - from.x) * k * k; p.z = from.z + (to.z - from.z) * k * k; p.ground = top(cellAt(p.x, p.z)); p.lift = Math.max(0, y - p.ground);
    if (k === 1) { p.grab = null; if (p.lift < 1e-6) Object.assign(p, LANDED(), { asked: p.asked }); else p.vy = 0; } // if the ledge went away meanwhile, you fall
  }
  // ----- moves: a dash, a leap at someone, being rooted, and breathing underwater -----

  const grounded = (p) => !p.air && !p.swim;
  const inSand = (p) => grounded(p) && cellAt(p.x, p.z).hazard === "quicksand";
  function sink(p, dt) { // it takes you down a little at a time, and lets go the moment you're on firm ground or sliding over it
    if (p.dash || (grounded(p) && !inSand(p))) p.sunk = 0;
    if (p.lost || p.dash || !inSand(p)) return;
    if (!p.sunk) emit("sinking", { x: p.x, z: p.z });
    if ((p.sunk += dt / M.world.quicksand.time) >= 1) { p.lost = M.world.lost; p.rooted = 0; emit("swallowed", { x: p.x, z: p.z }); }
  }
  function hollowed(p) { // down where there's no way up, with nothing to jump back to: you're put back, as if from a pit
    if (state.mark || p.lost || p.dash || p.leap || p.grab || !grounded(p) || cellAt(p.x, p.z).hazard !== "hollow") return;
    p.lost = M.world.lost; p.rooted = 0; emit("hollow", { x: p.x, z: p.z });
  }
  // The wind comes and goes by the clock: calm for a while, then a gust.
  const gusty = level.cells.filter((c) => c.hazard === "gust"), G = M.world.gust;
  const wind = () => { if (!gusty.length) return { blowing: false, soon: 0 }; const t = state.time % (G.calm + G.blow); return { blowing: t >= G.calm, soon: clampTo((t - G.calm + G.warn) / G.warn) }; };
  const stun = (e, t) => { if (level.pitcher && !["recover","stagger"].includes(e.phase)) return; wake(e); e.t = Math.max(t, e.phase === "stagger" ? e.t : 0); e.phase = "stagger"; };
  function dashAlong(p, d, along, r) { // graze a wall and you slide on at full speed. Straight into one stops you
    const x = p.x, z = p.z; if (slide(p, d.x * along, d.z * along, r, d.wet ? climbNow(p) : M.world.climb)) return;
    const movedX = Math.abs(p.x - x) > 1e-6, axis = movedX ? "x" : "z", other = movedX ? "z" : "x";
    if ((movedX || Math.abs(p.z - z) > 1e-6) && Math.abs(d[axis]) >= 0.35) { d[axis] = Math.sign(d[axis]); d[other] = 0; } else if (!d.up) { p.x = x; p.z = z; settle(p); }
  }
  function dashOn(p, dt) {
    const d = p.dash, spec = M.powers[d.wet ? "stream" : "dash"], r = M.player.radius, along = spec.speed * dt * (d.up ? 0.6 : 1);
    const x = p.x, z = p.z; dashAlong(p, d, along, r);
    p.moving = true; p.vy = 0; d.t -= dt;
    if (d.wet) {
      if (!cellAt(p.x, p.z).wet) { p.dash = null; return; }
      if (dragged(p)) d.up = false;
      const skin = level.water - W.deep, y = feet(p) + (dragged(p) ? -W.undertow * dt : d.up ? spec.speed * 0.8 * dt : 0);
      if (d.up && y >= skin) { Object.assign(p, { dash: null, lift: skin - p.ground, air: true, swim: false, leaping: true, boost: true, vy: Math.sqrt(2 * J.rise_gravity * spec.leap), away: Infinity }); emit("splash", { x: p.x, z: p.z }); return; } // straight up and out
      p.lift = Math.max(0, Math.min(skin, y) - p.ground); p.air = p.lift > 0; p.swim = true;
    } else for (const e of state.enemies) if (e.alive && !d.hit.includes(e) && gap2(e, p) < enemyStats.radius + r + 0.15 && Math.abs(feet(p) - e.ground) < enemyStats.height) { d.hit.push(e); strike(e, spec.damage); if (e.alive) stun(e, spec.stun); }
    if (d.t <= 0 || (!d.up && p.x === x && p.z === z)) { p.dash = null; if (p.air) p.away = Infinity; } // no jumping off thin air afterwards
  }
  function leapOn(p, dt) {
    if (p.leap.hook) return swingOn(p, dt);
    const l = p.leap, k = (l.t = Math.min(1, l.t + dt / l.time)), y = l.from.y + (l.to.y - l.from.y) * k + 4 * M.powers.burst.arc * k * (1 - k);
    p.x = l.from.x + (l.to.x - l.from.x) * k; p.z = l.from.z + (l.to.z - l.from.z) * k; p.ground = top(cellAt(p.x, p.z)); p.lift = Math.max(0, y - p.ground); p.air = true; p.vy = 0;
    if (k < 1) return;
    p.leap = null; p.away = Infinity; emit("slam", { x: p.x, z: p.z });
    for (const e of state.enemies) if (e.alive && gap2(e, p) < 1.3) { strike(e, M.powers.burst.damage); if (e.alive) stun(e, M.powers.burst.stun); }
  }
  // Somewhere beside them that you can land, with nothing solid on the way.
  function landingBy(e) {
    const p = state.player, clearSky = (c) => c.roof === Infinity && !unlit(c), d = gap2(e, p), k = Math.max(0, d - 0.75) / (d || 1), to = { x: p.x + (e.x - p.x) * k, z: p.z + (e.z - p.z) * k }, cell = cellAt(to.x, to.z), r = M.player.radius, peak = Math.max(feet(p), top(cell)) + M.powers.burst.arc * 0.6;
    if (hole(cell) || !clearSky(cellAt(p.x, p.z)) || !touching(to.x, to.z, r).every((c) => !c || clearSky(c)) || !touching(to.x, to.z, r).every((c) => !solid(c) && top(c) <= top(cell) + M.world.climb)) return null;
    for (let s = 0; s < d * k; s += 0.1) { const c = cellAt(p.x + ((e.x - p.x) / d) * s, p.z + ((e.z - p.z) / d) * s); if (!clearSky(c) || (c.kind !== "gap" && (solid(c) || top(c) > peak))) return null; }
    return { ...to, y: top(cell) };
  }
  const darkNow = () => level.dark && !state.stats.used.includes("bubble"); // before your first breath: it's dark and your heart is loud, but nothing can happen to you
  function breathe(p, dt) {
    if (p.bubble && ((p.bubble = Math.max(0, p.bubble - dt)) === 0 || grounded(p))) { p.bubble = 0; emit("pop", { x: p.x, z: p.z }); }
    p.drift = Math.max(0, p.drift - dt);
    const under = state.unlocked.includes("bubble") && p.swim && !p.bubble && feet(p) < level.water - W.deep - 0.35, had = p.breath;
    p.breath = Math.max(0, Math.min(1, p.breath + (under ? -dt / W.breath : dt / 0.8))); // running out never hurts. It only slows you down
    if (had > 0 && p.breath === 0) emit("gasp", { x: p.x, z: p.z });
    if (darkNow() && (p.beat -= dt) <= 0) { p.beat = 1.05; emit("heartbeat"); }
    else if (under && p.breath < 0.45 && (p.beat -= dt) <= 0) { p.beat = 0.45 + p.breath; emit("heartbeat"); }
  }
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
    const land = at && landingBy(at); if (own.roof < Infinity) return no("roof"); return land ? here("pounce", { cells: [cellAt(land.x, land.z)], foe: at, land }) : here("burst");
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
    else if (t.does === "uncover") uncover(t.foe);
    else if (t.does === "burn") layCoal(t.at);
    else if (t.does === "drift") p.drift = spec.drift.time;
    else if (t.does === "stream") p.dash = { ...t.dir, up: p.holding, wet: true, t: spec.stream.time };
    else if (t.does === "dash") { p.dash = { ...t.dir, t: spec.dash.time, hit: [] }; clearFor(spec.dash.time + 0.1); }
    else if (t.does === "root") { stun(t.foe, spec.root.hold); t.foe.rooted = spec.root.hold; }
    else if (t.does === "anchor") p.rooted = spec.root.self;
    else if (t.does === "pounce") { p.leap = { from: { x: p.x, z: p.z, y: feet(p) }, to: t.land, t: 0, time: 0.25 + gap2(p, t.land) * 0.07 }; clearFor(p.leap.time + 0.25); }
    else if (t.does === "burst") {
      Object.assign(p, { air: true, leaping: true, boost: true, vy: Math.sqrt(2 * J.rise_gravity * spec.burst.height), away: Infinity }); clearFor(0.4);
      for (const e of state.enemies) if (e.alive && gap2(e, p) < spec.burst.shock) stun(e, spec.burst.stun);
    }
  }
  // ----- mark: leave one spot on solid ground, and jump back to it from anywhere. That uses it up -----

  function markable(c) { return !!c && !c.hazard && !c.block && (c.kind === "floor" || (c.broken && !c.wet)); } // solid ground: no bridges, blocks, water or anything that moves
  function aimMark(p, here, no) {
    if (state.mark) return here("back", { cells: [cellAt(state.mark.x, state.mark.z)], at: { ...state.mark } });
    if (!grounded(p)) return no(p.swim ? "wet" : "air");
    return markable(cellAt(p.x, p.z)) ? here("mark") : no("soft");
  }
  function jumpBack(p) {
    const { x, z } = state.mark; state.mark = null;
    Object.assign(p, { x, z, push: null }, LANDED(), { ground: top(cellAt(x, z)), firm: { x, z } }); p.safe = Math.max(p.safe, M.powers.mark.safe);
  }

  // ----- press: one very hard point. It splits a plug of solid stone, or the stone an enemy hides in -----

  const stony = (e) => level.cover && e.armoured;
  function aimPress(p, dir, d, foe, here, no) {
    const reach = M.powers.press.reach; let block = null;
    for (let s = 0.1; s <= Math.min(d, reach) + 0.3 && !block; s += 0.1) { const c = cellAt(p.x + dir.x * s, p.z + dir.z * s); if (solid(c)) block = c; }
    if (block?.kind === "plug") return here("split", { cells: clump(level, block).filter((c) => !c.broken) });
    if (level.pitcher && foe && foe.d < 1.15 && gap2(foe.e, p) <= reach + 0.6 && clearTo(foe.e)) {
      return foe.e.phase === "recover" ? here("uncover", { cells: [cellAt(foe.e.x, foe.e.z)], foe: foe.e }) : no("mask");
    }
    if (foe && foe.d < 1.15 && gap2(foe.e, p) <= reach + 0.6 && clearTo(foe.e)) return stony(foe.e) ? here("uncover", { cells: [cellAt(foe.e.x, foe.e.z)], foe: foe.e }) : no(foe.e.armoured ? "metal" : "bare");
    return no({ gate: "metal", crack: "rubble" }[block?.kind] ?? "other");
  }
  function uncover(e) { // armour or stone, it comes off the same way: staggered for a moment, with the health of a bare one
    if (level.pitcher) { stun(e, M.pitcher.jam); strike(e, M.pitcher.damage); return; }
    e.armoured = false; wake(e); e.phase = "stagger"; e.t = (level.fire ? enemyStats.fire : enemyStats).stripped; e.hp = Math.max(e.hp, healthOf(e));
  }

  // ----- burn: a heap of charcoal. In plain air a flame only makes it glow. A pocket going up beside it makes it blaze, and that burns charred timber -----

  const coalAt = (k) => ({ x: k.x, z: k.z, y: top(cellAt(k.x, k.z)) + 0.4 });
  function aimBurn(p, dir, on, d, here, no) {
    const S = M.powers.burn, to = on ?? { x: p.x + dir.x * Math.min(d, S.reach), z: p.z + dir.z * Math.min(d, S.reach) }, long = gap2(p, to) || 1e-6, spot = { x: p.x, z: p.z };
    for (let s = 0; s <= long; s += 0.05) { const x = p.x + ((to.x - p.x) / long) * s, z = p.z + ((to.z - p.z) / long) * s, c = cellAt(x, z); if (solid(c) || top(c) > feet(p) + M.powers.pocket.over) break; Object.assign(spot, { x, z }); }
    const cell = cellAt(spot.x, spot.z); if (cell.wet) return no("wet");
    return cell.kind === "pit" || cell.hazard || cell.kind === "gap" ? no("soft") : here("burn", { cells: [cell], at: spot });
  }
  function layCoal({ x, z }) { state.coals.push({ x, z, t: M.powers.burn.time, glow: 0, hot: 0, beat: 0 }); if (state.coals.length > M.powers.burn.most) emit("ash", coalAt(state.coals.shift())); }
  function feedCoals(k) { // Bubble ignites cold charcoal directly
    const S = M.powers.burn; for (const c of state.coals) if (near3(coalAt(c), k, S.feed)) { if (!c.hot) c.beat = S.beat; c.hot = S.hot; emit("kindle", coalAt(c)); }
  }
  function tendCoals(dt) {
    const S = M.powers.burn, p = state.player, back = { x: 0, z: 0 };
    if (state.coals.length) { const lit = [...flames(), ...state.coals.filter((k) => k.hot > 0).map(coalAt)]; for (const k of state.coals) { const was = k.glow > 0; k.glow = lit.some((f) => near3(f, coalAt(k), S.catch)) ? S.glow : Math.max(0, k.glow - dt); if (!was && k.glow > 0 && !k.hot) emit("glow", coalAt(k)); } }
    for (const k of [...state.coals]) {
      const at = coalAt(k); if (!k.hot) { if ((k.t -= dt) <= 0) { state.coals.splice(state.coals.indexOf(k), 1); emit("ash", at); } continue; }
      for (const c of level.cells) if (c.kind === "timber" && !c.broken && c.char === undefined && beside(k, c) < S.scorch && Math.abs(c.height + 0.7 - at.y) < 1.3) { const all = clump(level, c); for (const n of all) n.char ??= S.char + S.spread * gap2(n, c); emit("char", { cells: all.map((o) => o.i), x: c.x, z: c.z }); }
      if ((k.beat -= dt) <= 0) { k.beat = S.beat; for (const e of state.enemies) if (e.alive && !e.armoured && near3({ ...e, y: e.ground + 0.7 }, at, S.range)) strike(e, S.damage, true); }
      if (near3({ ...p, y: feet(p) + 0.7 }, at, S.keep_off)) { const d = gap2(p, k); if (d < 0.05) { back.x -= p.look.x; back.z -= p.look.z; } else { back.x += (p.x - k.x) / d; back.z += (p.z - k.z) / d; } }
      if ((k.hot = Math.max(0, k.hot - dt)) === 0) { state.coals.splice(state.coals.indexOf(k), 1); emit("ash", at); }
    }
    const n = Math.hypot(back.x, back.z); // too hot to stand by. It never hurts you, and moves you a little slower than you walk, however many there are: you can always walk, jump or use a power to get out
    if (n > 1e-3 && !p.push && !p.rooted && !p.lost && !p.grab && !p.leap && !p.dash && state.mode === "play") slide(p, (back.x / n) * S.back * pace(p) * dt, (back.z / n) * S.back * pace(p) * dt, M.player.radius, climbNow(p));
    for (const c of level.cells) if (c.char !== undefined && !c.broken && (c.char -= dt) <= 0) { c.broken = true; emit("burned", { cells: [c.i], x: c.x, z: c.z }); }
  }

  // ----- pockets of air: left hanging, they burst on a flame, smother a plant, or give a swimmer a breath -----

  function makePocket({ x, z }) {
    const p = state.player, cell = cellAt(x, z), wet = cell.wet, y = wet ? Math.min(level.water, Math.max(cell.height + 0.5, feet(p) + 0.5)) : (cell.kind === "pit" ? cell.height : top(cell)) + 0.7;
    state.pockets.push({ x, z, y, wet, age: 0, t: M.powers.pocket.time, lit: Infinity }); if (state.pockets.length > M.powers.pocket.most) fade(state.pockets.shift());
    state.cool = M.powers.pocket.cooldown;
  }
  function burning(e) { return e.alive && !e.armoured && !level.plain && !(e.chill > 0); }
  const fade = (k) => emit("fade", { x: k.x, z: k.z, y: k.y });
  const flames = () => [...level.cells.filter((c) => c.kind === "fire" && !(c.chill > 0)).map((c) => ({ x: c.x, z: c.z, y: c.height + 0.7 })), ...state.enemies.filter(burning).map((e) => ({ x: e.x, z: e.z, y: e.ground + 0.7 })), ...state.enemies.flatMap((e) => [...e.gas.filter((g) => g.burn > 0), ...(e.fire ? [e.fire] : [])]).map((f) => ({ x: f.x, z: f.z, y: f.y + 0.5 }))]; // an enemy with its armour off is burning inside, and so is any gas it has lit
  const near3 = (a, b, reach) => gap2(a, b) < reach && Math.abs(a.y - b.y) < 1.3;
  const beside = (k, c) => Math.hypot(Math.max(0, Math.abs(k.x - c.x) - 0.5), Math.max(0, Math.abs(k.z - c.z) - 0.5));
  function didUse(what) { if (!state.stats.used?.includes(what)) (state.stats.used ??= []).push(what); }
  function movePockets(dt) {
    const S = M.powers.pocket, p = state.player;
    for (const k of [...state.pockets]) {
      if (!state.pockets.includes(k)) continue;
      k.age += dt; k.t -= dt; k.lit -= dt; if (k.wet) k.y = Math.min(level.water, k.y + S.rise * dt);
      if (k.age < S.set) continue;
      if (k.lit <= 0 || [...flames(), ...state.coals.map(coalAt)].some((f) => near3(f, k, S.touch))) { flare(k); continue; }
      if (k.wet && p.swim && !p.bubble && !p.lost && near3({ ...p, y: feet(p) + 0.5 }, k, 0.8)) { state.pockets.splice(state.pockets.indexOf(k), 1); p.bubble = M.powers.bubble.time; p.breath = 1; didUse("bubble"); emit("bubble", { x: p.x, z: p.z }); continue; }
      for (const c of level.cells) if (c.kind === "vine" && !c.broken && c.wilt === undefined && beside(k, c) < 0.35 && Math.abs(c.height + 0.7 - k.y) < 1.3) { for (const n of clump(level, c)) n.wilt ??= S.wilt + S.spread * gap2(n, c); k.t = Math.max(k.t, S.wilt); emit("wilt", { cells: [c.i], x: c.x, z: c.z }); }
      if (k.t <= 0) { state.pockets.splice(state.pockets.indexOf(k), 1); fade(k); }
    }
    for (const c of level.cells) if (c.wilt !== undefined && !c.broken && (c.wilt -= dt) <= 0) { // the rest of the plant goes too, a little later the further off it is
      c.broken = true; emit("withered", { cells: [c.i], x: c.x, z: c.z });
    }
  }
  function flare(k) { // a flame or a heap of charcoal sets the pocket off
    const S = M.powers.pocket, p = state.player, body = { ...p, y: feet(p) + 0.7 }; state.pockets.splice(state.pockets.indexOf(k), 1);
    emit("flare", { x: k.x, z: k.z, y: k.y }); feedCoals(k);
    for (const o of state.pockets) if (near3(o, k, S.blast)) o.lit = Math.min(o.lit, 0.12);
    for (const e of state.enemies) { // it takes the enemy's own gas and flame with it, all in one flash
      if (e.fire && near3({ ...e.fire, y: e.fire.y + 0.5 }, k, S.blast)) putOut(e);
      if (e.gas.some((g) => near3({ ...g, y: g.y + 0.5 }, k, S.blast))) { emit("flash", { at: e.gas.map((g) => ({ x: g.x, y: g.y, z: g.z })), x: k.x, z: k.z }); e.gas = []; if (e.phase !== "stagger") stun(e, S.stun); }
    }
    for (const e of state.enemies) if (e.alive && near3({ ...e, y: e.ground + 0.7 }, k, S.blast)) { strike(e, level.fire && !e.armoured ? enemyStats.fire.pocket : S.damage, true); if (e.alive && !e.armoured) stun(e, S.stun); }
    for (const c of level.cells) if (["vine", "crack"].includes(c.kind) && !c.broken && beside(k, c) < S.blast - 0.5 && Math.abs(c.height + 0.7 - k.y) < 1.3) { const all = clump(level, c).filter((o) => !o.broken); for (const o of all) o.broken = true; emit(c.kind === "vine" ? "withered" : "breach", { cells: all.map((o) => o.i), x: c.x, z: c.z }); }
    if (near3(body, k, S.shove_range) && !p.rooted && !p.lost && !p.grab && !p.leap && !p.dash && state.mode === "play") { const d = gap2(p, k), away = d < 0.05 ? { x: -p.look.x, z: -p.look.z } : { x: (p.x - k.x) / d, z: (p.z - k.z) / d }; p.push = { x: away.x * S.shove, z: away.z * S.shove, t: 0.18 }; } // it throws you back, but never hurts you
  }
  function putBack(p) {
    Object.assign(p, p.firm, LANDED(), { ground: top(cellAt(p.firm.x, p.firm.z)), push: null, safe: 0.7 });
    emit("rescued", { x: p.x, z: p.z });
  }
  const swims = cellAt(level.start.x, level.start.z).wet, calm = (c) => c.kind !== "pit" && !c.flow && (swims || !c.wet) && !c.hazard; // where you woke in the water, it's fine to come back to water
  const spot = () => { const p = state.player; return (p.air && !(swims && p.swim)) || p.lost || !calm(cellAt(p.x, p.z)) ? { ...p.firm } : { x: p.x, z: p.z }; }; // somewhere it's fine to come back to
  // Where your landing shadow falls. Over a pit there's nothing to land on, so it sits level with the rim and says so.
  function shadow() {
    const p = state.player, cell = cellAt(p.x, p.z), over = cell.kind === "pit" ? "pit" : cell.wet && feet(p) > level.water ? "water" : "ground";
    return { x: p.x, z: p.z, over, y: { pit: cell.height, water: level.water, ground: p.ground }[over] };
  }

  const atLift = () => {
    const p = state.player;
    if (!level.building || state.mode !== "play" || !grounded(p) || p.lost || p.leap || p.dash) return null;
    return level.lifts.find(l => nearby(l.by.join(), p.x, p.z) && (!(l.forward ?? l.up) || !closed())) ?? null;
  };
  const closed = () => !!level.exitNeeds && !isMet({ until: level.exitNeeds });
  function step(dt, move = { x: 0, z: 0 }) {
    if (state.mode === "won") return;
    state.stats.time += dt;
    for (const g of level.goals) for (const until of [g.until, ...(g.past ?? []).filter((w) => w.startsWith("column:"))]) if (!(until in state.stats.marks) && isMet({ until })) state.stats.marks[until] = Math.round(state.stats.time);
    if (state.mode === "study" || state.mode === "talk") return;
    const still = !wind().blowing; state.time += dt; if (still && wind().blowing && gusty.some((c) => gap2(c, state.player) < 7)) emit("gust");
    const p = state.player;
    p.hurt = Math.max(0, p.hurt - dt); p.safe = Math.max(0, p.safe - dt); p.cast = Math.max(0, p.cast - dt); state.cool = Math.max(0, state.cool - dt); state.swung = Math.max(0, state.swung - dt);
    if (state.mode === "dead") { if (!p.lost) rise(p, dt, false); state.dead -= dt; if (state.dead <= 0) respawn(); return; }

    const n = Math.hypot(move.x, move.z), r = M.player.radius;
    p.moving = false; settle(p); if (!p.air && !p.lost && cellAt(p.x, p.z).wet && feet(p) <= level.water - W.deep + 1e-6) p.swim = true; listenForJump(p, dt, move); breathe(p, dt); sink(p, dt); hollowed(p);
    if (p.lost > 0) { if ((p.lost -= dt) <= 0) { p.lost = 0; putBack(p); } }
    else if (p.grab) pullUp(p, dt);
    else walk();
    function walk() {
      if (p.leap) return leapOn(p, dt);
      if (p.dash) return dashOn(p, dt);
      if (p.rooted) { // holding on. Jump, or root again, to let go
        p.rooted = Math.max(0, p.rooted - dt); if (p.asked === 0) { p.rooted = 0; p.asked = Infinity; }
        if (!p.rooted) emit("loose", { x: p.x, z: p.z });
        clear(p, r, climbNow(p), Infinity, 4 * dt); return;
      }
      const blown = wind().blowing && cellAt(p.x, p.z).hazard === "gust"; if (blown) slide(p, level.wind[0] * G.speed * dt, level.wind[1] * G.speed * dt, r, climbNow(p)); if (blown && !p.blown) emit("blown", { x: p.x, z: p.z }); p.blown = blown;
      const grip = held(p); if (grip !== p.caught) { p.caught = grip; if (grip) emit(grip, { x: p.x, z: p.z }); }
      if (grip === "stale") { // back the way you came
        const d = gap2(p, p.firm) || 1, by = Math.min(d, W.turned * dt); slide(p, ((p.firm.x - p.x) / d) * by, ((p.firm.z - p.z) / d) * by, r, climbNow(p)); p.moving = true; clear(p, r, climbNow(p), Infinity, 4 * dt); return rise(p, dt, true);
      }
      if (grip === "current") slide(p, level.pull[0] * W.current * dt, level.pull[1] * W.current * dt, r, climbNow(p));
      if (!p.push) jump(p);
      if (p.push) {
        slide(p, p.push.x * dt, p.push.z * dt, r, climbNow(p));
        if ((p.push.t -= dt) <= 0) p.push = null;
      } else if (n > 0) {
        const dir = { x: move.x / n, z: move.z / n };
        if (!p.cast) face(dir);
        const before = { x: p.x, z: p.z };
        const stride = pace(p) * dt, free = slide(p, dir.x * stride, dir.z * stride, r, climbNow(p));
        if (gap2(before, p) < stride * 0.1 && (!move.x || !move.z)) roundCorner(p, dir.x * stride, dir.z * stride, r, climbNow(p));
        p.moving = gap2(before, p) > 1e-5;
        if (!free) { reachUp(p, dir); grope(p, dir); feelHeat(p, dir); }
      }
      if (p.grab) return;
      clear(p, r, climbNow(p), Infinity, 4 * dt);
      rise(p, dt, !!move.jump);
      if (!p.air && !p.lost) {
        state.highest = Math.max(state.highest, Math.floor(p.ground));
        if (touching(p.x, p.z, r).every((c) => c && !hole(c) && !solid(c) && !c.hazard && Math.abs(top(c) - p.ground) <= M.world.climb)) p.firm = { x: p.x, z: p.z };
      } else if (swims && p.swim && !cellAt(p.x, p.z).flow && touching(p.x, p.z, r).every((c) => c && !solid(c))) p.firm = { x: p.x, z: p.z };
      if (!p.air || p.swim) state.furthest = Math.max(state.furthest, Math.floor(p.x));
    }
    state.near = level.studies.filter((s) => !s.cell.broken && canStudy(s)).map((s) => ({ s, d: gap2(s, p) })).filter((o) => o.d <= M.study_reach).sort((a, b) => a.d - b.d)[0]?.s ?? null;
    for (const e of state.enemies) if (e.alive) moveEnemy(e, dt);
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

  // ----- the enemy -----

  function nextCell(e, to) { // breadth-first from the target outwards, so the answer is the next cell to walk to
    const goal = cellAt(to.x, to.z), from = cellAt(e.x, e.z), came = new Map([[goal.i, null]]), todo = [goal];
    for (const cell of todo) {
      if (cell === from) return came.get(cell.i) ?? goal;
      for (const n of around(level, cell)) if (!came.has(n.i) && !solid(n) && !hole(n) && Math.abs(top(cell) - top(n)) <= enemyStats.climb + 1e-6) { came.set(n.i, cell); todo.push(n); }
    }
    return null;
  }
  // A rail dive has a fixed line. The bird's landing wakes the spare gear
  // even if the player stepped aside. The live circuit can interrupt a pass.
  function dive(e, dt) {
    const lane = level.wing, spec = M.sparkwing, p = state.player;
    e.t -= dt; e.flash = Math.max(0,e.flash-dt); e.rooted = Math.max(0,e.rooted-dt);
    const close = Math.abs(p.z - lane.row) <= spec.wake && p.x >= lane.from - spec.wake && p.x <= lane.to + spec.wake;
    if (e.phase === "sleep" && !close) return;
    if (e.phase === "charge") {
      const end = e.dir.x > 0 ? lane.to : lane.from;
      e.x += e.dir.x * Math.min(Math.abs(end-e.x),spec.speed*dt);
      if (!e.hit && gap2(e,p) < spec.radius && feet(p) - e.ground < spec.height) {
        e.hit = true;
        if (p.rooted) { p.rooted = 0; stun(e,spec.fold); emit("brace",{ x:e.x,z:e.z }); return; }
        hurt(e.dir,"spark");
      }
      if (e.x === end) {
        e.phase = "recover"; e.t = spec.fold;
        const [x,z] = lane.gear; startMotor(cellAt(x+.5,z+.5));
        emit("landed", { x:e.x, z:e.z });
      }
      return;
    }
    if (e.phase === "windup") {
      if (e.t <= 0) { e.phase = "charge"; e.hit = false; emit("railDive",{x:e.x,z:e.z}); }
      return;
    }
    if (e.t > 0) return;
    if (!close) { e.phase = "sleep"; return; }
    e.dir = { x: e.x > (lane.from+lane.to)/2 ? -1 : 1, z:0 }; e.flip = e.dir.x < 0;
    e.phase = "windup"; e.t = spec.warning; emit("wings",{x:e.x,z:e.z});
  }
  // Track until the click. Once thrown, the ember cannot steer or hit twice.
  function pitch(e, dt) {
    const p = state.player, spec = M.pitcher, pace = enemyStats === M.enemy ? spec : spec.light;
    e.t -= dt; e.flash = Math.max(0, e.flash - dt); e.rooted = Math.max(0, e.rooted - dt);
    if (e.phase === "flight") {
      if (e.t > 0) return;
      const hit = e.target;
      emit("impact", hit);
      for (const c of state.coals) if (!c.hot && near3(coalAt(c), hit, M.powers.burn.catch)) {
        c.glow = M.powers.burn.glow; emit("glow", coalAt(c));
      }
      if (gap2(p, hit) < spec.radius + M.player.radius && Math.abs(feet(p) - hit.y) <= spec.radius) hurt(e.dir, "heat");
      e.phase = "recover"; e.t = pace.recover; e.target = null;
      return;
    }
    if (["recover","stagger"].includes(e.phase) && e.t > 0) return;
    if (p.lost || !within(level.pitcher.zone.join(), p.x, p.z) || !clearTo(e)) {
      e.phase = "sleep"; e.target = null; return;
    }
    if (e.phase !== "track") {
      if (e.phase === "sleep") wake(e);
      e.phase = "track"; e.t = pace.track;
    }
    e.target = { x: p.x, z: p.z, y: top(cellAt(p.x,p.z)) };
    const d = gap2(p, e) || 1;
    e.dir = { x: (p.x - e.x) / d, z: (p.z - e.z) / d };
    if (e.t > 0) return;
    e.phase = "flight"; e.t = e.duration = pace.flight;
    emit("lock", e.target);
  }
  function moveEnemy(e, dt) {
    if (level.pitcher) return pitch(e, dt);
    if (level.wing) return dive(e,dt);
    const p = state.player, d = gap2(e, p), E = enemyStats;
    const go = (phase, t) => { e.phase = phase; e.t = t; }, stride = (v, speed) => slide(e, v.x * speed * dt, v.z * speed * dt, E.radius, E.climb, E.climb);
    const toPlayer = () => ({ x: (p.x - e.x) / (d || 1), z: (p.z - e.z) / (d || 1) });
    const walk = (goal) => { // in the same cell, or with no way there, it heads straight for the spot
      const next = nextCell(e, goal), to = next && next !== cellAt(e.x, e.z) ? next : goal, x = to.x - e.x, z = to.z - e.z, l = Math.hypot(x, z) || 1;
      e.dir = { x: x / l, z: z / l }; stride(e.dir, E.chase_speed);
    };
    e.t -= dt; e.rooted = e.phase === "stagger" ? Math.max(0, e.rooted - dt) : 0; e.flash = Math.max(0, e.flash - dt); clear(e, E.radius, E.climb, E.climb, 4 * dt);
    if (Math.abs(e.dir.x) > 0.15) e.flip = e.dir.x < 0;
    if (e.gas.length || e.fire) tendFire(e, dt, E.fire);
    if (e.phase === "sleep") { if (d < E.wake_distance) wake(e); }
    else if (e.phase === "return") { // you got away: it walks home and goes back to sleep
      if (d < E.wake_distance && gap2(p, e.home) < E.give_up) return go("chase", 0);
      if (gap2(e, e.home) < 0.2) { go("sleep", 0); e.flip = true; } else walk(e.home);
    } else if (e.phase === "chase") {
      if (gap2(p, e.home) > E.give_up) return go("return", 0);
      if (level.fire && burning(e) && d < E.fire.range && laneTo(e, p) && laneFor(e, E.fire, toPlayer()).length) { // with no room to breathe, it charges
        if ((e.press -= dt) <= 0) return breatheOut(e, E.fire);
        if (d > E.fire.close) return walk(p);
        e.dir = toPlayer(); e.press = Math.min(e.press, E.fire.linger); return; // right in front of you, getting its breath back: your turn
      }
      if (d < E.charge_distance) { e.dir = toPlayer(); go("windup", E.windup); emit("windup", { x: e.x, z: e.z }); return; }
      walk(p);
    } else if (e.phase === "windup") {
      if (e.t > E.commit) e.dir = toPlayer(); // after this it has picked its line, so stepping aside works
      if (e.t <= 0) { go("charge", E.charge_time); emit("charge", { x: e.x, z: e.z }); }
    } else if (e.phase === "charge") {
      const moved = stride(e.dir, E.charge_speed);
      if (gap2(e, p) < E.radius + M.player.radius + 0.12 && feet(p) - e.ground < E.height && p.rooted) { p.rooted = 0; go("stagger", E.crash); emit("brace", { x: (e.x + p.x) / 2, z: (e.z + p.z) / 2 }); } // you were holding on, so it comes off worse
      else if (gap2(e, p) < E.radius + M.player.radius + 0.12 && feet(p) - e.ground < E.height) { hurt(e.dir, burning(e) ? "heat" : null); go("recover", E.recover); }
      else if (!moved) { // it ran into something. A block takes the blow and is gone.
        const ahead = around(level, cellAt(e.x, e.z)).find((c) => c.block && over({ x: e.x + e.dir.x * 0.25, z: e.z + e.dir.z * 0.25 }, c, E.radius));
        if (ahead) lower(ahead);
        go("stagger", ahead ? E.crash : E.recover); emit(ahead ? "crash" : "thud", { x: e.x, z: e.z });
      } else if (e.t <= 0) go("recover", E.recover);
    } else if (e.phase === "swell") { // the gas keeps to the line it started on. You can see it, and it does nothing until it's lit
      const lane = laneFor(e, E.fire, e.dir); while (e.gas.length < lane.length && e.gas.length < E.fire.puffs * (1 - e.t / E.fire.swell) * 1.4) e.gas.push({ ...lane[e.gas.length], age: 0, burn: null });
      if (e.t <= 0 && !e.gas.length) go("recover", E.fire.recover); // something is blocking its mouth
      else if (e.t <= 0) { go("spark", E.fire.spark); emit("spark", { x: e.x, z: e.z, dir: e.dir }); }
    } else if (e.phase === "spark") { if (e.t <= 0) { go("ignite", e.gas.length * E.fire.catch + E.fire.burn); emit("ignite", { x: e.x, z: e.z }); } }
    else if (e.phase === "ignite") {
      const waiting = e.gas.filter((g) => g.burn === null); if (waiting.length && e.t <= E.fire.burn + (waiting.length - 1) * E.fire.catch) waiting[0].burn = E.fire.burn; // from its mouth outwards
      if (e.gas.length) { e.end = e.gas.at(-1); return; } if (e.burnt) return go("recover", E.fire.recover); // one breath costs you one heart at most
      const end = e.end; e.fire = { x: end.x, z: end.z, y: end.y, dir: { ...e.dir }, wait: E.fire.gather, t: E.fire.steer, tail: [], under: false }; go("steer", 0); emit("steer", { x: end.x, z: end.z });
    } else if (e.phase === "steer") { if (d > 0.01) e.dir = toPlayer(); if (!e.fire) go("recover", E.fire.recover); } // out of breath, and easy to hit
    else if (e.t <= 0) go("chase", 0); // wake, recover and stagger all end in a chase
  }
  // ----- fire, for an enemy with its armour off, in a level with enemy_fire. The gas is its own fuel, and the flame lasts only while it keeps breathing out -----

  const passes = (e, x, z) => !inWay(e, cellAt(x, z), enemyStats.climb, enemyStats.climb); // gas and flame stop at whatever would stop an enemy: walls, gaps, ledges and raised blocks
  function laneTo(e, to) { const d = gap2(e, to); for (let s = 0.1; s < d + 0.1; s += 0.1) { const k = Math.min(1, s / (d || 1)); if (!passes(e, e.x + (to.x - e.x) * k, e.z + (to.z - e.z) * k)) return false; } return true; } // with something in the way, even a block you're standing on, it charges instead and smashes the block
  function laneFor(e, F, dir) {
    const out = [];
    for (let s = 0.1; out.length < F.puffs; s += 0.1) { const x = e.x + dir.x * s, z = e.z + dir.z * s; if (!passes(e, x, z)) break; if (s >= F.first + out.length * F.spacing - 1e-6) out.push({ x, z, y: top(cellAt(x, z)) }); }
    return out;
  }
  function breatheOut(e, F) { // the first rush of gas shoves you back, and never hurts. It gives you room to see what's coming
    const p = state.player, d = gap2(e, p); e.dir = d > 0.01 ? { x: (p.x - e.x) / d, z: (p.z - e.z) / d } : e.dir;
    e.phase = "swell"; e.t = F.swell; e.burnt = false; e.press = F.press; e.gas = []; emit("swell", { x: e.x, z: e.z, dir: e.dir });
    if (d < F.near && !p.rooted && !p.lost && !p.grab && !p.leap && !p.dash) p.push = { x: e.dir.x * F.shove, z: e.dir.z * F.shove, t: 0.2 };
  }
  const touches = (f, reach) => gap2(f, state.player) < reach + M.player.radius && feet(state.player) - f.y > -T, above = (f, F) => feet(state.player) - f.y >= F.flame_height;
  function putOut(e) { emit("flame_out", { x: e.fire.x, z: e.fire.z, y: e.fire.y }); e.fire = null; }
  function tendFire(e, dt, F) {
    const p = state.player, f = e.fire;
    for (const g of e.gas) { g.age += dt; if (g.burn > 0) { g.burn = Math.max(0, g.burn - dt); if (touches(g, F.spread) && !above(g, F) && hurt(e.dir, "heat")) e.burnt = true; } }
    e.gas = e.gas.filter((g) => g.burn !== 0 && (g.burn > 0 || ["swell", "spark", "ignite"].includes(e.phase))); // stop it early and the gas drifts away unlit
    if (!f) return;
    if (e.phase !== "steer") return putOut(e); // hit it and the gas stops, so the flame has nothing left to burn
    if (f.wait > 0) { f.wait -= dt; return; } // it draws the flame together first, which is your moment to move
    if ((f.t -= dt) <= 0) return putOut(e);
    const want = Math.atan2(p.z - f.z, p.x - f.x), was = Math.atan2(f.dir.z, f.dir.x), off = Math.atan2(Math.sin(want - was), Math.cos(want - was)), to = f.under ? was : was + Math.max(-F.turn * dt, Math.min(F.turn * dt, off)); // it turns wide, so stepping aside works
    f.dir = { x: Math.cos(to), z: Math.sin(to) }; const x = f.x + f.dir.x * F.flame_speed * dt, z = f.z + f.dir.z * F.flame_speed * dt;
    if (inWay({ ground: f.y }, cellAt(x, z), enemyStats.climb, enemyStats.climb)) return putOut(e);
    if (!f.tail.length || gap2(f.tail[0], f) > 0.3) { f.tail.unshift({ x: f.x, z: f.z }); f.tail.length = Math.min(f.tail.length, 5); }
    f.x = x; f.z = z; f.y = top(cellAt(x, z));
    f.under = touches(f, F.flame_radius) && (f.under || above(f, F)); // jump as it reaches you and it runs on straight underneath, whichever way you were going
    if (touches(f, F.flame_radius) && !f.under && hurt(f.dir, "heat")) putOut(e);
  }
  function wake(e) { if (e.phase === "sleep") { e.phase = "wake"; e.t = 0.7; emit("wake", { x: e.x, z: e.z }); } }
  function hurt(dir, element) { // says whether it landed
    const p = state.player;
    if (p.hurt > 0 || p.safe > 0 || p.lost || state.mode !== "play") return false;
    p.hearts -= 1; p.hurt = M.player.hurt_pause;
    p.push = { x: dir.x * 6, z: dir.z * 6, t: 0.18 }; p.grab = null;
    if (p.rooted) { p.rooted = 0; emit("loose", { x: p.x, z: p.z }); } // Root holds you against a charge, but fire burns you loose
    emit("hurt", { x: p.x, z: p.z });
    if (p.hearts > 0) takeIn(element);
    if (p.hearts <= 0) { state.mode = "dead"; state.dead = 1.5; state.stats.falls += 1; emit("fell", { x: p.x, z: p.z }); }
    return true;
  }
  function respawn() {
    Object.assign(state.player, state.checkpoint, { hearts: M.player.hearts, hurt: 1.5, push: null, cast: 0, bubble: 0, breath: 1, ...LANDED(), firm: { ...state.checkpoint }, glow: null }); state.live = [];
    state.player.ground = top(cellAt(state.player.x, state.player.z));
    state.enemies = state.enemies.map((e) => (e.alive ? newEnemy(e.home) : e));
    seeAround(); state.link = null;
    state.mode = "play"; emit("respawn", { x: state.player.x, z: state.player.z });
  }
  function strike(e, amount, plain = false) { // the sword, a block or a move hits an enemy. plain: it isn't your own blow (a pocket, a splash, a blaze, a tank), so nothing you took in goes along with it
    const at = { x: e.x, z: e.z }, glow = plain ? null : state.player.glow; if (glow) zap(e, glow.element, M.powers.afterglow);
    if (!e.alive) return;
    wake(e);
    if (level.pitcher && !["recover","stagger"].includes(e.phase)) { emit("clang", at); return; }
    if (e.armoured || (level.wing && !plain && !glow && ["windup","charge"].includes(e.phase))) { emit("clang", at); return; }
    e.hp -= amount; e.flash = 0.2; emit("hit", at);
    const fiery = level.fire; // with fire to show, the sword only makes it flinch in the middle of steering. Powers that stun or hold it still stop it at any time
    if (fiery ? e.phase === "steer" : e.phase === "chase" || e.phase === "wake") { e.phase = "stagger"; e.t = enemyStats.stagger; } // it can't be stopped mid-attack
    if (e.hp <= 0) { if (e.fire) putOut(e); e.gas = []; e.alive = false; emit("enemy_down", at); }
  }

  // ----- sparks and heat: metal that's live, and what you take in -----

  // An element reaches an enemy. A spark runs right through armour, so it stuns without doing harm. Heat only gets to a bare one.
  function zap(e, element, { damage, stun: held }) {
    const spark = element === "spark"; wake(e); emit("shock", { x: e.x, z: e.z, element });
    if (!e.armoured) strike(e, damage, true); if (e.alive && spark) stun(e, held);
  }
  // Afterglow: whatever just touched you, or your sword, goes along with your blows for a few seconds.
  function takeIn(element) {
    if (!element || !state.unlocked.includes("afterglow") || state.mode !== "play") return false;
    const p = state.player; p.glow = { element, t: M.powers.afterglow.time }; didUse("afterglow"); emit("afterglow", { x: p.x, z: p.z, element }); return true;
  }
  function fadeGlow(dt) { const p = state.player; if (p.glow && (p.glow.t -= dt) <= 0) { p.glow = null; emit("faded", { x: p.x, z: p.z }); } }
  // Metal stays live for a moment. Whoever is on it, or steps on, feels it once. You too.
  function runLive(dt) {
    const p = state.player, on = (l, body) => l.cells.includes(cellAt(body.x, body.z)) && feet(body) - top(cellAt(body.x, body.z)) < 0.05;
    for (const l of state.live) {
      l.t -= dt;
      for (const e of state.enemies) if (e.alive && !l.hit.includes(e) && on(l, e)) { l.hit.push(e); zap(e, l.element, M.powers.conduct); if (e.armoured) emit("clang", { x: e.x, z: e.z }); }
      if (!l.hit.includes(p) && !p.leap && !p.dash && on(l, p)) { l.hit.push(p); hurt({ x: -p.look.x, z: -p.look.z }, l.element); }
    }
    state.live = state.live.filter((l) => l.t > 0);
  }
  function startMotor(motor) {
    const all = clump(level, motor), doors = doorsOf(level, motor); if (motor.broken) return; for (const c of [...all, ...doors]) c.broken = true; // broken: done with, the same as an open gate
    emit("started", { cells: [...all, ...doors].map((c) => c.i), x: motor.x, z: motor.z });
  }
  const sourceInReach = () => Object.keys(GIVES).flatMap((k) => thingsInReach(k)).sort((a, b) => gap2(nearest(a), state.player) - gap2(nearest(b), state.player)), motorInReach = () => (state.player.glow?.element === "spark" ? thingsInReach("motor")[0] : undefined);
  function swingThrough(dir) { // the sword passes through a spark or a flame, or brings one to a motor
    const source = sourceInReach().find((c) => infront(nearest(c), dir, 0.3)), motor = motorInReach();
    if (source) takeIn(GIVES[source.kind]); else if (motor && infront(nearest(motor), dir, 0.3)) startMotor(motor);
  }
  const swingCharged = () => { const c = motorInReach() ?? (state.unlocked.includes("afterglow") && !state.player.glow ? sourceInReach()[0] : null); return c && nearest(c); }; // what a thumb would want to swing at
  function swingOn(p, dt) {
    const l = p.leap, k = (l.t = Math.min(1, l.t + dt / l.time)), s = easeOf(k);
    p.x = l.from.x + (l.to.x - l.from.x) * s; p.z = l.from.z + (l.to.z - l.from.z) * s; p.ground = top(cellAt(p.x, p.z)); p.lift = Math.max(0, swingHeight(M.powers.wire, l.from.y, l.to.y, l.lift, k) - p.ground); p.air = true; p.vy = 0;
    if (k === 1) { p.leap = null; p.away = Infinity; }
  }
  const canSee = (cell) => { const p = state.player, d = gap2(cell, p); for (let s = 0.1; s < d; s += 0.1) { const c = cellAt(p.x + ((cell.x - p.x) / d) * s, p.z + ((cell.z - p.z) / d) * s); if (!c || ["wall", "shutter", "gate", "crack", "door", "motor"].includes(c.kind) && !c.broken) return false; } return true; };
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
    if (foe && foe.d < 1.15 && foe.e.armoured && !stony(foe.e)) return { ok: true, does: "strip", cells: [cellAt(foe.e.x, foe.e.z)], foe: foe.e, dir };
    const gate = along((c) => c.kind === "gate" && !c.broken);
    if (gate) return { ok: true, does: "gate", cells: [gate], dir };
    const lesson = along((c) => c.kind === "study" && !c.broken), worn = lesson && level.studies.find((s) => s.cell === lesson).layer.power === "break";
    if (worn) return { ok: true, does: "crumble", cells: [lesson], dir }; // the thing that taught you how it fails can fail too
    if (cell?.block) return { ok: true, does: "lower", cells: [cell], dir };
    return none(foe && foe.d < 1.15 ? (stony(foe.e) ? "stone" : "bare") : lesson ? "object" : "other");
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

  const STOPS = new Set(["wall", "shutter", "gate", "study", "vine", "crack", "plug", "timber", "brittle", "scald", "frozen", "door", "coil", "motor"]); // what a blade can't pass through. Water and gaps are open air
  const clearTo = (to, but) => { const p = state.player, d = gap2(p, to); for (let s = 0.1; s < d; s += 0.1) { const c = cellAt(p.x + ((to.x - p.x) / d) * s, p.z + ((to.z - p.z) / d) * s); if (!c || (c !== but && ((STOPS.has(c.kind) && !c.broken) || top(c) - feet(p) > M.sword.height))) return false; } return true; };
  const nearest = (c) => { const p = state.player; return { x: Math.min(c.x + 0.5, Math.max(c.x - 0.5, p.x)), z: Math.min(c.z + 0.5, Math.max(c.z - 0.5, p.z)) }; }; // the closest point of a cell
  const besideWeeds = (c) => c.wet && state.player.swim; // weeds under water reach all the way up
  const levelWith = (y) => Math.abs(y - feet(state.player)) < M.sword.height;
  const foesInReach = (more = 0) => state.enemies.filter((e) => e.alive && gap2(e, state.player) <= M.sword.reach + enemyStats.radius + more && levelWith(e.ground) && clearTo(e));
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
    else if (t.does === "strip") uncover(t.foe);
    else if (t.does === "gate") openGate(t.cells[0]);
    else if (t.does === "crumble") t.cells[0].broken = true;
    emit(t.does, { power, why: t.why, cells: t.cells.map((c) => c.i), x: t.at?.x ?? t.foe?.x ?? t.cells[0]?.x ?? p.x, z: t.at?.z ?? t.foe?.z ?? t.cells[0]?.z ?? p.z, dir: t.dir });
    return t;
  }
  function lower(cell) { cell.block = false; state.blocks = state.blocks.filter((i) => i !== cell.i); emit("lowered", { cells: [cell.i], x: cell.x, z: cell.z }); }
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
  // The best place for charcoal by hand: at an enemy that's after you, or beside the timber it could burn.
  function coalSpot(near) {
    const p = state.player; if (near && !level.pitcher && !["sleep", "return"].includes(near.phase)) return near;
    return level.cells.filter((c) => markable(c) && gap2(c, p) <= M.powers.burn.reach && level.cells.some((o) => o.kind === "timber" && !o.broken && o.char === undefined && beside(c, o) < 0.6) && lobs({ ...p, height: feet(p) }, c, level, M.powers.burn.reach / EASY, M.powers.pocket.over) && !state.coals.some((k) => gap2(k, c) < 0.6)).sort((a, b) => gap2(a, p) - gap2(b, p))[0];
  }
  // For a thumb or the F key: use a power on whatever it makes most sense to use it on.
  function autoAim(power) {
    if (CHARGED.has(power)) return autoCharged(power);
    const p = state.player, spot = goalNow()?.mark && level.cells[goalNow().mark[1] * level.cols + goalNow().mark[0]];
    const reach = (at) => gap2(at, p) <= M.powers[power].reach + 0.6;
    const near = state.enemies.filter((e) => e.alive && !hiding(e) && (e.phase !== "sleep" || state.unlocked.includes(level.wakesOn)) && reach(e)).sort((a, b) => gap2(a, p) - gap2(b, p))[0];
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

  // ----- talking: one line at a time, and some lines ask you to pick an answer. Each scene plays once -----

  function lineNow() {
    const line = state.talk?.scene.lines[state.talk.line] ?? null;
    const change = line?.variants?.find(v => state.seen.includes(v.seen));
    return change ? { ...line, text: change.text } : line;
  }
  function talkOn(pick = null) {
    const line = lineNow(); if (!line || (line.choices ? !Number.isInteger(pick) || !line.choices[pick] : pick !== null)) return false;
    if (pick !== null) { state.talk.picked.push(pick); if (state.talk.scene.counts) count(pick); }
    state.talk.line += 1; if (!lineNow()) endTalk(); else { emit("line"); if (lineNow().cue) emit("cue", { name: lineNow().cue }); }
    return true;
  }
  // Nobody is told, but these answers choose your people: most of one kind wins, and the last breaks a tie. This has nothing to do with the quizzes.
  function count(pick) {
    const { peoples, questions } = level.choosing; state.picks.push(pick); if (state.picks.length < questions) return;
    const votes = peoples.map((_, i) => state.picks.filter((k) => k === i).length), most = Math.max(...votes); state.people = peoples[votes.filter((v) => v === most).length > 1 ? state.picks.at(-1) : votes.indexOf(most)].id;
  }
  const last = level.scenes.find((s) => s.finale), READ = last && `${last.id}.read`, storyEnds = () => !!last && state.mode === "play" && state.seen.includes(last.id) && !state.seen.includes(READ), storyRead = () => { if (storyEnds()) state.seen.push(READ); }; // the closing panel
  const skipTalk = () => (state.talk?.scene.skip ? (endTalk(), true) : false);
  function releaseShutters() {
    for (const cell of level.cells) if (cell.latch) cell.broken = state.seen.includes(cell.latch);
  }
  releaseShutters();
  function endTalk() { const { scene, picked } = state.talk; for (const id of [scene.id, ...(scene.also ?? [])]) if (!state.seen.includes(id)) state.seen.push(id); releaseShutters(); state.talk = null; state.mode = "play"; state.cool = state.swung = 0.25; state.player.safe = 0.7; emit("talked", { scene: scene.id, picked }); }

  // ----- study and quiz -----

  function canStudy(s) {
    const p = state.player;
    return !s.marked || (state.mark && grounded(p) && !p.lost && cellAt(p.x,p.z).hazard === "hollow"
      && Math.abs(feet(p)-s.cell.height) <= M.world.climb && gap2(s,p) <= M.study_reach);
  }
  function openStudy(s = state.near) {
    if (!s || state.mode !== "play" || !canStudy(s)) return false;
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
    s.question = put(fact, q, order, null);
  }
  function put(fact, q, order, picked) { return { id: q.id, fact, order, prompt: q.prompt, options: order.map((i) => q.options[i]), right: order.indexOf(q.answer), why: q.why, picked }; }
  function answer(slot) {
    const s = state.study, q = s.question;
    if (q.picked !== null) return null;
    q.picked = slot;
    const right = slot === q.right;
    state.stats.asked += 1;
    if (!right) { state.stats.wrong += 1; state.stats.missed.push(q.id); }
    else { if (s.asked[q.fact.id] === 1 && !state.stats.tried.includes(q.fact.id)) state.stats.firstTry += 1; s.queue.shift(); }
    if (!state.stats.tried.includes(q.fact.id)) state.stats.tried.push(q.fact.id); // leaving and asking again doesn't make it a first try
    emit(right ? "right" : "wrong");
    return right;
  }
  function next() { // after an answer: the next fact, another question on the same fact, or the power
    const s = state.study;
    if (s.question?.picked === null) return;
    if (s.queue.length) return ask();
    s.phase = "unlocked"; s.question = null;
    if (!state.unlocked.includes(s.layer.power)) state.unlocked.push(s.layer.power); state.selected = s.layer.power;
    state.checkpoint = spot();
    emit("unlock", { power: s.layer.power });
  }
  function closeStudy() {
    const got = state.study?.phase === "unlocked" ? state.study.layer.power : null;
    state.study = null; state.mode = "play"; state.cool = state.swung = 0.25;
    state.player.safe = 0.7; // a moment to get your bearings
    if (got && got === level.wakesOn) for (const e of state.enemies) wake(e);
  }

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

  // ----- progress -----

  const met = {
    marked: () => !!state.mark, found: id => state.seen.includes(id),
    hand: (v) => state.hand === v, carry: (v) => amount(v) > 0,
    power: (v) => state.unlocked.includes(v), height: (v) => state.highest >= Number(v), column: (v) => state.furthest >= Number(v) || `column:${v}` in state.stats.marks,
    used: (v) => !!state.stats.used?.includes(v),
    bridge: () => level.cells.some((c) => c.bridge), gate: () => level.cells.some((c) => c.kind === "gate" && c.broken), vine: () => level.cells.some((c) => c.kind === "vine" && c.broken), crack: () => level.cells.some((c) => c.kind === "crack" && c.broken), plug: () => level.cells.some((c) => c.kind === "plug" && c.broken), timber: () => level.cells.some((c) => c.kind === "timber" && c.broken), cover: () => state.enemies.every((e) => !stony(e)),
      brittle: () => level.cells.some((c) => c.kind === "brittle" && c.broken), scald: () => level.cells.some((c) => c.kind === "scald" && c.broken), frozen: () => level.cells.some((c) => c.kind === "frozen" && c.broken),
    open: (v) => { const [c, r] = v.split(",").map(Number); return !!level.cells[r * level.cols + c]?.broken; }, // this door
    in: (v) => within(v, state.player.x, state.player.z), by: (v) => nearby(v, state.player.x, state.player.z), been: (v) => within(v, state.player.x, state.player.z) || `been:${v}` in state.stats.marks,
    seen: (v) => state.seen.includes(v), chosen: () => state.people !== null, done: (v) => !!carried?.done?.includes(v), // another place you've finished
    foe: (v) => { const [c, r] = v.split(",").map(Number); return state.enemies.every((e) => !e.alive || cellAt(e.home.x, e.home.z) !== level.cells[r * level.cols + c]); }, // the enemy that started here is beaten
    enemy: () => state.enemies.every((e) => !e.alive), exit: () => state.mode === "won",
  };
  const isMet = (g) => { const no = g.until[0] === "!", [k, v] = g.until.slice(no ? 1 : 0).split(":"); return !!met[k](v) !== no; };
  const goalNow = () => { const p = state.player, open = level.goals.filter((g) => !isMet(g) && !(g.past ?? []).some((w) => isMet({ until: w })) && (g.needs ?? []).every((w) => isMet({ until: w }))); return open.find((g) => g.close && Math.hypot(g.mark[0] + 0.5 - p.x, g.mark[1] + 0.5 - p.z) < g.close) ?? open[0]; }, // something close by can jump the queue. past: you did it another way, or walked on
    goal = () => goalNow()?.text ?? "";

  function toSave() {
    const list = (key) => level.cells.filter((c) => c[key]).map((c) => c.i);
    const back = { hearts: M.player.hearts }, at = state.mode === "won" ? { ...(level.back ?? level.start), ...back } : state.mode === "dead" ? { ...state.checkpoint, ...back } : { ...spot(), hearts: state.player.hearts }; // finished: next time, you walk in at the start
    const t = state.study, q = t?.question;
    return structuredClone({
      schema_version: SAVE_VERSION, level: level.id, done: state.done || state.mode === "won", unlocked: state.unlocked, learned: state.learned, selected: state.selected, uses: state.uses, seen: state.seen, inventory: state.inventory, mark: state.mode === "won" ? null : state.mark, people: state.people, picks: state.picks, arrived: state.arrived, taught: level.studies.flatMap((o) => [o.layer.power, ...o.layer.facts.map((f) => f.id)]), scenes: level.scenes.flatMap((o) => (o.finale ? [o.id, `${o.id}.read`] : [o.id])),
      highest: state.highest, blocks: state.blocks, bridges: list("bridge"), broken: level.cells.filter((c) => c.broken || c.wilt !== undefined || c.char !== undefined).map((c) => c.i), enemies: state.enemies.map((e) => ({ alive: e.alive, armoured: e.armoured, hp: e.hp, ...(e.burst && { burst: true }) })), player: at, checkpoint: state.mode === "won" ? { ...(level.back ?? level.start) } : state.checkpoint, stats: state.stats,
      study: t && { name: t.name, phase: t.phase, queue: t.queue, asked: t.asked, question: q && { id: q.id, order: q.order, picked: q.picked } }, talk: state.talk && { scene: state.talk.scene.id, line: state.talk.line, picked: state.talk.picked },
      ...(level.glove && { hand: state.hand, drawn: state.drawn }),
      ...(state.lit && { lit: true }), // only there while your lamp is on
    });
  }
  function isWhole(s) {
    const number = Number.isFinite, words = (v) => Array.isArray(v) && v.every((x) => typeof x === "string"), cells = (v) => Array.isArray(v) && v.every((i) => level.cells[i]), spotOk = (p) => p && number(p.x) && number(p.z) && !!cellAt(p.x, p.z);
    return cells(s.blocks) && cells(s.bridges) && cells(s.broken) && [s.unlocked, s.learned, s.seen].every(words) && (s.selected === null || s.unlocked.includes(s.selected)) && !!s.uses && typeof s.uses === "object" && number(s.highest)
      && Array.isArray(s.enemies) && s.enemies.length <= state.enemies.length && s.enemies.every((e) => e && number(e.hp)) && spotOk(s.player) && s.player.hearts > 0 && spotOk(s.checkpoint) && !!s.stats && typeof s.stats === "object";
  }
  function lessonIsWhole(t, facts) { // an unfinished lesson that can't be picked up again is dropped, and nothing else
    const q = t.question && facts.flatMap((f) => f.questions).find((o) => o.id === t.question.id), ids = facts.map((f) => f.id);
    return ["tests", "review", "unlocked"].includes(t.phase) || (t.phase === "quiz" && q && Array.isArray(t.queue) && t.queue.every((id) => ids.includes(id)) && !!t.asked && [...(t.question.order ?? [])].sort().join() === q.options.map((_, i) => i).join());
  }
  function restore(from) {
    const s = structuredClone(from);
    if (level.glove && (!level.gloveAfter || s.seen?.includes(level.gloveAfter)) && s.hand === "glove") state.hand = "glove";
    for (const patch of level.patches) for (const [id, stock] of Object.entries(patch.stock)) {
      const n = s.drawn?.[patch.id]?.[id];
      if (Number.isInteger(n) && n > 0) (state.drawn[patch.id] ??= {})[id] = Math.min(n, Math.floor(stock * M.gather.share));
    }
    s.blocks = s.blocks.filter((i) => level.cells[i].height + HALF_BLOCK + M.player.tall <= level.cells[i].roof); // from before there was a roof there
    for (const i of s.blocks) level.cells[i].block = true;
    for (const i of s.bridges) level.cells[i].bridge = true;
    for (const i of s.broken) level.cells[i].broken = level.cells[i].kind !== "coil"; // a coil never runs out
    for (const c of level.cells) if (c.kind === "motor" && c.broken) for (const d of doorsOf(level, c)) d.broken = true; // a running motor always has its door open
    Object.assign(state, { unlocked: s.unlocked, learned: s.learned, selected: s.selected, uses: s.uses, seen: s.seen, inventory: fitCounts(s.inventory, kinds, M.carry), arrived: s.arrived ?? state.arrived, done: s.done, highest: s.highest, blocks: s.blocks, checkpoint: s.checkpoint, stats: { ...state.stats, ...s.stats } });
    state.people = typeof s.people === "string" ? s.people : null; state.picks = Array.isArray(s.picks) ? s.picks.filter((k) => level.choosing?.peoples[k]) : [];
    const k = s.mark; state.mark = k && Number.isFinite(k.x) && Number.isFinite(k.z) && markable({ ...cellAt(k.x, k.z), block: false }) ? { x: k.x, z: k.z } : null; // a mark that makes no sense is dropped, and nothing else. One with a block raised on it since is fine: you land on top
    s.enemies.forEach((e, i) => { const to = state.enemies[i]; for (const k of ["alive", "armoured"]) if (typeof e[k] === "boolean") to[k] = e[k]; to.hp = e.hp; to.burst = e.burst === true; }); // only what a save writes. Anything else in there, such as gas or a flame, is dropped
    Object.assign(state.player, s.player);
    state.player.ground = top(cellAt(s.player.x, s.player.z)); state.player.swim = cellAt(s.player.x, s.player.z).wet; state.player.firm = { x: s.player.x, z: s.player.z }; state.furthest = Math.floor(s.player.x);
    state.lit = s.lit === true && state.unlocked.includes(GLOOM); seeAround();
    const found = s.study && level.studies.find((o) => o.name === s.study.name), lesson = found && lessonIsWhole(s.study, found.layer.facts) ? found : null, scene = s.talk && level.scenes.find((o) => o.id === s.talk.scene);
    if (lesson) { // you left in the middle of a lesson: pick it up at the same question, with the options in the same places
      const { name, phase, queue, asked, question: k } = s.study, facts = lesson.layer.facts, fact = k && facts.find((f) => f.questions.some((q) => q.id === k.id));
      state.study = { name, layer: lesson.layer, x: lesson.x, z: lesson.z, phase, queue, asked, question: fact ? put(fact, fact.questions.find((q) => q.id === k.id), k.order, k.picked) : null }; state.mode = "study"; state.near = lesson;
    } else if (scene?.lines[s.talk.line]) { state.talk = { scene, line: s.talk.line, picked: s.talk.picked ?? [] }; state.mode = "talk"; }
  }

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
    get enemyStats() { return enemyStats; }, healthOf,
    lighten(on) { enemyStats = on ? { ...M.enemy, ...M.enemy_light, fire: { ...M.enemy.fire, ...M.enemy_light.fire } } : M.enemy; for (const e of state.enemies) e.hp = Math.min(e.hp, healthOf(e)); },
  };
}

// How much of each material a save says you carry. A count that makes no sense is dropped.
// If the rest add up to more than you can hold, they're dealt out again, one of each in turn, until you're full: small amounts are kept whole, and the big ones are cut.
function fitCounts(counts, kinds, most) {
  const good = kinds.filter((id) => counts && Object.hasOwn(counts, id) && Number.isInteger(counts[id]) && counts[id] >= 0), kept = Object.fromEntries(good.map((id) => [id, 0]));
  for (let left = most, some = true; left > 0 && some; ) { some = false; for (const id of good) if (left > 0 && kept[id] < counts[id]) { kept[id]++; left--; some = true; } }
  return kept;
}

// A save is only used if it's for this level. Older ones are brought up to date.
export function readSave(text, levelId) {
  try {
    const s = JSON.parse(text); if (s?.level !== levelId) return null;
    if (s.schema_version === 1) return { ...s, schema_version: SAVE_VERSION, done: false, uses: {}, seen: [], inventory: {}, arrived: null, study: null, talk: null };
    if (s.schema_version === 2) return { ...s, schema_version: SAVE_VERSION, inventory: {} };
    if (s.schema_version === 3) return { ...s, schema_version: SAVE_VERSION };
    return s.schema_version === SAVE_VERSION ? s : null;
  } catch { return null; }
}
