// What you can hold in your main hand, in the order the swap button goes through them. A browser can't list a folder, so a new one needs a line here.
import { glove } from "./glove.js";
import { sword } from "./sword.js";

export const ITEMS = [sword, glove];
export const makeItems = (w) => Object.fromEntries(ITEMS.map((o) => [o.id, o.make(w)]));
