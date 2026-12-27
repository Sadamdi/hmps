# Gambar untuk game lari Enco: rintangan, benda yang diambil, dan kampus yang sambungannya tidak terlihat.
# blender -b --factory-startup -P lari.py -- <folder keluar> [nama ...]
import math, os, random, sys
import bpy
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bentuk as B, dapur
from bentuk import *
import hias
from hias import b_, bola, T

for n, w in dict(bug='#D63A2F', bugtua='#8E1F1B', koin='#FFC933', kointua='#E39A12', kopi='#6B3F22', besi='#D5DBE3').items(): bahan(n, w)
bahan('nyalah', '#5BE38A', nyala='#5BE38A', rata=True); bahan('nyalam', '#FF5A4A', nyala='#FF5A4A', rata=True); bahan('nyalab', '#5CC8FF', nyala='#5CC8FF', rata=True)
a = sys.argv[sys.argv.index('--') + 1:]; KE = a[0]; HANYA = a[1:]


def r_buku():
    b = b_(0, 0); r = random.Random(4); z = 0
    for i, w in enumerate(('navy', 'jingga', 'hijau' if 'hijau' in B.SEMUA else 'toska', 'merah')):
        l, d = 2.7 - i * .16, 1.9; c = b.di(r.uniform(-.2, .2), 0, 0, r.uniform(-9, 9)); c.kotak(-l / 2, l / 2, -d / 2, d / 2, z, z + .12, w); c.kotak(-l / 2 + .1, l / 2 - .12, -d / 2 + .08, d / 2, z + .12, z + .5, 'krem'); c.kotak(-l / 2, l / 2, -d / 2, d / 2, z + .5, z + .62, w); c.kotak(-l / 2 - .06, -l / 2 + .1, -d / 2, d / 2, z, z + .62, w); z += .62
    b.jadi()
def r_kardus():
    b = b_(0, 0)
    for x, z, s, p in ((-1.15, 0, 2.1, 4), (1.15, 0, 1.9, -6), (-.1, 2.1, 1.7, 12)): c = b.di(x, 0, z, p); c.kotak(-s / 2, s / 2, -s / 2, s / 2, 0, s * .94, 'kardus'); c.kotak(-.16, .16, -s / 2 - .03, s / 2 + .03, .0, s * .95, 'krem'); c.kotak(.35 * s - .2, .35 * s + .12, -s / 2 - .04, -s / 2, .2, .55, 'navy')
    b.jadi()
def r_kerucut():
    b = b_(0, 0)
    for x in (-1.1, 1.1): b.kotak(x - .8, x + .8, -.8, .8, 0, .22, 'abutua'); b.tabung(x, 0, [(.22, .6), (.9, .43)], 'jingga', 14); b.tabung(x, 0, [(.9, .43), (1.35, .32)], 'putih', 14); b.tabung(x, 0, [(1.35, .32), (2.3, .1)], 'jingga', 14)
    b.jadi()
def r_pagar():
    b = b_(0, 0)
    for x in (-1.7, 1.7): b.kotak(x - .13, x + .13, -.7, .7, 0, .2, 'navy'); b.kotak(x - .12, x + .12, -.12, .12, 0, 2.5, 'navy'); b.tabung(x, 0, [(2.5, .2), (2.9, .22), (3, .1)], 'nyalam', 10)
    for z in (.75, 1.65):
        for i in range(8): x = -2.1 + i * .525; b.pelat([(x, z), (x + .525, z), (x + .525, z + .62), (x, z + .62)], -.24, -.1, 'merah' if i % 2 else 'putih')
    b.jadi()
def r_server():
    b = b_(0, 0); b.kotak(-1.25, 1.25, -1, 1, 0, 4.6, 'hitam'); b.kotak(-1.35, 1.35, -1.08, 1.05, 4.6, 4.78, 'navy'); b.kotak(-1.35, 1.35, -1.08, 1.05, 0, .16, 'navy')
    for i in range(7): z = .38 + i * .6; b.kotak(-1.08, 1.08, -1.08, -1, z, z + .44, 'abutua' if i % 2 else 'abu'); [b.kotak(-.95 + k * .2, -.85 + k * .2, -1.12, -1.06, z + .16, z + .28, ('nyalah', 'nyalab', 'nyalam', 'nyalah')[(i * 3 + k) % 4]) for k in range(4)]; b.kotak(.1, .95, -1.12, -1.06, z + .12, z + .32, 'navy')
    b.jadi()
def r_laptop():
    b = b_(0, 0); b.kotak(-1.7, 1.7, -1.1, 1.1, 0, .2, 'abu'); [b.kotak(-1.45 + i * .3, -1.45 + i * .3 + .22, -.8 + j * .32, -.58 + j * .32, .2, .25, 'navy') for i in range(10) for j in range(3)]
    b.kotak(-1.7, 1.7, 1, 1.18, .15, 2.5, 'abutua'); b.kotak(-1.55, 1.55, .95, 1.01, .32, 2.35, 'layar'); b.pelat([(-.62, .62), (-.4, .42), (.62, 1.95), (.4, 2.15)], .86, .94, 'nyalam'); b.pelat([(.4, .42), (.62, .62), (-.4, 2.15), (-.62, 1.95)], .87, .94, 'nyalam'); b.jadi()
def r_kutu(buka=0):
    b = b_(0, 0); [b.kotak(x - .1, x + .1, y - .1, y + .1, 0 if (i + buka) % 2 else .16, .8, 'hitam') for i, x in enumerate((-.7, -.05, .55)) for y in (-.5, .5)]
    bola(b, -.05, 0, 1.2, 1.08, 'bug', 14); bola(b, -.12, 0, 1.06, 1.0, 'hitam', 14); [bola(b, x, y, z, .23, 'hitam', 8) for x, y, z in ((-.45, -.72, 1.75), (.3, -.85, 1.6), (.02, -1.0, 1.05), (.55, -.45, 2.0))]
    bola(b, -1.12, -.05, 1.05, .62, 'hitam', 12); [bola(b, -1.52, y, 1.25, .24, 'putih', 8) for y in (-.42, .22)]; [bola(b, -1.7, y - .03, 1.25, .11, 'navy', 6) for y in (-.44, .2)]; [b.kotak(-1.3 - .12 * q, -1.16 - .12 * q, y - .06, y + .06, 1.55 + .16 * q, 1.75 + .16 * q, 'hitam') for q in range(3) for y in (-.3, .2)]; b.jadi()
def r_kutu2(): r_kutu(1)
def r_drone(p=0):
    b = b_(0, 0); b.kotak(-.95, .95, -.6, .6, .3, .85, 'navy'); b.kotak(-.7, .7, -.45, .45, .85, 1.08, 'biru'); bola(b, -.72, -.55, .5, .3, 'hitam', 10); bola(b, -.84, -.66, .5, .16, 'nyalab', 8)
    for x in (-1.7, 1.7):
        for y in (-.8, .8): b.kotak(min(x, 0), max(x, 0), y * .7 - .07, y * .7 + .07, .62, .78, 'abutua'); b.kotak(x - .1, x + .1, y - .1, y + .1, .5, 1.2, 'abutua'); l = .95 if not p else .4; b.kotak(x - l, x + l, y - .09, y + .09, 1.2, 1.27, 'besi')
    [b.kotak(x - .07, x + .07, -.5, .5, -.12, 0, 'hitam') for x in (-.6, .6)]; [b.kotak(x - .05, x + .05, y - .05, y + .05, 0, .35, 'hitam') for x in (-.6, .6) for y in (-.4, .4)]; b.jadi()
def r_drone2(): r_drone(1)
def koin(sudut):
    b = b_(0, 0, 0, sudut); n = 28; q = lambda r: [(r * math.cos(T * k / n), 1.2 + r * math.sin(T * k / n)) for k in range(n)]
    b.pelat(q(1.15), -.16, .16, 'kointua'); b.pelat(q(.95), -.2, .2, 'koin')
    for y0, y1, k in ((-.27, -.2, 1), (.2, .27, -1)): m = lambda p, q, z0, z1: b.kotak(min(p * k, q * k), max(p * k, q * k), y0, y1, z0, z1, 'jingga'); m(-.4, -.16, .62, 1.78); [m(-.4, .42, z, z + .22) for z in (.62, 1.09, 1.56)]
    b.jadi()
for i in range(6): globals()[f'r_koin{i}'] = lambda i=i: koin(i * 30)
def r_kopi():
    b = b_(0, 0); b.tabung(0, 0, [(0, .72), (2.2, 1)], 'putih', 18); b.tabung(0, 0, [(.75, .84), (1.6, .96)], 'jingga', 18); b.tabung(0, 0, [(2.2, 1.08), (2.42, 1.08), (2.43, .85), (2.62, .82)], 'kopi', 18); b.kotak(-.16, .16, -1.0, -.9, .95, 1.4, 'putih'); b.jadi()
def r_helm(): hias.helm(0, 0)
def r_magnet():
    b = b_(0, 0); n = 14; q = lambda r, m=1: [(r * math.cos(math.pi * k / n) * m, 1.25 - r * math.sin(math.pi * k / n)) for k in range(n + 1)]
    b.pelat([(1.25, 2.1), *q(1.25), (-1.25, 2.1), (-.55, 2.1), *reversed(q(.55)), (.55, 2.1)], -.32, .32, 'merah'); [b.kotak(min(x, y), max(x, y), -.33, .33, 2.1, 2.7, 'besi') for x, y in ((.55, 1.25), (-.55, -1.25))]; b.jadi()

L = 340  # panjang satu petak kampus (m)
def r_kampus():
    """Gedung kampus. Tepinya hanya rumput, jadi petaknya bisa disambung terus."""
    b = Bangun('tanah'); b.kotak(-L, L, -6, 70, -3, 0, 'rumput'); b.jadi(); r = random.Random(12)
    gerbang(-150, 0); papan_uin(-133, 0); masjid(-94, 4); menara(-58, 14); rektorat(-16, 4); saintek(66, 4); hias.gapura(132, 6, 'ENCODER')
    for i, x in enumerate((-160, -118, -64, -48, 16, 24, 104, 114, 150, 160)): (palem if i % 3 == 0 else pohon)(x, 6 + i % 3 * 6, 10 + r.random() * 4, *(() if i % 3 == 0 else ('daun' if i % 2 else 'dauntua', i, 1.2)))
    for i in range(26): x = -L / 2 + 6 + i * 13; semak(x, -3, .9 + r.random() * .5, 'daun' if i % 2 else 'dauntua', i + 300)
    [lampu(x, -5, 5) for x in (-140, -76, -40, 28, 96, 146)]
def r_taman():
    """Deretan dekat jalan: pohon, bangku, lampu, semak, umbul-umbul."""
    b = Bangun('tanah'); b.kotak(-80, 80, -2, 6, -1, 0, 'rumput'); b.jadi(); r = random.Random(5)
    pohon(-32, 3, 9, 'daun', 3, 1.3); palem(-20, 3, 11, 2); pohon(9, 3.4, 8, 'dauntua', 6, 1.2); palem(31, 3, 10, 5)
    for x in (-27, -3, 22): lampu(x, 1, 5)
    for x, m in ((-12, 'jingga'), (16, 'navy')): bangku(x, .5, m, 3.4)
    for i in range(11): x = -36 + i * 7.2; semak(x + r.uniform(-1, 1), -.6, .7 + r.random() * .4, 'semak' if i % 4 == 1 else 'daunmuda' if i % 2 else 'daun', i + 50)
    hias.umbul(-6, 2, ('merah', 'putih'), 9); hias.umbul(26, 2, ('jingga', 'biru'), 9); petak(-1, 6, -.9, .1, 4)

BENDA = dict(buku=150, kardus=190, kerucut=170, pagar=210, server=130, laptop=170, kutu=170, kutu2=170, drone=210, drone2=210, kopi=96, helm=120, magnet=110, **{f'koin{i}': 88 for i in range(6)})
# nama: lebar piksel, tinggi piksel, lebar pandang (m), tinggi titik tengah
LATAR = dict(kampus=(2720, 480, L, 27.5), taman=(1440, 300, 80, 7.0))
dapur.mulai(); os.makedirs(KE, exist_ok=True); S = bpy.context.scene
for n in [*BENDA, *LATAR]:
    if HANYA and n not in HANYA: continue
    dapur.bersihkan(); globals()['r_' + n](); c = bpy.data.objects.new('kamera', bpy.data.cameras.new('kamera')); S.collection.objects.link(c); S.camera = c; c.data.type = 'ORTHO'; c.data.clip_end = 3000
    if n in LATAR:
        w, h, lebar, z = LATAR[n]; q = math.radians(3); arah = Vector((0, math.cos(q), -math.sin(q))); c.location = Vector((0, 0, z)) - arah * 600; c.data.ortho_scale = lebar
    else:
        koinkah = n.startswith('koin'); p, q = math.radians(0 if koinkah else 20), math.radians(4 if koinkah else 13); arah = Vector((math.sin(p) * math.cos(q), math.cos(p) * math.cos(q), -math.sin(q))); c.location = Vector((0, 0, 1.2)) - arah * 60
    c.rotation_euler = arah.to_track_quat('-Z', 'Y').to_euler(); R = S.render
    if n in BENDA:  # bingkai pas; koin memakai bingkai tetap supaya putarannya tidak goyang
        w = BENDA[n]; h = w; R.resolution_x = R.resolution_y = w; c.data.ortho_scale = 2.5 if koinkah else 6; bpy.context.view_layer.update()
        if not koinkah:
            t = [world_to_camera_view(S, c, o.matrix_world @ v.co) for o in S.collection.objects if o.type == 'MESH' for v in o.data.vertices]; x0, x1, y0, y1 = min(k.x for k in t), max(k.x for k in t), min(k.y for k in t), max(k.y for k in t)
            sisi = 6 * (x1 - x0) * 1.05; h = round(w * (y1 - y0) / (x1 - x0)); c.location += c.matrix_world.to_3x3() @ Vector(((x0 + x1) / 2 - .5, (y0 + y1) / 2 - .5, 0)) * 6; c.data.sensor_fit = 'HORIZONTAL'; c.data.ortho_scale = sisi
        else: c.location.z += 0
    for t in (('siang', 'malam') if n in LATAR else ('siang',)):
        for o in [o for o in S.collection.objects if o.type == 'LIGHT']: bpy.data.objects.remove(o, do_unlink=True)
        dapur.cahaya(t == 'malam', daya=1500 if n == 'kampus' else 260); dapur.foto(f'{KE}/{n}_{t}.png', w, h, t == 'malam', 1)
print('RAMPUNG')
