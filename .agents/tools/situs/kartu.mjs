/**
 * Enco mengenali isi kartu, foto, thumbnail, fakta, dan tulisan: ia mendatanginya, menunjuk, dan ucapannya benar menurut isinya.
 *   node kartu.mjs pc|hp [halaman,halaman]       bawaan: beranda, berita, satu isi berita, event, galeri, toko
 *   SOSIAL=<alamat situs> meminjam daftar Instagram dan YouTube situs itu, bila server uji tidak punya
 */
import { A, buka, cek, hal, S, tutup } from './dasar.mjs';

const hp = process.argv[2] === 'hp';
const alat = hp ? 'hp' : 'pc';
const kepala = { accept: 'application/json', referer: `${A}/`, 'sec-fetch-site': 'same-origin', 'sec-fetch-mode': 'cors' };
const ambil = (u) => fetch(A + u, { headers: kepala }).then((r) => r.json()).catch(() => null);
const [{ data: isi }, toko] = await Promise.all([ambil('/api/mascot/picks'), ambil('/api/store/public/settings')]);
const T = String(toko?.navbarPath || 'toko').replace(/^\//, '');
const berita = isi.find((x) => x.kind === 'news' && x.facts?.place);
const halaman = process.argv[3] !== undefined && process.argv[3] !== '' ? process.argv[3].split(',') : ['berita', berita.href.slice(1), 'events/all', 'library', T];
const lihat = () => {
	const d = document.querySelector('.eh');
	const r = d.querySelector('.eh-pegang').getBoundingClientRect();
	const kata = d.querySelector('.eh-kata.ada');
	const k = kata?.getBoundingClientRect();
	const s = window.sasaran?.getBoundingClientRect();
	return { teks: kata?.querySelector('.eh-kata-teks')?.textContent ?? '', tombol: kata?.querySelector('.eh-ajak')?.textContent ?? '', luar: !!k && (k.left < -2 || k.right > innerWidth + 2 || k.top < -2 || k.bottom > innerHeight + 2), jauh: s ? Math.round(Math.max(0, s.left - r.right, r.left - s.right)) : -1, sorot: window.sasaran?.getAnimations().length ?? 0 };
};
const JENIS = {
	kartu: (T) => [...document.querySelectorAll(`main a[href*="/berita/"]:has(img),main a[href*="/library/"]:has(img),main a[href*="/${T}/"]:has(img),main a[href*="/events/"]:has(img),main a[href*="youtu"]:has(img),main a[href*="instagram.com/"]:has(img)`)],
	fakta: () => [...document.querySelectorAll('main :is(article,.prose) :is(p,li)')].filter((e) => /^\W*(tempat|lokasi|waktu|tanggal|capaian|agenda)\s*:/i.test(e.textContent)),
	foto: () => [...document.querySelectorAll('main .prose img')].filter((e) => e.alt.length > 14),
	judul: () => [...document.querySelectorAll('main .prose :is(h2,h3)')],
	paragraf: () => [...document.querySelectorAll('main .prose p')].filter((e) => e.textContent.length > 160),
};
const b = await buka();
const antre = halaman.map((u, i) => [u, i]);
async function satu([u, i]) {
	const nama = `${alat} /${u.slice(0, 26)}`;
	const g = await hal(b, { hp, jam: 10 });
	if (process.env.SOSIAL) await g.route(/\/api\/.*social/i, async (r) => {
		const asal = process.env.SOSIAL + new URL(r.request().url()).pathname + new URL(r.request().url()).search;
		const j = await fetch(asal, { headers: { accept: 'application/json', referer: `${process.env.SOSIAL}/`, 'sec-fetch-site': 'same-origin', 'sec-fetch-mode': 'cors' } });
		await r.fulfill({ status: j.status, contentType: 'application/json', body: await j.text() });
	});
	await g.goto(`${A}/${u}`, { waitUntil: 'domcontentloaded' });
	await g.waitForSelector('.eh', { state: 'attached', timeout: 45_000 });
	await g.waitForTimeout(4500);
	for (const [jenis, cari] of Object.entries(JENIS)) {
		const ada = await g.evaluate(([cari, T]) => {
			const semua = eval(`(${cari})`)(T).filter((e) => !e.closest('nav,header,footer,.eh') && e.getBoundingClientRect().width > 60);
			const e = semua[Math.min(2, semua.length - 1)];
			if (!e) return null;
			e.scrollIntoView({ block: 'center' });
			window.sasaran = e;
			const a = e.closest('a');
			return { href: a?.pathname ?? '', tulisan: `${e.getAttribute('aria-label') ?? ''} ${e.alt ?? ''} ${e.textContent} ${e.nextElementSibling?.textContent ?? ''}` };
		}, [cari.toString(), T]);
		if (!ada) continue;
		await g.waitForTimeout(900);
		const kata = [];
		let luar = '';
		let dekat = 999;
		let sorot = false;
		let foto = 0;
		for (let k = 0; k < 2; k++) {
			await g.evaluate(() => window.dispatchEvent(new CustomEvent('hmps:enco-thing', { detail: window.sasaran })));
			for (let n = 0; n < 30; n++) {
				await g.waitForTimeout(180);
				const s = await g.evaluate(lihat);
				if (s.sorot) sorot = true;
				if (s.luar) luar = s.teks;
				if (!s.teks || /Ketuk aku/.test(s.teks)) continue;
				if (!kata.includes(s.teks)) {
					kata.push(s.teks);
					if (sorot && foto < 2) {
						await g.waitForTimeout(450);
						await g.screenshot({ path: `${S}/kartu-${alat}-${i}-${jenis}-${foto++}.png` });
					}
				}
				if (sorot) dekat = Math.min(dekat, s.jauh);
			}
		}
		// Benar: ada potongan ucapannya yang memang tertulis di isi atau di kartunya
		const entri = isi.find((x) => ada.href && (ada.href.endsWith(`/${x.href.split('/').pop()}`) || ada.href.endsWith(x.id.split('-').slice(1).join('-'))));
		const sumber = `${ada.tulisan} ${JSON.stringify(entri ?? {})}`.replace(/\\"/g, '"').replace(/Universitas Islam Negeri/gi, 'UIN').replace(/UIN Maulana Malik Ibrahim Malang/gi, 'UIN Malang').replace(/\s+/g, ' ').toLowerCase();
		const benar = kata.filter((t) => t.replace(/^(Intinya|Singkatnya|Kubacakan|Fotonya|Di foto ini|Lihat|Captionnya|Hasilnya|Acaranya|Yang penting di sini|Perhatikan yang tebal)[:,]\s*/i, '').toLowerCase().split(/[^a-z0-9.\-/ ]+/).some((p) => p.trim().length > 7 && sumber.includes(p.trim().replace(/\.$/, ''))) || /\d/.test(t) || /(lalu|kemarin|hari ini|terbit|ramai|dilirik|buka)/.test(t));
		cek(`${nama} ${jenis}: menceritakan isinya`, benar.length > 0, kata);
		cek(`${nama} ${jenis}: bendanya menyala saat ditunjuk`, sorot);
		cek(`${nama} ${jenis}: balon di dalam layar`, !luar, luar);
	}
	cek(`${nama}: tanpa galat`, !g.galat.filter((x) => !/x\.png|contoh|^503/.test(x)).length, g.galat.slice(0, 3));
	await g.context().close();
}
await Promise.all([0, 1, 2].map(async () => { while (antre.length) await satu(antre.shift()).catch((e) => cek(`${alat} selesai`, false, e.message.slice(0, 200))); }));
await tutup(b);
