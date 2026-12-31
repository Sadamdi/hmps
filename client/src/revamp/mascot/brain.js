// Perilaku Enco di atas halaman. Antarmuka bertipe ada di brain.d.ts.
// Otak Enco: memilih sendiri mau apa, lalu bergerak di atas halaman.
// Cara kerjanya: tiap beberapa detik semua kegiatan diberi nilai dari keadaan (tenaga, bosan, penasaran, malam, isi halaman),
// yang baru saja dilakukan dikurangi nilainya, lalu dipilih acak berbobot. Kejadian (disentuh, sandi diketik, pesanan berhasil) menyela.
import { jeda, Enco, muatEnco, jepit, campur, halus } from './model.js';
import { kotakElemen, Tempat, tepian, terbuka } from './perch.js';
// Kartu ini selalu dicari lebih dulu; elemen lain ditemukan sendiri oleh perch.js
const PANGGUNG = '[data-enco-stage],.ui-card,.bg-card.border,.rounded-xl.border',
	BUKAN = 'header,nav,[role="dialog"],[role="menu"],.fixed,.eh',
	ISI = 'button,a,input,select,textarea,h1,h2,h3,h4,p,label,li,td,th,video,iframe,img:not([alt=""]),[role="tab"],[role="document"]';
/** Ukuran yang dicoba supaya muat di celah yang ada, dari yang penuh. */
const MUAT = [1, .82, .66, .52],
	TERKECIL = 50;
/** Yang terlihat saat mengintip dari balik tepi elemen: sisanya dipotong di garis tepinya. */
const TENGGELAM = .42;
/** Titik badan yang diperiksa, sebagai pecahan tinggi badan: [ke samping, dari kaki]. Jarak barisnya di bawah tinggi satu lencana (26 px). */
const BADAN = [[-.18, .08], [.18, .08], [-.2, .22], [.2, .22], [-.22, .36], [.22, .36], [0, .36], [-.24, .5], [.24, .5], [-.32, .63], [.32, .63], [0, .7], [-.34, .77], [.34, .77], [-.24, .96], [.24, .96]],
	KEPALA = [[-.34, .08], [.34, .08], [-.36, .2], [.36, .2], [0, .2], [-.36, .32], [.36, .32], [0, .4], [-.32, .44], [.32, .44], [-.24, .57], [.24, .57]];
/** Bagian dari tulisan (lencana, angka, keterangan), termasuk ikon dan bungkus kecil di dalamnya. */
const bertulisan = el => {
	el = el.closest('svg') ?? el;
	for (let i = 0; el && i < 4 && (!i || el.getBoundingClientRect().height < 48); i++, el = el.parentElement) {
		for (const n of el.childNodes) if (n.nodeType === 3 && n.data.trim()) return !el.closest('[aria-hidden="true"]');
	}
	return false;
};
/** Pose yang masuk akal saat bergantung terbalik; pose lain diganti dengan bergantung biasa. */
const BERGANTUNG = ['gantung', 'gantungLambai', 'gantungTidur'];
/** Pose untuk mengintip dari balik elemen. */
const MENGINTIP = ['tengger', 'panjat', 'kaget'];
/** Kepalanya muncul dari sisi kiri atau kanan elemen: badannya dimiringkan sebesar ini (radian). */
const MENYAMPING = ['intipSamping', 'lambai', 'kaget', 'kecup', 'bisik'],
	MIRING_SAMPING = 1.02;
/** Di dashboard Enco baru jalan-jalan setelah pengurus diam selama ini, dan pulang begitu ada gerakan. */
const SEPI = 25;
const acak = (a, b) => a + Math.random() * (b - a),
	pilih = a => a[Math.random() * a.length | 0];
const HURUF = {
	// piksel 7x7
	seru: ['..11...', '..11...', '..11...', '..11...', '.......', '..11...', '.......'],
	tanya: ['.1111..', '11..11.', '...11..', '..11...', '.......', '..11...', '.......'],
	zzz: ['11111..', '...1...', '..1....', '.11111.', '.......', '.......', '.......'],
	nada: ['..1111.', '..1..1.', '..1..1.', '.11.11.', '111.11.', '11.....', '.......'],
	hati: ['.11.11.', '1111111', '1111111', '.11111.', '..111..', '...1...', '.......'],
	debu: ['.......', '..11...', '.1111..', '.1111..', '..11...', '.......', '.......'],
	bintang: ['...1...', '...1...', '.11111.', '..111..', '.11.11.', '.......', '.......'],
	uap: ['..1....', '...1...', '..1....', '...1...', '..1....', '.......', '.......'],
	kunci: ['..111..', '..1.1..', '..111..', '...1...', '...11..', '...1...', '...11..']
};
/** Benda untuk kegiatan yang langkahnya lebih dari satu; dilewati selama bendanya belum terunduh. */
const PERLU = { angkut: 'kardus', timang: 'bola', telusur: 'kaca', kabar: 'megafon', potret: 'kamera' };
/** Awan kecil di bawah kaki saat Enco ditaruh di tengah layar. 1 = badan awan, 2 = sisi bawahnya. */
const AWAN = ['.....1111.......', '...1111111.11...', '.11111111111111.', '1111111111111111', '2222222222222222', '.22222222222222.'];
const LAWAK = [
	['Kenapa programmer suka mode gelap?', 'Soalnya terang mengundang bug.'],
	['Kenapa laptopku kedinginan?', 'Windows-nya kebuka terus.'],
	['Kodeku jalan, tapi aku nggak tahu kenapa.', 'Jadi jangan disentuh.'],
	['Aku punya lelucon tentang UDP.', 'Tapi belum tentu sampai ke kamu.'],
	['Ada 10 jenis orang di dunia.', 'Yang paham biner dan yang tidak.'],
	['Array mulai dari berapa?', 'Dari nol, ya. Seperti saldo akhir bulan.']
];
/** Seberapa lincah: pengali lama tiap kegiatan dan kecenderungan bergerak. */
const SEMANGAT = {
	calm: { lama: 1.7, gerak: .5 },
	normal: { lama: 1, gerak: 1 },
	lively: { lama: .65, gerak: 1.7 }
};
const gambarPiksel = {};
const piksel = (n, w) => gambarPiksel[n + w] ||= (() => {
	const k = document.createElement('canvas');
	k.width = k.height = 7;
	const g = k.getContext('2d');
	g.fillStyle = w;
	HURUF[n].forEach((b, y) => [...b].forEach((c, x) => c === '1' && g.fillRect(x, y, 1, 1)));
	return k.toDataURL();
})();
const gambarAwan = () => gambarPiksel.awan ||= (() => {
	const k = document.createElement('canvas');
	k.width = 16;
	k.height = 6;
	const g = k.getContext('2d');
	AWAN.forEach((b, y) => [...b].forEach((c, x) => {
		if (c === '.') return;
		g.fillStyle = c === '1' ? '#f1f6fa' : '#a9c8e6';
		g.fillRect(x, y, 1, 1);
	}));
	return k.toDataURL();
})();
export class OtakEnco {
	constructor({
		aset,
		tinggi = 120,
		panggung = PANGGUNG,
		kata = {},
		akar = document.body,
		beku = 0
	}) {
		this.beku = beku;
		this.putus = new AbortController();
		this.tBiasa = tinggi;
		this.skala = 1;
		this.pilihPanggung = panggung;
		this.kata = kata;
		this.d = document.createElement('div');
		this.d.className = 'eh';
		this.d.innerHTML = '<div class="eh-bayang"></div><canvas aria-hidden="true"></canvas><button class="eh-pegang" type="button" aria-label="Tanya Enco, atau seret untuk memindahkannya"></button><div class="eh-kata"></div><div class="eh-awan"></div>';
		[this.bayang, this.kanvas, this.pegang, this.gelembung, this.awan] = this.d.children;
		this.awan.style.backgroundImage = `url(${gambarAwan()})`;
		akar.append(this.d);
		this.e = new Enco(this.kanvas, {
			aset,
			rasio: 2
		});
		this.besar(tinggi);
		this.x = innerWidth * .5;
		this.y = -40;
		this.vx = this.vy = 0;
		this.plat = null;
		this.mode = 'udara';
		this.antre = [];
		this.tempat = new Tempat();
		this.lama = 0;
		this.tenaga = .85;
		this.bosan = .2;
		this.ingat = {};
		this.kursor = null;
		this.kursorT = -9;
		this.jam = 0;
		this.sentuh = 0;
		this.cara = 'bebas';
		/** Diisi dari luar: kelompok kegiatan yang boleh, semangat, dan kabar dari isi situs. */
		this.boleh = null;
		this.semangat = 'normal';
		this.kabarBaru = [];
		this.sudahKabar = new Set();
		this.buka = null;
		/** Mesin adegan (scenes.ts): mengembalikan { gaya, langkah } untuk halaman yang sedang dibuka, atau null. */
		this.adegan = null;
		/** Layar sempit yang penuh isian (dashboard di HP): Enco hanya berjalan dan mengintip di atas bilah menu. */
		this.hanyaLantai = false;
		/** Dashboard: Enco menetap di pojok kanan bawah; batasKanan = tepi kiri jendela chat yang sedang terbuka. */
		this.pojok = false;
		this.batasKanan = null;
		/** Tombol chat selalu tampil di pojok; batasTombol = tepi kirinya. */
		this.hormatiTombol = false;
		this.batasTombol = null;
		this.diamPengguna = 0;
		this.tenang = matchMedia('(prefers-reduced-motion:reduce)');
		this.#dengar();
		this.lalu = performance.now();
		this.putaran = this.#putar.bind(this);
		this.bingkai = requestAnimationFrame(this.putaran);
	}
	/** Dibangun bertahap di sela waktu luang supaya halaman tetap menanggapi sentuhan. */
	static async buat(o) {
		const a = await muatEnco(o.alamat);
		await jeda();
		const e = new OtakEnco({
			...o,
			aset: a,
			beku: 1
		});
		await e.e.hangat();
		e.beku = 0;
		// Benda diunduh belakangan, saat halaman sudah tenang. Mode hemat data: baru saat dibutuhkan.
		if (!navigator.connection?.saveData) setTimeout(() => jeda().then(() => e.e?.siapkanBenda()).catch(() => {}), 5000);
		return e;
	}
	topi(nama) {
		this.e.topi(nama);
	}
	besar(t) {
		this.t = t;
		this.tBiasa ||= t;
		this.skala = 1;
		const s = t / 3.54;
		this.W = Math.round(s * 4.5);
		this.H = Math.round(s * 4.9);
		this.dasar = .42 * s;
		this.d.style.transformOrigin = `50% ${this.H - this.dasar}px`;
		this.d.style.width = this.W + 'px';
		this.d.style.height = this.H + 'px';
		this.kanvas.style.width = this.W + 'px';
		this.kanvas.style.height = this.H + 'px';
		this.#rasio();
		const w = t * .62;
		Object.assign(this.pegang.style, {
			width: Math.max(44, w) + 'px',
			height: t + 'px',
			left: (this.W - Math.max(44, w)) / 2 + 'px',
			top: this.H - this.dasar - t + 'px'
		});
		this.gelembung.style.bottom = this.dasar + t + 6 + 'px';
		this.gelembung.style.setProperty('--dasar', this.dasar + 'px');
		this.bayang.style.top = this.H - this.dasar - 5 + 'px';
		Object.assign(this.awan.style, {
			width: t * .9 + 'px',
			height: t * .9 * 6 / 16 + 'px',
			left: (this.W - t * .9) / 2 + 'px',
			top: this.H - this.dasar - t * .13 + 'px'
		});
	}
	#rasio() {
		this.e.rasio = this.mode2 === 'piksel' ? 46 / this.t : Math.min(2, devicePixelRatio || 1);
		this.e.ukuran(this.W, this.H, {
			lebar: 4.5,
			bawah: .42
		});
	}
	piksel(ya) {
		this.mode2 = ya ? 'piksel' : '';
		this.d.classList.toggle('piksel', !!ya);
		this.#rasio();
	}

	// ---- Tempat berpijak: lantai layar dan sisi atas kartu yang diberi data-panggung
	#lantai() {
		// Tanah kampus di footer menjadi lantainya selama terlihat, supaya Enco tidak berdiri di atas tulisan hak cipta
		this.tanah ||= document.getElementsByClassName('ui-footer-ground');
		// Bilah menu di bawah layar HP menjadi lantainya, supaya Enco tidak menutupi tombol menunya
		this.bilah = this.bilah?.isConnected ? this.bilah : document.querySelector('[data-enco-floor]');
		const r = this.bilah?.getBoundingClientRect();
		this.adaBilah = !!r?.height && r.top < innerHeight;
		const dasar = this.adaBilah ? r.top : innerHeight - 6;
		return {
			lantai: 1,
			y: this.tanah[0] ? Math.min(dasar, this.tanah[0].getBoundingClientRect().top) : dasar,
			a: this.pojok ? Math.max(0, (this.batasKanan ?? this.batasTombol ?? innerWidth) - this.tBiasa * 2.2) : 0,
			// Lantainya berakhir di sebelah tombol chat, jadi ia tidak pernah berhenti di atasnya
			b: (this.pojok ? this.batasKanan : null) ?? this.batasTombol ?? innerWidth
		};
	}
	/** jenis: kosong = berdiri di tepi atas, 'gantung' = terbalik di tepi bawah, 'intip' = dari balik tepi atas. */
	#kotak(el, jenis, segar) {
		const r = kotakElemen(el),
			judul = /^H[1-4]$/.test(el.tagName),
			sudut = judul ? 0 : this.tempat.miring(el, segar),
			tepi = judul ? null : tepian(r, sudut, this.tempat.bentuk(el)),
			garis = tepi && !tepi.curam ? tepi[jenis === 'gantung' ? 'bawah' : 'atas'] : null,
			a = garis?.a ?? r.left,
			b = garis?.b ?? r.right;
		return {
			el,
			jenis,
			y: garis ? garis.y((a + b) / 2) : jenis === 'gantung' ? r.bottom : r.top,
			a,
			b,
			tengah: r.left + r.width / 2,
			sudut,
			garis,
			curam: !!tepi?.curam,
			tebal: r.height,
			t: +el.dataset.encoHeight || 0,
			sempit: el.dataset.encoNarrow
		};
	}
	/** Di dalam elemen bulat (tombol chat, foto profil di jendela chat): hanya kepala dan dada yang terlihat, dipotong bentuk elemennya. */
	#bingkai(el) {
		const r = el.getBoundingClientRect(),
			sisi = Math.min(r.width, r.height),
			t = Math.max(TERKECIL, Math.round(sisi * 1.42)),
			cx = r.left + r.width / 2;
		return { el, jenis: 'bingkai', t, y: r.top + r.height / 2 + sisi / 2 + t * .36, a: cx - 1, b: cx + 1, tengah: cx, cy: r.top + r.height / 2, jari: sisi / 2, sudut: 0, garis: null, tebal: r.height, hilang: sisi < 20 || r.bottom < 0 || r.top > innerHeight };
	}
	/** Di dalam foto atau thumbnail: berdiri di tepi bawah gambarnya, seolah ikut dipotret. Tidak ada tulisan yang tertutup. */
	#dalam(el) {
		const r = kotakElemen(el),
			t = Math.max(TERKECIL, Math.min(this.tBiasa, Math.round(r.height * .78)));
		return { el, jenis: 'dalam', t, y: r.bottom - 3, a: r.left, b: r.right, tengah: r.left + r.width / 2, sudut: 0, garis: null, tebal: r.height, hilang: r.width < TERKECIL * 1.4 || r.height < TERKECIL * 1.15 || r.bottom > innerHeight - 4 || r.bottom - t < (this.atas || 0) };
	}
	/** Foto di dalam benda ini yang sedang terlihat dan cukup besar untuk dimasuki. */
	#fotoDari(el) {
		const foto = el.matches('img,video') ? el : el.querySelector('img,video');
		if (!foto || this.pojok || this.hanyaLantai) return null;
		const p = this.#dalam(foto);
		if (p.hilang || Math.abs(this.tempat.miring(foto)) > .03) return null;
		const x = this.#masuk(p, campur(p.a, p.b, pilih([.24, .5, .76])));
		return document.elementsFromPoint(x, p.y - p.t * .5).filter(e => !e.closest('.eh,.eh-kata'))[0]?.closest('a,button,figure,li,article,div')?.contains(foto) || terbuka(foto, x, p.y - p.t * .5) ? { p, x } : null;
	}
	/** Dari balik sisi kiri (-1) atau kanan (1) elemen; fy = setinggi mana, sebagai pecahan tinggi elemennya. */
	#samping(p) {
		const r = kotakElemen(p.el),
			t = p.pas || this.tBiasa;
		p.tepi = p.sisi > 0 ? r.right : r.left;
		p.y = r.top + r.height * p.fy;
		p.a = p.b = p.tengah = p.tepi;
		p.sudut = 0;
		p.garis = null;
		p.hilang = p.y < (this.atas || 0) + t * .4 || p.y > innerHeight - t * .3 || p.tepi < 0 || p.tepi > innerWidth;
		return p;
	}
	/** Tinggi pijakan tepat di titik x: foto yang miring atau gambar yang bentuknya tidak kotak tidak sama tinggi di semua sisi. */
	#pada(p, x) {
		if (p.garis) p.y = p.garis.y(jepit(x, p.a, p.b));
		return p;
	}
	#segar(p, x = this.x) {
		if (!p) return null;
		if (p.lantai) return Object.assign(p, this.#lantai());
		if (p.bebas) return this.#titik(p);
		if (!p.el.isConnected) return null;
		if (p.jenis === 'bingkai') return Object.assign(p, this.#bingkai(p.el));
		if (p.jenis === 'samping') return this.#samping(p);
		if (p.jenis === 'dalam') return Object.assign(p, this.#dalam(p.el));
		return this.#pada(Object.assign(p, this.#kotak(p.el, p.jenis, 1)), x);
	}
	/** Titik pilihan pengunjung, disimpan sebagai pecahan layar supaya tetap terlihat saat layar diputar. */
	#titik(p) {
		const lantai = this.#lantai().y,
			w = this.tBiasa * .5,
			y = jepit(p.fy * innerHeight, Math.min(this.tBiasa + (this.atas || 60) + 8, lantai), lantai),
			x = jepit(p.fx * innerWidth, w, Math.max(w, innerWidth - w));
		p.awan = y < lantai - 1;
		p.a = x - w;
		p.b = x + w;
		p.y = p.awan && !this.tenang.matches ? y + Math.sin(this.jam * 1.7) * 3 : y;
		return p;
	}
	/** Enco menetap di titik ini sampai dipindahkan lagi. */
	taruhDi({ x, y }) {
		if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return;
		const p = this.#titik({ bebas: 1, fx: x, fy: y });
		this.antre = [];
		this.payung = 0;
		this.x = (p.a + p.b) / 2;
		this.#mendarat(p);
	}
	/** Daftar kartu dicari paling sering sekali per detik; letaknya tetap diukur setiap dipakai. */
	#daftarPanggung() {
		if (!this.kartu || this.jam - this.kartuT > 1) {
			this.kartuT = this.jam;
			this.kartu = [...document.querySelectorAll(this.pilihPanggung)].filter(e => !e.closest(BUKAN) && !e.closest('[data-enco-skip]'));
			this.tempat.jelajah((this.atas || 0) + 8);
		}
		return this.kartu.filter(e => e.isConnected);
	}
	/** Pijakan untuk berdiri: lantai, kartu yang ditandai, dan elemen apa pun yang tepinya kelihatan. */
	#panggung() {
		const atas = TERKECIL + (this.atas || 0) + 14;
		if (this.hanyaLantai && !this.jalanJalan) return [this.#lantai()];
		const kartu = this.#daftarPanggung(),
			semua = kartu.map(e => this.#kotak(e));
		for (const { el, hias } of this.tempat.terlihat()) if (!kartu.includes(el) && !this.tempat.ngebut(el)) semua.push(Object.assign(this.#kotak(el), { hias }));
		return [this.#lantai(), ...semua.filter(p => !p.curam && p.b - p.a >= 34 && p.y > atas && p.y < innerHeight - 40 && p.a < innerWidth - 20 && p.b > 20)];
	}
	/** Tempat bergantung dan mengintip. */
	#celah() {
		if (this.hanyaLantai && !this.jalanJalan) return [];
		const kepala = document.querySelector('header'),
			atas = this.atas || 0,
			c = [];
		if (kepala && kepala.getBoundingClientRect().bottom > 20) c.push(this.#kotak(kepala, 'gantung'));
		for (const { el, r, hias } of this.tempat.terlihat()) {
			const teks = this.tempat.teks(el);
			if (r.height < (teks ? 14 : 26) || r.width < 60 || this.tempat.ngebut(el)) continue;
			const tambah = jenis => {
				const p = this.#kotak(el, jenis);
				// Mengintip dipotong di garis lurus, jadi hanya dari balik benda yang tepinya lurus
				if (!p.curam && !(jenis === 'intip' && this.tempat.bentuk(el))) c.push(Object.assign(p, { hias }));
			};
			if (r.bottom > atas + 10 && r.bottom < innerHeight - TERKECIL - 60) tambah('gantung');
			// Dari balik judul dan deskripsi ia muncul di garis atas hurufnya; bagian bawahnya terpotong, jadi tebalnya tidak masalah
			if (r.top > atas + TERKECIL && (teks || r.height > this.tBiasa * .4) && r.top < innerHeight - 40) tambah('intip');
			if (teks) continue;
			// Dari samping: hanya elemen bertepi lurus yang di sebelahnya masih ada ruang kosong
			if (r.height > 46 && Math.abs(this.tempat.miring(el)) < .03 && !this.tempat.bentuk(el)) for (const sisi of [-1, 1]) {
				const ruang = sisi > 0 ? innerWidth - r.right : r.left;
				if (ruang < TERKECIL * .5) continue;
				// Elemen pendek: badannya dikecilkan supaya potongannya tidak keluar dari tinggi elemennya
				const pendek = r.height < this.tBiasa * .9;
				const p = this.#samping({ el, jenis: 'samping', sisi, fy: pendek ? acak(.5, .7) : acak(.25, .85), t: pendek ? Math.max(TERKECIL, Math.round(r.height * 1.05)) : 0, hias });
				if (!p.hilang) c.push(p);
			}
		}
		return c;
	}
	#masuk(p, x) {
		const m = this.t * .3,
			a = Math.max(p.a, 0) + m,
			b = Math.min(p.b, innerWidth) - m;
		return b < a ? (a + b) / 2 : jepit(x, a, b);
	}
	// Sopan: hindari berdiri menutupi tombol, isian, dan tautan
	#ganggu(p, x, t = this.t, satu) {
		let n = 0;
		this.#pada(p, x);
		// Kaki, badan, dan kepala: judul dan paragraf di belakang kepala juga tidak boleh tertutup
		const arah = p.jenis === 'gantung' ? 1 : -1;
		const si = p.jenis === 'samping' ? Math.sin(MIRING_SAMPING) * p.sisi : 0,
			co = Math.cos(MIRING_SAMPING);
		for (const [dx, h] of p.jenis === 'intip' || si ? KEPALA : BADAN) {
			const el = document.elementsFromPoint(...(si ? [p.tepi + (h * si + dx * co) * t, p.y + (dx * si - h * co) * t] : [x + dx * t, p.y + arah * h * t])).find(q => !this.d.contains(q));
			if (el && (el.closest(ISI) || bertulisan(el)) && ++n && satu) break;
		}
		return n;
	}
	/** Tinggi badan terbesar yang muat di titik ini tanpa menutupi isi; 0 bila tidak ada yang muat. */
	#muat(p, x) {
		this.#pada(p, x);
		for (const k of MUAT) {
			const t = Math.max(TERKECIL, Math.round((p.t || this.tBiasa) * k));
			if (p.jenis === 'samping') {
				if ((p.sisi > 0 ? innerWidth - p.tepi : p.tepi) > t * .56 && !this.#ganggu(p, x, t, true)) return t;
				if (t === TERKECIL) break;
				continue;
			}
			const ruang = p.jenis === 'gantung' ? innerHeight - 20 - p.y : (p.y - (this.atas || 0)) / (p.jenis === 'intip' ? 1 - TENGGELAM : 1);
			if (t * 1.02 > ruang || t * .42 > p.b - p.a) continue;
			if (!this.#ganggu(p, x, t, true)) return t;
			if (t === TERKECIL) break;
		}
		return 0;
	}
	/** Ukuran badan di satu pijakan. */
	#ukuran(p) {
		return p.pas || p.t || this.tBiasa;
	}
	/** Titik berdiri paling kanan di lantai. */
	#sudut(p) {
		const kanan = this.#masuk(p, Math.min(p.b, this.batasTombol ?? p.b));
		if (!this.pojok) return kanan;
		// Dashboard: bila pojoknya di depan tombol, bergeser sedikit ke kiri sampai bebas supaya keduanya bisa ditekan
		for (let x = kanan; x >= this.#masuk(p, p.a) - 1; x -= this.t * .3) if (!this.#adaTombol(x)) return x;
		return kanan;
	}
	#diSudut() {
		return !!this.plat?.lantai && Math.abs(this.x - this.#sudut(this.plat)) < 8;
	}
	#adaTombol(x = this.x) {
		return [-.2, .2].some(dx => document.elementsFromPoint(x + dx * this.t, this.y - this.t * .25).some(q => !this.d.contains(q) && q.closest('button,input,select,textarea,[role="tab"]')));
	}
	/** Selagi mengintip dari lantai, bagian badan yang kelihatan ada di depan tombol, tautan, atau isian. */
	#tertutup(x = this.x) {
		const y = this.#lantai().y;
		return [-.3, 0, .3].some(dx => [.06, .28, .5].some(h => document.elementsFromPoint(x + dx * this.t, y - this.t * h).some(q => !this.d.contains(q) && q.closest('button,a[href],input,select,textarea,[role="tab"]'))));
	}
	/** Titik lantai terdekat dari pojok kanan yang tidak menutupi apa pun yang bisa ditekan. */
	#sudutLega(p) {
		const kanan = this.#sudut(p);
		if (this.pojok) return kanan;
		for (let x = kanan; x >= this.#masuk(p, p.a) - 1; x -= this.t * .3) if (!this.#tertutup(x)) return x;
		return kanan;
	}
	/** Sedang melayang atau berjalan melewati tombol: tekanannya milik tombol itu, bukan Enco. */
	#melintasTombol() {
		if (this.mode === 'dibawa' || this.mode === 'darat' && !('jalan' in (this.kini || {}))) return false;
		return [-.3, 0, .3].some(dx => [.1, .5, .9].some(h => document.elementsFromPoint(this.x + dx * this.t, this.y - this.t * h).some(q => !this.d.contains(q) && q.closest('button,a[href],input,select,textarea,[role="tab"]'))));
	}
	/** Masuk layar langsung di pojok (dashboard), bukan turun melewati isian. */
	kePojok() {
		if (this.mode !== 'udara') return;
		const p = this.#lantai();
		this.x = this.#sudut(p);
		this.#mendarat(p);
	}
	/** Pijakannya hilang (kartu tergulir keluar layar): terbang ke lantai, tidak dijatuhkan. */
	#pulang() {
		const p = this.#lantai();
		this.antre = [];
		this.e.benda(null);
		this.y = jepit(this.y, this.t, p.y);
		this.x = jepit(this.x, 20, innerWidth - 20);
		this.#loncat({ p, x: this.pojok ? this.#sudut(p) : this.#tempat(p), terbang: 1 });
	}
	#tempat(p) {
		return this.#carikan(p).x;
	}
	/** Titik paling lapang di satu pijakan; g di bawah 1 berarti tidak menutupi apa pun. */
	#carikan(p) {
		let baik = null;
		for (let i = 0; i < 8; i++) {
			const x = this.#masuk(p, i === 6 ? p.a : i === 7 ? p.b : acak(p.a, p.b)),
				g = this.#ganggu(p, x) + Math.random() * .3;
			if (!baik || g < baik.g) baik = {
				x,
				g
			};
		}
		return baik;
	}
	/** Tempat lain yang lapang, diacak supaya tidak selalu ke tempat yang sama: kebanyakan berdiri, sesekali bergantung atau mengintip. */
	#lapang(jenis, el) {
		const beda = p => (!el || p.el === el) && (jenis === undefined || !p.lantai && [jenis].flat().includes(p.jenis || '')) && !(p.lantai && this.plat?.lantai) && !(p.el && p.el === this.plat?.el),
			atas = this.#panggung().filter(beda),
			celah = this.#celah().filter(beda),
			// Perangkat lambat tetap mendapat beberapa kali coba; yang cepat berhenti sebelum terasa
			batas = performance.now() + (innerWidth < 700 ? 14 : 9);
		while ((atas.length || celah.length) && performance.now() < batas) {
			const dari = celah.length && (!atas.length || Math.random() < .42) ? celah : atas,
				// Foto melayang dan hiasan bergerak sering didahulukan: di sanalah ia paling lucu
				hias = Math.random() < .5 ? dari.findIndex(p => p.hias) : -1,
				[p] = dari.splice(hias >= 0 ? hias : Math.random() * dari.length | 0, 1);
			for (let i = 0; i < 4; i++) {
				const x = this.#masuk(p, i > 1 ? pilih([p.a, p.b]) : acak(p.a, p.b));
				if (p.lantai) {
					if (this.#ganggu(p, x, this.tBiasa)) continue;
					return { p, x };
				}
				this.#pada(p, x);
				if (!(p.jenis === 'samping' ? terbuka(p.el, p.tepi - p.sisi * 5, p.y) : terbuka(p.el, x, p.jenis === 'gantung' ? p.y - 4 : p.y + 4))) continue;
				const t = this.#muat(p, x);
				if (!t) continue;
				p.pas = t;
				return { p, x };
			}
		}
		return null;
	}
	/** Langsung pindah ke tempat nangkring: '' berdiri, 'gantung', atau 'intip'. false bila tidak ada yang muat. */
	nangkring(jenis, el, ...lalu) {
		this.#kenali(el);
		const di = this.mode === 'darat' && this.plat ? this.#lapang(jenis, el) : null;
		if (di) this.lakukan(this.#ke(di.p, di.x), lalu.length ? lalu : { pose: 'diam', t: 3 });
		return !!di;
	}
	#kenali(el) {
		if (el && !this.tempat.hiasan.has(el)) this.tempat.kenal.add(el);
	}
	/** Melompat masuk ke elemen bulat; logonya digantikan Enco selama ia di dalam. */
	masuk(el, ...lalu) {
		if (this.mode === 'udara2') return this.#nanti(() => this.masuk(el, ...lalu));
		if (this.mode !== 'darat' || !this.plat || !el?.isConnected) return false;
		const p = this.#bingkai(el);
		if (p.hilang) return false;
		if (this.plat.el === el && this.plat.jenis === 'bingkai') this.lakukan(lalu);
		else if (this.plat.lantai) this.lakukan(this.#ke(p, p.tengah), lalu);
		else this.#lompatKe(p, p.tengah, lalu);
		return true;
	}
	/** Naik ke tepi atas elemen melayang (jendela chat) tanpa memeriksa yang ada di belakangnya; bagian = letak dari kiri, 0 sampai 1. */
	naik(el, bagian, ...lalu) {
		if (this.mode === 'udara2') return this.#nanti(() => this.naik(el, bagian, ...lalu));
		if (this.mode !== 'darat' || !this.plat || !el?.isConnected) return false;
		const p = this.#kotak(el),
			t = Math.min(this.tBiasa, this.tinggiNaik || 96, p.y - (this.atas || 0) - 2);
		if (t < TERKECIL) return false;
		if (this.plat.el === el && !this.plat.jenis) this.lakukan(lalu);
		else {
			p.pas = t;
			this.#lompatKe(p, this.#masuk(p, campur(p.a, p.b, bagian)), lalu);
		}
		return true;
	}
	/** Tanpa ancang-ancang: pijakannya (jendela chat, bingkai) bisa hilang di gambar berikutnya. */
	#lompatKe(p, x, lalu) {
		this.bangun();
		this.kini = null;
		this.antre = [{ pose: 'mendarat', t: .24 }, ...lalu.flat()];
		this.#loncat({ p, x, terbang: 1 });
	}
	/** Diminta selagi terbang: dikerjakan begitu mendarat. */
	#nanti(kerja) {
		this.sesudah = kerja;
		return true;
	}
	/** Mengganti yang sedang dilakukan di tempat ini juga. */
	langsung(langkah) {
		this.bangun();
		if (this.mode === 'udara2') this.antre = langkah.flat();
		else if (this.mode === 'darat' && this.plat) this.lakukan(langkah);
	}
	/** Satu langkah berjalan di pijakan yang sama; bagian = 0 sampai 1. */
	kePetak(bagian, lain) {
		return this.plat ? { jalan: this.#masuk(this.plat, campur(this.plat.a, this.plat.b, bagian)), plat: this.plat, ...lain } : { pose: 'diam', t: .1 };
	}
	/** Keluar dari bingkai atau turun dari jendela chat, kembali ke lantai. */
	keluar(...lalu) {
		if (this.mode !== 'darat' || !this.plat || this.plat.lantai) return;
		const p = this.#lantai();
		this.lakukan(this.#ke(p, this.#sudut(p)), lalu);
	}
	/** Sedang di dalam bingkai elemen ini? */
	diDalam(el) {
		return this.mode === 'darat' && this.plat?.jenis === 'bingkai' && (!el || this.plat.el === el);
	}
	#tombolChat() {
		const el = this.hormatiTombol && this.batasTombol && !this.tamu ? document.querySelector('.ai-chat-btn') : null;
		return el && !el.closest('[data-enco-skip]') ? el : null;
	}
	/** Berlari menjauh ke tempat lain mana pun; dipakai main kejar-kejaran. */
	kabur() {
		if (this.nangkring(Math.random() < .3 ? undefined : '')) return;
		const p = this.#lantai(),
			x = this.#masuk(p, this.x > (p.a + p.b) / 2 ? acak(p.a, p.a + (p.b - p.a) * .3) : acak(p.a + (p.b - p.a) * .7, p.b));
		this.lakukan(this.plat?.lantai ? { jalan: x, plat: p, cepat: 1 } : this.#ke(p, x), { pose: 'kacak', t: 4, hadap: 0 });
	}
	/** Tempatnya berpijak sekarang, untuk memilih bahan obrolan yang cocok. */
	pijakan() {
		const p = this.plat,
			el = p?.el;
		if (!p || p.lantai) return 'floor';
		if (p.bebas) return 'cloud';
		if (p.jenis === 'gantung') return 'hang';
		if (p.jenis === 'dalam') return 'photo';
		if (p.jenis) return 'peek';
		if (/^H[1-4]$/.test(el.tagName)) return 'heading';
		if (/^(IMG|VIDEO|PICTURE)$/.test(el.tagName) || this.tempat.hiasan.has(el)) return 'photo';
		if (el.closest('button,a')) return 'button';
		return /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) ? 'field' : 'card';
	}
	/** Judul dan tautan dari kartu yang diinjak. */
	#isiKartu(el) {
		const judul = el?.querySelector('h2,h3,h4')?.textContent?.replace(/\s+/g, ' ').trim();
		if (!judul || judul.length < 4) return null;
		const a = el.closest('a[href]') || el.querySelector('h2 a[href],h3 a[href],h4 a[href]') || (el.querySelectorAll('a[href]').length === 1 ? el.querySelector('a[href]') : null);
		return { judul: judul.length > 58 ? judul.slice(0, 55).replace(/\s+\S*$/, '') + '…' : judul, a };
	}
	/** Kartu yang diinjak ikut terpental sedikit, tanpa mengubah gaya kartunya. */
	#pentalkan(el, k = 1) {
		if (!el || this.tenang.matches || el.tagName === 'HEADER') return;
		try {
			el.animate([{ translate: '0 0' }, { translate: `0 ${3 * k}px`, offset: .3 }, { translate: `0 ${-1.5 * k}px`, offset: .65 }, { translate: '0 0' }], { duration: 320, easing: 'ease-out' });
		} catch {}
	}

	// ---- Rencana gerak: daftar langkah kecil yang dijalankan berurutan
	lakukan(...l) {
		// Rencana bisa bersarang (langkah pindah berisi beberapa langkah kecil): buka semua lapisnya
		this.antre = l.flat(Infinity).filter(Boolean);
		this.lama = 0;
		this.kini = null;
	}
	#ke(p, x) {
		const sini = this.plat;
		x = this.#masuk(p, x);
		if (!sini || sini === p || sini.lantai && p.lantai || sini.el && sini.el === p.el && !sini.jenis && !p.jenis) return [{
			jalan: x,
			plat: p
		}];
		// Dari tempat bergantung atau mengintip, dan menuju ke sana, langsung terbang
		if ([sini.jenis, p.jenis].some(j => j === 'bingkai' || j === 'dalam')) return [{ pose: 'ancang', t: .2 }, { loncat: { p, x, terbang: Math.hypot(x - this.x, p.y - this.y) > this.t * 2.4 } }, { pose: 'mendarat', t: .24 }];
		if (sini.jenis || p.jenis) return [sini.jenis === 'gantung' ? { pose: 'gantung', t: .34, lepas: 1 } : sini.jenis ? { pose: 'panjat', t: .6, naik: 1 } : { pose: 'ancang', t: .2 }, { loncat: { p, x, terbang: 1 } }, { pose: 'mendarat', t: .24 }];
		const dekat = this.#masuk(sini, jepit(x, sini.a, sini.b)),
			jauh = Math.hypot(x - dekat, p.y - sini.y),
			naik = sini.y - p.y;
		const terbang = naik > this.t * 1.5 || jauh > this.t * 2.6;
		const mulai = Math.abs(dekat - this.x) > this.t * 3.2 ? this.x + Math.sign(dekat - this.x) * this.t * 2 : dekat;
		return [{
			jalan: mulai,
			plat: sini
		}, {
			pose: 'ancang',
			t: .2
		}, {
			loncat: {
				p,
				x,
				terbang
			}
		}, {
			pose: 'mendarat',
			t: .24
		}];
	}
	kePanggung(el, x) {
		const p = this.#kotak(el);
		return this.#ke(p, x ?? this.#tempat(p));
	}
	ucap(t, ms = 0) {
		clearTimeout(this.uT);
		// Terbalik: balonnya akan menutupi elemen tempatnya bergantung
		if (this.plat?.jenis === 'gantung' || this.plat?.jenis === 'samping') t = '';
		this.gelembung.replaceChildren();
		if (t) {
			const isi = document.createElement('span');
			isi.className = 'eh-kata-teks';
			isi.textContent = t;
			this.gelembung.append(isi);
		}
		this.gelembung.classList.remove('setara', 'jajar');
		this.gelembung.classList.toggle('ada', !!t);
		if (!t) this.selesai('ajakan');
		if (t) this.uT = setTimeout(() => this.gelembung.classList.remove('ada'), ms || 1600 + t.length * 55);
	}
	bit(n, w = '#48BEF4', j = 1, o = {}) {
		if (this.tenang.matches) return;
		for (let i = 0; i < j; i++) {
			const b = document.createElement('i');
			b.className = 'eh-bit';
			b.style.backgroundImage = `url(${piksel(n, w)})`;
			if (o.k) b.style.width = b.style.height = o.k + 'px';
			document.body.append(b);
			const x = this.x + (o.x || 0) + acak(-1, 1) * (o.s ?? this.t * .25),
				y = this.y - (o.y ?? this.t),
				dx = acak(-1, 1) * (o.dx ?? 16),
				dy = o.dy ?? -38;
			b.animate([{
				transform: `translate(${x}px,${y}px) scale(.4)`,
				opacity: 0
			}, {
				transform: `translate(${x + dx * .4}px,${y + dy * .4}px) scale(1)`,
				opacity: 1,
				offset: .25
			}, {
				transform: `translate(${x + dx}px,${y + dy}px) scale(1)`,
				opacity: 0
			}], {
				duration: o.ms || 1100,
				delay: i * (o.jeda ?? 70),
				easing: 'steps(9)',
				fill: 'both'
			}).onfinish = () => b.remove();
		}
	}

	/** Ajakan dengan tombol: [[tulisan, tindakan]], misalnya membuka chat atau menyembunyikan Enco. */
	ajak(t, pilihan, langkah, { lama = 8, setara, jajar, isian } = {}) {
		this.diajak = this.jam + lama + 1;
		this.ucap(t, lama * 1000);
		this.gelembung.classList.toggle('setara', !!setara);
		this.gelembung.classList.toggle('jajar', !!jajar);
		// Menunggu di tempat supaya tombolnya tidak hilang tertimpa kegiatan berikutnya
		this.lakukan({ pose: 'diam', hadap: 0, ...langkah, t: lama, sampai: 'ajakan' });
		if (isian) {
			const form = document.createElement('form');
			form.className = 'eh-isian';
			const kolom = document.createElement('input');
			Object.assign(kolom, { type: 'text', maxLength: 24, autocomplete: 'given-name', placeholder: isian.contoh });
			kolom.setAttribute('aria-label', t);
			form.append(kolom);
			form.onsubmit = e => {
				e.preventDefault();
				if (!kolom.value.trim()) return kolom.focus();
				this.ucap('');
				isian.kirim(kolom.value);
			};
			// Selama menulis, ajakannya tidak ditutup
			kolom.oninput = () => {
				clearTimeout(this.uT);
				this.lama = Math.max(this.lama, 20);
				this.diajak = this.jam + 21;
			};
			this.gelembung.append(form);
		}
		for (const [label, fn] of pilihan) {
			const b = document.createElement('button');
			b.type = 'button';
			b.className = 'eh-ajak';
			b.textContent = label;
			b.onclick = () => {
				this.ucap('');
				fn();
			};
			this.gelembung.append(b);
		}
	}
	/**
	 * Mengobrol dengan pengunjung yang menekannya: ia muncul penuh dan tidak pindah dulu. Dari tempat bergantung atau
	 * mengintip ia lebih dulu berdiri, karena balon katanya tidak punya tempat di sana.
	 */
	sapa(mulai) {
		this.diajak = this.jam + 12;
		this.intip = 0;
		if (this.mode !== 'darat') {
			// Ditekan selagi terbang: dijawab begitu mendarat
			this.sapaNanti = mulai;
			return;
		}
		const jenis = this.plat?.jenis;
		if (!jenis) return mulai();
		const di = jenis !== 'intip' || !this.#muatDiAtas() ? this.#lapang('') || { p: this.#lantai(), x: this.#sudut(this.#lantai()) } : null;
		this.lakukan(di ? this.#ke(di.p, di.x) : { pose: 'panjat', t: .8, naik: 1 }, { pose: 'diam', t: .1 }, { panggil: mulai });
	}
	/** Menghentikan semua gerak, pendengar, dan memori yang dipakai. */
	hancur() {
		this.putus.abort();
		cancelAnimationFrame(this.bingkai);
		clearTimeout(this.uT);
		this.d.remove();
		this.e.buang();
	}
	/** Muncul langsung di satu tempat. */
	hadir(el, {
		pose = 'diam',
		benda,
		t = 6,
		x
	} = {}) {
		const p = this.#kotak(el);
		this.besar(p.t || this.tBiasa);
		this.plat = p;
		this.mode = 'darat';
		this.x = x ?? (p.a + p.b) / 2;
		this.y = p.y;
		this.vx = this.vy = 0;
		this.e.goyang = 0;
		this.e.jalan = 0;
		this.e.arah = 0;
		this.lakukan({
			pose,
			benda,
			t,
			hadap: 0
		});
		this.e.nama = pose;
		this.e.t = 0;
		this.e.langsung();
	}
	jatuhkan() {
		this.besar(this.tBiasa);
		this.plat = null;
		this.mode = 'jatuh';
		this.x = this.#tempat(this.#lantai());
		this.y = innerHeight - this.t * 1.6;
		this.vx = this.vy = 0;
		this.jt = this.jam;
		this.antre = [];
		this.kini = null;
		this.e.benda(null);
	}
	atur(cara) {
		this.cara = cara;
		this.d.style.display = cara === 'sembunyi' ? 'none' : '';
	}

	// ---- Kegiatan bebas: [nama, nilai(k), langkah(k)]
	#kegiatan() {
		const k = {
			malam: (h => h >= 22 || h < 5)(new Date().getHours()),
			idle: this.jam - this.diamPengguna,
			hp: innerWidth < 700
		};
		const semua = (this.kata[this.halaman]?.length ? this.kata[this.halaman] : this.kata.general) || [],
			H = this.halaman,
			G = (SEMANGAT[this.semangat] || SEMANGAT.normal).gerak,
			di = (...h) => h.includes(H),
			kabar = this.kabarBaru.find(q => !this.sudahKabar.has(q.id) && !(q.href && location.pathname === q.href)),
			tujuan = (this.pojok ? k.idle > SEPI : k.idle < 150) && !this.plat?.bebas ? this.#lapang() : null,
			kartu = this.plat?.el ? this.#isiKartu(this.plat.el) : null,
			panjang = this.plat ? Math.min(this.plat.b, innerWidth) - Math.max(this.plat.a, 0) : 0;
		// Kabar yang menunggu makin lama makin didahulukan
		if (kabar?.id !== this.kabarTunggu?.id) this.kabarTunggu = kabar && { id: kabar.id, sejak: this.jam };
		const desak = kabar && this.jam > 14 ? Math.min(5, 1 + (this.jam - this.kabarTunggu.sejak) * .12) : 0;
		const pindah = [this.plat && tujuan ? this.#ke(tujuan.p, tujuan.x) : null, { pose: 'diam', t: acak(.8, 2) }],
			jenis = this.plat?.jenis;
		// Bergantung dan mengintip punya kegiatannya sendiri; semuanya aman tanpa suara
		if (jenis === 'bingkai') return this.#diRumah(k);
		if (jenis === 'dalam') return this.#diFoto(k);
		if (jenis === 'samping') return [['sampingLihat', .7, () => [{ pose: 'intipSamping', t: acak(3, 6) }]], ['sampingDadah', .45, () => [{ pose: pilih(['lambai', 'kecup', 'bisik']), t: 2.4, hadap: 0 }]], ['sampingUmpet', .4, () => [{ pose: 'intipSamping', t: 1.3, umpet: 1 }, { pose: 'kaget', t: .9, hadap: 0 }, { pose: 'intipSamping', t: 2 }]], ['terowongan', .55, () => this.#terowongan()], ['pindah', tujuan ? .3 + this.bosan + desak : 0, () => pindah]];
		if (jenis === 'gantung') return [['ayun', .7, () => [{ pose: 'gantung', t: acak(4, 7) }]], ['dadah', .4, () => [{ pose: 'gantungLambai', t: 2.6, hadap: 0 }]], ['kelelawar', k.idle > 12 ? .7 : .15, () => [{ pose: 'gantungTidur', t: acak(6, 12), tidur: 1 }]], ['pindah', tujuan ? .3 + this.bosan + desak : 0, () => pindah]];
		if (jenis === 'intip') return [['tengger', .7, () => [{ pose: 'tengger', t: acak(3, 6) }]], ['naik', this.#muatDiAtas() ? .6 : 0, () => [{ pose: 'panjat', t: .9, naik: 1 }, { pose: pilih(['sorak', 'lambai', 'ayunKaki']), t: 2.4, hadap: 0 }]], ['terowongan', .45, () => this.#terowongan()], ['sembunyi', .3, () => [{ pose: 'tengger', t: 1.5, umpet: 1 }, { pose: 'kaget', t: .9, hadap: 0 }, { pose: 'tengger', t: 2 }]], ['pindah', tujuan ? .2 + this.bosan + desak : 0, () => pindah]];
		const lucu = (di('dashboard') ? .24 : .4) * G,
			kata = t => !this.boleh || this.boleh.includes('talk') ? t : undefined;
		const pegang = (pose, benda, a, b, o) => Object.assign(() => [{ pose, benda, t: acak(a, b), ...o }], { benda });
		// [nama, kelompok, nilai, langkah]. Kelompok bisa dimatikan pengurus di Settings.
		return [['jalan', 'walk', this.intip || panjang < 120 ? 0 : (.5 + this.bosan * .5) * G, () => [this.#ke(this.plat, this.#tempat(this.plat)), {
			pose: 'diam',
			t: acak(1, 2.4)
		}]], ['pindah', 'walk', tujuan ? (.8 + this.bosan * 1.4) * G : 0, () => pindah], ['luncur', 'walk', !this.intip && this.plat?.lantai && panjang > 340 ? .2 * G : 0, () => {
			const kiri = this.x > innerWidth / 2;
			return [{
				jalan: this.#masuk(this.plat, kiri ? acak(20, innerWidth * .3) : acak(innerWidth * .7, innerWidth - 20)),
				plat: this.plat,
				luncur: 1
			}, {
				pose: 'berputar',
				t: 1
			}];
		}], ['duduk', 'sit', this.plat?.lantai ? .3 : .24, pegang('duduk', null, 5, 9)], ['bersila', 'sit', .3, pegang('bersila', null, 5, 9, { hadap: 0 })], ['selonjor', 'sit', .28, pegang('selonjor', null, 5, 9, { hadap: .2 })], ['pelukLutut', 'sit', .24, pegang('pelukLutut', null, 5, 8)], ['jongkok', 'sit', .22, () => [{
			pose: 'jongkok',
			t: acak(3, 5),
			lirik: this.#sasaran()
		}]], ['menatapLangit', 'sit', k.malam ? .5 : .14, () => [{
			pose: 'bintangJatuh',
			t: acak(4, 7),
			hadap: .2,
			bitUlang: ['bintang', '#FF8A54', 1.8],
			ucap: kata(pilih(['Itu bintang jatuh?', 'Langitnya luas sekali.', 'Bikin permintaan dulu.']))
		}]], ['ikutBaca', 'work', di('news', 'campus', 'organization', 'works') ? .3 : .08, () => [{
			// Duduk membelakangi pengunjung, ikut menghadap halamannya
			pose: 'bersila',
			t: acak(3.5, 5.5),
			hadap: 2.7
		}, {
			pose: pilih(['tunjukAtas', 'tepuk', 'pikir']),
			t: 1.8,
			hadap: 0,
			ucap: kata(pilih(['Oh, begitu ceritanya.', 'Aku baru tahu.', 'Bagian ini menarik.', 'Sudah kubaca, giliranmu.']))
		}]], ['kepalaBerdiri', 'dance', lucu * .7, () => [{
			pose: 'kepalaBerdiri',
			t: acak(3, 4.6),
			hadap: 0,
			ucap: kata(pilih(['Dari sini semuanya terbalik.', 'Darahku turun ke kepala.', 'Coba juga, tapi pegangan.']))
		}, {
			pose: 'pusing',
			t: 1.4
		}]], ['pushup', 'dance', lucu * .6 * this.tenaga, () => [{
			pose: 'pushup',
			t: acak(3.4, 5),
			hadap: 0,
			ucap: kata(pilih(['Satu... dua... tiga...', 'Biar kuat angkat kardus.', 'Dua puluh. Eh, dua.']))
		}, {
			pose: 'gerah',
			t: 2,
			hadap: 0
		}]], ['cuaca', 'sit', .14, () => [{
			pose: k.malam || new Date().getHours() < 7 ? 'kedinginan' : 'gerah',
			t: acak(2.4, 3.6),
			hadap: 0,
			ucap: kata(k.malam || new Date().getHours() < 7 ? 'Malang dingin, ya.' : 'Gerah. Kipasnya mana?')
		}]], ['girang', 'dance', .16 * G, pegang('girang', null, 1.8, 2.8, { hadap: 0 })], ['kecup', 'play', lucu * .6, pegang('kecup', null, 1.9, 1.9, { hadap: 0, bitUlang: ['hati', '#FF8A54', .7] })], ['intipJari', 'play', lucu * .6, pegang('intipJari', null, 3, 4.4, { hadap: 0 })], ['terkantuk', 'sleep', (1 - this.tenaga) * .5 + (k.malam ? .3 : 0), pegang('terkantuk', null, 5, 8)], ['rumah', 'play', this.#tombolChat() && !this.intip && this.jam - (this.rumahT ?? -20) > 50 ? .42 * G + this.bosan * .3 : 0, () => {
			const el = this.#tombolChat();
			return el ? [this.#ke(this.#bingkai(el), 0), { pose: 'tempelKaca', t: 2.4, hadap: 0 }] : [{ pose: 'diam', t: 1 }];
		}], ['ayunKaki', 'sit', this.plat?.el ? .6 : 0, pegang('ayunKaki', null, 5, 9)], ['rebahan', 'sit', this.plat?.el && panjang > this.t * .8 ? .45 : .06, pegang('rebahan', null, 5, 9, { hadap: this.x > innerWidth / 2 ? -.5 : .5 })], ['ayunan', 'play', this.ayun > 3 ? .7 : 0, () => [{
			pose: 'ayunKaki',
			t: acak(4, 7),
			hadap: 0,
			bitUlang: ['nada', '#48BEF4', 1.4],
			ucap: kata(pilih(['Wii, bergoyang!', 'Seperti naik perahu.', 'Pegangan yang erat.', 'Dorong lagi!', 'Pemandangannya bagus dari sini.']))
		}]], ['selancar', 'dance', this.ayun > 3 ? .45 * G : 0, pegang('ombak', null, 3, 5, { hadap: .3 })], ['longok', 'play', this.plat?.el ? .35 : 0, pegang('longok', null, 2.4, 3.8, { hadap: 0 })], ['umpet', 'play', this.plat?.el && !this.plat.t && this.plat.tebal > this.t * .5 ? lucu : 0, () => [{
			pose: 'tengger',
			t: acak(2.4, 3.6),
			turun: 1
		}, {
			pose: 'panjat',
			t: .9,
			naik: 1
		}, {
			pose: 'ketawa',
			t: 1.6,
			hadap: 0,
			ucap: kata(pilih(['Kaget, ya?', 'Aku di sini!', 'Ba!']))
		}]], ['siul', 'sit', .24, pegang('siul', null, 3, 5, { hadap: .3, bitUlang: ['nada', '#48BEF4', .9] })], ['sandar', 'sit', .2, pegang('sandar', null, 3, 5)], ['balon', 'play', .2 * G, pegang('balon', 'balon', 4, 6, { hadap: 0 })], ['eskrim', 'sit', k.malam ? .05 : .22, pegang('makan', 'eskrim', 5, 7, { hadap: .2 })], ['gitar', 'dance', .22 * G, pegang('petik', 'gitar', 5, 8, { hadap: .1, bitUlang: ['nada', '#FF8A54', .8] })], ['minum', 'sit', .2, pegang('minum', 'gelas', 5, 7.5, {
			bitUlang: ['uap', '#f1f6fa', 1.3],
			hadap: 0
		})], ['tengok', 'sit', .34, () => [{
			pose: 'intip',
			t: 1.6
		}, {
			pose: 'diam',
			t: .8
		}]], ['cerita', 'talk', semua.length ? .34 + (k.idle > 4 ? .2 : 0) : 0, () => {
			const t = pilih(semua);
			return [{
				pose: 'bicara',
				t: 1.4 + t.length * .055,
				ucap: t,
				hadap: 0
			}];
		}], ['tanyaKartu', 'talk', kartu ? .5 : 0, () => [{
			pose: 'ketuk',
			t: 1,
			getar: this.plat.el
		}, {
			pose: 'tunjukBawah',
			t: 4.5,
			hadap: 0,
			ucap: di('dashboard') ? `Ini bagian "${kartu.judul}".` : `Sudah lihat "${kartu.judul}"?`,
			tombol: kartu.a ? ['Buka', kartu.a] : null
		}]], ['kabar', 'news', desak, () => {
			this.sudahKabar.add(kabar.id);
			this.saatKabar?.(kabar);
			const papan = kabar.papan;
			return [{
				pose: papan ? 'pamer' : 'umumkan',
				benda: papan ? null : 'megafon',
				tulis: papan,
				t: 6.5,
				hadap: 0,
				ucap: kabar.teks,
				tombol: kabar.href ? [kabar.tombol || 'Buka', kabar.href] : null
			}];
		}], ['joget', 'dance', (this.tenaga * .2 + this.bosan * .2) * G, () => [{
			pose: 'joget',
			t: acak(3, 5),
			bit: ['nada', '#48BEF4']
		}]], ['putar', 'dance', .12 * G, () => [{
			pose: 'berputar',
			t: 1
		}, {
			pose: 'sorak',
			t: .9
		}]], ['moonwalk', 'dance', !this.intip && panjang > 260 ? lucu : 0, () => [{
			jalan: this.#masuk(this.plat, this.x > (this.plat.a + this.plat.b) / 2 ? this.x - acak(140, 320) : this.x + acak(140, 320)),
			plat: this.plat,
			mundur: 1
		}, {
			pose: 'berputar',
			t: 1
		}, {
			pose: 'tunjukAtas',
			t: 1.3,
			hadap: 0,
			bit: ['bintang', '#FF8A54', 3]
		}]], ['jungkir', 'dance', lucu, () => [{
			pose: 'ancang',
			t: .28
		}, {
			pose: 'jungkir',
			t: 1.35,
			hadap: .5
		}, {
			pose: 'sorak',
			t: 1.1,
			hadap: 0,
			ucap: kata(pilih(['Tadaa!', 'Nilai berapa?', 'Mulus, kan?']))
		}]], ['robot', 'dance', lucu, () => [{
			pose: 'robot',
			t: acak(4, 6),
			hadap: 0,
			ucap: kata('Bip. Bop. Sistem normal.')
		}]], ['ayam', 'dance', lucu, () => [{
			pose: 'ayam',
			t: acak(3, 4.6),
			hadap: 0,
			bit: ['nada', '#FF8A54', 3]
		}]], ['kungfu', 'play', lucu, () => [{
			pose: 'kungfu',
			t: 3.9,
			hadap: .35,
			ucap: kata('Ciaaat!')
		}, {
			pose: 'hormat',
			t: 1.1,
			hadap: 0
		}]], ['cilukba', 'play', lucu, () => [{
			pose: 'malu',
			t: 1.9,
			hadap: 0,
			ucap: kata('Ciluuuk...')
		}, {
			pose: 'kaget',
			t: .8,
			hadap: 0,
			ucap: kata('Ba!')
		}, {
			pose: 'ketawa',
			t: 1.6,
			hadap: 0
		}]], ['patung', 'play', lucu * .8, () => [{
			pose: 'patung',
			t: acak(5, 7),
			hadap: 0
		}, {
			pose: 'kaget',
			t: .5,
			hadap: 0
		}, {
			pose: 'ketawa',
			t: 2,
			hadap: 0,
			ucap: kata('Kukira kamu percaya aku patung.')
		}]], ['bersin', 'play', lucu * .8, () => [{
			pose: 'bersin',
			t: 1.9,
			bitUlang: ['debu', '#ADBED3', 1.2]
		}, {
			pose: 'malu',
			t: 1.8,
			hadap: 0,
			ucap: kata('Hatsyi! Maaf, debu.')
		}]], ['pantomim', 'play', lucu * .8, () => [{
			pose: 'dinding',
			t: acak(3.4, 5),
			hadap: .3
		}, {
			pose: 'angkatBahu',
			t: 1.6,
			hadap: 0,
			ucap: kata('Kacanya bersih sekali.')
		}]], ['tersandung', 'walk', !this.intip && panjang > 200 ? lucu * .8 : 0, () => [{
			jalan: this.#masuk(this.plat, this.x + (this.x > (this.plat.a + this.plat.b) / 2 ? -1 : 1) * acak(90, 200)),
			plat: this.plat
		}, {
			pose: 'sandung',
			t: .75
		}, {
			pose: 'malu',
			t: 2,
			hadap: 0,
			ucap: kata('Tidak ada yang lihat, kan?')
		}]], ['lawak', 'talk', lucu, () => {
			const [tanya, jawab] = pilih(LAWAK);
			return [{
				pose: 'bicara',
				t: 2.2 + tanya.length * .05,
				hadap: 0,
				ucap: tanya
			}, {
				pose: 'tunjukAtas',
				t: 2 + jawab.length * .05,
				hadap: 0,
				ucap: jawab
			}, {
				pose: 'ketawa',
				t: 1.8,
				hadap: 0
			}];
		}], ['senam', 'dance', (.1 + this.tenaga * .12) * G, () => [{
			pose: 'senam',
			t: acak(2.6, 4.4),
			hadap: 0
		}, {
			pose: 'regang',
			t: 1.4
		}]], ['kibar', 'dance', (di('organization', 'events') ? .45 : .08) * G, pegang('kibar', 'bendera', 3.5, 5.5, {
			hadap: 0
		})], ['timang', 'play', .22 * G, () => [{
			pose: 'timang',
			benda: 'bola',
			t: acak(4, 7),
			hadap: 0
		}, {
			pose: 'hormat',
			t: 1
		}]], ['telusur', 'play', .24, () => {
			const el = this.#sasaran();
			return [{
				pose: 'teropong',
				benda: 'kaca',
				t: acak(3, 4.6),
				lirik: el,
				tuju: el
			}, {
				pose: pilih(['pikir', 'angkatBahu', 'tepuk']),
				t: 1.4
			}];
		}], ['ketawa', 'play', .1 * G, pegang('ketawa', null, 1.6, 2.4, {
			hadap: 0
		})], ['regang', 'sit', (1 - this.tenaga) * .4, pegang('regang', null, 2, 2.2)], ['pikir', 'sit', .16, pegang('pikir', null, 2, 3.4)], ['ketik', 'work', di('dashboard', 'works') ? .5 : .1, pegang('ketik', 'laptop', 5, 9)], ['baca', 'work', di('news') ? .6 : .08, pegang('baca', 'koran', 4, 7)], ['belajar', 'work', di('campus') ? .6 : .05, pegang('baca', 'buku', 4, 7)], ['potret', 'work', di('gallery', 'events') ? .6 : .05, () => [{
			pose: 'potret',
			t: 2.4,
			benda: 'kamera',
			hadap: 0,
			kilat: 1
		}, {
			pose: 'sorak',
			t: .9
		}]], ['angkut', 'work', di('store') ? .5 : 0, () => [{
			jalan: this.#tempat(this.plat),
			plat: this.plat,
			bawa: 1
		}, {
			pose: 'angkut',
			t: 1.2,
			benda: 'kardus',
			hadap: 0
		}]], ['belanja', 'work', di('store') ? .45 : 0, pegang('angkut', 'tas', 2.6, 4, {
			hadap: 0
		})], ['surat', 'work', di('dashboard') ? .25 : 0, pegang('angkut', 'amplop', 2.4, 3.6, {
			hadap: 0
		})], ['tidur', 'sleep', desak ? .1 : k.idle > 25 ? 1.2 + k.idle / 60 : (k.malam ? .25 : 0) + (1 - this.tenaga) * .5, () => [{
			pose: 'menguap',
			t: 2.2
		}, {
			// Tidur telungkup dan miring butuh pijakan selebar badannya
			...(Math.random() < .3 ? { pose: 'dekap', benda: 'bantal' } : { pose: pilih(panjang > this.t * 1.1 ? ['tidur', 'meringkuk', 'tidurMiring', 'tidurTengkurap', 'tidurMiring'] : ['tidur', 'meringkuk']), hadap: 0 }),
			t: acak(12, 22),
			tidur: 1
		}]], ['hampiri', 'walk', this.kursor && this.jam - this.kursorT < 3 && !k.hp ? .4 * G : 0, () => {
			const p = this.plat;
			return [this.#ke(p, this.kursor[0] + (this.x < this.kursor[0] ? -1 : 1) * this.t * .8), {
				pose: pilih(['lambai', 'halo', 'peluk']),
				t: 1.4,
				hadap: 0
			}];
		}]].filter(([, g]) => !this.boleh || this.boleh.includes(g)).map(([n, h, v, f]) => [n, (this.e.bendaSiap(f.benda || PERLU[n]) ? v : 0) * (this.sifat?.[h] ?? 1) * (n === 'kabar' ? 1 : 1 - .88 * Math.exp(-(this.jam - (this.ingat[n] ?? -99)) / 32)), f]).concat(this.adegan && !this.intip && !this.plat?.jenis ? [['adegan', 1.5, () => this.#rangkai(this.adegan())]] : []);
	}
	/** Di dalam foto: bergaya sebentar, lalu keluar lagi. */
	#diFoto(k) {
		const lama = this.jam - (this.masukT || 0),
			keluar = () => {
				const p = this.#lantai();
				return [this.#ke(p, this.#tempat(p)), { pose: 'diam', t: 1 }];
			};
		if (lama > 9) return [['keluarFoto', 1, keluar]];
		return [['gayaFoto', 1, () => [{ pose: pilih(['hormat', 'dab', 'pahlawan', 'girang', 'kecup', 'bersila', 'lambai', 'intipJari']), t: acak(1.8, 2.8), hadap: 0 }]], ['keluarFoto', k.idle > 20 ? .3 : .5, keluar]];
	}
	/** Di dalam tombol chat: logonya menjadi Enco. Makin lama di dalam, makin ingin keluar. */
	#diRumah(k) {
		const lama = this.jam - (this.rumahT ?? this.jam),
			el = this.plat.el,
			s = (pose, a, b, lain) => () => [{ pose, t: acak(a, b), hadap: 0, ...lain }];
		return [['tempelKaca', .6, s('tempelKaca', 2.6, 4.4)], ['ketukKaca', .55, s('ketukKaca', 2.6, 3.2, { getar: el })], ['dadahKaca', .45, s('lambai', 1.8, 2.4)], ['intipKaca', .35, s('intipJari', 3, 4)], ['putarKaca', .25, s('berputar', 1, 1)], ['jogetKaca', .3, s('joget', 2.4, 3.6, { bit: ['nada', '#48BEF4', 2] })], ['kecupKaca', .2, s('kecup', 1.9, 1.9, { bitUlang: ['hati', '#FF8A54', .8] })], ['nyanyiKaca', .25, s('siul', 2.6, 4, { bitUlang: ['nada', '#48BEF4', .8] })], ['terbalikKaca', .16, () => [{ pose: 'jungkir', t: 1.35, hadap: .5 }, { pose: 'pusing', t: 1.6 }]], ['tidurKaca', k.idle > 12 ? 1.1 : .1, s('terkantuk', 7, 13, { tidur: 1 })], ['keluarKaca', lama > 26 ? 4 : lama > 9 ? (k.idle > 12 ? .1 : .3) + lama / 40 : 0, () => {
			const p = this.#lantai();
			return [this.#ke(p, this.#sudut(p)), { pose: pilih(['regang', 'sorak', 'hormat']), t: 1.4, hadap: 0 }];
		}]].map(([n, v, f]) => [n, v * (1 - .85 * Math.exp(-(this.jam - (this.ingat[n] ?? -99)) / 20)), f]);
	}
	/** Masuk ke balik elemen ini, lalu muncul dari balik elemen lain. */
	#terowongan() {
		const lubang = this.#lapang('intip') || this.#lapang('samping'),
			diam = this.plat?.jenis === 'samping' ? 'intipSamping' : 'tengger';
		if (!lubang) return [{ pose: diam, t: 2 }];
		return [{ pose: diam, t: .7, umpet: 1 }, { muncul: lubang }, { pose: 'kaget', t: .9, hadap: 0 }, { pose: lubang.p.jenis === 'samping' ? 'intipSamping' : 'tengger', t: 3 }];
	}
	/** Ciluk ba: sembunyi penuh di balik elemen, lalu muncul di sana, di tempat lain, atau lebih cepat karena ketahuan. */
	#ciluk(a) {
		const bebas = this.plat?.bebas || this.hanyaLantai && !this.jalanJalan;
		// Sekali per ciluk ba, jadi boleh mencari sedikit lebih lama daripada berpindah biasa
		let di = null;
		if (!bebas) {
			const batas = performance.now() + 28;
			for (const el of [a.tuju, ...(a.calon || [])]) {
				if (di || !el?.isConnected || performance.now() > batas) continue;
				this.#kenali(el);
				di = this.#lapang(['intip', 'samping'], el);
			}
			di ||= this.#lapang('intip') || this.#lapang('samping');
		}
		// Tidak ada celah, atau sekadar ganti suasana: turun ke balik tepi bawah layar, atau menutup mata dengan sayap
		const bawah = !this.plat?.bebas && (di ? Math.random() < .14 : Math.random() < .75),
			kata = a.ciluk(bawah ? 'floor' : di?.p.el);
		this.kataKetahuan = kata.ketahuan;
		const ba = (o) => ({ pose: 'kaget', t: 1.3, lonjak: 1, hadap: 0, bit: ['bintang', '#FF8A54', 4], ucap: kata.ba, ...o });
		if (bawah) {
			const l = this.#lantai(),
				bawahnya = t => ({ pose: 'tengger', t, tetap: 1, nongol: 1 });
			return [this.#ke(l, this.pojok ? this.#sudut(l) : this.#tempat(l)), { pose: 'ancang', t: .3, tetap: 1 }, { ...bawahnya(1.9), umpet: 1, ciluk: 1, ucap: kata.sembunyi }, Math.random() < .4 ? [bawahnya(.6), { ...bawahnya(1.1), umpet: 1, ciluk: 1 }] : null, ba({ tetap: 1 }), { ...bawahnya(kata.sesudah ? 3.2 : 1.6), ucap: kata.sesudah }, { pose: 'panjat', t: .8, tetap: 1 }, { pose: pilih(['ketawa', 'girang', 'dab', 'sorak']), t: 1.9, hadap: 0 }];
		}
		if (!di) return [{ pose: 'malu', t: 1.9, hadap: 0, ucap: kata.sembunyi }, ba(), { pose: pilih(['ketawa', 'girang', 'intipJari']), t: kata.sesudah ? 3 : 1.6, hadap: 0, ucap: kata.sesudah }];
		const diam = p => p.jenis === 'samping' ? 'intipSamping' : 'tengger',
			umpet = (t, ucap) => ({ pose: diam(di.p), t, umpet: 1, ciluk: 1, ucap }),
			lain = this.#lapang(['intip', 'samping']),
			ragam = pilih(['biasa', 'dua', 'lama', lain && lain.p.el !== di.p.el ? 'pindah' : 'dua', 'biasa'].filter(r => r !== this.cilukLalu)),
			habis = p => [{ pose: diam(p), t: kata.sesudah ? 3.4 : 1.8, ucap: kata.sesudah }];
		this.cilukLalu = ragam;
		const pergi = [this.#ke(di.p, di.x), { pose: diam(di.p), t: .7 }];
		if (ragam === 'pindah') return [...pergi, umpet(1.6, kata.sembunyi), { muncul: lain }, ba(), habis(lain.p)];
		if (ragam === 'dua') return [...pergi, umpet(1.2, kata.sembunyi), { pose: diam(di.p), t: .55 }, umpet(1), ba(), habis(di.p)];
		if (ragam === 'lama') return [...pergi, umpet(2.4, kata.sembunyi), umpet(2.4, kata.tunggu), ba(), habis(di.p)];
		const naik = di.p.jenis === 'intip' && this.#muat(this.#kotak(di.p.el), di.x);
		return [...pergi, umpet(1.8, kata.sembunyi), ba(), habis(di.p), naik ? [{ pose: 'panjat', t: .9, naik: 1 }, { pose: pilih(['sorak', 'ketawa', 'dab', 'ayunKaki']), t: 2.2, hadap: 0 }] : null];
	}
	/** Kursor atau jari mendekati tempat sembunyinya. */
	#dipergoki(x, y) {
		if (!this.kini?.ciluk || this.mode !== 'darat' || Math.hypot(x - this.x, y - (this.y - this.t * .15)) > Math.max(60, this.t * .6)) return;
		this.kini.ciluk = 0;
		this.lama = 0;
		this.antre = [{ pose: 'kaget', t: 1.4, lonjak: 1, hadap: 0, bit: ['seru', '#FF8A54', 1], ucap: this.kataKetahuan }, { pose: this.plat.jenis === 'samping' ? 'intipSamping' : 'tengger', t: 2.4, nongol: 1, tetap: 1 }];
		this.saatKetemu?.();
	}
	/** Cukup lapang untuk berdiri di atas elemen yang sedang ia intip? */
	#muatDiAtas() {
		const t = this.plat?.el ? this.#muat(this.#kotak(this.plat.el), this.x) : 0;
		return t && Math.abs(t - this.t) < 4 ? t : 0;
	}
	/** Adegan menjadi langkah: cara berpindahnya disesuaikan dengan pijakan. Langkah yang bendanya belum terunduh dilewati, kecuali kalimatnya. */
	#rangkai(a) {
		if (a?.ciluk && this.plat) return this.#ciluk(a);
		const langkah = (a?.langkah || []).map(k => !k.benda || this.e.bendaSiap(k.benda) ? k : k.ucap && { ...k, pose: 'bicara', benda: undefined, hadap: 0 }).filter(Boolean),
			p = this.plat;
		if (!langkah.length || !p) return [{ pose: 'diam', t: 2 }];
		if (a.tuju?.isConnected) {
			if (a.tari?.length) langkah[0] = { ...langkah[0], tari: a.tari };
			// Naik ke bendanya bila muat; kalau tidak, ditunjuk dari tempatnya berdiri
			const foto = !p.bebas && a.cara !== 'intip' && this.#fotoDari(a.tuju);
			if (foto) return [this.#ke(foto.p, foto.x), langkah, { pose: pilih(['lambai', 'hormat', 'girang']), t: 1.6, hadap: 0 }];
			const di = this.pojok || this.hanyaLantai || p.bebas ? null : this.#lapang(a.cara, a.tuju) || this.#lapang(undefined, a.tuju);
			if (di && !['gantung', 'samping'].includes(di.p.jenis)) return [this.#ke(di.p, di.x), di.p.jenis ? [{ pose: 'tengger', t: 1.4 }, this.#muat(this.#kotak(a.tuju), di.x) ? { pose: 'panjat', t: .9, naik: 1 } : null] : null, langkah];
			if (di) return [this.#ke(di.p, di.x), { pose: di.p.jenis === 'samping' ? 'intipSamping' : 'gantung', t: 3 }, { pose: 'kaget', t: .8, hadap: 0 }];
			// Berjalan ke sampingnya dulu supaya jelas mana yang ditunjuk, dan bicara sambil menunjuk
			const kotak = a.tuju.getBoundingClientRect(),
				lebarnya = Math.min(p.b, innerWidth) - Math.max(p.a, 0),
				sisi = this.x > kotak.left + kotak.width / 2 ? kotak.right + this.t * .7 : kotak.left - this.t * .7,
				dekat = !p.bebas && !this.pojok && !p.jenis && lebarnya > 260 && Math.abs(sisi - this.x) > this.t * .6;
			return [dekat ? this.#ke(p, this.#masuk(p, sisi)) : null, langkah.map((k, i) => (i ? { ...k, lirik: a.tuju } : { ...k, pose: 'tunjuk', benda: undefined, tuju: a.tuju, lirik: a.tuju }))];
		}
		const lebar = Math.min(p.b, innerWidth) - Math.max(p.a, 0),
			kanan = this.x > (p.a + p.b) / 2,
			gaya = p.bebas || lebar < 200 ? 'stay' : a.gaya;
		const pindah = gaya === 'walk' ? this.#ke(p, this.#tempat(p)) :
			gaya === 'slide' && p.lantai && lebar > 340 ? { jalan: this.#masuk(p, kanan ? acak(20, innerWidth * .4) : acak(innerWidth * .6, innerWidth - 20)), plat: p, luncur: 1 } :
			gaya === 'moonwalk' && lebar > 260 ? { jalan: this.#masuk(p, this.x + (kanan ? -1 : 1) * acak(120, 260)), plat: p, mundur: 1 } : null;
		return [pindah, langkah];
	}
	/** Memainkan satu adegan sekarang juga (tombol Coba di dashboard): ditunggu sampai Enco berdiri, lalu tampil utuh walau di atas isian. */
	async mainkan(a) {
		await this.e.siapkanBenda()?.catch(() => {});
		for (let i = 0; i < 40 && this.mode !== 'darat'; i++) await new Promise(r => setTimeout(r, 150));
		if (this.mode !== 'darat' || !(a?.langkah?.length || a?.ciluk)) return;
		this.bangun();
		// Ciluk ba memilih tempat yang tidak menutupi isi, jadi tidak perlu dijaga
		if (!a.ciluk) this.tampil = this.jam + 2 + a.langkah.reduce((n, k) => n + k.t, 0);
		this.lakukan(this.#rangkai(a));
	}
	/** Tanggapan kecil atas perbuatan pengunjung; tidak menyela ajakan atau keadaan yang sedang ditunggu. */
	tanggapi(langkah) {
		if (this.mode !== 'darat' || !this.plat || this.tamu || this.intip || this.plat.jenis || this.kini?.sampai) return;
		this.bangun();
		this.lakukan(this.#rangkai({ gaya: 'stay', langkah }));
	}
	/** Kejutan kecil saat pengunjung sampai di satu bagian; dilewati bila ia sedang mengobrol, bermain, atau menunggu sesuatu. */
	kejutkan(a) {
		if (this.mode !== 'darat' || !this.plat || this.tamu || this.intip || this.cara === 'diam' || this.tenang.matches || this.plat.jenis === 'bingkai' || this.kini?.sampai || this.jam < (this.diajak || 0) || this.pojok && !this.jalanJalan) return false;
		this.lakukan(this.#rangkai(a));
		return true;
	}
	/** Langkah pilihan mesin main: benda yang belum terunduh diganti berbicara biasa. */
	main(langkah, panggil) {
		if (!this.plat) return;
		this.diajak = this.jam + 3 + langkah.reduce((n, k) => n + (k.t || 0), 0);
		this.lakukan(this.#rangkai({ gaya: 'stay', langkah }), panggil && { panggil });
	}
	/** Judul atau gambar yang sedang terlihat, untuk diperiksa dengan kaca pembesar. */
	#sasaran() {
		const el = [...document.querySelectorAll('main h1,main h2,main h3,main img,h1')].filter(e => {
			const r = e.getBoundingClientRect();
			return r.width > 40 && r.top > 70 && r.bottom < innerHeight - 40 && r.right > 0 && r.left < innerWidth;
		});
		return el.length ? pilih(el) : null;
	}
	#mikir() {
		// Sedang menemani di jendela chat: langkahnya dari chat-life.ts
		if (this.tamu) return this.lakukan(this.tamu() || { pose: 'diam', t: 2 });
		if (this.cara === 'diam' || this.tenang.matches) return this.lakukan({
			pose: 'diam',
			t: 4
		});
		const a = this.#kegiatan().filter(q => q[1] > .02);
		if (!a.length) return this.lakukan({ pose: 'diam', t: 4 });
		const
			jml = a.reduce((n, q) => n + q[1] ** 2, 0);
		let r = Math.random() * jml,
			q = a[0];
		for (q of a) if ((r -= q[1] ** 2) <= 0) break;
		this.ingat[q[0]] = this.jam;
		this.kegiatan = q[0];
		this.bosan = q[0] === 'jalan' || q[0] === 'pindah' ? Math.max(0, this.bosan - .5) : this.bosan;
		this.lakukan(q[2]());
		const lama = (SEMANGAT[this.semangat] || SEMANGAT.normal).lama;
		for (const k of this.antre) if (['diam', 'duduk'].includes(k.pose)) k.t *= lama;
	}

	// ---- Kejadian dari halaman
	kabari(n, el) {
		if (n === 'halaman') {
			this.halaman = el;
			return;
		}
		const T = {
			sandi: () => [{
				pose: 'malu',
				t: 99,
				sampai: 'sandi'
			}],
			isi: () => [{
				pose: 'diam',
				t: 3,
				lirik: el
			}],
			salah: () => [{
				pose: 'kaget',
				t: .5,
				bit: ['seru', '#FF8A54']
			}, {
				pose: 'bingung',
				t: 2.6
			}],
			berhasil: () => [{
				pose: 'ancang',
				t: .14
			}, {
				pose: 'sorak',
				t: 2.2,
				bit: ['bintang', '#FF8A54', 7]
			}, {
				pose: 'hormat',
				t: 1.2
			}],
			keranjang: () => [{
				pose: 'tepuk',
				t: 1.4,
				bit: ['hati', '#FF8A54', 3]
			}],
			memuat: () => [{
				pose: 'pikir',
				t: 99,
				sampai: 'memuat'
			}],
			kosong: () => [{
				pose: 'angkatBahu',
				t: 2.6
			}],
			hapus: () => [{
				pose: 'sedih',
				t: 2.6
			}],
			mencari: () => [{
				pose: 'teropong',
				benda: 'kaca',
				t: 99,
				sampai: 'mencari',
				lirik: el,
				tuju: el
			}],
			menulis: () => [{
				pose: 'ketik',
				benda: 'laptop',
				t: 99,
				sampai: 'menulis'
			}],
			salin: () => [{
				pose: 'tepuk',
				t: 1.4,
				ucap: 'Tersalin!',
				hadap: 0
			}],
			malam: () => [{
				pose: 'menguap',
				t: 2.2,
				ucap: 'Lampunya dimatikan, ya.',
				hadap: 0
			}],
			siang: () => [{
				pose: 'regang',
				t: 1.8,
				ucap: 'Wah, terang!',
				hadap: 0
			}, {
				pose: 'senam',
				t: 2,
				hadap: 0
			}],
			luring: () => [{
				pose: 'pamer',
				tulis: ['Offline', 'Cek internetmu'],
				t: 6,
				hadap: 0
			}],
			daring: () => [{
				pose: 'juara',
				benda: 'piala',
				t: 2.4,
				ucap: 'Internet kembali!',
				hadap: 0
			}],
			kembali: () => [{
				pose: 'kaget',
				t: .5,
				bit: ['seru', '#FF8A54']
			}, {
				pose: 'halo',
				t: 2,
				ucap: 'Kamu kembali!',
				hadap: 0
			}],
			bawah: () => [{
				pose: 'juara',
				benda: 'piala',
				t: 2.8,
				ucap: 'Sampai di bawah juga!',
				hadap: 0,
				bit: ['bintang', '#FF8A54', 4]
			}],
			tunjuk: () => {
				const p = this.plat,
					r = el.getBoundingClientRect(),
					kiri = r.left + r.width / 2 < innerWidth / 2,
					x = kiri ? r.right + this.t * .75 : r.left - this.t * .75;
				const q = p?.bebas ? p : this.#panggung().filter(q => x > q.a && x < q.b && q.y > r.top).sort((a, b) => a.y - b.y)[0] || p;
				return [this.#ke(q, x), {
					pose: 'tunjuk',
					t: 2.6,
					tuju: el
				}];
			}
		};
		if (T[n] && !this.tamu && this.mode !== 'dibawa' && this.plat && !['bingkai', 'dalam'].includes(this.plat.jenis) && this.kini?.sampai !== 'ajakan') {
			this.bangun();
			this.lakukan(T[n]());
		}
	}
	selesai(n) {
		if (this.kini?.sampai === n) this.lama = 0;
	}
	bangun() {
		this.diamPengguna = this.jam;
	}
	#dengar() {
		const g = e => {
			this.kursor = [e.clientX, e.clientY];
			this.kursorT = this.jam;
			this.diamPengguna = this.jam;
			this.#dipergoki(e.clientX, e.clientY);
		};
		const signal = this.putus.signal;
		addEventListener('pointermove', g, {
			passive: true,
			signal
		});
		addEventListener('pointerdown', g, {
			passive: true,
			signal
		});
		addEventListener('scroll', () => {
			this.diamPengguna = this.gulirT = this.jam;
		}, {
			passive: true,
			capture: true,
			signal
		});
		addEventListener('resize', () => {
			this.x = jepit(this.x, 20, innerWidth - 20);
		}, {
			signal
		});
		const p = this.pegang;
		let d = null;
		p.addEventListener('pointerdown', e => {
			p.setPointerCapture(e.pointerId);
			d = {
				x: e.clientX,
				y: e.clientY,
				ox: this.x - e.clientX,
				oy: this.y - e.clientY,
				j: [[e.clientX, e.clientY, performance.now()]]
			};
			this.habisSeret = false;
			// Ditahan tanpa digeser: dielus
			clearTimeout(this.tahanT);
			if (this.saatMain && e.button === 0) this.tahanT = setTimeout(() => {
				if (!d || this.mode !== 'darat') return;
				this.habisSeret = this.ditahan = true;
				this.bangun();
				this.saatMain({ cara: 'tahan', bagian: this.#bagian(e.clientY), beruntun: 1 });
			}, 480);
		});
		p.addEventListener('contextmenu', e => e.preventDefault());
		p.addEventListener('pointermove', e => {
			if (!d) return this.#dielus(e);
			if (this.mode !== 'dibawa' && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 7) {
				clearTimeout(this.tahanT);
				this.ditahan = false;
				this.mode = 'dibawa';
				this.plat = null;
				this.antre = [];
				this.kini = null;
				this.kocok = 0;
				this.e.benda(null);
				this.ucap(pilih(['Eh, eh!', 'Wah, tinggi!', 'Pelan ya!', 'Aku terbang!']));
			}
			if (this.mode === 'dibawa') {
				this.x = e.clientX + d.ox;
				this.y = e.clientY + d.oy;
				// Dikocok bolak-balik membuatnya pusing setelah dilepas
				const arah = Math.sign(e.clientX - d.j.at(-1)[0]);
				if (arah && arah !== d.arah) {
					d.arah = arah;
					this.kocok = (this.kocok || 0) + 1;
					if (this.kocok === 7) this.ucap('Pusiiing!');
				}
				d.j.push([e.clientX, e.clientY, performance.now()]);
				if (d.j.length > 6) d.j.shift();
			}
		});
		const lepas = e => {
			clearTimeout(this.tahanT);
			if (this.ditahan) {
				this.ditahan = false;
				d = null;
				this.saatMain?.({ cara: 'lepas', bagian: 'body', beruntun: 1 });
				return;
			}
			if (!d) return;
			if (this.mode === 'dibawa') {
				const a = d.j[0],
					b = d.j.at(-1),
					t = Math.max(.02, (b[2] - a[2]) / 1000),
					vx = (b[0] - a[0]) / t,
					vy = (b[1] - a[1]) / t;
				this.habisSeret = true;
				this.payung = 0;
				if (performance.now() - b[2] < 80 && Math.hypot(vx, vy) > 1100) {
					// Dilempar: melayang lalu turun sendiri, dan bebas berjalan lagi
					this.vx = jepit(vx, -1400, 1400);
					this.vy = jepit(vy, -1400, 900);
					this.mode = 'jatuh';
					this.jt = this.jam;
					this.saatPindah?.(null);
				} else this.#letakkan();
			}
			d = null;
		};
		p.addEventListener('pointerleave', () => { if (this.gosok) this.gosok.n = 0; });
		p.addEventListener('pointerup', lepas);
		p.addEventListener('pointercancel', lepas);
		p.addEventListener('click', e => {
			if (this.habisSeret || this.mode === 'dibawa' || this.mode === 'jatuh') return;
			this.bangun();
			if (this.saatMain) {
				this.sentuh = this.jam - (this.sentuhT ?? -9) < 1.3 ? this.sentuh + 1 : 1;
				this.sentuhT = this.jam;
				this.bit('hati', '#FF8A54', 1, { y: this.t * .8, ms: 700 });
				return void this.saatMain({ cara: 'ketuk', bagian: e.detail ? this.#bagian(e.clientY) : 'body', beruntun: this.sentuh });
			}
			if (this.saatKlik?.()) {
				if (this.mode === 'darat') this.lakukan([{ pose: 'halo', t: 1.8, hadap: 0 }]);
				return;
			}
			if (this.mode !== 'darat') return;
			if (this.plat?.jenis && this.plat.jenis !== 'dalam') return this.lakukan({ pose: this.plat.jenis === 'gantung' ? 'gantungLambai' : 'kaget', t: 2, hadap: 0 });
			if (this.gelembung.querySelector('.eh-ajak:not(.eh-kabar)') && this.gelembung.classList.contains('ada')) return this.ucap('');
			this.sentuh = this.jam - (this.sentuhT ?? -9) < 4 ? this.sentuh + 1 : 1;
			this.sentuhT = this.jam;
			this.saatSentuh?.(this.sentuh);
			const n = this.sentuh;
			this.lakukan(n === 1 ? [{
				pose: 'halo',
				t: 1.8,
				ucap: pilih(this.kata.greetings?.length ? this.kata.greetings : ['Halo!']),
				hadap: 0
			}] : n === 2 ? [{
				pose: 'joget',
				t: 3,
				bit: ['nada', '#48BEF4', 3],
				hadap: 0
			}] : n === 3 ? [{
				pose: 'malu',
				t: 2,
				ucap: 'Hehe, sudah dong.',
				hadap: 0,
				bit: ['hati', '#FF8A54', 3]
			}] : n === 4 ? [{
				pose: 'ketawa',
				t: 2.4,
				ucap: 'Geli, geli!',
				hadap: 0
			}] : n === 5 ? [{
				pose: 'berputar',
				t: 1
			}, {
				pose: 'peluk',
				t: 2.4,
				ucap: 'Makasih sudah main!',
				hadap: 0,
				bit: ['hati', '#FF8A54', 5]
			}] : [{
				pose: 'kacak',
				t: 2,
				ucap: 'Aku lagi kerja, lho.',
				hadap: 0
			}]);
		});
	}

	/** Bagian badan yang disentuh. */
	#bagian(y) {
		const h = (this.y - y) / this.t;
		return this.plat?.jenis ? 'body' : h > .52 ? 'head' : h < .2 ? 'feet' : 'body';
	}
	/** Kursor digosok bolak-balik di badannya tanpa menekan: juga dielus. */
	#dielus(e) {
		if (!this.saatMain || e.pointerType !== 'mouse' || this.mode !== 'darat') return;
		const g = this.gosok ||= { x: e.clientX, arah: 0, n: 0, t: 0, akhir: -30 },
			beda = e.clientX - g.x;
		if (this.jam - g.t > .7) g.n = 0;
		if (Math.abs(beda) < 5) return;
		g.x = e.clientX;
		g.t = this.jam;
		if (Math.sign(beda) !== g.arah) {
			g.arah = Math.sign(beda);
			if (++g.n >= 6 && this.jam - g.akhir > 9 && this.kini?.sampai !== 'ajakan') {
				g.n = 0;
				g.akhir = this.jam;
				this.saatMain({ cara: 'gosok', bagian: this.#bagian(e.clientY), beruntun: 1 });
			}
		}
	}

	/** Dilepas pelan: di lantai atau di atas kartu ia berdiri di sana, selain itu menetap di titik itu di atas awan. */
	#letakkan() {
		if (!this.pojok) this.tempat.jelajah((this.atas || 0) + 8);
		const lantai = this.#lantai(),
			pusing = this.kocok > 6,
			kartu = this.hanyaLantai ? null : this.#panggung().filter(p => p.el && Math.abs(this.#pada(p, this.x).y - this.y) < 24 && this.x > p.a && this.x < p.b).sort((a, b) => Math.abs(a.y - this.y) - Math.abs(b.y - this.y)).find(p => terbuka(p.el, this.x, p.y + 4) && (p.pas = this.#muat(p, this.x)));
		this.kocok = 0;
		if (!this.pojok && (kartu || this.y > lantai.y - this.t * .3)) {
			this.saatPindah?.(null);
			this.#mendarat(kartu || lantai);
		} else {
			const di = { x: jepit(this.x / innerWidth), y: jepit(this.y / innerHeight) };
			this.taruhDi(di);
			this.saatPindah?.(di);
		}
		this.lakukan({ pose: 'mendarat', t: .26 }, pusing ? { pose: 'pusing', t: 3 } : this.plat.bebas ? {
			pose: 'hormat',
			t: 1.6,
			hadap: 0,
			ucap: pilih(['Oke, aku di sini.', 'Siap, jaga di sini.', 'Pemandangannya bagus.'])
		} : { pose: 'diam', t: .7 });
	}

	// ---- Satu putaran: jalankan langkah, fisika, lalu gambar
	#putar(now) {
		if (this.putus.signal.aborted) return;
		this.bingkai = requestAnimationFrame(this.putaran);
		if (document.hidden || this.beku || this.cara === 'sembunyi') {
			this.lalu = now;
			return;
		}
		let dt = (now - this.lalu) / 1000;
		const santai = this.mode === 'darat' && !this.kini?.jalan && this.kini?.pose !== 'joget' && this.kini?.pose !== 'sorak' && !(this.ayun > .3);
		const laju = this.jam - (this.gulirT ?? -9) < .3 ? 0 : this.kini?.tidur ? 1 / 16 : 1 / 32;
		if (santai && dt < laju) return;
		this.lalu = now;
		dt = Math.min(dt, .05);
		this.langkah(dt);
		this.e.gambar();
	}
	langkah(dt) {
		this.dt = dt;
		this.jam += dt;
		const e = this.e;
		this.bosan = jepit(this.bosan + dt * .03);
		this.tenaga = jepit(this.tenaga + dt * (this.kini?.tidur ? .05 : this.kini?.pose === 'duduk' ? .012 : -.006));
		let hadap = null;
		if (this.mode === 'darat') {
			const p = this.#segar(this.plat);
			// Elemennya bergeser (foto melayang, geser otomatis): ia ikut terbawa, tidak tertinggal di udara
			if (p?.el) {
				const geser = this.naikEl === p.el ? p.tengah - this.naikX : 0,
					turun = this.naikEl === p.el ? p.y - this.naikY : 0;
				if (geser && Math.abs(geser) < 90) {
					this.x += geser;
					if (this.kini && 'jalan' in this.kini && this.kini.plat?.el === p.el) this.kini.jalan += geser;
					this.#pada(p, this.x);
				}
				this.ayun = campur(this.ayun || 0, this.jam - (this.gulirT ?? -9) < .4 ? 0 : Math.hypot(geser, turun) / Math.max(dt, .008), 1 - Math.exp(-dt * 3));
				this.naikEl = p.el;
				this.naikX = p.tengah;
				this.naikY = p.y;
			} else {
				this.naikEl = null;
				this.ayun = 0;
			}
			if (!p || p.jenis === 'bingkai' || p.jenis === 'samping' || p.jenis === 'dalam') {
				if (!p || p.hilang) this.#pulang();
				else {
					this.x = p.jenis === 'dalam' ? jepit(this.x, p.a, p.b) : p.tengah;
					this.y = p.y;
				}
			} else if (p.el && ((p.jenis === 'gantung' ? p.y < 0 || p.y > innerHeight - this.t * .5 : p.y < this.t * .7 || p.y > innerHeight + 12) || this.x < p.a - 6 || this.x > p.b + 6)) this.#pulang();
			else {
				this.y = p.y;
				if (!p.el) this.x = jepit(this.x, p.bebas ? p.a : 12, p.bebas ? p.b : innerWidth - 12);
			}
		}
		if (this.mode === 'darat') {
			if (!this.kini || this.lama <= 0 && !('jalan' in this.kini)) {
				this.kini = this.antre.shift();
				if (!this.kini) {
					this.#mikir();
					this.kini = this.antre.shift();
				}
				if (this.kini.panggil) {
					const { panggil } = this.kini;
					this.kini = { pose: 'diam', t: .2 };
					this.lama = .2;
					panggil();
					// Yang dipanggil biasanya langsung menyusun langkah baru
					if (!this.kini) this.kini = this.antre.shift() ?? { pose: 'diam', t: .2 };
				}
				const k = this.kini;
				this.lama = k.t || 0;
				const jenis = this.plat?.jenis;
				// Kejadian halaman tetap ditanggapi, dengan pose yang cocok untuk tempatnya
				if (k.pose) e.pose(jenis === 'samping' && !MENYAMPING.includes(k.pose) ? 'intipSamping' : jenis === 'gantung' && !BERGANTUNG.includes(k.pose) ? k.hadap === 0 ? 'gantungLambai' : 'gantung' : jenis === 'intip' && !MENGINTIP.includes(k.pose) ? 'tengger' : k.pose, 1);
				if (k.naik && jenis === 'intip') this.plat.jenis = undefined;
				if (k.turun && this.plat?.el && !jenis) this.plat.jenis = 'intip';
				if (k.tulis && !jenis) e.tulis(k.tulis);else e.benda(jenis && jenis !== 'bingkai' && jenis !== 'dalam' ? null : k.benda || (k.bawa ? 'kardus' : k.luncur ? 'luncur' : null));
				if (k.ucap && !(this.intip && k.pose === 'bicara')) this.ucap(k.ucap, k.tombol ? k.t * 1000 : 0);
				if (k.ucap && k.tombol && !this.intip) this.#tombol(...k.tombol);
				if (k.sorot?.isConnected) this.#sorot(k.sorot);
				if (k.tari) k.tari.forEach((el, i) => [0, 1, 2].forEach(n => setTimeout(() => this.#pentalkan(el, -2.4), 300 + i * 110 + n * 900)));
				if (k.getar) for (const i of [0, 1, 2]) setTimeout(() => this.#pentalkan(k.getar, .5), i * 300);
				this.kilatT = k.kilat ? 1.5 : 0;
				if (k.bit) this.bit(k.bit[0], k.bit[1], k.bit[2] || 2);
				this.bitT = 0;
				if (k.pose === 'mendarat') {
					e.hentak(.9);
				}
			}
			const k = this.kini;
			this.lama -= dt;
			if (this.kilatT && (this.kilatT -= dt) <= 0) {
				this.kilatT = 0;
				this.bit('bintang', '#f1f6fa', 1, { s: 2, dy: -6, dx: 4, ms: 420, k: this.t * .4, y: this.t * .52 });
			}
			if (k.bitUlang && (this.bitT += dt) > k.bitUlang[2]) {
				this.bitT = 0;
				this.bit(k.bitUlang[0], k.bitUlang[1], 1, { x: -this.t * .1, s: 4, dy: -26, dx: 8, y: this.t * .58, ms: 1500 });
			}
			if ('jalan' in k) {
				const d = k.jalan - this.x,
					jauh = Math.abs(d);
				if (jauh < 3) {
					e.jalanMau = 0;
					this.lj = 0;
					this.kini = null;
					if (e.nama !== 'diam' && !this.antre.length) e.pose('diam');
				} else {
					if (k.mundur && (this.bitT += dt) > .6) {
						this.bitT = 0;
						this.bit('nada', '#48BEF4', 1);
					}
					const gaya = k.bawa ? 'angkut' : k.luncur ? 'luncur' : 'diam';
					if (e.nama !== gaya) e.pose(gaya);
					const lari = !k.bawa && !k.luncur && !k.mundur && (k.cepat || jauh > this.t * 4) ? 1 : 0;
					const mau = Math.min(this.t * (k.luncur ? 2.6 : lari ? 1.75 : k.bawa || k.mundur ? .75 : .95), 30 + jauh * 3);
					this.lj = campur(this.lj || 0, mau, 1 - Math.exp(-dt * 7));
					this.x += Math.sign(d) * Math.min(jauh, this.lj * dt);
					e.lari = campur(e.lari, lari, 1 - Math.exp(-dt * 6));
					e.jalanMau = k.luncur ? 0 : 1;
					e.fase += this.lj * dt / (e.pxPerSatuan * .8 * (1 + e.lari * .9));
					// Di papan luncur badannya menyamping, wajahnya melihat ke arah tujuan
					hadap = Math.sign(d) * (k.luncur ? .34 : k.mundur ? -1.12 : 1.12);
					this.tatap = k.luncur ? Math.sign(d) : 0;
				}
			} else e.jalanMau = 0;
			if (k.loncat) this.#loncat(k.loncat);
			if (k.muncul) {
				// Sudah tersembunyi penuh, jadi perpindahannya tidak terlihat
				const { p, x } = k.muncul;
				this.kini = null;
				if (this.#segar(p, x) && !p.hilang) {
					if (Math.abs(this.#ukuran(p) - this.t) > 1) this.besar(this.#ukuran(p));
					this.plat = p;
					this.x = x;
					this.y = p.y;
					this.sembul = 1.05;
				}
			}
			if (e.nama === 'pusing' && (this.bitT += dt) > .5) {
				this.bitT = 0;
				this.bit('bintang', '#FF8A54', 1, { s: this.t * .35, dy: -8, y: this.t * 1.02 });
			}
			if (k.tidur && (this.bitT += dt) > 1.6) {
				this.bitT = 0;
				this.bit('zzz', '#48BEF4', 1, {
					x: this.t * .25,
					s: 4,
					dy: -46,
					dx: 20,
					ms: 2200
				});
			}
			if (k.pose === 'joget' && (this.bitT += dt) > .8) {
				this.bitT = 0;
				this.bit('nada', Math.random() < .5 ? '#48BEF4' : '#FF8A54', 1, {
					s: this.t * .5
				});
			}
			if (k.tidur && this.jam - this.diamPengguna < .1 && this.kursor && Math.hypot(this.kursor[0] - this.x, this.kursor[1] - this.y + this.t / 2) < this.t * 1.2) {
				this.lakukan({
					pose: 'kaget',
					t: .5,
					bit: ['seru', '#FF8A54']
				}, {
					pose: 'regang',
					t: 1.4
				}, {
					pose: 'lambai',
					t: 1.4
				});
			}
			if (k.hadap !== undefined && hadap === null) hadap = k.hadap;
			if (k.tuju) {
				const r = k.tuju.getBoundingClientRect();
				const m = r.left + r.width / 2 > this.x ? 1 : -1;
				hadap = m > 0 ? .9 : -.25;
			}
		} else if (this.mode === 'udara2') {
			const u = this.u;
			u.t += dt / u.T;
			const p = this.#segar(u.p, u.x);
			if (p?.el) {
				// Sasarannya bergerak selagi ia terbang
				const geser = p.tengah - (u.tengah ?? p.tengah);
				u.tengah = p.tengah;
				if (Math.abs(geser) < 90) u.x += geser;
			}
			if (!p) {
				this.mode = 'jatuh';
				this.vx = this.vy = 0;
				this.jt = this.jam;
			} else {
				const q = jepit(u.t),
					h = u.terbang ? halus(q) : q;
				const lx = this.x;
				this.x = campur(u.x0, u.x, h);
				this.y = campur(u.y0, p.y + (p.jenis === 'gantung' ? this.#ukuran(p) : p.jenis === 'samping' ? this.#ukuran(p) * .3 : 0), h) - u.puncak * 4 * q * (1 - q);
				this.skala = campur(1, u.s, h);
				hadap = Math.abs(u.x - u.x0) < 20 ? 0 : Math.sign(u.x - u.x0) * .85;
				e.goyang = campur(e.goyang, jepit((lx - this.x) / dt / 1800, -.22, .22), .12);
				if (u.terbang && q > .78 && e.nama !== 'terbangBalon') e.pose('turun');
				if (q >= 1) this.#mendarat(p);
			}
			e.jalanMau = 0;
		} else if (this.mode === 'jatuh' || this.mode === 'udara') {
			const ya = this.y;
			// Jatuh dari tempat tinggi: payungnya terbuka dan turunnya pelan
			if (!this.payung && this.vy > 260 && innerHeight - this.y > this.t * 1.8) {
				this.payung = 1;
				e.pose('payung', 1);
				e.benda('payung');
			}
			this.vy = this.payung ? campur(this.vy, 210, 1 - Math.exp(-7 * dt)) : Math.min(this.vy + 2300 * dt, this.jam - (this.jt || 0) > .28 ? 640 : 1600);
			this.vx *= Math.exp(-1.6 * dt);
			this.x += this.vx * dt;
			this.y += this.vy * dt;
			if (this.x < 20 || this.x > innerWidth - 20) {
				this.vx *= -.55;
				this.x = jepit(this.x, 20, innerWidth - 20);
			}
			if (!this.payung) e.pose(this.vy > 0 ? 'turun' : 'kaget');
			e.jalanMau = 0;
			this.skala = campur(this.skala, this.tBiasa / this.t, 1 - Math.exp(-6 * dt));
			for (const p of this.#panggung().sort((a, b) => a.y - b.y)) if (this.vy > 0 && this.y >= (p.garis && this.x > p.a && this.x < p.b ? this.#pada(p, this.x) : p).y && (p.lantai || ya <= p.y + 2 && this.x > p.a - 4 && this.x < p.b + 4 && terbuka(p.el, this.x, p.y + 4) && (p.pas = this.#muat(p, this.x)))) {
				this.payung = 0;
				this.#mendarat(p);
				const pusing = this.kocok > 6;
				this.kocok = 0;
				this.lakukan({
					pose: 'mendarat',
					t: .26
				}, pusing ? {
					pose: 'pusing',
					t: 3
				} : {
					pose: 'diam',
					t: .7
				});
				break;
			}
		} else if (this.mode === 'dibawa') {
			e.pose('dibawa');
			e.jalanMau = 0;
			const vx = (this.x - (this.bx ?? this.x)) / dt;
			this.bx = this.x;
			e.goyang = campur(e.goyang, jepit(-vx / 1500, -.5, .5), .15);
		}
		if (this.mode !== 'dibawa') {
			this.bx = undefined;
			if (this.mode !== 'udara2') e.goyang *= Math.exp(-8 * dt);
		}
		if ((this.cekLintas = (this.cekLintas || 0) - dt) < 0) {
			this.cekLintas = .1;
			this.d.classList.toggle('lintas', this.#melintasTombol());
		}
		// Tidak menghalangi: bila ada tombol di belakangnya, ia tembus pandang, tombolnya tetap bisa ditekan, lalu ia pindah
		if ((this.cek = (this.cek || 0) - dt) < 0) {
			this.cek = .35;
			const tampil = this.jam < (this.tampil || 0),
				diajak = this.jam < (this.diajak || 0);
			this.d.classList.toggle('tampil', tampil);
			this.#jagaTombol();
			const terkurung = this.plat?.jenis === 'bingkai' || this.plat?.jenis === 'dalam';
			const g = !tampil && !diajak && !this.tamu && !terkurung && this.mode === 'darat' && this.plat && !this.plat.bebas && !('jalan' in (this.kini || {})) ? this.#ganggu(this.plat, this.x) : 0;
			this.d.classList.toggle('sopan', g > 0);
			// Dashboard: jalan-jalan hanya selama tidak ada yang memakai
			if (this.pojok) {
				const sepi = this.jam - this.diamPengguna > SEPI;
				if (this.jalanJalan && !sepi && this.mode === 'darat' && !this.plat?.lantai && !terkurung && !this.tamu) {
					const l = this.#lantai();
					this.lakukan(this.#ke(l, this.#sudut(l)));
				}
				this.jalanJalan = sepi;
			}
			// Mengintip di pojok: tetap bisa ditekan seperti tombol chat, kecuali menutupi tombol dashboard
			if (this.batasTombol && this.mode === 'darat' && this.plat?.lantai && !('jalan' in (this.kini || {})) && this.x > this.batasTombol - this.t * .25) this.lakukan(this.#ke(this.#lantai(), this.#sudut(this.#lantai())));
			const jaga = !!this.intip && !!this.plat?.lantai && (this.pojok ? this.#diSudut() && !this.#adaTombol() : !this.#tertutup());
			this.d.classList.toggle('jaga', jaga);
			if (this.pojok && this.mode === 'darat' && this.plat?.lantai && !('jalan' in (this.kini || {})) && this.x < this.#lantai().a) this.lakukan(this.#ke(this.#lantai(), this.#sudut(this.#lantai())));
			const bisa = jaga || !g && !this.intip && (this.plat?.jenis === 'gantung' || this.y > this.t * .55) && this.y <= innerHeight + 4;
			if (bisa !== this.bisa) this.saatBisa?.(this.bisa = bisa);
			this.halang = g ? (this.halang || 0) + .35 : 0;
			let pergi = 0;
			if (this.hanyaLantai && this.plat?.el && !this.jalanJalan && !this.antre.length && !this.tamu && !terkurung) this.halang = 1;
			if (this.halang > .9 && !this.kini?.sampai && !this.kini?.tetap) {
				this.halang = -4;
				const lantai = this.#lantai(),
					sini = this.#carikan(this.plat);
				// Bergeser sedikit, pindah tempat, atau mengintip dari bawah di tempat yang tidak ada tombolnya: jangan berdiri di depan tulisan
				const ke = sini.g < 1 && !this.plat.jenis ? { p: this.plat, x: sini.x } : this.#lapang() || (this.plat.lantai && (this.pojok ? this.#diSudut() : this.intip && !this.#tertutup()) ? null : { p: lantai, x: this.#sudutLega(lantai) });
				if (ke && !(ke.p.lantai && this.plat.lantai && this.intip && Math.abs(ke.x - this.x) < 8)) {
					pergi = 1;
					this.lakukan(this.#ke(ke.p, ke.x), {
						pose: 'diam',
						t: 1.5
					});
				}
			}
			const jln = 'jalan' in (this.kini || {});
			if (this.mode !== 'darat' || !this.plat?.lantai || !g && !jln) this.intip = 0;else if (g && this.halang < 0 && !pergi) {
				if (!this.intip) this.ucap('');
				this.intip = 1;
			}
			// Lantainya penuh tombol: turun lebih dalam, tinggal ujung kepalanya
			if (this.intip) this.intip = !this.pojok && this.#tertutup() ? 2 : 1;
		}
		const umpet = this.mode === 'darat' && (this.plat?.jenis === 'intip' || this.plat?.jenis === 'samping' || this.plat?.lantai && (this.kini?.nongol || this.kini?.lonjak)) ? this.kini?.umpet ? 1.02 : this.kini?.lonjak ? .26 : TENGGELAM : 0;
		this.sembul = campur(this.sembul || 0, this.intip === 2 ? .74 : this.intip ? .46 : umpet, 1 - Math.exp(-dt * 9));
		this.d.classList.toggle('intip', this.sembul > .23);
		this.d.classList.toggle('tamu', !!this.tamu);
		const di = this.mode === 'darat' && this.plat?.jenis === 'bingkai' ? this.plat.el : null;
		if (di !== (this.rumah ?? null)) {
			// Logo elemennya memudar selama Enco di dalamnya (mascot.css)
			this.rumah?.removeAttribute('data-enco-inside');
			di?.setAttribute('data-enco-inside', '');
			this.rumah = di;
			this.rumahT = this.jam;
			this.d.classList.toggle('rumah', !!di);
		}
		// Mata dan kepala mengikuti kursor, sentuhan terakhir, atau elemen yang sedang ditunjuk
		const L = this.kini?.lirik || this.kini?.tuju;
		let t = L?.isConnected ? (r => [r.left + r.width / 2, r.top + r.height / 2])(L.getBoundingClientRect()) : this.jam - this.kursorT < 5 ? this.kursor : null;
		if (this.kini?.tidur) t = null;
		if (t) {
			const dx = t[0] - this.x,
				dy = t[1] - (this.y - this.t * .62);
			e.lirikMau = [jepit(dx / 420, -1, 1) - jepit(e.arah, -1, 1) * .55, jepit(-dy / 380, -1, 1)];
			if (hadap === null) hadap = jepit(dx / 900, -.4, .4);
		} else e.lirikMau = [Math.sin(this.jam * .45) * .35, 0];
		if (this.tatap && this.kini?.luncur) e.lirikMau = [this.tatap * .9, 0];
		e.arahMau = hadap ?? 0;
		e.langkah(dt);
		this.#taruh();
	}
	#loncat({
		p,
		x,
		terbang
	}) {
		// Dari posisi terbalik ia melepaskan kaki dan berputar tegak dulu
		const y0 = this.y + (this.plat?.jenis === 'gantung' ? this.t : this.plat?.jenis === 'samping' ? this.t * .3 : 0);
		p = this.#segar(p, x);
		if (p?.jenis === 'bingkai') x = p.tengah;
		if (!p || p.hilang) {
			this.kini = null;
			return;
		}
		const j = Math.hypot(x - this.x, p.y - y0);
		this.u = {
			p,
			x,
			x0: this.x,
			y0,
			t: 0,
			terbang,
			tengah: p.tengah,
			T: terbang ? jepit(j / 520, .7, 1.7) : jepit(.34 + j / 900, .4, .7),
			puncak: terbang ? 26 + j * .07 : Math.max(26, (y0 - p.y) * .3 + 30)
		};
		this.mode = 'udara2';
		this.plat = null;
		this.kini = null;
		this.e.hentak(-.7);
		// Naik jauh sesekali memakai balon
		const balon = terbang && y0 - p.y > this.t * 1.6 && Math.random() < .4;
		this.e.pose(balon ? 'terbangBalon' : terbang ? 'terbang' : 'lompat');
		this.e.benda(balon ? 'balon' : null);
		if (balon) this.u.T *= 1.5;
		this.bit('debu', '#ADBED3', 3, {
			y: 4,
			dy: -10,
			dx: 26,
			ms: 420,
			jeda: 0
		});
		this.u.s = this.#ukuran(p) / this.t;
	}
	/** Garis tepi yang menyala sebentar pada benda yang sedang ia tunjuk. Tidak menggeser tata letak. */
	#sorot(el) {
		el.animate?.([{ outline: '3px solid rgba(72,190,244,0)', outlineOffset: '10px' }, { outline: '3px solid rgba(72,190,244,.95)', outlineOffset: '3px', offset: .18 }, { outline: '3px solid rgba(72,190,244,.95)', outlineOffset: '3px', offset: .75 }, { outline: '3px solid rgba(72,190,244,0)', outlineOffset: '3px' }], { duration: 2400, easing: 'ease-out' });
	}
	#tombol(label, tujuan) {
		const b = document.createElement('button');
		b.type = 'button';
		b.className = 'eh-ajak eh-kabar';
		b.textContent = label;
		b.onclick = () => {
			this.ucap('');
			if (typeof tujuan === 'string') this.buka?.(tujuan);else tujuan.click();
		};
		this.gelembung.append(b);
	}
	/** Tepi kiri tombol chat yang selalu tampil: Enco menetap di sebelahnya, tidak di atasnya. */
	#jagaTombol() {
		const r = this.hormatiTombol ? document.querySelector('.ai-chat-btn')?.getBoundingClientRect() : null;
		this.batasTombol = r?.width && r.left > innerWidth / 2 && r.bottom > innerHeight - this.tBiasa * 1.4 - 74 ? r.left - 6 : null;
	}
	#mendarat(p) {
		if (p.el && !p.pas && !p.t) p.pas = this.#muat(p, this.x) || undefined;
		this.masukT = this.jam;
		const t = this.#ukuran(p);
		if (Math.abs(t - this.t) > 1) this.besar(t);
		if (p.jenis === 'gantung' || p.jenis === 'samping') this.gelembung.classList.remove('ada');
		this.skala = 1;
		this.plat = p;
		this.mode = 'darat';
		this.y = p.y;
		this.vx = this.vy = 0;
		this.lj = 0;
		this.kini = null;
		if (this.sesudah) {
			const kerja = this.sesudah;
			this.sesudah = null;
			this.antre = [{ pose: 'mendarat', t: .12 }, { panggil: kerja }];
		}
		if (this.sapaNanti) {
			const mulai = this.sapaNanti;
			this.sapaNanti = null;
			this.antre = [{ pose: 'mendarat', t: .24 }, { panggil: () => this.sapa(mulai) }];
		}
		this.e.goyang = 0;
		this.e.benda(null);
		this.#pentalkan(p.el);
		this.bit('debu', '#ADBED3', 4, {
			y: 4,
			dy: -10,
			dx: 34,
			ms: 460,
			jeda: 0
		});
	}
	/** Memotong gambarnya saja; balon katanya tetap utuh. */
	#gunting(bentuk) {
		if (bentuk === (this._g || '')) return;
		this._g = bentuk;
		this.kanvas.style.clipPath = bentuk;
	}
	/** Badannya dimiringkan di balik sisi elemen, lalu dipotong tepat di garis sisinya. */
	#taruhSamping() {
		const { tepi, sisi } = this.plat,
			sudut = MIRING_SAMPING * sisi,
			si = Math.sin(sudut),
			co = Math.cos(sudut),
			dalam = (this.sembul || 0) * this.t,
			// Kakinya di balik elemen; kepalanya condong keluar
			fx = tepi - si * dalam,
			fy = this.y + co * dalam;
		this.balik = 0;
		this.d.style.transform = `translate3d(${(fx - this.W / 2).toFixed(1)}px,${(fy - this.H + this.dasar).toFixed(1)}px,0) rotate(${(sudut * 180 / Math.PI).toFixed(2)}deg)`;
		const lokal = (x, y) => {
			const dx = x - fx,
				dy = y - fy;
			return `${(this.W / 2 + dx * co + dy * si).toFixed(1)}px ${(this.H - this.dasar - dx * si + dy * co).toFixed(1)}px`;
		};
		const jauh = tepi + sisi * 600;
		this.#gunting(`polygon(${lokal(tepi, this.y - 600)}, ${lokal(jauh, this.y - 600)}, ${lokal(jauh, this.y + 600)}, ${lokal(tepi, this.y + 600)})`);
		if (this._p) {
			this._p = 0;
			this.d.style.clipPath = '';
		}
		if (this._w !== 0) {
			this._w = 0;
			this.bayang.style.width = '0px';
		}
		this.awan.classList.remove('ada');
	}
	#taruh() {
		const jenis = this.mode === 'darat' ? this.plat?.jenis : null;
		if (jenis === 'samping') return this.#taruhSamping();
		const turun = jenis === 'bingkai' ? 0 : (this.sembul || 0) * this.t,
			balik = this.mode === 'darat' && this.plat?.jenis === 'gantung';
		// Berputar di tempat di sekitar perutnya sampai kakinya menggenggam tepi bawah elemen
		this.balik = balik ? jepit((this.balik || 0) + (this.kini?.lepas ? -1 : 1) * (this.dt || 0) * 3.2) : 0;
		this.condong = campur(this.condong || 0, this.mode === 'darat' && this.plat?.garis ? (this.plat.sudut || 0) * 180 / Math.PI : 0, 1 - Math.exp(-(this.dt || .02) * 14));
		const sudut = balik ? halus(this.balik) * (180 + Math.sin(this.jam * 1.9) * 4 + this.condong) : 0,
			rad = sudut * Math.PI / 180,
			gx = balik ? -Math.sin(rad) * this.t / 2 * (1 - halus(this.balik)) : 0,
			gy = balik ? this.t / 2 * (1 + Math.cos(rad)) : 0;
		this.d.style.transform = `translate3d(${(this.x - this.W / 2 + gx).toFixed(1)}px,${(this.y - this.H + this.dasar + turun + gy).toFixed(1)}px,0) scale(${this.skala.toFixed(3)})${balik ? ` rotate(${sudut.toFixed(2)}deg)` : Math.abs(this.condong) > .2 ? ` rotate(${this.condong.toFixed(2)}deg)` : ''}`;
		// Saat mengintip dari balik bilah menu atau elemen, badannya dipotong tepat di garis tepinya
		// Di dalam tombol: dipotong bulat. Lingkarannya mengecil sebentar setelah mendarat, jadi ia terlihat masuk.
		if (jenis === 'bingkai') {
			const jari = this.plat.jari * (1 + 1.1 * Math.max(0, 1 - (this.jam - (this.masukT || 0)) / .22));
			this.#gunting(`circle(${jari.toFixed(1)}px at ${(this.W / 2).toFixed(1)}px ${(this.H - this.dasar - (this.y - this.plat.cy)).toFixed(1)}px)`);
		} else this.#gunting('');
		const potong = turun > 1 && (this.plat?.lantai ? this.adaBilah : this.mode === 'darat') ? Math.round(this.dasar + turun) : 0;
		if (potong !== this._p) {
			this._p = potong;
			this.d.style.clipPath = potong ? `inset(-400px -400px ${potong}px -400px)` : '';
		}
		this.awan.classList.toggle('ada', this.mode === 'darat' && !!this.plat?.awan);
		const w = this.mode === 'darat' && !this.plat?.awan && !this.plat?.jenis ? this.t * .62 : 0;
		if (w !== this._w) {
			this._w = w;
			this.bayang.style.width = w + 'px';
			this.bayang.style.left = (this.W - w) / 2 + 'px';
		}
		if (this.gelembung.classList.contains('ada')) {
			// Badannya membesar dan mengecil saat berpindah; tulisannya tetap seukuran
			const g = Math.min(innerWidth / 2, this.gelembung.offsetWidth / 2 + 14),
				gs = jepit(this.x, g, innerWidth - g) - this.x;
			this.gelembung.style.setProperty('--ks', 1 / this.skala);
			this.gelembung.style.setProperty('--gs', gs / this.skala + 'px');
			this.gelembung.style.setProperty('--ekor', `calc(50% - ${gs}px)`);
			// Terlalu dekat bilah atas: balonnya pindah ke bawah kaki. Bayangan (transform) tidak dihitung, jadi tidak bolak-balik.
			const butuh = this.gelembung.offsetHeight + 22;
			this.gelembung.classList.toggle('bawah', this.y - this.t - (this.atas || 0) < butuh && innerHeight - this.y > butuh);
		}
	}
}
