# Elemen kecil kampus berlatar transparan, siang dan malam.
# blender -b --factory-startup -P elemen.py -- <folder keluar> [skala] [nama ...]
import math, os, random, sys
import bpy
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bentuk as B, dapur
from bentuk import *
from kanal import studio, pojok_foto

for n, w in dict(ungu='#8E3AA0', cyan='#1FA9BD', langitbiru='#1599F3').items(): bahan(n, w)
a = sys.argv[sys.argv.index('--') + 1:]; KE = a[0]; SKALA = float(a[1]) if len(a) > 1 else 2; HANYA = a[2:]


def alas(x0, x1, y0, y1, m='rumput'):
    """Sepotong tanah: rumput di atas, tepi beton."""
    b = Bangun('alas'); b.kotak(x0 - .5, x1 + .5, y0 - .5, y1 + .5, -1.4, -.12, 'ubin'); b.kotak(x0, x1, y0, y1, -.12, 0, m); b.jadi()
def setapak(x0, x1, y0, y1, m='ubin'): b = Bangun('setapak'); b.kotak(x0, x1, y0, y1, -.1, .05, m); b.jadi()


def e_saintek():
    alas(-33, 33, -13, 25); setapak(-5, 5, -13, 0, 'ubinjingga'); saintek(0, 0)
    for i, x in enumerate((-24, -13, 13, 24)): palem(x, -8, 9 + i % 2, i)
    for x0, x1 in ((-30, -8), (8, 30)): petak(x0, x1, -6.6, -5, int(x0) + 60)
    for x in (-7, 7): lampu(x, -11.5)
    [semak(x, -11, .8, 'semak', int(x) + 40) for x in (-19, -11, 11, 19)]
def e_rektorat():
    alas(-34, 24, -14, 30); setapak(-7, 7, -14, 0, 'jalan'); rektorat(0, 0); menara(-27, 18)
    for i, x in enumerate((-19, 19.5)): palem(x, -8, 9 + i, i + 4)
    petak(-31, -10, -7, -5.4, 3); petak(9, 21, -7, -5.4, 4); [lampu(x, -12) for x in (-9, 9)]; pohon(-28, 2, 9, 'daun', 4, 1.1)
def e_masjid():
    alas(-28, 28, -11, 28); setapak(-4, 4, -11, 0); masjid(0, 0)
    for i, x in enumerate((-25, -9, 9, 25)): palem(x, -6.4, 8 + i % 2, i + 9)
    [lampu(x, -9) for x in (-5.5, 5.5)]; petak(-23, -12, -6.8, -5.4, 5); petak(12, 23, -6.8, -5.4, 6)
def e_gerbang():
    alas(-20, 12, -6, 8); setapak(-20, 12, -6, -3.6, 'ubinjingga'); gerbang(-14, 2); papan_uin(1, 2); palem(-8.4, 5.6, 11, 3); palem(9.6, 5.6, 10, 5); [semak(x, -3, .8, 'semak', i) for i, x in enumerate((-10, 10.4))]; lampu(-18.4, -3.6); pohon(-18, 6, 7, 'daun', 2)
def e_menara():
    alas(-11, 11, -9, 9); setapak(-2, 2, -9, 0); menara(0, 0); palem(-8, -4, 8, 1); palem(8, -3, 9, 2); petak(-9.5, -3, -8, -6.6, 3); petak(3, 9.5, -8, -6.6, 4); lampu(-3.4, -8); pohon(8, 5, 7, 'dauntua', 5)

def e_meja():
    """Meja ngoding: monitor, lampu, tanaman, rak kecil."""
    b = Bangun('meja'); b.kotak(-6.6, 6.6, -1.4, 6.4, -.35, 0, 'kayu'); b.kotak(-5.6, 5.6, -.6, 5.4, 0, .07, 'navy'); b.kotak(-5.2, 5.2, -.2, 5, .06, .1, 'biru')
    b.kotak(-5, 5.4, 1.4, 4.8, 2.1, 2.38, 'putih'); [b.kotak(x, x + .3, 1.6, 4.6, 0, 2.1, 'navy') for x in (-4.8, 4.9)]; b.kotak(2.4, 4.9, 1.7, 4.6, .2, 2.1, 'biru'); [b.kotak(3.2, 4.1, 1.6, 1.7, z, z + .1, 'navy') for z in (.7, 1.3, 1.85)]
    b.kotak(-2.6, 1.6, 3.6, 3.85, 3, 5.5, 'navy'); b.kotak(-2.42, 1.42, 3.54, 3.62, 3.18, 5.32, 'layar'); b.kotak(-.7, -.3, 3.7, 3.95, 2.35, 3.2, 'navy'); b.kotak(-1.3, .3, 3.4, 4.2, 2.35, 2.45, 'navy')
    for i, (p, l, w) in enumerate(((0, 1.2, 1), (.35, 1.8, 3), (.7, 1, 2), (.7, 1.6, 1), (.35, .8, 3), (0, 2, 2), (0, .7, 1))): b.kotak(-2.2 + p, -2.2 + p + l, 3.48, 3.55, 4.95 - i * .26, 5.08 - i * .26, f'kode{w}')
    b.kotak(-2.1, .9, 1.9, 2.7, 2.38, 2.5, 'navy'); [b.kotak(-2 + i * .29, -2 + i * .29 + .21, 1.98 + j * .22, 2.13 + j * .22, 2.5, 2.56, 'putih' if (i + j) % 7 else 'jingga') for i in range(10) for j in range(3)]
    b.tabung(2.1, 2.6, [(2.38, .27), (3, .3)], 'jingga', 14); b.tabung(-3.8, 3.6, [(2.38, .4), (3.1, .5)], 'jingga', 10); gumpal(b, (-3.8, 3.6, 3.75), (.7, .7, .85), 'daun', .22, random.Random(5))
    b.kotak(4.5, 4.66, 3.8, 3.96, 2.38, 4.6, 'navy'); b.kotak(3.2, 4.66, 3.8, 3.96, 4.5, 4.64, 'navy'); b.pelat([(2.7, 3.95), (3.75, 3.95), (3.45, 4.58), (3, 4.58)], 3.45, 4.3, 'jingga'); r = random.Random(4); x = 2.5
    for w in ('biru', 'putih', 'jingga', 'atap', 'kuning'): l = r.uniform(.18, .3); b.kotak(x, x + l, 3.2, 4.2, 2.38, 2.38 + r.uniform(.8, 1.1), w) if x < 3.1 else None; x += l + .03
    b.jadi(); LAMPU.append((3.2, 3.4, 3.7)); LAMPU.append((-1, -2, 6))
def e_toko():
    b = Bangun('lantai'); b.kotak(-9, 9.4, -4, 5.6, -.6, 0, 'ubin'); b.jadi(); toko_kecil(0)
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

def e_kaki():
    """Siluet kampus memanjang untuk tepi atas footer."""
    b = Bangun('tanah'); b.kotak(-220, 220, -9, 60, -2, 0, 'rumput'); b.jadi(); masjid(-150, 4); gerbang(-104, 0); papan_uin(-88, 0); menara(-58, 14); rektorat(-22, 4); saintek(58, 4); r = random.Random(12)
    for i, x in enumerate((-196, -186, -119, -76, -68, -46, 8, 20, 96, 106, 121, 134, 150, 163, 176, 198)): (palem if i % 3 == 0 else pohon)(x, 2 + i % 3 * 5, 9 + r.random() * 4, *(() if i % 3 == 0 else ('daun' if i % 2 else 'dauntua', i, 1.2)))
    for x in range(-200, 210, 13): semak(x, -5, .9 + r.random() * .4, 'daun' if x % 2 else 'dauntua', x + 300)
    [lampu(x, -6, 5) for x in (-172, -126, -68, 4, 26, 92, 112, 164)]
def e_kaki_hp(): e_kaki()

def e_studio(): studio(0, 0)
def e_pojok(): pojok_foto(0, 0)

# nama: lebar, tinggi, putaran, kemiringan, titik tengah (x, y, z), bidang pandang (m), garis tepi
ELEMEN = {
    'saintek': (560, 330, 24, 15, (0, 6, 8.2), 76), 'rektorat': (480, 330, -24, 15, (-3, 8, 13), 68), 'masjid': (480, 320, 22, 16, (0, 8, 9), 64), 'gerbang': (460, 250, 18, 12, (-4, 1, 5.4), 36), 'menara': (200, 380, 20, 12, (0, 0, 21.5), 28),
    'meja': (360, 250, -24, 18, (0, 2.4, 2.3), 15.4), 'toko': (380, 270, 22, 14, (0, .6, 3.9), 21), 'studio': (430, 260, -20, 13, (0, 1, 6), 32), 'pojok': (400, 290, 20, 13, (0, 1, 7), 32), 'kaki': (1440, 180, 0, 3, (0, 0, 21), 380), 'kaki_hp': (390, 120, 0, 3, (16, 0, 21.5), 162),
}
dapur.mulai(); os.makedirs(KE, exist_ok=True); S = bpy.context.scene
for n, (w, h, putar, miring, (x, y, z), bidang) in ELEMEN.items():
    if HANYA and n not in HANYA: continue
    dapur.bersihkan(); globals()['e_' + n](); c = bpy.data.objects.new('kamera', bpy.data.cameras.new('kamera')); S.collection.objects.link(c); S.camera = c; f = 60; jarak = bidang * f / 36; p, q = math.radians(putar), math.radians(miring)
    arah = Vector((math.sin(p) * math.cos(q), math.cos(p) * math.cos(q), -math.sin(q))); c.location = Vector((x, y, z)) - arah * jarak; c.rotation_euler = arah.to_track_quat('-Z', 'Y').to_euler(); c.data.lens, c.data.clip_end, c.data.sensor_fit = f, 3000, 'HORIZONTAL'
    if n[:4] != 'kaki':  # bingkai pas: seluruh benda masuk dengan sisa tepi kecil
        R = S.render; R.resolution_x, R.resolution_y = w, h; bpy.context.view_layer.update(); titik = [o.matrix_world @ v.co for o in S.collection.objects if o.type == 'MESH' for v in o.data.vertices]
        for _ in range(4):
            bpy.context.view_layer.update(); q = [world_to_camera_view(S, c, t) for t in titik]; x0, x1, y0, y1 = min(t.x for t in q), max(t.x for t in q), min(t.y for t in q), max(t.y for t in q); c.data.shift_x += (x0 + x1) / 2 - .5; c.data.shift_y += ((y0 + y1) / 2 - .5) * h / w; c.data.lens *= .97 / max(x1 - x0, y1 - y0)
    for t in ('malam', 'siang'):
        for o in [o for o in S.collection.objects if o.type == 'LIGHT']: bpy.data.objects.remove(o, do_unlink=True)
        dapur.cahaya(t == 'malam', daya=260 if n in ('meja', 'toko', 'studio', 'pojok') else 1500); dapur.foto(f'{KE}/elemen_{n}_{t}.png', round(w * SKALA), round(h * SKALA), t == 'malam', 2 if SKALA >= 2 and n not in ('kaki', 'kaki_hp') else 1)
print('RAMPUNG')
