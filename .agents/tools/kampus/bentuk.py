# Diorama kampus: gedung, pohon, dan taman dibangun dari kotak sederhana, satuan meter.
# Sumbu: x ke kanan, y menjauhi kamera, z ke atas. Muka gedung berada di y = 0 menghadap kamera.
import math, random
import bpy
from mathutils import Matrix, Vector

SEMUA = {}


def bahan(nama, siang, malam=None, petak=0, ragam=.1, nyala=None, rata=False):
    """Daftarkan bahan. petak = ukuran ubin warna acak (m); nyala = warna jendela malam; rata = tanpa bayangan."""
    SEMUA[nama] = dict(siang=siang, malam=malam, petak=petak, ragam=ragam, nyala=nyala, rata=rata)


bahan('putih', '#EDF1F4'); bahan('abu', '#A9B4C2'); bahan('abutua', '#7F8B9C'); bahan('batu', '#474F5C', petak=.62, ragam=.2); bahan('hitam', '#222833')
bahan('atap', '#4E9A62', petak=.9, ragam=.13); bahan('ataptua', '#2F7A4B', petak=.9, ragam=.13); bahan('toska', '#1F9A83', petak=.7, ragam=.14); bahan('krem', '#F1E1B4'); bahan('kremtua', '#D9BD7E'); bahan('kubah', '#F6EBC8')
bahan('kaca', '#5E88A8', '#1C335C', petak=1.6, ragam=.16, nyala='#FFD27A'); bahan('kacagelap', '#2D4560', '#16284A', petak=1.6, ragam=.1, nyala='#FFC25E'); bahan('bingkai', '#FAFCFD')
bahan('daun', '#4C9E45', petak=.8, ragam=.24); bahan('dauntua', '#2F7D43', petak=.8, ragam=.24); bahan('daunmuda', '#86BF4B', petak=.6, ragam=.2); bahan('rumput', '#7CBF57', petak=1.1, ragam=.1); bahan('semak', '#C9853A', petak=.4, ragam=.22); bahan('batang', '#7A5A42'); bahan('palem', '#A7A092', petak=.5, ragam=.1)
bahan('jalan', '#8992A0', petak=2.2, ragam=.04); bahan('ubin', '#D8DCE1', petak=1.2, ragam=.05); bahan('ubinjingga', '#E3A27F', petak=1.2, ragam=.07); bahan('tepi', '#F2F4F6'); bahan('jingga', '#E75B1D'); bahan('biru', '#81BFE8'); bahan('navy', '#1B3566'); bahan('merah', '#D3392F'); bahan('kuning', '#F5BE3C')
bahan('bunga', '#F4F0FA'); bahan('air', '#3FA7C4', '#1E5C8C', petak=.8, ragam=.12); bahan('lampu', '#FFF3CF', '#FFE3A0', nyala='#FFE3A0', rata=True); bahan('kacamasjid', '#3A5570', '#FFC66B', nyala='#FFC66B', rata=False); bahan('hurufj', '#E75B1D', '#FF8A4A', nyala='#FF7A33', rata=True); bahan('huruf', '#FAFCFD', '#FFF1D0', nyala='#FFE9B8', rata=True); bahan('awan', '#FFFFFF', '#33508A', rata=True); bahan('gunung1', '#8FB3CF', '#22396B', rata=True); bahan('gunung2', '#A9C8DF', '#2C4680', rata=True); bahan('gunung3', '#6FA08F', '#1B3157', rata=True)
bahan('kardus', '#C99A5B', petak=.5, ragam=.06); bahan('kayu', '#B98253', petak=.6, ragam=.1); bahan('dinding', '#DCE6EF', '#2A447A'); bahan('layar', '#12264D', '#12264D', rata=True); bahan('kode1', '#81BFE8', rata=True); bahan('kode2', '#E75B1D', rata=True); bahan('kode3', '#F1F6FA', rata=True); bahan('langit', '#BFE0F4', '#16294F', rata=True)


class Bangun:
    """Pengumpul bidang. M dapat digeser atau diputar supaya satu muka gedung dipakai untuk empat sisi."""
    def __init__(s, nama): s.nama, s.v, s.f, s.m, s.M = nama, [], [], [], Matrix()

    def di(s, x=0, y=0, z=0, putar=0): b = Bangun.__new__(Bangun); b.__dict__ = dict(s.__dict__); b.M = s.M @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(putar), 4, 'Z'); return b

    def muka(s, titik, m): n = len(s.v); s.v.extend(tuple(s.M @ Vector(t)) for t in titik); s.f.append(tuple(range(n, n + len(titik)))); s.m.append(m)

    def kotak(s, x0, x1, y0, y1, z0, z1, m):
        a, b, c, d = (x0, y0), (x1, y0), (x1, y1), (x0, y1)
        for p, q in ((a, b), (b, c), (c, d), (d, a)): s.muka([(*p, z0), (*q, z0), (*q, z1), (*p, z1)], m)
        s.muka([(*p, z1) for p in (a, b, c, d)], m); s.muka([(*p, z0) for p in (d, c, b, a)], m)

    def pelat(s, titik, y0, y1, m):
        """Bentuk datar (x, z) yang ditebalkan sepanjang y."""
        s.muka([(x, y0, z) for x, z in titik], m); s.muka([(x, y1, z) for x, z in reversed(titik)], m)
        for (a, b), (c, d) in zip(titik, titik[1:] + titik[:1]): s.muka([(a, y0, b), (a, y1, b), (c, y1, d), (c, y0, d)], m)

    def cincin(s, daftar, m, tutup=True):
        """Lapisan bertumpuk; tiap lapisan daftar titik (x, y, z) dengan jumlah sama."""
        for a, b in zip(daftar, daftar[1:]):
            for i in range(len(a)): j = (i + 1) % len(a); s.muka([a[i], a[j], b[j], b[i]], m)
        if tutup: s.muka(daftar[-1], m); s.muka(daftar[0][::-1], m)

    def limas(s, x0, x1, y0, y1, z, profil, m):
        s.cincin([[(min(x0 + t, (x0 + x1) / 2), min(y0 + t, (y0 + y1) / 2), z + h), (max(x1 - t, (x0 + x1) / 2), min(y0 + t, (y0 + y1) / 2), z + h), (max(x1 - t, (x0 + x1) / 2), max(y1 - t, (y0 + y1) / 2), z + h), (min(x0 + t, (x0 + x1) / 2), max(y1 - t, (y0 + y1) / 2), z + h)] for t, h in profil], m)

    def tabung(s, x, y, lapis, m, n=12, geser=0): s.cincin([[(x + r * math.cos(math.tau * (i + geser) / n), y + r * math.sin(math.tau * (i + geser) / n), z) for i in range(n)] for z, r in lapis], m)

    def lengkung(s, x0, x1, y0, y1, z0, z1, lebar, kaki, m, n=9):
        """Dinding dengan satu bukaan lengkung di tengah."""
        c, r = (x0 + x1) / 2, lebar / 2; b = [(c + r * math.cos(math.pi * i / n), kaki + r * math.sin(math.pi * i / n)) for i in range(n + 1)]
        s.pelat([(x0, z0), (x0, z1), (x1, z1), (x1, z0), (c + r, z0), *b, (c - r, z0)], y0, y1, m)

    def jendela(s, x, z0, z1, l, kolom, baris, y=0, m='kaca', t=.12, tebal=.09):
        s.kotak(x - l / 2, x + l / 2, y - t * .4, y + .05, z0, z1, m)
        for i in range(kolom + 1): a = x - l / 2 + l * i / kolom; s.kotak(a - tebal / 2, a + tebal / 2, y - t, y, z0, z1, 'bingkai')
        for i in range(baris + 1): a = z0 + (z1 - z0) * i / baris; s.kotak(x - l / 2, x + l / 2, y - t, y, a - tebal / 2, a + tebal / 2, 'bingkai')

    def jadi(s):
        me = bpy.data.meshes.new(s.nama); me.from_pydata(s.v, [], s.f); nama = sorted(set(s.m)); [me.materials.append(bpy.data.materials[n]) for n in nama]; k = {n: i for i, n in enumerate(nama)}
        me.polygons.foreach_set('material_index', [k[n] for n in s.m]); me.validate(); o = bpy.data.objects.new(s.nama, me); bpy.context.scene.collection.objects.link(o); return o


def tulisan(t, x, y, z, tinggi, m, M=Matrix(), tebal=.06, rapat=1, huruf='arialbd.ttf', tegak=True):
    c = bpy.data.curves.new(t, 'FONT'); c.body, c.size, c.align_x, c.extrude, c.space_character = t, tinggi * 1.39, 'CENTER', tebal, rapat
    try: c.font = bpy.data.fonts.load('C:/Windows/Fonts/' + huruf, check_existing=True)
    except Exception: pass
    o = bpy.data.objects.new(t, c); o.matrix_world = M @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(90 if tegak else 0), 4, 'X'); c.materials.append(bpy.data.materials[m]); bpy.context.scene.collection.objects.link(o); return o


# ---------- Gedung ----------
def rektorat(x, y, putar=0):
    """Gedung Rektorat: sudut batu gelap, kolom putih, pita jendela atas, teritis lebar, atap limas hijau."""
    b = Bangun('rektorat').di(x, y, 0, putar); W, D = 36, 26
    b.kotak(-W / 2, W / 2, 0, D, 0, 17, 'abu')
    def sisi(b, w):
        b.kotak(-w / 2, w / 2, -.35, 0, 0, 1.6, 'batu')
        for s in (-1, 1):
            c = s * (w / 2 - 3.2); b.kotak(c - 3.2, c + 3.2, -.9, .4, 0, 15, 'batu'); b.kotak(c - 1.55, c + 1.55, -1.05, 0, 1.9, 12.2, 'putih'); b.jendela(c, 2.2, 6.4, 2.5, 4, 5, -1.05); b.jendela(c, 7.2, 11.9, 2.5, 4, 6, -1.05)
            for k in (-.62, .62): b.kotak(c + k - .3, c + k + .3, -1, 0, 12.9, 14.3, 'bingkai'); b.kotak(c + k - .18, c + k + .18, -1.06, 0, 13.05, 14.15, 'kaca')
        t = w - 12.8; n = max(2, round(t / 3)); e = t / n
        for i in range(n):
            c = -t / 2 + e * (i + .5); b.jendela(c, 1.9, 6.2, e - 1.1, 3, 5, 0); b.jendela(c, 6.9, 11.8, e - 1.1, 3, 6, 0); b.kotak(c - e / 2 + .35, c + e / 2 - .35, -.25, 0, 6.2, 6.9, 'putih')
        for i in range(n + 1): c = -t / 2 + e * i; b.kotak(c - .32, c + .32, -1, 0, 1.6, 12.4, 'putih')
        b.kotak(-t / 2, t / 2, -1.5, 0, 12.4, 15.2, 'putih')
        for i in range(n * 3): c = -t / 2 + e / 3 * (i + .5); b.kotak(c - .2, c + .2, -1.56, 0, 13.1, 14.6, 'kaca')
        b.kotak(-w / 2, w / 2, -.5, 0, 15, 17, 'putih')
    sisi(b, W); sisi(b.di(W / 2, D / 2, 0, 90), D); sisi(b.di(-W / 2, D / 2, 0, -90), D)
    b.kotak(-W / 2 - 1.5, W / 2 + 1.5, -1.5, D + 1.5, 16.6, 17.1, 'abu'); b.kotak(-W / 2 - 2.6, W / 2 + 2.6, -2.6, D + 2.6, 17.1, 17.7, 'putih')
    b.limas(-W / 2 - 2.6, W / 2 + 2.6, -2.6, D + 2.6, 17.7, [(0, 0), (4.6, 1.5), (9, 4.3), (12.5, 8.2), (15.2, 12.4)], 'atap'); b.kotak(-3, 3, D / 2 - .3, D / 2 + .3, 29.9, 30.5, 'ataptua'); b.tabung(0, D / 2, [(30.4, .3), (31.4, .45), (31.9, .2), (33, .05)], 'putih', 8)
    # Kanopi masuk berlengkung
    for k in (-4.6, 4.6): b.kotak(k - .7, k + .7, -9, -7.6, 0, 4.4, 'putih')
    b.lengkung(-6, 6, -9.2, -8.7, 0, 5.4, 8.4, .6, 'putih', 14); b.kotak(-6.6, 6.6, -9.8, -.9, 5.2, 5.8, 'putih'); b.limas(-6.8, 6.8, -10, -.9, 5.8, [(0, 0), (2, .7), (4.4, 2)], 'atap'); b.kotak(-6, 6, -9, 0, 0, .3, 'ubin')
    b.jadi(); tulisan('GEDUNG REKTORAT', 0, -9.3, 5.32, .36, 'hitam', b.M, .03)


def saintek(x, y, putar=0):
    """Fakultas Sains dan Teknologi, Gedung Bacharuddin Jusuf Habibie."""
    b = Bangun('saintek').di(x, y, 0, putar); W, D, H = 50, 22, 17.6
    b.kotak(-W / 2, W / 2, 0, D, 0, H, 'putih'); b.kotak(-W / 2 - .1, W / 2 + .1, -.3, D, 0, 1, 'abutua')
    def pilar(b, c, l=1.5, atas=11.6):
        b.kotak(c - l / 2, c + l / 2, -.7, 0, 0, atas, 'abu'); b.kotak(c - l / 2 - .3, c + l / 2 + .3, -.95, 0, atas, atas + .45, 'putih'); b.kotak(c - l / 2 - .1, c + l / 2 + .1, -.85, 0, atas - 1.75, atas, 'abutua'); b.kotak(c - .5, c + .5, -.92, 0, atas - 1.4, atas - .4, 'putih'); b.kotak(c - l / 2 + .2, c + l / 2 - .2, -.35, 0, atas + .4, H - .8, 'abu')
    def sayap(b, a, z, n):
        e = (z - a) / n
        for i in range(n):
            c = a + e * (i + .5); b.jendela(c, 1.7, 3.9, 2.1, 4, 2, -.02); b.jendela(c, 5.6, 8.2, 2.3, 4, 3, -.02)
            q = [(c + 1.6 * math.cos(math.pi * k / 8), 8.4 + .95 * math.sin(math.pi * k / 8)) for k in range(9)]; b.pelat(q, -.5, 0, 'abu')
            b.jendela(c, 10.5, 12.5, 2.3, 4, 2, -.02); b.jendela(c, 13.7, 15.6, 2.3, 4, 2, -.02); b.kotak(a, z, -.25, 0, 4.6, 5, 'abu')
        for i in range(n + 1): pilar(b, a + e * i)
    sayap(b, -W / 2 + .9, -7.6, 4); sayap(b, 7.6, W / 2 - .9, 4); s = b.di(W / 2, D / 2, 0, 90); sayap(s, -D / 2 + .9, D / 2 - .9, 5); s = b.di(-W / 2, D / 2, 0, -90); sayap(s, -D / 2 + .9, D / 2 - .9, 5)
    # Badan tengah: dua jalur jendela tegak di antara tiga pilaster
    b.kotak(-6.8, 6.8, -1, 0, 0, H, 'putih')
    for c in (-5.6, 0, 5.6): b.kotak(c - 1.05, c + 1.05, -1.6, 0, 5, 16.4, 'abu'); b.kotak(c - 1.25, c + 1.25, -1.75, 0, 16.4, 16.9, 'putih')
    for c in (-2.8, 2.8):
        b.jendela(c, 6.6, 15.4, 2.9, 3, 11, -1.02)
        for z in (9, 12.2): b.kotak(c - 1.45, c + 1.45, -1.2, 0, z, z + .8, 'abutua')
        b.pelat([(c + 1.75 * math.cos(math.pi * k / 8), 15.5 + .8 * math.sin(math.pi * k / 8)) for k in range(9)], -1.4, 0, 'putih')
    # Portal batu gelap dua lengkung
    for c in (-3.05, 3.05): b.lengkung(c - 3.05, c + 3.05, -4.6, -4, 0, 4.7, 3.7, 2.35, 'putih', 12)
    for k in (-1, 1): b.kotak(k * 6.1 - 1, k * 6.1 + 1, -5, -.9, 0, 5.1, 'batu'); b.kotak(k * 6.1 - 1.2, k * 6.1 + 1.2, -5.2, -.9, 0, .8, 'putih')
    b.kotak(-1.15, 1.15, -4.9, -3.6, 0, 4.7, 'abu'); b.kotak(-7.1, 7.1, -5.05, -.9, 4.25, 5.55, 'batu'); b.kotak(-7.7, 7.7, -5.6, -.9, 5.55, 6.4, 'hitam'); b.kotak(-6, 6, -4, -1, 0, .3, 'ubinjingga')
    for c in (-3.05, 3.05): b.jendela(c, .3, 3.5, 2.8, 4, 2, -1.05, 'kacagelap')
    b.kotak(-6.2, 6.2, -6.4, -5, 0, .18, 'ubin')
    b.kotak(-W / 2 - .4, W / 2 + .4, -.9, D + .4, H - .8, H, 'abu'); b.kotak(-W / 2 - 1.4, W / 2 + 1.4, -2.2, D + 1.4, H, H + .4, 'abu'); b.kotak(-W / 2 - 2.6, W / 2 + 2.6, -3.4, D + 2.6, H + .4, H + 1, 'putih'); b.limas(-W / 2 - 2.6, W / 2 + 2.6, -3.4, D + 2.6, H + 1, [(0, 0), (5, 1.5), (9.5, 3.9), (14, 8)], 'atap')
    b.jadi(); tulisan('FACULTY OF SCIENCE AND TECHNOLOGY', 0, -5.66, 5.8, .42, 'huruf', b.M, .03, 1.12); tulisan('GEDUNG', 0, -5.1, 5.13, .24, 'huruf', b.M, .03, 1.1); tulisan('BACHARUDDIN JUSUF HABIBIE', 0, -5.1, 4.55, .42, 'huruf', b.M, .03, 1.12)


def menara(x, y):
    b = Bangun('menara').di(x, y); q = math.pi / 8
    b.tabung(0, 0, [(0, 6), (.8, 6)], 'ubin', 8, .5); b.tabung(0, 0, [(.8, 4.4), (2, 4.4), (4, 3.2)], 'putih', 8, .5); b.tabung(0, 0, [(4, 2.6), (34, 1.75)], 'abu', 8, .5)
    for i in range(8):
        a = math.tau * i / 8; c = b.di(0, 0, 0, math.degrees(a)); c.muka([(-.35, -2.55, 4), (.35, -2.55, 4), (.3, -1.72, 34), (-.3, -1.72, 34)], 'putih')
        for z in range(8, 33, 6): r = 2.42 - (z - 4) / 30 * .78; c.kotak(-.16, .16, -r - .14, -r + .3, z, z + 1.6, 'kacagelap')
    b.tabung(0, 0, [(34, 1.75), (35.2, 3.3), (36, 3.3)], 'putih', 8, .5); b.tabung(0, 0, [(36, 3.45), (36.9, 3.45)], 'abu', 8, .5); b.tabung(0, 0, [(36.9, 1.5), (40.6, 1.4)], 'kaca', 8, .5)
    for i in range(8): a = math.tau * (i + .5) / 8; b.tabung(1.65 * math.cos(a), 1.65 * math.sin(a), [(36.9, .22), (40.6, .22)], 'putih', 6)
    b.tabung(0, 0, [(40.6, 2.3), (41.1, 2.3)], 'putih', 8, .5); b.tabung(0, 0, [(41.1, 1.5), (42.4, 1.4), (43.3, .8), (43.7, .1)], 'abutua', 8, .5); b.tabung(0, 0, [(43.7, .08), (45.6, .04)], 'putih', 6); b.jadi()


def masjid(x, y, putar=0):
    """Masjid At-Tarbiyah: krem, kubah beralur, deret lengkung dua lantai, menara sudut beratap hijau."""
    b = Bangun('masjid').di(x, y, 0, putar); W, D = 44, 24
    b.kotak(-W / 2, W / 2, 2.4, D, 0, 9.4, 'krem'); b.kotak(-W / 2 + .3, W / 2 - .3, 2.2, 2.5, .6, 8.6, 'kacamasjid'); b.kotak(-W / 2 - .5, W / 2 + .5, -1, D + .5, 9.2, 10, 'kremtua'); b.kotak(-W / 2 - .8, W / 2 + .8, -1.3, D + .8, 10, 10.4, 'krem'); b.kotak(-W / 2, W / 2, -.6, 2.4, 0, .5, 'ubin'); b.kotak(-W / 2, W / 2, -.3, 2.4, 4.3, 4.9, 'kremtua')
    def deret(a, z, n):
        e = (z - a) / n
        for i in range(n): c = a + e * (i + .5); b.lengkung(c - e / 2, c + e / 2, -.3, .1, 4.9, 9.2, e - .55, 6.6, 'krem', 10)
        for i in range(n + 1): c = a + e * i; b.tabung(c, -.1, [(.5, .24), (4.3, .24)], 'kremtua', 8); b.tabung(c, -.15, [(4.9, .26), (6.4, .26), (6.7, .42)], 'kremtua', 8)
    deret(-W / 2 + 4.4, -4.2, 5); deret(4.2, W / 2 - 4.4, 5)
    def cawi(c, l, t, y0=-1.6):
        b.lengkung(c - l / 2, c + l / 2, y0, y0 + .6, 0, t, l - 1.9, t * .42, 'krem', 12)
        for k in (-1, 1): b.kotak(c + k * l / 2 - (.6 if k > 0 else 0), c + k * l / 2 + (0 if k > 0 else .6), y0, 4.6, 0, t, 'krem')
        b.kotak(c - l / 2, c + l / 2, y0 + .3, 4.6, t - 2.2, t, 'krem'); b.kotak(c - l / 2 - .4, c + l / 2 + .4, y0 - .4, 5, t, t + .5, 'kremtua'); b.limas(c - l / 2 - 1.1, c + l / 2 + 1.1, y0 - 1.1, 5.7, t + .5, [(0, 0), (1.5, .9)], 'toska'); b.kotak(c - l / 2 + .5, c + l / 2 - .5, y0 + .5, 4.1, t + 1.3, t + 2.1, 'krem'); b.limas(c - l / 2 - .2, c + l / 2 + .2, y0 - .2, 4.8, t + 2.1, [(0, 0), (1.6, 1.5), (3.6, 4)], 'toska'); b.tabung(c, (y0 + 4.6) / 2, [(t + 5.6, .18), (t + 6.6, .05)], 'putih', 6)
    cawi(0, 7.4, 11.6, -2.6); cawi(-W / 2 + 2, 5.2, 10.4); cawi(W / 2 - 2, 5.2, 10.4); b.kotak(-3, 3, -5.4, -2.4, 0, .25, 'ubin'); b.kotak(-3, 3, -4.6, -2.4, .25, .5, 'ubin')
    cy = 13; b.tabung(0, cy, [(10.4, 7.6), (12.2, 7.6)], 'krem', 24); b.tabung(0, cy, [(12.2, 6.6), (14.8, 6.6)], 'krem', 24)
    for i in range(24): a = math.tau * (i + .5) / 24; b.tabung(6.65 * math.cos(a), cy + 6.65 * math.sin(a), [(12.7, .42), (14.3, .42)], 'kacamasjid', 6)
    b.tabung(0, cy, [(14.8, 7.1), (15.3, 7.1)], 'kremtua', 24); n = 40; r = 6.5
    b.cincin([[((r * math.cos(t) * (1 if i % 2 else .955)) * math.cos(math.tau * i / n), cy + (r * math.cos(t) * (1 if i % 2 else .955)) * math.sin(math.tau * i / n), 15.3 + r * 1.02 * math.sin(t)) for i in range(n)] for t in [k * math.pi / 2 / 11 for k in range(11)]], 'kubah')
    b.tabung(0, cy, [(21.6, 1.3), (22, 1.3), (22.1, .95), (24.2, .95), (24.4, 1.25), (24.8, 1.1), (25.8, .5), (27.6, .06)], 'kubah', 12); b.jadi()


def gerbang(x, y):
    """Pos gerbang beratap hijau dan huruf UIN di atas undakan."""
    b = Bangun('gerbang').di(x, y)
    b.lengkung(-2.6, 2.6, -2.6, -2.1, 0, 5.4, 3, 2.4, 'putih', 12); b.kotak(-2.6, -2.1, -2.6, 2.6, 0, 5.4, 'putih'); b.kotak(2.1, 2.6, -2.6, 2.6, 0, 5.4, 'batu'); b.kotak(-2.6, 2.6, 2.1, 2.6, 0, 5.4, 'putih'); b.kotak(-3, 3, -3, 3, 5.4, 5.9, 'putih')
    b.limas(-4.3, 4.3, -4.3, 4.3, 5.9, [(0, 0), (1.5, .8), (2.2, 1.3)], 'atap'); b.kotak(-1.9, 1.9, -1.9, 1.9, 7.1, 8, 'putih'); b.limas(-2.6, 2.6, -2.6, 2.6, 8, [(0, 0), (1.2, 1.2), (2.4, 3.6)], 'atap'); b.tabung(0, 0, [(11.4, .25), (12, .38), (12.4, .12), (13.2, .04)], 'putih', 8); b.jadi()


def papan_uin(x, y):
    b = Bangun('papan').di(x, y)
    for i in range(3): b.kotak(-8.5 + i * .5, 8.5 - i * .5, -2.4 + i * .8, 3, i * .42, (i + 1) * .42, 'ubin' if i % 2 else 'putih')
    b.kotak(-7.4, 7.4, .9, 1.5, 1.26, 2.6, 'navy'); b.jadi(); tulisan('UIN', 0, .7, 2.6, 4.2, 'huruf', b.M, .3, .95); tulisan('MAULANA MALIK IBRAHIM MALANG', 0, .82, 1.62, .72, 'huruf', b.M, .06)


# ---------- Alam dan taman ----------
def gumpal(b, pusat, jari, m, u=.8, acak=None, bolong=.12):
    """Tajuk pohon dari kubus."""
    acak = acak or random; isi = set(); n = [int(math.ceil(r / u)) + 1 for r in jari]
    for i in range(-n[0], n[0] + 1):
        for j in range(-n[1], n[1] + 1):
            for k in range(-n[2], n[2] + 1):
                d = (i * u / jari[0]) ** 2 + (j * u / jari[1]) ** 2 + (k * u / jari[2]) ** 2
                if d < 1 and not (d > .62 and acak.random() < bolong * 2): isi.add((i, j, k))
    X, Y, Z = pusat; h = u / 2
    for i, j, k in isi:
        x, y, z = X + i * u, Y + j * u, Z + k * u
        for (dx, dy, dz), t in (((1, 0, 0), ((h, -h, -h), (h, h, -h), (h, h, h), (h, -h, h))), ((-1, 0, 0), ((-h, h, -h), (-h, -h, -h), (-h, -h, h), (-h, h, h))), ((0, -1, 0), ((-h, -h, -h), (h, -h, -h), (h, -h, h), (-h, -h, h))), ((0, 0, 1), ((-h, -h, h), (h, -h, h), (h, h, h), (-h, h, h))), ((0, 0, -1), ((-h, h, -h), (h, h, -h), (h, -h, -h), (-h, -h, -h))), ((0, 1, 0), ((h, h, -h), (-h, h, -h), (-h, h, h), (h, h, h)))):
            if (i + dx, j + dy, k + dz) not in isi: b.muka([(x + p, y + q, z + r) for p, q, r in t], m)


def pohon(x, y, t=8, m='daun', benih=1, lebar=1):
    a = random.Random(benih); b = Bangun('pohon').di(x, y); b.kotak(-.3, .3, -.3, .3, 0, t * .6, 'batang'); r = t * .34 * lebar
    gumpal(b, (0, 0, t * .7), (r, r, t * .27), m, .8, a)
    for i in range(3): s = math.tau * (i / 3 + a.random() * .2); gumpal(b, (math.cos(s) * r * .75, math.sin(s) * r * .75, t * (.56 + a.random() * .2)), (r * .62, r * .62, t * .17), m, .8, a)
    b.jadi()


def palem(x, y, t=11, benih=1):
    a = random.Random(benih); b = Bangun('palem').di(x, y); b.tabung(0, 0, [(0, .42), (t * .3, .3), (t * .85, .26)], 'palem', 8); b.tabung(0, 0, [(t * .85, .3), (t, .16)], 'daunmuda', 8)
    for i in range(11):
        c = b.di(0, 0, t - .1, 360 / 11 * i + a.random() * 12); naik = .55 + a.random() * .75; p = [(0, 0), (1.2, naik), (2.5, naik * 1.05), (3.6, naik * .3), (4.3, naik * .3 - 1.3)]
        for (u, v), (w, z), l0, l1 in zip(p, p[1:], (.16, .55, .6, .42), (.55, .6, .42, .06)):
            m = 'daun' if i % 2 else 'dauntua'; c.muka([(u, -l0, v - .14), (w, -l1, z - .14), (w, 0, z), (u, 0, v)], m); c.muka([(u, 0, v), (w, 0, z), (w, l1, z - .14), (u, l0, v - .14)], m)
    b.jadi()


def semak(x, y, r=.9, m='daun', benih=1): b = Bangun('semak').di(x, y); b.kotak(-.1, .1, -.1, .1, 0, r, 'batang'); gumpal(b, (0, 0, r * 1.45), (r, r, r), m, .34, random.Random(benih), .06); b.jadi()


def petak(x0, x1, y0, y1, benih=1, bunga=True):
    """Bak tanaman dengan daun dan bunga."""
    a = random.Random(benih); b = Bangun('petak'); b.kotak(x0, x1, y0, y1, 0, .55, 'putih'); b.kotak(x0 + .2, x1 - .2, y0 + .2, y1 - .2, .5, .62, 'dauntua')
    for _ in range(int((x1 - x0) * (y1 - y0) * 4.2)):
        x, y, h = a.uniform(x0 + .3, x1 - .3), a.uniform(y0 + .3, y1 - .3), a.uniform(.25, .75); b.kotak(x - .13, x + .13, y - .13, y + .13, .6, .6 + h, a.choice(['daun', 'daunmuda', 'dauntua']))
        if bunga and a.random() < .4: b.kotak(x - .12, x + .12, y - .12, y + .12, .6 + h, .78 + h, a.choice(['bunga', 'bunga', 'kuning', 'jingga']))
    b.jadi()


LAMPU = []
def lampu(x, y, t=4.2): b = Bangun('lampu').di(x, y); b.kotak(-.22, .22, -.22, .22, 0, .4, 'navy'); b.kotak(-.08, .08, -.08, .08, .4, t, 'navy'); b.kotak(-.34, .34, -.34, .34, t, t + .1, 'navy'); b.kotak(-.26, .26, -.26, .26, t + .1, t + .75, 'lampu'); b.kotak(-.4, .4, -.4, .4, t + .75, t + .9, 'navy'); b.jadi(); LAMPU.append((x, y, t + .4))
def bangku(x, y, m='jingga', l=2.4): b = Bangun('bangku').di(x, y); b.kotak(-l / 2, l / 2, -.4, .4, .45, .68, m); [b.kotak(k - .15, k + .15, -.3, .3, 0, .45, 'navy') for k in (-l / 2 + .4, l / 2 - .4)]; b.jadi()


def gunung(y=420, geser=0):
    b = Bangun('gunung')
    for m, d, z, titik in (('gunung2', 60, 0, [(-420, 0), (-330, 42), (-262, 60), (-215, 104), (-190, 112), (-160, 92), (-95, 54), (-30, 44), (40, 70), (92, 122), (112, 128), (138, 108), (200, 62), (290, 40), (420, 0)]), ('gunung1', 0, 0, [(-420, 0), (-350, 24), (-250, 40), (-150, 30), (-60, 52), (-10, 62), (30, 54), (110, 34), (190, 50), (260, 66), (300, 58), (420, 0)]), ('gunung3', -60, 0, [(-420, 0), (-300, 16), (-180, 24), (-60, 15), (60, 22), (200, 17), (320, 25), (420, 0)])): b.pelat([(x + geser, t) for x, t in titik], y + d, y + d + 2, m)
    b.jadi()


def awan(daftar, y=380):
    b = Bangun('awan')
    for x, z, s in daftar:
        for a, l, k, t in ((-9, 20, 0, 4.4), (-4, 15, 4, 4.4), (4, 26, -3.6, 3.8)): b.kotak(x + a * s, x + (a + l) * s, y, y + 4, z + k * s, z + (k + t) * s, 'awan')
    b.jadi()
