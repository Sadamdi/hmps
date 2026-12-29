# Database Bootstrap & Backup Clients

**Status**: Active | **Contract Confidence**: Verified from filesystem scan | **Category**: runtime infrastructure

---

## Deskripsi

Dokumentasi script dan client database yang mendukung bootstrap lokal, seed data, backup cluster, dan restore flow.

---

## Sumber

| Bagian | Berkas | Peran |
|--------|--------|-------|
| Lapisan data | `db/pg/` | Skema, validasi, kueri dokumen, dan transaksi di atas PostgreSQL |
| Koneksi dan model | `db/models.ts`, `db/tenant.ts` | Koneksi situs utama, model utama, dan model komunitas |
| Data awal | `db/seed.ts` | Akun dan data bawaan untuk komputer sendiri |
| Koneksi cadangan | `db/backup.ts` | Sambungan ke database cadangan |
| Cadangan dan pemulihan | `server/services/db-backup.ts`, `server/services/db-restore.ts`, `ops/local-db/restore.mts` | Snapshot bulanan, pemulihan aman, dan uji pulih |
| Cermin per jam | `server/services/db-sync.ts`, `server/services/db-sync-job.ts` | Salinan ke database cloud |
| Denyut harian | `server/services/db-heartbeat.ts`, `ops/local-db/heartbeat.mts` | Koneksi, tulis, baca, dan hapus sekali sehari di database utama dan cadangan |

## Isi `db/pg/`

| Berkas | Isi |
|--------|-----|
| `values.ts` | `ObjectId`, penyandian tanggal dan ID, pembandingan nilai |
| `match.ts`, `update.ts`, `aggregate.ts` | Penyaringan, pembaruan, dan penghitungan pada dokumen |
| `fields.ts`, `regex.ts`, `group.ts` | Terjemahan penyaringan dan pengelompokan ke SQL |
| `driver.ts` | Koneksi, tabel, indeks, kunci baris, penghapus data kedaluwarsa |
| `schema.ts`, `model.ts`, `odm.ts` | Skema, nilai bawaan, validasi, `populate`, dan model |

Aturan penting:

- Penyaringan dijalankan SQL hanya untuk kolom yang pasti bernilai tunggal menurut skema; sisanya diperiksa ulang di memori. Kolom yang sering disaring sebaiknya ada di skema dan diberi indeks.
- Koleksi besar yang sering dihitung boleh menaruh kolomnya di opsi skema `columns` (contoh: `server/models/page-visit.ts`).
- Pembaruan bersyarat (stok, kuota) aman bersamaan karena barisnya dikunci. Taruh syaratnya di filter, jangan baca dulu lalu tulis.
- Data ganda menghasilkan galat dengan `code` 11000.
- Operator yang tidak didukung menghasilkan galat yang jelas. Tambahkan di `db/pg/`, jangan diakali di pemanggil.

## Env

| Nama | Isi |
|------|-----|
| `DATABASE_URL` | Alamat PostgreSQL utama |
| `DATABASE_NAME` | Nama schema situs utama |
| `DATABASE_BACKUP_URL` | Database cadangan (cermin dan snapshot bulanan) |
| `DB_SYNC_ENABLED` | `1` = cermin per jam aktif |
| `DB_SYNC_MAIN_URL` | Opsional: cermin kedua |
| `DATABASE_POOL_MAX`, `DB_QUERY_MAX_TIME_MS`, `BACKUP_MAX_MB` | Opsional: batas koneksi, waktu kueri, dan ukuran cadangan |

## Perintah

```powershell
npx tsx db/seed.ts                          # data awal
ops\local-db\pc.ps1 start                   # PostgreSQL di PC
powershell -File ops/verify/run-all.ps1     # semua pemeriksaan (butuh UJI_DATABASE_URL)
```

## Security Rules

1. Jangan commit URI database, backup URI, atau dump database.
2. Restore backup wajib OTP sesuai fitur Backup Restore.
3. Seed account hanya untuk bootstrap lokal dan harus diganti sebelum production.
