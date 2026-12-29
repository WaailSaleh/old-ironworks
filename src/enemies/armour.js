// Existing levels can give either a walker or a diver armour, a stone shell or fire.
// A save can also bring back armour on a foe that normally starts bare.
export function opensUnder(level, e, power) {
  return (!e.armoured ? "bare" : power === "press" ? level.cover || "metal" : !level.cover || "stone");
}

export function withArmour(w) {
  const { level } = w, bareFire = (e) => level.fire && !e.armoured;
  return {
    health: (e) => (bareFire(e) ? w.stats.fire : w.stats).health, // breathing fire, it lasts long enough to show it, on a phone too
    burns: () => !level.plain, // with its armour off it's burning inside
    flinches: (e) => (level.fire ? e.phase === "steer" : ["chase", "wake"].includes(e.phase)), // with fire to show, the sword only makes it flinch in the middle of steering. Powers that stun or hold it still stop it at any time
    opensTo: (e, power) => opensUnder(level, e, power),
    uncover(e) { // armour or stone, it comes off the same way: staggered for a moment, with the health of a bare one
      e.armoured = false; w.wake(e); e.phase = "stagger"; e.t = (level.fire ? w.stats.fire : w.stats).stripped; e.hp = Math.max(e.hp, w.healthOf(e));
    },
    pocketHarm: (e) => (bareFire(e) ? w.stats.fire.pocket : undefined),
  };
}
