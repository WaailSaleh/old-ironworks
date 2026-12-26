// Builds dist/, the files players need and nothing else: node tools/build.mjs
// src/, data/ and vendor/ go in a folder named after their contents. A new version gets new addresses, so a browser can't mix old files with new ones.
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url)), FOLDERS = ["src", "data", "vendor"], AT_THE_TOP = ["404.html", "robots.txt", "LICENSE"];
const text = (path) => readFileSync(path, "utf8");
const isFile = (path) => existsSync(path) && statSync(path).isFile();

// Every file under a folder, with forward slashes, in the same order on every machine. Hidden files are left out.
export const filesIn = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => relative(dir, join(f.parentPath, f.name)).split(sep).join("/")).filter((f) => !f.split("/").some((part) => part.startsWith("."))).sort();

// The local files a page asks for, as written in it. Links to a page or a spot on the page don't count.
export const pageRefs = (html) => [...html.matchAll(/\s(?:src|href)\s*=\s*["']([^"']+)["']/g)].map((m) => m[1]).filter((ref) => !/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(ref) && ref !== "/");

// Every reference from our own pages, code and styles to a file that isn't there. Vendored code is one bundle that loads nothing.
export function missingFiles(dir) {
  const missing = [], check = (from, ref, base = from) => { const clean = ref.split(/[?#]/)[0], to = clean.startsWith("/") ? join(dir, clean) : join(dir, dirname(base), clean); if (!isFile(to)) missing.push(`${from} asks for ${ref}`); };
  for (const file of filesIn(dir)) {
    if (/(^|\/)vendor\//.test(file)) continue;
    if (file.endsWith(".html")) for (const ref of pageRefs(text(join(dir, file)))) check(file, ref);
    if (file.endsWith(".css")) for (const [, ref] of text(join(dir, file)).matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) if (!ref.startsWith("data:")) check(file, ref);
    if (file.endsWith(".js")) for (const [, ref] of text(join(dir, file)).matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)["']([^"']+)["']/g)) check(file, ref);
  }
  return missing;
}

export function build(out = join(ROOT, "dist"), root = ROOT) {
  const files = FOLDERS.flatMap((folder) => filesIn(join(root, folder)).map((f) => `${folder}/${f}`)), sum = createHash("sha256");
  for (const file of files) { const body = readFileSync(join(root, file)); sum.update(`${file}\0${body.length}\0`).update(body); }
  const home = `assets/${sum.digest("hex").slice(0, 12)}`;
  rmSync(out, { recursive: true, force: true });
  const copy = (from, to = from) => { mkdirSync(dirname(join(out, to)), { recursive: true }); cpSync(join(root, from), join(out, to)); };
  for (const file of files) copy(file, `${home}/${file}`);
  for (const file of AT_THE_TOP) copy(file);
  writeFileSync(join(out, "index.html"), text(join(root, "index.html")).replace(/(\s(?:src|href)\s*=\s*["'])(?:\.?\/)?((?:src|data|vendor)\/)/g, `$1${home}/$2`));
  const missing = missingFiles(out); if (missing.length) throw new Error(`the build is broken:\n${missing.join("\n")}`);
  return { home, files: filesIn(out) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try { const { home, files } = build(); console.log(`Built dist/ with ${files.length} files. The game is in ${home}/`); }
  catch (e) { console.error(`FAILED: ${e.message}`); process.exit(1); }
}
