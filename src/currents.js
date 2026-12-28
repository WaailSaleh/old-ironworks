// How sparks, heat and wire look: rails, coils, motors, doors and hooks, what runs through them, and what your sword carries. Only for show.
import * as THREE from "../vendor/three/three.min.js";

const box = new THREE.BoxGeometry(1, 1, 1), V = (x, y, z) => new THREE.Vector3(x, y, z);
const part = (g, w, h, d, x, y, z, m) => { const o = new THREE.Mesh(box, m); o.scale.set(w, h, d); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
const lump = (g, r, x, y, z, m, flat = 1) => { const o = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), m); o.position.set(x, y, z); o.scale.y = flat; o.rotation.set(r * 9, r * 5, 0); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
const rod = (g, r0, r1, long, x, y, z, m, along = "y", sides = 10) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, long, sides), m); o.position.set(x, y, z); if (along === "x") o.rotation.z = Math.PI / 2; if (along === "z") o.rotation.x = Math.PI / 2; o.castShadow = o.receiveShadow = true; g.add(o); return o; };
const lambert = (color, more = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...more });
const WARM = "#c8713a", DEEP = "#8f4a28", BRIGHT = "#ffb27a", GREEN = "#5fa287", PALE = "#b9dcc4", STEEL = "#8b99a8", DARK = "#4c5661", WOOD = "#7f5a3a";
export const LIT = { spark: ["#e6fbff", "#69cdf5"], heat: ["#ffe2a6", "#ff7a1c"] }; // the middle and the edge of each

// ----- three things to study -----
export const wired = () => ({
  nugget: (g) => { // a rounded lump of bare metal, still in its rock
    const rock = lambert("#7d7a80"), shade = lambert("#625f68"), warm = lambert(WARM), deep = lambert(DEEP), green = lambert(GREEN);
    for (const [r, x, y, z, m] of [[0.5, 0, 0.18, -0.08, rock], [0.34, -0.42, 0.16, 0.1, shade], [0.32, 0.42, 0.14, 0.02, shade], [0.24, 0.1, 0.1, 0.4, rock]]) lump(g, r, x, y, z, m, 0.8);
    for (const [r, x, y, z, m] of [[0.36, -0.04, 0.66, 0.06, warm], [0.27, 0.27, 0.56, 0.14, warm], [0.25, -0.3, 0.52, 0.16, deep], [0.2, 0.1, 0.96, 0, warm], [0.17, -0.2, 0.9, 0.02, deep]]) lump(g, r, x, y, z, m);
    for (const [r, x, y, z] of [[0.13, 0.12, 0.44, 0.4], [0.11, -0.16, 0.72, 0.36], [0.1, 0.38, 0.75, 0.14], [0.09, -0.03, 0.97, 0.16], [0.1, -0.42, 0.4, 0.34]]) lump(g, r, x, y, z, green, 0.7);
    part(g, 0.3, 0.05, 0.04, 0.12, 0.72, 0.4, lambert(BRIGHT, { emissive: "#7a3a16" })).rotation.set(-0.3, 0.2, 0.55); // where someone scratched it
  },
  drawbench: (g) => { // a bench with a steel plate across it, and a wire pulled halfway through a hole
    const b = new THREE.Group(), wood = lambert(WOOD), dark = lambert("#5e412a"), steel = lambert(STEEL), hole = new THREE.MeshBasicMaterial({ color: "#1d1820" }), warm = lambert(WARM, { emissive: "#3a1a0a" }); b.rotation.y = -0.62; g.add(b);
    part(b, 1.7, 0.14, 0.62, 0, 0.5, 0, wood); for (const x of [-0.68, 0.68]) for (const z of [-0.2, 0.2]) part(b, 0.14, 0.46, 0.12, x, 0.23, z, dark);
    part(b, 0.1, 0.74, 0.8, 0.05, 0.93, 0, steel); part(b, 0.2, 0.12, 0.86, 0.05, 0.6, 0, lambert(DARK));
    [0.085, 0.068, 0.052, 0.038].forEach((r, i) => rod(b, r, r, 0.125, 0.05, 1.12, 0.27 - i * 0.18, hole, "x", 9)); // each one smaller than the last
    rod(b, 0.066, 0.066, 0.75, -0.38, 0.86, 0.09, warm, "x"); rod(b, 0.034, 0.034, 0.7, 0.4, 0.86, 0.09, warm, "x"); // thick going in, thin coming out
    part(b, 0.2, 0.16, 0.16, 0.78, 0.86, 0.09, lambert(DARK)); part(b, 0.1, 0.34, 0.1, 0.8, 0.7, 0.09, lambert(DARK));
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.06, 5, 14), warm); coil.position.set(-0.68, 0.66, 0.1); coil.rotation.x = Math.PI / 2; coil.castShadow = true; b.add(coil);
  },
  joint: (g) => { // two thick cables meeting under a steel screw, in salty mud
    const mud = lambert("#6b5140"), wet = lambert("#4f3b31"), salt = lambert("#efe9dc"), jacket = lambert("#38333d"), warm = lambert(DEEP), green = lambert(GREEN), pale = lambert(PALE), steel = lambert("#a8b4bf");
    lump(g, 0.62, 0, 0.06, 0, mud, 0.34); lump(g, 0.44, -0.4, 0.05, 0.16, wet, 0.34); lump(g, 0.42, 0.42, 0.04, 0.1, mud, 0.36); for (const [x, z] of [[-0.5, 0.42], [0.1, 0.52], [0.56, 0.34], [-0.2, 0.44], [0.34, 0.5]]) part(g, 0.08, 0.05, 0.07, x, 0.17, z, salt).rotation.y = x * 5;
    for (const s of [-1, 1]) { const arm = new THREE.Group(); arm.position.set(s * 0.12, 0.5, 0.08); arm.rotation.z = s * -0.3; g.add(arm); rod(arm, 0.17, 0.17, 0.5, s * 0.55, 0, 0, jacket, "x"); rod(arm, 0.11, 0.11, 0.36, s * 0.18, 0, 0, s < 0 ? warm : green, "x"); }
    rod(g, 0.21, 0.21, 0.3, 0, 0.52, 0.08, green, "x", 8); lump(g, 0.1, -0.1, 0.44, 0.27, warm, 0.8); part(g, 0.36, 0.09, 0.44, 0, 0.73, 0.08, steel); rod(g, 0.055, 0.055, 0.34, 0, 0.88, 0.08, steel); rod(g, 0.13, 0.13, 0.1, 0, 1.06, 0.08, steel, "y", 6); part(g, 0.2, 0.03, 0.035, 0, 1.115, 0.08, lambert(DARK));
    for (const [x, y, z, r] of [[0.15, 0.58, 0.27, 0.05], [-0.06, 0.66, 0.28, 0.045], [0.24, 0.44, 0.24, 0.055], [-0.2, 0.55, 0.22, 0.04]]) lump(g, r, x, y, z, pale, 0.7);
  },
});

const REST = new THREE.Color("#000000");
export function createCurrents({ scene, level, state, yOf, burst, metrics }) {
  const find = (kind) => level.cells.filter((c) => c.kind === kind), beside = (c) => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, z]) => ({ x, z, n: level.cells[(c.r + z) * level.cols + c.c + x] })), glowing = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity === 1, toneMapped: false });
  // A crooked line between two places, made of a few thin bars. It jumps about a few times a second, or stays put if you've asked for calm.
  function bolt(thick = 0.05) {
    const g = new THREE.Group(), core = glowing(LIT.spark[0]), bars = Array.from({ length: 5 }, () => { const m = new THREE.Mesh(box, core); m.renderOrder = 6; g.add(m); return m; }); g.visible = false; scene.add(g); let next = -1;
    return { g, off: () => { g.visible = false; next = -1; }, set(a, b, time, still, wild = 0.16, element = "spark") {
      g.visible = true; core.color.set(LIT[element][0]); if (next > time || (still && next >= 0)) return; next = time + 0.13;
      const at = [a, ...[1, 2, 3, 4].map((i) => V(a.x + ((b.x - a.x) * i) / 5 + (Math.random() - 0.5) * wild * 2, a.y + ((b.y - a.y) * i) / 5 + (Math.random() - 0.5) * wild * 2, a.z + ((b.z - a.z) * i) / 5 + (Math.random() - 0.5) * wild * 2)), b];
      bars.forEach((m, i) => { const p = at[i], q = at[i + 1]; m.position.copy(p).lerp(q, 0.5); m.scale.set(thick, thick, Math.max(0.01, p.distanceTo(q))); m.lookAt(q); });
    } };
  }
  const zaps = (x, y, z, element, n) => burst(x, y, z, { colours: LIT[element], speed: 2.6, up: 2.4, size: 0.07, life: 0.4, gravity: 5, n, spread: 0.35 });

  // rails: a strip of metal let into the floor, joined up with whatever it touches
  const rails = new Map(find("floor").filter((c) => c.metal).map((c) => {
    const g = new THREE.Group(), m = lambert(WARM), y = 0.035, joined = beside(c).filter(({ n }) => n && (n.metal || ["coil", "motor", "fire"].includes(n.kind))); g.position.set(c.x, yOf(c.height), c.z); scene.add(g);
    for (const { x, z } of joined) { part(g, x ? 0.5 : 0.24, 0.07, z ? 0.5 : 0.24, x * 0.25, y, z * 0.25, m).castShadow = false; for (const s of [-1, 1]) part(g, x ? 0.08 : 0.07, 0.05, x ? 0.07 : 0.08, x * 0.32 + (z ? s * 0.17 : 0), y, z * 0.32 + (x ? s * 0.17 : 0), lambert(DARK)).castShadow = false; }
    part(g, 0.26, 0.075, 0.26, 0, y, 0, m).castShadow = false; return [c.i, { c, m }];
  }));
  const running = Array.from({ length: 4 }, () => bolt(0.045));

  // coils: a post wound with wire, always crackling
  const coils = find("coil").map((c) => {
    const g = new THREE.Group(), warm = lambert(WARM), stone = lambert("#6f6672"); g.position.set(c.x, yOf(c.height), c.z); scene.add(g);
    part(g, 0.86, 0.22, 0.86, 0, 0.11, 0, stone); part(g, 0.62, 0.16, 0.62, 0, 0.3, 0, lambert("#857a86")); rod(g, 0.13, 0.17, 0.9, 0, 0.8, 0, lambert("#d9cdb8"));
    for (let i = 0; i < 6; i++) { const o = new THREE.Mesh(new THREE.TorusGeometry(0.24 - i * 0.008, 0.045, 5, 14), warm); o.rotation.x = Math.PI / 2; o.position.y = 0.46 + i * 0.13; o.castShadow = true; g.add(o); }
    lump(g, 0.2, 0, 1.42, 0, glowing(LIT.spark[0])); const halo = new THREE.Mesh(new THREE.IcosahedronGeometry(0.36, 1), glowing(LIT.spark[1], 0.3)); halo.position.y = 1.42; halo.renderOrder = 6; g.add(halo); return { c, halo, top: V(c.x, yOf(c.height) + 1.42, c.z), arc: bolt(0.04), turn: c.i };
  });

  // motors turn once they've had a spark, and their doors sink out of the way
  const motors = find("motor").map((c) => {
    const g = new THREE.Group(), body = lambert("#6d7d74"), wheel = new THREE.Group(), lamp = glowing("#d9503a"); g.position.set(c.x, yOf(c.height), c.z); scene.add(g);
    part(g, 0.94, 0.24, 0.94, 0, 0.12, 0, lambert("#574c57")); rod(g, 0.36, 0.36, 0.7, 0, 0.62, -0.08, body, "z", 12); for (const z of [-0.36, -0.1, 0.16]) rod(g, 0.39, 0.39, 0.06, 0, 0.62, z, lambert(DARK), "z", 12);
    wheel.position.set(0, 0.62, 0.36); g.add(wheel); rod(wheel, 0.32, 0.32, 0.07, 0, 0, 0, lambert(WARM), "z", 12); part(wheel, 0.54, 0.09, 0.09, 0, 0, 0.03, lambert(BRIGHT)); part(wheel, 0.09, 0.54, 0.09, 0, 0, 0.03, lambert(BRIGHT));
    lump(g, 0.1, 0.26, 1.04, 0.1, lamp); return { c, wheel, lamp, speed: c.broken ? 9 : 0 };
  });
  const doors = find("door").map((c) => {
    const g = new THREE.Group(), across = beside(c).some(({ z, n }) => z && n && n.kind !== "floor"), w = (a, b) => (across ? [b, a] : [a, b]), slab = lambert("#7f8b95"), band = lambert(WARM); g.position.set(c.x, yOf(c.height), c.z); scene.add(g); // across: the way through runs left to right
    const put = (long, h, deep, y, m) => { const [x, z] = w(long, deep); part(g, x, h, z, 0, y, 0, m); }; put(1, 1.7, 0.26, 0.85, slab); for (const y of [0.3, 0.85, 1.4]) put(1.005, 0.12, 0.34, y, band); put(0.06, 1.7, 0.3, 0.85, lambert(DARK));
    return { c, g, shut: c.broken ? 0 : 1 };
  });

  // hooks: each hangs from an arm that reaches out from the nearest wall behind it
  const hooks = level.hooks.map((h) => {
    const g = new THREE.Group(), y = yOf(h.height), at = (r) => level.cells[r * level.cols + Math.floor(h.x)], steel = lambert("#5b6672"), warm = lambert("#e0a24a"); scene.add(g);
    let back = Math.floor(h.z); while (back > 0 && at(back).kind !== "wall") back--;
    const long = h.z - back - 0.3; part(g, 0.18, 0.18, long, h.x, y + 0.5, h.z + 0.2 - long / 2, lambert(WOOD)); part(g, 0.26, 0.5, 0.26, h.x, y + 0.42, back + 0.5, steel); part(g, 0.24, 0.24, 0.12, h.x, y + 0.5, h.z + 0.2, steel);
    rod(g, 0.045, 0.045, 0.34, h.x, y + 0.26, h.z, steel); const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.05, 6, 14, 5), warm); ring.position.set(h.x, y - 0.06, h.z); ring.rotation.z = 2.2; ring.castShadow = true; g.add(ring);
    return { h, g, top: V(h.x, y - 0.18, h.z) };
  });
  const wire = new THREE.Group(), strand = part(wire, 0.05, 0.05, 1, 0, 0, 0.5, lambert(WARM, { emissive: "#5a2a10" })); wire.visible = false; scene.add(wire);

  // what your sword carries: the blade itself, lit, at your side
  const held = new THREE.Group(), core = glowing(LIT.spark[0]), aura = glowing(LIT.spark[1], 0.34); for (const [m, w, order] of [[core, 1, 6], [aura, 2.4, 7]]) { const o = part(held, 0.09 * w, 0.72, 0.05 * w, 0, 0.5, 0, m); o.castShadow = o.receiveShadow = false; o.renderOrder = order; } part(held, 0.3, 0.07, 0.09, 0, 0.12, 0, lambert("#dfa438")); part(held, 0.08, 0.18, 0.08, 0, 0, 0, lambert("#7f4729")); held.visible = false; scene.add(held);
  const around = bolt(0.03), warm = new THREE.Color();

  return {
    handle(e) {
      const y = (c) => yOf(c.height), cells = (e.cells ?? []).map((i) => level.cells[i]);
      if (e.type === "surge") cells.forEach((c, i) => i % 2 || zaps(c.x, y(c) + 0.1, c.z, e.element, 7));
      if (e.type === "started") for (const c of cells) burst(c.x, y(c) + (c.kind === "motor" ? 0.9 : 0.1), c.z, c.kind === "motor" ? { colours: LIT.spark, speed: 3, up: 3, size: 0.08, life: 0.5, n: 24, spread: 0.6 } : { colours: ["#e0cfae", "#cdb78f"], speed: 1.6, up: 1.2, size: 0.12, life: 0.6, gravity: 3, n: 12, spread: 0.9 });
      if (e.type === "shock") zaps(e.x, yOf(level.cells[Math.floor(e.z) * level.cols + Math.floor(e.x)].height) + 0.8, e.z, e.element, 26);
      if (e.type === "afterglow") zaps(e.x, yOf(state.player.ground) + 0.8, e.z, e.element, 22);
      if (e.type === "wire") { const h = hooks.find((o) => o.h === state.player.leap?.hook); if (h) burst(h.top.x, h.top.y, h.top.z, { colours: [WARM, BRIGHT], speed: 1.4, up: 1, size: 0.06, life: 0.4, n: 10, spread: 0.2 }); }
    },
    // hand: where your hand is. calm: nothing should flicker or jump about.
    draw(dt, time, { hand, right, near, yaw, calm }) {
      const p = state.player, live = state.live;
      for (const { c, m } of rails.values()) {
        const l = live.find((o) => o.cells.includes(c)), run = metrics.powers.conduct.time; let k = 0; if (l) { const since = run - l.t - l.cells.indexOf(c) * 0.03; k = since < 0 ? 0 : Math.min(1, l.t * 2.5) * (calm ? 0.8 : 0.8 + 0.2 * Math.sin(time * 14 + c.i)); }
        warm.set(LIT[l?.element ?? "spark"][1]); m.emissive.lerpColors(REST, warm, k); if (k > 0.5 && Math.random() < dt * 3) zaps(c.x, yOf(c.height) + 0.08, c.z, l.element, 2);
      }
      running.forEach((b, i) => { const l = live[0], n = l && l.cells.length, a = n > 1 && i < n - 1 ? Math.floor((i * (n - 1)) / 4) : -1, one = l?.cells[a], two = l?.cells[a + 1]; if (!one || !two || l.element !== "spark") return b.off(); b.set(V(one.x, yOf(one.height) + 0.14, one.z), V(two.x, yOf(two.height) + 0.14, two.z), time, calm, 0.14); });
      for (const o of coils) { const s = calm ? 1 : 1 + Math.sin(time * 5 + o.turn) * 0.08; o.halo.scale.setScalar(s); const a = calm ? o.turn : Math.floor(time * 1.5 + o.turn) * 2.4; o.arc.set(o.top, V(o.top.x + Math.cos(a) * 0.5, o.top.y - 0.45, o.top.z + Math.sin(a) * 0.4 + 0.12), time, calm, 0.12); }
      for (const o of motors) { o.speed += ((o.c.broken ? 9 : 0) - o.speed) * Math.min(1, dt * 2); if (!calm) o.wheel.rotation.z -= o.speed * dt; o.lamp.color.set(o.c.broken ? "#8fe07a" : "#d9503a"); }
      for (const o of doors) { o.shut = o.c.broken ? (calm ? 0 : Math.max(0, o.shut - dt * 1.8)) : 1; o.g.visible = o.shut > 0.01; o.g.position.y = yOf(o.c.height) - (1 - o.shut) * 1.75; }
      const from = hooks.find((o) => o.h === p.leap?.hook); wire.visible = !!from; if (from) { wire.position.copy(hand); wire.lookAt(from.top); strand.scale.z = hand.distanceTo(from.top); strand.position.z = strand.scale.z / 2; }
      const g = p.glow; held.visible = !!g && !p.lost && (calm || g.t > 1.2 || Math.floor(time * 6) % 2 === 0) && !p.cast; // it blinks when it's about to go
      if (held.visible) { core.color.set(LIT[g.element][0]); aura.color.set(LIT[g.element][1]); held.position.set(hand.x + right.x * 0.4 + near.x * 0.12, hand.y - 0.35, hand.z + right.z * 0.4 + near.z * 0.12); held.rotation.set(0, yaw, 0); held.rotateZ(-0.35); if (!calm && Math.random() < dt * 14) zaps(held.position.x + right.x * 0.2, held.position.y + 0.6, held.position.z + right.z * 0.2, g.element, 1); }
      if (held.visible && g.element === "spark") { const q = held.position; around.set(V(q.x, q.y + 0.2, q.z), V(q.x + right.x * 0.3, q.y + 0.9, q.z + right.z * 0.3), time, calm, 0.1); } else around.off();
    },
  };
}
