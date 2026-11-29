/**
 * Integrasi akun (pengurus, pembeli, mahasiswa): tombol pindah dashboard di menu profil, kartu kelola di tiap
 * dashboard, dialog verifikasi admin, dan ajakan mengintegrasikan. Semua izin diperiksa server.
 */
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { setActiveRole } from '@/lib/active-role';
import { fetchFirebaseConfig, getGoogleIdToken, GoogleSignInCancelled } from '@/lib/google-signin';
import { queryClient } from '@/lib/queryClient';
import { useQuery } from '@tanstack/react-query';
import { GraduationCap, Link2, LogIn, ShieldCheck, ShoppingBag, Unlink } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';

export type AccountType = 'staff' | 'buyer' | 'student';
export interface LinkedAccount {
	key: string;
	type: AccountType;
	scope: string;
	email: string;
	name: string;
	current: boolean;
}
interface Integration {
	sessions: LinkedAccount[];
	groups: { members: LinkedAccount[] }[];
	unlinked: LinkedAccount[];
}

const STEP_UP_EVENT = 'hmps:account-step-up';

export const accountLabel = (a: Pick<LinkedAccount, 'type' | 'scope'>) =>
	a.type === 'staff' ? (a.scope && a.scope !== 'main' ? `Pengurus (${a.scope})` : 'Pengurus') : a.type === 'buyer' ? 'Pembeli' : 'Mahasiswa TI';
const dashboardLabel: Record<AccountType, string> = { staff: 'Dashboard Admin', buyer: 'Pesanan Saya', student: 'Dashboard Mahasiswa' };
const dashboardPath = (a: LinkedAccount) =>
	a.type === 'staff' ? (a.scope && a.scope !== 'main' ? `/${a.scope}/dashboard` : '/dashboard') : a.type === 'buyer' ? '/toko/orders' : '/ruang-mahasiswa/dashboard';
const TypeIcon = ({ type }: { type: AccountType }) =>
	type === 'staff' ? <ShieldCheck className="h-4 w-4" aria-hidden /> : type === 'buyer' ? <ShoppingBag className="h-4 w-4" aria-hidden /> : <GraduationCap className="h-4 w-4" aria-hidden />;

async function accountApi(path: string, body?: unknown) {
	const r = await fetch(`/api/account/${path}`, {
		method: body === undefined ? 'GET' : 'POST',
		credentials: 'include',
		headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
		body: body === undefined ? undefined : JSON.stringify(body),
	});
	const j: any = await r.json().catch(() => ({}));
	if (!r.ok) throw Object.assign(new Error(j?.message || 'Permintaan gagal'), { status: r.status, code: j?.error?.code });
	return j?.data;
}

export function useIntegration(enabled = true) {
	const q = useQuery<Integration | null>({
		queryKey: ['account-integration'],
		enabled,
		staleTime: 30_000,
		retry: false,
		queryFn: () => accountApi('integration').catch(() => null),
	});
	return q.data ?? null;
}
const refresh = () => queryClient.invalidateQueries({ queryKey: ['account-integration'] });

/**
 * Pembeli/mahasiswa yang membuka Dashboard Admin: pindah ke akun pengurus terintegrasi. Perangkat yang belum
 * tepercaya memunculkan dialog verifikasi. false = tidak ada akun pengurus terintegrasi.
 */
export async function openLinkedStaff(next: string): Promise<boolean> {
	let peer: LinkedAccount | undefined;
	try {
		const data: Integration = await accountApi('integration');
		peer = data.groups.flatMap((g) => g.members).find((m) => m.type === 'staff' && !m.current);
		if (!peer) return false;
		await accountApi('switch', { key: peer.key });
		setActiveRole('staff');
		window.location.assign(peer.scope && peer.scope !== 'main' ? dashboardPath(peer) : next);
		return true;
	} catch (e: any) {
		if (!peer || e?.code !== 'STEP_UP_REQUIRED') return false;
		// Dialog dipasang malas setelah sesi pembeli terbaca; beri waktu sebentar
		const account = peer;
		window.setTimeout(() => window.dispatchEvent(new CustomEvent(STEP_UP_EVENT, { detail: account })), 800);
		return true;
	}
}

/** Buka diam-diam akun pembeli yang terintegrasi dengan sesi yang sedang aktif. true = berhasil. */
export async function openLinkedBuyer(): Promise<boolean> {
	try {
		const data: Integration = await accountApi('integration');
		const peer = data.groups.flatMap((g) => g.members).find((m) => m.type === 'buyer' && !m.current);
		if (!peer) return false;
		await accountApi('switch', { key: peer.key });
		return true;
	} catch {
		return false;
	}
}

/** Pindah ke akun terintegrasi lalu buka dashboard-nya. Admin yang perlu verifikasi → dialog. */
async function openAccount(account: LinkedAccount, proof: { password?: string; idToken?: string } = {}) {
	await accountApi('switch', { key: account.key, ...proof });
	if (account.type !== 'student') setActiveRole(account.type === 'buyer' ? 'buyer' : 'staff');
	window.location.assign(dashboardPath(account));
}
function useOpenAccount() {
	const { toast } = useToast();
	return (account: LinkedAccount) => {
		void openAccount(account).catch((e) => {
			if (e.code === 'STEP_UP_REQUIRED') window.dispatchEvent(new CustomEvent(STEP_UP_EVENT, { detail: account }));
			else toast({ title: e.message, variant: 'destructive' });
		});
	};
}

/** Akun lain dalam grup akun yang sedang dipakai di halaman ini. */
function peersOf(data: Integration | null, as: AccountType) {
	const group = data?.groups.find((g) => g.members.some((m) => m.type === as && m.current));
	return { group, peers: group ? group.members.filter((m) => !(m.type === as && m.current)) : [] };
}

/** Tombol pindah dashboard di menu profil; hanya muncul bila sudah terintegrasi. */
export function LinkedAccountItems({ as }: { as: AccountType }) {
	const data = useIntegration();
	const open = useOpenAccount();
	const { peers } = peersOf(data, as);
	if (!peers.length) return null;
	return (
		<>
			<DropdownMenuSeparator />
			<p className="px-3 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Akun terintegrasi</p>
			{peers.map((p) => (
				<DropdownMenuItem key={p.key} onClick={() => open(p)} className="cursor-pointer gap-2">
					<TypeIcon type={p.type} />
					<span className="min-w-0">
						<span className="block text-sm">{dashboardLabel[p.type]}</span>
						<span className="block truncate text-[11px] text-muted-foreground">
							{accountLabel(p)} · {p.email}
						</span>
					</span>
				</DropdownMenuItem>
			))}
		</>
	);
}

function useGoogleEnabled() {
	return useQuery({ queryKey: ['firebase-config'], queryFn: async () => !!(await fetchFirebaseConfig()), staleTime: 5 * 60_000 }).data;
}

/** Kartu "Integrasi akun" untuk dashboard masing-masing. `as` = jenis akun dashboard tersebut. */
export function IntegrationCard({ as, className }: { as: AccountType; className?: string }) {
	const data = useIntegration();
	const open = useOpenAccount();
	const google = useGoogleEnabled();
	const { toast } = useToast();
	const me = data?.sessions.find((s) => s.type === as);
	const { group, peers } = peersOf(data, as);
	const [adding, setAdding] = useState(false);
	const [type, setType] = useState<'buyer' | 'student'>(as === 'buyer' ? 'student' : 'buyer');
	const [email, setEmail] = useState('');
	const [password, setPassword] = useState('');
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');
	// Grup berisi pengurus hanya boleh ditambah dari dashboard pengurus
	const canAdd = as === 'staff' || !group?.members.some((m) => m.type === 'staff');
	const suggestion = data?.unlinked.find((u) => !(u.type === as) && u.type !== 'staff');

	useEffect(() => {
		if (!adding || !suggestion || email) return;
		setType(suggestion.type as 'buyer' | 'student');
		setEmail(suggestion.email);
	}, [adding, suggestion, email]);

	if (!data || !me) return null;

	const link = async (proof: { email?: string; password?: string; idToken?: string }) => {
		setBusy(true);
		setError('');
		try {
			await accountApi('link', { as, type, ...proof });
			setAdding(false);
			setEmail('');
			setPassword('');
			toast({ title: 'Akun terintegrasi', description: 'Pemberitahuan dikirim ke email akun terkait.' });
			refresh();
		} catch (e: any) {
			setError(e.message);
		} finally {
			setBusy(false);
		}
	};
	const submit = (e: FormEvent) => {
		e.preventDefault();
		void link({ email, password });
	};
	const withGoogle = async () => {
		try {
			await link({ idToken: await getGoogleIdToken() });
		} catch (e: any) {
			if (!(e instanceof GoogleSignInCancelled)) setError(e.message || 'Login Google gagal');
		}
	};
	const unlink = async (a: LinkedAccount) => {
		const self = a.type === as && a.current;
		if (!window.confirm(self ? 'Copot akun ini dari integrasi?' : `Copot akun ${accountLabel(a)} (${a.email}) dari integrasi?`)) return;
		try {
			await accountApi('unlink', { key: a.key });
			toast({ title: 'Integrasi dicopot' });
			refresh();
		} catch (e: any) {
			toast({ title: e.message, variant: 'destructive' });
		}
	};

	return (
		<Card className={className} id="integrasi-akun">
			<CardHeader>
				<CardTitle className="flex items-center gap-2 text-base">
					<Link2 className="h-4 w-4 text-primary" aria-hidden /> Integrasi akun
				</CardTitle>
				<CardDescription>
					Sambungkan akun milik Anda (pembeli, mahasiswa, pengurus) agar bisa berpindah dashboard tanpa keluar. Bisa dicopot kapan saja.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-3">
				{group ? (
					<ul className="space-y-2">
						{group.members.map((m) => (
							<li key={m.key} className="flex flex-wrap items-center gap-3 rounded-lg border border-border p-3">
								<span className="text-primary">
									<TypeIcon type={m.type} />
								</span>
								<span className="min-w-0 flex-[1_1_13rem]">
									<span className="block text-sm font-medium text-foreground">
										{accountLabel(m)}
										{m.type === as && m.current ? <span className="ml-2 text-xs font-normal text-muted-foreground">(sedang dipakai)</span> : null}
									</span>
									<span className="block break-all text-xs text-muted-foreground">{m.email}</span>
								</span>
								{peers.some((p) => p.key === m.key) ? (
									<Button type="button" size="sm" variant="outline" onClick={() => open(m)}>
										<LogIn className="mr-1 h-3.5 w-3.5" /> {dashboardLabel[m.type]}
									</Button>
								) : null}
								{m.type !== 'staff' || as === 'staff' ? (
									<Button type="button" size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => void unlink(m)}>
										<Unlink className="mr-1 h-3.5 w-3.5" /> Copot
									</Button>
								) : null}
							</li>
						))}
					</ul>
				) : (
					<p className="text-sm text-muted-foreground">Belum ada akun yang diintegrasikan.</p>
				)}

				{!canAdd ? null : adding ? (
					<form onSubmit={submit} className="space-y-3 rounded-lg border border-border p-3">
						<div className="flex gap-2" role="radiogroup" aria-label="Jenis akun">
							{(['buyer', 'student'] as const).map((t) => (
								<Button key={t} type="button" size="sm" role="radio" aria-checked={type === t} variant={type === t ? 'default' : 'outline'} onClick={() => setType(t)}>
									{t === 'buyer' ? 'Pembeli' : 'Mahasiswa TI'}
								</Button>
							))}
						</div>
						<div className="space-y-1">
							<Label htmlFor={`int-email-${as}`}>Email akun yang disambungkan</Label>
							<Input id={`int-email-${as}`} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" required />
						</div>
						<div className="space-y-1">
							<Label htmlFor={`int-pw-${as}`}>Password akun tersebut</Label>
							<Input id={`int-pw-${as}`} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="off" required />
						</div>
						{error ? (
							<p role="alert" className="text-sm text-destructive">
								{error}
							</p>
						) : null}
						<div className="flex flex-wrap gap-2">
							<Button type="submit" size="sm" disabled={busy}>
								{busy ? 'Menyambungkan…' : 'Integrasikan'}
							</Button>
							{google ? (
								<Button type="button" size="sm" variant="outline" disabled={busy} onClick={withGoogle}>
									Pakai Google
								</Button>
							) : null}
							<Button type="button" size="sm" variant="ghost" onClick={() => setAdding(false)}>
								Batal
							</Button>
						</div>
					</form>
				) : (
					<Button type="button" size="sm" onClick={() => setAdding(true)}>
						<Link2 className="mr-1 h-3.5 w-3.5" /> Sambungkan akun
					</Button>
				)}
			</CardContent>
		</Card>
	);
}

/** Dialog saat naik ke admin butuh bukti pengurus. Dipasang sekali di App. */
export function AccountStepUpDialog() {
	const [account, setAccount] = useState<LinkedAccount | null>(null);
	const [password, setPassword] = useState('');
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');
	useEffect(() => {
		const on = (e: Event) => {
			setAccount((e as CustomEvent<LinkedAccount>).detail);
			setPassword('');
			setError('');
		};
		window.addEventListener(STEP_UP_EVENT, on);
		return () => window.removeEventListener(STEP_UP_EVENT, on);
	}, []);
	if (!account) return null;
	const go = async (proof: { password?: string; idToken?: string }) => {
		setBusy(true);
		setError('');
		try {
			await openAccount(account, proof);
		} catch (e: any) {
			setError(e.message);
			setBusy(false);
		}
	};
	const withGoogle = async () => {
		try {
			await go({ idToken: await getGoogleIdToken() });
		} catch (e: any) {
			if (!(e instanceof GoogleSignInCancelled)) setError(e.message || 'Login Google gagal');
		}
	};
	return (
		<Dialog open onOpenChange={(o) => !o && setAccount(null)}>
			<DialogContent className="max-w-sm">
				<DialogHeader>
					<DialogTitle>Verifikasi Dashboard Admin</DialogTitle>
					<DialogDescription>Demi keamanan, masukkan password akun pengurus {account.email} atau pakai Google.</DialogDescription>
				</DialogHeader>
				<form
					className="space-y-3"
					onSubmit={(e) => {
						e.preventDefault();
						void go({ password });
					}}>
					<div className="space-y-1">
						<Label htmlFor="step-up-pw">Password pengurus</Label>
						<Input id="step-up-pw" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" autoFocus required />
					</div>
					{error ? (
						<p role="alert" className="text-sm text-destructive">
							{error}
						</p>
					) : null}
					<Button type="submit" className="w-full" disabled={busy}>
						{busy ? 'Memeriksa…' : 'Buka Dashboard Admin'}
					</Button>
					<Button type="button" variant="outline" className="w-full" disabled={busy} onClick={withGoogle}>
						Pakai Google
					</Button>
				</form>
			</DialogContent>
		</Dialog>
	);
}

/** Ajakan kecil saat dua akun atau lebih aktif di perangkat ini tetapi belum terintegrasi. */
export function IntegrationPrompt({ active }: { active: boolean }) {
	const data = useIntegration(active);
	const [hidden, setHidden] = useState(false);
	if (!data || hidden) return null;
	const open = data.unlinked;
	const anyGroup = data.groups.length > 0;
	if (!open.length || (open.length < 2 && !anyGroup)) return null;
	const id = `hmps:integrasi-nanti:${open.map((a) => a.key).sort().join(',')}`;
	if (localStorage.getItem(id)) return null;
	const staff = data.sessions.find((s) => s.type === 'staff');
	const first = staff || data.sessions.find((s) => s.type === 'student') || data.sessions[0];
	const target =
		first.type === 'staff' ? '/dashboard#integrasi-akun' : first.type === 'student' ? '/ruang-mahasiswa/dashboard?tab=akun' : '/toko/akun';
	return (
		<div role="status" className="fixed bottom-4 left-4 z-[60] w-[min(22rem,calc(100vw-2rem))] rounded-xl border border-border bg-card p-4 text-foreground shadow-xl">
			<p className="text-sm font-semibold">Integrasikan akun Anda?</p>
			<p className="mt-1 text-xs text-muted-foreground">
				{open.map((a) => `${accountLabel(a)} (${a.email})`).join(', ')} aktif di perangkat ini dan belum terintegrasi.
			</p>
			<div className="mt-3 flex gap-2">
				<Button size="sm" asChild>
					<a href={target}>Integrasikan</a>
				</Button>
				<Button
					size="sm"
					variant="ghost"
					onClick={() => {
						localStorage.setItem(id, '1');
						setHidden(true);
					}}>
					Nanti
				</Button>
			</div>
		</div>
	);
}
