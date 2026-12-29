// Every power. A browser can't list a folder, so a new one needs a line here.
// family: "build" makes or breaks things. "move" and "charged" can't start while something else is moving you.
import { afterglow } from "./afterglow.js";
import { block } from "./block.js";
import { breaking } from "./break.js";
import { bubble } from "./bubble.js";
import { burn } from "./burn.js";
import { burst } from "./burst.js";
import { conduct } from "./conduct.js";
import { dash } from "./dash.js";
import { drift } from "./drift.js";
import { lamp } from "./lamp.js";
import { mark } from "./mark.js";
import { pebble } from "./pebble.js";
import { press } from "./press.js";
import { root } from "./root.js";
import { shape } from "./shape.js";
import { stream } from "./stream.js";
import { transfer } from "./transfer.js";
import { wire } from "./wire.js";

// What a power leaves behind moves on in this order, every step: pockets, charcoal, pebbles, the lamp, heat, live metal, Afterglow. Changing it changes the game.
export const POWERS = [block, shape, breaking, stream, drift, root, dash, burst, mark, press, bubble, burn, pebble, lamp, transfer, wire, conduct, afterglow];
const known = new Map(POWERS.map((p) => [p.id, p]));
export const isPower = (id) => known.has(id), familyOf = (id) => known.get(id)?.family;
export const makePowers = (w) => Object.fromEntries(POWERS.map((p) => [p.id, p.make(w)]));
