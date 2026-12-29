# Jebakan yang pernah terjadi

Dibaca sebelum menyentuh bagiannya. Tambah baris baru bersama perbaikannya.

## Enco dan ilustrasi

| Gejala | Sebab dan cara menghindarinya |
|--------|-------------------------------|
| Gambar musiman tidak berubah di peramban pengunjung | `assets/musim/<n>/` disimpan setahun. Gambar berubah = folder nomor baru dan `SEASON_ASSETS` diganti |
| Enco menutupi judul atau tombol | Semua tempat berdiri harus lewat `#muat()` atau `#carikan()` di `brain.js`. Jangan menaruhnya langsung dengan `this.x` |
| Enco tidak pernah naik ke foto melayang | Fotonya berada di balik pembungkus isi yang tembus pandang atau `pointer-events: none`, jadi titik yang ditembak tidak mengenainya. `terbuka()` melewati lapisan kosong, dan hiasan didata lewat `document.getAnimations()` |
| Enco tertinggal di udara saat elemennya bergeser | `langkah()` memindahkan `x` sebesar geseran elemennya tiap bingkai. Elemen baru yang digeser lewat JavaScript ikut terbaca, karena kotaknya diukur ulang |
| Ketukan pada Enco tidak dijawab | Ia sedang terbang. `sapa()` menyimpan jawabannya sampai mendarat; jangan memanggil `main()` langsung |
| Enco menutupi ikon di dalam lencana | Elemen teratas di titik itu ikon atau bungkusnya, bukan tulisannya. `bertulisan()` memeriksa beberapa lapis ke atas selama elemennya kecil |
| Uji lolos tetapi di gambar Enco menutupi lencana | Ujinya memakai titik periksa yang sama dengan kodenya. Alat uji harus mengukur dengan caranya sendiri, dan gambarnya tetap dilihat |
| Elemen tertinggal transparan setelah intro | Gaya diubah langsung (`el.style.opacity = '0'`) bersamaan dengan `setX(false)` lalu `setX(true)`. Bila keduanya tergabung, React tidak menulis ulang gayanya. Jangan mengulang intro pada elemen yang sudah tampil |
| Enco jatuh menembus kartu | Pijakan diukur ulang tiap bingkai (`#segar`). Elemen yang bergerak atau hilang membuatnya pulang ke lantai, tidak perlu ditangani sendiri |
| Enco jatuh saat tempat duduknya hilang | Pindahkan dengan `langsung()` sebelum elemennya dilepas dari halaman, jangan lewat antrean gerak biasa |
| Enco "masuk" ke jendela tetapi tidak kelihatan | Lapisannya kalah: dialog dan panel samping memakai `z-[70]` ke atas. Atur di `mascot.css` untuk `.eh.tamu`, dan uji bahwa ia tergambar, bukan sekadar bahwa kelasnya terpasang |
| Kejadian pertama di obrolan hilang | `chat-life.ts` diunduh saat pertama dibutuhkan. Kejadian yang datang lebih dulu ditampung di `early` (`index.tsx`) dan diputar ulang, termasuk `open` |
| Balon keluar layar saat Enco berjalan atau terbang | Geseran dan ukuran balon jangan ditaruh di `transform` yang bertransisi, karena akan telat. Pakai `left`, `translate`, dan `scale` (`mascot.css`) |
| "Page crashed" di alat uji | Biasanya batas waktu perintahnya habis dan perambannya ikut dimatikan. Pastikan dengan `situs/memori.mjs` |
| Ciluk ba selalu memakai sayap | Halamannya padat, dan hanya satu tempat yang dicoba. `peekScene()` memberi beberapa calon, lalu tepi bawah layar |
| Komentar bersarang jadi sempit di HP | Jorokannya dibatasi dua tingkat (`MAX_INDENT`) |
| Tangan tidak menggenggam benda | Letak dan titik pegang diatur di tabel `BENDA` (`props.js`); lengannya dihitung menuju titik itu. Pose cukup mendekati |
| Benda besar tenggelam di badan | Lengan Enco pendek, jadi benda ditarik mendekat. Benda yang bersandar di badan diberi `tetap: 1` |
| Tangan tidak sampai ke atas kepala | Kepalanya besar. Pose bergelantungan dengan tangan tidak mungkin; ia bergantung dengan kaki |
| Sambungan gerak di ilustrasi patah | Semua ayunan dalam satu pose memakai kecepatan yang sekelipatan. `susun.py` menulis KASAR bila patah |
| Enco bertopi mengecil | Topi menambah tinggi gambar; ukurannya dicatat di `shared/hat-height.ts`. Gerak yang jauh lebih tinggi atau pendek dicatat di `TALL` (`enco-art.ts`) |
| Malam dipakai sebagai lambang masa lalu | Ilustrasi selalu mengikuti jam pengunjung lewat `useSky()` |
| Editor gambar dashboard menampilkan pratinjau berbeda | Pratinjau memakai komponen yang sama dengan halaman publik, bukan tiruannya |

## Kalender

| Gejala | Sebab dan cara menghindarinya |
|--------|-------------------------------|
| Lebaran, Isra, atau Imlek meleset sehari | Keputusan pemerintah bisa berbeda dari hitungan. Tanggal resmi masuk `RESMI` di `tools/kalender/hitung.mjs`, lalu berkasnya dibuat ulang |
| Kalender Tionghoa bawaan mesin salah sehari | Terjadi bila bulan baru jatuh menjelang tengah malam waktu Beijing; dihitung sendiri di `chineseMonth()` |
| Situs mengucapkan selamat wisuda di hari yang salah | Wisuda tidak punya tanggal tetap. Perkiraan hanya tampil bila pengumuman kampus tidak terbaca |

## Server, data, dan izin

| Gejala | Sebab dan cara menghindarinya |
|--------|-------------------------------|
| Endpoint menjawab 500 untuk id yang salah bentuk | `findById` melempar galat bila id bukan 24 huruf heksadesimal. Periksa bentuknya dulu (`isChallengeId` di `services/otp.ts`) |
| Satu pengaturan tidak pernah tersimpan, jawabannya 404 | Rute `/manage/:id` yang ditulis lebih dulu menangkap `/manage/kata-tetap`. Beri pola `:id([a-fA-F0-9]{24})` |
| Contoh di `/api-docs` ditolak | Jalankan `ops/openapi/run.mts` ke server uji; ia menunjukkan contoh mana yang salah dan balasannya |
| Pengurus tertentu bisa atau tidak bisa sesuatu di luar perannya | Ada override per orang. Periksa izin peran, divisi, dan override |
| Pengaturan baru kosong di situs yang sudah berjalan | Data lama tidak punya kolomnya. Nilai bawaan diisi `resolveUiConfig()` |
| Data komunitas memakai gambar situs utama atau sebaliknya | Folder unggahan dan query harus lewat konteks tenant dari server |
| Pengaturan tersimpan tetapi halaman masih lama | Cache `/api/settings` harus disegarkan setelah menyimpan |
| Pemulihan database berhasil di uji kecil tetapi gagal di server baru | Snapshot asli memuat koleksi kosong dan indeks teks. Uji dengan cadangan asli lewat `ops/local-db/restore.mts` |
| Notifikasi langsung menjawab 503 | Sebelum 4.110.2 jalurnya berbagi zona laju dengan `/api/`. Aturannya sekarang di `ops/apply-nginx-sse.sh`; jangan mengubah nginx langsung di server |

## Alat dan lingkungan (Windows)

| Gejala | Sebab dan cara menghindarinya |
|--------|-------------------------------|
| Typecheck lokal "0 galat", tetapi GitHub merah | Typecheck bisa butuh 3 menit. Bila dipotong `timeout`, keluarannya kosong dan terhitung nol. Yang dibaca adalah kode keluarnya, bukan jumlah barisnya |
| `Page crashed` saat uji dibatasi `timeout` | `timeout` mematikan perambannya juga; itu bukan galat situs |
| Alamat `/berita` berubah menjadi jalur folder Git | Git Bash mengubah argumen berawalan garis miring. Tulis tanpa garis miring atau pakai `MSYS_NO_PATHCONV=1` |
| Situs uji menolak sambungan setelah dinyalakan | Server butuh sekitar 30 detik untuk siap |
| Enco terlihat sangat lambat di uji | Terlalu banyak halaman dibuka bersamaan tanpa kartu grafis. Paling banyak dua atau tiga halaman |
| Halaman uji melewati animasi pembuka | Pembuka tidak tampil untuk peramban otomatis; pakai `pembuka: true` di `hal()` |
| Riwayat git berbeda antara folder kerja dan GitHub | Kerja dan push dari worktree yang mengikuti `origin/main`; jangan pull atau merge di folder utama tanpa izin |
| Push berhasil tetapi GitHub Release tidak muncul | Skripnya membaca semua catatan rilis; satu judul yang bukan `# Release vX.Y.Z — Judul` menghentikan semuanya. Setelah push, periksa hasil workflow `sync-github-release` |
| Skrip bash berhenti tanpa pesan dengan `set -o pipefail` | `git log ... \| awk "{...; exit}"` atau `\| head` menutup pipa lebih awal dan dianggap galat. Biarkan perintah kanan membaca sampai habis |
