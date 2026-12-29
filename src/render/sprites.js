// Sprites: upright cards that always face the camera.
import * as THREE from "../../vendor/three/three.min.js";
import { texture, PX } from "./textures.js";

export function makeSprites(stage) {
  const { scene, camera, right, near, yOf, art } = stage;

  // ----- sprites -----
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
      const { position: at, scale, rotation } = mesh, depth = (camera.position.y - at.y) * Math.sin(stage.view) + ((camera.position.x - at.x) * near.x + (camera.position.z - at.z) * near.z) * Math.cos(stage.view), lean = (((camera.position.x - at.x) * right.x + (camera.position.z - at.z) * right.z) * Math.sin(stage.view)) / depth;
      const c = Math.cos(rotation.z), s = Math.sin(rotation.z), up = [s * scale.x * scale.y, c * scale.y];
      const ax = c * scale.x + lean * up[0], ay = -s + lean * up[1];
      mesh.matrix.set(ax * right.x, ay * right.x, near.x, at.x, up[0], up[1], 0, at.y, ax * right.z, ay * right.z, near.z, at.z, 0, 0, 0, 1); blob.rotation.z = stage.yaw; mesh.matrixWorldNeedsUpdate = true;
    };
    return { mesh, mat, blob, ghost, y: null, upright, show(name, frame, flip) { const t = frames[name]?.t; mat.map = ghost.material.map = t?.[frame] ?? Object.values(t)[0]; mesh.scale.x = flip ? -1 : 1; } };
  }
  const settle = (a, ground, dt) => { const y = yOf(ground); a.y = a.y === null ? y : a.y + (y - a.y) * Math.min(1, dt * 14); return a.y; }; // steps up and down smoothly

  return { frames, actor, settle };
}
