// The Clinker, the enemy a level has unless it names another. It walks up to you and charges. With enemy_fire on and its armour off,
// it breathes out gas and lights that instead.
import { around } from "../cells.js";

export const clinker = { id: "clinker", make };

function make(w) {
  const { state, level, M, T, cellAt, top, feet, emit, gap2 } = w, bareFire = (e) => level.fire && !e.armoured;

  function stalk(e, dt) {
    const p = state.player, d = gap2(e, p), E = w.stats;
    const go = (phase, t) => { e.phase = phase; e.t = t; }, stride = (v, speed) => w.slide(e, v.x * speed * dt, v.z * speed * dt, E.radius, E.climb, E.climb);
    const toPlayer = () => ({ x: (p.x - e.x) / (d || 1), z: (p.z - e.z) / (d || 1) });
    const walk = (goal) => { // in the same cell, or with no way there, it heads straight for the spot
      const next = w.nextCell(e, goal), to = next && next !== cellAt(e.x, e.z) ? next : goal, x = to.x - e.x, z = to.z - e.z, l = Math.hypot(x, z) || 1;
      e.dir = { x: x / l, z: z / l }; stride(e.dir, E.chase_speed);
    };
    e.t -= dt; e.rooted = e.phase === "stagger" ? Math.max(0, e.rooted - dt) : 0; e.flash = Math.max(0, e.flash - dt); w.clear(e, E.radius, E.climb, E.climb, 4 * dt);
    if (Math.abs(e.dir.x) > 0.15) e.flip = e.dir.x < 0;
    if (e.gas.length || e.fire) tendFire(e, dt, E.fire);
    if (e.phase === "sleep") { if (d < E.wake_distance) w.wake(e); }
    else if (e.phase === "return") { // you got away: it walks home and goes back to sleep
      if (d < E.wake_distance && gap2(p, e.home) < E.give_up) return go("chase", 0);
      if (gap2(e, e.home) < 0.2) { go("sleep", 0); e.flip = true; } else walk(e.home);
    } else if (e.phase === "chase") {
      if (gap2(p, e.home) > E.give_up) return go("return", 0);
      if (level.fire && w.burning(e) && d < E.fire.range && laneTo(e, p) && laneFor(e, E.fire, toPlayer()).length) { // with no room to breathe, it charges
        if ((e.press -= dt) <= 0) return breatheOut(e, E.fire);
        if (d > E.fire.close) return walk(p);
        e.dir = toPlayer(); e.press = Math.min(e.press, E.fire.linger); return; // right in front of you, getting its breath back: your turn
      }
      if (d < E.charge_distance) { e.dir = toPlayer(); go("windup", E.windup); emit("windup", { x: e.x, z: e.z }); return; }
      walk(p);
    } else if (e.phase === "windup") {
      if (e.t > E.commit) e.dir = toPlayer(); // after this it has picked its line, so stepping aside works
      if (e.t <= 0) { go("charge", E.charge_time); emit("charge", { x: e.x, z: e.z }); }
    } else if (e.phase === "charge") {
      const moved = stride(e.dir, E.charge_speed);
      if (gap2(e, p) < E.radius + M.player.radius + 0.12 && feet(p) - e.ground < E.height && p.rooted) { p.rooted = 0; go("stagger", E.crash); emit("brace", { x: (e.x + p.x) / 2, z: (e.z + p.z) / 2 }); } // you were holding on, so it comes off worse
      else if (gap2(e, p) < E.radius + M.player.radius + 0.12 && feet(p) - e.ground < E.height) { w.hurt(e.dir, w.burning(e) ? "heat" : null); go("recover", E.recover); }
      else if (!moved) { // it ran into something. A block takes the blow and is gone.
        const ahead = around(level, cellAt(e.x, e.z)).find((c) => c.block && w.over({ x: e.x + e.dir.x * 0.25, z: e.z + e.dir.z * 0.25 }, c, E.radius));
        if (ahead) w.lower(ahead);
        go("stagger", ahead ? E.crash : E.recover); emit(ahead ? "crash" : "thud", { x: e.x, z: e.z });
      } else if (e.t <= 0) go("recover", E.recover);
    } else if (e.phase === "swell") { // the gas keeps to the line it started on. You can see it, and it does nothing until it's lit
      const lane = laneFor(e, E.fire, e.dir); while (e.gas.length < lane.length && e.gas.length < E.fire.puffs * (1 - e.t / E.fire.swell) * 1.4) e.gas.push({ ...lane[e.gas.length], age: 0, burn: null });
      if (e.t <= 0 && !e.gas.length) go("recover", E.fire.recover); // something is blocking its mouth
      else if (e.t <= 0) { go("spark", E.fire.spark); emit("spark", { x: e.x, z: e.z, dir: e.dir }); }
    } else if (e.phase === "spark") { if (e.t <= 0) { go("ignite", e.gas.length * E.fire.catch + E.fire.burn); emit("ignite", { x: e.x, z: e.z }); } }
    else if (e.phase === "ignite") {
      const waiting = e.gas.filter((g) => g.burn === null); if (waiting.length && e.t <= E.fire.burn + (waiting.length - 1) * E.fire.catch) waiting[0].burn = E.fire.burn; // from its mouth outwards
      if (e.gas.length) { e.end = e.gas.at(-1); return; } if (e.burnt) return go("recover", E.fire.recover); // one breath costs you one heart at most
      const end = e.end; e.fire = { x: end.x, z: end.z, y: end.y, dir: { ...e.dir }, wait: E.fire.gather, t: E.fire.steer, tail: [], under: false }; go("steer", 0); emit("steer", { x: end.x, z: end.z });
    } else if (e.phase === "steer") { if (d > 0.01) e.dir = toPlayer(); if (!e.fire) go("recover", E.fire.recover); } // out of breath, and easy to hit
    else if (e.t <= 0) go("chase", 0); // wake, recover and stagger all end in a chase
  }

  // ----- fire. The gas is its own fuel, and the flame lasts only while it keeps breathing out -----

  const passes = (e, x, z) => !w.inWay(e, cellAt(x, z), w.stats.climb, w.stats.climb); // gas and flame stop at whatever would stop an enemy: walls, gaps, ledges and raised blocks
  function laneTo(e, to) { const d = gap2(e, to); for (let s = 0.1; s < d + 0.1; s += 0.1) { const k = Math.min(1, s / (d || 1)); if (!passes(e, e.x + (to.x - e.x) * k, e.z + (to.z - e.z) * k)) return false; } return true; } // with something in the way, even a block you're standing on, it charges instead and smashes the block
  function laneFor(e, F, dir) {
    const out = [];
    for (let s = 0.1; out.length < F.puffs; s += 0.1) { const x = e.x + dir.x * s, z = e.z + dir.z * s; if (!passes(e, x, z)) break; if (s >= F.first + out.length * F.spacing - 1e-6) out.push({ x, z, y: top(cellAt(x, z)) }); }
    return out;
  }
  function breatheOut(e, F) { // the first rush of gas shoves you back, and never hurts. It gives you room to see what's coming
    const p = state.player, d = gap2(e, p); e.dir = d > 0.01 ? { x: (p.x - e.x) / d, z: (p.z - e.z) / d } : e.dir;
    e.phase = "swell"; e.t = F.swell; e.burnt = false; e.press = F.press; e.gas = []; emit("swell", { x: e.x, z: e.z, dir: e.dir });
    if (d < F.near && !p.rooted && !p.lost && !p.grab && !p.leap && !p.dash) p.push = { x: e.dir.x * F.shove, z: e.dir.z * F.shove, t: 0.2 };
  }
  const touches = (f, reach) => gap2(f, state.player) < reach + M.player.radius && feet(state.player) - f.y > -T, above = (f, F) => feet(state.player) - f.y >= F.flame_height;
  function tendFire(e, dt, F) {
    const p = state.player, f = e.fire;
    for (const g of e.gas) { g.age += dt; if (g.burn > 0) { g.burn = Math.max(0, g.burn - dt); if (touches(g, F.spread) && !above(g, F) && w.hurt(e.dir, "heat")) e.burnt = true; } }
    e.gas = e.gas.filter((g) => g.burn !== 0 && (g.burn > 0 || ["swell", "spark", "ignite"].includes(e.phase))); // stop it early and the gas drifts away unlit
    if (!f) return;
    if (e.phase !== "steer") return putOut(e); // hit it and the gas stops, so the flame has nothing left to burn
    if (f.wait > 0) { f.wait -= dt; return; } // it draws the flame together first, which is your moment to move
    if ((f.t -= dt) <= 0) return putOut(e);
    const want = Math.atan2(p.z - f.z, p.x - f.x), was = Math.atan2(f.dir.z, f.dir.x), off = Math.atan2(Math.sin(want - was), Math.cos(want - was)), to = f.under ? was : was + Math.max(-F.turn * dt, Math.min(F.turn * dt, off)); // it turns wide, so stepping aside works
    f.dir = { x: Math.cos(to), z: Math.sin(to) }; const x = f.x + f.dir.x * F.flame_speed * dt, z = f.z + f.dir.z * F.flame_speed * dt;
    if (w.inWay({ ground: f.y }, cellAt(x, z), w.stats.climb, w.stats.climb)) return putOut(e);
    if (!f.tail.length || gap2(f.tail[0], f) > 0.3) { f.tail.unshift({ x: f.x, z: f.z }); f.tail.length = Math.min(f.tail.length, 5); }
    f.x = x; f.z = z; f.y = top(cellAt(x, z));
    f.under = touches(f, F.flame_radius) && (f.under || above(f, F)); // jump as it reaches you and it runs on straight underneath, whichever way you were going
    if (touches(f, F.flame_radius) && !f.under && w.hurt(f.dir, "heat")) putOut(e);
  }

  function putOut(e) { emit("flame_out", { x: e.fire.x, z: e.fire.z, y: e.fire.y }); e.fire = null; }

  return {
    step: stalk,
    health: (e) => (bareFire(e) ? w.stats.fire : w.stats).health, // breathing fire, it lasts long enough to show it, on a phone too
    burns: () => !level.plain, // with its armour off it's burning inside
    flames: (e) => [...e.gas.filter((g) => g.burn > 0), ...(e.fire ? [e.fire] : [])], // and so is any gas it has lit
    flinches: (e) => (level.fire ? e.phase === "steer" : ["chase", "wake"].includes(e.phase)), // with fire to show, the sword only makes it flinch in the middle of steering. Powers that stun or hold it still stop it at any time
    opensTo: (e, power) => (!e.armoured ? "bare" : power === "press" ? level.cover || "metal" : !level.cover || "stone"), // Break takes off armour, and Press the stone it hides in
    uncover(e) { // armour or stone, it comes off the same way: staggered for a moment, with the health of a bare one
      e.armoured = false; w.wake(e); e.phase = "stagger"; e.t = (level.fire ? w.stats.fire : w.stats).stripped; e.hp = Math.max(e.hp, w.healthOf(e));
    },
    flare(e, k) { // a pocket takes its gas and flame with it, all in one flash
      const S = M.powers.pocket;
      if (e.fire && w.near3({ ...e.fire, y: e.fire.y + 0.5 }, k, S.blast)) putOut(e);
      if (e.gas.some((g) => w.near3({ ...g, y: g.y + 0.5 }, k, S.blast))) { emit("flash", { at: e.gas.map((g) => ({ x: g.x, y: g.y, z: g.z })), x: k.x, z: k.z }); e.gas = []; if (e.phase !== "stagger") w.stun(e, S.stun); }
    },
    pocketHarm: (e) => (bareFire(e) ? w.stats.fire.pocket : undefined),
    down(e) { if (e.fire) putOut(e); e.gas = []; },
  };
}
