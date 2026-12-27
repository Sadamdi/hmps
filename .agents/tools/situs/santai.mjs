/**
 * Yang dilakukan Enco sendiri tanpa diminta: node santai.mjs
 * Ilustrasi berganti gerak, diam bila gerak dikurangi, dan di dashboard ia baru jalan-jalan saat sepi lalu pulang. Perlu SESI (owner).
 */
import { A, buka, cek, hal, S, tutup } from './dasar.mjs';

const b = await buka();
const gambar = (g) => g.evaluate(() => [...document.querySelectorAll('img.enco-figure')].map((e) => e.src.split('/').pop()).join());
const pojok = () => {
	const d = document.querySelector('.eh');
	const [, x] = d?.style.transform.match(/translate3d\(([-\d.]+)px/) || [];
	return d ? { jauh: Math.round(innerWidth - (Number(x) + d.offsetWidth / 2)), bawah: Math.round(innerHeight - d.getBoundingClientRect().bottom) } : null;
};
await Promise.all([
	(async () => {
		const g = await hal(b, { tgl: '2026-10-07' });
		await g.goto(`${A}/berita`, { waitUntil: 'load' });
		await g.locator('.w-banner-enco').waitFor();
		await g.waitForTimeout(2500);
		const awal = await gambar(g);
		let kini = awal;
		for (let i = 0; i < 30 && kini === awal; i++) {
			await g.waitForTimeout(700);
			kini = await gambar(g);
		}
		cek('ilustrasi berganti gerak sendiri', kini !== awal, [awal, kini]);
		cek('tanpa letupan', (await g.locator('.enco-burst').count()) === 0);
		await g.screenshot({ path: `${S}/selingan.png` });
		cek('publik tanpa galat', !g.galat.length, g.galat.slice(0, 3));
	})(),
	(async () => {
		const g = await hal(b, { tgl: '2026-10-07', kalem: true });
		await g.goto(`${A}/berita`, { waitUntil: 'load' });
		await g.locator('.w-banner-enco').waitFor();
		await g.waitForTimeout(2500);
		// Hanya yang di kepala halaman: Enco lain baru dimuat belakangan dan bukan pergantian gerak
		const kepala = () => g.locator('.w-banner-enco').evaluate((e) => (e.matches('img') ? e : e.querySelector('img')).src.split('/').pop());
		const awal = await kepala();
		await g.waitForTimeout(14_000);
		const akhir = await kepala();
		cek('gerak dikurangi: tetap diam', akhir === awal, [awal, akhir]);
	})(),
	(async () => {
		const g = await hal(b, { akun: 'owner' });
		await g.goto(`${A}/dashboard`, { waitUntil: 'load' });
		await g.waitForSelector('.eh', { state: 'attached', timeout: 40_000 });
		await g.mouse.move(400, 400);
		await g.waitForTimeout(6000);
		const kerja = await g.evaluate(pojok);
		cek('dashboard: menetap di pojok saat dipakai', kerja?.jauh < 280, kerja);
		let pergi = null;
		for (let i = 0; i < 45 && !pergi; i++) {
			await g.waitForTimeout(1000);
			const p = await g.evaluate(pojok);
			if (p && (p.jauh > 330 || p.bawah > 120)) pergi = p;
		}
		cek('dashboard: jalan-jalan saat sepi', !!pergi, pergi);
		await g.waitForTimeout(1500);
		await g.screenshot({ path: `${S}/dashboard-sepi.png` });
		for (let i = 0; i < 8; i++) {
			await g.mouse.move(400 + i * 5, 420);
			await g.waitForTimeout(700);
		}
		const pulang = await g.evaluate(pojok);
		cek('dashboard: pulang begitu dipakai lagi', pulang?.jauh < 280 && pulang.bawah < 60, pulang);
		cek('dashboard tanpa galat', !g.galat.length, g.galat.slice(0, 3));
	})(),
]);
await tutup(b);
