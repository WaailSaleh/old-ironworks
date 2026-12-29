// Shape: metal drawn out into a bridge.
import { bridgeRun } from "../routes.js";

export const shape = { id: "shape", family: "build", make };

function make(w) {
  const { level, M, gap2 } = w;

  const open = (c) => c.kind === "gap" && !c.bridge;
  return {
    aim({ along, here, no }) { const edge = along(open), run = edge && bridgeRun(level, edge, M.powers.shape.span); return run ? here("bridge", { cells: run }) : no("other"); },
    use(t) { for (const c of t.cells) c.bridge = true; },
    pick: ({ p, reach, goal, tries }) => goal(["bridge"]) ?? level.cells.filter((c) => open(c) && reach(c)).sort((a, b) => gap2(a, p) - gap2(b, p)).find((c) => tries(c).does === "bridge"), // the closest thing it would work on, whichever way you face
  };
}
