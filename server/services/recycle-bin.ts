/**
 * Sampah konten: berita, galeri, event, karya, dan pengurus yang dihapus, serta gambar atau lampiran yang dicopot
 * dari isinya. Yang dikembalikan muncul lagi di tempat semula, lengkap dengan berkasnya.
 *
 * Berkasnya sendiri dipegang `lib/media-trash.ts`; di sini hanya catatan milik siapa dan di mana letaknya.
 * Koleksi `recyclebin` ada di database masing-masing situs, jadi sampah komunitas tidak tercampur.
 */
import fs from 'fs';
import path from 'path';
import odm from '../../db/pg';
import type { NextFunction, Request, Response } from 'express';
import * as mainModels from '../../db/models';
import { deleteTrash, listTrash, MEDIA_ROOT, restoreTrash, TRASH_DIR } from '../lib/media-trash';
import { KaryaProject, KaryaStudent } from '../models/karya';
import { isProtectedDefaultImageUrl } from '../upload';

export const BIN = 'recyclebin';

type Slot =
	| { field: string; type: 'one'; along?: string[] }
	| { field: string; type: 'list'; along?: string[] }
	| { field: string; type: 'html' };

interface Kind {
	name: string;
	collection: (req: Request) => any;
	title: string;
	/** Kolom pemilik, dipakai menentukan siapa yang boleh melihatnya */
	owner?: string;
	slots: Slot[];
	/** Melihat dan mengembalikan seluruh isi: izin untuk milik sendiri, izin untuk milik siapa pun */
	remove: [own: string | null, any: string];
	/** Mengembalikan gambar yang dicopot = mengubah isi */
	edit: [own: string | null, any: string];
	/** Dokumen yang dihapus; bawaan: berdasarkan `_id` di alamatnya */
	find?: (req: Request) => Promise<any>;
	/** Isi yang ikut terhapus bersamanya */
	inside?: (req: Request, doc: any) => Promise<Part[]>;
}
/** Satu dokumen beserta koleksi asalnya */
interface Part {
	in: string;
	doc: any;
}

const collections: Record<string, (req: Request) => any> = {
	KaryaProject: () => KaryaProject.collection,
	OrganizationPeriod: (req) => mainOrTenantDb(req).collection('periods'),
};
const at = (name: string, req: Request) => collections[name]?.(req) ?? ((req as any).tenantModels || mainModels)[name].collection;
const model = (name: string) => (req: Request) => at(name, req);
const parts = async (req: Request, name: string, filter: any): Promise<Part[]> => (await at(name, req).find(filter).toArray()).map((doc: any) => ({ in: name, doc }));

export const KINDS = {
	berita: {
		name: 'Berita', collection: model('Berita'), title: 'title', owner: 'authorId',
		slots: [{ field: 'image', type: 'one', along: ['imageSource', 'gdriveFileId'] }, { field: 'attachments', type: 'list' }, { field: 'content', type: 'html' }],
		remove: ['berita.delete', 'berita.delete_others'], edit: ['berita.edit', 'berita.edit_others'],
	},
	galeri: {
		name: 'Library', collection: model('Library'), title: 'title', owner: 'authorId',
		slots: [{ field: 'images', type: 'list', along: ['imageSources', 'gdriveFileIds', 'mediaKinds'] }, { field: 'fullDescription', type: 'html' }],
		remove: ['library.delete', 'library.delete_others'], edit: ['library.edit', 'library.edit_others'],
	},
	event: {
		name: 'Event', collection: model('Event'), title: 'title', owner: 'createdBy',
		slots: [{ field: 'thumbnail', type: 'one', along: ['thumbnailSource', 'gdriveFileId'] }, { field: 'attachments', type: 'list' }, { field: 'description', type: 'html' }],
		remove: ['events.delete', 'events.delete_others'], edit: ['events.edit', 'events.edit_others'],
		inside: (req, doc) => parts(req, 'Event', { parentId: doc._id }),
	},
	pengurus: {
		name: 'Organization', collection: model('Organization'), title: 'name',
		slots: [{ field: 'imageUrl', type: 'one' }],
		remove: [null, 'organization.manage_members'], edit: [null, 'organization.manage_members'],
	},
	karya: {
		name: 'KaryaProject', collection: model('KaryaProject'), title: 'title',
		slots: [], remove: [null, 'karya.manage'], edit: [null, 'karya.manage'],
	},
	tahun: {
		name: 'EventYear', collection: model('EventYear'), title: 'year',
		slots: [], remove: [null, 'events.years_admin'], edit: [null, 'events.years_admin'],
		inside: (req, doc) => parts(req, 'Event', { yearId: doc._id }),
	},
	periode: {
		name: 'OrganizationPeriod', collection: model('OrganizationPeriod'), title: 'period',
		slots: [], remove: [null, 'organization.manage_periods'], edit: [null, 'organization.manage_periods'],
		// Periode lama bisa hanya ada pada orangnya, tanpa catatan periodenya sendiri
		find: async (req) => {
			const period = String(req.params.period);
			return (await at('OrganizationPeriod', req).findOne({ period })) || ((await at('Organization', req).findOne({ period })) || (await at('Position', req).findOne({ period })) ? { _id: new odm.Types.ObjectId(), period, createdAt: new Date() } : null);
		},
		inside: async (req, doc) => (await Promise.all(['Organization', 'Position', 'Division'].map((n) => parts(req, n, { period: doc.period })))).flat(),
	},
} satisfies Record<string, Kind>;
export type RecycleKind = keyof typeof KINDS;
const kindOf = (k: string): Kind => KINDS[k as RecycleKind] as Kind;

/** Satu gambar atau lampiran di dalam dokumen. */
export interface MediaPiece {
	field: string;
	type: Slot['type'];
	url: string;
	value: any;
	index: number;
	along?: Record<string, any>;
	/** HTML: tulisan tepat sebelum dan sesudahnya, untuk menemukan tempatnya lagi */
	before?: string;
	after?: string;
}

const HTML_MEDIA = /<img\b[^>]*>|<(video|audio|iframe)\b[\s\S]*?<\/\1>|<a\b[^>]*href="\/(?:uploads|attached_assets)\/[^"]*"[^>]*>[\s\S]*?<\/a>/gi;
const decode = (s: string) => s.replace(/&amp;/g, '&');
const htmlUrl = (tag: string) => decode(tag.match(/\s(?:src|href)="([^"]+)"/i)?.[1] || '');
const urlOf = (v: any): string => String((v && typeof v === 'object' ? v.url : v) || '');

export function mediaPieces(kind: RecycleKind, doc: any): MediaPiece[] {
	const out: MediaPiece[] = [];
	for (const slot of kindOf(kind).slots) {
		const value = doc?.[slot.field];
		if (slot.type === 'one') {
			const along = Object.fromEntries((slot.along || []).filter((f) => doc[f] !== undefined).map((f) => [f, doc[f]]));
			if (urlOf(value) && !isProtectedDefaultImageUrl(urlOf(value))) out.push({ field: slot.field, type: 'one', url: urlOf(value), value, index: 0, along });
		} else if (slot.type === 'list') {
			if (!Array.isArray(value)) continue;
			value.forEach((v, index) => {
				if (!urlOf(v)) return;
				const along = Object.fromEntries((slot.along || []).filter((f) => Array.isArray(doc[f]) && doc[f].length === value.length).map((f) => [f, doc[f][index]]));
				out.push({ field: slot.field, type: 'list', url: urlOf(v), value: v, index, along });
			});
		} else {
			const html = String(value || '');
			for (const m of Array.from(html.matchAll(HTML_MEDIA))) {
				const at = m.index ?? 0;
				const url = htmlUrl(m[0]);
				if (url && !url.startsWith('data:')) out.push({ field: slot.field, type: 'html', url, value: m[0], index: at, before: html.slice(Math.max(0, at - 160), at), after: html.slice(at + m[0].length, at + m[0].length + 160) });
			}
		}
	}
	return out;
}

/** Yang ada sebelum diubah dan tidak ada lagi di mana pun sesudahnya. */
export function removedPieces(kind: RecycleKind, before: any, after: any): MediaPiece[] {
	const left = new Set(mediaPieces(kind, after).map((p) => p.url));
	const seen = new Set<string>();
	return mediaPieces(kind, before).filter((p) => !left.has(p.url) && !seen.has(p.url) && !!seen.add(p.url));
}

/** Tempat semula di dalam tulisan yang mungkin sudah berubah; -1 bila tulisannya sudah tidak ada. */
function placeInHtml(html: string, piece: MediaPiece): number {
	for (const n of [160, 80, 40, 20]) {
		const before = (piece.before || '').slice(-n);
		if (before.length >= Math.min(n, 12)) {
			const at = html.lastIndexOf(before);
			if (at >= 0) return at + before.length;
		}
		const after = (piece.after || '').slice(0, n);
		if (after.length >= Math.min(n, 12)) {
			const at = html.indexOf(after);
			if (at >= 0) return at;
		}
	}
	return -1;
}

/** Perubahan dokumen untuk memasang kembali satu gambar, dan yang tergusur olehnya (sampul pengganti). */
export function putBack(kind: RecycleKind, doc: any, piece: MediaPiece): { set: Record<string, any>; replaced?: MediaPiece } {
	if (mediaPieces(kind, doc).some((p) => p.url === piece.url)) return { set: {} };
	if (piece.type === 'one') {
		const replaced = mediaPieces(kind, doc).find((p) => p.field === piece.field);
		return { set: { [piece.field]: piece.value, ...piece.along }, replaced };
	}
	if (piece.type === 'list') {
		const list = Array.isArray(doc[piece.field]) ? [...doc[piece.field]] : [];
		const at = Math.min(piece.index, list.length);
		const set: Record<string, any> = {};
		for (const [f, v] of Object.entries(piece.along || {})) {
			const side = Array.isArray(doc[f]) ? [...doc[f]] : [];
			if (side.length !== list.length) continue;
			side.splice(at, 0, v);
			set[f] = side;
		}
		list.splice(at, 0, piece.value);
		set[piece.field] = list;
		return { set };
	}
	const html = String(doc[piece.field] || '');
	const at = placeInHtml(html, piece);
	return { set: { [piece.field]: at < 0 ? `${html}<p>${piece.value}</p>` : html.slice(0, at) + piece.value + html.slice(at) } };
}

/** Jalur berkas lokal dari alamatnya; null untuk alamat luar atau jalur yang mencurigakan. */
export function localPath(url: string): string | null {
	let p: string;
	try {
		p = decodeURIComponent(String(url).split(/[?#]/)[0]);
	} catch {
		return null;
	}
	if (!/^\/(uploads|attached_assets)\/.+/.test(p) || /(^|[\\/])\.\.([\\/]|$)|\0/.test(p)) return null;
	return p.slice(1);
}
const filesIn = (value: unknown): string[] =>
	Array.from(new Set(Array.from(JSON.stringify(value).matchAll(/\/(?:uploads|attached_assets)\/[^"'\\\s<>)]+/g)).map((m) => localPath(decode(m[0]))).filter((p): p is string => !!p)));

const oid = (id: unknown) => new odm.Types.ObjectId(String(id));
const binOf = (req: Request) => mainOrTenantDb(req).collection(BIN);
const actor = (req: Request) => {
	const user: any = req.user;
	return { id: String(user?._id || ''), name: String(user?.name || user?.username || ''), role: String(user?.role || '') };
};
const mainOrTenantDb = (req: Request): any => (((req as any).tenantModels || mainModels) as any).Berita.db.db;

export interface BinEntry {
	_id: odm.Types.ObjectId;
	type: 'item' | 'media';
	kind: RecycleKind;
	docId: odm.Types.ObjectId;
	title: string;
	owner: string;
	by: { id: string; name: string; role: string };
	at: Date;
	/** Jalur berkas lokal yang ikut */
	files: string[];
	docs?: Part[];
	/** Dicatat sebelum dihapus; tanda ini dilepas setelah benar-benar terhapus */
	pending?: boolean;
	/** Dokumen lain yang menautkan isi ini; tautannya dilepas saat dihapus */
	links?: { model: string; id: odm.Types.ObjectId; field: string }[];
	piece?: MediaPiece;
}

async function linksTo(req: Request, id: odm.Types.ObjectId): Promise<NonNullable<BinEntry['links']>> {
	const out: NonNullable<BinEntry['links']> = [];
	for (const name of ['Berita', 'Event']) {
		for (const d of await model(name)(req).find({ relatedGalleryIds: id }, { projection: { _id: 1 } }).toArray()) out.push({ model: name, id: d._id, field: 'relatedGalleryIds' });
	}
	return out;
}

/**
 * Dipasang sebelum handler ubah dan hapus. Yang akan dihapus dicatat lebih dulu: bila gagal dicatat, tidak ada yang
 * dihapus. Untuk perubahan, keadaan sebelum dan sesudahnya dibandingkan setelah handler berhasil.
 */
export function trackRecycle(kind: RecycleKind) {
	const spec = kindOf(kind);
	return async (req: Request, res: Response, next: NextFunction) => {
		const deleting = req.method === 'DELETE';
		if (!spec.find && !odm.isObjectIdOrHexString(req.params.id)) return next();
		try {
			const coll = spec.collection(req);
			const before = spec.find ? await spec.find(req) : await coll.findOne({ _id: oid(req.params.id) });
			if (!before) return next();
			const _id = before._id;
			const bin = binOf(req);
			const base = { kind, docId: _id, title: String(before[spec.title] || 'Tanpa judul').slice(0, 200), owner: spec.owner ? String(before[spec.owner] || '') : '', by: actor(req) };
			if (deleting) {
				const docs: Part[] = [{ in: spec.name, doc: before }, ...((await spec.inside?.(req, before)) || [])];
				const { insertedId } = await bin.insertOne({ ...base, type: 'item', at: new Date(), pending: true, docs, links: kind === 'galeri' ? await linksTo(req, _id) : [], files: filesIn(docs) });
				res.on('close', () => {
					void (async () => {
						if (spec.find ? res.statusCode >= 400 : await coll.findOne({ _id }, { projection: { _id: 1 } })) await bin.deleteOne({ _id: insertedId });
						else await bin.updateOne({ _id: insertedId }, { $unset: { pending: 1 } });
					})().catch((e) => console.error('[Sampah] gagal menutup catatan', kind, String(_id), e?.message));
				});
				return next();
			}
			res.on('finish', () => {
				if (res.statusCode >= 400) return;
				void (async () => {
					const now = await coll.findOne({ _id });
					if (!now) return;
					// Gambar yang dipasang lagi dengan tangan tidak perlu tinggal di sampah
					const present = mediaPieces(kind, now).map((p) => p.url);
					if (present.length) await bin.deleteMany({ type: 'media', docId: _id, 'piece.url': { $in: present } });
					const gone = removedPieces(kind, before, now);
					if (gone.length) await bin.insertMany(gone.map((piece) => ({ ...base, title: String(now[spec.title] || base.title).slice(0, 200), type: 'media', at: new Date(), piece, files: filesIn(piece.url) })));
				})().catch((e) => console.error('[Sampah] gagal mencatat', kind, String(_id), e?.message));
			});
		} catch (e) {
			console.error('[Sampah] gagal membaca', kind, (e as Error).message);
			if (deleting) return void res.status(503).json({ success: false, message: 'Gagal menyimpan ke Sampah, jadi belum dihapus. Coba lagi.', error: { code: 'RECYCLE_UNAVAILABLE', details: [] } });
		}
		next();
	};
}

/** Siapa yang boleh melihat dan mengembalikan satu catatan. */
export function canSee(entry: Pick<BinEntry, 'type' | 'kind' | 'owner'>, userId: string, permissions: string[]): boolean {
	const spec = KINDS[entry.kind] as Kind | undefined;
	if (!spec) return false;
	const [own, any] = entry.type === 'item' ? spec.remove : spec.edit;
	return permissions.includes(any) || (!!own && permissions.includes(own) && !!entry.owner && entry.owner === userId);
}

/** Kembalikan berkas yang tidak ada di tempatnya. Hasil: jalur yang sudah terhapus permanen. */
function restoreFiles(files: string[]): string[] {
	const missing = files.filter((f) => !fs.existsSync(path.join(MEDIA_ROOT, f)));
	if (!missing.length) return [];
	const trash = listTrash().sort((a, b) => b.day.localeCompare(a.day));
	return missing.filter((f) => {
		const hit = trash.find((t) => t.path === f);
		return !hit || !restoreTrash(hit, { touch: true });
	});
}

export class RecycleError extends Error {
	constructor(message: string, public status = 409) {
		super(message);
	}
}

/** Slug bisa sudah dipakai isi lain; alamat yang dikembalikan diberi akhiran. */
async function insertBack(coll: any, doc: any): Promise<void> {
	const slug = doc.slug;
	for (let i = 1; i < 20; i++) {
		try {
			await coll.insertOne(i === 1 ? doc : { ...doc, slug: `${slug}-${i}` });
			return;
		} catch (e: any) {
			if (e?.code !== 11000) throw e;
			if (!e?.keyPattern?.slug) throw new RecycleError('Sudah ada yang baru dengan nama atau tahun yang sama');
		}
	}
	throw new RecycleError('Alamatnya sudah dipakai isi lain');
}

export async function restoreEntry(req: Request, entry: BinEntry): Promise<{ message: string; lost: number }> {
	const spec = kindOf(entry.kind);
	const coll = spec.collection(req);
	const bin = binOf(req);
	if (entry.type === 'item') {
		const [first, ...rest] = entry.docs || [];
		const main = first?.doc;
		if (!main) throw new RecycleError('Isi catatan ini rusak');
		const has = async (part: Part) => !!(await at(part.in, req).findOne({ _id: part.doc._id }, { projection: { _id: 1 } }));
		// Komunitas tidak punya catatan periode tersendiri; periodenya terbaca dari jabatannya
		const alone = entry.kind === 'periode' && !!(req as any).isTenantRequest;
		if (entry.kind === 'periode' && ((await at('Organization', req).findOne({ period: main.period })) || (await at('Position', req).findOne({ period: main.period })))) {
			throw new RecycleError(`Periode ${main.period} sudah dibuat lagi. Hapus yang baru dulu bila ingin mengembalikan yang lama.`);
		}
		if (!alone && (await has(first))) {
			await bin.deleteOne({ _id: entry._id });
			throw new RecycleError('Isinya sudah ada');
		}
		if (main.parentId && !(await coll.findOne({ _id: main.parentId }, { projection: { _id: 1 } }))) throw new RecycleError('Event induknya juga terhapus. Kembalikan induknya dulu.');
		if (entry.kind === 'event' && !(await at('EventYear', req).findOne({ _id: main.yearId }, { projection: { _id: 1 } }))) throw new RecycleError('Tahun event-nya juga terhapus. Kembalikan tahunnya dulu.');
		const lost = restoreFiles(entry.files || []);
		if (!alone) await insertBack(coll, main);
		for (const part of rest) if (!(await has(part))) await insertBack(at(part.in, req), part.doc);
		for (const l of entry.links || []) await at(l.model, req).updateOne({ _id: l.id }, { $addToSet: { [l.field]: main._id } });
		if (entry.kind === 'karya') {
			const size = (main.media || []).reduce((n: number, m: any) => n + (m.external ? 0 : m.size || 0), 0);
			if (size) await KaryaStudent.updateOne({ _id: main.studentId }, { $inc: { storageUsedBytes: size } });
		}
		await bin.deleteOne({ _id: entry._id });
		return { message: `"${entry.title}" sudah kembali`, lost: lost.length };
	}
	const piece = entry.piece!;
	const doc = await coll.findOne({ _id: entry.docId });
	if (!doc) throw new RecycleError(`"${entry.title}" juga terhapus. Kembalikan itu dulu, baru gambarnya.`);
	const lost = restoreFiles(entry.files || []);
	if (lost.length) throw new RecycleError('Berkasnya sudah terhapus permanen', 410);
	const { set, replaced } = putBack(entry.kind, doc, piece);
	if (Object.keys(set).length) {
		// Hanya bila isinya belum berubah sejak dibaca, supaya suntingan orang lain tidak tertimpa
		const r = await coll.updateOne({ _id: doc._id, [piece.field]: doc[piece.field] ?? null }, { $set: { ...set, updatedAt: new Date() } });
		if (!r.matchedCount) throw new RecycleError('Isinya baru saja diubah orang lain. Coba lagi.');
	}
	if (replaced) {
		await bin.insertOne({ type: 'media', kind: entry.kind, docId: entry.docId, title: entry.title, owner: entry.owner, by: actor(req), at: new Date(), piece: replaced, files: filesIn(replaced.url) });
	}
	await bin.deleteOne({ _id: entry._id });
	return { message: `Sudah terpasang lagi di "${entry.title}"${replaced ? '. Gambar penggantinya pindah ke Sampah' : ''}`, lost: 0 };
}

/** Hapus permanen satu catatan beserta berkasnya yang sudah di tempat sampah. */
export async function deleteEntry(req: Request, entry: BinEntry): Promise<void> {
	const bin = binOf(req);
	await bin.deleteOne({ _id: entry._id });
	const files = new Set(entry.files || []);
	if (!files.size) return;
	const others = await bin.find({ files: { $in: Array.from(files) } }, { projection: { files: 1 } }).toArray();
	for (const o of others) for (const f of o.files) files.delete(f);
	for (const t of listTrash()) if (files.has(t.path)) deleteTrash(t);
}

export async function listEntries(req: Request, userId: string, permissions: string[]): Promise<BinEntry[]> {
	const rows: BinEntry[] = await binOf(req).find({ $or: [{ pending: { $ne: true } }, { at: { $lt: new Date(Date.now() - 60_000) } }] }, { projection: { docs: 0, links: 0 } }).sort({ at: -1 }).limit(1000).toArray();
	return rows.filter((e) => canSee(e, userId, permissions));
}

export async function findEntry(req: Request, id: string): Promise<BinEntry | null> {
	return odm.isObjectIdOrHexString(id) ? binOf(req).findOne({ _id: oid(id) }) : null;
}

const RASTER = /\.(jpe?g|png|webp|gif|avif)$/i;
/** Gambar pertama satu catatan, di tempat asalnya atau di tempat sampah. */
export function pictureOf(entry: Pick<BinEntry, 'files'>): string | null {
	const files = (entry.files || []).filter((f) => RASTER.test(f));
	if (!files.length) return null;
	const live = files.map((f) => path.join(MEDIA_ROOT, f)).find((f) => fs.existsSync(f));
	if (live) return live;
	const hit = listTrash().find((t) => files.includes(t.path));
	return hit ? path.join(TRASH_DIR, hit.key) : null;
}

/** Berkas yang masih dipegang catatan sampah di satu database. */
export async function heldFiles(db: any): Promise<string[]> {
	return (await db.collection(BIN).distinct('files')) as string[];
}

/** Buang catatan yang berkasnya akan ikut terhapus permanen: batasnya sama dengan `purgeTrash`. */
export async function purgeEntries(db: any, days: number, now = new Date()): Promise<number> {
	const limit = new Date(`${new Date(now.getTime() - days * 86_400_000).toISOString().slice(0, 10)}T00:00:00Z`);
	return (await db.collection(BIN).deleteMany({ at: { $lt: limit } })).deletedCount;
}
