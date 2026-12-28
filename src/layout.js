// Which of the three layouts to use, and how big. style.css does the rest.
// up: a phone held upright, with a panel under the picture. side: a phone on its side, with a grip under each hand. desk: one line along the bottom.
import { MOST } from "./order.js";

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function layoutFor(w, h, touch) {
  const kind = touch ? (w > h ? "side" : "up") : w < 700 || w < h * 0.8 ? "up" : "desk", fit = Math.min(w / 1160, h / 640);
  const zoom = touch ? (Math.min(w, h) >= 700 ? 1.3 : 1) : kind === "up" ? 1 : fit > 1 && fit < 1.25 ? 1 : clamp(fit, 0.6, 2);
  const most = kind === "side" ? clamp(Math.floor((Math.min(h / zoom, 420) - 72) / 49), 1, MOST) : MOST; // how many powers fit without any getting too small for a thumb
  return { kind, zoom, most };
}

export function createLayout(touch) {
  const now = { touch, version: 0 }, watchers = new Set();
  function refresh() {
    const { kind, zoom, most } = layoutFor(innerWidth, innerHeight, now.touch), { classList, style } = document.body;
    Object.assign(now, { kind, zoom, most }); now.version++;
    for (const k of ["up", "side", "desk"]) classList.toggle(k, k === kind); classList.toggle("touch", now.touch); style.setProperty("--z", zoom);
    for (const f of watchers) f();
  }
  addEventListener("resize", refresh);
  document.addEventListener("fullscreenchange", refresh);
  document.addEventListener("webkitfullscreenchange", refresh);
  refresh();
  return Object.assign(now, { setTouch: (on) => { if (now.touch !== on) { now.touch = on; refresh(); } }, watch: (f) => { watchers.add(f); return () => watchers.delete(f); } });
}
