/**
 * Kepribadian Enco untuk satu pengunjung. Tiap perangkat mendapat watak bawaan yang berbeda, lalu wataknya bergeser mengikuti
 * cara pengunjung memperlakukannya, dan Enco belajar ajakan mana yang disukai. Semuanya hitungan kecil di perangkat pengunjung
 * (di bawah 1 KB di sakunya, pocket.ts): tidak ada yang dikirim ke server dan tidak ada model yang diunduh.
 */
import type { MascotActivity } from '@shared/mascot-facts';
import { getGuestIdentity } from '@/lib/guest-identity';
import { emptyPocket, onOwnerChange, readPocket, writePocket } from './pocket';

export const TRAITS = ['cheerful', 'playful', 'calm', 'curious', 'diligent'] as const;
export type Trait = (typeof TRAITS)[number];
export const TRAIT_LABEL: Record<Trait, string> = { cheerful: 'ceria', playful: 'usil', calm: 'kalem', curious: 'kepo', diligent: 'rajin' };

const KEY = 'hmps-enco-jiwa';
interface Mind {
	traits: Record<Trait, number>;
	/** [berhasil, diabaikan] per ajakan: play:suit, pick:news, thing:video, dan seterusnya */
	arms: Record<string, [number, number]>;
	/** Berapa kali datang di tiap jam */
	hours: number[];
	/** Berapa kali membuka tiap topik */
	topics: Record<string, number>;
	name: string;
}
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const born = (): Mind => ({
	traits: Object.fromEntries(TRAITS.map((t) => [t, 0.25 + Math.random() * 0.5])) as Mind['traits'],
	arms: {},
	hours: Array(24).fill(0),
	topics: {},
	name: '',
});

let mind: Mind | undefined;
function load(): Mind {
	if (mind) return mind;
	const fresh = born();
	try {
		const saved = readPocket(KEY);
		if (!saved || typeof saved !== 'object') {
			mind = fresh;
			save();
			return fresh;
		}
		const num = (v: unknown, or: number) => (typeof v === 'number' && Number.isFinite(v) ? v : or);
		mind = {
			traits: Object.fromEntries(TRAITS.map((t) => [t, clamp(num(saved.traits?.[t], fresh.traits[t]))])) as Mind['traits'],
			arms: Object.fromEntries(Object.entries(saved.arms ?? {}).filter((e): e is [string, [number, number]] => Array.isArray(e[1]) && e[1].every((n) => typeof n === 'number' && Number.isFinite(n)))),
			hours: Array.from({ length: 24 }, (_, i) => num(saved.hours?.[i], 0)),
			topics: Object.fromEntries(Object.entries(saved.topics ?? {}).filter((e): e is [string, number] => typeof e[1] === 'number')),
			name: typeof saved.name === 'string' ? cleanName(saved.name) : '',
		};
	} catch {
		mind = fresh;
	}
	return mind;
}
let timer = 0;
/** Ditulis paling sering sekali per dua detik. */
function save() {
	if (timer || typeof window === 'undefined') return;
	timer = window.setTimeout(flush, 2000);
}
function flush() {
	if (!timer) return;
	window.clearTimeout(timer);
	timer = 0;
	writePocket(KEY, mind);
}
onOwnerChange({ flush, reload: () => (mind = undefined) });

/* ---------- Watak ---------- */

export function nudge(trait: Trait, amount = 0.03) {
	const m = load();
	m.traits[trait] = clamp(m.traits[trait] + amount);
	// Watak lain sedikit memudar, jadi yang paling sering dipancing yang menonjol
	for (const t of TRAITS) if (t !== trait) m.traits[t] = clamp(m.traits[t] - amount * 0.15, 0.1);
	save();
}
export const traits = (): Record<Trait, number> => load().traits;
export const dominant = (): Trait => TRAITS.reduce((a, b) => (load().traits[b] > load().traits[a] ? b : a));

/** Pengali tiap kelompok kegiatan, dari wataknya: yang usil lebih sering bercanda, yang kalem lebih sering duduk. */
export function temper(): Record<MascotActivity, number> {
	const t = load().traits;
	const by = (v: number) => 0.65 + v * 0.9;
	return { walk: by((t.cheerful + t.curious) / 2), sit: by(t.calm), sleep: by(t.calm), dance: by(t.cheerful), work: by(t.diligent), play: by(t.playful), talk: by((t.curious + t.cheerful) / 2), news: 1 };
}

/* ---------- Belajar ajakan yang disukai ---------- */

/** Disambut (ditekan, dijawab) atau dibiarkan. Yang lama pelan-pelan dilupakan supaya selera bisa berubah. */
export function reward(arm: string, hit: boolean) {
	const m = load();
	const [a, b] = m.arms[arm] ?? [0, 0];
	m.arms[arm] = hit ? [a * 0.98 + 1, b * 0.98] : [a * 0.98, b * 0.98 + 1];
	const keys = Object.keys(m.arms);
	if (keys.length > 90) for (const k of keys.sort((x, y) => m.arms[x][0] + m.arms[x][1] - m.arms[y][0] - m.arms[y][1]).slice(0, 15)) delete m.arms[k];
	save();
}
/**
 * Pengali peluang satu ajakan, sekitar 0,3 sampai 1,8. Yang belum sering dicoba nilainya masih banyak berubah-ubah, jadi
 * tetap mendapat giliran; yang sudah jelas disukai atau diabaikan makin mantap.
 */
export function fancy(arm: string): number {
	const [a, b] = load().arms[arm] ?? [0, 0];
	const seen = a + b;
	const guess = (a + 1.5) / (seen + 3);
	return clamp(0.4 + 1.2 * (guess + ((Math.random() - Math.random()) * 0.7) / Math.sqrt(seen + 1.5)), 0.3, 1.8);
}

/* ---------- Mengenali pengunjung ---------- */

const NOT_NAMES = /^(aku|saya|kamu|anda|enco|admin|anonim|anonymous|tamu|guest|user|siapa|apa|ini|itu|yang|dan|di|ke|ga|gak|tidak|bukan|adalah|lagi|mau|test|tes|uji|bot)$/i;
/** Nama depan saja, tanpa gelar dan angka. Kosong bila bukan nama. */
export function cleanName(raw: string): string {
	const word = raw.normalize('NFKC').replace(/\b(dr|ir|prof|pak|bu|mas|mbak|kak)\b\.?/gi, ' ').match(/[A-Za-zÀ-ɏ][A-Za-zÀ-ɏ'’]{1,17}/)?.[0] ?? '';
	if (word.length < 2 || NOT_NAMES.test(word)) return '';
	return word === word.toUpperCase() || word === word.toLowerCase() ? word[0].toUpperCase() + word.slice(1).toLowerCase() : word;
}
let account = '';
/** Nama akun yang sedang masuk: dipakai langsung, tidak disimpan di perangkat. */
export const setAccountName = (name: string | null | undefined) => {
	account = name ? cleanName(name) : '';
};
/** Nama yang diberikan sendiri di chat. */
export function rememberName(raw: string): string {
	const name = cleanName(raw);
	if (name) {
		load().name = name;
		save();
	}
	return name;
}
/** Akun yang masuk, lalu yang disebut di chat, lalu nama di kolom komentar. */
export const callName = (): string => account || load().name || cleanName(getGuestIdentity()?.displayName ?? '');

const forgotten = new Set<() => void>();
/** Salinan di memori modul lain ikut dibuang saat pengunjung minta dilupakan. */
export const onForget = (run: () => void) => void forgotten.add(run);
/** Semua yang diingat Enco tentang pengunjung ini dihapus dari perangkatnya. */
export function forget() {
	emptyPocket();
	forgotten.forEach((run) => run());
	mind = born();
	save();
}

/* ---------- Kebiasaan ---------- */

let counted = '';
export function visit(topic: string, path: string, now = new Date()) {
	if (counted === path) return;
	const m = load();
	if (!counted) m.hours[now.getHours()]++;
	counted = path;
	if (topic !== 'general' && topic !== 'dashboard') m.topics[topic] = (m.topics[topic] ?? 0) * 0.98 + 1;
	if (topic === 'news' || topic === 'campus') nudge('diligent', 0.006);
	else if (topic === 'gallery' || topic === 'events') nudge('cheerful', 0.006);
	else if (topic === 'works') nudge('curious', 0.006);
	save();
}

const TOPIC_WORD: Record<string, string> = { news: 'berita', store: 'toko', gallery: 'galeri', works: 'karya mahasiswa', events: 'event', campus: 'halaman prodi', organization: 'himpunan' };

/** Cara bicara tiap watak. {n} = ", Nama" atau kosong. */
const VOICE: Record<Trait, string[]> = {
	cheerful: ['Senang ada kamu di sini{n}!', 'Hari ini rasanya cerah{n}.', 'Yes, ada teman{n}!', 'Aku semangat sekali hari ini!', 'Kamu bikin halaman ini ramai{n}.', 'Tos dulu{n}!', 'Apa pun harinya, kita jalani{n}.', 'Senyum dulu{n}, baru scroll.', 'Yuk{n}, cari yang seru!', 'Hore, kita ketemu lagi{n}!'],
	playful: ['Aku tadi memindahkan satu piksel. Cari, ya{n}.', 'Jangan menoleh{n}... kena!', 'Aku sembunyikan titik komamu.', 'Kalau aku jatuh, itu gaya baru.', 'Psst{n}, tombol itu geli kalau ditekan.', 'Aku menang lomba diam. Lawannya patung.', 'Siapa yang buka tab sebanyak itu{n}?', 'Tadi aku menyamar jadi ikon.', 'Taruhan{n}, kamu pasti menekanku lagi.', 'Aku tahu kamu melihatku{n}.'],
	calm: ['Pelan-pelan saja{n}.', 'Tarik napas dulu{n}.', 'Tidak ada yang perlu buru-buru.', 'Aku temani dari sini{n}.', 'Duduk sebentar itu juga kemajuan.', 'Tenang{n}, semuanya ada waktunya.', 'Sunyi begini enak, ya.', 'Istirahatkan matamu sebentar{n}.', 'Aku di sini kalau kamu butuh{n}.', 'Satu halaman, satu cangkir teh.'],
	curious: ['Kamu lagi cari apa{n}?', 'Itu apa, ya? Kita lihat{n}!', 'Aku penasaran isi halaman ini.', 'Menurutmu kenapa warnanya biru{n}?', 'Aku mau tahu akhir ceritanya.', 'Eh{n}, sudah lihat yang di bawah?', 'Tiap tombol pasti ada alasannya.', 'Kalau diklik jadi apa, ya?', 'Aku mencatat semua yang menarik{n}.', 'Satu pertanyaan lagi, lalu aku diam. Mungkin.'],
	diligent: ['Tugasmu sudah sampai mana{n}?', 'Sedikit demi sedikit{n}, asal jalan.', 'Aku sudah merapikan sudut ini.', 'Catat dulu{n}, ingatan suka lari.', 'Selesaikan satu, baru buka yang lain.', 'Kerja bagus hari ini{n}.', 'Lima menit fokus{n}, kuhitung ya.', 'Simpan pekerjaanmu{n}. Sekarang.', 'Aku lembur menjaga halaman ini.', 'Daftar tugasku: satu, menemani kamu{n}.'],
};

/** Kalimat untuk pengunjung ini saja: watak Enco, namanya, dan kebiasaannya. */
export function personalLines(now = new Date()): string[] {
	const m = load();
	const name = callName();
	const lines = VOICE[dominant()].map((l) => l.replace('{n}', name ? `, ${name}` : ''));
	const visits = m.hours.reduce((n, v) => n + v, 0);
	const hour = now.getHours();
	if (visits >= 4) {
		const near = m.hours[hour] + m.hours[(hour + 1) % 24] + m.hours[(hour + 23) % 24];
		if (near / visits > 0.5) lines.push('Jam segini memang jamnya kamu datang.', 'Tepat waktu seperti biasa.');
		else if (near <= 1) lines.push('Tumben datang jam segini.', 'Jarang-jarang kamu mampir jam segini.');
	}
	const [favorite, count] = Object.entries(m.topics).sort((a, b) => b[1] - a[1])[0] ?? [];
	if (favorite && (count ?? 0) >= 5 && TOPIC_WORD[favorite]) lines.push(`Kamu paling sering buka ${TOPIC_WORD[favorite]}. Aku hafal.`, `Aku jagakan ${TOPIC_WORD[favorite]} untukmu.`);
	if (name) lines.push(`Halo, ${name}.`, `${name}, namamu enak dipanggil.`, `Aku ingat kamu, ${name}.`);
	return lines;
}

/** Ringkasan untuk pemeriksaan. */
export const inspect = () => ({ ...load(), dominant: dominant(), name: callName() });
