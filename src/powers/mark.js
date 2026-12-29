// Mark: leave one spot on solid ground, and jump back to it from anywhere. That uses it up.
import { LANDED } from "../rules/player.js";

export function makeMark(w) {
  const { state, M, cellAt, top, grounded } = w;

  function markable(c) { return !!c && !c.hazard && !c.block && (c.kind === "floor" || (c.broken && !c.wet)); } // solid ground: no bridges, blocks, water or anything that moves
  function aimMark(p, here, no) {
    if (state.mark) return here("back", { cells: [cellAt(state.mark.x, state.mark.z)], at: { ...state.mark } });
    if (!grounded(p)) return no(p.swim ? "wet" : "air");
    return markable(cellAt(p.x, p.z)) ? here("mark") : no("soft");
  }
  function jumpBack(p) {
    const { x, z } = state.mark; state.mark = null;
    Object.assign(p, { x, z, push: null }, LANDED(), { ground: top(cellAt(x, z)), firm: { x, z } }); p.safe = Math.max(p.safe, M.powers.mark.safe);
  }

  return { markable, aimMark, jumpBack };
}
