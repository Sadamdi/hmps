#  Feature: Enco

**Author**: HMPS Project Team  
**Created**: 2026-12-27  
**Status**: Active  
**Contract Confidence**: Verified from code  
**Category**: 14-ilustrasi-maskot  
**Tenant-Aware**: Yes  
**Permission Scope**: Public; mengubah: `home_settings.edit`  
**Since version**: 4.94.0  
**Last documented version**: 5.4.0  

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
| `play.ts`, `play-lines.ts`, `play-lines-extra.ts` | Yang terjadi saat Enco ditekan: obrolan, tebakan, permainan, dan bahannya |
| `atlas.ts` | Peta isi situs: apa yang diketahui Enco tentang satu kartu, foto, fakta, atau tulisan. Pembaca faktanya di `shared/content-facts.ts` |
| `things.ts` | Mengenali benda di halaman (video, tag, foto orang, lini masa, beasiswa) dan yang dilakukan padanya |
| `subjects.ts` | Memahami topik tulisan yang sedang dibaca (35 topik) beserta gerak dan kalimatnya |
| `mind.ts` | Kepribadian untuk pengunjung ini, nama, dan kesukaannya |
| `diary.ts` | Buku harian: halaman yang dibaca, yang dilakukan, skor permainan, hari bertemu |
| `pocket.ts` | Penyimpanan di perangkat, terpisah per akun |
| `chat-life.ts`, `chat-events.ts`, `chat-lines.ts`, `chat-icon.tsx` | Kehidupannya di tombol chat dan di semua obrolan |

### Rekomendasi

Enco menawarkan berita, event, galeri, karya, dan produk satu per satu, dengan papan atau megafon dan tombol untuk membukanya.

| Alasan | Syaratnya |
|--------|-----------|
| Sedang berlangsung, Segera | dari tanggal event |
| Baru | berita 14 hari, yang lain 30 hari |
| Naik daun | lebih dari 35 hari, dan pembaca 30 hari terakhir naik 1,35 kali lebih cepat daripada isi sejenis |
| Populer | seperlima teratas di jenisnya menurut pembaca 60 hari |
| Jarang dilirik | isinya lengkap, tetapi pembacanya di bawah 60 persen dari yang biasa |

- **Pembaca** = pengunjung berbeda di `page_visits`. Pengunjung yang membuka lebih dari 40 halaman isi dianggap perayap dan tidak dihitung. Hitungannya disimpan 30 menit, daftar isinya 2 menit (`server/services/mascot-picks.ts`).
- **Pilihannya dibuat di perangkat pengunjung**: jenis dan tag yang pernah dibuka, halaman yang sedang dibuka, serta bobot acak per kunjungan. Yang sudah dibaca tidak ditawarkan, yang sudah ditawarkan turun, jenis dan alasan bergantian. Catatan minat ada di `localStorage` (`hmps-enco-minat`) dan tidak dikirim ke server.
- **Dashboard**: `GET /api/mascot/tips` memberi saran sesuai izin pengguna (draf, berita yang lama kosong, event yang dekat dan belum lengkap, event tanpa foto, stok habis, sumber prodi yang mati, isi yang naik atau sepi). Saran untuk halaman yang sedang dibuka didahulukan.

### Gerak karangan sendiri

`racik()` di `model.js` menyusun gerak baru tiap kali: lengan kiri, lengan kanan, badan, dan kepala diambil dari pose berbeda yang lengannya selalu di luar badan. Muncul sekitar satu dari tujuh adegan, dan bisa dipakai di adegan buatan pengurus.

### Nangkring di elemen mana pun

- `perch.js` menembak titik acak di layar dan mengenali elemen yang tepinya kelihatan: punya latar, garis, bayangan, atau memang gambar, tombol, isian, dan judul. Tidak ada daftar komponen, jadi elemen baru langsung ikut di PC dan HP, situs utama dan komunitas.
- Foto melayang, gambar lepas, dan elemen apa pun yang sedang beranimasi dicari langsung (`document.getAnimations()`), karena hiasan sering tembus tekanan. Setengah dari kepindahannya mendahulukan yang ini.
- Ia ikut terbawa: bergeser, naik turun, dan miring bersama elemennya. Gambar tembus pandang (PNG, WebP) dibaca bentuknya, jadi ia berdiri di garis gambarnya, bukan di kotaknya.
- Yang terlalu miring (di atas 23 derajat) atau terlalu cepat (di atas 120 piksel per detik) tidak dinaiki.
- Enam cara:

| Cara (`cara` di adegan, `jenis` di `brain.js`) | Yang terlihat |
|------|------|
| tepi | Berdiri di tepi atas: juga bersila, selonjor, memeluk lutut, mengayun kaki, tengkurap, tidur |
| `gantung` | Terbalik di tepi bawah elemen atau di bawah bilah atas |
| `intip` | Kepala muncul dari balik elemen |
| `samping` | Miring dari sisi kiri atau kanan elemen, atau dari tepi layar |
| `dalam` | Berdiri di dalam foto atau thumbnail, seolah ikut di gambarnya |
| `bingkai` | Di dalam bulatan tombol chat |

- Ia juga bisa bersembunyi di balik satu elemen lalu muncul di elemen lain.
- Judul bagian dan deskripsi (paragraf di atas 50 huruf) ikut menjadi tempatnya. Tepinya diukur dari hurufnya, bukan dari kotaknya.
- Badannya diperiksa di 16 titik. Bila menutupi tulisan, tombol, foto, atau video, ukurannya dikecilkan (100, 82, 66, 52 persen, paling kecil 50 px); bila tetap tidak muat, tempat lain dicari.
- Elemen yang tergulir atau hilang membuatnya terbang pulang ke lantai. Naik jauh sesekali memakai balon.
- Bila tidak ada tempat yang lapang, ia mengintip dari lantai di titik terdekat dari pojok kanan yang bebas tombol dan tautan. Bila seluruh lantai penuh, ia turun lebih dalam sampai tinggal ujung kepalanya, dan tekanan diteruskan ke tombol di belakangnya.
- Dashboard: ia menetap di pojok, baru jalan-jalan setelah 25 detik tanpa kegiatan, dan pulang begitu tetikus bergerak.
- Pengunjung tetap bisa memindahkannya, menyembunyikannya, atau menekannya untuk bermain. Lantainya berakhir di sebelah tombol chat, jadi ia tidak berhenti di atasnya.

| Atribut | Guna |
|---------|------|
| `data-enco-stage` | Selalu dianggap pijakan |
| `data-enco-height` | Tinggi Enco di pijakan itu |
| `data-enco-narrow` | Pijakan sempit yang tetap boleh |
| `data-enco-perch` | Dianggap hiasan yang boleh dinaiki walau tepinya tidak terbaca |
| `data-enco-skip` | Elemen dan isinya tidak dinangkringi |
| `data-enco-floor` | Bilah yang menjadi lantai |
| `data-enco-thing` | Jenis benda untuk `things.ts` |
| `data-enco-home` | Tombol yang menjadi rumahnya |
| `data-enco-seat` | Tempat duduknya di jendela chat: `head` atau `work` |
| `data-enco-page` | Halaman yang alamatnya tidak menyebut jenisnya, misalnya 404: `/__lost` |
| `data-enco-inside` | Dipasang Enco sendiri pada tombol yang sedang ditempatinya |

### Ciluk ba

Enco bersembunyi penuh, berkata "Ciluk...", lalu melonjak "BA!". Tempatnya digilir: judul bagian, deskripsi, kartu, foto, tombol, sisi elemen, dan tepi bawah layar atau bilah menu. Di halaman yang benar-benar padat ia menutup mata dengan sayapnya, jadi selalu ada di halaman mana pun, PC dan HP.

- Empat cara: biasa, dua kali muncul, menunggu lama sambil protes, dan muncul di tempat lain.
- Kursor atau jari yang mendekat saat ia bersembunyi membuatnya ketahuan. Jumlahnya diingat, dan pengunjung yang suka memergoki lebih sering diajak.
- Muncul sendiri di sela kegiatan, dan saat gulirannya berhenti di bagian yang belum pernah dilihat (jeda paling cepat 16 detik).
- `peekScene()` di `scenes.ts` memilih sasaran dan kalimatnya (`PEEK` di `scene-lines.ts`); `#ciluk()` di `brain.js` memilih tempat yang muat dan geraknya.

### Memilih kalimat

Setiap kali hendak bicara, `remark()` di `scenes.ts` mengumpulkan calon dari delapan sumber lalu memilih satu:

| Sumber | Isinya |
|--------|--------|
| Topik | Judul dan isi bagian yang paling dekat ke pusat perhatian layar dicocokkan dengan 35 topik (`subjects.ts`): lomba, beasiswa, skripsi, robotika, dan lainnya. Geraknya ikut topiknya |
| Bagian ini | Menyebut judul yang sedang dibaca |
| Halaman | Kalimat khusus jenis halamannya (58 jenis) |
| Kenangan | Dari buku harian: bacaan yang belum selesai (dengan tombol untuk membukanya), komentar kemarin, skor, berapa hari kenal |
| Pribadi | Wataknya, nama pengunjung, dan jam biasa datang |
| Sambungan | Meneruskan yang ia bicarakan tadi |
| Yang terlihat | Foto, harga, tanggal, banyaknya kartu |
| Waktu | Jam dan hari besar |

Bobotnya dikali seberapa disukai pengunjung ini (Enco ditekan atau isinya dibuka dalam 14 detik berarti disukai), dan dikurangi bila sumbernya baru saja dipakai. Kalimat yang belum pernah tampil didahulukan. Semuanya hitungan ringan di perangkat pengunjung.

### Berinteraksi dengan isi halaman

`things.ts` mengenali 30 jenis benda dari tautan, bentuk, dan judul bagiannya: video, unggahan media sosial, tag, foto orang, sejarah, visi, misi, lambang, lini masa, beasiswa, pengumuman, produk, karya, album, berita, peta, kalender, dokumen, angka, komentar, tanya jawab, kurikulum, mitra, ilustrasi, kartu event, baris fakta ("Tempat: ..."), foto lepas, judul bagian, paragraf, dan tombol utama. Enco mendatanginya, bergerak sesuai bendanya, dan menyebut tulisan yang ada padanya. Halaman baru ikut dikenali tanpa kode tambahan; yang tidak terbaca dari bentuknya diberi `data-enco-thing="<jenis>"`.

### Peta isi: Enco tahu apa yang ia tunjuk

Bendanya didatangi, garis tepinya menyala sebentar, lalu Enco menceritakan isinya yang sebenarnya. Tidak ada yang perlu didaftarkan; kalimatnya hanya memakai yang memang tertulis.

| Sumber | Yang diketahui |
|--------|----------------|
| `GET /api/mascot/picks`, dicocokkan lewat tautan kartunya | Inti (kalimat pertama ringkasan), tempat (dari baris "Tempat:" atau "Lokasi:"), kapan, jumlah foto, pembaca, harga, stok, tag yang sama dengan yang sedang dibaca, sudah pernah dibuka atau belum |
| Halaman itu sendiri | Judul dan tanggal kartu, caption Instagram, judul video, keterangan foto (`alt` atau `figcaption`), baris berlabel, tulisan tebal, kalimat pertama paragraf |

- **Isi baru**: begitu diterbitkan, diubah, atau dihapus, simpanan peta dibuang (`refreshPicksOnWrite`), jadi permintaan berikutnya sudah membawa yang baru. Peramban meminta ulang paling lama tiga menit sekali. Draf tidak pernah ikut.
- **Foto**: tulis `alt` yang menerangkan isinya. "Gallery 3" dan nama berkas dilewati.
- **Yang sedang diperhatikan**: kursor diam 0,9 detik di satu benda, atau benda di tengah layar HP sesudah berhenti menggulir, mengundang Enco datang bercerita. Paling cepat 14 detik sekali.
- **Dashboard tidak dibaca**: di sana ada data orang.

Ia juga mempromosikan isi situs: berita, event, galeri, karya, produk, pengumuman kampus, video YouTube, dan unggahan Instagram.

| Sumber | Yang diambil otomatis | Kapan Enco tahu |
|--------|-----------------------|-----------------|
| Berita, event, galeri, karya, produk | Semua yang terbit | Begitu disimpan |
| Pengumuman di halaman Prodi (`content.studentHub.announcements`) | Beasiswa 90 hari terakhir; KKM, kalender, UKT, wisuda, penelitian, skripsi 60 hari terakhir. Judulnya saja, karena isinya bisa memuat nama dan NIM. Yang disembunyikan pengurus tidak ikut | Paling lama dua menit sesudah sinkron Prodi |
| YouTube dan Instagram (`socialFeedCache`) | 10 video dan siaran (180 hari), 10 unggahan Instagram (90 hari). Siaran yang sedang berjalan didahulukan. Sumber yang dimatikan tidak ikut | Paling lama dua menit sesudah sinkron media sosial |

### Kepribadian

Tiap perangkat mendapat watak yang berbeda: ceria, usil, kalem, kepo, dan rajin, masing-masing dengan kadarnya. Wataknya bergeser menurut cara pengunjung memperlakukannya, dan memengaruhi kegiatan yang dipilih, permainan yang diajak, serta kalimatnya.

| Yang diingat | Dari mana |
|--------------|-----------|
| Nama panggilan | Akun yang masuk, lalu nama yang disebut di chat atau diketik di balonnya, lalu nama di komentar |
| Ajakan yang disukai | Diterima atau diabaikan, per jenis permainan, rekomendasi, dan benda. Yang disukai lebih sering muncul, yang lain tetap dicoba sesekali |
| Topik dan jam berkunjung | Halaman yang dibuka |
| Bacaan | Judul, berapa kali dibuka, lama, dan sejauh mana digulir: 40 halaman isi terakhir |
| Perbuatan | Berkomentar, menyukai, menandai, membagikan, bertanya di chat, memergoki Enco |
| Permainan | Skor menang dan kalah per permainan |
| Hari bertemu | Hari pertama, banyaknya hari, dan hari berturut-turut |

- Hitungannya berjalan di perangkat pengunjung dan tersimpan di sana, semuanya di bawah 10 KB per orang. Tidak ada yang dikirim ke server, dan tidak ada model AI yang diunduh.
- **Terpisah per pengguna** (`pocket.ts`): tiap akun punya ingatan sendiri di komputer yang sama, dan tamu punya sendiri. Akun yang baru pertama masuk melanjutkan perkenalan sebagai tamu. Yang disimpan sebagai penanda hanya sidik pendek, dan hanya empat akun terakhir.
- Dashboard, akun, pesanan, keranjang, dan halaman masuk tidak pernah dicatat.
- Karena di perangkat, ingatannya tidak ikut ke HP lain.
- Menulis "lupakan aku" di chat menghapus semuanya.

### Di tombol dan jendela chat

Lambang tombol chat adalah wajah Enco. Kadang ia masuk ke dalam tombol dan tinggal di sana.

| Kejadian | Yang dilakukan Enco |
|----------|---------------------|
| Jendela dibuka | Keluar dari tombolnya, duduk di tepi jendela |
| Pengunjung mengetik | Menoleh ke tulisannya. Sapaan, terima kasih, pertanyaan, dan sedih ditanggapi dengan gerak berbeda |
| Pesan dikirim | Masuk ke obrolan dan bekerja di sana, geraknya mengikuti langkah AI yang sedang berjalan |
| Jawaban datang | Keluar dan menunjuk jawabannya |
| Gagal, lampiran, obrolan baru, riwayat, dihapus | Masing-masing punya geraknya |
| Jendela ditutup | Pulang ke tombolnya |

- Di layar pendek tidak ada tempat di atas jendela, jadi ia menempati kepala jendela dan tidak mengeluarkan balon.
- **Obrolan antarorang** juga ditemani: chat penjual (masuk ke kepala jendelanya, lalu duduk di sebelah pesan selama menunggu balasan), kotak masuk toko di dashboard, dan form komentar. Enco mengantar suratnya, menunggu, dan menyambut balasannya.
- Isi obrolan antarorang tidak pernah diberikan kepadanya: `tellChat()` mengirim kejadiannya saja, dengan tulisan kosong.
- Obrolan baru cukup diberi `data-chat-panel="<nama>"`, `data-chat-input`, `data-chat-send`, tempat duduk `data-enco-seat`, dan memanggil `tellChat({ type, where })`. Kalimatnya di `PEOPLE_SAY` (`chat-lines.ts`).
- `ai-chat.tsx` hanya mengabarkan kejadian lewat `tellChat()`. Tanpa Enco 3D (gerak dikurangi, disembunyikan, perangkat lemah), chat berjalan seperti biasa.

### Saat ditekan

Bawaannya Enco bermain dengan pengunjung, dan tombol chat selalu tampil di pojok kanan bawah. Pengurus bisa mengembalikannya menjadi tombol chat (`play.tap`).

| Gerakan pengunjung | Jawaban Enco |
|--------------------|--------------|
| Ditekan sekali | Satu babak yang berbeda dari lima babak sebelumnya. Kepala, badan, dan kakinya punya kalimat sendiri |
| Ditekan cepat berkali-kali | Geli, malu, salto, lalu pusing |
| Ditahan | Dielus: keluar hati kecil sampai dilepas |
| Kursor digosok di badannya (PC) | Sama seperti dielus |
| Digeser, dikocok, dilempar | Seperti sebelumnya: berpindah, pusing, melayang turun |

| Kelompok (`play.kinds`) | Babak |
|-------------------------|-------|
| Mengobrol | Dialog khusus halaman (58 jenis halaman), kabar, pilih mana, mengingat pilihan lama, memilihkan kartu yang sedang terlihat, berkenalan, menceritakan wataknya, memuji, latihan napas, menanggapi benda di halaman |
| Tebakan dan kuis | Teka-teki, kuis komputer, dan sepuluh jenis soal karangan: hitungan, biner, heksadesimal, pola, mana yang beda, susun kata, ingat urutan; sulap tebak angka |
| Permainan | Suit, koin, dadu, tebak angka, tebak gerakan, kejar-kejaran, petak umpet, ketuk cepat, lomba diam, adu cepat, bola dalam gelas, tic-tac-toe, tarik tambang |
| Menerima perintah | Tiga gerakan acak untuk dipilih, foto bersama, diberi makan, dininabobokan |
| Cerita | Cerita pendek, pantun, lelucon, fakta, ramalan, tip belajar |

- Tulisan tangannya 507, dan soal, tebak gerakan, serta perintah dikarang saat itu juga dari puluhan ribu susunan. Yang belum pernah tampil di perangkat itu didahulukan.
- Kalimat juga diambil dari halaman yang terbuka: judul, foto, harga, tanggal, dan dari tempatnya berpijak (foto, kartu, judul, tombol, awan).
- Di dashboard tidak ada kejar-kejaran dan petak umpet, karena ia menetap di pojok.
- Banyaknya sapaan, pilihan, dan rekor hanya disimpan di perangkat pengunjung (`hmps-enco-teman`, `hmps-enco-main`).
- `play.ts` baru diunduh setelah Enco tampil.

## Enco di ilustrasi (`client/src/revamp/world/enco-figure.tsx`)

- 25 gerak berupa gambar bergerak, diunduh hanya saat terlihat. Bertopi saat ada tema.
- Setiap beberapa detik satu Enco yang terlihat berganti gerak sendiri, bergiliran, supaya halaman dengan banyak Enco tidak riuh.
- Ditekan: melompat, letupan kecil, lalu gerak lain. Di kepala halaman ia mengajak main tangkap (`enco-game.tsx`).
- Tiap bagian punya saklar Bergerak, Diam, atau Tidak ada. Di Kelembagaan ia selalu ada.

## Pengaturan

`uiConfig.mascot`: tampil atau tidak, HP, dashboard, ukuran, kelincahan, kelompok kegiatan, kalimat per halaman, adegan buatan pengurus, yang terjadi saat ditekan (`play`), dan rekomendasi (`suggest`: jenis isi, alasan, seberapa sering, saran di dashboard). Adegan memakai daftar gerak di `shared/enco-moves.ts`.

## Uji

| Perintah | Yang diperiksa |
|----------|----------------|
| `npx tsx ops/verify/verify-enco-play.mts` | Tiap jenis halaman punya dialog, tiap rute punya bahan, kalimat muat di balon, soal punya satu jawaban, semua babak jalan, peta isi benar, dan format jawaban AI |
| `npx tsx ops/verify/verify-enco-picks.mts` | Rekomendasi (17 pemeriksaan) |
| `node .agents/tools/situs/interaksi.mjs pc\|hp <halaman> [babak]` | Di peramban: menaiki hiasan bergerak, menjawab saat ditekan dan ditahan, balon di dalam layar, tombol chat tidak tertutup |
| `node .agents/tools/situs/interaksi.mjs pc\|hp <halaman> benda` | Mendatangi tiap benda yang dikenali di halaman itu |
| `node .agents/tools/situs/kartu.mjs pc\|hp [halaman,halaman]` | Kartu, foto, fakta, judul, dan paragraf: didatangi, menyala, dan ucapannya sesuai isinya. `SOSIAL=<alamat situs>` meminjam daftar Instagram dan YouTube |
| `node .agents/tools/situs/chat.mjs pc\|hp <halaman>` | Logo, masuk tombol, format jawaban, dan semua kejadian di jendela chat; jawabannya ditiru |
| `node .agents/tools/situs/ciluk.mjs pc\|hp [halaman]` | Ciluk ba di balik judul, deskripsi, kartu, dan foto; ketahuan saat didekati |
| `node .agents/tools/situs/obrolan.mjs pc\|hp` | Chat penjual, kotak masuk toko, dan form komentar |
| `node .agents/tools/situs/semua-halaman.mjs pc\|hp [bagian] [i/n]` | Semua halaman: publik, toko, akun, Ruang Mahasiswa, dashboard, komunitas |
| `node .agents/tools/situs/lancar.mjs pc\|hp <halaman>` | Gambar per detik dan tugas panjang |
| `node .agents/tools/situs/nangkring.mjs pc\|hp <halaman>` | Di peramban: berdiri, bergantung, dan mengintip tanpa menutupi isi |

Dua yang pertama berjalan sendiri di GitHub tiap ada kode baru (`.github/workflows/check.yml`).
