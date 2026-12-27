// Uji pemulihan cadangan di PostgreSQL memori: tombol dashboard (snapshot bulanan) dan cermin sesudahnya.
// UJI_DATABASE_URL = folder yang punya node_modules/PostgreSQL uji.
import { createRequire } from 'node:module';
import { DbClient } from '../../db/pg';
import odm from '../../db/pg';

const req = createRequire(`${process.env.UJI_DATABASE_URL}/package.json`);
const { DbMemoryServer } = req('PostgreSQL uji');
let pass = 0;
let fail = 0;
const t = (name: string, ok: boolean, info = '') => {
	console.log(`[${ok ? 'PASS' : 'FAIL'}] ${name} ${info}`);
	ok ? pass++ : fail++;
};

const servers: any[] = await Promise.all([0, 1].map(() => DbMemoryServer.create()));
process.env.DATABASE_URL = servers[0].getUri();
process.env.DATABASE_NAME = 'himatifwebmain';
process.env.DATABASE_BACKUP_URL = servers[1].getUri();
process.env.JWT_SECRET ||= 'uji-lokal-bukan-rahasia-0123456789';
const [live, cloud] = await Promise.all(servers.map((s) => DbClient.connect(s.getUri())));
await odm.connect(servers[0].getUri(), { dbName: 'himatifwebmain' });

const { restoreFromSnapshot, restoreTenantFromSnapshot, runBackupNowMainOverride, runBackupNowTenantOverride } =
	await import('../../server/services/db-backup');
const { mirrorDbName, syncDatabases, undoDbName } = await import('../../server/services/db-sync');

const now = new Date();
const bulan = `${now.getFullYear()}_${String(now.getMonth() + 1).padStart(2, '0')}`;
const db = live.db('himatifwebmain');
const has = async (c: DbClient, d: string, n: string) => (await c.db(d).listCollections({ name: n }).toArray()).length > 0;

const isi = async () => {
	await db.collection('berita').insertMany(Array.from({ length: 1200 }, (_, i) => ({ i, title: `b${i}` })));
	await db.collection('kosong').createIndex({ a: 1 });
	await db.collection('karya').insertOne({ title: 'peta kampus', nilai: 1 });
	await db.collection('karya').createIndex({ title: 'text' }, { name: 'karya_text', weights: { title: 5 } });
	await db.collection('unik').createIndex({ a: 1 }, { unique: true, partialFilterExpression: { a: { $gt: 0 } } });
	await db.collection('settings').insertOne({ siteName: 'uji', lastMonthlyBackupKey: '2000_01' });
	await db.collection('dbsyncstate').insertOne({ _id: 'cadangan:himatifwebmain' as any, hashes: { berita: 'x' }, total: 1 });
};
await isi();
await live.db('community_uji').collection('users').insertOne({ nama: 'a' });

const target = { name: 'cadangan', uri: servers[1].getUri(), dbName: mirrorDbName };
const cermin = () => syncDatabases({ source: live, dbNames: ['himatifwebmain'], targets: [target] });
await db.collection('dbsyncstate').deleteMany({});
await cermin();

let r: any = await runBackupNowMainOverride();
t('snapshot dibuat', r.success, r.error);
await runBackupNowTenantOverride('community_uji');
const snap = `himatifwebmain_backup_${bulan}`;
t('status cermin tidak masuk snapshot', !(await has(cloud, snap, 'dbsyncstate')));
t('indeks teks masuk snapshot', (await cloud.db(snap).collection('karya').indexes()).some((i) => i.name === 'karya_text'));
t('indeks parsial masuk snapshot', (await cloud.db(snap).collection('unik').indexes()).some((i) => i.partialFilterExpression));

// Data bertambah banyak lalu dipulihkan ke snapshot yang jauh lebih kecil.
await db.collection('berita').insertMany(Array.from({ length: 4000 }, (_, i) => ({ i: 5000 + i, title: 'baru' })));
await cermin();
r = await restoreFromSnapshot(bulan);
t('pulih di atas data aktif', r.success, r.error);
t('isi kembali seperti snapshot', (await db.collection('berita').countDocuments()) === 1200);
t('keadaan sebelumnya tersimpan', (await live.db(undoDbName('himatifwebmain')).collection('berita').countDocuments()) === 5200);
t('snapshot bulan berjalan tidak akan ditimpa', (await db.collection('settings').findOne({}))?.lastMonthlyBackupKey === bulan);
let s = await cermin();
t('cermin menerima pemulihan', s[0].ok, s[0].error);
t('cermin ikut isi hasil pemulihan', (await cloud.db(mirrorDbName('himatifwebmain')).collection('berita').countDocuments()) === 1200);

// Gagal di tengah: satu koleksi snapshot tidak bisa ditulis → data aktif harus utuh.
await db.collection('berita').insertOne({ i: 77777 });
await cloud.db(snap).collection('z_rusak').insertMany([{ a: 1 }, { a: 1 }]);
const asli = (await import('../../db/pg')).Collection.prototype.createIndex;
(await import('../../db/pg')).Collection.prototype.createIndex = async function (this: any, ...a: any[]) {
	if (this.collectionName.endsWith('z_rusak')) throw new Error('disk penuh (tiruan)');
	return (asli as any).apply(this, a);
} as any;
await cloud.db(snap).collection('z_rusak').dropIndexes().catch(() => {});
await cloud.db(snap).command({ createIndexes: 'z_rusak', indexes: [{ key: { a: 1 }, name: 'a_1' }] });
r = await restoreFromSnapshot(bulan);
(await import('../../db/pg')).Collection.prototype.createIndex = asli;
t('gagal di tengah dilaporkan', !r.success, r.error);
t('data aktif tetap utuh saat gagal', (await db.collection('berita').countDocuments()) === 1201);
t('tidak ada sisa koleksi sementara', !(await db.listCollections().toArray()).some((c) => c.name.startsWith('zz_sync_')));
await cloud.db(snap).collection('z_rusak').drop();

// Server baru: database kosong, snapshot memuat koleksi kosong.
await db.dropDatabase();
await live.db('community_uji').dropDatabase();
r = await restoreFromSnapshot(bulan);
t('pulih ke database kosong', r.success, r.error);
t('koleksi kosong dan indeksnya ikut', (await db.collection('kosong').indexes()).length === 2);
t('indeks teks ikut pulih', (await db.collection('karya').indexes()).some((i) => i.name === 'karya_text'));
r = await restoreTenantFromSnapshot('community_uji', bulan);
t('komunitas pulih', r.success && (await live.db('community_uji').collection('users').countDocuments()) === 1, r.error);
r = await restoreFromSnapshot('1999_01');
t('snapshot tidak ada: ditolak', !r.success && (await db.collection('berita').countDocuments()) === 1200, r.error);
const dua = await Promise.all([restoreFromSnapshot(bulan), restoreFromSnapshot(bulan)]);
t('dua pemulihan bersamaan: satu ditolak', dua.filter((x) => x.success).length === 1);

console.log(`total=${pass + fail} pass=${pass} fail=${fail}`);
await odm.disconnect();
await Promise.all([live, cloud].map((c) => c.close()));
await Promise.all(servers.map((x) => x.stop()));
process.exit(fail ? 1 : 0);
