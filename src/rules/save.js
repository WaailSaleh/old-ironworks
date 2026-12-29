// Saving, and picking up where a save left off.
import { HALF_BLOCK } from "../routes.js";
import { doorsOf } from "../cells.js";
import { GLOOM } from "../terrain.js";

export const SAVE_VERSION = 4; // 2: powers carry between places, and a lesson or a talk is saved halfway. 3: inventory. 4: hand and patch yields

export function makeSave(w) {
  const { state, level, kinds, M, cellAt, top } = w;

  function toSave() {
    const list = (key) => level.cells.filter((c) => c[key]).map((c) => c.i);
    const back = { hearts: M.player.hearts }, at = state.mode === "won" ? { ...(level.back ?? level.start), ...back } : state.mode === "dead" ? { ...state.checkpoint, ...back } : { ...w.spot(), hearts: state.player.hearts }; // finished: next time, you walk in at the start
    const t = state.study, q = t?.question;
    return structuredClone({
      schema_version: SAVE_VERSION, level: level.id, done: state.done || state.mode === "won", unlocked: state.unlocked, learned: state.learned, selected: state.selected, uses: state.uses, seen: state.seen, inventory: state.inventory, mark: state.mode === "won" ? null : state.mark, people: state.people, picks: state.picks, arrived: state.arrived, taught: level.studies.flatMap((o) => [o.layer.power, ...o.layer.facts.map((f) => f.id)]), scenes: level.scenes.flatMap((o) => (o.finale ? [o.id, `${o.id}.read`] : [o.id])),
      highest: state.highest, blocks: state.blocks, bridges: list("bridge"), broken: level.cells.filter((c) => c.broken || c.wilt !== undefined || c.char !== undefined).map((c) => c.i), enemies: state.enemies.map((e) => ({ alive: e.alive, armoured: e.armoured, hp: e.hp, ...(e.burst && { burst: true }) })), player: at, checkpoint: state.mode === "won" ? { ...(level.back ?? level.start) } : state.checkpoint, stats: state.stats,
      study: t && { name: t.name, phase: t.phase, queue: t.queue, asked: t.asked, question: q && { id: q.id, order: q.order, picked: q.picked } }, talk: state.talk && { scene: state.talk.scene.id, line: state.talk.line, picked: state.talk.picked },
      ...(level.glove && { hand: state.hand, drawn: state.drawn }),
      ...(state.lit && { lit: true }), // only there while your lamp is on
    });
  }
  function isWhole(s) {
    const number = Number.isFinite, words = (v) => Array.isArray(v) && v.every((x) => typeof x === "string"), cells = (v) => Array.isArray(v) && v.every((i) => level.cells[i]), spotOk = (p) => p && number(p.x) && number(p.z) && !!cellAt(p.x, p.z);
    return cells(s.blocks) && cells(s.bridges) && cells(s.broken) && [s.unlocked, s.learned, s.seen].every(words) && (s.selected === null || s.unlocked.includes(s.selected)) && !!s.uses && typeof s.uses === "object" && number(s.highest)
      && Array.isArray(s.enemies) && s.enemies.length <= state.enemies.length && s.enemies.every((e) => e && number(e.hp)) && spotOk(s.player) && s.player.hearts > 0 && spotOk(s.checkpoint) && !!s.stats && typeof s.stats === "object";
  }
  function lessonIsWhole(t, facts) { // an unfinished lesson that can't be picked up again is dropped, and nothing else
    const q = t.question && facts.flatMap((f) => f.questions).find((o) => o.id === t.question.id), ids = facts.map((f) => f.id);
    return ["tests", "review", "unlocked"].includes(t.phase) || (t.phase === "quiz" && q && Array.isArray(t.queue) && t.queue.every((id) => ids.includes(id)) && !!t.asked && [...(t.question.order ?? [])].sort().join() === q.options.map((_, i) => i).join());
  }
  function restore(from) {
    const s = structuredClone(from);
    if (level.glove && (!level.gloveAfter || s.seen?.includes(level.gloveAfter)) && s.hand === "glove") state.hand = "glove";
    for (const patch of level.patches) for (const [id, stock] of Object.entries(patch.stock)) {
      const n = s.drawn?.[patch.id]?.[id];
      if (Number.isInteger(n) && n > 0) (state.drawn[patch.id] ??= {})[id] = Math.min(n, Math.floor(stock * M.gather.share));
    }
    s.blocks = s.blocks.filter((i) => level.cells[i].height + HALF_BLOCK + M.player.tall <= level.cells[i].roof); // from before there was a roof there
    for (const i of s.blocks) level.cells[i].block = true;
    for (const i of s.bridges) level.cells[i].bridge = true;
    for (const i of s.broken) level.cells[i].broken = level.cells[i].kind !== "coil"; // a coil never runs out
    for (const c of level.cells) if (c.kind === "motor" && c.broken) for (const d of doorsOf(level, c)) d.broken = true; // a running motor always has its door open
    Object.assign(state, { unlocked: s.unlocked, learned: s.learned, selected: s.selected, uses: s.uses, seen: s.seen, inventory: fitCounts(s.inventory, kinds, M.carry), arrived: s.arrived ?? state.arrived, done: s.done, highest: s.highest, blocks: s.blocks, checkpoint: s.checkpoint, stats: { ...state.stats, ...s.stats } });
    state.people = typeof s.people === "string" ? s.people : null; state.picks = Array.isArray(s.picks) ? s.picks.filter((k) => level.choosing?.peoples[k]) : [];
    const k = s.mark; state.mark = k && Number.isFinite(k.x) && Number.isFinite(k.z) && w.markable({ ...cellAt(k.x, k.z), block: false }) ? { x: k.x, z: k.z } : null; // a mark that makes no sense is dropped, and nothing else. One with a block raised on it since is fine: you land on top
    s.enemies.forEach((e, i) => { const to = state.enemies[i]; for (const k of ["alive", "armoured"]) if (typeof e[k] === "boolean") to[k] = e[k]; to.hp = e.hp; to.burst = e.burst === true; }); // only what a save writes. Anything else in there, such as gas or a flame, is dropped
    Object.assign(state.player, s.player);
    state.player.ground = top(cellAt(s.player.x, s.player.z)); state.player.swim = cellAt(s.player.x, s.player.z).wet; state.player.firm = { x: s.player.x, z: s.player.z }; state.furthest = Math.floor(s.player.x);
    state.lit = s.lit === true && state.unlocked.includes(GLOOM); w.seeAround();
    const found = s.study && level.studies.find((o) => o.name === s.study.name), lesson = found && lessonIsWhole(s.study, found.layer.facts) ? found : null, scene = s.talk && level.scenes.find((o) => o.id === s.talk.scene);
    if (lesson) { // you left in the middle of a lesson: pick it up at the same question, with the options in the same places
      const { name, phase, queue, asked, question: k } = s.study, facts = lesson.layer.facts, fact = k && facts.find((f) => f.questions.some((q) => q.id === k.id));
      state.study = { name, layer: lesson.layer, x: lesson.x, z: lesson.z, phase, queue, asked, question: fact ? w.put(fact, fact.questions.find((q) => q.id === k.id), k.order, k.picked) : null }; state.mode = "study"; state.near = lesson;
    } else if (scene?.lines[s.talk.line]) { state.talk = { scene, line: s.talk.line, picked: s.talk.picked ?? [] }; state.mode = "talk"; }
  }

  return { toSave, isWhole, restore };
}

// How much of each material a save says you carry. A count that makes no sense is dropped.
// If the rest add up to more than you can hold, they're dealt out again, one of each in turn, until you're full: small amounts are kept whole, and the big ones are cut.
export function fitCounts(counts, kinds, most) {
  const good = kinds.filter((id) => counts && Object.hasOwn(counts, id) && Number.isInteger(counts[id]) && counts[id] >= 0), kept = Object.fromEntries(good.map((id) => [id, 0]));
  for (let left = most, some = true; left > 0 && some; ) { some = false; for (const id of good) if (left > 0 && kept[id] < counts[id]) { kept[id]++; left--; some = true; } }
  return kept;
}

// A save is only used if it's for this level. Older ones are brought up to date.
export function readSave(text, levelId) {
  try {
    const s = JSON.parse(text); if (s?.level !== levelId) return null;
    if (s.schema_version === 1) return { ...s, schema_version: SAVE_VERSION, done: false, uses: {}, seen: [], inventory: {}, arrived: null, study: null, talk: null };
    if (s.schema_version === 2) return { ...s, schema_version: SAVE_VERSION, inventory: {} };
    if (s.schema_version === 3) return { ...s, schema_version: SAVE_VERSION };
    return s.schema_version === SAVE_VERSION ? s : null;
  } catch { return null; }
}
