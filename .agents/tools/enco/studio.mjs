/**
 * Memotret dan merekam Enco 3D tanpa membuka situs.
 *   node studio.mjs lihat <pose[:benda[:arah]],...> <hasil.png>      lembar contoh untuk menilai pose baru
 *   node studio.mjs rekam <nama,... dari gerak.json | jalan> <folder> [topi,topi]
 *   node studio.mjs lari <topi|polos,...> <folder>                  bingkai game lari, lalu susun.py lari
 * Rekamannya lalu dijadikan gambar situs dengan susun.py.
 */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buka } from '../peramban.mjs';

const SINI = path.dirname(fileURLToPath(import.meta.url));
const AKAR = path.join(SINI, '../../..');
const ASET = path.join(AKAR, 'client/src/revamp/mascot');
const [mode, daftar, keluar, topi = ''] = process.argv.slice(2);
if (!['lihat', 'rekam', 'lari'].includes(mode) || !daftar || !keluar) {
	console.log('Pakai: studio.mjs lihat <pose:benda:arah,...> <hasil.png> | rekam <nama,...> <folder> [topi,...]');
	process.exit(1);
}
const { build } = createRequire(path.join(AKAR, 'package.json'))('esbuild');
const js = (await build({ entryPoints: [path.join(SINI, 'halaman.js')], bundle: true, format: 'esm', write: false, logLevel: 'error', alias: { '@shared': path.join(AKAR, 'shared') } })).outputFiles[0].contents;
const server = http.createServer((q, r) => {
	const nama = path.basename(new URL(q.url, 'http://x').pathname);
	if (!nama) return r.writeHead(200, { 'content-type': 'text/html' }).end('<body><script type=module src=halaman.js></script>');
	if (nama === 'halaman.js') return r.writeHead(200, { 'content-type': 'text/javascript' }).end(js);
	fs.readFile(path.join(ASET, nama), (e, isi) => (e ? r.writeHead(404).end() : r.writeHead(200, nama.endsWith('.webp') ? { 'content-type': 'image/webp' } : {}).end(isi)));
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const peramban = await buka();
const g = await peramban.newPage();
g.on('pageerror', (e) => console.log('GALAT', e.message));
await g.goto(`http://127.0.0.1:${server.address().port}/`);
await g.waitForFunction(() => document.title === 'siap', null, { timeout: 60_000 });
const simpan = (berkas, data) => fs.writeFileSync(berkas, Buffer.from(data.split(',')[1], 'base64'));

if (mode === 'lihat') {
	const hasil = [];
	for (const satu of daftar.split(',')) {
		const [pose, benda, arah] = satu.split(':');
		hasil.push([satu, await g.evaluate(([p, b, a]) => window.lihat(p, b, a, [0.5, 1.1, 1.7]), [pose, benda, Number(arah || 0.1)])]);
	}
	const baris = Math.ceil(hasil.length / 5);
	await g.setViewportSize({ width: 1500, height: baris * 330 });
	// Garis merah = tempat kaki berpijak
	await g.setContent(`<body style="margin:0;background:#7fa587;font:14px sans-serif;display:grid;grid-template-columns:repeat(5,300px)">${hasil.map(([n, f]) => `<div style="position:relative;height:330px"><b>${n}</b><img src="${f[0]}" style="position:absolute;left:0;top:20px;width:300px"><i style="position:absolute;left:0;right:0;top:${20 + 300 * (1 - 0.5 / 5.6)}px;border-top:1px solid red"></i>${f.slice(1).map((x, i) => `<img src="${x}" style="position:absolute;width:96px;right:0;top:${20 + i * 96}px">`).join('')}</div>`).join('')}`);
	await g.screenshot({ path: keluar });
	console.log(path.resolve(keluar));
} else if (mode === 'lari') {
	const S = 1.15;
	const LARI = [...Array.from({ length: 8 }, (_, i) => ['gLari', i / 8, S]), ['gLompat', 0.7, S], ['gTurun', 0.7, S], ['gLuncur', 0.7, S], ['gLuncur', 0.95, S], ['gKena', 0.7, S - 0.3]];
	const DIAM = [...Array.from({ length: 6 }, (_, i) => ['halo', 1 + (i * Math.PI) / 5 / 6, 0.35]), ...Array.from({ length: 6 }, (_, i) => ['sorak', 1 + (i * Math.PI) / 5.2 / 6, 0.2]), ['pusing', 1, 0.5], ['pusing', 1.6, 0.5]];
	for (const nama of daftar.split(',')) {
		const folder = path.join(keluar, nama);
		fs.mkdirSync(folder, { recursive: true });
		const bingkai = await g.evaluate(([d, t]) => window.bingkaiLari(d, t), [nama === 'polos' ? [...LARI, ...DIAM] : LARI, nama === 'polos' ? null : nama]);
		bingkai.forEach((f, i) => simpan(path.join(folder, `${String(i).padStart(3, '0')}.png`), f));
		console.log(nama, bingkai.length, 'bingkai');
	}
} else {
	const GERAK = JSON.parse(fs.readFileSync(path.join(SINI, 'gerak.json'), 'utf8'));
	fs.mkdirSync(keluar, { recursive: true });
	simpan(path.join(keluar, 'berdiri.png'), await g.evaluate(() => window.berdiri()));
	for (const hat of topi.split(',')) {
		await g.evaluate((t) => window.topi(t || null), hat);
		for (const nama of daftar.split(',')) {
			const folder = path.join(keluar, hat ? `${hat}-${nama}` : nama);
			const [pose, benda, arah, tahan, jeda] = GERAK[nama] ?? [];
			if (!pose && nama !== 'jalan') throw new Error(`${nama} tidak ada di gerak.json`);
			const bingkai = nama === 'jalan' ? await g.evaluate(() => window.jalan()) : await g.evaluate((d) => (d[3] ? window.siklus(d[0], d[1], d[2], 10, d[3], d[4]) : window.rekam(d[0], d[1], d[2], 10, 1.2, 4.6)), [pose, benda, arah, tahan, jeda]);
			fs.mkdirSync(folder, { recursive: true });
			for (const lama of fs.readdirSync(folder)) if (/^(\d+\.png|utuh)$/.test(lama)) fs.unlinkSync(path.join(folder, lama));
			if (tahan) fs.writeFileSync(path.join(folder, 'utuh'), '');
			bingkai.forEach((f, i) => simpan(path.join(folder, `${String(i).padStart(3, '0')}.png`), f));
			console.log(path.basename(folder), bingkai.length, 'bingkai');
		}
	}
}
await peramban.close();
server.close();
process.exit(0);
