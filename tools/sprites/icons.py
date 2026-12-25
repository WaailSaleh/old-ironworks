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

SHAPE = g("""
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
