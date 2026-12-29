// Mencari tempat nangkring di halaman mana pun, dengan dua cara:
// 1. titik-titik acak di layar ditembak, lalu dilihat elemen apa yang ada di sana (kartu, tombol, judul, foto);
// 2. gambar dan elemen yang sedang beranimasi dicari langsung, karena hiasan sering tembus tekanan (pointer-events: none).
// Tidak ada daftar halaman atau komponen, jadi elemen baru langsung bisa dipakai. Yang tidak boleh dipakai diberi data-enco-skip.
const TITIK = 32,
	SIMPAN = 90,
	JANGAN = 'header,nav,[role="dialog"],[role="menu"],[role="listbox"],.fixed,.eh,[data-enco-skip]',
	LARANG = `${JANGAN},[aria-hidden="true"],svg,option,img[alt=""]`,
	JUDUL = /^H[1-4]$/,
	/** Deskripsi dan kutipan: tepinya huruf, bukan kotak. */
	PARAGRAF = /^(P|BLOCKQUOTE|FIGCAPTION|DD)$/,
	BENDA = /^(IMG|VIDEO|IFRAME|CANVAS|BUTTON|INPUT|SELECT|TEXTAREA|TABLE|HR)$/,
	/** Banyaknya kolom garis bentuk gambar tembus pandang. */
	KOLOM = 24,
	/** Lebih miring atau lebih cepat dari ini, ia tidak sempat berpegangan. */
	MIRING = .4,
	NGEBUT = 120;
const warnaAda = w => !!w && w !== 'transparent' && !/^rgba\([^)]*,\s*0(\.0\d*)?\)$/.test(w) && !/\/\s*0(\.0\d*)?\)$/.test(w);
const samaKotak = (a, b) => Math.abs(a.left - b.left) < 4 && Math.abs(a.top - b.top) < 4 && Math.abs(a.width - b.width) < 6 && Math.abs(a.height - b.height) < 6;

export class Tempat {
	constructor() {
		/** Yang pernah terlihat, urut dari yang paling lama. */
		this.kenal = new Set();
		/** Foto lepas dan elemen beranimasi yang terlihat sekarang. */
		this.hiasan = new Set();
		this.sifat = new WeakMap();
		this.putaran = new WeakMap();
		this.jejak = new WeakMap();
		this.garis = new Map();
	}
	/** Apakah elemen ini punya tepi yang kelihatan: latar, garis, bayangan, atau memang sebuah gambar dan tombol. */
	#bertepi(el) {
		const lama = this.sifat.get(el);
		if (lama !== undefined) return lama;
		let v = 0;
		if (JUDUL.test(el.tagName)) v = 2;else if (PARAGRAF.test(el.tagName) && el.textContent.trim().length > 50) v = 3;else {
			const c = getComputedStyle(el);
			if (c.position !== 'fixed' && c.visibility !== 'hidden' && +c.opacity > .3) {
				if (BENDA.test(el.tagName) && el.tagName !== 'CANVAS') v = 1;else if (warnaAda(c.backgroundColor) || c.backgroundImage !== 'none' || c.boxShadow !== 'none' || parseFloat(c.borderTopWidth) > 0 && warnaAda(c.borderTopColor)) v = 1;
			}
		}
		this.sifat.set(el, v);
		return v;
	}
	/** Menembak beberapa titik dan mendata hiasan; dipanggil berulang, jadi tiap panggilan ringan. */
	jelajah(atas) {
		const T = innerHeight - atas;
		// Halaman baru: langsung kenali lebih banyak
		for (let i = this.kenal.size < 6 ? -TITIK : 0; i < TITIK; i++) {
			const el = document.elementFromPoint(Math.random() * innerWidth, atas + Math.random() * T);
			for (let q = el, n = 0; q && q !== document.body && n < 9; q = q.parentElement, n++) {
				if (this.kenal.has(q)) continue;
				if (q.closest(LARANG)) break;
				if (this.#bertepi(q)) this.kenal.add(q);
			}
		}
		for (const el of this.kenal) {
			if (this.kenal.size <= SIMPAN && el.isConnected) continue;
			if (!el.isConnected || this.kenal.size > SIMPAN) this.kenal.delete(el);
		}
		this.#dataHiasan();
	}
	#dataHiasan() {
		const calon = new Set(document.querySelectorAll('[data-enco-perch],img,video'));
		for (const a of document.getAnimations?.() ?? []) {
			const el = a.effect?.target;
			if (el instanceof HTMLElement && !a.effect.pseudoElement && a.playState === 'running') calon.add(el);
		}
		this.hiasan.clear();
		const kini = performance.now();
		for (const el of calon) {
			const r = el.getBoundingClientRect();
			if (r.width < 44 || r.height < 26 || r.bottom < 0 || r.top > innerHeight || r.right < 24 || r.left > innerWidth - 24 || r.width > innerWidth * .8) continue;
			if (el.closest(JANGAN)) continue;
			// Bingkai yang kotaknya sama (sudut membulat, bayangan) dipakai menggantikan gambarnya
			let q = el;
			for (let i = 0, k = el.parentElement; i < 2 && k && k !== document.body; i++, k = k.parentElement) if (samaKotak(k.getBoundingClientRect(), r) && this.#bertepi(k)) q = k;
			if (!this.#bertepi(q) && !q.hasAttribute('data-enco-perch')) continue;
			this.hiasan.add(q);
			const lama = this.jejak.get(q),
				x = r.left + scrollX,
				y = r.top + scrollY;
			this.jejak.set(q, { x, y, t: kini, laju: lama && kini - lama.t < 2500 ? Math.hypot(x - lama.x, y - lama.y) / Math.max(.2, (kini - lama.t) / 1000) : 0 });
			if (this.hiasan.size >= 40) break;
		}
	}
	/** Tepinya huruf: judul atau deskripsi. */
	teks(el) {
		return JUDUL.test(el.tagName) || PARAGRAF.test(el.tagName);
	}
	/** Terlalu cepat bergerak untuk dinaiki. */
	ngebut(el) {
		return (this.jejak.get(el)?.laju ?? 0) > NGEBUT;
	}
	/** Elemen dikenal yang sedang terlihat, beserta kotaknya. */
	*terlihat() {
		for (const el of new Set([...this.hiasan, ...this.kenal])) {
			if (!el.isConnected) continue;
			const r = kotakElemen(el);
			if (r.width < 34 || r.height < 14 || r.bottom < 0 || r.top > innerHeight || r.right < 24 || r.left > innerWidth - 24) continue;
			// Selebar layar: tepinya tidak terbaca sebagai benda
			if (r.width >= innerWidth - 2) continue;
			yield { el, r, hias: this.hiasan.has(el) };
		}
	}
	/** Kemiringan elemen dalam radian, termasuk yang diwarisi dari pembungkusnya. segar: ukur sekarang juga. */
	miring(el, segar) {
		const lama = this.putaran.get(el),
			kini = performance.now();
		if (lama && !segar && kini - lama.t < (lama.s ? 400 : 2500)) return lama.s;
		let s = 0;
		for (let q = el, n = 0; q && q !== document.body && n < 4; q = q.parentElement, n++) {
			const c = getComputedStyle(q);
			if (c.transform !== 'none') {
				const m = c.transform.slice(c.transform.indexOf('(') + 1).split(',').map(parseFloat),
					cermin = m[0] < 0 ? -1 : 1;
				s += Math.atan2(cermin * m[1], cermin * m[0]);
			}
			if (c.rotate && c.rotate !== 'none') s += parseFloat(c.rotate.split(' ').at(-1)) * Math.PI / 180;
		}
		if (Math.abs(s) < .008) s = 0;
		this.putaran.set(el, { s, t: kini });
		return s;
	}
	/** Garis atas dan bawah gambar tembus pandang, sebagai pecahan tinggi per kolom; null bila gambarnya penuh. */
	bentuk(el) {
		if (el.tagName !== 'IMG' || !el.complete || !el.naturalWidth) return null;
		const alamat = el.currentSrc || el.src;
		if (this.garis.has(alamat)) return this.garis.get(alamat);
		let v = null;
		try {
			const k = document.createElement('canvas');
			k.width = KOLOM;
			k.height = 48;
			const g = k.getContext('2d', { willReadFrequently: true });
			g.drawImage(el, 0, 0, KOLOM, 48);
			const d = g.getImageData(0, 0, KOLOM, 48).data,
				atas = [],
				bawah = [];
			for (let x = 0; x < KOLOM; x++) {
				let a = -1,
					b = -1;
				for (let y = 0; y < 48; y++) if (d[(y * KOLOM + x) * 4 + 3] > 110) {
					if (a < 0) a = y;
					b = y + 1;
				}
				atas.push(a < 0 ? null : a / 48);
				bawah.push(b < 0 ? null : b / 48);
			}
			if (atas.some(a => a === null || a > .05)) v = { atas, bawah };
		} catch {
			// Gambar dari situs lain tidak bisa dibaca: dianggap penuh
		}
		if (this.garis.size > 120) this.garis.clear();
		this.garis.set(alamat, v);
		return v;
	}
}
const rentang = typeof document === 'undefined' ? null : document.createRange();
/** Judul diukur dari hurufnya, bukan dari kotaknya yang selebar kolom. */
export function kotakElemen(el) {
	if (!JUDUL.test(el.tagName) && !PARAGRAF.test(el.tagName)) return el.getBoundingClientRect();
	rentang.selectNodeContents(el);
	const r = rentang.getClientRects()[0];
	if (!r) return el.getBoundingClientRect();
	const semua = rentang.getBoundingClientRect(),
		top = r.top + r.height * .2;
	return { top, left: r.left, right: r.right, width: r.width, bottom: semua.bottom, height: semua.bottom - top };
}
/**
 * Letak tepi atas dan bawah sebagai fungsi x, untuk elemen yang miring atau gambarnya tidak kotak.
 * null: tepinya lurus dan datar, atau terlalu miring (`curam`) untuk diinjak.
 */
export function tepian(r, sudut, garis) {
	if (!sudut && !garis) return null;
	if (Math.abs(sudut) > MIRING) return { curam: 1 };
	const c = Math.cos(sudut),
		s = Math.abs(Math.sin(sudut)),
		det = c * c - s * s,
		w = (r.width * c - r.height * s) / det,
		h = (r.height * c - r.width * s) / det;
	if (!(w > 8 && h > 8)) return { curam: 1 };
	const cx = r.left + r.width / 2,
		cy = r.top + r.height / 2,
		tan = Math.tan(sudut);
	const tepi = bawah => {
		const arah = bawah ? 1 : -1,
			x0 = cx - arah * h / 2 * Math.sin(sudut),
			y0 = cy + arah * h / 2 * c,
			kolom = garis?.[bawah ? 'bawah' : 'atas'],
			isi = kolom ? kolom.flatMap((k, i) => k === null ? [] : [i]) : null,
			kiri = isi ? isi[0] / KOLOM : 0,
			kanan = isi ? (isi.at(-1) + 1) / KOLOM : 1;
		return {
			a: x0 + (kiri - .5) * w * c,
			b: x0 + (kanan - .5) * w * c,
			y(x) {
				const u = (x - x0) / (w * c) + .5,
					k = kolom?.[Math.min(KOLOM - 1, Math.max(0, u * KOLOM | 0))];
				return y0 + (x - x0) * tan + (kolom ? ((k ?? (bawah ? 1 : 0)) - (bawah ? 1 : 0)) * h : 0);
			}
		};
	};
	return { atas: tepi(false), bawah: tepi(true) };
}
/** Tidak ada yang terlihat dari elemen ini sendiri: tanpa latar, garis, gambar, dan tulisan. */
function kosong(el) {
	if (BENDA.test(el.tagName) || /^(svg|path|A)$/.test(el.tagName)) return false;
	for (const n of el.childNodes) if (n.nodeType === 3 && n.data.trim()) return false;
	const c = getComputedStyle(el);
	return !warnaAda(c.backgroundColor) && c.backgroundImage === 'none' && !(parseFloat(c.borderTopWidth) > 0 && warnaAda(c.borderTopColor));
}
/** Tepi yang tertutup elemen lain (bilah melayang, jendela) atau terpotong pembungkusnya tidak bisa diduduki. */
export function terbuka(el, x, y) {
	if (y < 0 || y >= innerHeight || x < 0 || x >= innerWidth) return false;
	// Lapisan kosong (pembungkus isi yang tembus pandang) dilewati: di baliknya fotonya tetap kelihatan
	let di = null;
	for (const q of document.elementsFromPoint(x, y)) {
		if (q.closest('.eh')) continue;
		if (el.contains(q) || q.contains(el)) {
			di = q;
			break;
		}
		if (!kosong(q)) return false;
	}
	if (!di) return false;
	if (el.contains(di)) return true;
	// Hiasan yang tembus tekanan: pastikan bagian ini tidak terpotong pembungkusnya
	for (let q = el.parentElement, n = 0; q && q !== document.body && n < 8; q = q.parentElement, n++) {
		if (getComputedStyle(q).overflow === 'visible') continue;
		const r = q.getBoundingClientRect();
		if (x < r.left || x > r.right || y < r.top || y > r.bottom) return false;
	}
	return true;
}
