// Root: hold an enemy where it is, or hold on yourself.

export const root = { id: "root", family: "move", make };

function make(w) {
  const { state, M, cellAt, grounded, didUse } = w;

  return {
    aim({ p, at, here, no }) {
      if (at) return here("root", { cells: [cellAt(at.x, at.z)], foe: at });
      if (!grounded(p)) return no(p.swim ? "wet" : "air");
      return here(p.rooted ? "loose" : "anchor");
    },
    use(t) {
      const p = state.player, spec = M.powers.root;
      if (t.does === "root") { w.stun(t.foe, spec.hold); t.foe.rooted = spec.hold; } else p.rooted = t.does === "anchor" ? spec.self : 0;
      didUse("root");
    },
    pick: ({ p, near }) => near ?? p,
    things: () => w.foeThings(),
  };
}
