import { softNavigate } from '@/lib/page-transitions';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import AIChat from '@/components/public/ai-chat-lazy';
import Footer from '@/components/public/footer';
import Navbar from '@/components/public/navbar';
import { ArchiveHeader } from '@/components/public/archive/archive-header';
import { ArchiveGridItem, formatArchiveIndex } from '@/components/public/archive/archive-meta';
import { useQuery } from '@tanstack/react-query';
import { YearSection } from '@/revamp/events';
import { useUiConfig } from '@/revamp/use-ui-config';
import type { TimelineEventItem } from '@/components/public/events/event-timeline';
import { ArrowUpRight, CalendarDays } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'wouter';
import { useTenant } from '@/lib/tenant-context';

interface EventYearDoc {
	_id: string;
	year: number;
	isActiveOnHome?: boolean;
}

interface PublishedEventLite extends TimelineEventItem {
	yearId: { year: number } | null;
}

export default function EventsYearPicker() {
	const { isNew } = useUiConfig();
	const { data, isLoading, isError, refetch } = useQuery<EventYearDoc[]>({
		queryKey: ['/api/event-years'],
		queryFn: async () => {
			const res = await fetch('/api/event-years');
			if (!res.ok) throw new Error('Failed to fetch');
			return res.json();
		},
	});

	// Jumlah kegiatan per tahun — opsional; query key sama dengan /events/all jadi cache dipakai bersama.
	const { data: published } = useQuery<PublishedEventLite[]>({
		queryKey: ['/api/events/published'],
		queryFn: async () => {
			const res = await fetch('/api/events/published');
			if (!res.ok) throw new Error('Failed to fetch');
			return res.json();
		},
	});

	const years = useMemo(() => [...(data ?? [])].sort((a, b) => b.year - a.year), [data]);

	const countByYear = useMemo(() => {
		const m = new Map<number, number>();
		(published ?? []).forEach((ev) => {
			const y = ev.yearId?.year ?? new Date(ev.startDate).getFullYear();
			m.set(y, (m.get(y) ?? 0) + 1);
		});
		return m;
	}, [published]);

	const eventsByYear = useMemo(() => {
		const m = new Map<number, PublishedEventLite[]>();
		(published ?? []).forEach((ev) => {
			const y = ev.yearId?.year ?? new Date(ev.startDate).getFullYear();
			m.set(y, [...(m.get(y) ?? []), ev]);
		});
		return m;
	}, [published]);
	const quietYears = published ? years.filter((y) => !eventsByYear.has(y.year)) : [];

	const { basePath } = useTenant();
	const bp = basePath || '';
	const scrollToSection = (id: string) => {
		softNavigate(bp ? `${bp}/#${id}` : `/#${id}`);
	};

	return (
		<div className="min-h-screen flex flex-col bg-background">
			<Navbar activeSection="" scrollToSection={scrollToSection} />
			<ArchiveHeader
				breadcrumb={[{ label: 'Beranda', href: '/' }, { label: 'Event' }]}
				eyebrow="Linimasa"
				icon={<CalendarDays />}
				title="Event"
				description="Pilih tahun untuk menelusuri kegiatan dan acara Himpunan."
				stats={
					isLoading || isError
						? undefined
						: [
								{ label: 'Tahun', value: years.length },
								...(published ? [{ label: 'Kegiatan', value: published.length }] : []),
							]
				}
				compact={{
					scene: 'events',
					title: 'Event',
					line: published ? `${published.length} kegiatan dalam ${eventsByYear.size} tahun` : undefined,
					action: (
						<Button asChild variant="outline" className="ui-press h-11 rounded-[10px] px-4">
							<Link href="/events/all">Lihat Semua Event</Link>
						</Button>
					),
				}}
			/>
			<main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
				{isLoading && (
					<div className="grid gap-3 sm:gap-5 grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
						{[1, 2, 3, 4].map((i) => (
							<Skeleton key={i} className="h-36 rounded-xl" />
						))}
					</div>
				)}

				{isError && (
					<div className="text-center py-12 bg-card border border-border/70 rounded-xl">
						<p className="text-muted-foreground mb-4">Gagal memuat tahun event.</p>
						<Button variant="outline" size="sm" onClick={() => refetch()}>
							Coba Lagi
						</Button>
					</div>
				)}

				{!isLoading && !isError && years.length === 0 && (
					<div className="text-center py-12 text-muted-foreground bg-card border border-border/70 rounded-xl">
						Belum ada tahun event yang tersedia.
					</div>
				)}

				{isNew && published ? (
					<div className="space-y-12 sm:space-y-14">
						{Array.from(eventsByYear)
							.sort((a, b) => b[0] - a[0])
							.map(([year, list]) => (
								<YearSection key={year} year={year} events={list} />
							))}
						{quietYears.length > 0 ? (
							<p className="text-[15px] text-muted-foreground">
								Belum ada kegiatan di{' '}
								{quietYears.map((y, i) => (
									<span key={y._id}>
										{i > 0 ? ', ' : ''}
										<Link href={`/events/${y.year}`} className="font-semibold text-foreground underline underline-offset-4">
											{y.year}
										</Link>
									</span>
								))}
								.
							</p>
						) : null}
					</div>
				) : null}

				{!(isNew && published) && years.length > 0 && (
					<div className="grid gap-3 sm:gap-5 grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
						{years.map((yr, i) => {
							const count = published ? (countByYear.get(yr.year) ?? 0) : undefined;
							return (
								<ArchiveGridItem key={yr._id} order={i}>
									<Link
										href={`/events/${yr.year}`}
										className="archive-card group flex h-full flex-col justify-between gap-6 rounded-xl border border-border/70 bg-card p-4 sm:p-6 hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
										<div className="flex items-start justify-between">
											<span className="archive-index text-muted-foreground">{formatArchiveIndex(i + 1)}</span>
											<ArrowUpRight className="h-4 w-4 text-muted-foreground transition-colors group-hover:text-primary" />
										</div>
										<div>
											<span className="block font-mono text-3xl sm:text-5xl font-bold tabular-nums tracking-tight text-foreground group-hover:text-primary transition-colors">
												{yr.year}
											</span>
											<span className="archive-meta mt-1 block">
												{count !== undefined ? `${String(count).padStart(2, '0')} kegiatan` : 'Lihat kegiatan'}
											</span>
										</div>
									</Link>
								</ArchiveGridItem>
							);
						})}
					</div>
				)}

				<div className={isNew ? 'hidden' : 'mt-10 flex items-center gap-4'}>
					<span className="h-px flex-1 bg-gradient-to-r from-transparent to-border" />
					<Link href="/events/all">
						<Button variant="outline" className="border-primary/40 text-primary hover:bg-primary/10">
							Lihat Semua Event
						</Button>
					</Link>
					<span className="h-px flex-1 bg-gradient-to-l from-transparent to-border" />
				</div>
			</main>
			<Footer />
			<AIChat pageContext={{ path: '/events', permissions: [] }} />
		</div>
	);
}
