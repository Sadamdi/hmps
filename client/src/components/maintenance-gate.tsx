import { useAuth } from '@/lib/auth';
import { useTenant } from '@/lib/tenant-context';
import { useQuery } from '@tanstack/react-query';
import { lazy, Suspense, type ReactNode } from 'react';

const MaintenanceMode = lazy(() => import('./maintenance-mode'));

/** Tetap terbuka selama mode maintenance: jalan masuk pengurus. */
const STAFF_PATHS = /^\/(dashboard|login|register|forgot-password|error)(\/|$)/;

/**
 * Mode maintenance menutup semua halaman publik untuk pengunjung. Pengurus yang sudah masuk tetap melihat situsnya
 * dengan penanda di bawah, dan bisa membuka pratinjaunya lewat `?pratinjau=maintenance`.
 */
export function MaintenanceGate({ path, children }: { path: string; children: ReactNode }) {
	const { user, isLoading } = useAuth();
	const { basePath } = useTenant();
	const { data } = useQuery<{ maintenanceMode?: boolean }>({ queryKey: ['/api/settings'], staleTime: 5 * 60 * 1000 });
	const local = basePath && path.startsWith(basePath) ? path.slice(basePath.length) || '/' : path;
	const preview = !!user && new URLSearchParams(window.location.search).get('pratinjau') === 'maintenance';

	if (preview || (data?.maintenanceMode && !user && !STAFF_PATHS.test(local))) {
		// Belum tahu pengunjung atau pengurus: jangan menampilkan halaman yang salah sekejap
		if (isLoading) return null;
		return (
			<Suspense fallback={null}>
				<MaintenanceMode preview={preview} />
			</Suspense>
		);
	}
	return (
		<>
			{children}
			{data?.maintenanceMode && user && !local.startsWith('/dashboard') ? (
				<div role="status" className="fixed bottom-3 left-1/2 z-[60] flex w-max max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-3 rounded-xl bg-amber-300 py-1 pl-4 pr-1 text-sm font-semibold text-slate-950 shadow-lg">
					Mode maintenance menyala
					<a href="?pratinjau=maintenance" className="flex min-h-11 items-center rounded-lg px-3 underline underline-offset-4">
						Lihat halamannya
					</a>
				</div>
			) : null}
		</>
	);
}
