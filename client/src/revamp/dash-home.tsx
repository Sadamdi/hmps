import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/auth';
import { Building2, Calendar, ChevronRight, FileText, Image, Settings, ShoppingBag, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'wouter';
import { CampusPiece } from './campus';
import { TODO_META, todoSentence, useDashboardTodo } from './dash-todo';
import encoCheer from './mascot/still-cheer.webp';
import encoHello from './mascot/still.webp';
import { StatStrip } from './student-home';
import { useUiConfig } from './use-ui-config';

interface Activity {
	title: string;
	entityTitle?: string;
	timestamp: string;
	userName: string;
}

const QUICK: { label: string; href: string; icon: LucideIcon; anyOf: string[] }[] = [
	{ label: 'Berita Baru', href: '/dashboard/berita', icon: FileText, anyOf: ['berita.create'] },
	{ label: 'Unggah media', href: '/dashboard/library', icon: Image, anyOf: ['library.create'] },
	{ label: 'Events', href: '/dashboard/events', icon: Calendar, anyOf: ['events.create'] },
	{ label: 'Toko', href: '/dashboard/toko', icon: ShoppingBag, anyOf: ['toko.manage'] },
	{ label: 'Kelembagaan', href: '/dashboard/kelembagaan', icon: Building2, anyOf: ['kelembagaan.view', 'organization.view'] },
	{ label: 'Settings', href: '/dashboard/settings', icon: Settings, anyOf: ['settings.view'] },
];

function Panel({ title, action, children, className = '' }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
	return (
		<section className={`ui-card p-4 sm:p-5 ${className}`}>
			<div className="mb-2 flex min-h-9 items-center justify-between gap-3">
				<h2 className="text-lg font-bold">{title}</h2>
				{action}
			</div>
			{children}
		</section>
	);
}

/** Bagian atas dashboard: yang perlu dikerjakan lebih dulu, lalu angka, aktivitas, dan pintasan. */
export function DashHome({
	name,
	stats,
	activities,
	activitiesLoading,
	activityIcon,
	timeAgo,
	onAllActivities,
	hint,
}: {
	name: string;
	/** null = tidak punya izin melihat statistik. */
	stats: { label: string; value: number | null }[] | null;
	activities: Activity[] | null;
	activitiesLoading: boolean;
	activityIcon: (a: any) => ReactNode;
	timeAgo: (t: string) => string;
	onAllActivities: () => void;
	hint: ReactNode;
}) {
	const { hasSpecificPermission } = useAuth();
	const { config } = useUiConfig();
	const todo = useDashboardTodo();
	const items = todo.data ?? [];
	const quick = QUICK.filter((q) => q.anyOf.some((p) => hasSpecificPermission(p)));
	const line = todo.isLoading ? 'Memeriksa pekerjaan yang menunggu...' : items.length ? `${todoSentence(items)} menunggu Anda.` : todo.isError ? "Here's an overview of the system" : 'Tidak ada pekerjaan yang menunggu.';

	return (
		<div className="space-y-4 sm:space-y-5">
			<section className="ui-card ui-dash-hero">
				<div className="min-w-0 flex-1">
					<h1 className="break-words text-[26px] font-bold leading-tight sm:text-[32px]">Welcome back, {name}</h1>
					<p className="mt-1.5 text-[15px] leading-6 text-muted-foreground" aria-live="polite">
						{line}
					</p>
					{items.length ? (
						<div className="mt-4 flex flex-wrap gap-2">
							{items.slice(0, 2).map((item, i) => (
								<Button key={item.key} asChild variant={i ? 'outline' : 'default'} className="ui-press h-11 rounded-[10px] px-4">
									<Link href={TODO_META[item.key].href}>{TODO_META[item.key].action}</Link>
								</Button>
							))}
						</div>
					) : null}
				</div>
				<div aria-hidden className="ui-dash-scene">
					{config.decor.campusHeadings ? <CampusPiece name="rektorat" /> : null}
					{config.mascot.enabled ? <img src={items.length ? encoHello : encoCheer} alt="" width={items.length ? 265 : 300} height={items.length ? 420 : 448} draggable={false} className="ui-dash-enco" /> : null}
				</div>
			</section>

			{hint}

			{stats ? <StatStrip items={stats} /> : null}

			<div className="grid gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] lg:items-start">
				<div className="grid min-w-0 gap-4 sm:gap-5">
					{items.length ? (
						<Panel title="Perlu tindakan">
							<ul className="ui-dash-list">
								{items.map((item) => {
									const meta = TODO_META[item.key];
									return (
										<li key={item.key}>
											<Link href={meta.href} className="ui-link-row">
												<span aria-hidden className="ui-link-icon is-warm">
													<meta.icon className="h-[18px] w-[18px]" />
												</span>
												<span className="min-w-0 flex-1 text-[15px] font-semibold">
													{item.count.toLocaleString('id-ID')} {meta.text}
												</span>
												<ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground" />
											</Link>
										</li>
									);
								})}
							</ul>
						</Panel>
					) : null}
					{activities ? (
						<Panel
							title="Recent Activities"
							action={
								activities.length ? (
									<Button type="button" variant="outline" className="ui-press h-10 rounded-[10px]" onClick={onAllActivities}>
										Lihat Selengkapnya
									</Button>
								) : null
							}>
							{activities.length ? (
								<ul className="ui-dash-list">
									{activities.map((a, i) => (
										<li key={i} className="ui-link-row">
											<span aria-hidden className="ui-link-icon">
												{activityIcon(a)}
											</span>
											<span className="min-w-0 flex-1">
												<span className="block truncate text-[15px] font-semibold">{a.title}</span>
												<span className="block truncate text-[13px] text-muted-foreground">
													{a.entityTitle ? `${a.entityTitle}, ` : ''}
													{timeAgo(a.timestamp)} oleh {a.userName}
												</span>
											</span>
										</li>
									))}
								</ul>
							) : (
								<p className="py-6 text-center text-[15px] text-muted-foreground">{activitiesLoading ? 'Memuat aktivitas...' : 'Belum ada aktivitas'}</p>
							)}
						</Panel>
					) : null}
				</div>
				{quick.length ? (
					<Panel title="Quick Actions">
						<div className="ui-dash-quick">
							{quick.map((q) => (
								<Link key={q.href} href={q.href} className="ui-press">
									<q.icon aria-hidden className="h-5 w-5 text-primary" />
									{q.label}
								</Link>
							))}
						</div>
					</Panel>
				) : null}
			</div>
		</div>
	);
}
