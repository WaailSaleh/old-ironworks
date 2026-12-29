// You: walking, jumping, swimming, wind, quicksand, being carried along, and being put back.
import { GLOOM } from "../terrain.js";
import { easeOf, swingHeight } from "../routes.js";

const clampTo = (v) => Math.min(1, Math.max(0, v));
// Standing still on the ground: not falling, swimming, holding a ledge or waiting to be put back.
export const LANDED = () => ({ lift: 0, vy: 0, air: false, swim: false, leaping: false, away: 0, asked: Infinity, grab: null, lost: 0, dash: null, leap: null, drift: 0, boost: false, rooted: 0, sunk: 0 });

export function makePlayer(w) {
  const { state, level, M, J, W, T, cellAt, top, feet, solid, emit, gap2, hole, grounded, unlit, didUse } = w;

  function grope(p, dir) { // you walked up to the dark with no light
    const ahead = cellAt(p.x + dir.x * (M.player.radius + 0.15), p.z + dir.z * (M.player.radius + 0.15));
    if (unlit(ahead) && !state.groped) { state.groped = 4; emit("toodark", { x: p.x, z: p.z }); }
  }
  function seeAround() { // after a reload or a fall: nobody is ever left standing in the dark
    const p = state.player; if (!unlit(cellAt(p.x, p.z))) return;
    if (state.unlocked.includes(GLOOM)) state.lit = true; else { state.checkpoint = { ...level.start }; Object.assign(p, level.start, { ground: top(cellAt(level.start.x, level.start.z)), firm: { ...level.start } }); }
  }

  function feelHeat(p, dir) { // you walked into a hot gate or a frozen door
    const ahead = cellAt(p.x + dir.x * (M.player.radius + 0.15), p.z + dir.z * (M.player.radius + 0.15)); if (state.groped || !ahead || ahead.broken || !["scald", "frozen"].includes(ahead.kind)) return;
    state.groped = 4; emit(ahead.kind === "scald" ? "toohot" : "iced", { x: ahead.x, z: ahead.z });
  }

  // ----- on foot -----

  const held = (p) => { const f = cellAt(p.x, p.z).flow; return p.swim && ((f === "stale" && !p.bubble) || f === "current" || (f === "undertow" && !p.drift)) ? f : null; }; // the water that has hold of you, if any
  const pace = (p) => (p.swim ? W.speed * (p.breath ? 1 : W.tired) : M.player.walk_speed * (inSand(p) ? M.world.quicksand.slow : 1)); // how fast you go on foot or swimming
  const climbNow = (p) => (p.air && !p.swim ? 0 : M.world.climb); // no stepping up in mid-air

  function face(dir) {
    const p = state.player;
    p.look = dir;
    if (Math.abs(dir.x) > Math.abs(dir.z) * 0.9) { p.facing = "side"; p.flip = dir.x < 0; } else p.facing = dir.z < 0 ? "up" : "down";
  }

  // ----- jumping, falling and swimming -----

  // Heights are in steps, like the level's. move.jump is whether the button is down. move.press marks a new press, for a tap too quick to show up as down and up again.
  function listenForJump(p, dt, move) { // every step, even while you're busy pulling yourself up, so no press is lost
    const pressed = move.press ?? (!!move.jump && !p.holding); p.holding = !!move.jump;
    p.asked = pressed ? 0 : p.asked + dt;
  }
  function jump(p) {
    if (p.asked > J.early + 1e-6) return; // a press just before landing still counts
    if (held(p) || inSand(p)) return; // no jumping out of water or ground that has hold of you
    const ready = p.swim ? feet(p) >= level.water - W.deep - W.leap : !p.air || p.away <= J.grace + 1e-6; // and so does one just after leaving an edge
    if (!ready) return;
    Object.assign(p, { air: true, swim: false, leaping: true, vy: Math.sqrt(2 * J.rise_gravity * J.height), away: Infinity, asked: Infinity });
    emit("jump", { x: p.x, z: p.z });
  }
  const dragged = (p) => held(p) === "undertow";
  function rise(p, dt, held) {
    const cell = cellAt(p.x, p.z), skin = level.water - W.deep, was = p.swim; // skin is where your feet are when you float
    if (p.vy <= 0) p.leaping = p.boost = false;
    p.swim = cell.wet && feet(p) <= skin + 1e-6 && !p.leaping;
    if (p.swim) {
      if (!was) { p.vy = Math.max(p.vy, -W.plunge); emit("splash", { x: p.x, z: p.z }); }
      p.vy += (dragged(p) ? -W.undertow - p.vy : 0) * Math.min(1, W.ease * dt); if (!dragged(p)) p.vy += ((held ? W.up : p.bubble ? 0 : p.drift ? -M.powers.drift.sink : -W.sink) - p.vy) * Math.min(1, W.ease * dt);
      const y = Math.min(skin, feet(p) + p.vy * dt); if (y === skin) p.vy = Math.min(0, p.vy);
      p.lift = Math.max(0, y - p.ground); p.air = p.lift > 0; if (!p.air) p.vy = 0;
      p.away = Infinity; return;
    }
    if (!p.air) return;
    const g = p.vy > 0 ? J.rise_gravity * (held || p.boost ? 1 : J.cut) : J.fall_gravity; // let go early and the jump is cut short
    const most = p.drift ? M.powers.drift.fall : J.max_fall; p.vy = Math.max(-most, p.vy); // a slow fall catches you even if you were already falling fast
    p.lift += Math.max(-most * dt, p.vy * dt - (g * dt * dt) / 2); p.vy = Math.max(-most, p.vy - g * dt); p.away += dt;
    const room = cell.roof - T - p.ground; if (p.lift > room) { p.lift = Math.max(0, room); if (p.vy > 0) { const hard = p.boost === "burst" && !cell.low; p.vy = 0; p.boost = false; emit("bonk", { x: p.x, z: p.z }); if (hard) hitCeiling(p); } }
    if (p.lift > 0) return;
    Object.assign(p, LANDED(), { asked: p.asked });
    if (cell.kind === "pit") { p.lost = M.world.lost; state.stats.falls += 1; emit("lost", { x: p.x, z: p.z }); } else emit("land", { x: p.x, z: p.z });
  }
  // Just short of a ledge, or floating beside a bank: push towards it and you pull yourself up.
  function reachUp(p, dir) {
    if ((!p.air && !p.swim) || (p.swim ? feet(p) < level.water - W.deep - W.leap : p.vy > 0)) return;
    const range = p.swim ? W.deep + W.reach : J.grab, r = M.player.radius;
    for (const [ax, az] of [[Math.sign(dir.x), 0], [0, Math.sign(dir.z)]].filter(([x, z]) => x * dir.x + z * dir.z > 0.35)) {
      const cell = cellAt(p.x + ax * (r + 0.08), p.z + az * (r + 0.08)); if (solid(cell) || hole(cell) || unlit(cell)) continue;
      const up = top(cell) - feet(p); if (up <= climbNow(p) || up > range + 1e-6) continue;
      const to = { x: ax ? cell.x - ax * 0.4 : p.x, z: az ? cell.z - az * 0.4 : p.z, y: top(cell) };
      if (!w.touching(to.x, to.z, r).every((c) => !solid(c) && !unlit(c) && top(c) <= to.y + M.world.climb)) continue;
      p.grab = { from: { x: p.x, z: p.z, y: feet(p) }, to, t: 0 }; p.swim = false; emit("grab", { x: to.x, z: to.z }); return;
    }
  }
  function pullUp(p, dt) {
    const { from, to } = p.grab, k = (p.grab.t = Math.min(1, p.grab.t + dt / J.grab_time)), y = from.y + (to.y - from.y) * Math.min(1, k * 1.5);
    p.x = from.x + (to.x - from.x) * k * k; p.z = from.z + (to.z - from.z) * k * k; p.ground = top(cellAt(p.x, p.z)); p.lift = Math.max(0, y - p.ground);
    if (k === 1) { p.grab = null; if (p.lift < 1e-6) Object.assign(p, LANDED(), { asked: p.asked }); else p.vy = 0; } // if the ledge went away meanwhile, you fall
  }

  const inSand = (p) => grounded(p) && cellAt(p.x, p.z).hazard === "quicksand";

  // ----- quicksand, hollows and wind -----

  function sink(p, dt) { // it takes you down a little at a time, and lets go the moment you're on firm ground or sliding over it
    if (p.dash || (grounded(p) && !inSand(p))) p.sunk = 0;
    if (p.lost || p.dash || !inSand(p)) return;
    if (!p.sunk) emit("sinking", { x: p.x, z: p.z });
    if ((p.sunk += dt / M.world.quicksand.time) >= 1) { p.lost = M.world.lost; p.rooted = 0; emit("swallowed", { x: p.x, z: p.z }); }
  }
  function hollowed(p) { // down where there's no way up, with nothing to jump back to: you're put back, as if from a pit
    if (state.mark || p.lost || p.dash || p.leap || p.grab || !grounded(p) || cellAt(p.x, p.z).hazard !== "hollow") return;
    p.lost = M.world.lost; p.rooted = 0; emit("hollow", { x: p.x, z: p.z });
  }
  // The wind comes and goes by the clock: calm for a while, then a gust.
  const gusty = level.cells.filter((c) => c.hazard === "gust"), G = M.world.gust;
  const wind = () => { if (!gusty.length) return { blowing: false, soon: 0 }; const t = state.time % (G.calm + G.blow); return { blowing: t >= G.calm, soon: clampTo((t - G.calm + G.warn) / G.warn) }; };

  // ----- being carried along: a dash, a leap or a swing -----

  function dashAlong(p, d, along, r) { // graze a wall and you slide on at full speed. Straight into one stops you
    const x = p.x, z = p.z; if (w.slide(p, d.x * along, d.z * along, r, d.wet ? climbNow(p) : M.world.climb)) return;
    const movedX = Math.abs(p.x - x) > 1e-6, axis = movedX ? "x" : "z", other = movedX ? "z" : "x";
    if ((movedX || Math.abs(p.z - z) > 1e-6) && Math.abs(d[axis]) >= 0.35) { d[axis] = Math.sign(d[axis]); d[other] = 0; } else if (!d.up) { p.x = x; p.z = z; w.settle(p); }
  }
  function dashOn(p, dt) {
    const d = p.dash, spec = M.powers[d.wet ? "stream" : "dash"], r = M.player.radius, along = spec.speed * dt * (d.up ? 0.6 : 1);
    const x = p.x, z = p.z; dashAlong(p, d, along, r);
    p.moving = true; p.vy = 0; d.t -= dt;
    if (d.wet) {
      if (!cellAt(p.x, p.z).wet) { p.dash = null; return; }
      if (dragged(p)) d.up = false;
      const skin = level.water - W.deep, y = feet(p) + (dragged(p) ? -W.undertow * dt : d.up ? spec.speed * 0.8 * dt : 0);
      if (d.up && y >= skin) { Object.assign(p, { dash: null, lift: skin - p.ground, air: true, swim: false, leaping: true, boost: true, vy: Math.sqrt(2 * J.rise_gravity * spec.leap), away: Infinity }); emit("splash", { x: p.x, z: p.z }); return; } // straight up and out
      p.lift = Math.max(0, Math.min(skin, y) - p.ground); p.air = p.lift > 0; p.swim = true;
    } else for (const e of state.enemies) if (e.alive && !d.hit.includes(e) && gap2(e, p) < w.stats.radius + r + 0.15 && Math.abs(feet(p) - e.ground) < w.stats.height) { d.hit.push(e); w.strike(e, spec.damage); if (e.alive) w.stun(e, spec.stun); }
    if (d.t <= 0 || (!d.up && p.x === x && p.z === z)) { p.dash = null; if (p.air) p.away = Infinity; } // no jumping off thin air afterwards
  }
  function leapOn(p, dt) {
    if (p.leap.hook) return swingOn(p, dt);
    const l = p.leap, k = (l.t = Math.min(1, l.t + dt / l.time)), y = l.from.y + (l.to.y - l.from.y) * k + 4 * l.to.arc * k * (1 - k);
    if (l.to.hits && k >= 0.5) { l.to.hits = false; emit("bonk", { x: p.x, z: p.z }); hitCeiling(p); }
    p.x = l.from.x + (l.to.x - l.from.x) * k; p.z = l.from.z + (l.to.z - l.from.z) * k; p.ground = top(cellAt(p.x, p.z)); p.lift = Math.max(0, y - p.ground); p.air = true; p.vy = 0;
    if (k < 1) return;
    p.leap = null; p.away = Infinity; emit("slam", { x: p.x, z: p.z });
    for (const e of state.enemies) if (e.alive && gap2(e, p) < 1.3) { w.strike(e, M.powers.burst.damage); if (e.alive) w.stun(e, M.powers.burst.stun); }
  }
  // Burst drives you into a ceiling, and that costs a heart. It never takes your last one: with one left, Burst won't go.
  function hitCeiling(p) {
    if (p.hearts <= 1) return; const first = !state.stats.used?.includes("ceiling"); didUse("ceiling");
    p.hearts -= 1; p.hurt = M.player.hurt_pause; emit("hurt", { x: p.x, z: p.z }); emit("ceiling", { x: p.x, z: p.z, power: "burst", ...(first && { why: "ceiling" }) }); // it says why the first time
  }

  // ----- breath -----

  const darkNow = () => level.dark && !state.stats.used.includes("bubble"); // before your first breath: it's dark and your heart is loud, but nothing can happen to you
  function breathe(p, dt) {
    if (p.bubble && ((p.bubble = Math.max(0, p.bubble - dt)) === 0 || grounded(p))) { p.bubble = 0; emit("pop", { x: p.x, z: p.z }); }
    p.drift = Math.max(0, p.drift - dt);
    const under = state.unlocked.includes("bubble") && p.swim && !p.bubble && feet(p) < level.water - W.deep - 0.35, had = p.breath;
    p.breath = Math.max(0, Math.min(1, p.breath + (under ? -dt / W.breath : dt / 0.8))); // running out never hurts. It only slows you down
    if (had > 0 && p.breath === 0) emit("gasp", { x: p.x, z: p.z });
    if (darkNow() && (p.beat -= dt) <= 0) { p.beat = 1.05; emit("heartbeat"); }
    else if (under && p.breath < 0.45 && (p.beat -= dt) <= 0) { p.beat = 0.45 + p.breath; emit("heartbeat"); }
  }

  // ----- being put back -----

  function putBack(p) {
    Object.assign(p, p.firm, LANDED(), { ground: top(cellAt(p.firm.x, p.firm.z)), push: null, safe: 0.7 });
    emit("rescued", { x: p.x, z: p.z });
  }
  const swims = cellAt(level.start.x, level.start.z).wet, calm = (c) => c.kind !== "pit" && !c.flow && (swims || !c.wet) && !c.hazard; // where you woke in the water, it's fine to come back to water
  const spot = () => { const p = state.player; return (p.air && !(swims && p.swim)) || p.lost || !calm(cellAt(p.x, p.z)) ? { ...p.firm } : { x: p.x, z: p.z }; }; // somewhere it's fine to come back to
  // Where your landing shadow falls. Over a pit there's nothing to land on, so it sits level with the rim and says so.
  function shadow() {
    const p = state.player, cell = cellAt(p.x, p.z), over = cell.kind === "pit" ? "pit" : cell.wet && feet(p) > level.water ? "water" : "ground";
    return { x: p.x, z: p.z, over, y: { pit: cell.height, water: level.water, ground: p.ground }[over] };
  }

  function walk(p, dt, move) { // one step on foot or swimming, unless something else is moving you
    const n = Math.hypot(move.x, move.z), r = M.player.radius;
    if (p.leap) return leapOn(p, dt);
    if (p.dash) return dashOn(p, dt);
    if (p.rooted) { // holding on. Jump, or root again, to let go
      p.rooted = Math.max(0, p.rooted - dt); if (p.asked === 0) { p.rooted = 0; p.asked = Infinity; }
      if (!p.rooted) emit("loose", { x: p.x, z: p.z });
      w.clear(p, r, climbNow(p), Infinity, 4 * dt); return;
    }
    const blown = wind().blowing && cellAt(p.x, p.z).hazard === "gust"; if (blown) w.slide(p, level.wind[0] * G.speed * dt, level.wind[1] * G.speed * dt, r, climbNow(p)); if (blown && !p.blown) emit("blown", { x: p.x, z: p.z }); p.blown = blown;
    const grip = held(p); if (grip !== p.caught) { p.caught = grip; if (grip) emit(grip, { x: p.x, z: p.z }); }
    if (grip === "stale") { // back the way you came
      const d = gap2(p, p.firm) || 1, by = Math.min(d, W.turned * dt); w.slide(p, ((p.firm.x - p.x) / d) * by, ((p.firm.z - p.z) / d) * by, r, climbNow(p)); p.moving = true; w.clear(p, r, climbNow(p), Infinity, 4 * dt); return rise(p, dt, true);
    }
    if (grip === "current") w.slide(p, level.pull[0] * W.current * dt, level.pull[1] * W.current * dt, r, climbNow(p));
    if (!p.push) jump(p);
    if (p.push) {
      w.slide(p, p.push.x * dt, p.push.z * dt, r, climbNow(p));
      if ((p.push.t -= dt) <= 0) p.push = null;
    } else if (n > 0) {
      const dir = { x: move.x / n, z: move.z / n };
      if (!p.cast) face(dir);
      const before = { x: p.x, z: p.z };
      const stride = pace(p) * dt, free = w.slide(p, dir.x * stride, dir.z * stride, r, climbNow(p));
      if (gap2(before, p) < stride * 0.1 && (!move.x || !move.z)) w.roundCorner(p, dir.x * stride, dir.z * stride, r, climbNow(p));
      p.moving = gap2(before, p) > 1e-5;
      if (!free) { reachUp(p, dir); grope(p, dir); feelHeat(p, dir); }
    }
    if (p.grab) return;
    w.clear(p, r, climbNow(p), Infinity, 4 * dt);
    rise(p, dt, !!move.jump);
    if (!p.air && !p.lost) {
      state.highest = Math.max(state.highest, Math.floor(p.ground));
      if (w.touching(p.x, p.z, r).every((c) => c && !hole(c) && !solid(c) && !c.hazard && Math.abs(top(c) - p.ground) <= M.world.climb)) p.firm = { x: p.x, z: p.z };
    } else if (swims && p.swim && !cellAt(p.x, p.z).flow && w.touching(p.x, p.z, r).every((c) => c && !solid(c))) p.firm = { x: p.x, z: p.z };
    if (!p.air || p.swim) state.furthest = Math.max(state.furthest, Math.floor(p.x));
  }

  function swingOn(p, dt) {
    const l = p.leap, k = (l.t = Math.min(1, l.t + dt / l.time)), s = easeOf(k);
    p.x = l.from.x + (l.to.x - l.from.x) * s; p.z = l.from.z + (l.to.z - l.from.z) * s; p.ground = top(cellAt(p.x, p.z)); p.lift = Math.max(0, swingHeight(M.powers.wire, l.from.y, l.to.y, l.lift, k) - p.ground); p.air = true; p.vy = 0;
    if (k === 1) { p.leap = null; p.away = Infinity; }
  }

  return { seeAround, held, pace, climbNow, face, listenForJump, rise, pullUp, sink, hollowed, gusty, wind, darkNow, breathe, putBack, spot, shadow, walk };
}
