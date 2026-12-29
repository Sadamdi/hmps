import { AuthFrame, AuthTitle } from '@/revamp/auth-frame';
import { useUiConfig } from '@/revamp/use-ui-config';
import { openLinkedStaff } from '@/components/account/integration';
import { GoogleSignInButton } from '@/components/auth/google-sign-in-button';
import { UnifiedGoogleDialog, buyerGoogleLogin, identifyGoogle, passwordTargets, studentGoogleLogin, studentPasswordLogin, type GoogleStep } from '@/components/auth/unified-google';
import { buyerApi, refreshBuyerQueries, useStorePaths } from '@/hooks/use-buyer';
import { PageBreadcrumb } from '@/components/public/page-breadcrumb';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select';
import { useErrorHandler } from '@/hooks/use-error-handler';
import { useAuth } from '@/lib/auth';
import { fetchFirebaseConfig, getGoogleIdToken, GoogleSignInCancelled } from '@/lib/google-signin';
import { useTenant } from '@/lib/tenant-context';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, Building2, Clock, Eye, EyeOff, Loader2, Lock, User } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocation } from 'wouter';

interface LoginTargetOption {
	scope: 'main' | 'tenant';
	slug: string;
	name: string;
}

export default function LoginForm() {
	const { isNew } = useUiConfig();
	const [username, setUsername] = useState('');
	const [password, setPassword] = useState('');
	const [rememberMe, setRememberMe] = useState(false);
	const [error, setError] = useState<string>('');
	const [isRateLimited, setIsRateLimited] = useState(false);
	const [retryAfter, setRetryAfter] = useState<number>(0);
	const [loginTarget, setLoginTarget] = useState<string>('auto');
	const [ambiguousTargets, setAmbiguousTargets] = useState<LoginTargetOption[] | null>(null);
	const { user, login, loginWithGoogle, isLoading } = useAuth();
	// Token Google disimpan sementara hanya untuk memilih tujuan login (409), lalu dibuang
	const [pendingGoogleToken, setPendingGoogleToken] = useState<string | null>(null);
	const [googleLoading, setGoogleLoading] = useState(false);
	// Pintu login tunggal: pilih peran (email ganda) / onboarding akun pembeli baru
	const [googleStep, setGoogleStep] = useState<GoogleStep>(null);
	const { accountHref, storeHref, storeLabel } = useStorePaths();
	const nextParam = (() => {
		const n = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '').get('next') || '';
		return n.startsWith('/') && !n.startsWith('//') ? n : '';
	})();
	/** Pembeli sudah masuk → ke tujuan (next / halaman akun toko). Pakai reload penuh agar semua state segar. */
	const goBuyer = (claimed?: number) => {
		refreshBuyerQueries();
		try {
			if (claimed) sessionStorage.setItem('buyerClaimedToast', String(claimed));
		} catch {
			/* abaikan */
		}
		window.location.assign(nextParam || accountHref);
	};
	const { data: googleEnabled } = useQuery({
		queryKey: ['firebase-config'],
		queryFn: async () => !!(await fetchFirebaseConfig()),
		staleTime: 5 * 60_000,
	});
	const { handleError } = useErrorHandler();
	const [, navigate] = useLocation();
	const [showPassword, setShowPassword] = useState(false);
	const { isTenant, slug: tenantSlug } = useTenant();
	const sessionUser =
		isTenant && user
			? (user as any).authScope === 'main' ||
				((user as any).tenantSlug && (user as any).tenantSlug !== tenantSlug)
				? null
				: user
			: user;
	const { data: siteSettings } = useQuery<any>({ queryKey: ['/api/settings'], staleTime: 60000 });
	const siteName = siteSettings?.siteName || siteSettings?.navbarBrand || (isTenant ? 'Komunitas' : 'HIMATIF ENCODER');
	const homeHref = '/';

	const { data: loginTargets } = useQuery<{ targets: LoginTargetOption[] }>({
		queryKey: ['/api/auth/login-targets'],
		queryFn: async () => {
			const res = await fetch('/api/auth/login-targets');
			if (!res.ok) return { targets: [] };
			return res.json();
		},
		staleTime: 60000,
		enabled: !isTenant,
	});

	const hasMultipleTargets = (loginTargets?.targets?.length ?? 0) > 1;

	useEffect(() => {
		document.title = isTenant ? `Login | ${siteName}` : 'Login | Himatif Encoder - Himpunan Mahasiswa Teknik Informatika UIN Malang';
		const desc = isTenant
			? `Masuk ke akun Anda untuk mengakses dashboard ${siteName}.`
			: 'Masuk ke akun Anda untuk mengakses dashboard Himatif Encoder - Himpunan Mahasiswa Teknik Informatika UIN Malang.';
		const meta = document.querySelector('meta[name="description"]');
		if (meta) meta.setAttribute('content', desc);
		return () => {
			document.title = isTenant ? siteName : 'Himatif Encoder - Himpunan Mahasiswa Teknik Informatika UIN Malang | Fakultas Saintek';
		};
	}, [isTenant, siteName]);

	useEffect(() => {
		if (!sessionUser) return;
		const slug = (sessionUser as any)?.tenantSlug as string | undefined;
		if (isTenant) {
			navigate('/dashboard');
			return;
		}
		if (slug) {
			window.location.href = `/${slug}/dashboard`;
			return;
		}
		// Tujuannya Ruang Mahasiswa: jangan dipantulkan ke dashboard pengurus, minta akun email kampus
		if (nextParam.startsWith('/ruang-mahasiswa')) {
			navigate(`/ruang-mahasiswa/masuk?next=${encodeURIComponent(nextParam)}`, { replace: true });
			return;
		}
		// Halaman API disajikan server, bukan bagian aplikasi ini
		if (/^\/api-docs\/?$/.test(nextParam)) {
			window.location.replace('/api-docs/');
			return;
		}
		// Hanya tujuan di dalam dashboard yang diterima dari ?next=.
		navigate(/^\/dashboard(\/[\w-]+)?$/.test(nextParam) ? nextParam : '/dashboard');
	}, [sessionUser, navigate, isTenant, nextParam]);

	// Tujuan Dashboard Admin tanpa sesi pengurus, tetapi sudah masuk di akun terintegrasi → langsung pindah
	useEffect(() => {
		if (isLoading || user || isTenant || !/^\/dashboard(\/[\w-]+)?$/.test(nextParam)) return;
		void openLinkedStaff(nextParam);
	}, [isLoading, user, isTenant, nextParam]);

	// Countdown timer untuk rate limit
	useEffect(() => {
		if (isRateLimited && retryAfter > 0) {
			const timer = setInterval(() => {
				setRetryAfter((prev) => {
					if (prev <= 1) {
						setIsRateLimited(false);
						setError('');
						clearInterval(timer);
						return 0;
					}
					return prev - 1;
				});
			}, 1000);
			return () => clearInterval(timer);
		}
	}, [isRateLimited, retryAfter]);

	const formatTime = (seconds: number) => {
		const mins = Math.floor(seconds / 60);
		const secs = seconds % 60;
		return `${mins}:${secs.toString().padStart(2, '0')}`;
	};

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		setError('');
		setIsRateLimited(false);
		setAmbiguousTargets(null);
		setPendingGoogleToken(null);

		try {
			// Email → cek akun mahasiswa/pembeli yang cocok (tanpa membuat sesi); username → pengurus
			if (username.includes('@')) {
				const email = username.trim();
				let t = { student: false, buyer: false, studentEligible: false };
				try {
					t = await passwordTargets(email, password);
				} catch (tErr: any) {
					if (tErr?.status === 429) throw tErr;
				}
				if (t.student && t.buyer) {
					// Password cocok untuk akun Store dan Karya (email sama) → masuk keduanya sekaligus
					await studentPasswordLogin(email, password);
					const r = await buyerApi<{ alsoStaff?: boolean }>('POST', '/login', { email, password });
					if (r?.alsoStaff) {
						setGoogleStep({ kind: 'choose', idToken: '', email, name: '', roles: { staff: true, buyer: true, student: true } });
						return;
					}
					goBoth();
					return;
				}
				if (t.student) {
					await studentPasswordLogin(email, password);
					goStudent();
					return;
				}
				try {
					const r = await buyerApi<{ claimedOrders?: number; alsoStaff?: boolean }>('POST', '/login', { email: username.trim(), password });
					if (r?.alsoStaff) {
						setGoogleStep({ kind: 'choose', idToken: '', email: username.trim(), name: '' });
						return;
					}
					goBuyer(r?.claimedOrders);
					return;
				} catch (buyerErr: any) {
					if (/429/.test(String(buyerErr?.message))) throw buyerErr;
					// 401/403 pembeli → lanjut login pengurus di bawah
				}
			}
			const target = loginTarget === 'auto' ? undefined : loginTarget;
			await login(username, password, target);
		} catch (err: any) {
			if (err?.status === 409 && err?.targets) {
				setAmbiguousTargets(err.targets);
				setError('Akun ditemukan di beberapa konteks. Pilih tujuan login di bawah.');
				return;
			}
			if (err?.status === 429 || err?.message?.includes('rate limit')) {
				const retryTime = err?.retryAfter || 60;
				setIsRateLimited(true);
				setRetryAfter(retryTime);
				setError(`Terlalu banyak percobaan login. Silakan tunggu ${retryTime} detik.`);
			} else {
				setError('Username atau password salah');
			}
		}
	};

	const handleGoogleLogin = async () => {
		setError('');
		setAmbiguousTargets(null);
		setGoogleLoading(true);
		try {
			const idToken = await getGoogleIdToken();
			// Pintu tunggal: tentukan alur dari identitas Google
			const who = await identifyGoogle(idToken);
			const roles = { staff: !!who.isStaff, buyer: !!who.isBuyer, student: !!who.isStudent };
			const count = Number(roles.staff) + Number(roles.buyer) + Number(roles.student);
			if (roles.student && roles.buyer && !roles.staff) {
				// Dua akun milik email Google yang sama → masuk keduanya sekaligus
				await studentGoogleLogin(idToken);
				await buyerGoogleLogin(idToken);
				goBoth();
				return;
			}
			if (count > 1) {
				setGoogleStep({ kind: 'choose', idToken, email: who.email, name: who.name, roles });
				return;
			}
			if (roles.student || (!roles.staff && !roles.buyer && who.studentEligible)) {
				await continueAsStudent(idToken);
				return;
			}
			if (!who.isStaff) {
				await continueAsBuyer(idToken, who.email, who.name);
				return;
			}
			const target = !isTenant && loginTarget !== 'auto' ? loginTarget : undefined;
			try {
				await loginWithGoogle(idToken, target);
			} catch (err: any) {
				if (err?.status === 409 && err?.targets) {
					setPendingGoogleToken(idToken);
					setAmbiguousTargets(err.targets);
					setError('Akun Google ini terdaftar di beberapa konteks. Pilih tujuan login di bawah.');
					return;
				}
				throw err;
			}
		} catch (err: any) {
			if (err instanceof GoogleSignInCancelled) return;
			if (err?.status === 429) {
				const retryTime = err?.retryAfter || 60;
				setIsRateLimited(true);
				setRetryAfter(retryTime);
				setError(`Terlalu banyak percobaan login. Silakan tunggu ${retryTime} detik.`);
				return;
			}
			setError(err?.message || 'Login Google gagal');
		} finally {
			setGoogleLoading(false);
		}
	};

	/** Ke Ruang Mahasiswa (reload penuh agar navbar memuat sesi mahasiswa). */
	const goStudent = () => {
		const n = new URLSearchParams(window.location.search).get('next') || '';
		window.location.assign(n.startsWith('/ruang-mahasiswa') && !n.startsWith('//') ? n : '/ruang-mahasiswa/dashboard');
	};

	/** Dua sesi aktif: ikuti tujuan semula; tanpa tujuan → Ruang Mahasiswa. */
	const goBoth = () => {
		refreshBuyerQueries();
		if (nextParam && !nextParam.startsWith('/dashboard') && !nextParam.startsWith('/ruang-mahasiswa')) window.location.assign(nextParam);
		else goStudent();
	};

	/** Masuk sebagai mahasiswa dengan Google; belum punya akun (email TI) → lanjut daftar di /ruang-mahasiswa/daftar. */
	const continueAsStudent = async (idToken: string) => {
		setGoogleStep(null);
		const r = await studentGoogleLogin(idToken);
		if (r.needsOnboarding) {
			window.location.assign('/ruang-mahasiswa/daftar?google=1');
			return;
		}
		goStudent();
	};

	/** Masuk sebagai pembeli dengan Google; belum punya akun → dialog onboarding. */
	const continueAsBuyer = async (idToken: string, email: string, name: string) => {
		const r = await buyerGoogleLogin(idToken);
		if (r.needsOnboarding) {
			setGoogleStep({ kind: 'onboard', idToken, email: r.email || email, name: r.name || name });
			return;
		}
		goBuyer(r.claimedOrders);
	};

	/** Masuk sebagai pengurus dengan token Google yang sama (menangani pilihan konteks seperti biasa). */
	const continueAsStaff = async (idToken: string) => {
		setGoogleStep(null);
		setGoogleLoading(true);
		try {
			const target = !isTenant && loginTarget !== 'auto' ? loginTarget : undefined;
			await loginWithGoogle(idToken, target);
		} catch (err: any) {
			if (err?.status === 409 && err?.targets) {
				setPendingGoogleToken(idToken);
				setAmbiguousTargets(err.targets);
				setError('Akun Google ini terdaftar di beberapa konteks. Pilih tujuan login di bawah.');
			} else {
				setError(err?.message || 'Login Google gagal');
			}
		} finally {
			setGoogleLoading(false);
		}
	};

	const handleAmbiguousChoice = async (target: LoginTargetOption) => {
		setError('');
		setAmbiguousTargets(null);
		const slug = target.scope === 'main' ? 'main' : target.slug;
		if (pendingGoogleToken) {
			const token = pendingGoogleToken;
			setPendingGoogleToken(null);
			setGoogleLoading(true);
			try {
				await loginWithGoogle(token, slug);
			} catch (err: any) {
				setError(err?.message || 'Login Google gagal');
			} finally {
				setGoogleLoading(false);
			}
			return;
		}
		try {
			await login(username, password, slug);
		} catch (err: any) {
			if (err?.status === 429) {
				const retryTime = err?.retryAfter || 60;
				setIsRateLimited(true);
				setRetryAfter(retryTime);
				setError(`Terlalu banyak percobaan login. Silakan tunggu ${retryTime} detik.`);
			} else {
				setError('Username atau password salah');
			}
		}
	};

	if (sessionUser) return null;

	const fields = (
		<>
			{/* Error Message */}
			{error && (
				<div className="mb-5 px-4 py-3 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-500/40 rounded-lg">
					<div className="flex items-start gap-2">
						<AlertCircle className="h-4 w-4 text-red-500 dark:text-red-400 mt-0.5 flex-shrink-0" />
						<span className="text-red-700 dark:text-red-300 text-sm leading-snug">{error}</span>
					</div>
					{isRateLimited && retryAfter > 0 && (
						<div className="mt-2 text-xs text-red-600 dark:text-red-400/80 flex items-center gap-1 pl-6">
							<Clock className="h-3 w-3" />
							<span>Coba lagi dalam {formatTime(retryAfter)}</span>
						</div>
					)}
				</div>
			)}

			{/* Ambiguous target chooser */}
			{ambiguousTargets && (
				<div className="mb-5 p-4 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-500/30 rounded-lg space-y-3">
					<p className="text-sm font-medium text-amber-800 dark:text-amber-200">Pilih tujuan login:</p>
					<div className="grid gap-2">
						{ambiguousTargets.map((t, i) => (
							<Button
								key={i}
								type="button"
								variant="outline"
								className="w-full justify-start gap-2 h-auto py-3 text-left"
								onClick={() => handleAmbiguousChoice(t)}
								disabled={isLoading || googleLoading}
							>
								<Building2 className="h-4 w-4 shrink-0 text-cyan-600" />
								<div>
									<div className="font-medium text-sm">{t.name}</div>
									<div className="text-xs text-muted-foreground">
										{t.scope === 'main' ? 'Web Utama' : 'Komunitas'}
									</div>
								</div>
							</Button>
						))}
					</div>
				</div>
			)}

			{googleEnabled && (
				<>
					<GoogleSignInButton
						onClick={handleGoogleLogin}
						loading={googleLoading}
						disabled={isLoading || isRateLimited}
					/>
					<div className="my-5 flex items-center gap-3" aria-hidden="true">
						<span className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
						<span className="text-xs uppercase tracking-wider text-slate-500">atau</span>
						<span className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
					</div>
				</>
			)}

			<form onSubmit={handleSubmit} className="space-y-5">
				{/* Username or Email */}
				<div className="space-y-1.5">
					<Label htmlFor="username" className="text-slate-700 dark:text-slate-300 text-sm font-medium">
						Username atau Email
					</Label>
					<div className="relative">
						<User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
						<Input
							id="username"
							type="text"
							value={username}
							onChange={(e) => setUsername(e.target.value)}
							required
							autoComplete="username"
							placeholder="Masukkan username atau email"
							disabled={isRateLimited}
							className="pl-9 bg-white dark:bg-white/5 border-slate-200 dark:border-white/15 text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:border-cyan-400/60 focus:ring-cyan-400/30"
						/>
					</div>
				</div>

				{/* Password */}
				<div className="space-y-1.5">
					<Label htmlFor="password" className="text-slate-700 dark:text-slate-300 text-sm font-medium">
						Password
					</Label>
					<div className="relative">
						<Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
						<Input
							id="password"
							type={showPassword ? 'text' : 'password'}
							value={password}
							onChange={(e) => setPassword(e.target.value)}
							required
							autoComplete="current-password"
							disabled={isRateLimited}
							placeholder="Masukkan password"
							className="pl-9 pr-10 bg-white dark:bg-white/5 border-slate-200 dark:border-white/15 text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:border-cyan-400/60 focus:ring-cyan-400/30"
						/>
						<button
							type="button"
							className="absolute inset-y-0 right-3 flex items-center text-slate-500 dark:text-slate-400 hover:text-cyan-300 transition-colors"
							onClick={() => setShowPassword((v) => !v)}
							disabled={isRateLimited}
							aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}>
							{showPassword ? (
								<EyeOff className="h-4 w-4" />
							) : (
								<Eye className="h-4 w-4" />
							)}
						</button>
					</div>
				</div>

				{/* Login Target (only on main website, only if communities exist) */}
				{!isTenant && hasMultipleTargets && (
					<div className="space-y-1.5">
						<Label htmlFor="loginTarget" className="text-slate-700 dark:text-slate-300 text-sm font-medium">
							Login ke
						</Label>
						<div className="relative">
							<Building2 className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500 z-10 pointer-events-none" />
							<Select value={loginTarget} onValueChange={setLoginTarget}>
								<SelectTrigger className="pl-9 bg-white dark:bg-white/5 border-slate-200 dark:border-white/15">
									<SelectValue placeholder="Auto-detect" />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="auto">Auto-detect</SelectItem>
									{loginTargets?.targets.map((t) => (
										<SelectItem key={t.slug} value={t.slug}>
											{t.name}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
					</div>
				)}

				{/* Remember Me + Forgot Password */}
				<div className="flex items-center justify-between">
					<div className="flex items-center space-x-2">
						<Checkbox
							id="remember"
							checked={rememberMe}
							onCheckedChange={(checked) => setRememberMe(!!checked)}
							disabled={isRateLimited}
							className="border-slate-300 dark:border-white/20 data-[state=checked]:bg-cyan-500 data-[state=checked]:border-cyan-500"
						/>
						<Label htmlFor="remember" className="text-sm text-slate-600 dark:text-slate-400 cursor-pointer">
							Ingat saya
						</Label>
					</div>
					<button
						type="button"
						onClick={() => navigate('/forgot-password')}
						className="text-sm text-blue-600 dark:text-cyan-400 hover:underline">
						Lupa Password?
					</button>
				</div>

				{/* Submit Button */}
				<Button
					type="submit"
					className="w-full bg-gradient-to-r from-blue-500 via-blue-600 to-cyan-500 text-white font-semibold py-2.5 rounded-lg shadow-[0_4px_20px_rgba(56,189,248,0.25)] hover:shadow-[0_4px_28px_rgba(56,189,248,0.4)] hover:scale-[1.02] transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
					disabled={isLoading || isRateLimited}>
					{isLoading ? (
						<>
							<Loader2 className="mr-2 h-4 w-4 animate-spin" />
							Masuk...
						</>
					) : isRateLimited ? (
						<>
							<Clock className="mr-2 h-4 w-4" />
							Tunggu {formatTime(retryAfter)}
						</>
					) : (
						'Masuk'
					)}
				</Button>
			</form>

			{/* Register link + Divider + footer text */}
			<div className="mt-6 text-center">
				{siteSettings?.enableRegistration && !isTenant && (
					<div className="mb-4">
						<a
							href="/register"
							className="text-sm text-blue-600 dark:text-cyan-400 hover:underline">
							Daftarkan Komunitas Baru
						</a>
					</div>
				)}
				<div className="mb-4">
					<a href="/daftar" className="text-sm text-blue-600 dark:text-cyan-400 hover:underline">
						Belum punya akun? Daftar sebagai Mahasiswa TI atau pembeli {storeLabel}
					</a>
				</div>
				<div className="h-px bg-slate-200 dark:bg-white/8 mb-4" />
			</div>
		</>
	);

	return (
		<>
		<UnifiedGoogleDialog
			step={googleStep}
			onChooseStudent={(token) => {
				if (token) {
					setGoogleLoading(true);
					void continueAsStudent(token)
						.catch((err: any) => setError(err?.message || 'Login gagal'))
						.finally(() => setGoogleLoading(false));
					return;
				}
				setGoogleStep(null);
				void studentPasswordLogin(username.trim(), password)
					.then(goStudent)
					.catch((err: any) => setError(err?.message || 'Login gagal'));
			}}
			onClose={() => setGoogleStep(null)}
			onChooseStaff={(token) => {
				if (token) return void continueAsStaff(token);
				setGoogleStep(null);
				void login(username, password, loginTarget === 'auto' ? undefined : loginTarget).catch(() =>
					setError('Password pengurus berbeda dengan password pembeli. Masuk lewat Google atau gunakan password pengurus.'),
				);
			}}
			onChooseBuyer={(token) => {
				if (!token) {
					// Masuk pembeli dengan email+password (aman diulang bila sesi pembeli sudah ada)
					setGoogleStep(null);
					void buyerApi<{ claimedOrders?: number }>('POST', '/login', { email: username.trim(), password })
						.then((r) => goBuyer(r?.claimedOrders))
						.catch((err: any) => setError(err?.message || 'Login pembeli gagal'));
					return;
				}
				setGoogleStep(null);
				void continueAsBuyer(token, '', '');
			}}
			onBuyerDone={goBuyer}
		/>
		{isNew ? (
			<AuthFrame full crumbs={[{ label: 'Login' }]} heading="Halo lagi!" failed={!!error}>
				<AuthTitle title="Masuk" text="Pengurus, Mahasiswa TI, dan Pembeli" />
				{fields}
			</AuthFrame>
		) : (
		<div
			className="relative min-h-screen flex items-center justify-center overflow-hidden p-4"
			style={{ background: 'var(--gradient-login)' }}>
			{/* Decorative background orbs – static blur */}
			<div
				className="pointer-events-none absolute -top-24 -left-24 w-96 h-96 rounded-full"
				style={{ background: 'var(--orb-color-1)', filter: 'blur(80px)' }}
			/>
			<div
				className="pointer-events-none absolute -bottom-24 -right-24 w-72 h-72 rounded-full"
				style={{ background: 'var(--orb-color-2)', filter: 'blur(70px)' }}
			/>
			<div
				className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 rounded-full"
				style={{ background: 'var(--orb-color-1)', filter: 'blur(90px)' }}
			/>

			{/* Grid pattern overlay */}
			<div
				className="pointer-events-none absolute inset-0 opacity-[0.04]"
				style={{
					backgroundImage: 'linear-gradient(rgba(148,163,184,1) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,1) 1px, transparent 1px)',
					backgroundSize: '40px 40px',
				}}
			/>

			{/* Card */}
			<Card className="relative z-10 w-full max-w-md border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 backdrop-blur-xl shadow-xl dark:shadow-[0_32px_80px_rgba(0,0,0,0.5)] animate-scale-in">
				<CardHeader className="text-center pb-2 pt-8 px-8">
					<div className="flex justify-center w-full mb-3">
						<PageBreadcrumb
							className="mb-0"
							items={[{ label: 'Beranda', href: homeHref }, { label: 'Login' }]}
						/>
					</div>
					{/* Logo */}
					<div className="mx-auto mb-4 animate-glow-pulse w-16 h-16 rounded-full ring-2 ring-cyan-400/40 flex items-center justify-center bg-slate-100 dark:bg-white/5">
						{siteSettings?.logoUrl ? (
							<img src={siteSettings.logoUrl} alt={`Logo ${siteName}`} className="w-12 h-12 object-contain" />
						) : isTenant ? (
							<span className="text-lg font-bold text-cyan-600 dark:text-cyan-300">
								{(siteName || 'K').slice(0, 1).toUpperCase()}
							</span>
						) : (
							<img src="/attached_assets/content/1753431673566_LOGO_HMPS___Himatif__b27bdf89e7255aaa.webp" alt="Logo" className="w-12 h-12 object-contain" />
						)}
					</div>

					{/* Brand name */}
					<h1 className="text-2xl font-bold text-slate-800 dark:bg-gradient-to-r dark:from-white dark:via-blue-100 dark:to-cyan-300 dark:bg-clip-text dark:text-transparent">
						Masuk
					</h1>
					<p className="text-slate-500 dark:text-slate-400 text-sm mt-1">{siteName} · Pengurus, Mahasiswa TI, dan Pembeli</p>

					{/* Accent line */}
					<div className="mx-auto mt-4 h-px w-24 bg-gradient-to-r from-transparent via-cyan-400/60 to-transparent" />
				</CardHeader>

				<CardContent className="px-8 pb-8 pt-4">
					{fields}
				</CardContent>
			</Card>
		</div>
		)}
		</>
	);
}
