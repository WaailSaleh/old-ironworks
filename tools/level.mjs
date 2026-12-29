// Design levels from the command line, without registering them or touching a save.
//   npm run level -- new my_place          starts drafts/my_place.json, which already works
//   npm run level -- check my_place        says what's wrong, or that it can be finished
//   npm run level -- map my_place          draws it with rulers, names, and the ground nobody can reach
//   npm run level -- play my_place         plays it. Save the file and refresh the page to see a change
// my_place is a draft, a level in data/levels, or the path of a file.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { checkLevel, parseLevel } from "../src/rules.js";
import { around } from "../src/cells.js";
import { storey } from "../src/storeys.js";
import { TERRAIN } from "../src/terrain.js";
import { fileOf, openLevel, review, visit } from "./level-review.mjs";

const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url)), data = (name) => JSON.parse(readFileSync(at(`data/${name}.json`), "utf8"));
const find = (arg) => (!arg.endsWith(".json") && existsSync(at(`drafts/${arg}.json`)) ? at(`drafts/${arg}.json`) : fileOf(arg));

export const starter = (id) => `{
  "schema_version": 1,
  "id": "${id}",
  "title": "A new place",
  "intro": "Say where we are in a few words.",
  "material": null,
  "look": "oasis",
  "brings": ["block", "shape"],
  "glove": true,
  "height_unit": 0.5,
  "legend": {
    "#": "wall",
    ".": "floor",
    "~": "gap",
    "P": "player",
    "X": "exit",
    ":": { "is": "floor", "spot": "sand" },
    "M": { "is": "floor", "spot": "mina" }
  },
  "heights": { "*": 4, "wall": 6 },
  "ground": [
    "################",
    "#......~~......#",
    "#.P..::~~..M...#",
    "#....::~~....X.#",
    "#......~~......#",
    "################"
  ],
  "shots": { "close": { "y": 2.55, "far": 12, "tilt": 27, "upright": { "far": 17 } } },
  "people": [{ "who": "mina", "at": "mina" }],
  "patches": [{ "id": "sand", "name": "Dark sand", "area": "sand", "stock": { "silicon": 8, "iron": 4 } }],
  "goals": [
    { "until": "carry:iron", "past": ["bridge"], "text": "Use the glove on the dark sand.", "mark": "sand" },
    { "until": "bridge", "text": "Shape a bridge over the ditch.", "mark": [7, 2] },
    { "until": "seen:${id}.hello", "text": "Talk to Mina.", "mark": "mina", "over": true },
    { "until": "exit", "text": "Walk into the light.", "mark": [13, 3] }
  ],
  "scenes": [
    {
      "id": "${id}.hello",
      "when": "by:mina,2",
      "camera": { "on": "mina", "shot": "close" },
      "lines": [{ "who": "mina", "text": "You made it across." }]
    }
  ],
  "props": [{ "kind": "palm", "at": "mina", "off": [2, -1], "size": 3.4 }],
  "lines": {},
  "end": { "title": "Done", "proved": "What did this place show?" }
}
`;

// The drawing, with rulers. "?" is ground nobody can get to, and "+" needs a power this place doesn't give or ask you to bring.
export function plan(source, index = 0) {
  const floor = storey(source, { floor: index }, null, source.id), level = parseLevel(floor, floor.material ? data(`materials/${floor.material}`) : undefined), metrics = data("metrics");
  const every = new Set(Object.keys(data("powers"))), { order } = checkLevel(level, metrics), has = new Set([...level.given, ...level.brings, ...(order ?? [])]);
  const cell = (x, z) => level.cells[Math.floor(z) * level.cols + Math.floor(x)];
  // Arriving by lift counts too, and so does what's behind a shutter.
  const reach = (powers) => { const seen = new Set(), from = [cell(level.start.x, level.start.z), ...(level.lifts ?? []).map((l) => cell(...l.land)), ...level.cells.filter((c) => c.kind === "shutter").flatMap((c) => around(level, c)).filter((c) => c.kind === "floor")]; for (const c of from) for (const o of visit(level, metrics, powers, c)) seen.add(o); return seen; };
  const usual = reach(has), able = reach(every), left = level.cells.filter((c) => c.kind === "floor" && !usual.has(c)), extra = left.filter((c) => able.has(c)), lost = left.filter((c) => !able.has(c));
  const rows = floor.ground.map((row, r) => [...row].map((m, c) => { const same = (o) => o.r === r && o.c === c; return lost.some(same) ? "?" : extra.some(same) ? "+" : m; }).join(""));
  const digits = (n, by) => Array.from({ length: n }, (_, i) => (by === 10 ? (i % 10 ? " " : String(i / 10)) : i % 10)).join("");
  const used = new Set(floor.ground.join("")), key = Object.entries(floor.legend).filter(([m]) => used.has(m)).map(([m, is]) => `  ${m}  ${is}${TERRAIN[is]?.about ? `: ${TERRAIN[is].about}` : ": something to study"}`);
  return { lost, extra, text: [`${floor.deck ?? floor.title ?? source.id}, ${level.cols} by ${level.rows}`, "", `    ${digits(level.cols, 10)}`, `    ${digits(level.cols, 1)}`, ...rows.map((row, r) => `${String(r).padStart(3)} ${row}`), "", ...key, ...(extra.length ? [`  +  ${extra.length} cells that need a power from somewhere else`] : []), ...(lost.length ? [`  ?  ${lost.length} cells nobody can reach`] : [])].join("\n") };
}

const spotsOf = (raw) => [raw, ...(raw.upper ?? [])].flatMap((f) => [...Object.entries(f.spots ?? {}).map(([n, v]) => `  ${n}: ${v.join(", ")}`), ...Object.entries(f.legend ?? {}).filter(([, e]) => e.spot).map(([m, e]) => `  ${e.spot}: wherever ${m} is drawn`)]);

export async function play(file, port = 8090) {
  const { serve } = await import("../tests/serve.mjs"), { id } = JSON.parse(readFileSync(file, "utf8"));
  const game = () => { const setup = data("game"); setup.test_rooms.unshift({ level: "draft", source: id, name: "Draft", intro: "A draft. Save the file, then refresh." }); return JSON.stringify(setup); };
  const server = await serve(port, { swap: { "/data/game.json": game, [`/data/levels/${id}.json`]: () => readFileSync(file, "utf8") } });
  return { ...server, url: `${server.url}?level=draft` };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [job, name] = process.argv.slice(2);
  try {
    if (!name || !["new", "check", "map", "play"].includes(job)) throw new Error("usage: npm run level -- new|check|map|play <draft, level or file>");
    if (job === "new") {
      if (!/^[a-z][a-z0-9_]*$/.test(name)) throw new Error("use small letters, numbers and _ for the name");
      const path = at(`drafts/${name}.json`); if (existsSync(path) || existsSync(at(`data/levels/${name}.json`))) throw new Error(`there's already a level called ${name}`);
      mkdirSync(at("drafts"), { recursive: true }); writeFileSync(path, starter(name));
      console.log(`Made drafts/${name}.json. Git ignores that folder.\nNext: npm run level -- play ${name}`);
    } else {
      const file = find(name); if (!existsSync(file)) throw new Error(`there's no draft or level called ${name}`);
      if (job === "play") {
        const { errors } = review(openLevel(file)); for (const e of errors) console.error(e);
        console.log(`Play at ${(await play(file)).url}\nSave the file and refresh to see a change. Press Ctrl+C to stop.`);
      } else {
        const source = openLevel(file);
        if (job === "map") { [source, ...(source.upper ?? [])].forEach((_, i) => console.log(`${plan(source, i).text}\n`)); const spots = spotsOf(JSON.parse(readFileSync(file, "utf8"))); if (spots.length) console.log(["Spots", ...spots].join("\n")); }
        else { const { summary, errors } = review(source); console.table(summary); for (const e of errors) console.error(e); console.log(errors.length ? `${errors.length} to fix.` : "It can be finished, and nothing is wrong with it."); if (errors.length) process.exitCode = 1; }
      }
    }
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
