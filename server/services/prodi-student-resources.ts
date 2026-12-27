import * as cheerio from 'cheerio';
import fs from 'fs';
import path from 'path';
import {
	DEFAULT_PKL_HUB,
	DEFAULT_SKRIPSI_HUB,
	buildDefaultStudentHub,
} from '../../shared/prodi-student-hub';
import { readableSyncError } from './prodi-sync-error';
import { uploadDir } from '../upload';

const UA =
	'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

const SIAKAD = 'https://siakad.uin-malang.ac.id/index.php';
const TI_PENGUMUMAN_FEED = 'https://informatika.uin-malang.ac.id/category/pengumuman/feed/';
const UIN_PENGUMUMAN_FEED = 'https://uin-malang.ac.id/blog/pengumuman-3/feed';
const LP2M_FEED = 'https://lp2m.uin-malang.ac.id/feed/';
const LP2M_KKM_FEED = 'https://lp2m.uin-malang.ac.id/?s=kkm&feed=rss2';
const FST_FEED = 'https://saintek.uin-malang.ac.id/feed/';
const KEMAHASISWAAN_BEASISWA_FEED = 'https://kemahasiswaan.uin-malang.ac.id/?s=beasiswa&feed=rss2';
const KEMDIKTISAINTEK_FEED = 'https://beasiswa.kemdiktisaintek.go.id/feed/';
const KEMENAG_BIB_FEED = 'https://beasiswa.kemenag.go.id/feed/';
const TI_SKRIPSI = 'https://informatika.uin-malang.ac.id/about-thesis/';
const TI_SKRIPSI_STEPS = 'https://informatika.uin-malang.ac.id/thesis-procedure/';
const TI_SCHOLARSHIPS = 'https://informatika.uin-malang.ac.id/scholarships/';
const TI_PKL = 'https://informatika.uin-malang.ac.id/internship-pkl/';

const UPLOADS_CALENDAR = path.join(uploadDir, 'prodi', 'calendar');
const UPLOADS_SKRIPSI = path.join(uploadDir, 'prodi', 'skripsi');
const UPLOADS_PKL = path.join(uploadDir, 'prodi', 'pkl');
const RSS_PAGE_LIMIT = 5;
/** Naikkan saat cara membaca sumber berubah, supaya data disegarkan dalam satu jam setelah rilis */
export const HUB_VERSION = 2;
const ANNOUNCEMENT_EXCERPT_MAX = 800;

/** Curated university-wide calendar PDF mirrors (audited). Key = start year. */
const CURATED_CALENDAR_PDFS: Record<number, { academicYear: string; url: string; sourceKind: string }> = {
	2022: {
		academicYear: '2022/2023',
		url: 'https://pips.uin-malang.ac.id/wp-content/uploads/2025/08/Kalender-Akademik-2022-2023-ok.pdf',
		sourceKind: 'faculty_mirror',
	},
	2023: {
		academicYear: '2023/2024',
		url: 'https://mpi.uin-malang.ac.id/wp-content/uploads/2025/08/Kalender-Akademik-2023-2024.pdf',
		sourceKind: 'faculty_mirror',
	},
	2024: {
		academicYear: '2024/2025',
		url: 'https://pips.uin-malang.ac.id/wp-content/uploads/2025/08/Kalender-Akademik-2024-2025.pdf',
		sourceKind: 'faculty_mirror',
	},
	2025: {
		academicYear: '2025/2026',
		url: 'https://old.uin-malang.ac.id/+/c/1.4.25.9563?r=Kalender+Akademik+2025+-+2026',
		sourceKind: 'official_mirror',
	},
	// Odoo attachment from official pengumuman (SIAKAD points here for 2026/2027)
	2026: {
		academicYear: '2026/2027',
		url: 'https://uin-malang.ac.id/web/content/3419?download=true',
		sourceKind: 'official_mirror',
	},
};

export type AcademicCalendarEntry = {
	academicYear: string;
	title: string;
	announcementUrl?: string;
	sourcePdfUrl: string;
	pdfUrl: string;
	highlights: string[];
	rectorDecision?: string;
	sourceKind: string;
	syncedAt: string;
};

export type AnnouncementFeedSource = 'ti' | 'uin' | 'lp2m' | 'fst' | 'kemahasiswaan' | 'kemdiktisaintek' | 'kemenag';

export type AnnouncementCategory =
	| 'thesis'
	| 'wisuda'
	| 'ukt'
	| 'kalender'
	| 'kkm'
	| 'penelitian'
	| 'beasiswa'
	| 'lainnya';

export type StudentAnnouncement = {
	title: string;
	url: string;
	source: string;
	publishedAt: string;
	category: AnnouncementCategory;
	excerpt?: string;
};

export type StudentHubSyncResult = {
	ok: boolean;
	error?: string;
	calendarYears: number[];
	calendarSkipped: number[];
	announcementCount: number;
	skripsiOk: boolean;
	pklTemplates: number;
	/** Sumber yang tidak terbaca, sudah dalam kalimat untuk admin */
	warnings: string[];
};

async function fetchText(url: string, timeoutMs = 45_000): Promise<string> {
	const res = await fetch(url, {
		headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml,application/xml,application/rss+xml,*/*' },
		signal: AbortSignal.timeout(timeoutMs),
		redirect: 'follow',
	});
	if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
	return res.text();
}

function absUrl(href: string, base: string): string {
	try {
		return new URL(href, base).toString();
	} catch {
		return href;
	}
}

function ensureCalendarDir() {
	if (!fs.existsSync(UPLOADS_CALENDAR)) fs.mkdirSync(UPLOADS_CALENDAR, { recursive: true });
}

function calendarDiskPathFromUrl(pdfUrl: string): string | null {
	if (!pdfUrl?.startsWith('/uploads/')) return null;
	const rel = pdfUrl.replace(/^\/uploads\//, '').replace(/\.\./g, '');
	return path.join(uploadDir, rel);
}

export function localCalendarFileExists(pdfUrl?: string): boolean {
	if (!pdfUrl) return false;
	const disk = calendarDiskPathFromUrl(pdfUrl);
	return !!(disk && fs.existsSync(disk) && fs.statSync(disk).size > 10_000);
}

async function downloadPdfToLocal(remoteUrl: string, yearStart: number, yearEnd: number): Promise<string | null> {
	ensureCalendarDir();
	const res = await fetch(remoteUrl, {
		headers: { 'User-Agent': UA, Accept: 'application/pdf,*/*' },
		signal: AbortSignal.timeout(60_000),
		redirect: 'follow',
	});
	if (!res.ok) return null;
	const buf = Buffer.from(await res.arrayBuffer());
	if (buf.length < 10_000) return null;
	const head = buf.subarray(0, 5).toString('utf8');
	const ct = (res.headers.get('content-type') || '').toLowerCase();
	if (!head.startsWith('%PDF') && !ct.includes('pdf')) return null;
	const filename = `kalender-${yearStart}-${yearEnd}.pdf`;
	const disk = path.join(UPLOADS_CALENDAR, filename);
	fs.writeFileSync(disk, buf);
	return `/uploads/prodi/calendar/${filename}`;
}

function parseYearFromAcademicLabel(text: string): { start: number; end: number; label: string } | null {
	const m = text.match(/(20\d{2})\s*[\/\-]\s*(20\d{2})/);
	if (!m) return null;
	return { start: Number(m[1]), end: Number(m[2]), label: `${m[1]}/${m[2]}` };
}

async function discoverFromSiakad(): Promise<{
	announcementUrl?: string;
	highlights: string[];
	academicYearLabel?: string;
}> {
	const html = await fetchText(SIAKAD);
	const $ = cheerio.load(html);
	const highlights: string[] = [];
	let announcementUrl: string | undefined;
	let academicYearLabel: string | undefined;
	$('a[href]').each((_, el) => {
		const text = $(el).text().replace(/\s+/g, ' ').trim();
		const href = ($(el).attr('href') || '').replace(/&amp;/g, '&');
		if (/kalender akademik/i.test(text)) {
			if (href && !announcementUrl) {
				announcementUrl = absUrl(href, SIAKAD);
				academicYearLabel = text;
			}
		}
		if (/wisuda|herregistrasi|ukt|yudisium|semester/i.test(text) && text.length < 120) {
			highlights.push(text);
		}
	});
	return { announcementUrl, highlights: highlights.slice(0, 12), academicYearLabel };
}

async function discoverAnnouncementUrls(): Promise<{ url: string; label: string }[]> {
	const html = await fetchText('https://uin-malang.ac.id/blog/pengumuman-3');
	const $ = cheerio.load(html);
	const out: { url: string; label: string }[] = [];
	$('a[href]').each((_, el) => {
		const text = $(el).text().replace(/\s+/g, ' ').trim();
		const href = absUrl(($(el).attr('href') || '').replace(/&amp;/g, '&'), 'https://uin-malang.ac.id/');
		if (/kalender akademik/i.test(text) && /pengumuman/i.test(href)) {
			out.push({ url: href, label: text });
		}
	});
	return out.slice(0, 8);
}

async function extractPdfFromAnnouncement(announcementUrl: string): Promise<{
	pdfUrl?: string;
	title: string;
	rectorDecision?: string;
}> {
	const html = await fetchText(announcementUrl);
	const $ = cheerio.load(html);
	const title = $('h1, .entry-title, title').first().text().replace(/\s+/g, ' ').trim() || 'Kalender Akademik';
	let pdfUrl: string | undefined;
	let rectorDecision: string | undefined;
	$('a[href]').each((_, el) => {
		const href = absUrl(($(el).attr('href') || '').replace(/&amp;/g, '&'), announcementUrl);
		const text = $(el).text().replace(/\s+/g, ' ').trim();
		if (
			!pdfUrl &&
			(/kalender/i.test(text) ||
				/\.pdf/i.test(href) ||
				/download/i.test(text) ||
				/web\/content\//i.test(href))
		) {
			if (/\.pdf|content\/\d+|old\.uin-malang|drive\.google|download=true/i.test(href)) {
				pdfUrl = href;
			}
		}
	});
	const body = $('article, .entry-content, main').first().text().replace(/\s+/g, ' ').trim();
	const m = body.match(/Keputusan\s+Rektor[^.…]{0,120}/i) || body.match(/Nomor\s*[:.]?\s*\d+[^.…]{0,80}/i);
	if (m) rectorDecision = m[0].slice(0, 200);
	return { pdfUrl, title, rectorDecision };
}

async function upsertCalendarEntry(
	map: Record<string, AcademicCalendarEntry>,
	opts: {
		start: number;
		end: number;
		label: string;
		title: string;
		sourcePdfUrl: string;
		announcementUrl?: string;
		highlights?: string[];
		rectorDecision?: string;
		sourceKind: string;
	},
): Promise<boolean> {
	const key = String(opts.start);
	const existing = map[key];
	if (existing?.pdfUrl && localCalendarFileExists(existing.pdfUrl) && existing.sourcePdfUrl === opts.sourcePdfUrl) {
		return true;
	}
	const local = await downloadPdfToLocal(opts.sourcePdfUrl, opts.start, opts.end);
	if (!local) {
		// Keep metadata with source URL so UI can fall back to remote download
		if (opts.sourcePdfUrl) {
			map[key] = {
				academicYear: opts.label,
				title: opts.title,
				announcementUrl: opts.announcementUrl,
				sourcePdfUrl: opts.sourcePdfUrl,
				pdfUrl: existing?.pdfUrl && localCalendarFileExists(existing.pdfUrl) ? existing.pdfUrl : '',
				highlights: opts.highlights || existing?.highlights || [],
				rectorDecision: opts.rectorDecision || existing?.rectorDecision,
				sourceKind: opts.sourceKind,
				syncedAt: new Date().toISOString(),
			};
		}
		return false;
	}
	map[key] = {
		academicYear: opts.label,
		title: opts.title,
		announcementUrl: opts.announcementUrl,
		sourcePdfUrl: opts.sourcePdfUrl,
		pdfUrl: local,
		highlights: opts.highlights || [],
		rectorDecision: opts.rectorDecision,
		sourceKind: opts.sourceKind,
		syncedAt: new Date().toISOString(),
	};
	return true;
}

async function repairMissingLocalPdfs(map: Record<string, AcademicCalendarEntry>): Promise<number[]> {
	const repaired: number[] = [];
	for (const [key, entry] of Object.entries(map)) {
		if (entry?.pdfUrl && localCalendarFileExists(entry.pdfUrl)) continue;
		let sourcePdfUrl = entry?.sourcePdfUrl || '';
		let title = entry?.title;
		let rectorDecision = entry?.rectorDecision;
		if (entry?.announcementUrl) {
			try {
				const meta = await extractPdfFromAnnouncement(entry.announcementUrl);
				if (meta.pdfUrl) sourcePdfUrl = meta.pdfUrl;
				if (meta.title) title = meta.title;
				if (meta.rectorDecision) rectorDecision = meta.rectorDecision;
			} catch (err) {
				console.warn('Refresh calendar PDF from announcement failed:', entry.announcementUrl, err);
			}
		}
		if (!sourcePdfUrl) continue;
		const years = parseYearFromAcademicLabel(entry.academicYear) || {
			start: Number(key),
			end: Number(key) + 1,
			label: entry.academicYear,
		};
		const ok = await upsertCalendarEntry(map, {
			start: years.start,
			end: years.end,
			label: years.label,
			title: title || entry.title,
			sourcePdfUrl,
			announcementUrl: entry.announcementUrl,
			highlights: entry.highlights,
			rectorDecision,
			sourceKind: entry.sourceKind || 'repair',
		});
		if (ok) repaired.push(years.start);
	}
	return repaired;
}

export async function syncAcademicCalendars(
	existing: Record<string, AcademicCalendarEntry> = {},
): Promise<{ map: Record<string, AcademicCalendarEntry>; found: number[]; skipped: number[] }> {
	const map: Record<string, AcademicCalendarEntry> = { ...existing };
	const found: number[] = [];
	const attempted = new Set<number>();

	try {
		found.push(...(await repairMissingLocalPdfs(map)));
	} catch (err) {
		console.warn('Calendar repair pass failed:', err);
	}

	let highlights: string[] = [];
	try {
		const siakad = await discoverFromSiakad();
		highlights = siakad.highlights;
		if (siakad.announcementUrl) {
			const years = parseYearFromAcademicLabel(siakad.academicYearLabel || siakad.announcementUrl);
			const meta = await extractPdfFromAnnouncement(siakad.announcementUrl);
			if (meta.pdfUrl && years) {
				attempted.add(years.start);
				const ok = await upsertCalendarEntry(map, {
					start: years.start,
					end: years.end,
					label: years.label,
					title: meta.title,
					sourcePdfUrl: meta.pdfUrl,
					announcementUrl: siakad.announcementUrl,
					highlights,
					rectorDecision: meta.rectorDecision,
					sourceKind: 'official',
				});
				if (ok) found.push(years.start);
			}
		}
	} catch (err) {
		console.warn('SIAKAD calendar discovery failed:', err);
	}

	try {
		const anns = await discoverAnnouncementUrls();
		for (const ann of anns) {
			const years = parseYearFromAcademicLabel(ann.label + ' ' + ann.url);
			if (!years || attempted.has(years.start)) continue;
			attempted.add(years.start);
			try {
				const meta = await extractPdfFromAnnouncement(ann.url);
				if (!meta.pdfUrl) continue;
				const ok = await upsertCalendarEntry(map, {
					start: years.start,
					end: years.end,
					label: years.label,
					title: meta.title,
					sourcePdfUrl: meta.pdfUrl,
					announcementUrl: ann.url,
					highlights: years.start === Math.max(...(found.length ? found : [0])) ? highlights : [],
					rectorDecision: meta.rectorDecision,
					sourceKind: 'official',
				});
				if (ok) found.push(years.start);
			} catch (err) {
				console.warn('Announcement calendar failed:', ann.url, err);
			}
		}
	} catch (err) {
		console.warn('Announcement list failed:', err);
	}

	for (const [yearStr, curated] of Object.entries(CURATED_CALENDAR_PDFS)) {
		const start = Number(yearStr);
		if (map[String(start)]?.pdfUrl && localCalendarFileExists(map[String(start)].pdfUrl)) continue;
		attempted.add(start);
		const end = start + 1;
		try {
			const ok = await upsertCalendarEntry(map, {
				start,
				end,
				label: curated.academicYear,
				title: `Kalender Akademik ${curated.academicYear}`,
				sourcePdfUrl: curated.url,
				sourceKind: curated.sourceKind,
				highlights: [],
			});
			if (ok) found.push(start);
		} catch (err) {
			console.warn('Curated calendar failed:', start, err);
		}
	}

	const skipped: number[] = [];
	for (let y = 2000; y <= 2027; y++) {
		if (!map[String(y)]) skipped.push(y);
	}

	return { map, found: Array.from(new Set(found)).sort((a, b) => a - b), skipped };
}

function categorizeAnnouncement(title: string, source?: string): AnnouncementCategory {
	// LP2M: seminar/ujian di sini soal penelitian & pengabdian, bukan skripsi mahasiswa.
	if (/\bkkm\b|\bkkn\b|kuliah kerja/i.test(title)) return 'kkm';
	if (source === 'lp2m' && /pengabdian|penelitian|uin mengabdi|pkm|hibah|qaryah|riset/i.test(title)) return 'penelitian';
	if (/thesis|skripsi|seminar|sidang|kompre|periodization|ujian/i.test(title)) return 'thesis';
	if (/wisuda/i.test(title)) return 'wisuda';
	if (/ukt|uang kuliah|herregistrasi|bebas tanggungan/i.test(title)) return 'ukt';
	if (/kalender akademik/i.test(title)) return 'kalender';
	if (/beasiswa|scholarship|awards|kip kuliah|lpdp|cendekia|bantuan biaya pendidikan|bidikmisi/i.test(title)) return 'beasiswa';
	if (/pengabdian|penelitian|uin mengabdi|\bpkm\b|hibah/i.test(title)) return 'penelitian';
	return 'lainnya';
}

function parseRssItems(xml: string, source: AnnouncementFeedSource): StudentAnnouncement[] {
	const $ = cheerio.load(xml, { xmlMode: true });
	const items: StudentAnnouncement[] = [];
	$('item, entry').each((_, el) => {
		const title = $(el).find('title').first().text().replace(/\s+/g, ' ').trim();
		let url =
			$(el).find('link').first().attr('href') ||
			$(el).find('link').first().text() ||
			$(el).find('guid').first().text() ||
			'';
		url = url.trim();
		const publishedAt =
			$(el).find('pubDate, published, updated').first().text().trim() || new Date().toISOString();
		const excerpt = $(el)
			.find('description, summary, content')
			.first()
			.text()
			.replace(/<[^>]+>/g, ' ')
			.replace(/\s+/g, ' ')
			.trim()
			.slice(0, ANNOUNCEMENT_EXCERPT_MAX);
		if (title && url) {
			items.push({
				title,
				url,
				source,
				publishedAt,
				category: categorizeAnnouncement(title, source),
				excerpt: excerpt || undefined,
			});
		}
	});
	return items;
}

const ANNOUNCEMENT_CATEGORIES: AnnouncementCategory[] = [
	'thesis',
	'wisuda',
	'ukt',
	'kalender',
	'kkm',
	'penelitian',
	'beasiswa',
	'lainnya',
];
/** Max items kept per category filter (UI also caps at this). */
export const ANNOUNCEMENT_MAX_PER_CATEGORY = 50;

function filterAnnouncements(items: StudentAnnouncement[]): StudentAnnouncement[] {
	const tiRe = /thesis|periodization|seminar|skripsi|sidang|kompre|ujian|pkl|internship/i;
	const uinRe = /wisuda|kalender akademik|ukt|uang kuliah|herregistrasi|yudisium/i;
	const fstRe = /yudisium|wisuda|beasiswa|pendaftaran|jadwal|ujian|seminar|skripsi|kalender|ukt|kkm|pkl|magang|lomba|hibah|pengumuman/i;
	const relevant = items
		.filter((i) => {
			if (i.source === 'ti') return i.category !== 'lainnya' || tiRe.test(i.title);
			if (i.source === 'lp2m') return i.category !== 'lainnya';
			if (['kemahasiswaan', 'kemdiktisaintek', 'kemenag'].includes(i.source)) return i.category === 'beasiswa';
			if (i.source === 'fst') return i.category !== 'lainnya' || fstRe.test(i.title);
			return uinRe.test(i.title) || i.category !== 'lainnya';
		})
		.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());

	const buckets = new Map<AnnouncementCategory, StudentAnnouncement[]>();
	for (const cat of ANNOUNCEMENT_CATEGORIES) buckets.set(cat, []);
	for (const item of relevant) {
		const cat = item.category || 'lainnya';
		const bucket = buckets.get(cat)!;
		if (bucket.length < ANNOUNCEMENT_MAX_PER_CATEGORY) bucket.push(item);
	}
	return ANNOUNCEMENT_CATEGORIES.flatMap((cat) => buckets.get(cat) || []);
}

const JUNK_SECTION_RE =
	/miu\s*login|siam\s*login|powered\s*by|theme\s*version|ptipd|^\s*organization\s*$|^\s*profile\s*$|lecturer and staff|^\s*dokumen\s*$|^\s*en_?us\s*$|^\s*id\s*$|^\s*ar\s*$|^\s*zh\s*$/i;

function isJunkSectionHeading(heading: string): boolean {
	return JUNK_SECTION_RE.test(heading.trim());
}

function isJunkLinkLabel(label: string): boolean {
	const t = label.replace(/\s+/g, ' ').trim();
	if (!t || t.length < 2) return true;
	if (JUNK_SECTION_RE.test(t)) return true;
	if (/^(home|beranda|menu|search|cari|login|logout|register)$/i.test(t)) return true;
	return false;
}

/** Drop theme/nav junk from already-stored hub payloads (public + after sync). */
export function sanitizeHubResource(hub: any): any {
	if (!hub || typeof hub !== 'object') return hub;
	const next = { ...hub };
	if (typeof next.intro === 'string') {
		next.intro = next.intro.replace(/\s+/g, ' ').trim();
		if (isJunkSectionHeading(next.intro.slice(0, 80))) next.intro = '';
	}
	if (typeof next.flowchartImageUrl === 'string') {
		next.flowchartImageUrl = next.flowchartImageUrl.trim();
	}
	if (Array.isArray(next.subjects)) {
		next.subjects = next.subjects
			.map((s: any) => ({
				name: String(s?.name || '').replace(/\s+/g, ' ').trim(),
				code: s?.code ? String(s.code).trim() : undefined,
				credits: s?.credits ? String(s.credits).trim() : undefined,
				prerequisite: s?.prerequisite ? String(s.prerequisite).trim() : undefined,
				objectives: Array.isArray(s?.objectives)
					? s.objectives.map((x: unknown) => String(x || '').trim()).filter(Boolean)
					: [],
				activities: Array.isArray(s?.activities)
					? s.activities.map((x: unknown) => String(x || '').trim()).filter(Boolean)
					: [],
			}))
			.filter((s: any) => s.name && !isJunkSectionHeading(s.name));
	}
	if (Array.isArray(next.notes)) {
		next.notes = next.notes
			.map((n: unknown) => String(n || '').replace(/\s+/g, ' ').trim())
			.filter((n: string) => n && !isJunkSectionHeading(n.slice(0, 80)));
	}
	if (Array.isArray(next.sections)) {
		next.sections = next.sections.filter(
			(s: any) => s?.heading && !isJunkSectionHeading(String(s.heading)),
		);
	}
	if (Array.isArray(next.actionLinks)) {
		next.actionLinks = next.actionLinks.filter(
			(l: any) => l?.url && l?.label && !isJunkLinkLabel(String(l.label)),
		);
	}
	if (Array.isArray(next.documents)) {
		next.documents = next.documents.filter(
			(d: any) => d?.url && d?.name && !isJunkLinkLabel(String(d.name)),
		);
	}
	if (Array.isArray(next.templates)) {
		next.templates = next.templates
			.filter((t: any) => t?.url && t?.name)
			.map((t: any) => ({
				...t,
				name: String(t.name)
					.replace(/\s*\[DOWNLOAD HERE\]\s*/gi, '')
					.replace(/\s*:\s*$/, '')
					.trim() || 'Dokumen PKL',
			}));
	}
	return next;
}

function feedPageUrl(base: string, page: number): string {
	if (page <= 1) return base;
	const sep = base.includes('?') ? '&' : '?';
	return `${base}${sep}paged=${page}`;
}

/** Sumber yang gagal dibaca hari ini memakai daftar sebelumnya, jadi kabarnya tidak hilang sementara. */
export async function syncAnnouncementsFeed(previous: StudentAnnouncement[] = [], warnings: string[] = []): Promise<StudentAnnouncement[]> {
	const all: StudentAnnouncement[] = [];
	const seen = new Set<string>();

	const pushUnique = (items: StudentAnnouncement[]) => {
		for (const item of items) {
			const key = item.url || `${item.source}:${item.title}`;
			if (seen.has(key)) continue;
			seen.add(key);
			all.push(item);
		}
	};

	const feeds: { url: string; source: AnnouncementFeedSource; label: string }[] = [
		{ url: TI_PENGUMUMAN_FEED, source: 'ti', label: 'TI RSS' },
		{ url: UIN_PENGUMUMAN_FEED, source: 'uin', label: 'UIN Atom' },
		{ url: LP2M_KKM_FEED, source: 'lp2m', label: 'LP2M KKM RSS' },
		{ url: LP2M_FEED, source: 'lp2m', label: 'LP2M RSS' },
		{ url: FST_FEED, source: 'fst', label: 'FST RSS' },
		{ url: KEMAHASISWAAN_BEASISWA_FEED, source: 'kemahasiswaan', label: 'Kemahasiswaan RSS' },
		{ url: KEMDIKTISAINTEK_FEED, source: 'kemdiktisaintek', label: 'Kemdiktisaintek RSS' },
		{ url: KEMENAG_BIB_FEED, source: 'kemenag', label: 'Kemenag BIB RSS' },
	];
	for (const feed of feeds) {
		for (let page = 1; page <= RSS_PAGE_LIMIT; page++) {
			try {
				const xml = await fetchText(feedPageUrl(feed.url, page));
				const items = parseRssItems(xml, feed.source);
				if (!items.length) break;
				pushUnique(items);
				if (items.length < 5) break;
			} catch (err) {
				if (page === 1) {
					console.warn(`${feed.label} failed:`, err);
					warnings.push(`Pengumuman ${feed.label.replace(/ (RSS|Atom)$/, '')}: ${readableSyncError(err)}`);
					pushUnique(previous.filter((i) => i.source === feed.source).map((i) => ({ ...i, category: categorizeAnnouncement(i.title, i.source) })));
				}
				break;
			}
		}
	}

	return filterAnnouncements(all);
}

function contentRoot($: cheerio.CheerioAPI) {
	const $scope = $(
		'main .elementor-widget-text-editor, article .elementor-widget-text-editor, .elementor-widget-theme-post-content, .entry-content, article, main, .site-main, #content, .post-content',
	).first();
	return $scope.length ? $scope.closest('main, article, .elementor, #content, body') : $.root();
}

/** Full body text from Elementor content widgets (not nav/footer chrome). */
function extractElementorMainText($: cheerio.CheerioAPI): string {
	const parts: string[] = [];
	$('.elementor-widget-text-editor, .elementor-widget-theme-post-content, .entry-content').each((_, el) => {
		const text = $(el).text().replace(/\s+/g, ' ').trim();
		if (!text || text.length < 40) return;
		if (isJunkSectionHeading(text.slice(0, 80))) return;
		if (/Jl\.\s*Gajayana|Powered By|MIU Login|Siam Login/i.test(text) && text.length < 200) return;
		parts.push(text);
	});
	if (parts.length) return parts.join('\n\n');
	const fallback = contentRoot($).text().replace(/\s+/g, ' ').trim();
	return fallback;
}

function extractBulletListAfter(label: string, block: string): string[] {
	const re = new RegExp(`${label}\\s*:?\\s*([\\s\\S]*?)(?=SUBJECT\\s+NAME\\s*:|CREDIT\\s*:|PREREQUISITE\\s*:|Objectives\\s*:|Activities\\s*:|The procedure|Standard Operational|Guidelines and Templates|Final Report|REGISTRATION\\s+FOR|$)`, 'i');
	const m = block.match(re);
	if (!m) return [];
	const chunk = m[1];
	const bullets = chunk
		.split(/(?:•|\n\s*[-–*]|\.\s+(?=[A-Z]))/)
		.map((s) => s.replace(/\s+/g, ' ').trim())
		.filter((s) => s.length > 15 && !/^(Objectives|Activities|SUBJECT|CREDIT|PREREQUISITE)/i.test(s));
	if (bullets.length >= 2) return bullets.slice(0, 12);
	// Fallback: sentences starting with "Students are able"
	const able = chunk.match(/Students are able[^.]+\./gi) || [];
	if (able.length) return able.slice(0, 12);
	const consulting =
		chunk.match(/(?:Consulting|Identifying|Formulating|Developing|Presenting)[^.]+\./gi) || [];
	return consulting.slice(0, 12);
}

export type ParsedHubSubject = {
	name: string;
	code?: string;
	credits?: string;
	prerequisite?: string;
	objectives: string[];
	activities: string[];
};

/** Parse SUBJECT NAME / CREDIT / Objectives / Activities blocks from thesis page text. */
export function parseThesisSubjects(text: string): ParsedHubSubject[] {
	const subjects: ParsedHubSubject[] = [];
	const matches: RegExpExecArray[] = [];
	const re = /SUBJECT\s+NAME\s*:\s*/gi;
	for (let m: RegExpExecArray | null; (m = re.exec(text)); ) {
		matches.push(m);
	}
	if (!matches.length) return subjects;

	for (let i = 0; i < matches.length; i++) {
		const start = matches[i].index ?? 0;
		const end = i + 1 < matches.length ? (matches[i + 1].index ?? text.length) : text.length;
		const block = text.slice(start, end);

		const nameMatch = block.match(/SUBJECT\s+NAME\s*:\s*(.+?)\s*\((\d+)\)/i);
		const nameFallback = block.match(/SUBJECT\s+NAME\s*:\s*(.+?)\s+CREDIT\s*:/i);
		const name = (nameMatch?.[1] || nameFallback?.[1] || '').replace(/\s+/g, ' ').trim();
		const code = nameMatch?.[2];
		const creditsMatch = block.match(
			/CREDIT\s*:\s*(.+?)(?=\s+PREREQUISITE\s*:|\s+Objectives\s*:|$)/i,
		);
		const prereqMatch = block.match(
			/PREREQUISITE\s*:\s*(.+?)(?=\s+Objectives\s*:|\s+Activities\s*:|$)/i,
		);

		if (!name || isJunkSectionHeading(name)) continue;

		subjects.push({
			name,
			code,
			credits: creditsMatch?.[1]?.replace(/\s+/g, ' ').trim(),
			prerequisite: prereqMatch?.[1]?.replace(/\s+/g, ' ').trim(),
			objectives: extractBulletListAfter('Objectives', block),
			activities: extractBulletListAfter('Activities', block),
		});
	}
	return subjects;
}

function extractIntroBeforeSubjects(text: string): string {
	const idx = text.search(/SUBJECT\s+NAME\s*:/i);
	const head = (idx > 0 ? text.slice(0, idx) : text).replace(/\s+/g, ' ').trim();
	// Drop leading page title crumbs
	return head
		.replace(/^Thesis\s*\(Skripsi\)[^.]*\.\s*/i, '')
		.replace(/^Internship\s*\(PKL\)\s*/i, '')
		.slice(0, 2500);
}

function extractPklNotes(text: string): string[] {
	const notes: string[] = [];
	const finalIdx = text.search(/Final Report\s*:/i);
	if (finalIdx >= 0) {
		const chunk = text.slice(finalIdx).replace(/\s+/g, ' ').trim().slice(0, 1200);
		const sentences = chunk.split(/(?<=\.)\s+/).map((s) => s.trim()).filter((s) => s.length > 20);
		notes.push(...sentences.slice(0, 8));
	}
	const guideIdx = text.search(/Guidelines and Templates\s*:/i);
	if (guideIdx >= 0 && finalIdx < 0) {
		const before = text.slice(0, guideIdx).replace(/\s+/g, ' ').trim();
		const last = before.split(/(?<=\.)\s+/).filter((s) => s.length > 40).slice(-3);
		notes.push(...last);
	}
	return notes.filter((n) => !isJunkSectionHeading(n.slice(0, 80)));
}

function subjectsToSections(subjects: ParsedHubSubject[]) {
	return subjects.map((s) => ({
		heading: s.code ? `${s.name} (${s.code})` : s.name,
		body: [
			s.credits ? `Credit: ${s.credits}` : '',
			s.prerequisite ? `Prerequisite: ${s.prerequisite}` : '',
			s.objectives.length ? `Objectives: ${s.objectives.join(' ')}` : '',
			s.activities.length ? `Activities: ${s.activities.join(' ')}` : '',
		]
			.filter(Boolean)
			.join('\n\n')
			.slice(0, 4000),
		links: [] as { label: string; url: string }[],
	}));
}

function ensureDir(dir: string) {
	if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

async function downloadImageToLocal(
	remoteUrl: string,
	dir: string,
	filename: string,
): Promise<string | null> {
	ensureDir(dir);
	try {
		const res = await fetch(remoteUrl, {
			headers: { 'User-Agent': UA, Accept: 'image/*,*/*' },
			signal: AbortSignal.timeout(45_000),
			redirect: 'follow',
		});
		if (!res.ok) return null;
		const buf = Buffer.from(await res.arrayBuffer());
		if (buf.length < 5_000) return null;
		const ct = (res.headers.get('content-type') || '').toLowerCase();
		if (!ct.includes('image') && !/\.(jpe?g|png|webp|gif)(\?|$)/i.test(remoteUrl)) return null;
		const disk = path.join(dir, filename);
		fs.writeFileSync(disk, buf);
		const rel = path.relative(uploadDir, disk).replace(/\\/g, '/');
		return `/uploads/${rel}`;
	} catch {
		return null;
	}
}

function pickFlowchartImageUrl($: cheerio.CheerioAPI, base: string): string | null {
	const candidates: { url: string; score: number }[] = [];
	$('img[src], img[data-src], img[data-lazy-src]').each((_, el) => {
		const raw =
			$(el).attr('src') ||
			$(el).attr('data-src') ||
			$(el).attr('data-lazy-src') ||
			$(el).attr('data-full-url') ||
			'';
		if (!raw || raw.startsWith('data:')) return;
		const url = absUrl(raw.replace(/&amp;/g, '&'), base);
		if (!/wp-content\/uploads/i.test(url)) return;
		if (/logo|uin-color|diagonal|icon|avatar|favicon/i.test(url)) return;
		let score = 0;
		if (/alur|skripsi|flow|procedure|pkl|internship/i.test(url)) score += 10;
		const w = Number($(el).attr('width') || 0);
		const h = Number($(el).attr('height') || 0);
		if (w >= 400 || h >= 300) score += 3;
		if (/\.(jpe?g|png)(\?|$)/i.test(url)) score += 1;
		candidates.push({ url, score });
	});
	candidates.sort((a, b) => b.score - a.score);
	return candidates[0]?.score ? candidates[0].url : null;
}

function extractPageSections($: cheerio.CheerioAPI, base: string) {
	const $root = contentRoot($);
	const heads = $root.find('h2, h3');

	const sections: { heading: string; body: string; links: { label: string; url: string }[] }[] = [];
	heads.each((_, el) => {
		const heading = $(el).text().replace(/\s+/g, ' ').trim();
		if (!heading || heading.length > 120 || isJunkSectionHeading(heading)) return;
		const bodyParts: string[] = [];
		const links: { label: string; url: string }[] = [];
		let node = $(el).next();
		let guard = 0;
		while (node.length && !node.is('h2, h3') && guard < 24) {
			const text = node.text().replace(/\s+/g, ' ').trim();
			if (text && text.length < 4000 && !isJunkSectionHeading(text.slice(0, 80))) {
				bodyParts.push(text);
			}
			node.find('a[href]').addBack('a[href]').each((__, a) => {
				const label = $(a).text().replace(/\s+/g, ' ').trim() || 'Tautan';
				if (isJunkLinkLabel(label)) return;
				const url = absUrl(($(a).attr('href') || '').replace(/&amp;/g, '&'), base);
				if (url && !links.some((l) => l.url === url)) links.push({ label: label.slice(0, 100), url });
			});
			node = node.next();
			guard++;
		}
		if (!bodyParts.length && !links.length) return;
		sections.push({
			heading,
			body: bodyParts.join('\n\n').slice(0, 4000),
			links: links.slice(0, 15),
		});
	});
	return sections.slice(0, 20);
}

/** Halaman sumber tanpa gaya, skrip, dan ikon: isinya ikut terbaca sebagai teks. */
async function loadPage(url: string): Promise<cheerio.CheerioAPI> {
	const $ = cheerio.load(await fetchText(url));
	$('style, script, noscript, template, svg').remove();
	return $;
}

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Kartu mata kuliah tugas akhir di halaman About Thesis. */
export function parseThesisCards($: cheerio.CheerioAPI): ParsedHubSubject[] {
	return $('.thesis-card').toArray().map((card) => {
		const meta = oneLine($(card).find('.meta-info').text());
		const list = (label: RegExp) => {
			const head = $(card).find('.section-subtitle').filter((_, el) => label.test($(el).text())).first();
			return head.nextAll('ul').first().find('li').toArray().map((li) => oneLine($(li).text())).filter(Boolean);
		};
		return {
			name: oneLine($(card).find('.subject-title').first().text()),
			code: meta.match(/KODE\s*:\s*(\w+)/i)?.[1],
			credits: meta.match(/BOBOT\s*:\s*(\d+\s*SKS)/i)?.[1],
			prerequisite: oneLine($(card).find('.prereq-box').text()).replace(/^Prasyarat\s*:\s*/i, '') || undefined,
			objectives: list(/tujuan|objective/i),
			activities: list(/aktivitas|activit|kegiatan/i),
		};
	}).filter((s) => s.name);
}

/** Langkah berurutan di halaman Thesis Procedure, lengkap dengan persyaratannya. */
export function parseThesisSteps($: cheerio.CheerioAPI): string[] {
	return $('.flow-node').toArray().map((node) => {
		const text = oneLine($(node).find('.node-text').text());
		const needs = $(node).find('li').toArray().map((li) => oneLine($(li).text())).filter(Boolean);
		if (!/langkah/i.test($(node).find('.node-step').text()) || !text) return '';
		return needs.length ? `${text.replace(/\s*Persyaratan\s*:?\s*$/i, '')} Syarat: ${needs.join('; ')}.` : text;
	}).filter(Boolean);
}

/** Nama dokumen pada kartu yang tombolnya hanya bertulisan "Download PDF". */
export function documentCardName($: cheerio.CheerioAPI, a: any): string {
	const own = oneLine($(a).text());
	if (own && !/^(download|unduh)\b/i.test(own)) return own;
	const card = $(a).closest('.pkl-card, .card, li, tr');
	const id = oneLine(card.find('.tr-id').first().text());
	const title = oneLine(card.find('.pkl-card-title, h2, h3, h4, h5, strong').first().text());
	return id && title ? `${id} (${title})` : id || title || oneLine($(a).parent().text()).replace(/\s*\[?download.*$/i, '').slice(0, 80) || 'Dokumen PKL';
}

/** Beasiswa yang sedang diterima mahasiswa kampus beserta jumlahnya. */
export function parseCampusScholarships($: cheerio.CheerioAPI): { name: string; total: number }[] {
	return $('table tr').toArray().map((tr) => {
		const cells = $(tr).find('td').toArray().map((td) => oneLine($(td).text()));
		return { name: cells[1] || '', total: Number((cells[2] || '').replace(/\D/g, '')) || 0 };
	}).filter((r) => r.name && r.total && !/jumlah/i.test(r.name));
}

/** Isian yang disunting di dashboard tidak ditimpa hasil sinkron. */
export function keepManualFields(existing: any, synced: any) {
	const manual: string[] = Array.isArray(existing?.manualFields) ? existing.manualFields : [];
	for (const f of manual) synced[f] = existing[f];
	if (manual.length) synced.manualFields = manual;
	return synced;
}

export async function syncSkripsiHub(existing?: any) {
	const hub: any = { ...DEFAULT_SKRIPSI_HUB, ...(existing || {}) };
	try {
		const $ = await loadPage(TI_SKRIPSI);
		$('header, footer, nav').remove();
		const docs: { name: string; url: string }[] = [];
		const links: { label: string; url: string }[] = [];
		$('a[href]').each((_, el) => {
			const label = $(el).text().replace(/\s+/g, ' ').trim() || 'Dokumen';
			if (isJunkLinkLabel(label)) return;
			if (
				/organization|lecturer|laborator|curriculum|collaboration|management|undergraduate|graduate|profile|roadmap|publication|regulation|scopus|startup|start-up|software|apps|mbkm|mikrotik|product pkl|intellectual/i.test(
					label,
				)
			) {
				return;
			}
			const href = absUrl(($(el).attr('href') || '').replace(/&amp;/g, '&'), TI_SKRIPSI);
			if (!href || href === TI_SKRIPSI || href.startsWith(`${TI_SKRIPSI}#`)) return;
			if (/drive\.google\.com|docs\.google\.com|\.pdf(\?|$)/i.test(href)) {
				if (!docs.some((d) => d.url === href)) docs.push({ name: label.slice(0, 100), url: href });
			} else if (
				$(el).is('.ti-card-link') ||
				/periodization|seminar|thesis|skripsi|registration|daftar|form|sidang|kompre|proposal|yudisium|syarat/i.test(
					label,
				)
			) {
				if (!links.some((l) => l.url === href)) links.push({ label: label.slice(0, 100), url: href });
			}
		});
		if (docs[0]) hub.sopPdf = docs[0].url;
		if (docs.length) hub.documents = docs.slice(0, 15);
		if (links.length) hub.actionLinks = links.slice(0, 15);

		const subjects = parseThesisCards($);
		if (!subjects.length) throw new Error('kartu mata kuliah tidak ditemukan');
		const intro = oneLine($('.thesis-card').first().closest('.elementor-widget-container, body').find('p').first().text());
		if (intro) hub.intro = intro;
		hub.subjects = subjects;
		hub.sections = subjectsToSections(subjects);

		const steps = parseThesisSteps(await loadPage(TI_SKRIPSI_STEPS));
		if (steps.length) {
			hub.steps = steps;
			// Alurnya kini berupa teks; gambar lama memuat syarat yang sudah berubah
			hub.flowchartImageUrl = '';
			hub.flowchartSourceUrl = '';
		}

		hub.hubUrl = TI_SKRIPSI;
		hub.syncedAt = new Date().toISOString();
		delete hub.syncError;
	} catch (err) {
		console.warn('Skripsi hub scrape failed:', err);
		hub.syncedAt = new Date().toISOString();
		hub.syncError = String((err as Error)?.message || err);
	}
	return sanitizeHubResource(keepManualFields(existing, hub));
}

export async function syncPklHub(existing?: any) {
	const hub: any = {
		...DEFAULT_PKL_HUB,
		...(existing || {}),
		templates: [...(existing?.templates || [])],
	};
	try {
		const $ = await loadPage(TI_PKL);
		$('header, footer, nav').remove();
		const templates: { name: string; url: string }[] = [];
		$('a[href]').each((_, el) => {
			const href = absUrl(($(el).attr('href') || '').replace(/&amp;/g, '&'), TI_PKL);
			let name = documentCardName($, el);
			name = name.replace(/\s*\[DOWNLOAD HERE\]\s*/gi, '').replace(/\s*:\s*$/, '').trim();
			if (isJunkLinkLabel(name)) return;
			if (/drive\.google\.com|docs\.google\.com|\.pdf/i.test(href)) {
				if (!templates.some((t) => t.url === href)) templates.push({ name: name.slice(0, 100), url: href });
			}
		});
		if (templates.length) hub.templates = templates.slice(0, 20);

		const mainText = extractElementorMainText($);
		const hero = oneLine($('.pkl-hero').first().find('p').toArray().filter((p) => !$(p).is('.tr-id')).map((p) => $(p).text()).join(' '));
		const guideIdx = mainText.search(/Guidelines (and|&) Templates/i);
		const introSource = hero || (guideIdx > 0 ? mainText.slice(0, guideIdx) : mainText);
		hub.intro = introSource.replace(/\s+/g, ' ').trim().slice(0, 2500);
		const footer = oneLine($('.pkl-footer-box').first().text());
		hub.notes = footer ? [footer.match(/Laporan Akhir\s*:.*$/i)?.[0] || footer.replace(/^[^\w]+/, '')] : extractPklNotes(mainText);
		hub.sections = hub.templates.length ? [] : extractPageSections($, TI_PKL);

		const remoteImg = pickFlowchartImageUrl($, TI_PKL);
		if (remoteImg) {
			const local = await downloadImageToLocal(remoteImg, UPLOADS_PKL, 'alur-pkl.jpg');
			hub.flowchartImageUrl = local || remoteImg;
			hub.flowchartSourceUrl = remoteImg;
		}

		hub.hubUrl = TI_PKL;
		hub.syncedAt = new Date().toISOString();
		delete hub.syncError;
	} catch (err) {
		console.warn('PKL hub scrape failed:', err);
		hub.syncedAt = new Date().toISOString();
		hub.syncError = String((err as Error)?.message || err);
	}
	return sanitizeHubResource(keepManualFields(existing, hub));
}

export { buildDefaultStudentHub };

export async function runStudentResourcesSync(existingHub?: any): Promise<{
	hub: ReturnType<typeof buildDefaultStudentHub>;
	summary: StudentHubSyncResult;
}> {
	const hub = buildDefaultStudentHub(existingHub);
	const summary: StudentHubSyncResult = {
		ok: true,
		calendarYears: [],
		calendarSkipped: [],
		announcementCount: 0,
		skripsiOk: false,
		pklTemplates: 0,
		warnings: [],
	};
	const warn = (part: string, err: unknown) => summary.warnings.push(`${part}: ${readableSyncError(err)}`);

	try {
		const cal = await syncAcademicCalendars(hub.academicCalendars || {});
		hub.academicCalendars = cal.map;
		summary.calendarYears = cal.found;
		summary.calendarSkipped = cal.skipped;
	} catch (err: any) {
		console.error('Calendar sync error:', err);
		summary.ok = false;
		summary.error = err?.message || 'calendar_failed';
		warn('Kalender', err);
	}

	const prevAnnouncements = Array.isArray(existingHub?.announcements)
		? existingHub.announcements
		: [];
	try {
		const hidden = new Set(hub.hiddenAnnouncements);
		// Yang ditulis sendiri di dashboard ikut dipertahankan, yang disembunyikan tidak muncul lagi
		const manual = prevAnnouncements.filter((a: any) => a?.source === 'manual');
		const nextAnn = [...manual, ...(await syncAnnouncementsFeed(prevAnnouncements, summary.warnings))].filter((a) => !hidden.has(a.url));
		// Keep-on-fail / keep-on-empty: never wipe a good cache with a failed/empty scrape
		if (nextAnn.length > 0) {
			hub.announcements = nextAnn;
		} else if (prevAnnouncements.length > 0) {
			hub.announcements = prevAnnouncements;
			console.warn('Announcements sync returned empty — keeping previous list');
		} else {
			hub.announcements = [];
		}
		summary.announcementCount = hub.announcements.length;
	} catch (err) {
		console.warn('Announcements sync error:', err);
		hub.announcements = prevAnnouncements;
		summary.announcementCount = prevAnnouncements.length;
	}

	try {
		const prevSkripsi = hub.skripsiHub;
		hub.skripsiHub = await syncSkripsiHub(hub.skripsiHub);
		if (hub.skripsiHub.syncError && prevSkripsi) {
			hub.skripsiHub = mergeHubKeepRichFields(prevSkripsi, hub.skripsiHub);
		}
		summary.skripsiOk = !hub.skripsiHub.syncError;
		if (hub.skripsiHub.syncError) warn('Skripsi', hub.skripsiHub.syncError);
	} catch (err) {
		console.warn('Skripsi sync error:', err);
	}

	try {
		const prevPkl = hub.pklHub;
		hub.pklHub = await syncPklHub(hub.pklHub);
		if (hub.pklHub.syncError && prevPkl) {
			hub.pklHub = mergeHubKeepRichFields(prevPkl, hub.pklHub);
		}
		summary.pklTemplates = hub.pklHub.templates?.length || 0;
		if (hub.pklHub.syncError) warn('PKL', hub.pklHub.syncError);
	} catch (err) {
		console.warn('PKL sync error:', err);
	}

	try {
		const rows = parseCampusScholarships(await loadPage(TI_SCHOLARSHIPS));
		if (rows.length) hub.campusScholarships = rows;
	} catch (err) {
		warn('Beasiswa', err);
	}
	(hub as any).hubVersion = HUB_VERSION;

	return { hub, summary };
}

/** Prefer previous rich scraped fields when the new sync errored or left them blank. */
function mergeHubKeepRichFields(prev: any, next: any) {
	const out = { ...prev, ...next };
	const keepIfEmpty = [
		'intro',
		'subjects',
		'flowchartImageUrl',
		'flowchartSourceUrl',
		'notes',
		'templates',
		'documents',
		'actionLinks',
		'sections',
		'steps',
		'registrationHints',
		'pedomanPdf',
		'sopPdf',
	] as const;
	for (const key of keepIfEmpty) {
		const n = next?.[key];
		const p = prev?.[key];
		const empty =
			n == null ||
			n === '' ||
			(Array.isArray(n) && n.length === 0);
		if (empty && p != null && !(Array.isArray(p) && p.length === 0) && p !== '') {
			out[key] = p;
		}
	}
	return out;
}

/** Lightweight announcements-only sync for daily cron */
export async function runAnnouncementsOnlySync(existingHub?: any) {
	const hub = buildDefaultStudentHub(existingHub);
	hub.announcements = await syncAnnouncementsFeed(hub.announcements);
	return hub;
}
