import { NotFoundScene } from '@/revamp/trouble';
import { UiMode } from '@/revamp/ui-mode';
import { useUiConfig } from '@/revamp/use-ui-config';
import ForgotPassword from '@/components/auth/forgot-password';
import LoginForm from '@/components/auth/login-form';
import ProtectedRoute from '@/components/auth/protected-route';
import { useMainAuth } from '@/lib/auth';
import { TenantAuthProvider } from '@/lib/tenant-auth';
import { TenantProvider } from '@/lib/tenant-context';
import { ErrorPage } from '@/components/ui/error-page';
import { PageBreadcrumb } from '@/components/public/page-breadcrumb';
import NotFound from '@/pages/not-found';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { lazy, Suspense, useCallback, useEffect } from 'react';
import { MaintenanceGate } from '@/components/maintenance-gate';
import { DashboardShell } from '@/components/dashboard/dashboard-layout';
import Navbar from '@/components/public/navbar';
import { usePublicBrand } from '@/hooks/use-public-brand';
import { Link, Route, Router, Switch, useParams } from 'wouter';
import { useBrowserLocation } from 'wouter/use-browser-location';

const Home = lazy(() => import('@/pages/index'));
const AllBerita = lazy(() => import('@/pages/berita/index'));
const BeritaDetail = lazy(() => import('@/pages/berita/[id]'));
const ProfilPage = lazy(() => import('@/pages/profil'));
const KelembagaanPage = lazy(() => import('@/pages/kelembagaan'));
const Dashboard = lazy(() => import('@/pages/dashboard/index'));
const DashboardBerita = lazy(() => import('@/pages/dashboard/berita'));
const DashboardLibrary = lazy(() => import('@/pages/dashboard/library'));
const DashboardUsers = lazy(() => import('@/pages/dashboard/users'));
const DashboardRoles = lazy(() => import('@/pages/dashboard/roles'));
const DashboardSettings = lazy(() => import('@/pages/dashboard/settings'));
const DashboardProfil = lazy(() => import('@/pages/dashboard/profil'));
const DashboardKelembagaan = lazy(() => import('@/pages/dashboard/kelembagaan'));
const DashboardIlustrasi = lazy(() => import('@/pages/dashboard/ilustrasi'));
const DashboardEvents = lazy(() => import('@/pages/dashboard/events'));
const DashboardSampah = lazy(() => import('@/pages/dashboard/sampah'));
const DashboardFeedback = lazy(() => import('@/pages/dashboard/feedback'));
const EventsIndex = lazy(() => import('@/pages/events/index'));
const EventsAll = lazy(() => import('@/pages/events/all'));
const EventsYear = lazy(() => import('@/pages/events/[year]'));
const EventDetail = lazy(() => import('@/pages/events/[year]/[eventId]'));
const LibraryPage = lazy(() => import('@/pages/library/index'));
const YoutubeMediaPage = lazy(() => import('@/pages/media/youtube'));
const InstagramMediaPage = lazy(() => import('@/pages/media/instagram'));
const LegacyMediaRedirect = lazy(() =>
	import('@/pages/media/legacy-redirect').then((m) => ({ default: m.LegacyMediaRedirect })),
);
const LibraryDetailPage = lazy(() => import('@/pages/library/detail'));
const TokoIndexPage = lazy(() => import('@/pages/toko/index'));
const TokoProductPage = lazy(() => import('@/pages/toko/[slug]'));
const TokoCartPage = lazy(() => import('@/pages/toko/cart'));
const TokoOrderInvoicePage = lazy(() => import('@/pages/toko/order/[orderNo]'));
const TokoOrdersHistoryPage = lazy(() => import('@/pages/toko/orders/index'));
const TokoBuyerLoginPage = lazy(() => import('@/pages/toko/masuk'));
const TokoBuyerAccountPage = lazy(() => import('@/pages/toko/akun'));
const DashboardToko = lazy(() => import('@/pages/dashboard/toko'));
const NotificationStream = lazy(() => import('@/components/public/notification-stream'));

function RouteLoadingFallback() {
	return (
		<div className="min-h-[50vh] flex items-center justify-center">
			<div className="h-8 w-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
		</div>
	);
}

function TenantDocumentBrand() {
	const { siteName, logoUrl, documentTitle, siteDescription, absoluteUrl } = usePublicBrand();

	useEffect(() => {
		document.title = documentTitle();
		const faviconHref = logoUrl || '/favicon.ico';
		let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
		if (!link) {
			link = document.createElement('link');
			link.rel = 'icon';
			document.head.appendChild(link);
		}
		link.href = faviconHref;

		const metaDescription = document.querySelector('meta[name="description"]');
		if (metaDescription && siteDescription) {
			metaDescription.setAttribute('content', siteDescription.slice(0, 160));
		}
		const canonical = document.querySelector('link[rel="canonical"]');
		if (canonical) canonical.setAttribute('href', absoluteUrl('/'));
	}, [siteName, logoUrl, siteDescription, documentTitle, absoluteUrl]);

	return null;
}

function CrossTenantGuard({ slug, children }: { slug: string; children: ReactNode }) {
	const mainAuth = useMainAuth();
	const mainUser = mainAuth?.user;
	const mainTenantSlug = (mainUser as any)?.tenantSlug as string | undefined;

	useEffect(() => {
		if (!mainTenantSlug || mainTenantSlug === slug) return;
		const path = window.location.pathname;
		const tenantPrefix = `/${slug}`;
		const rest = path.startsWith(tenantPrefix) ? path.slice(tenantPrefix.length) : path;
		if (rest === '/login' || rest.startsWith('/dashboard')) {
			window.location.href = `/${mainTenantSlug}/dashboard`;
		}
	}, [mainTenantSlug, slug]);

	return <>{children}</>;
}

/** Semua halaman dashboard berbagi satu rangka: pindah menu hanya mengganti isi. */
function DashboardArea() {
	return (
		<ProtectedRoute>
			<DashboardShell>
				<Switch>
					<Route path="/dashboard" component={Dashboard} />
					<Route path="/dashboard/berita" component={DashboardBerita} />
					<Route path="/dashboard/library" component={DashboardLibrary} />
					<Route path="/dashboard/users" component={DashboardUsers} />
					<Route path="/dashboard/roles" component={DashboardRoles} />
					<Route path="/dashboard/settings" component={DashboardSettings} />
					<Route path="/dashboard/profil" component={DashboardProfil} />
					<Route path="/dashboard/kelembagaan" component={DashboardKelembagaan} />
					<Route path="/dashboard/ilustrasi" component={DashboardIlustrasi} />
					<Route path="/dashboard/events" component={DashboardEvents} />
					<Route path="/dashboard/sampah" component={DashboardSampah} />
					<Route path="/dashboard/feedback" component={DashboardFeedback} />
					<Route path="/dashboard/toko" component={DashboardToko} />
					<Route>
						<p className="py-16 text-center text-muted-foreground">Halaman dashboard ini tidak tersedia di komunitas ini.</p>
					</Route>
				</Switch>
			</DashboardShell>
		</ProtectedRoute>
	);
}

/**
 * Sebagian halaman (toko, profil) menyusun alamat lengkap `/slug/...`, sebagian lagi alamat relatif. Router komunitas selalu
 * menambah `/slug`, jadi alamat lengkap menjadi `/slug/slug/...`. Di sini kelebihannya dibuang.
 */
const onePrefix = (href: string) => href.replace(/^(\/[^/?#]+)\1(?=[/?#]|$)/, '$1');

const useTenantLocation: typeof useBrowserLocation = (opts) => {
	const [path, navigate] = useBrowserLocation(opts);
	const go = useCallback<typeof navigate>((to, o) => navigate(onePrefix(String(to)), o), [navigate]);
	return [path, go];
};

/** Alamat yang tidak dikenal di dalam komunitas yang ada. */
function UnknownPage() {
	const { isNew } = useUiConfig();
	if (isNew) return <NotFoundScene />;
	return (
		<div className="min-h-screen flex flex-col items-center justify-center gap-6 px-4">
			<PageBreadcrumb items={[{ label: 'Beranda', href: '/' }, { label: 'Halaman tidak ditemukan' }]} />
			<p className="text-muted-foreground text-center max-w-md">
				Rute ini tidak tersedia di komunitas ini. Slug komunitas valid — periksa URL atau kembali ke beranda komunitas.
			</p>
		</div>
	);
}

/** Saat halaman komunitas dimuat, navbar tetap tampil; hanya area konten yang berupa kerangka. */
function TenantPageFallback() {
	if (/\/(login|forgot-password|register|dashboard)(\/|$)/.test(window.location.pathname)) return <RouteLoadingFallback />;
	return (
		<div className="min-h-screen">
			<div className="route-progress" aria-hidden />
			<Navbar activeSection="" scrollToSection={() => {}} />
		</div>
	);
}

/**
 * Community Shell: wraps all community pages with tenant context.
 * Uses wouter's Router base prop for nested routing under /:slug.
 * Validates slug existence before rendering any tenant routes.
 */
export default function CommunityShell() {
	const params = useParams();
	const slug = (params as any)?.slug || '';
	const normalizeStorePath = (raw?: string): string => {
		const cleaned = String(raw || '/toko').trim();
		if (!cleaned) return '/toko';
		const withSlash = cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
		const compact = withSlash.replace(/\/{2,}/g, '/');
		if (compact === '/') return '/toko';
		return compact.endsWith('/') ? compact.slice(0, -1) : compact;
	};

	const { isLoading, isError, error, refetch } = useQuery({
		queryKey: ['community-exists', slug],
		queryFn: async () => {
			if (!slug) throw new Error('No slug');
			const ac = new AbortController();
			const timer = window.setTimeout(() => ac.abort(), 8000);
			try {
				const res = await fetch(`/api/c/${slug}/info`, { signal: ac.signal });
				if (res.ok) return true;
				const fallback = await fetch(`/api/c/${slug}/settings`, { signal: ac.signal });
				if (!fallback.ok) throw new Error(String(fallback.status));
				return true;
			} finally {
				window.clearTimeout(timer);
			}
		},
		enabled: !!slug,
		retry: false,
		staleTime: 5 * 60_000,
	});
	const { data: storeNavSettings, isLoading: storeSettingsLoading } = useQuery<{ navbarPath?: string }>({
		queryKey: ['community-store-settings', slug],
		queryFn: async () => {
			const ac = new AbortController();
			const timer = window.setTimeout(() => ac.abort(), 8000);
			try {
				const res = await fetch(`/api/c/${slug}/store/public/settings`, {
					credentials: 'include',
					signal: ac.signal,
				});
				if (!res.ok) return { navbarPath: '/toko' };
				return res.json();
			} catch {
				return { navbarPath: '/toko' };
			} finally {
				window.clearTimeout(timer);
			}
		},
		enabled: !!slug,
		staleTime: 60_000,
	});
	const storeBasePath = normalizeStorePath(storeNavSettings?.navbarPath);
	const restPath = (() => {
		const p = typeof window !== 'undefined' ? window.location.pathname : `/${slug}`;
		const prefix = `/${slug}`;
		if (!p.startsWith(prefix)) return '/';
		const rest = p.slice(prefix.length) || '/';
		return rest.startsWith('/') ? rest : `/${rest}`;
	})();
	const staticPrefixes = [
		'/',
		'/berita',
		'/profil',
		'/kelembagaan',
		'/events',
		'/library',
		'/toko',
		'/login',
		'/forgot-password',
		'/dashboard',
		'/register',
		'/prodi',
		'/communities',
		'/error',
	];
	const isLikelyDynamicStorePath =
		restPath !== '/' &&
		!staticPrefixes.some((prefix) => restPath === prefix || restPath.startsWith(`${prefix}/`));

	// Server menolak sementara atau koneksi putus: jangan sebut komunitasnya tidak ada
	if (isError && !/^4(0[04]|10)$/.test((error as Error).message))
		return (
			<ErrorPage
				error={{ code: 503, title: 'Belum bisa dimuat', message: 'Komunitas ini belum bisa dimuat. Tunggu sebentar, lalu coba lagi.', timestamp: new Date().toISOString() }}
				onRetry={() => void refetch()}
			/>
		);
	if (!slug || isError)
		return (
			<>
				<UiMode />
				<NotFound redirectTo={null} />
			</>
		);
	if (isLoading || (storeSettingsLoading && isLikelyDynamicStorePath)) return <RouteLoadingFallback />;

	return (
		<TenantProvider slug={slug}>
			<Router base={`/${slug}`} hook={useTenantLocation} hrefs={onePrefix}>
				<TenantAuthProvider slug={slug}>
					<UiMode />
					<TenantDocumentBrand />
					<CrossTenantGuard slug={slug}>
					<Suspense fallback={null}>
						<NotificationStream />
					</Suspense>
					<MaintenanceGate path={window.location.pathname}>
					<Suspense fallback={<TenantPageFallback />}>
						<Switch>
							<Route path="/" component={Home} />
							<Route path="/berita" component={AllBerita} />
							<Route path="/berita/:id/:slug" component={BeritaDetail} />
							<Route path="/berita/:slug" component={BeritaDetail} />
							<Route path="/profil" component={ProfilPage} />
							<Route path="/kelembagaan" component={KelembagaanPage} />
							<Route path="/events" component={EventsIndex} />
							<Route path="/events/all" component={EventsAll} />
							<Route path="/events/:year/:eventId" component={EventDetail} />
							<Route path="/events/:year" component={EventsYear} />
							<Route path="/library/:id" component={LibraryDetailPage} />
							<Route path="/library" component={LibraryPage} />
							<Route path="/youtube" component={YoutubeMediaPage} />
							<Route path="/instagram" component={InstagramMediaPage} />
							<Route path="/media/youtube">{() => <LegacyMediaRedirect to="/youtube" />}</Route>
							<Route path="/media/instagram">{() => <LegacyMediaRedirect to="/instagram" />}</Route>
							<Route path="/toko/cart" component={TokoCartPage} />
							<Route path="/toko/orders" component={TokoOrdersHistoryPage} />
							<Route path="/toko/order/:orderNo" component={TokoOrderInvoicePage} />
				<Route path="/toko/masuk" component={TokoBuyerLoginPage} />
				<Route path="/toko/daftar" component={TokoBuyerLoginPage} />
				<Route path="/toko/akun" component={TokoBuyerAccountPage} />
							<Route path="/toko/:slug" component={TokoProductPage} />
							<Route path="/toko" component={TokoIndexPage} />
							{storeBasePath !== '/toko' && (
								<>
									<Route path={`${storeBasePath}/cart`} component={TokoCartPage} />
									<Route path={`${storeBasePath}/orders`} component={TokoOrdersHistoryPage} />
									<Route path={`${storeBasePath}/order/:orderNo`} component={TokoOrderInvoicePage} />
						<Route path={`${storeBasePath}/masuk`} component={TokoBuyerLoginPage} />
						<Route path={`${storeBasePath}/daftar`} component={TokoBuyerLoginPage} />
						<Route path={`${storeBasePath}/akun`} component={TokoBuyerAccountPage} />
									<Route path={`${storeBasePath}/:slug`} component={TokoProductPage} />
									<Route path={storeBasePath} component={TokoIndexPage} />
								</>
							)}
							<Route path="/login" component={LoginForm} />
							<Route path="/forgot-password" component={ForgotPassword} />

							<Route path="/dashboard/:page?" component={DashboardArea} />
							<Route component={UnknownPage} />
						</Switch>
					</Suspense>
					</MaintenanceGate>
					</CrossTenantGuard>
				</TenantAuthProvider>
			</Router>
		</TenantProvider>
	);
}
