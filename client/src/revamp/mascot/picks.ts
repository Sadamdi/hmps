/**
 * Rekomendasi Enco untuk pengunjung ini. Minatnya (jenis dan tag yang dibuka) disimpan di perangkatnya sendiri dan tidak
 * pernah dikirim ke server; server hanya memberi daftar isi beserta alasannya.
 */
import type { MascotPick, PickKind, PickReason } from '@shared/mascot-picks';
import type { UiConfig } from '@shared/ui-config';
import type { EncoNews } from './brain';
import { shortTitle } from './facts';
import { fancy, onForget } from './mind';
import { onOwnerChange, readPocket, writePocket } from './pocket';

type Suggest = UiConfig['mascot']['suggest'];

const KEY = 'hmps-enco-minat';
interface Taste {
	kinds: Partial<Record<PickKind, number>>;
	tags: Record<string, number>;
	/** Yang sudah dibuka */
	read: string[];
	/** Berapa kali sudah ditawarkan */
	told: Record<string, number>;
}
const EMPTY: Taste = { kinds: {}, tags: {}, read: [], told: {} };
let taste: Taste | undefined;

function load(): Taste {
	if (taste) return taste;
	try {
		const saved = readPocket(KEY);
		taste = saved && typeof saved === 'object' ? { kinds: { ...saved.kinds }, tags: { ...saved.tags }, read: Array.isArray(saved.read) ? saved.read : [], told: { ...saved.told } } : structuredClone(EMPTY);
	} catch {
		taste = structuredClone(EMPTY);
	}
	return taste;
}
const top = (map: Record<string, number>, max: number) => Object.fromEntries(Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, max));
function save() {
	const t = load();
	t.tags = top(t.tags, 40);
	t.told = top(t.told, 120);
	t.read = t.read.slice(-150);
	writePocket(KEY, t);
}
onOwnerChange({ reload: () => (taste = undefined) });
onForget(() => (taste = undefined));

/** Pernah dibuka pengunjung ini. */
export const hasRead = (id: string) => load().read.includes(id);
/** Topik ini sering dibukanya. */
export const likesTag = (tag: string) => (load().tags[tag] ?? 0) >= 2;

/** Beda tiap kunjungan, supaya dua orang dengan minat sama pun tidak mendapat urutan yang sama. */
const session = Math.random();
const dice = (id: string) => {
	let h = Math.floor(session * 2 ** 31);
	for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
	return ((h >>> 0) % 1000) / 1000;
};

const tail = (path: string) => {
	const part = path.split(/[?#]/)[0].replace(/\/+$/, '').split('/').pop() ?? '';
	try {
		return decodeURIComponent(part).toLowerCase();
	} catch {
		return part.toLowerCase();
	}
};
const TOPIC_KIND: Partial<Record<string, PickKind>> = { news: 'news', store: 'product', gallery: 'gallery', works: 'work', events: 'event', campus: 'scholarship' };

/** Yang tautannya menuju halaman daftar, bukan halaman isinya sendiri. */
const LISTS: PickKind[] = ['scholarship', 'media'];
/** Isi yang sedang dibuka, bila halaman ini halaman detail. */
export function pickOnPage(picks: MascotPick[], path: string): MascotPick | undefined {
	const last = tail(path);
	return last ? picks.find((p) => !LISTS.includes(p.kind) && (tail(p.href) === last || p.id.endsWith(`-${last}`))) : undefined;
}

/** Dipanggil tiap pindah halaman: yang dibuka menaikkan minat, minat lama pelan-pelan memudar. */
export function learn(picks: MascotPick[], path: string, topic: string) {
	const t = load();
	const open = pickOnPage(picks, path);
	const kind = open?.kind ?? TOPIC_KIND[topic];
	if (!kind) return;
	for (const k of Object.keys(t.kinds) as PickKind[]) t.kinds[k] = (t.kinds[k] ?? 0) * 0.97;
	t.kinds[kind] = (t.kinds[kind] ?? 0) + (open ? 2 : 0.5);
	if (open) {
		for (const tag of open.tags) t.tags[tag] = (t.tags[tag] ?? 0) * 0.97 + 1;
		t.read = [...t.read.filter((id) => id !== open.id), open.id];
	}
	save();
}

const WEIGHT: Record<PickReason, number> = { live: 4, soon: 3, new: 1.5, rising: 1.4, popular: 1.1, hidden: 1 };
const recent: { kind: PickKind; reason: PickReason | 'taste' }[] = [];

interface Ask {
	picks: MascotPick[];
	suggest: Suggest;
	path: string;
	topic: string;
}

/** Saran berikutnya: cocok dengan minat dan halamannya, tidak mengulang, dan jenis serta alasannya bergantian. */
export function nextPick({ picks, suggest, path, topic }: Ask): { pick: MascotPick; reason: PickReason | 'taste'; because?: string } | null {
	const t = load();
	const here = pickOnPage(picks, path);
	const totalKind = Object.values(t.kinds).reduce((n, v) => n + (v ?? 0), 0) || 1;
	const strongest = Math.max(1, ...Object.values(t.tags));
	const last = recent[recent.length - 1];
	let best: { pick: MascotPick; reason: PickReason | 'taste'; because?: string; score: number } | null = null;
	for (const pick of picks) {
		if (!suggest.kinds.includes(pick.kind) || pick.id === here?.id || t.read.includes(pick.id)) continue;
		const common = here?.tags.find((tag) => pick.tags.includes(tag));
		const liked = [...pick.tags].sort((a, b) => (t.tags[b] ?? 0) - (t.tags[a] ?? 0))[0];
		const likes = liked ? (t.tags[liked] ?? 0) / strongest : 0;
		// Alasan yang baru dipakai diberi giliran belakangan
		const reason = pick.reasons.filter((r) => suggest.reasons.includes(r)).sort((a, b) => WEIGHT[b] - WEIGHT[a] - (last?.reason === b ? 1 : 0) + (last?.reason === a ? 1 : 0))[0];
		const because = common ?? (likes > 0.5 && (t.tags[liked] ?? 0) >= 2 ? liked : undefined);
		const score =
			(reason ? WEIGHT[reason] : because ? 0.8 : 0.3) +
			likes * 1.2 +
			((t.kinds[pick.kind] ?? 0) / totalKind) * 1.2 +
			(common ? 1.5 : 0) +
			(TOPIC_KIND[topic] === pick.kind ? 0.5 : 0) +
			// Jenis yang sering ditekan pengunjung ini didahulukan, yang selalu dibiarkan dijarangkan
			(fancy(`pick:${pick.kind}`) - 1) * 1.3 +
			dice(pick.id) * 2.2 -
			(t.told[pick.id] ?? 0) * 4 -
			recent.slice(-3).filter((r) => r.kind === pick.kind).length * 0.9 -
			(last && last.reason === (reason ?? 'taste') ? 0.8 : 0);
		if (!best || score > best.score) best = { pick, reason: common || !reason ? 'taste' : reason, because, score };
	}
	return best;
}

export function markTold(id: string, kind: PickKind, reason: PickReason | 'taste') {
	const t = load();
	t.told[id] = (t.told[id] ?? 0) + 1;
	recent.push({ kind, reason });
	if (recent.length > 8) recent.shift();
	save();
}

/* ---------- Kalimatnya ---------- */

const NOUN: Record<PickKind, string> = { news: 'Berita', event: 'Event', gallery: 'Album', work: 'Karya', product: 'Produk', scholarship: 'Beasiswa', media: 'Video' };
const ACTION: Record<PickKind, string> = { news: 'Baca', event: 'Lihat event', gallery: 'Lihat foto', work: 'Lihat karya', product: 'Lihat produk', scholarship: 'Lihat beasiswa', media: 'Tonton' };
const BOARD: Partial<Record<PickReason, string>> = { live: 'Sekarang', new: 'Baru!', rising: 'Naik daun', popular: 'Populer' };
/** {x} = judul, {n} = jenisnya, {t} = topik yang disukai */
/** Jenis yang lebih tepat daripada nama kelompoknya: Instagram bukan video, pengumuman bukan selalu beasiswa. */
const isPost = (p: MascotPick) => p.kind === 'media' && p.href.startsWith('/instagram');
const isNotice = (p: MascotPick) => p.kind === 'scholarship' && !p.tags.includes('beasiswa');
export const pickNoun = (p: MascotPick) => (isPost(p) ? 'Unggahan' : isNotice(p) ? 'Pengumuman' : NOUN[p.kind]);
const pickAction = (p: MascotPick) => (isPost(p) ? 'Lihat Instagram' : isNotice(p) ? 'Lihat pengumuman' : ACTION[p.kind]);
type Said = Partial<Record<PickReason | 'taste', string[]>>;
const POST_LINES: Said = { new: ['Instagram kita baru posting: {x}', 'Unggahan baru: {x}', 'Sudah kamu like? {x}'], taste: ['Sudah lihat unggahan ini? {x}', 'Dari Instagram kita: {x}'] };
const NOTICE_LINES: Said = { new: ['Pengumuman {t} baru: {x}', 'Ada kabar soal {t}: {x}', 'Jangan sampai kelewat: {x}'], taste: ['Sudah baca pengumuman ini? {x}', 'Soal {t}: {x}'] };
const LINES: Record<PickReason | 'taste', string[]> = {
	live: ['{x} sedang berlangsung!', 'Lagi jalan sekarang: {x}.'],
	soon: ['{x}, {when}.', 'Catat, ya: {x} {when}.'],
	new: ['Baru terbit: {x}', 'Masih hangat: {x}', '{n} baru: {x}'],
	rising: ['Lagi naik daun: {x}', 'Belakangan banyak yang buka ini: {x}', '{x} mulai ramai, lho.'],
	popular: ['Paling banyak dibuka: {x}', 'Banyak yang suka ini: {x}', 'Favorit pengunjung: {x}'],
	hidden: ['Jarang yang tahu ini: {x}', 'Ini bagus tapi masih sepi: {x}', 'Permata tersembunyi: {x}'],
	taste: ['Kamu suka soal {t}? Coba ini: {x}', 'Masih soal {t}: {x}', 'Sudah lihat ini? {x}', 'Coba intip ini: {x}'],
};
const OWN_LINES: Partial<Record<PickKind, Partial<Record<PickReason | 'taste', string[]>>>> = {
	product: { new: ['{x} baru masuk toko.', 'Toko kedatangan {x}. Lihat, yuk.'], hidden: ['Sudah lihat {x} di toko?', '{x} ada di Encoder Store, lho.', 'Kutemani lihat {x}?'], popular: ['Paling dicari di toko: {x}'] },
	scholarship: { new: ['Ada info beasiswa: {x}', 'Kabar beasiswa baru: {x}. Cek syaratnya.', 'Siapa tahu rezekimu: {x}'], taste: ['Sudah cek info beasiswa? {x}', 'Beasiswa, siapa tahu cocok: {x}'] },
	media: { live: ['Kita sedang siaran langsung: {x}', 'Lagi live sekarang! {x}'], new: ['Video baru: {x}', 'Tayang di YouTube kita: {x}', 'Siapkan camilan. {x}'], taste: ['Istirahat sebentar, tonton {x}?', 'Sudah nonton {x}?'] },
};
let lineTurn = Math.floor(session * 50);

export function pickNews(found: NonNullable<ReturnType<typeof nextPick>>, storePath: string, now = new Date()): EncoNews {
	const { pick, reason, because } = found;
	const title = shortTitle(pick.title);
	const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
	const days = Math.round((midnight(new Date(pick.at)) - midnight(now)) / 86_400_000);
	const when = days <= 0 ? 'hari ini' : days === 1 ? 'besok' : `${days} hari lagi`;
	const topic = isNotice(pick) ? pick.tags[0]?.replace(/^(kkm|ukt)$/, (t) => t.toUpperCase()) : because;
	const own = isPost(pick) ? POST_LINES : isNotice(pick) ? NOTICE_LINES : OWN_LINES[pick.kind];
	const lines = (own?.[reason] ?? LINES[reason]).filter((l) => topic || !l.includes('{t}'));
	const text = lines[lineTurn++ % lines.length].replace('{x}', title).replace('{n}', pickNoun(pick)).replace('{t}', topic ?? '').replace('{when}', when);
	const board = reason === 'soon' ? `H-${Math.max(0, days)}` : reason !== 'taste' ? BOARD[reason] : undefined;
	return {
		id: `saran-${pick.id}`,
		// Papan dan megafon bergantian
		papan: board && (reason === 'live' || reason === 'soon' || lineTurn % 2) ? [board === 'H-0' ? 'Hari ini' : board, title] : undefined,
		teks: text,
		href: pick.kind === 'product' ? `${storePath}/${pick.href}` : pick.href,
		tombol: pickAction(pick),
	};
}

/** Jeda antar saran dalam detik. */
export const PACE: Record<Suggest['pace'], [first: number, next: number]> = { rare: [40, 180], normal: [18, 75], often: [10, 35] };
