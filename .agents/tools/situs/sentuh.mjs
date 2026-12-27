/**
 * Yang harus bisa ditekan memang bisa ditekan: tombol menu HP, form masukan, dan orang di mode gedung.
 *   node .agents/tools/situs/sentuh.mjs            HP dan PC
 *   node .agents/tools/situs/sentuh.mjs hp|pc [menu|form|gedung]
 * Tombol "Kirim Masukan" harus menyala di pengaturan situs yang diuji.
 */
import { A, buka, cek, hal, S, tutup } from './dasar.mjs';

const mode = process.argv[2] ? [process.argv[2]] : ['hp', 'pc'];
const bagian = (nama) => !process.argv[3] || process.argv[3] === nama;
const b = await buka();
for (const m of mode) {
	const hp = m === 'hp';
	const g = await hal(b, { hp });

	if (hp && bagian('menu')) {
		await g.goto(`${A}/berita`, { waitUntil: 'networkidle' });
		const tombol = g.locator('[aria-label="Buka navigasi"]');
		await tombol.waitFor();
		const tengah = () => tombol.evaluate((e) => { const r = e.getBoundingClientRect(); return Math.round(r.top + r.height / 2 - innerHeight / 2); });
		cek('hp tombol menu tepat di tengah', Math.abs(await tengah()) <= 2, await tengah());
		const terbuka = () => g.locator('.events-mobile-nav a').first().isVisible();
		await tombol.tap();
		await g.waitForTimeout(3500);
		cek('hp menu masih terbuka 3,5 detik', await terbuka());
		await g.waitForTimeout(3500);
		cek('hp menu didiamkan: menutup sendiri', !(await terbuka()));
		await tombol.tap();
		await g.waitForTimeout(1200);
		// Menyentuh panel tanpa memilih menu
		await g.evaluate(() => document.querySelector('.events-mobile-nav > div').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
		await g.waitForTimeout(8000);
		cek('hp menu disentuh: tetap terbuka', await terbuka());
		await g.touchscreen.tap(60, 420);
		await g.waitForTimeout(1200);
		cek('hp ketuk di luar: menutup', !(await terbuka()));
	}

	if (bagian('form')) {
		await g.goto(`${A}/berita`, { waitUntil: 'load' });
		// Footer baru dimuat saat hampir terlihat
		const kirim = g.getByRole('button', { name: 'Kirim Masukan' }).first();
		for (let i = 0; i < 20 && !(await kirim.count()); i++) {
			await g.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
			await g.waitForTimeout(400);
		}
		await kirim.evaluate((e) => { e.scrollIntoView({ block: 'center' }); e.click(); });
		const form = g.getByRole('dialog', { name: 'Kirim masukan' });
		await form.waitFor();
		await g.waitForTimeout(2500);
		const tertutup = await form.evaluate((d) => {
			const r = d.getBoundingClientRect();
			const hasil = [];
			for (let x = r.left + 4; x < r.right - 4; x += 12) for (let y = r.top + 4; y < r.bottom - 4; y += 12) {
				const e = document.elementFromPoint(x, y);
				if (e && !d.contains(e)) hasil.push(`${Math.round(x)},${Math.round(y)} ${e.tagName}.${String(e.className).slice(0, 40)}`);
			}
			return hasil;
		});
		cek(`${m} form masukan tidak tertimpa apa pun`, !tertutup.length, tertutup.slice(0, 3));
		const y0 = await g.evaluate(() => scrollY);
		await g.mouse.move(5, 300);
		if (!hp) await g.mouse.wheel(0, 600);
		await g.waitForTimeout(300);
		cek(`${m} halaman di belakang form diam`, (await g.evaluate(() => scrollY)) === y0);
		await form.locator('input').first().fill('Uji');
		await g.screenshot({ path: `${S}/form-${m}.png` });
		await form.evaluate((d) => d.scrollTo(0, 420));
		await g.waitForTimeout(400);
		await g.screenshot({ path: `${S}/form-${m}-bawah.png` });
		await form.locator('input').first().focus();
		await g.keyboard.press('Escape');
		await g.waitForTimeout(300);
		cek(`${m} Escape menutup form, halaman bisa digulir lagi`, !(await form.count()) && (await g.evaluate(() => !document.documentElement.style.overflow && !document.getElementById('root').hasAttribute('inert'))));
	}

	if (bagian('gedung')) {
		await g.goto(`${A}/kelembagaan?tampilan=building#structure`, { waitUntil: 'networkidle' });
		const nama = await g.locator('.w-floors > .w-room').evaluateAll((l) => l.map((e) => e.getAttribute('aria-label')));
		for (let i = 0; i < nama.length; i++) {
			await g.locator('.w-floors > .w-room').nth(i).evaluate((e) => e.click());
			const ruang = g.locator('.w-room.is-open');
			await ruang.waitFor();
			await ruang.scrollIntoViewIfNeeded();
			// Lebar tiap orang baru pasti setelah semua fotonya termuat
			await g.waitForFunction(() => [...document.querySelectorAll('.w-room.is-open .w-crew img')].every((i) => i.complete && i.naturalWidth));
			await g.waitForTimeout(500);
			await ruang.evaluate((e) => e.scrollIntoView({ block: 'center' }));
			await g.waitForTimeout(300);
			const orang = await ruang.locator('button[data-person]').evaluateAll((l) => l.map((e) => { const r = e.getBoundingClientRect(); return { n: e.getAttribute('aria-label'), x: r.left + r.width / 2, y: r.top + Math.min(14, r.height * 0.12), w: Math.round(r.width) }; }));
			const luput = [];
			for (const o of orang) {
				if (hp) await g.touchscreen.tap(o.x, o.y);
				else await g.mouse.click(o.x, o.y);
				// Dua ketukan rapat dibaca ponsel sebagai ketuk ganda
				await g.waitForTimeout(hp ? 350 : 40);
				const papan = await g.locator('.w-nameplate b').textContent();
				if (!o.n.startsWith(papan)) luput.push(`${o.n} -> ${papan}`);
			}
			cek(`${m} ${nama[i]}: semua orang bisa ditekan`, orang.length && !luput.length, luput.length ? luput : `${orang.length} orang, jarak tersempit ${Math.min(...orang.map((o) => o.w))}px`);
			if (i === 1) await g.screenshot({ path: `${S}/gedung-${m}.png` });
			await g.getByRole('button', { name: 'Kembali ke gedung' }).evaluate((e) => e.click());
		}
	}
	cek(`${m} tanpa galat`, !g.galat.length, g.galat.slice(0, 4));
	await g.context().close();
}
await tutup(b);
