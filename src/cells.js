// Small helpers for finding your way round the grid. Everything in the rules can use them, so this file imports nothing.

export const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export const cellIn = (level, x, z) => {
  const c = Math.floor(x), r = Math.floor(z);
  return r < 0 || c < 0 || r >= level.rows || c >= level.cols ? null : level.cells[r * level.cols + c];
};
export const around = (level, cell) => SIDES.map(([dc, dr]) => cellIn(level, cell.x + dc, cell.z + dr)).filter(Boolean);
export function clump(level, cell) { const all = new Set([cell]); for (const c of all) for (const n of around(level, c)) if (n.kind === cell.kind) all.add(n); return [...all]; } // this cell and every one like it that it touches
export const beside4 = (level, cells, kind) => [...new Set(cells.flatMap((c) => around(level, c)))].filter((n) => n.kind === kind);
export const motorsOf = (level, door) => beside4(level, clump(level, door), "motor");
export const doorsOf = (level, motor) => beside4(level, clump(level, motor), "door").flatMap((d) => clump(level, d));
// Is this spot in an area, or near a point? As written in a level: "column,row,column,row" and "x,z,reach".
export const within = (v, x, z) => { const [c0, r0, c1, r1] = v.split(",").map(Number); return x >= c0 && x < c1 + 1 && z >= r0 && z < r1 + 1; };
export const nearby = (v, x, z) => { const [px, pz, d] = v.split(",").map(Number); return Math.hypot(px - x, pz - z) < d; };
