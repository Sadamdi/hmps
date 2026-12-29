# Alat

Semua dijalankan dari akar repo. Tidak ada yang menyentuh database produksi atau menyimpan apa pun ke situs.

## Persiapan

| Butuh | Untuk | Cara |
|-------|-------|------|
| Node dan `npm install` repo ini | semuanya | |
| `playwright-core` | `enco/`, `situs/` | `npm i --prefix ../alat playwright-core`, lalu env `PLAYWRIGHT=../alat/node_modules/playwright-core/index.mjs` |
| Edge atau Chrome terpasang | `enco/`, `situs/` | env `PERAMBAN=msedge` atau `chrome` |
| Python dengan `pillow` dan `numpy` | `enco/susun.py`, `kampus/pasang.py` | `pip install pillow numpy` |
| Blender 5.x | `kampus/`, `benda3d/`, `enco/ekspor-model.py` | dijalankan tanpa jendela: `blender -b --factory-startup -P ...` |
| `@gltf-transform/core extensions functions` dan `meshoptimizer` | `padat*.mjs` | dipasang di folder lain, env `GLTF=<folder itu>` |

`playwright-core` dan gltf-transform sengaja tidak masuk `package.json`: situs tidak memakainya.

## Daftar

| Alat | Guna |
|------|------|
| `kalender/hitung.mjs` | Menghitung hari besar yang mengikuti bulan sampai 2100, mengujinya terhadap tanggal resmi, menulis `shared/season-dates.ts` |
| `kalender/uji.ts` | Menguji tema musiman, PBAK, UAS, dan wisuda: `npx tsx .agents/tools/kalender/uji.ts` |
| `enco/studio.mjs lihat` | Lembar contoh pose dan benda, tanpa membuka situs |
| `enco/studio.mjs rekam` + `enco/susun.py` | Merekam gerak Enco 3D menjadi gambar untuk ilustrasi, dengan atau tanpa topi |
| `enco/ekspor-model.py`, `padat-model.mjs` | Membuat ulang `enco.glb` dari berkas perancangnya |
| `benda3d/periksa.py`, `olah.py`, `padat.mjs` | Merapikan benda 3D unduhan (lisensi CC0) menjadi `props.glb` |
| `kampus/cerita.py`, `musim.py`, `elemen.py`, `pasang.py` | Merender kampus dan hiasan hari besar, lalu menjadikannya gambar situs |
| `kampus/lari.py`, `enco/atlas-lari.py`, `situs/lari.mjs` | Gambar game lari di halaman maintenance, dan pemain otomatis untuk mengujinya |
| `situs/nangkring.mjs` | Enco berdiri, bergantung, dan mengintip di halaman mana pun tanpa menutupi isi |
| `situs/interaksi.mjs` | Enco menaiki hiasan bergerak dan menjawab saat ditekan; `babak` menjalankan semua permainannya |
| `situs/kartu.mjs` | Enco mengenali isi kartu, foto, fakta, dan tulisan, dan ucapannya benar |
| `situs/interaksi.mjs ... benda` | Mendatangi tiap benda yang dikenali Enco di halaman itu |
| `situs/chat.mjs` | Enco di tombol dan jendela chat; jawaban AI ditiru, jadi tidak memakai kuota |
| `situs/ciluk.mjs` | Ciluk ba: sembunyi di balik judul, deskripsi, kartu, foto; ketahuan saat didekati |
| `situs/obrolan.mjs` | Enco di chat penjual, kotak masuk toko, dan form komentar. Hanya server uji |
| `situs/pembuka-beranda.mjs` | Foto beranda PC tetap tampil setelah layar pemuatan, di prosesor cepat dan lambat |
| `situs/memori.mjs` | Memori halaman selama Enco bermain: harus datar, tidak menumpuk |
| `situs/lancar.mjs` | Gambar per detik dan tugas panjang. Jalankan sendirian |
| `situs/swagger.mjs` | `/api-docs`: buat, ubah, hapus dengan id otomatis. Hanya server uji |
| `situs/komentar.mjs` | Komentar dari form sampai database, termasuk yang harus ditolak. Hanya server uji |
| `situs/semua-halaman.mjs` | Enco di semua halaman, PC dan HP: tampil, tidak menutupi isi, balon di layar, menjawab |
| `situs/akses-swagger.mjs` | Siapa yang boleh membuka `/api-docs`, dan kembalinya sesudah login |
| `situs/tema.mjs` | Tangkapan layar pada tanggal dan jam tertentu |
| `situs/santai.mjs` | Gerak yang dilakukan Enco sendiri: selingan di ilustrasi, jalan-jalan di dashboard saat sepi |
| `situs/sentuh.mjs` | Tombol menu HP, form masukan, dan orang di mode gedung benar-benar bisa ditekan |
| `situs/main.mjs` | Enco di kepala halaman: ditekan, diajak main, papan ketik, sentuh |
| `rilis/naik.py` | Menaikkan versi di semua berkas sekaligus |
| `rilis/salin.sh` | Menyalin commit baru ke repo cermin yang riwayatnya berbeda, tanpa push paksa. Dipakai juga oleh `.github/workflows/mirror.yml` tiap 30 menit |

## Contoh

```bash
export PLAYWRIGHT=../alat/node_modules/playwright-core/index.mjs

# Pose baru: ubah model.js, lalu lihat. Garis merah = tempat kaki berpijak
node .agents/tools/enco/studio.mjs lihat "balon:balon,petik:gitar:.2,rebahan::.5" pose.png

# Gerak baru untuk ilustrasi: tambahkan namanya di enco/gerak.json
node .agents/tools/enco/studio.mjs rekam balloon,guitar ../rekaman
python .agents/tools/enco/susun.py gerak ../rekaman ../hasil balloon,guitar

# Hiasan hari besar. Skala 1.25 = ukuran situs
blender -b --factory-startup -P .agents/tools/kampus/musim.py -- ../render 1.25 merdeka lebaran
python .agents/tools/kampus/pasang.py hias ../render client/public/assets/musim/2

# Situs hasil build harus sudah menyala
ALAMAT=http://localhost:5055 node .agents/tools/situs/nangkring.mjs hp berita,karya
ALAMAT=http://localhost:5055 node .agents/tools/situs/interaksi.mjs hp ,berita,EncoderStore
ALAMAT=http://localhost:5055 node .agents/tools/situs/interaksi.mjs pc berita babak
node .agents/tools/situs/tema.mjs 2027-08-17,16,berita,merdeka 2027-03-10,19,,lebaran,hp
```

## Uji yang perlu masuk

Jalankan situs dengan database lokal, isi dengan `npx tsx db/seed.ts`, lalu masuk lewat peramban. Salin isi header `Cookie` tiap akun ke berkas JSON **di luar repo** dan tunjuk dengan env `SESI`:

```json
{ "owner": "<cookie>", "medinfo": "<cookie>" }
```
