import { clip, firstSentence, labelled, linesOf, NOTICE_TABS, plainCaption, trimNews } from '@shared/content-facts';
import { PICK_KINDS, type MascotPick, type MascotTip, type PickFacts, type PickKind, type PickReason } from '@shared/mascot-picks';
import type { NextFunction, Request, Response } from 'express';
import { KaryaProject } from '../models/karya';
import { PageVisit } from '../models/page-visit';

const DAY = 86_400_000;
/** Hitungan pembaca berat, jadi disimpan lama; daftar isinya ringan, jadi yang baru terbit cepat dikenali */
const READS_MS = 30 * 60_000;
const ITEMS_MS = 2 * 60_000;
const WINDOW_DAYS = 60;
/** Pengunjung yang membuka lebih banyak halaman isi dari ini adalah perayap, bukan pembaca */
const CRAWLER_PAGES = 40;

interface Reads {
	recent: number;
	before: number;
}
interface Raw {
	id: string;
	kind: PickKind;
	title: string;
	href: string;
	/** Potongan alamat yang tercatat di kunjungan */
	keys: string[];
	at: Date;
	end?: Date;
	tags: string[];
	/** Punya gambar dan cukup isi, jadi pantas diangkat walau sepi */
	complete: boolean;
	facts?: PickFacts;
	/** Siaran langsung yang sedang berjalan */
	live?: boolean;
}

/** Pembaca berbeda per alamat: separuh terbaru dan separuh sebelumnya dari 60 hari terakhir. */
async function readsByPath(prefix: string): Promise<Map<string, Reads>> {
	const now = Date.now();
	const half = new Date(now - (WINDOW_DAYS / 2) * DAY);
	const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	const rows: { _id: string; recent: number; before: number }[] = await PageVisit.aggregate([
		{ $match: { timestamp: { $gte: new Date(now - WINDOW_DAYS * DAY) }, isBot: { $ne: true }, path: new RegExp(`^${escaped}/(berita|library|events|ruang-mahasiswa/karya|encoderstore|toko)/.`, 'i') } },
		{ $group: { _id: { visitor: '$ipHash', path: '$path' }, last: { $max: '$timestamp' } } },
		{ $group: { _id: '$_id.visitor', pages: { $sum: 1 }, items: { $push: { path: '$_id.path', last: '$last' } } } },
		{ $match: { pages: { $lte: CRAWLER_PAGES } } },
		{ $unwind: '$items' },
		{ $group: { _id: '$items.path', recent: { $sum: { $cond: [{ $gte: ['$items.last', half] }, 1, 0] } }, before: { $sum: { $cond: [{ $lt: ['$items.last', half] }, 1, 0] } } } },
	]);
	const map = new Map<string, Reads>();
	for (const row of rows) {
		const key = lastPart(row._id);
		const old = map.get(key);
		map.set(key, { recent: row.recent + (old?.recent ?? 0), before: row.before + (old?.before ?? 0) });
	}
	return map;
}

function lastPart(path: string): string {
	const part = path.split(/[?#]/)[0].replace(/\/+$/, '').split('/').pop() || '';
	try {
		return decodeURIComponent(part).toLowerCase();
	} catch {
		return part.toLowerCase();
	}
}

/** Bagian akhir alamat event dan album, dibuat dari judulnya. */
export const slugOf = (text: string) => String(text ?? '').toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_-]+/g, '-').replace(/^-+|-+$/g, '');
const words = (list: unknown): string[] => Array.from(new Set((Array.isArray(list) ? list : []).map((t) => String(t).trim().toLowerCase()).filter((t) => t.length > 2 && t.length < 40))).slice(0, 6);
const median = (list: number[]) => (list.length ? [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] : 0);

/** Alasan yang benar untuk satu isi, dibandingkan dengan isi lain yang sejenis. */
export function reasonsFor(items: Raw[], reads: Map<string, Reads>, now = Date.now()): MascotPick[] {
	const out: MascotPick[] = [];
	for (const kind of PICK_KINDS) {
		const mine = items.filter((i) => i.kind === kind).map((item) => {
			const found = Array.from(new Set(item.keys)).map((k) => reads.get(k.toLowerCase())).filter((r): r is Reads => !!r);
			const recent = found.reduce((n, r) => n + r.recent, 0);
			const before = found.reduce((n, r) => n + r.before, 0);
			return { item, recent, total: recent + before, growth: (recent + 3) / (before + 3), age: now - item.at.getTime() };
		});
		const totals = mine.map((m) => m.total).sort((a, b) => b - a);
		const popular = totals[Math.max(0, Math.ceil(totals.length * 0.2) - 1)] ?? 0;
		// Sepi = jauh di bawah yang biasa. Situs yang belum punya cukup catatan kunjungan tidak menilai apa pun sepi
		const middle = median(totals);
		const quiet = middle >= 4 ? middle * 0.6 : -1;
		const usual = median(mine.map((m) => m.growth)) || 1;
		for (const { item, recent, total, growth, age } of mine) {
			const reasons: PickReason[] = item.live ? ['live'] : [];
			if (kind === 'event') {
				// Tanggal selesai tersimpan pukul 00.00, jadi harinya sendiri masih dihitung berlangsung
				const over = now - (item.end ?? item.at).getTime() > DAY;
				if (!over && age >= 0) reasons.push('live');
				if (age < 0 && age > -60 * DAY) reasons.push('soon');
			} else if (age < (kind === 'news' ? 14 : 30) * DAY) reasons.push('new');
			// Isi yang belum sebulan pasti "naik", jadi tidak dihitung
			if (age > 35 * DAY && recent >= 8 && growth >= usual * 1.35) reasons.push('rising');
			if (mine.length >= 4 && total >= 5 && total >= popular) reasons.push('popular');
			if (mine.length >= 6 && age > 21 * DAY && item.complete && total <= quiet && !reasons.length) reasons.push('hidden');
			out.push({ id: `${kind}-${item.id}`, kind, title: item.title, href: item.href, reasons, tags: item.tags, at: item.at.toISOString(), ...(item.facts && { facts: item.facts }) });
		}
	}
	return out;
}

/** Fakta dari isi lengkapnya. Isi diambil sekali saja per versi, jadi daftar yang sering disegarkan tetap ringan. */
const shortPlace = (text: string) => clip(trimNews(text), 64).replace(/[.\s]+$/, '');
const placeCache = new Map<string, string>();
async function placesOf(model: any, field: string, docs: any[]): Promise<(doc: any) => string> {
	const keyOf = (d: any) => `${d._id}:${new Date(d.updatedAt ?? d.createdAt ?? 0).getTime()}`;
	const missing = docs.filter((d) => !placeCache.has(keyOf(d)));
	if (missing.length) {
		const full: any[] = await model.find({ _id: { $in: missing.map((d) => d._id) } }).select(field).lean().catch(() => []);
		const byId = new Map(full.map((d) => [String(d._id), String(d[field] ?? '')]));
		if (placeCache.size > 1500) placeCache.clear();
		for (const d of missing) {
			const fact = linesOf(byId.get(String(d._id)), 3000).map(labelled).find((f) => f?.kind === 'place');
			placeCache.set(keyOf(d), fact ? shortPlace(fact.value) : '');
		}
	}
	return (d) => placeCache.get(keyOf(d)) ?? '';
}
/** Yang kosong tidak dikirim, supaya jawabannya kecil. */
const facts = (all: PickFacts): PickFacts | undefined => {
	const kept = Object.entries(all).filter(([, v]) => v !== undefined && v !== '' && v !== 0 && !Number.isNaN(v));
	return kept.length ? Object.fromEntries(kept) : undefined;
};
const gistOf = (text: unknown) => {
	const gist = firstSentence(trimNews(linesOf(String(text ?? ''), 1200).filter((l) => !labelled(l)).join(' ')), 105);
	return gist.length > 24 ? gist : '';
};

type Recent = (at: unknown, days: number) => boolean;
/** Pengumuman terbaru tiap kategori; yang disembunyikan pengurus tidak ikut. Judulnya saja: isinya bisa memuat nama dan NIM. */
export function noticesOf(hub: any, recent: Recent) {
	const hidden = new Set((hub?.hiddenAnnouncements ?? []).map(String));
	const count: Record<string, number> = {};
	return ((hub?.announcements ?? []) as any[])
		.filter((a) => a?.title && !hidden.has(String(a.url)) && recent(a.publishedAt, a.category === 'beasiswa' ? 90 : 60))
		.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime())
		.map((a) => ({ a, ...(NOTICE_TABS[a.category] ?? { tab: 'pengumuman', about: 'kampus' }) }))
		.filter(({ about }) => (count[about] = (count[about] ?? 0) + 1) <= (about === 'beasiswa' ? 6 : about === 'skripsi' ? 1 : 3));
}
/** Video dan unggahan terbaru, plus siaran yang sedang berjalan. Sumber yang dimatikan pengurus tidak ikut. */
export function postsOf(settings: any, recent: Recent) {
	const from = (platform: 'youtube' | 'instagram', days: number, max: number): any[] => {
		if (settings?.socialFeedConfig?.[platform]?.enabled === false) return [];
		return ((settings?.socialFeedCache?.[platform] ?? []) as any[])
			.filter((v) => v?.id && plainCaption(v.title).length > 5 && (v.isLive || recent(v.publishedAt ?? v.firstSeenAt, days)))
			.map((v) => ({ ...v, platform }))
			.sort((a, b) => Number(!!b.isLive) - Number(!!a.isLive) || new Date(b.publishedAt ?? b.firstSeenAt).getTime() - new Date(a.publishedAt ?? a.firstSeenAt).getTime())
			.slice(0, max);
	};
	return [...from('youtube', 180, 10), ...from('instagram', 90, 10)];
}

/** Berapa hari Instagram gagal terbaca; 0 bila lancar. Profil hanya diperbarui saat pengambilannya berhasil, sedangkan statusnya tetap "ok" karena arsip lama dipakai. */
export function instagramStale(settings: any, now = Date.now()): number {
	const last = new Date(settings?.socialFeedCache?.profiles?.instagram?.updatedAt ?? NaN).getTime();
	const days = Math.floor((now - last) / DAY);
	return settings?.socialFeedConfig?.instagram?.enabled !== false && days >= 3 ? days : 0;
}

async function collect(models: any, isTenant: boolean): Promise<Raw[]> {
	const list = (query: any): Promise<any[]> => query.lean().catch(() => []);
	const [news, events, albums, works, products, prodi, settings] = await Promise.all([
		list(models.Berita.find({ published: true }).sort({ createdAt: -1 }).limit(150).select('title slug createdAt updatedAt tags image excerpt viewCount')),
		list(models.Event.find({ published: true }).sort({ startDate: -1 }).limit(80).select('title startDate endDate thumbnail description createdAt updatedAt')),
		list(models.Library.find({ published: true }).sort({ createdAt: -1 }).limit(80).select('title createdAt activityDate tags images')),
		isTenant ? [] : list(KaryaProject.find({ status: 'approved', visibility: 'public' }).sort({ createdAt: -1 }).limit(80).select('title slug createdAt publishedAt tags summary coverMediaId')),
		list(models.StoreProduct.find({ published: true }).sort({ createdAt: -1 }).limit(60).select('name slug createdAt stock price thumbnail shortDescription')),
		// Pengumuman kampus hasil sinkron halaman Prodi, dan unggahan dari cache media sosial: tidak ada permintaan ke luar
		isTenant || !models.ProdiContent ? [] : list(models.ProdiContent.find({}).limit(1).select('content.studentHub.announcements content.studentHub.hiddenAnnouncements')),
		models.Settings ? list(models.Settings.find({}).limit(1).select('socialFeedCache.youtube socialFeedCache.instagram socialFeedCache.live socialFeedConfig')) : [],
	]);
	const placeOf = await placesOf(models.Berita, 'content', news);
	const eventPlace = (e: any) => shortPlace(linesOf(e.description, 3000).map(labelled).find((f) => f?.kind === 'place')?.value ?? '');
	const recent = (at: unknown, days: number) => Date.now() - new Date(at as string).getTime() < days * DAY;
	const notices = noticesOf(prodi[0]?.content?.studentHub, recent);
	const posts = postsOf(settings[0], recent);
	const date = (...v: unknown[]) => new Date((v.find(Boolean) as string) ?? 0);
	return [
		...news.map((n): Raw => ({ id: String(n._id), kind: 'news', title: n.title, href: `/berita/${n.slug || n._id}`, keys: [n.slug, String(n._id)].filter(Boolean), at: date(n.createdAt), tags: words(n.tags), complete: !!n.image && String(n.excerpt || '').length > 40, facts: facts({ gist: gistOf(n.excerpt), place: placeOf(n), reads: Number(n.viewCount) || 0 }) })),
		...events.filter((e) => e.startDate).map((e): Raw => {
			const slug = slugOf(e.title) || String(e._id);
			return { id: String(e._id), kind: 'event', title: e.title, href: `/events/${new Date(e.startDate).getFullYear()}/${slug}`, keys: [slug, String(e._id)], at: date(e.startDate), end: e.endDate ? new Date(e.endDate) : undefined, tags: [], complete: !!e.thumbnail && String(e.description || '').length > 40, facts: facts({ gist: gistOf(e.description), place: eventPlace(e), end: e.endDate ? new Date(e.endDate).toISOString() : undefined }) };
		}),
		...albums.map((a): Raw => {
			const slug = slugOf(a.title) || String(a._id);
			return { id: String(a._id), kind: 'gallery', title: a.title, href: `/library/${slug}`, keys: [slug, String(a._id)], at: date(a.createdAt), tags: words(a.tags), complete: (a.images?.length ?? 0) > 0, facts: facts({ photos: a.images?.length }) };
		}),
		...works.map((w): Raw => ({ id: String(w._id), kind: 'work', title: w.title, href: `/ruang-mahasiswa/karya/${w.slug}`, keys: [w.slug], at: date(w.publishedAt, w.createdAt), tags: words(w.tags), complete: !!w.coverMediaId && String(w.summary || '').length > 20, facts: facts({ gist: gistOf(w.summary) }) })),
		// Stok 0 berarti habis; -1 berarti tidak dibatasi
		...products.filter((p) => p.stock !== 0).map((p): Raw => ({ id: String(p._id), kind: 'product', title: p.name, href: p.slug, keys: [p.slug], at: date(p.createdAt), tags: [], complete: !!p.thumbnail, facts: facts({ gist: gistOf(p.shortDescription), price: Number(p.price) || 0, stock: p.stock > 0 ? p.stock : undefined }) })),
		...notices.map(({ a, tab, about }): Raw => ({ id: slugOf(a.title).slice(0, 60), kind: 'scholarship', title: a.title, href: `/prodi?tab=${tab}`, keys: [], at: date(a.publishedAt), tags: [about.toLowerCase()], complete: false })),
		...posts.map((v): Raw => ({ id: String(v.id), kind: 'media', title: plainCaption(v.title), href: v.platform === 'instagram' ? '/instagram' : '/youtube', keys: [], at: date(v.publishedAt, v.firstSeenAt), tags: [], complete: false, live: v.isLive === true })),
	].filter((r) => r.title && !Number.isNaN(r.at.getTime()));
}

const cache = new Map<string, { at: number; data: Promise<MascotPick[]> }>();
const readsCache = new Map<string, { at: number; data: Promise<Map<string, Reads>> }>();
function reads(key: string, isTenant: boolean) {
	const saved = readsCache.get(key);
	if (saved && Date.now() - saved.at < READS_MS) return saved.data;
	const data = readsByPath(isTenant ? `/${key}` : '').catch(() => new Map<string, Reads>());
	readsCache.set(key, { at: Date.now(), data });
	return data;
}

/** Isi diterbitkan, diubah, atau dihapus: Enco mengenali keadaan barunya pada permintaan berikutnya. */
export function refreshPicksOnWrite(req: Request, res: Response, next: NextFunction) {
	if (req.method !== 'GET' && /\/(berita|events?|library|karya|store|prodi|social-feed)(\/|$)/.test(req.path) && !/\/(chats?|cart|orders?|comments?)(\/|$)/.test(req.path)) res.on('finish', () => res.statusCode < 300 && cache.clear());
	next();
}

/** Semua isi terbit yang punya alasan untuk disarankan, plus isi biasa agar tag dan jenis halaman bisa dikenali. */
export function getMascotPicks(key: string, models: any, isTenant: boolean): Promise<MascotPick[]> {
	const saved = cache.get(key);
	if (saved && Date.now() - saved.at < ITEMS_MS) return saved.data;
	const data = (async () => {
		const [items, counted] = await Promise.all([collect(models, isTenant), reads(key, isTenant)]);
		return reasonsFor(items, counted);
	})();
	cache.set(key, { at: Date.now(), data });
	data.catch(() => cache.delete(key));
	return data;
}

/* ---------- Saran di dashboard ---------- */

interface TipContext {
	key: string;
	models: any;
	permissions: string[];
	isTenant: boolean;
	userId: string;
	isOwner: boolean;
}

const short = (title: string) => (title.length <= 46 ? title : `${title.slice(0, 45).replace(/\s+\S*$/, '')}…`);
const daysSince = (at: unknown) => Math.floor((Date.now() - new Date(at as string).getTime()) / DAY);

/** Yang berguna dikerjakan atau diketahui sekarang, sesuai izin pengguna. */
export async function getMascotTips({ key, models, permissions, isTenant, userId, isOwner }: TipContext): Promise<MascotTip[]> {
	const can = (...keys: string[]) => isOwner || keys.some((k) => permissions.includes(k));
	const one = (query: any) => query.lean().catch(() => null);
	const many = (query: any): Promise<any[]> => query.lean().catch(() => []);
	const count = (query: any): Promise<number> => query.catch(() => 0);
	const jobs: Promise<MascotTip | null>[] = [];
	const add = (allowed: boolean, make: () => Promise<MascotTip | null>) => allowed && jobs.push(make().catch(() => null));

	add(can('berita.create'), async () => {
		const last = await one(models.Berita.findOne({ published: true }).sort({ createdAt: -1 }).select('createdAt'));
		const days = last ? daysSince(last.createdAt) : 0;
		return days >= 10 ? { id: `berita-sepi-${days}`, area: 'berita', text: `Berita terakhir ${days} hari lalu. Ada kabar baru?`, board: [`${days} hari`, 'tanpa berita baru'], href: '/dashboard/berita', action: 'Tulis berita' } : null;
	});
	add(can('berita.edit', 'berita.create', 'berita.edit_others'), async () => {
		const mine = can('berita.edit_others') ? {} : { authorId: userId };
		const n = await count(models.Berita.countDocuments({ published: false, ...mine }));
		return n ? { id: `berita-draf-${n}`, area: 'berita', text: `${n} berita masih draf.`, href: '/dashboard/berita', action: 'Lihat draf' } : null;
	});
	add(can('events.create', 'events.edit', 'events.edit_others'), async () => {
		const next = await one(models.Event.findOne({ startDate: { $gt: new Date(), $lt: new Date(Date.now() + 14 * DAY) } }).sort({ startDate: 1 }).select('title startDate thumbnail description published'));
		if (!next) return null;
		const left = Math.max(1, Math.ceil((new Date(next.startDate).getTime() - Date.now()) / DAY));
		const missing = !next.published ? 'belum diterbitkan' : !next.thumbnail ? 'belum punya sampul' : String(next.description || '').length < 40 ? 'keterangannya masih pendek' : '';
		return { id: `event-${next._id}-${left}`, area: 'events', text: `${short(next.title)} tinggal ${left} hari${missing ? `, tetapi ${missing}` : ''}.`, board: [`H-${left}`, short(next.title)], href: '/dashboard/events', action: missing ? 'Lengkapi' : 'Lihat event' };
	});
	add(can('library.create'), async () => {
		const done = await many(models.Event.find({ published: true, endDate: { $lt: new Date(), $gt: new Date(Date.now() - 45 * DAY) }, 'relatedGalleryIds.0': { $exists: false } }).sort({ endDate: -1 }).limit(5).select('title'));
		if (!done.length) return null;
		const linked = await many(models.Library.find({ relatedEventIds: { $in: done.map((e) => e._id) } }).select('relatedEventIds'));
		const has = new Set(linked.flatMap((l) => (l.relatedEventIds || []).map(String)));
		const event = done.find((e) => !has.has(String(e._id)));
		return event ? { id: `galeri-${event._id}`, area: 'library', text: `Foto ${short(event.title)} belum ada di galeri.`, href: '/dashboard/library', action: 'Buat album' } : null;
	});
	add(can('toko.manage'), async () => {
		const gone = await many(models.StoreProduct.find({ published: true, stock: 0 }).limit(20).select('name'));
		return gone.length ? { id: `stok-${gone.length}`, area: 'toko', text: gone.length === 1 ? `Stok ${short(gone[0].name)} habis.` : `${gone.length} produk stoknya habis.`, href: '/dashboard/toko', action: 'Isi stok' } : null;
	});
	add(!isTenant && can('prodi.edit', 'prodi.sync'), async () => {
		const doc: any = await one(models.ProdiContent?.findOne({}).select('syncWarnings') ?? { lean: async () => null });
		const n = doc?.syncWarnings?.length ?? 0;
		return n ? { id: `prodi-${n}`, area: 'prodi', text: `${n} sumber halaman Prodi belum terbaca.`, href: '/dashboard/prodi', action: 'Periksa' } : null;
	});

	add(can('social_feed.edit', 'social_feed.sync'), async () => {
		const days = instagramStale(await one(models.Settings?.findOne({}).select('socialFeedConfig socialFeedCache.profiles') ?? { lean: async () => null }));
		return days ? { id: `instagram-${Math.floor(days / 7)}`, area: 'settings', text: `Instagram belum terambil ${days} hari. Sesinya perlu diperbarui.`, board: [`${days} hari`, 'Instagram tidak terbaca'], href: '/dashboard/settings', action: 'Perbarui sesi' } : null;
	});

	// Kabar isi situs, untuk siapa pun yang boleh membuka menunya
	const picks = await getMascotPicks(key, models, isTenant).catch(() => []);
	const about: [PickKind, string, string, boolean][] = [
		['news', 'berita', 'Berita', can('berita.view', 'berita.create')],
		['event', 'events', 'Event', can('events.view', 'events.create')],
		['gallery', 'library', 'Album', can('library.view', 'library.create')],
		['work', 'karya', 'Karya', !isTenant && can('karya.view')],
		['product', 'toko', 'Produk', can('toko.view', 'toko.manage')],
	];
	const tips = (await Promise.all(jobs)).filter((t): t is MascotTip => !!t);
	for (const [kind, area, label, allowed] of about) {
		if (!allowed) continue;
		const top = picks.find((p) => p.kind === kind && p.reasons.includes('rising')) ?? picks.find((p) => p.kind === kind && p.reasons.includes('popular'));
		const quiet = picks.filter((p) => p.kind === kind && p.reasons.includes('hidden'));
		const url = (p: MascotPick) => (kind === 'product' ? `/dashboard/${area}` : p.href);
		if (top) tips.push({ id: `naik-${top.id}`, area, text: top.reasons.includes('rising') ? `${label} "${short(top.title)}" lagi naik daun.` : `${label} paling ramai: "${short(top.title)}".`, board: [top.reasons.includes('rising') ? 'Naik daun' : 'Paling ramai', short(top.title)], href: url(top), action: 'Lihat' });
		const pick = quiet[new Date().getDate() % (quiet.length || 1)];
		if (pick) tips.push({ id: `sepi-${pick.id}`, area, text: `${label} "${short(pick.title)}" jarang dibuka. Bagikan lagi?`, href: url(pick), action: 'Lihat' });
	}
	return tips;
}
