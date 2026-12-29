// The roof over a level with a ceiling: a solid one, cut open on the side you look in from, with the ends of its beams showing. Only for show: src/rules/player.js does the bump on the head.
import * as THREE from "../vendor/three/three.min.js";

const AWAY = [[0, -1], [-1, 0], [0, 1], [1, 0]]; // one cell away from the camera, for each quarter turn
const DEEP = 2; // how far in from the edge of the level it reaches, in cells

// The ways it can be cut: one for each side you look in from, then one for each turn from a side to the next, which keeps only what both sides keep.
export const CUTS = [[0], [1], [2], [3], [0, 1], [1, 2], [2, 3], [3, 0]];
export function cutAt(yaw) { const at = yaw / (Math.PI / 2), near = Math.round(at), side = (n) => ((n % 4) + 4) % 4; return Math.abs(at - near) < 0.12 ? side(near) : 4 + side(Math.floor(at)); }

// A cell keeps its roof only if there's nothing but wall behind it. So by its shape it can't hide anything.
export function roofed(level, c, r, cut) {
  if (Math.min(c, r, level.cols - 1 - c, level.rows - 1 - r) >= DEEP) return false;
  const [a, b] = CUTS[cut].map((q) => AWAY[q]), ways = b ? [a, b, [a[0] + b[0], a[1] + b[1]]] : [a]; // in the middle of a turn, look along the diagonal too, or the corner nearest you keeps its roof
  for (const [dc, dr] of ways) for (let x = c, z = r; x >= 0 && z >= 0 && x < level.cols && z < level.rows; x += dc, z += dr) if (level.cells[z * level.cols + x].kind !== "wall") return false;
  return true;
}

export function createRoof({ scene, level, under, worldMapped, texture }) { // under: how high its underside is, in world units
  const sheet = texture(64, 64, (g) => { // corrugated sheet, gone rusty
    for (let x = 0; x < 64; x++) { g.fillStyle = ["#5d6a70", "#75838a", "#8b999d", "#6a777d"][x % 4]; g.fillRect(x, 0, 1, 64); }
    let n = 5; const rnd = () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < 70; i++) { const x = Math.floor(rnd() * 64), y = Math.floor(rnd() * 64), h = 3 + Math.floor(rnd() * 12); g.fillStyle = ["#a55a34", "#8a4527", "#b9713f"][i % 3]; g.fillRect(x, y, 1 + (i % 3), h); }
    g.fillStyle = "#46525a"; for (const y of [0, 32]) g.fillRect(0, y, 64, 1);
  });
  const box = new THREE.BoxGeometry(1, 1, 1), M = new THREE.Matrix4(), skin = worldMapped({ map: sheet }), plain = new THREE.MeshLambertMaterial({ color: "#ffffff" }), OUT = 0.45, THICK = 0.34;
  const pieces = (list, material) => { // every piece in one draw. None of it casts a shadow: the walls under it already do
    const mesh = new THREE.InstancedMesh(box, material, list.length);
    list.forEach((b, i) => { mesh.setMatrixAt(i, M.makeScale(b.w, b.h, b.d).setPosition(b.x, b.y, b.z)); mesh.setColorAt(i, new THREE.Color(b.tint ?? "#ffffff")); });
    mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh); return mesh;
  };
  const sets = CUTS.map((_, cut) => {
    const top = [], trim = [], inside = (c, r) => c >= 0 && r >= 0 && c < level.cols && r < level.rows, on = (c, r) => inside(c, r) && roofed(level, c, r, cut);
    for (const { c, r } of level.cells) {
      if (!on(c, r)) continue;
      const x0 = c - (c === 0 ? OUT : 0), x1 = c + 1 + (c === level.cols - 1 ? OUT : 0), z0 = r - (r === 0 ? OUT : 0), z1 = r + 1 + (r === level.rows - 1 ? OUT : 0), x = (x0 + x1) / 2, z = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
      top.push({ x, z, y: under + THICK - 0.04, w, d, h: 0.09 }); trim.push({ x, z, y: under + (THICK - 0.08) / 2, w, d, h: THICK - 0.08, tint: "#6b4638" });
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (on(c + dc, r + dr)) continue;
        const px = dc ? (dc > 0 ? x1 : x0) : x, pz = dr ? (dr > 0 ? z1 : z0) : z, face = (y, h, out, tint) => trim.push({ x: px, z: pz, y, h, w: dc ? out : w, d: dr ? out : d, tint });
        if (!inside(c + dc, r + dr)) { face(under + THICK - 0.05, 0.12, 0.12, "#4d5960"); continue; } // a gutter along the outside
        face(under + 0.13, 0.17, 0.08, "#f3dfb6"); face(under + 0.02, 0.06, 0.1, "#a86a45"); face(under + THICK - 0.05, 0.13, 0.14, "#39464e"); // board, ceiling and sheet, cut through
        if ((dr ? c : r) % 2 === 0) trim.push({ x: px + dc * 0.06, z: pz + dr * 0.06, y: under + 0.1, w: dc ? 0.24 : 0.2, d: dr ? 0.24 : 0.2, h: 0.24, tint: "#5a3527" }); // sawn beam ends
      }
    }
    return top.length ? [pieces(top, skin), pieces(trim, plain)] : [];
  });
  return { draw(cut) { sets.forEach((set, i) => { for (const m of set) m.visible = i === cut; }); } };
}
