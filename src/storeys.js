// A building travels as one place. Its inventory, lessons and conversations follow
// the player. The changes to the machinery, enemies and ground stay on each floor.
const local = ["blocks", "bridges", "broken", "enemies", "mark", "drawn", "lit"];

const pick = (from, keys) => Object.fromEntries(keys.map(k => [k, from[k]]));

export function storey(source, save, preview, id) {
  const levels = [source, ...(source.upper ?? [])];
  const requested = save?.floor ?? preview?.floor;
  const index = Number.isInteger(requested) && levels[requested] ? requested : 0;
  const level = { ...source, ...levels[index], id, exit_needs: levels[index].exit_needs };
  delete level.upper;
  if (preview) {
    level.test_room = true;
    level.powers = preview.powers ?? source.brings;
  }
  if (source.upper) {
    level.building = { floor: index, focus: level.lesson, prefer: level.prefer, practice: level.practice, names: levels.map(f => f.deck), visits: levels.flatMap(f => f.scenes.filter(s => s.find).map(s => [s.id, s.find])), express: !!preview?.express };
  }
  return level;
}

export function packFloor(level, before, now) {
  if (!level.building) return now;
  const floor = level.building.floor;
  const rooms = { ...before?.rooms, [floor]: pick(now, local) };
  return { ...now, floor, rooms, arrived: before?.arrived ?? now.arrived,
    scenes: [...new Set([...(before?.scenes ?? []), ...now.scenes])],
    taught: [...new Set([...(before?.taught ?? []), ...now.taught])] };
}

// Select a real landing, even for express trips from the playtest menu.
export function ride(source, save, to) {
  const target = [source, ...source.upper][to];
  if (!target || to === save.floor) return save;
  const stop = target.lifts.find(l => l.to === save.floor) ?? target.lifts[0];
  const [x,z] = stop.land, spot = { x, z };
  const fresh = { blocks: [], bridges: [], broken: [], enemies: [], mark: null, drawn: {}, lit: false };
  return { ...save, ...fresh, ...save.rooms[to], floor: to, player: { ...spot, hearts: save.player.hearts },
    checkpoint: spot, talk: null, study: null };
}
