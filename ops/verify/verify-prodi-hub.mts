/** Pembacaan sumber halaman Prodi, tanpa jaringan dan tanpa database. Jalankan: npx tsx ops/verify/verify-prodi-hub.mts */
import * as cheerio from 'cheerio';

process.env.DATABASE_URL ||= 'postgres://tidak@127.0.0.1:1/dipakai';
const res = await import('../../server/services/prodi-student-resources.ts');
const { mergeAccreditationLevel, parseCurriculumFromUrl } = await import('../../server/services/prodi-sync.ts');
const { readableSyncError } = await import('../../server/services/prodi-sync-error.ts');
const { buildDefaultStudentHub, latestKkmGuide, DEFAULT_STUDENT_PORTALS } = await import('../../shared/prodi-student-hub.ts');

let pass = 0;
let fail = 0;
const check = (name: string, ok: boolean, got?: unknown) => {
	if (ok) pass++;
	else fail++;
	console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` ${JSON.stringify(got)}`}`);
};

const thesis = cheerio.load(`<div class="thesis-card"><h3 class="subject-title">Seminar</h3><div class="meta-info"><span>KODE: 1565047</span> <span>BOBOT: 2 SKS</span></div>
<div class="prereq-box"><strong>Prasyarat:</strong> PKLI</div><div class="section-subtitle">Objectives (Tujuan)</div><ul><li>A</li><li>B</li></ul><div class="divider"></div>
<div class="section-subtitle">Activities (Aktivitas)</div><ul><li>C</li></ul></div>`);
const [card] = res.parseThesisCards(thesis);
check('kartu skripsi: kode, bobot, prasyarat', card.code === '1565047' && card.credits === '2 SKS' && card.prerequisite === 'PKLI', card);
check('kartu skripsi: tujuan dan kegiatan terpisah', card.objectives.length === 2 && card.activities.join() === 'C', card);

const steps = res.parseThesisSteps(cheerio.load(`<div class="flow-node">START</div><div class="flow-node"><div class="node-step">Langkah 1</div><p class="node-text">Daftar. Persyaratan:</p><ul><li>X</li><li>Y</li></ul></div>`));
check('langkah skripsi beserta syarat', steps.length === 1 && steps[0] === 'Daftar. Syarat: X; Y.', steps);

const pkl = cheerio.load(`<div class="pkl-card"><div class="pkl-card-title">PKL Guidelines</div><div class="tr-id">Panduan PKL</div><a id="a" href="#">Download PDF</a></div><a id="b" href="#">Buku Pedoman</a>`);
check('tombol unduh memakai nama kartunya', res.documentCardName(pkl, pkl('#a')) === 'Panduan PKL (PKL Guidelines)');
check('tautan bernama tetap memakai namanya', res.documentCardName(pkl, pkl('#b')) === 'Buku Pedoman');

const rows = res.parseCampusScholarships(cheerio.load('<table><tr><th>No</th></tr><tr><td>1</td><td>BI</td><td>1.188</td></tr><tr><td></td><td>Jumlah Keseluruhan</td><td>1947</td></tr></table>'));
check('daftar beasiswa kampus tanpa baris jumlah', rows.length === 1 && rows[0].total === 1188, rows);

const kept = res.keepManualFields({ intro: 'tulisan admin', templates: [1], manualFields: ['intro'] }, { intro: 'dari situs', templates: [1, 2] });
check('suntingan admin tidak ditimpa, sisanya diperbarui', kept.intro === 'tulisan admin' && kept.templates.length === 2 && kept.manualFields.join() === 'intro', kept);

const old = { title: 'S2', sourceUrl: 'u', groups: ['G'], items: [{ group: 'G', title: 'SK', downloadUrl: 'x', yearLabel: '', isPrimary: true }], lastSyncedAt: null, lastError: '' };
const merged = mergeAccreditationLevel({ title: 'S2', sourceUrl: 'u', lastSyncedAt: null, lastError: 'gagal' } as any, old as any);
check('akreditasi yang gagal dibaca tidak mengosongkan data dan alasannya tampil', merged.items.length === 1 && merged.lastError === 'gagal', merged);

const realFetch = globalThis.fetch;
globalThis.fetch = (async () => new Response('', { status: 404 })) as typeof fetch;
const s1 = await parseCurriculumFromUrl('https://contoh.test/curriculum-2024/', 's1').then(() => 'terisi', (e: Error) => e.message);
globalThis.fetch = realFetch;
check('halaman kurikulum S1 yang hilang tidak diganti data S2', /404/.test(s1), s1);

check('alasan gagal bisa dibaca', /sudah tidak ada/.test(readableSyncError(new Error('HTTP 404 for x'))) && /menolak/.test(readableSyncError('HTTP 403')) && /dihubungi/.test(readableSyncError(new Error('fetch failed'))));

const hub = buildDefaultStudentHub({
	portals: [{ label: 'lama', url: 'x', desc: '' }],
	guides: [{ id: 'skkm', title: 'lama', summary: '' }],
	pklHub: { intro: "/* 1. FONT */ .pkl-wrapper { font-family: 'Inter', sans-serif; margin: 40px auto; } @media (max-width: 600px) { .a { color: red; } } Cakupan PKL di prodi." },
	skripsiHub: { subjects: [{ name: 'A', code: '1' }, { name: 'A', code: '1' }] },
});
check('salinan daftar bawaan yang lama diganti yang terbaru', hub.portals.length === DEFAULT_STUDENT_PORTALS.length && hub.guides.some((g) => g.id === 'kkm'));
check('daftar yang disunting tetap dipakai', buildDefaultStudentHub({ portals: [], portalsCustom: true }).portals.length === 0);
check('sisa CSS di intro dibuang', hub.pklHub.intro === 'Cakupan PKL di prodi.', hub.pklHub.intro);
check('teks biasa dengan titik dan koma tidak ikut terbuang', buildDefaultStudentHub({ pklHub: { intro: 'Laporan A4, dijilid. Lihat pedoman: halaman 3.' } }).pklHub.intro === 'Laporan A4, dijilid. Lihat pedoman: halaman 3.');
check('mata kuliah ganda disatukan', hub.skripsiHub.subjects.length === 1);

const kkm = (title: string, publishedAt: string, url = 'https://contoh.test/a') => ({ title, url, publishedAt, category: 'kkm' });
check('buku panduan KKM terbaru dipilih', latestKkmGuide([kkm('Buku Panduan KKM 2026', '2025-10-01'), kkm('Buku Panduan KKM 2027', '2026-10-13'), kkm('Nilai KKM', '2026-12-01')])?.title === 'Buku Panduan KKM 2027');

const feed = (items: string[]) => `<rss><channel>${items.map((t, i) => `<item><title>${t}</title><link>https://contoh.test/${encodeURIComponent(t)}-${i}</link><pubDate>Tue, 01 Dec 2026 02:12:41 +0000</pubDate></item>`).join('')}</channel></rss>`;
globalThis.fetch = (async (input: any) => {
	const url = String(input);
	if (/paged=/.test(url)) return new Response(feed([]));
	if (/lp2m/.test(url)) return new Response(feed(['Pembagian Kelompok KKM Unggulan', 'Hibah Penelitian 2026']));
	if (/kemahasiswaan/.test(url)) return new Response('', { status: 403 });
	return new Response(feed([]));
}) as typeof fetch;
const warnings: string[] = [];
const news = await res.syncAnnouncementsFeed([{ title: 'Beasiswa lama', url: 'https://contoh.test/b', source: 'kemahasiswaan', publishedAt: '2026-11-01', category: 'beasiswa' }], warnings);
globalThis.fetch = realFetch;
check('KKM terpisah dari penelitian', news.find((n) => /KKM/.test(n.title))?.category === 'kkm' && news.find((n) => /Hibah/.test(n.title))?.category === 'penelitian', news);
check('sumber yang gagal memakai kabar sebelumnya dan dicatat', news.some((n) => n.title === 'Beasiswa lama') && warnings.some((w) => /Kemahasiswaan.*menolak/.test(w)), warnings);

console.log(`total=${pass + fail} pass=${pass} fail=${fail}`);
process.exit(fail ? 1 : 0);
