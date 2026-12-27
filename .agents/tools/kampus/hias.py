# Benda hiasan hari besar. Semua dibangun di titik (x, y) dengan tanah di z = 0, ukuran meter dunia kampus.
import math, random
from bentuk import *

for n, w in dict(ungu='#8E3AA0', cyan='#1FA9BD', langitbiru='#1599F3', hijau='#3F8F45', emas='#F2B93B', merahtua='#A3231C', pink='#F08FB4', magenta='#D6336C', kertas='#F6F1E4', kayutua='#7A4E2D', cemara='#1F6B45', cemara2='#2C8557', ketupat='#C8D65B', ketupat2='#8FAE3A', sapi='#B5773F', domba='#F3EEE2', labu='#EE7B1B', kulit='#F1C9A5', bambu='#D8B45A', bambu2='#B98F3C').items(): bahan(n, w)
bahan('api', '#FFB347', '#FFC76B', nyala='#FFB84D', rata=True); bahan('api2', '#FFE08A', '#FFF0B5', nyala='#FFEBA8', rata=True)
bahan('lamp_m', '#E5372B', '#FF5A48', nyala='#FF4A3A', rata=True); bahan('lamp_k', '#F5BE3C', '#FFD766', nyala='#FFD24D', rata=True); bahan('lamp_b', '#2E9BE6', '#69C6FF', nyala='#5CC0FF', rata=True); bahan('lamp_h', '#35A853', '#6BE08A', nyala='#5CD67C', rata=True); bahan('lamp_u', '#9B4DCA', '#C98BF0', nyala='#C07CF0', rata=True)
LAMPU4 = ('lamp_m', 'lamp_k', 'lamp_b', 'lamp_h'); PESTA = ('merah', 'kuning', 'langitbiru', 'hijau', 'jingga', 'ungu')
T = math.tau


def b_(x, y, z=0, putar=0): return Bangun('hias').di(x, y, z, putar)
def bola(b, x, y, z, r, m, n=12): b.tabung(x, y, [(z - r + r * (1 - math.cos(math.pi * i / 6)), max(.02, r * math.sin(math.pi * i / 6))) for i in range(7)], m, n)
def tiang(x, y, t=16, m='putih', r=.16): b = b_(x, y); b.tabung(0, 0, [(0, r), (t, r * .8)], m, 6); bola(b, 0, 0, t + .2, .32, 'emas', 8); b.jadi()
def bintang(b, x, y, z, r, m, tebal=.3): b.pelat([(x + (r if i % 2 == 0 else r * .42) * math.sin(math.pi * i / 5), z + (r if i % 2 == 0 else r * .42) * math.cos(math.pi * i / 5)) for i in range(10)], y, y + tebal, m)
def sabit(b, x, y, z, r, m, tebal=.35):
    L = [(x + r * math.cos(a), z + r * math.sin(a)) for a in [math.radians(50 + 260 * i / 14) for i in range(15)]]; D = [(x + r * .42 + r * .78 * math.cos(a), z + r * .3 + r * .78 * math.sin(a)) for a in [math.radians(292 - 222 * i / 12) for i in range(13)]]; b.pelat(L + D, y, y + tebal, m)
def hati(b, x, y, z, s, m, tebal=.3): b.pelat([(x + s * .0625 * 16 * math.sin(t) ** 3, z + s * .0625 * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))) for t in [T * i / 24 for i in range(24)]], y, y + tebal, m)


# ---------- Tali di atas jalan: ujungnya di tepi petak, jadi bersambung ke petak sebelahnya ----------
def tali(isi, n=11, z=17, turun=3.4, y=-2.6, kabel='hitam', tiangnya='putih'):
    for s in (-1, 1): tiang(s * 21, y, z + .2, tiangnya)
    f = lambda x: z - turun * (1 - (x / 21) ** 2); b = b_(0, y)
    for i in range(24): x0, x1 = -21 + i * 1.75, -21 + (i + 1) * 1.75; b.muka([(x0, 0, f(x0) - .05), (x1, 0, f(x1) - .05), (x1, 0, f(x1) + .05), (x0, 0, f(x0) + .05)], kabel)
    b.jadi()
    for i in range(n): x = -21 + 42 * (i + .5) / n; isi(x, y, f(x), i)
def g_bendera(warna): return lambda x, y, z, i: (lambda b: (b.pelat([(-.95, 0), (.95, 0), (0, -1.9)], -.05, .05, warna[i % len(warna)]), b.jadi()))(b_(x, y, z))
def g_merahputih(x, y, z, i): b = b_(x, y, z); b.kotak(-1, 1, -.05, .05, -.75, 0, 'merah'); b.kotak(-1, 1, -.05, .05, -1.5, -.75, 'putih'); b.jadi()
def g_lampu(warna=LAMPU4): return lambda x, y, z, i: (lambda b: (b.tabung(0, 0, [(-.35, .1), (0, .16)], 'hitam', 6), bola(b, 0, 0, -.75, .42, warna[i % len(warna)], 8), b.jadi()))(b_(x, y, z))
def lampion(x, y, z, r=1, m='lamp_m', m2='emas'):
    b = b_(x, y, z); b.tabung(0, 0, [(-.5 * r, .4 * r), (-.3 * r, .4 * r)], m2, 10); b.tabung(0, 0, [(-2.1 * r, .45 * r), (-1.85 * r, .85 * r), (-1.3 * r, 1.05 * r), (-.75 * r, .85 * r), (-.5 * r, .45 * r)], m, 12); b.tabung(0, 0, [(-2.3 * r, .4 * r), (-2.1 * r, .4 * r)], m2, 10); b.kotak(-.12 * r, .12 * r, -.12 * r, .12 * r, -3.2 * r, -2.3 * r, m2); b.jadi()
def g_lampion(x, y, z, i): lampion(x, y, z, .85 if i % 2 else 1.05)
def lentera(x, y, z, s=1, m='emas', isi='api2'):
    b = b_(x, y, z); b.limas(-.8 * s, .8 * s, -.8 * s, .8 * s, -.9 * s, [(0, 0), (.62 * s, .8 * s)], m); b.kotak(-.62 * s, .62 * s, -.62 * s, .62 * s, -2.3 * s, -.9 * s, isi); b.kotak(-.8 * s, .8 * s, -.8 * s, .8 * s, -2.55 * s, -2.3 * s, m)
    for p in (-.66, .66):
        for q in (-.66, .66): b.kotak((p - .09) * s, (p + .09) * s, (q - .09) * s, (q + .09) * s, -2.3 * s, -.9 * s, m)
    b.jadi()
def g_lentera(x, y, z, i):
    if i % 2: lentera(x, y, z, .85, ('emas', 'toska', 'ungu')[i // 2 % 3])
    else: b = b_(x, y, z); (sabit(b, -.1, 0, -1.1, .85, 'lamp_k') if i % 4 else bintang(b, 0, 0, -1.1, .95, 'lamp_k')); b.jadi()
def g_bintang(m=('lamp_k', 'putih')): return lambda x, y, z, i: (lambda b: (bintang(b, 0, 0, -.9 - (i % 3) * .5, .8 if i % 2 else 1.05, m[i % len(m)]), b.jadi()))(b_(x, y, z))
def ketupat(x, y, z, s=1):
    b = b_(x, y, z - 1.5 * s); u = .5 * s
    for i in range(4):
        for j in range(4): c, d = (i - j) * u * .5, (i + j - 3) * u * .5; b.pelat([(c, d - u * .5), (c + u * .5, d), (c, d + u * .5), (c - u * .5, d)], -.24 * s, .24 * s, ('ketupat', 'ketupat2')[(i + j) % 2])
    for k in (-.28, 0, .28): b.kotak(k * s - .06, k * s + .06, -.05, .05, -1.9 * s, -.95 * s, 'ketupat2')
    b.kotak(-.05, .05, -.05, .05, .9 * s, 1.5 * s, 'ketupat2'); b.jadi()
def g_ketupat(x, y, z, i): ketupat(x, y, z, 1.25 if i % 2 else 1)
def g_bunga(warna=('putih', 'pink', 'kuning')): return lambda x, y, z, i: (lambda b: (kuntum(b, 0, 0, -.6, .75, warna[i % len(warna)]), b.jadi()))(b_(x, y, z))
def g_kertas(x, y, z, i): b = b_(x, y, z); b.kotak(-.85, .85, -.04, .04, -1.7, 0, PESTA[i % 6]); b.kotak(-.4, .4, -.07, .07, -1.1, -.5, 'kertas'); b.jadi()
def g_batik(x, y, z, i):
    b = b_(x, y, z); a, c = (('kayutua', 'krem'), ('navy', 'krem'), ('merahtua', 'emas'))[i % 3]; b.kotak(-1.3, 1.3, -.04, .04, -2.4, 0, a)
    for p in (-.8, 0, .8):
        for q in (-.5, -1.2, -1.9): b.pelat([(p, q - .3), (p + .26, q), (p, q + .3), (p - .26, q)], -.1, -.03, c); b.kotak(p - .08, p + .08, -.14, -.1, q - .08, q + .08, a)
    b.jadi()
def g_bit(x, y, z, i): b = b_(x, y, z); b.jadi() if 0 else None; tulisan('01'[(i * 7) % 3 % 2], x, y, z - 1.9, 1.7, ('lamp_b', 'lamp_h', 'lamp_k')[i % 3], tebal=.12)


# ---------- Benda di tanah ----------
def kuntum(b, x, y, z, r, m, tengah='kuning'):
    for i in range(5): a = T * i / 5; b.pelat([(x + r * .55 * math.cos(a) + r * .42 * math.cos(t), z + r * .55 * math.sin(a) + r * .42 * math.sin(t)) for t in [T * k / 6 for k in range(6)]], y - .08, y + .08, m)
    b.pelat([(x + r * .32 * math.cos(t), z + r * .32 * math.sin(t)) for t in [T * k / 6 for k in range(6)]], y - .2, y + .1, tengah)
def balon(x, y, warna=PESTA, n=5, t=8):
    b = b_(x, y); r = random.Random(n * 7 + int(x)); b.kotak(-.5, .5, -.5, .5, 0, .9, 'jingga')
    for i in range(n): a = -1 + 2 * i / max(1, n - 1); px, pz = a * 2.3, t + (1 - a * a) * 2 + r.uniform(-.5, .5); b.muka([(-.04, 0, .9), (.04, 0, .9), (px + .04, 0, pz - 1.4), (px - .04, 0, pz - 1.4)], 'putih'); b.tabung(px, 0, [(pz - 1.5, .12), (pz - 1.3, .3), (pz - .6, .95), (pz + .1, 1.15), (pz + .8, .9), (pz + 1.2, .3)], warna[i % len(warna)], 10)
    b.jadi()
def kado(x, y, s=2, m='merah', p='emas'):
    b = b_(x, y, 0, 12); h = s / 2; b.kotak(-h, h, -h, h, 0, s * .8, m); b.kotak(-h * 1.08, h * 1.08, -h * 1.08, h * 1.08, s * .66, s * .84, m); b.kotak(-h * .17, h * .17, -h * 1.1, h * 1.1, 0, s * .87, p); b.kotak(-h * 1.1, h * 1.1, -h * .17, h * .17, 0, s * .87, p)
    for k in (-1, 1): b.pelat([(0, s * .86), (k * h * .7, s * 1.22), (k * h * .85, s * .92)], -.14, .14, p)
    b.jadi()
def cemara(x, y, t=13, salju=False):
    b = b_(x, y); b.tabung(0, 0, [(0, .6), (1.6, .5)], 'batang', 8); n = 5
    for i in range(n): z = 1.3 + i * (t - 3) / n; r = (t * .33) * (1 - i / (n + .6)); b.tabung(0, 0, [(z, r), (z + (t - 3) / n * 1.35, r * .28)], ('cemara', 'cemara2')[i % 2], 10); [bola(b, r * .93 * math.cos(a), r * .93 * math.sin(a), z + .15, .3, LAMPU4[(i + k) % 4], 6) for k, a in enumerate([T * (k + i * .5) / 7 for k in range(7)])]
    bintang(b, 0, -.15, t - .6, 1.1, 'lamp_k'); b.jadi(); LAMPU.append((x, y - 3, t * .5))
def orangsalju(x, y): b = b_(x, y); bola(b, 0, 0, 1.4, 1.5, 'putih'); bola(b, 0, 0, 3.6, 1.1, 'putih'); bola(b, 0, 0, 5.3, .8, 'putih'); b.tabung(0, 0, [(5.8, 1), (5.95, 1), (5.96, .65), (6.9, .62)], 'hitam', 12); b.kotak(-.95, .95, -.95, .95, 4.4, 4.75, 'merah'); b.kotak(-.12, .12, -1.5, -.7, 5.15, 5.35, 'jingga'); [b.kotak(k - .1, k + .1, -.85, -.65, 5.5, 5.7, 'hitam') for k in (-.3, .3)]; b.jadi()
def jam(x, y):
    b = b_(x, y); b.kotak(-1.7, 1.7, -1.2, 1.2, 0, 1, 'navy'); b.kotak(-1.2, 1.2, -.9, .9, 1, 9, 'putih'); b.kotak(-1.9, 1.9, -1.1, 1.1, 8.6, 13, 'navy'); b.limas(-2.2, 2.2, -1.4, 1.4, 13, [(0, 0), (1.3, 1.8)], 'jingga'); c = [(1.55 * math.cos(T * k / 20), 10.8 + 1.55 * math.sin(T * k / 20)) for k in range(20)]; b.pelat(c, -1.25, -1.1, 'lampu')
    b.kotak(-.1, .1, -1.38, -1.25, 10.8, 12, 'hitam'); b.pelat([(-.08, 10.8), (.1, 10.75), (-.35, 11.75), (-.5, 11.65)], -1.4, -1.27, 'hitam'); b.jadi(); LAMPU.append((x, y - 3, 10))
def terompet(x, y): b = b_(x, y, 0, 0); [b.cincin([[(-2 + 4 * u + 0, math.cos(T * k / 10) * (.18 + u * u * 1.2), 1.4 + 2 * u + math.sin(T * k / 10) * (.18 + u * u * 1.2)) for k in range(10)] for u in (0, .4, .7, .9, 1)], 'emas')]; b.jadi()
def barongsai(x, y):
    b = b_(x, y); b.kotak(-3.4, 3, -1.3, 1.3, 1.6, 4, 'merah'); [b.kotak(-3.4 + i * 1.3, -2.8 + i * 1.3, -1.36, 1.36, 1.5, 4.06, 'emas') for i in range(5)]; [b.kotak(c - .4, c + .4, q - .4, q + .4, 0, 1.6, 'kuning') for c in (-2.6, 2) for q in (-.7, .7)]
    b.kotak(2.2, 5.4, -1.8, 1.8, 2.6, 5.8, 'merah'); b.kotak(2, 5.6, -1.95, 1.95, 2.4, 3.2, 'putih'); b.kotak(2.4, 5.5, -2, 2, 5.6, 6.1, 'emas'); bola(b, 3.8, 0, 6.6, .55, 'emas', 8); [bola(b, c, -1.85, 4.8, .5, 'putih', 8) for c in (3, 4.6)]; [bola(b, c, -2.25, 4.8, .22, 'hitam', 6) for c in (3, 4.6)]; b.kotak(2.6, 5, -2, -1.7, 3.2, 3.6, 'hitam'); b.pelat([(-3.4, 3.4), (-5, 5), (-4.4, 5.6), (-3.2, 4.1)], -.4, .4, 'emas'); b.jadi()
def plum(x, y):
    b = b_(x, y); b.tabung(0, 0, [(0, 1.5), (1.4, 1.3), (1.5, 1.6)], 'navy', 10); r = random.Random(4)
    for a, c, l in ((-2.6, 7, .2), (0, 9, .24), (2.8, 6.8, .2), (1.4, 8.4, .16), (-1.4, 8, .16)): b.muka([(-l, 0, 1.4), (l, 0, 1.4), (a + l * .4, 0, c), (a - l * .4, 0, c)], 'batang'); [kuntum(b, a * u + r.uniform(-.5, .5), -.25 - r.random() * .3, 1.4 + (c - 1.4) * u + r.uniform(-.3, .3), .5, ('pink', 'magenta', 'putih')[k % 3]) for k, u in enumerate((.45, .6, .74, .87, 1))]
    b.jadi()
def takjil(x, y):
    b = b_(x, y); b.kotak(-3.6, 3.6, -1, 1.2, 0, 2.2, 'toska'); b.kotak(-3.8, 3.8, -1.2, 1.4, 2.2, 2.45, 'putih'); [b.kotak(c - .12, c + .12, .9, 1.14, 2.4, 6.6, 'putih') for c in (-3.5, 3.5)]; u = 8 / 8
    for i in range(8): p = -4 + i * u; m = ('toska', 'putih')[i % 2]; b.muka([(p, 1.4, 7), (p + u, 1.4, 7), (p + u, -1.7, 6), (p, -1.7, 6)], m); b.kotak(p, p + u, -1.75, -1.65, 5.5, 6, m)
    for i, m in enumerate(('jingga', 'hijau', 'pink', 'krem', 'kayutua')): c = -2.8 + i * 1.4; b.tabung(c, -.2, [(2.45, .34), (3.5, .46)], m, 10); b.tabung(c, -.2, [(3.5, .5), (3.62, .5)], 'putih', 10)
    b.jadi(); tulisan('TAKJIL', x, y - 1.05, .75, 1, 'huruf', tebal=.05); LAMPU.append((x, y - 2, 5))
def bedug(x, y):
    b = b_(x, y); [b.kotak(c - .2, c + .2, q - .2, q + .2, 0, 3.2, 'kayutua') for c in (-2, 2) for q in (-1, 1)]; b.kotak(-2.3, 2.3, -1.2, 1.2, 1.3, 1.6, 'kayutua')
    b.cincin([[(-2.4 + 4.8 * u, 1.75 * math.cos(T * k / 14) * f, 3.6 + 1.75 * math.sin(T * k / 14) * f) for k in range(14)] for u, f in ((0, .9), (.2, 1), (.8, 1), (1, .9))], 'kayu'); b.cincin([[(2.41 + e, 1.6 * math.cos(T * k / 14), 3.6 + 1.6 * math.sin(T * k / 14)) for k in range(14)] for e in (0, .05)], 'krem'); b.kotak(-1.4, -1.1, -1.9, 1.9, 2, 5.4, 'merah'); b.kotak(1.1, 1.4, -1.9, 1.9, 2, 5.4, 'merah'); b.jadi()
def gapura(x, y, teks, m='navy', m2='emas', l=9):
    b = b_(x, y); [(b.kotak(s * l / 2 - .8, s * l / 2 + .8, -.7, .7, 0, 9, m), b.limas(s * l / 2 - 1.1, s * l / 2 + 1.1, -1, 1, 9, [(0, 0), (1, 1.6)], m2), b.kotak(s * l / 2 - .85, s * l / 2 + .85, -.75, .75, 2, 2.6, m2)) for s in (-1, 1)]; b.kotak(-l / 2, l / 2, -.4, .4, 6.6, 8.6, m); b.kotak(-l / 2, l / 2, -.5, .5, 6.4, 6.65, m2); b.jadi(); tulisan(teks, x, y - .5, 7.05, 1.15, 'huruf', tebal=.05)
def mobil(x, y):
    b = b_(x, y); b.kotak(-3.4, 3.4, -1.5, 1.5, .8, 2.7, 'langitbiru'); b.kotak(-2.4, 2, -1.4, 1.4, 2.7, 4.3, 'langitbiru'); [b.kotak(p, p + 1.8, -1.46, 1.46, 2.9, 4, 'kaca') for p in (-2.1, .1)]; [b.cincin([[(c + .8 * math.cos(T * k / 12), q + e, .8 + .8 * math.sin(T * k / 12)) for k in range(12)] for e in (-.15, .15)], 'hitam') for c in (-2.1, 2.1) for q in (-1.5, 1.5)]; b.kotak(3.3, 3.5, -1.2, -.5, 1.6, 2.1, 'lampu')
    b.kotak(-2.3, 1.9, -1.2, 1.2, 4.3, 4.45, 'abutua'); b.kotak(-2.1, -.3, -1, 1, 4.45, 5.7, 'kayutua'); b.kotak(-.2, 1.6, -1, 1, 4.45, 5.3, 'jingga'); b.kotak(-1.6, 1, -.9, .9, 5.7, 6.4, 'kardus'); [b.kotak(p - .07, p + .07, -1.06, 1.06, 4.4, 6.45, 'hitam') for p in (-1.2, .7)]; b.jadi()
def toples(x, y):
    b = b_(x, y); b.kotak(-3.4, 3.4, -1.3, 1.3, 2.4, 2.7, 'putih'); [b.kotak(c - .15, c + .15, q - .15, q + .15, 0, 2.4, 'putih') for c in (-3, 3) for q in (-1, 1)]; b.kotak(-3.5, 3.5, -1.4, -1.25, 1.6, 2.7, 'hijau')
    for i, (m, t) in enumerate((('kuning', 1.9), ('jingga', 2.4), ('krem', 1.7), ('kayu', 2.2))): c = -2.4 + i * 1.6; b.tabung(c, 0, [(2.7, .62), (2.7 + t, .62)], m, 12); b.tabung(c, 0, [(2.7 + t, .7), (3.05 + t, .7)], 'merah' if i % 2 else 'hijau', 12)
    b.jadi()
def sapi(x, y, m='sapi', k=1):
    b = b_(x, y); K = lambda x0, x1, y0, y1, z0, z1, w: b.kotak(x0 * k, x1 * k, y0 * k, y1 * k, z0 * k, z1 * k, w)
    K(-2.4, 2, -1, 1, 1.7, 3.9, m); [K(c - .32, c + .32, q - .3, q + .3, 0, 1.7, m) for c in (-1.9, 1.5) for q in (-.65, .65)]; K(1.8, 3.5, -.75, .75, 3, 4.7, m); K(3.3, 3.8, -.6, .6, 3, 3.7, 'krem'); [K(2.2, 2.6, q - .15, q + .15, 4.7, 5.3, 'kertas') for q in (-.55, .55)]; [K(2.9, 3.15, -.82, -.72, 3.9, 4.2, 'hitam')]; K(-2.7, -2.4, -.12, .12, 1.9, 3.7, m); K(1.6, 2, -1.1, 1.1, 2.9, 3.2, 'merah'); b.jadi()
def domba(x, y): b = b_(x, y); gumpal(b, (0, 0, 2.1), (1.8, 1.1, 1.2), 'domba', .45, random.Random(3), .05); [b.kotak(c - .2, c + .2, q - .2, q + .2, 0, 1.3, 'hitam') for c in (-1, 1) for q in (-.5, .5)]; b.kotak(1.5, 2.6, -.5, .5, 2, 3.2, 'abutua'); b.kotak(1.4, 2.3, -.6, .6, 3, 3.5, 'domba'); b.jadi()
def besek(x, y):
    b = b_(x, y)
    for p, z in ((-1.7, 0), (.6, 0), (2.8, 0), (-.6, 1.3), (1.7, 1.3), (.5, 2.6)):
        b.kotak(p - 1, p + 1, -1, 1, z, z + .75, 'bambu'); b.kotak(p - 1.08, p + 1.08, -1.08, 1.08, z + .7, z + 1.2, 'bambu2'); [b.kotak(p - .8 + j * .5, p - .6 + j * .5, -1.12, -1.06, z + .75, z + 1.15, 'bambu') for j in range(4)]
    b.jadi()
def pinang(x, y, t=17):
    b = b_(x, y); b.tabung(0, 0, [(0, .42), (t, .3)], 'kayu', 8); b.cincin([[(2.6 * math.cos(T * k / 16) * f, 2.6 * math.sin(T * k / 16) * f, t + e) for k in range(16)] for f, e in ((1, 0), (1, .2), (.9, .2), (.9, 0))], 'kayutua', False); [b.kotak(-2.6, 2.6, -.08, .08, t, t + .15, 'kayutua'), b.kotak(-.08, .08, -2.6, 2.6, t, t + .15, 'kayutua')]
    for i in range(6): a = T * i / 6; p, q = 2.4 * math.cos(a), 2.4 * math.sin(a); b.kotak(p - .04, p + .04, q - .04, q + .04, t - 1.2, t, 'putih'); (b.kotak(p - .55, p + .55, q - .4, q + .4, t - 2.3, t - 1.2, PESTA[i]) if i % 2 else bola(b, p, q, t - 1.8, .6, PESTA[i], 8))
    b.jadi(); from cerita_bendera import bendera; bendera(x, y, 4, z0=t)
    b = b_(x, y); [(b.kotak(p - .5, p + .5, -1.1, -.4, z, z + 1.3, w), b.tabung(p, -.75, [(z + 1.35, .42), (z + 2.1, .44)], 'kulit', 8), b.kotak(p - .45, p + .45, -1.05, -.45, z + 1.9, z + 2.2, 'hitam'), b.kotak(p - .5, p + .5, -1.05, -.45, z - 1, z, 'navy')) for p, z, w in ((-.1, 1, 'merah'), (.1, 4.1, 'putih'), (0, 7.2, 'merah'))]; b.jadi()
def umbul(x, y, w=('merah', 'putih'), t=12): b = b_(x, y); b.tabung(0, 0, [(0, .13), (t, .08)], 'bambu', 6); n = 9; [b.muka([(.08, 0, t - .3 - (i + 1) * 1.05), (.1 + 1.7 * (1 - i / 12) + .2 * math.sin(i), .2, t - .3 - (i + 1) * 1.05), (.1 + 1.7 * (1 - i / 14) + .2 * math.sin(i - 1), .2, t - .3 - i * 1.05), (.08, 0, t - .3 - i * 1.05)], w[(i // max(1, n // len(w))) % len(w)]) for i in range(n)]; b.jadi()
def obor(x, y, t=5): b = b_(x, y); b.tabung(0, 0, [(0, .16), (t, .2)], 'bambu', 8); b.tabung(0, 0, [(t, .36), (t + .7, .42)], 'kayutua', 8); b.tabung(0, 0, [(t + .7, .3), (t + 1.2, .5), (t + 1.9, .28), (t + 2.6, .04)], 'api', 8); b.tabung(0, -.12, [(t + .75, .2), (t + 1.1, .3), (t + 1.8, .04)], 'api2', 8); b.jadi(); LAMPU.append((x, y - 1, t + 2))
def buku(x, y, warna=('merah', 'navy', 'hijau', 'jingga')):
    b = b_(x, y); z = 0
    for i, w in enumerate(warna): o = (.2, -.25, .3, -.1)[i % 4]; b.kotak(-2 + o, 2 + o, -1.3, 1.3, z, z + .9, w); b.kotak(-1.9 + o, 2.02 + o, -1.32, 1.2, z + .14, z + .76, 'kertas'); b.kotak(-2 + o, -1.7 + o, -1.35, 1.3, z, z + .9, w); z += .9
    b.pelat([(-2.2, z + .15), (0, z + .5), (0, z + .8), (-2.2, z + .5)], -1.2, 1, 'kertas'); b.pelat([(2.2, z + .15), (0, z + .5), (0, z + .8), (2.2, z + .5)], -1.2, 1, 'kertas'); b.jadi()
def buket(x, y, warna=('pink', 'putih', 'magenta'), pita='jingga', s=1):
    b = b_(x, y); b.cincin([[(r * math.cos(T * k / 10) * s, r * .6 * math.sin(T * k / 10) * s, z * s) for k in range(10)] for z, r in ((.0, .5), (3, 1.7))], 'kertas'); b.kotak(-.95 * s, .95 * s, -.75 * s, .75 * s, 1.3 * s, 1.75 * s, pita); r = random.Random(8)
    for i in range(11): a = T * i / 11; q = .5 if i % 2 else 1; kuntum(b, 1.55 * q * math.cos(a) * s, (-.9 - q * .2) * s, (3.7 + 1.15 * q * math.sin(a)) * s, .72 * s, warna[i % len(warna)])
    gumpal(b, (0, .2, 3.6 * s), (2 * s, .7 * s, 1.6 * s), 'daun', .4, r); b.jadi()
def taburbunga(x, y, l=7, warna=('merah', 'putih', 'pink')): b = b_(x, y); r = random.Random(6); b.kotak(-l / 2, l / 2, -1.2, 1.2, 0, .5, 'batu'); [bola(b, r.uniform(-l / 2, l / 2), r.uniform(-1, .9), .65, .38, warna[i % 3], 6) for i in range(26)]; b.jadi()
def helm(x, y): b = b_(x, y); b.tabung(0, 0, [(0, 2.3), (.2, 2.3), (.21, 1.8), (1, 1.75), (1.9, 1.2), (2.2, .3)], 'kuning', 14); b.kotak(-.25, .25, -1.8, 1.8, .2, 2.4, 'jingga'); b.jadi()
def roda(x, y, r=2.6, m='abutua'): b = b_(x, y); b.pelat([((r + (.5 if k % 4 < 2 else 0)) * math.cos(T * k / 40), r + .4 + (r + (.5 if k % 4 < 2 else 0)) * math.sin(T * k / 40)) for k in range(40)], -.4, .4, m); b.pelat([(r * .4 * math.cos(T * k / 16), r + .4 + r * .4 * math.sin(T * k / 16)) for k in range(16)], -.5, .5, 'jingga'); b.jadi()
def papantulis(x, y, teks='A B C'): b = b_(x, y); [b.kotak(c - .18, c + .18, -.1, .2, 0, 7, 'kayu') for c in (-3.4, 3.4)]; b.kotak(-4, 4, -.15, .15, 2.2, 7.2, 'kayu'); b.kotak(-3.7, 3.7, -.24, -.14, 2.5, 6.9, 'cemara'); b.kotak(-2, 2, -.6, -.1, 2.1, 2.3, 'kayu'); b.jadi(); tulisan(teks, x, y - .26, 4.2, 1.25, 'huruf', tebal=.04)
def pensil(x, y, m='kuning', t=8): b = b_(x, y); b.tabung(0, 0, [(0, .02), (1.3, .75)], 'krem', 6); b.tabung(0, 0, [(0, .02), (.45, .26)], 'hitam', 6); b.tabung(0, 0, [(1.3, .78), (t, .78)], m, 6); b.tabung(0, 0, [(t, .8), (t + .6, .8)], 'abu', 6); b.tabung(0, 0, [(t + .6, .78), (t + 1.4, .7)], 'pink', 6); b.jadi()
def apel(x, y): b = b_(x, y); b.tabung(0, 0, [(0, .7), (.4, 1.35), (1.4, 1.65), (2.3, 1.2), (2.4, .5)], 'merah', 12); b.kotak(-.1, .1, -.1, .1, 2.3, 3.2, 'batang'); b.pelat([(0, 2.8), (1.2, 3.4), (1.5, 3), (.5, 2.6)], -.1, .1, 'daun'); b.jadi()
def besarhati(x, y, m='magenta', t=5): b = b_(x, y); b.kotak(-.12, .12, -.1, .1, 0, t, 'putih'); hati(b, 0, -.3, t + 1.2, 2.3, m, .6); b.jadi()
def globe(x, y): b = b_(x, y); b.tabung(0, 0, [(0, 1.7), (.3, 1.7), (.31, .3), (1.6, .3)], 'kayutua', 12); bola(b, 0, 0, 4, 2.4, 'langitbiru', 16); r = random.Random(12); [gumpal(b, (2.1 * math.cos(a) * math.cos(c), -2.1 * abs(math.sin(a)) * math.cos(c), 4 + 2.1 * math.sin(c)), (.8, .5, .7), 'daun', .4, r, .1) for a, c in ((.5, .3), (1.5, -.4), (2.4, .5), (1.2, .8))]; b.jadi()
def bibit(x, y): b = b_(x, y); b.tabung(0, 0, [(0, 1), (1.6, 1.3), (1.7, 1.5), (2, 1.5)], 'jingga', 10); b.kotak(-.12, .12, -.12, .12, 2, 4.6, 'daun'); [b.pelat([(0, 4), (s * 1.7, 5.4), (s * 2.2, 4.6), (s * 1, 3.9)], -.12, .12, 'daunmuda') for s in (-1, 1)]; b.jadi()
def layarkode(x, y): b = b_(x, y); b.kotak(-3.6, 3.6, -.2, .3, 1.8, 6.8, 'navy'); b.kotak(-3.3, 3.3, -.3, -.18, 2.1, 6.5, 'layar'); b.kotak(-.5, .5, -.1, .3, .4, 1.8, 'abu'); b.kotak(-1.6, 1.6, -.8, .8, 0, .4, 'abu'); [b.kotak(-3 + p, -3 + p + l, -.38, -.28, 5.9 - i * .62, 6.2 - i * .62, f'kode{w}') for i, (p, l, w) in enumerate(((0, 2, 1), (.6, 3.4, 3), (1.2, 1.8, 2), (1.2, 2.8, 1), (.6, 1.4, 3), (0, 2.8, 2)))]; b.jadi()
def teratai(x, y):
    b = b_(x, y); b.tabung(0, 0, [(0, 2.8), (.25, 2.8)], 'hijau', 14)
    for r, h, n, m, g in ((2.3, 1.5, 9, 'pink', 0), (1.7, 2.3, 8, 'putih', .4), (1, 2.8, 6, 'pink', 0)):
        for k in range(n): a = T * k / n + g; e = .9 * r * math.pi / n; T1 = lambda q, w: (q * math.cos(a) - w * math.sin(a), q * math.sin(a) + w * math.cos(a)); b.muka([(*T1(.3, 0), .3), (*T1(r * .7, -e), .3 + h * .45), (*T1(r, 0), .3 + h), (*T1(r * .7, e), .3 + h * .45)], m)
    bola(b, 0, 0, 1.5, .55, 'lamp_k', 8); b.jadi(); LAMPU.append((x, y - 1, 3))
def awan3(x, y, z): b = b_(x, y); [bola(b, p, 0, z + q, r, 'putih', 12) for p, q, r in ((-2.2, 0, 1.2), (-.6, .7, 1.7), (1.3, .5, 1.5), (2.7, -.1, 1.1))]; b.jadi()
def layang(x, y, z=14, w=('merah', 'kuning')): b = b_(x, y); b.pelat([(0, z + 2.2), (1.7, z + .4), (0, z - 2.4), (-1.7, z + .4)], -.08, .08, w[0]); b.pelat([(0, z + 2.2), (1.7, z + .4), (0, z + .4)], -.14, -.07, w[1]); [b.pelat([(-.3 + (i % 2) * .5, z - 2.8 - i * .8), (.3 + (i % 2) * .5, z - 2.6 - i * .8), (.25 + (i % 2) * .3, z - 3.2 - i * .8)], -.06, .06, w[i % 2]) for i in range(4)]; b.jadi()
def telur(x, y, m='langitbiru', m2='kuning', s=1): b = b_(x, y); b.tabung(0, 0, [(0, .5 * s), (.4 * s, 1.1 * s), (1.2 * s, 1.35 * s), (2.1 * s, 1.05 * s), (2.8 * s, .45 * s), (3 * s, .1 * s)], m, 12); b.tabung(0, 0, [(1 * s, 1.36 * s), (1.45 * s, 1.36 * s)], m2, 12); b.jadi()
def labu(x, y, s=1): b = b_(x, y); b.tabung(0, 0, [(0, 1 * s), (.5 * s, 1.7 * s), (1.4 * s, 1.95 * s), (2.3 * s, 1.5 * s), (2.6 * s, .6 * s)], 'labu', 10); b.kotak(-.2 * s, .2 * s, -.2 * s, .2 * s, 2.5 * s, 3.3 * s, 'daun'); [b.pelat([(c * s - .35 * s, 1.5 * s), (c * s + .35 * s, 1.5 * s), (c * s, 2.1 * s)], -2.1 * s, -1.7 * s, 'api2') for c in (-.7, .7)]; b.pelat([(-1 * s, 1.1 * s), (-.5 * s, .8 * s), (0, 1 * s), (.5 * s, .8 * s), (1 * s, 1.1 * s), (0, .45 * s)], -2.1 * s, -1.7 * s, 'api2'); b.jadi(); LAMPU.append((x, y - 2, 2))
def megafon(x, y): b = b_(x, y); b.tabung(0, 0, [(0, 1.2), (.4, 1), (3.4, .2)], 'navy', 8); b.cincin([[(-1.6 + 4.6 * u, r * math.cos(T * k / 12), 4.4 + u * .9 + r * math.sin(T * k / 12)) for k in range(12)] for u, r in ((0, .5), (.35, .6), (.9, 1.7), (1, 1.75))], 'jingga'); b.cincin([[(3 + e, 1.5 * math.cos(T * k / 12), 5.3 + 1.5 * math.sin(T * k / 12)) for k in range(12)] for e in (0, .06)], 'putih'); b.jadi()
def kue(x, y, tingkat=3):
    b = b_(x, y); z = 0
    b.tabung(0, 0, [(0, 3), (.3, 3)], 'putih', 16); z = .3
    for i in range(tingkat): r = 2.6 - i * .75; b.tabung(0, 0, [(z, r), (z + 1.5, r)], ('langitbiru', 'putih', 'navy')[i % 3], 16); b.tabung(0, 0, [(z + 1.3, r + .1), (z + 1.6, r + .06)], ('putih', 'jingga', 'putih')[i % 3], 16); z += 1.5
    for i in range(3): p = -.6 + i * .6; b.kotak(p - .1, p + .1, -.1, .1, z, z + 1.2, ('merah', 'kuning', 'hijau')[i]); b.tabung(p, 0, [(z + 1.2, .05), (z + 1.45, .2), (z + 1.9, .02)], 'api', 6)
    b.jadi(); LAMPU.append((x, y - 2, 7))
def toga(x, y): b = b_(x, y); b.kotak(-1.8, 1.8, -1.8, 1.8, 0, 1.6, 'putih'); b.tabung(0, 0, [(1.6, 1.4), (3, 1.35)], 'hitam', 12); c = b.di(0, 0, 0, 45); c.kotak(-2.2, 2.2, -2.2, 2.2, 3, 3.3, 'hitam'); b.kotak(2.2, 2.35, -.3, -.15, 1.5, 3.3, 'emas'); b.kotak(2.05, 2.5, -.45, 0, .8, 1.6, 'emas'); b.jadi()
def piala(x, y): b = b_(x, y); b.kotak(-1.5, 1.5, -1.2, 1.2, 0, 1.5, 'navy'); b.tabung(0, 0, [(1.5, .9), (1.8, .8), (2, .3), (3, .3), (3.4, .9), (4.4, 1.6), (5.8, 1.8)], 'emas', 14); [b.pelat([(s * 1.6, 5.4), (s * 2.7, 5.3), (s * 2.6, 4), (s * 1.3, 3.7), (s * 1.4, 4.1), (s * 2.2, 4.3), (s * 2.3, 5), (s * 1.6, 5)], -.15, .15, 'emas') for s in (-1, 1)]; bintang(b, 0, -1.95, 4.8, .7, 'putih', .2); b.jadi()
def spanduk2(x, y, teks, l=13, m='merah', z=5.6, w='huruf', t=1.15): b = b_(x, y); [b.tabung(s * l / 2, 0, [(0, .16), (z + 2.6, .13)], 'bambu', 6) for s in (-1, 1)]; b.kotak(-l / 2, l / 2, -.08, .08, z - .3, z + 2, m); b.jadi(); tulisan(teks, x, y - .1, z + .3, t, w, tebal=.04)
def lilin(x, y, n=5): b = b_(x, y); [(b.tabung(p, q, [(0, .4), (h, .38)], 'kertas', 10), b.tabung(p, q, [(h, .06), (h + .35, .22), (h + .95, .02)], 'api', 6)) for p, q, h in ((-1.8, 0, 1.6), (-.8, -.4, 2.6), (.3, 0, 2), (1.3, -.3, 3), (2.2, .1, 1.5))[:n]]; b.jadi(); LAMPU.append((x, y - 1, 3))
def pilar(x, y, n=5): b = b_(x, y); [(b.tabung(-4 + i * 2, 0, [(0, .8), (.4, .8), (.41, .5), (3 + i % 3, .5), (3.4 + i % 3, .75)], 'putih', 12), b.tabung(-4 + i * 2, 0, [(3.4 + i % 3, .62), (4.4 + i % 3, .62)], ('emas', 'merah', 'hijau', 'putih', 'kuning')[i], 12)) for i in range(n)]; b.jadi()
def bambu(x, y): b = b_(x, y); [(b.muka([(p - .14, 0, 0), (p + .14, 0, 0), (p + k + .14, 0, 7), (p + k - .14, 0, 7)], 'bambu'), b.pelat([(p + k - .14, 7), (p + k + .14, 7), (p + k + .2, 8)], -.05, .05, 'merah')) for p, k in ((-1.6, 1), (-.4, .4), (.6, -.3), (1.7, -1))]; b.jadi()
def not_(x, y): b = b_(x, y); [(bola(b, p, 0, z, .8, w, 8), b.kotak(p + .6, p + .85, -.12, .12, z, z + 4, w), b.pelat([(p + .6, z + 4), (p + 2, z + 3.2), (p + 2, z + 2.4), (p + .6, z + 3.2)], -.12, .12, w)) for p, z, w in ((-2, 1, 'ungu'), (1, 2.2, 'jingga'))]; b.jadi()
def film(x, y): b = b_(x, y); b.kotak(-2.6, 2.6, -.4, .4, 0, 3.4, 'hitam'); [b.pelat([(-2.6 + i * 1.3, 3.5), (-1.95 + i * 1.3, 3.5), (-1.6 + i * 1.3, 4.4), (-2.25 + i * 1.3, 4.4)], -.42, .42, 'putih') for i in range(4)]; b.kotak(-2.7, 2.7, -.38, .38, 3.4, 3.5, 'abu'); [b.kotak(-2, 2, -.46, -.38, z, z + .25, 'putih') for z in (.8, 1.6, 2.4)]; b.jadi()
def kucing(x, y, m='jingga'): b = b_(x, y); b.kotak(-1.4, 1.2, -.7, .7, .7, 2.2, m); [b.kotak(c - .2, c + .2, q - .2, q + .2, 0, .7, m) for c in (-1.1, .9) for q in (-.45, .45)]; b.kotak(.8, 2.3, -.75, .75, 1.7, 3.1, m); [b.pelat([(c - .3, 3.1), (c + .3, 3.1), (c, 3.7)], -.5, .5, m) for c in (1.1, 2)]; [b.kotak(c - .1, c + .1, -.82, -.74, 2.3, 2.6, 'hitam') for c in (1.25, 1.85)]; b.kotak(1.45, 1.65, -.86, -.74, 2.1, 2.25, 'pink'); b.pelat([(-1.4, 1.8), (-2.4, 3.2), (-2.1, 3.4), (-1.2, 2.2)], -.15, .15, m); b.jadi()
def payung(x, y, w=('merah', 'putih')): b = b_(x, y); b.tabung(0, 0, [(0, .12), (6, .1)], 'putih', 6); n = 10; [b.muka([(3.6 * math.cos(T * k / n), 3.6 * math.sin(T * k / n), 5), (3.6 * math.cos(T * (k + 1) / n), 3.6 * math.sin(T * (k + 1) / n), 5), (0, 0, 7)], w[k % 2]) for k in range(n)]; b.jadi()
def bolapantai(x, y, r=1.3):
    b = b_(x, y); w = ('merah', 'putih', 'langitbiru', 'putih', 'kuning', 'putih'); P = lambda i, k: (r * math.sin(math.pi * i / 8) * math.cos(T * k / 12), r * math.sin(math.pi * i / 8) * math.sin(T * k / 12), r - r * math.cos(math.pi * i / 8))
    Q = lambda p: (p[0] * .82 + (p[2] - r) * .57, p[1], r - p[0] * .57 + (p[2] - r) * .82)
    [b.muka([Q(P(i, k)), Q(P(i, k + 1)), Q(P(i + 1, k + 1)), Q(P(i + 1, k))], w[k // 2]) for k in range(12) for i in range(8)]; b.jadi()
def penjor(x, y, k=1):
    b = b_(x, y); P = [(0, 0), (0, 6), (.2, 10), (1, 13), (2.4, 14.6), (3.8, 14.4), (4.6, 13)]
    for (p, z), (q, w) in zip(P, P[1:]): b.muka([(k * p - .16, 0, z), (k * p + .16, 0, z), (k * q + .13, 0, w), (k * q - .13, 0, w)], 'bambu')
    for i in range(9): z = 2 + i * 1.25; b.pelat([(-.1, z), (-1.1, z - .7), (-.9, z - 1.1), (-.1, z - .5)], -.05, .05, ('daunmuda', 'kuning')[i % 2]); b.pelat([(.1, z), (1.1, z - .7), (.9, z - 1.1), (.1, z - .5)], -.05, .05, ('kuning', 'daunmuda')[i % 2])
    b.muka([(k * 4.6 - .04, 0, 9), (k * 4.6 + .04, 0, 9), (k * 4.6 + .04, 0, 13), (k * 4.6 - .04, 0, 13)], 'kuning'); b.pelat([(k * 4.6, 10.6), (k * 4.6 + .8, 9.4), (k * 4.6, 7.4), (k * 4.6 - .8, 9.4)], -.08, .08, 'kuning'); b.kotak(-.9, .9, -.7, .7, 2.6, 4, 'emas'); b.limas(-1.1, 1.1, -.9, .9, 4, [(0, 0), (.8, 1.2)], 'merah'); b.jadi()
