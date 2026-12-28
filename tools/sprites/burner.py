"""The gas toad (a name we can still change): 30x24, facing right. A fat toad stuck through a
ring of old brass pipe. Its throat fills with its own fuel gas before it breathes out.
Every frame is built from the same few round shapes, so they always match."""
from core import blank, px

W, H = 30, 24
SKIN, LIMB, PALE = "UIJ", "UUI", "765"  # dark, middle and light
GAS = "ZXX"


def ball(rows, cx, cy, rx, ry, tones):
    """A round shape, lit from the top left, with a dark outline."""
    out = [list(r) for r in rows]
    inside = lambda x, y: ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1
    for y in range(H):
        for x in range(W):
            if inside(x, y):
                lit = -((x - cx) / rx) * 0.5 - (y - cy) / ry
                out[y][x] = tones[2] if lit > 0.55 else tones[1] if lit > -0.35 else tones[0]
            elif any(inside(x + a, y + b) for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                out[y][x] = "k"
    return ["".join(r) for r in out]


def toad(up=0, lean=0, throat=2.6, glow=False, mouth=0, eye="open", stretch=0):
    f = blank(W, H)
    f = ball(f, 9 - stretch, 21, 5, 1.6, LIMB)  # the far foot and the near one
    f = ball(f, 18 + lean, 21, 2.6, 1.6, LIMB)
    f = ball(f, 18 + lean, 18 - up / 2, 1.8, 3.4, LIMB)
    f = ball(f, 11, 14 - up, 9, 6.6, SKIN)
    for x, y in ((5, 11), (8, 9), (6, 15), (17, 11)):  # warts
        f = px(f, {(x, y - up): "J", (x, y + 1 - up): "U"})
    for y in range(8 - up, 21 - up):  # the ring of pipe round its middle
        f = px(f, {(11, y): "kbBvk"})
    f = px(f, {(12, 7 - up): "kkk"})
    f = px(f, {(13, 10 - up): "W", (13, 15 - up): "W"})
    f = ball(f, 6 - stretch, 17 - up / 2, 4.2, 3.6, SKIN)  # a big back leg
    if throat:
        f = ball(f, 21 + lean, 14.5 - up + throat / 5, throat + 0.6, throat, GAS if glow else PALE)
    f = ball(f, 20 + lean, 10 - up, 5.6, 4.4, SKIN)
    f = ball(f, 20 + lean, 5.5 - up, 2.6, 2.4, SKIN)
    x, y = 20 + lean, 5 - up
    f = px(f, {(x, y): "Bk", (x, y + 1): "bk"} if eye == "open" else {(x - 1, y + 1): "kkk"} if eye == "shut" else {(x - 1, y): "k.k".replace(".", "I"), (x, y + 1): "k"})
    if mouth:  # open wide, and alight inside
        f = px(f, {(21 + lean, 9 - up): "kkkkk", (20 + lean, 10 - up): "k3221k", (20 + lean, 11 - up): "k4322k", (21 + lean, 12 - up): "kkkkk"})
    else:
        f = px(f, {(19 + lean, 11 - up): "kkkkkk", (24 + lean, 8 - up): "k"})
    return f


FRAMES = {
    "walk_0": toad(),
    "walk_1": toad(up=2, lean=1, stretch=1),
    "windup": toad(up=1, throat=5.8, glow=True),
    "steer": toad(lean=2, throat=3.6, glow=True, mouth=1),
    "hit": toad(lean=-1, throat=1.8, eye="hurt"),
    "tired": toad(lean=1, throat=0, eye="shut", mouth=0),
    "sleep": toad(throat=2.6, eye="shut"),
}
