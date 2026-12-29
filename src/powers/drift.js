// Drift: you fall slowly, and sink where you like.

export const drift = { id: "drift", family: "move", make };

function make(w) {
  const { state, M, didUse } = w;

  return {
    aim: ({ p, here, no }) => (p.air || p.swim ? here("drift") : no("ground")),
    use() { const p = state.player; p.rooted = 0; p.drift = M.powers.drift.time; didUse("drift"); },
  };
}
