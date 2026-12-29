#!/usr/bin/env python3
"""Draws every sprite and writes data/sprites.json.

Run it with: python3 tools/sprites/build.py [contact-sheet.png]
Edit the frames in player.py, enemy.py, people.py and icons.py, and the colours in core.py.
The contact sheet needs Pillow. The data file doesn't.
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from core import PALETTE
import player, enemy, icons, people, brineback

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, "..", "..", "data", "sprites.json"))

SPRITES = {
    "player": (20, 28, player.FRAMES),
    "enemy_armoured": (30, 24, enemy.FRAMES_A),
    "brineback": (48, 39, brineback.FRAMES),
    "enemy_bare": (30, 24, enemy.FRAMES_B),
    "icon_glove": (16, 16, {"0": icons.GLOVE}),
    "icon_sword": (16, 16, {"0": icons.SWORD}),
    "icon_block": (16, 16, {"0": icons.BLOCK}),
    "icon_shape": (16, 16, {"0": icons.SHAPE}),
    "icon_break": (16, 16, {"0": icons.BREAK}),
    **{f"icon_{n}": (16, 16, {"0": getattr(icons, n.upper())}) for n in ("bubble", "stream", "drift", "root", "dash", "burst", "mark", "press", "burn", "conduct", "wire", "afterglow")},
    "icon_lamp": (16, 16, {"0": icons.LANTERN}),
    "icon_pebble": (16, 16, {"0": icons.PEBBLE}),
    "icon_transfer": (16, 16, {"0": icons.TRANSFER}),
    "heart": (11, 10, {"full": icons.HEART_FULL, "empty": icons.HEART_EMPTY}),
    **{f"key_{n}": (len(art[0]), len(art), {"0": art}) for n in ("lock", "jump", "turn", "help", "close", "grid", "lamp") for art in [getattr(icons, n.upper())]},
    "figure": (20, 28, {"0": people.FIGURE}),
    "washed": (28, 20, {"0": ["".join(col) for col in zip(*player.FRAMES["side_0"][::-1])]}),  # you, lying on your side
    "smith": (20, 28, {"0": people.SMITH}),
    "mina": (20, 28, {"0": people.MINA}),
    "nura": (20, 28, {"0": people.NURA}),
    "rigger": (20, 28, {"0": people.RIGGER}),
    "woman": (20, 28, {"0": people.WOMAN}),
}


def asleep(rows, dim):
    """The first walk frame lying down: legs tucked under, eyes shut, embers low."""
    low = ["." * len(rows[0])] * 3 + rows[:-3]
    return ["".join(dim.get(c, c) for c in r) for r in low]


enemy.FRAMES_A["sleep"] = asleep(enemy.FRAMES_A["walk_0"], {"1": "e", "2": "e", "3": "e", "4": "e"})
enemy.FRAMES_B["sleep"] = asleep(enemy.FRAMES_B["walk_0"], {"1": "3", "2": "4", "3": "4", "4": "i"})


def write():
    used = {ch for _, _, fr in SPRITES.values() for f in fr.values() for r in f for ch in r} - {"."}
    pal = {k: v for k, v in PALETTE.items() if k in used}
    doc = {"schema_version": 1, "palette": pal,
           "sprites": {n: {"w": w, "h": h, "frames": fr} for n, (w, h, fr) in SPRITES.items()}}
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w") as f:
        json.dump(doc, f, indent=1)
        f.write("\n")
    unused = sorted(set(PALETTE) - used)
    print("wrote", OUT, os.path.getsize(OUT), "bytes;", len(pal), "colours; unused:", unused)


def sheet(path, scale):
    """Everything on pale stone, one section per sprite."""
    from PIL import Image, ImageDraw
    from render import img, font, STONE
    pad, lab = 2 * scale, 20
    rows = []
    P = player.FRAMES
    rows.append([("player " + k, P[k]) for k in ("down_0", "down_1", "down_2", "up_0", "up_1", "up_2")])
    rows.append([("player " + k, P[k]) for k in ("side_0", "side_1", "side_2", "cast_down", "cast_up", "cast_side")])
    rows.append([("armoured " + k, v) for k, v in enemy.FRAMES_A.items()])
    rows.append([("bare " + k, v) for k, v in enemy.FRAMES_B.items()])
    rows.append(list(brineback.FRAMES.items())[:6])
    rows.append(list(brineback.FRAMES.items())[6:])
    rows.append([("icon_glove", icons.GLOVE), ("icon_block", icons.BLOCK), ("icon_shape", icons.SHAPE), ("icon_break", icons.BREAK),
                 *[(f"icon_{n}", getattr(icons, n.upper())) for n in ("bubble", "stream", "drift", "root", "dash", "burst", "mark", "press", "burn", "conduct", "wire", "afterglow")],
                 ("icon_lamp", icons.LANTERN), ("icon_pebble", icons.PEBBLE), ("icon_transfer", icons.TRANSFER),
                 ("heart full", icons.HEART_FULL), ("heart empty", icons.HEART_EMPTY)])
    rows.append([("figure", people.FIGURE), ("smith", people.SMITH), ("woman", people.WOMAN), *[(f"key_{n}", getattr(icons, n.upper())) for n in ("lock", "jump", "turn", "help", "close", "grid", "lamp")]])
    W = max(sum(len(f[0]) * scale + pad for _, f in r) for r in rows) + pad
    Ht = sum(max(len(f) for _, f in r) * scale + pad + lab for r in rows) + pad
    im = Image.new("RGB", (W, Ht), STONE)
    d, fnt, y = ImageDraw.Draw(im), font(14), pad
    for r in rows:
        h = max(len(f) for _, f in r) * scale
        x = pad
        for label, f in r:
            t = img(f)
            t = t.resize((t.width * scale, t.height * scale), Image.NEAREST)
            im.paste(t, (x, y + h - t.height), t)
            d.text((x, y + h + 2), label, fill=(70, 50, 40), font=fnt)
            x += t.width + pad
        y += h + pad + lab
    im.save(path)
    print("sheet", path, im.size)


if __name__ == "__main__":
    write()
    if len(sys.argv) > 1:
        sheet(sys.argv[1], 8)
