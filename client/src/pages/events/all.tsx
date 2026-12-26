import { softNavigate } from '@/lib/page-transitions';
import { Button } from '@/components/ui/button';
import { Pagination } from '@/components/ui/pagination';
import AIChat from '@/components/public/ai-chat-lazy';
import Footer from '@/components/public/footer';
import Navbar from '@/components/public/navbar';
import { ArchiveHeader } from '@/components/public/archive/archive-header';
import { ArchiveFilterBar } from '@/components/public/archive/archive-filter-bar';
import {
	EventTimeline,
	EventTimelineSkeleton,
	groupTimeline,
	useEventArchiveFilters,
	type TimelineEventItem,
} from '@/components/public/events/event-timeline';
import { usePagination } from '@/hooks/use-pagination';
import { useQuery } from '@tanstack/react-query';
import { CalendarRange } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTenant } from '@/lib/tenant-context';
import { ChipRow, LoadMore } from '@/revamp/archive';
import { EventRows } from '@/revamp/events';
import { useUiConfig } from '@/revamp/use-ui-config';

interface EventItem extends TimelineEventItem {
	published: boolean;
	yearId: { year: number } | null;
	attachments?: { name: string; url: string }[];
}

function eventYear(ev: EventItem) {
	return ev.yearId?.year ?? new Date(ev.startDate).getFullYear();
}

export default function EventsAllPage() {
	const { isNew } = useUiConfig();
	const [year, setYear] = useState<number | null>(null);
	const { data, isLoading, error, refetch } = useQuery<EventItem[]>({
		queryKey: ['/api/events/published'],
		queryFn: async () => {
			const res = await fetch('/api/events/published');
			if (!res.ok) throw new Error('Failed to fetch');
			return res.json();
		},
	});

	// Urutan tampil: tahun terbaru dulu, bulan naik dalam tahun (sama seperti sebelumnya).
	const events = useMemo(() => {
		const list = data ?? [];
		return groupTimeline(list, eventYear).flatMap((g) => g.months.flatMap((m) => m.events as EventItem[]));
	}, [data]);

	// Tampilan baru: benar-benar dari yang terbaru, juga di dalam satu tahun.
	const ordered = useMemo(
		() => (isNew ? [...events].sort((a, b) => eventYear(b) - eventYear(a) || +new Date(b.startDate) - +new Date(a.startDate)) : events),
		[events, isNew],
	);
	const filters = useEventArchiveFilters(ordered);

	const listed = useMemo(
		() => (year ? filters.filtered.filter((e) => eventYear(e) === year) : filters.filtered),
		[filters.filtered, year],
	);
	const years = useMemo(() => Array.from(new Set(events.map(eventYear))).sort((a, b) => b - a), [events]);

	const { currentPage, totalPages, paginatedData, setCurrentPage, itemsPerPage } = usePagination({
		data: listed,
		itemsPerPageDesktop: 12,
		itemsPerPageMobile: 6,
	});

	useEffect(() => {
		setCurrentPage(1);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [filters.searchTerm, filters.status, filters.sortKey, filters.dateFrom, filters.dateTo, year]);

	const listRef = useRef<HTMLDivElement>(null);
	const firstRender = useRef(true);
	useEffect(() => {
		if (firstRender.current) {
			firstRender.current = false;
			return;
		}
		if (isNew) return;
		listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
	}, [currentPage]);

	const visible = (isNew ? listed.slice(0, currentPage * itemsPerPage) : paginatedData) as EventItem[];
	const groups = useMemo(() => groupTimeline(visible, eventYear), [visible]);

	const stats = useMemo(() => {
		if (isLoading || error) return undefined;
		const years = new Set(events.map(eventYear));
		return [
			{ label: 'Kegiatan', value: events.length },
			{ label: 'Tahun', value: years.size },
		];
	}, [isLoading, error, events]);

	const { basePath } = useTenant();
	const bp = basePath || '';
	const scrollToSection = (id: string) => {
		softNavigate(bp ? `${bp}/#${id}` : `/#${id}`);
	};

	return (
		<div className="min-h-screen flex flex-col bg-background">
			<Navbar activeSection="" scrollToSection={scrollToSection} />
			<ArchiveHeader
				breadcrumb={[
					{ label: 'Beranda', href: '/' },
					{ label: 'Event', href: '/events' },
					{ label: 'Semua' },
				]}
				eyebrow="Linimasa"
				icon={<CalendarRange />}
				title="Semua Event"
				description="Seluruh kegiatan dan acara yang telah dipublikasikan, dari yang terbaru."
				stats={stats}
				compact={{ scene: 'events', title: 'Semua Event', line: stats ? `${events.length} kegiatan dalam ${years.length} tahun` : undefined }}
			/>
			<main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-12 sm:pb-16">
				<ArchiveFilterBar
					searchValue={filters.searchTerm}
					onSearchChange={filters.setSearchTerm}
					searchPlaceholder="Cari event berdasarkan judul atau deskripsi..."
					groups={filters.groups}
					sort={filters.sort}
					dateRange={filters.dateRange}
					activeChips={filters.activeChips}
					onClearAll={filters.clearFilters}
					resultText={
						isLoading || error ? undefined : (
							<>
								{filters.filtered.length} dari {events.length} kegiatan
							</>
						)
					}>
					{isNew && years.length > 1 ? (
						<ChipRow
							label="Tahun"
							chips={[null, ...years].map((y) => ({
								key: String(y ?? 'semua'),
								label: y ?? 'Semua',
								active: year === y,
								onClick: () => setYear(y),
							}))}
						/>
					) : null}
				</ArchiveFilterBar>

				<div ref={listRef} className="pt-6 sm:pt-8 scroll-mt-32">
					{isLoading ? (
						<EventTimelineSkeleton />
					) : error ? (
						<div className="text-center py-12 bg-card border border-border/70 rounded-xl">
							<p className="text-muted-foreground mb-4">Gagal memuat data event. Silakan coba lagi nanti.</p>
							<Button variant="outline" size="sm" onClick={() => refetch()}>
								Coba Lagi
							</Button>
						</div>
					) : listed.length === 0 ? (
						<div className="text-center py-12 bg-card border border-border/70 rounded-xl">
							<p className="text-muted-foreground text-lg mb-2">
								{events.length === 0 ? 'Belum ada event yang dipublikasikan.' : 'Tidak ada event ditemukan'}
							</p>
							{events.length > 0 && (
								<Button variant="outline" size="sm" onClick={() => {
										filters.clearFilters();
										setYear(null);
									}}>
									Reset pencarian
								</Button>
							)}
						</div>
					) : (
						isNew ? <EventRows groups={groups} /> : <EventTimeline groups={groups} showYearHeadings />
					)}

					{isNew ? (
						<LoadMore
							shown={visible.length}
							total={listed.length}
							noun="kegiatan"
							onMore={() => setCurrentPage(currentPage + 1)}
						/>
					) : (
						<Pagination
							currentPage={currentPage}
							totalPages={totalPages}
							onPageChange={setCurrentPage}
							className="mt-10"
						/>
					)}
				</div>
			</main>
			<Footer />
			<AIChat pageContext={{ path: '/events/all', permissions: [] }} />
		</div>
	);
}
