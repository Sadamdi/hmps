// Hanya tipe: tidak ada kode zod yang ikut ke berkas halaman publik
import type { z } from 'zod';
import { MASCOT_ACTIVITIES } from './mascot-facts';
import type { UI_SECTION_SCHEMAS } from './ui-config-schema';

/**
 * Pengaturan tampilan situs yang diubah dari dashboard (`settings.uiConfig`).
 * Setiap bagian punya izin sendiri (UI_SECTION_PERMISSION) dan disimpan terpisah,
 * jadi pengurus yang hanya boleh mengatur Kelembagaan tidak bisa menyentuh hero.
 *
 * Situs yang belum pernah menyimpan `uiConfig` memakai tampilan baru; tampilan lama dipilih di Settings, tab Tampilan.
 * Validasi ada di shared/ui-config-schema.ts.
 */
export type UiSection = keyof typeof UI_SECTION_SCHEMAS;
export type UiConfig = { [K in UiSection]: z.output<(typeof UI_SECTION_SCHEMAS)[K]> };

/** Izin yang diperiksa SERVER saat menyimpan; dashboard memakai peta yang sama untuk menampilkan editor. */
export const UI_SECTION_PERMISSION: Record<UiSection, string> = {
	display: 'home_settings.edit',
	hero: 'home_settings.edit',
	structure: 'kelembagaan.edit',
	profile: 'profil.edit',
	mascot: 'home_settings.edit',
	decor: 'home_settings.edit',
};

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
		messages: {
			greetings: ['{sapaan}! Aku Enco.', '{sapaan}, {nama}!', 'Hai, selamat datang!', 'Salam Satu Saudara Informatika!'],
			general: ['Seret aku ke mana saja, nanti aku diam di situ.', 'Kalau didiamkan, aku ketiduran.', 'Selamat hari {hari}!', 'Tekan aku kalau mau tanya.'],
			news: ['Aku lagi baca kabar terbaru.', 'Sudah ada {jumlah_berita} berita di sini.', 'Satu berita lagi, lalu istirahat.'],
			store: ['Mau lihat merchandise?', 'Pesananmu kubantu angkat.', '{produk} baru masuk, lho.'],
			gallery: ['Senyum! Satu, dua, tiga.', 'Fotonya bagus-bagus.'],
			works: ['Karya temanmu keren-keren.', 'Sudah lihat {karya}?'],
			events: ['{event}: {hitung_event}.', 'Jangan sampai ketinggalan acaranya.'],
			campus: ['Kampus kita di Malang, sejuk.', 'Buka tiap kelompok untuk lihat dosennya.'],
			organization: ['Ini rumahnya para Pengurus.', 'Sudah ketemu namamu?'],
			dashboard: ['Semangat, {nama}!', 'Masih ada {tugas}.', 'Jangan lupa istirahat.'],
		},
	},
	decor: { campusHeadings: true, campusFooter: true, menuLabels: true, search: true },
};

export const isUiSection = (value: string): value is UiSection =>
	Object.prototype.hasOwnProperty.call(UI_SECTION_PERMISSION, value);

/** Jenis nilai sama dengan bawaannya? Isi lengkapnya sudah divalidasi server saat disimpan. */
const sameKind = (value: unknown, fallback: unknown) =>
	typeof value === typeof fallback && Array.isArray(value) === Array.isArray(fallback) && value !== null;

/**
 * Gabungkan isi database dengan nilai bawaan, kolom demi kolom.
 * Kolom yang belum ada atau salah jenis jatuh ke bawaan tanpa menggugurkan kolom lain.
 */
export function resolveUiConfig(raw: unknown): UiConfig {
	const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
	const out = {} as Record<UiSection, unknown>;
	for (const section of Object.keys(DEFAULT_UI_CONFIG) as UiSection[]) {
		const defaults = DEFAULT_UI_CONFIG[section] as Record<string, unknown>;
		const saved = source[section] && typeof source[section] === 'object' ? (source[section] as Record<string, unknown>) : {};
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
	// Kelompok kalimat yang ditambahkan di versi berikutnya memakai bawaannya
	config.mascot = {
		...config.mascot,
		activities: config.mascot.activities.filter((a) => MASCOT_ACTIVITIES.includes(a)),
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
