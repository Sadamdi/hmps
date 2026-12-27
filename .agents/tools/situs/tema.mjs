/**
 * Tangkapan layar tema musiman dan waktu: node tema.mjs <tanggal,jam,halaman,nama[,hp[,pemilih]]> ...
 *   node tema.mjs 2027-08-17,16,berita,merdeka 2027-02-20,19,,ramadan-malam,hp
 * Halaman ditulis tanpa garis miring di depan (kosong = beranda). Pemilih CSS digulir ke tengah layar dulu.
 */
import { A, buka, cek, hal, S, tutup } from './dasar.mjs';

const b = await buka();
await Promise.all(
	process.argv.slice(2).map(async (x) => {
		const [tgl, jam, halaman, nama, hp, pemilih] = x.split(',');
		const g = await hal(b, { hp: hp === 'hp', jam: Number(jam), tgl });
		await g.goto(`${A}/${halaman}`, { waitUntil: 'load' });
		await g.waitForTimeout(3500);
		if (pemilih) await g.locator(pemilih).first().scrollIntoViewIfNeeded();
		await g.waitForTimeout(2500);
		await g.screenshot({ path: `${S}/${nama}.png` });
		cek(nama, !g.galat.length, g.galat.slice(0, 4));
	}),
);
await tutup(b);
