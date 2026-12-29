import { SEASON_IDS } from './seasons';
import { z } from 'zod';
import { ENCO_GAITS, ENCO_MOVE_IDS } from './enco-moves';
import { PLAY_KINDS, TAP_ACTIONS } from './enco-play';
import { MASCOT_ACTIVITIES } from './mascot-facts';
import { PICK_KINDS, PICK_REASONS, SUGGEST_PACES } from './mascot-picks';
import { ART_IMAGE, clockMinutes, ENCO_MODES, PLACES, POSES, ROOMS, TIMES } from './world';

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
	/** Saat ditekan: bermain dengan pengunjung, atau membuka chat. `kinds` = kelompok mainnya. */
	play: z.object({
		tap: z.enum(TAP_ACTIONS),
		kinds: z.array(z.enum(PLAY_KINDS)).max(PLAY_KINDS.length).transform((v) => Array.from(new Set(v))),
	}),
	/** Rekomendasi isi situs untuk tiap pengunjung, dan saran kerja di dashboard */
	suggest: z.object({
		enabled: z.boolean(),
		dashboard: z.boolean(),
		pace: z.enum(SUGGEST_PACES),
		kinds: z.array(z.enum(PICK_KINDS)).max(PICK_KINDS.length).transform((v) => Array.from(new Set(v))),
		reasons: z.array(z.enum(PICK_REASONS)).max(PICK_REASONS.length).transform((v) => Array.from(new Set(v))),
	}),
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
	/** Adegan buatan pengurus, dimainkan di sela adegan yang dirangkai Enco sendiri */
	scenes: z
		.array(
			z.object({
				title: text(60).min(1, 'Beri nama adegannya'),
				topic: z.enum(['all', 'general', 'news', 'store', 'gallery', 'works', 'events', 'campus', 'organization', 'dashboard']),
				gait: z.enum(ENCO_GAITS),
				enabled: z.boolean(),
				steps: z.array(z.object({ move: z.enum(ENCO_MOVE_IDS), text: text(120) })).min(1).max(6),
			}),
		)
		.max(40)
		.default([]),
});

/** Halaman yang dilihat pengunjung saat mode maintenance menyala. Saklarnya sendiri ada di pengaturan umum. */
export const maintenanceSchema = z.object({
	title: text(60).min(1, 'Judul belum diisi'),
	text: text(200),
	/** Game lari Enco */
	game: z.boolean(),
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

/* ---------- Ilustrasi ---------- */

const artImage = z.string().trim().max(300).refine((v) => v === '' || ART_IMAGE.test(v), 'Unggah gambarnya dari halaman Ilustrasi');
const flag = z.boolean();

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Jam harus berformat 05:30');

/** Sebelum v4.108.0 hanya menyala atau mati */
const encoMode = z.preprocess((v) => (v === true ? 'move' : v === false ? 'off' : v ?? 'move'), z.enum(ENCO_MODES));

export const skySchema = z.object({
	/** clock = mengikuti jam di perangkat pengunjung; theme = siang di tema terang, malam di tema gelap; selain itu suasananya tetap */
	mode: z.enum(['clock', 'theme', ...TIMES]),
	/** Jam mulai tiap suasana */
	starts: z
		.object({ morning: clock, day: clock, evening: clock, night: clock })
		.refine((s) => TIMES.every((t, i) => !i || clockMinutes(s[t]) > clockMinutes(s[TIMES[i - 1]])), 'Jam harus berurutan: pagi, siang, sore, lalu malam'),
	/** Pengunjung boleh menekan matahari atau bulan untuk melihat suasana lain */
	pick: flag,
});

export const openingSchema = z.object({
	/** Animasi pembuka saat situs utama dibuka dari luar */
	enabled: flag,
	/** Saat halaman dimuat ulang atau dibuka lagi dalam 30 menit */
	reload: z.enum(['short', 'full', 'off']),
	title: text(32).min(2, 'Tulis namanya'),
	line: text(60),
	/** Kapan Enco lewat di pembuka: selalu, hanya saat situs dibuka, atau tidak pernah */
	encoShow: z.enum(['always', 'first', 'off']).default('always'),
	/** Pemandangan dari kiri ke kanan; di HP yang tengah saja yang terlihat */
	places: z.array(z.enum(PLACES)).length(5, 'Pilih lima tempat'),
});

export const emblemSchema = z.object({
	/** model = lambang 3D; parts = lambang datar dengan bagian yang menyala; classic = kartu sebelum ada ilustrasi */
	style: z.enum(['model', 'parts', 'classic']),
	/** Berayun pelan saat tidak disentuh */
	sway: flag,
	/** Tombol untuk melepas bagian-bagiannya */
	explode: flag,
});

export const historySchema = z.object({
	/** scene = peta kampus berjalan; classic = pohon sejarah sebelum ada ilustrasi */
	style: z.enum(['scene', 'classic']),
	/** Bentuk yang bisa dipilih pengunjung; yang pertama langsung terbuka */
	modes: z.array(z.enum(['walk', 'map', 'list'])).min(1, 'Pilih minimal satu bentuk').max(3).transform((v) => Array.from(new Set(v))),
	enco: encoMode,
	/** Foto ketua tiap periode, otomatis dari Kelembagaan */
	faces: z.boolean(),
	/** Tempat, catatan, dan foto tiap tahun. Nama ketua dan divisi tetap dari tab Sejarah. */
	years: z
		.array(z.object({ year: text(20).min(1), place: z.enum(PLACES), note: text(90), photo: artImage }))
		.max(60)
		.refine((v) => new Set(v.map((y) => y.year)).size === v.length, 'Tahun tidak boleh ganda'),
});

export const visionArtSchema = z.object({
	/** campus = satu pemandangan kampus, satu tempat tiap misi; bentuk lain memakai foto atau mading */
	style: z.enum(['campus', 'photos', 'board', 'tour', 'classic']),
	enco: encoMode,
	/** Foto besar di belakang visi; kosong = foto bawaan */
	cover: artImage,
	coverPose: z.enum(POSES),
	/** Satu isian per poin misi, sesuai urutannya. Kalimat misi tetap dari tab Visi & Misi. */
	items: z
		.array(z.object({ title: text(40), photo: artImage, caption: text(60), pose: z.enum(POSES), /** Enco lain di tempat yang sama */ friends: z.array(z.enum(POSES)).max(2).default([]), place: z.enum(PLACES), /** Gambar sendiri menggantikan pemandangan tempatnya */ image: artImage.default('') }))
		.max(12),
});

export const teamSchema = z.object({
	/** Bentuk yang terbuka lebih dulu */
	style: z.enum(['building', 'group', 'cards', 'chart', 'classic']),
	/** Bentuk yang bisa dipilih pengunjung, sesuai urutannya */
	views: z.array(z.enum(['building', 'group', 'cards', 'chart'])).max(4).transform((v) => Array.from(new Set(v))),
	/** Logo divisi di dinding ruang */
	logos: flag,
	/** Pilihan periode untuk pengunjung */
	periods: flag,
	/** Ruang tiap divisi; divisi yang tidak ada di sini dicocokkan dari namanya */
	rooms: z.array(z.object({ division: text(80).min(1), room: z.enum(ROOMS), /** Latar ruang sendiri */ image: artImage.default('') })).max(40),
});

export const pageArtSchema = z.object({
	/** scene = kepala halaman bergambar; plain = kepala halaman tanpa gambar */
	style: z.enum(['scene', 'plain']),
	place: z.enum(PLACES),
	pose: z.enum(POSES),
	enco: encoMode,
	/** Gambar sendiri menggantikan pemandangan kampus */
	image: artImage,
});

const date = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, 'Isi tanggalnya').refine((v) => new Date(v).toJSON()?.startsWith(v) ?? false, 'Tanggal itu tidak ada di kalender');
const range = { from: date, to: date };
const ordered = (v: { from: string; to: string }) => v.from <= v.to && Date.parse(v.to) - Date.parse(v.from) <= 62 * 86_400_000;
const RANGE_NOTE = 'Tanggal selesai harus sesudah tanggal mulai, paling lama dua bulan';
const season = z.enum(SEASON_IDS);

export const seasonsSchema = z.object({
	/** auto = mengikuti kalender hari besar; fixed = satu tema terus-menerus */
	mode: z.enum(['auto', 'fixed', 'off']),
	fixed: season,
	/** Topi Enco sesuai temanya */
	hats: flag,
	/** Butiran melayang dan kembang api */
	bits: flag,
	/** Hari yang tidak dirayakan di situs ini */
	hidden: z.array(season).max(SEASON_IDS.length).transform((v) => Array.from(new Set(v))),
	/** Tanggal pengganti untuk tahun yang disebut */
	dates: z.array(z.object({ id: season, ...range }).refine(ordered, RANGE_NOTE)).max(60),
	/** Hari buatan pengurus, memakai hiasan dari tema yang ada */
	own: z.array(z.object({ title: text(60).min(1, 'Beri nama harinya'), ...range, theme: season }).refine(ordered, RANGE_NOTE)).max(40),
});

const link = z.object({ label: text(80).min(1), href: text(300).refine(isSafeUiHref, 'Tautan harus diawali /, #, atau https://') });

/** Panduan calon mahasiswa. Isian kosong berarti memakai kalimat yang disusun otomatis dari data prodi. */
export const guideSchema = z.object({
	enco: encoMode,
	title: text(120),
	line: text(240),
	intro: text(700),
	/** Angka otomatis yang disembunyikan, menurut keterangannya */
	hiddenFacts: names,
	/** Angka atau fakta tambahan */
	facts: z.array(z.object({ value: text(24).min(1), label: text(60).min(1) })).max(6),
	/** Bagian sesuai urutan tampilnya. Bagian otomatis yang belum ada di sini muncul di akhir. */
	blocks: z
		.array(
			z.object({
				id: z.string().regex(/^[a-z0-9-]{1,40}$/),
				visible: flag,
				heading: text(140),
				text: text(3000),
				/** Satu butir satu baris; kosong = butir otomatis */
				items: z.array(text(300).min(1)).max(40),
				/** Tambahan di samping tautan otomatis */
				links: z.array(link).max(8),
				place: z.enum(PLACES),
				pose: z.enum(POSES),
				image: artImage,
			}),
		)
		.max(24)
		.refine((v) => new Set(v.map((b) => b.id)).size === v.length, 'Bagian tidak boleh ganda'),
});

export const UI_SECTION_SCHEMAS = {
	display: displaySchema,
	hero: heroSchema,
	structure: structureSchema,
	profile: profileSchema,
	mascot: mascotSchema,
	decor: decorSchema,
	maintenance: maintenanceSchema,
	sky: skySchema,
	seasons: seasonsSchema,
	opening: openingSchema,
	emblem: emblemSchema,
	history: historySchema,
	vision: visionArtSchema,
	team: teamSchema,
	guide: guideSchema,
	page_news: pageArtSchema,
	page_gallery: pageArtSchema,
	page_events: pageArtSchema,
	page_works: pageArtSchema,
	page_store: pageArtSchema,
	page_prodi: pageArtSchema,
	page_guide: pageArtSchema,
	page_profile: pageArtSchema,
	page_organization: pageArtSchema,
	page_communities: pageArtSchema,
	page_instagram: pageArtSchema,
	page_youtube: pageArtSchema,
} as const;
