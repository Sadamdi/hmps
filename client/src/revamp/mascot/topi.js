// Topi dan hiasan kepala untuk hari besar. Menempel di tulang kepala; model, baju, dan bulunya tidak diubah.
import * as THREE from 'three';

const V2 = THREE.Vector2,
	V3 = THREE.Vector3,
	TAU = Math.PI * 2;
const mat = (warna, kasar = .7, o) => new THREE.MeshStandardMaterial({ color: warna, roughness: kasar, ...o });
const pasang = (gr, geo, m, x = 0, y = 0, z = 0) => {
	const o = new THREE.Mesh(geo, m);
	o.position.set(x, y, z);
	gr.add(o);
	return o;
};
/** Bentuk putar dari titik [jari-jari, tinggi]. */
const putar = (titik, n = 40) => new THREE.LatheGeometry(titik.map(([r, y]) => new V2(Math.max(r, .0001), y)), n);
const pipa = (titik, r, n = 32) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(titik.map(p => new V3(...p))), n, r, 10);
const bintang = (r, dalam = .45) => {
	const b = new THREE.Shape();
	for (let i = 0; i < 10; i++) {
		const a = Math.PI * i / 5,
			q = i % 2 ? r * dalam : r;
		b[i ? 'lineTo' : 'moveTo'](Math.sin(a) * q, Math.cos(a) * q);
	}
	b.closePath();
	return new THREE.ExtrudeGeometry(b, { depth: .05, bevelSize: .012, bevelThickness: .012, bevelSegments: 2 });
};
const kelopak = (gr, x, y, z, r, warna, tengah = 0xf5be3c) => {
	const g = new THREE.Group();
	for (let i = 0; i < 5; i++) {
		const a = TAU * i / 5,
			k = pasang(g, new THREE.SphereGeometry(r * .55, 12, 8), mat(warna, .8), Math.cos(a) * r * .6, Math.sin(a) * r * .6, 0);
		k.scale.z = .45;
	}
	pasang(g, new THREE.SphereGeometry(r * .34, 12, 8), mat(tengah, .6), 0, 0, r * .16);
	g.position.set(x, y, z);
	g.lookAt(x * 3, y * 1.4 + .2, z * 3);
	gr.add(g);
};
/** Lingkaran di atas kepala: jari-jari kiri-kanan dan depan-belakang. */
const RX = .46,
	RZ = .42;
const lingkar = (rx, rz, y = 0) => Array.from({ length: 25 }, (_, i) => [Math.cos(TAU * i / 24) * rx, y, Math.sin(TAU * i / 24) * rz]);

export const TOPI = {
	santa(g) {
		const merah = mat(0xc9302c, .85),
			putih = mat(0xf4f1ea, 1);
		pasang(g, new THREE.TorusGeometry(.43, .1, 14, 40), putih).rotation.x = Math.PI / 2;
		pasang(g, putar([[.42, 0], [.40, .16], [.33, .34], [.23, .5]]), merah);
		pasang(g, pipa([[0, .44, 0], [.06, .64, 0], [.24, .74, .02], [.44, .62, .06], [.52, .42, .08]], .15), merah).scale.set(1, 1, 1);
		pasang(g, new THREE.SphereGeometry(.13, 20, 14), putih, .53, .34, .09);
	},
	pesta(g) {
		pasang(g, putar([[.33, 0], [0, .86]]), mat(0x2e9be6, .6));
		for (let i = 0; i < 3; i++) pasang(g, new THREE.TorusGeometry(.33 * (1 - (.14 + i * .25)) + .012, .026, 8, 36), mat([0xf5be3c, 0xf4f1ea, 0xe5372b][i], .6), 0, .86 * (.14 + i * .25), 0).rotation.x = Math.PI / 2;
		for (let i = 0; i < 12; i++) {
			const o = pasang(g, new THREE.ConeGeometry(.035, .22, 6), mat([0xf5be3c, 0xe5372b, 0xf4f1ea][i % 3], .6), Math.cos(TAU * i / 12) * .07, .9, Math.sin(TAU * i / 12) * .07);
			o.rotation.set(Math.sin(TAU * i / 12) * .9, 0, -Math.cos(TAU * i / 12) * .9);
		}
	},
	peci(g) {
		const h = mat(0x14161c, .95);
		const o = pasang(g, putar([[.44, 0], [.445, .02], [.42, .36], [.40, .385], [0, .39]]), h);
		o.scale.z = 1.12;
		const lis = pasang(g, new THREE.TorusGeometry(.44, .012, 8, 48), mat(0x2b2f3a, .8), 0, .03, 0);
		lis.rotation.x = Math.PI / 2;
		lis.scale.y = 1.12;
	},
	pecihijau(g) {
		pasang(g, putar([[.44, 0], [.445, .02], [.42, .34], [.39, .37], [0, .38]]), mat(0x1f7a45, .95)).scale.z = 1.12;
		for (let i = 0; i < 16; i++) {
			const o = pasang(g, new THREE.OctahedronGeometry(.045), mat(0xf5be3c, .5), Math.cos(TAU * i / 16) * .435, .17, Math.sin(TAU * i / 16) * .49);
			o.scale.set(.7, 1.3, .7);
		}
	},
	caping(g) {
		pasang(g, putar([[.86, -.03], [.9, .0], [.45, .25], [.1, .47], [0, .5]]), mat(0xd8b45a, .9, { side: THREE.DoubleSide }));
		for (let i = 1; i < 6; i++) pasang(g, new THREE.TorusGeometry(.9 - i * .15, .012, 6, 48), mat(0xb98f3c, .9), 0, .01 + i * .083, 0).rotation.x = Math.PI / 2;
	},
	pantai(g) {
		const j = mat(0xe8cf8f, .95, { side: THREE.DoubleSide });
		pasang(g, putar([[.82, -.05], [.8, -.01], [.42, .02], [.40, .26], [.32, .36], [0, .39]]), j);
		pasang(g, putar([[.43, .02], [.415, .14], [.405, .14], [.42, .02]]), mat(0xe75b1d, .7));
	},
	ikat(g) {
		for (const [y, w] of [[.10, 0xd3392f], [-.02, 0xf4f1ea]]) pasang(g, pipa(lingkar(RX + .03, RZ + .05, y), .066, 60), mat(w, .8));
		for (const k of [-1, 1]) pasang(g, pipa([[.1 * k, .02, -.46], [.22 * k, .1, -.6], [.34 * k, -.12, -.66]], .055), mat(k > 0 ? 0xd3392f : 0xf4f1ea, .8));
	},
	toga(g) {
		const h = mat(0x15171d, .85);
		pasang(g, putar([[.44, -.02], [.43, .2], [0, .22]]), h);
		pasang(g, new THREE.BoxGeometry(1.12, .05, 1.12), h, 0, .25, 0).rotation.y = Math.PI / 4;
		pasang(g, new THREE.SphereGeometry(.045, 12, 8), mat(0xf2b93b, .5), 0, .29, 0);
		pasang(g, pipa([[0, .29, 0], [.3, .3, .2], [.52, .26, .34], [.55, .02, .37]], .016), mat(0xf2b93b, .5));
		pasang(g, new THREE.ConeGeometry(.055, .2, 10), mat(0xf2b93b, .6), .55, -.08, .37);
	},
	blangkon(g) {
		const c = mat(0x5a3a22, .85);
		pasang(g, putar([[.45, 0], [.47, .06], [.44, .22], [.3, .33], [0, .36]]), c).scale.z = 1.08;
		pasang(g, new THREE.SphereGeometry(.13, 16, 12), c, 0, .06, -.52);
		for (let r = 0; r < 2; r++) for (let i = 0; i < 14; i++) pasang(g, new THREE.OctahedronGeometry(.036), mat(0xe8cf9a, .7), Math.cos(TAU * (i + r / 2) / 14) * (.468 - r * .035), .08 + r * .12, Math.sin(TAU * (i + r / 2) / 14) * (.505 - r * .035));
		pasang(g, pipa([[-.3, .02, .4], [0, .2, .5], [.3, .02, .4]], .03), mat(0xe8cf9a, .7));
	},
	bunga(g) {
		pasang(g, pipa(lingkar(RX, RZ, .02), .04, 60), mat(0x4c9e45, .9));
		const w = [0xf4f1ea, 0xf08fb4, 0xf4f1ea, 0xf5be3c];
		for (let i = 0; i < 11; i++) kelopak(g, Math.cos(TAU * i / 11) * RX, .05, Math.sin(TAU * i / 11) * RZ, i % 2 ? .13 : .17, w[i % 4], i % 4 === 3 ? 0xe75b1d : 0xf5be3c);
	},
	melati(g) {
		pasang(g, pipa(lingkar(RX, RZ, .02), .035, 60), mat(0x4c9e45, .9));
		for (let i = 0; i < 14; i++) kelopak(g, Math.cos(TAU * i / 14) * RX, .05, Math.sin(TAU * i / 14) * RZ, .12, 0xf8f6ee, 0xf1e1b4);
	},
	merahemas(g) {
		pasang(g, putar([[.45, -.02], [.46, .08], [.4, .26], [.24, .38], [0, .42]]), mat(0xc0271f, .7));
		pasang(g, putar([[.465, -.03], [.485, .02], [.475, .09], [.45, .08]]), mat(0xf2b93b, .45, { metalness: .3 }));
		pasang(g, new THREE.SphereGeometry(.085, 18, 12), mat(0xf2b93b, .4, { metalness: .3 }), 0, .45, 0);
		for (let i = 0; i < 6; i++) pasang(g, pipa([[Math.cos(TAU * i / 6) * .44, .1, Math.sin(TAU * i / 6) * .44], [Math.cos(TAU * i / 6) * .38, .27, Math.sin(TAU * i / 6) * .38], [Math.cos(TAU * i / 6) * .1, .41, Math.sin(TAU * i / 6) * .1]], .014), mat(0xf2b93b, .45));
	},
	helm(g) {
		pasang(g, putar([[.62, -.03], [.63, 0], [.48, .03], [.46, .16], [.36, .32], [.18, .41], [0, .43]]), mat(0xf5be3c, .35));
		pasang(g, pipa([[0, .1, .47], [0, .36, .32], [0, .45, 0], [0, .36, -.32], [0, .1, -.47]], .045), mat(0xf5be3c, .35));
	},
	daun(g) {
		pasang(g, pipa(lingkar(RX, RZ, .02), .035, 60), mat(0x7a5a42, .9));
		for (let i = 0; i < 18; i++) {
			const a = TAU * i / 18,
				o = pasang(g, new THREE.SphereGeometry(.11, 12, 8), mat(i % 2 ? 0x4c9e45 : 0x86bf4b, .85), Math.cos(a) * RX, .06 + (i % 3) * .03, Math.sin(a) * RZ);
			o.scale.set(.45, 1.15, .28);
			o.rotation.set(Math.sin(a) * .5, -a, .7);
		}
	},
	bandana(g) {
		pasang(g, pipa(lingkar(RX + .02, RZ + .04, .02), .06, 60), mat(0x2e9be6, .8));
		const b = pasang(g, bintang(.16), mat(0xf5be3c, .5), 0, .03, .5);
		b.rotation.x = -.1;
	},
	telinga(g) {
		pasang(g, pipa([[-.42, -.04, .05], [-.3, .2, .05], [0, .28, .05], [.3, .2, .05], [.42, -.04, .05]], .035), mat(0xe75b1d, .7));
		for (const k of [-1, 1]) {
			const o = pasang(g, new THREE.SphereGeometry(.12, 16, 12), mat(0xee7b1b, .6), .22 * k, .32, .05);
			o.scale.set(1.1, .9, 1);
			pasang(g, new THREE.ConeGeometry(.025, .09, 6), mat(0x4c9e45, .8), .22 * k, .45, .05);
		}
	},
	headphone(g) {
		pasang(g, pipa([[-.8, -.34, 0], [-.7, .02, 0], [-.42, .24, 0], [0, .32, 0], [.42, .24, 0], [.7, .02, 0], [.8, -.34, 0]], .045), mat(0x1b3566, .5));
		for (const k of [-1, 1]) {
			const o = pasang(g, new THREE.CylinderGeometry(.2, .22, .16, 28), mat(0x48bef4, .5), .8 * k, -.4, 0);
			o.rotation.z = Math.PI / 2;
		}
	},
};

/** Dudukan topi di atas kepala: tinggi, maju-mundur, kemiringan, ukuran. Yang melingkari kepala duduk lebih rendah. */
export const PUNCAK = [2.9, .06, -.1, 1.16];
const LINGKAR = [2.86, .1, -.2, 1.42];
const DUDUK = { ikat: LINGKAR, bunga: LINGKAR, melati: LINGKAR, daun: LINGKAR, bandana: LINGKAR, headphone: [2.72, .06, -.05, 1.35], telinga: [3, .12, -.1, 1.15], caping: [3.02, .06, -.1, 1.12], pantai: [2.93, .06, -.1, 1.14], pesta: [2.98, .06, -.08, 1.05], helm: [2.92, .06, -.1, 1.12] };

export class Kepala {
	constructor(tulang) {
		this.tulang = tulang;
		this.jadi = {};
		this.nama = null;
	}
	/** Nama topi dari daftar TOPI, atau null untuk melepasnya. */
	pakai(nama) {
		if (nama === this.nama) return;
		this.nama = nama;
		for (const k in this.jadi) this.jadi[k].visible = k === nama;
		if (!nama || !TOPI[nama] || this.jadi[nama]) return;
		const g = this.jadi[nama] = new THREE.Group(),
			d = this.tulang.userData;
		TOPI[nama](g);
		// Letak di atas kepala pada pose dasar, lalu diikat ke tulangnya
		const [tinggi, maju, miring, ukuran] = DUDUK[nama] || PUNCAK;
		const puncak = new V3(0, tinggi, maju).sub(d.pos).applyQuaternion(d.W.clone().invert());
		g.position.copy(puncak);
		g.quaternion.copy(d.W).invert().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(miring, 0, 0)));
		g.scale.setScalar(ukuran);
		this.tulang.add(g);
	}
}
