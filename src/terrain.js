// Everything a level can be made of, in one table. The level reader, the route check, movement, the sword and goals all look here.
// To add an obstacle: give it a row, say which powers open it, then teach rules.js what using that power on it does.
//
// is       the kind of cell it becomes. Left out: its own name
// flow     water with a will of its own. needs: the power that beats it
// hazard   ground that won't let you by. needs: the power that beats it
// solid    "always", or "shut" until something breaks it
// opens    every power it takes to get through something shut. An empty list means the sword is enough. Left out: no power opens it
// setOff   it only falls if two things are brought together beside it, so the route check looks for a spot to do that from
// airy     a sword passes over it, even though you can't
// hides    you can't aim past it
// about    what the level tool says about it
export const TERRAIN = {
  floor: { about: "plain ground" },
  moss: { is: "floor", about: "ground with moss" },
  player: { is: "floor", about: "where you start" },
  enemy: { is: "floor", about: "where an enemy starts" },
  exit: { is: "floor", about: "the way out" },
  rail: { is: "floor", metal: true, about: "floor with metal in it, that carries a spark" },
  gust: { is: "floor", hazard: true, needs: "root", about: "wind that throws you back" },
  quicksand: { is: "floor", hazard: true, needs: "dash", about: "swallows anyone who walks" },
  hollow: { is: "floor", hazard: true, needs: "mark", about: "a drop with no way up. Leave a mark first" },
  water: { about: "for swimming. Needs water_level" },
  stale: { is: "water", flow: true, needs: "bubble", about: "water with no air in it" },
  current: { is: "water", flow: true, needs: "stream", about: "water faster than you can swim" },
  undertow: { is: "water", flow: true, needs: "drift", about: "water that drags you to the bed" },
  pit: { about: "you can fall in, and are put back" },
  gap: { about: "stops you at the edge. Shape bridges up to three in a line" },
  wall: { solid: "always", hides: true, about: "a wall" },
  fire: { solid: "always", airy: true, about: "a flame" },
  coil: { solid: "always", about: "always has a spark in it" },
  motor: { solid: "always", hides: true, about: "wants a spark, and opens the doors it touches" },
  door: { solid: "shut", hides: true, about: "opened by a motor beside it" },
  shutter: { solid: "shut", hides: true, about: "opened by a scene that names it in opens" },
  gate: { solid: "shut", hides: true, opens: ["break"], about: "a metal gate" },
  vine: { solid: "shut", opens: [], about: "a hedge. One swing cuts it" },
  crack: { solid: "shut", hides: true, opens: ["bubble"], setOff: true, about: "a cracked wall. Needs a flame beside it" },
  plug: { solid: "shut", opens: ["press"], about: "a plug of solid stone" },
  timber: { solid: "shut", opens: ["burn", "bubble"], setOff: true, about: "charred boards. Needs solid ground beside them" },
  brittle: { solid: "shut", opens: ["pebble"], setOff: true, about: "a brittle wall. Needs water or a bubble beside it" },
  scald: { solid: "shut", opens: ["transfer"], about: "a gate too hot to touch. Needs water within 3" },
  frozen: { solid: "shut", opens: ["transfer"], about: "a door frozen shut. Needs a fire within 3" },
};
const having = (test) => new Set(Object.keys(TERRAIN).filter((name) => test(TERRAIN[name]))), needed = (trait) => Object.fromEntries(Object.entries(TERRAIN).filter(([, t]) => t[trait]).map(([name, t]) => [name, t.needs]));

export const FLOWS = needed("flow"), HAZARDS = needed("hazard"); // each kind, and the power that beats it
export const SHUT = having((t) => t.solid === "shut"), SOLID = having((t) => t.solid === "always"), SET_OFF = having((t) => t.setOff), HIDES = having((t) => t.hides);
export const STOPS = new Set([...having((t) => t.solid && !t.airy), "study"]); // what a blade can't pass through. Water and gaps are open air

// ---------- powers ----------

// Powers that move bodies about or change what's there, instead of making things. A level can hand these out without anything teaching them.
export const MOVES = new Set(["bubble", "stream", "drift", "root", "dash", "burst", "mark", "press", "burn", "lamp", "pebble", "transfer"]);
// Powers that work with sparks, heat and wire. Like the moves above, a level can hand these out.
export const CHARGED = new Set(["conduct", "wire", "afterglow"]);
export const BUILDS = new Set(["block", "shape", "break"]);
export const GLOOM = "lamp"; // some stretches are too dark to set foot in without this power
export const GIVES = { coil: "spark", fire: "heat" }; // what you can take an element from. A coil always has a spark in it
