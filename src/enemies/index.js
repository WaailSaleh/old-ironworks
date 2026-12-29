// Every kind of enemy. A level turns one on with its id as a key, such as "sparkwing": { ... }. If it names none, it gets the Clinker.
// A browser can't list a folder, so a new enemy needs a line here.
import { brineback } from "./brineback.js";
import { clinker } from "./clinker.js";
import { pitcher } from "./pitcher.js";
import { sparkwing } from "./sparkwing.js";

export const ENEMIES = [clinker, sparkwing, pitcher, brineback];

// Which kind this level has, and its settings. null turns off one that came with the ground floor.
export function enemyOf(data, enemies = ENEMIES) {
  const named = enemies.filter((k) => data[k.id]), kind = named[0] ?? clinker;
  if (named.length > 1) throw new Error(`a level has one kind of enemy, not ${named.map((k) => k.id).join(" and ")}`);
  return { kind, setup: data[kind.id] ?? {} };
}

// What an enemy does if its own file doesn't say.
const PLAIN = (w) => ({
  health: () => w.stats.health,
  burns: () => false, // is it alight, when nothing covers it?
  flames: () => [], // any other fire it has made
  steady: () => false, // does a stun do nothing right now?
  guards: (e) => e.armoured, // does this blow just clang? blow is { plain, glow }
  flinches: (e) => ["chase", "wake"].includes(e.phase), // does a hit interrupt it?
  opensTo: () => "bare", // can Press or Break open it? true, or why not
  uncover() {}, // what happens when they do
  flare() {}, // a pocket goes off: what becomes of its own gas and flame
  pocketHarm: () => undefined, // how much a pocket hurts it, if not the usual
  down() {}, // tidying up as it dies
});
export const makeEnemy = (w, { kind, setup }) => ({ ...PLAIN(w), ...kind.make(w, setup) });
