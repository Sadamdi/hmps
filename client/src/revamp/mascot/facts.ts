import { KARYA_PATHS } from '@/hooks/use-karya';
import { toSlug } from '@/utils/slug';
import type { DashboardTodoItem } from '@shared/dashboard-todo';
import type { MascotFacts } from '@shared/mascot-facts';
import type { UiConfig } from '@shared/ui-config';
import { TODO_META, todoSentence } from '../dash-todo';
import type { EncoNews } from './brain';

type Messages = UiConfig['mascot']['messages'];

const DAY = 24 * 60 * 60 * 1000;

/** Judul pendek untuk balon kata: bagian sebelum titik dua atau tanda hubung, lalu dipotong di batas kata. */
export function shortTitle(title: string, max = 46): string {
	const head = title.split(/\s*[:—–|]\s+|\s-\s/)[0].trim();
	const base = head.length >= 6 ? head : title.trim();
	return base.length <= max ? base : `${base.slice(0, max - 1).replace(/\s+\S*$/, '')}…`;
}

export function dayGreeting(now: Date): string {
	const h = now.getHours();
	return h < 4 || h >= 18 ? 'Selamat malam' : h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : 'Selamat sore';
}

/** Jarak hari menurut kalender, bukan selisih 24 jam. */
function daysUntil(iso: string, now: Date): number {
	const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
	return Math.round((midnight(new Date(iso)) - midnight(now)) / DAY);
}

interface FactContext {
	facts?: MascotFacts;
	name?: string;
	todo?: DashboardTodoItem[];
	storePath: string;
	now: Date;
}

/** Isi penanda kalimat dan kabar yang bisa disampaikan Enco, dari data situs saat ini. */
export function readSite({ facts, name, todo, storePath, now }: FactContext): { values: Record<string, string>; news: EncoNews[] } {
	const values: Record<string, string> = {
		sapaan: dayGreeting(now),
		hari: now.toLocaleDateString('id-ID', { weekday: 'long' }),
	};
	const news: EncoNews[] = [];
	if (name) values.nama = name;
	if (todo?.length) {
		values.tugas = todoSentence(todo);
		const total = todo.reduce((n, t) => n + t.count, 0);
		const { href, action } = TODO_META[todo[0].key];
		news.push({ id: `tugas-${total}`, papan: [String(total), 'menunggu'], teks: `${values.tugas} menunggu.`, href, tombol: action });
	}
	if (!facts) return { values, news };

	const { event } = facts;
	if (event) {
		const title = shortTitle(event.title);
		const left = daysUntil(event.start, now);
		const count = event.running ? 'sedang berlangsung' : left <= 0 ? 'hari ini' : left === 1 ? 'besok' : `${left} hari lagi`;
		values.event = title;
		values.hitung_event = count;
		news.push({
			id: `event-${event.id}-${left}`,
			papan: [event.running ? 'Sekarang' : left <= 0 ? 'Hari ini' : `H-${left}`, title],
			teks: event.running ? `${title} sedang berlangsung!` : `${title}, ${count}.`,
			href: `/events/${new Date(event.start).getFullYear()}/${toSlug(event.title) || event.id}`,
			tombol: 'Lihat event',
		});
	}
	if (facts.newsCount) values.jumlah_berita = facts.newsCount.toLocaleString('id-ID');
	if (facts.news) {
		const title = shortTitle(facts.news.title);
		const fresh = now.getTime() - new Date(facts.news.at).getTime() < 14 * DAY;
		values.berita = title;
		news.push({ id: `berita-${facts.news.id}`, teks: `${fresh ? 'Baru' : 'Berita terakhir'}: ${title}`, href: `/berita/${facts.news.slug || facts.news.id}`, tombol: 'Baca' });
	}
	if (facts.work) {
		const title = shortTitle(facts.work.title);
		values.karya = title;
		news.push({ id: `karya-${facts.work.slug}`, teks: `Karya terbaru: ${title}`, href: KARYA_PATHS.project(facts.work.slug), tombol: 'Lihat karya' });
	}
	if (facts.product) {
		const title = shortTitle(facts.product.name);
		values.produk = title;
		news.push({ id: `produk-${facts.product.slug}`, papan: ['Baru!', title], teks: `${title} ada di toko.`, href: `${storePath}/${facts.product.slug}`, tombol: 'Lihat produk' });
	}
	if (facts.album) {
		const title = shortTitle(facts.album.title);
		values.galeri = title;
		news.push({ id: `galeri-${facts.album.id}`, teks: `Ada foto baru: ${title}`, href: `/library/${toSlug(facts.album.title) || facts.album.id}`, tombol: 'Lihat foto' });
	}
	return { values, news };
}

/** Mengganti penanda {..}. Kalimat yang datanya belum ada dilewati. */
export function fillMessages(messages: Messages, values: Record<string, string>): Record<string, string[]> {
	const fill = (line: string) => {
		let complete = true;
		const text = line.replace(/\{(\w+)\}/g, (_, key: string) => {
			if (!values[key]) complete = false;
			return values[key] ?? '';
		});
		return complete ? text : null;
	};
	return Object.fromEntries(Object.entries(messages).map(([topic, lines]) => [topic, lines.map(fill).filter((l): l is string => !!l)]));
}
