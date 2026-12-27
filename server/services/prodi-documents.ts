/**
 * Dokumen resmi prodi (sertifikat akreditasi, SK, kalender) dibuka lewat salinan di server ini.
 *
 * Situs sumbernya sering lambat atau menolak sambungan, sehingga pratinjau langsung kerap gagal.
 * Berkas diambil sekali dengan beberapa percobaan, disimpan di disk, lalu dilayani dari sini.
 * Salinan lama tetap dipakai selama berkas barunya belum berhasil diambil.
 */
import { createHash, randomUUID } from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { Readable, Transform } from 'stream';
import { pipeline } from 'stream/promises';
import { guardServerFetchUrl, safeServerFetch } from '../lib/server-fetch-guard';

const DIR = process.env.PRODI_DOC_CACHE_DIR || path.join(os.tmpdir(), 'hmps-prodi-docs');
const MAX_FILE = 40 * 1024 * 1024;
const MAX_TOTAL = 600 * 1024 * 1024;
const FRESH_MS = 30 * 24 * 60 * 60 * 1000;
const GONE_MS = 60 * 60 * 1000;
const TIMEOUT_MS = 60_000;
const MAX_PARALLEL = 4;

/** Jenis yang aman ditampilkan dari alamat situs ini. HTML dan SVG bisa memuat skrip, jadi tidak pernah dilayani. */
const TYPES: Record<string, string> = {
	'application/pdf': 'pdf',
	'image/jpeg': 'jpg',
	'image/png': 'png',
	'image/webp': 'webp',
	'image/gif': 'gif',
};
const TYPE_BY_EXT = Object.fromEntries(Object.entries(TYPES).map(([type, ext]) => [ext, type]));

export type ProdiDocument = { file: string; type: string };
export type ProdiDocumentIssue = 'gone' | 'slow' | 'unsupported' | 'rejected';

export class ProdiDocumentError extends Error {
	constructor(
		readonly issue: ProdiDocumentIssue,
		readonly status: number,
		message: string,
	) {
		super(message);
	}
}

const keyOf = (url: string) => createHash('sha256').update(url).digest('hex').slice(0, 40);
const inFlight = new Map<string, Promise<ProdiDocument>>();
const gone = new Map<string, number>();
let active = 0;
const waiting: (() => void)[] = [];

async function slot<T>(run: () => Promise<T>): Promise<T> {
	if (active >= MAX_PARALLEL) await new Promise<void>((resolve) => waiting.push(resolve));
	active++;
	try {
		return await run();
	} finally {
		active--;
		waiting.shift()?.();
	}
}

async function findStored(key: string): Promise<(ProdiDocument & { age: number }) | null> {
	for (const ext of Object.keys(TYPE_BY_EXT)) {
		const file = path.join(DIR, `${key}.${ext}`);
		const stat = await fs.promises.stat(file).catch(() => null);
		if (stat?.size) return { file, type: TYPE_BY_EXT[ext], age: Date.now() - stat.mtimeMs };
	}
	return null;
}

/** Menjaga ukuran folder: berkas yang paling lama tidak diperbarui dihapus lebih dulu. */
async function trim(): Promise<void> {
	const names = await fs.promises.readdir(DIR).catch(() => [] as string[]);
	const files = await Promise.all(
		names
			.filter((n) => /^[0-9a-f]{40}\.\w+$/.test(n))
			.map(async (n) => {
				const file = path.join(DIR, n);
				const stat = await fs.promises.stat(file).catch(() => null);
				return { file, size: stat?.size ?? 0, at: stat?.mtimeMs ?? 0 };
			}),
	);
	let total = files.reduce((n, f) => n + f.size, 0);
	for (const f of files.sort((a, b) => a.at - b.at)) {
		if (total <= MAX_TOTAL) break;
		await fs.promises.unlink(f.file).catch(() => undefined);
		total -= f.size;
	}
}

/** Sebagian server mengirim jenis umum (octet-stream), jadi tanda di awal berkas ikut diperiksa. */
async function detectType(file: string, declared: string): Promise<string | null> {
	const handle = await fs.promises.open(file, 'r');
	try {
		const head = Buffer.alloc(12);
		await handle.read(head, 0, 12, 0);
		if (head.subarray(0, 4).toString('latin1') === '%PDF') return 'application/pdf';
		if (head[0] === 0xff && head[1] === 0xd8) return 'image/jpeg';
		if (head.subarray(1, 4).toString('latin1') === 'PNG') return 'image/png';
		if (head.subarray(0, 3).toString('latin1') === 'GIF') return 'image/gif';
		if (head.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
		// PDF lama kadang diawali beberapa bita sampah
		return declared === 'application/pdf' ? declared : null;
	} finally {
		await handle.close();
	}
}

async function download(url: string, key: string): Promise<ProdiDocument> {
	await fs.promises.mkdir(DIR, { recursive: true });
	const temp = path.join(DIR, `${key}.${randomUUID()}.part`);
	try {
		const response = await safeServerFetch(url, {
			signal: AbortSignal.timeout(TIMEOUT_MS),
			userAgent: 'Mozilla/5.0 (compatible; HMPS-Prodi-Preview/2.0)',
		});
		if (response.status === 404 || response.status === 410) {
			await response.body?.cancel().catch(() => undefined);
			gone.set(key, Date.now());
			throw new ProdiDocumentError('gone', 404, 'Berkas ini sudah tidak ada di situs sumbernya.');
		}
		if (!response.ok || !response.body) {
			await response.body?.cancel().catch(() => undefined);
			throw new ProdiDocumentError('slow', 502, 'Situs sumber sedang tidak bisa mengirim berkas ini.');
		}
		const declared = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
		if (/html|xml|javascript|svg/.test(declared)) {
			await response.body.cancel().catch(() => undefined);
			throw new ProdiDocumentError('unsupported', 415, 'Alamat ini berupa halaman web, bukan berkas dokumen.');
		}
		let size = 0;
		const limiter = new Transform({
			transform(chunk, _enc, done) {
				size += chunk.length;
				done(size > MAX_FILE ? new ProdiDocumentError('unsupported', 413, 'Berkas ini terlalu besar untuk pratinjau.') : null, chunk);
			},
		});
		await pipeline(Readable.fromWeb(response.body as any), limiter, fs.createWriteStream(temp));
		const type = await detectType(temp, declared);
		if (!type) throw new ProdiDocumentError('unsupported', 415, 'Jenis berkas ini tidak bisa ditampilkan di sini.');
		const file = path.join(DIR, `${key}.${TYPES[type]}`);
		await fs.promises.rename(temp, file);
		gone.delete(key);
		void trim();
		return { file, type };
	} catch (error) {
		await fs.promises.unlink(temp).catch(() => undefined);
		if (error instanceof ProdiDocumentError) throw error;
		const status = (error as { statusCode?: number })?.statusCode;
		if (status) throw new ProdiDocumentError('rejected', status, (error as Error).message);
		throw new ProdiDocumentError('slow', 504, 'Situs sumber terlalu lama menjawab.');
	}
}

function fetchDocument(url: string, key: string): Promise<ProdiDocument> {
	const running = inFlight.get(key);
	if (running) return running;
	const job = slot(async () => {
		for (let attempt = 1; ; attempt++) {
			try {
				return await download(url, key);
			} catch (error) {
				const retry = error instanceof ProdiDocumentError && error.issue === 'slow' && attempt < 3;
				if (!retry) throw error;
				await new Promise((r) => setTimeout(r, attempt * 1500));
			}
		}
	}).finally(() => inFlight.delete(key));
	inFlight.set(key, job);
	return job;
}

/** Salinan dokumen siap kirim. Melempar ProdiDocumentError dengan penjelasan yang aman untuk pengunjung. */
export async function getProdiDocument(rawUrl: string): Promise<ProdiDocument> {
	const guard = guardServerFetchUrl(rawUrl);
	if (!guard.ok) throw new ProdiDocumentError('rejected', guard.status, guard.message);
	const url = guard.url.toString();
	const key = keyOf(url);
	const stored = await findStored(key);
	if (stored) {
		if (stored.age > FRESH_MS) void fetchDocument(url, key).catch(() => undefined);
		return stored;
	}
	if (Date.now() - (gone.get(key) ?? 0) < GONE_MS) {
		throw new ProdiDocumentError('gone', 404, 'Berkas ini sudah tidak ada di situs sumbernya.');
	}
	return fetchDocument(url, key);
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Halaman kecil di dalam bingkai pratinjau, menggantikan pesan JSON mentah. */
export function prodiDocumentErrorPage(message: string, url: string): string {
	const safeUrl = /^https?:\/\//i.test(url) ? escapeHtml(url) : '';
	return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Berkas belum bisa dibuka</title><style>:root{color-scheme:light dark}body{margin:0;min-height:100vh;display:grid;place-content:center;gap:14px;padding:24px;box-sizing:border-box;text-align:center;font:16px/1.5 system-ui,sans-serif;background:light-dark(#fff,#0e1130);color:light-dark(#0b1030,#eef3fb)}h1{font-size:20px;margin:0}p{margin:0;max-width:44ch}a{color:light-dark(#0b63c4,#48bef4);font-weight:600}</style></head><body><h1>Berkas belum bisa dibuka</h1><p>${escapeHtml(message)}</p>${safeUrl ? `<p><a href="${safeUrl}" target="_blank" rel="noopener noreferrer">Coba buka di situs sumbernya</a></p>` : ''}</body></html>`;
}

// ---- Persiapan di latar: dokumen akreditasi disalin lebih dulu, dan tautan yang mati ditandai

export type ProdiLinkIssue = 'gone' | 'restricted';
const STATUS_FILE = path.join(DIR, 'link-status.json');
/** Naikkan saat jenis tautan yang diperiksa bertambah */
const AUDIT_VERSION = 2;
const AUDIT_EVERY_MS = 7 * 24 * 60 * 60 * 1000;
let linkIssues: Record<string, ProdiLinkIssue> = {};
let auditedAt = 0;

/** Tautan materi dan dokumen yang diketahui terhapus atau dikunci pemiliknya. */
export const getProdiLinkIssues = () => linkIssues;

const isGoogleFile = (host: string) => host === 'drive.google.com' || host === 'docs.google.com';
const isAuditable = (url: string) => {
	try {
		const { protocol, hostname } = new URL(url);
		return /^https?:$/.test(protocol) && (isGoogleFile(hostname) || hostname.endsWith('.uin-malang.ac.id'));
	} catch {
		return false;
	}
};

async function checkLink(url: string): Promise<ProdiLinkIssue | null | undefined> {
	try {
		const response = await fetch(url, {
			redirect: 'manual',
			signal: AbortSignal.timeout(30_000),
			headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140 Safari/537.36', Accept: 'text/html,*/*' },
		});
		await response.body?.cancel().catch(() => undefined);
		if (response.status === 404 || response.status === 410) return 'gone';
		if (isGoogleFile(new URL(url).hostname)) {
			if (response.status === 401 || response.status === 403) return 'restricted';
			if (/accounts\.google\.com/.test(response.headers.get('location') || '')) return 'restricted';
		}
		return response.status < 400 ? null : undefined;
	} catch (error) {
		// Nama hostnya sudah tidak terdaftar; gangguan lain bisa jadi hanya di sisi server ini
		if ((error as any)?.cause?.code === 'ENOTFOUND') return 'gone';
		return undefined;
	}
}

type Row = Record<string, any>;

function collectLinks(content: Row): { documents: string[]; links: string[] } {
	const documents = new Set<string>();
	const links = new Set<string>();
	for (const level of ['s1', 's2', 's3']) {
		const data = content.accreditation?.[level];
		if (data?.sourceUrl) links.add(data.sourceUrl);
		for (const item of data?.items ?? []) {
			if (!item?.downloadUrl) continue;
			links.add(item.downloadUrl);
			documents.add(item.downloadUrl);
		}
	}
	const byLevel = Object.values((content.curriculumByLevel ?? {}) as Record<string, Row>).flatMap((years) => Object.values(years));
	for (const curriculum of [content.curriculum, ...byLevel] as Row[]) {
		if (!curriculum) continue;
		for (const key of ['curriculumUrl', 'guidebookUrl', 'officialUrl']) if (curriculum[key]) links.add(curriculum[key]);
		for (const res of curriculum.subjectRpsResources ?? []) {
			for (const file of [...(res?.materiPpt ?? []), ...(res?.linkFile ?? [])]) if (file?.url) links.add(file.url);
		}
	}
	for (const portal of content.studentHub?.portals ?? []) if (portal?.url) links.add(portal.url);
	return { documents: Array.from(documents), links: Array.from(links).filter(isAuditable) };
}

let preparing = false;

export async function prepareProdiDocuments(loadContent: () => Promise<Row>): Promise<void> {
	if (preparing) return;
	preparing = true;
	try {
		await fs.promises.mkdir(DIR, { recursive: true });
		if (!auditedAt) {
			const saved = await fs.promises.readFile(STATUS_FILE, 'utf8').then(JSON.parse).catch(() => null);
			if (saved?.issues) {
				linkIssues = saved.issues;
				auditedAt = saved.version === AUDIT_VERSION ? Number(saved.at) || 0 : 0;
			}
		}
		const { documents, links } = collectLinks(await loadContent());
		for (const url of documents) {
			const guard = guardServerFetchUrl(url);
			if (!guard.ok || (await findStored(keyOf(guard.url.toString())))) continue;
			await getProdiDocument(url).catch(() => undefined);
			await new Promise((r) => setTimeout(r, 1500));
		}
		if (Date.now() - auditedAt < AUDIT_EVERY_MS) return;
		const next: Record<string, ProdiLinkIssue> = {};
		const queue = [...links];
		await Promise.all(
			Array.from({ length: 3 }, async () => {
				for (let url = queue.shift(); url; url = queue.shift()) {
					const issue = await checkLink(url);
					// Situs yang sedang tidak menjawab tidak dianggap mati: pakai hasil pemeriksaan sebelumnya
					const known = issue === undefined ? linkIssues[url] : issue;
					if (known) next[url] = known;
					await new Promise((r) => setTimeout(r, 250));
				}
			}),
		);
		linkIssues = next;
		auditedAt = Date.now();
		await fs.promises.writeFile(STATUS_FILE, JSON.stringify({ version: AUDIT_VERSION, at: auditedAt, issues: next }));
	} finally {
		preparing = false;
	}
}

export function startProdiDocuments(loadContent: () => Promise<Row>): void {
	const run = () => void prepareProdiDocuments(loadContent).catch((err) => console.warn('[prodi-documents]', (err as Error).message));
	const first = setTimeout(run, 90_000);
	first.unref?.();
	const daily = setInterval(run, 24 * 60 * 60 * 1000);
	daily.unref?.();
}
