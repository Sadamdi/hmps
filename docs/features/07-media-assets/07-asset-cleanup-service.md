# Pembersihan berkas yang tidak dipakai

**Status**: Active | **Category**: media assets

Berkas yang dihapus dari situs tidak langsung hilang. Ia pindah ke tempat sampah, bisa dikembalikan, lalu dihapus permanen setelah masa simpannya habis (bawaan 30 hari).

## Alur

1. **Dihapus lewat dashboard** (berita, galeri, event, toko, banner, karya): berkasnya dipindah ke `.media-trash/<tanggal>/<jalur asal>`. Folder itu di luar `uploads/`, jadi tidak bisa dibuka dari luar, dan tidak masuk git.
2. **Pemeriksaan harian pukul 04:20 WIB**: berkas yang namanya tidak ada di database mana pun, di kode, maupun di hasil build ikut dipindah.
3. **Dirujuk lagi** (misalnya setelah cadangan database dipulihkan): berkas di tempat sampah kembali sendiri ke tempat asalnya.
4. **Lewat masa simpan**: dihapus permanen.

## Yang diperiksa

- Database situs utama, semua komunitas termasuk yang nonaktif, dan salinan `undo_` dari pemulihan cadangan. Koleksi catatan teknis (kunjungan, aktivitas, keamanan, `fileuploads`) dilewati karena menyebut berkas tanpa memakainya.
- Folder `uploads/` serta `attached_assets/{benner,community,general,organization,content,filosofi}`. Tidak termasuk `uploads/{_quarantine,og-cache,prodi,temp*}` dan aset tetap `attached_assets/{3d,fonts,templates}`.
- Berkas berumur kurang dari 7 hari tidak disentuh: bisa jadi beritanya belum disimpan.
- Salinan folder ganda (`uploads/uploads/x` saat `uploads/x` ada) dibuang kecuali jalur gandanya memang dirujuk.

## Pengaman

- Satu koleksi saja gagal dibaca: tidak ada yang dipindah.
- Lebih dari 35% berkas (minimal 50) tampak tidak dipakai: berhenti, dianggap salah baca. Pesannya tampil di dashboard.
- Jadwal harian hanya jalan di produksi.
- Skrip deploy mencatat media yang sudah dihapus di server sebelum `git reset`, lalu menghapusnya lagi. Tanpa itu berkas muncul kembali dari GitHub.

## Dashboard

Halaman Sampah, kartu **Penyimpanan Sampah**. Hanya owner situs utama. Yang tampil di daftarnya hanya berkas lepas; berkas milik isi yang dihapus dikembalikan bersama isinya, lihat [Sampah konten](./11-sampah-konten.md). Isinya: nyala/mati, masa simpan 1 sampai 365 hari, periksa sekarang, daftar berkas, dan tombol kembalikan.

## API

| Method | Endpoint | Body | Hasil |
|--------|----------|------|-------|
| GET | `/api/assets/trash` | | ringkasan dan 200 berkas terbaru |
| PUT | `/api/assets/trash` | `{ enabled?, days? }` | ringkasan baru |
| POST | `/api/assets/trash/run` | | periksa sekarang; 409 bila pengaman menghentikannya |
| POST | `/api/assets/trash/restore` | `{ keys: string[] }` | kembalikan berkas pilihan |
| POST | `/api/store/admin/uploads/cleanup` | `{ urls }` | hapus unggahan toko yang batal dipakai |

## Sumber

- `server/lib/media-trash.ts`: pindah, daftar, kembalikan, hapus permanen
- `server/services/media-cleanup.ts`: pencarian berkas tak terpakai, pengaturan (koleksi `mediacleanup`)
- `server/routes/media-trash.ts`, `client/src/components/dashboard/media-trash-card.tsx`
- `ops/deploy-server.sh`

Kode yang menghapus unggahan memakai `trashPath()`, bukan `fs.unlink`.

## Uji

`UJI_DATABASE_URL=<PostgreSQL uji di komputer sendiri> npx tsx ops/verify/verify-media-trash.mts` (15 pemeriksaan, memakai folder dan database sementara).
