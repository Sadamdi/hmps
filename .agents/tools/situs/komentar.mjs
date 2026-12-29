/**
 * Komentar dari ujung ke ujung di berita, event, dan galeri: tamu dan akun mengirim, membalas, mengubah, menghapus; yang tidak berhak ditolak;
 * komentar anonim tidak membuka akunnya. Bagian kedua memakai formnya di peramban, PC dan HP.
 *   node komentar.mjs      Hanya server uji (menulis lalu menghapus komentarnya sendiri). Perlu SESI: owner, admin, ketua, bph. KOMUNITAS=slug (bawaan ujikom).
 */
import fs from 'node:fs';
import { A, buka, cek, hal, S, tutup } from './dasar.mjs';

if (!/localhost|127\.0\.0\.1/.test(A)) throw new Error('Hanya untuk server uji di localhost.');
const kue = JSON.parse(fs.readFileSync(process.env.SESI, 'utf8'));
// Batas kirim dihitung per perangkat dan per akun, jadi keduanya digilir
let urut = 0;
const PETUGAS = ['owner', 'admin', 'ketua'];
const minta = async (cara, u, { akun, kunci, isi } = {}) => {
	const r = await fetch(A + u, { method: cara, headers: { accept: 'application/json', referer: `${A}/`, origin: A, 'sec-fetch-mode': 'cors', 'sec-fetch-site': 'same-origin', 'user-agent': `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${100 + (++urut % 60)}.0.${urut}.0 Safari/537.36`, ...(akun && { cookie: kue[akun === 'petugas' ? PETUGAS[urut % 3] : akun] }), ...(kunci && { 'x-guest-key': kunci }), ...(isi && { 'content-type': 'application/json' }) }, body: isi && JSON.stringify(isi) });
	return { kode: r.status, data: await r.json().catch(() => null) };
};
const satu = (x) => (Array.isArray(x) ? x[0] : x?.data?.[0]);
const tahun = (await minta('GET', '/api/event-years')).data;
const TAHUN = (Array.isArray(tahun) ? tahun : (tahun?.data ?? [])).map((x) => x.year).sort((p, q) => q - p);
const berita = satu((await minta('GET', '/api/berita?limit=1')).data);
const galeri = satu((await minta('GET', '/api/library')).data);
let tahunnya, acara;
for (tahunnya of TAHUN) if ((acara = (await minta('GET', `/api/events/by-year/${tahunnya}?parentOnly=true`)).data?.events?.[0])) break;
const TUJUAN = [['berita', berita, `/berita/${berita?.slug}`], ['library', galeri, `/library/${galeri?._id}`], ['event', acara, `/events/${tahunnya}/${acara?._id}`]].filter(([, d]) => d?._id);
cek('ada berita, galeri, dan event untuk diuji', TUJUAN.length === 3, TUJUAN.map(([t]) => t));
const RAHASIA = `uji-${'k'.repeat(24)}`;
for (const [targetType, d] of TUJUAN) {
	const targetId = d._id;
	const dasar = { targetType, targetId };
	const tamu = await minta('POST', '/api/comments', { isi: { ...dasar, body: 'Komentar uji dari tamu.', displayName: 'Tamu Uji', guestSecret: RAHASIA } });
	cek(`${targetType}: tamu berkomentar`, tamu.kode === 201 && tamu.data.isOwn && !('guestKeyHash' in tamu.data), tamu);
	const id = tamu.data?._id;
	const balas = await minta('POST', '/api/comments', { akun: 'bph', isi: { ...dasar, parentId: id, body: 'Balasan uji.', isAnonymous: true } });
	cek(`${targetType}: akun membalas`, balas.kode === 201 && balas.data.parentId === id && balas.data.displayName === 'Anonim', balas);
	const lihat = await minta('GET', `/api/comments?targetType=${targetType}&targetId=${targetId}`);
	const anonim = lihat.data.find((c) => c._id === balas.data._id);
	cek(`${targetType}: komentar anonim tidak membuka akunnya`, anonim && !anonim.userId && !JSON.stringify(lihat.data).includes('guestKeyHash'), anonim);
	const milik = await minta('GET', `/api/comments?targetType=${targetType}&targetId=${targetId}`, { kunci: RAHASIA });
	cek(`${targetType}: tamu mengenali komentarnya`, milik.data.find((c) => c._id === id)?.isOwn === true);
	cek(`${targetType}: orang lain tidak bisa mengubah`, (await minta('PATCH', `/api/comments/${id}`, { isi: { body: 'x', guestSecret: 'salah' } })).kode === 403);
	const ubah = await minta('PATCH', `/api/comments/${id}`, { isi: { body: 'Sudah diubah.', guestSecret: RAHASIA } });
	cek(`${targetType}: tamu mengubah komentarnya`, ubah.kode === 200 && ubah.data.body === 'Sudah diubah.' && !!ubah.data.editedAt, ubah);
	cek(`${targetType}: orang lain tidak bisa menghapus`, (await minta('DELETE', `/api/comments/${id}`, { kunci: 'salah' })).kode === 403);
	const hapus = await minta('DELETE', `/api/comments/${id}`, { kunci: RAHASIA });
	cek(`${targetType}: tamu menghapus, balasannya ikut`, hapus.kode === 200 && hapus.data.deletedCount === 2, hapus);
}
const [a, lain] = TUJUAN;
const induk = await minta('POST', '/api/comments', { akun: 'owner', isi: { targetType: a[0], targetId: a[1]._id, body: 'Induk uji.' } });
const kosong = '000000000000000000000000';
for (const [nama, r, kode] of [
	['balasan lintas halaman ditolak', await minta('POST', '/api/comments', { akun: 'petugas', isi: { targetType: lain[0], targetId: lain[1]._id, parentId: induk.data._id, body: 'x' } }), 404],
	['id induk salah bentuk ditolak', await minta('POST', '/api/comments', { akun: 'petugas', isi: { targetType: a[0], targetId: a[1]._id, parentId: 'bukan-id', body: 'x' } }), 404],
	['halaman tidak dikenal ditolak', await minta('POST', '/api/comments', { akun: 'petugas', isi: { targetType: a[0], targetId: 'bukan-id', body: 'x' } }), 404],
	['mengubah id salah bentuk', await minta('PATCH', '/api/comments/bukan-id', { akun: 'petugas', isi: { body: 'x' } }), 404],
	['menghapus id salah bentuk', await minta('DELETE', '/api/comments/bukan-id', { akun: 'petugas' }), 404],
	['menghapus yang tidak ada', await minta('DELETE', `/api/comments/${kosong}`, { akun: 'petugas' }), 404],
	['komentar kosong ditolak', await minta('POST', '/api/comments', { akun: 'petugas', isi: { targetType: a[0], targetId: a[1]._id, body: '   ' } }), 400],
	['tamu tanpa nama ditolak', await minta('POST', '/api/comments', { isi: { targetType: a[0], targetId: a[1]._id, body: 'x', guestSecret: RAHASIA } }), 400],
	['pemoderasi menghapus', await minta('DELETE', `/api/comments/${induk.data._id}`, { akun: 'petugas' }), 200],
]) cek(nama, r.kode === kode, r);

/* Formnya di peramban, seperti pengunjung */
const b = await buka();
await Promise.all([false, true].map(async (hp) => {
	const [, , u] = TUJUAN[hp ? 1 : 0];
	const g = await hal(b, { hp });
	const nama = `${hp ? 'hp' : 'pc'} ${u.slice(0, 30)}`;
	await g.goto(A + u, { waitUntil: 'domcontentloaded' });
	const form = g.getByRole('textbox', { name: 'Komentar' });
	await form.waitFor();
	// Halaman event memuat ulang isinya sekali; tunggu tenang dulu
	await g.waitForTimeout(hp ? 3000 : 6000);
	await form.scrollIntoViewIfNeeded();
	await g.getByRole('textbox', { name: 'Nama Anda' }).fill('Rani Uji');
	const tulisan = `Komentar dari form ${Date.now()}`;
	await form.fill(tulisan);
	await g.getByRole('button', { name: 'Kirim', exact: true }).first().click();
	const kartu = g.locator('p', { hasText: tulisan });
	await kartu.waitFor({ timeout: 10_000 }).catch(() => {});
	cek(`${nama}: tampil sesudah dikirim`, await kartu.count(), g.galat);
	cek(`${nama}: kolomnya kosong lagi`, (await form.inputValue()) === '');
	await g.screenshot({ path: `${S}/komentar-${hp ? 'hp' : 'pc'}.png` });
	await g.getByRole('button', { name: 'Hapus' }).first().click();
	await g.getByRole('alertdialog').getByRole('button', { name: /hapus/i }).click();
	await kartu.waitFor({ state: 'detached', timeout: 10_000 }).catch(() => {});
	cek(`${nama}: terhapus`, !(await kartu.count()));
}));
await tutup(b);
