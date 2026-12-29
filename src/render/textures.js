// The textures, and the few colours that several drawings share. The textures are all drawn in code from one run of made-up numbers. So the order they are asked for in matters: a different order gives different bricks.
import * as THREE from "../../vendor/three/three.min.js";

export const PX = 1 / 19; // one sprite pixel in world units
export const HOT = new THREE.Color("#ff7a1c"), SCORCH = new THREE.Color("#4a1606"), EMBER = new THREE.Color("#c2410c"), METAL = "#8b99a8";
let seed = 7;
export const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
export const pick = (list) => list[Math.floor(rnd() * list.length)];
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function texture(w, h, draw, repeat = true) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const speckle = (g, w, h, colours, n) => { for (let i = 0; i < n; i++) { g.fillStyle = pick(colours); g.fillRect(Math.floor(rnd() * w), Math.floor(rnd() * h), 1 + Math.floor(rnd() * 2), 1); } };

export const paving = () => texture(64, 64, (g, w, h) => {
  g.fillStyle = "#a78e69"; g.fillRect(0, 0, w, h);
  for (let y = 0; y < 64; y += 16) for (let x = (y / 16) % 2 ? -8 : 0; x < 64; x += 16) {
    g.fillStyle = pick(["#d2bc93", "#cbb48a", "#d8c49d", "#c6ae85"]);
    for (const ox of [0, 64]) { g.fillRect(x + ox, y, 15, 15); }
    g.save(); g.fillStyle = "#e2d0ab"; for (const ox of [0, 64]) { g.fillRect(x + ox, y, 15, 1); g.fillRect(x + ox, y, 1, 14); } g.restore();
  }
  speckle(g, w, h, ["#bda57d", "#dfcca6", "#b89f78"], 130);
});
export const bricks = (tones, mortar) => () => texture(64, 64, (g, w, h) => {
  g.fillStyle = mortar; g.fillRect(0, 0, w, h);
  for (let y = 0; y < 64; y += 8) for (let x = (y / 8) % 2 ? -8 : 0; x < 64; x += 16) {
    g.fillStyle = pick(tones);
    for (const ox of [0, 64]) g.fillRect(x + ox, y, 15, 7);
    g.fillStyle = "rgba(255,230,200,.16)"; for (const ox of [0, 64]) g.fillRect(x + ox, y, 15, 1);
  }
});
export const water = () => texture(64, 64, (g, w, h) => {
  g.fillStyle = "#2b8791"; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 46; i++) { g.fillStyle = pick(["#3fa3a8", "#257a86", "#58b8b6", "#2f909a"]); g.fillRect(Math.floor(rnd() * 64), Math.floor(rnd() * 32) * 2, 3 + Math.floor(rnd() * 9), 1); }
});
export const sandy = ([base, ...specks]) => texture(64, 64, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); speckle(g, w, h, specks, 150); g.fillStyle = specks[0]; for (let y = 5; y < 64; y += 13) for (let x = 0; x < 64; x++) if ((x + y * 3) % 32 < 21) g.fillRect(x, (y + Math.round(Math.sin((x / 64) * 6.283 + y) * 2)) % 64, 1, 1); });
export const rusty = () => texture(32, 32, (g, w, h) => { g.fillStyle = "#a34e28"; g.fillRect(0, 0, w, h); speckle(g, w, h, ["#8a3d22", "#c26a34", "#6f3524", "#d88746", "#7c6a62"], 260); });
export const tuft = () => texture(12, 10, (g) => {
  for (const [x, y, c] of [[1, 4, "#6f9440"], [3, 1, "#8fb155"], [5, 3, "#5f8338"], [6, 0, "#9fc063"], [8, 3, "#7ca048"], [10, 5, "#6f9440"]]) { g.fillStyle = c; g.fillRect(x, y, 1, 10 - y); g.fillRect(x + (x < 6 ? -1 : 1), y, 1, 1); }
}, false);
const corners = () => texture(32, 32, (g) => { g.strokeStyle = "#fff"; g.lineWidth = 3; for (const [x, y, a, b] of [[2, 2, 9, 9], [30, 2, -9, 9], [2, 30, 9, -9], [30, 30, -9, -9]]) { g.beginPath(); g.moveTo(x + a, y); g.lineTo(x, y); g.lineTo(x, y + b); g.stroke(); } g.fillStyle = "rgba(255,255,255,.22)"; g.fillRect(3, 3, 26, 26); }, false);
export const glow = () => { const t = texture(4, 64, (g) => { const f = g.createLinearGradient(0, 0, 0, 64); f.addColorStop(0, "rgba(255,226,150,0)"); f.addColorStop(1, "rgba(255,226,150,.85)"); g.fillStyle = f; g.fillRect(0, 0, 4, 64); }, false); t.minFilter = t.magFilter = THREE.LinearFilter; return t; };

// Lay a texture over boxes of any size by world position, so bricks never stretch.
export function worldMapped(options) {
  const m = new THREE.MeshLambertMaterial(options);
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <uv_vertex>", `#include <uv_vertex>
      vec4 wp = vec4(position, 1.0);
      #ifdef USE_INSTANCING
        wp = instanceMatrix * wp;
      #endif
      wp = modelMatrix * wp;
      vMapUv = (abs(normal.y) > 0.5 ? wp.xz : (abs(normal.x) > 0.5 ? wp.zy : wp.xy)) * 0.25;`);
  };
  return m;
}

export const marks0 = corners();
export const pointer = texture(11, 11, (g) => ["..kkkkkkk..", "..kyyyyyk..", "..kyYYYuk..", "..kyYYYuk..", "kkkyYYYukkk", "kyyyYYYuuuk", ".kyYYYYYuk.", "..kyYYYuk..", "...kyYuk...", "....kuk....", ".....k....."].forEach((row, y) => [...row].forEach((c, x) => { if (c !== ".") { g.fillStyle = { k: "#3a1f24", y: "#ffd98a", Y: "#ffc247", u: "#d08a1c" }[c]; g.fillRect(x, y, 1, 1); } })), false);
export const snore = texture(7, 7, (g) => { g.fillStyle = "#3a1f24"; g.fillRect(0, 0, 7, 7); g.fillStyle = "#fff4e2"; g.fillRect(1, 1, 5, 1); g.fillRect(4, 2, 1, 1); g.fillRect(3, 3, 1, 1); g.fillRect(2, 4, 1, 1); g.fillRect(1, 5, 5, 1); }, false);
