"""Hasil render Blender menjadi gambar situs.
  python pasang.py petak <folder render> <folder img situs>     cerita.py petakan + peta -> walk/, strip/, map/
  python pasang.py hias  <folder render> <folder musim situs>   musim.py -> client/public/assets/musim/<n>/
Folder musim disimpan peramban setahun: bila gambarnya berubah, pakai nomor folder baru dan ganti SEASON_ASSETS di shared/seasons.ts.
"""
import glob, os, sys
from multiprocessing import Pool
from PIL import Image

MODE, K, O = sys.argv[1:4]
# Nama tempat di skrip Blender -> nama berkas di situs (shared/world.ts PLACES)
N = dict(balai='villa', gerbang='gate', saintek='saintek', taman='garden', masjid='mosque', bendera='flags', rektorat='rektorat', laptop='laptop', aula='hall', bazar='bazaar', lapangan='court', panggung='stage', arena='arena', toko='store', mading='board', pameran='gallery', jalan='path', studio='studio', pojok='photospot')
WAKTU = dict(siang='day', malam='night')


def kecil(i, h): return i.resize((round(i.width * h / i.height), h), Image.LANCZOS)


def satu(f):
    q = os.path.basename(f)[:-4].split('_')
    if q[0] == 'petak':
        i = Image.open(f).convert('RGBA'); i = i.crop((0, round(i.height * .3), i.width, i.height)); n = f'{N[q[1]]}-{WAKTU[q[2]]}.webp'
        i.save(f'{O}/walk/{n}', quality=74, method=5); kecil(i, 306).save(f'{O}/strip/{n}', quality=74, method=5)
    elif q[0] == 'peta':
        kecil(Image.open(f).convert('RGB'), 720).save(f'{O}/map/{N[q[1]]}-{q[2]}-{WAKTU[q[3]]}.webp', quality=68, method=5)
    else:
        n, h, t = q; i = Image.open(f).convert('RGBA'); i = i if i.width == 735 else i.resize((735, 875), Image.LANCZOS); i = i.crop((0, 875 - 612, 735, 875)); d = f'{O}/{n}-{h}-{WAKTU[t]}'
        i.save(f'{d}.webp', quality=72, method=6, alpha_quality=80); i.resize((368, 306), Image.LANCZOS).save(f'{d}-s.webp', quality=74, method=6, alpha_quality=85)


if __name__ == '__main__':
    for d in ('walk', 'strip', 'map') if MODE == 'petak' else ('',): os.makedirs(f'{O}/{d}', exist_ok=True)
    F = glob.glob(f'{K}/petak_*.png') + glob.glob(f'{K}/peta_*.png') if MODE == 'petak' else glob.glob(f'{K}/*_[ab]_*.png')
    with Pool(3) as p: p.map(satu, F)
    print(len(F), 'gambar dipasang')
