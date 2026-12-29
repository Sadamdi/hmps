/**
 * Buku harian Enco tentang satu pengunjung: halaman yang dibaca, yang dilakukan, skor permainan, dan hari-hari bertemu.
 * Dari sini ia bisa berkata "kemarin kamu baca yang ini" dan benar. Hanya halaman publik yang dicatat; dashboard, akun,
 * pesanan, keranjang, dan halaman masuk tidak. Semuanya di perangkat pengunjung (pocket.ts), paling banyak sekitar 6 KB.
 */
import { onForget } from './mind';
import { onOwnerChange, readPocket, writePocket } from './pocket';
import type { PageId } from './scene-lines';
import { SUBJECTS, subjectOf, type SubjectId } from './subjects';

/** Halaman isi yang layak diingat judulnya. */
const REMEMBERED: Partial<Record<PageId, string>> = { 'news-item': 'berita', 'event-item': 'event', album: 'album', product: 'barang', 'work-item': 'karya', 'campus-item': 'halaman' };
const MAX_PAGES = 40;
/** Dibaca kurang dari ini berarti baru dilirik. */
const GLANCE = 12;

export type Deed = 'comment' | 'reply' | 'like' | 'share' | 'bookmark' | 'chat' | 'ask' | 'found' | 'search' | 'download';
interface PageNote {
	path: string;
	title: string;
	id: PageId;
	/** Berapa kali dibuka, hari terakhir, lama dilihat (detik), dan sejauh mana digulir (0 sampai 1) */
	n: number;
	day: number;
	secs: number;
	deep: number;
}
interface Diary {
	pages: PageNote[];
	deeds: Partial<Record<Deed, [count: number, day: number, title: string]>>;
	games: Record<string, [won: number, lost: number]>;
	subjects: Partial<Record<SubjectId, number>>;
	/** Hari pertama, hari terakhir, dan berapa hari berturut-turut */
	first: number;
	last: number;
	streak: number;
	days: number;
}
const DAY = 86_400_000;
const dayOf = (now: Date) => Math.floor((now.getTime() - now.getTimezoneOffset() * 60_000) / DAY);
const empty = (): Diary => ({ pages: [], deeds: {}, games: {}, subjects: {}, first: 0, last: 0, streak: 0, days: 0 });

let diary: Diary | undefined;
/** Halaman yang sedang dibuka, dan yang sebelumnya pada kunjungan yang sama */
let here: PageNote | null = null;
let previous: PageNote | null = null;
let again = 0;
let timer = 0;
/** Hari kunjungan sebelum hari ini; 0 bila baru pertama */
let seenBefore = 0;
const num = (v: unknown, or = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : or);
function load(): Diary {
	if (diary) return diary;
	const saved = readPocket('hmps-enco-kenangan');
	diary = empty();
	if (!saved || typeof saved !== 'object') return diary;
	const map = (v: unknown) => (v && typeof v === 'object' ? (v as Record<string, any>) : {});
	diary.pages = (Array.isArray(saved.pages) ? saved.pages : []).filter((p: any) => p && typeof p.path === 'string' && typeof p.title === 'string').map((p: any) => ({ path: p.path, title: p.title, id: p.id, n: num(p.n, 1), day: num(p.day), secs: num(p.secs), deep: num(p.deep) })).slice(-MAX_PAGES);
	diary.deeds = Object.fromEntries(Object.entries(map(saved.deeds)).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, [num(v[0]), num(v[1]), typeof v[2] === 'string' ? v[2] : '']]));
	diary.games = Object.fromEntries(Object.entries(map(saved.games)).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, [num(v[0]), num(v[1])]]));
	diary.subjects = Object.fromEntries(Object.entries(map(saved.subjects)).filter(([k, v]) => k in SUBJECTS && typeof v === 'number'));
	for (const key of ['first', 'last', 'streak', 'days'] as const) diary[key] = num(saved[key]);
	return diary;
}
function flush() {
	if (!timer) return;
	window.clearTimeout(timer);
	timer = 0;
	writePocket('hmps-enco-kenangan', diary);
}
function save() {
	if (timer || typeof window === 'undefined') return;
	timer = window.setTimeout(flush, 2000);
}
const reload = () => {
	diary = undefined;
	seenBefore = 0;
	here = null;
};
onOwnerChange({ flush, reload });
onForget(() => {
	window.clearTimeout(timer);
	timer = 0;
	reload();
	previous = null;
});

/* ---------- Mencatat ---------- */

/** Dipanggil saat berganti halaman. `title` kosong bila halamannya tidak punya judul yang layak diingat. */
export function openPage(path: string, id: PageId, title: string, now = new Date()) {
	const d = load();
	const today = dayOf(now);
	if (d.last !== today) {
		seenBefore = d.last;
		d.streak = d.last === today - 1 ? d.streak + 1 : 1;
		d.days++;
		d.first ||= today;
		d.last = today;
	}
	if (here && here.path !== path) previous = here;
	here = null;
	again = 0;
	if (id in REMEMBERED && title.length > 3) {
		const old = d.pages.find((p) => p.path === path);
		again = old?.n ?? 0;
		here = { path, title: title.slice(0, 80), id, n: again + 1, day: today, secs: old?.secs ?? 0, deep: old?.deep ?? 0 };
		d.pages = [...d.pages.filter((p) => p !== old), here].slice(-MAX_PAGES);
		const about = subjectOf(title);
		if (about) d.subjects[about] = num(d.subjects[about]) * 0.97 + 1;
	}
	save();
}
/** Lama dan sejauh mana halaman yang terbuka sudah dibaca; dipanggil berkala. */
export function readOn(seconds: number, deep: number) {
	if (!here) return;
	here.secs = Math.min(3600, here.secs + seconds);
	here.deep = Math.max(here.deep, Math.min(1, deep));
	save();
}
export function did(deed: Deed, title = here?.title ?? '', now = new Date()) {
	const d = load();
	d.deeds[deed] = [(d.deeds[deed]?.[0] ?? 0) + 1, dayOf(now), title.slice(0, 80)];
	save();
}
export const timesDid = (deed: Deed) => load().deeds[deed]?.[0] ?? 0;
export function played(game: string, won: boolean) {
	const d = load();
	const [w, l] = d.games[game] ?? [0, 0];
	d.games[game] = won ? [w + 1, l] : [w, l + 1];
	save();
}

/* ---------- Mengenang ---------- */

const ago = (days: number) => (days <= 0 ? 'tadi' : days === 1 ? 'kemarin' : days < 7 ? `${days} hari lalu` : days < 14 ? 'minggu lalu' : days < 60 ? `${Math.floor(days / 7)} minggu lalu` : 'dulu');
const Ago = (days: number) => ago(days).replace(/^./, (c) => c.toUpperCase());
const short = (t: string, max = 38) => (t.length <= max ? t : `${t.slice(0, max - 1).replace(/\s+\S*$/, '')}…`);
const GAME_NAME: Record<string, string> = { suit: 'suit', coin: 'lempar koin', dice: 'dadu', number: 'tebak angka', chase: 'kejar-kejaran', hide: 'petak umpet', reflex: 'adu refleks', cups: 'tebak gelas', grid: 'tiga sebaris', tug: 'tarik tambang', riddle: 'tebak-tebakan', quiz: 'kuis', puzzle: 'soal', charade: 'tebak gerakan', watch: 'ingat gerakan' };

export interface Memory {
	text: string;
	/** Halaman yang ditawarkan untuk dibuka lagi */
	href?: string;
}
/** Yang bisa dikenang Enco sekarang. Semuanya terjadi sungguhan; kosong bila belum ada apa-apa. */
export function memories(now = new Date()): Memory[] {
	const d = load();
	const today = dayOf(now);
	const out: Memory[] = [];
	const say = (text: string, href?: string) => out.push({ text, href });
	if (here && again > 0) say(again === 1 ? 'Kamu pernah buka halaman ini. Balik lagi, ya?' : `Ini kali ke-${again + 1} kamu buka halaman ini. Favorit?`);
	const justNow = previous && previous.day === today && previous.path !== here?.path ? previous : null;
	if (justNow) say(`Tadi habis dari "${short(justNow.title)}", ya?`);
	// Baru dilirik lalu ditinggal: ditawarkan lagi, yang paling baru dulu
	const unfinished = [...d.pages].reverse().find((p) => p.path !== here?.path && p.path !== justNow?.path && p.secs < GLANCE && p.deep < 0.5 && today - p.day < 21);
	if (unfinished) say(`"${short(unfinished.title)}" ${ago(today - unfinished.day)} belum sempat kamu baca.`, unfinished.path);
	const loved = d.pages.filter((p) => p.path !== here?.path && (p.n >= 3 || p.secs > 150)).sort((a, b) => b.secs * b.n - a.secs * a.n)[0];
	if (loved) say(`Kamu paling betah di "${short(loved.title)}".`, loved.path);
	const old = d.pages.find((p) => today - p.day >= 2 && p.path !== here?.path && p.secs >= GLANCE);
	if (old) say(`${Ago(today - old.day)} kamu baca "${short(old.title)}". Aku masih ingat.`);
	const deed = (name: Deed, make: (count: number, when: string, title: string) => string | false) => {
		const v = d.deeds[name];
		const text = v && make(v[0], ago(today - v[1]), short(v[2]));
		if (text) say(text);
	};
	deed('comment', (n, when, title) => (title ? `Kamu berkomentar di "${title}" ${when}. Sudah ada yang balas?` : `Komentarmu sudah ${n}. Rajin!`));
	deed('like', (n, when, title) => title && `Kamu suka "${title}" ${when}. Aku juga.`);
	deed('bookmark', (_, when, title) => title && `"${title}" kamu tandai ${when}. Jadi dibaca?`);
	deed('share', (n) => n > 1 && `Sudah ${n} kali kamu berbagi dari sini. Baik sekali.`);
	deed('found', (n) => `Kamu sudah memergoki aku ${n} kali. Aku harus lebih pintar sembunyi.`);
	deed('ask', (n) => n > 2 && `Sudah ${n} pertanyaanmu kujawab lewat chat.`);
	const [game, score] = Object.entries(d.games).filter(([k]) => GAME_NAME[k]).sort((a, b) => b[1][0] + b[1][1] - a[1][0] - a[1][1])[0] ?? [];
	if (game && score && score[0] + score[1] > 1) say(`Skor ${GAME_NAME[game]} kita: kamu ${score[0]}, aku ${score[1]}.${score[0] > score[1] ? ' Aku minta tanding ulang.' : score[0] < score[1] ? ' Ayo balas!' : ' Seri!'}`);
	if (d.streak >= 3) say(`${d.streak} hari berturut-turut kamu ke sini.`);
	const known = today - d.first;
	if (d.first && known >= 3) say(`Kita sudah kenal ${known} hari. ${d.days} di antaranya kamu mampir.`);
	const [subject, weight] = Object.entries(d.subjects).sort((a, b) => b[1] - a[1])[0] ?? [];
	if (subject && (weight ?? 0) >= 2.5) say(`Kamu suka topik ${SUBJECTS[subject as SubjectId].label}, ya? Aku perhatikan.`);
	return out;
}
/** Awal hari kunjungan sebelumnya, untuk mengenali isi yang terbit sejak itu; null bila tidak diketahui. */
export const lastVisit = () => (seenBefore ? new Date((seenBefore + 1) * DAY + new Date().getTimezoneOffset() * 60_000) : null);
/** Seberapa sering pengunjung ini membuka topik itu. */
export const interestIn = (id: SubjectId) => load().subjects[id] ?? 0;
/** Ringkasan untuk pemeriksaan. */
export const inspectDiary = () => load();
