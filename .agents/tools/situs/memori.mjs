/**
 * Memori halaman selama Enco bermain: JavaScript, elemen, dan proses perambannya. Naik terus berarti bocor.
 *   node memori.mjs pc|hp [halaman] [detik]      DIAM=1: tanpa memancing ciluk ba, untuk pembanding
 */
import { execFileSync } from 'node:child_process';
import { A, buka, cek, hal, tutup } from './dasar.mjs';

const hp = process.argv[2] === 'hp';
const u = `/${process.argv[3] ?? ''}`;
const detik = +(process.argv[4] || 45);
const b = await buka();
const g = await hal(b, { hp, jam: 10 });
let mati = false;
g.on('crash', () => (mati = true));
const c = await g.context().newCDPSession(g);
await c.send('Performance.enable');
await g.goto(A + u, { waitUntil: 'domcontentloaded' });
await g.waitForSelector('.eh', { state: 'attached', timeout: 45_000 });
await g.waitForTimeout(3000);
const MB = (n) => Math.round(n / 1048576);
const proses = async () => {
	const s = await b.newBrowserCDPSession();
	const { processInfo } = await s.send('SystemInfo.getProcessInfo');
	await s.detach();
	const id = processInfo.filter((p) => p.type === 'renderer' || p.type === 'GPU').map((p) => p.id);
	if (process.platform !== 'win32') return null;
	const teks = execFileSync('powershell', ['-NoProfile', '-Command', `Get-Process -Id ${id.join(',')} -ErrorAction SilentlyContinue | ForEach-Object { $_.PrivateMemorySize64 }`]).toString();
	return MB(teks.split(/\s+/).filter(Boolean).reduce((n, x) => n + +x, 0));
};
const catat = [];
const mulai = Date.now();
while (Date.now() - mulai < detik * 1000 && !mati) {
	await c.send('HeapProfiler.collectGarbage');
	const { metrics } = await c.send('Performance.getMetrics');
	const m = Object.fromEntries(metrics.map((x) => [x.name, x.value]));
	catat.push({ s: Math.round((Date.now() - mulai) / 1000), js: MB(m.JSHeapUsedSize), elemen: m.Nodes, pendengar: m.JSEventListeners, proses: await proses() });
	console.log(JSON.stringify(catat.at(-1)));
	for (let i = 0; i < 4 && !mati; i++) {
		if (!process.env.DIAM) await g.evaluate(() => { scrollBy({ top: Math.random() * 900 - 300, behavior: 'smooth' }); window.dispatchEvent(new CustomEvent('hmps:enco-peek')); });
		await g.waitForTimeout(1600);
	}
}
const tengah = catat[Math.floor(catat.length / 2)];
const akhir = catat.at(-1);
cek(`${u} tidak mati`, !mati);
cek(`${u} JavaScript tidak menumpuk`, akhir.js - tengah.js < 12, [tengah, akhir]);
cek(`${u} memori proses tidak menumpuk`, akhir.proses === null || akhir.proses - tengah.proses < 250, [tengah.proses, akhir.proses]);
await tutup(b);
