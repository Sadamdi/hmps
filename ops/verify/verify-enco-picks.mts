/** Rekomendasi Enco: alasan yang benar, sesuai minat, dan bergantian. Jalankan: npx tsx ops/verify/verify-enco-picks.mts */
import { PICK_KINDS, PICK_REASONS, type MascotPick } from '../../shared/mascot-picks.ts';

const store = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
process.env.DATABASE_URL ||= 'postgres://tidak@127.0.0.1:1/dipakai';
const { reasonsFor } = await import('../../server/services/mascot-picks.ts');
const client = await import('../../client/src/revamp/mascot/picks.ts');

let pass = 0;
let fail = 0;
const check = (name: string, ok: boolean, got?: unknown) => {
	if (ok) pass++;
	else fail++;
	console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` ${JSON.stringify(got)}`}`);
};

const DAY = 86_400_000;
const now = Date.now();
const raw = (kind: any, id: string, days: number, extra = {}) => ({ id, kind, title: `Judul ${id}`, href: `/${kind}/${id}`, keys: [id], at: new Date(now - days * DAY), tags: [], complete: true, ...extra });
const news = Array.from({ length: 10 }, (_, i) => raw('news', `n${i}`, i === 0 ? 3 : 100 + i));
const reads = new Map(news.map((n, i) => [n.id, i === 1 ? { recent: 90, before: 70 } : i === 2 ? { recent: 40, before: 12 } : i === 9 ? { recent: 1, before: 1 } : { recent: 20, before: 20 }]));
const events = [raw('event', 'jalan', 1, { end: new Date(now + DAY) }), raw('event', 'nanti', -5, { end: new Date(now + 5 * DAY) }), raw('event', 'lalu', 40, { end: new Date(now - 39 * DAY) })];
const out = reasonsFor([...news, ...events] as any, reads);
const of = (id: string) => out.find((p) => p.id.endsWith(`-${id}`))!.reasons;
check('baru', of('n0').join() === 'new', of('n0'));
check('populer', of('n1').includes('popular') && !of('n1').includes('rising'), of('n1'));
check('naik daun dibanding yang lain', of('n2').includes('rising'), of('n2'));
check('jarang dilirik', of('n9').join() === 'hidden', of('n9'));
check('isi biasa tidak diberi alasan', of('n5').length === 0, of('n5'));
check('event berlangsung, segera, dan lewat', of('jalan').includes('live') && of('nanti').join() === 'soon' && !of('lalu').some((r) => r === 'live' || r === 'soon'), [of('jalan'), of('nanti'), of('lalu')]);

const suggest = { enabled: true, dashboard: true, pace: 'normal' as const, kinds: [...PICK_KINDS], reasons: [...PICK_REASONS] };
const many: MascotPick[] = PICK_KINDS.flatMap((kind) => Array.from({ length: 8 }, (_, i) => ({ id: `${kind}-${i}`, kind, title: `${kind} ${i}`, href: `/${kind}/${kind}-judul-${i}`, reasons: kind === 'event' ? (i ? [] : ['soon']) : [(['new', 'rising', 'popular', 'hidden'] as const)[i % 4]], tags: i < 4 ? ['robotik'] : ['desain'], at: new Date(now + (kind === 'event' ? 3 : -20) * DAY).toISOString() })));
const run = (n: number, path = '/', topic = 'general', s = suggest) => Array.from({ length: n }, () => {
	const found = client.nextPick({ picks: many, suggest: s, path, topic })!;
	if (found) client.markTold(found.pick.id, found.pick.kind, found.reason);
	return found;
});
const first = run(12);
check('dua belas saran pertama semuanya berbeda', new Set(first.map((f) => f.pick.id)).size === 12, first.map((f) => f.pick.id));
check('semua jenis kebagian', new Set(first.map((f) => f.pick.kind)).size === PICK_KINDS.length, first.map((f) => f.pick.kind));
check('jenis yang sama tidak beruntun tiga kali', !first.some((f, i) => i > 1 && f.pick.kind === first[i - 1].pick.kind && f.pick.kind === first[i - 2].pick.kind), first.map((f) => f.pick.kind));
check('alasannya beragam', new Set(first.map((f) => f.reason)).size >= 3, first.map((f) => f.reason));

for (const i of [0, 1, 2]) client.learn(many, `/work/work-judul-${i}`, 'works');
const liked = run(10);
check('yang sudah dibuka tidak ditawarkan', !liked.some((f) => /^work-[012]$/.test(f.pick.id)), liked.map((f) => f.pick.id));
check('minat berpengaruh', liked.filter((f) => f.pick.tags.includes('robotik')).length >= 6, liked.map((f) => f.pick.id));
check('halaman yang sedang dibuka tidak ditawarkan', !run(6, '/news/news-judul-3', 'news').some((f) => f.pick.id === 'news-3'));
check('jenis yang dimatikan tidak muncul', run(8, '/', 'general', { ...suggest, kinds: ['product'] }).every((f) => f.pick.kind === 'product'));
check('semua alasan dimatikan: hanya yang sesuai minat', run(6, '/', 'general', { ...suggest, reasons: [] }).every((f) => !f || f.reason === 'taste'));

const line = client.pickNews({ pick: { ...many[8], title: 'Seminar Nasional: Teknologi' }, reason: 'soon' }, '/encoderstore');
check('kalimat lengkap tanpa sisa penanda', !/[{}]/.test(line.teks) && /3 hari lagi/.test(line.teks) && line.papan?.[0] === 'H-3', line);
check('produk memakai alamat toko', client.pickNews({ pick: { ...many[32], href: 'kaos' }, reason: 'hidden' }, '/encoderstore').href === '/encoderstore/kaos');
console.log(`total=${pass + fail} pass=${pass} fail=${fail}`);
process.exit(fail ? 1 : 0);
