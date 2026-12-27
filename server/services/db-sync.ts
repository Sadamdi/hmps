/**
 * Cermin satu arah: database lokal (utama) -> cluster cloud.
 *
 * Aman gagal:
 * - tiap koleksi disalin ke koleksi sementara lalu di-rename (target lama utuh bila gagal);
 * - koleksi yang isinya tidak berubah dilewati;
 * - bila sumber tiba-tiba kosong atau menyusut lebih dari separuh, target TIDAK ditimpa.
 * Tidak pernah menulis ke database sumber selain koleksi status `dbsyncstate`.
 */
import { createHash } from 'crypto';
import { BSON, DbClient, type Db } from '../../db/pg';

export const SYNC_STATE_COLLECTION = 'dbsyncstate';
const STAGING_PREFIX = 'zz_sync_';
const SKIP = new Set(['sessions', 'otpchallenges', SYNC_STATE_COLLECTION]);
const BATCH = 500;

/** Koleksi statistik/log: besar dan selalu berubah, cukup disalin beberapa jam sekali. */
export const HEAVY_COLLECTIONS = ['page_visits', 'visitor_stats', 'security_events', 'systemerrors', 'activities'];

export interface SyncOptions {
	/** Koleksi yang tidak disalin pada putaran ini (salinan di target dibiarkan). */
	exclude?: string[];
	/** Cocokkan jumlah dokumen di target juga untuk koleksi yang tidak berubah (lebih lambat). */
	verify?: boolean;
}

export interface SyncTarget {
	name: string;
	uri: string;
	/** Nama database tujuan untuk database sumber. */
	dbName: (sourceDb: string) => string;
}

export interface SyncResult {
	target: string;
	ok: boolean;
	copied: number;
	skipped: number;
	error?: string;
}

async function readCollection(db: Db, name: string) {
	const docs = await db.collection(name).find({}).sort({ _id: 1 }).toArray();
	const hash = createHash('sha1');
	for (const doc of docs) hash.update(BSON.serialize(doc));
	return { docs, hash: hash.digest('hex') };
}

/** Koleksi yang ikut dicadangkan dan dipulihkan. */
export async function listNames(db: Db): Promise<string[]> {
	const cols = await db.listCollections({}, { nameOnly: true }).toArray();
	return cols
		.filter((c) => (c as { type?: string }).type !== 'view')
		.map((c) => c.name)
		.filter((n) => !SKIP.has(n) && !n.startsWith('system.') && !n.startsWith(STAGING_PREFIX))
		.sort();
}

async function totalDocs(db: Db, names: string[]): Promise<number> {
	let total = 0;
	for (const n of names) total += await db.collection(n).countDocuments();
	return total;
}

export async function copyIndexes(from: { indexes(): Promise<any[]> }, to: any) {
	for (const index of await from.indexes()) {
		if (index.name === '_id_') continue;
		const { v: _v, ns: _ns, key, background: _background, ...options } = index;
		await to.createIndex(key, options);
	}
}

/** Tulis dokumen dan indeks ke koleksi sementara di target; koleksi lama belum disentuh. */
export async function stageCollection(
	source: Db,
	target: Db,
	name: string,
	docs: Iterable<any> | AsyncIterable<any>,
): Promise<number> {
	const staging = `${STAGING_PREFIX}${name}`;
	await target.collection(staging).drop().catch(() => {});
	await target.createCollection(staging);
	const coll = target.collection(staging);
	let expected = 0;
	let batch: any[] = [];
	const flush = async () => {
		if (batch.length === 0) return;
		await coll.insertMany(batch, { ordered: true });
		batch = [];
	};
	for await (const doc of docs) {
		expected++;
		batch.push(doc);
		if (batch.length >= BATCH) await flush();
	}
	await flush();
	// Dihitung sebelum indeks dibuat: indeks kedaluwarsa boleh menghapus dokumen lama sesudahnya.
	const written = await coll.countDocuments();
	if (written !== expected) {
		throw new Error(`${name}: tertulis ${written} dari ${expected} dokumen`);
	}
	await copyIndexes(source.collection(name), coll);
	return written;
}

export async function swapStagedCollection(target: Db, name: string) {
	await target.collection(`${STAGING_PREFIX}${name}`).rename(name, { dropTarget: true });
}

export async function dropStagedCollection(target: Db, name: string) {
	await target.collection(`${STAGING_PREFIX}${name}`).drop().catch(() => {});
}

export async function replaceCollection(source: Db, target: Db, name: string, docs: any[]) {
	await stageCollection(source, target, name, docs);
	await swapStagedCollection(target, name);
}

async function syncOne(
	source: DbClient,
	target: SyncTarget,
	sourceDbNames: string[],
	stateDb: Db,
	force: boolean,
	options: SyncOptions,
): Promise<SyncResult> {
	const excluded = new Set(options.exclude || []);
	const result: SyncResult = { target: target.name, ok: true, copied: 0, skipped: 0 };
	const client = new DbClient(target.uri, { serverSelectionTimeoutMS: 15000 });
	try {
		await client.connect();
		for (const dbName of sourceDbNames) {
			const src = source.db(dbName);
			const dst = client.db(target.dbName(dbName));
			const names = await listNames(src);
			const sourceTotal = await totalDocs(src, names);
			const stateId = `${target.name}:${dbName}`;
			const state = (await stateDb
				.collection<any>(SYNC_STATE_COLLECTION)
				.findOne({ _id: stateId })) as any;
			// Database dipulihkan saat putaran ini berjalan: data yang sedang dibaca sudah usang.
			const assertNotRestored = async () => {
				const now = (await stateDb
					.collection<any>(SYNC_STATE_COLLECTION)
					.findOne({ _id: stateId }, { projection: { restoredAt: 1 } })) as any;
				if (Number(now?.restoredAt ?? 0) !== Number(state?.restoredAt ?? 0)) {
					throw new Error(`${dbName}: baru saja dipulihkan dari cadangan, sinkron diulang nanti.`);
				}
			};
			const reference: number =
				state?.total ?? (await totalDocs(dst, await listNames(dst)));
			if (!force && reference > 0 && sourceTotal < reference * 0.5) {
				throw new Error(
					`${dbName}: sumber hanya ${sourceTotal} dokumen, sebelumnya ${reference}. Sinkron dibatalkan agar cadangan tidak tertimpa.`,
				);
			}
			const hashes: Record<string, string> = { ...(state?.hashes || {}) };
			for (const name of names) {
				// Belum pernah tersalin → tetap disalin walau masuk daftar lewati.
				if (excluded.has(name) && hashes[name]) {
					result.skipped++;
					continue;
				}
				const { docs, hash } = await readCollection(src, name);
				const same =
					hashes[name] === hash &&
					(!options.verify || (await dst.collection(name).countDocuments()) === docs.length);
				if (same) {
					result.skipped++;
					continue;
				}
				await assertNotRestored();
				await replaceCollection(src, dst, name, docs);
				await assertNotRestored();
				hashes[name] = hash;
				result.copied++;
				// Simpan per koleksi agar percobaan ulang tidak mengulang dari awal.
				await stateDb
					.collection<any>(SYNC_STATE_COLLECTION)
					.updateOne({ _id: stateId }, { $set: { hashes } }, { upsert: true });
			}
			await assertNotRestored();
			await stateDb
				.collection<any>(SYNC_STATE_COLLECTION)
				.updateOne(
					{ _id: stateId },
					{ $set: { hashes, total: sourceTotal, syncedAt: new Date() } },
					{ upsert: true },
				);
		}
	} catch (error) {
		result.ok = false;
		result.error = (error as Error).message;
	} finally {
		await client.close().catch(() => {});
	}
	return result;
}

/** Sinkronkan ke semua target. Kegagalan satu target tidak menghentikan target lain. */
export async function syncDatabases(opts: {
	source: DbClient;
	dbNames: string[];
	targets: SyncTarget[];
	force?: boolean;
	options?: SyncOptions;
}): Promise<SyncResult[]> {
	const stateDb = opts.source.db(opts.dbNames[0]);
	const results: SyncResult[] = [];
	for (const target of opts.targets) {
		results.push(await syncOne(opts.source, target, opts.dbNames, stateDb, !!opts.force, opts.options || {}));
	}
	return results;
}

/** Awalan + nama database, dipendekkan bila perlu (batas database cloud gratis 38 byte). */
function prefixedDbName(prefix: string, sourceDb: string): string {
	const name = `${prefix}${sourceDb}`;
	if (name.length <= 38) return name;
	const hash = createHash('md5').update(sourceDb).digest('hex').slice(0, 8);
	return `${name.slice(0, 29)}_${hash}`;
}

/** Nama database cermin di cluster cadangan. */
export const mirrorDbName = (sourceDb: string) => prefixedDbName('mirror_', sourceDb);

/** Salinan keadaan tepat sebelum pemulihan terakhir, di server database yang sama. */
export const undoDbName = (sourceDb: string) => prefixedDbName('undo_', sourceDb);
