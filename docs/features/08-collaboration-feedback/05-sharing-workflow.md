# Sharing Workflow

**Status**: Active | **Contract Confidence**: Verified from route scan  | **Category**: collaboration feedback

---

## Deskripsi

Fitur **Sharing Workflow** terdokumentasi ulang dari audit code HMPS New, bukan dari payload template. Endpoint, parameter, body field, dan status response di bawah berasal dari static scan terhadap route handler di `server/routes.ts` dan `server/routes/*.ts` dan hanya membaca file HMPS New.

---

## User Stories

1. Sebagai user/admin HMPS, saya ingin memakai fitur **Sharing Workflow** melalui UI terkait agar kebutuhan operasional atau informasi terpenuhi.
2. Sebagai maintainer, saya ingin mengetahui endpoint dan source file aktual agar perubahan tidak salah kontrak.
3. Sebagai reviewer, saya ingin melihat field request/response yang terdeteksi dari code agar tidak mengandalkan contoh generik.

---

## UI / User Flow

| Item | Value |
|------|-------|
| UI routes/surfaces | `shared content management` |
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
| POST | `/api/gdrive/check-access` | `server/routes.ts#L810` | body: url | 400, 200/json |
| POST | `/api/auth/forgot-password/request-otp` | `server/routes.ts#L1585` | body: email | 400, 429, 500, 200/json |
| POST | `/api/auth/change-password/request-otp` | `server/routes.ts#L1694` | none observed in handler window | 401, 404, 429, 500, 200/json |
| POST | `/api/auth/change-email/request-otp` | `server/routes.ts#L1907` | none observed in handler window | 401, 404, 429, 500, 200/json |
| POST | `/api/backups/restore/request-otp` | `server/routes.ts#L6072` | none observed in handler window | 400, 500, 200/json |
| POST | `/api/community/request-delete-otp` | `server/routes.ts#L9636` | none observed in handler window | 404, 429, 200/json |
| POST | `/api/registration/communities/:id/request-delete-otp` | `server/routes.ts#L9866` | params: id | 404, 400, 429, 200/json |
| GET | `/api/store/admin/access-summary` | `server/routes/store.ts#L789` | none observed in handler window | 500, 200/json |
| POST | `/manage/:id/decision` | `server/routes/feedback.ts#L613` | params: id; body: status, comment | 400, 404, 500, 200/json |
| POST | `/:entityType/:entityId/invite` | `server/routes/sharing.ts#L208` | params: entityType, entityId; body: targetUserId, permission | 400, 403, 404, 409, 201, 200/json |
| POST | `/:entityType/:entityId/request` | `server/routes/sharing.ts#L417` | params: entityType, entityId; body: permission | 409, 404, 201, 500, 200/json |
| POST | `/decision/:sharingId` | `server/routes/sharing.ts#L605` | params: sharingId; body: decision | 404, 500, 200/json |
| DELETE | `/:entityType/:entityId/access/:userId` | `server/routes/sharing.ts#L765` | params: entityType, entityId, userId: revokeUserId | 403, 404, 500, 200/json |
| GET | `/requestable` | `server/routes/sharing.ts#L1169` | query: entityType, q, limit | 400, 500, 200/json |

---

## Observed Request Shape

- `POST /api/gdrive/check-access` body fields observed: `url`
- `POST /api/auth/forgot-password/request-otp` body fields observed: `email`
- `POST /manage/:id/decision` body fields observed: `status`
- `POST /:entityType/:entityId/invite` body fields observed: `targetUserId`
- `POST /:entityType/:entityId/request` body fields observed: `permission`
- `POST /decision/:sharingId` body fields observed: `decision`

> [!IMPORTANT]
> Field di atas adalah hasil static scan sekitar route handler. Untuk perubahan implementasi, buka source file dan line yang tercantum untuk memastikan validasi lengkap, default value, dan transformasi data.

---

## Observed Response Shape

Static scan menemukan pola response berikut:

- Status JSON yang terdeteksi: `200/json, 201, 400, 401, 403, 404, 409, 429, 500`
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

## Aturan Akses

| Keadaan | Yang boleh dilakukan |
|---------|----------------------|
| Permintaan atau undangan belum disetujui | Hanya melihat judul |
| Akses `view` disetujui | Melihat isi, termasuk draf |
| Akses `edit` disetujui | Melihat dan mengubah; menghapus dan menayangkan tetap butuh izin modulnya |
| Kedaluwarsa (3 hari) atau dicabut | Tidak ada akses |

- Pemilik konten dan owner situs yang mengundang, menyetujui, dan mencabut. Bila akun pembuatnya sudah tidak ada, permintaan masuk ke owner situs. Penerima bisa melepas aksesnya sendiri, tetapi tidak bisa meneruskannya.
- Akses ke event induk berlaku juga untuk sub-event di bawahnya.
- Produk toko memakai `StoreProductShare` dan dikelola pemegang `toko.manage`. Berbagi satu produk tidak membuka chat, pesanan, pelanggan, atau ulasan.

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

- Feature doc: `08-collaboration-feedback/05-sharing-workflow.md`
- UI: `shared content management`
- Endpoint sources: `server/routes.ts`, `server/routes/feedback.ts`, `server/routes/sharing.ts`, `server/routes/store.ts`
- Endpoint inventory: `docs/api/endpoints.md`
- Feature summary: `docs/features/feature-summary.md`

---

## Unknown / To Verify

- Exact full response body per endpoint should be confirmed in the listed handler before publishing external API docs.
- Some handlers build response objects through storage/service return values; inspect service/model before changing contracts.
- Client-side payload may include transformed fields not visible from backend static scan.


