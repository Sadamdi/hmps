import { PageScene } from '@/revamp/page-scene';
import { useUiConfig } from '@/revamp/use-ui-config';
import { ArchiveTools, ChipRow, EmptyState } from '@/revamp/archive';
import { thumb } from '@/lib/thumb';
import { ContentSkeleton } from '@/components/ui/content-skeleton';
import { softNavigate } from '@/lib/page-transitions';
import AIChat from '@/components/public/ai-chat-lazy';
import Footer from '@/components/public/footer';
import MediaDisplay from '@/components/MediaDisplay';
import { StoreBundleCard } from '@/components/toko/store-bundle-card';
import Navbar from '@/components/public/navbar';
import StoreProductCard from '@/components/public/store-product-card';
import { useStoreQuickView } from '@/components/toko/store-quick-view';
import { StorePublicHeaderRow } from '@/components/public/store-public-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { apiErrorText, apiRequest } from '@/lib/queryClient';
import { useApiUrl } from '@/lib/tenant-context';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { flyStoreCartIcon } from '@/lib/store-cart-fly';
import { ChevronDown, ChevronLeft, ChevronRight, Filter, Heart, Package, Search, ShoppingCart } from 'lucide-react';
import { useStoreFavorites } from '@/hooks/use-store-favorites';
import { useTenant } from '@/lib/tenant-context';
import { useEffect, useMemo, useState } from 'react';
import { smartSearch } from '@shared/smart-search';
import { computeDiscountedBundleSubtotal, computeDiscountedSubtotal } from '@shared/store-discounts';
import { formatStoreMoney, normalizeStoreCurrency } from '@shared/store-currency';

type StoreCategory = { _id: string; name: string; slug: string };

type PublicProductsPage = { items: any[]; total: number; page: number; limit: number; unavailable?: { _id: string; name: string; thumbnail: string; reason: 'hidden' | 'removed' }[] };

export default function TokoIndexPage() {
	const { toast } = useToast();
	const queryClient = useQueryClient();
	const { basePath } = useTenant();
	const bp = basePath || '';
	const prefix = (path: string) => (bp ? `${bp}${path}` : path);

	const settingsUrl = useApiUrl('/store/public/settings');
	const productsUrl = useApiUrl('/store/public/products');
	const categoriesUrl = useApiUrl('/store/public/categories');
	const cartItemsUrl = useApiUrl('/store/cart/items');
	const cartUrl = useApiUrl('/store/cart');
	const cartBundlesUrl = useApiUrl('/store/cart/bundles');
	const publicCampaignsUrl = useApiUrl('/store/public/campaigns');
	const publicBundlesUrl = useApiUrl('/store/public/bundles');

	const { data: storeSettings, isLoading: loadingSettings } = useQuery({
		queryKey: [settingsUrl],
		queryFn: async () => {
			const r = await fetch(settingsUrl, { credentials: 'include' });
			if (!r.ok) throw new Error('settings');
			return r.json();
		},
	});

	const { data: categories = [] } = useQuery<StoreCategory[]>({
		queryKey: [categoriesUrl],
		queryFn: async () => {
			const r = await fetch(categoriesUrl, { credentials: 'include' });
			if (!r.ok) return [];
			return r.json();
		},
	});

	const { data: publicCampaigns = [] } = useQuery({
		queryKey: [publicCampaignsUrl],
		queryFn: async () => {
			const r = await fetch(publicCampaignsUrl, { credentials: 'include' });
			if (!r.ok) return [];
			return r.json() as Promise<any[]>;
		},
	});

	const { data: bundlesPayload } = useQuery<{ items: any[] }>({
		queryKey: [publicBundlesUrl],
		queryFn: async () => {
			const r = await fetch(publicBundlesUrl, { credentials: 'include' });
			if (!r.ok) return { items: [] };
			return r.json();
		},
	});
	const bundleList = bundlesPayload?.items ?? [];

	const storeBasePath = useMemo(() => {
		const raw = String(storeSettings?.navbarPath || '/toko').trim();
		if (!raw) return '/toko';
		const withSlash = raw.startsWith('/') ? raw : `/${raw}`;
		const compact = withSlash.replace(/\/{2,}/g, '/');
		if (compact === '/') return '/toko';
		return compact.endsWith('/') ? compact.slice(0, -1) : compact;
	}, [storeSettings?.navbarPath]);

	const defaultCur = normalizeStoreCurrency((storeSettings as { defaultCurrency?: string })?.defaultCurrency);

	const { isNew } = useUiConfig();
	const [q, setQ] = useState('');
	/** '' = semua, '__none' = tanpa kategori, else slug kategori */
	const [categoryFilter, setCategoryFilter] = useState('');
	const [filtersOpen, setFiltersOpen] = useState(false);
	const [page, setPage] = useState(1);
	const [favOnly, setFavOnly] = useState(false);
	const { favoriteIds, toggleFavorite } = useStoreFavorites();

	useEffect(() => {
		setPage(1);
	}, [q, categoryFilter, favOnly]);

	const productsListUrl = useMemo(() => {
		const params = new URLSearchParams();
		params.set('limit', isNew ? '12' : '9');
		params.set('page', String(page));
		if (q.trim()) params.set('q', q.trim());
		if (categoryFilter === '__none') params.set('category', '__none');
		else if (categoryFilter && categoryFilter !== '__bundle') params.set('category', categoryFilter);
		if (favOnly) params.set('ids', favoriteIds.join(',') || 'none');
		return `${productsUrl}?${params.toString()}`;
	}, [productsUrl, q, categoryFilter, page, favOnly, favoriteIds, isNew]);

	const { data: productsPayload, isLoading: loadingProducts } = useQuery<PublicProductsPage>({
		queryKey: [productsListUrl],
		queryFn: async () => {
			const r = await fetch(productsListUrl, { credentials: 'include' });
			if (!r.ok) throw new Error('products');
			return r.json();
		},
	});

	const products = productsPayload?.items ?? [];
	const totalProducts = productsPayload?.total ?? 0;
	const pageLimit = productsPayload?.limit ?? 9;
	const totalPages = Math.max(1, Math.ceil(totalProducts / pageLimit));

	const hasActiveFilters = categoryFilter !== '';

	// Bundling ikut pencarian pintar; kategori produk tertentu menyembunyikan bundling.
	const visibleBundles = useMemo(() => {
		if (categoryFilter && categoryFilter !== '__bundle') return [];
		return q.trim()
			? smartSearch(
					bundleList,
					q,
					(b: any) => String(b.name || ''),
					(b: any) => String(b.shortDescription || ''),
				)
			: bundleList;
	}, [bundleList, q, categoryFilter]);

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

	const addBundleMutation = useMutation({
		mutationFn: async (vars: { bundleId: string; fromEl?: HTMLElement | null; selections?: { itemIndex: number; variantId: string }[] }) => {
			const r = await apiRequest('POST', cartBundlesUrl, { bundleId: vars.bundleId, qty: 1, selections: vars.selections || [] });
			if (!r.ok) throw new Error('cart');
		},
		onSuccess: (_d, vars) => {
			queryClient.invalidateQueries({ queryKey: [cartUrl] });
			toast({ title: 'Paket bundel ditambahkan' });
			if (vars.fromEl) flyStoreCartIcon(vars.fromEl);
		},
		onError: (e: Error) =>
			toast({
				title: 'Gagal menambah bundel',
				description: apiErrorText(e, 'Coba lagi atau cek stok isi paket.'),
				variant: 'destructive',
			}),
	});

	const scrollToSection = (id: string) => {
		softNavigate(bp ? `${bp}/#${id}` : `/#${id}`);
	};

	const blocks = storeSettings?.layoutBlocks || [];
	const sortedBlocks = [...blocks].sort((a: any, b: any) => (a.order ?? 0) - (b.order ?? 0));

	const storeLabel = storeSettings?.navbarLabel || 'Toko';
	const hero = sortedBlocks.find((b: any) => b.type === 'hero' && b.visible !== false)?.props;
	const bundles = visibleBundles.length > 0 && !loadingSettings && (
			<section className="space-y-3">
				<div className="flex items-center gap-2">
					{isNew ? null : <Package className="h-5 w-5 text-primary" />}
					<h2 className={isNew ? 'text-2xl font-bold' : 'text-lg font-semibold'}>{isNew ? 'Paket hemat' : 'Bundling'}</h2>
				</div>
				<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
					{visibleBundles.map((b: any) => {
						const bPr = computeDiscountedBundleSubtotal(
							String(b._id),
							Number(b.bundlePrice) || 0,
							1,
							publicCampaigns,
						);
						return (
							<StoreBundleCard
								key={b._id}
								bundle={b}
								price={bPr.lineSubtotal}
								compareAt={bPr.compareSubtotal}
								currency={defaultCur}
								adding={addBundleMutation.isPending && addBundleMutation.variables?.bundleId === String(b._id)}
								onAdd={(el, selections, done) => addBundleMutation.mutate({ bundleId: String(b._id), fromEl: el, selections }, { onSuccess: done })}
							/>
						);
					})}
				</div>
			</section>
		);

	return (
		<div className="min-h-screen flex flex-col bg-background">
			<Navbar activeSection="" scrollToSection={scrollToSection} />
			<main className="flex-1">
				<div className={isNew ? 'ui-store mx-auto max-w-7xl space-y-7 px-4 pb-14 pt-5 sm:px-6 lg:px-8' : 'max-w-7xl mx-auto px-4 pt-8 pb-16 space-y-10'}>
					<StorePublicHeaderRow
						items={[{ label: 'Beranda', href: '/' }, { label: storeLabel }]}
					/>

					{isNew ? (
						<div className="space-y-4">
							<div className="ui-head-row border-b border-border">
								<div className="min-w-0 flex-1 pb-5 sm:pb-7">
									<h1 className="text-3xl font-bold text-foreground sm:text-[40px] sm:leading-tight">{storeLabel}</h1>
									{hero?.subtitle ? <p className="mt-1.5 text-[15px] text-muted-foreground">{hero.subtitle}</p> : null}
								</div>
								<PageScene name="store" />
							</div>
							<ArchiveTools searchValue={q} onSearchChange={setQ} searchPlaceholder="Cari produk...">
								<ChipRow
									label="Kategori"
									chips={[
										{ key: 'semua', label: 'Semua', active: !categoryFilter && !favOnly, onClick: () => { setCategoryFilter(''); setFavOnly(false); } },
										...categories.map((k) => ({ key: k._id, label: k.name, active: categoryFilter === k.slug, onClick: () => setCategoryFilter(categoryFilter === k.slug ? '' : k.slug) })),
										...(bundleList.length ? [{ key: 'bundel', label: 'Paket hemat', active: categoryFilter === '__bundle', onClick: () => setCategoryFilter(categoryFilter === '__bundle' ? '' : '__bundle') }] : []),
										{ key: 'favorit', label: `Favorit${favoriteIds.length ? ` ${favoriteIds.length}` : ''}`, active: favOnly, onClick: () => setFavOnly((v) => !v) },
									]}
								/>
							</ArchiveTools>
						</div>
					) : (
						<>
					<div className="flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center">
						<div>
							<h1 className="text-3xl font-bold tracking-tight">{storeLabel}</h1>
							<p className="text-muted-foreground mt-1">Katalog produk</p>
						</div>
						<div className="flex w-full sm:w-auto items-center gap-2">
						<Button
							type="button"
							variant={favOnly ? 'default' : 'outline'}
							aria-pressed={favOnly}
							onClick={() => setFavOnly((v) => !v)}
							className="shrink-0">
							<Heart className={`h-4 w-4 mr-1.5 ${favOnly ? 'fill-current' : ''}`} />
							Favorit{favoriteIds.length ? ` (${favoriteIds.length})` : ''}
						</Button>
						<div className="relative min-w-0 flex-1 sm:flex-none sm:w-64">
							<Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
							<Input
								className="pl-9"
								placeholder="Cari produk..."
								value={q}
								onChange={(e) => setQ(e.target.value)}
							/>
						</div>
						</div>
					</div>

					{categories.length > 0 && (
						<div className="bg-card border border-border rounded-xl shadow-sm p-6">
							<div className="space-y-3">
								<Collapsible open={filtersOpen} onOpenChange={setFiltersOpen}>
									<CollapsibleTrigger asChild>
										<Button variant="outline" size="sm" className="flex items-center gap-1.5 text-xs">
											<Filter className="h-3.5 w-3.5" />
											Filter
											{hasActiveFilters ? ' (1)' : ''}
											<ChevronDown
												className={`h-3.5 w-3.5 transition-transform ${filtersOpen ? 'rotate-180' : ''}`}
											/>
										</Button>
									</CollapsibleTrigger>
									<CollapsibleContent className="mt-3 space-y-3 bg-muted/40 border border-border rounded-lg p-4">
										<div className="space-y-1.5">
											<span className="text-xs font-medium text-muted-foreground">Kategori</span>
											<div className="flex flex-wrap gap-1.5">
												<Badge
													variant={categoryFilter === '' ? 'default' : 'outline'}
													className="cursor-pointer text-xs"
													onClick={() => setCategoryFilter('')}>
													Semua
												</Badge>
												<Badge
													variant={categoryFilter === '__none' ? 'default' : 'outline'}
													className="cursor-pointer text-xs"
													onClick={() => setCategoryFilter('__none')}>
													Tanpa kategori
												</Badge>
												{bundleList.length > 0 && (
													<Badge
														variant={categoryFilter === '__bundle' ? 'default' : 'outline'}
														className="cursor-pointer text-xs"
														onClick={() => setCategoryFilter(categoryFilter === '__bundle' ? '' : '__bundle')}>
														Bundling ({bundleList.length})
													</Badge>
												)}
												{categories.map((c) => (
													<Badge
														key={c._id}
														variant={categoryFilter === c.slug ? 'default' : 'outline'}
														className="cursor-pointer text-xs"
														onClick={() =>
															setCategoryFilter(categoryFilter === c.slug ? '' : c.slug)
														}>
														{c.name}
													</Badge>
												))}
											</div>
										</div>
										{hasActiveFilters && (
											<Button
												variant="ghost"
												size="sm"
												className="text-xs h-8"
												onClick={() => setCategoryFilter('')}>
												Reset filter
											</Button>
										)}
									</CollapsibleContent>
								</Collapsible>
							</div>
						</div>
					)}
						</>
					)}

					{isNew ? null : bundles}

					{loadingSettings ? (
						<ContentSkeleton />
					) : categoryFilter === '__bundle' ? null : (
						sortedBlocks.map((block: any) => {
							if (block.visible === false) return null;
							if (block.type === 'hero') {
								// Tampilan baru: judul halaman sudah memakai nama toko dan subjudul blok ini
								if (isNew && ['', 'Toko', storeLabel].includes(String(block.props?.title || '').trim())) return null;
								return (
									<section
										key={block.id}
										className="rounded-2xl border bg-gradient-to-br from-primary/10 via-background to-cyan-500/10 p-8 md:p-12 text-center">
										<h2 className="text-2xl md:text-4xl font-bold bg-gradient-to-r from-primary to-cyan-500 bg-clip-text text-transparent">
											{block.props?.title || 'Toko'}
										</h2>
										<p className="mt-3 text-muted-foreground max-w-xl mx-auto">
											{block.props?.subtitle || ''}
										</p>
									</section>
								);
							}
							if (block.type === 'product_grid') {
								return (
									<section key={block.id}>
										{loadingProducts ? (
											<ContentSkeleton />
										) : (
											<>
											{products.length === 0 && isNew ? (
												<EmptyState title={favOnly ? 'Belum ada produk favorit' : 'Produk tidak ditemukan'} text={favOnly ? 'Tekan ikon hati pada produk untuk menyimpannya.' : 'Coba kata kunci atau kategori lain.'} />
											) : products.length === 0 && (
												<p className="py-12 text-center text-muted-foreground">
													{favOnly
														? 'Belum ada produk favorit. Tekan ikon ❤ pada produk untuk menyimpannya.'
														: 'Produk tidak ditemukan.'}
												</p>
											)}
											{favOnly && (productsPayload?.unavailable?.length ?? 0) > 0 && (
												<div className="mb-4 space-y-2">
													{productsPayload!.unavailable!.map((u) => (
														<div key={u._id} className="flex items-center gap-3 rounded-lg border bg-muted/30 p-3 opacity-80">
															{u.thumbnail ? <img src={thumb(u.thumbnail, 320)} alt="" className="h-12 w-12 rounded object-cover grayscale" /> : null}
															<div className="min-w-0 flex-1">
																<p className="truncate text-sm font-medium line-through">{u.name}</p>
																<p className="text-xs text-destructive">{u.reason === 'removed' ? 'Produk sudah tidak dijual' : 'Sedang disembunyikan penjual'}</p>
															</div>
															<Button type="button" size="sm" variant="ghost" onClick={() => toggleFavorite(u._id)}>
																Hapus
															</Button>
														</div>
													))}
												</div>
											)}
											<div className={isNew ? 'ui-product-grid' : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6'}>
												{products.map((p: any) => {
													const pr = computeDiscountedSubtotal(p, 1, publicCampaigns);
													return (
														<StoreProductCard
															key={p._id}
															product={p}
															detailHref={prefix(`${storeBasePath}/${p.slug}`)}
															defaultCurrency={defaultCur}
															displayAmount={pr.lineSubtotal}
															compareAtAmount={pr.compareSubtotal}
															promoLabels={pr.applied.map((a) => a.label)}
															quickAddDisabled={quickAddMutation.isPending}
															onOpenQuickView={quickView.open}
															onQuickAdd={(productId, fromEl) =>
																quickAddMutation.mutate({ productId, fromEl })
															}
														/>
													);
												})}
											</div>
											{totalPages > 1 && (
												<div className="flex items-center justify-center gap-4 mt-8">
													<Button
														type="button"
														variant="outline"
														size="sm"
														disabled={page <= 1}
														onClick={() => setPage((p) => Math.max(1, p - 1))}>
														<ChevronLeft className="h-4 w-4 mr-1" />
														Sebelumnya
													</Button>
													<span className="text-sm text-muted-foreground tabular-nums">
														Halaman {page} / {totalPages}
													</span>
													<Button
														type="button"
														variant="outline"
														size="sm"
														disabled={page >= totalPages}
														onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
														Selanjutnya
														<ChevronRight className="h-4 w-4 ml-1" />
													</Button>
												</div>
											)}
											</>
										)}
									</section>
								);
							}
							return null;
						})
					)}
					{isNew ? bundles : null}
				</div>
			</main>
			{quickView.node}
			<Footer />
			<AIChat pageContext={{ path: storeBasePath, permissions: [] }} />
		</div>
	);
}
