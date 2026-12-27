import math
from bentuk import *


def bendera(x, y, t=9, m=('merah', 'putih'), z0=0, u=1):
    b = Bangun('bendera').di(x, y, z0); b.kotak(-.4, .4, -.4, .4, 0, .4, 'putih'); b.tabung(0, 0, [(0, .1), (t, .07)], 'abu', 6)
    for i in range(6):
        g = math.sin(i * 1.1) * .16; h = math.sin((i + 1) * 1.1) * .16; k = (1.15 if len(m) > 1 else 2.3) * u
        for j, w in enumerate(m): b.muka([(.1 + i * .6 * u, g, t - (j + 1) * k), (.1 + (i + 1) * .6 * u, h, t - (j + 1) * k), (.1 + (i + 1) * .6 * u, h, t - j * k), (.1 + i * .6 * u, g, t - j * k)], w)
    b.jadi()
