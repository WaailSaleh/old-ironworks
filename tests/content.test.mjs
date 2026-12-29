import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkMaterial } from "../src/rules.js";
import { read, list } from "./data.mjs";

const LIMITS = { observe: 110, text: 170, prompt: 130, option: 46, why: 160 };
const materials = list("materials").map((n) => read(`materials/${n}`));

for (const m of materials) {
  test(`${m.id}: every question has a sourced fact and one right answer`, () => assert.deepEqual(checkMaterial(m), []));
  test(`${m.id}: the words fit the screen and follow the house style`, () => {
    const fits = (id, what, s) => { assert.ok(s.length <= LIMITS[what], `${id}: ${what} is ${s.length} characters, the limit is ${LIMITS[what]}`); assert.ok(!/[—!]/.test(s), `${id}: no long dashes or exclamation marks`); };
    for (const l of m.layers) for (const f of l.facts) { fits(f.id, "observe", f.observe); fits(f.id, "text", f.text); for (const q of f.questions) { fits(q.id, "prompt", q.prompt); fits(q.id, "why", q.why); q.options.forEach((o) => fits(q.id, "option", o)); } }
  });
  test(`${m.id}: the longest option isn't usually the right one`, () => {
    const qs = m.layers.flatMap((l) => l.facts.flatMap((f) => f.questions)), given = qs.filter((q) => { const n = q.options.map((o) => o.length), rest = n.filter((_, i) => i !== q.answer); return n[q.answer] > Math.max(...rest) + 3; });
    assert.ok(given.length <= qs.length / 4, `length gives away: ${given.map((q) => q.id)}`);
  });
}

// A release needs approved facts. Until then this shows up as "todo" in the test output, so it can't be missed.
const waiting = materials.flatMap((m) => m.layers.flatMap((l) => l.facts.filter((f) => !f.approved).map((f) => f.id)));
test(`${waiting.length} facts still need approval`, { todo: waiting.length > 0 && "approve them before any public release" }, () => assert.deepEqual(waiting, []));

test("lines filled in with a material's name read right for any of them", () => {
  for (const [name, power] of Object.entries(read("powers"))) for (const line of power.how ?? []) assert.ok(!/\ban? \{material\}/i.test(line), `${name}: "a {material}" turns into "a iron"`);
});

test("talks, places and menus follow the house style and fit their boxes", () => {
  const people = read("people"), map = read("map"), setup = read("game"), powers = read("powers"), says = (where, text, most) => { assert.ok(text.length <= most, `${where} is ${text.length} characters, the limit is ${most}`); assert.ok(!/[—–!]/.test(text), `${where}: no long dashes or exclamation marks`); };
  for (const name of list("levels")) for (const floor of [read("levels/"+name), ...(read("levels/"+name).upper ?? [])]) { const { scenes = [], end, lines = {}, goals = [] } = floor, ids = scenes.map((s) => s.id); assert.equal(new Set(ids).size, ids.length); for (const g of goals) says(`${name}: ${g.until}`, g.text, 120); for (const [k, t] of Object.entries(lines)) says(`${name}: ${k}`, t, 130); if (end) for (const t of Object.values(end)) says(`${name}: end`, t, 170);
    for (const s of scenes) { assert.ok(s.id.startsWith(`${name}.`), `${s.id} should start with ${name}, so two places can't share one`); for (const l of s.lines) { assert.ok(!l.who || people[l.who], `${s.id}: nobody is called ${l.who}`); says(s.id, l.text, 120); for (const v of l.variants ?? []) says(s.id, v.text, 120); for (const c of l.choices ?? []) says(s.id, c, 46); } } }
  for (const p of map.places) for (const o of [p, p.at_first].filter(Boolean)) { says(p.id, o.name, 20); says(p.id, o.text, 70); }
  says("the title", setup.title, 24); says("the intro", setup.intro, 80); for (const r of setup.test_rooms) says(r.level, r.name, 16);
  for (const [k, p] of Object.entries(powers)) if (p?.name) for (const t of [p.name, p.short, ...(p.how ?? []), ...Object.values(p.fails ?? {}), ...Object.values(p.says ?? {})].filter(Boolean)) says(k, t, 120);
});

test("game code never names a material", () => {
  const words = (s) => s.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z]+/), names = new Set(materials.flatMap((m) => [m.id, ...words(m.name)]));
  for (const sample of ["iron_spike", "IronGate", "IRON_COST", "iron"]) assert.ok(words(sample).includes("iron"), sample);
  for (const sample of ["Environment", "WorldEnvironment"]) assert.ok(!words(sample).includes("iron"), sample);
  const dir = new URL("../src/", import.meta.url);
  const files = readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name).slice(fileURLToPath(dir).length)); assert.ok(files.includes(join("rules", "bodies.js")));
  for (const file of files) readFileSync(new URL(file, dir), "utf8").split("\n").forEach((line, i) => { for (const w of words(line)) assert.ok(!names.has(w), `src/${file}:${i + 1} says "${w}"`); });
});

test("everything third-party is listed in TOOLS.md", () => {
  const root = new URL("../", import.meta.url), tools = readFileSync(new URL("TOOLS.md", root), "utf8"), { devDependencies = {}, dependencies = {} } = JSON.parse(readFileSync(new URL("package.json", root), "utf8"));
  for (const dir of readdirSync(new URL("vendor/", root))) assert.ok(tools.includes(`vendor/${dir}/`), `vendor/${dir} isn't in TOOLS.md`);
  for (const [name, version] of Object.entries({ ...dependencies, ...devDependencies })) { assert.match(version, /^\d+\.\d+\.\d+$/, `${name} needs an exact version`); assert.ok(tools.toLowerCase().includes(`${name} ${version}`), `${name} ${version} isn't in TOOLS.md`); }
});

test("every GitHub action is pinned to a commit and listed in TOOLS.md", () => {
  const root = new URL("../", import.meta.url), dir = new URL(".github/workflows/", root), tools = readFileSync(new URL("TOOLS.md", root), "utf8"); let found = 0;
  for (const file of readdirSync(dir)) for (const [, action] of readFileSync(new URL(file, dir), "utf8").matchAll(/^[^#\n]*?\buses:\s*["']?([^\s"'#]+)/gm)) {
    found++; const [name, commit = ""] = action.split("@");
    assert.match(commit, /^[0-9a-f]{40}$/, `${file}: ${action} needs a full commit ID`); assert.ok(tools.includes(`\`${name.split("/").slice(0, 2).join("/")}\``), `${file}: ${name} isn't in TOOLS.md`);
  }
  assert.ok(found > 0, "no actions found, so this test isn't looking in the right place");
});

test("every reason a power can fail has words", () => {
  const powers = read("powers"), src = fileURLToPath(new URL("../src", import.meta.url)), inside = ["rules", "enemies", "powers", "items"].map((d) => join(src, d)).filter(existsSync).flatMap((d) => readdirSync(d).map((f) => join(d, f)));
  const source = [join(src, "rules.js"), join(src, "routes.js"), ...inside].map((f) => readFileSync(f, "utf8")).join("\n");
  for (const [p, whys] of Object.entries({ block: ["water", "wall", "gate", "other"], sword: ["gate"], shape: ["other"], break: ["object", "bare", "stone", "other"], stream: ["dry"], drift: ["ground"], root: ["air", "wet"], dash: ["air", "wet"], burst: ["air", "wet", "roof", "ceiling", "last"], mark: ["air", "wet", "soft"], press: ["metal", "bare", "rubble", "other"], burn: ["wet", "soft"], lamp: ["bright", "lit"], pebble: ["dry", "wet"], transfer: ["hot", "colder"], conduct: ["other", "dead", "on"], wire: ["other", "far", "under", "land", "air", "wet"], afterglow: ["other"] })) for (const w of whys) { assert.ok(powers[p].fails[w], `${p}: ${w}`); assert.ok(source.includes(`"${w}"`), `the rules never say "${w}"`); }
});

test("every sprite is complete", (t) => {
  let art; try { art = read("sprites"); } catch { return t.skip("no sprites yet"); }
  const need = { player: ["down_0", "down_1", "down_2", "up_0", "up_1", "up_2", "side_0", "side_1", "side_2", "cast_down", "cast_up", "cast_side"], enemy_armoured: ["walk_0", "walk_1", "windup", "hit", "sleep"], enemy_bare: ["walk_0", "walk_1", "windup", "hit", "sleep"], washed: ["0"], icon_sword: ["0"], icon_block: ["0"], icon_shape: ["0"], icon_break: ["0"], icon_bubble: ["0"], icon_stream: ["0"], icon_drift: ["0"], icon_root: ["0"], icon_dash: ["0"], icon_burst: ["0"], icon_mark: ["0"], icon_press: ["0"], icon_burn: ["0"], icon_lamp: ["0"], icon_pebble: ["0"], icon_transfer: ["0"], icon_conduct: ["0"], icon_wire: ["0"], icon_afterglow: ["0"], heart: ["full", "empty"], key_lock: ["0"], key_jump: ["0"], key_turn: ["0"], key_help: ["0"], key_close: ["0"], key_grid: ["0"], key_lamp: ["0"] }; for (const p of Object.values(read("people"))) if (p?.sprite) need[p.sprite] = Object.keys(art.sprites[p.sprite]?.frames ?? { missing: 1 });
  for (const [name, frames] of Object.entries(need)) for (const f of frames) { const s = art.sprites[name], rows = s?.frames[f]; assert.ok(rows, `${name} ${f} is missing`); assert.equal(rows.length, s.h, `${name} ${f} height`); for (const r of rows) { assert.equal(r.length, s.w, `${name} ${f} width`); for (const c of r) assert.ok(c === "." || art.palette[c], `${name} ${f} uses "${c}", which isn't in the palette`); } }
});
