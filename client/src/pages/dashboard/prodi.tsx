import DashboardLayout from '@/components/dashboard/dashboard-layout';
import { safeHtml } from '@/lib/safe-html';
import { DashboardHintCard } from '@/components/dashboard/dashboard-hint-card';
import RichTextEditor from '@/components/dashboard/rich-text-editor';
import { ContentEnhanceButton } from '@/components/dashboard/content-enhance-button';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog';
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { usePermissionGuardAny } from '@/hooks/use-permission-guard';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/lib/auth';
import { apiRequest } from '@/lib/queryClient';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
	AlertCircle,
	BookOpen,
	CalendarDays,
	CheckCircle2,
	ChevronDown,
	ExternalLink,
	FlaskConical,
	GraduationCap,
	ImageIcon,
	Link2,
	Loader2,
	Pencil,
	Plus,
	RefreshCw,
	Save,
	ShieldCheck,
	Trash2,
	Users,
} from 'lucide-react';
import { buildSimpleEncoPageData } from '@shared/dashboard-enco-context';
import RevampStyles from '@/revamp/styles';
import { buildDefaultStudentHub, DEFAULT_SCHOLARSHIPS } from '@shared/prodi-student-hub';
import { PortalEditor, StudentGuideEditor } from './prodi-portal-editor';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { cn } from '@/lib/utils';
import {
	AccreditationEditor,
	AnnouncementsEditor,
	CurriculumEditor,
	LaboratoryEditor,
	LecturerEditor,
	ProfileEditor,
	ScholarshipEditor,
	StudentHubResourceEditor,
} from './prodi-editors';

const GuideEditor = lazy(() => import('@/revamp/world/guide-editor'));

export default function DashboardProdi() {
	usePermissionGuardAny(['prodi.view', 'prodi.edit', 'prodi.sync']);
	const { hasSpecificPermission } = useAuth();
	const { toast } = useToast();
	const queryClient = useQueryClient();

	const canEdit = hasSpecificPermission('prodi.edit');
	const canSync = hasSpecificPermission('prodi.sync');

	const { data: doc, isLoading } = useQuery<any>({
		queryKey: ['/api/prodi/manage'],
	});

	const [autoSync, setAutoSync] = useState(true);
	const [announcementIntervalDays, setAnnouncementIntervalDays] = useState(1);
	const [localContent, setLocalContent] = useState<any>(null);
	const [dirty, setDirty] = useState(false);
	const [selectedCurriculumYear, setSelectedCurriculumYear] = useState<number | null>(null);

	useEffect(() => {
		if (doc) {
			setAutoSync(doc.autoSyncEnabled ?? true);
			setAnnouncementIntervalDays(doc.announcementSyncIntervalDays ?? 1);
			setLocalContent(doc.content ? JSON.parse(JSON.stringify(doc.content)) : {});
		}
	}, [doc]);

	const saveMutation = useMutation({
		mutationFn: async (payload: any) => {
			const res = await apiRequest('PUT', '/api/prodi/manage', payload);
			return res.json();
		},
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: ['/api/prodi/manage'] });
			queryClient.invalidateQueries({ queryKey: ['/api/prodi'] });
			setDirty(false);
			toast({ title: 'Berhasil', description: 'Konten prodi berhasil disimpan' });
		},
		onError: () => {
			toast({ title: 'Error', description: 'Gagal menyimpan konten', variant: 'destructive' });
		},
	});

	const [pendingSyncScope, setPendingSyncScope] = useState<string | null>(null);
	const [confirmOverwrite, setConfirmOverwrite] = useState<{ years: number[]; scope: string } | null>(null);
	const [calendarUploadYear, setCalendarUploadYear] = useState('2026');
	const calendarFileRef = useRef<HTMLInputElement>(null);

	const calendarUploadMutation = useMutation({
		mutationFn: async (params: { yearStart: number; file: File }) => {
			const formData = new FormData();
			formData.append('yearStart', String(params.yearStart));
			formData.append('yearEnd', String(params.yearStart + 1));
			formData.append('file', params.file);
			const res = await apiRequest('POST', '/api/prodi/calendar/upload', formData);
			return res.json();
		},
		onSuccess: (data: any) => {
			toast({
				title: 'PDF kalender terunggah',
				description: data?.pdfUrl
					? `Tersimpan di ${data.pdfUrl}`
					: 'File tersimpan di server production.',
			});
			queryClient.invalidateQueries({ queryKey: ['/api/prodi/manage'] });
			queryClient.invalidateQueries({ queryKey: ['/api/prodi'] });
			if (calendarFileRef.current) calendarFileRef.current.value = '';
		},
		onError: (err: any) => {
			toast({
				title: 'Upload gagal',
				description: err?.message || 'Gagal mengunggah PDF kalender',
				variant: 'destructive',
			});
		},
	});

	const syncMutation = useMutation({
		mutationFn: async (params: { scope: string; overwrite?: boolean }) => {
			const res = await apiRequest('POST', '/api/prodi/sync/run', {
				scope: params.scope,
				overwrite: params.overwrite ?? false,
			});
			const body = await res.json().catch(() => ({}));
			if (!res.ok) {
				throw new Error(body.message || body.summary?.error || 'Sinkronisasi gagal');
			}
			return body;
		},
		onSuccess: (data: any) => {
			if (data.needsConfirm) {
				const years: number[] = data.curriculumNeedsConfirmYears
					?? (data.curriculumTargetYear ? [data.curriculumTargetYear] : []);
				setConfirmOverwrite({ years, scope: 'curriculum' });
				toast({ title: 'Konfirmasi', description: data.message });
				return;
			}
			const s = data.summary;
			const calPart =
				s?.calendarYears?.length != null
					? ` Kalender: ${s.calendarYears.length} tahun, pengumuman ${s.announcementCount ?? 0}, template PKL ${s.pklTemplates ?? 0}.`
					: '';
			const desc = s
				? `Sejarah ~${s.profileHistoryLen ?? 0} karakter, dosen ${s.lecturerLinks ?? 0}, semester ${s.semestersCount ?? 0}, MK pilihan ${s.optionalSubjectsCount ?? 0}, lab ${(s.teachingLabs ?? 0) + (s.researchLabs ?? 0)}.${calPart}`
				: (data.message ?? 'Selesai');
			toast({ title: data.message || 'Sinkronisasi selesai', description: desc });
			queryClient.invalidateQueries({ queryKey: ['/api/prodi/manage'] });
			queryClient.invalidateQueries({ queryKey: ['/api/prodi'] });
		},
		onError: (err: any) => {
			toast({ title: 'Error', description: err?.message || 'Gagal menjalankan sinkronisasi', variant: 'destructive' });
		},
	});

	const handleSyncConfirmed = useCallback((scope: string) => {
		setPendingSyncScope(null);
		const targetYear = doc?.targetSyncYear ?? doc?.activeAcademicYear;
		const touchesCurriculum = scope === 'all' || scope === 'curriculum';
		const yearExists = touchesCurriculum && targetYear && (doc?.curriculumYears ?? []).includes(targetYear);
		if (yearExists) {
			setConfirmOverwrite({ years: [targetYear], scope });
		} else {
			syncMutation.mutate({ scope });
		}
	}, [doc, syncMutation]);

	const handleSave = useCallback(() => {
		if (!canEdit) return;
		const payload: any = {
			autoSyncEnabled: autoSync,
			announcementSyncIntervalDays: announcementIntervalDays,
		};
		if (localContent) payload.content = localContent;
		const activeYear = doc?.activeAcademicYear ?? new Date().getFullYear();
		const years: number[] = doc?.curriculumYears ?? [];
		const curYear = selectedCurriculumYear ?? (years.includes(activeYear) ? activeYear : years[0]);
		if (curYear && payload.content?.curriculum) {
			payload.curriculumYear = curYear;
		}
		saveMutation.mutate(payload);
	}, [canEdit, autoSync, announcementIntervalDays, localContent, saveMutation, selectedCurriculumYear, doc]);

	const handleToggleAutoSync = useCallback((checked: boolean) => {
		setAutoSync(checked);
		setDirty(true);
	}, []);

	const updateField = useCallback((section: string, field: string, value: any) => {
		setLocalContent((prev: any) => {
			const next = { ...prev };
			if (!next[section]) next[section] = {};
			next[section] = { ...next[section], [field]: value };
			return next;
		});
		setDirty(true);
	}, []);

	const hub = useMemo(() => buildDefaultStudentHub(localContent?.studentHub), [localContent?.studentHub]);

	const prodiPageDataForEnco = useMemo(() => {
		if (isLoading || !localContent) {
			return buildSimpleEncoPageData(
				'prodi',
				'prodi.permissions_loading',
				'Memuat konten Program Studi dari server.',
			);
		}
		return buildSimpleEncoPageData(
			'prodi',
			'prodi.main',
			'Kelola konten Prodi S1 Teknik Informatika: sync dari sumber, profil, dosen, kurikulum, laboratorium.',
		);
	}, [isLoading, localContent]);

	if (isLoading || !localContent) {
		return (
			<DashboardLayout title="Prodi" pageContextExtra={{ pageData: prodiPageDataForEnco }}>
				<div className="flex justify-center py-24">
					<Loader2 className="h-8 w-8 animate-spin text-primary" />
				</div>
			</DashboardLayout>
		);
	}

	const syncStatus = doc?.syncStatus;
	const lastAutoSync = doc?.lastAutoSyncAt ? new Date(doc.lastAutoSyncAt).toLocaleString('id-ID') : '—';
	const lastManualSync = doc?.lastManualSyncAt ? new Date(doc.lastManualSyncAt).toLocaleString('id-ID') : '—';

	return (
		<DashboardLayout title="Prodi" pageContextExtra={{ pageData: prodiPageDataForEnco }}>
			<div className="space-y-6">
				<div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
					<div>
						<h1 className="text-2xl font-bold tracking-tight">Prodi S1 Teknik Informatika</h1>
						<p className="text-muted-foreground text-sm mt-1">
							Kelola konten halaman program studi
						</p>
					</div>
					<div className="flex items-center gap-3">
						{canSync && (
							<DropdownMenu>
								<DropdownMenuTrigger asChild>
									<Button
										variant="outline"
										disabled={syncMutation.isPending || syncStatus === 'syncing'}>
										<RefreshCw className={`h-4 w-4 mr-2 ${syncStatus === 'syncing' || syncMutation.isPending ? 'animate-spin' : ''}`} />
										{syncStatus === 'syncing' || syncMutation.isPending ? 'Sedang Sync...' : 'Sync'}
										<ChevronDown className="h-4 w-4 ml-1" />
									</Button>
								</DropdownMenuTrigger>
							<DropdownMenuContent align="end">
								<DropdownMenuItem onClick={() => setPendingSyncScope('all')}>
									Sync Semua
								</DropdownMenuItem>
								<DropdownMenuItem onClick={() => setPendingSyncScope('profile')}>
									Sync Profil
								</DropdownMenuItem>
								<DropdownMenuItem onClick={() => setPendingSyncScope('lecturers')}>
									Sync Dosen
								</DropdownMenuItem>
								<DropdownMenuItem onClick={() => setPendingSyncScope('curriculum')}>
									Sync Kurikulum
								</DropdownMenuItem>
								<DropdownMenuItem onClick={() => setPendingSyncScope('labs')}>
									Sync Laboratorium
								</DropdownMenuItem>
								<DropdownMenuItem onClick={() => setPendingSyncScope('accreditation')}>
									Sync Akreditasi
								</DropdownMenuItem>
								<DropdownMenuItem onClick={() => setPendingSyncScope('academicCalendar')}>
									Sync Kalender Akademik
								</DropdownMenuItem>
								<DropdownMenuItem onClick={() => setPendingSyncScope('studentResources')}>
									Sync Portal / Skripsi / PKL / Pengumuman
								</DropdownMenuItem>
							</DropdownMenuContent>
							</DropdownMenu>
						)}
						{canEdit && (
							<Button onClick={handleSave} disabled={saveMutation.isPending || !dirty}>
								{saveMutation.isPending ? (
									<Loader2 className="h-4 w-4 mr-2 animate-spin" />
								) : (
									<Save className="h-4 w-4 mr-2" />
								)}
								Simpan
							</Button>
						)}
					</div>
				</div>

				<DashboardHintCard
					title="Ringkasan: Sync & simpan halaman Prodi"
					variant="green"
					storageKey="dashboard-prodi-overview"
					description="Konten Program Studi S1 Teknik Informatika UIN Malang diisi per tab di bawah. Tombol Simpan mengirim seluruh perubahan lokal; Sync Sekarang mengambil data dari sumber resmi prodi (bisa menimpa bagian yang di-sync).">
					<ul className="list-disc list-inside space-y-1.5 text-sm">
						<li>
							<strong>Langkah umum</strong>: sunting di tab yang relevan → klik <strong>Simpan</strong> (ikon centang hijau saat ada perubahan) → setelah sync, baca toast ringkasan dan cek satu tab sebagai sampel.
						</li>
						<li>
							<strong>Jika sync gagal</strong>: baca pesan error; jangan simpan bersamaan saat status masih &quot;Sedang Sync&quot;; hubungi admin untuk URL sumber.
						</li>
						<li>
							<strong>Izin</strong>: <code className="text-xs bg-muted px-1 rounded">prodi.edit</code> untuk menyimpan; <code className="text-xs bg-muted px-1 rounded">prodi.sync</code> untuk Sync Sekarang; <code className="text-xs bg-muted px-1 rounded">prodi.view</code> untuk hanya melihat.
						</li>
					</ul>
				</DashboardHintCard>

				{/* Status cards */}
				<div className="grid gap-4 sm:grid-cols-3">
					<Card>
						<CardHeader className="pb-2">
							<CardTitle className="text-sm font-medium">Mode Update</CardTitle>
						</CardHeader>
						<CardContent>
							<div className="flex items-center gap-3">
								<Switch aria-label="Auto Update"
									checked={autoSync}
									onCheckedChange={handleToggleAutoSync}
									disabled={!canEdit}
								/>
								<span className="text-sm text-foreground">
									{autoSync ? 'Auto Update (Bulanan)' : 'Manual Update'}
								</span>
							</div>
						</CardContent>
					</Card>
					<Card>
						<CardHeader className="pb-2">
							<CardTitle className="text-sm font-medium">Sync Terakhir</CardTitle>
						</CardHeader>
						<CardContent className="space-y-1">
							<p className="text-xs text-muted-foreground">Auto: {lastAutoSync}</p>
							<p className="text-xs text-muted-foreground">Manual: {lastManualSync}</p>
						</CardContent>
					</Card>
					<Card>
						<CardHeader className="pb-2">
							<CardTitle className="text-sm font-medium">Status</CardTitle>
						</CardHeader>
						<CardContent>
							{syncStatus === 'syncing' ? (
								<div className="flex items-center gap-2 text-sm text-amber-600">
									<RefreshCw className="h-4 w-4 animate-spin" /> Sedang sinkronisasi...
								</div>
							) : syncStatus === 'error' ? (
								<div className="flex items-center gap-2 text-sm text-destructive">
									<AlertCircle className="h-4 w-4" /> Error: {doc?.lastSyncError}
								</div>
							) : (
								<div className="flex items-center gap-2 text-sm text-green-600">
									<CheckCircle2 className="h-4 w-4" /> Idle
								</div>
							)}
						</CardContent>
					</Card>
				</div>

				{doc?.syncWarnings?.length ? (
					<Card>
						<CardHeader className="pb-2">
							<CardTitle className="flex items-center gap-2 text-sm font-medium"><AlertCircle className="h-4 w-4 text-amber-600" /> Sumber yang belum terbaca</CardTitle>
						</CardHeader>
						<CardContent>
							<ul className="list-inside list-disc space-y-1 text-sm">{doc.syncWarnings.map((w: string) => <li key={w}>{w}</li>)}</ul>
						</CardContent>
					</Card>
				) : null}

				{/* Content editor tabs */}
				<Tabs defaultValue="profil" className="w-full">
					<TabsList className="flex flex-wrap w-full h-auto gap-1 justify-start">
						<TabsTrigger value="profil" className="gap-2">
							<GraduationCap className="h-4 w-4" /> Profil
						</TabsTrigger>
						<TabsTrigger value="panduan" className="gap-2">
							<BookOpen className="h-4 w-4" /> Panduan calon mahasiswa
						</TabsTrigger>
						<TabsTrigger value="dosen" className="gap-2">
							<Users className="h-4 w-4" /> Dosen
						</TabsTrigger>
						<TabsTrigger value="kurikulum" className="gap-2">
							<BookOpen className="h-4 w-4" /> Kurikulum
						</TabsTrigger>
						<TabsTrigger value="laboratorium" className="gap-2">
							<FlaskConical className="h-4 w-4" /> Laboratorium
						</TabsTrigger>
						<TabsTrigger value="akreditasi" className="gap-2">
							<ShieldCheck className="h-4 w-4" /> Akreditasi
						</TabsTrigger>
						<TabsTrigger value="kalender" className="gap-2">
							<CalendarDays className="h-4 w-4" /> Kalender
						</TabsTrigger>
						<TabsTrigger value="portal" className="gap-2">
							<Link2 className="h-4 w-4" /> Portal
						</TabsTrigger>
						<TabsTrigger value="skripsi" className="gap-2">
							Skripsi
						</TabsTrigger>
						<TabsTrigger value="pkl" className="gap-2">
							PKL
						</TabsTrigger>
						<TabsTrigger value="beasiswa" className="gap-2">
							Beasiswa
						</TabsTrigger>
						<TabsTrigger value="pengumuman" className="gap-2">
							Pengumuman
						</TabsTrigger>
					</TabsList>

					<TabsContent value="profil" className="space-y-6 mt-6">
						<DashboardHintCard
							title="Panduan tab: Profil Prodi"
							variant="green"
							storageKey="dashboard-prodi-tab-profil"
							description="Profil program studi: visi, misi, sejarah singkat, dan informasi umum S1 Teknik Informatika UIN Maulana Malik Ibrahim Malang untuk ditampilkan di halaman publik /prodi.">
							<ul className="list-disc list-inside space-y-1.5 text-sm">
								<li>
									<strong>Langkah</strong>: isi field teks sesuai label → gunakan rich text bila tersedia dengan heading yang jelas → <strong>Simpan</strong> di header halaman.
								</li>
								<li>
									<strong>Contoh valid</strong>: paragraf yang menyebut program studi secara eksplisit (<em>Teknik Informatika, Fakultas Sains dan Teknologi, UIN Malang</em>) tanpa menyalin teks dari universitas lain.
								</li>
								<li>
									<strong>Contoh tidak valid</strong>: HTML dari paste Word yang merusak layout; menyimpan teks placeholder kosong untuk blok wajib.
								</li>
								<li>
									<strong>Setelah sync</strong>: baca ulang tab Profil; jika ada paragraf ganda, rapikan manual lalu simpan.
								</li>
							</ul>
						</DashboardHintCard>
						<ProfileEditor
							data={localContent.profile ?? {}}
							onChange={(field, val) => updateField('profile', field, val)}
							readOnly={!canEdit}
						/>
					</TabsContent>

					{/* Izin dan penyimpanannya sama dengan dashboard Ilustrasi */}
					<TabsContent value="panduan" className="space-y-4 mt-6">
						<RevampStyles />
						<Suspense fallback={<div aria-busy="true" className="h-64 animate-pulse rounded-xl bg-muted" />}><GuideEditor /></Suspense>
					</TabsContent>

					<TabsContent value="dosen" className="space-y-6 mt-6">
						<DashboardHintCard
							title="Panduan tab: Dosen"
							variant="green"
							storageKey="dashboard-prodi-tab-dosen"
							description="Data dosen tetap dan pengajar Program Studi Teknik Informatika UIN Malang: nama, NIP, email, URL profil resmi informatika.uin-malang.ac.id, dan foto (unggah memakai slug dari URL atau nama).">
							<ul className="list-disc list-inside space-y-1.5 text-sm">
								<li>
									<strong>Langkah</strong>: lengkapi <strong>Profile URL</strong> (wajib untuk unggah foto) → isi NIP/email → klik area foto untuk mengunggah gambar (WebP) → ulangi untuk Ketua/Sekretaris dan daftar dosen → <strong>Simpan</strong>.
								</li>
								<li>
									<strong>Contoh valid</strong>: Profile URL <code className="text-xs bg-muted px-1 rounded">https://informatika.uin-malang.ac.id/nama-gelar</code>; email <code className="text-xs bg-muted px-1 rounded">nama@ti.uin-malang.ac.id</code>; foto persegi, wajah terang.
								</li>
								<li>
									<strong>Contoh tidak valid</strong>: Profile URL kosong lalu memaksa unggah foto; link ke domain selain halaman resmi prodi tanpa persetujuan; NIP tidak lengkap jika kebijakan internal mewajibkan.
								</li>
								<li>
									<strong>Jika unggah foto nonaktif</strong>: isi Profile URL atau nama+NIP agar sistem bisa membuat slug file.
								</li>
							</ul>
						</DashboardHintCard>
						<LecturerEditor
							data={localContent.lecturers ?? {}}
							onChange={(field, val) => updateField('lecturers', field, val)}
							readOnly={!canEdit}
						/>
					</TabsContent>

					<TabsContent value="kurikulum" className="space-y-6 mt-6">
						<DashboardHintCard
							title="Panduan tab: Kurikulum"
							variant="green"
							storageKey="dashboard-prodi-tab-kurikulum"
							description="Struktur kurikulum S1 Teknik Informatika UIN Malang per semester, termasuk mata kuliah wajib/pilihan. Sinkronisasi mengisi dari sumber resmi; sunting manual untuk koreksi tampilan. Kurikulum disimpan per periode (2020, 2024, dst).">
							<ul className="list-disc list-inside space-y-1.5 text-sm">
								<li>
									<strong>Tahun Kurikulum</strong>: pilih periode kurikulum di selector atas. Data sumber mengikuti daftar kurikulum resmi dari website TI UIN (mis. 2020, 2024, nanti 2028 jika muncul).
								</li>
								<li>
									<strong>Langkah</strong>: pilih tahun → buka sub-tab semester atau MK pilihan → pastikan kode/nama/SKS konsisten → <strong>Simpan</strong>.
								</li>
								<li>
									<strong>Setelah sync kurikulum</strong>: jika ada tahun yang sudah ada, akan muncul konfirmasi overwrite untuk tahun-tahun tersebut.
								</li>
							</ul>
						</DashboardHintCard>
						<CurriculumEditor
							data={localContent.curriculum ?? {}}
							curriculumByYear={doc?.curriculumByYear}
							curriculumYears={doc?.curriculumYears ?? []}
							curriculumYearsByLevel={doc?.curriculumYearsByLevel}
							activeAcademicYear={doc?.activeAcademicYear}
							onChange={(field, val) => updateField('curriculum', field, val)}
							onYearChange={setSelectedCurriculumYear}
							readOnly={!canEdit}
						/>
					</TabsContent>

					<TabsContent value="laboratorium" className="space-y-6 mt-6">
						<DashboardHintCard
							title="Panduan tab: Laboratorium"
							variant="green"
							storageKey="dashboard-prodi-tab-laboratorium"
							description="Laboratorium pembelajaran dan penelitian Teknik Informatika UIN Malang: nama lab, perangkat, gambar, dan jadwal/overview jika ada di editor. Path gambar mengikuti konvensi unggah (labs/...).">
							<ul className="list-disc list-inside space-y-1.5 text-sm">
								<li>
									<strong>Langkah</strong>: isi nama lab dan deskripsi singkat → unggah foto ruang/peralatan melalui slot yang tersedia → sesuaikan urutan jika editor mendukung drag → <strong>Simpan</strong>.
								</li>
								<li>
									<strong>Contoh valid</strong>: lab <code className="text-xs bg-muted px-1 rounded">Lab Pemrograman 1</code> dengan foto ruangan nyata di gedung prodi; teks menjelaskan fasilitas untuk praktikum mahasiswa TI UIN Malang.
								</li>
								<li>
									<strong>Contoh tidak valid</strong>: gambar non-foto atau terlalu berat; deskripsi kosong untuk entri yang ditampilkan di publik.
								</li>
								<li>
									<strong>Jika gambar tidak tampil</strong>: unggah ulang dengan JPG/PNG/WebP; cek toast error server.
								</li>
							</ul>
						</DashboardHintCard>
						<LaboratoryEditor
							data={localContent.laboratories ?? {}}
							onChange={(field, val) => updateField('laboratories', field, val)}
							readOnly={!canEdit}
						/>
					</TabsContent>
					<TabsContent value="akreditasi" className="space-y-6 mt-6">
						<DashboardHintCard
							title="Panduan tab: Akreditasi"
							variant="green"
							storageKey="dashboard-prodi-tab-akreditasi"
							description="Sinkronisasi akreditasi akan crawl S1, S2, dan mencoba S3. Jika S3 gagal, S1/S2 tetap disimpan. URL S3 manual dipakai sebagai prioritas saat sync.">
							<ul className="list-disc list-inside space-y-1.5 text-sm">
								<li>
									<strong>Langkah</strong>: isi URL S3 manual jika ada → klik <strong>Sync Akreditasi</strong> pada tombol Sync di atas.
								</li>
								<li>
									<strong>Fallback</strong>: jika URL S3 kosong, sistem auto-discover dari website TI UIN.
								</li>
							</ul>
						</DashboardHintCard>
						<AccreditationEditor
							data={localContent.accreditation ?? {}}
							onChange={(field, val) => updateField('accreditation', field, val)}
							readOnly={!canEdit}
						/>
					</TabsContent>

					<TabsContent value="kalender" className="space-y-6 mt-6">
						<DashboardHintCard
							title="Panduan tab: Kalender Akademik"
							variant="green"
							storageKey="dashboard-prodi-tab-kalender"
							description="PDF kalender di-cache ke /uploads/prodi/calendar di server. Sync harus dijalankan di production agar file tersedia untuk unduh/pratinjau.">
							<ul className="list-disc list-inside space-y-1.5 text-sm">
								<li>
									Klik <strong>Sync Kalender Akademik</strong> (atau Sync Semua) setelah deploy.
								</li>
								<li>
									Jika sync gagal unduh dari Odoo (mis. IP production diblok), unggah PDF manual di bawah.
								</li>
							</ul>
						</DashboardHintCard>
						<Card>
							<CardHeader>
								<CardTitle className="text-base">Tahun tersinkron</CardTitle>
								<CardDescription>
									{(Object.keys(localContent?.studentHub?.academicCalendars || {}).length || 0)} tahun
								</CardDescription>
							</CardHeader>
							<CardContent className="space-y-2 text-sm">
								{Object.entries(localContent?.studentHub?.academicCalendars || {})
									.sort(([a], [b]) => Number(b) - Number(a))
									.map(([y, c]: any) => (
										<div key={y} className="flex flex-wrap items-center justify-between gap-2 border-b border-border py-2">
											<span>
												{c.academicYear || y} — {c.title || 'Kalender'}
											</span>
											<span className="text-xs text-muted-foreground">
												{c.pdfUrl ? 'PDF lokal' : 'hanya sumber remote'}
												{c.sourcePdfUrl ? (
													<>
														{' · '}
														<a className="text-primary" href={c.sourcePdfUrl} target="_blank" rel="noreferrer">
															sumber
														</a>
													</>
												) : null}
											</span>
										</div>
									))}
								{!Object.keys(localContent?.studentHub?.academicCalendars || {}).length && (
									<p className="text-muted-foreground">Belum ada data. Jalankan Sync Kalender.</p>
								)}
								{canSync && (
									<Button
										variant="outline"
										className="mt-2"
										onClick={() => setPendingSyncScope('academicCalendar')}>
										<RefreshCw className="h-4 w-4 mr-2" /> Sync Kalender Sekarang
									</Button>
								)}
							</CardContent>
						</Card>
						{canSync && (
							<Card>
								<CardHeader>
									<CardTitle className="text-base">Unggah PDF manual</CardTitle>
									<CardDescription>
										Untuk tahun yang gagal diunduh otomatis (mis. 2026). File harus PDF valid.
									</CardDescription>
								</CardHeader>
								<CardContent className="flex flex-col sm:flex-row gap-3 sm:items-end">
									<div className="space-y-1.5 w-full sm:w-32">
										<Label htmlFor="cal-year">Tahun mulai</Label>
										<Input
											id="cal-year"
											type="number"
											min={2000}
											max={2100}
											value={calendarUploadYear}
											onChange={(e) => setCalendarUploadYear(e.target.value)}
										/>
									</div>
									<div className="space-y-1.5 flex-1">
										<Label htmlFor="cal-pdf">File PDF</Label>
										<Input
											id="cal-pdf"
											ref={calendarFileRef}
											type="file"
											accept="application/pdf,.pdf"
										/>
									</div>
									<Button
										disabled={calendarUploadMutation.isPending}
										onClick={() => {
											const file = calendarFileRef.current?.files?.[0];
											const yearStart = parseInt(calendarUploadYear, 10);
											if (!file) {
												toast({
													title: 'File wajib',
													description: 'Pilih PDF kalender terlebih dahulu',
													variant: 'destructive',
												});
												return;
											}
											if (!Number.isFinite(yearStart) || yearStart < 2000) {
												toast({
													title: 'Tahun tidak valid',
													variant: 'destructive',
												});
												return;
											}
											calendarUploadMutation.mutate({ yearStart, file });
										}}>
										{calendarUploadMutation.isPending ? (
											<>
												<Loader2 className="h-4 w-4 mr-2 animate-spin" /> Mengunggah…
											</>
										) : (
											'Unggah PDF'
										)}
									</Button>
								</CardContent>
							</Card>
						)}
					</TabsContent>

					<TabsContent value="portal" className="space-y-6 mt-6">
						<DashboardHintCard
							title="Panduan tab: Portal"
							variant="green"
							storageKey="dashboard-prodi-tab-portal"
							description="Tautan portal dan panduan mahasiswa, termasuk panduan KKM.">
							<ul className="list-disc list-inside space-y-1.5 text-sm">
								<li>Preview publik: /prodi?tab=portal</li>
							</ul>
						</DashboardHintCard>
						<PortalEditor
							items={hub.portals}
							custom={hub.portalsCustom}
							canEdit={canEdit}
							onChange={(next) => { updateField('studentHub', 'portals', next); updateField('studentHub', 'portalsCustom', true); }}
							onReset={() => updateField('studentHub', 'portalsCustom', false)}
						/>
						<StudentGuideEditor
							items={hub.guides}
							custom={hub.guidesCustom}
							canEdit={canEdit}
							onChange={(next) => { updateField('studentHub', 'guides', next); updateField('studentHub', 'guidesCustom', true); }}
							onReset={() => updateField('studentHub', 'guidesCustom', false)}
						/>
					</TabsContent>

					<TabsContent value="skripsi" className="space-y-6 mt-6">
						<DashboardHintCard
							title="Panduan tab: Skripsi"
							variant="green"
							storageKey="dashboard-prodi-tab-skripsi"
							description="Sync mengambil dokumen/tautan dari situs TI. Bagian yang kamu sunting lalu Simpan tidak ditimpa pembaruan harian.">
							<ul className="list-disc list-inside space-y-1.5 text-sm">
								<li>Sync → cek dokumen → edit nama/URL bila perlu → Simpan.</li>
							</ul>
						</DashboardHintCard>
						<StudentHubResourceEditor
							title="Hub Skripsi"
							hub={localContent?.studentHub?.skripsiHub}
							mode="skripsi"
							canEdit={canEdit}
							canSync={canSync}
							onChange={(next) => updateField('studentHub', 'skripsiHub', next)}
							onSync={() => setPendingSyncScope('studentResources')}
						/>
					</TabsContent>

					<TabsContent value="pkl" className="space-y-6 mt-6">
						<DashboardHintCard
							title="Panduan tab: PKL"
							variant="green"
							storageKey="dashboard-prodi-tab-pkl"
							description="Template PKL diambil dari situs TI. Bagian yang kamu sunting tidak ditimpa pembaruan harian.">
							<ul className="list-disc list-inside space-y-1.5 text-sm">
								<li>Edit nama template agar ramah mahasiswa, lalu Simpan.</li>
							</ul>
						</DashboardHintCard>
						<StudentHubResourceEditor
							title="Hub PKL"
							hub={localContent?.studentHub?.pklHub}
							mode="pkl"
							canEdit={canEdit}
							canSync={canSync}
							onChange={(next) => updateField('studentHub', 'pklHub', next)}
							onSync={() => setPendingSyncScope('studentResources')}
						/>
					</TabsContent>

					<TabsContent value="beasiswa" className="space-y-6 mt-6">
						<DashboardHintCard
							title="Panduan tab: Beasiswa"
							variant="green"
							storageKey="dashboard-prodi-tab-beasiswa"
							description="Daftar program beasiswa S1/S2 di halaman publik /prodi?tab=beasiswa. Tautan info bisa diganti kapan saja; perubahan tidak ditimpa sync.">
							<ul className="list-disc list-inside space-y-1.5 text-sm">
								<li>Ubah nama, penyedia, jenjang, dan tautan info resmi → Simpan di header halaman.</li>
								<li>Kabar beasiswa terbaru di bawah daftar datang otomatis dari Kemahasiswaan UIN. Kemdiktisaintek dan Kemenag ikut bila situsnya mengizinkan dibaca server.</li>
							</ul>
						</DashboardHintCard>
						<ScholarshipEditor
							programs={localContent?.studentHub?.scholarshipHub?.programs ?? DEFAULT_SCHOLARSHIPS}
							canEdit={canEdit}
							onChange={(programs) => updateField('studentHub', 'scholarshipHub', { programs })}
						/>
					</TabsContent>

					<TabsContent value="pengumuman" className="space-y-6 mt-6">
						<DashboardHintCard
							title="Panduan tab: Pengumuman"
							variant="green"
							storageKey="dashboard-prodi-tab-pengumuman"
							description="Kabar dari TI, Fakultas Saintek, LP2M, Kemahasiswaan, dan UIN Malang, diperbarui tiap hari.">
							<ul className="list-disc list-inside space-y-1.5 text-sm">
								<li>Ubah interval → Simpan. Cron cek tiap jam apakah sudah jatuh tempo.</li>
								<li>Hapus item yang tidak relevan, lalu Simpan. Item itu tidak muncul lagi.</li>
								<li>Tambah pengumuman sendiri lewat judul dan tautannya.</li>
							</ul>
						</DashboardHintCard>
						<Card>
							<CardHeader>
								<CardTitle className="text-base">Interval auto-fetch student hub</CardTitle>
								<CardDescription>
									Berlaku untuk pengumuman + skripsi + PKL + kalender (bukan hanya RSS).
								</CardDescription>
							</CardHeader>
							<CardContent className="space-y-3">
								<div className="flex flex-wrap items-end gap-3">
									<div className="space-y-1">
										<Label htmlFor="ann-interval">Setiap (hari)</Label>
										<Input
											id="ann-interval"
											type="number"
											min={1}
											max={30}
											className="w-28"
											value={announcementIntervalDays}
											disabled={!canEdit}
											onChange={(e) => {
												setAnnouncementIntervalDays(
													Math.min(30, Math.max(1, parseInt(e.target.value, 10) || 1)),
												);
												setDirty(true);
											}}
										/>
									</div>
									<p className="text-xs text-muted-foreground">
										Terakhir:{' '}
										{doc?.lastAnnouncementSyncAt
											? new Date(doc.lastAnnouncementSyncAt).toLocaleString('id-ID')
											: 'belum pernah'}
									</p>
								</div>
								{canSync && (
									<Button variant="outline" onClick={() => setPendingSyncScope('studentResources')}>
										Sync Student Hub Sekarang
									</Button>
								)}
							</CardContent>
						</Card>
						<AnnouncementsEditor
							items={localContent?.studentHub?.announcements || []}
							canEdit={canEdit}
							hidden={hub.hiddenAnnouncements}
							onChange={(next) => updateField('studentHub', 'announcements', next)}
							onHide={(next) => updateField('studentHub', 'hiddenAnnouncements', next)}
						/>
					</TabsContent>
				</Tabs>
			</div>

			{/* Dialog 1: konfirmasi umum sebelum sync */}
			<Dialog open={!!pendingSyncScope} onOpenChange={(open) => { if (!open) setPendingSyncScope(null); }}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Konfirmasi Sinkronisasi</DialogTitle>
						<DialogDescription>
							Sinkronisasi akan mengambil data terbaru dari sumber resmi dan <strong>dapat menimpa</strong> data yang sudah ada di dashboard untuk bagian <strong>{pendingSyncScope === 'all' ? 'semua' : pendingSyncScope}</strong>. Apakah Anda yakin ingin melanjutkan?
						</DialogDescription>
					</DialogHeader>
					<DialogFooter className="gap-2">
						<Button variant="outline" onClick={() => setPendingSyncScope(null)}>
							Batal
						</Button>
						<Button onClick={() => pendingSyncScope && handleSyncConfirmed(pendingSyncScope)}>
							Lanjutkan
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			{/* Dialog 2: konfirmasi overwrite kurikulum */}
			<Dialog open={!!confirmOverwrite} onOpenChange={(open) => { if (!open) setConfirmOverwrite(null); }}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Konfirmasi Overwrite Kurikulum</DialogTitle>
						<DialogDescription>
							Data kurikulum untuk tahun <strong>{confirmOverwrite?.years?.join(', ')}</strong> sudah ada di database. Apakah Anda ingin menimpa data tersebut dengan data terbaru dari sumber?
						</DialogDescription>
					</DialogHeader>
					<DialogFooter className="gap-2">
						<Button variant="outline" onClick={() => setConfirmOverwrite(null)}>
							Batal
						</Button>
						<Button
							variant="destructive"
							disabled={syncMutation.isPending}
							onClick={() => {
								const scope = confirmOverwrite?.scope ?? 'curriculum';
								setConfirmOverwrite(null);
								syncMutation.mutate({ scope, overwrite: true });
							}}>
							{syncMutation.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
							Ya, Timpa Data {confirmOverwrite?.years?.join(', ')}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</DashboardLayout>
	);
}
