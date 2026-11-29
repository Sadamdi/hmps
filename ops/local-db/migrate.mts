// Salin SEMUA database dari SOURCE_URI ke TARGET_URI lalu cocokkan jumlah dokumen.
// Sumber hanya dibaca. Dipakai ops/local-db/setup.sh saat pindah ke database lokal.
import { MongoClient } from 'mongodb';
import { replaceCollection } from '../../server/services/db-sync';

const { SOURCE_URI, TARGET_URI } = process.env;
if (!SOURCE_URI || !TARGET_URI) throw new Error('SOURCE_URI dan TARGET_URI wajib diisi');

const source = await MongoClient.connect(SOURCE_URI);
const target = await MongoClient.connect(TARGET_URI);
const { databases } = await source.db().admin().listDatabases();
let mismatch = 0;

for (const { name } of databases) {
	if (['admin', 'local', 'config'].includes(name)) continue;
	const src = source.db(name);
	const dst = target.db(name);
	const collections = (await src.listCollections().toArray()).filter(
		(c: any) => c.type !== 'view' && !c.name.startsWith('system.') && !c.name.startsWith('zz_sync_'),
	);
	let docsTotal = 0;
	for (const { name: coll } of collections) {
		const docs = await src.collection(coll).find({}).toArray();
		await replaceCollection(src, dst, coll, docs);
		docsTotal += docs.length;
		const copied = await dst.collection(coll).countDocuments();
		if (copied !== docs.length) {
			mismatch++;
			console.error(`TIDAK COCOK ${name}.${coll}: ${copied} != ${docs.length}`);
		}
	}
	console.log(`${name}: ${collections.length} koleksi, ${docsTotal} dokumen`);
}

await Promise.all([source.close(), target.close()]);
if (mismatch) process.exit(1);
console.log('Semua koleksi cocok.');
