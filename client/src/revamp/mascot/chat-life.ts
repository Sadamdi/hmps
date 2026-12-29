/**
 * Kehidupan Enco di jendela chat. Ia keluar dari tombolnya, duduk di tepi jendela, memperhatikan yang diketik, menangkap
 * pesan yang dikirim, masuk ke dalam obrolan untuk mengerjakannya, lalu keluar lagi menunjukkan jawabannya.
 * Jendela chatnya hanya mengabarkan kejadian lewat `tellChat()`; tanpa Enco 3D, chat berjalan seperti biasa.
 * Berlaku di semua obrolan: chat Enco, chat penjual, kotak masuk toko, dan form komentar. Di tiga yang terakhir yang
 * menjawab adalah orang, jadi Enco hanya mengantar, menemani menunggu, dan mengabarkan balasan; isinya tidak ia ketahui.
 */
import type { EncoMoveId } from '@shared/enco-moves';
import type { MascotActivity } from '@shared/mascot-facts';
import type { UiConfig } from '@shared/ui-config';
import type { EncoStep, OtakEnco } from './brain';
import type { ChatEvent, ChatPlace } from './chat-events';
import { CHAT_SAY, EDGE_MOVES, FORGET_PATTERN, HEAD_MOVES, INTENTS, NAME_PATTERNS, PEOPLE_MOVES, PEOPLE_SAY, QUESTIONS, REPLY_MOVES, WAIT_MOVES, WORK_MOVES, WORK_STEPS } from './chat-lines';
import { did } from './diary';
import { callName, fancy, forget, nudge, rememberName, reward } from './mind';
import { pick, readingTime, step } from './scenes';

interface Options {
	topic: keyof UiConfig['mascot']['messages'];
	allowed: readonly MascotActivity[];
	speech: boolean;
}
type Seat = 'edge' | 'head' | 'work';

const button = () => document.querySelector<HTMLElement>('.ai-chat-btn');
const HEARTS: [string, string, number] = ['hati', '#FF8A54', 4];
const STARS: [string, string, number] = ['bintang', '#FF8A54', 5];

export class ChatLife {
	private open = false;
	private seat: Seat = 'edge';
	private recent: string[] = [];
	private typedAt = 0;
	private listening = 0;
	private busySince = 0;
	private waited = 0;
	private doing: EncoMoveId = 'think';
	private asked = 0;
	private openedAt = 0;
	private pending: EncoStep[] | null = null;
	private timers = new Set<number>();
	private watch = 0;
	private seatedAt = 0;
	private where: ChatPlace = 'ai';
	private box: HTMLElement | null = null;

	constructor(
		private enco: OtakEnco,
		private options: () => Options,
	) {
		if (document.querySelector('[data-chat-panel="ai"]')) this.tell({ type: 'open' });
	}

	/** Jendela obrolan yang sedang ditemani. */
	private panel(): HTMLElement | null {
		if (this.box?.isConnected) return this.box;
		return (this.box = document.querySelector<HTMLElement>(`[data-chat-panel="${this.where}"]`));
	}
	/** Mencari di dalam jendela itu saja: beberapa obrolan bisa ada di satu halaman. */
	private find<T extends HTMLElement>(selector: string): T | null {
		return this.panel()?.querySelector<T>(selector) ?? null;
	}
	private get people() {
		return this.where !== 'ai';
	}

	stop() {
		this.timers.forEach((t) => window.clearTimeout(t));
		window.clearInterval(this.watch);
		this.enco.tamu = null;
	}

	tell(event: ChatEvent) {
		const where = event.where ?? 'ai';
		if (event.type === 'open') {
			const box = event.el ?? document.querySelector<HTMLElement>(`[data-chat-panel="${where}"]`);
			if (this.open && this.where === where && this.box === box) return;
			this.where = where;
			this.box = box;
			return this.onOpen();
		}
		// Kabar dari obrolan yang sudah tidak ditemani
		if (!this.open || where !== this.where) return;
		if (event.type === 'close') return this.onClose();
		if (event.type === 'type') return this.onType(event.text);
		if (event.type === 'send') return this.onSend(event.text);
		if (event.type === 'step') return this.onStep(event.label);
		if (event.type === 'reply') return this.onReply(event.text, event.hasLink);
		if (event.type === 'sent') return this.onSent();
		if (event.type === 'news') return this.onNews();
		if (event.type === 'error') return this.say('sad', CHAT_SAY.error, { t: 3 }, true);
		if (event.type === 'attach') return this.say('inspect', CHAT_SAY.attach);
		if (event.type === 'new') return this.say('salute', CHAT_SAY.fresh);
		if (event.type === 'history') return this.act([this.move('book', { t: 5 })]);
		if (event.type === 'delete') return this.act([this.move('sad', { t: 2 })]);
	}

	/* ---------- Alat bantu ---------- */

	private after(ms: number, run: () => void) {
		const t = window.setTimeout(() => {
			this.timers.delete(t);
			run();
		}, ms);
		this.timers.add(t);
	}
	private move(id: EncoMoveId, extra: Partial<EncoStep> = {}): EncoStep {
		return step(id, { ...extra, t: Math.max(extra.t ?? 2.4, extra.ucap ? readingTime(extra.ucap) : 0) });
	}
	private line(list: readonly string[]) {
		const name = callName();
		return pick(list).replace('{n}', name ? `, ${name}` : '');
	}
	/** Duduk di tepi bila di atas jendelanya masih ada ruang; kalau tidak, di bingkai fotonya. */
	private sit(...steps: EncoStep[]) {
		const el = this.panel();
		if (!el) return;
		this.seatedAt = Date.now();
		// Menunggu balasan orang: duduk di sebelah pesan terakhir, kalau tempatnya ada
		const wait = this.people ? this.find('[data-enco-seat="work"]') : null;
		this.enco.tinggiNaik = this.people ? 70 : undefined;
		if (wait && this.enco.masuk(wait, ...steps)) this.seat = 'work';
		else if (this.enco.naik(this.find('[data-enco-edge]') ?? el, 0.62 + Math.random() * 0.2, ...steps)) this.seat = 'edge';
		else if (this.enco.masuk(this.find('[data-enco-seat="head"]') ?? el, ...steps)) this.seat = 'head';
	}
	/** Di bingkai kepala jendela balonnya akan menutupi obrolan, jadi ia hanya bergerak. */
	private get talks() {
		return this.options().speech && this.seat !== 'head' && !(this.people && this.seat === 'work');
	}
	private act(steps: EncoStep[]) {
		if (this.enco.pijakan() === 'floor') return this.sit(...steps);
		this.enco.langsung(steps);
	}
	private say(id: EncoMoveId, lines: readonly string[], extra: Partial<EncoStep> = {}, back = false) {
		const steps = [this.move(id, { ...extra, ucap: this.talks ? this.line(lines) : undefined })];
		if (back) this.sit(...steps);
		else this.act(steps);
	}
	private choose(list: readonly EncoMoveId[]): EncoMoveId {
		const open = list.filter((m) => !this.recent.includes(m));
		const best = (open.length ? open : [...list]).map((m) => ({ m, v: fancy(`chat:${m}`) * Math.random() })).sort((a, b) => b.v - a.v)[0].m;
		this.recent = [...this.recent, best].slice(-7);
		return best;
	}

	/* ---------- Kejadian ---------- */

	private onOpen() {
		this.open = true;
		this.busySince = 0;
		this.openedAt = Date.now();
		this.typedAt = Date.now();
		this.enco.tamu = () => this.idle();
		this.enco.ucap('');
		const hello = this.move(pick(['hello', 'wave', 'salute', 'joy']), { t: 2, ucap: this.options().speech && Math.random() < 0.7 ? this.line(this.people ? PEOPLE_SAY[this.where as Exclude<ChatPlace, 'ai'>].open : CHAT_SAY.open) : undefined });
		if (!this.people) did('chat', '');
		// Menunggu jendelanya selesai membuka, supaya ia mendarat di tempat yang benar
		this.after(260, () => this.open && this.sit(hello));
		window.clearInterval(this.watch);
		this.watch = window.setInterval(() => this.settle(), 700);
	}
	/** Papan ketik HP mengubah tinggi jendela: tempat duduknya disesuaikan. */
	private settle() {
		if (!this.panel()) return this.onClose();
		const where = this.enco.pijakan();
		if (this.busySince) {
			const slot = this.find('[data-enco-seat="work"]');
			if (slot && !this.enco.diDalam(slot) && Date.now() - this.seatedAt > 3500) this.dive();
			return;
		}
		// Masih dalam perjalanan ke tempat duduknya
		if (Date.now() - this.seatedAt < 2600) return;
		if (where === 'floor' || (this.seat === 'edge' && where !== 'card' && where !== 'peek') || (this.seat === 'work' && !this.find('[data-enco-seat="work"]')) || (this.people && this.seat !== 'work' && this.find('[data-enco-seat="work"]'))) this.sit();
	}
	private onClose() {
		this.open = false;
		this.busySince = 0;
		window.clearInterval(this.watch);
		this.timers.forEach((t) => window.clearTimeout(t));
		this.timers.clear();
		this.enco.tamu = null;
		this.pending = null;
		this.enco.tinggiNaik = undefined;
		// Selesai berkomentar atau chat penjual: turun dan lanjut berjalan
		if (this.people) return this.enco.keluar(this.move('wave', { t: 1.6 }));
		const home = button();
		// Menyelam kembali ke tombolnya; dari sana ia keluar sendiri setelah beberapa saat
		if (!home || !this.enco.masuk(home, this.move('wave', { t: 1.8 }), this.move('peekFingers', { t: 2.6 }))) this.enco.keluar();
	}

	private onType(text: string) {
		const now = Date.now();
		const field = this.find('[data-chat-input]');
		if (this.busySince || now - this.listening < 1900) {
			this.typedAt = now;
			return;
		}
		this.listening = now;
		const fresh = now - this.typedAt > 4000;
		this.typedAt = now;
		const look = { lirik: field ?? undefined, hadap: -0.25 } as Partial<EncoStep>;
		if (/\?\s*$/.test(text)) return this.act([this.move('puzzled', { ...look, t: 2.2, bit: ['tanya', '#48BEF4', 1] })]);
		if (text.length > 140 && !this.recent.includes('type')) {
			this.recent.push('type');
			return this.say('type', CHAT_SAY.long, { ...look, t: 4 });
		}
		// Melongok ke kolom tulis dengan cara yang berganti-ganti
		const pose: EncoMoveId = this.seat === 'edge' ? pick(fresh ? ['lookDown', 'crouch'] : ['lookDown', 'lounge', 'crouch', 'lookDown']) : pick(['think', 'peekFingers']);
		this.act([this.move(pose, { ...look, t: 2.4 })]);
	}

	/** Terkirim ke orang: suratnya sudah diterima, sekarang menunggu. */
	private onSent() {
		if (!this.people) return;
		const lines = PEOPLE_SAY[this.where as Exclude<ChatPlace, 'ai'>];
		this.busySince = 0;
		if (this.where === 'comment') did('comment');
		const target = this.find('[data-chat-last]') ?? document.querySelector<HTMLElement>('[data-comment-new]');
		this.after(450, () => this.open && this.act([this.move(pick(PEOPLE_MOVES.sent), { t: 2.6, bit: STARS, lirik: target ?? undefined, ucap: this.options().speech && this.seat === 'edge' ? this.line(lines.sent) : undefined })]));
	}
	/** Ada balasan baru dari orang. */
	private onNews() {
		if (!this.people) return;
		const lines = PEOPLE_SAY[this.where as Exclude<ChatPlace, 'ai'>];
		this.seat = 'edge';
		this.sit(this.move(pick(PEOPLE_MOVES.news), { t: 2.6, bit: STARS, ucap: this.options().speech ? this.line(lines.news) : undefined }));
	}
	private onSend(text: string) {
		if (this.people) {
			this.fly();
			return this.after(520, () => this.open && this.act([this.move('letter', { t: 1.4 }), this.move('march', { t: 1.6 })]));
		}
		did('ask', '');
		const low = text.toLowerCase();
		this.pending = null;
		if (FORGET_PATTERN.test(low)) {
			forget();
			this.pending = [this.move('bow', { t: 3, ucap: this.line(CHAT_SAY.forget) })];
		} else {
			const said = NAME_PATTERNS.map((p) => p.exec(text)?.[1]).find(Boolean);
			const name = said ? rememberName(said) : '';
			if (name) this.pending = [this.move('hello', { t: 3, ucap: `Salam kenal, ${name}!`, bit: HEARTS })];
		}
		const intent = INTENTS.find(([p]) => p.test(low));
		if (intent && !this.pending) {
			const [, moves, lines] = intent;
			const allowed = moves.filter((m) => m);
			const id = pick(allowed);
			this.pending = [this.move(id, { t: 3.4, ucap: this.talks ? pick(lines) : undefined })];
			if (['hug', 'heart', 'thanks', 'kiss'].includes(id)) this.pending[0].bit = HEARTS;
			nudge(/joget|haha|lucu/.test(low) ? 'cheerful' : /\?/.test(low) ? 'curious' : 'calm', 0.01);
		}
		this.busySince = Date.now();
		this.waited = 0;
		this.doing = 'think';
		this.fly();
		const first = this.pending ?? [];
		this.pending = null;
		this.after(520, () => {
			if (!this.busySince) return;
			// Permintaannya dilakukan dulu di tepi, baru masuk bekerja
			this.act([this.move('letter', { t: 0.9 }), ...first]);
			this.after(900 + first.reduce((n, s) => n + s.t * 1000, 0), () => this.busySince && this.dive());
		});
	}
	/** Pesannya melayang dari tombol kirim ke tangan Enco. */
	private fly() {
		const from = this.find('[data-chat-send]')?.getBoundingClientRect();
		if (!from || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		const letter = document.createElement('i');
		letter.className = 'eh-surat';
		document.body.append(letter);
		const [x0, y0, x1, y1] = [from.left, from.top, this.enco.x - 13, this.enco.y - this.enco.tBiasa * 0.45];
		const at = (q: number, lift: number, turn: number, size: number) => `translate(${x0 + (x1 - x0) * q}px, ${y0 + (y1 - y0) * q - lift}px) rotate(${turn}deg) scale(${size})`;
		letter.animate([{ transform: at(0, 0, 0, 0.7), opacity: 0 }, { transform: at(0.1, 24, -12, 1), opacity: 1, offset: 0.15 }, { transform: at(0.6, 46, 10, 1.1), offset: 0.6 }, { transform: at(1, 0, 0, 0.8), opacity: 1 }], { duration: 560, easing: 'cubic-bezier(0.45, 0, 0.3, 1)' }).onfinish = () => letter.remove();
	}
	/** Masuk ke dalam obrolan, di sebelah gelembung yang sedang disusun. */
	private dive() {
		const slot = this.find('[data-enco-seat="work"]');
		this.seatedAt = Date.now();
		if (slot && this.enco.masuk(slot, ...this.working())) this.seat = 'work';
	}
	private working(): EncoStep[] {
		const seconds = (Date.now() - this.busySince) / 1000;
		const next = WAIT_MOVES[this.waited];
		if (next && seconds > next[0]) {
			this.waited++;
			return [this.move(next[1], { t: 3.6, ucap: this.talks ? next[2] : undefined })];
		}
		// Berpaling sebentar seperti orang yang mengingat-ingat, lalu kembali bekerja
		return Math.random() < 0.3 ? [{ ...this.move('think', { t: 1.8 }), hadap: pick([-0.5, 0.5]) }] : [this.move(this.doing, { t: 2.8, hadap: pick([-0.15, 0, 0.15]) })];
	}
	private onStep(label: string) {
		const known = WORK_STEPS.find(([p]) => p.test(label));
		const next = known ? known[1] : pick(WORK_MOVES);
		if (next === this.doing) return;
		this.doing = next;
		if (this.enco.diDalam()) this.enco.langsung([this.move(next, { t: 3 })]);
	}
	private onReply(text: string, hasLink: boolean) {
		const early = this.pending;
		this.pending = null;
		this.busySince = 0;
		this.typedAt = Date.now();
		const target = this.find('[data-chat-last]');
		const look = { lirik: target ?? undefined } as Partial<EncoStep>;
		const sorry = /\b(maaf|belum (?:ada|tersedia|punya)|tidak (?:ada|ditemukan|tersedia|bisa))\b/i.test(text.slice(0, 160));
		const talk = this.talks && Math.random() < 0.6;
		const steps = sorry
			? [this.move('shrug', { ...look, ucap: talk ? this.line(CHAT_SAY.sorry) : undefined })]
			: [this.move(hasLink ? 'pointDown' : this.choose(REPLY_MOVES), { ...look, t: 2.6, bit: STARS, ucap: talk ? this.line(CHAT_SAY.reply) : undefined }), this.move('lookDown', { ...look, t: Math.min(9, 2 + text.length * 0.012) })];
		this.sit(...(early ?? []), ...steps);
	}

	/* ---------- Di sela-sela ---------- */

	/** Dipanggil Enco tiap kali langkahnya habis. */
	private idle(): EncoStep[] {
		if (this.busySince) return this.working();
		const quiet = (Date.now() - this.typedAt) / 1000;
		const field = this.find<HTMLTextAreaElement>('[data-chat-input]');
		if (this.seat === 'work' && this.people) return [this.move(this.choose(quiet > 40 ? PEOPLE_MOVES.long : PEOPLE_MOVES.wait), { t: 3.4 })];
		if (this.seat === 'head') return [this.move(this.choose(HEAD_MOVES), { t: 3 })];
		if (field?.value.trim() && quiet > 6 && quiet < 14 && !this.recent.includes('sit')) {
			this.recent.push('sit');
			return [this.move('crossLegs', { t: 4, ucap: this.talks ? this.line(CHAT_SAY.pause) : undefined })];
		}
		if (quiet > 75) return [this.move('yawn', { t: 2.2 }), { ...this.move(pick(['sleepSide', 'curlUp', 'sleepFront']), { t: 14 }), tidur: 1 } as EncoStep];
		if (!this.people && field && !field.value && !field.disabled && this.talks && this.asked < 3 && Date.now() - this.openedAt > 9000 && quiet > 12 + this.asked * 25 && document.activeElement !== field) {
			this.asked++;
			this.after(60, () => this.suggest());
			return [this.move('think', { t: 1 })];
		}
		if (Math.random() < 0.28) return [this.enco.kePetak(Math.random(), Math.random() < 0.25 ? { mundur: 1 } : undefined), this.move('wave', { t: 1 })];
		return [this.move(this.choose(EDGE_MOVES), { t: 4 + Math.random() * 3 })];
	}
	/** Menawarkan pertanyaan yang cocok dengan halamannya; yang dipilih ditulis di kolom, pengunjung yang mengirim. */
	suggest() {
		if (!this.open || this.busySince) return;
		const list = QUESTIONS[this.options().topic]?.length ? QUESTIONS[this.options().topic] : QUESTIONS.general;
		const two = [...list].sort(() => Math.random() - 0.5).slice(0, 2);
		let answered = false;
		this.enco.ajak(pick(['Bingung mulai dari mana?', 'Coba tanya ini:', 'Aku bisa jawab ini:']), two.map((q) => [q, () => {
			answered = true;
			reward('chat:suggest', true);
			window.dispatchEvent(new CustomEvent('hmps:chat-fill', { detail: q }));
		}]), { pose: 'pikir' }, { lama: 10, setara: true });
		this.after(11_000, () => answered || reward('chat:suggest', false));
	}
}
