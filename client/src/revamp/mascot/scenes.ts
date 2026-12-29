/**
 * Mesin adegan Enco. Satu adegan dirangkai dari cara berpindah, gerak pembuka, kegiatan, dan penutup, ditambah kalimat
 * yang bahannya dibaca dari halaman yang sedang dibuka. Isi situs baru otomatis menjadi bahan baru, dan adegan yang
 * sudah pernah tampil di perangkat ini dihindari.
 */
import { ENCO_MOVE_IDS, encoMove, type EncoGait, type EncoMoveId } from '@shared/enco-moves';
import type { MascotActivity } from '@shared/mascot-facts';
import type { UiConfig } from '@shared/ui-config';
import type { EncoScene, EncoStep } from './brain';
import { seasonNow } from '../season';
import { HOURS, PAGE_KINDS, REACTIONS, TEMPLATES, type PageKind, type ReactionName } from './scene-lines';

export type CustomScene = UiConfig['mascot']['scenes'][number];
interface SceneOptions {
	/** Kelompok kegiatan yang diizinkan pengurus */
	allowed: readonly MascotActivity[];
	/** Boleh berbicara sendiri */
	speech: boolean;
	/** Menetap di pojok (dashboard): tidak berpindah tempat */
	corner: boolean;
	custom: CustomScene[];
	/** Kalimat untuk pengunjung ini saja (mind.ts) */
	personal?: () => string[];
}

export const pick = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];
const OPENERS: EncoMoveId[] = ['wave', 'peek', 'think', 'stretch', 'surprised', 'clap', 'knock', 'proud', 'spin', 'pointUp', 'puzzled', 'salute'];
const ENDINGS: EncoMoveId[] = ['salute', 'laugh', 'cheer', 'shrug', 'clap', 'proud', 'shy', 'spin', 'dab', 'hug', 'think', 'wave', 'hello', 'hero'];
const ACTS = ENCO_MOVE_IDS.filter((id) => !['talk', 'surprised', 'announce', 'knock'].includes(id));
const GAITS: EncoGait[] = ['stay', 'stay', 'walk', 'walk', 'slide', 'moonwalk'];

/* ---------- Ingatan: adegan yang sudah tampil di perangkat ini ---------- */

/** Sidik pendek untuk kalimat; kalimatnya sendiri tidak disimpan. */
export function mark(text: string): string {
	let h = 5381;
	for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
	return `k${h.toString(36)}`;
}
/** Daftar yang sudah tampil di perangkat ini, supaya yang belum pernah didahulukan. */
export function createMemory(storageKey: string, size: number) {
	let memory: string[] | undefined;
	function seen(): string[] {
		if (!memory) {
			try {
				const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
				memory = Array.isArray(saved) ? saved.filter((x) => typeof x === 'string').slice(-size) : [];
			} catch {
				memory = [];
			}
		}
		return memory;
	}
	function remember(...keys: string[]) {
		memory = [...seen().filter((k) => !keys.includes(k)), ...keys].slice(-size);
		try {
			localStorage.setItem(storageKey, JSON.stringify(memory));
		} catch {
			/* penyimpanan ditolak: ingatannya berlaku selama halaman terbuka */
		}
	}
	/** Yang belum pernah didahulukan; bila semua sudah, yang paling lama tidak muncul. */
	function freshest<T>(list: readonly T[], key: (item: T) => string): T | undefined {
		const old = seen();
		const rank = (item: T) => old.indexOf(key(item));
		const unseen = list.filter((item) => rank(item) < 0);
		return unseen.length ? pick(unseen) : [...list].sort((a, b) => rank(a) - rank(b))[0];
	}
	return { seen, remember, freshest };
}
const { seen, remember, freshest } = createMemory('hmps-enco-adegan', 240);

/* ---------- Membaca halaman ---------- */

export function pageKind(path: string, search = ''): PageKind {
	return PAGE_KINDS.find((k) => k.path.test(path) && (!k.search || k.search.test(search))) ?? PAGE_KINDS[PAGE_KINDS.length - 1];
}

export const tidy = (text: string | null | undefined, max = 52) => {
	const t = (text ?? '').replace(/\s+/g, ' ').trim();
	return t.length <= max ? t : `${t.slice(0, max - 1).replace(/\s+\S*$/, '')}…`;
};
export const onScreen = (el: Element) => {
	const r = el.getBoundingClientRect();
	return r.width > 30 && r.height > 8 && r.top > 60 && r.bottom < innerHeight && r.left >= 0 && r.right <= innerWidth + 4;
};

/**
 * Bahan kalimat dari yang sedang terlihat: judul, jumlah kartu, foto, harga, dan tanggal.
 * Di dashboard hanya judul halaman dan judul bagian; isi tabel, isian, dan data orang tidak pernah dibaca.
 */
export function readPage(isDashboard: boolean): Record<keyof typeof TEMPLATES, string[]> {
	const root = document.querySelector('main') ?? document.body;
	const visible = (selector: string) => Array.from(root.querySelectorAll(selector)).filter((el) => !el.closest('[role="dialog"],form,table,.eh,[data-private]') && onScreen(el));
	const texts = (selector: string) => Array.from(new Set(visible(selector).map((el) => tidy(el.textContent)).filter((t) => t.length > 3)));
	const headings = texts('h1,h2,h3');
	const found: Record<keyof typeof TEMPLATES, string[]> = { heading: headings, photo: [], price: [], date: [], cards: [], long: [], video: [], quiet: headings.length ? [] : ['ya'] };
	if (isDashboard) return found;
	found.photo = Array.from(new Set(visible('img[alt]').map((el) => tidy((el as HTMLImageElement).alt)).filter((t) => t.length > 5 && !/^(logo|avatar|foto|gambar|image)/i.test(t))));
	const words = visible('p,span,time,strong').slice(0, 160).map((el) => (el.children.length ? '' : el.textContent ?? ''));
	found.price = Array.from(new Set(words.flatMap((t) => t.match(/Rp\s?[\d.]{4,}/) ?? [])));
	found.date = Array.from(new Set(words.flatMap((t) => t.match(/\b\d{1,2} (?:Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember) \d{4}\b/) ?? [])));
	const cards = visible('article,li a,.ui-card').length;
	if (cards >= 4) found.cards = [String(cards)];
	if (document.documentElement.scrollHeight > innerHeight * 5) found.long = ['ya'];
	if (visible('video,iframe[src*="youtu"]').length) found.video = ['ya'];
	return found;
}

function calendarLines(now: Date): string[] {
	const h = now.getHours();
	return [...(seasonNow()?.lines.flatMap((line) => [line, line, line]) ?? []), ...(HOURS.find(([from, to]) => h >= from && h < to)?.[2] ?? [])];
}

/** Semua kalimat yang mungkin untuk halaman ini sekarang. */
export function pageLines(kind: PageKind, now = new Date()): string[] {
	const read = readPage(kind.dashboard === true);
	const fromPage = (Object.keys(TEMPLATES) as (keyof typeof TEMPLATES)[]).flatMap((type) => read[type].flatMap((value) => TEMPLATES[type].map((line) => line.replace('{x}', value))));
	return [...kind.lines, ...kind.lines, ...fromPage, ...calendarLines(now)];
}

/* ---------- Merangkai ---------- */

export const step = (id: EncoMoveId, extra: Partial<EncoStep> = {}): EncoStep => {
	const m = encoMove(id);
	return { pose: m.pose, benda: m.prop, t: m.time, hadap: 0, bit: m.bits, kilat: m.flash ? 1 : undefined, ...extra };
};
/** Waktu yang cukup untuk membaca satu kalimat. */
export const readingTime = (text: string) => 1.6 + text.length * 0.055;

function customScene(options: SceneOptions, kind: PageKind): EncoScene | null {
	const mine = options.custom.filter((s) => s.enabled && s.steps.length && (s.topic === 'all' || s.topic === kind.topic));
	// Adegan buatan pengurus muncul sekitar sepertiga dari waktu, dan tidak menenggelamkan yang lain
	if (!mine.length || Math.random() > 0.34) return null;
	const scene = freshest(mine, (s) => mark(`s${s.title}`));
	if (!scene) return null;
	remember(mark(`s${scene.title}`));
	return sceneFromSteps(scene, options);
}

export function sceneFromSteps(scene: Pick<CustomScene, 'gait' | 'steps'>, options: Pick<SceneOptions, 'speech' | 'corner'>): EncoScene {
	return {
		gaya: options.corner ? 'stay' : scene.gait,
		langkah: scene.steps.map(({ move, text }) => step(move, options.speech && text ? { ucap: text, t: Math.max(encoMove(move).time, readingTime(text)) } : {})),
	};
}

/** Adegan berikutnya untuk halaman ini. null bila semua kelompoknya dimatikan. */
export function nextScene(kind: PageKind, options: SceneOptions): EncoScene | null {
	const own = customScene(options, kind);
	if (own) return own;
	const may = (id: EncoMoveId) => options.allowed.includes(encoMove(id).group);
	const acts = ACTS.filter(may);
	if (!acts.length) return null;
	const suited = kind.acts.filter(may);
	let best: { act: EncoMoveId; open: EncoMoveId | null; end: EncoMoveId | null; gait: EncoGait; key: string } | undefined;
	for (let i = 0; i < 14; i++) {
		// Separuh kegiatan sesuai halamannya, separuh lagi apa saja
		// Kira-kira satu dari tujuh memakai gerak yang dikarang saat itu juga
		const act = may('improv') && Math.random() < 0.15 ? 'improv' : suited.length && Math.random() < 0.5 ? pick(suited) : pick(acts);
		const open = Math.random() < 0.6 ? pick(OPENERS) : null;
		const end = Math.random() < 0.75 ? pick(ENDINGS) : null;
		const gait = options.corner || !options.allowed.includes('walk') ? 'stay' : pick(GAITS);
		const key = `${act}.${open ?? ''}.${end ?? ''}.${gait}`;
		if (open === act || end === act || (open && open === end) || (open && !may(open)) || (end && !may(end))) continue;
		best = { act, open, end, gait, key };
		if (!seen().includes(key) && !seen().slice(-12).some((k) => k.startsWith(`${act}.`))) break;
	}
	if (!best) return null;
	const { act, open, end, gait, key } = best;
	const steps = [open ? step(open, { t: Math.min(encoMove(open).time, 1.6) }) : null, step(act), end ? step(end, { t: Math.min(encoMove(end).time, 1.8) }) : null].filter((s): s is EncoStep => !!s);
	const keys = [key];
	if (options.speech && options.allowed.includes('talk') && Math.random() < 0.55) {
		// Kira-kira satu dari empat kalimat ditujukan untuk pengunjung ini
		const mine = options.personal && Math.random() < 0.26 ? options.personal() : [];
		const line = freshest(mine.length ? mine : pageLines(kind), mark);
		if (line) {
			// Diucapkan di awal kegiatan atau sebagai penutup
			const target = end && Math.random() < 0.4 ? steps[steps.length - 1] : steps[open ? 1 : 0];
			target.ucap = line;
			target.t = Math.max(target.t ?? 0, readingTime(line));
			keys.push(mark(line));
		}
	}
	remember(...keys);
	return { gaya: gait, langkah: steps };
}

/** Tanggapan atas perbuatan pengunjung: gerak dan kalimatnya dipilih acak, yang belum pernah didahulukan. */
export function reaction(name: ReactionName, speech: boolean): EncoStep[] {
	const { moves, lines } = REACTIONS[name];
	const move = freshest(moves, (m) => `r${name}.${m}`) ?? moves[0];
	const line = speech && lines.length && Math.random() < 0.7 ? freshest(lines, mark) : undefined;
	remember(`r${name}.${move}`, ...(line ? [mark(line)] : []));
	return [step(move, { t: Math.max(Math.min(encoMove(move).time, 2.4), line ? readingTime(line) : 0), ucap: line })];
}

/** Banyaknya rangkaian gerak yang mungkin, di luar kalimatnya. */
export function countScenes(): number {
	const gaits = new Set(GAITS).size;
	let n = 0;
	for (const act of ACTS) for (const open of [null, ...OPENERS]) for (const end of [null, ...ENDINGS]) if (open !== act && end !== act && !(open && open === end)) n += gaits;
	return n;
}
