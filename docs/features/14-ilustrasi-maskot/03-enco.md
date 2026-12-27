#  Feature: Enco

**Author**: HMPS Project Team  
**Created**: 2026-12-27  
**Status**: Active  
**Contract Confidence**: Verified from code  
**Category**: 14-ilustrasi-maskot  
**Tenant-Aware**: Yes  
**Permission Scope**: Public; mengubah: `home_settings.edit`  
**Since version**: 4.94.0  
**Last documented version**: 4.110.0  

---

## Deskripsi

Enco hadir dalam dua bentuk dari model yang sama: Enco 3D yang hidup di atas halaman, dan rekaman geraknya di dalam ilustrasi.

## Enco 3D (`client/src/revamp/mascot`)

| Berkas | Tugas |
|--------|-------|
| `model.js` | Rangka, pose (fungsi waktu), pegas gerak, kedip, arah pandang |
| `props.js` | 20 benda; tangannya dihitung menuju titik pegang |
| `topi.js` | Topi hari besar |
| `brain.js` | Memilih kegiatan, berpindah, menanggapi kejadian halaman |
| `perch.js` | Menemukan elemen yang bisa dinangkringi |
| `scenes.ts`, `scene-lines.ts` | Merangkai adegan dan kalimat dari isi halaman |

### Nangkring di elemen mana pun

- `perch.js` menembak titik acak di layar dan mengenali elemen yang tepinya kelihatan: punya latar, garis, bayangan, atau memang gambar, tombol, isian, dan judul. Tidak ada daftar komponen, jadi elemen baru langsung ikut di PC dan HP, situs utama dan komunitas.
- Tiga cara: berdiri di tepi atas (juga duduk mengayun kaki, tengkurap, melongok), bergantung terbalik di tepi bawah atau di bawah bilah atas, dan mengintip dari balik elemen.
- Badannya diperiksa di delapan titik. Bila menutupi tulisan, tombol, foto, atau video, ukurannya dikecilkan (100, 82, 66, 52 persen, paling kecil 50 px); bila tetap tidak muat, tempat lain dicari.
- Elemen yang tergulir atau hilang membuatnya terbang pulang ke lantai. Naik jauh sesekali memakai balon.
- Dashboard: ia menetap di pojok, baru jalan-jalan setelah 25 detik tanpa kegiatan, dan pulang begitu tetikus bergerak.
- Pengunjung tetap bisa memindahkannya, menyembunyikannya, atau menekannya untuk membuka chat.

| Atribut | Guna |
|---------|------|
| `data-enco-stage` | Selalu dianggap pijakan |
| `data-enco-height` | Tinggi Enco di pijakan itu |
| `data-enco-narrow` | Pijakan sempit yang tetap boleh |
| `data-enco-skip` | Elemen dan isinya tidak dinangkringi |
| `data-enco-floor` | Bilah yang menjadi lantai |

## Enco di ilustrasi (`client/src/revamp/world/enco-figure.tsx`)

- 25 gerak berupa gambar bergerak, diunduh hanya saat terlihat. Bertopi saat ada tema.
- Setiap beberapa detik satu Enco yang terlihat berganti gerak sendiri, bergiliran, supaya halaman dengan banyak Enco tidak riuh.
- Ditekan: melompat, letupan kecil, lalu gerak lain. Di kepala halaman ia mengajak main tangkap (`enco-game.tsx`).
- Tiap bagian punya saklar Bergerak, Diam, atau Tidak ada. Di Kelembagaan ia selalu ada.

## Pengaturan

`uiConfig.mascot`: tampil atau tidak, HP, dashboard, ukuran, kelincahan, kelompok kegiatan, kalimat per halaman, dan adegan buatan pengurus. Adegan memakai daftar gerak di `shared/enco-moves.ts`.
