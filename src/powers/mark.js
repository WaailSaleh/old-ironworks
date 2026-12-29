// Mark: leave one spot on solid ground, and jump back to it from anywhere. That uses it up.
import { LANDED } from "../rules/player.js";

export const mark = { id: "mark", family: "move", make };

function make(w) {
  const { state, M, cellAt, top, grounded, didUse } = w;

  function aim({ p, here, no }) {
    if (state.mark) return here("back", { cells: [cellAt(state.mark.x, state.mark.z)], at: { ...state.mark } });
    if (!grounded(p)) return no(p.swim ? "wet" : "air");
    return w.markable(cellAt(p.x, p.z)) ? here("mark") : no("soft");
  }
  function jumpBack(p) {
    const { x, z } = state.mark; state.mark = null;
    Object.assign(p, { x, z, push: null }, LANDED(), { ground: top(cellAt(x, z)), firm: { x, z } }); p.safe = Math.max(p.safe, M.powers.mark.safe);
  }

  return {
    aim,
    use(t) { const p = state.player; p.rooted = 0; if (t.does === "back") jumpBack(p); else state.mark = { x: p.x, z: p.z }; didUse(t.does); },
  };
}
