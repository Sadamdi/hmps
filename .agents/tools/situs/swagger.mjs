/**
 * Halaman /api-docs: contoh baca langsung berhasil, dan contoh buat, ubah, hapus memakai id yang baru dibuat.
 *   node swagger.mjs pc|hp      Perlu SESI (owner). Hanya untuk server uji: membuat lalu menghapus satu berita dan satu kategori.
 */
import { A, buka, cek, hal, S, tutup } from './dasar.mjs';

if (!/localhost|127\.0\.0\.1/.test(A)) throw new Error('Hanya untuk server uji di localhost.');
const hp = process.argv[2] === 'hp';
const b = await buka();
const g = await hal(b, { hp, akun: 'owner' });
await g.goto(`${A}/api-docs/`, { waitUntil: 'load' });
await g.waitForSelector('.opblock-tag-section', { timeout: 40_000 });
await g.waitForTimeout(800);
await g.screenshot({ path: `${S}/swagger-${hp ? 'hp' : 'pc'}-0.png` });
cek('menunjukkan sedang masuk sebagai siapa', /Pengurus: .+\(owner\)/.test(await g.evaluate(() => document.body.innerText.slice(0, 400))));

/** Buka satu endpoint, tekan Execute, kembalikan kode balasannya dan alamat yang dipakai. */
async function coba(method, at, foto) {
	const tag = at.split('/')[2];
	const bagian = g.locator('.opblock-tag-section', { has: g.locator(`[data-tag="${tag}"]`) });
	if (!(await bagian.locator('.opblock').count())) await bagian.locator('.opblock-tag').click();
	const op = bagian.locator(`.opblock-${method}`, { has: g.locator(`[data-path="${at}"]`) });
	if (!(await op.locator('.execute').count())) await op.locator('.opblock-summary-control').click();
	await op.locator('.execute').click();
	await op.locator('.live-responses-table tbody .response-col_status').first().waitFor({ timeout: 15_000 });
	const kode = Number((await op.locator('.live-responses-table tbody .response-col_status').first().innerText()).match(/\d+/)?.[0]);
	const url = await op.locator('.request-url pre').innerText();
	if (foto) {
		await op.scrollIntoViewIfNeeded();
		await g.screenshot({ path: `${S}/swagger-${hp ? 'hp' : 'pc'}-${foto}.png` });
	}
	await op.locator('.opblock-summary-control').click();
	return { kode, url };
}
const ok = (r) => r.kode >= 200 && r.kode < 300;
let r = await coba('get', '/api/berita/{id}', '1-baca');
cek('contoh baca memakai data yang ada', ok(r) && !/0{16}/.test(r.url), r);
for (const [dasar, ubah] of [['/api/berita', 'put']]) {
	r = await coba('post', dasar, '2-buat');
	cek(`buat ${dasar}`, ok(r), r);
	const u = await coba(ubah, `${dasar}/{id}`, '3-ubah');
	cek(`ubah ${dasar} memakai id yang baru dibuat`, ok(u), u);
	const h = await coba('delete', `${dasar}/{id}`);
	cek(`hapus ${dasar} memakai id yang sama`, ok(h) && h.url === u.url, h);
	const lagi = await coba('delete', `${dasar}/{id}`);
	cek('sesudah dihapus, id contohnya kosong lagi', lagi.kode === 404, lagi);
}
r = await coba('post', '/api/upload/content-image');
cek('gambar yang tidak dipilih diisi gambar contoh', ok(r), r);
cek('tanpa galat', !g.galat.filter((x) => !/^404 .*\/api\/|^401/.test(x)).length, g.galat);
await tutup(b);
