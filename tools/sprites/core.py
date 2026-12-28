"""Shared palette + grid helpers for the ironworks sprites."""

# One char per colour. '.' is always transparent and is never listed here.
PALETTE = {
    "k": "#201826",  # outline
    # hair
    "h": "#3a2432", "H": "#5b3841", "j": "#875650",
    # skin
    "z": "#91533a", "s": "#c98656", "S": "#e6ab78",
    # eye white / bone / tusk
    "w": "#bfa88c", "W": "#fbf2de",
    # brass (goggles, buckles)
    "v": "#8d5a20", "b": "#dfa438", "B": "#ffeb9a",
    # goggle glass
    "m": "#2a7583", "l": "#6accc6", "L": "#dcfff6",
    # mustard scarf
    "u": "#b0700f", "y": "#efae1c", "Y": "#ffdc5a",
    # indigo coat
    "d": "#292861", "c": "#3f4394", "C": "#6169c4",
    # tan leather gloves
    "n": "#8a5224", "g": "#d08d42", "G": "#f5bf70",
    # brown leather (boots, satchel, straps)
    "q": "#4d2a20", "f": "#7f4729", "F": "#b5713f",
    # trousers
    "T": "#453e55", "t": "#6b6275",
    # cold iron plate / steel
    "O": "#3f5067", "o": "#647a94", "p": "#94aabf", "P": "#dbe7ef",
    # slag
    "e": "#33262f", "A": "#4e3f47", "a": "#75636a",
    # ember glow
    "4": "#a52d1b", "3": "#f3661d", "2": "#ffb43a", "1": "#fff2ac",
    # rust
    "i": "#6d3121", "r": "#b0572c", "R": "#dc8a50",
    # paving stone (block icon)
    "7": "#8a7354", "6": "#bfa57c", "5": "#ecdcb8",
    # heart
    "0": "#9a1e36", "9": "#e03b40", "8": "#ff9484",
    "E": "#43364a", "x": "#5f5066",
    # purple hood
    "K": "#120c18", "V": "#2b1f3a", "N": "#46305c", "M": "#6a4a86",
    # sage dress
    "U": "#3f5a4d", "I": "#5f7f6d", "J": "#87a88c",
    # fuel gas in a throat
    "Z": "#a9b84a", "X": "#d5e07c",
}


def g(text, w, h=None):
    """Parse a typed grid and insist that every row is exactly w wide."""
    rows = [r for r in text.strip("\n").split("\n")]
    for i, r in enumerate(rows):
        if len(r) != w:
            raise SystemExit(f"row {i} is {len(r)} wide, wanted {w}: {r!r}")
        for ch in r:
            if ch != "." and ch not in PALETTE:
                raise SystemExit(f"row {i} uses unknown colour {ch!r}: {r!r}")
    if h is not None and len(rows) != h:
        raise SystemExit(f"{len(rows)} rows, wanted {h}:\n{text}")
    return rows


def blank(w, h):
    return ["." * w for _ in range(h)]


def paste(base, layer, dx=0, dy=0):
    """Draw layer over base; '.' in the layer leaves the base alone."""
    out = [list(r) for r in base]
    h, w = len(out), len(out[0])
    for y, row in enumerate(layer):
        for x, ch in enumerate(row):
            if ch == ".":
                continue
            X, Y = x + dx, y + dy
            if 0 <= X < w and 0 <= Y < h:
                out[Y][X] = ch
            else:
                raise SystemExit(f"pixel {ch!r} falls off the canvas at {X},{Y}")
    return ["".join(r) for r in out]


def px(base, edits):
    """Hand fixes: edits is {(x, y): 'char'}; a longer string runs rightward."""
    out = [list(r) for r in base]
    for (x, y), s in edits.items():
        for i, ch in enumerate(s):
            out[y][x + i] = ch
    return ["".join(r) for r in out]
