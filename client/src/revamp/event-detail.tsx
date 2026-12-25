import type { EventAttachmentPreviewItem } from '@/components/public/event-attachment-preview-dialog';
import { getEventStatus, StatusBadge } from '@/components/public/events-tree';
import RichHtmlWithEmbeds from '@/components/public/rich-html-with-embeds';
import { thumb } from '@/lib/thumb';
import { FileText, Images } from 'lucide-react';
import type { ReactNode } from 'react';
import { fallbackImage, PhotoCard, PhotoRow } from './archive';
import { eventDateRange, eventHref } from './events';
import { AttachmentRows, LinkRows, Panel, ShareButton } from './reading';

type EventLite = { _id: string; title: string; thumbnail?: string; startDate: string; endDate: string };
type EventFull = EventLite & {
	description?: string;
	viewCount?: number;
	attachments?: { name: string; url: string }[];
	relatedBerita?: { _id: string; title: string; slug?: string }[];
	relatedGalleryPreview?: { _id: string; title: string; slug?: string }[];
	children?: EventLite[];
};

export function RevampEventDetail({
	event,
	year,
	breadcrumb,
	related,
	comments,
	onPreview,
}: {
	event: EventFull;
	year: string | number;
	breadcrumb: ReactNode;
	related: { _id: string; title: string; slug?: string; thumbnail?: string; year?: number }[];
	comments: ReactNode;
	onPreview: (item: EventAttachmentPreviewItem) => void;
}) {
	const links = [
		...(event.relatedBerita ?? []).map((b) => ({ key: b._id, href: `/berita/${b.slug || b._id}`, icon: FileText, title: b.title, note: 'Berita' })),
		...(event.relatedGalleryPreview ?? []).map((g) => ({
			key: g._id,
			href: `/library/${g.slug || g._id}`,
			icon: Images,
			title: g.title,
			note: 'Galeri',
		})),
	];
	return (
		<main className="mx-auto w-full max-w-7xl flex-1 px-4 pb-12 pt-6 sm:px-6 sm:pt-8 lg:px-8">
			{breadcrumb}
			<article>
				<h1 className="max-w-4xl break-words text-[28px] font-bold leading-[1.15] text-foreground sm:text-[40px]">{event.title}</h1>
				<div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-10">
					<div className="min-w-0 space-y-8">
						{event.thumbnail ? (
							<img
								src={thumb(event.thumbnail, 1280)}
								alt={event.title}
								fetchPriority="high"
								className="ui-reading-cover"
								onError={fallbackImage}
							/>
						) : null}
						{event.description ? (
							<RichHtmlWithEmbeds content={event.description} className="prose max-w-[68ch] dark:prose-invert prose-a:text-primary" />
						) : null}
						{event.children?.length ? (
							<section aria-labelledby="sub-event">
								<h2 id="sub-event" className="mb-1 text-xl font-bold text-foreground">
									Sub-Event
								</h2>
								<ul className="divide-y divide-border">
									{event.children.map((c) => (
										<li key={c._id}>
											<PhotoRow
												href={eventHref(c, year)}
												image={c.thumbnail}
												title={c.title}
												meta={eventDateRange(c.startDate, c.endDate)}
											/>
										</li>
									))}
								</ul>
							</section>
						) : null}
					</div>
					<aside className="space-y-4" aria-label="Keterangan event">
						<div className="ui-card p-4 sm:p-5">
							<dl className="ui-facts">
								<div>
									<dt>Tanggal</dt>
									<dd>{eventDateRange(event.startDate, event.endDate)}</dd>
								</div>
								<div>
									<dt>Status</dt>
									<dd>
										<StatusBadge status={getEventStatus(event.startDate, event.endDate)} />
									</dd>
								</div>
								<div>
									<dt>Dilihat</dt>
									<dd>{event.viewCount ?? 0} kali</dd>
								</div>
							</dl>
							<div className="mt-4 [&>button]:w-full">
								<ShareButton title={event.title} />
							</div>
						</div>
						{event.attachments?.length ? (
							<Panel title="Lampiran">
								<AttachmentRows items={event.attachments} onOpen={onPreview} />
							</Panel>
						) : null}
						{links.length ? (
							<Panel title="Terkait">
								<LinkRows rows={links} />
							</Panel>
						) : null}
					</aside>
				</div>
			</article>
			{related.length ? (
				<section className="mt-12" aria-labelledby="event-terkait">
					<h2 id="event-terkait" className="mb-4 text-xl font-bold text-foreground">
						Event Terkait
					</h2>
					<ul className="grid grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-5 md:grid-cols-3 lg:grid-cols-4">
						{related.map((r) => (
							<li key={r._id}>
								<PhotoCard href={`/events/${r.year ?? year}/${r.slug || r._id}`} image={r.thumbnail} title={r.title} meta={r.year} />
							</li>
						))}
					</ul>
				</section>
			) : null}
			<div className="max-w-3xl">{comments}</div>
		</main>
	);
}
