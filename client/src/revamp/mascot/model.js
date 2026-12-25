// Tubuh Enco: rangka asli dari berkas perancangnya, digerakkan di browser. Antarmuka bertipe ada di model.d.ts.
// Enco hidup: rangka asli dari maskot-ti.blend, digerakkan di browser.
// Bentuk, warna, dan baju tidak diubah; berkas ini hanya memutar tulang, menutup kelopak, dan membuka paruh.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
// Versi JavaScript murni: situs dan bingkai yang melarang WebAssembly tetap bisa menampilkan Enco
import { createDecoder } from './decoder.js';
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
		this.nama = nama;
		this.t = 0;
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
		for (const sisi of ['L', 'R']) {
			const m = sisi === 'L' ? 1 : -1,
				a = o(sisi),
				fy = f + (sisi === 'L' ? Math.PI : 0);
			// Lengan berayun berlawanan dengan kaki
			const ay = s(fy + Math.PI / 2) * .24 * lr * j,
				T = _t.set(m * x[a], x[a + 1] + Math.abs(ay) * .18 + this.lari * j * .12, x[a + 2] + ay);
			this.#ik('upper_arm' + sisi, 'forearm' + sisi, 'hand' + sisi, T, _k.set(m * .5, -.5, -.9), this.pl, Qd);
			this.putarTulang('hand' + sisi, x[a + 3], m * -x[a + 4], m * x[a + 5]);
			this.#jari(sisi, m, jepit(campur(x[a + 6], .7, j * this.lari), 0, 1));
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
			this.#ik('thigh' + sisi, 'shin' + sisi, 'foot' + sisi, T, _k.set(m * .15, 0, 1), this.pk, null);
			const ft = b['foot' + sisi],
				fu = ft.userData;
			_q.setFromEuler(_e.set(campur(x[kk + 3], kt, j), 0, 0)).multiply(fu.W);
			ft.quaternion.copy(ft.parent.userData.Qw).invert().multiply(_q);
		}
		const pu = o('putar'),
			ge = o('geser'),
			g = jepit(this.gepeng, -.3, .3);
		this.akar.rotation.set(x[pu], x[pu + 1], x[pu + 2]);
		this.akar.position.set(x[ge], x[ge + 1], x[ge + 2]);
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
	#ik(a, d, h, T, kutub, [l1, l2], Qd) {
		const A = this.b[a],
			D = this.b[d],
			H = this.b[h],
			ua = A.userData;
		A.quaternion.copy(ua.q0);
		this.#fk(A);
		const S = ua.Pw;
		if (Qd) {
			T.applyQuaternion(Qd).add(S);
			kutub.applyQuaternion(Qd);
		}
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
	// Benda yang dipegang. Baju dan badan tidak ditambah apa pun.
	benda(nama) {
		if (this._benda === nama) return;
		this._benda = nama;
		this.alat ||= {};
		for (const k in this.alat) this.alat[k].visible = false;
		if (!nama) return;
		if (!this.alat[nama]) {
			const gr = new THREE.Group(),
				kotak = (w, h, d, warna, x = 0, y = 0, z = 0, rx = 0, kasar = .6) => {
					const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({
						color: warna,
						roughness: kasar
					}));
					o.position.set(x, y, z);
					o.rotation.x = rx;
					gr.add(o);
					return o;
				};
			if (nama === 'laptop') {
				kotak(.86, .035, .56, 0xc9d3e0, 0, 0, 0, 0, .35);
				kotak(.86, .58, .03, 0xc9d3e0, 0, .28, .36, .28, .35);
				kotak(.12, .12, .005, 0x81bfe8, 0, .28, .385, .28, .4);
				gr.position.set(0, .66, .66);
			}
			if (nama === 'kardus') {
				kotak(.92, .66, .62, 0xc08a55);
				kotak(.16, .665, .625, 0xe0b987);
				kotak(.26, .2, .01, 0xf1f6fa, .24, .08, .315);
				gr.position.set(0, 1.12, .82);
			}
			if (nama === 'kamera') {
				kotak(.52, .34, .2, 0x22262c);
				kotak(.52, .1, .205, 0xb9c2cc, 0, .12, 0, 0, .3);
				const l = new THREE.Mesh(new THREE.CylinderGeometry(.13, .15, .2, 24), new THREE.MeshStandardMaterial({
					color: 0x11151b,
					roughness: .25
				}));
				l.rotation.x = Math.PI / 2;
				l.position.set(0, -.02, .18);
				gr.add(l);
				gr.position.set(0, 1.66, .86);
			}
			if (nama === 'koran') {
				kotak(.5, .64, .02, 0xf4f1ea, -.25, 0, 0).rotation.y = .35;
				kotak(.5, .64, .02, 0xe9e5db, .25, 0, 0).rotation.y = -.35;
				kotak(.36, .08, .022, 0x122245, -.25, .2, -.012).rotation.y = .35;
				gr.position.set(0, 1.2, .78);
			}
			this.alat[nama] = gr;
			this.akar.add(gr);
		}
		this.alat[nama].visible = true;
	}
	gambar() {
		this.r.render(this.s, this.cam);
	}
	/** Melepas memori kartu grafis saat Enco dimatikan. */
	buang() {
		janji = undefined;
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
