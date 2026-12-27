import { LinkedAccountItems, useIntegration } from '@/components/account/integration';
import { useStudent } from '@/hooks/use-karya';
import { useTapMenu } from '@/hooks/use-tap-menu';
import { useState } from 'react';
import { Link } from 'wouter';
import { GraduationCap, LogOut, Loader2, ShieldCheck, UserRound } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { buyerApi, refreshBuyerQueries, switchToStaff, useBuyer, useStorePaths } from '@/hooks/use-buyer';
import { useToast } from '@/hooks/use-toast';
import { setActiveRole } from '@/lib/active-role';
import { useAuth } from '@/lib/auth';
import { LINK_STAFF_EVENT } from '@/components/auth/link-staff-dialog';
import { apiErrorText } from '@/lib/queryClient';

/**
 * Menu akun pembeli di navbar (menggantikan tombol Login saat pembeli sudah masuk):
 * akun saya, pindah ke pengurus (bila email-nya juga pengurus), keluar.
 */
export function BuyerNavMenu({ variant, open: openFromNav, onOpenChange }: { variant: 'desktop' | 'icon' | 'row'; /** Di menu HP, navbar yang memegang status bukanya */ open?: boolean; onOpenChange?: (open: boolean) => void }) {
	const { buyer } = useBuyer();
	const { student } = useStudent();
	const { user: staffUser } = useAuth();
	const { accountHref } = useStorePaths();
	const { toast } = useToast();
	const [busy, setBusy] = useState(false);
	const [ownOpen, setOwnOpen] = useState(false);
	const open = openFromNav ?? ownOpen;
	const setOpen = onOpenChange ?? setOwnOpen;
	const tap = useTapMenu(open, setOpen);
	// Yang sudah terintegrasi tampil di daftar "Akun terintegrasi"; jangan dobel
	const linkedTypes = useIntegration(!!buyer)?.groups.find((g) => g.members.some((m) => m.type === 'buyer' && m.current))?.members.map((m) => m.type) || [];
	const hasLinkedStaff = linkedTypes.includes('staff');
	const hasLinkedStudent = linkedTypes.includes('student');
	if (!buyer) return null;
	const firstName = (buyer.name || buyer.email || '').split(/[\s@]/)[0] || 'Akun';

	const toStaff = async () => {
		setBusy(true);
		try {
			// Sesi pengurus masih aktif → cukup pindah peran; kalau tidak, minta sesi pengurus dari sesi pembeli
			if (staffUser) {
				setActiveRole('staff');
				const slug = (staffUser as any).tenantSlug as string | undefined;
				window.location.assign(slug ? `/${slug}/dashboard` : '/dashboard');
				return;
			}
			await switchToStaff();
		} catch (e) {
			toast({ title: apiErrorText(e, 'Gagal masuk sebagai pengurus'), variant: 'destructive' });
			setBusy(false);
		}
	};
	const logout = async () => {
		setBusy(true);
		try {
			await buyerApi('POST', '/logout');
		} catch {
			/* sesi sudah berakhir */
		}
		setActiveRole('staff');
		refreshBuyerQueries();
		window.location.reload();
	};

	return (
		<DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
			<DropdownMenuTrigger asChild {...tap}>
				{variant === 'row' ? (
					<button type="button" className="ui-pub-row is-main">
						<UserRound aria-hidden className="h-[18px] w-[18px]" />
						<span className="truncate">{firstName}</span>
					</button>
				) : variant === 'desktop' ? (
					<button
						type="button"
						className="inline-flex items-center gap-1.5 px-4 py-1.5 text-sm font-semibold rounded-lg bg-gradient-to-r from-blue-500 to-cyan-500 text-white shadow-[0_2px_10px_rgba(37,99,235,0.3)] hover:shadow-[0_2px_16px_rgba(37,99,235,0.45)] hover:scale-[1.03] transition-all duration-200">
						{busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserRound className="h-3.5 w-3.5" />}
						{firstName}
					</button>
				) : (
					<button
						type="button"
						aria-label="Akun saya"
						className="relative w-10 h-10 flex items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-cyan-500 text-white shadow-[0_2px_8px_rgba(37,99,235,0.4)] hover:scale-105 transition-all duration-200">
						<UserRound className="h-4 w-4" />
					</button>
				)}
			</DropdownMenuTrigger>
			<DropdownMenuContent
				align="end"
				{...(variant === 'icon' ? { side: 'left' as const, sideOffset: 10, collisionPadding: 8 } : variant === 'row' ? { side: 'top' as const } : {})}
				className={variant === 'icon' ? 'z-[60] max-h-[70dvh] w-[min(16rem,var(--radix-dropdown-menu-content-available-width))] overflow-y-auto overscroll-contain border-border bg-card text-foreground' : variant === 'row' ? 'z-[80] max-h-[65dvh] w-64 overflow-y-auto border-border bg-card text-foreground' : 'z-50 w-60 border-border bg-card text-foreground'}>
				<div className="px-3 py-2">
					<p className="text-sm font-medium truncate">{buyer.name || firstName}</p>
					<p className="text-xs text-muted-foreground truncate">{buyer.email}</p>
					<p className="text-[11px] text-muted-foreground mt-0.5">Akun pembeli</p>
				</div>
				<DropdownMenuSeparator />
				<DropdownMenuItem asChild>
					<Link href={accountHref} className="cursor-pointer">
						<UserRound className="mr-2 h-4 w-4" />
						Akun & pesanan saya
					</Link>
				</DropdownMenuItem>
				{student && !hasLinkedStudent ? (
					<DropdownMenuItem asChild>
						<Link href="/ruang-mahasiswa/dashboard" className="cursor-pointer">
							<GraduationCap className="mr-2 h-4 w-4" />
							Ruang Mahasiswa (Karya TI)
						</Link>
					</DropdownMenuItem>
				) : null}
				{(buyer.alsoStaff || !!staffUser) && !hasLinkedStaff && (
					<DropdownMenuItem onClick={toStaff} disabled={busy} className="cursor-pointer">
						<ShieldCheck className="mr-2 h-4 w-4" />
						Masuk sebagai pengurus
					</DropdownMenuItem>
				)}
				<LinkedAccountItems as="buyer" />
				<DropdownMenuSeparator />
				<DropdownMenuItem onClick={logout} disabled={busy} className="cursor-pointer text-red-500 focus:text-red-500">
					<LogOut className="mr-2 h-4 w-4" />
					Keluar akun pembeli
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

/** Dipakai menu pengurus: pindah ke akun pembeli (dibuat otomatis bila belum ada). */
export function useSwitchToBuyer() {
	const { buyer } = useBuyer();
	const { accountHref } = useStorePaths();
	const { toast } = useToast();
	return async () => {
		try {
			if (!buyer) {
				// Sudah tertaut → langsung masuk; belum → verifikasi OTP email pengurus (dialog)
				const r = await fetch('/api/buyer/from-staff', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: '{}' });
				const j: any = await r.json().catch(() => ({}));
				if (r.status === 409 && j?.error?.code === 'LINK_REQUIRED') {
					window.dispatchEvent(new Event(LINK_STAFF_EVENT));
					return;
				}
				if (!r.ok) throw new Error(j?.message || 'Gagal membuka akun pembeli');
				refreshBuyerQueries();
			}
			setActiveRole('buyer');
			window.location.assign(accountHref);
		} catch (e) {
			toast({ title: apiErrorText(e, 'Gagal membuka akun pembeli'), variant: 'destructive' });
		}
	};
}
