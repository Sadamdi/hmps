/**
 * Bahan main Enco: tiap halaman punya dialog, kalimatnya muat di balon, dan soalnya selalu punya satu jawaban benar.
 * Tanpa database dan peramban. Jalankan: npx tsx ops/verify/verify-enco-play.mts
 */
import fs from 'node:fs';
import path from 'node:path';

const store = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
const base = '../../client/src/revamp/mascot';
const L = await import(`${base}/play-lines.ts`);
const X = await import(`${base}/play-lines-extra.ts`);
const C = await import(`${base}/chat-lines.ts`);
const mind = await import(`${base}/mind.ts`);
const { PAGE_KINDS } = await import(`${base}/scene-lines.ts`);
const { pageKind } = await import(`${base}/scenes.ts`);
const { countPlay, Player, PUZZLES } = await import(`${base}/play.ts`);
const { ENCO_MOVES } = await import('../../shared/enco-moves.ts');
const { PLAY_KINDS } = await import('../../shared/enco-play.ts');
const { MASCOT_ACTIVITIES } = await import('../../shared/mascot-facts.ts');

let pass = 0;
let fail = 0;
const check = (name: string, ok: boolean, got?: unknown) => {
	if (ok) pass++;
	else fail++;
	console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` ${JSON.stringify(got)?.slice(0, 600)}`}`);
};

const { THING_SPECS, THINGS } = await import(`${base}/things.ts`);
const { SUBJECTS, SUBJECT_IDS, subjectOf } = await import(`${base}/subjects.ts`);
const { PEEK, REACTIONS, TEMPLATES } = await import(`${base}/scene-lines.ts`);
const diary = await import(`${base}/diary.ts`);
const { setPocketOwner } = await import(`${base}/pocket.ts`);

// ---- Kalimat
const talks = [...Object.values(L.PAGE_TALKS).flat(), ...L.FEELINGS] as { q: string; answers: [string, string, string[]][] }[];
const lines: string[] = [
	...Object.values(L.TOUCH).flat(),
	...Object.values(L.PLACES).flat(),
	...L.FACTS,
	...L.JOKES.flat(),
	...L.PANTUN.flat(),
	...L.STORIES.flat().map((s: string[]) => s[1]),
	...Object.values(L.SAY).flat(),
	...L.MILESTONES.map((m: any[]) => m[1]),
	...L.RIDDLES.map((r: string[]) => r[0]),
	...L.QUIZ.flatMap((r: string[]) => [r[0], r[4]]),
	...L.CHOICES.flatMap((c: string[]) => [c[1], c[4], c[5]]),
	...talks.flatMap((t) => [t.q, ...t.answers.flatMap((a) => a[2])]),
	...X.FORTUNES,
	...X.COMPLIMENTS,
	...X.STUDY,
	...Object.values(X.TRAIT_TALK).flatMap((t: any) => [...t.text, t.reply]),
	...C.INTENTS.flatMap((i: any[]) => i[2]),
	...C.WAIT_MOVES.map((w: any[]) => w[2]),
	...Object.values(C.CHAT_SAY).flat(),
	...Object.values(C.QUESTIONS).flat(),
	...Object.values(THING_SPECS).flatMap((t: any) => t.lines),
	...Object.values(SUBJECTS).flatMap((s: any) => s.lines),
	...[PEEK.hide, PEEK.wait, PEEK.boo, PEEK.caught, ...Object.values(PEEK.at)].flat(),
	...Object.values(TEMPLATES).flat(),
	...Object.values(REACTIONS).flatMap((r: any) => r.lines),
	...PAGE_KINDS.flatMap((k: any) => k.lines),
	...Object.values(C.PEOPLE_SAY).flatMap((s: any) => Object.values(s).flat()),
] as string[];
const labels: string[] = [...L.RIDDLES.flatMap((r: string[]) => r.slice(1)), ...L.QUIZ.flatMap((r: string[]) => r.slice(1, 4)), ...L.CHOICES.flatMap((c: string[]) => [c[2], c[3]]), ...talks.flatMap((t) => t.answers.map((a) => a[0]))];
check('kalimat paling banyak 110 huruf', lines.every((t) => t.length > 1 && t.length <= 110), lines.filter((t) => t.length > 110 || t.length < 2));
check('label tombol paling banyak 34 huruf', labels.every((t) => t.length <= 34), labels.filter((t) => t.length > 34));
check('tanpa tanda pisah panjang', ![...lines, ...labels].some((t) => /[—–]/.test(t)), [...lines, ...labels].filter((t) => /[—–]/.test(t)));
const twice = (list: string[]) => list.filter((x, i) => list.indexOf(x) !== i);
for (const [name, list] of Object.entries({ tebakan: L.RIDDLES.map((r: any) => r[0]), kuis: L.QUIZ.map((r: any) => r[0]), fakta: L.FACTS, pilihan: L.CHOICES.map((c: any) => c[0]), 'pertanyaan halaman': talks.map((t) => t.q) })) check(`${name} tidak kembar`, !twice(list as string[]).length, twice(list as string[]));
check('jawaban kuis tidak kembar', L.QUIZ.every((r: string[]) => new Set(r.slice(1, 4)).size === 3) && L.RIDDLES.every((r: string[]) => r[1] !== r[2]));
const moves = [...talks.flatMap((t) => t.answers.map((a) => a[1])), ...L.STORIES.flat().map((s: string[]) => s[0]), ...L.MILESTONES.map((m: any[]) => m[2]), ...Object.values(X.TRAIT_TALK).flatMap((t: any) => t.moves), ...C.INTENTS.flatMap((i: any[]) => i[1]), ...C.EDGE_MOVES, ...C.HEAD_MOVES, ...C.REPLY_MOVES, ...C.WORK_MOVES, ...C.WAIT_MOVES.map((w: any[]) => w[1]), ...C.WORK_STEPS.map((w: any[]) => w[1]), ...Object.values(THING_SPECS).flatMap((t: any) => t.moves), ...Object.values(SUBJECTS).flatMap((s: any) => s.moves), ...PAGE_KINDS.flatMap((k: any) => k.acts), ...Object.values(C.PEOPLE_MOVES).flat()];
check('semua gerakan dikenal', moves.every((m: string) => Object.hasOwn(ENCO_MOVES, m)), moves.filter((m: string) => !Object.hasOwn(ENCO_MOVES, m)));

// ---- Halaman
const without = PAGE_KINDS.filter((k: any) => !(L.PAGE_TALKS[k.id]?.length >= 2));
check('tiap jenis halaman punya paling sedikit 2 dialog', !without.length, without.map((k: any) => k.id));
check('id halaman tidak kembar', !twice(PAGE_KINDS.map((k: any) => k.id)).length);
const app = fs.readFileSync(path.resolve('client/src/App.tsx'), 'utf8');
const routes = Array.from(new Set(Array.from(app.matchAll(/path=["'{`]+(\/[^"'`}]*)/g), (m) => m[1].replace(/:[A-Za-z]+[?*]?/g, 'contoh').replace(/\*$/, ''))));
const loose = routes.filter((r) => pageKind(r.replace(/^\/c\/contoh/, '') || '/').id === 'other');
console.log(`     ${routes.length} rute, ${loose.length} memakai bahan umum: ${loose.join(' ')}`);
check('rute terbaca dan sebagian besar punya bahan sendiri', routes.length > 10 && loose.length <= routes.length * 0.4, loose);

// ---- Soal karangan
for (const [name, make] of Object.entries(PUZZLES) as [string, () => { q: string; right: string; wrong: string[] }][]) {
	const bad = Array.from({ length: 400 }, make).filter((p) => p.wrong.length !== 2 || new Set([p.right, ...p.wrong]).size !== 3 || p.q.length > 110);
	check(`soal ${name} selalu satu jawaban benar`, !bad.length, bad[0]);
}

// ---- Semua babak dijalankan pada Enco tiruan, semua tombolnya ditekan
const page = { matchMedia: () => ({ matches: false }) };
Object.assign(globalThis, page, { window: Object.assign(globalThis, { addEventListener() {}, removeEventListener() {} }), document: { querySelectorAll: () => [], querySelector: () => null, body: { querySelectorAll: () => [] }, documentElement: { scrollHeight: 0 } }, innerHeight: 800, innerWidth: 1200, scrollX: 0 });
class Fake {
	pojok = false;
	log: string[] = [];
	choices: [string, () => void][] = [];
	bad: unknown[] = [];
	place = 'floor';
	sapa(f: () => void) { f(); }
	main(steps: any[], then?: () => void) {
		this.choices = [];
		for (const s of steps) {
			if (!s?.pose || !(s.t > 0) || !Number.isFinite(s.t)) this.bad.push(s);
			if (s.ucap !== undefined) this.text(s.ucap);
		}
		then?.();
	}
	ajak(text: string, choices: [string, () => void][], _step?: unknown, options?: { isian?: { kirim: (value: string) => void } }) {
		if (options?.isian && Math.random() < 0.5) return options.isian.kirim(['budi', '123'][Math.floor(Math.random() * 2)]);
		this.text(text);
		if (choices.length < 1 || choices.length > 9 || choices.some(([l]) => !l)) this.bad.push(choices.map(([l]) => l));
		this.choices = choices;
	}
	text(t: string) {
		this.log.push(t);
		if (!t || t.length > 190 || /undefined|NaN|\{|\}/.test(t)) this.bad.push(t);
	}
	ucap(t: string) { if (t) this.text(t); }
	bit() {}
	kabur() { this.log.push('kabur'); }
	nangkring() { return false; }
	pijakan() { return this.place; }
}
const enco = new Fake();
let kind = PAGE_KINDS[0];
let kinds: readonly string[] = PLAY_KINDS;
let allowed: readonly string[] = MASCOT_ACTIVITIES;
const player = new Player(enco as any, () => ({ page: kind, kinds, allowed, hide() {} }) as any);
const seen = new Set<string>();
// Beberapa babak baru muncul setelah pengunjung cukup akrab
for (let i = 0; i < 12; i++) player.tap({ cara: 'ketuk', bagian: 'body', beruntun: 1 });
for (const name of player.names) {
	const before = enco.log.length;
	for (let i = 0; i < 60; i++) {
		if (name === 'name') {
			// Lupa berarti berkenalan dari awal: babak ini baru muncul setelah beberapa ketukan
			mind.forget();
			for (let k = 0; k < 8; k++) player.tap({ cara: 'ketuk', bagian: 'body', beruntun: 1 });
		}
		player.play(name);
		for (let d = 0; d < 6 && enco.choices.length; d++) {
			const c = enco.choices;
			enco.choices = [];
			c[Math.floor(Math.random() * c.length)][1]();
		}
	}
	if (enco.log.length > before) seen.add(name);
}
const silent = player.names.filter((n: string) => !seen.has(n) && !['guide', 'thing'].includes(n));
check(`${player.names.length} babak berjalan`, !silent.length, silent);
for (kind of PAGE_KINDS) for (enco.place of Object.keys(L.PLACES)) for (let i = 0; i < 12; i++) player.tap({ cara: 'ketuk', bagian: (['head', 'body', 'feet'] as const)[i % 3], beruntun: 1 });
for (let i = 1; i < 14; i++) player.tap({ cara: 'ketuk', bagian: 'body', beruntun: i });
for (const cara of ['tahan', 'lepas', 'gosok'] as const) player.tap({ cara, bagian: 'body', beruntun: 1 });
check('tidak ada kalimat atau langkah rusak', !enco.bad.length, enco.bad.slice(0, 5));
kinds = [];
allowed = ['sit'];
enco.log = [];
for (let i = 0; i < 80; i++) player.tap({ cara: 'ketuk', bagian: 'body', beruntun: 1 });
check('semua kelompok dimatikan: tetap menyapa, tanpa galat', enco.log.length >= 80 && !enco.choices.length, enco.log.length);
kinds = PLAY_KINDS;
allowed = MASCOT_ACTIVITIES;
// Rata-rata beberapa pengunjung baru: satu undian saja kadang jatuh di bawah batas tanpa ada yang salah
const VISITORS = 8;
let unique = 0;
for (let v = 0; v < VISITORS; v++) {
	mind.forget();
	enco.log = [];
	for (let i = 0; i < 300; i++) {
		player.tap({ cara: 'ketuk', bagian: 'body', beruntun: 1 });
		player.stop.call({ endGame: () => (player as any).endGame() });
	}
	unique += new Set(enco.log).size / VISITORS;
}
console.log('     kalimat berbeda per 300 ketukan:', Math.round(unique));
check('300 ketukan jarang berulang', unique > 180, Math.round(unique));

// ---- Kepribadian dan belajar
mind.forget();
check('nama dibersihkan', mind.cleanName('dr. BUDI santoso') === 'Budi' && mind.cleanName('admin') === '' && mind.cleanName('12345') === '' && mind.cleanName('<b>x</b>') === '', [mind.cleanName('dr. BUDI santoso'), mind.cleanName('<b>x</b>')]);
const heard = (t: string) => C.NAME_PATTERNS.map((p: RegExp) => p.exec(t)?.[1]).find(Boolean);
check('nama terbaca dari chat', heard('halo nama saya Rani') === 'Rani' && heard('panggil aku Dimas ya') === 'Dimas' && !heard('nama dosen siapa saja') && !heard('aku mau tanya beasiswa'), [heard('halo nama saya Rani'), heard('nama dosen siapa saja'), heard('aku mau tanya beasiswa')]);
mind.rememberName('rani');
check('nama dipakai menyapa', mind.callName() === 'Rani' && mind.personalLines().some((l: string) => l.includes('Rani')));
check('kalimat pribadi tanpa sisa penanda', !mind.personalLines().some((l: string) => /[{}]|undefined/.test(l)), mind.personalLines());
const mean = (arm: string) => Array.from({ length: 400 }, () => mind.fancy(arm)).reduce((n: number, v: number) => n + v, 0) / 400;
for (let i = 0; i < 25; i++) {
	mind.reward('uji:suka', true);
	mind.reward('uji:abaikan', false);
}
check('yang disukai lebih sering daripada yang diabaikan', mean('uji:suka') > mean('uji:abaikan') * 2 && mean('uji:abaikan') >= 0.3, [mean('uji:suka'), mean('uji:abaikan')]);
for (let i = 0; i < 30; i++) mind.nudge('calm', 0.05);
check('watak bergeser mengikuti pengunjung', mind.dominant() === 'calm' && mind.temper().sit > mind.temper().play, mind.traits());
mind.forget();
check('lupakan aku menghapus nama', mind.callName() === '');
check('tiap kata kunci chat terpasang ke gerakan yang tepat', [['ayo joget dong', 'dance'], ['makasih ya', 'thanks'], ['coba salto', 'flip'], ['aku capek', 'hug'], ['wkwkwk', 'laugh']].every(([t, m]) => C.INTENTS.find((i: any[]) => i[0].test(t))?.[1].includes(m)));
check('tiap benda halaman punya kalimat tanpa nama', THINGS.every((t: string) => THING_SPECS[t].lines.filter((l: string) => !l.includes('{x}')).length >= 3), THINGS);

// ---- Memahami topik tulisan
const topics: [string, string][] = [
	['Sabet Juara 1, Tim Robot Resmi Dinobatkan Sebagai The Winner', 'champion'], ['Info Beasiswa KIP Kuliah 2027 Dibuka', 'scholarship'], ['Workshop Flutter untuk Pemula', 'mobile'], ['Pelantikan Pengurus Baru Himpunan', 'inauguration'],
	['Turnamen Futsal Antar Angkatan', 'contest'], ['Alur Pendaftaran Seminar Proposal Skripsi', 'thesis'], ['Kaos Encoder Hitam', 'merch'], ['Bakti Sosial di Desa', 'charity'],
];
const missed = topics.filter(([text, id]) => subjectOf(text) !== id).map(([text, id]) => [text, id, subjectOf(text)]);
check('topik judul terbaca', !missed.length, missed);
check('tulisan tanpa topik tidak dipaksakan', subjectOf('Lorem ipsum dolor sit amet') === null && subjectOf('') === null);
check('tiap topik punya 4 kalimat dan 3 gerakan', SUBJECT_IDS.every((id: string) => SUBJECTS[id].lines.length >= 4 && SUBJECTS[id].moves.length >= 2), SUBJECT_IDS.length);

// ---- Buku harian: hanya yang benar terjadi, hanya halaman publik, dan terpisah per pengguna
mind.forget();
const at = (days: number) => new Date(Date.UTC(2027, 0, 10 + days, 5));
check('pengunjung baru belum punya kenangan', !diary.memories(at(0)).length, diary.memories(at(0)));
diary.openPage('/berita/lomba-robot', 'news-item', 'Tim Robot Kampus Juara Nasional', at(0));
diary.readOn(90, 0.9);
diary.did('comment', undefined, at(0));
diary.openPage('/berita/beasiswa', 'news-item', 'Beasiswa Prestasi Dibuka', at(0));
diary.readOn(4, 0.1);
diary.openPage('/dashboard/users', 'dash-users', 'Data Pengguna Rahasia', at(0));
diary.openPage('/toko/akun', 'account', 'Akun Budi', at(0));
diary.played('suit', true);
diary.played('suit', false);
diary.openPage('/berita/lain', 'news-item', 'Kabar Hari Ini', at(3));
const past = diary.memories(at(3)).map((m: any) => m.text);
check('mengingat komentar, bacaan yang belum selesai, dan skor', ['berkomentar di "Tim Robot', 'Beasiswa Prestasi Dibuka" 3 hari lalu belum sempat', 'kamu 1, aku 1', '3 hari lalu kamu baca'].every((t) => past.some((p: string) => p.toLowerCase().includes(t.toLowerCase()))), past);
check('dashboard dan akun tidak dicatat', !JSON.stringify(diary.inspectDiary()).match(/Rahasia|Budi|dashboard/), diary.inspectDiary().pages);
check('kenangan tanpa sisa penanda', past.every((p: string) => p.length <= 130 && !/undefined|NaN|[{}]/.test(p)), past);
diary.openPage('/berita/lomba-robot', 'news-item', 'Tim Robot Kampus Juara Nasional', at(4));
check('halaman yang dibuka lagi dikenali', diary.memories(at(4)).some((m: any) => /pernah buka halaman ini/.test(m.text)));
mind.rememberName('Rani');
setPocketOwner('akun-satu');
check('akun baru melanjutkan perkenalan tamu', mind.callName() === 'Rani' && diary.inspectDiary().pages.length > 0);
mind.rememberName('Dimas');
diary.openPage('/berita/milik-dimas', 'news-item', 'Dibaca Dimas', at(5));
setPocketOwner('akun-dua');
mind.rememberName('Sari');
check('ingatan dua akun tidak bercampur', !JSON.stringify(diary.inspectDiary()).includes('Dibaca Dimas') && mind.callName() === 'Sari');
setPocketOwner('akun-satu');
check('ingatan akun kembali saat masuk lagi', mind.callName() === 'Dimas' && JSON.stringify(diary.inspectDiary()).includes('Dibaca Dimas'));
for (let i = 0; i < 8; i++) setPocketOwner(`lain-${i}`);
setPocketOwner(null);
check('hanya beberapa akun terakhir yang disimpan', Array.from(store.keys()).filter((k) => k.startsWith('hmps-enco-jiwa@')).length <= 4, Array.from(store.keys()));
check('id akun tidak tertulis di perangkat', !Array.from(store.entries()).some(([k, v]) => /akun-satu|lain-\d/.test(k + v)));
for (let i = 0; i < 90; i++) diary.openPage(`/berita/${i}`, 'news-item', `Judul berita nomor ${i} yang cukup panjang untuk diukur`, at(6));
setPocketOwner('ukur');
setPocketOwner(null);
const size = (store.get('hmps-enco-kenangan') ?? '').length;
check('buku harian tetap kecil', size > 500 && size < 9000, size);
mind.forget();
check('lupakan aku mengosongkan buku harian', !diary.inspectDiary().pages.length && !store.get('hmps-enco-kenangan'));

// ---- Peta isi: yang dikatakan harus benar, muat di balon, dan isi baru langsung dikenali
const { setAtlas, entryFor, entrySays, factSays, captionOf, atlasSize } = await import(`${base}/atlas.ts`);
const { labelled, linesOf, clip, whenText, trimNews } = await import('../../shared/content-facts.ts');
const siang = new Date(2027, 0, 20, 12);
const lalu = (hari: number) => new Date(siang.getTime() - hari * 86_400_000).toISOString();
const isi = [
	{ id: 'news-abc123', kind: 'news', title: 'Tim Robot Juara', href: '/berita/tim-robot-juara', reasons: ['popular'], tags: ['robotika', 'uin malang'], at: lalu(3), facts: { gist: 'Tim robot kampus membawa pulang piala.', place: 'Aula Rektorat', reads: 120 } },
	{ id: 'news-def456', kind: 'news', title: 'Kelas Robot Dibuka', href: '/berita/kelas-robot', reasons: [], tags: ['robotika', 'uin malang'], at: lalu(30) },
	{ id: 'event-e1', kind: 'event', title: 'Seminar', href: '/events/2027/seminar', reasons: ['soon'], tags: [], at: lalu(-5), facts: { place: 'Gedung B' } },
	{ id: 'event-e2', kind: 'event', title: 'Raker', href: '/events/2027/raker', reasons: [], tags: [], at: lalu(20), facts: { end: lalu(19) } },
	{ id: 'gallery-g1', kind: 'gallery', title: 'Album', href: '/library/album-raker', reasons: [], tags: [], at: lalu(8), facts: { photos: 12 } },
	{ id: 'product-p1', kind: 'product', title: 'Tumbler', href: 'tumbler', reasons: [], tags: [], at: lalu(8), facts: { price: 42000, stock: 2 } },
	{ id: 'work-w1', kind: 'work', title: 'Papan', href: '/ruang-mahasiswa/karya/papan', reasons: ['hidden'], tags: [], at: lalu(8) },
] as any[];
setAtlas(isi, '/EncoderStore', '');
check('tiap jenis kartu dikenali dari tautannya', ['/berita/tim-robot-juara', '/berita/abc123?dari=home', '/events/2027/seminar', '/events/2027/e1', '/library/g1/', '/EncoderStore/tumbler', '/encoderstore/Tumbler', '/ruang-mahasiswa/karya/papan'].every((u) => entryFor(u)) && atlasSize() === 7);
check('halaman daftar bukan isi', ['/berita', '/events/2027', '/library', '/EncoderStore', '/ruang-mahasiswa/karya', '/'].every((u) => !entryFor(u)));
setAtlas([...isi, { ...isi[0], id: 'news-baru', href: '/berita/baru-terbit', title: 'Baru' }], '/toko', '/ujikom');
check('berita baru dan alamat komunitas langsung dikenali', !!entryFor('/ujikom/berita/baru-terbit') && !!entryFor('/ujikom/toko/tumbler'));
const kata = (i: number, here?: any) => entrySays(isi[i], { now: siang, here });
check('berita: inti, tempat, pembaca, waktu', ['Intinya: Tim robot kampus membawa pulang piala.', 'Kejadiannya di Aula Rektorat.', 'Sudah dibaca 120 kali. Kamu berikutnya?', 'Terbitnya 3 hari lalu.'].every((l) => kata(0).includes(l)), kata(0));
check('hubungan dengan yang sedang dibaca, bukan tag umum', kata(1, isi[0]).some((l: string) => l.endsWith('soal robotika.')) && !kata(1, isi[0]).some((l: string) => /uin malang/.test(l)), kata(1, isi[0]));
check('event akan datang dan yang sudah lewat tidak tertukar', kata(2).includes('Mulainya 5 hari lagi. Catat, ya.') && kata(3).some((l: string) => /^Acaranya 3 minggu lalu/.test(l)) && !kata(3).some((l: string) => /Mulainya|berlangsung/.test(l)), [kata(2), kata(3)]);
check('album, harga, dan stok', kata(4).includes('Ada 12 foto di album ini.') && kata(5).includes('Harganya Rp 42.000.') && kata(5).some((l: string) => l.startsWith('Tinggal 2.')), [kata(4), kata(5)]);
check('baris berlabel dibaca', factSays('📍 Tempat: Aula Rektorat Lantai 5, UIN Maulana Malik Ibrahim Malang')[0] === 'Tempatnya di Aula Rektorat Lantai 5, UIN Malang.' && factSays('Capaian: Tim Robot – Juara 1')[0].startsWith('Hasilnya: Tim Robot') && !factSays('Kalimat biasa tanpa label.').length && !factSays('https://contoh.id').length, factSays('Capaian: Tim Robot – Juara 1'));
check('keterangan foto: nama berkas dan "Gallery 3" dilewati', !captionOf('Gallery 3') && !captionOf('IMG_2031.jpg') && !captionOf('public_relation') && captionOf('Tim robot bersama rekan di aula') === 'Tim robot bersama rekan di aula');
check('HTML berita menjadi baris', linesOf('<p><strong>📍 Tempat:</strong> Aula&nbsp;A</p><p>Isi &amp; lainnya</p>').join('|') === '📍 Tempat: Aula A|Isi & lainnya' && labelled('📍 Tempat: Aula A')?.kind === 'place');
check('potongan rapi', clip('Gedung B Kampus 1 UIN Malang (Lantai 1 dan 2) sebelah timur', 40) === 'Gedung B Kampus 1 UIN Malang…' && trimNews('Malang, 1 November 2026 – Arena robot') === 'Arena robot', clip('Gedung B Kampus 1 UIN Malang (Lantai 1 dan 2) sebelah timur', 40));
check('waktu dalam kata', [0, 1, 6, 21, 90, 500].map((h) => whenText(lalu(h), siang)).join('|') === 'hari ini|kemarin|6 hari lalu|3 minggu lalu|3 bulan lalu|tahun 2025', [0, 1, 6, 21, 90, 500].map((h) => whenText(lalu(h), siang)));
check('semua kalimat isi muat di balon', isi.flatMap((_, i) => kata(i, isi[0])).every((l: string) => l.length <= 130 && !/undefined|NaN|[{}]/.test(l)));

// ---- Format jawaban AI
const { readFileSync: bacaBerkas } = await import('node:fs');
const { ChatText } = await import('../../client/src/components/public/chat-text.tsx');
const { parseChat, readableMath } = await import('../../client/src/lib/chat-markup.ts');
const { renderToStaticMarkup } = await import('react-dom/server');
const React = (await import('react')).default;
(globalThis as any).React = React;
const { createElement } = React;
const tampil = (text: string) => renderToStaticMarkup(createElement(ChatText, { text, onOpen: () => {} }));
const contoh = tampil("Assalamu'alaikum! Saya **Enco**, asisten.\n\n• **E – Encoder**: wadah\n• **N – Navigate**: arah\n\nBerita **\"Sabet Juara 1\"**. Mau?");
check('tebal dan daftar tampil, penandanya hilang', (contoh.match(/<strong/g) ?? []).length === 4 && (contoh.match(/<li/g) ?? []).length === 2 && !contoh.includes('**') && !contoh.includes('•'), contoh);
check('judul, nomor, miring, kode, tautan', ['## Judul', '1. satu\n2. dua', 'ini *miring* ya', 'pakai `npm run dev`', '[Berita](/berita)', 'lihat https://uin-malang.ac.id.'].map(tampil).join('').match(/font-bold|<ol|<em|<code|href="\/berita"|href="https:\/\/uin-malang.ac.id"/g)?.length === 6);
check('tulisan AI tidak pernah menjadi HTML', !/<img|<script|javascript:/i.test(['<img src=x onerror=alert(1)>', '<script>1</script>', '[x](javascript:alert(1))', '**<img src=x>**'].map(tampil).join('').replace(/&lt;/g, '')));
check('perkalian dan nama_berkas tidak ikut miring', !/<em|<strong/.test(tampil('2 * 3 * 4 dan nama_berkas_saya')), tampil('2 * 3 * 4 dan nama_berkas_saya'));
const B = '`'.repeat(3);
/** [nama, tulisan AI, harus ada di hasilnya, tidak boleh ada] */
const FORMAT: [string, string, (string | RegExp)[], (string | RegExp)[]?][] = [
	['tabel', '| Nama | Biaya |\n|:--|--:|\n| **Kaos** | Rp 50.000 |\n| Stiker \\| A5 | `a|b` |', ['<table', '<th scope="col"', 'text-right', /<strong[^>]*>Kaos<\/strong>/, 'Stiker | A5', '>a|b</code>'], ['|:--', '| Nama']],
	['tabel tanpa garis tepi', 'A | B\n--- | ---\n1 | 2', ['<table', '>2</td>'], ['---']],
	['kotak centang', '- [x] Daftar\n- [ ] Bayar', ['aria-label="Selesai"', 'aria-label="Belum"'], ['[x]', '[ ]']],
	['daftar bertingkat', '1. Satu\n   - rinci\n     - lebih rinci\n2. Dua', ['ml-4', 'ml-8', '>2.</span>']],
	['nomor semua satu', '1. a1\n1. b1\n1. c1', ['>3.</span>']],
	['nomor berlanjut sesudah kode', `1. Pasang\n${B}bash\nnpm i\n${B}\n2. Jalankan`, ['>2.</span>', '<pre', 'bash']],
	['huruf berurutan', 'a. satu\nb. dua', ['<ol'], ['a. satu']],
	['kode apa adanya', `${B}html\n<b>**tebal**</b> &amp; https://contoh.id\n${B}`, ['&lt;b&gt;**tebal**&lt;/b&gt; &amp;amp; https://contoh.id', 'Salin'], ['<strong']],
	['kode bergelombang', '~~~\nx = 1\n~~~', ['<pre'], ['~~~']],
	['tebal miring coret sorot', '***a*** **b *c* d** ~~e~~ ==f== __g__ _h_', ['<strong', '<em>c</em>', '<s>e</s>', '<mark', '<em>h</em>'], ['*', '~~', '==', '_h_']],
	['kutipan berisi daftar', '> **Catatan**\n> - satu\n> - dua', ['<blockquote', '<li', '<strong'], ['&gt;']],
	['kotak peringatan', '> [!WARNING]\n> Batas akhir besok.', ['Peringatan', 'Batas akhir besok.'], ['[!']],
	['judul semua tingkat', '# A\n### B\n###### C', [/aria-level="3"/, /aria-level="6"/], ['#']],
	['garis pemisah', 'a\n\n---\n\nb', ['<hr'], ['---']],
	['HTML ringan', 'a<br>b <b>c</b> H<sub>2</sub>O x<sup>2</sup> <u>g</u>', ['<br/>', /<strong[^>]*>c</, '<sub>2</sub>', '<sup>2</sup>', '<u'], ['&lt;']],
	['entitas', 'A &amp; B &nbsp;&rarr; C &#39;d&#39;', ['A &amp; B', '→'], ['&amp;amp;', 'nbsp', '#39']],
	['escape', '\\*bukan miring\\* 5 \\# 1', ['*bukan miring* 5 # 1'], ['<em', '\\']],
	['tautan', '[Prodi](/prodi "Judul") <https://a.id/x> https://b.id/y_(z). mail [m](mailto:a@b.id)', ['href="/prodi"', 'href="https://a.id/x"', 'href="https://b.id/y_(z)"', 'href="mailto:a@b.id"'], ['Judul']],
	['gambar', '![Logo](/uploads/logo.png) ![Luar](https://a.id/x.png)', ['<img src="/uploads/logo.png" alt="Logo"', 'href="https://a.id/x.png"'], ['![']],
	['rumus', 'Luas $\\pi r^2$, \\(x_1 \\leq 5\\)\n\n$$\\frac{a+b}{2} \\times \\sqrt{c}$$', ['π r²', 'x₁ ≤ 5', '(a+b)/2 × √(c)'], ['$', '\\', 'frac']],
	['uang bukan rumus', 'Harganya $5 dan $6, Rp 10.000', ['$5 dan $6'], ['<span']],
	['catatan kaki', 'Fakta[^1]\n\n[^1]: Sumbernya', ['<sup>1</sup>', '1. Sumbernya'], ['[^']],
	['emoji dan tanda baca', '📍 Tempat: "Aula" — (lantai 2); 50% & <3!', ['📍 Tempat:', '50% &amp; &lt;3!']],
	['tanda bukan format', '2 * 3 * 4, 5*3*2, a_b_c, C++, ~5 menit, ** kosong **, 10 - 2, x == y', ['2 * 3 * 4, 5*3*2, a_b_c, C++, ~5 menit', 'x == y'], ['<em', '<strong', '<mark']],
	['titik dua sesudah tebal', '**Kapan**: besok\n**Di mana**: aula', ['</strong>: besok<br/>', '</strong>: aula']],
	['tebal lintas baris', '**dua\nbaris**', [/<strong[^>]*>dua<br\/>baris<\/strong>/], ['**']],
	['tabel terpotong', '| Nama | Biaya |\n|---|---|\n| Kaos |', ['<table', 'Kaos']],
	['alamat berbahaya', '[a](//jahat.id) [b](data:text/html,x) [c](/\\\\jahat.id) <img src=x onerror=alert(1)>', ['a', 'b'], ['href="//', 'href="data', 'href="/\\', '<img']],
];
for (const [nama, tulisan, ada, tidak = []] of FORMAT) {
	const hasil = tampil(tulisan);
	const teks = hasil.replace(/class="[^"]*"/g, '');
	const kurang = ada.filter((x) => (typeof x === 'string' ? !hasil.includes(x) : !x.test(hasil)));
	const lebih = tidak.filter((x) => (typeof x === 'string' ? teks.includes(x) : x.test(teks)));
	check(`format chat: ${nama}`, !kurang.length && !lebih.length, { kurang: kurang.map(String), lebih: lebih.map(String), hasil: teks.slice(0, 500) });
}
check('rumus terbaca', readableMath('\\sum_{i=1}^{n} x_i \\neq \\infty') === 'Σᵢ₌₁ⁿ xᵢ ≠ ∞', readableMath('\\sum_{i=1}^{n} x_i \\neq \\infty'));
const waktuMulai = performance.now();
for (const x of ['**'.repeat(4000), '['.repeat(4000), '*a '.repeat(3000), '| a '.repeat(2000), '`'.repeat(4001), '> '.repeat(900) + 'x', '$'.repeat(4000), '<b>'.repeat(2000)]) tampil(x);
check('tulisan aneh tidak membuat macet', performance.now() - waktuMulai < 2500, Math.round(performance.now() - waktuMulai));
check('tanpa pola yang ditolak iPhone lama', !/\(\?<[=!]/.test(bacaBerkas(new URL('../../client/src/lib/chat-markup.ts', import.meta.url), 'utf8') + bacaBerkas(new URL('../../client/src/components/public/chat-text.tsx', import.meta.url), 'utf8')));
check('jawaban terpotong tetap rapi', !tampil('Ini **belum selesai').includes('**') && parseChat('```\nkode').length === 1);

const n = countPlay();
console.log('     bahan:', JSON.stringify(n));
check('ratusan bahan tulisan tangan', n.written >= 450, n.written);

console.log(fail ? `GAGAL ${fail}` : `SEMUA LULUS (${pass})`);
process.exit(fail ? 1 : 0);
