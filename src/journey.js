// The whole trip in one save: what you know, who you chose, and how you left each place.
// A place's own save (see toSave in rules.js) is split in two: what you carry goes with you, and the rest stays there.
import { SAVE_VERSION, readSave } from "./rules.js";

const CARRIED = ["unlocked", "learned", "selected", "uses", "seen", "inventory"];
const nothing = () => ({ unlocked: [], learned: [], selected: null, uses: {}, seen: [], inventory: {} });

export const newJourney = (start) => ({ schema_version: SAVE_VERSION, here: start.here, known: [...start.known], people: null, carried: nothing(), places: {} });

// Only what makes sense is kept, so a damaged save can't stop the game from starting. powers: every power there is. createGame checks the counts in inventory, because it knows how much you can hold.
function clean(c, powers) {
  const words = (v) => (Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === "string"))] : []), unlocked = words(c?.unlocked).filter((p) => !powers || powers.includes(p)), uses = c?.uses && typeof c.uses === "object" ? c.uses : {};
  return { unlocked, learned: words(c?.learned), seen: words(c?.seen), selected: unlocked.includes(c?.selected) ? c.selected : unlocked[0] ?? null, uses: Object.fromEntries(Object.entries(uses).filter(([p, n]) => unlocked.includes(p) && Number.isFinite(n))), inventory: object(c?.inventory) ? c.inventory : {} };
}
const object = (v) => !!v && typeof v === "object" && !Array.isArray(v);

// known: every place on the map. A place that's gone from the game is forgotten, and the places you start with are always there.
export function readJourney(text, start, places = null, powers = null) {
  try {
    const j = JSON.parse(text), old = j?.schema_version === 2; if ((!old && j?.schema_version !== SAVE_VERSION) || !object(j.carried) || !object(j.places)) return null;
    const real = (id) => !places || places.includes(id), known = [...new Set([...start.known, ...(Array.isArray(j.known) ? j.known : [])])].filter(real);
    const upToDate = (p) => (old && p.schema_version === 2 ? { ...p, schema_version: SAVE_VERSION } : p); // or readSave would take a place for an old save later on, and empty your inventory
    return { ...newJourney(start), ...j, schema_version: SAVE_VERSION, people: typeof j.people === "string" ? j.people : null, known, here: known.includes(j.here) ? j.here : start.here, carried: clean(j.carried, powers), places: Object.fromEntries(Object.entries(j.places).filter(([, p]) => object(p)).map(([id, p]) => [id, upToDate(p)])) };
  } catch { return null; }
}
// A save from before there was a map held one level and nothing else. here: that level's place on the map, so you carry on where you were.
export function fromOldSave(text, levelId, start, powers = null, here = start.here) { const s = readSave(text, levelId), trip = s && keepPlace({ ...newJourney(start), here, known: [...new Set([...start.known, here])] }, s); return trip && { ...trip, carried: clean(trip.carried, powers) }; }

// chart: the map. Finishing a place can show you the way to others.
export function keepPlace(journey, save, chart = null) {
  const carried = { ...journey.carried }, place = { ...save }; for (const k of CARRIED) { carried[k] = save[k]; delete place[k]; }
  delete place.people; const next = { ...journey, carried, people: save.people ?? journey.people, places: { ...journey.places, [save.level]: place } }; return chart ? showPlaces(next, chart) : next;
}
// What a place has shown you the way to: some once it's finished, and some as soon as you've had a certain talk there.
export function opened(place, journey) { return !place ? [] : [...(journey.places[place.level]?.done ? place.opens ?? [] : []), ...Object.entries(place.opens_after ?? {}).filter(([scene]) => journey.carried.seen.includes(scene)).flatMap(([, ids]) => ids)]; }
export const showPlaces = (journey, chart) => ({ ...journey, known: [...new Set([...journey.known, ...chart.places.flatMap((p) => opened(p, journey))])] });
// What createGame needs to open a level: the save it left behind, if any, and what you bring with you.
export function openPlace(journey, levelId) {
  const place = journey.places[levelId]; return { save: place ? readSave(JSON.stringify({ ...place, ...journey.carried, people: journey.people }), levelId) : null, carried: { ...journey.carried, people: journey.people, done: Object.entries(journey.places).filter(([, p]) => p.done).map(([id]) => id) } };
}
// Do a place over: it's as if you'd just arrived, so you lose what you learned there and keep what you brought. You keep everything in your inventory, wherever it came from.
export function startOver(journey, levelId) {
  const place = journey.places[levelId], places = { ...journey.places }; delete places[levelId]; if (!place) return { ...journey, places };
  const was = place.arrived ?? nothing(), now = journey.carried, arrived = new Set([...was.unlocked, ...was.learned, ...was.seen]), here = new Set([...(place.taught ?? []), ...(place.scenes ?? [])]), stays = (id) => arrived.has(id) || !here.has(id);
  const unlocked = now.unlocked.filter(stays); return { ...journey, places, carried: { unlocked, inventory: now.inventory, learned: now.learned.filter(stays), seen: now.seen.filter(stays), uses: Object.fromEntries(Object.entries(now.uses).filter(([p]) => unlocked.includes(p))), selected: unlocked.includes(now.selected) ? now.selected : unlocked[0] ?? null } };
}
