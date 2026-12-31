import { PRODI_GUIDE_PATH } from '@shared/prodi-guide';
import { LoadingScreen } from '@/components/LoadingScreen';
import { ScrollToTopButton } from '@/components/public/scroll-to-top-button';
import ProtectedRoute from '@/components/auth/protected-route';
import { MaintenanceGate } from '@/components/maintenance-gate';
import { Toaster } from '@/components/ui/toaster';
import SmoothScroll from '@/components/smooth-scroll';
import { AuthProvider, useAuth } from '@/lib/auth.tsx';
import { useBuyer } from '@/hooks/use-buyer';
import { useStudent } from '@/hooks/use-karya';
import { ThemeProvider } from '@/lib/theme';
import { getTenantSlugFromPathname } from '@/lib/tenant-api-rewrite';
import { UiMode } from '@/revamp/ui-mode';
import Error from '@/pages/error';
import NotFound from '@/pages/not-found';
import { QueryClientProvider } from '@tanstack/react-query';
import { useQuery } from '@tanstack/react-query';
import AOS from '@/lib/reveal';
import { initPageTransitions, addSpaRoot } from '@/lib/page-transitions';
import { lazy, Suspense, useEffect, useMemo } from 'react';
import { Route, Switch, useLocation, type RouteComponentProps } from 'wouter';
import { useEffect as useLegacyEffect } from 'react';
import { legacyStudentSpacePath, STUDENT_SPACE_PATHS as RM } from '@shared/student-space-paths';

/** Alamat lama /karya/* dan /mahasiswa* → /ruang-mahasiswa/* (server juga 301; ini untuk navigasi di dalam SPA). */
function LegacyStudentRedirect() {
	const [, navigate] = useLocation();
	useLegacyEffect(() => {
		navigate((legacyStudentSpacePath(window.location.pathname) || RM.karya) + window.location.search, { replace: true });
	}, [navigate]);
	return null;
}
function StudentSpaceHome() {
	const [, navigate] = useLocation();
	useLegacyEffect(() => navigate(RM.karya, { replace: true }), [navigate]);
	return null;
}

// Dipisah dari skrip utama: hanya diunduh saat dibutuhkan
const ForgotPassword = lazy(() => import('@/components/auth/forgot-password'));
const LoginForm = lazy(() => import('@/components/auth/login-form'));
const DashboardShell = lazy(() => import('@/components/dashboard/dashboard-layout').then((m) => ({ default: m.DashboardShell })));
const Navbar = lazy(() => import('@/components/public/navbar'));
const NavbarHost = lazy(() => import('@/components/public/navbar').then((m) => ({ default: m.NavbarHost })));
const AccountStepUpDialog = lazy(() => import('@/components/account/integration').then((m) => ({ default: m.AccountStepUpDialog })));
const IntegrationPrompt = lazy(() => import('@/components/account/integration').then((m) => ({ default: m.IntegrationPrompt })));

const NotificationPrompt = lazy(() => import('@/components/public/notification-prompt'));
const NotificationStream = lazy(() => import('@/components/public/notification-stream'));
import { queryClient } from './lib/queryClient';

const Home = lazy(() => import('@/pages/index'));
const AllBerita = lazy(() => import('@/pages/berita/index'));
const BeritaDetail = lazy(() => import('@/pages/berita/[id]'));
const ProfilPage = lazy(() => import('@/pages/profil'));
const KelembagaanPage = lazy(() => import('@/pages/kelembagaan'));
const ProdiPage = lazy(() => import('@/pages/prodi'));
const ProdiGuidePage = lazy(() => import('@/pages/kuliah-teknik-informatika'));
const DosenDetailPage = lazy(() => import('@/pages/prodi/dosen/[slug]'));
const CurriculumSubjectPage = lazy(() => import('@/pages/prodi/curriculum/[slug]'));
const LabDetailPage = lazy(() => import('@/pages/prodi/laboratorium/[type]/[index]'));
const Dashboard = lazy(() => import('@/pages/dashboard/index'));
const DashboardBerita = lazy(() => import('@/pages/dashboard/berita'));
const DashboardLibrary = lazy(() => import('@/pages/dashboard/library'));
const DashboardUsers = lazy(() => import('@/pages/dashboard/users'));
const DashboardRoles = lazy(() => import('@/pages/dashboard/roles'));
const DashboardSettings = lazy(() => import('@/pages/dashboard/settings'));
const DashboardProfil = lazy(() => import('@/pages/dashboard/profil'));
const DashboardKelembagaan = lazy(() => import('@/pages/dashboard/kelembagaan'));
const DashboardIlustrasi = lazy(() => import('@/pages/dashboard/ilustrasi'));
const DashboardSampah = lazy(() => import('@/pages/dashboard/sampah'));
const DashboardProdi = lazy(() => import('@/pages/dashboard/prodi'));
const DashboardEvents = lazy(() => import('@/pages/dashboard/events'));
const DashboardFeedback = lazy(() => import('@/pages/dashboard/feedback'));
const DashboardKarya = lazy(() => import('@/pages/dashboard/karya'));
const KaryaIndexPage = lazy(() => import('@/pages/karya/index'));
const KaryaDetailPage = lazy(() => import('@/pages/karya/[slug]'));
const KaryaStudentPage = lazy(() => import('@/pages/karya/mahasiswa/[username]'));
const KaryaLoginPage = lazy(() => import('@/pages/karya/masuk'));
const KaryaDashboardPage = lazy(() => import('@/pages/karya/saya'));
const KaryaEditorPage = lazy(() => import('@/pages/karya/editor'));
const VerifikasiPage = lazy(() => import('@/pages/verifikasi'));
const LegalPage = lazy(() => import('@/pages/legal'));
const DaftarPage = lazy(() => import('@/pages/daftar'));
const KaryaTagPage = lazy(() => import('@/pages/karya/tag'));
const KaryaPreviewPage = lazy(() => import('@/pages/karya/pratinjau'));
const KaryaProfilePreviewPage = lazy(() => import('@/pages/karya/pratinjau-profil'));
const DashboardRegistration = lazy(() => import('@/pages/dashboard/registration'));
const RegisterPage = lazy(() => import('@/pages/register'));
const CommunityShell = lazy(() => import('@/pages/community/index'));
const AllCommunitiesPage = lazy(() => import('@/pages/communities'));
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

/** Ajakan integrasi hanya diperiksa bila ada tanda sudah masuk, agar pengunjung biasa tidak memicu permintaan. */
function IntegrationPromptGate() {
	const { user } = useAuth();
	const { buyer } = useBuyer();
	const { student } = useStudent();
	// Satu sesi pun sudah mengambil data, agar tombol di menu profil langsung tersedia
	if (!(user || buyer || student)) return null;
	return (
		<Suspense fallback={null}>
			<AccountStepUpDialog />
			<IntegrationPrompt active />
		</Suspense>
	);
}

function RedirectTo({ to }: { to: string }) {
	const [, setLocation] = useLocation();
	useEffect(() => { setLocation(to, { replace: true }); }, [to, setLocation]);
	return null;
}

/** Semua halaman dashboard berbagi satu rangka: pindah menu hanya mengganti isi. */
function DashboardArea() {
	return (
		<ProtectedRoute>
			<Suspense fallback={<RouteLoadingFallback />}>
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
					<Route path="/dashboard/sampah" component={DashboardSampah} />
					<Route path="/dashboard/prodi" component={DashboardProdi} />
					<Route path="/dashboard/events" component={DashboardEvents} />
					<Route path="/dashboard/karya" component={DashboardKarya} />
					<Route path="/dashboard/feedback" component={DashboardFeedback} />
					<Route path="/dashboard/registration" component={DashboardRegistration} />
					<Route path="/dashboard/toko" component={DashboardToko} />
					<Route>{() => <NotFound />}</Route>
				</Switch>
			</DashboardShell>
			</Suspense>
		</ProtectedRoute>
	);
}

/** Halaman tanpa navbar situs (autentikasi, dashboard, error). */
const NO_NAVBAR = /(^|\/)(login|register|forgot-password|error|dashboard)(\/|$)/;

function RouteLoadingFallback() {
	// Kunjungan pertama ke beranda: langsung layar pembuka yang sama (bukan kerangka dulu lalu layar pembuka)
	if (window.location.pathname === '/' && sessionStorage.getItem('app-loaded') !== 'true') {
		return <LoadingScreen assetsLoaded={false} onLoadingComplete={() => {}} />;
	}
	return (
		<div data-route-loading aria-busy="true" aria-label="Memuat halaman" className="route-skeleton">
			<div className="route-progress" aria-hidden />
			{NO_NAVBAR.test(window.location.pathname) ? null : (
				<Suspense fallback={<div className="site-header h-16 border-b bg-background" aria-hidden />}>
					<Navbar activeSection="" scrollToSection={() => {}} />
				</Suspense>
			)}
		</div>
	);
}

const normalizeStorePath = (raw?: string): string => {
	const cleaned = String(raw || '/toko').trim();
	if (!cleaned) return '/toko';
	const withSlash = cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
	const compact = withSlash.replace(/\/{2,}/g, '/');
	if (compact === '/') return '/toko';
	return compact.endsWith('/') ? compact.slice(0, -1) : compact;
};

/** Alamat dasar toko situs utama; bisa diatur dari dashboard (mis. /EncoderStore). */
function useStoreBasePath() {
	const { data, isLoading } = useQuery<{ navbarPath?: string }>({
		// Kunci sendiri, bukan '/api/...': TenantProvider menghapus semua kueri '/api/' saat komunitas dibuka/ditutup.
		// Bila data ini ikut terhapus, Router kembali ke layar muat, komunitas dibongkar, lalu terhapus lagi tanpa henti.
		queryKey: ['situs-utama', 'store-settings'],
		queryFn: () => {
			const load = async () => {
				// URL absolut: selalu setting toko situs utama (tidak di-rewrite ke /api/c/:slug)
				const res = await fetch(`${window.location.origin}/api/store/public/settings`, {
					credentials: 'include',
				});
				if (!res.ok) return { navbarPath: '/toko' };
				return res.json();
			};
			// Di situs utama, halaman toko memakai data yang sama: satu permintaan untuk keduanya
			return getTenantSlugFromPathname(window.location.pathname)
				? load()
				: queryClient.fetchQuery({ queryKey: ['/api/store/public/settings'], queryFn: load, staleTime: 60_000 });
		},
		staleTime: 60_000,
		// Selalu diambil: path toko bisa custom (mis. /EncoderStore) dan tanpa setting ini
		// segmen pertama yang tidak dikenal dianggap slug komunitas → 404 saat reload.
	});
	return { storeBasePath: normalizeStorePath(data?.navbarPath), storePathLoading: isLoading };
}

function Router() {
	const [location] = useLocation();
	const pathname = location.split('?')[0].split('#')[0] || '/';
	const { storeBasePath, storePathLoading } = useStoreBasePath();
	addSpaRoot(storeBasePath);
	const staticPrefixes = [
		'/berita',
		'/login',
		'/register',
		'/forgot-password',
		'/error',
		'/profil',
		'/kelembagaan',
		'/prodi',
		'/events',
		'/library',
		'/youtube',
		'/instagram',
		'/media',
		'/toko',
		'/dashboard',
		'/communities',
		'/kebijakan-privasi',
		'/ketentuan-layanan',
	];
	// Selama setting toko belum ada, segmen tak dikenal bisa toko ATAU komunitas → tunggu dulu
	const isLikelyDynamicStorePath =
		pathname !== '/' &&
		!pathname.startsWith('/api/') &&
		!staticPrefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));

	// Hindari false 404 saat hard-reload di path toko dinamis:
	// tunggu settings navbarPath selesai diambil dulu sebelum route fallback.
	if (storePathLoading && isLikelyDynamicStorePath) {
		return <RouteLoadingFallback />;
	}

	// Komunitas punya saklar maintenance sendiri, diperiksa di CommunityShell
	const inCommunity = !!getTenantSlugFromPathname(pathname);
	const routes = (
		<Suspense fallback={<RouteLoadingFallback />}>
			<Switch>
				<Route
					path="/"
					component={Home}
				/>
			<Route
				path="/berita"
				component={AllBerita}
			/>
			<Route
				path="/berita/:id/:slug"
				component={BeritaDetail}
			/>
			<Route
				path="/berita/:slug"
				component={BeritaDetail}
			/>
			<Route
				path="/login"
				component={LoginForm}
			/>
			<Route
				path="/register"
				component={RegisterPage}
			/>
				<Route
					path="/forgot-password"
					component={ForgotPassword}
				/>
				<Route
					path="/error"
					component={Error}
				/>
				<Route
					path="/profil"
					component={ProfilPage}
				/>
				<Route
					path="/kelembagaan"
					component={KelembagaanPage}
				/>
			<Route
				path="/prodi"
				component={ProdiPage}
			/>
			<Route path={PRODI_GUIDE_PATH} component={ProdiGuidePage} />
			<Route path="/prodi/dosen/:slug" component={DosenDetailPage} />
			<Route path="/prodi/curriculum/:slug" component={CurriculumSubjectPage} />
			<Route path="/prodi/laboratorium/:type/:index" component={LabDetailPage} />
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
				{/* Karya Mahasiswa TI (akun mahasiswa terpisah) */}
				{/* Ruang Mahasiswa: wadah fitur mahasiswa TI (saat ini: Karya). Ruang baru cukup menambah segmen. */}
				<Route path="/ruang-mahasiswa/masuk" component={KaryaLoginPage} />
				<Route path="/ruang-mahasiswa/daftar" component={KaryaLoginPage} />
				<Route path="/ruang-mahasiswa/dashboard/karya/baru" component={KaryaEditorPage} />
				<Route path="/ruang-mahasiswa/dashboard/karya/edit/:id" component={KaryaEditorPage} />
				<Route path="/ruang-mahasiswa/dashboard/karya/pratinjau/:id" component={KaryaPreviewPage} />
				<Route path="/ruang-mahasiswa/dashboard/pratinjau-profil" component={KaryaProfilePreviewPage} />
				<Route path="/ruang-mahasiswa/dashboard" component={KaryaDashboardPage} />
				<Route path="/ruang-mahasiswa/karya/tag/:tag" component={KaryaTagPage} />
				<Route path="/ruang-mahasiswa/karya/:slug" component={KaryaDetailPage} />
				<Route path="/ruang-mahasiswa/karya" component={KaryaIndexPage} />
				<Route path="/ruang-mahasiswa/mahasiswa/:username" component={KaryaStudentPage} />
				<Route path="/ruang-mahasiswa" component={StudentSpaceHome} />
				{/* Alamat lama → alamat baru */}
				<Route path="/karya/:rest*" component={LegacyStudentRedirect} />
				<Route path="/karya" component={LegacyStudentRedirect} />
				<Route path="/mahasiswa/:rest*" component={LegacyStudentRedirect} />
				<Route path="/mahasiswa" component={LegacyStudentRedirect} />
				{/* Link verifikasi email (kode + link sekali pakai) */}
				<Route path="/verifikasi" component={VerifikasiPage} />
				<Route path="/kebijakan-privasi" component={LegalPage} />
				<Route path="/ketentuan-layanan" component={LegalPage} />
				{/* Daftar satu pintu: pilih Mahasiswa TI atau Pembeli */}
				<Route path="/daftar" component={DaftarPage} />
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

				{/* Dashboard (terproteksi) */}
				<Route path="/dashboard/:page?" component={DashboardArea} />

		{/* Communities listing */}
		<Route path="/communities" component={AllCommunitiesPage} />

		{/* Community: gunakan splat /* (regexparam) agar path dalam seperti /slug/events/2026/id ter-match */}
		<Route path="/:slug/*" component={CommunityShell} />
		<Route path="/:slug" component={CommunityShell} />

		{/* Fallback to 404 */}
				<Route component={NotFoundRoute} />
			</Switch>
		</Suspense>
	);
	return inCommunity ? routes : <MaintenanceGate path={pathname}>{routes}</MaintenanceGate>;
}

function NotFoundRoute(_props: RouteComponentProps) {
	return <NotFound />;
}

function PublicNotifPrompt() {
	const [location] = useLocation();
	const show = useMemo(() => {
		const p = location.toLowerCase();
		return p.startsWith('/berita') || p.startsWith('/events') || p.startsWith('/library');
	}, [location]);
	return (
		<Suspense fallback={null}>
			<NotificationPrompt showPrompt={show} />
		</Suspense>
	);
}

const MAIN_SITE_ROOT_PREFIXES = [
	'berita',
	'events',
	'library',
	'profil',
	'kelembagaan',
	'prodi',
	'toko',
	'communities',
	'dashboard',
	'login',
	'register',
	'forgot-password',
	'error',
	'kebijakan-privasi',
	'ketentuan-layanan',
];

function PublicNotifStream() {
	const [location] = useLocation();
	const skip = useMemo(() => {
		const path = location.toLowerCase();
		// Skip auth/error/dashboard pages — they're not "live feeds" and the
		// dashboard-scoped user will get events via its tenant-aware stream.
		if (
			path.startsWith('/dashboard') ||
			path.startsWith('/login') ||
			path.startsWith('/register') ||
			path.startsWith('/forgot-password') ||
			path.startsWith('/error')
		) {
			return true;
		}
		// Also skip tenant routes (e.g. /gdgoc/...) — CommunityShell mounts
		// its own tenant-aware NotificationStream so we don't double-connect.
		const firstSeg = path.split('/').filter(Boolean)[0];
		if (firstSeg && !MAIN_SITE_ROOT_PREFIXES.includes(firstSeg)) {
			return true;
		}
		return false;
	}, [location]);
	if (skip) return null;
	return (
		<Suspense fallback={null}>
			<NotificationStream />
		</Suspense>
	);
}

/** Di alamat komunitas, sakelar tampilan dibaca dari pengaturan komunitas itu (lihat CommunityShell). */
function MainUiMode() {
	const [location] = useLocation();
	const { storeBasePath } = useStoreBasePath();
	const path = location.split(/[?#]/)[0];
	const inStore = path === storeBasePath || path.startsWith(`${storeBasePath}/`);
	return !inStore && getTenantSlugFromPathname(location) ? null : <UiMode />;
}

function App() {
	useEffect(() => {
		AOS.init();
		initPageTransitions();
		// Muat diam-diam kode halaman publik utama saat browser senggang → pindah halaman tanpa spinner.
		const prefetch = () => {
			// Data gambar hero beranda disiapkan agar kembali ke beranda langsung tampil.
			void queryClient.prefetchQuery({ queryKey: ['/api/home-images/active'], staleTime: 30_000 });
			const pages = [
				() => import('@/pages/index'),
				() => import('@/pages/berita/index'),
				() => import('@/pages/berita/[id]'),
				() => import('@/pages/profil'),
				() => import('@/pages/kelembagaan'),
				() => import('@/pages/prodi'),
				() => import('@/pages/events/index'),
				() => import('@/pages/karya/index'),
				() => import('@/pages/karya/[slug]'),
				() => import('@/pages/karya/mahasiswa/[username]'),
				() => import('@/pages/karya/masuk'),
				() => import('@/pages/daftar'),
			];
			let i = 0;
			const next = () => {
				if (i >= pages.length) return;
				pages[i++]().catch(() => null).finally(() => window.setTimeout(next, 120));
			};
			next();
		};
		const ric = (window as any).requestIdleCallback as ((cb: () => void, o?: { timeout: number }) => number) | undefined;
		const conn = (navigator as any).connection;
		if (!conn?.saveData) ric ? ric(prefetch, { timeout: 4000 }) : window.setTimeout(prefetch, 2500);
	}, []);

	return (
		<QueryClientProvider client={queryClient}>
			<ThemeProvider>
				<AuthProvider>
					<Suspense fallback={null}>
						<NavbarHost />
					</Suspense>
					<MainUiMode />
					<Router />
					<ScrollToTopButton />
					<PublicNotifPrompt />
					<PublicNotifStream />
					<SmoothScroll />
					<Toaster />
					<IntegrationPromptGate />
				</AuthProvider>
			</ThemeProvider>
		</QueryClientProvider>
	);
}

export default App;
