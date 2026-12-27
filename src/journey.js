// The whole trip in one save: what you know, who you chose, and how you left each place.
// A place's own save (see toSave in rules.js) is split in two: what you carry goes with you, and the rest stays there.
import { SAVE_VERSION, readSave } from "./rules.js";

const CARRIED = ["unlocked", "learned", "selected", "uses", "seen"];
const nothing = () => ({ unlocked: [], learned: [], selected: null, uses: {}, seen: [] });

export const newJourney = (start) => ({ schema_version: SAVE_VERSION, here: start.here, known: [...start.known], people: null, carried: nothing(), places: {} });

// known: every place on the map. A place that's gone from the game is forgotten, and the places you start with are always there.
export function readJourney(text, start, places = null) {
  try {
    const j = JSON.parse(text); if (j?.schema_version !== SAVE_VERSION || !j.carried || !j.places) return null;
    const real = (id) => !places || places.includes(id), known = [...new Set([...start.known, ...j.known])].filter(real);
    return { ...newJourney(start), ...j, known, here: known.includes(j.here) ? j.here : start.here, carried: { ...nothing(), ...j.carried } };
  } catch { return null; }
}
// A save from before there was a map held one level and nothing else.
export function fromOldSave(text, levelId, start) { const s = readSave(text, levelId); return s && keepPlace(newJourney(start), s); }

export function keepPlace(journey, save) {
  const carried = { ...journey.carried }, place = { ...save }; for (const k of CARRIED) { carried[k] = save[k]; delete place[k]; }
  return { ...journey, carried, places: { ...journey.places, [save.level]: place } };
}
// What createGame needs to open a level: the save it left behind, if any, and what you bring with you.
export function openPlace(journey, levelId) {
  const place = journey.places[levelId]; return { save: place ? readSave(JSON.stringify({ ...place, ...journey.carried }), levelId) : null, carried: journey.carried };
}
// Do a place over: it's as if you'd just arrived, so you lose what you learned there and keep what you brought.
export function startOver(journey, levelId) {
  const place = journey.places[levelId], places = { ...journey.places }; delete places[levelId]; if (!place) return { ...journey, places };
  const was = place.arrived ?? nothing(), now = journey.carried, arrived = new Set([...was.unlocked, ...was.learned, ...was.seen]), here = new Set([...(place.taught ?? []), ...(place.scenes ?? [])]), stays = (id) => arrived.has(id) || !here.has(id);
  const unlocked = now.unlocked.filter(stays); return { ...journey, places, carried: { unlocked, learned: now.learned.filter(stays), seen: now.seen.filter(stays), uses: Object.fromEntries(Object.entries(now.uses).filter(([p]) => unlocked.includes(p))), selected: unlocked.includes(now.selected) ? now.selected : unlocked[0] ?? null } };
}
