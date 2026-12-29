// Dash: a burst of speed along the ground, right through an enemy.

export const dash = { id: "dash", family: "move", make };

function make(w) {
  const { state, M, grounded, didUse } = w;

  return {
    aim({ p, dir, here, no }) {
      if (!grounded(p)) return no(p.swim ? "wet" : "air"); // it pushes off from the ground
      return here("dash", { cells: w.pathAlong(p, dir, M.powers.dash.speed * M.powers.dash.time) });
    },
    use(t) { const p = state.player, spec = M.powers.dash; p.rooted = 0; p.dash = { ...t.dir, t: spec.time, hit: [] }; p.safe = Math.max(p.safe, spec.time + 0.1); didUse("dash"); },
  };
}
