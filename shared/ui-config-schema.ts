import { z } from 'zod';
import { MASCOT_ACTIVITIES } from './mascot-facts';

/**
 * Validasi pengaturan tampilan. Hanya untuk server dan editor dashboard:
 * halaman publik memakai shared/ui-config.ts agar zod tidak ikut diunduh pengunjung.
 */

const text = (max: number) => z.string().trim().max(max);
const unique = (items: string[]) => Array.from(new Set(items));
const names = z.array(text(80).min(1)).max(40).transform(unique);

/** Tautan di dalam situs (`/berita`, `#about`) atau alamat https. Skema lain (javascript:, data:) ditolak. */
export const isSafeUiHref = (value: string): boolean =>
	/^#[A-Za-z][\w-]*$/.test(value) || /^\/(?![/\\])[^\s\\]*$/.test(value) || /^https:\/\/[^\s\\]+$/i.test(value);

export const displaySchema = z.object({
	/** classic = tampilan lama; preview = tampilan baru hanya untuk pengurus yang masuk; new = semua orang */
	version: z.enum(['classic', 'preview', 'new']),
});

export const heroSchema = z.object({
	/** Gerakan pembuka di desktop. Mati = isi hero langsung tampil. */
	intro: z.boolean(),
	/** Tinggi kotak teks di desktop, dalam persen tinggi layar pembuka */
	textTop: z.number().int().min(20).max(60),
	textAlign: z.enum(['left', 'center', 'right']),
	showTagline: z.boolean(),
	showDescription: z.boolean(),
	showStats: z.boolean(),
	showScrollHint: z.boolean(),
	/** Jeda antar gambar di HP (detik) */
	slideSeconds: z.number().min(2).max(15),
	buttons: z
		.array(
			z.object({
				label: text(40).min(1),
				/** Kosong = sama dengan label desktop */
				mobileLabel: text(40).default(''),
				href: text(300).refine(isSafeUiHref, 'Tautan harus diawali /, #, atau https://'),
				visible: z.boolean(),
			}),
		)
		.max(3),
});

export const structureSchema = z.object({
	/** classic = halaman Kelembagaan sebelum tampilan baru; bentuk lain di bawah hanya berlaku untuk 'new' */
	style: z.enum(['classic', 'new']).default('classic'),
	/** Bentuk yang dibuka pertama kali */
	defaultView: z.enum(['cards', 'chart', 'list']),
	/** Bentuk yang boleh dipilih pengunjung */
	views: z.array(z.enum(['cards', 'chart', 'list'])).min(1).max(3).transform((v) => Array.from(new Set(v))),
	/** tabs = satu kelompok sekali tampil; stacked = semua kelompok berurutan ke bawah */
	grouping: z.enum(['tabs', 'stacked']),
	/** Kartu ketua dibuat lebih besar atau sama dengan yang lain */
	leaderSize: z.enum(['large', 'equal']),
	photoShape: z.enum(['portrait', 'square', 'round']),
	columnsDesktop: z.number().int().min(3).max(6),
	columnsMobile: z.number().int().min(1).max(2),
	/** Kosong = periode terbaru */
	defaultPeriod: text(20),
	showPeriodPicker: z.boolean(),
	showSearch: z.boolean(),
	showDivisionInfo: z.boolean(),
	useDivisionColors: z.boolean(),
	/** Urutan kelompok memakai label divisi. Kosong = urutan di tab Divisi. */
	groupOrder: names,
	hiddenGroups: names,
	/** Isi ringkasan di beranda */
	homeContent: z.enum(['leaders', 'heads', 'full']),
});

export const profileSchema = z.object({
	/** classic = halaman Profil sebelum tampilan baru */
	style: z.enum(['classic', 'new']).default('classic'),
	sections: z
		.array(z.object({ id: z.enum(['video', 'about', 'story', 'history', 'philosophy']), visible: z.boolean() }))
		.max(5)
		.refine((v) => new Set(v.map((s) => s.id)).size === v.length, 'Bagian tidak boleh ganda'),
	/** Tonggak cerita; kosong = tidak ditampilkan */
	stories: z.array(z.object({ year: text(20).min(1), title: text(120).min(1), body: text(1200) })).max(12),
	historyOrder: z.enum(['oldest', 'newest']),
	historyLayout: z.enum(['timeline', 'list']),
	highlightNewDivisions: z.boolean(),
});

const sentences = z.array(text(120).min(1)).max(12);

export const mascotSchema = z.object({
	enabled: z.boolean(),
	/** free = berjalan sendiri; still = berdiri di tempat dan tetap menyapa bila ditekan */
	behavior: z.enum(['free', 'still']),
	size: z.enum(['small', 'medium', 'large']),
	look: z.enum(['smooth', 'pixel']),
	/** Berbicara sendiri tanpa ditekan */
	speech: z.boolean(),
	showOnMobile: z.boolean(),
	showInDashboard: z.boolean(),
	/** Seberapa sering dan cepat Enco berganti kegiatan */
	energy: z.enum(['calm', 'normal', 'lively']),
	/** Kegiatan yang boleh dilakukan sendiri */
	activities: z.array(z.enum(MASCOT_ACTIVITIES)).max(MASCOT_ACTIVITIES.length).transform((v) => Array.from(new Set(v))),
	/** Menanggapi yang dilakukan pengunjung: mencari, mengisi formulir, menyalin, berganti tema */
	reacts: z.boolean(),
	/** Kalimat per jenis halaman; kosong = memakai kalimat umum. Boleh memakai penanda seperti {berita}. */
	messages: z.object({
		greetings: sentences,
		general: sentences,
		news: sentences,
		store: sentences,
		gallery: sentences,
		works: sentences,
		events: sentences,
		campus: sentences,
		organization: sentences,
		dashboard: sentences,
	}),
});

export const decorSchema = z.object({
	/** Potongan kampus di samping judul bagian */
	campusHeadings: z.boolean(),
	/** Siluet kampus di dasar footer */
	campusFooter: z.boolean(),
	/** Nama menu di samping ikon pada menu HP */
	menuLabels: z.boolean(),
	/** Tombol cari di header */
	search: z.boolean(),
});

export const UI_SECTION_SCHEMAS = {
	display: displaySchema,
	hero: heroSchema,
	structure: structureSchema,
	profile: profileSchema,
	mascot: mascotSchema,
	decor: decorSchema,
} as const;
