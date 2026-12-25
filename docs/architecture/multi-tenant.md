# Multi-Tenant Architecture — HMPS Community

## Contexts

| Context | UI | API | Storage |
|---------|----|-----|---------|
| Main HMPS | `/...` | `/api/...` | main DB/storage |
| Community Tenant | `/:slug/*` | `/api/c/:slug/*` | tenant DB/storage |

## Flow

```mermaid
sequenceDiagram
  participant UI as Community UI
  participant API as Express
  participant Resolver as Tenant Resolver
  participant Storage as Tenant Storage
  participant DB as Tenant DB
  UI->>API: /api/c/:slug/...
  API->>Resolver: validate slug
  Resolver->>Storage: attach tenant context/models
  Storage->>DB: scoped query
  DB-->>UI: tenant-safe data
```

## Rules

- Slug must be resolved by server, not trusted from request body.
- Tenant database name/model set comes from trusted registry.
- Main and tenant data must not be mixed accidentally.
- Global-only operations must explicitly reject tenant context.
- Tenant deletion/restore flows require OTP or owner-level authorization.

## Home / provisioning defaults

- New tenants seed `homeConfig` from `DEFAULT_TENANT_HOME_CONFIG` (no Prodi) via `initializeTenantSettings` in `server/tenant-storage.ts`.
- Blank tenant settings also force empty `aboutPageIntro`, `aboutPageTrackRecord`, `visionMission` di DB (tidak di-copy Himatif ke storage).
- `navbarBrand` uses full community name (not truncated to 10 chars).
- Public home (`client/src/pages/index.tsx`): if tenant and `homeConfig.blocks` is empty, fallback to `DEFAULT_TENANT_HOME_CONFIG`, **not** main `DEFAULT_HOME_CONFIG`.
- Shared feedback/security code paths apply equally to `/api/feedback` and `/api/c/:slug/feedback`.

## Public URL, SEO, logo, auth

- Public path helper: `shared/tenant-paths.ts` (`prefixPublicPath`, `publicAbsoluteUrl`, reserved slugs including `toko`).
- Tenant public URLs are `/{slug}/...` (contoh `/ontakiuinmalang/berita/{article}`). Canonical/og:url/JSON-LD tidak boleh mengarah ke `/berita/...` utama.
- SSR production injects tenant `siteName` / `logoUrl` for `/:slug` and nested public pages.
- Sitemap includes active tenant landing + tenant berita. `/api/info` returns `{ slug, name, isTenant }`.
- Navbar shows `settings.logoUrl` when set. Favicon on tenant shell follows logo.
- Identitas (siteName / slug / URL / auth / logo jika sudah diisi) tetap tenant. Field chrome yang **kosong** (hero image, footer alamat/email/sosial/tautan, tagline, about, visi) **fallback ke default Himatif** supaya halaman tidak gelap/kosong. Kalau tenant mengisi field sendiri, itu yang dipakai.
- Auth: JWT main tidak di-resolve sebagai user tenant. `GET /api/c/:slug/auth/me` 401 = logged out di tenant UI (tidak fallback `/api/auth/me`).
- `GET /api/prodi` 404 on tenant. Reserved slug list used at register (server + client).
- `App.tsx` tidak menunggu `/api/store/public/settings` (main) untuk path tenant-like (`getTenantSlugFromPathname`). Path `/:slug` bukan toko dinamis.
- Slug komunitas tidak valid: `CommunityShell` tampil 404 **tanpa** auto-redirect ke beranda Himatif (`NotFound redirectTo={null}`).
- Query store settings tenant punya timeout 8s; gagal → fallback `/toko` (bukan spinner abadi).
- Breadcrumb di dalam `CommunityShell` harus `href="/"` (wouter base), bukan `basePath` absolut — hindari `/:slug/:slug`.
- Hero tenant tanpa banner: `logoUrl` tenant, kalau kosong `DEFAULT_IMAGE_URL` Himatif.

## Tenant-Aware Feature Checklist

- [x] Works on main path if expected.
- [x] Works on `/api/c/:slug/*` if expected.
- [x] Invalid slug returns safe error.
- [x] Tenant A cannot read/write Tenant B data.
- [x] Upload paths and media URLs are scoped safely.
- [x] Notifications/chat/sharing do not cross tenant boundary.
- [x] Empty tenant `homeConfig` does not render main-only sections (e.g. Prodi).
- [x] Public canonical/sitemap/logo are tenant-scoped.

## Key Files

- `server/middleware/tenant-resolver.ts`
- `server/tenant-storage.ts`
- `db/tenant.ts`
- `shared/tenant-paths.ts`
- `client/src/hooks/use-public-brand.ts`
- `client/src/pages/community/index.tsx`
- `client/src/pages/index.tsx`
- `shared/schema.ts` (`DEFAULT_TENANT_HOME_CONFIG`)
- `server/routes.ts`
- `server/index.ts` (SSR + sitemap)

## Aturan kueri dan tautan (4.98.0)

- `TenantProvider` menghapus semua kueri React Query berawalan `/api/` saat komunitas dibuka atau ditutup. Data situs utama yang dibaca di luar komunitas (mis. alamat toko di `App.tsx`) harus memakai kunci yang tidak berawalan `/api/`.
- Router komunitas menambah `/slug` ke setiap tautan. Alamat yang sudah berawalan `/slug` dikenali dan tidak ditambah lagi (`onePrefix` di `pages/community/index.tsx`).
- Fungsi di `tenant-storage.ts` harus mengembalikan bentuk data yang sama dengan `main-storage.ts`.
