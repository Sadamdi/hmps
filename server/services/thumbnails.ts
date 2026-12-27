/**
 * Versi kecil gambar publik dibuat saat pertama diminta: GET /thumb/<lebar>/uploads|attached_assets/<berkas>.
 * Berkas asli dan data di database tidak diubah; hasil disimpan di `.cache/thumbs` (boleh dihapus kapan saja).
 * Berlaku untuk semua gambar lama maupun unggahan baru. Gagal → dialihkan ke berkas asli.
 *
 * `cut` dan `cut-s` sebagai lebar: orang untuk ilustrasi pengurus. Foto tembus pandang dipotong pas badannya,
 * foto biasa menjadi papan foto tegak berbingkai putih, jadi keduanya bisa berdiri di dalam adegan.
 */
import crypto from 'crypto';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

export const THUMB_WIDTHS = [320, 640, 960, 1280, 1920] as const;
const EXT = /\.(jpe?g|png|webp)$/i;
const MAX_SOURCE_BYTES = 30 * 1024 * 1024;
/** VPS kecil: paling banyak dua pengolahan sekaligus */
const MAX_PARALLEL = 2;
/** Permintaan yang boleh menunggu gambarnya jadi; selebihnya diminta mencoba lagi */
const MAX_PENDING = 300;

/** Tinggi hasil untuk gambar orang */
const CUT_HEIGHT: Record<string, number> = { cut: 440, 'cut-s': 220 };

/** Batas badan pada foto tembus pandang, dalam pecahan lebar dan tinggi; null = foto berlatar penuh. */
async function bodyBox(file: string) {
	const { data, info } = await sharp(file, { failOn: 'none' }).rotate().resize({ width: 200, height: 300, fit: 'inside' }).ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true });
	let [x0, x1, y0, y1, clear] = [info.width, -1, info.height, -1, 0];
	for (let y = 0; y < info.height; y++) {
		for (let x = 0; x < info.width; x++) {
			const alpha = data[y * info.width + x];
			if (alpha < 60) {
				clear++;
				continue;
			}
			if (x < x0) x0 = x;
			if (x > x1) x1 = x;
			if (y < y0) y0 = y;
			if (y > y1) y1 = y;
		}
	}
	// Sudut membulat atau bayangan tipis belum berarti latarnya sudah dihapus
	if (x1 < 0 || clear < info.width * info.height * 0.08) return null;
	return { left: x0 / info.width, top: y0 / info.height, width: (x1 - x0 + 1) / info.width, height: (y1 - y0 + 1) / info.height };
}

async function cutPerson(file: string, target: string, height: number) {
	const box = await bodyBox(file);
	if (box) {
		const { data, info } = await sharp(file, { failOn: 'none' }).rotate().ensureAlpha().toBuffer({ resolveWithObject: true });
		const left = Math.floor(box.left * info.width);
		const top = Math.floor(box.top * info.height);
		await sharp(data)
			.extract({ left, top, width: Math.min(info.width - left, Math.ceil(box.width * info.width)), height: Math.min(info.height - top, Math.ceil(box.height * info.height)) })
			.resize({ height, withoutEnlargement: true })
			.webp({ quality: 82, smartSubsample: true })
			.toFile(target);
		return;
	}
	const [w, h, edge, r] = [Math.round(height * 0.6), Math.round(height * 0.82), Math.round(height * 0.025), Math.round(height * 0.05)];
	const mask = Buffer.from(`<svg width="${w}" height="${h}"><rect width="${w}" height="${h}" rx="${r}"/></svg>`);
	const photo = await sharp(file, { failOn: 'none' }).rotate().resize({ width: w, height: h, fit: 'cover', position: 'top' }).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
	const [W, H] = [w + edge * 2, height];
	const board = Buffer.from(
		`<svg width="${W}" height="${H}"><rect x="${W * 0.42}" y="${h}" width="${W * 0.16}" height="${H - h}" fill="#2b3a63"/><rect x="${W * 0.2}" y="${H - edge * 1.6}" width="${W * 0.6}" height="${edge * 1.6}" rx="${edge * 0.6}" fill="#2b3a63"/><rect width="${W}" height="${h + edge * 2}" rx="${r + edge}" fill="#f1f6fa"/></svg>`,
	);
	await sharp(board).composite([{ input: photo, left: edge, top: edge }]).webp({ quality: 82 }).toFile(target);
}

let running = 0;
let pending = 0;
const waiting: Array<() => void> = [];
/** Antrean pengolahan gambar bersama: semua pembuat versi kecil berbagi batas yang sama */
export async function imageSlot<T>(task: () => Promise<T>): Promise<T> {
	if (running >= MAX_PARALLEL) await new Promise<void>((r) => waiting.push(r));
	running++;
	try {
		return await task();
	} finally {
		running--;
		waiting.shift()?.();
	}
}
const inFlight = new Map<string, Promise<void>>();

/** Path berkas di dalam `root`, atau null bila mencoba keluar folder / berkas tersembunyi. */
export function safeImagePath(root: string, relative: string): string | null {
	let rel: string;
	try {
		rel = decodeURIComponent(relative);
	} catch {
		return null;
	}
	if (!rel || rel.includes('\0') || rel.includes('\\') || rel.split('/').some((s) => !s || s.startsWith('.')) || !EXT.test(rel)) return null;
	const base = path.resolve(root);
	const full = path.resolve(base, rel);
	return full.startsWith(base + path.sep) ? full : null;
}

export function thumbnailHandler(roots: Record<string, string>, cacheDir: string, isBlocked: (url: string) => Promise<boolean>) {
	return async (req: Request, res: Response) => {
		const size = String((req.params as any)[0]);
		const width = Number(size);
		const cut = Object.hasOwn(CUT_HEIGHT, size) ? CUT_HEIGHT[size] : 0;
		const rootName = String((req.params as any)[1]);
		const relative = String((req.params as any)[2]);
		const source = roots[rootName] && safeImagePath(roots[rootName], relative);
		if (!source || (!cut && !(THUMB_WIDTHS as readonly number[]).includes(width))) return res.status(404).end();
		const originalUrl = `/${rootName}/${relative.split('/').map((s) => encodeURIComponent(safeDecode(s))).join('/')}`;
		try {
			const stat = await fs.promises.stat(source);
			if (!stat.isFile()) return res.status(404).end();
			// Symlink tidak boleh membawa keluar folder
			const real = await fs.promises.realpath(source);
			const realRoot = await fs.promises.realpath(roots[rootName]);
			if (!real.startsWith(realRoot + path.sep)) return res.status(404).end();
			if (await isBlocked(`/${rootName}/${relative}`)) return res.status(403).json({ message: 'File diblokir karena terdeteksi ancaman keamanan.' });
			if (stat.size > MAX_SOURCE_BYTES) return res.redirect(302, originalUrl);

			const key = crypto.createHash('sha1').update(`${rootName}/${relative}|${size}|${stat.size}|${Math.round(stat.mtimeMs)}`).digest('hex');
			const target = path.join(cacheDir, key.slice(0, 2), `${key}.webp`);
			if (!fs.existsSync(target)) {
				if (pending >= MAX_PENDING) return res.status(503).setHeader('Retry-After', '3').end();
				let job = inFlight.get(key);
				if (!job) {
					job = imageSlot(async () => {
						await fs.promises.mkdir(path.dirname(target), { recursive: true });
						const tmp = `${target}.${process.pid}.tmp`;
						if (cut) {
							await cutPerson(real, tmp, cut);
							await fs.promises.rename(tmp, target);
							return;
						}
						await sharp(real, { failOn: 'none' }).rotate().resize({ width, withoutEnlargement: true }).webp({ quality: 82, smartSubsample: true }).toFile(tmp);
						// Hasil lebih besar dari aslinya (gambar sudah kecil) → pakai aslinya
						const out = await fs.promises.stat(tmp);
						if (out.size >= stat.size && /\.webp$/i.test(real)) await fs.promises.copyFile(real, tmp);
						await fs.promises.rename(tmp, target);
					}).finally(() => inFlight.delete(key));
					inFlight.set(key, job);
				}
				pending++;
				try {
					await job;
				} finally {
					pending--;
				}
			}
			res.setHeader('Content-Type', 'image/webp');
			res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
			res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
			res.setHeader('X-Content-Type-Options', 'nosniff');
			return res.sendFile(target, { dotfiles: 'allow', cacheControl: false });
		} catch (e: any) {
			if (e?.code === 'ENOENT') return res.status(404).end();
			console.warn('[thumbnails] gagal:', e?.message);
			return res.redirect(302, originalUrl);
		}
	};
}

function safeDecode(s: string): string {
	try {
		return decodeURIComponent(s);
	} catch {
		return s;
	}
}
