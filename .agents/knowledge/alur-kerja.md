# Alur kerja

Berlaku untuk setiap unit kerja. Yang kecil boleh cepat, tetapi tidak ada langkah yang dilewati diam-diam: tulis bila sesuatu tidak dikerjakan.

## 1. Pahami

1. Baca `AGENTS.md`, SOP yang terkait, dan dokumen fiturnya di `docs/features/`.
2. Baca kode yang berjalan sekarang. Dokumen bisa tertinggal; kode yang benar.
3. Pecah permintaan menjadi daftar. Permintaan tambahan di tengah jalan ikut masuk daftar, bukan menggantikannya.
4. Tentukan yang tersentuh: izin, komunitas, unggahan, SEO, HP, tampilan lama, data yang sudah tersimpan.

## 2. Rencanakan

- Perubahan besar atau mengubah selera tampilan: tunjukkan contoh dulu, baru dipasang.
- Yang bisa diputuskan dari kode atau aturan proyek tidak perlu ditanyakan.
- Yang selalu menunggu izin pemilik: menghapus data, mengubah server produksi, mengganti database, mengganti riwayat git.

## 3. Kerjakan

- Pakai pola dan komponen yang sudah ada. Pengaturan baru masuk `settings.uiConfig` supaya bisa diatur dari dashboard.
- Validasi dan izin diperiksa di server; dashboard hanya menyembunyikan tombolnya.
- Teks untuk pengunjung: Indonesia yang sederhana. Istilah teknis tidak bocor ke layar.
- Tidak ada nama penyedia, kunci, alamat server, atau data orang di kode dan dokumen.

## 4. Buktikan

Pemeriksaan tipe saja tidak cukup. Jalankan hasil build dan pakai fiturnya:

| Yang diperiksa | Kapan |
|----------------|-------|
| `npm run check` dan `npm run build` | Selalu |
| PC (1366 px) dan HP (390 px, sentuh) | Setiap perubahan tampilan |
| Terang dan gelap, pagi sampai malam, tema musiman | Ilustrasi dan warna |
| Gerak dikurangi (`prefers-reduced-motion`) | Setiap animasi |
| Tamu, pengurus tanpa izin, pemilik izin, owner | Setiap fitur dashboard |
| Situs utama dan satu komunitas | Setiap fitur yang memakai data komunitas |
| Isian salah, jaringan putus, data kosong | Setiap formulir dan daftar |
| Data lama yang belum punya kolom baru | Setiap perubahan pengaturan atau model |

Alatnya di [`tools/situs`](../tools/README.md). Uji memakai database lokal, tidak pernah database produksi. Yang tidak sempat diuji ditulis apa adanya di catatan rilis.

## 5. Catat

- Dokumen fitur, SOP, dan API yang berubah (tabelnya di `docs/SOP/11-documentation-maintenance.md`).
- Satu unit kerja selesai = satu kenaikan versi dengan catatan rilis.
- Kesalahan yang memakan waktu masuk [`jebakan.md`](./jebakan.md).

## 6. Rilis dan periksa lagi

1. Baca diff sendiri: rahasia, jalur pribadi, berkas unggahan, sisa kode uji.
2. Commit dengan jalur yang disebut satu per satu, identitas pemilik repo, tanpa atribusi AI.
3. Push ke `main` memicu deploy otomatis; sekitar 3 sampai 5 menit situs menampilkan halaman pemeliharaan.
4. Buka situs asli di ukuran PC dan HP, hanya melihat, tidak menyimpan apa pun.
5. Laporkan: apa yang berubah, apa yang diuji, apa yang belum, dan keputusan yang ditunggu.
