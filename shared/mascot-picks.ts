/** Isi situs yang boleh direkomendasikan Enco. Pilihan akhirnya dibuat di perangkat pengunjung. */
export const PICK_KINDS = ['news', 'event', 'gallery', 'work', 'product', 'scholarship', 'media'] as const;
export type PickKind = (typeof PICK_KINDS)[number];
export const PICK_KIND_LABEL: Record<PickKind, string> = { news: 'Berita', event: 'Event', gallery: 'Galeri', work: 'Karya mahasiswa', product: 'Produk toko', scholarship: 'Beasiswa dan info kampus', media: 'YouTube dan Instagram' };

export const PICK_REASONS = ['live', 'soon', 'new', 'rising', 'popular', 'hidden'] as const;
export type PickReason = (typeof PICK_REASONS)[number];
export const PICK_REASON_LABEL: Record<PickReason, [label: string, hint: string]> = {
	live: ['Sedang berlangsung', 'Event yang berjalan hari ini'],
	soon: ['Segera', 'Event yang akan datang'],
	new: ['Baru', 'Terbit belum lama ini'],
	rising: ['Naik daun', 'Pembacanya naik lebih cepat dari yang lain'],
	popular: ['Populer', 'Paling banyak dibuka dua bulan terakhir'],
	hidden: ['Jarang dilirik', 'Isinya lengkap, tetapi belum banyak yang membuka'],
};

export interface PickFacts {
	/** Kalimat pertama ringkasannya */
	gist?: string;
	place?: string;
	/** Tanggal selesai event */
	end?: string;
	photos?: number;
	/** Berapa kali dibuka, seperti yang tampil di kartunya */
	reads?: number;
	price?: number;
	stock?: number;
}
export interface MascotPick {
	id: string;
	kind: PickKind;
	title: string;
	/** Alamat di dalam situs, tanpa awalan komunitas; produk memakai slug saja karena alamat tokonya bisa diubah */
	href: string;
	reasons: PickReason[];
	tags: string[];
	/** Tanggal mulai untuk event, tanggal terbit untuk yang lain */
	at: string;
	/** Yang bisa diceritakan Enco tentang isinya, dibaca otomatis dari isinya */
	facts?: PickFacts;
}

/** Saran untuk pengurus di dashboard, hanya tentang menu yang boleh ia kerjakan. */
export interface MascotTip {
	id: string;
	/** Bagian alamat dashboard yang dibahas, misalnya "berita" */
	area: string;
	text: string;
	board?: [string, string];
	href: string;
	action: string;
}

export const SUGGEST_PACES = ['rare', 'normal', 'often'] as const;
