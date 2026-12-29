/**
 * Bahan kata mesin adegan Enco: jenis halaman, kalimat dari isi halaman, hari penting, jam, dan tanggapan atas perbuatan
 * pengunjung. `{x}` diganti dengan yang terbaca di halaman. Kalimatnya hanya menyebut yang pasti benar.
 */
import type { EncoMoveId } from '@shared/enco-moves';
import type { UiConfig } from '@shared/ui-config';

type Topic = keyof UiConfig['mascot']['messages'];

/** Nama tiap jenis halaman; dialog khususnya ada di play-lines.ts dan wajib ada untuk semuanya. */
export type PageId =
	| 'student-dash' | 'dash-news' | 'dash-events' | 'dash-gallery' | 'dash-store' | 'dash-org' | 'dash-art'
	| 'dash-works' | 'dash-feedback' | 'dash-users' | 'dash-settings' | 'dash' | 'news-item' | 'news'
	| 'event-item' | 'events' | 'album' | 'gallery' | 'cart' | 'orders' | 'product'
	| 'store' | 'work-item' | 'works' | 'campus-item' | 'lecturers' | 'curriculum' | 'labs'
	| 'thesis' | 'internship' | 'calendar' | 'campus' | 'organization' | 'profile' | 'communities'
	| 'social' | 'auth' | 'account' | 'home' | 'other';

export interface PageKind {
	id: PageId;
	path: RegExp;
	search?: RegExp;
	topic: Topic;
	dashboard?: boolean;
	/** Kegiatan yang cocok dengan halaman ini */
	acts: EncoMoveId[];
	lines: string[];
}

/** Diperiksa dari atas; yang pertama cocok dipakai. Baris terakhir untuk halaman lainnya. */
export const PAGE_KINDS: PageKind[] = [
	// Dashboard
	{ id: 'student-dash', path: /\/ruang-mahasiswa\/dashboard/, topic: 'works', acts: ['type', 'photo', 'think', 'trophy', 'lift'], lines: ['Karyamu sudah siap dikirim?', 'Sampul yang jelas bikin orang mau klik.', 'Ceritakan masalah yang diselesaikan karyamu.', 'Kasih tautan demonya juga, ya.', 'Kerjaan tim? Sebut semua anggotanya.'] },
	{ id: 'dash-news', path: /\/dashboard\/berita/, topic: 'dashboard', dashboard: true, acts: ['newspaper', 'type', 'announce', 'think'], lines: ['Judul yang jelas lebih baik dari judul heboh.', 'Sampulnya sudah pas?', 'Baca ulang sekali sebelum terbit.', 'Paragraf pendek lebih enak dibaca di HP.'] },
	{ id: 'dash-events', path: /\/dashboard\/events?/, topic: 'dashboard', dashboard: true, acts: ['flag', 'march', 'announce', 'type'], lines: ['Tanggal dan jamnya sudah benar?', 'Tempatnya jangan lupa ditulis.', 'Acara baru, semangat baru.', 'Fotonya diunggah setelah acara, ya.'] },
	{ id: 'dash-gallery', path: /\/dashboard\/(library|galeri)/, topic: 'dashboard', dashboard: true, acts: ['photo', 'selfie', 'inspect'], lines: ['Pilih foto yang tidak buram.', 'Foto ramai-ramai selalu menang.', 'Kasih judul album yang gampang dicari.'] },
	{ id: 'dash-store', path: /\/dashboard\/toko/, topic: 'dashboard', dashboard: true, acts: ['box', 'bag', 'type', 'inspect'], lines: ['Stoknya sudah dicek?', 'Pesanan lama didahulukan, ya.', 'Pembeli senang kalau cepat dibalas.', 'Foto produk yang terang lebih laku.'] },
	{ id: 'dash-org', path: /\/dashboard\/(kelembagaan|organisasi)/, topic: 'dashboard', dashboard: true, acts: ['salute', 'march', 'proud', 'type'], lines: ['Periode baru? Buat periodenya dulu.', 'Ejaan nama orang dicek dua kali.', 'Foto menyusul juga tidak apa-apa.'] },
	{ id: 'dash-art', path: /\/dashboard\/ilustrasi/, topic: 'dashboard', dashboard: true, acts: ['photo', 'spin', 'proud', 'conduct'], lines: ['Aku ada di gambar mana saja, ya?', 'Coba ganti suasananya ke sore.', 'Kampusnya jadi rapi.'] },
	{ id: 'dash-works', path: /\/dashboard\/karya/, topic: 'dashboard', dashboard: true, acts: ['inspect', 'clap', 'trophy', 'think'], lines: ['Catatan revisi yang jelas sangat membantu.', 'Lihat demonya dulu sebelum menyetujui.', 'Karya teman-teman makin banyak.'] },
	{ id: 'dash-feedback', path: /\/dashboard\/(feedback|bug)/, topic: 'dashboard', dashboard: true, acts: ['letter', 'think', 'phone', 'drink'], lines: ['Masukan itu hadiah.', 'Balas dengan ramah, ya.', 'Bug kecil dulu, biar semangat.'] },
	{ id: 'dash-users', path: /\/dashboard\/(users?|roles?|permissions?|admin)/, topic: 'dashboard', dashboard: true, acts: ['inspect', 'salute', 'statue'], lines: ['Beri izin seperlunya saja.', 'Akun yang tidak dipakai sebaiknya dinonaktifkan.', 'Aku jaga pintunya.'] },
	{ id: 'dash-settings', path: /\/dashboard\/settings/, topic: 'dashboard', dashboard: true, acts: ['think', 'inspect', 'robot'], lines: ['Simpan dulu sebelum pindah halaman.', 'Ubah satu, lalu lihat hasilnya.', 'Banyak sekali tombolnya.'] },
	{ id: 'dash', path: /\/dashboard/, topic: 'dashboard', dashboard: true, acts: ['type', 'drink', 'stretch', 'lift', 'meditate'], lines: ['Mulai dari yang paling gampang.', 'Sudah minum air?', 'Punggung ditegakkan dulu.', 'Kerja sedikit tiap hari, tidak menumpuk.', 'Aku temani dari pojok sini.', 'Istirahatkan matamu sebentar.'] },
	// Berita
	{ id: 'news-item', path: /\/(berita|artikel)\/[^/]+/, topic: 'news', acts: ['newspaper', 'book', 'think', 'drink'], lines: ['Bacanya pelan-pelan saja.', 'Kalau suka, bagikan ke temanmu.', 'Kolom komentarnya ada di bawah.', 'Aku baca dari sini, ya.', 'Ada bagian yang menarik?'] },
	{ id: 'news', path: /\/(berita|artikel)/, topic: 'news', acts: ['newspaper', 'announce', 'inspect', 'letter'], lines: ['Mau yang mana dulu?', 'Yang paling atas paling baru.', 'Korannya masih hangat.', 'Cari judulnya lewat tombol cari juga bisa.'] },
	// Event
	{ id: 'event-item', path: /\/events\/[^/]+\/[^/]+/, topic: 'events', acts: ['flag', 'march', 'photo', 'cheer'], lines: ['Catat tanggalnya.', 'Ajak teman sekelasmu.', 'Datang lebih awal dapat tempat duduk enak.', 'Kamu ikut acara ini?'] },
	{ id: 'events', path: /\/events/, topic: 'events', acts: ['flag', 'march', 'trophy', 'conduct', 'drums'], lines: ['Pilih bulannya di atas.', 'Tiap acara ada ceritanya.', 'Aku mau ikut semuanya.', 'Panitianya hebat-hebat.'] },
	// Galeri
	{ id: 'album', path: /\/(library|galeri)\/[^/]+/, topic: 'gallery', acts: ['photo', 'selfie', 'clap', 'inspect'], lines: ['Ada kamu di foto ini?', 'Tekan fotonya untuk memperbesar.', 'Yang di belakang kelihatan juga.', 'Simpan kenangannya.'] },
	{ id: 'gallery', path: /\/(library|galeri)/, topic: 'gallery', acts: ['photo', 'selfie', 'peek', 'ripple'], lines: ['Albumnya banyak sekali.', 'Satu foto, seribu cerita.', 'Gaya bebas, satu dua tiga!', 'Aku belum pernah masuk foto bersama.'] },
	// Toko
	{ id: 'cart', path: /\/(keranjang|cart|checkout)/i, topic: 'store', acts: ['bag', 'box', 'think'], lines: ['Cek lagi ukuran dan jumlahnya.', 'Alamatnya sudah benar?', 'Kubantu angkat keranjangnya.'] },
	{ id: 'orders', path: /\/orders|\/pesanan/i, topic: 'store', acts: ['box', 'letter', 'march'], lines: ['Pesananmu bisa dilacak di sini.', 'Tanya penjual lewat chat kalau bingung.', 'Kardusnya sudah kupegang.'] },
	{ id: 'product', path: /\/(toko|encoderstore)\/[^/]+/i, topic: 'store', acts: ['inspect', 'bag', 'proud', 'spin'], lines: ['Geser fotonya, ada beberapa.', 'Pilih ukurannya dulu.', 'Cocok buat kamu, kayaknya.', 'Masukkan favorit dulu juga boleh.'] },
	{ id: 'store', path: /\/(toko|encoderstore)/i, topic: 'store', acts: ['bag', 'box', 'hula', 'announce'], lines: ['Cari apa hari ini?', 'Lihat-lihat dulu gratis.', 'Merchandise himpunan ada di sini.', 'Bajuku tidak dijual, ya.'] },
	// Karya mahasiswa
	{ id: 'work-item', path: /\/ruang-mahasiswa\/karya\/[^/]+|\/karya\/[^/]+/, topic: 'works', acts: ['inspect', 'clap', 'trophy', 'type'], lines: ['Coba demonya kalau ada.', 'Pembuatnya mahasiswa sini juga.', 'Kira-kira berapa malam ngerjainnya?', 'Kodenya bisa dipelajari.'] },
	{ id: 'works', path: /\/(ruang-mahasiswa|karya|mahasiswa)/, topic: 'works', acts: ['type', 'trophy', 'lift', 'guitar', 'clap'], lines: ['Karyamu bisa tampil di sini juga.', 'Saring sesuai jenisnya.', 'Ide bagus sering mulai dari iseng.', 'Aku mau bikin robot kembaranku.'] },
	// Prodi
	{ id: 'campus-item', path: /\/prodi\/[^/]+/, topic: 'campus', acts: ['book', 'pointUp', 'wave', 'think'], lines: ['Calon mahasiswa, ya? Selamat datang!', 'Baca syaratnya pelan-pelan.', 'Tidak harus jago ngoding dulu.', 'Bingung? Tanya aku saja.', 'Semoga jadi adik tingkat kami.'] },
	{ id: 'lecturers', path: /\/prodi/, search: /tab=dosen/, topic: 'campus', acts: ['salute', 'book', 'proud'], lines: ['Beliau-beliau yang membimbing kami.', 'Hormat dulu, Bapak Ibu dosen.', 'Cari dosen pembimbing? Lihat bidangnya.'] },
	{ id: 'curriculum', path: /\/prodi/, search: /tab=kurikulum/, topic: 'campus', acts: ['book', 'type', 'puzzled', 'lift'], lines: ['Semester ini ambil berapa SKS?', 'Mata kuliah prasyarat jangan dilewat.', 'Pelan-pelan, semua ada waktunya.'] },
	{ id: 'labs', path: /\/prodi/, search: /tab=lab/, topic: 'campus', acts: ['robot', 'type', 'inspect'], lines: ['Lab tempat favoritku.', 'Jangan lupa matikan komputernya.', 'Bip. Lab siap dipakai.'] },
	{ id: 'thesis', path: /\/prodi/, search: /tab=skripsi/, topic: 'campus', acts: ['type', 'meditate', 'lift', 'drink'], lines: ['Skripsi yang baik adalah yang selesai.', 'Satu paragraf hari ini juga kemajuan.', 'Simpan cadangannya di dua tempat.', 'Tarik napas. Kamu bisa.'] },
	{ id: 'internship', path: /\/prodi/, search: /tab=pkl/, topic: 'campus', acts: ['bag', 'salute', 'phone'], lines: ['Siapkan berkasnya dari sekarang.', 'Tempat PKL yang pas bikin betah.', 'Perkenalkan diri dengan percaya diri.'] },
	{ id: 'calendar', path: /\/prodi/, search: /tab=kalender/, topic: 'campus', acts: ['pointUp', 'think', 'march'], lines: ['Liburnya masih berapa lama?', 'Catat tanggal pentingnya.', 'KRS jangan sampai telat.'] },
	{ id: 'campus', path: /\/prodi/, topic: 'campus', acts: ['book', 'drink', 'proud', 'meditate'], lines: ['Teknik Informatika, rumah kita.', 'Malang dingin, enaknya minum teh.', 'Pilih bagiannya di atas.'] },
	// Himpunan
	{ id: 'organization', path: /\/kelembagaan/, topic: 'organization', acts: ['march', 'salute', 'flag', 'hero'], lines: ['Tekan ruangannya untuk masuk.', 'Tiap divisi punya tugasnya sendiri.', 'Kamu cocok di divisi mana?', 'Coba ganti bentuk tampilannya.'] },
	{ id: 'profile', path: /\/profil/, topic: 'organization', acts: ['salute', 'proud', 'flag', 'statue'], lines: ['Lambangnya bisa diputar, lho.', 'Sejarah kita dimulai tahun 2013.', 'Tekan mataharinya, langitnya berubah.'] },
	{ id: 'communities', path: /\/(communities|komunitas)/, topic: 'organization', acts: ['hug', 'ripple', 'hello', 'guitar'], lines: ['Tiap komunitas punya halaman sendiri.', 'Belajar bareng lebih seru.', 'Cari yang sesuai minatmu.'] },
	{ id: 'social', path: /\/(youtube|instagram)/, topic: 'general', acts: ['photo', 'dance', 'selfie', 'guitar'], lines: ['Jangan lupa ikuti akunnya.', 'Ada kabar kegiatan kita di sini.', 'Satu video lagi, lalu belajar.'] },
	// Akun
	{ id: 'auth', path: /\/(login|register|daftar|forgot|verif)/, topic: 'general', acts: ['salute', 'statue', 'wave'], lines: ['Tenang, aku tidak mengintip.', 'Password jangan diberikan ke siapa pun.', 'Lupa password? Ada tautannya.'] },
	{ id: 'account', path: /\/akun|\/account/, topic: 'general', acts: ['salute', 'inspect'], lines: ['Datamu aman di sini.', 'Cek email kalau menunggu kode.'] },
	// Beranda
	{ id: 'home', path: /^\/?$/, topic: 'general', acts: ['hello', 'wave', 'dance', 'cheer', 'guitar', 'hero'], lines: ['Gulir ke bawah, banyak isinya.', 'Mulai dari mana, nih?', 'Tombol cari ada di atas.', 'Selamat datang di rumah Informatika.', 'Aku tinggal di sini.', 'Mau kutemani keliling?'] },
	{ id: 'other', path: /./, topic: 'general', acts: ['wave', 'dance', 'yoga', 'ripple', 'juggle'], lines: ['Halaman ini baru kulihat juga.', 'Aku ikut, ya.', 'Santai saja, tidak usah buru-buru.', 'Kalau tersesat, tekan logonya.'] },
];

export const TEMPLATES = {
	heading: ['"{x}", menarik juga.', 'Aku suka bagian "{x}".', 'Lagi lihat "{x}", ya?', 'Coba baca "{x}".', '"{x}"? Aku penasaran.', 'Bagian "{x}" ini penting.', 'Kutunggu di "{x}".', 'Sudah sampai "{x}".'],
	photo: ['Fotonya bagus: {x}.', 'Ini {x}, kan?', 'Aku mau punya foto seperti {x}.', 'Lihat, {x}!'],
	price: ['{x}. Nabung dulu, yuk.', 'Cuma {x}? Lumayan.', '{x}, masuk daftar keinginanku.', 'Kuhitung dulu: {x}.'],
	date: ['{x}, catat di kalender.', 'Tanggalnya {x}.', '{x}, hari apa, ya?'],
	cards: ['Di sini ada {x} pilihan. Yang mana?', '{x} sekaligus? Aku pusing memilih.', 'Kuhitung, ada {x}.'],
	long: ['Halamannya panjang, siapkan jempol.', 'Masih jauh ke bawah, lho.', 'Tombol panah di kiri untuk kembali ke atas.'],
	video: ['Ada videonya, tonton saja.', 'Siapkan camilan.'],
	quiet: ['Tenang sekali di sini.', 'Bagian ini lapang, enak buat olahraga.'],
};

export const HOURS: [from: number, to: number, lines: string[]][] = [
	[0, 4, ['Belum tidur? Aku juga.', 'Deadline, ya? Semangat.', 'Kodenya dilanjut besok juga boleh.']],
	[4, 6, ['Sudah Subuh, selamat pagi.', 'Pagi sekali! Hebat.']],
	[6, 10, ['Sudah sarapan?', 'Udaranya masih segar.', 'Kelas jam pertama, ya?']],
	[10, 13, ['Sebentar lagi waktunya makan siang.', 'Panasnya pas buat jemur bulu.']],
	[13, 15, ['Jam segini memang rawan mengantuk.', 'Regangkan badan dulu, yuk.']],
	[15, 18, ['Sorenya cantik.', 'Kelas terakhir hari ini?']],
	[18, 21, ['Sudah makan malam?', 'Waktunya nugas santai.']],
	[21, 24, ['Jangan begadang, ya.', 'Bintangnya mulai kelihatan.']],
];

/** Tanggapan atas perbuatan pengunjung. Nama kuncinya dikirim dari page-events.ts. */
export const REACTIONS = {
	like: { moves: ['hug', 'clap', 'cheer', 'dab'], lines: ['Aku juga suka!', 'Pilihan bagus.', 'Hatinya kuterima.'] },
	share: { moves: ['announce', 'letter', 'salute'], lines: ['Sebarkan!', 'Temanmu pasti senang.', 'Terima kasih sudah berbagi.'] },
	tab: { moves: ['spin', 'peek', 'pointUp'], lines: ['Pindah bagian.', 'Yang ini juga bagus.'] },
	filter: { moves: ['inspect', 'think', 'pointDown'], lines: ['Kusaring dulu.', 'Nah, lebih rapi.'] },
	zoom: { moves: ['inspect', 'peek', 'photo'], lines: ['Lebih dekat, lebih jelas.', 'Detailnya kelihatan.'] },
	play: { moves: ['dance', 'sit', 'drums', 'guitar'], lines: ['Asyik, nonton bareng.', 'Aku duduk di sini, ya.'] },
	pause: { moves: ['statue', 'puzzled'], lines: ['Kok berhenti?', 'Jeda dulu.'] },
	print: { moves: ['newspaper', 'letter'], lines: ['Hemat kertas, ya.', 'Kucetak sekarang.'] },
	select: { moves: ['pointDown', 'think', 'book'], lines: ['Bagian itu memang penting.', 'Mau disalin?'] },
	paste: { moves: ['clap', 'type'], lines: ['Tertempel.', 'Rapi!'] },
	rotate: { moves: ['dizzy', 'flip', 'spin'], lines: ['Wah, layarnya miring!', 'Duniaku berputar.'] },
	fast: { moves: ['dizzy', 'surprised', 'hula'], lines: ['Pelan-pelan, aku pusing.', 'Cepat sekali!', 'Cari sesuatu? Coba tombol cari.'] },
	top: { moves: ['hero', 'stretch', 'wave'], lines: ['Kembali ke puncak.', 'Dari awal lagi, ya?'] },
	halfway: { moves: ['clap', 'cheer', 'march'], lines: ['Sudah separuh jalan.', 'Setengah lagi!'] },
	open: { moves: ['peek', 'surprised', 'inspect'], lines: ['Oh, ada isinya.', 'Ternyata bisa dibuka.'] },
	dialog: { moves: ['peek', 'salute'], lines: [] },
	upload: { moves: ['box', 'lift', 'letter'], lines: ['Berkasnya kuangkat.', 'Kuterima!', 'Lumayan berat, ini.'] },
	drop: { moves: ['hug', 'surprised'], lines: ['Lepaskan di sini, kutangkap!'] },
	check: { moves: ['salute', 'clap', 'dab'], lines: ['Tercentang.', 'Satu lagi beres.'] },
	submit: { moves: ['letter', 'march', 'hero'], lines: ['Kukirim, ya.', 'Meluncur!', 'Semoga lancar.'] },
	outside: { moves: ['wave', 'swim'], lines: ['Hati-hati di luar sana.', 'Nanti kembali lagi, ya.'] },
	rage: { moves: ['puzzled', 'drink', 'meditate'], lines: ['Sabar, mungkin masih memuat.', 'Tombolnya bandel, ya?', 'Tarik napas dulu.'] },
	linger: { moves: ['stretch', 'drink', 'yoga', 'lift'], lines: ['Sudah lama di sini. Regangkan badan, yuk.', 'Matamu butuh istirahat sebentar.', 'Minum dulu.'] },
	wander: { moves: ['puzzled', 'phone', 'wave'], lines: ['Mencari sesuatu? Tanya aku saja.', 'Bolak-balik terus, bisa kubantu?'] },
	again: { moves: ['hello', 'cheer', 'hug'], lines: ['Kamu datang lagi!', 'Senang ketemu lagi.', 'Sudah kutunggu.'] },
	regular: { moves: ['trophy', 'hero', 'dance'], lines: ['Pengunjung setia nih!', 'Kamu sudah sering ke sini. Terima kasih!'] },
	streak: { moves: ['trophy', 'cheer', 'lift'], lines: ['Hari ini datang lagi, konsisten!'] },
	slow: { moves: ['meditate', 'newspaper', 'nap'], lines: ['Internetnya pelan, kita tunggu.', 'Sambil menunggu, aku baca dulu.'] },
	battery: { moves: ['nap', 'yawn'], lines: ['Bateraimu tinggal sedikit.', 'Cas dulu, yuk.'] },
	fullscreen: { moves: ['spin', 'ripple'], lines: ['Luas sekali!', 'Panggungnya jadi besar.'] },
	resize: { moves: ['mime', 'surprised'], lines: ['Eh, dindingnya bergerak!'] },
	bookmark: { moves: ['salute', 'book', 'clap'], lines: ['Disimpan, nanti dibaca lagi.', 'Aman, sudah kutandai.'] },
	comment: { moves: ['type', 'talk', 'clap'], lines: ['Tulis yang baik-baik, ya.', 'Pendapatmu penting.'] },
	follow: { moves: ['cheer', 'hug', 'hero'], lines: ['Terima kasih sudah mengikuti!'] },
	download: { moves: ['box', 'swim', 'lift'], lines: ['Berkasnya turun.', 'Kutangkap dari bawah.'] },
} satisfies Record<string, { moves: EncoMoveId[]; lines: string[] }>;
export type ReactionName = keyof typeof REACTIONS;
