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
