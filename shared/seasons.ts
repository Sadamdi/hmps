/**
 * Tema musiman: hari besar, tanggalnya, dan isi tiap temanya. Dipakai halaman publik, dashboard, dan pembuka situs di server.
 * Gambarnya ada di client/public/assets/musim. Bila sebuah gambar diganti, naikkan nomor foldernya karena berkasnya disimpan lama oleh browser.
 *
 * Semua tanggal terisi sendiri sampai tahun 2100. Yang mengikuti bulan ada di season-dates.ts (dibuat .agents/tools/kalender/hitung.mjs),
 * yang mengikuti kampus dihitung di campusDates(). Pengurus tetap bisa mengganti tanggalnya dari dashboard.
 */
import { DATES, DATES_FROM } from './season-dates';

export const SEASON_ASSETS = '/assets/musim/1';

export const HATS = ['santa', 'pesta', 'caping', 'pantai', 'toga', 'blangkon', 'pecihijau', 'peci', 'ikat', 'melati', 'bunga', 'merahemas', 'helm', 'daun', 'bandana', 'telinga', 'headphone'] as const;
export type Hat = (typeof HATS)[number];

/** Butiran yang melayang di langit ilustrasi */
export type SeasonBits = 'confetti' | 'snow' | 'petal' | 'jasmine' | 'spark' | 'star' | 'code' | 'leaf' | 'heart' | 'balloon' | 'ketupat' | 'note' | 'flag' | 'paper';
type Moon = 'imlek' | 'nyepi' | 'waisak' | 'isra' | 'ramadan' | 'lebaran' | 'adha' | 'muharram' | 'maulid' | 'moonfest' | 'easter' | 'galungan';

interface SeasonDef {
	label: string;
	/** Nama gambar hiasannya; kosong = tanpa hiasan */
	scene: string;
	/** Jumlah susunan hiasan yang berselang-seling */
	looks: 1 | 2;
	hat: Hat | '';
	bits: SeasonBits | '';
	/** Kembang api saat sore dan malam */
	fireworks?: true;
	/** Hari khidmat: tidak ada permainan, letupan, atau joget */
	calm?: true;
	/** Kalimat pendek di pembuka situs; {tahun} = tahun hari besarnya */
	greet: string;
	/** Yang diucapkan Enco */
	lines: string[];
	when:
		| { from: string; to: string; /** Hari puncaknya, bila rentangnya lebih dari sehari */ peak?: string }
		| { moon: Moon; before?: number; after?: number }
		/** Hari ke-n dalam setahun */
		| { nth: number }
		/** Mengikuti kalender akademik UIN Malang */
		| { campus: 'pbak' | 'uas' | 'wisuda' };
}

const day = (date: string, to = date, peak = '') => ({ from: date, to, peak });

const DEFS = {
	/* ---------- Musim panjang ---------- */
	tahunbaru: { label: 'Tahun Baru', scene: 'tahunbaru', looks: 2, hat: 'pesta', bits: 'confetti', fireworks: true, greet: 'Selamat Tahun Baru {tahun}', lines: ['Selamat Tahun Baru {tahun}!', 'Tahun baru, commit baru.', 'Resolusiku: tidur lebih awal.', 'Terima kasih sudah menemani setahun ini.', 'Targetmu tahun ini apa?'], when: day('12-28', '01-03', '01-01') },
	imlek: { label: 'Imlek', scene: 'imlek', looks: 2, hat: 'merahemas', bits: 'petal', fireworks: true, greet: 'Selamat Tahun Baru Imlek', lines: ['Selamat Tahun Baru Imlek!', 'Barongsainya lucu, ya.', 'Semoga lancar rezekinya.', 'Lampionnya kupasang sendiri.'], when: { moon: 'imlek', before: 5, after: 3 } },
	ramadan: { label: 'Ramadan', scene: 'ramadan', looks: 2, hat: 'peci', bits: 'star', calm: true, greet: 'Selamat menunaikan ibadah puasa', lines: ['Selamat menunaikan ibadah puasa.', 'Sudah sahur tadi?', 'Buka puasa nanti pakai apa?', 'Lentera malam ini cantik.', 'Pelan-pelan saja, simpan tenaganya.'], when: { moon: 'ramadan' } },
	lebaran: { label: 'Idulfitri', scene: 'lebaran', looks: 2, hat: 'pecihijau', bits: 'ketupat', fireworks: true, greet: 'Selamat Idulfitri', lines: ['Selamat Idulfitri! Mohon maaf lahir dan batin.', 'Hati-hati di jalan kalau mudik.', 'Ketupatnya masih ada?', 'Salam buat keluarga di rumah.', 'Nastarnya jangan dihabiskan sendiri.'], when: { moon: 'lebaran', before: 1, after: 8 } },
	adha: { label: 'Iduladha', scene: 'adha', looks: 2, hat: 'peci', bits: 'star', calm: true, greet: 'Selamat Iduladha', lines: ['Selamat Iduladha.', 'Semoga kurbannya diterima.', 'Besek lebih ramah daripada plastik.', 'Berbagi dengan tetangga dulu, ya.'], when: { moon: 'adha', before: 2, after: 3 } },
	merdeka: { label: 'Hari Kemerdekaan', scene: 'merdeka', looks: 2, hat: 'ikat', bits: 'flag', fireworks: true, greet: 'Dirgahayu Republik Indonesia', lines: ['Merdeka!', 'Dirgahayu Indonesia!', 'Ayo lomba makan kerupuk.', 'Panjat pinangnya licin sekali.', 'Benderanya sudah dipasang?'], when: day('08-10', '08-20', '08-17') },
	natal: { label: 'Natal', scene: 'natal', looks: 2, hat: 'santa', bits: 'snow', greet: 'Selamat Natal', lines: ['Selamat Natal bagi yang merayakan.', 'Malang dingin, tapi tidak sampai bersalju.', 'Kadonya jangan dibuka dulu.', 'Damai untuk semua.'], when: day('12-19', '12-27', '12-25') },
	ultah: { label: 'Ulang tahun himpunan', scene: 'ultah', looks: 2, hat: 'pesta', bits: 'balloon', fireworks: true, greet: 'Selamat ulang tahun, HIMATIF', lines: ['Selamat ulang tahun, himpunan kita!', '18 Mei 2013, semuanya dimulai.', 'Kuenya boleh kucicipi?', 'Salam Satu Saudara Informatika!'], when: day('05-16', '05-19', '05-18') },
	maba: { label: 'Penyambutan mahasiswa baru', scene: 'maba', looks: 1, hat: 'bandana', bits: 'balloon', greet: 'Selamat datang, mahasiswa baru', lines: ['Selamat datang, mahasiswa baru!', 'Bingung cari ruangan? Tanya kakak tingkat.', 'Kenalan dulu dengan teman sebelahmu.', 'Belum bisa ngoding? Tidak apa-apa.'], when: { campus: 'pbak' } },
	liburan: { label: 'Libur semester', scene: 'liburan', looks: 2, hat: 'pantai', bits: 'balloon', greet: 'Selamat berlibur', lines: ['Liburan ke mana?', 'Laptopnya ikut liburan juga?', 'Jangan lupa istirahat sungguhan.', 'Aku jaga kampus, kamu jalan-jalan.'], when: day('07-01', '07-20') },
	wisuda: { label: 'Wisuda', scene: 'wisuda', looks: 1, hat: 'toga', bits: 'confetti', greet: 'Selamat wisuda', lines: ['Selamat wisuda!', 'Akhirnya, revisi terakhir.', 'Fotonya jangan lupa dikirim.', 'Sering-sering main ke kampus, ya.'], when: { campus: 'wisuda' } },
	uas: { label: 'Pekan ujian akhir', scene: 'buku', looks: 1, hat: '', bits: 'paper', greet: 'Semangat UAS', lines: ['Semangat UAS-nya!', 'Satu bab lagi, lalu istirahat.', 'Tidur cukup lebih ampuh daripada begadang.', 'Kartu ujiannya sudah dibawa?'], when: { campus: 'uas' } },

	/* ---------- Hari khusus ---------- */
	isra: { label: 'Isra Mikraj', scene: 'isra', looks: 1, hat: 'peci', bits: 'star', calm: true, greet: 'Memperingati Isra Mikraj', lines: ['Selamat memperingati Isra Mikraj.', 'Langit malam ini tenang.'], when: { moon: 'isra' } },
	pers: { label: 'Hari Pers Nasional', scene: 'buku', looks: 1, hat: '', bits: 'paper', greet: 'Selamat Hari Pers Nasional', lines: ['Selamat Hari Pers Nasional!', 'Cek sumbernya dulu sebelum membagikan.'], when: day('02-09') },
	valentine: { label: 'Hari Kasih Sayang', scene: 'ibu', looks: 1, hat: 'bunga', bits: 'heart', greet: 'Sayangi sesama', lines: ['Sayangi temanmu juga.', 'Ini, bunga untukmu.'], when: day('02-14') },
	bahasa: { label: 'Hari Bahasa Ibu Internasional', scene: 'buku', looks: 1, hat: 'blangkon', bits: 'paper', greet: 'Selamat Hari Bahasa Ibu', lines: ['Bahasa daerahmu apa?', 'Sugeng rawuh! Itu bahasa Jawa.'], when: day('02-21') },
	perempuan: { label: 'Hari Perempuan Internasional', scene: 'kartini', looks: 1, hat: 'bunga', bits: 'petal', greet: 'Selamat Hari Perempuan Internasional', lines: ['Selamat Hari Perempuan Internasional!', 'Program komputer pertama ditulis Ada Lovelace.'], when: day('03-08') },
	nyepi: { label: 'Nyepi', scene: '', looks: 1, hat: '', bits: '', calm: true, greet: 'Selamat Hari Raya Nyepi', lines: ['Selamat Hari Raya Nyepi.', 'Hari ini aku lebih banyak diam.'], when: { moon: 'nyepi' } },
	pi: { label: 'Hari Pi', scene: 'kode', looks: 1, hat: 'bandana', bits: 'code', greet: 'Selamat Hari Pi: 3,14159', lines: ['Selamat Hari Pi! 3,14159...', 'Aku hafal sampai lima angka saja.'], when: day('03-14') },
	air: { label: 'Hari Air Sedunia', scene: 'bumi', looks: 1, hat: 'daun', bits: 'leaf', greet: 'Hari Air Sedunia', lines: ['Matikan keran kalau sudah selesai.', 'Sudah minum air hari ini?'], when: day('03-22') },
	wafat: { label: 'Wafat Yesus Kristus', scene: 'wafat', looks: 1, hat: '', bits: '', calm: true, greet: 'Memperingati Wafat Yesus Kristus', lines: ['Selamat beribadah bagi yang memperingati.'], when: { moon: 'easter', before: 2, after: -2 } },
	paskah: { label: 'Paskah', scene: 'paskah', looks: 1, hat: 'bunga', bits: 'petal', greet: 'Selamat Paskah', lines: ['Selamat Paskah bagi yang merayakan.', 'Telurnya kusembunyikan di dekat pohon.'], when: { moon: 'easter' } },
	film: { label: 'Hari Film Nasional', scene: 'film', looks: 1, hat: '', bits: 'star', greet: 'Selamat Hari Film Nasional', lines: ['Selamat Hari Film Nasional!', 'Film Indonesia favoritmu apa?', 'Kamera, dan... aksi!'], when: day('03-30') },
	kartini: { label: 'Hari Kartini', scene: 'kartini', looks: 1, hat: 'melati', bits: 'jasmine', greet: 'Selamat Hari Kartini', lines: ['Selamat Hari Kartini!', 'Habis gelap terbitlah terang.', 'Terus belajar, ya.'], when: day('04-21') },
	bumi: { label: 'Hari Bumi', scene: 'bumi', looks: 1, hat: 'daun', bits: 'leaf', greet: 'Selamat Hari Bumi', lines: ['Selamat Hari Bumi!', 'Aku menanam satu bibit hari ini.', 'Bawa botol minum sendiri, yuk.'], when: day('04-22') },
	buku: { label: 'Hari Buku', scene: 'buku', looks: 1, hat: '', bits: 'paper', greet: 'Selamat Hari Buku', lines: ['Selamat Hari Buku!', 'Lagi baca buku apa?', 'Satu bab sebelum tidur.'], when: day('04-23') },
	buruh: { label: 'Hari Buruh', scene: 'buruh', looks: 1, hat: 'helm', bits: 'confetti', greet: 'Selamat Hari Buruh', lines: ['Selamat Hari Buruh!', 'Terima kasih untuk semua yang bekerja.'], when: day('05-01') },
	didik: { label: 'Hari Pendidikan Nasional', scene: 'didik', looks: 1, hat: 'toga', bits: 'paper', greet: 'Selamat Hari Pendidikan Nasional', lines: ['Selamat Hari Pendidikan Nasional!', 'Tut wuri handayani.', 'Belajar bareng lebih cepat paham.'], when: day('05-02') },
	naik: { label: 'Kenaikan Yesus Kristus', scene: 'naik', looks: 1, hat: '', bits: '', calm: true, greet: 'Memperingati Kenaikan Yesus Kristus', lines: ['Selamat beribadah bagi yang memperingati.'], when: { moon: 'easter', before: -39, after: 39 } },
	bukunasional: { label: 'Hari Buku Nasional', scene: 'buku', looks: 1, hat: '', bits: 'paper', greet: 'Selamat Hari Buku Nasional', lines: ['Selamat Hari Buku Nasional!', 'Perpustakaan kampus buka, lho.'], when: day('05-17') },
	kebangkitan: { label: 'Hari Kebangkitan Nasional', scene: 'pancasila', looks: 1, hat: 'ikat', bits: 'flag', greet: 'Selamat Hari Kebangkitan Nasional', lines: ['Selamat Hari Kebangkitan Nasional!', 'Bangkit, lalu selesaikan tugasnya.'], when: day('05-20') },
	waisak: { label: 'Waisak', scene: 'waisak', looks: 1, hat: '', bits: 'petal', calm: true, greet: 'Selamat Hari Raya Waisak', lines: ['Selamat Hari Raya Waisak.', 'Lampionnya tenang sekali.'], when: { moon: 'waisak' } },
	pancasila: { label: 'Hari Lahir Pancasila', scene: 'pancasila', looks: 1, hat: 'peci', bits: 'flag', greet: 'Selamat Hari Lahir Pancasila', lines: ['Selamat Hari Lahir Pancasila!', 'Lima sila, satu Indonesia.'], when: day('06-01') },
	lingkungan: { label: 'Hari Lingkungan Hidup', scene: 'bumi', looks: 1, hat: 'daun', bits: 'leaf', greet: 'Selamat Hari Lingkungan Hidup', lines: ['Pungut satu sampah hari ini.', 'Pohon di kampus kita banyak, jaga ya.'], when: day('06-05') },
	muharram: { label: 'Tahun Baru Islam', scene: 'muharram', looks: 1, hat: 'peci', bits: 'spark', calm: true, greet: 'Selamat Tahun Baru Islam', lines: ['Selamat Tahun Baru Islam.', 'Pawai obornya terang sekali.', 'Semoga tahun ini lebih baik.'], when: { moon: 'muharram' } },
	musik: { label: 'Hari Musik Sedunia', scene: 'musik', looks: 1, hat: 'headphone', bits: 'note', greet: 'Selamat Hari Musik Sedunia', lines: ['Selamat Hari Musik Sedunia!', 'Lagi dengar lagu apa?', 'La la la...'], when: day('06-21') },
	anak: { label: 'Hari Anak Nasional', scene: 'anak', looks: 1, hat: 'pesta', bits: 'balloon', greet: 'Selamat Hari Anak Nasional', lines: ['Selamat Hari Anak Nasional!', 'Main dulu, belajar lagi nanti.'], when: day('07-23') },
	kucing: { label: 'Hari Kucing Sedunia', scene: 'kode', looks: 1, hat: 'bandana', bits: 'heart', greet: 'Selamat Hari Kucing Sedunia', lines: ['Ada kucing di dekat layarku.', 'Kucingnya tidur di atas keyboard.', 'Aku burung, tapi kami berteman.'], when: day('08-08') },
	pramuka: { label: 'Hari Pramuka', scene: 'merdeka', looks: 2, hat: 'caping', bits: 'flag', greet: 'Selamat Hari Pramuka', lines: ['Salam Pramuka!', 'Simpul matiku tidak pernah lepas.'], when: day('08-14') },
	maulid: { label: 'Maulid Nabi', scene: 'maulid', looks: 1, hat: 'peci', bits: 'star', calm: true, greet: 'Memperingati Maulid Nabi Muhammad', lines: ['Selamat memperingati Maulid Nabi Muhammad.', 'Perbanyak selawat hari ini.'], when: { moon: 'maulid' } },
	aksara: { label: 'Hari Aksara Internasional', scene: 'didik', looks: 1, hat: 'toga', bits: 'paper', greet: 'Selamat Hari Aksara Internasional', lines: ['Bisa membaca itu kekuatan super.', 'A, B, C, lalu C++.'], when: day('09-08') },
	olahraga: { label: 'Hari Olahraga Nasional', scene: 'olahraga', looks: 1, hat: 'bandana', bits: 'confetti', greet: 'Selamat Hari Olahraga Nasional', lines: ['Selamat Hari Olahraga Nasional!', 'Peregangan dulu, dari tadi duduk.', 'Lari satu putaran, yuk.'], when: day('09-09') },
	programmer: { label: 'Hari Programmer', scene: 'kode', looks: 1, hat: 'headphone', bits: 'code', greet: 'Hari ke-256: Selamat Hari Programmer', lines: ['Hari ke-256: Selamat Hari Programmer!', 'Di komputerku jalan, kok.', 'Titik komanya ketemu.', 'Simpan, commit, lalu makan.'], when: { nth: 256 } },
	moonfest: { label: 'Festival Kue Bulan', scene: 'imlek', looks: 2, hat: 'merahemas', bits: 'spark', greet: 'Selamat Festival Kue Bulan', lines: ['Bulannya bulat sempurna.', 'Kue bulannya dibagi, ya.'], when: { moon: 'moonfest' } },
	sakti: { label: 'Hari Kesaktian Pancasila', scene: 'sakti', looks: 1, hat: 'peci', bits: '', calm: true, greet: 'Memperingati Hari Kesaktian Pancasila', lines: ['Mengheningkan cipta sejenak.', 'Hari ini Hari Kesaktian Pancasila.'], when: day('10-01') },
	batik: { label: 'Hari Batik Nasional', scene: 'batik', looks: 1, hat: 'blangkon', bits: 'jasmine', greet: 'Selamat Hari Batik Nasional', lines: ['Selamat Hari Batik!', 'Motif batikmu apa hari ini?', 'Blangkonku pas, kan?'], when: day('10-02') },
	guruinternasional: { label: 'Hari Guru Sedunia', scene: 'guru', looks: 1, hat: '', bits: 'paper', greet: 'Selamat Hari Guru Sedunia', lines: ['Terima kasih, Bapak Ibu guru.'], when: day('10-05') },
	santri: { label: 'Hari Santri', scene: 'santri', looks: 1, hat: 'pecihijau', bits: 'star', greet: 'Selamat Hari Santri', lines: ['Selamat Hari Santri!', 'Ngaji iya, ngoding iya.'], when: day('10-22') },
	pemuda: { label: 'Hari Sumpah Pemuda', scene: 'pemuda', looks: 1, hat: 'ikat', bits: 'flag', greet: 'Selamat Hari Sumpah Pemuda', lines: ['Selamat Hari Sumpah Pemuda!', 'Satu nusa, satu bangsa, satu bahasa.', 'UIN Malang juga berulang tahun hari ini.'], when: day('10-28') },
	internet: { label: 'Hari Internet', scene: 'kode', looks: 1, hat: 'headphone', bits: 'code', greet: 'Selamat Hari Internet', lines: ['Pesan internet pertama cuma "LO".', 'Sinyalku penuh hari ini.'], when: day('10-29') },
	halloween: { label: 'Halloween', scene: 'labu', looks: 1, hat: 'telinga', bits: 'leaf', greet: 'Awas, ada labu', lines: ['Bu! Kaget, ya?', 'Labunya tersenyum padaku.'], when: day('10-31') },
	pahlawan: { label: 'Hari Pahlawan', scene: 'pahlawan', looks: 1, hat: 'ikat', bits: 'jasmine', calm: true, greet: 'Selamat Hari Pahlawan', lines: ['Selamat Hari Pahlawan.', 'Terima kasih untuk para pahlawan.', 'Mengheningkan cipta sejenak.'], when: day('11-08', '11-10') },
	guru: { label: 'Hari Guru Nasional', scene: 'guru', looks: 1, hat: '', bits: 'paper', greet: 'Selamat Hari Guru Nasional', lines: ['Selamat Hari Guru!', 'Terima kasih, Bapak Ibu dosen.', 'Ada apel untuk guruku.'], when: day('11-24', '11-25') },
	keamanan: { label: 'Hari Keamanan Komputer', scene: 'kode', looks: 1, hat: 'headphone', bits: 'code', greet: 'Hari Keamanan Komputer', lines: ['Password jangan dipakai di banyak tempat.', 'Kode OTP itu rahasia, ya.'], when: day('11-30') },
	diskom: { label: 'Pekan Ilmu Komputer', scene: 'kode', looks: 1, hat: 'headphone', bits: 'code', greet: 'Selamat Pekan Ilmu Komputer', lines: ['Selamat ulang tahun, Grace Hopper!', 'Bug pertama itu benar-benar serangga.', 'Ajari satu teman ngoding hari ini.'], when: day('12-08', '12-10') },
	ibu: { label: 'Hari Ibu', scene: 'ibu', looks: 1, hat: 'bunga', bits: 'heart', greet: 'Selamat Hari Ibu', lines: ['Selamat Hari Ibu!', 'Sudah telepon rumah?', 'Bunga ini untuk Ibu.'], when: day('12-21', '12-22') },
	galungan: { label: 'Galungan', scene: 'galungan', looks: 1, hat: '', bits: 'jasmine', calm: true, greet: 'Selamat Hari Raya Galungan', lines: ['Selamat Hari Raya Galungan bagi yang merayakan.', 'Penjornya tinggi dan melengkung.'], when: { moon: 'galungan' } },
} satisfies Record<string, SeasonDef>;

export type SeasonId = keyof typeof DEFS;
export const SEASONS = DEFS as Record<SeasonId, SeasonDef>;
export const SEASON_IDS = Object.keys(DEFS) as [SeasonId, ...SeasonId[]];

/* ---------- Tanggal ---------- */

const DAY_MS = 86_400_000;
const iso = (time: number) => new Date(time).toISOString().slice(0, 10);
const shift = (date: string, days: number) => iso(Date.parse(date) + days * DAY_MS);
/** Tanggal di Indonesia bagian barat. */
export const jakartaDate = (now = Date.now()) => iso(now + 7 * 3_600_000);

function easter(year: number): string {
	const a = year % 19, b = Math.floor(year / 100), c = year % 100;
	const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
	const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
	const m = Math.floor((a + 11 * h + 22 * l) / 451);
	const n = h + l - 7 * m + 114;
	return iso(Date.UTC(year, Math.floor(n / 31) - 1, (n % 31) + 1));
}
function moonDates(moon: Moon, year: number): string[] {
	if (moon === 'easter') return [easter(year)];
	if (moon === 'galungan') {
		// Setiap 210 hari
		const dates: string[] = [];
		const first = Date.UTC(2027, 0, 13), from = Date.UTC(year, 0, 1), to = Date.UTC(year + 1, 0, 1);
		for (let t = first + Math.ceil((from - first) / (210 * DAY_MS)) * 210 * DAY_MS; t < to; t += 210 * DAY_MS) dates.push(iso(t));
		return dates;
	}
	return DATES[moon].split(' ')[year - DATES_FROM]?.split('/').map((d) => `${year}-${d.slice(0, 2)}-${d.slice(2)}`) ?? [];
}

/** Hari ke-n (0 = Minggu) yang keberapa dalam sebuah bulan (0 = Januari). */
const nthDay = (year: number, month: number, weekday: number, nth: number) => {
	const first = new Date(Date.UTC(year, month, 1)).getUTCDay();
	return iso(Date.UTC(year, month, 1 + ((weekday - first + 7) % 7) + (nth - 1) * 7));
};
/**
 * Pola kalender akademik UIN Malang, diuji terhadap SK Rektor 2025/2026 dan 2026/2027.
 * PBAK: Selasa sampai Jumat sebelum kuliah dimulai pada Senin keempat Agustus. UAS: pekan yang memuat Jumat ketiga Juni dan Desember.
 * Wisuda tidak punya tanggal tetap (digelar saat 800 peserta terkumpul), jadi ini perkiraan dari wisuda 2022-2026; yang pasti dibaca
 * dari pengumuman kampus (server/services/campus-days.ts).
 */
function campusDates(kind: 'pbak' | 'uas' | 'wisuda', year: number): [from: string, to: string][] {
	if (kind === 'pbak') {
		const lectures = nthDay(year, 7, 1, 4);
		return [[shift(lectures, -6), lectures]];
	}
	if (kind === 'uas') return [5, 11].map((month) => nthDay(year, month, 5, 3)).map((friday) => [shift(friday, -4), friday]);
	// Yang pertama digelar Sabtu terakhir sebelum Ramadan, selama masih di awal tahun
	const fasting = moonDates('ramadan', year)[0] ?? '';
	const eve = fasting && shift(fasting, -5);
	const saturday = eve && shift(eve, -((new Date(Date.parse(eve)).getUTCDay() + 1) % 7));
	const early = saturday >= `${year}-01-20` && saturday <= `${year}-03-31` ? saturday : nthDay(year, 1, 6, 2);
	return [early, nthDay(year, 4, 6, 4), nthDay(year, 8, 6, 1), nthDay(year, 9, 6, 4)].map((d) => [d, d]);
}

export interface SeasonSettings {
	/** auto = mengikuti kalender; fixed = satu tema terus-menerus */
	mode: 'auto' | 'fixed' | 'off';
	fixed: SeasonId;
	hidden: SeasonId[];
	/** Tanggal pengganti untuk tahun yang disebut */
	dates: { id: SeasonId; from: string; to: string }[];
	/** Hari buatan pengurus dengan hiasan dari tema yang ada */
	own: { title: string; from: string; to: string; theme: SeasonId }[];
	/** Tanggal wisuda dari pengumuman kampus, diisi server. Tidak ada = pengumumannya belum terbaca, jadi perkiraan yang dipakai. */
	graduations?: string[];
}

export interface SeasonWindow {
	id: SeasonId;
	label: string;
	from: string;
	to: string;
	/** Pada hari ini temanya didahulukan dari yang lain */
	peak?: string;
	/** Belum ada tanggal resminya */
	guess?: true;
}

/** Rentang sebuah tema yang dimulai pada tahun itu. */
export function seasonWindows(id: SeasonId, year: number, dates: SeasonSettings['dates'] = [], graduations?: string[]): SeasonWindow[] {
	const own = dates.filter((d) => d.id === id && d.from.startsWith(`${year}-`));
	const made = (from: string, to: string, peak?: string): SeasonWindow => ({ id, label: SEASONS[id].label, from, to, peak });
	if (own.length) return own.map((d) => made(d.from, d.to));
	const { when } = SEASONS[id];
	if ('campus' in when) {
		if (when.campus !== 'wisuda') return campusDates(when.campus, year).map(([from, to]) => made(from, to));
		const known = graduations?.filter((d) => d.startsWith(`${year}-`)) ?? [];
		const last = graduations?.[graduations.length - 1] ?? '';
		// Setelah satu wisuda, yang berikutnya paling cepat sekitar tiga minggu kemudian
		const guesses = campusDates('wisuda', year).filter(([d]) => !last || d > shift(last, 20));
		return [...known.map((d) => made(d, d, d)), ...guesses.map(([d]) => ({ ...made(d, d, d), guess: true as const }))];
	}
	if ('from' in when) return [made(`${year}-${when.from}`, `${when.to < when.from ? year + 1 : year}-${when.to}`, when.peak ? `${when.peak < when.from ? year + 1 : year}-${when.peak}` : undefined)];
	if ('nth' in when) return [made(iso(Date.UTC(year, 0, when.nth)), iso(Date.UTC(year, 0, when.nth)))];
	return moonDates(when.moon, year).map((date) => {
		if (id !== 'ramadan') return made(shift(date, -(when.before ?? 0)), shift(date, when.after ?? 0), date);
		// Berakhir sehari sebelum rentang Idulfitri
		const eid = [...moonDates('lebaran', year), ...moonDates('lebaran', year + 1)].find((d) => d > date);
		return made(date, eid ? shift(eid, -2) : shift(date, 28), date);
	});
}

export interface ActiveSeason extends SeasonWindow {
	def: SeasonDef;
	greet: string;
	lines: string[];
}
const activate = (w: SeasonWindow, title = ''): ActiveSeason => {
	const def = SEASONS[w.id];
	// Tahun Baru dimulai di bulan Desember, tetapi yang disambut tahun berikutnya
	const year = w.id === 'tahunbaru' ? w.to.slice(0, 4) : w.from.slice(0, 4);
	const fill = (text: string) => text.replace('{tahun}', year);
	return title ? { ...w, label: title, def, greet: title, lines: [`${title}!`] } : { ...w, def, greet: fill(def.greet), lines: def.lines.map(fill) };
};
/** Tema tertentu di luar kalender, untuk pratinjau dan mode tetap. */
export function seasonById(id: SeasonId, date = jakartaDate()): ActiveSeason {
	const year = Number(date.slice(0, 4));
	const next = [year - 1, year, year + 1].flatMap((y) => seasonWindows(id, y)).find((w) => w.to >= date);
	return activate(next ?? { id, label: SEASONS[id].label, from: date, to: date });
}

/** Tema pada satu tanggal. Hari buatan pengurus didahulukan, lalu hari puncak, lalu rentang yang paling pendek. */
export function seasonOn(date: string, settings: SeasonSettings): ActiveSeason | null {
	if (settings.mode === 'off') return null;
	if (settings.mode === 'fixed') return seasonById(settings.fixed, date);
	const own = settings.own.find((o) => o.from <= date && date <= o.to);
	if (own) return activate({ id: own.theme, label: own.title, from: own.from, to: own.to }, own.title);
	const year = Number(date.slice(0, 4));
	let best: SeasonWindow | null = null;
	const size = (w: SeasonWindow) => (w.peak === date ? -1 : Date.parse(w.to) - Date.parse(w.from));
	for (const id of SEASON_IDS) {
		if (settings.hidden.includes(id)) continue;
		for (const w of [year - 1, year].flatMap((y) => seasonWindows(id, y, settings.dates, settings.graduations))) {
			// Pengumuman kampus terbaca tetapi tidak menyebut hari ini: perkiraannya meleset
			if (w.guess && settings.graduations) continue;
			if (w.from <= date && date <= w.to && (!best || size(w) < size(best))) best = w;
		}
	}
	return best && activate(best);
}

/* ---------- Gambar ---------- */

/** Susunan hiasan berselang-seling menurut nomor petaknya. */
export function sceneImage(def: Pick<SeasonDef, 'scene' | 'looks'>, index: number, night: boolean, small = false): string {
	return def.scene ? `${SEASON_ASSETS}/${def.scene}-${def.looks === 2 && index % 2 ? 'b' : 'a'}-${night ? 'night' : 'day'}${small ? '-s' : ''}.webp` : '';
}
