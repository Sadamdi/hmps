# 🔗 API Endpoints — HMPS Project HIMATIF ENCODER

> **Daftar lengkap dan selalu terbaru: [daftar-endpoint.md](daftar-endpoint.md)** (dibuat dari kode). Mencobanya: `/api-docs`, caranya di [swagger-guide.md](swagger-guide.md).
>
> Halaman ini memuat aturan umum dan catatan perilaku yang tidak terlihat dari daftar itu.

---

## Base URL

```text
Main API    : http://localhost:5000/api
Tenant API  : http://localhost:5000/api/c/:slug
Store API   : http://localhost:5000/api/store
Public SSR  : http://localhost:5000/<route>
```

## Auth & Context Notes

- Auth menggunakan JWT cookie + session tracking.
- Dashboard/admin endpoint wajib permission server-side.
- Guest/public collaboration flow dapat memakai `x-guest-key`.
- Tenant-aware endpoint berjalan via `/api/c/:slug/*` setelah tenant resolver.
- Store endpoint mounted di `/api/store`.

---

## Endpoint Groups

| Group | Prefix | Notes |
|-------|--------|-------|
| Auth | `/api/auth` | login, session, OTP, profile, permission |
| Users/Roles/Permissions/Divisions | `/api/users`, `/api/roles`, `/api/permissions`, `/api/divisions` | identity admin |
| Berita | `/api/berita` | public + CMS + event relations |
| Library | `/api/library` | public + CMS + folder files |
| Events | `/api/events`, `/api/event-years` | archive, active home, CMS |
| Organization | `/api/organization` | periods, positions, members, auto-fill |
| Prodi | `/api/prodi` | public, manage, curriculum, media, sync |
| Settings/Home | `/api/settings`, `/api/info`, `/api/home-images` | site config, tenant/main identity, home assets |
| Social Feed | `/api/social-feed` | public YT/IG (beranda + items paginasi) + manage/logs/sync |
| Dashboard | `/api/stats`, `/api/dashboard` | stats/activity |
| Upload/GDrive | `/api/upload`, `/api/gdrive` | media and Drive integration |
| Community | `/api/communities`, `/api/registration`, `/api/register`, `/api/community` | registration + lifecycle |
| Store/Toko | `/api/store` | products, cart, orders, admin toko |
| Chat | `/api/chat` | Gemini chat |
| Comments | `/api/comments` | public/manage comments |
| Feedback | `/api/feedback` | feedback, moderation, bug reports |
| System Errors | `/api/system-errors` | bug otomatis (capture server/client, owner dashboard) |
| Server Monitor | `/api/monitor/v1` | metrik server live read-only, API key (docs/api/monitor-api.md) |
| Sharing | `/api/sharing` | invite/request/access notifications |
| Notifications | `/api/notifications` | SSE/preferences/webpush |
| Ops | `/api/backups`, `/api/assets`, `/api/admin` | backup, cleanup, migration |

---

## Auth

```text
GET  /api/auth/login-targets
POST /api/auth/login
POST /api/auth/login/google       # public + loginLimiter: Firebase ID token Google → sesi (email terdaftar saja; 4.29.0)
GET  /api/auth/firebase-config    # public: config publik Firebase Web SDK (enabled?) (4.29.0)
POST /api/auth/logout
POST /api/auth/revoke-all-sessions
GET  /api/auth/me
GET  /api/auth/sessions
POST /api/auth/sessions/revoke
PUT  /api/auth/profile
POST /api/auth/change-password
POST /api/auth/change-password/request-otp
POST /api/auth/change-password/confirm
POST /api/auth/forgot-password/request-otp
POST /api/auth/forgot-password/verify-otp
POST /api/auth/forgot-password/confirm
POST /api/auth/change-email/request-otp
POST /api/auth/change-email/confirm
GET  /api/auth/permissions
POST /api/auth/refresh-permissions
```

## Users, Roles, Permissions, Divisions

```text
GET    /api/users
POST   /api/users
PUT    /api/users/:id
DELETE /api/users/:id
POST   /api/users/:id/password
POST   /api/users/:id/email
PUT    /api/users/:id/role
GET    /api/users/:id/permission-overrides
PUT    /api/users/:id/permission-overrides
GET    /api/roles
GET    /api/roles/levels
GET    /api/roles/assignable
POST   /api/roles
POST   /api/roles/create-with-shift
PUT    /api/roles/:id
DELETE /api/roles/:id
GET    /api/permissions
POST   /api/permissions
POST   /api/admin/permissions/recompute-owner
GET    /api/divisions
GET    /api/divisions/available-positions
POST   /api/divisions
POST   /api/divisions/copy
PUT    /api/divisions/:id
PUT    /api/divisions/order
DELETE /api/divisions/:id
```

## Berita

```text
GET    /api/berita
GET    /api/berita/manage
GET    /api/berita/:id
GET    /api/berita/:id/:slug
GET    /api/berita/:id([a-fA-F0-9]{24})/:slug
GET    /api/berita/slug/:slug
GET    /api/berita/:id/events
GET    /api/berita/slug/:slug/events
GET    /api/berita/:id/related
GET    /api/berita/slug/:slug/related
POST   /api/berita
PUT    /api/berita/:id
DELETE /api/berita/:id
POST   /api/berita/:id/copy-to-event
POST   /api/berita/:id/attach-event
DELETE /api/berita/:id/attach-event/:eventId
```

## Library

```text
GET    /api/library
GET    /api/library/manage
GET    /api/library/:id
GET    /api/library/slug/:slug
GET    /api/library/:id/related
GET    /api/library/:libraryId/folder/:folderId/files
POST   /api/library
PUT    /api/library/:id
DELETE /api/library/:id
```

## Events

```text
GET    /api/event-years
GET    /api/event-years/:id/events-count
POST   /api/event-years
PATCH  /api/event-years/:id
PATCH  /api/event-years/:id/activate
PATCH  /api/event-years/:id/deactivate
DELETE /api/event-years/:id
GET    /api/events/published
GET    /api/events/active-home
GET    /api/events/by-year/:year
GET    /api/events/year/:year/slug/:slug
GET    /api/events
GET    /api/events/:id
GET    /api/events/:id/related
POST   /api/events
PATCH  /api/events/:id
DELETE /api/events/:id
POST   /api/events/:id/copy-to-berita
POST   /api/events/:id/attach-berita
DELETE /api/events/:id/attach-berita/:beritaId
```

## Organization

```text
GET    /api/organization/periods
POST   /api/organization/periods
DELETE /api/organization/periods/:period
GET    /api/organization/positions
GET    /api/organization/positions/:period
GET    /api/organization/divisions/:period
GET    /api/organization/overview?period=   # periode, anggota, divisi, jabatan sekaligus (publik)
GET    /api/organization/chairs             # ketua tiap periode yang sudah punya foto (publik)
POST   /api/organization/positions
POST   /api/organization/positions/copy
POST   /api/organization/structure/copy
POST   /api/organization/structure-auto-fill
POST   /api/organization/structure-auto-fill/apply
DELETE /api/organization/positions/:period
GET    /api/organization/members
GET    /api/organization/members/:id
POST   /api/organization/members
PUT    /api/organization/members/:id
DELETE /api/organization/members/:id
```

## Prodi

```text
GET  /api/prodi
GET  /api/prodi/preview                    # berkas resmi lewat simpanan server; halaman galat ramah bila sumbernya mati
GET  /api/prodi/link-status                # tautan Prodi yang dihapus atau butuh izin pemiliknya
GET  /api/prodi/manage
GET  /api/prodi/curriculum/:year
PUT  /api/prodi/manage
POST /api/prodi/curriculum/year
POST /api/prodi/upload/photo/member
POST /api/prodi/upload/photo/lab
POST /api/prodi/upload/photo/org-structure
POST /api/prodi/sync/run
POST /api/prodi/calendar/upload
```

Notes (4.13.0+): `GET /api/prodi` returns `curriculumByLevel.{s1,s2}` and `curriculumMeta.levels`; flat `curriculumByYear` remains S1-only for compatibility. `POST /api/prodi/curriculum/year` accepts optional `level` (`s1`|`s2`). Sync scope `curriculum` crawls undergraduate + master years.

## Settings, Home Images, Dashboard

```text
GET    /api/info              # { slug, name, isTenant } — via /api/c/:slug/info on tenant
GET    /api/settings                        # uiConfig.seasons.graduations (tanggal wisuda dari pengumuman kampus) ditambahkan server, tidak tersimpan
PUT    /api/settings
PUT    /api/settings/home-config
PUT    /api/settings/ui/:section
POST   /api/settings/ui/:section/image      # gambar ilustrasi, multipart `file`
PUT    /api/settings/home-image-slots
POST   /api/settings/reset
GET    /api/settings/middleware   # mainOnly + owner only (+ middleware.manage)
PUT    /api/settings/middleware   # mainOnly + owner only; toggles allEnabled + per-module flags
GET    /api/home-images/active
GET    /api/home-images
POST   /api/home-images
PUT    /api/home-images/:year
DELETE /api/home-images/:year
POST   /api/home-images/:year/set-active
POST   /api/home-images/:year/copy
POST   /api/home-images/:year/upload/:slot
POST   /api/home-images/:year/upload-person/:slot
POST   /api/home-images/:year/banner-render
DELETE /api/home-images/:year/slot/:slot
DELETE /api/home-images/:year/person/:slot
GET    /api/stats
GET    /api/dashboard/stats
GET    /api/mascot/facts                  # isi terbaru untuk kalimat Enco; publik, tenant-aware, disimpan 5 menit
GET    /api/mascot/picks                  # bahan rekomendasi Enco; publik, tenant-aware; `facts` (inti, tempat, tanggal selesai, jumlah foto, pembaca, harga, stok) dibaca otomatis; disimpan 2 menit dan disegarkan saat isi berubah
GET    /api/mascot/tips                   # saran Enco di dashboard sesuai izin; perlu masuk, tenant-aware
GET    /api/dashboard/todo                  # pekerjaan menunggu sesuai izin; butuh dashboard.view
GET    /api/dashboard/activities
POST   /api/dashboard/log-activity
GET    /api/dashboard/visitor-stats
GET    /api/dashboard/active-visitors
GET    /api/dashboard/engagement-heatmap
GET    /api/dashboard/berita-leaderboard   # ?range=1d|3d|7d|30d|all&metric=views|comments
GET    /api/dashboard/system-health
GET    /api/og/drive/:fileId           # thumbnail og:image galeri Drive (publik, hanya file galeri published, cache 7 hari)
GET    /api/og/berita/:hash            # JPEG share-safe cover berita lokal untuk WhatsApp/Facebook (cache 7 hari)
GET    /api/dashboard/processes        # ?sort=cpu|memBytes|diskReadRate|diskPercent|sockets|threads|uptimeSec|pid|name&dir=asc|desc&limit=5..100 · perm overview.process_monitor (default Owner) · situs utama saja
GET    /api/dashboard/security-monitor
GET    /api/dashboard/login-attempts
GET    /api/dashboard/content-performance
```

## Social Feed (YouTube / Instagram beranda)

```text
GET  /api/social-feed              # public: slice beranda per kategori + counts + live (4.25.0; profiles + pinned 4.27.0)
GET  /api/social-feed/items        # public: paginasi ?platform=youtube|instagram&kind=&offset=&limit= (4.25.0; profiles + pinned 4.27.0)
GET  /api/social-feed/manage       # auth + social_feed.view (config, cache, status, logs, jadwal, instagramSession 4.26.0)
GET  /api/social-feed/manage/logs  # auth + social_feed.view (4.25.0)
PUT  /api/social-feed/manage       # auth + social_feed.edit (config v2, Zod)
POST /api/social-feed/sync         # auth + social_feed.sync, body {platform?, full?}, cooldown 60 dtk → 429; backfill → 202 (4.27.0)
POST /api/social-feed/instagram-session  # auth + social_feed.edit, situs utama saja, body {session: JSON cookie}; 400 INVALID_SESSION (4.60.0)
```

## Upload & Google Drive

```text
POST /api/upload
POST /api/upload/content-image
POST /api/upload/event-content-image
POST /api/upload/berita-attachment
POST /api/upload/filosofi
POST /api/gdrive/check-access
POST /api/gdrive/media-url
POST /api/gdrive/folder-contents
GET  /api/gdrive/stream/:fileId
GET  /api/test/protection
```

## Community Registration & Lifecycle

```text
GET    /api/communities
GET    /api/registration/codes
POST   /api/registration/codes
PATCH  /api/registration/codes/:id
DELETE /api/registration/codes/:id
DELETE /api/registration/codes/:id/permanent
GET    /api/registration/communities
GET    /api/registration/communities/health
POST   /api/register/validate-code
POST   /api/register/upload
POST   /api/register/community
PUT    /api/registration/communities/:id
DELETE /api/registration/communities/:id
POST   /api/registration/communities/:id/repair
POST   /api/registration/communities/:id/request-delete-otp
POST   /api/registration/communities/:id/verify-delete-otp
POST   /api/community/request-delete-otp
POST   /api/community/verify-delete-otp
DELETE /api/community
```

## Store / Toko — `/api/store`

```text
GET    /public/settings
GET    /public/products
GET    /public/products/:slug
GET    /public/categories
GET    /public/campaigns
GET    /public/bundles
GET    /public/bundles/:slug
GET    /public/gdrive-image/:fileId
GET    /public/regional/provinces
GET    /public/regional/provinces/:code/regencies
GET    /public/regional/regencies/:code/districts
GET    /public/regional/districts/:code/villages
GET    /cart
POST   /cart/items
PATCH  /cart/items/:productId
DELETE /cart/items/:productId
POST   /cart/bundles                             # body: bundleId, qty, selections[{itemIndex,variantId}] (isi paket mode "pilih ukuran")
PATCH  /cart/bundles/:bundleId                   # ?lineKey= untuk baris dengan pilihan ukuran tertentu
DELETE /cart/bundles/:bundleId                   # ?lineKey=
POST   /cart/draft
POST   /checkout
POST   /direct-checkout
POST   /buy-link
POST   /shipping/quote
GET    /my-orders
GET    /orders/:orderNo
POST   /payment-preview                          # hitung DP/sisa & pemisahan pesanan per kanal bayar (sebelum checkout)
POST   /orders/:orderNo/payment-proof            # pembeli upload bukti bayar (gambar ≤5MB → WebP di DB); ?inv= / sesi
GET    /orders/:orderNo/payment-proof/:paymentId # pembeli lihat bukti sendiri (private, no-store)
POST   /orders/:orderNo/email                     # pembeli menambah/mengganti email (kabar pesanan); ?inv= / sesi
POST   /orders/:orderNo/cancel                   # batal sendiri bila belum bayar; selain itu permintaan batal ke admin
GET    /admin/orders/:orderNo/payment-proof/:paymentId   # admin lihat bukti
PATCH  /admin/orders/:orderNo/payments/:paymentId        # admin verify|reject{reason}[, amount]
POST   /admin/orders/:orderNo/payments                   # admin catat pembayaran manual (terverifikasi)
GET    /admin/preorders                                  # daftar pesanan pre-order (?paymentStatus=&overdue=1)
GET    /admin/access-summary
GET    /admin/settings
PUT    /admin/settings
GET    /admin/products
POST   /admin/products
GET    /admin/products/:id
PATCH  /admin/products/:id
DELETE /admin/products/:id
PATCH  /admin/products/reorder
GET    /admin/products/:id/shares
POST   /admin/products/:id/shares
DELETE /admin/shares/:shareId
GET    /admin/categories
POST   /admin/categories
PATCH  /admin/categories/:id
DELETE /admin/categories/:id
GET    /admin/bundles
POST   /admin/bundles
GET    /admin/bundles/:id
PATCH  /admin/bundles/:id
DELETE /admin/bundles/:id
GET    /admin/campaigns
POST   /admin/campaigns
PATCH  /admin/campaigns/:id
DELETE /admin/campaigns/:id
GET    /admin/orders
PATCH  /admin/orders/:orderNo
DELETE /admin/orders
DELETE /admin/orders/:orderNo
POST   /admin/upload-product-image
POST   /admin/uploads/cleanup
```

## Chat, Comments, Feedback, Sharing, Notifications

```text
# /api/chat
GET /all
POST /new
DELETE /:id
GET /:id/messages
GET /history
POST /message
DELETE /
GET /debug/apikeys

# /api/ai
POST /enhance-content   # auth + permission: perbaiki teks form dashboard (before/after JSON)

# /api/comments
GET /
GET /count
GET /manage
POST /                 # commentRateLimiter; body/displayName plain-text sanitized (XSS reject)
PATCH /:id             # body sanitized
DELETE /:id

# /api/feedback
POST /                 # public + feedbackRateLimiter; body/extraFields XSS-rejected; isVisibleCard default false; stores ipHash
GET /public            # query: limit (default 40, max 100); only isVisibleCard=true
GET /ratings
PATCH /own/:id         # guest key; body plain-text sanitized
DELETE /own/:id
GET /manage            # auth feedback.view; query page/limit default 1/20 (max 100)
GET /manage/ratings
GET /manage/counts-by-target
PATCH /manage/:id/visibility
POST /manage/:id/reply
POST /manage/:id/decision
PATCH /manage/:id
DELETE /manage/:id
GET /config
GET /manage/config
PATCH /manage/config
PATCH /manage/footer-display
POST /bug-report
GET /bug-report/count
GET /bug-report/list          # owner: filter status/dateFrom/dateTo/q/sort/page/limit
PATCH /bug-report/:id/status
POST /bug-report/:id/reply
DELETE /bug-report/:id

# Pindah peran (4.46.0)
POST   /api/auth/switch-to-staff  # pembeli (email terverifikasi, juga pengurus) → sesi pengurus; 403 bila bukan pengurus, 409 bila perlu pilih konteks
POST   /api/buyer/from-staff      # pengurus login → buka/buat akun pembeli (email pengurus, password disalin), sesi pembeli terbit

# /api/auth/google/identify  (pintu login tunggal, tanpa sesi)
POST   /api/auth/google/identify  # publik: {idToken} → {email, name, isStaff, isBuyer}; klien memilih alur pengurus/pembeli/pilih/onboarding

# Produk dihapus (4.51.0)
POST   /api/store/admin/products/:id/restore   # toko.manage: pulihkan produk yang dihapus (kembali sebagai draft)
POST   /api/store/admin/bundles/:id/restore    # idem untuk bundling
GET    /api/store/admin/products?deleted=1     # daftar yang dihapus (default disembunyikan)

# Statistik produk (4.50.0)
POST   /api/store/public/favorite   # publik: {kind: product|bundle, id, on} → {favoriteCount}; 1 pemilik (akun/sesi tamu) = 1 favorit
POST   /api/store/public/view       # publik: {kind, id} → {counted}; dedupe 30 menit, bot dilewati

# Ulasan produk (4.47.0) — tenant-aware: /api/store/* dan /api/c/:slug/store/*
GET    /api/store/public/products/:id/reviews      # publik: ringkasan bintang + daftar (?page&limit<=20&sort=new|high|low&star=1-5; sort=media = hanya yang ada foto/video) + viewer {canReview, mine}
GET    /api/store/orders/:orderNo/reviews          # pembeli: produk di pesanan + ulasannya
POST   /api/store/orders/:orderNo/reviews          # pembeli (multipart: productId, rating 1-5, comment<=1000, anonymous, media[] maks 4 foto + 1 video); pesanan harus selesai, 1 pesanan x 1 produk = 1 ulasan
PATCH  /api/store/reviews/:id                      # pemilik (multipart; keepMedia = JSON URL yang dipertahankan)
DELETE /api/store/reviews/:id                      # pemilik
POST   /api/store/reviews/:id/report               # publik, 1 laporan per pelapor: {reason: spam|kasar|tidak_relevan|privasi|lainnya, note<=200}
GET    /api/store/admin/reviews                    # toko.reviews.manage / toko.manage (?filter=all|reported|hidden&q&page)
GET    /api/store/admin/reviews/:id/reports
PATCH  /api/store/admin/reviews/:id                # {status: visible|hidden, reason}
DELETE /api/store/admin/reviews/:id

# /api/buyer  (Akun pembeli toko — terpisah dari akun staf; juga /api/c/:slug/buyer/*)
POST   /register              # publik: daftar (nama, email, password, phone?) → OTP email
POST   /register/verify       # publik: {challengeId, code} → login + klaim pesanan lama
POST   /login                 # publik: email + password
POST   /google                # publik: {idToken} Firebase → masuk; bila belum punya akun → {needsOnboarding, email, name} (akun BELUM dibuat)
POST   /google/complete       # publik: {idToken, name, phone?, password, confirmPassword} → buat akun (email dari Google), masuk, klaim pesanan lama
POST   /logout                # cabut sesi saat ini
GET    /me                    # akun yang login (null bila tamu)
PATCH  /me                    # pembeli: nama, phone, notifyPrefs {orderStatus, paymentReminders}
POST   /password/otp          # publik/pembeli: OTP atur ulang password (jawaban sama walau email tak terdaftar)
POST   /password/reset        # publik: {challengeId, code, newPassword} → cabut semua sesi lama
POST   /email/change          # pembeli: {newEmail} → OTP ke email baru
POST   /email/verify          # pembeli: {challengeId, code}
GET    /orders                # pembeli: pesanan di semua toko (utama + komunitas)
POST   /orders/claim          # pembeli: {link} link invoice berisi ?inv=
GET    /sessions              # pembeli: sesi aktif (device, ip, location, createdAt, lastActive, current)
DELETE /sessions/:id          # pembeli: cabut sesi
POST   /sessions/revoke-others # pembeli: keluar dari perangkat lain
GET    /addresses             # pembeli: alamat tersimpan
PUT    /addresses             # pembeli: {addresses[]} maks 5, satu utama
GET    /favorites?store=      # pembeli: favorit per toko (main | slug komunitas)
PUT    /favorites             # pembeli: {store, productIds[]}
POST   /delete/otp            # pembeli: kirim kode konfirmasi hapus akun
POST   /delete                # pembeli: {challengeId, code} → anonimkan akun, keluar semua perangkat

# /api/store/admin/customers  (Pelanggan toko — akun pembeli yang pernah memesan di toko ini)
GET    /                      # toko.customers.view | toko.manage (email/HP disamarkan tanpa toko.customers.manage)
GET    /:id                   # detail + pesanan di toko ini
PATCH  /:id/status            # toko.customers.manage, hanya toko utama: {status: active|blocked} (blokir = keluar semua perangkat)

# /api/system-errors  (Bug Otomatis)
POST   /report            # publik + optional auth, rate-limited (lapor dari client)
GET    /list              # owner: filter status/severity/source/statusCode/excludeStatusCode/isTenant/communitySlug/dateFrom/dateTo/q/sort/page/limit
GET    /count             # owner: ringkasan status, severity, dan byStatusCode (0 = error client)
GET    /:id               # owner: detail
PATCH  /:id/status        # owner: new|investigating|resolved|ignored
POST   /:id/analyze       # owner: jalankan ulang analisis AI
POST   /cleanup-noise    # owner: hapus catatan lama yang bukan bug (404 probe bot, noise browser); {dryRun:true} hanya menghitung
DELETE /:id               # owner: hapus

# /api/sharing
POST /:entityType/:entityId/invite
POST /:entityType/:entityId/request
POST /decision/:sharingId
DELETE /:entityType/:entityId/access/:userId
GET /my-summary
GET /notifications
POST /notifications/read
GET /users/search
GET /:entityType/:entityId
GET /requestable

# /api/notifications
GET /stream
GET /stream/stats
GET /preferences
PATCH /preferences
GET /webpush/vapid-key
GET /webpush/subscription-status
POST /webpush/subscribe
DELETE /webpush/unsubscribe
```


## Karya Mahasiswa TI — `/api/karya`

Akun mahasiswa terpisah dari akun staf dan pembeli (cookie `studentToken`, JWT `aud: student`). Hanya situs utama (tidak ada di `/api/c/:slug`).
Pendaftaran mandiri: email `NIM@student.uin-malang.ac.id`, NIM 12 digit, kode prodi digit 3–6 = `0605` (TI, angkatan berapa pun; env `KARYA_PRODI_CODES`).

```text
# Auth mahasiswa (publik / cookie studentToken)
GET    /api/karya/auth/config                    # publik: enabled, registrationOpen, reviewMode, uploadsEnabled, googleEnabled, limits, categories
POST   /api/karya/auth/register                  # {name, email, password} → langsung masuk (belum aktivasi) + email aktivasi kode & link 24 jam; email non-TI → 403 NOT_TI_STUDENT
POST   /api/karya/auth/register/verify           # {challengeId, code: 6 digit | token link} → aktivasi
POST   /api/karya/auth/activation/resend         # mahasiswa: kirim ulang aktivasi
POST   /api/karya/auth/activation/resend-public  # tanpa login: {email} → kirim ulang aktivasi (jawaban generik)
POST   /api/karya/auth/password-targets          # pintu /login: {email, password} → {student, buyer, studentEligible} tanpa membuat sesi
POST   /api/karya/auth/login                     # {email, password}; STUDENT_BLOCKED / STUDENT_SUSPENDED / EMAIL_UNVERIFIED
POST   /api/karya/auth/google                    # {idToken}; akun baru → {needsOnboarding, email, name}
POST   /api/karya/auth/google/complete           # {idToken, name, password, confirmPassword}
POST   /api/karya/auth/logout
GET    /api/karya/auth/access                    # sesi pembeli: state ready|exists|not_uin|not_ti|blocked|closed|opted_out|disabled|guest
POST   /api/karya/auth/from-buyer                # {reactivate?} aktifkan Karya TI dari sesi pembeli (email kampus TI terverifikasi)
GET    /api/karya/auth/me                        # data.student | null
POST   /api/karya/auth/password/otp              # {email} (jawaban generik)
POST   /api/karya/auth/password/reset            # {challengeId, code, newPassword} → cabut semua sesi
POST   /api/karya/auth/password/change           # mahasiswa: {currentPassword, newPassword} → kirim kode & link (10 menit), password BELUM berubah
POST   /api/karya/auth/password/change/confirm   # {challengeId, code | token link} → pasang password baru, cabut semua sesi
GET    /api/karya/auth/sessions                  # mahasiswa
DELETE /api/karya/auth/sessions/:id
POST   /api/karya/auth/sessions/revoke-others
POST   /api/karya/auth/delete/otp                # mahasiswa
POST   /api/karya/auth/delete                    # {challengeId, code} → hapus akun + karya + file + shortlink

# Profil & karya milik sendiri (mahasiswa)
PATCH  /api/karya/me/profile                     # name, username, headline, bio, skills[], social{github,gitlab,linkedin,instagram,website,cv}, profilePublic, avatarUrl (hanya avatars.githubusercontent.com / *.googleusercontent.com), profileReadme | profileReadmeMarkdown, profileReadmeSync (username GitHub untuk sinkron README otomatis; '' = mati; unggah .md mematikannya)
POST   /api/karya/me/profile/import-github       # {username} → name, bio, website, avatarUrl, githubUrl, profileReadmeHtml (README repo username/username, selalu diambil ulang tanpa cache) — tidak menyimpan otomatis
POST   /api/karya/me/warnings/:id/ack            # tandai peringatan pengurus (akun/karya) sudah dibaca
GET    /api/karya/me/username-available?u=       # {username, valid, available} — onboarding username
POST   /api/karya/me/profile/import              # {source: link/username GitHub|GitLab|Bitbucket, provider?} → profil + suggestedUsername/suggestedAvailable (tidak menyimpan)
POST   /api/karya/me/link-preview              # {url https} → title, description, siteName, images[{url,sig}], source, categories, tags (Open Graph / oEmbed YouTube-Vimeo; anti-SSRF)
POST   /api/karya/me/contributors/resolve        # {input: username/link Karya TI | username/link GitHub} → kandidat kontributor (akun Karya TI bila tertaut)
POST   /api/karya/me/projects/:id/contributors/sync  # ambil ulang contributor repo GitHub karya sendiri
GET    /api/karya/me/contributions               # karya orang lain tempat aku kontributor
POST   /api/karya/me/contributions/:id/visibility  # {hidden} sembunyikan/tampilkan di profilku
POST   /api/karya/admin/contributors/sync        # karya.manage · {limit?, force?} backfill kontributor karya lama
POST   /api/karya/admin/projects/reclassify      # karya.manage · {limit?, force?} klasifikasi ulang kategori/tag dari bahasa repo
# Notifikasi web push (4.72.0): /api/notifications/webpush/subscribe kini menautkan perangkat ke sesi mahasiswa
# (studentId) & pembeli (customerId) bila ada, dan menerima preferences: storeOrder, karyaStatus, karyaNew,
# scholarship, internship, announcement (selain news/event/commentReply/feedbackReply/bugReply). Hanya kunci
# yang dikirim yang diubah. /webpush/subscription-status menambah linked {student,buyer,admin} & preferences.
GET    /api/karya/public/categories              # kategori yang dipakai karya tayang (bawaan + buatan mahasiswa) + jumlah
GET    /api/karya/public/students?q=&angkatan=&page=  # direktori profil publik (tanpa email/NIM) + projectCount, topTags
POST   /api/karya/me/avatar                      # multipart file (gambar ≤5 MB → WebP 400px)
POST   /api/karya/me/content-image               # multipart file: gambar deskripsi rich text (ikut kuota)
GET    /api/karya/me/projects/:id/preview        # pratinjau karya sendiri (noindex)
GET    /api/karya/me/profile/preview             # pratinjau profil sendiri
GET    /api/karya/me/projects
POST   /api/karya/me/projects                    # title, summary, description, role, category, tags, year, repoUrls[], links[], related[], visibility, action=draft|submit
GET    /api/karya/me/projects/:id
PATCH  /api/karya/me/projects/:id                # + coverMediaId, mediaCaptions
DELETE /api/karya/me/projects/:id
POST   /api/karya/me/projects/:id/media          # multipart file: gambar ≤5 MB (maks 8) / video ≤30 MB (maks 1); kuota 100 MB per mahasiswa
DELETE /api/karya/me/projects/:id/media/:mediaId
POST   /api/karya/me/repo-preview                # {url} repo publik → info + readme{summary, descriptionHtml (disanitasi), images[], youtube[], videoFiles[]}
GET    /api/karya/me/stats
GET    /api/karya/me/shortlinks
POST   /api/karya/me/shortlinks                  # {slug, targetUrl https}
DELETE /api/karya/me/shortlinks/:id

# Publik
GET    /api/karya/public/projects                # ?q&tag&category&angkatan&sort=latest|popular&page&limit≤48 → data + meta
GET    /api/karya/public/tags
GET    /api/karya/public/tags/:tag                # total + tag terkait
GET    /api/karya/cover/:slug                     # sampul template PNG (?theme=dark|light), og:image
GET    /api/karya/public/projects/:slug          # 404 bila privat/belum disetujui/disembunyikan/akun nonaktif
GET    /api/karya/public/students/:username      # 404 bila profil privat / belum aktivasi; tanpa karya tetap tampil (indexable=false); redirectTo bila username lama

# Verifikasi email (semua alur OTP: kode 6 digit + link sekali pakai di email; pakai salah satunya → keduanya hangus)
GET    /api/verify/info?c=<challengeId>          # tujuan, jenis akun, email tersamar, state ready|used|expired|locked|replaced (tidak memakai token)
POST   /api/buyer/register/resend                # {email} → kirim ulang verifikasi pembeli (data.challengeId | null)

# Admin (pengurus: karya.view / karya.manage — owner, chair, vice_chair, medinfo + divisi Medinfo)
GET    /api/karya/admin/overview
GET    /api/karya/admin/projects                 # ?status&q&page
POST   /api/karya/admin/projects/:id/review      # {action: approve|revision|hide|unhide|feature|unfeature, note}
DELETE /api/karya/admin/projects/:id
GET    /api/karya/admin/students                 # ?q&status=active|suspended|blocked|pending
POST   /api/karya/admin/students                 # {email, name, allowNonUin?}
POST   /api/karya/admin/students/:id/moderate    # {action: suspend|unsuspend|block|unblock|logout, days?, reason?}
GET    /api/karya/admin/students/:id             # detail akun + semua karya (termasuk draf) + shortlink
POST   /api/karya/admin/students/:id/warn        # {message (5–1000), notifyEmail?=true}
POST   /api/karya/admin/projects/:id/warn        # {message, notifyEmail?} — karya status apa pun (draf/menunggu/tayang)
DELETE /api/karya/admin/students/:id
GET    /api/karya/admin/shortlinks               # ?status
POST   /api/karya/admin/shortlinks/:id           # {action: approve|enable|disable}
DELETE /api/karya/admin/shortlinks/:id
GET    /api/karya/admin/settings
PATCH  /api/karya/admin/settings                 # {enabled, registrationOpen, reviewMode, shortlinkReview, uploadsEnabled}
```

## Ops

```text
GET  /api/backups/monthly
POST /api/backups/now
POST /api/backups/restore/request-otp
POST /api/backups/restore/confirm
GET  /api/assets/trash
PUT  /api/assets/trash
POST /api/assets/trash/run
POST /api/assets/trash/restore
GET    /api/recycle
GET    /api/recycle/:id/picture
POST   /api/recycle/:id/restore
DELETE /api/recycle/:id
POST /api/admin/migrate-community-media
```

## Public SSR / SPA Routes

```text
GET /sitemap.xml          # main + active tenant landing/berita; 200 even on generator error
GET /:slug                # tenant SSR shell (active community only)
GET /:slug/berita/:articleSlug
GET /
GET /berita
GET /berita/:id/:slug
GET /berita/:slugOrId
GET /events
GET /events/:year/:eventId
GET /library
GET /library/:id
GET /toko
GET /toko/:slug
GET /karya                       # SPA daftar karya
GET /karya/:slug                 # SSR meta + JSON-LD CreativeWork; privat/tidak ada → noindex
GET /karya/mahasiswa/:username   # SSR meta + JSON-LD ProfilePage; username lama → 301; tidak publik → noindex; kosong → tampil + noindex
GET /karya/tag/:tag              # SSR CollectionPage; < 2 karya → noindex
GET /verifikasi                  # halaman link verifikasi email (noindex)
GET /daftar                      # pilih jenis akun: Mahasiswa TI / Pembeli (noindex)
GET /karya/masuk|daftar|saya     # noindex
GET /go/:slug                    # shortlink mahasiswa → 302 (aktif saja), X-Robots-Tag noindex
GET /profil
GET /kelembagaan
GET /prodi
GET /login
GET /error
GET /^\/dashboard(\/.*)?$/
```

Sitemap helper: `server/services/seo-sitemap.ts` (image/video namespaces for Google/Bing discovery).

---

## OpenAPI

- Static spec: [`../openapi.json`](../openapi.json)
- HTML viewer: [`../api-docs.html`](../api-docs.html)
- Pemeriksa: `npx tsx ops/verify/verify-openapi.mts`

---

*Terakhir diperbarui: 2026-11-26*


## Embed Domains (allowlist pintar, 4.69.0)

```text
POST   /api/embed-domains/resolve                # publik, rate-limit 30/menit/IP · {urls[≤20]} → {host: {status, reason}}; host baru dianalisis SEKALI
GET    /api/embed-domains?status=&q=             # settings.view · daftar hasil analisis + meta jumlah per status
POST   /api/embed-domains/:host/decision         # settings.edit · {status: allowed|blocked|noframe, reason?}
POST   /api/embed-domains/:host/undo             # settings.edit · kembalikan ke keputusan sebelumnya (riwayat `history`)
POST   /api/embed-domains/:host/reanalyze        # settings.edit · analisis ulang manual
DELETE /api/embed-domains/:host                  # settings.edit · hapus catatan (+ keluar dari allowlist)
```

Status: `allowed` (otomatis masuk `Settings.embedAllowedHosts` → CSP frame-src), `noframe` (aman tapi menolak iframe → kartu tautan), `blocked` (gagal pemeriksaan → tampil di Settings → Domain Embed), `pending`.


## Alamat halaman Ruang Mahasiswa (4.71.0)

Halaman (bukan API) dipindah dari `/karya*` ke `/ruang-mahasiswa/*` (sumber: `shared/student-space-paths.ts`). Server membalas **301** dari alamat lama (query dipertahankan):

| Lama | Baru |
|------|------|
| `/karya` | `/ruang-mahasiswa/karya` |
| `/karya/:slug` | `/ruang-mahasiswa/karya/:slug` |
| `/karya/tag/:tag` | `/ruang-mahasiswa/karya/tag/:tag` |
| `/karya/mahasiswa/:username` | `/ruang-mahasiswa/mahasiswa/:username` |
| `/karya/saya` | `/ruang-mahasiswa/dashboard` |
| `/karya/saya/baru`, `/edit/:id`, `/pratinjau/:id` | `/ruang-mahasiswa/dashboard/karya/...` |
| `/karya/saya/pratinjau-profil` | `/ruang-mahasiswa/dashboard/pratinjau-profil` |
| `/karya/masuk`, `/karya/daftar` | `/ruang-mahasiswa/masuk`, `/ruang-mahasiswa/daftar` |

API tetap `/api/karya/*`; shortlink tetap `/go/:slug`. Halaman dashboard/masuk/daftar `noindex`.

## Integrasi akun (4.79.0)

```text
# 4.86.0: logout mana pun juga mengeluarkan akun terintegrasi; switch ke pengurus tanpa bukti di perangkat tepercaya;
# /api/buyer/from-staff membaca grup integrasi.
GET    /api/account/integration   # sesi aktif, grup, akun belum terintegrasi
POST   /api/account/link          # {as: staff|buyer|student, type: buyer|student, email+password | idToken}
POST   /api/account/unlink        # {key}
POST   /api/account/switch        # {key, password?|idToken?} naik ke pengurus: 403 STEP_UP_REQUIRED bila perlu bukti
```

## Gambar (4.80.0)

```text
GET    /thumb/:lebar/(uploads|attached_assets)/*   # lebar 320|640|960|1280|1920, WebP, cache 7 hari
GET    /thumb/karya/:lebar/:slug/:sidik.webp       # gambar luar milik karya yang tayang; sidik dari alamat gambarnya, selain itu 404
```

> `GET /api/karya/auth/access` (v4.82.0): sesi pengurus tanpa sesi pembeli mengembalikan `state: "staff"` (bukan `guest`). Bila ada akun mahasiswa terintegrasi, respons memuat `linked: { key, email }` untuk dipakai pada `POST /api/account/switch`.
