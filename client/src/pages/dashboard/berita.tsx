import { useUiConfig } from '@/revamp/use-ui-config';
import { looseMatches } from '@shared/smart-search';
import BeritaEditor from '@/components/dashboard/berita-editor';
import CommentPanel from '@/components/dashboard/comment-panel';
import { ConfirmDeleteAlertDialog } from '@/components/dashboard/confirm-delete-alert-dialog';
import DashboardLayout from '@/components/dashboard/dashboard-layout';
import { DashboardHintCard } from '@/components/dashboard/dashboard-hint-card';
import SharingPanel from '@/components/dashboard/sharing-panel';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { usePagination } from '@/hooks/use-pagination';
import { usePermissionGuardWithSharing } from '@/hooks/use-permission-guard';
import { usePermissionRefresh } from '@/hooks/use-permission-refresh';
import { useToast } from '@/hooks/use-toast';
import { ActivityTemplates, logActivity } from '@/lib/activity-logger';
import { useAuth } from '@/lib/auth';
import { apiRequest } from '@/lib/queryClient';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Edit, Loader2, Plus, Search, Share2, Trash2 } from 'lucide-react';
import { buildBeritaEncoPageData } from '@shared/dashboard-enco-context';
import { useEffect, useMemo, useRef, useState } from 'react';

interface BeritaData {
	_id: string;
	title: string;
	excerpt: string;
	content: string;
	image: string;
	published: boolean;
	author: string;
	authorId: string;
	createdAt: string;
	updatedAt: string;
	date?: string;
	time?: string;
	_sharingPermission?: 'view' | 'edit';
	_sharingStatus?: 'pending' | 'approved';
	authorsDisplay?: string;
}

interface BeritaRequestable {
	_id: string;
	title: string;
	published?: boolean;
}

export default function DashboardBerita() {
	const { isNew } = useUiConfig();
	const [searchQuery, setSearchQuery] = useState('');
	const [requestTitleQuery, setRequestTitleQuery] = useState('');
	const [isEditorOpen, setIsEditorOpen] = useState(false);
	const [editingBerita, setEditingBerita] = useState<BeritaData | null>(null);
	const [activeTab, setActiveTab] = useState('all');
	const beritaContainerRef = useRef<HTMLDivElement>(null);
	const [sharingItem, setSharingItem] = useState<BeritaData | null>(null);
	const [beritaPendingDelete, setBeritaPendingDelete] = useState<{
		id: string | number;
		title: string;
	} | null>(null);
	const { toast } = useToast();
	const queryClient = useQueryClient();
	const { user, hasSpecificPermission } = useAuth();

	// Auto-refresh permissions every 5 seconds to catch role changes
	usePermissionRefresh();

	const {
		hasPermission: hasBeritaAccess,
		hasRolePermission,
		hasSharedAccess,
		isLoading: isPermissionLoading,
	} =
		usePermissionGuardWithSharing(
			[
				'berita.view',
				'berita.view_others',
				'berita.edit',
				'berita.edit_others',
				'berita.create',
			],
			'berita',
			{ allowRequestOnly: true },
		);

	const requestOnly = !hasRolePermission && !hasSharedAccess;
	const showRequestSharingSearch =
		hasBeritaAccess &&
		!hasSpecificPermission('berita.view_others') &&
		!hasSpecificPermission('berita.edit_others');

	const openSharingRequest = (item: BeritaRequestable) => {
		setSharingItem({
			// SharingPanel hanya butuh entityId + entityTitle,
			// sisanya kita isi minimal untuk memuaskan tipe.
			_id: item._id,
			title: item.title,
			excerpt: '',
			content: '',
			image: '',
			published: item.published ?? false,
			author: '',
			authorId: String(user?._id || ''),
			createdAt: new Date().toISOString(),
			updatedAt: new Date().toISOString(),
		} as any);
	};

	const canEditBerita = (item: BeritaData) => {
		const isOwner = user?._id === item.authorId;
		const hasSharedEdit = item._sharingPermission === 'edit';
		return (
			(hasSpecificPermission('berita.edit') && isOwner) ||
			hasSpecificPermission('berita.edit_others') ||
			hasSharedEdit
		);
	};

	const canDeleteBerita = (item: BeritaData) => {
		const isOwner = user?._id === item.authorId;
		const hasSharedEdit = item._sharingPermission === 'edit';
		return (
			(hasSpecificPermission('berita.delete') && isOwner) ||
			hasSpecificPermission('berita.delete_others') ||
			hasSharedEdit
		);
	};

	const { data: beritaData = [], isLoading } = useQuery({
		queryKey: ['/api/berita/manage'],
		refetchOnWindowFocus: false,
		refetchOnMount: false,
		staleTime: 60000,
		enabled: !requestOnly,
	});

	const beritaList = beritaData as BeritaData[];

	const filteredBerita = beritaList
		.filter(
			(item: BeritaData) =>
				looseMatches(searchQuery, item.title, item.excerpt)
		)
		.filter((item: BeritaData) => {
			if (activeTab === 'all') return true;
			if (activeTab === 'published') return item.published;
			if (activeTab === 'drafts') return !item.published;
			return true;
		});

	const {
		data: requestableBerita = [],
		isLoading: isRequestableLoading,
	} = useQuery({
		queryKey: ['/api/sharing/requestable', 'berita', requestTitleQuery],
		enabled:
			showRequestSharingSearch && requestTitleQuery.trim().length >= 2,
		staleTime: 5000,
		queryFn: async () => {
			const res = await fetch(
				`/api/sharing/requestable?entityType=berita&q=${encodeURIComponent(requestTitleQuery)}`,
				{ credentials: 'include' },
			);
			if (!res.ok) return [];
			return (await res.json()) as BeritaRequestable[];
		},
	});

	// Pagination for berita
	const {
		currentPage,
		totalPages,
		paginatedData: paginatedBerita,
		setCurrentPage,
	} = usePagination({
		data: filteredBerita,
		itemsPerPageDesktop: 9,
		itemsPerPageMobile: 6,
	});

	// Delete berita mutation
	const deleteBeritaMutation = useMutation({
		mutationFn: async (beritaId: string | number) => {
			await apiRequest('DELETE', `/api/berita/${beritaId}`, {});
		},
		onSuccess: async (_, beritaId) => {
			const deletedItem = beritaList.find(
				(b) => (b as any)._id === beritaId
			);

			queryClient.invalidateQueries({ queryKey: ['/api/berita/manage'] });
			queryClient.invalidateQueries({ queryKey: ['/api/dashboard/stats'] });

			if (deletedItem) {
				try {
					await logActivity(
						ActivityTemplates.beritaDeleted(
							deletedItem.title,
							String(beritaId)
						)
					);
				} catch (error) {
					console.warn('Failed to log delete activity:', error);
				}
			}

			toast({
				title: 'Success',
				description: 'Berita berhasil dihapus',
			});
		},
		onError: (error) => {
			toast({
				title: 'Error',
				description: 'Gagal menghapus berita',
				variant: 'destructive',
			});
			console.error('Delete error:', error);
		},
	});

	// Auto-scroll to berita container when page changes
	useEffect(() => {
		if (beritaContainerRef.current) {
			beritaContainerRef.current.scrollIntoView({
				behavior: 'smooth',
				block: 'start',
			});
		}
	}, [currentPage]);

	const handleNewBerita = () => {
		setEditingBerita(null);
		setIsEditorOpen(true);
	};

	const handleEditBerita = (item: BeritaData) => {
		setEditingBerita(item);
		setIsEditorOpen(true);
	};

	const requestDeleteBerita = (beritaId: string | number, title: string) => {
		setBeritaPendingDelete({ id: beritaId, title });
	};

	const closeEditor = () => {
		setIsEditorOpen(false);
		setEditingBerita(null);
	};

	const handleBeritaSaved = () => {
		queryClient.invalidateQueries({ queryKey: ['/api/berita/manage'] });
		closeEditor();
		toast({
			title: 'Success',
			description: `Berita berhasil ${
				editingBerita ? 'diperbarui' : 'dibuat'
			}`,
		});
	};

	const beritaPageDataForEnco = useMemo(
		() =>
			buildBeritaEncoPageData({
				permissionsLoading: isPermissionLoading,
				requestOnly,
				isEditorOpen,
				editingBerita,
				activeTab,
			}),
		[
			isPermissionLoading,
			requestOnly,
			isEditorOpen,
			editingBerita,
			activeTab,
		],
	);

	// Show loading jika permission masih loading
	if (isPermissionLoading) {
		return (
		<DashboardLayout
			title="Berita"
			pageContextExtra={{ pageData: beritaPageDataForEnco }}>
			<div className="flex items-center justify-center h-64">
					<div className="flex items-center space-x-2">
						<Loader2 className="h-6 w-6 animate-spin" />
						<span>Memuat izin...</span>
					</div>
				</div>
			</DashboardLayout>
		);
	}

	// Redirect sudah dihandle di usePermissionGuardAny
	// Tapi tetap return early untuk safety
	if (!hasBeritaAccess) {
		return null;
	}

	return (
		<DashboardLayout
			title="Berita"
			pageContextExtra={{ pageData: beritaPageDataForEnco }}>
			<div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-6 gap-4">
				<h1 className="text-2xl font-bold">
					{requestOnly ? 'Ajukan Akses Berita' : 'Kelola Berita'}
				</h1>
				{!requestOnly && hasSpecificPermission('berita.create') && (
					<Button onClick={handleNewBerita}>
						<Plus className="h-4 w-4 mr-2" />
						Berita Baru
					</Button>
				)}
			</div>

			<DashboardHintCard
				title="Cara memakai halaman Berita"
				variant="blue"
				storageKey="dashboard-berita"
				description="Judul, excerpt, dan konten wajib diisi. Di isi artikel Anda bisa menyematkan media lewat URL: YouTube, Google Drive (satu file foto/video atau folder), dan sumber lain jika admin menambahkan domain di Pengaturan → domain embed. Thumbnail dan tag opsional. Publish hanya jika akun punya izin publish.">
				<ul className="list-disc list-inside space-y-1.5 text-sm">
					<li>
						<strong>Embed di konten</strong>: di editor, tempel saja URL lengkap (baris sendiri atau tautan) ke file atau folder Google Drive, atau YouTube — halaman detail akan menampilkannya. Domain di luar daftar default membutuhkan allowlist di Settings.
					</li>
					<li>
						<strong>Langkah create</strong>: klik <strong>Berita Baru</strong> → isi <strong>Judul</strong>, <strong>Short Excerpt</strong> (1–2 kalimat untuk kartu daftar), <strong>konten</strong> di editor → unggah thumbnail jika perlu → pilih tag → simpan. Aktifkan publish di editor hanya jika siap tampil di publik.
					</li>
					<li>
						<strong>Contoh valid</strong>: Judul <code className="text-xs bg-muted px-1 rounded">Seminar Nasional TI 2026</code>; excerpt <code className="text-xs bg-muted px-1 rounded">Pendaftaran dibuka hingga 15 April. Lokasi Auditorium.</code>; konten berisi HTML paragraf dari editor; thumbnail JPG/PNG/WebP di bawah 100 MB.
					</li>
					<li>
						<strong>Contoh tidak valid / ditolak</strong>: judul/excerpt/konten kosong (wajib diisi); publish tanpa izin <code className="text-xs bg-muted px-1 rounded">berita.publish</code> (403); mengedit berita orang lain tanpa <code className="text-xs bg-muted px-1 rounded">berita.edit_others</code> atau sharing yang disetujui.
					</li>
					<li>
						<strong>Jika gagal</strong>: baca pesan toast/error; periksa apakah Anda pemilik berita; coba simpan sebagai dulu tanpa publish; pastikan gambar format JPG/PNG/GIF/WebP.
					</li>
					<li>
						<strong>Sharing</strong>: mode ajuan—cari judul di kolom khusus, kirim permintaan; setelah disetujui, izin mengikuti yang diberikan admin.
					</li>
					<li>
						<strong>Izin utama</strong>: <code className="text-xs bg-muted px-1 rounded">berita.create</code>, <code className="text-xs bg-muted px-1 rounded">berita.edit</code>/<code className="text-xs bg-muted px-1 rounded">berita.delete</code>, <code className="text-xs bg-muted px-1 rounded">berita.edit_others</code>/<code className="text-xs bg-muted px-1 rounded">berita.view_others</code>, <code className="text-xs bg-muted px-1 rounded">berita.publish</code>.
					</li>
				</ul>
			</DashboardHintCard>

			{showRequestSharingSearch && (
				<div className="mb-6 flex flex-col gap-4">
					<div className="relative">
						<Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
						<Input
							placeholder="Cari judul berita untuk request sharing..."
							className="pl-10"
							value={requestTitleQuery}
							onChange={(e) => setRequestTitleQuery(e.target.value)}
						/>
					</div>

					{isRequestableLoading ? (
						<div className="flex justify-center items-center h-48">
							<Loader2 className="h-8 w-8 animate-spin text-primary" />
						</div>
					) : requestTitleQuery.trim().length < 2 ? (
						<Card>
							<CardContent className="p-6 text-center text-muted-foreground">
								Masukkan minimal 2 huruf untuk mencari.
							</CardContent>
						</Card>
					) : requestableBerita.length === 0 ? (
						<Card>
							<CardContent className="p-6 text-center text-muted-foreground">
								Tidak ada hasil untuk judul tersebut.
							</CardContent>
						</Card>
					) : (
						<div className="grid gap-4">
							{requestableBerita.map((item: BeritaRequestable, index) => (
								<Card
									key={item._id}
									className="overflow-hidden hover:shadow-lg transition-all duration-300 hover:scale-[1.01] animate-fade-in-up"
									style={{ animationDelay: `${index * 40}ms` }}>
									<CardContent className="p-4">
										<div className="flex items-start justify-between gap-4">
											<div className="min-w-0">
												<h3 className="text-base sm:text-lg font-bold truncate">
													{item.title}
												</h3>
												{item.published ? (
													<span className="mt-1 inline-block bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300 text-xs px-2 py-1 rounded">
														Published
													</span>
												) : (
													<span className="mt-1 inline-block bg-muted text-muted-foreground text-xs px-2 py-1 rounded">
														Draft
													</span>
												)}
											</div>
											<Button
												size="sm"
												variant="outline"
												onClick={() => openSharingRequest(item)}
												className="shrink-0">
												<Share2 className="h-4 w-4 mr-1" />
												Ajukan Akses
											</Button>
										</div>
									</CardContent>
								</Card>
							))}
						</div>
					)}
				</div>
			)}

			{!requestOnly && (
				<>
					<div className="mb-6 flex flex-col sm:flex-row gap-4">
						<div className="relative flex-1">
							<Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
							<Input
								placeholder="Cari berita..."
								className="pl-10"
								value={searchQuery}
								onChange={(e) => setSearchQuery(e.target.value)}
							/>
						</div>
						<Tabs
							value={activeTab}
							onValueChange={setActiveTab}
							className="w-full sm:w-auto">
							<TabsList>
								<TabsTrigger value="all">All</TabsTrigger>
								<TabsTrigger value="published">Published</TabsTrigger>
								<TabsTrigger value="drafts">Drafts</TabsTrigger>
							</TabsList>
						</Tabs>
					</div>

					{isLoading ? (
						<div className="flex justify-center items-center h-64">
							<Loader2 className="h-8 w-8 animate-spin text-primary" />
						</div>
					) : filteredBerita.length === 0 ? (
						<Card>
							<CardContent className="p-8 text-center">
								<p className="text-muted-foreground mb-4">Belum ada berita.</p>
								<Button onClick={handleNewBerita}>Buat Berita</Button>
							</CardContent>
						</Card>
					) : (
						<div
							ref={beritaContainerRef}
							key={`page-${currentPage}`}
							className={isNew ? 'grid gap-3' : 'grid gap-6 animate-page-transition'}>
							{paginatedBerita.map((item: BeritaData, index: number) => (
								<Card
									key={item._id}
									className={isNew ? 'overflow-hidden' : 'overflow-hidden hover:shadow-lg transition-all duration-300 hover:scale-[1.02] animate-fade-in-up'}
									style={isNew ? undefined : { animationDelay: `${index * 50}ms` }}>
									<div className="flex flex-col md:flex-row">
										<div className={isNew ? 'h-44 w-full overflow-hidden md:m-4 md:mr-0 md:h-28 md:w-44 md:shrink-0 md:rounded-[10px]' : 'w-full md:w-64 h-48 md:h-auto'}>
											{item.image ? (
												<img
													src={item.image}
													alt={item.title}
													className="w-full h-full object-cover"
												/>
											) : (
												<div className="grid h-full w-full place-items-center bg-muted px-4 text-center text-sm text-muted-foreground">
													{item._sharingStatus === 'pending' ? 'Isi terbuka setelah aksesnya disetujui' : 'Belum ada gambar'}
												</div>
											)}
										</div>
										<CardContent className={isNew ? 'min-w-0 flex-1 p-4' : 'flex-1 p-6'}>
											<div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
												<div className="flex-1">
													<div className="flex items-center mb-2">
														<h2 className={isNew ? 'mr-3 text-[17px] font-bold leading-snug' : 'text-xl font-bold mr-3'}>
															{item.title}
														</h2>
														{item.published ? (
															<span className="bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300 text-xs px-2 py-1 rounded">
																Published
															</span>
														) : (
															<span className="bg-muted text-muted-foreground text-xs px-2 py-1 rounded">
																Draft
															</span>
														)}
													</div>
													<p className={isNew ? 'mb-2 line-clamp-2 text-[15px] text-muted-foreground' : 'text-muted-foreground mb-4 line-clamp-2'}>
														{item.excerpt}
													</p>
													<div className="flex items-center text-xs text-muted-foreground">
														<span className="mr-4">
															By {item.authorsDisplay || item.author}
														</span>
														{item.date ? (
															<span>
																{item.date}
																{item.time ? ` at ${item.time}` : ''}
															</span>
														) : null}
													</div>
												</div>
												<div className="flex space-x-2">
													<Button
														size="sm"
														variant="outline"
														onClick={() => setSharingItem(item)}>
														<Share2 className="h-4 w-4 mr-1" />
														Kelola Akses
													</Button>
													{canEditBerita(item) && (
														<Button
															size="sm"
															variant="outline"
															onClick={() => handleEditBerita(item)}>
															<Edit className="h-4 w-4 mr-1" />
															Edit
														</Button>
													)}
													{canDeleteBerita(item) && (
														<Button aria-label="Hapus"
															size="sm"
															variant="outline"
															className="text-red-600 border-red-200 hover:bg-red-50"
															onClick={() =>
																requestDeleteBerita(item._id, item.title)
															}>
															<Trash2 className="h-4 w-4" />
														</Button>
													)}
												</div>
											</div>
											{hasSpecificPermission('comments.manage') && (
												<CommentPanel targetType="berita" targetId={item._id} />
											)}
										</CardContent>
									</div>
								</Card>
							))}
						</div>
					)}

					{/* Pagination */}
					<Pagination
						currentPage={currentPage}
						totalPages={totalPages}
						onPageChange={setCurrentPage}
						className="mt-8"
					/>

					<Dialog
						open={isEditorOpen}
						onOpenChange={() => {}} // ❌ Disable backdrop close dan escape key
					>
						<DialogContent
							className="max-w-5xl max-h-[90vh] overflow-y-auto"
							hideCloseButton={true} // ❌ Hide close button (X)
							onPointerDownOutside={(e) => e.preventDefault()} // ❌ Disable backdrop clicks
							onEscapeKeyDown={(e) => e.preventDefault()} // ❌ Disable Escape key
							onInteractOutside={(e) => e.preventDefault()}>
							<DialogHeader>
								<DialogTitle>
									{editingBerita ? 'Edit Berita' : 'Buat Berita Baru'}
								</DialogTitle>
								{/* Peringatan bahwa editor hanya bisa ditutup dengan tombol */}
								<div className="flex items-center gap-2 mt-2 p-2 bg-blue-50 dark:bg-blue-950/30 rounded text-sm text-blue-700 dark:text-blue-300">
									<span>🔒</span>
									<span>
										Editor hanya bisa ditutup menggunakan tombol <strong>Batal</strong> atau{' '}
										<strong>Simpan Berita</strong> di bawah
									</span>
								</div>
							</DialogHeader>
							<BeritaEditor
								berita={editingBerita}
								onSave={handleBeritaSaved}
								onCancel={closeEditor}
							/>
						</DialogContent>
					</Dialog>
				</>
			)}

			{sharingItem && (
				<SharingPanel
					entityType="berita"
					entityId={sharingItem._id}
					entityTitle={sharingItem.title}
					open={!!sharingItem}
					onOpenChange={(open) => {
						if (!open) setSharingItem(null);
					}}
				/>
			)}

			<ConfirmDeleteAlertDialog
				open={!!beritaPendingDelete}
				onOpenChange={(open) => {
					if (!open) setBeritaPendingDelete(null);
				}}
				title="Hapus berita?"
				description={
					beritaPendingDelete ? (
						<>
							Anda yakin ingin menghapus{' '}
							<strong className="text-foreground">{beritaPendingDelete.title}</strong>?
							Tindakan ini tidak dapat dibatalkan.
						</>
					) : null
				}
				isPending={deleteBeritaMutation.isPending}
				onConfirm={async () => {
					if (!beritaPendingDelete) return;
					await deleteBeritaMutation.mutateAsync(beritaPendingDelete.id);
				}}
			/>
		</DashboardLayout>
	);
}
