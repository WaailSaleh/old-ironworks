// A tiny static server for local play and for the tests: node tests/serve.mjs [port] [--dist]
// With --dist it serves the build, plus tests/ so the scripted player can load.
import http from "node:http";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".ttf": "font/ttf", ".txt": "text/plain; charset=utf-8" };

// swap: { "/data/game.json": () => text } answers those addresses itself, so a draft can be played without registering it.
export function serve(port = 0, { dist = false, swap = {} } = {}) {
  if (dist && !existsSync(join(ROOT, "dist/index.html"))) throw new Error("there is no dist/ yet: run npm run build");
  const server = http.createServer(async (req, res) => {
    const name = decodeURIComponent(new URL(req.url, "http://x").pathname), path = normalize(join(ROOT, dist && !name.startsWith("/tests/") ? "dist" : "", name));
    if (!path.startsWith(ROOT)) return res.writeHead(403).end();
    if (Object.hasOwn(swap, name)) { try { return res.writeHead(200, { "content-type": TYPES[".json"], "cache-control": "no-store" }).end(swap[name]()); } catch (e) { console.error(e.message); return res.writeHead(500).end("draft"); } }
    if (path.endsWith("favicon.ico")) return res.writeHead(204).end();
    try { const body = await readFile(path.endsWith(sep) ? join(path, "index.html") : path); res.writeHead(200, { "content-type": TYPES[extname(path)] ?? (path.endsWith(sep) ? TYPES[".html"] : "application/octet-stream"), "cache-control": "no-store" }).end(body); }
    catch { res.writeHead(404).end("not found"); }
  });
  return new Promise((done, failed) => server.once("error", failed).listen(port, "127.0.0.1", () => done({ url: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() })));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(`Play at ${(await serve(Number(process.argv.slice(2).find((a) => !a.startsWith("--")) ?? 8080), { dist: process.argv.includes("--dist") })).url}`);
