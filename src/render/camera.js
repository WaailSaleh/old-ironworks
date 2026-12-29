// The camera: where it looks, how it turns, and what's under a finger or the pointer.
import * as THREE from "../../vendor/three/three.min.js";
import { clamp } from "./textures.js";
import { toScreen } from "../turn.js";

export function makeCamera(stage) {
  const { game, level, state, still, CAMERA, radians, renderer, scene, camera, sun, right, near, yOf, canvas, firstAngle } = stage;

  // ----- camera -----
  const film = { k: 0, to: null }; // a talk's own camera, and how far we've gone towards it
  const eye = { x: 0, y: 0, z: 0, zoom: 1, set: false }; let width = 1, height = 1, sharpness = 2, drawn = false;
  let angle = firstAngle, turns = 0, ahead = 0, below = 0; // turns: quarter turns asked for. ahead, below: how far it looks past you
  function resize() {
    width = canvas.clientWidth || innerWidth; height = canvas.clientHeight || innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, sharpness)); renderer.setSize(width, height, false);
    camera.aspect = width / height; camera.updateProjectionMatrix(); if (drawn) renderer.render(scene, camera); // changing size wipes the picture, so draw it again before anyone sees
  }
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
  function groundAt(px, py) {
    ray.setFromCamera({ x: (px / width) * 2 - 1, y: 1 - (py / height) * 2 }, camera); plane.constant = -yOf(stage.footing);
    return ray.ray.intersectPlane(plane, hit) ? { x: hit.x, z: hit.z } : null;
  }
  // What's under the pointer, when that's something tall? The ground behind it is what groundAt would say. things: x, z, how high it starts and ends in steps, and half its width.
  function thingAt(px, py, things) {
    const flat = (x, z, y) => screenAt(x, z, yOf(y));
    return things.filter((t) => {
      const a = flat(t.x, t.z, t.low), b = flat(t.x, t.z, t.high), e = flat(t.x + right.x * t.half, t.z + right.z * t.half, t.low), wide = Math.hypot(e.x - a.x, e.y - a.y), dx = b.x - a.x, dy = b.y - a.y, k = clamp(((px - a.x) * dx + (py - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
      return Math.hypot(px - a.x - dx * k, py - a.y - dy * k) < wide;
    }).sort((a, b) => b.x * near.x + b.z * near.z - a.x * near.x - a.z * near.z)[0] ?? null; // the one in front
  }
  function screenAt(x, z, y = yOf(stage.footing)) { const v = new THREE.Vector3(x, y, z).project(camera); return { x: ((v.x + 1) / 2) * width, y: ((1 - v.y) / 2) * height }; }

  // Turning the view. It swings back for studying and the title, which are laid out to be seen from the front.
  function turnView(dt, title, studying) {
    const shot = !title && state.mode === "talk" && state.talk.scene.camera, to4 = studying || title || shot ? Math.round(turns / 4) * 4 : turns, turnTo = (to4 * Math.PI) / 2; stage.quarter = ((to4 % 4) + 4) % 4;
    stage.yaw = stage.calm || Math.abs(turnTo - stage.yaw) < 0.002 ? turnTo : stage.yaw + (turnTo - stage.yaw) * (1 - Math.exp(-dt * 9));
    right.x = near.z = Math.cos(stage.yaw); near.x = Math.sin(stage.yaw); right.z = -near.x;
    return shot;
  }
  // Frame a demonstration without changing the player's choice of quarter turn.
  // Allow room for the sprite and its health marks, even at the near edge.
  let watching = false;
  function frame(points, to, normal) {
    const xs = points.map(p => p.x), zs = points.map(p => p.z);
    to.x = (Math.min(...xs) + Math.max(...xs)) / 2;
    to.z = (Math.min(...zs) + Math.max(...zs)) / 2;
    to.y += .6;
    const half = Math.tan(radians(camera.fov / 2)), cos = Math.cos(stage.tilt), sin = Math.sin(stage.tilt);
    for (const p of points) {
      const x = p.x - to.x, z = p.z - to.z, depth = x * near.x + z * near.z;
      const across = (Math.abs(x * right.x + z * right.z) + 1.4) / camera.aspect;
      const high = Math.max(Math.abs(depth * sin + 1.1 * cos), Math.abs(depth * sin + 1.1 * cos - 2.2));
      const far = depth * cos + 2.2 * sin / cos + Math.max(across, high + .4) / half;
      to.zoom = Math.max(to.zoom, far / normal);
    }
  }
  function follow(dt, { title, studying, shot }, { side, flip, facing }, { at, far, person }) {
    const p = state.player;
    // The camera follows, and turns when asked. It leans in on whatever is being studied, and stands back beside the title.
    const s = studying, ground = s ? yOf(game.cellAt(s.x, s.z).height) : yOf(stage.footing);
    // It eases up for a fight, and looks a little ahead of the way you're going.
    const fight = state.enemies.some((e) => e.alive && !["sleep", "return"].includes(e.phase)), aimAt = radians(fight ? Math.max(CAMERA.fight, CAMERA.angles[angle]) : CAMERA.angles[angle]);
    const overview = !title && state.mode === "play" && stage.overview;
    const cut = stage.calm && (overview || watching);
    stage.tilt += (aimAt - stage.tilt) * (cut || Math.abs(aimAt - stage.tilt) < 1e-4 ? 1 : Math.min(1, dt * 4));
    if (state.mode === "play" && p.moving && !p.push) ahead += ((side ? (flip ? -1 : 1) : 0) * CAMERA.ahead * clamp(camera.aspect / 1.5, 0.45, 1) - ahead) * Math.min(1, dt * 1.8);
    // From the side, a level's long way runs down the screen, under the buttons. So look further down: at an enemy that's there, or the way you're walking.
    const lower = state.enemies.filter((e) => e.alive).map((e) => toScreen({ x: e.x - p.x, z: e.z - p.z }, stage.quarter)).filter((v) => v.z > 0 && Math.hypot(v.x, v.z) < 5.5).map((v) => v.z)[0];
    if (state.mode === "play") below += ((stage.quarter % 2 ? (lower ? Math.min(2.6, lower * 0.8) : facing === "down" ? CAMERA.ahead : 0) : 0) - below) * Math.min(1, dt * 1.8);
    const to = title ? { x: level.start.x + 3.4, y: 0.6, z: level.rows / 2 - 0.6, zoom: 1.22 } : s ? { x: s.x, y: ground + 0.6, z: s.z + 0.2, zoom: 0.55 } : { x: p.x + right.x * (stage.calm || fight ? 0 : ahead) + near.x * (below - 0.4), y: ground + 0.5, z: p.z + right.z * (stage.calm || fight ? 0 : ahead) + near.z * (below - 0.4), zoom: 1 };
    if (person && at && far < 8 && to.zoom === 1) { to.x += (at.x - p.x) * 0.4; to.z += (at.z - p.z) * 0.4; } // someone to talk to: keep them in the picture
    const normal = 20.5 * clamp((1.5 * innerHeight) / innerWidth, 1, 1.75) * (height / innerHeight);
    if (overview) frame(overview, to, normal);
    const f = eye.set && !cut ? 1 - Math.exp(-dt * (overview ? 10 : s ? 5 : 6)) : 1;
    eye.set = true; watching = !!overview;
    for (const k of Object.keys(to)) eye[k] += (to[k] - eye[k]) * f;
    const dist = normal * eye.zoom; // the panel makes the picture smaller, so show less around you and keep everyone the same size
     stage.shake = Math.max(0, stage.shake - dt * 0.9);
    scene.fog.near = dist + 4; scene.fog.far = NaN; // the haze was meant to be look.fog further off. But since the view could turn, this has never had a number, and fixing it changes every picture
    const jolt = stage.calm ? 0 : stage.shake * stage.shake * 1.6, jx = (Math.random() - 0.5) * jolt, jy = (Math.random() - 0.5) * jolt;
    camera.position.set(eye.x + jx + near.x * Math.cos(stage.tilt) * dist, eye.y + Math.sin(stage.tilt) * dist + jy, eye.z + near.z * Math.cos(stage.tilt) * dist); camera.lookAt(eye.x + jx, eye.y + jy, eye.z); stage.view = stage.tilt;
    sun.target.position.set(eye.x, 0, eye.z - 1); sun.position.set(eye.x - 11, 15, eye.z + 9);
    // A talk can bring a camera of its own. It glides there, and back again.
    if (shot) film.to = { ...shot, ...(camera.aspect < 1 ? shot.upright : camera.aspect > 2.4 && shot.wide) };
    film.k = title ? 0 : stage.calm ? (shot ? 1 : 0) : clamp(film.k + (shot ? 1 : -1) * dt / (film.to?.slow ? 2.6 : 0.8), 0, 1);
    if (film.k && film.to) {
      const k = film.k * film.k * (3 - 2 * film.k), t = film.to, mix = (a, b) => a + (b - a) * k, x = mix(eye.x, t.x), y = mix(eye.y, t.y), z = mix(eye.z, t.z), far = mix(dist, t.far), lean = mix(stage.tilt, radians(t.tilt)); stage.view = lean;
      camera.position.set(x + near.x * Math.cos(lean) * far, y + Math.sin(lean) * far, z + near.z * Math.cos(lean) * far); camera.lookAt(x, y, z);
      if (t.fog) { scene.fog.near = mix(scene.fog.near, far + t.fog[0]); scene.fog.far = mix(scene.fog.far, far + t.fog[1]); } else { scene.fog.near = far + 4; scene.fog.far = NaN; }
      const wide = clamp(far / 30, 1, 2.4); Object.assign(sun.shadow.camera, { left: -15 * wide, right: 15 * wide, top: 13 * wide, bottom: -13 * wide }); sun.shadow.camera.updateProjectionMatrix(); sun.target.position.set(x, 0, z - 1); sun.position.set(x - 11, 15, z + 9);
    }
    if (still) { // a picture: the camera stays put
      const from = { ...still, ...(camera.aspect < 1 ? still.upright : camera.aspect > 2.4 && still.wide) }; stage.tilt = stage.view = radians(from.tilt); scene.fog.near = from.far + 8; scene.fog.far = from.far + 60;
      camera.position.set(from.x, from.y + Math.sin(stage.tilt) * from.far, from.z + Math.cos(stage.tilt) * from.far); camera.lookAt(from.x, from.y, from.z); sun.target.position.set(from.x, 0, from.z); sun.position.set(from.x - 11, 15, from.z + 9);
    }
    camera.updateMatrixWorld();
  }
  function snap() { renderer.render(scene, camera); drawn = true; }
  const setAngle = (n) => { angle = n; }, turn = () => { turns++; }, angleNow = () => angle, quarterNow = () => ((turns % 4) + 4) % 4; // quarterNow: the one asked for, even before it gets there
  function setSharpness(ratio) { sharpness = ratio; resize(); }

  return { resize, groundAt, thingAt, screenAt, turnView, follow, snap, setAngle, turn, angleNow, quarterNow, setSharpness };
}
