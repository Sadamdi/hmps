#  Feature: Tema Musiman

**Author**: HMPS Project Team  
**Created**: 2026-12-27  
**Status**: Active  
**Contract Confidence**: Verified from code  
**Category**: 14-ilustrasi-maskot  
**Tenant-Aware**: Yes  
**Permission Scope**: Public; mengubah: `ilustrasi.edit` atau `home_settings.edit`  
**Since version**: 4.109.0  
**Last documented version**: 4.110.0  

---

## Deskripsi

Di hari besar, ilustrasi, Enco, dan pembuka situs berganti hiasan, topi, dan ucapan. Daftarnya di `shared/seasons.ts`. Tanggal dihitung menurut waktu Indonesia bagian barat.

## Asal tanggal

| Jenis | Contoh | Sumber |
|-------|--------|--------|
| Tetap | 17 Agustus, 2 Mei | `day()` |
| Hari ke-n dalam setahun | Hari Programmer (ke-256) | `{ nth }` |
| Mengikuti bulan | Ramadan, Idulfitri, Imlek, Nyepi, Waisak | `shared/season-dates.ts`, 2027 sampai 2100 |
| Dihitung | Paskah, Galungan | rumus di `seasons.ts` |
| PBAK | `maba` | Selasa sebelum Senin keempat Agustus sampai hari pertama kuliah |
| UAS | `uas` | Pekan yang memuat Jumat ketiga Juni dan Desember |
| Wisuda | `wisuda` | Pengumuman kampus, lihat di bawah |

`season-dates.ts` dibuat `.agents/tools/kalender/hitung.mjs`: awal bulan Hijriah memakai tinggi hilal 3 derajat dan elongasi 6,4 derajat, Imlek dari bulan baru waktu Beijing, Nyepi dari hitungan Saka. Hasilnya cocok dengan 64 dari 65 tanggal resmi yang dikumpulkan; satu yang berbeda (Isra Mikraj Januari 2027) memakai tanggal resminya. Tanggal di atas 2027 tetap perkiraan karena bergantung pada sidang isbat dan SKB tiap tahun.

PBAK cocok dengan SK kalender akademik 2025/2026 dan 2026/2027. UAS cocok dengan empat dari empat semester yang diperiksa.

### Wisuda

Kampus menggelar wisuda saat 800 peserta terkumpul dan mengumumkannya sekitar sebulan sebelumnya, jadi tidak ada pola pasti.

1. Tugas harian Prodi sudah mengambil pengumuman kampus ke `ProdiContent.studentHub.announcements`.
2. `server/services/campus-days.ts` membaca tanggal dari ringkasan pengumuman berjudul wisuda, tanpa permintaan tambahan ke situs kampus.
3. Tanggalnya ikut di `/api/settings` sebagai `uiConfig.seasons.graduations`, untuk situs utama dan komunitas.
4. Selama pengumuman terbaca dan masih baru (150 hari), hanya tanggal resmi yang tampil. Bila tidak terbaca, dipakai perkiraan dari pola 2022 sampai 2026.
5. Dashboard menulis "(perkiraan, menunggu pengumuman kampus)" pada tanggal yang belum resmi.

## Urutan bila bertabrakan

Hari buatan pengurus, hari puncak, lalu rentang yang paling pendek.

## Pengaturan

`uiConfig.seasons`: `mode` (`auto`, `fixed`, `off`), `fixed`, `hats`, `bits`, `hidden`, `dates` (tanggal pengganti untuk satu tahun), `own` (hari buatan sendiri). Tanggal dari pengurus selalu menang atas hitungan.
