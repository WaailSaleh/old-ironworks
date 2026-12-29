// Break: metal fails. It opens gates and takes armour off.
import { around } from "../cells.js";

export function makeBreak(w) {
  const { level } = w;

  function openGate(cell) { cell.broken = true; for (const n of around(level, cell)) if (n.kind === "gate" && !n.broken) openGate(n); }

  return { openGate };
}
