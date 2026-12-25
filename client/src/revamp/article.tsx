import type { EventAttachmentPreviewItem } from '@/components/public/event-attachment-preview-dialog';
import { PageBreadcrumb } from '@/components/public/page-breadcrumb';
import RichHtmlWithEmbeds from '@/components/public/rich-html-with-embeds';
import { DEFAULT_IMAGE_URL } from '@/constants/default-image';
import { thumb } from '@/lib/thumb';
import { toSlug } from '@/utils/slug';
import { CalendarDays, Images } from 'lucide-react';
import type { MouseEventHandler, ReactNode } from 'react';
import { fallbackImage, PhotoRow, shortDate } from './archive';
import { AttachmentRows, LinkRows, Outline, Panel, ShareButton, type LinkRow } from './reading';

type Article = {
	title: string;
	excerpt?: string;
	content: string;
	image: string;
	author: string;
	authorsDisplay?: string;
	createdAt: string;
	updatedAt?: string;
	viewCount?: number;
	tags?: string[];
	attachments?: { name: string; url: string; type?: string }[];
	relatedGalleryPreview?: { _id: string; title: string }[];
};

export function RevampArticle({
	article,
	minutes,
	events,
	related,
	comments,
	onContentClick,
	onTag,
	onPreview,
}: {
	article: Article;
	minutes: number;
	events: { _id: string; title: string; yearId?: { year: number } | null }[];
	related: { _id?: string; id?: string | number; slug?: string; title: string; image?: string; createdAt?: string }[];
	comments: ReactNode;
	onContentClick: MouseEventHandler<HTMLDivElement>;
	onTag: (tag: string) => void;
	onPreview: (item: EventAttachmentPreviewItem) => void;
}) {
	const crumb = article.title.length > 48 ? `${article.title.slice(0, 48)}…` : article.title;
	const links: LinkRow[] = [
		...events.map((ev) => ({
			key: ev._id,
			href: ev.yearId?.year ? `/events/${ev.yearId.year}/${toSlug(ev.title) || ev._id}` : '/events',
			icon: CalendarDays,
			title: ev.title,
			note: ev.yearId?.year ? `Event ${ev.yearId.year}` : 'Event',
		})),
		...(article.relatedGalleryPreview ?? []).map((g) => ({
			key: g._id,
			href: `/library/${toSlug(g.title) || g._id}`,
			icon: Images,
			title: g.title,
			note: 'Galeri',
		})),
	];
	const edited = article.updatedAt && shortDate(article.updatedAt) !== shortDate(article.createdAt);

	return (
		<main className="ui-reading">
			<PageBreadcrumb items={[{ label: 'Beranda', href: '/' }, { label: 'Berita', href: '/berita' }, { label: crumb }]} />
			<article>
				<h1 className="break-words text-[28px] font-bold leading-[1.15] text-foreground sm:text-[40px]">{article.title}</h1>
				<div className="mb-6 mt-4 flex flex-wrap items-center justify-between gap-3">
					<p className="text-sm leading-6 text-muted-foreground">
						<time dateTime={article.createdAt}>{shortDate(article.createdAt)}</time> · {article.viewCount ?? 0} pembaca · {minutes} menit baca
						<br />
						Oleh <span className="font-semibold text-foreground">{article.authorsDisplay || article.author}</span>
						{edited ? <> · Diperbarui {shortDate(article.updatedAt!)}</> : null}
					</p>
					<ShareButton title={article.title} text={article.excerpt} />
				</div>
				<img
					src={thumb(article.image || DEFAULT_IMAGE_URL, 1280)}
					alt={article.title}
					fetchPriority="high"
					className="ui-reading-cover"
					onError={fallbackImage}
				/>
				<div className="mt-8 space-y-8">
					<Outline content={article.content} />
					<div onClickCapture={onContentClick}>
						<RichHtmlWithEmbeds
							content={article.content}
							className="prose max-w-none berita-content dark:prose-invert prose-headings:text-foreground prose-p:text-foreground prose-strong:text-foreground prose-li:text-foreground prose-a:text-primary prose-blockquote:text-muted-foreground"
						/>
					</div>
					{article.tags?.length ? (
						<div role="group" aria-label="Tag" className="flex flex-wrap gap-2">
							{article.tags.map((tag) => (
								<button key={tag} type="button" onClick={() => onTag(tag)} className="ui-chip is-small ui-press">
									{tag}
								</button>
							))}
						</div>
					) : null}
					{article.attachments?.length ? (
						<Panel title="Lampiran">
							<AttachmentRows items={article.attachments} onOpen={onPreview} />
						</Panel>
					) : null}
					{links.length ? (
						<Panel title="Terkait">
							<LinkRows rows={links} />
						</Panel>
					) : null}
				</div>
			</article>
			{comments}
			{related.length ? (
				<section className="mt-10" aria-labelledby="berita-terkait">
					<h2 id="berita-terkait" className="mb-1 text-xl font-bold text-foreground">
						Berita Terkait
					</h2>
					<ul className="divide-y divide-border">
						{related.map((r) => (
							<li key={String(r._id || r.id)}>
								<PhotoRow
									href={`/berita/${r.slug || r._id || r.id}`}
									image={r.image}
									title={r.title}
									meta={r.createdAt ? shortDate(r.createdAt) : undefined}
								/>
							</li>
						))}
					</ul>
				</section>
			) : null}
		</main>
	);
}
