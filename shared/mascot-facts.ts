/** Isi situs terbaru yang boleh disebut Enco. */
export interface MascotFacts {
	news: { id: string; title: string; slug?: string; at: string } | null;
	newsCount: number;
	event: { id: string; title: string; start: string; running: boolean } | null;
	album: { id: string; title: string } | null;
	work: { title: string; slug: string } | null;
	product: { name: string; slug: string } | null;
}

/** Penanda yang boleh dipakai di kalimat Enco; diganti dengan isi situs saat diucapkan. */
export const MASCOT_PLACEHOLDERS = [
	['sapaan', 'Selamat pagi, siang, sore, atau malam'],
	['nama', 'Nama pengurus atau mahasiswa yang sedang masuk'],
	['hari', 'Nama hari ini'],
	['berita', 'Judul berita terbaru'],
	['jumlah_berita', 'Banyaknya berita'],
	['event', 'Event yang berlangsung atau terdekat'],
	['hitung_event', 'Hitung mundur event, misalnya "3 hari lagi"'],
	['galeri', 'Album galeri terbaru'],
	['karya', 'Karya mahasiswa terbaru'],
	['produk', 'Produk toko terbaru'],
	['tugas', 'Pekerjaan yang menunggu di dashboard'],
] as const;

/** Kegiatan yang bisa dimatikan satu per satu di Settings. */
export const MASCOT_ACTIVITIES = ['walk', 'sit', 'dance', 'play', 'work', 'talk', 'news', 'sleep'] as const;
export type MascotActivity = (typeof MASCOT_ACTIVITIES)[number];
