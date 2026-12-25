import { useUiConfig } from '@/revamp/use-ui-config';
import { thumb } from '@/lib/thumb';
import { fallbackImage } from '@/revamp/archive';
import { DEFAULT_IMAGE_URL } from '@/constants/default-image';
import MediaDisplay from '@/components/MediaDisplay';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ShoppingCart, Zap } from 'lucide-react';
import { productNeedsChoice } from '@/components/toko/store-quick-view';
import { Link } from 'wouter';
import {
	effectiveProductCurrency,
	formatStoreMoney,
} from '@shared/store-currency';
import { getStoreStockAvailable } from '@shared/store-pricing';
import { Badge } from '@/components/ui/badge';
import { StoreFavoriteButton } from '@/components/toko/store-favorite-button';
import { StoreStatsLine } from '@/components/toko/store-stats-line';

export interface StoreProductCardProps {
	product: any;
	/** Full href ke halaman detail produk (sudah dipadukan dengan basePath/navbarPath). */
	detailHref: string;
	defaultCurrency: string;
	/** Jika diset, menggantikan tampilan harga dari harga katalog (mis. setelah hitung diskon) */
	displayAmount?: number;
	/** Harga perbandingan (coret) bila &gt; displayAmount */
	compareAtAmount?: number;
	promoLabels?: string[];
	quickAddDisabled?: boolean;
	onQuickAdd?: (productId: string, fromEl: HTMLElement) => void;
	/** Buka popup Lihat cepat (dipakai produk bervarian dan tombol Beli) */
	onOpenQuickView?: (product: any) => void;
	aosDelay?: number;
}

export function StoreProductCard({
	product,
	detailHref,
	defaultCurrency,
	displayAmount,
	compareAtAmount,
	promoLabels = [],
	quickAddDisabled = false,
	onQuickAdd,
	onOpenQuickView,
	aosDelay,
}: StoreProductCardProps) {
	const needsChoice = productNeedsChoice(product);
	const stockAvail = getStoreStockAvailable(product.stock);
	const outOfStock = stockAvail !== null && stockAvail < 1;
	const categoryName =
		product.categoryId &&
		typeof product.categoryId === 'object' &&
		(product.categoryId as { name?: string }).name
			? (product.categoryId as { name: string }).name
			: null;

	const showPromo = typeof compareAtAmount === 'number' && typeof displayAmount === 'number' && compareAtAmount > displayAmount;
	const priceMain =
		typeof displayAmount === 'number'
			? displayAmount
			: Number(product.price) || 0;
	const { isNew } = useUiConfig();
	if (isNew) {
		const currency = effectiveProductCurrency(product, defaultCurrency);
		return (
			<article className="ui-product">
				<Link href={detailHref} className="ui-photo-card group">
					<span className="ui-photo is-square">
						<img src={thumb(product.thumbnail || DEFAULT_IMAGE_URL, 640)} alt="" loading="lazy" decoding="async" onError={fallbackImage} />
						{outOfStock || product.isPreOrder ? <span className="ui-badge absolute left-2 top-2">{outOfStock ? 'Habis' : 'Pre-order'}</span> : null}
					</span>
					<h3 className="mt-2.5 line-clamp-2 text-[15px] font-semibold leading-snug text-foreground sm:text-[17px]">{product.name}</h3>
				</Link>
				<StoreFavoriteButton productId={String(product._id)} className="absolute right-2 top-2 z-10" />
				<div className="mt-1 flex items-end justify-between gap-2">
					<div className="min-w-0">
						{promoLabels.length ? <p className="truncate text-[13px] font-semibold text-primary">{promoLabels[0]}</p> : null}
						<p className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
							<span className="font-bold text-primary sm:text-lg">{formatStoreMoney(priceMain, currency)}</span>
							{showPromo ? <span className="text-[13px] text-muted-foreground line-through">{formatStoreMoney(compareAtAmount, currency)}</span> : null}
						</p>
					</div>
					{onQuickAdd || onOpenQuickView ? (
						<Button
							type="button"
							size="icon"
							variant="secondary"
							className="ui-press h-11 w-11 shrink-0 rounded-[10px]"
							disabled={outOfStock || quickAddDisabled}
							aria-label={needsChoice ? `Pilih varian ${product.name}` : `Tambah ${product.name} ke keranjang`}
							onClick={(e) => (needsChoice && onOpenQuickView ? onOpenQuickView(product) : onQuickAdd?.(String(product._id), e.currentTarget))}>
							<ShoppingCart className="h-[18px] w-[18px]" />
						</Button>
					) : null}
				</div>
			</article>
		);
	}
	return (
		<Card
			className="h-full overflow-hidden hover:border-primary/40 transition-colors group"
			data-aos="fade-up"
			data-aos-delay={aosDelay}>
			<Link href={detailHref}>
				<div className="aspect-[4/3] bg-muted relative overflow-hidden block">
					<MediaDisplay
						src={product.thumbnail}
						alt={product.name}
						className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
					/>
				</div>
			</Link>
			<div className="relative">
				<StoreFavoriteButton productId={String(product._id)} className="absolute right-3 -top-12 z-10" />
			</div>
			<CardContent className="p-4">
				<div className="flex items-start justify-between gap-2">
					<Link href={detailHref} className="min-w-0 flex-1">
						<h3 className="font-semibold line-clamp-2 hover:text-primary">
							{product.name}
						</h3>
					</Link>
					{product.isPreOrder ? (
						<Badge variant="secondary" className="text-[10px] shrink-0">
							Pre-order
						</Badge>
					) : null}
				</div>
				{categoryName && (
					<p className="text-xs text-muted-foreground mt-1">{categoryName}</p>
				)}
				{product.shortDescription && (
					<p className="text-sm text-muted-foreground line-clamp-2 mt-1">
						{product.shortDescription}
					</p>
				)}
				<StoreStatsLine favorites={product.favoriteCount} views={product.viewCount} />
				{promoLabels.length > 0 && (
					<div className="flex flex-wrap gap-1 mt-1">
						{promoLabels.slice(0, 2).map((l) => (
							<Badge key={l} variant="outline" className="text-[10px] font-normal line-clamp-1 max-w-full">
								{l}
							</Badge>
						))}
					</div>
				)}
				<div className="flex flex-wrap items-center justify-between gap-2 mt-3">
					<div className="min-w-0">
						<div className="flex items-baseline flex-wrap gap-x-2 gap-y-0.5">
							{showPromo && (
								<p className="text-sm text-muted-foreground line-through tabular-nums">
									{formatStoreMoney(compareAtAmount, effectiveProductCurrency(product, defaultCurrency))}
								</p>
							)}
							<p className="text-primary font-bold tabular-nums">
								{formatStoreMoney(priceMain, effectiveProductCurrency(product, defaultCurrency))}
							</p>
						</div>
					</div>
					{(onQuickAdd || onOpenQuickView) && (
						<div className="flex shrink-0 items-center gap-1.5">
							{onOpenQuickView && (
								<Button type="button" size="icon" variant="default" disabled={outOfStock} aria-label="Beli sekarang" title="Beli sekarang" onClick={() => onOpenQuickView(product)}>
									<Zap className="h-4 w-4" />
								</Button>
							)}
							{(onQuickAdd || onOpenQuickView) && (
								<Button
									type="button"
									size="icon"
									variant="secondary"
									disabled={outOfStock || quickAddDisabled}
									aria-label="Tambah ke keranjang"
									title={needsChoice ? 'Pilih varian lalu masukkan keranjang' : 'Tambah ke keranjang'}
									onClick={(e) => (needsChoice && onOpenQuickView ? onOpenQuickView(product) : onQuickAdd?.(String(product._id), e.currentTarget))}>
									<ShoppingCart className="h-4 w-4" />
								</Button>
							)}
						</div>
					)}
				</div>
			</CardContent>
		</Card>
	);
}

export default StoreProductCard;
