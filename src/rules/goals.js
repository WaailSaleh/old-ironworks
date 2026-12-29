// What counts as done: the goals, and every condition a level can name.
import { SHUT } from "../terrain.js";
import { within, nearby } from "../cells.js";

export function makeGoals(w) {
  const { state, level, carried, cellAt } = w;

  const closed = () => !!level.exitNeeds && !isMet({ until: level.exitNeeds });

  const met = {
    ...Object.fromEntries([...SHUT].map((kind) => [kind, () => level.cells.some((c) => c.kind === kind && c.broken)])), // gate, vine, plug and the rest: one of them is open
    marked: () => !!state.mark, found: id => state.seen.includes(id),
    hand: (v) => state.hand === v, carry: (v) => w.amount(v) > 0,
    power: (v) => state.unlocked.includes(v), height: (v) => state.highest >= Number(v), column: (v) => state.furthest >= Number(v) || `column:${v}` in state.stats.marks,
    used: (v) => !!state.stats.used?.includes(v),
    bridge: () => level.cells.some((c) => c.bridge), cover: () => state.enemies.every((e) => !(level.cover && e.armoured)),
    open: (v) => { const [c, r] = v.split(",").map(Number); return !!level.cells[r * level.cols + c]?.broken; }, // this door
    in: (v) => within(v, state.player.x, state.player.z), by: (v) => nearby(v, state.player.x, state.player.z), been: (v) => within(v, state.player.x, state.player.z) || `been:${v}` in state.stats.marks,
    seen: (v) => state.seen.includes(v), chosen: () => state.people !== null, done: (v) => !!carried?.done?.includes(v), // another place you've finished
    foe: (v) => { const [c, r] = v.split(",").map(Number); return state.enemies.every((e) => !e.alive || cellAt(e.home.x, e.home.z) !== level.cells[r * level.cols + c]); }, // the enemy that started here is beaten
    enemy: () => state.enemies.every((e) => !e.alive), exit: () => state.mode === "won",
  };
  const isMet = (g) => { const no = g.until[0] === "!", [k, v] = g.until.slice(no ? 1 : 0).split(":"); return !!met[k](v) !== no; };
  const goalNow = () => { const p = state.player, open = level.goals.filter((g) => !isMet(g) && !(g.past ?? []).some((w) => isMet({ until: w })) && (g.needs ?? []).every((w) => isMet({ until: w }))); return open.find((g) => g.close && Math.hypot(g.mark[0] + 0.5 - p.x, g.mark[1] + 0.5 - p.z) < g.close) ?? open[0]; }, // something close by can jump the queue. past: you did it another way, or walked on
    goal = () => goalNow()?.text ?? "";

  return { closed, isMet, goalNow, goal };
}
