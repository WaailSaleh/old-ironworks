// Bubble: air. Under water you breathe it. Anywhere else it hangs as a pocket, which bursts on a flame, smothers a plant, or gives a swimmer a breath.
import { clump } from "../cells.js";

export const bubble = { id: "bubble", family: "move", make };

function make(w) {
  const { state, level, M, cellAt, top, feet, solid, emit, gap2, didUse } = w;

  function pocketSpot() { // for a thumb: the puddle you're looking at
    const p = state.player, ahead = { x: p.x + p.look.x * 3, z: p.z + p.look.z * 3 }, c = state.unlocked.includes("pebble") && level.cells.filter((o) => o.puddle && !o.block && gap2(o, p) <= M.powers.bubble.reach && gap2(o, ahead) < 2).sort((a, b) => gap2(a, ahead) - gap2(b, ahead))[0]; return c ? { x: c.x, z: c.z } : null;
  }

  function makePocket({ x, z }) {
    const p = state.player, cell = cellAt(x, z), wet = cell.wet, y = wet ? Math.min(level.water, Math.max(cell.height + 0.5, feet(p) + 0.5)) : (cell.kind === "pit" ? cell.height : top(cell)) + 0.7;
    state.pockets.push({ x, z, y, wet, age: 0, t: M.powers.pocket.time, lit: Infinity }); if (state.pockets.length > M.powers.pocket.most) fade(state.pockets.shift());
    state.cool = M.powers.pocket.cooldown;
  }
  const fade = (k) => emit("fade", { x: k.x, z: k.z, y: k.y });
  function movePockets(dt) {
    const S = M.powers.pocket, p = state.player;
    for (const k of [...state.pockets]) {
      if (!state.pockets.includes(k)) continue;
      k.age += dt; k.t -= dt; k.lit -= dt; if (k.wet) k.y = Math.min(level.water, k.y + S.rise * dt);
      if (k.age < S.set) continue;
      if (k.lit <= 0 || [...w.flames(), ...state.coals.map(w.coalAt)].some((f) => w.near3(f, k, S.touch))) { w.flare(k); continue; }
      if (k.wet && p.swim && !p.bubble && !p.lost && w.near3({ ...p, y: feet(p) + 0.5 }, k, 0.8)) { state.pockets.splice(state.pockets.indexOf(k), 1); p.bubble = M.powers.bubble.time; p.breath = 1; didUse("bubble"); emit("bubble", { x: p.x, z: p.z }); continue; }
      for (const c of level.cells) if (c.kind === "vine" && !c.broken && c.wilt === undefined && w.beside(k, c) < 0.35 && Math.abs(c.height + 0.7 - k.y) < 1.3) { for (const n of clump(level, c)) n.wilt ??= S.wilt + S.spread * gap2(n, c); k.t = Math.max(k.t, S.wilt); emit("wilt", { cells: [c.i], x: c.x, z: c.z }); }
      if (k.t <= 0) { state.pockets.splice(state.pockets.indexOf(k), 1); fade(k); }
    }
    for (const c of level.cells) if (c.wilt !== undefined && !c.broken && (c.wilt -= dt) <= 0) { // the rest of the plant goes too, a little later the further off it is
      c.broken = true; emit("withered", { cells: [c.i], x: c.x, z: c.z });
    }
  }

  return {
    aim({ p, dir, d, at, own, here }) {
      if (p.swim && d < M.powers.bubble.self) return here("bubble");
      const to = at ? { x: at.x, z: at.z } : { x: p.x + dir.x * Math.min(d, M.powers.bubble.reach), z: p.z + dir.z * Math.min(d, M.powers.bubble.reach) }, long = gap2(p, to) || 1e-6, spot = { x: p.x, z: p.z }; let last = own;
      for (let s = 0; s <= long; s += 0.05) { const x = p.x + ((to.x - p.x) / long) * s, z = p.z + ((to.z - p.z) / long) * s; last = cellAt(x, z); if (solid(last) || (last !== own && top(last) > feet(p) + M.powers.pocket.over)) break; Object.assign(spot, { x, z }); } // it stops against whatever is in the way
      return here("pocket", { cells: [!last || last.kind === "wall" || !solid(last) ? cellAt(spot.x, spot.z) : last ?? own], at: spot });
    },
    use(t) {
      const p = state.player; p.rooted = 0;
      if (t.does === "bubble") { p.bubble = M.powers.bubble.time; p.breath = 1; } else makePocket(t.at);
      didUse(t.does);
    },
    pick({ p, near }) { // in water, yourself. Otherwise a flame with something to blow up, a plant, or an enemy that's alight
      const awake = near && w.burning(near) && !["sleep", "return"].includes(near.phase) ? near : null; // whoever is after you comes first
      const fuel = state.coals.filter(k => !k.hot && gap2(k, p) <= M.powers.bubble.reach)
        .sort((a, b) => gap2(a, p) - gap2(b, p))[0];
      const fresh = state.loose && gap2(p, state.loose) <= M.powers.bubble.reach ? state.loose : null;
      const use = p.swim ? null : fresh ?? fuel ?? awake ?? [...(near && w.burning(near) ? [near] : []), ...[...level.cells.filter((c) => (c.kind === "vine" && !c.broken && c.wilt === undefined) || (c.kind === "fire" && level.cells.some((o) => o.kind === "crack" && !o.broken && gap2(o, c) < 1.5)))].filter((c) => gap2(c, p) <= M.powers.bubble.reach + 0.3)].sort((a, b) => gap2(a, p) - gap2(b, p))[0];
      return p.swim ? p : use ?? pocketSpot() ?? { x: p.x + p.look.x * 2, z: p.z + p.look.z * 2 };
    },
    things: () => [...w.foeThings(), ...(state.player.swim ? [w.thing(state.player, feet(state.player), 1.2, 0.5)] : []), ...level.cells.filter((c) => c.kind === "fire" || (["vine", "crack"].includes(c.kind) && !c.broken)).map((c) => w.thing(c, c.height, 1.5, 0.5))],
    tick: movePockets,
  };
}
