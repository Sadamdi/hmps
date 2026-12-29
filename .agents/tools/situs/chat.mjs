/**
 * Memeriksa Enco di jendela chat: logonya, masuk ke tombol, duduk di tepi jendela, membaca ketikan, bekerja di dalam
 * obrolan, menunjukkan jawaban, lalu pulang ke tombolnya. Jawabannya ditiru di peramban, jadi AI tidak dipanggil.
 *   node chat.mjs pc|hp [halaman,halaman]      misalnya: node chat.mjs hp ,berita,dashboard
 */
import { A, buka, cek, hal, S, tutup } from './dasar.mjs';

const hp = process.argv[2] === 'hp';
const alat = hp ? 'hp' : 'pc';
const halaman = (process.argv[3] ?? '').split(',').map((u) => `/${u}`);
const b = await buka();

const lihat = () => {
	const kotak = (e) => {
		const r = e?.getBoundingClientRect();
		return r?.width ? [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)] : null;
	};
	const d = document.querySelector('.eh');
	const kata = d.querySelector('.eh-kata');
	return {
		badan: kotak(d.querySelector('.eh-pegang')),
		rumah: d.classList.contains('rumah'),
		tamu: d.classList.contains('tamu'),
		di: document.querySelector('[data-enco-inside]')?.classList.contains('ai-chat-btn') ? 'ai-chat-btn' : '',
		kursi: document.querySelector('[data-enco-inside]')?.getAttribute('data-enco-seat') ?? '',
		panel: kotak(document.querySelector('[data-chat-panel]')),
		kerja: !!document.querySelector('[data-enco-seat="work"]'),
		teks: kata.classList.contains('ada') ? kata.querySelector('.eh-kata-teks')?.textContent : '',
		pilihan: kata.classList.contains('ada') ? [...kata.querySelectorAll('.eh-ajak')].map((x) => x.textContent) : [],
		isian: document.querySelector('[data-chat-input]')?.value ?? null,
	};
};
const tunggu = async (g, syarat, ms = 7000) => {
	const sampai = Date.now() + ms;
	let r;
	do {
		r = await g.evaluate(lihat);
		if (syarat(r)) return r;
		await g.waitForTimeout(80);
	} while (Date.now() < sampai);
	return { ...r, habis: true };
};
/** Duduk di tepi atas jendela, atau di bingkai kepala jendelanya bila di atas tidak ada ruang. */
const duduk = (r) => r.panel && (r.kursi === 'head' || Math.abs(r.badan[3] - r.panel[1]) < 26 && r.badan[0] > r.panel[0] - 30 && r.badan[2] < r.panel[2] + 30);

await Promise.all(
	halaman.map(async (u, i) => {
		const nama = `${alat} ${u}`;
		const g = await hal(b, { hp, jam: 10, akun: u.includes('dashboard') ? 'owner' : undefined });
		await g.addInitScript(() => {
			const asli = window.fetch;
			const JAWAB = 'Ada **tiga berita** terbaru minggu ini:\n\n• **Juara robot**: tim kampus menang\n• **Kelas baru**: dibuka [di sini](/berita)\n\n1. Buka *Media*\n2. Pilih `Berita`\n\nBaca **"Sabet Juara 1"**?\n\n### Biaya\n| Barang | Harga | Keterangan |\n|:--|--:|:-:|\n| Kaos lengan panjang | Rp 95.000 | ukuran S sampai XXL |\n| Stiker | Rp 9.000 | A5 |\n\n- [x] Daftar\n- [ ] Bayar\n  - lewat transfer\n\n> [!TIP]\n> Datang lebih awal.\n\n```bash\nnpm run dev -- --host 0.0.0.0 --port 5000 --open /berita/terbaru\n```\n\nRumus: $x^2 \\leq 10$. Lihat https://uin-malang.ac.id/berita';
			const tunda = (ms) => new Promise((r) => setTimeout(r, ms));
			window.fetch = (url, opsi) => {
				if (/\/chat\/uji\//.test(String(url))) return Promise.resolve(Response.json({ messages: window.dijawab ? [{ role: 'user', content: 'berita terbaru' }, { role: 'assistant', content: JAWAB }] : [] }));
				if (!/\/chat[^?]*\/message$/.test(String(url)) || opsi?.method !== 'POST') return asli(url, opsi);
				const kirim = (e, d) => new TextEncoder().encode(`event: ${e}\ndata: ${JSON.stringify(d)}\n\n`);
				const isi = new ReadableStream({
					async start(c) {
						await tunda(2600);
						c.enqueue(kirim('step', { step: { id: 'a', label: 'Mencari berita', status: 'running' } }));
						await tunda(2600);
						c.enqueue(kirim('step', { step: { id: 'b', label: 'Menulis jawaban', status: 'running' } }));
						await tunda(1800);
						if (window.gagalkan) c.enqueue(kirim('error', { message: 'uji gagal' }));
						else window.dijawab = true, c.enqueue(kirim('done', { chat: { _id: 'uji', messages: [{ role: 'assistant', content: JAWAB }] } }));
						c.close();
					},
				});
				return Promise.resolve(new Response(isi, { headers: { 'Content-Type': 'text/event-stream' } }));
			};
		});
		await g.goto(A + u, { waitUntil: 'load' });
		await g.waitForSelector('.eh', { state: 'attached', timeout: 45_000 });
		await g.waitForSelector('.ai-chat-btn');
		await g.waitForTimeout(2600);
		const foto = (n) => g.screenshot({ path: `${S}/chat-${alat}-${i}-${n}.png` });
		await foto('0-logo');

		// Enco masuk ke tombolnya
		for (let k = 0; k < 4 && !(await g.evaluate(lihat)).rumah; k++) {
			await g.evaluate(() => dispatchEvent(new CustomEvent('hmps:enco-perch', { detail: 'rumah' })));
			await tunggu(g, (r) => r.rumah, 2600);
		}
		const masuk = await g.evaluate(lihat);
		cek(`${nama} masuk ke tombol chat`, masuk.rumah && masuk.di === 'ai-chat-btn', masuk.di);
		await g.waitForTimeout(900);
		await foto('1-rumah');

		// Tombolnya tetap tombol: ditekan, jendela terbuka dan ia melompat keluar
		await g.click('.ai-chat-btn');
		const naik = await tunggu(g, (r) => duduk(r) && r.tamu);
		cek(`${nama} duduk di jendela chat`, !naik.habis, naik);
		await g.waitForTimeout(700);
		await foto('2-duduk');

		await g.click('[data-chat-input]');
		await g.type('[data-chat-input]', 'apa berita terbaru minggu ini', { delay: 45 });
		await g.waitForTimeout(500);
		await foto('3-mengetik');
		await g.fill('[data-chat-input]', 'coba joget dulu, lalu cari berita terbaru');
		await g.click('[data-chat-send]');
		await g.waitForTimeout(420);
		await foto('4-kirim');
		const kerja = await tunggu(g, (r) => r.kursi === 'work', 9000);
		cek(`${nama} masuk ke obrolan dan bekerja`, !kerja.habis, kerja);
		await g.waitForTimeout(700);
		await foto('5-bekerja');
		const jawab = await tunggu(g, (r) => !r.kerja && duduk(r), 11_000);
		cek(`${nama} keluar menunjukkan jawaban`, !jawab.habis, jawab);
		await g.waitForTimeout(500);
		await foto('6-jawaban');
		const bentuk = await g.evaluate(() => {
			const p = document.querySelector('[data-chat-panel]');
			const isi = p.querySelector('table')?.closest('.space-y-2');
			return { tebal: isi?.querySelectorAll('strong').length, butir: isi?.querySelectorAll('ul li').length, nomor: isi?.querySelectorAll('ol li').length, miring: isi?.querySelectorAll('em').length, kode: isi?.querySelectorAll('code').length, tautan: isi?.querySelector('a')?.getAttribute('href'), tabel: isi?.querySelectorAll('tbody td').length, centang: isi?.querySelectorAll('[role="img"][aria-label]').length, salin: isi?.querySelectorAll('pre').length, kutip: isi?.querySelectorAll('blockquote').length, lebar: !!isi && isi.getBoundingClientRect().right > p.getBoundingClientRect().right, mentah: /\*\*|•|`|\]\(|\|---?|\$|\[x\]|###/.test(isi?.textContent ?? '**'), luber: !!isi && isi.scrollWidth > isi.clientWidth + 1 };
		});
		for (const [n, cari] of [['8', 'table'], ['9', 'pre']]) {
			await g.evaluate((c) => document.querySelector(`[data-chat-panel] ${c}`)?.scrollIntoView({ block: 'center' }), cari);
			await g.waitForTimeout(250);
			await foto(`${n}-format`);
		}
		cek(`${nama} jawaban tampil berformat`, bentuk.tebal === 4 && bentuk.butir === 5 && bentuk.nomor === 2 && bentuk.miring === 1 && bentuk.kode === 2 && bentuk.tabel === 6 && bentuk.centang === 2 && bentuk.salin === 1 && bentuk.kutip === 1 && !bentuk.lebar && bentuk.tautan === '/berita' && !bentuk.mentah && !bentuk.luber, bentuk);

		await g.evaluate(() => (window.gagalkan = true));
		await g.fill('[data-chat-input]', 'namaku Rani');
		await g.click('[data-chat-send]');
		const kenal = await tunggu(g, (r) => /Rani/.test(r.teks), 6000);
		cek(`${nama} mengenali nama dari chat`, !kenal.habis, kenal.teks);
		const gagal = await tunggu(g, (r) => /tersandung/.test(r.teks), 12_000);
		cek(`${nama} menanggapi galat`, !gagal.habis, gagal.teks);
		await foto('7-galat');

		// Tutup: kembali ke tombolnya
		await g.waitForTimeout(400);
		await g.click('.ai-chat-btn');
		const pulang = await tunggu(g, (r) => r.rumah && r.di === 'ai-chat-btn' && !r.tamu, 6000);
		cek(`${nama} pulang ke tombol chat`, !pulang.habis, pulang);
		const lepas = await tunggu(g, (r) => !r.rumah, 45_000);
		cek(`${nama} keluar sendiri dari tombol`, !lepas.habis);
		cek(`${nama} tanpa galat`, !g.galat.length, g.galat.slice(0, 4));
	}),
);
await tutup(b);
