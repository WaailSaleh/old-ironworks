// The pitcher, in a level with pitcher: { zone }. It stays put and throws embers at whoever is in its zone.
import { within } from "../cells.js";

export function makePitcher(w) {
  const { state, level, M, cellAt, top, feet, emit, gap2 } = w;

  // Track until the click. Once thrown, the ember cannot steer or hit twice.
  function pitch(e, dt) {
    const p = state.player, spec = M.pitcher, pace = w.stats === M.enemy ? spec : spec.light;
    e.t -= dt; e.flash = Math.max(0, e.flash - dt); e.rooted = Math.max(0, e.rooted - dt);
    if (e.phase === "flight") {
      if (e.t > 0) return;
      const hit = e.target;
      emit("impact", hit);
      for (const c of state.coals) if (!c.hot && w.near3(w.coalAt(c), hit, M.powers.burn.catch)) {
        c.glow = M.powers.burn.glow; emit("glow", w.coalAt(c));
      }
      if (gap2(p, hit) < spec.radius + M.player.radius && Math.abs(feet(p) - hit.y) <= spec.radius) w.hurt(e.dir, "heat");
      e.phase = "recover"; e.t = pace.recover; e.target = null;
      return;
    }
    if (["recover","stagger"].includes(e.phase) && e.t > 0) return;
    if (p.lost || !within(level.pitcher.zone.join(), p.x, p.z) || !w.clearTo(e)) {
      e.phase = "sleep"; e.target = null; return;
    }
    if (e.phase !== "track") {
      if (e.phase === "sleep") w.wake(e);
      e.phase = "track"; e.t = pace.track;
    }
    e.target = { x: p.x, z: p.z, y: top(cellAt(p.x,p.z)) };
    const d = gap2(p, e) || 1;
    e.dir = { x: (p.x - e.x) / d, z: (p.z - e.z) / d };
    if (e.t > 0) return;
    e.phase = "flight"; e.t = e.duration = pace.flight;
    emit("lock", e.target);
  }

  return { pitch };
}
