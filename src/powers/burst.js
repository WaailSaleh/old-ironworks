// Burst: a leap at someone, or straight up.

export const burst = { id: "burst", family: "move", make };

function make(w) {
  const { state, level, M, J, T, cellAt, top, feet, solid, gap2, hole, grounded, unlit, didUse } = w;

  // Somewhere beside them that you can land, with nothing solid on the way. arc: how high you go, which a ceiling can cut short.
  function landingBy(e) {
    const p = state.player, clearSky = (c) => !c.low && !unlit(c), d = gap2(e, p), k = Math.max(0, d - 0.75) / (d || 1), to = { x: p.x + (e.x - p.x) * k, z: p.z + (e.z - p.z) * k }, cell = cellAt(to.x, to.z), r = M.player.radius, high = Math.max(feet(p), top(cell)), full = M.powers.burst.arc, arc = Math.min(full, (level.ceiling ?? Infinity) - T - high), peak = high + arc * 0.6;
    if (hole(cell) || !clearSky(cellAt(p.x, p.z)) || !w.touching(to.x, to.z, r).every((c) => !c || clearSky(c)) || !w.touching(to.x, to.z, r).every((c) => !solid(c) && top(c) <= top(cell) + M.world.climb)) return null;
    for (let s = 0; s < d * k; s += 0.1) { const c = cellAt(p.x + ((e.x - p.x) / d) * s, p.z + ((e.z - p.z) / d) * s); if (!clearSky(c) || (c.kind !== "gap" && (solid(c) || top(c) > peak))) return null; }
    return { ...to, y: top(cell), arc, hits: arc < full };
  }

  return {
    aim({ p, at, own, here, no }) {
      if (!grounded(p)) return no(p.swim ? "wet" : "air"); // it pushes off from the ground
      if (own.low) return no("roof"); const land = at && landingBy(at); if (p.hearts <= 1 && (land ? land.hits : own.roof - T - feet(p) < M.powers.burst.height)) return no("last"); return land ? here("pounce", { cells: [cellAt(land.x, land.z)], foe: at, land }) : here("burst");
    },
    use(t) {
      const p = state.player, spec = M.powers.burst, clearFor = (s) => { p.safe = Math.max(p.safe, s); }; p.rooted = 0;
      if (t.does === "pounce") { p.leap = { from: { x: p.x, z: p.z, y: feet(p) }, to: t.land, t: 0, time: 0.25 + gap2(p, t.land) * 0.07 }; clearFor(p.leap.time + 0.25); }
      else {
        Object.assign(p, { air: true, leaping: true, boost: "burst", vy: Math.sqrt(2 * J.rise_gravity * spec.height), away: Infinity }); clearFor(0.4);
        for (const e of state.enemies) if (e.alive && gap2(e, p) < spec.shock) w.stun(e, spec.stun);
      }
      didUse("burst");
    },
    pick: ({ p, near }) => near ?? p,
    things: () => w.foeThings(),
  };
}
