import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { apiErrorText, apiRequest, queryClient } from '@/lib/queryClient';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Loader2, RotateCcw, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';

const KEY = '/api/assets/trash';

interface TrashItem {
	key: string;
	path: string;
	day: string;
	size: number;
}
interface TrashState {
	enabled: boolean;
	days: number;
	files: number;
	loose: number;
	bytes: number;
	items: TrashItem[];
	lastRun?: { at: string; scanned: number; trashed: number; restored: number; purged: number; error?: string };
}

const size = (bytes: number) => (bytes >= 1e6 ? `${(bytes / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(bytes / 1000)).toLocaleString('id-ID')} KB`);
const dayText = (iso: string) => new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });

/** Berkas yang sudah tidak dipakai: disimpan sementara, lalu dihapus permanen. Hanya owner situs utama. */
export function MediaTrashCard() {
	const { toast } = useToast();
	const { data, isLoading, isError, refetch } = useQuery<{ data: TrashState }>({ queryKey: [KEY] });
	const state = data?.data;
	const [days, setDays] = useState('30');
	const [open, setOpen] = useState(false);
	useEffect(() => {
		if (state) setDays(String(state.days));
	}, [state?.days]);

	const send = useMutation({
		mutationFn: async ({ method, path = '', body }: { method: string; path?: string; body?: unknown }) => (await apiRequest(method, `${KEY}${path}`, body ?? {})).json(),
		onSuccess: (res) => {
			queryClient.setQueryData([KEY], res);
			toast({ title: res.message });
		},
		onError: (error) => toast({ title: 'Gagal', description: apiErrorText(error, 'Coba lagi.'), variant: 'destructive' }),
	});
	const chosen = Math.round(Number(days));
	const valid = chosen >= 1 && chosen <= 365;

	return (
		<Card>
			<CardHeader>
				<CardTitle className="flex items-center gap-2"><Trash2 className="h-5 w-5" /> Penyimpanan Sampah</CardTitle>
				<CardDescription>Berlaku untuk seluruh situs dan komunitas. Setiap pagi berkas yang tidak dipakai di halaman mana pun ikut dipindah ke Sampah, lalu yang lewat masa simpan dihapus permanen dari server.</CardDescription>
			</CardHeader>
			<CardContent className="space-y-5">
				{isLoading ? (
					<div role="status" aria-label="Memuat" className="h-24 animate-pulse rounded-lg bg-muted" />
				) : isError || !state ? (
					<div className="flex flex-wrap items-center gap-3 text-sm">Gagal memuat daftar berkas. <Button variant="outline" size="sm" onClick={() => refetch()}>Coba lagi</Button></div>
				) : (
					<>
						<p className="text-sm">
							<b className="text-lg">{state.files.toLocaleString('id-ID')} berkas</b>, {size(state.bytes)}
							{state.lastRun ? <span className="block text-muted-foreground">{state.lastRun.error ? `Terakhir berhenti: ${state.lastRun.error}` : `Terakhir diperiksa ${dayText(state.lastRun.at)}: ${state.lastRun.trashed} dipindah, ${state.lastRun.restored} dikembalikan, ${state.lastRun.purged} dihapus permanen`}</span> : null}
						</p>
						<div className="flex items-center gap-3">
							<Switch id="media-trash-on" checked={state.enabled} disabled={send.isPending} onCheckedChange={(enabled) => send.mutate({ method: 'PUT', body: { enabled } })} />
							<Label htmlFor="media-trash-on">Bersihkan otomatis setiap hari</Label>
						</div>
						<form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); if (valid) send.mutate({ method: 'PUT', body: { days: chosen } }); }}>
							<div className="space-y-2">
								<Label htmlFor="media-trash-days">Disimpan berapa hari</Label>
								<Input id="media-trash-days" type="number" inputMode="numeric" min={1} max={365} value={days} onChange={(e) => setDays(e.target.value)} className="w-28" />
							</div>
							<Button type="submit" variant="outline" disabled={!valid || chosen === state.days || send.isPending}>Simpan</Button>
							<Button type="button" disabled={send.isPending} onClick={() => send.mutate({ method: 'POST', path: '/run' })}>
								{send.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}Periksa sekarang
							</Button>
						</form>
						{state.items.length ? (
							<div>
								<Button type="button" variant="ghost" size="sm" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Sembunyikan daftar' : `Lihat ${state.loose.toLocaleString('id-ID')} berkas lepas`}</Button>
								{open ? (
									<ul className="mt-2 max-h-80 divide-y overflow-y-auto rounded-lg border">
										{state.items.map((f) => (
											<li key={f.key} className="flex items-center gap-3 px-3 py-2 text-sm">
												<span className="min-w-0 flex-1"><span className="block break-all">{f.path}</span><span className="text-muted-foreground">{dayText(f.day)}, {size(f.size)}</span></span>
												<Button type="button" variant="outline" size="sm" disabled={send.isPending} onClick={() => send.mutate({ method: 'POST', path: '/restore', body: { keys: [f.key] } })}><RotateCcw className="mr-1.5 h-3.5 w-3.5" />Kembalikan</Button>
											</li>
										))}
										{state.loose > state.items.length ? <li className="px-3 py-2 text-sm text-muted-foreground">dan {state.loose - state.items.length} berkas lain</li> : null}
									</ul>
								) : null}
								<p className="mt-2 text-sm text-muted-foreground">Berkas lepas tidak terpasang di mana pun. Setelah dikembalikan, pakai lagi dalam 7 hari; bila tidak, ia masuk ke sini lagi.</p>
							</div>
						) : null}
					</>
				)}
			</CardContent>
		</Card>
	);
}
