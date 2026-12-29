/**
 * Seed angka awal favoriteCount & viewCount (acak 1-200) untuk produk dan bundling toko.
 * Hanya mengisi yang masih 0/kosong (idempoten; jalankan ulang tidak menimpa angka nyata).
 *
 *   npx tsx ops/seed-store-stats.mts            # DB dari DATABASE_NAME
 *   npx tsx ops/seed-store-stats.mts --dry      # hanya hitung, tanpa menulis
 *   npx tsx ops/seed-store-stats.mts --communities   # juga DB semua komunitas aktif
 *
 * PERINGATAN: ini menulis ke DB yang ditunjuk env. Jalankan di DB uji dulu; produksi hanya dengan persetujuan pemilik.
 */
import 'dotenv/config';
import odm from '../db/pg';
const dry = process.argv.includes('--dry');
const withCommunities = process.argv.includes('--communities');
const rnd = () => 1 + Math.floor(Math.random() * 200);

async function seedDb(db: any, label: string) {
	for (const coll of ['storeproducts', 'storebundles']) {
		const c = db.collection(coll);
		const docs = await c.find({ $or: [{ favoriteCount: { $in: [0, null] } }, { favoriteCount: { $exists: false } }, { viewCount: { $in: [0, null] } }, { viewCount: { $exists: false } }] }, { projection: { favoriteCount: 1, viewCount: 1 } }).toArray();
		let n = 0;
		for (const d of docs) {
			const set: Record<string, number> = {};
			if (!d.favoriteCount) set.favoriteCount = rnd();
			if (!d.viewCount) set.viewCount = rnd();
			if (!Object.keys(set).length) continue;
			if (!dry) await c.updateOne({ _id: d._id }, { $set: set });
			n++;
		}
		console.log(`${label}.${coll}: ${dry ? 'akan mengisi' : 'mengisi'} ${n} dokumen`);
	}
}

(async () => {
	await odm.connect(process.env.DATABASE_URL!, { dbName: process.env.DATABASE_NAME });
	const main = odm.connection.db;
	console.log('DB utama:', main.databaseName, dry ? '(dry-run)' : '');
	await seedDb(main, main.databaseName);
	if (withCommunities) {
		const comms = await main.collection('communities').find({ status: 'active' }, { projection: { dbName: 1, slug: 1 } }).toArray();
		for (const cm of comms) await seedDb(odm.connection.getClient().db(cm.dbName), cm.slug);
	}
	await odm.disconnect();
})().catch((e) => {
	console.error(e);
	process.exit(1);
});
