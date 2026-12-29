// Hits, in both directions: hurting you, striking an enemy, stunning it, waking it, and taking its armour off.
import { LANDED } from "./player.js";

export function makeCombat(w) {
  const { state, level, M, cellAt, top, emit } = w;

  const stun = (e, t) => { if (level.pitcher && !["recover","stagger"].includes(e.phase)) return; wake(e); e.t = Math.max(t, e.phase === "stagger" ? e.t : 0); e.phase = "stagger"; };

  const stony = (e) => level.cover && e.armoured;
  function uncover(e) { // armour or stone, it comes off the same way: staggered for a moment, with the health of a bare one
    if (level.pitcher) { stun(e, M.pitcher.jam); strike(e, M.pitcher.damage); return; }
    e.armoured = false; wake(e); e.phase = "stagger"; e.t = (level.fire ? w.stats.fire : w.stats).stripped; e.hp = Math.max(e.hp, w.healthOf(e));
  }

  function wake(e) { if (e.phase === "sleep") { e.phase = "wake"; e.t = 0.7; emit("wake", { x: e.x, z: e.z }); } }
  function hurt(dir, element) { // says whether it landed
    const p = state.player;
    if (p.hurt > 0 || p.safe > 0 || p.lost || state.mode !== "play") return false;
    p.hearts -= 1; p.hurt = M.player.hurt_pause;
    p.push = { x: dir.x * 6, z: dir.z * 6, t: 0.18 }; p.grab = null;
    if (p.rooted) { p.rooted = 0; emit("loose", { x: p.x, z: p.z }); } // Root holds you against a charge, but fire burns you loose
    emit("hurt", { x: p.x, z: p.z });
    if (p.hearts > 0) w.takeIn(element);
    if (p.hearts <= 0) { state.mode = "dead"; state.dead = 1.5; state.stats.falls += 1; emit("fell", { x: p.x, z: p.z }); }
    return true;
  }
  function respawn() {
    Object.assign(state.player, state.checkpoint, { hearts: M.player.hearts, hurt: 1.5, push: null, cast: 0, bubble: 0, breath: 1, ...LANDED(), firm: { ...state.checkpoint }, glow: null }); state.live = [];
    state.player.ground = top(cellAt(state.player.x, state.player.z));
    state.enemies = state.enemies.map((e) => (e.alive ? w.newEnemy(e.home) : e));
    w.seeAround(); state.link = null;
    state.mode = "play"; emit("respawn", { x: state.player.x, z: state.player.z });
  }
  function strike(e, amount, plain = false) { // the sword, a block or a move hits an enemy. plain: it isn't your own blow (a pocket, a splash, a blaze, a tank), so nothing you took in goes along with it
    const at = { x: e.x, z: e.z }, glow = plain ? null : state.player.glow; if (glow) w.zap(e, glow.element, M.powers.afterglow);
    if (!e.alive) return;
    wake(e);
    if (level.pitcher && !["recover","stagger"].includes(e.phase)) { emit("clang", at); return; }
    if (e.armoured || (level.wing && !plain && !glow && ["windup","charge"].includes(e.phase))) { emit("clang", at); return; }
    e.hp -= amount; e.flash = 0.2; emit("hit", at);
    const fiery = level.fire; // with fire to show, the sword only makes it flinch in the middle of steering. Powers that stun or hold it still stop it at any time
    if (fiery ? e.phase === "steer" : e.phase === "chase" || e.phase === "wake") { e.phase = "stagger"; e.t = w.stats.stagger; } // it can't be stopped mid-attack
    if (e.hp <= 0) { if (e.fire) w.putOut(e); e.gas = []; e.alive = false; emit("enemy_down", at); }
  }

  return { stun, stony, uncover, wake, hurt, respawn, strike };
}
