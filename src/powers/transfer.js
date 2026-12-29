// Transfer: moving heat. Pick something hot, then something colder. Both change at once, and until you pick the second nothing has moved.
import { clump } from "../cells.js";

export const transfer = { id: "transfer", family: "move", make };

function make(w) {
  const { state, level, M, cellAt, emit, gap2, unlit, hiding, didUse } = w;

  // How hot is it? From 0, frozen, to 4, on fire. null: nothing you could move heat into or out of.
  const tanked = (e) => !e.burst && level.tanks.some(([c, r]) => cellAt(e.home.x, e.home.z) === level.cells[r * level.cols + c]);
  function heatOf({ foe, cell: c }) {
    if (foe) return tanked(foe) ? 0 : w.alight(foe) ? (foe.chill > 0 ? 1 : 2) : 1;
    return c.kind === "fire" ? (c.chill > 0 ? 1 : 4) : c.broken ? null : c.kind === "scald" ? 3 : c.kind === "frozen" ? 0 : w.moist(c) ? 1 : null;
  }
  const HOT = 2, sameEnd = (a, b) => (a.foe ? a.foe === b.foe : !b.foe && (a.cell === b.cell || (["scald", "frozen"].includes(a.cell.kind) && clump(level, a.cell).includes(b.cell))));
  const ends = (foes = state.enemies.filter((e) => e.alive && !hiding(e))) => [...foes.map((foe) => ({ foe, x: foe.x, z: foe.z })), ...level.cells.filter((c) => !unlit(c) && heatOf({ cell: c }) !== null).map((cell) => ({ cell, x: cell.x, z: cell.z }))].filter((o) => gap2(o, state.player) <= M.powers.transfer.reach);
  function endAt(point) { const by = (o) => gap2(o, point) - (o.foe ? 0.5 : 0); return ends().filter((o) => gap2(o, point) < (o.foe ? 1.15 : 0.75)).sort((a, b) => by(a) - by(b))[0]; } // an enemy comes before the water it stands in
  function aim({ p, dir, d, here, no }) {
    const point = { x: p.x + dir.x * d, z: p.z + dir.z * d }, from = state.link, to = endAt(point), does = (what) => here(what, { cells: [cellAt(to.x, to.z)], at: { x: to.x, z: to.z }, end: to });
    if (!from) return to && heatOf(to) >= HOT ? does("pull") : no("hot");
    if (to && sameEnd(from, to)) return does("letgo");
    if (to && heatOf(to) < heatOf(from)) return does("push");
    return to && heatOf(to) >= HOT ? does("pull") : no("colder");
  }
  // For a thumb: first a hot gate, or the closest thing that's hot. Then whoever is after you, a frozen door, anyone else, or water.
  function transferAim({ foes }) {
    const p = state.player, from = state.link, near = ends(foes).sort((a, b) => gap2(a, p) - gap2(b, p)), up = (o) => o.foe && !["sleep", "return"].includes(o.foe.phase), kind = (k) => (o) => o.cell?.kind === k;
    const colder = from ? near.filter((o) => !sameEnd(from, o) && heatOf(o) < heatOf(from)) : [], hot = near.filter((o) => heatOf(o) >= HOT);
    const at = from ? colder.find(up) ?? colder.find(kind("frozen")) ?? colder.find((o) => o.foe) ?? colder[0] : hot.find(kind("scald")) ?? hot[0]; return at ? { x: at.x, z: at.z } : { x: p.x + p.look.x * 1.4, z: p.z + p.look.z * 1.4 };
  }
  function moveHeat(t) {
    if (t.does === "letgo") { state.link = null; return; }
    if (t.does === "pull") { state.link = { ...t.end, t: M.powers.transfer.hold }; return; }
    const from = state.link, to = t.end; state.link = null; didUse("push"); emit("flow", { from: { x: from.x, z: from.z }, to: { x: to.x, z: to.z } }); cool(from); warm(to);
  }
  const openAll = (cell, said) => { const all = clump(level, cell); for (const c of all) c.broken = true; emit(said, { cells: all.map((c) => c.i), x: cell.x, z: cell.z }); };
  function cool({ foe, cell }) { // where the heat came from
    const X = M.powers.transfer;
    if (foe) { foe.chill = X.chill; w.stun(foe, X.stun); emit("chilled", { x: foe.x, z: foe.z }); } else if (cell.kind === "scald") openAll(cell, "cooled"); else { cell.chill = X.dim; emit("chilled", { x: cell.x, z: cell.z }); }
  }
  function warm({ foe, cell }) { // where it went
    const X = M.powers.transfer;
    if (foe) {
      const tank = tanked(foe); foe.chill = 0; if (tank) { foe.burst = true; emit("tankburst", { x: foe.x, z: foe.z }); }
      w.strike(foe, tank ? X.tank : X.damage, tank); if (foe.alive) w.stun(foe, X.stun); // a tank does its own damage, but the heat you push in is your own blow
    } else if (cell.kind === "frozen") openAll(cell, "thawed"); else if (cell.kind === "fire") { cell.chill = 0; emit("relit", { x: cell.x, z: cell.z }); } else emit("steam", { x: cell.x, z: cell.z });
  }
  function tendHeat(dt) {
    for (const c of level.cells) if (c.chill > 0 && (c.chill = Math.max(0, c.chill - dt)) === 0) emit("relit", { x: c.x, z: c.z }); // a fire always catches again, so nothing that needs it is lost
    for (const e of state.enemies) if (e.chill > 0) e.chill = Math.max(0, e.chill - dt);
    const from = state.link; if (!from) return; if (from.foe) Object.assign(from, { x: from.foe.x, z: from.foe.z });
    if ((from.t -= dt) <= 0 || (from.foe && !from.foe.alive) || !(heatOf(from) >= HOT)) { state.link = null; emit("lapsed", { power: "transfer", x: from.x, z: from.z }); }
  }

  return {
    aim, tanked,
    use(t) { moveHeat(t); didUse("transfer"); },
    pick: transferAim,
    things() { // only what this pick could be, so a door in front of a fire doesn't catch a click meant for the fire
      const from = state.link, suits = (o) => (from ? !sameEnd(from, o) && heatOf(o) < heatOf(from) : heatOf(o) >= HOT);
      return [...w.foeThings((e) => suits({ foe: e })), ...level.cells.filter((c) => ["fire", "scald", "frozen"].includes(c.kind) && !c.broken && suits({ cell: c })).map((c) => w.thing(c, c.height, 1.5, 0.5))];
    },
    tick: tendHeat,
  };
}
