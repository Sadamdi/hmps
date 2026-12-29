import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, MessageCircle, Send } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';
import { useApiUrl, useTenant } from '@/lib/tenant-context';
import MediaDisplay from '@/components/MediaDisplay';
import { tellChat } from '@/revamp/mascot/chat-events';
import { StoreChatProductCard, type ChatProductCardData } from '@/components/toko/store-chat-product-card';

type ChatSummary = {
	_id: string;
	customerName: string;
	products: { name: string; thumbnail: string }[];
	status: 'open' | 'closed';
	unreadForAdmin: number;
	lastMessageAt: string;
	lastMessage: { from: 'buyer' | 'admin'; text: string } | null;
};
type ChatDetail = {
	_id: string;
	customerName: string;
	status: 'open' | 'closed';
	storePath: string;
	expireAt?: string;
	products: ChatProductCardData[];
	messages: {
		from: 'buyer' | 'admin';
		kind: 'text' | 'product';
		text: string;
		senderName: string;
		product: ChatProductCardData | null;
		at: string;
	}[];
};

function fmt(at: string) {
	return new Date(at).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' });
}

/** Kotak masuk chat produk untuk admin toko (Dashboard → Toko → Chat). Polling 10 dtk. */
export function StoreChatInbox() {
	const { toast } = useToast();
	const queryClient = useQueryClient();
	const listUrl = useApiUrl('/store/admin/chats');
	const { basePath } = useTenant();
	const productHref = (d: ChatDetail, slug: string) => `${basePath || ''}${d.storePath || '/toko'}/${slug}`;
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [reply, setReply] = useState('');
	const bottomRef = useRef<HTMLDivElement | null>(null);
	const panelRef = useRef<HTMLDivElement | null>(null);

	const { data: chats = [], isLoading, isError } = useQuery<ChatSummary[]>({
		queryKey: [listUrl],
		refetchInterval: 10000,
	});
	const detailUrl = selectedId ? `${listUrl}/${selectedId}` : '';
	const { data: detail } = useQuery<ChatDetail>({
		queryKey: [detailUrl],
		enabled: !!selectedId,
		refetchInterval: 5000,
	});

	useEffect(() => {
		// Membuka detail menandai terbaca → segarkan badge di daftar
		if (detail) queryClient.invalidateQueries({ queryKey: [listUrl] });
		// Hanya kotak percakapannya yang digulir, halamannya tidak ikut melompat
		const list = bottomRef.current?.parentElement;
		if (list) list.scrollTop = list.scrollHeight;
	}, [detail?.messages.length, detail?._id]); // eslint-disable-line react-hooks/exhaustive-deps

	// Enco pindah ke percakapan yang dibuka; isinya tidak ia ketahui
	const openId = detail?._id;
	const count = detail?.messages.length ?? 0;
	const fromBuyer = detail?.messages[count - 1]?.from === 'buyer';
	const known = useRef({ id: '', count: 0 });
	useEffect(() => {
		if (!openId) return;
		// Di HP percakapannya ada di bawah daftar
		if (window.innerWidth < 768) panelRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
		tellChat({ type: 'open', where: 'inbox' });
		return () => void tellChat({ type: 'close', where: 'inbox' });
	}, [openId]);
	useEffect(() => {
		if (known.current.id === openId && count > known.current.count && fromBuyer) tellChat({ type: 'news', where: 'inbox' });
		known.current = { id: openId ?? '', count };
	}, [openId, count, fromBuyer]);

	const replyMutation = useMutation({
		mutationFn: async () => (await apiRequest('POST', `${detailUrl}/messages`, { text: reply.trim() })).json(),
		onMutate: () => tellChat({ type: 'send', where: 'inbox', text: '' }),
		onSuccess: () => {
			tellChat({ type: 'sent', where: 'inbox' });
			setReply('');
			queryClient.invalidateQueries({ queryKey: [detailUrl] });
			queryClient.invalidateQueries({ queryKey: [listUrl] });
		},
		onError: (e: Error) => {
			tellChat({ type: 'error', where: 'inbox' });
			toast({ title: 'Balasan gagal', description: e.message, variant: 'destructive' });
		},
	});
	const statusMutation = useMutation({
		mutationFn: async (status: 'open' | 'closed') => (await apiRequest('PATCH', detailUrl, { status })).json(),
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: [detailUrl] });
			queryClient.invalidateQueries({ queryKey: [listUrl] });
		},
	});

	return (
		<Card>
			<CardHeader>
				<CardTitle className="flex items-center gap-2">
					<MessageCircle className="h-5 w-5" /> Chat pembeli
				</CardTitle>
				<CardDescription>Pertanyaan dari tombol "Chat penjual" di halaman produk. Pembeli juga bisa lanjut ke WhatsApp.</CardDescription>
			</CardHeader>
			<CardContent className="grid gap-4 md:grid-cols-[280px_1fr]">
				<div className="max-h-[520px] space-y-1 overflow-y-auto">
					{isLoading ? (
						<Loader2 className="mx-auto h-5 w-5 animate-spin" />
					) : chats.length === 0 ? (
						<p className="py-8 text-center text-sm text-muted-foreground">{isError ? 'Chat gagal dimuat. Muat ulang halaman ini.' : 'Belum ada chat.'}</p>
					) : (
						chats.map((c) => (
							<button
								key={c._id}
								type="button"
								onClick={() => setSelectedId(c._id)}
								className={`w-full rounded-md border px-3 py-2 text-left text-sm transition-colors ${
									selectedId === c._id ? 'border-primary bg-primary/10' : 'border-border hover:bg-muted'
								}`}>
								<div className="flex items-center justify-between gap-2">
									<span className="truncate font-medium">{c.customerName}</span>
									{c.unreadForAdmin > 0 && <Badge className="shrink-0">{c.unreadForAdmin}</Badge>}
								</div>
								{c.products.length > 0 && (
									<div className="mt-1 flex items-center gap-1">
										{c.products.slice(0, 4).map((p, i) => (
											<div key={i} className="h-7 w-7 overflow-hidden rounded bg-muted" title={p.name}>
												{p.thumbnail && <MediaDisplay src={p.thumbnail} alt={p.name} className="h-full w-full object-cover" />}
											</div>
										))}
										<span className="truncate text-xs text-muted-foreground">
											{c.products.length === 1 ? c.products[0].name : `${c.products.length} produk ditanyakan`}
										</span>
									</div>
								)}
								{c.lastMessage && (
									<p className="truncate text-xs text-muted-foreground">
										{c.lastMessage.from === 'admin' ? 'Anda: ' : ''}
										{c.lastMessage.text}
									</p>
								)}
								<p className="text-[10px] text-muted-foreground">
									{fmt(c.lastMessageAt)} {c.status === 'closed' ? '· selesai' : ''}
								</p>
							</button>
						))
					)}
				</div>

				<div ref={panelRef} data-chat-panel={detail ? 'inbox' : undefined} className="flex min-h-[320px] scroll-mt-28 flex-col gap-3">
					{!detail ? (
						<p className="m-auto text-sm text-muted-foreground">Pilih salah satu chat.</p>
					) : (
						<>
							<div className="flex flex-wrap items-center justify-between gap-2">
								<span data-enco-seat="head" data-enco-home className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-primary/30 bg-primary/10 font-semibold text-primary">
									<span aria-hidden>{(detail.customerName || 'P')[0].toUpperCase()}</span>
								</span>
								<div className="min-w-0 flex-1">
									<p className="font-semibold">{detail.customerName || 'Pembeli'}</p>
									<p className="text-xs text-muted-foreground">
										{detail.products.length
											? `Menanyakan: ${detail.products.map((p) => p.name).join(', ')}`
											: 'Belum menanyakan produk tertentu'}
									</p>
								</div>
								<Button
									size="sm"
									variant="outline"
									disabled={statusMutation.isPending}
									onClick={() => statusMutation.mutate(detail.status === 'open' ? 'closed' : 'open')}>
									{detail.status === 'open' ? 'Tandai selesai' : 'Buka lagi'}
								</Button>
							</div>
							<div className="max-h-[380px] min-h-0 flex-1 space-y-2 overflow-y-auto rounded-md border border-border bg-muted/30 p-3">
								{detail.messages.map((m, i) =>
									m.kind === 'product' && m.product ? (
										<div key={i} className="flex justify-start">
											<StoreChatProductCard
												product={m.product}
												href={productHref(detail, m.product.slug)}
												caption={`${detail.customerName || 'Pembeli'} menanyakan produk ini`}
											/>
										</div>
									) : (
									<div key={i} className={`flex ${m.from === 'admin' ? 'justify-end' : 'justify-start'}`}>
										<div
											className={`max-w-[85%] whitespace-pre-wrap break-words rounded-lg px-3 py-2 text-sm ${
												m.from === 'admin' ? 'bg-primary text-primary-foreground' : 'bg-card border border-border'
											}`}>
											<p className="mb-0.5 text-xs font-semibold">
												{m.from === 'admin' ? m.senderName || 'Admin' : detail.customerName || 'Pembeli'}
											</p>
											{m.text}
											<p className="mt-1 text-right text-[10px] opacity-70">{fmt(m.at)}</p>
										</div>
									</div>
									),
								)}
								<div ref={bottomRef} />
							</div>
							<div className="flex gap-2">
								<Textarea
									aria-label="Balasan"
									data-chat-input
									rows={2}
									maxLength={1000}
									placeholder="Tulis balasan…"
									value={reply}
									onChange={(e) => {
										setReply(e.target.value);
										tellChat({ type: 'type', where: 'inbox', text: '' });
									}}
									onKeyDown={(e) => {
										if (e.key === 'Enter' && !e.shiftKey && reply.trim()) {
											e.preventDefault();
											replyMutation.mutate();
										}
									}}
								/>
								<Button
									type="button"
									size="icon"
									className="h-auto"
									aria-label="Kirim balasan"
									data-chat-send
									disabled={!reply.trim() || replyMutation.isPending}
									onClick={() => replyMutation.mutate()}>
									{replyMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
								</Button>
							</div>
						</>
					)}
				</div>
			</CardContent>
		</Card>
	);
}
