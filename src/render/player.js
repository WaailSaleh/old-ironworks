// You, the people you can talk to, and what the moves leave on anyone.
import * as THREE from "../../vendor/three/three.min.js";
import { texture, clamp } from "./textures.js";
import { toScreen } from "../turn.js";

export function makePlayer(stage) {
  const { game, level, state, look, scene, near, tall, yOf, cellAt, lambert, art, people } = stage;

  // ----- you, and what the moves leave on people: a bubble, a cap of air, and stone round the feet -----
  const dropMap = texture(16, 16, (g) => { g.fillStyle = "#fff"; for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (Math.hypot(x - 7.5, y - 7.5) < 8) g.fillRect(x, y, 1, 1); }, false), ringMap = texture(16, 16, (g) => { g.fillStyle = "#fff"; for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const d = Math.hypot(x - 7.5, y - 7.5); if (d < 8 && d > 5.6) g.fillRect(x, y, 1, 1); } }, false);
  const landing = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.6), new THREE.MeshBasicMaterial({ map: dropMap, transparent: true, depthWrite: false, toneMapped: false })); landing.rotation.x = -Math.PI / 2; landing.renderOrder = 5; landing.visible = false; scene.add(landing); // where you'd come down
  const cast = level.people.map((o) => { const a = stage.actor(people[o.who].sprite), y = yOf(cellAt(Math.floor(o.x), Math.floor(o.z)).height) + (o.lift ?? 0); a.show(people[o.who].sprite, "0", o.flip); a.mesh.position.set(o.x, y, o.z); a.blob.position.set(o.x, y + 0.03, o.z); return a; });
  const hero = stage.actor("player"), lying = art.sprites.washed && level.scenes.some((s) => s.pose === "washed") ? stage.actor("washed") : null;
  const airy = (opacity) => new THREE.MeshBasicMaterial({ color: "#c9fff6", transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
  const bubble = new THREE.Group(); { const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95, 2), airy(0.2)), shine = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.03, 4, 28), airy(0.85)), glint = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.24), airy(0.95)); glint.position.set(-0.45, 0.5, 0.35); bubble.add(shell, shine, glint); for (const m of bubble.children) m.renderOrder = 7; bubble.visible = false; scene.add(bubble); }
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.75, 10, 4, 0, Math.PI * 2, 0, Math.PI * 0.38), airy(0.6)); cap.renderOrder = 7; cap.visible = false; scene.add(cap);
  function claws() { const g = new THREE.Group(), [m, dark] = (look.claws ?? ["#d9bd86", "#b89a66"]).map((c) => lambert(c)); for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2, c = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.85, 4), i % 2 ? m : dark); c.position.set(Math.cos(a) * 0.52, 0.3, Math.sin(a) * 0.46); c.rotation.set(-Math.sin(a) * 0.5, 0, Math.cos(a) * 0.5); c.castShadow = true; g.add(c); } g.visible = false; g.scale.y = 0.01; scene.add(g); return g; }
  const holds = [claws(), ...state.enemies.map(claws)];
  const holding = (g, on, x, y, z, dt) => { g.scale.y = clamp(g.scale.y + (on ? 6 : -5) * dt, 0.01, 1); g.visible = g.scale.y > 0.02; if (on) g.position.set(x, y, z); };
  const stand = { x: state.player.x, z: state.player.z, away: false }; let walk = 0, casting = 0; // casting: how long a test still has you holding your hand out

  // Returns which way you face, as seen from here.
  function drawPlayer(dt, time, studying) {
    const p = state.player;
    const look = toScreen(p.look, stage.quarter), side = Math.abs(look.x) > Math.abs(look.z) * 0.9, facing = side ? "side" : look.z < 0 ? "up" : "down", flip = side && look.x < 0; // as seen from here
    const feet = game.feet(p), flying = p.air && !p.swim, pit = game.cellAt(p.x, p.z).kind === "pit";
    if (!flying && !p.lost) stage.footing = feet; else if (feet < stage.footing && !pit) stage.footing = feet;
    walk = (p.moving || p.swim) && state.mode === "play" ? walk + dt * (p.swim ? 4 : 8.5) : 0;
    const beat = flying ? 1 : p.moving || p.swim ? [1, 0, 2, 0][Math.floor(walk) % 4] : 0;
    hero.show("player", p.cast ? `cast_${facing}` : `${facing}_${beat}`, flip);
    const fallen = state.mode === "dead", beside = studying ? { x: studying.x - 1, z: studying.z + 0.72 } : p, ease = studying || stand.away ? Math.min(1, dt * 12) : 1;
    stand.x += (beside.x - stand.x) * ease; stand.z += (beside.z - stand.z) * ease; stand.away = !!studying || Math.hypot(stand.x - p.x, stand.z - p.z) > 0.05;
    if (studying) hero.show("player", p.cast || casting > 0 ? "cast_side" : "side_0", false); casting -= dt;
    if (flying) hero.y = yOf(feet); else stage.settle(hero, feet - p.sunk * 0.75, dt);
    hero.mesh.position.set(stand.x, hero.y + (fallen ? 0.12 : 0), stand.z); hero.mesh.rotation.z = fallen ? 1.35 : p.swim && p.moving && side ? (flip ? 0.5 : -0.5) : 0; hero.mesh.scale.y = tall();
    hero.mesh.visible = !p.lost && (stage.calm || !!studying || !(p.hurt > 0 && !fallen && Math.floor(time * 14) % 2 === 0));
    hero.mat.color.set(fallen ? "#8f7f8a" : stage.calm && p.hurt > 0 ? "#ff9f8f" : "#ffffff"); hero.blob.position.set(stand.x, hero.y + 0.02, stand.z + 0.03); hero.blob.visible = !p.air && !p.lost;
    const drop = game.shadow(), nothing = drop.over === "pit"; landing.visible = p.air && !p.lost && !studying; landing.position.set(drop.x, yOf(drop.y) + 0.03, drop.z); landing.rotation.z = stage.yaw;
    landing.material.map = nothing ? ringMap : dropMap; landing.material.color.set(nothing ? "#ff9f8f" : "#1f0f13"); landing.material.opacity = nothing ? 0.9 : 0.55; landing.scale.setScalar(clamp(1.1 - (feet - drop.y) * 0.12, 0.7, 1.1));

    const washed = state.talk?.scene.pose === "washed"; if (lying) { lying.mesh.visible = lying.blob.visible = !!washed; lying.mesh.position.set(p.x, hero.y, p.z); lying.blob.position.set(p.x, hero.y + 0.02, p.z); lying.mesh.scale.y = tall(); if (washed) hero.mesh.visible = hero.blob.visible = false; }
    hero.ghost.visible = !p.sunk; if (p.sunk && !stage.calm && Math.random() < dt * 20) stage.burst(p.x, yOf(p.ground), p.z, { ...stage.FX.sand, n: 2, up: 0.8 });
    const middle = hero.y + 0.62, sway = stage.calm ? 0 : Math.sin(time * 5) * 0.04; bubble.visible = p.bubble > 0; bubble.position.set(stand.x + near.x * 0.1, middle, stand.z + near.z * 0.1); bubble.rotation.y = stage.yaw; bubble.scale.set(1 + sway, 1 - sway, 1 + sway);
    if (p.bubble && p.bubble < 1.5 && !stage.calm) bubble.visible = Math.floor(time * 10) % 2 === 0; // about to pop
    cap.visible = p.drift > 0 && (p.air || p.swim) && !p.bubble; cap.position.set(stand.x, hero.y + 1.35 + sway, stand.z);
    return { side, flip, facing };
  }
  const castTest = () => { casting = 0.45; };
  function drawHolds(dt) { // the sand a dash throws up, and the stone round anyone's feet
    const p = state.player;
    if (p.dash) stage.burst(p.x, yOf(game.feet(p)) + 0.35, p.z, p.dash.wet ? { ...stage.FX.air, n: 3 } : { ...stage.FX.sand, n: 3, up: 1.4 });
    holding(holds[0], p.rooted > 0, p.x, yOf(p.ground), p.z, dt); state.enemies.forEach((e, i) => holding(holds[i + 1], e.alive && e.rooted > 0, e.x, yOf(e.ground), e.z, dt));
  }
  function facePeople() { hero.upright(); if (lying) lying.upright(); for (const a of cast) { a.mesh.scale.y = tall(); a.upright(); } }

  return { ringMap, landing, hero, bubble, stand, drawPlayer, castTest, drawHolds, facePeople };
}
