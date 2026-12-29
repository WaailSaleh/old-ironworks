import { makePitcher } from "./kiln.js";
import { makeWing } from "./works.js";
// Draws the game state in 3D. Reads the state, never changes it.
import * as THREE from "../vendor/three/three.min.js";
import { toScreen } from "./turn.js";
import { createScenery, underwater, insand, inmine } from "./scenery.js";
import { createRoof, roofed, cutAt, CUTS } from "./roof.js";
import { createCurrents, wired, LIT } from "./currents.js";

const FOV = 28;
const PX = 1 / 19; // one sprite pixel in world units
const HOT = new THREE.Color("#ff7a1c"), SCORCH = new THREE.Color("#4a1606"), METAL = "#8b99a8", METAL_DARK = "#5a6775", RUST = "#b0532a", HOLLOW = ["#75697a", "#6b6070", "#7d7183"]; // a hollow is darker than the ground round it, since you can't climb out
const SOOT = "#4a4157"; // SOOT: walls that stand in the dark

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const pick = (list) => list[Math.floor(rnd() * list.length)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function texture(w, h, draw, repeat = true) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const speckle = (g, w, h, colours, n) => { for (let i = 0; i < n; i++) { g.fillStyle = pick(colours); g.fillRect(Math.floor(rnd() * w), Math.floor(rnd() * h), 1 + Math.floor(rnd() * 2), 1); } };

const paving = () => texture(64, 64, (g, w, h) => {
  g.fillStyle = "#a78e69"; g.fillRect(0, 0, w, h);
  for (let y = 0; y < 64; y += 16) for (let x = (y / 16) % 2 ? -8 : 0; x < 64; x += 16) {
    g.fillStyle = pick(["#d2bc93", "#cbb48a", "#d8c49d", "#c6ae85"]);
    for (const ox of [0, 64]) { g.fillRect(x + ox, y, 15, 15); }
    g.save(); g.fillStyle = "#e2d0ab"; for (const ox of [0, 64]) { g.fillRect(x + ox, y, 15, 1); g.fillRect(x + ox, y, 1, 14); } g.restore();
  }
  speckle(g, w, h, ["#bda57d", "#dfcca6", "#b89f78"], 130);
});
const bricks = (tones, mortar) => () => texture(64, 64, (g, w, h) => {
  g.fillStyle = mortar; g.fillRect(0, 0, w, h);
  for (let y = 0; y < 64; y += 8) for (let x = (y / 8) % 2 ? -8 : 0; x < 64; x += 16) {
    g.fillStyle = pick(tones);
    for (const ox of [0, 64]) g.fillRect(x + ox, y, 15, 7);
    g.fillStyle = "rgba(255,230,200,.16)"; for (const ox of [0, 64]) g.fillRect(x + ox, y, 15, 1);
  }
});
const water = () => texture(64, 64, (g, w, h) => {
  g.fillStyle = "#2b8791"; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 46; i++) { g.fillStyle = pick(["#3fa3a8", "#257a86", "#58b8b6", "#2f909a"]); g.fillRect(Math.floor(rnd() * 64), Math.floor(rnd() * 32) * 2, 3 + Math.floor(rnd() * 9), 1); }
});
const sandy = ([base, ...specks]) => texture(64, 64, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); speckle(g, w, h, specks, 150); g.fillStyle = specks[0]; for (let y = 5; y < 64; y += 13) for (let x = 0; x < 64; x++) if ((x + y * 3) % 32 < 21) g.fillRect(x, (y + Math.round(Math.sin((x / 64) * 6.283 + y) * 2)) % 64, 1, 1); });
const rusty = () => texture(32, 32, (g, w, h) => { g.fillStyle = "#a34e28"; g.fillRect(0, 0, w, h); speckle(g, w, h, ["#8a3d22", "#c26a34", "#6f3524", "#d88746", "#7c6a62"], 260); });
const tuft = () => texture(12, 10, (g) => {
  for (const [x, y, c] of [[1, 4, "#6f9440"], [3, 1, "#8fb155"], [5, 3, "#5f8338"], [6, 0, "#9fc063"], [8, 3, "#7ca048"], [10, 5, "#6f9440"]]) { g.fillStyle = c; g.fillRect(x, y, 1, 10 - y); g.fillRect(x + (x < 6 ? -1 : 1), y, 1, 1); }
}, false);
const corners = () => texture(32, 32, (g) => { g.strokeStyle = "#fff"; g.lineWidth = 3; for (const [x, y, a, b] of [[2, 2, 9, 9], [30, 2, -9, 9], [2, 30, 9, -9], [30, 30, -9, -9]]) { g.beginPath(); g.moveTo(x + a, y); g.lineTo(x, y); g.lineTo(x, y + b); g.stroke(); } g.fillStyle = "rgba(255,255,255,.22)"; g.fillRect(3, 3, 26, 26); }, false);
const glow = () => { const t = texture(4, 64, (g) => { const f = g.createLinearGradient(0, 0, 0, 64); f.addColorStop(0, "rgba(255,226,150,0)"); f.addColorStop(1, "rgba(255,226,150,.85)"); g.fillStyle = f; g.fillRect(0, 0, 4, 64); }, false); t.minFilter = t.magFilter = THREE.LinearFilter; return t; };

// Lay a texture over boxes of any size by world position, so bricks never stretch.
function worldMapped(options) {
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

// looks: the colours in data/looks.json. A level with a camera of its own is only a picture: nobody plays there.
export function createView(canvas, game, art, startAngle, looks, people = {}) {
  const { level, state } = game, STEP = game.metrics.world.step_height, CAMERA = game.metrics.camera, radians = (degrees) => (degrees * Math.PI) / 180;
  const look = { ...looks.bricks, chimneys: !game.level.look, ...looks[game.level.look] }, still = game.level.camera, moving = []; // moving: scenery that changes with time
  let angle = CAMERA.angles[startAngle] ? startAngle : CAMERA.start, tilt = radians(CAMERA.angles[angle]); // how far the camera looks down
  let view = tilt; // the tilt you're looking with right now, which a talk can change
  let turns = 0, quarter = 0, yaw = 0; // how far round it has gone: quarter turns asked for, the one in use (0 to 3), and where it is on the way there
  const right = { x: 1, z: 0 }, near = { x: 0, z: 1 }; // across the screen and towards the camera, in the world
  const tall = () => 1 / Math.cos(view); // sprites stand upright, so stretch them to look square from the tilted camera
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), haze = new THREE.Color(look.haze);
  scene.background = haze; scene.fog = new THREE.Fog(haze, 24, 62);
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, look.far ?? 120);

  const sun = new THREE.DirectionalLight(...look.sun);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 13, bottom: -13, near: 1, far: 50 });
  scene.add(sun, sun.target, new THREE.HemisphereLight(...look.sky));

  const box = new THREE.BoxGeometry(1, 1, 1), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = (x, y, z) => new THREE.Vector3(x, y, z);
  const yOf = (steps) => steps * STEP;
  const lambert = (color, more = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...more });

  function boxes(list, material, { cast = true } = {}) {
    if (!list.length) return null;
    const mesh = new THREE.InstancedMesh(box, material, list.length);
    list.forEach((b, i) => { mesh.setMatrixAt(i, M4.compose(V(b.x, b.y, b.z), Q.identity(), V(b.w, b.h, b.d))); mesh.setColorAt(i, new THREE.Color(b.tint ?? "#ffffff")); });
    mesh.castShadow = cast; mesh.receiveShadow = true; mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  }
  const column = (cell, from, to, more = {}) => ({ x: cell.x, z: cell.z, y: (from + to) / 2, h: to - from, w: 1, d: 1, ...more });

  // ----- the ground, walls and water -----
  const BASE = -1.7, canalY = {}, floors = [], bodies = [], pools = [], walls = [], caps = [], tufts = [], bits = [];
  const north = (c) => level.cells[c.i - level.cols], AWAY = [[0, -1], [-1, 0], [0, 1], [1, 0]], cuts = []; // AWAY: one cell away from the camera, for each quarter turn
  const cellAt = (c, r) => (c < 0 || r < 0 || c >= level.cols || r >= level.rows ? null : level.cells[r * level.cols + c]);
  function cutFor(cell, q) { // seen from another side, a different wall is in front, and it can be a few cells thick
    for (let k = 1; k <= 3; k++) { const n = cellAt(cell.c + AWAY[q][0] * k, cell.r + AWAY[q][1] * k); if (n && n.kind !== "wall") return Math.min(yOf(cell.height), yOf(n.height) + 0.2); }
    return yOf(cell.height);
  }
  for (const cell of level.cells) {
    const surface = yOf(cell.height);
    if (cell.kind === "wall") {
      const n = north(cell), open = n && n.kind !== "wall" && n.kind !== "study";
      if (open && n.kind === "gap") { walls.push(column(cell, BASE, yOf(n.height) - 0.62)); continue; }
      const topY = open ? yOf(n.height) + 0.2 : surface; // walls in front of you are cut low, so they never hide you
      cuts.push({ cell, wall: walls.length, cap: caps.length, now: topY, tops: [topY, ...[1, 2, 3].map((q) => cutFor(cell, q))], holds: level.ceiling === null ? [] : CUTS.map((_, i) => roofed(level, cell.c, cell.r, i)) }); // holds: when it holds up the roof, so has to reach it
      walls.push(column(cell, BASE, topY, { tint: cell.patch ? "#a14d35" : cell.gloom ? SOOT : pick(look.wall) }));
      caps.push({ x: cell.x, z: cell.z, y: topY + 0.06, w: 1.07, h: 0.13, d: 1.07, tint: cell.patch ? "#dd8a4d" : cell.gloom ? SOOT : pick(look.cap) });
    } else if (cell.kind === "gap") {
      canalY[cell.i] = surface - 0.5;
      bodies.push(column(cell, BASE, surface - 1.1, { tint: "#8b7a6a" }));
    } else if (cell.kind === "pit") walls.push(column(cell, BASE, BASE + 0.45, { tint: "#3a2432" })); // dark, so it doesn't look like somewhere to swim
    else {
      if (cell.wet || (level.water !== null && cell.kind === "study" && cell.height < level.water)) pools.push(cell);
      bodies.push(column(cell, BASE, surface - 0.16));
      floors.push(column(cell, surface - 0.16, surface, { tint: cell.patch ? "#99604b" : cell.hazard === "hollow" ? pick(HOLLOW) : cell.moss ? "#c5d39a" : pick(look.floor) }));
      if (cell.patch) {
        // The same flecks on every face of a patch, legible against the pale ground.
        for (let i = 0; i < 12; i++) bits.push({ x: cell.x + (rnd() - .5) * .9, z: cell.z + (rnd() - .5) * .9,
          y: surface + .024, w: .05 + rnd() * .11, h: .045, d: .06 + rnd() * .08, tint: pick(["#583941", "#f6b25a", "#ffd583", "#915047"]) });
      } else if (cell.moss && !cell.gloom) for (let i = 0; i < 4; i++) tufts.push([cell.x + (i % 2 ? 0.24 : -0.24) + (rnd() - 0.5) * 0.3, surface, cell.z + (i > 1 ? 0.24 : -0.24) + (rnd() - 0.5) * 0.3, 0.8 + rnd() * 0.45]);
      else if (rnd() < 0.16) bits.push({ x: cell.x + (rnd() - 0.5) * 0.7, z: cell.z + (rnd() - 0.5) * 0.7, y: surface + 0.04, w: 0.1 + rnd() * 0.12, h: 0.09, d: 0.1 + rnd() * 0.08, tint: pick(["#a65a44", "#b9a27c", "#8f7b5e"]) });
    }
  }
  // A pale kerb along every ledge and shade along the foot of every rise, so heights read at a glance.
  const kerbs = [], shade = [];
  for (const cell of level.cells) if (cell.kind !== "wall" && cell.kind !== "gap" && cell.kind !== "pit") for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const n = level.cells[(cell.r + dr) * level.cols + cell.c + dc]; if (!n || n.c !== cell.c + dc) continue;
    const y = yOf(cell.height), drop = n.kind === "pit" ? 1 : n.kind !== "wall" && n.kind !== "gap" ? cell.height - n.height : 0;
    if (drop >= 0.5 && !cell.wet) kerbs.push({ x: cell.x + dc * 0.44, z: cell.z + dr * 0.44, y: y + 0.03, w: dc ? 0.13 : 1, h: 0.1, d: dr ? 0.13 : 1, tint: n.kind === "pit" ? "#d9503a" : n.hazard === "hollow" && !cell.hazard ? "#e08a35" : look.kerb }); // red along a pit: from the side, a pit and a step down look the same
    if (n.kind === "wall" ? dr < 1 || n.height > cell.height : drop <= -0.5) shade.push([cell.x + dc * 0.5, y + 0.012, cell.z + dr * 0.5, Math.atan2(-dc, -dr)]);
  }
  boxes(kerbs, lambert("#ffffff"));
  if (shade.length) {
    const g = new THREE.PlaneGeometry(1, 0.42); g.translate(0, -0.21, 0); g.rotateX(-Math.PI / 2);
    const map = texture(4, 32, (c) => { const f = c.createLinearGradient(0, 0, 0, 32); f.addColorStop(0, "rgba(58,28,34,.6)"); f.addColorStop(1, "rgba(58,28,34,0)"); c.fillStyle = f; c.fillRect(0, 0, 4, 32); }, false);
    const mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }), shade.length), up = V(0, 1, 0);
    shade.forEach(([x, y, z, a], i) => mesh.setMatrixAt(i, M4.compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(up, a), V(1, 1, 1)))); mesh.frustumCulled = false; mesh.renderOrder = 1; scene.add(mesh);
  }
  const brick = look.wall_grain ? sandy(look.wall_grain) : bricks(["#a9584a", "#9b4c40", "#b56553", "#8f473d", "#a25245"], "#7a5146")();
  const earth = look.earth ? sandy(look.earth) : bricks(["#a3886a", "#96795c", "#ae9476"], "#7d6550")();
  boxes(floors, worldMapped({ map: look.grain ? sandy(look.grain) : paving() })); boxes(bodies, worldMapped({ map: earth })); const wallMesh = boxes(walls, worldMapped({ map: brick })), capMesh = boxes(caps, lambert("#ffffff")); boxes(bits, lambert("#ffffff"));

  function cutWalls(ease) { // slide each wall to the height it needs from this side
    let moved = false;
    for (const w of cuts) {
      const to = w.holds[cutAt(yaw)] ? yOf(level.ceiling) - 0.13 : w.tops[quarter]; if (w.now === to) continue;
      w.now = ease >= 1 || Math.abs(to - w.now) < 0.01 ? to : w.now + (to - w.now) * ease; moved = true;
      wallMesh.setMatrixAt(w.wall, M4.compose(V(w.cell.x, (BASE + w.now) / 2, w.cell.z), Q.identity(), V(1, w.now - BASE, 1))); capMesh.setMatrixAt(w.cap, M4.compose(V(w.cell.x, w.now + 0.06, w.cell.z), Q.identity(), V(1.07, 0.13, 1.07)));
    }
    if (moved) wallMesh.instanceMatrix.needsUpdate = capMesh.instanceMatrix.needsUpdate = true;
  }

  const waves = [];
  const flow = (w, d, x, y, z, speed, tint) => {
    const map = water(); map.repeat.set(w / 4, d / 4);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshLambertMaterial({ map, color: tint, emissive: "#0d4a50", emissiveIntensity: 0.35 }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; scene.add(m); waves.push({ map, ...speed });
    return m;
  };
  if (look.outside) { // dry land all round
    const map = sandy(look.outside); map.repeat.set(0.25, 0.25); const a = level.cols / 2 - 0.05, b = level.rows / 2 - 0.05, land = new THREE.Shape([[-250, -250], [250, -250], [250, 250], [-250, 250]].map(([x, y]) => new THREE.Vector2(x, y)));
    if (level.water !== null) land.holes.push(new THREE.Path([[-a, -b], [-a, b], [a, b], [a, -b]].map(([x, y]) => new THREE.Vector2(x, y)))); // it mustn't cover the water
    const m = new THREE.Mesh(new THREE.ShapeGeometry(land), new THREE.MeshLambertMaterial({ map })); m.rotation.x = -Math.PI / 2; m.position.set(level.cols / 2, look.outside_at, level.rows / 2); m.receiveShadow = true; scene.add(m);
  } else flow(180, 180, level.cols / 2, BASE + 0.35, level.rows / 2, { x: 0.02, y: 0.012 }, look.sea);
  for (const [c0, r0, c1, r1] of level.puddles) { // a thin sheet of water with a damp edge
    const w = c1 - c0 + 1, d = r1 - r0 + 1, x = c0 + w / 2, z = r0 + d / 2, y = yOf(cellAt(c0, r0).height), damp = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.02, d - 0.02), new THREE.MeshLambertMaterial({ color: "#6f6a5c", transparent: true, opacity: 0.45, depthWrite: false }));
    damp.rotation.x = -Math.PI / 2; damp.position.set(x, y + 0.012, z); scene.add(damp); flow(w - 0.22, d - 0.22, x, y + 0.022, z, { x: 0.015, y: 0.02 }, "#dffaf4");
  }
  let tug = 0;
  createScenery({ scene, level, yOf, cellAt, moving, tug: () => Math.sin(tug * Math.PI), wind: game.wind, seen: (id) => state.seen.includes(id), player: () => state.player });
  const gaps = level.cells.filter((c) => c.kind === "gap");
  if (gaps.length) {
    const x0 = Math.min(...gaps.map((g) => g.c)), x1 = Math.max(...gaps.map((g) => g.c)) + 1, z0 = Math.min(...gaps.map((g) => g.r)), z1 = Math.max(...gaps.map((g) => g.r)) + 1, y = canalY[gaps[0].i];
    flow(x1 - x0, z1 - z0 + 1.02, (x0 + x1) / 2, y, (z0 + z1 + 1.02) / 2, { x: 0, y: 0.22 }, "#e6fbf6");
    const map = water(); map.repeat.set((x1 - x0) / 4, 0.55);
    const fall = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y - BASE), new THREE.MeshLambertMaterial({ map, color: "#ffffff", emissive: "#5fb7b5", emissiveIntensity: 0.35 }));
    fall.position.set((x0 + x1) / 2, (y + BASE) / 2 + 0.02, z1 + 1.03); scene.add(fall); waves.push({ map, x: 0, y: 0.9 });
  }
  const fronts = []; // one for each quarter turn
  if (pools.length) for (let q = 0; q < 4; q++) { // water you can swim in: a surface you can see through, and a clear front where the near wall is cut away
    const top = yOf(level.water), [ax, az] = AWAY[q], spots = [], uvs = [], quad = (a, b, c, d) => { for (const [x, y, z, u, v] of [a, b, c, a, c, d]) { spots.push(x, y, z); uvs.push(u / 4, v / 4); } };
    for (const { c, r, height } of pools) {
      quad([c, top, r + 1, c, -r - 1], [c + 1, top, r + 1, c + 1, -r - 1], [c + 1, top, r, c + 1, -r], [c, top, r, c, -r]);
      const low = yOf(height); if (cellAt(c - ax, r - az)?.kind !== "wall") continue;
      const mx = c + 0.5 - ax / 2, mz = r + 0.5 - az / 2, x0 = mx - Math.abs(az) / 2, x1 = mx + Math.abs(az) / 2, z0 = mz - Math.abs(ax) / 2, z1 = mz + Math.abs(ax) / 2, u0 = ax ? z0 : x0, u1 = u0 + 1;
      quad([x0, low, z0, u0, low], [x1, low, z1, u1, low], [x1, top, z1, u1, top], [x0, top, z0, u0, top]);
    }
    const g = new THREE.BufferGeometry(), map = water(); g.setAttribute("position", new THREE.Float32BufferAttribute(spots, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide })); m.renderOrder = 4; m.visible = q === 0; fronts.push(m); scene.add(m); waves.push({ map, x: 0.03, y: 0.02 });
  }
  if (tufts.length) {
    const g = new THREE.PlaneGeometry(0.46, 0.38); g.translate(0, 0.19, 0);
    const mesh = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ map: tuft(), alphaTest: 0.5, side: THREE.DoubleSide }), tufts.length * 2), up = V(0, 1, 0);
    tufts.forEach(([x, y, z, s], i) => [0, 1].forEach((k) => mesh.setMatrixAt(i * 2 + k, M4.compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(up, k ? 0.9 : -0.5), V(s, s * tall() * 0.8, s)))));
    mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh);
  }

  // ----- the dark, and the lamp you carry through it -----
  // The dark is one flat sheet over the ground that hides pits, and it opens round your lamp. That costs almost nothing.
  // On a device that keeps up, a real light joins in and colours the walls. setQuality takes it away again on a slow one.
  const lantern = game.powers.includes("lamp") && !still ? carryLamp() : null;
  function darkness() {
    const spots = [], quad = (...p) => { for (const i of [0, 1, 2, 0, 2, 3]) spots.push(...p[i]); };
    for (const c of level.gloomy) {
      const { c: x, r: z } = c, y = yOf(c.height) + 0.12; quad([x, y, z + 1], [x + 1, y, z + 1], [x + 1, y, z], [x, y, z]);
      for (const [dc, dr] of AWAY) { const n = cellAt(x + dc, z + dr); if (!n || n.kind === "wall" || n.height >= c.height) continue; const low = yOf(n.height) + 0.1, mx = c.x + dc * 0.52, mz = c.z + dr * 0.52, ax = dr * 0.5, az = dc * 0.5; quad([mx - ax, low, mz - az], [mx + ax, low, mz + az], [mx + ax, y, mz + az], [mx - ax, y, mz - az]); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(spots, 3));
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { at: { value: new THREE.Vector3() }, see: { value: game.metrics.powers.lamp.see }, on: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: "varying vec3 spot; void main() { spot = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform vec3 at; uniform float see; uniform float on; varying vec3 spot; void main() { float far = mix(1.0, smoothstep(see * 0.6, see, distance(spot.xz, at.xz)), on); gl_FragColor = vec4(mix(vec3(0.42, 0.24, 0.02), vec3(0.018, 0.012, 0.035), far), mix(0.34, 1.0, far)); }",
    })); m.frustumCulled = false; m.renderOrder = 1; scene.add(m); return m.material.uniforms;
  }
  function carryLamp() {
    const g = new THREE.Group(), glass = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.24, 8), new THREE.MeshBasicMaterial({ color: "#ffd84a", toneMapped: false })), dark = new THREE.MeshLambertMaterial({ color: "#4b4654" });
    for (const y of [-0.15, 0.15]) { const o = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.06, 8), dark); o.position.y = y; g.add(o); }
    const map = texture(64, 64, (c) => { const f = c.createRadialGradient(32, 32, 2, 32, 32, 32); f.addColorStop(0, "rgba(255,214,80,.75)"); f.addColorStop(0.35, "rgba(255,196,50,.22)"); f.addColorStop(1, "rgba(255,190,40,0)"); c.fillStyle = f; c.fillRect(0, 0, 64, 64); }, false); map.minFilter = map.magFilter = THREE.LinearFilter;
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false })); halo.renderOrder = 6;
    g.add(glass, halo); g.visible = false; scene.add(g); const light = new THREE.PointLight("#ffc83a", 0, game.metrics.powers.lamp.see * 1.7, 1.2); scene.add(light);
    return { g, halo, light, on: state.lit ? 1 : 0 };
  }
  const gloom = level.gloomy.length ? darkness() : null;
  function drawLamp(dt, time, x, y, z) {
    if (gloom) { gloom.at.value.set(x, y, z); gloom.on.value = lantern?.on ?? 0; } if (!lantern) return;
    lantern.on = clamp(lantern.on + (state.lit ? 3 : -3) * dt, 0, 1); const k = lantern.on, sway = calm ? 0 : Math.sin(time * 3) * 0.03;
    lantern.g.visible = k > 0; lantern.g.scale.setScalar(Math.max(0.01, k)); lantern.g.position.set(x + right.x * 0.46 + near.x * 0.12, y + 0.95 + sway, z + right.z * 0.46 + near.z * 0.12);
    lantern.halo.rotation.set(-view, yaw, 0, "YXZ"); lantern.light.intensity = 9 * k; lantern.light.position.set(x + near.x * 0.5, y + 1.3, z + near.z * 0.5);
  }

  const roof = level.ceiling === null ? null : createRoof({ scene, level, under: yOf(level.ceiling), worldMapped, texture });

  // ----- chimneys behind the north wall, for a skyline -----
  const chimneys = (look.chimneys ? [[level.cols * 0.29, 5.3], [level.cols * 0.61, 6.4]] : []).map(([x, top]) => {
    const stack = boxes([{ x, z: 0.1, y: (BASE + top) / 2, w: 1.25, h: top - BASE, d: 1.25 }], worldMapped({ map: brick })), rim = boxes([{ x, z: 0.1, y: top + 0.1, w: 1.5, h: 0.26, d: 1.5, tint: "#d8c096" }, { x, z: 0.1, y: top - 0.55, w: 1.36, h: 0.16, d: 1.36, tint: "#d8c096" }], lambert("#ffffff"));
    return { x, y: top + 0.3, z: 0.1, show: (on) => (stack.visible = rim.visible = on) };
  });

  // ----- things to study -----
  const part = (group, w, h, d, x, y, z, material) => { const m = new THREE.Mesh(box, material); m.scale.set(w, h, d); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; group.add(m); return m; };
  const rust = rusty(), fires = [];
  const shapes = {
    rock: (g) => { // a lump of raw rock with metal in it
      const rock = lambert("#7a4a40"), dark = lambert("#5d3833"), fleck = lambert("#2b2832", { emissive: "#0c0a12" }), glint = lambert("#dfe8ee", { emissive: "#59636c" });
      for (const [r, x, y, z, m] of [[0.46, -0.05, 0.36, 0, rock], [0.3, 0.34, 0.24, 0.16, dark], [0.25, -0.36, 0.2, 0.22, dark], [0.22, 0.08, 0.74, -0.06, rock]]) { const o = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), m); o.position.set(x, y, z); o.rotation.set(r * 9, r * 5, r * 7); o.castShadow = o.receiveShadow = true; g.add(o); }
      for (const [x, y, z] of [[0.05, 0.5, 0.36], [-0.2, 0.3, 0.4], [0.36, 0.34, 0.38], [0.14, 0.82, 0.13], [-0.36, 0.3, 0.42]]) { part(g, 0.14, 0.11, 0.07, x, y, z, fleck).rotation.z = x * 3; part(g, 0.04, 0.03, 0.03, x - 0.03, y + 0.03, z + 0.035, glint); }
    },
    hearth: (g) => { // a hearth with a bar of hot metal in it
      const stone = worldMapped({ map: bricks(["#6b5a58", "#5d4d4c", "#776563"], "#453838")() }), fire = new THREE.MeshBasicMaterial({ color: "#ff9a3c" });
      part(g, 1, 0.78, 0.86, 0, 0.39, -0.05, stone); part(g, 1.08, 0.12, 0.96, 0, 0.82, -0.05, lambert("#8a7672")); part(g, 0.5, 1.5, 0.42, -0.2, 1.5, -0.24, stone); part(g, 0.6, 0.12, 0.52, -0.2, 2.28, -0.24, lambert("#8a7672"));
      part(g, 0.52, 0.4, 0.05, 0, 0.36, 0.385, fire); part(g, 0.6, 0.07, 0.12, 0, 0.6, 0.4, lambert("#4a3c3c"));
      for (const [x, z] of [[0.24, 0.1], [0.36, -0.12], [0.16, -0.06], [0.38, 0.16]]) part(g, 0.13, 0.1, 0.13, x, 0.92, z, fire);
      part(g, 0.09, 0.07, 0.62, 0.12, 0.34, 0.6, new THREE.MeshBasicMaterial({ color: "#ffd27a" }));
      const light = new THREE.PointLight("#ff8a35", 6, 6.5, 1.6); light.position.set(0, 0.7, 0.9); g.add(light); fires.push({ light, fire, x: 0, z: 0, g });
    },
    girder: (g) => { // a snapped, rusted girder
      const m = new THREE.MeshLambertMaterial({ map: rust }), girder = (len) => { const b = new THREE.Group(); part(b, 0.1, len, 0.34, 0, len / 2, 0, m); part(b, 0.42, len, 0.09, 0, len / 2, 0.17, m); part(b, 0.42, len, 0.09, 0, len / 2, -0.17, m); return b; };
      const a = girder(1.65); a.rotation.z = -0.24; a.position.set(-0.24, -0.04, -0.08); const b = girder(0.95); b.rotation.set(0.1, 0.5, 1.45); b.position.set(0.46, 0.2, 0.26); g.add(a, b);
      part(g, 0.7, 0.06, 0.5, 0.05, 0.03, 0.12, lambert("#8a4527"));
    },
    vein: (g) => { // a dark, shiny seam in a lump of rock, with flakes that have slid off it
      const rock = lambert("#8f8377"), pale = lambert("#a5988a"), seam = lambert("#3a3d47", { emissive: "#0b0c10" }), shine = lambert("#9aa2b1", { emissive: "#2b2f38" });
      for (const [w, h, d, x, y, z, m, t] of [[0.42, 1.25, 0.66, -0.36, 0.62, -0.05, rock, 0.06], [0.4, 1.05, 0.62, 0.37, 0.52, -0.02, pale, -0.07], [0.3, 0.5, 0.5, -0.3, 0.25, 0.22, pale, 0.1]]) part(g, w, h, d, x, y, z, m).rotation.z = t;
      for (let i = 0; i < 6; i++) { part(g, 0.36 - i * 0.02, 0.17, 0.62 - i * 0.03, 0.02 + (i % 2 ? 0.03 : -0.03), 0.1 + i * 0.185, 0.04, seam).rotation.z = 0.14; part(g, 0.3 - i * 0.02, 0.025, 0.02, 0.02, 0.17 + i * 0.185, 0.36 - i * 0.015, shine).rotation.z = 0.14; }
      for (const [x, z, a] of [[0.12, 0.5, 0.3], [-0.12, 0.56, 1.1], [0.32, 0.46, 2]]) part(g, 0.22, 0.035, 0.14, x, 0.03, z, x > 0.2 ? shine : seam).rotation.y = a;
    },
    crystal: (g) => { // a clear, eight-sided stone, stuck in dark rock full of broken bits
      const dark = lambert("#4a5358"), deep = lambert("#39424a"), bit = lambert("#8a7a5e"), green = lambert("#5f7a5a"), gem = lambert("#dffaff", { emissive: "#4c8a99" }), glint = new THREE.MeshBasicMaterial({ color: "#ffffff" });
      for (const [r, x, y, z, m] of [[0.5, 0, 0.3, -0.12, dark], [0.32, -0.4, 0.2, 0.08, deep], [0.3, 0.42, 0.2, 0.02, deep]]) { const o = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), m); o.position.set(x, y, z); o.rotation.set(r * 7, r * 5, 0); o.castShadow = o.receiveShadow = true; g.add(o); }
      for (const [x, y, z, m] of [[-0.3, 0.42, 0.28, bit], [0.34, 0.34, 0.3, green], [-0.08, 0.2, 0.42, bit], [0.16, 0.12, 0.44, green], [-0.52, 0.2, 0.32, green]]) part(g, 0.11, 0.09, 0.09, x, y, z, m).rotation.z = x * 5;
      const o = new THREE.Mesh(new THREE.OctahedronGeometry(0.3, 0), gem); o.position.set(0, 0.82, 0.1); o.rotation.set(0.15, 0.5, 0.12); o.scale.y = 1.15; o.castShadow = true; g.add(o); part(g, 0.05, 0.12, 0.02, -0.09, 0.93, 0.33, glint).rotation.z = 0.5;
    },
    log: (g) => { // half buried in dried mud: white ash where the air got in, and still black where it was sealed
      const char = lambert("#2a2528"), crack = lambert("#4b4347"), ash = lambert("#e4dfd8"), mud = lambert("#a0764e"), dry = lambert("#b98d62"), lie = new THREE.Group();
      const trunk = (r, l, x, m) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, 8), m); o.rotation.z = Math.PI / 2; o.position.x = x; o.castShadow = o.receiveShadow = true; lie.add(o); };
      trunk(0.27, 0.75, 0.05, char); trunk(0.235, 0.34, -0.48, ash); trunk(0.28, 0.05, -0.12, crack); trunk(0.28, 0.05, 0.16, crack); lie.position.set(0, 0.42, 0.12); lie.rotation.set(0, 0.28, 0.12); g.add(lie);
      for (const [r, x, y, z, m] of [[0.44, 0.42, 0.14, 0.02, mud], [0.34, 0.58, 0.3, -0.08, dry], [0.3, 0.02, 0.05, -0.26, mud], [0.24, 0.16, 0.04, 0.4, dry]]) { const o = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), m); o.position.set(x, y, z); o.scale.y = 0.75; o.castShadow = o.receiveShadow = true; g.add(o); }
      for (const [x, z] of [[-0.62, 0.42], [-0.46, 0.52], [-0.74, 0.3]]) part(g, 0.13, 0.05, 0.1, x, 0.03, z, ash);
    },
    ...underwater(moving), ...insand(),
    ...inmine(), ...wired(),
  }, models = ["rock", "hearth", "girder"];
  const studies = level.studies.map((s, i) => {
    const g = new THREE.Group(); (shapes[s.layer.model] ?? shapes[models[i % models.length]])(g); // a material can name a model, or take the next one
    g.position.set(s.x, yOf(s.cell.height), s.z); scene.add(g);
    if (look.glow) { const light = new THREE.PointLight(look.glow, 5, 4.5, 1.4); light.position.set(s.x, yOf(s.cell.height) + 1.1, s.z + 0.9); scene.add(light); } // in the dark, what you can study has a light of its own
    const mats = new Set(); g.traverse((o) => o.material?.emissive && mats.add(o.material));
    return { ...s, g, mats: [...mats].map((m) => ({ m, from: m.emissive.clone(), cold: m.color.clone() })), heat: 0, shake: 0 };
  });

  // ----- the gate and the way out -----
  const gateCells = level.cells.filter((c) => c.kind === "gate"), bars = new THREE.Group(), barMat = new THREE.MeshLambertMaterial({ map: rust }), barLight = new THREE.MeshLambertMaterial({ map: rust, color: "#b9c6d2" });
  for (const c of gateCells) {
    const y = yOf(c.height);
    for (let i = 0; i < 4; i++) { part(bars, 0.09, 1.75, 0.09, c.x - 0.375 + i * 0.25, y + 0.87, c.z + 0.2, i % 2 ? barMat : barLight); const tip = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.24, 4), barLight); tip.position.set(c.x - 0.375 + i * 0.25, y + 1.86, c.z + 0.2); tip.castShadow = true; bars.add(tip); }
    for (const h of [0.35, 1.0, 1.55]) part(bars, 1, 0.13, 0.14, c.x, y + h, c.z + 0.2, barMat);
  }
  scene.add(bars);
  const exits = still ? [] : level.cells.filter((c) => c.exit); let beam = null, beamLight = null;
  if (exits.length) {
    const x = exits.reduce((a, c) => a + c.x, 0) / exits.length, e = exits[0], w = exits.length;
    beam = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.98, 2.9), new THREE.MeshBasicMaterial({ map: glow(), depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); beam.renderOrder = 1; // before the sprites, so it never washes them out
    beam.position.set(x, yOf(e.height) + 1.45, e.z + 0.1); scene.add(beam);
    const l = new THREE.PointLight("#ffd98a", 7, 6, 1.5); l.position.set(x, yOf(e.height) + 1.2, e.z + 0.6); scene.add(l); beamLight = l;
  }

  // ----- flames, plants and cracked walls -----
  const licks = [], growth = [], cracked = [], plugs = [], timbers = [], doors = [];
  for (const c of level.cells) {
    if (!["fire", "vine", "crack", "plug", "timber", "brittle", "scald", "frozen"].includes(c.kind)) continue;
    const g = new THREE.Group(); g.position.set(c.x, yOf(c.height), c.z); scene.add(g);
    if (c.kind === "fire") {
      const metal = lambert("#4b3f49"), rim = lambert("#7a6672"), bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.26, 0.3, 8), metal), lip = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.08, 8), rim); bowl.position.y = 0.55; lip.position.y = 0.7; bowl.castShadow = lip.castShadow = true; g.add(bowl, lip); part(g, 0.16, 0.42, 0.16, 0, 0.21, 0, metal); part(g, 0.5, 0.08, 0.5, 0, 0.04, 0, rim);
      for (const [r, h, x, z, colour] of [[0.3, 0.85, 0, 0, "#ff8a2b"], [0.18, 0.6, 0.17, 0.08, "#ffb03c"], [0.17, 0.55, -0.17, 0.06, "#ffb03c"], [0.15, 0.5, 0, 0.12, "#fff1c4"]]) { const cone = new THREE.ConeGeometry(r, h, 6); cone.translate(0, h / 2, 0); const m = new THREE.Mesh(cone, new THREE.MeshBasicMaterial({ color: colour })); m.position.set(x, 0.7, z); m.userData.cell = c; g.add(m); licks.push(m); }
      const light = new THREE.PointLight("#ff8a35", 6, 6.5, 1.6); light.position.set(0, 1.4, 0.3); g.add(light); fires.push({ light, g, cell: c });
    } else if (c.kind === "vine") {
      const stem = lambert("#3f7a3c"), leaf = lambert("#64a848"), pale = lambert("#8cc65a"), mats = [stem, leaf, pale].map((m) => ({ m, from: m.color.clone() }));
      for (let i = 0; i < 6; i++) { const x = (i % 3 - 1) * 0.32 + (rnd() - 0.5) * 0.12, z = (i > 2 ? 0.22 : -0.22) + (rnd() - 0.5) * 0.12, h = (c.wet ? (yOf(level.water) - yOf(c.height)) * 0.8 : 1.1) + rnd() * 0.6; part(g, 0.09, h, 0.09, x, h / 2, z, stem).rotation.z = (rnd() - 0.5) * 0.35; for (let k = 0, most = c.wet ? 6 : 3; k < most; k++) { const o = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17 + rnd() * 0.1, 0), k % 2 ? pale : leaf); o.position.set(x + (rnd() - 0.5) * 0.3, 0.25 + (k / (most * 0.8)) * h, z + (rnd() - 0.5) * 0.3); o.scale.y = 0.7; o.castShadow = o.receiveShadow = true; g.add(o); } }
      growth.push({ c, g, mats });
    } else if (c.kind === "plug") plugs.push({ c, g: stonePlug(g) });
    else if (c.kind === "timber") timbers.push({ c, ...charredLogs(g) });
    else if (c.kind === "scald" || c.kind === "frozen") { doors.push(c.kind === "scald" ? hotGate(c, g) : iceDoor(c, g)); } else if (c.kind === "brittle") { cracked.push({ c, g }); saltWall(g); } else {
      part(g, 0.94, 1.9, 1, 0, 0.95, 0, worldMapped({ map: brick })); part(g, 1, 0.12, 1.02, 0, 1.95, 0, lambert("#d3ba8e")); const dark = new THREE.MeshBasicMaterial({ color: "#2a1418" });
      for (const s of [-1, 1]) [[0.1, 1.55, 0.5], [-0.06, 1.15, -0.55], [0.12, 0.75, 0.6], [-0.02, 0.36, -0.4], [0.3, 1.0, 1.1], [-0.28, 0.6, -1.1]].forEach(([z, y, a]) => (part(g, 0.02, 0.5, 0.07, s * 0.48, y, z, dark).rotation.x = a));
      cracked.push({ c, g });
    }
  }
  function across(c) { return [[0, -1], [0, 1]].some(([dc, dr]) => { const n = cellAt(c.c + dc, c.r + dr); return n && (n.kind === "wall" || n.kind === c.kind); }); } // does the doorway run up and down the map?
  function hotGate(c, g) { // bars of a gate, glowing. They go dark and sink once the heat is out of them
    const bars = [], turn = new THREE.Group(); g.add(turn); if (across(c)) turn.rotation.y = Math.PI / 2; const bar = lambert("#ff7a2e", { emissive: "#d8430c" }), cold = lambert("#4d4650"); bars.push(bar);
    for (const x of [-0.4, -0.2, 0, 0.2, 0.4]) part(turn, 0.09, 1.7, 0.09, x, 0.85, 0, bar); for (const y of [0.35, 1.1, 1.6]) part(turn, 1, 0.09, 0.07, 0, y, 0, bar); part(g, across(c) ? 0.3 : 1, 0.05, across(c) ? 1 : 0.3, 0, 0.025, 0, cold);
    return { c, g, part: turn, k: c.broken ? 1 : 0, show: (k, time) => { const beat = calm ? 0 : Math.sin(time * 3 + c.r) * 0.12; bar.color.lerpColors(new THREE.Color("#ff7a2e"), new THREE.Color("#4d4650"), Math.min(1, k * 2)); bar.emissive.set("#d8430c").multiplyScalar((1 - Math.min(1, k * 2)) * (0.85 + beat)); turn.scale.y = k > 0.5 ? Math.max(0.03, 1 - (k - 0.5) * 2) : 1; } };
  }
  function iceDoor(c, g) { // planks in a slab of ice. The ice shrinks away and takes the door down with it
    const ice = new THREE.MeshLambertMaterial({ color: "#bfe6f5", emissive: "#2f5a70", transparent: true, opacity: 0.72, flatShading: true }), white = lambert("#f2fbff", { emissive: "#3f5a66" }), wood = lambert("#6b4a35"), side = across(c), all = new THREE.Group(); g.add(all); if (side) all.rotation.y = Math.PI / 2;
    for (const x of [-0.32, 0, 0.32]) part(all, 0.3, 1.6, 0.12, x, 0.8, 0, wood); const slab = part(all, 1, 1.75, 0.5, 0, 0.87, 0, ice); slab.renderOrder = 2; part(all, 1.02, 0.14, 0.56, 0, 1.76, 0, white); for (let i = 0; i < 5; i++) { const o = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.3 + rnd() * 0.25, 5), white); o.rotation.x = Math.PI; o.position.set(-0.4 + i * 0.2, 1.56, 0.27); all.add(o); } for (const x of [-0.35, 0.05, 0.38]) part(all, 0.26, 0.14, 0.2, x, 0.07, 0.3, white);
    return { c, g, part: all, k: c.broken ? 1 : 0, show: (k) => { all.scale.set(1, Math.max(0.01, 1 - k), 1 - k * 0.6); all.visible = k < 1; } };
  }
  function drawHeat(dt, time) {
    for (const d of doors) { if (d.c.broken && d.k < 1) { d.k = Math.min(1, d.k + dt * 1.5); if (Math.random() < dt * 26) burst(d.g.position.x, d.g.position.y + 0.5, d.g.position.z, { ...FX.smoke, size: 0.16, life: 0.8, spread: 0.8 }); } d.show(d.k, time); }
    for (const f of fires) if (f.cell) f.light.intensity *= f.cell.chill > 0 ? 0.08 : 1; for (const m of licks) if (m.userData.cell.chill > 0) m.scale.setScalar(0.22); else m.scale.x = m.scale.z = 1;
    tanks.forEach((g, i) => { const e = state.enemies[i]; g.visible = e.alive && !game.hiding(e) && game.tanked(e); if (g.visible) { const back = e.flip ? 0.42 : -0.42; g.position.set(e.x + right.x * back + near.x * 0.05, yOf(e.ground) + (e.phase === "sleep" ? 0.55 : 0.8), e.z + right.z * back + near.z * 0.05); g.rotation.y = yaw; } });
    const from = state.link; hold.visible = !!from; if (!from) return; // a ring round what you've picked, and beads of bright metal running from it to you
    hold.position.set(from.x, yOf(from.cell ? from.cell.height : from.foe.ground) + 0.07, from.z); hold.scale.setScalar(1 + (calm ? 0 : Math.sin(time * 6) * 0.08)); const p = state.player;
    if (!calm && Math.random() < dt * 30) { const k = (time * 1.3) % 1; burst(from.x + (p.x - from.x) * k, yOf(p.ground) + 0.7 + Math.sin(k * Math.PI) * 0.5, from.z + (p.z - from.z) * k, { ...MOLTEN, n: 1 }); }
  }
  function pourHeat(a, b) { // the heat goes across in a stream of bright liquid metal
    const y = (o) => yOf(game.top(game.cellAt(o.x, o.z))) + 0.8, beads = Array.from({ length: 9 }, (_, i) => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.15 - i * 0.008, 1), new THREE.MeshBasicMaterial({ color: i % 3 ? "#ffb25a" : "#eef4f8", toneMapped: false })); m.visible = false; return m; });
    beads.forEach((m, i) => { scene.add(m); brief.push({ o: m, t: 0, all: 0.75, at: (t) => { const k = clamp(t * 1.9 - i * 0.1, 0, 1); m.visible = k > 0 && k < 1; m.position.set(a.x + (b.x - a.x) * k, y(a) + (y(b) - y(a)) * k + Math.sin(k * Math.PI) * 0.8, a.z + (b.z - a.z) * k); } }); });
  }
  const FROST = ["#f2fbff", "#cfeefa", "#9fd6ec"];
  function heatFx(e, y, cells) {
    if (e.type === "flow") pourHeat(e.from, e.to);
    if (e.type === "pull") burst(e.x, y(e.x, e.z) + 0.8, e.z, { ...MOLTEN, n: 14, speed: 1.4, up: 2 });
    if (e.type === "chilled") burst(e.x, y(e.x, e.z) + 0.9, e.z, { ...FX.dust, colours: FROST, n: 20, up: 1.2 });
    if (e.type === "steam" || e.type === "cooled") for (const c of cells.length ? cells : [e]) burst(c.x, y(e.x, e.z) + 0.2, c.z, { ...FX.smoke, n: 9, size: 0.2, life: 1.3, spread: 0.7 });
    if (e.type === "thawed") for (const c of cells) burst(c.x, yOf(c.height) + 0.9, c.z, { ...FX.rust, colours: FROST, n: 22, spread: 1 });
    if (e.type === "tankburst") { burst(e.x, y(e.x, e.z) + 0.9, e.z, { ...FX.rust, colours: FROST, n: 46, speed: 4.5, up: 4 }); shake = 0.26; }
    if (e.type === "relit") burst(e.x, y(e.x, e.z) + 0.9, e.z, { ...FX.spark, n: 14 });
  }
  function saltWall(g) { // pale blocks that don't quite fit, split from top to bottom, with a white crust at the foot
    const tones = ["#f1e6e4", "#dccbcd", "#e8d3cb", "#cdbcc4"].map((c) => lambert(c)), dark = new THREE.MeshBasicMaterial({ color: "#5a4150" });
    for (const [y, h, z, d] of [[0.3, 0.6, -0.24, 0.52], [0.26, 0.52, 0.27, 0.46], [0.86, 0.5, -0.27, 0.46], [0.8, 0.54, 0.24, 0.52], [1.36, 0.48, -0.22, 0.56], [1.3, 0.44, 0.28, 0.44], [1.68, 0.34, 0.2, 0.5]]) part(g, 0.86 + rnd() * 0.12, h - 0.02, d - 0.02, (rnd() - 0.5) * 0.06, y, z, tones[Math.floor(rnd() * 4)]).rotation.y = (rnd() - 0.5) * 0.08;
    for (const s of [-1, 1]) for (const [z, y, a] of [[0.04, 1.5, 0.5], [-0.08, 1.1, -0.6], [0.1, 0.7, 0.55], [-0.04, 0.32, -0.45], [0.26, 0.98, 1.1]]) part(g, 0.02, 0.48, 0.07, s * 0.5, y, z, dark).rotation.x = a;
    for (let i = 0; i < 5; i++) part(g, 0.18, 0.12, 0.16, (rnd() - 0.5) * 1.1, 0.05, (rnd() - 0.5) * 0.9, tones[0]).rotation.y = rnd() * 3;
  }
  function stonePlug(g) { // one solid lump, with no cracks to work at
    const [a, b, c] = ["#8d8f94", "#7d7f86", "#9da0a5"].map((m) => lambert(m)); part(g, 1, 1.05, 0.98, 0, 0.52, 0, b); part(g, 0.94, 0.75, 0.94, 0, 1.38, 0, a);
    for (const [r, x, y, z, m] of [[0.44, -0.18, 1.62, 0.16, c], [0.4, 0.22, 1.5, -0.2, a], [0.4, 0.18, 0.72, 0.28, c], [0.36, -0.26, 0.38, 0.26, a]]) { const o = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), m); o.position.set(x, y, z); o.rotation.set(r * 8, x * 9, y * 3); o.castShadow = o.receiveShadow = true; g.add(o); }
    return g;
  }
  function charredLogs(g) { // black logs stood on end, side by side. mats: what glows as it burns
    const bark = lambert("#2b2428"), split = lambert("#463b40"), end = lambert("#6a5d5c"), band = lambert("#574a4c");
    for (const [x, z, h, m] of [[-0.32, 0.12, 1.75, bark], [0.02, -0.08, 1.95, split], [0.34, 0.1, 1.65, bark], [-0.2, -0.34, 1.6, split], [0.24, -0.36, 1.85, bark], [-0.05, 0.36, 1.5, bark]]) { const o = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, h, 7), m); o.position.set(x, h / 2, z); o.castShadow = o.receiveShadow = true; g.add(o); const top = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.03, 7), end); top.position.set(x, h + 0.01, z); g.add(top); }
    for (const y of [0.45, 1.2]) part(g, 0.98, 0.1, 0.86, 0, y, 0, band); return { g, mats: [bark, split, end, band] };
  }
  const DEAD = new THREE.Color("#8a6a3c"), clearAway = (cells) => { for (const o of [...growth, ...cracked, ...plugs, ...timbers]) if (cells.includes(o.c)) o.g.visible = false; };

  // ----- characters -----
  const frames = {};
  for (const [name, s] of Object.entries(art.sprites)) { frames[name] = { w: s.w, h: s.h, t: {} }; for (const [f, rows] of Object.entries(s.frames)) frames[name].t[f] = texture(s.w, s.h, (g) => rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== "." && art.palette[ch]) { g.fillStyle = art.palette[ch]; g.fillRect(x, y, 1, 1); } })), false); }
  const blobTex = texture(32, 32, (g) => { const f = g.createRadialGradient(16, 16, 2, 16, 16, 15); f.addColorStop(0, "rgba(40,20,30,.5)"); f.addColorStop(1, "rgba(40,20,30,0)"); g.fillStyle = f; g.fillRect(0, 0, 32, 32); }, false);
  function actor(sprite) {
    const s = frames[sprite], geo = new THREE.PlaneGeometry(s.w * PX, s.h * PX); geo.translate(0, (s.h * PX) / 2, 0);
    const mat = new THREE.MeshBasicMaterial({ map: Object.values(s.t)[0], alphaTest: 0.5, side: THREE.DoubleSide, toneMapped: false });
    const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true;
    const ghost = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: mat.map, color: "#ffe9c4", alphaTest: 0.3, opacity: 0.5, blending: THREE.CustomBlending, side: THREE.DoubleSide, depthFunc: THREE.GreaterDepth, depthWrite: false, toneMapped: false })); ghost.renderOrder = 1; mesh.renderOrder = 2; mesh.add(ghost); // shows only where scenery is in the way: it goes on after the scenery and before anyone's sprite, so characters just cover each other
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(s.w * PX * 0.95, 0.62), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false })); blob.rotation.x = -Math.PI / 2;
    scene.add(mesh, blob);
    mesh.matrixAutoUpdate = false;
    // Turn first, then stretch for the camera's tilt, then cancel perspective's lean. Any other order skews a turned sprite.
    const upright = () => {
      const { position: at, scale, rotation } = mesh, depth = (camera.position.y - at.y) * Math.sin(view) + ((camera.position.x - at.x) * near.x + (camera.position.z - at.z) * near.z) * Math.cos(view), lean = (((camera.position.x - at.x) * right.x + (camera.position.z - at.z) * right.z) * Math.sin(view)) / depth;
      const c = Math.cos(rotation.z), s = Math.sin(rotation.z), up = [s * scale.x * scale.y, c * scale.y];
      const ax = c * scale.x + lean * up[0], ay = -s + lean * up[1];
      mesh.matrix.set(ax * right.x, ay * right.x, near.x, at.x, up[0], up[1], 0, at.y, ax * right.z, ay * right.z, near.z, at.z, 0, 0, 0, 1); blob.rotation.z = yaw; mesh.matrixWorldNeedsUpdate = true;
    };
    return { mesh, mat, blob, ghost, y: null, upright, show(name, frame, flip) { const t = frames[name]?.t; mat.map = ghost.material.map = t?.[frame] ?? Object.values(t)[0]; mesh.scale.x = flip ? -1 : 1; } };
  }
  const dropMap = texture(16, 16, (g) => { g.fillStyle = "#fff"; for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (Math.hypot(x - 7.5, y - 7.5) < 8) g.fillRect(x, y, 1, 1); }, false), ringMap = texture(16, 16, (g) => { g.fillStyle = "#fff"; for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const d = Math.hypot(x - 7.5, y - 7.5); if (d < 8 && d > 5.6) g.fillRect(x, y, 1, 1); } }, false);
  const landing = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.6), new THREE.MeshBasicMaterial({ map: dropMap, transparent: true, depthWrite: false, toneMapped: false })); landing.rotation.x = -Math.PI / 2; landing.renderOrder = 5; landing.visible = false; scene.add(landing); // where you'd come down
  const cast = level.people.map((o) => { const a = actor(people[o.who].sprite), y = yOf(cellAt(Math.floor(o.x), Math.floor(o.z)).height) + (o.lift ?? 0); a.show(people[o.who].sprite, "0", o.flip); a.mesh.position.set(o.x, y, o.z); a.blob.position.set(o.x, y + 0.03, o.z); return a; });
  const pitcher = level.foe.kind.id === "pitcher" && makePitcher(scene, yOf, game.metrics.pitcher.radius);
  const wing = level.foe.kind.id === "sparkwing" && makeWing(scene, level.foe.setup);
  const hero = actor("player"), lying = art.sprites.washed && level.scenes.some((s) => s.pose === "washed") ? actor("washed") : null, foes = state.enemies.map(() => actor("enemy_armoured"));
  const laneMap = texture(4, 64, (g) => { const f = g.createLinearGradient(0, 0, 0, 64); f.addColorStop(0, "rgba(255,70,40,0)"); f.addColorStop(1, "rgba(255,70,40,.75)"); g.fillStyle = f; g.fillRect(0, 0, 4, 64); }, false), reach = game.metrics.enemy.charge_speed * game.metrics.enemy.charge_time;
  for (const a of foes) {
    a.pips = Array.from({ length: game.metrics.enemy.health }, () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.13), new THREE.MeshBasicMaterial({ toneMapped: false })); m.renderOrder = 2; scene.add(m); return m; });
    const flat = new THREE.PlaneGeometry(0.8, reach); flat.translate(0, reach / 2, 0); flat.rotateX(-Math.PI / 2); a.lane = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ map: laneMap, transparent: true, depthWrite: false, toneMapped: false })); a.lane.renderOrder = 2; scene.add(a.lane); if (level.fire) a.fire = fuelAndFire();
  }
  // Its gas, once the armour is off, and the flame it steers. The shapes are made once and reused, with one light between them.
  function fuelAndFire() {
    const B = game.metrics.enemy.fire, ball = new THREE.IcosahedronGeometry(1, 1), many = (n, make) => Array.from({ length: n }, () => { const o = make(); o.visible = false; scene.add(o); return o; });
    const cone = (r, h, colour) => { const g = new THREE.ConeGeometry(r, h, 6); g.translate(0, h / 2, 0); return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: colour })); }, tongue = (size) => { const g = new THREE.Group(); for (const [r, h, x, z, colour] of [[0.3, 0.8, 0, 0, "#ff8a2b"], [0.17, 0.52, 0.17, 0.12, "#ffb03c"], [0.15, 0.46, -0.16, 0.14, "#ffb03c"], [0.13, 0.4, 0, 0.24, "#fff1c4"]]) { const m = cone(r * size, h * size, colour); m.position.set(x * size, 0, z * size); g.add(m); } return g; };
    const cloud = () => { const m = new THREE.Mesh(ball, new THREE.MeshBasicMaterial({ color: "#d5e07c", transparent: true, opacity: 0.4, depthWrite: false })); m.renderOrder = 1; return m; }, ring = () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: ringMap, transparent: true, depthWrite: false, toneMapped: false })); m.rotation.x = -Math.PI / 2; m.renderOrder = 1; return m; }; // before the sprites, so they never hide anyone
    const light = new THREE.PointLight("#ff8a35", 0, 6, 1.6); scene.add(light);
    return { clouds: many(B.puffs, cloud), rings: many(B.puffs + 1, ring), burning: many(B.puffs, () => tongue(1)), head: many(1, () => tongue(1.15))[0], tail: many(5, () => tongue(0.85)), breath: many(5, cloud), light };
  }
  function drawFire(a, e, time, dt) {
    const F = a.fire, B = game.enemyStats.fire, f = e.alive ? e.fire : null, flick = (i) => (calm ? 1 : 1 + Math.sin(time * 13 + i * 2.1) * 0.16 + Math.sin(time * 29 + i) * 0.07), hot = e.phase === "spark" && (calm || Math.floor(time * 16) % 2 === 0); // the gas glints just before it lights
    F.clouds.forEach((m, i) => {
      const g = e.alive ? e.gas[i] : null, lit = g?.burn > 0, r = F.rings[i], t = F.burning[i]; m.visible = !!g && !lit; r.visible = !!g; t.visible = lit; if (!g) return;
      const size = B.spread * clamp(g.age / 0.25, 0.2, 1), sway = calm ? 0 : Math.sin(time * 3 + i * 1.7) * 0.05;
      m.position.set(g.x, yOf(g.y) + 0.34 + sway, g.z); m.scale.set(size, size * 0.72, size); m.material.color.set(hot ? "#ffc14d" : "#d5e07c"); m.material.opacity = hot ? 0.7 : 0.45;
      r.position.set(g.x, yOf(g.y) + 0.03, g.z); r.scale.setScalar(size * 2); r.rotation.z = yaw; r.material.color.set(lit || e.phase !== "swell" ? "#ff6a2b" : "#e9f28f"); r.material.opacity = 0.9;
      if (lit) { t.position.set(g.x, yOf(g.y), g.z); t.rotation.y = yaw; t.scale.set(1, flick(i) * clamp(g.burn / 0.15, 0.2, 1), 1); if (Math.random() < dt * 14) burst(g.x, yOf(g.y) + 0.5, g.z, FX.ember); }
    });
    const mark = F.rings.at(-1), lit = e.alive && e.gas.find((g) => g.burn > 0); F.head.visible = mark.visible = !!f; F.light.intensity = f || lit ? 6 * flick(3) : 0; if (f || lit) F.light.position.set((f ?? lit).x, yOf((f ?? lit).y) + 0.9, (f ?? lit).z);
    F.tail.forEach((m, i) => { const at = f?.tail[i]; m.visible = !!at; if (!at) return; const size = 0.85 - i * 0.15; m.position.set(at.x, yOf(f.y), at.z); m.rotation.y = yaw; m.scale.set(size, size * flick(i), size); });
    F.breath.forEach((m, i) => { m.visible = !!f; if (!f) return; const k = ((calm ? 0 : time * 0.9) + i / 5) % 1, size = 0.13 + 0.12 * Math.sin(k * Math.PI); m.position.set(e.x + (f.x - e.x) * k, yOf(f.y) + 0.5 - k * 0.25, e.z + (f.z - e.z) * k); m.scale.setScalar(size); }); // the gas that keeps it going
    if (!f) return;
    const grow = clamp(1 - f.wait / B.gather, 0.35, 1); F.head.position.set(f.x, yOf(f.y), f.z); F.head.rotation.y = yaw; F.head.scale.set(grow, grow * flick(1), grow);
    mark.position.set(f.x, yOf(f.y) + 0.03, f.z); mark.rotation.z = yaw; mark.scale.setScalar(1 + (f.wait > 0 && !calm ? f.wait : 0)); mark.material.color.set(f.wait > 0 ? "#ffd27a" : "#ff6a2b"); mark.material.opacity = 0.9;
    if (Math.random() < dt * 20) burst(f.x, yOf(f.y) + 0.6, f.z, FX.ember);
  }

  // ----- conjured metal: glows hot when it appears, then cools -----
  const made = new Map(), hotList = [];
  const heat = (material, seconds) => hotList.push({ material, cold: material.color.clone(), t: seconds, all: seconds });
  function makeBlock(cell, instant) {
    const material = lambert(METAL), g = new THREE.CylinderGeometry(0.6, 0.665, STEP * 0.5, 4, 1); g.rotateY(Math.PI / 4);
    const group = new THREE.Group(), m = new THREE.Mesh(g, material); m.position.y = STEP * 0.25; m.castShadow = m.receiveShadow = true; group.add(m);
    for (const [x, z] of [[-0.3, 0.3], [0.3, 0.3], [-0.3, -0.3], [0.3, -0.3]]) part(group, 0.09, 0.05, 0.09, x, STEP * 0.5 + 0.02, z, lambert("#a9b6c3"));
    group.position.set(cell.x, yOf(cell.height), cell.z); scene.add(group);
    made.set("block" + cell.i, { group, material, rise: instant ? 1 : 0, kind: "block" });
    if (!instant) heat(material, 1.5);
  }
  function makeBridge(cell, instant, delay = 0) {
    const material = lambert(METAL), group = new THREE.Group();
    part(group, 1.02, 0.13, 0.84, 0, -0.03, 0, material); for (const z of [-0.41, 0.41]) part(group, 1.02, 0.17, 0.08, 0, 0.05, z, lambert(METAL_DARK));
    for (const x of [-0.38, 0.38]) for (const z of [-0.26, 0.26]) part(group, 0.08, 0.05, 0.08, x, 0.05, z, lambert("#b4c0cc"));
    group.position.set(cell.x, yOf(cell.height), cell.z); scene.add(group);
    made.set("bridge" + cell.i, { group, material, rise: instant ? 1 : -delay, kind: "bridge" });
    if (!instant) heat(material, 1.9);
  }

  // ----- a mark on the ground with its trail, heaps of charcoal, and the stone an enemy hides in -----
  const streak = lambert("#33363f", { emissive: "#0d0e12" }), sheen = lambert("#a9b1c0", { emissive: "#39404c" }), marked = new THREE.Group(), trail = { from: null, spots: [] }, TRAIL = 60; {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.44, 8), streak), core = new THREE.Mesh(new THREE.CircleGeometry(0.17, 6), streak), edge = new THREE.Mesh(new THREE.RingGeometry(0.44, 0.48, 8), sheen); for (const m of [ring, core, edge]) { m.rotation.x = -Math.PI / 2; m.receiveShadow = true; marked.add(m); }
    marked.visible = false; scene.add(marked);
  }
  const smudges = new THREE.InstancedMesh(box, streak, TRAIL); smudges.frustumCulled = false; smudges.receiveShadow = true; smudges.count = 0; scene.add(smudges);
  function drawMark(p, time) { // the trail follows the way you walked. Only for show: the rules know just the one spot
    const k = state.mark, y = (at) => yOf(game.top(game.cellAt(at.x, at.z))); marked.visible = !!k; if (!k) { trail.from = null; trail.spots.length = 0; smudges.count = 0; return; }
    if (!trail.from || trail.from.x !== k.x || trail.from.z !== k.z) { trail.from = { x: k.x, z: k.z }; trail.spots = []; }
    marked.position.set(k.x, y(k) + 0.03, k.z); const size = calm ? 1 : 1 + Math.sin(time * 3) * 0.05; marked.scale.set(size, 1, size);
    const last = trail.spots.at(-1) ?? k, far = Math.hypot(p.x - last.x, p.z - last.z), here = game.cellAt(p.x, p.z);
    if (far > 0.42 && !p.air && !p.swim && !p.lost && state.mode === "play") { trail.spots.push({ x: p.x, z: p.z, y: yOf(p.ground), a: Math.atan2(-(p.z - last.z), p.x - last.x), on: !here.wet }); if (trail.spots.length > TRAIL) trail.spots.shift(); }
    smudges.count = trail.spots.length; trail.spots.forEach((s, i) => smudges.setMatrixAt(i, M4.compose(V(s.x, s.y + 0.015, s.z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), s.a), V(s.on ? 0.26 : 0.001, 0.02, 0.09)))); smudges.instanceMatrix.needsUpdate = true;
  }
  const heaps = Array.from({ length: game.metrics.powers.burn.most }, () => {
    const g = new THREE.Group(), black = lambert("#2b272b"), grey = lambert("#4a4448"), blaze = new THREE.Group();
    for (const [x, z, y, r, m] of [[-0.18, 0.08, 0.1, 0.17, black], [0.16, 0.12, 0.1, 0.16, grey], [0.02, -0.16, 0.1, 0.18, black], [0.3, -0.1, 0.08, 0.12, black], [-0.3, -0.12, 0.08, 0.12, grey], [0, 0.02, 0.28, 0.16, black]]) { const o = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), m); o.position.set(x, y, z); o.rotation.set(x * 9, z * 9, 0); o.castShadow = true; g.add(o); }
    for (const [r, h, x, z, colour] of [[0.34, 1.35, 0, 0, "#ff8a2b"], [0.22, 0.95, 0.24, 0.06, "#ffb03c"], [0.2, 0.9, -0.24, 0.04, "#ffb03c"], [0.17, 0.8, 0, 0.16, "#fff1c4"]]) { const cone = new THREE.ConeGeometry(r, h, 6); cone.translate(0, h / 2, 0); const m = new THREE.Mesh(cone, new THREE.MeshBasicMaterial({ color: colour })); m.position.set(x, 0.12, z); blaze.add(m); }
    g.add(blaze); g.visible = false; scene.add(g); return { g, blaze, mats: [black, grey].map((m) => ({ m, cold: m.color.clone() })) };
  });
  const EMBER = new THREE.Color("#c2410c");
  function drawCoals(dt, time) {
    heaps.forEach(({ g, blaze, mats }, i) => {
      const k = state.coals[i]; g.visible = !!k; if (!k) return; const y = yOf(game.top(game.cellAt(k.x, k.z))), warm = k.hot > 0 ? 1 : clamp(k.glow, 0, 1) * (calm ? 0.6 : 0.55 + Math.sin(time * 4) * 0.12); g.position.set(k.x, y, k.z);
      for (const { m, cold } of mats) { m.emissive.copy(EMBER).multiplyScalar(warm); m.color.lerpColors(cold, SCORCH, warm * 0.6); }
      blaze.visible = k.hot > 0; blaze.scale.setScalar(clamp(k.hot * 2.5, 0.05, 1)); if (!calm) blaze.children.forEach((m, n) => { m.scale.y = 1 + Math.sin(time * 13 + n * 2.1) * 0.2 + Math.sin(time * 29 + n) * 0.1; });
      if (k.hot > 0 ? Math.random() < dt * 30 : k.glow > 0 && Math.random() < dt * 3) burst(k.x, y + 0.5, k.z, FX.ember);
    });
    for (const { c, g, mats } of timbers) if (c.char !== undefined && g.visible) { const k = clamp(1 - c.char / game.metrics.powers.burn.char, 0, 1); for (const m of mats) m.emissive.copy(EMBER).multiplyScalar(k); g.scale.y = 1 - k * 0.35; if (Math.random() < dt * 20) burst(c.x, yOf(c.height) + 0.9, c.z, { ...FX.ember, spread: 0.8 }); }
  }
  const shells = state.enemies.map(() => { // it peers out over the top
    if (!level.cover) return null; const g = new THREE.Group(), tones = ["#8d8f94", "#7d7f86", "#9da0a5"].map((m) => lambert(m));
    [[0.34, -0.42, 0.3, 0.18], [0.36, 0.4, 0.3, 0.2], [0.33, 0, 0.26, 0.36], [0.27, -0.66, 0.6, 0], [0.27, 0.64, 0.6, 0], [0.24, -0.3, 0.68, 0.24], [0.23, 0.3, 0.7, 0.24]].forEach(([r, x, y, z], i) => { const o = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), tones[i % 3]); o.position.set(x, y, z); o.rotation.set(r * 9, i * 2, x * 4); o.castShadow = true; g.add(o); });
    scene.add(g); return g;
  });

  // ----- sparks, dust, smoke -----
  const MAX = 420, specks = Array.from({ length: MAX }, () => ({ life: 0 })), speckMesh = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial({ toneMapped: false }), MAX);
  speckMesh.frustumCulled = false; scene.add(speckMesh); let nextSpeck = 0;
  for (let i = 0; i < MAX; i++) { speckMesh.setColorAt(i, new THREE.Color("#fff")); speckMesh.setMatrixAt(i, M4.makeScale(0, 0, 0)); }
  function burst(x, y, z, { n = 12, colours = ["#ffd27a"], speed = 3, up = 3, size = 0.07, life = 0.6, gravity = 9, spread = 0.2 } = {}) {
    for (let i = 0; i < n; i++) {
      const p = specks[nextSpeck], a = Math.random() * 6.28, s = Math.random() * speed;
      Object.assign(p, { x: x + (Math.random() - 0.5) * spread, y: y + Math.random() * spread, z: z + (Math.random() - 0.5) * spread, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: up * (0.4 + Math.random() * 0.8), size: size * (0.6 + Math.random() * 0.8), life: life * (0.6 + Math.random() * 0.6), all: life, gravity, smoke: colours === FX.smoke.colours });
      speckMesh.setColorAt(nextSpeck, new THREE.Color(colours[Math.floor(Math.random() * colours.length)])); nextSpeck = (nextSpeck + 1) % MAX;
    }
    speckMesh.instanceColor.needsUpdate = true;
  }
  const FX = {
    spark: { colours: ["#fff1c4", "#ffc14d", "#ff8a2b"], speed: 4, up: 3.4, size: 0.06, life: 0.45, n: 16 },
    dust: { colours: ["#e0cfae", "#cdb78f", "#b9a27c"], speed: 1.6, up: 1.4, size: 0.12, life: 0.55, gravity: 3, n: 12, spread: 0.8 },
    rust: { colours: [RUST, "#8c4124", "#d07a3c", "#6d3322"], speed: 2.4, up: 3, size: 0.1, life: 0.9, n: 34, spread: 0.8 },
    sand: { colours: ["#e9d29c", "#d3b578", "#b8965c"], speed: 2.6, up: 3.2, size: 0.11, life: 0.6, n: 22, spread: 0.6 },
    air: { colours: ["#f2fffc", "#bdf3ec", "#8fdcd6"], speed: 0.9, up: 1.1, size: 0.09, life: 0.7, gravity: -1.5, n: 14, spread: 0.7 },
    ember: { colours: ["#ff8a2b", "#ffd27a"], speed: 0.4, up: 1.6, size: 0.05, life: 1.1, gravity: -0.4, n: 1, spread: 0.35 },
    smoke: { colours: ["#efe6da", "#ded3c6", "#cfc3b7"], speed: 0.35, up: 1.3, size: 0.34, life: 3.2, gravity: -0.15, n: 1, spread: 0.4 },
  };

  // ----- short-lived shapes: spikes and sword swings -----
  const brief = [];
  function spikes(x, y, z) {
    const material = lambert(METAL), g = new THREE.Group(); heat(material, 0.6);
    for (const [dx, dz, h] of [[0, 0, 1.25], [0.3, 0.16, 0.8], [-0.3, 0.12, 0.85], [0.05, -0.32, 0.7]]) { const m = new THREE.Mesh(new THREE.ConeGeometry(0.17, h, 4), material); m.position.set(dx, h / 2, dz); m.castShadow = true; g.add(m); }
    g.position.set(x, y, z); scene.add(g); brief.push({ o: g, t: 0, all: 0.55, at: (k) => { g.scale.y = Math.max(0.01, k < 0.2 ? k / 0.2 : 1 - Math.max(0, k - 0.55) / 0.45); } });
  }
  function sweep(x, y, z, dir, element) { // element: what the sword carries, if anything
    const r = game.metrics.sword.reach, a = Math.atan2(-dir.z, dir.x), geo = new THREE.RingGeometry(r * 0.42, r + 0.15, 28, 1, a - 1.05, 2.1); geo.rotateX(-Math.PI / 2);
    const material = new THREE.MeshBasicMaterial({ color: "#fff0c9", transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }), m = new THREE.Mesh(geo, material), [pale, deep] = (LIT[element] ?? ["#fff0c9", HOT]).map((c) => new THREE.Color(c));
    m.position.set(x, y + 0.55, z); scene.add(m); brief.push({ o: m, t: 0, all: 0.22, at: (k) => { material.opacity = 0.6 * (1 - k); m.scale.setScalar(0.82 + k * 0.22); m.rotation.y = 0.55 - k * 1.1; material.color.lerpColors(pale, deep, k); } });
    const blade = new THREE.Group(), edge = element ? new THREE.MeshBasicMaterial({ color: pale, toneMapped: false }) : lambert("#c9d4de"), grip = lambert("#8d5a20");
    part(blade, r - 0.62, 0.08, 0.2, 0.62 + (r - 0.62) / 2, 0, 0, edge); part(blade, 0.15, 0.08, 0.15, r, 0, 0, edge).rotation.y = Math.PI / 4; part(blade, 0.09, 0.12, 0.5, 0.62, 0, 0, grip); part(blade, 0.24, 0.09, 0.11, 0.46, 0, 0, grip);
    blade.position.set(x, y + 0.6, z); scene.add(blade); brief.push({ o: blade, t: 0, all: 0.27, at: (k) => { blade.rotation.y = a + 1.2 - 2.4 * Math.min(1, k * 1.3); blade.scale.setScalar(k > 0.8 ? Math.max(0.01, (1 - k) / 0.2) : 1); } });
  }

  // ----- what the moves leave on people: a bubble, a cap of air, and stone round the feet -----
  const airy = (opacity) => new THREE.MeshBasicMaterial({ color: "#c9fff6", transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
  const bubble = new THREE.Group(); { const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95, 2), airy(0.2)), shine = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.03, 4, 28), airy(0.85)), glint = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.24), airy(0.95)); glint.position.set(-0.45, 0.5, 0.35); bubble.add(shell, shine, glint); for (const m of bubble.children) m.renderOrder = 7; bubble.visible = false; scene.add(bubble); }
  const pockets = Array.from({ length: game.metrics.powers.pocket.most }, () => { const g = bubble.clone(); g.visible = false; scene.add(g); return g; });
  const pebbles = Array.from({ length: game.powers.includes("pebble") ? 3 : 0 }, () => { const g = new THREE.Group(), silver = lambert("#c9d3da", { emissive: "#39424a" }), crust = lambert("#f3efe8"); for (const [r, x, y, z, m] of [[0.17, 0, 0, 0, silver], [0.1, 0.1, 0.05, 0.08, crust], [0.09, -0.1, -0.05, 0.07, crust]]) { const o = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), m); o.position.set(x, y, z); g.add(o); } g.visible = false; scene.add(g); return g; });
  function drawPebbles(time) { // the first is the one resting on dry ground, and the rest are in the air
    pebbles.forEach((g, i) => {
      const k = i ? null : state.loose, b = i ? state.pebbles[i - 1] : null; g.visible = !!(k || b); if (!g.visible) return;
      if (k) { g.position.set(k.x, yOf(k.y) + 0.15, k.z); g.rotation.set(0, time, 0); return; }
      const s = clamp(b.t / b.time, 0, 1); g.position.set(b.from.x + (b.to.x - b.from.x) * s, yOf(b.from.y + (b.to.y - b.from.y) * s) + Math.sin(s * Math.PI) * 0.7, b.from.z + (b.to.z - b.from.z) * s); g.rotation.set(time * 11, time * 7, 0);
    });
  }
  function drawSplosh(x, y, z) { // a yellow flash, and the water it threw up
    burst(x, y, z, { colours: ["#ffffff", "#dcfff6", "#8fdcd6"], speed: 3.4, up: 7, size: 0.13, life: 0.8, n: 46, spread: 0.5 }); burst(x, y, z, { ...FX.spark, colours: ["#fff3b0", "#ffd23a", "#ffb02e"], n: 34, speed: 5, up: 4.5, size: 0.1 });
    for (const [size, colour, all] of [[1.8, "#ffcf3a", 0.3], [1.1, "#fff6c8", 0.2]]) { const o = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: colour, transparent: true, depthWrite: false })); o.renderOrder = 7; o.position.set(x, y, z); scene.add(o); brief.push({ o, t: 0, all, at: (k) => { o.scale.setScalar(size * (0.3 + 0.7 * Math.sqrt(k))); o.material.opacity = 0.7 * (1 - k); } }); }
    shake = 0.3;
  }
  const MOLTEN = { colours: ["#ffb25a", "#ffe0a8", "#eef4f8"], speed: 0.3, up: 0.4, size: 0.09, life: 0.45, gravity: 0, n: 1, spread: 0.1 };
  const hold = new THREE.Mesh(new THREE.RingGeometry(0.56, 0.7, 24), new THREE.MeshBasicMaterial({ color: "#ffb25a", transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false })); hold.rotation.x = -Math.PI / 2; hold.renderOrder = 3; hold.visible = false; scene.add(hold);
  const tanks = level.tanks.length ? state.enemies.map(() => { const g = new THREE.Group(), ice = lambert("#bfe6f5", { emissive: "#2f5a70" }), steel = lambert("#8b99a8"), body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.6, 10), ice); g.add(body); for (const y of [-0.2, 0.2]) { const o = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.07, 10), steel); o.position.y = y; g.add(o); } part(g, 0.12, 0.12, 0.12, 0, 0.36, 0, steel); for (const [x, y] of [[-0.14, -0.4], [0.02, -0.44], [0.15, -0.39]]) { const o = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.22, 5), ice); o.rotation.x = Math.PI; o.position.set(x, y, 0.12); g.add(o); } g.visible = false; scene.add(g); return g; }) : [];
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.75, 10, 4, 0, Math.PI * 2, 0, Math.PI * 0.38), airy(0.6)); cap.renderOrder = 7; cap.visible = false; scene.add(cap);
  function claws() { const g = new THREE.Group(), [m, dark] = (look.claws ?? ["#d9bd86", "#b89a66"]).map((c) => lambert(c)); for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2, c = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.85, 4), i % 2 ? m : dark); c.position.set(Math.cos(a) * 0.52, 0.3, Math.sin(a) * 0.46); c.rotation.set(-Math.sin(a) * 0.5, 0, Math.cos(a) * 0.5); c.castShadow = true; g.add(c); } g.visible = false; g.scale.y = 0.01; scene.add(g); return g; }
  const holds = [claws(), ...state.enemies.map(claws)];
  const holding = (g, on, x, y, z, dt) => { g.scale.y = clamp(g.scale.y + (on ? 6 : -5) * dt, 0.01, 1); g.visible = g.scale.y > 0.02; if (on) g.position.set(x, y, z); };

  const DARK = ["#2f323b", "#4b505c", "#a9b1c0"];
  function pressPoint(c, dir) { // one clear point, driven in
    const g = new THREE.Group(), gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), new THREE.MeshLambertMaterial({ color: "#dffaff", emissive: "#6fb4c4", flatShading: true })), a = Math.atan2(-dir.z, dir.x), edge = { x: c.x - dir.x * 0.6, z: c.z - dir.z * 0.6 }; gem.scale.set(2.2, 0.8, 0.8); g.add(gem); g.rotation.y = a; scene.add(g);
    brief.push({ o: g, t: 0, all: 0.4, at: (k) => { const back = 0.9 * (1 - Math.min(1, k * 4)); g.position.set(edge.x - dir.x * back, yOf(c.height) + 0.8, edge.z - dir.z * back); g.scale.setScalar(k > 0.7 ? Math.max(0.01, (1 - k) / 0.3) : 1); } });
  }
  const currents = createCurrents({ scene, level, state, yOf, burst, metrics: game.metrics }), hand = V(0, 0, 0);

  // ----- where a power would land -----
  const marks = Array.from({ length: 4 }, () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.98), new THREE.MeshBasicMaterial({ map: marks0, transparent: true, depthWrite: false, toneMapped: false })); m.rotation.x = -Math.PI / 2; m.renderOrder = 3; m.visible = false; scene.add(m); return m; });

  // ----- an arrow over whatever the current goal points at -----
  const arrow = new THREE.Mesh(new THREE.PlaneGeometry(11 * PX * 1.15, 11 * PX * 1.15), new THREE.MeshBasicMaterial({ map: pointer, alphaTest: 0.5, toneMapped: false, fog: false }));
  arrow.renderOrder = 2; arrow.visible = false; scene.add(arrow);
  const spot = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.98), new THREE.MeshBasicMaterial({ map: marks0, color: "#ffc247", transparent: true, depthWrite: false, toneMapped: false })); spot.rotation.x = -Math.PI / 2; spot.renderOrder = 3; spot.visible = false; scene.add(spot);

  // ----- tools: each test shows what you're doing to the thing -----
  const temper = texture(64, 8, (g) => { const f = g.createLinearGradient(0, 0, 64, 0); for (const [at, c] of [[0, "#9aa8b5"], [0.3, "#9aa8b5"], [0.42, "#e3c25c"], [0.52, "#a5562f"], [0.62, "#7b4596"], [0.74, "#3c66b8"], [0.88, "#9aa8b5"], [1, "#9aa8b5"]]) f.addColorStop(at, c); g.fillStyle = f; g.fillRect(0, 0, 64, 8); });
  const later = (o, all, at) => { scene.add(o); brief.push({ o, t: 0, all, at }); };
  const TOOLS = {
    hammer(s) {
      const g = new THREE.Group(), from = 1.15, to = -0.12; part(g, 0.95, 0.09, 0.09, 0.47, 0, 0, lambert("#8a5a2c")); part(g, 0.24, 0.46, 0.24, 0.98, 0, 0, lambert("#5f6d7b")); g.position.set(s.x - 0.92, s.g.position.y + 0.72, s.z + 0.5); let struck = false;
      later(g, 0.62, (k) => { g.rotation.z = k < 0.25 ? from + (to - from) * (k / 0.25) ** 2 : to + 0.35 * Math.sin(Math.min(1, (k - 0.25) / 0.5) * Math.PI); g.visible = k < 0.95; if (k >= 0.25 && !struck) { struck = true; s.shake = 0.3; shake = 0.12; burst(s.x - 0.05, s.g.position.y + 0.7, s.z + 0.45, { ...FX.spark, n: 26 }); burst(s.x, s.g.position.y + 0.5, s.z + 0.4, { ...FX.dust, n: 8 }); } });
    },
    flame(s) { s.heat = 2.2; },
    lens(s) {
      const g = new THREE.Group(), brass = lambert("#dfa438"); g.add(new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.055, 6, 24), brass)); g.add(new THREE.Mesh(new THREE.CircleGeometry(0.38, 24), new THREE.MeshBasicMaterial({ color: "#d8fbf4", transparent: true, opacity: 0.28, depthWrite: false }))); part(g, 0.1, 0.5, 0.09, 0, -0.66, 0, lambert("#7f4729"));
      g.rotation.set(-tilt, 0, 0.5); later(g, 1.7, (k) => { g.position.set(s.x + Math.cos(k * 7) * 0.2, s.g.position.y + 0.8 + Math.sin(k * 7) * 0.14, s.z + 0.75); g.scale.setScalar(Math.min(1, k * 8, (1 - k) * 8) || 0.01); });
    },
    magnet(s) {
      const g = new THREE.Group(), red = lambert("#c43f3a"), tip = lambert("#dbe7ef"); const arch = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.085, 6, 14, Math.PI), red); g.add(arch); for (const x of [-0.24, 0.24]) { part(g, 0.16, 0.2, 0.16, x, -0.1, 0, red); part(g, 0.17, 0.12, 0.17, x, -0.25, 0, tip); }
      g.rotation.x = -0.35; let caught = 0;
      later(g, 1.9, (k) => { g.position.set(s.x + 0.08, s.g.position.y + 1.02 + 0.8 * (1 - Math.min(1, k * 4)) ** 2 + (k > 0.75 ? (k - 0.75) * 2.4 : 0), s.z + 0.42); g.scale.setScalar(Math.min(1, (1 - k) * 8) || 0.01); if (k > 0.24 && caught < 26) { caught++; burst(s.x + 0.08, s.g.position.y + 0.42, s.z + 0.46, { n: 1, colours: ["#2b2832", "#1b1822", "#59545f"], speed: 0.35, up: 1.5, size: 0.075, life: 0.5, gravity: 0.6, spread: 0.55 }); } });
    },
    blade(s) { // temper colours creep along the metal as it warms
      const map = temper.clone(); map.wrapS = THREE.ClampToEdgeWrapping; map.repeat.x = 1; const g = new THREE.Group(), metal = new THREE.MeshLambertMaterial({ map, emissive: "#2a1c14" });
      part(g, 1.15, 0.2, 0.06, 0.18, 0, 0, metal); const tip = part(g, 0.142, 0.142, 0.06, 0.755, 0, 0, lambert("#9aa8b5")); tip.rotation.z = Math.PI / 4; part(g, 0.1, 0.4, 0.12, -0.42, 0, 0, lambert("#dfa438")); part(g, 0.34, 0.12, 0.1, -0.62, 0, 0, lambert("#7f4729"));
      g.rotation.set(-0.5, 0, 0.12); later(g, 3, (k) => { map.offset.x = 0.75 - k * 1.5; g.position.set(s.x + 0.12, s.g.position.y + 1.18, s.z + 0.75); g.scale.setScalar(Math.min(1, k * 9, (1 - k) * 9) || 0.01); });
    },
  };

  // ----- camera -----
  const film = { k: 0, to: null }; // a talk's own camera, and how far we've gone towards it
  const eye = { x: 0, y: 0, z: 0, zoom: 1, set: false }; let shake = 0, calm = false, width = 1, height = 1, sharpness = 2;
  let drawn = false;
  function resize() {
    width = canvas.clientWidth || innerWidth; height = canvas.clientHeight || innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, sharpness)); renderer.setSize(width, height, false);
    camera.aspect = width / height; camera.updateProjectionMatrix(); if (drawn) renderer.render(scene, camera); // changing size wipes the picture, so draw it again before anyone sees
  }
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
  function groundAt(px, py) {
    ray.setFromCamera({ x: (px / width) * 2 - 1, y: 1 - (py / height) * 2 }, camera); plane.constant = -yOf(footing);
    return ray.ray.intersectPlane(plane, hit) ? { x: hit.x, z: hit.z } : null;
  }
  // What's under the pointer, when that's something tall? The ground behind it is what groundAt would say. things: x, z, how high it starts and ends in steps, and half its width.
  function thingAt(px, py, things) {
    const flat = (x, z, y) => screenAt(x, z, yOf(y));
    return things.filter((t) => {
      const a = flat(t.x, t.z, t.low), b = flat(t.x, t.z, t.high), e = flat(t.x + right.x * t.half, t.z + right.z * t.half, t.low), wide = Math.hypot(e.x - a.x, e.y - a.y), dx = b.x - a.x, dy = b.y - a.y, k = clamp(((px - a.x) * dx + (py - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
      return Math.hypot(px - a.x - dx * k, py - a.y - dy * k) < wide;
    }).sort((a, b) => b.x * near.x + b.z * near.z - a.x * near.x - a.z * near.z)[0] ?? null; // the one in front
  }
  function screenAt(x, z, y = yOf(footing)) { const v = new THREE.Vector3(x, y, z).project(camera); return { x: ((v.x + 1) / 2) * width, y: ((1 - v.y) / 2) * height }; }

  // ----- react to what just happened -----
  function handle(e) {
    const y = (x, z) => yOf(game.top(game.cellAt(x, z) ?? level.cells[0])), cells = (e.cells ?? []).map((i) => level.cells[i]);
    if (e.type === "block") { makeBlock(cells[0]); burst(e.x, y(e.x, e.z) - 0.3, e.z, FX.dust); shake = 0.12; }
    if (e.type === "lowered") { const m = made.get("block" + cells[0].i); if (m) { m.gone = true; burst(e.x, yOf(cells[0].height), e.z, FX.dust); } }
    if (e.type === "bridge") { const near = [...cells].sort((a, b) => Math.abs(a.x - state.player.x) + Math.abs(a.z - state.player.z) - Math.abs(b.x - state.player.x) - Math.abs(b.z - state.player.z)); near.forEach((c, i) => makeBridge(c, false, i * 0.9)); for (const c of cells) burst(c.x, yOf(c.height), c.z, { ...FX.spark, n: 10 }); shake = 0.1; }
    if (e.type === "spike") spikes(e.x, y(e.x, e.z), e.z);
    if (e.type === "impact") {
      burst(e.x,yOf(e.y)+.22,e.z,{...FX.ember,n:32,spread:.8,up:4}); shake=.18;
    }
    if (e.type === "swing") sweep(state.player.x, yOf(game.feet(state.player)), state.player.z, e.dir, e.element);
    if (e.type === "clang") { burst(e.x, y(e.x, e.z) + 0.9, e.z, FX.spark); shake = 0.08; }
    if (e.type === "strip") { burst(e.x, y(e.x, e.z) + 0.8, e.z, FX.rust); shake = 0.18; }
    if (e.type === "hit") { burst(e.x, y(e.x, e.z) + 0.7, e.z, { ...FX.spark, n: 22 }); shake = 0.14; }
    if (e.type === "enemy_down") { burst(e.x, y(e.x, e.z) + 0.5, e.z, { ...FX.rust, n: 40, colours: ["#3a2f38", "#ff8a2b", "#574650", "#ffc14d"], up: 4 }); shake = 0.25; }
    if (e.type === "gate") { bars.visible = false; for (const c of gateCells) burst(c.x, yOf(c.height) + 0.9, c.z + 0.2, { ...FX.rust, n: 60, spread: 1.4, life: 1.3 }); shake = 0.3; }
    if (e.type === "hurt") shake = 0.25;
    if (e.type === "ceiling") burst(e.x, yOf(level.ceiling) - 0.1, e.z, { ...FX.dust, up: 0.4 });
    if (e.type === "land") burst(e.x, y(e.x, e.z), e.z, { ...FX.dust, n: 5, size: 0.08 });
    if (e.type === "splash") burst(e.x, yOf(level.water), e.z, { colours: ["#dcfff6", "#8fdcd6", "#58b8b6"], speed: 1.8, up: 3, size: 0.09, life: 0.5, n: 16, spread: 0.5 });
    currents.handle(e); if (e.type === "started") shake = 0.16; if (e.type === "shock") shake = 0.1;
    const feet = yOf(game.feet(state.player));
    if (e.type === "pocket" || e.type === "fade") { const k = e.type === "fade" ? e : state.pockets.at(-1); if (k) burst(k.x, yOf(k.y), k.z, FX.air); }
    if (e.type === "flare") {
      burst(e.x, yOf(e.y), e.z, { ...FX.spark, n: 60, speed: 6, up: 5, size: 0.12, life: 0.7, spread: 0.8 }); burst(e.x, yOf(e.y), e.z, { ...FX.dust, n: 16, up: 2.4, size: 0.18 }); shake = 0.32;
      for (const [size, colour, all] of [[2.1, "#ff8a2b", 0.34], [1.4, "#ffd27a", 0.26], [0.8, "#fffbe8", 0.18]]) { const o = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: colour, transparent: true, depthWrite: false })); o.renderOrder = 7; o.position.set(e.x, yOf(e.y), e.z); scene.add(o); brief.push({ o, t: 0, all, at: (k) => { o.scale.setScalar(size * (0.3 + 0.7 * Math.sqrt(k))); o.material.opacity = 0.75 * (1 - k); } }); }
    }
    if (e.type === "mark") burst(e.x, feet + 0.05, e.z, { ...FX.dust, colours: DARK, n: 14, up: 1.6, size: 0.08 });
    if (e.type === "back") { for (const up of [0.2, 0.9]) burst(e.x, yOf(game.top(game.cellAt(e.x, e.z))) + up, e.z, { ...FX.dust, colours: DARK, n: 20, up: 2.6, size: 0.1 }); shake = 0.1; }
    if (e.type === "split" || e.type === "uncover") { const at = e.type === "split" ? cells : [{ x: e.x, z: e.z, height: game.top(game.cellAt(e.x, e.z)) }]; if (e.type === "split") clearAway(cells); pressPoint(at.reduce((a, b) => (Math.hypot(a.x - state.player.x, a.z - state.player.z) < Math.hypot(b.x - state.player.x, b.z - state.player.z) ? a : b)), e.dir); for (const c of at) burst(c.x, yOf(c.height) + 0.8, c.z, { ...FX.rust, colours: ["#8d8f94", "#7d7f86", "#b7babf", "#6a6c73"], n: 26, spread: 1, life: 1.1, size: 0.15 }); shake = 0.3; }
    if (e.type === "burn") burst(e.x, y(e.x, e.z) + 0.2, e.z, { ...FX.dust, colours: DARK, n: 12 });
    if (e.type === "kindle") burst(e.x, yOf(e.y), e.z, { ...FX.spark, n: 40, speed: 3, up: 6, size: 0.1, life: 0.9, spread: 0.6 });
    if (e.type === "ash") burst(e.x, yOf(e.y) - 0.2, e.z, { ...FX.dust, colours: ["#d9d4cd", "#b9b3ad", "#8f8a88"], n: 10, up: 1 });
    if (e.type === "burned") { clearAway(cells); for (const c of cells) burst(c.x, yOf(c.height) + 0.6, c.z, { ...FX.dust, colours: ["#2b2428", "#ff8a2b", "#6a5d5c", "#d9d4cd"], n: 22, up: 3, spread: 0.9 }); }
    if (e.type === "breach") { clearAway(cells); for (const c of cells) burst(c.x, yOf(c.height) + 0.8, c.z, { ...FX.rust, n: 26, spread: 1.1, life: 1.1, size: 0.15 }); shake = 0.36; }
    if (e.type === "cut") { clearAway(cells); for (const c of cells) burst(c.x, yOf(c.height) + 0.6, c.z, { ...FX.dust, colours: ["#5f8a3a", "#86ad4d", "#3f6430"], n: 18, up: 3 }); shake = 0.1; }
    if (e.type === "withered") { clearAway(cells); for (const c of cells) burst(c.x, yOf(c.height) + 0.3, c.z, { ...FX.dust, colours: ["#8a6a3c", "#a98a52", "#6d5430"], n: 14 }); }
    if (e.type === "lamp") burst(e.x, feet + 0.8, e.z, { ...FX.spark, n: 14, speed: 1.6, up: 1.5, colours: ["#ffe27a", "#ffc83a", "#fff6cf"] });
    heatFx(e, y, cells);
    if (e.type === "splosh") drawSplosh(e.x, yOf(e.y), e.z);
    if (e.type === "paired") burst(e.x, y(e.x, e.z) + 0.6, e.z, FX.air);
    if (e.type === "dud") burst(e.x, y(e.x, e.z) + 0.1, e.z, { ...FX.dust, n: 7, up: 1.1, size: 0.09, colours: ["#f3efe8", "#d8d2cc"] });
    if (["bubble", "drift", "stream", "pop", "stale"].includes(e.type)) burst(e.x, feet + 0.4, e.z, FX.air);
    if (["root", "anchor", "dash", "loose"].includes(e.type)) burst(e.x, y(e.x, e.z) + 0.1, e.z, { ...FX.sand, n: e.type === "loose" ? 8 : 18, up: 2 });
    if (["burst", "pounce", "slam"].includes(e.type)) { burst(e.x, y(e.x, e.z) + 0.1, e.z, { ...FX.sand, n: 36, up: 5 }); shake = 0.2; }
    if (e.type === "brace") { burst(e.x, y(e.x, e.z) + 0.6, e.z, { ...FX.sand, n: 30 }); shake = 0.24; }
    if (e.type === "unlock" && state.study) { const s = state.study; for (const up of [2, 4]) burst(s.x, yOf(game.cellAt(s.x, s.z).height) + 0.8, s.z + 0.3, { ...FX.spark, n: 30, up, life: 0.9, colours: ["#fff1c4", "#ffc14d", "#ffe08a"] }); }
    if (e.type === "crash") { burst(e.x, y(e.x, e.z) + 0.4, e.z, { ...FX.spark, n: 30, colours: ["#c3ced8", "#8b99a8", "#fff1c4"], size: 0.1 }); shake = 0.26; }
    if (e.type === "swell") burst(e.x + e.dir.x * 0.6, y(e.x, e.z) + 0.5, e.z + e.dir.z * 0.6, { ...FX.air, colours: ["#d5e07c", "#eef3b4", "#b9c65a"], n: 22, speed: 2.4 });
    if (e.type === "spark") burst(e.x + e.dir.x * 0.6, y(e.x, e.z) + 0.7, e.z + e.dir.z * 0.6, { ...FX.spark, n: 20, speed: 1.6 });
    if (e.type === "ignite") shake = 0.12;
    if (e.type === "flash") for (const g of e.at) burst(g.x, yOf(g.y) + 0.4, g.z, { ...FX.spark, n: 18, up: 4, size: 0.11 });
    if (e.type === "flame_out") burst(e.x, yOf(e.y) + 0.3, e.z, { ...FX.dust, colours: ["#6b5a58", "#8a7672", "#ff8a2b"], n: 12 });
    if (!calm && e.type === "cue" && e.name === "woodKnock") tug = 1;
    if (e.type === "thud") { burst(e.x, y(e.x, e.z) + 0.3, e.z, FX.dust); shake = 0.16; }
    if (e.type === "fizzle") burst(e.x, yOf(state.player.ground) + 0.5, e.z, { ...FX.dust, n: 4 });
    if (e.type === "test") { studyCast = 0.45; const s = studies.find((s) => s.name === e.name); TOOLS[e.tool](s); }
    if (e.type === "crumble") { const s = studies.find((o) => o.cell === cells[0]); s.g.visible = false; for (const up of [2, 4]) burst(s.x, s.g.position.y + 0.8, s.z, { ...FX.rust, n: 44, up, life: 1.2 }); shake = 0.22; }
  }

  // ----- one frame -----
  let walk = 0, studyCast = 0, footing = state.player.ground, ahead = 0, below = 0; // footing: the height you last stood at, so the camera doesn't bob with each jump
  const stand = { x: state.player.x, z: state.player.z, away: false };
  function draw(dt, time, aim, title = false, show = true) {
    const p = state.player, studying = state.mode === "study" ? state.study : null;
    tug = Math.max(0, tug - dt * 2);
    for (const move of moving) move(calm ? time * 0.25 : time);
    for (const w of waves) { w.map.offset.x -= w.x * dt; w.map.offset.y += w.y * dt; }
    for (const f of fires) { f.light.intensity = 6 + Math.sin(time * 9) * 0.8 + Math.sin(time * 23) * 0.6; if (!(f.cell?.chill > 0) && Math.random() < dt * 9) burst(f.g.position.x + 0.25, f.g.position.y + 1, f.g.position.z, FX.ember); }
    for (const c of chimneys) if (quarter === 0 && Math.random() < dt * 2.6) burst(c.x, c.y, c.z, FX.smoke); // from any other side, it drifts in front of you

    for (const s of studies) {
      s.heat = Math.max(0, s.heat - dt); s.shake = Math.max(0, s.shake - dt);
      const k = clamp(s.heat, 0, 1); for (const { m, from, cold } of s.mats) { m.emissive.lerpColors(from, HOT, k * 0.8); m.color.lerpColors(cold, SCORCH, k * 0.8); }
      s.g.position.x = s.x + (s.shake ? Math.sin(time * 70) * 0.05 * s.shake * 3 : 0);
      if (s.heat > 0.3 && Math.random() < dt * 24) burst(s.x, s.g.position.y + 0.6, s.z + 0.2, { ...FX.ember, spread: 0.8 });
    }

    // Turning the view. It swings back for studying and the title, which are laid out to be seen from the front.
    const shot = !title && state.mode === "talk" && state.talk.scene.camera, to4 = studying || title || shot ? Math.round(turns / 4) * 4 : turns, turnTo = (to4 * Math.PI) / 2; quarter = ((to4 % 4) + 4) % 4;
    yaw = calm || Math.abs(turnTo - yaw) < 0.002 ? turnTo : yaw + (turnTo - yaw) * (1 - Math.exp(-dt * 9));
    right.x = near.z = Math.cos(yaw); near.x = Math.sin(yaw); right.z = -near.x;
    cutWalls(calm ? 1 : 1 - Math.exp(-dt * 12)); fronts.forEach((m, q) => (m.visible = q === quarter)); roof?.draw(cutAt(yaw)); for (const c of chimneys) c.show(quarter !== 2); // from behind, the chimneys would be in the way
    if (beam) { beam.rotation.y = yaw; beam.visible = !game.closed(); beamLight.intensity = game.closed() ? 0 : 7; }

    // the player
    const look = toScreen(p.look, quarter), side = Math.abs(look.x) > Math.abs(look.z) * 0.9, facing = side ? "side" : look.z < 0 ? "up" : "down", flip = side && look.x < 0; // as seen from here
    const settle = (a, ground) => { const y = yOf(ground); a.y = a.y === null ? y : a.y + (y - a.y) * Math.min(1, dt * 14); return a.y; };
    const feet = game.feet(p), flying = p.air && !p.swim, pit = game.cellAt(p.x, p.z).kind === "pit";
    if (!flying && !p.lost) footing = feet; else if (feet < footing && !pit) footing = feet;
    walk = (p.moving || p.swim) && state.mode === "play" ? walk + dt * (p.swim ? 4 : 8.5) : 0;
    const beat = flying ? 1 : p.moving || p.swim ? [1, 0, 2, 0][Math.floor(walk) % 4] : 0;
    hero.show("player", p.cast ? `cast_${facing}` : `${facing}_${beat}`, flip);
    const fallen = state.mode === "dead", beside = studying ? { x: studying.x - 1, z: studying.z + 0.72 } : p, ease = studying || stand.away ? Math.min(1, dt * 12) : 1;
    stand.x += (beside.x - stand.x) * ease; stand.z += (beside.z - stand.z) * ease; stand.away = !!studying || Math.hypot(stand.x - p.x, stand.z - p.z) > 0.05;
    if (studying) hero.show("player", p.cast || studyCast > 0 ? "cast_side" : "side_0", false); studyCast -= dt;
    if (flying) hero.y = yOf(feet); else settle(hero, feet - p.sunk * 0.75);
    hero.mesh.position.set(stand.x, hero.y + (fallen ? 0.12 : 0), stand.z); hero.mesh.rotation.z = fallen ? 1.35 : p.swim && p.moving && side ? (flip ? 0.5 : -0.5) : 0; hero.mesh.scale.y = tall();
    hero.mesh.visible = !p.lost && (calm || !!studying || !(p.hurt > 0 && !fallen && Math.floor(time * 14) % 2 === 0));
    hero.mat.color.set(fallen ? "#8f7f8a" : calm && p.hurt > 0 ? "#ff9f8f" : "#ffffff"); hero.blob.position.set(stand.x, hero.y + 0.02, stand.z + 0.03); hero.blob.visible = !p.air && !p.lost;
    const drop = game.shadow(), nothing = drop.over === "pit"; landing.visible = p.air && !p.lost && !studying; landing.position.set(drop.x, yOf(drop.y) + 0.03, drop.z); landing.rotation.z = yaw;
    landing.material.map = nothing ? ringMap : dropMap; landing.material.color.set(nothing ? "#ff9f8f" : "#1f0f13"); landing.material.opacity = nothing ? 0.9 : 0.55; landing.scale.setScalar(clamp(1.1 - (feet - drop.y) * 0.12, 0.7, 1.1));

    const washed = state.talk?.scene.pose === "washed"; if (lying) { lying.mesh.visible = lying.blob.visible = !!washed; lying.mesh.position.set(p.x, hero.y, p.z); lying.blob.position.set(p.x, hero.y + 0.02, p.z); lying.mesh.scale.y = tall(); if (washed) hero.mesh.visible = hero.blob.visible = false; }
    hero.ghost.visible = !p.sunk; if (p.sunk && !calm && Math.random() < dt * 20) burst(p.x, yOf(p.ground), p.z, { ...FX.sand, n: 2, up: 0.8 });
    const middle = hero.y + 0.62, sway = calm ? 0 : Math.sin(time * 5) * 0.04; bubble.visible = p.bubble > 0; bubble.position.set(stand.x + near.x * 0.1, middle, stand.z + near.z * 0.1); bubble.rotation.y = yaw; bubble.scale.set(1 + sway, 1 - sway, 1 + sway);
    if (p.bubble && p.bubble < 1.5 && !calm) bubble.visible = Math.floor(time * 10) % 2 === 0; // about to pop
    pockets.forEach((g, i) => { const k = state.pockets[i]; g.visible = !!k && (k.t > 1.2 || calm || Math.floor(time * 10) % 2 === 0); if (!k) return; const size = 0.72 * clamp(k.age / 0.3, 0.15, 1); g.position.set(k.x, yOf(k.y) + sway, k.z); g.rotation.y = yaw; g.scale.set(size * (1 + sway), size * (1 - sway), size * (1 + sway)); });
    for (const { c, g, mats } of growth) if (c.wilt !== undefined && g.visible) { const k = clamp(1 - c.wilt / game.metrics.powers.pocket.wilt, 0, 1); g.scale.y = 1 - k * 0.6; for (const { m, from } of mats) m.color.lerpColors(from, DEAD, Math.min(1, k * 1.5)); }
    if (!calm) licks.forEach((m, i) => { m.scale.y = 1 + Math.sin(time * 11 + i * 2.1) * 0.18 + Math.sin(time * 27 + i) * 0.08; });
    drawLamp(dt, time, stand.x, hero.y, stand.z); drawPebbles(time); drawHeat(dt, time);
    cap.visible = p.drift > 0 && (p.air || p.swim) && !p.bubble; cap.position.set(stand.x, hero.y + 1.35 + sway, stand.z);
    if (p.dash) burst(p.x, yOf(feet) + 0.35, p.z, p.dash.wet ? { ...FX.air, n: 3 } : { ...FX.sand, n: 3, up: 1.4 });
    holding(holds[0], p.rooted > 0, p.x, yOf(p.ground), p.z, dt); state.enemies.forEach((e, i) => holding(holds[i + 1], e.alive && e.rooted > 0, e.x, yOf(e.ground), e.z, dt));

    drawMark(p, time); drawCoals(dt, time);
    currents.draw(dt, time, { hand: hand.set(stand.x, hero.y + 0.85, stand.z), right, near, yaw, calm });

    // enemies
    state.enemies.forEach((e, i) => {
      const a = foes[i], E = game.enemyStats, health = game.healthOf(e), there = e.alive && !game.hiding(e); a.mesh.visible = a.blob.visible = there; // someone in the dark, out of your light, isn't drawn at all
      a.lane.visible = there && e.phase === "windup" && e.t < E.commit + 0.1;
      a.pips.forEach((m, n) => { m.visible = there && !e.armoured && n < health; m.material.color.set(n < e.hp ? "#ff8a2b" : "#4a2c33"); m.scale.y = tall(); const along = (n - (health - 1) / 2) * 0.21; m.rotation.y = yaw; m.position.set(e.x + right.x * along + near.x * 0.02, yOf(e.ground) + 1.95, e.z + right.z * along + near.z * 0.02); });
      if (wing || pitcher) {
        a.mesh.visible = a.lane.visible = false;
        a.blob.position.set(e.x, yOf(e.ground)+.04, e.z);
        (wing || pitcher)(e,time,yOf(e.ground),yaw,calm);
        return;
      }
      if (shells[i]) shells[i].visible = there && e.armoured;
      if (a.fire) drawFire(a, e, time, dt);
      if (!there) return;
      const across = toScreen(e.dir, quarter).x; a.flip = quarter === 0 ? e.flip : Math.abs(across) > 0.15 ? across < 0 : !!a.flip;
      const name = (e.armoured && !level.cover) || level.plain ? "enemy_armoured" : "enemy_bare", up = settle(a, e.ground), asleep = e.phase === "sleep";
      a.show(name, e.flash > 0 || e.phase === "stagger" ? "hit" : ["windup", "wake", "swell", "spark", "ignite", "steer"].includes(e.phase) ? "windup" : asleep ? "sleep" : `walk_${Math.floor(time * (e.phase === "charge" ? 14 : 6)) % 2}`, a.flip);
      const jig = e.phase === "windup" ? Math.sin(time * 60) * 0.03 : 0;
      a.mesh.position.set(e.x + right.x * jig, up, e.z + right.z * jig); a.mesh.scale.y = tall() * (asleep ? 0.97 + Math.sin(time * 2) * 0.03 : e.phase === "charge" ? 0.92 : 1);
      if (asleep && (a.snore = (a.snore ?? 0) - dt) <= 0) { a.snore = 1.1; const z = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), new THREE.MeshBasicMaterial({ map: snore, alphaTest: 0.5, toneMapped: false })), from = a.flip ? -0.5 : 0.5; later(z, 2, (k) => { z.visible = state.enemies[i].alive && state.enemies[i].phase === "sleep" && !game.hiding(state.enemies[i]); const along = from + Math.sin(k * 5) * 0.1; z.rotation.y = yaw; z.position.set(e.x + right.x * along + near.x * 0.05, up + 0.95 + k * 1.1, e.z + right.z * along + near.z * 0.05); const size = k < 0.15 || k > 0.85 ? 0.6 : 1; z.scale.set(size, size * tall(), 1); }); }
      a.mat.color.set(e.chill > 0 ? "#a5d8ec" : asleep ? "#a89da6" : e.phase === "windup" && (calm || Math.floor(time * 16) % 2) ? "#ffb38a" : "#ffffff"); a.blob.position.set(e.x, up + 0.02, e.z + 0.03);
      a.lane.position.set(e.x, up + 0.03, e.z); a.lane.rotation.y = Math.atan2(-e.dir.x, -e.dir.z);
      if (shells[i]) { shells[i].position.set(e.x + right.x * jig, up, e.z + right.z * jig); shells[i].rotation.y = yaw; }
      if (!e.armoured && !level.plain && !(e.chill > 0) && Math.random() < dt * 8) burst(e.x, up + 0.8, e.z, FX.ember);
    });

    // conjured metal
    for (const [key, m] of made) {
      if (m.gone) { m.rise -= dt * 5; if (m.rise <= 0) { scene.remove(m.group); made.delete(key); continue; } } else if (m.rise < 1) m.rise = Math.min(1, m.rise + dt * 4.2);
      const k = clamp(m.rise, 0, 1), ease = 1 - (1 - k) ** 3;
      m.group.visible = k > 0; if (m.kind === "block") m.group.scale.y = Math.max(0.01, ease); else m.group.scale.set(Math.max(0.01, ease), 1, 1);
    }
    for (let i = hotList.length - 1; i >= 0; i--) { const h = hotList[i]; h.t -= dt; const k = clamp(h.t / h.all, 0, 1); h.material.emissive.copy(HOT).multiplyScalar(k * k); h.material.color.lerpColors(h.cold, SCORCH, Math.min(1, k * 1.6)); if (h.t <= 0) hotList.splice(i, 1); }
    for (let i = brief.length - 1; i >= 0; i--) { const b = brief[i]; b.t += dt; const k = b.t / b.all; if (k >= 1) { scene.remove(b.o); brief.splice(i, 1); } else b.at(k); }
    for (let i = 0; i < MAX; i++) {
      const s = specks[i]; if (s.life <= 0) continue;
      if (quarter && s.smoke) s.life = 0;
      s.life -= dt; s.vy -= s.gravity * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      const k = s.life > 0 ? s.size * Math.min(1, (s.life / s.all) * 2) : 0; speckMesh.setMatrixAt(i, M4.compose(V(s.x, s.y, s.z), Q.identity(), V(k, k, k)));
    }
    speckMesh.instanceMatrix.needsUpdate = true;

    // the aim marker
    marks.forEach((m, i) => {
      const cell = aim?.cells[i]; m.visible = !!cell; if (!cell) return;
      m.position.set(cell.x, yOf(cell.kind === "gate" ? cell.height : game.top(cell)) + 0.035, cell.z);
      m.material.color.set(aim.ok ? "#ffb02e" : "#a08f86"); m.material.opacity = aim.ok ? 0.8 + Math.sin(time * 6) * 0.15 : 0.45;
    });

    const goal = game.goalNow(), at = !studying && !title && state.mode === "play" && goal?.mark && level.cells[goal.mark[1] * level.cols + goal.mark[0]], far = at && Math.hypot(at.x - p.x, at.z - p.z);
    const person = goal?.over, flat = at && !person && (at.kind === "floor" || at.kind === "gap") && !at.exit; spot.visible = !!flat || !!person && !!at; arrow.visible = !!at && (flat || person || far > 1.6);
    if (at) { const y = yOf(game.top(at)) + (flat ? 0.95 : person ? 2.5 : 2.35); const out = flat ? 0 : 0.3; arrow.scale.y = tall(); arrow.rotation.y = yaw; arrow.position.set(at.x + near.x * out, y + (calm ? 0 : Math.sin(time * 4) * 0.12), at.z + near.z * out); spot.position.set(at.x, yOf(game.top(at)) + 0.04, at.z); spot.material.opacity = 0.75 + Math.sin(time * 4) * 0.2; }

    // The camera follows, and turns when asked. It leans in on whatever is being studied, and stands back beside the title.
    const s = studying, ground = s ? yOf(game.cellAt(s.x, s.z).height) : yOf(footing);
    // It eases up for a fight, and looks a little ahead of the way you're going.
    const fight = state.enemies.some((e) => e.alive && !["sleep", "return"].includes(e.phase)), aimAt = radians(fight ? Math.max(CAMERA.fight, CAMERA.angles[angle]) : CAMERA.angles[angle]);
    tilt += (aimAt - tilt) * (Math.abs(aimAt - tilt) < 1e-4 ? 1 : Math.min(1, dt * 4));
    if (state.mode === "play" && p.moving && !p.push) ahead += ((side ? (flip ? -1 : 1) : 0) * CAMERA.ahead * clamp(camera.aspect / 1.5, 0.45, 1) - ahead) * Math.min(1, dt * 1.8);
    // From the side, a level's long way runs down the screen, under the buttons. So look further down: at an enemy that's there, or the way you're walking.
    const lower = state.enemies.filter((e) => e.alive).map((e) => toScreen({ x: e.x - p.x, z: e.z - p.z }, quarter)).filter((v) => v.z > 0 && Math.hypot(v.x, v.z) < 5.5).map((v) => v.z)[0];
    if (state.mode === "play") below += ((quarter % 2 ? (lower ? Math.min(2.6, lower * 0.8) : facing === "down" ? CAMERA.ahead : 0) : 0) - below) * Math.min(1, dt * 1.8);
    const to = title ? { x: level.start.x + 3.4, y: 0.6, z: level.rows / 2 - 0.6, zoom: 1.22 } : s ? { x: s.x, y: ground + 0.6, z: s.z + 0.2, zoom: 0.55 } : { x: p.x + right.x * (calm || fight ? 0 : ahead) + near.x * (below - 0.4), y: ground + 0.5, z: p.z + right.z * (calm || fight ? 0 : ahead) + near.z * (below - 0.4), zoom: 1 };
    if (person && at && far < 8 && to.zoom === 1) { to.x += (at.x - p.x) * 0.4; to.z += (at.z - p.z) * 0.4; } // someone to talk to: keep them in the picture
    const f = eye.set ? 1 - Math.exp(-dt * (s ? 5 : 6)) : 1; eye.set = true;
    for (const k of Object.keys(to)) eye[k] += (to[k] - eye[k]) * f;
    const dist = 20.5 * clamp((1.5 * innerHeight) / innerWidth, 1, 1.75) * (height / innerHeight) * eye.zoom; // the panel makes the picture smaller, so show less around you and keep everyone the same size
     shake = Math.max(0, shake - dt * 0.9);
    scene.fog.near = dist + 4; scene.fog.far = dist + look.fog; // the haze keeps its distance when a narrow screen pushes the camera back
    const jolt = calm ? 0 : shake * shake * 1.6, jx = (Math.random() - 0.5) * jolt, jy = (Math.random() - 0.5) * jolt;
    camera.position.set(eye.x + jx + near.x * Math.cos(tilt) * dist, eye.y + Math.sin(tilt) * dist + jy, eye.z + near.z * Math.cos(tilt) * dist); camera.lookAt(eye.x + jx, eye.y + jy, eye.z); view = tilt;
    sun.target.position.set(eye.x, 0, eye.z - 1); sun.position.set(eye.x - 11, 15, eye.z + 9);
    // A talk can bring a camera of its own. It glides there, and back again.
    if (shot) film.to = { ...shot, ...(camera.aspect < 1 ? shot.upright : camera.aspect > 2.4 && shot.wide) };
    film.k = title ? 0 : calm ? (shot ? 1 : 0) : clamp(film.k + (shot ? 1 : -1) * dt / (film.to?.slow ? 2.6 : 0.8), 0, 1);
    if (film.k && film.to) {
      const k = film.k * film.k * (3 - 2 * film.k), t = film.to, mix = (a, b) => a + (b - a) * k, x = mix(eye.x, t.x), y = mix(eye.y, t.y), z = mix(eye.z, t.z), far = mix(dist, t.far), lean = mix(tilt, radians(t.tilt)); view = lean;
      camera.position.set(x + near.x * Math.cos(lean) * far, y + Math.sin(lean) * far, z + near.z * Math.cos(lean) * far); camera.lookAt(x, y, z);
      if (t.fog) { scene.fog.near = mix(scene.fog.near, far + t.fog[0]); scene.fog.far = mix(scene.fog.far, far + t.fog[1]); } else { scene.fog.near = far + 4; scene.fog.far = far + look.fog; }
      const wide = clamp(far / 30, 1, 2.4); Object.assign(sun.shadow.camera, { left: -15 * wide, right: 15 * wide, top: 13 * wide, bottom: -13 * wide }); sun.shadow.camera.updateProjectionMatrix(); sun.target.position.set(x, 0, z - 1); sun.position.set(x - 11, 15, z + 9);
    }
    if (still) { // a picture: the camera stays put, and you aren't in it
      const from = { ...still, ...(camera.aspect < 1 ? still.upright : camera.aspect > 2.4 && still.wide) }; tilt = view = radians(from.tilt); scene.fog.near = from.far + 8; scene.fog.far = from.far + 60;
      camera.position.set(from.x, from.y + Math.sin(tilt) * from.far, from.z + Math.cos(tilt) * from.far); camera.lookAt(from.x, from.y, from.z); sun.target.position.set(from.x, 0, from.z); sun.position.set(from.x - 11, 15, from.z + 9);
      hero.mesh.visible = hero.blob.visible = landing.visible = arrow.visible = spot.visible = false;
    }
    camera.updateMatrixWorld(); hero.upright(); for (const a of foes) a.upright(); if (lying) lying.upright(); for (const a of cast) { a.mesh.scale.y = tall(); a.upright(); }
    if (show) { renderer.render(scene, camera); drawn = true; }
  }

  // put back anything a save already built
  for (const c of level.cells) { if (c.block) makeBlock(c, true); if (c.bridge) makeBridge(c, true); }
  if (gateCells.some((c) => c.broken)) bars.visible = false;
  clearAway(level.cells.filter((c) => c.broken));
  for (const s of studies) if (s.cell.broken) s.g.visible = false;
  resize(); const watch = new ResizeObserver(resize); watch.observe(canvas);
  const heights = new Map(studies.map((s) => [s.name, new THREE.Box3().setFromObject(s.g).max.y + 0.35]));

  return {
    draw, handle, groundAt, thingAt, screenAt, renderer, scene, camera,
    icon: (name, frame = "0") => frames[name].t[frame].image,
    topOf: (s) => heights.get(s.name),
    get angle() { return angle; }, get tilt() { return (tilt * 180) / Math.PI; }, get landing() { return landing; },
    get quarter() { return ((turns % 4) + 4) % 4; }, turn: () => { turns++; },
    setAngle: (n) => { angle = n; },
    setCalm: (v) => { calm = v; },
    setQuality(ratio, shadow, lamps = true) { if (lantern) lantern.light.visible = lamps; sharpness = ratio; if (sun.shadow.mapSize.x !== shadow) { sun.shadow.mapSize.set(shadow, shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; } resize(); },
    dispose() { watch.disconnect(); renderer.dispose(); renderer.forceContextLoss(); },
  };
}
const marks0 = corners();
const pointer = texture(11, 11, (g) => ["..kkkkkkk..", "..kyyyyyk..", "..kyYYYuk..", "..kyYYYuk..", "kkkyYYYukkk", "kyyyYYYuuuk", ".kyYYYYYuk.", "..kyYYYuk..", "...kyYuk...", "....kuk....", ".....k....."].forEach((row, y) => [...row].forEach((c, x) => { if (c !== ".") { g.fillStyle = { k: "#3a1f24", y: "#ffd98a", Y: "#ffc247", u: "#d08a1c" }[c]; g.fillRect(x, y, 1, 1); } })), false);
const snore = texture(7, 7, (g) => { g.fillStyle = "#3a1f24"; g.fillRect(0, 0, 7, 7); g.fillStyle = "#fff4e2"; g.fillRect(1, 1, 5, 1); g.fillRect(4, 2, 1, 1); g.fillRect(3, 3, 1, 1); g.fillRect(2, 4, 1, 1); g.fillRect(1, 5, 5, 1); }, false);
