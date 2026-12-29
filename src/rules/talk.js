// Talking: one line at a time, and some lines ask you to pick an answer. Each scene plays once.

export function makeTalk(w) {
  const { state, level, emit } = w;

  function lineNow() {
    const line = state.talk?.scene.lines[state.talk.line] ?? null;
    const change = line?.variants?.find(v => state.seen.includes(v.seen));
    return change ? { ...line, text: change.text } : line;
  }
  function talkOn(pick = null) {
    const line = lineNow(); if (!line || (line.choices ? !Number.isInteger(pick) || !line.choices[pick] : pick !== null)) return false;
    if (pick !== null) { state.talk.picked.push(pick); if (state.talk.scene.counts) count(pick); }
    state.talk.line += 1; if (!lineNow()) endTalk(); else { emit("line"); if (lineNow().cue) emit("cue", { name: lineNow().cue }); }
    return true;
  }
  // Nobody is told, but these answers choose your people: most of one kind wins, and the last breaks a tie. This has nothing to do with the quizzes.
  function count(pick) {
    const { peoples, questions } = level.choosing; state.picks.push(pick); if (state.picks.length < questions) return;
    const votes = peoples.map((_, i) => state.picks.filter((k) => k === i).length), most = Math.max(...votes); state.people = peoples[votes.filter((v) => v === most).length > 1 ? state.picks.at(-1) : votes.indexOf(most)].id;
  }
  const last = level.scenes.find((s) => s.finale), READ = last && `${last.id}.read`, storyEnds = () => !!last && state.mode === "play" && state.seen.includes(last.id) && !state.seen.includes(READ), storyRead = () => { if (storyEnds()) state.seen.push(READ); }; // the closing panel
  const skipTalk = () => (state.talk?.scene.skip ? (endTalk(), true) : false);
  function releaseShutters() {
    for (const cell of level.cells) if (cell.latch) cell.broken = state.seen.includes(cell.latch);
  }
  // A speaker can ask for a fresh approach before starting another conversation.
  let leave = null;
  function resumeTalks() {
    const last = level.scenes.find(s => s.leave_after && state.seen.includes(s.id) && w.isMet({ until: s.when }));
    leave = last?.when ?? null;
  }
  function waitingForSpace() {
    if (leave && !w.isMet({ until: leave })) leave = null;
    return leave;
  }
  function endTalk() { const { scene, picked } = state.talk; if (scene.leave_after) leave = scene.when; for (const id of [scene.id, ...(scene.also ?? [])]) if (!state.seen.includes(id)) state.seen.push(id); releaseShutters(); state.talk = null; state.mode = "play"; state.cool = state.swung = 0.25; state.player.safe = 0.7; emit("talked", { scene: scene.id, picked }); }

  return { resumeTalks, waitingForSpace, lineNow, talkOn, storyEnds, storyRead, skipTalk, releaseShutters };
}
