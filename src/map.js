// The map: a cloth that fills in with the places you know. It never shows how much is left to find.
import { h, wide } from "./dom.js";
import { opened } from "./journey.js";

const PIXEL = 2, BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]; // the cloth's edge fades in this pattern of dots
const CLEAR = { mine: 1.1, kiln: 1.04, tower: 1.18, bell: 1.15, lake: 1.75, oasis: 1.5, works: 1.55 }, HEAD = { mine: [-23,-12], kiln: [-21,-12], tower: [-23, -9], bell: [-26, -8], lake: [0, -34], oasis: [0, -34], works: [-37, -14] }; // how much shows round each place, and where your marker goes
// On a short phone the fifth pin would cover the one below it.
const spotOf = (place, w, h, count) => count >= 5 && w > h && h <= 276 && place.compact
  ? place.compact : place[w > h ? "wide" : "upright"];
const unsure = (place, seen) => !!place.at_first && !seen.includes(place.at_first.until); // until you've seen where you are, a place is a mystery
export const namesFor = (place, seen) => (unsure(place, seen) ? place.at_first : place);

export function drawMap(W, H, { places, trails }, { known, here, carried: { seen: talks } }, art) {
  const w = Math.ceil(W / PIXEL), height = Math.ceil(H / PIXEL), c = h("canvas", { width: w, height, role: "img" }), g = c.getContext("2d"), isWide = W > H, size = isWide ? 34 : 38, lost = (p) => unsure(p, talks), first = known.length === 1 && lost(places.find((p) => p.id === known[0]));
  let seed = 5; const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646, dot = (x, y, colour, a = 1, b = 1) => { g.fillStyle = colour; g.fillRect(Math.round(x), Math.round(y), a, b); };
  const at = (p) => { const [x, y] = spotOf(p, W, H, known.length); return [Math.round(x * w), Math.round(y * height)]; }, seen = places.filter((p) => known.includes(p.id)), paths = trails.map((t) => t.map((id) => seen.find((p) => p.id === id))).filter((t) => t.every(Boolean));
  dot(0, 0, "#e3c487", w, height); for (let i = 0; i < (w * height) / 26; i++) dot(rnd() * w, rnd() * height, rnd() > 0.5 ? "#d9b674" : "#ecd39c", 2);
  for (let i = 0; i < (w * height) / 520; i++) { const x = rnd() * w, y = rnd() * height, l = 10 + rnd() * 18; for (let k = 0; k < l; k++) { const t = k / l, up = Math.sin(t * Math.PI) * l * 0.24; dot(x + k, y - up, "#c4985a"); dot(x + k, y - up + 1, "#f2dcaa", 1, 2); if (t > 0.5) dot(x + k, y - up + 2, "#d2a968", 1, up * 0.7); } } // dunes

  const palm = (x, y) => { dot(x, y - 9, "#7d5230", 2, 10); for (const [a, b, m, f] of [[-6, -9, 5, 2], [3, -9, 5, 2], [-4, -12, 4, 2], [2, -12, 4, 2], [-8, -7, 2, 3], [8, -7, 2, 3], [-1, -13, 4, 3]]) dot(x + a, y + b, a % 2 ? "#5f9a45" : "#83b956", m, f); dot(x - 4, y + 1, "#c4985a", 12); };
  const pictures = {
    lake(lx, ly) {
      const far = (x, y) => { const a = Math.atan2(y - ly, x - lx); return Math.hypot((x - lx) / 1.25, y - ly) / (size * (1 + 0.1 * Math.sin(a * 3 + 1) + 0.07 * Math.sin(a * 5))); };
      for (let y = 0; y < height; y++) for (let x = 0; x < w; x++) { const d = far(x, y); if (d < 1.16) dot(x, y, d > 1.07 ? "#8fb155" : d > 1 ? "#f0dfb8" : d > 0.9 ? "#6accc6" : d > 0.6 ? "#3fa3a8" : "#2b8791"); }
      for (let i = 0; i < 26; i++) { const a = rnd() * 6.3, q = rnd() * 0.75; dot(lx + Math.cos(a) * size * q * 1.2, ly + Math.sin(a) * size * q, "#8fdcd6", 5); }
    },
    oasis(x, y) { for (const [a, b] of [[-16, -7], [-9, 14], [15, 12], [19, -8]]) palm(x + a, y + b); for (let i = 0; i < 6; i++) dot(x - 9 + i * 3, y - 8, i % 2 ? "#fff4e2" : "#c9573a", 3, 6); dot(x - 9, y - 2, "#7d5230", 1, 7); dot(x + 8, y - 2, "#7d5230", 1, 7); dot(x - 6, y - 1, "#6d4a34", 12, 5); },
    mine(x, y) {
      // Timber pithead, white salt terraces and the black mouth of the cage.
      for (let i = 0; i < 5; i++) {
        dot(x - 20 + i * 3, y + 8 - i * 5, "#87adbd", 39 - i * 6, 5);
        dot(x - 20 + i * 3, y + 8 - i * 5, "#e1f6ee", 39 - i * 6, 2);
      }
      dot(x - 7, y - 5, "#26344c", 15, 17);
      for (const a of [-9, 7]) dot(x + a, y - 10, "#704535", 3, 22);
      dot(x - 12, y - 10, "#9c5930", 25, 4); dot(x, y - 6, "#e2c076", 1, 5);
      dot(x - 2, y - 1, "#de7637", 5, 5); dot(x - 1, y, "#fff790", 3, 3);
      for (const a of [-4, 3]) dot(x + a, y + 9, "#405863", 2, 6);
    },
    kiln(x,y) {
      for (let i=0; i<15; i++) {
        dot(x-6-i,y-9+i,"#563346",13+2*i,2);
        dot(x-5-i,y-9+i,"#a94832",6+i,2);
        dot(x-3+Math.round(Math.sin(i)*2),y-9+i,"#ff9535",4,2);
      }
      dot(x-6,y-11,"#ffd363",13,3); dot(x-2,y-17,"#ad7564",7,3); dot(x+2,y-21,"#bc8774",8,3);
    },
    tower(x,y) {
      for (let f=0; f<3; f++) {
        const b = y + 9 - f*9;
        dot(x-12,b-7,"#713738",25,9);
        for(const i of [-9,-2,5]) dot(x+i,b-5,"#ffd984",4,4);
        dot(x-14,b-8,"#2e4853",29,2);
      }
      for(const i of [-9,8]) dot(x+i,y-24,"#3a3040",2,7);
      dot(x-10,y-24,"#b75729",21,3); dot(x-3,y+3,"#352530",7,8);
    },
    bell(x, y) {
      for (const a of [-13, 11]) dot(x + a, y - 13, "#754130", 3, 27);
      dot(x - 16, y - 15, "#55303a", 33, 4);
      for (let b = 0; b < 15; b++) {
        const half = 4 + Math.floor(b * b / 48);
        dot(x - half, y - 10 + b, "#8d4820", half * 2, 1);
        dot(x - half + 1, y - 10 + b, "#e8a320", half * 2 - 3, 1);
        dot(x - half + 2, y - 10 + b, "#fff1ac", 2, 1);
      }
      dot(x - 10, y + 4, "#5e3230", 20, 3); dot(x - 2, y + 7, "#9e572e", 4, 4);
    },
    works(x, y) {
      dot(x - 19, y + 14, "#c4985a", 40, 2); dot(x - 19, y - 4, "#a9584a", 38, 18); for (let b = 0; b < 18; b += 3) for (let a = ((b / 3) % 2) * 3; a < 38; a += 6) dot(x - 19 + a, y - 4 + b, "#8f473d", 1, 3); dot(x - 21, y - 7, "#dcc59b", 42, 3);
      for (const q of [-13, 5]) { dot(x + q, y - 25, "#9b4c40", 7, 19); dot(x + q - 1, y - 27, "#dcc59b", 9, 3); } dot(x - 4, y + 4, "#3a1f24", 9, 10); dot(x - 2, y + 7, "#ff8a2b", 5, 7); for (const [a, b, s] of [[-10, -34, 6], [-6, -41, 8], [8, -33, 5]]) dot(x + a, y + b, "#efe6da", s, 4);
    },
  };
  for (const [a, b] of paths) { const [ox, oy] = at(a), [ix, iy] = at(b); for (let i = 0; i <= 26; i += 2) { const t = i / 26; dot(ox + 14 + (ix - ox - 20) * t, oy - 6 + (iy + 16 - oy) * t + Math.sin(t * 6.3) * 9, "#8f473d", 4, 2); } }
  for (const p of seen) if (first || !lost(p) || p.at_first.drawn) pictures[p.art](...at(p));

  const clear = [...seen.map((p) => [...at(p), size * (first ? 1.02 : CLEAR[p.art]), 1.2]), ...paths.flatMap(([a, b]) => { const [ox, oy] = at(a), [ix, iy] = at(b); return [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => [ox + (ix - ox) * t, oy + (iy - oy) * t, size * 0.75, 1]); })];
  for (let y = 0; y < height; y++) for (let x = 0; x < w; x++) { let near = Infinity; for (const [a, b, r, squash] of clear) near = Math.min(near, Math.hypot((x - a) / squash, y - b) / r); if ((near - 1) * 3.2 > (BAYER[(y % 4) * 4 + (x % 4)] + 0.5) / 16) dot(x, y, (x + y) % 9 === 0 ? "#c3a06a" : "#cdab74"); } // blank cloth
  for (const [q, colour] of [[0, "#3a1f24"], [1, "#6d434a"], [2, "#6d434a"], [4, "#a9584a"]]) { g.strokeStyle = colour; g.strokeRect(q + 0.5, q + 0.5, w - 1 - q * 2, height - 1 - q * 2); }
  const cx = w - 24, cy = height - (isWide ? 26 : 28); for (let i = -10; i <= 10; i++) { dot(cx + i, cy, "#8f473d"); dot(cx, cy + i, "#8f473d"); } for (let i = 0; i < 5; i++) dot(cx - 2 + i / 2, cy - 11 + i, "#3a1f24", 5 - i); dot(cx - 2, cy - 2, "#ffc247", 5, 5);
  const you = seen.find((p) => p.id === here); if (you) { const [x, y] = at(you), [a, b] = first ? [0, -8] : HEAD[you.art]; g.drawImage(art.source("player", "down_0", 15), x - 10 + a, y + b); if (!first) for (let i = 0; i < 4; i++) dot(x - 3 + i + a, y + 16 + i + b, "#201826", 7 - i * 2); }
  c.setAttribute("aria-label", `Map: ${seen.map((p) => namesFor(p, talks).name).join(", ")}`); return c;
}

// The cloth and a button under each place. pick: called with a place's id. Leave it out for a map that's only for looking.
export function mapView(box, chart, trip, art, layout, { chosen = trip.here, pick = null } = {}) {
  const W = box.clientWidth, H = box.clientHeight; if (!W || !H) return null;
  const cloth = h("div", { class: "cloth" }, drawMap(W, H, chart, trip, art)), pins = chart.places.filter((p) => trip.known.includes(p.id)).map((p) => {
    const [x, y] = spotOf(p, W, H, trip.known.length), name = namesFor(p, trip.carried.seen).name, pin = h(pick ? "button" : "span", { class: "pin", "data-place": p.id, "aria-pressed": pick && String(p.id === chosen), onclick: () => pick?.(p.id) }, name), half = name.length * 4.4 + 16;
    if (p.id === chosen) cloth.style.transformOrigin = `${x * 100}% ${y * 100}%`; pin.classList.toggle("on", p.id === chosen); pin.style.left = `${Math.min(W - half, Math.max(half, x * W))}px`;
    // On a short phone reserve a full tap target for the lower row of pins.
    const top = trip.known.length >= 5 && W > H && H <= 276 && y < 0.5;
    pin.style.top = Math.max(2, Math.min(H - (top ? 100 : 52), y * H + 34)) + "px"; return pin;
  });
  box.replaceChildren(cloth, ...pins); return cloth;
}

// The screen that Start opens.
export function createMapScreen({ stage, chart, art, layout, calm, go, back }) {
  const box = h("div", { class: "map-view" }), words = h("div", { class: "who solo" }), foot = h("div", { class: "say foot" }), screen = h("section", { class: "map-screen", role: "dialog", "aria-label": "Map", hidden: true }, box, foot);
  stage.append(screen); let trip = null, chosen = null, cloth = null, leaving = false;
  function draw(focus = false) {
    if (screen.hidden || leaving) return; const place = chart.places.find((p) => p.id === chosen), { name, text } = namesFor(place, trip.carried.seen), start = wide("Go", leave, true, { disabled: !place.level });
    words.replaceChildren(h("div", {}, h("b", {}, name), h("p", {}, text))); foot.replaceChildren(words, h("div", { class: "row2" }, wide("Title screen", back), start));
    cloth = mapView(box, chart, trip, art, layout, { chosen, pick: (id) => { chosen = id; draw(true); } }); if (focus) start.focus({ preventScroll: true });
  }
  async function leave() { if (leaving) return; leaving = true; for (const b of screen.querySelectorAll("button")) b.disabled = true; if (!calm()) { cloth?.classList.add("into"); await new Promise((done) => setTimeout(done, 850)); } try { await go(chosen); } finally { leaving = false; } }
  layout.watch(() => draw());
  // Once you've finished a place, point at one it opened that you haven't been to.
  const next = (trip) => { const at = chart.places.find((p) => p.id === trip.here); return (trip.places[at?.level]?.done && opened(at, trip).find((id) => !trip.places[chart.places.find((p) => p.id === id)?.level])) || trip.here; };
  return { open(where) { trip = where; chosen = next(where); screen.hidden = false; draw(true); }, close: () => (screen.hidden = true), get isOpen() { return !screen.hidden; } };
}
