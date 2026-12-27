// Uji Sampah: hapus, copot gambar, kembalikan, hak akses, situs utama dan komunitas. UJI_DATABASE_URL = folder yang punya PostgreSQL uji.
import fs from 'node:fs';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import odm from '../../db/pg';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hmps-sampah-'));
process.env.MEDIA_ROOT_DIR = root;
process.env.JWT_SECRET ||= 'uji-lokal-bukan-rahasia-0123456789';
const { DbMemoryServer } = createRequire(`${process.env.UJI_DATABASE_URL}/package.json`)('PostgreSQL uji');
const server = await DbMemoryServer.create();
await odm.connect(server.getUri(), { dbName: 'utama' });
await import('../../db/models');
const { getTenantModels } = await import('../../db/tenant');
const { trashPath, listTrash } = await import('../../server/lib/media-trash');
const bin = await import('../../server/services/recycle-bin');
const { KaryaProject, KaryaStudent } = await import('../../server/models/karya');

let pass = 0;
let fail = 0;
const t = (name: string, ok: unknown, info: unknown = '') => {
	console.log(`[${ok ? 'PASS' : 'FAIL'}] ${name}`, ok ? '' : info);
	ok ? pass++ : fail++;
};
const oid = () => new odm.Types.ObjectId();
const berkas = (url: string) => {
	const p = path.join(root, url);
	fs.mkdirSync(path.dirname(p), { recursive: true });
	fs.writeFileSync(p, url);
	return url;
};
const ada = (url: string) => fs.existsSync(path.join(root, url));
const buang = (url: string) => trashPath(path.join(root, url));

const adam = oid();
const user = { _id: adam, name: 'Pengurus Uji', role: 'medinfo' };
/** Menjalankan satu permintaan lewat pencatat; `kerja` menggantikan handler aslinya. */
async function minta(kind: any, method: string, params: any, kerja: () => Promise<unknown>, opsi: { tenant?: any; status?: number } = {}) {
	const req: any = { method, params, user, ...(opsi.tenant ? { tenantModels: opsi.tenant, isTenantRequest: true } : {}) };
	const res: any = Object.assign(new EventEmitter(), { statusCode: opsi.status || 200, status(n: number) { this.statusCode = n; return this; }, json() { return this; } });
	let lanjut = false;
	await bin.trackRecycle(kind)(req, res, () => (lanjut = true));
	if (lanjut) await kerja();
	res.emit('finish');
	res.emit('close');
	await new Promise((d) => setTimeout(d, 400));
	return { req, res, lanjut };
}
const db = odm.connection.db!;
const C = (n: string) => (odm.models as any)[n].collection;
const sampah = (d: any = db) => d.collection(bin.BIN).find({}).sort({ at: -1 }).toArray() as Promise<any[]>;
const req: any = { user };

// Berita: copot gambar di tulisan, lampiran, ganti sampul
const A = berkas('/uploads/berita/1/sampul-lama.webp');
const B = berkas('/uploads/berita/1/dalam-tulisan.webp');
const D = berkas('/uploads/berita/1/rundown.pdf');
const E = berkas('/uploads/berita/1/sampul-baru.webp');
const berita = { _id: oid(), title: 'Lomba Robot', slug: 'lomba-robot', excerpt: 'x', author: 'Uji', authorId: adam, published: true, image: A, imageSource: 'local', viewCount: 7, content: `<p>Pembuka acara lomba robot tahun ini.</p><p><img src="${B}" alt="a"></p><p>Penutup acara dan ucapan terima kasih.</p>`, attachments: [{ name: 'Tautan', url: 'https://contoh.id/a', source: 'url' }, { name: 'Rundown', url: D, source: 'local' }] };
await C('Berita').insertOne(berita);
await minta('berita', 'PUT', { id: String(berita._id) }, async () => {
	await C('Berita').updateOne({ _id: berita._id }, { $set: { image: E, content: '<p>Pembuka acara lomba robot tahun ini.</p><p></p><p>Penutup acara dan ucapan terima kasih. Ditambah kalimat baru.</p>', attachments: [berita.attachments[0]] } });
	[A, B, D].forEach(buang);
});
let s = await sampah();
t('tiga yang dicopot tercatat', s.length === 3 && s.every((x) => x.type === 'media' && x.by.name === 'Pengurus Uji'), s);
const cari = (f: string) => s.find((x) => x.piece?.field === f);
await bin.restoreEntry(req, cari('content'));
let now = await C('Berita').findOne({ _id: berita._id });
t('gambar kembali ke tempatnya, tulisan baru tetap', now.content.includes(`tahun ini.</p><p><img src="${B}" alt="a"></p><p>Penutup`) && now.content.includes('kalimat baru') && ada(B), now.content);
await bin.restoreEntry(req, cari('attachments'));
now = await C('Berita').findOne({ _id: berita._id });
t('lampiran kembali ke urutannya', now.attachments[1]?.url === D && now.attachments.length === 2 && ada(D), now.attachments);
await bin.restoreEntry(req, cari('image'));
now = await C('Berita').findOne({ _id: berita._id });
s = await sampah();
t('sampul lama terpasang, penggantinya masuk Sampah', now.image === A && s.length === 1 && s[0].piece.url === E, s);
await bin.restoreEntry(req, s[0]);
now = await C('Berita').findOne({ _id: berita._id });
t('bisa ditukar bolak-balik', now.image === E && (await sampah())[0].piece.url === A);

// Berita dihapus utuh
await minta('berita', 'DELETE', { id: String(berita._id) }, async () => {
	await C('Berita').deleteOne({ _id: berita._id });
	[B, D, E].forEach(buang);
});
s = await sampah();
const utuh = s.find((x) => x.type === 'item');
t('berita utuh tercatat', utuh && !utuh.pending && utuh.files.length === 3, utuh);
const galat = await bin.restoreEntry(req, s.find((x) => x.type === 'media')).catch((e: any) => e.message);
t('gambar dari berita terhapus: diminta kembalikan beritanya dulu', /juga terhapus/.test(galat), galat);
await C('Berita').insertOne({ _id: oid(), title: 'Lain', slug: 'lomba-robot', excerpt: 'x', content: 'x', image: 'x', author: 'x', authorId: oid() });
await C('Berita').createIndex({ slug: 1 }, { unique: true });
await bin.restoreEntry(req, utuh);
now = await C('Berita').findOne({ _id: berita._id });
t('berita kembali utuh beserta berkasnya', now?.viewCount === 7 && now.published && [B, D, E].every(ada), now);
t('alamat yang sudah dipakai diberi akhiran', now.slug === 'lomba-robot-2', now.slug);

// Gagal hapus tidak meninggalkan catatan; tanpa perubahan media juga tidak
const n0 = (await sampah()).length;
await minta('berita', 'DELETE', { id: String(berita._id) }, async () => {}, { status: 403 });
await minta('berita', 'PUT', { id: String(berita._id) }, async () => C('Berita').updateOne({ _id: berita._id }, { $set: { title: 'Judul baru' } }));
t('hapus yang ditolak dan ubah judul tidak tercatat', (await sampah()).length === n0);

// Galeri: urutan dan kolom sejajar, tautan dari berita
const foto = [1, 2, 3].map((i) => berkas(`/uploads/library/f${i}.webp`));
const galeri = { _id: oid(), title: 'Album', authorId: oid(), images: foto, imageSources: ['local', 'gdrive', 'local'], gdriveFileIds: ['', 'g2', ''], mediaKinds: ['image', 'video', 'image'], fullDescription: '' };
await C('Library').insertOne(galeri);
await minta('galeri', 'PUT', { id: String(galeri._id) }, async () => C('Library').updateOne({ _id: galeri._id }, { $set: { images: [foto[0], foto[2]], imageSources: ['local', 'local'], gdriveFileIds: ['', ''], mediaKinds: ['image', 'image'] } }));
await bin.restoreEntry(req, (await sampah())[0]);
let g = await C('Library').findOne({ _id: galeri._id });
t('foto galeri kembali ke urutan semula bersama jenisnya', JSON.stringify([g.images, g.imageSources, g.gdriveFileIds, g.mediaKinds]) === JSON.stringify([galeri.images, galeri.imageSources, galeri.gdriveFileIds, galeri.mediaKinds]), g);
await C('Berita').updateOne({ _id: berita._id }, { $set: { relatedGalleryIds: [galeri._id] } });
await minta('galeri', 'DELETE', { id: String(galeri._id) }, async () => {
	await C('Library').deleteOne({ _id: galeri._id });
	await C('Berita').updateMany({}, { $pull: { relatedGalleryIds: galeri._id } });
});
await bin.restoreEntry(req, (await sampah())[0]);
t('galeri kembali dan tautannya di berita terpasang', (await C('Library').countDocuments({ _id: galeri._id })) === 1 && String((await C('Berita').findOne({ _id: berita._id })).relatedGalleryIds[0]) === String(galeri._id));

// Tahun event beserta isinya, sub-event tanpa induk
const tahun = { _id: oid(), year: 2026 };
const induk = { _id: oid(), yearId: tahun._id, parentId: null, title: 'Induk', createdBy: adam };
const anak = { _id: oid(), yearId: tahun._id, parentId: induk._id, title: 'Anak', createdBy: adam };
await C('EventYear').insertOne(tahun);
await C('Event').insertMany([induk, anak]);
await minta('event', 'DELETE', { id: String(anak._id) }, async () => C('Event').deleteOne({ _id: anak._id }));
await minta('tahun', 'DELETE', { id: String(tahun._id) }, async () => {
	await C('Event').deleteMany({ yearId: tahun._id });
	await C('EventYear').deleteOne({ _id: tahun._id });
});
s = await sampah();
const g1 = await bin.restoreEntry(req, s.find((x) => x.kind === 'event')).catch((e: any) => e.message);
t('sub-event menunggu induknya', /induknya/.test(g1), g1);
await bin.restoreEntry(req, s.find((x) => x.kind === 'tahun'));
await bin.restoreEntry(req, s.find((x) => x.kind === 'event'));
t('tahun, event, dan sub-event kembali', (await C('EventYear').countDocuments({ year: 2026 })) === 1 && (await C('Event').countDocuments({ yearId: tahun._id })) === 2);

// Periode pengurus
await C('Organization').insertMany([1, 2].map((i) => ({ name: `O${i}`, position: 'Ketua', period: '2030-2031', imageUrl: berkas(`/attached_assets/organization/o${i}.webp`) })));
await C('Position').insertOne({ period: '2030-2031', positions: [] });
const hapusPeriode = async () => { for (const n of ['Organization', 'Position', 'Division']) await C(n).deleteMany({ period: '2030-2031' }); };
await minta('periode', 'DELETE', { period: '2030-2031' }, async () => { await hapusPeriode(); buang('/attached_assets/organization/o1.webp'); });
await bin.restoreEntry(req, (await sampah()).find((x) => x.kind === 'periode'));
t('periode tanpa catatan sendiri kembali beserta orang dan fotonya', (await C('Organization').countDocuments({ period: '2030-2031' })) === 2 && (await C('Position').countDocuments({ period: '2030-2031' })) === 1 && ada('/attached_assets/organization/o1.webp'));

// Karya: kuota mahasiswa ikut kembali
const mhs = oid();
await KaryaStudent.collection.insertOne({ _id: mhs, email: 'a@x.id', storageUsedBytes: 0 } as any);
const karya = { _id: oid(), studentId: mhs, title: 'Karya', slug: 'karya', media: [{ id: 'm', url: berkas('/uploads/karya/1/a.webp'), size: 500 }] };
await KaryaProject.collection.insertOne(karya as any);
await minta('karya', 'DELETE', { id: String(karya._id) }, async () => { await KaryaProject.collection.deleteOne({ _id: karya._id }); buang('/uploads/karya/1/a.webp'); });
await bin.restoreEntry(req, (await sampah()).find((x) => x.kind === 'karya'));
t('karya kembali, kuotanya terhitung lagi', ((await KaryaStudent.collection.findOne({ _id: mhs })) as any).storageUsedBytes === 500 && ada('/uploads/karya/1/a.webp'));

// Hak akses
const lain = String(oid());
const see = bin.canSee;
t('pembuat melihat miliknya sendiri', see({ type: 'item', kind: 'berita', owner: String(adam) }, String(adam), ['berita.delete']) && !see({ type: 'item', kind: 'berita', owner: lain }, String(adam), ['berita.delete']));
t('izin hapus milik orang lain melihat semua', see({ type: 'item', kind: 'berita', owner: lain }, String(adam), ['berita.delete_others']));
t('izin satu menu tidak membuka menu lain', !see({ type: 'item', kind: 'event', owner: lain }, String(adam), ['berita.delete_others', 'berita.edit_others']));
t('gambar yang dicopot memakai izin ubah', see({ type: 'media', kind: 'galeri', owner: lain }, String(adam), ['library.edit_others']) && !see({ type: 'media', kind: 'galeri', owner: lain }, String(adam), ['library.delete_others']));
t('tanpa pemilik tidak dianggap milik siapa pun', !see({ type: 'item', kind: 'berita', owner: '' }, '', ['berita.delete']));

// Komunitas terpisah
const T = getTenantModels('community_uji') as any;
const tb = { _id: oid(), title: 'Berita komunitas', slug: 'k', authorId: adam, image: berkas('/uploads/community/uji/a.webp'), content: '' };
await T.Berita.collection.insertOne(tb);
const nUtama = (await sampah()).length;
const { req: treq } = await minta('berita', 'DELETE', { id: String(tb._id) }, async () => T.Berita.collection.deleteOne({ _id: tb._id }), { tenant: T });
const ts = await sampah(T.Berita.db.db);
t('sampah komunitas ada di databasenya sendiri', ts.length === 1 && (await sampah()).length === nUtama);
await bin.restoreEntry(treq, ts[0]);
t('berita komunitas kembali', (await T.Berita.collection.countDocuments({ _id: tb._id })) === 1);
await T.Position.collection.insertOne({ period: '2031-2032', positions: [{ name: 'Ketua' }] });
await minta('periode', 'DELETE', { period: '2031-2032' }, async () => { await T.Position.collection.deleteMany({ period: '2031-2032' }); }, { tenant: T });
const tp = (await sampah(T.Berita.db.db)).find((x) => x.kind === 'periode');
t('periode kosong di komunitas tetap tercatat', !!tp);
if (tp) { await bin.restoreEntry(treq, tp); t('periode komunitas kembali', (await T.Position.collection.countDocuments({ period: '2031-2032' })) === 1); }

// Hapus permanen dan kedaluwarsa
const P = berkas('/uploads/berita/9/p.webp');
const pb = { _id: oid(), title: 'P', slug: 'p', authorId: adam, image: P, content: '' };
await C('Berita').insertOne(pb);
await minta('berita', 'DELETE', { id: String(pb._id) }, async () => { await C('Berita').deleteOne({ _id: pb._id }); buang(P); });
const pe = (await sampah()).find((x) => x.title === 'P');
t('gambar pratinjau dibaca dari tempat sampah', bin.pictureOf(pe)?.includes('.media-trash'));
await bin.deleteEntry(req, pe);
t('hapus permanen membuang catatan dan berkasnya', !(await sampah()).some((x) => x.title === 'P') && !listTrash().some((x) => x.path.endsWith('9/p.webp')));
await db.collection(bin.BIN).insertMany([{ type: 'item', kind: 'berita', title: 'tua', at: new Date(Date.now() - 32 * 86_400_000), files: [] }, { type: 'item', kind: 'berita', title: 'muda', at: new Date(Date.now() - 29 * 86_400_000), files: [] }] as any);
t('hanya yang lewat 30 hari hilang', (await bin.purgeEntries(db, 30)) === 1 && (await sampah()).some((x) => x.title === 'muda'));
t('jalur mencurigakan ditolak', !bin.localPath('/uploads/../.env') && !bin.localPath('/uploads/%2e%2e/.env') && !bin.localPath('https://x.id/uploads/a') && bin.localPath('/uploads/a%20b.webp?v=1') === 'uploads/a b.webp');

console.log(`total=${pass + fail} pass=${pass} fail=${fail}`);
await odm.disconnect();
await server.stop();
fs.rmSync(root, { recursive: true, force: true });
process.exit(fail ? 1 : 0);
