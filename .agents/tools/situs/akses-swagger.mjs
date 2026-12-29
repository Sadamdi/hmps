/**
 * Siapa yang boleh membuka /api-docs: tamu diantar ke login, yang tidak berizin melihat penjelasannya, yang berizin melihat isinya.
 *   node akses-swagger.mjs      Perlu SESI dengan akun owner, admin, ketua, wakil, medinfo, bph, mahasiswa, pembeli, komunitas.
 */
import { A, buka, cek, hal, S, tutup } from './dasar.mjs';

const BOLEH = ['owner', 'admin', 'ketua', 'wakil', 'medinfo', 'kadiv'];
const TIDAK = ['bph', 'tokoadmin', 'komunitas'];
const LUAR = [undefined, 'mahasiswa', 'pembeli'];
const b = await buka();
const satu = async (akun) => {
	const g = await hal(b, { akun });
	await g.goto(`${A}/api-docs/`, { waitUntil: 'domcontentloaded', timeout: 40_000 });
	await g.waitForTimeout(1500);
	const isi = await g.evaluate(() => ({ di: location.pathname + location.search, teks: document.body.innerText.slice(0, 300) }));
	const data = await g.evaluate(() => fetch('/api-docs/spec').then((r) => r.status));
	const nama = akun ?? 'tamu';
	if (BOLEH.includes(akun)) {
		await g.waitForSelector('.opblock-tag-section');
		cek(`${nama} bisa membuka`, data === 200, data);
	} else if (TIDAK.includes(akun)) cek(`${nama} ditolak dengan penjelasan`, data === 403 && /hanya untuk pengurus terkait/.test(isi.teks), { data, ...isi });
	else cek(`${nama} diantar ke login`, data === 401 && isi.di.startsWith('/login') && !/\/api\/berita/.test(isi.teks), { data, ...isi });
	if (['owner', 'bph', undefined].includes(akun)) await g.screenshot({ path: `${S}/akses-${nama}.png` });
	await g.context().close();
};
for (const kelompok of [BOLEH.slice(0, 3), BOLEH.slice(3), TIDAK, LUAR]) await Promise.all(kelompok.map(satu));
// Sesudah masuk, ?next= mengembalikan ke sini
const g = await hal(b, { akun: 'owner' });
await g.goto(`${A}/login?next=${encodeURIComponent('/api-docs/')}`, { waitUntil: 'load' });
await g.waitForURL(/\/api-docs\/$/, { timeout: 25_000 }).catch(() => {});
cek('sesudah masuk kembali ke halaman API', /\/api-docs/.test(g.url()), g.url());
await tutup(b);
