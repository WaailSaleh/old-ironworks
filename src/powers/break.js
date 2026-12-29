// Break: metal fails. It opens gates and takes armour off.
import { around } from "../cells.js";

export const breaking = { id: "break", family: "build", make };

function make(w) {
  const { level, cellAt, gap2 } = w;

  function openGate(cell) { cell.broken = true; for (const n of around(level, cell)) if (n.kind === "gate" && !n.broken) openGate(n); }

  return {
    aim({ foe, cell, along, here, no }) {
      const opens = foe && foe.d < 1.15 && w.kindOf(foe.e).opensTo(foe.e, "break"); if (opens === true) return here("strip", { cells: [cellAt(foe.e.x, foe.e.z)], foe: foe.e });
      const gate = along((c) => c.kind === "gate" && !c.broken);
      if (gate) return here("gate", { cells: [gate] });
      const lesson = along((c) => c.kind === "study" && !c.broken), worn = lesson && level.studies.find((s) => s.cell === lesson).layer.power === "break";
      if (worn) return here("crumble", { cells: [lesson] }); // the thing that taught you how it fails can fail too
      if (cell?.block) return here("lower", { cells: [cell] });
      return no(opens ? opens : lesson ? "object" : "other");
    },
    use(t) { if (t.does === "strip") w.kindOf(t.foe).uncover(t.foe); else if (t.does === "gate") openGate(t.cells[0]); else if (t.does === "crumble") t.cells[0].broken = true; else w.lower(t.cells[0]); },
    pick: ({ p, near, reach, goal, tries }) => (near?.armoured ? near : goal(["gate"]) ?? level.cells.filter((c) => !c.broken && (c.kind === "gate" || c.kind === "study") && reach(c)).sort((a, b) => gap2(a, p) - gap2(b, p)).find((c) => ["gate", "crumble"].includes(tries(c).does))), // the closest thing it would work on, whichever way you face
  };
}
