"""16x16 power icons and the 11x10 heart."""
from core import g

BLOCK = g("""
...kkkkkkkkkk...
..kPPPPPPPPPpk..
..kPPppppppppk..
..kPpppppppppk..
..kPPPPPPPPPpk..
..kpooooooooOk..
..kpoOOOOOOoOk..
..kpoOoooopoOk..
..kpoOoooopoOk..
..kpoOoooopoOk..
.kkpooppppooOkk.
k5kkooooooOOkk5k
k55k7kkkkkk7k56k
k556655k5566667k
k66677k666k6777k
.kkkkkkkkkkkkkk.
""", 16, 16)

SWORD = g("""
.............kkk
...........kkPPk
..........kPPPpk
.........kPPPpok
........kPPPpok.
.......kPPPpok..
......kPPPpok...
.....kPPPpok....
.kkkkPPPpok.....
.kBbkPPpok......
..kbBbpok.......
...kbBbk........
..kFkbBbk.......
.kFfkkbvbk......
kBfk..kkkk......
kkk.............
""", 16, 16)

SHAPE = g("""
................
................
....kkkkkkkk....
..kkPPPPPPPPkk..
.kPPppppppppPPk.
kPpppppppppppppk
kpoooooooooooopk
kokkokkokkokkook
kok..k..k..k.kok
kokkkkkkkkkkkkok
koooooooooooooOk
kkOOkkkkkkkkOOkk
77kOk......kOk77
6677k......k7766
56667......76665
kkkkk......kkkkk
""", 16, 16)

BREAK = g("""
.kkkkkkkkkkkkk..
kPPPPPPkPPpprrk.
kPOppppkppprrik.
kPppppokpprrrik.
kPpppokRprrrrik.
kPppok.kRrrrik..
kPpppok.kRrrkkk.
kppppook.krk.kRk
kpppppok..k.kRrk
kppppok.kkk..kik
kpppok.kRrrk..k.
kpOppok.krrik...
kpppppok.kikkkk.
kooooOOk..kkRrk.
.kkkkkkk...krik.
............kk..
""", 16, 16)

BUBBLE = g("""
.....kkkkkk.....
...kkllllllkk...
..kllLLlllllmk..
.kllLWWLllllmmk.
.klLWWLlllllmmk.
klLWWLllllllllmk
klLWLlllllllllmk
kllLllllllllllmk
klllllllllllllmk
klllllllllllLlmk
.kllllllllLLlmk.
.kmllllllLLlmmk.
..kmmlllllmmmk..
...kkmmmmmmkk...
.....kkkkkk.....
................
""", 16, 16)

STREAM = g("""
................
.........kk.....
.........kLk....
..kkkkkkkkLLk...
.kLLLLLLLLLLLk..
.klllllllllLLLk.
.kmmmmmmmmllllk.
..kkkkkkkklllk..
.........kmmk...
.kk......kmk.kk.
kLlk.kk...k.kLlk
klmkkLlk....klmk
.kk.klmk.kk..kk.
.....kk.kLlk....
........klmk....
.........kk.....
""", 16, 16)

DRIFT = g("""
.....kkkkkk.....
...kkLLLLLLkk...
..kLLlLLLlLLLk..
.kLLllLLLllLLLk.
kLLlllLLLlllLLLk
kLllllLLLllllLlk
kmkkmmkkkmmkkmmk
.k..kk...kk..kk.
..k..k...k..k...
...k.k..k..k....
....k.kk..k.....
.....kbBkk......
.....kvbk.......
......kk........
................
................
""", 16, 16)

ROOT = g("""
................
......kkkk......
.....kcCCck.....
.....kcCCck.....
..k..kcCCck..k..
.k5k.kcCCck.k5k.
.k55kkcCCckk55k.
..k55kqFFqk56k..
.k.k56qFFq66k.k.
k5kk566qq667kk5k
k555k566667k556k
.k5566k66kk5667k
kkk5667kk56677kk
k7667766667767kk
.kk77k7777k77kk.
...kk.kkkk.kk...
""", 16, 16)

DASH = g("""
................
.........kk.....
.........k5k....
.kkkkk.kkk55k...
k55555k5555555k.
.kkkkk.k5555555k
..kkkkkk6666666k
.k666666666666k.
..kkkkkkkkk66k..
.........k67k...
.........k7k....
..kk.....kk..kk.
.k56k.kk....k56k
k5667kk5kkkk567k
k677767766777777
kkkkkkkkkkkkkkkk
""", 16, 16)

BURST = g("""
.......kk.......
......k55k......
.....k5555k.....
....k555556k....
...k55555566k...
..k5555555666k..
..kkkk5556kkkk..
.....k5566k.....
.kk..k5566k..kk.
k56k.k5666k.k56k
k67k.k6667k.k67k
.kk.kkk66kkk.kk.
...k5kkkkkk5k...
.kk567k56k566kk.
k56677766776677k
kkkkkkkkkkkkkkkk
""", 16, 16)

CONDUCT = g("""
.......kkkkk....
......kYYYk.....
.....kYYYk......
....kYYYkkk.....
....kYYYYYk.....
.....kkYYk......
......kYk.......
.....kYk........
.....kk.........
kkkkkkkkkkkkkkkk
kSRRRRSSRRRRRSRk
krrrrrrrrrrrrrrk
kkkkkkkkkkkkkkkk
.kik..kik..kik..
.kkk..kkk..kkk..
................
""", 16, 16)

WIRE = g("""
kkkkkkkkkkkkkkkk
kFffFFFffFFFffFk
kkkkkkkkkkkkkkkk
......kPpk......
.....kPkkpk.....
.....kPk.kk.....
.....kpppk......
......kRRk......
.....kSRk.......
.....kRk........
....kSRk....kk..
....kRk....kYk..
...kSRkk..kYYYk.
..kkRkSk.k.kYk..
..kSkkRk..kYYk..
...kkkk..kYkk...
""", 16, 16)

AFTERGLOW = g("""
.............kkk
............kYYk
...kk......kY1Yk
..kYk.....kY1Yk.
..kYYkk..kY1Yk..
...kkYk.kY1Yk...
....kk.kY1Yk....
......kY1Yk.kk..
..kk.kY1Yk.kYk..
..kBkkYYk..kYYkk
...kBbkk....kkYk
...kkBbk.....kk.
..kFkkBbk.......
.kfFk.kkk.......
kqfk............
.kk.............
""", 16, 16)

HEART_FULL = g("""
..kkk.kkk..
.k889k999k.
k8W9999990k
k889999990k
k999999990k
.k9999990k.
..k99990k..
...k990k...
....k0k....
.....k.....
""", 11, 10)
HEART_EMPTY = g("""
..kkk.kkk..
.kEEEkEEEk.
kEEEEEEEExk
kEEEEEEEExk
kEEEEEEEExk
.kEEEEEExk.
..kEEEExk..
...kEExk...
....kxk....
.....k.....
""", 11, 10)

# Pictures for the buttons around the screen, in whatever size suits them.
LOCK = g("""
...kkkkk...
..kPpppok..
.kPkkkkkok.
.kpk...kok.
kkkkkkkkkkk
kYYyyyyyyuk
kYyyykyyyuk
kyyykkkyyuk
kyyyykyyyuk
kyyyyyyyuuk
kkkkkkkkkkk
""", 11, 11)
JUMP = g("""
......kk......
.....kWWk.....
....kWWWWk....
...kWWWWWWk...
..kWWWWWWWWk..
.kWWWWWWWWWWk.
kkkkkWWWWkkkkk
....kWWWWk....
....kwwwwk....
....kkkkkk....
""", 14, 10)
TURN = g("""
....kkkkkk..kk
..kkWWWWWWkkWk
.kWWWkkkkWWWWk
.kWWk....kWWWk
kWWk....kWWWWk
kWWk....kkkkkk
kWWk..........
kWWk......kkkk
kwWWk....kWWk.
.kwWWkkkkWWwk.
..kwwWWWWwwk..
...kkwwwwkk...
.....kkkk.....
""", 14, 13)
HELP = g("""
..kkkkkk..
.kWWWWWWk.
kWWkkkkWWk
kWWk..kWWk
.kk..kWWWk
....kWWwk.
...kWWkk..
...kWWk...
...kkkk...
...kWWk...
...kwwk...
...kkkk...
""", 10, 12)
CLOSE = g("""
kkk....kkk
kWWk..kWWk
kWWWkkWWWk
.kWWWWWWk.
..kWWWWk..
..kWWWWk..
.kWWWWWWk.
kWWWkkWWWk
kWWk..kWWk
kkk....kkk
""", 10, 10)
GRID = g("""
kkkkk.kkkkk
kWWWk.kWWWk
kWWWk.kWWWk
kWWWk.kWWWk
kkkkk.kkkkk
...........
kkkkk.kkkkk
kWWWk.kWWWk
kWWWk.kWWWk
kWWWk.kWWWk
kkkkk.kkkkk
""", 11, 11)
LAMP = g("""
..kkkkkk..
.kBBBYYYk.
kBBYYYYYyk
kBYYYYYYyk
kBYYYYYYyk
kYYYYYYyyk
.kYYYYyyk.
..kYYyyk..
..kkkkkk..
..kwwwwk..
..kkkkkk..
...kwwk...
....kk....
""", 10, 13)
