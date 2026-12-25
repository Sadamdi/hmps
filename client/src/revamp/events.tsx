import type { TimelineEventItem, TimelineYearGroup } from '@/components/public/events/event-timeline';
import { getEventStatus, StatusBadge } from '@/components/public/events-tree';
import { MONTH_NAMES } from '@/constants/month-names';
import { toSlug } from '@/utils/slug';
import { ArrowRight } from 'lucide-react';
import { Link } from 'wouter';
import { PhotoCard, PhotoRow } from './archive';

export function eventHref(ev: Pick<TimelineEventItem, '_id' | 'title'>, year: number | string) {
	return `/events/${year}/${toSlug(ev.title) || ev._id}`;
}

/** "1 November 2026", "3–5 Oktober 2026", atau "30 September – 2 Oktober 2026". */
export function eventDateRange(start: string, end?: string) {
	const a = new Date(start);
	const b = end ? new Date(end) : a;
	const month = (d: Date) => MONTH_NAMES[d.getMonth()];
	const sameYear = a.getFullYear() === b.getFullYear();
	if (sameYear && a.getMonth() === b.getMonth()) {
		const days = a.getDate() === b.getDate() ? a.getDate() : `${a.getDate()}–${b.getDate()}`;
		return `${days} ${month(a)} ${a.getFullYear()}`;
	}
	return `${a.getDate()} ${month(a)}${sameYear ? '' : ` ${a.getFullYear()}`} – ${b.getDate()} ${month(b)} ${b.getFullYear()}`;
}

function Status({ ev }: { ev: TimelineEventItem }) {
	const status = getEventStatus(ev.startDate, ev.endDate);
	return status === 'expired' ? null : (
		<span className="rounded-full bg-card">
			<StatusBadge status={status} />
		</span>
	);
}

/** Satu tahun di halaman Event: tiga kegiatan terbaru dan tautan ke semuanya. */
export function YearSection({ year, events }: { year: number; events: TimelineEventItem[] }) {
	const latest = [...events].sort((a, b) => +new Date(b.startDate) - +new Date(a.startDate)).slice(0, 3);
	return (
		<section aria-labelledby={`tahun-${year}`}>
			<div className="mb-4 flex items-center justify-between gap-4">
				<h2 id={`tahun-${year}`} className="text-2xl font-bold text-foreground sm:text-[28px]">
					{year}
				</h2>
				<Link href={`/events/${year}`} className="ui-more">
					{events.length} kegiatan <ArrowRight aria-hidden className="h-4 w-4" />
					<span className="sr-only">tahun {year}</span>
				</Link>
			</div>
			<ul className="ui-year-cards">
				{latest.map((ev) => (
					<li key={ev._id}>
						<PhotoCard
							href={eventHref(ev, year)}
							image={ev.thumbnail}
							title={ev.title}
							meta={eventDateRange(ev.startDate, ev.endDate)}
							badge={<Status ev={ev} />}
						/>
					</li>
				))}
			</ul>
		</section>
	);
}

/** Kegiatan setahun pada satu garis waktu; nama bulan berdiri di atas kegiatan pertamanya. */
export function MonthTimeline({ groups }: { groups: TimelineYearGroup[] }) {
	const cards = groups.flatMap(({ year, months }) =>
		months.flatMap(({ month, events }) => events.map((ev, i) => ({ ev, year, month, first: i === 0 }))),
	);
	return (
		<ol className="ui-timeline">
			{cards.map(({ ev, year, month, first }) => (
				<li key={ev._id}>
					<p className={first ? 'ui-month' : 'ui-month is-same'}>{first ? MONTH_NAMES[month - 1] : null}</p>
					<PhotoCard
						href={eventHref(ev, year)}
						image={ev.thumbnail}
						title={ev.title}
						meta={eventDateRange(ev.startDate, ev.endDate)}
						badge={<Status ev={ev} />}
						as="h2"
					/>
				</li>
			))}
		</ol>
	);
}

/** Semua kegiatan sebagai baris, dikelompokkan per tahun. */
export function EventRows({ groups }: { groups: TimelineYearGroup[] }) {
	return (
		<div className="space-y-10">
			{groups.map(({ year, months }) => (
				<section key={year} aria-labelledby={`semua-${year}`}>
					<h2 id={`semua-${year}`} className="mb-1 text-2xl font-bold text-foreground">
						{year}
					</h2>
					<ul className="ui-rows">
						{[...months]
							.reverse()
							.flatMap((m) => m.events)
							.map((ev) => (
								<li key={ev._id}>
									<PhotoRow
										href={eventHref(ev, year)}
										image={ev.thumbnail}
										title={ev.title}
										meta={
											<>
												{eventDateRange(ev.startDate, ev.endDate)} · {ev.viewCount ?? 0} dilihat
											</>
										}
									/>
								</li>
							))}
					</ul>
				</section>
			))}
		</div>
	);
}
