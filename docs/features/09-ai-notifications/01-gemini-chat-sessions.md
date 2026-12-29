# Gemini Chat Sessions

**Status**: Active | **Contract Confidence**: Verified from route scan  | **Category**: ai notifications

---

## Deskripsi

Fitur **Gemini Chat Sessions** terdokumentasi ulang dari audit code HMPS New, bukan dari payload template. Endpoint, parameter, body field, dan status response di bawah berasal dari static scan terhadap route handler di `server/routes.ts` dan `server/routes/*.ts` dan hanya membaca file HMPS New.

---

## User Stories

1. Sebagai user/admin HMPS, saya ingin memakai fitur **Gemini Chat Sessions** melalui UI terkait agar kebutuhan operasional atau informasi terpenuhi.
2. Sebagai maintainer, saya ingin mengetahui endpoint dan source file aktual agar perubahan tidak salah kontrak.
3. Sebagai reviewer, saya ingin melihat field request/response yang terdeteksi dari code agar tidak mengandalkan contoh generik.

---

## UI / User Flow

| Item | Value |
|------|-------|
| UI routes/surfaces | `chat backend/UI surfaces` |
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
| GET | `/:id/messages` | `server/routes/chat.ts#L121` | params: id | 404, 500, 200/json |
| GET | `/history` | `server/routes/chat.ts#L143` | none observed in handler window | 500, 200/json |
| POST | `/message` | `server/routes/chat.ts#L162` | body: message, chatId, pageContext | 500, 200/json |
| GET | `/debug/apikeys` | `server/routes/chat.ts#L302` | none observed in handler window | 200/json |

---

## Observed Request Shape

- `POST /message` body fields observed: `message, pageContext`

> [!IMPORTANT]
> Field di atas adalah hasil static scan sekitar route handler. Untuk perubahan implementasi, buka source file dan line yang tercantum untuk memastikan validasi lengkap, default value, dan transformasi data.

---

## Observed Response Shape

Static scan menemukan pola response berikut:

- Status JSON yang terdeteksi: `200/json, 404, 500`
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

- Feature doc: `09-ai-notifications/01-gemini-chat-sessions.md`
- UI: `chat backend/UI surfaces`
- Endpoint sources: `server/routes/chat.ts`
- Endpoint inventory: `docs/api/endpoints.md`
- Feature summary: `docs/features/feature-summary.md`

---

## Unknown / To Verify

- Exact full response body per endpoint should be confirmed in the listed handler before publishing external API docs.
- Some handlers build response objects through storage/service return values; inspect service/model before changing contracts.
- Client-side payload may include transformed fields not visible from backend static scan.

## Membuka chat (5.2.0)

- Tombol bulat `.ai-chat-btn` di kanan bawah membuka chat dan selalu tampil. Menekan Enco 3D mengajaknya bermain; pengurus bisa mengembalikan Enco menjadi tombol chat di Dashboard > Settings (`mascot.play.tap = chat`). Di dashboard ia menetap di pojok kanan bawah sampai dipindahkan. Dilepas pelan, ia berdiri di titik itu di atas awan dan tempatnya diingat (`hmps-enco-spot`).
- Selama Enco menjadi tombol chat, tombol bulatnya hanya terlihat bila Enco disembunyikan, tidak berjalan di perangkat itu, atau sedang tertutup tulisan (`reachable` di `client/src/revamp/mascot/state.ts`).
- Tombol bulat bisa digeser dan menempel ke sisi layar terdekat (`client/src/hooks/use-floating.ts`, kunci `hmps-float-chat`). Tombol menu HP memakai hook yang sama (`hmps-float-menu-2`), bawaannya di tengah sisi kanan. Sentuhan harus ditahan sebentar sebelum tombol bergeser; usapan cepat menggulir halaman.
- Lambang tombolnya wajah Enco (`chat-icon.tsx`), dan Enco 3D bisa tinggal di dalamnya. Selama jendela terbuka ia ikut duduk, membaca, bekerja, dan menunjukkan jawaban; lihat bagian "Di tombol dan jendela chat" di [`03-enco.md`](../14-ilustrasi-maskot/03-enco.md).
- Jendela chat mengabarkan kejadiannya lewat `tellChat()` (`client/src/revamp/mascot/chat-events.ts`): buka, tutup, mengetik, terkirim, langkah, jawaban, galat, lampiran, obrolan baru, riwayat, hapus. Kejadian baru di chat ditambahkan di sana juga.
- Enco disembunyikan dan ditampilkan lagi dari tempat yang sama di jendela chat (ikon mata di kepala jendela dan tulisan di bawah kolom tulis). Footer juga punya tombol Tampilkan Enco lagi.
