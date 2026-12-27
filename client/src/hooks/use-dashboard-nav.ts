import { useAuth } from '@/lib/auth';
import { ART_SECTIONS, UI_SECTION_PERMISSION } from '@shared/ui-config';
import { useApiUrl, useTenant } from '@/lib/tenant-context';
import { useQuery } from '@tanstack/react-query';
import {
	BookOpen,
	Building2,
	Calendar,
	Code2,
	FileText,
	Image,
	Info,
	KeyRound,
	LayoutDashboard,
	MessageSquareText,
	Palette,
	Settings,
	Shield,
	ShoppingBag,
	Trash2,
	UserCog,
	type LucideIcon,
} from 'lucide-react';
import { useLocation } from 'wouter';

export type DashboardNavGroup = 'utama' | 'konten' | 'organisasi' | 'layanan' | 'sistem';

interface NavEntry {
	label: string;
	icon: LucideIcon;
	href: string;
	group: DashboardNavGroup;
	/** Cukup salah satu; kosong = semua pengguna yang sudah masuk. */
	anyOf?: string[];
	/** Tidak ada di dashboard komunitas. */
	mainOnly?: boolean;
}

export type DashboardNavItem = NavEntry & { active: boolean };

/** Sama dengan izin di server/services/recycle-bin.ts */
const RECYCLE_PERMISSIONS = [...['berita', 'library', 'events'].flatMap((m) => ['delete', 'delete_others', 'edit', 'edit_others'].map((a) => `${m}.${a}`)), 'karya.manage', 'events.years_admin', 'organization.manage_members', 'organization.manage_periods'];

const NAV: NavEntry[] = [
	{ label: 'Dashboard', icon: LayoutDashboard, href: '/dashboard', group: 'utama', anyOf: ['dashboard.view'] },
	{ label: 'Berita', icon: FileText, href: '/dashboard/berita', group: 'konten', anyOf: ['berita.view', 'berita.view_others', 'berita.edit', 'berita.create'] },
	{ label: 'Galeri', icon: Image, href: '/dashboard/library', group: 'konten', anyOf: ['library.view', 'library.view_others', 'library.edit', 'library.create'] },
	{ label: 'Profil', icon: Info, href: '/dashboard/profil', group: 'organisasi', anyOf: ['profil.view', 'profil.edit'] },
	{ label: 'Kelembagaan', icon: Building2, href: '/dashboard/kelembagaan', group: 'organisasi', anyOf: ['kelembagaan.view', 'kelembagaan.edit'] },
	{ label: 'Ilustrasi', icon: Palette, href: '/dashboard/ilustrasi', group: 'konten', anyOf: Array.from(new Set(ART_SECTIONS.flatMap((s) => [...UI_SECTION_PERMISSION[s]]))) },
	{ label: 'Prodi', icon: BookOpen, href: '/dashboard/prodi', group: 'organisasi', anyOf: ['prodi.view', 'prodi.edit'], mainOnly: true },
	{ label: 'Events', icon: Calendar, href: '/dashboard/events', group: 'konten', anyOf: ['events.view'] },
	{ label: 'Feedback', icon: MessageSquareText, href: '/dashboard/feedback', group: 'layanan', anyOf: ['feedback.view', 'feedback.manage'] },
	{ label: 'Karya Mahasiswa', icon: Code2, href: '/dashboard/karya', group: 'konten', anyOf: ['karya.view', 'karya.manage'], mainOnly: true },
	{ label: 'Toko', icon: ShoppingBag, href: '/dashboard/toko', group: 'layanan', anyOf: ['toko.view', 'toko.manage'] },
	{ label: 'User Management', icon: UserCog, href: '/dashboard/users', group: 'sistem', anyOf: ['users.view', 'users.view_others', 'users.edit', 'users.create'] },
	{ label: 'Role Management', icon: Shield, href: '/dashboard/roles', group: 'sistem', anyOf: ['roles.view', 'roles.edit', 'roles.create'] },
	{ label: 'Registration', icon: KeyRound, href: '/dashboard/registration', group: 'sistem', anyOf: ['registration.view', 'registration.manage'], mainOnly: true },
	{ label: 'Sampah', icon: Trash2, href: '/dashboard/sampah', group: 'sistem', anyOf: RECYCLE_PERMISSIONS },
	// Settings selalu terbuka: tiap pengguna minimal bisa mengubah profilnya sendiri
	{ label: 'Settings', icon: Settings, href: '/dashboard/settings', group: 'sistem' },
];

/** Menu dashboard yang boleh dibuka pengguna ini; dipakai rangka lama dan baru. */
export function useDashboardNav(): DashboardNavItem[] {
	const [location] = useLocation();
	const { user, hasSpecificPermission } = useAuth();
	const { isTenant } = useTenant();
	const storeAccessUrl = useApiUrl('/store/admin/access-summary');
	const { data: storeAccess } = useQuery<{ canOpenDashboard?: boolean }>({
		queryKey: [storeAccessUrl],
		queryFn: async () => {
			const r = await fetch(storeAccessUrl, { credentials: 'include' });
			return r.ok ? r.json() : { canOpenDashboard: false };
		},
		enabled: !!user,
		staleTime: 30_000,
	});

	return NAV.filter((item) => {
		if (isTenant && item.mainOnly) return false;
		// Pengurus tanpa izin toko tetap bisa membuka toko bila ada produk yang dibagikan kepadanya
		if (item.href === '/dashboard/toko' && storeAccess?.canOpenDashboard) return true;
		return !item.anyOf || item.anyOf.some((p) => hasSpecificPermission(p));
	}).map((item) => ({
		...item,
		active: item.href === '/dashboard' ? location === item.href : location.startsWith(item.href),
	}));
}
