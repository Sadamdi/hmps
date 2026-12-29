/**
 * Ciluk ba: Enco bersembunyi di balik judul, deskripsi, kartu, foto, dan tombol, lalu muncul; dan ketahuan bila didekati.
 *   node ciluk.mjs pc|hp [halaman,halaman]      HANYA=1: bagian "ketahuan" saja
 */
import { A, buka, cek, hal, S, tutup } from './dasar.mjs';

const hp = process.argv[2] === 'hp';
const alat = hp ? 'hp' : 'pc';
const halaman = (process.argv[3] || ',berita,events/all').split(',').map((u) => `/${u}`);
const TEMPAT = { judul: 'h2,h3', deskripsi: 'p', kartu: 'article,.ui-card,li', foto: 'img' };
const lihat = () => {
	const d = document.querySelector('.eh');
	const r = d.querySelector('.eh-pegang').getBoundingClientRect();
	const kata = d.querySelector('.eh-kata.ada');
	const k = kata?.getBoundingClientRect();
	return { x: r.left + r.width / 2, y: r.bottom, t: r.height, potong: d.style.clipPath + d.querySelector('canvas').style.clipPath, teks: kata?.querySelector('.eh-kata-teks')?.textContent ?? '', luar: !!k && (k.left < -2 || k.right > innerWidth + 2 || k.top < -2 || k.bottom > innerHeight + 2) };
};
const b = await buka();
let nampak = 0;
await Promise.all(halaman.slice(0, 3).map(async (u, i) => {
	const g = await hal(b, { hp, jam: 10 });
	await g.goto(A + u, { waitUntil: 'domcontentloaded' });
	await g.waitForSelector('.eh', { state: 'attached', timeout: 45_000 });
	await g.waitForTimeout(4500);
	if (!process.env.HANYA) for (const [jenis, pemilih] of Object.entries(TEMPAT)) {
		// Elemen sejenis yang di atasnya lapang, digulirkan ke tengah layar
		const ada = await g.evaluate(([pemilih, jenis]) => {
			const semua = [...document.querySelectorAll(pemilih)].filter((e) => !e.closest('.eh,[data-enco-skip],[aria-hidden="true"],nav,header,footer') && (jenis !== 'deskripsi' || e.textContent.trim().length > 60) && e.getBoundingClientRect().width > 120 && e.getBoundingClientRect().height > 14);
			const e = semua[Math.floor(semua.length / 2)];
			if (!e) return false;
			e.scrollIntoView({ block: 'center' });
			window.sasaran = e;
			return true;
		}, [pemilih, jenis]);
		if (!ada) continue;
		await g.waitForTimeout(700);
		const teks = new Set();
		let potong = false;
		let luar = '';
		let foto = 0;
		await g.evaluate(() => window.dispatchEvent(new CustomEvent('hmps:enco-peek', { detail: window.sasaran })));
		for (let n = 0; n < 46; n++) {
			await g.waitForTimeout(200);
			const s = await g.evaluate(lihat);
			if (s.teks && !teks.has(s.teks)) {
				teks.add(s.teks);
				if (foto < 3) await g.screenshot({ path: `${S}/ciluk-${alat}-${i}-${jenis}-${foto++}.png` });
			}
			if (s.luar) luar = s.teks;
			if (s.potong) potong = true;
		}
		if (potong) nampak++;
		cek(`${alat} ${u} ${jenis}: sembunyi lalu muncul`, teks.size >= 1 || potong, [...teks]);
		cek(`${alat} ${u} ${jenis}: balon di dalam layar`, !luar, luar);
	}
	// Didekati selagi sembunyi
	let ketahuan = false;
	const riwayat = [];
	for (let n = 0; n < 5 && !ketahuan; n++) {
		// Persembunyian sebelumnya selesai dulu. Yang menutup mata dengan sayap tidak bersembunyi, jadi tidak dihitung
		if (n) await g.waitForTimeout(5000);
		await g.evaluate(() => {
			scrollTo({ top: 300 });
			window.dispatchEvent(new CustomEvent('hmps:enco-peek'));
		});
		for (let m = 0; m < 40 && !ketahuan; m++) {
			await g.waitForTimeout(120);
			const s = await g.evaluate(lihat);
			if (!/Ciluuu?k|Ciluk|Sst|dua|Tutup|hilang|Mana|Hihi/.test(s.teks)) continue;
			await g.waitForTimeout(350);
			Object.assign(s, await g.evaluate(lihat), { teks: s.teks });
			if (hp) await g.touchscreen.tap(Math.min(380, Math.max(10, s.x)), s.y - s.t - 8);
			else await g.mouse.move(s.x + 4, s.y - s.t - 6, { steps: 4 });
			await g.waitForTimeout(350);
			const sesudah = await g.evaluate(lihat);
			ketahuan = /Ketahuan|ketemu|tahu aku|menang|Curang/.test(sesudah.teks);
			riwayat.push([s.teks, s.potong, sesudah.teks]);
			if (ketahuan) await g.screenshot({ path: `${S}/ciluk-${alat}-${i}-ketahuan.png` });
			break;
		}
	}
	cek(`${alat} ${u}: ketahuan saat didekati`, ketahuan, riwayat);
	cek(`${alat} ${u}: tanpa galat`, !g.galat.filter((x) => !/x\.png/.test(x)).length, g.galat.slice(0, 3));
	await g.context().close();
}));
if (!process.env.HANYA) cek(`${alat}: benar-benar bersembunyi di balik elemen`, nampak >= 4, nampak);
await tutup(b);
