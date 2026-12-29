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
import { interestIn, memories } from './diary';
import { fancy, onForget, reward } from './mind';
import { onOwnerChange, readPocket, writePocket, type PocketKey } from './pocket';
import { HOURS, PAGE_KINDS, PEEK, REACTIONS, TEMPLATES, type PageKind, type ReactionName } from './scene-lines';
import { SUBJECTS, subjectOf } from './subjects';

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
export function createMemory(storageKey: PocketKey, size: number) {
	let memory: string[] | undefined;
	onOwnerChange({ reload: () => (memory = undefined) });
	onForget(() => (memory = undefined));
	function seen(): string[] {
		if (!memory) {
			const saved = readPocket(storageKey);
			memory = Array.isArray(saved) ? saved.filter((x) => typeof x === 'string').slice(-size) : [];
		}
		return memory;
	}
	function remember(...keys: string[]) {
		memory = [...seen().filter((k) => !keys.includes(k)), ...keys].slice(-size);
		writePocket(storageKey, memory);
	}
	/** Yang belum pernah didahulukan; bila semua sudah, yang paling lama tidak muncul. */
	function freshest<T>(list: readonly T[], key: (item: T) => string): T | undefined {
		const old = seen();
		const rank = (item: T) => old.indexOf(key(item));
		const unseen = list.filter((item) => rank(item) < 0);
		return unseen.length ? pick(unseen) : [...list].sort((a, b) => rank(a) - rank(b))[0];
	}
	return { seen, remember, freshest, has: (key: string) => seen().includes(key) };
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
	const found: Record<keyof typeof TEMPLATES, string[]> = { heading: headings, photo: [], price: [], date: [], cards: [], long: [], video: [], thread: [], quiet: headings.length ? [] : ['ya'] };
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

/* ---------- Memilih kalimat: algoritma kecil di perangkat pengunjung ---------- */

export interface Focus {
	el: HTMLElement;
	title: string;
	/** Judul beserta isi bagiannya, untuk menebak topiknya. Di dashboard hanya judulnya. */
	text: string;
}
/** Bagian yang kemungkinan besar sedang dibaca: judul yang paling dekat ke sepertiga atas layar. */
export function focusOn(isDashboard: boolean): Focus | null {
	const root = document.querySelector('main') ?? document.body;
	let best: HTMLElement | null = null;
	let near = Infinity;
	for (const el of Array.from(root.querySelectorAll<HTMLElement>('h1,h2,h3,h4'))) {
		if (el.closest('[role="dialog"],form,table,.eh,[data-private]') || !onScreen(el)) continue;
		const r = el.getBoundingClientRect();
		const far = Math.abs(r.top + r.height / 2 - innerHeight * 0.38);
		if (far < near) [best, near] = [el, far];
	}
	const title = tidy(best?.textContent, 40);
	if (!best || title.length < 4) return null;
	const around = isDashboard ? null : best.closest('article,li,section,.ui-card') ?? best.parentElement;
	return { el: best, title, text: `${title} ${(around?.textContent ?? '').slice(0, 320)}` };
}

type Source = 'near' | 'subject' | 'page' | 'seen' | 'hour' | 'mine' | 'memory' | 'thread';
/** Bobot dasar tiap sumber kalimat; dikali seberapa disukai pengunjung ini dan seberapa baru dipakai. */
const SOURCES: Record<Source, number> = { subject: 2, near: 1.3, page: 1.5, memory: 1.2, mine: 0.9, seen: 0.8, thread: 0.8, hour: 0.5 };
export interface Remark {
	text: string;
	moves?: EncoMoveId[];
	href?: string;
}
let spoken: { source: Source; at: number; title?: string; heard: boolean; path: string }[] = [];

/** Pengunjung menanggapi (menekan Enco atau membuka yang ia tunjuk): sumber kalimat terakhirnya makin sering dipakai. */
export function heard() {
	const last = spoken[spoken.length - 1];
	if (!last || last.heard || Date.now() - last.at > 14_000) return;
	last.heard = true;
	reward(`say:${last.source}`, true);
}

/** Satu kalimat yang paling cocok sekarang: tentang yang sedang dibaca, topiknya, kenangan bersama, atau sambungan obrolan tadi. */
export function remark(kind: PageKind, { personal, only }: { personal?: () => string[]; only?: Source } = {}): Remark | null {
	const now = Date.now();
	const last = spoken[spoken.length - 1];
	if (last && !last.heard && now - last.at > 9000) {
		last.heard = true;
		reward(`say:${last.source}`, false);
	}
	const dashboard = kind.dashboard === true;
	const focus = focusOn(dashboard);
	const topic = focus && subjectOf(focus.text);
	const read = readPage(dashboard);
	const fill = (type: keyof typeof TEMPLATES, values: string[]) => values.flatMap((v) => TEMPLATES[type].map((l) => l.replace('{x}', v)));
	const bag: Record<Source, Remark[]> = {
		subject: topic ? [...SUBJECTS[topic].lines, ...(interestIn(topic) >= 2.5 ? [`Topik ${SUBJECTS[topic].label} lagi. Ini kesukaanmu, kan?`, `Sudah kuduga kamu mampir ke topik ${SUBJECTS[topic].label}.`] : [])].map((text) => ({ text, moves: SUBJECTS[topic].moves })) : [],
		near: focus ? fill('heading', [focus.title]).map((text) => ({ text })) : [],
		page: kind.lines.map((text) => ({ text })),
		seen: (['photo', 'price', 'date', 'cards', 'long', 'video', 'quiet'] as const).flatMap((t) => fill(t, read[t])).map((text) => ({ text })),
		hour: calendarLines(new Date()).map((text) => ({ text })),
		mine: (personal?.() ?? []).map((text) => ({ text })),
		memory: dashboard ? [] : memories().map(({ text, href }) => ({ text, href })),
		thread: last?.title && last.path === location.pathname && now - last.at < 100_000 && last.title !== focus?.title ? TEMPLATES.thread.map((l) => ({ text: l.replace('{x}', last.title!) })) : [],
	};
	const recent = spoken.slice(-3).map((s) => s.source);
	const open = (Object.keys(SOURCES) as Source[]).filter((s) => bag[s].length && (!only || s === only));
	if (!open.length) return null;
	const odds = open.map((s) => SOURCES[s] * fancy(`say:${s}`) * (recent[recent.length - 1] === s ? 0.2 : recent.includes(s) ? 0.55 : 1) * (s === 'hour' && seasonNow() ? 2 : 1));
	let r = Math.random() * odds.reduce((n, w) => n + w, 0);
	const source = open.find((_, i) => (r -= odds[i]) <= 0) ?? open[0];
	const chosen = freshest(bag[source], (x) => mark(x.text));
	if (!chosen) return null;
	remember(mark(chosen.text));
	const about = source === 'near' || source === 'subject' ? focus?.title : undefined;
	spoken = [...spoken, { source, at: now, title: about, heard: false, path: location.pathname }].slice(-6);
	return chosen;
}

/** Mengomentari satu bagian yang baru sampai di layar, dengan gerak yang sesuai topiknya. */
export function remarkScene(kind: PageKind, options: Pick<SceneOptions, 'allowed' | 'speech' | 'personal'>): EncoScene | null {
	if (!options.speech || !options.allowed.includes('talk')) return null;
	const said = remark(kind, { ...options, only: Math.random() < 0.75 ? 'subject' : 'near' }) ?? remark(kind, { ...options, only: 'near' });
	const moves = (said?.moves ?? (['pointDown', 'think', 'crossLegs', 'clap'] as EncoMoveId[])).filter((id) => options.allowed.includes(encoMove(id).group));
	return said && moves.length ? { gaya: 'stay', langkah: [step(pick(moves), { ucap: said.text, t: Math.max(2.6, readingTime(said.text)) })] } : null;
}

/* ---------- Ciluk ba ---------- */

type Cover = keyof typeof PEEK.at;
const coverOf = (el: Element | 'floor' | null | undefined): Cover => (!el ? 'hands' : el === 'floor' ? 'floor' : /^H[1-6]$/.test(el.tagName) ? 'heading' : /^(P|BLOCKQUOTE|FIGCAPTION|DD)$/.test(el.tagName) ? 'text' : /^(IMG|VIDEO|PICTURE|FIGURE)$/.test(el.tagName) ? 'photo' : /^(BUTTON|A)$/.test(el.tagName) && !el.querySelector('h2,h3,h4') ? 'button' : 'card');
const COVERS: [Cover, string][] = [['heading', 'h1,h2,h3,h4'], ['text', 'p,blockquote,figcaption'], ['card', 'article,.ui-card,.bg-card.border,li,[data-enco-stage]'], ['photo', 'img,video,figure'], ['button', 'button,a']];

/**
 * Bersembunyi di balik judul bagian, deskripsi, kartu, foto, atau tombol yang sedang terlihat, lalu muncul. Jenis tempatnya
 * digilir. Bila tidak ada yang muat, ia menutup matanya sendiri dengan sayap, jadi berlaku di halaman mana pun.
 */
export function peekScene({ speech, el, name }: { speech: boolean; el?: Element; name?: string }): EncoScene {
	const root = document.querySelector('main') ?? document.body;
	const found = COVERS.map(([cover, selector]) => ({ cover, list: Array.from(root.querySelectorAll<HTMLElement>(selector)).slice(0, 120).filter((x) => !x.closest('.eh,[data-enco-skip],[role="dialog"],nav,header,[aria-hidden="true"]') && (cover !== 'text' || (x.textContent ?? '').trim().length > 50) && onScreen(x)) })).filter((c) => c.list.length);
	const cover = el ? null : freshest(found, (c) => `ciluk.${c.cover}`);
	if (cover) remember(`ciluk.${cover.cover}`);
	const line = (list: readonly string[], x = '') => {
		const text = freshest(list.filter((l) => x || !l.includes('{x}')), mark) ?? list[0];
		remember(mark(text));
		return text.replace('{x}', x).replace('{n}', name ? `, ${name}` : '');
	};
	return {
		gaya: 'stay',
		langkah: [],
		tuju: el ?? (cover ? pick(cover.list) : undefined),
		calon: el ? [] : [...(cover?.list ?? []), ...found.flatMap((c) => c.list)].sort(() => Math.random() - 0.5).slice(0, 12),
		ciluk: (at) => {
			if (!speech) return {};
			const where = coverOf(at);
			return { sembunyi: line(PEEK.hide), tunggu: line(PEEK.wait), ba: line(PEEK.boo), sesudah: Math.random() < 0.7 ? line(PEEK.at[where], where === 'heading' ? tidy((at as Element).textContent, 34) : '') : undefined, ketahuan: line(PEEK.caught) };
		},
	};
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
	// Kira-kira dari dua adegan, satu berkalimat; geraknya mengikuti topik kalimatnya
	const said = options.speech && options.allowed.includes('talk') && Math.random() < 0.55 ? remark(kind, options) : null;
	const topical = (said?.moves ?? []).filter(may);
	const suited = topical.length ? topical : kind.acts.filter(may);
	let best: { act: EncoMoveId; open: EncoMoveId | null; end: EncoMoveId | null; gait: EncoGait; key: string } | undefined;
	for (let i = 0; i < 14; i++) {
		// Separuh kegiatan sesuai halamannya, separuh lagi apa saja
		// Kira-kira satu dari tujuh memakai gerak yang dikarang saat itu juga
		const act = !topical.length && may('improv') && Math.random() < 0.15 ? 'improv' : suited.length && Math.random() < (topical.length ? 1 : 0.5) ? pick(suited) : pick(acts);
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
	if (said) {
		// Diucapkan di awal kegiatan atau sebagai penutup
		const target = end && !topical.length && Math.random() < 0.4 ? steps[steps.length - 1] : steps[open ? 1 : 0];
		target.ucap = said.text;
		target.t = Math.max(target.t ?? 0, readingTime(said.text));
		if (said.href) {
			target.tombol = ['Buka lagi', said.href];
			target.t += 3;
		}
	}
	remember(key);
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
