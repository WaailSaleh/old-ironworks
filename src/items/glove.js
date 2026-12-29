// The glove: it gathers from a patch, a little at a time.

export const glove = { id: "glove", make };

function make(w) {
  const { state, level, M, cellAt, gap2, grounded, didUse } = w;

  const has = () => level.glove && (!level.gloveAfter || state.seen.includes(level.gloveAfter));
  function patchAt(at) {
    const p = state.player;
    if (state.mode !== "play" || state.hand !== "glove" || !grounded(p) || p.lost || p.dash || p.leap) return null;
    const candidates = at ? [cellAt(at.x, at.z)] : level.deposits;
    const distance = (c) => gap2(w.nearest(c), p);
    return candidates.filter((c) => c?.patch && !c.block && (c.kind === "wall" || w.levelWith(c.height)) &&
      distance(c) <= M.gather.reach && w.clearTo(w.nearest(c), c)).sort((a, b) => distance(a) - distance(b))[0]?.patch ?? null;
  }
  function choices(patch) {
    return Object.entries(patch.stock).map(([id, stock]) => {
      const left = Math.floor(stock * M.gather.share) - (state.drawn[patch.id]?.[id] ?? 0);
      return { id, left, fits: Math.min(left, w.roomFor(id)) };
    });
  }
  function gather(patch, id) {
    if (!patch || !level.deposits.some((c) => c.patch === patch && patchAt(c) === patch)) return 0;
    const row = choices(patch).find((o) => o.id === id);
    if (!row?.fits) return 0;
    const n = w.collect(id, row.fits), drawn = state.drawn[patch.id] ??= {};
    drawn[id] = (drawn[id] ?? 0) + n;
    didUse("gather");
    return n;
  }
  function leavePatches() { state.drawn = {}; }

  return { has, use: patchAt, choices, gather, leavePatches };
}
