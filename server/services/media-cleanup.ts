/**
 * Pembersihan berkas unggahan yang tidak dipakai lagi, sekali sehari.
 *
 * 1. Berkas di tempat sampah yang dirujuk lagi (mis. setelah database dipulihkan) dikembalikan.
 * 2. Berkas yang namanya tidak ada di database mana pun, di kode, maupun di hasil build dipindah ke tempat sampah.
 * 3. Isi tempat sampah yang lebih tua dari `days` hari dihapus permanen.
 *
 * Gagal aman: bila satu koleksi saja tidak bisa dibaca, atau calon yang dibuang terlalu banyak, tidak ada yang dipindah.
 */
import fs from 'fs';
import path from 'path';
import odm from '../../db/pg';
import { listTrash, MEDIA_ROOT, purgeTrash, restoreTrash, trashPath } from '../lib/media-trash';
import { undoDbName } from './db-sync';
import { heldFiles, purgeEntries } from './recycle-bin';

/** Folder yang diisi pengguna. Aset tetap situs (`3d`, `fonts`, `templates`) tidak ikut. */
const ROOTS = [
	'uploads',
	'attached_assets/benner',
	'attached_assets/community',
	'attached_assets/general',
	'attached_assets/organization',
	'attached_assets/content',
	'attached_assets/filosofi',
];
/** Dikelola layanan lain. */
const SKIP_DIRS = /^uploads\/(_quarantine|og-cache|temp[^/]*|prodi)(\/|$)/;
/** Catatan teknis yang menyebut berkas tanpa memakainya. */
const LOG_COLLECTIONS = new Set([
	'fileuploads', 'tempuploads', 'activities', 'page_visits', 'visitor_stats', 'security_events',
	'login_attempts', 'systemerrors', 'dbsyncstate', 'sessions', 'mediacleanup', 'recyclebin',
]);
const MIN_AGE_MS = 7 * 86_400_000;
/** Lebih dari ini dianggap salah baca, bukan sampah sungguhan. */
const MAX_SHARE = 0.35;
const STATE = 'mediacleanup';

export interface MediaCleanupConfig {
	enabled: boolean;
	days: number;
}
export interface MediaCleanupRun {
	at: Date;
	scanned: number;
	trashed: number;
	trashedBytes: number;
	restored: number;
	purged: number;
	purgedBytes: number;
	error?: string;
	sample: string[];
}

const stateCollection = () => odm.connection.db!.collection<any>(STATE);

export async function readMediaCleanup(): Promise<MediaCleanupConfig & { lastRun?: MediaCleanupRun }> {
	const doc = await stateCollection().findOne({ _id: 'main' });
	return { enabled: doc?.enabled !== false, days: clampDays(doc?.days), lastRun: doc?.lastRun };
}

export const clampDays = (value: unknown) => Math.min(365, Math.max(1, Math.round(Number(value)) || 30));

export async function saveMediaCleanup(config: Partial<MediaCleanupConfig>): Promise<void> {
	const set: Record<string, unknown> = {};
	if (typeof config.enabled === 'boolean') set.enabled = config.enabled;
	if (config.days !== undefined) set.days = clampDays(config.days);
	if (Object.keys(set).length) await stateCollection().updateOne({ _id: 'main' }, { $set: set }, { upsert: true });
}

interface DiskFile {
	rel: string;
	size: number;
	mtime: number;
}

export function listMediaFiles(): DiskFile[] {
	const out: DiskFile[] = [];
	const walk = (rel: string) => {
		const dir = path.join(MEDIA_ROOT, rel);
		if (SKIP_DIRS.test(rel) || !fs.existsSync(dir)) return;
		for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
			const next = `${rel}/${e.name}`;
			if (e.isDirectory()) walk(next);
			else if (e.isFile() && !e.name.startsWith('.')) {
				const s = fs.statSync(path.join(MEDIA_ROOT, next));
				out.push({ rel: next, size: s.size, mtime: s.mtimeMs });
			}
		}
	};
	ROOTS.forEach(walk);
	return out;
}

/** `uploads/uploads/x` atau `benner/benner/x`: salinan dari folder yang tergandakan, bila `uploads/x` masih ada. */
function doubledTwin(rel: string, all: Set<string>): string | null {
	const parts = rel.split('/');
	for (let i = 1; i < parts.length - 1; i++) {
		if (parts[i] !== parts[i - 1]) continue;
		const twin = [...parts.slice(0, i), ...parts.slice(i + 1)].join('/');
		if (all.has(twin)) return twin;
	}
	return null;
}

/** Teks yang dicari di dokumen dan kode untuk satu berkas. Ada satu saja berarti berkas dipakai. */
function needles(rel: string, doubled: boolean): string[] {
	if (doubled) return [rel, encodeURI(rel)];
	const base = path.posix.basename(rel);
	const stem = base.replace(/\.[^.]+$/, '');
	return Array.from(new Set([base, encodeURIComponent(base), encodeURI(base), ...(stem.length >= 12 ? [stem] : [])]));
}

/** Berkas yang tidak disebut di teks mana pun. `texts` dibaca satu per satu supaya memori kecil. */
export async function findUnused(files: DiskFile[], texts: AsyncIterable<string>, now = Date.now()): Promise<DiskFile[]> {
	const all = new Set(files.map((f) => f.rel));
	let open = files
		.filter((f) => now - f.mtime > MIN_AGE_MS)
		.map((file) => ({ file, needles: needles(file.rel, !!doubledTwin(file.rel, all)).map((n) => n.toLowerCase()) }));
	for await (const text of texts) {
		// Beri giliran ke permintaan pengunjung di antara potongan
		await new Promise((done) => setImmediate(done));
		const hay = text.toLowerCase();
		open = open.filter((o) => !o.needles.some((n) => hay.includes(n)));
		if (!open.length) break;
	}
	return open.map((o) => o.file);
}

async function databaseNames(): Promise<string[]> {
	const { Community } = await import('../../db/models');
	const main = odm.connection.name;
	const tenants = ((await Community.find({}, 'dbName').lean()) as any[]).map((c) => String(c.dbName || '')).filter(Boolean);
	return [main, ...tenants].flatMap((name) => [name, undoDbName(name)]);
}

/** Database situs utama dan semua komunitas, tanpa salinan undo. */
async function siteDatabases() {
	const client = odm.connection.getClient();
	return (await databaseNames()).filter((_, i) => i % 2 === 0).map((name) => client.db(name));
}

/** Berkas yang dikembalikan lewat halaman Sampah bersama isinya, jadi tidak ditawarkan sendiri-sendiri. */
export async function filesHeldByContent(): Promise<Set<string>> {
	return new Set((await Promise.all((await siteDatabases()).map(heldFiles))).flat());
}

/** Isi semua dokumen (situs utama, semua komunitas termasuk yang nonaktif, salinan undo), digabung per 200 KB. */
async function* databaseTexts(): AsyncGenerator<string> {
	const client = odm.connection.getClient();
	for (const name of await databaseNames()) {
		const db = client.db(name);
		for (const { name: coll } of await db.listCollections({}, { nameOnly: true }).toArray()) {
			if (LOG_COLLECTIONS.has(coll) || coll.startsWith('system.') || coll.startsWith('zz_')) continue;
			let chunk = '';
			for await (const doc of db.collection(coll).find({})) {
				chunk += `${JSON.stringify(doc)}\n`;
				if (chunk.length > 200_000) {
					yield chunk;
					chunk = '';
				}
			}
			if (chunk) yield chunk;
		}
	}
}

/** Kode dan hasil build juga menyebut gambar bawaan. */
async function* codeTexts(): AsyncGenerator<string> {
	const found: string[] = [];
	const walk = (dir: string) => {
		if (!fs.existsSync(dir)) return;
		for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
			const full = path.join(dir, e.name);
			if (e.isDirectory()) {
				if (e.name !== 'node_modules') walk(full);
			} else if (/\.(tsx?|jsx?|mjs|cjs|css|html|json|xml|webmanifest)$/.test(e.name) && fs.statSync(full).size < 8_000_000) found.push(full);
		}
	};
	for (const dir of ['server', 'shared', 'client', 'public', 'dist']) walk(path.join(MEDIA_ROOT, dir));
	for (const file of found) {
		const text = await fs.promises.readFile(file, 'utf8');
		// Tumpang tindih supaya nama berkas tidak terbelah di batas potongan
		for (let at = 0; at < text.length; at += 200_000) yield text.slice(at, at + 201_000);
	}
}

async function* everyText(): AsyncGenerator<string> {
	yield* databaseTexts();
	yield* codeTexts();
}

/** Hanya melihat: semua berkas dan mana yang tidak dipakai. */
export async function scanMedia() {
	// Salah sambung ke database kosong akan membuat semua berkas tampak tidak dipakai
	if (!(await odm.connection.db!.collection('settings').findOne({}, { projection: { _id: 1 } }))) {
		throw new Error('Database situs utama tampak kosong; tidak ada yang dipindah');
	}
	const files = listMediaFiles();
	const all = new Set(files.map((f) => f.rel));
	const unused = (await findUnused(files, everyText())).map((f) => ({ ...f, twin: doubledTwin(f.rel, all) }));
	return { files, unused };
}

/** Berkas sampah yang masih dirujuk dengan jalur persisnya dan tidak ada di tempat asal. */
async function restoreReferenced(): Promise<number> {
	let waiting = listTrash().filter((e) => !fs.existsSync(path.join(MEDIA_ROOT, e.path)));
	const back: typeof waiting = [];
	if (waiting.length) {
		for await (const text of databaseTexts()) {
			waiting = waiting.filter((e) => {
				const used = text.includes(`/${e.path}`) || text.includes(`/${encodeURI(e.path)}`);
				if (used) back.push(e);
				return !used;
			});
			if (!waiting.length) break;
		}
	}
	// Terbaru dulu: bila berkas yang sama pernah dibuang dua kali, versi terakhir yang kembali
	return back.sort((a, b) => b.day.localeCompare(a.day)).filter((e) => restoreTrash(e)).length;
}

function removeEmptyDirs(rel: string): void {
	const dir = path.join(MEDIA_ROOT, rel);
	if (!fs.existsSync(dir)) return;
	for (const e of fs.readdirSync(dir, { withFileTypes: true })) if (e.isDirectory()) removeEmptyDirs(`${rel}/${e.name}`);
	if (!ROOTS.includes(rel) && !SKIP_DIRS.test(rel) && fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
}

let running = false;

export async function runMediaCleanup(): Promise<MediaCleanupRun> {
	if (running) throw new Error('Pembersihan sedang berjalan');
	running = true;
	const run: MediaCleanupRun = { at: new Date(), scanned: 0, trashed: 0, trashedBytes: 0, restored: 0, purged: 0, purgedBytes: 0, sample: [] };
	try {
		const { days } = await readMediaCleanup();
		run.restored = await restoreReferenced();
		const { files, unused } = await scanMedia();
		run.scanned = files.length;
		const real = unused.filter((f) => !f.twin);
		if (real.length > Math.max(50, files.length * MAX_SHARE)) {
			throw new Error(`${real.length} dari ${files.length} berkas tampak tidak dipakai; terlalu banyak, tidak ada yang dipindah`);
		}
		for (const f of unused) {
			if (!trashPath(path.join(MEDIA_ROOT, f.rel))) continue;
			run.trashed++;
			run.trashedBytes += f.size;
			if (run.sample.length < 20) run.sample.push(f.rel);
		}
		ROOTS.forEach(removeEmptyDirs);
		for (const db of await siteDatabases()) await purgeEntries(db, days);
		const purged = purgeTrash(days);
		run.purged = purged.files;
		run.purgedBytes = purged.bytes;
	} catch (error) {
		run.error = (error as Error).message;
	} finally {
		running = false;
	}
	await stateCollection().updateOne({ _id: 'main' }, { $set: { lastRun: run } }, { upsert: true });
	console.log(
		`[Media] diperiksa ${run.scanned}, ke sampah ${run.trashed} (${(run.trashedBytes / 1e6).toFixed(1)} MB), dikembalikan ${run.restored}, dihapus permanen ${run.purged}${run.error ? ` — ${run.error}` : ''}`,
	);
	return run;
}

export async function runScheduledMediaCleanup(): Promise<void> {
	// Berkas di PC pengembang tidak berpasangan dengan databasenya
	if (process.env.NODE_ENV !== 'production' || odm.connection.readyState !== 1 || !(await readMediaCleanup()).enabled) return;
	await runMediaCleanup();
}
