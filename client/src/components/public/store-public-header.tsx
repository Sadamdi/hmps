import { useUiConfig } from '@/revamp/use-ui-config';
import { PageBreadcrumb, type BreadcrumbItem } from '@/components/public/page-breadcrumb';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useApiUrl, useTenant } from '@/lib/tenant-context';
import { useQuery } from '@tanstack/react-query';
import { History, LogIn, MessageCircle, ShoppingCart, UserRound } from 'lucide-react';
import { useBuyer } from '@/hooks/use-buyer';
import { StoreChatPanel, useMyStoreChat } from '@/components/toko/store-chat-panel';
import type { StoreWaAdminPublic } from '@shared/store-wa';
import { Link } from 'wouter';
import { useMemo, useState } from 'react';
import { cn } from '@/lib/utils';

type Props = {
	items: BreadcrumbItem[];
	className?: string;
};

export function StorePublicHeaderRow({ items, className }: Props) {
	const { basePath } = useTenant();
	const bp = basePath || '';
	const prefix = (path: string) => (bp ? `${bp}${path}` : path);

	const settingsUrl = useApiUrl('/store/public/settings');
	const cartUrl = useApiUrl('/store/cart');

	const { data: storeSettings } = useQuery<{
		navbarPath?: string;
		navbarLabel?: string;
		waAdmins?: StoreWaAdminPublic[];
	}>({
		queryKey: [settingsUrl],
		queryFn: async () => {
			const r = await fetch(settingsUrl, { credentials: 'include' });
			if (!r.ok) return { navbarPath: '/toko', navbarLabel: 'Toko' };
			return r.json();
		},
	});

	const storeBasePath = useMemo(() => {
		const raw = String(storeSettings?.navbarPath || '/toko').trim();
		if (!raw) return '/toko';
		const withSlash = raw.startsWith('/') ? raw : `/${raw}`;
		const compact = withSlash.replace(/\/{2,}/g, '/');
		if (compact === '/') return '/toko';
		return compact.endsWith('/') ? compact.slice(0, -1) : compact;
	}, [storeSettings?.navbarPath]);

	const { data: cart } = useQuery({
		queryKey: [cartUrl],
		queryFn: async () => {
			const r = await fetch(cartUrl, { credentials: 'include' });
			if (!r.ok) throw new Error('cart');
			return r.json();
		},
	});

	const cartQty = useMemo(() => {
		const rows = (cart as { items?: { qty?: number }[] } | undefined)?.items;
		if (!Array.isArray(rows)) return 0;
		return rows.reduce((s, it) => s + Math.max(0, Math.floor(Number(it.qty) || 0)), 0);
	}, [cart]);

	const { isNew } = useUiConfig();
	const [chatOpen, setChatOpen] = useState(false);
	// Badge balasan admin yang belum dibaca (cek tiap 30 dtk)
	const { data: myChat } = useMyStoreChat({ poll: 30000 });
	const chatUnread = myChat?.chat?.unreadForBuyer || 0;

	const { buyer } = useBuyer();
	const accountHref = prefix(`${storeBasePath}/akun`);
	const loginHref = prefix(`${storeBasePath}/masuk`);
	const ordersHref = prefix(`${storeBasePath}/orders`);
	const cartHref = prefix(`${storeBasePath}/cart`);

	if (isNew) {
		const tools = [
			{ key: 'akun', label: buyer ? buyer.name?.split(' ')[0] || 'Akun' : 'Masuk', name: buyer ? 'Akun saya' : 'Masuk akun pembeli', icon: buyer ? UserRound : LogIn, href: buyer ? accountHref : loginHref, count: 0 },
			{ key: 'chat', label: 'Chat', name: 'Chat', icon: MessageCircle, href: '', count: chatUnread },
			{ key: 'riwayat', label: 'Riwayat', name: 'Riwayat pesanan', icon: History, href: ordersHref, count: 0 },
			{ key: 'keranjang', label: 'Keranjang', name: 'Keranjang', icon: ShoppingCart, href: cartHref, count: cartQty },
		];
		return (
			<div className={cn('flex flex-wrap items-center justify-between gap-x-6 gap-y-3', className)}>
				<PageBreadcrumb items={items} className="mb-0 min-w-0" />
				<nav aria-label="Belanja" className="ui-store-tools">
					{tools.map(({ key, label, name, icon: Icon, href, count }) => {
						const inner = (
							<>
								<span className="relative" id={key === 'keranjang' ? 'store-cart-anchor' : undefined}>
									<Icon aria-hidden className="h-[18px] w-[18px]" />
								</span>
								<span className="max-w-[7rem] truncate">{label}</span>
								{count > 0 ? <span className="ui-store-count">{count > 99 ? '99+' : count}</span> : null}
							</>
						);
						const title = count > 0 ? `${name}, ${count}` : name;
						return href ? (
							<Link key={key} href={href} aria-label={title}>
								{inner}
							</Link>
						) : (
							<button key={key} type="button" aria-label={title} onClick={() => setChatOpen(true)}>
								{inner}
							</button>
						);
					})}
				</nav>
				<StoreChatPanel open={chatOpen} onOpenChange={setChatOpen} waAdmins={storeSettings?.waAdmins} />
			</div>
		);
	}

	return (
		<div
			className={cn(
				'flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4 mb-6',
				className,
			)}>
			<PageBreadcrumb items={items} className="mb-0 flex-1 min-w-0" />
			<div className="flex flex-wrap items-center gap-2 shrink-0 self-stretch sm:self-auto justify-end">
				<Button variant={buyer ? 'secondary' : 'outline'} size="sm" className="gap-2 max-w-[11rem]" asChild>
					<Link href={buyer ? accountHref : loginHref} aria-label={buyer ? 'Akun saya' : 'Masuk akun pembeli'}>
						{buyer ? <UserRound className="h-4 w-4 shrink-0" /> : <LogIn className="h-4 w-4 shrink-0" />}
						<span className="truncate">{buyer ? buyer.name?.split(' ')[0] || 'Akun' : 'Masuk'}</span>
					</Link>
				</Button>
				<Button variant="outline" size="sm" className="relative gap-2" onClick={() => setChatOpen(true)}>
					<MessageCircle className="h-4 w-4" />
					Chat
					{chatUnread > 0 && (
						<Badge
							variant="default"
							className="absolute -top-2.5 -right-3 h-5 min-w-[1.25rem] px-1 flex items-center justify-center p-0 text-[10px] font-bold tabular-nums">
							{chatUnread > 99 ? '99+' : chatUnread}
						</Badge>
					)}
				</Button>
				<Button variant="outline" size="sm" className="gap-2" asChild>
					<Link href={ordersHref}>
						<History className="h-4 w-4" />
						Riwayat
					</Link>
				</Button>
				<Button variant="outline" size="sm" className="gap-2" asChild>
					<Link href={cartHref} className="relative inline-flex items-center gap-2">
						<span id="store-cart-anchor" className="relative inline-flex items-center gap-2">
							<ShoppingCart className="h-4 w-4" />
							Keranjang
							{cartQty > 0 && (
								<Badge
									variant="default"
									className="absolute -top-2.5 -right-3 h-5 min-w-[1.25rem] px-1 flex items-center justify-center p-0 text-[10px] font-bold tabular-nums">
									{cartQty > 99 ? '99+' : cartQty}
								</Badge>
							)}
						</span>
					</Link>
				</Button>
			</div>
			<StoreChatPanel open={chatOpen} onOpenChange={setChatOpen} waAdmins={storeSettings?.waAdmins} />
		</div>
	);
}
