// Burst: a leap at someone, or straight up.

export function makeBurst(w) {
  const { state, level, M, T, cellAt, top, feet, solid, gap2, hole, unlit } = w;

  // Somewhere beside them that you can land, with nothing solid on the way. arc: how high you go, which a ceiling can cut short.
  function landingBy(e) {
    const p = state.player, clearSky = (c) => !c.low && !unlit(c), d = gap2(e, p), k = Math.max(0, d - 0.75) / (d || 1), to = { x: p.x + (e.x - p.x) * k, z: p.z + (e.z - p.z) * k }, cell = cellAt(to.x, to.z), r = M.player.radius, high = Math.max(feet(p), top(cell)), full = M.powers.burst.arc, arc = Math.min(full, (level.ceiling ?? Infinity) - T - high), peak = high + arc * 0.6;
    if (hole(cell) || !clearSky(cellAt(p.x, p.z)) || !w.touching(to.x, to.z, r).every((c) => !c || clearSky(c)) || !w.touching(to.x, to.z, r).every((c) => !solid(c) && top(c) <= top(cell) + M.world.climb)) return null;
    for (let s = 0; s < d * k; s += 0.1) { const c = cellAt(p.x + ((e.x - p.x) / d) * s, p.z + ((e.z - p.z) / d) * s); if (!clearSky(c) || (c.kind !== "gap" && (solid(c) || top(c) > peak))) return null; }
    return { ...to, y: top(cell), arc, hits: arc < full };
  }

  return { landingBy };
}
