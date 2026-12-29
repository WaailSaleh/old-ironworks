// What stands in your way or burns: the gate and the way out, flames, plants, cracked walls and doors.
import * as THREE from "../../vendor/three/three.min.js";
import { glow, rnd, worldMapped, clamp, EMBER } from "./textures.js";

export function makeBarriers(stage) {
  const { game, level, still, scene, yOf, cellAt, lambert, part, fires } = stage;

  // ----- the gate and the way out -----
  const gateCells = level.cells.filter((c) => c.kind === "gate"), bars = new THREE.Group(), barMat = new THREE.MeshLambertMaterial({ map: stage.rust }), barLight = new THREE.MeshLambertMaterial({ map: stage.rust, color: "#b9c6d2" });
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
      part(g, 0.94, 1.9, 1, 0, 0.95, 0, worldMapped({ map: stage.brick })); part(g, 1, 0.12, 1.02, 0, 1.95, 0, lambert("#d3ba8e")); const dark = new THREE.MeshBasicMaterial({ color: "#2a1418" });
      for (const s of [-1, 1]) [[0.1, 1.55, 0.5], [-0.06, 1.15, -0.55], [0.12, 0.75, 0.6], [-0.02, 0.36, -0.4], [0.3, 1.0, 1.1], [-0.28, 0.6, -1.1]].forEach(([z, y, a]) => (part(g, 0.02, 0.5, 0.07, s * 0.48, y, z, dark).rotation.x = a));
      cracked.push({ c, g });
    }
  }
  function across(c) { return [[0, -1], [0, 1]].some(([dc, dr]) => { const n = cellAt(c.c + dc, c.r + dr); return n && (n.kind === "wall" || n.kind === c.kind); }); } // does the doorway run up and down the map?
  function hotGate(c, g) { // bars of a gate, glowing. They go dark and sink once the heat is out of them
    const bars = [], turn = new THREE.Group(); g.add(turn); if (across(c)) turn.rotation.y = Math.PI / 2; const bar = lambert("#ff7a2e", { emissive: "#d8430c" }), cold = lambert("#4d4650"); bars.push(bar);
    for (const x of [-0.4, -0.2, 0, 0.2, 0.4]) part(turn, 0.09, 1.7, 0.09, x, 0.85, 0, bar); for (const y of [0.35, 1.1, 1.6]) part(turn, 1, 0.09, 0.07, 0, y, 0, bar); part(g, across(c) ? 0.3 : 1, 0.05, across(c) ? 1 : 0.3, 0, 0.025, 0, cold);
    return { c, g, part: turn, k: c.broken ? 1 : 0, show: (k, time) => { const beat = stage.calm ? 0 : Math.sin(time * 3 + c.r) * 0.12; bar.color.lerpColors(new THREE.Color("#ff7a2e"), new THREE.Color("#4d4650"), Math.min(1, k * 2)); bar.emissive.set("#d8430c").multiplyScalar((1 - Math.min(1, k * 2)) * (0.85 + beat)); turn.scale.y = k > 0.5 ? Math.max(0.03, 1 - (k - 0.5) * 2) : 1; } };
  }
  function iceDoor(c, g) { // planks in a slab of ice. The ice shrinks away and takes the door down with it
    const ice = new THREE.MeshLambertMaterial({ color: "#bfe6f5", emissive: "#2f5a70", transparent: true, opacity: 0.72, flatShading: true }), white = lambert("#f2fbff", { emissive: "#3f5a66" }), wood = lambert("#6b4a35"), side = across(c), all = new THREE.Group(); g.add(all); if (side) all.rotation.y = Math.PI / 2;
    for (const x of [-0.32, 0, 0.32]) part(all, 0.3, 1.6, 0.12, x, 0.8, 0, wood); const slab = part(all, 1, 1.75, 0.5, 0, 0.87, 0, ice); slab.renderOrder = 2; part(all, 1.02, 0.14, 0.56, 0, 1.76, 0, white); for (let i = 0; i < 5; i++) { const o = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.3 + rnd() * 0.25, 5), white); o.rotation.x = Math.PI; o.position.set(-0.4 + i * 0.2, 1.56, 0.27); all.add(o); } for (const x of [-0.35, 0.05, 0.38]) part(all, 0.26, 0.14, 0.2, x, 0.07, 0.3, white);
    return { c, g, part: all, k: c.broken ? 1 : 0, show: (k) => { all.scale.set(1, Math.max(0.01, 1 - k), 1 - k * 0.6); all.visible = k < 1; } };
  }
  function drawFires(dt, time) {
    for (const f of fires) { f.light.intensity = 6 + Math.sin(time * 9) * 0.8 + Math.sin(time * 23) * 0.6; if (!(f.cell?.chill > 0) && Math.random() < dt * 9) stage.burst(f.g.position.x + 0.25, f.g.position.y + 1, f.g.position.z, stage.FX.ember); }
  }
  function drawBeam() { if (beam) { beam.rotation.y = stage.yaw; beam.visible = !game.closed(); beamLight.intensity = game.closed() ? 0 : 7; } }
  function drawPlants(time) {
    for (const { c, g, mats } of growth) if (c.wilt !== undefined && g.visible) { const k = clamp(1 - c.wilt / game.metrics.powers.pocket.wilt, 0, 1); g.scale.y = 1 - k * 0.6; for (const { m, from } of mats) m.color.lerpColors(from, DEAD, Math.min(1, k * 1.5)); }
    if (!stage.calm) licks.forEach((m, i) => { m.scale.y = 1 + Math.sin(time * 11 + i * 2.1) * 0.18 + Math.sin(time * 27 + i) * 0.08; });
  }
  function drawDoors(dt, time) {
    for (const d of doors) { if (d.c.broken && d.k < 1) { d.k = Math.min(1, d.k + dt * 1.5); if (Math.random() < dt * 26) stage.burst(d.g.position.x, d.g.position.y + 0.5, d.g.position.z, { ...stage.FX.smoke, size: 0.16, life: 0.8, spread: 0.8 }); } d.show(d.k, time); }
    for (const f of fires) if (f.cell) f.light.intensity *= f.cell.chill > 0 ? 0.08 : 1; for (const m of licks) if (m.userData.cell.chill > 0) m.scale.setScalar(0.22); else m.scale.x = m.scale.z = 1;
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
  function drawTimbers(dt) {
    for (const { c, g, mats } of timbers) if (c.char !== undefined && g.visible) { const k = clamp(1 - c.char / game.metrics.powers.burn.char, 0, 1); for (const m of mats) m.emissive.copy(EMBER).multiplyScalar(k); g.scale.y = 1 - k * 0.35; if (Math.random() < dt * 20) stage.burst(c.x, yOf(c.height) + 0.9, c.z, { ...stage.FX.ember, spread: 0.8 }); }
  }
  function breakGate() { bars.visible = false; for (const c of gateCells) stage.burst(c.x, yOf(c.height) + 0.9, c.z + 0.2, { ...stage.FX.rust, n: 60, spread: 1.4, life: 1.3 }); }
  function putBackBarriers() { // what a save already opened
    if (gateCells.some((c) => c.broken)) bars.visible = false;
    clearAway(level.cells.filter((c) => c.broken));
  }

  return { drawFires, drawBeam, drawPlants, drawDoors, clearAway, drawTimbers, breakGate, putBackBarriers };
}
