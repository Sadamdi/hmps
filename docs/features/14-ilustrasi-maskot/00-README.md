# 14 — Ilustrasi & Maskot

Dunia kampus bergambar, Enco, dan tema musiman. Tampil di situs utama dan semua komunitas, diatur di `/dashboard/ilustrasi` dan `/dashboard/settings`.

| Dokumen | Isi |
|---------|-----|
| [01 Dunia kampus](./01-dunia-kampus.md) | Kepala halaman, lambang, sejarah, visi misi, kepengurusan, pembuka situs, waktu |
| [02 Tema musiman](./02-tema-musiman.md) | 57 hari besar dan musim, tanggal otomatis sampai 2100, wisuda dari pengumuman kampus |
| [03 Enco](./03-enco.md) | Enco 3D yang nangkring di halaman, Enco di ilustrasi, adegan, permainan |
| [04 Game lari dan maintenance](./04-game-lari-maintenance.md) | Halaman maintenance, game lari Enco, dan cara membuat ulang gambarnya |

Cara membuat aset dan alatnya: [SOP 15](../../SOP/15-ilustrasi-maskot-dan-aset.md) dan [`.agents/tools`](../../../.agents/tools/README.md).

## Endpoint

| Method | Endpoint | Izin |
|--------|----------|------|
| PUT | `/api/settings/ui/:section` | Salah satu izin bagian itu di `UI_SECTION_PERMISSION` (`shared/ui-config.ts`) |
| POST | `/api/settings/ui/:section/image` | Sama; hanya bagian di `ART_SECTIONS` |
| GET | `/api/settings` | Publik; `uiConfig.seasons.graduations` ditambahkan server, tidak tersimpan |
| GET | `/api/mascot/facts` | Publik; bahan kalimat Enco |

Komunitas memakai alamat yang sama di bawah `/api/c/:slug`. Izin `ilustrasi.edit` mencakup semua ilustrasi; pemilik izin halaman mengatur bagiannya sendiri.
