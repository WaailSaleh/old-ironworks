// What flame, water and sparks set off, whoever they came from. Powers and enemies share these.
import { clump, doorsOf } from "../cells.js";

export function makeReactions(w) {
  const { state, level, M, cellAt, top, feet, solid, emit, gap2, grounded, unlit, didUse } = w;

  // ----- water -----

  function moist(c) { return !!c && (c.wet || (!!c.puddle && !c.block) || (c.kind === "gap" && !c.bridge)); }
  function surface(c) { return c.wet ? level.water : c.kind === "gap" && !c.bridge ? c.height - 0.5 : c.kind === "pit" ? c.height - 1 : top(c); }
  function splosh(x, z, y) {
    const P = M.powers.pebble, p = state.player, at = { x, z, y: y + 0.5 }; didUse("splosh"); emit("splosh", at);
    for (const e of state.enemies) if (e.alive && near3({ ...e, y: e.ground + 0.7 }, at, P.blast)) { w.strike(e, P.damage, true); if (e.alive && !e.armoured) w.stun(e, P.stun); }
    for (const c of level.cells) if (c.kind === "brittle" && !c.broken && beside(at, c) < P.crack) { const all = clump(level, c); for (const o of all) o.broken = true; emit("breach", { cells: all.map((o) => o.i), x: c.x, z: c.z }); }
    const d = gap2(p, at), away = d < 0.05 ? { x: -p.look.x, z: -p.look.z } : { x: (p.x - x) / d, z: (p.z - z) / d }, plain = (c) => !c || solid(c) || (c.kind === "floor" && !c.hazard && !unlit(c) && Math.abs(top(c) - p.ground) <= M.world.climb);
    if (d >= P.shove_range || !grounded(p) || p.rooted || p.lost || p.grab || p.leap || p.dash || state.mode !== "play") return;
    for (let s = 0; s <= P.shove * 0.18 + 0.1; s += 0.1) if (!w.touching(p.x + away.x * s, p.z + away.z * s, M.player.radius).every(plain)) return; // it never throws you off a ledge or into anything
    p.push = { x: away.x * P.shove, z: away.z * P.shove, t: 0.18 }; // it throws you back, but never hurts you
  }

  // ----- flames -----

  const coalAt = (k) => ({ x: k.x, z: k.z, y: top(cellAt(k.x, k.z)) + 0.4 });
  function feedCoals(k) { // Bubble ignites cold charcoal directly
    const S = M.powers.burn; for (const c of state.coals) if (near3(coalAt(c), k, S.feed)) { if (!c.hot) c.beat = S.beat; c.hot = S.hot; emit("kindle", coalAt(c)); }
  }

  function burning(e) { return e.alive && !e.armoured && !level.plain && !(e.chill > 0); }
  const flames = () => [...level.cells.filter((c) => c.kind === "fire" && !(c.chill > 0)).map((c) => ({ x: c.x, z: c.z, y: c.height + 0.7 })), ...state.enemies.filter(burning).map((e) => ({ x: e.x, z: e.z, y: e.ground + 0.7 })), ...state.enemies.flatMap((e) => [...e.gas.filter((g) => g.burn > 0), ...(e.fire ? [e.fire] : [])]).map((f) => ({ x: f.x, z: f.z, y: f.y + 0.5 }))]; // an enemy with its armour off is burning inside, and so is any gas it has lit
  const near3 = (a, b, reach) => gap2(a, b) < reach && Math.abs(a.y - b.y) < 1.3;
  const beside = (k, c) => Math.hypot(Math.max(0, Math.abs(k.x - c.x) - 0.5), Math.max(0, Math.abs(k.z - c.z) - 0.5));
  function flare(k) { // a flame or a heap of charcoal sets the pocket off
    const S = M.powers.pocket, p = state.player, body = { ...p, y: feet(p) + 0.7 }; state.pockets.splice(state.pockets.indexOf(k), 1);
    emit("flare", { x: k.x, z: k.z, y: k.y }); feedCoals(k);
    for (const o of state.pockets) if (near3(o, k, S.blast)) o.lit = Math.min(o.lit, 0.12);
    for (const e of state.enemies) { // it takes the enemy's own gas and flame with it, all in one flash
      if (e.fire && near3({ ...e.fire, y: e.fire.y + 0.5 }, k, S.blast)) putOut(e);
      if (e.gas.some((g) => near3({ ...g, y: g.y + 0.5 }, k, S.blast))) { emit("flash", { at: e.gas.map((g) => ({ x: g.x, y: g.y, z: g.z })), x: k.x, z: k.z }); e.gas = []; if (e.phase !== "stagger") w.stun(e, S.stun); }
    }
    for (const e of state.enemies) if (e.alive && near3({ ...e, y: e.ground + 0.7 }, k, S.blast)) { w.strike(e, level.fire && !e.armoured ? w.stats.fire.pocket : S.damage, true); if (e.alive && !e.armoured) w.stun(e, S.stun); }
    for (const c of level.cells) if (["vine", "crack"].includes(c.kind) && !c.broken && beside(k, c) < S.blast - 0.5 && Math.abs(c.height + 0.7 - k.y) < 1.3) { const all = clump(level, c).filter((o) => !o.broken); for (const o of all) o.broken = true; emit(c.kind === "vine" ? "withered" : "breach", { cells: all.map((o) => o.i), x: c.x, z: c.z }); }
    if (near3(body, k, S.shove_range) && !p.rooted && !p.lost && !p.grab && !p.leap && !p.dash && state.mode === "play") { const d = gap2(p, k), away = d < 0.05 ? { x: -p.look.x, z: -p.look.z } : { x: (p.x - k.x) / d, z: (p.z - k.z) / d }; p.push = { x: away.x * S.shove, z: away.z * S.shove, t: 0.18 }; } // it throws you back, but never hurts you
  }

  function putOut(e) { emit("flame_out", { x: e.fire.x, z: e.fire.z, y: e.fire.y }); e.fire = null; }

  // ----- sparks and heat: metal that's live, and what you take in -----

  // An element reaches an enemy. A spark runs right through armour, so it stuns without doing harm. Heat only gets to a bare one.
  function zap(e, element, { damage, stun: held }) {
    const spark = element === "spark"; w.wake(e); emit("shock", { x: e.x, z: e.z, element });
    if (!e.armoured) w.strike(e, damage, true); if (e.alive && spark) w.stun(e, held);
  }
  // Afterglow: whatever just touched you, or your sword, goes along with your blows for a few seconds.
  function takeIn(element) {
    if (!element || !state.unlocked.includes("afterglow") || state.mode !== "play") return false;
    const p = state.player; p.glow = { element, t: M.powers.afterglow.time }; didUse("afterglow"); emit("afterglow", { x: p.x, z: p.z, element }); return true;
  }
  function fadeGlow(dt) { const p = state.player; if (p.glow && (p.glow.t -= dt) <= 0) { p.glow = null; emit("faded", { x: p.x, z: p.z }); } }
  // Metal stays live for a moment. Whoever is on it, or steps on, feels it once. You too.
  function runLive(dt) {
    const p = state.player, on = (l, body) => l.cells.includes(cellAt(body.x, body.z)) && feet(body) - top(cellAt(body.x, body.z)) < 0.05;
    for (const l of state.live) {
      l.t -= dt;
      for (const e of state.enemies) if (e.alive && !l.hit.includes(e) && on(l, e)) { l.hit.push(e); zap(e, l.element, M.powers.conduct); if (e.armoured) emit("clang", { x: e.x, z: e.z }); }
      if (!l.hit.includes(p) && !p.leap && !p.dash && on(l, p)) { l.hit.push(p); w.hurt({ x: -p.look.x, z: -p.look.z }, l.element); }
    }
    state.live = state.live.filter((l) => l.t > 0);
  }
  function startMotor(motor) {
    const all = clump(level, motor), doors = doorsOf(level, motor); if (motor.broken) return; for (const c of [...all, ...doors]) c.broken = true; // broken: done with, the same as an open gate
    emit("started", { cells: [...all, ...doors].map((c) => c.i), x: motor.x, z: motor.z });
  }

  function lower(cell) { cell.block = false; state.blocks = state.blocks.filter((i) => i !== cell.i); emit("lowered", { cells: [cell.i], x: cell.x, z: cell.z }); }

  return { moist, surface, splosh, coalAt, burning, flames, near3, beside, flare, putOut, zap, takeIn, fadeGlow, runLive, startMotor, lower };
}
