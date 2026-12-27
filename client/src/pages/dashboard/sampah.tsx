import { ConfirmDeleteAlertDialog } from '@/components/dashboard/confirm-delete-alert-dialog';
import DashboardLayout from '@/components/dashboard/dashboard-layout';
import { MediaTrashCard } from '@/components/dashboard/media-trash-card';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/lib/auth';
import { apiErrorText, apiRequest, queryClient } from '@/lib/queryClient';
import { useApiUrl, useTenant } from '@/lib/tenant-context';
import { cn } from '@/lib/utils';
import { buildSimpleEncoPageData } from '@shared/dashboard-enco-context';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { BookUser, Calendar, CalendarRange, Code2, FileText, Image, Loader2, Paperclip, RotateCcw, Trash2, UserRound, type LucideIcon } from 'lucide-react';
import { useState } from 'react';

const KIND: Record<string, { label: string; icon: LucideIcon }> = {
	berita: { label: 'Berita', icon: FileText },
	galeri: { label: 'Galeri', icon: Image },
	event: { label: 'Event', icon: Calendar },
	tahun: { label: 'Tahun event', icon: CalendarRange },
	karya: { label: 'Karya', icon: Code2 },
	pengurus: { label: 'Pengurus', icon: UserRound },
	periode: { label: 'Periode pengurus', icon: BookUser },
};

interface Row {
	id: string;
	type: 'item' | 'media';
	kind: string;
	title: string;
	at: string;
	by: string;
	place: string;
	name: string;
	files: number;
	picture: boolean;
	until: string;
}
interface Listing {
	data: Row[];
	meta: { page: number; limit: number; total: number; counts: Record<string, number>; days: number; enabled: boolean; canPurge: boolean };
}

const when = (iso: string) => new Date(iso).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const left = (iso: string) => Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000));

function Picture({ row, url }: { row: Row; url: string }) {
	const [failed, setFailed] = useState(false);
	const Icon = row.type === 'media' && !row.picture ? Paperclip : (KIND[row.kind]?.icon ?? FileText);
	return (
		<span className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-lg bg-muted text-muted-foreground sm:h-20 sm:w-20">
			{row.picture && !failed ? <img src={`${url}/${row.id}/picture`} alt="" width={80} height={80} loading="lazy" decoding="async" onError={() => setFailed(true)} className="h-full w-full object-cover" /> : <Icon aria-hidden className="h-6 w-6" />}
		</span>
	);
}

/** Yang dihapus atau dicopot, sesuai izin yang membuka. Dikembalikan = muncul lagi di tempat semula. */
export default function DashboardSampah() {
	const { toast } = useToast();
	const { user } = useAuth();
	const { isTenant } = useTenant();
	const url = useApiUrl('/recycle');
	const [kind, setKind] = useState('');
	const [page, setPage] = useState(1);
	const [purging, setPurging] = useState<Row | null>(null);
	const key = [url, kind, page];
	const { data, isLoading, isError, refetch } = useQuery<Listing>({
		queryKey: key,
		queryFn: async () => {
			const r = await fetch(`${url}?page=${page}${kind ? `&kind=${kind}` : ''}`, { credentials: 'include' });
			if (!r.ok) throw new Error(String(r.status));
			return r.json();
		},
		placeholderData: keepPreviousData,
		staleTime: 0,
	});
	const act = useMutation({
		mutationFn: async ({ row, purge }: { row: Row; purge?: boolean }) => (await apiRequest(purge ? 'DELETE' : 'POST', `${url}/${row.id}${purge ? '' : '/restore'}`)).json() as Promise<{ message: string }>,
		onSuccess: (res) => {
			toast({ title: res.message });
			// Halaman lain mungkin masih memegang daftar tanpa isi yang baru dikembalikan
			void queryClient.invalidateQueries();
		},
		onError: (e) => {
			toast({ title: 'Belum bisa', description: apiErrorText(e, 'Coba lagi.'), variant: 'destructive' });
			void refetch();
		},
	});

	const rows = data?.data ?? [];
	const meta = data?.meta;
	const kinds = Object.keys(KIND).filter((k) => meta?.counts[k]);
	const all = kinds.reduce((n, k) => n + (meta?.counts[k] ?? 0), 0);
	const pages = meta ? Math.ceil(meta.total / meta.limit) : 1;
	const pick = (k: string) => {
		setKind(k);
		setPage(1);
	};
	return (
		<DashboardLayout title="Sampah" heading pageContextExtra={{ pageData: buildSimpleEncoPageData('sampah', 'sampah.main', `Sampah: ${all} catatan`) as unknown as Record<string, unknown> }}>
			<div className="space-y-6">
				<p className="max-w-2xl text-muted-foreground">
					Yang dihapus disimpan {meta?.days ?? 30} hari. Kembalikan, dan isinya muncul lagi di tempat semula beserta gambarnya.
					{meta && !meta.enabled ? ' Pembersihan otomatis sedang mati, jadi tidak ada yang dihapus permanen.' : ''}
				</p>
				{kinds.length > 1 ? (
					<div role="group" aria-label="Saring jenis" className="flex flex-wrap gap-2">
						{[['', 'Semua', all] as const, ...kinds.map((k) => [k, KIND[k].label, meta?.counts[k] ?? 0] as const)].map(([k, label, n]) => (
							<button key={k} type="button" aria-pressed={kind === k} onClick={() => pick(k)} className={cn('min-h-11 rounded-lg border px-4 text-sm font-medium transition-colors', kind === k ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card hover:bg-muted')}>
								{label} <span className="tabular-nums opacity-75">{n}</span>
							</button>
						))}
					</div>
				) : null}
				{isLoading ? (
					<div role="status" aria-label="Memuat Sampah" className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="h-24 animate-pulse rounded-xl bg-muted" />)}</div>
				) : isError ? (
					<div className="flex flex-wrap items-center gap-3 rounded-xl border p-5">Gagal memuat Sampah. <Button variant="outline" size="sm" onClick={() => refetch()}>Coba lagi</Button></div>
				) : !rows.length ? (
					<div className="rounded-xl border border-dashed px-6 py-14 text-center">
						<Trash2 aria-hidden className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
						<p className="font-semibold">Sampah kosong</p>
						<p className="mt-1 text-sm text-muted-foreground">Berita, galeri, event, atau gambar yang dihapus akan muncul di sini.</p>
					</div>
				) : (
					<ul className="divide-y overflow-hidden rounded-xl border bg-card">
						{rows.map((row) => (
							<li key={row.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4 sm:flex-nowrap">
								<Picture row={row} url={url} />
								<div className="min-w-0 flex-1 basis-40">
									<p className="line-clamp-2 font-semibold">{row.type === 'media' ? row.name || (row.picture ? 'Gambar' : 'Lampiran') : row.title}</p>
									<p className="text-sm text-muted-foreground">
										{row.type === 'media' ? <>Dicopot dari {KIND[row.kind]?.label.toLowerCase()} “{row.title}”. {row.place}.</> : <>{KIND[row.kind]?.label}{row.files ? `, ${row.files} berkas` : ''}</>}
									</p>
									<p className="text-sm text-muted-foreground">{when(row.at)} oleh {row.by || 'tidak diketahui'}{meta?.enabled ? <>, sisa {left(row.until)} hari</> : null}</p>
								</div>
								<div className="flex w-full gap-2 sm:w-auto">
									<Button type="button" className="h-11 flex-1 sm:flex-none" disabled={act.isPending} onClick={() => act.mutate({ row })}>
										{act.isPending && act.variables?.row.id === row.id && !act.variables.purge ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RotateCcw className="mr-2 h-4 w-4" />}Kembalikan
									</Button>
									{meta?.canPurge ? <Button type="button" variant="outline" size="icon" className="h-11 w-11" aria-label={`Hapus permanen ${row.title}`} title="Hapus permanen" disabled={act.isPending} onClick={() => setPurging(row)}><Trash2 className="h-4 w-4" /></Button> : null}
								</div>
							</li>
						))}
					</ul>
				)}
				{pages > 1 ? (
					<div className="flex items-center justify-center gap-4">
						<Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Lebih baru</Button>
						<span className="text-sm tabular-nums">{page} dari {pages}</span>
						<Button variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>Lebih lama</Button>
					</div>
				) : null}
				{user?.role === 'owner' && !isTenant ? <MediaTrashCard /> : null}
			</div>
			<ConfirmDeleteAlertDialog
				open={!!purging}
				onOpenChange={(open) => !open && setPurging(null)}
				title="Hapus permanen?"
				description={purging ? <><strong className="text-foreground">{purging.type === 'media' ? purging.name || `Gambar dari ${purging.title}` : purging.title}</strong> beserta berkasnya hilang dari server dan tidak bisa dikembalikan.</> : null}
				confirmLabel="Hapus permanen"
				isPending={act.isPending}
				onConfirm={async () => {
					if (purging) await act.mutateAsync({ row: purging, purge: true });
				}}
			/>
		</DashboardLayout>
	);
}
