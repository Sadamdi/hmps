/**
 * Kelancaran gerak Enco: gambar per detik dan tugas panjang (di atas 50 ms) selama 8 detik saat bebas dan saat jendela chat terbuka.
 *   node lancar.mjs pc|hp [halaman]      Jalankan sendirian; uji lain yang berjalan bersamaan menurunkan angkanya.
 */
import { A, buka, cek, hal, tutup } from './dasar.mjs';

const hp = process.argv[2] === 'hp';
const u = `/${process.argv[3] ?? 'berita'}`;
const b = await buka();
const g = await hal(b, { hp, jam: 10 });
const ukur = () =>
	g.evaluate(
		() =>
			new Promise((selesai) => {
				const panjang = [];
				const o = new PerformanceObserver((l) => l.getEntries().forEach((e) => panjang.push(Math.round(e.duration))));
				o.observe({ entryTypes: ['longtask'] });
				let n = 0;
				const mulai = performance.now();
				const f = (t) => {
					n++;
					if (t - mulai < 8000) return requestAnimationFrame(f);
					o.disconnect();
					selesai({ fps: Math.round((n * 1000) / (t - mulai)), panjang });
				};
				requestAnimationFrame(f);
			}),
	);
await g.goto(A + u, { waitUntil: 'load' });
await g.waitForSelector('.eh', { state: 'attached', timeout: 45_000 });
await g.waitForTimeout(6000);
const bebas = await ukur();
await g.click('.ai-chat-btn');
await g.waitForTimeout(3000);
const chat = await ukur();
for (const [nama, r] of Object.entries({ bebas, chat })) cek(`${process.argv[2]} ${u} ${nama} lancar`, r.fps >= 50 && r.panjang.every((x) => x < 120), r);
console.log('disimpan di perangkat:', await g.evaluate(() => `${Object.keys(localStorage).filter((k) => k.startsWith('hmps-enco')).reduce((n, k) => n + localStorage[k].length, 0)} huruf`));
await tutup(b);
