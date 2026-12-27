// Uji pulih, atau pulihkan sungguhan saat dashboard tidak bisa dibuka. Situs utama dan semua komunitas aktif.
//   cd /var/www/hmps && npx tsx ops/local-db/restore.mts <sumber> [--ya]
// sumber: utama (cermin 1) | cadangan (cermin 2) | YYYY_MM (snapshot bulanan) | undo (sebelum pemulihan terakhir)
// Tanpa --ya: disalin ke database sementara, dicocokkan isi dan indeksnya, lalu dihapus. Data aktif tidak disentuh.
// Dengan --ya: MENGGANTI data aktif. Hentikan aplikasi dulu: pm2 stop hmps-app himatif-banner
import 'dotenv/config';
import { createHash } from 'node:crypto';
import { DbClient, type Db } from '../../db/pg';
import { SNAPSHOT_PREFIX } from '../../server/lib/backup-retention';
import { buildTenantSnapshotName } from '../../server/services/db-backup';
import { markRestored, restoreDatabase } from '../../server/services/db-restore';
import { listNames, mirrorDbName, undoDbName } from '../../server/services/db-sync';
import { getSyncTargets } from '../../server/services/db-sync-job';

const sumber = process.argv[2] || 'utama';
const sungguhan = process.argv.includes('--ya');
const bulanan = /^\d{4}_\d{2}$/.test(sumber);
if (!bulanan && !['utama', 'cadangan', 'undo'].includes(sumber)) throw new Error(`Sumber tidak dikenal: ${sumber}`);

const localUri = process.env.DATABASE_URL;
const sourceUri =
	sumber === 'undo' ? localUri : sumber === 'utama' ? process.env.DB_SYNC_MAIN_URL : process.env.DATABASE_BACKUP_URL;
if (!localUri || !sourceUri) throw new Error('URI belum lengkap');
const mainDb = process.env.DATABASE_NAME || 'himatifwebmain';

const namaSumber = (db: string) => {
	if (sumber === 'utama') return db;
	if (sumber === 'cadangan') return mirrorDbName(db);
	if (sumber === 'undo') return undoDbName(db);
	return db === mainDb ? `${SNAPSHOT_PREFIX}${sumber}` : buildTenantSnapshotName(db, sumber);
};

/** Sidik isi dan indeks satu koleksi. Dokumen yang hampir kedaluwarsa dilewati karena bisa terhapus saat dicek. */
async function sidik(db: Db, name: string, sekarang: number) {
	const semuaIndeks = await db.collection(name).indexes();
	const kedaluwarsa = semuaIndeks
		.filter((i) => i.expireAfterSeconds !== undefined)
		.map((i) => ({ [Object.keys(i.key)[0]]: { $lte: new Date(sekarang - i.expireAfterSeconds! * 1000 + 600_000) } }));
	const filter = kedaluwarsa.length ? { $nor: kedaluwarsa } : {};
	const hash = createHash('sha1');
	let jumlah = 0;
	for await (const raw of db.collection(name).find(filter, { raw: true }).sort({ _id: 1 })) {
		hash.update(raw as unknown as Buffer);
		jumlah++;
	}
	const indeks = semuaIndeks
		.map(({ v: _v, ns: _ns, background: _b, ...i }: any) => JSON.stringify(i))
		.sort();
	return { jumlah, isi: hash.digest('hex'), indeks: indeks.join('\n') };
}

const local = await DbClient.connect(localUri);
const source = sumber === 'undo' ? local : await DbClient.connect(sourceUri);
let gagal = 0;
try {
	const komunitas = await source
		.db(namaSumber(mainDb))
		.collection('communities')
		.find({ status: 'active' }, { projection: { dbName: 1 } })
		.toArray();
	const daftar = [mainDb, ...komunitas.map((k) => String(k.dbName || '')).filter(Boolean)];
	for (const db of daftar) {
		const mulai = Date.now();
		const src = source.db(namaSumber(db));
		const tujuan = sungguhan ? db : `zz_ujipulih_${createHash('md5').update(db).digest('hex').slice(0, 8)}`;
		try {
			const hasil = await restoreDatabase(src, local, tujuan, { keepUndo: sungguhan && sumber !== 'undo' });
			const beda: string[] = [];
			for (const name of await listNames(src)) {
				const [a, b] = [await sidik(src, name, mulai), await sidik(local.db(tujuan), name, mulai)];
				if (a.isi !== b.isi) beda.push(`${name} (isi: ${a.jumlah} dan ${b.jumlah} dokumen)`);
				else if (a.indeks !== b.indeks) beda.push(`${name} (indeks)`);
			}
			if (sungguhan) {
				await markRestored(local.db(mainDb), db, getSyncTargets().map((t) => t.name), hasil.documents);
			}
			if (beda.length) gagal++;
			console.log(
				`${db}: ${hasil.collections} koleksi, ${hasil.documents} dokumen, ${beda.length ? 'BEDA: ' + beda.join(', ') : 'isi dan indeks cocok'} (${Math.round((Date.now() - mulai) / 1000)} dtk)`,
			);
		} catch (error) {
			gagal++;
			console.error(`${db}: GAGAL, ${(error as Error).message}`);
		} finally {
			if (!sungguhan) await local.db(tujuan).dropDatabase();
		}
	}
} finally {
	await local.close();
	if (source !== local) await source.close();
}
console.log(gagal ? `${gagal} database bermasalah` : sungguhan ? 'Selesai dipulihkan.' : `Cadangan "${sumber}" bisa dipulihkan.`);
process.exit(gagal ? 1 : 0);
