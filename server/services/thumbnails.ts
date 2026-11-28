/**
 * Versi kecil gambar publik dibuat saat pertama diminta: GET /thumb/<lebar>/uploads|attached_assets/<berkas>.
 * Berkas asli dan data di database tidak diubah; hasil disimpan di `.cache/thumbs` (boleh dihapus kapan saja).
 * Berlaku untuk semua gambar lama maupun unggahan baru. Gagal → dialihkan ke berkas asli.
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

let running = 0;
const waiting: Array<() => void> = [];
async function slot<T>(task: () => Promise<T>): Promise<T> {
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
		const width = Number((req.params as any)[0]);
		const rootName = String((req.params as any)[1]);
		const relative = String((req.params as any)[2]);
		const source = roots[rootName] && safeImagePath(roots[rootName], relative);
		if (!source || !(THUMB_WIDTHS as readonly number[]).includes(width)) return res.status(404).end();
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

			const key = crypto.createHash('sha1').update(`${rootName}/${relative}|${width}|${stat.size}|${Math.round(stat.mtimeMs)}`).digest('hex');
			const target = path.join(cacheDir, key.slice(0, 2), `${key}.webp`);
			if (!fs.existsSync(target)) {
				let job = inFlight.get(key);
				if (!job) {
					job = slot(async () => {
						await fs.promises.mkdir(path.dirname(target), { recursive: true });
						const tmp = `${target}.${process.pid}.tmp`;
						await sharp(real, { failOn: 'none' }).rotate().resize({ width, withoutEnlargement: true }).webp({ quality: 82, smartSubsample: true }).toFile(tmp);
						// Hasil lebih besar dari aslinya (gambar sudah kecil) → pakai aslinya
						const out = await fs.promises.stat(tmp);
						if (out.size >= stat.size && /\.webp$/i.test(real)) await fs.promises.copyFile(real, tmp);
						await fs.promises.rename(tmp, target);
					}).finally(() => inFlight.delete(key));
					inFlight.set(key, job);
				}
				await job;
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
