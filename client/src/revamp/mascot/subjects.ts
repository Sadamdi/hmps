/**
 * Memahami tulisan di halaman tanpa server: judul atau deskripsi yang sedang dibaca pengunjung dicocokkan dengan topik,
 * lalu Enco menanggapinya dengan gerak dan kalimat yang sesuai isinya. Diperiksa dari atas, jadi yang khusus lebih dulu.
 */
import type { EncoMoveId } from '@shared/enco-moves';

interface Subject {
	/** Sebutan di kalimat "Kamu suka topik ..." */
	label: string;
	match: RegExp;
	moves: EncoMoveId[];
	lines: string[];
}
const subject = (label: string, match: RegExp, moves: EncoMoveId[], lines: string[]): Subject => ({ label, match, moves, lines });

export const SUBJECTS = {
	champion: subject('prestasi', /\b(juara|prestasi|menang(?:kan)?|finalis|medali|winner|champion|penghargaan)\b/i, ['trophy', 'cheer', 'joy', 'clap'], ['Juara! Aku ikut merinding.', 'Pialanya boleh kupegang sebentar?', 'Yang begini bikin bangga sekampus.', 'Latihannya pasti tidak sebentar.', 'Tepuk tangan dulu untuk mereka.']),
	contest: subject('lomba', /\b(lomba|kompetisi|competition|turnamen|tournament|cup|olimpiade|hackathon|gemastik|pertandingan)\b/i, ['box2', 'pushup', 'hero', 'flag'], ['Lomba? Aku pemandu soraknya.', 'Siapkan timmu dari sekarang.', 'Ikut dulu, menang belakangan.', 'Aku sudah pemanasan sejak tadi.', 'Baca aturannya sampai habis, ya.']),
	scholarship: subject('beasiswa', /\b(beasiswa|scholarship|kip[- ]?k?|lpdp|bantuan (?:biaya|pendidikan))\b/i, ['cheer', 'book', 'pointDown'], ['Beasiswa! Syaratnya dicek satu per satu.', 'Berkasnya dicicil dari sekarang.', 'Yang tidak mendaftar pasti tidak lolos.', 'Catat tanggal tutupnya.', 'Aku doakan kamu yang dapat.']),
	thesis: subject('skripsi', /\b(skripsi|tugas akhir|sempro|semhas|proposal|bimbingan|sidang)\b/i, ['type', 'meditate', 'drink', 'hug'], ['Skripsi yang baik adalah yang selesai.', 'Satu paragraf hari ini juga kemajuan.', 'Tarik napas. Revisi itu tanda dibaca.', 'Simpan berkasnya di dua tempat.', 'Dosen pembimbingmu juga pernah begini.']),
	intern: subject('PKL dan magang', /\b(pkl|magang|internship|praktik kerja|karier|karir|lowongan)\b/i, ['bag', 'salute', 'phone'], ['Rapikan CV-mu dulu.', 'Hari pertama magang, jangan lupa senyum.', 'Tanya kakak tingkat, mereka punya bocoran.', 'Tasnya sudah kubawakan.', 'Pengalaman pertama selalu paling diingat.']),
	graduation: subject('wisuda', /\b(wisuda|yudisium|alumni|lulusan)\b/i, ['trophy', 'hug', 'cheer'], ['Toganya bagus, burung hantu cocok pakai itu.', 'Alumni itu tidak pergi, cuma pindah kelas.', 'Selamat untuk yang sudah sampai sini.', 'Giliranmu akan datang.']),
	freshman: subject('mahasiswa baru', /\b(mahasiswa baru|maba|pbak|ospek|penerimaan mahasiswa|pmb|snbp|snbt|calon mahasiswa)\b/i, ['hello', 'hug', 'march'], ['Mahasiswa baru? Sini, kutunjukkan jalannya.', 'Dulu semua orang juga bingung di awal.', 'Kenalan dengan teman sebelahmu.', 'Selamat datang di keluarga besar ini.', 'Tidak harus jago ngoding dulu, kok.']),
	ai: subject('kecerdasan buatan', /\b(kecerdasan buatan|artificial intelligence|machine learning|deep learning|data science|ai|llm|prompt)\b/i, ['robot', 'think', 'inspect'], ['Kecerdasan buatan? Aku kecerdasan bulu.', 'Bip. Aku paham sebagian.', 'Modelnya pintar, datanya yang capek.', 'Tanyakan dari mana datanya.', 'Aku tidak akan menggantikanmu. Janji.']),
	robot: subject('robotika', /\b(robot\w*|iot|arduino|mikrokontroler|sensor|drone)\b/i, ['robot', 'inspect', 'kungfu'], ['Robot! Sepupu jauhku.', 'Kabel merah ke mana, ya?', 'Jangan lupa cas baterainya.', 'Aku menang lawan robot. Di mimpi.']),
	security: subject('keamanan siber', /\b(security|keamanan|siber|cyber|ctf|hacking|enkripsi|password)\b/i, ['statue', 'inspect', 'salute'], ['Aku jaga pintunya.', 'Password jangan tanggal lahir, ya.', 'Yang mencurigakan jangan diklik.', 'Verifikasi dua langkah sudah aktif?']),
	web: subject('web', /\b(web(?:site)?|frontend|backend|react|html|css|javascript|laravel)\b/i, ['type', 'inspect', 'proud'], ['Aku tinggal di dalam web, jadi paham.', 'Satu div lagi, lalu istirahat.', 'Sudah dicoba di HP?', 'Tombolnya rata tengah. Akhirnya.']),
	mobile: subject('aplikasi mobile', /\b(mobile|android|ios|flutter|kotlin|aplikasi)\b/i, ['phone', 'type', 'clap'], ['Aplikasinya muat di sayapku.', 'Izin kamera, izin lokasi, izin tidur.', 'Coba di HP jadul juga, ya.', 'Ikonnya sudah cakep belum?']),
	data: subject('basis data', /\b(database|basis data|sql|big data|statistik|analisis data)\b/i, ['think', 'box', 'type'], ['Datanya sudah dinormalisasi?', 'SELECT teman FROM kampus.', 'Cadangkan dulu, baru coba-coba.', 'Tabelnya rapi, hatiku tenang.']),
	network: subject('jaringan', /\b(jaringan|network|server|cloud|linux|devops|docker)\b/i, ['pull', 'inspect', 'cold'], ['Kabelnya jangan ditarik!', 'Servernya dingin, aku jadi menggigil.', 'Coba dimatikan lalu dinyalakan.', 'Ping. Pong.']),
	game: subject('game', /\b(game|gim|e-?sport|mobile legends|valorant|unity)\b/i, ['joy', 'juggle', 'box2'], ['Main dulu satu ronde?', 'Aku pilih karakter burung hantu.', 'Tugasnya sudah selesai belum?', 'GG. Kita lanjut besok.']),
	design: subject('desain', /\b(desain|design|ui\/?ux|figma|poster|ilustrasi|video editing|fotografi)\b/i, ['photo', 'spin', 'proud'], ['Warnanya senada dengan bajuku.', 'Geser dua piksel ke kiri. Nah.', 'Ruang kosong juga bagian dari desain.', 'Logonya jangan diperbesar lagi.']),
	coding: subject('pemrograman', /\b(coding|ngoding|program(?:ming|mer|an)?|algoritma|python|java|git|source code|kode)\b/i, ['type', 'think', 'drink'], ['Titik komanya sudah lengkap?', 'Kode yang rapi enak dibaca sambil minum teh.', 'Jalan di laptopku, kok.', 'Komit kecil-kecil saja.', 'Baca galatnya dari atas.']),
	training: subject('pelatihan', /\b(pelatihan|workshop|bootcamp|training|kelas|kursus|belajar|study|tutorial|mentoring)\b/i, ['book', 'type', 'pointUp'], ['Bawa laptop dan rasa ingin tahu.', 'Catatanmu boleh kupinjam?', 'Bertanya itu gratis, manfaatkan.', 'Praktik langsung biar menempel.', 'Aku duduk paling depan.']),
	seminar: subject('seminar', /\b(seminar|webinar|talkshow|kuliah tamu|studium|narasumber|pemateri|sharing session)\b/i, ['clap', 'book', 'salute'], ['Siapkan satu pertanyaan bagus.', 'Datang lebih awal, dapat kursi enak.', 'Sertifikatnya jangan lupa diambil.', 'Pematerinya keren, ya.']),
	visit: subject('kunjungan', /\b(kunjungan|studi banding|company visit|benchmarking|studi lapangan)\b/i, ['bag', 'march', 'wave'], ['Jalan-jalan sambil belajar, favoritku.', 'Oleh-olehnya mana?', 'Duduk di dekat jendela bus, ya.', 'Foto bersamanya jangan lupa.']),
	charity: subject('kegiatan sosial', /\b(bakti sosial|baksos|donasi|sosial|santunan|pengabdian|peduli|relawan|berbagi)\b/i, ['heart', 'box', 'hug'], ['Kardus donasinya kubantu angkat.', 'Berbagi itu tidak bikin habis.', 'Hatiku hangat membacanya.', 'Kebaikan kecil juga dihitung.']),
	faith: subject('keislaman', /\b(ramadan|ramadhan|puasa|idul|maulid|isra|mi'?raj|santri|kajian|doa bersama|sholawat|shalawat|istighosah|islam\w*)\b/i, ['bow', 'starGaze', 'book'], ['Semoga berkah kegiatannya.', 'Teduh sekali bacanya.', 'Barakallah untuk semuanya.', 'Aku duduk tenang dulu.']),
	sport: subject('olahraga', /\b(futsal|sepak ?bola|badminton|bulu ?tangkis|voli|basket|olahraga|sport|senam|jalan sehat)\b/i, ['exercise', 'juggle', 'pushup', 'rope'], ['Pemanasan dulu, nanti kram.', 'Operan ke aku! Eh, aku burung.', 'Skornya berapa?', 'Minum air putih habis main.']),
	art: subject('seni dan musik', /\b(musik|konser|seni|teater|tari|band|puisi|festival|pentas)\b/i, ['strum', 'conduct', 'dance'], ['Aku pegang gitarnya, kamu nyanyi.', 'Tes, tes. Satu, dua.', 'Panggungnya sudah siap?', 'Ini bagian yang boleh joget.']),
	election: subject('pemilihan', /\b(pemilu|pemilwa|pemira|musyawarah|mubes|musma|kandidat|calon ketua|debat)\b/i, ['salute', 'think', 'flag'], ['Baca visi misinya sebelum memilih.', 'Suaramu dihitung, lho.', 'Musyawarah dulu, ngopi kemudian.', 'Jarimu sudah siap dicelup tinta?']),
	inauguration: subject('pelantikan', /\b(pelantikan|dilantik|upgrading|raker|rapat kerja|pengurus baru|kepengurusan|serah terima)\b/i, ['salute', 'march', 'proud'], ['Siap bertugas!', 'Pengurus baru, semangat baru.', 'Rapatnya jangan sampai malam, ya.', 'Seragamnya rapi, hormat dulu.']),
	merch: subject('merchandise', /\b(kaos|kaus|hoodie|jaket|totebag|tote bag|stiker|lanyard|gantungan|merchandise|merch|topi|baju)\b/i, ['bag', 'proud', 'spin'], ['Ukuranku apa, ya? Bulat.', 'Bahannya adem, cocok buat kuliah.', 'Kompak kalau sekelas pakai ini.', 'Aku modelnya, kamu pembelinya.']),
	community: subject('komunitas', /\b(komunitas|community|organisasi|himpunan)\b/i, ['hug', 'wave', 'ripple'], ['Rame-rame lebih seru.', 'Pintunya terbuka untuk siapa saja.', 'Aku anggota paling berbulu.', 'Satu orang jalan cepat, bareng-bareng jalan jauh.']),
	promo: subject('promo', /\b(diskon|promo|gratis|potongan|voucher|pre-?order|cashback)\b/i, ['joy', 'announce', 'bag'], ['Dengar kata gratis, telingaku tegak.', 'Cek tanggal berakhirnya.', 'Dompetmu tersenyum tipis.', 'Ajak temanmu, biar ongkirnya dibagi.']),
	curriculum: subject('perkuliahan', /\b(kurikulum|mata kuliah|semester|sks|krs|jadwal kuliah|ujian|uts|uas|nilai|ipk)\b/i, ['book', 'type', 'nodOff'], ['SKS-nya jangan serakah.', 'KRS dibuka, jarimu siap?', 'Prasyaratnya sudah lulus?', 'Tidur cukup sebelum ujian.']),
	lecturer: subject('dosen', /\b(dosen|profesor|prof\.|kaprodi|guru besar|akademik)\b/i, ['bow', 'salute', 'book'], ['Hormat untuk Bapak dan Ibu dosen.', 'Chat dosen pakai salam dulu, ya.', 'Jam bimbingannya dicek dulu.', 'Ilmunya banyak, sabarnya lebih banyak.']),
	campus: subject('kampus', /\b(kampus|fakultas|universitas|uin|malang|saintek|gedung|laboratorium|lab)\b/i, ['proud', 'starGaze', 'cold'], ['Malang dingin, jaketnya jangan lupa.', 'Gedungnya tinggi, sayapku cukup.', 'Aku hafal jalan pintas ke kantin.', 'Kampusnya cantik waktu sore.']),
	schedule: subject('jadwal', /\b(jadwal|agenda|kalender|tanggal|deadline|batas waktu|pendaftaran)\b/i, ['pointDown', 'think', 'surprised'], ['Tandai tanggalnya sekarang.', 'Pasang alarm dua kali.', 'Waktunya lebih dekat dari yang kamu kira.', 'Daftar sekarang, menyesal tidak jadi.']),
	photo: subject('foto', /\b(foto|dokumentasi|galeri|album|potret|momen)\b/i, ['photo', 'selfie', 'peekFingers'], ['Cari aku di fotonya.', 'Satu, dua, cekrek!', 'Yang merem selalu ada satu.', 'Kenangannya jangan cuma di HP.']),
	contact: subject('kontak', /\b(kontak|hubungi|alamat|email|whatsapp|lokasi|narahubung)\b/i, ['phone', 'letter', 'wave'], ['Suratmu kuantar sampai tujuan.', 'Kirim pesan yang sopan, ya.', 'Biasanya dibalas di jam kerja.', 'Tersesat? Buka petanya.']),
} satisfies Record<string, Subject>;
export type SubjectId = keyof typeof SUBJECTS;
export const SUBJECT_IDS = Object.keys(SUBJECTS) as SubjectId[];

/** Topik tulisan ini. Yang disebut paling banyak menang; bila seri, yang lebih khusus. */
export function subjectOf(text: string): SubjectId | null {
	let best: SubjectId | null = null;
	let most = 0;
	for (const id of SUBJECT_IDS) {
		const hits = text.match(new RegExp(SUBJECTS[id].match.source, 'gi'))?.length ?? 0;
		if (hits > most) {
			most = hits;
			best = id;
		}
	}
	return best;
}
