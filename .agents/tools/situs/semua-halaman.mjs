/**
 * Enco di SEMUA halaman: publik, toko, akun, Ruang Mahasiswa, dashboard, dan komunitas. Tiap halaman dibiarkan berjalan sendiri, lalu diperiksa
 * Enco muncul utuh di layar, tidak berhenti di atas tulisan atau tombol, tombol chat bebas, balonnya di dalam layar, dan menjawab saat ditekan.
 *   node semua-halaman.mjs pc|hp [bagian] [i/n]     bagian: publik toko mahasiswa dashboard komunitas masuk (kosong = semua)
 * ALAMAT_SAJA=dashboard/prodi,berita mengulang halaman itu saja (tanpa garis miring di depan; beranda = kosong).
 * i/n membagi halamannya supaya bisa dijalankan bertahap: semua-halaman.mjs hp publik 1/2. Alamat halaman isi dibaca dari API, jadi ikut data yang ada.
 */
import { A, buka, cek, hal, S, tutup } from './dasar.mjs';

const hp = process.argv[2] === 'hp';
const alat = hp ? 'hp' : 'pc';
const [ke, dari] = (process.argv[4] ?? '1/1').split('/').map(Number);
const ambil = async (u) => fetch(A + u).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const satu = (x) => (Array.isArray(x) ? x[0] : (x?.data?.[0] ?? x?.items?.[0] ?? null));
const slug = process.env.KOMUNITAS || 'ujikom';
const [berita, galeri, karya, tahun, toko, produk] = await Promise.all(['/api/berita?limit=1', '/api/library', '/api/karya/public/projects?limit=1', '/api/event-years', '/api/store/public/settings', '/api/store/public/products?limit=1'].map(ambil));
const T = `/${String(toko?.navbarPath || 'toko').replace(/^\//, '')}`;
let tahunnya, acara;
for (tahunnya of (Array.isArray(tahun) ? tahun : (tahun?.data ?? [])).map((x) => x.year).sort((p, q) => q - p)) if ((acara = satu((await ambil(`/api/events/by-year/${tahunnya}?parentOnly=true`))?.events))) break;
const isi = (d, f) => (d ? [f(d)] : []);
const DAFTAR = {
	publik: ['/', '/berita', ...isi(satu(berita), (d) => `/berita/${d.slug}`), '/events', '/events/all', ...(tahunnya ? [`/events/${tahunnya}`] : []), ...isi(acara, (d) => `/events/${tahunnya}/${d._id}`), '/library', ...isi(satu(galeri), (d) => `/library/${d._id}`), '/profil', '/kelembagaan', '/communities', '/youtube', '/instagram', '/prodi', '/prodi?tab=beasiswa', '/prodi?tab=pengumuman', '/prodi/kuliah-teknik-informatika-uin-malang', '/tidak-ada-halaman-ini/x'],
	toko: [T, ...isi(satu(produk), (d) => `${T}/${d.slug}`), `${T}/cart`, `${T}/masuk`, ['pembeli', `${T}/orders`], ['pembeli', `${T}/akun`]],
	masuk: ['/login', '/daftar', '/register', '/forgot-password', '/verifikasi', '/kebijakan-privasi', '/ketentuan-layanan', '/error', '/ruang-mahasiswa/masuk'],
	mahasiswa: ['/ruang-mahasiswa', '/ruang-mahasiswa/karya', ...isi(satu(karya), (d) => `/ruang-mahasiswa/karya/${d.slug}`), ['mahasiswa', '/ruang-mahasiswa/dashboard'], ['mahasiswa', '/ruang-mahasiswa/dashboard/karya/baru']],
	dashboard: ['', '/berita', '/library', '/events', '/users', '/roles', '/settings', '/profil', '/kelembagaan', '/ilustrasi', '/sampah', '/prodi', '/karya', '/feedback', '/registration', '/toko'].map((u) => ['owner', `/dashboard${u}`]),
	komunitas: ['', '/berita', '/events', '/library', '/profil', '/kelembagaan', '/toko', '/login'].map((u) => `/${slug}${u}`),
};
const semua = (process.argv[3] ? process.argv[3].split(',') : Object.keys(DAFTAR)).flatMap((b) => DAFTAR[b].map((u) => (Array.isArray(u) ? { akun: u[0], u: u[1] } : { u })));
const halaman = semua.filter((_, i) => i % dari === ke - 1).filter(({ u }) => !process.env.ALAMAT_SAJA || process.env.ALAMAT_SAJA.split(',').includes(u.slice(1)));

/** Keadaan Enco: kotak badannya, tulisan atau tombol yang tertutup badannya, balonnya, dan tombol chat. */
const lihat = () => {
	const d = document.querySelector('.eh');
	const p = d?.querySelector('.eh-pegang');
	if (!p) return null;
	const r = p.getBoundingClientRect();
	const kata = d.querySelector('.eh-kata.ada');
	const k = kata?.getBoundingClientRect();
	const chat = document.querySelector('.ai-chat-btn')?.getBoundingClientRect();
	const dalam = d.classList.contains('sopan') || !!document.querySelector('[data-enco-inside]') || !!d.style.clipPath;
	const kena = new Set();
	for (const a of [-0.17, 0, 0.17]) for (const h of [0.15, 0.3, 0.45, 0.6, 0.75]) {
		const e = document.elementsFromPoint(r.left + r.width / 2 + a * r.height, r.bottom - h * r.height).find((x) => !d.contains(x));
		// Berdiri di dalam foto memang salah satu caranya
		if (e?.matches('img,video,iframe')) continue;
		const q = e?.closest('button,a,input,textarea,select,h1,h2,h3,p,label') ?? (e && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && !e.closest('[aria-hidden="true"]') ? e : null);
		if (q) kena.add(`${q.tagName.toLowerCase()}:${(q.textContent || q.getAttribute('aria-label') || '').trim().slice(0, 24)}`);
	}
	const bilah = document.querySelector('[data-enco-floor]')?.getBoundingClientRect();
	return { tepi: bilah?.height && bilah.top < innerHeight ? Math.round(bilah.top) : innerHeight, kelas: d.className, potong: d.style.clipPath, x: Math.round(r.left + r.width / 2), y: Math.round(r.bottom), t: Math.round(r.height), layar: r.right > 8 && r.left < innerWidth - 8 && r.bottom > 8 && r.top < innerHeight - 8, dalam, kena: [...kena], teks: kata?.querySelector('.eh-kata-teks')?.textContent ?? '', kotak: k && [k.left, k.top, k.right, k.bottom].map(Math.round), luar: k ? k.left < -2 || k.right > innerWidth + 2 || k.top < -2 || k.bottom > innerHeight + 2 : false, chat: chat && chat.width ? !(r.left + r.width * 0.25 > chat.right || r.right - r.width * 0.25 < chat.left || r.bottom < chat.top || r.top > chat.bottom) : false };
};
const b = await buka();
async function periksa({ u, akun }) {
	const nama = `${alat} ${u}`;
	const g = await hal(b, { hp, jam: 10, akun });
	try {
		await g.goto(A + u, { waitUntil: 'domcontentloaded', timeout: 40_000 });
		await g.waitForSelector('.eh', { state: 'attached', timeout: 40_000 });
		await g.waitForTimeout(2500);
		const jejak = [];
		let lama = null;
		let tertutup = 0;
		const tutupi = new Set();
		// Turun bertahap seperti orang membaca, sambil mencatat tempat-tempat ia berhenti
		for (let n = 0; n < 16; n++) {
			if (n && n % 5 === 0) await g.evaluate(() => scrollBy({ top: innerHeight * 0.7, behavior: 'smooth' }));
			await g.waitForTimeout(650);
			const s = await g.evaluate(lihat);
			if (!s) continue;
			const diam = lama && Math.hypot(s.x - lama.x, s.y - lama.y) < 3;
			lama = s;
			jejak.push(s);
			if (diam && !s.dalam && s.kena.length) {
				tertutup++;
				s.kena.forEach((k) => tutupi.add(k));
			}
		}
		await g.screenshot({ path: `${S}/semua-${alat}-${u.replace(/\W+/g, '_').slice(0, 50)}.png` });
		cek(`${nama} tampil`, jejak.length > 8 && jejak.filter((s) => s.layar).length > jejak.length * 0.7, jejak.at(-1));
		// Sekali terlihat menutupi bisa karena halamannya baru bergeser; menetap di sana yang salah
		cek(`${nama} tidak menutupi isi`, tertutup < 3, [...tutupi].slice(0, 5));
		cek(`${nama} balon di dalam layar`, !jejak.some((s) => s.luar && s.layar), jejak.find((s) => s.luar && s.layar));
		cek(`${nama} tombol chat bebas`, jejak.filter((s) => s.chat && !s.dalam).length < 3);
		// Ditekan
		let jawab = '';
		for (let n = 0; n < 3 && !jawab; n++) {
			// Di depan tombol situs, ketukan sengaja diteruskan ke tombol itu: tunggu ia lewat
			await g.waitForSelector('.eh:not(.lintas):not(.sopan)', { state: 'attached', timeout: 6000 }).catch(() => {});
			const s = await g.evaluate(lihat);
			// Bagian yang kelihatan saja: ia bisa setengah tenggelam di balik tepi bawah
			const bawah = Math.min(s.y, s.tepi);
			const y = bawah - Math.max(8, (s.t - (s.y - bawah)) * 0.45);
			if (hp) await g.touchscreen.tap(s.x, y);
			else await g.mouse.click(s.x, y);
			for (let m = 0; m < 12 && !jawab; m++) {
				await g.waitForTimeout(200);
				const q = await g.evaluate(lihat);
				if (q?.teks && q.teks !== s.teks) jawab = q.teks;
			}
		}
		// Di dashboard, kolom isian selebar layar di belakangnya selalu menang: Enco mengintip dan mengalah
		const akhir = await g.evaluate(lihat);
		const mengalah = !jawab && u.startsWith('/dashboard') && /sopan/.test(akhir.kelas) && !/jaga/.test(akhir.kelas) && akhir.kena.some((k) => /^(textarea|input|button|select):/.test(k));
		cek(`${nama} menjawab`, !!jawab || mengalah, jawab.slice(0, 70) || (mengalah ? 'mengalah pada isian' : akhir));
		if (!jawab) await g.screenshot({ path: `${S}/semua-${alat}-bisu.png` });
		cek(`${nama} tanpa galat`, !g.galat.filter((x) => !/x\.png|^503 .*\/folder\/|^404 .*(tidak-ada|\/api\/)/.test(x)).length, g.galat.slice(0, 3));
	} catch (e) {
		cek(`${nama} terbuka`, false, String(e.message).slice(0, 160));
	}
	await g.context().close();
}
const antre = [...halaman];
await Promise.all([0, 1, 2].map(async () => { while (antre.length) await periksa(antre.shift()); }));
await tutup(b);
