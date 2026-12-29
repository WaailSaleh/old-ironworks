// The runs that tests/same.mjs plays on both copies of the rules. Each script gets one copy (k), its own dice,
// and note(), for anything a call returned that should match. It yields the game after every step.
import { decide } from "./player.mjs";

const DT = 1 / 60, STILL = { x: 0, z: 0 };
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const pick = (random, list) => list[Math.floor(random() * list.length)];

// ---------- opening a place, the way main.js does ----------

const ALL = ["bubble", "stream", "drift", "root", "dash", "burst", "block", "shape", "break", "conduct", "wire", "afterglow", "mark", "press", "burn", "lamp", "pebble", "transfer"];
const bring = (unlocked, more = {}) => ({ unlocked: [...unlocked], learned: [], selected: unlocked[0] ?? null, uses: {}, seen: [], people: null, inventory: {}, ...more });

function open(k, place, { save = null, carried = place.carried ?? null, random, touch = false } = {}) {
  const second = place.second && k.second(), source = second ? second.level : k.data(`levels/${place.source}`), plain = k.storey(source, save ?? { floor: place.floor ?? 0 }, place.plan ?? null, place.level), levelData = place.change ? structuredClone(plain) : plain; place.change?.(levelData);
  const material = second ? second.material : source.material ? k.data(`materials/${source.material}`) : undefined;
  const game = k.createGame({ levelData, material, materials: k.data("game").materials, metrics: k.data("metrics"), save, carried: structuredClone(carried), random });
  if (touch) game.lighten(true); return game;
}
// As it would come back from storage. version: an older one, without what it didn't have yet.
function stored(k, save, version = 4) {
  const old = structuredClone(save); old.schema_version = version;
  if (version < 4) { delete old.hand; delete old.drawn; delete old.lit; }
  if (version < 3) delete old.inventory;
  if (version < 2) for (const key of ["done", "uses", "seen", "arrived", "study", "talk", "people", "picks", "mark", "taught", "scenes"]) delete old[key];
  return k.readSave(JSON.stringify(old), save.level);
}
// Leave for the map and come back: what you carry is split from what stays, and put together again.
function throughTheMap(k, save, version = 4) {
  const chart = k.data("map"), powers = Object.keys(k.data("powers")), places = [...chart.places.map((p) => p.id)];
  const trip = JSON.parse(JSON.stringify(k.keepPlace(k.newJourney(chart.start), save, chart))); trip.schema_version = version; if (version < 3) delete trip.carried.inventory;
  for (const p of Object.values(trip.places)) p.schema_version = version;
  const back = k.readJourney(JSON.stringify(trip), chart.start, places, powers, k.data("game").legacy_supply, k.data("metrics").carry);
  return { trip: back, ...k.openPlace(back, save.level) };
}

// ---------- one thing at a time, for every script ----------

function* wait(g, steps, move = STILL) { for (let i = 0; i < steps; i++) { g.step(DT, move); yield g; } }
function* chat(g, id) { if (id && !g.state.talk?.scene.id.endsWith(`.${id}`)) throw new Error(`expected to be told ${id}, not ${g.state.talk?.scene.id}`); while (g.state.talk) { g.talkOn(g.lineNow().choices ? 0 : null); yield g; } yield* wait(g, 32); }
function* walk(g, x, z) {
  const p = g.state.player;
  for (let i = 0; i < 700 && g.state.mode === "play"; i++) { const d = gap(p, { x, z }); if (d < 0.065) return; yield* wait(g, 1, { x: (x - p.x) / d, z: (z - p.z) / d }); }
  if (g.state.mode === "play") throw new Error(`stuck at ${p.x}, ${p.z} on the way to ${x}, ${z}`);
}
function* study(g, power) {
  if (!g.openStudy() || g.state.study.layer.power !== power) throw new Error(`nothing to learn ${power} from here`);
  yield g; for (const t of ["strike", "heat", "look"]) { g.runTest(t); yield g; }
  g.startQuiz(); yield g; g.answer((g.state.study.question.right + 1) % 4); yield g; g.next(); yield g; // one wrong answer first
  while (g.state.study.phase === "quiz") { g.answer(g.state.study.question.right); yield g; g.next(); yield g; }
  g.closeStudy(); yield* wait(g, 48);
}
const place = (g, x, z, more = {}) => { const p = g.state.player, cell = g.cellAt(x, z); Object.assign(p, { x, z, ground: g.top(cell), lift: 0, vy: 0, air: false, swim: cell.wet, dash: null, leap: null, grab: null, push: null, lost: 0, rooted: 0, firm: { x, z }, ...more }); };

// ---------- the scripted player, from start to finish ----------

const plain = (at) => ({ x: at.x, z: at.z });
function* scripted(k, random, note, at, { touch, react = 0, every = 0, seconds = 150, version = 4, map = false, ...how }) {
  let g = open(k, at, { random, touch }), memo = {}, past = [], since = 0, stuck = 0; yield g;
  for (let t = 0; t < seconds; t += DT) {
    past.push(g.state.enemies.find((e) => e.alive)?.phase); if (past.length > react / DT + 1) past.shift();
    const want = decide(g, { ...how, memo, seen: past[0] }), s = g.state.study;
    if (want.stuck) { if (++stuck > 600) return `stuck: ${want.stuck}`; } // someone who reloaded in an odd spot may never get out
    else if (want.study) note(g.openStudy()); else if (want.test !== undefined) g.runTest(s.layer.facts[want.test].test); else if (want.answer !== undefined) note(g.answer(want.answer));
    else if (want.next) { if (s.phase === "tests") g.startQuiz(); else if (s.phase === "quiz") g.next(); else g.closeStudy(); }
    else if (want.talk !== undefined) note(g.talkOn(want.talk)); else if (want.use) note(g.usePower(want.use, plain(want.at))); else if (want.swing) note(g.swing(plain(want.swing)));
    g.step(DT, want.move ?? STILL); yield g;
    if (g.state.mode === "won") { g = open(k, at, { save: stored(k, g.toSave()), random, touch }); yield g; yield* wait(g, 60); return `won in ${t.toFixed(0)} s`; }
    if (every && (since += DT) >= every) { since = 0; memo = {}; past = []; const left = g.toSave(), { save, carried } = map ? throughTheMap(k, left, version) : { save: stored(k, left, version), carried: at.carried }; g = open(k, at, { save, carried, random, touch }); yield g; }
  }
  return "ran out of time";
}

// ---------- anything at all ----------

const MOVING = new Set(["study", "enemy", "gate", "vine", "crack", "plug", "timber", "brittle", "scald", "frozen", "fire", "coil", "motor", "gap"]);
// Somewhere to stand where something can happen: beside a thing, near an enemy, or anywhere at all.
function somewhere(g, random) {
  const { level, state } = g, free = (c) => c && !g.solid(c) && c.kind !== "pit" && !(c.gloom && !state.lit), reach = 1 + random() * 2.5;
  const things = [...level.cells.filter((c) => MOVING.has(c.kind) || c.hazard || c.flow || c.puddle || c.patch || c.exit), ...state.enemies.filter((e) => e.alive), ...level.hooks, ...level.lifts.map((l) => ({ x: l.by[0], z: l.by[1] })), ...level.people];
  const kinds = new Map(); for (const o of things) { const kind = o.kind ? `${o.kind}${o.hazard ?? o.flow ?? ""}${o.patch ? "patch" : ""}` : o.home ? "enemy" : "other"; if (!kinds.has(kind)) kinds.set(kind, []); kinds.get(kind).push(o); }
  const by = things.length && random() < 0.85 ? pick(random, pick(random, [...kinds.values()])) : null, spots = level.cells.filter((c) => free(c) && (!by || gap(c, by) < reach)); return spots.length ? pick(random, spots) : null;
}
function* anything(k, random, note, at, { touch, seconds = 45, versions = [4, 4, 3, 2, 1] }) {
  let g = open(k, at, { random, touch }), left = null, move = STILL, jump = false, floors = 0; yield g;
  const reopen = (save, carried = at.carried) => { g = open(k, at, { save, carried, random, touch }); }, packed = () => (left = k.packFloor(g.level, left, g.toSave()));
  for (let t = 0; t < seconds; ) {
    const { state, level } = g, p = state.player, r = random();
    if (state.mode === "won") { packed(); const save = stored(k, left); left = null; reopen(random() < 0.5 ? save : null); yield g; }
    else if (state.mode === "study") {
      const s = state.study; if (r < 0.03) g.closeStudy(); else if (r < 0.08) { packed(); reopen(k.readSave(JSON.stringify(left), left.level)); }
      else if (s.phase === "tests") { if (g.testsLeft().length) g.runTest(g.testsLeft()[0].test); else note(g.startQuiz()); }
      else if (s.phase === "quiz") { if (s.question.picked === null) note(g.answer(random() < 0.75 ? s.question.right : Math.floor(random() * 4))); else g.next(); } else g.closeStudy();
    } else if (state.mode === "talk") { if (r < 0.05) note(g.skipTalk()); else if (r < 0.08) { packed(); reopen(k.readSave(JSON.stringify(left), left.level)); } else note(g.talkOn(g.lineNow().choices ? Math.floor(random() * g.lineNow().choices.length) : null)); }
    else if (state.mode === "play") {
      const near = () => ({ x: p.x + random() * 8 - 4, z: p.z + random() * 8 - 4 }), foe = state.enemies.filter((e) => e.alive).sort((a, b) => gap(a, p) - gap(b, p))[0];
      if (r < 0.012) { const to = somewhere(g, random); if (to) place(g, to.x + random() * 0.4 - 0.2, to.z + random() * 0.4 - 0.2, random() < 0.2 ? { lift: 1.5, air: true, swim: false } : {}); }
      else if (r < 0.07 && state.unlocked.length) { const power = pick(random, state.unlocked); note(g.usePower(power, random() < 0.75 ? g.autoAim(power) : foe && random() < 0.5 ? plain(foe) : near())); }
      else if (r < 0.11) note(g.swing(random() < 0.7 ? g.swingAim() : near()));
      else if (r < 0.13) note(g.openStudy());
      else if (r < 0.133) note(g.swapHand());
      else if (r < 0.145) { const patch = g.patchAt(); if (patch) note(g.choices(patch).map((o) => g.gather(patch, o.id))); }
      else if (r < 0.147) note(g.collect(pick(random, g.materials), 1 + Math.floor(random() * 6)));
      else if (r < 0.148) note(g.spend(pick(random, g.materials), 1));
      else if (r < 0.149) note(g.select(pick(random, ALL)));
      else if (r < 0.1495) g.leavePatches();
      else if (r < 0.15) { touch = !touch; g.lighten(touch); }
      else if (r < 0.16 && foe && random() < 0.3) p.hearts = 1; // so that falling to an enemy isn't rare
      else if (r < 0.161) { yield g; const save = g.toSave(), version = pick(random, versions); if (level.building || version < 4 || random() < 0.5) { packed(); reopen(stored(k, left, version)); } else { const back = throughTheMap(k, save, pick(random, [4, 3, 2])); note(back.trip); reopen(back.save, back.carried); } yield g; continue; }
      const lift = level.building && g.atLift(); if (lift && random() < 0.05 && floors < 6) { floors++; packed(); yield g; left = k.ride(k.data(`levels/${at.source}`), left, lift.to); left = k.readSave(JSON.stringify(left), left.level); reopen(left); yield g; continue; }
    }
    if (random() < 0.05) move = { x: Math.round(random() * 2 - 1), z: Math.round(random() * 2 - 1) };
    if (random() < 0.04) move = { x: random() * 2 - 1, z: random() * 2 - 1 };
    if (random() < 0.06) jump = !jump;
    const dt = random() < 0.05 ? 1 / 20 : DT; g.step(dt, { ...move, jump, ...(random() < 0.01 && { press: true }) }); t += dt; yield g;
  }
  return `${g.state.stats.used.length} kinds of use`;
}

// ---------- up close with an enemy, whatever kind it is ----------

const FIGHTING = ["root", "dash", "burst", "block", "break", "bubble", "press", "burn", "pebble", "transfer", "conduct"];
// It stays near an enemy and does whatever might matter to it. Everyone starts again once they're beaten.
function* duel(k, random, note, at, { touch, seconds = 60, bare = false }) {
  let g, foe, toward = 1, side = 0, jump = false;
  const again = (save = null) => { g = open(k, at, { save, random, touch }); foe = pick(random, g.state.enemies.filter((e) => e.alive)) ?? null; if (bare && foe && !save) { foe.armoured = false; foe.hp = g.healthOf(foe); } };
  const beside = () => { const spots = g.level.cells.filter((c) => c.kind === "floor" && !c.hazard && !c.gloom && gap(c, foe) > 1 && gap(c, foe) < 5 && Math.abs(g.top(c) - foe.ground) < 0.6); if (spots.length) { const to = pick(random, spots); place(g, to.x, to.z); } };
  again(); beside(); yield g;
  for (let t = 0; t < seconds; ) {
    const { state } = g, p = state.player, r = random();
    if (!foe?.alive || state.mode === "won") { yield* wait(g, 5); again(); beside(); yield g; continue; }
    if (!state.enemies.includes(foe)) foe = state.enemies.find((e) => e.alive) ?? null; // falling makes new ones
    if (!foe) continue;
    if (state.mode === "talk") note(g.talkOn(g.lineNow().choices ? 0 : null));
    else if (state.mode === "play") {
      if (r < 0.05 && p.hearts > 1) { const power = pick(random, FIGHTING); note(g.usePower(power, random() < 0.7 ? plain(foe) : g.autoAim(power))); }
      else if (r < 0.08) note(g.swing(plain(foe)));
      else if (r < 0.081) beside(); // out of its way, or right into it
      else if (r < 0.0812) { yield g; again(stored(k, k.packFloor(g.level, null, g.toSave()))); yield g; continue; }
      else if (r < 0.0817) { touch = !touch; g.lighten(touch); }
      else if (r < 0.083) p.rooted = 1.5; // holding on, whatever is coming
      else if (r < 0.085) p.glow = { element: pick(random, ["spark", "heat"]), t: 2 };
      else if (gap(p, foe) > 7) beside();
    }
    if (random() < 0.03) { toward = pick(random, [1, 1, 0, 0, -1]); side = pick(random, [-1, 0, 0, 1]); }
    if (random() < 0.03) jump = !jump && random() < 0.4;
    const d = gap(p, foe) || 1, x = (foe.x - p.x) / d, z = (foe.z - p.z) / d;
    g.step(DT, { x: x * toward - z * side, z: z * toward + x * side, jump }); t += DT; yield g;
  }
  return "fought to the end";
}

// ---------- things too rare to leave to chance ----------

const until = function* (g, test, most = 900, move = STILL) { for (let i = 0; i < most; i++) { if (test()) return; yield* wait(g, 1, move); } throw new Error(`waited too long for ${test}`); };
function* rare(k, random, note, at, { touch }) {
  const start = (source, more = {}) => open(k, { ...one(source, bring(ALL, { inventory: { iron: 3 } })), ...more }, { random, touch }), use = (g, power, to) => { g.state.cool = 0; return note(g.usePower(power, plain(to))); };
  const hush = function* (g) { for (let i = 0; i < 40; i++) { if (g.state.talk) yield* chat(g); yield* wait(g, 1); } };
  const near = (g, o, reach, test = () => true) => g.level.cells.filter((c) => c.kind === "floor" && !c.hazard && !c.gloom && gap(c, o) <= reach && gap(c, o) > 0.9 && test(c)).sort((a, b) => gap(a, o) - gap(b, o));

  { // heat: change your mind, cool a fire and let it catch again, light one again, and push heat into a tank
    const g = start("sodium_room"), fire = g.level.cells.find((c) => c.kind === "fire"), door = g.level.cells.find((c) => c.kind === "scald"), tank = g.state.enemies.find(g.tanked); yield g; yield* hush(g);
    const by = near(g, fire, 4)[0]; place(g, by.x, by.z);
    use(g, "transfer", fire); yield* wait(g, 1); use(g, "transfer", fire); yield* wait(g, 1); // letgo
    const cooler = () => g.level.cells.filter((c) => c.kind === "frozen" && !c.broken).sort((a, b) => gap(a, fire) - gap(b, fire))[0];
    use(g, "transfer", fire); yield* wait(g, 1); use(g, "transfer", cooler()); yield* until(g, () => !(fire.chill > 0), 3000); // relit by itself
    const post = near(g, door, 4, (c) => gap(c, tank) <= k.data("metrics").powers.transfer.reach)[0]; if (post) { place(g, post.x, post.z); use(g, "transfer", door); yield* wait(g, 1); use(g, "transfer", tank); yield* wait(g, 60); }
    if (!tank.burst) { place(g, fire.x - 1, fire.z); Object.assign(tank, { x: fire.x - 2.5, z: fire.z, ground: g.top(g.cellAt(fire.x - 2.5, fire.z)) }); use(g, "transfer", fire); yield* wait(g, 1); use(g, "transfer", tank); yield* wait(g, 60); }
  }
  { // out of breath under water
    const g = start("lake"), deep = g.level.cells.filter((c) => c.kind === "water" && !c.flow).sort((a, b) => a.height - b.height)[0]; yield g; yield* hush(g); place(g, deep.x, deep.z); yield* until(g, () => g.state.player.breath === 0, 3000);
    note(g.swing(g.swingAim())); yield* wait(g, 60);
  }
  for (const armoured of [true, false]) { // held fast against a charge, then with a block in its way
    const g = start("element_room"), foe = g.state.enemies[0]; foe.armoured = armoured; yield g; yield* hush(g);
    for (const guard of ["root", "block"]) {
      for (let tries = 0, done = false; !done; tries++) {
        if (tries > 8) throw new Error(`no charge ever met ${guard}`);
        const by = near(g, foe, 2.4, (c) => gap(c, foe) > 1.6 && Math.abs(c.z - foe.z) < 0.6)[tries % 2] ?? near(g, foe, 2.5)[0]; place(g, by.x, by.z, { hearts: 4 }); yield* until(g, () => foe.phase === "windup" || foe.phase === "charge");
        if (guard === "root") g.state.player.rooted = 3; else { const mid = g.cellAt((foe.x + by.x) / 2, (foe.z + by.z) / 2), ahead = mid === g.cellAt(foe.x, foe.z) ? g.cellAt(foe.x + foe.dir.x, foe.z + foe.dir.z) : mid; use(g, "block", ahead); }
        yield* until(g, () => ["stagger", "recover"].includes(foe.phase)); done = foe.phase === "stagger"; yield* until(g, () => !["stagger", "recover"].includes(foe.phase)); g.state.player.safe = 0;
      }
    }
  }
  { // a pocket in the middle of its gas
    const g = start("iron_01"), foe = g.state.enemies[0]; foe.armoured = false; yield g; yield* hush(g);
    const by = near(g, foe, 3.5, (c) => gap(c, foe) > 2 && Math.abs(g.top(c) - foe.ground) < 0.1)[0]; place(g, by.x, by.z); yield* until(g, () => foe.phase === "swell" && foe.gas.length > 1);
    use(g, "bubble", foe); yield* wait(g, 90);
  }
  { // and one that goes off when it's already staggered, with some of its gas still alight
    const g = start("iron_01"), foe = g.state.enemies[0]; foe.armoured = false; yield g; yield* hush(g);
    const by = near(g, foe, 3.5, (c) => gap(c, foe) > 2 && Math.abs(g.top(c) - foe.ground) < 0.1)[0]; place(g, by.x, by.z); yield* until(g, () => foe.gas.filter((o) => o.burn > 0).length > 1);
    const far = foe.gas.filter((o) => o.burn > 0).at(-1), d = gap(far, foe), out = k.data("metrics").powers.pocket.blast - 0.2; Object.assign(foe, { phase: "stagger", t: 0.1 });
    g.state.pockets.push({ x: far.x + ((far.x - foe.x) / d) * out, z: far.z + ((far.z - foe.z) / d) * out, y: far.y + 0.7, wet: false, age: 1, t: 5, lit: 0 }); yield* wait(g, 60);
  }
  { // two of them, both with gas out, when one pocket goes off: everything lights before anyone is hurt. No level has two yet
    const g = start("iron_01", { change: (l) => { const z = l.ground.findIndex((row) => row.includes("E")), x = l.ground[z].indexOf("E"), at = l.ground[z][x + 1] === "." ? x + 1 : x - 1; l.ground[z] = l.ground[z].slice(0, at) + "E" + l.ground[z].slice(at + 1); } }), [a, b] = g.state.enemies; if (!b) throw new Error("there should be two");
    yield g; yield* hush(g); const mid = { x: (a.x + b.x) / 2, z: a.z }, y = a.ground + 0.5;
    for (const e of [a, b]) Object.assign(e, { armoured: false, phase: "stagger", t: 2, hp: g.healthOf({ armoured: false }) });
    const by = near(g, a, 4, (c) => gap(c, a) > 2.5)[0]; place(g, by.x, by.z); yield* wait(g, 1);
    for (const e of [a, b]) for (const d of [-0.3, 0.3]) e.gas.push({ x: e.x, z: e.z + d, y, age: 0, burn: 1 });
    g.state.pockets.push({ ...mid, y, wet: false, age: 1, t: 5, lit: 0 }); yield* wait(g, 90);
  }
  for (const element of [null, "heat", "spark"]) { // Sparkwing: hold on as it dives, then hit it on its perch, with a glow and without
    const plan = k.data("game").test_rooms.find((r) => r.level === "winding_trial"), g = open(k, { source: "winding_house", level: plan.level, plan }, { random, touch }), foe = g.state.enemies[0], p = g.state.player, lane = g.level.foe?.setup ?? g.level.wing; yield g; yield* hush(g);
    place(g, 23.5, lane.row); yield* until(g, () => foe.phase === "charge"); p.rooted = 3; yield* until(g, () => foe.phase === "stagger"); yield* until(g, () => foe.phase === "windup");
    place(g, foe.x + foe.dir.x, foe.z); if (element) p.glow = { element, t: 3 }; g.state.swung = 0; note(g.swing(plain(foe))); yield* wait(g, 40);
  }
  { // a pebble lands on the same step as the lamp goes out
    const g = start("sodium_room"), dark = g.level.gloomy[0], far = g.level.cells.filter((c) => c.kind === "floor" && !c.gloom && !c.hazard).sort((a, b) => gap(b, dark) - gap(a, dark))[0]; yield g; yield* hush(g);
    place(g, g.level.start.x, g.level.start.z); g.state.lit = true; use(g, "pebble", { x: g.state.player.x + 2, z: g.state.player.z }); const stone = g.state.pebbles[0];
    while (stone.t + DT < stone.time) yield* wait(g, 1); g.state.lit = true; place(g, far.x, far.z); yield* wait(g, 10);
  }
  { // the pitcher: a full throw that misses, one that hits, then its guard comes off
    const plan = k.data("game").test_rooms.find((r) => r.level === "kiln_trial"), g = open(k, { source: "kiln", level: plan.level, plan, floor: 1 }, { random, touch }), foe = g.state.enemies[0], p = g.state.player; yield g; yield* hush(g);
    place(g, 18.1, 10.5); yield* until(g, () => foe.phase === "track"); note(g.usePower("press", g.autoAim("press"))); note(g.swing(g.swingAim())); yield* until(g, () => foe.phase === "flight"); place(g, 18.1, 12.4); yield* until(g, () => foe.phase === "recover");
    place(g, 18.1, 10.5); use(g, "press", foe); yield* wait(g, 20); note(g.swing(plain(foe))); yield* until(g, () => foe.phase === "flight"); yield* until(g, () => foe.phase === "recover"); yield* wait(g, 60); if (p.hearts === 4) throw new Error("the ember never landed");
    use(g, "burn", { x: 16.5, z: 10.5 }); place(g, 16.5, 10.5); yield* until(g, () => foe.phase === "flight"); place(g, 16.5, 8.55); yield* wait(g, 90);
  }
  for (const id of ["sodium_room", "iron_01", "oasis"]) { // a splash throws you back, unless the ground runs out behind you. So stand near every kind of edge
    const g = start(id), p = g.state.player; yield g; yield* hush(g); const plain = (c) => c.kind === "floor" && !c.hazard && !c.gloom, edge = g.level.cells.filter((c) => plain(c) && !c.exit && g.level.cells.some((o) => o !== c && gap(o, c) < 1.5 && (!plain(o) || Math.abs(g.top(o) - g.top(c)) > 0.6)));
    for (let n = 0; n < 60; n++) {
      const c = pick(random, edge), a = random() * 6.28, d = 0.5 + random() * 0.8, at = { x: c.x + random() * 0.6 - 0.3, z: c.z + random() * 0.6 - 0.3 }, to = { x: at.x + Math.cos(a) * d, z: at.z + Math.sin(a) * d }, there = g.cellAt(to.x, to.z); if (!there || g.solid(there)) continue;
      place(g, at.x, at.z, { hearts: 4 }); const y = g.top(there); g.state.pockets = [{ ...to, y: y + 0.7, wet: false, age: 1, t: 5, lit: Infinity }]; g.state.pebbles.push({ from: { ...at, y: y + 1 }, to: { ...to, y }, t: 0, time: DT }); yield* wait(g, 14);
      yield* hush(g); if (g.state.mode === "dead") yield* until(g, () => g.state.mode === "play");
    }
  }
  { // across live metal in the middle of a dash
    const g = start("copper_room"), rails = g.level.cells.filter((c) => c.metal && !g.solid(c)); yield g; yield* hush(g);
    for (const dashing of [true, false]) { const c = rails[0]; place(g, c.x, c.z, { hearts: 4, safe: 0 }); g.state.live.push({ cells: rails, element: "spark", t: 0.3, hit: [] }); if (dashing) g.state.player.dash = { x: 1, z: 0, t: 0.1, hit: [] }; yield* wait(g, 60); }
  }
  for (const hearts of [2, 1]) { // up into a ceiling, with a heart to spare and with only one left
    const g = start("iron_01"), p = g.state.player, c = g.level.cells.find((c) => c.kind === "floor" && !c.low && Number.isFinite(c.roof) && gap(c, g.state.enemies[0]) > 6); yield g; yield* hush(g);
    yield* hush(g); place(g, c.x, c.z, { hearts: 4 }); if (!use(g, "burst", { x: c.x + p.look.x, z: c.z + p.look.z })?.ok) throw new Error("no burst");
    p.hearts = hearts; yield* wait(g, 60);
  }
  return "all of them";
}

// ---------- saves that are damaged, or that catch you somewhere odd ----------

// Each of these is done to a good save, one at a time. What's still usable has to be used, and the rest dropped, the same way as before.
const ODD = [
  () => {},
  ...[null, "3", undefined, 99].map((hp) => (s) => { if (s.enemies[0]) s.enemies[0].hp = hp; }),
  (s) => { s.enemies.push({ alive: true, armoured: true, hp: 3 }); }, (s) => { s.enemies = []; }, (s) => { s.enemies = null; }, (s) => { s.enemies = s.enemies.map((e) => ({ ...e, alive: "no", armoured: 1, burst: 1, gas: [{ x: 1 }], phase: "charge" })); },
  ...["blocks", "bridges", "broken"].flatMap((key) => [(s) => { s[key] = [99999]; }, (s) => { delete s[key]; }]),
  (s) => { s.player.hearts = 0; }, (s) => { s.player.x = 999; }, (s) => { s.player = null; }, (s) => { s.checkpoint = { x: "1", z: 1 }; }, (s) => { delete s.checkpoint; },
  (s) => { s.selected = "nothing"; }, (s) => { s.unlocked = [1]; }, (s) => { delete s.seen; }, (s) => { s.uses = null; }, (s) => { s.stats = null; }, (s) => { s.stats = {}; }, (s) => { s.highest = null; }, (s) => { delete s.arrived; },
  (s) => { s.people = 7; s.picks = ["nobody", 3]; }, (s) => { s.picks = "all"; }, (s) => { s.inventory = { iron: 500, carbon: -1, other: 2 }; }, (s) => { s.inventory = null; },
  (s) => { s.mark = { x: null, z: 1 }; }, (s) => { s.mark = { x: 999, z: 1 }; }, (s) => { s.mark = "here"; }, (s) => { s.lit = "yes"; }, (s) => { s.lit = true; }, (s) => { s.lit = true; s.unlocked = []; s.selected = null; }, (s) => { delete s.lit; },
  (s) => { s.hand = "glove"; s.seen = []; }, (s) => { s.hand = "spoon"; }, (s) => { delete s.drawn; },
  (s) => { s.talk = { scene: "nobody", line: 0 }; }, (s) => { if (s.talk) s.talk.line = 99; }, (s) => { if (s.talk) delete s.talk.picked; },
  (s) => { s.study = { name: "nothing", phase: "tests" }; }, ...["quiz", "tests", "review", "unlocked", "dancing"].map((phase) => (s) => { if (s.study) s.study.phase = phase; }),
  (s) => { if (s.study) s.study.queue = ["nothing"]; }, (s) => { if (s.study) s.study.queue = null; }, (s) => { if (s.study) delete s.study.asked; },
  ...[[0, 1, 2], [0, 0, 1, 2], null].map((order) => (s) => { if (s.study?.question) s.study.question.order = order; }), (s) => { if (s.study?.question) s.study.question.id = "nothing"; }, (s) => { if (s.study) s.study.question = null; },
];
function* damaged(k, random, note, at, { touch }) {
  let g = open(k, at, { random, touch }), opened = 0; const saves = [], keep = () => saves.push(at.floor === undefined ? g.toSave() : k.packFloor(g.level, null, g.toSave())); yield g;
  if (g.state.talk) { keep(); while (g.state.talk) { g.talkOn(g.lineNow().choices ? 0 : null); yield g; } } yield* wait(g, 40); while (g.state.talk) { g.skipTalk() || g.talkOn(g.lineNow().choices ? 0 : null); yield g; }
  const { level, state } = g, floor = level.cells.filter((c) => c.kind === "floor" && !c.hazard && !c.gloom && !(c.roof < c.height + 3) && !c.exit);
  for (const c of [level.gloomy[0], level.cells.find((o) => o.kind === "pit"), level.cells.find((o) => o.wet), level.cells.find((o) => o.hazard)]) if (c) { keep(); const s = saves.at(-1); Object.assign(s.player, { x: c.x, z: c.z }); s.checkpoint = { x: c.x, z: c.z }; } // caught in the dark, over a hole, in the water, or on bad ground
  { const c = floor[Math.floor(floor.length / 2)]; keep(); Object.assign(saves.at(-1), { mark: { x: c.x, z: c.z }, blocks: [c.i] }); } // a block on your mark
  keep(); saves.at(-1).blocks = level.cells.filter((c) => Number.isFinite(c.roof)).slice(0, 3).map((c) => c.i); // blocks under a roof
  keep(); Object.assign(saves.at(-1), { hand: "glove", drawn: Object.fromEntries(level.patches.map((p) => [p.id, Object.fromEntries(Object.keys(p.stock).map((id) => [id, 9999]))])) }); // more than a patch has
  const lesson = level.studies.find((o) => !state.unlocked.includes(o.layer.power));
  if (lesson) {
    const by = floor.filter((c) => gap(c, lesson) < 1.6).sort((a, b) => gap(a, lesson) - gap(b, lesson)).find((c) => Math.abs(g.top(c) - g.top(g.cellAt(lesson.x, lesson.z))) < 0.6);
    if (by) { place(g, by.x, by.z); yield* wait(g, 2); if (state.mode === "play" && note(g.openStudy())) { yield g; for (const t of g.testsLeft()) { g.runTest(t.test); yield g; } keep(); g.startQuiz(); yield g; keep(); g.answer((state.study.question.right + 1) % 4); yield g; keep(); g.next(); yield g; keep(); } }
  }
  for (const save of saves) for (const harm of ODD) {
    const s = structuredClone(save); harm(s); const read = k.readSave(JSON.stringify(s), save.level); g = open(k, at, { save: read, random, touch }); opened++; yield g; yield* wait(g, 2, { x: 1, z: 0 });
  }
  return `${opened} opened`;
}

// ---------- buildings, floor by floor ----------

export function* tour(k, random, note, at, { touch, route, finish }) {
  let g = open(k, at, { random, touch }), left = null; yield g;
  const cast = (power, point = g.autoAim(power)) => { const did = note(g.usePower(power, point)); if (!did?.ok) throw new Error(`${power} did nothing: ${did?.why}`); };
  for (const [what, a, b] of route) {
    if (what === "walk") yield* walk(g, a, b); else if (what === "chat") yield* chat(g, a); else if (what === "study") yield* study(g, a); else if (what === "wait") yield* wait(g, a);
    else if (what === "cast") { cast(a, b); yield* wait(g, 32); } else if (what === "swing") { note(g.swing(g.swingAim())); yield* wait(g, 32); }
    else { // a lift, or a reload, which is a lift that stays where it is
      if (what === "lift" && g.atLift()?.to !== a) throw new Error(`the lift goes to ${g.atLift()?.to}, not ${a}`);
      left = k.packFloor(g.level, left, g.toSave()); if (what === "lift") left = k.ride(k.data(`levels/${at.source}`), left, a);
      left = stored(k, left); g = open(k, at, { save: left, random, touch }); yield g; yield* wait(g, 4);
    }
  }
  if (finish) { finish(g, left, k, note); yield g; }
  return g.state.mode === "won" ? "won" : "went all the way";
}
const KILN = [["wait", 32], ["chat", "ash"], ["walk", 5.5, 9.5], ["study", "mark"], ["reload"], ["walk", 8.9, 9.5], ["cast", "mark"], ["walk", 14.5, 9.5], ["study", "press"], ["walk", 14.5, 12.4], ["chat", "token"], ["cast", "mark"], ["wait", 50], ["walk", 9.2, 3.72], ["walk", 18.5, 3.72], ["walk", 18.5, 9.5], ["walk", 20.5, 9.5], ["cast", "press"], ["chat", "cold"], ["walk", 24.65, 9.5], ["walk", 24.65, 7], ["chat", "board"], ["walk", 24.65, 9.5], ["walk", 31.5, 9.5],
  ["lift", 1], ["wait", 32], ["chat", "below"], ["lift", 0], ["wait", 32], ["lift", 1], ["walk", 7.5, 10.5], ["study", "burn"], ["walk", 9.4, 10.5], ["walk", 9.4, 4.7], ["walk", 12.4, 4.7], ["chat", "north"], ["walk", 9.4, 4.7], ["walk", 9.4, 16.5], ["walk", 12.4, 16.5], ["chat", "south"], ["chat", "shelter"], ["walk", 9.4, 16.5], ["walk", 9.4, 4.7], ["walk", 23.5, 4.7], ["walk", 23.5, 10.5], ["cast", "burn"], ["wait", 10], ["cast", "bubble"], ["walk", 23.5, 7.4], ["wait", 100], ["walk", 23.5, 10.5], ["walk", 30.5, 10.5], ["chat", "take"], ["walk", 34.5, 10.5], ["chat", "fit"], ["reload"], ["wait", 32], ["chat", "pour"], ["chat", "return"], ["walk", 34.5, 10.5]];
const WINDING = [["wait", 30], ["chat"], ["walk", 5.5, 9.5], ["study", "conduct"], ["walk", 11.5, 9.5], ["cast", "conduct"], ["walk", 17.4, 10.55], ["walk", 30.6, 10.55], ["walk", 31.5, 9.5], ["lift", 1], ["chat"], ["lift", 0], ["lift", 1], ["walk", 27.5, 9.5], ["study", "wire"], ["walk", 21.46, 9.5], ["cast", "wire"], ["wait", 80], ["walk", 3.5, 9.5], ["lift", 2], ["chat"], ["walk", 6.5, 9.5], ["study", "afterglow"], ["walk", 9.5, 9.5], ["swing"], ["walk", 16.45, 9.5], ["swing"], ["walk", 23.5, 9.5], ["chat", "nura"], ["walk", 26.55, 9.5], ["chat", "handover"], ["walk", 32.5, 9.5], ["chat", "return"], ["walk", 32.5, 9.5]];

// ---------- the list ----------

const one = (id, carried = null) => ({ source: id, level: id, carried });
// A damaged save can put armour back even where the level starts a foe bare.
function* savedArmour(k, random, note, at, { touch }) {
  const first = open(k, at, { random, touch }), save = first.toSave(), e = first.state.enemies[0];
  save.floor = at.floor; save.enemies[0].armoured = true;
  save.player = { x: e.x + 1, z: e.z, hearts: 3 };
  const g = open(k, at, { random, touch, save: stored(k, save) }), foe = g.state.enemies[0];
  yield g;
  note(g.usePower("break", plain(foe))); yield g;
  yield* wait(g, 60);
}

// Same walk for the two-copy comparison and all six campaign orders.
const MINE = [
  ["wait", 32], ["chat", "arrival"], ["walk", 7.5, 17.5], ["study", "lamp"],
  ["walk", 9.5, 17.5], ["cast", "lamp"], ["walk", 9.5, 20.5], ["walk", 17.5, 20.5], ["reload"],
  ["walk", 17.5, 14.5], ["walk", 24.5, 14.5], ["walk", 24.5, 17.5], ["walk", 26.5, 17.5], ["study", "transfer"],
  ["walk", 28.5, 17.5], ["cast", "transfer"], ["cast", "transfer"], ["walk", 35.5, 17.5],
  ["lift", 1], ["lift", 0], ["lift", 1], ["walk", 6.5, 7.5], ["study", "pebble"],
  ["walk", 10.5, 7.5], ["walk", 10.5, 12.5], ["walk", 21.5, 12.5], ["walk", 21.5, 6.5], ["cast", "pebble"],
  ["walk", 21.5, 7.5], ["walk", 30.5, 7.5], ["cast", "transfer"], ["cast", "transfer"],
  ["walk", 34.5, 7.5], ["reload"], ["chat", "housing"], ["walk", 36.5, 7.5]
];
export const ROUTES = { kiln: KILN, winding_house: WINDING, mine: MINE };

export function SCRIPTS(k, seeds) {
  const setup = k.data("game"), runs = [], add = (name, make, at, how) => runs.push({ name, seed: 7919 * (runs.length + 1), script: (kit, random, note) => make(kit, random, note, at, how) });
  const rooms = setup.test_rooms.filter((r) => !r.source), plans = setup.test_rooms.filter((r) => r.source && r.source !== "mine"), alone = ["lake", "oasis", "iron_01", ...rooms.map((r) => r.level)];
  const brought = (id) => { const { brings = [] } = k.data(`levels/${id}`); return brings.length ? one(id, bring(brings)) : one(id); };

  for (const touch of [false, true]) {
    const by = touch ? "touch" : "desktop";
    for (const id of alone) {
      if (id === "glove_room") continue; // there's nobody to play it by script: anything() below does
      add(`${id} played, ${by}`, scripted, brought(id), { touch, missFirst: 1 });
      add(`${id} played with reloads, ${by}`, scripted, brought(id), { touch, react: 0.2, every: 9.1 });
      if (["lake", "oasis", "iron_01"].includes(id)) for (const version of [4, 3, 2]) add(`${id} played with trips to the map from version ${version}, ${by}`, scripted, brought(id), { touch, every: 9.1, version, map: true });
    }
    for (const version of [1, 2, 3]) add(`iron_01 played with saves from version ${version}, ${by}`, scripted, one("iron_01"), { touch, every: 11, version });
    add(`iron_01 played without dodging, ${by}`, scripted, one("iron_01"), { touch, dodge: false, seconds: 200 });
    add(`a second material, ${by}`, scripted, { second: true, level: "testglass_01" }, { touch, missFirst: 2 });
    for (const plan of plans) if (plan.level.endsWith("_story")) add(`${plan.source} toured, ${by}`, tour, { source: plan.source, level: plan.level, plan }, { touch, route: plan.source === "kiln" ? KILN : WINDING });
    for (const id of ["lake", "oasis", "iron_01", "sodium_room", "carbon_room", "glove_room"]) add(`${id} from damaged saves, ${by}`, damaged, one(id, bring(id === "iron_01" || id === "oasis" ? ["block"] : ALL, { inventory: { iron: 3 } })), { touch });
    for (const plan of plans) if (plan.powers) add(`${plan.level} from damaged saves, ${by}`, damaged, { source: plan.source, level: plan.level, plan }, { touch }); // their lifts and shutters are put right after a save is
    add(`rare things, ${by}`, rare, null, { touch });
    for (let n = 1; n <= seeds; n++) {
      for (const bare of [false, true]) for (const id of ["iron_01", "power_room", "element_room", "carbon_room", "sodium_room", "copper_room"]) add(`${id} duel${bare ? ", no armour" : ""} ${n}, ${by}`, duel, one(id, bring(ALL, { inventory: { iron: 3 } })), { touch, bare });
      for (const [level, floor] of [["winding_trial", 0], ["winding_trial", 1], ["winding_trial", 2], ["kiln_trial", 0], ["kiln_trial", 1]]) { const plan = plans.find((p) => p.level === level); if (k.storey(k.data(`levels/${plan.source}`), { floor }, plan, level).ground.some((row) => row.includes("E"))) add(`${level} floor ${floor} duel ${n}, ${by}`, duel, { source: plan.source, level, plan, floor }, { touch }); }
      for (const id of [...alone, "bell_yard"]) for (const all of [false, true]) add(`${id} at random${all ? " with every power" : ""} ${n}, ${by}`, anything, all ? one(id, bring(ALL, { inventory: { iron: 3 } })) : brought(id), { touch });
      for (const source of ["winding_house", "kiln"]) k.data(`levels/${source}`).upper.concat(null).forEach((_, floor) => {
        for (const plan of plans.filter((p) => p.source === source)) add(`${plan.level} floor ${floor} at random ${n}, ${by}`, anything, { source, level: plan.level, plan, floor }, { touch });
        const { brings = [], upper } = k.data(`levels/${source}`); add(`${source} floor ${floor} at random ${n}, ${by}`, anything, { source, level: source, floor, carried: bring(floor ? upper[floor - 1].brings ?? brings : brings) }, { touch });
      });
    }
  }
  // Append so every earlier recording keeps its seed.
  for (const touch of [false, true]) for (const level of ["winding_trial", "kiln_trial"]) {
    const plan = plans.find((p) => p.level === level);
    add(`${level} saved armour, ${touch ? "touch" : "desktop"}`, savedArmour, { source: plan.source, level, plan, floor: level === "kiln_trial" ? 1 : 0 }, { touch });
  }
  // Keep every legacy seed. Only the new recordings use the first mine-capable rules.
  const mine = setup.test_rooms.filter(r => r.source === "mine");
  const first = runs.length;
  for (const touch of [false, true]) {
    const by = touch ? "touch" : "desktop";
    const at = plan => ({ source: "mine", level: plan.level, plan });
    const story = mine.find(r => r.level === "mine_story"), trial = mine.find(r => r.level === "mine_trial");
    add("mine toured, " + by, tour, at(story), { touch, route: MINE, finish(g, before, kit, record) {
      if (g.state.mode !== "won" || !g.state.seen.includes("mine.housing")) throw new Error("missed the hoist");
      const source = kit.data("levels/mine"), level = kit.storey(source, { floor: 1 }, story, story.level);
      const home = record(kit.departure(source, level, before, g.toSave(), true));
      if (home.floor !== 0 || home.player.x !== 3.5 || home.player.z !== 17.5) throw new Error("wrong hoist landing");
    } });
    add("mine Brineback, " + by, spray, { ...at(trial), floor: 1 }, { touch });
    add("mine_trial from damaged saves, " + by, damaged, at(trial), { touch });
    for (const floor of [0, 1]) add("mine_story floor " + floor + " from damaged saves, " + by, damaged, { ...at(story), floor }, { touch });
    for (const plan of mine) for (const floor of [0, 1]) for (let n = 1; n <= seeds; n++)
      add(plan.level + " floor " + floor + " at random " + n + ", " + by, anything, { ...at(plan), floor }, { touch });
  }
  for (const run of runs.slice(first)) run.mine = true;
  return runs;
}

// Watch the harmless shot, lock a live lane, dodge, then lure it back through the splash.
function* spray(k, random, note, at, { touch }) {
  const g = open(k, at, { random, touch }), e = g.state.enemies[0];
  yield g;
  place(g, 11.7, 7.5);
  const phase = name => until(g, () => e.phase === name);
  yield* phase("spray");
  if (!e.demo || !e.wet.length) throw new Error("no demonstration spray");
  yield* phase("recover");
  place(g, e.x + 3.7, e.z);
  yield* phase("lock");
  if (e.demo) throw new Error("no live lane");
  const x = g.state.player.x, z = g.state.player.z;
  yield* walk(g, x, z + 1.55);
  yield* phase("spray");
  yield* walk(g, x, z);
  yield* phase("chase");
  yield* until(g, () => g.cellAt(e.x, e.z).puddle, 120);
  for (let i = 0; i < 2; i++) {
    if (!note(g.usePower("pebble", g.autoAim("pebble")))?.ok) throw new Error("no wet throw");
    yield* wait(g, 52);
  }
  if (e.alive || g.state.player.hearts < g.metrics.player.hearts) throw new Error("failed to counter the spray");
  const save = k.packFloor(g.level, null, g.toSave());
  const back = open(k, at, { save: stored(k, save), random, touch });
  yield back;
  if (back.state.enemies[0].alive) throw new Error("the enemy came back");
  yield* walk(back, 21.5, 6.5);
  note(back.usePower("pebble", back.autoAim("pebble")));
  yield* wait(back, 54);
  if (!back.cellAt(24.5, 6.5).broken) throw new Error("the pool failed after an early win");
  return "dodged, won, reloaded and opened the salt face";
}
