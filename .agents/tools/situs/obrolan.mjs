/**
 * Enco di obrolan antarorang: chat penjual (pembeli), kotak masuk toko (admin), dan form komentar.
 *   node obrolan.mjs pc|hp      Hanya server uji: mengirim pesan dan komentar sungguhan. Perlu SESI: owner. Perlu satu produk toko.
 */
import fs from 'node:fs';
import { A, buka, cek, hal, S, tutup } from './dasar.mjs';

if (!/localhost|127\.0\.0\.1/.test(A)) throw new Error('Hanya untuk server uji di localhost.');
const hp = process.argv[2] === 'hp';
const alat = hp ? 'hp' : 'pc';
const kue = JSON.parse(fs.readFileSync(process.env.SESI, 'utf8'));
const ambil = async (u, o = {}) => fetch(A + u, { ...o, headers: { cookie: kue.owner, 'content-type': 'application/json' } }).then((r) => r.json());
const satu = (x) => (Array.isArray(x) ? x[0] : (x?.data?.[0] ?? x?.items?.[0]));
const [berita, produk, toko] = await Promise.all(['/api/berita?limit=1', '/api/store/public/products?limit=1', '/api/store/public/settings'].map((u) => ambil(u).then((x) => (u.includes('settings') ? x : satu(x)))));
const lihat = () => {
	const d = document.querySelector('.eh');
	const r = d.querySelector('.eh-pegang').getBoundingClientRect();
	const di = document.querySelector('[data-enco-inside]');
	const k = d.querySelector('.eh-kata.ada')?.getBoundingClientRect();
	// Lapisan tertinggi di bawah badannya: Enco harus tergambar di atasnya
	const lapis = Math.max(0, ...document.elementsFromPoint(r.left + r.width / 2, r.bottom - r.height * 0.6).filter((e) => !d.contains(e)).map((e) => +getComputedStyle(e).zIndex || 0));
	const duduk = [...document.querySelectorAll('[data-chat-panel]')].some((e) => Math.abs(e.getBoundingClientRect().top - r.bottom) < 24);
	return { duduk, tamu: d.classList.contains('tamu'), diatas: +getComputedStyle(d).zIndex > lapis, kursi: di?.getAttribute('data-enco-seat') ?? '', z: +getComputedStyle(d).zIndex, kaki: r.bottom, x: r.left + r.width / 2, teks: d.querySelector('.eh-kata.ada .eh-kata-teks')?.textContent ?? '', luar: !!k && (k.left < -2 || k.right > innerWidth + 2 || k.top < -2) };
};
const tunggu = async (g, syarat, ms = 8000) => {
	const sampai = Date.now() + ms;
	const teks = [];
	let r;
	do {
		r = await g.evaluate(lihat);
		if (r.teks && teks.at(-1) !== r.teks) teks.push(r.teks);
		if (syarat(r)) return { ...r, teks, dapat: true };
		await g.waitForTimeout(80);
	} while (Date.now() < sampai);
	return { ...r, teks, dapat: false };
};
const siap = async (u, akun) => {
	const g = await hal(b, { hp, jam: 10, akun });
	await g.addInitScript(() => localStorage.setItem('hmps-enco-ketuk', '1'));
	await g.goto(A + u, { waitUntil: 'domcontentloaded' });
	await g.waitForSelector('.eh', { state: 'attached', timeout: 45_000 });
	await g.waitForTimeout(4500);
	g.foto = (n) => g.screenshot({ path: `${S}/obrolan-${alat}-${n}.png` });
	return g;
};
const b = await buka();
async function komentar() {
	const g = await siap(`/berita/${berita.slug}`);
	const form = g.getByRole('textbox', { name: 'Komentar' });
	await form.scrollIntoViewIfNeeded();
	await g.waitForTimeout(500);
	await form.click();
	const datang = await tunggu(g, (r) => r.tamu && (r.kursi === 'head' || r.duduk));
	cek(`${alat} komentar: Enco datang menemani`, datang.dapat, datang);
	await g.waitForTimeout(900);
	await g.foto('komentar-1');
	await g.getByRole('textbox', { name: 'Nama Anda' }).fill('Rani Uji');
	const tulisan = `Komentar bersama Enco ${Date.now()}`;
	await form.pressSequentially(tulisan, { delay: 15 });
	await g.waitForTimeout(500);
	await g.getByRole('button', { name: 'Kirim', exact: true }).first().click();
	const kirim = await tunggu(g, (r) => /tampil|Terpasang|ramai|dibalas/.test(r.teks) || r.kursi === 'head', 7000);
	cek(`${alat} komentar: Enco tahu komentarnya terkirim`, kirim.dapat && kirim.tamu, kirim);
	await g.waitForTimeout(500);
	await g.foto('komentar-2');
	const kartu = g.locator('[data-comment-new]', { hasText: tulisan });
	cek(`${alat} komentar: yang baru tampil di layar`, await kartu.evaluate((e) => e.getBoundingClientRect().top < innerHeight && e.getBoundingClientRect().bottom > 0).catch(() => false));
	const pulang = await tunggu(g, (r) => !r.tamu, 16_000);
	cek(`${alat} komentar: sesudahnya Enco bebas lagi`, pulang.dapat, pulang);
	await kartu.getByRole('button', { name: 'Hapus' }).click();
	await g.getByRole('alertdialog').getByRole('button', { name: /hapus/i }).click();
	await kartu.waitFor({ state: 'detached', timeout: 8000 }).catch(() => {});
	cek(`${alat} komentar: tanpa galat`, !g.galat.filter((x) => !/x\.png/.test(x)).length && !(await kartu.count()), g.galat.slice(0, 3));
	await g.context().close();
}
async function toko_() {
	const g = await siap(`/${String(toko.navbarPath || 'toko').replace(/^\//, '')}/${produk.slug}`);
	await g.getByRole('button', { name: /chat penjual/i }).first().click();
	const datang = await tunggu(g, (r) => r.tamu && r.kursi === 'head');
	cek(`${alat} chat penjual: Enco masuk ke jendelanya`, datang.dapat && datang.diatas, datang);
	await g.waitForTimeout(700);
	await g.foto('toko-1');
	const nama = `Pembeli Uji ${alat} ${Date.now() % 1e5}`;
	const isian = g.getByRole('textbox', { name: 'Nama kamu' });
	if (await isian.count()) await isian.fill(nama);
	await g.getByRole('textbox', { name: 'Pesan' }).pressSequentially('Masih ada stoknya?', { delay: 20 });
	await g.getByRole('button', { name: 'Kirim', exact: true }).click();
	const antar = await tunggu(g, (r) => r.kursi === 'work', 9000);
	cek(`${alat} chat penjual: Enco menunggu di sebelah pesan`, antar.dapat && antar.diatas, antar);
	await g.waitForTimeout(700);
	await g.foto('toko-2');

	// Admin membalas dari dashboard, dengan Enco di sana juga
	const a = await siap('/dashboard/toko?tab=chat', 'owner');
	await a.getByRole('button', { name: new RegExp(nama) }).first().click();
	const kerja = await tunggu(a, (r) => r.tamu && (r.kursi === 'head' || r.duduk));
	cek(`${alat} kotak masuk: Enco pindah ke percakapannya`, kerja.dapat, kerja);
	await a.waitForTimeout(700);
	await a.foto('kotak-masuk');
	await a.getByRole('textbox', { name: 'Balasan' }).fill('Masih, silakan dipesan.');
	await a.getByRole('button', { name: 'Kirim balasan' }).click();
	const balas = await tunggu(g, (r) => r.kursi !== 'work' && r.tamu, 14_000);
	await g.waitForTimeout(900);
	await g.foto('toko-3');
	cek(`${alat} chat penjual: balasan admin disambut`, balas.dapat && (await g.getByText('Masih, silakan dipesan.').count()) > 0, balas);
	await g.keyboard.press('Escape');
	const pulang = await tunggu(g, (r) => !r.tamu, 5000);
	cek(`${alat} chat penjual: ditutup, Enco kembali ke halaman`, pulang.dapat && pulang.z < 50, pulang);
	cek(`${alat} toko: tanpa galat`, ![...g.galat, ...a.galat].filter((x) => !/x\.png/.test(x)).length, [...g.galat, ...a.galat].slice(0, 3));
	await g.context().close();
	await a.context().close();
}
await Promise.all([komentar(), toko_()].map((p) => p.catch((e) => cek(`${alat} selesai`, false, e.message.slice(0, 260)))));
await tutup(b);
