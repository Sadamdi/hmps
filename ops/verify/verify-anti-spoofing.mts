// Uji pemeriksaan Referer anti-spoofing di database sementara yang kosong (pengaturan memakai bawaan "aktif").
import odm from '../../db/pg';
import { createTestDatabase } from './database-uji.mts';

const database = await createTestDatabase();
await odm.connect(database.url, { dbName: 'utama' });
const { isSuspiciousReferrer, antiSpoofingProtectionMiddleware } = await import(
	'../../server/middleware/anti-spoofing-protection'
);

let pass = 0, fail = 0;
const t = (name: string, ok: boolean) => { console.log(`[${ok ? 'PASS' : 'FAIL'}] ${name}`); ok ? pass++ : fail++; };
const host = 'himatif-encoder.com';

const allowed = [
	'https://himatif-encoder.com/berita/juara-10.besar',
	'https://HIMATIF-ENCODER.com:443/berita/data:statistik',
	'https://himatif-encoder.com/cari?q=localhost+127.0.0.1+192.168.1.1+172.16.0.1',
	'https://himatif-encoder.com/berita/' + 'a'.repeat(600),
	'https://example.org/versi-10.2?ip=192.168.0.1',
	'https://example.org/artikel/metadata:baru',
	'https://web10.example.com/',
	'https://10.example.com/',
	'https://localhost.example.com/',
	'http://localhost:5000/login',
	'http://127.0.0.1:5000/login',
	'',
];
for (const ref of allowed) t(`diizinkan: ${ref.slice(0, 80) || '(kosong)'}`, !isSuspiciousReferrer(ref, host));

const blocked = [
	'http://localhost/',
	'http://localhost:3000/',
	'http://app.localhost/',
	'http://127.0.0.1/',
	'http://127.1/',
	'http://0.0.0.0/',
	'http://10.0.0.5/admin',
	'http://192.168.1.1/',
	'http://172.20.0.1/',
	'http://user@10.0.0.5/',
	'http://10.0.0.5/?x=http://localhost:5000',
	'https://example.org/' + 'a'.repeat(600),
	'data:text/html,halo',
	'javascript:alert(1)',
	'https://',
];
for (const ref of blocked) t(`diblokir: ${ref.slice(0, 80)}`, isSuspiciousReferrer(ref, host));

// Lewat middleware: skenario produksi GET /dashboard
const run = async (referrer: string) => {
	const headers: Record<string, string> = {
		host,
		referer: referrer,
		'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0 Safari/537.36',
	};
	let result = 'tanpa respons';
	const req: any = {
		path: '/dashboard', url: '/dashboard', method: 'GET', query: {}, headers, ip: '203.0.113.7',
		socket: {}, get: (name: string) => headers[name.toLowerCase()],
	};
	const res: any = { req, redirect: (to: string) => { result = to.split('?')[0]; } };
	await antiSpoofingProtectionMiddleware(req, res, () => { result = 'next'; });
	return result;
};
t('/dashboard dari berita same-origin diteruskan', (await run('https://himatif-encoder.com/berita/juara-10.besar')) === 'next');
t('/dashboard dengan referrer jaringan internal dialihkan ke /error', (await run('http://10.0.0.5/')) === '/error');

console.log(`total=${pass + fail} pass=${pass} fail=${fail}`);
await odm.disconnect();
await database.stop();
process.exit(fail ? 1 : 0);
