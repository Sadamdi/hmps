/**
 * Menyuruh Enco 3D nangkring di tiap halaman (berdiri, bergantung, mengintip), lalu memeriksa ia tidak menutupi isi.
 *   node nangkring.mjs pc|hp [halaman,halaman]      misalnya: node nangkring.mjs hp berita,karya,EncoderStore
 * Halaman yang penuh boleh tidak punya tempat: ia mundur ke pojok bawah dan dilaporkan "penuh", bukan salah.
 */
import { A, buka, cek, hal, S, tutup } from './dasar.mjs';

const hp = process.argv[2] === 'hp';
const halaman = (process.argv[3] || 'berita,kelembagaan').split(',').map((u) => `/${u}`);
const b = await buka();
const letak = () => {
	const d = document.querySelector('.eh');
	if (!d) return null;
	const T = parseFloat(d.querySelector('.eh-pegang').style.height);
	const [, x, y] = d.style.transform.match(/translate3d\(([-\d.]+)px,\s*([-\d.]+)px/) || [];
	const balik = /rotate\(1[78]/.test(d.style.transform);
	const potong = !balik && !!d.style.clipPath;
	const cx = +x + d.offsetWidth / 2;
	const kaki = +y + d.offsetHeight - (0.42 * T) / 3.54;
	const tepi = potong ? kaki - 0.42 * T : kaki;
	// Titik badan yang sama dengan brain.js, dihitung ulang di sini supaya ujinya tidak ikut salah
	const isi = [[-0.2, 0.2], [0.2, 0.2], [-0.22, 0.5], [0.22, 0.5], [-0.32, 0.76], [0.32, 0.76]].filter(([a, h]) => {
		const q = document.elementsFromPoint(cx + a * T, tepi + (balik ? 1 : -1) * h * T * (potong ? 0.6 : 1)).find((e) => !d.contains(e));
		return q && (q.closest('button,a,input,h1,h2,h3,p,video,iframe,img:not([alt=""])') || ([...q.childNodes].some((k) => k.nodeType === 3 && k.data.trim()) && !q.closest('[aria-hidden="true"]')));
	}).length;
	return { jenis: balik ? 'gantung' : potong ? 'intip' : '', tinggi: Math.round(T), x: Math.round(cx), y: Math.round(tepi), isi, lantai: tepi > innerHeight - 90, tembus: d.classList.contains('sopan') };
};
const dapat = { '': 0, gantung: 0, intip: 0 };
await Promise.all(
	halaman.map(async (u, i) => {
		const g = await hal(b, { hp, jam: 10, akun: u.includes('dashboard') ? 'owner' : undefined });
		await g.goto(A + u, { waitUntil: 'load' });
		await g.waitForSelector('.eh', { state: 'attached', timeout: 40_000 });
		await g.waitForTimeout(3500);
		for (const [k, jenis] of ['', 'gantung', 'intip'].entries()) {
			await g.evaluate((y) => scrollTo(0, y), 200 + k * (hp ? 600 : 380));
			await g.waitForTimeout(700);
			let r = null;
			for (let c = 0; c < 6; c++) {
				await g.evaluate((j) => dispatchEvent(new CustomEvent('hmps:enco-perch', { detail: j })), jenis);
				await g.waitForTimeout(2000);
				const a = await g.evaluate(letak);
				await g.waitForTimeout(250);
				r = await g.evaluate(letak);
				if (r && a && r.jenis === jenis && !r.lantai && r.y === a.y && r.x === a.x) break;
			}
			const kena = r?.jenis === jenis && !r.lantai;
			if (kena) dapat[jenis]++;
			const nama = `${hp ? 'hp' : 'pc'} ${u} ${jenis || 'berdiri'}`;
			if (kena || r?.tembus) cek(nama, r.isi === 0 || r.tembus, r);
			else console.log('penuh', nama, JSON.stringify(r));
			await g.screenshot({ path: `${S}/nangkring-${hp ? 'hp' : 'pc'}-${i}-${k}.png` });
		}
		cek(`${u} tanpa galat`, !g.galat.length, g.galat.slice(0, 4));
	}),
);
cek('setiap cara nangkring pernah dapat tempat', Object.values(dapat).every(Boolean), dapat);
await tutup(b);
