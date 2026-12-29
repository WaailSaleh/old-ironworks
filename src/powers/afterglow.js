// Afterglow: whatever just touched you, or your sword, goes along with your blows for a few seconds.
import { GIVES } from "../terrain.js";

export function makeAfterglow(w) {
  const { state, gap2 } = w;

  const sourceInReach = () => Object.keys(GIVES).flatMap((k) => w.thingsInReach(k)).sort((a, b) => gap2(w.nearest(a), state.player) - gap2(w.nearest(b), state.player)), motorInReach = () => (state.player.glow?.element === "spark" ? w.thingsInReach("motor")[0] : undefined);
  function swingThrough(dir) { // the sword passes through a spark or a flame, or brings one to a motor
    const source = sourceInReach().find((c) => w.infront(w.nearest(c), dir, 0.3)), motor = motorInReach();
    if (source) w.takeIn(GIVES[source.kind]); else if (motor && w.infront(w.nearest(motor), dir, 0.3)) w.startMotor(motor);
  }
  const swingCharged = () => { const c = motorInReach() ?? (state.unlocked.includes("afterglow") && !state.player.glow ? sourceInReach()[0] : null); return c && w.nearest(c); }; // what a thumb would want to swing at

  return { sourceInReach, swingThrough, swingCharged };
}
