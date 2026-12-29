// Draws the game state in 3D. Reads the state, never changes it. The drawing itself is in src/render/: this file sets the stage, keeps the order of a frame, and says what each event looks like.
import * as THREE from "../vendor/three/three.min.js";
import { createCurrents } from "./currents.js";
import { makeGround } from "./render/ground.js";
import { makeDark } from "./render/dark.js";
import { makeStudies } from "./render/studies.js";
import { makeBarriers } from "./render/barriers.js";
import { makeSprites } from "./render/sprites.js";
import { makePlayer } from "./render/player.js";
import { makeEnemies } from "./render/enemies/index.js";
import { makeMade } from "./render/made.js";
import { makeEffects } from "./render/effects.js";
import { makeCamera } from "./render/camera.js";
import { makeSigns } from "./render/signs.js";

const FOV = 28;
const DARK = ["#2f323b", "#4b505c", "#a9b1c0"];

// looks: the colours in data/looks.json. A level with a camera of its own is only a picture: nobody plays there.
// The files in src/render/ share one object, the stage. It holds what's here, whatever changes from frame to frame, and every function another file calls.
export function createView(canvas, game, art, startAngle, looks, people = {}) {
  const { level, state } = game, STEP = game.metrics.world.step_height, CAMERA = game.metrics.camera, radians = (degrees) => (degrees * Math.PI) / 180, firstAngle = CAMERA.angles[startAngle] ? startAngle : CAMERA.start;
  const look = { ...looks.bricks, chimneys: !game.level.look, ...looks[game.level.look] }, still = game.level.camera, moving = []; // moving: scenery that changes with time
  const right = { x: 1, z: 0 }, near = { x: 0, z: 1 }; // across the screen and towards the camera, in the world
  const tall = () => 1 / Math.cos(stage.view); // sprites stand upright, so stretch them to look square from the tilted camera
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), haze = new THREE.Color(look.haze);
  scene.background = haze; scene.fog = new THREE.Fog(haze, 24, 62);
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, look.far ?? 120);

  const sun = new THREE.DirectionalLight(...look.sun);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 13, bottom: -13, near: 1, far: 50 });
  scene.add(sun, sun.target, new THREE.HemisphereLight(...look.sky));

  const box = new THREE.BoxGeometry(1, 1, 1), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = (x, y, z) => new THREE.Vector3(x, y, z);
  const yOf = (steps) => steps * STEP;
  const lambert = (color, more = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...more });

  function boxes(list, material, { cast = true } = {}) {
    if (!list.length) return null;
    const mesh = new THREE.InstancedMesh(box, material, list.length);
    list.forEach((b, i) => { mesh.setMatrixAt(i, M4.compose(V(b.x, b.y, b.z), Q.identity(), V(b.w, b.h, b.d))); mesh.setColorAt(i, new THREE.Color(b.tint ?? "#ffffff")); });
    mesh.castShadow = cast; mesh.receiveShadow = true; mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  }
  const column = (cell, from, to, more = {}) => ({ x: cell.x, z: cell.z, y: (from + to) / 2, h: to - from, w: 1, d: 1, ...more });

  const cellAt = (c, r) => (c < 0 || r < 0 || c >= level.cols || r >= level.rows ? null : level.cells[r * level.cols + c]);
  const part = (group, w, h, d, x, y, z, material) => { const m = new THREE.Mesh(box, material); m.scale.set(w, h, d); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; group.add(m); return m; };
  const fires = []; // everything with a flickering light of its own

  const stage = { game, level, state, look, still, CAMERA, STEP, radians, renderer, scene, camera, sun, box, M4, Q, V, right, near, tall, yOf, cellAt, lambert, boxes, part, column, moving, fires, art, people, canvas,
    firstAngle, tilt: radians(CAMERA.angles[firstAngle]), view: radians(CAMERA.angles[firstAngle]), // how far the camera looks down, and the tilt you're looking with right now, which a talk can change
    quarter: 0, yaw: 0, // how far round it has gone: the quarter turn in use (0 to 3), and where it is on the way there
    footing: state.player.ground, // the height you last stood at, so the camera doesn't bob with each jump
    calm: false, shake: 0, tug: 0 }; // tug: the swing still left in what a knock set moving

  // ----- the files in src/render/ -----
  for (const make of [makeGround, makeDark, makeStudies, makeBarriers, makeSprites, makePlayer, makeEnemies, makeMade, makeEffects, makeCamera, makeSigns]) Object.assign(stage, make(stage));
  const { drawFires, drawBeam, drawPlants, drawDoors, clearAway, drawTimbers, breakGate, putBackBarriers, resize, groundAt, thingAt, screenAt, turnView, follow, snap, setAngle, turn, angleNow, quarterNow, setSharpness, lantern, drawLamp, burst, FX, spikes, sweep, drawSplosh, heatFx, pressPoint, drawFlare, drawEffects, drawGround, drawSmoke, faceView, makeBlock, makeBridge, drawMark, drawCoals, drawPebbles, drawHold, drawPockets, lower, drawMade, landing, hero, stand, drawPlayer, castTest, drawHolds, facePeople, arrow, spot, drawSigns, frames, studies, TOOLS, drawStudies, foes, drawTanks, drawEnemies } = stage;

  const currents = createCurrents({ scene, level, state, yOf, burst, metrics: game.metrics }), hand = V(0, 0, 0);
  // ----- react to what just happened -----
  function handle(e) {
    const y = (x, z) => yOf(game.top(game.cellAt(x, z) ?? level.cells[0])), cells = (e.cells ?? []).map((i) => level.cells[i]);
    if (e.type === "block") { makeBlock(cells[0]); burst(e.x, y(e.x, e.z) - 0.3, e.z, FX.dust); stage.shake = 0.12; }
    if (e.type === "lowered" && lower(cells[0])) burst(e.x, yOf(cells[0].height), e.z, FX.dust);
    if (e.type === "bridge") { const near = [...cells].sort((a, b) => Math.abs(a.x - state.player.x) + Math.abs(a.z - state.player.z) - Math.abs(b.x - state.player.x) - Math.abs(b.z - state.player.z)); near.forEach((c, i) => makeBridge(c, false, i * 0.9)); for (const c of cells) burst(c.x, yOf(c.height), c.z, { ...FX.spark, n: 10 }); stage.shake = 0.1; }
    if (e.type === "spike") spikes(e.x, y(e.x, e.z), e.z);
    if (e.type === "impact") {
      burst(e.x,yOf(e.y)+.22,e.z,{...FX.ember,n:32,spread:.8,up:4}); stage.shake=.18;
    }
    if (e.type === "swing") sweep(state.player.x, yOf(game.feet(state.player)), state.player.z, e.dir, e.element);
    if (e.type === "clang") { burst(e.x, y(e.x, e.z) + 0.9, e.z, FX.spark); stage.shake = 0.08; }
    if (e.type === "strip") { burst(e.x, y(e.x, e.z) + 0.8, e.z, FX.rust); stage.shake = 0.18; }
    if (e.type === "hit") { burst(e.x, y(e.x, e.z) + 0.7, e.z, { ...FX.spark, n: 22 }); stage.shake = 0.14; }
    if (e.type === "enemy_down") { burst(e.x, y(e.x, e.z) + 0.5, e.z, { ...FX.rust, n: 40, colours: ["#3a2f38", "#ff8a2b", "#574650", "#ffc14d"], up: 4 }); stage.shake = 0.25; }
    if (e.type === "gate") { breakGate(); stage.shake = 0.3; }
    if (e.type === "hurt") stage.shake = 0.25;
    if (e.type === "ceiling") burst(e.x, yOf(level.ceiling) - 0.1, e.z, { ...FX.dust, up: 0.4 });
    if (e.type === "land") burst(e.x, y(e.x, e.z), e.z, { ...FX.dust, n: 5, size: 0.08 });
    if (e.type === "splash") burst(e.x, yOf(level.water), e.z, { colours: ["#dcfff6", "#8fdcd6", "#58b8b6"], speed: 1.8, up: 3, size: 0.09, life: 0.5, n: 16, spread: 0.5 });
    currents.handle(e); if (e.type === "started") stage.shake = 0.16; if (e.type === "shock") stage.shake = 0.1;
    const feet = yOf(game.feet(state.player));
    if (e.type === "pocket" || e.type === "fade") { const k = e.type === "fade" ? e : state.pockets.at(-1); if (k) burst(k.x, yOf(k.y), k.z, FX.air); }
    if (e.type === "flare") drawFlare(e.x, yOf(e.y), e.z);
    if (e.type === "mark") burst(e.x, feet + 0.05, e.z, { ...FX.dust, colours: DARK, n: 14, up: 1.6, size: 0.08 });
    if (e.type === "back") { for (const up of [0.2, 0.9]) burst(e.x, yOf(game.top(game.cellAt(e.x, e.z))) + up, e.z, { ...FX.dust, colours: DARK, n: 20, up: 2.6, size: 0.1 }); stage.shake = 0.1; }
    if (e.type === "split" || e.type === "uncover") { const at = e.type === "split" ? cells : [{ x: e.x, z: e.z, height: game.top(game.cellAt(e.x, e.z)) }]; if (e.type === "split") clearAway(cells); pressPoint(at.reduce((a, b) => (Math.hypot(a.x - state.player.x, a.z - state.player.z) < Math.hypot(b.x - state.player.x, b.z - state.player.z) ? a : b)), e.dir); for (const c of at) burst(c.x, yOf(c.height) + 0.8, c.z, { ...FX.rust, colours: ["#8d8f94", "#7d7f86", "#b7babf", "#6a6c73"], n: 26, spread: 1, life: 1.1, size: 0.15 }); stage.shake = 0.3; }
    if (e.type === "burn") burst(e.x, y(e.x, e.z) + 0.2, e.z, { ...FX.dust, colours: DARK, n: 12 });
    if (e.type === "kindle") burst(e.x, yOf(e.y), e.z, { ...FX.spark, n: 40, speed: 3, up: 6, size: 0.1, life: 0.9, spread: 0.6 });
    if (e.type === "ash") burst(e.x, yOf(e.y) - 0.2, e.z, { ...FX.dust, colours: ["#d9d4cd", "#b9b3ad", "#8f8a88"], n: 10, up: 1 });
    if (e.type === "burned") { clearAway(cells); for (const c of cells) burst(c.x, yOf(c.height) + 0.6, c.z, { ...FX.dust, colours: ["#2b2428", "#ff8a2b", "#6a5d5c", "#d9d4cd"], n: 22, up: 3, spread: 0.9 }); }
    if (e.type === "breach") { clearAway(cells); for (const c of cells) burst(c.x, yOf(c.height) + 0.8, c.z, { ...FX.rust, n: 26, spread: 1.1, life: 1.1, size: 0.15 }); stage.shake = 0.36; }
    if (e.type === "cut") { clearAway(cells); for (const c of cells) burst(c.x, yOf(c.height) + 0.6, c.z, { ...FX.dust, colours: ["#5f8a3a", "#86ad4d", "#3f6430"], n: 18, up: 3 }); stage.shake = 0.1; }
    if (e.type === "withered") { clearAway(cells); for (const c of cells) burst(c.x, yOf(c.height) + 0.3, c.z, { ...FX.dust, colours: ["#8a6a3c", "#a98a52", "#6d5430"], n: 14 }); }
    if (e.type === "lamp") burst(e.x, feet + 0.8, e.z, { ...FX.spark, n: 14, speed: 1.6, up: 1.5, colours: ["#ffe27a", "#ffc83a", "#fff6cf"] });
    heatFx(e, y, cells);
    if (e.type === "splosh") drawSplosh(e.x, yOf(e.y), e.z);
    if (e.type === "paired") burst(e.x, y(e.x, e.z) + 0.6, e.z, FX.air);
    if (e.type === "dud") burst(e.x, y(e.x, e.z) + 0.1, e.z, { ...FX.dust, n: 7, up: 1.1, size: 0.09, colours: ["#f3efe8", "#d8d2cc"] });
    if (["bubble", "drift", "stream", "pop", "stale"].includes(e.type)) burst(e.x, feet + 0.4, e.z, FX.air);
    if (["root", "anchor", "dash", "loose"].includes(e.type)) burst(e.x, y(e.x, e.z) + 0.1, e.z, { ...FX.sand, n: e.type === "loose" ? 8 : 18, up: 2 });
    if (["burst", "pounce", "slam"].includes(e.type)) { burst(e.x, y(e.x, e.z) + 0.1, e.z, { ...FX.sand, n: 36, up: 5 }); stage.shake = 0.2; }
    if (e.type === "brace") { burst(e.x, y(e.x, e.z) + 0.6, e.z, { ...FX.sand, n: 30 }); stage.shake = 0.24; }
    if (e.type === "unlock" && state.study) { const s = state.study; for (const up of [2, 4]) burst(s.x, yOf(game.cellAt(s.x, s.z).height) + 0.8, s.z + 0.3, { ...FX.spark, n: 30, up, life: 0.9, colours: ["#fff1c4", "#ffc14d", "#ffe08a"] }); }
    if (e.type === "crash") { burst(e.x, y(e.x, e.z) + 0.4, e.z, { ...FX.spark, n: 30, colours: ["#c3ced8", "#8b99a8", "#fff1c4"], size: 0.1 }); stage.shake = 0.26; }
    if (e.type === "swell") burst(e.x + e.dir.x * 0.6, y(e.x, e.z) + 0.5, e.z + e.dir.z * 0.6, { ...FX.air, colours: ["#d5e07c", "#eef3b4", "#b9c65a"], n: 22, speed: 2.4 });
    if (e.type === "spark") burst(e.x + e.dir.x * 0.6, y(e.x, e.z) + 0.7, e.z + e.dir.z * 0.6, { ...FX.spark, n: 20, speed: 1.6 });
    if (e.type === "ignite") stage.shake = 0.12;
    if (e.type === "flash") for (const g of e.at) burst(g.x, yOf(g.y) + 0.4, g.z, { ...FX.spark, n: 18, up: 4, size: 0.11 });
    if (e.type === "flame_out") burst(e.x, yOf(e.y) + 0.3, e.z, { ...FX.dust, colours: ["#6b5a58", "#8a7672", "#ff8a2b"], n: 12 });
    if (!stage.calm && e.type === "cue" && e.name === "woodKnock") stage.tug = 1;
    if (e.type === "thud") { burst(e.x, y(e.x, e.z) + 0.3, e.z, FX.dust); stage.shake = 0.16; }
    if (e.type === "fizzle") burst(e.x, yOf(state.player.ground) + 0.5, e.z, { ...FX.dust, n: 4 });
    if (e.type === "test") { castTest(); const s = studies.find((s) => s.name === e.name); TOOLS[e.tool](s); }
    if (e.type === "crumble") { const s = studies.find((o) => o.cell === cells[0]); s.g.visible = false; for (const up of [2, 4]) burst(s.x, s.g.position.y + 0.8, s.z, { ...FX.rust, n: 44, up, life: 1.2 }); stage.shake = 0.22; }
  }

  // ----- one frame -----
  function draw(dt, time, aim, title = false, show = true) {
    const studying = state.mode === "study" ? state.study : null;
    drawGround(dt, time); drawFires(dt, time); drawSmoke(dt); drawStudies(dt, time);
    const shot = turnView(dt, title, studying); faceView(dt); drawBeam();
    const facing = drawPlayer(dt, time, studying);
    drawPockets(time); drawPlants(time); drawLamp(dt, time, stand.x, hero.y, stand.z); drawPebbles(time); drawDoors(dt, time); drawHold(dt, time); drawHolds(dt); drawMark(state.player, time); drawCoals(dt, time); drawTimbers(dt);
    currents.draw(dt, time, { hand: hand.set(stand.x, hero.y + 0.85, stand.z), right, near, yaw: stage.yaw, calm: stage.calm });
    drawTanks(); drawEnemies(dt, time); drawMade(dt); drawEffects(dt);
    const goal = drawSigns(time, aim, !studying && !title && state.mode === "play");
    follow(dt, { title, studying, shot }, facing, goal);
    if (still) hero.mesh.visible = hero.blob.visible = landing.visible = arrow.visible = spot.visible = false; // a picture, and you aren't in it
    facePeople(); for (const a of foes) a.upright();
    if (show) snap();
  }

  // put back anything a save already built
  for (const c of level.cells) { if (c.block) makeBlock(c, true); if (c.bridge) makeBridge(c, true); }
  putBackBarriers();
  for (const s of studies) if (s.cell.broken) s.g.visible = false;
  resize(); const watch = new ResizeObserver(resize); watch.observe(canvas);
  const heights = new Map(studies.map((s) => [s.name, new THREE.Box3().setFromObject(s.g).max.y + 0.35]));

  return {
    draw, handle, groundAt, thingAt, screenAt, renderer, scene, camera,
    icon: (name, frame = "0") => frames[name].t[frame].image,
    topOf: (s) => heights.get(s.name),
    get angle() { return angleNow(); }, get tilt() { return (stage.tilt * 180) / Math.PI; }, get landing() { return landing; },
    get quarter() { return quarterNow(); }, turn, setAngle,
    setCalm: (v) => { stage.calm = v; },
    setQuality(ratio, shadow, lamps = true) { if (lantern) lantern.light.visible = lamps; if (sun.shadow.mapSize.x !== shadow) { sun.shadow.mapSize.set(shadow, shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; } setSharpness(ratio); },
    dispose() { watch.disconnect(); renderer.dispose(); renderer.forceContextLoss(); },
  };
}
