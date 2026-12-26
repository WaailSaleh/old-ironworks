import test from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build, filesIn, missingFiles, pageRefs } from "../tools/build.mjs";

const root = fileURLToPath(new URL("..", import.meta.url)), temp = mkdtempSync(join(tmpdir(), "build-test-")), a = join(temp, "a"), b = join(temp, "b"), copy = join(temp, "copy");
test.after(() => rmSync(temp, { recursive: true, force: true }));
const first = build(a), page = readFileSync(join(a, "index.html"), "utf8");
for (const f of ["src", "data", "vendor", "index.html", "404.html", "robots.txt", "LICENSE"]) cpSync(join(root, f), join(copy, f), { recursive: true });

test("building twice gives the same files", () => {
  assert.deepEqual(build(b), first);
  for (const f of first.files) assert.ok(readFileSync(join(a, f)).equals(readFileSync(join(b, f))), f);
});

test("the build holds the game and nothing else", () => {
  const top = ["index.html", "404.html", "robots.txt", "LICENSE"], want = ["src", "data", "vendor"].flatMap((d) => filesIn(join(root, d)).map((f) => `${first.home}/${d}/${f}`));
  assert.match(first.home, /^assets\/[0-9a-f]{12}$/);
  assert.deepEqual(first.files, [...want, ...top].sort());
  for (const f of ["robots.txt", "LICENSE"]) assert.ok(readFileSync(join(a, f)).equals(readFileSync(join(root, f))), f);
  assert.ok(want.some((f) => f.endsWith("LICENSE.txt")) && want.some((f) => f.endsWith("OFL.txt")), "the vendored licences are missing");
});

test("everything the build asks for is in it", () => {
  assert.deepEqual(missingFiles(a), []);
  const refs = pageRefs(page); assert.ok(refs.length >= 2); for (const ref of refs) assert.ok(ref.startsWith(`${first.home}/`), `${ref} can go stale in a browser`);
  const read = (name) => JSON.parse(readFileSync(join(a, first.home, "data", `${name}.json`), "utf8")); // main.js builds these names as it runs
  for (const name of ["metrics", "powers", "sprites"]) read(name);
  read(`materials/${read(`levels/${read("game").first_level}`).material}`);
});

test("a changed file gets a new address, and a missing one stops the build", () => {
  const same = build(b, copy).home; assert.equal(same, first.home);
  writeFileSync(join(copy, "data/game.json"), readFileSync(join(copy, "data/game.json"), "utf8") + "\n"); assert.notEqual(build(b, copy).home, same);
  rmSync(join(copy, "src/touch.js")); assert.throws(() => build(b, copy), /main\.js asks for \.\/touch\.js/);
  rmSync(join(copy, "src/style.css")); assert.throws(() => build(b, copy), /index\.html asks for .*style\.css/);
});
