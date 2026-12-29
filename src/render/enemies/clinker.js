// What only the Clinker has: its gas and flame, and the stone it can hide in.
import * as THREE from "../../../vendor/three/three.min.js";
import { clamp } from "../textures.js";

export function makeClinker(stage) {
  const { game, level, state, scene, yOf, lambert } = stage;

  // Its gas, once the armour is off, and the flame it steers. The shapes are made once and reused, with one light between them.
  function fuelAndFire() {
    const B = game.metrics.enemy.fire, ball = new THREE.IcosahedronGeometry(1, 1), many = (n, make) => Array.from({ length: n }, () => { const o = make(); o.visible = false; scene.add(o); return o; });
    const cone = (r, h, colour) => { const g = new THREE.ConeGeometry(r, h, 6); g.translate(0, h / 2, 0); return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: colour })); }, tongue = (size) => { const g = new THREE.Group(); for (const [r, h, x, z, colour] of [[0.3, 0.8, 0, 0, "#ff8a2b"], [0.17, 0.52, 0.17, 0.12, "#ffb03c"], [0.15, 0.46, -0.16, 0.14, "#ffb03c"], [0.13, 0.4, 0, 0.24, "#fff1c4"]]) { const m = cone(r * size, h * size, colour); m.position.set(x * size, 0, z * size); g.add(m); } return g; };
    const cloud = () => { const m = new THREE.Mesh(ball, new THREE.MeshBasicMaterial({ color: "#d5e07c", transparent: true, opacity: 0.4, depthWrite: false })); m.renderOrder = 1; return m; }, ring = () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: stage.ringMap, transparent: true, depthWrite: false, toneMapped: false })); m.rotation.x = -Math.PI / 2; m.renderOrder = 1; return m; }; // before the sprites, so they never hide anyone
    const light = new THREE.PointLight("#ff8a35", 0, 6, 1.6); scene.add(light);
    return { clouds: many(B.puffs, cloud), rings: many(B.puffs + 1, ring), burning: many(B.puffs, () => tongue(1)), head: many(1, () => tongue(1.15))[0], tail: many(5, () => tongue(0.85)), breath: many(5, cloud), light };
  }
  function drawFire(a, e, time, dt) {
    const F = a.fire, B = game.enemyStats.fire, f = e.alive ? e.fire : null, flick = (i) => (stage.calm ? 1 : 1 + Math.sin(time * 13 + i * 2.1) * 0.16 + Math.sin(time * 29 + i) * 0.07), hot = e.phase === "spark" && (stage.calm || Math.floor(time * 16) % 2 === 0); // the gas glints just before it lights
    F.clouds.forEach((m, i) => {
      const g = e.alive ? e.gas[i] : null, lit = g?.burn > 0, r = F.rings[i], t = F.burning[i]; m.visible = !!g && !lit; r.visible = !!g; t.visible = lit; if (!g) return;
      const size = B.spread * clamp(g.age / 0.25, 0.2, 1), sway = stage.calm ? 0 : Math.sin(time * 3 + i * 1.7) * 0.05;
      m.position.set(g.x, yOf(g.y) + 0.34 + sway, g.z); m.scale.set(size, size * 0.72, size); m.material.color.set(hot ? "#ffc14d" : "#d5e07c"); m.material.opacity = hot ? 0.7 : 0.45;
      r.position.set(g.x, yOf(g.y) + 0.03, g.z); r.scale.setScalar(size * 2); r.rotation.z = stage.yaw; r.material.color.set(lit || e.phase !== "swell" ? "#ff6a2b" : "#e9f28f"); r.material.opacity = 0.9;
      if (lit) { t.position.set(g.x, yOf(g.y), g.z); t.rotation.y = stage.yaw; t.scale.set(1, flick(i) * clamp(g.burn / 0.15, 0.2, 1), 1); if (Math.random() < dt * 14) stage.burst(g.x, yOf(g.y) + 0.5, g.z, stage.FX.ember); }
    });
    const mark = F.rings.at(-1), lit = e.alive && e.gas.find((g) => g.burn > 0); F.head.visible = mark.visible = !!f; F.light.intensity = f || lit ? 6 * flick(3) : 0; if (f || lit) F.light.position.set((f ?? lit).x, yOf((f ?? lit).y) + 0.9, (f ?? lit).z);
    F.tail.forEach((m, i) => { const at = f?.tail[i]; m.visible = !!at; if (!at) return; const size = 0.85 - i * 0.15; m.position.set(at.x, yOf(f.y), at.z); m.rotation.y = stage.yaw; m.scale.set(size, size * flick(i), size); });
    F.breath.forEach((m, i) => { m.visible = !!f; if (!f) return; const k = ((stage.calm ? 0 : time * 0.9) + i / 5) % 1, size = 0.13 + 0.12 * Math.sin(k * Math.PI); m.position.set(e.x + (f.x - e.x) * k, yOf(f.y) + 0.5 - k * 0.25, e.z + (f.z - e.z) * k); m.scale.setScalar(size); }); // the gas that keeps it going
    if (!f) return;
    const grow = clamp(1 - f.wait / B.gather, 0.35, 1); F.head.position.set(f.x, yOf(f.y), f.z); F.head.rotation.y = stage.yaw; F.head.scale.set(grow, grow * flick(1), grow);
    mark.position.set(f.x, yOf(f.y) + 0.03, f.z); mark.rotation.z = stage.yaw; mark.scale.setScalar(1 + (f.wait > 0 && !stage.calm ? f.wait : 0)); mark.material.color.set(f.wait > 0 ? "#ffd27a" : "#ff6a2b"); mark.material.opacity = 0.9;
    if (Math.random() < dt * 20) stage.burst(f.x, yOf(f.y) + 0.6, f.z, stage.FX.ember);
  }
  const shells = state.enemies.map(() => { // it peers out over the top
    if (!level.cover) return null; const g = new THREE.Group(), tones = ["#8d8f94", "#7d7f86", "#9da0a5"].map((m) => lambert(m));
    [[0.34, -0.42, 0.3, 0.18], [0.36, 0.4, 0.3, 0.2], [0.33, 0, 0.26, 0.36], [0.27, -0.66, 0.6, 0], [0.27, 0.64, 0.6, 0], [0.24, -0.3, 0.68, 0.24], [0.23, 0.3, 0.7, 0.24]].forEach(([r, x, y, z], i) => { const o = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), tones[i % 3]); o.position.set(x, y, z); o.rotation.set(r * 9, i * 2, x * 4); o.castShadow = true; g.add(o); });
    scene.add(g); return g;
  });

  return { shells, fuelAndFire, drawFire };
}
