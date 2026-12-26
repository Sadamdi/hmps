import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { useDashboardNav, type DashboardNavGroup, type DashboardNavItem } from '@/hooks/use-dashboard-nav';
import { usePermissionRefresh } from '@/hooks/use-permission-refresh';
import { useAuth } from '@/lib/auth';
import { thumb } from '@/lib/thumb';
import { cn } from '@/lib/utils';
import { smartSearchScore } from '@shared/smart-search';
import { useQuery } from '@tanstack/react-query';
import { Bug, ChevronsLeft, ChevronsRight, ExternalLink, LogOut, Menu, Search, Settings } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'wouter';
import { TODO_META, useDashboardTodo } from './dash-todo';

const BugReportDialog = lazy(() => import('@/components/dashboard/bug-report-dialog'));

const GROUPS: [DashboardNavGroup, string][] = [
	['utama', ''],
	['konten', 'Konten'],
	['organisasi', 'Organisasi'],
	['layanan', 'Layanan'],
	['sistem', 'Sistem'],
];
/** Urutan menu di bilah bawah HP; empat pertama yang boleh dibuka yang tampil. */
const BAR_ORDER = ['/dashboard', '/dashboard/berita', '/dashboard/toko', '/dashboard/feedback', '/dashboard/events', '/dashboard/karya', '/dashboard/library', '/dashboard/profil', '/dashboard/kelembagaan', '/dashboard/settings'];
const SHORT_LABEL: Record<string, string> = { '/dashboard/karya': 'Karya', '/dashboard/kelembagaan': 'Lembaga' };

function useTodoByMenu() {
	const { data } = useDashboardTodo();
	return useMemo(() => {
		const out: Record<string, number> = {};
		for (const item of data ?? []) out[TODO_META[item.key].menu] = (out[TODO_META[item.key].menu] ?? 0) + item.count;
		return out;
	}, [data]);
}

const Count = ({ n }: { n?: number }) =>
	n ? (
		<span className="ui-dash-count">
			{n > 99 ? '99+' : n}
			<span className="sr-only"> menunggu</span>
		</span>
	) : null;

function Brand({ compact }: { compact?: boolean }) {
	const { data } = useQuery<{ navbarBrand?: string; logoUrl?: string }>({ queryKey: ['/api/settings'], staleTime: 5 * 60 * 1000 });
	const name = data?.navbarBrand || 'Dashboard';
	return (
		<Link href="/" className="ui-dash-brand" aria-label={`${name}, buka situs`}>
			{data?.logoUrl ? <img src={thumb(data.logoUrl, 320)} alt="" width={30} height={30} /> : null}
			{compact && data?.logoUrl ? null : <span className="truncate">{compact ? name.charAt(0) : name}</span>}
		</Link>
	);
}

function NavList({ items, counts, compact }: { items: DashboardNavItem[]; counts: Record<string, number>; compact?: boolean }) {
	return (
		<nav aria-label="Menu dashboard" className="ui-dash-nav">
			{GROUPS.map(([group, title]) => {
				const list = items.filter((i) => i.group === group);
				if (!list.length) return null;
				return (
					<div key={group} role="group" aria-label={title || 'Utama'}>
						{title && !compact ? <p aria-hidden>{title}</p> : null}
						{list.map((item) => (
							<Link key={item.href} href={item.href} aria-current={item.active ? 'page' : undefined} title={compact ? item.label : undefined} aria-label={compact ? item.label : undefined}>
								<item.icon aria-hidden className="h-[18px] w-[18px] shrink-0" />
								{compact ? null : <span className="min-w-0 flex-1 truncate">{item.label}</span>}
								<Count n={counts[item.href]} />
							</Link>
						))}
					</div>
				);
			})}
		</nav>
	);
}

/** Pencarian cepat menu dashboard yang boleh dibuka pengguna ini. */
function MenuFinder({ open, onOpenChange, items }: { open: boolean; onOpenChange: (v: boolean) => void; items: DashboardNavItem[] }) {
	const [, navigate] = useLocation();
	const [text, setText] = useState('');
	const [active, setActive] = useState(0);
	const hits = useMemo(() => {
		if (!text.trim()) return items;
		return items
			.map((item) => ({ item, score: smartSearchScore(text, item.label, `${item.group} ${item.href.split('/').pop()}`) }))
			.filter((h) => h.score > 0)
			.sort((a, b) => b.score - a.score)
			.map((h) => h.item);
	}, [items, text]);
	useEffect(() => setActive(0), [text]);
	useEffect(() => {
		if (open) setText('');
	}, [open]);
	const go = (item?: DashboardNavItem) => {
		if (!item) return;
		onOpenChange(false);
		navigate(item.href);
	};
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent hideCloseButton className="ui-search-dialog">
				<DialogTitle className="sr-only">Cari menu</DialogTitle>
				<DialogDescription className="sr-only">Ketik nama menu dashboard, lalu tekan Enter.</DialogDescription>
				<div className="relative">
					<Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
					<input
						autoFocus
						type="search"
						value={text}
						role="combobox"
						aria-expanded
						aria-controls="dash-menu-hits"
						aria-activedescendant={hits[active] ? `dash-hit-${active}` : undefined}
						aria-label="Cari menu"
						placeholder="Cari menu..."
						onChange={(e) => setText(e.target.value)}
						onKeyDown={(e) => {
							if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
								e.preventDefault();
								setActive((n) => Math.min(hits.length - 1, Math.max(0, n + (e.key === 'ArrowDown' ? 1 : -1))));
							} else if (e.key === 'Enter') {
								e.preventDefault();
								go(hits[active]);
							}
						}}
						className="h-12 w-full rounded-[10px] border border-input bg-background pl-11 pr-3 text-base text-foreground placeholder:text-muted-foreground"
					/>
				</div>
				<ul id="dash-menu-hits" role="listbox" aria-label="Menu" className="ui-dash-hits">
					{hits.map((item, i) => (
						<li key={item.href} id={`dash-hit-${i}`} role="option" aria-selected={i === active} onPointerMove={() => setActive(i)} onClick={() => go(item)}>
							<item.icon aria-hidden className="h-[18px] w-[18px]" />
							{item.label}
						</li>
					))}
				</ul>
				{hits.length ? null : <p className="pb-3 text-center text-[15px] text-muted-foreground">Menu tidak ditemukan.</p>}
			</DialogContent>
		</Dialog>
	);
}

/** Menu akun di kanan atas. */
function DashAccount() {
	const { user, logout } = useAuth();
	const [, navigate] = useLocation();
	const name = user?.name || user?.username || '';
	return (
		<DropdownMenu>
			<DropdownMenuTrigger aria-label={`Akun ${name}`} className="ui-dash-avatar">
				{name.charAt(0).toUpperCase() || 'U'}
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-60">
				<DropdownMenuLabel>
					<span className="block truncate text-[15px]">{name}</span>
					<span className="block truncate text-[13px] font-normal capitalize text-muted-foreground">{user?.role?.replace(/_/g, ' ')}</span>
				</DropdownMenuLabel>
				<DropdownMenuSeparator />
				<DropdownMenuItem className="min-h-11 gap-2.5" onSelect={() => navigate('/dashboard/settings')}>
					<Settings className="h-4 w-4" /> Settings
				</DropdownMenuItem>
				<DropdownMenuItem className="min-h-11 gap-2.5" onSelect={() => navigate('/')}>
					<ExternalLink className="h-4 w-4" /> Buka situs
				</DropdownMenuItem>
				<DropdownMenuItem className="min-h-11 gap-2.5" onSelect={() => void logout()}>
					<LogOut className="h-4 w-4" /> Logout
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

export type DashTools = Record<'finder' | 'bug' | 'account', ReactNode>;

/** Rangka dashboard versi baru: menu berkelompok di samping, bilah bawah di HP. */
export default function DashShell({ expanded, onExpandedChange, header, children }: { expanded: boolean; onExpandedChange: (v: boolean) => void; header: (tools: DashTools) => ReactNode; children: ReactNode }) {
	usePermissionRefresh();
	const items = useDashboardNav();
	const counts = useTodoByMenu();
	const { logout } = useAuth();
	const [location] = useLocation();
	const [menuOpen, setMenuOpen] = useState(false);
	const [finderOpen, setFinderOpen] = useState(false);
	const [bugOpen, setBugOpen] = useState(false);

	useEffect(() => setMenuOpen(false), [location]);
	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
				e.preventDefault();
				setFinderOpen(true);
			}
		};
		window.addEventListener('keydown', onKey);
		return () => window.removeEventListener('keydown', onKey);
	}, []);

	const bar = BAR_ORDER.map((href) => items.find((i) => i.href === href))
		.filter((i): i is DashboardNavItem => !!i)
		.slice(0, 4);
	const barCovers = bar.some((i) => i.active);
	const hiddenCount = items.filter((i) => !bar.includes(i)).reduce((n, i) => n + (counts[i.href] ?? 0), 0);

	return (
		<div className={cn('ui-dash', !expanded && 'is-compact')}>
			<aside className="dash-sidebar ui-dash-side">
				<Brand compact={!expanded} />
				<NavList items={items} counts={counts} compact={!expanded} />
				<button type="button" className="ui-dash-fold" onClick={() => onExpandedChange(!expanded)} aria-label={expanded ? 'Kecilkan menu' : 'Lebarkan menu'}>
					{expanded ? <ChevronsLeft aria-hidden className="h-[18px] w-[18px]" /> : <ChevronsRight aria-hidden className="h-[18px] w-[18px]" />}
					{expanded ? 'Kecilkan menu' : null}
				</button>
			</aside>

			<div className="ui-dash-body">
				{header({
					account: <DashAccount />,
					finder: (
						<button type="button" className="ui-dash-find" onClick={() => setFinderOpen(true)}>
							<Search aria-hidden className="h-[18px] w-[18px]" />
							<span className="flex-1 text-left">Cari menu</span>
							<kbd aria-hidden>Ctrl K</kbd>
						</button>
					),
					bug: (
						<button type="button" className="ui-dash-bug" onClick={() => setBugOpen(true)}>
							<Bug aria-hidden className="h-[18px] w-[18px]" /> Report Bug
						</button>
					),
				})}
				{children}
			</div>

			<nav aria-label="Menu cepat" className="ui-dash-bar" data-enco-floor>
				{bar.map((item) => (
					<Link key={item.href} href={item.href} aria-current={item.active ? 'page' : undefined}>
						<item.icon aria-hidden className="h-5 w-5" />
						<span>{SHORT_LABEL[item.href] ?? item.label}</span>
						<Count n={counts[item.href]} />
					</Link>
				))}
				<button type="button" onClick={() => setMenuOpen(true)} aria-haspopup="dialog" data-current={!barCovers || undefined}>
					<Menu aria-hidden className="h-5 w-5" />
					<span>Menu</span>
					<Count n={hiddenCount} />
				</button>
			</nav>

			<Sheet open={menuOpen} onOpenChange={setMenuOpen}>
				<SheetContent side="left" className="ui-dash-sheet">
					<SheetTitle className="sr-only">Menu dashboard</SheetTitle>
					<SheetDescription className="sr-only">Semua menu yang bisa Anda buka.</SheetDescription>
					<Brand />
					<NavList items={items} counts={counts} />
					<div className="grid gap-2 border-t border-border pt-4">
						<button
							type="button"
							className="ui-dash-bug"
							onClick={() => {
								setMenuOpen(false);
								setBugOpen(true);
							}}>
							<Bug aria-hidden className="h-[18px] w-[18px]" /> Report Bug
						</button>
						<Link href="/" className="ui-dash-bug">
							<ExternalLink aria-hidden className="h-[18px] w-[18px]" /> Buka situs
						</Link>
						<button type="button" className="ui-dash-bug" onClick={() => void logout()}>
							<LogOut aria-hidden className="h-[18px] w-[18px]" /> Logout
						</button>
					</div>
				</SheetContent>
			</Sheet>

			{finderOpen ? <MenuFinder open onOpenChange={setFinderOpen} items={items} /> : null}
			{bugOpen ? (
				<Suspense fallback={null}>
					<BugReportDialog open onOpenChange={setBugOpen} />
				</Suspense>
			) : null}
		</div>
	);
}
