import { normalizeLibraryImageUrl } from '@/lib/library-display';
import { thumb } from '@/lib/thumb';
import { cn } from '@/lib/utils';
import { toSlug } from '@/utils/slug';
import { useQuery } from '@tanstack/react-query';
import { Play } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'wouter';

type Album = {
	_id?: string;
	id?: string | number;
	title: string;
	type?: string;
	date?: string;
	images?: string[];
	mediaKinds?: string[];
	relatedEventIds?: string[];
	relatedBeritaIds?: string[];
};

const keyOf = (a: Album) => String(a._id || a.id);
const isPhoto = (a: Album, i: number) => {
	const src = normalizeLibraryImageUrl(a.images?.[i]);
	return !!src && !/^(data:|https:\/\/drive\.google\.com)/.test(src) && a.mediaKinds?.[i] !== 'video' && a.type !== 'video';
};

async function fetchList<T>(url: string): Promise<T[]> {
	const res = await fetch(url);
	if (!res.ok) throw new Error(`HTTP ${res.status}`);
	const body = await res.json();
	return Array.isArray(body) ? body : (body?.data ?? []);
}

/**
 * Sampul album. Album dari folder Drive hanya punya gambar pengganti,
 * jadi sampulnya foto berita atau event terkait; foto yang sama dihindari selagi ada pilihan lain.
 */
export function useAlbumCovers(albums: Album[], enabled = true) {
	const need = enabled && albums.some((a) => !isPhoto(a, 0));
	const { data: events } = useQuery<{ _id: string; thumbnail?: string }[]>({
		queryKey: ['/api/events/published'],
		queryFn: () => fetchList('/api/events/published'),
		enabled: need,
		staleTime: 60_000,
	});
	const { data: news } = useQuery<{ _id: string; image?: string }[]>({
		queryKey: ['/api/berita', 'card'],
		queryFn: () => fetchList('/api/berita?view=card'),
		enabled: need,
		staleTime: 60_000,
	});
	return useMemo(() => {
		const newsById = new Map(news?.map((n) => [n._id, n.image]));
		const eventById = new Map(events?.map((e) => [e._id, e.thumbnail]));
		const used = new Set<string>();
		const covers = new Map<string, string>();
		for (const a of albums) {
			const own = a.images?.findIndex((_, i) => isPhoto(a, i)) ?? -1;
			const choices = [
				own >= 0 ? normalizeLibraryImageUrl(a.images![own]) : undefined,
				...(a.relatedBeritaIds ?? []).map((id) => newsById.get(id)),
				...(a.relatedEventIds ?? []).map((id) => eventById.get(id)),
			].filter((x): x is string => !!x);
			const cover = choices.find((c) => !used.has(c)) ?? choices[0];
			if (!cover) continue;
			used.add(cover);
			covers.set(keyOf(a), cover);
		}
		return covers;
	}, [albums, events, news]);
}

export function AlbumMosaic({ albums, covers }: { albums: Album[]; covers: Map<string, string> }) {
	return (
		<ul className="ui-mosaic">
			{albums.map((a, i) => {
				const cover = covers.get(keyOf(a));
				// Satu foto besar tiap lima album; kelompok terakhir yang tidak genap memakai ukuran biasa agar tidak berlubang
				const big = i % 5 === 0 && i + 5 <= albums.length;
				return (
					<li key={keyOf(a)} className={big ? 'is-big' : undefined}>
						<Link href={`/library/${toSlug(a.title) || keyOf(a)}`} className={cn('ui-tile group', !cover && 'is-plain')}>
							{cover ? <img src={thumb(cover, big ? 1280 : 640)} alt="" loading={i < 5 ? 'eager' : 'lazy'} decoding="async" /> : null}
							{a.type === 'video' ? (
								<span className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-black/60 text-white">
									<Play aria-hidden className="h-4 w-4 fill-current" />
									<span className="sr-only">Video</span>
								</span>
							) : null}
							<span className="ui-tile-text">
								<h2 className="line-clamp-2 text-[15px] font-semibold leading-snug sm:text-lg">{a.title}</h2>
								{a.date ? <span className="mt-0.5 block text-[13px] opacity-85">{a.date}</span> : null}
							</span>
						</Link>
					</li>
				);
			})}
		</ul>
	);
}
