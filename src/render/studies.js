// What there is to study, and the tools each test uses on it. A new look is a new function in shapes.
import * as THREE from "../../vendor/three/three.min.js";
import { rusty, worldMapped, bricks, texture, clamp, HOT, SCORCH } from "./textures.js";
import { underwater, insand, inmine } from "../scenery.js";
import { wired } from "../currents.js";

export function makeStudies(stage) {
  const { level, look, scene, yOf, lambert, part, moving, fires } = stage;

  // ----- things to study -----
  const rust = rusty();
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
  // ----- tools: each test shows what you're doing to the thing -----
  const temper = texture(64, 8, (g) => { const f = g.createLinearGradient(0, 0, 64, 0); for (const [at, c] of [[0, "#9aa8b5"], [0.3, "#9aa8b5"], [0.42, "#e3c25c"], [0.52, "#a5562f"], [0.62, "#7b4596"], [0.74, "#3c66b8"], [0.88, "#9aa8b5"], [1, "#9aa8b5"]]) f.addColorStop(at, c); g.fillStyle = f; g.fillRect(0, 0, 64, 8); });
  const TOOLS = {
    hammer(s) {
      const g = new THREE.Group(), from = 1.15, to = -0.12; part(g, 0.95, 0.09, 0.09, 0.47, 0, 0, lambert("#8a5a2c")); part(g, 0.24, 0.46, 0.24, 0.98, 0, 0, lambert("#5f6d7b")); g.position.set(s.x - 0.92, s.g.position.y + 0.72, s.z + 0.5); let struck = false;
      stage.later(g, 0.62, (k) => { g.rotation.z = k < 0.25 ? from + (to - from) * (k / 0.25) ** 2 : to + 0.35 * Math.sin(Math.min(1, (k - 0.25) / 0.5) * Math.PI); g.visible = k < 0.95; if (k >= 0.25 && !struck) { struck = true; s.shake = 0.3; stage.shake = 0.12; stage.burst(s.x - 0.05, s.g.position.y + 0.7, s.z + 0.45, { ...stage.FX.spark, n: 26 }); stage.burst(s.x, s.g.position.y + 0.5, s.z + 0.4, { ...stage.FX.dust, n: 8 }); } });
    },
    flame(s) { s.heat = 2.2; },
    lens(s) {
      const g = new THREE.Group(), brass = lambert("#dfa438"); g.add(new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.055, 6, 24), brass)); g.add(new THREE.Mesh(new THREE.CircleGeometry(0.38, 24), new THREE.MeshBasicMaterial({ color: "#d8fbf4", transparent: true, opacity: 0.28, depthWrite: false }))); part(g, 0.1, 0.5, 0.09, 0, -0.66, 0, lambert("#7f4729"));
      g.rotation.set(-stage.tilt, 0, 0.5); stage.later(g, 1.7, (k) => { g.position.set(s.x + Math.cos(k * 7) * 0.2, s.g.position.y + 0.8 + Math.sin(k * 7) * 0.14, s.z + 0.75); g.scale.setScalar(Math.min(1, k * 8, (1 - k) * 8) || 0.01); });
    },
    magnet(s) {
      const g = new THREE.Group(), red = lambert("#c43f3a"), tip = lambert("#dbe7ef"); const arch = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.085, 6, 14, Math.PI), red); g.add(arch); for (const x of [-0.24, 0.24]) { part(g, 0.16, 0.2, 0.16, x, -0.1, 0, red); part(g, 0.17, 0.12, 0.17, x, -0.25, 0, tip); }
      g.rotation.x = -0.35; let caught = 0;
      stage.later(g, 1.9, (k) => { g.position.set(s.x + 0.08, s.g.position.y + 1.02 + 0.8 * (1 - Math.min(1, k * 4)) ** 2 + (k > 0.75 ? (k - 0.75) * 2.4 : 0), s.z + 0.42); g.scale.setScalar(Math.min(1, (1 - k) * 8) || 0.01); if (k > 0.24 && caught < 26) { caught++; stage.burst(s.x + 0.08, s.g.position.y + 0.42, s.z + 0.46, { n: 1, colours: ["#2b2832", "#1b1822", "#59545f"], speed: 0.35, up: 1.5, size: 0.075, life: 0.5, gravity: 0.6, spread: 0.55 }); } });
    },
    blade(s) { // temper colours creep along the metal as it warms
      const map = temper.clone(); map.wrapS = THREE.ClampToEdgeWrapping; map.repeat.x = 1; const g = new THREE.Group(), metal = new THREE.MeshLambertMaterial({ map, emissive: "#2a1c14" });
      part(g, 1.15, 0.2, 0.06, 0.18, 0, 0, metal); const tip = part(g, 0.142, 0.142, 0.06, 0.755, 0, 0, lambert("#9aa8b5")); tip.rotation.z = Math.PI / 4; part(g, 0.1, 0.4, 0.12, -0.42, 0, 0, lambert("#dfa438")); part(g, 0.34, 0.12, 0.1, -0.62, 0, 0, lambert("#7f4729"));
      g.rotation.set(-0.5, 0, 0.12); stage.later(g, 3, (k) => { map.offset.x = 0.75 - k * 1.5; g.position.set(s.x + 0.12, s.g.position.y + 1.18, s.z + 0.75); g.scale.setScalar(Math.min(1, k * 9, (1 - k) * 9) || 0.01); });
    },
  };

  function drawStudies(dt, time) {
    for (const s of studies) {
      s.heat = Math.max(0, s.heat - dt); s.shake = Math.max(0, s.shake - dt);
      const k = clamp(s.heat, 0, 1); for (const { m, from, cold } of s.mats) { m.emissive.lerpColors(from, HOT, k * 0.8); m.color.lerpColors(cold, SCORCH, k * 0.8); }
      s.g.position.x = s.x + (s.shake ? Math.sin(time * 70) * 0.05 * s.shake * 3 : 0);
      if (s.heat > 0.3 && Math.random() < dt * 24) stage.burst(s.x, s.g.position.y + 0.6, s.z + 0.2, { ...stage.FX.ember, spread: 0.8 });
    }
  }

  return { rust, studies, TOOLS, drawStudies };
}
