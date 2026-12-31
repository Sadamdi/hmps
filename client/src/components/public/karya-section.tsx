import { Button } from '@/components/ui/button';
import { PublicSectionHeader } from '@/components/public/section-header';
import { KaryaCardSkeleton, KaryaHomeCard } from '@/components/karya/karya-card';
import { HOME_CARDS, HOME_CARDS_MORE, homeGridClass, HomeMore } from './home-sections/home-grid';
import { KARYA_PATHS, useKaryaConfig, usePublicProjects } from '@/hooks/use-karya';
import { Code2, GraduationCap } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'wouter';

/** Section beranda "Karya Mahasiswa TI": karya terbaru/unggulan dengan kartu dan jumlah yang sama seperti berita dan galeri. Kategorinya ada di halaman Karya. */
export default function KaryaSection() {
	const [showAll, setShowAll] = useState(false);
	const { data: config } = useKaryaConfig();
	const { data, isLoading, isError } = usePublicProjects({ limit: HOME_CARDS_MORE });
	const items = data?.data || [];

	// Fitur dimatikan admin → section tidak dirender sama sekali
	if (config && !config.enabled) return null;
	// Belum ada karya sama sekali → tampilkan hanya ajakan, bukan grid kosong
	const noneYet = !isLoading && !isError && items.length === 0;

	return (
		<section id="karya" className="py-16 bg-background scroll-mt-20">
			<div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
				<PublicSectionHeader
					eyebrow="Karya Mahasiswa"
					title="Karya Mahasiswa TI"
					description="Proyek nyata dari mahasiswa Teknik Informatika UIN Malang. Setiap karya dicek pengurus sebelum tampil."
					icon={<Code2 />}
					campus={{ name: 'desk', side: 'right' }}
				/>

				{!noneYet ? (
					<>
						{isError ? (
							<p className="text-center text-sm text-muted-foreground">Karya belum bisa dimuat. Coba muat ulang halaman.</p>
						) : (
							<div className={homeGridClass(showAll)}>
								{isLoading
									? Array.from({ length: HOME_CARDS }).map((_, i) => <KaryaCardSkeleton key={i} />)
									: items.slice(0, showAll ? HOME_CARDS_MORE : HOME_CARDS).map((p) => <KaryaHomeCard key={p.slug} item={p} />)}
							</div>
						)}
						<HomeMore total={items.length} expanded={showAll} onToggle={() => setShowAll(!showAll)} allHref={KARYA_PATHS.index} allLabel="Semua karya" />
					</>
				) : null}

				<div className="mt-10 flex flex-col items-start justify-between gap-5 rounded-xl border border-border bg-card p-6 sm:flex-row sm:items-center sm:p-8">
					<div className="flex gap-4">
						<span className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary sm:inline-flex">
							<GraduationCap className="h-6 w-6" aria-hidden />
						</span>
						<div>
							<h3 className="text-lg font-semibold text-foreground">Mahasiswa TI? Pajang karyamu di sini.</h3>
							<p className="mt-1 text-sm text-muted-foreground">
								Masuk pakai email kampus <code className="rounded bg-muted px-1 text-primary">NIM@student.uin-malang.ac.id</code>, isi profil,
								tambahkan proyek dari GitHub, YouTube, atau Google Drive.
							</p>
						</div>
					</div>
					<Button asChild className="shrink-0 bg-gradient-to-r from-blue-500 to-cyan-500 text-white hover:opacity-90">
						<Link href={config?.registrationOpen === false ? '/login' : KARYA_PATHS.register}>
							{config?.registrationOpen === false ? 'Masuk mahasiswa' : 'Daftar dengan email UIN'}
						</Link>
					</Button>
				</div>
			</div>
		</section>
	);
}
