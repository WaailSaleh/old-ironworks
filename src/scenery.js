import { workshop } from "./works.js";
// Things that make a place look like itself. Levels and scenes list theirs under props, and none of it changes the rules.
import * as THREE from "../vendor/three/three.min.js";

let n = 11; const rnd = () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646;
const box = new THREE.BoxGeometry(1, 1, 1);
const part = (g, w, h, d, x, y, z, m) => { const o = new THREE.Mesh(box, m); o.scale.set(w, h, d); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
const ball = (g, r, x, y, z, m, flat = 1) => { const o = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), m); o.position.set(x, y, z); o.scale.y = flat; o.rotation.set(r * 9, r * 5, 0); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
const lambert = (color, more = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...more });

// Bubbles that rise from something and start again at the bottom. moving: the list that createScenery runs every frame.
function rising(g, moving, { count, from, to, wide, size, z = 0 }) {
  const m = new THREE.MeshBasicMaterial({ color: "#dffcf6", transparent: true, opacity: 0.78, depthWrite: false }), round = new THREE.SphereGeometry(1, 8, 6);
  const all = Array.from({ length: count }, (_, i) => { const o = new THREE.Mesh(round, m); o.scale.setScalar(size * (0.6 + (i % 4) * 0.28)); o.renderOrder = 6; g.add(o); return { o, at: i / count, side: Math.sin(i * 2.4) * wide }; });
  moving.push((time) => { for (const b of all) { const k = (b.at + time * 0.16) % 1; b.o.position.set(b.side + Math.sin(k * 14 + b.at * 9) * 0.06, from + (to - from) * k, z); } });
}

// How each thing to study can look. A material names one with "model".
export const underwater = (moving) => ({
  weed: (g) => {
    const stem = lambert("#4fa04c"), leaf = lambert("#8fd05f");
    for (let i = 0; i < 7; i++) { const x = (i - 3) * 0.13, h = 0.9 + ((i * 7) % 5) * 0.16, z = ((i % 3) - 1) * 0.15; for (let j = 0; j < 4; j++) { const sway = Math.sin(j + i) * 0.06; part(g, 0.08, h / 4 + 0.03, 0.08, x + sway, (j + 0.5) * h / 4, z, stem); part(g, 0.26, 0.06, 0.12, x + sway, (j + 0.9) * h / 4, z + 0.05, leaf); } }
    rising(g, moving, { count: 12, from: 0.4, to: 2.5, wide: 0.45, size: 0.055, z: 0.25 });
  },
  vent: (g) => { const pale = lambert("#6d5c62"), dark = lambert("#4b3f49"); for (const [w, y, m] of [[0.95, 0.15, pale], [0.7, 0.42, dark], [0.5, 0.68, pale]]) part(g, w, 0.3, w * 0.9, 0, y, 0, m); rising(g, moving, { count: 14, from: 0.85, to: 3.3, wide: 0.16, size: 0.08 }); },
  anchor: (g) => {
    const rust = lambert("#a5532c"), dark = lambert("#7c3c24"), a = new THREE.Group();
    for (const [w, h, d, x, y, m, turn = 0] of [[0.16, 1.7, 0.16, 0, 0.95, rust], [0.8, 0.14, 0.14, 0, 1.55, dark], [1.2, 0.18, 0.16, 0, 0.14, rust], [0.3, 0.12, 0.12, 0, 1.95, dark], [0.12, 0.3, 0.12, -0.14, 1.86, dark], [0.12, 0.3, 0.12, 0.14, 1.86, dark], ...[-1, 1].flatMap((s) => [[0.18, 0.5, 0.16, s * 0.56, 0.36, dark, s * -0.35], [0.3, 0.14, 0.2, s * 0.62, 0.6, rust]])]) part(a, w, h, d, x, y, 0, m).rotation.z = turn;
    a.rotation.z = 0.3; g.add(a);
  },
});

// Three kinds of the same stuff: loose, melted by lightning, and pressed into rock.
export const insand = () => ({
  sand: (g) => {
    const pale = lambert("#f0d49a"), dark = lambert("#dcb878"), glint = lambert("#fffaf0", { emissive: "#8a8068" }), cone = (r, h, n, x, z, m) => { const o = new THREE.Mesh(new THREE.ConeGeometry(r, h, n), m); o.position.set(x, h / 2, z); o.castShadow = o.receiveShadow = true; g.add(o); };
    cone(0.62, 0.7, 8, 0, 0, pale); cone(0.36, 0.42, 7, 0.4, 0.28, dark); for (let i = 0; i < 9; i++) part(g, 0.06, 0.06, 0.06, Math.sin(i * 2.3) * 0.4, 0.2 + (i % 3) * 0.13, 0.38 - (i % 3) * 0.1, glint).rotation.set(i, i, 0);
  },
  glass: (g) => { // the shape of the lightning, in glass
    const pale = lambert("#9fe0cf", { emissive: "#235a50" }), dark = lambert("#5a8f86", { emissive: "#16302c" });
    for (const [x, y, h, turn, m] of [[0, 0, 0.8, 0.1, pale], [0.1, 0.75, 0.6, -0.5, dark], [-0.05, 0.75, 0.55, 0.6, pale], [0.42, 1.15, 0.4, -0.2, pale], [-0.38, 1.15, 0.35, 0.2, dark]]) part(g, 0.13, h, 0.13, x, y + h / 2, 0, m).rotation.z = turn; part(g, 0.8, 0.1, 0.6, 0, 0.05, 0, lambert("#dcb878"));
  },
  stone: (g) => {
    const pale = lambert("#c98f56"), dark = lambert("#b07743"); part(g, 0.95, 0.4, 0.8, 0, 0.2, 0, pale); part(g, 0.85, 0.35, 0.7, 0.03, 0.57, 0, dark); part(g, 0.7, 0.4, 0.6, -0.04, 0.95, 0, pale).rotation.y = 0.1; part(g, 0.05, 0.9, 0.05, 0.12, 0.6, 0.4, lambert("#6e4526")).rotation.z = 0.25; ball(g, 0.16, 0.5, 0.12, 0.45, dark); ball(g, 0.12, 0.25, 0.1, 0.55, pale);
  },
});

// Down a mine: a cluster of clear cubes, the old pot where people once split them, and a jar of what came out.
export const inmine = () => ({
  salt: (g) => {
    const clear = lambert("#f3dfe0", { emissive: "#4a3a44" }), pink = lambert("#e3b7b4", { emissive: "#3f2a30" }), grey = lambert("#b9b4c4", { emissive: "#2a2834" });
    part(g, 1.05, 0.14, 0.85, 0, 0.07, 0, grey);
    for (const [s, x, y, z, turn, m] of [[0.56, -0.12, 0.4, -0.05, 0.3, clear], [0.4, 0.34, 0.3, 0.12, -0.25, pink], [0.34, -0.42, 0.28, 0.2, 0.7, pink], [0.34, -0.06, 0.82, -0.06, 0.75, clear], [0.24, 0.12, 0.24, 0.38, 0.15, clear], [0.2, 0.3, 0.6, 0.06, 0.5, clear], [0.17, -0.3, 0.55, 0.22, 0.1, clear]]) part(g, s, s, s, x, y, z, m).rotation.y = turn;
  },
  cell: (g) => { // a squat pot with two rods and a wall between them, a dish of scrap under oil, and a sealed pipe that runs into a small furnace
    const pot = lambert("#4f4a55"), rim = lambert("#6f6875"), crust = lambert("#eadfd6"), rod = lambert("#2e2b34"), metal = lambert("#a9b2bd"), stone = lambert("#6b5a58"), round = (r, h, x, y, z, m, low = r) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, low, h, 10), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    round(0.5, 0.62, -0.12, 0.33, -0.08, pot, 0.4); round(0.54, 0.1, -0.12, 0.66, -0.08, rim); round(0.44, 0.06, -0.12, 0.7, -0.08, crust); for (const [x, z, s] of [[-0.52, 0.22, 0.16], [0.18, 0.28, 0.13], [-0.2, 0.4, 0.12], [-0.6, -0.1, 0.12]]) part(g, s, s * 0.7, s, x, 0.62, z, crust).rotation.y = x * 5;
    round(0.075, 0.85, -0.36, 1.0, -0.08, rod); round(0.075, 0.85, 0.12, 1.0, -0.08, rod); part(g, 0.05, 0.42, 0.7, -0.12, 0.84, -0.08, rim);
    part(g, 0.4, 0.5, 0.42, 0.62, 0.25, -0.2, stone); part(g, 0.24, 0.2, 0.03, 0.62, 0.22, 0.02, new THREE.MeshBasicMaterial({ color: "#ff8a2b" })); round(0.06, 0.72, 0.62, 0.8, -0.2, metal); const hot = part(g, 0.13, 0.16, 0.13, 0.62, 0.54, -0.2, lambert("#ff7a3a", { emissive: "#a83a10" })); hot.castShadow = false;
    round(0.2, 0.1, 0.5, 0.06, 0.34, rim); round(0.16, 0.02, 0.5, 0.115, 0.34, lambert("#c9a24a")); part(g, 0.13, 0.06, 0.09, 0.5, 0.13, 0.34, lambert("#c6cbd2")).rotation.y = 0.5;
  },
  jar: (g) => { // on a scorched shelf, with spilled sand
    const wood = lambert("#6b4a35"), burnt = lambert("#2f2422"), sand = lambert("#e0c48c"), lump = lambert("#a7adb6"), glass = (o) => new THREE.MeshLambertMaterial({ color: "#d9f0ea", transparent: true, opacity: o, depthWrite: false }), tube = (r, h, y, m) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 12), m); o.position.set(-0.08, y, 0); g.add(o); return o; };
    for (const x of [-0.45, 0.45]) part(g, 0.12, 0.42, 0.5, x, 0.21, 0, wood); part(g, 1.15, 0.1, 0.7, 0, 0.46, 0, wood); part(g, 0.42, 0.02, 0.6, 0.36, 0.52, 0, burnt); const heap = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.14, 7), sand); heap.position.set(0.4, 0.58, 0.1); g.add(heap);
    for (const [x, y, z, s] of [[-0.18, 0.62, 0.04, 0.2], [0.04, 0.61, -0.06, 0.18], [-0.08, 0.76, 0.04, 0.17]]) { const o = part(g, s, s * 0.8, s, x, y, z, lump); o.rotation.set(x * 4, y * 5, 0.2); }
    const oil = tube(0.29, 0.46, 0.76, new THREE.MeshLambertMaterial({ color: "#e3b84a", transparent: true, opacity: 0.42, depthWrite: false })), shell = tube(0.33, 0.66, 0.85, glass(0.3)); oil.renderOrder = 2; shell.renderOrder = 3; tube(0.35, 0.05, 0.54, glass(0.55)); const lid = tube(0.3, 0.12, 1.22, lambert("#7d6a55")); lid.castShadow = true;
  },
});

const KINDS = {
  crate(g) {
    const plank = lambert("#ae6639"), rim = lambert("#633b29");
    part(g, 1, .48, .85, 0, .24, 0, plank);
    for (const y of [.07, .41]) part(g, 1.02, .08, .87, 0, y, 0, rim);
    for (const x of [-.44, .44]) part(g, .09, .48, .9, x, .24, 0, rim);
    part(g, .85, .08, .05, 0, .24, .445, rim).rotation.z = .39;
  },
  bell(g) {
    const oak = lambert("#874324"), dark = lambert("#4d2d2d"), band = lambert("#374459");
    const brass = lambert("#e09728"), edge = lambert("#ffda68"), rope = lambert("#f4cc7d");
    for (const s of [-1, 1]) {
      const x = s * 1.14;
      part(g, .25, 3.34, .26, x, 1.67, 0, oak);
      for (const y of [.36, 2.5, 3.05]) part(g, .3, .14, .32, x, y, 0, band);
      part(g, .18, .95, .19, x - s * .29, 2.8, 0, dark).rotation.z = s * .78;
      part(g, .55, .26, .86, x, .13, 0, dark);
    }
    part(g, 3.1, .28, .4, 0, 3.2, 0, oak);
    part(g, 3.22, .09, .43, 0, 3.36, 0, dark);
    part(g, .22, .5, .22, 0, 2.91, 0, band);
    for (const [a,b,h,y,m] of [[.24,.45,.22,2.72,brass],[.46,.5,.1,2.58,edge],[.44,.55,.52,2.28,brass],[.56,.75,.21,1.93,brass],[.76,.76,.09,1.79,edge],[.72,.72,.06,1.72,dark]]) {
      const o = new THREE.Mesh(new THREE.CylinderGeometry(a,b,h,12),m);
      o.position.y = y; o.castShadow = true; g.add(o);
    }
    ball(g,.16,0,1.62,0,band);
    const pull = new THREE.Group(); g.add(pull); g.userData.pull = pull;
    part(pull,.07,1.12,.07,0,1.07,.06,rope);
    for (const y of [.49,.62]) part(pull,.15,.06,.15,0,y,.06,dark);
    part(pull,.46,.1,.1,0,.56,.06,brass);
  },
  trough(g) {
    const stone = lambert("#b37649"), crust = lambert("#794937");
    part(g, 5.35, .06, .76, 0, .03, 0, crust);
    for (let i=0; i<8; i++) for (const s of [-1,1]) part(g,.65,.23,.14,i*.67-2.35,.12,s*.36,stone);
    for (const x of [-2,-1.6,.12,.35,1.1]) ball(g,.095,x,.07,.04,stone,.62);
  },
  pump(g) {
    const slate = lambert("#354259"), rust = lambert("#b95c34"), gold = lambert("#f1b44f"), black = lambert("#211b2b"), enamel = lambert("#488584");
    part(g, 2.45, .21, 1.24, 0, .11, 0, slate);
    part(g, 1.15, 1.6, .95, .5, .97, 0, enamel);
    for (const y of [.31,1.64]) part(g, 1.26, .17, 1.02, .5, y, 0, slate);
    part(g, .61, .66, .1, .5, 1, .51, gold); part(g, .47, .53, .1, .5, 1, .57, black);
    for (const x of [.39,.61]) part(g,.065,.21,.06,x,1,.63,slate);
    for (const x of [-1.05,-.27]) {
      part(g, .14, 1.04, .39, x, .73, .05, slate);
      for (const z of [-.08,.18]) part(g,.16,.15,.13,x,1.3,z,gold);
    }
    part(g,.31,.62,.32,.78,1.97,0,rust); part(g,1.05,.32,.32,1.17,2.24,0,rust);
    part(g,.33,2.15,.34,1.6,1.18,0,rust);
    for (const y of [.31,1.97]) part(g,.42,.16,.42,1.6,y,0,slate);
  },
  weeds: (g, { size = 6, colours = ["#3f8a5a", "#63b06a"] }) => { const m = colours.map((c) => lambert(c)); for (let i = 0; i < size; i++) { const h = 0.7 + rnd() * 1.5, x = rnd() - 0.5, z = (rnd() - 0.5) * 0.6; for (let j = 0; j < 4; j++) part(g, 0.13, h / 4 + 0.03, 0.05, x + Math.sin(j * 1.6 + i) * 0.09, ((j + 0.5) * h) / 4, z, m[(i + j) % 2]); } },
  stone: (g, { size = 0.4, colour = "#5a717c" }) => { const m = lambert(colour); ball(g, size, 0, size * 0.5, 0, m, 0.8); ball(g, size * 0.6, size, size * 0.3, size * 0.5, m, 0.8); },
  shell: (g) => ball(g, 0.12, 0, 0.08, 0, lambert("#e8c9b0"), 0.7),
  ray: (g, { size = 1.4 }) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(size, 9), new THREE.MeshBasicMaterial({ color: "#bff5ea", transparent: true, opacity: 0.09, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); o.position.y = 3; o.rotation.z = -0.35; g.add(o); g.position.y = 0; }, // light coming down through the water
  palm: (g, { size = 3.3, lean = 0.5 }) => {
    const bark = lambert("#9a6a3e"), dark = lambert("#7d5230"), leaf = lambert("#5f9a45"), pale = lambert("#83b956"); let top = 0;
    for (let i = 0; i < 8; i++) { top = lean * (i / 8) ** 1.7; part(g, 0.24 - i * 0.012, size / 8 + 0.03, 0.24 - i * 0.012, top, ((i + 0.5) * size) / 8, 0, i % 2 ? bark : dark); }
    for (let i = 0; i < 8; i++) { const f = new THREE.Group(); f.position.set(top, size, 0); f.rotation.y = (i / 8) * 6.283 + 0.4; let x = 0, y = 0.05; for (let k = 0; k < 5; k++) { const t = 0.35 - k * 0.26; part(f, 0.39, 0.07, 0.36 - Math.abs(k - 1.4) * 0.08, x + Math.cos(t) * 0.165, y + Math.sin(t) * 0.165, 0, k % 2 ? pale : leaf).rotation.z = t; x += Math.cos(t) * 0.33; y += Math.sin(t) * 0.33; } g.add(f); }
    for (const [x, z] of [[0.14, 0.1], [-0.12, 0.12], [0.02, -0.15]]) ball(g, 0.11, top + x, size - 0.12, z, dark);
  },
  reeds: (g, { size = 7 }) => { const a = lambert("#6f9440"), b = lambert("#93b45a"), t = lambert("#7d5230"); for (let i = 0; i < size; i++) { const h = 0.6 + rnd() * 0.7, x = (rnd() - 0.5) * 0.8, z = (rnd() - 0.5) * 0.6; part(g, 0.05, h, 0.05, x, h / 2, z, i % 2 ? a : b).rotation.z = (rnd() - 0.5) * 0.25; if (i % 3 === 0) part(g, 0.1, 0.22, 0.1, x, h, z, t); } },
  stars: (g, { size = 90 }) => { const m = new THREE.MeshBasicMaterial({ color: "#cfc6f2", fog: false }); for (let i = 0; i < size; i++) { const s = 0.05 + rnd() * 0.09, o = part(g, s, s, s, -24 + rnd() * 48, 1.5 + rnd() * 11, 0, m); o.castShadow = o.receiveShadow = false; } g.position.y = 0; },
  awning: (g) => {
    const wood = lambert("#8a5a34"), red = lambert("#c9573a"), cream = lambert("#f4e3c0"), clay = lambert("#c0714a");
    for (const [x, z, h] of [[-1.5, -1, 2.1], [1.5, -1, 2.1], [-1.5, 1, 1.6], [1.5, 1, 1.6]]) part(g, 0.12, h, 0.12, x, h / 2, z, wood); for (let i = 0; i < 7; i++) part(g, 0.5, 0.08, 2.5, -1.5 + i * 0.5, 1.93, 0, i % 2 ? cream : red).rotation.x = 0.24;
    part(g, 2, 0.5, 0.6, -0.1, 0.25, -0.75, wood); part(g, 2.4, 0.04, 1.5, 0, 0.02, 0.2, lambert("#3f8a94")); for (const [x, r] of [[-0.8, 0.2], [-0.3, 0.16], [0.4, 0.22]]) ball(g, r, x, 0.5 + r, -0.72, clay);
  },
  signpost: (g) => { const wood = lambert("#8a5a34"); part(g, 0.14, 1.6, 0.14, 0, 0.8, 0, wood); part(g, 1.1, 0.34, 0.1, 0.25, 1.35, 0.08, wood); part(g, 0.24, 0.24, 0.1, 0.84, 1.35, 0.08, wood).rotation.z = 0.785; },
  firepit: (g) => { const ash = lambert("#6b5a52"), wood = lambert("#8a5a34"); for (let i = 0; i < 7; i++) ball(g, 0.16, Math.cos(i * 0.9) * 0.48, 0.08, Math.sin(i * 0.9) * 0.48, ash); part(g, 0.7, 0.12, 0.14, 0, 0.12, 0, wood).rotation.y = 0.6; part(g, 0.7, 0.12, 0.14, 0, 0.16, 0, wood).rotation.y = -0.7; },
  dune: (g, { size = 15, high = 4 }) => { const o = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 9, 0, 6.283, 0, 1.571), new THREE.MeshLambertMaterial({ color: size % 3 ? "#e0b775" : "#d3a762" })); o.scale.set(size, high, size * 0.62); o.receiveShadow = true; g.add(o); g.position.y = 1.5; }, // far off, to show how much sand there is
  log: (g) => part(g, 0.5, 0.42, 1.7, 0, 0.21, 0, lambert("#6b452c")),
  bowl: (g) => { const disc = (top, bottom, h, y, m) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, h, 10), m); o.position.y = y; o.castShadow = o.receiveShadow = true; g.add(o); }; disc(0.44, 0.22, 0.26, 0.13, lambert("#a9674a")); disc(0.36, 0.36, 0.04, 0.26, lambert("#7fd0d0", { emissive: "#1f5a64" })); },
};

// A fire that's only for show. on: is it burning yet?
function campfire(g, on, moving) {
  const licks = [[0.26, 0.8, 0, 0, "#ff8a2b"], [0.16, 0.55, 0.16, 0.08, "#ffb03c"], [0.15, 0.5, -0.16, 0.06, "#ffb03c"], [0.12, 0.42, 0, 0.12, "#fff1c4"]].map(([r, h, x, z, colour]) => { const cone = new THREE.ConeGeometry(r, h, 6); cone.translate(0, h / 2, 0); const m = new THREE.Mesh(cone, new THREE.MeshBasicMaterial({ color: colour })); m.position.set(x, 0.16, z); g.add(m); return m; });
  const light = new THREE.PointLight("#ff8a35", 0, 6.5, 1.6); light.position.set(0, 1.1, 0.4); g.add(light);
  moving.push((time) => { const lit = on(); light.intensity = lit ? 6 + Math.sin(time * 9) * 0.8 : 0; licks.forEach((m, i) => { m.visible = lit; m.scale.y = 1 + Math.sin(time * 11 + i * 2.1) * 0.18; }); });
}

export function createScenery({ scene, level, yOf, cellAt, moving, wind, seen, player, tug }) {
  const made = workshop({scene,level,yOf,cellAt,moving,seen});
  for (const p of level.props) {
    if (made(p.kind)) continue;
    if (!KINDS[p.kind]) throw new Error(`nothing knows how to draw "${p.kind}"`);
    const cell = cellAt(Math.floor(p.x), Math.floor(p.z)), g = new THREE.Group(); g.position.set(p.x, p.y ?? (cell ? yOf(cell.height) : 0), p.z); KINDS[p.kind](g, p); scene.add(g); if (p.lit) campfire(g, () => seen(p.lit), moving);
    if (g.userData.pull) moving.push(() => { g.userData.pull.position.y = -.32 * tug(); });
  }

  // Low roofs: old pipes you can see between. They fade while you're under them, or close behind.
  for (const { area: [c0, r0, c1, r1], at } of level.roofs) {
    const g = new THREE.Group(), y = yOf(at) + 0.12, paint = ["#8a5648", "#6f7a80", "#9c6a50"].map((c) => lambert(c, { transparent: true })), long = c1 - c0 + 1, deep = r1 - r0 + 1; g.position.set(c0, y, r0); scene.add(g);
    const pipe = (r, l, x, up, z, along, m) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, 8), m); o.position.set(x, up, z); o.rotation[along ? "x" : "z"] = Math.PI / 2; o.castShadow = true; g.add(o); };
    for (let i = 0; i < long; i++) { pipe(i % 2 ? 0.08 : 0.12, deep + 0.6, i + 0.5, 0, deep / 2, true, paint[i % 3]); for (const z of [0.9, deep - 0.9]) pipe(i % 2 ? 0.12 : 0.16, 0.14, i + 0.5, 0, z, true, paint[1]); }
    for (const z of [-0.05, deep + 0.05]) pipe(0.07, long + 0.2, long / 2, 0.16, z, false, paint[1]);
    moving.push(() => { const p = player(), near = p.x > c0 - 2.6 && p.x < c1 + 3.6 && p.z > r0 - 1.6 && p.z < r1 + 1.6; for (const m of paint) m.opacity += ((near ? 0.45 : 1) - m.opacity) * 0.12; });
  }

  // Water with a will of its own has to show it: streaks that run along, streaks that run down, and a murk with nothing alive in it.
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = (x, y, z) => new THREE.Vector3(x, y, z), top = yOf(level.water ?? 0);
  const streaks = (flow, { each, colour, opacity, size, place }) => {
    const cells = level.cells.filter((c) => c.flow === flow); if (!cells.length) return;
    const list = cells.flatMap((c) => Array.from({ length: each }, () => ({ c, at: rnd(), a: rnd() - 0.5, b: rnd(), long: 0.6 + rnd() * 0.7 }))), mesh = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity, depthWrite: false }), list.length);
    mesh.frustumCulled = false; mesh.renderOrder = 5; scene.add(mesh);
    moving.push((time) => { list.forEach((s, i) => { const [x, y, z] = place(s, (s.at + time * (0.7 + s.b * 0.5)) % 1); mesh.setMatrixAt(i, M.compose(V(x, y, z), Q, V(size[0] * (size[0] > size[1] ? s.long : 1), size[1] * (size[1] > size[0] ? s.long : 1), size[2]))); }); mesh.instanceMatrix.needsUpdate = true; });
  };
  const [px, pz] = level.pull;
  streaks("current", { each: 7, colour: "#c9fff4", opacity: 0.5, size: pz ? [0.04, 0.04, 0.8] : [0.8, 0.04, 0.04], place: ({ c, a, b }, k) => { const low = yOf(c.height) + 0.15; return [c.x + (px ? px * (k - 0.5) * 1.4 : a), low + (top - low) * b, c.z + (pz ? pz * (k - 0.5) * 1.4 : a)]; } });
  streaks("undertow", { each: 7, colour: "#9fd8ea", opacity: 0.5, size: [0.045, 0.7, 0.045], place: ({ c, a, b }, k) => { const low = yOf(c.height) + 0.2; return [c.x + a, top - 0.2 - (top - low - 0.4) * k, c.z + b - 0.5]; } });
  // Wind: dust that hangs, stirs just before a gust, then streaks past. Quicksand: dark, wet, and slowly turning.
  const windy = level.cells.filter((c) => c.hazard === "gust");
  if (windy.length) {
    const list = windy.flatMap((c) => Array.from({ length: 5 }, () => ({ c, at: rnd(), a: rnd() - 0.5, b: rnd() }))), paint = new THREE.MeshBasicMaterial({ color: "#fff6dc", transparent: true, opacity: 0.5, depthWrite: false }), mesh = new THREE.InstancedMesh(box, paint, list.length), [wx, wz] = level.wind;
    mesh.frustumCulled = false; mesh.renderOrder = 5; scene.add(mesh); let along = 0, was = null, force = 0;
    moving.push((time) => {
      const dt = was === null ? 0 : Math.min(0.1, Math.max(0, time - was)), { blowing, soon } = wind(), to = blowing ? 1 : soon * 0.25; was = time; force += (to - force) * Math.min(1, dt * 9); along += dt * (0.12 + force * 3.4); paint.opacity = 0.16 + force * 0.6;
      list.forEach((s, i) => { const k = (s.at + along * (0.7 + s.b * 0.5)) % 1, long = 0.06 + force * 1.3; mesh.setMatrixAt(i, M.compose(V(s.c.x + (wx ? wx * (k - 0.5) * 3 : s.a), yOf(s.c.height) + 0.12 + s.b * 1.5, s.c.z + (wz ? wz * (k - 0.5) * 3 : s.a)), Q, V(wx ? long : 0.05, 0.045, wz ? long : 0.05))); }); mesh.instanceMatrix.needsUpdate = true;
    });
  }
  const soft = level.cells.filter((c) => c.hazard === "quicksand");
  if (soft.length) {
    const wet = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshLambertMaterial({ color: "#a87a45" }), soft.length), flat = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -Math.PI / 2); soft.forEach((c, i) => wet.setMatrixAt(i, M.compose(V(c.x, yOf(c.height) + 0.012, c.z), flat, V(1, 1, 1)))); wet.receiveShadow = true; wet.frustumCulled = false; scene.add(wet);
    for (let i = 0; i < soft.length; i += 4) { const c = soft[i], g = new THREE.Group(); for (const [r, colour] of [[0.62, "#8f6435"], [0.38, "#c0915a"], [0.18, "#7d552c"]]) { const o = new THREE.Mesh(new THREE.RingGeometry(r - 0.07, r, 9, 1, r * 5, 5), new THREE.MeshBasicMaterial({ color: colour })); o.rotation.x = -Math.PI / 2; g.add(o); } g.position.set(c.x + (rnd() - 0.5) * 0.4, yOf(c.height) + 0.025, c.z + (rnd() - 0.5) * 0.4); scene.add(g); const turn = 0.5 + rnd() * 0.5; moving.push((time) => { g.rotation.y = time * turn; }); }
  }
  const bad = level.cells.filter((c) => c.flow === "stale");
  if (bad.length) {
    const x0 = Math.min(...bad.map((c) => c.c)), x1 = Math.max(...bad.map((c) => c.c)) + 1, z0 = Math.min(...bad.map((c) => c.r)), z1 = Math.max(...bad.map((c) => c.r)) + 1, low = yOf(Math.min(...bad.map((c) => c.height)));
    const murk = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: "#2b2a12", transparent: true, opacity: 0.5, depthWrite: false })); murk.scale.set(x1 - x0, top - low - 0.05, z1 - z0); murk.position.set((x0 + x1) / 2, (top + low) / 2, (z0 + z1) / 2); murk.renderOrder = 3; scene.add(murk);
    streaks("stale", { each: 5, colour: "#a59a4a", opacity: 0.55, size: [0.07, 0.07, 0.07], place: ({ c, a, b, at }, k) => [c.x + a + Math.sin(k * 6.283) * 0.12, low + 0.2 + (top - low - 0.4) * b, c.z + at - 0.5 + Math.cos(k * 6.283) * 0.1] });
  }
}
