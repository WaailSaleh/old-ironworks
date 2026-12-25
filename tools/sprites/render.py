"""Preview helpers: nearest-neighbour renders on pale stone."""
from PIL import Image, ImageDraw, ImageFont
from core import PALETTE

STONE = (0xCD, 0xB8, 0x92)


def rgb(hexs):
    return tuple(int(hexs[i:i + 2], 16) for i in (1, 3, 5))


COL = {k: rgb(v) + (255,) for k, v in PALETTE.items()}
COL["."] = (0, 0, 0, 0)


def img(rows, silhouette=False):
    h, w = len(rows), len(rows[0])
    im = Image.new("RGBA", (w, h))
    px = im.load()
    for y, r in enumerate(rows):
        for x, ch in enumerate(r):
            c = COL[ch]
            if silhouette and ch != ".":
                c = (32, 24, 38, 255)
            px[x, y] = c
    return im


def font(size):
    for p in ("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
              "/usr/share/fonts/truetype/google-fonts/ofl/dmsans/DMSans[opsz,wght].ttf"):
        try:
            return ImageFont.truetype(p, size)
        except OSError:
            pass
    return ImageFont.load_default()


def strip(frames, scale, path, bg=STONE, gap=2, silhouette=False, grid=False, cols=None):
    """frames: list of (label, rows). Lays them out in a row (or in cols)."""
    cols = cols or len(frames)
    w = max(len(f[1][0]) for f in frames)
    h = max(len(f[1]) for f in frames)
    cw, ch = (w + gap) * scale, (h + gap) * scale + 18
    nrows = (len(frames) + cols - 1) // cols
    out = Image.new("RGB", (cw * cols + gap * scale, ch * nrows + gap * scale), bg)
    d = ImageDraw.Draw(out)
    f = font(13)
    for i, (label, rows) in enumerate(frames):
        cx = (i % cols) * cw + gap * scale
        cy = (i // cols) * ch + gap * scale
        im = img(rows, silhouette)
        im = im.resize((im.width * scale, im.height * scale), Image.NEAREST)
        oy = (h - len(rows)) * scale
        out.paste(im, (cx, cy + oy), im)
        if grid:
            for gx in range(0, len(rows[0]) + 1, 5):
                d.line([(cx + gx * scale, cy + oy), (cx + gx * scale, cy + oy + im.height)],
                       fill=(180, 160, 122))
            for gy in range(0, len(rows) + 1, 5):
                d.line([(cx, cy + oy + gy * scale), (cx + im.width, cy + oy + gy * scale)],
                       fill=(180, 160, 122))
        d.text((cx, cy + h * scale + 2), label, fill=(70, 50, 40), font=f)
    out.save(path)
    return out.size
