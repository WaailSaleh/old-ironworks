// Stream: a rush of water that carries you along.

export const stream = { id: "stream", family: "move", make };

function make(w) {
  const { state, M, didUse } = w;

  return {
    aim: ({ p, dir, here, no }) => (p.swim ? here("stream", { cells: w.pathAlong(p, dir, M.powers.stream.speed * M.powers.stream.time) }) : no("dry")),
    use(t) { const p = state.player; p.rooted = 0; p.dash = { ...t.dir, up: p.holding, wet: true, t: M.powers.stream.time }; didUse("stream"); },
  };
}
