// Uji pemulihan cadangan di PostgreSQL sementara: tombol dashboard (snapshot bulanan) dan cermin sesudahnya.
import odm, { Client } from '../../db/pg';
import { createTestDatabase } from './database-uji.mts';

let pass = 0;
let fail = 0;
const t = (name: string, ok: boolean, info = '') => {
	console.log(`[${ok ? 'PASS' : 'FAIL'}] ${name} ${info}`);
	ok ? pass++ : fail++;
};

const UTAMA = 'situs_uji';
const servers = await Promise.all([0, 1].map(() => createTestDatabase()));
process.env.DATABASE_URL = servers[0].url;
process.env.DATABASE_NAME = UTAMA;
process.env.DATABASE_BACKUP_URL = servers[1].url;
process.env.JWT_SECRET ||= 'uji-lokal-bukan-rahasia-0123456789';
await odm.connect(servers[0].url, { dbName: UTAMA });
const [live, cloud] = await Promise.all(servers.map((s) => new Client(s.url).connect()));

const { restoreFromSnapshot, restoreTenantFromSnapshot, runBackupNowMainOverride, runBackupNowTenantOverride } =
	await import('../../server/services/db-backup');
const { SNAPSHOT_PREFIX } = await import('../../server/lib/backup-retention');
const { mirrorDbName, syncDatabases, undoDbName } = await import('../../server/services/db-sync');

const now = new Date();
const bulan = `${now.getFullYear()}_${String(now.getMonth() + 1).padStart(2, '0')}`;
const db = live.db(UTAMA);
const has = async (c: Client, d: string, n: string) => (await c.db(d).collectionNames()).includes(n);

await db.collection('berita').insertMany(Array.from({ length: 1200 }, (_, i) => ({ i, title: `b${i}` })));
await db.collection('kosong').insertOne({ a: 1 });
await db.collection('kosong').deleteMany({});
await db.collection('karya').insertOne({ title: 'peta kampus', nilai: 1, at: now, list: [{ x: null }] });
await db.collection('settings').insertOne({ siteName: 'uji', lastMonthlyBackupKey: '2000_01' });
await live.db('community_uji').collection('users').insertOne({ nama: 'a' });

const target = { name: 'cadangan', url: servers[1].url, dbName: mirrorDbName };
const cermin = () => syncDatabases({ source: live, dbNames: [UTAMA], targets: [target] });
await cermin();

let r: any = await runBackupNowMainOverride();
t('snapshot dibuat', r.success, r.error);
await runBackupNowTenantOverride('community_uji');
const snap = `${SNAPSHOT_PREFIX}${bulan}`;
t('status cermin tidak masuk snapshot', !(await has(cloud, snap, 'dbsyncstate')));
t('koleksi kosong masuk snapshot', await has(cloud, snap, 'kosong'));

// Data bertambah banyak lalu dipulihkan ke snapshot yang jauh lebih kecil.
await db.collection('berita').insertMany(Array.from({ length: 4000 }, (_, i) => ({ i: 5000 + i, title: 'baru' })));
await cermin();
r = await restoreFromSnapshot(bulan);
t('pulih di atas data aktif', r.success, r.error);
t('isi kembali seperti snapshot', (await db.collection('berita').countDocuments()) === 1200);
t('keadaan sebelumnya tersimpan', (await live.db(undoDbName(UTAMA)).collection('berita').countDocuments()) === 5200);
t('snapshot bulan berjalan tidak akan ditimpa', (await db.collection('settings').findOne({}))?.lastMonthlyBackupKey === bulan);
await db.collection('berita').insertOne({ i: 6 });
t('nomor urut lanjut setelah pulih', (await db.collection('berita').countDocuments()) === 1201);
await db.collection('berita').deleteOne({ i: 6, title: { $exists: false } });
const s = await cermin();
t('cermin menerima pemulihan', s[0].ok, s[0].error);
t('cermin ikut isi hasil pemulihan', (await cloud.db(mirrorDbName(UTAMA)).collection('berita').countDocuments()) === 1200);

// Gagal di tengah: satu tabel menolak ditulis, data aktif harus utuh.
await db.collection('berita').insertOne({ i: 77777 });
await live.pool.query(`create function public.tolak() returns trigger language plpgsql as $f$ begin raise exception 'disk penuh (tiruan)'; end $f$;
	create trigger tolak before insert on ${UTAMA}.settings for each statement execute function public.tolak()`);
r = await restoreFromSnapshot(bulan);
t('gagal di tengah dilaporkan', !r.success, r.error);
await live.pool.query(`drop trigger tolak on ${UTAMA}.settings`);
t('data aktif tetap utuh saat gagal', (await db.collection('berita').countDocuments()) === 1201 && (await db.collection('settings').countDocuments()) === 1);
t('tidak ada sisa koleksi sementara', !(await db.collectionNames()).some((n) => n.startsWith('zz_sync_')));

// Server baru: database kosong.
await db.dropDatabase();
await live.db('community_uji').dropDatabase();
r = await restoreFromSnapshot(bulan);
t('pulih ke database kosong', r.success, r.error);
const karya = await db.collection('karya').findOne({});
t('tipe data utuh', karya?.at instanceof Date && karya.at.getTime() === now.getTime() && karya.list[0].x === null);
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
