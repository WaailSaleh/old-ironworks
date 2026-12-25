// A tiny static server for local play and for the tests: node tests/serve.mjs [port]
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".ttf": "font/ttf", ".txt": "text/plain; charset=utf-8" };

export function serve(port = 0) {
  const server = http.createServer(async (req, res) => {
    const path = normalize(join(ROOT, decodeURIComponent(new URL(req.url, "http://x").pathname)));
    if (!path.startsWith(ROOT)) return res.writeHead(403).end();
    if (path.endsWith("favicon.ico")) return res.writeHead(204).end();
    try { const body = await readFile(path.endsWith(sep) ? join(path, "index.html") : path); res.writeHead(200, { "content-type": TYPES[extname(path)] ?? (path.endsWith(sep) ? TYPES[".html"] : "application/octet-stream"), "cache-control": "no-store" }).end(body); }
    catch { res.writeHead(404).end("not found"); }
  });
  return new Promise((done) => server.listen(port, "127.0.0.1", () => done({ url: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() })));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(`Play at ${(await serve(Number(process.argv[2] ?? 8080))).url}`);
