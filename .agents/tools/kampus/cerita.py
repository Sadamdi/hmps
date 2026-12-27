# Dunia untuk jalan sejarah (menyamping dan menurun) dan ruang tiap divisi.
# blender -b --factory-startup -P cerita.py -- <folder keluar> <samping|turun|ruang|petakan|peta> [skala] [bagian ...]
import math, os, random, sys
import bpy
from mathutils import Matrix, Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bentuk as B, dapur
from bentuk import *
from kanal import studio, pojok_foto

a = sys.argv[sys.argv.index('--') + 1:]; KE, MODE = a[0], a[1]; SKALA = float(a[2]) if len(a) > 2 else 1; HANYA = [int(i) for i in a[3:]]
for n, w in dict(ungu='#8E3AA0', hijau='#3F8F45', oranye='#E8871E', nila='#5947A4', cyan='#1FA9BD', langitbiru='#1599F3', karpet='#B8443A', gabus='#C99A5B').items(): bahan(n, w)
for n, w in dict(d_bph='#1D4F9E', d_intel='#1B5FA8', d_medinfo='#19728A', d_pr='#6F3486', d_religius='#2E6B45', d_senor='#A85A1C', d_techno='#463A8C').items(): bahan(n, w); bahan(n + '2', '#%02X%02X%02X' % tuple(int(int(w[i:i + 2], 16) * .72) for i in (1, 3, 5)))
bahan('lantaikayu', '#C08A57', petak=.9, ragam=.09); bahan('kertas', '#F6F1E4'); bahan('emas', '#F2B93B')
S0 = lambda: bpy.context.scene.collection.objects


def taruh(f, x, y, s, *arg, putar=0, **kw):
    """Bangun di titik nol, lalu perkecil dan pindahkan."""
    ada = set(S0()); n = len(LAMPU); f(0, 0, *arg, **kw); bpy.context.view_layer.update(); M = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(math.radians(putar), 4, 'Z') @ Matrix.Scale(s, 4)
    for o in set(S0()) - ada: o.matrix_world = M @ o.matrix_world
    for i in range(n, len(LAMPU)): LAMPU[i] = tuple(M @ Vector(LAMPU[i]))


def bendera(x, y, t=9, m=('merah', 'putih'), z0=0, u=1):
    b = Bangun('bendera').di(x, y, z0); b.kotak(-.4, .4, -.4, .4, 0, .4, 'putih'); b.tabung(0, 0, [(0, .1), (t, .07)], 'abu', 6)
    for i in range(6):
        g = math.sin(i * 1.1) * .16; h = math.sin((i + 1) * 1.1) * .16; k = (1.15 if len(m) > 1 else 2.3) * u
        for j, w in enumerate(m): b.muka([(.1 + i * .6 * u, g, t - (j + 1) * k), (.1 + (i + 1) * .6 * u, h, t - (j + 1) * k), (.1 + (i + 1) * .6 * u, h, t - j * k), (.1 + i * .6 * u, g, t - j * k)], w)
    b.jadi()
def spanduk(x, y, l, z0, z1, teks, m='navy', w='huruf', tinggi=1):
    b = Bangun('spanduk').di(x, y); b.kotak(-l / 2, l / 2, -.12, .12, z0, z1, m); b.kotak(-l / 2 - .2, l / 2 + .2, -.2, .2, z1, z1 + .25, 'putih'); b.jadi(); tulisan(teks, x, y - .16, (z0 + z1) / 2 - tinggi * .5, tinggi, w, tebal=.03)
def balai(x, y):
    """Vila kayu tempat himpunan disahkan."""
    b = Bangun('balai').di(x, y); b.kotak(-11, 11, -1, 11, 0, .9, 'batu'); b.kotak(-9, 9, 2.6, 10, .9, 7, 'kayu'); b.kotak(-9.6, 9.6, -.4, 10.4, .9, 1.1, 'lantaikayu')
    for c in (-9, -4.6, 4.6, 9): b.kotak(c - .3, c + .3, -.3, .3, 1.1, 7, 'putih')
    for c in (-6.4, 6.4): b.jendela(c, 2.2, 5.6, 3.2, 3, 3, 2.6)
    b.kotak(-1.8, 1.8, 2.3, 2.7, 1.1, 5.6, 'navy'); b.limas(-11, 11, -1.8, 11.8, 7, [(0, 0), (3, 2.4), (6.6, 6.4)], 'jingga')
    for c in (-4.6, 0): b.kotak(c, c + 4.6, -.35, -.2, 1.1, 2, 'putih') if c < 0 else None
    b.kotak(-2, 2, -3, -1, 0, .45, 'ubin'); b.jadi(); LAMPU.append((0, -1, 5))
def panggung(x, y, teks='IT INCUBATION'):
    b = Bangun('panggung').di(x, y); b.kotak(-11, 11, -3, 6, 0, 1.6, 'navy'); b.kotak(-11.2, 11.2, -3.2, -2.9, 1.3, 1.7, 'biru'); b.kotak(-9.6, 9.6, 5, 5.3, 1.6, 10, 'layar')
    for c in (-10.6, 10.6): [b.kotak(c + p - .1, c + p + .1, q - .1, q + .1, 1.6, 11.4, 'abu') for p in (-.45, .45) for q in (-2, 4.6)]; b.kotak(c - 1.1, c + 1.1, -4.8, -3.2, 0, 3.8, 'hitam'); [b.tabung(c, -4.86, [(0, 0)] * 0 or [(z, .55), (z + .02, .55)], 'abutua') for z in ()]
    b.kotak(-11.4, 11.4, -2.3, -1.7, 11.2, 12, 'abu'); b.kotak(-11.4, 11.4, 4.3, 4.9, 11.2, 12, 'abu')
    for i in range(7): c = -9 + i * 3; b.kotak(c - .4, c + .4, -2.6, -1.8, 10.3, 11.2, ('jingga', 'biru', 'kuning')[i % 3])
    for i, (p, q, w) in enumerate(((-8, 2.6, 'kode1'), (-4.5, 1.8, 'kode2'), (-1, 3.2, 'kode1'), (2.5, 2.2, 'kode3'), (6, 2.9, 'kode2'))): b.kotak(p, p + 1.8, 4.86, 4.98, 2.2, 2.2 + q, w)
    b.kotak(-.7, .7, .4, 1.4, 1.6, 3, 'putih'); b.jadi(); tulisan(teks, x, y + 4.8, 7, 1.35, 'huruf', tebal=.05); LAMPU.extend([(x - 6, y - 1, 9), (x, y - 1, 9), (x + 6, y - 1, 9)])
def lapangan(x, y):
    b = Bangun('lapangan').di(x, y); b.kotak(-13, 13, -5, 9, 0, .12, 'jingga'); b.kotak(-12.4, 12.4, -4.4, 8.4, .1, .16, 'langitbiru')
    for p in (-12.4, 0, 12.2): b.kotak(p, p + .2, -4.4, 8.4, .15, .2, 'putih')
    for p in (-4.4, 8.2): b.kotak(-12.4, 12.4, p, p + .2, .15, .2, 'putih')
    for s in (-1, 1): b.kotak(s * 13.4 - .25, s * 13.4 + .25, 1.8, 2.3, 0, 6.4, 'navy'); b.kotak(min(s * 13.4, s * 11.6), max(s * 13.4, s * 11.6), 1.9, 2.2, 6, 6.4, 'navy'); b.kotak(s * 11.6 - .12, s * 11.6 + .12, .4, 3.7, 5.2, 7.6, 'putih'); b.tabung(s * 10.8, 2.05, [(5.6, .7), (5.75, .7)], 'merah', 12)
    b.tabung(2, -1.5, [(.2, .2), (.45, .55), (.8, .62), (1.15, .5), (1.4, .15)], 'jingga', 12)
    for i in range(3): b.kotak(-9, 9, 10.4 + i * 1.3, 11.7 + i * 1.3, 0, 1 + i * 1.1, ('putih', 'biru', 'putih')[i])
    b.jadi()
def laptop(x, y):
    b = Bangun('laptop').di(x, y); b.kotak(-8, 8, -4, 5, 0, .7, 'abu'); b.kotak(-7, 7, -.6, 4, .68, .8, 'navy')
    [b.kotak(-6.8 + i * 1.15, -5.85 + i * 1.15, -.4 + j * 1.05, .45 + j * 1.05, .8, .95, 'putih') for i in range(12) for j in range(4)]; b.kotak(-2, 2, -3.4, -1.2, .7, .76, 'abutua')
    b.kotak(-8, 8, 5, 5.5, .6, 11.4, 'navy'); b.kotak(-7.5, 7.5, 4.9, 5.02, 1.2, 10.9, 'layar')
    for i in range(4):
        for j in range(3): c, d = -5.5 + i * 3.65, 2.4 + j * 3.05; b.kotak(c - 1.55, c + 1.55, 4.8, 4.92, d - 1, d + 1.35, ('biru', 'jingga', 'toska', 'kuning')[(i + j * 3) % 4]); b.tabung(c, 4.8, [(d - .1, .5), (d + .6, .55), (d + .9, .3)], 'krem', 10); b.kotak(c - .85, c + .85, 4.55, 4.8, d - 1, d - .2, 'navy')
    b.jadi(); LAMPU.append((x, y - 3, 6))
def tenda(x, y, m='jingga'):
    b = Bangun('tenda').di(x, y); [b.kotak(p - .12, p + .12, q - .12, q + .12, 0, 4, 'putih') for p in (-2.7, 2.7) for q in (-1.8, 2.2)]; b.limas(-3.2, 3.2, -2.3, 2.7, 4, [(0, 0), (1.4, .8), (2.6, 2.4)], m); b.kotak(-2.6, 2.6, -1.6, -.4, 0, 1.4, 'putih'); b.kotak(-2.7, 2.7, -1.7, -.3, 1.4, 1.55, m)
    for i in range(4): b.kotak(-2.1 + i * 1.1, -1.5 + i * 1.1, -1.4, -.8, 1.55, 2.1 + i % 2 * .3, ('biru', 'kuning', 'merah', 'toska')[i])
    b.jadi(); LAMPU.append((x, y - 1.6, 3))
def tiang_divisi(x, y):
    b = Bangun('tugu').di(x, y); b.tabung(0, 0, [(0, 8), (.6, 8)], 'ubin', 24); b.tabung(0, 0, [(.6, 6.6), (1.1, 6.6)], 'putih', 24); b.jadi()
    for i, w in enumerate(('ungu', 'langitbiru', 'oranye', 'cyan', 'nila', 'hijau')): bendera(x - 5.4 + i * 2.15, y + (1.6 if i % 2 else -.6), 8 + (1.4 if i in (2, 3) else 0), (w,), 1.1)
def aula(x, y):
    """Aula musyawarah besar."""
    b = Bangun('aula').di(x, y); b.kotak(-15, 15, 0, 14, 0, 9, 'putih'); b.kotak(-15.2, 15.2, -.3, 0, 0, 1, 'batu')
    for i in range(6): c = -12.5 + i * 5; b.kotak(c - .55, c + .55, -3.4, -2.3, 0, 8.4, 'putih')
    for i in range(5): b.jendela(-10 + i * 5, 1.4, 6.8, 3, 3, 4, 0)
    b.kotak(-15.6, 15.6, -4, 14.6, 8.4, 9.6, 'abu'); b.pelat([(-15.8, 9.6), (15.8, 9.6), (0, 15)], -4, 14, 'toska'); b.pelat([(-11.5, 10.2), (11.5, 10.2), (0, 13.9)], -4.1, -3.9, 'putih'); b.kotak(-15, 15, -5, -4, 0, .4, 'ubin'); b.kotak(-15, 15, -6, -5, 0, .2, 'ubin'); b.jadi(); tulisan('MUSYAWARAH BESAR', x, y - 4.12, 8.55, .85, 'navy', tebal=.03); LAMPU.extend([(x - 6, y - 3, 5), (x + 6, y - 3, 5)])
def arena(x, y):
    b = Bangun('arena').di(x, y); b.tabung(0, 0, [(0, 9), (1.1, 9)], 'navy', 32); b.tabung(0, 0, [(1.1, 8.4), (1.25, 8.4)], 'hitam', 32); b.tabung(0, 0, [(1.24, 7.4), (1.3, 7.4)], 'putih', 32); b.tabung(0, 0, [(1.29, 7), (1.35, 7)], 'hitam', 32)
    for s, w in ((-1, 'jingga'), (1, 'biru')):
        c = b.di(s * 3, 0, 1.35, 0); c.kotak(-1.9, 1.9, -1.7, 1.7, .4, 2, w); c.kotak(-1.4, 1.4, -1.3, 1.3, 2, 2.8, 'putih'); c.kotak(-.9, .9, -1.4, -1.28, 2.15, 2.6, 'layar'); [c.kotak(k - .16, k + .16, -1.46, -1.38, 2.25, 2.5, 'kode1') for k in (-.4, .4)]; [c.kotak(p - .35, p + .35, q - .6, q + .6, 0, 1, 'hitam') for p in (-1.9, 1.9) for q in (-.9, .9)]; c.kotak(-s * 2.5 - .3, -s * 2.5 + .3, -1.7, 1.7, .1, 1.4, 'abu'); c.tabung(0, 0, [(2.8, .07), (4, .07), (4.05, .25), (4.4, .25)], 'merah', 8)
    b.jadi()
def layar_web(x, y):
    b = Bangun('layarweb').di(x, y); b.kotak(-.6, .6, 1, 2, 0, 5, 'navy'); b.kotak(-4, 4, -.4, 3, 0, .5, 'abu'); b.kotak(-9, 9, .8, 1.6, 4, 14.6, 'navy'); b.kotak(-8.5, 8.5, .68, .82, 4.5, 14.1, 'kode3'); b.kotak(-8.5, 8.5, .6, .72, 13.1, 14.1, 'biru'); [b.kotak(-8 + i * .7, -7.6 + i * .7, .54, .62, 13.4, 13.8, w) for i, w in enumerate(('merah', 'kuning', 'atap'))]; b.kotak(-7.6, 0, .6, .7, 9.4, 12.2, 'navy')
    for i in range(3): b.kotak(1, 7.6 - i * 1.6, .6, .7, 11.6 - i * .95, 12.1 - i * .95, 'abu'); b.kotak(-7.6 + i * 5.2, -3 + i * 5.2, .6, .7, 5.2, 8.6, ('jingga', 'toska', 'biru')[i])
    b.jadi(); LAMPU.append((x, y - 3, 8))
def kolam(x, y):
    b = Bangun('kolam').di(x, y); b.tabung(0, 0, [(0, 7), (.5, 7)], 'ubin', 28); b.tabung(0, 0, [(.42, 6.2), (.54, 6.2)], 'air', 28); b.tabung(0, 0, [(.5, 1.2), (2.4, .5), (2.6, 2.2), (2.9, 2.2)], 'putih', 16); b.tabung(0, 0, [(2.8, .3), (4.4, .1)], 'air', 8); b.jadi()
def kelompok_uin(x, y): gerbang(x - 15, y + 1); papan_uin(x + 1, y + 1)
def bazar(x, y): [tenda(x - 9 + i * 6.6, y + (i % 2) * 1.6, w) for i, w in enumerate(('jingga', 'biru', 'kuning', 'toska'))]

def toko_kecil(X):
    b = Bangun('toko').di(X, 0); b.kotak(-7, 7, 1, 5, 0, 6.4, 'dinding'); b.kotak(-7.3, 7.3, .8, 5.2, 6.4, 6.9, 'putih'); r = random.Random(3); u = 14.8 / 14
    for i in range(14): x = -7.4 + i * u; w = 'jingga' if i % 2 else 'putih'; b.muka([(x, 1, 6.2), (x + u, 1, 6.2), (x + u, -1.8, 5.1), (x, -1.8, 5.1)], w); b.kotak(x, x + u, -1.84, -1.76, 4.65, 5.1, w)
    b.kotak(-4.6, 4.6, .5, .9, 6.9, 8.7, 'hitam'); b.kotak(-4.75, 4.75, .6, 1, 6.75, 8.85, 'biru'); b.kotak(-6.6, 1.2, .3, 1, 1.9, 2.1, 'kayu'); b.kotak(-6.6, 1.2, .3, 1, 3.4, 3.55, 'kayu')
    for z in (2.1, 3.55):
        for i in range(8): x = -6.3 + i * .92; t = r.uniform(.45, .85); b.kotak(x, x + .74, .35, .95, z, z + t, r.choice(['kardus', 'biru', 'kardus', 'jingga'])); b.kotak(x + .3, x + .42, .33, .96, z, z + t + .01, 'putih')
    b.kotak(-6.8, 1.6, -.6, 1, 0, 1.25, 'biru'); b.kotak(-7, 1.8, -.8, 1, 1.25, 1.45, 'putih'); b.kotak(2.2, 6.6, .4, .5, 4.3, 4.42, 'putih')
    for i, (m, d) in enumerate((('hitam', 'putih'), ('putih', 'merah'), ('navy', 'biru'), ('hitam', 'jingga'))):
        c = b.di(2.8 + i * 1.08, .2, 0); c.pelat([(-.32, 2.7), (.32, 2.7), (.32, 3.6), (.5, 3.45), (.6, 3.7), (.3, 4.1), (.12, 4.05), (-.12, 4.05), (-.3, 4.1), (-.6, 3.7), (-.5, 3.45), (-.32, 3.6)], 0, .14, m); c.kotak(-.17, .17, -.04, 0, 3.3, 3.65, d); c.kotak(-.03, .03, .05, .1, 4.05, 4.35, 'putih')
    for x, y, s in ((5.4, -1.2, 1.2), (6.9, -1, 1), (5.9, -1.1, .8)): z = 1.2 if s == .8 else 0; b.kotak(x - s / 2, x + s / 2, y - s / 2, y + s / 2, z, z + s * .85, 'kardus'); b.kotak(x - .08, x + .08, y - s / 2 - .02, y + s / 2, z, z + s * .86, 'putih')
    b.jadi(); tulisan('ENCODER', X - 2.1, .46, 7.35, .95, 'huruf', tebal=.05); tulisan('STORE', X + 2.55, .46, 7.35, .95, 'hurufj', tebal=.05); LAMPU.extend([(X - 4, -1.2, 4), (X, -1.2, 4), (X + 4.4, -1.2, 4)])
def toko(x, y): toko_kecil(x)
def mading(x, y):
    """Papan berita besar dengan koran dan pengeras suara."""
    b = Bangun('mading').di(x, y); b.kotak(-11, 11, -4, 5, 0, .4, 'ubin'); [b.kotak(c - .35, c + .35, 1, 1.7, 0, 11, 'kayu') for c in (-9.4, 9.4)]; b.kotak(-10, 10, .9, 1.8, 2.6, 10.2, 'kayu'); b.kotak(-9.5, 9.5, .78, .92, 3.1, 9.7, 'gabus'); b.limas(-10.8, 10.8, -.6, 3.2, 11, [(0, 0), (1.2, 1.3)], 'jingga')
    for p, z, l, t, m, g in ((-8.9, 3.6, 5.2, 5.6, 'kertas', 'biru'), (-3.1, 6.5, 3, 2.8, 'kertas', 'toska'), (-3.1, 3.5, 3, 2.5, 'kuning', 'jingga'), (.5, 3.6, 3.8, 5.5, 'kertas', 'jingga'), (4.9, 6.6, 4, 2.6, 'kertas', 'kuning'), (4.9, 3.5, 4, 2.6, 'biru', 'putih')):
        b.kotak(p, p + l, .66, .8, z, z + t, m); b.kotak(p + .3, p + l - .3, .58, .68, z + t * .45, z + t - .6, g); [b.kotak(p + .3, p + l - (.3 if k % 2 else .9), .6, .68, z + .35 + k * .42, z + .52 + k * .42, 'abutua') for k in range(max(1, int(t * .3)))]; b.kotak(p + .3, p + l * .6, .6, .68, z + t - .42, z + t - .2, 'navy')
    for s in (-1, 1): b.kotak(s * 13.6 - .9, s * 13.6 + .9, -1, 1, 0, 3.4, ('biru', 'jingga')[s > 0]); b.kotak(s * 13.6 - .7, s * 13.6 + .7, -1.08, -.98, 1.5, 3, 'layar'); [b.kotak(s * 13.6 - .6, s * 13.6 + .6, -.7, .5, 3.4 + k * .16, 3.52 + k * .16, ('kertas', 'putih')[k % 2]) for k in range(4)]
    b.kotak(-5.4, 5.4, -1.1, -.7, 10.9, 12.9, 'biru'); b.kotak(-5.2, 5.2, -1.2, -1.05, 11.1, 12.7, 'navy'); b.jadi(); tulisan('KABAR ENCODER', x, y - 1.24, 11.45, .95, 'huruf', tebal=.05); LAMPU.extend([(x - 6, y - 2, 8), (x + 6, y - 2, 8)])
def pameran(x, y):
    """Pameran foto di taman: bingkai berdiri dan tali lampu."""
    b = Bangun('pameran').di(x, y); b.kotak(-14, 14, -3.6, 6, 0, .3, 'ubin')
    for i, (c, l, t, w1, w2) in enumerate(((-10.6, 5.4, 6.4, 'langitbiru', 'daun'), (-3.8, 6.4, 7.6, 'jingga', 'navy'), (3.8, 6.4, 7.6, 'biru', 'atap'), (10.6, 5.4, 6.4, 'toska', 'daunmuda'))):
        q = 1 if i in (0, 3) else 2.4; [b.kotak(c + s * l * .38 - .12, c + s * l * .38 + .12, q, q + .3, 0, 2, 'navy') for s in (-1, 1)]; b.kotak(c - l / 2, c + l / 2, q - .1, q + .3, 1.7, 1.7 + t * .78, 'putih'); a0, a1, z0, z1 = c - l / 2 + .4, c + l / 2 - .4, 2.5, 1.7 + t * .78 - .4; b.kotak(a0, a1, q - .2, q - .08, z0, z1, w1); b.kotak(a0, a1, q - .26, q - .18, z0, z0 + (z1 - z0) * .3, w2)
        for k in range(4): e = a0 + (a1 - a0) * (k + .5) / 4; b.kotak(e - .42, e + .42, q - .34, q - .24, z0 + .1, z0 + 1.7, ('navy', 'merah', 'putih', 'kuning')[(k + i) % 4]); b.tabung(e, q - .3, [(z0 + 1.75, .34), (z0 + 2.35, .36)], 'krem', 10)
    for s in (-1, 1): b.tabung(s * 14, 4.6, [(0, .14), (11, .1)], 'kayu', 6)
    for k in range(15): u = -14 + k * 2; z = 10.8 - 2.4 * (1 - (u / 14) ** 2); b.kotak(u - .26, u + .26, 4.34, 4.86, z - .5, z, 'lampu'); b.kotak(u, u + 2, 4.57, 4.63, z - .02, z + .05, 'hitam') if k < 14 else None
    b.jadi(); LAMPU.extend([(x - 8, y - 1, 7), (x, y - 1, 8), (x + 8, y - 1, 7)])
def kosongan(x, y): pohon(x - 9, y + 5, 8, 'daunmuda', 5, 1.1); pohon(x + 8, y + 7, 9, 'daun', 9, 1.1); bangku(x, y - 3)

# Potongan yang bisa disambung dalam urutan apa pun: tepi kiri dan kanan setiap petak sama persis
TEMPAT = dict(
    balai=[(balai, 1, 4, 1.05), (bendera, -14.5, 1, 1)], gerbang=[(kelompok_uin, 2, 3, .95)], saintek=[(saintek, 0, 6, .6)], taman=[(kolam, -6, 3, .85), (tenda, 10, 5, 1.05)], masjid=[(masjid, 0, 5, .66)], bendera=[(tiang_divisi, 0, 5, 1.05)],
    rektorat=[(rektorat, 2.5, 6, .62), (menara, -13.5, 12, .56)], laptop=[(laptop, 0, 4, 1.05)], aula=[(aula, 0, 4, 1)], bazar=[(bazar, 0, 3, 1.05)], lapangan=[(lapangan, 0, 3, .98)], panggung=[(panggung, 0, 5, 1.02)], arena=[(layar_web, -9, 6, .95), (arena, 9.4, 4, .78)],
    toko=[(toko, 0, 3, 1.75)], mading=[(mading, 0, 3, 1.05)], pameran=[(pameran, 0, 3, 1.0)], jalan=[(kosongan, 0, 0, 1)],
    studio=[(studio, 0, 4, 1)], pojok=[(pojok_foto, 0, 3, 1)])

# Tiap tahun: daftar (bangunan, geser x, geser y, skala)
TAHUN = [
    [(balai, 0, 4, 1.05), (bendera, -15.5, 1, 1)], [(kelompok_uin, 2, 3, 1)], [(saintek, 0, 6, .62)], [(kolam, -7, 3, .9), (tenda, 10, 5, 1.1)], [(masjid, 0, 5, .68)],
    [(tiang_divisi, 0, 5, 1.1)], [(rektorat, 2, 6, .66), (menara, -15, 12, .6)], [(laptop, 0, 4, 1.05)], [(aula, 0, 4, 1)], [(kolam, 8, 4, .9), (bazar, -7, 4, .9)],
    [(lapangan, 0, 3, 1)], [(panggung, 0, 5, 1.05)], [(bazar, 0, 3, 1.15), (bendera, 17, 5, 1)], [(layar_web, -9, 6, 1), (arena, 9.5, 4, .82)],
]
N = len(TAHUN)
BESAR = dict(saintek=1.18, rektorat=1.12, menara=1.12, masjid=1.15, laptop=1.25, layar_web=1.25, arena=1.15, lapangan=1.15, panggung=1.2, balai=1.2, aula=1.1, tiang_divisi=1.35)
def kamera(x, y, z, putar, miring, bidang, w, h):
    c = bpy.data.objects.new('kamera', bpy.data.cameras.new('kamera')); S0().link(c); S = bpy.context.scene; S.camera = c; p, q = math.radians(putar), math.radians(miring); arah = Vector((math.sin(p) * math.cos(q), math.cos(p) * math.cos(q), -math.sin(q)))
    c.location = Vector((x, y, z)) - arah * 400; c.rotation_euler = arah.to_track_quat('-Z', 'Y').to_euler(); c.data.type = 'ORTHO'; c.data.ortho_scale = bidang; c.data.sensor_fit = 'HORIZONTAL'; c.data.clip_end = 2000; return c, arah
def terang(malam, daya):
    for o in [o for o in S0() if o.type == 'LIGHT']: bpy.data.objects.remove(o, do_unlink=True)
    dapur.cahaya(malam, daya=daya)


def rumah(x, y, w, t=4, l=6):
    b = Bangun('rumah').di(x, y); b.kotak(-l / 2, l / 2, 0, 5, 0, t, 'krem' if w != 'atap' else 'putih'); b.limas(-l / 2 - .6, l / 2 + .6, -.6, 5.6, t, [(0, 0), (l / 2 + .5, l * .42)], w); b.kotak(-.6, .6, -.08, .05, 0, 2.2, 'navy'); [b.jendela(c, 1.4, 2.8, 1.1, 2, 2, 0) for c in (-l / 2 + 1.1, l / 2 - 1.1)]; b.jadi()
def samping():
    L = 42; r = random.Random(7); b = Bangun('tanah'); b.kotak(-60, N * L + 60, -13, 60, -3, 0, 'rumput'); b.kotak(-60, N * L + 60, -8.6, -3.4, 0, .06, 'ubin'); b.kotak(-60, N * L + 60, -8.9, -8.6, 0, .16, 'tepi'); b.kotak(-60, N * L + 60, -3.4, -3.1, 0, .16, 'tepi'); b.jadi()
    for i, d in enumerate(TAHUN):
        X = (i + .5) * L
        for f, x, y, s in d: taruh(f, X + x * 1.02, y, s * BESAR.get(f.__name__, 1.12))
        (palem if i % 2 else pohon)(X - 20.6, 4, 8 + r.random() * 3, *((i,) if i % 2 else ('daun', i, 1.1))); pohon(X + 20, 17 + r.random() * 5, 9 + r.random() * 4, ('dauntua', 'daun')[i % 2], i + 50, 1.2); lampu(X - 19, -2.2, 5); lampu(X + 19, -2.2, 5); bangku(X + 14, -2.4)
        for k in range(3): rumah(X - 15 + k * 14 + r.random() * 3, 33 + r.random() * 3, ('jingga', 'atap', 'merah', 'toska')[(i + k) % 4], 3.6 + r.random() * 1.4, 5.5 + r.random() * 2)
        for k in range(7): pohon(X - 20 + k * 6.2 + r.random() * 2, 43 + r.random() * 7, 8 + r.random() * 6, ('daun', 'dauntua', 'daunmuda')[(k + i) % 3], i * 9 + k, 1.35)
        for k in range(4): semak(X - 17 + k * 11 + r.random() * 3, 27 + r.random() * 3, 1.3 + r.random() * .6, ('daunmuda', 'dauntua')[k % 2], i * 5 + k)
        for k in range(4): semak(X - 18 + k * 11 + r.random() * 4, -11.3, .6 + r.random() * .3, ('daun', 'semak', 'dauntua')[k % 3], i * 7 + k + 300)
        petak(X - 11, X + 11, -2.6, -1.6, i + 5)
    W = 2 * L; c, arah = kamera(L, 0, 0, 0, 13, W, 1176, 700); pusat = c.location.copy()
    for t in ('malam', 'siang'):
        terang(t == 'malam', 1000)
        for k in range(math.ceil(N / 2)):
            if HANYA and k not in HANYA: continue
            c.location = pusat + Vector((k * W, 0, 0)) + c.rotation_euler.to_matrix() @ Vector((0, 22.2, 0)); dapur.foto(f'{KE}/samping_{t}_{k}.png', round(1176 * SKALA), round(700 * SKALA), t == 'malam')


def turun():
    MIRING = 38; T = 72; Y = T / math.sin(math.radians(MIRING)); W = 84; r = random.Random(11); b = Bangun('tanah'); b.kotak(-90, 90, -N * Y - 90, 160, -3, 0, 'rumput'); titik = []
    # Jalan berkelok: melewati depan tiap bangunan, berganti sisi
    n = N * 40
    for i in range(-30, n + 60): u = i / 40; titik.append((-math.cos(math.pi * u) * 15 * -1, -u * Y - Y * .62))
    for (x0, y0), (x1, y1) in zip(titik, titik[1:]):
        d = Vector((x1 - x0, y1 - y0)).normalized(); q = Vector((-d.y, d.x))
        for l, m, z in ((4.1, 'tepi', .05), (3.5, 'ubin', .1)): b.muka([(x0 - q.x * l, y0 - q.y * l, z), (x1 - q.x * l, y1 - q.y * l, z), (x1 + q.x * l, y1 + q.y * l, z), (x0 + q.x * l, y0 + q.y * l, z)][::-1], m)
    b.jadi(); jalan = lambda y: min(titik, key=lambda t: abs(t[1] - y))[0]
    for i, d in enumerate(TAHUN):
        yy = -i * Y - Y * .5; X = -13 if i % 2 else 13
        for f, x, y, s in d: taruh(f, X + x * .9, yy + y, s * BESAR.get(f.__name__, 1.1) * 1.05)
        for k in range(44):
            x, y = r.uniform(-44, 44), yy + r.uniform(-Y * .5, Y * .5)
            if abs(x - jalan(y)) < 8 or (abs(x - X) < 24 and -14 < y - yy < 26): continue
            (pohon(x, y, 6 + r.random() * 5, ('daun', 'dauntua', 'daunmuda')[k % 3], i * 30 + k, 1.15) if k % 4 else palem(x, y, 8 + r.random() * 3, k)) if k < 24 else semak(x, y, .8 + r.random() * .7, ('daun', 'semak', 'dauntua')[k % 3], i * 40 + k)
        for k in range(4): y = yy - Y * .5 + Y * (k + .5) / 4; lampu(jalan(y) + (5.4 if k % 2 else -5.4), y, 4.6)
    c, arah = kamera(0, 0, 0, 0, MIRING, W, 1008, 864); atas = c.rotation_euler.to_matrix() @ Vector((0, 1, 0)); pusat = c.location - Vector((0, Y / 2, 0))
    for t in ('malam', 'siang'):
        terang(t == 'malam', 900)
        for k in range(N):
            if HANYA and k not in HANYA or t == 'malam' and k > 6 or t == 'siang' and k < 5: continue
            c.location = pusat - Vector((0, Y * k, 0)); dapur.foto(f'{KE}/turun_{t}_{k}.png', round(1008 * SKALA), round(864 * SKALA), t == 'malam')


# ---------- Ruang divisi: lebar 16, dalam 9, tinggi 8 ----------
def kosong(w):
    b = Bangun('ruang'); b.kotak(-8.4, 8.4, -.4, 9.4, -.5, 0, 'lantaikayu'); b.kotak(-8, 8, 9, 9.4, 0, 8, w); b.kotak(-8.4, -8, 0, 9.4, 0, 8, w + '2'); b.kotak(8, 8.4, 0, 9.4, 0, 8, w + '2'); b.kotak(-8, 8, 8.86, 9, 0, .5, 'putih'); b.kotak(-8.4, 8.4, 0, 9.4, 8, 8.3, 'putih'); b.kotak(-4.6, 4.6, 1.6, 7.4, 0, .06, 'karpet' if w == 'd_religius' else w + '2'); b.jadi(); LAMPU.append((0, 3, 7))
def rak(b, x, l, z1=6, benih=1, m='kayu'):
    r = random.Random(benih); b.kotak(x - l / 2, x + l / 2, 7.9, 9, 0, z1, m); n = int(z1 / 1.45)
    for i in range(n):
        z = .25 + i * 1.45; b.kotak(x - l / 2 + .12, x + l / 2 - .12, 7.8, 7.92, z, z + 1.22, 'abutua'); u = x - l / 2 + .2
        while u < x + l / 2 - .45: t = r.uniform(.16, .32); b.kotak(u, u + t, 7.6, 7.95, z, z + r.uniform(.75, 1.12), r.choice(['merah', 'biru', 'jingga', 'putih', 'toska', 'kuning', 'navy'])); u += t + .02
def tanaman(b, x, y, k=1): b.tabung(x, y, [(0, .5 * k), (.9 * k, .65 * k)], 'putih', 12); gumpal(b, (x, y, 1.9 * k), (.95 * k, .8 * k, 1.1 * k), 'daun', .3, random.Random(int(x * 9)))
def bingkai(b, x, z, l, t, m='kertas'): b.kotak(x - l / 2 - .12, x + l / 2 + .12, 8.82, 9, z - .12, z + t + .12, 'kayu'); b.kotak(x - l / 2, x + l / 2, 8.76, 8.84, z, z + t, m)
def meja(b, x, y, l=4, m='putih'): b.kotak(x - l / 2, x + l / 2, y - .9, y + .9, 1.8, 2, m); [b.kotak(x + s * (l / 2 - .3) - .1, x + s * (l / 2 - .3) + .1, y - .7, y + .7, 0, 1.8, 'navy') for s in (-1, 1)]
def monitor(b, x, y, z=2): b.kotak(x - 1.1, x + 1.1, y, y + .14, z + .5, z + 1.9, 'navy'); b.kotak(x - 1, x + 1, y - .05, y, z + .6, z + 1.8, 'layar'); b.kotak(x - .15, x + .15, y, y + .2, z, z + .5, 'navy'); [b.kotak(x - .8, x - .8 + l, y - .1, y - .04, z + 1.5 - i * .28, z + 1.62 - i * .28, f'kode{w}') for i, (l, w) in enumerate(((.7, 1), (1.2, 3), (.9, 2)))]
def r_bph():
    kosong('d_bph'); b = Bangun('isi'); [b.jendela(x, 3, 6.6, 2.6, 2, 3, 9) for x in (-6, 6)]; meja(b, 0, 6.6, 9, 'kayu'); [b.kotak(x - .6, x + .6, 7.9, 8.2, 1, 3.4, 'navy') for x in (-3.4, -1.2, 1.2, 3.4)]; [b.kotak(x - .35, x + .35, 6, 6.7, 2, 2.08, 'kertas') for x in (-3.2, -1, 1.2, 3.3)]; tanaman(b, -7, 6.5, 1.1); tanaman(b, 7, 6.5, 1.1); b.jadi(); bendera(-4.4, 8.3, 6.2, u=.55); bendera(2.6, 8.3, 6.2, ('biru',), u=.55)
def r_intel():
    kosong('d_intel'); b = Bangun('isi'); rak(b, -6, 3.4, 7.2, 3); rak(b, 6, 3.4, 7.2, 4); meja(b, 0, 7.2, 5, 'kayu'); b.tabung(1.6, 7.2, [(2, .35), (2.1, .35), (2.15, .1), (2.4, .1), (2.45, .5), (2.9, .75), (3.4, .7), (3.8, .3)], 'langitbiru', 16); [b.kotak(-1.9, -.7, 6.8, 7.6, 2 + i * .24, 2.2 + i * .24, w) for i, w in enumerate(('merah', 'kuning', 'toska'))]; b.jadi()
def r_medinfo():
    kosong('d_medinfo'); b = Bangun('isi'); meja(b, 5.4, 7.4, 4.4); monitor(b, 4.5, 7.6); monitor(b, 6.8, 7.6)
    for x in (-6.6, 3): b.tabung(x, 5.4, [(0, .08), (5, .06)], 'hitam', 6); [b.kotak(x + p - .06, x + p + .06, 5.34 + q, 5.46 + q, 0, .12, 'hitam') for p, q in ((-.5, 0), (.5, 0), (0, .5))]; b.kotak(x - 1, x + 1, 5.1, 5.6, 4.8, 6.6, 'hitam'); b.kotak(x - .88, x + .88, 5.02, 5.12, 4.92, 6.48, 'lampu')
    x = -4.2; [b.muka([(x, 5, 3.2), (x + p, 5 + q, 0), (x + p + .16, 5 + q, 0), (x + .16, 5, 3.2)], 'hitam') for p, q in ((-.9, -.4), (.9, -.4), (0, .8))]; b.kotak(x - .7, x + .8, 4.6, 5.3, 3.2, 4.3, 'hitam'); b.tabung(x, 4.4, [(3.45, .36), (4.05, .36)], 'abutua', 14); b.kotak(x - .3, x + .3, 4.8, 5.1, 4.3, 4.55, 'hitam'); bingkai(b, -6.4, 1.6, 2, 1.4, 'biru'); b.jadi()
def r_pr():
    kosong('d_pr'); b = Bangun('isi')
    for s in (-1, 1): x = s * 5.6; b.kotak(x - 2, x + 2, 6.4, 8.4, .3, 1.5, 'jingga'); b.kotak(x - 2, x + 2, 7.9, 8.6, 1.2, 3.1, 'jingga'); [b.kotak(x + k * 2 - .25, x + k * 2 + .25, 6.4, 8.5, .3, 2.1, 'jingga') for k in (-1, 1)]; b.kotak(x - .9, x + .1, 7.4, 7.9, 1.5, 2.4, 'kuning')
    b.tabung(0, 6.6, [(0, .7), (.1, .7), (.15, .12), (1.3, .12), (1.35, 1.3), (1.5, 1.3)], 'putih', 20); b.kotak(-.3, .3, 6.3, 6.9, 1.5, 1.62, 'biru'); [bingkai(b, x, z, 1.5, 1.1, w) for x, z, w in ((-6.8, 5.2, 'biru'), (-4.7, 4.7, 'kuning'), (4.7, 4.7, 'toska'), (6.8, 5.2, 'merah'))]; b.jadi()
def r_religius():
    kosong('d_religius'); b = Bangun('isi')
    for x in (-5.6, 5.6): b.pelat([(x + 1.5 * math.cos(math.pi * k / 10), 4.9 + 1.7 * math.sin(math.pi * k / 10)) for k in range(11)] + [(x - 1.5, 1.4), (x + 1.5, 1.4)], 8.7, 9, 'putih'); b.pelat([(x + 1.2 * math.cos(math.pi * k / 10), 4.9 + 1.4 * math.sin(math.pi * k / 10)) for k in range(11)] + [(x - 1.2, 1.7), (x + 1.2, 1.7)], 8.6, 8.72, 'kaca'); b.kotak(x - .07, x + .07, 8.52, 8.62, 1.7, 6.2, 'putih'); b.kotak(x - 1.2, x + 1.2, 8.52, 8.62, 3.9, 4.04, 'putih')
    for i in range(5): x = -4.4 + i * 2.2; b.kotak(x - .8, x + .8, 3, 6.4, .06, .14, ('hijau', 'toska')[i % 2]); b.kotak(x - .55, x + .55, 5.2, 6.1, .14, .17, 'krem')
    for x in (-3, 3): b.tabung(x, 6, [(6.2, .5), (6.3, .7), (7, .7), (7.3, .2)], 'emas', 8); b.kotak(x - .04, x + .04, 5.96, 6.04, 7.3, 8, 'emas'); b.tabung(x, 6, [(5.8, .3), (6.2, .55)], 'lampu', 8)
    for s in (-1, 1): b.muka([(s * 1.9 - .8, 7.4, 1.4), (s * 1.9 + .8, 7.4, 1.4), (s * 1.9 + .8, 8, 2.1), (s * 1.9 - .8, 8, 2.1)], 'kertas'); b.kotak(s * 1.9 - .7, s * 1.9 + .7, 7.6, 8, 0, 1.4, 'kayu')
    b.jadi()
def r_senor():
    kosong('d_senor'); b = Bangun('isi'); x = -5.8  # kanvas lukis
    [b.muka([(x, 7.4, 5.6), (x + p, 7.4 + q, 0), (x + p + .16, 7.4 + q, 0), (x + .16, 7.4, 5.6)], 'kayu') for p, q in ((-1.2, -.6), (1.2, -.6), (0, .9))]; b.kotak(x - 1.4, x + 1.4, 6.9, 7.05, 2, 4.9, 'kertas'); [b.kotak(x - 1.1 + p, x - 1.1 + p + l, 6.84, 6.92, z, z + t, w) for p, l, z, t, w in ((0, 1.3, 2.3, .7, 'toska'), (.9, 1.3, 2.5, 1.1, 'biru'), (.3, .8, 3.6, .8, 'jingga'), (1.3, .6, 3.9, .5, 'kuning'))]
    x = 5.9; b.tabung(x, 7.2, [(1, .85), (1.1, .95), (2, .85), (2.3, .6), (2.9, .72), (3.3, .5)], 'jingga', 18); b.kotak(x - .14, x + .14, 6.9, 7.1, 3.3, 5.6, 'kayu'); b.kotak(x - .26, x + .26, 6.9, 7.1, 5.6, 6.2, 'hitam'); b.kotak(x - .7, x + .7, 6.9, 7.6, 0, 1, 'hitam')
    b.kotak(-1.5, 1.5, 8.7, 8.9, 5.9, 7.5, 'putih') if False else None; b.tabung(-3, 5.6, [(0, .2), (.25, .5), (.6, .6), (.95, .5), (1.2, .2)], 'jingga', 14); b.tabung(3.2, 5.4, [(0, .2), (.22, .45), (.52, .52), (.82, .45), (1.04, .2)], 'putih', 14)
    b.kotak(-2.4, 2.4, 8.3, 9, 2, 2.2, 'kayu'); [(b.tabung(p, 8.6, [(2.2, .3), (2.35, .3), (2.4, .08), (2.75, .08), (2.8, .2), (3.2, .42), (3.55, .45)], 'emas', 12)) for p in (-1.7, 0, 1.7)]; b.jadi()
def r_techno():
    kosong('d_techno'); b = Bangun('isi'); r = random.Random(4)
    for x in (-5.8,):
        for z in (.6, 2.3, 4): b.kotak(x - 1.9, x + 1.9, 7.8, 9, z, z + .14, 'kayu'); [b.kotak(x - 1.75 + i * 1.2, x - .75 + i * 1.2, 7.9, 8.8, z + .14, z + r.uniform(.8, 1.3), 'kardus') for i in range(3)]
    b.kotak(3.6, 8, 8.2, 8.3, 6.2, 6.34, 'putih')
    for i, (m, d) in enumerate((('navy', 'biru'), ('putih', 'merah'), ('hitam', 'jingga'))): c = b.di(4.5 + i * 1.35, 8, 0); c.pelat([(-.42, 4), (.42, 4), (.42, 5.2), (.66, 5), (.8, 5.35), (.4, 5.9), (-.4, 5.9), (-.8, 5.35), (-.66, 5), (-.42, 5.2)], 0, .16, m); c.kotak(-.2, .2, -.05, 0, 4.7, 5.1, d)
    meja(b, 5.6, 7.2, 4.2); monitor(b, 5.6, 7.3)
    c = b.di(-3, 5.6, 0); c.kotak(-.6, .6, -.5, .5, .5, 1.7, 'putih'); c.kotak(-.5, .5, -.45, .45, 1.8, 2.7, 'biru'); c.kotak(-.36, .36, -.5, -.44, 2, 2.5, 'layar'); [c.kotak(k - .08, k + .08, -.54, -.49, 2.2, 2.36, 'kode2') for k in (-.18, .18)]; [c.kotak(k - .2, k + .2, -.55, .55, 0, .55, 'hitam') for k in (-.5, .5)]; c.tabung(0, 0, [(2.7, .04), (3.1, .04), (3.12, .12), (3.3, .1)], 'jingga', 8); b.jadi()
def ruang():
    for i, n in enumerate(('bph', 'intel', 'medinfo', 'pr', 'religius', 'senor', 'techno')):
        if HANYA and i not in HANYA: continue
        dapur.bersihkan(); globals()['r_' + n](); kamera(0, 4, 3.95, 0, 7, 16.9, 1200, 640); terang(False, 0); l = bpy.data.objects.new('l', bpy.data.lights.new('l', 'AREA')); l.data.energy = 900; l.data.size = 9; l.location = (0, 1, 7.6); S0().link(l); l2 = bpy.data.objects.new('l2', bpy.data.lights.new('l2', 'POINT')); l2.data.energy = 700; l2.location = (0, -6, 6); l2.data.shadow_soft_size = 3; S0().link(l2); dapur.foto(f'{KE}/ruang_{n}.png', round(1200 * SKALA), round(640 * SKALA), False, 1)

def tepi_sama(X, L, i):
    """Isi yang sama di setiap petak jalan: hanya bagian tengah yang boleh berbeda."""
    r = random.Random(77); palem(X - 20.6, 4, 9, 1); pohon(X + 19.6, 18, 10.5, 'dauntua', 50, 1.2); lampu(X - 19, -2.2, 5); lampu(X + 19, -2.2, 5)
    for k in range(7): pohon(X - 20 + k * 6 + r.random() * 2, 43 + r.random() * 7, 8 + r.random() * 6, ('daun', 'dauntua', 'daunmuda')[k % 3], 9 + k, 1.35)
    for k in range(4): semak(X - 17 + k * 11 + r.random() * 3, 27 + r.random() * 3, 1.3 + r.random() * .6, ('daunmuda', 'dauntua')[k % 2], 5 + k)
    for k in range(4): semak(X - 18 + k * 11 + r.random() * 4, -11.3, .6 + r.random() * .3, ('daun', 'semak', 'dauntua')[k % 3], k + 300)
    r = random.Random(i + 40)
    for k in range(3): rumah(X - 13.5 + k * 13 + r.random() * 2, 33 + r.random() * 3, ('jingga', 'atap', 'merah', 'toska')[(i + k) % 4], 3.6 + r.random() * 1.4, 5.5 + r.random())
    bangku(X + 14, -2.4); petak(X - 11, X + 11, -2.6, -1.6, i + 5)
def petakan():
    L = 42; KEC = 1.12
    for i, (nama, d) in enumerate(TEMPAT.items()):
        if HANYA and i not in HANYA: continue
        dapur.bersihkan(); b = Bangun('tanah'); b.kotak(-160, 160, -13, 60, -3, 0, 'rumput'); b.kotak(-160, 160, -8.6, -3.4, 0, .06, 'ubin'); b.kotak(-160, 160, -8.9, -8.6, 0, .16, 'tepi'); b.kotak(-160, 160, -3.4, -3.1, 0, .16, 'tepi'); b.jadi()
        for j in (-1, 0, 1): tepi_sama(j * L, L, i if not j else 0)
        for f, x, y, s in d: taruh(f, x, y, s * BESAR.get(f.__name__, KEC))
        c, arah = kamera(0, 0, 0, 0, 13, L, 588, 700); c.location = c.location + c.rotation_euler.to_matrix() @ Vector((0, 22.2, 0))
        for t in ('malam', 'siang'): terang(t == 'malam', 1000); dapur.foto(f'{KE}/petak_{nama}_{t}.png', round(588 * SKALA), round(700 * SKALA), t == 'malam')
def peta():
    MIRING = 38; T = 72; Y = T / math.sin(math.radians(MIRING)); W = 84; titik = [(-math.cos(math.pi * i / 40) * 15 * -1, -i / 40 * Y - Y * .62) for i in range(-160, 200)]; jalan = lambda y: min(titik, key=lambda t: abs(t[1] - y))[0]
    for i, (nama, d) in enumerate(TEMPAT.items()):
        if HANYA and i not in HANYA: continue
        for g in (0, 1):
            dapur.bersihkan(); b = Bangun('tanah'); b.kotak(-90, 90, -Y * 4, Y * 3, -3, 0, 'rumput')
            for (x0, y0), (x1, y1) in zip(titik, titik[1:]):
                a = Vector((x1 - x0, y1 - y0)).normalized(); q = Vector((-a.y, a.x))
                for l, m, z in ((4.1, 'tepi', .05), (3.5, 'ubin', .1)): b.muka([(x0 - q.x * l, y0 - q.y * l, z), (x1 - q.x * l, y1 - q.y * l, z), (x1 + q.x * l, y1 + q.y * l, z), (x0 + q.x * l, y0 + q.y * l, z)][::-1], m)
            b.jadi()
            for baris in (g - 1, g, g + 1):
                r = random.Random(500 + baris % 2); yy = -baris * Y - Y * .5; X = -13 if baris % 2 else 13
                for k in range(46):
                    x, y = r.uniform(-44, 44), yy + r.uniform(-Y * .5, Y * .5); t = r.random()
                    if abs(x - jalan(y)) < 8 or (abs(x - X) < 24 and -14 < y - yy < 28): continue
                    (pohon(x, y, 6 + t * 5, ('daun', 'dauntua', 'daunmuda')[k % 3], baris % 2 * 30 + k, 1.15) if k % 4 else palem(x, y, 8 + t * 3, k)) if k < 26 else semak(x, y, .8 + t * .7, ('daun', 'semak', 'dauntua')[k % 3], baris % 2 * 40 + k)
                for k in range(4): y = yy - Y * .5 + Y * (k + .5) / 4; lampu(jalan(y) + (5.4 if k % 2 else -5.4), y, 4.6)
            yy = -g * Y - Y * .5; X = -13 if g else 13
            for f, x, y, s in d: taruh(f, X + x * .9, yy + y, s * BESAR.get(f.__name__, 1.1) * 1.05)
            c, arah = kamera(0, 0, 0, 0, MIRING, W, 1008, 864); c.location = c.location - Vector((0, Y / 2 + Y * g, 0))
            for t in ('malam', 'siang'): terang(t == 'malam', 900); dapur.foto(f'{KE}/peta_{nama}_{"ab"[g]}_{t}.png', round(1008 * SKALA), round(864 * SKALA), t == 'malam')

dapur.mulai(); os.makedirs(KE, exist_ok=True); dapur.bersihkan(); globals()[MODE](); print('RAMPUNG')
