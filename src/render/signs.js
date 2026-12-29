// The marker where a power would land, and the arrow over your goal.
import * as THREE from "../../vendor/three/three.min.js";
import { marks0, PX, pointer } from "./textures.js";

export function makeSigns(stage) {
  const { game, level, state, scene, near, tall, yOf } = stage;

  // ----- where a power would land -----
  const marks = Array.from({ length: 4 }, () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.98), new THREE.MeshBasicMaterial({ map: marks0, transparent: true, depthWrite: false, toneMapped: false })); m.rotation.x = -Math.PI / 2; m.renderOrder = 3; m.visible = false; scene.add(m); return m; });

  // ----- an arrow over whatever the current goal points at -----
  const arrow = new THREE.Mesh(new THREE.PlaneGeometry(11 * PX * 1.15, 11 * PX * 1.15), new THREE.MeshBasicMaterial({ map: pointer, alphaTest: 0.5, toneMapped: false, fog: false }));
  arrow.renderOrder = 2; arrow.visible = false; scene.add(arrow);
  const spot = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.98), new THREE.MeshBasicMaterial({ map: marks0, color: "#ffc247", transparent: true, depthWrite: false, toneMapped: false })); spot.rotation.x = -Math.PI / 2; spot.renderOrder = 3; spot.visible = false; scene.add(spot);
  // Returns what the camera should keep in the picture: at, the cell the goal points at, how far that is, and person, whether it's someone to talk to.
  function drawSigns(time, aim, playing) {
    const p = state.player;
    marks.forEach((m, i) => {
      const cell = aim?.cells[i]; m.visible = !!cell; if (!cell) return;
      m.position.set(cell.x, yOf(cell.kind === "gate" ? cell.height : game.top(cell)) + 0.035, cell.z);
      m.material.color.set(aim.ok ? "#ffb02e" : "#a08f86"); m.material.opacity = aim.ok ? 0.8 + Math.sin(time * 6) * 0.15 : 0.45;
    });
    const goal = game.goalNow(), at = playing && goal?.mark && level.cells[goal.mark[1] * level.cols + goal.mark[0]], far = at && Math.hypot(at.x - p.x, at.z - p.z);
    const person = goal?.over, flat = at && !person && (at.kind === "floor" || at.kind === "gap") && !at.exit; spot.visible = !!flat || !!person && !!at; arrow.visible = !!at && (flat || person || far > 1.6);
    if (at) { const y = yOf(game.top(at)) + (flat ? 0.95 : person ? 2.5 : 2.35); const out = flat ? 0 : 0.3; arrow.scale.y = tall(); arrow.rotation.y = stage.yaw; arrow.position.set(at.x + near.x * out, y + (stage.calm ? 0 : Math.sin(time * 4) * 0.12), at.z + near.z * out); spot.position.set(at.x, yOf(game.top(at)) + 0.04, at.z); spot.material.opacity = 0.75 + Math.sin(time * 4) * 0.2; }
    return { at, far, person };
  }

  return { arrow, spot, drawSigns };
}
