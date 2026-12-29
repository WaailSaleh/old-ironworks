// The stripes and the spray use the same clipped outline as the hit. The two
// square stops and the band on the tank appear together when tracking ends.
import * as THREE from "../../../vendor/three/three.min.js";
import { texture, PX } from "../textures.js";

function stripes(water) {
  return texture(256, 128, (g) => {
    g.fillStyle = water ? "#288eae" : "#132c40";
    g.fillRect(0, 0, 256, 128);
    for (let i = -3; i <= 3; i++) {
      g.strokeStyle = Math.abs(i) === 3 ? "#ffe292" : water ? "#f2fffb" : "#a6f9ef";
      g.lineWidth = Math.abs(i) === 3 ? 9 : 4;
      g.beginPath(); g.moveTo(0, 64); g.lineTo(256, 64 + i * 21); g.stroke();
    }
  }, false);
}

function warning(scene, box, spec) {
  const dry = stripes(false), wet = stripes(true);
  const fan = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ map: dry, side: THREE.DoubleSide, toneMapped: false }));
  fan.frustumCulled = false;
  scene.add(fan);
  const stops = [-1, 1].map(() => {
    const rim = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: "#172538" }));
    const dot = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: "#ffe284" }));
    rim.scale.set(.37, .06, .37); dot.scale.set(.68, .5, .68); dot.position.y = .6;
    rim.add(dot); scene.add(rim);
    return rim;
  });
  // Three low jets follow actual rays through the wet footprint.
  const jets = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial({ color: "#b8ffff" }), 24);
  const drop = new THREE.Object3D();
  jets.frustumCulled = false;
  scene.add(jets);
  function stream(points, y, phase) {
    const origin = points[0];
    jets.count = 0;
    for (const part of [.18, .5, .82]) {
      const tip = points[1 + Math.round((points.length - 2) * part)];
      const x = tip.x - origin.x, z = tip.z - origin.z, distance = Math.hypot(x, z);
      if (distance < .2) continue;
      for (let i = 0; i < 8; i++) {
        const k = (i + phase) / 8;
        drop.position.set(origin.x + x * k, y + .12 + .29 * (1 - k * k), origin.z + z * k);
        drop.rotation.y = Math.atan2(-z, x);
        drop.scale.set(distance * .092, .055, .075);
        drop.updateMatrix();
        jets.setMatrixAt(jets.count++, drop.matrix);
      }
    }
    jets.instanceMatrix.needsUpdate = true;
  }
  function grow(size) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(size * 3), 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(size * 2), 2));
    const faces = [];
    for (let i = 1; i < size - 1; i++) faces.push(0, i, i + 1);
    geo.setIndex(faces);
    fan.geometry.dispose(); fan.geometry = geo;
  }
  return (e, y, points, calm) => {
    fan.visible = !!points && points.length >= 3;
    for (const stop of stops) stop.visible = fan.visible && e.phase === "lock";
    jets.visible = fan.visible && e.phase === "spray";
    if (!fan.visible) return;
    if (jets.visible) stream(points, y, calm ? .5 : (1 - e.t / spec.spray) * 3 % 1);
    if ((fan.geometry.attributes.position?.count ?? 0) < points.length) grow(points.length * 2);
    const { position, uv } = fan.geometry.attributes, origin = points[0], d = e.dir;
    // Project the texture in world space. A new corner changes the outline,
    // without rotating or stretching the stripes around a raised Block.
    points.forEach((p, i) => {
      const x = p.x - origin.x, z = p.z - origin.z;
      position.setXYZ(i, p.x, y + .083, p.z);
      uv.setXY(i, (x * d.x + z * d.z) / spec.reach, .5 + (x * d.z - z * d.x) / spec.width);
    });
    fan.geometry.setDrawRange(0, (points.length - 2) * 3);
    uv.needsUpdate = position.needsUpdate = true;
    fan.material.map = e.phase === "spray" ? wet : dry;
    stops.forEach((m, i) => {
      const end = points[i ? points.length - 1 : 1];
      m.position.set(end.x, y + .13, end.z); m.rotation.y = Math.atan2(-d.z, d.x);
    });
  };
}

// All the temporary water on the floor uses one mesh. Permanent pools are
// drawn separately, so they stay when the last spray drains away.
function splashes({ scene, level, yOf }) {
  const map = texture(32, 32, (g) => {
    g.fillStyle = "#247491"; g.fillRect(0, 0, 32, 32);
    g.fillStyle = "#80dae5";
    for (const [x, y, w] of [[1,6,7], [16,3,4], [10,12,9], [21,20,8], [3,23,5], [13,28,5]]) g.fillRect(x, y, w, 1);
  }, false);
  const plane = new THREE.PlaneGeometry(.995, .995); plane.rotateX(-Math.PI / 2);
  const pool = new THREE.InstancedMesh(plane, new THREE.MeshBasicMaterial({ map }), level.cells.length);
  pool.frustumCulled = false; scene.add(pool);
  const m = new THREE.Matrix4();
  return (wet = []) => {
    pool.count = 0;
    for (const { i } of wet) {
      const c = level.cells[i];
      if (!c.puddle || c.block) continue;
      pool.setMatrixAt(pool.count++, m.makeTranslation(c.x, yOf(c.height) + .03, c.z));
    }
    if (pool.count) pool.instanceMatrix.needsUpdate = true;
  };
}

export function makeBrineback(stage) {
  const { scene, game, state, level, box, right, near, tall } = stage;
  const showFan = warning(scene, box, game.metrics.brineback), showWater = splashes(stage);
  const [x0, z0, x1, z1] = level.foe.setup.zone;
  const arena = [x0, x1 + 1].flatMap(x => [z0, z1 + 1].map(z => ({ x, z })));
  return (e, time, y, yaw, calm, actor) => {
    const active = e.alive && state.mode !== "dead", points = active && ["track", "lock", "spray"].includes(e.phase) && e.fan;
    showWater(active ? e.wet : []);
    showFan(e, y, points, calm);
    stage.overview = e.demo && points?.length ? (calm ? arena : [state.player, e, ...points]) : null;

    const across = e.dir.x * right.x + e.dir.z * right.z, towards = e.dir.x * near.x + e.dir.z * near.z;
    const end = points && Math.abs(across) < .55;
    const pose = !e.alive ? "down" : e.phase === "stagger" || e.phase === "recover" ? "recover" : points ? e.phase : "watch";
    actor.show("brineback", end ? pose + (towards > 0 ? "_front" : "_back") : pose, !end && across < 0);
    actor.mesh.visible = !e.alive || !game.hiding(e);
    actor.mat.color.set(e.flash > 0 ? "#ffc090" : "#ffffff");
    // The card has four empty rows below the feet and a longer nose on the right.
    const side = end ? 0 : (across < 0 ? -3 : 3) * PX;
    const bob = !calm && e.phase === "chase" ? .045 * Math.abs(Math.sin(time * 10)) : 0;
    actor.mesh.scale.y = tall();
    actor.mesh.position.set(e.x + side * right.x, y + bob - (e.alive ? 4 : 5) * PX * tall(), e.z + side * right.z);
    for (const m of actor.pips) m.position.y = y + 1.91 * tall();
  };
}
