/**
 * Tanggal wisuda dari pengumuman kampus yang sudah diambil tugas harian (prodi-student-resources.ts), untuk tema musiman.
 * Tidak ada permintaan tambahan ke situs kampus: yang dibaca ringkasan pengumuman yang tersimpan di database.
 */
const MONTHS = ['januari', 'februari', 'maret', 'april', 'mei', 'juni', 'juli', 'agustus', 'september', 'oktober', 'november', 'desember'];
// Ringkasannya sering kehilangan spasi: "dilaksanakan pada : Selasa, 01Desember2026"
const DATE = new RegExp(`(\\d{1,2})\\s*(${MONTHS.join('|')})\\s*(20\\d{2})`, 'i');
const FRESH_DAYS = 150;

interface Announcement {
	title?: string;
	excerpt?: string;
	source?: string;
	publishedAt?: string;
}

/** undefined = pengumumannya tidak terbaca atau sudah lama tidak diperbarui, jadi tidak bisa dipakai untuk memastikan apa pun. */
export function readGraduations(list: Announcement[], now = Date.now()): string[] | undefined {
	const campus = list.filter((a) => a?.source === 'uin');
	if (!campus.some((a) => now - Date.parse(a.publishedAt ?? '') < FRESH_DAYS * 86_400_000)) return undefined;
	const dates = campus.flatMap((a) => {
		if (!/wisuda/i.test(a.title ?? '')) return [];
		const [, day, month, year] = (a.excerpt ?? '').split(/dilaksanakan/i)[1]?.match(DATE) ?? [];
		if (!day) return [];
		const date = new Date(Date.UTC(Number(year), MONTHS.indexOf(month.toLowerCase()), Number(day)));
		return date.getUTCDate() === Number(day) ? [date.toISOString().slice(0, 10)] : [];
	});
	return Array.from(new Set(dates)).sort();
}

let cache: { at: number; value: string[] | undefined } | undefined;
async function graduations(): Promise<string[] | undefined> {
	if (cache && Date.now() - cache.at < 10 * 60_000) return cache.value;
	try {
		const { ProdiContent } = await import('../../db/models');
		const doc = (await ProdiContent.findOne().select('content.studentHub.announcements').lean()) as { content?: { studentHub?: { announcements?: Announcement[] } } } | null;
		cache = { at: Date.now(), value: readGraduations(doc?.content?.studentHub?.announcements ?? []) };
	} catch (error) {
		console.error('Tanggal wisuda tidak terbaca:', error);
		cache = { at: Date.now(), value: undefined };
	}
	return cache.value;
}

/** Menambahkan tanggal wisuda ke pengaturan tema musiman yang dikirim ke pengunjung. Tidak pernah ikut tersimpan. */
export async function withCampusDays<T extends object>(uiConfig: T | null | undefined): Promise<T | null | undefined> {
	const dates = await graduations();
	if (!dates) return uiConfig;
	const config = (uiConfig ?? {}) as T & { seasons?: object };
	return { ...config, seasons: { ...config.seasons, graduations: dates } };
}
