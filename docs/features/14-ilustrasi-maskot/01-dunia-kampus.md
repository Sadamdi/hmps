#  Feature: Dunia Kampus

**Author**: HMPS Project Team  
**Created**: 2026-12-27  
**Status**: Active  
**Contract Confidence**: Verified from code  
**Category**: 14-ilustrasi-maskot  
**Tenant-Aware**: Yes  
**Permission Scope**: Public; mengubah: `ilustrasi.edit` atau izin halamannya  
**Since version**: 4.104.0  
**Last documented version**: 4.110.0  

---

## Deskripsi

Kampus 3D yang dirender dari Blender menjadi petak bergambar. Petaknya disusun menjadi kepala halaman, jalan sejarah, papan visi misi, gedung kepengurusan, dan pembuka situs.

| Bagian | Sumber | Pengaturan (`uiConfig`) |
|--------|--------|-------------------------|
| Kepala 12 halaman | `revamp/page-scene.tsx`, `world/strip.tsx` | `page_*`: gaya, tempat, gaya Enco, gambar sendiri |
| Lambang | `world/emblem.tsx`, `emblem-3d.js` | `emblem` |
| Sejarah: jalan ke samping, peta, daftar | `world/history.tsx`, `walking-enco.ts` | `history` |
| Foto ketua tiap periode | `GET /api/organization/chairs`, dicocokkan dengan nama di sejarah | `history.faces` |
| Visi dan misi | `world/vision.tsx` | `vision` |
| Kepengurusan: Struktur, Gedung, Kartu | `world/team.tsx`, `revamp/structure.tsx` | `team`, `structure` |
| Panduan calon mahasiswa | `world/guide.tsx` | `guide` |
| Pembuka situs | `revamp/intro.ts`, `server/services/site-intro.ts` | `opening` |
| Pagi, siang, sore, malam | `world/sky.tsx`, `sky.css` | `sky`: ikut jam, ikut tema terang gelap, atau satu suasana |

## Perilaku

- Suasana mengikuti jam perangkat pengunjung dan berganti sendiri selama halaman terbuka. Pagi dan sore memakai gambar siang dengan cahaya berbeda.
- Gambar yang diunggah pengurus disimpan di `/uploads/ilustrasi/` (atau folder komunitasnya); gambar lama dihapus setelah tidak dipakai bagian lain.
- Pembuka tidak tampil di halaman masuk, dashboard, dan komunitas.
- Nama divisi yang tidak dikenal tetap mendapat ruang (`guessRoom()`), jadi kepengurusan baru tidak perlu gambar baru.
- Tampilan lama tetap bisa dipilih di Settings > Tampilan.
