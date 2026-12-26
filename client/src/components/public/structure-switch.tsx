import { useUiConfig } from '@/revamp/use-ui-config';
import { lazy, Suspense } from 'react';

const Classic = lazy(() => import('@/components/public/structure'));
const Revamp = lazy(() => import('@/revamp/structure'));
const Illustrated = lazy(() => import('@/revamp/world/team'));

const spinner = (
	<div className="flex min-h-96 items-center justify-center py-16" role="status" aria-label="Memuat struktur organisasi">
		<div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
	</div>
);

/** Struktur organisasi sesuai sakelar tampilan dan gaya yang dipilih di dashboard (Ilustrasi dan Kelembagaan). Berkas versi yang tidak dipakai tidak ikut diunduh. */
export default function StructureSwitch({ home = false }: { home?: boolean }) {
	const { isNew, config, isLoading } = useUiConfig();
	if (isLoading) return spinner;
	const View = !isNew ? Classic : config.team.style !== 'classic' ? Illustrated : config.structure.style === 'new' ? Revamp : Classic;
	return <Suspense fallback={spinner}><View home={home} /></Suspense>;
}
