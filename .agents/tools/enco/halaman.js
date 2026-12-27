// Panggung kosong berisi Enco 3D dari situs. Dibundel dan dibuka oleh studio.mjs.
import { Enco, muatEnco } from '../../../client/src/revamp/mascot/model.js';

const aset = await muatEnco({ model: 'enco.glb', logo: 'shoulder-logo.webp', punggung: 'back-print.webp', benda: 'props.glb' });
const kanvas = document.createElement('canvas');
document.body.append(kanvas);
const enco = new Enco(kanvas, { aset, rasio: 1 });
await enco.siapkanBenda();
const potret = () => (enco.gambar(), kanvas.toDataURL('image/png'));
const maju = (detik, langkah = 0.02) => { for (let t = 0; t < detik; t += langkah) enco.langkah(langkah); };
const siap = (benda, arah) => {
	enco.ukuran(960, 960, { lebar: 5.6, bawah: 0.5 });
	enco.pose('diam', 1);
	enco.benda(benda || null);
	enco.arahMau = arah;
	enco.lirikMau = [0, 0];
	enco.kedipLagi = 99;
	maju(1.6);
};

window.topi = (nama) => enco.topi(nama);
/** Beberapa saat dari satu pose, untuk melihat bentuknya. */
window.lihat = (pose, benda, arah, saat) => {
	siap(benda, arah);
	enco.pose(pose, 1);
	let kini = 0;
	return saat.map((t) => (maju(t - kini), (kini = t), potret()));
};
/** Gerak yang berulang sendiri: direkam lebih panjang, susun.py mencari putaran yang sambungannya paling mulus. */
window.rekam = (pose, benda, arah, fps, mulai, lama) => {
	siap(benda, arah);
	enco.pose(pose, 1);
	// Kedip dijatuhkan di awal rekaman, tidak di sambungannya
	enco.kedipLagi = mulai + 0.7;
	const hasil = [];
	for (let f = 0; f < Math.round((mulai + lama) * fps); f++) {
		for (let i = 0; i < 6; i++) enco.langkah(1 / (fps * 6));
		if (f < mulai * fps) continue;
		if (enco.kedipLagi < 0.3 && enco.kedipLagi > 0 && hasil.length > 6) enco.kedipLagi = 9;
		hasil.push(potret());
	}
	return hasil;
};
/** Gerak sekali jalan: berdiri, melakukannya, lalu kembali berdiri. Sambungannya selalu mulus. */
window.siklus = (pose, benda, arah, fps, tahan, jeda) => {
	siap(benda, arah);
	const hasil = [];
	enco.pose(pose, 1);
	for (let f = 0; f < Math.round((tahan + jeda) * fps); f++) {
		if (f === Math.round(tahan * fps)) {
			enco.pose('diam', 1);
			enco.kedipLagi = 0.25;
		}
		hasil.push(potret());
		for (let i = 0; i < 6; i++) enco.langkah(1 / (fps * 6));
	}
	return hasil;
};
window.berdiri = () => (siap(null, 0), potret());
/** Delapan bingkai satu putaran langkah kaki, menghadap ke kanan. */
window.jalan = () => {
	siap(null, 1.1);
	enco.jalanMau = 1;
	for (let i = 0; i < 160; i++) {
		enco.fase += 0.02;
		enco.langkah(0.02);
	}
	const hasil = [];
	for (let k = 0; k < 8; k++) {
		const batas = Math.ceil(enco.fase) + k / 8 - 1e-6;
		while (enco.fase < batas) {
			enco.fase += 1 / 64;
			enco.langkah(1 / 64 / 1.6);
		}
		hasil.push(potret());
	}
	enco.jalanMau = 0;
	return hasil;
};
document.title = 'siap';
