/**
 * Gambar karya dari luar (pratinjau repo, gambar README, thumbnail video) dalam ukuran pas, disajikan dari server ini:
 * GET /thumb/karya/<lebar>/<slug>/<sidik>.webp
 *
 * Dibuat saat pertama diminta, jadi karya baru ikut dengan sendirinya. Alamat asalnya tidak pernah datang dari
 * pengunjung: `sidik` dicocokkan dengan gambar milik karya yang sudah tampil publik, sehingga ini bukan proxy terbuka.
 * Pengambilan hanya https ke IP publik (diperiksa lagi saat tersambung), ukuran dan jenisnya dibatasi.
 * Simpanan ada di `.cache/karya` dan boleh dihapus kapan saja. Gagal dibuat → 404, dan klien memakai gambar aslinya.
 */
import crypto from 'crypto';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { publicOnlyAgent, resolvesPublic } from './embed-domain-analysis';
import { imageSlot, THUMB_WIDTHS } from './thumbnails';

const MAX_BYTES = 12 * 1024 * 1024;
const MAX_PIXELS = 40_000_000;
const TIMEOUT_MS = 12_000;
const DAY = 24 * 60 * 60 * 1000;
/** Gambar di repo bisa berganti tanpa ganti alamat: setelah selama ini diambil ulang di belakang layar */
const REFRESH_MS = 7 * DAY;
/** Simpanan yang tidak lagi diminta dihapus */
const EXPIRE_MS = 45 * DAY;
const FAILED_MS = 10 * 60 * 1000;
const MAX_JOBS = 60;

export const imageFingerprint = (url: string) => crypto.createHash('sha1').update(url).digest('hex').slice(0, 16);

/** Pola alamat versi pas untuk gambar luar; `{w}` diganti lebarnya oleh klien. Gambar unggahan memakai /thumb/ biasa. */
export function karyaThumb(slug: string, url: string): string | undefined {
	return /^https:\/\//i.test(url) && /^[a-z0-9-]+$/.test(slug) ? `/thumb/karya/{w}/${slug}/${imageFingerprint(url)}.webp` : undefined;
}

/** Jenis dari isi berkas, bukan dari klaim situs asal. SVG dan GIF sengaja tidak diolah. */
function isPhoto(b: Buffer): boolean {
	return (
		(b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) ||
		b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ||
		(b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP')
	);
}

async function download(url: string): Promise<Buffer> {
	let current = url;
	const signal = AbortSignal.timeout(TIMEOUT_MS);
	for (let hop = 0; hop < 4; hop++) {
		const u = new URL(current);
		if (u.protocol !== 'https:' || !(await resolvesPublic(u.hostname))) throw new Error('alamat tidak diizinkan');
		const res = await fetch(u.toString(), {
			redirect: 'manual',
			signal,
			// @ts-expect-error dispatcher undici (fetch bawaan Node)
			dispatcher: publicOnlyAgent,
			headers: { 'User-Agent': 'Mozilla/5.0 (compatible; HimatifImage/1.0; +https://himatif-encoder.com)', Accept: 'image/webp,image/png,image/jpeg' },
		});
		const next = res.status >= 300 && res.status < 400 && res.headers.get('location');
		if (next) {
			await res.body?.cancel().catch(() => null);
			current = new URL(next, u).toString();
			continue;
		}
		const reader = res.ok ? res.body?.getReader() : undefined;
		if (!reader || Number(res.headers.get('content-length') || 0) > MAX_BYTES) {
			await (reader ? reader.cancel() : res.body?.cancel())?.catch(() => null);
			throw new Error(res.ok ? 'terlalu besar' : `HTTP ${res.status}`);
		}
		const chunks: Uint8Array[] = [];
		let size = 0;
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			size += value.length;
			if (size > MAX_BYTES) {
				await reader.cancel().catch(() => null);
				throw new Error('terlalu besar');
			}
			chunks.push(value);
		}
		const body = Buffer.concat(chunks);
		if (!isPhoto(body)) throw new Error('bukan foto');
		return body;
	}
	throw new Error('terlalu banyak pengalihan');
}

const age = async (file: string) => fs.promises.stat(file).then((s) => Date.now() - s.mtimeMs, () => Infinity);

async function writeAtomic(file: string, write: (tmp: string) => Promise<unknown>) {
	const tmp = `${file}.${process.pid}.${crypto.randomBytes(3).toString('hex')}.tmp`;
	try {
		await write(tmp);
		await fs.promises.rename(tmp, file);
	} catch (e) {
		await fs.promises.rm(tmp, { force: true });
		throw e;
	}
}

const jobs = new Map<string, Promise<void>>();
/** Satu pekerjaan per kunci: permintaan bersamaan menunggu hasil yang sama */
function once(key: string, task: () => Promise<void>): Promise<void> {
	let job = jobs.get(key);
	if (!job) {
		if (jobs.size >= MAX_JOBS) return Promise.reject(new Error('antrean penuh'));
		job = task().finally(() => jobs.delete(key));
		jobs.set(key, job);
	}
	return job;
}

const failedAt = new Map<string, number>();
let sweptAt = 0;
async function sweep(dir: string) {
	if (Date.now() - sweptAt < DAY) return;
	sweptAt = Date.now();
	for (const name of await fs.promises.readdir(dir).catch(() => [] as string[])) {
		const file = path.join(dir, name);
		if ((await age(file)) > EXPIRE_MS) await fs.promises.rm(file, { force: true }).catch(() => null);
	}
}

/** Berkas WebP selebar `width`, dibuat bila belum ada. */
async function render(dir: string, url: string, width: number): Promise<string> {
	const id = imageFingerprint(url);
	const source = path.join(dir, `${id}.src`);
	const target = path.join(dir, `${id}-${width}.webp`);
	await fs.promises.mkdir(dir, { recursive: true });
	const save = () => once(id, async () => writeAtomic(source, async (tmp) => fs.promises.writeFile(tmp, await download(url))));

	const sourceAge = await age(source);
	if (sourceAge === Infinity) {
		await save();
	} else if (sourceAge > REFRESH_MS && Date.now() - (failedAt.get(id) ?? 0) > FAILED_MS) {
		// Yang lama tetap dipakai sampai gantinya selesai
		void save().catch(() => failedAt.set(id, Date.now()));
	}
	if ((await age(target)) > (await age(source))) {
		await once(`${id}-${width}`, () =>
			imageSlot(() =>
				writeAtomic(target, (tmp) => sharp(source, { failOn: 'none', limitInputPixels: MAX_PIXELS }).rotate().resize({ width, withoutEnlargement: true }).webp({ quality: 86, smartSubsample: true }).toFile(tmp)),
			),
		);
	}
	void sweep(dir);
	return target;
}

/** `imagesOf` mengembalikan alamat semua gambar milik karya publik ber-slug itu (kosong bila tidak tampil publik). */
export function karyaImageHandler(dir: string, imagesOf: (slug: string) => Promise<string[]>) {
	return async (req: Request, res: Response) => {
		const { 0: size, 1: slug, 2: id } = req.params as unknown as Record<number, string>;
		const width = Number(size);
		const missing = () => res.status(404).setHeader('Cache-Control', 'no-store').end();
		if (!(THUMB_WIDTHS as readonly number[]).includes(width)) return missing();
		try {
			const url = (await imagesOf(slug)).find((u) => /^https:\/\//i.test(u) && imageFingerprint(u) === id);
			if (!url) return missing();
			if (Date.now() - (failedAt.get(id) ?? 0) < FAILED_MS && (await age(path.join(dir, `${id}.src`))) === Infinity) return missing();
			const file = await render(dir, url, width).catch((e) => {
				if (failedAt.size > 2000) failedAt.clear();
				if (e?.message !== 'antrean penuh') failedAt.set(id, Date.now());
				console.warn('[karya-image]', slug, e?.message);
				return null;
			});
			if (!file) return missing();
			res.setHeader('Content-Type', 'image/webp');
			res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
			res.setHeader('X-Content-Type-Options', 'nosniff');
			return res.sendFile(file, { dotfiles: 'allow', cacheControl: false });
		} catch (e) {
			console.warn('[karya-image]', (e as Error)?.message);
			return missing();
		}
	};
}
