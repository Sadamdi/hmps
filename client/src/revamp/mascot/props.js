// Benda yang dipakai Enco. Setiap benda punya titik pegang; tangannya dihitung menuju titik itu, jadi selalu benar-benar menggenggam.
// Benda mengikuti badan lewat pegas (ada rasa berat), dan kain bendera disimulasikan dengan angin dan gravitasi.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createDecoder } from './decoder.js';

const V = THREE.Vector3,
	Q = THREE.Quaternion,
	TAU = Math.PI * 2,
	s = Math.sin,
	jepit = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

/** Jangkauan pergelangan dari bahu, sedikit di bawah panjang lengan supaya siku tidak terkunci lurus. */
const JANGKAU = .505;
/** Dari pergelangan ke tengah genggaman pada pose dasar: sejauh pangkal jari, lalu turun ke permukaan telapak. */
const KE_JARI = .36,
	KE_TELAPAK = .10;

// Arah pegang dalam koordinat benda: telapak = arah telapak menekan, jempol = arah ibu jari. r = jari-jari batang yang digenggam.
const samping = (x, y, z, kepal, o) => ({
	R: { p: [-x, y, z], telapak: [1, 0, 0], jempol: [0, 1, 0], kepal, ...o },
	L: { p: [x, y, z], telapak: [-1, 0, 0], jempol: [0, 1, 0], kepal, ...o }
});
const batang = (y, r, kepal = .86, telapak = [1, 0, 0]) => ({ R: { p: [0, y, 0], telapak, jempol: [0, 1, 0], r, kepal } });

/**
 * letak: posisi di depan dada saat berdiri. putar: kemiringan. gerak(t, o): mengubah letak dan putar menurut waktu.
 * model: nama di berkas benda; buat: dirakit di sini.
 */
const BENDA = {
	laptop: { buat: laptop, letak: [0, .80, .82], pegang: {
		R: { p: [-.18, .05, -.02], telapak: [0, -1, 0], jempol: [1, 0, 0], kepal: .3 },
		L: { p: [.18, .05, -.02], telapak: [0, -1, 0], jempol: [-1, 0, 0], kepal: .3 }
	}, ketik: 1 },
	kardus: { model: 'kardus', letak: [0, 1.12, .92], pegang: samping(.475, -.12, -.06, .1), berat: 1.6 },
	kamera: { model: 'kamera', letak: [0, 1.60, .92], pegang: samping(.32, -.03, -.06, .5) },
	megafon: { model: 'megafon', letak: [-.50, 1.86, .86], putar: [-.12, -.42, 0], pegang: batang(-.25, .05), gerak: (t, o) => { o.putar[0] += s(t * 14) * .012; } },
	kaca: { model: 'kaca', buat: lensa, letak: [-.40, 2.02, .92], putar: [0, 0, .12], pegang: batang(-.50, .045), gerak: (t, o) => {
		o.letak[0] += s(t * 1.1) * .12;
		o.letak[1] += s(t * 1.7) * .05;
	} },
	piala: { buat: piala, letak: [0, 1.34, .88], pegang: samping(.15, -.10, 0, .5), berat: 1.3, gerak: (t, o) => { o.letak[1] += Math.abs(s(t * 4)) * .12; } },
	gelas: { buat: gelas, letak: [-.22, 1.46, .90], pegang: { R: { p: [-.17, 0, 0], telapak: [1, 0, 0], jempol: [0, 1, 0], kepal: .52 } }, gerak: (t, o) => {
		const m = jepit(s(t * 1.6) * 1.6);
		o.letak[1] += m * .24;
		o.putar[0] -= m * .7;
	} },
	bola: { buat: bola, letak: [0, .74, .70], bebas: 1, gerak: (t, o) => {
		// Bola ditendang bergantian dengan kaki kanan dan kiri; di udara lintasannya parabola
		const n = t / TENDANG,
			q = n % 1,
			ke = Math.floor(n) % 2 ? 1 : -1;
		o.letak[0] = ke * (.27 - .54 * q);
		o.letak[1] = .72 + 4 * .92 * q * (1 - q);
		o.putar[0] = -t * 5;
		o.putar[2] = ke * q;
	} },
	bantal: { model: 'bantal', letak: [0, 1.06, .90], putar: [-.10, 0, .05], pegang: samping(.44, .02, .02, .34) },
	buku: { model: 'buku', letak: [0, 1.26, .86], putar: [.30, 0, 0], pegang: samping(.44, -.08, -.04, .5) },
	luncur: { buat: luncur, letak: [0, 0, .06], bebas: 1, gerak: (t, o) => { o.putar[2] = s(t * 3) * .02; } },
	koran: { buat: koran, letak: [0, 1.24, .88], putar: [.16, 0, 0], pegang: samping(.50, -.06, -.02, .62), gerak: (t, o) => { o.putar[0] += s(t * 1.1) * .02; } },
	amplop: { buat: amplop, letak: [0, 1.24, .90], putar: [-.12, 0, 0], pegang: samping(.38, -.04, 0, .55) },
	papan: { buat: papan, letak: [0, 1.30, .92], putar: [-.06, 0, 0], pegang: samping(.62, -.16, 0, .4), berat: 1.2 },
	tas: { buat: tas, letak: [-.98, .98, .18], pegang: { R: { p: [0, 0, 0], telapak: [1, 0, 0], jempol: [0, 0, 1], r: .02, kepal: .92 } }, ayun: 1, tegak: 1 },
	bendera: { buat: bendera, letak: [-.98, 1.38, .44], pegang: batang(0, .035, .92, [.8, 0, .6]), gerak: (t, o) => {
		o.putar[2] = .10 + s(t * 3.5) * .13;
		o.letak[0] += s(t * 3.5) * -.05;
	} },
	balon: { buat: balon, letak: [-1.02, 1.62, .42], pegang: batang(0, .018, .92, [.8, 0, .6]), tegak: 1, gerak: (t, o) => { o.putar[2] = s(t * 3) * .08; o.letak[1] += s(t * 3) * .03; } },
	eskrim: { buat: eskrim, letak: [-.20, 1.50, .90], pegang: batang(-.12, .055, .8), gerak: (t, o) => {
		const m = jepit(s(t * 1.9) * 1.7);
		o.letak[1] += m * .22;
		o.letak[2] -= m * .08;
		o.putar[0] -= m * .22;
	} },
	gitar: { buat: gitar, letak: [-.04, .98, .74], putar: [-.10, .10, -1.0], tetap: 1, pegang: {
		R: { p: [.02, .02, .10], telapak: [0, 0, -1], jempol: [.5, 1, 0], kepal: .45 },
		L: { p: [0, .74, 0], telapak: [-.3, 0, -1], jempol: [0, 1, 0], r: .03, kepal: .75 }
	}, petik: 1 },
	payung: { buat: payung, letak: [-1.06, 1.52, .46], putar: [.02, 0, -.24], pegang: batang(0, .04, .92, [.8, 0, .6]), gerak: (t, o) => { o.putar[2] += s(t * 1.8) * .05; } }
};
/** Jeda antara dua tendangan bola, dipakai juga oleh pose kakinya. */
export const TENDANG = .78;

let janji;
/** Satu berkas untuk semua benda. Diunduh sekali, saat halaman sudah tenang atau saat pertama dibutuhkan. */
function muatBenda(alamat) {
	return janji ||= (async () => {
		const r = await fetch(alamat);
		if (!r.ok) throw new Error(`${alamat}: ${r.status}`);
		const pembongkar = createDecoder();
		// Gambar dimuat sebagai <img>: aturan keamanan situs (CSP) tidak mengizinkan fetch ke alamat blob
		const lewatImg = parser => {
			parser.textureLoader = new THREE.TextureLoader(parser.options.manager);
			return { name: 'gambar-biasa' };
		};
		const g = await new GLTFLoader().register(lewatImg).setMeshoptDecoder(pembongkar).parseAsync(await r.arrayBuffer(), '').finally(() => pembongkar.dispose());
		return Object.fromEntries([...g.scene.children].map(o => [o.name, o]));
	})().catch(e => {
		janji = undefined;
		throw e;
	});
}

export class Alat {
	constructor(akar, alamat) {
		this.akar = akar;
		this.alamat = alamat;
		this.jadi = {};
		this.nama = null;
		/** Seberapa jauh tangan sudah berpindah dari pose biasa ke titik pegang. */
		this.w = 0;
		this.pos = new V();
		/** Letak sesudah didekatkan ke jangkauan tangan; pegasnya sendiri tidak ikut digeser supaya benda tidak miring terus. */
		this.akhir = new V();
		this.laju = new V();
		this.q = new Q();
		this.tangan = {};
		for (const sisi of ['L', 'R']) this.tangan[sisi] = { ada: false, pergelangan: new V(), q: new Q(), kepal: 0 };
	}
	async muat() {
		this.contoh ||= await muatBenda(this.alamat);
	}
	/** Benda dari berkas baru bisa dipakai setelah terunduh. */
	siap(nama) {
		return !BENDA[nama]?.model || !!this.contoh;
	}
	pakai(nama) {
		if (this.nama === nama) return;
		this.nama = nama;
		for (const k in this.jadi) this.#tampil(k, false);
		if (!nama) return;
		if (!this.siap(nama)) {
			this.muat().then(() => {
				if (this.nama !== nama) return;
				this.nama = null;
				this.pakai(nama);
			}, () => {});
			this.aktif = null;
			return;
		}
		this.jadi[nama] ||= this.#rakit(nama);
		this.#tampil(nama, true);
		this.aktif = nama;
		this.baru = true;
		this.w = 0;
	}
	#tampil(nama, ya) {
		const gr = this.jadi[nama];
		gr.visible = ya;
		if (gr.userData.lepas) gr.userData.lepas.visible = ya;
	}
	#rakit(nama) {
		const d = BENDA[nama],
			gr = new THREE.Group();
		if (d.model) gr.add(this.contoh[d.model]);
		d.buat?.(gr);
		if (gr.userData.lepas) this.akar.add(gr.userData.lepas);
		this.akar.add(gr);
		return gr;
	}
	tulis(teks) {
		this.jadi.papan?.userData.tulis(teks);
	}
	/** Dipanggil tiap gambar setelah badan digerakkan. `dada` = putaran dada, `titik` = letak dada, `bahu` = kedua pangkal lengan. */
	langkah(dt, t, dada, titik, titik0, bahu) {
		const nama = this.nama && this.aktif;
		this.w = nama ? 1 - (1 - this.w) * Math.exp(-13 * dt) : this.w * Math.exp(-11 * dt);
		if (!nama) {
			if (this.w < .01) this.tangan.L.ada = this.tangan.R.ada = false;
			return;
		}
		const d = BENDA[nama],
			o = { letak: [...d.letak], putar: [...(d.putar || [0, 0, 0])] };
		d.gerak?.(t, o);
		_m.set(...o.letak);
		_q.setFromEuler(_e.set(...o.putar));
		if (!d.bebas) {
			_m.sub(titik0).applyQuaternion(dada).add(titik);
			// Yang digantung selalu jatuh lurus ke bawah, tidak ikut condongnya badan
			if (!d.tegak) _q.premultiply(dada);
		}
		if (this.baru) {
			this.pos.copy(_m);
			this.laju.set(0, 0, 0);
			this.baru = false;
		}
		if (d.bebas) this.pos.copy(_m);else {
			// Pegas: benda berat menyusul lebih lambat
			const w = 30 / (d.berat || 1),
				n = Math.max(1, Math.ceil(dt / .01)),
				h = dt / n;
			for (let i = 0; i < n; i++) {
				this.laju.addScaledVector(_v.copy(_m).sub(this.pos), w * w * h).multiplyScalar(Math.exp(-1.3 * w * h));
				this.pos.addScaledVector(this.laju, h);
			}
		}
		this.q.copy(_q);
		// Tertinggal di belakang gerak badan membuat benda ikut miring; tas yang digantung berayun paling jauh
		const k = d.ayun ? 2.6 : .7;
		_v.copy(this.pos).sub(_m);
		if (!d.bebas) this.q.premultiply(_qa.setFromEuler(_e.set(jepit(-_v.z * k, -.5, .5), 0, jepit(_v.x * k, -.5, .5) + (d.ayun ? s(t * 2.6) * .07 : 0))));
		this.akhir.copy(this.pos);
		for (let i = 0; i < 3; i++) {
			let lebih = 0;
			_d.set(0, 0, 0);
			for (const sisi of ['L', 'R']) {
				const g = d.pegang?.[sisi],
					h = this.tangan[sisi];
				h.ada = !!g;
				if (!g) continue;
				this.#tangan(h, g, sisi === 'L' ? 1 : -1, d, t);
				const jauh = _v.copy(bahu[sisi]).sub(h.pergelangan).length();
				if (jauh > JANGKAU) {
					_d.addScaledVector(_v, 1 - JANGKAU / jauh);
					lebih++;
				}
			}
			// tetap: benda besar yang bersandar di badan tidak ikut ditarik tangan
			if (!lebih || d.tetap) break;
			// Lengannya pendek: benda didekatkan ke badan sampai kedua tangan sampai
			this.akhir.addScaledVector(_d, 1 / lebih);
		}
		const gr = this.jadi[nama];
		gr.position.copy(this.akhir);
		gr.quaternion.copy(this.q);
		gr.scale.setScalar(.6 + .4 * jepit(this.w * 1.4));
		gr.updateMatrix();
		gr.userData.gerak?.(t, dt, gr);
	}
	#tangan(h, g, m, d, t) {
		_y.set(...g.telapak).normalize().negate();
		_z.set(...g.jempol).addScaledVector(_y, -_y.dot(_v.set(...g.jempol))).normalize();
		_x.crossVectors(_y, _z);
		h.q.setFromRotationMatrix(_mat.makeBasis(_x, _y, _z)).premultiply(this.q);
		h.kepal = g.kepal;
		h.pergelangan.set(...g.p);
		if (d.petik && m < 0) h.pergelangan.x += s(t * 11) * .07;
		if (d.ketik) h.pergelangan.y += Math.max(0, s(t * (m > 0 ? 21 : 17) + m)) * .035;
		h.pergelangan.applyQuaternion(this.q).add(this.akhir).sub(_v.set(m * KE_JARI, -(KE_TELAPAK + (g.r || 0)), 0).applyQuaternion(h.q));
	}
	/** Benda yang belum pernah dipakai ikut dimasukkan ke adegan supaya memorinya dilepas bersama yang lain. */
	buang() {
		for (const o of Object.values(this.contoh || {})) if (!o.parent?.isGroup || o.parent.name) this.akar.add(o);
		janji = undefined;
	}
}

// ---- Bahan dan bentuk bantu ----
const bahan = (warna, kasar = .6, o) => new THREE.MeshStandardMaterial({ color: warna, roughness: kasar, ...o });
const tempel = (gr, geo, mat, x = 0, y = 0, z = 0) => {
	const o = new THREE.Mesh(geo, mat);
	o.position.set(x, y, z);
	gr.add(o);
	return o;
};
const lukis = (w, h, gambar, skala = 400) => {
	const k = document.createElement('canvas');
	k.width = Math.round(w * skala);
	k.height = Math.round(h * skala);
	const g = k.getContext('2d');
	gambar?.(g, k.width, k.height);
	const x = new THREE.CanvasTexture(k);
	x.colorSpace = THREE.SRGBColorSpace;
	x.anisotropy = 4;
	return { tekstur: x, g, w: k.width, h: k.height };
};
const HURUF = 'Figtree, system-ui, sans-serif';
/** Batang melengkung mengikuti beberapa titik. */
const pipa = (titik, r, n = 40) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(titik.map(p => new V(...p))), n, r, 10);

/** Lembar kertas melengkung seperti dipegang dari kedua sisi; satu sisi untuk dibaca Enco, satu sisi terlihat pengunjung. */
function lembar(w, h, tekuk) {
	const g = new THREE.PlaneGeometry(w, h, 18, 4),
		p = g.attributes.position;
	for (let i = 0; i < p.count; i++) p.setZ(i, tekuk(p.getX(i) / w, p.getY(i) / h));
	g.computeVertexNormals();
	return g;
}

function koran(gr) {
	const baris = (g, x, y, w, n, jarak) => {
		g.fillStyle = '#8b93a3';
		for (let i = 0; i < n; i++) g.fillRect(x, y + i * jarak, w * (i % 4 === 3 ? .6 : 1), jarak * .38);
	};
	const { tekstur } = lukis(1, .68, (g, w, h) => {
		g.fillStyle = '#f3efe4';
		g.fillRect(0, 0, w, h);
		// Halaman depan ada di kanan lipatan bila dilihat dari luar
		const x = w * .53,
			l = w * .43;
		g.fillStyle = '#14203f';
		g.textAlign = 'center';
		g.textBaseline = 'middle';
		g.font = `800 ${h * .11}px ${HURUF}`;
		g.fillText('HIMATIF', x + l / 2, h * .11, l);
		g.fillRect(x, h * .185, l, 3);
		g.fillRect(x, h * .2, l, 1.5);
		g.fillStyle = '#2a7fb8';
		g.fillRect(x, h * .24, l, h * .3);
		g.fillStyle = '#9fd4f3';
		g.beginPath();
		g.moveTo(x, h * .54);
		g.lineTo(x + l * .32, h * .33);
		g.lineTo(x + l * .55, h * .47);
		g.lineTo(x + l * .72, h * .38);
		g.lineTo(x + l, h * .54);
		g.fill();
		baris(g, x, h * .6, l * .47, 8, h * .042);
		baris(g, x + l * .53, h * .6, l * .47, 8, h * .042);
		baris(g, w * .04, h * .08, w * .2, 9, h * .042);
		baris(g, w * .27, h * .08, w * .2, 9, h * .042);
		g.fillStyle = '#e8a06d';
		g.fillRect(w * .04, h * .5, w * .43, h * .2);
		baris(g, w * .04, h * .75, w * .43, 4, h * .042);
		g.fillStyle = 'rgba(20,32,63,.14)';
		g.fillRect(w * .497, 0, w * .006, h);
	}, 512);
	const tekuk = (x, y) => .05 * Math.cos(x * TAU) - .16 * Math.abs(x) + .02 * y;
	const geo = lembar(1, .68, tekuk);
	tempel(gr, geo, bahan(0xffffff, .9, { map: tekstur }));
	tempel(gr, geo, bahan(0xe6e1d3, .9, { side: THREE.BackSide }));
	// Lembar dalam sedikit lebih kecil, supaya tepinya terlihat berlapis
	tempel(gr, lembar(.985, .665, (x, y) => tekuk(x, y) - .012), bahan(0xe9e4d8, .9, { side: THREE.DoubleSide }));
}

function amplop(gr) {
	const w = .8,
		h = .52,
		bentuk = new THREE.Shape(),
		r = .03;
	bentuk.moveTo(-w / 2 + r, -h / 2).lineTo(w / 2 - r, -h / 2).quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r).lineTo(w / 2, h / 2 - r).quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2).lineTo(-w / 2 + r, h / 2).quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r).lineTo(-w / 2, -h / 2 + r).quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
	tempel(gr, new THREE.ExtrudeGeometry(bentuk, { depth: .024, bevelSize: .006, bevelThickness: .006, bevelSegments: 2 }), bahan(0xf6efe2, .85), 0, 0, -.012);
	const lipat = (titik, warna, z) => tempel(gr, new THREE.ExtrudeGeometry(new THREE.Shape(titik.map(([x, y]) => new THREE.Vector2(x, y))), { depth: .004, bevelSize: .004, bevelThickness: .003, bevelSegments: 1 }), bahan(warna, .85), 0, 0, z);
	lipat([[-w / 2 + .01, -h / 2 + .01], [w / 2 - .01, -h / 2 + .01], [0, .04]], 0xeee5d4, .018);
	lipat([[-w / 2 + .01, h / 2 - .01], [0, -.05], [w / 2 - .01, h / 2 - .01]], 0xfaf5ea, .026);
	// Segel lilin
	const segel = tempel(gr, new THREE.SphereGeometry(.072, 24, 12, 0, TAU, 0, Math.PI / 2), bahan(0xb3202c, .35), 0, -.04, .034);
	segel.rotation.x = Math.PI / 2;
	segel.scale.y = .38;
	tempel(gr, new THREE.TorusGeometry(.045, .008, 8, 24), bahan(0x8d1620, .35), 0, -.04, .054);
}

function papan(gr) {
	const kayu = bahan(0xb98552, .75),
		w = 1.24,
		h = .76;
	tempel(gr, new THREE.BoxGeometry(w, h, .035), bahan(0xf4f1ea, .8));
	for (const y of [-1, 1]) tempel(gr, new THREE.BoxGeometry(w + .05, .055, .06), kayu, 0, y * h / 2, 0);
	for (const x of [-1, 1]) tempel(gr, new THREE.BoxGeometry(.055, h, .06), kayu, x * w / 2, 0, 0);
	const k = lukis(w - .06, h - .06);
	tempel(gr, new THREE.PlaneGeometry(w - .06, h - .06), bahan(0xffffff, .8, { map: k.tekstur }), 0, 0, .019);
	gr.userData.tulis = teks => {
		const { g } = k,
			[atas, bawah = ''] = [].concat(teks);
		g.fillStyle = '#f4f1ea';
		g.fillRect(0, 0, k.w, k.h);
		g.textAlign = 'center';
		g.textBaseline = 'middle';
		const muat = (t, besar, tebal) => {
			do g.font = `${tebal} ${besar}px ${HURUF}`; while (g.measureText(t).width > k.w * .74 && (besar -= 4) > 22);
		};
		g.fillStyle = '#0b1230';
		muat(atas, bawah ? 118 : 104, 800);
		g.fillText(atas, k.w / 2, k.h * (bawah ? .38 : .52), k.w * .76);
		if (bawah) {
			g.fillStyle = '#0b63a8';
			muat(bawah, 54, 700);
			g.fillText(bawah, k.w / 2, k.h * .77, k.w * .76);
		}
		k.tekstur.needsUpdate = true;
	};
}

/** Tas belanja kertas: melebar ke atas, sisi terlipat ke dalam, dua tali. Titik nol = puncak tali yang digenggam. */
function tas(gr) {
	const H = .62,
		atas = -.24,
		W = [.27, .31],
		D = [.13, .15];
	const titik = [],
		sisi = [];
	for (const [i, y] of [[0, atas - H], [1, atas]]) for (const [x, z] of [[-1, 1], [1, 1], [i ? .72 : 1, 0], [1, -1], [-1, -1], [i ? -.72 : -1, 0]]) titik.push(new V(x * W[i], y, z * D[i]));
	for (let i = 0; i < 6; i++) {
		const j = (i + 1) % 6;
		sisi.push(i, j, 6 + j, i, 6 + j, 6 + i);
	}
	sisi.push(0, 4, 3, 0, 3, 1);
	const g = new THREE.BufferGeometry().setFromPoints(titik);
	g.setIndex(sisi);
	const rata = g.toNonIndexed();
	rata.computeVertexNormals();
	tempel(gr, rata, bahan(0x2f8fd0, .7, { side: THREE.DoubleSide }));
	const { tekstur } = lukis(.4, .3, (c, w, h) => {
		c.fillStyle = '#2f8fd0';
		c.fillRect(0, 0, w, h);
		c.fillStyle = '#fff';
		c.textAlign = 'center';
		c.textBaseline = 'middle';
		c.font = `800 ${h * .3}px ${HURUF}`;
		c.fillText('Encoder', w / 2, h * .36, w * .94);
		c.fillText('Store', w / 2, h * .7, w * .94);
	});
	const cap = tempel(gr, new THREE.PlaneGeometry(.4, .3), bahan(0xffffff, .7, { map: tekstur }), 0, atas - H * .52, .143);
	cap.rotation.x = Math.atan((D[1] - D[0]) / H);
	for (const z of [-1, 1]) tempel(gr, pipa([[-.13, atas - .05, z * .15], [-.12, atas + .10, z * .09], [0, 0, z * .012], [.12, atas + .10, z * .09], [.13, atas - .05, z * .15]], .013), bahan(0xf4f1ea, .8));
}

/** Bola sepak klasik: 12 segi lima hitam dan 20 segi enam putih, digambar dari titik tengah tiap bidangnya. */
function bola(gr) {
	const f = (1 + Math.sqrt(5)) / 2,
		lima = [],
		enam = [];
	for (const a of [-1, 1]) for (const b of [-f, f]) lima.push(new V(0, a, b), new V(a, b, 0), new V(b, 0, a));
	for (const v of lima) v.normalize();
	const dekat = (a, b) => a.dot(b) > .4;
	for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) for (let k = j + 1; k < 12; k++) if (dekat(lima[i], lima[j]) && dekat(lima[j], lima[k]) && dekat(lima[i], lima[k])) enam.push(new V().add(lima[i]).add(lima[j]).add(lima[k]).normalize());
	const W = 384,
		H = 192,
		k = lukis(W, H, (g, w, h) => {
			const d = g.createImageData(w, h),
				v = new V();
			for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
				const th = (y + .5) / h * Math.PI,
					ph = (x + .5) / w * TAU;
				v.set(-Math.cos(ph) * s(th), Math.cos(th), s(ph) * s(th));
				// Bidang segi lima sedikit lebih kecil, jadi jaraknya diberi beban sebelum dibandingkan
				let a = -9,
					b = -9,
					hitam = false;
				const uji = (p, geser, gelap) => {
					const n = v.dot(p) - geser;
					if (n > a) {
						b = a;
						a = n;
						hitam = gelap;
					} else if (n > b) b = n;
				};
				for (const p of lima) uji(p, .022, true);
				for (const p of enam) uji(p, 0, false);
				const jahitan = jepit((a - b) / .022),
					c = hitam ? 34 : 150 + 92 * jahitan,
					i = (y * w + x) * 4;
				d.data[i] = c;
				d.data[i + 1] = c;
				d.data[i + 2] = c * 1.01;
				d.data[i + 3] = 255;
			}
			g.putImageData(d, 0, 0);
		}, 1);
	tempel(gr, new THREE.SphereGeometry(.25, 40, 28), bahan(0xffffff, .42, { map: k.tekstur }));
}

/** Kaca di dalam bingkai pembesar: bening dengan sedikit pantulan. */
function lensa(gr) {
	tempel(gr, new THREE.CylinderGeometry(.205, .205, .012, 40), bahan(0xbfe6fb, .05, { transparent: true, opacity: .3, depthWrite: false })).rotation.x = Math.PI / 2;
	const kilau = tempel(gr, new THREE.RingGeometry(.14, .165, 24, 1, 1.9, .9), bahan(0xffffff, .3, { transparent: true, opacity: .75, depthWrite: false }), 0, 0, .012);
	kilau.renderOrder = 1;
}

const putaran = (titik, n = 48) => new THREE.LatheGeometry(titik.map(([x, y]) => new THREE.Vector2(x, y)), n);
/** Menghaluskan garis profil sebelum diputar menjadi benda. */
const mulus = (titik, n = 40) => new THREE.SplineCurve(titik.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(n).map(v => [Math.max(0, v.x), v.y]);

/** Titik nol = tengah batang cawan, tempat kedua tangan memegang. */
function piala(gr) {
	const emas = bahan(0xf0b73a, .26, { metalness: .45, side: THREE.DoubleSide });
	tempel(gr, putaran(mulus([[.10, -.24], [.05, -.20], [.045, -.13], [.10, -.07], [.20, .04], [.265, .20], [.285, .36], [.29, .44]])), emas);
	tempel(gr, putaran([[.29, .44], [.305, .45], [.305, .47], [.285, .475], [.27, .46], [.25, .24], [.16, .06], [0, 0]]), emas);
	for (const x of [-1, 1]) tempel(gr, pipa([[x * .275, .36, 0], [x * .37, .38, 0], [x * .42, .28, 0], [x * .36, .14, 0], [x * .22, .07, 0]], .024), emas);
	tempel(gr, new THREE.CylinderGeometry(.16, .19, .05, 40), emas, 0, -.26, 0);
	tempel(gr, new THREE.CylinderGeometry(.21, .23, .15, 40), bahan(0x2a2f3d, .4), 0, -.36, 0);
	tempel(gr, new THREE.BoxGeometry(.19, .07, .01), emas, 0, -.36, .222).rotation.x = -.13;
	const bintang = new THREE.Shape();
	for (let i = 0; i < 10; i++) {
		const a = i / 10 * TAU + Math.PI / 2,
			r = i % 2 ? .035 : .082;
		bintang[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, s(a) * r);
	}
	tempel(gr, new THREE.ExtrudeGeometry(bintang, { depth: .02, bevelSize: .005, bevelThickness: .005, bevelSegments: 1 }), bahan(0xfff0c4, .3, { metalness: .3 }), 0, .27, .262).rotation.x = .1;
}

/** Mug dengan kuping di sisi kiri Enco dan uap minuman di dalamnya. */
function gelas(gr) {
	const glasir = bahan(0xf4f1ea, .28);
	tempel(gr, putaran([[0, -.2], [.135, -.2], [.155, -.185], [.165, -.15], [.17, .17], [.166, .185], [.155, .185], [.15, .17], [.145, -.13], [0, -.15]]), glasir);
	tempel(gr, pipa([[.16, .11, 0], [.25, .12, 0], [.285, .02, 0], [.25, -.09, 0], [.16, -.10, 0]], .023), glasir);
	tempel(gr, new THREE.CylinderGeometry(.1715, .1705, .10, 48, 1, true), bahan(0x2f8fd0, .3), 0, .01, 0);
	tempel(gr, new THREE.CircleGeometry(.149, 32), bahan(0x5a3420, .25), 0, .12, 0).rotation.x = -Math.PI / 2;
}

/** Balon helium; talinya melengkung sedikit dan balonnya selalu di atas tangan. */
function balon(gr) {
	const karet = bahan(0xe8574a, .22);
	tempel(gr, putaran(mulus([[0, 1.46], [.12, 1.50], [.31, 1.70], [.41, 1.96], [.37, 2.20], [.22, 2.38], [0, 2.44]])), karet);
	tempel(gr, new THREE.ConeGeometry(.045, .07, 16), karet, 0, 1.435, 0);
	tempel(gr, pipa([[0, -.24, .02], [.02, 0, 0], [-.02, .4, 0], [.03, .9, 0], [0, 1.43, 0]], .009, 30), bahan(0xf4f1ea, .8));
	const kilap = tempel(gr, new THREE.SphereGeometry(.05, 16, 12), bahan(0xffffff, .1, { transparent: true, opacity: .55 }), -.17, 2.12, .29);
	kilap.scale.set(.8, 1.5, .4);
}

/** Es krim dua rasa di atas contong. */
function eskrim(gr) {
	const garis = lukis(.4, .4, (g, w, h) => {
		g.fillStyle = '#d99a52';
		g.fillRect(0, 0, w, h);
		g.strokeStyle = '#b97833';
		g.lineWidth = 5;
		for (let i = -8; i < 16; i++) {
			g.beginPath();
			g.moveTo(i * w / 8, 0);
			g.lineTo(i * w / 8 + h, h);
			g.moveTo(i * w / 8, h);
			g.lineTo(i * w / 8 + h, 0);
			g.stroke();
		}
	});
	tempel(gr, new THREE.CylinderGeometry(.125, .012, .42, 28), bahan(0xffffff, .75, { map: garis.tekstur }), 0, -.10, 0);
	tempel(gr, new THREE.SphereGeometry(.155, 28, 20), bahan(0xf6a7b8, .5), 0, .17, 0);
	tempel(gr, new THREE.TorusGeometry(.128, .034, 12, 28), bahan(0xf6a7b8, .5), 0, .105, 0).rotation.x = Math.PI / 2;
	tempel(gr, new THREE.SphereGeometry(.13, 28, 20), bahan(0xfff3d6, .5), .01, .35, 0);
	tempel(gr, new THREE.SphereGeometry(.04, 16, 12), bahan(0xc92a3a, .25), .02, .49, 0);
}

/** Gitar akustik kecil; lehernya ke arah y positif dan mukanya ke arah z positif. */
function gitar(gr) {
	const badan = new THREE.Shape();
	badan.moveTo(0, -.44).bezierCurveTo(.40, -.46, .40, -.04, .20, .04).bezierCurveTo(.13, .09, .28, .20, .20, .33).bezierCurveTo(.13, .42, .05, .38, 0, .38);
	badan.bezierCurveTo(-.05, .38, -.13, .42, -.20, .33).bezierCurveTo(-.28, .20, -.13, .09, -.20, .04).bezierCurveTo(-.40, -.04, -.40, -.46, 0, -.44);
	const kayu = bahan(0xe0a050, .38),
		gelap = bahan(0x5b3418, .5);
	tempel(gr, new THREE.ExtrudeGeometry(badan, { depth: .12, bevelSize: .015, bevelThickness: .015, bevelSegments: 2, curveSegments: 20 }), [kayu, bahan(0x8a4f22, .45)], 0, 0, -.12);
	tempel(gr, new THREE.CircleGeometry(.085, 32), bahan(0x20130b, .9), 0, .06, .018);
	tempel(gr, new THREE.RingGeometry(.09, .108, 32), gelap, 0, .06, .019);
	tempel(gr, new THREE.BoxGeometry(.20, .035, .03), gelap, 0, -.24, .025);
	tempel(gr, new THREE.BoxGeometry(.075, .92, .045), gelap, 0, .66, .005);
	for (let i = 0; i < 9; i++) tempel(gr, new THREE.BoxGeometry(.078, .007, .006), bahan(0xd8d8d8, .3), 0, .36 + i * .085, .03);
	tempel(gr, new THREE.BoxGeometry(.12, .20, .035), kayu, 0, 1.20, -.005);
	for (const x of [-1, 1]) for (const y of [0, 1, 2]) tempel(gr, new THREE.SphereGeometry(.018, 10, 8), bahan(0xe8e8e8, .3), x * .075, 1.14 + y * .06, 0);
	for (let i = 0; i < 4; i++) tempel(gr, new THREE.BoxGeometry(.004, 1.36, .004), bahan(0xf5f1e6, .4), -.024 + i * .016, .44, .036);
}

/** Papan ketik menghadap Enco, punggung layar terlihat pengunjung. */
function laptop(gr) {
	const logam = bahan(0xc3c9d2, .32, { metalness: .35 }),
		kotak = (w, d, t, r = .035) => {
			const b = new THREE.Shape(),
				x = w / 2,
				y = d / 2;
			b.moveTo(-x + r, -y).lineTo(x - r, -y).absarc(x - r, -y + r, r, -Math.PI / 2, 0).lineTo(x, y - r).absarc(x - r, y - r, r, 0, Math.PI / 2).lineTo(-x + r, y).absarc(-x + r, y - r, r, Math.PI / 2, Math.PI).lineTo(-x, -y + r).absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5);
			return new THREE.ExtrudeGeometry(b, { depth: t, bevelSize: .006, bevelThickness: .006, bevelSegments: 2, curveSegments: 6 });
		};
	const alas = tempel(gr, kotak(.90, .58, .022), logam, 0, .022, 0);
	alas.rotation.x = Math.PI / 2;
	const tuts = lukis(.8, .34, (g, w, h) => {
		g.fillStyle = '#aeb5bf';
		g.fillRect(0, 0, w, h);
		g.fillStyle = '#23272f';
		for (let y = 0; y < 5; y++) for (let x = 0; x < 13; x++) if (y < 4 || x < 3 || x > 9) g.fillRect(4 + x * w / 13, 4 + y * h / 5, w / 13 - 5, h / 5 - 5);
		g.fillRect(4 + 3 * w / 13, 4 + 4 * h / 5, w * 7 / 13 - 5, h / 5 - 5);
	}, 300);
	const k = tempel(gr, new THREE.PlaneGeometry(.8, .34), bahan(0xffffff, .7, { map: tuts.tekstur }), 0, .030, .06);
	k.rotation.set(-Math.PI / 2, 0, Math.PI);
	const layar = new THREE.Group();
	layar.position.set(0, .03, .28);
	layar.rotation.x = .24;
	tempel(layar, kotak(.90, .58, .012), logam, 0, .29, 0);
	const isi = tempel(layar, new THREE.PlaneGeometry(.84, .52), bahan(0x10304f, .4, { emissive: 0x2f8fd0, emissiveIntensity: .5 }), 0, .29, -.007);
	isi.rotation.y = Math.PI;
	tempel(layar, new THREE.CylinderGeometry(.055, .055, .004, 32), bahan(0x48bef4, .4), 0, .30, .020).rotation.x = Math.PI / 2;
	gr.add(layar);
}

/** Papan luncur: dek kayu dengan ujung melengkung ke atas, lapisan anti-licin, gandar, dan empat roda yang berputar. */
function luncur(gr) {
	const P = 1.62,
		L = .50,
		N = 40,
		M = 8,
		TEBAL = .032,
		tinggi = x => .215 + Math.max(0, Math.abs(x) - P * .33) ** 1.5 * 1.15,
		lebar = x => {
			const u = jepit((Math.abs(x) - (P / 2 - L / 2)) / (L / 2));
			return L / 2 * Math.sqrt(Math.max(0, 1 - u * u));
		};
	const dek = (naik, balik) => {
		const v = [],
			m = [];
		for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) {
			const x = -s((.5 - i / N) * Math.PI) * P / 2,
				z = (j / M * 2 - 1) * lebar(x);
			v.push(x, tinggi(x) + naik + (z / L) ** 2 * .05, z);
			if (i < N && j < M) {
				const a = i * (M + 1) + j,
					b = a + M + 1;
				m.push(...(balik ? [a, b, a + 1, a + 1, b, b + 1] : [a, a + 1, b, a + 1, b + 1, b]));
			}
		}
		const g = new THREE.BufferGeometry();
		g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
		g.setIndex(m);
		g.computeVertexNormals();
		return g;
	};
	tempel(gr, dek(0, false), bahan(0x2b303a, .95, { side: THREE.DoubleSide }));
	tempel(gr, dek(-TEBAL, true), bahan(0xf0803c, .5, { side: THREE.DoubleSide }));
	const tepi = [];
	for (const z of [1, -1]) for (let i = 0; i <= N; i++) {
		const x = -s((.5 - (z > 0 ? i : N - i) / N) * Math.PI) * P / 2;
		tepi.push([x, tinggi(x) - TEBAL / 2 + .012, z * lebar(x)]);
	}
	tempel(gr, pipa(tepi, TEBAL / 2, 120), bahan(0xd9a066, .6));
	const logam = bahan(0xaeb5bf, .35, { metalness: .5 }),
		karet = bahan(0xf4f1ea, .45),
		roda = [];
	for (const x of [-.46, .46]) {
		tempel(gr, new THREE.BoxGeometry(.17, .03, .16), logam, x, .175, 0);
		tempel(gr, new THREE.CylinderGeometry(.022, .022, .40, 12), logam, x, .078, 0).rotation.x = Math.PI / 2;
		tempel(gr, new THREE.CylinderGeometry(.045, .03, .09, 14), logam, x, .125, 0);
		for (const z of [-.20, .20]) {
			const r = new THREE.Group();
			r.position.set(x, .078, z);
			tempel(r, new THREE.CylinderGeometry(.078, .078, .08, 28), karet).rotation.x = Math.PI / 2;
			for (let i = 0; i < 3; i++) tempel(r, new THREE.BoxGeometry(.10, .018, .084), logam).rotation.z = i * Math.PI / 3;
			gr.add(r);
			roda.push(r);
		}
	}
	gr.userData.gerak = t => roda.forEach(r => { r.rotation.z = -t * 14; });
}

/** Merah Putih, 2 banding 3. Kainnya dihitung sebagai jaring titik yang ditarik angin dan gravitasi. */
function bendera(gr) {
	const KX = 15,
		KY = 10,
		W = .93,
		H = .62,
		ATAS = 1.62;
	const kayu = bahan(0xe9e4d8, .5);
	tempel(gr, new THREE.CylinderGeometry(.03, .035, 2.5, 14), kayu, 0, .45, 0);
	tempel(gr, new THREE.SphereGeometry(.06, 20, 14), bahan(0xf2c14e, .3, { metalness: .4 }), 0, 1.74, 0);
	const geo = new THREE.PlaneGeometry(W, H, KX - 1, KY - 1),
		p = geo.attributes.position,
		dua = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255, 206, 17, 38, 255]), 1, 2);
	dua.colorSpace = THREE.SRGBColorSpace;
	dua.needsUpdate = true;
	const kain = new THREE.Mesh(geo, bahan(0xffffff, .78, { map: dua, side: THREE.DoubleSide }));
	kain.frustumCulled = false;
	const n = KX * KY,
		kini = new Float32Array(n * 3),
		dulu = new Float32Array(n * 3),
		dx = W / (KX - 1),
		dy = H / (KY - 1),
		ikat = [];
	for (let j = 0; j < KY; j++) for (let i = 0; i < KX; i++) {
		const a = j * KX + i;
		if (i < KX - 1) ikat.push([a, a + 1, dx]);
		if (j < KY - 1) ikat.push([a, a + KX, dy]);
		if (i < KX - 1 && j < KY - 1) ikat.push([a, a + KX + 1, Math.hypot(dx, dy)], [a + 1, a + KX, Math.hypot(dx, dy)]);
	}
	const tiang = [];
	for (let j = 0; j < KY; j++) tiang.push(new V());
	let mulai = true,
		sisa = 0,
		jam = 0;
	const langkah = h => {
		jam += h;
		const embus = 5.4 + s(jam * 1.3) * 1.5 + s(jam * 3.1) * .8;
		for (let j = 0; j < KY; j++) for (let i = 1; i < KX; i++) {
			const a = (j * KX + i) * 3,
				// Angin berombak merambat menjauhi tiang, itulah yang membuat kain bergelombang
				ombak = s(jam * 8.5 - i * .62 + j * .16) * 6.2 * (.35 + i / KX),
				g = [-embus, -2.6, ombak];
			for (let q = 0; q < 3; q++) {
				const x = kini[a + q];
				kini[a + q] += (x - dulu[a + q]) * .972 + g[q] * h * h;
				dulu[a + q] = x;
			}
		}
		for (let putaran = 0; putaran < 5; putaran++) {
			for (const [a, b, l] of ikat) {
				const A = a * 3,
					B = b * 3,
					x = kini[B] - kini[A],
					y = kini[B + 1] - kini[A + 1],
					z = kini[B + 2] - kini[A + 2],
					d = Math.hypot(x, y, z) || 1e-6,
					f = (d - l) / d,
					ta = a % KX === 0,
					tb = b % KX === 0;
				if (ta && tb) continue;
				const fa = ta ? 0 : tb ? f : f / 2,
					fb = tb ? 0 : ta ? f : f / 2;
				kini[A] += x * fa;
				kini[A + 1] += y * fa;
				kini[A + 2] += z * fa;
				kini[B] -= x * fb;
				kini[B + 1] -= y * fb;
				kini[B + 2] -= z * fb;
			}
		}
	};
	gr.userData.lepas = kain;
	gr.userData.gerak = (t, dt, induk) => {
		if (t < .05) mulai = true;
		for (let j = 0; j < KY; j++) tiang[j].set(-.03, ATAS - j * dy, 0).applyMatrix4(induk.matrix);
		if (mulai) {
			for (let j = 0; j < KY; j++) for (let i = 0; i < KX; i++) {
				const a = (j * KX + i) * 3;
				kini[a] = dulu[a] = tiang[j].x - i * dx;
				kini[a + 1] = dulu[a + 1] = tiang[j].y;
				kini[a + 2] = dulu[a + 2] = tiang[j].z + s(i * .6) * .05;
			}
			for (let i = 0; i < 50; i++) langkah(1 / 60);
			mulai = false;
		}
		for (let j = 0; j < KY; j++) {
			const a = j * KX * 3;
			kini[a] = dulu[a] = tiang[j].x;
			kini[a + 1] = dulu[a + 1] = tiang[j].y;
			kini[a + 2] = dulu[a + 2] = tiang[j].z;
		}
		sisa = Math.min(sisa + dt, .05);
		for (; sisa >= 1 / 60; sisa -= 1 / 60) langkah(1 / 60);
		// Titik i dihitung dari tiang ke kiri, sedangkan petak gambar dari kiri ke kanan
		for (let j = 0; j < KY; j++) for (let i = 0; i < KX; i++) {
			const a = (j * KX + (KX - 1 - i)) * 3;
			p.setXYZ(j * KX + i, kini[a], kini[a + 1], kini[a + 2]);
		}
		p.needsUpdate = true;
		geo.computeVertexNormals();
	};
}

/** Payung delapan sisi: kainnya melengkung di antara jari-jari, gagangnya berujung kait. Titik nol = tempat digenggam. */
function payung(gr) {
	const SISI = 8,
		BAGI = 6,
		CINCIN = 7,
		R = 1.02,
		T = 2.52,
		titik = [],
		warna = [],
		muka = [],
		biru = new THREE.Color(0x2f9fe0),
		putih = new THREE.Color(0xf4f6f8);
	const y = (r, a) => {
		const u = a / TAU * SISI % 1,
			lekuk = 4 * u * (1 - u);
		return T - .52 * r * r - .05 * r * r * r + .06 * lekuk * r * r;
	};
	// Tiap sisi punya titik sendiri supaya warnanya berganti tegas di jari-jari
	for (let p = 0; p < SISI; p++) for (let c = 0; c <= CINCIN; c++) for (let b = 0; b <= BAGI; b++) {
		const a = (p + b / BAGI) / SISI * TAU,
			u = b / BAGI,
			r = c / CINCIN,
			jauh = R * r * (1 - .07 * 4 * u * (1 - u) * r);
		titik.push(Math.cos(a) * jauh, y(r, (p + Math.min(u, .9999)) / SISI * TAU), Math.sin(a) * jauh);
		(p % 2 ? putih : biru).toArray(warna, warna.length);
		if (c < CINCIN && b < BAGI) {
			const k = p * (CINCIN + 1) * (BAGI + 1) + c * (BAGI + 1) + b;
			muka.push(k, k + 1, k + BAGI + 1, k + 1, k + BAGI + 2, k + BAGI + 1);
		}
	}
	const g = new THREE.BufferGeometry();
	g.setAttribute('position', new THREE.Float32BufferAttribute(titik, 3));
	g.setAttribute('color', new THREE.Float32BufferAttribute(warna, 3));
	g.setIndex(muka);
	g.computeVertexNormals();
	tempel(gr, g, bahan(0xffffff, .65, { vertexColors: true, side: THREE.DoubleSide }));
	const logam = bahan(0xc9ced6, .3, { metalness: .5 });
	for (let i = 0; i < SISI; i++) {
		const a = i / SISI * TAU,
			di = r => [Math.cos(a) * R * r, y(r, a) - .015, Math.sin(a) * R * r];
		tempel(gr, pipa([di(.02), di(.35), di(.7), di(1.01)], .009, 10), logam);
		tempel(gr, pipa([[0, T - .5, 0], di(.5)], .007, 2), logam);
		tempel(gr, new THREE.SphereGeometry(.018, 8, 6), logam, ...di(1.02));
	}
	tempel(gr, new THREE.CylinderGeometry(.02, .02, T + .1, 12), logam, 0, T / 2 + .05, 0);
	tempel(gr, new THREE.ConeGeometry(.022, .14, 12), logam, 0, T + .08, 0);
	tempel(gr, pipa([[0, .22, 0], [0, -.05, 0], [0, -.26, 0], [.03, -.36, 0], [.11, -.40, 0], [.19, -.35, 0], [.20, -.27, 0]], .038), bahan(0x8a5a34, .5));
}

const _m = new V(),
	_v = new V(),
	_d = new V(),
	_x = new V(),
	_y = new V(),
	_z = new V(),
	_q = new Q(),
	_qa = new Q(),
	_e = new THREE.Euler(),
	_mat = new THREE.Matrix4();
