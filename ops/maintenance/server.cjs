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

// Dibaca sekali saat mulai: isi halaman tidak berubah selama git/npm/build berjalan.
const logo = logoDataUri();
const PAGE = fs
	.readFileSync(path.join(__dirname, 'index.html'), 'utf8')
	.replace('{{LOGO}}', logo ? `<img src="${logo}" alt="" width="40" height="40">` : '');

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
		: PAGE;
	// 503 (bukan 502): diteruskan apa adanya oleh Nginx/Cloudflare dan dipahami mesin pencari sebagai sementara.
	res.writeHead(503, {
		...HEADERS,
		'Content-Type': api ? 'application/json; charset=utf-8' : 'text/html; charset=utf-8',
		'Content-Length': Buffer.byteLength(body),
		...(api ? {} : { 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; connect-src 'self'" }),
	});
	res.end(req.method === 'HEAD' ? undefined : body);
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
