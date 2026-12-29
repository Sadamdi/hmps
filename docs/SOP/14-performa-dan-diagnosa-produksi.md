# SOP 14 — Performa, Alur Muat, dan Diagnosa Produksi

Catatan serah terima untuk AI agent dan tim lain. Kondisi per v4.82.4 (29 November 2026).

## 1. Aturan yang tidak boleh dilanggar

| Aturan | Alasan |
|--------|--------|
| Middleware yang berjalan di setiap permintaan tidak boleh membaca dokumen `settings` secara penuh. Pakai `.select(...)` dan cache. | Dokumen `settings` utama sekitar 265 KB (`socialFeedCache` sekitar 230 KB). `findOne()` penuh di produksi 2,7 detik, satu isian 37 ms. |
| Jangan hapus preload gambar hero di `client/index.html` dan `DEFAULT_IMAGE_URL` di `use-app-loading.ts` tanpa mengukur ulang. | Dihapus di v4.82.0, waktu tampil gambar utama di HP memburuk, dipulihkan di v4.82.1. |
| Ukur sebelum dan sesudah, di server yang sama. | Angka LCP naik turun antar percobaan dan dipengaruhi kecepatan server. |

## 2. Alur animasi muat

| Situasi | Yang tampil |
|---------|-------------|
| Beranda, pertama kali di satu tab | `LoadingScreen` (bisa dilewati), lalu intro hero |
| Refresh beranda di tab yang sama | Tanpa layar pembuka (`sessionStorage` `app-loaded`) |
| Halaman lain, kode belum terunduh | `RouteLoadingFallback`: garis progres dan navbar |
| Pindah halaman | View Transition (`lib/page-transitions.ts`), navbar tunggal (`navbar-store.ts` + `NavbarHost`) tetap. `html[data-vt]` bernilai `dash` (hanya isi dashboard) atau `page` (seluruh halaman), dan penampung muat diberi `data-route-loading` |
| Dashboard | Sidebar dan header tetap, hanya isi yang memuat |

- `LoadingScreen` bisa dipasang dua kali (fallback rute, lalu beranda); bilahnya dilanjutkan lewat `sharedProgress`.
- Jangan membuat kerangka kotak generik untuk pemuatan halaman; bentuknya tidak sama dengan isi halaman.

## 3. Beranda dibangun bertahap

- `components/public/lazy-block.tsx`: dua blok pertama langsung, sisanya saat berjarak 900 px. Blok di luar layar diberi `data-offscreen` (animasi dijeda).
- Gulir ke bagian lewat `lib/scroll-to-section.ts`; helper memasang semua blok (`hmps:mount-all`) dan mengoreksi posisi sampai 7 detik atau sampai pengguna menggulir sendiri.
- AI chat diimpor dari `components/public/ai-chat-lazy.tsx`.
- Versi kecil gambar: `/thumb/<lebar>/...`. Nginx dipasang `ops/apply-nginx-thumb.sh` saat deploy.
- Gambar karya dari luar (GitHub, pratinjau tautan) lewat `/thumb/karya/...` dan disimpan di `.cache/karya`. Server hanya mengunduh `https` dari alamat publik yang memang tersimpan di karya tayang. Bila gagal, kartu kembali ke gambar aslinya.
- Pembuka situs (`services/site-intro.ts`) disisipkan ke HTML, tidak menunggu bundel aplikasi. HTML disimpan dua menit, jadi perubahan pembuka tampil paling lama dua menit setelah disimpan.

## 4. Masuk Karya TI

`GET /api/karya/auth/access` mengembalikan `staff` untuk pengurus tanpa sesi pembeli. Pengurus tidak boleh diarahkan ke `/login` (di sana dipantulkan ke dashboard). Layar penjelasan ada di `components/karya/student-access-gate.tsx`.

## 5. Cara mendiagnosa server lambat

Akses SSH produksi ada di `docs/ops/README.md` (lokal, tidak di-commit). Semua langkah berikut hanya membaca.

1. Ukur dari dalam server: `curl -s -o /dev/null -w "%{time_starttransfer}" http://127.0.0.1:5000/api/tidak-ada`. Bila lambat juga, masalahnya di aplikasi, bukan Cloudflare atau Nginx.
2. Jeda tetap dan CPU rendah berarti aplikasi menunggu I/O. Log `[express] ... in 1ms` hanya mengukur bagian setelah middleware keamanan.
3. `tcpdump -nn -q -i any port 27017` saat mengirim satu permintaan menunjukkan query yang lama dijawab.
4. Ukur query yang dicurigai di basis data aplikasi (nama DB dari `DATABASE_NAME` atau URI), jangan di DB default.

Deploy: push ke `main` memicu `ops/deploy-server.sh`. Perubahan docs saja tidak mematikan aplikasi. Selama build, halaman pemeliharaan menjawab 503. `pm2` tersedia setelah `source ~/.nvm/nvm.sh`.

## 6. Hasil ukur produksi

| Ukuran | 4.81.0 | 4.82.0 | 4.82.2 |
|--------|--------|--------|--------|
| PC jeda muat | 655 ms | 122 ms | 154 ms |
| PC gambar utama tampil | 5,4 dtk | 7,6 dtk | 3,7 dtk |
| HP jeda muat (CPU 4x) | 4448 ms | 1022 ms | 1876 ms |
| HP gambar utama tampil | 4,7 dtk | 7,2 dtk | 3,0 dtk |
| Respons aplikasi | tidak diukur | lebih dari 3 dtk (diukur setelah rilis) | sekitar 0,4 dtk |

`/api/events/active-home` (waktu sampai byte pertama, median):

| Titik ukur | Sebelum 4.82.4 | 4.82.4 |
|------------|----------------|--------|
| Dari luar (domain publik) | 3,69 dtk | 1,70 dtk |
| Dari dalam server (port 5000) | 3,00 dtk | 1,27 dtk |

## Database lokal dan cermin ke cloud

- Database utama adalah PostgreSQL di server sendiri (hanya 127.0.0.1). Cermin tiap jam dan snapshot bulanan ada di database cloud (`DATABASE_BACKUP_URL`).
- Satu database aplikasi = satu schema (situs utama dan tiap komunitas terpisah). Satu koleksi = satu tabel berisi `seq`, `id`, dan `doc`.
- Server baru: `bash ops/local-db/setup.sh`, salin isi `/root/.hmps-db.env` ke `.env`, lalu pulihkan dari cadangan.
- Sinkron sekarang: `npx tsx ops/local-db/sync-now.mts`. Uji pulih: lihat di bawah.
- PC: `ops\\local-db\\pc.ps1 start|stop|status`, alamat `postgres://hmps@127.0.0.1:5433/postgres` (memakai program PostgreSQL yang sudah terpasang, data terpisah).
- Produksi (hanya dari server atau terowongan SSH): `ssh -p <port> -L 55432:127.0.0.1:5432 root@<server>`; sandi ada di `.env` server.
- Cek: `systemctl status postgresql`, dan log `[DbSync]` di `pm2 logs hmps-app` (tiap jam menit 0; statistik/log tiap 6 jam).
- Denyut harian 05.10 WIB (`server/services/db-heartbeat.ts`): koneksi baru ke database utama dan cadangan, tulis, baca, hapus. Menjaga database cloud tidak dijeda. Gagal 4 kali = email. Coba sekarang: `npx tsx ops/local-db/heartbeat.mts`.
- Kueri lambat: `select query, state, now() - query_start from pg_stat_activity where state <> 'idle'`.
- Cermin ditolak bila sumber menyusut lebih dari separuh. Periksa database lokal dulu; jangan paksa.
- **Uji pulih** (tidak menyentuh data aktif): `npx tsx ops/local-db/restore.mts cadangan` atau `YYYY_MM`. Isi setiap koleksi dicocokkan.
- **Pulihkan sungguhan** saat dashboard tidak bisa dibuka: `pm2 stop hmps-app himatif-banner`, `npx tsx ops/local-db/restore.mts cadangan --ya`, `pm2 start hmps-app himatif-banner`. Batalkan dengan `restore.mts undo --ya`. Pilih cermin untuk data terbaru; pilih snapshot bulanan bila data yang salah sudah ikut tersalin ke cermin.
- **RAM server sempit dan tanpa swap.** Jangan menyalin data besar atau membangun saat `hmps-app` hidup; hentikan dulu aplikasinya.

## 7. Pekerjaan yang masih terbuka

- `/api/events/active-home` masih sekitar 1,3 detik di server. Pembacaan koleksi `events` per tahun memakan 350 sampai 640 ms per query (52 sampai 62 KB per query, deskripsi lengkap ikut terkirim), induk lalu anak berurutan. Jawabannya sekitar 330 KB. Pertimbangkan proyeksi deskripsi atau cache; keduanya perlu cek pemakaian di frontend. Penulis per item masih dipakai di daftar `/api/events`, berita, dan library.
- `socialFeedCache` dan `socialFeedLogs` tersimpan di dokumen `settings`, sehingga setiap `storage.getSettings()` ikut berat. Pertimbangkan dipisah atau diproyeksikan.
- Belum diuji dengan akun asli: layar Karya TI untuk pengurus di produksi, daftar dan integrasi dengan Google.
