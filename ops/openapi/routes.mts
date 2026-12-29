/** Membaca rute dari kode: alamat, berkas, baris, dan penjaganya. Dipakai build.mts untuk menulis siapa yang boleh memakai. */
import fs from 'node:fs';
import path from 'node:path';

export interface Route {
	method: string;
	path: string;
	file: string;
	line: number;
	guards: string;
}
const shape = (p: string) => p.replace(/:\w+(\([^)]*\))?\??|\{[^}]+\}/g, '{}').replace(/(.)\/$/, '$1');

function sources(dir: string): string[] {
	return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? sources(path.join(dir, e.name)) : e.name.endsWith('.ts') ? [path.join(dir, e.name)] : []));
}
/** Router yang dipasang dengan app.use('/api/…', namaRouter), beserta penjaga yang berlaku untuk semua isinya. */
export function readRoutes(): Route[] {
	const files = sources('server').map((file) => ({ file: file.replaceAll('\\', '/'), text: fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n') }));
	const mounts = new Map<string, string>();
	for (const { text } of files) {
		for (const m of text.matchAll(/app\.use\(\s*'(\/api\/[^']+)',[^;]*?(\w+)\s*\);/g)) {
			const from = new RegExp(`import[^;]*\\b${m[2]}\\b[^;]*from '([^']+)'`).exec(text)?.[1];
			if (from) mounts.set(path.basename(from), m[1]);
		}
	}
	return files.flatMap(({ file, text }) => {
		const base = mounts.get(path.basename(file, '.ts')) ?? '';
		const whole = Array.from(text.matchAll(/\b(?:router|r)\.use\(\s*((?:authenticate|authorize|monitorAuth|require)[^\n]*)\);/g), (m) => m[1]).join(' ');
		// Router di dalam router, misalnya admin di karya.ts: const admin = Router(); router.use('/admin', …, admin)
		const inner = new Map(Array.from(text.matchAll(/\w+\.use\(\s*'(\/[^']+)',\s*([^;]*?)(\w+)\s*\);/g), (m) => [m[3], { at: m[1], guards: m[2] }] as const));
		return Array.from(text.matchAll(/\b(app|r|\w*[rR]outer|admin)\.(get|post|put|patch|delete)\(\s*['"`](\/[^'"`]*)['"`]([\s\S]*?)(?:=>|\n\t*\}|\);)/g), (m) => ({
			method: m[2],
			path: shape((m[1] === 'app' || m[3].startsWith('/api') ? '' : base + (inner.get(m[1])?.at ?? '')) + m[3]),
			file,
			line: text.slice(0, m.index).split('\n').length,
			guards: `${whole} ${inner.get(m[1])?.guards ?? ''} ${m[4]}`,
		}));
	});
}
export const findRoute = (routes: Route[], method: string, at: string): Route | undefined => {
	const want = shape(at);
	return routes.find((r) => r.method === method && r.path === want) ?? routes.find((r) => r.method === method && r.path.length > 4 && want.endsWith(r.path));
};

const NAMED: Record<string, string> = { adminView: 'karya.view', adminManage: 'karya.manage', requireTokoManage: 'toko.manage', requireTokoView: 'toko.view', requireCustomersView: 'toko.customers.view', requireReviewsManage: 'toko.reviews.manage', requireStoreDashboard: 'toko.view', requirePageMediaEditor: 'settings.edit' };
/** Kalimat "siapa yang boleh", dan jenis pemakainya. */
export function access(guards: string): { who: 'pengurus' | 'pembeli' | 'mahasiswa' | 'umum'; permissions: string[]; owner: boolean } {
	const permissions = Array.from(new Set([...Array.from(guards.matchAll(/require(?:Any)?Permission\(([^)]*)\)/g)).flatMap((m) => Array.from(m[1].matchAll(/'([\w.]+)'/g), (x) => x[1])), ...Object.keys(NAMED).filter((n) => guards.includes(n)).map((n) => NAMED[n]), ...Array.from(guards.matchAll(/requireContentWriter\('(\w+)'\)/g), (m) => `${m[1]}.edit`)]));
	const who = /authenticateStudent/.test(guards) ? 'mahasiswa' : /authenticateBuyer/.test(guards) ? 'pembeli' : /\bauthenticate\b/.test(guards) || permissions.length ? 'pengurus' : 'umum';
	return { who, permissions, owner: /authorize\(\['owner'\]\)/.test(guards) };
}
