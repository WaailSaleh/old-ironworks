// The sword: it's in your hands from the start, uses no alchemy, and has a pause of its own.
import { clump } from "../cells.js";

export const sword = { id: "sword", make };

function make(w) {
  const { state, level, M, emit, gap2, hiding } = w;

  const foesInReach = (more = 0) => state.enemies.filter((e) => e.alive && gap2(e, state.player) <= M.sword.reach + w.stats.radius + more && w.levelWith(e.ground) && w.clearTo(e));
  function swing(point) {
    const p = state.player; if (state.hand !== "sword" || state.mode !== "play" || state.swung > 0 || p.lost || p.grab || p.dash || p.leap) return null;
    const dx = point.x - p.x, dz = point.z - p.z, d = Math.hypot(dx, dz), dir = d < 0.01 ? { ...p.look } : { x: dx / d, z: dz / d };
    const foes = foesInReach().filter((e) => w.infront(e, dir, 0.7)), hedge = w.thingsInReach("vine").find((c) => w.infront(w.nearest(c), dir, 0.3)), bars = !foes.length && !hedge && w.thingsInReach("gate").some((c) => w.infront(w.nearest(c), dir, 0.3));
    w.face(dir); p.cast = 0.28; state.swung = M.sword.cooldown; w.powers.afterglow.swingThrough(dir);
    emit("swing", { power: "sword", why: bars ? "gate" : null, element: p.glow?.element, x: p.x, z: p.z, dir });
    for (const e of foes) w.strike(e, M.sword.damage * (p.swim && !p.bubble ? M.sword.no_air : 1)); // holding your breath, you can't swing as hard
    if (hedge) { const all = clump(level, hedge).filter((c) => !c.broken); for (const c of all) c.broken = true; emit("cut", { cells: all.map((c) => c.i), x: hedge.x, z: hedge.z }); } // one swing brings the whole hedge down
    return { foes, hedge: hedge ?? null };
  }
  // For a thumb: swing at whoever is after you, then a hedge, then someone asleep, then straight ahead.
  function swingAim() {
    const p = state.player, up = (e) => !["sleep", "return"].includes(e.phase), foes = foesInReach(1).filter((e) => !hiding(e)).sort((a, b) => up(b) - up(a) || gap2(a, p) - gap2(b, p)), hedge = w.thingsInReach("vine")[0];
    const at = foes.find(up) ?? (hedge && w.nearest(hedge)) ?? w.powers.afterglow.swingCharged() ?? foes[0]; return at && gap2(at, p) > 0.01 ? { x: at.x, z: at.z } : { x: p.x + p.look.x, z: p.z + p.look.z };
  }

  return {
    has: () => true,
    use: swing,
    pick: swingAim,
    things: () => [...w.foeThings(), ...level.cells.filter((c) => c.kind === "vine" && !c.broken).map((c) => w.thing(c, c.height, c.wet ? level.water - c.height : 1.5, 0.5))],
  };
}
