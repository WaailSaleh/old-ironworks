// Which way is which once the view has been turned. Quarter turns only: 0 looks north, and each one swings the camera a quarter of the way round.
// On screen, x goes right and z comes towards you. In the world, x goes east and z goes south. At 0 they match.
const COS = [1, 0, -1, 0], SIN = [0, 1, 0, -1], STILL = Math.cos((35 * Math.PI) / 180);

export const toWorld = (v, q) => ({ x: COS[q] * v.x + SIN[q] * v.z, z: COS[q] * v.z - SIN[q] * v.x });
export const toScreen = (v, q) => ({ x: COS[q] * v.x - SIN[q] * v.z, z: SIN[q] * v.x + COS[q] * v.z });

// Turns what the keys or the stick say into a way to walk. If the view turns while you're already walking,
// you carry on the way you were going until you let go or steer, so turning in mid-jump can't throw you in a pit.
export function createSteering() {
  let last = { x: 0, z: 0 }, using = 0, kept = null;
  return (move, q) => {
    const size = Math.hypot(move.x, move.z);
    if (!size) { kept = null; using = q; }
    else if (q !== using) { kept ??= last; if (move.x * kept.x + move.z * kept.z < STILL * size * Math.hypot(kept.x, kept.z)) { kept = null; using = q; } }
    else kept = null;
    last = { x: move.x, z: move.z };
    return toWorld(move, using);
  };
}
