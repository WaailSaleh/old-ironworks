// Block: a step to climb on, or a spike under an enemy.
import { HALF_BLOCK } from "../routes.js";

export const block = { id: "block", family: "build", make };

function make(w) {
  const { state, level, M, T, cellAt, top, solid } = w;

  // Follow the walk from the player towards the pointer. If it meets a ledge too high to climb, the step belongs at its foot.
  function footOfLedge(dir, far) {
    const p = state.player; let last = cellAt(p.x, p.z);
    for (let s = 0.1; s <= far + 0.05; s += 0.1) {
      const c = cellAt(p.x + dir.x * s, p.z + dir.z * s);
      if (c === last) continue;
      if (solid(c)) return null;
      if (top(c) > top(last) + M.world.climb + 1e-6) return last;
      last = c;
    }
    return null;
  }

  return {
    aim({ dir, foe, far, cell, aimed, here, no }) {
      if (foe && foe.d < 0.85) return here("spike", { cells: [cellAt(foe.e.x, foe.e.z)], foe: foe.e });
      if (!cell || solid(cell) || cell.exit || cell.hazard) return no({ gap: "water", wall: "wall", study: "wall", gate: "gate" }[(solid(aimed) ? aimed : cell)?.kind] ?? "other");
      const at = cell.block ? cell : footOfLedge(dir, far) ?? cell;
      if (at.kind === "floor" && !at.block && at.height + HALF_BLOCK + T > at.roof) return no("wall"); // you'd be stuck between it and the roof
      return at.kind === "floor" ? here(at.block ? "lower" : "block", { cells: [at] }) : no("other");
    },
    use(t) {
      if (t.does === "spike") return w.strike(t.foe, M.powers.block.damage);
      if (t.does === "lower") return w.lower(t.cells[0]);
      t.cells[0].block = true; state.blocks.push(t.cells[0].i);
      if (state.blocks.length > M.powers.block.max_blocks) {
        const old = state.blocks.find((i) => !w.over(state.player, level.cells[i], M.player.radius));
        if (old !== undefined) w.lower(level.cells[old]);
      }
    },
    pick: ({ near, goal }) => (near && !near.armoured ? near : goal(["block"])),
  };
}
