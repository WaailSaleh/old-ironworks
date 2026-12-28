// Locally, visit every seed in order. In CI, independent workers take turns.
export function* seeds(limit, index = Number(process.env.SEED_INDEX ?? 0), count = Number(process.env.SEED_COUNT ?? 1)) {
  if (!Number.isInteger(count) || count < 1 || !Number.isInteger(index) || index < 0 || index >= count) throw new Error("Invalid seed partition");
  for (let seed = index + 1; seed <= limit; seed += count) yield seed;
}
