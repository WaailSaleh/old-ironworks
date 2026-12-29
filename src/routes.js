// Where you can get to: bridges, swings, sparks and jumps, and the proof that a level can be finished and no power skipped.
// The game and the check share these, so they can't disagree.
import { TERRAIN, FLOWS, HAZARDS, SET_OFF, SHUT, GIVES, GLOOM } from "./terrain.js";
import { SIDES, cellIn, around, clump, beside4, motorsOf, within, nearby } from "./level.js";

export const HALF_BLOCK = 0.5;

// ---------- sparks, heat and wire ----------

// Every rail joined to this one, nearest the source first. gives: what's touching it to pass on. motors: what it would reach.
export function circuit(level, rail) {
  const rails = new Set([rail]); for (const c of rails) for (const n of around(level, c)) if (n.metal) rails.add(n);
  const all = [...rails], from = beside4(level, all, "coil")[0] ?? beside4(level, all, "fire")[0] ?? null, path = new Set(from ? around(level, from).filter((n) => rails.has(n)) : all);
  for (const c of path) for (const n of around(level, c)) if (rails.has(n)) path.add(n);
  return { rails: [...path], from, gives: from && GIVES[from.kind], motors: beside4(level, all, "motor") };
}
// Where you can stroll to from here on dry, open ground, and how many cells it takes.
function strolls(level, metrics, from) {
  const far = new Map([[from, 0]]); for (const [c, n] of far) for (const to of around(level, c)) if (!far.has(to) && to.kind === "floor" && !to.hazard && Math.abs(to.height - c.height) <= metrics.world.climb) far.set(to, n + 1);
  return far;
}
// Could this door be opened by someone standing here? Either metal brings the spark, or you carry it over yourself in time.
// With best on, any wired motor or any coil at all will do, so no skipped puzzle is missed.
function doorOpens(level, metrics, door, from, has, best) {
  if (door.broken) return true;
  const { conduct, afterglow } = metrics.powers, motors = motorsOf(level, door), wired = !has.has("conduct") ? [] : motors.flatMap((m) => around(level, m).filter((n) => n.metal)).map((n) => circuit(level, n)).filter((o) => o.gives === "spark"), coils = has.has("afterglow") ? level.cells.filter((c) => c.kind === "coil") : [];
  if (best || (!wired.length && !coils.length)) return wired.length + coils.length > 0;
  const near = strolls(level, metrics, from); if (wired.some((o) => o.rails.some((r) => near.has(r) && around(level, r).some((n) => !n.metal && near.has(n) && conduct.reach >= 1)))) return true;
  const most = metrics.player.walk_speed * afterglow.time * EASY_CARRY;
  return coils.some((k) => around(level, k).some((a) => { if (!near.has(a)) return false; const walk = strolls(level, metrics, a); return motors.some((m) => around(level, m).some((b) => walk.get(b) <= most)); }));
}
const EASY_CARRY = 0.7; // anyone can cover this much of the way before the glow runs out

// ---------- walls that need two things brought together ----------

// These come down only if you get something to a flame or to water, so both have to be on the side you're coming from.
const AIRY = new Set(["floor", "pit", "water"]);
const besideBy = (k, c) => Math.hypot(Math.max(0, Math.abs(k.x - c.x) - 0.5), Math.max(0, Math.abs(k.z - c.z) - 0.5)); // how far from the edge of this cell
export function lobs(from, to, level, reach, over) { // from the middle of one cell to the middle of another, with room to spare
  const d = Math.hypot(to.x - from.x, to.z - from.z); if (d > reach * EASY) return false;
  for (let s = 0.1; s <= d; s += 0.1) { const c = cellIn(level, from.x + ((to.x - from.x) / d) * s, from.z + ((to.z - from.z) / d) * s); if (!c || !(AIRY.has(c.kind) || c.broken) || c.height - from.height > over) return false; }
  return true;
}
// Could an ordinary player bring this wall down from here, the way the hints teach it?
function setsOff(level, metrics, wall, from, has) {
  if (wall.broken) return true;
  const { pocket, bubble, burn, pebble } = metrics.powers, all = clump(level, wall), stand = [...strolls(level, metrics, from).keys()].filter((c) => !c.wet), lands = (to, reach) => stand.some((c) => lobs(c, to, level, reach, pocket.over)), flush = (a, b, off = 0) => Math.abs(a.height - b.height + off) < 1.3;
  if (wall.kind === "brittle") return all.some((b) => around(level, b).some((w) => lands(w, pebble.reach) &&
    (w.puddle || w.wet || (has.has("bubble") && w.kind === "floor" && lands(w, bubble.reach)))));
  const fires = level.cells.filter((c) => c.kind === "fire");
  if (wall.kind === "crack") return fires.some((f) => around(level, f).some((c) => AIRY.has(c.kind) && flush(c, f) && lands(c, bubble.reach) && all.some((b) => flush(c, b) && besideBy({ x: (c.x + f.x) / 2, z: (c.z + f.z) / 2 }, b) < pocket.blast - 0.5))); // the pocket stops against the flame
  return level.cells.some((c) => c.kind === "floor" && !c.hazard && lands(c, bubble.reach) && all.some((b) => flush(b, c, 0.3) && besideBy(c, b) < burn.scorch) && lands(c, burn.reach)); // solid ground for the charcoal, beside the timber
}

// Swinging from a hook: up off the ground, through under the hook, and down as far beyond it as you started. at: x, z and y, the height of your feet.
// solid and top say what's in the way, so the level check and the game can ask about their own idea of the ground.
export function swingPath(level, metrics, at, hook, solid, top) {
  const S = metrics.powers.wire, r = metrics.player.radius, d = Math.hypot(hook.x - at.x, hook.z - at.z), up = hook.height - at.y, no = (why) => ({ why });
  if (d > S.reach || up > S.high || up < S.low) return no("far"); if (d < S.near) return no("under");
  const dir = { x: (hook.x - at.x) / d, z: (hook.z - at.z) / d }, spot = (s) => ({ x: at.x + dir.x * s, z: at.z + dir.z * s }), under = (x, z) => [[-r, -r], [r, -r], [-r, r], [r, r], [0, 0]].map(([a, b]) => cellIn(level, x + a, z + b));
  for (const off of [0, 0.2, -0.2, 0.4, -0.4, 0.6, -0.6, 0.8, -0.8, 1, -1]) { // straight across is best. A step longer or shorter will do
    const long = 2 * d + off, to = spot(long), foot = cellIn(level, to.x, to.z); if (long < d + 0.6 || !under(to.x, to.z).every((c) => c && !solid(c) && c.kind !== "pit" && !c.wet && !c.hazard && Math.abs(top(c) - top(foot)) <= metrics.world.climb)) continue;
    const y = top(foot), marks = Array.from({ length: 41 }, (_, i) => i / 40), room = Math.min(...marks.flatMap((k) => { const s = spot(long * easeOf(k)); return under(s.x, s.z).map((c) => (c ? c.roof : Infinity) - metrics.player.tall - Math.max(at.y, y)); })), lift = Math.min(S.lift, room); if (lift < 0.5 || y - at.y > lift) continue;
    const clear = marks.every((k) => { const s = spot(long * easeOf(k)), feet = swingHeight(S, at.y, y, lift, k); return under(s.x, s.z).every((c) => c && !(solid(c) && c.kind !== "gap") && (c.kind === "pit" || c.kind === "gap" || (c.wet ? Math.max(level.water, c.height) : top(c)) <= feet + metrics.world.climb * 0.5)); });
    if (clear) return { to: { ...to, y }, lift, time: S.start + long * S.pace };
  }
  return no("land");
}
export const easeOf = (k) => k * k * (3 - 2 * k), swingHeight = (S, from, to, lift, k) => from + (to - from) * easeOf(k) + lift * (k < 0.2 ? Math.sin((k / 0.2) * (Math.PI / 2)) : k > 0.8 ? Math.cos(((k - 0.8) / 0.2) * (Math.PI / 2)) : 1 - S.sag * Math.sin(((k - 0.2) / 0.6) * Math.PI));
// The cells you could swing to from this one: from its middle, or with best on, from anywhere in it.
function swingsFrom(level, metrics, from, y, best, solid, top) {
  const out = new Set(), spots = best ? [-0.45, -0.2, 0, 0.2, 0.45] : [0];
  for (const hook of level.hooks) for (const a of spots) for (const b of spots) { const s = swingPath(level, metrics, { x: from.x + a, z: from.z + b, y }, hook, solid, top); if (s.to) out.add(cellIn(level, s.to.x, s.to.z)); }
  return out;
}

// The shortest straight run of gap cells through this one with ground at both ends.
export function bridgeRun(level, cell, span) {
  const runs = [[1, 0], [0, 1]].map(([dc, dr]) => {
    const run = [cell];
    for (const s of [1, -1]) {
      let n = cellIn(level, cell.x + dc * s, cell.z + dr * s);
      while (n && n.kind === "gap") { s > 0 ? run.push(n) : run.unshift(n); n = cellIn(level, n.x + dc * s, n.z + dr * s); }
      if (!n || n.kind !== "floor") return null;
    }
    return run.length <= span ? run : null;
  }).filter(Boolean);
  return runs.sort((a, b) => a.length - b.length)[0] ?? null;
}

// The jump in force on a level: the normal one, or the lower one for places built before there was jumping.
export const jumpOn = (level, metrics) => (level.lowJump ? { ...metrics.jump, ...metrics.low_jump } : metrics.jump);
// How far a full jump carries you before you come down on something this much higher. Less than 0 means never.
const carry = (J, speed, rise) => (rise > J.height ? -1 : speed * (Math.sqrt((2 * J.height) / J.rise_gravity) + Math.sqrt((2 * (J.height - rise)) / J.fall_gravity)));
export const EASY = 0.9, SPARE = 0.1; // a jump anyone can make uses at most this much of its height and length, with this much room left over

// Every cell you can get to from this one in a single move: a walk, a swim or a jump.
// Normally it only counts straight jumps with room to spare. With best on, it counts anything a perfect player might manage.
export function supplied(level, spec, power, from, inventory, reserve) {
  const id = spec.needs;
  return !id || level.taughtHere.has(power) || level.holds.has(id) || from?.patch?.stock[id] > 0 || inventory?.[id] > 0 || reserve === id;
}

export function waysFrom(level, metrics, from, has = new Set(), best = false, inventory = null, reserve = null) {
  // The level proof starts empty. Play can also use something already in the bag.
  const canBuild = (power) => has.has(power) && supplied(level, metrics.powers[power], power, from, inventory, reserve);
  const J = jumpOn(level, metrics), W = metrics.swim, speed = metrics.player.walk_speed, out = new Set();
  const shut = (c) => c.gloom && !has.has(GLOOM); // you turn back at the edge of the dark, on foot or in the air
  const tall = metrics.player.tall, open = (c) => !shut(c) && c.height + tall <= c.roof && canPass(c), sets = (c) => best || setsOff(level, metrics, c, from, has), canPass = (c) => {
    if (c.kind === "floor") return !c.hazard || has.has(HAZARDS[c.hazard]);
    if (c.kind === "water") return !c.flow || c.flow === "undertow" || has.has(FLOWS[c.flow]);
    if (c.kind === "gap") return canBuild("shape") && !!bridgeRun(level, c, metrics.powers.shape.span);
    if (c.kind === "door") return doorOpens(level, metrics, c, from, has, best);
    const powers = SHUT.has(c.kind) && TERRAIN[c.kind].opens; return !!powers && powers.every((p) => has.has(p)) && (!SET_OFF.has(c.kind) || sets(c)); // the sword cuts plants, and everyone has that from the start
  };
  const wet = (c) => c.wet, sunk = (c) => c.flow === "undertow" && !has.has("drift"), stand = (c) => (wet(c) && !sunk(c) ? Math.max(c.height, level.water - W.deep) : c.height); // in water you can be at the surface, unless something holds you at the bottom
  const base = stand(from), lift = canBuild("block") && !wet(from) ? HALF_BLOCK : 0;
  for (const to of around(level, from)) if (open(to) && (sunk(from) ? to.height - base <= metrics.world.climb + 1e-6 : stand(to) - base <= (wet(from) ? W.deep + W.reach : metrics.world.climb + lift) + 1e-6)) out.add(to);
  if (has.has("wire") && level.hooks.length && !wet(from)) for (const to of swingsFrom(level, metrics, from, base + (best ? lift : 0), best, (c) => !(["floor", "pit", "water"].includes(c.kind) || canPass(c)), (c) => c.height)) if (open(to)) out.add(to);
  const { burst, dash: slide } = metrics.powers, launch = has.has("burst") && !wet(from) && !from.low ? burst.height : 0, room = from.roof - tall - base; // straight up, then over the edge. room: how far up you can go from here
  if (!best) {
    if (launch && launch <= room) for (const to of around(level, from)) if (open(to) && !to.low && stand(to) - base <= launch * EASY) out.add(to); // nobody should have to hit a ceiling to finish
    if (!wet(from)) for (const [dc, dr] of SIDES) for (let n = 1; ; n++) {
      const to = cellIn(level, from.x + dc * n, from.z + dr * n); if (!to || shut(to) || !(open(to) || to.kind === "pit")) break;
      const rise = stand(to) - base;
      if (to.kind !== "pit" && rise <= Math.min(room, J.height * EASY) && (n === 1 || carry(J, speed, rise) * EASY >= n - 1 + SPARE)) out.add(to);
      if (n > 8 || (to.kind !== "pit" && rise > 0)) break; // nothing you'd have to fly over
    }
    return out;
  }
  if (sunk(from)) return out;
  const { stream, drift } = metrics.powers, dash = has.has("stream") && wet(from), high = Math.min(Math.max(room, 0), Math.max(J.height, launch, dash ? stream.leap : 0)), skim = has.has("dash") && !wet(from) ? slide.speed * slide.time : 0; // a dash can throw you out of the water, and carry you on where you come down
  const fly = (rise) => { const up = Math.max(carry({ ...J, height: high }, speed, rise), has.has("drift") && rise <= high ? speed * (Math.sqrt((2 * high) / J.rise_gravity) + (high - rise) / drift.fall) : -1); return up < 0 ? up : Math.max(skim, up + (dash ? stream.speed * stream.time : 0)); };
  // You come in under a lower roof no higher than it lets you, and from there you can only fall.
  const deep = new Map([[from, 0]]), under = (to, rise, cells) => { if (to.roof >= from.roof) return true; const drop = to.roof - tall - base - rise + lift; return drop >= 0 && speed * (has.has("drift") ? drop / drift.fall : Math.sqrt((2 * drop) / J.fall_gravity)) + metrics.player.radius + SPARE >= cells - 1; }; // deep: how many cells under it you've come
  const extra = J.grab + lift, seen = new Map([[from, 0]]), todo = [from]; // seen: how many cells it takes to get round to each, since you can't fly through walls
  for (const cell of todo) for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    const to = cellIn(level, cell.x + dc, cell.z + dr); if (!to || seen.has(to) || shut(to) || !(open(to) || to.hazard || to.kind === "pit" || to.kind === "water")) continue; // you can fly over water you can't swim in, and ground you can't cross
    const rise = to.kind === "pit" ? -Infinity : stand(to) - base; const cells = to.roof < from.roof ? (deep.get(cell) ?? 0) + 1 : 0; if (rise > high + extra || !under(to, rise, cells)) continue; deep.set(to, cells);
    const steps = seen.get(cell) + 1, far = Math.max(steps - 1, Math.hypot(Math.max(0, Math.abs(to.c - from.c) - 1), Math.max(0, Math.abs(to.r - from.r) - 1))); if (far > 12) continue;
    seen.set(to, steps); todo.push(to);
    if (open(to) && fly(rise - extra) + speed * J.grace + metrics.player.radius + SPARE >= far) out.add(to);
  }
  return out;
}
function reachable(level, metrics, has, best) {
  const seen = new Set([cellIn(level, level.start.x, level.start.z)]);
  for (const from of seen) for (const to of waysFrom(level, metrics, from, has, best)) seen.add(to); // a set hands you what's added while you go through it
  return seen;
}

// Can the level be finished? Start with no powers, go everywhere, add the power of each
// study object in reach, and repeat. Then check that no power could have been skipped.
export function solveLevel(level, metrics, without = null, best = false) {
  const has = new Set([...level.given, ...level.brings]), order = []; // given: powers you have from the start
  for (;;) {
    const seen = reachable(level, metrics, has, best);
    const found = level.studies.find((s) => !has.has(s.layer.power) && s.layer.power !== without &&
      around(level, s.cell).some(c => seen.has(c) && (!s.marked || (has.has("mark") && c.hazard === "hollow" && Math.abs(c.height - s.cell.height) <= metrics.world.climb))));
    if (!found) return { exit: seen.has(cellIn(level, level.exit.x, level.exit.z)) && canHappen(level, level.exitNeeds, seen), order };
    has.add(found.layer.power); order.push(found.layer.power);
  }
}
// Could this come about, if you can only get to these cells? Only talks and places are worked out. Anything else is taken as done.
function canHappen(level, what, seen, asked = new Set()) {
  if (!what || what.startsWith("!") || asked.has(what)) return !asked.has(what);
  const [k, v] = what.split(":"), scene = k === "seen" && level.scenes.find((s) => s.id === v);
  if (k === "in" || k === "by") return [...seen].some((c) => (k === "in" ? within : nearby)(v, c.x, c.z));
  return !scene || [scene.when, ...(scene.needs ?? [])].every((w) => canHappen(level, w, seen, new Set([...asked, what])));
}
// The ways out of each cell, for looking for traps. If the only way to a cell was through a wall you brought down, then that wall is down.
function behindWalls(level, metrics, has) {
  const walls = []; for (const c of level.cells) if (SET_OFF.has(c.kind) && !walls.some((w) => w.includes(c))) walls.push(clump(level, c));
  const easy = walls.length ? reachable(level, metrics, has) : null, as = (cells, change) => ({ ...level, cells: level.cells.map((c) => (cells.includes(c) ? { ...c, ...change } : c)) });
  const down = walls.filter((w) => w.some((c) => easy.has(c))).map((w) => ({ w, round: new Set([...reachable(as(w, { kind: "wall" }), metrics, has, true)].map((c) => c.i)) })), views = new Map();
  return (from) => {
    const gone = down.filter((o) => !o.round.has(from.i)), key = gone.map((o) => o.w[0].i).join(); if (!key) return waysFrom(level, metrics, from, has);
    if (!views.has(key)) views.set(key, as(gone.flatMap((o) => o.w), { broken: true })); const view = views.get(key);
    return [...waysFrom(view, metrics, view.cells[from.i], has)].map((c) => level.cells[c.i]);
  };
}
// Places a very good jump could put you that an ordinary one can't get you out of.
function trapsIn(level, metrics, has) {
  const seen = reachable(level, metrics, has, true), back = new Map([...seen].map((c) => [c, []])), leave = behindWalls(level, metrics, has);
  for (const from of seen) for (const to of leave(from)) back.get(to)?.push(from);
  const exits = (jump) => { const out = new Set([cellIn(level, level.exit.x, level.exit.z)]); for (const c of out) for (const b of [...(back.get(c) ?? []), ...(jump && c === start ? hollows : [])]) out.add(b); return out; };
  const start = cellIn(level, level.start.x, level.start.z), hollows = has.has("mark") ? [...seen].filter((c) => c.hazard === "hollow") : []; // from a hollow you jump back to somewhere you'd already been. Wherever that was is checked by itself, so the start stands in for it
  const out = exits(true), afoot = hollows.length && exits(false), bare = hollows.length && reachable(level, metrics, new Set([...has].filter((p) => p !== "mark")), true); // bare: where you could turn up with no mark. A mark made there only brings you back there, so there has to be a way out without one
  return [...seen].filter((c) => !out.has(c) || (bare && bare.has(c) && !afoot.has(c))).map((c) => [c.c, c.r]);
}
export function checkLevel(level, metrics) {
  const run = solveLevel(level, metrics);
  const skippable = run.order.filter((p) => solveLevel(level, metrics, p, true).exit), lessons = level.studies.filter((s) => !level.given.includes(s.layer.power)), traps = run.exit ? trapsIn(level, metrics, new Set([...level.given, ...level.brings, ...run.order])) : [];
  return { ok: run.exit && !skippable.length && !traps.length && run.order.length === lessons.length, ...run, skippable, traps };
}
