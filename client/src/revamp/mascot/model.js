// Tubuh Enco: rangka asli dari berkas perancangnya, digerakkan di browser. Antarmuka bertipe ada di model.d.ts.
// Enco hidup: rangka asli dari maskot-ti.blend, digerakkan di browser.
// Bentuk, warna, dan baju tidak diubah; berkas ini hanya memutar tulang, menutup kelopak, dan membuka paruh.
import { Kepala } from './topi.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
// Versi JavaScript murni: situs dan bingkai yang melarang WebAssembly tetap bisa menampilkan Enco
import { createDecoder } from './decoder.js';
import { Alat, TENDANG } from './props.js';
const V = THREE.Vector3,
	Q = THREE.Quaternion,
	E = THREE.Euler;
const TAU = Math.PI * 2,
	jepit = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)),
	campur = (a, b, t) => a + (b - a) * t;
const halus = t => {
	t = jepit(t);
	return t * t * (3 - 2 * t);
};

// Satu pose = angka-angka ini. L/R: tangan relatif bahu [keluar, atas, depan, putar x, y, z, kepal]; KL/KR: kaki [keluar, atas, depan, tekuk].
const DIAM = {
	pinggul: [0, 0, 0, 0, 0, 0],
	dada: [0, 0, 0],
	kepala: [0, 0, 0],
	L: [.27, -.40, .07, 0, 0, 0, .35],
	R: [.27, -.40, .07, 0, 0, 0, .35],
	KL: [0, 0, 0, 0],
	KR: [0, 0, 0, 0],
	muka: [0, 0],
	ekor: [0, 0],
	putar: [0, 0, 0],
	geser: [0, 0, 0]
};
const URUT = Object.keys(DIAM),
	LETAK = {};
let N = 0;
for (const k of URUT) {
	LETAK[k] = N;
	N += DIAM[k].length;
}
const s = Math.sin,
	c = Math.cos;

// Pose sebagai fungsi waktu t (detik sejak pose mulai). Yang tidak ditulis memakai DIAM.
export const POSE = {
	diam: t => ({
		kepala: [0, s(t * .5) * .1, s(t * .37) * .03],
		dada: [0, 0, s(t * .6) * .015]
	}),
	lambai: t => ({
		R: [.36, .22 + s(t * 9) * .02, .14, 0, 0, .35 + s(t * 9) * .5, 0],
		kepala: [-.05, -.08, .12 + s(t * 4.5) * .05],
		dada: [0, .1, -.05],
		pinggul: [.03, 0, 0, 0, 0, -.03]
	}),
	halo: t => ({
		L: [.40, .20, .14, 0, 0, .3 + s(t * 10) * .45, 0],
		R: [.40, .20, .14, 0, 0, .3 - s(t * 10) * .45, 0],
		kepala: [-.1, 0, s(t * 5) * .1],
		muka: [.0, .5],
		geser: [0, Math.abs(s(t * 5)) * .06, 0]
	}),
	pikir: t => ({
		R: [-.20, -.04, .40, -.5, .6, .2, .8],
		L: [-.02, -.28, .36, 0, .9, 0, .5],
		kepala: [-.10, .25, .14 + s(t * 1.2) * .03],
		dada: [0, .08, 0]
	}),
	bingung: t => ({
		kepala: [.02, -.12 + s(t * .8) * .06, -.30 + s(t * 1.7) * .03],
		R: [.12, .30, .10, 0, .3, .5, .55],
		L: [.27, -.40, .05, 0, 0, 0, .4],
		dada: [0, 0, .05]
	}),
	angkatBahu: t => ({
		L: [.42, -.12, .22, -1.3, 0, .2, 0],
		R: [.42, -.12, .22, -1.3, 0, .2, 0],
		kepala: [.03, 0, .2 + s(t * 2) * .04],
		dada: [-.05, 0, 0]
	}),
	kaget: t => ({
		L: [.40, .22, .16, 0, 0, .5, 0],
		R: [.40, .22, .16, 0, 0, .5, 0],
		kepala: [-.2, 0, 0],
		dada: [-.12, 0, 0],
		muka: [-.0, 1],
		geser: [0, Math.max(0, .22 * s(Math.min(t * 7, Math.PI))), 0]
	}),
	sorak: t => {
		const l = Math.abs(s(t * 5.2));
		return {
			L: [.38, .32, .02, 0, 0, .25 + s(t * 10) * .2, .9],
			R: [.38, .32, .02, 0, 0, .25 - s(t * 10) * .2, .9],
			kepala: [-.16, s(t * 5.2) * .12, 0],
			muka: [.75, .8],
			geser: [0, l * .3, 0],
			pinggul: [0, -.05 * (1 - l), 0, 0, 0, 0],
			KL: [0, 0, -.1 * l, .6 * l],
			KR: [0, 0, -.1 * l, .6 * l],
			ekor: [.3 * l, 0]
		};
	},
	joget: t => {
		const b = t * 5.4,
			k = s(b),
			a = s(b * .5) > 0;
		return {
			pinggul: [k * .09, -.05 - Math.abs(c(b)) * .05, 0, 0, k * .2, k * .1],
			dada: [0, -k * .18, -k * .12],
			kepala: [Math.abs(k) * .12, k * .16, k * .16],
			L: a ? [.42, .20 + k * .1, .08, 0, 0, .3, .9] : [.14, -.12, .34, 0, .8, 0, .9],
			R: a ? [.14, -.12, .34, 0, .8, 0, .9] : [.42, .20 - k * .1, .08, 0, 0, .3, .9],
			muka: [.7, .25],
			ekor: [0, k * .5]
		};
	},
	tepuk: t => {
		const k = Math.abs(s(t * 9));
		return {
			L: [-.12 + k * .2, -.10, .42, 0, 1.0, 0, 0],
			R: [-.12 + k * .2, -.10, .42, 0, 1.0, 0, 0],
			kepala: [-.05, 0, s(t * 4.5) * .08],
			muka: [.7, .5],
			geser: [0, .02 * k, 0]
		};
	},
	hormat: () => ({
		R: [.22, .30, .26, .1, .5, 1.1, 0],
		L: [.20, -.45, .02, 0, 0, 0, .8],
		kepala: [-.06, 0, 0],
		dada: [-.06, 0, 0]
	}),
	tunjuk: t => ({
		R: [.47 + s(t * 6) * .015, .10, .16, 0, .2, 0, .75],
		L: [.16, -.24, .10, 0, 0, 0, .9],
		kepala: [0, -.35, -.05],
		dada: [0, -.2, 0],
		muka: [0, .15]
	}),
	tunjukAtas: t => ({
		R: [.36, .34 + s(t * 6) * .015, .06, 0, 0, .3, .75],
		L: [.16, -.24, .10, 0, 0, 0, .9],
		kepala: [-.28, -.1, .06],
		dada: [-.05, 0, 0],
		muka: [0, .15]
	}),
	tunjukBawah: t => ({
		R: [.20, -.40, .30 + s(t * 6) * .02, 0, .2, 0, .75],
		L: [.16, -.24, .10, 0, 0, 0, .9],
		kepala: [.30, -.12, .06],
		dada: [.08, 0, 0]
	}),
	bicara: t => ({
		L: [.26 + s(t * 2.1) * .05, -.18 + s(t * 3.1) * .08, .30, -.7, 0, 0, .1],
		R: [.28, -.30 + s(t * 2.7 + 1) * .06, .20, -.4, 0, 0, .2],
		kepala: [s(t * 3.3) * .05, s(t * 1.9) * .1, s(t * 1.3) * .06],
		muka: [0, .35 + .35 * s(t * 15) * jepit(s(t * 2.3) + .8)]
	}),
	ketik: t => ({
		pinggul: [0, -.42, -.05, -.06, 0, 0],
		KL: [.10, .02, .46, -.9],
		KR: [.10, .02, .46, -.9],
		L: [-.10, -.30 + s(t * 21) * .012, .42, -.1, .35, 0, .35],
		R: [-.10, -.30 + s(t * 19 + 2) * .012, .42, -.1, .35, 0, .35],
		dada: [.10, 0, 0],
		kepala: [.20 + s(t * 2) * .02, s(t * .7) * .1, 0]
	}),
	duduk: t => ({
		pinggul: [0, -.42, 0, -.05, 0, 0],
		KL: [.08, -.02 + s(t * 2.4) * .05, .46, -.75],
		KR: [.08, -.02 - s(t * 2.4) * .05, .46, -.75],
		L: [.26, -.44, -.04, 0, 0, 0, 0],
		R: [.26, -.44, -.04, 0, 0, 0, 0],
		kepala: [0, s(t * .6) * .16, s(t * .9) * .05],
		ekor: [.35, 0]
	}),
	tidur: t => ({
		pinggul: [0, -.42, 0, .04, 0, 0],
		KL: [.12, 0, .44, -.8],
		KR: [.12, 0, .44, -.8],
		L: [.10, -.42, .22, 0, .4, 0, .4],
		R: [.10, -.42, .22, 0, .4, 0, .4],
		dada: [.16 + s(t * 1.3) * .03, 0, .05],
		kepala: [.34 + s(t * 1.3) * .05, .1, .20],
		muka: [1, .12 + .1 * s(t * 1.3)],
		ekor: [.3, 0]
	}),
	intip: t => ({
		kepala: [.02, .1, -.38 + s(t * 1.1) * .03],
		dada: [0, 0, -.20],
		pinggul: [.12, -.06, 0, 0, 0, -.10],
		L: [.24, -.06, .24, 0, .3, .2, .5],
		R: [.24, -.42, .02, 0, 0, 0, .4]
	}),
	baca: t => ({
		L: [-.08, -.18, .42, -.5, .5, 0, .6],
		R: [-.08, -.18, .42, -.5, .5, 0, .6],
		kepala: [.22, s(t * .9) * .16, 0],
		dada: [.02, 0, 0]
	}),
	angkut: t => ({
		L: [-.02, -.22, .44, -.4, .15, 0, .2],
		R: [-.02, -.22, .44, -.4, .15, 0, .2],
		dada: [-.12, 0, s(t * 2) * .02],
		kepala: [-.05, s(t) * .1, 0]
	}),
	potret: t => ({
		L: [-.10, .16, .40, 0, .5, .3, .5],
		R: [-.10, .16, .40, 0, .5, .3, .5],
		kepala: [.05, 0, .08],
		dada: [.06, s(t * .8) * .1, 0],
		pinggul: [0, -.06, 0, 0, 0, 0],
		KL: [.05, 0, .06, 0],
		KR: [.05, 0, -.06, 0]
	}),
	sedih: t => ({
		kepala: [.38, s(t * .8) * .08, .05],
		dada: [.16, 0, 0],
		L: [.18, -.46, .10, 0, 0, 0, .3],
		R: [.18, -.46, .10, 0, 0, 0, .3],
		muka: [.45, 0],
		ekor: [-.3, 0],
		pinggul: [0, -.04, 0, 0, 0, 0]
	}),
	malu: t => ({
		L: [-.12, .20, .30, 0, .8, .4, 0],
		R: [-.12, .20, .30, 0, .8, .4, 0],
		kepala: [.16, s(t * 2) * .06, .10],
		dada: [.05, 0, 0],
		muka: [1, 0],
		pinggul: [0, -.03, 0, 0, s(t * 3) * .06, 0]
	}),
	kacak: t => ({
		L: [.10, -.30, .06, 0, 1.2, 0, 1],
		R: [.10, -.30, .06, 0, 1.2, 0, 1],
		dada: [-.10, 0, 0],
		kepala: [-.10, s(t * .7) * .12, 0],
		muka: [.12, 0]
	}),
	regang: t => ({
		L: [.34, .36, -.04, 0, 0, .3, .2],
		R: [.34, .36, -.04, 0, 0, .3, .2],
		kepala: [-.22, 0, .08],
		dada: [-.16, 0, s(t * 1.6) * .16],
		muka: [.9, .6],
		geser: [0, 0, 0]
	}),
	teropong: t => ({
		R: [-.02, .02 + s(t * 1.3) * .02, .46, -.3, .3, .2, .9],
		L: [.10, -.30, .02, 0, 1.0, 0, .9],
		kepala: [.08 + s(t * 1.3) * .06, .06 + s(t * .9) * .22, .10],
		dada: [.14, s(t * .9) * .12, 0],
		pinggul: [0, -.06, 0, 0, 0, 0]
	}),
	umumkan: t => ({
		R: [-.06, -.02, .48, -.2, .5, .2, .8],
		L: [.40, .18 + s(t * 6) * .05, .10, 0, 0, .3, 0],
		kepala: [-.08 + s(t * 7) * .03, .10, .04],
		dada: [-.10 + s(t * 7) * .02, .05, 0],
		muka: [.05, .45 + .4 * s(t * 14)],
		geser: [0, Math.abs(s(t * 3.5)) * .03, 0]
	}),
	juara: t => {
		const l = Math.abs(s(t * 4));
		return {
			L: [.04, -.16, .42, -.4, .2, 0, .5],
			R: [.04, -.16, .42, -.4, .2, 0, .5],
			kepala: [-.12, s(t * 4) * .08, 0],
			dada: [-.08, 0, s(t * 4) * .05],
			muka: [.7, .6],
			geser: [0, l * .1, 0],
			ekor: [.3 * l, 0]
		};
	},
	kibar: t => ({
		R: [.42, .10 + s(t * 3.5) * .05, .16, 0, 0, .2, 1],
		L: [.10, -.30, .06, 0, 1.2, 0, 1],
		kepala: [-.08, -.15, s(t * 3.5) * .06],
		dada: [-.06, 0, s(t * 3.5) * .06],
		pinggul: [s(t * 3.5) * .04, 0, 0, 0, 0, 0],
		muka: [.1, .35]
	}),
	minum: t => {
		const m = jepit(s(t * 1.6) * 1.6);
		return {
			R: [-.12, -.12 + m * .16, .44, -.3, .5, .2, .8],
			L: [.24, -.42, .06, 0, 0, 0, .4],
			kepala: [-.04 - m * .24, .05, 0],
			muka: [m * .95, m * .3],
			dada: [-m * .06, 0, 0]
		};
	},
	timang: t => {
		// Kaki yang gilirannya naik tepat saat bola turun
		const n = t / TENDANG,
			q = n % 1,
			ganjil = Math.floor(n) % 2,
			dekat = Math.max(0, 1 - Math.min(q, 1 - q) / .3),
			kiri = (q < .5) === !!ganjil,
			angkat = k => [.0, halus(k) * .34, halus(k) * .52, -.25 * k];
		return {
			KL: angkat(kiri ? dekat : 0),
			KR: angkat(kiri ? 0 : dekat),
			L: [.44, -.10 + s(t * 4) * .06, .06, 0, 0, .2, .1],
			R: [.44, -.10 - s(t * 4) * .06, .06, 0, 0, .2, .1],
			pinggul: [(kiri ? -1 : 1) * dekat * .05, -.04, 0, 0, 0, 0],
			dada: [.06, 0, 0],
			kepala: [.26 - 1.1 * q * (1 - q), (ganjil ? 1 : -1) * (.5 - q) * .3, 0],
			muka: [0, .25]
		};
	},
	pamer: t => ({
		L: [.26, -.06, .40, 0, .3, .1, .9],
		R: [.26, -.06, .40, 0, .3, .1, .9],
		kepala: [.04, s(t * 1.2) * .10, s(t * 1.7) * .06],
		dada: [-.06, 0, s(t * 1.7) * .03],
		muka: [0, .1 + .2 * jepit(s(t * 5))]
	}),
	ketawa: t => {
		const k = Math.abs(s(t * 9));
		return {
			L: [-.06, -.30, .34, 0, .9, 0, .3],
			R: [-.06, -.30, .34, 0, .9, 0, .3],
			kepala: [-.14 + k * .10, 0, s(t * 2) * .08],
			dada: [.04 + k * .06, 0, 0],
			muka: [1, .45 + k * .4],
			geser: [0, k * .03, 0]
		};
	},
	menguap: t => {
		const m = halus(jepit(s(Math.min(t * 1.5, Math.PI)) * 1.3));
		return {
			R: [-.16, -.10 + m * .16, .38, 0, .8, .3, .2],
			L: [.27 + m * .1, -.40 + m * .5, .02, 0, 0, m * .3, .4],
			kepala: [-m * .22, 0, m * .08],
			dada: [-m * .1, 0, 0],
			muka: [m, m]
		};
	},
	senam: t => {
		const k = (1 - c(t * 7)) / 2;
		return {
			L: [.34 + k * .06, -.34 + k * .74, 0, 0, 0, k * .3, .3],
			R: [.34 + k * .06, -.34 + k * .74, 0, 0, 0, k * .3, .3],
			KL: [k * .16, 0, 0, 0],
			KR: [k * .16, 0, 0, 0],
			geser: [0, Math.abs(s(t * 7)) * .14, 0],
			kepala: [-.05, 0, 0],
			muka: [.1, .3]
		};
	},
	pusing: t => ({
		kepala: [s(t * 5) * .18, 0, c(t * 5) * .22],
		dada: [s(t * 2.5) * .08, 0, c(t * 2.5) * .10],
		L: [.38, -.20 + s(t * 5) * .06, .04, 0, 0, 0, 0],
		R: [.38, -.20 - s(t * 5) * .06, .04, 0, 0, 0, 0],
		muka: [.6, .25]
	}),
	berputar: t => ({
		L: [.44, .02, .04, 0, 0, 0, 0],
		R: [.44, .02, .04, 0, 0, 0, 0],
		putar: [0, halus(t / .9) * TAU, 0],
		geser: [0, Math.max(0, s(jepit(t / .9) * Math.PI)) * .25, 0],
		muka: [.6, .5]
	}),
	luncur: t => ({
		L: [.42, .02 + s(t * 3) * .06, -.04, 0, 0, .1, 0],
		R: [.42, .02 - s(t * 3) * .06, .10, 0, 0, .1, 0],
		pinggul: [s(t * 3) * .03, .12, 0, .06, 0, s(t * 3) * .04],
		KL: [.14, .20, .02, 0],
		KR: [.14, .20, .02, 0],
		kepala: [-.06, 0, s(t * 3) * .05],
		muka: [.1, .4],
		ekor: [.3, 0]
	}),
	payung: t => ({
		R: [.34, -.02, .34, 0, 0, .2, 1],
		L: [.42, .06 + s(t * 3) * .08, .04, 0, 0, .1, 0],
		KL: [.03, .06, .06 + s(t * 2.4) * .06, .2],
		KR: [.03, .06, .06 - s(t * 2.4) * .06, .2],
		kepala: [.10, s(t * 1.5) * .15, .06],
		putar: [0, 0, s(t * 1.8) * .10],
		muka: [0, .3]
	}),
	dekap: t => ({
		pinggul: [0, -.42, 0, .04, 0, 0],
		KL: [.12, 0, .44, -.8],
		KR: [.12, 0, .44, -.8],
		L: [-.02, -.26, .40, 0, .6, 0, .4],
		R: [-.02, -.26, .40, 0, .6, 0, .4],
		dada: [.14 + s(t * 1.3) * .03, 0, .05],
		kepala: [.36 + s(t * 1.3) * .05, .1, .16],
		muka: [1, .12 + .1 * s(t * 1.3)],
		ekor: [.3, 0]
	}),
	peluk: t => ({
		L: [.44, .06, .26, 0, -.4, .2, 0],
		R: [.44, .06, .26, 0, -.4, .2, 0],
		kepala: [-.10, 0, .12 + s(t * 2) * .05],
		dada: [-.08, 0, 0],
		muka: [.8, .3]
	}),
	ketuk: t => ({
		R: [.30, -.34 + Math.abs(s(t * 9)) * .10, .20, 0, 0, 0, 1],
		L: [.20, -.40, .02, 0, 0, 0, .6],
		pinggul: [.05, -.16, 0, .16, 0, 0],
		dada: [.24, -.1, 0],
		kepala: [.24, -.1, .06],
		KL: [.04, 0, 0, 0],
		KR: [.04, 0, 0, 0]
	}),
	// Tingkah lucu
	jungkir: t => {
		const q = jepit(t / .95),
			l = s(q * Math.PI);
		return {
			putar: [halus(q) * TAU, 0, 0],
			geser: [0, l * .45, 0],
			L: [.24, -.16, .30 * l, 0, .4 * l, 0, .7],
			R: [.24, -.16, .30 * l, 0, .4 * l, 0, .7],
			KL: [0, .26 * l, .20 * l, -.3 * l],
			KR: [0, .26 * l, .20 * l, -.3 * l],
			kepala: [.22 * l, 0, 0],
			muka: [.6 * l, .4]
		};
	},
	robot: t => {
		const k = Math.floor(t * 2.3),
			g = k % 2 ? 1 : -1;
		return {
			L: [.30, g > 0 ? .16 : -.26, .18, g > 0 ? -.9 : 0, 0, .2, 1],
			R: [.30, g > 0 ? -.26 : .16, .18, g > 0 ? 0 : -.9, 0, .2, 1],
			kepala: [0, k % 4 < 2 ? .42 : -.42, 0],
			dada: [0, g * .22, 0],
			pinggul: [0, g > 0 ? -.05 : 0, 0, 0, g * .12, 0],
			muka: [0, g > 0 ? .3 : 0]
		};
	},
	ayam: t => {
		const k = Math.abs(s(t * 6.5));
		return {
			L: [.16 + k * .14, -.18 + k * .16, .04, 0, 1.2, 0, 1],
			R: [.16 + k * .14, -.18 + k * .16, .04, 0, 1.2, 0, 1],
			kepala: [.16 * s(t * 13), 0, s(t * 3.2) * .10],
			dada: [.10, 0, s(t * 3.2) * .08],
			pinggul: [s(t * 3.2) * .08, -.14 - k * .05, 0, 0, s(t * 3.2) * .22, 0],
			ekor: [.4, s(t * 13) * .5],
			muka: [.25, .2 + k * .5]
		};
	},
	kungfu: t => {
		const q = t % 1.3 / 1.3,
			k = s(jepit((q - .5) / .32) * Math.PI);
		return {
			L: [.40, .26 - k * .30, .06 + k * .1, 0, 0, .5, .2],
			R: [.40, .26 - k * .30, .06 + k * .1, 0, 0, .5, .2],
			KR: [.06, .30 + k * .10, .16 + k * .50, -.2 - k * .5],
			pinggul: [-.08, .02, 0, -.08 * k, 0, 0],
			dada: [-.12 * k, 0, 0],
			kepala: [-.05, 0, .06],
			muka: [.1, .15 + k * .7]
		};
	},
	patung: () => ({
		R: [.26, .40, .06, 0, 0, .3, 1],
		L: [.00, -.16, .36, 0, .8, 0, .5],
		kepala: [-.10, .18, 0],
		dada: [-.06, 0, 0]
	}),
	bersin: t => {
		const n = t < 1.15 ? halus(jepit(t / 1.1)) : 0,
			h = t < 1.15 ? 0 : Math.exp(-(t - 1.15) * 3.2);
		return {
			kepala: [-.34 * n + .60 * h, 0, n * .06],
			dada: [-.14 * n + .34 * h, 0, 0],
			L: [.24 - .3 * h, -.36 + .38 * h, .10 + .24 * h, 0, .8 * h, 0, .4],
			R: [.24 - .3 * h, -.36 + .38 * h, .10 + .24 * h, 0, .8 * h, 0, .4],
			muka: [Math.max(n, h), .15 + n * .5],
			geser: [0, h * .10, 0]
		};
	},
	dinding: t => ({
		L: [.18, .08 + s(t * 2.2) * .12, .44, -1.2, 0, 0, 0],
		R: [.18, .08 - s(t * 2.2) * .12, .44, -1.2, 0, 0, 0],
		kepala: [0, s(t * 1.1) * .30, s(t * 1.7) * .06],
		dada: [.03, s(t * 1.1) * .10, 0],
		pinggul: [s(t * 1.1) * .08, 0, 0, 0, 0, 0],
		muka: [0, .15]
	}),
	sandung: t => {
		const k = s(Math.min(t * 5, Math.PI));
		return {
			putar: [k * .55, 0, 0],
			geser: [0, k * .12, 0],
			L: [.42, .10 + s(t * 22) * .18, .16, 0, 0, .3, 0],
			R: [.42, .10 - s(t * 22) * .18, .16, 0, 0, .3, 0],
			KL: [0, .16 * k, -.24 * k, .6 * k],
			kepala: [-.25 * k, 0, 0],
			muka: [0, 1]
		};
	},
	// Hobi dan olahraga
	yoga: t => ({
		L: [-.17, -.12, .40, -.2, 1.0, .4, 0],
		R: [-.17, -.12, .40, -.2, 1.0, .4, 0],
		KR: [.06, .22, .12, -.3],
		pinggul: [.07, 0, 0, 0, 0, s(t * 1.7) * .035],
		dada: [0, 0, -s(t * 1.7) * .04],
		kepala: [-.04, 0, s(t * 1.7) * .04],
		muka: [.85, .1]
	}),
	gitar: t => ({
		L: [.36, -.02, .26, 0, .3, .2, .7],
		R: [-.06, -.26 + s(t * 11) * .08, .42, 0, .7, 0, .8],
		dada: [-.08, .12, -.10 + s(t * 5.5) * .04],
		kepala: [.06 + Math.abs(s(t * 5.5)) * .16, -.10, s(t * 2.7) * .12],
		pinggul: [s(t * 2.7) * .05, -.06, 0, 0, 0, 0],
		KL: [.08, 0, 0, 0],
		KR: [.08, 0, 0, 0],
		muka: [.5, .4],
		ekor: [0, s(t * 5.5) * .4]
	}),
	drum: t => {
		const a = Math.max(0, s(t * 10)),
			b = Math.max(0, -s(t * 10));
		return {
			L: [.14, -.26 + a * .34, .38, 0, .3, 0, 1],
			R: [.14, -.26 + b * .34, .38, 0, .3, 0, 1],
			dada: [.06, (b - a) * .10, 0],
			kepala: [.04 + Math.abs(s(t * 5)) * .12, (a - b) * .14, 0],
			muka: [.4, .5],
			geser: [0, Math.abs(s(t * 5)) * .02, 0]
		};
	},
	dirigen: t => ({
		L: [.26 + s(t * 2.6) * .14, .10 + s(t * 5.2) * .16, .26, 0, 0, .3, .6],
		R: [.26 + s(t * 2.6) * .14, .10 + s(t * 5.2) * .16, .26, 0, 0, .3, .9],
		dada: [-.05, 0, s(t * 2.6) * .05],
		kepala: [-.08, 0, s(t * 2.6) * .12],
		muka: [.8, .35]
	}),
	tinju: t => {
		const a = Math.max(0, s(t * 8)) ** 2,
			b = Math.max(0, -s(t * 8)) ** 2;
		return {
			L: [.12 - a * .10, -.02 + a * .08, .22 + a * .26, 0, .4, 0, 1],
			R: [.12 - b * .10, -.02 + b * .08, .22 + b * .26, 0, .4, 0, 1],
			dada: [.10, (b - a) * .24, 0],
			kepala: [.10, (a - b) * .12, 0],
			pinggul: [s(t * 4) * .05, -.10 + Math.abs(s(t * 8)) * .04, 0, 0, 0, 0],
			KL: [.05, 0, .10, 0],
			KR: [.05, 0, -.10, 0],
			muka: [.1, .2]
		};
	},
	lompatTali: t => {
		const l = Math.abs(s(t * 7));
		return {
			L: [.36, -.26 + s(t * 14) * .05, .12 + c(t * 14) * .05, 0, 0, .2, 1],
			R: [.36, -.26 + s(t * 14) * .05, .12 + c(t * 14) * .05, 0, 0, .2, 1],
			geser: [0, l * .22, 0],
			KL: [0, .04 * l, 0, .4 * l],
			KR: [0, .04 * l, 0, .4 * l],
			pinggul: [0, -.06 * (1 - l), 0, 0, 0, 0],
			muka: [.3, .35],
			ekor: [.3 * l, 0]
		};
	},
	angkatBeban: t => {
		const k = halus((1 - c(t * 2.4)) / 2),
			g = k > .8 ? s(t * 34) * .014 : 0;
		return {
			L: [.30, .02 + k * .38 + g, .08, 0, 0, .1, 1],
			R: [.30, .02 + k * .38 - g, .08, 0, 0, .1, 1],
			pinggul: [0, -.18 * (1 - k), 0, 0, 0, 0],
			KL: [.10, 0, 0, 0],
			KR: [.10, 0, 0, 0],
			dada: [-.08, 0, g * 2],
			kepala: [-.08 - k * .10, 0, g * 3],
			muka: [k, .2 + k * .3]
		};
	},
	renang: t => ({
		putar: [.38, 0, 0],
		geser: [0, .10 + s(t * 2.6) * .05, 0],
		L: [.24, .18 * c(t * 4) + .10, .20 * s(t * 4) + .20, 0, 0, 0, 0],
		R: [.24, -.18 * c(t * 4) + .10, -.20 * s(t * 4) + .20, 0, 0, 0, 0],
		KL: [0, .08, -.10 + s(t * 11) * .10, .5],
		KR: [0, .08, -.10 - s(t * 11) * .10, .5],
		kepala: [-.32, s(t * 4) * .20, 0],
		muka: [.1, .3 + .3 * s(t * 4)],
		ekor: [-.1, s(t * 5) * .3]
	}),
	dab: t => {
		const k = halus(jepit(t * 5));
		return {
			L: [.36 * k + .1, .30 * k, -.02, 0, 0, .3, .2],
			R: [-.14 * k, .22 * k, .36, 0, .8, 0, .4],
			kepala: [.26 * k, -.30 * k, -.16 * k],
			dada: [.06, -.12 * k, .10 * k],
			pinggul: [-.05 * k, -.06 * k, 0, 0, 0, 0],
			muka: [k, .1]
		};
	},
	ombak: t => {
		const f = t * 4.6,
			o = k => s(f - k) * .5;
		return {
			L: [.43, .02 + o(0) * .34, .04, 0, 0, o(.6) * .6, 0],
			R: [.43, .02 + o(2.8) * .34, .04, 0, 0, o(3.4) * .6, 0],
			dada: [0, 0, o(1.4) * .20],
			kepala: [0, 0, -o(1.4) * .26],
			pinggul: [o(2) * .10, 0, 0, 0, 0, 0],
			muka: [.7, .2]
		};
	},
	meditasi: t => ({
		pinggul: [0, -.42, 0, 0, 0, 0],
		geser: [0, .26 + s(t * 1.6) * .06, 0],
		KL: [.10, .04, .34, -.6],
		KR: [.10, .04, .34, -.6],
		L: [.30, -.26, .20, -1.2, 0, 0, .3],
		R: [.30, -.26, .20, -1.2, 0, 0, .3],
		kepala: [.05, 0, 0],
		muka: [1, .05],
		ekor: [.2, s(t * 1.6) * .1]
	}),
	pahlawan: t => ({
		R: [.40, .30, .04, 0, 0, .2, 1],
		L: [.10, -.30, .06, 0, 1.2, 0, 1],
		dada: [-.12, .12, 0],
		kepala: [-.16, .10, 0],
		KL: [.08, 0, 0, 0],
		KR: [.08, 0, 0, 0],
		geser: [0, .10 * halus(jepit(t * 2)) + s(t * 2) * .02, 0],
		muka: [0, .3],
		ekor: [.35, s(t * 6) * .15]
	}),
	telepon: t => ({
		R: [.36, .22, .10, 0, .3, .8, .7],
		L: [.28 + s(t * 2.3) * .06, -.16 + s(t * 3.1) * .08, .26, -.7, 0, 0, .1],
		kepala: [.03, s(t * 1.4) * .10, .14],
		pinggul: [s(t * 1.2) * .04, 0, 0, 0, 0, 0],
		muka: [0, .3 + .35 * s(t * 14) * jepit(s(t * 1.9) + .7)]
	}),
	swafoto: t => ({
		R: [.34, .16 + s(t * 3) * .01, .34, 0, 0, .3, .9],
		L: [.42, .06, .14, 0, 0, .4, .3],
		kepala: [-.10, -.14, .18],
		dada: [-.05, -.10, .05],
		pinggul: [.05, 0, 0, 0, 0, 0],
		muka: [.4 + .4 * jepit(s(t * 4)), .6]
	}),
	hula: t => ({
		pinggul: [s(t * 7) * .10, -.04, c(t * 7) * .06, 0, 0, s(t * 7) * .08],
		dada: [c(t * 7) * .05, 0, -s(t * 7) * .10],
		L: [.42, .20, .02, 0, 0, .3 + s(t * 7) * .2, .1],
		R: [.42, .20, .02, 0, 0, .3 - s(t * 7) * .2, .1],
		kepala: [-.04, 0, s(t * 7) * .06],
		muka: [.5, .4],
		ekor: [.1, s(t * 7) * .5]
	}),
	baris: t => {
		const k = s(t * 7);
		return {
			L: [.26, -.30, -.18 * k, 0, 0, 0, 1],
			R: [.26, -.30, .18 * k, 0, 0, 0, 1],
			KL: [0, Math.max(0, k) * .20, Math.max(0, k) * .20, 0],
			KR: [0, Math.max(0, -k) * .20, Math.max(0, -k) * .20, 0],
			dada: [-.10, 0, 0],
			kepala: [-.08, 0, 0],
			geser: [0, Math.abs(k) * .03, 0],
			muka: [0, .15]
		};
	},
	// Nangkring di elemen halaman
	/** Bergantung terbalik dengan kaki; kanvasnya yang dibalik, jadi tangannya terjuntai ke arah kepala. */
	gantung: t => ({
		L: [.36, .20 + s(t * 1.9) * .04, .12 + s(t * 1.9) * .08, 0, 0, .3, .2],
		R: [.36, .20 - s(t * 1.9) * .04, .12 - s(t * 1.9) * .08, 0, 0, .3, .2],
		kepala: [-.06, s(t * .8) * .30, s(t * 1.2) * .06],
		muka: [0, .15],
		ekor: [.3, s(t * 1.9) * .35]
	}),
	gantungLambai: t => ({
		L: [-.02, -.20, .36, 0, .9, 0, .6],
		R: [.42, .10 + s(t * 9) * .03, .16, 0, 0, .35 + s(t * 9) * .5, 0],
		kepala: [-.04, -.16, .14 + s(t * 4.5) * .05],
		muka: [.1, .5],
		ekor: [.3, s(t * 3) * .4]
	}),
	gantungTidur: t => ({
		L: [-.10, -.16, .36, 0, 1.0, 0, .5],
		R: [-.10, -.22, .34, 0, 1.0, 0, .5],
		kepala: [.16 + s(t * 1.3) * .04, .05, 0],
		dada: [.06 + s(t * 1.3) * .02, 0, 0],
		muka: [1, .1 + .1 * s(t * 1.3)],
		ekor: [.2, 0]
	}),
	ayunKaki: t => ({
		pinggul: [0, -.42, 0, -.05, 0, 0],
		geser: [0, -.10, 0],
		KL: [.05, -.14 + Math.max(0, s(t * 2.8)) * .12, .30 + s(t * 2.8) * .16, -.2 - s(t * 2.8) * .4],
		KR: [.05, -.14 + Math.max(0, -s(t * 2.8)) * .12, .30 - s(t * 2.8) * .16, -.2 + s(t * 2.8) * .4],
		L: [.30, -.42, -.06, 0, 0, 0, 0],
		R: [.30, -.42, -.06, 0, 0, 0, 0],
		dada: [-.04, 0, s(t * 1.4) * .05],
		kepala: [-.02, s(t * .7) * .2, s(t * 1.4) * .10],
		muka: [.1, .2],
		ekor: [.35, s(t * 2.8) * .2]
	}),
	/** Tengkurap menghadap pengunjung, dagu di atas tangan dan kaki bergoyang di belakang. */
	rebahan: t => ({
		putar: [1.42, 0, 0],
		geser: [0, .34, -1.9],
		L: [-.02, .18, .30, 0, .5, .3, .7],
		R: [-.02, .18, .30, 0, .5, .3, .7],
		KL: [.42, .50, -.86 + s(t * 3) * .22, 1.2],
		KR: [.42, .50, -.86 - s(t * 3) * .22, 1.2],
		kepala: [-1.36, s(t * 3 + 1) * .05, s(t * 3) * .07],
		muka: [.15, .15],
		ekor: [.2, s(t * 3) * .3]
	}),
	longok: t => ({
		R: [.02, .28, .38, 0, .6, .9, 0],
		L: [.12, -.30, .10, 0, 1.0, 0, .9],
		pinggul: [0, -.12, 0, .20, 0, 0],
		dada: [.30, s(t * 1.1) * .16, 0],
		kepala: [.24, s(t * 1.1) * .34, 0],
		KL: [.06, 0, .06, 0],
		KR: [.06, 0, -.06, 0],
		muka: [0, .15],
		ekor: [.4, 0]
	}),
	tengger: t => ({
		L: [.12, .12, .40, -.2, 0, 0, .75],
		R: [.12, .12, .40, -.2, 0, 0, .75],
		kepala: [.06, s(t * .9) * .28, s(t * 1.3) * .10],
		dada: [.08, 0, 0],
		muka: [0, .1],
		ekor: [.2, 0]
	}),
	panjat: t => {
		const k = halus(jepit(t / .8));
		return {
			L: [.16 + .10 * k, .30 - .72 * k, .36 - .20 * k, -.3 * (1 - k), 0, 0, .8],
			R: [.16 + .10 * k, .30 - .72 * k, .36 - .20 * k, -.3 * (1 - k), 0, 0, .8],
			KL: [.04, .30 * s(k * Math.PI), .20 * s(k * Math.PI), -.3],
			KR: [.04, .10 * s(k * Math.PI), 0, .3],
			dada: [.20 * (1 - k), 0, s(t * 9) * .06],
			kepala: [-.20 * (1 - k), 0, 0],
			muka: [.5 * (1 - k), .3],
			ekor: [.3, 0]
		};
	},
	sandar: t => ({
		putar: [0, 0, -.16],
		geser: [-.10, 0, 0],
		L: [.02, -.22, .34, 0, 1.0, 0, .6],
		R: [.02, -.16, .36, 0, 1.0, 0, .6],
		KL: [-.20, .07, .16, .35],
		kepala: [-.06, .18 + s(t * .7) * .12, .16],
		muka: [.2, .1],
		ekor: [.1, s(t * 1.8) * .3]
	}),
	siul: t => ({
		L: [.12, -.36, -.16, 0, .8, 0, .8],
		R: [.12, -.36, -.16, 0, .8, 0, .8],
		kepala: [-.12, s(t * 1.3) * .25, s(t * 2.6) * .10],
		dada: [-.06, 0, s(t * 2.6) * .05],
		pinggul: [s(t * 2.6) * .05, -.02, 0, 0, 0, 0],
		KR: [.02, Math.max(0, s(t * 5.2)) * .05, .10, -.35 * Math.max(0, s(t * 5.2))],
		muka: [.3, .35],
		ekor: [.1, s(t * 2.6) * .4]
	}),
	balon: t => ({
		R: [.40, .06 + s(t * 3) * .03, .24, 0, 0, .2, 1],
		L: [.40, -.10 + s(t * 3 + 1) * .08, .10, 0, 0, .2, .1],
		KL: [0, 0, s(t * 3) * .03, 0],
		kepala: [-.16, -.24 + s(t * 3) * .07, .08],
		dada: [-.06, 0, s(t * 3) * .05],
		muka: [.15, .5],
		ekor: [.2, s(t * 3) * .3]
	}),
	terbangBalon: t => ({
		R: [.40, .20, .16, 0, 0, .1, 1],
		L: [.40, .02 + s(t * 3) * .10, .10, 0, 0, .2, 0],
		KL: [.03, .06, s(t * 3.4) * .16, .4],
		KR: [.03, .06, -s(t * 3.4) * .16, .4],
		kepala: [.06, s(t * 1.5) * .25, .06],
		putar: [0, 0, s(t * 2) * .10],
		muka: [.1, .6],
		ekor: [.2, s(t * 4) * .3]
	}),
	makan: t => {
		const m = jepit(s(t * 1.9) * 1.7);
		return {
			R: [-.12, -.10 + m * .16, .44, -.2, .5, .2, .9],
			L: [.24, -.42, .06, 0, 0, 0, .4],
			kepala: [.02 + m * .08, .06, .06],
			muka: [m * .8, m * (.35 + .35 * Math.abs(s(t * 9)))],
			dada: [0, 0, s(t * 1.9) * .03],
			ekor: [.1, s(t * 3.8) * .3]
		};
	},
	petik: t => ({
		L: [.38, .04, .24, 0, .3, .2, .7],
		R: [-.06, -.24 + s(t * 11) * .05, .40, 0, .7, 0, .5],
		dada: [-.06, .10, -.06 + s(t * 5.5) * .04],
		kepala: [.06 + Math.abs(s(t * 5.5)) * .10, .10, s(t * 2.7) * .12],
		pinggul: [s(t * 2.7) * .05, -.04, 0, 0, 0, 0],
		KL: [.06, 0, 0, 0],
		KR: [.06, 0, .06, -.25 * Math.max(0, s(t * 5.5))],
		muka: [.4, .35],
		ekor: [0, s(t * 5.5) * .4]
	}),
	// Duduk, tidur, dan bersembunyi dengan cara lain
	bersila: t => ({
		pinggul: [0, -.44, 0, 0, 0, 0],
		KL: [-.20, .02, .36, -.5],
		KR: [-.20, .06, .44, -.5],
		L: [.24, -.36, .24, -.4, 0, 0, .2],
		R: [.24, -.36, .24, -.4, 0, 0, .2],
		dada: [.02, 0, s(t * 1.1) * .04],
		kepala: [0, s(t * .6) * .18, s(t * 1.1) * .08],
		muka: [.1, .1],
		ekor: [.3, s(t * 1.6) * .2]
	}),
	selonjor: t => ({
		pinggul: [0, -.44, .06, -.10, 0, 0],
		KL: [.06, .17, .60, -1.1 + s(t * 2.2) * .25],
		KR: [.06, .17, .60, -1.1 - s(t * 2.2) * .25],
		L: [.32, -.40, -.26, 0, 0, 0, 0],
		R: [.32, -.40, -.26, 0, 0, 0, 0],
		dada: [-.20, 0, 0],
		kepala: [.04, s(t * .5) * .22, s(t * 1.1) * .06],
		muka: [.35, .1],
		ekor: [.3, 0]
	}),
	pelukLutut: t => ({
		pinggul: [0, -.44, -.04, .06, 0, s(t * 1.2) * .04],
		KL: [-.06, 0, .30, .05],
		KR: [-.06, 0, .30, .05],
		L: [-.06, -.34, .46, 0, .9, 0, .5],
		R: [-.06, -.30, .48, 0, .9, 0, .5],
		dada: [.12, 0, s(t * 1.2) * .04],
		kepala: [.10, .16 + s(t * .6) * .14, .16],
		muka: [.25, .05],
		ekor: [.3, 0]
	}),
	jongkok: t => ({
		pinggul: [0, -.34, -.04, .10, 0, 0],
		KL: [.12, 0, .10, 0],
		KR: [.12, 0, .10, 0],
		L: [.02, -.10, .40, -.3, .5, .2, .7],
		R: [.02, -.10, .40, -.3, .5, .2, .7],
		dada: [.14, 0, 0],
		kepala: [.02, s(t * .8) * .24, s(t * 1.5) * .06],
		muka: [0, .1],
		ekor: [.4, s(t * 2) * .3]
	}),
	berlutut: t => ({
		pinggul: [0, -.30, 0, 0, 0, 0],
		KL: [.04, 0, .26, 0],
		KR: [.02, .20, -.30, .9],
		R: [.10, .02 + s(t * 2) * .02, .46, -.5, .2, 0, .1],
		L: [-.02, -.18, .30, 0, .9, 0, .4],
		dada: [-.04, 0, 0],
		kepala: [-.10, .04, .10 + s(t * 1.4) * .04],
		muka: [.1, .3],
		ekor: [.2, s(t * 3) * .3]
	}),
	/** Tidur menyamping di atas pijakannya. */
	tidurMiring: t => ({
		putar: [0, 0, 1.5],
		geser: [1.55, .72 + s(t * 1.3) * .015, 0],
		L: [.02, .10, .34, 0, .6, .4, .4],
		R: [.10, -.30, .34, 0, .5, 0, .2],
		KL: [-.02, .10, .20, .2],
		KR: [-.06, .18, .30, .1],
		dada: [.08 + s(t * 1.3) * .03, 0, 0],
		kepala: [.10, .05, -.10 + s(t * 1.3) * .02],
		muka: [1, .12 + .1 * s(t * 1.3)],
		ekor: [.2, 0]
	}),
	tidurTengkurap: t => ({
		putar: [1.42, 0, 0],
		geser: [0, .34 + s(t * 1.3) * .012, -1.9],
		L: [.24, .20, .16, 0, .5, .3, .3],
		R: [.24, .20, .16, 0, .5, .3, .3],
		KL: [.30, .20, -.50, 1.0],
		KR: [.30, .20, -.50, 1.0],
		kepala: [-1.02, .30, .20 + s(t * 1.3) * .03],
		muka: [1, .12 + .1 * s(t * 1.3)],
		ekor: [.2, 0]
	}),
	meringkuk: t => ({
		pinggul: [0, -.46, 0, .20, 0, 0],
		KL: [-.04, 0, .28, 0],
		KR: [-.04, 0, .28, 0],
		L: [-.12, -.30, .40, 0, 1.1, 0, .5],
		R: [-.12, -.24, .42, 0, 1.1, 0, .5],
		dada: [.30 + s(t * 1.3) * .03, 0, 0],
		kepala: [.38 + s(t * 1.3) * .03, .12, .14],
		muka: [1, .08],
		ekor: [.5, 0]
	}),
	/** Mengantuk sambil berdiri: kepalanya turun pelan lalu tersentak. */
	terkantuk: t => {
		const f = (t % 3.4) / 3.4,
			k = f < .8 ? halus(f / .8) : 1 - halus((f - .8) / .06);
		return {
			L: [.24, -.44, .06, 0, 0, 0, .2],
			R: [.24, -.44, .06, 0, 0, 0, .2],
			dada: [.16 * k, 0, .06 * k],
			kepala: [.46 * k, .10, .16 * k],
			pinggul: [0, -.05 * k, 0, 0, 0, .04 * k],
			muka: [f < .8 ? .45 + .55 * k : 0, f < .8 ? .1 : .5],
			ekor: [.1, 0]
		};
	},
	kepalaBerdiri: t => ({
		putar: [0, 0, Math.PI + s(t * 1.7) * .05],
		geser: [s(t * 1.7) * -.12, 3.34, 0],
		L: [.40, .30, .10, 0, 0, .4, .1],
		R: [.40, .30, .10, 0, 0, .4, .1],
		KL: [.10, .06 + s(t * 4) * .06, s(t * 4) * .20, .2],
		KR: [.10, .06 - s(t * 4) * .06, -s(t * 4) * .20, .2],
		kepala: [0, s(t * .9) * .15, 0],
		muka: [.1, .3],
		ekor: [-.2, s(t * 3) * .4]
	}),
	pushup: t => {
		const k = .5 + .5 * s(t * 3.4);
		return {
			putar: [1.30 - k * .06, 0, 0],
			geser: [0, .08 + k * .24, -1.8],
			L: [.30, .06, .30 + k * .16, -1.2, 0, 0, 0],
			R: [.30, .06, .30 + k * .16, -1.2, 0, 0, 0],
			KL: [.02, .02, 0, .5],
			KR: [.02, .02, 0, .5],
			kepala: [-1.05, 0, 0],
			muka: [k > .7 ? .8 : .1, .3 + .4 * k],
			ekor: [.1, 0]
		};
	},
	merangkak: t => {
		const k = s(t * 5);
		return {
			putar: [1.02, 0, 0],
			geser: [0, .30 + Math.abs(k) * .03, -1.2],
			L: [.20, -.02, .44 + k * .10, -.9, 0, 0, .1],
			R: [.20, -.02, .44 - k * .10, -.9, 0, 0, .1],
			KL: [.06, .34, .20 - k * .14, .9],
			KR: [.06, .34, .20 + k * .14, .9],
			kepala: [-.84, k * .10, s(t * 1.2) * .10],
			muka: [0, .15],
			ekor: [.4, k * .4]
		};
	},
	// Perasaan dan isyarat
	terimaKasih: t => {
		const k = halus(jepit(s(t * 1.6) * 1.5));
		return {
			L: [-.17, -.14, .42, -.2, 1.0, .4, 0],
			R: [-.17, -.14, .42, -.2, 1.0, .4, 0],
			dada: [.10 + k * .26, 0, 0],
			pinggul: [0, 0, 0, .06 + k * .12, 0, 0],
			kepala: [.06 + k * .22, 0, 0],
			muka: [.4 + k * .6, .1],
			ekor: [.3 * k, 0]
		};
	},
	/** Menutup mata lalu mengintip dari sela tangan. */
	intipJari: t => {
		const b = halus(jepit(s(t * 1.5) * 2.4));
		return {
			L: [-.12 + b * .20, .20, .44, 0, .5, .3, .1],
			R: [-.12 + b * .06, .20, .44, 0, .5, .3, .1],
			kepala: [.08, 0, .04 + b * .16],
			dada: [.08, 0, 0],
			pinggul: [0, -.06, 0, 0, 0, 0],
			muka: [1 - b, .1 + b * .3],
			ekor: [.4, 0]
		};
	},
	gerah: t => ({
		R: [.16, .08 + s(t * 15) * .03, .40, 0, .5, s(t * 15) * .5, 0],
		L: [.32, -.34, .06, 0, 0, .1, .1],
		kepala: [-.10, -.14 + s(t * 1.2) * .08, .10],
		dada: [-.06, 0, .05],
		muka: [.45, .7],
		ekor: [.1, s(t * 2) * .2]
	}),
	kedinginan: t => ({
		L: [-.16, -.18, .36, 0, 1.2, 0, .6],
		R: [-.16, -.10, .38, 0, 1.2, 0, .6],
		pinggul: [s(t * 44) * .012, -.08, 0, 0, 0, 0],
		dada: [.12, 0, s(t * 44) * .012],
		kepala: [.12, s(t * 40) * .03, 0],
		KL: [-.08, 0, 0, 0],
		KR: [-.08, 0, 0, 0],
		muka: [.4, .2 + .15 * Math.abs(s(t * 30))],
		ekor: [.6, 0]
	}),
	ngambek: t => ({
		L: [-.12, -.20, .38, 0, 1.2, 0, .7],
		R: [-.12, -.12, .40, 0, 1.2, 0, .7],
		kepala: [-.12, .52, .06],
		dada: [-.08, .20, 0],
		KR: [.06, 0, .10, -.35 * Math.max(0, s(t * 9))],
		muka: [.75, 0],
		ekor: [.1, s(t * 7) * .4]
	}),
	bisik: t => ({
		R: [-.02, .14, .42, 0, .2, .8, .1],
		L: [.26, -.40, .06, 0, 0, 0, .4],
		dada: [.14, .12, -.10],
		pinggul: [.06, 0, 0, .06, 0, 0],
		kepala: [.06, .22, -.18 + s(t * 1.5) * .03],
		muka: [.2, .15 + .2 * Math.abs(s(t * 11)) * jepit(s(t * 1.7) + .8)],
		ekor: [.1, s(t * 3) * .2]
	}),
	kecup: t => {
		const k = halus(jepit((t % 1.9 - .5) * 2.6));
		return {
			R: [-.10 + k * .40, .10 + k * .02, .42, -.3, .5 - k * .5, .2, .1],
			L: [.10, -.30, .06, 0, 1.2, 0, .9],
			kepala: [-.04, -.10 * k, .12],
			dada: [0, -.10 * k, .05],
			muka: [.5, .1 + (1 - k) * .3],
			ekor: [.1, s(t * 4) * .3]
		};
	},
	girang: t => {
		const h = Math.abs(s(t * 6.4));
		return {
			L: [.10, -.04 + h * .10, .40, 0, .5, .2, 1],
			R: [.10, -.04 + h * .10, .40, 0, .5, .2, 1],
			geser: [0, h * .20, 0],
			pinggul: [0, -.06 * (1 - h), 0, 0, 0, 0],
			KL: [.02, 0, -.08 * h, .5 * h],
			KR: [.02, 0, -.08 * h, .5 * h],
			kepala: [-.06, 0, s(t * 6.4) * .10],
			muka: [.8, .6],
			ekor: [.2, s(t * 12) * .4]
		};
	},
	tarik: t => {
		const k = s(t * 3.2);
		return {
			L: [-.04, -.16, .44 - k * .08, 0, .4, 0, 1],
			R: [-.10, -.20, .32 - k * .08, 0, .4, 0, 1],
			putar: [-.16 - k * .06, 0, 0],
			pinggul: [0, -.14, -.06, 0, 0, 0],
			KL: [.10, 0, .24, -.3],
			KR: [.10, 0, -.10, 0],
			kepala: [.06, 0, k * .08],
			muka: [.7, .4],
			ekor: [.2, 0]
		};
	},
	bintangJatuh: t => ({
		pinggul: [0, -.44, .02, -.08, 0, 0],
		KL: [.05, .15, .54, -.9],
		KR: [-.02, .08, .34, .1],
		R: [.22, .30 + s(t * 1.5) * .02, .22, 0, 0, .3, .6],
		L: [.32, -.40, -.22, 0, 0, 0, 0],
		dada: [-.18, 0, 0],
		kepala: [-.34, -.12 + s(t * .7) * .10, .06],
		muka: [.1, .4],
		ekor: [.3, 0]
	}),
	/** Kepala muncul dari sisi elemen; kanvasnya yang dimiringkan. */
	intipSamping: t => ({
		L: [.18, .10, .36, -.2, 0, 0, .8],
		R: [.24, -.30, .10, 0, 0, 0, .3],
		kepala: [.02, s(t * .9) * .26, s(t * 1.6) * .07],
		muka: [0, .12],
		ekor: [.2, 0]
	}),
	/** Menempelkan wajah dan tangan ke kaca (di dalam tombol chat). */
	tempelKaca: t => ({
		L: [.20, .10, .44, -1.2, 0, 0, 0],
		R: [.20, .10, .44, -1.2, 0, 0, 0],
		pinggul: [0, 0, .10, .06, 0, 0],
		dada: [.12, 0, 0],
		kepala: [.02, s(t * .8) * .30, s(t * 1.3) * .14],
		muka: [0, .35],
		ekor: [.1, 0]
	}),
	ketukKaca: t => {
		const k = Math.max(0, s(t * 13)) * (t % 1.6 < .75 ? 1 : 0);
		return {
			R: [.06, .12, .36 + k * .10, 0, .2, 0, 1],
			L: [.20, -.04, .40, -1.2, 0, 0, 0],
			dada: [.08, 0, 0],
			kepala: [.04 + k * .03, -.10, .12],
			muka: [0, .2 + k * .2],
			ekor: [.1, 0]
		};
	},
	// Bagian gerak pindah tempat
	ancang: () => ({
		pinggul: [0, -.20, 0, .18, 0, 0],
		dada: [.18, 0, 0],
		kepala: [-.12, 0, 0],
		L: [.24, -.28, -.30, 0, 0, 0, .7],
		R: [.24, -.28, -.30, 0, 0, 0, .7],
		KL: [.04, 0, 0, 0],
		KR: [.04, 0, 0, 0]
	}),
	lompat: () => ({
		L: [.42, .18, .02, 0, 0, .2, 0],
		R: [.42, .18, .02, 0, 0, .2, 0],
		KL: [0, .10, -.12, .8],
		KR: [0, .18, .12, .3],
		kepala: [-.12, 0, 0],
		dada: [-.06, 0, 0],
		muka: [0, .4],
		ekor: [.4, 0]
	}),
	terbang: t => {
		const k = s(t * 15);
		return {
			L: [.47 - Math.abs(k) * .05, .04 + k * .30, -.02, 0, 0, k * .35, 0],
			R: [.47 - Math.abs(k) * .05, .04 + k * .30, -.02, 0, 0, k * .35, 0],
			putar: [.32, 0, 0],
			KL: [0, .12, -.26, 1.0],
			KR: [0, .12, -.26, 1.0],
			kepala: [-.26, 0, 0],
			geser: [0, -k * .05, 0],
			ekor: [-.2, 0]
		};
	},
	turun: t => {
		const k = s(t * 11);
		return {
			L: [.44, .20 + k * .12, 0, 0, 0, .1, 0],
			R: [.44, .20 + k * .12, 0, 0, 0, .1, 0],
			KL: [.03, .06, .06, -.2],
			KR: [.03, .06, .06, -.2],
			kepala: [.18, 0, 0],
			ekor: [.4, 0]
		};
	},
	mendarat: () => ({
		pinggul: [0, -.24, 0, .12, 0, 0],
		dada: [.16, 0, 0],
		kepala: [.05, 0, 0],
		L: [.38, -.16, .06, 0, 0, 0, 0],
		R: [.38, -.16, .06, 0, 0, 0, 0],
		KL: [.06, 0, .02, 0],
		KR: [.06, 0, .02, 0]
	}),
	dibawa: t => ({
		L: [.34, .22 + s(t * 13) * .1, .05, 0, 0, .3, 0],
		R: [.34, .22 - s(t * 13) * .1, .05, 0, 0, .3, 0],
		KL: [.02, .05, s(t * 12) * .14, .4],
		KR: [.02, .05, -s(t * 12) * .14, .4],
		kepala: [-.05, s(t * 5) * .12, 0],
		muka: [0, .6],
		ekor: [0, s(t * 9) * .4]
	})
};

// Gerak karangan sendiri. Lengan, badan, dan kepala diambil dari pose berbeda yang lengannya selalu di luar badan,
// jadi campuran apa pun tidak menembus. Tiap kali dimainkan susunannya baru.
const BAHAN = {
	lengan: [['lambai', 'R'], ['halo', 'L'], ['sorak', 'L'], ['angkatBahu', 'L'], ['hula', 'L'], ['robot', 'L'], ['kacak', 'L'], ['baris', 'L'], ['tunjukAtas', 'R'], ['terbang', 'L']],
	badan: ['sorak', 'joget', 'hula', 'baris', 'halo', 'diam'],
	kepala: ['joget', 'halo', 'robot', 'diam', 'hula', 'siul']
};
const ambil = a => a[Math.floor(Math.random() * a.length)];
export function racik() {
	const bagian = [];
	let total = 0;
	for (let i = 0; i < 5; i++) {
		const kiri = ambil(BAHAN.lengan),
			lama = 1.1 + Math.random() * 1.1;
		bagian.push({ kiri, kanan: Math.random() < .45 ? kiri : ambil(BAHAN.lengan), badan: ambil(BAHAN.badan), kepala: ambil(BAHAN.kepala), laju: .8 + Math.random() * .4, sampai: total += lama });
	}
	return t => {
		const u = t % total,
			b = bagian.find(x => u < x.sampai) || bagian[0],
			w = t * b.laju,
			badan = POSE[b.badan](w);
		return {
			pinggul: badan.pinggul,
			dada: badan.dada,
			geser: badan.geser,
			KL: badan.KL,
			KR: badan.KR,
			muka: badan.muka,
			ekor: [.1, s(w * 5) * .4],
			kepala: POSE[b.kepala](w).kepala,
			L: POSE[b.kiri[0]](w)[b.kiri[1]],
			R: POSE[b.kanan[0]](w)[b.kanan[1]]
		};
	};
}
POSE.improv = racik();
const datar = p => {
	const a = new Float32Array(N);
	for (const k of URUT) {
		const v = p[k] || DIAM[k];
		for (let i = 0; i < DIAM[k].length; i++) a[LETAK[k] + i] = v[i] ?? DIAM[k][i];
	}
	return a;
};

// Kekakuan per bagian: badan tenang, tangan dan ekor menyusul sedikit terlambat supaya geraknya mengalir.
const KAKU = new Float32Array(N),
	REDAM = new Float32Array(N);
for (const [k, f, z] of [['pinggul', 3.4, .72], ['dada', 3.0, .74], ['kepala', 2.6, .66], ['L', 3.2, .68], ['R', 3.2, .68], ['KL', 4.6, .9], ['KR', 4.6, .9], ['muka', 7, 1], ['ekor', 1.9, .42], ['putar', 2.6, .85], ['geser', 6, 1]]) for (let i = 0; i < DIAM[k].length; i++) {
	KAKU[LETAK[k] + i] = f * TAU;
	REDAM[LETAK[k] + i] = z;
}

/** Memberi giliran ke sentuhan dan gulir di antara pekerjaan berat. */
export const jeda = () => new Promise(r => globalThis.requestIdleCallback ? requestIdleCallback(() => r(), {
	timeout: 200
}) : setTimeout(r, 16));
let janji;
/** Berkas model hanya diunduh sekali per kunjungan; kegagalan boleh dicoba lagi. */
export function muatEnco(alamat) {
	return janji ||= (async () => {
		const ambil = async f => {
			const r = await fetch(f);
			if (!r.ok) throw new Error(`${f}: ${r.status}`);
			return r;
		};
		const gambar = async f => {
			const t = new THREE.Texture(await createImageBitmap(await (await ambil(f)).blob(), {
				premultiplyAlpha: 'none',
				colorSpaceConversion: 'none'
			}));
			t.needsUpdate = true;
			return t;
		};
		const [glb, logo, punggung] = await Promise.all([ambil(alamat.model).then(r => r.arrayBuffer()), gambar(alamat.logo), gambar(alamat.punggung)]);
		const pembongkar = createDecoder();
		const g = await new GLTFLoader().setMeshoptDecoder(pembongkar).parseAsync(glb, '').finally(() => pembongkar.dispose());
		for (const t of [logo, punggung]) {
			t.colorSpace = THREE.SRGBColorSpace;
			t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
			t.flipY = false;
			t.anisotropy = 4;
		}
		return {
			adegan: g.scene,
			benda: alamat.benda,
			logo,
			punggung
		};
	})().catch(e => {
		janji = undefined;
		throw e;
	});
}
export class Enco {
	constructor(kanvas, {
		aset,
		rasio = 2,
		tinggi = 1
	}) {
		this.k = kanvas;
		this.r = new THREE.WebGLRenderer({
			canvas: kanvas,
			alpha: true,
			antialias: true,
			powerPreference: 'low-power',
			preserveDrawingBuffer: !!kanvas.dataset.simpan
		});
		this.r.debug.checkShaderErrors = false;
		this.rasio = Math.min(rasio, globalThis.devicePixelRatio || 1);
		this.r.setPixelRatio(this.rasio);
		this.r.toneMapping = THREE.AgXToneMapping;
		this.r.toneMappingExposure = 1.12;
		this.s = new THREE.Scene();
		this.cam = new THREE.PerspectiveCamera(20, 1, .1, 60);
		this.tinggi = tinggi;
		// Cahaya: utama hangat dari kiri atas, pengisi dingin, tepi biru dari belakang
		this.s.add(new THREE.HemisphereLight(0xf4f1ec, 0x8f867c, 1.75));
		const u = new THREE.DirectionalLight(0xfff3e4, 2.3);
		u.position.set(-3, 5, 6);
		const t = new THREE.DirectionalLight(0xdfe9f5, .9);
		t.position.set(4, 4, -5);
		this.s.add(u, t);
		this.luar = new THREE.Group();
		this.s.add(this.luar);
		this.akar = new THREE.Group();
		this.luar.add(this.akar);
		this.badan = aset.adegan;
		this.akar.add(this.badan);
		this.#siapkan(aset);
		this.alat = new Alat(this.akar, aset.benda);
		this.gambarBaju = [aset.logo, aset.punggung];
		this.x = datar({});
		this.v = new Float32Array(N);
		this.sasar = datar({});
		this.nama = 'diam';
		this.t = 0;
		this.jam = 0;
		this.jalan = 0;
		this.jalanMau = 0;
		this.fase = 0;
		this.lari = 0;
		this.arah = 0;
		this.arahMau = 0;
		this.lirik = [0, 0];
		this.lirikMau = [0, 0];
		this.kedip = 0;
		this.kedipLagi = 2;
		this.gepeng = 0;
		this.vg = 0;
		this.goyang = 0;
		this.vgo = 0;
	}
	#siapkan({
		adegan,
		logo,
		punggung
	}) {
		this.b = {};
		adegan.updateMatrixWorld(true);
		const papan = [];
		adegan.traverse(o => {
			if (o.isBone) {
				this.b[o.name] = o;
				const p = o.parent.getWorldQuaternion(new Q());
				o.userData = {
					q0: o.quaternion.clone(),
					p0: o.position.clone(),
					P: p,
					Pi: p.clone().invert(),
					W: o.getWorldQuaternion(new Q()),
					pos: o.getWorldPosition(new V())
				};
			}
			if (o.isMesh) {
				o.frustumCulled = false;
				const m = o.material;
				if (!m.name || m.name === 'Material.021' || m.name === 'Material.022') {
					o.material = new THREE.MeshStandardMaterial({
						color: new THREE.Color(.8, .8, .8),
						roughness: .5
					});
				}
				if (/^(button|Plane)/.test(o.name)) papan.push(o);
				if (o.morphTargetInfluences) (this.kelopak ||= []).push(o);
				if (m.name === 'Material.007') this.#baju(m, logo, punggung);
			}
		});
		// Label dada di file Blender dipasang saat rangka sedikit berpose; di pose dasar ia tenggelam 2 cm, jadi dimajukan ke permukaan saku.
		for (const o of papan) {
			if (o.name.startsWith('Plane')) {
				o.position.y += .008;
				o.position.z += .03;
				o.updateMatrixWorld();
			}
			this.b.spine002.attach(o);
		}
		this.akarTulang = this.b.spine.parent;
		const g = (a, b) => this.b[a].userData.pos.distanceTo(this.b[b].userData.pos);
		this.pl = [g('upper_armL', 'forearmL'), g('forearmL', 'handL')];
		this.pk = [g('thighL', 'shinL'), g('shinL', 'footL')];
	}
	// Baju di file Blender memakai dua gambar di atas warna dasar (logo di bahu, tulisan di punggung). Urutan campurnya disamakan.
	#baju(m, logo, punggung) {
		m.onBeforeCompile = sh => {
			sh.uniforms.gLogo = {
				value: logo
			};
			sh.uniforms.gPunggung = {
				value: punggung
			};
			sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 uv1; attribute vec2 uv2; varying vec2 vA; varying vec2 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvA=uv1; vB=uv2;');
			sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D gLogo; uniform sampler2D gPunggung; varying vec2 vA; varying vec2 vB;').replace('#include <color_fragment>', '#include <color_fragment>\nvec4 cA=texture2D(gLogo,vA); cA.a*=step(0.,min(min(vA.x,1.-vA.x),min(vA.y,1.-vA.y))); diffuseColor.rgb=mix(diffuseColor.rgb,cA.rgb,cA.a); vec4 cB=texture2D(gPunggung,vB); cB.a*=step(0.,min(min(vB.x,1.-vB.x),min(vB.y,1.-vB.y))); diffuseColor.rgb=mix(diffuseColor.rgb,cB.rgb,cB.a);');
		};
	}
	ukuran(w, h, {
		bawah = .16,
		lebar = 4.4
	} = {}) {
		// lebar = satuan dunia yang masuk ke lebar kanvas; kaki berdiri di garis `bawah` (satuan dunia) dari tepi bawah
		this.w = w;
		this.h = h;
		this.r.setPixelRatio(this.rasio);
		this.r.setSize(w, h, false);
		const tinggiDunia = lebar * h / w,
			jarak = tinggiDunia / 2 / Math.tan(this.cam.fov * Math.PI / 360);
		this.cam.aspect = w / h;
		this.cam.position.set(0, tinggiDunia / 2 - bawah, jarak);
		this.cam.near = jarak - 5;
		this.cam.far = jarak + 5;
		this.cam.updateProjectionMatrix();
		this.pxPerSatuan = w / lebar;
	}
	pose(nama, ulang) {
		if (this.nama === nama && !ulang) return;
		if (nama === 'improv') POSE.improv = racik();
		this.nama = nama;
		this.t = 0;
		// Satu putaran penuh sama dengan diam: tanpa ini ia berputar balik setelah berputar
		for (let i = LETAK.putar; i < LETAK.putar + 3; i++) this.x[i] -= Math.round(this.x[i] / TAU) * TAU;
	}
	langsung() {
		this.sasar = datar(POSE[this.nama](this.t));
		this.x.set(this.sasar);
		this.v.fill(0);
	}
	hentak(k = 1) {
		this.vg -= 5 * k;
	}
	putarTulang(n, x, y, z) {
		const b = this.b[n];
		if (!b) return;
		_q.setFromEuler(_e.set(x, y, z));
		const u = b.userData;
		b.quaternion.copy(u.Pi).multiply(_q).multiply(u.P).multiply(u.q0);
	}
	langkah(dt) {
		dt = Math.min(dt, .05);
		this.dt = dt;
		this.jam += dt;
		this.t += dt;
		const T = this.sasar = datar(POSE[this.nama](this.t)),
			n = Math.ceil(dt / .012),
			h = dt / n;
		for (let j = 0; j < n; j++) {
			for (let i = 0; i < N; i++) {
				const w = KAKU[i];
				this.v[i] += (w * w * (T[i] - this.x[i]) - 2 * REDAM[i] * w * this.v[i]) * h;
				this.x[i] += this.v[i] * h;
			}
			this.vg += (-420 * this.gepeng - 20 * this.vg) * h;
			this.gepeng += this.vg * h;
		}
		const e = (v, m, k) => v + (m - v) * (1 - Math.exp(-k * dt));
		this.jalan = e(this.jalan, this.jalanMau, 11);
		let d = this.arahMau - this.arah;
		this.arah += d * (1 - Math.exp(-9 * dt));
		for (const i of [0, 1]) this.lirik[i] = e(this.lirik[i], this.lirikMau[i], 7);
		this.kedipLagi -= dt;
		if (this.kedipLagi < 0) {
			this.kedip = 1;
			this.kedipLagi = Math.random() < .18 ? .22 : 1.8 + Math.random() * 3.4;
		}
		this.kedip = Math.max(0, this.kedip - dt * 6.5);
		this.#pasang();
	}
	#pasang() {
		const x = this.x,
			o = k => LETAK[k],
			b = this.b,
			j = this.jalan,
			f = this.fase * TAU,
			nafas = s(this.jam * 2.1);
		const p = o('pinggul'),
			da = o('dada'),
			ke = o('kepala'),
			lr = 1 + this.lari * .9;
		// Lapisan jalan: pinggul naik turun, badan melawan ayunan kaki
		const jy = j * (-.03 + Math.abs(c(f)) * .045 * lr),
			jr = j * s(f) * .07,
			jw = j * s(f) * .10;
		const sp = b.spine,
			u = sp.userData;
		sp.position.copy(u.p0).add(_v.set(x[p] + j * s(f) * .035, x[p + 1] + jy, x[p + 2]).applyQuaternion(u.Pi));
		this.putarTulang('spine', x[p + 3] + j * .05 * lr, x[p + 4] + jw, x[p + 5] + jr);
		this.putarTulang('spine002', x[da] + nafas * .012, x[da + 1] - jw * 1.6, x[da + 2] - jr * 1.4);
		const [lx, ly] = this.lirik;
		this.putarTulang('spine004', x[ke] * .35, x[ke + 1] * .35 + lx * .16, x[ke + 2] * .35);
		this.putarTulang('spine006', x[ke] * .65 - ly * .18 - j * .04 + j * c(f * 2) * .02, x[ke + 1] * .65 + lx * .34 + jw * .5, x[ke + 2] * .65 - jr * .5);
		this.putarTulang('eyeL', -ly * .16, lx * .22, 0);
		this.putarTulang('eyeR', -ly * .16, lx * .22, 0);
		const mk = o('muka'),
			paruh = jepit(x[mk + 1], 0, 1.2);
		this.putarTulang('spine007', paruh * .42, 0, 0);
		this.putarTulang('spine008', -paruh * .10, 0, 0);
		const lid = jepit(Math.max(x[mk], this.kedip > 0 ? s(this.kedip * Math.PI) : 0));
		for (const m of this.kelopak || []) m.morphTargetInfluences[0] = lid;
		const ek = o('ekor'),
			ey = x[ek + 1] + s(this.jam * 1.6) * .06 + j * s(f) * .25;
		this.putarTulang('spine011', x[ek] * .5, ey * .4, 0);
		this.putarTulang('spine012', x[ek] * .5, ey * .5, 0);
		this.putarTulang('spine013', x[ek] * .4, ey * .6, 0);
		// FK badan
		for (const n of ['spine', 'spine002', 'shoulderL', 'shoulderR']) this.#fk(b[n]);
		const Qd = _qa.copy(b.spine002.userData.Qw).multiply(_qb.copy(b.spine002.userData.W).invert());
		const bahu = this._bahu ||= {};
		for (const sisi of ['L', 'R']) {
			const A = b['upper_arm' + sisi];
			A.quaternion.copy(A.userData.q0);
			this.#fk(A);
			(bahu[sisi] ||= new V()).copy(A.userData.Pw);
		}
		this.alat.langkah(this.dt || 0, this.t, Qd, b.spine002.userData.Pw, b.spine002.userData.pos, bahu);
		for (const sisi of ['L', 'R']) {
			const m = sisi === 'L' ? 1 : -1,
				a = o(sisi),
				fy = f + (sisi === 'L' ? Math.PI : 0);
			// Lengan berayun berlawanan dengan kaki
			const ay = s(fy + Math.PI / 2) * .24 * lr * j,
				T = _t.set(m * x[a], x[a + 1] + Math.abs(ay) * .18 + this.lari * j * .12, x[a + 2] + ay);
			T.applyQuaternion(Qd).add(bahu[sisi]);
			const g = this.alat.tangan[sisi],
				w = g.ada ? halus(this.alat.w) : 0;
			if (w) T.lerp(g.pergelangan, w);
			this.#ik('upper_arm' + sisi, 'forearm' + sisi, 'hand' + sisi, T, _k.set(m * .5, -.5, -.9).applyQuaternion(Qd), this.pl);
			this.putarTulang('hand' + sisi, x[a + 3], m * -x[a + 4], m * x[a + 5]);
			if (w) {
				const H = b['hand' + sisi];
				_qb.copy(H.parent.userData.Qw).invert().multiply(_q.copy(g.q).multiply(H.userData.W));
				H.quaternion.slerp(_qb, w);
			}
			this.#jari(sisi, m, jepit(campur(campur(x[a + 6], .7, j * this.lari), g.kepal, w), 0, 1));
			const kk = o('K' + sisi),
				fk = ((this.fase + (sisi === 'L' ? 0 : .5)) % 1 + 1) % 1,
				A = .20 * lr;
			let kz, ky, kt;
			if (fk < .5) {
				kz = A * (1 - 4 * fk);
				ky = 0;
				kt = fk > .38 ? (fk - .38) * 3 : 0;
			} else {
				const q = (fk - .5) * 2;
				kz = -A + 2 * A * halus(q);
				ky = s(q * Math.PI) * .15 * lr;
				kt = campur(.36, -.35, halus(q));
			}
			const rest = b['foot' + sisi].userData.pos;
			T.set(rest.x + m * campur(x[kk], -.05, j), rest.y + campur(x[kk + 1], ky, j), rest.z + campur(x[kk + 2], kz, j));
			this.#ik('thigh' + sisi, 'shin' + sisi, 'foot' + sisi, T, _k.set(m * .15, 0, 1), this.pk);
			const ft = b['foot' + sisi],
				fu = ft.userData;
			_q.setFromEuler(_e.set(campur(x[kk + 3], kt, j), 0, 0)).multiply(fu.W);
			ft.quaternion.copy(ft.parent.userData.Qw).invert().multiply(_q);
		}
		const pu = o('putar'),
			ge = o('geser'),
			g = jepit(this.gepeng, -.3, .3);
		this.akar.rotation.set(x[pu], x[pu + 1], x[pu + 2]);
		// Jungkir balik berporos di perut, bukan di telapak kaki
		const poros = this.nama === 'jungkir' ? 1.5 : 0;
		this.akar.position.set(x[ge], x[ge + 1] + poros * (1 - c(x[pu])), x[ge + 2] - poros * s(x[pu]));
		this.akar.scale.set(1 - g * .5, 1 + g, 1 - g * .5);
		this.luar.rotation.set(0, this.arah, this.goyang);
	}
	#fk(t) {
		const u = t.userData,
			p = t.parent;
		if (p.isBone) {
			u.Pw ||= new V();
			u.Qw ||= new Q();
			const pu = p.userData;
			u.Pw.copy(t.position).applyQuaternion(pu.Qw).add(pu.Pw);
			u.Qw.copy(pu.Qw).multiply(t.quaternion);
		} else {
			u.Pw ||= new V();
			u.Qw ||= new Q();
			p.getWorldPosition;
			u.Pw.copy(t.position).applyQuaternion(u.P).add(this.#akarP(p));
			u.Qw.copy(u.P).multiply(t.quaternion);
		}
	}
	#akarP(p) {
		return this._ap ||= p.position.clone();
	}
	#ik(a, d, h, T, kutub, [l1, l2]) {
		const A = this.b[a],
			D = this.b[d],
			H = this.b[h],
			ua = A.userData;
		A.quaternion.copy(ua.q0);
		this.#fk(A);
		const S = ua.Pw;
		const arah = _d.copy(T).sub(S);
		let L = arah.length();
		L = jepit(L, Math.abs(l1 - l2) + .02, l1 + l2 - .004);
		arah.normalize();
		const ca = jepit((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1),
			sa = Math.sqrt(1 - ca * ca);
		kutub.addScaledVector(arah, -kutub.dot(arah)).normalize();
		const siku = _s.copy(arah).multiplyScalar(ca).addScaledVector(kutub, sa).normalize();
		this.#hadap(A, D, siku);
		D.quaternion.copy(D.userData.q0);
		this.#fk(D);
		_d.multiplyScalar(L).add(S).sub(D.userData.Pw).normalize();
		this.#hadap(D, H, _d);
	}
	#hadap(t, anak, arah) {
		const u = t.userData;
		_n.copy(anak.position).applyQuaternion(u.Qw).normalize();
		_q.setFromUnitVectors(_n, arah);
		u.Qw.premultiply(_q);
		t.quaternion.copy(t.parent.userData.Qw).invert().multiply(u.Qw);
	}
	#jari(sisi, m, k) {
		for (const n of ['f_index', 'f_middle', 'f_ring', 'f_pinky']) {
			const i = n === 'f_index' ? .75 : 1;
			this.putarTulang(n + '01' + sisi, 0, 0, -m * k * 1.1 * i);
			this.putarTulang(n + '02' + sisi, 0, 0, -m * k * 1.3 * i);
			this.putarTulang(n + '03' + sisi, 0, 0, -m * k * .8 * i);
		}
		this.putarTulang('thumb02' + sisi, 0, m * k * .5, -m * k * .3);
		this.putarTulang('thumb03' + sisi, 0, m * k * .6, 0);
	}
	/** Topi hari besar, atau kosong untuk melepasnya. Menempel di kepala; model dan bajunya tidak berubah. */
	topi(nama) {
		this.kepala ||= new Kepala(this.b.spine006);
		this.kepala.pakai(nama || null);
	}
	/** Benda yang dipegang; tangan dihitung menuju titik pegangnya di #pasang. Baju dan badan tidak ditambah apa pun. */
	benda(nama) {
		this.alat.pakai(nama);
	}
	/** Mengunduh benda lebih dulu supaya langsung ada saat dipakai. */
	siapkanBenda() {
		return this.alat.muat();
	}
	bendaSiap(nama) {
		return this.alat.siap(nama);
	}
	/** Tulisan di papan yang dipegang: satu baris besar, atau besar dan keterangan. */
	tulis(teks) {
		this.benda('papan');
		this.alat.tulis(teks);
	}
	gambar() {
		this.r.render(this.s, this.cam);
	}
	/** Melepas memori kartu grafis saat Enco dimatikan. */
	buang() {
		janji = undefined;
		this.alat.buang();
		this.s.traverse(o => {
			o.geometry?.dispose();
			for (const m of [].concat(o.material || [])) {
				for (const v of Object.values(m)) if (v?.isTexture) v.dispose();
				m.dispose();
			}
		});
		this.r.dispose();
		this.r.forceContextLoss();
	}
	/** Menyiapkan tekstur satu per satu dan merakit shader tanpa menahan halaman, sebelum gambar pertama. */
	async hangat() {
		// Gambar baju dipakai lewat shader sendiri, jadi tidak terlihat sebagai milik material
		const t = new Set(this.gambarBaju);
		const bahan = new Map();
		this.s.traverse(o => {
			for (const m of [].concat(o.material || [])) {
				if (!bahan.has(m)) bahan.set(m, o);
				for (const v of Object.values(m)) if (v?.isTexture) t.add(v);
			}
		});
		for (const x of t) {
			this.r.initTexture(x);
			await jeda();
		}
		for (const o of bahan.values()) {
			await this.r.compileAsync(o, this.cam, this.s);
			await jeda();
		}
		this.gambar();
		await jeda();
	}
}
const _q = new Q(),
	_qa = new Q(),
	_qb = new Q(),
	_e = new E(),
	_v = new V(),
	_t = new V(),
	_k = new V(),
	_d = new V(),
	_s = new V(),
	_n = new V();
export { THREE, jepit, campur, halus };
