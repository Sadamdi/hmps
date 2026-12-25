// Perilaku Enco di atas halaman. Antarmuka bertipe ada di brain.d.ts.
// Otak Enco: memilih sendiri mau apa, lalu bergerak di atas halaman.
// Cara kerjanya: tiap beberapa detik semua kegiatan diberi nilai dari keadaan (tenaga, bosan, penasaran, malam, isi halaman),
// yang baru saja dilakukan dikurangi nilainya, lalu dipilih acak berbobot. Kejadian (disentuh, sandi diketik, pesanan berhasil) menyela.
import { jeda, Enco, muatEnco, jepit, campur, halus } from './model.js';
const PANGGUNG = '[data-enco-stage],.ui-card,.bg-card.border,.rounded-xl.border',
	BUKAN = 'header,nav,[role="dialog"],[role="menu"],.fixed,.eh',
	ISI = 'button,a,input,select,textarea,h1,h2,h3,p,label,[role="tab"]';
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
	bintang: ['...1...', '...1...', '.11111.', '..111..', '.11.11.', '.......', '.......']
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
		this.d.innerHTML = '<div class="eh-bayang"></div><canvas aria-hidden="true"></canvas><button class="eh-pegang" type="button" aria-label="Enco, tekan untuk menyapa atau seret untuk memindahkan"></button><div class="eh-kata"></div>';
		[this.bayang, this.kanvas, this.pegang, this.gelembung] = this.d.children;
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
		this.lama = 0;
		this.tenaga = .85;
		this.bosan = .2;
		this.ingat = {};
		this.kursor = null;
		this.kursorT = -9;
		this.jam = 0;
		this.sentuh = 0;
		this.cara = 'bebas';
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
		return e;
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
		this.bayang.style.top = this.H - this.dasar - 5 + 'px';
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
		const dasar = innerHeight - (this.lantaiNaik || 6);
		return {
			lantai: 1,
			y: this.tanah[0] ? Math.min(dasar, this.tanah[0].getBoundingClientRect().top) : dasar,
			a: 0,
			b: innerWidth
		};
	}
	#kotak(el) {
		const r = el.getBoundingClientRect();
		return {
			el,
			y: r.top,
			a: r.left,
			b: r.right,
			t: +el.dataset.encoHeight || 0,
			sempit: el.dataset.encoNarrow
		};
	}
	#segar(p) {
		if (!p) return null;
		if (p.lantai) return Object.assign(p, this.#lantai());
		if (!p.el.isConnected) return null;
		return Object.assign(p, this.#kotak(p.el));
	}
	/** Daftar kartu dicari paling sering sekali per detik; letaknya tetap diukur setiap dipakai. */
	#daftarPanggung() {
		if (!this.kartu || this.jam - this.kartuT > 1) {
			this.kartuT = this.jam;
			this.kartu = [...document.querySelectorAll(this.pilihPanggung)].filter(e => !e.closest(BUKAN));
		}
		return this.kartu.filter(e => e.isConnected);
	}
	#panggung() {
		const w = this.tBiasa * .5,
			atas = this.tBiasa + (this.atas || 0) + 20;
		return [this.#lantai(), ...this.#daftarPanggung().map(e => this.#kotak(e)).filter(p => (p.sempit || p.b - p.a > w * 1.6) && p.y > atas && p.y < innerHeight - 40 && p.a < innerWidth && p.b > 0)];
	}
	#masuk(p, x) {
		const m = this.t * .3,
			a = Math.max(p.a, 0) + m,
			b = Math.min(p.b, innerWidth) - m;
		return b < a ? (a + b) / 2 : jepit(x, a, b);
	}
	// Sopan: hindari berdiri menutupi tombol, isian, dan tautan
	#ganggu(p, x) {
		const y = p.y - this.t * .35;
		let n = 0;
		for (const dx of [-.2, .2]) for (const dy of [0, -.35]) {
			const el = document.elementsFromPoint(x + dx * this.t, y + dy * this.t).find(q => !this.d.contains(q));
			if (el && el.closest(ISI)) n++;
		}
		return n;
	}
	#tempat(p) {
		let baik = null;
		for (let i = 0; i < 8; i++) {
			const x = this.#masuk(p, i === 6 ? p.a : i === 7 ? p.b : acak(p.a, p.b)),
				g = this.#ganggu(p, x) + Math.random() * .3;
			if (!baik || g < baik.g) baik = {
				x,
				g
			};
		}
		return baik.x;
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
		if (!sini || sini.lantai && p.lantai || sini.el && sini.el === p.el) return [{
			jalan: x,
			plat: p
		}];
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
		this.gelembung.textContent = t || '';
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
	ajak(t, pilihan) {
		this.ucap(t, 8000);
		// Menunggu di tempat supaya tombolnya tidak hilang tertimpa kegiatan berikutnya
		this.lakukan({ pose: 'diam', t: 8, hadap: 0, sampai: 'ajakan' });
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
			pg: this.#panggung(),
			hp: innerWidth < 700
		};
		const lain = k.pg.filter(p => !(p.lantai && this.plat?.lantai) && p.el !== this.plat?.el);
		const topik = (this.kata[this.halaman]?.length ? this.kata[this.halaman] : this.kata.general) || [];
		return [['jalan', .55 + this.bosan * .5, () => [this.#ke(this.plat, this.#tempat(this.plat)), {
			pose: 'diam',
			t: acak(1, 2.4)
		}]], ['pindah', lain.length ? .35 + this.bosan * .9 : 0, () => {
			const p = pilih(lain);
			return [this.#ke(p, this.#tempat(p)), {
				pose: 'diam',
				t: acak(.8, 2)
			}];
		}], ['duduk', this.plat?.lantai ? .16 : .6, () => [{
			pose: 'duduk',
			t: acak(5, 9)
		}]], ['tengok', .4, () => [{
			pose: 'intip',
			t: 1.6
		}, {
			pose: 'diam',
			t: .8
		}]], ['cerita', topik.length ? .34 + (k.idle > 4 ? .2 : 0) : 0, () => {
			const t = pilih(topik);
			return [{
				pose: 'bicara',
				t: 1.4 + t.length * .055,
				ucap: t,
				hadap: 0
			}];
		}], ['joget', this.tenaga * .22 + this.bosan * .2, () => [{
			pose: 'joget',
			t: acak(3, 5),
			bit: ['nada', '#48BEF4']
		}]], ['regang', (1 - this.tenaga) * .4, () => [{
			pose: 'regang',
			t: 2
		}]], ['pikir', .2, () => [{
			pose: 'pikir',
			t: acak(2, 3.4)
		}]], ['ketik', this.halaman === 'dashboard' || this.halaman === 'works' ? .5 : .1, () => [{
			pose: 'ketik',
			t: acak(5, 9),
			benda: 'laptop'
		}]], ['baca', this.halaman === 'news' ? .6 : .08, () => [{
			pose: 'baca',
			t: acak(4, 7),
			benda: 'koran'
		}]], ['potret', this.halaman === 'gallery' ? .6 : .05, () => [{
			pose: 'potret',
			t: 2.4,
			benda: 'kamera',
			hadap: 0
		}, {
			pose: 'sorak',
			t: .9
		}]], ['angkut', this.halaman === 'store' ? .55 : 0, () => {
			const x = this.#tempat(this.plat);
			return [{
				jalan: x,
				plat: this.plat,
				bawa: 1
			}, {
				pose: 'angkut',
				t: 1.2,
				benda: 'kardus',
				hadap: 0
			}];
		}], ['tidur', k.idle > 25 ? 1.2 + k.idle / 60 : (k.malam ? .25 : 0) + (1 - this.tenaga) * .5, () => [{
			pose: 'regang',
			t: 1.4
		}, {
			pose: 'tidur',
			t: acak(12, 22),
			tidur: 1
		}]], ['hampiri', this.kursor && this.jam - this.kursorT < 3 && !k.hp ? .4 : 0, () => {
			const p = this.plat;
			return [this.#ke(p, this.kursor[0] + (this.x < this.kursor[0] ? -1 : 1) * this.t * .8), {
				pose: 'lambai',
				t: 1.4,
				hadap: 0
			}];
		}]].map(([n, v, f]) => [n, v * (1 - .85 * Math.exp(-(this.jam - (this.ingat[n] ?? -99)) / 25)), f]);
	}
	#mikir() {
		if (this.cara === 'diam' || this.tenang.matches) return this.lakukan({
			pose: 'diam',
			t: 4
		});
		const a = this.#kegiatan().filter(q => q[1] > .02),
			jml = a.reduce((n, q) => n + q[1] ** 2, 0);
		let r = Math.random() * jml,
			q = a[0];
		for (q of a) if ((r -= q[1] ** 2) <= 0) break;
		this.ingat[q[0]] = this.jam;
		this.kegiatan = q[0];
		this.bosan = q[0] === 'jalan' || q[0] === 'pindah' ? Math.max(0, this.bosan - .5) : this.bosan;
		this.lakukan(q[2]());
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
			tunjuk: () => {
				const p = this.plat,
					r = el.getBoundingClientRect(),
					kiri = r.left + r.width / 2 < innerWidth / 2,
					x = kiri ? r.right + this.t * .75 : r.left - this.t * .75;
				const q = this.#panggung().filter(q => x > q.a && x < q.b && q.y > r.top).sort((a, b) => a.y - b.y)[0] || p;
				return [this.#ke(q, x), {
					pose: 'tunjuk',
					t: 2.6,
					tuju: el
				}];
			}
		};
		if (T[n] && this.mode !== 'dibawa' && this.plat) {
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
		});
		p.addEventListener('pointermove', e => {
			if (!d) return;
			if (this.mode !== 'dibawa' && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 7) {
				this.mode = 'dibawa';
				this.plat = null;
				this.antre = [];
				this.kini = null;
				this.e.benda(null);
				this.ucap(pilih(['Eh, eh!', 'Wah, tinggi!', 'Pelan ya!']));
			}
			if (this.mode === 'dibawa') {
				this.x = e.clientX + d.ox;
				this.y = e.clientY + d.oy;
				d.j.push([e.clientX, e.clientY, performance.now()]);
				if (d.j.length > 6) d.j.shift();
			}
		});
		const lepas = e => {
			if (!d) return;
			if (this.mode === 'dibawa') {
				const a = d.j[0],
					b = d.j.at(-1),
					t = Math.max(.02, (b[2] - a[2]) / 1000);
				this.vx = jepit((b[0] - a[0]) / t, -1400, 1400);
				this.vy = jepit((b[1] - a[1]) / t, -1400, 900);
				this.mode = 'jatuh';
				this.jt = this.jam;
			}
			d = null;
		};
		p.addEventListener('pointerup', lepas);
		p.addEventListener('pointercancel', lepas);
		p.addEventListener('click', () => {
			if (this.mode !== 'darat') return;
			this.bangun();
			if (this.gelembung.querySelector('.eh-ajak') && this.gelembung.classList.contains('ada')) return this.ucap('');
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
			}] : [{
				pose: 'kacak',
				t: 2,
				ucap: 'Aku lagi kerja, lho.',
				hadap: 0
			}]);
		});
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
		const santai = this.mode === 'darat' && !this.kini?.jalan && this.kini?.pose !== 'joget' && this.kini?.pose !== 'sorak';
		const laju = this.jam - (this.gulirT ?? -9) < .3 ? 0 : this.kini?.tidur ? 1 / 16 : 1 / 32;
		if (santai && dt < laju) return;
		this.lalu = now;
		dt = Math.min(dt, .05);
		this.langkah(dt);
		this.e.gambar();
	}
	langkah(dt) {
		this.jam += dt;
		const e = this.e;
		this.bosan = jepit(this.bosan + dt * .03);
		this.tenaga = jepit(this.tenaga + dt * (this.kini?.tidur ? .05 : this.kini?.pose === 'duduk' ? .012 : -.006));
		let hadap = null;
		if (this.mode === 'darat') {
			const p = this.#segar(this.plat);
			if (!p || p.y < this.t * .7 || p.y > innerHeight + 12 || this.x < p.a - 6 || this.x > p.b + 6) {
				this.plat = null;
				this.mode = 'jatuh';
				this.vx = 0;
				this.vy = -120;
				this.jt = this.jam;
				this.antre = [];
				this.kini = null;
				e.benda(null);
			} else {
				this.y = p.y;
			}
		}
		if (this.mode === 'darat') {
			if (!this.kini || this.lama <= 0 && !('jalan' in this.kini)) {
				this.kini = this.antre.shift();
				if (!this.kini) {
					this.#mikir();
					this.kini = this.antre.shift();
				}
				const k = this.kini;
				this.lama = k.t || 0;
				if (k.pose) e.pose(k.pose, 1);
				e.benda(k.benda || (k.bawa ? 'kardus' : null));
				if (k.ucap && !(this.intip && k.pose === 'bicara')) this.ucap(k.ucap);
				if (k.bit) this.bit(k.bit[0], k.bit[1], k.bit[2] || 2);
				this.bitT = 0;
				if (k.pose === 'mendarat') {
					e.hentak(.9);
				}
			}
			const k = this.kini;
			this.lama -= dt;
			if ('jalan' in k) {
				const d = k.jalan - this.x,
					jauh = Math.abs(d);
				if (jauh < 3) {
					e.jalanMau = 0;
					this.lj = 0;
					this.kini = null;
					if (e.nama !== 'diam' && !this.antre.length) e.pose('diam');
				} else {
					if (e.nama !== (k.bawa ? 'angkut' : 'diam')) e.pose(k.bawa ? 'angkut' : 'diam');
					const lari = !k.bawa && (k.cepat || jauh > this.t * 4) ? 1 : 0;
					const mau = Math.min(this.t * (lari ? 1.75 : k.bawa ? .75 : .95), 30 + jauh * 3);
					this.lj = campur(this.lj || 0, mau, 1 - Math.exp(-dt * 7));
					this.x += Math.sign(d) * Math.min(jauh, this.lj * dt);
					e.lari = campur(e.lari, lari, 1 - Math.exp(-dt * 6));
					e.jalanMau = 1;
					e.fase += this.lj * dt / (e.pxPerSatuan * .8 * (1 + e.lari * .9));
					hadap = Math.sign(d) * 1.12;
				}
			} else e.jalanMau = 0;
			if (k.loncat) this.#loncat(k.loncat);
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
			const p = this.#segar(u.p);
			if (!p) {
				this.mode = 'jatuh';
				this.vx = this.vy = 0;
				this.jt = this.jam;
			} else {
				const q = jepit(u.t),
					h = u.terbang ? halus(q) : q;
				const lx = this.x;
				this.x = campur(u.x0, u.x, h);
				this.y = campur(u.y0, p.y, h) - u.puncak * 4 * q * (1 - q);
				this.skala = campur(1, u.s, h);
				hadap = Math.abs(u.x - u.x0) < 20 ? 0 : Math.sign(u.x - u.x0) * .85;
				e.goyang = campur(e.goyang, jepit((lx - this.x) / dt / 1800, -.22, .22), .12);
				if (u.terbang && q > .78) e.pose('turun');
				if (q >= 1) this.#mendarat(p);
			}
			e.jalanMau = 0;
		} else if (this.mode === 'jatuh' || this.mode === 'udara') {
			const ya = this.y;
			this.vy = Math.min(this.vy + 2300 * dt, this.jam - (this.jt || 0) > .28 ? 640 : 1600);
			this.vx *= Math.exp(-1.6 * dt);
			this.x += this.vx * dt;
			this.y += this.vy * dt;
			if (this.x < 20 || this.x > innerWidth - 20) {
				this.vx *= -.55;
				this.x = jepit(this.x, 20, innerWidth - 20);
			}
			e.pose(this.vy > 0 ? 'turun' : 'kaget');
			e.jalanMau = 0;
			this.skala = campur(this.skala, this.tBiasa / this.t, 1 - Math.exp(-6 * dt));
			for (const p of this.#panggung().sort((a, b) => a.y - b.y)) if (this.vy > 0 && ya <= p.y + 2 && this.y >= p.y && this.x > p.a - 4 && this.x < p.b + 4) {
				this.#mendarat(p);
				this.lakukan({
					pose: 'mendarat',
					t: .26
				}, {
					pose: 'diam',
					t: .7
				});
				break;
			}
			if (this.y > innerHeight + 200) {
				this.y = -20;
				this.vy = 0;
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
		// Tidak menghalangi: bila ada tombol di belakangnya, ia tembus pandang, tombolnya tetap bisa ditekan, lalu ia pindah
		if ((this.cek = (this.cek || 0) - dt) < 0) {
			this.cek = .35;
			const g = this.mode === 'darat' && this.plat && !('jalan' in (this.kini || {})) ? this.#ganggu(this.plat, this.x) : 0;
			this.d.classList.toggle('sopan', g > 0);
			this.halang = g ? (this.halang || 0) + .35 : 0;
			let pergi = 0;
			if (this.halang > .9 && !this.kini?.sampai && !this.kini?.tetap) {
				this.halang = -4;
				const b = this.#panggung().map(p => {
					const x = this.#tempat(p);
					return {
						p,
						x,
						g: this.#ganggu(p, x)
					};
				}).sort((a, c) => a.g - c.g)[0];
				if (b && !b.g) {
					pergi = 1;
					this.lakukan(this.#ke(b.p, b.x), {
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
		}
		this.sembul = campur(this.sembul || 0, this.intip || 0, 1 - Math.exp(-dt * 9));
		this.d.classList.toggle('intip', this.sembul > .5);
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
		e.arahMau = hadap ?? 0;
		e.langkah(dt);
		this.#taruh();
	}
	#loncat({
		p,
		x,
		terbang
	}) {
		const y0 = this.y;
		p = this.#segar(p);
		if (!p) {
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
			T: terbang ? jepit(j / 520, .7, 1.7) : jepit(.34 + j / 900, .4, .7),
			puncak: terbang ? 26 + j * .07 : Math.max(26, (y0 - p.y) * .3 + 30)
		};
		this.mode = 'udara2';
		this.plat = null;
		this.kini = null;
		this.e.hentak(-.7);
		this.e.pose(terbang ? 'terbang' : 'lompat');
		this.bit('debu', '#ADBED3', 3, {
			y: 4,
			dy: -10,
			dx: 26,
			ms: 420,
			jeda: 0
		});
		this.u.s = (p.t || this.tBiasa) / this.t;
	}
	#mendarat(p) {
		const t = p.t || this.tBiasa;
		if (Math.abs(t - this.t) > 1) this.besar(t);
		this.skala = 1;
		this.plat = p;
		this.mode = 'darat';
		this.y = p.y;
		this.vx = this.vy = 0;
		this.lj = 0;
		this.kini = null;
		this.e.goyang = 0;
		this.bit('debu', '#ADBED3', 4, {
			y: 4,
			dy: -10,
			dx: 34,
			ms: 460,
			jeda: 0
		});
	}
	#taruh() {
		this.d.style.transform = `translate3d(${(this.x - this.W / 2).toFixed(1)}px,${(this.y - this.H + this.dasar + (this.sembul || 0) * this.t * .6).toFixed(1)}px,0) scale(${this.skala.toFixed(3)})`;
		const w = this.mode === 'darat' ? this.t * .62 : 0;
		if (w !== this._w) {
			this._w = w;
			this.bayang.style.width = w + 'px';
			this.bayang.style.left = (this.W - w) / 2 + 'px';
		}
		if (this.gelembung.classList.contains('ada')) {
			const g = this.gelembung.offsetWidth / 2 + 10,
				gs = jepit(this.x, g, innerWidth - g) - this.x;
			this.gelembung.style.setProperty('--gs', gs + 'px');
			this.gelembung.style.setProperty('--ekor', `calc(50% - ${gs}px)`);
		}
	}
}
