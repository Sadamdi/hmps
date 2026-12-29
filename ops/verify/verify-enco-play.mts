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
] as string[];
const labels: string[] = [...L.RIDDLES.flatMap((r: string[]) => r.slice(1)), ...L.QUIZ.flatMap((r: string[]) => r.slice(1, 4)), ...L.CHOICES.flatMap((c: string[]) => [c[2], c[3]]), ...talks.flatMap((t) => t.answers.map((a) => a[0]))];
check('kalimat paling banyak 110 huruf', lines.every((t) => t.length > 1 && t.length <= 110), lines.filter((t) => t.length > 110 || t.length < 2));
check('label tombol paling banyak 34 huruf', labels.every((t) => t.length <= 34), labels.filter((t) => t.length > 34));
check('tanpa tanda pisah panjang', ![...lines, ...labels].some((t) => /[—–]/.test(t)), [...lines, ...labels].filter((t) => /[—–]/.test(t)));
const twice = (list: string[]) => list.filter((x, i) => list.indexOf(x) !== i);
for (const [name, list] of Object.entries({ tebakan: L.RIDDLES.map((r: any) => r[0]), kuis: L.QUIZ.map((r: any) => r[0]), fakta: L.FACTS, pilihan: L.CHOICES.map((c: any) => c[0]), 'pertanyaan halaman': talks.map((t) => t.q) })) check(`${name} tidak kembar`, !twice(list as string[]).length, twice(list as string[]));
check('jawaban kuis tidak kembar', L.QUIZ.every((r: string[]) => new Set(r.slice(1, 4)).size === 3) && L.RIDDLES.every((r: string[]) => r[1] !== r[2]));
const moves = [...talks.flatMap((t) => t.answers.map((a) => a[1])), ...L.STORIES.flat().map((s: string[]) => s[0]), ...L.MILESTONES.map((m: any[]) => m[2]), ...Object.values(X.TRAIT_TALK).flatMap((t: any) => t.moves), ...C.INTENTS.flatMap((i: any[]) => i[1]), ...C.EDGE_MOVES, ...C.HEAD_MOVES, ...C.REPLY_MOVES, ...C.WORK_MOVES, ...C.WAIT_MOVES.map((w: any[]) => w[1]), ...C.WORK_STEPS.map((w: any[]) => w[1]), ...Object.values(THING_SPECS).flatMap((t: any) => t.moves)];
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
		if (name === 'name') mind.forget();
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

const n = countPlay();
console.log('     bahan:', JSON.stringify(n));
check('ratusan bahan tulisan tangan', n.written >= 450, n.written);

console.log(fail ? `GAGAL ${fail}` : `SEMUA LULUS (${pass})`);
process.exit(fail ? 1 : 0);
