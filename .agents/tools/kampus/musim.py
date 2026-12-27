# Hiasan hari besar di atas petak kampus: kamera sama persis dengan petakan() di cerita.py, latar transparan.
# blender -b --factory-startup -P musim.py -- <folder keluar> [skala] [nama ...]
import math, os, sys
import bpy
from mathutils import Matrix, Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bentuk as B, dapur
from bentuk import *
from hias import *
a = sys.argv[sys.argv.index('--') + 1:]; KE = a[0]; SKALA = float(a[1]) if len(a) > 1 else 1.25; HANYA = a[2:]
S0 = lambda: bpy.context.scene.collection.objects


def di(f, x, y=-.6, s=1.45, *arg, putar=0, **kw):
    ada = set(S0()); n = len(LAMPU); f(0, 0, *arg, **kw); bpy.context.view_layer.update(); M = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(math.radians(putar), 4, 'Z') @ Matrix.Scale(s, 4)
    for o in set(S0()) - ada: o.matrix_world = M @ o.matrix_world
    for i in range(n, len(LAMPU)): LAMPU[i] = tuple(M @ Vector(LAMPU[i]))
def lampulampu(z=13, y=-4, n=3): LAMPU.extend([(-14 + 28 * i / (n - 1), y, z) for i in range(n)])


KI, KA = -13.4, 13.4
def tahunbaru_a(): tali(g_kertas, 13); di(jam, KI); di(kado, KA, -.6, 1.6, 3, 'langitbiru'); di(balon, KA + 3.6, .5, 1.3)
def tahunbaru_b(): tali(g_lampu(), 14); lampulampu(); di(balon, KI, 0, 1.5, ('emas', 'putih', 'langitbiru'), 6); di(terompet, KA, -1, 1.7)
def imlek_a(): tali(g_lampion, 7); lampulampu(); di(barongsai, KI + .6, -1, 1.35); di(plum, KA, 0, 1.4)
def imlek_b(): tali(g_lampion, 9); lampulampu(); di(plum, KI, 0, 1.5); di(kado, KA, -1, 1.5, 2.6, 'merah'); di(lampion_berdiri, KA + 4, 0, 1.4)
def lampion_berdiri(x, y): tiang(x, y, 7, 'merah'); lampion(x, y - .3, 6.8, 1.1)
def ramadan_a(): tali(g_lentera, 9); lampulampu(); di(takjil, KI + .8, -.4, 1.35); di(bedug, KA, -.6, 1.25)
def ramadan_b(): tali(g_bintang(), 12); lampulampu(); di(lentera_besar, KI, -.8, 1.6); di(lentera_besar, KA, -.8, 1.6, 'toska')
def lentera_besar(x, y, m='emas'): lentera(x, y, 5.2, 2, m); LAMPU.append((x, y - 2, 3))
def lebaran_a(): tali(g_ketupat, 9); di(mobil, KI + .6, -.8, 1.35); di(toples, KA, -.6, 1.3)
def lebaran_b(): tali(g_lampu(('lamp_h', 'lamp_k')), 14); lampulampu(); di(ketupat_besar, KI, -.6, 1.5); di(gapura, KA - 1, 0, 1, 'IDULFITRI', 'hijau')
def ketupat_besar(x, y): ketupat(x - 1.2, y, 7.6, 2.0); ketupat(x + 2, y - .8, 6.0, 1.5); tiang(x, y + .6, 7, 'kayu')
def adha_a(): tali(g_lampu(('lamp_h', 'putih')), 12); di(sapi, KI, -.8, 1.55); di(besek, KA, -.8, 1.4)
def adha_b(): tali(g_lentera, 7); lampulampu(); di(domba, KI - 1.4, -1, 1.5); di(domba, KI + 3.6, .4, 1.25); di(obor, KA, 0, 1.4); di(sapi, KA - .6, -.8, 1.2)
def merdeka_a(): tali(g_merahputih, 12); di(pinang, KI, 0, 1.05); [di(umbul, x, -1, 1.25) for x in (KA - 2, KA + 3)]
def merdeka_b(): tali(g_bendera(('merah', 'putih')), 16); di(gapura, KI + 1, 0, 1.05, 'MERDEKA', 'merah', 'putih'); [di(umbul, x, -1, 1.2, w) for x, w in ((KA - 3, ('merah',)), (KA, ('merah', 'putih')), (KA + 3, ('merah',)))]
def natal_a(): tali(g_lampu(), 15); lampulampu(); di(cemara, KI, 0, 1.25); di(kado, KA - 1.6, -1, 1.5, 3, 'merah'); di(kado, KA + 2.6, -.4, 1.3, 2.4, 'hijau')
def natal_b(): tali(g_bintang(('lamp_k', 'lamp_m')), 12); lampulampu(); di(orangsalju, KI, -.6, 1.45); di(cemara, KA, 0, 1.15)
def liburan_a(): tali(g_bendera(PESTA), 14); di(payung, KI, -.4, 1.4); di(bolapantai, KI + 5, -1.4, 1.2); layang(KA, 1, 19); di(balon, KA, -.4, 1.2)
def liburan_b(): layang(KI, 1, 20, ('langitbiru', 'putih')); layang(3, 1.4, 22, ('ungu', 'kuning')); di(payung, KA, -.4, 1.4, ('langitbiru', 'kuning'))
def ultah_a(): tali(g_bendera(('langitbiru', 'navy', 'jingga')), 14); di(kue, KI, -.8, 1.4); di(balon, KA, 0, 1.45, ('langitbiru', 'jingga', 'putih'), 6)
def ultah_b(): tali(g_lampu(('lamp_b', 'lamp_k')), 14); lampulampu(); di(gapura, KI + 1, 0, 1, 'ENCODER', 'navy', 'jingga'); di(kado, KA, -.8, 1.7, 3, 'langitbiru', 'jingga')
def maba_a(): tali(g_bendera(('langitbiru', 'kuning', 'hijau')), 14); di(gapura, KI + 1.4, 0, 1.05, 'SELAMAT', 'navy', 'kuning'); di(balon, KA, 0, 1.45)
def wisuda_a(): tali(g_lampu(('lamp_k', 'putih')), 14); lampulampu(); di(toga, KI, -.8, 1.5); di(buket, KA, -.8, 1.45)
# Hari khusus: satu susunan
def isra_a(): tali(g_bintang(('lamp_k', 'putih')), 14); lampulampu(); di(bulan_berdiri, KI, -.4, 1.5); di(lentera_besar, KA, -.8, 1.3)
def bulan_berdiri(x, y): b = Bangun('b').di(x, y); b.kotak(-.12, .12, -.1, .1, 0, 3, 'putih'); sabit(b, 0, 0, 5, 2.2, 'lamp_k', .5); b.jadi()
def wafat_a(): di(lilin, KI, -1, 1.5); di(taburbunga, KA, -.6, 1.2, 6, ('putih', 'ungu', 'putih'))
def paskah_a(): tali(g_bunga(), 11); di(telur, KI - 2, -.8, 1.5); di(telur, KI + 2.4, -1.4, 1.2, 'pink', 'putih'); di(telur, KA, -.8, 1.6, 'kuning', 'jingga'); di(buket, KA + 4, 0, .9)
def kartini_a(): tali(g_bunga(('putih', 'putih', 'krem')), 11); di(buku, KI, -.8, 1.4); di(buket, KA, -.8, 1.4, ('putih', 'krem', 'putih'), 'kayutua')
def buruh_a(): tali(g_bendera(('jingga', 'navy')), 14); di(helm, KI, -1, 1.7); di(roda, KA, -.4, 1.3); di(roda, KA + 4.4, 0, .9, 1.8, 'navy')
def didik_a(): tali(g_bendera(('langitbiru', 'putih', 'navy')), 14); di(papantulis, KI, -.4, 1.35); di(pensil, KA - 2, -.4, 1.2); di(pensil, KA + 1.4, -.8, 1, 'merah'); di(buku, KA + 5, 0, .8)
def naik_a(): awan3(-13, 1, 29); awan3(3, 2, 33); awan3(14, 1, 27); di(lilin, KI, -1, 1.2)
def waisak_a(): tali(g_lampion_emas, 7); lampulampu(); di(teratai, KI, -1, 1.6); di(teratai, KA, -1, 1.35)
def g_lampion_emas(x, y, z, i): lampion(x, y, z, .95, 'lamp_k', 'jingga')
def pancasila_a(): tali(g_merahputih, 11); di(pilar, KI + .8, -.4, 1.2); di(umbul, KA, -.8, 1.4)
def muharram_a(): [di(obor, x, -1 + (i % 2) * .8, 1.45) for i, x in enumerate((-18, -13.5, -9, 9, 13.5, 18))]; tali(g_lentera, 7); lampulampu(9)
def maulid_a(): tali(g_lentera, 11); lampulampu(); di(telurpohon, KI, -.6, 1.3); di(bedug, KA, -.6, 1.2)
def telurpohon(x, y):
    b = Bangun('t').di(x, y); b.tabung(0, 0, [(0, 1.3), (1.2, 1.1)], 'hijau', 10); b.kotak(-.15, .15, -.15, .15, 1.2, 7.4, 'batang')
    for i in range(9): u = i % 3; k = math.tau * i / 9; p, q, z = (2.3 - u * .6) * math.cos(k), (2.3 - u * .6) * math.sin(k), 3 + u * 1.7; b.tabung(p, q, [(z, .1), (z + .3, .42), (z + .7, .45), (z + 1.15, .1)], ('merah', 'putih', 'kuning')[i % 3], 8); b.muka([(0, 0, z - .1), (p, q, z), (p, q, z + .1), (0, 0, z + .05)], 'batang'); b.pelat([(p, z + 1.3), (p + 1.1, z + 1.8), (p, z + 2.2)], q - .04, q + .04, PESTA[i % 6])
    b.jadi()
def sakti_a(): di(tiangbendera, KI, 0, 1.3); di(taburbunga, KA, -.6, 1.2)
def tiangbendera(x, y): from cerita_bendera import bendera; bendera(x, y, 11)
def batik_a(): tali(g_batik, 11); di(canting, KI, -.8, 1.4); di(kainbatik, KA, -.4, 1.4)
def canting(x, y): b = Bangun('c').di(x, y); b.tabung(0, 0, [(0, 1.6), (.4, 1.7), (1.2, 1.4), (1.3, 1.6)], 'jingga', 12); b.pelat([(-.2, 1.5), (.2, 1.5), (2.6, 6.6), (2.2, 6.8)], -.2, .2, 'kayu'); bola(b, -.1, 0, 2.2, .7, 'emas', 10); b.pelat([(-.6, 2.4), (-1.6, 1.8), (-1.5, 1.6), (-.5, 2.1)], -.1, .1, 'emas'); b.jadi()
def kainbatik(x, y): b = Bangun('k').di(x, y); [b.tabung(s * 2.9, 0, [(0, .16), (6.4, .13)], 'kayu', 6) for s in (-1, 1)]; b.kotak(-3.1, 3.1, -.1, .1, 6.2, 6.5, 'kayu'); b.jadi(); g_batik(x - 1.4, y - .15, 6.2, 0); g_batik(x + 1.4, y - .15, 6.2, 1)
def santri_a(): tali(g_lentera, 9); lampulampu(); di(buku, KI, -.8, 1.4, ('hijau', 'kayutua', 'hijau', 'emas')); [di(obor, x, -.6, 1.3) for x in (KA - 1.6, KA + 2.4)]
def pemuda_a(): tali(g_merahputih, 11); di(megafon, KI, -.8, 1.4); di(spanduk2, KA - 3, 0, 1.05, 'SATU INDONESIA', 13, 'merah')
def pahlawan_a(): di(tiangbendera, KI - 2.4, 0, 1.3); di(bambu, KI + 2.6, -.6, 1.2); di(taburbunga, KA, -.6, 1.35)
def guru_a(): tali(g_bendera(('hijau', 'kuning')), 14); di(papantulis, KI, -.4, 1.35, 'GURUKU'); di(apel, KA - 1.6, -1, 1.5); di(buku, KA + 3.4, 0, 1)
def ibu_a(): tali(g_hati, 11); di(buket, KI, -.8, 1.6); di(besarhati, KA, -.4, 1.2)
def g_hati(x, y, z, i): b = Bangun('h').di(x, y, z); hati(b, 0, -.1, -1.2, .95, ('magenta', 'pink', 'merah')[i % 3], .25); b.jadi()
def bumi_a(): tali(g_daun, 13); di(globe, KI, -.6, 1.4); di(bibit, KA - 1.4, -.8, 1.4); di(bibit, KA + 2.8, 0, 1.1)
def g_daun(x, y, z, i): b = Bangun('d').di(x, y, z); b.pelat([(0, 0), (.7, -.8), (0, -1.9), (-.7, -.8)], -.07, .07, ('daun', 'daunmuda', 'hijau')[i % 3]); b.jadi()
def kode_a(): tali(g_bit, 13); di(layarkode, KI, -.6, 1.45); di(kucing, KA, -1, 1.4)
def anak_a(): tali(g_bendera(PESTA), 14); di(balon, KI, 0, 1.45); di(bolapantai, KA - 1, -1.2, 1.5); layang(KA + 1, 1, 18)
def musik_a(): tali(g_bendera(('ungu', 'jingga', 'kuning')), 14); di(not_, KI, -.8, 1.5); di(piano, KA, -.6, 1.4)
def piano(x, y): b = Bangun('p').di(x, y); b.kotak(-3.4, 3.4, -.8, .8, 1.8, 2.5, 'hitam'); [b.kotak(-3.2 + i * .64, -2.62 + i * .64, -1, .4, 2.5, 2.7, 'putih') for i in range(10)]; [b.kotak(-2.8 + i * .64, -2.45 + i * .64, -.5, .4, 2.7, 2.85, 'hitam') for i in (0, 1, 3, 4, 5, 7, 8)]; [b.kotak(c - .15, c + .15, -.5, .5, 0, 1.8, 'hitam') for c in (-3, 3)]; b.jadi()
def film_a(): tali(g_lampu(('lamp_k',)), 14); lampulampu(); di(film, KI, -.8, 1.55); di(layar, KA - 1, 0, 1.1)
def layar(x, y): b = Bangun('l').di(x, y); b.kotak(-4.6, 4.6, -.1, .2, 2, 8, 'hitam'); b.kotak(-4.3, 4.3, -.2, -.08, 2.3, 7.7, 'putih'); [b.kotak(c - .2, c + .2, -.1, .2, 0, 2, 'hitam') for c in (-4, 4)]; b.jadi()
def olahraga_a(): tali(g_bendera(('merah', 'putih', 'langitbiru')), 14); di(piala, KI, -.8, 1.5); di(bolapantai, KA, -1.2, 1.7)
def galungan_a(): [di(penjor, x, -.6 + (i % 2) * .6, 1.15, k) for i, (x, k) in enumerate(((KI - 3, 1), (KI + 4, 1), (KA - 4, -1), (KA + 3, -1)))]
def labu_a(): tali(g_lampu(('lamp_u', 'lamp_k')), 12); lampulampu(); di(labu, KI, -.8, 1.4); di(labu, KA - 1.4, -1, 1.15); di(labu, KA + 3.4, 0, .9)
def buku_a(): tali(g_kertas, 12); di(buku, KI, -.8, 1.5); di(buku, KA, -.6, 1.3, ('ungu', 'toska', 'kuning')); di(pensil, KA + 4.4, 0, .9)

SEMUA_HIAS = sorted(n for n, f in list(globals().items()) if n[-2:] in ('_a', '_b') and callable(f))
dapur.mulai(); os.makedirs(KE, exist_ok=True)
for n in SEMUA_HIAS:
    if HANYA and n not in HANYA and n[:-2] not in HANYA: continue
    dapur.bersihkan(); globals()[n](); L = 42; MIRING = 13
    c = bpy.data.objects.new('kamera', bpy.data.cameras.new('kamera')); S0().link(c); S = bpy.context.scene; S.camera = c; q = math.radians(MIRING); arah = Vector((0, math.cos(q), -math.sin(q)))
    c.location = -arah * 400; c.rotation_euler = arah.to_track_quat('-Z', 'Y').to_euler(); c.data.type = 'ORTHO'; c.data.ortho_scale = L; c.data.sensor_fit = 'HORIZONTAL'; c.data.clip_end = 2000; c.location = c.location + c.rotation_euler.to_matrix() @ Vector((0, 22.2, 0))
    for t in ('malam', 'siang'):
        for o in [o for o in S0() if o.type == 'LIGHT']: bpy.data.objects.remove(o, do_unlink=True)
        dapur.cahaya(t == 'malam', daya=700); dapur.foto(f'{KE}/{n}_{t}.png', round(588 * SKALA), round(700 * SKALA), t == 'malam')
print('RAMPUNG', len(SEMUA_HIAS))
