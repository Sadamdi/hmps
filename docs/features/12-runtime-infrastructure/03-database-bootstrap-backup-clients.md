# Database Bootstrap & Backup Clients

**Status**: Active | **Contract Confidence**: Verified from filesystem scan | **Category**: runtime infrastructure

---

## Deskripsi

Dokumentasi script dan client database yang mendukung bootstrap lokal, seed data, backup cluster, dan restore flow.

---

## Observed Sources

| Module | Source | Role |
|--------|--------|------|
| database connection/schema | `db/models.ts` | Koneksi lapisan model dan model utama |
| Seed script | `db/seed-data.ts` | Seed akun/data default lokal |
| Backup client | `db/backup.ts` | Client backup/snapshot PostgreSQL |
| Backup service | `server/services/db-backup.ts` | Backup/restore orchestration |
| Restore | `server/services/db-restore.ts`, `ops/local-db/restore.mts` | Pemulihan aman dan uji pulih |

---

## Commands

```powershell
npx tsx db/seed-data.ts
```

---

## Security Rules

1. Jangan commit URI database, backup URI, atau dump database.
2. Restore backup wajib OTP sesuai fitur Backup Restore.
3. Seed account hanya untuk bootstrap lokal dan harus diganti sebelum production.
