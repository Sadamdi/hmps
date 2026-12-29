/** Bahan Enco saat menemani mengobrol. Mesinnya di chat-life.ts. */
import type { EncoMoveId } from '@shared/enco-moves';
import type { UiConfig } from '@shared/ui-config';

type Topic = keyof UiConfig['mascot']['messages'];

/** Yang dilakukan Enco begitu membaca pesan pengunjung, tanpa menunggu jawaban. Diperiksa dari atas. */
export const INTENTS: [pattern: RegExp, moves: EncoMoveId[], lines: string[]][] = [
	[/\b(salto|jungkir|koprol)\b/, ['flip', 'cheer'], ['Hup!', 'Mulus, kan?']],
	[/\b(joget|dance|menari|goyang|nari)\b/, ['dance', 'hula', 'improv'], ['Musiknya mana?', 'Ini jurus terbaikku.']],
	[/\b(nyanyi|sing|lagu|musik|gitar)\b/, ['strum', 'conduct', 'drums'], ['La la la...', 'Tes, tes. Satu dua.']],
	[/\b(robot)\b/, ['robot'], ['Bip. Bop.']],
	[/\b(ayam)\b/, ['chicken'], ['Petok!']],
	[/\b(kungfu|silat|karate|berantem|kelahi)\b/, ['kungfu', 'box2'], ['Ciaaat!']],
	[/\b(push ?up|olahraga|senam|olga|gym)\b/, ['pushup', 'exercise', 'lift'], ['Satu... dua... capek.']],
	[/\b(yoga|meditasi|tenang)\b/, ['meditate', 'yoga'], ['Tarik napas...']],
	[/\b(foto|selfie|swafoto|cekrek)\b/, ['selfie', 'photo'], ['Cekrek!']],
	[/\b(tidur|ngantuk|bobo|rebahan)\b/, ['sleepSide', 'nodOff', 'curlUp'], ['Lima menit saja...', 'Selamat tidur.']],
	[/\b(duduk)\b/, ['crossLegs', 'stretchLegs'], ['Baik, duduk manis.']],
	[/\b(lompat|loncat)\b/, ['jump', 'rope'], ['Boing!']],
	[/\b(kayang|terbalik|handstand)\b/, ['headstand'], ['Dunia terbalik!']],
	[/\b(sembunyi|ngumpet)\b/, ['peekFingers', 'shy'], ['Aku tidak kelihatan, kan?']],
	[/\b(hormat|siap)\b/, ['salute'], ['Siap!']],
	[/\b(peluk|hug)\b/, ['hug'], ['Sini, peluk.']],
	[/\b(makasih|terima ?kasih|thanks|thank you|tengkyu|suwun|nuwun|syukron)\b/, ['thanks', 'heart', 'kiss'], ['Sama-sama!', 'Senang bisa bantu.']],
	[/\b(sedih|capek|cape|lelah|stres+|galau|nangis|pusing|burnout|down)\b/, ['hug', 'heart'], ['Sini dulu. Pelan-pelan, ya.', 'Istirahat sebentar tidak apa-apa.']],
	[/\b(semangat|gas(keun)?|bismillah)\b/, ['cheer', 'joy', 'hero'], ['Semangat!', 'Gaskan!']],
	[/\b(alhamdulillah|lulus|berhasil|menang|juara|diterima)\b/, ['trophy', 'joy', 'cheer'], ['Selamat! Ikut senang.', 'Hebat!']],
	[/\b(ulang ?tahun|ultah|hbd|birthday|milad)\b/, ['balloon', 'cheer'], ['Selamat ulang tahun!']],
	[/\b(lucu|gemes|gemas|imut|cute)\b/, ['shy', 'kiss'], ['Aduh, jadi malu.']],
	[/\b(haha+|wkwk\w*|hehe+|kwkw\w*|lol|ngakak)\b/, ['laugh'], ['Hahaha!']],
	[/\b(keren|mantap|bagus|pinter|pintar|hebat|jago)\b/, ['proud', 'dab', 'hero'], ['Ah, biasa saja.', 'Dilatih tiap hari.']],
	[/\b(jelek|bodoh|bego|goblok|payah|tolol|salah terus|nyebelin)\b/, ['sulk', 'sad'], ['Hmph. Oke, aku coba lebih baik.', 'Aku catat, ya.']],
	[/\b(marah|kesal|kesel|sebel|bete)\b/, ['whisper', 'hug'], ['Ceritakan saja, aku dengar.']],
	[/\b(lapar|laper|makan|es ?krim|jajan)\b/, ['iceCream', 'joy'], ['Aku juga lapar.']],
	[/\b(haus|ngopi|kopi|teh|minum)\b/, ['drink'], ['Sruput dulu.']],
	[/\b(dingin|adem)\b/, ['cold'], ['Brrr.']],
	[/\b(panas|gerah|sumuk)\b/, ['hot'], ['Kipas, kipas.']],
	[/\b(beasiswa|scholarship|kip)\b/, ['book', 'cheer'], ['Beasiswa? Kucarikan.']],
	[/\b(beli|harga|merch\w*|kaos|kaus|produk|toko|store)\b/, ['bag', 'box'], ['Ke toko, yuk.']],
	[/\b(berita|kabar)\b/, ['newspaper'], ['Kubuka korannya.']],
	[/\b(event|acara|lomba|seminar)\b/, ['flag', 'march'], ['Acara apa, ya?']],
	[/\b(dosen|bapak|ibu)\b/, ['salute', 'bow'], ['Hormat dulu.']],
	[/\b(skripsi|sempro|semhas|tugas akhir)\b/, ['type', 'pushup'], ['Skripsi? Kita kerjakan pelan-pelan.']],
	[/\b(error|bug|eror|rusak)\b/, ['inspect', 'surprised'], ['Bug? Mana kacaku.']],
	[/\b(nama ?mu|kamu siapa|siapa kamu)\b/, ['proud', 'hello'], ['Enco, dengan satu paruh.']],
	[/^(halo|hai|hi|hello|hey|p|assalam\w*|pagi|siang|sore|malam|permisi)\b/, ['hello', 'wave'], ['Halo juga!']],
	[/\b(dadah|bye|sampai jumpa|pamit)\b/, ['wave', 'kiss'], ['Dadah! Mampir lagi, ya.']],
];

/** Menyebut namanya sendiri di chat. */
export const NAME_PATTERNS = [/\bnama\s*(?:ku|saya|aku|gue|gw)\s*(?:adalah|itu|:)?\s+([A-Za-zÀ-ɏ'’]{2,18})/i, /\bpanggil(?:\s+(?:saja|aja))?\s+(?:aku|saya|gue|gw)\s+(?:saja\s+|aja\s+)?([A-Za-zÀ-ɏ'’]{2,18})/i, /\b(?:aku|saya)\s+([A-Z][A-Za-zÀ-ɏ'’]{2,17}),?\s+(?:dari|mahasiswa|anak|angkatan|semester)\b/];
export const FORGET_PATTERN = /\b(lupakan|lupain|hapus ingatan(?:mu)? (?:tentang|soal))\s+(aku|saya|namaku|nama saya|gue|gw)\b/i;

/** Yang dikerjakan di dalam jendela chat, menurut nama langkah dari server. */
export const WORK_STEPS: [RegExp, EncoMoveId][] = [
	[/cari|telusur|search|temu/i, 'inspect'],
	[/baca|ambil|muat|buka|lihat|cek|periksa/i, 'book'],
	[/tulis|buat|simpan|ubah|hapus|kirim|susun/i, 'type'],
	[/hitung|jumlah|statistik|analis/i, 'think'],
];
export const WORK_MOVES: EncoMoveId[] = ['think', 'type', 'book', 'inspect'];
/** Bila jawabannya lama, dari yang pertama. */
export const WAIT_MOVES: [after: number, move: EncoMoveId, text: string][] = [
	[8, 'drink', 'Sebentar, sambil minum.'],
	[15, 'juggle', 'Masih kucari. Ini hiburannya.'],
	[24, 'nodOff', 'Lama juga, ya...'],
	[34, 'stretch', 'Aku belum menyerah.'],
];
/** Menunggu di tepi jendela chat, selama tidak ada yang mengetik. */
export const EDGE_MOVES: EncoMoveId[] = ['dangle', 'crossLegs', 'stretchLegs', 'lounge', 'whistle', 'lookDown', 'hugKnees', 'headstand', 'drink', 'book', 'iceCream', 'balloon', 'peekFingers', 'dance', 'starGaze', 'pushup', 'strum', 'laugh'];
export const HEAD_MOVES: EncoMoveId[] = ['wave', 'think', 'whistle', 'peekFingers', 'laugh', 'kiss', 'puzzled', 'nodOff'];
export const REPLY_MOVES: EncoMoveId[] = ['pointDown', 'cheer', 'clap', 'proud', 'thanks', 'dab', 'joy', 'bow'];

export const CHAT_SAY = {
	open: ['Mau tanya apa{n}?', 'Aku siap mendengar{n}.', 'Ketik saja{n}, aku baca.', 'Ada yang bisa kubantu{n}?', 'Nah, ngobrol yuk{n}.'],
	long: ['Panjang juga. Aku catat, ya.', 'Pelan-pelan, aku ikuti.'],
	pause: ['Santai, pikirkan dulu.', 'Aku tunggu, kok.'],
	attach: ['Wah, ada gambar!', 'Kuperiksa pakai kaca.'],
	reply: ['Ini jawabannya.', 'Ketemu!', 'Semoga membantu.', 'Tuh, di bawah.'],
	sorry: ['Maaf, yang itu aku belum tahu.', 'Hmm, belum ketemu.'],
	error: ['Aduh, tersandung kabel. Coba lagi, ya.'],
	close: ['Aku balik ke dalam, ya.'],
	fresh: ['Lembar baru!'],
	forget: ['Oke, ingatanku tentang kamu sudah kuhapus.'],
} satisfies Record<string, string[]>;

/** Obrolan antarorang: Enco kurirnya. */
export const PEOPLE_MOVES: Record<'sent' | 'news' | 'wait' | 'long', EncoMoveId[]> = {
	sent: ['cheer', 'salute', 'clap', 'dab', 'joy'],
	news: ['surprised', 'joy', 'pointDown', 'cheer'],
	wait: ['think', 'whistle', 'wave', 'peekFingers', 'phone', 'puzzled'],
	long: ['nodOff', 'whistle', 'yawn', 'drink', 'stretch'],
};
export const PEOPLE_SAY: Record<'store' | 'inbox' | 'comment', Record<'open' | 'sent' | 'news', string[]>> = {
	store: {
		open: ['Tulis pertanyaanmu, kuantar ke penjualnya.', 'Mau tanya stok atau ukuran?', 'Aku kurirnya{n}. Silakan.'],
		sent: ['Sudah sampai ke penjual!', 'Terkirim. Kita tunggu bareng, ya.', 'Suratmu kutaruh paling atas.'],
		news: ['Penjualnya membalas!', 'Ada balasan, lihat di bawah.', 'Ting! Pesan masuk.'],
	},
	inbox: {
		open: ['Pembeli senang kalau cepat dibalas.', 'Kubantu antar balasannya.', 'Sapa dulu, baru jawab.'],
		sent: ['Balasanmu sudah kuantar.', 'Terkirim ke pembeli!', 'Cepat sekali balasnya. Mantap.'],
		news: ['Ada pesan baru dari pembeli.', 'Pembelinya menulis lagi.'],
	},
	comment: {
		open: ['Mau komentar{n}? Aku tunggu.', 'Tulis pendapatmu, aku jaga pulpennya.', 'Satu kalimat baik bisa bikin penulisnya senyum.', 'Kolom ini favoritku.'],
		sent: ['Komentarmu sudah tampil!', 'Terpasang. Terima kasih sudah menulis{n}.', 'Nah, jadi ramai.', 'Semoga dibalas cepat, ya.'],
		news: ['Ada komentar baru!'],
	},
};

/** Pertanyaan yang ditawarkan Enco saat kolomnya masih kosong, menurut halaman yang sedang dibuka. */
export const QUESTIONS: Record<Topic, string[]> = {
	general: ['Himatif Encoder itu apa?', 'Kegiatan terdekat apa saja?', 'Apa berita terbaru?', 'Bagaimana cara gabung himpunan?'],
	news: ['Rangkum berita terbaru', 'Berita tentang prestasi mahasiswa', 'Berita yang paling banyak dibaca apa?'],
	events: ['Event terdekat kapan?', 'Event apa saja tahun ini?', 'Ada event yang terbuka untuk umum?'],
	gallery: ['Album foto terbaru apa?', 'Ada foto kegiatan apa saja?'],
	works: ['Karya mahasiswa terbaru apa?', 'Bagaimana cara mengunggah karyaku?'],
	store: ['Apa saja yang dijual di toko?', 'Bagaimana cara memesan?', 'Ada promo sekarang?'],
	campus: ['Info beasiswa terbaru', 'Mata kuliah semester 1 apa saja?', 'Bagaimana alur skripsi?', 'Dosen bidang kecerdasan buatan siapa saja?'],
	organization: ['Siapa pengurus tahun ini?', 'Apa visi dan misi himpunan?', 'Divisi apa saja yang ada?'],
	dashboard: ['Apa yang perlu kukerjakan hari ini?', 'Bagaimana cara membuat berita?', 'Bagaimana cara menambah event?'],
	greetings: [],
};
