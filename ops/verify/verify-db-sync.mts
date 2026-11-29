// Uji cermin database di MongoDB memori.
// MEMSERVER_FROM = folder yang punya node_modules/mongodb-memory-server.
import { createRequire } from 'node:module';
import { MongoClient } from 'mongodb';
import { syncDatabases, type SyncTarget } from '../../server/services/db-sync';

const req = createRequire(`${process.env.MEMSERVER_FROM}/package.json`);
const { MongoMemoryServer } = req('mongodb-memory-server');
let pass = 0;
let fail = 0;
const t = (name: string, ok: boolean, info = '') => {
	console.log(`[${ok ? 'PASS' : 'FAIL'}] ${name} ${info}`);
	ok ? pass++ : fail++;
};

const servers: any[] = await Promise.all([0, 1, 2].map(() => MongoMemoryServer.create()));
const [src, main, backup] = await Promise.all(servers.map((s) => MongoClient.connect(s.getUri())));
const db = src.db('app');
await db.collection('users').insertMany(Array.from({ length: 20 }, (_, i) => ({ email: `u${i}@x.id` })));
await db.collection('users').createIndex({ email: 1 }, { unique: true });
await db.collection('berita').insertMany(Array.from({ length: 1200 }, (_, i) => ({ i, title: 'b' + i, at: new Date() })));
await db.collection('sessions').insertOne({ s: 1 });

const targets: SyncTarget[] = [
	{ name: 'utama', uri: servers[1].getUri(), dbName: (n) => n },
	{ name: 'cadangan', uri: servers[2].getUri(), dbName: (n) => 'mirror_' + n },
];
const run = (list = targets) => syncDatabases({ source: src, dbNames: ['app'], targets: list });
const count = (c: MongoClient, d: string, n: string) => c.db(d).collection(n).countDocuments();

let r = await run();
t('sinkron pertama berhasil ke dua target', r.every((x) => x.ok), JSON.stringify(r.map((x) => x.copied)));
t('jumlah dokumen sama', (await count(main, 'app', 'berita')) === 1200 && (await count(backup, 'mirror_app', 'users')) === 20);
t('indeks unik ikut disalin', (await main.db('app').collection('users').indexes()).some((i) => i.unique && i.key.email === 1));
t('sessions tidak disalin', (await count(main, 'app', 'sessions')) === 0);

r = await run();
t('tanpa perubahan: semua dilewati', r.every((x) => x.ok && x.copied === 0 && x.skipped === 2));

await db.collection('berita').updateOne({ i: 5 }, { $set: { title: 'diubah' } });
r = await run();
t('hanya koleksi berubah yang disalin', r.every((x) => x.copied === 1 && x.skipped === 1));
t('perubahan sampai di cloud', (await main.db('app').collection('berita').findOne({ i: 5 }))?.title === 'diubah');

const dead: SyncTarget = { name: 'mati', uri: 'mongodb://127.0.0.1:1/', dbName: (n) => n };
await db.collection('berita').insertOne({ i: 9999 });
r = await run([dead, targets[1]]);
t('satu target mati: dilaporkan gagal, target lain tetap jalan', !r[0].ok && r[1].ok);
r = await run();
t('setelah pulih, target tertinggal menyusul', r.every((x) => x.ok) && (await count(main, 'app', 'berita')) === 1201);

// Gagal di tengah penulisan: nama koleksi sementara sudah terpakai view sehingga tulis ditolak.
await db.collection('berita').insertOne({ i: 10000 });
await main.db('app').collection('zz_sync_berita').drop().catch(() => {});
const user = 'zz_ro';
await main.db('app').command({ createUser: user, pwd: 'x', roles: [] }).catch(() => {});
const broken: SyncTarget = { name: 'utama', uri: servers[1].getUri(), dbName: () => 'nama tidak sah' };
r = await run([broken]);
t('gagal menulis: dilaporkan gagal', !r[0].ok, r[0].error?.slice(0, 60));
t('data target lama tetap utuh', (await count(main, 'app', 'berita')) === 1201);
r = await run();
t('percobaan berikutnya berhasil', r.every((x) => x.ok) && (await count(main, 'app', 'berita')) === 1202);

// Putaran per jam: koleksi berat dilewati, data inti tetap tersalin.
await db.collection('page_visits').insertOne({ p: 1 });
await run();
await db.collection('page_visits').insertOne({ p: 2 });
await db.collection('berita').insertOne({ i: 20000 });
r = await syncDatabases({ source: src, dbNames: ['app'], targets, options: { exclude: ['page_visits'] } });
t('koleksi berat dilewati', r.every((x) => x.ok) && (await count(main, 'app', 'page_visits')) === 1);
t('data inti tetap tersalin', (await count(main, 'app', 'berita')) === 1203);
r = await run();
t('putaran lengkap menyusulkan koleksi berat', (await count(main, 'app', 'page_visits')) === 2);
await main.db('app').collection('berita').deleteOne({ i: 20000 });
r = await syncDatabases({ source: src, dbNames: ['app'], targets, options: { verify: true } });
t('verifikasi harian memperbaiki cloud yang berubah', (await count(main, 'app', 'berita')) === 1203);

await db.collection('berita').deleteMany({});
await db.collection('users').deleteMany({});
r = await run();
t('sumber mendadak kosong: sinkron ditolak', r.every((x) => !x.ok), r[0].error?.slice(0, 90));
t('cloud tetap utuh', (await count(main, 'app', 'berita')) === 1203 && (await count(backup, 'mirror_app', 'users')) === 20);
t('tidak ada koleksi sementara tertinggal', !(await main.db('app').listCollections().toArray()).some((c) => c.name.startsWith('zz_sync_')));

console.log(`total=${pass + fail} pass=${pass} fail=${fail}`);
await Promise.all([src, main, backup].map((c) => c.close()));
await Promise.all(servers.map((s) => s.stop()));
process.exit(fail ? 1 : 0);
