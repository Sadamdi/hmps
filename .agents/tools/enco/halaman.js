// Panggung kosong berisi Enco 3D dari situs. Dibundel dan dibuka oleh studio.mjs.
import { Enco, muatEnco, POSE } from '../../../client/src/revamp/mascot/model.js';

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

// ---- Bingkai game lari: tiap bingkai satu pose tetap, dilihat hampir dari samping
const TAU = Math.PI * 2;
let langkahLari = 0;
POSE.gLari = () => {
	const p = langkahLari * TAU,
		kaki = (f) => {
			const k = Math.sin(f), naik = Math.max(0, Math.cos(f));
			return [0, 0.05 + naik * 0.24, k * 0.42, -k * 0.85 + naik * 0.55];
		},
		tangan = (f) => {
			const k = Math.sin(f);
			return [0.34, -0.14 + Math.max(0, k) * 0.16, 0.08 + k * 0.30, -0.5 * k, 0.25, 0, 0.9];
		};
	return {
		pinggul: [0, -0.03 + Math.abs(Math.cos(p)) * 0.07, 0, 0.12, Math.sin(p) * 0.12, 0],
		dada: [0.2, -Math.sin(p) * 0.2, 0],
		kepala: [-0.2, Math.sin(p) * 0.04, 0],
		KL: kaki(p), KR: kaki(p + Math.PI), L: tangan(p + Math.PI), R: tangan(p),
		muka: [0.25, 0.3], ekor: [0.35 + Math.abs(Math.cos(p)) * 0.15, 0],
	};
};
POSE.gLompat = () => ({ L: [0.40, 0.24, 0.12, 0, 0, 0.2, 0.6], R: [0.36, -0.06, -0.20, 0, 0, 0, 0.8], KL: [0, 0.30, 0.26, 0.2], KR: [0, 0.10, -0.22, 0.7], dada: [0.08, 0.1, 0], kepala: [-0.24, 0, 0], muka: [0.5, 0.6], ekor: [0.5, 0] });
POSE.gTurun = () => ({ L: [0.46, 0.18, 0, 0, 0, 0.2, 0], R: [0.46, 0.18, 0, 0, 0, 0.2, 0], KL: [0.02, 0.12, 0.16, -0.2], KR: [0.02, 0.18, -0.02, 0.2], dada: [0.1, 0, 0], kepala: [0.06, 0, 0], muka: [0.1, 0.5], ekor: [0.7, 0] });
POSE.gLuncur = (t) => ({ putar: [-0.95, 0, 0], geser: [0, 0.35, 0], L: [0.38, 0.06, -0.26, 0, 0, 0, 0.3], R: [0.40, 0.18 + Math.sin(t * 9) * 0.05, 0.1, 0, 0, 0.2, 0.2], KL: [0.04, 0.08, 0.16, 0.1], KR: [0.04, 0.22, 0.04, 0.5], kepala: [0.55, 0, 0], muka: [0.6, 0.4], ekor: [0.2, 0] });
POSE.gKena = () => ({ L: [0.44, 0.16, 0.06, 0, 0, 0.4, 0], R: [0.44, 0.10, 0.16, 0, 0, 0.4, 0], putar: [-0.35, 0, 0], KL: [0.05, 0.16, 0.26, 0], KR: [0.05, 0.04, 0.10, 0], kepala: [-0.2, 0, 0.2], muka: [0, 1], geser: [0, 0.05, 0] });
/** daftar: [pose, saat, arah]; topi: nama topi atau null. */
window.bingkaiLari = (daftar, topi) => {
	enco.topi(topi || null);
	return daftar.map(([pose, saat, arah]) => {
		siap(null, arah);
		langkahLari = saat;
		enco.pose(pose, 1);
		maju(pose === 'gLari' ? 0.7 : saat || 0.7);
		return potret();
	});
};
document.title = 'siap';
