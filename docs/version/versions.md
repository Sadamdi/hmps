# HMPS Versions

**Current version:** `5.8.0`  
**Policy:** setiap selesai satu unit kerja, bump SemVer dan tulis release note **lengkap** dari [version-template.md](./version-template.md).

## Structure

```text
docs/version/
├── versions.md
├── version-template.md
├── changelogs/CHANGELOG.md
└── release/X.Y.Z.md
```

## How to bump

1. MAJOR / MINOR / PATCH sesuai SOP 11.
2. Salin template → `release/<new>.md` — **isi semua section**, jangan ringkas.
3. Update Current di file ini + changelog.
4. Sync `package.json` + `docs/openapi.json` `info.version`.
5. Update feature/API docs bila behavior berubah.

## All versions

| Version | Date | Title | Bump | Commits | Status |
|---------|------|-------|------|---------|--------|
| [`5.8.0`](./release/5.8.0.md) | 2027-01-01 | Beranda ringkas dan serasi | MINOR | 1 | **Current** |
| [`5.7.0`](./release/5.7.0.md) | 2027-01-01 | Kebijakan privasi, ketentuan layanan, login Google beralamat situs sendiri | MINOR | 1 |  |
| [`5.6.0`](./release/5.6.0.md) | 2026-12-29 | Kabar Prodi, YouTube, dan Instagram otomatis, dan semua format jawaban AI | MINOR | 1 |  |
| [`5.5.0`](./release/5.5.0.md) | 2026-12-29 | Enco tahu isi yang ia tunjuk, dan jawaban chat berformat | MINOR | 1 |  |
| [`5.4.1`](./release/5.4.1.md) | 2026-12-29 | Alat uji Enco lebih teliti | PATCH | 1 |  |
| [`5.4.0`](./release/5.4.0.md) | 2026-12-29 | Enco ciluk ba, ingat semuanya, dan ikut di setiap obrolan | MINOR | 1 |  |
| [`5.3.2`](./release/5.3.2.md) | 2026-12-29 | Swagger hanya untuk pengurus tertentu, komentar diperbaiki | PATCH | 1 |  |
| [`5.3.1`](./release/5.3.1.md) | 2026-12-29 | Foto beranda di PC tidak lagi hilang | PATCH | 1 |  |
| [`5.3.0`](./release/5.3.0.md) | 2026-12-29 | Enco hidup di chat dan di semua isi halaman, Swagger tinggal Execute | MINOR | 1 |  |
| [`5.2.0`](./release/5.2.0.md) | 2026-12-29 | Enco menaiki foto melayang dan mengajak bermain | MINOR | 1 |  |
| [`5.1.1`](./release/5.1.1.md) | 2026-12-29 | Halaman Swagger selalu versi terbaru | PATCH | 1 |  |
| [`5.1.0`](./release/5.1.0.md) | 2026-12-29 | Denyut database harian dan Swagger lengkap | MINOR | 1 |  |
| [`5.0.2`](./release/5.0.2.md) | 2026-12-29 | Rekomendasi Enco lebih cepat | PATCH | 1 |  |
| [`5.0.1`](./release/5.0.1.md) | 2026-12-29 | Pembangunan muat di RAM server | PATCH | 1 |  |
| [`5.0.0`](./release/5.0.0.md) | 2026-12-29 | Lapisan data dan cadangan baru | MAJOR | 1 |  |
| [`4.115.0`](./release/4.115.0.md) | 2026-12-27 | Halaman maintenance dengan game lari Enco | MINOR | 1 |  |
| [`4.114.0`](./release/4.114.0.md) | 2026-12-27 | Enco memberi rekomendasi untuk tiap orang | MINOR | 1 |  |
| [`4.113.0`](./release/4.113.0.md) | 2026-12-27 | Halaman Prodi lengkap dan benar-benar otomatis, tab KKM | MINOR | 1 |  |
| [`4.112.0`](./release/4.112.0.md) | 2026-12-27 | Halaman Sampah: yang dihapus bisa dikembalikan ke tempat semula | MINOR | 1 |  |
| [`4.111.0`](./release/4.111.0.md) | 2026-12-27 | Berkas terhapus dibersihkan otomatis, form dan menu HP tidak lagi tertimpa | MINOR | 1 |  |
| [`4.110.4`](./release/4.110.4.md) | 2026-12-27 | Skrip salin ke repo cermin tidak lagi berhenti diam-diam | PATCH | 1 |  |
| [`4.110.3`](./release/4.110.3.md) | 2026-12-27 | Pemulihan cadangan database diperbaiki dan teruji | PATCH | 1 |  |
| [`4.110.2`](./release/4.110.2.md) | 2026-12-27 | Notifikasi langsung tidak lagi ditolak, repo cermin disamakan | PATCH | 1 |  |
| [`4.110.1`](./release/4.110.1.md) | 2026-12-27 | Enco tidak lagi menutupi lencana kecil, GitHub Release jalan lagi | PATCH | 1 |  |
| [`4.110.0`](./release/4.110.0.md) | 2026-12-27 | Enco nangkring di mana saja, tanggal otomatis sampai 2100, bekal agent lengkap | MINOR | 1 |  |
| [`4.109.0`](./release/4.109.0.md) | 2026-12-27 | Tema musiman, Enco bertopi, dan main tangkap bareng Enco | MINOR | 1 |  |
| [`4.108.0`](./release/4.108.0.md) | 2026-12-27 | Enco bergerak di ilustrasi, saklar Enco, ilustrasi Instagram dan YouTube | MINOR | 1 |  |
| [`4.107.1`](./release/4.107.1.md) | 2026-12-27 | Izin divisi, urutan divisi, tombol melayang masuk ke tepi | PATCH | 1 |  |
| [`4.107.0`](./release/4.107.0.md) | 2026-12-27 | Pembuka situs, adegan Enco, sampul karya ringan, pergantian pengurus | MINOR | 1 |  |
| [`4.106.0`](./release/4.106.0.md) | 2026-12-27 | Menu HP: akun bisa dibuka, menu tidak cepat menutup, pilihan bilah bawah | MINOR | 1 |  |
| [`4.105.0`](./release/4.105.0.md) | 2026-12-27 | Suasana mengikuti jam, tiga bentuk pengurus, panduan bisa diatur, halaman lebih ringan | MINOR | 1 |  |
| [`4.104.1`](./release/4.104.1.md) | 2026-12-26 | Foto pengurus tidak lagi ditolak saat pertama dimuat | PATCH | 1 |  |
| [`4.104.0`](./release/4.104.0.md) | 2026-12-26 | Dunia kampus: lambang 3D, jalan sejarah, gedung pengurus, dashboard Ilustrasi | MINOR | 1 |  |
| [`4.103.0`](./release/4.103.0.md) | 2026-12-26 | Enco bebas ditaruh, tombol bisa digeser, animasi halaman dashboard | MINOR | 1 |  |
| [`4.102.0`](./release/4.102.0.md) | 2026-12-26 | PDF di semua layar, Enco sebagai tombol chat, halaman klasik kembali | MINOR | 1 |  |
| [`4.101.0`](./release/4.101.0.md) | 2026-12-26 | Kelola akses oleh owner situs | MINOR | 1 |  |
| [`4.100.2`](./release/4.100.2.md) | 2026-12-26 | Hak akses unggahan dan tautan konten | PATCH | 1 |  |
| [`4.100.1`](./release/4.100.1.md) | 2026-12-26 | Batas hak akses dashboard | PATCH | 1 |  |
| [`4.100.0`](./release/4.100.0.md) | 2026-12-26 | Prodi pulih, benda dan kegiatan Enco, kepala halaman bergambar | MINOR | 1 |  |
| [`4.99.0`](./release/4.99.0.md) | 2026-12-26 | Tampilan baru aktif untuk semua | MINOR | 1 |  |
| [`4.98.0`](./release/4.98.0.md) | 2026-12-26 | Situs komunitas dan keadaan khusus, navigasi komunitas diperbaiki | MINOR | 1 |  |
| [`4.97.0`](./release/4.97.0.md) | 2026-12-26 | Dashboard pengurus di tampilan baru, chat toko diperbaiki | MINOR | 1 |  |
| [`4.96.0`](./release/4.96.0.md) | 2026-12-26 | Karya mahasiswa dan toko di tampilan baru | MINOR | 1 |  |
| [`4.95.0`](./release/4.95.0.md) | 2026-12-26 | Halaman baca, pencarian, dan alur akun di tampilan baru | MINOR | 1 |  |
| [`4.94.1`](./release/4.94.1.md) | 2026-12-25 | Footer lebih pendek dengan kampus menyatu, menu header diukur | PATCH | 1 |  |
| [`4.94.0`](./release/4.94.0.md) | 2026-12-25 | Enco berjalan di halaman, menu HP bernama, footer dan judul bergambar kampus | MINOR | 1 |  |
| [`4.93.1`](./release/4.93.1.md) | 2026-12-25 | Gambar hero tidak lagi menutupi bagian lain setelah lompatan gulir | PATCH | 1 |  |
| [`4.93.0`](./release/4.93.0.md) | 2026-12-25 | Tampilan baru (sakelar), kepengurusan dan hero bisa diatur dari dashboard | MINOR | 1 |  |
| [`4.88.3`](./release/4.88.3.md) | 2026-12-15 | Node produksi 24.24.0, nginx dan cloudflared diperbarui | PATCH | 1 |  |
| [`4.88.2`](./release/4.88.2.md) | 2026-12-15 | Pembaruan keamanan library (Vite, odm 9, multer 2, ws, DOMPurify) | PATCH | 1 |  |
| [`4.88.1`](./release/4.88.1.md) | 2026-12-04 | README profil sinkron dari GitHub, impor bisa menimpa | PATCH | 1 |  |
| [`4.88.0`](./release/4.88.0.md) | 2026-12-03 | Penyelarasan tampilan frontend | MINOR | 1 |  |
| [`4.87.0`](./release/4.87.0.md) | 2026-11-29 | Dashboard Admin pindah otomatis, foto anggota lebih ringan | MINOR | 1 |  |
| [`4.86.2`](./release/4.86.2.md) | 2026-11-29 | Referrer berisi "10." tidak lagi memblokir dashboard | PATCH | 1 |  |
| [`4.86.1`](./release/4.86.1.md) | 2026-11-29 | HP tidak bisa di-zoom out | PATCH | 1 |  |
| [`4.86.0`](./release/4.86.0.md) | 2026-11-29 | Integrasi akun sekali sambung, logout bersama | MINOR | 1 |  |
| [`4.85.0`](./release/4.85.0.md) | 2026-11-29 | Cermin database tiap jam, navbar menetap | MINOR | 1 |  |
| [`4.84.0`](./release/4.84.0.md) | 2026-11-29 | Database lokal aktif, scroll halus di PC, efek ringan di HP | MINOR | 1 |  |
| [`4.83.1`](./release/4.83.1.md) | 2026-11-29 | Cermin hanya komunitas aktif | PATCH | 1 |  |
| [`4.83.0`](./release/4.83.0.md) | 2026-11-29 | Cermin database lokal-cloud, daftar berita dan gambar artikel lebih ringan | MINOR | 1 |  |
| [`4.82.4`](./release/4.82.4.md) | 2026-11-29 | Byline event diambil sekali jalan (active-home lebih cepat) | PATCH | 1 |  |
| [`4.82.3`](./release/4.82.3.md) | 2026-11-28 | Catatan serah terima performa dan diagnosa produksi | PATCH | 1 |  |
| [`4.82.2`](./release/4.82.2.md) | 2026-11-28 | Jeda hampir 3 detik pada setiap permintaan dihilangkan | PATCH | 1 | Released |
| [`4.82.1`](./release/4.82.1.md) | 2026-11-28 | Gambar utama beranda kembali dimuat awal | PATCH | 1 | Released |
| [`4.82.0`](./release/4.82.0.md) | 2026-11-28 | Beranda lebih ringan, layar muat tunggal, dan masuk Karya TI untuk akun pengurus | MINOR | 1 | Released |
| [`4.81.0`](./release/4.81.0.md) | 2026-11-28 | Tampilan integrasi akun: tombol dashboard di menu profil dan pesanan gabungan | MINOR | 1 | Released |
| [`4.80.2`](./release/4.80.2.md) | 2026-11-28 | Foto anggota kembali dilayani langsung agar tidak kena pembatas | PATCH | 1 | Released |
| [`4.80.1`](./release/4.80.1.md) | 2026-11-28 | Versi kecil gambar dicoba ulang saat ditolak pembatas server | PATCH | 1 | Released |
| [`4.80.0`](./release/4.80.0.md) | 2026-11-28 | Gambar diperkecil otomatis sesuai ukuran tampil | MINOR | 1 | Released |
| [`4.79.2`](./release/4.79.2.md) | 2026-11-28 | Gambar hero mulai diunduh lebih awal | PATCH | 1 | Released |
| [`4.79.1`](./release/4.79.1.md) | 2026-11-28 | Beranda lebih ringan: banner tidak diunduh dua kali, animasi berhenti di luar layar | PATCH | 1 | Released |
| [`4.79.0`](./release/4.79.0.md) | 2026-11-28 | Integrasi akun pengurus, pembeli, dan mahasiswa dengan pengaman admin (API) | MINOR | 1 | Released |
| [`4.78.1`](./release/4.78.1.md) | 2026-11-28 | Akun Karya yang dibuat otomatis bersifat privat | PATCH | 1 | Released |
| [`4.78.0`](./release/4.78.0.md) | 2026-11-28 | Akun Store dan Karya TI otomatis untuk email kampus TI; pembeli tidak lagi mental ke login | MINOR | 1 | Released |
| [`4.77.1`](./release/4.77.1.md) | 2026-11-28 | Muat ulang halaman dashboard tidak lagi kembali ke beranda | PATCH | 1 | Released |
| [`4.77.0`](./release/4.77.0.md) | 2026-11-28 | Halaman pemeliharaan saat deploy, perbaikan Visi Misi, dan teks default terbaru | MINOR | 1 | Released |
| [`4.76.5`](./release/4.76.5.md) | 2026-11-28 | Sidebar dan header dashboard menetap, navbar tidak ikut memuat | PATCH | 1 | Released |
| [`4.76.4`](./release/4.76.4.md) | 2026-11-28 | Kerangka konten menggantikan spinner di halaman Toko | PATCH | 1 | Released |
| [`4.76.3`](./release/4.76.3.md) | 2026-11-28 | Pindah halaman halus di semua menu, tautan, dan tombol kembali | PATCH | 1 | Released |
| [`4.76.2`](./release/4.76.2.md) | 2026-11-28 | Batas login seragam untuk pengurus, pembeli, dan mahasiswa | PATCH | 1 | Released |
| [`4.76.1`](./release/4.76.1.md) | 2026-11-28 | Hero beranda tidak lagi kosong, statistik tanpa angka karangan | PATCH | 1 | Released |
| [`4.76.0`](./release/4.76.0.md) | 2026-11-28 | Transisi halaman tanpa spinner, skeleton + progress bar, animasi masuk otomatis, decode foto async | MINOR | 1 | Released |
| [`4.75.1`](./release/4.75.1.md) | 2026-11-28 | Transisi pindah halaman dengan kedalaman 3D halus | PATCH | 1 | Superseded |
| [`4.75.0`](./release/4.75.0.md) | 2026-11-28 | Animasi masuk ringan (pengganti AOS), transisi antarhalaman, header & peta footer tanpa tersendat | MINOR | 1 | Superseded |
| [`4.74.0`](./release/4.74.0.md) | 2026-11-27 | Kategori otomatis dari 3 bahasa terbanyak repo (±240 bahasa), backfill karya lama, filter Karya seperti Berita | MINOR | 1 | Superseded |
| [`4.73.2`](./release/4.73.2.md) | 2026-11-27 | Halaman masuk tanpa teks penjelas, embed diblokir tanpa tombol Buka, migrasi teks "Analisis AI" → Enco | PATCH | 1 | Superseded |
| [`4.73.1`](./release/4.73.1.md) | 2026-11-27 | Perapian bahasa antarmuka: formal, sapaan "Anda" seragam, tanpa gaya promosi | PATCH | 1 |  |
| [`4.73.0`](./release/4.73.0.md) | 2026-11-27 | Karya dari link apa pun (desain/game/video/3D), tag ringkas, tombol ke atas, fix aktivasi notifikasi, Enco di moderasi embed + riwayat & batal | MINOR | 1 |  |
| [`4.72.0`](./release/4.72.0.md) | 2026-11-27 | Notifikasi terpadu (mahasiswa + pembeli + pengurus per perangkat), topik karya/beasiswa/PKL/pesanan, tombol kembali | MINOR | 1 |  |
| [`4.71.2`](./release/4.71.2.md) | 2026-11-27 | Tabel konten bisa digeser di HP (global), tanpa backtick dekoratif, konfirmasi timpa deskripsi/README | PATCH | 1 |  |
| [`4.71.1`](./release/4.71.1.md) | 2026-11-27 | Editor karya: link halaman di host repo (mis. GitHub Releases) bisa jadi tautan berlabel | PATCH | 1 |  |
| [`4.71.0`](./release/4.71.0.md) | 2026-11-27 | Ruang Mahasiswa (/ruang-mahasiswa), kontributor karya, profil 2 tab, dashboard & admin berkartu, hardening keamanan | MINOR | 1 |  |
| [`4.70.0`](./release/4.70.0.md) | 2026-11-27 | Kategori karya lebih banyak + kategori buatan mahasiswa, tampilan mobile detail karya & profil tidak melebar | MINOR | 1 |  |
| [`4.69.2`](./release/4.69.2.md) | 2026-11-27 | Editor karya: tag buatan mahasiswa tampil di penjelajah tag + tombol Tambah tag | PATCH | 1 |  |
| [`4.69.1`](./release/4.69.1.md) | 2026-11-27 | Embed: domain yang baru diizinkan tampil sebagai kartu "Muat ulang", bukan iframe kosong | PATCH | 1 |  |
| [`4.69.0`](./release/4.69.0.md) | 2026-11-27 | Fix error 500 dari log produksi, allowlist embed pintar, onboarding username, kategori ganda & taksonomi tag, direktori profil, video tutorial | MINOR | 1 |  |
| [`4.68.0`](./release/4.68.0.md) | 2026-11-27 | Peringatan admin & detail mahasiswa, README profil gaya GitHub, render README utuh + embed domain apa pun, fix Edit 500 | MINOR | 1 |  |
| [`4.67.0`](./release/4.67.0.md) | 2026-11-27 | README pintar, sinkron profil GitHub/Google, pratinjau profil, shortlink, fix redirect login | MINOR | 1 |  |
| [`4.66.1`](./release/4.66.1.md) | 2026-11-27 | Tombol kirim ulang verifikasi (mahasiswa & pembeli), kode baru membatalkan yang lama | PATCH | 1 |  |
| [`4.66.0`](./release/4.66.0.md) | 2026-11-27 | OTP + link sekali pakai, aktivasi, login satu pintu, Karya TI batch 2 | MINOR | 1 |  |
| [`4.65.1`](./release/4.65.1.md) | 2026-11-26 | Posisi default Karya TI setelah Toko (sebelum Media) di beranda, navbar, Settings | PATCH | 2 |  |
| [`4.65.0`](./release/4.65.0.md) | 2026-11-26 | Karya Mahasiswa TI: akun mahasiswa, portofolio, review, shortlink, SEO | MINOR | 2 |  |
| [`4.64.2`](./release/4.64.2.md) | 2026-11-19 | Hardening keamanan dari pentest (auth, SSRF, chat, role) | PATCH | 10 |  |
| [`4.64.1`](./release/4.64.1.md) | 2026-11-16 | SOP publikasi berita, event, galeri, dan broadcast WA | PATCH | 1 |  |
| [`4.64.0`](./release/4.64.0.md) | 2026-11-05 | Server Monitor API (metrik live + API key) | MINOR | 1 |  |
| [`4.63.3`](./release/4.63.3.md) | 2026-11-05 | Guard identitas Enco: nama model AI tidak bocor | PATCH | 1 |  |
| [`4.63.2`](./release/4.63.2.md) | 2026-11-04 | Hardening server (fail2ban, patch OS) dan patch dependensi | PATCH | 1 |  |
| [`4.63.1`](./release/4.63.1.md) | 2026-11-03 | Tombol dialog TinyMCE bisa diklik lagi | PATCH | 1 |  |
| [`4.63.0`](./release/4.63.0.md) | 2026-11-03 | Pencarian pintar di toko, dashboard, tools AI; perbaikan toko | MINOR | 1 |  |
| [`4.62.2`](./release/4.62.2.md) | 2026-11-03 | Embed YouTube live/playlist, allowlist bawaan lengkap, sorotan berita | PATCH | 1 |  |
| [`4.62.1`](./release/4.62.1.md) | 2026-11-03 | Label kolom kanan berita mengikuti urutan | PATCH | 1 |  |
| [`4.62.0`](./release/4.62.0.md) | 2026-11-03 | Filter urutan/tanggal dan pencarian pintar (berita, galeri, event) | MINOR | 1 |  |
| [`4.61.0`](./release/4.61.0.md) | 2026-11-03 | Event Terkait dan Galeri Terkait | MINOR | 1 |  |
| [`4.60.8`](./release/4.60.8.md) | 2026-11-03 | Event/related berita draft tidak tampil di halaman publik | PATCH | 1 |  |
| [`4.60.7`](./release/4.60.7.md) | 2026-11-03 | Fix dialog link editor dan draft di Berita Terkait | PATCH | 1 |  |
| [`4.60.6`](./release/4.60.6.md) | 2026-10-25 | Dependensi 0 temuan audit (vite 7, esbuild, zod 4) | PATCH | 1 |  |
| [`4.60.5`](./release/4.60.5.md) | 2026-10-25 | Node produksi dinaikkan ke 24.22.1 | PATCH | 1 |  |
| [`4.60.4`](./release/4.60.4.md) | 2026-10-25 | Update keamanan dependensi (body-parser, zod) | PATCH | 1 |  |
| [`4.60.3`](./release/4.60.3.md) | 2026-10-21 | Backfill Instagram dibatasi 160 item agar permintaan login minim | PATCH | 1 |  |
| [`4.60.2`](./release/4.60.2.md) | 2026-10-21 | Instagram: post terbaru selalu diambil saat backfill, hitungan baru akurat | PATCH | 1 | Released |
| [`4.60.1`](./release/4.60.1.md) | 2026-10-21 | ClamAV mati permanen (mask), tidak dinyalakan lagi oleh deploy | PATCH | 1 | Released |
| [`4.60.0`](./release/4.60.0.md) | 2026-10-21 | Kesehatan Instagram di dashboard, pasang sesi tanpa akses server, penjaga RAM sebelum crawl | MINOR | 1 | Released |
| [`4.59.2`](./release/4.59.2.md) | 2026-10-21 | Dosen baru ikut tersinkron walau diedit manual, sumber beasiswa lebih cepat terisi | PATCH | 1 | Released |
| [`4.59.1`](./release/4.59.1.md) | 2026-10-21 | Tutup path traversal pada upload onboarding dan penghapusan file | PATCH | 1 | Released |
| [`4.59.0`](./release/4.59.0.md) | 2026-10-21 | Tab Beasiswa S1/S2 (tautan bisa diubah admin) dan sumber pengumuman beasiswa otomatis | MINOR | 1 |  |
| [`4.58.0`](./release/4.58.0.md) | 2026-10-21 | Crawler AI boleh akses halaman publik, patch SSRF tool AI, sumber pengumuman LP2M dan FST, perbaikan tautan lama prodi | MINOR | 1 | Released |
| [`4.57.0`](./release/4.57.0.md) | 2026-10-20 | Retensi backup 3/2 bulan (perbaiki cluster penuh), rate limit alwaysOn, tanpa password bawaan, ClamAV nonaktif, skrip pembersihan | MINOR | 1 | Released |
| [`4.56.2`](./release/4.56.2.md) | 2026-10-20 | Sanitizer HTML daftar putih dua lapis (sanitize-html di server, DOMPurify di klien) | PATCH | 1 | Released |
| [`4.56.1`](./release/4.56.1.md) | 2026-10-20 | Dependensi: audit fix aman, sharp 0.35, nodemailer 10 (47 → 16 temuan, 0 critical, sisa tidak di jalur produksi) | PATCH | 1 | Released |
| [`4.56.0`](./release/4.56.0.md) | 2026-10-20 | Upload daftar putih global, penyapu karantina, blokir password bawaan, ClamAV dimatikan | MINOR | 1 | Released |
| [`4.55.2`](./release/4.55.2.md) | 2026-10-20 | Hardening upload: tolak SVG/HTML/skrip, upload chat aman, sanitizer HTML diperkuat | PATCH | 1 | Released |
| [`4.55.1`](./release/4.55.1.md) | 2026-10-20 | Toko: perbaikan gambar meluber di mobile, isi paket bundling ikut di WA/admin/riwayat/ekspor | PATCH | 1 | Released |
| [`4.55.0`](./release/4.55.0.md) | 2026-10-09 | Audit data publik AI: saran/kritik, promo toko, ulasan, statistik, detail dosen | MINOR | 1 | Released |
| [`4.54.0`](./release/4.54.0.md) | 2026-10-09 | AI publik: media sosial, kontak, dan komunitas | MINOR | 1 | Released |
| [`4.53.0`](./release/4.53.0.md) | 2026-10-09 | AI publik paham toko & konteks halaman (harga, bundling, pembayaran tanpa izin) | MINOR | 1 | Released |
| [`4.52.0`](./release/4.52.0.md) | 2026-10-06 | Hardening sesi: deteksi token dicuri, batas diam pengurus, aturan AI untuk teks pembeli | MINOR | 1 | Released |
| [`4.51.0`](./release/4.51.0.md) | 2026-10-06 | Produk draft/dihapus: soft delete, status tidak tersedia di keranjang, favorit, dan detail | MINOR | 1 | Released |
| [`4.50.0`](./release/4.50.0.md) | 2026-10-06 | Statistik produk: jumlah favorit & dilihat, seed awal | MINOR | 1 | Released |
| [`4.49.0`](./release/4.49.0.md) | 2026-10-06 | Kartu produk: Beli sekarang + popup Lihat cepat dengan pilihan varian | MINOR | 1 | Released |
| [`4.48.0`](./release/4.48.0.md) | 2026-10-06 | Tautan pengurus↔pembeli dengan OTP + ikatan ID, ulasan tanpa login | MINOR | 1 | Released |
| [`4.47.1`](./release/4.47.1.md) | 2026-10-05 | Hardening upload ulasan: cek login dan batas ukuran sebelum body dibaca | PATCH | 1 | Released |
| [`4.47.0`](./release/4.47.0.md) | 2026-10-05 | Ulasan & rating produk toko (foto/video, moderasi, laporan) | MINOR | 1 | Released |
| [`4.46.4`](./release/4.46.4.md) | 2026-10-05 | Hardening akun pembeli: sesi 7 hari & maks 10, pesan error samaran, log login pembeli | PATCH | 1 | Released |
| [`4.46.3`](./release/4.46.3.md) | 2026-10-05 | Satu identitas aktif: switch menutup sesi lawan, pesan error login jelas | PATCH | 1 | Released |
| [`4.46.2`](./release/4.46.2.md) | 2026-10-05 | Hotfix keamanan: nonaktifkan sementara akun pembeli dari akun pengurus | PATCH | 1 | Released |
| [`4.46.1`](./release/4.46.1.md) | 2026-10-05 | Hardening satu identitas: email pengurus, throttle akun, password pengurus, logout gabungan, navbar ikut peran | PATCH | 1 | Released |
| [`4.46.0`](./release/4.46.0.md) | 2026-10-04 | Satu identitas: pindah peran pengurus ↔ pembeli tanpa login ulang | MINOR | 1 | Released |
| [`4.45.0`](./release/4.45.0.md) | 2026-10-04 | Pintu login tunggal pengurus & pembeli, onboarding Google, info perangkat | MINOR | 1 | Released |
| [`4.44.0`](./release/4.44.0.md) | 2026-10-04 | Akun pembeli fase 3: AI mode pembeli, preferensi notifikasi, hapus akun, role Admin Toko | MINOR | 1 | Released |
| [`4.43.0`](./release/4.43.0.md) | 2026-10-04 | Akun pembeli fase 2: alamat, favorit & chat ke akun, sesi aktif, tab Pelanggan | MINOR | 1 | Released |
| [`4.42.0`](./release/4.42.0.md) | 2026-10-04 | Akun pembeli toko fase 1: masuk email/Google, klaim pesanan, dashboard pembeli | MINOR | 1 | Released |
| [`4.41.1`](./release/4.41.1.md) | 2026-10-03 | Notify publish (IndexNow + Facebook) & OG JPEG berita | PATCH | 1 | Released |
| [`4.41.0`](./release/4.41.0.md) | 2026-09-30 | Sinkron Google Sheet pulih otomatis, email status terjamin | MINOR | 1 | Released |
| [`4.40.0`](./release/4.40.0.md) | 2026-09-30 | Bug otomatis: filter kode error, tidak lagi banjir 404 bot | MINOR | 1 | Released |
| [`4.39.0`](./release/4.39.0.md) | 2026-09-30 | Lampiran berita & event bisa diedit, file bersama tidak terhapus | MINOR | 1 | Released |
| [`4.38.3`](./release/4.38.3.md) | 2026-09-30 | Perbaikan tampilan bundling (dialog, overlay header, dashboard HP) | PATCH | 1 | Released |
| [`4.38.2`](./release/4.38.2.md) | 2026-09-30 | Pesan user terbaru akhirnya sampai ke model AI | PATCH | 1 | Released |
| [`4.38.1`](./release/4.38.1.md) | 2026-09-30 | Asisten AI tidak lagi menyalin berita lain saat membuat draft | PATCH | 1 | Released |
| [`4.38.0`](./release/4.38.0.md) | 2026-09-30 | Email pembeli, auto-batal 3 hari, bundel pilih ukuran, sinkron status Dibayar | MINOR | 1 | Released |
| [`4.37.0`](./release/4.37.0.md) | 2026-09-30 | Bundling bervarian + thumbnail + tampil di detail produk, kartu dashboard bisa dilipat, perbaikan beli-langsung | MINOR | 1 | Released |
| [`4.36.0`](./release/4.36.0.md) | 2026-09-29 | Pembayaran toko: kanal bayar (QRIS/rekening/e-wallet), DP pre-order, bukti bayar | MINOR | 1 | Released |
| [`4.35.3`](./release/4.35.3.md) | 2026-09-29 | Thumbnail embed Drive dikompres (maks 1000px, JPEG) | PATCH | 1 | Released |
| [`4.35.2`](./release/4.35.2.md) | 2026-09-29 | Embed galeri: cari gambar di subfolder Drive, thumbnail lebih ringan, logo komunitas fallback | PATCH | 1 | Released |
| [`4.35.1`](./release/4.35.1.md) | 2026-09-29 | Embed link (og:image/judul/deskripsi) dinamis untuk toko, galeri, komunitas | PATCH | 1 | Released |
| [`4.35.0`](./release/4.35.0.md) | 2026-09-29 | Process Monitor server (Task Manager) di dashboard, khusus Owner | MINOR | 1 | Released |
| [`4.34.4`](./release/4.34.4.md) | 2026-09-29 | Kolom cari produk toko pas di layar HP | PATCH | 1 | Released |
| [`4.34.3`](./release/4.34.3.md) | 2026-09-29 | Sinkron Google Sheet tidak lagi menimpa kolom rumus | PATCH | 1 | Released |
| [`4.34.2`](./release/4.34.2.md) | 2026-09-29 | Akun layanan Google baru (Drive + Sheets) | PATCH | 2 | Released |
| [`4.34.1`](./release/4.34.1.md) | 2026-09-29 | Export Excel langsung menghitung angka saat dibuka | PATCH | 1 | Released |
| [`4.34.0`](./release/4.34.0.md) | 2026-09-29 | Sinkron otomatis pesanan toko ke Google Sheet | MINOR | 1 | Released |
| [`4.33.1`](./release/4.33.1.md) | 2026-09-29 | Export Excel: rekap bulanan & tahunan, tanggal WIB | PATCH | 1 | Released |
| [`4.33.0`](./release/4.33.0.md) | 2026-09-29 | Varian produk, pembayaran pesanan, export Excel, notifikasi admin toko | MINOR | 1 | Released |
| [`4.32.0`](./release/4.32.0.md) | 2026-09-29 | Chat penjual gaya marketplace, auto-hapus 7 hari, rate limit toko | MINOR | 1 | Released |
| [`4.31.0`](./release/4.31.0.md) | 2026-09-29 | Toko: chat penjual, favorit, stok kembali saat batal | MINOR | 1 | Released |
| [`4.30.0`](./release/4.30.0.md) | 2026-09-29 | Multi admin WhatsApp toko (global & per produk) | MINOR | 1 | Released |
| [`4.29.9`](./release/4.29.9.md) | 2026-09-29 | Env dimuat sebelum modul; deploy gagal tidak tersembunyi | PATCH | 1 | Released |
| [`4.29.8`](./release/4.29.8.md) | 2026-09-29 | Reload path toko custom tidak lagi 404 | PATCH | 1 | Released |
| [`4.29.7`](./release/4.29.7.md) | 2026-09-28 | Hapus skrip berkredensial, media sync aman | PATCH | 1 | Released |
| [`4.29.6`](./release/4.29.6.md) | 2026-09-28 | Import PDF kepengurusan memakai semua kunci Gemini | PATCH | 1 | Released |
| [`4.29.5`](./release/4.29.5.md) | 2026-09-28 | Kunci JWT wajib di produksi & token tanpa sesi ditolak | PATCH | 1 | Released |
| [`4.29.4`](./release/4.29.4.md) | 2026-09-28 | Login via email bersama, kepengurusan lengkap untuk AI, sync IG harian | PATCH | 1 | Released |
| [`4.29.3`](./release/4.29.3.md) | 2026-09-28 | AI: niat tulis yang benar & pengerasan prompt injection | PATCH | 1 | Released |
| [`4.29.2`](./release/4.29.2.md) | 2026-09-28 | Hardening login: IP tepercaya, throttle per akun, tanpa password bawaan | PATCH | 1 | Released |
| [`4.29.1`](./release/4.29.1.md) | 2026-09-28 | Reload dashboard tidak lagi terpental ke login | PATCH | 1 | Released |
| [`4.29.0`](./release/4.29.0.md) | 2026-09-27 | Masuk dengan Google (Firebase Auth) | MINOR | 1 | Released |
| [`4.28.3`](./release/4.28.3.md) | 2026-09-27 | Deploy: stop clamd selama build (anti-OOM) | PATCH | 1 | Released |
| [`4.28.2`](./release/4.28.2.md) | 2026-09-27 | Backfill Instagram per jam sampai tuntas | PATCH | 1 | Released |
| [`4.28.1`](./release/4.28.1.md) | 2026-09-27 | Backfill Instagram bertahap dengan cursor | PATCH | 1 | Released |
| [`4.28.0`](./release/4.28.0.md) | 2026-09-27 | ID akun Instagram tersimpan & social feed tenant default nonaktif | MINOR | 1 | Released |
| [`4.27.2`](./release/4.27.2.md) | 2026-09-25 | Tanggal & urutan arsip YouTube | PATCH | 1 | Released |
| [`4.27.1`](./release/4.27.1.md) | 2026-09-25 | Backfill Instagram tahan rate limit | PATCH | 1 | Released |
| [`4.27.0`](./release/4.27.0.md) | 2026-09-25 | Media sosial: route /youtube & /instagram, arsip penuh, pinned & badge, profil IG, navbar dinamis, scroll beranda | MINOR | 1 | Released |
| [`4.26.0`](./release/4.26.0.md) | 2026-09-25 | Instagram feed via instagrapi + sesi akun dummy auto refresh | MINOR | 1 | Released |
| [`4.25.0`](./release/4.25.0.md) | 2026-09-25 | Media sosial v2 (YouTube per kategori, Instagram gaya profil, fetch harian + log) & tab topik berita dinamis | MINOR | 1 | Released |
| [`4.24.0`](./release/4.24.0.md) | 2026-09-24 | Halaman list Berita, Event, Galeri: identitas "Encoder Archive" | MINOR | 1 | Released |
| [`4.23.5`](./release/4.23.5.md) | 2026-09-22 | Berita editor: progressive thumbnail upload dengan loading + preview WebP | PATCH | 1 | Released |
| [`4.23.4`](./release/4.23.4.md) | 2026-09-22 | PublicSectionHeader safety net + AVIF tidak ikut route ke heic-convert | PATCH | 1 | Released |
| [`4.23.3`](./release/4.23.3.md) | 2026-09-21 | Upload general: proses gambar ke WebP via pipeline (HEIC/HEIF/AVIF/JPEG/PNG/etc) | PATCH | 1 | Released |
| [`4.23.2`](./release/4.23.2.md) | 2026-09-21 | HEIC/HEIF pipeline: pure-JS decoder + section header reveal hardening | PATCH | 1 | Released |
| [`4.23.1`](./release/4.23.1.md) | 2026-09-20 | HEIC/HEIF/AVIF upload support + fix invisible section header | PATCH | 1 | Released |
| [`4.23.0`](./release/4.23.0.md) | 2026-09-19 | Pagination + rich filter untuk Daftar Bug & Bug Otomatis | MINOR | 1 | Released |
| [`4.22.6`](./release/4.22.6.md) | 2026-09-16 | Enco agent: lanjut tool + thinking UI + keamanan chat API | PATCH | 1 | Released |
| [`4.22.5`](./release/4.22.5.md) | 2026-09-07 | Fix intermittent empty home data on first load | PATCH | 1 | Released |
| [`4.22.4`](./release/4.22.4.md) | 2026-09-07 | Fix false-positive DDoS concurrent 503 | PATCH | 1 | Released |
| [`4.22.3`](./release/4.22.3.md) | 2026-09-02 | Enco portrait avatars for chat UI | PATCH | 1 | Released |
| [`4.22.2`](./release/4.22.2.md) | 2026-09-02 | Fix Enco GLB 404 on nginx /assets path | PATCH | 1 | Released |
| [`4.22.1`](./release/4.22.1.md) | 2026-09-02 | Enco 3D mascot GLB export + animated viewer | PATCH | 1 | Released |
| [`4.22.0`](./release/4.22.0.md) | 2026-09-01 | Enco AI rebrand + Gemini audit + 3D mascot chat | MINOR | 1 | Released |
| [`4.20.4`](./release/4.20.4.md) | 2026-09-01 | Spyro AI developer profile + Gemini fallback + AI tools audit | PATCH | 1 | Released |
| [`4.20.3`](./release/4.20.3.md) | 2026-08-29 | Berita leaderboard comments + range All + PageVisit TTL 90d | PATCH | 1 | Released |
| [`4.20.2`](./release/4.20.2.md) | 2026-08-29 | OpenAI multi-key + model rotation | PATCH | 1 | Released |
| [`4.20.1`](./release/4.20.1.md) | 2026-08-29 | Remove debug instrumentation, verify 4.20.0 proxy end-to-end | PATCH | 2 | Released |
| [`4.20.0`](./release/4.20.0.md) | 2026-08-29 | Native streaming proxy for Google Drive video embeds | MINOR | 1 | Released |
| [`4.19.6`](./release/4.19.6.md) | 2026-08-28 | Remove debug instrumentation, confirm 4.19.5 fix verified | PATCH | 1 | Released |
| [`4.19.5`](./release/4.19.5.md) | 2026-08-28 | Fix MediaContent/FullscreenModal remount-on-every-render | PATCH | 1 | Released |
| [`4.19.4`](./release/4.19.4.md) | 2026-08-28 | Persistent "Buka di Drive" fallback for mobile-fragile embeds | PATCH | 1 | Released |
| [`4.19.3`](./release/4.19.3.md) | 2026-08-28 | Fix Drive iframe lazy-load deadlock from 4.19.2 | PATCH | 1 | Released |
| [`4.19.2`](./release/4.19.2.md) | 2026-08-28 | Lazy-load Google Drive video iframes in berita content | PATCH | 1 | Released |
| [`4.19.1`](./release/4.19.1.md) | 2026-08-28 | Fix fullscreen media modal broken by AOS transform | PATCH | 1 | Released |
| [`4.19.0`](./release/4.19.0.md) | 2026-08-28 | Mobile navbar bubble style + berita mobile UX fixes | MINOR | 1 | Released |
| [`4.18.1`](./release/4.18.1.md) | 2026-08-22 | Stabilize system-health CPU gauge | PATCH | 1 | Released |
| [`4.18.0`](./release/4.18.0.md) | 2026-08-22 | Overview Suite Phase 2 | MINOR | 1 | Released |
| [`4.17.2`](./release/4.17.2.md) | 2026-08-21 | Fix system health zeros / ESM require | PATCH | 1 | Released |
| [`4.17.1`](./release/4.17.1.md) | 2026-08-21 | Dashboard overview layout polish | PATCH | 1 | Released |
| [`4.17.0`](./release/4.17.0.md) | 2026-08-21 | Dashboard overview visitor analytics suite | MINOR | 1 | Released |
| [`4.16.9`](./release/4.16.9.md) | 2026-08-17 | Bidirectional content relations + authored image sizing | PATCH | 1 | Released |
| [`4.16.8`](./release/4.16.8.md) | 2026-08-13 | Unified section headers + floating spread + berita overflow | PATCH | 1 | Released |
| [`4.16.7`](./release/4.16.7.md) | 2026-08-13 | Floating gallery mobile + centered titles + berita cepat lihat | PATCH | 1 | Released |
| [`4.16.6`](./release/4.16.6.md) | 2026-08-12 | About mobile: hapus strip + Baca di sini, teks full | PATCH | 1 | Released |
| [`4.16.5`](./release/4.16.5.md) | 2026-08-12 | Mobile UX navbar, about, berita/galeri cards | PATCH | 1 | Released |
| [`4.16.4`](./release/4.16.4.md) | 2026-08-12 | Auto-deploy reliability swap + stale retry | PATCH | 1 | Released |
| [`4.16.3`](./release/4.16.3.md) | 2026-08-12 | Deploy: paksa rebuild jika dist stale | PATCH | 1 | Released |
| [`4.16.2`](./release/4.16.2.md) | 2026-08-12 | Fix AOS invisible sections + navbar/about regressions | PATCH | 1 | Released |
| [`4.16.1`](./release/4.16.1.md) | 2026-08-12 | Mobile grid galeri/toko + teks tentang ringkas | PATCH | 1 | Released |
| [`4.16.0`](./release/4.16.0.md) | 2026-08-12 | Full platform UX redesign | MINOR | 1 | Released |
| [`4.15.3`](./release/4.15.3.md) | 2026-08-12 | Tenant empty chrome fallback Himatif | PATCH | 1 | Released |
| [`4.15.2`](./release/4.15.2.md) | 2026-08-12 | Tenant breadcrumb + hero fallback | PATCH | 1 | Released |
| [`4.15.1`](./release/4.15.1.md) | 2026-08-12 | Tenant route gate + vite deploy harden | PATCH | 1 | Released |
| [`4.15.0`](./release/4.15.0.md) | 2026-08-12 | Tenant URL, SEO, logo, dan isolasi auth | MINOR | 1 | Released |
| [`4.14.7`](./release/4.14.7.md) | 2026-08-12 | Safe rebuild + contributor history rewrite | PATCH | 1 | Released |
| [`4.14.6`](./release/4.14.6.md) | 2026-08-12 | Deploy skip docs-only + vite install harden | PATCH | 1 | Released |
| [`4.14.5`](./release/4.14.5.md) | 2026-08-12 | Docs, branding, contributors, and agent sync | PATCH | 1 | Released |
| [`4.14.4`](./release/4.14.4.md) | 2026-08-08 | Media SEO: image/video sitemap + richer schema | PATCH | 1 | Released |
| [`4.14.3`](./release/4.14.3.md) | 2026-08-08 | Nginx CSP fix + official berita import | PATCH | 1 | Released |
| [`4.14.2`](./release/4.14.2.md) | 2026-08-08 | Embed allowlist, tag merge pass-2, AI berita fields | PATCH | 1 | Released |
| [`4.14.1`](./release/4.14.1.md) | 2026-08-08 | WrecK-IT meta Tanggal/Waktu/Tempat + tags scroll all | PATCH | 1 | Released |
| [`4.14.0`](./release/4.14.0.md) | 2026-08-08 | Berita Medinfo skeleton, AI style, tags UI, tag merge | MINOR | 1 | Released |
| [`4.13.0`](./release/4.13.0.md) | 2026-08-08 | Kurikulum S2 (level s1/s2) + sync magister | MINOR | 1 | Released |
| [`4.12.1`](./release/4.12.1.md) | 2026-08-08 | Prodi sync: S2 accreditation + curriculum index | PATCH | 1 | Released |
| [`4.12.0`](./release/4.12.0.md) | 2026-08-06 | Rich release notes + full docs/API inventory sync | MINOR | 0 | Released |
| [`4.11.0`](./release/4.11.0.md) | 2026-08-06 | Versioning system, SOP sync & docs audit | MINOR | 1 | Released |
| [`4.10.0`](./release/4.10.0.md) | 2026-07-16 | Home YT/IG social feed | MINOR | 7 | Released |
| [`4.9.0`](./release/4.9.0.md) | 2026-07-15 | Prodi student hub & input security | MINOR | 6 | Released |
| [`4.8.1`](./release/4.8.1.md) | 2026-07-05 | Deploy scripts & PM2 ops tooling | PATCH | 4 | Released |
| [`4.8.0`](./release/4.8.0.md) | 2026-06-28 | Error monitoring with AI analysis | MINOR | 3 | Released |
| [`4.7.1`](./release/4.7.1.md) | 2026-05-13 | SEO refresh | PATCH | 3 | Released |
| [`4.7.0`](./release/4.7.0.md) | 2026-05-08 | Formal project docs & AI context | MINOR | 6 | Released |
| [`4.6.0`](./release/4.6.0.md) | 2026-05-01 | Store/Toko refinements | MINOR | 6 | Released |
| [`4.5.2`](./release/4.5.2.md) | 2026-04-26 | Embeds & navbar polish after editor work | PATCH | 16 | Released |
| [`4.5.1`](./release/4.5.1.md) | 2026-04-25 | TinyMCE upload & berita file attachments | PATCH | 11 | Released |
| [`4.5.0`](./release/4.5.0.md) | 2026-04-21 | Notification system overhaul | MINOR | 8 | Released |
| [`4.4.1`](./release/4.4.1.md) | 2026-04-20 | Store middleware & DB lag fixes | PATCH | 5 | Released |
| [`4.4.0`](./release/4.4.0.md) | 2026-04-18 | Store katalog & theme toggle | MINOR | 3 | Released |
| [`4.3.1`](./release/4.3.1.md) | 2026-04-14 | Protection, sync & tenant hardening cluster | PATCH | 40 | Released |
| [`4.3.0`](./release/4.3.0.md) | 2026-04-10 | Hero motion, feedback uploads & AI UI | MINOR | 9 | Released |
| [`4.2.0`](./release/4.2.0.md) | 2026-04-08 | Tenant AI fixes & Prodi akreditasi | MINOR | 10 | Released |
| [`4.1.1`](./release/4.1.1.md) | 2026-04-07 | Berita/gallery/events routing & komunitas fixes | PATCH | 12 | Released |
| [`4.1.0`](./release/4.1.0.md) | 2026-04-05 | Home banner, gallery & rich embeds | MINOR | 13 | Released |
| [`4.0.0`](./release/4.0.0.md) | 2026-04-03 | Community tenants & registration | MAJOR | 7 | Released |
| [`3.6.0`](./release/3.6.0.md) | 2026-03-23 | Comments, DB key logic & permission settings | MINOR | 10 | Released |
| [`3.5.0`](./release/3.5.0.md) | 2026-03-22 | Prodi pages & Spyro updates | MINOR | 5 | Released |
| [`3.4.0`](./release/3.4.0.md) | 2026-03-20 | Backup, section settings & sharing access | MINOR | 9 | Released |
| [`3.3.0`](./release/3.3.0.md) | 2026-03-18 | Email OTP auth & Berita rename | MINOR | 14 | Released |
| [`3.2.0`](./release/3.2.0.md) | 2026-03-17 | Events page & view counters | MINOR | 6 | Released |
| [`3.1.0`](./release/3.1.0.md) | 2026-03-16 | Mobile nav, maps, 404 & stats UX | MINOR | 10 | Released |
| [`3.0.0`](./release/3.0.0.md) | 2026-03-15 | Big UI relaunch & sitewide AI agent | MAJOR | 12 | Released |
| [`2.15.1`](./release/2.15.1.md) | 2025-10-15 | Pre-hiatus interim update | PATCH | 1 | Released |
| [`2.15.0`](./release/2.15.0.md) | 2025-10-04 | Security middleware stack | MINOR | 18 | Released |
| [`2.14.1`](./release/2.14.1.md) | 2025-09-29 | Logo, middleware settings & license | PATCH | 4 | Released |
| [`2.14.0`](./release/2.14.0.md) | 2025-09-17 | Sessions, revoke, article suggestions & security | MINOR | 13 | Released |
| [`2.13.0`](./release/2.13.0.md) | 2025-09-16 | Permission matrix & user management overhaul | MINOR | 27 | Released |
| [`2.12.0`](./release/2.12.0.md) | 2025-09-14 | Roles, permissions & chat personalization | MINOR | 10 | Released |
| [`2.11.0`](./release/2.11.0.md) | 2025-09-07 | Spyro AI & dashboard motion UI | MINOR | 6 | Released |
| [`2.10.1`](./release/2.10.1.md) | 2025-09-05 | Org member Drive uploads & size limits | PATCH | 7 | Released |
| [`2.10.0`](./release/2.10.0.md) | 2025-08-22 | Performance, SEO & auto sitemap | MINOR | 9 | Released |
| [`2.9.0`](./release/2.9.0.md) | 2025-08-06 | SEO kickoff & Vite tooling fixes | MINOR | 4 | Released |
| [`2.8.0`](./release/2.8.0.md) | 2025-08-04 | PostgreSQL removal & allowlist | MINOR | 2 | Released |
| [`2.7.0`](./release/2.7.0.md) | 2025-08-03 | Periods management, loading UX & DDoS tiers | MINOR | 7 | Released |
| [`2.6.0`](./release/2.6.0.md) | 2025-07-30 | Article tags import & API hardening | MINOR | 4 | Released |
| [`2.5.0`](./release/2.5.0.md) | 2025-07-26 | Mobile hero, TinyMCE uploads & dashboard alerts | MINOR | 9 | Released |
| [`2.4.0`](./release/2.4.0.md) | 2025-07-19 | Google Drive media & article pipeline | MINOR | 9 | Released |
| [`2.3.2`](./release/2.3.2.md) | 2025-07-07 | Parallax polish | PATCH | 1 | Released |
| [`2.3.1`](./release/2.3.1.md) | 2025-06-13 | Project README & misc June sync | PATCH | 2 | Released |
| [`2.3.0`](./release/2.3.0.md) | 2025-06-05 | Gemini AI campus assistant | MINOR | 1 | Released |
| [`2.2.0`](./release/2.2.0.md) | 2025-06-01 | Hero, maintenance mode & parallax | MINOR | 4 | Released |
| [`2.1.1`](./release/2.1.1.md) | 2025-05-25 | Org structure fixes & env setup | PATCH | 4 | Released |
| [`2.1.0`](./release/2.1.0.md) | 2025-05-09 | About, vision & branded home redesign | MINOR | 15 | Released |
| [`2.0.1`](./release/2.0.1.md) | 2025-05-05 | Post-database content & session hardening | PATCH | 18 | Released |
| [`2.0.0`](./release/2.0.0.md) | 2025-05-05 | PostgreSQL platform migration | MAJOR | 3 | Released |
| [`1.1.0`](./release/1.1.0.md) | 2025-05-05 | Auth, org structure, settings & editor | MINOR | 12 | Released |
| [`1.0.0`](./release/1.0.0.md) | 2025-05-05 | Initial complete site bootstrap | MAJOR | 1 | Released |

## History note

- `1.0.0`–`4.10.0`: backfill dari 425 commits, notes diperkaya (subjects + file impact).
- Gap tanpa commit: **2025-10-16 → 2026-03-13**.
- `4.11.0`: sistem versioning + SOP sync.
- `4.12.0`: template/release sangat lengkap + sync inventory docs/API.

Terakhir diperbarui: 2026-08-06
