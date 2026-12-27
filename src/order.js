// The order powers are shown in, and which of them get a button. Nothing here knows what any power does.
export const SORTS = ["Element", "Type", "Newest", "Most used", "Mine"], TYPES = ["Fight", "Build", "Move"], MOST = 5;

// powers: data/powers.json. unlocked: oldest first. uses: how often each was used. mine: the player's own order.
export function sorted(ids, sort, { powers, unlocked = ids, uses = {}, mine = [], elementOf = (p) => powers[p].element }) {
  const book = Object.keys(powers), elements = [...new Set(book.map(elementOf))], place = (list, x) => { const i = list.indexOf(x); return i < 0 ? list.length : i; };
  const by = { Element: (p) => place(elements, elementOf(p)), Type: (p) => place(TYPES, powers[p].type), Newest: (p) => -unlocked.indexOf(p), "Most used": (p) => -(uses[p] ?? 0), Mine: (p) => place(mine, p) }[sort] ?? (() => 0);
  return [...ids].sort((a, b) => by(a) - by(b) || book.indexOf(a) - book.indexOf(b));
}
// Up to five powers all stay put. Past that, the first five that work here, and always the chosen one.
export function rowOf(order, works, chosen, most = MOST) {
  if (order.length <= most) return [...order];
  const row = order.filter(works).slice(0, most); if (chosen && !row.includes(chosen)) { row.length = Math.min(row.length, most - 1); row.push(chosen); }
  return row;
}
// Pick one up and put it where another one is.
export function moved(order, from, to) { const out = [...order], at = out.indexOf(to); if (from === to || at < 0 || !out.includes(from)) return out; out.splice(out.indexOf(from), 1); out.splice(at, 0, from); return out; }
// With a heading for each element or type, and none otherwise.
export function grouped(order, sort, { powers, elementOf = (p) => powers[p].element }) {
  const of = { Element: elementOf, Type: (p) => powers[p].type }[sort]; if (!of) return [[null, order]];
  return [...new Set(order.map(of))].map((g) => [g, order.filter((p) => of(p) === g)]);
}
