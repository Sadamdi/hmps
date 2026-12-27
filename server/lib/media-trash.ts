/**
 * Tempat sampah berkas unggahan: `.media-trash/<YYYY-MM-DD>/<jalur asli>`.
 * Di luar `uploads/`, karena Nginx menyajikan folder itu langsung; berkas yang dihapus tidak bisa dibuka lagi.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

/** `dist/index.js` dan `server/lib/*.ts` berbeda kedalaman; akar dicari dari package.json. */
function findRoot(start: string): string {
	let dir = start;
	for (let i = 0; i < 4; i++) {
		if (fs.existsSync(path.join(dir, 'package.json'))) return dir;
		dir = path.dirname(dir);
	}
	return process.cwd();
}
export const MEDIA_ROOT = process.env.MEDIA_ROOT_DIR || findRoot(path.dirname(fileURLToPath(import.meta.url)));
export const TRASH_DIR = path.join(MEDIA_ROOT, '.media-trash');
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface TrashEntry {
	/** Jalur relatif di dalam tempat sampah, mis. `2026-12-27/uploads/berita/x.webp`. */
	key: string;
	/** Jalur asal, mis. `uploads/berita/x.webp`. */
	path: string;
	day: string;
	size: number;
}

/** Pindahkan berkas atau folder media ke tempat sampah. Jalur di luar uploads/attached_assets ditolak. */
export function trashPath(target: string, now = new Date()): boolean {
	const abs = path.resolve(target);
	const rel = path.relative(MEDIA_ROOT, abs).split(path.sep).join('/');
	if (!/^(uploads|attached_assets)\/.+/.test(rel)) return false;
	if (!fs.existsSync(abs)) return false;
	let dest = path.join(TRASH_DIR, now.toISOString().slice(0, 10), rel);
	if (fs.existsSync(dest)) {
		const ext = path.extname(dest);
		dest = `${dest.slice(0, dest.length - ext.length)}~${now.getTime()}${ext}`;
	}
	fs.mkdirSync(path.dirname(dest), { recursive: true });
	fs.renameSync(abs, dest);
	return true;
}

export function listTrash(): TrashEntry[] {
	const out: TrashEntry[] = [];
	if (!fs.existsSync(TRASH_DIR)) return out;
	for (const day of fs.readdirSync(TRASH_DIR).filter((d) => DAY_RE.test(d))) {
		const base = path.join(TRASH_DIR, day);
		const walk = (dir: string) => {
			for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
				const full = path.join(dir, e.name);
				if (e.isDirectory()) walk(full);
				else if (e.isFile()) {
					const rel = path.relative(base, full).split(path.sep).join('/');
					out.push({ key: `${day}/${rel}`, path: rel.replace(/~\d{13}(?=\.[^.]*$|$)/, ''), day, size: fs.statSync(full).size });
				}
			}
		};
		walk(base);
	}
	return out;
}

/** Kembalikan ke tempat asal. Tidak menimpa berkas yang sudah ada. */
export function restoreTrash(entry: TrashEntry, opts: { touch?: boolean } = {}): boolean {
	const src = path.join(TRASH_DIR, entry.key);
	const dest = path.join(MEDIA_ROOT, entry.path);
	if (fs.existsSync(dest) || !fs.existsSync(src)) return false;
	fs.mkdirSync(path.dirname(dest), { recursive: true });
	fs.renameSync(src, dest);
	// Dikembalikan tangan: diberi umur baru supaya tidak langsung disapu lagi
	if (opts.touch) fs.utimesSync(dest, new Date(), new Date());
	return true;
}

/** Hapus permanen satu berkas di tempat sampah. */
export function deleteTrash(entry: TrashEntry): void {
	fs.rmSync(path.join(TRASH_DIR, entry.key), { force: true });
}

/** Hapus permanen isi tempat sampah yang lebih tua dari `days` hari. */
export function purgeTrash(days: number, now = new Date()): { files: number; bytes: number } {
	const limit = new Date(now.getTime() - days * 86_400_000).toISOString().slice(0, 10);
	const old = listTrash().filter((e) => e.day < limit);
	for (const day of Array.from(new Set(old.map((e) => e.day)))) {
		fs.rmSync(path.join(TRASH_DIR, day), { recursive: true, force: true });
	}
	return { files: old.length, bytes: old.reduce((n, e) => n + e.size, 0) };
}
