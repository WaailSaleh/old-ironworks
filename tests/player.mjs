// A scripted player. It only looks at the game state and says what it wants to do next,
// so the same player can drive the rules directly (fast) or a real keyboard and mouse (true to life).

const STUDY_AT = 1.02;
const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

function walkTo(game, to, close = 0.12) {
  const p = game.state.player;
  if (near(p, to) < close) return null;
  const goal = game.cellAt(to.x, to.z), from = game.cellAt(p.x, p.z);
  if (goal === from) return { x: to.x - p.x, z: to.z - p.z };
  const came = new Map([[goal.i, null]]), todo = [goal];
  for (const cell of todo) {
    if (cell === from) break;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = game.cellAt(cell.x + dx, cell.z + dz); if (n && !came.has(n.i) && !game.solid(n) && game.top(cell) - game.top(n) <= game.metrics.world.climb + 1e-6) { came.set(n.i, cell); todo.push(n); } }
  }
  const next = came.get(from.i);
  if (!next) return undefined; // no way there
  // Line up with the next cell before crossing into it, so corners don't catch.
  const dx = next.x - p.x, dz = next.z - p.z, across = Math.abs(next.x - from.x) > 0.5 ? "z" : "x";
  if (across === "z" && Math.abs(dz) > 0.16) return { x: 0, z: dz };
  if (across === "x" && Math.abs(dx) > 0.16) return { x: dx, z: 0 };
  return { x: Math.abs(dx) > 0.05 ? dx : 0, z: Math.abs(dz) > 0.05 ? dz : 0 };
}

// Go anywhere the level check says an ordinary player can: walk, jump or swim there, one move at a time.
function travel(game, to, memo) {
  const p = game.state.player, here = game.cellAt(p.x, p.z), goal = game.cellAt(to.x, to.z), toward = (at) => ({ x: Math.abs(at.x - p.x) > 0.06 ? at.x - p.x : 0, z: Math.abs(at.z - p.z) > 0.06 ? at.z - p.z : 0 });
  if (p.lost) return { wait: true };
  if (p.grab || (p.air && !p.swim)) return { move: { ...toward(memo.leap ?? here), jump: true } };
  memo.leap = null;
  if (here === goal) return { move: { ...toward(to), jump: p.swim } };
  if (memo.plan?.here === here && memo.plan.goal === goal) return moveTo(game, here, memo.plan.next, memo);
  const cost = new Map([[here, 0]]), came = new Map(), todo = [here];
  while (todo.length) {
    const cell = todo.sort((a, b) => cost.get(a) - cost.get(b)).shift(); if (cell === goal) break;
    for (const n of game.ways(cell)) { const far = Math.abs(n.c - cell.c) + Math.abs(n.r - cell.r), c = cost.get(cell) + (walks(game, cell, n) ? 1 : far + 2); if (c < (cost.get(n) ?? Infinity)) { cost.set(n, c); came.set(n, cell); todo.push(n); } }
  }
  if (!came.has(goal)) return { stuck: `can't get to ${to.x}, ${to.z} from ${here.c}, ${here.r}` };
  let next = goal; while (came.get(next) !== here) next = came.get(next);
  memo.plan = { here, goal, next };
  return moveTo(game, here, next, memo);
}
const walks = (game, a, b) => Math.abs(a.c - b.c) + Math.abs(a.r - b.r) === 1 && (a.wet || game.top(b) - game.top(a) <= game.metrics.world.climb + 1e-6);
export function moveTo(game, here, next, memo) {
  const p = game.state.player, dir = { x: Math.sign(next.c - here.c), z: Math.sign(next.r - here.r) }, side = dir.x ? "z" : "x", along = dir.x ? "x" : "z";
  if (Math.abs(here[side] - p[side]) > 0.12) return { move: { x: 0, z: 0, [side]: here[side] - p[side], jump: here.wet } };
  if (walks(game, here, next)) return { move: { ...dir, jump: here.wet } }; // in water, hold it all the way across
  const left = 0.5 - (p[along] - here[along]) * dir[along], blocked = game.top(game.cellAt(here.x + dir.x, here.z + dir.z)) > game.top(here); // how far to the edge
  if (left > (blocked ? game.metrics.player.radius + 0.1 : 0.13)) return { move: dir };
  if (p.holding) return { move: { x: 0, z: 0 } }; // let go first, or it isn't a new press
  memo.leap = next; return { move: { ...dir, jump: true } };
}

// Get up a one-step ledge: raise a block at its foot, then walk up.
function climb(game, height) {
  const { level, state } = game, around = (c) => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, z]) => game.cellAt(c.x + x, c.z + z)), low = (n) => n?.kind === "floor" && n.height === height - 1;
  const ledge = level.cells.find((c) => c.kind === "floor" && c.height === height && around(c).some(low)), foot = around(ledge).find(low);
  if (ledge.block) { const move = walkTo(game, { x: foot.x - (ledge.x - foot.x), z: foot.z - (ledge.z - foot.z) }, 0.3); return move ? { move } : { use: "block", at: ledge }; } // someone raised the ledge itself: undo that
  if (foot.block) return (walkTo(game, ledge) ? null : unstack(game)) ?? { move: walkTo(game, ledge) ?? { x: ledge.x - foot.x, z: ledge.z - foot.z } };
  const move = walkTo(game, { x: foot.x - (ledge.x - foot.x), z: foot.z - (ledge.z - foot.z) }); return move ? { move } : (move === undefined && unstack(game)) || { use: "block", at: ledge };
}

// A stack too high to walk up is in the way. Go up to it: one more Block brings a full one down.
function unstack(game) {
  const { state, level } = game, p = state.player; if (!state.unlocked.includes("block")) return null;
  for (const c of [...new Set(state.blocks)].map((i) => level.cells[i]).filter((o) => o.block > 1 && o !== game.cellAt(p.x, p.z)).sort((a, b) => near(a, p) - near(b, p))) {
    if (near(c, p) < game.metrics.powers.block.reach - 0.5) return state.cool > 0 ? { wait: true } : { use: "block", at: { x: c.x, z: c.z } };
    const move = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, z]) => walkTo(game, { x: c.x + x, z: c.z + z })).find(Boolean); if (move) return { move };
  }
  return null;
}

// Returns one of: { talk: which answer, or null }, { move }, { use: power, at }, { swing: at }, { press: key }, { wait: true }, { stuck: why }
export function decide(game, { missFirst = 0, dodge = true, seen = null, memo = {}, picks = null } = {}) {
  const { state, level } = game, p = state.player;
  if (state.mode === "study") {
    const s = state.study;
    if (s.phase === "tests") { const left = game.testsLeft()[0]; return left ? { test: s.layer.facts.indexOf(left) } : { next: true }; }
    if (s.phase === "quiz") { if (s.question.picked !== null) return { next: true }; const wrong = state.stats.wrong < missFirst; return { answer: wrong ? (s.question.right + 1) % 4 : s.question.right }; }
    return { next: true };
  }
  if (state.mode === "talk") return { talk: game.lineNow().choices ? picks?.[state.picks.length] ?? 1 : null };
  if (state.mode !== "play") return { wait: true };
  if (level.choosing) return ashore(game, memo);
  if (level.cells.some((c) => c.flow)) return swimOut(game, memo);
  if (level.given.includes("mark")) return tryCarbon(game, memo);
  if (level.given.includes("lamp")) return downTheMine(game, memo);
  if (level.hooks.length) return tryWires(game, memo);
  if (level.given.includes("root")) return tryMoves(game, memo);
  if (!level.studies.length && !state.unlocked.length) return travel(game, level.exit, memo);
  const go = (to, then, close) => { const move = walkTo(game, to, close); return move === undefined ? unstack(game) ?? (game.cellAt(p.x, p.z).height < 1 && state.unlocked.includes("block") ? climb(game, 1) : { stuck: `can't get to ${to.x}, ${to.z}` }) : move ? { move } : then; };
  const goal = level.goals.find((g) => g.text === game.goal())?.until ?? "exit", [kind, value] = goal.split(":");
  const foe = state.enemies.find((e) => e.alive), awake = foe && foe.phase !== "sleep" && foe.phase !== "return";

  const phase = seen ?? foe?.phase; // what the player has had time to notice
  if (awake && dodge && (["swell", "spark", "ignite"].includes(phase) || foe.gas.some((g) => g.burn > 0))) { // get out of its gas before it lights, then stay out
    const x = p.x - foe.x, z = p.z - foe.z, along = x * foe.dir.x + z * foe.dir.z, off = x * -foe.dir.z + z * foe.dir.x;
    if (along > 0 && Math.abs(off) < 1.05) { memo.aside ??= [1, -1].map((s) => ({ x: -foe.dir.z * s, z: foe.dir.x * s })).sort((a, b) => roomFor(game, b) - roomFor(game, a))[0]; return { move: memo.aside }; }
    return near(p, foe) < 1.7 && state.swung <= 0 ? { swing: { x: foe.x, z: foe.z } } : { wait: true };
  }
  memo.aside = null;
  if (awake && dodge && (phase === "windup" || phase === "charge")) { // step sideways out of its line, towards open ground, and don't change your mind
    if (!memo.side) {
      const sides = [{ x: -foe.dir.z, z: foe.dir.x }, { x: foe.dir.z, z: -foe.dir.x }].map((v) => ({ v, room: roomFor(game, v) })).sort((a, b) => b.room - a.room);
      memo.same = memo.from && near(memo.from, foe) < 0.3 ? memo.same + 1 : 0; memo.from = { x: foe.x, z: foe.z }; // it hasn't moved, so this is the same dodge again: after a few, go the other way or you'll circle forever
      memo.side = sides[memo.same >= 3 && memo.same % 2 ? 1 : 0].v;
    }
    return { move: memo.side };
  }
  memo.side = null;
  if (foe && state.unlocked.includes("break") && (awake || kind === "enemy")) { // fight
    const d = near(p, foe);
    if (foe.armoured) return d < 4 ? (state.cool <= 0 ? { use: "break", at: foe } : { wait: true }) : go(foe, { wait: true }, 3.5);
    if (d < 1.7) return state.swung <= 0 ? { swing: { x: foe.x, z: foe.z } } : { wait: true };
    return go(foe, { move: { x: foe.x - p.x, z: foe.z - p.z } }, 1.4);
  }
  if (kind === "power") {
    const s = level.studies.find((o) => o.layer.power === value), stand = { x: s.x, z: s.z + STUDY_AT };
    if (state.near === s) return { study: true };
    return go(stand, { study: true });
  }
  if (kind === "height") return climb(game, Number(value));
  if (kind === "been") { // a ledge that takes a stack: stand at its foot, and ride up until you can step off
    const foot = level.cells[level.goals.find((g) => g.until === goal).mark.reduce((c, r) => r * level.cols + c)], ledge = game.cellAt(foot.x, foot.z - 1), move = walkTo(game, foot);
    if (game.cellAt(p.x, p.z) !== foot) return move ? { move } : unstack(game) ?? { stuck: "can't get to the foot of the tall ledge" };
    if (game.top(ledge) - game.top(foot) <= game.metrics.world.climb) return { move: { x: 0, z: -1 } };
    return move ? { move } : state.cool > 0 ? { wait: true } : { use: "block", at: { x: ledge.x, z: ledge.z } };
  }
  if (kind === "bridge") {
    const gap = level.cells.filter((c) => c.kind === "gap" && game.cellAt(c.x - 1, c.z).kind === "floor").sort((a, b) => near(a, p) - near(b, p))[0], bank = { x: gap.x - 1, z: gap.z };
    return go(bank, { use: "shape", at: gap });
  }
  if (kind === "gate") {
    const gate = level.cells.find((c) => c.kind === "gate" && !c.broken), stand = { x: gate.x, z: gate.z + 2 };
    return go(stand, { use: "break", at: gate });
  }
  if (kind === "exit") return go(level.exit, { move: { x: 0, z: -1 } });
  return { wait: true };
}
// Waking up under water: learn each thing, then use it on the water that's in the way.
function swimOut(game, memo) {
  const { state, level } = game, p = state.player, goal = game.goalNow(), [kind, value] = goal.until.split(":"), use = (power, at) => (state.cool > 0 ? { wait: true } : { use: power, at });
  if (p.lost || p.dash || p.push) return { wait: true };
  const lesson = kind === "power" && level.studies.find((o) => o.layer.power === value); if (lesson && state.near === lesson) return { study: true };
  if (kind === "used") return use(value, { x: p.x, z: p.z });
  if (kind === "vine") { const at = level.cells[goal.mark[1] * level.cols + goal.mark[0]]; if (near(p, at) > 1.4) return travel(game, { x: at.x - 1, z: at.z }, memo); return state.swung > 0 ? { wait: true } : { swing: { x: at.x, z: at.z } }; }
  const here = game.cellAt(p.x, p.z).flow, ahead = game.cellAt(p.x + 0.9, p.z)?.flow, at = (flow, power) => state.unlocked.includes(power) && (here === flow || ahead === flow);
  if (at("stale", "bubble") && p.bubble < 2) return use("bubble", { x: p.x, z: p.z });
  if (at("undertow", "drift") && p.drift < 0.5) return here ? { ...use("drift", { x: p.x + 1, z: p.z }) } : game.feet(p) > level.water - 1 ? use("drift", { x: p.x + 1, z: p.z }) : { move: { x: 0, z: 0, jump: true } };
  if (at("current", "stream") && !p.holding && state.cool <= 0) return { use: "stream", at: { x: p.x + 1, z: p.z } };
  if (at("current", "stream")) return { move: { x: 1, z: 0 } };
  return travel(game, lesson ? { x: lesson.x, z: lesson.z + 1 } : kind === "column" ? { x: Number(value) + 0.5, z: 3.5 } : level.exit, memo);
}
// Washed up: answer the stranger, hold on in the wind, slide over the quicksand, and get up the terrace.
function ashore(game, memo) {
  const { state, level } = game, p = state.player, goal = game.goalNow() ?? { until: "exit" }, [kind, value] = goal.until.split(":"), here = game.cellAt(p.x, p.z), wind = game.wind(), calm = !wind.blowing && !wind.soon, mark = goal.mark && level.cells[goal.mark[1] * level.cols + goal.mark[0]];
  if (p.lost || p.dash || p.push || p.leap) return { wait: true };
  if (p.rooted) return calm && !p.holding ? { move: { x: 0, z: 0, jump: true } } : { wait: true };
  if (here.hazard === "gust" && !calm && !p.air && state.unlocked.includes("root")) return state.cool <= 0 ? { use: "root", at: { x: p.x, z: p.z } } : { wait: true };
  const foot = value === "oasis.reveal" && game.cellAt(mark.x + 1, mark.z); // up, then over
  if (foot) {
    if (p.air && !here.hazard) return { move: { x: game.feet(p) > game.top(mark) ? mark.x - p.x : 0, z: 0, jump: true } };
    if (game.top(here) === game.top(mark)) return { wait: true };
    if (here === foot && Math.abs(p.z - foot.z) <= 0.2) return state.cool <= 0 ? { use: "burst", at: { x: p.x, z: p.z } } : { wait: true };
  }
  const lesson = kind === "power" && level.studies.find((o) => o.layer.power === value); if (lesson && state.near === lesson) return { study: true };
  const person = goal.over && level.people.reduce((a, b) => (near(a, mark) < near(b, mark) ? a : b)); if (person && near(p, person) < 1.8) return { wait: true };
  const [c0, r0, c1, r1] = value?.split(",").map(Number) ?? [], area = kind === "been" && level.cells.filter((c) => c.c >= c0 && c.c <= c1 && c.r >= r0 && c.r <= r1 && !game.solid(c)).sort((a, b) => near(a, mark) - near(b, mark))[0], want = travel(game, foot ? foot : lesson ? { x: lesson.x, z: lesson.z + 1 } : person ? { x: person.x - 1.1, z: person.z + 0.2 } : area ? area : kind === "seen" && mark ? mark : level.exit, memo), next = memo.plan?.next;
  if (next?.hazard === "gust" && !here.hazard && !calm) return { wait: true };
  if (next && !p.air && (here.hazard === "quicksand" || next.hazard === "quicksand")) { const dir = { x: next.c - here.c, z: next.r - here.r }; if (!here.hazard && want.move && Math.abs(want.move.x * dir.z + want.move.z * dir.x) > 0.01) return want; return state.cool <= 0 && (here.hazard || p.look.x * dir.x + p.look.z * dir.z > 0.9) ? { use: "dash", at: { x: p.x + dir.x, z: p.z + dir.z } } : { move: dir }; }
  return want;
}
// In the dark, then past whoever is on the way: light the lamp, and use each power where its hint points.
function downTheMine(game, memo) {
  const { state, level } = game, p = state.player, goal = game.goalNow(), [kind, value] = goal.until.split(":"), mark = goal.mark && level.cells[goal.mark[1] * level.cols + goal.mark[0]], use = (power, at) => (state.cool > 0 ? { wait: true } : { use: power, at });
  if (p.lost || p.push || p.air) return p.lost || p.push ? { wait: true } : travel(game, mark, memo);
  const foe = state.enemies.filter((e) => e.alive && !["sleep", "return"].includes(e.phase) && !game.cellAt(e.x, e.z).gloom && near(e, p) < 4).sort((a, b) => near(a, p) - near(b, p))[0];
  if (foe && !game.cellAt(p.x, p.z).gloom) {
    if (["windup", "charge"].includes(foe.phase)) { memo.side ??= [{ x: -foe.dir.z, z: foe.dir.x }, { x: foe.dir.z, z: -foe.dir.x }].sort((a, b) => roomFor(game, b) - roomFor(game, a))[0]; return { move: memo.side }; }
    memo.side = null; if (near(p, foe) < 1.7) return state.swung > 0 ? { wait: true } : { swing: { x: foe.x, z: foe.z } }; const move = walkTo(game, foe, 1.4); if (move) return { move };
  }
  if (kind === "scald" && state.link) { const foe = state.enemies.find((e) => e.alive && near(e, p) < 4.5 && !game.cellAt(e.x, e.z).gloom); return use("transfer", foe ?? { x: 31.5, z: 4.5 }); }
  const from = (x, then) => { // stand here, look right, then do it
    const spot = { x, z: mark.z }, off = Math.max(Math.abs(p.x - x), Math.abs(p.z - mark.z)); if (off > 0.4) memo.back = true; else if (off < 0.1) memo.back = false; // walk all the way back, or you'd turn round at the edge for ever
    return memo.back ? travel(game, spot, memo) : p.look.x < 0.9 ? { move: { x: 1, z: 0 } } : then();
  };
  if (value === "lamp") return near(p, mark) > 0.4 ? travel(game, mark, memo) : use("lamp", { x: p.x + 1, z: p.z });
  if (!state.lit && game.ready("lamp") && p.x < level.gloomy[0].x) return use("lamp", { x: p.x + 1, z: p.z }); // it went out on the way back
  if (kind === "column") return travel(game, mark, memo);
  if (value === "splosh") return from(18.5, () => use("pebble", mark)); // into the puddle, from where it can't reach you
  const wet = { x: 27.5, z: 3.5 }; if (value === "kept") return from(24.5, () => (state.pebbles.length || state.pockets.some((k) => k.age < 0.4) ? { wait: true } : use(state.pockets.length ? "pebble" : "bubble", wet)));
  if (kind === "brittle") return from(24.5, () => (state.pebbles.length ? { wait: true } : use("pebble", wet))); // pops the one that's waiting
  if (kind === "scald") return from(30.5, () => use("transfer", { x: 32.5, z: 3.5 }));
  if (kind === "frozen") return from(35.5, () => use("transfer", state.link ? { x: 38.5, z: 3.5 } : { x: 37.5, z: 2.5 }));
  return travel(game, level.exit, memo);
}
// A room full of moves: use each one where its hint points, then get past the enemy by rooting it.
function tryMoves(game, memo) {
  const { state, level } = game, p = state.player, goal = game.goalNow(), [kind, power] = goal.until.split(":"), foe = state.enemies.find((e) => e.alive), wet = power === "bubble" || power === "stream";
  if (p.lost || p.dash || p.leap || p.push) return { wait: true };
  if (p.rooted) return p.holding ? { wait: true } : { move: { x: 0, z: 0, jump: true } };
  if (foe && !p.air && !p.swim && foe.phase !== "stagger" && near(p, foe) < 4.4) return state.cool <= 0 ? { use: "root", at: foe } : { wait: true };
  if (kind === "vine" || kind === "crack") { // stand back, then send a pocket at it
    const at = level.cells[goal.mark[1] * level.cols + goal.mark[0]], stand = level.cells[goal.mark[1] * level.cols + goal.mark[0] - 3];
    if (p.air || p.swim || near(p, stand) > 0.3) return travel(game, stand, memo);
    return state.cool > 0 || state.pockets.length ? { wait: true } : { use: "bubble", at };
  }
  if (kind !== "used") return travel(game, level.exit, memo);
  if (power === "drift" && p.air && !p.swim) return state.cool <= 0 ? { use: "drift", at: { x: p.x + 1, z: p.z } } : { wait: true };
  const spot = level.cells[goal.mark[1] * level.cols + goal.mark[0]];
  if (game.cellAt(p.x, p.z) !== spot || (wet ? !p.swim : p.air || p.swim)) return travel(game, spot, memo);
  if (state.cool > 0) return { wait: true };
  return { use: power === "drift" ? "burst" : power, at: { x: p.x + 1, z: p.z } };
}
// The carbon room: mark a spot and jump back to it, crack the plug and the enemy's cover, then set charcoal alight twice.
function tryCarbon(game, memo) {
  const { state, level } = game, p = state.player, goal = game.goalNow(), kind = goal.until.split(":")[0], spot = goal.mark && level.cells[goal.mark[1] * level.cols + goal.mark[0]], foe = state.enemies.find((e) => e.alive), use = (power, at) => (state.cool > 0 ? { wait: true } : { use: power, at }), self = { x: p.x, z: p.z };
  if (p.lost || p.dash || p.leap || p.push || p.air) return { wait: true };
  if (p.rooted) return p.holding ? { wait: true } : { move: { x: 0, z: 0, jump: true } };
  if (goal.until === "used:mark") return game.cellAt(p.x, p.z) === spot ? use("mark", self) : travel(game, spot, memo);
  if (game.cellAt(p.x, p.z).hazard === "hollow" && kind !== "been") return state.mark ? use("mark", self) : { wait: true };
  if (kind === "been") return state.mark ? { move: { x: Math.abs(spot.x - p.x) > 0.1 ? spot.x - p.x : 0, z: Math.abs(spot.x - p.x) > 0.6 ? 0 : spot.z - p.z } } : use("mark", self);
  if (goal.until === "used:back") return use("mark", self);
  if (kind === "plug") { const at = level.cells.filter((c) => c.kind === "plug").sort((a, b) => near(a, p) - near(b, p))[0]; return near(p, at) > 1.6 ? travel(game, { x: at.x - 1, z: at.z }, memo) : use("press", at); }
  if (foe && ["cover", "enemy", "timber"].includes(kind)) { // the hint may already be about the timber, but the enemy comes first. Hold it, then get to work
    const d = near(p, foe); if (d > 4.2) return travel(game, foe, memo);
    if (foe.rooted < 0.6 && !(foe.phase === "stagger" && foe.t > 0.6)) return use("root", foe);
    if (foe.armoured) return d > 2.2 ? travel(game, foe, memo) : use("press", foe);
    const back = Math.sign(p.x - foe.x) || -1; if (d < 2.4 && !game.solid(game.cellAt(p.x + back * 0.6, p.z))) return { move: { x: back, z: 0 } }; // give it room, unless there's a wall behind
    return state.coals.length ? (state.pockets.length ? { wait: true } : use("bubble", foe)) : use("burn", foe);
  }
  if (kind === "timber") {
    const stand = { x: spot.x - 2, z: spot.z }; if (near(p, stand) > 0.3) return travel(game, stand, memo);
    if (state.coals.some((k) => k.hot > 0) || state.pockets.length || level.cells.some((c) => c.char !== undefined)) return { wait: true }; return state.coals.length ? use("bubble", spot) : use("burn", spot);
  }
  return travel(game, level.exit, memo);
}

// A room of sparks and wires: wake the motor along the rail, swing over the pit, carry a spark to the far motor, then fight on the rail.
function tryWires(game, memo) {
  const { state, level } = game, p = state.player, goal = game.goalNow() ?? { until: "exit" }, [kind, value] = goal.until.split(":"), foe = state.enemies.find((e) => e.alive), at = (c, r) => level.cells[r * level.cols + c], here = game.cellAt(p.x, p.z);
  if (p.lost || p.dash || p.leap || p.push) return { wait: true };
  const go = (cell, then, close = 0.3) => (near(p, cell) < close && !p.air ? then : travel(game, cell, memo)), ready = (then) => (state.cool > 0 ? { wait: true } : then), cut = (cell) => (state.swung > 0 ? { wait: true } : { swing: { x: cell.x, z: cell.z } });
  if (kind === "open" && level.cells.some((c) => c.metal && near(c, at(...goal.mark)) < 0.5)) return go(at(goal.mark[0], goal.mark[1] + 1), ready({ use: "conduct", at: at(...goal.mark) }));
  const pit = level.hooks[0]; if (kind === "column" || p.x < pit.x) return go(at(Math.floor(pit.x) - 5, Math.floor(pit.z)), ready({ use: "wire", at: pit }), 0.2); // you may be back on this side of it
  if (kind === "open") { // take the spark, and run
    const coil = at(...goal.mark), [c, r] = value.split(",").map(Number), motor = level.cells.filter((o) => o.kind === "motor").sort((a, b) => near(a, at(c, r)) - near(b, at(c, r)))[0];
    return p.glow ? go(at(motor.c - 1, motor.r), cut(motor)) : go(at(coil.c, coil.r - 1), ready({ use: "afterglow", at: coil }));
  }
  if (kind !== "enemy" || !foe) return travel(game, level.exit, memo);
  const hook = level.hooks.at(-1), on = (o) => game.cellAt(o.x, o.z).metal && Math.abs(o.x - hook.x) < 0.5, d = near(p, foe);
  if (on(foe) && !here.metal && !state.live.length && d < 4) return ready({ use: "conduct", at: foe });
  if ((foe.phase === "windup" || foe.phase === "charge") && d < 4) { const t = game.target("wire", hook); if (t.ok) return ready({ use: "wire", at: hook }); }
  if (d < 1.7 && state.swung <= 0) return { swing: { x: foe.x, z: foe.z } };
  if (foe.phase === "sleep" || foe.phase === "return") return travel(game, at(42, 3), memo);
  const post = at(p.x < hook.x ? 38 : 42, 3); return go(post, { wait: true });
}
function roomFor(game, v) { const p = game.state.player; let r = 0; for (let s = 0.4; s <= 1.6; s += 0.4) { const c = game.cellAt(p.x + v.x * s, p.z + v.z * s); if (!c || game.solid(c) || Math.abs(game.top(c) - p.ground) > 0.5) break; r++; } return r; }

// Plays the rules directly, with no screen. Returns how it went.
export function playThrough(game, { seconds = 400, dt = 1 / 60, react = 0, ...how } = {}) {
  const log = [], past = [], memo = {};
  for (let t = 0; t < seconds; t += dt) {
    past.push(game.state.enemies.find((e) => e.alive)?.phase); if (past.length > react / dt + 1) past.shift();
    const want = decide(game, { ...how, memo, seen: past[0] });
    if (want.stuck) return { won: false, why: want.stuck, t, log };
    if (want.study) game.openStudy();
    else if (want.test !== undefined) game.runTest(game.state.study.layer.facts[want.test].test);
    else if (want.answer !== undefined) game.answer(want.answer);
    else if (want.next) { const s = game.state.study; if (s.phase === "tests") game.startQuiz(); else if (s.phase === "quiz") game.next(); else game.closeStudy(); }
    else if (want.talk !== undefined) game.talkOn(want.talk);
    else if (want.use) game.usePower(want.use, want.at);
    else if (want.swing) game.swing(want.swing);
    game.step(dt, want.move ?? { x: 0, z: 0 });
    for (const e of game.takeEvents()) log.push({ t: +t.toFixed(2), ...e });
    if (game.state.mode === "won") return { won: true, t, log };
  }
  return { won: false, why: `ran out of time at "${game.goal()}"`, t: seconds, log };
}
