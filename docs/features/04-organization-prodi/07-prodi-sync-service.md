# Prodi Sync Service

**Status**: Active | **Contract Confidence**: Partial from service scan | **Category**: organization prodi

---

## Deskripsi

Sinkronisasi data prodi dari sumber remote/internal untuk dosen, curriculum, lab, akreditasi, **kalender akademik UIN**, hub skripsi/PKL TI, feed pengumuman, serta seed panduan portal mahasiswa (NIM, email, SKKM, SKPI, Ma'had).

Scope sync: `all | profile | lecturers | curriculum | labs | accreditation | academicCalendar | studentResources`.

Student resources gagal secara terisolasi — tidak menggagalkan sync profil/kurikulum.

### Jadwal

| Sinkron | Kapan | Isi |
|---------|-------|-----|
| Student hub | tiap hari (interval bisa diubah), dan dalam satu jam setelah rilis yang menaikkan `HUB_VERSION` | pengumuman, skripsi, PKL, KKM, beasiswa kampus, kalender |
| Penuh | tanggal 1 pukul 03.00 WIB; diulang tiap hari selama `lastFullSyncAt` lebih dari 31 hari | profil, dosen, kurikulum, lab, akreditasi, lalu student hub |

### Sumber yang mati
- Halaman yang tidak terbaca **tidak pernah mengosongkan** data tersimpan. Alasannya dicatat di `syncWarnings` dan tampil di dashboard Prodi sebagai "Sumber yang belum terbaca".
- Halaman kurikulum S1 yang hilang atau tanpa mata kuliah dilewati. Buku kurikulum magister hanya menjadi pengganti untuk S2.
- Foto diunduh dulu, baru berkas lamanya dihapus.
- Portal beasiswa kementerian dapat menolak alamat server; kabarnya lalu hanya datang dari Kemahasiswaan.

### Suntingan manual
- Skripsi dan PKL: nama isian yang disunting dicatat di `manualFields` dan tidak ditimpa sinkron. Tombol **Perbarui otomatis lagi** mengosongkannya.
- Portal dan panduan: daftar bawaan dari `shared/prodi-student-hub.ts` dipakai sampai disunting (`portalsCustom`, `guidesCustom`).
- Pengumuman: yang dihapus masuk `hiddenAnnouncements`, yang ditulis sendiri bersumber `manual`; keduanya bertahan saat sinkron.
- Menyimpan dashboard hanya menandai bagian yang nilainya benar-benar berubah sebagai `overrides`.

### KKM
Tab `/prodi?tab=kkm` memuat panduan `kkm`, kabar berkategori `kkm` dari LP2M, dan tombol buku panduan terbaru yang dipilih dari kabar itu (`latestKkmGuide`).

### Kalender PDF
- File disimpan di `uploads/prodi/calendar/` (path relatif project root / `uploadDir`, bukan `cwd`).
- Sync di **server production** wajib agar unduh/pratinjau tidak 404.
- Jika `pdfUrl` di database ada tapi file hilang, sync mengunduh ulang. UI publik HEAD-check lokal lalu fallback ke `sourcePdfUrl`.
- Jika unduh Odoo gagal (IP/token), unggah manual via dashboard atau `POST /api/prodi/calendar/upload` (`prodi.sync`, multipart `file` + `yearStart`).

### Pengumuman
- Kategori: `thesis | wisuda | ukt | kalender | kkm | penelitian | beasiswa | lainnya`.
- Max **50 item per kategori** saat sync; UI publik **10/halaman** + pagination (termasuk filter Semua).
- Feed TI + UIN digeser **hingga 5 halaman** (`?paged=N`) dengan dedupe URL; excerpt hingga **~800 karakter** (ditampilkan penuh di UI).
- Auto-fetch: cron per jam; interval default **1 hari** (`announcementSyncIntervalDays`) menjalankan refresh **student hub penuh** (kalender + skripsi + PKL + pengumuman), dapat diubah di dashboard Prodi → tab Pengumuman.
- Cron hub **menghormati `autoSyncEnabled`** (sama seperti sync bulanan).
- **Keep-on-fail**: sumber pengumuman yang gagal memakai kabar sebelumnya dari sumber itu; skripsi/PKL error → keep field rich (`intro`/`subjects`/flowchart/dll); portals/guides **tidak di-force** jika sudah ada data manual.

### Hub Skripsi / PKL (konten penuh)
- Halaman resmi TI: `about-thesis` (kartu mata kuliah, dokumen), `thesis-procedure` (langkah dan syarat), `internship-pkl`, `scholarships` (penerima beasiswa kampus).
- Uji pembacaan: `npx tsx ops/verify/verify-prodi-hub.mts` (18 pemeriksaan, tanpa jaringan).
- Field tersimpan di `content.studentHub.skripsiHub` / `pklHub`:
  - `intro` — paragraf pembuka
  - `subjects[]` — nama, kode, SKS, prerequisite, `objectives[]`, `activities[]` (skripsi)
  - `flowchartImageUrl` — cache lokal di `uploads/prodi/skripsi/` atau `uploads/prodi/pkl/` (+ `flowchartSourceUrl` remote)
  - `notes[]` — catatan tambahan (PKL, mis. final report)
  - `documents` / `templates` / `actionLinks` / `sopPdf` — tautan form & dokumen
- UI publik (`HubResourceSection`) menampilkan intro → subjects → gambar alur → tahapan → dokumen.
- Dashboard editor memungkinkan koreksi manual intro/subjects/flowchart setelah sync.
- Portal & panduan mahasiswa berupa daftar pilihan (`DEFAULT_STUDENT_PORTALS` / `DEFAULT_STUDENT_GUIDES`) yang bisa disunting di dashboard. Alamat yang namanya sudah tidak terdaftar diberi keterangan di halaman publik.

---

## User Stories

1. Sebagai user/admin HMPS, saya ingin memakai **Prodi Sync Service** sesuai flow aplikasi.
2. Sebagai maintainer, saya ingin source file dan endpoint fitur ini eksplisit agar tidak hilang saat refactor.
3. Sebagai reviewer, saya ingin contract yang belum pasti ditandai partial, bukan dikarang.
4. Sebagai mahasiswa TI, saya ingin kalender akademik, portal, skripsi/PKL, dan panduan NIM di halaman Prodi.

---

## Observed Endpoints From Code

| Method | Endpoint | Source | Observed Input | Observed Response |
|--------|----------|--------|----------------|-------------------|
| POST | `/api/prodi/sync/run` | `server/routes.ts` | `{ scope, overwrite? }` | sync result / needsConfirm |
| POST | `/api/prodi/calendar/upload` | `server/routes.ts` | multipart `file`, `yearStart`, `yearEnd?` | `{ ok, pdfUrl, yearStart, yearEnd }` |
| GET | `/api/prodi` | public | — | content + `studentHub` defaults |

---

## Observed Request Shape

```json
{ "scope": "studentResources", "overwrite": false }
```

Valid scopes: all, profile, lecturers, curriculum, labs, accreditation, academicCalendar, studentResources.

---

## Observed Response Shape

Returns sync summary including `calendarYears`, `announcementCount`, `pklTemplates`, `studentResourcesOk` when relevant.

---

## Technical Design / Sources

- `server/services/prodi-sync.ts`
- `server/services/prodi-student-resources.ts`
- `shared/prodi-student-hub.ts`
- `client/src/pages/prodi.tsx`
- `client/src/components/prodi/student-hub-sections.tsx`
- `client/src/pages/dashboard/prodi.tsx`

### Official URL map (recheck 2026-08-08)

| Scope | Live source | Notes |
|-------|-------------|--------|
| Lecturers | `/lecturer-staff/` | old `/lecturer-and-staff/` = 404 |
| Curriculum S1 index | `/curriculum-for-undergraduate/` | cards use `href="#"`; sync seeds `curriculum/` (2020) + `curriculum-2024-dan-rps/` (2024) |
| Curriculum detail 2024 | `/curriculum-2024-dan-rps/` | Terbaru di situs resmi |
| Curriculum S2 index | `/curriculum-for-master/` | entries keyed by `level: s2` + year |
| Curriculum S2 2022 | `/curriculum-2022/` | table parser SEMESTER I–III |
| Curriculum S2 2024 | PDF OBE (HTML page still 404) | `Kurikulum-OBE-Magister-Informatika-2024-rev.pdf` as guidebook |
| Accreditation S1 | `/accreditation-certificate-for-undergraduate-s1/` + directory | Unggul 2024 LAM INFOKOM |
| Accreditation S2 | `/master-study-s2/` | `/accreditation-certificate-for-master-s2/` **removed (404)**; Baik Sekali LAM INFOKOM 2025; merge keeps historical rows |
| Curriculum Master | `/curriculum-for-master/` → `/curriculum-2022/` | link `curriculum-2024-for-master` still 404 on official site |
| Calendar | UIN `web/content` / faculty mirrors | 2026/2027 curated |

---

## Business Rules From Code / Project Standards

1. Validate input before execution.
2. Enforce auth/permission server-side when protected.
3. Use tenant context only from server-side resolver for tenant-aware operations.
4. Never expose secrets, OTP, token, credential, backup URI, API key, password hash, or raw stack trace.

---

## Test Scenarios

| # | Scenario | Input/Action | Expected Output |
|---|----------|--------------|-----------------|
| 1 | Happy path | valid request/call | success response/result from source |
| 2 | Unauthorized | missing auth where protected | 401/403 safe error |
| 3 | Invalid input | missing/invalid required field | safe error |
| 4 | Regression | `npm run check` | TypeScript passes |

---

## Unknown / To Verify

- Confirm exact runtime response body before publishing external API examples.
- Confirm client-side transforms before changing payload shape.
