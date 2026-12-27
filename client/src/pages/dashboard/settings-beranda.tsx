import { useUiConfig } from '@/revamp/use-ui-config';
import { IntegrationCard } from '@/components/account/integration';
import { BannerEditor } from '@/components/dashboard/banner-editor';
import EmbedDomainReview, { useEmbedDomains } from '@/components/dashboard/embed-domain-review';
import { ConfirmDeleteAlertDialog } from '@/components/dashboard/confirm-delete-alert-dialog';
import { DashboardHintCard } from '@/components/dashboard/dashboard-hint-card';
import DashboardLayout from '@/components/dashboard/dashboard-layout';
import SocialFeedSettingsPanel from '@/components/dashboard/social-feed-settings-panel';
import { TenantOwnerDeleteAccountSection } from '@/components/dashboard/tenant-owner-delete-account-section';
import { UserProfileEditor } from '@/components/dashboard/user-profile-editor';
import { Button } from '@/components/ui/button';
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from '@/components/ui/card';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
	InputOTP,
	InputOTPGroup,
	InputOTPSlot,
} from '@/components/ui/input-otp';
import { Label } from '@/components/ui/label';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
// import { usePermissionGuardAny } from '@/hooks/use-permission-guard'; // Tidak digunakan lagi
import {
	HeroBannerContent,
	HeroDesktopText,
	heroTextBoxPosition,
	HeroMobileSlideshow,
	HeroPersonContent,
	HeroPreviewCtx,
	HeroScrollIndicator,
	homeImageVersionSuffix,
	versionHomeImageUrls,
	type HeroPreviewOverrides,
} from '@/components/public/hero-renderer';
import { DEFAULT_IMAGE_URL } from '@/constants/default-image';
import { usePermissionRefresh } from '@/hooks/use-permission-refresh';
import { useToast } from '@/hooks/use-toast';
import { ActivityTemplates, logActivity } from '@/lib/activity-logger';
import { useAuth } from '@/lib/auth';
import { apiRequest, queryClient } from '@/lib/queryClient';
import { ALL_IMAGE_ACCEPT } from '@/lib/image-accept';
import { useTenant } from '@/lib/tenant-context';
import {
	closestCenter,
	DndContext,
	KeyboardSensor,
	PointerSensor,
	useSensor,
	useSensors,
	type DragEndEvent,
} from '@dnd-kit/core';
import {
	arrayMove,
	horizontalListSortingStrategy,
	SortableContext,
	sortableKeyboardCoordinates,
	useSortable,
	verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
	Calendar,
	CheckCircle2,
	Copy,
	Database,
	Eye,
	EyeOff,
	Globe,
	GripVertical,
	Image,
	Laptop,
	Loader2,
	LogOut,
	Monitor,
	Plus,
	RotateCcw,
	Save,
	Settings,
	Shield,
	Smartphone,
	Trash2,
	Upload,
	Wand2,
	X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_EMBED_HOSTNAMES } from '../../../../shared/embed-default-hosts';
import {
	ALL_NAVBAR_ITEMS,
	withKaryaDefault,
	ALL_SECTION_BLOCKS,
	ALL_SUBITEM_BLOCKS,
	DEFAULT_HOME_CONFIG,
	DEFAULT_TENANT_HOME_CONFIG,
	TENANT_NAVBAR_ITEMS,
	TENANT_SECTION_BLOCKS,
	type HomeBlockItem,
	type HomeConfig,
	type HomeNavbarGroup,
	type HomeNavbarItem,
} from '../../../../shared/schema';
import { useOtpLinkPrefill } from '@/lib/otp-link-prefill';

interface HomeImagesData {
	_id?: string;
	year: number;
	isActive: boolean;
	desktopMode: 'bennerfull' | 'combined';
	desktopBannerSource?: 'classic' | 'fullBackground';
	bennerfull: string;
	orang: string;
	desktopBackground?: string;
	banners: Record<string, string>;
	people?: Record<string, string>;
	updatedAt?: string;
}

// Tab Settings > Gambar Beranda dan Susunan Beranda; dimuat saat tab dibuka.

const SLOT_LABELS: Record<string, string> = {
	bennerfull: 'Banner Utama (Desktop)',
	orang: 'Foto Orang (Desktop)',
	desktopBackground: 'Background Full (Desktop)',
	public_relation: 'Public Relation',
	technopreneurship: 'Technopreneurship',
	intelektual: 'Intelektual',
	wakil_ketua: 'Wakil Ketua',
	ketua: 'Ketua',
	medinfo: 'Medinfo',
	religius: 'Religius',
	senor: 'Senor',
};

const DEFAULT_BANNER_SLOTS = [
	'public_relation',
	'technopreneurship',
	'intelektual',
	'wakil_ketua',
	'ketua',
	'medinfo',
	'religius',
	'senor',
] as const;

interface BannerSlotDef {
	id: string;
	label: string;
	order: number;
}

export function HomeImagesTab({ canEdit, isTenant }: { canEdit: boolean; isTenant: boolean }) {
	const { toast } = useToast();
	const [selectedYear, setSelectedYear] = useState<number | null>(null);
	const [newYear, setNewYear] = useState('');
	const [showNewYearInput, setShowNewYearInput] = useState(false);
	const [copyTargetYear, setCopyTargetYear] = useState('');
	const [copyOverwrite, setCopyOverwrite] = useState(false);
	const [showCopyDialog, setShowCopyDialog] = useState(false);
	const [yearPendingDelete, setYearPendingDelete] = useState<number | null>(null);

	// Slot editor state
	const [editingSlots, setEditingSlots] = useState<BannerSlotDef[] | null>(
		null,
	);
	const [newSlotId, setNewSlotId] = useState('');
	const [newSlotLabel, setNewSlotLabel] = useState('');
	const [showPreview, setShowPreview] = useState(false);
	const [previewMode, setPreviewMode] = useState<'desktop' | 'mobile'>(
		'desktop',
	);
	const [showBannerEditor, setShowBannerEditor] = useState(false);
	/** Naikkan saat `refresh()` agar `<img>` slot memakai URL baru meski path file sama (mis. setelah «Simpan ke slot» dari Banner Editor). */
	const [slotImageParentNonce, setSlotImageParentNonce] = useState(0);

	const { data: settingsData, refetch: refetchSettings } = useQuery<{
		homeImageBannerSlots?: BannerSlotDef[];
		siteName?: string;
		siteTagline?: string;
		siteDescription?: string;
		logoUrl?: string;
		navbarBrand?: string;
	}>({
		queryKey: ['/api/settings'],
		staleTime: 0,
	});

	const dynamicSlots = useMemo(() => {
		const slots = settingsData?.homeImageBannerSlots;
		if (slots && slots.length > 0) {
			return [...slots].sort((a, b) => a.order - b.order);
		}
		return null;
	}, [settingsData?.homeImageBannerSlots]);

	useEffect(() => {
		if (dynamicSlots) {
			setEditingSlots([...dynamicSlots]);
		} else {
			setEditingSlots(
				DEFAULT_BANNER_SLOTS.map((id, i) => ({
					id,
					label: SLOT_LABELS[id] || id,
					order: i,
				})),
			);
		}
	}, [dynamicSlots]);

	const bannerSlotIds = useMemo(() => {
		if (editingSlots && editingSlots.length > 0)
			return editingSlots.map((s) => s.id);
		if (dynamicSlots) return dynamicSlots.map((s) => s.id);
		return [...DEFAULT_BANNER_SLOTS];
	}, [editingSlots, dynamicSlots]);

	const slotLabels = useMemo<Record<string, string>>(() => {
		if (editingSlots && editingSlots.length > 0) {
			const map: Record<string, string> = {};
			for (const s of editingSlots) map[s.id] = s.label;
			return map;
		}
		if (dynamicSlots) {
			const map: Record<string, string> = {};
			for (const s of dynamicSlots) map[s.id] = s.label;
			return map;
		}
		return SLOT_LABELS;
	}, [editingSlots, dynamicSlots]);

	const saveSlotsMutation = useMutation({
		mutationFn: async (slots: BannerSlotDef[]) => {
			const ordered = slots.map((s, i) => ({ ...s, order: i }));
			const res = await apiRequest('PUT', '/api/settings/home-image-slots', {
				slots: ordered,
			});
			return res.json();
		},
		onSuccess: () => {
			refetchSettings();
			queryClient.invalidateQueries({ queryKey: ['/api/settings'] });
			toast({ title: 'Slot berhasil disimpan' });
		},
		onError: (err: any) => {
			toast({
				title: 'Gagal',
				description: err.message || 'Gagal menyimpan slot',
				variant: 'destructive',
			});
		},
	});

	const {
		data: yearsList,
		isLoading,
		refetch: refetchYears,
	} = useQuery<HomeImagesData[]>({
		queryKey: ['/api/home-images'],
		staleTime: 0,
		refetchOnMount: true,
	});

	useEffect(() => {
		if (yearsList && yearsList.length > 0 && selectedYear === null) {
			const active = yearsList.find((y) => y.isActive);
			setSelectedYear(active ? active.year : yearsList[0].year);
		}
	}, [yearsList, selectedYear]);

	const currentData = yearsList?.find((y) => y.year === selectedYear);
	const effectiveDesktopBannerSource: 'classic' | 'fullBackground' = isTenant
		? 'fullBackground'
		: ((currentData?.desktopBannerSource || 'classic') as
				| 'classic'
				| 'fullBackground');

	const refresh = useCallback(() => {
		setSlotImageParentNonce((n) => n + 1);
		refetchYears();
		queryClient.invalidateQueries({ queryKey: ['/api/home-images/active'] });
	}, [refetchYears]);

	const createYearMutation = useMutation({
		mutationFn: async (year: number) => {
			const res = await apiRequest('POST', '/api/home-images', { year });
			return res.json();
		},
		onSuccess: () => {
			refresh();
			setShowNewYearInput(false);
			setNewYear('');
			toast({ title: 'Tahun baru ditambahkan' });
		},
		onError: (err: any) => {
			toast({
				title: 'Gagal',
				description: err.message || 'Tahun sudah ada atau tidak valid',
				variant: 'destructive',
			});
		},
	});

	const setActiveMutation = useMutation({
		mutationFn: async (year: number) => {
			const res = await apiRequest(
				'POST',
				`/api/home-images/${year}/set-active`,
			);
			return res.json();
		},
		onSuccess: () => {
			refresh();
			toast({ title: 'Tahun aktif berhasil diubah' });
		},
	});

	const deleteYearMutation = useMutation({
		mutationFn: async (year: number) => {
			await apiRequest('DELETE', `/api/home-images/${year}`);
		},
		onSuccess: () => {
			setSelectedYear(null);
			refresh();
			toast({ title: 'Tahun dihapus' });
		},
		onError: (err: any) => {
			toast({
				title: 'Gagal',
				description: err.message || 'Tidak bisa menghapus tahun aktif',
				variant: 'destructive',
			});
		},
	});

	const updateModeMutation = useMutation({
		mutationFn: async (payload: {
			year: number;
			desktopMode?: string;
			desktopBannerSource?: string;
		}) => {
			const { year, ...body } = payload;
			const res = await apiRequest('PUT', `/api/home-images/${year}`, body);
			return res.json();
		},
		onSuccess: () => {
			refresh();
			toast({ title: 'Mode desktop diperbarui' });
		},
	});

	const copyMutation = useMutation({
		mutationFn: async ({
			sourceYear,
			targetYear,
			overwrite,
		}: {
			sourceYear: number;
			targetYear: number;
			overwrite: boolean;
		}) => {
			const res = await apiRequest(
				'POST',
				`/api/home-images/${sourceYear}/copy`,
				{ targetYear, overwrite },
			);
			return res.json();
		},
		onSuccess: () => {
			refresh();
			setShowCopyDialog(false);
			setCopyTargetYear('');
			setCopyOverwrite(false);
			toast({ title: 'Gambar berhasil di-copy' });
		},
		onError: (err: any) => {
			toast({
				title: 'Gagal copy',
				description: err.message,
				variant: 'destructive',
			});
		},
	});

	if (isLoading) {
		return (
			<div className="flex justify-center items-center h-64">
				<Loader2 className="h-8 w-8 animate-spin text-primary" />
			</div>
		);
	}

	return (
		<div className="space-y-6">
			{/* Year selector header */}
			<Card>
				<CardHeader>
					<CardTitle className="flex items-center gap-2">
						<Image className="h-5 w-5" />
						Home Image Settings
					</CardTitle>
					<CardDescription>
						Kelola gambar banner dan foto homepage per tahun kepengurusan
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-4">
					<div className="flex flex-wrap items-center gap-2">
						<Label className="mr-2">Tahun:</Label>
						{yearsList?.map((y) => (
							<Button
								key={y.year}
								variant={selectedYear === y.year ? 'default' : 'outline'}
								size="sm"
								onClick={() => setSelectedYear(y.year)}
								className="relative">
								<Calendar className="h-3.5 w-3.5 mr-1" />
								{y.year}
								{y.isActive && (
									<span className="ml-1.5 inline-flex items-center rounded-full bg-green-100 px-1.5 py-0.5 text-[10px] font-medium text-green-700 dark:bg-green-900/40 dark:text-green-300">
										AKTIF
									</span>
								)}
							</Button>
						))}
						{canEdit && (
							<>
								{showNewYearInput ? (
									<div className="flex items-center gap-1">
										<Input
											type="number"
											placeholder="2026"
											value={newYear}
											onChange={(e) => setNewYear(e.target.value)}
											className="w-24 h-8 text-sm"
										/>
										<Button
											size="sm"
											variant="ghost"
											disabled={createYearMutation.isPending}
											onClick={() => {
												const y = parseInt(newYear, 10);
												if (y >= 2020 && y <= 2099) {
													createYearMutation.mutate(y);
												}
											}}>
											{createYearMutation.isPending ? (
												<Loader2 className="h-3.5 w-3.5 animate-spin" />
											) : (
												<CheckCircle2 className="h-3.5 w-3.5" />
											)}
										</Button>
									</div>
								) : (
									<Button
										variant="outline"
										size="sm"
										onClick={() => setShowNewYearInput(true)}>
										<Plus className="h-3.5 w-3.5 mr-1" />
										Tahun Baru
									</Button>
								)}
							</>
						)}
					</div>

					{currentData && canEdit && (
						<div className="flex flex-wrap items-center gap-2 pt-2 border-t">
							{!currentData.isActive && (
								<Button
									size="sm"
									variant="outline"
									disabled={setActiveMutation.isPending}
									onClick={() => setActiveMutation.mutate(currentData.year)}>
									{setActiveMutation.isPending ? (
										<Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
									) : (
										<CheckCircle2 className="h-3.5 w-3.5 mr-1" />
									)}
									Set Aktif
								</Button>
							)}
							<Button
								size="sm"
								variant="outline"
								onClick={() => setShowCopyDialog(true)}>
								<Copy className="h-3.5 w-3.5 mr-1" />
								Copy ke Tahun Lain
							</Button>
							{!currentData.isActive && (
								<Button
									size="sm"
									variant="destructive"
									disabled={deleteYearMutation.isPending}
									onClick={() => setYearPendingDelete(currentData.year)}>
									<Trash2 className="h-3.5 w-3.5 mr-1" />
									Hapus Tahun
								</Button>
							)}
						</div>
					)}
				</CardContent>
			</Card>

			{/* Slot Editor (DnD) */}
			{canEdit && editingSlots && (
				<SlotEditorCard
					editingSlots={editingSlots}
					setEditingSlots={setEditingSlots}
					newSlotId={newSlotId}
					setNewSlotId={setNewSlotId}
					newSlotLabel={newSlotLabel}
					setNewSlotLabel={setNewSlotLabel}
					saveSlotsMutation={saveSlotsMutation}
				/>
			)}

			{/* Desktop mode toggle */}
			{currentData && (
				<Card>
					<CardHeader>
						<CardTitle className="text-base">Mode Desktop Banner</CardTitle>
						<CardDescription>
							Pilih tampilan banner desktop: satu gambar gabungan (Banner Utama)
							atau gabungan card per-divisi. Direkomendasikan menggunakan mode
							Combined Cards.
						</CardDescription>
					</CardHeader>
					<CardContent>
						<div className="flex items-center gap-4">
							<Button
								variant={
									currentData.desktopMode === 'bennerfull'
										? 'default'
										: 'outline'
								}
								size="sm"
								disabled={!canEdit}
								onClick={() =>
									updateModeMutation.mutate({
										year: currentData.year,
										desktopMode: 'bennerfull',
									})
								}>
								Banner Utama
							</Button>
							<Button
								variant={
									currentData.desktopMode === 'combined' ? 'default' : 'outline'
								}
								size="sm"
								disabled={!canEdit}
								onClick={() =>
									updateModeMutation.mutate({
										year: currentData.year,
										desktopMode: 'combined',
									})
								}>
								Combined Cards
							</Button>
							{updateModeMutation.isPending && (
								<Loader2 className="h-4 w-4 animate-spin" />
							)}
						</div>
					</CardContent>
				</Card>
			)}

			{/* Desktop uploads: bennerfull + orang OR desktopBackground */}
			{currentData && currentData.desktopMode === 'bennerfull' && (
				<Card>
					<CardHeader>
						<CardTitle className="text-base">
							Media Hero Desktop ({currentData.year})
						</CardTitle>
						<CardDescription>
							Unggah gambar untuk tampilan hero desktop dalam mode Banner Utama
						</CardDescription>
					</CardHeader>
					<CardContent className="space-y-4">
						<div className="flex items-center gap-3 mb-2">
							{!isTenant && (
								<Button
									variant={effectiveDesktopBannerSource === 'classic' ? 'default' : 'outline'}
									size="sm"
									disabled={!canEdit}
									onClick={() =>
										updateModeMutation.mutate({
											year: currentData.year,
											desktopBannerSource: 'classic',
										})
									}>
									Klasik (Banner + Orang)
								</Button>
							)}
							<Button
								variant={effectiveDesktopBannerSource === 'fullBackground' ? 'default' : 'outline'}
								size="sm"
								disabled={!canEdit || isTenant}
								onClick={() =>
									updateModeMutation.mutate({
										year: currentData.year,
										desktopBannerSource: 'fullBackground',
									})
								}>
								Background Full (1 Foto Landscape)
							</Button>
							{updateModeMutation.isPending && (
								<Loader2 className="h-4 w-4 animate-spin" />
							)}
						</div>

						{effectiveDesktopBannerSource === 'classic' ? (
							<>
								<DashboardHintCard
									title="Panduan Upload Gambar Desktop (Klasik)"
									variant="blue"
									storageKey="settings-home-images-desktop"
									description="Slot bennerfull dan orang desktop memakai batas piksel dan format berikut. Server menolak file terlalu besar atau tipe selain gambar; unggahan dikonversi ke WebP.">
									<ul className="list-disc list-inside text-blue-700 dark:text-blue-400 space-y-1 text-sm">
										<li><strong>Langkah</strong>: siapkan file di komputer → klik unggah pada slot → tunggu selesai → refresh pratinjau hero jika ada.</li>
										<li><strong>Banner Utama</strong>: maks <code className="bg-blue-100 dark:bg-blue-900 px-1 rounded">3840 × 2160 px</code> (16:9). Satu lebar penuh untuk latar.</li>
										<li><strong>Orang Desktop</strong>: maks <code className="bg-blue-100 dark:bg-blue-900 px-1 rounded">3840 × 2160 px</code>. PNG cutout transparan di depan banner.</li>
										<li><strong>Contoh valid</strong>: JPG/PNG/WebP &lt; 100 MB, dimensi tidak melebihi maks; orang tanpa background putih besar di belakang.</li>
										<li><strong>Contoh tidak valid</strong>: PDF/SVG sebagai foto; file &gt; 100 MB; resolusi jauh di atas maks sehingga ditolak kompresi.</li>
										<li><strong>Jika gagal</strong>: kompres di editor gambar; ubah ke PNG/JPEG; coba jaringan lain; baca pesan error di toast.</li>
										<li><strong>Izin</strong>: butuh akses edit pengaturan beranda/hero (field upload nonaktif jika hanya baca).</li>
									</ul>
									<div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-3">
										<div className="space-y-2">
											<p className="text-xs text-muted-foreground flex items-center gap-1"><Eye className="h-3 w-3" /> Contoh Banner Utama</p>
											<img src={DEFAULT_IMAGE_URL} alt="Contoh banner full" className="w-full h-28 object-cover rounded-md border bg-muted" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
										</div>
										<div className="space-y-2">
											<p className="text-xs text-muted-foreground flex items-center gap-1"><Eye className="h-3 w-3" /> Contoh Orang Desktop</p>
											<img src={DEFAULT_IMAGE_URL} alt="Contoh orang desktop" className="w-full h-28 object-contain rounded-md border bg-muted" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
										</div>
									</div>
								</DashboardHintCard>
								<div className="grid grid-cols-1 md:grid-cols-2 gap-6">
									<SlotUploader
										year={currentData.year}
										slot="bennerfull"
										currentUrl={currentData.bennerfull}
										canEdit={canEdit}
										onUploaded={refresh}
										parentImageNonce={slotImageParentNonce}
									/>
									<SlotUploader
										year={currentData.year}
										slot="orang"
										currentUrl={currentData.orang}
										canEdit={canEdit}
										onUploaded={refresh}
										parentImageNonce={slotImageParentNonce}
									/>
								</div>
							</>
						) : (
							<>
								<DashboardHintCard
									title="Panduan Upload Background Full"
									variant="blue"
									storageKey="settings-home-images-desktop-fullbg"
									description="Upload 1 foto landscape lebar yang akan menjadi background seluruh area hero desktop. Fog gradient dan card teks tetap tampil di atasnya.">
									<ul className="list-disc list-inside text-blue-700 dark:text-blue-400 space-y-1 text-sm">
										<li><strong>Langkah</strong>: siapkan foto landscape (misal seluruh anggota atau foto divisi) → unggah → cek Preview Hero.</li>
										<li><strong>Resolusi</strong>: maks <code className="bg-blue-100 dark:bg-blue-900 px-1 rounded">3840 × 2160 px</code> (16:9 direkomendasikan). Semakin lebar semakin baik.</li>
										<li><strong>Tips</strong>: gunakan foto grup/landscape dengan komposisi tengah agar teks card tidak menabrak subjek utama.</li>
										<li><strong>Format</strong>: JPG/PNG/WebP &lt; 100 MB. Dikonversi ke WebP otomatis.</li>
										<li><strong>Fog & Card</strong>: gradient fog dan card &quot;Tentang Kami&quot; tetap tampil di atas background ini.</li>
									</ul>
									<div className="space-y-2 mt-3">
										<p className="text-xs text-muted-foreground flex items-center gap-1"><Eye className="h-3 w-3" /> Contoh Background Full</p>
										<img
											src="/attached_assets/benner/BackgroundFull.jpg"
											alt="Contoh background full"
											className="w-full h-32 object-cover rounded-md border bg-muted"
											onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
										/>
									</div>
								</DashboardHintCard>
								<div className="max-w-md">
									<SlotUploader
										year={currentData.year}
										slot="desktopBackground"
										currentUrl={currentData.desktopBackground || ''}
										canEdit={canEdit}
										onUploaded={refresh}
										parentImageNonce={slotImageParentNonce}
									/>
								</div>
							</>
						)}
					</CardContent>
				</Card>
			)}

			{/* Mobile banner uploads */}
			{currentData && (
				<Card>
					<CardHeader>
						<div className="flex items-center justify-between">
							<div>
								<CardTitle className="text-base">
									Banner Per-Divisi / Background ({currentData.year})
								</CardTitle>
								<CardDescription>
									Upload background per-divisi (di belakang orang). Dipakai untuk
									slideshow mobile dan mode &quot;Combined Cards&quot; di desktop.
									Urutan: kiri ke kanan sesuai slot.
								</CardDescription>
							</div>
							{canEdit && (
								<Button
									variant="outline"
									size="sm"
									onClick={() => setShowBannerEditor(true)}
									className="shrink-0">
									<Wand2 className="h-3.5 w-3.5 mr-1.5" />
									Buat Banner Otomatis
								</Button>
							)}
						</div>
					</CardHeader>
					<CardContent className="space-y-4">
						<DashboardHintCard
							title="Panduan Upload Banner Slot"
							variant="amber"
							storageKey="settings-home-images-banner-slots"
							description="Background per divisi untuk mobile dan mode Combined Cards. Urutan slot kiri–kanan mengikuti grid di bawah. Tombol «Buat Banner Otomatis» membuka editor: setelah mengubah isian, wajib klik «Perbarui pratinjau» (render di server), lalu «Simpan ke slot» — pratinjau tidak memperbarui sendiri.">
							<ul className="list-disc list-inside text-amber-700 dark:text-amber-400 space-y-1 text-sm">
								<li>
									<strong>Banner otomatis</strong>: klik <strong>«Buat Banner Otomatis»</strong> →
									isikan foto, warna tema, nama, divisi, logo → tiap kali mengubah sesuatu, klik{' '}
									<strong>«Perbarui pratinjau»</strong> agar gambar di-render ulang; jika puas, klik{' '}
									<strong>«Simpan ke slot»</strong> untuk mengunggah ke slot yang dipilih.
								</li>
								<li><strong>Langkah</strong>: siapkan gambar portrait per slot → unggah berurutan sesuai label (Ketua, Wakil, …) → cek pratinjau mobile.</li>
								<li>Resolusi maks: <code className="bg-amber-100 dark:bg-amber-900 px-1 rounded">1920 × 2400 px</code> (portrait). Format JPG/PNG/GIF/WebP, maks 100 MB.</li>
								<li><strong>Contoh valid</strong>: warna netral, area tengah tidak terlalu ramai agar teks tetap terbaca.</li>
								<li><strong>Contoh tidak valid</strong>: gambar landscape dipaksa ke slot portrait sehingga terpotong tidak enak; file korup.</li>
								<li><strong>Design tip</strong>: latar simetris/bersih karena foto orang di depan.</li>
								<li><strong>Jika gagal</strong>: kecilkan file; pastikan format gambar; ulang unggah.</li>
							</ul>
							<div className="flex flex-wrap gap-3 mt-3">
								{['ketua', 'wakil'].map((s) => (
									<div key={s} className="space-y-1">
										<p className="text-xs text-muted-foreground flex items-center gap-1"><Eye className="h-3 w-3" /> Contoh: {SLOT_LABELS[s] || s}</p>
										<img src={`/attached_assets/benner/${s}.webp`} alt={`Contoh ${s}`} className="h-24 w-auto object-cover rounded border bg-muted" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
									</div>
								))}
							</div>
						</DashboardHintCard>
						<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
							{bannerSlotIds.map((slot) => (
								<SlotUploader
									key={slot}
									year={currentData.year}
									slot={slot}
									label={slotLabels[slot] || slot}
									currentUrl={currentData.banners?.[slot] || ''}
									canEdit={canEdit}
									onUploaded={refresh}
									parentImageNonce={slotImageParentNonce}
								/>
							))}
						</div>
					</CardContent>
				</Card>
			)}

			{/* Orang solo per-slot (foreground desktop) */}
			{currentData && (
				<Card
					className={
						currentData.desktopMode !== 'combined' ? 'opacity-60' : ''
					}>
					<CardHeader>
						<CardTitle className="text-base">
							Orang Per-Divisi / Foreground ({currentData.year})
						</CardTitle>
						<CardDescription>
							{currentData.desktopMode !== 'combined' ? (
								<span className="text-amber-500 font-medium">
									Aktif saat mode desktop &quot;Combined Cards&quot;.{' '}
								</span>
							) : null}
							Upload foto orang solo per-divisi. Foto akan digabung menjadi satu
							komposisi di depan banner. Urutan: kiri ke kanan sesuai slot.
						</CardDescription>
					</CardHeader>
					<CardContent className="space-y-4">
						<DashboardHintCard
							title="Panduan Upload Foto Orang Slot"
							variant="green"
							storageKey="settings-home-images-person-slots"
							description="Hanya relevan saat mode desktop Combined Cards. Foto per slot digabung horizontal; gunakan PNG transparan dan pose seragam.">
							<ul className="list-disc list-inside text-green-700 dark:text-green-400 space-y-1 text-sm">
								<li><strong>Langkah</strong>: set mode <strong>Combined Cards</strong> → unggah tiap slot orang → samakan crop tinggi badan → simpan → cek Preview Hero.</li>
								<li>Resolusi maks <code className="bg-green-100 dark:bg-green-900 px-1 rounded">3840 × 2160 px</code>; portrait atau square. PNG direkomendasikan.</li>
								<li><strong>Contoh valid</strong>: cutout transparan, subjek sejajar kaki di bawah frame (<code className="bg-green-100 dark:bg-green-900 px-1 rounded">object-bottom</code>), pencahayaan mirip antar foto.</li>
								<li><strong>Contoh tidak valid</strong>: JPG dengan background kantor putih di belakang seluruh tubuh; resolusi terlalu kecil sehingga pecah di layar lebar.</li>
								<li><strong>Jika slot abu-abu</strong>: pastikan desktop mode = Combined Cards; tanpa itu upload dinonaktifkan sengaja.</li>
							</ul>
							<div className="flex flex-wrap gap-3 mt-3">
								{[
									{ id: 'ketua', label: 'Ketua' },
									{ id: 'wakil_ketua', label: 'Wakil Ketua' },
								].map((ex) => (
									<div key={ex.id} className="space-y-1">
										<p className="text-xs text-muted-foreground flex items-center gap-1">
											<Eye className="h-3 w-3" /> Contoh Orang Slot: {ex.label}
										</p>
										<img
											src={`/attached_assets/benner/2025/person__${ex.id}.webp`}
											alt={`Contoh orang slot ${ex.id}`}
											className="h-28 w-auto object-contain rounded border bg-muted"
											onError={(e) => {
												(e.target as HTMLImageElement).style.display = 'none';
											}}
										/>
									</div>
								))}
							</div>
						</DashboardHintCard>
						<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
							{bannerSlotIds.map((slot) => (
								<PersonSlotUploader
									key={slot}
									year={currentData.year}
									slot={slot}
									label={slotLabels[slot] || slot}
									currentUrl={currentData.people?.[slot] || ''}
									canEdit={canEdit && currentData.desktopMode === 'combined'}
									onUploaded={refresh}
									parentImageNonce={slotImageParentNonce}
								/>
							))}
						</div>
					</CardContent>
				</Card>
			)}

			{/* Hero Preview */}
			{currentData && (
				<Card>
					<CardHeader>
						<div className="flex items-center justify-between">
							<div>
								<CardTitle className="text-base">Pratinjau hero</CardTitle>
								<CardDescription>
									Preview realtime tampilan hero desktop & mobile dari state
									saat ini (belum disimpan).
								</CardDescription>
							</div>
							<Button
								variant="outline"
								size="sm"
								onClick={() => setShowPreview((v) => !v)}>
								<Eye className="h-3.5 w-3.5 mr-1" />
								{showPreview ? 'Sembunyikan' : 'Tampilkan'}
							</Button>
						</div>
					</CardHeader>
					{showPreview && (
						<CardContent className="space-y-4">
							<div className="flex items-center gap-2">
								<Button
									variant={previewMode === 'desktop' ? 'default' : 'outline'}
									size="sm"
									onClick={() => setPreviewMode('desktop')}>
									<Monitor className="h-3.5 w-3.5 mr-1" />
									Desktop
								</Button>
								<Button
									variant={previewMode === 'mobile' ? 'default' : 'outline'}
									size="sm"
									onClick={() => setPreviewMode('mobile')}>
									<Smartphone className="h-3.5 w-3.5 mr-1" />
									Mobile
								</Button>
							</div>
							<HeroPreview
								mode={previewMode}
								desktopMode={currentData.desktopMode}
								desktopBannerSource={effectiveDesktopBannerSource}
								bennerfullSrc={currentData.bennerfull}
								orangSrc={currentData.orang}
								desktopBackgroundSrc={currentData.desktopBackground || ''}
								banners={currentData.banners || {}}
								people={currentData.people || {}}
								slotIds={bannerSlotIds}
								siteName={settingsData?.siteName || 'HIMATIF'}
								siteTagline={settingsData?.siteTagline || ''}
								siteDescription={settingsData?.siteDescription || ''}
								logoUrl={settingsData?.logoUrl}
								navbarBrand={settingsData?.navbarBrand || 'HMTI'}
								updatedAt={currentData.updatedAt}
							/>
						</CardContent>
					)}
				</Card>
			)}

			{/* Copy dialog */}
			{showCopyDialog && currentData && (
				<div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4">
					<div className="w-full max-w-md rounded-lg bg-background border border-border p-6 shadow-lg">
						<h3 className="text-lg font-semibold mb-2">
							Copy Gambar dari {currentData.year}
						</h3>
						<p className="text-sm text-muted-foreground mb-4">
							Semua gambar akan di-copy ke tahun tujuan. URL gambar tetap sama
							(shared).
						</p>
						<div className="space-y-3">
							<div>
								<Label>Tahun Tujuan</Label>
								<Input
									type="number"
									placeholder="2026"
									value={copyTargetYear}
									onChange={(e) => setCopyTargetYear(e.target.value)}
								/>
							</div>
							<div className="flex items-center gap-2">
								<Switch aria-label="Timpa jika tahun tujuan sudah ada"
									checked={copyOverwrite}
									onCheckedChange={setCopyOverwrite}
								/>
								<Label>Timpa jika tahun tujuan sudah ada</Label>
							</div>
						</div>
						<div className="mt-4 flex justify-end gap-2">
							<Button
								variant="outline"
								onClick={() => setShowCopyDialog(false)}>
								Batal
							</Button>
							<Button
								disabled={copyMutation.isPending}
								onClick={() => {
									const t = parseInt(copyTargetYear, 10);
									if (t >= 2020 && t <= 2099) {
										copyMutation.mutate({
											sourceYear: currentData.year,
											targetYear: t,
											overwrite: copyOverwrite,
										});
									}
								}}>
								{copyMutation.isPending ? (
									<Loader2 className="h-4 w-4 mr-1 animate-spin" />
								) : (
									<Copy className="h-4 w-4 mr-1" />
								)}
								Copy
							</Button>
						</div>
					</div>
				</div>
			)}

			{/* Banner Editor Dialog */}
			{currentData && (
				<BannerEditor
					open={showBannerEditor}
					onOpenChange={setShowBannerEditor}
					year={currentData.year}
					slotIds={bannerSlotIds}
					slotLabels={slotLabels}
					onSaved={refresh}
				/>
			)}

			<ConfirmDeleteAlertDialog
				open={yearPendingDelete !== null}
				onOpenChange={(open) => {
					if (!open) setYearPendingDelete(null);
				}}
				title="Hapus tahun gambar?"
				description={
					yearPendingDelete != null
						? `Semua data gambar untuk tahun ${yearPendingDelete} akan dihapus dari server. Tindakan ini tidak dapat dibatalkan.`
						: null
				}
				isPending={deleteYearMutation.isPending}
				onConfirm={async () => {
					if (yearPendingDelete == null) return;
					await deleteYearMutation.mutateAsync(yearPendingDelete);
				}}
			/>
		</div>
	);
}

function PreviewNavbar({
	navbarBrand,
	isMobile,
}: {
	navbarBrand: string;
	isMobile?: boolean;
}) {
	const navLinks = [
		'Beranda',
		'Profil',
		'Kelembagaan',
		'Prodi',
		'Berita',
		'Galeri',
	];
	if (isMobile) {
		return (
			<header className="h-12 border-b border-border/60 bg-background/95 backdrop-blur-md shadow-[0_2px_12px_rgba(0,0,0,0.06)] relative z-50">
				<div className="max-w-7xl mx-auto px-4 h-full flex justify-between items-center">
					<span className="text-sm font-bold tracking-tight bg-gradient-to-r from-blue-600 via-blue-500 to-cyan-500 bg-clip-text text-transparent dark:from-blue-300 dark:via-cyan-200 dark:to-blue-100">
						{navbarBrand}
					</span>
					<div className="flex items-center gap-1">
						<div className="p-1.5 rounded-lg text-muted-foreground">
							<svg
								className="h-3.5 w-3.5 text-slate-500"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								strokeWidth="2">
								<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
							</svg>
						</div>
					</div>
				</div>
			</header>
		);
	}
	return (
		<header className="h-16 border-b border-border/60 bg-background/95 backdrop-blur-md shadow-[0_2px_12px_rgba(0,0,0,0.06)] relative z-50">
			<div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-full flex justify-between items-center">
				<span className="text-xl font-bold tracking-tight bg-gradient-to-r from-blue-600 via-blue-500 to-cyan-500 bg-clip-text text-transparent dark:from-blue-300 dark:via-cyan-200 dark:to-blue-100">
					{navbarBrand}
				</span>
				<nav className="flex items-center gap-1">
					{navLinks.map((l, i) => (
						<span
							key={l}
							className={`px-3 py-1.5 rounded-md text-sm font-medium transition-all duration-200 ${i === 0 ? 'bg-primary/10 text-primary' : 'text-foreground/70'}`}>
							{l}
							{l !== 'Beranda' && l !== 'Galeri' && (
								<svg
									className="inline-block ml-0.5 h-3 w-3 opacity-60"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									strokeWidth="2">
									<path d="m6 9 6 6 6-6" />
								</svg>
							)}
						</span>
					))}
				</nav>
				<div className="flex items-center gap-2">
					<div className="p-2 rounded-lg text-muted-foreground">
						<svg
							className="h-4 w-4 text-slate-500"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							strokeWidth="2">
							<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
						</svg>
					</div>
					<div className="flex items-center gap-2 px-2 py-1.5 rounded-lg">
						<div className="h-7 w-7 rounded-full bg-primary flex items-center justify-center">
							<span className="text-primary-foreground text-xs font-semibold">
								A
							</span>
						</div>
						<span className="text-sm font-medium text-foreground">Admin</span>
					</div>
				</div>
			</div>
		</header>
	);
}

function MobileFloatingNavPreview() {
	const icons = [
		<svg
			key="home"
			className="h-4 w-4"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2">
			<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
			<polyline points="9 22 9 12 15 12 15 22" />
		</svg>,
		<svg
			key="info"
			className="h-4 w-4"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2">
			<circle
				cx="12"
				cy="12"
				r="10"
			/>
			<path d="M12 16v-4" />
			<path d="M12 8h.01" />
		</svg>,
		<svg
			key="building"
			className="h-4 w-4"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2">
			<rect
				x="4"
				y="2"
				width="16"
				height="20"
				rx="2"
			/>
			<path d="M9 22v-4h6v4" />
			<path d="M8 6h.01" />
			<path d="M16 6h.01" />
			<path d="M12 6h.01" />
			<path d="M12 10h.01" />
			<path d="M12 14h.01" />
			<path d="M16 10h.01" />
			<path d="M16 14h.01" />
			<path d="M8 10h.01" />
			<path d="M8 14h.01" />
		</svg>,
		<svg
			key="file"
			className="h-4 w-4"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2">
			<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
			<polyline points="14 2 14 8 20 8" />
			<line
				x1="16"
				y1="13"
				x2="8"
				y2="13"
			/>
			<line
				x1="16"
				y1="17"
				x2="8"
				y2="17"
			/>
		</svg>,
		<svg
			key="book"
			className="h-4 w-4"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2">
			<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
			<path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
		</svg>,
	];
	return (
		<div className="absolute right-2 top-1/2 -translate-y-1/2 z-[55] flex flex-col gap-1.5 p-2 rounded-2xl bg-background/92 backdrop-blur-md border border-border/80 shadow-xl shadow-black/10">
			{icons.map((icon, i) => (
				<div
					key={i}
					className={`w-8 h-8 flex items-center justify-center rounded-xl ${i === 0 ? 'bg-primary/15 text-primary' : 'text-muted-foreground'}`}>
					{icon}
				</div>
			))}
			<div className="h-px bg-border/60 mx-0.5" />
			<div className="w-8 h-8 flex items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-cyan-500 text-white shadow-[0_2px_8px_rgba(37,99,235,0.4)]">
				<svg
					className="h-3.5 w-3.5"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					strokeWidth="2">
					<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
					<polyline points="10 17 15 12 10 7" />
					<line
						x1="15"
						y1="12"
						x2="3"
						y2="12"
					/>
				</svg>
			</div>
		</div>
	);
}

function HeroPreview({
	mode,
	desktopMode,
	desktopBannerSource = 'classic',
	bennerfullSrc,
	orangSrc,
	desktopBackgroundSrc = '',
	banners,
	people,
	slotIds,
	siteName,
	siteTagline,
	siteDescription,
	logoUrl,
	navbarBrand,
	updatedAt,
}: {
	mode: 'desktop' | 'mobile';
	desktopMode: 'bennerfull' | 'combined';
	desktopBannerSource?: 'classic' | 'fullBackground';
	bennerfullSrc: string;
	orangSrc: string;
	desktopBackgroundSrc?: string;
	banners: Record<string, string>;
	people: Record<string, string>;
	slotIds: string[];
	siteName: string;
	siteTagline: string;
	siteDescription: string;
	logoUrl?: string;
	navbarBrand?: string;
	updatedAt?: string;
}) {
	const brand = navbarBrand || siteName || 'HMTI';
	const heroOptions = useUiConfig().config.hero;
	const textBox = heroTextBoxPosition(heroOptions);
	const vs = homeImageVersionSuffix(updatedAt);
	const vBennerfull = bennerfullSrc ? bennerfullSrc + vs : bennerfullSrc;
	const vOrang = orangSrc ? orangSrc + vs : orangSrc;
	const vDesktopBg = desktopBackgroundSrc ? desktopBackgroundSrc + vs : desktopBackgroundSrc;
	const vBanners = useMemo(() => versionHomeImageUrls(banners, vs), [banners, vs]);
	const vPeople = useMemo(() => versionHomeImageUrls(people, vs), [people, vs]);

	const overrides = useMemo<HeroPreviewOverrides>(
		() => ({
			settings: {
				siteName,
				siteTagline,
				siteDescription,
				logoUrl,
				navbarBrand: brand,
				homeImageBannerSlots: slotIds.map((id, i) => ({
					id,
					label: id,
					order: i,
				})),
			},
			homeImages: {
				desktopMode,
				desktopBannerSource,
				bennerfull: vBennerfull,
				orang: vOrang,
				desktopBackground: vDesktopBg,
				banners: vBanners,
				people: vPeople,
			},
		}),
		[
			siteName,
			siteTagline,
			siteDescription,
			logoUrl,
			brand,
			slotIds,
			desktopMode,
			desktopBannerSource,
			vBennerfull,
			vOrang,
			vDesktopBg,
			vBanners,
			vPeople,
		],
	);

	const vpRef = useRef<HTMLDivElement>(null);
	const [vpScale, setVpScale] = useState(1);

	useEffect(() => {
		const el = vpRef.current;
		if (!el) return;
		const ro = new ResizeObserver(([entry]) => {
			setVpScale(entry.contentRect.width / 1920);
		});
		ro.observe(el);
		return () => ro.disconnect();
	}, []);

	if (mode === 'desktop') {
		return (
			<div
				ref={vpRef}
				className="relative w-full aspect-[16/9] rounded-lg overflow-hidden border bg-background shadow-lg">
				<div
					className="absolute top-0 left-0 origin-top-left"
					style={{ width: 1920, height: 1080, transform: `scale(${vpScale})` }}>
					<PreviewNavbar navbarBrand={brand} />
					<HeroPreviewCtx.Provider value={overrides}>
						<div
							className="relative w-full overflow-hidden"
							style={{ height: 'calc(100% - 64px)' }}>
							<div className="absolute inset-0 z-0">
								<HeroBannerContent
									desktopMode={desktopMode}
									desktopBannerSource={desktopBannerSource}
									slotOrder={slotIds}
									banners={vBanners}
									bennerfullSrc={vBennerfull}
									desktopBackgroundSrc={vDesktopBg}
								/>
							</div>
							<div
								className="absolute bottom-0 w-full h-full pointer-events-none z-[1]"
								style={{
									background:
										'var(--gradient-hero-fog, linear-gradient(to top, hsl(var(--background)) 0%, transparent 50%))',
								}}
							/>
							<div
								className="absolute z-[5] text-center bg-white/90 dark:bg-card/80 border border-slate-200/80 dark:border-border/70 backdrop-blur-sm px-8 py-8 rounded-xl shadow-[0_16px_48px_rgba(0,0,0,0.18)] dark:shadow-[0_16px_48px_rgba(0,0,0,0.45)]"
								style={{
									left: textBox.left,
									top: `${heroOptions.textTop}%`,
									transform: `translate(${textBox.shiftX}, -50%)`,
									minWidth: '340px',
								}}>
								<HeroDesktopText
									siteName={siteName}
									siteTagline={siteTagline}
									siteDescription={siteDescription}
									options={heroOptions}
								/>
							</div>
							{heroOptions.showScrollHint ? (
								<div className="absolute bottom-12 left-1/2 -translate-x-1/2 z-[5]">
									<HeroScrollIndicator />
								</div>
							) : null}
							<div className="absolute inset-0 z-[10] pointer-events-none">
								<div
									style={{
										transform: 'translateZ(0)',
										width: '100%',
										height: '100%',
									}}>
									<HeroPersonContent
										desktopMode={desktopMode}
										desktopBannerSource={desktopBannerSource}
										slotOrder={slotIds}
										people={vPeople}
										orangSrc={vOrang}
									/>
								</div>
							</div>
							<div
								className="absolute bottom-0 left-0 w-full h-1/2 pointer-events-none z-[11]"
								style={{
									background:
										'var(--gradient-hero-fog-front, linear-gradient(to top, hsl(var(--background)) 0%, transparent 100%))',
								}}
							/>
						</div>
					</HeroPreviewCtx.Provider>
				</div>
			</div>
		);
	}

	return (
		<div
			className="mx-auto rounded-xl overflow-hidden border shadow-lg bg-background relative"
			style={{ width: '375px', height: '700px' }}>
			<PreviewNavbar
				navbarBrand={brand}
				isMobile
			/>
			<HeroPreviewCtx.Provider value={overrides}>
				<div
					className="relative w-full overflow-hidden"
					style={{ height: 'calc(100% - 48px)' }}>
					<HeroMobileSlideshow
						slotOrder={slotIds}
						banners={vBanners}
						siteName={siteName}
						siteTagline={siteTagline}
						siteDescription={siteDescription}
						logoUrl={logoUrl}
						stats={{ organizationMembers: 500, berita: 50, libraryItems: 100 }}
						options={heroOptions}
					/>
				</div>
			</HeroPreviewCtx.Provider>
			<MobileFloatingNavPreview />
		</div>
	);
}

function SortableSlotRow({
	slot,
	dndId,
	idError,
	onIdChange,
	onLabelChange,
	onRemove,
}: {
	slot: BannerSlotDef;
	dndId: string;
	idError?: string;
	onIdChange: (val: string) => void;
	onLabelChange: (val: string) => void;
	onRemove: () => void;
}) {
	const {
		attributes,
		listeners,
		setNodeRef,
		transform,
		transition,
		isDragging,
	} = useSortable({ id: dndId });
	const style = {
		transform: CSS.Transform.toString(transform),
		transition,
		opacity: isDragging ? 0.5 : 1,
	};
	return (
		<div
			ref={setNodeRef}
			style={style}
			className="flex items-center gap-2 py-1.5 px-2 border rounded-lg bg-card">
			<button
				{...attributes}
				{...listeners}
				className="cursor-grab touch-none text-muted-foreground hover:text-foreground"
				aria-label="Drag">
				<GripVertical className="h-4 w-4" />
			</button>
			<div className="w-44 space-y-1">
				<Input
					value={slot.id}
					className={`h-8 text-xs ${idError ? 'border-destructive focus-visible:ring-destructive/30' : ''}`}
					onChange={(e) =>
						onIdChange(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'))
					}
				/>
				{idError && (
					<p className="text-[11px] text-destructive leading-tight">
						{idError}
					</p>
				)}
			</div>
			<Input
				value={slot.label}
				className="h-8 text-sm flex-1"
				onChange={(e) => onLabelChange(e.target.value)}
			/>
			<button
				className="text-destructive hover:text-destructive/80 p-1"
				onClick={onRemove}
				aria-label="Hapus slot">
				<Trash2 className="h-4 w-4" />
			</button>
		</div>
	);
}

function SlotEditorCard({
	editingSlots,
	setEditingSlots,
	newSlotId,
	setNewSlotId,
	newSlotLabel,
	setNewSlotLabel,
	saveSlotsMutation,
}: {
	editingSlots: BannerSlotDef[];
	setEditingSlots: (s: BannerSlotDef[]) => void;
	newSlotId: string;
	setNewSlotId: (v: string) => void;
	newSlotLabel: string;
	setNewSlotLabel: (v: string) => void;
	saveSlotsMutation: {
		isPending: boolean;
		mutate: (s: BannerSlotDef[]) => void;
	};
}) {
	const slotSensors = useSensors(
		useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
		useSensor(KeyboardSensor, {
			coordinateGetter: sortableKeyboardCoordinates,
		}),
	);
	const dndItems = editingSlots.map((_, idx) => `slot-${idx}`);
	const handleSlotDragEnd = (event: DragEndEvent) => {
		const { active, over } = event;
		if (over && active.id !== over.id) {
			const oldIdx = dndItems.indexOf(String(active.id));
			const newIdx = dndItems.indexOf(String(over.id));
			if (oldIdx < 0 || newIdx < 0) return;
			setEditingSlots(arrayMove(editingSlots, oldIdx, newIdx));
		}
	};
	const hasDuplicateId = editingSlots.some(
		(slot, idx) =>
			!slot.id ||
			editingSlots.some((other, j) => j !== idx && other.id === slot.id),
	);
	const hasInvalidRow = editingSlots.some(
		(slot) => !slot.id.trim() || !slot.label.trim(),
	);
	const cannotSave =
		saveSlotsMutation.isPending || hasDuplicateId || hasInvalidRow;
	return (
		<Card>
			<CardHeader>
				<CardTitle className="text-base">Slot Banner / Divisi</CardTitle>
				<CardDescription>
					Drag handle untuk mengatur urutan. Urutan dari atas ke bawah = kiri ke
					kanan di tampilan.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-4">
				<DndContext
					sensors={slotSensors}
					collisionDetection={closestCenter}
					onDragEnd={handleSlotDragEnd}>
					<SortableContext
						items={dndItems}
						strategy={verticalListSortingStrategy}>
						<div className="space-y-2">
							{editingSlots.map((slot, idx) => (
								<SortableSlotRow
									key={`${slot.id}-${idx}`}
									slot={slot}
									dndId={dndItems[idx]}
									idError={
										!slot.id.trim()
											? 'ID slot wajib diisi'
											: editingSlots.some(
														(s, i) => i !== idx && s.id === slot.id,
												  )
												? 'ID slot harus unik'
												: undefined
									}
									onIdChange={(val) => {
										const next = [...editingSlots];
										next[idx] = { ...next[idx], id: val };
										setEditingSlots(next);
									}}
									onLabelChange={(val) => {
										const next = [...editingSlots];
										next[idx] = { ...next[idx], label: val };
										setEditingSlots(next);
									}}
									onRemove={() =>
										setEditingSlots(editingSlots.filter((_, i) => i !== idx))
									}
								/>
							))}
						</div>
					</SortableContext>
				</DndContext>
				<div className="flex items-end gap-2 pt-2 border-t">
					<div className="space-y-1 flex-1">
						<Label className="text-xs">ID Slot Baru</Label>
						<Input
							value={newSlotId}
							onChange={(e) =>
								setNewSlotId(
									e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'),
								)
							}
							placeholder="divisi_baru"
							className="h-8 text-sm"
						/>
					</div>
					<div className="space-y-1 flex-1">
						<Label className="text-xs">Label</Label>
						<Input
							value={newSlotLabel}
							onChange={(e) => setNewSlotLabel(e.target.value)}
							placeholder="Divisi Baru"
							className="h-8 text-sm"
						/>
					</div>
					<Button
						variant="outline"
						size="sm"
						disabled={
							!newSlotId ||
							!newSlotLabel ||
							editingSlots.some((s) => s.id === newSlotId)
						}
						onClick={() => {
							setEditingSlots([
								...editingSlots,
								{
									id: newSlotId,
									label: newSlotLabel,
									order: editingSlots.length,
								},
							]);
							setNewSlotId('');
							setNewSlotLabel('');
						}}>
						<Plus className="h-3.5 w-3.5 mr-1" />
						Tambah
					</Button>
				</div>
				<div className="flex justify-end pt-2">
					<Button
						size="sm"
						disabled={cannotSave}
						onClick={() => saveSlotsMutation.mutate(editingSlots)}>
						{saveSlotsMutation.isPending ? (
							<Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
						) : (
							<Save className="h-3.5 w-3.5 mr-1" />
						)}
						Simpan Slot
					</Button>
				</div>
			</CardContent>
		</Card>
	);
}

function SlotUploader({
	year,
	slot,
	label,
	currentUrl,
	canEdit,
	onUploaded,
	parentImageNonce = 0,
}: {
	year: number;
	slot: string;
	label?: string;
	currentUrl: string;
	canEdit: boolean;
	onUploaded: () => void;
	/** Dinaikkan parent saat `refresh()` — memaksa gambar baru jika path URL sama (mis. upload dari Banner Editor). */
	parentImageNonce?: number;
}) {
	const displayLabel = label || SLOT_LABELS[slot] || slot;
	const { toast } = useToast();
	const fileRef = useRef<HTMLInputElement>(null);
	const [uploading, setUploading] = useState(false);
	const [deleting, setDeleting] = useState(false);
	const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
	const [cacheBust, setCacheBust] = useState(() => Date.now());

	const handleUpload = async (file: File) => {
		setUploading(true);
		try {
			const form = new FormData();
			form.append('image', file);
			const res = await fetch(`/api/home-images/${year}/upload/${slot}`, {
				method: 'POST',
				body: form,
				credentials: 'include',
			});
			if (!res.ok) {
				const err = await res.json().catch(() => ({}));
				throw new Error(err.message || 'Upload gagal');
			}
			setCacheBust(Date.now());
			onUploaded();
			toast({ title: `${displayLabel} berhasil diupload` });
		} catch (err: any) {
			toast({
				title: 'Upload Gagal',
				description: err.message,
				variant: 'destructive',
			});
		} finally {
			setUploading(false);
			if (fileRef.current) fileRef.current.value = '';
		}
	};

	const performDeleteSlotImage = async () => {
		if (!currentUrl) return;
		setDeleting(true);
		try {
			const res = await fetch(`/api/home-images/${year}/slot/${slot}`, {
				method: 'DELETE',
				credentials: 'include',
			});
			if (!res.ok) {
				const err = await res.json().catch(() => ({}));
				throw new Error(err.message || 'Hapus gagal');
			}
			setCacheBust(Date.now());
			onUploaded();
			toast({ title: `${displayLabel} berhasil dihapus` });
		} catch (err: any) {
			toast({
				title: 'Hapus Gagal',
				description: err.message,
				variant: 'destructive',
			});
			throw err;
		} finally {
			setDeleting(false);
		}
	};

	const handleDrop = (e: React.DragEvent) => {
		e.preventDefault();
		const file = e.dataTransfer.files[0];
		if (file) handleUpload(file);
	};

	return (
		<div className="space-y-2">
			<Label className="text-sm font-medium">{displayLabel}</Label>
			<div
				className="relative border-2 border-dashed rounded-lg overflow-hidden group"
				onDragOver={(e) => e.preventDefault()}
				onDrop={canEdit ? handleDrop : undefined}>
				{currentUrl ? (
					<img
						src={`${currentUrl}?v=${cacheBust}&r=${parentImageNonce}`}
						alt={slot}
						className="w-full h-32 object-cover bg-muted"
					/>
				) : (
					<div className="w-full h-32 bg-muted flex items-center justify-center text-muted-foreground text-sm">
						Belum ada gambar
					</div>
				)}
				{canEdit && (
					<div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
						{uploading || deleting ? (
							<Loader2 className="h-6 w-6 text-white animate-spin" />
						) : (
							<div className="flex items-center gap-2">
								<button
									type="button"
									className="flex items-center gap-1.5 text-white text-sm font-medium bg-white/20 backdrop-blur-sm rounded-lg px-3 py-1.5 hover:bg-white/30 transition"
									onClick={() => fileRef.current?.click()}>
									<Upload className="h-4 w-4" />
									Unggah
								</button>
								{currentUrl && (
									<button
										type="button"
										className="flex items-center gap-1.5 text-white text-sm font-medium bg-red-500/70 backdrop-blur-sm rounded-lg px-3 py-1.5 hover:bg-red-500/85 transition"
										onClick={() => setDeleteDialogOpen(true)}>
										<Trash2 className="h-4 w-4" />
										Hapus
									</button>
								)}
							</div>
						)}
					</div>
				)}
			</div>
			<input
				ref={fileRef}
				type="file"
				accept={ALL_IMAGE_ACCEPT}
				className="hidden"
				onChange={(e) => {
					const file = e.target.files?.[0];
					if (file) handleUpload(file);
				}}
			/>

			<ConfirmDeleteAlertDialog
				open={deleteDialogOpen}
				onOpenChange={setDeleteDialogOpen}
				title="Hapus gambar slot?"
				description={
					<>
						Hapus gambar untuk <strong className="text-foreground">{displayLabel}</strong>?
						Tindakan ini tidak dapat dibatalkan.
					</>
				}
				isPending={deleting}
				onConfirm={performDeleteSlotImage}
			/>
		</div>
	);
}

function PersonSlotUploader({
	year,
	slot,
	label,
	currentUrl,
	canEdit,
	onUploaded,
	parentImageNonce = 0,
}: {
	year: number;
	slot: string;
	label?: string;
	currentUrl: string;
	canEdit: boolean;
	onUploaded: () => void;
	parentImageNonce?: number;
}) {
	const displayLabel = label || SLOT_LABELS[slot] || slot;
	const { toast } = useToast();
	const fileRef = useRef<HTMLInputElement>(null);
	const [uploading, setUploading] = useState(false);
	const [deleting, setDeleting] = useState(false);
	const [personDeleteDialogOpen, setPersonDeleteDialogOpen] = useState(false);
	const [cacheBust, setCacheBust] = useState(() => Date.now());

	const handleUpload = async (file: File) => {
		setUploading(true);
		try {
			const form = new FormData();
			form.append('image', file);
			const res = await fetch(
				`/api/home-images/${year}/upload-person/${slot}`,
				{
					method: 'POST',
					body: form,
					credentials: 'include',
				},
			);
			if (!res.ok) {
				const err = await res.json().catch(() => ({}));
				throw new Error(err.message || 'Upload gagal');
			}
			setCacheBust(Date.now());
			onUploaded();
			toast({ title: `Orang ${displayLabel} berhasil diupload` });
		} catch (err: any) {
			toast({
				title: 'Upload Gagal',
				description: err.message,
				variant: 'destructive',
			});
		} finally {
			setUploading(false);
			if (fileRef.current) fileRef.current.value = '';
		}
	};

	const performDeletePersonPhoto = async () => {
		if (!currentUrl) return;
		setDeleting(true);
		try {
			const res = await fetch(`/api/home-images/${year}/person/${slot}`, {
				method: 'DELETE',
				credentials: 'include',
			});
			if (!res.ok) {
				const err = await res.json().catch(() => ({}));
				throw new Error(err.message || 'Hapus gagal');
			}
			setCacheBust(Date.now());
			onUploaded();
			toast({ title: `Orang ${displayLabel} berhasil dihapus` });
		} catch (err: any) {
			toast({
				title: 'Hapus Gagal',
				description: err.message,
				variant: 'destructive',
			});
			throw err;
		} finally {
			setDeleting(false);
		}
	};

	const handleDrop = (e: React.DragEvent) => {
		e.preventDefault();
		const file = e.dataTransfer.files[0];
		if (file) handleUpload(file);
	};

	return (
		<div className="space-y-2">
			<Label className="text-sm font-medium">{displayLabel}</Label>
			<div
				className="relative border-2 border-dashed border-blue-300 dark:border-blue-700 rounded-lg overflow-hidden group"
				onDragOver={(e) => e.preventDefault()}
				onDrop={canEdit ? handleDrop : undefined}>
				{currentUrl ? (
					<img
						src={`${currentUrl}?v=${cacheBust}&r=${parentImageNonce}`}
						alt={`Orang ${slot}`}
						className="w-full h-32 object-contain bg-muted"
					/>
				) : (
					<div className="w-full h-32 bg-muted/50 flex items-center justify-center text-muted-foreground text-sm">
						Belum ada foto orang
					</div>
				)}
				{canEdit && (
					<div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
						{uploading || deleting ? (
							<Loader2 className="h-6 w-6 text-white animate-spin" />
						) : (
							<div className="flex items-center gap-2">
								<button
									type="button"
									className="flex items-center gap-1.5 text-white text-sm font-medium bg-white/20 backdrop-blur-sm rounded-lg px-3 py-1.5 hover:bg-white/30 transition"
									onClick={() => fileRef.current?.click()}>
									<Upload className="h-4 w-4" />
									Unggah
								</button>
								{currentUrl && (
									<button
										type="button"
										className="flex items-center gap-1.5 text-white text-sm font-medium bg-red-500/70 backdrop-blur-sm rounded-lg px-3 py-1.5 hover:bg-red-500/85 transition"
										onClick={() => setPersonDeleteDialogOpen(true)}>
										<Trash2 className="h-4 w-4" />
										Hapus
									</button>
								)}
							</div>
						)}
					</div>
				)}
			</div>
			<input
				ref={fileRef}
				type="file"
				accept={ALL_IMAGE_ACCEPT}
				className="hidden"
				onChange={(e) => {
					const file = e.target.files?.[0];
					if (file) handleUpload(file);
				}}
			/>

			<ConfirmDeleteAlertDialog
				open={personDeleteDialogOpen}
				onOpenChange={setPersonDeleteDialogOpen}
				title="Hapus foto orang?"
				description={
					<>
						Hapus foto orang untuk <strong className="text-foreground">{displayLabel}</strong>?
						Tindakan ini tidak dapat dibatalkan.
					</>
				}
				isPending={deleting}
				onConfirm={performDeletePersonPhoto}
			/>
		</div>
	);
}

function SortableBlockRow({
	item,
	label,
	kind,
	canEdit,
	onToggle,
	onModeChange,
}: {
	item: HomeBlockItem;
	label: string;
	kind: 'section' | 'subItem';
	canEdit: boolean;
	onToggle: () => void;
	onModeChange?: (mode: 'summary' | 'full') => void;
}) {
	const {
		attributes,
		listeners,
		setNodeRef,
		transform,
		transition,
		isDragging,
	} = useSortable({ id: item.id });
	const style = {
		transform: CSS.Transform.toString(transform),
		transition,
		opacity: isDragging ? 0.5 : 1,
	};

	return (
		<div
			ref={setNodeRef}
			style={style}
			className="flex items-center gap-2 py-2.5 px-3 border rounded-lg bg-card mb-2">
			<button
				{...attributes}
				{...listeners}
				className="cursor-grab touch-none text-muted-foreground hover:text-foreground"
				disabled={!canEdit}
				aria-label="Drag">
				<GripVertical className="h-4 w-4" />
			</button>
			<div className="flex-1 min-w-0">
				<p className="text-sm font-medium truncate">{label}</p>
				{kind === 'subItem' && (
					<span className="text-xs text-muted-foreground">Sub-item</span>
				)}
			</div>
			{kind === 'subItem' && onModeChange && (
				<Select
					value={item.renderMode || 'summary'}
					onValueChange={(v) => onModeChange(v as 'summary' | 'full')}
					disabled={!canEdit}>
					<SelectTrigger className="w-28 h-8 text-xs">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="summary">Ringkasan</SelectItem>
						<SelectItem value="full">Penuh</SelectItem>
					</SelectContent>
				</Select>
			)}
			<Switch aria-label={`Tampilkan ${label}`}
				checked={item.visible}
				onCheckedChange={onToggle}
				disabled={!canEdit}
			/>
		</div>
	);
}

function SortableNavRow({
	id,
	visible,
	label,
	canEdit,
	onToggle,
}: {
	id: string;
	visible: boolean;
	label: string;
	canEdit: boolean;
	onToggle: () => void;
}) {
	const {
		attributes,
		listeners,
		setNodeRef,
		transform,
		transition,
		isDragging,
	} = useSortable({ id });
	const style = {
		transform: CSS.Transform.toString(transform),
		transition,
		opacity: isDragging ? 0.5 : 1,
	};

	return (
		<div
			ref={setNodeRef}
			style={style}
			className="flex items-center gap-2 py-2.5 px-3 border rounded-lg bg-card mb-2">
			<button
				{...attributes}
				{...listeners}
				className="cursor-grab touch-none text-muted-foreground hover:text-foreground"
				disabled={!canEdit}
				aria-label="Drag">
				<GripVertical className="h-4 w-4" />
			</button>
			<p className="flex-1 text-sm font-medium">{label}</p>
			<Switch aria-label={`Tampilkan ${label}`}
				checked={visible}
				onCheckedChange={onToggle}
				disabled={!canEdit}
			/>
		</div>
	);
}

const blockLabel = (id: string): string => {
	const sec = ALL_SECTION_BLOCKS.find((s) => s.id === id);
	if (sec) return sec.label;
	const sub = ALL_SUBITEM_BLOCKS.find((s) => s.id === id);
	if (sub) return sub.label;
	return id;
};

const navLabel = (id: string): string => {
	const n = ALL_NAVBAR_ITEMS.find((x) => x.id === id);
	return n ? n.label : id;
};

type NavbarEditorRow =
	| {
			rowId: string;
			type: 'item';
			navId: string;
			label: string;
			visible: boolean;
	  }
	| {
			rowId: string;
			type: 'group';
			groupId: string;
			label: string;
			visible: boolean;
	  };

export function HomeConfigTab({ canEdit, isTenant }: { canEdit: boolean; isTenant: boolean }) {
	const { toast } = useToast();
	const [showAddBlock, setShowAddBlock] = useState(false);

	const sensors = useSensors(
		useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
		useSensor(KeyboardSensor, {
			coordinateGetter: sortableKeyboardCoordinates,
		}),
	);

	const { data: settings, isLoading } = useQuery<{ homeConfig?: HomeConfig }>({
		queryKey: ['/api/settings'],
		staleTime: 0,
	});

	const buildInitial = useCallback((): HomeConfig => {
		const prodiFilter = (items: any[]) =>
			isTenant ? items.filter((i: any) => i.id !== 'prodi' && i.id !== 'karya') : items;
		// Blok "Karya Mahasiswa TI" (baru) disisipkan setelah Toko bila belum ada — sama dengan beranda publik
		const withKarya = (blocks: HomeBlockItem[]): HomeBlockItem[] =>
			isTenant ? blocks : withKaryaDefault(blocks, () => ({ id: 'karya', kind: 'section', visible: true }));

		if (settings?.homeConfig?.blocks?.length) {
			const currentNavbar = settings.homeConfig.navbar?.length
				? settings.homeConfig.navbar
				: [];
			const currentIds = new Set(currentNavbar.map((n) => n.id));
			const defaultCfg = isTenant ? DEFAULT_TENANT_HOME_CONFIG : DEFAULT_HOME_CONFIG;
			const missing = defaultCfg.navbar.filter(
				(n) => !currentIds.has(n.id),
			);
			// Item navbar baru masuk di akhir, kecuali "Karya TI" yang default setelah Toko (sama dengan navbar publik)
			const mergedNavbar = withKaryaDefault(
				[...currentNavbar, ...missing.filter((n) => n.id !== 'karya')],
				() => ({ id: 'karya', visible: true }),
			);

			const sourceGroups: HomeNavbarGroup[] = Array.isArray(
				settings.homeConfig.navbarGroups,
			)
				? settings.homeConfig.navbarGroups
				: [];
			const navbarIdSet = new Set(prodiFilter(mergedNavbar).map((n) => n.id));
			const sanitizedGroups: HomeNavbarGroup[] = sourceGroups.map((g) => ({
				id: g.id,
				label: g.label,
				visible: g.visible !== false,
				allowNestedChildren: g.allowNestedChildren !== false,
				members: (g.members || []).filter((m) => navbarIdSet.has(m)),
			}));

			return {
				blocks: prodiFilter(withKarya(settings.homeConfig.blocks)),
				navbar: prodiFilter(mergedNavbar),
				navbarGroups: sanitizedGroups,
				showDashboardLink: settings.homeConfig.showDashboardLink ?? true,
			};
		}
		return isTenant
			? {
					blocks: TENANT_SECTION_BLOCKS.map((s) => ({
						id: s.id,
						kind: 'section' as const,
						visible: true,
					})),
					navbar: TENANT_NAVBAR_ITEMS.map((n) => ({ id: n.id, visible: true })),
					navbarGroups: [],
					showDashboardLink: true,
				}
			: DEFAULT_HOME_CONFIG;
	}, [settings, isTenant]);

	const [formBlocks, setFormBlocks] = useState<HomeBlockItem[]>([]);
	const [formNavbar, setFormNavbar] = useState<HomeNavbarItem[]>([]);
	const [formNavbarGroups, setFormNavbarGroups] = useState<HomeNavbarGroup[]>(
		[],
	);
	const [formShowDashLink, setFormShowDashLink] = useState(true);

	const navbarRowsForEditor = useMemo<NavbarEditorRow[]>(() => {
		const rows: NavbarEditorRow[] = [];
		const memberToGroup = new Map<string, HomeNavbarGroup>();
		for (const g of formNavbarGroups) {
			for (const m of g.members) memberToGroup.set(m, g);
		}
		const emittedGroupIds = new Set<string>();
		for (const n of formNavbar) {
			const g = memberToGroup.get(n.id);
			if (g) {
				if (emittedGroupIds.has(g.id)) continue;
				emittedGroupIds.add(g.id);
				const membersText = g.members
					.map((m) => navLabel(m))
					.filter(Boolean)
					.join(', ');
				rows.push({
					rowId: `group:${g.id}`,
					type: 'group',
					groupId: g.id,
					label: `${g.label} (${membersText})`,
					visible: g.visible !== false,
				});
				continue;
			}
			rows.push({
				rowId: `item:${n.id}`,
				type: 'item',
				navId: n.id,
				label: navLabel(n.id),
				visible: n.visible,
			});
		}
		return rows;
	}, [formNavbar, formNavbarGroups]);

	useEffect(() => {
		const cfg = buildInitial();
		setFormBlocks(cfg.blocks);
		setFormNavbar(cfg.navbar);
		setFormNavbarGroups(cfg.navbarGroups || []);
		setFormShowDashLink(cfg.showDashboardLink);
	}, [buildInitial]);

	const mutation = useMutation({
		mutationFn: async (data: HomeConfig) => {
			const res = await apiRequest('PUT', '/api/settings/home-config', data);
			return res.json();
		},
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: ['/api/settings'] });
			toast({
				title: 'Berhasil',
				description: 'Pengaturan beranda berhasil disimpan.',
			});
		},
		onError: (err: any) => {
			toast({
				title: 'Gagal',
				description: err?.message || 'Gagal menyimpan pengaturan beranda.',
				variant: 'destructive',
			});
		},
	});

	const handleBlockDragEnd = (event: DragEndEvent) => {
		const { active, over } = event;
		if (!over || active.id === over.id) return;
		setFormBlocks((prev) => {
			const oldIdx = prev.findIndex((b) => b.id === active.id);
			const newIdx = prev.findIndex((b) => b.id === over.id);
			return arrayMove(prev, oldIdx, newIdx);
		});
	};

	const handleNavDragEnd = (event: DragEndEvent) => {
		const { active, over } = event;
		if (!over || active.id === over.id) return;
		const rowIds = navbarRowsForEditor.map((r) => r.rowId);
		const oldIdx = rowIds.indexOf(String(active.id));
		const newIdx = rowIds.indexOf(String(over.id));
		if (oldIdx < 0 || newIdx < 0) return;
		const reorderedRows = arrayMove(navbarRowsForEditor, oldIdx, newIdx);
		const navMap = new Map(formNavbar.map((n) => [n.id, n] as const));
		const nextOrderIds: string[] = [];
		for (const row of reorderedRows) {
			if (row.type === 'item') {
				nextOrderIds.push(row.navId);
			} else {
				const g = formNavbarGroups.find((x) => x.id === row.groupId);
				if (!g) continue;
				for (const m of g.members) {
					if (navMap.has(m)) nextOrderIds.push(m);
				}
			}
		}
		setFormNavbar(
			nextOrderIds.map((id) => navMap.get(id)).filter(Boolean) as HomeNavbarItem[],
		);
	};

	const toggleBlock = (id: string) => {
		if (!canEdit) return;
		setFormBlocks((prev) =>
			prev.map((b) => (b.id === id ? { ...b, visible: !b.visible } : b)),
		);
	};

	const setBlockMode = (id: string, mode: 'summary' | 'full') => {
		if (!canEdit) return;
		setFormBlocks((prev) =>
			prev.map((b) => (b.id === id ? { ...b, renderMode: mode } : b)),
		);
	};

	const toggleNav = (id: string) => {
		if (!canEdit) return;
		setFormNavbar((prev) =>
			prev.map((n) => (n.id === id ? { ...n, visible: !n.visible } : n)),
		);
	};

	const claimedMemberIds = useMemo(() => {
		const set = new Set<string>();
		for (const g of formNavbarGroups) {
			for (const m of g.members) set.add(m);
		}
		return set;
	}, [formNavbarGroups]);

	const navbarOptionsForGroups = useMemo(
		() =>
			formNavbar
				.map((n) => ({ id: n.id, label: navLabel(n.id) }))
				.filter((n) => n.id !== 'home'),
		[formNavbar],
	);

	const generateGroupId = useCallback(
		(label: string) => {
			const base =
				label
					.toLowerCase()
					.replace(/[^a-z0-9]+/g, '-')
					.replace(/^-+|-+$/g, '') || 'grup';
			let candidate = `group-${base}`;
			let counter = 2;
			const existing = new Set(formNavbarGroups.map((g) => g.id));
			while (existing.has(candidate)) {
				candidate = `group-${base}-${counter++}`;
			}
			return candidate;
		},
		[formNavbarGroups],
	);

	const addNavbarGroup = (label: string, members: string[]) => {
		if (!canEdit) return;
		const cleanLabel = label.trim();
		if (!cleanLabel) return;
		const dedupMembers = Array.from(new Set(members)).filter(
			(m) => !claimedMemberIds.has(m) && m !== 'home',
		);
		setFormNavbarGroups((prev) => [
			...prev,
			{
				id: generateGroupId(cleanLabel),
				label: cleanLabel,
				visible: true,
				allowNestedChildren: true,
				members: dedupMembers,
			},
		]);
	};

	const updateNavbarGroup = (
		id: string,
		patch: Partial<HomeNavbarGroup>,
	) => {
		if (!canEdit) return;
		setFormNavbarGroups((prev) =>
			prev.map((g) => (g.id === id ? { ...g, ...patch } : g)),
		);
	};

	const toggleGroupMember = (groupId: string, memberId: string) => {
		if (!canEdit) return;
		setFormNavbarGroups((prev) =>
			prev.map((g) => {
				if (g.id !== groupId) return g;
				if (g.members.includes(memberId)) {
					return { ...g, members: g.members.filter((m) => m !== memberId) };
				}
				const claimedByOther = prev.some(
					(other) => other.id !== groupId && other.members.includes(memberId),
				);
				if (claimedByOther) return g;
				return { ...g, members: [...g.members, memberId] };
			}),
		);
	};

	const removeNavbarGroup = (id: string) => {
		if (!canEdit) return;
		setFormNavbarGroups((prev) => prev.filter((g) => g.id !== id));
	};

	const reorderGroupMembers = (
		groupId: string,
		activeMemberId: string,
		overMemberId: string,
	) => {
		if (!canEdit || activeMemberId === overMemberId) return;
		setFormNavbarGroups((prev) =>
			prev.map((g) => {
				if (g.id !== groupId) return g;
				const oldIdx = g.members.indexOf(activeMemberId);
				const newIdx = g.members.indexOf(overMemberId);
				if (oldIdx < 0 || newIdx < 0) return g;
				return { ...g, members: arrayMove(g.members, oldIdx, newIdx) };
			}),
		);
	};

	const addBlock = (id: string, kind: 'section' | 'subItem') => {
		if (!canEdit) return;
		if (formBlocks.some((b) => b.id === id)) return;
		setFormBlocks((prev) => [
			...prev,
			{
				id,
				kind,
				visible: true,
				renderMode: kind === 'subItem' ? 'summary' : undefined,
			},
		]);
		setShowAddBlock(false);
	};

	const removeBlock = (id: string) => {
		if (!canEdit) return;
		setFormBlocks((prev) => prev.filter((b) => b.id !== id));
	};

	const sectionSource = isTenant ? TENANT_SECTION_BLOCKS : ALL_SECTION_BLOCKS;
	const availableSections = sectionSource.filter(
		(s) => !formBlocks.some((b) => b.id === s.id),
	);
	const availableSubItems = ALL_SUBITEM_BLOCKS.filter(
		(s) => !formBlocks.some((b) => b.id === s.id),
	);

	if (isLoading) {
		return (
			<div className="flex justify-center items-center h-64">
				<Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
			</div>
		);
	}

	return (
		<div className="space-y-6">
			{!canEdit && (
				<div className="p-3 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-md">
					<p className="text-sm text-yellow-800 dark:text-yellow-200">
						Kamu hanya bisa melihat pengaturan beranda. Hubungi owner/admin
						untuk mendapatkan permission <strong>home_settings.edit</strong>.
					</p>
				</div>
			)}

			<DashboardHintCard
				title="Panduan: Susunan beranda"
				variant="green"
				storageKey="settings-home-config"
				description="Mengatur blok konten beranda dan navbar. Konten Berita, Event, dan Galeri di beranda mengikuti data di masing-masing modul: penyematan YouTube/Google Drive di artikel/event diatur di editor; galeri memakai tautan Drive (file/folder) di Dashboard Galeri. Domain embed tambahan di tab Settings terkait (domain embed).">
				<ul className="list-disc list-inside space-y-1.5 text-sm">
					<li>
						<strong>Langkah</strong>: drag blok untuk urutan vertikal → toggle tampil untuk setiap blok → atur sub-mode jika UI menyediakan (Ringkasan/Penuh) → <strong>Simpan</strong> → buka beranda publik di jendela penyamaran.
					</li>
					<li>
						<strong>Contoh valid</strong>: Hero di atas, Berita di bawah; navbar menampilkan hanya menu yang relevan; blok yang tidak dipakai dimatikan agar halaman ringkas.
					</li>
					<li>
						<strong>Contoh tidak valid</strong>: menyimpan tanpa izin <code className="text-xs bg-muted px-1 rounded">home_settings.edit</code>; menambah blok duplikat jika server melarang.
					</li>
					<li>
						<strong>Jika tidak berubah</strong>: hard refresh; pastikan simpan sukses; cek apakah Anda di tenant vs utama (data berbeda).
					</li>
					<li>
						<strong>Izin</strong>: <code className="text-xs bg-muted px-1 rounded">home_settings.edit</code> untuk mengubah susunan; peringatan kuning di atas tetap muncul jika hanya baca.
					</li>
				</ul>
			</DashboardHintCard>

			<Card>
				<CardHeader>
					<div className="flex items-center justify-between">
						<div>
							<CardTitle>Urutan Beranda</CardTitle>
							<CardDescription>
								Drag & drop untuk mengatur urutan tampilan di halaman beranda.
								Toggle untuk show/hide. Untuk sub-item, pilih mode tampilan
								(Ringkasan / Penuh).
							</CardDescription>
						</div>
						{canEdit && (
							<Button
								variant="outline"
								size="sm"
								onClick={() => setShowAddBlock(!showAddBlock)}>
								<Plus className="h-4 w-4 mr-1" />
								Tambah
							</Button>
						)}
					</div>
				</CardHeader>
				<CardContent>
					{showAddBlock && (
						<div className="mb-4 p-3 border rounded-lg bg-muted/30 space-y-3">
							<p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
								Pilih block untuk ditambahkan:
							</p>
							{availableSections.length > 0 && (
								<div>
									<p className="text-xs text-muted-foreground mb-1">
										Section utama
									</p>
									<div className="flex flex-wrap gap-1.5">
										{availableSections.map((s) => (
											<Button
												key={s.id}
												variant="outline"
												size="sm"
												className="text-xs h-7"
												onClick={() => addBlock(s.id, 'section')}>
												{s.label}
											</Button>
										))}
									</div>
								</div>
							)}
							{availableSubItems.length > 0 && (
								<div>
									<p className="text-xs text-muted-foreground mb-1">
										Sub-item (dropdown)
									</p>
									<div className="flex flex-wrap gap-1.5">
										{availableSubItems.map((s) => (
											<Button
												key={s.id}
												variant="outline"
												size="sm"
												className="text-xs h-7"
												onClick={() => addBlock(s.id, 'subItem')}>
												{s.label}
											</Button>
										))}
									</div>
								</div>
							)}
							{availableSections.length === 0 &&
								availableSubItems.length === 0 && (
									<p className="text-sm text-muted-foreground">
										Semua block sudah ditambahkan.
									</p>
								)}
						</div>
					)}

					<DndContext
						sensors={sensors}
						collisionDetection={closestCenter}
						onDragEnd={handleBlockDragEnd}>
						<SortableContext
							items={formBlocks.map((b) => b.id)}
							strategy={verticalListSortingStrategy}>
							{formBlocks.map((block) => (
								<div
									key={block.id}
									className="group relative">
									<SortableBlockRow
										item={block}
										label={blockLabel(block.id)}
										kind={block.kind}
										canEdit={canEdit}
										onToggle={() => toggleBlock(block.id)}
										onModeChange={
											block.kind === 'subItem'
												? (mode) => setBlockMode(block.id, mode)
												: undefined
										}
									/>
									{canEdit && (
										<button
											onClick={() => removeBlock(block.id)}
											className="absolute -right-2 -top-2 hidden group-hover:flex h-5 w-5 items-center justify-center rounded-full bg-destructive text-destructive-foreground text-xs"
											aria-label="Hapus">
											&times;
										</button>
									)}
								</div>
							))}
						</SortableContext>
					</DndContext>

					{formBlocks.length === 0 && (
						<p className="text-sm text-muted-foreground text-center py-8">
							Belum ada block. Klik "Tambah" untuk menambahkan.
						</p>
					)}
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle>Navbar</CardTitle>
					<CardDescription>
						Drag & drop untuk mengatur urutan dan show/hide item navigasi utama
						di halaman publik. Dropdown children mengikuti parent.
					</CardDescription>
				</CardHeader>
				<CardContent>
					<DndContext
						sensors={sensors}
						collisionDetection={closestCenter}
						onDragEnd={handleNavDragEnd}>
						<SortableContext
							items={navbarRowsForEditor.map((r) => r.rowId)}
							strategy={verticalListSortingStrategy}>
							{navbarRowsForEditor.map((row) => (
								<SortableNavRow
									key={row.rowId}
									id={row.rowId}
									visible={row.visible}
									label={row.label}
									canEdit={canEdit}
									onToggle={() => {
										if (row.type === 'group') {
											updateNavbarGroup(row.groupId, {
												visible: !row.visible,
											});
										} else {
											toggleNav(row.navId);
										}
									}}
								/>
							))}
						</SortableContext>
					</DndContext>

					<div className="flex items-center justify-between py-2.5 px-3 border rounded-lg bg-card mt-2">
						<p className="text-sm font-medium">
							Link Dashboard (di dropdown user)
						</p>
						<Switch aria-label="Link Dashboard"
							checked={formShowDashLink}
							onCheckedChange={(v) => canEdit && setFormShowDashLink(v)}
							disabled={!canEdit}
						/>
					</div>
				</CardContent>
			</Card>

			<NavbarGroupsEditor
				groups={formNavbarGroups}
				options={navbarOptionsForGroups}
				navOrder={formNavbar.map((n) => n.id)}
				claimedMemberIds={claimedMemberIds}
				canEdit={canEdit}
				onAdd={addNavbarGroup}
				onUpdate={updateNavbarGroup}
				onToggleMember={toggleGroupMember}
				onReorderMembers={reorderGroupMembers}
				onRemove={removeNavbarGroup}
			/>

			{canEdit && (
				<div className="flex justify-end">
					<Button
						onClick={() =>
							mutation.mutate({
								blocks: formBlocks,
								navbar: formNavbar,
								navbarGroups: formNavbarGroups,
								showDashboardLink: formShowDashLink,
							})
						}
						disabled={mutation.isPending}>
						{mutation.isPending ? (
							<>
								<Loader2 className="mr-2 h-4 w-4 animate-spin" />
								Menyimpan...
							</>
						) : (
							<>
								<Save className="mr-2 h-4 w-4" />
								Simpan Pengaturan Beranda
							</>
						)}
					</Button>
				</div>
			)}
		</div>
	);
}

function NavbarGroupsEditor({
	groups,
	options,
	navOrder,
	claimedMemberIds,
	canEdit,
	onAdd,
	onUpdate,
	onToggleMember,
	onReorderMembers,
	onRemove,
}: {
	groups: HomeNavbarGroup[];
	options: { id: string; label: string }[];
	navOrder: string[];
	claimedMemberIds: Set<string>;
	canEdit: boolean;
	onAdd: (label: string, members: string[]) => void;
	onUpdate: (id: string, patch: Partial<HomeNavbarGroup>) => void;
	onToggleMember: (groupId: string, memberId: string) => void;
	onReorderMembers: (
		groupId: string,
		activeMemberId: string,
		overMemberId: string,
	) => void;
	onRemove: (id: string) => void;
}) {
	const memberDnDSensors = useSensors(
		useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
		useSensor(KeyboardSensor, {
			coordinateGetter: sortableKeyboardCoordinates,
		}),
	);
	const [labelDraft, setLabelDraft] = useState('');
	const [memberDraft, setMemberDraft] = useState<string[]>([]);

	const addDisabled = !canEdit || !labelDraft.trim();
	const optionLabel = (id: string) => options.find((o) => o.id === id)?.label || id;
	const previewRoot = useMemo(() => {
		const memberToGroup = new Map<string, string>();
		for (const g of groups) {
			for (const m of g.members) {
				if (!memberToGroup.has(m)) memberToGroup.set(m, g.label);
			}
		}
		const root: string[] = [];
		const seenGroup = new Set<string>();
		for (const id of navOrder) {
			const gLabel = memberToGroup.get(id);
			if (gLabel) {
				if (!seenGroup.has(gLabel)) {
					seenGroup.add(gLabel);
					root.push(gLabel);
				}
				continue;
			}
			root.push(optionLabel(id));
		}
		return root;
	}, [groups, navOrder, options]);

	return (
		<Card>
			<CardHeader>
				<CardTitle>Merge Group Navbar</CardTitle>
				<CardDescription>
					Gabung beberapa item navbar menjadi satu parent dropdown (contoh:
					Media). Item YouTube & Instagram bisa dicentang ke grup Media bersama
					Event/Berita/Galeri. Item yang sudah dipakai grup lain tidak bisa
					dipilih ulang.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-4">
				<div className="rounded-lg border p-3 space-y-3">
					<Label>Tambah Grup Baru</Label>
					<div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-2">
						<Input
							value={labelDraft}
							onChange={(e) => setLabelDraft(e.target.value)}
							placeholder="Contoh: Media"
							disabled={!canEdit}
						/>
						<Button
							type="button"
							disabled={addDisabled}
							onClick={() => {
								onAdd(labelDraft, memberDraft);
								setLabelDraft('');
								setMemberDraft([]);
							}}>
							<Plus className="h-4 w-4 mr-1" />
							Tambah Grup
						</Button>
					</div>
					<div className="flex flex-wrap gap-2">
						{options.map((o) => {
							const selected = memberDraft.includes(o.id);
							const locked = claimedMemberIds.has(o.id) && !selected;
							return (
								<button
									type="button"
									key={`draft-${o.id}`}
									disabled={!canEdit || locked}
									onClick={() =>
										setMemberDraft((prev) =>
											prev.includes(o.id)
												? prev.filter((x) => x !== o.id)
												: [...prev, o.id],
										)
									}
									className={`px-2.5 py-1 rounded-md text-xs border transition-colors ${
										selected
											? 'bg-primary/10 text-primary border-primary/40'
											: 'bg-muted/30 text-foreground/80 border-border'
									} ${locked ? 'opacity-40 cursor-not-allowed' : ''}`}>
									{o.label}
								</button>
							);
						})}
					</div>
				</div>

				{groups.length === 0 ? (
					<p className="text-sm text-muted-foreground">
						Belum ada grup merge. Tambahkan grup untuk merapikan navbar.
					</p>
				) : (
					<div className="space-y-3">
						{groups.map((g) => (
							<div key={g.id} className="border rounded-lg p-3 space-y-3">
								<div className="flex items-center gap-2">
									<Input
										value={g.label}
										onChange={(e) =>
											onUpdate(g.id, { label: e.target.value })
										}
										disabled={!canEdit}
									/>
									<div className="flex items-center gap-2">
										<Label className="text-xs">Tampil</Label>
										<Switch aria-label="Tampil"
											checked={g.visible !== false}
											onCheckedChange={(v) =>
												onUpdate(g.id, { visible: v })
											}
											disabled={!canEdit}
										/>
									</div>
									<div className="flex items-center gap-2">
										<Label className="text-xs">Nested</Label>
										<Switch aria-label="Nested"
											checked={g.allowNestedChildren !== false}
											onCheckedChange={(v) =>
												onUpdate(g.id, { allowNestedChildren: v })
											}
											disabled={!canEdit}
										/>
									</div>
									<Button
										type="button"
										variant="outline"
										size="sm"
										disabled={!canEdit}
										onClick={() => onRemove(g.id)}>
										<Trash2 className="h-3.5 w-3.5 mr-1" />
										Hapus
									</Button>
								</div>
								{g.members.length > 1 && (
									<div className="text-[11px] text-muted-foreground">
										Urutan member (drag chip): {g.members.map(optionLabel).join(' -> ')}
									</div>
								)}
								<div className="flex flex-wrap gap-2">
									{options.map((o) => {
										const selected = g.members.includes(o.id);
										const locked =
											claimedMemberIds.has(o.id) && !selected;
										return (
											<button
												type="button"
												key={`${g.id}-${o.id}`}
												disabled={!canEdit || locked}
												onClick={() => onToggleMember(g.id, o.id)}
												className={`px-2.5 py-1 rounded-md text-xs border transition-colors ${
													selected
														? 'bg-primary/10 text-primary border-primary/40'
														: 'bg-muted/30 text-foreground/80 border-border'
												} ${locked ? 'opacity-40 cursor-not-allowed' : ''}`}>
												{o.label}
											</button>
										);
									})}
								</div>
								{g.members.length > 0 && (
									<DndContext
										sensors={memberDnDSensors}
										collisionDetection={closestCenter}
										onDragEnd={(event) => {
											const { active, over } = event;
											if (!over) return;
											onReorderMembers(
												g.id,
												String(active.id),
												String(over.id),
											);
										}}>
										<SortableContext
											items={g.members}
											strategy={horizontalListSortingStrategy}>
											<div className="flex flex-wrap gap-2">
												{g.members.map((mid) => (
													<SortableGroupMemberChip
														key={`${g.id}-member-${mid}`}
														memberId={mid}
														label={optionLabel(mid)}
														disabled={!canEdit}
													/>
												))}
											</div>
										</SortableContext>
									</DndContext>
								)}
							</div>
						))}
					</div>
				)}
				<div className="rounded-md border bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
					Preview root navbar: {previewRoot.join(' -> ')}
				</div>
			</CardContent>
		</Card>
	);
}

function SortableGroupMemberChip({
	memberId,
	label,
	disabled,
}: {
	memberId: string;
	label: string;
	disabled: boolean;
}) {
	const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
		useSortable({
			id: memberId,
			disabled,
		});

	return (
		<div
			ref={setNodeRef}
			style={{
				transform: CSS.Transform.toString(transform),
				transition,
				opacity: isDragging ? 0.6 : 1,
			}}
			{...attributes}
			{...listeners}
			className={`px-2.5 py-1 rounded-md text-xs border bg-primary/10 text-primary border-primary/40 ${
				disabled ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
			}`}>
			{label}
		</div>
	);
}
