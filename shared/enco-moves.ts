/**
 * Gerakan yang bisa dirangkai menjadi adegan Enco, oleh mesin adegan (client/src/revamp/mascot/scenes.ts) maupun
 * pengurus di dashboard. Pose dan bendanya sudah berpasangan, jadi rangkaian apa pun tetap wajar dilihat.
 */
import type { MascotActivity } from './mascot-facts';

interface Move {
	label: string;
	pose: string;
	/** Benda yang dipegang; harus cocok dengan posenya */
	prop?: string;
	/** Lamanya dalam detik */
	time: number;
	group: MascotActivity;
	/** Butir kecil yang keluar: bentuk, warna, banyaknya */
	bits?: [string, string, number];
	flash?: true;
}

const ORANGE = '#FF8A54';
const BLUE = '#48BEF4';

export const ENCO_MOVES = {
	wave: { label: 'Melambai', pose: 'lambai', time: 1.8, group: 'sit' },
	hello: { label: 'Menyapa dua tangan', pose: 'halo', time: 1.8, group: 'sit' },
	think: { label: 'Berpikir', pose: 'pikir', time: 2.6, group: 'sit' },
	puzzled: { label: 'Bingung', pose: 'bingung', time: 2.2, group: 'sit' },
	shrug: { label: 'Mengangkat bahu', pose: 'angkatBahu', time: 1.6, group: 'sit' },
	surprised: { label: 'Kaget', pose: 'kaget', time: 0.8, group: 'play', bits: ['seru', ORANGE, 1] },
	cheer: { label: 'Bersorak', pose: 'sorak', time: 2, group: 'dance', bits: ['bintang', ORANGE, 4] },
	dance: { label: 'Berjoget', pose: 'joget', time: 3.6, group: 'dance', bits: ['nada', BLUE, 2] },
	clap: { label: 'Bertepuk tangan', pose: 'tepuk', time: 1.8, group: 'sit' },
	salute: { label: 'Hormat', pose: 'hormat', time: 1.4, group: 'sit' },
	pointUp: { label: 'Menunjuk ke atas', pose: 'tunjukAtas', time: 1.8, group: 'sit' },
	pointDown: { label: 'Menunjuk ke bawah', pose: 'tunjukBawah', time: 1.8, group: 'sit' },
	talk: { label: 'Berbicara', pose: 'bicara', time: 2.6, group: 'talk' },
	type: { label: 'Mengetik di laptop', pose: 'ketik', prop: 'laptop', time: 5, group: 'work' },
	sit: { label: 'Duduk santai', pose: 'duduk', time: 5, group: 'sit' },
	peek: { label: 'Menengok', pose: 'intip', time: 1.6, group: 'sit' },
	newspaper: { label: 'Membaca koran', pose: 'baca', prop: 'koran', time: 4.5, group: 'work' },
	book: { label: 'Membaca buku', pose: 'baca', prop: 'buku', time: 4.5, group: 'work' },
	box: { label: 'Mengangkat kardus', pose: 'angkut', prop: 'kardus', time: 2.8, group: 'work' },
	bag: { label: 'Membawa tas belanja', pose: 'angkut', prop: 'tas', time: 2.8, group: 'work' },
	letter: { label: 'Membawa surat', pose: 'angkut', prop: 'amplop', time: 2.6, group: 'work' },
	photo: { label: 'Memotret', pose: 'potret', prop: 'kamera', time: 2.4, group: 'work', flash: true },
	sad: { label: 'Sedih', pose: 'sedih', time: 2.2, group: 'play' },
	shy: { label: 'Malu', pose: 'malu', time: 1.9, group: 'play' },
	proud: { label: 'Bertolak pinggang', pose: 'kacak', time: 1.8, group: 'sit' },
	stretch: { label: 'Meregangkan badan', pose: 'regang', time: 2, group: 'sit' },
	inspect: { label: 'Memeriksa dengan kaca pembesar', pose: 'teropong', prop: 'kaca', time: 3.4, group: 'play' },
	announce: { label: 'Mengumumkan dengan megafon', pose: 'umumkan', prop: 'megafon', time: 3, group: 'news' },
	trophy: { label: 'Mengangkat piala', pose: 'juara', prop: 'piala', time: 2.6, group: 'play', bits: ['bintang', ORANGE, 4] },
	flag: { label: 'Mengibarkan bendera', pose: 'kibar', prop: 'bendera', time: 4, group: 'dance' },
	drink: { label: 'Minum teh hangat', pose: 'minum', prop: 'gelas', time: 5, group: 'sit' },
	juggle: { label: 'Menimang bola', pose: 'timang', prop: 'bola', time: 4.6, group: 'play' },
	laugh: { label: 'Tertawa', pose: 'ketawa', time: 1.9, group: 'play' },
	yawn: { label: 'Menguap', pose: 'menguap', time: 2.2, group: 'sleep' },
	exercise: { label: 'Senam', pose: 'senam', time: 3.4, group: 'dance' },
	dizzy: { label: 'Pusing', pose: 'pusing', time: 2.2, group: 'play' },
	spin: { label: 'Berputar', pose: 'berputar', time: 1, group: 'dance' },
	nap: { label: 'Tidur memeluk bantal', pose: 'dekap', prop: 'bantal', time: 6, group: 'sleep' },
	hug: { label: 'Mengajak berpelukan', pose: 'peluk', time: 2, group: 'sit', bits: ['hati', ORANGE, 3] },
	knock: { label: 'Mengetuk pijakan', pose: 'ketuk', time: 1.2, group: 'sit' },
	flip: { label: 'Salto', pose: 'jungkir', time: 1.35, group: 'dance' },
	robot: { label: 'Tarian robot', pose: 'robot', time: 4, group: 'dance' },
	chicken: { label: 'Tarian ayam', pose: 'ayam', time: 3.4, group: 'dance', bits: ['nada', ORANGE, 2] },
	kungfu: { label: 'Kungfu', pose: 'kungfu', time: 3.9, group: 'play' },
	statue: { label: 'Menjadi patung', pose: 'patung', time: 4.4, group: 'play' },
	mime: { label: 'Pantomim dinding kaca', pose: 'dinding', time: 3.6, group: 'play' },
	sneeze: { label: 'Bersin', pose: 'bersin', time: 1.9, group: 'play' },
	yoga: { label: 'Yoga satu kaki', pose: 'yoga', time: 4.2, group: 'dance' },
	guitar: { label: 'Main gitar bayangan', pose: 'gitar', time: 4, group: 'dance', bits: ['nada', ORANGE, 3] },
	drums: { label: 'Main drum bayangan', pose: 'drum', time: 3.6, group: 'dance', bits: ['nada', BLUE, 3] },
	conduct: { label: 'Memimpin paduan suara', pose: 'dirigen', time: 4, group: 'dance', bits: ['nada', BLUE, 3] },
	box2: { label: 'Latihan tinju', pose: 'tinju', time: 3.2, group: 'play' },
	rope: { label: 'Lompat tali', pose: 'lompatTali', time: 3.6, group: 'dance' },
	lift: { label: 'Angkat beban', pose: 'angkatBeban', time: 3.8, group: 'play' },
	swim: { label: 'Berenang di udara', pose: 'renang', time: 3.6, group: 'play' },
	dab: { label: 'Gaya dab', pose: 'dab', time: 1.5, group: 'dance' },
	ripple: { label: 'Gelombang tangan', pose: 'ombak', time: 3.4, group: 'dance' },
	meditate: { label: 'Meditasi melayang', pose: 'meditasi', time: 5, group: 'sit' },
	hero: { label: 'Gaya pahlawan', pose: 'pahlawan', time: 2.6, group: 'play' },
	phone: { label: 'Menelepon', pose: 'telepon', time: 3.2, group: 'talk' },
	selfie: { label: 'Swafoto', pose: 'swafoto', time: 2.6, group: 'work', flash: true },
	hula: { label: 'Hula hoop', pose: 'hula', time: 3.6, group: 'dance' },
	march: { label: 'Baris-berbaris di tempat', pose: 'baris', time: 3, group: 'dance' },
	dangle: { label: 'Duduk mengayun kaki', pose: 'ayunKaki', time: 5, group: 'sit' },
	lounge: { label: 'Tengkurap santai', pose: 'rebahan', time: 5, group: 'sit' },
	lookDown: { label: 'Melongok ke bawah', pose: 'longok', time: 2.8, group: 'play' },
	lean: { label: 'Bersandar', pose: 'sandar', time: 3, group: 'sit' },
	whistle: { label: 'Bersiul', pose: 'siul', time: 3.4, group: 'sit', bits: ['nada', BLUE, 2] },
	balloon: { label: 'Memegang balon', pose: 'balon', prop: 'balon', time: 4, group: 'play' },
	iceCream: { label: 'Makan es krim', pose: 'makan', prop: 'eskrim', time: 5, group: 'sit' },
	improv: { label: 'Gerak karangan sendiri', pose: 'improv', time: 6, group: 'dance', bits: ['nada', BLUE, 3] },
	strum: { label: 'Memetik gitar', pose: 'petik', prop: 'gitar', time: 5, group: 'dance', bits: ['nada', ORANGE, 3] },
	crossLegs: { label: 'Duduk bersila', pose: 'bersila', time: 5, group: 'sit' },
	stretchLegs: { label: 'Duduk selonjor', pose: 'selonjor', time: 5, group: 'sit' },
	hugKnees: { label: 'Duduk memeluk lutut', pose: 'pelukLutut', time: 5, group: 'sit' },
	crouch: { label: 'Berjongkok', pose: 'jongkok', time: 3.4, group: 'sit' },
	kneel: { label: 'Berlutut', pose: 'berlutut', time: 2.6, group: 'play', bits: ['hati', ORANGE, 2] },
	sleepSide: { label: 'Tidur miring', pose: 'tidurMiring', time: 7, group: 'sleep' },
	sleepFront: { label: 'Tidur telungkup', pose: 'tidurTengkurap', time: 7, group: 'sleep' },
	curlUp: { label: 'Tidur meringkuk', pose: 'meringkuk', time: 7, group: 'sleep' },
	nodOff: { label: 'Terkantuk-kantuk', pose: 'terkantuk', time: 5, group: 'sleep' },
	headstand: { label: 'Berdiri dengan kepala', pose: 'kepalaBerdiri', time: 3.6, group: 'dance' },
	pushup: { label: 'Push-up', pose: 'pushup', time: 3.8, group: 'dance' },
	crawl: { label: 'Merangkak', pose: 'merangkak', time: 3, group: 'play' },
	thanks: { label: 'Berterima kasih', pose: 'terimaKasih', time: 2.4, group: 'sit', bits: ['hati', ORANGE, 2] },
	bow: { label: 'Membungkuk', pose: 'terimaKasih', time: 2, group: 'sit' },
	peekFingers: { label: 'Mengintip dari sela jari', pose: 'intipJari', time: 3.4, group: 'play' },
	hot: { label: 'Kegerahan', pose: 'gerah', time: 2.6, group: 'sit' },
	cold: { label: 'Kedinginan', pose: 'kedinginan', time: 2.6, group: 'sit' },
	sulk: { label: 'Merajuk', pose: 'ngambek', time: 2.6, group: 'play' },
	whisper: { label: 'Berbisik', pose: 'bisik', time: 2.8, group: 'talk' },
	kiss: { label: 'Memberi kecup jauh', pose: 'kecup', time: 1.9, group: 'play', bits: ['hati', ORANGE, 3] },
	heart: { label: 'Menebar hati', pose: 'peluk', time: 2, group: 'play', bits: ['hati', ORANGE, 6] },
	joy: { label: 'Kegirangan', pose: 'girang', time: 2.2, group: 'dance', bits: ['bintang', ORANGE, 3] },
	jump: { label: 'Melompat-lompat', pose: 'girang', time: 2.6, group: 'dance' },
	pull: { label: 'Main tarik tambang', pose: 'tarik', time: 3, group: 'play' },
	starGaze: { label: 'Menatap langit', pose: 'bintangJatuh', time: 5, group: 'sit', bits: ['bintang', ORANGE, 2] },
} satisfies Record<string, Move>;

export type EncoMoveId = keyof typeof ENCO_MOVES;
export const ENCO_MOVE_IDS = Object.keys(ENCO_MOVES) as [EncoMoveId, ...EncoMoveId[]];
export const encoMove = (id: EncoMoveId): Move => ENCO_MOVES[id];

/** Cara Enco berpindah di awal adegan. */
export const ENCO_GAITS = ['stay', 'walk', 'slide', 'moonwalk'] as const;
export type EncoGait = (typeof ENCO_GAITS)[number];
export const ENCO_GAIT_LABEL: Record<EncoGait, string> = { stay: 'Di tempat', walk: 'Berjalan dulu', slide: 'Naik papan luncur dulu', moonwalk: 'Moonwalk dulu' };
