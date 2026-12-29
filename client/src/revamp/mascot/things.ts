/**
 * Benda di halaman yang dikenali Enco: thumbnail video, unggahan media sosial, tag, foto orang, lini masa sejarah, visi misi,
 * beasiswa, produk, dan seterusnya. Dikenali dari tautan, bentuk, dan judulnya, jadi halaman baru ikut dikenali tanpa
 * menambah kode. Isi sebenarnya (inti berita, tempat, harga, keterangan foto) diambil dari peta isi, atlas.ts. Yang tidak terbaca dari bentuknya bisa ditandai `data-enco-thing="<nama>"`.
 */
import { encoMove, type EncoMoveId } from '@shared/enco-moves';
import { knowledgeOf, type Knowledge, type Shape } from './atlas';
import type { EncoScene } from './brain';
import { fancy } from './mind';
import { createMemory, mark, onScreen, pick, readingTime, step, tidy } from './scenes';
import { SUBJECTS, subjectOf } from './subjects';

export const THINGS = ['video', 'social', 'tag', 'person', 'history', 'vision', 'mission', 'emblem', 'timeline', 'scholarship', 'announcement', 'product', 'work', 'album', 'news', 'event', 'map', 'calendar', 'document', 'stats', 'comment', 'question', 'curriculum', 'partner', 'illustration', 'fact', 'photo', 'heading', 'passage', 'action'] as const;
export type ThingKind = (typeof THINGS)[number];

interface ThingSpec {
	/** Pemilih langsung; yang pertama cocok dipakai */
	find: string;
	/** Atau: bagian yang judulnya cocok dengan ini */
	title?: RegExp;
	moves: EncoMoveId[];
	/** {x} = tulisan pada bendanya; baris tanpa {x} selalu bisa dipakai */
	lines: string[];
	/** Cara mendekatinya */
	way?: '' | 'intip' | 'gantung';
	/** Cara membaca isinya (atlas.ts); bawaannya kartu */
	shape?: Shape;
	/** Teman sejenisnya ikut bergoyang bergantian */
	wave?: boolean;
}

/** Tempat tulisan panjang: isi berita, event, dan halaman prodi. */
const READING = 'article,.prose,.berita-content,[data-reading]';

/** Diperiksa dari atas: yang lebih khusus lebih dulu. */
export const THING_SPECS: Record<ThingKind, ThingSpec> = {
	video: { find: 'a[href*="youtu"]:has(img),button:has(img[src*="ytimg"]),iframe[src*="youtu"],video', way: '', moves: ['sit', 'crossLegs', 'iceCream', 'clap', 'dance'], lines: ['Duduk dulu, filmnya mau mulai.', 'Aku pesan kursi paling depan.', 'Tekan putar, aku siap menonton.', 'Ada aku di menit ke berapa, ya?', 'Volume pelan-pelan, ini kampus.', 'Habis satu video, lanjut belajar.', 'Judulnya "{x}". Menarik.'] },
	social: { find: 'a[href*="instagram.com/"]:has(img),a[href*="tiktok.com/"]:has(img)', way: 'intip', moves: ['selfie', 'photo', 'kiss', 'heart', 'peekFingers'], lines: ['Aku kasih hati satu. Eh, dua.', 'Fotonya estetik.', 'Sudah ikuti akunnya?', 'Aku mau masuk unggahan berikutnya.', 'Captionnya pasti dipikir tiga hari.', 'Tandai aku kalau fotoku bagus.'] },
	tag: { find: '.ui-tag,.ui-chip,[data-tag]', way: '', wave: true, moves: ['whistle', 'conduct', 'dance', 'rope', 'jump'], lines: ['Tag, menari!', 'Tag "{x}" ini tombol, lho.', 'Aku main lompat-lompatan di atas tag.', 'Pilih satu, isinya langsung berubah.', 'Satu, dua, tiga, goyang!', 'Kata kuncinya "{x}".'] },
	person: { find: '[data-enco-thing="person"],[data-person],.w-org-face', moves: ['salute', 'bow', 'wave', 'hug', 'photo'], lines: ['Halo, Kak!', 'Hormat dulu.', 'Fotonya keren.', 'Orang di balik kegiatan himpunan.', 'Kenalan, yuk.', 'Senyumnya menular.'] },
	history: { find: '.ui-history', title: /sejarah|perjalanan/i, way: '', moves: ['book', 'inspect', 'think', 'starGaze', 'march'], lines: ['Dulu aku belum ada di tahun itu.', 'Tiap tahun ada pengurusnya, ada ceritanya.', 'Kita naik mesin waktu sebentar.', 'Sejarah itu commit yang tidak dihapus.', 'Aku membayangkan rapat pertamanya.', 'Geser tahunnya, ceritanya berganti.'] },
	vision: { find: '.ui-vision', title: /^visi/i, moves: ['hero', 'pointUp', 'meditate', 'starGaze'], lines: ['Ini arah kita semua.', 'Visi itu bintang utaranya.', 'Kubaca keras-keras di dalam hati.', 'Kalimatnya panjang, niatnya lebih panjang.'] },
	mission: { find: '.ui-mission', title: /^misi/i, moves: ['march', 'salute', 'pushup', 'type'], lines: ['Misi diterima!', 'Nomor satu dulu, baru nomor dua.', 'Daftar tugas yang mulia.', 'Aku ambil satu misi. Yang paling ringan.', 'Siap laksanakan.'] },
	emblem: { find: '[data-enco-thing="emblem"]', title: /lambang|logo|filosofi/i, moves: ['proud', 'inspect', 'salute', 'spin'], lines: ['Tiap bagian lambang ada artinya.', 'Lambang yang sama ada di bajuku.', 'Putar lambangnya, cantik dari semua sisi.', 'Aku pakai ini dengan bangga.'] },
	timeline: { find: '.ui-timeline', title: /linimasa|jadwal acara|agenda/i, moves: ['pointDown', 'flag', 'march', 'think'], lines: ['Dari atas ke bawah, urut waktunya.', 'Acara berikutnya yang mana?', 'Kalenderku penuh acara himpunan.', 'Aku lari dari Januari sampai Desember.'] },
	scholarship: { find: '[data-enco-thing="scholarship"]', title: /beasiswa/i, moves: ['cheer', 'trophy', 'clap', 'pointDown', 'joy'], lines: ['Ada info beasiswa. Baca syaratnya, ya.', 'Berkasnya disiapkan dari sekarang.', 'Cek tanggal tutupnya di situs resminya.', 'Coba daftar. Yang tidak dicoba pasti tidak lolos.', 'Beasiswa "{x}", mungkin cocok untukmu.', 'Aku doakan lolos.'] },
	announcement: { find: '[data-enco-thing="announcement"]', title: /pengumuman|kabar terbaru|info kampus/i, moves: ['announce', 'letter', 'whisper', 'pointDown'], lines: ['Pengumuman! Baca dulu, baru panik.', 'Yang paling baru ada di atas.', 'Sst, ada kabar dari kampus.', 'Simpan tautannya kalau penting.'] },
	product: { find: 'a[href*="encoderstore/" i]:has(img),a[href*="/toko/"]:has(img)', way: '', moves: ['bag', 'inspect', 'proud', 'spin', 'thanks'], lines: ['"{x}" cocok untukmu.', 'Yang ini boleh dipegang-pegang.', 'Kubantu bawakan sampai kasir.', 'Beli di sini sama dengan mendukung himpunan.', 'Pilih ukurannya dulu, ya.', 'Aku mau satu. Ukuran burung hantu.'] },
	work: { find: 'a[href*="/ruang-mahasiswa/karya/"]:has(img)', way: '', moves: ['clap', 'inspect', 'type', 'thanks', 'joy'], lines: ['"{x}" buatan mahasiswa sini.', 'Yang bikin pasti begadang.', 'Coba buka demonya.', 'Aku mau belajar dari yang ini.', 'Kasih semangat untuk pembuatnya.'] },
	album: { find: 'a[href*="/library/"]:has(img)', way: 'intip', moves: ['photo', 'selfie', 'peekFingers', 'wave'], lines: ['Satu, dua, cekrek!', 'Aku ikut foto dari belakang.', 'Ada kamu di album "{x}"?', 'Fotonya banyak ceritanya.', 'Minggir sedikit, aku mau kelihatan.'] },
	news: { find: 'a[href*="/berita/"]:has(img)', way: '', moves: ['newspaper', 'announce', 'crossLegs', 'pointDown'], lines: ['Kubacakan judulnya: "{x}".', 'Berita ini belum kamu buka.', 'Aku duduk di sini, kamu yang baca.', 'Fotonya dari kegiatan betulan.', 'Kabar yang ini layak dibaca.'] },
	event: { find: 'a[href*="/events/"]:has(img)', way: '', moves: ['flag', 'announce', 'cheer', 'pointDown', 'march'], lines: ['Acara "{x}", kamu ikut?', 'Aku selalu datang paling awal.', 'Panitianya pasti kurang tidur.', 'Dokumentasinya lengkap, lihat saja.', 'Ajak temanmu, jangan sendirian.'] },
	map: { find: 'iframe[src*="google.com/maps"],[data-enco-thing="map"]', moves: ['inspect', 'pointDown', 'puzzled'], lines: ['Kampus kita di sini.', 'Aku hafal jalannya. Hampir.', 'Tersesat? Ikuti petanya.', 'Dari gerbang, lurus dulu.'] },
	calendar: { find: '[data-enco-thing="calendar"]', title: /kalender|jadwal/i, moves: ['pointDown', 'think', 'surprised'], lines: ['Tandai tanggal pentingnya.', 'Waktunya lebih dekat dari yang kamu kira.', 'KRS jangan sampai kelewatan.', 'Aku melingkari semua hari libur.'] },
	document: { find: 'a[href$=".pdf" i],a[download]', moves: ['book', 'letter', 'box', 'pointDown'], lines: ['Unduh yang ini, sering dicari.', 'Dokumennya sudah kurapikan.', 'Simpan di folder yang kamu ingat.', 'Baca halaman pertamanya dulu.'] },
	stats: { find: '.ui-stat-strip', title: /angka|statistik|jumlah/i, moves: ['clap', 'cheer', 'think', 'type'], lines: ['Angkanya kuhitung dua kali.', 'Tiap angka itu orang betulan.', 'Grafiknya naik, aku ikut naik.', 'Suka angka? Kita sama.'] },
	comment: { find: '[data-enco-thing="comment"]', title: /komentar|masukan/i, moves: ['letter', 'phone', 'wave', 'whisper'], lines: ['Tulis pendapatmu, aku baca.', 'Komentar yang ramah selalu menang.', 'Ada yang mau kamu sampaikan?', 'Aku penjaga kolom komentar.'] },
	question: { find: 'details:has(summary),[data-accordion-item]', title: /tanya|faq/i, moves: ['puzzled', 'pointDown', 'think', 'crouch'], lines: ['Tekan pertanyaannya, jawabannya muncul.', 'Pertanyaanmu mungkin sudah dijawab di sini.', 'Aku juga pernah bingung soal itu.', 'Tidak ada? Tanya lewat tombol chat.'] },
	curriculum: { find: '[data-enco-thing="curriculum"]', title: /kurikulum|mata kuliah|semester/i, moves: ['book', 'type', 'pushup', 'nodOff'], lines: ['Prasyaratnya dicek dulu.', 'Semester ini berapa SKS?', 'Algoritma dulu, tidur kemudian.', 'Mata kuliah favoritku: istirahat.'] },
	partner: { find: '[data-enco-thing="partner"]', title: /mitra|kerja sama|akreditasi/i, moves: ['bow', 'salute', 'proud'], lines: ['Terima kasih untuk semua mitra.', 'Kerja sama itu superpower.', 'Bangga, dong.'] },
	illustration: { find: '[data-enco-thing="illustration"]', moves: ['wave', 'surprised', 'mime', 'laugh'], lines: ['Eh, ada aku di gambar itu!', 'Yang di dalam gambar itu sepupuku.', 'Aku dan dia, siapa yang asli?', 'Dadah, Enco yang di sana!'] },
	fact: { find: `:is(${READING}) :is(p,li),main dl > div`, shape: 'fact', moves: ['pointDown', 'think', 'inspect', 'announce'], lines: ['Catat yang ini.', 'Ini yang sering ditanyakan.', 'Bagian pentingnya di sini.', 'Foto layar saja biar tidak lupa.'] },
	photo: { find: 'main img', shape: 'photo', moves: ['photo', 'inspect', 'pointDown', 'peekFingers', 'selfie'], lines: ['Fotonya punya cerita.', 'Aku ikut masuk fotonya, boleh?', 'Siapa yang kamu kenal di sini?', 'Cahayanya bagus.', 'Perbesar, aku mau lihat wajahnya.', 'Momen begini cuma sekali.'] },
	heading: { find: `:is(${READING}) :is(h2,h3)`, shape: 'heading', moves: ['pointDown', 'announce', 'book', 'pointUp'], lines: ['Bab baru, tarik napas dulu.', 'Kita sampai di bagian ini.', 'Judulnya sudah menjelaskan setengahnya.'] },
	passage: { find: `:is(${READING}) p,main p`, shape: 'passage', moves: ['book', 'crossLegs', 'think', 'pointDown', 'inspect'], lines: ['Yang ini kubaca dua kali.', 'Pelan-pelan, isinya padat.', 'Paragraf favoritku sejauh ini.', 'Kalimatnya enak dibaca.'] },
	action: { find: 'main :is(a,button)[class*="bg-primary"]', shape: 'action', moves: ['pointDown', 'jump', 'cheer', 'pointUp'], lines: ['Tombolnya minta ditekan.', 'Berani tekan? Aku temani.', 'Satu tekan saja, kok.'] },
};

export interface Thing {
	kind: ThingKind;
	el: HTMLElement;
	name: string;
	/** Tujuan bila bendanya tautan */
	link: HTMLAnchorElement | null;
	/** Yang diketahui tentang isinya */
	know: Knowledge;
}

const OUT = '.eh,.eh-kata,[data-enco-skip],[data-chat-panel],[role="dialog"],nav,header,form,[data-private]';
const nameOf = (el: HTMLElement) => tidy(el.querySelector('h2,h3,h4,b,strong')?.textContent || el.querySelector('img[alt]')?.getAttribute('alt') || (el.children.length < 3 ? el.textContent : ''), 40);

/** Titik tengahnya di layar dan sebagian besar kelihatan; kartu tinggi di HP jarang muat seluruhnya. */
const inView = (el: Element) => {
	const r = el.getBoundingClientRect();
	const x = r.left + r.width / 2;
	const y = r.top + r.height / 2;
	return r.width > 30 && r.height > 8 && x > 0 && x < innerWidth && y > 70 && y < innerHeight - 10 && Math.min(r.bottom, innerHeight) - Math.max(r.top, 60) > r.height * 0.55;
};
/** Yang pemilihnya cocok tetapi tidak layak dibahas. */
const FIT: Partial<Record<ThingKind, (el: HTMLElement) => boolean>> = {
	fact: (el) => knowledgeOf(el, 'fact').says.length > 0,
	photo: (el) => el.getBoundingClientRect().width >= 96 && el.getBoundingClientRect().height >= 72 && !el.closest('[aria-hidden="true"]'),
	passage: (el) => (el.textContent ?? '').trim().length > 90,
	heading: (el) => (el.textContent ?? '').trim().length > 5,
	action: (el) => (el.textContent ?? '').trim().length > 3 && el.getBoundingClientRect().height >= 30,
};
const memory = createMemory('hmps-enco-benda', 220);
const thingOf = (kind: ThingKind, el: HTMLElement): Thing => ({ kind, el, name: nameOf(el), link: el instanceof HTMLAnchorElement ? el : (el.closest('a') ?? el.querySelector('a[href]')), know: knowledgeOf(el, THING_SPECS[kind].shape ?? 'card') });

/** Benda yang sedang terlihat, satu per jenis; yang belum pernah dibahas didahulukan. Di dashboard tidak ada: isi data orang tidak dibaca. */
export function seeThings(dashboard: boolean): Thing[] {
	if (dashboard) return [];
	const root = document.querySelector('main') ?? document.body;
	const used = new Set<Element>();
	const out: Thing[] = [];
	const add = (kind: ThingKind, list: HTMLElement[]) => {
		const free = list.filter((el) => !used.has(el) && inView(el) && !el.closest(OUT) && (FIT[kind]?.(el) ?? true)).slice(0, 14);
		if (!free.length) return;
		const things = free.map((el) => thingOf(kind, el));
		const thing = things.length > 1 ? (memory.freshest(things, (t) => mark(t.know.id)) ?? pick(things)) : things[0];
		// Foto di dalam kartu yang sudah dikenali tidak dihitung sebagai foto lepas
		for (const { el } of things) [el, ...Array.from(el.querySelectorAll('img,h2,h3,p,strong'))].forEach((e) => used.add(e));
		out.push(thing);
	};
	const headings = Array.from(root.querySelectorAll<HTMLElement>('h1,h2,h3')).filter(onScreen);
	for (const kind of THINGS) {
		const spec = THING_SPECS[kind];
		const marked = Array.from(root.querySelectorAll<HTMLElement>(`[data-enco-thing="${kind}"],${spec.find}`)).slice(0, 160);
		add(kind, marked.length || !spec.title ? marked : headings.filter((h) => spec.title!.test((h.textContent ?? '').trim())));
	}
	return out;
}
/** Benda di bawah kursor, atau yang sedang di tengah layar HP. null bila bukan yang dikenali. */
export function thingAt(start: Element | null, dashboard: boolean): Thing | null {
	if (dashboard || !start || start.closest(OUT) || !start.closest('main')) return null;
	for (const kind of THINGS) {
		const el = start.closest<HTMLElement>(`[data-enco-thing="${kind}"],${THING_SPECS[kind].find}`);
		if (el && inView(el) && (FIT[kind]?.(el) ?? true)) return thingOf(kind, el);
	}
	return null;
}

/** Kalimat untuk satu benda: kebanyakan tentang isinya yang sebenarnya, sisanya candaan. Yang belum pernah tampil didahulukan. */
export function thingLine({ kind, name, know }: Thing, { true: only = false } = {}): string {
	const topic = subjectOf(know.about);
	const jokes = [...THING_SPECS[kind].lines.filter((l) => name.length > 3 || !l.includes('{x}')), ...(topic ? SUBJECTS[topic].lines : [])];
	const keyed = (l: string) => mark(know.id + l);
	// Yang paling berguna ada di depan, jadi tiga teratas yang belum terucap dipakai lebih dulu
	const facts = know.says.filter((l) => !memory.has(keyed(l))).slice(0, 3);
	const useFact = facts.length > 0 && (only || Math.random() < 0.78);
	const line = useFact ? pick(facts) : (memory.freshest(only && know.says.length ? know.says : jokes, (l) => mark(kind + l)) ?? jokes[0]);
	memory.remember(useFact ? keyed(line) : mark(kind + line));
	return line.replace('{x}', name);
}
/** Memilih satu benda: yang isinya dikenali dan jenisnya disukai pengunjung lebih sering, yang baru dibahas belakangan. */
let last: ThingKind[] = [];
export function chooseThing(things: Thing[]): Thing | null {
	const open = things.filter((t) => !last.includes(t.kind));
	const list = open.length ? open : things;
	if (!list.length) return null;
	const best = list.map((t) => ({ t, v: fancy(`thing:${t.kind}`) * (t.know.entry ? 1.5 : t.know.says.length ? 1.25 : 0.8) * (memory.has(mark(t.know.id)) ? 0.55 : 1) * (0.5 + Math.random()) })).sort((a, b) => b.v - a.v)[0].t;
	last = [...last, best.kind].slice(-3);
	return best;
}

const OPEN: Partial<Record<ThingKind, string>> = { video: 'Tonton', social: 'Buka', product: 'Lihat', work: 'Lihat karya', album: 'Lihat foto', news: 'Baca', event: 'Lihat acara' };
interface SceneAsk {
	allowed: readonly string[];
	speech: boolean;
	dashboard: boolean;
	only?: string;
	/** Benda tertentu, misalnya yang sedang ditunjuk kursor */
	thing?: Thing;
}
/** Adegan Enco dengan satu benda: mendatangi, menunjuk, menceritakan isinya, lalu menawarkan untuk membukanya. */
export function thingScene(options: SceneAsk): EncoScene | null {
	const thing = options.thing ?? chooseThing(seeThings(options.dashboard).filter((t) => !options.only || t.kind === options.only));
	if (!thing) return null;
	const spec = THING_SPECS[thing.kind];
	const { know, el, link } = thing;
	const topic = subjectOf(know.about);
	const all = [...spec.moves, ...(topic ? SUBJECTS[topic].moves : [])];
	const moves = all.filter((m) => options.allowed.includes(encoMove(m).group));
	if (!moves.length) return null;
	const move = memory.freshest(moves, (m) => `m${thing.kind}.${m}`) ?? moves[0];
	memory.remember(`m${thing.kind}.${move}`);
	const talk = options.speech && options.allowed.includes('talk') && (know.says.length > 0 || Math.random() < 0.75);
	// Yang sedang diperhatikan pengunjung diceritakan isinya, bukan dibercandai
	const text = talk ? thingLine(thing, { true: !!options.thing }) : undefined;
	memory.remember(mark(know.id));
	const friends = spec.wave ? Array.from(el.parentElement?.parentElement?.querySelectorAll<HTMLElement>(spec.find) ?? []).filter(onScreen).slice(0, 9) : [];
	const label = OPEN[thing.kind];
	const first = step(move, { t: Math.max(encoMove(move).time, text ? readingTime(text) : 0), ucap: text, sorot: el });
	if (text && label && link && Math.random() < 0.6) {
		first.tombol = [label, link.origin === location.origin ? link.pathname + link.search : link];
		first.t += 2.4;
	}
	const steps = [first];
	// Bercerita lebih lanjut bila masih ada yang ia tahu
	if (text && know.says.length > 1 && Math.random() < 0.45) {
		const more = thingLine(thing);
		const next = pick(moves);
		if (more !== text) steps.push(step(next, { t: Math.max(encoMove(next).time, readingTime(more)), ucap: more }));
	}
	return { gaya: 'stay', tuju: el, cara: spec.way ?? '', tari: friends, langkah: steps };
}
