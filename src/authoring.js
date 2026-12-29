// What a person writes in a level file, turned into the plain form the game reads. Runs in the browser, the tests and the tools.
// Everything here is optional, and a level written with plain numbers comes out unchanged.
//
// spots    names for places, as [x, z] or an area [column, row, column, row]. Or draw them: a legend entry with a spot names wherever it's drawn.
//          Then use the name instead of numbers in goals, scenes, props, people, cameras, lifts, patches, roofs, puddles and the rest.
// legend   an entry can be { is, height, spot } instead of a word, so one drawing holds the ground, the heights and the names.
// heights  the height of each kind of ground, with "*" for the rest. Leave out the height grid if these say it all.
// shots    camera settings to use again: { on: "mina", shot: "close" }.
// shared   words every level with a glove needs, from data/shared.json. A level's own words win.
import { ENEMIES } from "./enemies/index.js";
import { TERRAIN } from "./terrain.js";

const REACH = 1.5; // how close is close, if a level doesn't say
const tidy = (n) => Math.round(n * 1e4) / 1e4;
const some = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

export function expandLevel(source, shared = {}, enemies = ENEMIES) {
  const { upper, ...ground } = source, first = expandFloor(ground, {}, source.id, enemies);
  if (source.glove) {
    const words = upper ? [shared.glove, shared.building] : [shared.glove];
    first.lines = Object.assign({}, ...words.map((w) => w?.lines), first.lines);
    first.gathering = Object.assign({}, ...words.map((w) => w?.gathering), first.gathering);
  }
  return upper ? { ...first, upper: upper.map((floor, i) => expandFloor(floor, source, `${source.id}, floor ${i + 2}`, enemies)) } : first;
}

// base: the ground floor, which lends its legend, heights and shots to the floors above.
function expandFloor(floor, base, where, enemies) {
  const wrong = (what) => { throw new Error(`${where}: ${what}`); };
  const { spots: named, shots: ownShots, heights: ownHeights, ...out } = floor, shots = { ...base.shots, ...ownShots };
  const legend = floor.legend ?? base.legend ?? {}, entry = (mark) => (typeof legend[mark] === "string" ? { is: legend[mark] } : legend[mark]);
  const spots = new Map(Object.entries(named ?? {}));
  for (const [name, v] of spots) if (!Array.isArray(v) || ![2, 4].includes(v.length) || !v.every(Number.isFinite)) wrong(`the spot "${name}" needs [x, z] or [column, row, column, row]`);

  if (floor.ground) {
    const drawn = new Map();
    floor.ground.forEach((row, r) => [...row].forEach((mark, c) => { const name = entry(mark)?.spot; if (!name) return; const a = drawn.get(name); drawn.set(name, a ? [Math.min(a[0], c), Math.min(a[1], r), Math.max(a[2], c), Math.max(a[3], r)] : [c, r, c, r]); }));
    for (const [name, a] of drawn) { if (spots.has(name)) wrong(`the spot "${name}" is both drawn and listed in spots`); spots.set(name, a[0] === a[2] && a[1] === a[3] ? [a[0] + 0.5, a[1] + 0.5] : a); }
    if (!floor.height) out.height = drawHeights(floor.ground, entry, { ...base.heights, ...ownHeights }, wrong);
    if (floor.legend) out.legend = Object.fromEntries(Object.keys(legend).map((mark) => [mark, entry(mark).is]));
  }

  // ----- names to numbers -----
  const spot = (name) => spots.get(name) ?? wrong(`there's no spot called "${name}". The spots here are ${[...spots.keys()].join(", ") || "none yet"}`);
  const point = (v) => { if (typeof v !== "string") return v; const s = spot(v); return s.length === 2 ? s : [(s[0] + s[2] + 1) / 2, (s[1] + s[3] + 1) / 2]; }; // the middle of it
  const cell = (v) => (typeof v === "string" ? point(v).map(Math.floor) : v);
  const area = (v) => { if (typeof v !== "string") return v; const s = spot(v); return s.length === 4 ? s : [...cell(v), ...cell(v)]; };
  const near = (v) => (typeof v === "string" ? [...point(v), REACH] : typeof v?.[0] === "string" ? [...point(v[0]), v[1] ?? REACH] : v); // "mina", or ["mina", 2]
  const when = (v) => {
    const [, no, kind, name, more] = /^(!?)(by|in|been|open|foe):([a-z][\w-]*)(?:,(.+))?$/i.exec(v ?? "") ?? [];
    if (!kind) return v;
    return `${no}${kind}:${(kind === "by" ? [...point(name), more ?? REACH] : ["in", "been"].includes(kind) ? area(name) : cell(name)).join()}`;
  };
  const place = ({ at, off = [0, 0], ...o }) => { if (at === undefined) return o; const [x, z] = point(at); return { ...o, x: tidy(x + off[0]), z: tidy(z + off[1]) }; };
  const camera = ({ on, shot, ...own }) => { if (shot && !shots[shot]) wrong(`there's no shot called "${shot}"`); const [x, z] = on === undefined ? [] : point(on); return some({ ...shots[shot], x, z, ...own }); };
  const each = (key, change) => { if (Array.isArray(out[key])) out[key] = out[key].map(change); }, one = (key, change) => { if (out[key]) out[key] = change(out[key]); };

  each("props", place); each("people", place);
  each("goals", (g) => some({ ...g, until: when(g.until), needs: g.needs?.map(when), past: g.past?.map(when), mark: cell(g.mark) }));
  each("scenes", (s) => some({ ...s, when: when(s.when), needs: s.needs?.map(when), camera: s.camera && camera(s.camera), pin: point(s.pin), opens: s.opens?.flatMap((o) => (typeof o === "string" ? cellsOf(area(o)) : [o])) }));
  each("lifts", (l) => ({ ...l, by: near(l.by), land: point(l.land ?? (typeof l.by === "string" ? l.by : l.by[0])) }));
  each("patches", (p) => ({ ...p, area: area(p.area) })); each("roofs", (o) => ({ ...o, area: area(o.area) })); each("hooks", (o) => ({ ...o, at: cell(o.at) }));
  each("puddles", area); each("dark_areas", area); each("enemy_tanks", cell);
  one("exit_needs", when); one("back_at", point); one("camera", camera); one("choosing", (o) => ({ ...o, area: near(o.area) }));
  for (const kind of enemies) one(kind.id, (setup) => ({ ...setup, ...Object.fromEntries(Object.entries(kind.places ?? {}).map(([key, how]) => [key, { point, cell, area }[how](setup[key])])) })); // the settings each kind says are places
  return out;
}

const cellsOf = ([c0, r0, c1, r1]) => Array.from({ length: (c1 - c0 + 1) * (r1 - r0 + 1) }, (_, i) => [c0 + (i % (c1 - c0 + 1)), r0 + Math.floor(i / (c1 - c0 + 1))]);

function drawHeights(ground, entry, heights, wrong) {
  return ground.map((row, r) => [...row].map((mark, c) => {
    const e = entry(mark) ?? wrong(`row ${r}, column ${c}: "${mark}" isn't in the legend`), high = e.height ?? heights[e.is] ?? heights[TERRAIN[e.is]?.is] ?? heights["*"];
    if (!Number.isInteger(high) || high < 0 || high > 9) wrong(`row ${r}, column ${c}: "${mark}" (${e.is}) needs a height from 0 to 9. Give it one in legend or heights, or draw a height grid`);
    return high;
  }).join(""));
}
