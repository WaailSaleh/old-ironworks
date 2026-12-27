"""People you talk to: 20x28, standing still. Their faces in the speech box are the top 16 rows."""
W, H = 20, 28


def outline(text):
    """Stand the figure on the bottom edge and draw a dark line round it."""
    rows = [r.ljust(W, ".") for r in text.strip("\n").split("\n")]
    if any(len(r) != W for r in rows) or len(rows) > H:
        raise SystemExit("a person is too big for the canvas")
    rows = ["." * W] * (H - len(rows)) + rows
    near = ((1, 0), (-1, 0), (0, 1), (0, -1))
    edge = lambda x, y: any(0 <= x + a < W and 0 <= y + b < H and rows[y + b][x + a] != "." for a, b in near)
    return ["".join("k" if c == "." and edge(x, y) else c for x, c in enumerate(r)) for y, r in enumerate(rows)]


FIGURE = outline("""
.......NNNNN.....
.....NNMMMMNN....
....NMMMMMMMNN...
....NMMNNNNMMNV..
...NMMNKKKKKNMNV.
...NMNKKKKKKKNNV.
...NMNK1KKK1KNNV.
...NMNK2KKK2KNNV.
...NMNKKKKKKKNNV.
...NNMNKKKKKNNVV.
....NNMNNNNNNVV..
....NNNMMMNNVVV..
...NMMNNNNNNNNVV.
..NMMMNNNVNNNMNVV
..NMMNNNVVNNNMMNV
..NMMNNNVVNNNMMNV
..NMNNNNVVNNNNMNV
..NNNSSSVVSSSNNNV
..NNNsSsVVsSsNNVV
...NNNNVVNNNNNVV.
...NMNNVVNNNMNVV.
...NMNNVVNNNMNVV.
...NMNNVVVNNNNVV.
..NNNNVVVVNNNNNVV
..NVVVVVVVVVVVVVV
""")

SMITH = outline("""
......55555......
.....5WWWWW56....
....5WW555WW56...
....555666556....
...zsssssssszz...
...zsssssssssz...
...zskssskssz....
...zssszzsssz....
...zaWWWWWaaz....
....WWWkkWWWa....
....aWWWWWWa.....
.....aWWWWa......
...rRRaWWaRRr....
..rRRRfaafRRRr...
..RRRfFFFFfRRRr..
..RRrfFFFFfrRRr..
..ssrfFFFFfrsspo.
..sszqFbbFqzsspo.
....rfFFFFfr.nn..
....rfFFFFfr.nn..
....qfFFFFfq.nn..
....qfFFFFfq.....
....tTqffqTt.....
....tTTkkTTt.....
....tTk..kTt.....
...qqqk..kqqq....
""")

WOMAN = outline("""
.......HHHHH....
.....HHjjjjHHH..
....HjjHHHHjjHh.
....HjHHHHHHHHh.
...HjHSSSSSHHHhh
...HHSSSSSSSHHhh
...HHSkSSSkSsHhh
...HHSkSSSkSsHhh
...HHSSSSSSSsHhh
...HHsSS88SSsHhh
...HHHsSSSSsHHhh
...HHHHsssshHhhh
...HHJJWSSWJJIhh
...HJJJJWWJJJJIh
...HJJJJJJJJJIIh
..JJIJJJJJJJIJII
..JJIJJJJJJJIJII
..JIIIRRRRRRIIIU
..SSUIIJJJIIIUSs
..sSUIJJJJJIIUSs
....UIJJJJJIIU..
....IJJJJJJJIU..
....IJJJJJJJIIU.
...IIJJJJJJJJIU.
...IIJJJJJJJJIIU
....UUUffUffUUU.
""")
