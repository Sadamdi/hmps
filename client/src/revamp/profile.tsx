import { AboutVideoEmbed } from '@/components/public/about-video-embed';
import { usePublicBrand } from '@/hooks/use-public-brand';
import { safeHtml } from '@/lib/safe-html';
import { thumb } from '@/lib/thumb';
import { cn } from '@/lib/utils';
import { parseGoogleDriveFileId, parseYouTubeVideoId } from '@/lib/youtube-embed';
import type { AboutPageLambangItem, AboutPageTrackRecordItem } from '@shared/schema';
import type { UiConfig } from '@shared/ui-config';
import { lazy, Suspense, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { useUiConfig } from './use-ui-config';

const HistorySection = lazy(() => import('./world/sections').then((m) => ({ default: m.HistorySection })));
const EmblemSection = lazy(() => import('./world/sections').then((m) => ({ default: m.EmblemSection })));

export interface ProfileSettings {
	aboutUs?: string;
	aboutVideoUrl?: string;
	aboutVideoGdriveUrl?: string;
	aboutPageTrackRecord?: AboutPageTrackRecordItem[];
	aboutPageLambang?: AboutPageLambangItem[];
}

type ProfileConfig = UiConfig['profile'];

function Section({ id, eyebrow, title, children }: { id?: string; eyebrow: string; title: string; children: ReactNode }) {
	return (
		<section id={id} className="scroll-mt-20 py-14 sm:py-20">
			<div className="mx-auto max-w-6xl px-4 sm:px-6">
				<p className="mb-2 text-sm font-semibold text-primary">{eyebrow}</p>
				<h2 className="mb-6 text-2xl font-bold text-foreground sm:mb-8 sm:text-4xl">{title}</h2>
				{children}
			</div>
		</section>
	);
}

/** Tandai divisi yang belum pernah ada pada tahun-tahun sebelumnya. */
export function withNewDivisions(rows: AboutPageTrackRecordItem[]) {
	const seen = new Set<string>();
	return [...rows]
		.sort((a, b) => parseInt(a.year, 10) - parseInt(b.year, 10))
		.map((row, i) => {
			const divisions = (row.divisions || []).map((name) => ({ name, isNew: i > 0 && !seen.has(name.toLowerCase()) }));
			divisions.forEach((d) => seen.add(d.name.toLowerCase()));
			return { ...row, divisions };
		});
}

function History({ rows, config }: { rows: AboutPageTrackRecordItem[]; config: ProfileConfig }) {
	const items = useMemo(() => {
		const list = withNewDivisions(rows);
		return config.historyOrder === 'newest' ? list.reverse() : list;
	}, [rows, config.historyOrder]);
	const anyNew = config.highlightNewDivisions && items.some((r) => r.divisions.some((d) => d.isNew));
	return (
		<>
			{anyNew ? (
				<p className="mb-6 flex items-center gap-2 text-[15px] text-muted-foreground">
					<span aria-hidden className="ui-tag is-new">Divisi</span> pertama kali ada pada tahun itu
				</p>
			) : null}
			<ol className={cn('ui-history', config.historyLayout === 'timeline' && 'is-timeline')}>
				{items.map((row, i) => (
					<li key={`${row.year}-${i}`} data-aos="fade-up">
						<div className="ui-card p-4 sm:p-5">
							<p className="text-2xl font-extrabold leading-8 text-primary">{row.year}</p>
							<h3 className="mt-0.5 text-[17px] font-semibold text-foreground">{row.chairpersonName}</h3>
							<ul className="mt-3 flex flex-wrap gap-1.5">
								{row.divisions.map((d) => (
									<li key={d.name} className={cn('ui-tag', config.highlightNewDivisions && d.isNew && 'is-new')}>
										{d.name}
										{config.highlightNewDivisions && d.isNew ? <span className="sr-only"> (baru)</span> : null}
									</li>
								))}
							</ul>
						</div>
					</li>
				))}
			</ol>
		</>
	);
}

function Symbol({ item }: { item: AboutPageLambangItem }) {
	const [failed, setFailed] = useState(false);
	return (
		<li className="ui-card flex items-start gap-4 p-4 sm:p-5">
			{failed ? null : (
				// Gambar lambang digambar untuk latar putih; alasnya tetap putih di mode malam
				<span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-lg bg-white p-1.5 sm:h-24 sm:w-24">
					<img
						src={thumb(item.imageUrl || `/attached_assets/filosofi/${item.key}.png`, 320)}
						alt=""
						width={96}
						height={96}
						loading="lazy"
						decoding="async"
						onError={() => setFailed(true)}
						className="h-full w-full object-contain"
					/>
				</span>
			)}
			<div className="min-w-0">
				<h3 className="text-[17px] font-semibold text-foreground">{item.title}</h3>
				<p className="mt-1 text-[15px] leading-6 text-muted-foreground">{item.description}</p>
			</div>
		</li>
	);
}

export default function RevampProfile({ settings, preview }: { settings: ProfileSettings; preview?: ProfileConfig }) {
	const { siteName } = usePublicBrand();
	const { config: saved } = useUiConfig();
	const config = preview ?? saved.profile;
	const hasVideo =
		!!parseYouTubeVideoId(settings.aboutVideoUrl || '') || !!parseGoogleDriveFileId(settings.aboutVideoGdriveUrl || '');
	const history = settings.aboutPageTrackRecord || [];
	const symbols = settings.aboutPageLambang || [];
	const visible = config.sections.filter((s) => s.visible).map((s) => s.id);
	// Tautan #tentang-kami tetap berfungsi walau video atau teksnya disembunyikan
	const anchor = visible.find((id) => (id === 'video' && hasVideo) || (id === 'about' && settings.aboutUs));

	const parts: Record<ProfileConfig['sections'][number]['id'], ReactNode> = {
		video: hasVideo ? (
			<section id={anchor === 'video' ? 'tentang-kami' : undefined} className="scroll-mt-20 pt-10 sm:pt-14">
				<div className="mx-auto max-w-5xl px-4 sm:px-6">
					<AboutVideoEmbed aboutVideoUrl={settings.aboutVideoUrl} aboutVideoGdriveUrl={settings.aboutVideoGdriveUrl} aosDelay={0} />
				</div>
			</section>
		) : null,
		about: settings.aboutUs ? (
			<Section id={anchor === 'about' ? 'tentang-kami' : undefined} eyebrow="Tentang Kami" title={`Tentang ${siteName}`}>
				<div
					className="prose max-w-[68ch] text-[17px] leading-7 text-foreground dark:prose-invert prose-p:text-foreground prose-strong:text-foreground prose-li:text-foreground"
					dangerouslySetInnerHTML={{ __html: safeHtml(settings.aboutUs) }}
				/>
			</Section>
		) : null,
		story: config.stories.length ? (
			<section className="py-14 sm:py-20">
				<ol className="mx-auto grid max-w-6xl gap-x-10 gap-y-8 px-4 sm:px-6 lg:grid-cols-[repeat(var(--n),minmax(0,1fr))]" style={{ '--n': Math.min(config.stories.length, 3) } as CSSProperties}>
					{config.stories.map((s, i) => (
						<li key={`${s.year}-${i}`} className="border-t-2 border-border pt-4">
							<p className="text-3xl font-extrabold text-primary">{s.year}</p>
							<h3 className="mt-2 text-xl font-bold text-foreground">{s.title}</h3>
							{s.body ? <p className="mt-2 whitespace-pre-line leading-7 text-muted-foreground">{s.body}</p> : null}
						</li>
					))}
				</ol>
			</section>
		) : null,
		history: history.length && saved.history.style !== 'classic' ? (
			<Suspense fallback={<div className="min-h-[640px]" aria-busy="true" />}><HistorySection records={history} /></Suspense>
		) : history.length ? (
			<Section id="sejarah" eyebrow="Sejarah" title="Rekam Jejak Ketua Himpunan & Divisi">
				<History rows={history} config={config} />
			</Section>
		) : null,
		philosophy: symbols.length && saved.emblem.style !== 'classic' ? (
			<Suspense fallback={<div className="min-h-[560px]" aria-busy="true" />}><EmblemSection items={symbols} /></Suspense>
		) : symbols.length ? (
			<Section id="filosofi" eyebrow="Filosofi" title={`Filosofi Lambang ${siteName}`}>
				<ul className="grid gap-3 sm:gap-5 md:grid-cols-2">
					{symbols.map((item, i) => <Symbol key={`${item.key}-${i}`} item={item} />)}
				</ul>
			</Section>
		) : null,
	};

	return <>{visible.map((id) => <div key={id}>{parts[id]}</div>)}</>;
}
