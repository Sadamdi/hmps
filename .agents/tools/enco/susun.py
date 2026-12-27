"""Rekaman studio.mjs menjadi gambar situs.
  python susun.py gerak <folder rekaman> <folder hasil> [nama,...]    Enco tanpa topi: <nama>.webp (diam) dan move/<nama>.webp
  python susun.py topi  <folder rekaman> <folder hasil> [topi,...]    Enco bertopi untuk tema musiman, dan ukuran.json
Putaran gerak dicari sendiri: pasangan bingkai yang paling mirip menjadi sambungannya. KASAR = sambungannya terlihat, rekam ulang.
"""
import glob, json, os, sys
from multiprocessing import Pool
import numpy as np
from PIL import Image

MODE, G, O = sys.argv[1:4]
HANYA = sys.argv[4].split(',') if len(sys.argv) > 4 else None
_, y0, _, DASAR = Image.open(f'{G}/berdiri.png').getbbox()
TEGAK = DASAR - y0


def kecil(f):
    a = np.asarray(f.resize((96, 96)), float)
    return a * a[..., 3:] / 255.


def putaran(m):
    F = [Image.open(f).convert('RGBA') for f in sorted(glob.glob(f'{G}/{m}/*.png'))]
    if os.path.exists(f'{G}/{m}/utuh'): return F[9:] + F[:9]
    K = [kecil(f) for f in F]
    beda = lambda i, n: (np.abs(K[i] - K[i + n]).mean() + np.abs(K[i + 1] - K[min(i + n + 1, len(K) - 1)]).mean() * .7) * (1 + .012 * abs(n - 20))
    _, i, n = min((beda(i, n), i, n) for i in range(len(F) - 13) for n in range(12, 25) if i + n < len(F))
    return F[i:i + n]


def batas(S):
    b = [f.getbbox() for f in S]
    return min(q[1] for q in b), max(DASAR, max(q[3] for q in b)), min(q[0] for q in b), max(q[2] for q in b)


def mulus(A):
    X = [np.asarray(Image.alpha_composite(Image.new('RGBA', a.size, (120, 160, 120, 255)), a).convert('RGB'), float) for a in A]
    dalam = max(np.abs(X[i] - X[i + 1]).mean() for i in range(len(X) - 1))
    return 'ok' if np.abs(X[-1] - X[0]).mean() <= dalam * 1.15 else 'KASAR'


def gerak(t):
    """Satu gerak: gambar diam dan gambar bergerak dengan kotak yang sama persis. k = tinggi gambar dibanding tinggi badan berdiri."""
    m, diam, jalan, tinggi_diam, tinggi_jalan = t
    S = putaran(m); a, b, kiri, kanan = batas(S); tengah = S[0].width // 2; w = max(tengah - kiri, kanan - tengah); k = (b - a) / TEGAK
    pot = lambda f, h: f.crop((tengah - w, a, tengah + w, b)).resize((round(2 * w * h / TEGAK), round((b - a) * h / TEGAK)), Image.LANCZOS)
    pot(S[0], tinggi_diam).save(diam, quality=82, method=6); A = [pot(f, tinggi_jalan) for f in S]
    A[0].save(jalan, save_all=True, append_images=A[1:], duration=100, loop=0, quality=50, method=6, minimize_size=True, alpha_quality=60)
    return m, round(k, 3), f'{len(S)} bingkai {mulus(A)} {os.path.getsize(jalan) // 1024} KB'


def langkah(h):
    """Delapan bingkai berjalan dengan topi, seukuran dengan yang tanpa topi (rekaman 'jalan' tanpa topi harus ada)."""
    F = [Image.open(f).convert('RGBA') for f in sorted(glob.glob(f'{G}/{h}-jalan/*.png'))]; B = [Image.open(f).getbbox() for f in sorted(glob.glob(f'{G}/jalan/*.png'))]
    a0, a1 = min(b[1] for b in B), max(b[3] for b in B); X = [f.getbbox() for f in F]; a = min(b[1] for b in X); kiri, kanan = min(b[0] for b in X), max(b[2] for b in X); t = 360 / (a1 - a0)
    for i, f in enumerate(F): f.crop((kiri, a, kanan, a1)).resize((round((kanan - kiri) * t), round((a1 - a) * t)), Image.LANCZOS).save(f'{O}/{h}-walk{i}.webp', quality=78, method=6)
    return (a1 - a) / (a1 - a0)


if __name__ == '__main__':
    ada = sorted(os.path.basename(p) for p in glob.glob(f'{G}/*') if os.path.isdir(p))
    with Pool(4) as kolam:
        if MODE == 'gerak':
            os.makedirs(f'{O}/move', exist_ok=True)
            for m, k, c in kolam.imap_unordered(gerak, [(m, f'{O}/{m}.webp', f'{O}/move/{m}.webp', 440, 300) for m in ada if '-' not in m and m != 'jalan' and (not HANYA or m in HANYA)]): print(m, 'k', k, c, flush=True)
        else:
            os.makedirs(O, exist_ok=True); polos = {m: (lambda q: (q[1] - q[0]) / TEGAK)(batas(putaran(m))) for m in ('wave', 'read', 'cheer', 'salute') if m in ada}; U = {}
            for m, k, c in kolam.imap_unordered(gerak, [(m, f'{O}/{m}.webp', f'{O}/{m}-move.webp', 400, 280) for m in ada if '-' in m and not m.endswith('-jalan') and (not HANYA or m.split('-')[0] in HANYA)]):
                h, q = m.split('-'); U.setdefault(h, {})[q] = round(k / polos[q], 3); print(m, U[h][q], c, flush=True)
            for h in U: U[h]['walk'] = round(langkah(h), 3)
            json.dump({h: U[h] for h in sorted(U)}, open(f'{O}/ukuran.json', 'w')); print('salin ukuran.json ke shared/hat-height.ts')
