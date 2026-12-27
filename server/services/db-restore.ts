/**
 * Pemulihan satu database dari cadangan (snapshot bulanan, cermin per jam, atau salinan `undo_`).
 *
 * Aman gagal:
 * - semua koleksi disalin dan dicocokkan di koleksi sementara dulu, baru ditukar; bila gagal, data aktif utuh;
 * - keadaan sebelum pemulihan disimpan di database `undo_<nama>`.
 * Koleksi yang tidak ada di cadangan (sesi login, OTP, koleksi baru) dibiarkan.
 */
import type { Db, DbClient } from '../../db/pg';
import {
	dropStagedCollection,
	listNames,
	stageCollection,
	swapStagedCollection,
	SYNC_STATE_COLLECTION,
	undoDbName,
} from './db-sync';

export interface RestoreResult {
	collections: number;
	documents: number;
}

/** Salin satu database utuh (dokumen dan semua indeks). Target baru diganti setelah semuanya tersalin. */
export async function copyDatabase(source: Db, target: Db): Promise<RestoreResult> {
	const names = await listNames(source);
	let documents = 0;
	try {
		for (const name of names) {
			// promoteValues: false → jenis angka (Double, Int64) tetap persis seperti di sumber.
			const docs = source.collection(name).find({}, { promoteValues: false });
			documents += await stageCollection(source, target, name, docs);
		}
	} catch (error) {
		for (const name of names) await dropStagedCollection(target, name);
		throw error;
	}
	for (const name of names) await swapStagedCollection(target, name);
	return { collections: names.length, documents };
}

export async function restoreDatabase(
	source: Db,
	targetClient: DbClient,
	targetDbName: string,
	opts: { keepUndo?: boolean } = {},
): Promise<RestoreResult> {
	if ((await listNames(source)).length === 0) throw new Error('Cadangan kosong');
	const target = targetClient.db(targetDbName);
	if (opts.keepUndo !== false && (await listNames(target)).length > 0) {
		const undo = targetClient.db(undoDbName(targetDbName));
		await undo.dropDatabase();
		await copyDatabase(target, undo);
	}
	return copyDatabase(source, target);
}

/** Beri tahu cermin bahwa isi database memang berubah: salin ulang semuanya, jangan dianggap data hilang. */
export async function markRestored(
	stateDb: Db,
	dbName: string,
	targetNames: string[],
	total: number,
): Promise<void> {
	for (const name of targetNames) {
		await stateDb
			.collection<any>(SYNC_STATE_COLLECTION)
			.updateOne(
				{ _id: `${name}:${dbName}` },
				{ $set: { hashes: {}, total, restoredAt: new Date() } },
				{ upsert: true },
			);
	}
}
