# Organization Periods Positions

**Status**: Active | **Contract Confidence**: Verified from route scan  | **Category**: organization prodi

---

## Deskripsi

Fitur **Organization Periods Positions** terdokumentasi ulang dari audit code HMPS New, bukan dari payload template. Endpoint, parameter, body field, dan status response di bawah berasal dari static scan terhadap route handler di `server/routes.ts` dan `server/routes/*.ts` dan hanya membaca file HMPS New.

---

## User Stories

1. Sebagai user/admin HMPS, saya ingin memakai fitur **Organization Periods Positions** melalui UI terkait agar kebutuhan operasional atau informasi terpenuhi.
2. Sebagai maintainer, saya ingin mengetahui endpoint dan source file aktual agar perubahan tidak salah kontrak.
3. Sebagai reviewer, saya ingin melihat field request/response yang terdeteksi dari code agar tidak mengandalkan contoh generik.

---

## UI / User Flow

| Item | Value |
|------|-------|
| UI routes/surfaces | `/kelembagaan, /dashboard/kelembagaan` |
| Frontend source | `client/src/App.tsx`, `client/src/pages/**`, targeted components/hooks |
| Backend source | Route table below |

Flow umum:

1. UI membuka route/surface di atas.
2. UI mengirim request ke endpoint yang relevan.
3. Backend melakukan validasi, auth/permission, dan tenant resolver bila endpoint tenant-aware.
4. Handler memanggil storage/service/model terkait.
5. Response dikembalikan sesuai handler aktual.

---

## Observed Endpoints From Code

| Method | Endpoint | Source | Observed Input | Observed Response |
|--------|----------|--------|----------------|-------------------|
| GET | `/api/organization/periods` | `server/routes.ts#L4589` | none observed in handler window | 500, 200/json |
| POST | `/api/organization/periods` | `server/routes.ts#L4599` | body: period | 400, 500 |
| DELETE | `/api/organization/periods/:period` | `server/routes.ts#L4636` | params: period | 500, 200/json |
| GET | `/api/organization/positions/:period` | `server/routes.ts#L4674` | params: period | 500, 200/json |
| GET | `/api/organization/positions` | `server/routes.ts#L4685` | none observed in handler window | 500, 200/json |
| POST | `/api/organization/positions` | `server/routes.ts#L4695` | body: period, positions | 400, 201, 500 |
| POST | `/api/organization/positions/copy` | `server/routes.ts#L4733` | body: sourcePeriod, targetPeriod | 201, 500 |
| DELETE | `/api/organization/positions/:period` | `server/routes.ts#L4820` | params: period | 500, 204 |

---

## Observed Request Shape

- `POST /api/organization/periods` body fields observed: `period`
- `POST /api/organization/positions` body fields observed: `period`
- `POST /api/organization/positions/copy` body fields observed: `sourcePeriod`

> [!IMPORTANT]
> Field di atas adalah hasil static scan sekitar route handler. Untuk perubahan implementasi, buka source file dan line yang tercantum untuk memastikan validasi lengkap, default value, dan transformasi data.

---

## Observed Response Shape

Static scan menemukan pola response berikut:

- Status JSON yang terdeteksi: `200/json, 201, 204, 400, 500`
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

- Feature doc: `04-organization-prodi/01-organization-periods-positions.md`
- UI: `/kelembagaan, /dashboard/kelembagaan`
- Endpoint sources: `server/routes.ts`
- Endpoint inventory: `docs/api/endpoints.md`
- Feature summary: `docs/features/feature-summary.md`

---

## Unknown / To Verify

- Exact full response body per endpoint should be confirmed in the listed handler before publishing external API docs.
- Some handlers build response objects through storage/service return values; inspect service/model before changing contracts.
- Client-side payload may include transformed fields not visible from backend static scan.

## Pergantian kepengurusan (v4.107.0)

1. Dashboard > Kelembagaan: buat periode baru, misalnya `2027-2028`.
2. Salin divisi dan jabatan dari periode sebelumnya, lalu ubah, tambah, atau hapus seperlunya.
3. Tambahkan anggotanya. Foto boleh menyusul; sementara itu tampil papan inisial.

- Halaman publik memilih periode terbaru yang sudah ada anggotanya, jadi periode yang masih kosong tidak mengosongkan halaman. Periode lama tetap bisa dipilih.
- Daftar periode menggabungkan catatan periode dengan periode yang dipakai anggota. Di situs komunitas, menyalin jabatan mengisi catatan periode yang sudah ada.
