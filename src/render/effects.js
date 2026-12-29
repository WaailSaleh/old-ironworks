// Sparks, dust and smoke, and shapes that only last a moment. render.js says which event gets which.
import * as THREE from "../../vendor/three/three.min.js";
import { METAL, HOT, clamp } from "./textures.js";
import { LIT } from "../currents.js";

const RUST = "#b0532a";

export function makeEffects(stage) {
  const { game, scene, box, M4, Q, V, yOf, lambert, part } = stage;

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
    const material = lambert(METAL), g = new THREE.Group(); stage.heat(material, 0.6);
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
  const later = (o, all, at) => { scene.add(o); brief.push({ o, t: 0, all, at }); };
  function drawSplosh(x, y, z) { // a yellow flash, and the water it threw up
    burst(x, y, z, { colours: ["#ffffff", "#dcfff6", "#8fdcd6"], speed: 3.4, up: 7, size: 0.13, life: 0.8, n: 46, spread: 0.5 }); burst(x, y, z, { ...FX.spark, colours: ["#fff3b0", "#ffd23a", "#ffb02e"], n: 34, speed: 5, up: 4.5, size: 0.1 });
    for (const [size, colour, all] of [[1.8, "#ffcf3a", 0.3], [1.1, "#fff6c8", 0.2]]) { const o = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: colour, transparent: true, depthWrite: false })); o.renderOrder = 7; o.position.set(x, y, z); scene.add(o); brief.push({ o, t: 0, all, at: (k) => { o.scale.setScalar(size * (0.3 + 0.7 * Math.sqrt(k))); o.material.opacity = 0.7 * (1 - k); } }); }
    stage.shake = 0.3;
  }
  const MOLTEN = { colours: ["#ffb25a", "#ffe0a8", "#eef4f8"], speed: 0.3, up: 0.4, size: 0.09, life: 0.45, gravity: 0, n: 1, spread: 0.1 };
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
    if (e.type === "tankburst") { burst(e.x, y(e.x, e.z) + 0.9, e.z, { ...FX.rust, colours: FROST, n: 46, speed: 4.5, up: 4 }); stage.shake = 0.26; }
    if (e.type === "relit") burst(e.x, y(e.x, e.z) + 0.9, e.z, { ...FX.spark, n: 14 });
  }
  function pressPoint(c, dir) { // one clear point, driven in
    const g = new THREE.Group(), gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), new THREE.MeshLambertMaterial({ color: "#dffaff", emissive: "#6fb4c4", flatShading: true })), a = Math.atan2(-dir.z, dir.x), edge = { x: c.x - dir.x * 0.6, z: c.z - dir.z * 0.6 }; gem.scale.set(2.2, 0.8, 0.8); g.add(gem); g.rotation.y = a; scene.add(g);
    brief.push({ o: g, t: 0, all: 0.4, at: (k) => { const back = 0.9 * (1 - Math.min(1, k * 4)); g.position.set(edge.x - dir.x * back, yOf(c.height) + 0.8, edge.z - dir.z * back); g.scale.setScalar(k > 0.7 ? Math.max(0.01, (1 - k) / 0.3) : 1); } });
  }
  function drawFlare(x, y, z) {
    burst(x, y, z, { ...FX.spark, n: 60, speed: 6, up: 5, size: 0.12, life: 0.7, spread: 0.8 }); burst(x, y, z, { ...FX.dust, n: 16, up: 2.4, size: 0.18 }); stage.shake = 0.32;
      for (const [size, colour, all] of [[2.1, "#ff8a2b", 0.34], [1.4, "#ffd27a", 0.26], [0.8, "#fffbe8", 0.18]]) { const o = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: colour, transparent: true, depthWrite: false })); o.renderOrder = 7; o.position.set(x, y, z); scene.add(o); brief.push({ o, t: 0, all, at: (k) => { o.scale.setScalar(size * (0.3 + 0.7 * Math.sqrt(k))); o.material.opacity = 0.75 * (1 - k); } }); }
  }
  function drawEffects(dt) {
    for (let i = brief.length - 1; i >= 0; i--) { const b = brief[i]; b.t += dt; const k = b.t / b.all; if (k >= 1) { scene.remove(b.o); brief.splice(i, 1); } else b.at(k); }
    for (let i = 0; i < MAX; i++) {
      const s = specks[i]; if (s.life <= 0) continue;
      if (stage.quarter && s.smoke) s.life = 0;
      s.life -= dt; s.vy -= s.gravity * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      const k = s.life > 0 ? s.size * Math.min(1, (s.life / s.all) * 2) : 0; speckMesh.setMatrixAt(i, M4.compose(V(s.x, s.y, s.z), Q.identity(), V(k, k, k)));
    }
    speckMesh.instanceMatrix.needsUpdate = true;
  }

  return { burst, FX, spikes, sweep, later, drawSplosh, MOLTEN, heatFx, pressPoint, drawFlare, drawEffects };
}
