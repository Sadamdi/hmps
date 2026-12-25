import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { useDashboardNav } from '@/hooks/use-dashboard-nav';
import { usePermissionRefresh } from '@/hooks/use-permission-refresh';
import { useAuth } from '@/lib/auth';
import { useQuery } from '@tanstack/react-query';
import { Bug, ChevronLeft, ChevronRight, LogOut } from 'lucide-react';
import { useState, lazy, Suspense } from 'react';
import { Link } from 'wouter';

const BugReportDialog = lazy(() => import('./bug-report-dialog'));

interface SidebarProps {
	mobileOpen?: boolean;
	onMobileToggle?: () => void;
	expanded?: boolean;
	onExpandedChange?: (expanded: boolean) => void;
}

export default function Sidebar({
	mobileOpen = false,
	onMobileToggle,
	expanded = true,
	onExpandedChange,
}: SidebarProps) {
	const { user, logout } = useAuth();
	const [internalExpanded, setInternalExpanded] = useState(true);
	const [bugDialogOpen, setBugDialogOpen] = useState(false);

	// Auto-refresh permissions every 30 seconds to catch role changes
	usePermissionRefresh();

	// Use external expanded state if provided, otherwise use internal state
	const isExpanded = onExpandedChange ? expanded : internalExpanded;
	const setExpanded = onExpandedChange ? onExpandedChange : setInternalExpanded;

	// Fetch settings for sidebar brand
	const { data: settings } = useQuery({
		queryKey: ['/api/settings'],
		staleTime: 0, // Always fetch fresh data
		refetchOnWindowFocus: true,
		refetchOnMount: true,
	});

	const navItems = useDashboardNav();

	return (
		<>
			{/* Mobile Overlay */}
			{mobileOpen && (
				<button
					type="button"
					aria-label="Tutup menu navigasi"
					className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px] lg:hidden"
					onClick={onMobileToggle}
				/>
			)}

			{/* Sidebar: lebar/transform pakai 300ms; warna tema pakai 150ms (bukan transition-all — supaya selaras dengan header/konten) */}
			<aside
				aria-label="Navigasi dashboard"
				className={`dash-sidebar fixed z-50 h-screen overflow-hidden transition-[width,transform] duration-300 ease-out ${
					isExpanded ? 'w-64' : 'w-20'
				} ${
					mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
				}`}>
				<div className="flex h-full flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground shadow-sm transition-colors duration-150 ease-out">
					{/* Header */}
					<div className="flex min-h-16 flex-shrink-0 items-center justify-between border-b border-sidebar-border px-4 py-3">
				<div className="flex min-w-0 items-center space-x-2">
						<Link
							href="/"
							className="font-bold text-xl bg-gradient-to-r from-blue-700 via-sky-600 to-blue-800 dark:from-blue-300 dark:via-cyan-200 dark:to-blue-100 bg-clip-text text-transparent hover:opacity-80 transition-opacity">
							{isExpanded
								? ((settings as any)?.navbarBrand || 'HMTI')
								: ((settings as any)?.navbarBrand || 'HMTI').charAt(0)}
						</Link>
					</div>
						<Button
							variant="ghost"
							size="icon"
							onClick={() => setExpanded(!isExpanded)}
							className="h-8 w-8">
							{isExpanded ? (
								<ChevronLeft className="h-5 w-5" />
							) : (
								<ChevronRight className="h-5 w-5" />
							)}
						</Button>
					</div>

					{/* Navigation - takes up remaining space */}
					<nav aria-label="Menu utama" className="flex-1 space-y-1 overflow-y-auto overscroll-contain p-3">
						{navItems.map((item) => (
							<Link
								key={item.href}
								href={item.href}
								className={`flex items-center transition-colors duration-150 ease-out ${
									isExpanded ? 'px-4' : 'justify-center px-2'
								} rounded-md py-3 text-sm font-medium ${
									item.active
										? 'bg-primary text-primary-foreground'
										: 'text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground'
								}`}>
								<item.icon className="h-5 w-5" />
								{isExpanded && <span className="ml-3">{item.label}</span>}
							</Link>
						))}
						<div className="mt-4 pt-4 border-t border-sidebar-border">
							<Button
								variant="destructive"
								className={`w-full ${isExpanded ? 'justify-start' : 'justify-center px-2'} gap-2 font-semibold`}
								onClick={() => setBugDialogOpen(true)}
							>
								<Bug className="h-5 w-5 shrink-0" />
								{isExpanded && <span>Report Bug</span>}
							</Button>
						</div>
					</nav>

				{/* User Profile - always at bottom */}
					<div className="flex-shrink-0 border-t border-sidebar-border p-4">
						<div
							className={`flex ${
								isExpanded ? 'items-center' : 'flex-col items-center'
							} space-x-3`}>
							<Avatar>
								<AvatarFallback className="bg-primary text-white">
									{user?.name?.charAt(0) || user?.username?.charAt(0) || 'U'}
								</AvatarFallback>
							</Avatar>
							{isExpanded && (
								<div className="min-w-0 flex-1">
									<p className="text-sm font-medium text-sidebar-foreground truncate">
										{user?.name || user?.username}
									</p>
									<p className="text-xs text-sidebar-foreground/70 capitalize">
										{user?.role}
									</p>
								</div>
							)}
						</div>

						<Button
							variant="ghost"
							className={`mt-4 text-sidebar-foreground/85 hover:text-sidebar-foreground ${
								isExpanded
									? 'w-full justify-start'
									: 'w-full justify-center px-0'
							}`}
							onClick={logout}>
							<LogOut className="h-5 w-5" />
							{isExpanded && <span className="ml-2">Logout</span>}
						</Button>
					</div>
				</div>
			</aside>

			{bugDialogOpen && (
				<Suspense fallback={null}>
					<BugReportDialog open={bugDialogOpen} onOpenChange={setBugDialogOpen} />
				</Suspense>
			)}
		</>
	);
}
