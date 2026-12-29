/** Tambahan bahan main Enco: ramalan, pujian, kiat belajar, dan obrolan tentang wataknya. Aturannya sama dengan play-lines.ts. */
import type { EncoMoveId } from '@shared/enco-moves';
import type { Trait } from './mind';

export const FORTUNES: string[] = [
	'Hari ini kodemu jalan di percobaan pertama. Curigalah.', 'Akan ada tanda kurung yang hilang. Carilah di baris 42.', 'Seseorang akan membalas pesanmu. Mungkin grup kelas.', 'Baterai laptopmu akan habis saat paling seru.',
	'Kamu akan menemukan jawaban setelah bertanya ke orang lain.', 'Bug lama akan muncul lagi dengan nama baru.', 'Rezekimu hari ini: Wi-Fi kencang.', 'Kopi kedua membawa pencerahan. Kopi keempat tidak.',
	'Tugasmu selesai lebih cepat kalau dimulai sekarang.', 'Akan ada rapat yang bisa jadi satu pesan.', 'Tab yang kamu cari ada di jendela sebelah.', 'Bintangmu bilang: simpan dulu, baru tutup.',
	'Seseorang akan memuji presentasimu.', 'Dosenmu sedang baik hati. Manfaatkan dengan sopan.', 'Jodohmu suka menulis komentar di kode.', 'Hari ini waktu yang tepat untuk merapikan folder unduhan.',
];

/** {n} = ", Nama" atau kosong */
export const COMPLIMENTS: string[] = [
	'Kamu sudah sampai sejauh ini{n}. Itu tidak mudah.', 'Caramu mencari tahu itu keren{n}.', 'Terima kasih sudah ramah padaku{n}.', 'Kamu teman yang menyenangkan{n}.', 'Rasa ingin tahumu bagus{n}. Rawat, ya.',
	'Kamu tidak harus sempurna{n}, cukup lanjut.', 'Halaman ini jadi hidup karena kamu{n}.', 'Orang sepertimu yang bikin himpunan ramai{n}.', 'Aku bangga padamu{n}. Serius.', 'Kamu lebih hebat dari yang kamu kira{n}.',
	'Klikmu lembut sekali{n}.', 'Kalau ada piala pengunjung terbaik, untukmu{n}.', 'Senyummu pasti menular{n}.', 'Terima kasih sudah mampir hari ini{n}.',
];

export const STUDY: string[] = [
	'Belajar 25 menit, istirahat 5 menit. Ulangi empat kali.', 'Jelaskan materinya ke temanmu. Kalau lancar, kamu paham.', 'Tulis galatnya di mesin pencari apa adanya.', 'Ketik ulang contoh kodenya, jangan disalin.',
	'Tidur cukup itu bagian dari belajar.', 'Mulai dari soal termudah supaya mesinnya panas.', 'Catat pertanyaanmu, tanyakan di kelas berikutnya.', 'Simpan pekerjaanmu di dua tempat.',
	'Baca pesan galat dari baris paling atas.', 'Satu fungsi, satu tugas. Berlaku juga untuk jadwalmu.', 'Matikan notifikasi satu jam saja.', 'Ulangi materi hari ini sebelum tidur, lima menit cukup.',
	'Gambar alurnya di kertas sebelum menulis kode.', 'Belajar bareng, tapi bawa pertanyaan masing-masing.',
];

/** text = pengakuan Enco; wish = tombol untuk memintanya berubah ke watak ini; reply = jawabannya. */
export const TRAIT_TALK: Record<Trait, { text: string[]; wish: string; reply: string; moves: EncoMoveId[] }> = {
	cheerful: { text: ['Sejak kenal kamu, aku jadi ceria terus.', 'Hari-hari ini aku gampang joget. Karena kamu?'], wish: 'Lebih ceria', reply: 'Siap! Musik, mulai!', moves: ['joy', 'dance', 'cheer'] },
	playful: { text: ['Kata orang aku makin usil. Kamu yang mengajari.', 'Aku jadi suka iseng. Maaf, tidak menyesal.'], wish: 'Lebih usil', reply: 'Hehe. Kamu yang minta, ya.', moves: ['laugh', 'peekFingers', 'flip'] },
	calm: { text: ['Aku jadi kalem kalau di dekatmu.', 'Belakangan aku lebih suka duduk tenang.'], wish: 'Lebih kalem', reply: 'Baik. Pelan-pelan, ya.', moves: ['meditate', 'crossLegs', 'drink'] },
	curious: { text: ['Aku jadi kepo. Kamu sering menunjukkan hal baru.', 'Banyak yang ingin kutanyakan akhir-akhir ini.'], wish: 'Lebih kepo', reply: 'Itu apa? Yang ini apa?', moves: ['inspect', 'lookDown', 'think'] },
	diligent: { text: ['Aku ketularan rajin dari kamu.', 'Sekarang aku suka baca. Kamu juga, kan?'], wish: 'Lebih rajin', reply: 'Oke, aku buka laptop dulu.', moves: ['type', 'book', 'pushup'] },
};
