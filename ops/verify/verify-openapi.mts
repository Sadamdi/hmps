// Cocokkan docs/openapi.json (isi halaman /api-docs) dengan rute yang benar-benar ada di kode.
import fs from 'node:fs';
import path from 'node:path';

const METHODS = ['get', 'post', 'put', 'patch', 'delete'];
const shape = (p: string) => p.replace(/:\w+(\([^)]*\))?\??|\{[^}]+\}/g, '{}').replace(/(.)\/$/, '$1');
const files: string[] = [];
const walk = (dir: string) => {
	for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
		const p = path.join(dir, e.name);
		if (e.isDirectory()) walk(p);
		else if (p.endsWith('.ts')) files.push(p);
	}
};
walk('server');
const direct = new Set<string>();
const nested: { method: string; path: string; file: string }[] = [];
for (const file of files) {
	const text = fs.readFileSync(file, 'utf8');
	for (const m of Array.from(text.matchAll(/\b(app|r|\w*[rR]outer)\.(get|post|put|patch|delete)\(\s*['"`](\/[^'"`]*)['"`]/g))) {
		if (m[1] === 'app') direct.add(`${m[2]} ${shape(m[3])}`);
		else nested.push({ method: m[2], path: shape(m[3]), file });
	}
}
const doc = JSON.parse(fs.readFileSync('docs/openapi.json', 'utf8'));
const documented = new Set<string>();
for (const p of Object.keys(doc.paths)) for (const m of METHODS) if (doc.paths[p][m]) documented.add(`${m} ${shape(p)}`);

const missing = [
	...Array.from(direct).filter((k) => k.split(' ')[1].startsWith('/api/') && !documented.has(k)),
	...nested.filter((n) => !Array.from(documented).some((k) => k.startsWith(`${n.method} /api`) && (n.path === '/' || k.endsWith(n.path)))).map((n) => `${n.method} …${n.path} (${n.file})`),
];
const stale = Array.from(documented).filter((k) => {
	const [method, p] = k.split(' ');
	if (!p.startsWith('/api') || direct.has(k)) return false;
	return !nested.some((n) => n.method === method && (n.path === '/' || p.endsWith(n.path)));
});
console.log(`${documented.size} endpoint di dokumen, ${direct.size + nested.length} rute di kode`);
if (missing.length) console.log('BELUM DITULIS di docs/openapi.json:\n  ' + missing.join('\n  '));
if (stale.length) console.log('SUDAH TIDAK ADA di kode:\n  ' + stale.join('\n  '));
console.log(missing.length || stale.length ? 'GAGAL' : 'SEMUA LULUS');
process.exit(missing.length || stale.length ? 1 : 0);
