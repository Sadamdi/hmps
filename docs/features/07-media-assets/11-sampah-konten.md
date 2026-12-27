# Sampah konten

**Status**: Active | **Category**: media assets | **Halaman**: `/dashboard/sampah` (situs utama dan komunitas)

Yang dihapus tidak langsung hilang. Dikembalikan berarti muncul lagi di tempat semula, bukan hanya berkasnya yang kembali ke server.

## Yang tercatat

| Kejadian | Saat dikembalikan |
|----------|-------------------|
| Berita, galeri, event (beserta sub-event), karya, atau pengurus dihapus | Isinya kembali utuh dengan ID, alamat, dan status terbit yang sama. Alamat yang sudah dipakai isi lain diberi akhiran `-2` |
| Tahun event atau periode pengurus dihapus | Semua isinya ikut kembali |
| Gambar atau lampiran dicopot dari berita, galeri, atau event | Terpasang lagi di urutan semula. Gambar di dalam tulisan dicari tempatnya dari kalimat di sekitarnya; bila kalimatnya sudah tidak ada, dipasang di akhir |
| Sampul atau foto pengurus diganti | Yang lama terpasang, penggantinya pindah ke Sampah, jadi bisa ditukar bolak-balik |

Produk toko punya daftar terhapusnya sendiri di halaman Toko. Karya yang dihapus mahasiswanya sendiri tidak tercatat, karena itu keputusan pemiliknya.

## Siapa yang bisa

| Peran | Melihat dan mengembalikan | Hapus permanen |
|-------|---------------------------|----------------|
| Pembuat isi | Miliknya sendiri, sesuai izin hapus atau ubah yang ia punya | Tidak |
| Pemegang `*.delete_others` / `*.edit_others` | Semua di menu itu | Tidak |
| `karya.manage`, `organization.manage_members`, `organization.manage_periods`, `events.years_admin` | Karya, pengurus, periode, tahun | Tidak |
| Owner | Semuanya, termasuk siapa yang menghapus dan kapan | Ya |

Isi yang dihapus memakai izin hapus; gambar yang dicopot memakai izin ubah. Catatan yang tidak boleh dilihat dijawab 404. Sampah komunitas ada di database komunitasnya sendiri.

## Aturan

1. Catatan disimpan **sebelum** penghapusan. Bila gagal disimpan, permintaan hapus ditolak (503) dan tidak ada yang terhapus.
2. Induk dulu: gambar menunggu beritanya, sub-event menunggu event induknya, event menunggu tahunnya. Pesannya menyebutkan apa yang harus dikembalikan dulu.
3. Pengembalian tidak mengirim notifikasi ulang.
4. Masa simpan dan nyala/matinya sama dengan [pembersihan berkas](./07-asset-cleanup-service.md): bawaan 30 hari.
5. Gambar yang dipasang lagi dengan tangan hilang sendiri dari Sampah.

## API

| Method | Endpoint | Hasil |
|--------|----------|-------|
| GET | `/api/recycle?kind=&page=` | daftar sesuai izin, 30 per halaman |
| GET | `/api/recycle/:id/picture` | gambar kecil, hanya untuk yang boleh melihat catatannya |
| POST | `/api/recycle/:id/restore` | kembalikan; 409 bila induknya masih terhapus, 410 bila berkasnya sudah tidak ada |
| DELETE | `/api/recycle/:id` | hapus permanen, owner |

Komunitas: `/api/c/:slug/recycle`.

## Menambah jenis isi baru

Tambahkan satu entri di `KINDS` (`server/services/recycle-bin.ts`) berisi koleksi, letak medianya, dan izinnya, lalu daftarkan alamatnya di `recycled` (`server/routes.ts`). Handler hapus dan ubahnya tidak perlu disentuh.

## Uji

`UJI_DATABASE_URL=<PostgreSQL uji di komputer sendiri> npx tsx ops/verify/verify-recycle-bin.mts` (29 pemeriksaan).
