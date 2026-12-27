// Thumb controls: drag on the left half to walk, tap anywhere else to use a power there. The jump button is in ui.js.
// The stick appears under your thumb, so you never have to look for it.
const REACH = 46, DEAD = 0.28;

export function createTouch({ stage, canvas, listen, tap }) {
  const stick = document.createElement("div"), knob = document.createElement("i"); stick.className = "stick"; stick.setAttribute("aria-hidden", "true"); stick.append(knob); stage.append(stick);
  const move = { x: 0, z: 0 }; let id = null, from = null, dragged = false, began = 0;
  const here = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, width: r.width }; };
  function rest() { id = null; move.x = move.z = 0; knob.style.transform = ""; stick.style.cssText = ""; stick.classList.remove("held"); }

  listen(canvas, "pointerdown", (e) => {
    if (e.pointerType === "mouse") return;
    const at = here(e);
    if (id !== null || at.x > at.width * 0.5) return tap(at);
    id = e.pointerId; from = at; dragged = false; began = performance.now(); try { canvas.setPointerCapture(id); } catch { /* a made-up pointer in a test */ }
  });
  listen(canvas, "pointermove", (e) => {
    if (e.pointerId !== id) return;
    const at = here(e), dx = at.x - from.x, dy = at.y - from.y, length = Math.hypot(dx, dy);
    if (!dragged) { if (length < 9) return; dragged = true; stick.classList.add("held"); stick.style.left = `${from.x}px`; stick.style.top = `${from.y}px`; }
    const pull = Math.min(1, length / REACH); knob.style.transform = `translate(${(dx / length) * pull * REACH}px, ${(dy / length) * pull * REACH}px)`;
    move.x = pull > DEAD ? dx / length : 0; move.z = pull > DEAD ? dy / length : 0;
  });
  const end = (e) => { if (e.pointerId !== id) return; const quick = !dragged && performance.now() - began < 350, at = from; rest(); if (quick && e.type === "pointerup") tap(at); };
  listen(canvas, "pointerup", end); listen(canvas, "pointercancel", end); listen(window, "blur", rest);
  return { move, rest, remove: () => stick.remove() };
}
