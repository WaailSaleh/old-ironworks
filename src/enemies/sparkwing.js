// Sparkwing, in a level with sparkwing: { from, to, row, gear }. It dives along its rail, and folds its wings at the end.

export const sparkwing = { id: "sparkwing", make };

function make(w, lane) {
  const { state, M, cellAt, feet, emit, gap2 } = w;

  // A rail dive has a fixed line. The bird's landing wakes the spare gear
  // even if the player stepped aside. The live circuit can interrupt a pass.
  function dive(e, dt) {
    const spec = M.sparkwing, p = state.player;
    e.t -= dt; e.flash = Math.max(0,e.flash-dt); e.rooted = Math.max(0,e.rooted-dt);
    const close = Math.abs(p.z - lane.row) <= spec.wake && p.x >= lane.from - spec.wake && p.x <= lane.to + spec.wake;
    if (e.phase === "sleep" && !close) return;
    if (e.phase === "charge") {
      const end = e.dir.x > 0 ? lane.to : lane.from;
      e.x += e.dir.x * Math.min(Math.abs(end-e.x),spec.speed*dt);
      if (!e.hit && gap2(e,p) < spec.radius && feet(p) - e.ground < spec.height) {
        e.hit = true;
        if (p.rooted) { p.rooted = 0; w.stun(e,spec.fold); emit("brace",{ x:e.x,z:e.z }); return; }
        w.hurt(e.dir,"spark");
      }
      if (e.x === end) {
        e.phase = "recover"; e.t = spec.fold;
        const [x,z] = lane.gear; w.startMotor(cellAt(x+.5,z+.5));
        emit("landed", { x:e.x, z:e.z });
      }
      return;
    }
    if (e.phase === "windup") {
      if (e.t <= 0) { e.phase = "charge"; e.hit = false; emit("railDive",{x:e.x,z:e.z}); }
      return;
    }
    if (e.t > 0) return;
    if (!close) { e.phase = "sleep"; return; }
    e.dir = { x: e.x > (lane.from+lane.to)/2 ? -1 : 1, z:0 }; e.flip = e.dir.x < 0;
    e.phase = "windup"; e.t = spec.warning; emit("wings",{x:e.x,z:e.z});
  }

  return {
    step: dive,
    burns: () => true, // it counts as alight, so a pocket of air goes off on it
    guards: (e, blow) => e.armoured || (!blow.plain && !blow.glow && ["windup", "charge"].includes(e.phase)), // in the air, only Afterglow or something other than your own blow gets through
  };
}
