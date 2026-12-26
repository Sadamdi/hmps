import { softNavigate } from '@/lib/page-transitions';
import AIChat from '@/components/public/ai-chat-lazy';
import Footer from '@/components/public/footer';
import Navbar from '@/components/public/navbar';
import { CrumbBar } from '@/revamp/crumb-bar';
import { useQuery } from '@tanstack/react-query';
import {
	BookOpen,
	ExternalLink,
	FileText,
	Loader2,
	type LucideIcon,
} from 'lucide-react';
import { LinkIssueNote, useProdiLinkIssues } from '@/components/prodi/link-issues';
import { useEffect } from 'react';
import { useParams } from 'wouter';

function normalizeSlug(raw: string): string {
	try {
		const u = new URL(raw, 'https://informatika.uin-malang.ac.id');
		const parts = u.pathname.split('/').filter(Boolean);
		return (parts[parts.length - 1] || '').toLowerCase().trim();
	} catch {
		return raw.replace(/\/+$/, '').split('/').pop()?.toLowerCase().trim() || '';
	}
}

function getAllCurriculumSources(data: any): any[] {
	const sources: any[] = [];
	const legacy = data?.curriculum ?? data?.content?.curriculum;
	if (legacy) sources.push(legacy);
	const byYear = data?.curriculumByYear;
	if (byYear && typeof byYear === 'object') {
		for (const yearData of Object.values(byYear)) {
			if (yearData) sources.push(yearData);
		}
	}
	return sources;
}

function getCurriculum(data: any) {
	return data?.curriculum ?? data?.content?.curriculum ?? null;
}

function slugFromCode(code: string): string {
	return (code || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

function findSubjectBySlug(data: any, slug: string) {
	const norm = slug.toLowerCase().trim();
	for (const curriculum of getAllCurriculumSources(data)) {
		const { semesters = [], optionalSubjects = [] } = curriculum;
		for (const sem of semesters) {
			for (const sub of sem.subjects || []) {
				if (sub.rpsUrl && normalizeSlug(sub.rpsUrl) === norm) {
					return { ...sub, semesterNum: sem.semester };
				}
				if (sub.code && slugFromCode(sub.code) === norm) {
					return { ...sub, semesterNum: sem.semester };
				}
			}
		}
		for (const sub of optionalSubjects) {
			if (sub.rpsUrl && normalizeSlug(sub.rpsUrl) === norm) {
				return { ...sub, semesterNum: null };
			}
			if (sub.code && slugFromCode(sub.code) === norm) {
				return { ...sub, semesterNum: null };
			}
		}
	}
	return null;
}

function findRpsResources(data: any, slug: string) {
	const norm = slug.toLowerCase().trim();
	for (const curriculum of getAllCurriculumSources(data)) {
		const resources = curriculum?.subjectRpsResources;
		if (!Array.isArray(resources)) continue;
		const found = resources.find((r: any) => (r.slug || '').toLowerCase() === norm);
		if (found) return found;
	}
	return null;
}

type Resource = { label?: string; url: string };

/** Berkas yang sudah dihapus tetap disebut tanpa tautan; yang dikunci tetap bisa dicoba dengan akun kampus. */
function ResourceCard({ title, icon: Icon, items }: { title: string; icon: LucideIcon; items?: Resource[] }) {
	const issues = useProdiLinkIssues();
	const box = 'flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 py-2.5 text-sm font-medium';
	const locked = items?.some((m) => issues[m.url] === 'restricted');
	return (
		<section className="bg-card border rounded-xl p-6 md:p-8 shadow-sm">
			<h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
				<Icon aria-hidden className="w-5 h-5 text-primary" />
				{title}
			</h2>
			{items?.length ? (
				<ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
					{items.map((m, i) => {
						const issue = issues[m.url];
						const body = (
							<>
								<Icon aria-hidden className="w-4 h-4 text-primary shrink-0" />
								<span className="min-w-0 flex-1 break-words">{m.label || `Berkas ${i + 1}`}</span>
								{issue ? <LinkIssueNote issue={issue} /> : <ExternalLink aria-hidden className="w-3.5 h-3.5 shrink-0 text-muted-foreground" />}
							</>
						);
						return (
							<li key={i}>
								{issue === 'gone' ? (
									<span className={`${box} border-dashed text-muted-foreground`}>{body}</span>
								) : (
									<a href={m.url} target="_blank" rel="noopener noreferrer" className={`${box} hover:bg-accent hover:text-accent-foreground transition-colors`}>
										{body}
									</a>
								)}
							</li>
						);
					})}
				</ul>
			) : (
				<p className="text-sm text-muted-foreground">Belum tersedia.</p>
			)}
			{locked ? (
				<p className="mt-4 text-sm text-muted-foreground">Berkas bertanda "Perlu izin" dikunci pemiliknya. Coba masuk dengan akun Google kampus.</p>
			) : null}
		</section>
	);
}

export default function CurriculumSubjectPage() {
	const { slug } = useParams<{ slug: string }>();

	const { data, isLoading } = useQuery<any>({
		queryKey: ['/api/prodi'],
	});

	const subject = findSubjectBySlug(data, slug);
	const resources = findRpsResources(data, slug);
	const hasContent = !!(subject || resources);
	const displayName = subject?.name || resources?.subjectName || 'Mata Kuliah';

	useEffect(() => {
		if (hasContent) {
			document.title = `${displayName} | Kurikulum Teknik Informatika UIN Malang`;
		}
	}, [hasContent, displayName]);

	const scrollToSection = (sectionId: string) => {
		softNavigate(`/#${sectionId}`);
	};

	return (
		<div className="min-h-screen bg-background relative">
			<Navbar activeSection="prodi" scrollToSection={scrollToSection} />

			<CrumbBar
				items={[
					{ label: 'Beranda', href: '/' },
					{ label: 'Prodi', href: '/prodi' },
					{ label: displayName },
				]}
			/>

			{isLoading ? (
				<div className="py-24 flex justify-center">
					<Loader2 className="h-8 w-8 animate-spin text-primary" />
				</div>
			) : !hasContent ? (
				<div className="py-24 text-center text-muted-foreground">
					<p>Mata kuliah tidak ditemukan.</p>
				</div>
			) : (
				<div className="max-w-4xl mx-auto px-4 py-12 space-y-8">
					{/* Header */}
					<div className="bg-card border rounded-xl p-6 md:p-8 shadow-sm">
						<h1 className="text-2xl md:text-3xl font-bold mb-4">{displayName}</h1>
						<div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
							{subject?.code && (
								<span>Kode: <span className="font-medium text-foreground">{subject.code}</span></span>
							)}
							{subject?.sks && (
								<span>SKS: <span className="font-medium text-foreground">{subject.sks}</span></span>
							)}
							{subject?.semesterNum && (
								<span>Semester: <span className="font-medium text-foreground">{subject.semesterNum}</span></span>
							)}
							{subject?.prerequisite && subject.prerequisite !== '–' && subject.prerequisite !== '-' && (
								<span>Prasyarat: <span className="font-medium text-foreground">{subject.prerequisite}</span></span>
							)}
						</div>
						{subject?.rpsUrl && (
							<a
								href={subject.rpsUrl}
								target="_blank"
								rel="noopener noreferrer"
								className="inline-flex items-center gap-1.5 mt-4 text-sm text-primary hover:underline"
							>
								<ExternalLink className="w-3.5 h-3.5" />
								Lihat halaman RPS
							</a>
						)}
					</div>

					<ResourceCard title="Materi PPT" icon={BookOpen} items={resources?.materiPpt} />
					<ResourceCard title="Link File" icon={FileText} items={resources?.linkFile} />
				</div>
			)}

			<Footer />
			<AIChat
				pageContext={{
					path: `/prodi/curriculum/${slug}`,
					permissions: [],
					pageData: {
						title: displayName,
						excerpt: 'Detail Mata Kuliah - Kurikulum Prodi Teknik Informatika',
					},
				}}
			/>
		</div>
	);
}
