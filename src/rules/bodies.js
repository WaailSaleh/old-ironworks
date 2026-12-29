// Anything with a body, which is you and the enemies: what it bumps into, how it slides past, and which way it can go.
import { around } from "../cells.js";
import { HIDES, STOPS } from "../terrain.js";

export function makeBodies(w) {
  const { state, level, M, T, cellAt, top, feet, solid, gap2, hole, unlit } = w;

  // Bodies can step up by their climb. Enemies won't step off a ledge either, so they stay on their own floor.
  const inWay = (body, cell, climb, drop) => solid(cell) || (body === state.player && unlit(cell)) || (body === state.player && Math.max(feet(body), top(cell)) + T > cell.roof + 1e-6) || (body !== state.player && hole(cell)) || top(cell) > feet(body) + climb + 1e-6 || top(cell) < feet(body) - drop;
  function settle(body) { // after any move: what's underfoot now? Step down a little, but fall off anything higher.
    const y = feet(body); body.ground = top(cellAt(body.x, body.z));
    if (body !== state.player) return;
    const above = y - body.ground;
    if (!body.air && above > M.world.climb + 1e-6) Object.assign(body, { air: true, away: 0, vy: 0 });
    body.lift = body.air ? Math.max(0, above) : 0;
  }
  function touching(x, z, radius) {
    const list = [], reach = radius - 1e-4; // standing exactly against a wall isn't touching it
    for (let r = Math.floor(z - reach); r <= Math.floor(z + reach); r++) for (let c = Math.floor(x - reach); c <= Math.floor(x + reach); c++) list.push(cellAt(c + 0.5, r + 0.5));
    return list;
  }
  // A body already overlapping something, like the edge it just stepped down from, can move any way that doesn't press it in deeper.
  const depth = (x, z, cell, radius) => 0.5 + radius - Math.max(Math.abs(x - cell.x), Math.abs(z - cell.z));
  const fits = (body, x, z, radius, climb, drop) => touching(x, z, radius).every((cell) => !inWay(body, cell, climb, drop) || (cell && depth(body.x, body.z, cell, radius) > 1e-4 && depth(x, z, cell, radius) <= depth(body.x, body.z, cell, radius) + 1e-9));
  function clear(body, radius, climb, drop, most) { // and it slides clear by itself
    for (const cell of touching(body.x, body.z, radius)) {
      if (!cell || !inWay(body, cell, climb, drop)) continue;
      const dx = body.x - cell.x, dz = body.z - cell.z, ox = 0.5 + radius - Math.abs(dx), oz = 0.5 + radius - Math.abs(dz);
      if (ox < 1e-4 || oz < 1e-4) continue;
      const x = ox <= oz ? body.x + Math.sign(dx) * Math.min(ox, most) : body.x, z = ox <= oz ? body.z : body.z + Math.sign(dz) * Math.min(oz, most);
      if (fits(body, x, z, radius, climb, drop)) { body.x = x; body.z = z; settle(body); }
    }
  }
  function slide(body, dx, dz, radius, climb = M.world.climb, drop = Infinity) {
    const x = body.x, z = body.z;
    if (dx && fits(body, body.x + dx, body.z, radius, climb, drop)) body.x += dx;
    if (dz && fits(body, body.x, body.z + dz, radius, climb, drop)) body.z += dz;
    settle(body);
    return Math.hypot(body.x - x - dx, body.z - z - dz) < 1e-6; // false when something was in the way
  }
  const over = (body, cell, radius) => Math.abs(body.x - cell.x) < 0.5 + radius && Math.abs(body.z - cell.z) < 0.5 + radius;
  // Walking straight at the edge of an opening slips you into it instead of catching on the corner.
  function roundCorner(body, dx, dz, radius, climb) {
    for (const off of [0.08, 0.16, 0.24, 0.32]) for (const s of [1, -1]) {
      const x = body.x + (dx ? 0 : s * off), z = body.z + (dx ? s * off : 0), open = (to) => fits(body, to.x, to.z, radius, climb, Infinity);
      if (!open({ x, z }) || !open({ x: x + dx * 3, z: z + dz * 3 })) continue;
      const by = Math.min(off, Math.hypot(dx, dz)) * s; return slide(body, dx ? 0 : by, dx ? by : 0, radius, climb);
    }
  }

  function nextCell(e, to) { // breadth-first from the target outwards, so the answer is the next cell to walk to
    const goal = cellAt(to.x, to.z), from = cellAt(e.x, e.z), came = new Map([[goal.i, null]]), todo = [goal];
    for (const cell of todo) {
      if (cell === from) return came.get(cell.i) ?? goal;
      for (const n of around(level, cell)) if (!came.has(n.i) && !solid(n) && !hole(n) && Math.abs(top(cell) - top(n)) <= w.stats.climb + 1e-6) { came.set(n.i, cell); todo.push(n); }
    }
    return null;
  }

  const canSee = (cell) => { const p = state.player, d = gap2(cell, p); for (let s = 0.1; s < d; s += 0.1) { const c = cellAt(p.x + ((cell.x - p.x) / d) * s, p.z + ((cell.z - p.z) / d) * s); if (!c || HIDES.has(c.kind) && !c.broken) return false; } return true; };

  const clearTo = (to, but) => { const p = state.player, d = gap2(p, to); for (let s = 0.1; s < d; s += 0.1) { const c = cellAt(p.x + ((to.x - p.x) / d) * s, p.z + ((to.z - p.z) / d) * s); if (!c || (c !== but && ((STOPS.has(c.kind) && !c.broken) || top(c) - feet(p) > M.sword.height))) return false; } return true; };

  function markable(c) { return !!c && !c.hazard && !c.block && (c.kind === "floor" || (c.broken && !c.wet)); } // solid ground: no bridges, blocks, water or anything that moves
  const pathAlong = (p, dir, length) => { const cells = []; for (let s = 0; s <= length; s += 0.1) { const c = cellAt(p.x + dir.x * s, p.z + dir.z * s); if (solid(c)) break; if (!cells.includes(c)) cells.push(c); } return cells.slice(1, 5); }; // the few cells you'd go over

  // ----- within arm's reach -----

  const nearest = (c) => { const p = state.player; return { x: Math.min(c.x + 0.5, Math.max(c.x - 0.5, p.x)), z: Math.min(c.z + 0.5, Math.max(c.z - 0.5, p.z)) }; }; // the closest point of a cell
  const besideWeeds = (c) => c.wet && state.player.swim; // weeds under water reach all the way up
  const levelWith = (y) => Math.abs(y - feet(state.player)) < M.sword.height;
  const thingsInReach = (kind) => level.cells.filter((c) => c.kind === kind && !c.broken && gap2(nearest(c), state.player) <= M.sword.reach - 0.4 && (besideWeeds(c) || levelWith(c.height)) && clearTo(nearest(c), c)).sort((a, b) => gap2(nearest(a), state.player) - gap2(nearest(b), state.player));
  const infront = (at, dir, close) => { const p = state.player, d = gap2(at, p); return d < close || ((at.x - p.x) * dir.x + (at.z - p.z) * dir.z) / d > 0.42; };

  return { inWay, settle, touching, clear, slide, over, roundCorner, nextCell, canSee, clearTo, markable, pathAlong, nearest, levelWith, thingsInReach, infront };
}
