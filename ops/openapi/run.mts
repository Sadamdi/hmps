/**
 * Menekan Execute pada semua contoh di /api-docs, lalu memeriksa balasannya. HANYA untuk server uji di komputer sendiri:
 * contohnya membuat, mengubah, dan menghapus data.
 *   ALAMAT=http://localhost:5059 SESI=sesi.json npx tsx ops/openapi/run.mts [saring] [--simpan]
 * SESI = berkas JSON { "owner": "<Cookie>", "pembeli": "…", "mahasiswa": "…" } di luar repo.
 * --simpan menulis balasannya (tanpa data asli) ke ops/openapi/responses.json; sesudahnya jalankan build.mts.
 */
import fs from 'node:fs';
import { API_ENTITIES, exampleId, RANDOM_MARK } from '../../shared/api-examples.ts';

const BASE = process.env.ALAMAT ?? 'http://localhost:5059';
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(BASE)) throw new Error('Penguji ini hanya untuk server uji di localhost.');
const cookies: Record<string, string> = JSON.parse(fs.readFileSync(process.env.SESI ?? 'sesi.json', 'utf8'));
const jar: Record<string, Record<string, string>> = {};
const cookieFor = (who: string) => [who === 'pengurus' ? cookies.owner : who === 'umum' ? '' : cookies[who], ...Object.entries(jar[who] ?? {}).map(([k, v]) => `${k}=${v}`)].filter(Boolean).join('; ');
const only = process.argv.slice(2).find((a) => !a.startsWith('--'));
const save = process.argv.includes('--simpan');
const spec = await (await fetch(`${BASE}/api-docs/spec`, { headers: { cookie: cookies.owner } })).json();

const made: Record<string, string> = {};
const swap = (text: string, mark: string) => API_ENTITIES.reduce((s, e) => (made[e] ? s.replaceAll(exampleId(e), made[e]) : s), text.replaceAll(RANDOM_MARK, mark));
const idIn = (body: any, keys = ['_id', 'id'], depth = 0): string | null => {
	if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
	for (const k of keys) if (k === 'orderNo' ? body[k] : /^[a-f0-9]{24}$/i.test(String(body[k] ?? ''))) return String(body[k]);
	if (depth > 2) return null;
	for (const v of Object.values(body)) {
		const id = idIn(v, keys, depth + 1);
		if (id) return id;
	}
	return null;
};
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNk+M9Qz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC', 'base64');

/** Bentuk balasan dengan nilai karangan: tidak ada data asli yang ikut tertulis. */
function shape(v: any, key = '', depth = 0): any {
	if (Array.isArray(v)) return depth > 5 || !v.length ? [] : [shape(v.find((x) => x && typeof x === 'object') ?? v[0], key, depth + 1)];
	if (v && typeof v === 'object') {
		if (depth > 5) return {};
		return Object.fromEntries(Object.entries(v).slice(0, 24).map(([k, x]) => [/^[a-f0-9]{24}$|^\d{4}|@|\.|\//i.test(k) ? 'kunci' : k, shape(x, k, depth + 1)]));
	}
	if (typeof v === 'number') return Number.isInteger(v) ? Math.min(Math.abs(v), 10) : 1.5;
	if (typeof v !== 'string') return v;
	if (/^[a-f0-9]{24}$/i.test(v)) return '000000000000000000000000';
	if (/^\d{4}-\d\d-\d\dT/.test(v)) return '2098-01-01T00:00:00.000Z';
	if (/^\d{4}-\d{4}$/.test(v)) return '2098-2099';
	if (/^\d{4}-\d\d-\d\d$/.test(v)) return '2098-01-01';
	if (/message|pesan|error$/i.test(key)) return v.length < 160 && !/@|\d{5}/.test(v) ? v : 'Keterangan';
	if (/email/i.test(key)) return 'contoh@example.com';
	if (/phone|whatsapp/i.test(key)) return '081200000000';
	if (/slug/i.test(key)) return 'contoh';
	if (/^https?:/.test(v)) return 'https://example.com/contoh';
	if (/^\//.test(v)) return '/uploads/contoh.webp';
	if (/^(status|type|kind|role|level|severity|visibility|platform|entityType|mode|scope|fulfillment|source|code)$/i.test(key) && /^[a-z_-]{1,24}$/i.test(v)) return v;
	if (/name|nama|title|judul/i.test(key)) return 'Contoh';
	return v === '' ? '' : 'teks';
}

interface Job {
	at: string;
	method: string;
	op: any;
}
const FIRST = ['event-years', 'berita', 'events', 'organization'];
const jobs: Job[] = Object.entries<any>(spec.paths).flatMap(([at, item]) => Object.entries<any>(item).map(([method, op]) => ({ at, method, op })));
const rank = ({ method, op, at }: Job) => {
	const tag = op.tags[0];
	const group = FIRST.includes(tag) ? FIRST.indexOf(tag) : 10;
	if (/logout|revoke-others/.test(at)) return 9000;
	if (method === 'post' && at.endsWith('/organization/periods')) return 990;
	if (method === 'post' && at === '/api/divisions') return 991;
	if (method === 'post' && at.endsWith('/organization/positions')) return 992;
	if (method === 'post' && at === '/api/home-images') return 993;
	if (op['x-buat']) return 1000 + group + (/bundles|checkout|payments/.test(at) ? 5 : 0) + (/payments/.test(at) ? 5 : 0);
	if (method === 'delete') return 4000 - group - (at.includes('attach') ? 500 : 0) - (at.endsWith('/shares/{shareId}') ? 50 : 0);
	return method === 'get' ? 3000 : 2000 + (/restore/.test(at) ? 2500 : 0);
};
jobs.sort((a, b) => rank(a) - rank(b));

const saved: Record<string, { status: number; body: unknown }> = fs.existsSync('ops/openapi/responses.json') ? JSON.parse(fs.readFileSync('ops/openapi/responses.json', 'utf8')) : {};
let good = 0;
let refused = 0;
let skipped = 0;
let noMail = 0;
let turn = 0;
const wrong: string[] = [];
async function run({ at, method, op }: Job) {
	const name = `${method.toUpperCase()} ${at}`;
	if (op['x-lewati']) return void skipped++;
	const who = op['x-siapa'];
	const mark = Math.random().toString(36).slice(2, 8).padEnd(6, '7');
	const params = op.parameters ?? [];
	const url = new URL(swap(at.replace(/\{([^}]+)\}/g, (_, n) => encodeURIComponent(params.find((p: any) => p.in === 'path' && p.name === n)?.example ?? 'contoh')), mark), BASE);
	for (const p of params) if (p.in === 'query' && p.example !== undefined) url.searchParams.set(p.name, swap(String(p.example), mark));
	const headers: Record<string, string> = { origin: BASE, cookie: cookieFor(who), 'x-forwarded-for': `10.8.${turn >> 8}.${turn++ & 255}` };
	for (const p of params) if (p.in === 'header') headers[p.name] = String(p.example);
	let body: BodyInit | undefined;
	const content = op.requestBody?.content ?? {};
	if (content['application/json']) {
		headers['content-type'] = 'application/json';
		body = swap(JSON.stringify(content['application/json'].example), mark);
	} else if (content['multipart/form-data']) {
		const form = new FormData();
		for (const [k, v] of Object.entries<any>(content['multipart/form-data'].schema.properties)) if (v.format !== 'binary') form.append(k, swap(String(v.example), mark));
		for (const [k, kind] of Object.entries(op['x-berkas'] ?? {})) form.append(k, kind === 'gambar' ? new Blob([PNG], { type: 'image/png' }) : new Blob(['%PDF-1.4\n%%EOF'], { type: 'application/pdf' }), kind === 'gambar' ? 'contoh.png' : 'contoh.pdf');
		body = form;
	}
	let status = 0;
	let text = '';
	let type = '';
	try {
		const res = await fetch(url, { method: method.toUpperCase(), headers, body, redirect: 'manual', signal: AbortSignal.timeout(20_000) });
		status = res.status;
		type = (res.headers.get('content-type') ?? '').split(';')[0];
		for (const c of res.headers.getSetCookie()) {
			const [k, v] = c.split(';')[0].split('=');
			if (/store_session|guest|chat/i.test(k)) (jar[who] ??= {})[k] = v;
		}
		text = /json|text/.test(type) ? await res.text() : (await res.arrayBuffer(), '');
	} catch (error) {
		text = (error as Error).message;
	}
	let json: any;
	try {
		json = JSON.parse(text);
	} catch {
		json = undefined;
	}
	const expected: number[] | undefined = op['x-harap'];
	// Server uji tidak punya email: endpoint yang mengirim email berhenti di sana
	const mail = status === 500 && /[Mm]engirim email|kirim kode/i.test(`${op.summary} ${op.description}`);
	if (mail || /tunggu \d+ detik/i.test(text)) return void noMail++;
	const ok = expected ? expected.includes(status) || (expected.includes(200) && status >= 200 && status < 300) : status >= 200 && status < 300;
	if (ok) {
		if (status < 400) good++;
		else refused++;
	} else wrong.push(`${name} [${who}] ${status} ${text.slice(0, 170).replace(/\s+/g, ' ')}`);
	if (op['x-buat'] && status < 300) {
		const id = idIn(json, op['x-buat'] === 'order' ? ['orderNo'] : undefined);
		if (id) made[op['x-buat']] = id;
		else wrong.push(`${name}: id data barunya tidak ditemukan di balasan ${text.slice(0, 120)}`);
	}
	if (ok && status < 500) {
		let sample: unknown = json === undefined ? type || undefined : shape(json);
		if (JSON.stringify(sample ?? '').length > 2600) sample = shape(json, '', 2);
		if (JSON.stringify(sample ?? '').length > 2600) sample = shape(json, '', 4);
		saved[`${method} ${at}`] = { status, body: sample };
	}
}
const list = jobs.filter((j) => !only || `${j.op.tags[0]} ${j.at}`.includes(only));
// Endpoint baca tidak saling bergantung: dijalankan enam sekaligus
for (let i = 0; i < list.length; ) {
	const reads = [];
	while (reads.length < 6 && list[i + reads.length]?.method === 'get' && !/logout/.test(list[i + reads.length].at)) reads.push(list[i + reads.length]);
	if (reads.length) {
		await Promise.all(reads.map(run));
		i += reads.length;
	} else await run(list[i++]);
}
if (save) {
	fs.writeFileSync('ops/openapi/responses.json', `${JSON.stringify(Object.fromEntries(Object.entries(saved).sort(([a], [b]) => a.localeCompare(b))), null, 1)}\n`);
	console.log('balasan contoh ditulis ke ops/openapi/responses.json');
}
console.log(`${list.length} contoh: ${good} berhasil, ${refused} ditolak sesuai keterangannya, ${noMail} berhenti di pengiriman email, ${skipped} dilewati, ${wrong.length} salah`);
if (wrong.length) console.log(`SALAH:\n  ${wrong.join('\n  ')}`);
process.exit(wrong.length ? 1 : 0);
