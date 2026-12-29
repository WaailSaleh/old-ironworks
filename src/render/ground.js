// The ground, walls, water, roof and chimneys: whatever is there before anything happens.
import * as THREE from "../../vendor/three/three.min.js";
import { CUTS, roofed, cutAt, createRoof } from "../roof.js";
import { pick, rnd, texture, sandy, bricks, worldMapped, paving, water, tuft } from "./textures.js";
import { createScenery } from "../scenery.js";

const SOOT = "#4a4157"; // SOOT: walls that stand in the dark
const HOLLOW = ["#75697a", "#6b6070", "#7d7183"]; // a hollow is darker than the ground round it, since you can't climb out

export function makeGround(stage) {
  const { game, level, state, look, scene, M4, Q, V, tall, yOf, cellAt, lambert, boxes, column, moving } = stage;

  // ----- the ground, walls and water -----
  const BASE = -1.7, canalY = {}, floors = [], bodies = [], pools = [], walls = [], caps = [], tufts = [], bits = [];
  const north = (c) => level.cells[c.i - level.cols], AWAY = [[0, -1], [-1, 0], [0, 1], [1, 0]], cuts = []; // AWAY: one cell away from the camera, for each quarter turn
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
      const to = w.holds[cutAt(stage.yaw)] ? yOf(level.ceiling) - 0.13 : w.tops[stage.quarter]; if (w.now === to) continue;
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
  createScenery({ scene, level, yOf, cellAt, moving, tug: () => Math.sin(stage.tug * Math.PI), wind: game.wind, seen: (id) => state.seen.includes(id), player: () => state.player });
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

  function drawGround(dt, time) {
    stage.tug = Math.max(0, stage.tug - dt * 2);
    for (const move of moving) move(stage.calm ? time * 0.25 : time);
    for (const w of waves) { w.map.offset.x -= w.x * dt; w.map.offset.y += w.y * dt; }
  }

  const roof = level.ceiling === null ? null : createRoof({ scene, level, under: yOf(level.ceiling), worldMapped, texture });

  // ----- chimneys behind the north wall, for a skyline -----
  const chimneys = (look.chimneys ? [[level.cols * 0.29, 5.3], [level.cols * 0.61, 6.4]] : []).map(([x, top]) => {
    const stack = boxes([{ x, z: 0.1, y: (BASE + top) / 2, w: 1.25, h: top - BASE, d: 1.25 }], worldMapped({ map: brick })), rim = boxes([{ x, z: 0.1, y: top + 0.1, w: 1.5, h: 0.26, d: 1.5, tint: "#d8c096" }, { x, z: 0.1, y: top - 0.55, w: 1.36, h: 0.16, d: 1.36, tint: "#d8c096" }], lambert("#ffffff"));
    return { x, y: top + 0.3, z: 0.1, show: (on) => (stack.visible = rim.visible = on) };
  });

  function drawSmoke(dt) { for (const c of chimneys) if (stage.quarter === 0 && Math.random() < dt * 2.6) stage.burst(c.x, c.y, c.z, stage.FX.smoke); } // from any other side, it drifts in front of you
  function faceView(dt) { // after a turn, some things are in the way and others aren't
    cutWalls(stage.calm ? 1 : 1 - Math.exp(-dt * 12)); fronts.forEach((m, q) => (m.visible = q === stage.quarter)); roof?.draw(cutAt(stage.yaw)); for (const c of chimneys) c.show(stage.quarter !== 2); // from behind, the chimneys would be in the way
  }

  return { AWAY, brick, drawGround, drawSmoke, faceView };
}
