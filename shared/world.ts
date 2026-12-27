/**
 * Dunia ilustrasi situs: daftar tempat, gaya Enco, ruang divisi, dan halaman yang memakainya.
 * Dipakai halaman publik, dashboard, dan validasi server. Gambarnya ada di client/src/revamp/world/img.
 */
export const PLACES = [
	'villa', 'gate', 'saintek', 'garden', 'mosque', 'flags', 'rektorat', 'laptop', 'hall', 'bazaar',
	'court', 'stage', 'arena', 'store', 'board', 'gallery', 'studio', 'photospot', 'path',
] as const;
export type Place = (typeof PLACES)[number];

export const PLACE_LABEL: Record<Place, string> = {
	villa: 'Vila kayu',
	gate: 'Gerbang UIN',
	saintek: 'Gedung Saintek',
	garden: 'Taman dan kolam',
	mosque: 'Masjid',
	flags: 'Tugu bendera divisi',
	rektorat: 'Rektorat dan menara',
	laptop: 'Laptop raksasa',
	hall: 'Aula musyawarah',
	bazaar: 'Bazar',
	court: 'Lapangan olahraga',
	stage: 'Panggung acara',
	arena: 'Arena robot',
	store: 'Encoder Store',
	board: 'Papan berita',
	gallery: 'Pameran foto',
	studio: 'Studio video',
	photospot: 'Pojok foto',
	path: 'Jalan kampus',
};

/** Suasana satu hari. Urutannya sama dengan urutan jamnya. */
export const TIMES = ['morning', 'day', 'evening', 'night'] as const;
export type Time = (typeof TIMES)[number];
export const TIME_LABEL: Record<Time, string> = { morning: 'Pagi', day: 'Siang', evening: 'Sore', night: 'Malam' };

/** Jam `HH:MM` menjadi menit sejak tengah malam. */
export const clockMinutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** Suasana pada menit tertentu; sebelum jam pagi masih dihitung malam. */
export function timeAt(minutes: number, starts: Record<Time, string>): Time {
	let now: Time = 'night';
	for (const time of TIMES) if (minutes >= clockMinutes(starts[time])) now = time;
	return now;
}

export const POSES = ['wave', 'point', 'cheer', 'read', 'laptop', 'think', 'photo', 'flag', 'salute', 'study', 'work', 'carry', 'selfie', 'announce', 'trophy', 'dance', 'drink', 'balloon', 'iceCream', 'guitar', 'lounge', 'whistle', 'lean', 'none'] as const;
export type Pose = (typeof POSES)[number];

export const POSE_LABEL: Record<Pose, string> = {
	wave: 'Melambai',
	point: 'Menunjuk',
	cheer: 'Bersorak',
	read: 'Membaca',
	laptop: 'Memegang laptop',
	think: 'Berpikir',
	photo: 'Memotret',
	flag: 'Membawa bendera',
	salute: 'Hormat',
	study: 'Belajar',
	work: 'Mengetik',
	carry: 'Mengangkat paket',
	selfie: 'Swafoto',
	announce: 'Memakai megafon',
	trophy: 'Mengangkat piala',
	dance: 'Berjoget',
	drink: 'Minum teh',
	balloon: 'Memegang balon',
	iceCream: 'Makan es krim',
	guitar: 'Memetik gitar',
	lounge: 'Tengkurap santai',
	whistle: 'Bersiul',
	lean: 'Bersandar',
	none: 'Tanpa Enco',
};

/** Enco di dalam satu ilustrasi: bergerak, diam, atau tidak ada. */
export const ENCO_MODES = ['move', 'still', 'off'] as const;
export type EncoMode = (typeof ENCO_MODES)[number];
/** Kepengurusan selalu ditemani Enco. */
export const ENCO_ALWAYS = 'page_organization';

export const ROOMS = ['bph', 'intelektual', 'medinfo', 'humas', 'religius', 'senor', 'techno'] as const;
export type Room = (typeof ROOMS)[number];

export const ROOM_LABEL: Record<Room, string> = {
	bph: 'Ruang rapat',
	intelektual: 'Perpustakaan',
	medinfo: 'Studio media',
	humas: 'Ruang tamu',
	religius: 'Musala',
	senor: 'Sanggar seni dan olahraga',
	techno: 'Bengkel usaha',
};
export const ROOM_COLOR: Record<Room, string> = {
	bph: '#1D4F9E',
	intelektual: '#1B5FA8',
	medinfo: '#19728A',
	humas: '#6F3486',
	religius: '#2E6B45',
	senor: '#A85A1C',
	techno: '#463A8C',
};

const ROOM_WORDS: [Room, RegExp][] = [
	['bph', /\bbph\b|pengurus harian|\binti\b/],
	['medinfo', /medinfo|media|informasi|multimedia/],
	['humas', /public relation|humas|hubungan|kemitraan/],
	['religius', /religi|agama|kerohanian|rohani|dakwah/],
	['senor', /senor|seni|olahraga|sport/],
	['techno', /techno|usaha|bisnis|ekonomi|kewirausahaan/],
	['intelektual', /intel|akademik|pendidikan|keilmuan|riset|program/],
];

/** Divisi himpunan pusat yang logonya sudah tersedia. */
const LOGO_NAMES: Record<string, Room> = {
	bph: 'bph', intelektual: 'intelektual', medinfo: 'medinfo', 'public relation': 'humas', religius: 'religius', senor: 'senor', technopreneurship: 'techno',
};
export const defaultLogo = (label: string): Room | undefined => LOGO_NAMES[label.trim().toLowerCase()];

/** Ruang yang cocok dengan nama divisi; nama yang tidak dikenal digilir menurut urutannya. */
export function guessRoom(label: string, index: number): Room {
	const name = label.toLowerCase();
	return ROOM_WORDS.find(([, words]) => words.test(name))?.[0] ?? ROOMS[index % ROOMS.length];
}

/** Halaman dengan kepala bergambar. Kuncinya nama bagian di `settings.uiConfig`. */
export const PAGE_ART = {
	page_news: 'Berita',
	page_gallery: 'Galeri',
	page_events: 'Event',
	page_works: 'Karya Mahasiswa',
	page_store: 'Toko',
	page_prodi: 'Prodi',
	page_guide: 'Panduan calon mahasiswa',
	page_profile: 'Profil',
	page_organization: 'Kelembagaan',
	page_communities: 'Komunitas',
	page_instagram: 'Instagram',
	page_youtube: 'YouTube',
} as const;
export type PageArt = keyof typeof PAGE_ART;

/** Gambar ilustrasi hanya boleh berasal dari unggahan ilustrasi situs ini sendiri. */
export const ART_IMAGE = /^\/uploads\/(?:community\/[\w-]+\/)?ilustrasi\/[\w.-]+\.webp(?:\?v=\d+)?$/;

/** Alamat gambar unggahan di dalam satu bagian pengaturan. */
export function artImages(value: unknown): string[] {
	if (typeof value === 'string') return ART_IMAGE.test(value) ? [value] : [];
	if (value && typeof value === 'object') return Object.values(value).flatMap(artImages);
	return [];
}
