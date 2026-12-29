# Peta proyek

Mau mengubah sesuatu, mulai dari sini. Belum kenal webnya: `docs/architecture/cara-kerja-web.md`. Daftar fitur ada di `docs/features/feature-summary.md`, endpoint beserta letak kodenya di `docs/api/daftar-endpoint.md`.

## Tampilan publik

| Bagian | Berkas |
|--------|--------|
| Rute halaman | `client/src/App.tsx` |
| Tampilan baru (berita, galeri, event, profil, komunitas) | `client/src/revamp/*.tsx` |
| Tampilan lama, masih bisa dipilih dari Settings | `client/src/pages`, `client/src/components`; dipilih lewat `client/src/revamp/ui-mode.tsx` |
| Warna, jarak, huruf | `client/src/revamp/tokens.css`, `revamp.css` |
| Menu HP (tombol melayang dan bilah bawah) | `client/src/revamp/mobile-bar.tsx` |
| Pencarian | `client/src/revamp/search-dialog.tsx`, `shared/smart-search.ts` |
| Galat dan luring | `client/src/revamp/error-scene.tsx`, `trouble.tsx`, `offline-bar.tsx` |

## Ilustrasi, Enco, dan tema

| Bagian | Berkas |
|--------|--------|
| Daftar tempat, gaya Enco, ruang, halaman bergambar | `shared/world.ts` |
| Gambar kampus | `client/src/revamp/world/img/{walk,strip,map,room,enco}` |
| Kepala halaman | `client/src/revamp/page-scene.tsx`, `world/strip.tsx`, `world/enco-play.tsx` |
| Waktu pagi, siang, sore, malam | `client/src/revamp/world/sky.tsx` (`useSky()`) |
| Tema musiman | `shared/seasons.ts`, `shared/season-dates.ts`, `client/src/revamp/season.ts`, `world/season-*.tsx` |
| Tanggal wisuda resmi | `server/services/campus-days.ts` |
| Enco di ilustrasi | `client/src/revamp/world/enco-figure.tsx`, `enco-art.ts`, `poses.ts` |
| Enco 3D | `client/src/revamp/mascot/`: `model.js` tubuh dan pose, `props.js` benda, `topi.js` topi, `brain.js` perilaku, `perch.js` tempat nangkring, `scenes.ts` adegan, `scene-lines.ts` kalimat, `play.ts` permainan, `things.ts` benda di halaman, `mind.ts` kepribadian, `chat-life.ts` di jendela chat |
| Pembuka situs | `client/src/revamp/intro.ts`, `server/services/site-intro.ts` |
| Editor dashboard | `client/src/revamp/world/{art-editors,seasons-editor,guide-editor}.tsx`, `mascot-scenes-editor.tsx` |

## Pengaturan yang bisa diubah pengurus

Satu bagian baru di `settings.uiConfig` menyentuh empat tempat:

1. `shared/ui-config-schema.ts`: bentuk dan validasi (zod, hanya server dan dashboard).
2. `shared/ui-config.ts`: nilai bawaan, izin, dan `resolveUiConfig()` yang membetulkan data lama.
3. Editor di dashboard, memakai `useSection('<bagian>')`.
4. Halaman yang memakainya lewat `useUiConfig()`.

Disimpan lewat `PUT /api/settings/ui/:section` (`server/routes/ui-config.ts`).

## Server

| Bagian | Berkas |
|--------|--------|
| Rute utama | `server/routes.ts`, rute per fitur di `server/routes/` |
| Logika fitur | `server/services/` |
| Data | `db/models.ts`, `shared/schema.ts`, `server/main-storage.ts` |
| Izin dan divisi | `server/division-permissions.ts`, override per orang di koleksi pengguna |
| Komunitas | `docs/architecture/multi-tenant.md`; alamat halaman `/<slug>/...`, API `/api/c/<slug>/...` |
| HTML untuk mesin pencari | `server/services/seo-html.ts`, `seo-sitemap.ts`, `shared/seo-titles.ts` |
| Contoh dan dokumen API | `ops/openapi/catalog.mts` (sumber), `server/swagger.ts`, `docs/api/swagger-bantu.js` |
| Tugas terjadwal | `server/index.ts`, bagian `cron.schedule` |
| Unggahan | `server/upload.ts`, `server/image-processor.ts` |

## Yang tidak ada di repo

- `design/` (berkas desain dan render mentah), berkas `.blend` asli Enco, unggahan, `.env`: hanya di komputer pemilik atau server.
- Alat yang menghasilkan gambarnya ada di `.agents/tools`, jadi gambar kampus dan gerak Enco bisa dibuat ulang tanpa folder itu.
