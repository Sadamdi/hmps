/**
 * Peta isi situs milik Enco. Tiap kartu, foto, thumbnail, baris fakta, atau tulisan di halaman dicocokkan dengan isi yang
 * sebenarnya, lalu ia bisa mendatangi, menunjuk, dan menceritakannya. Dua sumber:
 *   1. daftar isi dari server (/api/mascot/picks), dicocokkan lewat tautannya;
 *   2. yang tertulis di halaman itu sendiri, jadi isi yang baru terbit atau kartu dari media sosial tetap dikenali.
 * Tidak ada yang perlu didaftarkan saat menambah berita, event, album, produk, karya, atau unggahan.
 */
import { clip, daysUntil, firstSentence, labelled, plainCaption, squeeze, trimNews, whenText, type FactKind } from '@shared/content-facts';
import type { MascotPick, PickKind } from '@shared/mascot-picks';
import { lastVisit } from './diary';
import { hasRead, likesTag } from './picks';

export interface Knowledge {
	/** Kunci tetap, supaya yang belum pernah dibahas didahulukan */
	id: string;
	title: string;
	/** Tulisan untuk menebak topiknya */
	about: string;
	/** Kalimat yang benar tentang isinya; yang paling berguna lebih dulu */
	says: string[];
	entry?: MascotPick;
}

/* ---------- Daftar isi dari server ---------- */

let byLink = new Map<string, MascotPick>();
let storeRoot = '';
let root = '';
const clean = (part: string) => {
	try {
		return decodeURIComponent(part).toLowerCase();
	} catch {
		return part.toLowerCase();
	}
};
/** Alamat menjadi "jenis/akhiran", sama untuk alamat lama maupun baru. */
export function linkKey(href: string): string | null {
	const post = /(?:[?&]v=|youtu\.be\/|\/(?:shorts|live)\/)([\w-]{11})(?![\w-])/.exec(href)?.[1] ?? null;
	if (post) return `media/yt-${post.toLowerCase()}`;
	const insta = /instagram\.com\/(?:p|reel|tv)\/([\w-]+)/.exec(href)?.[1];
	if (insta) return `media/ig-${insta.toLowerCase()}`;
	const path = clean(href.split(/[?#]/)[0]).replace(/\/+$/, '');
	const local = root && path.startsWith(root) ? path.slice(root.length) : path;
	const parts = local.split('/').filter(Boolean);
	if (parts.length < 2) return null;
	const kind: PickKind | null = storeRoot && local.startsWith(`${storeRoot}/`) ? 'product' : parts[0] === 'berita' ? 'news' : parts[0] === 'events' && parts.length > 2 ? 'event' : parts[0] === 'library' ? 'gallery' : parts[0] === 'ruang-mahasiswa' && parts[1] === 'karya' && parts.length === 3 ? 'work' : null;
	return kind && `${kind}/${parts[parts.length - 1]}`;
}
export function setAtlas(picks: MascotPick[], storePath: string, basePath = '') {
	storeRoot = clean(storePath).replace(/\/+$/, '');
	root = clean(basePath).replace(/\/+$/, '');
	byLink = new Map();
	for (const p of picks) {
		if (p.kind === 'scholarship') continue;
		const tail = clean(p.href.split('/').pop() ?? '');
		if (p.kind !== 'media') byLink.set(`${p.kind}/${tail}`, p);
		byLink.set(`${p.kind}/${p.id.slice(p.kind.length + 1).toLowerCase()}`, p);
	}
}
export const atlasSize = () => new Set(byLink.values()).size;
export const entryFor = (href: string) => byLink.get(linkKey(href) ?? '');

/* ---------- Kalimat dari satu isi ---------- */

const NOUN: Record<PickKind, string> = { news: 'berita', event: 'acara', gallery: 'album', work: 'karya', product: 'barang', scholarship: 'beasiswa', media: 'video' };
/** `here`: isi halaman yang sedang dibuka, untuk mencari hubungannya. */
export function entrySays(entry: MascotPick, { here, now = new Date() }: { here?: MascotPick; now?: Date } = {}): string[] {
	const { kind, facts = {}, reasons, tags } = entry;
	const says: string[] = [];
	const add = (...lines: (string | false | undefined | null)[]) => says.push(...lines.filter((l): l is string => !!l));
	const when = whenText(entry.at, now);
	const past = daysUntil(entry.at, now) < 0;
	const met = lastVisit();
	if (reasons.includes('live') && kind === 'media') add('Ini sedang siaran langsung. Masuk, yuk!');
	if (kind === 'event') {
		const over = daysUntil(facts.end ?? entry.at, now) < 0;
		add(!past && when && `Mulainya ${when}. Catat, ya.`, past && !over && 'Yang ini sedang berlangsung!', over && when && `Acaranya ${when}. Ceritanya masih ada di sini.`);
	} else if (past && met && new Date(entry.at) > met) add(`Ini baru terbit sejak kamu terakhir mampir.`);
	if (hasRead(entry.id)) add(`Yang ini sudah pernah kamu buka. Mau diulang?`);
	const common = here && here.id !== entry.id ? tags.find((t) => here.tags.includes(t) && !COMMON.test(t)) : undefined;
	const liked = tags.find((t) => !COMMON.test(t) && likesTag(t));
	add(facts.gist && `Intinya: ${facts.gist}`, facts.gist && `Singkatnya: ${facts.gist}`);
	add(common && `Masih nyambung sama yang kamu baca: soal ${common}.`, liked && `Ini soal ${liked}, kesukaanmu.`);
	add(facts.place && `${kind === 'event' ? 'Tempatnya' : 'Kejadiannya'} di ${facts.place}.`);
	add(!!facts.photos && facts.photos > 1 && `Ada ${facts.photos} foto di album ini.`);
	add(!!facts.price && `Harganya Rp ${facts.price.toLocaleString('id-ID')}.`, !!facts.stock && facts.stock > 0 && facts.stock <= 5 && `Tinggal ${facts.stock}. Siapa cepat, dia dapat.`);
	if (kind !== 'event' && kind !== 'product') add(!!facts.reads && facts.reads >= 20 && `Sudah dibaca ${facts.reads} kali. Kamu berikutnya?`, when && `Terbitnya ${when}.`);
	add(reasons.includes('popular') && `Ini salah satu ${NOUN[kind]} yang paling ramai.`, reasons.includes('rising') && 'Belakangan ini makin banyak yang buka.', reasons.includes('hidden') && 'Jarang dilirik, padahal isinya lengkap.');
	return tidyAll(says);
}
/** Tanpa kembar, tanpa titik sesudah elipsis, dan muat di balon. */
const tidyAll = (list: string[]) => Array.from(new Set(list.map((l) => l.replace(/…\./g, '…')))).filter((l) => l.length <= 130);
/** Tag yang ada di hampir semua isi tidak berarti apa-apa. */
const COMMON = /^(himatif|himatif encoder|encoder|uin malang|uin|teknik informatika|informatika|fst|periode \d+|\d{4})$/i;

/* ---------- Kalimat dari yang tertulis di halaman ---------- */

const FACT_LINES: Record<FactKind, string[]> = {
	place: ['Tempatnya di {v}.', 'Kalau mau ke sana: {v}.'],
	time: ['Waktunya {v}. Jangan telat.', 'Jamnya {v}.'],
	date: ['Tanggalnya {v}.', '{v}. Sudah kulingkari.'],
	result: ['Hasilnya: {v}. Hebat!', '{v}. Tepuk tangan!'],
	agenda: ['Acaranya: {v}.', 'Ini soal {v}.'],
	speaker: ['Yang mengisi: {v}.', 'Ketemu {v} di sini.'],
	price: ['{l}: {v}.', 'Catat, {l}: {v}.'],
	other: ['{l}: {v}.', 'Soal {l}: {v}.'],
};
/** Baris berlabel seperti "Tempat: Aula Rektorat". */
export function factSays(text: string | null | undefined): string[] {
	const fact = labelled(text);
	if (!fact) return [];
	const value = clip(trimNews(fact.value), 74).replace(/[.\s]+$/, '');
	return FACT_LINES[fact.kind].map((l) => l.replace('{v}', value).replace('{l}', fact.label.toLowerCase()).replace(/^./, (c) => c.toUpperCase()));
}
/** Keterangan foto yang benar-benar menerangkan, bukan nama berkas atau "Gallery 3". */
export function captionOf(alt: string | null | undefined): string {
	const t = squeeze(alt);
	return t.length < 12 || !t.includes(' ') || /^(gallery|galeri|foto|image|img|gambar|sampul|upload|thumbnail|logo)\s*[\d#-]*$/i.test(t) || /\.(jpe?g|png|webp|gif)$/i.test(t) ? '' : clip(t.replace(/[.\s]+$/, ''), 84);
}
const COUNTS: [RegExp, (n: string) => string][] = [
	[/([\d.]+)\s*pembaca/i, (n) => `Sudah ${n} pembaca. Kamu berikutnya?`],
	[/([\d.]+)\s*(?:x )?dilihat/i, (n) => `Sudah dilihat ${n} kali.`],
	[/([\d.]+)\s*foto\b/i, (n) => `Isinya ${n} foto.`],
	[/([\d.]+)\s*orang\b/i, (n) => `Di sini ada ${n} orang.`],
	[/([\d.]+)\s*terjual/i, (n) => `Sudah ${n} yang terjual.`],
];
/** Yang bisa diceritakan dari kartu apa pun, dari tulisan di kartunya sendiri. */
function cardSays(el: HTMLElement, now: Date): string[] {
	const text = squeeze(el.textContent).slice(0, 400);
	const says: string[] = [];
	const time = el.querySelector('time[datetime]')?.getAttribute('datetime');
	const when = time ? whenText(time, now) : '';
	if (when) says.push(`Ini dari ${when}.`);
	if (/\bbaru\b/i.test(text.slice(0, 60)) && el.matches('a')) says.push('Masih ada tanda barunya. Hangat!');
	if (/\blive\b|siaran langsung/i.test(text)) says.push('Ini siaran langsung.');
	if (/pre-?order/i.test(text)) says.push('Yang ini sistemnya pre-order.');
	if (/\bhabis\b|sold out/i.test(text)) says.push('Yah, yang ini lagi habis.');
	const price = /Rp\s?[\d.]{4,}/.exec(text)?.[0];
	if (price) says.push(`Harganya ${price.replace(/\.$/, '')}.`);
	for (const [re, make] of COUNTS) {
		const n = re.exec(text)?.[1];
		if (n && n !== '0') says.push(make(n));
	}
	return says;
}
const headingOf = (el: HTMLElement) => squeeze(el.querySelector('h1,h2,h3,h4,b,strong')?.textContent) || squeeze(el.getAttribute('aria-label')).replace(/^(reel|post|video|putar video)\s*:\s*/i, '') || captionOf(el.querySelector('img[alt]')?.getAttribute('alt')) || (el.children.length < 3 ? squeeze(el.textContent) : '');

export type Shape = 'card' | 'photo' | 'fact' | 'passage' | 'heading' | 'action';
/** Semua yang diketahui Enco tentang satu elemen. `says` kosong bila memang tidak ada yang pasti. */
export function knowledgeOf(el: HTMLElement, shape: Shape, now = new Date()): Knowledge {
	const link = el instanceof HTMLAnchorElement ? el : (el.closest('a') ?? (shape === 'card' ? el.querySelector<HTMLAnchorElement>('a[href]') : null));
	const inside = link ? (link.origin === location.origin ? entryFor(link.pathname) : /youtu|instagram/.test(link.hostname) ? entryFor(link.href) : undefined) : undefined;
	const here = entryFor(location.pathname);
	const entry = inside && inside.id !== here?.id ? inside : undefined;
	const title = clip(entry?.title || headingOf(el), 60);
	const known = (says: string[], about = title, id = `${shape}:${link?.getAttribute('href') ?? about.slice(0, 60)}`): Knowledge => ({ id, title, about, says: tidyAll(says), entry });
	if (shape === 'fact') return known(factSays(el.textContent), squeeze(el.textContent));
	if (shape === 'photo') {
		const img = el.matches('img') ? el : el.querySelector('img');
		const caption = captionOf(el.closest('figure')?.querySelector('figcaption')?.textContent) || captionOf(img?.getAttribute('alt'));
		return known(caption ? [`Di foto ini: ${caption}.`, `Lihat, ${caption}.`, `Fotonya: ${caption}.`] : [], caption, `photo:${img?.getAttribute('src')?.slice(-70)}`);
	}
	if (shape === 'heading') {
		// Isi bagiannya, bukan hanya judulnya
		let next = el.nextElementSibling;
		while (next && !/^(P|UL|OL)$/.test(next.tagName) && !/^H[1-6]$/.test(next.tagName)) next = next.nextElementSibling;
		const gist = next && next.tagName === 'P' ? firstSentence(trimNews(next.textContent), 92) : '';
		const name = clip(el.textContent, 46);
		return known([`Bagian ini soal "${name}".`, ...(gist.length > 30 ? [`Intinya: ${gist}`] : [])], `${name} ${gist}`);
	}
	if (shape === 'passage') {
		const bold = Array.from(el.querySelectorAll('strong,b')).map((b) => squeeze(b.textContent)).filter((t) => t.length > 5 && t.length < 60 && !/:$/.test(t));
		const gist = firstSentence(trimNews(el.textContent), 100);
		return known([...bold.slice(0, 3).flatMap((b) => [`Yang penting di sini: ${b}.`, `Perhatikan yang tebal: ${b}.`]), ...(gist.length > 40 ? [`Kubacakan: "${gist}"`] : [])], squeeze(el.textContent).slice(0, 400));
	}
	if (shape === 'action') {
		const label = clip(squeeze(el.getAttribute('aria-label')) || el.textContent, 40);
		return known(label.length > 3 ? [`Tekan ini untuk "${label}".`, `"${label}" ada di sini. Coba tekan.`] : [], label);
	}
	const says = entry ? entrySays(entry, { here, now }) : [];
	const outside = link && title ? link.hostname : '';
	const caption = /instagram|tiktok/.test(outside) ? [`Captionnya: "${clip(plainCaption(entry?.title || headingOf(el)), 88)}"`] : /youtu/.test(outside) ? [`Videonya soal "${clip(title, 80)}".`, `Judulnya "${clip(title, 80)}". Tonton, yuk.`] : [];
	return known([...(caption.length ? [...says.slice(0, 1), ...caption, ...says.slice(1)] : says), ...cardSays(el, now).filter((l) => !/^(Harganya|Sudah \d)/.test(l) || !says.some((s) => /^(Harganya|Sudah dibaca)/.test(s)))], `${title} ${entry?.facts?.gist ?? ''} ${entry?.tags.join(' ') ?? ''}`);
}
