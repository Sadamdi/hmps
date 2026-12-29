# Folder `.agents`

Bekal kerja untuk AI agent mana pun yang mengerjakan repo ini. `AGENTS.md` di akar adalah aturannya; folder ini cara mengerjakannya.

| Bagian | Isi |
|--------|-----|
| [`../docs/architecture/cara-kerja-web.md`](../docs/architecture/cara-kerja-web.md) | Baca pertama: cara kerja seluruh web |
| [`../docs/api/daftar-endpoint.md`](../docs/api/daftar-endpoint.md) | Semua endpoint, siapa yang boleh, letak kodenya |
| [`knowledge/alur-kerja.md`](./knowledge/alur-kerja.md) | Urutan kerja dari permintaan sampai situs asli diperiksa |
| [`knowledge/peta-proyek.md`](./knowledge/peta-proyek.md) | Mau mengubah X, buka berkas mana |
| [`knowledge/jebakan.md`](./knowledge/jebakan.md) | Kesalahan yang pernah terjadi dan cara menghindarinya |
| [`skills/`](./skills/) | Panduan per jenis pekerjaan (`SKILL.md`) |
| [`tools/`](./tools/README.md) | Alat pembuat aset, perekam Enco, penghitung kalender, uji peramban, dan rilis |

Dokumentasi produk tetap di `docs/`: SOP, fitur, API, arsitektur, versi.

## Memilih skill

| Pekerjaan | Skill |
|-----------|-------|
| Mulai sesi | `read-sop` |
| Fitur dari depan sampai belakang | `create-feature`, lalu `frontend-feature` dan `backend-feature` |
| Endpoint, model data | `create-endpoint`, `data-repository`, `error-handling` |
| Komunitas (tenant) | `tenant-feature` |
| Unggah berkas dan gambar | `media-upload` |
| Enco: pose, benda, topi, tempat nangkring, adegan | `enco-mascot` |
| Ilustrasi kampus dan kepala halaman | `campus-illustration` |
| Hari besar, tema musiman, tanggal | `seasonal-theme` |
| Login, peran, divisi, izin, override | `access-control` |
| Toko, pesanan, pembayaran, pembeli | `store-feature` |
| Karya mahasiswa dan akunnya | `karya-feature` |
| Prodi, panduan, pengumuman kampus | `prodi-content` |
| Alamat, judul, sitemap, mesin pencari | `seo-indexing` |
| Chat Enco, alat AI, notifikasi, email | `ai-and-notifications` |
| Berita, galeri, event, teks siaran | `content-publishing` |
| Lambat, gambar berat, galat 429 atau 5xx | `performance-diagnosis` |
| Memeriksa di peramban sungguhan | `browser-testing`, `write-tests` |
| Naik versi, push, memeriksa situs asli | `release-deploy` |
| Bug | `debug-issue` |
| Keamanan, cron, cache, middleware | `runtime-security-ops` |
| Dokumentasi | `docs-maintenance` |
| Sebelum push | `code-review` |

## Aturan folder ini

- Tidak ada rahasia, cookie, alamat server, atau jalur pribadi. Alat membacanya dari lingkungan.
- Alat baru yang terbukti berguna dua kali disimpan di `tools/` dengan cara pakainya di baris pertama berkas.
- Pelajaran dari bug masuk ke `knowledge/jebakan.md` pada commit yang sama dengan perbaikannya.
