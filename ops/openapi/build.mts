/**
 * Menyusun docs/openapi.json dari daftar endpoint yang sudah ada, ops/openapi/catalog.mts (judul dan contoh),
 * ops/openapi/responses.json (balasan contoh hasil run.mts), dan penjaga rute di kode.
 *   npx tsx ops/openapi/build.mts           menulis docs/openapi.json
 *   npx tsx ops/openapi/build.mts --periksa gagal bila docs/openapi.json belum disusun ulang atau ada endpoint tanpa contoh
 */
import fs from 'node:fs';
import { API_ENTITIES, exampleId, EXAMPLE_TEXT, type ApiEntity, type ExampleKey } from '../../shared/api-examples.ts';
import { CATALOG, type Example, type Persona } from './catalog.mts';
import { access, findRoute, readRoutes } from './routes.mts';

const FILE = 'docs/openapi.json';
const doc = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const responses: Record<string, { status: number; body: unknown }> = fs.existsSync('ops/openapi/responses.json') ? JSON.parse(fs.readFileSync('ops/openapi/responses.json', 'utf8')) : {};
const routes = readRoutes();
const problems: string[] = [];

/** Data mana yang ditunjuk {id} dan bagian alamat lain. */
const PATH_ENTITY: [RegExp, ExampleKey][] = [
	[/^\/event-years\/\{id/, 'year.id'],
	[/^\/events\/\{id/, 'event.id'],
	[/^\/berita\/\{id/, 'berita.id'],
	[/^\/library\/\{id/, 'gallery.id'],
	[/^\/organization\/members\/\{id/, 'member.id'],
	[/^\/divisions\/\{id/, 'division.id'],
	[/^\/roles\/\{id/, 'role.id'],
	[/^\/users\/\{id/, 'user.id'],
	[/^\/registration\/codes\/\{id/, 'code.id'],
	[/^\/registration\/communities\/\{id/, 'community.id'],
	[/^\/feedback\/bug-report\/\{id/, 'bug.id'],
	[/^\/feedback\/(own|manage)\/\{id/, 'feedback.id'],
	[/^\/comments\/\{id/, 'comment.id'],
	[/^\/chat\/\{id/, 'chat.id'],
	[/^\/system-errors\/\{id/, 'systemError.id'],
	[/^\/recycle\/\{id/, 'trash.id'],
	[/^\/(buyer|karya\/auth)\/sessions\/\{id/, 'session.id'],
	[/^\/karya\/(admin|me)\/projects\/\{id/, 'work.id'],
	[/^\/karya\/admin\/students\/\{id/, 'student.id'],
	[/^\/karya\/(admin|me)\/shortlinks\/\{id/, 'shortlink.id'],
	[/^\/karya\/me\/contributions\/\{id/, 'contribution.id'],
	[/^\/karya\/me\/warnings\/\{id/, 'warning.id'],
	[/^\/store\/admin\/products\/\{id|^\/store\/public\/products\/\{id/, 'product.id'],
	[/^\/store\/admin\/bundles\/\{id/, 'bundle.id'],
	[/^\/store\/admin\/categories\/\{id/, 'category.id'],
	[/^\/store\/admin\/campaigns\/\{id/, 'campaign.id'],
	[/^\/store\/admin\/customers\/\{id/, 'customer.id'],
	[/^\/store\/admin\/chats\/\{id/, 'storeChat.id'],
	[/^\/store\/(admin\/)?reviews\/\{id/, 'review.id'],
];
const NAME_ENTITY: Record<string, ExampleKey> = { eventId: 'event.id', beritaId: 'berita.id', libraryId: 'gallery.id', productId: 'product.id', bundleId: 'bundle.id', mediaId: 'media.id', paymentId: 'payment.id', shareId: 'productShare.id', sharingId: 'share.id', userId: 'user.id', entityId: 'berita.id', period: 'period.name', orderNo: 'order.no', username: 'student.username', tag: 'tag.name' };
const SLUGS: [RegExp, ExampleKey][] = [[/^\/berita\//, 'berita.slug'], [/^\/events\//, 'event.slug'], [/^\/library\//, 'gallery.slug'], [/^\/store\/public\/products/, 'product.slug'], [/^\/store\/public\/bundles/, 'bundle.slug'], [/karya\//, 'work.slug']];
const TEXT: Record<string, string> = { host: 'contoh.example.com', entityType: 'berita', code: '35', width: '640', theme: 'dark' };
const PARAM_TITLE: Record<string, string> = { id: 'Id data', slug: 'Alamat ramah (bagian akhir tautan)', period: 'Periode kepengurusan', year: 'Tahun', orderNo: 'Nomor pesanan', host: 'Nama situs', page: 'Halaman ke berapa', limit: 'Jumlah per halaman', q: 'Kata yang dicari', sort: 'Urutan', status: 'Saring menurut status', days: 'Berapa hari ke belakang', range: 'Rentang waktu', slot: 'Tempat foto' };

const keyValue = (key: ExampleKey) => (key in EXAMPLE_TEXT ? EXAMPLE_TEXT[key as keyof typeof EXAMPLE_TEXT] : exampleId(key.slice(0, -3) as ApiEntity));
function pathValue(at: string, name: string, example: Example): { value: string | number; key?: ExampleKey } {
	if (example.p && name in example.p) return { value: example.p[name] };
	const key = name === 'id' ? PATH_ENTITY.find(([p]) => p.test(at))?.[1] : name === 'slug' ? SLUGS.find(([p]) => p.test(at))?.[1] : name === 'year' ? (at.startsWith('/events') ? 'event.year' : at.startsWith('/prodi') ? 'curriculum.year' : undefined) : NAME_ENTITY[name];
	if (key) return { value: keyValue(key as ExampleKey), key: key as ExampleKey };
	if (name === 'year') return { value: '2098' };
	if (name in TEXT) return { value: TEXT[name] };
	problems.push(`${at}: bagian {${name}} belum punya contoh`);
	return { value: 'contoh' };
}
const typeOf = (v: unknown): Record<string, unknown> => {
	if (Array.isArray(v)) return { type: 'array', items: v.length ? typeOf(v[0]) : {} };
	if (v === null) return { nullable: true };
	if (typeof v === 'object') return { type: 'object', properties: Object.fromEntries(Object.entries(v!).map(([k, x]) => [k, typeOf(x)])) };
	return { type: typeof v === 'number' ? (Number.isInteger(v) ? 'integer' : 'number') : typeof v };
};
const WHO: Record<Persona, string> = { umum: 'Siapa saja, tanpa masuk', pengurus: 'Pengurus yang sudah masuk', pembeli: 'Pengunjung toko atau pembeli', mahasiswa: 'Mahasiswa yang sudah masuk' };

const rows = new Map<string, { title: string; example: Example; tag: string; persona?: Persona }>();
for (const [tag, group] of Object.entries(CATALOG)) for (const [route, title, example = {}] of group.isi) {
	const [method, at] = route.split(' ');
	const full = at.startsWith('/api-docs') || at.startsWith('/thumb') ? at : `/api${at}`;
	rows.set(`${method.toLowerCase()} ${full}`, { title, example, tag, persona: example.siapa ?? group.siapa });
}
const seen = new Set<string>();
const MAKES = new Set<string>(Object.values(CATALOG).flatMap((g) => g.isi.flatMap(([, , e]) => (e?.buat ? [e.buat] : []))));
const segments = (at: string) => Array.from(at.matchAll(/\{([^}]+)\}/g), (m) => m[1]);
for (const [at, item] of Object.entries<Record<string, any>>(doc.paths)) {
	for (const method of ['get', 'post', 'put', 'patch', 'delete']) {
		const op = item[method];
		if (!op) continue;
		const key = `${method} ${at}`;
		const row = rows.get(key);
		if (!row) {
			problems.push(`${key}: belum ada di ops/openapi/catalog.mts`);
			continue;
		}
		seen.add(key);
		const { title, example, tag } = row;
		const short = at.replace(/^\/api/, '');
		const found = findRoute(routes, method, at);
		const guard = access(found?.guards ?? '');
		const persona: Persona = row.persona && !(row.persona === 'umum' && guard.who !== 'umum') ? row.persona : guard.who;
		const write = method !== 'get';
		const real = new Set<ExampleKey>(example.asli ?? []);
		const target = segments(at).map((name) => pathValue(short, name, example).key?.split('.')[0]);
		const made = target.some((t) => t && (MAKES.has(t) || t === 'period'));

		// Bagian alamat dan kolom query
		const names = segments(at);
		const query = { ...example.q };
		const old = new Map<string, any>((op.parameters ?? []).map((p: any) => [`${p.in}:${p.name}`, p]));
		op.parameters = [
			...names.map((name) => {
				const { value, key: entity } = pathValue(short, name, example);
				// Karya milik sendiri: id-nya dari karya yang baru dibuat, bukan karya orang lain
				if (!write && entity && !(entity === 'work.id' && short.startsWith('/karya/me'))) real.add(entity);
				return { name, in: 'path', required: true, description: PARAM_TITLE[name] ?? 'Id data terkait', schema: { type: 'string' }, example: String(value) };
			}),
			...Array.from(new Set([...Object.keys(query), ...Array.from(old.values()).filter((p) => p.in === 'query').map((p) => p.name)])).map((name) => {
				const before = old.get(`query:${name}`);
				const value = query[name];
				const entity = API_ENTITIES.find((e) => exampleId(e) === value);
				if (entity && !write) real.add(`${entity}.id`);
				if (value === EXAMPLE_TEXT['period.name'] && !write) real.add('period.name');
				return { name, in: 'query', description: PARAM_TITLE[name] ?? before?.description ?? 'Opsional', schema: before?.schema && before.schema.type !== 'string' ? before.schema : before?.schema?.enum ? before.schema : value === undefined ? { type: 'string' } : typeOf(value), ...(value === undefined ? {} : { example: value }) };
			}),
			...Object.entries(example.h ?? {}).map(([name, value]) => ({ name, in: 'header', schema: { type: 'string' }, example: value })),
		];
		if (!op.parameters.length) delete op.parameters;

		// Isi
		delete op.requestBody;
		if (example.f) {
			const files = Object.entries(example.f).filter(([, v]) => v === '@gambar' || v === '@berkas');
			const plain = Object.fromEntries(Object.entries(example.f).filter(([k]) => !files.some(([f]) => f === k)).map(([k, v]) => [k, typeof v === 'object' ? JSON.stringify(v) : String(v)]));
			op.requestBody = { content: { 'multipart/form-data': { schema: { type: 'object', properties: { ...Object.fromEntries(Object.entries(plain).map(([k, v]) => [k, { type: 'string', example: v }])), ...Object.fromEntries(files.map(([k, v]) => [k, { type: 'string', format: 'binary', description: v === '@gambar' ? 'Gambar. Dikosongkan = gambar contoh.' : 'Berkas PDF atau teks. Dikosongkan = berkas contoh.' }])) } } } } };
			if (files.length) op['x-berkas'] = Object.fromEntries(files.map(([k, v]) => [k, String(v).slice(1)]));
			else delete op['x-berkas'];
		} else if (example.b !== undefined) op.requestBody = { required: true, content: { 'application/json': { schema: typeOf(example.b), example: example.b } } };

		// Keterangan
		const ok = !example.harap || example.harap.some((s) => s < 300);
		const sure = !example.harap;
		op.tags = [tag];
		op.summary = title;
		op.description = [
			example.ket,
			`**Siapa:** ${guard.owner ? 'Owner' : WHO[persona]}${guard.permissions.length ? `, dengan izin ${guard.permissions.map((p) => `\`${p}\``).join(' atau ')}` : ''}.`,
			write && names.length && !example.asli && Object.keys(op.parameters ?? {}).length && op.parameters.some((p: any) => p.in === 'path' && /^0{16}|^contoh|^CONTOH/.test(p.example)) ? made ? 'Id di contoh ini sengaja kosong supaya data asli aman. Jalankan dulu endpoint **buat**-nya: id barunya langsung dipakai di sini. Atau tempel id lain.' : 'Id di contoh ini sengaja kosong supaya data asli aman. Tempel id dari endpoint daftarnya.' : '',
			!ok ? `Contohnya memang ditolak (${example.harap!.join(' atau ')}); isi dengan nilai yang benar untuk berhasil.` : !sure ? 'Balasannya mengikuti data yang ada sekarang.' : '',
		].filter(Boolean).join('\n\n');
		op.security = persona === 'umum' ? [] : [{ [tag === 'monitor' ? 'monitorKey' : persona === 'pembeli' ? 'pembeli' : persona === 'mahasiswa' ? 'mahasiswa' : 'pengurus']: [] }];
		if (tag === 'monitor') op.security = [{ monitorKey: [] }];
		op['x-siapa'] = persona;
		for (const [name, value] of Object.entries({ 'x-asli': real.size ? Array.from(real) : undefined, 'x-buat': example.buat, 'x-harap': example.harap, 'x-lewati': example.lewati, 'x-kode': found?.file })) {
			if (value === undefined) delete op[name];
			else op[name] = value;
		}

		// Balasan
		const got = responses[key];
		const good = String(got && got.status < 300 ? got.status : 200);
		const refs = Object.fromEntries(Object.entries<any>(op.responses ?? {}).filter(([, r]) => r.$ref));
		op.responses = {
			[good]: got && got.status < 300 && got.body !== undefined ? { description: 'Berhasil', content: typeof got.body === 'string' ? { [got.body]: {} } : { 'application/json': { schema: typeOf(got.body), example: got.body } } } : { description: 'Berhasil' },
			...refs,
			...(got && got.status >= 400 ? { [got.status]: { description: 'Balasan untuk contoh di atas', content: { 'application/json': { example: got.body } } } } : {}),
		};
	}
}
for (const key of rows.keys()) if (!seen.has(key)) problems.push(`${key}: ada di katalog, tidak ada di docs/openapi.json`);

doc.info.title = 'API HIMATIF ENCODER';
doc.info.description = [
	'Semua endpoint situs, dengan contoh yang bisa langsung dijalankan: buka satu endpoint, lalu tekan **Execute**.',
	'- **Masuk dulu** lewat tombol Login di situs ini (atau `POST /api/auth/login`). Sesinya otomatis dipakai di sini.',
	'- Endpoint **baca** memakai data yang benar-benar ada.',
	'- Endpoint **ubah dan hapus** memakai id kosong, jadi data asli aman. Setelah menjalankan endpoint **buat**, id barunya otomatis dipakai.',
	'- Tulisan `acak000` diganti huruf acak setiap kali dijalankan, supaya nama tidak kembar.',
	'- Komunitas memakai alamat yang sama dengan awalan `/api/c/{slug}/`.',
].join('\n');
delete doc.security;
doc.tags = Object.entries(CATALOG).map(([name, g]) => ({ name, description: g.tentang }));
doc.components.securitySchemes = {
	pengurus: { type: 'apiKey', in: 'cookie', name: 'authToken', description: 'Sesi pengurus. Terisi sendiri setelah masuk di situs.' },
	pembeli: { type: 'apiKey', in: 'cookie', name: 'buyerToken', description: 'Sesi pembeli atau pengunjung toko. Terisi sendiri.' },
	mahasiswa: { type: 'apiKey', in: 'cookie', name: 'studentToken', description: 'Sesi mahasiswa. Terisi sendiri setelah masuk di Ruang Mahasiswa.' },
	monitorKey: { type: 'http', scheme: 'bearer', description: 'Kunci pemantauan dari pengaturan server.' },
};
delete doc.components.schemas.GenericRequestBody;
delete doc.components.schemas.SuccessResponse;

const text = `${JSON.stringify(doc, null, 2)}\n`;

/** Daftar yang sama untuk dibaca di repo, tanpa membuka /api-docs. */
const LIST = 'docs/api/daftar-endpoint.md';
const table = [
	'# Daftar Endpoint',
	'',
	'> Dibuat otomatis oleh `npx tsx ops/openapi/build.mts`. Jangan diubah langsung: ubah `ops/openapi/catalog.mts`.',
	'',
	'Semua endpoint, siapa yang boleh memakai, dan letak kodenya. Contoh isi dan balasannya ada di `/api-docs` (`docs/openapi.json`). Aturan umum (komunitas, format balasan, galat) ada di [endpoints.md](endpoints.md).',
	...Object.entries(CATALOG).flatMap(([tag, group]) => ['', `## ${tag}`, '', group.tentang, '', '| Endpoint | Kegunaan | Siapa | Kode |', '|---|---|---|---|', ...group.isi.map(([route, title]) => {
		const [method, at] = route.split(' ');
		const full = at.startsWith('/api-docs') || at.startsWith('/thumb') ? at : `/api${at}`;
		const op = doc.paths[full]?.[method.toLowerCase()];
		const who = /\*\*Siapa:\*\* (.+?)\.(?:\n|$)/.exec(op?.description ?? '')?.[1] ?? '';
		return `| \`${method} ${full}\` | ${title} | ${who.replaceAll('|', '/')} | \`${op?.['x-kode'] ?? ''}\` |`;
	})]),
	'',
].join('\n');
if (problems.length) console.log(`PERLU DILENGKAPI:\n  ${problems.join('\n  ')}`);
if (process.argv.includes('--periksa')) {
	const now = (file: string) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n') : '');
	const same = now(FILE) === text && now(LIST) === table;
	console.log(same ? `docs/openapi.json sesuai katalog, ${seen.size} endpoint` : 'docs/openapi.json belum disusun ulang: npx tsx ops/openapi/build.mts');
	process.exit(same && !problems.length ? 0 : 1);
}
fs.writeFileSync(FILE, text);
fs.writeFileSync(LIST, table);
console.log(`${seen.size} endpoint ditulis, ${Object.keys(responses).length} punya balasan contoh, ${Math.round(text.length / 1024)} KB`);
process.exit(problems.length ? 1 : 0);
