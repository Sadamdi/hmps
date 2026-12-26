import AIChat from '@/components/public/ai-chat-lazy';
import { useAuth } from '@/lib/auth';
import { useTenant } from '@/lib/tenant-context';
import { ContentSkeleton } from '@/components/ui/content-skeleton';
import { createContext, lazy, Suspense, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'wouter';
import Header from './header';
import Sidebar from './sidebar';
import { useUiConfig } from '@/revamp/use-ui-config';

const DashShell = lazy(() => import('@/revamp/dash-shell'));

/** Path penuh untuk chat AI: di komunitas gabungkan basePath + path relatif nested router. */
function useResolvedDashboardPath(locationPath: string): string {
	const { isTenant, basePath } = useTenant();
	return useMemo(() => {
		if (!isTenant || !basePath) return locationPath;
		const loc = locationPath.startsWith('/')
			? locationPath
			: `/${locationPath}`;
		if (loc === basePath || loc.startsWith(`${basePath}/`)) return loc;
		return `${basePath}${loc}`;
	}, [isTenant, basePath, locationPath]);
}

interface DashboardLayoutProps {
	title: string;
	children: React.ReactNode;
	/** Gabung ke pageContext.pageData (mis. settingsTab untuk Settings). */
	pageContextExtra?: { pageData?: Record<string, unknown> };
	/** Halaman tanpa judul sendiri: tampilkan `title` di atas isi (tampilan baru). */
	heading?: boolean;
}

type PageMeta = Omit<DashboardLayoutProps, 'children' | 'heading'>;

/** Ada bila halaman sudah berada di dalam rangka dashboard yang menetap. */
const ShellContext = createContext<((meta: PageMeta) => void) | null>(null);

/**
 * Dipakai tiap halaman dashboard. Di dalam DashboardShell ia hanya melaporkan judul & konteks halaman,
 * sehingga sidebar dan header tidak dipasang ulang saat pindah menu.
 */
export default function DashboardLayout({ title, children, pageContextExtra, heading }: DashboardLayoutProps) {
	const { isNew } = useUiConfig();
	const report = useContext(ShellContext);
	const latest = useRef(pageContextExtra);
	latest.current = pageContextExtra;
	const extraKey = JSON.stringify(pageContextExtra ?? null);

	useLayoutEffect(() => {
		report?.({ title, pageContextExtra: latest.current });
	}, [report, title, extraKey]);

	if (report) {
		return (
			<>
				{heading && isNew ? <h1 className="mb-5">{title}</h1> : null}
				{children}
			</>
		);
	}
	return (
		<DashboardShell>
			<DashboardLayout title={title} pageContextExtra={pageContextExtra} heading={heading}>
				{children}
			</DashboardLayout>
		</DashboardShell>
	);
}

/** Kerangka konten selama berkas halaman diunduh; judul lama tidak dibiarkan menempel di header. */
function PageLoading() {
	const report = useContext(ShellContext);
	useLayoutEffect(() => {
		report?.({ title: 'Memuat…' });
	}, [report]);
	// Penanda ini membuat animasi ganti halaman menunggu isinya siap
	return <div data-route-loading><ContentSkeleton variant="list" count={5} /></div>;
}

/** Rangka dashboard (sidebar, header, AI chat). Hanya area konten yang berganti, memuat, dan beranimasi. */
export function DashboardShell({ children }: { children: React.ReactNode }) {
	const { isNew } = useUiConfig();
	const [{ title, pageContextExtra }, setMeta] = useState<PageMeta>({ title: 'Dashboard' });
	const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
	const [sidebarExpanded, setSidebarExpanded] = useState(true);
	const { permissions } = useAuth();
	const [locationPath] = useLocation();
	const { isTenant, slug, basePath } = useTenant();
	const fullPath = useResolvedDashboardPath(locationPath);

	useEffect(() => {
		setMobileMenuOpen(false);
	}, [locationPath]);

	const main = (
		<main
			id="dashboard-main"
			tabIndex={-1}
			className="dash-content relative min-w-0 flex-1 px-3 py-4 transition-colors duration-150 ease-out focus:outline-none sm:px-5 sm:py-6 lg:px-8 lg:py-8">
			<div className="mx-auto min-w-0 max-w-[1600px] [&_h1]:tracking-tight [&_form]:min-w-0 [&_[role=dialog]]:min-w-0 [&_.overflow-x-auto]:rounded-lg [&_.overflow-x-auto]:border [&_.overflow-x-auto]:border-border/60">
				<ShellContext.Provider value={setMeta}>
					<Suspense fallback={<PageLoading />}>{children}</Suspense>
				</ShellContext.Provider>
			</div>
		</main>
	);
	/* AI Chat untuk semua halaman dashboard, dengan context path + permissions */
	const chat = (
		<AIChat
			pageContext={{
				path: fullPath,
				permissions,
				isTenant,
				tenantSlug: isTenant ? slug : undefined,
				basePath: isTenant ? basePath : undefined,
				...(pageContextExtra?.pageData
					? { pageData: pageContextExtra.pageData }
					: {}),
			}}
		/>
	);

	if (isNew) {
		return (
			<Suspense fallback={null}>
				<DashShell expanded={sidebarExpanded} onExpandedChange={setSidebarExpanded} header={(tools) => <Header title={title} tools={tools} />}>
					{main}
					{chat}
				</DashShell>
			</Suspense>
		);
	}

	return (
		<div
			className="min-h-dvh overflow-x-hidden text-foreground transition-colors duration-150 ease-out"
			style={{ background: 'var(--gradient-dashboard)' }}>
			<Sidebar
				mobileOpen={mobileMenuOpen}
				onMobileToggle={() => setMobileMenuOpen(!mobileMenuOpen)}
				expanded={sidebarExpanded}
				onExpandedChange={setSidebarExpanded}
			/>
			<div
				className={`flex flex-col ml-0 transition-all duration-300 ease-out ${
					sidebarExpanded ? 'lg:ml-64' : 'lg:ml-20'
				}`}>
				<Header
					title={title}
					onMobileMenuToggle={() => setMobileMenuOpen(!mobileMenuOpen)}
				/>
				{main}
				{chat}
			</div>
		</div>
	);
}
