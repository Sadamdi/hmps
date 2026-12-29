/**
 * Mesin main Enco: apa yang terjadi saat pengunjung menekan, menahan, atau mengelusnya. Bahannya di play-lines.ts dan dari
 * isi halaman yang sedang terlihat, jadi halaman dan isi baru otomatis menjadi bahan baru. Berkas ini baru diunduh setelah
 * Enco tampil. Semua catatannya (pilihan, skor, banyaknya sapaan) hanya ada di perangkat pengunjung.
 */
import { ENCO_MOVE_IDS, encoMove, type EncoMoveId } from '@shared/enco-moves';
import type { PlayKind } from '@shared/enco-play';
import type { MascotActivity } from '@shared/mascot-facts';
import type { EncoStep, EncoTap, OtakEnco } from './brain';
import { callName, dominant, fancy, nudge, onForget, rememberName, reward, type Trait } from './mind';
import { COMPLIMENTS, FORTUNES, STUDY, TRAIT_TALK } from './play-lines-extra';
import { CHOICES, FACTS, FEELINGS, JOKES, MILESTONES, PAGE_TALKS, PANTUN, PLACES, QUIZ, RIDDLES, SAY, STORIES, TOUCH, type PageTalk } from './play-lines';
import { did, played } from './diary';
import { onOwnerChange, readPocket, writePocket } from './pocket';
import type { PageKind } from './scene-lines';
import { createMemory, mark, onScreen, pageLines, pick, readingTime, step, tidy } from './scenes';
import { chooseThing, seeThings, thingLine, THING_SPECS } from './things';

export interface PlayOptions {
	page: PageKind;
	kinds: readonly PlayKind[];
	allowed: readonly MascotActivity[];
	hide: () => void;
}

/* ---------- Catatan perkenalan ---------- */

interface Friend {
	taps: number;
	/** Hari pertama dan terakhir bertemu, sebagai angka hari */
	since: number;
	last: number;
	wins: number;
	/** Rekor ketukan dalam 5 detik */
	best: number;
	/** Jawaban "pilih mana": 0 = yang pertama, 1 = yang kedua */
	likes: Record<string, 0 | 1>;
}
const FRIEND_KEY = 'hmps-enco-teman';
const today = () => Math.floor(Date.now() / 86_400_000);
function loadFriend(): Friend {
	const fresh: Friend = { taps: 0, since: today(), last: today(), wins: 0, best: 0, likes: {} };
	try {
		const saved = readPocket(FRIEND_KEY);
		if (!saved || typeof saved !== 'object') return fresh;
		const num = (v: unknown, or: number) => (typeof v === 'number' && Number.isFinite(v) ? v : or);
		return { taps: num(saved.taps, 0), since: num(saved.since, fresh.since), last: num(saved.last, fresh.last), wins: num(saved.wins, 0), best: num(saved.best, 0), likes: saved.likes && typeof saved.likes === 'object' ? saved.likes : {} };
	} catch {
		return fresh;
	}
}
let known: Friend | undefined;
onOwnerChange({ reload: () => (known = undefined) });
onForget(() => (known = undefined));
function saveFriend(friend: Friend) {
	writePocket(FRIEND_KEY, friend);
}

const memory = createMemory('hmps-enco-main', 700);
const fresh = <T,>(list: readonly T[], key: (item: T) => string): T => {
	const item = memory.freshest(list, key) ?? list[0];
	memory.remember(key(item));
	return item;
};
const freshText = (list: readonly string[]) => fresh(list, mark);

const shuffle = <T,>(list: readonly T[]): T[] => {
	const a = [...list];
	for (let i = a.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[a[i], a[j]] = [a[j], a[i]];
	}
	return a;
};
const int = (from: number, to: number) => from + Math.floor(Math.random() * (to - from + 1));

/* ---------- Soal yang dikarang saat itu juga ---------- */

export interface Puzzle {
	q: string;
	right: string;
	wrong: string[];
	why?: string;
}
const near = (n: number, spread: number) => {
	const out = new Set<number>();
	while (out.size < 2) {
		const v = n + pick([-1, 1]) * int(1, spread);
		if (v !== n && v >= 0) out.add(v);
	}
	return Array.from(out, String);
};
/** Kelompok kata untuk "mana yang beda" dan "susun kata". */
export const GROUPS: Record<string, string[]> = {
	'bahasa pemrograman': ['Python', 'Java', 'Kotlin', 'Ruby', 'Rust', 'Swift', 'Dart', 'PHP'],
	hewan: ['Kucing', 'Kelinci', 'Gajah', 'Rusa', 'Panda', 'Koala', 'Kambing', 'Merpati'],
	buah: ['Apel', 'Mangga', 'Jeruk', 'Salak', 'Pepaya', 'Anggur', 'Nanas', 'Melon'],
	'kota di Jawa Timur': ['Malang', 'Surabaya', 'Blitar', 'Kediri', 'Jember', 'Madiun', 'Batu', 'Pasuruan'],
	planet: ['Merkurius', 'Venus', 'Mars', 'Jupiter', 'Saturnus', 'Uranus', 'Neptunus', 'Bumi'],
	'alat tulis': ['Pensil', 'Pulpen', 'Penghapus', 'Penggaris', 'Spidol', 'Buku', 'Rautan', 'Kapur'],
	makanan: ['Bakso', 'Rawon', 'Soto', 'Pecel', 'Rendang', 'Gudeg', 'Rujak', 'Tempe'],
	'alat musik': ['Gitar', 'Piano', 'Biola', 'Drum', 'Suling', 'Angklung', 'Kendang', 'Harpa'],
	'perangkat komputer': ['Monitor', 'Keyboard', 'Printer', 'Prosesor', 'Pemindai', 'Kipas', 'Tetikus', 'Kabel'],
	warna: ['Merah', 'Biru', 'Hijau', 'Kuning', 'Ungu', 'Jingga', 'Cokelat', 'Abu-abu'],
};
const WORDS = Object.values(GROUPS).flat().filter((w) => /^[A-Za-z]{4,8}$/.test(w));

export const PUZZLES: Record<string, () => Puzzle> = {
	tambah: () => {
		const [a, b] = [int(12, 89), int(11, 79)];
		return { q: `${a} + ${b} berapa?`, right: String(a + b), wrong: near(a + b, 11) };
	},
	kurang: () => {
		const [a, b] = [int(50, 99), int(11, 49)];
		return { q: `${a} - ${b} berapa?`, right: String(a - b), wrong: near(a - b, 11) };
	},
	kali: () => {
		const [a, b] = [int(3, 12), int(3, 12)];
		return { q: `${a} x ${b} berapa?`, right: String(a * b), wrong: near(a * b, 9) };
	},
	biner: () => {
		const n = int(4, 31);
		return { q: `Biner ${n.toString(2)} itu berapa?`, right: String(n), wrong: near(n, 5), why: `${n.toString(2)} di biner sama dengan ${n}.` };
	},
	heksa: () => {
		const n = int(17, 200);
		const hex = n.toString(16).toUpperCase();
		return { q: `Heksadesimal ${hex} itu berapa?`, right: String(n), wrong: near(n, 14), why: `${Math.floor(n / 16)} x 16, tambah ${n % 16}.` };
	},
	sisa: () => {
		const [a, b] = [int(11, 60), int(3, 9)];
		return { q: `Sisa bagi ${a} oleh ${b}?`, right: String(a % b), wrong: near(a % b, 3) };
	},
	pola: () => {
		const [start, gap, grow] = [int(1, 9), int(2, 7), pick([0, 0, 1])];
		const row = [start];
		for (let i = 0; i < 4; i++) row.push(row[i] + gap + grow * i);
		return { q: `${row.slice(0, 4).join(', ')}, lalu?`, right: String(row[4]), wrong: near(row[4], 4) };
	},
	beda: () => {
		const [a, b] = shuffle(Object.keys(GROUPS));
		const odd = pick(GROUPS[b]);
		return { q: 'Mana yang beda sendiri?', right: odd, wrong: shuffle(GROUPS[a]).slice(0, 2), why: `Yang lain ${a}.` };
	},
	susun: () => {
		const word = pick(WORDS);
		let mixed = word.toUpperCase();
		for (let i = 0; i < 9 && mixed === word.toUpperCase(); i++) mixed = shuffle(Array.from(word.toUpperCase())).join('');
		const same = (w: string) => Array.from(w.toLowerCase()).sort().join('');
		return { q: `Susun hurufnya: ${mixed}`, right: word, wrong: shuffle(WORDS.filter((w) => same(w) !== same(word) && Math.abs(w.length - word.length) < 2)).slice(0, 2) };
	},
	ingat: () => {
		const make = () => Array.from({ length: 4 }, () => pick(['atas', 'bawah', 'kiri', 'kanan'])).join(', ');
		const right = make();
		const wrong = new Set<string>();
		while (wrong.size < 2) {
			const w = make();
			if (w !== right) wrong.add(w);
		}
		return { q: right, right, wrong: Array.from(wrong) };
	},
};

/* ---------- Tebak gerakan dan perintah ---------- */

/** Gerakan yang jelas terbaca tanpa kata, jadi adil untuk ditebak. */
const CLEAR: EncoMoveId[] = ['wave', 'clap', 'salute', 'type', 'newspaper', 'photo', 'trophy', 'flag', 'drink', 'juggle', 'yawn', 'sneeze', 'robot', 'chicken', 'kungfu', 'yoga', 'guitar', 'drums', 'conduct', 'box2', 'rope', 'lift', 'swim', 'hula', 'phone', 'selfie', 'march', 'meditate', 'balloon', 'iceCream', 'strum', 'stretch', 'mime', 'flip', 'nap', 'whistle', 'letter', 'box', 'bag'];
const ORDERS = ENCO_MOVE_IDS.filter((id) => !['talk', 'peek', 'knock', 'lookDown', 'pointDown', 'pointUp', 'surprised', 'puzzled', 'shrug', 'announce'].includes(id));

/* ---------- Pemain ---------- */

type Choice = [label: string, then: () => void];
interface Game {
	tap: () => void;
	stop: () => void;
}

const ORANGE = '#FF8A54';
const BLUE = '#48BEF4';
const HEARTS: [string, string, number] = ['hati', ORANGE, 4];
const STARS: [string, string, number] = ['bintang', ORANGE, 5];

export class Player {
	private get friend(): Friend {
		return (known ??= loadFriend());
	}
	private game: Game | null = null;
	private current = '';
	private recent: string[] = [];
	private greeted = false;
	private stopped = false;

	constructor(
		private enco: OtakEnco,
		private options: () => PlayOptions,
	) {}

	/** Semua babak yang bisa keluar, dengan kelompoknya (null = selalu ada) dan bobotnya. */
	private turns: Record<string, { kind: PlayKind | null; weight: number; when?: () => boolean; run: () => void }> = {
		react: { kind: null, weight: 3, run: () => this.react() },
		page: { kind: 'talk', weight: 3.2, run: () => this.talk(fresh(PAGE_TALKS[this.options().page.id], (t) => mark(t.q))) },
		feeling: { kind: 'talk', weight: 1.2, run: () => this.talk(fresh(FEELINGS, (t) => mark(t.q))) },
		choice: { kind: 'talk', weight: 2.2, run: () => this.choice() },
		recall: { kind: 'talk', weight: 0.8, when: () => Object.keys(this.friend.likes).length > 2, run: () => this.recall() },
		guide: { kind: 'talk', weight: 1.4, when: () => !!this.card(), run: () => this.guide() },
		riddle: { kind: 'riddle', weight: 2, run: () => this.riddle() },
		quiz: { kind: 'riddle', weight: 1.8, run: () => this.quiz() },
		puzzle: { kind: 'riddle', weight: 2.2, run: () => this.puzzle() },
		suit: { kind: 'game', weight: 1.4, run: () => this.suit() },
		coin: { kind: 'game', weight: 0.7, run: () => this.coin() },
		dice: { kind: 'game', weight: 0.7, run: () => this.dice() },
		number: { kind: 'game', weight: 0.9, run: () => this.number() },
		charade: { kind: 'game', weight: 1.8, when: () => this.moves(CLEAR).length > 5, run: () => this.charade() },
		chase: { kind: 'game', weight: 1.4, when: () => this.roams(), run: () => this.chase() },
		hide: { kind: 'game', weight: 1.2, when: () => this.roams(), run: () => this.hideAndSeek() },
		fast: { kind: 'game', weight: 0.9, run: () => this.fast() },
		statue: { kind: 'game', weight: 0.8, run: () => this.statue() },
		order: { kind: 'order', weight: 2, when: () => this.moves(ORDERS).length > 3, run: () => this.order() },
		story: { kind: 'story', weight: 1.2, run: () => this.story() },
		joke: { kind: 'story', weight: 1.2, run: () => this.two(fresh(JOKES, ([q]) => mark(q)), 'laugh') },
		pantun: { kind: 'story', weight: 0.8, run: () => this.two(fresh(PANTUN, ([q]) => mark(q)), 'cheer') },
		thing: { kind: 'talk', weight: 2.6, when: () => seeThings(this.options().page.dashboard === true).length > 0, run: () => this.thing() },
		name: { kind: 'talk', weight: 1.1, when: () => !callName() && this.friend.taps > 3, run: () => this.askName() },
		self: { kind: 'talk', weight: 0.8, when: () => this.friend.taps > 5, run: () => this.aboutMe() },
		compliment: { kind: 'talk', weight: 1.1, run: () => this.say(pick(['thanks', 'heart', 'clap', 'kiss']), freshText(COMPLIMENTS).replace('{n}', callName() ? `, ${callName()}` : ''), { bit: HEARTS }) },
		breath: { kind: 'talk', weight: 0.7, run: () => this.breath() },
		fortune: { kind: 'story', weight: 1.1, run: () => this.two(['Kubaca bola kristalku...', freshText(FORTUNES)], 'shrug') },
		study: { kind: 'story', weight: 1, run: () => this.say(pick(['book', 'type', 'pointUp']), freshText(STUDY)) },
		magic: { kind: 'riddle', weight: 1, run: () => this.magic() },
		watch: { kind: 'riddle', weight: 1.4, when: () => this.moves(CLEAR).length > 5, run: () => this.watch() },
		reflex: { kind: 'game', weight: 1.1, run: () => this.reflex() },
		cups: { kind: 'game', weight: 1, run: () => this.cups() },
		grid: { kind: 'game', weight: 1.2, run: () => this.grid() },
		tug: { kind: 'game', weight: 1, run: () => this.tug() },
		photo: { kind: 'order', weight: 1.3, when: () => this.moves(['selfie']).length > 0, run: () => this.photo() },
		feed: { kind: 'order', weight: 1.1, run: () => this.feed() },
		lullaby: { kind: 'order', weight: 0.8, run: () => this.lullaby() },
		fact: { kind: 'story', weight: 1.4, run: () => this.say(pick(['pointUp', 'book', 'think', 'inspect']), freshText(FACTS)) },
	};

	/** Nama semua babak; dipakai alat uji. */
	get names(): string[] {
		return Object.keys(this.turns);
	}

	stop() {
		this.stopped = true;
		this.endGame();
	}

	/** Menjalankan satu babak tertentu (alat uji). */
	play(name: string) {
		const turn = this.turns[name];
		if (!turn || (turn.when && !turn.when())) return false;
		this.endGame();
		this.enco.sapa(() => turn.run());
		return true;
	}

	tap({ cara, bagian, beruntun }: EncoTap) {
		if (this.stopped) return;
		if (cara === 'tahan') {
			this.endGame();
			return this.enco.main([this.with('shy', { t: 30, ucap: freshText(TOUCH.stroke), bitUlang: ['hati', ORANGE, 0.45] })]);
		}
		if (cara === 'lepas') return this.enco.main([this.with('hug', { t: 2.4, ucap: freshText(TOUCH.thanks), bit: HEARTS })]);
		if (cara === 'gosok') return void (this.game || this.enco.main([this.with('laugh', { t: 2.6, ucap: freshText(TOUCH.stroke), bit: HEARTS })]));

		this.friend.taps++;
		const away = today() - this.friend.last;
		this.friend.last = today();
		saveFriend(this.friend);
		if (this.game) return this.game.tap();
		if (beruntun >= 9) return this.enco.main([this.with('dizzy', { t: 2.4, ucap: 'Ampun, aku pusing!' })]);
		if (beruntun >= 3) return this.enco.main([this.with(pick(['laugh', 'shy', 'spin', 'flip', 'surprised']), { ucap: freshText(TOUCH.again), t: 2.2 })]);

		const milestone = MILESTONES.find(([n]) => n === this.friend.taps);
		const first = !this.greeted;
		this.greeted = true;
		if (milestone) return this.enco.sapa(() => this.say(milestone[2], milestone[1], { bit: STARS }));
		if (first && this.friend.taps === 1) return this.enco.sapa(() => this.say('hello', pick(SAY.first), { bit: HEARTS }));
		if (first && away > 0) return this.enco.sapa(() => this.say('hug', pick(SAY.back), { bit: HEARTS }));
		const turn = this.next(bagian);
		this.enco.sapa(turn);
	}

	private next(part: EncoTap['bagian']): () => void {
		const { kinds } = this.options();
		const open = Object.entries(this.turns).filter(([name, t]) => (t.kind === null || kinds.includes(t.kind)) && !this.recent.includes(name) && (!t.when || t.when()));
		// Babak yang biasanya disambut pengunjung ini lebih sering keluar
		const odds = open.map(([name, t]) => t.weight * fancy(`play:${name}`));
		let r = Math.random() * odds.reduce((n, w) => n + w, 0);
		const [name, turn] = open.find((_, i) => (r -= odds[i]) <= 0) ?? ['react', this.turns.react];
		this.current = name;
		this.recent = [...this.recent, name].slice(-Math.min(5, Math.max(0, open.length - 2)));
		return name === 'react' ? () => this.react(part) : turn.run;
	}

	/* ---------- Alat bantu ---------- */

	private moves(list: readonly EncoMoveId[]) {
		const { allowed } = this.options();
		return list.filter((id) => allowed.includes(encoMove(id).group));
	}
	/** Boleh berpindah tempat: tidak sedang menetap di pojok dashboard dan berjalannya tidak dimatikan. */
	private roams() {
		return !this.enco.pojok && this.enco.pijakan() !== 'cloud' && this.options().allowed.includes('walk');
	}
	private with(id: EncoMoveId, extra: Partial<EncoStep> = {}): EncoStep {
		// Gerakan yang kelompoknya dimatikan pengurus diganti yang netral, kalimatnya tetap
		const move = this.options().allowed.includes(encoMove(id).group) ? id : 'wave';
		const text = extra.ucap ? readingTime(extra.ucap) : 0;
		return step(move, { ...extra, t: Math.max(extra.t ?? Math.min(encoMove(move).time, 3), text) });
	}
	private say(id: EncoMoveId, text: string, extra: Partial<EncoStep> = {}, then?: () => void) {
		this.enco.main([this.with(id, { ucap: text, ...extra })], then);
	}
	private two([a, b]: [string, string], end: EncoMoveId) {
		this.enco.main([this.with('talk', { ucap: a, t: 2.2 }), this.with('pointUp', { ucap: b, t: 2.2 }), this.with(end, { t: 1.6 })]);
	}
	private ask(text: string, choices: Choice[], { id = 'think', even = false, wait = 9 }: { id?: EncoMoveId; even?: boolean; wait?: number } = {}) {
		const { pose, benda } = this.with(id);
		const arm = this.current && `play:${this.current}`;
		const time = wait + readingTime(text);
		if (arm) {
			const ignored = window.setTimeout(() => reward(arm, false), time * 1000 + 400);
			choices = choices.map(([label, then]) => [label, () => {
				window.clearTimeout(ignored);
				reward(arm, true);
				then();
			}]);
		}
		this.enco.ajak(text, choices, { pose, benda }, { lama: time, setara: even, jajar: choices.every(([label]) => label.length <= (choices.length > 2 ? 8 : 11)) });
	}
	/** Menawarkan satu babak lagi; tidak setiap kali, supaya tidak terasa memaksa. */
	private again(run: () => void, chance = 0.6): (() => void) | undefined {
		return Math.random() < chance ? () => this.ask(pick(['Lagi?', 'Satu lagi?', 'Mau lanjut?']), [['Lagi', run], ['Sudah dulu', () => this.say('wave', pick(['Oke, panggil aku kapan saja.', 'Siap. Terima kasih sudah main.', 'Dadah dulu.']))]], { id: 'wave', wait: 6 }) : undefined;
	}
	private result(outcome: 'win' | 'lose' | 'draw', text: string, run?: () => void) {
		if (outcome !== 'draw' && this.current) played(this.current, outcome === 'win');
		if (outcome === 'win') {
			this.friend.wins++;
			saveFriend(this.friend);
		}
		this.say(outcome === 'win' ? 'trophy' : outcome === 'lose' ? 'dance' : 'laugh', `${text} ${pick(SAY[outcome])}`.trim(), { bit: outcome === 'win' ? STARS : ['nada', BLUE, 3] }, run && this.again(run));
	}

	/* ---------- Obrolan ---------- */

	private react(part: EncoTap['bagian'] = 'body') {
		const { page } = this.options();
		const place = PLACES[this.enco.pijakan()] ?? PLACES.floor;
		const from = Math.random();
		const lines = from < 0.35 ? TOUCH[part] : from < 0.65 ? place : pageLines(page);
		const moves: EncoMoveId[] = this.moves(from >= 0.65 ? page.acts : part === 'head' ? ['shy', 'laugh', 'think', 'hug', 'dizzy'] : part === 'feet' ? ['flip', 'surprised', 'march', 'laugh', 'rope'] : ['wave', 'hello', 'laugh', 'clap', 'dab', 'spin', 'proud', 'cheer', 'salute']);
		this.say(pick(moves.length ? moves : ['wave']), freshText(lines.length ? lines : TOUCH.body));
	}
	private talk({ q, answers }: PageTalk) {
		this.ask(q, answers.map(([label, move, replies]) => [label, () => this.say(move, freshText(replies))]), { id: pick(['wave', 'think', 'hello', 'proud']), even: true });
	}
	private choice() {
		const [id, q, a, b, replyA, replyB] = fresh(CHOICES, ([id]) => `p${id}`);
		const choose = (n: 0 | 1, reply: string) => () => {
			this.friend.likes[id] = n;
			saveFriend(this.friend);
			this.say(pick(['clap', 'laugh', 'dab', 'cheer', 'pointUp']), reply);
		};
		this.ask(q, [[a, choose(0, replyA)], [b, choose(1, replyB)]], { even: true });
	}
	/** Mengingat jawaban yang dulu. */
	private recall() {
		const known = CHOICES.filter(([id]) => this.friend.likes[id] === 0 || this.friend.likes[id] === 1);
		if (!known.length) return this.choice();
		const [id, , a, b] = pick(known);
		const mine = this.friend.likes[id] === 0 ? a : b;
		const other = mine === a ? b : a;
		this.ask(`Kamu dulu pilih "${mine}", kan?`, [
			['Masih', () => this.say('hug', 'Ingatanku bagus, kan? Aku catat lagi.', { bit: HEARTS })],
			['Sudah ganti', () => {
				this.friend.likes[id] = mine === a ? 1 : 0;
				saveFriend(this.friend);
				this.say('surprised', `Pindah ke "${other}"? Baik, kuperbarui.`);
			}],
		], { even: true });
	}
	/** Kartu bertautan yang sedang terlihat, untuk dipilihkan. */
	private card(): { link: HTMLAnchorElement; title: string } | null {
		if (this.options().page.dashboard) return null;
		const cards = Array.from(document.querySelectorAll<HTMLElement>('main article, main .ui-card, main li, main a[href]')).filter((el) => !el.closest('.eh,[data-enco-skip],[role="dialog"],nav,header') && onScreen(el));
		for (const el of shuffle(cards)) {
			const link = el.matches('a[href]') ? (el as HTMLAnchorElement) : el.querySelector<HTMLAnchorElement>('a[href]');
			const title = tidy(el.querySelector('h2,h3,h4')?.textContent, 46);
			if (link && title.length > 5 && link.origin === location.origin && link.pathname !== location.pathname) return { link, title };
		}
		return null;
	}
	private guide() {
		const card = this.card();
		if (!card) return this.react();
		const text = pick(['Kupilihkan yang ini: "{x}".', 'Kalau bingung, coba "{x}".', 'Jariku menunjuk "{x}".', 'Firasatku bilang "{x}".']).replace('{x}', card.title);
		this.ask(text, [['Buka', () => card.link.click()], ['Pilihkan lagi', () => (this.card() ? this.guide() : this.react())]], { id: 'pointUp' });
	}

	/* ---------- Tebakan ---------- */

	private solve({ q, right, wrong, why }: Puzzle, run: () => void) {
		this.ask(q, shuffle([right, ...wrong]).map((label) => [label, () => {
			const ok = label === right;
			if (this.current) played(this.current, ok);
			if (ok) {
				this.friend.wins++;
				saveFriend(this.friend);
			}
			this.say(ok ? pick(['cheer', 'clap', 'dab', 'trophy']) : pick(['shrug', 'puzzled', 'laugh']), `${ok ? freshText(SAY.right) : `${freshText(SAY.wrong)} Jawabannya ${right}.`}${why ? ` ${why}` : ''}`, ok ? { bit: STARS } : {}, this.again(run, 0.5));
		}]), { even: true, wait: 14 });
	}
	private riddle() {
		const [q, right, wrong] = fresh(RIDDLES, ([q]) => mark(q));
		this.solve({ q, right, wrong: [wrong] }, () => this.riddle());
	}
	private quiz() {
		const [q, right, a, b, why] = fresh(QUIZ, ([q]) => mark(q));
		this.solve({ q, right, wrong: [a, b], why }, () => this.quiz());
	}
	private puzzle() {
		const name = fresh(Object.keys(PUZZLES), (k) => `s${k}`);
		const puzzle = PUZZLES[name]();
		if (name !== 'ingat') return this.solve(puzzle, () => this.puzzle());
		// Urutannya diperlihatkan dulu, baru ditanyakan
		this.enco.main([this.with('talk', { ucap: `Ingat urutannya: ${puzzle.right}.`, t: 4 }), this.with('spin', { t: 1, ucap: 'Sekarang...' })], () => this.solve({ ...puzzle, q: 'Tadi urutannya yang mana?' }, () => this.puzzle()));
	}

	/* ---------- Permainan ---------- */

	private suit() {
		const hands = ['Batu', 'Gunting', 'Kertas'];
		this.ask('Suit! Satu, dua, tiga...', hands.map((mine, i) => [mine, () => {
			const his = int(0, 2);
			const diff = (his - i + 3) % 3;
			this.result(diff === 0 ? 'draw' : diff === 1 ? 'win' : 'lose', `Aku ${hands[his].toLowerCase()}.`, () => this.suit());
		}]), { id: 'proud', even: true });
	}
	private coin() {
		const sides = ['Angka', 'Gambar'];
		this.ask('Kulempar koin. Angka atau gambar?', sides.map((side) => [side, () => {
			const out = pick(sides);
			this.enco.main([this.with('juggle', { t: 1.5, ucap: 'Hup!' })], () => this.result(out === side ? 'win' : 'lose', `Keluar ${out.toLowerCase()}.`, () => this.coin()));
		}]), { even: true });
	}
	private dice() {
		const guess = (even: boolean) => () => {
			const n = int(1, 6);
			this.enco.main([this.with('juggle', { t: 1.5, ucap: 'Kukocok dadunya...' })], () => this.result((n % 2 === 0) === even ? 'win' : 'lose', `Keluar ${n}, ${n % 2 ? 'ganjil' : 'genap'}.`, () => this.dice()));
		};
		this.ask('Dadu ini keluar ganjil atau genap?', [['Ganjil', guess(false)], ['Genap', guess(true)]], { even: true });
	}
	private number(secret = int(1, 9), from = 1, to = 9, left = 3) {
		if (from === to) return this.result('win', `Tinggal ${secret}, berarti ketemu!`, () => this.number());
		const range = Array.from({ length: to - from + 1 }, (_, i) => from + i);
		const wrong = shuffle(range.filter((n) => n !== secret)).slice(0, 2);
		// Angkanya tidak selalu ada di pilihan pertama, jadi petunjuknya berguna
		const shown = (left < 3 || Math.random() < 0.4 || range.length < 4 ? [secret, ...wrong] : shuffle(range.filter((n) => n !== secret)).slice(0, 3)).sort((a, b) => a - b);
		this.ask(left === 3 ? `Aku memikirkan angka ${from} sampai ${to}. Tebak!` : `Antara ${from} sampai ${to}. Berapa?`, shown.map((n) => [String(n), () => {
			if (n === secret) return this.result('win', `${secret}, betul!`, () => this.number());
			if (left <= 1) return this.result('lose', `Angkanya ${secret}.`, () => this.number());
			this.say('think', n < secret ? 'Lebih besar lagi.' : 'Lebih kecil lagi.', { t: 1.6 }, () => this.number(secret, n < secret ? n + 1 : from, n < secret ? to : n - 1, left - 1));
		}]), { even: true, wait: 12 });
	}
	private charade() {
		const list = this.moves(CLEAR);
		const id = fresh(list, (m) => `g${m}`);
		const others = shuffle(list.filter((m) => m !== id)).slice(0, 2);
		this.enco.main([this.with('talk', { ucap: 'Tebak aku sedang apa.', t: 1.8 }), { ...this.with(id), t: Math.min(encoMove(id).time, 3.6) }], () =>
			this.solve({ q: 'Tadi aku sedang apa?', right: encoMove(id).label, wrong: others.map((m) => encoMove(m).label) }, () => this.charade()),
		);
	}
	private order() {
		const choices: Choice[] = shuffle(this.moves(ORDERS)).slice(0, 3).map((id) => [encoMove(id).label, () => this.enco.main([this.with('salute', { t: 1.1, ucap: pick(['Siap!', 'Laksanakan!', 'Perhatikan baik-baik.', 'Untukmu.']) }), { ...this.with(id), t: Math.min(encoMove(id).time, 4.5) }], this.again(() => this.order(), 0.7))]);
		if (Math.random() < 0.2) choices[2] = ['Istirahat dulu', () => this.enco.main([this.with('wave', { ucap: 'Oke, aku istirahat. Panggil lagi dari jendela chat, ya.', t: 3 })], () => this.options().hide())];
		this.ask(pick(['Suruh aku apa?', 'Aku harus apa?', 'Pilih, nanti kulakukan.', 'Perintahmu, Kapten?']), choices, { id: 'salute', even: true });
	}
	private story() {
		const story = fresh(STORIES, (s) => mark(s[0][1]));
		this.enco.main(story.map(([move, text]) => this.with(move, { ucap: text, t: 2.4 })));
	}

	/* ---------- Permainan yang memakai seluruh halaman ---------- */

	private startGame(seconds: number, tap: () => void, timeUp: () => void, clean?: () => void) {
		this.endGame();
		const timer = window.setTimeout(() => {
			this.endGame();
			if (!this.stopped) timeUp();
		}, seconds * 1000);
		this.game = {
			tap,
			stop: () => {
				window.clearTimeout(timer);
				clean?.();
			},
		};
	}
	private endGame() {
		this.game?.stop();
		this.game = null;
	}
	private chase() {
		let caught = 0;
		this.say('proud', 'Kejar aku! Tangkap tiga kali.', { t: 1.6 }, () => {
			this.startGame(
				30,
				() => {
					if (++caught >= 3) {
						this.endGame();
						return this.enco.sapa(() => this.result('win', 'Tertangkap!', () => this.chase()));
					}
					this.enco.ucap(caught === 1 ? 'Satu! Lagi!' : 'Dua! Satu lagi!', 1400);
					this.enco.bit('bintang', ORANGE, 3);
					this.enco.kabur();
				},
				() => this.enco.sapa(() => this.result('lose', 'Waktunya habis.', () => this.chase())),
			);
			this.enco.kabur();
		});
	}
	private hideAndSeek() {
		this.say('shy', 'Tutup mata. Aku sembunyi, nanti cari, ya.', { t: 2.4 }, () => {
			this.startGame(
				40,
				() => {
					this.endGame();
					this.enco.sapa(() => this.result('win', 'Ketemu!', () => this.hideAndSeek()));
				},
				() => this.enco.sapa(() => this.result('lose', 'Aku di sini!', () => this.hideAndSeek())),
			);
			const wait: EncoStep = { pose: 'diam', t: 38 };
			if (!this.enco.nangkring('intip', undefined, { ...wait, pose: 'tengger' }) && !this.enco.nangkring('gantung', undefined, { ...wait, pose: 'gantung' })) this.enco.kabur();
		});
	}
	private fast() {
		let n = 0;
		this.say('proud', 'Tekan aku sebanyak mungkin, 5 detik. Mulai!', { t: 2 });
		this.startGame(
			7,
			() => {
				n++;
				this.enco.ucap(String(n), 900);
				this.enco.bit('bintang', n % 2 ? ORANGE : BLUE, 1);
			},
			() => {
				const record = n > this.friend.best;
				if (record) this.friend.best = n;
				this.result(n >= 15 ? 'win' : 'draw', n === 0 ? 'Belum ditekan sama sekali.' : `${n} kali!${record ? ' Rekor baru.' : ` Rekormu ${this.friend.best}.`}`, () => this.fast());
			},
		);
	}
	/** Tekan begitu Enco melompat. */
	private reflex() {
		this.say('crouch', 'Tekan aku begitu aku melompat. Jangan duluan!', { t: 2.4 }, () => {
			let go = 0;
			const wait = window.setTimeout(() => {
				go = performance.now();
				this.enco.main([this.with('jump', { t: 2, ucap: 'Sekarang!' })]);
			}, 1300 + Math.random() * 3200);
			this.startGame(
				8,
				() => {
					const ms = Math.round(performance.now() - go);
					this.endGame();
					if (!go) return this.result('lose', 'Terlalu cepat, aku belum lompat.', () => this.reflex());
					this.result(ms < 450 ? 'win' : 'draw', `${ms} milidetik.`, () => this.reflex());
				},
				() => this.result('lose', 'Kelewat!', () => this.reflex()),
				() => window.clearTimeout(wait),
			);
			this.enco.main([this.with('crouch', { t: 7 })]);
		});
	}
	private cups() {
		const spots = ['Kiri', 'Tengah', 'Kanan'];
		this.enco.main([this.with('juggle', { t: 2.4, ucap: 'Bolanya kusembunyikan di bawah gelas...' })], () =>
			this.ask('Di gelas yang mana?', spots.map((spot) => [spot, () => {
				const real = pick(spots);
				this.result(real === spot ? 'win' : 'lose', `Ada di ${real.toLowerCase()}.`, () => this.cups());
			}]), { even: true }),
		);
	}
	/** Tiga sebaris: pengunjung X, Enco O. */
	private grid(board: string[] = Array(9).fill('')) {
		const rows = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
		const won = (who: string) => rows.some((row) => row.every((i) => board[i] === who));
		const free = () => board.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
		const finish = (who: string) => rows.map((row) => ({ row, mine: row.filter((i) => board[i] === who).length, open: row.find((i) => !board[i]) })).find((r) => r.mine === 2 && r.open !== undefined)?.open;
		const ask = (): void => this.ask(board.some(Boolean) ? 'Giliranmu. Kamu X.' : 'Tiga sebaris! Kamu X, pilih kotaknya.', board.map((v, i): Choice => [v || String(i + 1), () => {
			if (v) return ask();
			board[i] = 'X';
			if (won('X')) return this.result('win', 'Tiga sebaris!', () => this.grid());
			if (!free().length) return this.result('draw', 'Penuh, seri.', () => this.grid());
			// Sesekali lengah, supaya bisa dikalahkan
			const move = Math.random() < 0.8 ? finish('O') ?? finish('X') ?? (board[4] ? undefined : 4) : undefined;
			board[move ?? pick(free())] = 'O';
			if (won('O')) return this.result('lose', 'Aku tiga sebaris.', () => this.grid());
			if (!free().length) return this.result('draw', 'Penuh, seri.', () => this.grid());
			ask();
		}]), { even: true, wait: 20 });
		ask();
	}
	private tug() {
		let pull = 0;
		this.say('proud', 'Tarik tambang! Tekan aku secepatnya.', { t: 1.8 }, () => {
			this.startGame(
				6,
				() => {
					pull++;
					this.enco.bit('debu', '#ADBED3', 2);
					this.enco.ucap(pull > 10 ? 'Aduh, licin!' : 'Hrrgh!', 700);
				},
				() => this.result(pull >= 13 ? 'win' : 'lose', `${pull} tarikan.`, () => this.tug()),
			);
			this.enco.main([this.with('pull', { t: 6.5 })]);
		});
	}

	/* ---------- Lebih dekat ---------- */

	/** Membahas benda yang sedang terlihat: video, tag, foto, beasiswa, produk. */
	private thing() {
		const thing = chooseThing(seeThings(this.options().page.dashboard === true));
		if (!thing) return this.react();
		const text = thingLine(thing);
		const { link, kind } = thing;
		const act = pick(THING_SPECS[kind].moves);
		if (!link || link.origin !== location.origin) return this.say(act, text);
		this.ask(text, [['Buka', () => {
			reward(`thing:${kind}`, true);
			link.click();
		}], ['Yang lain', () => {
			reward(`thing:${kind}`, false);
			this.thing();
		}]], { id: act });
	}
	private askName() {
		const text = 'Aku belum tahu namamu. Siapa?';
		const { pose } = this.with('hello');
		this.enco.ajak(text, [['Rahasia', () => this.say('peekFingers', 'Oke, kupanggil Teman saja.')]], { pose }, {
			lama: 16,
			isian: { contoh: 'Nama panggilan', kirim: (value) => {
				const name = rememberName(value);
				this.say(name ? 'joy' : 'puzzled', name ? `Salam kenal, ${name}! Kusimpan di perangkatmu saja.` : 'Itu nama atau kata sandi?', name ? { bit: HEARTS } : {});
			} },
		});
	}
	/** Wataknya sekarang, dan bagaimana mengubahnya. */
	private aboutMe() {
		const now = dominant();
		const { text, moves } = TRAIT_TALK[now];
		const others = shuffle((Object.keys(TRAIT_TALK) as Trait[]).filter((t) => t !== now)).slice(0, 2);
		this.ask(pick(text), [['Aku suka', () => {
			nudge(now, 0.08);
			this.say(pick(moves), 'Kalau begitu aku tetap begini.', { bit: HEARTS });
		}], ...others.map((t): Choice => [TRAIT_TALK[t].wish, () => {
			nudge(t, 0.22);
			nudge(now, -0.08);
			this.say(pick(TRAIT_TALK[t].moves), TRAIT_TALK[t].reply);
		}])], { even: true });
	}
	private breath() {
		const round = [this.with('meditate', { ucap: 'Tarik napas... empat hitungan.', t: 4 }), this.with('meditate', { ucap: 'Tahan...', t: 3 }), this.with('meditate', { ucap: 'Hembuskan pelan-pelan...', t: 5 })];
		this.enco.main([...round, ...round], () => this.say('thanks', 'Lebih enak? Ulangi kapan saja.'));
	}
	/** Tebak pikiran: hasilnya selalu setengah dari angka yang ditambahkan. */
	private magic() {
		const half = int(2, 9);
		const next = (text: string, then: () => void) => this.ask(text, [['Sudah', then]], { id: 'think', wait: 16 });
		next('Pikirkan satu angka. Jangan bilang siapa-siapa.', () => next(`Kalikan dua, lalu tambah ${half * 2}.`, () => next('Bagi dua, lalu kurangi angka pertamamu.', () => this.enco.main([this.with('starGaze', { t: 2, ucap: 'Hmm, kulihat...' })], () => this.say('trophy', `Hasilnya ${half}!`, { bit: STARS }, this.again(() => this.magic(), 0.4))))));
	}
	/** Tiga gerakan berurutan, lalu ditanya salah satunya. */
	private watch() {
		const three = shuffle(this.moves(CLEAR)).slice(0, 3);
		const n = int(0, 2);
		this.enco.main([this.with('salute', { t: 1.6, ucap: 'Perhatikan tiga gerakan.' }), ...three.map((id) => ({ ...this.with(id), t: Math.min(encoMove(id).time, 2) }))], () =>
			this.solve({ q: `Gerakan ${['pertama', 'kedua', 'ketiga'][n]} apa?`, right: encoMove(three[n]).label, wrong: three.filter((_, i) => i !== n).map((id) => encoMove(id).label) }, () => this.watch()),
		);
	}
	private photo() {
		const poses: [string, EncoMoveId][] = shuffle<[string, EncoMoveId]>([['Hormat', 'salute'], ['Gaya dab', 'dab'], ['Swafoto', 'selfie'], ['Pahlawan', 'hero'], ['Kecup jauh', 'kiss'], ['Bersila', 'crossLegs']]).slice(0, 3);
		this.ask('Foto bareng! Aku bergaya apa?', poses.map(([label, id]) => [label, () => {
			this.enco.main([this.with('stretch', { t: 1, ucap: 'Tiga...' }), this.with('proud', { t: 0.9, ucap: 'Dua...' }), this.with('wave', { t: 0.9, ucap: 'Satu...' }), { ...this.with(id, { t: 2.6 }), kilat: 1 }], () => this.say('clap', pick(['Bagus! Kusimpan di ingatanku.', 'Kamu tidak berkedip, hebat.', 'Tangkap layarnya, biar abadi.'])));
		}]), { id: 'photo', even: true });
	}
	private feed() {
		this.ask('Aku lapar. Kasih apa, ya?', [['Es krim', () => this.enco.main([this.with('iceCream', { t: 4.5, ucap: 'Dingin, manis!' })], () => this.say('joy', 'Kenyang. Terima kasih!', { bit: HEARTS }))], ['Teh hangat', () => this.enco.main([this.with('drink', { t: 4.5, ucap: 'Sruput...' })], () => this.say('thanks', 'Hangat sampai ke ekor.'))], ['Pedas level 10', () => this.enco.main([this.with('hot', { t: 3, ucap: 'Huaaah, pedas!' }), this.with('drink', { t: 3.4, ucap: 'Air, air!' })], () => this.say('dizzy', 'Kapok. Besok lagi.'))]], { even: true });
	}
	/** Dinyanyikan sampai tidur; ditekan berarti dibangunkan. */
	private lullaby() {
		this.ask('Aku mengantuk. Nyanyikan?', [['Nina bobo', () => {
			this.startGame(16, () => {
				this.endGame();
				this.enco.main([this.with('surprised', { t: 0.8 }), this.with('stretch', { t: 2, ucap: 'Hoaam. Sudah pagi?' })]);
			}, () => this.say('stretch', 'Tidurku nyenyak. Terima kasih.'));
			this.enco.main([this.with('nodOff', { t: 3, ucap: 'Nina bobo...' }), { ...this.with(pick(['sleepSide', 'curlUp', 'sleepFront']), { t: 14 }), tidur: 1 }]);
		}], ['Jangan tidur', () => this.say('pushup', 'Siap, aku olahraga saja.')]], { id: 'yawn', even: true });
	}
	private statue() {
		const touch = matchMedia('(hover: none)').matches;
		this.say('salute', touch ? 'Lomba diam. Jangan sentuh layar 5 detik.' : 'Lomba diam. Jangan gerakkan kursor 5 detik.', { t: 2.8 }, () => {
			const moved = () => {
				this.endGame();
				this.result('lose', 'Kamu bergerak!', () => this.statue());
			};
			const names = ['pointermove', 'pointerdown', 'wheel', 'keydown'] as const;
			const clean = () => names.forEach((name) => window.removeEventListener(name, moved));
			this.startGame(5, moved, () => this.result('win', 'Hebat, tidak goyang.', () => this.statue()), clean);
			this.enco.main([this.with('statue', { t: 5.5 })]);
			names.forEach((name) => window.addEventListener(name, moved, { passive: true }));
		});
	}
}

/** Banyaknya bahan, untuk pemeriksaan dan dokumentasi. */
export function countPlay() {
	const pages = Object.values(PAGE_TALKS).flat();
	const texts = Object.values(TOUCH).flat().length + Object.values(PLACES).flat().length;
	const talks = pages.length + FEELINGS.length + CHOICES.length;
	const written = texts + talks + RIDDLES.length + QUIZ.length + FACTS.length + JOKES.length + PANTUN.length + STORIES.length + MILESTONES.length;
	const c = CLEAR.length;
	const o = ORDERS.length;
	return { written, talks, puzzles: Object.keys(PUZZLES).length, charades: (c * (c - 1) * (c - 2)) / 2, orders: (o * (o - 1) * (o - 2)) / 6 };
}
export { CLEAR, ORDERS };
