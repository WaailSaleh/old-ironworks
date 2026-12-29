// Wire: hang it from a hook overhead, and swing.
import { swingPath } from "../routes.js";

export const wire = { id: "wire", family: "charged", make };

function make(w) {
  const { state, level, M, cellAt, top, feet, solid, gap2, grounded, didUse } = w;

  const within = (p) => level.hooks.filter((h) => gap2(h, p) <= M.powers.wire.reach + 3);
  return {
    aim({ p, point, dir, here, no }) {
      if (!grounded(p)) return no(p.swim ? "wet" : "air");
      const hook = within(p).filter((h) => gap2(h, point) < 1.5 || ((h.x - p.x) * dir.x + (h.z - p.z) * dir.z) / (gap2(h, p) || 1) > 0.8).sort((a, b) => gap2(a, point) - gap2(b, point))[0]; if (!hook) return no("other");
      const path = swingPath(level, M, { x: p.x, z: p.z, y: feet(p) }, hook, solid, top); return path.why ? no(path.why) : here("wire", { cells: [cellAt(path.to.x, path.to.z)], dir: { x: (hook.x - p.x) / gap2(hook, p), z: (hook.z - p.z) / gap2(hook, p) }, hook, path });
    },
    use(t) { const p = state.player; p.rooted = 0; p.safe = Math.max(p.safe, t.path.time + 0.25); p.leap = { hook: t.hook, from: { x: p.x, z: p.z, y: feet(p) }, to: t.path.to, lift: t.path.lift, t: 0, time: t.path.time }; didUse("wire"); },
    pick({ p, tries }) { const facing = (o) => ((o.x - p.x) * p.look.x + (o.z - p.z) * p.look.z) / (gap2(o, p) || 1), list = within(p).sort((a, b) => facing(b) - facing(a)); return list.find((h) => tries(h).ok) ?? list[0]; }, // straight ahead comes first
    things: () => level.hooks.map((h) => w.thing(h, h.height - 0.6, 1, 0.5)),
  };
}
