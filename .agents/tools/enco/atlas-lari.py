"""Lembar gambar game lari dari rekaman studio.mjs (mode lari) dan render kampus/lari.py.
  python atlas-lari.py <folder rekaman> <folder benda> <folder latar> <folder hasil>
Hasil: atlas.webp, atlas.json (nama: [x, y, lebar, tinggi, kaki x, kaki y]), dan latar kampus/taman siang malam.
"""
import glob, json, os, sys
from PIL import Image
LARI, BENDA, LATAR, O = sys.argv[1:5]; TEGAK = 172; os.makedirs(O, exist_ok=True)
NAMA = [f'run{i}' for i in range(8)] + ['jump', 'fall', 'slide0', 'slide1', 'hit'] + [f'wave{i}' for i in range(6)] + [f'cheer{i}' for i in range(6)] + ['dizzy0', 'dizzy1']
diam = Image.open(f'{LARI}/polos/013.png').getbbox(); sk = TEGAK / (diam[3] - diam[1]); G = []
for topi in ('polos', 'helm'):
    for n, f in zip(NAMA, sorted(glob.glob(f'{LARI}/{topi}/*.png'))):
        i = Image.open(f).convert('RGBA'); b = i.getbbox(); W = i.width; j = i.crop(b).resize((max(1, round((b[2] - b[0]) * sk)), max(1, round((b[3] - b[1]) * sk))), Image.LANCZOS)
        # Kaki = titik tumpu: tengah bingkai, garis tanah rekaman
        G.append((n if topi == 'polos' else f'helm-{n}', j, round((W / 2 - b[0]) * sk), round((diam[3] - b[1]) * sk)))
for f in sorted(glob.glob(f'{BENDA}/*_siang.png')):
    i = Image.open(f).convert('RGBA'); n = os.path.basename(f)[:-10]; b = i.getbbox() if not n.startswith('koin') else (0, 0, i.width, i.height); i = i.crop(b); G.append((n, i, i.width // 2, i.height))
G.sort(key=lambda g: -g[1].height); L = 1500; x = y = tinggi = 0; D = {}; T = []
for n, i, kx, ky in G:
    if x + i.width + 4 > L: x, y, tinggi = 0, y + tinggi + 4, 0
    T.append((i, x, y)); D[n] = [x, y, i.width, i.height, kx, ky]; x += i.width + 4; tinggi = max(tinggi, i.height)
A = Image.new('RGBA', (L, y + tinggi))
for i, x, y in T: A.paste(i, (x, y))
A.save(f'{O}/atlas.webp', quality=58, method=6, alpha_quality=75); json.dump(dict(tall=TEGAK, frames=dict(sorted(D.items()))), open(f'{O}/atlas.json', 'w'), separators=(',', ':'))
for n, w in (('kampus', 2040), ('taman', 1200)):
    for t, u in (('siang', 'day'), ('malam', 'night')):
        i = Image.open(f'{LATAR}/{n}_{t}.png').convert('RGBA'); i.resize((w, round(i.height * w / i.width)), Image.LANCZOS).save(f'{O}/{dict(kampus="campus", taman="park")[n]}-{u}.webp', quality=72, method=6, alpha_quality=80)
for f in sorted(os.listdir(O)): print(f, os.path.getsize(f'{O}/{f}') // 1024, 'KB')
print(A.size)
