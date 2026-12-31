# Homepage Settings Stats

**Status**: Active | **Contract Confidence**: Verified from route scan  | **Category**: public content

---

## Deskripsi

Fitur **Homepage Settings Stats** terdokumentasi ulang dari audit code HMPS New, bukan dari payload template. Endpoint, parameter, body field, dan status response di bawah berasal dari static scan terhadap route handler di `server/routes.ts` dan `server/routes/*.ts` dan hanya membaca file HMPS New.

---

## User Stories

1. Sebagai user/admin HMPS, saya ingin memakai fitur **Homepage Settings Stats** melalui UI terkait agar kebutuhan operasional atau informasi terpenuhi.
2. Sebagai maintainer, saya ingin mengetahui endpoint dan source file aktual agar perubahan tidak salah kontrak.
3. Sebagai reviewer, saya ingin melihat field request/response yang terdeteksi dari code agar tidak mengandalkan contoh generik.

---

## UI / User Flow

| Item | Value |
|------|-------|
| UI routes/surfaces | `/, /dashboard, /dashboard/settings` |
| Frontend source | `client/src/App.tsx`, `client/src/pages/**`, targeted components/hooks |
| Backend source | Route table below |

Flow umum:

1. UI membuka route/surface di atas.
2. UI mengirim request ke endpoint yang relevan.
3. Backend melakukan validasi, auth/permission, dan tenant resolver bila endpoint tenant-aware.
4. Handler memanggil storage/service/model terkait.
5. Response dikembalikan sesuai handler aktual.

---

### Jumlah kartu di beranda (5.8.0)

| Bagian | HP | PC | Diatur di |
|--------|----|----|-----------|
| Toko, karya, berita, galeri | 4, lalu 8 | 6, lalu 12 | `client/src/components/public/home-sections/home-grid.tsx` |
| YouTube | 1 besar + 4 kecil, lalu 8 kecil | 1 besar + 4 kecil, lalu 12 kecil | Dashboard, pengaturan media sosial |
| Instagram | 9, lalu 18 | 9, lalu 18 | Dashboard, pengaturan media sosial |

Tiap bagian ditutup komponen yang sama, `HomeMore`: "Lihat lebih banyak" (bisa ditutup lagi) dan "Semua ...". Saat mencari di galeri, semua album yang cocok ditampilkan. Pilihan kategori karya hanya ada di halaman Karya.

## Observed Endpoints From Code

| Method | Endpoint | Source | Observed Input | Observed Response |
|--------|----------|--------|----------------|-------------------|
| GET | `/api/settings` | `server/routes.ts#L5314` | none observed in handler window | 500 |
| PUT | `/api/settings` | `server/routes.ts#L5341` | none observed in handler window | 500, 200/json |
| PUT | `/api/settings/home-config` | `server/routes.ts#L5434` | body: blocks, navbar, navbarGroups, showDashboardLink | 500, 200/json |
| POST | `/api/settings/reset` | `server/routes.ts#L5555` | none observed in handler window | 500, 200/json |
| PUT | `/api/settings/home-image-slots` | `server/routes.ts#L5571` | body: slots | 400, 500, 200/json |
| GET | `/api/settings/middleware` | `server/routes.ts#L6975` | none observed in handler window | 500, 200/json |
| PUT | `/api/settings/middleware` | `server/routes.ts#L7023` | body: updatedBy, ...settingsData | 500, 200/json |
| GET | `/api/stats` | `server/routes.ts#L7076` | none observed in handler window | 500, 200/json |
| GET | `/api/dashboard/stats` | `server/routes.ts#L7096` | none observed in handler window | 403, 500, 200/json |
| GET | `/api/dashboard/activities` | `server/routes.ts#L7131` | query: limit, type | 200/json |
| POST | `/api/dashboard/log-activity` | `server/routes.ts#L7154` | none observed in handler window | 200/json |

---

## Observed Request Shape

- `PUT /api/settings/home-config` body fields observed: `blocks`
- `PUT /api/settings/ui/:section` (`display`, `hero`, `structure`, `profile`, `mascot`, `decor`, `maintenance`): bentuk isian di `shared/ui-config-schema.ts`, izin dan nilai bawaan di `shared/ui-config.ts`. Nilai lama yang rusak kembali ke bawaan per kolom. `structure.style` dan `profile.style` memilih halaman klasik (bawaan) atau baru untuk Kelembagaan dan Profil.
- Ilustrasi memakai endpoint yang sama. Bagian: `emblem`, `history`, `vision`, `team`, dan kepala halaman `page_news`, `page_gallery`, `page_events`, `page_works`, `page_store`, `page_prodi`, `page_profile`, `page_organization`, `page_communities`, `page_guide`, `page_instagram`, `page_youtube`. Tempat, gaya Enco, dan ruang divisi terdaftar di `shared/world.ts`. Editornya di `/dashboard/ilustrasi`.
- Tema musiman (`seasons`): kalender hari besar ada di `shared/seasons.ts`, gambarnya di `client/public/assets/musim/<nomor>`. Berkas itu disimpan lama oleh browser, jadi naikkan nomor foldernya (`SEASON_ASSETS`) bila gambarnya diganti.
- `enco` di `history`, `vision`, `guide`, dan semua `page_*`: `move` (bergerak), `still` (diam), atau `off` (tidak ada). `page_organization` selalu menampilkan Enco, jadi `off` dibaca `move`. `opening.encoShow` mengatur Enco di pembuka: `always`, `first` (hanya saat situs dibuka), atau `off`. Gambar diam ada di `client/src/revamp/world/img/enco`, gambar bergeraknya di `move/` dengan nama yang sama.
- `sky` mengatur suasana semua ilustrasi: `mode` (`clock` mengikuti jam pengunjung, `theme`, atau satu suasana tetap), `starts` (jam mulai pagi, siang, sore, malam), dan `pick` (pengunjung boleh menekan matahari). Hanya ada gambar siang dan malam; pagi dan sore memakai gambar siang yang diwarnai lewat CSS.
- `guide` mengatur isi halaman panduan calon mahasiswa. Kolom kosong memakai kalimat otomatis dari data prodi. Halaman dan HTML mesin pencari sama-sama memakai `applyGuideConfig` di `shared/prodi-guide.ts`.
- `team.views` berisi bentuk pengurus yang bisa dipilih pengunjung (`chart`, `building`, `cards`, `group`).
- `POST /api/settings/ui/:section/image` (multipart `file`, gambar saja): mengunggah ke folder `ilustrasi` situs atau komunitas yang sedang dibuka. Gambar baru dipakai setelah bagiannya disimpan, dan gambar yang diganti dihapus dari server.
- Izin ilustrasi: `ilustrasi.edit` untuk semua bagian (Owner, Admin, Ketua, Wakil Ketua, peran Medinfo, dan otomatis semua anggota Divisi Medinfo). Tanpa izin itu, pemegang izin halamannya tetap bisa mengatur bagiannya sendiri: `profil.edit`, `kelembagaan.edit`, `prodi.edit`, `toko.manage`, `karya.manage`, atau `home_settings.edit`. Daftarnya di `UI_SECTION_PERMISSION`.
- Situs komunitas memakai gaya klasik untuk lambang, sejarah, visi misi, dan pengurus sampai diganti sendiri. Saat situs memakai tampilan lama, tidak ada ilustrasi yang tampil.
- `decor.search` menampilkan pencarian berita, event, dan galeri di header (Ctrl+K); saat mati, tombol dan pintasannya hilang.
- `PUT /api/settings/home-image-slots` body fields observed: `slots`
- `PUT /api/settings/middleware` body fields observed: `updatedBy`

> [!IMPORTANT]
> Field di atas adalah hasil static scan sekitar route handler. Untuk perubahan implementasi, buka source file dan line yang tercantum untuk memastikan validasi lengkap, default value, dan transformasi data.

---

## Observed Response Shape

Static scan menemukan pola response berikut:

- Status JSON yang terdeteksi: `200/json, 400, 403, 500`
- Banyak endpoint existing HMPS masih memakai campuran `{ message }`, array langsung, object langsung, atau `{ success, data }` tergantung handler.
- Jangan menulis contoh response final kecuali sudah dicek pada handler spesifik.

Recommended response untuk endpoint baru tetap mengikuti SOP API:

```json
{
  "success": true,
  "message": "OK",
  "data": {}
}
```

---

## Technical Design

### Frontend Surface

| Concern | Actual Pattern |
|---------|----------------|
| Routing | Wouter route composition in `client/src/App.tsx` |
| Server State | TanStack React Query / API helper where implemented |
| UI States | Loading, empty, error, success state expected for async surfaces |
| Permission UX | UI guard is convenience only; backend remains source of truth |

### Backend Surface

| Concern | Actual Pattern |
|---------|----------------|
| Route orchestration | `server/routes.ts` for core modules; `server/routes/*.ts` for modular features |
| Business logic | `server/services/**`, storage helpers, or route-local orchestration |
| Data access | `server/main-storage.ts`, `server/tenant-storage.ts`, `db/models.ts`, `server/models/**` |
| Contracts | Mixed existing response style; new work should follow `docs/SOP/06-api-design.md` |

---

## Business Rules From Project Standards

1. Validate params/query/body before database or external service calls.
2. Enforce auth and permission on protected/dashboard/admin routes server-side.
3. For tenant-aware behavior, trust tenant context only from server resolver.
4. Never expose password hashes, OTP, JWT/session token, Gemini key, Google credential, SMTP password, backup URI, or raw stack trace.
5. Update `docs/api/endpoints.md`, OpenAPI docs, and this feature doc when endpoint behavior changes.

---

## Security & Tenant Notes

| Concern | Required Handling |
|---------|-------------------|
| Auth | Verify handler/middleware in source lines listed above |
| Permission | Verify permission key/check in handler before changing behavior |
| Tenant | Use `/api/c/:slug/*` resolver/storage when feature is tenant-aware |
| Upload | Validate MIME/size/path and cleanup temporary files |
| Logging | Log user/resource/tenant/action without secrets |

---

## Test Scenarios

| # | Scenario | Input/Action | Expected Output |
|---|----------|--------------|-----------------|
| 1 | Happy path | valid UI/API request | handler returns success response shown by source |
| 2 | Validation error | missing/invalid observed fields | safe 400/validation-style error if handler validates |
| 3 | Unauthorized | no/invalid session on protected route | 401 or 403 based on handler/middleware |
| 4 | Not found | invalid id/slug | 404 or safe message based on handler |
| 5 | Tenant boundary | wrong community slug/context | no cross-tenant data access |
| 6 | Regression | `npm run check` | TypeScript passes |

---

## Source References

- Feature doc: `02-public-content/01-homepage-settings-stats.md`
- UI: `/, /dashboard, /dashboard/settings`
- Endpoint sources: `server/routes.ts`
- Endpoint inventory: `docs/api/endpoints.md`
- Feature summary: `docs/features/feature-summary.md`

---

## Unknown / To Verify

- Exact full response body per endpoint should be confirmed in the listed handler before publishing external API docs.
- Some handlers build response objects through storage/service return values; inspect service/model before changing contracts.
- Client-side payload may include transformed fields not visible from backend static scan.

## Ringkasan dashboard (4.97.0)

- `GET /api/dashboard/todo` menghitung karya, shortlink, bukti bayar, chat toko, feedback, dan laporan bug yang menunggu. Tiap bagian hanya dihitung bila pengguna punya izinnya (`server/services/dashboard-todo.ts`).
- Menu dashboard dan syarat izinnya ada di `client/src/hooks/use-dashboard-nav.ts`, dipakai tampilan lama dan baru.

## Enco: kegiatan, kabar, dan benda (v4.100.0)

- Bagian `mascot` punya `energy` (`calm`, `normal`, `lively`), `activities` (kelompok kegiatan yang boleh), dan `reacts` (menanggapi pengunjung). Kalimat bisa memuat penanda seperti `{berita}` atau `{event}`; kalimat yang datanya belum ada dilewati. Daftar penanda: `shared/mascot-facts.ts`.
- Isi penanda dari `GET /api/mascot/facts` (hanya konten terbit, disimpan lima menit per situs). Di dashboard Enco mengabarkan pekerjaan dari `GET /api/dashboard/todo`.
- Reaksi halaman ada di `mascot/page-events.ts` dan hanya memakai peristiwa browser; isi ketikan tidak dibaca.
- Benda ada di `mascot/props.js`. Tiap benda punya titik pegang, lalu kedua tangan dihitung menuju titik itu. `props.glb` diunduh lima detik setelah Enco tampil, atau saat dibutuhkan bila mode hemat data aktif.
- Sumber model `props.glb` (semuanya CC0): Poly Haven untuk kamera, megafon, kaca pembesar, kardus, dan bantal; Quaternius lewat Poly Pizza untuk buku. Benda lain dirakit di kode.

## Pembuka situs (v4.107.0)

- Animasi saat situs utama dibuka dari luar: kampus muncul, Enco berjalan, dan nama himpunan tersusun dari angka 0 dan 1. Sekitar 3 detik pada kunjungan pertama, sekitar 1,4 detik saat dimuat ulang.
- Berpindah halaman di dalam situs tidak memutarnya. Halaman login, daftar, dashboard, dan situs komunitas tidak memakainya. Perangkat dengan "kurangi gerakan" dan bot langsung melihat halaman.
- Menyentuh, menggulir, atau mengetik langsung melewatinya.
- Diatur di Dashboard > Ilustrasi > Pembuka situs, bagian `opening`: `enabled`, `reload` (`short`, `full`, `off`), `title`, `line`, dan `places` (lima gedung). Izin: `ilustrasi.edit` atau `home_settings.edit`.
- Kode: `client/public/assets/intro/` (skrip dan gaya), `server/services/site-intro.ts` (penyisipan), `client/src/revamp/intro.ts` (pratinjau dashboard).

## Gambar sendiri untuk misi dan ruang divisi (v4.107.0)

- `vision.items[].image` mengganti gambar satu misi pada gaya kampus. `team.rooms[].image` mengganti latar ruang satu divisi. Kosong berarti memakai ilustrasi bawaan.

## Adegan Enco (v4.107.0)

- Selain kegiatan biasa, Enco merangkai adegan sendiri dari 63 gerakan (`shared/enco-moves.ts`), isi halaman, jam, dan tanggal (`mascot/scenes.ts`, `mascot/scene-lines.ts`). Adegan yang baru diputar diingat di peramban supaya tidak berulang.
- Halaman baru ikut dikenali dari alamat, judul, dan isinya. Di dashboard hanya judul bagian yang dibaca, bukan data.
- Enco menanggapi perbuatan pengunjung seperti menyaring, memilih teks, mengunggah, mencetak, atau menggulir cepat (`mascot/page-events.ts`), paling sering sekali tiap tujuh detik.
- Pengurus dapat menambah adegan di Dashboard > Settings > Tampilan: `mascot.scenes`, paling banyak 40 adegan, masing-masing 1 sampai 6 gerakan. Tombol Coba memutarnya langsung.
