/**
 * Foto pembuka beranda di PC: harus tampil dan tetap tampil setelah layar pemuatan, secepat atau selambat apa pun perangkatnya.
 *   node pembuka-beranda.mjs      Membuka beranda empat kali dengan kecepatan prosesor berbeda; memakai ALAMAT.
 */
import { A, buka, cek, tutup } from './dasar.mjs';

const b = await buka();
const lihat = () => {
	const nyata = (e) => {
		let nilai = 1;
		for (let n = e; n && n !== document.body; n = n.parentElement) nilai *= Number(getComputedStyle(n).opacity);
		return nilai;
	};
	const foto = [...document.querySelectorAll('#home img')];
	return foto.length ? Math.max(...foto.map(nyata)) : -1;
};
const coba = async (lambat) => {
	const c = await b.newContext({ viewport: { width: 1440, height: 900 } });
	const g = await c.newPage();
	const cdp = await c.newCDPSession(g);
	if (lambat > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: lambat });
	await g.goto(`${A}/`, { waitUntil: 'commit' });
	const jejak = [];
	const mulai = Date.now();
	while (Date.now() - mulai < 14_000) {
		await g.waitForTimeout(250);
		jejak.push(await g.evaluate(lihat).catch(() => -1));
	}
	const akhir = jejak.slice(-5);
	cek(`prosesor ${lambat}x lebih lambat: foto beranda tetap tampil`, akhir.every((n) => n > 0.9), jejak.map((n) => (n < 0 ? '-' : Math.round(n * 9))).join(''));
	await c.close();
};
for (const lambat of [1, 3]) await Promise.all([coba(lambat), coba(lambat)]);
await tutup(b);
