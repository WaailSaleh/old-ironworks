// Afterglow: whatever just touched you, or your sword, goes along with your blows for a few seconds.
import { GIVES } from "../terrain.js";

export const afterglow = { id: "afterglow", family: "charged", make };

function make(w) {
  const { state, level, gap2 } = w;

  const sourceInReach = () => Object.keys(GIVES).flatMap((k) => w.thingsInReach(k)).sort((a, b) => gap2(w.nearest(a), state.player) - gap2(w.nearest(b), state.player)), motorInReach = () => (state.player.glow?.element === "spark" ? w.thingsInReach("motor")[0] : undefined);
  function swingThrough(dir) { // the sword passes through a spark or a flame, or brings one to a motor
    const source = sourceInReach().find((c) => w.infront(w.nearest(c), dir, 0.3)), motor = motorInReach();
    if (source) w.takeIn(GIVES[source.kind]); else if (motor && w.infront(w.nearest(motor), dir, 0.3)) w.startMotor(motor);
  }
  const swingCharged = () => { const c = motorInReach() ?? (state.unlocked.includes("afterglow") && !state.player.glow ? sourceInReach()[0] : null); return c && w.nearest(c); }; // what a thumb would want to swing at

  return {
    swingThrough, swingCharged,
    aim({ p, dir, point, here, no }) {
      const source = state.swung > 0 ? null : sourceInReach().sort((a, b) => gap2(a, point) - gap2(b, point))[0], at = source && w.nearest(source), d = at && gap2(at, p);
      return source ? here("reach", { cells: [source], dir: d > 0.01 ? { x: (at.x - p.x) / d, z: (at.z - p.z) / d } : dir, at }) : no("other"); // the rest of it happens by itself
    },
    use(t) { w.items.sword.use(t.at); },
    pick({ p, tries }) { const list = sourceInReach().sort((a, b) => gap2(a, p) - gap2(b, p)); return list.find((c) => tries(c).ok) ?? list[0]; },
    things: () => level.cells.filter((c) => Object.keys(GIVES).includes(c.kind)).map((c) => w.thing(c, c.height, 1.5, 0.5)),
    tick: w.fadeGlow,
  };
}
