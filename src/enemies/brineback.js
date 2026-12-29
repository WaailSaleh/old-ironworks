// Brineback sprays one marked lane, then follows you across the wet floor and opens its valve.
const inside = ([left, top, right, bottom], p) => p.x >= left && p.x < right + 1 && p.z >= top && p.z < bottom + 1;

export const brineback = {
  id: "brineback",
  places: { zone: "area" },
  check(level, { zone }) {
    if (!Array.isArray(zone) || zone.length !== 4 || !zone.every(Number.isInteger) ||
        zone[0] < 0 || zone[1] < 0 || zone[2] >= level.cols || zone[3] >= level.rows ||
        level.enemies.length !== 1 || !inside(zone, level.enemies[0]) || level.armour || level.cover || level.fire)
      throw new Error("a spray floor needs one bare enemy inside its zone");
  },
  make,
};

// The fan is a polygon, starting at the nozzle. The drawing, the wet tiles and the hit all use this outline.
// A body can brush an edge even when its centre is outside.
function touches(fan, p, radius = 0) {
  let inFan = false;
  for (let a = fan.at(-1), i = 0; i < fan.length; i++) {
    const b = fan[i], dx = b.x - a.x, dz = b.z - a.z, x = p.x - a.x, z = p.z - a.z;
    if ((a.z > p.z) !== (b.z > p.z) && x < dx * z / dz) inFan = !inFan;
    const t = Math.max(0, Math.min(1, (x * dx + z * dz) / (dx * dx + dz * dz || 1)));
    if ((x - dx * t) ** 2 + (z - dz * t) ** 2 <= radius * radius + 1e-12) return true;
    a = b;
  }
  return inFan;
}

function make(w, { zone }) {
  const { state, level, M, cellAt, feet, emit, gap2 } = w, S = M.brineback;
  const floor = level.cells.filter((c) => inside(zone, c)), [left, north, right, south] = zone;
  const open = (e) => e.phase === "recover" || e.phase === "stagger";
  const go = (e, phase, t = 0) => { e.phase = phase; e.t = t; };
  const point = (x, z) => { const d = Math.hypot(x, z); return d ? { x: x / d, z: z / d } : { x: -1, z: 0 }; };
  const face = (e, dir) => { e.dir = dir; e.flip = dir.x < 0; };
  const stops = (c) => !c || !inside(zone, c) || c.block || w.solid(c) || w.hole(c);

  // Follow a ray to the first tile edge that stops a low stream. A clear ray reaches fraction 1.
  function ray(e, dx, dz) {
    let x = Math.floor(e.x), z = Math.floor(e.z);
    const sx = Math.sign(dx), sz = Math.sign(dz);
    for (;;) {
      const tx = dx ? (x + (dx > 0 ? 1 : 0) - e.x) / dx : Infinity;
      const tz = dz ? (z + (dz > 0 ? 1 : 0) - e.z) / dz : Infinity;
      if (Math.min(tx, tz) >= 1) return 1;
      if (tx <= tz) x += sx;
      if (tz <= tx) z += sz;
      if (stops(cellAt(x, z))) return Math.min(tx, tz);
    }
  }

  function fan(e, { x, z } = e.dir) {
    const half = S.width / 2, offsets = new Set([-half, 0, half]);
    // The far edge bends only at a corner. Check both sides of a corner to catch its shadow.
    function corner(cx, cz) {
      const dx = cx - e.x, dz = cz - e.z, along = x * dx + z * dz;
      if (along <= 0 || along > S.reach) return;
      const side = S.reach * (x * dz - z * dx) / along;
      if (Math.abs(side) < half) for (const delta of [-1e-7, 0, 1e-7]) offsets.add(Math.max(-half, Math.min(half, side + delta)));
    }
    for (const c of floor) if (stops(c)) {
      corner(c.c, c.r); corner(c.c + 1, c.r); corner(c.c, c.r + 1); corner(c.c + 1, c.r + 1);
    }
    corner(left, north); corner(right + 1, north); corner(left, south + 1); corner(right + 1, south + 1);
    return [{ x: e.x, z: e.z }, ...[...offsets].sort((a, b) => a - b).map((side) => {
      const dx = S.reach * x - side * z, dz = S.reach * z + side * x, t = ray(e, dx, dz);
      return { x: e.x + dx * t, z: e.z + dz * t };
    })];
  }

  const inSpray = (e, outline, c) => c.kind === "floor" && !c.block && c !== cellAt(e.x, e.z) && touches(outline, c);
  // Pick once. A player can walk into the harmless spray after the stripes appear.
  const lanes = [[-S.reach, -S.width], [-S.reach, S.width], [-1, 0], [0, -1], [0, 1], [1, 0],
    [-1, -1], [-1, 1], [1, -1], [1, 1]].map(([x, z]) => point(x, z));
  function emptyLane(e, p) {
    if (gap2(e, p) <= M.player.radius) return null;
    let best = null, count = 0;
    for (const dir of lanes) {
      const outline = fan(e, dir);
      if (touches(outline, p, M.player.radius) || inSpray(e, outline, cellAt(p.x, p.z))) continue;
      const tiles = floor.filter((c) => inSpray(e, outline, c) && !c.puddle).length;
      if (!tiles) continue;
      if (outline.slice(1).every((v) => (v.x - e.x) * dir.x + (v.z - e.z) * dir.z >= S.reach - 1e-6)) return dir;
      if (tiles > count) { best = dir; count = tiles; }
    }
    return best;
  }

  function dry(e, dt) {
    e.wet = (e.wet ?? []).filter((o) => {
      if ((o.t -= dt) > 0) return true;
      delete level.cells[o.i].puddle;
      return false;
    });
  }
  function soak(e, time) {
    for (const c of floor) if (inSpray(e, e.fan, c)) {
      const wet = e.wet.find((o) => o.i === c.i);
      if (wet) wet.t = time;
      else if (!c.puddle) { c.puddle = true; e.wet.push({ i: c.i, t: time }); }
    }
  }
  // A Block can occupy the starting tile while the enemy is chasing. Leave it in place.
  const home = level.enemies[0], nearby = floor.filter((c) => c.kind === "floor")
    .sort((a, b) => gap2(a, home) - gap2(b, home) || a.x - b.x);
  const restingSpot = () => nearby.find((c) => !stops(c) && gap2(c, state.player) > w.stats.radius + M.player.radius) ?? home;
  function reset(e, spot = restingSpot()) {
    dry(e, Infinity); e.fan = null; e.demo = false; e.rooted = 0;
    e.x = spot.x; e.z = spot.z; w.settle(e); go(e, "sleep");
  }
  function step(e, dt) {
    const p = state.player, pace = w.light ? S.light : S;
    e.t -= dt; e.flash = Math.max(0, e.flash - dt); e.rooted = Math.max(0, e.rooted - dt); dry(e, dt);
    if (p.lost || !inside(zone, p)) {
      const spot = restingSpot();
      if (e.phase !== "sleep" || e.wet.length || gap2(e, spot)) reset(e, spot);
      return;
    }
    if (cellAt(e.x, e.z).block) reset(e); // reloaded with the starting tile covered
    w.settle(e);
    if (open(e) && e.t > 0) { e.fan = null; e.demo = false; return; }
    if (e.phase === "spray") {
      if (e.t > 0) return;
      e.fan = null; e.demo = false;
      if (!e.shown) return go(e, "recover", pace.recover); // fully intercepted: try another empty lane
      go(e, "chase", S.chase);
    }
    const dx = p.x - e.x, dz = p.z - e.z;
    if (e.phase === "chase") {
      if (e.t <= 0 || gap2(p, e) <= w.stats.radius + M.player.radius) return go(e, "recover", pace.recover);
      face(e, point(dx, dz));
      const d = Math.min(gap2(p, e), w.stats.chase_speed * dt);
      if (!w.slide(e, e.dir.x * d, e.dir.z * d, w.stats.radius, w.stats.climb, w.stats.climb)) go(e, "recover", pace.recover);
      return;
    }
    if (stops(cellAt(e.x, e.z)) || ray(e, dx, dz) < 1) { e.fan = null; e.demo = false; go(e, "sleep"); return; }
    if (e.phase !== "track" && e.phase !== "lock") {
      if (!e.shown) {
        const dir = emptyLane(e, p);
        if (!dir) return go(e, "sleep");
        face(e, dir);
      }
      if (e.phase === "sleep") w.wake(e);
      e.demo = !e.shown; go(e, "track", pace.track);
    }
    if (e.phase === "track" && !e.demo) face(e, point(dx, dz));
    e.fan = fan(e); // the aim locks, but a Block can still intercept the spray
    if (e.t > 0) return;
    const at = { x: e.x, z: e.z, dir: e.dir, demo: e.demo };
    if (e.phase === "track") { go(e, "lock", pace.lock); emit("sprayLock", at); return; }
    go(e, "spray", S.spray); emit("spray", at); soak(e, pace.wet);
    if (!e.demo && feet(p) - e.ground < S.height && touches(e.fan, p, M.player.radius)) w.hurt(e.dir);
    if (e.wet.length) e.shown = true;
    if (state.mode === "dead") reset(e);
  }

  return {
    step, health: () => S.health,
    guards: (e, { plain }) => !plain && !open(e),
    flinches: () => false,
    down(e) { dry(e, Infinity); e.fan = null; e.demo = false; go(e, "down"); },
  };
}
