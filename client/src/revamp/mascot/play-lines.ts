/**
 * Bahan main Enco saat ditekan. Mesinnya di play.ts; menambah baris di sini langsung ikut dimainkan.
 * Aturan: satu kalimat paling banyak 110 huruf, label tombol paling banyak 34 huruf, hanya menyebut yang pasti benar.
 * Diperiksa oleh ops/verify/verify-enco-play.mts.
 */
import type { EncoMoveId } from '@shared/enco-moves';
import type { PageId } from './scene-lines';

/* ---------- Disentuh ---------- */

export const TOUCH = {
	head: ['Rambutku baru disisir.', 'Elus lagi, dong.', 'Topiku miring, tidak?', 'Di situ letak ideku.', 'Kepalaku penuh kode.', 'Jangan ditekan, nanti idenya keluar.', 'Hangat.', 'Aku jadi tinggi atau pendek?', 'Pusat komandonya di situ.', 'Aduh, dahiku.', 'Sedang memuat ide baru.', 'Usap searah jarum jam, ya.'],
	body: ['Hihi, geli.', 'Jaketku bagus, kan?', 'Itu tombol nyala, ya?', 'Halo juga!', 'Kamu panggil aku?', 'Hadir!', 'Ya, ada apa?', 'Aku siap.', 'Pelan-pelan, aku kaget.', 'Tepat sasaran.', 'Wah, ada yang menyapa.', 'Perutku isinya teh hangat.', 'Senang disapa.', 'Tekan sekali lagi, coba.'],
	feet: ['Jangan sepatuku!', 'Kakiku kesemutan.', 'Hampir terpeleset.', 'Awas, itu jempolku.', 'Mau ajak lari?', 'Talinya lepas, tidak?', 'Lantainya dingin.', 'Aku lompat, ya.', 'Kakiku pendek, tapi cepat.', 'Geli di telapak!'],
	again: ['Lagi? Boleh.', 'Jarimu semangat sekali.', 'Geli, geli!', 'Ampun, ampun!', 'Aku tidak kabur, kok.', 'Satu lagi, terus istirahat.', 'Kamu suka main, ya?', 'Tuk, tuk, tuk. Siapa di sana?', 'Aku bukan tombol lift.', 'Sabar, satu-satu.', 'Kucatat: jari tercepat hari ini.', 'Sudah, nanti aku pusing.'],
	stroke: ['Nyaman sekali.', 'Terus, jangan berhenti.', 'Zzz. Eh, belum tidur.', 'Aku jadi mengantuk.', 'Enak, seperti dipijat.', 'Kamu baik sekali.', 'Mmm, di situ.', 'Capeknya langsung hilang.', 'Boleh tiap hari begini?', 'Aku meleleh.'],
	thanks: ['Terima kasih, segar lagi!', 'Tenagaku penuh.', 'Sekarang giliranmu istirahat.', 'Kubalas pakai senyum.', 'Kamu temanku yang paling lembut.', 'Sudah? Sebentar sekali.', 'Siap bekerja lagi.', 'Hatiku hangat.'],
} satisfies Record<string, string[]>;

/** Menurut tempatnya berpijak saat ditekan. */
export const PLACES: Record<string, string[]> = {
	photo: ['Aku naik foto. Jangan bilang siapa-siapa.', 'Fotonya kupakai jadi ayunan.', 'Dari sini kelihatan semuanya.', 'Aku ikut masuk foto, ya.', 'Pegangan. Fotonya bergerak.', 'Siapa yang ada di foto ini?', 'Bingkainya kuat, tenang saja.', 'Ini kursi terbaik.', 'Sst, aku sedang jadi hiasan.', 'Kalau jatuh, tangkap aku.', 'Kenangan ini empuk sekali.', 'Aku penjaga galeri.'],
	card: ['Kartunya nyaman diduduki.', 'Aku menjaga yang satu ini.', 'Coba intip isi di bawahku.', 'Atap rumahku hari ini.', 'Kotaknya rapi, ya.', 'Boleh numpang duduk?', 'Yang ini favoritku.', 'Aku pindah kalau mengganggu.'],
	heading: ['Aku berdiri di atas huruf.', 'Hurufnya tebal, tidak goyang.', 'Judulnya kujaga.', 'Lompat dari huruf ke huruf itu seru.', 'Hati-hati, tintanya basah. Bercanda.', 'Aku tanda baca paling lucu.'],
	button: ['Tombol ini tidak kutekan, janji.', 'Menunggu kamu menekan yang ini.', 'Tombolnya hangat.', 'Aku satpam tombol.', 'Mau kutekankan? Tidak bisa, itu tugasmu.'],
	field: ['Ketik saja, aku tidak mengintip.', 'Kolomnya masih lapang.', 'Tulis yang jelas, ya.', 'Aku duduk di pinggir kolom.', 'Salah ketik itu wajar.'],
	cloud: ['Awanku empuk.', 'Kamu yang menaruhku di sini, kan?', 'Betah di atas awan.', 'Pemandangannya bagus.', 'Awannya tidak hujan, tenang.', 'Mau kupindah? Seret saja.'],
	floor: ['Lantainya luas, enak buat lari.', 'Aku jalan-jalan sebentar tadi.', 'Mau lihat aku naik ke atas?', 'Di bawah sini adem.', 'Sudah keliling dua kali hari ini.', 'Aku menunggu diajak main.'],
	hang: ['Dunia terbalik!', 'Darahku turun semua ke kepala.', 'Aku kelelawar informatika.'],
	peek: ['Ketahuan!', 'Ba!', 'Padahal sudah sembunyi rapi.', 'Kok kamu tahu aku di sini?'],
};

/* ---------- Tebakan, kuis, fakta ---------- */

/** [pertanyaan, jawaban benar, pengecoh] */
export const RIDDLES: [q: string, right: string, wrong: string][] = [
	['Apa yang makin diisi malah makin ringan?', 'Balon', 'Ransel'],
	['Punya banyak gigi, tapi tidak menggigit?', 'Sisir', 'Buaya'],
	['Kalau dibuang malah dicari?', 'Jangkar', 'Sampah'],
	['Hewan apa yang paling teliti?', 'Kutu buku', 'Semut'],
	['Naik tidak pernah turun, apa itu?', 'Umur', 'Lift'],
	['Punya leher, tidak punya kepala?', 'Botol', 'Jerapah'],
	['Makin banyak diambil, makin besar. Apa?', 'Lubang', 'Tabungan'],
	['Basah saat mengeringkan. Apa?', 'Handuk', 'Matahari'],
	['Punya jarum, tapi tidak bisa menjahit?', 'Jam', 'Penjahit'],
	['Tikus apa yang tidak makan keju?', 'Tikus komputer', 'Tikus sawah'],
	['Papan apa yang selalu ditekan, tidak pernah marah?', 'Papan ketik', 'Papan tulis'],
	['Awan apa yang menyimpan foto?', 'Awan penyimpanan', 'Awan hujan'],
	['Jendela apa yang tidak pernah kena angin?', 'Jendela peramban', 'Jendela kelas'],
	['Pohon apa yang akarnya di atas?', 'Struktur data pohon', 'Pohon kelapa'],
	['Ular apa yang disukai programmer?', 'Python', 'Sanca'],
	['Kopi apa yang tidak bisa diminum?', 'Java', 'Kopi susu'],
	['Kue apa yang diminta semua situs?', 'Cookie', 'Bolu'],
	['Jaring apa yang menangkap manusia, bukan ikan?', 'Jaringan internet', 'Jaring gawang'],
	['Kunci apa yang tidak membuka pintu?', 'Kunci jawaban', 'Kunci rumah'],
	['Bola apa yang bikin pusing?', 'Bola-balik', 'Bola basket'],
	['Buah apa yang paling sibuk?', 'Buah pikiran', 'Buah apel'],
	['Kalau hitam bersih, kalau putih kotor?', 'Papan tulis hitam', 'Baju'],
	['Punya kota dan sungai, tapi tidak ada airnya?', 'Peta', 'Gurun'],
	['Selalu di depanmu, tidak pernah terlihat?', 'Masa depan', 'Hidung'],
	['Bisa keliling dunia sambil diam di pojok?', 'Perangko', 'Satelit'],
	['Apa yang pecah sebelum dipakai?', 'Telur', 'Gelas'],
	['Dimiliki kamu, dipakai orang lain lebih sering?', 'Namamu', 'Sandalmu'],
	['Berjalan tanpa kaki, menangis tanpa mata?', 'Awan', 'Bayi'],
	['Rantai apa yang panjang isinya data?', 'Senarai berantai', 'Rantai sepeda'],
	['Tidur di mana kalau komputer mengantuk?', 'Mode tidur', 'Kasur'],
	['Bahasa apa yang tidak dipakai mengobrol?', 'Bahasa mesin', 'Bahasa Jawa'],
	['Pagar apa yang ada di media sosial?', 'Tagar', 'Pagar besi'],
	['Lampu apa yang bisa dibaca?', 'Lampu merah', 'Lampu tidur'],
	['Punya empat kaki, tidak pernah jalan?', 'Meja', 'Kuda'],
	['Tangga apa yang tidak bisa dinaiki?', 'Tangga nada', 'Tangga bambu'],
	['Gajah terbang pakai apa?', 'Pakai dibayangkan', 'Pakai sayap'],
	['Kalau ditulis pendek, dibaca panjang?', 'Kata "panjang"', 'Kata "pendek"'],
	['Rumah apa yang jalannya pelan?', 'Rumah siput', 'Rumah susun'],
	['Kursi apa yang diperebutkan tanpa diduduki dulu?', 'Kursi jabatan', 'Kursi tamu'],
	['Pasir apa yang menghitung waktu?', 'Jam pasir', 'Pasir pantai'],
	['Apa yang bisa kamu tangkap, tapi tidak bisa kamu lempar?', 'Flu', 'Bola'],
];

/** [pertanyaan, benar, salah, salah, penjelasan] */
export const QUIZ: [q: string, right: string, wrong1: string, wrong2: string, why: string][] = [
	['1 byte ada berapa bit?', '8', '4', '16', 'Delapan bit, cukup untuk 256 nilai.'],
	['Biner 1010 sama dengan?', '10', '12', '8', '8 tambah 2, jadi 10.'],
	['HTML dipakai untuk apa?', 'Susunan halaman', 'Warna halaman', 'Menyimpan data', 'HTML menyusun isinya, CSS yang mendandani.'],
	['Yang mengatur warna dan tata letak web?', 'CSS', 'SQL', 'HTTP', 'CSS mengatur tampilan.'],
	['Tumpukan: yang masuk terakhir keluar...', 'Pertama', 'Terakhir', 'Acak', 'Seperti tumpukan piring.'],
	['Antrean: yang masuk pertama keluar...', 'Pertama', 'Terakhir', 'Acak', 'Seperti antre di kantin.'],
	['Indeks pertama larik di JavaScript?', '0', '1', '-1', 'Dihitung dari nol.'],
	['Perintah Git untuk menyimpan perubahan?', 'commit', 'save', 'print', 'Commit mencatat perubahan beserta pesannya.'],
	['HTTP 404 artinya?', 'Tidak ditemukan', 'Berhasil', 'Server sibuk', 'Alamatnya tidak ada.'],
	['HTTP 200 artinya?', 'Berhasil', 'Dialihkan', 'Dilarang', '200 berarti semuanya lancar.'],
	['HTTP 403 artinya?', 'Dilarang', 'Berhasil', 'Tidak ditemukan', 'Alamatnya ada, tapi kamu tidak punya izin.'],
	['Huruf S pada HTTPS?', 'Secure', 'Speed', 'Server', 'Datanya disandikan di jalan.'],
	['Perintah SQL untuk mengambil data?', 'SELECT', 'GRAB', 'FETCHME', 'SELECT mengambil baris dari tabel.'],
	['Hasil 7 % 3?', '1', '2', '3', 'Sisa bagi 7 oleh 3 adalah 1.'],
	['Hasil 2 pangkat 10?', '1024', '1000', '512', 'Itu sebabnya 1 KiB berisi 1024 byte.'],
	['Heksadesimal F bernilai?', '15', '16', '14', 'A sampai F bernilai 10 sampai 15.'],
	['Pencarian biner butuh data yang...', 'Terurut', 'Acak', 'Sedikit', 'Kalau tidak urut, tidak bisa dibelah dua.'],
	['Kepanjangan CPU?', 'Central Processing Unit', 'Core Power Unit', 'Computer Part Unit', 'Otaknya komputer.'],
	['Memori yang hilang saat listrik mati?', 'RAM', 'SSD', 'Flashdisk', 'RAM bersifat sementara.'],
	['Siapa yang sering disebut programmer pertama?', 'Ada Lovelace', 'Bill Gates', 'Linus Torvalds', 'Ia menulis algoritma untuk mesin Babbage tahun 1843.'],
	['Linux pertama dibuat oleh?', 'Linus Torvalds', 'Steve Jobs', 'Dennis Ritchie', 'Ia mengumumkannya tahun 1991.'],
	['Pembuat bahasa C?', 'Dennis Ritchie', 'Guido van Rossum', 'James Gosling', 'Dibuat di Bell Labs awal 1970-an.'],
	['Pembuat bahasa Python?', 'Guido van Rossum', 'Dennis Ritchie', 'Brendan Eich', 'Namanya dari grup lawak Monty Python.'],
	['Pembuat JavaScript?', 'Brendan Eich', 'James Gosling', 'Tim Berners-Lee', 'Versi pertamanya jadi dalam 10 hari.'],
	['Penemu World Wide Web?', 'Tim Berners-Lee', 'Alan Turing', 'Mark Zuckerberg', 'Ia bekerja di CERN saat itu.'],
	['DNS mengubah nama situs menjadi?', 'Alamat IP', 'Sandi', 'Gambar', 'Seperti buku telepon internet.'],
	['Pintasan membatalkan ketikan terakhir di Windows?', 'Ctrl + Z', 'Ctrl + X', 'Ctrl + B', 'Penyelamat semua orang.'],
	['Mana yang bukan sistem operasi?', 'Photoshop', 'Ubuntu', 'Android', 'Itu aplikasi pengolah gambar.'],
	['Ekstensi berkas gambar tembus pandang?', '.png', '.jpg', '.mp3', 'JPG tidak punya bagian tembus pandang.'],
	['Perulangan yang tidak pernah berhenti disebut?', 'Infinite loop', 'Fast loop', 'Null loop', 'Lupa syarat berhentinya, biasanya.'],
	['Fungsi yang memanggil dirinya sendiri?', 'Rekursi', 'Iterasi', 'Kompilasi', 'Jangan lupa kondisi berhentinya.'],
	['true && false hasilnya?', 'false', 'true', 'null', 'Dan: keduanya harus benar.'],
	['true || false hasilnya?', 'true', 'false', 'null', 'Atau: cukup satu yang benar.'],
	['Menemukan dan memperbaiki kesalahan disebut?', 'Debugging', 'Rendering', 'Hosting', 'Sambil minum teh hangat.'],
	['Port bawaan HTTPS?', '443', '80', '22', '80 untuk HTTP, 22 untuk SSH.'],
	['Bentuk normal basis data pertama melarang?', 'Nilai ganda di satu sel', 'Angka', 'Kunci utama', 'Satu sel, satu nilai.'],
	['Kunci yang membuat tiap baris unik?', 'Primary key', 'Hotkey', 'Enter key', 'Tidak boleh kembar.'],
	['JSON singkatan dari JavaScript...', 'Object Notation', 'Online Node', 'Open Network', 'Format tukar data yang ringan.'],
	['Sandi mana yang paling kuat?', 'kuda-teh-awan-93-lari', '12345678', 'password1', 'Panjang dan tidak umum itu kuncinya.'],
	['Verifikasi dua langkah gunanya?', 'Mengamankan akun', 'Mempercepat internet', 'Menghemat baterai', 'Sandi bocor pun akunmu masih aman.'],
	['Malang ada di provinsi?', 'Jawa Timur', 'Jawa Tengah', 'Jawa Barat', 'Dingin dan banyak bakso.'],
	['Berapa sisi kubus?', '6', '8', '12', 'Titik sudutnya yang 8, rusuknya 12.'],
	['O(1) artinya waktunya?', 'Tetap', 'Dua kali lipat', 'Acak', 'Sebanyak apa pun datanya, sama cepat.'],
	['Tanda komentar satu baris di Python?', '#', '//', '--', 'Di JavaScript baru memakai //.'],
	['Kepanjangan API?', 'Application Programming Interface', 'App Private Internet', 'Auto Page Index', 'Jembatan antar program.'],
	['Mana yang termasuk peramban?', 'Firefox', 'Excel', 'Bluetooth', 'Peramban membuka halaman web.'],
];

export const FACTS: string[] = [
	'Bug komputer yang terkenal tahun 1947 benar-benar seekor ngengat.',
	'Kode QR dibuat tahun 1994 untuk melacak suku cadang mobil.',
	'Situs web pertama masih bisa dibuka sampai sekarang.',
	'Tetikus komputer pertama terbuat dari kayu.',
	'Nama Wi-Fi bukan singkatan apa pun.',
	'Nama Bluetooth diambil dari raja Denmark, Harald Bluetooth.',
	'Susunan QWERTY warisan mesin ketik abad ke-19.',
	'Sebagian besar lalu lintas internet antarbenua lewat kabel di dasar laut.',
	'Tanda @ dipakai di email sejak 1971.',
	'Domain .com pertama didaftarkan tahun 1985.',
	'Komputer ENIAC beratnya sekitar 27 ton.',
	'Kata "robot" berasal dari bahasa Ceko, artinya kerja paksa.',
	'Emoji pertama yang populer berukuran 12 kali 12 piksel.',
	'Python bernama dari Monty Python, bukan dari ular.',
	'Permainan Tetris dibuat di Moskow tahun 1984.',
	'Kata "piksel" dari picture dan element.',
	'Kata "bit" dari binary digit.',
	'Satu tahun kabisat punya 366 hari.',
	'Gurita punya tiga jantung.',
	'Madu yang disimpan rapat bisa tahan sangat lama.',
	'Pisang termasuk buah beri menurut ahli tumbuhan.',
	'Sidik jari koala mirip sekali dengan manusia.',
	'Cahaya matahari butuh sekitar 8 menit sampai ke Bumi.',
	'Sehari di Venus lebih lama dari setahunnya.',
	'Berkedip lebih sering mencegah mata kering saat menatap layar.',
	'Aturan 20-20-20: tiap 20 menit, lihat benda sejauh 6 meter selama 20 detik.',
	'Nama algoritma berasal dari Al-Khwarizmi, ilmuwan Muslim abad ke-9.',
	'Kata aljabar juga dari buku karya Al-Khwarizmi.',
	'Tahun 1299 Firenze melarang angka Arab dipakai di pembukuan.',
	'Git dibuat Linus Torvalds dalam hitungan minggu tahun 2005.',
	'Firefox juga sebutan untuk panda merah.',
	'Alan Turing merancang uji untuk mesin yang meniru manusia pada 1950.',
	'Ponsel pertama yang dijual umum beratnya hampir 1 kilogram.',
	'Hari Programmer dirayakan pada hari ke-256 tiap tahun.',
	'256 itu banyaknya nilai yang muat dalam 1 byte.',
	'Spasi juga karakter. Di ASCII nomornya 32.',
	'Huruf A besar di ASCII bernomor 65.',
	'Gambar GIF pertama kali diperkenalkan tahun 1987.',
	'Warna di layar disusun dari merah, hijau, dan biru.',
	'Kucing tidur sekitar 12 sampai 16 jam sehari. Aku iri.',
	'Lebah bisa mengenali pola wajah manusia.',
	'Menjelaskan kode ke bebek karet benar-benar membantu mencari bug.',
];

/** [pertanyaan, jawaban] tanpa tombol; diucapkan dua langkah */
export const JOKES: [string, string][] = [
	['Kenapa programmer suka teh?', 'Soalnya Java bikin jantung berdebar.'],
	['Bug sama nyamuk apa bedanya?', 'Nyamuk ditepuk mati, bug ditepuk jadi dua.'],
	['Kenapa server tidak pernah liburan?', 'Takut down.'],
	['Kenapa CSS sering sedih?', 'Tidak ada yang mau berada di tengah.'],
	['Apa kata byte ke bit?', 'Kamu kurang tujuh.'],
	['Kenapa basis data suka pesta?', 'Karena bisa join.'],
	['Kenapa keyboard tidak pernah tidur?', 'Karena punya dua shift.'],
	['Kenapa Wi-Fi dan aku cocok?', 'Karena ada koneksi.'],
	['Kenapa komputer pergi ke dokter?', 'Kena virus.'],
	['Kode jalan di laptopku.', 'Ya sudah, kirim laptopnya.'],
	['Kenapa laptop suka selimut?', 'Karena sering hibernasi.'],
	['Kenapa tikus komputer kurus?', 'Tiap hari cuma diklik.'],
	['Apa minuman favorit robot?', 'Oli hangat, tanpa gula.'],
	['Kenapa variabel tidak setia?', 'Isinya gampang berubah.'],
	['Kenapa konstanta disukai banyak orang?', 'Karena tidak pernah berubah.'],
	['Kenapa rekursi susah dijelaskan?', 'Baca lagi kalimat tadi.'],
	['Kapan programmer olahraga?', 'Saat menjalankan program.'],
	['Kenapa folder tidak pernah kesepian?', 'Selalu ada isinya, kecuali kosong.'],
	['Kenapa tombol Esc berani?', 'Karena selalu bisa kabur.'],
	['Apa lagu tidur komputer?', 'Ngiiing, lalu layar biru.'],
	['Kenapa aku tidak punya mantan?', 'Riwayatnya sudah kuhapus.'],
	['Mahasiswa bilang "lima menit lagi".', 'Itu satuan waktu yang belum ditemukan.'],
	['Kenapa deadline cepat datang?', 'Karena dia tidak pernah macet.'],
	['Kenapa printer sering marah?', 'Karena kertasnya habis kesabaran.'],
];

/** Dua baris sampiran, dua baris isi */
export const PANTUN: [string, string][] = [
	['Jalan-jalan ke Kota Batu, beli apel dua kilo.', 'Kalau kodemu masih buntu, istirahat dulu, jangan loyo.'],
	['Pagi hari minum jamu, siang hari makan tahu.', 'Senang sekali bertemu kamu, main ke sini tiap Rabu.'],
	['Burung dara terbang ke sawah, hinggap sebentar di dahan jati.', 'Kuliah memang kadang susah, asal bersama ringan di hati.'],
	['Beli bakso di dekat stasiun, pulangnya beli es dawet.', 'Belajar pelan bertahun-tahun, lama-lama jadi awet.'],
	['Ke pasar membeli kain, warnanya jingga muda.', 'Teman boleh datang yang lain, yang setia Enco juga.'],
	['Naik sepeda ke alun-alun, berhenti sebentar beli cilok.', 'Tugas menumpuk jangan melamun, kerjakan satu, sisanya besok.'],
	['Hujan turun di bulan Juni, payung biru kubawa lari.', 'Kalau kamu ada di sini, halamanku cerah sekali.'],
	['Buah manggis buah kedondong, dimakan sambil duduk di tikar.', 'Jangan suka menulis bohong, data yang benar bikin pintar.'],
	['Kucing putih tidur di peti, bangun-bangun minta ikan.', 'Sandi kuat simpan di hati, jangan ditempel di papan.'],
	['Ke Malang naik kereta, sampai sana makan rujak.', 'Kalau bingung tanya saja, jangan malu, jangan mengelak.'],
	['Pergi ke kebun memetik salak, salaknya manis dimakan tamu.', 'Kode rapi enak dilacak, terima kasih kata temanmu.'],
	['Ikan nila di dalam kolam, berenang berdua ke tepi.', 'Jangan begadang tiap malam, mimpi juga butuh rapi.'],
];

/* ---------- Pilihan dan perasaan ---------- */

/** [id, pertanyaan, a, b, jawaban a, jawaban b]. Pilihannya diingat dan bisa disebut lagi nanti. */
export const CHOICES: [id: string, q: string, a: string, b: string, replyA: string, replyB: string][] = [
	['minum', 'Kopi atau teh?', 'Kopi', 'Teh', 'Semoga tidak sampai jam tiga pagi.', 'Sama! Teh hangat paling pas.'],
	['tema', 'Mode gelap atau terang?', 'Gelap', 'Terang', 'Mata senang, bug bersembunyi.', 'Cerah seperti idemu.'],
	['waktu', 'Belajar pagi atau malam?', 'Pagi', 'Malam', 'Udaranya segar, kepala juga.', 'Tim lampu meja. Jangan lupa tidur.'],
	['hewan', 'Kucing atau kelinci?', 'Kucing', 'Kelinci', 'Meong. Aku mendukung.', 'Lompatnya mirip aku.'],
	['makan', 'Bakso atau mi ayam?', 'Bakso', 'Mi ayam', 'Kuahnya yang banyak, ya.', 'Pangsitnya buat aku satu.'],
	['bubur', 'Bubur diaduk atau tidak?', 'Diaduk', 'Tidak diaduk', 'Berani. Kuhormati.', 'Rapi sampai suapan terakhir.'],
	['liburan', 'Gunung atau pantai?', 'Gunung', 'Pantai', 'Bawa jaket. Aku ikut di tas.', 'Aku jaga sandalnya.'],
	['kode', 'Frontend atau backend?', 'Frontend', 'Backend', 'Yang kelihatan harus cantik.', 'Yang tidak kelihatan harus kuat.'],
	['spasi', 'Tab atau spasi?', 'Tab', 'Spasi', 'Satu tekan, selesai.', 'Sabar sekali jempolmu.'],
	['hp', 'Ketik atau pesan suara?', 'Ketik', 'Pesan suara', 'Bisa dibaca di kelas.', 'Jangan lebih dari tiga menit, ya.'],
	['kelas', 'Duduk depan atau belakang?', 'Depan', 'Belakang', 'Dosennya hafal namamu.', 'Dekat colokan, kan?'],
	['kerja', 'Kerja sendiri atau kelompok?', 'Sendiri', 'Kelompok', 'Fokus, tidak ada yang menghilang.', 'Asal semua ikut mengerjakan.'],
	['cuaca', 'Hujan atau cerah?', 'Hujan', 'Cerah', 'Payungku sudah siap.', 'Jemur bulu dulu.'],
	['camilan', 'Manis atau asin?', 'Manis', 'Asin', 'Seperti kamu. Eh.', 'Keripik satu bungkus, habis sendiri.'],
	['musik', 'Belajar pakai musik atau sunyi?', 'Pakai musik', 'Sunyi', 'Kuputarkan gitar, ya.', 'Sst. Aku diam.'],
	['bangun', 'Alarm sekali atau lima kali?', 'Sekali', 'Lima kali', 'Hebat sekali.', 'Yang keempat baru terdengar.'],
	['catatan', 'Catat di buku atau laptop?', 'Buku', 'Laptop', 'Wangi kertas itu khas.', 'Tinggal dicari pakai Ctrl + F.'],
	['jalan', 'Tangga atau lift?', 'Tangga', 'Lift', 'Kakimu kuat.', 'Hemat tenaga itu cerdas.'],
	['es', 'Es teh atau es jeruk?', 'Es teh', 'Es jeruk', 'Minuman resmi mahasiswa.', 'Vitamin C-nya jangan lupa.'],
	['film', 'Film lucu atau seram?', 'Lucu', 'Seram', 'Aku ikut ketawa.', 'Aku tutup mata, kamu ceritakan.'],
	['nasi', 'Nasi goreng pedas atau biasa?', 'Pedas', 'Biasa', 'Siapkan air dua gelas.', 'Aman untuk perut.'],
	['foto', 'Foto gaya bebas atau formal?', 'Bebas', 'Formal', 'Satu, dua, lompat!', 'Tegak, senyum, cekrek.'],
	['super', 'Bisa terbang atau menghilang?', 'Terbang', 'Menghilang', 'Aku sudah bisa. Mau kuajari?', 'Jangan dipakai saat piket.'],
	['robot', 'Robot pembantu atau robot teman?', 'Pembantu', 'Teman', 'Dia yang cuci piring.', 'Berarti aku, dong.'],
	['tugas', 'Tugas dicicil atau sekaligus?', 'Dicicil', 'Sekaligus', 'Tidurmu nyenyak.', 'Adrenalinnya, ya?'],
	['kursi', 'Baca di kasur atau di meja?', 'Kasur', 'Meja', 'Hati-hati ketiduran.', 'Punggung tegak, mantap.'],
	['chat', 'Balas cepat atau nanti?', 'Cepat', 'Nanti', 'Temanmu beruntung.', 'Yang penting tidak lupa.'],
	['os', 'Windows atau Linux?', 'Windows', 'Linux', 'Asal jangan lupa simpan.', 'Terminalnya pasti berwarna.'],
	['sabtu', 'Sabtu di rumah atau keluar?', 'Di rumah', 'Keluar', 'Selimut adalah rencana.', 'Titip oleh-oleh.'],
	['sambal', 'Sambal banyak atau sedikit?', 'Banyak', 'Sedikit', 'Aku ambil tisu dulu.', 'Pedas secukupnya, bijak.'],
	['sosial', 'Unggah foto atau simpan sendiri?', 'Unggah', 'Simpan', 'Jangan lupa tag himpunan.', 'Kenangan pribadi juga berharga.'],
	['gim', 'Gim santai atau tegang?', 'Santai', 'Tegang', 'Berkebun sambil minum teh.', 'Jangan banting pengendalinya.'],
	['sepatu', 'Sepatu atau sandal?', 'Sepatu', 'Sandal', 'Siap masuk kelas.', 'Siap ke warung.'],
	['bahasa', 'Python atau JavaScript?', 'Python', 'JavaScript', 'Spasinya jangan sampai salah.', 'Awas, [] + [] itu aneh.'],
	['tulis', 'Pensil atau pulpen?', 'Pensil', 'Pulpen', 'Bisa dihapus, tenang.', 'Percaya diri sekali.'],
	['telur', 'Telur ceplok atau dadar?', 'Ceplok', 'Dadar', 'Kuningnya setengah matang?', 'Pakai daun bawang, ya.'],
];

type Answer = [label: string, move: EncoMoveId, replies: string[]];
export const FEELINGS: { q: string; answers: Answer[] }[] = [
	{ q: 'Harimu bagaimana?', answers: [['Baik', 'cheer', ['Bagus! Tularkan ke temanmu.', 'Senang dengarnya.']], ['Biasa saja', 'drink', ['Hari biasa juga berharga.', 'Kutemani biar tidak sepi.']], ['Capek', 'hug', ['Peluk dulu. Kamu sudah berusaha.', 'Istirahat bukan kalah.']]] },
	{ q: 'Sudah makan?', answers: [['Sudah', 'clap', ['Bagus, tenaga aman.']], ['Belum', 'surprised', ['Makan dulu, halaman ini tidak lari.', 'Perutmu sudah kirim notifikasi, tuh.']]] },
	{ q: 'Sudah minum air hari ini?', answers: [['Sudah', 'cheer', ['Tanaman dan kamu sama-sama segar.']], ['Belum', 'drink', ['Yuk, minum bareng sekarang.']]] },
	{ q: 'Tidurmu semalam cukup?', answers: [['Cukup', 'exercise', ['Pantas matamu cerah.']], ['Kurang', 'yawn', ['Nanti malam lebih awal, ya.', 'Tidur siang 20 menit juga menolong.']], ['Belum tidur', 'surprised', ['Tutup laptopnya. Sekarang.']]] },
	{ q: 'Lagi sibuk apa?', answers: [['Tugas', 'type', ['Satu bagian kecil dulu, sisanya ikut.']], ['Santai', 'lounge', ['Aku ikut rebahan.']], ['Organisasi', 'salute', ['Hormat! Jangan lupa makan.']]] },
	{ q: 'Ada yang bikin kamu bangga minggu ini?', answers: [['Ada', 'trophy', ['Ini pialanya. Kamu pantas.']], ['Belum ada', 'hug', ['Bertahan sampai hari ini juga prestasi.']]] },
	{ q: 'Butuh semangat atau butuh tawa?', answers: [['Semangat', 'hero', ['Kamu lebih kuat dari tenggat mana pun!', 'Mulai lima menit saja, nanti jalan sendiri.']], ['Tawa', 'chicken', ['Tarian ayam khusus untukmu.']]] },
	{ q: 'Mau ditemani atau mau tenang?', answers: [['Ditemani', 'dangle', ['Aku duduk di sini.']], ['Tenang', 'meditate', ['Oke. Aku diam, tapi tetap ada.']]] },
	{ q: 'Kode pertamamu hari ini lancar?', answers: [['Lancar', 'dab', ['Curiga. Cek sekali lagi.']], ['Galat', 'inspect', ['Baca baris pertamanya, biasanya di situ.']], ['Belum ngoding', 'stretch', ['Pemanasan jari dulu.']]] },
	{ q: 'Kalau cuaca hatimu sekarang?', answers: [['Cerah', 'spin', ['Matahari kalah terang.']], ['Berawan', 'balloon', ['Ini balon, biar naik lagi.']], ['Hujan', 'hug', ['Kupayungi. Hujan pasti reda.']]] },
	{ q: 'Kamu lebih suka dipuji atau dibantu?', answers: [['Dipuji', 'clap', ['Kamu keren. Sungguh.']], ['Dibantu', 'lift', ['Mana yang berat? Kuangkat.']]] },
	{ q: 'Mau kudoakan apa?', answers: [['Nilai bagus', 'book', ['Semoga hasilnya sesuai usahamu.']], ['Sehat', 'exercise', ['Semoga kamu sehat selalu.']], ['Cepat lulus', 'trophy', ['Semoga toganya segera dipakai.']]] },
];

/* ---------- Cerita pendek ---------- */

export const STORIES: [EncoMoveId, string][][] = [
	[['think', 'Tadi malam aku mimpi jadi kursor.'], ['peek', 'Semua orang mengikutiku.'], ['laugh', 'Ternyata mereka cuma cari tombol tutup.']],
	[['inspect', 'Pernah aku mencari bug tiga jam.'], ['puzzled', 'Kode sudah benar semua.'], ['shy', 'Ternyata aku membuka berkas yang salah.']],
	[['proud', 'Aku pernah ikut lomba lari.'], ['march', 'Lawannya siput dan gambar memuat.'], ['trophy', 'Aku juara dua.']],
	[['drink', 'Suatu pagi aku memesan teh.'], ['surprised', 'Penjualnya bertanya: panas atau dingin?'], ['shrug', 'Kujawab: dua-duanya benar, jadi true.']],
	[['photo', 'Dulu aku ingin jadi fotografer.'], ['selfie', 'Semua fotoku ada aku di tengah.'], ['laugh', 'Ternyata kameranya terbalik.']],
	[['box', 'Aku pernah pindahan rumah.'], ['stretch', 'Barangku cuma satu kardus.'], ['proud', 'Isinya kardus yang lebih kecil.']],
	[['book', 'Aku membaca buku setebal bantal.'], ['yawn', 'Halaman pertama seru sekali.'], ['nap', 'Bantalnya juga nyaman.']],
	[['robot', 'Aku pernah menyamar jadi robot.'], ['statue', 'Tidak ada yang curiga.'], ['shy', 'Sampai aku bersin.']],
	[['guitar', 'Aku punya band.'], ['drums', 'Drumnya udara, gitarnya udara.'], ['conduct', 'Penontonnya kamu. Terima kasih sudah datang.']],
	[['phone', 'Kemarin ada yang menelepon.'], ['talk', 'Katanya aku menang undian.'], ['kungfu', 'Kututup. Itu penipuan. Kamu juga hati-hati, ya.']],
	[['swim', 'Aku pernah berenang di data.'], ['dizzy', 'Banyak sekali angkanya.'], ['clap', 'Untung ada tabel, jadi ada tepinya.']],
	[['flag', 'Hari pertama aku di himpunan.'], ['shy', 'Aku salah masuk ruangan.'], ['hug', 'Tapi semua orang tetap ramah.']],
	[['think', 'Kenapa aku suka memanjat foto?'], ['lookDown', 'Dari atas semua kenangan kelihatan.'], ['wave', 'Dan kamu juga kelihatan.']],
	[['yoga', 'Pelatihku bilang: seimbangkan hidup.'], ['dizzy', 'Baru tiga detik aku goyang.'], ['laugh', 'Hidupku memang begini.']],
	[['letter', 'Aku menulis surat untuk diriku setahun lagi.'], ['think', 'Isinya: sudah cadangkan data belum?'], ['salute', 'Pesan yang sama untukmu.']],
	[['juggle', 'Aku belajar menimang bola seminggu.'], ['surprised', 'Bolanya hilang.'], ['shrug', 'Ternyata dipinjam tim futsal.']],
	[['hero', 'Kalau ada halaman rusak, aku datang.'], ['inspect', 'Kuperiksa, kucatat.'], ['wave', 'Lalu kupanggil pengurus. Mereka yang hebat.']],
	[['iceCream', 'Aku beli es krim tiga rasa.'], ['sneeze', 'Lalu Malang turun ke 18 derajat.'], ['laugh', 'Tidak menyesal.']],
];

/* ---------- Dialog khusus halaman ---------- */

export interface PageTalk {
	q: string;
	answers: Answer[];
}
const t = (q: string, ...answers: Answer[]): PageTalk => ({ q, answers });

export const PAGE_TALKS: Record<PageId, PageTalk[]> = {
	lost: [
		t('Kamu tersesat atau sengaja ke sini?', ['Tersesat', 'pointDown', ['Tekan tombol ke beranda. Aku ikut di belakang.']], ['Sengaja', 'laugh', ['Penjelajah sejati. Tidak ada apa-apa di sini, tapi terima kasih sudah mampir.']]),
		t('Kira-kira halamannya ke mana?', ['Pindah alamat', 'inspect', ['Coba cari judulnya lewat tombol cari.']], ['Salah ketik', 'type', ['Satu huruf saja bisa bikin nyasar.']], ['Diculik', 'surprised', ['Jangan-jangan aku tersangkanya.']]),
		t('Mau main sebentar sebelum pulang?', ['Mau', 'juggle', ['Tekan aku lagi, kupilihkan permainannya.']], ['Pulang saja', 'wave', ['Hati-hati di jalan.']]),
	],
	join: [
		t('Mau buat akun apa?', ['Mahasiswa', 'trophy', ['Karyamu nanti bisa tampil di sini.']], ['Pembeli', 'bag', ['Riwayat belanjamu jadi tersimpan rapi.']], ['Lihat dulu', 'peek', ['Silakan, pintunya tidak dikunci.']]),
		t('Passwordnya mau yang seperti apa?', ['Panjang', 'clap', ['Bagus. Kalimat pendek juga boleh, asal unik.']], ['Gampang diingat', 'think', ['Jangan tanggal lahir, ya. Itu gampang ditebak.']]),
	],
	'student-auth': [
		t('Mau unggah karya atau lihat-lihat?', ['Unggah', 'trophy', ['Siapkan judul, deskripsi, dan gambarnya.']], ['Lihat-lihat', 'peek', ['Tidak perlu masuk kalau cuma lihat.']]),
		t('Passwordnya masih ingat?', ['Ingat', 'dab', ['Hebat. Jangan dikasih tahu ke aku.']], ['Lupa', 'think', ['Pakai tautan lupa password, ya.']]),
	],
	'work-tag': [
		t('Cari karya sejenis buat apa?', ['Inspirasi', 'think', ['Ambil idenya, buat versimu sendiri.']], ['Pembanding', 'inspect', ['Lihat apa yang belum ada, itu peluangmu.']], ['Iseng', 'dance', ['Iseng juga awal dari banyak karya.']]),
		t('Sudah ketemu yang menarik?', ['Sudah', 'clap', ['Buka dan coba demonya.']], ['Belum', 'march', ['Coba tag lain, masih banyak.']]),
	],
	'student-page': [
		t('Kamu kenal orangnya?', ['Kenal', 'hug', ['Bilang ke dia, Enco titip salam.']], ['Belum', 'hello', ['Karyanya bisa jadi bahan kenalan.']], ['Ini aku', 'surprised', ['Wah! Boleh minta tanda tangan?']]),
		t('Karya mana yang paling kamu suka?', ['Yang pertama', 'pointUp', ['Yang pertama selalu berkesan.']], ['Semuanya', 'heart', ['Jawaban paling aman, dan paling hangat.']]),
	],
	guide: [
		t('Kamu calon mahasiswa?', ['Iya', 'cheer', ['Selamat datang lebih awal!']], ['Orang tua', 'bow', ['Selamat datang, Bapak atau Ibu. Tanyakan apa saja.']], ['Penasaran saja', 'wave', ['Boleh. Siapa tahu berubah pikiran.']]),
		t('Apa yang paling bikin ragu?', ['Matematika', 'hug', ['Banyak yang mulai dari nol. Dicicil saja.']], ['Belum bisa ngoding', 'type', ['Di semester satu semua diajari dari awal.']], ['Biaya', 'book', ['Ada beberapa beasiswa. Lihat di halaman prodi.']]),
		t('Bayanganmu kuliah di sini?', ['Seru', 'joy', ['Betul, apalagi waktu kodenya jalan.']], ['Berat', 'lift', ['Berat, tapi ditanggung ramai-ramai.']]),
	],
	'lecturer-item': [
		t('Mau menghubungi beliau?', ['Mau bimbingan', 'book', ['Bawa pertanyaan yang jelas, satu sampai tiga saja.']], ['Mau tanya nilai', 'surprised', ['Pakai bahasa paling halus yang kamu punya.']], ['Cuma lihat', 'salute', ['Silakan. Kita hormat bersama.']]),
		t('Pesan ke dosen enaknya jam berapa?', ['Pagi', 'clap', ['Pilihan bagus. Jam kerja, tentu saja.']], ['Malam', 'yawn', ['Tahan dulu sampai besok pagi.']]),
	],
	'course-item': [
		t('Sudah ambil mata kuliah ini?', ['Sudah', 'trophy', ['Bagikan tips ke adik tingkatmu.']], ['Sedang', 'type', ['Semangat! Aku ikut duduk di belakang.']], ['Belum', 'book', ['Intip materinya dulu, biar tidak kaget.']]),
		t('Belajarnya enaknya bagaimana?', ['Baca', 'book', ['Coret-coret pinggirnya juga boleh.']], ['Praktik', 'pushup', ['Tangan yang mengetik, otak yang ingat.']]),
	],
	'lab-item': [
		t('Pernah praktikum di sini?', ['Pernah', 'type', ['Komputer nomor berapa favoritmu?']], ['Belum', 'inspect', ['Nanti waktu praktikum, sapa aku.']]),
		t('Yang paling sering ketinggalan di lab?', ['Flashdisk', 'box', ['Setiap semester pasti ada satu.']], ['Semangat', 'hug', ['Kuambilkan. Ini, pegang.']], ['Botol minum', 'drink', ['Sudah jadi koleksi penjaga lab.']]),
	],
	accreditation: [
		t('Butuh sertifikatnya?', ['Butuh', 'pointDown', ['Biasanya untuk daftar kerja atau beasiswa. Unduh di sini.']], ['Cuma lihat', 'proud', ['Lihat boleh, bangga juga boleh.']]),
		t('Menurutmu apa yang bikin kampus bagus?', ['Dosennya', 'bow', ['Setuju. Sabarnya luar biasa.']], ['Teman-temannya', 'hug', ['Teman begadang tidak ada gantinya.']], ['Kantinnya', 'iceCream', ['Jawaban paling jujur hari ini.']]),
	],
	portal: [
		t('Lagi cari sistem apa?', ['Akademik', 'book', ['Untuk nilai dan KRS, biasanya yang itu.']], ['Belajar daring', 'type', ['Cek tugasnya sebelum tengah malam.']], ['Lupa', 'puzzled', ['Baca keterangannya satu per satu, pasti ketemu.']]),
		t('Password portalmu sama semua?', ['Beda-beda', 'clap', ['Bagus! Aman.']], ['Sama', 'surprised', ['Ganti satu per satu, ya. Mulai dari email.']]),
	],
	service: [
		t('KKM-mu kapan?', ['Tahun ini', 'bag', ['Siapkan daftar bawaan dari sekarang.']], ['Masih lama', 'lounge', ['Nikmati dulu kasur di rumah.']], ['Sudah lewat', 'photo', ['Fotonya masih disimpan, kan?']]),
		t('Tugasmu di kelompok KKM?', ['Dokumentasi', 'photo', ['Yang paling jarang ada di foto.']], ['Masak', 'hot', ['Pahlawan kelompok.']], ['Ngobrol sama warga', 'talk', ['Kunci semua program kerja.']]),
	],
	scholarships: [
		t('Sudah ada beasiswa incaran?', ['Sudah', 'cheer', ['Cek tanggal tutupnya, lalu cicil berkasnya.']], ['Belum', 'inspect', ['Baca satu per satu, tandai yang syaratnya cocok.']]),
		t('Bagian tersulit daftar beasiswa?', ['Esai', 'type', ['Ceritakan satu hal nyata, jangan semuanya.']], ['Berkas', 'box', ['Satu map, satu daftar periksa.']], ['Wawancara', 'talk', ['Latihan di depan cermin, atau di depanku.']]),
		t('Kalau dapat, dipakai untuk apa?', ['Kuliah', 'book', ['Pas sekali.']], ['Laptop', 'type', ['Alat tempur, itu masuk akal.']], ['Orang tua', 'heart', ['Aku terharu.']]),
	],
	notices: [
		t('Pengumuman yang kamu tunggu sudah ada?', ['Sudah', 'cheer', ['Catat tanggalnya sekarang juga.']], ['Belum', 'meditate', ['Sabar. Cek lagi besok pagi.']]),
		t('Biasanya tahu pengumuman dari mana?', ['Grup kelas', 'phone', ['Tenggelam di antara stiker, ya?']], ['Halaman ini', 'heart', ['Pengunjung teladan.']], ['Mendadak', 'surprised', ['Seperti hidup pada umumnya.']]),
	],
	'dash-trash': [
		t('Cari yang terhapus?', ['Iya', 'inspect', ['Cari judulnya, lalu pulihkan.']], ['Bersih-bersih', 'box', ['Yang dihapus permanen tidak bisa kembali, ya.']]),
		t('Tipe yang suka menghapus atau menyimpan?', ['Menghapus', 'dab', ['Lega, ya.']], ['Menyimpan', 'hugKnees', ['Siapa tahu nanti perlu. Aku paham.']]),
	],
	'dash-campus': [
		t('Data apa yang diperbarui?', ['Dosen', 'bow', ['Cek ejaan gelarnya dua kali.']], ['Kurikulum', 'book', ['Pastikan SKS-nya sesuai.']], ['Pengumuman', 'announce', ['Judul yang jelas menyelamatkan banyak orang.']]),
		t('Datanya dari sumber resmi?', ['Resmi', 'clap', ['Mantap. Itu yang utama.']], ['Belum yakin', 'phone', ['Konfirmasi dulu ke prodi, ya.']]),
	],
	'dash-profile': [
		t('Lagi mengubah apa?', ['Sejarah', 'book', ['Tahun dan nama jangan sampai tertukar.']], ['Visi misi', 'proud', ['Sesuaikan dengan yang disahkan.']], ['Foto', 'photo', ['Pilih yang wajahnya kelihatan semua.']]),
		t('Sudah dilihat di HP hasilnya?', ['Sudah', 'clap', ['Kebanyakan pengunjung memang pakai HP.']], ['Belum', 'phone', ['Coba buka sebentar, biar yakin.']]),
	],
	'dash-join': [
		t('Pendaftarnya banyak?', ['Banyak', 'joy', ['Bagi tugas memeriksanya.']], ['Sedikit', 'announce', ['Sebarkan lagi pengumumannya.']]),
		t('Seleksinya berat?', ['Berat', 'hug', ['Pilih yang mau belajar, bukan yang sudah jago.']], ['Ringan', 'salute', ['Tetap adil untuk semuanya, ya.']]),
	],
	home: [
		t('Mau mulai dari mana?', ['Yang terbaru', 'pointDown', ['Gulir ke bawah, berita terbaru ada di sana.']], ['Yang seru', 'cheer', ['Galeri dan event paling ramai fotonya.']], ['Keliling dulu', 'march', ['Ayo, aku pemandunya.']]),
		t('Baru pertama ke sini?', ['Iya', 'hello', ['Selamat datang! Menunya ada di bilah atas atau bawah.']], ['Sudah sering', 'hug', ['Rumah sendiri, kalau begitu.']]),
		t('Kamu anak Informatika?', ['Iya', 'dab', ['Salam satu saudara!']], ['Bukan', 'wave', ['Tetap boleh main, kok.']], ['Calon', 'cheer', ['Semoga kita bertemu di kampus.']]),
		t('Foto yang melayang itu kusuka.', ['Aku juga', 'photo', ['Kunaiki satu, ah.']], ['Biasa saja', 'shrug', ['Tunggu sampai kamu ada di dalamnya.']]),
	],
	'news-item': [
		t('Beritanya sudah selesai dibaca?', ['Sudah', 'clap', ['Kasih komentar di bawah, yuk.']], ['Belum', 'book', ['Aku tunggu, tidak usah buru-buru.']]),
		t('Menurutmu tulisannya bagaimana?', ['Bagus', 'cheer', ['Penulisnya pasti senang kalau kamu bilang.']], ['Kepanjangan', 'stretch', ['Baca subjudulnya dulu, lalu pilih.']]),
		t('Mau kubacakan pakai gaya apa?', ['Pembawa berita', 'newspaper', ['Selamat pagi, pemirsa. Kabarnya ada di depan Anda.']], ['Robot', 'robot', ['Bip. Paragraf. Satu. Selesai.']]),
	],
	news: [
		t('Suka berita yang seperti apa?', ['Kegiatan', 'flag', ['Cari yang ada foto ramainya.']], ['Prestasi', 'trophy', ['Yang ada pialanya, kalau begitu.']], ['Apa saja', 'spin', ['Tutup mata, tunjuk satu.']]),
		t('Judul mana yang paling menarik?', ['Yang paling atas', 'pointUp', ['Itu yang paling baru.']], ['Belum lihat', 'peek', ['Ayo kita lihat berdua.']]),
		t('Mau jadi wartawan sehari?', ['Mau', 'photo', ['Catat, foto, tulis. Kamu diterima!']], ['Pembaca saja', 'newspaper', ['Wartawan butuh pembaca seperti kamu.']]),
	],
	'event-item': [
		t('Kamu datang ke acara ini?', ['Datang', 'cheer', ['Sampai ketemu di sana!']], ['Belum tahu', 'think', ['Catat tanggalnya dulu, putuskan nanti.']], ['Tidak bisa', 'sad', ['Nanti lihat fotonya di galeri, ya.']]),
		t('Datang awal atau tepat waktu?', ['Awal', 'march', ['Dapat kursi depan.']], ['Tepat waktu', 'hero', ['Presisi seperti jam server.']]),
		t('Butuh teman datang?', ['Iya', 'phone', ['Ajak satu orang, dia pasti mengajak lagi.']], ['Berani sendiri', 'proud', ['Di sana banyak teman baru.']]),
	],
	events: [
		t('Acara favoritmu yang seperti apa?', ['Lomba', 'trophy', ['Kudukung dari pinggir lapangan.']], ['Seminar', 'book', ['Bawa catatan, ilmunya banyak.']], ['Kumpul santai', 'drink', ['Yang penting ada camilan.']]),
		t('Lebih suka jadi peserta atau panitia?', ['Peserta', 'cheer', ['Tepuk tanganmu bikin panitia semangat.']], ['Panitia', 'salute', ['Hormat! Jangan lupa makan siang.']]),
		t('Bulan ini mau ikut berapa acara?', ['Satu', 'clap', ['Satu tapi serius, mantap.']], ['Semua', 'dizzy', ['Tenagamu dari mana?']]),
	],
	album: [
		t('Ada kamu di foto-foto ini?', ['Ada', 'selfie', ['Mana? Pasti yang paling manis.']], ['Tidak ada', 'hug', ['Acara berikutnya berdiri di depan, ya.']]),
		t('Foto terbaik menurutmu?', ['Yang ramai', 'cheer', ['Makin ramai makin hangat.']], ['Yang candid', 'laugh', ['Muka asli memang paling lucu.']]),
		t('Mau berpose denganku?', ['Mau', 'selfie', ['Satu, dua, tiga. Cekrek!']], ['Malu', 'shy', ['Aku juga sebenarnya.']]),
	],
	gallery: [
		t('Lihat album yang mana dulu?', ['Terbaru', 'pointUp', ['Ada di urutan paling depan.']], ['Yang lama', 'think', ['Kenangan lama selalu hangat.']]),
		t('Gaya fotomu yang mana?', ['Dua jari', 'photo', ['Klasik, tidak pernah salah.']], ['Lompat', 'cheer', ['Fotografernya harus cepat.']], ['Diam', 'statue', ['Berwibawa sekali.']]),
		t('Mau aku jadi fotografernya?', ['Boleh', 'photo', ['Senyum. Eh, tutup lensanya.']], ['Aku saja', 'proud', ['Kalau begitu aku modelnya.']]),
	],
	cart: [
		t('Keranjangnya sudah dicek?', ['Sudah', 'clap', ['Lanjut, isi alamatnya yang lengkap.']], ['Sebentar', 'inspect', ['Cek ukuran dan jumlahnya juga.']]),
		t('Beli karena butuh atau karena lucu?', ['Butuh', 'salute', ['Bijak sekali.']], ['Lucu', 'laugh', ['Itu juga alasan yang sah.']]),
		t('Mau kubantu bawa belanjaannya?', ['Mau', 'bag', ['Berat juga, ya.']], ['Bisa sendiri', 'lift', ['Kuat! Aku menyemangati.']]),
	],
	orders: [
		t('Menunggu paket?', ['Iya', 'box', ['Cek statusnya di sini, nanti ada nomor lacaknya.']], ['Cuma lihat', 'peek', ['Silakan, aku jaga gudangnya.']]),
		t('Tim langsung buka paket atau disayang dulu?', ['Langsung buka', 'surprised', ['Guntingnya hati-hati.']], ['Disayang dulu', 'hug', ['Kardusnya juga simpan buat aku.']]),
		t('Mau pesan lagi nanti?', ['Mau', 'cheer', ['Kusiapkan kardusnya.']], ['Lihat nanti', 'drink', ['Santai saja.']]),
	],
	product: [
		t('Cocok tidak menurutmu?', ['Cocok', 'dab', ['Pilih ukurannya, jangan sampai salah.']], ['Masih ragu', 'think', ['Lihat semua fotonya dulu.']], ['Kurang', 'shrug', ['Tidak apa-apa, ada yang lain.']]),
		t('Warna favoritmu apa?', ['Gelap', 'proud', ['Cocok dengan apa saja.']], ['Terang', 'spin', ['Kelihatan dari jauh, bagus.']]),
		t('Dipakai sendiri atau buat hadiah?', ['Sendiri', 'hero', ['Hadiah untuk diri sendiri itu penting.']], ['Hadiah', 'letter', ['Jangan lupa kartu ucapannya.']]),
	],
	store: [
		t('Cari apa hari ini?', ['Baju', 'proud', ['Cek ukurannya dulu, ya.']], ['Aksesori', 'inspect', ['Kecil-kecil tapi bikin senang.']], ['Lihat-lihat', 'peek', ['Gratis, sepuasnya.']]),
		t('Kalau aku jualan, cocoknya jual apa?', ['Es teh', 'drink', ['Es teh Enco, manisnya pas.']], ['Stiker', 'clap', ['Bergambar aku, tentu saja.']], ['Tawa', 'laugh', ['Itu gratis dari dulu.']]),
		t('Harga atau kualitas?', ['Harga', 'think', ['Mahasiswa sejati.']], ['Kualitas', 'inspect', ['Awet itu hemat juga.']]),
	],
	'work-item': [
		t('Karyanya menarik?', ['Menarik', 'clap', ['Bilang ke pembuatnya, dia pasti senang.']], ['Mau coba', 'type', ['Cari tombol demonya.']]),
		t('Kalau ini proyekmu, apa yang kamu tambah?', ['Fitur baru', 'think', ['Tulis idenya sebelum hilang.']], ['Tampilan', 'spin', ['Mata juga butuh dimanjakan.']], ['Sudah pas', 'salute', ['Kadang selesai lebih baik dari sempurna.']]),
		t('Tertarik bikin yang mirip?', ['Tertarik', 'hero', ['Mulai dari versi paling kecil.']], ['Lain kali', 'drink', ['Simpan dulu untuk inspirasi.']]),
	],
	works: [
		t('Punya karya sendiri?', ['Punya', 'trophy', ['Kirim ke sini, biar teman-teman lihat.']], ['Belum', 'lift', ['Mulai dari yang kecil. Kalkulator pun jadi.']], ['Lagi dibuat', 'type', ['Semangat! Jangan lupa disimpan.']]),
		t('Suka karya yang mana?', ['Web', 'type', ['Tinggal klik, langsung jalan.']], ['Aplikasi HP', 'phone', ['Bisa dibawa ke mana-mana.']], ['Gim', 'juggle', ['Main dulu, risetnya belakangan.']]),
		t('Kerja tim atau sendiri kalau bikin karya?', ['Tim', 'hug', ['Bagi tugas sejak awal.']], ['Sendiri', 'hero', ['Semua keputusan ada di tanganmu.']]),
	],
	'campus-item': [
		t('Informasinya ketemu?', ['Ketemu', 'cheer', ['Simpan halamannya biar gampang dicari lagi.']], ['Belum', 'phone', ['Tekan tombol chat, nanti kubantu carikan.']]),
		t('Kamu mahasiswa atau calon?', ['Mahasiswa', 'salute', ['Semangat kuliahnya!']], ['Calon', 'cheer', ['Baca syaratnya pelan-pelan, kamu pasti bisa.']]),
		t('Mau kujelaskan pakai bahasa santai?', ['Mau', 'talk', ['Tanya lewat tombol chat, aku jawab sesimpel mungkin.']], ['Sudah paham', 'dab', ['Cepat sekali.']]),
	],
	lecturers: [
		t('Lagi cari dosen siapa?', ['Pembimbing', 'book', ['Cocokkan bidang keahliannya dengan topikmu.']], ['Wali', 'salute', ['Sapa dengan sopan saat menghubungi.']], ['Lihat-lihat', 'peek', ['Orang-orang hebat semua.']]),
		t('Berani menghubungi dosen duluan?', ['Berani', 'hero', ['Salam, nama, keperluan, terima kasih.']], ['Deg-degan', 'hug', ['Tulis dulu di catatan, baru kirim.']]),
		t('Mata kuliah yang paling berkesan?', ['Pemrograman', 'type', ['Titik koma pertamamu masih ingat?']], ['Matematika', 'puzzled', ['Kamu luar biasa.']]),
	],
	curriculum: [
		t('Semester berapa sekarang?', ['Awal', 'march', ['Kuatkan dasarnya dulu.']], ['Tengah', 'juggle', ['Masa paling ramai tugas.']], ['Akhir', 'trophy', ['Garis akhirnya sudah kelihatan.']]),
		t('Ambil banyak SKS atau secukupnya?', ['Banyak', 'lift', ['Jangan lupa tidur.']], ['Secukupnya', 'meditate', ['Paham lebih penting dari penuh.']]),
		t('Suka teori atau praktikum?', ['Teori', 'book', ['Dasar yang kuat, bangunan yang tinggi.']], ['Praktikum', 'type', ['Galat pertama selalu berkesan.']]),
	],
	labs: [
		t('Sering ke lab?', ['Sering', 'type', ['Kursi favoritmu yang mana?']], ['Jarang', 'wave', ['Mampir, komputernya kangen.']]),
		t('Suara favorit di lab?', ['Ketikan', 'drums', ['Tak tik tuk. Merdu.']], ['Kipas komputer', 'sit', ['Penghantar tidur terbaik.']]),
		t('Kalau punya lab sendiri mau diisi apa?', ['Robot', 'robot', ['Aku daftar jadi yang pertama.']], ['Kasur', 'nap', ['Lab tidur. Aku mendukung.']], ['Server', 'lift', ['Siapkan pendinginnya.']]),
	],
	thesis: [
		t('Skripsinya sampai bab berapa?', ['Belum mulai', 'march', ['Satu kalimat hari ini sudah termasuk mulai.']], ['Bab tengah', 'type', ['Bagian terberat memang di situ.']], ['Hampir selesai', 'trophy', ['Aku siapkan pialanya!']]),
		t('Sudah dicadangkan berkasnya?', ['Sudah', 'clap', ['Kamu akan berterima kasih pada dirimu.']], ['Belum', 'surprised', ['Sekarang! Simpan di dua tempat.']]),
		t('Butuh jeda sebentar?', ['Butuh', 'stretch', ['Berdiri, regangkan badan, minum.']], ['Lanjut', 'hero', ['Semangat! Aku jaga dari sini.']]),
	],
	internship: [
		t('Mau PKL di mana?', ['Perusahaan', 'bag', ['Rapikan CV-mu dari sekarang.']], ['Instansi', 'letter', ['Suratnya disiapkan lebih awal.']], ['Belum tahu', 'think', ['Tanya kakak tingkat, mereka murah hati.']]),
		t('Siap wawancara?', ['Siap', 'salute', ['Tegak, senyum, cerita jujur.']], ['Latihan dulu', 'talk', ['Coba perkenalkan dirimu dalam 30 detik.']]),
		t('CV-mu berapa halaman?', ['Satu', 'clap', ['Pas, padat, enak dibaca.']], ['Lebih', 'inspect', ['Pilih yang paling cocok saja.']]),
	],
	calendar: [
		t('Lagi cari tanggal apa?', ['KRS', 'march', ['Pasang pengingat dua hari sebelumnya.']], ['Ujian', 'book', ['Cicil dari sekarang, sedikit saja.']], ['Libur', 'dance', ['Tanggal terindah di kalender.']]),
		t('Suka mencatat jadwal?', ['Suka', 'type', ['Otakmu jadi lega.']], ['Mengandalkan ingatan', 'puzzled', ['Berani sekali.']]),
		t('Tenggat itu enaknya...', ['Jauh', 'lounge', ['Jauh itu cepat jadi dekat.']], ['Dekat', 'surprised', ['Adrenalin, ya.']]),
	],
	campus: [
		t('Lagi cari info apa?', ['Dosen', 'pointUp', ['Pilih bagian dosen di atas.']], ['Kurikulum', 'book', ['Ada di bagian kurikulum.']], ['Lihat-lihat', 'march', ['Ikut, aku pemandunya.']]),
		t('Bagian kampus favoritmu?', ['Kantin', 'iceCream', ['Pusat segala diskusi.']], ['Perpustakaan', 'book', ['Sst. Tenang dan adem.']], ['Lab', 'type', ['Rumah kedua.']]),
		t('Kenapa pilih Informatika?', ['Suka komputer', 'robot', ['Kita cocok.']], ['Suka tantangan', 'kungfu', ['Bug adalah lawan latihmu.']], ['Terseret nasib', 'laugh', ['Nasib yang baik, percayalah.']]),
	],
	organization: [
		t('Kamu pengurus?', ['Iya', 'salute', ['Siap, Kak! Terima kasih kerja kerasnya.']], ['Bukan', 'wave', ['Tahun depan daftar, ya.']]),
		t('Cocoknya di divisi apa?', ['Yang banyak bicara', 'talk', ['Hubungan masyarakat menunggumu.']], ['Yang bikin karya', 'type', ['Media dan teknologi, kalau begitu.']], ['Yang mengurus orang', 'hug', ['Hati besar, itu bakat.']]),
		t('Rapat pagi atau malam?', ['Pagi', 'drink', ['Teh hangat wajib ada.']], ['Malam', 'yawn', ['Mulai tepat waktu, ya.']]),
	],
	profile: [
		t('Sudah tahu arti lambangnya?', ['Sudah', 'clap', ['Kamu hafal? Hebat.']], ['Belum', 'pointDown', ['Gulir ke bagian filosofi, ada penjelasannya.']]),
		t('Suka sejarah?', ['Suka', 'book', ['Baca sampai bawah, ceritanya bersambung.']], ['Kurang', 'peek', ['Lihat gambarnya saja juga boleh.']]),
		t('Satu kata untuk himpunan?', ['Keluarga', 'hug', ['Pas sekali.']], ['Seru', 'dance', ['Betul!']], ['Sibuk', 'laugh', ['Sibuk yang bikin rindu.']]),
	],
	communities: [
		t('Mau gabung komunitas apa?', ['Ngoding', 'type', ['Bawa laptop dan rasa ingin tahu.']], ['Desain', 'conduct', ['Matamu pasti tajam.']], ['Belum tahu', 'spin', ['Coba datang sekali, baru putuskan.']]),
		t('Belajar sendiri atau bareng?', ['Bareng', 'hug', ['Ada yang mengingatkan kalau malas.']], ['Sendiri', 'meditate', ['Fokus. Sesekali cerita ke kami.']]),
		t('Berani kenalan duluan?', ['Berani', 'hello', ['Halo! Aku Enco. Sudah kenal, kan?']], ['Pemalu', 'shy', ['Senyum dulu juga cukup.']]),
	],
	legal: [
		t('Dibaca sampai habis?', ['Sampai habis', 'clap', ['Jarang ada yang begitu. Hebat!']], ['Loncat-loncat', 'pointDown', ['Pakai daftar isinya, tinggal tekan.']]),
		t('Ada yang bikin bingung?', ['Ada', 'think', ['Tanya lewat chat, atau kirim email ke pengurus.']], ['Aman', 'dab', ['Sip. Datamu juga aman.']]),
	],
	social: [
		t('Sudah ikuti akunnya?', ['Sudah', 'hug', ['Terima kasih!']], ['Belum', 'pointUp', ['Cari tombol ikuti, sekali tekan saja.']]),
		t('Suka video panjang atau pendek?', ['Panjang', 'sit', ['Siapkan camilan.']], ['Pendek', 'spin', ['Satu lagi, lalu satu lagi, lalu malam.']]),
		t('Mau masuk video himpunan?', ['Mau', 'dance', ['Latihan jogetnya sekarang.']], ['Di balik kamera', 'photo', ['Tanpa kamu tidak ada videonya.']]),
	],
	auth: [
		t('Aku tutup mata, ya?', ['Iya', 'shy', ['Sudah. Aku tidak lihat apa-apa.']], ['Santai saja', 'statue', ['Aku menghadap tembok, deh.']]),
		t('Lupa sandi?', ['Lupa', 'think', ['Pakai tautan lupa sandi, nanti dikirimi email.']], ['Ingat', 'clap', ['Ingatanmu bagus.']]),
		t('Sandinya sama untuk semua akun?', ['Beda-beda', 'trophy', ['Pertahankan!']], ['Hmm, sama', 'surprised', ['Ganti pelan-pelan, mulai dari email.']]),
	],
	account: [
		t('Datamu sudah benar semua?', ['Sudah', 'salute', ['Rapi.']], ['Kucek dulu', 'inspect', ['Nomor dan emailnya jangan sampai salah.']]),
		t('Emailnya masih dipakai?', ['Masih', 'letter', ['Bagus, kabar penting dikirim ke sana.']], ['Sudah ganti', 'type', ['Perbarui di sini, ya.']]),
	],
	'student-dash': [
		t('Karyanya mau dikirim hari ini?', ['Iya', 'march', ['Cek judul dan sampulnya sekali lagi.']], ['Masih dipoles', 'type', ['Pelan-pelan, aku tunggu.']]),
		t('Sampul karyamu sudah ada?', ['Sudah', 'photo', ['Yang jelas dan tidak buram, kan?']], ['Belum', 'think', ['Tangkapan layar terbaiknya saja cukup.']]),
	],
	dash: [
		t('Mulai kerja dari mana?', ['Yang gampang', 'clap', ['Satu selesai, semangat naik.']], ['Yang berat', 'lift', ['Berani! Sisanya jadi ringan.']], ['Kopi dulu', 'drink', ['Prioritas yang benar.']]),
		t('Mau kuhibur sebentar?', ['Mau', 'chicken', ['Tarian ayam khusus pengurus.']], ['Nanti', 'salute', ['Siap, aku di pojok.']]),
		t('Sudah duduk berapa lama?', ['Baru sebentar', 'wave', ['Selamat bekerja.']], ['Lama', 'stretch', ['Berdiri dulu, putar bahu tiga kali.']]),
	],
	'dash-news': [
		t('Beritanya sudah siap terbit?', ['Siap', 'announce', ['Baca judulnya keras-keras sekali lagi.']], ['Belum', 'newspaper', ['Simpan sebagai draf, aman.']]),
		t('Susah cari judul?', ['Susah', 'think', ['Siapa, melakukan apa, di mana. Itu sudah cukup.']], ['Lancar', 'dab', ['Penulis berbakat.']]),
	],
	'dash-events': [
		t('Acaranya sudah lengkap?', ['Sudah', 'cheer', ['Bagikan tautannya!']], ['Belum', 'inspect', ['Tanggal, jam, tempat, kontak.']]),
		t('Panitianya cukup orang?', ['Cukup', 'salute', ['Bagi tugasnya rata, ya.']], ['Kurang', 'phone', ['Ajak adik tingkat, mereka semangat.']]),
	],
	'dash-gallery': [
		t('Fotonya sudah dipilih?', ['Sudah', 'photo', ['Yang buram dibuang, kan?']], ['Banyak sekali', 'dizzy', ['Ambil sepuluh terbaik dulu.']]),
		t('Album ini mau dinamai apa?', ['Nama acara', 'clap', ['Gampang dicari nanti.']], ['Bingung', 'think', ['Acara, lalu tahunnya. Beres.']]),
	],
	'dash-store': [
		t('Ada pesanan yang menunggu?', ['Ada', 'box', ['Yang paling lama dulu.']], ['Sudah beres', 'dance', ['Tokonya rapi, bosnya keren.']]),
		t('Foto produknya sudah terang?', ['Sudah', 'clap', ['Pembeli jadi yakin.']], ['Agak gelap', 'photo', ['Foto dekat jendela di pagi hari.']]),
	],
	'dash-org': [
		t('Nama-namanya sudah dicek?', ['Sudah', 'salute', ['Tidak ada yang mau namanya salah.']], ['Sekali lagi', 'inspect', ['Aku bantu melotot.']]),
		t('Sudah ganti periode?', ['Sudah', 'cheer', ['Selamat bertugas untuk yang baru!']], ['Belum', 'march', ['Buat periodenya dulu, baru orangnya.']]),
	],
	'dash-art': [
		t('Aku enaknya berdiri di mana?', ['Depan masjid', 'salute', ['Adem di sana.']], ['Depan toko', 'bag', ['Sekalian belanja.']], ['Di atap', 'surprised', ['Asal ada tangganya.']]),
		t('Suka suasana apa?', ['Pagi', 'stretch', ['Kabut tipisnya cantik.']], ['Senja', 'sit', ['Warna jingganya juara.']], ['Malam', 'yawn', ['Lampunya menyala satu-satu.']]),
	],
	'dash-works': [
		t('Karya ini lolos?', ['Lolos', 'trophy', ['Pembuatnya pasti lompat kegirangan.']], ['Perlu revisi', 'letter', ['Tulis catatannya yang ramah dan jelas.']]),
		t('Sudah coba demonya?', ['Sudah', 'clap', ['Peninjau teladan.']], ['Belum', 'type', ['Buka dulu, dua menit saja.']]),
	],
	'dash-feedback': [
		t('Masukannya banyak?', ['Banyak', 'dizzy', ['Kelompokkan yang mirip, lalu balas.']], ['Sedikit', 'drink', ['Tenang, tapi tetap dicek tiap hari.']]),
		t('Bug besar atau kecil dulu?', ['Besar', 'kungfu', ['Ciaat! Hadapi!']], ['Kecil', 'clap', ['Pemanasan yang bagus.']]),
	],
	'dash-users': [
		t('Lagi atur izin siapa?', ['Pengurus baru', 'hello', ['Beri seperlunya, tambah belakangan.']], ['Yang purna', 'salute', ['Ucapkan terima kasih, lalu nonaktifkan.']]),
		t('Akun lama masih ada?', ['Ada', 'inspect', ['Nonaktifkan yang tidak dipakai.']], ['Bersih', 'trophy', ['Pintu kita aman.']]),
	],
	'dash-settings': [
		t('Yakin mau ubah pengaturan?', ['Yakin', 'salute', ['Catat nilai lamanya dulu.']], ['Coba-coba', 'surprised', ['Satu per satu, ya. Jangan sekaligus.']]),
		t('Sudah lihat hasilnya di HP juga?', ['Sudah', 'phone', ['Teliti sekali.']], ['Belum', 'peek', ['Kebanyakan pengunjung dari HP, lho.']]),
	],
	other: [
		t('Kamu tersesat?', ['Iya', 'phone', ['Tekan logonya untuk pulang, atau tanya lewat chat.']], ['Tidak', 'march', ['Penjelajah sejati.']]),
		t('Halaman ini tenang, ya.', ['Iya', 'meditate', ['Tarik napas. Buang. Enak.']], ['Sepi', 'dance', ['Kuramaikan!']]),
		t('Aku boleh ikut kamu keliling?', ['Boleh', 'cheer', ['Asyik! Aku tidak berat, kok.']], ['Diam di sini', 'salute', ['Siap, jaga pos.']]),
	],
};

/* ---------- Kata-kata permainan ---------- */

export const SAY = {
	right: ['Benar!', 'Tepat sekali!', 'Pintar!', 'Betul, kok tahu?', 'Nilai seratus!', 'Kamu belajar, ya?', 'Mantap!'],
	wrong: ['Hampir!', 'Belum tepat.', 'Kena jebakan!', 'Sedikit lagi.', 'Tidak apa-apa, sekarang tahu.', 'Salah, tapi gayanya keren.'],
	win: ['Kamu menang!', 'Aku kalah, hebat!', 'Juara!', 'Aku minta tanding ulang.'],
	lose: ['Aku menang!', 'Hehe, giliranku.', 'Coba lagi, yuk.', 'Tenang, itu cuma latihan.'],
	draw: ['Seri! Kita kompak.', 'Sama! Kamu baca pikiranku?', 'Imbang.'],
	first: ['Halo, kita baru kenal. Aku Enco!', 'Salam kenal! Tekan aku kapan saja.'],
	back: ['Kamu lagi! Aku ingat.', 'Teman lama datang.', 'Kangen, tidak?', 'Kita ketemu lagi.'],
};

/** Ucapan di pencapaian: banyaknya sentuhan sejak pertama kenal. */
export const MILESTONES: [taps: number, text: string, move: EncoMoveId][] = [
	[10, 'Sudah 10 kali kamu menyapaku. Kita teman, ya.', 'hug'],
	[25, '25 sapaan! Kamu resmi teman dekat.', 'cheer'],
	[50, '50 sapaan. Aku hafal jarimu.', 'dance'],
	[100, 'Seratus sapaan! Ini piala untukmu.', 'trophy'],
	[250, '250 sapaan. Kamu sahabat himpunan.', 'hero'],
	[500, '500 sapaan. Aku terharu.', 'hug'],
	[1000, 'Seribu sapaan. Kamu legenda.', 'trophy'],
];
