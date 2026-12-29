// Press: one very hard point. It splits a plug of solid stone, or the stone an enemy hides in.
import { clump } from "../cells.js";

export function makePress(w) {
  const { level, M, cellAt, solid, gap2 } = w;

  function aimPress(p, dir, d, foe, here, no) {
    const reach = M.powers.press.reach; let block = null;
    for (let s = 0.1; s <= Math.min(d, reach) + 0.3 && !block; s += 0.1) { const c = cellAt(p.x + dir.x * s, p.z + dir.z * s); if (solid(c)) block = c; }
    if (block?.kind === "plug") return here("split", { cells: clump(level, block).filter((c) => !c.broken) });
    if (foe && foe.d < 1.15 && gap2(foe.e, p) <= reach + 0.6 && w.clearTo(foe.e)) { const opens = w.kindOf(foe.e).opensTo(foe.e, "press"); return opens === true ? here("uncover", { cells: [cellAt(foe.e.x, foe.e.z)], foe: foe.e }) : no(opens); }
    return no({ gate: "metal", crack: "rubble" }[block?.kind] ?? "other");
  }

  return { aimPress };
}
