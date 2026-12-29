// Block: a step to climb on, or a spike under an enemy.

export function makeBlock(w) {
  const { state, M, cellAt, top, solid } = w;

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

  return { footOfLedge };
}
