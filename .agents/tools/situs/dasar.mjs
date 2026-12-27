/**
 * Dasar uji situs di peramban sungguhan. Lingkungan:
 *   ALAMAT  situs yang diuji (bawaan http://localhost:5055)
 *   SESI    berkas JSON { "<akun>": "<isi header Cookie>" } untuk uji yang perlu masuk; simpan di luar repo
 *   HASIL   folder tangkapan layar (bawaan: folder sementara sistem)
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
export { buka } from '../peramban.mjs';

export const A = process.env.ALAMAT || 'http://localhost:5055';
export const S = process.env.HASIL || path.join(os.tmpdir(), 'uji-himatif');
fs.mkdirSync(S, { recursive: true });

/**
 * Halaman baru. hp: ukuran dan sentuhan ponsel; jam dan tgl: waktu yang dilihat situs; akun: masuk memakai SESI;
 * pembuka: biarkan animasi pembuka jalan; kalem: pengunjung meminta gerak dikurangi. Galat terkumpul di g.galat.
 */
export async function hal(b, { hp, jam = 12, akun, pembuka, kalem, tgl } = {}) {
	const c = await b.newContext({
		...(hp ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1366, height: 800 } }),
		// Pelindung bot menolak peramban tanpa jendela
		userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Safari/537.36',
		reducedMotion: kalem ? 'reduce' : 'no-preference',
	});
	await c.addInitScript(
		([jam, pembuka, tgl]) => {
			// Situs melewati pembuka untuk peramban otomatis
			Object.defineProperty(navigator, 'webdriver', { get: () => !pembuka });
			const D = Date;
			const m = tgl ? new D(`${tgl}T00:00:00`) : new D();
			m.setHours(jam, 0, 0);
			const geser = m - new D();
			window.Date = class extends D {
				constructor(...a) {
					a.length ? super(...a) : super(D.now() + geser);
				}
				static now() {
					return D.now() + geser;
				}
			};
			try {
				if (!pembuka) sessionStorage.setItem('app-loaded', 'true');
			} catch {}
		},
		[jam, !!pembuka, tgl],
	);
	if (akun) {
		if (!process.env.SESI) throw new Error('Uji ini perlu masuk: isi SESI. Lihat .agents/tools/README.md');
		const kue = JSON.parse(fs.readFileSync(process.env.SESI, 'utf8'))[akun];
		await c.addCookies(kue.split('; ').map((x) => ({ name: x.split('=')[0], value: x.slice(x.indexOf('=') + 1), url: A })));
	}
	const g = await c.newPage();
	g.setDefaultTimeout(20_000);
	g.galat = [];
	g.on('pageerror', (e) => g.galat.push(e.message.slice(0, 200)));
	g.on('response', (r) => r.status() >= 400 && r.status() !== 401 && g.galat.push(`${r.status()} ${r.url().slice(0, 120)}`));
	return g;
}

export const n = { salah: 0 };
export const cek = (judul, benar, isi = '') => {
	if (!benar) n.salah++;
	console.log(benar ? 'ok   ' : 'SALAH', judul, typeof isi === 'string' ? isi : JSON.stringify(isi));
};
export const tutup = async (b) => {
	console.log(n.salah ? `SALAH ${n.salah}` : 'SEMUA BENAR', '| gambar di', S);
	await b.close();
	process.exit(n.salah ? 1 : 0);
};
