import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { PublicSectionHeader } from '@/components/public/section-header';
import { useToast } from '@/hooks/use-toast';
import { apiErrorText, apiRequest } from '@/lib/queryClient';
import { useApiUrl, useTenant } from '@/lib/tenant-context';
import { flyStoreCartIcon } from '@/lib/store-cart-fly';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ShoppingBag } from 'lucide-react';
import { useMemo, useState } from 'react';
import { normalizeStoreCurrency } from '@shared/store-currency';
import { HOME_CARDS, HOME_CARDS_MORE, homeGridClass, HomeMore } from './home-sections/home-grid';
import StoreProductCard from './store-product-card';
import { useStoreQuickView } from '@/components/toko/store-quick-view';

type PublicProductsPage = { items: any[]; total: number; page: number; limit: number };

export default function TokoSection() {
	const { toast } = useToast();
	const queryClient = useQueryClient();
	const { basePath } = useTenant();
	const bp = basePath || '';
	const prefix = (path: string) => (bp ? `${bp}${path}` : path);

	const settingsUrl = useApiUrl('/store/public/settings');
	const productsUrl = useApiUrl('/store/public/products');
	const cartItemsUrl = useApiUrl('/store/cart/items');
	const cartUrl = useApiUrl('/store/cart');

	const [showAll, setShowAll] = useState(false);
	const { data: storeSettings } = useQuery<{
		navbarLabel?: string;
		navbarPath?: string;
		defaultCurrency?: string;
	}>({
		queryKey: [settingsUrl],
		queryFn: async () => {
			const r = await fetch(settingsUrl, { credentials: 'include' });
			if (!r.ok) return {};
			return r.json();
		},
		staleTime: 60 * 1000,
	});

	const storeLabel = (storeSettings?.navbarLabel || 'Toko').trim() || 'Toko';

	const storeBasePath = useMemo(() => {
		const raw = String(storeSettings?.navbarPath || '/toko').trim();
		if (!raw) return '/toko';
		const withSlash = raw.startsWith('/') ? raw : `/${raw}`;
		const compact = withSlash.replace(/\/{2,}/g, '/');
		if (compact === '/') return '/toko';
		return compact.endsWith('/') ? compact.slice(0, -1) : compact;
	}, [storeSettings?.navbarPath]);

	const catalogHref = prefix(storeBasePath);

	const defaultCur = normalizeStoreCurrency(storeSettings?.defaultCurrency);

	const latestUrl = `${productsUrl}?limit=12&sort=latest&page=1`;
	const { data: productsPayload, isLoading } = useQuery<PublicProductsPage>({
		queryKey: [latestUrl],
		queryFn: async () => {
			const r = await fetch(latestUrl, { credentials: 'include' });
			if (!r.ok) throw new Error('products');
			return r.json();
		},
		staleTime: 60 * 1000,
	});

	const allProducts = productsPayload?.items ?? [];
	const displayedProducts = allProducts.slice(0, showAll ? HOME_CARDS_MORE : HOME_CARDS);

	const quickView = useStoreQuickView();
	const quickAddMutation = useMutation({
		mutationFn: async (vars: { productId: string; fromEl?: HTMLElement | null }) => {
			const r = await apiRequest('POST', cartItemsUrl, { productId: vars.productId, qty: 1 });
			if (!r.ok) throw new Error('cart');
		},
		onSuccess: (_data, vars) => {
			queryClient.invalidateQueries({ queryKey: [cartUrl] });
			toast({ title: 'Ditambahkan ke keranjang' });
			if (vars.fromEl) flyStoreCartIcon(vars.fromEl);
		},
		onError: (e: Error) =>
			toast({
				title: 'Gagal menambah ke keranjang',
				description: apiErrorText(e, 'Cek stok atau coba lagi.'),
				variant: 'destructive',
			}),
	});

	if (isLoading) {
		return (
			<section id="toko" className="py-16 bg-background scroll-mt-20">
				<div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
					<div className="text-center mb-12">
						<Skeleton className="h-6 w-28 mx-auto mb-3 rounded-full" />
						<Skeleton className="h-8 w-48 mx-auto mb-4" />
						<Skeleton className="h-px w-28 mx-auto mb-4" />
						<Skeleton className="h-6 w-96 max-w-full mx-auto" />
					</div>
					<div className={homeGridClass()}>
						{[...Array(HOME_CARDS)].map((_, i) => (
							<Card key={i} className="overflow-hidden">
								<Skeleton className="aspect-[4/3] w-full" />
								<CardContent className="p-4 space-y-2">
									<Skeleton className="h-5 w-3/4" />
									<Skeleton className="h-4 w-1/2" />
									<Skeleton className="h-4 w-full" />
								</CardContent>
							</Card>
						))}
					</div>
				</div>
			</section>
		);
	}

	return (
		<section id="toko" className="py-16 bg-background scroll-mt-20">
			<div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
				<PublicSectionHeader
					eyebrow="Toko"
					icon={<ShoppingBag />}
					title={storeLabel}
					description="Lihat katalog terbaru dan lanjutkan pembelian via WhatsApp."
					campus={{ name: 'store', side: 'left' }}
				/>

				{allProducts.length === 0 ? (
					<div className="text-center py-12">
						<div className="text-muted-foreground text-lg">
							Belum ada produk tersedia
						</div>
					</div>
				) : (
					<>
						<div className={homeGridClass(showAll)}>
							{displayedProducts.map((p: any, index: number) => (
								<StoreProductCard
									key={p._id}
									product={p}
									detailHref={prefix(`${storeBasePath}/${p.slug}`)}
									defaultCurrency={defaultCur}
									quickAddDisabled={quickAddMutation.isPending}
									onOpenQuickView={quickView.open}
									onQuickAdd={(productId, fromEl) =>
										quickAddMutation.mutate({ productId, fromEl })
									}
									aosDelay={index * 100}
								/>
							))}
						</div>

						<HomeMore total={allProducts.length} expanded={showAll} onToggle={() => setShowAll(!showAll)} allHref={catalogHref} allLabel="Semua katalog" />
					</>
				)}
			</div>
			{quickView.node}
		</section>
	);
}
