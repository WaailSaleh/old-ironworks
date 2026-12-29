"""Brineback. The warning band and open valve must read even with motion off."""
BASE = [
    "................................................",
    "................................................",
    "................................................",
    "................................................",
    "................................................",
    "................................................",
    "................................................",
    ".................kkkkkkk........................",
    "................kBBBBBBBk.......................",
    "................kkkbbbkkk.......................",
    "...............kpppppppppk......................",
    "................kOOOOOOOk.......................",
    "...............kkOOOOOOOkk......................",
    ".............kkOpOoolooOOOk.....................",
    ".............koopOlllllOOookk...................",
    ".............oolOpOLlllOOlooOk..................",
    "..........kOoollLpOLlllOOOlooOk.................",
    "......kk..koomLLlpOlllllOOlmook.................",
    ".....kookkOoolLLlOpOllllOOpPpookk...............",
    ".....koookOoomLLllpOllllOOlPpooook..............",
    "......kookoommllllOpOlllOOopppooook.............",
    "......kooOOoommllllpOllllpoOOkkkOOok............",
    ".......kooOoommmlllpOlllpoOOkLLlkOOk.kk.........",
    ".......kOOOoommmmmmOpOmmOoOOkkllkOOkkoPk........",
    "........kOOOoommmmmmpOmmOOOooOkkOOommoPk........",
    ".........kkOOoommmmmpOmmOOpopoOOOOpppoPk........",
    "..........kOOOoommmmOpOmmOooppOOOOOmmoPk........",
    "...........kOOOOoooompOooOOOooooOkkkkoPk........",
    "............kOOOOOOOoOOOOOOOOOOkk...kook........",
    "............kOOOOOOOOOOOOOOOOOk......kk.........",
    "............kOOOOOkkOkkkkOOOOOk.................",
    "...........kooppppokk..kooppppok................",
    "...........koooooook...koooooook................",
    "...........koooooook...koooooook................",
    "............kkkkkkk.....kkkkkkk.................",
    "................................................",
    "................................................",
    "................................................",
    "................................................",
]


def pose(action):
    rows = [list("." * 48) for _ in BASE]
    lift = {"track": 2, "lock": 4, "spray": 2}.get(action, 0)
    for y, row in enumerate(BASE):
        for x, colour in enumerate(row):
            if colour == ".":
                continue
            u, v = x, y
            if (y <= 11 and x >= 14) or (y < 17 and 13 <= x <= 27):
                v -= lift
            if x >= 33 and y >= 20:
                u += {"lock": 1, "spray": -1}.get(action, 0)
                if action == "recover":
                    v += (x - 31) // 2
            if action == "recover" and 12 <= y < 22 and 12 <= x < 28 and colour in "lmL":
                colour = "o"
            if action == "down":
                if not 14 <= y <= 30:
                    continue
                v = 23 + int((y - 14) * .68)
                if colour in "lL":
                    colour = "O"
            rows[v][u] = colour
    if lift:
        for y in range(11, 19):
            for x in range(13, 28):
                if rows[y][x] == ".":
                    rows[y][x] = BASE[y + lift][x]
                    if rows[y][x] == "." and 14 <= x <= 26 and y <= 15:
                        rows[y][x] = "l"
    if action in ("lock", "spray"):
        rows[14][13:28] = "k" * 15
        rows[15][13:28] = ["Y" if x % 4 < 2 else "T" for x in range(13, 28)]
    if action == "recover":
        for y in range(16, 23):
            for x in range(15, 22):
                d = abs(y - 19) + abs(x - 18)
                if d <= 3:
                    rows[y][x] = "YYbk"[d]
    if action == "down":
        rows[23][16:27] = "P" * 11
    return ["".join(row) for row in rows]


def end_on(rows, facing):
    """From either end, centre the tank on its feet. Hide the nozzle when it points away."""
    out = [list("." * 48) for _ in rows]
    for y, row in enumerate(rows):
        for dx in range(11):
            colour = row[20 - dx] if y < 30 else row[19 - dx]
            if dx >= 9 and y < 30:
                colour = "." if dx == 10 else "k" if colour != "." else "."
            out[y][23 - dx] = out[y][24 + dx] = colour
    if facing:
        for j, row in enumerate([
            "....kkkkkkkk....", "..kkoppppppokk..", ".kooppPPPPppook.",
            "kOkkkpoooopkkkOk", "kOkLLkpoopkLLkOk", "kOkkmkpoopkmkkOk",
            ".kOOokkkkkkoOOk.", "..kOkpPPPPpkOk..", "...kpPkkkkPpk...",
            "...koOkkkkOok...", "....koooopok....", ".....kkkkkk.....",
        ]):
            for i, c in enumerate(row):
                if c != ".":
                    out[18 + j][16 + i] = c
    else:
        for j, row in enumerate(["kkkkk", "kopok", "kopok", "koook", ".kkk."]):
            out[24 + j][21:26] = row
    return ["".join(row) for row in out]


FRAMES = {name: pose(name) for name in ("watch", "track", "lock", "spray", "recover", "down")}
for name in ("track", "lock", "spray"):
    FRAMES[name + "_front"] = end_on(FRAMES[name], True)
    FRAMES[name + "_back"] = end_on(FRAMES[name], False)
