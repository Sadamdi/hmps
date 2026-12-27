// Uji pembersihan berkas di folder dan PostgreSQL sementara. UJI_DATABASE_URL = folder yang punya PostgreSQL uji.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import odm from '../../db/pg';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hmps-media-'));
process.env.MEDIA_ROOT_DIR = root;
process.env.JWT_SECRET ||= 'uji-lokal-bukan-rahasia-0123456789';
const req = createRequire(`${process.env.UJI_DATABASE_URL}/package.json`);
const { DbMemoryServer } = req('PostgreSQL uji');
const server = await DbMemoryServer.create();
await odm.connect(server.getUri(), { dbName: 'utama' });
const { Community } = await import('../../db/models');
const { listTrash, purgeTrash, restoreTrash, trashPath } = await import('../../server/lib/media-trash');
const { runMediaCleanup, saveMediaCleanup } = await import('../../server/services/media-cleanup');

let pass = 0;
let fail = 0;
const t = (name: string, ok: boolean, info: unknown = '') => {
	console.log(`[${ok ? 'PASS' : 'FAIL'}] ${name}`, ok ? '' : info);
	ok ? pass++ : fail++;
};
const lama = new Date(Date.now() - 30 * 86_400_000);
const buat = (rel: string, tua = true) => {
	const p = path.join(root, rel);
	fs.mkdirSync(path.dirname(p), { recursive: true });
	fs.writeFileSync(p, rel);
	if (tua) fs.utimesSync(p, lama, lama);
};
const ada = (rel: string) => fs.existsSync(path.join(root, rel));

const db = odm.connection.db!;
await Community.create({ name: 'Uji', slug: 'uji', dbName: 'community_uji', status: 'inactive', ownerId: new odm.Types.ObjectId(), ownerEmail: 'a@x.id' } as any).catch(async () => {
	await db.collection('communities').insertOne({ slug: 'uji', dbName: 'community_uji', status: 'inactive' });
});
await db.collection('berita').insertOne({ image: '/uploads/berita/1/dipakai.webp', content: '<img src="/uploads/berita/1/nama%20spasi.webp">' });
await db.collection('settings').insertOne({ uiConfig: { a: [{ b: '/attached_assets/content/dalam.webp?v=2' }] } });
await db.collection('fileuploads').insertOne({ url: '/uploads/berita/1/yatim.webp' });
await odm.connection.getClient().db('community_uji').collection('events').insertOne({ thumbnail: 'https://x.id/uploads/community/uji/tenant.webp' });
fs.mkdirSync(path.join(root, 'client'), { recursive: true });
fs.writeFileSync(path.join(root, 'client/a.tsx'), "const x = '/uploads/bawaan-kode.png';");
const dipakai = ['uploads/berita/1/dipakai.webp', 'uploads/berita/1/nama spasi.webp', 'attached_assets/content/dalam.webp', 'uploads/community/uji/tenant.webp', 'uploads/bawaan-kode.png', 'uploads/prodi/calendar/k.pdf', 'uploads/_quarantine/x.svg', 'attached_assets/fonts/f.ttf'];
dipakai.forEach((f) => buat(f));
buat('uploads/berita/1/baru.webp', false);
buat('uploads/berita/1/yatim.webp');
buat('uploads/kosong/nanti/yatim-2.webp');
buat('uploads/uploads/berita/1/dipakai.webp');
buat('attached_assets/content/content/dalam.webp');

let r = await runMediaCleanup();
t('yang dipakai tetap ada', dipakai.every(ada), dipakai.filter((f) => !ada(f)));
t('unggahan baru tidak disentuh', ada('uploads/berita/1/baru.webp'));
t('yang tidak dipakai pindah', !ada('uploads/berita/1/yatim.webp') && !ada('uploads/kosong/nanti/yatim-2.webp') && r.trashed === 4, r);
t('salinan folder ganda pindah', !ada('uploads/uploads/berita/1/dipakai.webp') && !ada('attached_assets/content/content/dalam.webp'));
t('folder kosong hilang', !ada('uploads/kosong') && !ada('uploads/uploads'));
t('daftar sampah benar', listTrash().length === 4 && listTrash().some((f) => f.path === 'uploads/berita/1/yatim.webp'));

await db.collection('library').insertOne({ images: ['/uploads/berita/1/yatim.webp'] });
r = await runMediaCleanup();
t('dirujuk lagi: kembali sendiri', r.restored === 1 && ada('uploads/berita/1/yatim.webp'), r);
const satu = listTrash().find((f) => f.path.endsWith('yatim-2.webp'))!;
t('dikembalikan tangan', restoreTrash(satu, { touch: true }) && ada('uploads/kosong/nanti/yatim-2.webp'));
r = await runMediaCleanup();
t('yang baru dikembalikan tidak langsung disapu', ada('uploads/kosong/nanti/yatim-2.webp') && r.trashed === 0, r);

t('jalur di luar media ditolak', !trashPath(path.join(root, 'client/a.tsx')) && !trashPath(path.join(root, 'uploads/../client/a.tsx')) && ada('client/a.tsx'));
buat('uploads/x.webp');
trashPath(path.join(root, 'uploads/x.webp'));
buat('uploads/x.webp');
trashPath(path.join(root, 'uploads/x.webp'));
t('nama sama dua kali tidak saling menimpa', listTrash().filter((f) => f.path === 'uploads/x.webp').length === 2);
buat('uploads/tua.webp');
trashPath(path.join(root, 'uploads/tua.webp'), new Date(Date.now() - 31 * 86_400_000));
buat('uploads/muda.webp');
trashPath(path.join(root, 'uploads/muda.webp'), new Date(Date.now() - 29 * 86_400_000));
const p = purgeTrash(30);
t('hanya yang lewat 30 hari dihapus permanen', p.files === 1 && listTrash().some((f) => f.path === 'uploads/muda.webp'), p);
await saveMediaCleanup({ days: 7 });
r = await runMediaCleanup();
t('masa simpan bisa diubah', r.purged === 1, r);

for (let i = 0; i < 80; i++) buat(`uploads/banyak/${i}-tidak-dikenal.webp`);
r = await runMediaCleanup();
t('terlalu banyak yang tampak yatim: berhenti', !!r.error && ada('uploads/banyak/5-tidak-dikenal.webp'), r);
const cs = odm.connection.getClient().db('community_uji').constructor.prototype;
const asli = cs.listCollections;
cs.listCollections = function (this: any, ...a: any[]) {
	if (this.databaseName === 'community_uji') throw new Error('database tidak terbaca (tiruan)');
	return asli.apply(this, a);
};
fs.rmSync(path.join(root, 'uploads/banyak'), { recursive: true });
buat('uploads/lagi-yatim.webp');
r = await runMediaCleanup();
cs.listCollections = asli;
t('database tidak terbaca: tidak ada yang dipindah', !!r.error && ada('uploads/lagi-yatim.webp'), r);

console.log(`total=${pass + fail} pass=${pass} fail=${fail}`);
await odm.disconnect();
await server.stop();
fs.rmSync(root, { recursive: true, force: true });
process.exit(fail ? 1 : 0);
