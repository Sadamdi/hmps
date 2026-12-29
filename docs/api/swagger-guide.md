# Swagger / OpenAPI Guide

HMPS menyimpan dokumentasi API statis di folder `docs/`.

## Files

| File | Fungsi |
|------|--------|
| `docs/openapi.json` | Spesifikasi OpenAPI utama, sekaligus isi halaman `/api-docs` di situs |
| `/api-docs/spec` | Dokumen yang sama dalam bentuk JSON |
| `ops/verify/verify-openapi.mts` | Mencocokkan dokumen dengan rute di kode |
| `docs/api-docs.html` | Penampil tanpa server; membaca `openapi.json` langsung, tidak perlu dibuat ulang |
| `docs/swagger-ui/` | Asset Swagger UI |

## Kapan Update

Update OpenAPI ketika:

- endpoint baru ditambahkan,
- request/response berubah,
- permission/auth behavior berubah,
- endpoint deprecated/dihapus.

## Checklist

- [ ] `npx tsx ops/verify/verify-openapi.mts` lulus.
- [ ] Endpoint ada di `docs/api/endpoints.md`.
- [ ] OpenAPI path/schema sesuai implementasi.
- [ ] Auth/cookie/permission dicatat.
- [ ] Contoh response tidak memuat data sensitif.
