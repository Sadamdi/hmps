import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

type IndexNowSource = 'berita' | 'event' | 'library';

function isIndexNowEnabled(): boolean {
	const raw = String(process.env.INDEXNOW_ENABLED || '')
		.trim()
		.toLowerCase();
	return raw === '1' || raw === 'true' || raw === 'yes';
}

function getHost(): string {
	return String(
		process.env.INDEXNOW_HOST || 'https://himatif-encoder.com',
	).trim();
}

function getKey(): string {
	return String(process.env.INDEXNOW_KEY || '').trim();
}

function getKeyLocation(host: string): string {
	const cfg = String(process.env.INDEXNOW_KEY_LOCATION || '').trim();
	if (cfg) return cfg;
	const key = getKey();
	if (!key) return '';
	return `${host.replace(/\/+$/, '')}/${key}.txt`;
}

function normalizePath(pathname: string): string {
	const p = String(pathname || '').trim();
	if (!p) return '/';
	return p.startsWith('/') ? p : `/${p}`;
}

function shouldSkipPath(pathname: string): boolean {
	const p = normalizePath(pathname);
	// Skip private or non-indexable paths.
	if (p.startsWith('/dashboard')) return true;
	if (p.startsWith('/api')) return true;
	if (p === '/login' || p === '/error') return true;
	return false;
}

/** Halaman hub inti yang ikut di-ping saat konten publish (bukan scrape seluruh situs). */
export const INDEXNOW_HUB_PATHS = [
	'/',
	'/berita',
	'/events',
	'/library',
	'/profil',
	'/kelembagaan',
	'/prodi',
	'/toko',
] as const;

function isLikelyPublicContentPath(pathname: string): boolean {
	const p = normalizePath(pathname);
	if (
		p.startsWith('/berita/') ||
		p.startsWith('/events/') ||
		p.startsWith('/library/') ||
		p.startsWith('/toko/') ||
		p === '/ruang-mahasiswa/karya' ||
		p.startsWith('/ruang-mahasiswa/karya/')
	) {
		return true;
	}
	return (INDEXNOW_HUB_PATHS as readonly string[]).includes(p);
}

async function postIndexNow(urls: string[]): Promise<void> {
	if (!isIndexNowEnabled()) return;
	const key = getKey();
	if (!key) {
		console.warn('[indexnow] enabled but INDEXNOW_KEY is empty');
		return;
	}
	const host = getHost().replace(/\/+$/, '');
	const endpoint = String(
		process.env.INDEXNOW_ENDPOINT || 'https://api.indexnow.org/indexnow',
	).trim();
	const keyLocation = getKeyLocation(host);

	if (!endpoint) {
		console.warn('[indexnow] endpoint is empty');
		return;
	}

	const uniqueUrls = Array.from(new Set(urls.filter(Boolean)));
	if (uniqueUrls.length === 0) return;

	const payload = {
		host: host.replace(/^https?:\/\//, ''),
		key,
		keyLocation,
		urlList: uniqueUrls,
	};

	const startedAt = Date.now();
	const res = await fetch(endpoint, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json; charset=utf-8' },
		body: JSON.stringify(payload),
	});
	if (!res.ok) {
		const txt = await res.text().catch(() => '');
		throw new Error(`HTTP ${res.status} ${res.statusText} ${txt}`.trim());
	}
	console.log(
		`[indexnow] ping success (${uniqueUrls.length} urls) in ${Date.now() - startedAt}ms`,
	);
}

function pickInterestingPaths(paths: string[]): string[] {
	const normalized = paths
		.map((p) => normalizePath(p))
		.filter((p) => !shouldSkipPath(p))
		.filter((p) => isLikelyPublicContentPath(p));
	return Array.from(new Set(normalized));
}

export async function pingIndexNowPaths(paths: string[]): Promise<void> {
	const host = getHost().replace(/\/+$/, '');
	const selected = pickInterestingPaths(paths);
	if (selected.length === 0) return;
	const urls = selected.map((p) => `${host}${p}`);
	await postIndexNow(urls);
}

export async function pingIndexNowForContent(opts: {
	source: IndexNowSource;
	slugOrPath?: string;
	year?: number;
	eventSlug?: string;
}): Promise<void> {
	const host = getHost().replace(/\/+$/, '');
	const urls: string[] = [];

	if (opts.source === 'berita' && opts.slugOrPath) {
		const slug = String(opts.slugOrPath).replace(/^\/+|\/+$/g, '');
		if (slug) {
			urls.push(`${host}/berita/${slug}`);
			urls.push(`${host}/berita`);
		}
	}

	if (opts.source === 'event') {
		const y = Number(opts.year);
		const slug = String(opts.eventSlug || '').replace(/^\/+|\/+$/g, '');
		if (Number.isFinite(y) && slug) {
			urls.push(`${host}/events/${y}/${slug}`);
			urls.push(`${host}/events/${y}`);
			urls.push(`${host}/events`);
		}
	}

	if (opts.source === 'library' && opts.slugOrPath) {
		const slug = String(opts.slugOrPath).replace(/^\/+|\/+$/g, '');
		if (slug) {
			urls.push(`${host}/library/${slug}`);
			urls.push(`${host}/library`);
		}
	}

	if (urls.length === 0) return;
	await postIndexNow(urls);
}

/** Ping halaman hub publik (/, /berita, /events, …). */
export async function pingIndexNowHubPages(): Promise<void> {
	await pingIndexNowPaths([...INDEXNOW_HUB_PATHS]);
}

/**
 * Helper to build a deterministic key suggestion when ops has not provisioned
 * one yet. This is only diagnostic and never used as runtime key.
 */
export function suggestIndexNowKey(seed?: string): string {
	const s = String(seed || process.env.HOSTNAME || 'himatif-encoder');
	return crypto.createHash('sha256').update(s).digest('hex').slice(0, 32);
}

// ── Pemantau perubahan: apa pun sumber editnya (dashboard, sinkron prodi, karya), URL publik yang
// baru atau isinya berubah dikirim ke IndexNow. Sidik = isi HTML server tiap halaman di sitemap.

const WATCH_STATE = path.resolve(process.cwd(), '.cache', 'indexnow-pages.json');

async function scanAndPing(port: number): Promise<void> {
	const local = `http://127.0.0.1:${port}`;
	const host = getHost().replace(/\/+$/, '');
	const init = () => ({
		headers: { 'User-Agent': 'Mozilla/5.0 (compatible; HimatifIndexNow/1.0)', Accept: 'text/html,application/xml' },
		redirect: 'manual' as const,
		signal: AbortSignal.timeout(30_000),
	});
	const sm = await fetch(`${local}/sitemap.xml`, init());
	if (!sm.ok) return;
	const locs = Array.from((await sm.text()).matchAll(/<loc>([^<]+)<\/loc>/g), (m) => m[1].replace(/&amp;/g, '&'));
	// Sitemap minimal (database mati): jangan sentuh catatan.
	if (locs.length < 20) return;

	let seen: Record<string, string> = {};
	try {
		seen = JSON.parse(fs.readFileSync(WATCH_STATE, 'utf-8'));
	} catch {
		/* pertama kali: semua URL dikirim sekali */
	}
	const next: Record<string, string> = {};
	const changed: string[] = [];
	for (const loc of locs) {
		if (!loc.startsWith(host)) continue;
		try {
			const res = await fetch(local + loc.slice(host.length), init());
			if (res.status !== 200) throw new Error(String(res.status));
			const html = await res.text();
			const root = html.split('<div id="root">')[1] || '';
			const title = html.match(/<title>([\s\S]*?)<\/title>/)?.[1] || '';
			const hash = crypto.createHash('sha1').update(title + root.replace(/\/assets\/[^"' ]+/g, '')).digest('hex');
			next[loc] = hash;
			if (seen[loc] !== hash) changed.push(loc);
		} catch {
			if (seen[loc]) next[loc] = seen[loc];
		}
		await new Promise((r) => setTimeout(r, 400));
	}
	if (changed.length) await postIndexNow(changed);
	fs.mkdirSync(path.dirname(WATCH_STATE), { recursive: true });
	fs.writeFileSync(WATCH_STATE, JSON.stringify(next));
}

export function startIndexNowWatcher(port: number): void {
	if (process.env.NODE_ENV !== 'production' || process.env.HMPS_TEST_PORT || !isIndexNowEnabled()) return;
	let running = false;
	const tick = () => {
		if (running) return;
		running = true;
		scanAndPing(port)
			.catch((err) => console.warn('[indexnow] pemantau:', err?.message || err))
			.finally(() => {
				running = false;
			});
	};
	setTimeout(tick, 3 * 60_000).unref();
	setInterval(tick, 60 * 60_000).unref();
}
