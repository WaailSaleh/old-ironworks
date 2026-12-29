// Conduct: a spark or some heat runs along metal, to whoever is standing on it and any motor it reaches.
import { circuit } from "../routes.js";

export const conduct = { id: "conduct", family: "charged", make };

function make(w) {
  const { state, level, M, cellAt, emit, gap2, grounded, didUse } = w;

  return {
    aim({ p, point, here, no }) {
      const spec = M.powers.conduct, rail = level.cells.filter((c) => c.metal && gap2(c, p) <= spec.reach && gap2(c, point) < 1.6 && w.canSee(c)).sort((a, b) => gap2(a, point) - gap2(b, point))[0]; if (!rail) return no("other");
      const wire = circuit(level, rail); if (!wire.gives) return no("dead"); if (wire.rails.includes(cellAt(p.x, p.z)) && grounded(p)) return no("on"); // you'd be the first to feel it
      return here("conduct", { cells: [rail, ...wire.motors.filter((m) => !m.broken)], wire });
    },
    use({ wire }) {
      state.live.push({ cells: wire.rails, element: wire.gives, t: M.powers.conduct.time, hit: [] }); emit("surge", { cells: wire.rails.map((c) => c.i), element: wire.gives, x: wire.from.x, z: wire.from.z });
      if (wire.gives === "spark") for (const m of wire.motors) w.startMotor(m); didUse("conduct");
    },
    pick({ p, tries }) { const list = level.cells.filter((c) => c.metal && gap2(c, p) <= M.powers.conduct.reach).sort((a, b) => gap2(a, p) - gap2(b, p)); return list.find((c) => tries(c).ok) ?? list[0]; }, // the closest it would work on
    things: () => level.cells.filter((c) => ["coil", "motor", "fire"].includes(c.kind)).map((c) => w.thing(c, c.height, 1.5, 0.5)),
    tick: w.runLive,
  };
}
