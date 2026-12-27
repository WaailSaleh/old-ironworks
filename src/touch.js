// Thumb controls: drag on the pad to walk, tap the picture to use the chosen power right there. The buttons are in hud.js.
// The stick jumps to your thumb, so you never have to hit it dead centre.
const REACH = 46, DEAD = 0.28;

export function createTouch({ pad, stick, canvas, layout, listen, tap }) {
  const knob = stick.firstElementChild, move = { x: 0, z: 0 }; let id = null, from = null;
  function rest() { id = null; move.x = move.z = 0; knob.style.transform = ""; stick.style.translate = ""; stick.classList.remove("held"); }

  listen(pad, "pointerdown", (e) => {
    if (id !== null || (e.pointerType === "mouse" && e.button)) return;
    e.preventDefault(); id = e.pointerId; try { pad.setPointerCapture(id); } catch { /* a made-up pointer in a test */ }
    const r = stick.getBoundingClientRect(), p = pad.getBoundingClientRect(), half = r.width / 2, keep = (v, a, b) => (a > b ? (a + b) / 2 : Math.min(b, Math.max(a, v)));
    from = { x: keep(e.clientX, p.left + half, p.right - half), y: keep(e.clientY, p.top + half, p.bottom - half) }; // the whole stick stays on the pad
    stick.classList.add("held"); stick.style.translate = `${(from.x - r.left - half) / layout.zoom}px ${(from.y - r.top - half) / layout.zoom}px`;
    pull(e);
  });
  function pull(e) {
    const dx = (e.clientX - from.x) / layout.zoom, dy = (e.clientY - from.y) / layout.zoom, length = Math.hypot(dx, dy) || 1, far = Math.min(1, length / REACH);
    knob.style.transform = `translate(${(dx / length) * far * REACH}px, ${(dy / length) * far * REACH}px)`;
    move.x = far > DEAD ? dx / length : 0; move.z = far > DEAD ? dy / length : 0;
  }
  listen(pad, "pointermove", (e) => { if (e.pointerId === id) pull(e); });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) listen(pad, type, (e) => { if (e.pointerId === id) rest(); });
  listen(window, "blur", rest);
  listen(canvas, "pointerdown", (e) => { if (e.pointerType === "mouse") return; const r = canvas.getBoundingClientRect(); tap({ x: e.clientX - r.left, y: e.clientY - r.top }); });
  return { move, rest };
}
