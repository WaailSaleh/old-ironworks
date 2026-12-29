// Studying something, and the quiz about it.

export function makeStudy(w) {
  const { state, level, random, M, cellAt, feet, emit, gap2, grounded } = w;

  function canStudy(s) {
    const p = state.player;
    return !s.marked || (state.mark && grounded(p) && !p.lost && cellAt(p.x,p.z).hazard === "hollow"
      && Math.abs(feet(p)-s.cell.height) <= M.world.climb && gap2(s,p) <= M.study_reach);
  }
  function openStudy(s = state.near) {
    if (!s || state.mode !== "play" || !canStudy(s)) return false;
    state.mode = "study";
    state.study = { name: s.name, layer: s.layer, x: s.x, z: s.z, phase: state.unlocked.includes(s.layer.power) ? "review" : "tests", queue: [], asked: {}, question: null };
    emit("study", { x: s.x, z: s.z });
    return true;
  }
  const testsLeft = () => state.study.layer.facts.filter((f) => !state.learned.includes(f.id));
  function runTest(test) {
    const fact = state.study.layer.facts.find((f) => f.test === test);
    if (!state.learned.includes(fact.id)) state.learned.push(fact.id);
    emit("test", { test, tool: fact.tool ?? { strike: "hammer", heat: "flame", look: "lens" }[test], name: state.study.name, x: state.study.x, z: state.study.z });
    return fact;
  }
  function startQuiz() {
    if (testsLeft().length) return false;
    Object.assign(state.study, { phase: "quiz", queue: state.study.layer.facts.map((f) => f.id) });
    ask();
    return true;
  }
  function ask() {
    const s = state.study, fact = s.layer.facts.find((f) => f.id === s.queue[0]), n = s.asked[fact.id] ?? 0;
    const q = fact.questions[n % fact.questions.length], order = q.options.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    s.asked[fact.id] = n + 1;
    s.question = put(fact, q, order, null);
  }
  function put(fact, q, order, picked) { return { id: q.id, fact, order, prompt: q.prompt, options: order.map((i) => q.options[i]), right: order.indexOf(q.answer), why: q.why, picked }; }
  function answer(slot) {
    const s = state.study, q = s.question;
    if (q.picked !== null) return null;
    q.picked = slot;
    const right = slot === q.right;
    state.stats.asked += 1;
    if (!right) { state.stats.wrong += 1; state.stats.missed.push(q.id); }
    else { if (s.asked[q.fact.id] === 1 && !state.stats.tried.includes(q.fact.id)) state.stats.firstTry += 1; s.queue.shift(); }
    if (!state.stats.tried.includes(q.fact.id)) state.stats.tried.push(q.fact.id); // leaving and asking again doesn't make it a first try
    emit(right ? "right" : "wrong");
    return right;
  }
  function next() { // after an answer: the next fact, another question on the same fact, or the power
    const s = state.study;
    if (s.question?.picked === null) return;
    if (s.queue.length) return ask();
    s.phase = "unlocked"; s.question = null;
    if (!state.unlocked.includes(s.layer.power)) state.unlocked.push(s.layer.power); state.selected = s.layer.power;
    state.checkpoint = w.spot();
    emit("unlock", { power: s.layer.power });
  }
  function closeStudy() {
    const got = state.study?.phase === "unlocked" ? state.study.layer.power : null;
    state.study = null; state.mode = "play"; state.cool = state.swung = 0.25;
    state.player.safe = 0.7; // a moment to get your bearings
    if (got && got === level.wakesOn) for (const e of state.enemies) w.wake(e);
  }

  return { canStudy, openStudy, testsLeft, runTest, startQuiz, put, answer, next, closeStudy };
}
