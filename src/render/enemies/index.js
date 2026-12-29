// The enemies. Each is a sprite, unless its file in this folder gives it a model of its own.
import * as THREE from "../../../vendor/three/three.min.js";
import { makeBrineback } from "./brineback.js";
import { makeClinker } from "./clinker.js";
import { makePitcher } from "./pitcher.js";
import { makeWing } from "./sparkwing.js";
import { texture, snore } from "../textures.js";
import { toScreen } from "../../turn.js";

// Enemies with a model of their own, by the id in src/enemies/. Each gives back a function that puts it where it is, once a frame.
const MODELS = {
  brineback: makeBrineback,
  pitcher: ({ scene, yOf, game }) => makePitcher(scene, yOf, game.metrics.pitcher.radius),
  sparkwing: ({ scene, level }) => makeWing(scene, level.foe.setup),
};

export function makeEnemies(stage) {
  const { game, level, state, scene, right, near, tall, yOf, lambert, part } = stage;
  const { shells, fuelAndFire, drawFire } = makeClinker(stage);

  // ----- enemies -----
  const model = MODELS[level.foe.kind.id]?.(stage);
  const foes = state.enemies.map(() => stage.actor(stage.frames[level.foe.kind.id] ? level.foe.kind.id : "enemy_armoured"));
  const laneMap = texture(4, 64, (g) => { const f = g.createLinearGradient(0, 0, 0, 64); f.addColorStop(0, "rgba(255,70,40,0)"); f.addColorStop(1, "rgba(255,70,40,.75)"); g.fillStyle = f; g.fillRect(0, 0, 4, 64); }, false), reach = game.metrics.enemy.charge_speed * game.metrics.enemy.charge_time;
  for (const a of foes) {
    a.pips = Array.from({ length: game.metrics.enemy.health }, () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.13), new THREE.MeshBasicMaterial({ toneMapped: false })); m.renderOrder = 2; scene.add(m); return m; });
    const flat = new THREE.PlaneGeometry(0.8, reach); flat.translate(0, reach / 2, 0); flat.rotateX(-Math.PI / 2); a.lane = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ map: laneMap, transparent: true, depthWrite: false, toneMapped: false })); a.lane.renderOrder = 2; scene.add(a.lane); if (level.fire) a.fire = fuelAndFire();
  }
  const tanks = level.tanks.length ? state.enemies.map(() => { const g = new THREE.Group(), ice = lambert("#bfe6f5", { emissive: "#2f5a70" }), steel = lambert("#8b99a8"), body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.6, 10), ice); g.add(body); for (const y of [-0.2, 0.2]) { const o = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.07, 10), steel); o.position.y = y; g.add(o); } part(g, 0.12, 0.12, 0.12, 0, 0.36, 0, steel); for (const [x, y] of [[-0.14, -0.4], [0.02, -0.44], [0.15, -0.39]]) { const o = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.22, 5), ice); o.rotation.x = Math.PI; o.position.set(x, y, 0.12); g.add(o); } g.visible = false; scene.add(g); return g; }) : [];

  function drawTanks() {
    tanks.forEach((g, i) => { const e = state.enemies[i]; g.visible = e.alive && !game.hiding(e) && game.tanked(e); if (g.visible) { const back = e.flip ? 0.42 : -0.42; g.position.set(e.x + right.x * back + near.x * 0.05, yOf(e.ground) + (e.phase === "sleep" ? 0.55 : 0.8), e.z + right.z * back + near.z * 0.05); g.rotation.y = stage.yaw; } });
  }
  function drawEnemies(dt, time) {
    state.enemies.forEach((e, i) => {
      const a = foes[i], E = game.enemyStats, health = game.healthOf(e), there = e.alive && !game.hiding(e); a.mesh.visible = a.blob.visible = there; // someone in the dark, out of your light, isn't drawn at all
      a.lane.visible = there && e.phase === "windup" && e.t < E.commit + 0.1;
      a.pips.forEach((m, n) => { m.visible = there && !e.armoured && n < health; m.material.color.set(n < e.hp ? "#ff8a2b" : "#4a2c33"); m.scale.y = tall(); const along = (n - (health - 1) / 2) * 0.21; m.rotation.y = stage.yaw; m.position.set(e.x + right.x * along + near.x * 0.02, yOf(e.ground) + 1.95, e.z + right.z * along + near.z * 0.02); });
      if (model) {
        a.mesh.visible = a.lane.visible = false;
        a.blob.position.set(e.x, yOf(e.ground)+.04, e.z);
        model(e,time,yOf(e.ground),stage.yaw,stage.calm,a);
        return;
      }
      if (shells[i]) shells[i].visible = there && e.armoured;
      if (a.fire) drawFire(a, e, time, dt);
      if (!there) return;
      const across = toScreen(e.dir, stage.quarter).x; a.flip = stage.quarter === 0 ? e.flip : Math.abs(across) > 0.15 ? across < 0 : !!a.flip;
      const name = (e.armoured && !level.cover) || level.plain ? "enemy_armoured" : "enemy_bare", up = stage.settle(a, e.ground, dt), asleep = e.phase === "sleep";
      a.show(name, e.flash > 0 || e.phase === "stagger" ? "hit" : ["windup", "wake", "swell", "spark", "ignite", "steer"].includes(e.phase) ? "windup" : asleep ? "sleep" : `walk_${Math.floor(time * (e.phase === "charge" ? 14 : 6)) % 2}`, a.flip);
      const jig = e.phase === "windup" ? Math.sin(time * 60) * 0.03 : 0;
      a.mesh.position.set(e.x + right.x * jig, up, e.z + right.z * jig); a.mesh.scale.y = tall() * (asleep ? 0.97 + Math.sin(time * 2) * 0.03 : e.phase === "charge" ? 0.92 : 1);
      if (asleep && (a.snore = (a.snore ?? 0) - dt) <= 0) { a.snore = 1.1; const z = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), new THREE.MeshBasicMaterial({ map: snore, alphaTest: 0.5, toneMapped: false })), from = a.flip ? -0.5 : 0.5; stage.later(z, 2, (k) => { z.visible = state.enemies[i].alive && state.enemies[i].phase === "sleep" && !game.hiding(state.enemies[i]); const along = from + Math.sin(k * 5) * 0.1; z.rotation.y = stage.yaw; z.position.set(e.x + right.x * along + near.x * 0.05, up + 0.95 + k * 1.1, e.z + right.z * along + near.z * 0.05); const size = k < 0.15 || k > 0.85 ? 0.6 : 1; z.scale.set(size, size * tall(), 1); }); }
      a.mat.color.set(e.chill > 0 ? "#a5d8ec" : asleep ? "#a89da6" : e.phase === "windup" && (stage.calm || Math.floor(time * 16) % 2) ? "#ffb38a" : "#ffffff"); a.blob.position.set(e.x, up + 0.02, e.z + 0.03);
      a.lane.position.set(e.x, up + 0.03, e.z); a.lane.rotation.y = Math.atan2(-e.dir.x, -e.dir.z);
      if (shells[i]) { shells[i].position.set(e.x + right.x * jig, up, e.z + right.z * jig); shells[i].rotation.y = stage.yaw; }
      if (!e.armoured && !level.plain && !(e.chill > 0) && Math.random() < dt * 8) stage.burst(e.x, up + 0.8, e.z, stage.FX.ember);
    });
  }

  return { foes, drawTanks, drawEnemies };
}
