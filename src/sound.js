// Every sound is made in code from tones and noise, so there are no audio files to license.
// A bar of metal rings at these multiples of its lowest note, which is why the pings sound like metal.
const BAR = [1, 2.76, 5.4, 8.93], LOUD = 1.5;

export function createSound(on = true) {
  let ctx = null, out = null, hiss = null;
  function wake() { // browsers only allow sound after a click or a key press
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return; }
    const Audio = window.AudioContext ?? window.webkitAudioContext; if (!Audio) return;
    ctx = new Audio(); out = ctx.createGain(); out.gain.value = on ? LOUD : 0;
    const limit = ctx.createDynamicsCompressor(); out.connect(limit).connect(ctx.destination);
    hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const shape = (vol, at, len, attack = 0.004) => { const g = ctx.createGain(), t = ctx.currentTime + at; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + len); g.connect(out); return [g, t]; };
  const tone = (f, to, len, vol, at = 0, type = "sine", attack) => { const [g, t] = shape(vol, at, len, attack), o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + len); o.connect(g); o.start(t); o.stop(t + len + 0.02); };
  const noise = (f, to, len, vol, at = 0, q = 0.8, type = "bandpass", attack) => { const [g, t] = shape(vol, at, len, attack), n = ctx.createBufferSource(), b = ctx.createBiquadFilter(); n.buffer = hiss; n.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + len); n.connect(b).connect(g); n.start(t, Math.random()); n.stop(t + len + 0.02); };
  const ring = (f, len, vol, at = 0) => BAR.forEach((m, i) => f * m < 12000 && tone(f * m, f * m, len / (1 + i * 0.7), vol / (1 + i * 1.3), at));

  const play = {
    lift: () => { noise(130, 440, .68, .32); for (const at of [0,.12,.24,.36]) tone(115,58,.08,.17,at,"triangle"); ring(705,.44,.08,.48); },
    railDive: () => { noise(4800,520,.34,.2); tone(1550,200,.33,.06); },
    wings: () => { for (const at of [0,.16,.32]) noise(1200,4200,.14,.18,at); },
    cue: ({ name }) => {
      if (name === "spanner") for (const at of [0,.38]) { ring(680,.41,.07,at); noise(1900,800,.05,.12,at); }
      if (name === "littleBell") for (const at of [0, 0.42]) ring(1050, 0.9, 0.084, at);
      if (name === "woodKnock") { noise(950, 260, 0.09, 0.38); tone(210, 110, 0.18, 0.16, 0, "triangle"); }
    },
    test: (e) => { if (e.test === "strike") { noise(1800, 500, 0.08, 0.5, 0.15); ring(420, 0.7, 0.24, 0.16); } if (e.test === "heat") { noise(300, 1400, 1.3, 0.28, 0, 0.6, "bandpass", 0.35); for (let i = 0; i < 7; i++) noise(2600, 1500, 0.03, 0.3, 0.2 + Math.random() * 1.1, 3); } if (e.test === "look") [880, 1174, 1568].forEach((f, i) => tone(f, f, 0.45, 0.09, i * 0.09, "triangle")); },
    right: () => [659, 988].forEach((f, i) => tone(f, f, 0.32, 0.16, i * 0.1, "triangle")),
    wrong: () => { tone(196, 147, 0.34, 0.5, 0, "triangle"); noise(300, 160, 0.2, 0.3); },
    unlock: () => { [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.6, 0.14, i * 0.09, "triangle")); ring(523, 1.6, 0.16, 0.46); },
    study: () => { noise(2200, 3400, 0.12, 0.35); tone(523, 523, 0.2, 0.18, 0.04, "triangle"); },
    block: () => { tone(120, 52, 0.28, 0.6); noise(500, 120, 0.22, 0.4); ring(310, 0.6, 0.14, 0.06); },
    lowered: () => { tone(80, 46, 0.2, 0.7); noise(400, 140, 0.2, 0.45); },
    bridge: () => [0, 0.14, 0.28].forEach((t, i) => { ring(330 * (1 + i * 0.19), 0.8, 0.16, t); noise(1500, 500, 0.1, 0.2, t); }),
    cut: () => { for (let i = 0; i < 5; i++) noise(2400 - i * 220, 900, 0.08, 0.4, i * 0.03, 1.6); },
    swing: () => { noise(900, 4200, 0.18, 1.1, 0, 1.2, "bandpass", 0.03); ring(1250, 0.4, 0.13, 0.03); },
    spike: () => { noise(700, 2600, 0.12, 0.8); ring(520, 0.4, 0.24, 0.03); },
    sprayLock: () => { noise(3200, 860, 0.06, 0.55); ring(1180, 0.12, 0.18); },
    spray: () => { noise(3200, 740, 0.36, 0.55, 0, 0.65); noise(850, 260, 0.19, 0.32, 0.13); },
    lock: () => { noise(2400, 1100, 0.06, 0.64); ring(1040, 0.13, 0.23); },
    impact: () => { noise(750, 130, 0.35, 0.8); tone(115, 48, 0.18, 0.4); },
    clang: () => { ring(690, 0.9, 0.34); noise(3200, 1800, 0.06, 0.8); },
    hit: () => { noise(900, 260, 0.16, 1.2); tone(170, 70, 0.22, 0.8); },
    strip: () => { for (let i = 0; i < 9; i++) noise(1400 - i * 90, 400, 0.12, 0.36, i * 0.045, 1.2); ring(230, 1, 0.22, 0.05); },
    crumble: () => { for (let i = 0; i < 12; i++) noise(1300 - i * 60, 300, 0.14, 0.34, i * 0.045, 1); tone(100, 42, 0.6, 0.45); ring(280, 0.9, 0.13, 0.1); },
    gate: () => { for (let i = 0; i < 20; i++) noise(1200 - i * 40, 260, 0.16, 0.34, i * 0.05, 1); tone(90, 38, 0.9, 0.5); [260, 340, 210].forEach((f, i) => ring(f, 1.1, 0.13, 0.12 + i * 0.17)); },
    wake: () => { tone(70, 130, 0.6, 0.45, 0, "sawtooth", 0.12); noise(240, 700, 0.6, 0.3, 0, 1.4, "bandpass", 0.12); },
    windup: () => { tone(110, 300, 0.55, 0.16, 0, "sawtooth", 0.2); noise(600, 2400, 0.55, 0.12, 0, 2, "bandpass", 0.3); },
    charge: () => { noise(320, 1200, 0.4, 1.5, 0, 0.8, "bandpass", 0.05); tone(70, 110, 0.36, 0.35, 0, "sawtooth", 0.05); },
    swell: () => { tone(70, 150, 1, 0.35, 0, "triangle", 0.2); noise(1800, 3200, 1.1, 0.25, 0, 1.2, "bandpass", 0.1); },
    spark: () => { for (const at of [0, 0.12]) { noise(5200, 3000, 0.04, 0.8, at, 2); ring(1500, 0.12, 0.12, at); } },
    ignite: () => { noise(300, 1500, 0.55, 1.2, 0, 0.7, "bandpass", 0.05); tone(80, 150, 0.4, 0.45); },
    steer: () => { noise(420, 760, 1.6, 0.5, 0, 0.8, "bandpass", 0.4); },
    flash: () => { noise(900, 200, 0.4, 1, 0.05, 0.6); },
    flame_out: () => { noise(1500, 260, 0.35, 0.5, 0, 0.8); },
    thud: () => { tone(95, 40, 0.3, 0.7); noise(260, 90, 0.2, 0.5); },
    crash: () => { tone(95, 40, 0.3, 0.7); ring(240, 0.9, 0.24); for (let i = 0; i < 5; i++) noise(1500 - i * 160, 400, 0.12, 0.34, i * 0.04, 1.2); },
    hurt: () => { tone(330, 120, 0.26, 0.45, 0, "square"); noise(800, 200, 0.16, 0.9); },
    fell: () => [330, 262, 196, 131].forEach((f, i) => tone(f, f * 0.97, 0.4, 0.2, i * 0.15, "triangle")),
    respawn: () => { tone(262, 523, 0.45, 0.4, 0, "triangle"); tone(392, 784, 0.45, 0.2, 0.08, "triangle"); },
    enemy_down: () => { for (let i = 0; i < 12; i++) noise(900 - i * 50, 160, 0.16, 0.4, i * 0.06, 1); tone(140, 32, 0.9, 0.6); [523, 659, 784].forEach((f, i) => tone(f, f, 0.5, 0.12, 0.55 + i * 0.1, "triangle")); },
    jump: () => { tone(220, 420, 0.13, 0.22, 0, "triangle"); noise(700, 1500, 0.08, 0.2); },
    land: () => { tone(110, 60, 0.1, 0.4); noise(420, 180, 0.09, 0.35); },
    grab: () => noise(900, 420, 0.1, 0.45),
    splash: () => { noise(1400, 320, 0.35, 0.7, 0, 0.6); tone(240, 90, 0.2, 0.25); },
    lost: () => tone(300, 90, 0.35, 0.3, 0, "triangle"),
    rescued: () => tone(262, 523, 0.3, 0.3, 0, "triangle"),
    bubble: () => { [320, 480, 700].forEach((f, i) => tone(f, f * 1.6, 0.16, 0.2, i * 0.07)); noise(900, 1800, 0.25, 0.25, 0, 1.4); },
    pocket: () => { [260, 390, 560].forEach((f, i) => tone(f, f * 1.5, 0.18, 0.18, i * 0.06)); noise(500, 1500, 0.3, 0.3, 0, 1.2, "bandpass", 0.08); },
    fade: () => noise(1500, 500, 0.25, 0.2, 0, 1, "bandpass", 0.05),
    flare: () => { tone(120, 34, 0.6, 1); noise(1800, 120, 0.55, 1.6, 0, 0.6); noise(3200, 900, 0.18, 0.8); },
    breach: () => { for (let i = 0; i < 14; i++) noise(900 - i * 45, 200, 0.16, 0.36, 0.05 + i * 0.045, 1); tone(80, 36, 0.8, 0.5); },
    wilt: () => { for (let i = 0; i < 6; i++) noise(2200 - i * 180, 900, 0.09, 0.2, i * 0.16, 2); tone(300, 170, 1.1, 0.1, 0, "triangle", 0.1); },
    withered: () => { noise(1600, 500, 0.3, 0.35, 0, 1.4); },
    pop: () => { tone(900, 300, 0.07, 0.35); noise(2400, 900, 0.06, 0.3); },
    stream: () => { noise(500, 2600, 0.3, 0.8, 0, 0.9, "bandpass", 0.03); [420, 610, 540].forEach((f, i) => tone(f, f * 1.4, 0.1, 0.1, 0.05 + i * 0.06)); },
    drift: () => { noise(1400, 500, 0.6, 0.35, 0, 0.7, "bandpass", 0.12); tone(520, 390, 0.5, 0.14, 0, "sine", 0.08); },
    lamp: () => { tone(880, 880, 0.5, 0.12, 0, "triangle", 0.03); tone(1320, 1318, 0.6, 0.07, 0.05, "sine", 0.05); noise(3000, 5200, 0.12, 0.12); },
    dimmed: () => tone(700, 420, 0.3, 0.1, 0, "triangle"),
    pull: () => { tone(220, 330, 0.35, 0.22, 0, "triangle"); noise(600, 1200, 0.3, 0.2, 0, 1, "bandpass"); },
    letgo: () => tone(330, 220, 0.2, 0.14, 0, "triangle"),
    lapsed: () => tone(330, 220, 0.2, 0.14, 0, "triangle"),
    flow: () => { tone(260, 620, 0.45, 0.24, 0, "sine", 0.06); noise(900, 2600, 0.4, 0.3, 0, 0.8, "bandpass"); },
    cooled: () => { noise(5200, 1200, 0.8, 0.45, 0, 0.7); for (let i = 0; i < 4; i++) tone(1400 - i * 180, 900 - i * 120, 0.05, 0.12, 0.1 + i * 0.11); },
    thawed: () => { for (let i = 0; i < 7; i++) tone(1900 - i * 130, 1100 - i * 90, 0.07, 0.14, i * 0.06); noise(2600, 500, 0.5, 0.45, 0.1, 0.7); },
    tankburst: () => { tone(170, 50, 0.4, 0.7); for (let i = 0; i < 6; i++) tone(2100 - i * 160, 1200, 0.06, 0.14, i * 0.04); noise(2800, 400, 0.4, 0.9, 0, 0.6); },
    steam: () => noise(5200, 2200, 0.7, 0.4, 0, 0.7),
    chilled: () => tone(1500, 900, 0.3, 0.08, 0.1),
    relit: () => noise(500, 1400, 0.3, 0.35, 0, 0.8, "bandpass"),
    toss: () => { noise(700, 1700, 0.16, 0.35, 0, 0.8, "bandpass"); tone(320, 520, 0.12, 0.14); },
    paired: () => { tone(760, 1080, 0.14, 0.2); tone(420, 420, 0.1, 0.16, 0.08); },
    dud: () => noise(3800, 1500, 0.4, 0.22, 0, 0.8),
    splosh: () => { tone(150, 40, 0.5, 0.9); noise(1600, 200, 0.5, 1.4, 0, 0.6); noise(4200, 1600, 0.7, 0.4, 0.12, 0.7); },
    toodark: () => tone(180, 130, 0.3, 0.25, 0, "triangle"),
    root: () => { for (let i = 0; i < 5; i++) noise(500 - i * 50, 160, 0.12, 0.6, i * 0.05); tone(110, 60, 0.3, 0.5); },
    anchor: () => { noise(420, 130, 0.2, 0.7); tone(90, 55, 0.3, 0.6); },
    loose: () => noise(700, 260, 0.14, 0.45),
    dash: () => { noise(600, 2200, 0.2, 0.9, 0, 0.8, "bandpass", 0.02); tone(130, 70, 0.18, 0.35); },
    burst: () => { tone(80, 240, 0.25, 0.6); noise(300, 1800, 0.35, 1, 0, 0.7, "bandpass", 0.02); },
    pounce: () => { tone(90, 260, 0.3, 0.5); noise(300, 1500, 0.3, 0.9); },
    slam: () => { tone(120, 38, 0.35, 0.8); noise(500, 120, 0.25, 0.8); },
    brace: () => { tone(150, 60, 0.3, 0.8); noise(900, 200, 0.2, 1); },
    stale: () => { noise(420, 140, 0.4, 0.5, 0, 0.9); tone(170, 110, 0.35, 0.3, 0, "triangle"); },
    current: () => noise(500, 1500, 0.7, 0.5, 0, 0.7, "bandpass", 0.15),
    undertow: () => { noise(900, 160, 0.8, 0.6, 0, 0.7, "bandpass", 0.1); tone(150, 60, 0.8, 0.3); },
    gasp: () => { noise(900, 400, 0.35, 0.4, 0, 1.2, "bandpass", 0.1); tone(240, 150, 0.4, 0.2); },
    heartbeat: () => { tone(62, 44, 0.12, 0.7); tone(56, 40, 0.12, 0.5, 0.17); },
    gust: () => { noise(260, 900, 1.9, 0.55, 0, 0.7, "bandpass", 0.5); noise(700, 1500, 1.4, 0.2, 0.2, 1.6, "bandpass", 0.5); },
    sinking: () => { noise(300, 120, 0.7, 0.4, 0, 0.8, "bandpass", 0.1); },
    swallowed: () => { noise(420, 90, 0.5, 0.8, 0, 0.8); tone(130, 50, 0.45, 0.4); },
    mark: () => { for (let i = 0; i < 4; i++) noise(2600 - i * 300, 1400, 0.09, 0.3, i * 0.09, 2.2, "bandpass", 0.02); },
    back: () => { noise(2600, 500, 0.28, 0.6, 0, 1.2, "bandpass", 0.04); tone(620, 210, 0.24, 0.3, 0, "triangle"); tone(210, 330, 0.16, 0.24, 0.2, "triangle"); },
    split: () => { ring(1900, 0.25, 0.2); for (let i = 0; i < 12; i++) noise(1000 - i * 50, 220, 0.15, 0.36, 0.04 + i * 0.04, 1); tone(95, 38, 0.7, 0.5, 0.04); },
    uncover: () => { ring(1900, 0.25, 0.2); for (let i = 0; i < 9; i++) noise(1200 - i * 80, 320, 0.13, 0.36, 0.03 + i * 0.04, 1.1); tone(120, 50, 0.4, 0.4, 0.03); },
    burn: () => { for (let i = 0; i < 4; i++) noise(700 - i * 70, 260, 0.08, 0.4, i * 0.05, 1.3); },
    glow: () => noise(420, 900, 0.5, 0.22, 0, 1.2, "bandpass", 0.2),
    kindle: () => { noise(260, 1300, 1.5, 0.8, 0, 0.7, "bandpass", 0.12); tone(70, 110, 1.2, 0.3, 0, "sawtooth", 0.2); },
    char: () => { for (let i = 0; i < 8; i++) noise(2400 - i * 160, 900, 0.05, 0.36, i * 0.1, 2); },
    burned: () => { for (let i = 0; i < 6; i++) noise(700 - i * 60, 180, 0.13, 0.34, i * 0.05, 1); },
    ash: () => noise(900, 300, 0.3, 0.16, 0, 1),
    hollow: () => tone(300, 90, 0.35, 0.3, 0, "triangle"),
    surge: (e) => { if (e.element === "heat") { noise(300, 1300, 0.6, 0.5, 0, 0.7, "bandpass", 0.1); return; } for (let i = 0; i < 6; i++) noise(3400 - i * 260, 1800, 0.05, 0.4, i * 0.045, 2.4); tone(210, 420, 0.32, 0.13, 0, "sawtooth", 0.02); },
    started: () => { tone(48, 132, 1.1, 0.4, 0.05, "sawtooth", 0.3); noise(260, 900, 1, 0.35, 0.05, 1, "bandpass", 0.3); tone(90, 50, 0.4, 0.5, 0.5); },
    shock: (e) => { for (let i = 0; i < 4; i++) noise((e.element === "heat" ? 1200 : 3600) - i * 300, 700, 0.06, 0.6, i * 0.04, 2); },
    wire: () => { noise(1800, 4200, 0.12, 0.5, 0, 1.4); ring(980, 0.5, 0.12, 0.08); noise(420, 1100, 0.7, 0.4, 0.15, 0.8, "bandpass", 0.25); },
    afterglow: (e) => { (e.element === "heat" ? [294, 440, 587] : [587, 880, 1175]).forEach((f, i) => tone(f, f * 1.06, 0.4, 0.11, i * 0.05, "triangle")); noise(2600, 3800, 0.25, 0.25, 0, 2, "bandpass", 0.05); },
    faded: () => { tone(523, 330, 0.3, 0.1, 0, "triangle"); noise(1400, 500, 0.18, 0.15); },
    fizzle: () => noise(500, 200, 0.12, 0.8),
    won: () => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f, 1.1, 0.14, i * 0.13, "triangle")); ring(392, 2.4, 0.18, 0.6); },
  };
  return { wake, handle: (e) => { if (ctx && on) play[e.type]?.(e); }, toggle: () => { on = !on; if (out) out.gain.value = on ? LOUD : 0; return on; }, get on() { return on; } };
}
