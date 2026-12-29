// Inspect a level without registering it, launching a browser or touching a save.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { checkLevel, parseLevel, waysFrom } from "../src/rules.js";
import { storey } from "../src/storeys.js";
import { expandLevel } from "../src/authoring.js";

const read = name => JSON.parse(readFileSync(new URL("../data/" + name + ".json", import.meta.url), "utf8"));
const point = (p, n) => Array.isArray(p) && p.length === n && p.every(Number.isFinite);
const inside = (l, [x, z]) => x >= 0 && x < l.cols && z >= 0 && z < l.rows;
const cell = (l, [x, z]) => l.cells[Math.floor(z) * l.cols + Math.floor(x)];

// A level id or the path of a draft, in the plain form the game reads.
export const fileOf = arg => arg.endsWith(".json") ? resolve(arg) : fileURLToPath(new URL("../data/levels/" + arg + ".json", import.meta.url));
export const openLevel = arg => expandLevel(JSON.parse(readFileSync(fileOf(arg), "utf8")), read("shared"));

// Walk the game's own easy paths from the actual landing, not just the player glyph.
export function visit(level, metrics, has, from) {
  const seen = new Set([from]);
  for (const c of seen) for (const next of waysFrom(level, metrics, c, has)) seen.add(next);
  return seen;
}

export function review(source, setup = read("game")) {
  const metrics = read("metrics"), looks = read("looks");
  const floors = [source, ...(source.upper ?? [])], errors = [], summary = [];
  const scenes = new Set(), links = new Set(), material = source.material ? read("materials/" + source.material) : null;
  const previews = [];
  for (const room of setup.test_rooms) {
    for (const entry of [room, ...(room.shortcuts ?? []).map(s => ({ ...room, ...s }))]) {
      if (!entry.level || links.has(entry.level) || (entry.level === "game" || entry.level === setup.old_level)) errors.push("Invalid or shared save key: " + entry.level);
      links.add(entry.level);
      if (entry.source !== source.id) continue;
      if (entry.powers && new Set(entry.powers).size !== entry.powers.length) errors.push(entry.level + " has duplicate powers");
      const index = entry.floor ?? 0;
      if (!Number.isInteger(index) || !floors[index]) errors.push(entry.level + " has no such floor");
      if (entry.express && !source.upper) errors.push(entry.level + " needs a building for express travel");
      if (entry === room || entry.powers !== room.powers || entry.express !== room.express) previews.push(entry);
    }
  }
  const reached = new Set([0]);
  for (const i of reached) for (const lift of floors[i].lifts ?? []) {
    if (Number.isInteger(lift.to) && floors[lift.to]) reached.add(lift.to);
  }
  for (const [i, floor] of floors.entries()) {
    const prefix = floor.deck ?? source.id + " floor " + (i + 1);
    const error = s => errors.push(prefix + ": " + s);
    if (!reached.has(i)) error("no lift path from the entrance");
    for (const s of floor.scenes ?? []) {
      if (!s.id || scenes.has(s.id)) error("missing or repeated scene id " + s.id);
      scenes.add(s.id);
    }
    try {
      const data = storey(source, { floor: i }, null, source.id);
      // Exit strips can span several cells. A second player glyph silently moves the spawn.
      if ([...data.ground.join("")].filter(symbol => data.legend[symbol] === "player").length !== 1) error("expected exactly one player");
      if (data.look && !Object.hasOwn(looks, data.look)) error("unknown look " + data.look);
      if (data.glove) {
        const missing = ["swap", "action", "blade", "weapon", "tool"].filter(key =>
          typeof data.gathering?.[key] !== "string" || !data.gathering[key].trim());
        if (missing.length) error("missing hand controls in gathering: " + missing.join(", "));
      }
      const level = parseLevel(data, material), result = checkLevel(level, metrics);
      if (!result.ok) error("route failed " + JSON.stringify(result));
      const lessons = level.studies.map(s => s.layer.power);
      for (const lesson of data.marked_lessons ?? []) {
        if (!lessons.includes(lesson)) error("marked lesson missing: " + lesson);
      }
      if (data.pitcher) {
        const zone = data.pitcher.zone;
        const home = level.enemies[0];
        if (!point(zone,4) || !inside(level,zone) || !inside(level,zone.slice(2)) ||
            home.x < zone[0] || home.x >= zone[2]+1 || home.z < zone[1] || home.z >= zone[3]+1) {
          error("pitcher outside its firing zone");
        }
      }
      for (const s of level.scenes.filter(s => s.find)) {
        const pin = s.pin ?? (s.when.startsWith("by:") && s.when.slice(3).split(",").map(Number).slice(0,2));
        if (!point(pin,2) || !inside(level,pin)) error("missing or invalid discovery pin for " + s.id);
      }
      for (const p of level.props.filter(p => p.kind === "lava")) {
        const x = p.x-p.w/2, z = p.z-p.d/2;
        if (![x,z,p.w,p.d].every(Number.isInteger) || p.w<1 || p.d<1 ||
            !inside(level,[x,z]) || !inside(level,[x+p.w-1,z+p.d-1])) {
          error("invalid lava rectangle at " + [p.x,p.z]);
          continue;
        }
        for(let a=x;a<x+p.w;a++) for(let b=z;b<z+p.d;b++) {
          if(cell(level,[a,b]).kind !== "pit") error("lava covers walkable terrain or a wall at " + [a,b]);
        }
      }
      if (data.lesson && !lessons.includes(data.lesson)) error("missing lesson " + data.lesson);
      summary.push({ floor: prefix, size: level.cols + "x" + level.rows, learn: result.order.join(" / "),
        lifts: level.lifts.map(l => l.to + 1).join(", "), finds: level.scenes.filter(s => s.find).length });
      for (const p of previews) {
        const plan = storey(source, { floor: i }, p, p.level);
        const trial = parseLevel(plan, material);
        if (!checkLevel(trial, metrics).ok) error("route failed for " + p.level);
      }
      if (!source.upper) continue;
      if (floors.length < 2 || !level.lifts.length) error("building floor has no lifts");
      const powers = new Set([...level.given, ...level.brings, ...result.order]);
      const seen = visit(level, metrics, powers, cell(level, [level.start.x, level.start.z]));
      const stops = new Set();
      for (const [index, { to, land, by, up, forward }] of level.lifts.entries()) {
        // A descent can be a gated forward trip. Older buildings infer this from up.
        if (!!(forward ?? up) !== (to > i)) error("wrong lift direction to floor " + (to + 1));
        if (!Number.isInteger(to) || !floors[to] || to === i || stops.has(to)) error("invalid or ambiguous lift target " + to);
        else if (!floors[to].lifts?.some(l => l.to === i)) error("missing return lift on floor " + (to + 1));
        stops.add(to);
        if (!point(by, 3) || !inside(level, by) || by[2] <= 0) { error("invalid lift trigger"); continue; }
        if (!point(land, 2) || !inside(level, land)) { error("landing outside the floor"); continue; }
        const masked = level.lifts.slice(0, index).some(l => point(l.by, 3) &&
          Math.hypot(land[0] - l.by[0], land[1] - l.by[1]) < l.by[2]);
        if (masked) error("landing masked by an earlier lift at " + land);
        const c = cell(level, land);
        if (c.kind !== "floor" || c.hazard || c.gloom || c.wet) { error("unsafe landing at " + land); continue; }
        if (Math.hypot(land[0] - by[0], land[1] - by[1]) >= by[2]) error("landing outside its return trigger at " + land);
        if (!seen.has(c)) error("cannot reach lift at " + land);
        if (!visit(level, metrics, powers, c).has(cell(level, [level.exit.x, level.exit.z]))) error("no route out from " + land);
      }
    } catch (e) { error(e.message); }
  }
  return { summary, errors };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = process.argv[2];
  if (!arg) throw new Error("Pass a level id or the path of a JSON draft");
  const { summary, errors } = review(openLevel(arg));
  console.table(summary);
  for (const message of errors) console.error(message);
  if (errors.length) process.exitCode = 1;
}
