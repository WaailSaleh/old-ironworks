// Turns a level file into cells, and refuses one that couldn't work. Runs in the browser and in Node.
// It reads the plain form. authoring.js turns names and drawings into that first.
import { TERRAIN, FLOWS, HAZARDS, MOVES, CHARGED, BUILDS } from "./terrain.js";

export const NO_MATERIAL = { id: null, name: "", layers: [] }; // for a level with nothing to study

export function parseLevel(data, from) {
  const material = from ?? NO_MATERIAL, unit = data.height_unit ?? 1; // what one digit of height is worth, in steps
  const layers = new Map(material.layers.map((l) => [l.study_object, l]));
  const rows = data.ground.length, cols = data.ground[0].length;
  if (data.height.length !== rows) throw new Error("ground and height need the same number of rows");
  const level = { id: data.id, title: data.title, goals: data.goals ?? [], lines: data.lines ?? {}, end: data.end ?? null, finale: data.finale ?? null, scenes: data.scenes ?? [], wakesOn: data.enemy_wakes_on, lowJump: !!data.low_jump, water: data.water_level ?? null, dark: !!data.dark_until_breath, pull: data.current ?? [-1, 0], armour: data.enemy_armour ?? true, cover: !!data.enemy_cover, fire: !!data.enemy_fire, look: data.look ?? null, props: data.props ?? [], people: data.people ?? [], camera: data.camera ?? null, testRoom: !!data.test_room, given: data.powers ?? [], brings: data.brings ?? [], wind: data.wind ?? [-1, 0], exitNeeds: data.exit_needs ?? null, roofs: data.roofs ?? [], ceiling: data.ceiling ?? null, back: data.back_at ? { x: data.back_at[0], z: data.back_at[1] } : null, choosing: data.choosing ?? null, rows, cols, cells: [], studies: [], enemies: [], start: null, exit: null };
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
      const cell = { i: level.cells.length, r, c, ...at, height, kind: name, moss: name === "moss", exit: name === "exit", block: false, bridge: false, broken: false, flow: FLOWS[name] ? name : null, hazard: HAZARDS[name] ? name : null, wet: false, roof: Infinity, low: false };
      const below = level.water !== null && height < level.water;
      const made = Object.hasOwn(TERRAIN, name) ? TERRAIN[name] : null;
      cell.metal = !!made?.metal;
      if (made) cell.kind = name === "player" && below ? "water" : made.is ?? name; // you can wake up under water
      else {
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
  for (const o of level.roofs) for (const c of level.cells) if (within(o.area.join(), c.x, c.z)) { c.roof = o.at; c.low = true; }
  // ceiling: one height over the whole level, in steps. Burst works under it, but you hit your head. Under a low roof it doesn't work at all.
  if (level.ceiling !== null) for (const c of level.cells) c.roof = Math.min(c.roof, level.ceiling);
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
  for (const p of level.given) if (!MOVES.has(p) && !CHARGED.has(p) && !BUILDS.has(p) && !layerFor(material, p)) throw new Error(`the level gives "${p}", but ${material.id} has no such power`);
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
export function clump(level, cell) { const all = new Set([cell]); for (const c of all) for (const n of around(level, c)) if (n.kind === cell.kind) all.add(n); return [...all]; } // this cell and every one like it that it touches

export const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export const layerFor = (material, power) => material.layers.find((l) => l.power === power);
export const cellIn = (level, x, z) => {
  const c = Math.floor(x), r = Math.floor(z);
  return r < 0 || c < 0 || r >= level.rows || c >= level.cols ? null : level.cells[r * level.cols + c];
};
export const around = (level, cell) => SIDES.map(([dc, dr]) => cellIn(level, cell.x + dc, cell.z + dr)).filter(Boolean);
export const beside4 = (level, cells, kind) => [...new Set(cells.flatMap((c) => around(level, c)))].filter((n) => n.kind === kind);
export const motorsOf = (level, door) => beside4(level, clump(level, door), "motor");
export const doorsOf = (level, motor) => beside4(level, clump(level, motor), "door").flatMap((d) => clump(level, d));
// Is this spot in an area, or near a point? As written in a level: "column,row,column,row" and "x,z,reach".
export const within = (v, x, z) => { const [c0, r0, c1, r1] = v.split(",").map(Number); return x >= c0 && x < c1 + 1 && z >= r0 && z < r1 + 1; };
export const nearby = (v, x, z) => { const [px, pz, d] = v.split(",").map(Number); return Math.hypot(px - x, pz - z) < d; };
