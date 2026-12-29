// Burn: a heap of charcoal. In plain air a flame only makes it glow. A pocket going up beside it makes it blaze, and that burns charred timber.
import { clump } from "../cells.js";
import { lobs, EASY } from "../routes.js";

export const burn = { id: "burn", family: "move", make };

function make(w) {
  const { state, level, M, cellAt, top, feet, solid, emit, gap2, didUse } = w;

  function aim({ p, dir, d, at, here, no }) {
    const S = M.powers.burn, to = at ?? { x: p.x + dir.x * Math.min(d, S.reach), z: p.z + dir.z * Math.min(d, S.reach) }, long = gap2(p, to) || 1e-6, spot = { x: p.x, z: p.z };
    for (let s = 0; s <= long; s += 0.05) { const x = p.x + ((to.x - p.x) / long) * s, z = p.z + ((to.z - p.z) / long) * s, c = cellAt(x, z); if (solid(c) || top(c) > feet(p) + M.powers.pocket.over) break; Object.assign(spot, { x, z }); }
    const cell = cellAt(spot.x, spot.z); if (cell.wet) return no("wet");
    return cell.kind === "pit" || cell.hazard || cell.kind === "gap" ? no("soft") : here("burn", { cells: [cell], at: spot });
  }
  function layCoal({ x, z }) { state.coals.push({ x, z, t: M.powers.burn.time, glow: 0, hot: 0, beat: 0 }); if (state.coals.length > M.powers.burn.most) emit("ash", w.coalAt(state.coals.shift())); }
  function tendCoals(dt) {
    const S = M.powers.burn, p = state.player, back = { x: 0, z: 0 };
    if (state.coals.length) { const lit = [...w.flames(), ...state.coals.filter((k) => k.hot > 0).map(w.coalAt)]; for (const k of state.coals) { const was = k.glow > 0; k.glow = lit.some((f) => w.near3(f, w.coalAt(k), S.catch)) ? S.glow : Math.max(0, k.glow - dt); if (!was && k.glow > 0 && !k.hot) emit("glow", w.coalAt(k)); } }
    for (const k of [...state.coals]) {
      const at = w.coalAt(k); if (!k.hot) { if ((k.t -= dt) <= 0) { state.coals.splice(state.coals.indexOf(k), 1); emit("ash", at); } continue; }
      for (const c of level.cells) if (c.kind === "timber" && !c.broken && c.char === undefined && w.beside(k, c) < S.scorch && Math.abs(c.height + 0.7 - at.y) < 1.3) { const all = clump(level, c); for (const n of all) n.char ??= S.char + S.spread * gap2(n, c); emit("char", { cells: all.map((o) => o.i), x: c.x, z: c.z }); }
      if ((k.beat -= dt) <= 0) { k.beat = S.beat; for (const e of state.enemies) if (e.alive && !e.armoured && w.near3({ ...e, y: e.ground + 0.7 }, at, S.range)) w.strike(e, S.damage, true); }
      if (w.near3({ ...p, y: feet(p) + 0.7 }, at, S.keep_off)) { const d = gap2(p, k); if (d < 0.05) { back.x -= p.look.x; back.z -= p.look.z; } else { back.x += (p.x - k.x) / d; back.z += (p.z - k.z) / d; } }
      if ((k.hot = Math.max(0, k.hot - dt)) === 0) { state.coals.splice(state.coals.indexOf(k), 1); emit("ash", at); }
    }
    const n = Math.hypot(back.x, back.z); // too hot to stand by. It never hurts you, and moves you a little slower than you walk, however many there are: you can always walk, jump or use a power to get out
    if (n > 1e-3 && !p.push && !p.rooted && !p.lost && !p.grab && !p.leap && !p.dash && state.mode === "play") w.slide(p, (back.x / n) * S.back * w.pace(p) * dt, (back.z / n) * S.back * w.pace(p) * dt, M.player.radius, w.climbNow(p));
    for (const c of level.cells) if (c.char !== undefined && !c.broken && (c.char -= dt) <= 0) { c.broken = true; emit("burned", { cells: [c.i], x: c.x, z: c.z }); }
  }

  // The best place for charcoal by hand: at an enemy that's after you, or beside the timber it could burn.
  function coalSpot(near) {
    const p = state.player; if (near && !["sleep", "return"].includes(near.phase)) return near;
    return level.cells.filter((c) => w.markable(c) && gap2(c, p) <= M.powers.burn.reach && level.cells.some((o) => o.kind === "timber" && !o.broken && o.char === undefined && w.beside(c, o) < 0.6) && lobs({ ...p, height: feet(p) }, c, level, M.powers.burn.reach / EASY, M.powers.pocket.over) && !state.coals.some((k) => gap2(k, c) < 0.6)).sort((a, b) => gap2(a, p) - gap2(b, p))[0];
  }

  return {
    aim,
    use(t) { state.player.rooted = 0; layCoal(t.at); didUse("burn"); },
    pick: ({ near }) => coalSpot(near),
    things: () => w.foeThings(),
    tick: tendCoals,
  };
}
