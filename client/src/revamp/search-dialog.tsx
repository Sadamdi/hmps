import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { KARYA_PATHS } from '@/hooks/use-karya';
import { softNavigate } from '@/lib/page-transitions';
import { plainText } from '@/lib/plain-text';
import { useApiUrl, useTenant } from '@/lib/tenant-context';
import { thumb } from '@/lib/thumb';
import { cn } from '@/lib/utils';
import { toSlug } from '@/utils/slug';
import { searchTokens, smartSearchScore } from '@shared/smart-search';
import { useQuery } from '@tanstack/react-query';
import { Loader2, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { shortDate } from './archive';
import { useAlbumCovers } from './gallery';

type Kind = 'berita' | 'event' | 'galeri' | 'karya' | 'toko';
type Hit = { key: string; kind: Kind; title: string; note: string; href: string; image?: string; score: number };

const KIND_LABEL: Record<Kind, string> = { berita: 'Berita', event: 'Event', galeri: 'Galeri', karya: 'Karya', toko: 'Toko' };
const PER_KIND_IN_ALL = 4;
const NO_ITEMS: never[] = [];

async function getList(url: string) {
	const res = await fetch(url, { credentials: 'include' });
	if (!res.ok) throw new Error(`HTTP ${res.status}`);
	const body = await res.json();
	return Array.isArray(body) ? body : (body?.data ?? body?.items ?? []);
}

function useDebounced(value: string, ms: number) {
	const [late, setLate] = useState(value);
	useEffect(() => {
		const t = setTimeout(() => setLate(value), ms);
		return () => clearTimeout(t);
	}, [value, ms]);
	return late;
}

/** Cari ke semua isi publik. Berita, event, dan galeri dinilai di perangkat; karya dan toko memakai pencarian server. */
export default function SearchDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
	const { basePath, isTenant } = useTenant();
	const [text, setText] = useState('');
	const [kind, setKind] = useState<Kind | 'semua'>('semua');
	const [active, setActive] = useState(0);
	const listRef = useRef<HTMLUListElement>(null);
	const q = useDebounced(text.trim(), 200);
	const ready = searchTokens(q).length > 0;

	const list = <T,>(key: unknown[], url: string, enabled = true) => ({ queryKey: key, queryFn: () => getList(url) as Promise<T[]>, enabled: open && enabled, staleTime: 60_000 });
	const news = useQuery(list<any>(['/api/berita', 'card'], '/api/berita?view=card'));
	const events = useQuery(list<any>(['/api/events/published'], '/api/events/published'));
	const albums = useQuery(list<any>(['/api/library', 'search'], '/api/library?page=1&limit=100'));
	const works = useQuery(list<any>(['karya-search', q], `/api/karya/public/projects?q=${encodeURIComponent(q)}&limit=8`, ready && !isTenant));
	const productsUrl = useApiUrl('/store/public/products');
	const settingsUrl = useApiUrl('/store/public/settings');
	const store = useQuery<{ navbarPath?: string }>({
		queryKey: [settingsUrl],
		queryFn: async () => (await fetch(settingsUrl, { credentials: 'include' })).json(),
		enabled: open,
		staleTime: 60_000,
	});
	const products = useQuery(list<any>([productsUrl, 'search', q], `${productsUrl}?q=${encodeURIComponent(q)}&limit=8`, ready));
	const covers = useAlbumCovers(albums.data ?? NO_ITEMS, open);

	const hits = useMemo<Hit[]>(() => {
		if (!ready) return [];
		const out: Hit[] = [];
		const add = (hit: Omit<Hit, 'score'>, body: string) => {
			const score = smartSearchScore(q, hit.title, body);
			if (score > 0) out.push({ ...hit, score });
		};
		for (const b of news.data ?? []) {
			add({ key: b._id, kind: 'berita', title: b.title, note: shortDate(b.createdAt), href: `/berita/${b.slug || b._id}`, image: b.image }, `${b.excerpt ?? ''} ${(b.tags ?? []).join(' ')}`);
		}
		for (const e of events.data ?? []) {
			const year = e.yearId?.year ?? new Date(e.startDate).getFullYear();
			add({ key: e._id, kind: 'event', title: e.title, note: shortDate(e.startDate), href: `/events/${year}/${toSlug(e.title) || e._id}`, image: e.thumbnail }, plainText(e.description));
		}
		for (const a of albums.data ?? []) {
			add({ key: a._id, kind: 'galeri', title: a.title, note: a.date ?? '', href: `/library/${toSlug(a.title) || a._id}`, image: covers.get(String(a._id)) }, `${a.description ?? ''} ${(a.tags ?? []).join(' ')}`);
		}
		out.sort((a, b) => b.score - a.score);
		for (const p of works.data ?? []) {
			out.push({ key: p.slug, kind: 'karya', title: p.title, note: p.author?.name ?? '', href: KARYA_PATHS.project(p.slug), image: p.coverGenerated ? undefined : p.coverThumb?.replace('{w}', '320') ?? p.coverUrl, score: 0 });
		}
		const storePath = `/${String(store.data?.navbarPath || '/toko').replace(/^\/+|\/+$/g, '')}`;
		for (const p of products.data ?? []) {
			out.push({ key: p._id, kind: 'toko', title: p.name, note: p.shortDescription ?? '', href: `${storePath}/${p.slug}`, image: p.thumbnail, score: 0 });
		}
		return out;
	}, [ready, q, news.data, events.data, albums.data, covers, works.data, products.data, store.data]);

	const kinds = (Object.keys(KIND_LABEL) as Kind[]).filter((k) => hits.some((h) => h.kind === k));
	const current = kind !== 'semua' && kinds.includes(kind) ? kind : 'semua';
	const shown = useMemo(() => {
		if (current !== 'semua') return hits.filter((h) => h.kind === current).slice(0, 20);
		const seen: Partial<Record<Kind, number>> = {};
		return hits.filter((h) => (seen[h.kind] = (seen[h.kind] ?? 0) + 1) <= PER_KIND_IN_ALL);
	}, [hits, current]);

	useEffect(() => setActive(0), [q, current]);
	useEffect(() => {
		listRef.current?.querySelector('[data-active=true]')?.scrollIntoView({ block: 'nearest' });
	}, [active]);

	const loading = ready && (news.isLoading || events.isLoading || albums.isLoading || works.isFetching || products.isFetching);
	const failed = news.isError && events.isError && albums.isError;
	const go = (hit: Hit) => {
		onOpenChange(false);
		softNavigate(`${basePath}${hit.href}`);
	};

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent hideCloseButton className="ui-search-dialog">
				<DialogTitle className="sr-only">Cari</DialogTitle>
				<DialogDescription className="sr-only">Cari berita, event, galeri, karya, dan produk.</DialogDescription>
				<div className="relative">
					<Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
					<input
						autoFocus
						type="search"
						value={text}
						onChange={(e) => setText(e.target.value)}
						onKeyDown={(e) => {
							if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
								e.preventDefault();
								setActive((i) => (shown.length ? (i + (e.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length : 0));
							} else if (e.key === 'Enter' && shown[active]) {
								e.preventDefault();
								go(shown[active]);
							}
						}}
						placeholder="Cari berita, event, galeri, karya, produk"
						aria-label="Kata yang dicari"
						role="combobox"
						aria-expanded={shown.length > 0}
						aria-controls="hasil-cari"
						aria-activedescendant={shown[active] ? `hasil-${active}` : undefined}
						className="ui-search h-12 w-full rounded-[10px] border border-input bg-background pl-11 pr-12 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
					/>
					<button
						type="button"
						aria-label={text ? 'Hapus kata' : 'Tutup pencarian'}
						onClick={() => (text ? setText('') : onOpenChange(false))}
						className="absolute right-0.5 top-0.5 grid h-11 w-11 place-items-center rounded-[10px] text-muted-foreground hover:text-foreground">
						<X className="h-[18px] w-[18px]" />
					</button>
				</div>

				{kinds.length > 1 ? (
					<div role="group" aria-label="Jenis hasil" className="flex flex-wrap gap-2">
						{(['semua', ...kinds] as const).map((k) => (
							<button key={k} type="button" aria-pressed={current === k} onClick={() => setKind(k)} className={cn('ui-chip is-small ui-press', current === k && 'is-active')}>
								{k === 'semua' ? 'Semua' : KIND_LABEL[k]}
							</button>
						))}
					</div>
				) : null}

				<p aria-live="polite" className={cn('text-[15px] text-muted-foreground', shown.length > 0 && 'sr-only')}>
					{!ready ? 'Ketik nama kegiatan, orang, atau topik.' : loading ? (
						<span className="inline-flex items-center gap-2">
							<Loader2 aria-hidden className="h-4 w-4 animate-spin" /> Mencari
						</span>
					) : failed ? 'Pencarian belum bisa dimuat. Coba lagi sebentar.' : shown.length === 0 ? `Tidak ada hasil untuk "${q}". Coba kata yang lebih pendek.` : `${shown.length} hasil`}
				</p>

				{shown.length > 0 ? (
					<ul ref={listRef} id="hasil-cari" role="listbox" aria-label="Hasil pencarian" className="ui-search-results">
						{shown.map((h, i) => (
							<li key={`${h.kind}-${h.key}`} id={`hasil-${i}`} role="option" aria-selected={i === active} data-active={i === active}>
								<a
									href={`${basePath}${h.href}`}
									tabIndex={-1}
									onMouseMove={() => i !== active && setActive(i)}
									onClick={(e) => {
										if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
										e.preventDefault();
										go(h);
									}}>
									<span className="ui-photo">{h.image ? <img src={thumb(h.image, 320)} alt="" loading="lazy" /> : null}</span>
									<span className="min-w-0">
										<span className="line-clamp-2 font-semibold leading-snug">{h.title}</span>
										<span className="mt-0.5 block truncate text-[13px] text-muted-foreground">
											{KIND_LABEL[h.kind]}
											{h.note ? ` · ${h.note}` : ''}
										</span>
									</span>
								</a>
							</li>
						))}
					</ul>
				) : null}
			</DialogContent>
		</Dialog>
	);
}
