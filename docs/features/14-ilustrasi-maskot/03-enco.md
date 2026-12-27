#  Feature: Enco

**Author**: HMPS Project Team  
**Created**: 2026-12-27  
**Status**: Active  
**Contract Confidence**: Verified from code  
**Category**: 14-ilustrasi-maskot  
**Tenant-Aware**: Yes  
**Permission Scope**: Public; mengubah: `home_settings.edit`  
**Since version**: 4.94.0  
**Last documented version**: 4.114.0  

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
| `picks.ts` | Memilih rekomendasi untuk pengunjung ini |

### Rekomendasi

Enco menawarkan berita, event, galeri, karya, dan produk satu per satu, dengan papan atau megafon dan tombol untuk membukanya.

| Alasan | Syaratnya |
|--------|-----------|
| Sedang berlangsung, Segera | dari tanggal event |
| Baru | berita 14 hari, yang lain 30 hari |
| Naik daun | lebih dari 35 hari, dan pembaca 30 hari terakhir naik 1,35 kali lebih cepat daripada isi sejenis |
| Populer | seperlima teratas di jenisnya menurut pembaca 60 hari |
| Jarang dilirik | isinya lengkap, tetapi pembacanya di bawah 60 persen dari yang biasa |

- **Pembaca** = pengunjung berbeda di `page_visits`. Pengunjung yang membuka lebih dari 40 halaman isi dianggap perayap dan tidak dihitung. Hitungannya disimpan 30 menit (`server/services/mascot-picks.ts`).
- **Pilihannya dibuat di perangkat pengunjung**: jenis dan tag yang pernah dibuka, halaman yang sedang dibuka, serta bobot acak per kunjungan. Yang sudah dibaca tidak ditawarkan, yang sudah ditawarkan turun, jenis dan alasan bergantian. Catatan minat ada di `localStorage` (`hmps-enco-minat`) dan tidak dikirim ke server.
- **Dashboard**: `GET /api/mascot/tips` memberi saran sesuai izin pengguna (draf, berita yang lama kosong, event yang dekat dan belum lengkap, event tanpa foto, stok habis, sumber prodi yang mati, isi yang naik atau sepi). Saran untuk halaman yang sedang dibuka didahulukan.

### Gerak karangan sendiri

`racik()` di `model.js` menyusun gerak baru tiap kali: lengan kiri, lengan kanan, badan, dan kepala diambil dari pose berbeda yang lengannya selalu di luar badan. Muncul sekitar satu dari tujuh adegan, dan bisa dipakai di adegan buatan pengurus.

### Nangkring di elemen mana pun

- `perch.js` menembak titik acak di layar dan mengenali elemen yang tepinya kelihatan: punya latar, garis, bayangan, atau memang gambar, tombol, isian, dan judul. Tidak ada daftar komponen, jadi elemen baru langsung ikut di PC dan HP, situs utama dan komunitas.
- Tiga cara: berdiri di tepi atas (juga duduk mengayun kaki, tengkurap, melongok), bergantung terbalik di tepi bawah atau di bawah bilah atas, dan mengintip dari balik elemen.
- Badannya diperiksa di 16 titik. Bila menutupi tulisan, tombol, foto, atau video, ukurannya dikecilkan (100, 82, 66, 52 persen, paling kecil 50 px); bila tetap tidak muat, tempat lain dicari.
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

`uiConfig.mascot`: tampil atau tidak, HP, dashboard, ukuran, kelincahan, kelompok kegiatan, kalimat per halaman, adegan buatan pengurus, dan rekomendasi (`suggest`: jenis isi, alasan, seberapa sering, saran di dashboard). Adegan memakai daftar gerak di `shared/enco-moves.ts`.

## Uji

`npx tsx ops/verify/verify-enco-picks.mts` (17 pemeriksaan, tanpa database).
