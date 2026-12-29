/**
 * Membaca fakta dari tulisan yang sudah ada, supaya isi baru langsung dikenali Enco tanpa diisi siapa pun.
 * Dipakai server (isi berita dan event) dan peramban (halaman yang sedang terbuka).
 */
export type FactKind = 'place' | 'time' | 'date' | 'result' | 'agenda' | 'speaker' | 'price' | 'other';
const LABELS: [FactKind, RegExp][] = [
	['place', /^(tempat|lokasi|venue|place|location)$/i],
	['time', /^(waktu|jam|pukul|time)$/i],
	['date', /^(hari|tanggal|hari ?[,/&]? ?tanggal|pelaksanaan|date)$/i],
	['result', /^(capaian|hasil|juara(?: ?\d)?|pemenang|prestasi|gelar|penghargaan)$/i],
	['agenda', /^(agenda|acara|kegiatan|nama kegiatan|tema|topik)$/i],
	['speaker', /^(pemateri|narasumber|pembicara|speaker|pelatih|juri|moderator)$/i],
	['price', /^(harga|biaya|htm|tiket|pendaftaran)$/i],
];
export const squeeze = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim();
/** Dipotong di batas kata, dengan elipsis. */
/** Caption media sosial tanpa emoji dan penanda tebal, supaya enak diucapkan. */
export const plainCaption = (text: string | null | undefined) =>
	squeeze((text ?? '').replace(/[\uD800-\uDFFF\u2190-\u21FF\u2300-\u23FF\u2600-\u27BF\u2B00-\u2BFF\uFE00-\uFE0F\u200B-\u200D]/g, ' ').replace(/[*~`]|(^|\s)_|_(?=\s|$)/g, '$1')).replace(/^[\s\-–|•·:.,]+/, '');
/** Tentang pengumuman kampus, ditentukan dari kategorinya saat disinkronkan. Tab adalah tab di halaman Prodi. */
export const NOTICE_TABS: Record<string, { tab: string; about: string }> = {
	beasiswa: { tab: 'beasiswa', about: 'beasiswa' },
	kkm: { tab: 'kkm', about: 'KKM' },
	thesis: { tab: 'skripsi', about: 'skripsi' },
	kalender: { tab: 'kalender', about: 'kalender akademik' },
	ukt: { tab: 'pengumuman', about: 'UKT' },
	wisuda: { tab: 'pengumuman', about: 'wisuda' },
	penelitian: { tab: 'pengumuman', about: 'penelitian' },
};
export function clip(text: string | null | undefined, max: number): string {
	const t = squeeze(text);
	if (t.length <= max) return t;
	let cut = t.slice(0, max - 1).replace(/[\s,.;:–-]+\S*$/, '');
	// Kurung atau kutip yang terpotong di tengah dibuang beserta isinya
	const open = cut.lastIndexOf('(');
	if (open > 12 && open > cut.lastIndexOf(')')) cut = cut.slice(0, open);
	if (((cut.match(/"/g)?.length ?? 0) & 1) === 1 && cut.lastIndexOf('"') > 12) cut = cut.slice(0, cut.lastIndexOf('"'));
	return `${cut.replace(/[\s,.;:–-]+$/, '')}…`;
}
/** Nama kampus yang panjang disingkat, dan "Malang, 1 November 2026 –" di awal berita dilewati, supaya intinya muat di balon. */
export const trimNews = (text: string | null | undefined) =>
	squeeze(text).replace(/^[A-Z][\w ]{2,20},\s*\d{1,2}\s+\w+\s+\d{4}\s*[–—-]+\s*/, '').replace(/Universitas Islam Negeri/gi, 'UIN').replace(/UIN Maulana Malik Ibrahim Malang/gi, 'UIN Malang');
/** Kalimat pertama yang utuh bila muat, atau potongannya. */
export function firstSentence(text: string | null | undefined, max: number): string {
	const t = squeeze(text);
	const end = t.search(/[.!?](?=\s+["“(]?[A-Z0-9])/);
	return clip(end > 24 ? t.slice(0, end + 1) : t, max);
}
/** "📍 Tempat: Aula Rektorat" menjadi { kind: 'place', label: 'Tempat', value: 'Aula Rektorat' }; null bila bukan baris berlabel. */
export function labelled(text: string | null | undefined): { kind: FactKind; label: string; value: string } | null {
	const m = /^[^A-Za-z0-9]*([A-Za-z][A-Za-z0-9 ,/&]{2,28}?)\s*:\s*(\S.{1,160})$/.exec(squeeze(text));
	if (!m || /^https?$/i.test(m[1])) return null;
	const label = m[1].trim();
	return { kind: LABELS.find(([, re]) => re.test(label))?.[0] ?? 'other', label, value: m[2].trim() };
}
const ENTITIES: Record<string, string> = { amp: '&', nbsp: ' ', quot: '"', ndash: '–', mdash: '–', lt: '<', gt: '>', '#39': "'", rsquo: "'", lsquo: "'", ldquo: '"', rdquo: '"', hellip: '…' };
/** Baris-baris tulisan dari HTML yang tersimpan. Hanya untuk dibaca, bukan untuk ditampilkan sebagai HTML. */
export const linesOf = (html: string | null | undefined, max = 6000) =>
	(html ?? '').slice(0, max).replace(/<(?:br|\/p|\/li|\/h[1-6]|\/div)[^>]*>/gi, '\n').replace(/<[^>]*>/g, '').replace(/&(#?\w+);/g, (all, name) => ENTITIES[name] ?? all).split('\n').map(squeeze).filter(Boolean);

const DAY = 86_400_000;
const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
/** Selisih hari kalender; negatif berarti sudah lewat. */
export const daysUntil = (at: string | Date, now = new Date()) => Math.round((midnight(new Date(at)) - midnight(now)) / DAY);
/** "kemarin", "3 minggu lalu", "5 hari lagi", "tahun 2025". Kosong bila tanggalnya tidak terbaca. */
export function whenText(at: string | Date, now = new Date()): string {
	const d = daysUntil(at, now);
	if (!Number.isFinite(d)) return '';
	if (d === 0) return 'hari ini';
	if (d === 1) return 'besok';
	if (d === -1) return 'kemarin';
	const n = Math.abs(d);
	const tail = d > 0 ? 'lagi' : 'lalu';
	if (n < 14) return `${n} hari ${tail}`;
	if (n < 60) return `${Math.round(n / 7)} minggu ${tail}`;
	if (n < 330) return `${Math.round(n / 30)} bulan ${tail}`;
	return `tahun ${new Date(at).getFullYear()}`;
}
