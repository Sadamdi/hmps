import { LinkedAccountItems } from '@/components/account/integration';
import { KaryaAvatar } from '@/components/karya/karya-card';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useBuyer, useStorePaths } from '@/hooks/use-buyer';
import { KARYA_PATHS, karyaApi, useStudent } from '@/hooks/use-karya';
import { queryClient } from '@/lib/queryClient';
import { ExternalLink, FolderKanban, LogOut, ShieldCheck, ShoppingBag, UserRound } from 'lucide-react';
import { useTapMenu } from '@/hooks/use-tap-menu';
import { useState } from 'react';
import { Link } from 'wouter';

/** Menu profil mahasiswa (Karya TI) di kanan atas navbar — setara menu akun pembeli. */
export function StudentNavMenu({ variant, open: openFromNav, onOpenChange }: { variant: 'desktop' | 'icon' | 'row'; /** Di menu HP, navbar yang memegang status bukanya */ open?: boolean; onOpenChange?: (open: boolean) => void }) {
	const { student } = useStudent();
	const { buyer } = useBuyer();
	const { accountHref } = useStorePaths();
	const [busy, setBusy] = useState(false);
	const [ownOpen, setOwnOpen] = useState(false);
	const open = openFromNav ?? ownOpen;
	const setOpen = onOpenChange ?? setOwnOpen;
	const tap = useTapMenu(open, setOpen);
	if (!student) return null;
	const firstName = (student.name || student.email).split(/[\s@]/)[0] || 'Akun';

	const logout = async () => {
		setBusy(true);
		await karyaApi('POST', '/auth/logout').catch(() => null);
		queryClient.setQueryData(['karya-me'], null);
		window.location.assign('/');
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
						className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-blue-500 to-cyan-500 px-3 py-1.5 text-sm font-semibold text-white shadow-[0_2px_10px_rgba(37,99,235,0.3)] transition-all duration-200 hover:scale-[1.03]">
						<KaryaAvatar name={student.name} url={student.avatarUrl} className="h-6 w-6 text-[10px]" />
						{firstName}
					</button>
				) : (
					<button
						type="button"
						aria-label="Akun mahasiswa"
						className="relative flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-blue-500 to-cyan-500 text-white shadow-[0_2px_8px_rgba(37,99,235,0.4)] transition-all duration-200 hover:scale-105">
						<KaryaAvatar name={student.name} url={student.avatarUrl} className="h-8 w-8 text-xs" />
					</button>
				)}
			</DropdownMenuTrigger>
			<DropdownMenuContent
				align="end"
				{...(variant === 'icon' ? { side: 'left' as const, sideOffset: 10, collisionPadding: 8 } : variant === 'row' ? { side: 'top' as const } : {})}
				className={variant === 'icon' ? 'z-[60] max-h-[70dvh] w-[min(16rem,var(--radix-dropdown-menu-content-available-width))] overflow-y-auto overscroll-contain border-border bg-card text-foreground' : variant === 'row' ? 'z-[80] max-h-[65dvh] w-64 overflow-y-auto border-border bg-card text-foreground' : 'z-50 w-64 border-border bg-card text-foreground'}>
				<div className="px-3 py-2">
					<p className="truncate text-sm font-medium">{student.name || firstName}</p>
					<p className="truncate text-xs text-muted-foreground">{student.email}</p>
					<p className="mt-0.5 text-[11px] text-muted-foreground">Akun Mahasiswa TI{student.emailVerified ? '' : ' · belum aktivasi'}</p>
				</div>
				<DropdownMenuSeparator />
				<DropdownMenuItem asChild>
					<Link href={KARYA_PATHS.dashboard} className="cursor-pointer">
						<FolderKanban className="mr-2 h-4 w-4" /> Karya saya
					</Link>
				</DropdownMenuItem>
				<DropdownMenuItem asChild>
					<Link href={KARYA_PATHS.student(student.username)} className="cursor-pointer">
						<ExternalLink className="mr-2 h-4 w-4" /> Profil publik
					</Link>
				</DropdownMenuItem>
				<DropdownMenuItem asChild>
					<Link href={`${KARYA_PATHS.dashboard}?tab=profil`} className="cursor-pointer">
						<UserRound className="mr-2 h-4 w-4" /> Edit profil
					</Link>
				</DropdownMenuItem>
				<DropdownMenuItem asChild>
					<Link href={`${KARYA_PATHS.dashboard}?tab=akun`} className="cursor-pointer">
						<ShieldCheck className="mr-2 h-4 w-4" /> Akun & keamanan
					</Link>
				</DropdownMenuItem>
				{buyer ? (
					<DropdownMenuItem asChild>
						<Link href={accountHref} className="cursor-pointer">
							<ShoppingBag className="mr-2 h-4 w-4" /> Akun toko (pembeli)
						</Link>
					</DropdownMenuItem>
				) : null}
				<LinkedAccountItems as="student" />
				<DropdownMenuSeparator />
				<DropdownMenuItem onClick={logout} disabled={busy} className="cursor-pointer text-red-500 focus:text-red-500">
					<LogOut className="mr-2 h-4 w-4" /> Keluar akun mahasiswa
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
