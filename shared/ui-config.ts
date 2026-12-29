// Hanya tipe: tidak ada kode zod yang ikut ke berkas halaman publik
import type { z } from 'zod';
import { ENCO_GAITS, ENCO_MOVES } from './enco-moves';
import { PLAY_KINDS, TAP_ACTIONS } from './enco-play';
import { MASCOT_ACTIVITIES } from './mascot-facts';
import { PICK_KINDS, PICK_REASONS, SUGGEST_PACES } from './mascot-picks';
import { SEASON_IDS, type SeasonId, type SeasonSettings } from './seasons';
import type { UI_SECTION_SCHEMAS } from './ui-config-schema';
import { ENCO_ALWAYS, ENCO_MODES, PLACES, POSES, ROOMS, TIMES, type EncoMode, type Place, type Pose } from './world';

/**
 * Pengaturan tampilan situs yang diubah dari dashboard (`settings.uiConfig`).
 * Setiap bagian punya izin sendiri (UI_SECTION_PERMISSION) dan disimpan terpisah,
 * jadi pengurus yang hanya boleh mengatur Kelembagaan tidak bisa menyentuh hero.
 *
 * Situs yang belum pernah menyimpan `uiConfig` memakai tampilan baru; tampilan lama dipilih di Settings, tab Tampilan.
 * Validasi ada di shared/ui-config-schema.ts.
 */
export type UiSection = keyof typeof UI_SECTION_SCHEMAS;
export type UiConfig = { [K in UiSection]: z.output<(typeof UI_SECTION_SCHEMAS)[K]> } & { seasons: Pick<SeasonSettings, 'graduations'> };

/** Boleh mengatur semua ilustrasi dan mengunggah gambarnya. */
export const ART_PERMISSION = 'ilustrasi.edit';

/**
 * Izin yang diperiksa SERVER saat menyimpan (cukup salah satu); dashboard memakai peta yang sama untuk menampilkan editor.
 * Ilustrasi juga boleh diatur oleh pengelola halamannya sendiri.
 */
export const UI_SECTION_PERMISSION: Record<UiSection, readonly string[]> = {
	display: ['home_settings.edit'],
	hero: ['home_settings.edit'],
	structure: ['kelembagaan.edit'],
	profile: ['profil.edit'],
	mascot: ['home_settings.edit'],
	decor: ['home_settings.edit'],
	maintenance: ['home_settings.edit'],
	sky: [ART_PERMISSION, 'home_settings.edit'],
	seasons: [ART_PERMISSION, 'home_settings.edit'],
	opening: [ART_PERMISSION, 'home_settings.edit'],
	emblem: [ART_PERMISSION, 'profil.edit'],
	history: [ART_PERMISSION, 'profil.edit'],
	vision: [ART_PERMISSION, 'kelembagaan.edit'],
	team: [ART_PERMISSION, 'kelembagaan.edit'],
	guide: [ART_PERMISSION, 'prodi.edit'],
	page_news: [ART_PERMISSION, 'home_settings.edit'],
	page_gallery: [ART_PERMISSION, 'home_settings.edit'],
	page_events: [ART_PERMISSION, 'home_settings.edit'],
	page_works: [ART_PERMISSION, 'karya.manage'],
	page_store: [ART_PERMISSION, 'toko.manage'],
	page_prodi: [ART_PERMISSION, 'prodi.edit'],
	page_guide: [ART_PERMISSION, 'prodi.edit'],
	page_profile: [ART_PERMISSION, 'profil.edit'],
	page_organization: [ART_PERMISSION, 'kelembagaan.edit'],
	page_communities: [ART_PERMISSION, 'home_settings.edit'],
	page_instagram: [ART_PERMISSION, 'home_settings.edit'],
	page_youtube: [ART_PERMISSION, 'home_settings.edit'],
};

/** Bagian ilustrasi, sesuai urutan di dashboard. */
export const ART_SECTIONS = [
	'seasons', 'opening', 'sky', 'emblem', 'history', 'vision', 'team', 'guide',
	'page_news', 'page_gallery', 'page_events', 'page_works', 'page_store', 'page_prodi', 'page_guide', 'page_profile', 'page_organization', 'page_communities', 'page_instagram', 'page_youtube',
] as const satisfies readonly UiSection[];
export type ArtSection = (typeof ART_SECTIONS)[number];
export const isArtSection = (value: string): value is ArtSection => (ART_SECTIONS as readonly string[]).includes(value);

const pageArt = (place: Place, pose: Pose): UiConfig['page_news'] => ({ style: 'scene', place, pose, enco: 'move', image: '' });
const year = (value: string, place: Place, note = '') => ({ year: value, place, note, photo: '' });

export const DEFAULT_UI_CONFIG: UiConfig = {
	display: { version: 'new' },
	hero: {
		intro: true,
		textTop: 35,
		textAlign: 'center',
		showTagline: true,
		showDescription: true,
		showStats: true,
		showScrollHint: true,
		slideSeconds: 3,
		buttons: [
			{ label: 'Tentang Kami', mobileLabel: '', href: '#about', visible: true },
			{ label: 'Lihat Berita', mobileLabel: 'Berita Terbaru', href: '#berita', visible: true },
		],
	},
	structure: {
		style: 'classic',
		defaultView: 'cards',
		views: ['cards', 'chart', 'list'],
		grouping: 'tabs',
		leaderSize: 'large',
		photoShape: 'portrait',
		columnsDesktop: 4,
		columnsMobile: 2,
		defaultPeriod: '',
		showPeriodPicker: true,
		showSearch: true,
		showDivisionInfo: true,
		useDivisionColors: false,
		groupOrder: [],
		hiddenGroups: [],
		homeContent: 'heads',
	},
	profile: {
		style: 'classic',
		sections: [
			{ id: 'video', visible: true },
			{ id: 'about', visible: true },
			{ id: 'story', visible: true },
			{ id: 'history', visible: true },
			{ id: 'philosophy', visible: true },
		],
		stories: [],
		historyOrder: 'oldest',
		historyLayout: 'timeline',
		highlightNewDivisions: true,
	},
	mascot: {
		enabled: true,
		behavior: 'free',
		size: 'medium',
		look: 'smooth',
		speech: true,
		showOnMobile: true,
		showInDashboard: true,
		energy: 'normal',
		activities: [...MASCOT_ACTIVITIES],
		reacts: true,
		play: { tap: 'play', kinds: [...PLAY_KINDS] },
		suggest: { enabled: true, dashboard: true, pace: 'normal', kinds: [...PICK_KINDS], reasons: [...PICK_REASONS] },
		messages: {
			greetings: ['{sapaan}! Aku Enco.', '{sapaan}, {nama}!', 'Hai, selamat datang!', 'Salam Satu Saudara Informatika!'],
			general: ['Seret aku ke mana saja, nanti aku diam di situ.', 'Kalau didiamkan, aku ketiduran.', 'Selamat hari {hari}!', 'Tekan aku, kita main.'],
			news: ['Aku lagi baca kabar terbaru.', 'Sudah ada {jumlah_berita} berita di sini.', 'Satu berita lagi, lalu istirahat.'],
			store: ['Mau lihat merchandise?', 'Pesananmu kubantu angkat.', '{produk} baru masuk, lho.'],
			gallery: ['Senyum! Satu, dua, tiga.', 'Fotonya bagus-bagus.'],
			works: ['Karya temanmu keren-keren.', 'Sudah lihat {karya}?'],
			events: ['{event}: {hitung_event}.', 'Jangan sampai ketinggalan acaranya.'],
			campus: ['Kampus kita di Malang, sejuk.', 'Buka tiap kelompok untuk lihat dosennya.'],
			organization: ['Ini rumahnya para Pengurus.', 'Sudah ketemu namamu?'],
			dashboard: ['Semangat, {nama}!', 'Masih ada {tugas}.', 'Jangan lupa istirahat.'],
		},
		scenes: [],
	},
	decor: { campusHeadings: true, campusFooter: true, menuLabels: true, search: true },
	maintenance: { title: 'Situs sedang diperbarui', text: 'Kami kembali sebentar lagi. Sambil menunggu, bantu Enco lari keliling kampus.', game: true },
	sky: { mode: 'clock', starts: { morning: '04:30', day: '10:00', evening: '15:00', night: '18:00' }, pick: true },
	seasons: { mode: 'auto', fixed: 'tahunbaru', hats: true, bits: true, hidden: ['valentine', 'halloween'], dates: [], own: [] },
	opening: { enabled: true, reload: 'short', title: 'Himatif Encoder', line: 'Teknik Informatika UIN Malang', encoShow: 'always', places: ['mosque', 'saintek', 'rektorat', 'gate', 'store'] },
	emblem: { style: 'model', sway: true, explode: true },
	history: {
		style: 'scene',
		modes: ['walk', 'list'],
		enco: 'move',
		faces: true,
		years: [
			year('2013', 'villa', 'Berdiri 18 Mei di Pasuruan'),
			year('2014', 'gate'),
			year('2015', 'saintek'),
			year('2016', 'garden'),
			year('2017', 'mosque'),
			year('2018', 'flags', 'Nama divisi mulai tetap'),
			year('2019', 'rektorat'),
			year('2020', 'laptop'),
			year('2021', 'hall', 'MUBES: Jurusan jadi Program Studi, lambang diperbarui'),
			year('2022', 'gallery'),
			year('2023', 'court'),
			year('2024', 'stage', 'STATIK, IT Incubation, dan SPARTIVAL'),
			year('2025', 'bazaar', 'Studi banding, makrab, IT Incubation, serta maskot STATIK dan IT Incubation'),
			year('2026', 'arena', 'Maskot HMPS Enco, website baru, dan lomba robot sumo R.O.A.R'),
		],
	},
	vision: {
		style: 'campus',
		enco: 'move',
		cover: '',
		coverPose: 'point',
		items: [
			{ title: 'Solidaritas', photo: '', caption: 'Malam Keakraban 2026', pose: 'cheer', friends: ['wave', 'flag'], place: 'stage', image: '' },
			{ title: 'Kolaborasi', photo: '', caption: 'Studi Banding 2025', pose: 'laptop', friends: ['carry'], place: 'rektorat', image: '' },
			{ title: 'Transparansi', photo: '', caption: 'Rapat Kerja 2026', pose: 'point', friends: ['read'], place: 'board', image: '' },
		],
	},
	team: { style: 'building', views: ['chart', 'building', 'cards'], logos: true, periods: true, rooms: [] },
	guide: { enco: 'move', title: '', line: '', intro: '', hiddenFacts: [], facts: [], blocks: [] },
	page_news: pageArt('board', 'read'),
	page_gallery: pageArt('gallery', 'photo'),
	page_events: pageArt('stage', 'flag'),
	page_works: pageArt('laptop', 'work'),
	page_store: pageArt('store', 'carry'),
	page_prodi: pageArt('saintek', 'study'),
	page_guide: pageArt('gate', 'point'),
	page_profile: pageArt('gate', 'wave'),
	page_organization: pageArt('rektorat', 'salute'),
	page_communities: pageArt('flags', 'cheer'),
	page_instagram: pageArt('photospot', 'selfie'),
	page_youtube: pageArt('studio', 'announce'),
};

/** Situs komunitas mulai tanpa isi khas himpunan pusat: bagian profil dan pengurus tetap klasik sampai dipilih sendiri. */
const COMMUNITY_DEFAULTS: Partial<UiConfig> = {
	// Ulang tahun himpunan pusat bukan milik komunitas
	seasons: { ...DEFAULT_UI_CONFIG.seasons, hidden: ['valentine', 'halloween', 'ultah'] },
	emblem: { ...DEFAULT_UI_CONFIG.emblem, style: 'classic' },
	history: { ...DEFAULT_UI_CONFIG.history, style: 'classic', years: [] },
	vision: { ...DEFAULT_UI_CONFIG.vision, style: 'classic', items: [] },
	team: { ...DEFAULT_UI_CONFIG.team, style: 'classic' },
	page_news: pageArt('gallery', 'read'),
	page_store: pageArt('bazaar', 'carry'),
	page_events: pageArt('court', 'flag'),
};

export const defaultUiConfig = (community = false): UiConfig => (community ? { ...DEFAULT_UI_CONFIG, ...COMMUNITY_DEFAULTS } : DEFAULT_UI_CONFIG);

export const isUiSection = (value: string): value is UiSection =>
	Object.prototype.hasOwnProperty.call(UI_SECTION_PERMISSION, value);

/** Jenis nilai sama dengan bawaannya? Isi lengkapnya sudah divalidasi server saat disimpan. */
const sameKind = (value: unknown, fallback: unknown) =>
	typeof value === typeof fallback && Array.isArray(value) === Array.isArray(fallback) && value !== null;

/**
 * Gabungkan isi database dengan nilai bawaan, kolom demi kolom.
 * Kolom yang belum ada atau salah jenis jatuh ke bawaan tanpa menggugurkan kolom lain.
 */
export function resolveUiConfig(raw: unknown, community = false): UiConfig {
	const base = defaultUiConfig(community);
	const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
	const out = {} as Record<UiSection, unknown>;
	for (const section of Object.keys(DEFAULT_UI_CONFIG) as UiSection[]) {
		const defaults = base[section] as Record<string, unknown>;
		const saved = source[section] && typeof source[section] === 'object' ? { ...(source[section] as Record<string, unknown>) } : {};
		// Sebelum v4.108.0 Enco di ilustrasi hanya menyala atau mati
		if (typeof saved.enco === 'boolean') saved.enco = saved.enco ? 'move' : 'off';
		out[section] = Object.fromEntries(
			Object.entries(defaults).map(([key, fallback]) => [key, sameKind(saved[key], fallback) ? saved[key] : fallback]),
		);
	}
	const config = out as unknown as UiConfig;
	// Bentuk yang tidak dikenal (mis. dari versi yang lebih baru) dibuang agar halaman tetap tampil
	const views = config.structure.views.filter((v) => DEFAULT_UI_CONFIG.structure.views.includes(v));
	config.structure = { ...config.structure, views: views.length ? views : DEFAULT_UI_CONFIG.structure.views };
	if (!config.structure.views.includes(config.structure.defaultView)) {
		config.structure = { ...config.structure, defaultView: config.structure.views[0] };
	}
	// Tempat, gaya Enco, atau ruang yang tidak dikenal diganti yang netral, jangan sampai gambarnya kosong
	const place = (v: unknown): Place => (PLACES.includes(v as Place) ? (v as Place) : 'path');
	const pose = (v: unknown): Pose => (POSES.includes(v as Pose) ? (v as Pose) : 'wave');
	const enco = (v: unknown): EncoMode => (ENCO_MODES.includes(v as EncoMode) ? (v as EncoMode) : 'move');
	const modes = config.history.modes.filter((m) => ['walk', 'map', 'list'].includes(m));
	config.history = {
		...config.history,
		enco: enco(config.history.enco),
		modes: modes.length ? modes : base.history.modes,
		years: config.history.years.filter((y) => y?.year).map((y) => ({ ...y, place: place(y.place) })),
	};
	config.vision = {
		...config.vision,
		enco: enco(config.vision.enco),
		coverPose: pose(config.vision.coverPose),
		items: config.vision.items.filter(Boolean).map((i) => ({ ...i, place: place(i.place), pose: pose(i.pose), friends: (Array.isArray(i.friends) ? i.friends : []).map(pose), image: i.image ?? '' })),
	};
	config.team = {
		...config.team,
		views: config.team.views.filter((v) => ['building', 'group', 'cards', 'chart'].includes(v)),
		rooms: config.team.rooms.filter((r) => ROOMS.includes(r?.room)).map((r) => ({ ...r, image: r.image ?? '' })),
	};
	const starts = { ...base.sky.starts };
	for (const time of TIMES) if (/^\d\d:\d\d$/.test(config.sky.starts[time] ?? '')) starts[time] = config.sky.starts[time];
	config.sky = { ...config.sky, starts };
	// Tema yang tidak dikenal versi ini dilewati
	const isSeason = (id: unknown): id is SeasonId => SEASON_IDS.includes(id as SeasonId);
	const dated = (v: { from?: unknown; to?: unknown } | null) => typeof v?.from === 'string' && typeof v.to === 'string';
	const graduations = (source.seasons as { graduations?: unknown } | undefined)?.graduations;
	config.seasons = {
		...config.seasons,
		mode: ['auto', 'fixed', 'off'].includes(config.seasons.mode) ? config.seasons.mode : 'auto',
		fixed: isSeason(config.seasons.fixed) ? config.seasons.fixed : base.seasons.fixed,
		hidden: config.seasons.hidden.filter(isSeason),
		dates: config.seasons.dates.filter((d) => dated(d) && isSeason(d.id)),
		own: config.seasons.own.filter((d) => dated(d) && typeof d.title === 'string' && isSeason(d.theme)),
		...(Array.isArray(graduations) ? { graduations: graduations.filter((d): d is string => typeof d === 'string') } : null),
	};
	const scenery = config.opening.places.map(place);
	config.opening = { ...config.opening, encoShow: ['always', 'first', 'off'].includes(config.opening.encoShow) ? config.opening.encoShow : 'always', places: scenery.length === base.opening.places.length ? scenery : base.opening.places };
	config.guide = {
		...config.guide,
		enco: enco(config.guide.enco),
		facts: config.guide.facts.filter((f) => f?.value && f.label),
		blocks: config.guide.blocks
			.filter((b) => b?.id)
			.map((b) => ({ ...b, items: Array.isArray(b.items) ? b.items : [], links: Array.isArray(b.links) ? b.links : [], place: place(b.place), pose: pose(b.pose) })),
	};
	for (const section of ART_SECTIONS) {
		if (!section.startsWith('page_')) continue;
		const page = section as 'page_news';
		// Pilihan lama "Tanpa Enco" pada gaya sekarang menjadi saklarnya sendiri
		const none = config[page].pose === 'none';
		const mode = none ? 'off' : enco(config[page].enco);
		config[page] = {
			...config[page],
			place: place(config[page].place),
			pose: none ? base[page].pose : pose(config[page].pose),
			enco: section === ENCO_ALWAYS && mode === 'off' ? 'move' : mode,
		};
	}
	// Kelompok kalimat yang ditambahkan di versi berikutnya memakai bawaannya
	config.mascot = {
		...config.mascot,
		activities: config.mascot.activities.filter((a) => MASCOT_ACTIVITIES.includes(a)),
		suggest: {
			...base.mascot.suggest,
			...config.mascot.suggest,
			pace: SUGGEST_PACES.includes(config.mascot.suggest?.pace) ? config.mascot.suggest.pace : base.mascot.suggest.pace,
			kinds: PICK_KINDS.filter((k) => (config.mascot.suggest?.kinds ?? base.mascot.suggest.kinds).includes(k)),
			reasons: PICK_REASONS.filter((r) => (config.mascot.suggest?.reasons ?? base.mascot.suggest.reasons).includes(r)),
		},
		play: {
			tap: TAP_ACTIONS.includes(config.mascot.play?.tap) ? config.mascot.play.tap : base.mascot.play.tap,
			kinds: PLAY_KINDS.filter((k) => (config.mascot.play?.kinds ?? base.mascot.play.kinds).includes(k)),
		},
		// Gerakan yang tidak dikenal versi ini dilewati
		scenes: (Array.isArray(config.mascot.scenes) ? config.mascot.scenes : [])
			.map((s) => ({ ...s, gait: ENCO_GAITS.includes(s?.gait) ? s.gait : ('stay' as const), steps: (Array.isArray(s?.steps) ? s.steps : []).filter((x) => x && Object.hasOwn(ENCO_MOVES, x.move)) }))
			.filter((s) => s.steps.length),
		messages: Object.fromEntries(
			Object.entries(DEFAULT_UI_CONFIG.mascot.messages).map(([topic, fallback]) => {
				const saved = (config.mascot.messages as Record<string, unknown>)[topic];
				return [topic, Array.isArray(saved) ? saved.filter((m) => typeof m === 'string') : fallback];
			}),
		) as UiConfig['mascot']['messages'],
	};
	// Bagian profil yang ditambahkan di versi berikutnya tetap muncul (di akhir)
	const known = new Set(config.profile.sections.map((s) => s.id));
	const missing = DEFAULT_UI_CONFIG.profile.sections.filter((s) => !known.has(s.id));
	if (missing.length) config.profile = { ...config.profile, sections: [...config.profile.sections, ...missing] };
	return config;
}

/** Tampilan baru aktif untuk pengunjung ini? */
export function isNewUiActive(version: UiConfig['display']['version'], isStaff: boolean): boolean {
	return version === 'new' || (version === 'preview' && isStaff);
}
