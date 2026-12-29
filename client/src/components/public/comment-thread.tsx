import { ConfirmDeleteAlertDialog } from '@/components/dashboard/confirm-delete-alert-dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import {
	getGuestIdentity,
	getOrCreateGuestSecret,
	saveGuestIdentity,
} from '@/lib/guest-identity';
import { useAuth } from '@/lib/auth';
import { apiRequest } from '@/lib/queryClient';
import { cn } from '@/lib/utils';
import { tellChat } from '@/revamp/mascot/chat-events';
import type { CommentItem, CommentTargetType } from '@shared/schema';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
	CornerDownRight,
	Edit2,
	Loader2,
	MessageSquare,
	Send,
	Trash2,
	UserRound,
	X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

const MAX_LENGTH = 2000;
/** Balasan bertingkat menjorok paling banyak sekian kali, supaya tetap terbaca di HP. */
const MAX_INDENT = 2;

interface CommentThreadProps {
	targetType: CommentTargetType;
	targetId: string;
	mode?: 'public' | 'moderation';
	compact?: boolean;
}

function timeAgo(date: Date | string): string {
	const d = new Date(date);
	const now = new Date();
	const diff = Math.floor((now.getTime() - d.getTime()) / 1000);
	if (diff < 60) return 'baru saja';
	if (diff < 3600) return `${Math.floor(diff / 60)} menit lalu`;
	if (diff < 86400) return `${Math.floor(diff / 3600)} jam lalu`;
	if (diff < 2592000) return `${Math.floor(diff / 86400)} hari lalu`;
	return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

function buildTree(comments: CommentItem[]): CommentItem[] {
	const map = new Map<string, CommentItem>();
	const roots: CommentItem[] = [];
	for (const c of comments) {
		map.set(c._id, { ...c, replies: [] });
	}
	for (const c of comments) {
		const node = map.get(c._id)!;
		if (c.parentId && map.has(c.parentId)) {
			map.get(c.parentId)!.replies!.push(node);
		} else {
			roots.push(node);
		}
	}
	return roots;
}

/** Huruf depan nama; komentar anonim memakai gambar orang. */
function Avatar({ name, anonymous, className, ...rest }: { name: string; anonymous?: boolean; className?: string } & React.HTMLAttributes<HTMLSpanElement>) {
	const initials = name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
	return (
		<span aria-hidden className={cn('flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-primary/30 bg-primary/10 text-xs font-semibold text-primary', className)} {...rest}>
			{anonymous || !initials ? <UserRound className="h-4 w-4" /> : <span>{initials}</span>}
		</span>
	);
}

export default function CommentThread({
	targetType,
	targetId,
	mode = 'public',
	compact = false,
}: CommentThreadProps) {
	const queryKey = mode === 'moderation'
		? ['/api/comments/manage', targetType, targetId]
		: ['/api/comments', targetType, targetId];

	const { data: comments = [], isLoading, isError, refetch } = useQuery<CommentItem[]>({
		queryKey,
		queryFn: async () => {
			const guest = getGuestIdentity();
			const headers: Record<string, string> = {};
			if (guest?.secret) headers['x-guest-key'] = guest.secret;

			const url = mode === 'moderation'
				? `/api/comments/manage?targetType=${targetType}&targetId=${targetId}`
				: `/api/comments?targetType=${targetType}&targetId=${targetId}`;

			const res = await fetch(url, { credentials: 'include', headers });
			if (!res.ok) throw new Error('Failed to fetch comments');
			return res.json();
		},
		staleTime: 30_000,
	});

	const tree = useMemo(() => buildTree(comments), [comments]);
	const [freshId, setFreshId] = useState('');
	const totalCount = comments.length;

	return (
		<div className={compact ? 'space-y-3' : 'space-y-4 mt-8'} data-private>
			{!compact && (
				<h2 className="text-lg font-semibold flex items-center gap-2" data-enco-thing="comment">
					<MessageSquare className="h-5 w-5" />
					Komentar {totalCount > 0 && `(${totalCount})`}
				</h2>
			)}

			{mode === 'public' && (
				<CommentForm
					targetType={targetType}
					targetId={targetId}
					queryKey={queryKey}
					onSent={setFreshId}
				/>
			)}

			{isLoading ? (
				<div className="flex items-center justify-center py-8 text-muted-foreground">
					<Loader2 className="h-5 w-5 animate-spin mr-2" />
					Memuat komentar...
				</div>
			) : isError ? (
				<p className="text-center py-6 text-muted-foreground text-sm" role="alert">
					Komentar belum bisa dimuat.{' '}
					<button type="button" className="underline underline-offset-4 hover:text-foreground" onClick={() => void refetch()}>
						Coba lagi
					</button>
				</p>
			) : tree.length === 0 ? (
				<p className="rounded-lg border border-dashed border-border py-6 text-center text-sm text-muted-foreground">
					Belum ada komentar. Jadilah yang pertama!
				</p>
			) : (
				<div className="space-y-3">
					{tree.map((c) => (
						<CommentNode
							key={c._id}
							comment={c}
							targetType={targetType}
							targetId={targetId}
							queryKey={queryKey}
							mode={mode}
							depth={0}
							freshId={freshId}
							onSent={setFreshId}
						/>
					))}
				</div>
			)}
		</div>
	);
}

/* ─── Comment form ─── */

function CommentForm({
	targetType,
	targetId,
	parentId,
	queryKey,
	onCancel,
	onSent,
	autoFocus,
}: {
	targetType: CommentTargetType;
	targetId: string;
	parentId?: string;
	queryKey: (string | undefined)[];
	onCancel?: () => void;
	/** Id komentar yang baru terkirim, untuk disorot di daftarnya */
	onSent?: (id: string) => void;
	autoFocus?: boolean;
}) {
	const { user } = useAuth();
	const { toast } = useToast();
	const queryClient = useQueryClient();

	const guest = getGuestIdentity();
	const [body, setBody] = useState('');
	const [displayName, setDisplayName] = useState(guest?.displayName || '');
	const [isAnonymous, setIsAnonymous] = useState(false);

	// Enco menemani menulis: ia hanya diberi tahu kejadiannya, tidak pernah isinya
	const box = useRef<HTMLDivElement>(null);
	const leave = useRef(0);
	const sent = useRef(false);
	useEffect(() => () => window.clearTimeout(leave.current), []);
	const goodbye = (after: number) => {
		window.clearTimeout(leave.current);
		leave.current = window.setTimeout(() => tellChat({ type: 'close', where: 'comment' }), after);
	};
	const welcome = () => {
		window.clearTimeout(leave.current);
		tellChat({ type: 'open', where: 'comment', el: box.current });
	};

	const createMutation = useMutation({
		mutationFn: async () => {
			const payload: any = {
				targetType,
				targetId,
				body,
				isAnonymous,
				parentId: parentId || null,
			};
			if (user) {
				// logged-in
			} else {
				const secret = getOrCreateGuestSecret();
				payload.guestSecret = secret;
				if (!isAnonymous) {
					payload.displayName = displayName.trim();
					saveGuestIdentity(secret, displayName.trim());
				}
			}
			const res = await apiRequest('POST', '/api/comments', payload);
			return res.json();
		},
		onMutate: () => tellChat({ type: 'send', where: 'comment', text: '' }),
		onSuccess: (created: CommentItem) => {
			sent.current = true;
			setBody('');
			onSent?.(created._id);
			tellChat({ type: 'sent', where: 'comment' });
			goodbye(9000);
			toast({ title: parentId ? 'Balasan terkirim' : 'Komentar terkirim' });
			queryClient.invalidateQueries({ queryKey });
			onCancel?.();
		},
		onError: (err: any) => {
			tellChat({ type: 'error', where: 'comment' });
			toast({
				title: 'Gagal mengirim komentar',
				description: err.message || 'Terjadi kesalahan',
				variant: 'destructive',
			});
		},
	});

	const canSubmit = body.trim().length > 0 && (user || isAnonymous || displayName.trim().length > 0);
	const submit = () => canSubmit && !createMutation.isPending && createMutation.mutate();

	return (
		<div ref={box} data-chat-panel="comment" className="flex gap-3" onFocus={welcome} onBlur={() => goodbye(body && !sent.current ? 25_000 : 6000)}>
			<Avatar name={user?.name ?? displayName} anonymous={isAnonymous} data-enco-seat="head" data-enco-home className={parentId ? 'max-sm:hidden' : 'mt-0.5'} />
			<div className="min-w-0 flex-1 space-y-2">
			{!user && !isAnonymous && (
				<Input
					placeholder="Nama Anda"
					aria-label="Nama Anda"
					maxLength={80}
					autoComplete="name"
					value={displayName}
					onChange={(e) => setDisplayName(e.target.value)}
					className="max-w-xs"
				/>
			)}
			<Textarea
				placeholder={parentId ? 'Tulis balasan...' : 'Tulis komentar...'}
				value={body}
				data-chat-input
				onChange={(e) => {
					sent.current = false;
					setBody(e.target.value);
					tellChat({ type: 'type', where: 'comment', text: '' });
				}}
				onKeyDown={(e) => {
					if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit();
				}}
				aria-label={parentId ? 'Balasan' : 'Komentar'}
				maxLength={MAX_LENGTH}
				rows={parentId ? 2 : 3}
				autoFocus={autoFocus}
				className="resize-none"
			/>
			<div className="flex items-center justify-between gap-2 flex-wrap">
				<label className="flex items-center gap-2 text-sm text-muted-foreground cursor-pointer select-none">
					<Checkbox
						checked={isAnonymous}
						onCheckedChange={(v) => setIsAnonymous(!!v)}
					/>
					Kirim sebagai Anonim
				</label>
				<div className="flex items-center gap-2">
					{body.length > MAX_LENGTH * 0.8 && <span className="text-xs tabular-nums text-muted-foreground">{MAX_LENGTH - body.length} huruf lagi</span>}
					{onCancel && (
						<Button variant="ghost" size="sm" onClick={onCancel}>
							<X className="h-4 w-4 mr-1" />
							Batal
						</Button>
					)}
					<Button
						size="sm"
						data-chat-send
						disabled={!canSubmit || createMutation.isPending}
						onClick={submit}
					>
						{createMutation.isPending ? (
							<Loader2 className="h-4 w-4 animate-spin mr-1" />
						) : (
							<Send className="h-4 w-4 mr-1" />
						)}
						Kirim
					</Button>
				</div>
			</div>
			</div>
		</div>
	);
}

/* ─── Single comment node ─── */

function CommentNode({
	comment,
	targetType,
	targetId,
	queryKey,
	mode,
	depth,
	freshId,
	onSent,
}: {
	comment: CommentItem;
	targetType: CommentTargetType;
	targetId: string;
	queryKey: (string | undefined)[];
	mode: 'public' | 'moderation';
	depth: number;
	freshId: string;
	onSent: (id: string) => void;
}) {
	const { user } = useAuth();
	const { toast } = useToast();
	const queryClient = useQueryClient();

	const [replying, setReplying] = useState(false);
	const [editing, setEditing] = useState(false);
	const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
	const [editBody, setEditBody] = useState(comment.body);

	const isModeratorMode = mode === 'moderation';

	// Komentar yang baru dikirim digulirkan ke layar dan disorot sebentar
	const fresh = freshId === comment._id;
	const card = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (!fresh || !card.current) return;
		const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
		card.current.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' });
		if (!still) card.current.animate([{ boxShadow: '0 0 0 2px hsl(var(--primary))' }, { boxShadow: '0 0 0 2px transparent' }], { duration: 2200, easing: 'ease-out' });
	}, [fresh]);

	const canEdit = !isModeratorMode && comment.isOwn;
	const canDelete = isModeratorMode || comment.isOwn;

	const editMutation = useMutation({
		mutationFn: async () => {
			const payload: any = { body: editBody };
			if (!user) {
				const guest = getGuestIdentity();
				if (guest?.secret) payload.guestSecret = guest.secret;
			}
			const res = await apiRequest('PATCH', `/api/comments/${comment._id}`, payload);
			return res.json();
		},
		onSuccess: () => {
			setEditing(false);
			queryClient.invalidateQueries({ queryKey });
		},
		onError: (err: any) => {
			toast({
				title: 'Gagal mengedit komentar',
				description: err.message,
				variant: 'destructive',
			});
		},
	});

	const deleteMutation = useMutation({
		mutationFn: async () => {
			const guest = getGuestIdentity();
			const headers: Record<string, string> = {};
			if (guest?.secret) headers['x-guest-key'] = guest.secret;
			const res = await fetch(`/api/comments/${comment._id}`, {
				method: 'DELETE',
				credentials: 'include',
				headers,
			});
			if (!res.ok) throw new Error((await res.json().catch(() => null))?.message || 'Terjadi kesalahan');
		},
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey });
			toast({ title: 'Komentar dihapus' });
		},
		onError: (err: any) => {
			toast({
				title: 'Gagal menghapus komentar',
				description: err.message,
				variant: 'destructive',
			});
		},
	});

	return (
		<div className={depth > 0 && depth <= MAX_INDENT ? 'ml-3 border-l-2 border-muted pl-3 sm:ml-6 sm:pl-4' : ''}>
			<div ref={card} data-comment-new={fresh ? '' : undefined} className="rounded-lg border bg-card p-3 space-y-1.5 scroll-mb-24 scroll-mt-20">
				{/* Header */}
				<div className="flex flex-wrap items-center gap-2 text-sm">
					<Avatar name={comment.displayName} anonymous={comment.isAnonymous} className="h-7 w-7 text-[10px]" />
					<span className="min-w-0 break-words font-medium">
						{comment.isAnonymous ? 'Anonim' : comment.displayName}
					</span>
					<span className="text-muted-foreground text-xs">
						{timeAgo(comment.createdAt)}
					</span>
					{comment.editedAt && (
						<span className="text-muted-foreground text-xs italic">(diedit)</span>
					)}
				</div>

				{/* Body */}
				{editing ? (
					<div className="space-y-2">
						<Textarea
							value={editBody}
							onChange={(e) => setEditBody(e.target.value)}
							rows={2}
							autoFocus
							className="resize-none"
						/>
						<div className="flex gap-2 justify-end">
							<Button
								variant="ghost"
								size="sm"
								onClick={() => {
									setEditing(false);
									setEditBody(comment.body);
								}}
							>
								Batal
							</Button>
							<Button
								size="sm"
								disabled={!editBody.trim() || editMutation.isPending}
								onClick={() => editMutation.mutate()}
							>
								{editMutation.isPending && (
									<Loader2 className="h-3 w-3 animate-spin mr-1" />
								)}
								Simpan
							</Button>
						</div>
					</div>
				) : (
					<p className="text-sm whitespace-pre-wrap break-words">{comment.body}</p>
				)}

				{/* Actions */}
				{!editing && (
					<div className="flex gap-1 pt-0.5">
						{mode === 'public' && (
							<Button
								variant="ghost"
								size="sm"
								className="h-7 text-xs text-muted-foreground hover:text-foreground"
								onClick={() => setReplying(!replying)}
							>
								<CornerDownRight className="h-3 w-3 mr-1" />
								Balas
							</Button>
						)}
						{canEdit && (
							<Button
								variant="ghost"
								size="sm"
								className="h-7 text-xs text-muted-foreground hover:text-foreground"
								onClick={() => setEditing(true)}
							>
								<Edit2 className="h-3 w-3 mr-1" />
								Edit
							</Button>
						)}
						{canDelete && (
							<Button
								variant="ghost"
								size="sm"
								className="h-7 text-xs text-muted-foreground hover:text-destructive"
								onClick={() => setDeleteDialogOpen(true)}
								disabled={deleteMutation.isPending}
							>
								{deleteMutation.isPending ? (
									<Loader2 className="h-3 w-3 animate-spin mr-1" />
								) : (
									<Trash2 className="h-3 w-3 mr-1" />
								)}
								Hapus
							</Button>
						)}
					</div>
				)}
			</div>

			<ConfirmDeleteAlertDialog
				open={deleteDialogOpen}
				onOpenChange={setDeleteDialogOpen}
				title="Hapus komentar?"
				description="Komentar ini akan dihapus. Jika ada balasan di bawahnya, ikut terhapus."
				isPending={deleteMutation.isPending}
				onConfirm={async () => {
					await deleteMutation.mutateAsync();
				}}
			/>

			{/* Reply form */}
			{replying && (
				<div className="mt-3 sm:ml-6">
					<CommentForm
						targetType={targetType}
						targetId={targetId}
						parentId={comment._id}
						queryKey={queryKey}
						onSent={onSent}
						onCancel={() => setReplying(false)}
						autoFocus
					/>
				</div>
			)}

			{/* Child replies */}
			{comment.replies && comment.replies.length > 0 && (
				<div className="mt-2 space-y-2">
					{comment.replies.map((child) => (
						<CommentNode
							key={child._id}
							comment={child}
							targetType={targetType}
							targetId={targetId}
							queryKey={queryKey}
							mode={mode}
							depth={depth + 1}
							freshId={freshId}
							onSent={onSent}
						/>
					))}
				</div>
			)}
		</div>
	);
}
