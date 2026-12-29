// Lamp: a sealed light, for places too dark to walk in. It goes out by itself once the dark is behind you.

export const lamp = { id: "lamp", family: "move", make };

function make(w) {
  const { state, level, M, emit, gap2, didUse } = w;

  const darkWithin = (reach) => level.gloomy.some((c) => gap2(c, state.player) < reach);
  function aim({ here, no }) { return state.lit ? no("lit") : darkWithin(M.powers.lamp.near) ? here("lamp") : no("bright"); }
  function tendLamp(dt) {
    if (state.lit && !darkWithin(M.powers.lamp.near + 2)) { state.lit = false; emit("dimmed", { x: state.player.x, z: state.player.z }); }
    state.groped = Math.max(0, (state.groped ?? 0) - dt);
  }

  return { aim, use() { state.lit = true; didUse("lamp"); }, tick: tendLamp };
}
