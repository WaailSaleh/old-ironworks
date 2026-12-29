// The dark, and the lamp you carry through it.
import * as THREE from "../../vendor/three/three.min.js";
import { texture, clamp } from "./textures.js";

export function makeDark(stage) {
  const { game, level, state, still, scene, right, near, yOf, cellAt } = stage;

  // ----- the dark, and the lamp you carry through it -----
  // The dark is one flat sheet over the ground that hides pits, and it opens round your lamp. That costs almost nothing.
  // On a device that keeps up, a real light joins in and colours the walls. setQuality takes it away again on a slow one.
  const lantern = game.powers.includes("lamp") && !still ? carryLamp() : null;
  function darkness() {
    const spots = [], quad = (...p) => { for (const i of [0, 1, 2, 0, 2, 3]) spots.push(...p[i]); };
    for (const c of level.gloomy) {
      const { c: x, r: z } = c, y = yOf(c.height) + 0.12; quad([x, y, z + 1], [x + 1, y, z + 1], [x + 1, y, z], [x, y, z]);
      for (const [dc, dr] of stage.AWAY) { const n = cellAt(x + dc, z + dr); if (!n || n.kind === "wall" || n.height >= c.height) continue; const low = yOf(n.height) + 0.1, mx = c.x + dc * 0.52, mz = c.z + dr * 0.52, ax = dr * 0.5, az = dc * 0.5; quad([mx - ax, low, mz - az], [mx + ax, low, mz + az], [mx + ax, y, mz + az], [mx - ax, y, mz - az]); }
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
    lantern.on = clamp(lantern.on + (state.lit ? 3 : -3) * dt, 0, 1); const k = lantern.on, sway = stage.calm ? 0 : Math.sin(time * 3) * 0.03;
    lantern.g.visible = k > 0; lantern.g.scale.setScalar(Math.max(0.01, k)); lantern.g.position.set(x + right.x * 0.46 + near.x * 0.12, y + 0.95 + sway, z + right.z * 0.46 + near.z * 0.12);
    lantern.halo.rotation.set(-stage.view, stage.yaw, 0, "YXZ"); lantern.light.intensity = 9 * k; lantern.light.position.set(x + near.x * 0.5, y + 1.3, z + near.z * 0.5);
  }

  return { lantern, drawLamp };
}
