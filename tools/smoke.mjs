// Checks that a hosted copy of the game is up and whole: node tools/smoke.mjs https://ironworks.jidka.org [seconds to keep trying, 120 if left out]
// If dist/ exists, the live copy also has to be that same build.
import { existsSync, readFileSync } from "node:fs";
import { extname } from "node:path";
import { pageRefs } from "./build.mjs";

const [address, patience = "120"] = process.argv.slice(2), TYPES = { ".html": /^text\/html/, ".js": /^(text|application)\/javascript/, ".css": /^text\/css/, ".json": /^application\/json/ };
if (!URL.canParse(address ?? "") || !(Number(patience) >= 0)) { console.error("usage: node tools/smoke.mjs <url> [seconds to keep trying]"); process.exit(1); }
const site = new URL(address), built = new URL("../dist/index.html", import.meta.url), folder = (html) => /assets\/([0-9a-f]+)\/src\//.exec(html)?.[1] ?? "none";
if (!site.pathname.endsWith("/")) site.pathname += "/";

async function get(ref, kind = extname(ref)) {
  const url = new URL(ref, site), r = await fetch(url, { signal: AbortSignal.timeout(15000), headers: { "cache-control": "no-cache" } }), body = await r.text(), type = r.headers.get("content-type") ?? "nothing";
  if (r.status !== 200) throw new Error(`${url} answered ${r.status}`);
  if (TYPES[kind] && !TYPES[kind].test(type)) throw new Error(`${url} came back as ${type}`);
  if (!body.trim()) throw new Error(`${url} is empty`);
  console.log(`  ok ${url.pathname} (${type})`); return body;
}
async function check() {
  const page = await get("", ".html"), refs = pageRefs(page), code = refs.find((ref) => ref.endsWith("src/main.js"));
  if (!code) throw new Error(`${site} is up, but what it serves isn't the game at all. Its title is "${/<title>([^<]*)/i.exec(page)?.[1].trim() ?? ""}". The host may still be showing its own default page`);
  const live = folder(page), local = existsSync(built) && folder(readFileSync(built, "utf8")); if (local && live !== local) throw new Error(`the live build is ${live}, but dist/ is ${local}`);
  for (const ref of refs) await get(ref);
  const data = code.replace(/src\/main\.js$/, "data/"), { first_level } = JSON.parse(await get(`${data}game.json`)), level = JSON.parse(await get(`${data}levels/${first_level}.json`));
  if (level.id !== first_level) throw new Error(`the first level says it is "${level.id}", not "${first_level}"`);
  if (!(await get("robots.txt")).includes("__usage_ai-training")) throw new Error("robots.txt has lost its rule against AI training");
  return local ? `build ${live}, the same as dist/` : `build ${live}. There is no dist/ to compare it with`;
}
for (const until = Date.now() + Number(patience) * 1000; ;) {
  try { console.log(`PASSED: ${await check()}`); break; }
  catch (e) { const why = e.cause?.code ? `${e.message} (${e.cause.code})` : e.message; if (Date.now() + 5000 > until) { console.error(`FAILED: ${why}`); process.exitCode = 1; break; } console.log(`  not yet: ${why}`); await new Promise((done) => setTimeout(done, 5000)); }
}
