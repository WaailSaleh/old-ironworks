// The parts every screen is built from: elements, sprites as small pictures, and button faces in big pixels.
// Everything from the data files goes in as text, never as markup.

export const h = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, "");
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  e.append(...kids.flat(3).filter((k) => k != null && k !== false && k !== ""));
  return e;
};
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
// A second finger never makes a click, so with a thumb on the stick these have to act on the touch itself.
// Lifting a finger makes the browser click whatever is there by then. If the button just opened a panel, that's a button on the panel, so swallow it.
function guard(button) {
  const off = () => { removeEventListener("click", swallow, true); removeEventListener("pointerdown", off, true); };
  const swallow = (e) => { if (!e.detail) return; off(); if (!button.contains(e.target)) { e.preventDefault(); e.stopPropagation(); } };
  addEventListener("click", swallow, true); addEventListener("pointerdown", off, true);
}
export const onTap = (run) => { let touched = false; return { onpointerdown: (e) => { touched = e.pointerType !== "mouse"; if (touched && !e.currentTarget.disabled) { guard(e.currentTarget); run(e); } }, onclick: (e) => { if (!touched || !e.detail) run(e); touched = false; e.currentTarget.blur(); } }; };
export const wide = (label, run, main = false, more = {}) => h("button", { class: `wide${main ? " main" : ""}`, onclick: run, ...more }, label);
export const card = (title, ...kids) => h("div", { class: "card" }, title && h("b", {}, title), ...kids);
// When a panel changes what it shows, taps and keys meant for what was there before are ignored for a moment. Call the answer with what the panel shows now.
export function settling(panel, wait = 350) {
  let showing = null, since = -Infinity; panel.addEventListener("click", (e) => { if (performance.now() - since < wait) { e.preventDefault(); e.stopPropagation(); } }, true);
  return (now, first = false) => { if (now === showing) return; showing = now; if (now !== null && !first) since = performance.now(); };
}
// A row of choices, one of them on.
export const chips = (name, options, chosen, pick) => h("div", { class: "chips", role: "group", "aria-label": name, "data-set": name }, options.map((o) => h("button", { "aria-pressed": String(o === chosen), onclick: () => pick(o) }, o)));
// Asks once more before doing something you can't undo.
export function sure(label, question, run, more = {}) { let asked = 0; const b = wide(label, () => { if (asked) return performance.now() - asked > 600 && run(); asked = performance.now(); /* a double tap isn't a yes */ b.textContent = question; }, false, more); return b; }

export function createArt({ sprites, palette }) {
  const drawn = new Map();
  function source(name, frame, rows) {
    const id = `${name}/${frame}/${rows}`; if (drawn.has(id)) return drawn.get(id);
    const art = sprites[name].frames[frame].slice(0, rows), c = h("canvas", { width: art[0].length, height: art.length }), g = c.getContext("2d");
    art.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== ".") { g.fillStyle = palette[ch]; g.fillRect(x, y, 1, 1); } })); drawn.set(id, c); return c;
  }
  // scale: how many pixels of screen for each pixel of the drawing. rows: only this many from the top.
  function pix(name, scale = 2, { frame = "0", rows } = {}) {
    const from = source(name, frame, rows), c = h("canvas", { width: from.width, height: from.height, "aria-hidden": "true" }); c.getContext("2d").drawImage(from, 0, 0);
    c.style.width = `${from.width * scale}px`; c.style.height = `${from.height * scale}px`; return c;
  }
  return { pix, source };
}

// Button faces: a dark rim, a lit top and a shaded bottom. The square ones stretch, with their corners kept whole.
const TONES = { panel: ["#55303a", "#7b4e57", "#3f222a"], hot: ["#ffc247", "#ffe08e", "#c98716"], cream: ["#e9d6bd", "#fff4e2", "#b99f8a"], dim: ["#341b20", "#46282e", "#2b161a"], empty: ["#2f181c", "#46282e", "#281317"] };
export function paintFaces(root) {
  const K = 6, face = (n, [mid, lit, low], round) => {
    const c = h("canvas", { width: n * K, height: n * K }), g = c.getContext("2d"), inside = (x, y, r) => (round ? Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) < n / 2 - r : x >= r && y >= r && x < n - r && y < n - r && Math.min(x - r, n - r - 1 - x) + Math.min(y - r, n - r - 1 - y) >= 1);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (inside(x, y, 0)) { g.fillStyle = !inside(x, y, 1) ? "#1f0f13" : !inside(x, y - 1, 1) ? lit : !inside(x, y + 2, 1) ? low : mid; g.fillRect(x * K, y * K, K, K); }
    return `url(${c.toDataURL()})`;
  };
  for (const [name, tone] of Object.entries(TONES)) { root.style.setProperty(`--face-${name}`, face(9, tone, false)); root.style.setProperty(`--round-${name}`, face(29, tone, true)); }
}
