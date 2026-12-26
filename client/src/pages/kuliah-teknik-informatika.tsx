import { applyGuideConfig, buildProdiGuide, PRODI_GUIDE_PATH, type GuideLink } from '@shared/prodi-guide';
import Footer from '@/components/public/footer';
import Navbar from '@/components/public/navbar';
import { PageBreadcrumb } from '@/components/public/page-breadcrumb';
import { softNavigate } from '@/lib/page-transitions';
import { cn } from '@/lib/utils';
import { useQuery } from '@tanstack/react-query';
import {
	Award,
	BookOpen,
	ExternalLink,
	FlaskConical,
	GraduationCap,
	HelpCircle,
	Loader2,
	Sparkles,
	Users,
	Wallet,
	type LucideIcon,
} from 'lucide-react';
import { PageHead } from '@/revamp/archive';
import { useUiConfig } from '@/revamp/use-ui-config';
import { lazy, Suspense, useEffect, useMemo } from 'react';
import { Link } from 'wouter';

const Guide = lazy(() => import('@/revamp/world/guide'));

const H1 = 'Kuliah di Teknik Informatika UIN Malang';
const LINE = 'S1 Teknik Informatika, UIN Maulana Malik Ibrahim Malang. Dirangkum Himatif Encoder dari data situs resmi prodi.';
const TITLE = 'Kuliah di Teknik Informatika UIN Malang: Panduan Calon Mahasiswa | Himatif Encoder';

const BLOCK_ICON: Record<string, LucideIcon> = {
	akreditasi: Award,
	profil: GraduationCap,
	dosen: Users,
	kurikulum: BookOpen,
	lab: FlaskConical,
	beasiswa: Wallet,
	mahasiswa: Sparkles,
	daftar: HelpCircle,
};

function GuideLinkItem({ link }: { link: GuideLink }) {
	const cls =
		'inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-accent hover:text-accent-foreground transition-colors';
	if (link.external) {
		return (
			<a href={link.href} target="_blank" rel="noopener noreferrer" className={cls}>
				{link.label}
				<ExternalLink className="h-3.5 w-3.5 opacity-70" aria-hidden />
			</a>
		);
	}
	return (
		<Link href={link.href} className={cls}>
			{link.label}
		</Link>
	);
}

export default function ProdiGuidePage() {
	const { isNew, config } = useUiConfig();
	const { data: prodi, isLoading } = useQuery<any>({ queryKey: ['/api/prodi'] });
	const { data: communities = [] } = useQuery<{ slug: string; name: string }[]>({ queryKey: ['/api/communities'] });
	const guide = useMemo(() => (prodi ? applyGuideConfig(buildProdiGuide(prodi, communities), config.guide) : null), [prodi, communities, config.guide]);

	useEffect(() => {
		document.title = TITLE;
		const canonical = document.querySelector('link[rel="canonical"]');
		if (canonical) canonical.setAttribute('href', `https://himatif-encoder.com${PRODI_GUIDE_PATH}`);
		const meta = document.querySelector('meta[name="description"]');
		if (meta && guide) meta.setAttribute('content', guide.description);
	}, [guide]);

	const scrollToSection = (sectionId: string) => softNavigate(`/#${sectionId}`);

	return (
		<div className="min-h-screen bg-background relative">
			<Navbar activeSection="prodi" scrollToSection={scrollToSection} />

			{isNew ? (
				<PageHead
					breadcrumb={[{ label: 'Beranda', href: '/' }, { label: 'Prodi', href: '/prodi' }, { label: 'Panduan calon mahasiswa' }]}
					title={config.guide.title || H1}
					line={config.guide.line || LINE}
					scene="guide"
				/>
			) : (
				<>
			<div className="bg-card border-b border-border">
				<div className="max-w-7xl mx-auto px-4 py-3">
					<PageBreadcrumb
						items={[{ label: 'Beranda', href: '/' }, { label: 'Prodi', href: '/prodi' }, { label: 'Panduan calon mahasiswa' }]}
					/>
				</div>
			</div>

			<div className="relative py-14 section-tint-bg overflow-hidden">
				<div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-cyan-500/40 to-transparent" />
				<div className="max-w-5xl mx-auto px-4 text-center">
					<span className="inline-block px-3 py-1 mb-4 text-xs font-semibold tracking-widest rounded-full bg-primary/10 border border-primary/30 text-primary uppercase">
						Panduan calon mahasiswa
					</span>
					<h1 className="text-3xl md:text-4xl font-bold text-foreground mb-2 tracking-tight">
						{config.guide.title || H1}
					</h1>
					<p className="text-base text-muted-foreground max-w-2xl mx-auto">
						{config.guide.line || LINE}
					</p>
					<div className="mx-auto mt-5 w-32 h-px bg-gradient-to-r from-transparent via-primary/60 to-transparent" />
				</div>
				<div className="absolute bottom-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-cyan-500/35 to-transparent" />
			</div>
				</>
			)}

			<main className={isNew ? 'mx-auto max-w-7xl px-4 pb-14 sm:px-6 lg:px-8' : 'max-w-5xl mx-auto px-4 py-10'}>
				{isLoading || !guide ? (
					<div className="py-24 flex justify-center">
						<Loader2 className="h-8 w-8 animate-spin text-primary" />
					</div>
				) : isNew ? (
					<Suspense fallback={<div aria-busy="true" className="min-h-screen" />}><Guide stats={guide.stats} intro={guide.intro} sections={guide.sections} /></Suspense>
				) : (
					<div className="space-y-8 animate-in fade-in-0 duration-300">
						{guide.stats.length > 0 && (
							<dl className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
								{guide.stats.map((st) => (
									<div key={st.label} className="flex flex-col rounded-xl border bg-card p-4 text-center shadow-sm">
										<dt className="order-2 mt-1 text-xs text-muted-foreground">{st.label}</dt>
										<dd className="text-2xl font-bold text-primary">{st.value}</dd>
									</div>
								))}
							</dl>
						)}

						<p className="rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm text-muted-foreground">{guide.intro}</p>

						<div className="grid gap-5 md:grid-cols-2">
							{guide.blocks.map((b) => {
								const Icon = BLOCK_ICON[b.id] || HelpCircle;
								const wide = b.id === 'profil' || b.id === 'daftar' || b.id === 'mahasiswa';
								return (
									<section
										key={b.id}
										className={cn('rounded-xl border bg-card p-6 shadow-sm', wide && 'md:col-span-2')}
										aria-labelledby={`g-${b.id}`}>
										<div className="mb-4 flex items-start gap-3 border-b pb-3">
											<span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
												<Icon className="h-5 w-5" aria-hidden />
											</span>
											<h2 id={`g-${b.id}`} className="text-lg font-bold leading-snug text-foreground">
												{b.heading}
											</h2>
										</div>
										<div className="space-y-3">
											{b.paras.map((p) => (
												<p key={p} className="text-sm leading-relaxed text-foreground/90">
													{p}
												</p>
											))}
											{b.items && b.items.length > 0 && (
												<ul className="flex flex-wrap gap-2 pt-1">
													{b.items.map((it) => (
														<li
															key={it}
															className={cn(
																'rounded-lg border bg-muted/40 px-3 py-1.5 text-sm',
																it.length > 60 && 'basis-full rounded-md leading-relaxed',
															)}>
															{it}
														</li>
													))}
												</ul>
											)}
											{b.links.length > 0 && (
												<div className="flex flex-wrap gap-2 pt-2">
													{b.links.map((l) => (
														<GuideLinkItem key={l.href + l.label} link={l} />
													))}
												</div>
											)}
										</div>
									</section>
								);
							})}
						</div>
					</div>
				)}
			</main>
			<Footer />
		</div>
	);
}
