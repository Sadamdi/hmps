import type { MascotFacts } from '@shared/mascot-facts';
import { KaryaProject } from '../models/karya';

const FRESH_MS = 5 * 60 * 1000;
const cache = new Map<string, { at: number; data: Promise<MascotFacts> }>();

const DAY = 24 * 60 * 60 * 1000;

async function load(models: any, isTenant: boolean): Promise<MascotFacts> {
	const now = new Date();
	const one = (query: any) => query.lean().catch(() => null);
	const [news, newsCount, running, upcoming, album, work, product] = await Promise.all([
		one(models.Berita.findOne({ published: true }).sort({ createdAt: -1 }).select('title slug createdAt')),
		models.Berita.countDocuments({ published: true }).catch(() => 0),
		// Tanggal selesai tersimpan pukul 00.00, jadi harinya sendiri masih dihitung berlangsung
		one(models.Event.findOne({ published: true, startDate: { $lte: now }, endDate: { $gte: new Date(now.getTime() - DAY) } }).sort({ startDate: -1 }).select('title startDate endDate')),
		one(models.Event.findOne({ published: true, startDate: { $gt: now } }).sort({ startDate: 1 }).select('title startDate endDate')),
		one(models.Library.findOne({ published: true }).sort({ activityDate: -1, createdAt: -1 }).select('title')),
		isTenant ? null : one(KaryaProject.findOne({ status: 'approved', visibility: 'public' }).sort({ createdAt: -1 }).select('title slug')),
		one(models.StoreProduct.findOne({ published: true }).sort({ createdAt: -1 }).select('name slug')),
	]);
	const event = running ?? upcoming;
	return {
		news: news ? { id: String(news._id), title: news.title, slug: news.slug, at: new Date(news.createdAt).toISOString() } : null,
		newsCount,
		event: event ? { id: String(event._id), title: event.title, start: new Date(event.startDate).toISOString(), running: !!running } : null,
		album: album ? { id: String(album._id), title: album.title } : null,
		work: work ? { title: work.title, slug: work.slug } : null,
		product: product ? { name: product.name, slug: product.slug } : null,
	};
}

/** Isi situs terbaru untuk kalimat Enco. Hanya konten yang sudah terbit, disimpan lima menit per situs. */
export function getMascotFacts(key: string, models: any, isTenant: boolean): Promise<MascotFacts> {
	const saved = cache.get(key);
	if (saved && Date.now() - saved.at < FRESH_MS) return saved.data;
	const data = load(models, isTenant);
	cache.set(key, { at: Date.now(), data });
	data.catch(() => cache.delete(key));
	return data;
}
