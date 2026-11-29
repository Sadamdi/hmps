// Uji pemulihan: salin dari cloud ke database sementara lokal, bandingkan jumlah, lalu hapus.
// Tidak menyentuh database yang dipakai aplikasi.
//   cd /var/www/hmps && npx tsx ops/local-db/restore-check.mts [utama|cadangan] [koleksi,koleksi]
import 'dotenv/config';
import { MongoClient } from 'mongodb';
import { mirrorDbName, replaceCollection } from '../../server/services/db-sync';

const dari = process.argv[2] === 'cadangan' ? 'cadangan' : 'utama';
const koleksi = (process.argv[3] || 'users,settings,berita,events,libraries,organizations').split(',');
const dbName = process.env.MONGODB_DB_NAME || 'himatifwebmain';
const cloudUri = dari === 'utama' ? process.env.DB_SYNC_MAIN_URI : process.env.MONGODB_URI_BACKUP;
if (!cloudUri || !process.env.MONGODB_URI) throw new Error('URI belum lengkap');

const cloud = await MongoClient.connect(cloudUri);
const local = await MongoClient.connect(process.env.MONGODB_URI);
const source = cloud.db(dari === 'utama' ? dbName : mirrorDbName(dbName));
const temp = local.db('zz_restorecheck');
const live = local.db(dbName);
let beda = 0;
const mulai = Date.now();
try {
	for (const name of koleksi) {
		const docs = await source.collection(name).find({}).toArray();
		await replaceCollection(source, temp, name, docs);
		const pulih = await temp.collection(name).countDocuments();
		const aktif = await live.collection(name).countDocuments();
		if (pulih !== aktif) beda++;
		console.log(`${name}: pulih ${pulih}, aktif ${aktif}${pulih === aktif ? '' : '  <- beda'}`);
	}
} finally {
	await temp.dropDatabase();
	await Promise.all([cloud.close(), local.close()]);
}
console.log(`dari ${dari}: ${beda === 0 ? 'cocok semua' : beda + ' koleksi berbeda'} (${Math.round((Date.now() - mulai) / 1000)} dtk)`);
