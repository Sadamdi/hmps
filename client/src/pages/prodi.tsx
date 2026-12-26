import { PRODI_GUIDE_PATH } from '@shared/prodi-guide';
import { MAIN_PAGE_SEO } from '@shared/seo-titles';
import { softNavigate } from '@/lib/page-transitions';
import {
	HubResourceSection,
	KalenderSection,
	PengumumanSection,
	BeasiswaSection,
	PortalSection,
} from '@/components/prodi/student-hub-sections';
import AIChat from '@/components/public/ai-chat-lazy';
import Footer from '@/components/public/footer';
import Navbar from '@/components/public/navbar';
import { PageBreadcrumb } from '@/components/public/page-breadcrumb';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useQuery } from '@tanstack/react-query';
import {
	ArrowRight,
	BookMarked,
	BookOpen,
	Briefcase,
	CalendarDays,
	ChevronDown,
	ExternalLink,
	FlaskConical,
	GraduationCap,
	Link2,
	Loader2,
	Megaphone,
	ShieldCheck,
	Users,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { PageHead, PhotoCard } from '@/revamp/archive';
import { LinkIssueNote, useProdiLinkIssues } from '@/components/prodi/link-issues';
import { useUiConfig } from '@/revamp/use-ui-config';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'wouter';

function slugFromProfileUrl(profileUrl: string): string {
	if (!profileUrl) return '';
	const parts = profileUrl.replace(/\/+$/, '').split('/');
	return (parts[parts.length - 1] || '').toLowerCase().trim();
}

type ProdiTabValue =
	| 'profil'
	| 'dosen'
	| 'kurikulum'
	| 'laboratorium'
	| 'akreditasi'
	| 'kalender'
	| 'portal'
	| 'skripsi'
	| 'pkl'
	| 'beasiswa'
	| 'pengumuman';

const PRODI_TABS: ProdiTabValue[] = [
	'profil',
	'dosen',
	'kurikulum',
	'laboratorium',
	'akreditasi',
	'kalender',
	'portal',
	'skripsi',
	'pkl',
	'beasiswa',
	'pengumuman',
];

/** Samakan dengan galeri/event: URL Drive (termasuk open?id=) dinormalisasi ke /preview. */
function resolveDrivePreviewUrl(url: string): string {
	try {
		const parsed = new URL(url);
		const host = parsed.hostname.toLowerCase();
		if (!host.includes('drive.google.com')) return url;
		const parts = parsed.pathname.split('/').filter(Boolean);
		const dIdx = parts.findIndex((p) => p === 'd');
		if (dIdx >= 0 && parts[dIdx + 1]) {
			return `https://drive.google.com/file/d/${parts[dIdx + 1]}/preview`;
		}
		const id = parsed.searchParams.get('id');
		if (id) return `https://drive.google.com/file/d/${id}/preview`;
		return url;
	} catch {
		return url;
	}
}

function extractGoogleDriveFileId(rawUrl: string): string | null {
	try {
		const parsed = new URL(rawUrl);
		const host = parsed.hostname.toLowerCase();
		if (!host.includes('drive.google.com')) return null;
		const parts = parsed.pathname.split('/').filter(Boolean);
		const dIdx = parts.findIndex((p) => p === 'd');
		if (dIdx >= 0 && parts[dIdx + 1]) return parts[dIdx + 1];
		const id = parsed.searchParams.get('id');
		if (id) return id;
		return null;
	} catch {
		return null;
	}
}

/**
 * Gambar (thumbnail) akreditasi: Drive → lh3; lainnya → proxy.
 */
function toAccreditationImageSrc(url: string): string {
	const driveId = extractGoogleDriveFileId(url);
	if (driveId && /\.(png|jpe?g|webp|gif)(\?|$)/i.test(url)) {
		return `https://lh3.googleusercontent.com/d/${driveId}=s1600`;
	}
	const resolved = resolveDrivePreviewUrl(url);
	return `/api/prodi/preview?url=${encodeURIComponent(resolved)}`;
}

function isAbsoluteHttpUrl(url: string): boolean {
	try {
		const u = new URL(url);
		return u.protocol === 'http:' || u.protocol === 'https:';
	} catch {
		return false;
	}
}

/** Berkas dari situs jurusan dibuka lewat salinan di server ini karena situs asalnya sering lambat. */
function toDocumentHref(url: string): string {
	return extractGoogleDriveFileId(url) ? url : `/api/prodi/preview?url=${encodeURIComponent(url)}`;
}

/**
 * PDF/ dokumen di iframe: Safari mobile merender PDF dalam iframe sangat buruk/lebih sering diblok.
 * Untuk URL http(s) publik selain Drive, di HP/tablet kita pakai Google Docs Viewer (iframe ke docs.google.com)
 * — pola umum yang sama dipakai banyak situs; PDF harus bisa di-fetch publik oleh Google.
 */
function toAccreditationIframeSrc(
	url: string,
	preferGoogleDocsViewerForPublicHttp: boolean,
): string {
	const driveId = extractGoogleDriveFileId(url);
	if (driveId) {
		return `https://drive.google.com/file/d/${driveId}/preview`;
	}
	if (preferGoogleDocsViewerForPublicHttp && isAbsoluteHttpUrl(url)) {
		return `https://docs.google.com/viewer?url=${encodeURIComponent(new URL(toDocumentHref(url), window.location.origin).toString())}&embedded=true`;
	}
	const resolved = resolveDrivePreviewUrl(url);
	return `/api/prodi/preview?url=${encodeURIComponent(resolved)}`;
}

function readTabFromUrl(): ProdiTabValue {
	const raw = new URLSearchParams(window.location.search).get('tab')?.toLowerCase()?.trim();
	if (raw && (PRODI_TABS as string[]).includes(raw)) return raw as ProdiTabValue;
	return 'profil';
}

export default function ProdiPage() {
	const { isNew } = useUiConfig();
	const [activeTab, setActiveTab] = useState<ProdiTabValue>(readTabFromUrl);
	const cleaningRef = useRef(false);

	const syncTabFromUrl = useCallback(() => {
		if (cleaningRef.current) return;
		const tab = readTabFromUrl();
		if (tab !== 'profil') {
			setActiveTab(tab);
			cleaningRef.current = true;
			window.history.replaceState(null, '', '/prodi');
			cleaningRef.current = false;
		}
	}, []);

	useEffect(() => {
		const initialTab = readTabFromUrl();
		if (initialTab !== 'profil') {
			setActiveTab(initialTab);
			cleaningRef.current = true;
			window.history.replaceState(null, '', '/prodi');
			cleaningRef.current = false;
		}

		const onPopState = () => syncTabFromUrl();
		window.addEventListener('popstate', onPopState);

		const origPush = window.history.pushState.bind(window.history);
		const origReplace = window.history.replaceState.bind(window.history);
		window.history.pushState = function (
			this: History,
			...args: Parameters<History['pushState']>
		) {
			origPush(...args);
			syncTabFromUrl();
		};
		window.history.replaceState = function (
			this: History,
			...args: Parameters<History['replaceState']>
		) {
			origReplace(...args);
			syncTabFromUrl();
		};

		return () => {
			window.removeEventListener('popstate', onPopState);
			window.history.pushState = origPush;
			window.history.replaceState = origReplace;
		};
	}, [syncTabFromUrl]);

	const { data, isLoading } = useQuery<any>({
		queryKey: ['/api/prodi'],
	});

	useEffect(() => {
		document.title = MAIN_PAGE_SEO.prodi.title;
		const meta = document.querySelector('meta[name="description"]');
		if (meta) {
			meta.setAttribute(
				'content',
				MAIN_PAGE_SEO.prodi.description,
			);
		}
	}, []);

	const scrollToSection = (sectionId: string) => {
		softNavigate(`/#${sectionId}`);
	};

	const profile = data?.profile;
	const lecturers = data?.lecturers;
	const curriculum = data?.curriculum;
	const laboratories = data?.laboratories;
	const accreditation = data?.accreditation;
	const curriculumMeta = data?.curriculumMeta;
	const curriculumByYear = data?.curriculumByYear;
	const studentHub = data?.studentHub || {};

	const hasContent =
		profile ||
		lecturers ||
		curriculum ||
		laboratories ||
		accreditation ||
		studentHub?.portals?.length ||
		studentHub?.guides?.length ||
		Object.keys(studentHub?.academicCalendars || {}).length > 0;
	const lecturerCount =
		(lecturers?.headAndSecretary?.length ?? 0) +
		(lecturers?.staff?.length ?? 0) +
		(lecturers?.groups ?? []).reduce((sum: number, g: any) => sum + (g?.lecturers?.length ?? 0), 0);
	const curriculumPeriods = Array.isArray(curriculumMeta?.availableYears)
		? curriculumMeta.availableYears.map((y: number) => `${y}-${y + 4}`)
		: [];
	const labCount =
		(laboratories?.teaching?.length ?? 0) +
		(laboratories?.research?.length ?? 0);
	const accreditationCounts = {
		s1: accreditation?.s1?.items?.length ?? 0,
		s2: accreditation?.s2?.items?.length ?? 0,
		s3: accreditation?.s3?.items?.length ?? 0,
	};

	return (
		<div className="min-h-screen bg-background relative">
			<Navbar activeSection="prodi" scrollToSection={scrollToSection} />

			{isNew ? (
				<PageHead
					breadcrumb={[{ label: 'Beranda', href: '/' }, { label: 'Prodi' }]}
					title="S1 Teknik Informatika"
					line={
						<>
							UIN Maulana Malik Ibrahim Malang, akreditasi Unggul
							<br />
							<Link href={PRODI_GUIDE_PATH} className="ui-more mt-1">
								Panduan untuk calon mahasiswa <ArrowRight aria-hidden className="h-4 w-4" />
							</Link>
						</>
					}
					scene="prodi"
				/>
			) : (
				<>
			<div className="bg-card border-b border-border">
				<div className="max-w-7xl mx-auto px-4 py-3">
					<PageBreadcrumb items={[{ label: 'Beranda', href: '/' }, { label: 'Prodi' }]} />
				</div>
			</div>

			<div className="relative py-14 section-tint-bg overflow-hidden">
				<div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-cyan-500/40 to-transparent" />
				<div className="max-w-5xl mx-auto px-4 text-center">
					<span className="inline-block px-3 py-1 mb-4 text-xs font-semibold tracking-widest rounded-full bg-primary/10 border border-primary/30 text-primary uppercase">
						Program Studi
					</span>
					<h1 className="text-3xl md:text-4xl font-bold text-foreground mb-2 tracking-tight">
						S1 Teknik Informatika
					</h1>
					<p className="text-base text-muted-foreground max-w-xl mx-auto">
						UIN Maulana Malik Ibrahim Malang — Akreditasi Unggul
					</p>
					<Link href={PRODI_GUIDE_PATH} className="mt-3 inline-block text-sm font-medium text-primary hover:underline">
						Panduan untuk calon mahasiswa →
					</Link>
					<div className="mx-auto mt-5 w-32 h-px bg-gradient-to-r from-transparent via-primary/60 to-transparent" />
				</div>
				<div className="absolute bottom-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-cyan-500/35 to-transparent" />
			</div>
				</>
			)}

			{isLoading ? (
				<div className="py-24 flex justify-center animate-in fade-in-0 duration-300">
					<Loader2 className="h-8 w-8 animate-spin text-primary" />
				</div>
			) : !hasContent ? (
				<div className="py-24 text-center text-muted-foreground animate-in fade-in-0 duration-300">
					<p>Konten belum tersedia. Silakan lakukan sinkronisasi melalui dashboard.</p>
				</div>
			) : (
				<div
					className={
						isNew
							? 'ui-prodi mx-auto max-w-7xl px-4 pb-14 pt-6 sm:px-6 lg:px-8'
							: 'max-w-7xl mx-auto px-4 py-12 space-y-16 animate-in fade-in-0 duration-500'
					}>
					<Tabs
						value={activeTab}
						onValueChange={(v) => setActiveTab(v as ProdiTabValue)}
						className="w-full">
						<TabsList
							className={
								isNew
									? 'ui-tabs'
									: 'mb-8 flex h-auto min-h-11 w-full items-center justify-start gap-1 overflow-x-auto rounded-md bg-muted p-2 text-muted-foreground sm:flex-wrap sm:justify-center md:gap-1'
							}>
							<TabsTrigger value="profil" className="gap-2 px-3 py-2.5 text-sm shrink-0 data-[state=active]:shadow-sm">
								<GraduationCap className="h-4 w-4 shrink-0" /> Profil
							</TabsTrigger>
							<TabsTrigger value="dosen" className="gap-2 px-3 py-2.5 text-sm shrink-0 data-[state=active]:shadow-sm">
								<Users className="h-4 w-4 shrink-0" /> Dosen
							</TabsTrigger>
							<TabsTrigger value="kurikulum" className="gap-2 px-3 py-2.5 text-sm shrink-0 data-[state=active]:shadow-sm">
								<BookOpen className="h-4 w-4 shrink-0" /> Kurikulum
							</TabsTrigger>
							<TabsTrigger value="laboratorium" className="gap-2 px-3 py-2.5 text-sm shrink-0 data-[state=active]:shadow-sm">
								<FlaskConical className="h-4 w-4 shrink-0" /> Laboratorium
							</TabsTrigger>
							<TabsTrigger value="akreditasi" className="gap-2 px-3 py-2.5 text-sm shrink-0 data-[state=active]:shadow-sm">
								<ShieldCheck className="h-4 w-4 shrink-0" /> Akreditasi
							</TabsTrigger>
							<TabsTrigger value="kalender" className="gap-2 px-3 py-2.5 text-sm shrink-0 data-[state=active]:shadow-sm">
								<CalendarDays className="h-4 w-4 shrink-0" /> Kalender
							</TabsTrigger>
							<TabsTrigger value="portal" className="gap-2 px-3 py-2.5 text-sm shrink-0 data-[state=active]:shadow-sm">
								<Link2 className="h-4 w-4 shrink-0" /> Portal
							</TabsTrigger>
							<TabsTrigger value="skripsi" className="gap-2 px-3 py-2.5 text-sm shrink-0 data-[state=active]:shadow-sm">
								<BookMarked className="h-4 w-4 shrink-0" /> Skripsi
							</TabsTrigger>
							<TabsTrigger value="pkl" className="gap-2 px-3 py-2.5 text-sm shrink-0 data-[state=active]:shadow-sm">
								<Briefcase className="h-4 w-4 shrink-0" /> PKL
							</TabsTrigger>
							<TabsTrigger value="beasiswa" className="gap-2 px-3 py-2.5 text-sm shrink-0 data-[state=active]:shadow-sm">
								<Megaphone className="h-4 w-4 shrink-0" /> Beasiswa
							</TabsTrigger>
							<TabsTrigger value="pengumuman" className="gap-2 px-3 py-2.5 text-sm shrink-0 data-[state=active]:shadow-sm">
								<Megaphone className="h-4 w-4 shrink-0" /> Pengumuman
							</TabsTrigger>
						</TabsList>

						<TabsContent value="profil" className="data-[state=active]:animate-in data-[state=active]:fade-in-0 data-[state=active]:duration-300">
							{profile && <ProfileSection data={profile} />}
						</TabsContent>
						<TabsContent value="dosen" className="data-[state=active]:animate-in data-[state=active]:fade-in-0 data-[state=active]:duration-300">
							{lecturers && <LecturersSection data={lecturers} />}
						</TabsContent>
						<TabsContent value="kurikulum" className="data-[state=active]:animate-in data-[state=active]:fade-in-0 data-[state=active]:duration-300">
							{(curriculum || data?.curriculumByLevel) && (
								<CurriculumSection
									data={curriculum}
									curriculumMeta={curriculumMeta}
									curriculumByYear={curriculumByYear}
									curriculumByLevel={data?.curriculumByLevel}
								/>
							)}
						</TabsContent>
						<TabsContent value="laboratorium" className="data-[state=active]:animate-in data-[state=active]:fade-in-0 data-[state=active]:duration-300">
							{laboratories && <LaboratoriesSection data={laboratories} />}
						</TabsContent>
						<TabsContent value="akreditasi" className="data-[state=active]:animate-in data-[state=active]:fade-in-0 data-[state=active]:duration-300">
							{accreditation && <AccreditationSection data={accreditation} />}
						</TabsContent>
						<TabsContent value="kalender" className="data-[state=active]:animate-in data-[state=active]:fade-in-0 data-[state=active]:duration-300">
							<KalenderSection calendars={studentHub.academicCalendars || {}} />
						</TabsContent>
						<TabsContent value="portal" className="data-[state=active]:animate-in data-[state=active]:fade-in-0 data-[state=active]:duration-300">
							<PortalSection portals={studentHub.portals || []} guides={studentHub.guides || []} />
						</TabsContent>
						<TabsContent value="skripsi" className="data-[state=active]:animate-in data-[state=active]:fade-in-0 data-[state=active]:duration-300">
							<HubResourceSection
								title="Skripsi (S1)"
								hub={studentHub.skripsiHub}
								emptyHint="Hub skripsi belum tersinkron. Jalankan sync Student Resources di dashboard."
							/>
						</TabsContent>
						<TabsContent value="pkl" className="data-[state=active]:animate-in data-[state=active]:fade-in-0 data-[state=active]:duration-300">
							<HubResourceSection
								title="PKL / Internship"
								hub={studentHub.pklHub}
								emptyHint="Hub PKL belum tersinkron. Jalankan sync Student Resources di dashboard."
							/>
						</TabsContent>
						<TabsContent value="beasiswa" className="data-[state=active]:animate-in data-[state=active]:fade-in-0 data-[state=active]:duration-300">
							<BeasiswaSection
								programs={studentHub.scholarshipHub?.programs || []}
								announcements={studentHub.announcements || []}
							/>
						</TabsContent>
						<TabsContent value="pengumuman" className="data-[state=active]:animate-in data-[state=active]:fade-in-0 data-[state=active]:duration-300">
							<PengumumanSection items={studentHub.announcements || []} />
						</TabsContent>
					</Tabs>
				</div>
			)}

			<Footer />

			<AIChat
				pageContext={{
					path: '/prodi',
					permissions: [],
					pageData: {
						title: 'Prodi S1 Teknik Informatika',
						excerpt: 'Profil, Dosen, Kurikulum, dan Laboratorium',
						tab: activeTab,
						prodiSummary: {
							lecturerCount,
							curriculumPeriods,
							labCount,
							accreditationCounts,
						},
					},
				}}
			/>
		</div>
	);
}

function ProfileSection({ data }: { data: any }) {
	return (
		<div className="space-y-10">
			{data.history && (
				<SectionCard title="Sejarah">
					<div className="prose prose-sm max-w-none dark:prose-invert whitespace-pre-line">
						{data.history}
					</div>
				</SectionCard>
			)}

			{data.vision && (
				<SectionCard title="Visi">
					<p className="text-foreground leading-relaxed">{data.vision}</p>
				</SectionCard>
			)}

			{data.mission?.length > 0 && (
				<SectionCard title="Misi">
					<ol className="list-decimal list-inside space-y-2">
						{data.mission.map((m: string, i: number) => (
							<li key={i} className="text-foreground leading-relaxed">{m}</li>
						))}
					</ol>
				</SectionCard>
			)}

			{data.objectives?.length > 0 && (
				<SectionCard title="Tujuan">
					<ol className="list-decimal list-inside space-y-2">
						{data.objectives.map((o: string, i: number) => (
							<li key={i} className="text-foreground leading-relaxed">{o}</li>
						))}
					</ol>
				</SectionCard>
			)}

			{data.strategy && (
				<SectionCard title="Strategi">
					<p className="text-foreground leading-relaxed">{data.strategy}</p>
				</SectionCard>
			)}

			{data.milestones?.length > 0 && (
				<SectionCard title="Tonggak Sejarah">
					<div className="space-y-3">
						{data.milestones.map((m: any, i: number) => (
							<div key={i} className="flex gap-3">
								<span className="font-mono font-bold text-primary min-w-[3rem]">{m.year}</span>
								<span className="text-foreground">{m.description}</span>
							</div>
						))}
					</div>
				</SectionCard>
			)}

			{data.managements?.length > 0 && (
				<SectionCard title="Pimpinan Jurusan">
					<div className="space-y-6">
						{data.managements.map((mgmt: any, i: number) => (
							<div key={i} className="border rounded-lg p-4 bg-card">
								<h4 className="font-semibold text-foreground mb-3 flex items-center gap-2">
									{mgmt.period}
									{mgmt.isCurrent && (
										<span className="text-xs bg-primary/10 text-primary px-2 py-0.5 rounded-full">Saat Ini</span>
									)}
								</h4>
							<div className="grid gap-3 sm:grid-cols-2">
								{mgmt.members?.map((p: any, j: number) => {
									const slug = slugFromProfileUrl(p.profileUrl);
									return (
										<div key={j} className="flex items-center gap-3 text-sm border rounded-lg p-3 bg-muted/30">
											{p.photoUrl ? (
												<img src={p.photoUrl} alt={p.name}
													className="w-12 h-12 rounded-full object-cover border border-border shrink-0"
													loading="lazy" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
												/>
											) : (
												<div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center border border-border shrink-0">
													<Users className="h-5 w-5 text-muted-foreground" />
												</div>
											)}
											<div className="min-w-0 flex-1">
												<span className="font-medium text-foreground block">{p.name}</span>
												{p.position && <span className="text-muted-foreground text-xs">{p.position}</span>}
												{slug && (
													<Link href={`/prodi/dosen/${slug}`}
														className="text-xs text-primary hover:underline mt-0.5 block">
														Lihat Detail
													</Link>
												)}
											</div>
										</div>
									);
								})}
							</div>
							</div>
						))}
					</div>
				</SectionCard>
			)}

			{data.organizationStructureImageUrl && (
				<SectionCard title="Struktur Organisasi">
					<div className="space-y-4">
						<div className="w-full overflow-hidden rounded-lg border border-border">
							<img
								src={data.organizationStructureImageUrl}
								alt="Struktur Organisasi"
								className="w-full h-auto object-contain"
								loading="lazy"
							/>
						</div>
						{data.organizationStructureDescription && (
							<p className="text-foreground leading-relaxed text-sm whitespace-pre-line">
								{data.organizationStructureDescription}
							</p>
						)}
					</div>
				</SectionCard>
			)}
		</div>
	);
}

function LecturersSection({ data }: { data: any }) {
	const [open, setOpen] = useState<Record<string, boolean>>({});
	const groups: { name: string; note: string; people: any[] }[] = [
		...(data.groups ?? []).map((g: any) => ({ name: g.name, note: `${g.lecturers?.length ?? 0} dosen`, people: g.lecturers ?? [] })),
		{ name: 'Staff', note: `${data.staff?.length ?? 0} orang`, people: data.staff ?? [] },
	].filter((g) => g.people.length > 0);
	const allOpen = groups.every((g) => open[g.name]);

	return (
		<div className="space-y-8">
			{data.headAndSecretary?.length > 0 && (
				<SectionCard title="Ketua & Sekretaris Jurusan">
					<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
						{data.headAndSecretary.map((p: any, i: number) => (
							<LecturerCard key={i} lecturer={p} />
						))}
					</div>
				</SectionCard>
			)}

			{groups.length > 0 && (
				<div className="space-y-3">
					<div className="flex justify-end">
						<button
							type="button"
							onClick={() => setOpen(Object.fromEntries(groups.map((g) => [g.name, !allOpen])))}
							className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline">
							{allOpen ? 'Tutup semua' : 'Buka semua'}
						</button>
					</div>
					{groups.map((g, i) => {
						const expanded = !!open[g.name];
						return (
							<section key={g.name} className="overflow-hidden rounded-lg border bg-card">
								<h3>
									<button
										type="button"
										aria-expanded={expanded}
										aria-controls={`dosen-${i}`}
										onClick={() => setOpen((prev) => ({ ...prev, [g.name]: !prev[g.name] }))}
										className="flex w-full items-center justify-between gap-3 p-4 text-left transition-colors hover:bg-accent/50">
										<span className="min-w-0">
											<span className="block font-semibold text-foreground">{g.name}</span>
											<span className="block text-sm text-muted-foreground">{g.note}</span>
										</span>
										<ChevronDown aria-hidden className={`h-5 w-5 shrink-0 text-muted-foreground transition-transform ${expanded ? 'rotate-180' : ''}`} />
									</button>
								</h3>
								<div id={`dosen-${i}`} hidden={!expanded} className={expanded ? 'grid gap-4 border-t p-4 sm:grid-cols-2 lg:grid-cols-3 animate-in fade-in-0 duration-200' : undefined}>
									{expanded ? g.people.map((lec: any, j: number) => <LecturerCard key={j} lecturer={lec} />) : null}
								</div>
							</section>
						);
					})}
				</div>
			)}
		</div>
	);
}

function LecturerCard({ lecturer }: { lecturer: any }) {
	const slug = slugFromProfileUrl(lecturer.profileUrl);
	return (
		<div className="border rounded-lg p-4 bg-card space-y-2">
			<div className="flex items-start gap-3">
				{lecturer.photoUrl ? (
					<img
						src={lecturer.photoUrl}
						alt={lecturer.name}
						className="w-14 h-14 rounded-full object-cover border border-border shrink-0"
						loading="lazy"
						onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
					/>
				) : (
					<div className="w-14 h-14 rounded-full bg-muted flex items-center justify-center border border-border shrink-0">
						<Users className="h-5 w-5 text-muted-foreground" />
					</div>
				)}
				<div className="min-w-0 flex-1">
					<h4 className="font-semibold text-foreground text-sm">{lecturer.name}</h4>
					{lecturer.position && <p className="text-xs text-muted-foreground">{lecturer.position}</p>}
					{lecturer.nip && <p className="text-xs text-muted-foreground">NIP: {lecturer.nip}</p>}
				</div>
			</div>
			{lecturer.knowledgeGroup && <p className="text-xs text-muted-foreground">KG: {lecturer.knowledgeGroup}</p>}
			{lecturer.email && (
				<p className="text-xs text-muted-foreground">
					<a href={`mailto:${lecturer.email}`} className="hover:text-primary transition-colors">{lecturer.email}</a>
				</p>
			)}
			<div className="flex flex-wrap gap-1.5 pt-1">
				{slug && (
					<Link href={`/prodi/dosen/${slug}`}
						className="inline-flex items-center gap-1 text-xs text-primary hover:underline font-medium">
						Detail
					</Link>
				)}
				{lecturer.googleScholar && <ExtLink href={lecturer.googleScholar} label="Scholar" />}
				{lecturer.scopusUrl && <ExtLink href={lecturer.scopusUrl} label="Scopus" />}
				{lecturer.orcidUrl && <ExtLink href={lecturer.orcidUrl} label="ORCID" />}
				{lecturer.sintaUrl && <ExtLink href={lecturer.sintaUrl} label="SINTA" />}
				{lecturer.repositoryUrl && <ExtLink href={lecturer.repositoryUrl} label="Repo" />}
			</div>
		</div>
	);
}

function ExtLink({ href, label }: { href: string; label: string }) {
	return (
		<a
			href={href}
			target="_blank"
			rel="noopener noreferrer"
			className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
			{label} <ExternalLink className="h-3 w-3" />
		</a>
	);
}

function CurriculumSection({
	data,
	curriculumMeta,
	curriculumByYear,
	curriculumByLevel,
}: {
	data: any;
	curriculumMeta?: {
		availableYears: number[];
		activeYear: number;
		levels?: {
			s1?: { availableYears: number[]; activeYear: number; label?: string };
			s2?: { availableYears: number[]; activeYear: number; label?: string };
		};
	};
	curriculumByYear?: Record<number, any>;
	curriculumByLevel?: {
		s1?: Record<number, any>;
		s2?: Record<number, any>;
	};
}) {
	const { isNew } = useUiConfig();
	const hasS2 =
		(curriculumMeta?.levels?.s2?.availableYears?.length ?? 0) > 0 ||
		Object.keys(curriculumByLevel?.s2 || {}).length > 0;
	const [level, setLevel] = useState<'s1' | 's2'>('s1');
	const levelMeta = curriculumMeta?.levels?.[level];
	const availableYears =
		levelMeta?.availableYears ??
		(level === 's1' ? curriculumMeta?.availableYears ?? [] : []);
	const activeYear = levelMeta?.activeYear ?? curriculumMeta?.activeYear;
	const defaultYear =
		activeYear && availableYears.includes(activeYear)
			? activeYear
			: availableYears[0] ?? null;

	const [selectedYear, setSelectedYear] = useState<number | null>(null);
	const effectiveYear = selectedYear ?? defaultYear;
	const formatRange = (year: number) =>
		level === 's2' ? `${year}-${year + 2}` : `${year}-${year + 4}`;

	const yearMap =
		curriculumByLevel?.[level] ||
		(level === 's1' ? curriculumByYear : undefined) ||
		{};
	const displayData =
		effectiveYear != null && yearMap?.[effectiveYear]
			? yearMap[effectiveYear]
			: level === 's1'
				? data
				: null;
	const issues = useProdiLinkIssues();
	const curriculumUrl = issues[displayData?.curriculumUrl] ? '' : displayData?.curriculumUrl;
	const periodText =
		displayData?.periodLabel ||
		(effectiveYear ? formatRange(effectiveYear) : '');

	return (
		<div className="space-y-10">
			<SectionCard title="Pilih Program & Kurikulum">
				<div className="flex flex-col gap-4">
					{hasS2 && (
						<div className="flex items-center gap-2 flex-wrap">
							<button
								type="button"
								onClick={() => {
									setLevel('s1');
									setSelectedYear(null);
								}}
								className={`rounded-lg border px-4 py-2 text-sm font-medium transition-colors ${
									level === 's1'
										? 'border-primary bg-primary/10 text-primary'
										: 'border-border hover:bg-accent'
								}`}
							>
								S1 Teknik Informatika
							</button>
							<button
								type="button"
								onClick={() => {
									setLevel('s2');
									setSelectedYear(null);
								}}
								className={`rounded-lg border px-4 py-2 text-sm font-medium transition-colors ${
									level === 's2'
										? 'border-primary bg-primary/10 text-primary'
										: 'border-border hover:bg-accent'
								}`}
							>
								S2 Magister Informatika
							</button>
						</div>
					)}
					{availableYears.length > 0 && (
						<div className="flex items-center gap-3 flex-wrap">
							<Select
								value={String(effectiveYear ?? '')}
								onValueChange={(v) => setSelectedYear(parseInt(v, 10))}
							>
								<SelectTrigger className="w-52">
									<SelectValue placeholder="Pilih tahun kurikulum" />
								</SelectTrigger>
								<SelectContent>
									{availableYears.map((y) => (
										<SelectItem key={`${level}-${y}`} value={String(y)}>
											Kurikulum {formatRange(y)}{' '}
											{y === activeYear ? '(Aktif)' : ''}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
							{effectiveYear != null && (
								<span className="text-sm text-muted-foreground">
									Menampilkan {level.toUpperCase()} periode {formatRange(effectiveYear)}
								</span>
							)}
						</div>
					)}
				</div>
			</SectionCard>

			{!displayData && (
				<SectionCard title="Kurikulum">
					<p className="text-sm text-muted-foreground">
						Data kurikulum {level.toUpperCase()} belum tersedia. Jalankan Sync Kurikulum
						dari dashboard.
					</p>
				</SectionCard>
			)}

			{(curriculumUrl || displayData?.officialUrl || displayData?.guidebookUrl) && (
				<SectionCard title="Referensi Resmi">
					<div className="flex flex-wrap gap-3">
						{curriculumUrl && (
							<a
								href={curriculumUrl}
								target="_blank"
								rel="noopener noreferrer"
								className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2.5 text-sm font-medium hover:bg-accent hover:text-accent-foreground transition-colors"
							>
								Halaman Kurikulum {periodText || ''}
								<ExternalLink className="w-3.5 h-3.5 text-muted-foreground" />
							</a>
						)}
						{displayData?.guidebookUrl && (
							<a
								href={displayData.guidebookUrl}
								target="_blank"
								rel="noopener noreferrer"
								className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2.5 text-sm font-medium hover:bg-accent hover:text-accent-foreground transition-colors"
							>
								Guidebook {periodText || ''}
								<ExternalLink className="w-3.5 h-3.5 text-muted-foreground" />
							</a>
						)}
						{displayData?.officialUrl && (
							<a
								href={displayData.officialUrl}
								target="_blank"
								rel="noopener noreferrer"
								className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2.5 text-sm font-medium hover:bg-accent hover:text-accent-foreground transition-colors"
							>
								Daftar Kurikulum Resmi
								<ExternalLink className="w-3.5 h-3.5 text-muted-foreground" />
							</a>
						)}
					</div>
				</SectionCard>
			)}

			{displayData?.graduateProfile?.length > 0 && (
				<SectionCard title="Profil Lulusan">
					<div className="overflow-x-auto">
						<table className="w-full text-sm border-collapse">
							<thead>
								<tr className="border-b bg-muted/50">
									<th className="text-left p-2 font-medium text-muted-foreground w-14">No</th>
									<th className="text-left p-2 font-medium text-muted-foreground">Description</th>
									<th className="text-left p-2 font-medium text-muted-foreground w-[32%]">Profession</th>
								</tr>
							</thead>
							<tbody>
								{displayData.graduateProfile.map((gp: any, i: number) => (
									<tr key={i} className="border-b hover:bg-muted/30 transition-colors align-top">
										<td className="p-2 text-muted-foreground">{gp.no || i + 1}</td>
										<td className="p-2 text-foreground">{gp.description || '-'}</td>
										<td className="p-2 text-foreground whitespace-pre-line">{gp.profession || '-'}</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				</SectionCard>
			)}

			{displayData?.knowledgeGroups?.length > 0 && (
				<SectionCard title="Kelompok Keilmuan">
					<ol className="list-decimal list-inside space-y-1 text-foreground">
						{displayData.knowledgeGroups.map((kg: string, i: number) => (
							<li key={i}>{kg}</li>
						))}
					</ol>
				</SectionCard>
			)}

			{displayData?.structureSummary && (
				<SectionCard title="Struktur Kurikulum">
					<div className="prose prose-sm max-w-none dark:prose-invert whitespace-pre-line">
						{displayData.structureSummary}
					</div>
				</SectionCard>
			)}

			{displayData?.semesters?.length > 0 && (
				<SectionCard title={`Distribusi Mata Kuliah Per Semester${periodText ? ` — Kurikulum ${periodText}` : ''}`}>
					<SemesterTabs semesters={displayData.semesters} />
				</SectionCard>
			)}

			{displayData?.optionalSubjects?.length > 0 && (
				<SectionCard title="Mata Kuliah Pilihan">
					<SubjectTable subjects={displayData.optionalSubjects} />
				</SectionCard>
			)}
		</div>
	);
}

function SemesterTabs({ semesters }: { semesters: any[] }) {
	return (
		<Tabs defaultValue={`sem-${semesters[0]?.semester ?? 1}`} className="w-full">
			<TabsList className="flex flex-wrap gap-1 h-auto">
				{semesters.map(s => (
					<TabsTrigger key={s.semester} value={`sem-${s.semester}`} className="text-xs">
						Sem {s.semester}
					</TabsTrigger>
				))}
			</TabsList>
			{semesters.map(s => (
				<TabsContent key={s.semester} value={`sem-${s.semester}`}>
					<SubjectTable subjects={s.subjects} totalSks={s.totalSks} />
				</TabsContent>
			))}
		</Tabs>
	);
}

function SubjectTable({ subjects, totalSks }: { subjects: any[]; totalSks?: string }) {
	return (
		<div className="overflow-x-auto">
			<table className="w-full text-sm border-collapse">
				<thead>
					<tr className="border-b bg-muted/50">
						<th className="text-left p-2 font-medium text-muted-foreground w-12">No</th>
						<th className="text-left p-2 font-medium text-muted-foreground w-28">Kode</th>
						<th className="text-left p-2 font-medium text-muted-foreground">Mata Kuliah</th>
						<th className="text-center p-2 font-medium text-muted-foreground w-16">SKS</th>
						<th className="text-left p-2 font-medium text-muted-foreground w-28">Prasyarat</th>
					</tr>
				</thead>
				<tbody>
					{subjects.map((sub, i) => {
						const rpsSlug = sub.rpsUrl ? slugFromProfileUrl(sub.rpsUrl) : '';
						return (
							<tr key={i} className="border-b hover:bg-muted/30 transition-colors">
								<td className="p-2 text-muted-foreground">{sub.no || i + 1}</td>
								<td className="p-2 font-mono text-xs">{sub.code}</td>
								<td className="p-2 text-foreground">
									{rpsSlug ? (
										<Link href={`/prodi/curriculum/${rpsSlug}`}
											className="text-primary hover:underline font-medium">
											{sub.name}
										</Link>
									) : sub.name}
									{sub.rpsUrl && (
										<a href={sub.rpsUrl} target="_blank" rel="noopener noreferrer"
											className="ml-2 text-muted-foreground hover:text-primary text-xs inline-flex items-center gap-0.5">
											RPS <ExternalLink className="w-3 h-3" />
										</a>
									)}
								</td>
								<td className="p-2 text-center">{sub.sks}</td>
								<td className="p-2 text-muted-foreground text-xs">{sub.prerequisite || '–'}</td>
							</tr>
						);
					})}
				</tbody>
				{totalSks && (
					<tfoot>
						<tr className="border-t bg-muted/50 font-semibold">
							<td colSpan={3} className="p-2 text-right">Total SKS</td>
							<td className="p-2 text-center">{totalSks}</td>
							<td />
						</tr>
					</tfoot>
				)}
			</table>
		</div>
	);
}

function AccreditationSection({ data }: { data: any }) {
	const [preview, setPreview] = useState<{ title: string; url: string } | null>(null);
	/** Layar sempit / sentuh: PDF publik non-Google pakai Google Docs Viewer, bukan iframe PDF langsung. */
	const [preferGoogleDocsPdf, setPreferGoogleDocsPdf] = useState(false);
	const [selectedLevel, setSelectedLevel] = useState<'s1' | 's2' | 's3'>('s1');

	useEffect(() => {
		const narrow = window.matchMedia('(max-width: 768px)');
		const coarse = window.matchMedia('(pointer: coarse)');
		const update = () => setPreferGoogleDocsPdf(narrow.matches || coarse.matches);
		update();
		narrow.addEventListener('change', update);
		coarse.addEventListener('change', update);
		return () => {
			narrow.removeEventListener('change', update);
			coarse.removeEventListener('change', update);
		};
	}, []);
	const levels = [
		{ key: 's1', label: 'Undergraduate (S1)' },
		{ key: 's2', label: 'Master (S2)' },
		{ key: 's3', label: 'Doctoral (S3)' },
	] as const;
	const issues = useProdiLinkIssues();
	const isImageUrl = (url: string): boolean => /\.(png|jpe?g|webp|gif)(\?|$)/i.test(url);
	const active = levels.find((x) => x.key === selectedLevel) || levels[0];
	const levelData = data?.[active.key];
	const items = levelData?.items ?? [];
	let lastGroup = '';

	return (
		<div className="space-y-10">
			<SectionCard title="Akreditasi">
				<div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 mb-4">
					<p className="text-sm text-muted-foreground">Pilih Jenjang Akreditasi:</p>
					<Select value={active.key} onValueChange={(v) => setSelectedLevel(v as 's1' | 's2' | 's3')}>
						<SelectTrigger className="w-full sm:w-60">
							<SelectValue placeholder="Pilih jenjang" />
						</SelectTrigger>
						<SelectContent>
							{levels.map((lvl) => (
								<SelectItem key={lvl.key} value={lvl.key}>
									{lvl.label}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>

				{levelData?.sourceUrl && !issues[levelData.sourceUrl] && (
					<a
						href={levelData.sourceUrl}
						target="_blank"
						rel="noopener noreferrer"
						className="inline-flex items-center gap-1.5 mb-4 text-sm text-primary hover:underline"
					>
						Sumber resmi {active.label}
						<ExternalLink className="w-3.5 h-3.5" />
					</a>
				)}

				{items.length > 0 ? (
					<div className="overflow-x-auto">
						<table className="w-full text-sm border-collapse">
							<thead>
								<tr className="border-b bg-muted/50">
									<th className="text-left p-2 font-medium text-muted-foreground w-56">Kategori/Periode</th>
									<th className="text-left p-2 font-medium text-muted-foreground">Judul Dokumen</th>
									<th className="text-left p-2 font-medium text-muted-foreground w-36">Download</th>
								</tr>
							</thead>
							<tbody>
								{items.map((item: any, i: number) => {
									const currentGroup = item.group || item.yearLabel || '-';
									const showGroup = currentGroup !== lastGroup;
									lastGroup = currentGroup;
									return (
										<tr key={i} className="border-b hover:bg-muted/30 transition-colors">
											<td className="p-2 text-foreground">
												{showGroup ? currentGroup : ''}
											</td>
											<td className="p-2 text-foreground">
												{item.title}
											</td>
											<td className="p-2">
												{issues[item.downloadUrl] === 'gone' ? (
													<LinkIssueNote issue="gone" />
												) : item.downloadUrl ? (
													<div className="flex flex-wrap gap-3 items-center">
														<button
															type="button"
															onClick={() => setPreview({ title: item.title, url: item.downloadUrl })}
															className="inline-flex items-center gap-1 text-primary hover:underline"
														>
															Buka
															<ExternalLink className="w-3.5 h-3.5" />
														</button>
													</div>
												) : (
													<span className="text-muted-foreground">-</span>
												)}
											</td>
										</tr>
									);
								})}
							</tbody>
						</table>
					</div>
				) : (
					<p className="text-sm text-muted-foreground">
						Belum tersedia.
					</p>
				)}
			</SectionCard>
			<Dialog open={!!preview} onOpenChange={(open) => { if (!open) setPreview(null); }}>
				<DialogContent
					className={cn(
						'flex w-[calc(100vw-1rem)] max-w-5xl flex-col gap-0 overflow-hidden p-4 pt-12 sm:w-[min(95vw,64rem)] sm:gap-3 sm:p-6 sm:pt-6',
						'max-h-[min(92dvh,92vh)]',
					)}>
					<DialogHeader className="shrink-0 space-y-1 pr-10 text-left">
						<DialogTitle className="line-clamp-2 break-words text-base leading-snug sm:text-lg">
							{preview?.title || 'Preview Dokumen'}
						</DialogTitle>
					</DialogHeader>

					<div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
						{preview?.url ? (
							isImageUrl(preview.url) ? (
								<div className="flex max-h-[min(58dvh,calc(100dvh-11rem))] min-h-[10rem] w-full items-center justify-center overflow-auto rounded-md border border-border/80 bg-muted/20 p-2 sm:max-h-[min(65dvh,calc(100dvh-12rem))]">
									<img
										src={toAccreditationImageSrc(preview.url)}
										alt={preview.title}
										className="h-auto max-h-full w-full object-contain"
									/>
								</div>
							) : (
								<div
									className={cn(
										'relative w-full flex-shrink-0 overflow-hidden rounded-md border border-border/80 bg-muted/20',
										'h-[min(62dvh,calc(100dvh-10.5rem))] sm:h-[min(70dvh,calc(100dvh-12rem))]',
									)}>
									<iframe
										src={toAccreditationIframeSrc(preview.url, preferGoogleDocsPdf)}
										title={preview.title}
										className="absolute inset-0 h-full w-full border-0 bg-background"
										allow="fullscreen"
										referrerPolicy="strict-origin-when-cross-origin"
									/>
								</div>
							)
						) : null}

						{preview?.url && (
							<a
								href={toDocumentHref(preview.url)}
								target="_blank"
								rel="noopener noreferrer"
								className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 self-start rounded-lg border border-border px-4 text-sm font-semibold text-foreground hover:bg-accent"
							>
								Buka berkas di tab baru
								<ExternalLink className="w-3.5 h-3.5" />
							</a>
						)}
					</div>
				</DialogContent>
			</Dialog>
		</div>
	);
}

function LaboratoriesSection({ data }: { data: any }) {
	const { isNew } = useUiConfig();
	if (isNew) {
		const groups = [
			{ title: 'Laboratorium Pengajaran', type: 'teaching', labs: data.teaching ?? [] },
			{ title: 'Laboratorium Riset', type: 'research', labs: data.research ?? [] },
		];
		return (
			<div className="space-y-12">
				{groups
					.filter((g) => g.labs.length > 0)
					.map((g) => (
						<section key={g.type} aria-label={g.title}>
							<h2 className="mb-4 text-xl font-bold text-foreground">{g.title}</h2>
							<ul className="grid gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
								{g.labs.map((lab: any, i: number) => (
									<li key={i}>
										<PhotoCard
											href={`/prodi/laboratorium/${g.type}/${i}`}
											image={lab.imageUrls?.[0] || lab.imageUrl}
											title={lab.name}
											text={lab.description}
										/>
									</li>
								))}
							</ul>
						</section>
					))}
			</div>
		);
	}
	return (
		<div className="space-y-10">
			{data.teaching?.length > 0 && (
				<SectionCard title="Laboratorium Pengajaran">
					<div className="grid gap-4 md:grid-cols-2">
						{data.teaching.map((lab: any, i: number) => (
							<LabCard key={i} lab={lab} type="teaching" index={i} />
						))}
					</div>
				</SectionCard>
			)}

			{data.research?.length > 0 && (
				<SectionCard title="Laboratorium Riset">
					<div className="grid gap-4 md:grid-cols-2">
						{data.research.map((lab: any, i: number) => (
							<LabCard key={i} lab={lab} type="research" index={i} />
						))}
					</div>
				</SectionCard>
			)}
		</div>
	);
}

function LabCard({ lab, type, index }: { lab: any; type: string; index: number }) {
	const thumb = lab.imageUrls?.[0] || lab.imageUrl;
	return (
		<div className="border rounded-lg overflow-hidden bg-card">
			{thumb && (
				<img
					src={thumb}
					alt={lab.name}
					className="w-full h-40 object-cover"
					loading="lazy"
					onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
				/>
			)}
			<div className="p-5 space-y-2">
				<h4 className="font-semibold text-foreground flex items-center gap-2">
					<FlaskConical className="h-4 w-4 text-primary" />
					{lab.name}
				</h4>
				{lab.description && (
					<p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-line line-clamp-4">{lab.description}</p>
				)}
				<Link href={`/prodi/laboratorium/${type}/${index}`}
					className="inline-flex items-center gap-1 text-xs text-primary hover:underline font-medium pt-1">
					Lihat Detail
				</Link>
			</div>
		</div>
	);
}

function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
	const { isNew } = useUiConfig();
	if (isNew) {
		return (
			<section className="ui-block" aria-label={title}>
				<h2 className="text-xl font-bold text-foreground">{title}</h2>
				<div className="min-w-0">{children}</div>
			</section>
		);
	}
	return (
		<div className="bg-card border rounded-xl p-6 shadow-sm">
			<h3 className="text-lg font-bold text-foreground mb-4 border-b pb-2">{title}</h3>
			{children}
		</div>
	);
}
