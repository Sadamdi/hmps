import { QuerySectionError } from '@/components/public/query-section-error';
import { PublicSectionHeader } from '@/components/public/section-header';
import { SimpleSelect } from '@/components/public/SimpleSelect';
import { usePublicBrand } from '@/hooks/use-public-brand';
import { apiRequest } from '@/lib/queryClient';
import { useTenant } from '@/lib/tenant-context';
import { thumb } from '@/lib/thumb';
import { cn } from '@/lib/utils';
import type { UiConfig } from '@shared/ui-config';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, ChevronRight, LayoutGrid, List, Network, Search, X } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import {
	buildGroups,
	groupSize,
	memberKey,
	searchMembers,
	sortPeriods,
	type OrgDivision,
	type OrgGroup,
	type OrgMember,
} from './organization';
import { useUiConfig } from './use-ui-config';

type StructureConfig = UiConfig['structure'];
type View = StructureConfig['defaultView'];

const VIEW_META: Record<View, { label: string; icon: ReactNode }> = {
	cards: { label: 'Anggota Pengurus', icon: <LayoutGrid /> },
	chart: { label: 'Struktur Organisasi', icon: <Network /> },
	list: { label: 'Daftar', icon: <List /> },
};

const initials = (name: string) =>
	name.split(/\s+/).filter((w) => /^[A-Za-z]/.test(w)).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

/** Foto pengurus. Foto yang hilang diganti inisial, bukan ikon gambar rusak. */
function Photo({ member, sizes, className }: { member: OrgMember; sizes: string; className?: string }) {
	const [failed, setFailed] = useState(false);
	useEffect(() => setFailed(false), [member.imageUrl]);
	if (!member.imageUrl || failed) {
		return (
			<span aria-hidden className={cn('flex h-full w-full items-center justify-center text-2xl font-bold text-muted-foreground', className)}>
				{initials(member.name)}
			</span>
		);
	}
	const small = thumb(member.imageUrl, 320);
	const large = thumb(member.imageUrl, 640);
	return (
		<img
			src={small}
			srcSet={small !== large ? `${small} 320w, ${large} 640w` : undefined}
			sizes={sizes}
			alt={member.name}
			width={400}
			height={500}
			loading="lazy"
			decoding="async"
			onError={() => setFailed(true)}
			className={cn('h-full w-full object-cover object-top', className)}
		/>
	);
}

const PHOTO_FRAME: Record<StructureConfig['photoShape'], string> = {
	portrait: 'aspect-[4/5] w-full',
	square: 'aspect-square w-full',
	round: 'mx-auto mt-5 aspect-square w-2/3 max-w-40 rounded-full',
};

function MemberCard({ member, config, index }: { member: OrgMember; config: StructureConfig; index: number }) {
	return (
		<li className="ui-card ui-rise flex min-w-0 flex-col overflow-hidden" style={{ '--i': Math.min(index, 11) } as CSSProperties}>
			<div className={cn('overflow-hidden bg-muted', PHOTO_FRAME[config.photoShape])}>
				<Photo member={member} sizes={`(min-width: 1024px) ${Math.round(1200 / config.columnsDesktop)}px, (min-width: 640px) 33vw, ${Math.round(100 / config.columnsMobile)}vw`} />
			</div>
			<div className={cn('px-3 pb-3.5 pt-3 sm:px-4 sm:pb-4', config.photoShape === 'round' && 'text-center')}>
				<h4 className="text-[15px] font-semibold leading-5 text-foreground sm:text-base sm:leading-6">{member.name}</h4>
				<p className="mt-0.5 text-sm font-medium text-primary">{member.position}</p>
			</div>
		</li>
	);
}

function LeaderCard({ member, index }: { member: OrgMember; index: number }) {
	return (
		<li className="ui-card ui-rise flex min-w-0 items-stretch overflow-hidden" style={{ '--i': index } as CSSProperties}>
			<div className="aspect-[4/5] w-[38%] max-w-64 shrink-0 overflow-hidden bg-muted">
				<Photo member={member} sizes="(min-width: 1024px) 256px, 38vw" />
			</div>
			<div className="min-w-0 self-center px-4 py-4 sm:px-6">
				<h4 className="text-lg font-bold leading-6 text-foreground sm:text-2xl sm:leading-8">{member.name}</h4>
				<p className="mt-1 text-[15px] font-medium text-primary sm:text-base">{member.position}</p>
				<p className="mt-1 text-sm text-muted-foreground">{member.period}</p>
			</div>
		</li>
	);
}

const gridStyle = (config: StructureConfig) =>
	({ '--cols': config.columnsDesktop, '--cols-m': config.columnsMobile }) as CSSProperties;

function GroupHeading({ group, config }: { group: OrgGroup; config: StructureConfig }) {
	return (
		<div className="mb-4 sm:mb-5">
			<h3 className="flex items-center gap-2.5 text-xl font-bold text-foreground sm:text-2xl">
				{config.useDivisionColors && group.color ? (
					<span aria-hidden className="h-3 w-3 shrink-0 rounded-full" style={{ background: group.color }} />
				) : null}
				{group.label}
			</h3>
			<p className="mt-1 text-[15px] text-muted-foreground">
				{config.showDivisionInfo && group.description ? `${group.description} · ` : ''}
				{groupSize(group)} orang
			</p>
		</div>
	);
}

function CardsGroup({ group, config }: { group: OrgGroup; config: StructureConfig }) {
	const large = config.leaderSize === 'large' && group.leaders.length > 0;
	const rest = large ? group.members : [...group.leaders, ...group.members];
	return (
		<section aria-label={group.label}>
			<GroupHeading group={group} config={config} />
			{large ? (
				<ul className={cn('mb-3 grid gap-3 sm:mb-5 sm:gap-5', group.leaders.length > 1 ? 'lg:grid-cols-2' : 'max-w-2xl')}>
					{group.leaders.map((m, i) => <LeaderCard key={memberKey(m, i)} member={m} index={i} />)}
				</ul>
			) : null}
			<ul className="ui-org-grid" style={gridStyle(config)}>
				{rest.map((m, i) => <MemberCard key={memberKey(m, i)} member={m} config={config} index={i + (large ? 2 : 0)} />)}
			</ul>
		</section>
	);
}

function PersonRow({ member, note }: { member: OrgMember; note?: string }) {
	return (
		<div className="flex min-w-0 items-center gap-3">
			<span className="h-12 w-12 shrink-0 overflow-hidden rounded-full bg-muted [&>span]:text-sm">
				<Photo member={member} sizes="48px" />
			</span>
			<span className="min-w-0">
				<span className="block text-[15px] font-semibold leading-5 text-foreground">{member.name}</span>
				<span className="mt-0.5 block text-sm text-muted-foreground">{note ?? member.position}</span>
			</span>
		</div>
	);
}

function ListGroup({ group, config }: { group: OrgGroup; config: StructureConfig }) {
	return (
		<section aria-label={group.label}>
			<GroupHeading group={group} config={config} />
			<ul className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
				{[...group.leaders, ...group.members].map((m, i) => (
					<li key={memberKey(m, i)} className="border-b border-border py-3">
						<PersonRow member={m} />
					</li>
				))}
			</ul>
		</section>
	);
}

function ChartNode({ member }: { member: OrgMember }) {
	return (
		<div className="ui-card flex h-full flex-col items-center px-2 py-4 text-center">
			<span className="h-16 w-16 overflow-hidden rounded-full bg-muted sm:h-20 sm:w-20 [&>span]:text-lg">
				<Photo member={member} sizes="80px" />
			</span>
			<p className="mt-2.5 text-[15px] font-semibold leading-5 text-foreground">{member.name}</p>
			<p className="mt-0.5 text-sm font-medium text-primary">{member.position}</p>
		</div>
	);
}

/** Bagan dari CSS biasa: bisa dibaca di HP tanpa digeser atau diperbesar. */
function Chart({ groups, config, onOpen }: { groups: OrgGroup[]; config: StructureConfig; onOpen: (id: string) => void }) {
	const core = groups.filter((g) => g.isCore);
	const divisions = groups.filter((g) => !g.isCore);
	const leaders = core.flatMap((g) => g.leaders);
	const officers = core.flatMap((g) => g.members);
	return (
		<div className="ui-tree">
			{leaders.length ? (
				<ul className="ui-tree-row" style={{ '--n': leaders.length, '--n-m': Math.min(leaders.length, 2) } as CSSProperties}>
					{leaders.map((m, i) => <li key={memberKey(m, i)}><ChartNode member={m} /></li>)}
				</ul>
			) : null}
			{officers.length ? (
				<ul className="ui-tree-row" style={{ '--n': Math.min(officers.length, 4), '--n-m': 2 } as CSSProperties}>
					{officers.map((m, i) => <li key={memberKey(m, i)}><ChartNode member={m} /></li>)}
				</ul>
			) : null}
			{divisions.length ? (
				<ul className="ui-tree-row ui-tree-divisions" style={{ '--n': Math.min(divisions.length, 6), '--n-m': 1 } as CSSProperties}>
					{divisions.map((g) => (
						<li key={g.id}>
							<div className="ui-card flex h-full flex-col p-4">
								<h3 className="flex items-center gap-2 font-bold text-foreground">
									{config.useDivisionColors && g.color ? (
										<span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: g.color }} />
									) : null}
									{g.label}
								</h3>
								<div className="mt-3 space-y-3">
									{g.leaders.map((m, i) => <PersonRow key={memberKey(m, i)} member={m} note="Ketua" />)}
								</div>
								<ul className="mt-3 space-y-1.5 border-t border-border pt-3 text-sm leading-5 text-muted-foreground">
									{g.members.map((m, i) => <li key={memberKey(m, i)}>{m.name}</li>)}
								</ul>
								<button type="button" onClick={() => onOpen(g.id)} className="ui-press mt-auto inline-flex min-h-11 items-center gap-1 pt-2 text-sm font-semibold text-primary hover:underline">
									Lihat foto <ChevronRight className="h-4 w-4" aria-hidden />
								</button>
							</div>
						</li>
					))}
				</ul>
			) : null}
		</div>
	);
}

/** Ringkasan di beranda: pengurus inti, lalu (bila dipilih) ketua tiap divisi. */
function HomeSummary({ groups, config, publicPath }: { groups: OrgGroup[]; config: StructureConfig; publicPath: (p: string) => string }) {
	const core = groups.filter((g) => g.isCore);
	const people = core.flatMap((g) => (config.homeContent === 'leaders' ? g.leaders : [...g.leaders, ...g.members]));
	const divisions = config.homeContent === 'heads' ? groups.filter((g) => !g.isCore && g.leaders.length) : [];
	return (
		<div className="space-y-6">
			{config.homeContent === 'leaders' ? (
				<ul className="grid gap-3 sm:gap-5 lg:grid-cols-2">
					{people.map((m, i) => <LeaderCard key={memberKey(m, i)} member={m} index={i} />)}
				</ul>
			) : (
				<ul className="ui-org-grid" style={gridStyle({ ...config, columnsDesktop: Math.min(6, Math.max(3, people.length)) })}>
					{people.map((m, i) => <MemberCard key={memberKey(m, i)} member={m} config={config} index={i} />)}
				</ul>
			)}
			{divisions.length ? (
				<ul className="ui-card grid px-4 sm:grid-cols-2 sm:gap-x-8 sm:px-6 lg:grid-cols-3">
					{divisions.map((g) => (
						<li key={g.id} className="border-b border-border last:border-0 sm:[&:nth-last-child(-n+2)]:border-0 lg:[&:nth-last-child(-n+3)]:border-0">
							<a href={publicPath(`/kelembagaan?divisi=${g.id}#structure`)} className="flex min-h-16 items-center gap-2 py-3">
								<span className="min-w-0 flex-1"><PersonRow member={g.leaders[0]} /></span>
								<ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground" />
							</a>
						</li>
					))}
				</ul>
			) : null}
		</div>
	);
}

function Skeleton({ config }: { config: StructureConfig }) {
	return (
		<div className="ui-org-grid" style={gridStyle(config)} role="status" aria-label="Memuat pengurus">
			{Array.from({ length: config.columnsDesktop * 2 }, (_, i) => (
				<div key={i} className="ui-card overflow-hidden">
					<div className={cn('animate-pulse bg-muted', PHOTO_FRAME[config.photoShape])} />
					<div className="space-y-2 p-4">
						<div className="h-4 w-4/5 animate-pulse rounded bg-muted" />
						<div className="h-3.5 w-1/2 animate-pulse rounded bg-muted" />
					</div>
				</div>
			))}
		</div>
	);
}

const readParam = (key: string) => (typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get(key));

export default function RevampStructure({ home = false, preview }: { home?: boolean; /** Pratinjau dashboard: pakai nilai yang belum disimpan */ preview?: StructureConfig }) {
	const { slug, isTenant } = useTenant();
	const { siteName, publicPath, basePath } = usePublicBrand();
	const { config: saved } = useUiConfig();
	const config = preview ?? saved.structure;
	const scope = isTenant && slug ? slug : 'main';
	const [pickedPeriod, setPickedPeriod] = useState('');
	const [pickedView, setPickedView] = useState<View | null>(() => {
		if (preview) return null;
		const tab = readParam('tab');
		return tab === 'grid' ? 'cards' : tab === 'flow' ? 'chart' : null;
	});
	const [pickedGroup, setPickedGroup] = useState<string>(() => (preview ? '' : readParam('divisi') || ''));
	const [query, setQuery] = useState('');
	const search = useDeferredValue(query);

	const periodsQuery = useQuery<string[]>({
		queryKey: [scope, '/api/organization/periods'],
		queryFn: async () => (await apiRequest('GET', '/api/organization/periods')).json(),
	});
	const periods = useMemo(() => sortPeriods(Array.isArray(periodsQuery.data) ? periodsQuery.data : []), [periodsQuery.data]);
	const period = [pickedPeriod, config.defaultPeriod].find((p) => p && periods.includes(p)) || periods[0] || '';
	const encoded = encodeURIComponent(period);

	const membersQuery = useQuery<OrgMember[]>({
		queryKey: [scope, '/api/organization/members', period],
		queryFn: async () => (await apiRequest('GET', `/api/organization/members?period=${encoded}`)).json(),
		enabled: !!period,
		placeholderData: (previous) => previous,
	});
	const divisionsQuery = useQuery<OrgDivision[]>({
		queryKey: [scope, '/api/organization/divisions', period],
		queryFn: async () => (await (await apiRequest('GET', `/api/organization/divisions/${encoded}`)).json()).data,
		enabled: !!period,
		placeholderData: (previous) => previous,
	});
	const positionsQuery = useQuery<{ name: string; order: number }[]>({
		queryKey: [scope, '/api/organization/positions', period],
		queryFn: async () => (await apiRequest('GET', `/api/organization/positions/${encoded}`)).json(),
		enabled: !!period,
		placeholderData: (previous) => previous,
	});

	const groups = useMemo(
		() =>
			buildGroups(
				Array.isArray(membersQuery.data) ? membersQuery.data : [],
				Array.isArray(divisionsQuery.data) ? divisionsQuery.data : [],
				Array.isArray(positionsQuery.data) ? positionsQuery.data : [],
				config,
			),
		[membersQuery.data, divisionsQuery.data, positionsQuery.data, config],
	);
	const found = useMemo(() => searchMembers(groups, search), [groups, search]);

	const compact = home && config.homeContent !== 'full';
	const view = pickedView && config.views.includes(pickedView) ? pickedView : config.defaultView;
	const active = groups.find((g) => g.id === pickedGroup) || groups[0];
	const searching = !compact && config.showSearch && search.trim().length > 0;
	const loading = periodsQuery.isLoading || (!!period && (membersQuery.isLoading || divisionsQuery.isLoading));
	const failed = periodsQuery.isError || membersQuery.isError;

	// Datang dengan #structure: isi dimuat belakangan, jadi posisi gulir disesuaikan setelah datanya ada
	const ready = !loading && groups.length > 0;
	useEffect(() => {
		if (!ready || home || preview || window.location.hash !== '#structure') return;
		if (![`${basePath}/kelembagaan`, '/kelembagaan'].includes(window.location.pathname)) return;
		const t = window.setTimeout(() => document.getElementById('structure')?.scrollIntoView({ block: 'start' }), 60);
		return () => window.clearTimeout(t);
	}, [ready, home, preview, basePath]);

	const openGroup = (id: string) => {
		setPickedGroup(id);
		setPickedView(config.views.includes('cards') ? 'cards' : 'list');
		document.getElementById('structure')?.scrollIntoView({ block: 'start' });
	};

	const shown = config.grouping === 'stacked' ? groups : active ? [active] : [];

	return (
		<section id="structure" className="ui-section scroll-mt-20 py-16 sm:py-20">
			<div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
				<PublicSectionHeader
					eyebrow={home ? 'Kelembagaan' : 'Pengurus'}
					icon={<Network />}
					title="Struktur Organisasi"
					description={`Kepengurusan ${siteName}${period ? ` ${period}` : ''}`}
					className="mb-8"
					campus={home ? { name: 'rektorat', side: 'right' } : undefined}
				/>

				{failed ? (
					<QuerySectionError
						message="Gagal memuat struktur organisasi. Coba lagi."
						onRetry={() => {
							void periodsQuery.refetch();
							if (period) void membersQuery.refetch();
						}}
						isRetrying={periodsQuery.isFetching || membersQuery.isFetching}
					/>
				) : loading ? (
					<Skeleton config={config} />
				) : !groups.length ? (
					<p className="py-16 text-center text-muted-foreground">
						{period ? `Tidak ada data pengurus untuk periode ${period}` : 'Belum ada data pengurus.'}
					</p>
				) : compact ? (
					<HomeSummary groups={groups} config={config} publicPath={publicPath} />
				) : (
					<>
						<div className="mb-6 flex flex-col gap-3 lg:flex-row lg:items-center">
							{config.showSearch ? (
								<div className="relative lg:w-80">
									<Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
									<input
										type="text"
										inputMode="search"
										value={query}
										onChange={(e) => setQuery(e.target.value)}
										aria-label="Cari nama atau jabatan"
										placeholder="Cari nama atau jabatan"
										className="h-11 w-full rounded-lg border border-input bg-card pl-10 pr-11 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-[15px]"
									/>
									{query ? (
										<button type="button" aria-label="Hapus pencarian" onClick={() => setQuery('')} className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center text-muted-foreground hover:text-foreground">
											<X className="h-4 w-4" aria-hidden />
										</button>
									) : null}
								</div>
							) : null}
							{config.showPeriodPicker && periods.length > 1 ? (
								<div className="lg:w-48">
									<SimpleSelect
										value={period}
										onChange={setPickedPeriod}
										options={periods.map((p) => ({ value: p, label: p }))}
										className="h-11 rounded-lg bg-card"
										contentClassName="z-[39]"
									/>
								</div>
							) : null}
							{config.views.length > 1 ? (
								<div role="group" aria-label="Bentuk tampilan" className="flex gap-1 rounded-xl bg-muted p-1 lg:ml-auto">
									{config.views.map((v) => (
										<button
											key={v}
											type="button"
											aria-pressed={view === v}
											onClick={() => setPickedView(v)}
											className={cn(
												'ui-press flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold leading-tight lg:flex-none [&_svg]:hidden [&_svg]:h-4 [&_svg]:w-4 sm:[&_svg]:block',
												view === v ? 'bg-background text-foreground' : 'text-muted-foreground hover:text-foreground',
											)}>
											{VIEW_META[v].icon}
											{VIEW_META[v].label}
										</button>
									))}
								</div>
							) : null}
						</div>

						{searching ? (
							<section aria-live="polite">
								<h3 className="mb-4 text-xl font-bold text-foreground">{found.length ? `${found.length} orang cocok` : 'Nama tidak ditemukan'}</h3>
								{found.length ? (
									<ul className="ui-org-grid" style={gridStyle(config)}>
										{found.map((m, i) => <MemberCard key={memberKey(m, i)} member={m} config={config} index={0} />)}
									</ul>
								) : (
									<p className="text-muted-foreground">
										Tidak ada nama atau jabatan yang memuat "{search.trim()}" di periode {period}. Coba ejaan lain atau ganti periode.
									</p>
								)}
							</section>
						) : view === 'chart' ? (
							<Chart groups={groups} config={config} onOpen={openGroup} />
						) : (
							<>
								{config.grouping === 'tabs' ? (
									<div role="group" aria-label="Pilih divisi" className="ui-chips mb-6">
										{groups.map((g) => (
											<button
												key={g.id}
												type="button"
												aria-pressed={g.id === active?.id}
												onClick={() => setPickedGroup(g.id)}
												className={cn('ui-chip ui-press', g.id === active?.id && 'is-active')}>
												{config.useDivisionColors && g.color ? <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: g.color }} /> : null}
												{g.label}
											</button>
										))}
									</div>
								) : null}
								<div className="space-y-12" key={`${view}-${period}-${config.grouping === 'tabs' ? active?.id : 'all'}`}>
									{shown.map((g) =>
										view === 'list' ? <ListGroup key={g.id} group={g} config={config} /> : <CardsGroup key={g.id} group={g} config={config} />,
									)}
								</div>
							</>
						)}
					</>
				)}

				{home && !failed ? (
					<div className="mt-10 flex justify-center">
						<a href={publicPath('/kelembagaan#structure')} className="ui-press inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-6 font-semibold text-primary-foreground">
							Lihat semua struktur <ArrowRight className="h-4 w-4" aria-hidden />
						</a>
					</div>
				) : null}
			</div>
		</section>
	);
}
