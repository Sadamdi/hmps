import { useUiConfig } from '@/revamp/use-ui-config';
import { useStudentGate } from '@/components/karya/student-access-gate';
import { ContentSkeleton } from '@/components/ui/content-skeleton';
import { KaryaPublicLayout } from '@/components/karya/karya-public-layout';
import { Button } from '@/components/ui/button';
import { KARYA_PATHS, useProjectPreview, useStudent } from '@/hooks/use-karya';
import { Link, useLocation, useParams } from 'wouter';
import { KaryaDetailView } from './[slug]';

/** Pratinjau karya sendiri (privat / menunggu review) dengan tampilan sama seperti publik. Hanya pemilik, noindex. */
export default function KaryaPreviewPage() {
	const { id = '' } = useParams<{ id: string }>();
	const { isNew } = useUiConfig();
		const { student, loading } = useStudent();
	const { data: p, isLoading } = useProjectPreview(student ? id : '');

	// Belum punya sesi mahasiswa: tamu ke login; pembeli mendapat layar aktivasi/penjelasan (tidak berputar ke login)
	const gate = useStudentGate(!loading && !student, KARYA_PATHS.preview(id));

	if (gate) return gate;

	return (
		<KaryaPublicLayout
			noindex
			title="Pratinjau karya | Karya TI"
			breadcrumb={[
				{ label: 'Beranda', href: '/' },
				{ label: 'Ruang Mahasiswa', href: KARYA_PATHS.home },
				{ label: 'Dashboard', href: KARYA_PATHS.dashboard },
				{ label: 'Pratinjau karya' },
			]}>
			{loading || isLoading ? (
				<div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
<ContentSkeleton variant="detail" />
</div>
			) : !p ? (
				<div className="py-24 text-center text-muted-foreground">Karya tidak ditemukan.</div>
			) : (
				<>
					<div className={`mx-auto flex flex-wrap gap-2 px-4 pt-6 sm:px-6 lg:px-8 ${isNew ? 'max-w-7xl' : 'max-w-6xl'}`}>
						<Button asChild variant="outline" size="sm">
							<Link href={KARYA_PATHS.editProject(id)}>Kembali ke editor</Link>
						</Button>
						<Button asChild variant="ghost" size="sm">
							<Link href={KARYA_PATHS.dashboard}>Karya saya</Link>
						</Button>
					</div>
					<KaryaDetailView p={p} />
				</>
			)}
		</KaryaPublicLayout>
	);
}
