# Halaman Maintenance dan Game Lari Enco

**Last documented version**: 4.115.0

Satu halaman untuk dua keadaan: Maintenance Mode dinyalakan dari Settings, dan aplikasi dimatikan sementara saat versi baru dipasang.

## Yang dilihat pengunjung

- Judul, keterangan, dan kampus yang bergerak; suasananya mengikuti jam perangkat.
- Game lari: lompat, lompat ganda, meluncur di bawah drone, koin, misi, dan tiga bonus (kopi, helm, magnet). Suasana berganti tiap 300 meter.
- Halaman terbuka sendiri begitu situs siap. Yang sedang bermain tidak diputus: muncul tombol "Buka sekarang".
- Rekor disimpan di perangkat (`hmps-enco-lari`), sama untuk kedua keadaan. Suara mati sampai dinyalakan.

| Alat | Lompat | Meluncur | Jeda |
|------|--------|----------|------|
| Papan ketik | Spasi, panah atas, W | panah bawah, S | P, Esc |
| Layar sentuh | ketuk, tahan lebih tinggi | usap ke bawah | tombol jeda |

## Mode maintenance

- Menutup semua halaman publik untuk pengunjung. `/login`, `/register`, `/forgot-password`, dan `/dashboard` tetap terbuka.
- Pengurus yang sudah masuk tetap melihat situsnya, dengan penanda kuning di bawah.
- Tiap komunitas punya saklarnya sendiri.
- Judul, keterangan, dan game diatur di Settings, tab Tampilan, kartu "Halaman maintenance" (`uiConfig.maintenance`, izin `home_settings.edit`). Pratinjau: `/?pratinjau=maintenance` saat masuk sebagai pengurus.

## Berkas

| Berkas | Isi |
|--------|-----|
| `client/src/revamp/run/run.js`, `run.css` | Halaman dan game, tanpa pustaka dan tanpa `import` |
| `client/src/revamp/run/*.webp`, `atlas.json` | Gambar Enco, rintangan, dan kampus |
| `client/src/components/maintenance-gate.tsx`, `maintenance-mode.tsx` | Siapa yang melihat halaman ini |
| `ops/maintenance/server.cjs` | Menanam semua berkas di atas menjadi satu halaman; bila ada yang hilang, memakai `index.html` yang sederhana |

## Membuat ulang gambarnya

```bash
node .agents/tools/enco/studio.mjs lari polos,helm <rekaman>
blender -b --factory-startup -P .agents/tools/kampus/lari.py -- <benda> [nama ...]
python .agents/tools/enco/atlas-lari.py <rekaman> <benda> <latar> client/src/revamp/run
```

Enco difoto dari model 3D situs, jadi bentuk dan bajunya sama. Rintangan baru: tambahkan `r_<nama>` dan ukurannya di `lari.py`, lalu daftarkan di `OBSTACLES` pada `run.js`.

## Uji

`node .agents/tools/situs/lari.mjs` memainkan game dengan pemain otomatis di PC dan HP terhadap `ops/maintenance/server.cjs`.
