// What powers leave in the world: blocks, bridges, a mark, charcoal, pockets, pebbles, and the ring round what Transfer holds.
import * as THREE from "../../vendor/three/three.min.js";
import { texture, METAL, clamp, EMBER, SCORCH, HOT } from "./textures.js";

const METAL_DARK = "#5a6775";

export function makeMade(stage) {
  const { game, state, STEP, scene, box, M4, V, yOf, lambert, part } = stage;

  // ----- conjured metal: glows hot when it appears, then cools -----
  const made = new Map(), hotList = [];
  const heat = (material, seconds) => hotList.push({ material, cold: material.color.clone(), t: seconds, all: seconds });
  function makeBlock(cell, instant) {
    const material = lambert(METAL), g = new THREE.CylinderGeometry(0.6, 0.665, STEP * 0.5, 4, 1); g.rotateY(Math.PI / 4);
    const group = new THREE.Group(), m = new THREE.Mesh(g, material); m.position.y = STEP * 0.25; m.castShadow = m.receiveShadow = true; group.add(m);
    for (const [x, z] of [[-0.3, 0.3], [0.3, 0.3], [-0.3, -0.3], [0.3, -0.3]]) part(group, 0.09, 0.05, 0.09, x, STEP * 0.5 + 0.02, z, lambert("#a9b6c3"));
    group.position.set(cell.x, yOf(cell.height), cell.z); scene.add(group);
    made.set("block" + cell.i, { group, material, rise: instant ? 1 : 0, kind: "block" });
    if (!instant) heat(material, 1.5);
  }
  function makeBridge(cell, instant, delay = 0) {
    const material = lambert(METAL), group = new THREE.Group();
    part(group, 1.02, 0.13, 0.84, 0, -0.03, 0, material); for (const z of [-0.41, 0.41]) part(group, 1.02, 0.17, 0.08, 0, 0.05, z, lambert(METAL_DARK));
    for (const x of [-0.38, 0.38]) for (const z of [-0.26, 0.26]) part(group, 0.08, 0.05, 0.08, x, 0.05, z, lambert("#b4c0cc"));
    group.position.set(cell.x, yOf(cell.height), cell.z); scene.add(group);
    made.set("bridge" + cell.i, { group, material, rise: instant ? 1 : -delay, kind: "bridge" });
    if (!instant) heat(material, 1.9);
  }

  // ----- a mark on the ground with its trail, heaps of charcoal, and the stone an enemy hides in -----
  const streak = lambert("#33363f", { emissive: "#0d0e12" }), sheen = lambert("#a9b1c0", { emissive: "#39404c" }), marked = new THREE.Group(), trail = { from: null, spots: [] }, TRAIL = 60; {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.44, 8), streak), core = new THREE.Mesh(new THREE.CircleGeometry(0.17, 6), streak), edge = new THREE.Mesh(new THREE.RingGeometry(0.44, 0.48, 8), sheen); for (const m of [ring, core, edge]) { m.rotation.x = -Math.PI / 2; m.receiveShadow = true; marked.add(m); }
    marked.visible = false; scene.add(marked);
  }
  const smudges = new THREE.InstancedMesh(box, streak, TRAIL); smudges.frustumCulled = false; smudges.receiveShadow = true; smudges.count = 0; scene.add(smudges);
  function drawMark(p, time) { // the trail follows the way you walked. Only for show: the rules know just the one spot
    const k = state.mark, y = (at) => yOf(game.top(game.cellAt(at.x, at.z))); marked.visible = !!k; if (!k) { trail.from = null; trail.spots.length = 0; smudges.count = 0; return; }
    if (!trail.from || trail.from.x !== k.x || trail.from.z !== k.z) { trail.from = { x: k.x, z: k.z }; trail.spots = []; }
    marked.position.set(k.x, y(k) + 0.03, k.z); const size = stage.calm ? 1 : 1 + Math.sin(time * 3) * 0.05; marked.scale.set(size, 1, size);
    const last = trail.spots.at(-1) ?? k, far = Math.hypot(p.x - last.x, p.z - last.z), here = game.cellAt(p.x, p.z);
    if (far > 0.42 && !p.air && !p.swim && !p.lost && state.mode === "play") { trail.spots.push({ x: p.x, z: p.z, y: yOf(p.ground), a: Math.atan2(-(p.z - last.z), p.x - last.x), on: !here.wet }); if (trail.spots.length > TRAIL) trail.spots.shift(); }
    smudges.count = trail.spots.length; trail.spots.forEach((s, i) => smudges.setMatrixAt(i, M4.compose(V(s.x, s.y + 0.015, s.z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), s.a), V(s.on ? 0.26 : 0.001, 0.02, 0.09)))); smudges.instanceMatrix.needsUpdate = true;
  }
  const heaps = Array.from({ length: game.metrics.powers.burn.most }, () => {
    const g = new THREE.Group(), black = lambert("#2b272b"), grey = lambert("#4a4448"), blaze = new THREE.Group();
    for (const [x, z, y, r, m] of [[-0.18, 0.08, 0.1, 0.17, black], [0.16, 0.12, 0.1, 0.16, grey], [0.02, -0.16, 0.1, 0.18, black], [0.3, -0.1, 0.08, 0.12, black], [-0.3, -0.12, 0.08, 0.12, grey], [0, 0.02, 0.28, 0.16, black]]) { const o = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), m); o.position.set(x, y, z); o.rotation.set(x * 9, z * 9, 0); o.castShadow = true; g.add(o); }
    for (const [r, h, x, z, colour] of [[0.34, 1.35, 0, 0, "#ff8a2b"], [0.22, 0.95, 0.24, 0.06, "#ffb03c"], [0.2, 0.9, -0.24, 0.04, "#ffb03c"], [0.17, 0.8, 0, 0.16, "#fff1c4"]]) { const cone = new THREE.ConeGeometry(r, h, 6); cone.translate(0, h / 2, 0); const m = new THREE.Mesh(cone, new THREE.MeshBasicMaterial({ color: colour })); m.position.set(x, 0.12, z); blaze.add(m); }
    g.add(blaze); g.visible = false; scene.add(g); return { g, blaze, mats: [black, grey].map((m) => ({ m, cold: m.color.clone() })) };
  });
  function drawCoals(dt, time) {
    heaps.forEach(({ g, blaze, mats }, i) => {
      const k = state.coals[i]; g.visible = !!k; if (!k) return; const y = yOf(game.top(game.cellAt(k.x, k.z))), warm = k.hot > 0 ? 1 : clamp(k.glow, 0, 1) * (stage.calm ? 0.6 : 0.55 + Math.sin(time * 4) * 0.12); g.position.set(k.x, y, k.z);
      for (const { m, cold } of mats) { m.emissive.copy(EMBER).multiplyScalar(warm); m.color.lerpColors(cold, SCORCH, warm * 0.6); }
      blaze.visible = k.hot > 0; blaze.scale.setScalar(clamp(k.hot * 2.5, 0.05, 1)); if (!stage.calm) blaze.children.forEach((m, n) => { m.scale.y = 1 + Math.sin(time * 13 + n * 2.1) * 0.2 + Math.sin(time * 29 + n) * 0.1; });
      if (k.hot > 0 ? Math.random() < dt * 30 : k.glow > 0 && Math.random() < dt * 3) stage.burst(k.x, y + 0.5, k.z, stage.FX.ember);
    });
  }
  const pockets = Array.from({ length: game.metrics.powers.pocket.most }, () => { const g = stage.bubble.clone(); g.visible = false; scene.add(g); return g; });
  const pebbles = Array.from({ length: game.powers.includes("pebble") ? 3 : 0 }, () => { const g = new THREE.Group(), silver = lambert("#c9d3da", { emissive: "#39424a" }), crust = lambert("#f3efe8"); for (const [r, x, y, z, m] of [[0.17, 0, 0, 0, silver], [0.1, 0.1, 0.05, 0.08, crust], [0.09, -0.1, -0.05, 0.07, crust]]) { const o = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), m); o.position.set(x, y, z); g.add(o); } g.visible = false; scene.add(g); return g; });
  function drawPebbles(time) { // the first is the one resting on dry ground, and the rest are in the air
    pebbles.forEach((g, i) => {
      const k = i ? null : state.loose, b = i ? state.pebbles[i - 1] : null; g.visible = !!(k || b); if (!g.visible) return;
      if (k) { g.position.set(k.x, yOf(k.y) + 0.15, k.z); g.rotation.set(0, time, 0); return; }
      const s = clamp(b.t / b.time, 0, 1); g.position.set(b.from.x + (b.to.x - b.from.x) * s, yOf(b.from.y + (b.to.y - b.from.y) * s) + Math.sin(s * Math.PI) * 0.7, b.from.z + (b.to.z - b.from.z) * s); g.rotation.set(time * 11, time * 7, 0);
    });
  }
  const hold = new THREE.Mesh(new THREE.RingGeometry(0.56, 0.7, 24), new THREE.MeshBasicMaterial({ color: "#ffb25a", transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false })); hold.rotation.x = -Math.PI / 2; hold.renderOrder = 3; hold.visible = false; scene.add(hold);
  // Use the real preview: a Block over a puddle, for instance, removes that target.
  const arrows = [];
  const tip = stage.look.heat_arrows && texture(24, 16, (g) => {
    for (const [width, colour] of [[9, "#1b3344"], [4, "#fff3ae"]]) {
      g.strokeStyle = colour; g.lineWidth = width;
      g.beginPath(); g.moveTo(3, 3); g.lineTo(12, 10); g.lineTo(21, 3); g.stroke();
    }
  }, false);
  function colderEnds() {
    let used = 0;
    function show(at, y) {
      if (Math.hypot(at.x - state.player.x, at.z - state.player.z) > game.metrics.powers.transfer.reach) return;
      const pick = game.target("transfer", at);
      if (pick.does !== "push" || (pick.end.cell ?? pick.end.foe) !== at) return;
      if (!arrows[used]) {
        const arrow = new THREE.Sprite(new THREE.SpriteMaterial({ map: tip, depthWrite: false, toneMapped: false }));
        arrow.scale.set(.49, .33, 1); arrow.renderOrder = 4; scene.add(arrow); arrows.push(arrow);
      }
      const arrow = arrows[used++]; arrow.visible = true; arrow.position.set(at.x, y, at.z);
    }
    if (state.link) {
      for (const c of stage.level.cells) {
        if (c.puddle || c.wet) show(c, yOf(c.height) + .36);
        if (c.kind === "frozen" && !c.broken) show(c, yOf(c.height) + 1.8);
      }
      for (const e of state.enemies) if (e.alive) show(e, yOf(e.ground) + 2.4 * stage.tall());
    }
    for (let i = used; i < arrows.length; i++) arrows[i].visible = false;
  }
  function drawHold(dt, time) {
    if (tip) colderEnds();
    const from = state.link; hold.visible = !!from; if (!from) return; // a ring round what you've picked, and beads of bright metal running from it to you
    hold.position.set(from.x, yOf(from.cell ? from.cell.height : from.foe.ground) + 0.07, from.z); hold.scale.setScalar(1 + (stage.calm ? 0 : Math.sin(time * 6) * 0.08)); const p = state.player;
    if (!stage.calm && Math.random() < dt * 30) { const k = (time * 1.3) % 1; stage.burst(from.x + (p.x - from.x) * k, yOf(p.ground) + 0.7 + Math.sin(k * Math.PI) * 0.5, from.z + (p.z - from.z) * k, { ...stage.MOLTEN, n: 1 }); }
  }
  function drawPockets(time) {
    const sway = stage.calm ? 0 : Math.sin(time * 5) * 0.04;
    pockets.forEach((g, i) => { const k = state.pockets[i]; g.visible = !!k && (k.t > 1.2 || stage.calm || Math.floor(time * 10) % 2 === 0); if (!k) return; const size = 0.72 * clamp(k.age / 0.3, 0.15, 1); g.position.set(k.x, yOf(k.y) + sway, k.z); g.rotation.y = stage.yaw; g.scale.set(size * (1 + sway), size * (1 - sway), size * (1 + sway)); });
  }
  function lower(cell) { const m = made.get("block" + cell.i); if (m) m.gone = true; return !!m; }
  function drawMade(dt) {
    for (const [key, m] of made) {
      if (m.gone) { m.rise -= dt * 5; if (m.rise <= 0) { scene.remove(m.group); made.delete(key); continue; } } else if (m.rise < 1) m.rise = Math.min(1, m.rise + dt * 4.2);
      const k = clamp(m.rise, 0, 1), ease = 1 - (1 - k) ** 3;
      m.group.visible = k > 0; if (m.kind === "block") m.group.scale.y = Math.max(0.01, ease); else m.group.scale.set(Math.max(0.01, ease), 1, 1);
    }
    for (let i = hotList.length - 1; i >= 0; i--) { const h = hotList[i]; h.t -= dt; const k = clamp(h.t / h.all, 0, 1); h.material.emissive.copy(HOT).multiplyScalar(k * k); h.material.color.lerpColors(h.cold, SCORCH, Math.min(1, k * 1.6)); if (h.t <= 0) hotList.splice(i, 1); }
  }

  return { heat, makeBlock, makeBridge, drawMark, drawCoals, drawPebbles, drawHold, drawPockets, lower, drawMade };
}
