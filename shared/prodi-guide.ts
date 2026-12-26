/**
 * Panduan calon mahasiswa Teknik Informatika UIN Malang.
 * Disusun HANYA dari data prodi yang sudah ada (konten prodi + daftar komunitas); tidak ada angka atau klaim karangan.
 * Pengurus bisa mengganti kalimat, urutan, dan gambarnya dari dashboard (`uiConfig.guide`); isian yang kosong tetap otomatis.
 * Dipakai server (HTML untuk mesin pencari) dan React (halaman) agar isinya selalu sama.
 */
import type { UiConfig } from './ui-config';
import type { Place, Pose } from './world';

export const PRODI_GUIDE_PATH = '/prodi/kuliah-teknik-informatika-uin-malang';

export type GuideLink = { href: string; label: string; external?: boolean };
export type GuideBlock = { id: string; heading: string; paras: string[]; items?: string[]; links: GuideLink[] };
export type GuideStat = { value: string; label: string };
export type GuideConfig = UiConfig['guide'];
export type GuideBlockConfig = GuideConfig['blocks'][number];
/** Satu bagian panduan yang siap tampil, lengkap dengan gambarnya. */
export type GuideSection = GuideBlock & { label: string; place: Place; pose: Pose; image: string };
export type ProdiGuide = { h1: string; intro: string; description: string; stats: GuideStat[]; blocks: GuideBlock[] };

const clean = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim();
const list = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const joinId = (items: string[]) =>
	items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} dan ${items[items.length - 1]}`;

/** Nama pendek di daftar isi dan gambar bawaan tiap bagian otomatis. */
const SECTION: Record<string, [label: string, place: Place, pose: Pose]> = {
	akreditasi: ['Akreditasi', 'flags', 'cheer'],
	profil: ['Tentang prodi', 'saintek', 'wave'],
	dosen: ['Dosen', 'hall', 'read'],
	kurikulum: ['Mata kuliah', 'laptop', 'study'],
	lab: ['Laboratorium', 'arena', 'work'],
	beasiswa: ['Beasiswa', 'garden', 'think'],
	mahasiswa: ['Kehidupan mahasiswa', 'stage', 'flag'],
	daftar: ['Pendaftaran', 'gate', 'point'],
};
export const guideBlockDefaults = (id: string): GuideBlockConfig => ({ id, visible: true, heading: '', text: '', items: [], links: [], place: SECTION[id]?.[1] ?? 'path', pose: SECTION[id]?.[2] ?? 'wave', image: '' });

/** Semua bagian sesuai urutan yang disimpan; bagian otomatis yang belum diatur menyusul di akhir. */
export function orderGuideBlocks(auto: GuideBlock[], saved: GuideBlockConfig[]): { auto?: GuideBlock; config: GuideBlockConfig }[] {
	const rest = auto.filter((a) => !saved.some((b) => b.id === a.id));
	return [...saved.map((config) => ({ config, auto: auto.find((a) => a.id === config.id) })), ...rest.map((a) => ({ config: guideBlockDefaults(a.id), auto: a }))];
}

/** Terapkan pengaturan dashboard ke panduan otomatis. */
export function applyGuideConfig(guide: ProdiGuide, config: GuideConfig): ProdiGuide & { sections: GuideSection[] } {
	const sections = orderGuideBlocks(guide.blocks, config.blocks)
		// Bagian otomatis yang datanya sedang kosong dan bagian tambahan yang belum diisi tidak ditampilkan
		.filter(({ auto, config: c }) => c.visible && (auto || (c.heading && !SECTION[c.id])))
		.map(({ auto, config: c }) => ({
			id: c.id,
			label: c.heading && !auto ? c.heading : SECTION[c.id]?.[0] ?? c.heading,
			heading: c.heading || auto?.heading || '',
			paras: c.text ? c.text.split(/\n+/).map((p) => p.trim()).filter(Boolean) : auto?.paras ?? [],
			items: c.items.length ? c.items : auto?.items,
			links: [...(auto?.links ?? []), ...c.links.map((l) => ({ ...l, external: /^https:/i.test(l.href) }))],
			place: c.place,
			pose: c.pose,
			image: c.image,
		}));
	return {
		...guide,
		h1: config.title || guide.h1,
		intro: config.intro || guide.intro,
		stats: [...guide.stats.filter((s) => !config.hiddenFacts.includes(s.label)), ...config.facts],
		blocks: sections,
		sections,
	};
}

export function buildProdiGuide(content: any, communities: { slug: string; name: string }[] = []): ProdiGuide {
	const c = content || {};
	const blocks: GuideBlock[] = [];
	const stats: GuideStat[] = [];

	// Akreditasi: sertifikat utama terbaru
	const primary = list(c.accreditation?.s1?.items)
		.filter((i) => i?.isPrimary && i?.title)
		.sort((a, b) => Number(b.yearLabel || 0) - Number(a.yearLabel || 0))[0];
	if (primary) {
		const grade = clean(primary.title).match(/\b(Unggul|Baik Sekali|Baik)\b/i)?.[0];
		if (grade) stats.push({ value: grade, label: `Akreditasi${primary.yearLabel ? ` ${clean(primary.yearLabel)}` : ''}` });
		blocks.push({
			id: 'akreditasi',
			heading: 'Apakah Teknik Informatika UIN Malang terakreditasi?',
			paras: [
				`Sertifikat terbaru yang tercatat: ${clean(primary.title)}.`,
				'Daftar sertifikat akreditasi sebelumnya dan SK-nya tersedia di situs resmi prodi.',
			],
			links: [
				...(primary.downloadUrl ? [{ href: String(primary.downloadUrl), label: 'Sertifikat akreditasi (PDF resmi)', external: true }] : []),
				...(c.accreditation?.s1?.sourceUrl ? [{ href: String(c.accreditation.s1.sourceUrl), label: 'Halaman akreditasi di situs prodi', external: true }] : []),
			],
		});
	}

	// Profil singkat: tahun berdiri + visi + misi
	const start = list(c.profile?.milestones).find((m) => /^\d{4}$/.test(clean(m?.year)));
	const missions = list(c.profile?.mission).map(clean).filter(Boolean);
	const profileParas = [
		start ? `Jurusan Teknik Informatika mulai beroperasi pada ${clean(start.year)}.` : '',
		c.profile?.vision ? `Visi: ${clean(c.profile.vision)}` : '',
		missions.length ? 'Misi:' : '',
	].filter(Boolean);
	if (start) stats.push({ value: clean(start.year), label: 'Mulai beroperasi' });
	if (profileParas.length || missions.length) {
		blocks.push({
			id: 'profil',
			heading: 'Seperti apa program studi ini?',
			paras: profileParas,
			items: missions,
			links: [{ href: '/prodi', label: 'Profil lengkap program studi' }],
		});
	}

	// Dosen dan kelompok keilmuan
	const groups = list(c.lecturers?.groups).filter((g) => clean(g?.name));
	const names = new Set<string>();
	for (const p of [...list(c.lecturers?.headAndSecretary), ...groups.flatMap((g) => list(g.lecturers))]) {
		if (clean(p?.name)) names.add(clean(p.name));
	}
	if (groups.length && names.size) {
		stats.push({ value: String(names.size), label: 'Dosen' });
		blocks.push({
			id: 'dosen',
			heading: 'Siapa dosennya dan apa saja bidang keilmuannya?',
			paras: [`Tercatat ${names.size} dosen di ${groups.length} kelompok keilmuan:`],
			items: groups.map((g) => clean(g.name)),
			links: [{ href: '/prodi', label: 'Daftar dosen dan profilnya' }],
		});
	}

	// Kurikulum
	const semesters = list(c.curriculum?.semesters);
	const optional = list(c.curriculum?.optionalSubjects)
		.map((s) => clean(s?.name).replace(/\(\s*OPT SUBJ\s*\)/i, '').trim())
		.filter(Boolean);
	if (semesters.length) {
		const sample = optional.slice(0, 6).map((n) => n.toLowerCase().replace(/\b\w/g, (m) => m.toUpperCase()));
		stats.push({ value: String(semesters.length), label: 'Semester' });
		if (optional.length) stats.push({ value: String(optional.length), label: 'Mata kuliah pilihan' });
		blocks.push({
			id: 'kurikulum',
			heading: 'Apa saja yang dipelajari?',
			paras: [
				`Kurikulum disusun dalam ${semesters.length} semester${c.curriculum?.periodLabel ? ` (periode kurikulum ${clean(c.curriculum.periodLabel)})` : ''}.`,
				optional.length ? `Tersedia ${optional.length} mata kuliah pilihan, antara lain:` : '',
			].filter(Boolean),
			items: sample,
			links: [
				{ href: '/prodi', label: 'Kurikulum per semester' },
				...(c.curriculum?.officialUrl ? [{ href: String(c.curriculum.officialUrl), label: 'Kurikulum di situs resmi prodi', external: true }] : []),
			],
		});
	}

	// Laboratorium / riset
	const labs = [...list(c.laboratories?.teaching), ...list(c.laboratories?.research)]
		.map((l) => clean(l?.name).replace(/^Research in the area\s+/i, ''))
		.filter(Boolean);
	if (labs.length) {
		stats.push({ value: String(labs.length), label: 'Lab / bidang riset' });
		blocks.push({
			id: 'lab',
			heading: 'Laboratorium dan bidang riset',
			paras: [`Prodi memiliki ${labs.length} laboratorium/bidang riset:`],
			items: labs,
			links: [{ href: '/prodi', label: 'Detail laboratorium' }],
		});
	}

	// Beasiswa
	const programs = list(c.studentHub?.scholarshipHub?.programs).filter((p) => clean(p?.name));
	if (programs.length) {
		blocks.push({
			id: 'beasiswa',
			heading: 'Adakah info beasiswa?',
			paras: ['Info beasiswa yang dihimpun prodi. Syarat dan jadwal berubah tiap tahun; cek halaman resmi masing-masing program.'],
			items: programs.slice(0, 8).filter((p) => !p.infoUrl).map((p) => clean(p.name)),
			links: programs.slice(0, 8).filter((p) => p.infoUrl).map((p) => ({ href: String(p.infoUrl), label: clean(p.name), external: true })),
		});
	}

	// Kehidupan mahasiswa
	blocks.push({
		id: 'mahasiswa',
		heading: 'Bagaimana kegiatan dan karya mahasiswanya?',
		paras: [
			'Mahasiswa berorganisasi lewat Himatif Encoder (himpunan mahasiswa Teknik Informatika)' +
				(communities.length ? ` dan komunitas minat: ${joinId(communities.map((x) => x.name))}.` : '.'),
			'Karya dan portofolio mahasiswa dipamerkan di Ruang Mahasiswa; kegiatan terbaru ada di berita dan event.',
		],
		links: [
			{ href: '/ruang-mahasiswa/karya', label: 'Karya mahasiswa' },
			{ href: '/communities', label: 'Komunitas' },
			{ href: '/berita', label: 'Berita' },
			{ href: '/events', label: 'Event' },
			{ href: '/profil', label: 'Tentang Himatif Encoder' },
		],
	});

	blocks.push({
		id: 'daftar',
		heading: 'Bagaimana cara mendaftar?',
		paras: [
			'Jalur masuk, biaya, dan jadwal pendaftaran diatur kampus dan bisa berubah tiap tahun, jadi halaman ini sengaja tidak memuatnya. Gunakan situs resmi.',
		],
		links: [
			{ href: 'https://pmb.uin-malang.ac.id/', label: 'PMB UIN Malang (resmi)', external: true },
			{ href: 'https://informatika.uin-malang.ac.id/', label: 'Situs resmi Program Studi Teknik Informatika', external: true },
		],
	});

	return {
		h1: 'Kuliah di Teknik Informatika UIN Malang: Panduan untuk Calon Mahasiswa',
		intro:
			'Rangkuman Program Studi S1 Teknik Informatika UIN Maulana Malik Ibrahim Malang untuk calon mahasiswa, disusun Himatif Encoder (himpunan mahasiswa prodi) dari data situs resmi prodi. Ini bukan situs resmi prodi; untuk keputusan pendaftaran, rujuk situs resmi.',
		description:
			'Panduan kuliah Teknik Informatika UIN Malang untuk calon mahasiswa: akreditasi, dosen, kurikulum, laboratorium, beasiswa, komunitas, dan karya mahasiswa.',
		stats,
		blocks,
	};
}
