/**
 * Memeriksa Enco di halaman mana pun: bisa menaiki hiasan yang bergerak, dan menjawab saat ditekan dan ditahan.
 *   node interaksi.mjs pc|hp [halaman,halaman]      misalnya: node interaksi.mjs hp ,berita,EncoderStore,dashboard
 *   node interaksi.mjs pc berita babak            menjalankan semua jenis obrolan dan permainan satu per satu
 *   node interaksi.mjs pc prodi benda             mendatangi tiap benda yang dikenali di halaman (video, tag, foto, beasiswa)
 * Halaman kosong berarti beranda. Jalankan setiap ada halaman baru, komponen melayang baru, atau perubahan di client/src/revamp/mascot.
 */
import { A, buka, cek, hal, S, tutup } from './dasar.mjs';

const hp = process.argv[2] === 'hp';
const alat = hp ? 'hp' : 'pc';
const halaman = (process.argv[3] ?? ',berita').split(',').map((u) => `/${u}`);
const b = await buka();

/** Keadaan Enco dan tombol chat sekarang. */
const lihat = () => {
	const d = document.querySelector('.eh');
	const kotak = (e) => {
		const r = e?.getBoundingClientRect();
		return r?.width ? [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)] : null;
	};
	const kata = d.querySelector('.eh-kata');
	const ada = kata.classList.contains('ada');
	const k = ada ? kata.getBoundingClientRect() : null;
	const chat = document.querySelector('.ai-chat-btn');
	return {
		badan: kotak(d.querySelector('.eh-pegang')),
		teks: ada ? kata.querySelector('.eh-kata-teks')?.textContent : '',
		pilihan: ada ? [...kata.querySelectorAll('.eh-ajak')].map((x) => x.textContent) : [],
		keluar: k ? k.left < -2 || k.right > innerWidth + 2 || k.top < -2 || k.bottom > innerHeight + 2 : false,
		chat: kotak(chat),
		chatTampil: !!chat && Number(getComputedStyle(chat).opacity) > 0.9,
		jendelaChat: !!document.querySelector('[data-chat-panel]'),
	};
};
const tunggu = async (g, syarat, ms = 6000) => {
	const sampai = Date.now() + ms;
	let r;
	do {
		r = await g.evaluate(lihat);
		if (syarat(r)) return r;
		await g.waitForTimeout(150);
	} while (Date.now() < sampai);
	return r;
};
/** Ditekan di tempatnya sekarang, seperti jari pengunjung. */
const ketuk = async (g) => {
	const [kiri, atas, kanan, bawah] = (await g.evaluate(lihat)).badan;
	const x = (kiri + kanan) / 2;
	const y = atas + (bawah - atas) * 0.45;
	if (hp) await g.touchscreen.tap(x, y);
	else await g.mouse.click(x, y);
};
const tumpuk = (p, q) => p && q && p[0] < q[2] - 4 && p[2] > q[0] + 4 && p[1] < q[3] - 4 && p[3] > q[1] + 4;

/** Menaiki satu hiasan bergerak dan memastikan ia ikut terbawa; null bila tidak ada yang lapang. */
async function naikHiasan(g, i) {
	const hias = await g.$$('[class*="animate-"]:not(header *, .eh *, .fixed *), [data-enco-perch]');
	for (const el of hias.slice(0, 10)) {
		const r = await el.boundingBox();
		if (!r || r.width < 60 || r.height < 34 || r.width > 500) continue;
		await el.evaluate((e) => scrollTo(0, scrollY + e.getBoundingClientRect().top - innerHeight * 0.55));
		await g.waitForTimeout(1300);
		// Selagi terbang ia tidak menerima perintah, jadi disuruh sampai tiga kali
		for (let k = 0; k < 3; k++) {
			await el.evaluate((e) => dispatchEvent(new CustomEvent('hmps:enco-perch', { detail: { kind: '', el: e } })));
			await g.waitForTimeout(1300);
		}
		const ukur = () =>
			el.evaluate((e) => {
				const d = document.querySelector('.eh-pegang').getBoundingClientRect();
				const k = e.getBoundingClientRect();
				return { kaki: d.bottom, tengah: (d.left + d.right) / 2, r: [k.left, k.top, k.right, k.bottom] };
			});
		const p = await ukur();
		await g.waitForTimeout(900);
		const q = await ukur();
		const pas = (k) => k.tengah > k.r[0] - 8 && k.tengah < k.r[2] + 8 && k.kaki > k.r[1] - 14 && k.kaki < k.r[1] + (k.r[3] - k.r[1]) * 0.5;
		if (pas(p) && pas(q)) {
			await g.screenshot({ path: `${S}/interaksi-${alat}-${i}-naik.png` });
			return { hias: hias.length, naik: true };
		}
	}
	return { hias: hias.length, naik: false };
}

/** Semua babak di play.ts dijalankan bergantian; tombol pertamanya ditekan dan Enco dikejar di permainan yang memintanya. */
async function semuaBabak(g, nama, i) {
	const daftar = 'react page feeling choice recall guide riddle quiz puzzle suit coin dice number charade chase hide fast statue order story joke pantun fact thing name self compliment breath fortune study magic watch reflex cups grid tug photo feed lullaby'.split(' ');
	const diam = [];
	const luar = [];
	for (const babak of daftar) {
		const dulu = (await g.evaluate(lihat)).teks;
		await g.evaluate((x) => dispatchEvent(new CustomEvent('hmps:enco-play', { detail: x })), babak);
		const r = await tunggu(g, (x) => x.teks && x.teks !== dulu, 4500);
		if (!r.teks || r.teks === dulu) {
			// Hanya ada bila syaratnya terpenuhi: pernah menjawab, ada kartu yang terlihat, dan boleh berpindah tempat
			if (!['recall', 'guide', 'thing', 'name', 'self', ...(nama.includes('dashboard') ? ['chase', 'hide'] : [])].includes(babak)) diam.push(babak);
			continue;
		}
		await g.waitForTimeout(400);
		const s = await g.evaluate(lihat);
		if (s.keluar) luar.push(babak);
		if (['charade', 'suit', 'order', 'quiz', 'grid', 'name', 'thing'].includes(babak)) await g.screenshot({ path: `${S}/babak-${alat}-${i}-${babak}.png` });
		if (['chase', 'hide', 'fast'].includes(babak)) {
			await g.waitForTimeout(babak === 'hide' ? 4500 : 1500);
			await g.screenshot({ path: `${S}/babak-${alat}-${i}-${babak}.png` });
			for (let k = 0; k < 4; k++) {
				await ketuk(g);
				await g.waitForTimeout(babak === 'fast' ? 150 : 1100);
			}
		} else if (s.pilihan.length && babak !== 'guide') {
			await g.evaluate(() => document.querySelector('.eh-kata.ada .eh-ajak')?.click());
			await g.waitForTimeout(500);
		}
	}
	cek(`${nama} semua babak menjawab`, !diam.length, diam.join(' '));
	cek(`${nama} semua balon di dalam layar`, !luar.length, luar.join(' '));
}

/** Menggulir halaman dan mendatangi tiap jenis benda yang dikenali Enco, satu kali per jenis. */
async function semuaBenda(g, nama, i) {
	const kenal = new Set();
	const salah = [];
	const tinggi = await g.evaluate(() => document.documentElement.scrollHeight - innerHeight);
	for (let k = 0; k < 7; k++) {
		await g.evaluate((y) => scrollTo(0, y), (tinggi * k) / 6);
		await g.waitForTimeout(900);
		await g.evaluate(() => dispatchEvent(new CustomEvent('hmps:enco-thing', { detail: '?' })));
		const ada = (await g.evaluate(() => document.documentElement.dataset.encoThings || '')).split(' ').filter((x) => x && !kenal.has(x));
		for (const jenis of ada.slice(0, 3)) {
			kenal.add(jenis);
			await g.evaluate((x) => dispatchEvent(new CustomEvent('hmps:enco-thing', { detail: x })), jenis);
			await g.waitForTimeout(3600);
			const s = await g.evaluate(lihat);
			if (!s.badan || s.keluar) salah.push(jenis);
			await g.screenshot({ path: `${S}/benda-${alat}-${i}-${jenis}.png` });
		}
	}
	console.log('kenal', nama, [...kenal].join(' ') || '(tidak ada)');
	cek(`${nama} Enco tetap di layar saat mendatangi benda`, !salah.length, salah.join(' '));
}

await Promise.all(
	halaman.map(async (u, i) => {
		const nama = `${alat} ${u}`;
		const g = await hal(b, { hp, jam: 10, akun: u.includes('dashboard') ? 'owner' : undefined });
		await g.goto(A + u, { waitUntil: 'load' });
		await g.waitForSelector('.eh', { state: 'attached', timeout: 45_000 });
		await g.waitForTimeout(3000);

		if (process.argv[4] === 'benda') {
			await semuaBenda(g, nama, i);
			return cek(`${nama} tanpa galat`, !g.galat.length, g.galat.slice(0, 4));
		}
		if (process.argv[4] === 'babak') {
			await semuaBabak(g, nama, i);
			return cek(`${nama} tanpa galat`, !g.galat.length, g.galat.slice(0, 4));
		}
		if (!u.includes('dashboard')) {
			const { hias, naik } = await naikHiasan(g, i);
			if (hias) console.log(naik ? 'ok   ' : 'penuh', `${nama} menaiki hiasan bergerak`, naik ? '' : `(${hias} hiasan, tidak ada yang lapang)`);
		}

		await g.evaluate(() => scrollTo(0, 0));
		await g.waitForTimeout(2500);
		const kata = new Set();
		let pilih = 0;
		let keluar = 0;
		let dijawab = 0;
		for (let k = 0; k < 7; k++) {
			// Di dalam tombol chat, ketukan memang milik tombolnya: tunggu ia keluar
			await g.waitForSelector('.eh:not(.rumah):not(.lintas)', { state: 'attached', timeout: 30_000 }).catch(() => {});
			const dulu = (await g.evaluate(lihat)).teks;
			const sebelum = await g.evaluate(() => document.querySelector('.eh').className);
			await ketuk(g);
			const r = await tunggu(g, (x) => x.teks && x.teks !== dulu, 5000);
			if (!r.teks || r.teks === dulu) continue;
			kata.add(r.teks);
			dijawab++;
			if (r.jendelaChat) cek(`${nama} menekan Enco tidak membuka chat`, false, sebelum);
			await g.waitForTimeout(420);
			const s = await g.evaluate(lihat);
			if (s.keluar) keluar++;
			if (k === 2 || s.pilihan.length === 3) await g.screenshot({ path: `${S}/interaksi-${alat}-${i}-ketuk.png` });
			if (s.pilihan.length) {
				pilih++;
				await g.evaluate(() => document.querySelector('.eh-kata.ada .eh-ajak:last-of-type')?.click());
				const j = await tunggu(g, (x) => x.teks && x.teks !== s.teks, 4000);
				if (j.teks && j.teks !== s.teks) kata.add(j.teks);
			}
			await g.waitForTimeout(1500);
		}
		cek(`${nama} menjawab saat ditekan`, dijawab >= 5 && kata.size >= 5, { dijawab, kalimat: kata.size, denganPilihan: pilih });
		cek(`${nama} balon kata di dalam layar`, keluar === 0, String(keluar));

		if (!hp) {
			const [kiri, atas, kanan, bawah] = (await g.evaluate(lihat)).badan;
			await g.mouse.move((kiri + kanan) / 2, (atas + bawah) / 2);
			await g.mouse.down();
			await g.waitForTimeout(900);
			const t = await g.evaluate(lihat);
			await g.mouse.up();
			await g.mouse.move(5, 300);
			console.log(t.teks ? 'ok   ' : 'lewat', `${nama} ditahan`, t.teks);
		}

		await g.waitForTimeout(2500);
		const t = await g.evaluate(lihat);
		if (t.chat) {
			cek(`${nama} tombol chat selalu tampil`, t.chatTampil);
			cek(`${nama} Enco tidak menetap di atas tombol chat`, !tumpuk(t.badan, t.chat), t);
		}
		cek(`${nama} tanpa galat`, !g.galat.length, g.galat.slice(0, 4));
	}),
);
await tutup(b);
