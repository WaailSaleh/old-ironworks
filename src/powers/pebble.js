// Pebble: thrown. It fizzles on dry ground and bursts in water. A pocket sets it off, even on dry stone.

export const pebble = { id: "pebble", family: "move", make };

function make(w) {
  const { state, level, M, cellAt, top, feet, solid, emit, gap2, hiding, didUse } = w;

  const pocketBy = (at) => state.pockets.find((k) => gap2(k, at) < 0.9 && Math.abs(k.y - (at.y ?? w.surface(cellAt(at.x, at.z))) - 0.7) < 1.3);
  function flightTo(point) { // it goes over water, and stops against anything solid or too high
    const p = state.player, P = M.powers.pebble, d = gap2(p, point) || 1e-6, far = Math.min(d, P.reach), at = { x: p.x, z: p.z };
    for (let s = 0; s <= far + 1e-6; s += 0.05) { const x = p.x + ((point.x - p.x) / d) * s, z = p.z + ((point.z - p.z) / d) * s, c = cellAt(x, z); if (!c || (c.kind !== "gap" && solid(c)) || top(c) > feet(p) + P.over) break; Object.assign(at, { x, z }); }
    return at;
  }
  function aim({ p, dir, d, here, no }) {
    if (p.swim) return no("wet");
    const point = { x: p.x + dir.x * d, z: p.z + dir.z * d }, at = flightTo(point), pocket = pocketBy(at), cell = cellAt(at.x, at.z);
    if (pocket) return here("toss", { cells: [cellAt(pocket.x, pocket.z)], at: { x: pocket.x, z: pocket.z } });
    return w.moist(cell) || (cell.kind === "floor" && !cell.block && state.unlocked.includes("bubble")) ? here("toss", { cells: [cell], at }) : { ...no("dry"), cells: [cell], at };
  }
  // For a thumb: a pocket, whoever is by the water, and a wall with water at its foot.
  function pebbleAim() {
    const p = state.player, P = M.powers.pebble, up = (e) => !["sleep", "return"].includes(e.phase), lands = (at) => { const to = flightTo(at); return gap2(to, at) < 0.3; };
    const wet = level.cells.filter((c) => w.moist(c) && gap2(c, p) <= P.reach && lands(c)), nearest = (o, most) => wet.filter((c) => gap2(c, o) < most).sort((a, b) => gap2(a, o) - gap2(b, o))[0];
    const pocket = state.pockets.find((k) => gap2(k, p) <= P.reach && lands(k)), foes = state.enemies.filter((e) => e.alive && !hiding(e)).sort((a, b) => up(b) - up(a) || gap2(a, p) - gap2(b, p));
    const by = foes.map((e) => (w.moist(cellAt(e.x, e.z)) && gap2(e, p) <= P.reach && lands(e) ? e : nearest(e, P.blast - 0.5))).find(Boolean), wall = level.cells.filter((c) => c.kind === "brittle" && !c.broken).map((c) => nearest(c, 1.1)).find(Boolean);
    const at = pocket ?? by ?? wall ?? { x: p.x + p.look.x * 2, z: p.z + p.look.z * 2 }; return { x: at.x, z: at.z };
  }
  function toss(to) { const p = state.player, cell = cellAt(to.x, to.z); state.pebbles.push({ from: { x: p.x, z: p.z, y: feet(p) + 1 }, to: { ...to, y: w.surface(cell) }, t: 0, time: 0.16 + gap2(p, to) * 0.05 }); }
  function movePebbles(dt) {
    for (const b of [...state.pebbles]) if ((b.t += dt) >= b.time) { state.pebbles.splice(state.pebbles.indexOf(b), 1); landPebble(b.to); }
    const at = state.loose;
    if (at && (pair(at) || (at.left -= dt) <= 0)) state.loose = null;
  }
  function pair(at) {
    const k = pocketBy(at);
    if (!k) return false;
    state.pockets.splice(state.pockets.indexOf(k), 1);
    didUse("paired"); emit("paired", at); w.splosh(at.x, at.z, at.y);
    return true;
  }
  function landPebble(at) {
    if (pair(at)) return;
    const cell = cellAt(at.x, at.z);
    if (w.moist(cell)) w.splosh(at.x, at.z, w.surface(cell));
    else {
      if (cell.kind === "floor") state.loose = { ...at, left: M.powers.pebble.rest };
      emit("dud", { x: at.x, z: at.z });
    }
  }

  return {
    aim,
    use(t) { toss(t.at); didUse("pebble"); },
    miss(t) { if (t.at) toss(t.at); }, // it still leaves your hand
    pick: pebbleAim,
    things: () => [...w.foeThings(), ...level.cells.filter((c) => c.kind === "brittle" && !c.broken).map((c) => w.thing(c, c.height, 1.5, 0.5))],
    tick: movePebbles,
  };
}
