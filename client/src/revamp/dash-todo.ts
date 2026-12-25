import { useAuth } from '@/lib/auth';
import type { DashboardTodoItem, DashboardTodoKey } from '@shared/dashboard-todo';
import { useQuery } from '@tanstack/react-query';
import { Bug, Code2, Link2, MessageCircle, MessageSquareText, Wallet, type LucideIcon } from 'lucide-react';

/** Kalimat, tombol, dan tujuan tiap jenis pekerjaan. */
export const TODO_META: Record<DashboardTodoKey, { unit: string; text: string; action: string; href: string; menu: string; icon: LucideIcon }> = {
	karya: { unit: 'karya', text: 'karya menunggu ditinjau', action: 'Tinjau karya', href: '/dashboard/karya', menu: '/dashboard/karya', icon: Code2 },
	payment: { unit: 'bukti bayar', text: 'bukti bayar perlu dicek', action: 'Cek bukti bayar', href: '/dashboard/toko?tab=orders', menu: '/dashboard/toko', icon: Wallet },
	chat: { unit: 'chat toko', text: 'chat toko belum dibaca', action: 'Buka chat', href: '/dashboard/toko?tab=chat', menu: '/dashboard/toko', icon: MessageCircle },
	feedback: { unit: 'feedback', text: 'feedback belum dibalas', action: 'Balas feedback', href: '/dashboard/feedback', menu: '/dashboard/feedback', icon: MessageSquareText },
	bug: { unit: 'laporan bug', text: 'laporan bug terbuka', action: 'Buka laporan bug', href: '/dashboard/feedback?tab=bugs', menu: '/dashboard/feedback', icon: Bug },
	shortlink: { unit: 'shortlink', text: 'shortlink menunggu persetujuan', action: 'Tinjau shortlink', href: '/dashboard/karya', menu: '/dashboard/karya', icon: Link2 },
};

const ORDER = Object.keys(TODO_META) as DashboardTodoKey[];

export function useDashboardTodo() {
	const { hasSpecificPermission } = useAuth();
	return useQuery({
		queryKey: ['/api/dashboard/todo'],
		queryFn: async () => {
			const res = await fetch('/api/dashboard/todo', { credentials: 'include' });
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			const items: DashboardTodoItem[] = (await res.json()).data ?? [];
			return items.filter((i) => TODO_META[i.key]).sort((a, b) => ORDER.indexOf(a.key) - ORDER.indexOf(b.key));
		},
		enabled: hasSpecificPermission('dashboard.view'),
		staleTime: 30_000,
		refetchInterval: 60_000,
		refetchIntervalInBackground: false,
	});
}

/** "3 karya, 2 bukti bayar, dan 1 feedback"; lebih dari tiga jenis: "3 karya, 2 bukti bayar, dan 4 hal lain" */
export function todoSentence(items: DashboardTodoItem[]) {
	const parts = items.map((i) => `${i.count.toLocaleString('id-ID')} ${TODO_META[i.key].unit}`);
	if (parts.length > 3) {
		const rest = items.slice(2).reduce((n, i) => n + i.count, 0);
		parts.splice(2, parts.length, `${rest.toLocaleString('id-ID')} hal lain`);
	}
	if (parts.length < 3) return parts.join(' dan ');
	return `${parts.slice(0, -1).join(', ')}, dan ${parts[parts.length - 1]}`;
}
