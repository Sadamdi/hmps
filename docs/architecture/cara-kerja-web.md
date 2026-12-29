# Cara Kerja Web

Mulai dari sini bila kamu pengurus baru atau AI agent yang baru membuka repo ini. Halaman ini menjelaskan keseluruhannya; tautannya menuju penjelasan lengkap tiap bagian.

## Dalam satu menit

Satu aplikasi Node.js melayani semuanya: situs publik, dashboard pengurus, toko, Karya Mahasiswa, dan situs tiap komunitas. Peramban mengunduh aplikasi React, lalu React meminta data ke `/api/...`. Data disimpan di PostgreSQL, gambar di folder `uploads/`.

```mermaid
flowchart LR
  P[Pengunjung dan pengurus] --> N[Nginx]
  N --> S[Express: server/index.ts]
  S --> K[Penjaga: batas laju, header, saringan masukan]
  K --> T{Alamatnya /api/c/slug?}
  T -- ya --> TK[Database komunitas itu]
  T -- tidak --> TU[Database himpunan]
  S --> H[HTML untuk mesin pencari]
  S --> U[uploads/ dan attached_assets/]
```

## Siapa saja yang memakai

| Orang | Masuk lewat | Cookie | Yang bisa dilakukan |
|-------|-------------|--------|---------------------|
| Pengunjung | tidak perlu masuk | tidak ada | membaca, berkomentar, memberi masukan, mengobrol dengan Enco |
| Pengurus | `/login` | `authToken` | menurut perannya, lihat di bawah |
| Pembeli | toko | `buyerToken` | keranjang, pesanan, ulasan |
| Mahasiswa | Karya Mahasiswa | `studentToken` | mengirim karya, meminta shortlink |

Satu orang bisa menautkan ketiga akunnya. Rincian: [`docs/features/01-auth-access`](../features/01-auth-access/).

**Izin pengurus** dihitung server dari tiga lapis, berurutan: izin peran, izin divisi, lalu pengecualian untuk orang itu. Menyembunyikan tombol di dashboard bukan pengaman; tiap endpoint memeriksa izinnya sendiri.

## Dari menekan tombol sampai tersimpan

Contoh: pengurus menerbitkan berita.

1. `client/src/pages/dashboard/berita.tsx` mengirim `POST /api/berita`.
2. `server/index.ts` menjalankan penjaga (batas laju, saringan masukan), lalu menentukan ini situs himpunan atau komunitas.
3. `server/routes.ts` memeriksa sesi (`authenticate`), izin (`requirePermission`), dan isian.
4. Gambarnya diperkecil menjadi WebP oleh `server/image-processor.ts` dan disimpan di `uploads/`.
5. Beritanya disimpan lewat `resolveStorage(req)`: `server/main-storage.ts` untuk himpunan, `server/tenant-storage.ts` untuk komunitas.
6. `server/services/public-content-notify.ts` mengabari yang berlangganan, dan mesin pencari diberi tahu.
7. Halaman publik memuat data baru lewat React Query.

Fitur lain berjalan dengan urutan yang sama. Yang berbeda hanya berkas rutenya.

## Bagian-bagiannya

| Bagian | Halaman | Kode server | Dokumen |
|--------|---------|-------------|---------|
| Berita, galeri, event | `/berita`, `/library`, `/events` | `server/routes.ts` | [02](../features/02-public-content/), [03](../features/03-events-library/) |
| Profil, kepengurusan, prodi | `/profil`, `/kelembagaan`, `/prodi` | `server/routes.ts`, `server/services/prodi-*.ts` | [04](../features/04-organization-prodi/) |
| Komunitas | `/<slug>/...` | `server/tenant-storage.ts` | [05](../features/05-community-tenant/), [multi-tenant](multi-tenant.md) |
| Toko | alamat toko di Settings | `server/routes/store.ts`, `buyer.ts` | [06](../features/06-store-toko/) |
| Komentar dan masukan | di semua halaman isi | `server/routes/comments.ts`, `feedback.ts` | [08](../features/08-collaboration-feedback/) |
| Chat Enco dan notifikasi | tombol kanan bawah, lonceng | `server/routes/chat.ts`, `notifications.ts` | [09](../features/09-ai-notifications/) |
| Karya Mahasiswa | halaman karya dan ruang mahasiswa | `server/routes/karya.ts` | [13](../features/13-karya-mahasiswa/) |
| Ilustrasi kampus dan Enco | semua halaman publik | hampir seluruhnya di peramban | [14](../features/14-ilustrasi-maskot/) |

Letak berkas yang lebih rinci: [`.agents/knowledge/peta-proyek.md`](../../.agents/knowledge/peta-proyek.md).

## API

- **Mencoba**: masuk sebagai pengurus, lalu buka `/api-docs` (owner, admin, ketua, wakil, Medinfo). Tiap endpoint sudah berisi contoh; buka satu, tekan **Execute**. Cara lengkap: [swagger-guide](../api/swagger-guide.md).
- **Membaca daftarnya**: [daftar-endpoint](../api/daftar-endpoint.md) memuat semua endpoint, kegunaan, siapa yang boleh, dan letak kodenya.
- **Alamat komunitas** sama, dengan awalan `/api/c/<slug>/`. Toko himpunan di `/api/store`.
- **Menambah endpoint**: tulis rutenya, tambah satu baris di `ops/openapi/catalog.mts`, jalankan `build.mts`. Pemeriksaan di GitHub gagal bila langkah ini terlewat.

## Data

- Database utama ada di server yang sama dengan aplikasinya. Tiap komunitas punya ruang datanya sendiri.
- Kode memanggil data lewat model di `db/models.ts`; lapisan `db/pg` menerjemahkannya menjadi SQL. Tidak ada SQL yang ditulis langsung di fitur.
- Isinya disalin ke database cadangan di cloud tiap jam, ditambah snapshot bulanan. Cara memulihkan: [`ops/README.md`](../../ops/README.md).
- Yang dihapus pengurus masuk **Sampah** selama 30 hari sebelum hilang selamanya.

## Yang berjalan sendiri

Semuanya di `server/index.ts`, bagian `cron.schedule`.

| Kapan | Apa |
|-------|-----|
| Tiap 15 menit | Menghitung statistik pengunjung |
| Tiap jam | Menyalin database ke cadangan, menyegarkan pengumuman prodi, mengurus pesanan yang belum dibayar |
| Tiap hari | Mengambil unggahan media sosial untuk himpunan dan komunitas, memeriksa database cadangan, membersihkan unggahan yang tidak dipakai, memastikan snapshot bulan ini ada, mengingatkan pesanan yang menunggu |
| Tiap bulan | Snapshot database, sinkron penuh data prodi |

## Dari komputer ke situs asli

1. `npm run dev`, lalu buka alamat yang muncul.
2. Periksa: `npm run check` dan `ops/verify/run-all.ps1`.
3. Naikkan versi dan tulis catatan rilis ([SOP 11](../SOP/11-documentation-maintenance.md)).
4. Push ke `main`. Server mengambil, membangun, dan menyalakan ulang sendiri dalam satu sampai dua menit ([SOP 07](../SOP/07-deployment.md)).
5. GitHub menjalankan pemeriksaan (`check.yml`), membuat Release, dan menyalin ke repo cermin.

## Bila ada masalah

| Gejala | Mulai dari |
|--------|------------|
| Halaman galat atau putih | Dashboard, bagian Bug Otomatis: galat dari server dan peramban tercatat di sana |
| Situs lambat, 429, atau 5xx | [SOP 14](../SOP/14-performa-dan-diagnosa-produksi.md) |
| Pengurus tidak bisa membuka sesuatu | Izin peran, divisi, lalu pengecualian orangnya |
| Endpoint menolak permintaan | Jalankan contohnya di `/api-docs` dan bandingkan isinya |
| Pernah terjadi sebelumnya? | [`.agents/knowledge/jebakan.md`](../../.agents/knowledge/jebakan.md) |

## Yang tidak ada di repo

Kunci, sandi, alamat server, kepribadian chat, dan nama model AI ada di berkas `.env` server. Unggahan dan cadangan database juga tidak ikut. Mintalah ke pemilik proyek; jangan pernah menulisnya di kode atau dokumen.
