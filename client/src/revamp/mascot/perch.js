// Mencari tempat nangkring di halaman mana pun: titik-titik acak di layar ditembak, lalu dilihat elemen apa yang ada di sana.
// Tidak ada daftar halaman atau komponen, jadi elemen baru langsung bisa dipakai. Yang tidak boleh dipakai diberi data-enco-skip.
const TITIK = 32,
	SIMPAN = 90,
	LARANG = 'header,nav,[role="dialog"],[role="menu"],[role="listbox"],.fixed,.eh,[data-enco-skip],[aria-hidden="true"],svg,option,img[alt=""]',
	JUDUL = /^H[1-4]$/,
	BENDA = /^(IMG|VIDEO|IFRAME|CANVAS|BUTTON|INPUT|SELECT|TEXTAREA|TABLE|HR)$/;
const warnaAda = w => !!w && w !== 'transparent' && !/^rgba\([^)]*,\s*0(\.0\d*)?\)$/.test(w) && !/\/\s*0(\.0\d*)?\)$/.test(w);

export class Tempat {
	constructor() {
		/** Yang pernah terlihat, urut dari yang paling lama. */
		this.kenal = new Set();
		this.sifat = new WeakMap();
	}
	/** Apakah elemen ini punya tepi yang kelihatan: latar, garis, bayangan, atau memang sebuah gambar dan tombol. */
	#bertepi(el) {
		const lama = this.sifat.get(el);
		if (lama !== undefined) return lama;
		let v = 0;
		if (JUDUL.test(el.tagName)) v = 2;else {
			const c = getComputedStyle(el);
			if (c.position !== 'fixed' && c.visibility !== 'hidden' && +c.opacity > .3) {
				if (BENDA.test(el.tagName) && el.tagName !== 'CANVAS') v = 1;else if (warnaAda(c.backgroundColor) || c.backgroundImage !== 'none' || c.boxShadow !== 'none' || parseFloat(c.borderTopWidth) > 0 && warnaAda(c.borderTopColor)) v = 1;
			}
		}
		this.sifat.set(el, v);
		return v;
	}
	/** Menembak beberapa titik; dipanggil berulang, jadi tiap panggilan ringan. */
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
	}
	/** Elemen dikenal yang sedang terlihat, beserta kotaknya. */
	*terlihat() {
		for (const el of this.kenal) {
			if (!el.isConnected) continue;
			const r = kotakElemen(el);
			if (r.width < 34 || r.height < 14 || r.bottom < 0 || r.top > innerHeight || r.right < 24 || r.left > innerWidth - 24) continue;
			// Selebar layar: tepinya tidak terbaca sebagai benda
			if (r.width >= innerWidth - 2) continue;
			yield { el, r };
		}
	}
}
const rentang = typeof document === 'undefined' ? null : document.createRange();
/** Judul diukur dari hurufnya, bukan dari kotaknya yang selebar kolom. */
export function kotakElemen(el) {
	if (!JUDUL.test(el.tagName)) return el.getBoundingClientRect();
	rentang.selectNodeContents(el);
	const r = rentang.getClientRects()[0];
	if (!r) return el.getBoundingClientRect();
	const semua = rentang.getBoundingClientRect(),
		top = r.top + r.height * .2;
	return { top, left: r.left, right: r.right, width: r.width, bottom: semua.bottom, height: semua.bottom - top };
}
/** Tepi yang tertutup elemen lain (bilah melayang, jendela) tidak bisa diduduki. */
export function terbuka(el, x, y) {
	if (y < 0 || y >= innerHeight || x < 0 || x >= innerWidth) return false;
	const di = document.elementsFromPoint(x, y).find(q => !q.closest('.eh'));
	return !!di && (el.contains(di) || di.contains(el));
}
