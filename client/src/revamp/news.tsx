import { beritaHref, type BeritaListItem } from '@/components/public/berita/berita-lead';
import { DEFAULT_IMAGE_URL } from '@/constants/default-image';
import { thumb } from '@/lib/thumb';
import { Link } from 'wouter';
import { fallbackImage, PhotoCard, PhotoRow, shortDate } from './archive';

const meta = (b: BeritaListItem) => (
	<>
		<time dateTime={b.createdAt}>{shortDate(b.createdAt)}</time> · {b.viewCount ?? 0} pembaca
	</>
);

/** Berita utama besar dan empat berita berikutnya di sampingnya. */
export function NewsLead({ lead, next, label }: { lead: BeritaListItem; next: BeritaListItem[]; label: string }) {
	return (
		<section aria-label="Sorotan berita" className="mb-10 grid gap-x-10 gap-y-6 lg:mb-12 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
			<Link href={beritaHref(lead)} className="ui-photo-card group">
				<span className="ui-photo is-wide">
					<img
						src={thumb(lead.image || DEFAULT_IMAGE_URL, 1280)}
						alt=""
						fetchPriority="high"
						decoding="async"
						onError={fallbackImage}
					/>
				</span>
				<span className="mt-3.5 block text-sm text-muted-foreground">{meta(lead)}</span>
				<h2 className="mt-1.5 line-clamp-3 text-xl font-bold leading-tight text-foreground sm:text-[28px]">{lead.title}</h2>
				<span className="mt-2 line-clamp-2 text-[15px] leading-6 text-muted-foreground">{lead.excerpt}</span>
			</Link>
			{next.length > 0 ? (
				<div>
					<h2 className="sr-only">{label}</h2>
					<ul className="divide-y divide-border">
						{next.map((b) => (
							<li key={b._id}>
								<PhotoRow href={beritaHref(b)} image={b.image} title={b.title} meta={meta(b)} />
							</li>
						))}
					</ul>
				</div>
			) : null}
		</section>
	);
}

export function NewsGrid({ items, as }: { items: BeritaListItem[]; as?: 'h2' | 'h3' }) {
	return (
		<ul className="grid grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-6 sm:gap-y-10 lg:grid-cols-3">
			{items.map((b) => (
				<li key={b._id}>
					<PhotoCard href={beritaHref(b)} image={b.image} title={b.title} meta={meta(b)} as={as} />
				</li>
			))}
		</ul>
	);
}
