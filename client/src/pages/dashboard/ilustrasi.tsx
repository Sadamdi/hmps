import DashboardLayout from '@/components/dashboard/dashboard-layout';
import { useAuth } from '@/lib/auth';
import { useTenant } from '@/lib/tenant-context';
import { cn } from '@/lib/utils';
import RevampStyles from '@/revamp/styles';
import { useUiConfig } from '@/revamp/use-ui-config';
import { ArtEditor } from '@/revamp/world/art-editors';
import { POSE_IMAGE } from '@/revamp/world/poses';
import { useSky } from '@/revamp/world/sky';
import { stripImage } from '@/revamp/world/strip';
import { ART_SECTIONS, isArtSection, UI_SECTION_PERMISSION, type ArtSection } from '@shared/ui-config';
import { buildSimpleEncoPageData } from '@shared/dashboard-enco-context';
import { PAGE_ART, type PageArt, type Place, type Pose } from '@shared/world';
import { useEffect, useMemo, useRef, useState } from 'react';

const TITLE: Record<ArtSection, string> = { seasons: 'Tema musiman', opening: 'Pembuka situs', sky: 'Suasana', guide: 'Isi panduan calon mahasiswa', emblem: 'Lambang', history: 'Sejarah', vision: 'Visi dan misi', team: 'Pengurus', ...PAGE_ART };
const COVER: Record<'seasons' | 'opening' | 'sky' | 'emblem' | 'history' | 'vision' | 'team' | 'guide', [Place, Exclude<Pose, 'none'>]> = {
	seasons: ['path', 'cheer'],
	opening: ['rektorat', 'cheer'],
	sky: ['garden', 'wave'],
	guide: ['gate', 'study'],
	emblem: ['flags', 'point'],
	history: ['villa', 'wave'],
	vision: ['hall', 'cheer'],
	team: ['rektorat', 'salute'],
};
const GROUPS: [string, (s: ArtSection) => boolean][] = [
	['Isi halaman', (s) => !s.startsWith('page_')],
	['Kepala halaman', (s) => s.startsWith('page_')],
];
/** Halaman yang tidak ada di situs komunitas */
const MAIN_ONLY: ArtSection[] = ['opening', 'guide', 'page_guide', 'page_works', 'page_prodi', 'page_communities', 'page_instagram', 'page_youtube'];

export default function DashboardIlustrasi() {
	const { hasSpecificPermission } = useAuth();
	const { isTenant } = useTenant();
	const { night, sky } = useSky();
	const { config, isNew, isLoading } = useUiConfig();
	const editor = useRef<HTMLDivElement>(null);
	const allowed = useMemo(
		() => ART_SECTIONS.filter((s) => !(isTenant && MAIN_ONLY.includes(s)) && UI_SECTION_PERMISSION[s].some(hasSpecificPermission)),
		[hasSpecificPermission, isTenant],
	);
	const [picked, setPicked] = useState(() => new URLSearchParams(window.location.search).get('bagian') || '');
	const active = isArtSection(picked) && allowed.includes(picked) ? picked : allowed[0];
	const pageData = useMemo(() => buildSimpleEncoPageData('ilustrasi', 'ilustrasi.main', 'Atur ilustrasi halaman publik dan unggah gambarnya.', { section: active }), [active]);
	useEffect(() => {
		if (!active) return;
		const url = new URL(window.location.href);
		url.searchParams.set('bagian', active);
		window.history.replaceState(window.history.state, '', url);
	}, [active]);

	const cover = (s: ArtSection) => {
		const [place, pose, image] = s in COVER ? [...COVER[s as keyof typeof COVER], ''] : [config[s as PageArt].place, config[s as PageArt].enco === 'off' ? 'none' : config[s as PageArt].pose, config[s as PageArt].image];
		return (
			<span className={cn('relative block h-20 overflow-hidden bg-[image:var(--sky)]', sky)}>
				<img src={image || stripImage(place as Place, night)} alt="" loading="lazy" className="w-graded h-full w-full object-cover object-bottom" />
				{!image && pose !== 'none' ? <img src={POSE_IMAGE[pose as Exclude<Pose, 'none'>]} alt="" loading="lazy" className="absolute bottom-0 right-1 h-12 w-auto" /> : null}
			</span>
		);
	};

	return (
		<DashboardLayout title="Ilustrasi" pageContextExtra={{ pageData }}>
			<RevampStyles />
			<div className="space-y-6">
				<div>
					<h1 className="text-2xl font-bold">Ilustrasi</h1>
					<p className="mt-1 text-sm text-muted-foreground">Pilih gambar yang mau diatur. Perubahan baru tampil di situs setelah disimpan.</p>
				</div>
				{!isNew && !isLoading ? <p role="status" className="rounded-lg border border-amber-500/50 bg-amber-500/10 px-4 py-3 text-sm">Situs sedang memakai tampilan lama, jadi ilustrasi belum terlihat pengunjung. Gantinya di Settings, tab Tampilan.</p> : null}
				{isLoading ? (
					<div aria-busy="true" className="h-64 animate-pulse rounded-xl bg-muted" />
				) : !active ? (
					<p className="rounded-xl border p-8 text-center text-muted-foreground">Akun ini belum punya izin mengatur ilustrasi. Minta izin "Kelola Ilustrasi" ke Owner atau Admin.</p>
				) : (
					<>
						{GROUPS.map(([label, match]) => {
							const list = allowed.filter(match);
							return list.length ? (
								<section key={label} aria-label={label}>
									<h2 className="mb-2 text-sm font-semibold text-muted-foreground">{label}</h2>
									<div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
										{list.map((s) => (
											<button
												key={s}
												type="button"
												aria-pressed={s === active}
												onClick={() => {
													setPicked(s);
													requestAnimationFrame(() => editor.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
												}}
												className={cn('overflow-hidden rounded-xl border-2 bg-card text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', s === active ? 'border-primary' : 'border-border hover:border-input')}>
												{cover(s)}
												<span className={cn('block px-3 py-2 text-[15px] font-semibold', s === active && 'text-primary')}>{TITLE[s]}</span>
											</button>
										))}
									</div>
								</section>
							) : null;
						})}
						<div ref={editor} className="scroll-mt-20 space-y-4"><ArtEditor section={active} /></div>
					</>
				)}
			</div>
		</DashboardLayout>
	);
}
