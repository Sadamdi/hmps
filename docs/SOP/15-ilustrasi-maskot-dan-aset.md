# SOP 15 — Ilustrasi, Maskot, dan Pembuatan Aset

Berlaku untuk ilustrasi kampus, Enco (3D dan di dalam ilustrasi), tema musiman, dan pembuka situs. Fiturnya dijelaskan di [`docs/features/14-ilustrasi-maskot`](../features/14-ilustrasi-maskot/00-README.md), alatnya di [`.agents/tools`](../../.agents/tools/README.md).

## Aturan yang tidak boleh dilanggar

1. Model dan baju Enco tidak diubah. Yang boleh ditambah: pose, benda yang dipegang, dan topi.
2. Bangunan mengikuti kampus UIN Malang yang sebenarnya.
3. Semua ilustrasi memakai `useSky()`: pagi, siang, sore, atau malam menurut jam pengunjung. Tiap gambar punya versi siang dan malam.
4. Enco tidak menutupi tulisan, tombol, isian, dan foto. Bila tidak ada tempat, ia mengecil, mengintip, atau mundur ke pojok.
5. Setiap gerak berhenti bila pengunjung meminta gerak dikurangi, dan gambar bergerak tidak diunduh saat hemat data.
6. Hari khidmat (`calm`) tampil tanpa permainan, letupan, dan kembang api.
7. Semua yang tampil bisa diatur atau dimatikan dari dashboard, dengan izin yang diperiksa server.
8. Aset pihak ketiga hanya yang berlisensi CC0 atau buatan sendiri; sumbernya dicatat di catatan rilis.
9. `design/`, berkas `.blend`, dan rekaman mentah tidak di-commit. Yang di-commit: gambar jadi dan alat pembuatnya.

## Setiap ada halaman, komponen, atau aset baru

Enco menemukan elemen baru sendiri, jadi biasanya tidak ada kode yang perlu ditambah. Yang wajib dilakukan:

| Yang baru | Yang dilakukan |
|-----------|----------------|
| Halaman atau rute | Tambahkan satu baris di `PAGE_KINDS` (`mascot/scene-lines.ts`) dengan `id` baru, lalu dialognya di `PAGE_TALKS` (`mascot/play-lines.ts`). Typecheck menolak `id` tanpa dialog. Tanpa baris ini Enco memakai bahan umum |
| Foto melayang, stiker, gambar bergerak | Tidak perlu apa-apa. Bila tepinya tidak terbaca (tanpa latar, garis, atau gambar), beri `data-enco-perch` |
| Elemen yang tidak boleh diinjak (peta, papan main, tanda tangan) | Beri `data-enco-skip` |
| Tombol atau panel melayang baru | Pakai kelas `fixed`; Enco menghindarinya. Periksa ia tidak berhenti di atasnya |
| Bagian dengan isi khas (daftar beasiswa, video, orang) | Biasanya dikenali sendiri. Periksa dengan `interaksi.mjs <alat> <halaman> benda`; bila tidak, beri `data-enco-thing="<jenis>"` atau tambahkan jenisnya di `things.ts` |
| Perubahan di jendela chat | Kabarkan lewat `tellChat()`, lalu uji `chat.mjs` |
| Permainan atau obrolan baru | Tambah baris di `play-lines.ts`, atau babak baru di `turns` (`play.ts`) dan namanya di `interaksi.mjs` |

Lalu uji:

```bash
npx tsx ops/verify/verify-enco-play.mts
ALAMAT=http://localhost:5055 node .agents/tools/situs/interaksi.mjs pc <halaman>
ALAMAT=http://localhost:5055 node .agents/tools/situs/interaksi.mjs hp <halaman>
```

Baris pertama juga berjalan sendiri di GitHub setiap push ke `main` (`.github/workflows/check.yml`). `penuh` pada menaiki hiasan bukan galat: halaman itu tidak punya tempat yang lapang di layar itu.

## Menambah pose atau benda Enco

1. Tulis posenya di `POSE` (`mascot/model.js`): fungsi waktu yang mengembalikan letak tangan, kaki, badan, kepala, kelopak, dan paruh. Yang tidak ditulis memakai pose berdiri.
2. Benda baru: gambar bentuknya di `props.js` dan daftarkan di `BENDA` dengan letak dan titik pegang.
3. Lihat hasilnya dengan `studio.mjs lihat` dari beberapa arah. Periksa tangan benar-benar menggenggam dan kaki di garis merah.
4. Daftarkan di `shared/enco-moves.ts` dengan nama, lama, dan kelompoknya. Setelah itu adegan otomatis dan editor adegan di dashboard langsung memakainya.
5. Cocok untuk halaman tertentu? Tambahkan ke `acts` di `scene-lines.ts`.

## Menambah gerak untuk Enco di ilustrasi

1. Daftarkan di `.agents/tools/enco/gerak.json`, rekam dengan `studio.mjs rekam`, susun dengan `susun.py gerak`.
2. Sambungannya harus `ok`. Bila `KASAR`, samakan kecepatan ayunan di posenya.
3. Salin ke `world/img/enco/<nama>.webp` dan `world/img/enco/move/<nama>.webp`.
4. Tambahkan namanya di `POSES` dan `POSE_LABEL` (`shared/world.ts`) dan pasangannya di `NEAR` (`enco-art.ts`). Tinggi `k` di luar 0,93 sampai 1,08 dicatat di `TALL`.

## Menambah tempat atau hiasan

1. Bangunan dibuat dari balok, tabung, dan bola di `kampus/bentuk.py` dan `cerita.py`; hiasan hari besar di `hias.py` dan `musim.py` (fungsi `<nama>_a` dan `<nama>_b`).
2. Render siang dan malam, lalu `pasang.py`. Kamera, garis tanah, dan lebarnya sama untuk semua petak, jadi hasilnya langsung menyambung.
3. Tempat baru: `PLACES`, `PLACE_LABEL` (`shared/world.ts`), dan `PLACE_POSE` (`poses.ts`).
4. Hiasan yang berubah memakai folder `assets/musim/<nomor baru>`.

## Menambah hari besar

1. Satu baris di `SEASONS` (`shared/seasons.ts`): nama, hiasan, topi, butiran, ucapan, kalimat Enco, dan aturan tanggalnya.
2. Tanggal tetap memakai `day()`. Yang mengikuti bulan dihitung di `.agents/tools/kalender/hitung.mjs`. Yang mengikuti kampus memakai `{ campus: ... }`.
3. Tanggal resmi yang baru keluar (SKB libur nasional, SK kalender akademik) ditambahkan ke daftar uji, lalu kedua alat kalender dijalankan.

## Pemeriksaan sebelum rilis

- [ ] `npx tsx .agents/tools/kalender/uji.ts` benar semua
- [ ] `situs/nangkring.mjs pc` dan `hp` di halaman yang berubah
- [ ] `situs/tema.mjs` untuk siang, malam, dan satu tema
- [ ] Terang dan gelap, gerak dikurangi, situs komunitas
- [ ] Ukuran gambar: gerak Enco di bawah 170 KB, petak di bawah 60 KB
