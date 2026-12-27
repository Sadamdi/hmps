#!/usr/bin/env node
/**
 * Halaman pemeliharaan selama deploy: menempati port aplikasi saat app dihentikan untuk build,
 * sehingga pengunjung melihat halaman HIMATIF, bukan 502. Hanya modul bawaan Node (node_modules
 * boleh sedang dipasang ulang). Dijalankan dan dimatikan oleh ops/deploy-server.sh.
 *
 * Env: MAINT_PORT (5000), MAINT_HOST (0.0.0.0), MAINT_MAX_MS (batas hidup, 30 menit).
 */
const fs = require('fs');
const http = require('http');
const path = require('path');
const zlib = require('zlib');

const PORT = Number(process.env.MAINT_PORT || 5000);
const HOST = process.env.MAINT_HOST || '0.0.0.0';
const MAX_MS = Number(process.env.MAINT_MAX_MS || 30 * 60 * 1000);
const RETRY_AFTER = '30';

function logoDataUri() {
	try {
		const png = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'favicon.png'));
		return png.length < 200 * 1024 ? `data:image/png;base64,${png.toString('base64')}` : '';
	} catch {
		return '';
	}
}

/**
 * Halaman yang sama dengan mode maintenance di dashboard: isinya dari client/src/revamp/run, semuanya ditanam di satu
 * berkas karena server aset situs juga sedang mati.
 */
function runPage(logo) {
	const dir = path.join(__dirname, '..', '..', 'client', 'src', 'revamp', 'run');
	const text = (name) => fs.readFileSync(path.join(dir, name), 'utf8');
	const data = (name, type) => `data:${type};base64,${fs.readFileSync(path.join(dir, name)).toString('base64')}`;
	const options = {
		brand: 'Himatif Encoder',
		logo: logo || undefined,
		title: 'Situs sedang diperbarui',
		text: 'Kami sedang memasang versi terbaru, biasanya hanya beberapa menit. Sambil menunggu, bantu Enco lari keliling kampus.',
		atlas: JSON.parse(text('atlas.json')),
		images: { atlas: data('atlas.webp', 'image/webp'), campusDay: data('campus-day.webp', 'image/webp'), campusNight: data('campus-night.webp', 'image/webp'), parkDay: data('park-day.webp', 'image/webp'), parkNight: data('park-night.webp', 'image/webp') },
	};
	let font = '';
	try {
		font = `@font-face{font-family:Figtree;src:url(${data('../fonts/figtree-latin.woff2', 'font/woff2')}) format('woff2');font-weight:300 900;font-display:swap}`;
	} catch {
		/* tanpa berkas font: memakai huruf bawaan perangkat */
	}
	return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<title>Sedang diperbarui | ${options.brand}</title>
<noscript><meta http-equiv="refresh" content="30"></noscript>
<style>${font}body{margin:0;background:#ddf1fb}noscript{display:block;padding:20vh 20px;text-align:center;font:18px/1.6 system-ui,sans-serif;color:#0b1b3d}${text('run.css')}</style>
</head>
<body>
<noscript><h1>${options.title}</h1><p>Kami sedang memasang versi terbaru. Halaman ini dimuat ulang tiap 30 detik.</p></noscript>
<div id="app"></div>
<script type="module">
${text('run.js')}
const options = ${JSON.stringify(options).replace(/</g, '\\u003c')};
options.check = async () => (await fetch(location.href, { method: 'HEAD', cache: 'no-store' })).status < 500;
createRun(document.getElementById('app'), options);
</script>
</body>
</html>
`;
}

// Dibaca sekali saat mulai: isi halaman tidak berubah selama git/npm/build berjalan.
const logo = logoDataUri();
let PAGE;
try {
	PAGE = runPage(logo);
} catch (err) {
	console.error('[maintenance] halaman sederhana dipakai:', err.message);
	PAGE = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8').replace('{{LOGO}}', logo ? `<img src="${logo}" alt="" width="40" height="40">` : '');
}
const PLAIN = Buffer.from(PAGE);
const GZIP = zlib.gzipSync(PLAIN, { level: 9 });

const HEADERS = {
	'Cache-Control': 'no-store',
	'Retry-After': RETRY_AFTER,
	'X-Content-Type-Options': 'nosniff',
	'X-Frame-Options': 'DENY',
	'Referrer-Policy': 'no-referrer',
	'X-Robots-Tag': 'noindex',
};

// Isi permintaan tidak pernah dipantulkan ke respons.
const server = http.createServer((req, res) => {
	const api = String(req.url || '').includes('/api/');
	const body = api
		? JSON.stringify({ success: false, message: 'Website sedang diperbarui. Coba lagi sebentar.', error: { code: 'MAINTENANCE' } })
		: null;
	const gzip = !api && /\bgzip\b/.test(String(req.headers['accept-encoding'] || ''));
	const payload = api ? Buffer.from(body) : gzip ? GZIP : PLAIN;
	// 503 (bukan 502): diteruskan apa adanya oleh Nginx/Cloudflare dan dipahami mesin pencari sebagai sementara.
	res.writeHead(503, {
		...HEADERS,
		'Content-Type': api ? 'application/json; charset=utf-8' : 'text/html; charset=utf-8',
		'Content-Length': payload.length,
		...(gzip ? { 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' } : {}),
		...(api ? {} : { 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'self'" }),
	});
	res.end(req.method === 'HEAD' ? undefined : payload);
});

let attempts = 0;
server.on('error', (err) => {
	// Port bisa belum bebas sesaat setelah aplikasi dihentikan.
	if (err.code === 'EADDRINUSE' && attempts++ < 40) return setTimeout(() => server.listen(PORT, HOST), 500);
	console.error('[maintenance]', err.message);
	process.exit(1);
});
server.on('listening', () => console.log(`[maintenance] aktif di ${HOST}:${PORT}`));
server.listen(PORT, HOST);

const stop = () => process.exit(0);
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
// Pengaman bila skrip deploy mati paksa: jangan menahan port selamanya.
setTimeout(stop, MAX_MS);
