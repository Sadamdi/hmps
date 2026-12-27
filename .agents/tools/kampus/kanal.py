# Tempat untuk halaman kanal: studio video dan pojok foto.
from bentuk import *


def studio(x, y):
    """Studio video: layar besar, lampu, kamera, dan meja siaran."""
    b = Bangun('studio').di(x, y); b.kotak(-13.4, 13.4, -4, 6, 0, .6, 'navy'); b.kotak(-13.6, 13.6, -4.2, -3.9, .3, .7, 'biru'); b.kotak(-8.4, 8.4, 4.4, 5.2, 1.6, 12.4, 'abu'); b.kotak(-8, 8, 4.2, 4.5, 2, 12, 'layar')
    for c in (-6, 6): b.kotak(c - .3, c + .3, 4.6, 5.2, .6, 2, 'navy')
    b.kotak(-7.4, 7.4, 4.02, 4.2, 3.9, 11.4, 'langitbiru'); b.kotak(-7.4, 7.4, 3.94, 4.04, 3.9, 5.6, 'daun'); b.pelat([(-2.6, 6), (2.6, 6), (3, 6.4), (3, 9.4), (2.6, 9.8), (-2.6, 9.8), (-3, 9.4), (-3, 6.4)], 3.7, 3.96, 'jingga'); b.pelat([(-.95, 6.8), (1.5, 7.9), (-.95, 9)], 3.5, 3.72, 'huruf')
    b.kotak(-7.4, 7.4, 4, 4.2, 2.9, 3.2, 'abutua'); b.kotak(-7.4, .6, 3.94, 4.1, 2.9, 3.2, 'jingga'); b.tabung(.6, 3.9, [(2.75, .32), (3.35, .32)], 'putih', 10)
    for s in (-1, 1):
        c = s * 11.2; b.tabung(c, 1.6, [(.6, .12), (8.4, .1)], 'hitam', 6); b.kotak(c - 1.5, c + 1.5, 1.2, 1.5, .6, .8, 'hitam'); b.kotak(c - 1.9, c + 1.9, 1.1, 2, 8, 11.6, 'hitam'); b.kotak(c - 1.6, c + 1.6, .98, 1.14, 8.3, 11.3, 'lampu')
    b.kotak(-4.6, 4.6, -1.2, 1, 2.6, 2.95, 'putih'); b.kotak(-4.3, 4.3, -1, .8, .6, 2.6, 'biru'); b.kotak(-4.35, 4.35, -1.1, -.98, 1.2, 1.5, 'jingga')
    for c in (-2.4, 2.4): b.tabung(c, -.2, [(2.95, .5), (3.05, .5), (3.06, .08), (4, .08), (4.01, .3), (4.7, .34), (4.95, .15)], 'hitam', 10); b.tabung(c + 1.1, -.4, [(2.95, .22), (3.5, .26)], 'jingga' if c < 0 else 'toska', 8)
    c = b.di(-8.4, -2.4, .6); [c.kotak(p - .1, p + .1, q - .1, q + .1, 0, 3, 'hitam') for p, q in ((-.8, -.5), (.8, -.5), (0, .7))]; c.kotak(-1.4, 1.2, -.7, .7, 3, 4.9, 'hitam'); c.kotak(1.2, 2.3, -.45, .45, 3.4, 4.5, 'abutua'); c.kotak(2.3, 2.5, -.6, .6, 3.2, 4.7, 'kaca'); c.kotak(-.9, .5, -.4, .4, 4.9, 5.3, 'abutua'); c.kotak(-1.1, -.7, -.78, -.7, 4.3, 4.6, 'merah')
    b.jadi(); LAMPU.extend([(x - 10, y - 1.5, 8), (x + 10, y - 1.5, 8), (x, y - 1.5, 8)])
def pojok_foto(x, y):
    """Pojok foto: ponsel raksasa berisi petak foto, bingkai untuk berdiri, dan foto cetak."""
    b = Bangun('pojokfoto').di(x, y); b.kotak(-13.4, 13.4, -4, 6, 0, .4, 'ubin'); b.kotak(-4.6, 4.6, 2, 3, .4, 15.4, 'navy'); b.kotak(-4.9, -4.6, 2.2, 2.8, 9, 11, 'abutua'); b.kotak(-4.1, 4.1, 1.86, 2.04, 1.1, 14.8, 'kode3'); b.kotak(-1.2, 1.2, 1.76, 1.9, 14.1, 14.5, 'navy')
    b.tabung(-2.9, 1.8, [(12.3, .3), (12.5, .72), (13.3, .72), (13.5, .3)], 'jingga', 14); b.kotak(-1.6, 3.4, 1.76, 1.9, 13, 13.4, 'navy'); b.kotak(-1.6, 2, 1.76, 1.9, 12.3, 12.6, 'abu')
    for i in range(3):
        for j in range(3):
            p, q = -3.8 + i * 2.6, 9.2 - j * 2.75; k = i + j * 3; b.kotak(p, p + 2.4, 1.7, 1.88, q, q + 2.5, ('langitbiru', 'jingga', 'toska', 'kuning', 'biru', 'ungu', 'daun', 'merah', 'cyan')[k]); b.kotak(p, p + 2.4, 1.62, 1.74, q, q + .7, ('daun', 'kuning', 'navy', 'jingga', 'atap', 'navy', 'biru', 'krem', 'putih')[k])
            if k % 2 == 0: b.tabung(p + 1.2, 1.56, [(q + .7, .3), (q + 1.3, .36), (q + 1.6, .2)], 'krem', 8); b.kotak(p + .75, p + 1.65, 1.5, 1.64, q + .15, q + .8, 'navy')
    b.kotak(-3.8, 3.8, 1.72, 1.88, 1.6, 3, 'abu'); b.pelat([(6, 11.6), (10.8, 11.6), (11.3, 12.1), (11.3, 14.9), (10.8, 15.4), (6, 15.4), (5.5, 14.9), (5.5, 12.1), (5.9, 11.7), (5, 10.6)], 1.6, 2.2, 'jingga')
    b.pelat([(8.4, 12.2), (9.9, 13.6), (9.95, 14.2), (9.5, 14.7), (8.9, 14.7), (8.4, 14.2), (7.9, 14.7), (7.3, 14.7), (6.85, 14.2), (6.9, 13.6)], 1.4, 1.62, 'huruf')
    for p, q, r0, r1 in ((6.4, 7, .4, 9), (11.8, 12.4, .4, 9), (6.4, 12.4, 8.4, 9), (6.4, 12.4, .4, 1)): b.kotak(p, q, .4, .9, r0, r1, 'putih')
    b.kotak(7, 11.8, 1.6, 1.8, 1, 8.4, 'cyan')
    for i, (c, z, m, n) in enumerate(((-10.6, 1.2, 'langitbiru', 'daunmuda'), (-7.4, 1.8, 'jingga', 'navy'), (-9.2, 6.6, 'toska', 'kuning'))):
        t = .8 + i * .5; b.kotak(c - 1.7, c + 1.7, t, t + .2, z, z + 4.2, 'putih'); b.kotak(c - 1.4, c + 1.4, t - .1, t + .04, z + 1, z + 3.9, m); b.kotak(c - 1.4, c + 1.4, t - .16, t - .06, z + 1, z + 1.8, n)
    for c in (-12.6, -5.8): b.kotak(c - .15, c + .15, 2, 2.3, .4, 11.4, 'kayu')
    b.kotak(-12.6, -5.8, 2.05, 2.25, 11, 11.3, 'kayu'); b.kotak(-12.6, -5.8, 2.1, 2.2, 6, 6.15, 'hitam')
    b.jadi(); LAMPU.extend([(x - 9, y - 1.5, 8), (x, y - 1.5, 9), (x + 9, y - 1.5, 8)])
