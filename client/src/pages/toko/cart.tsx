import { useUiConfig } from '@/revamp/use-ui-config';
import { EmptyState } from '@/revamp/archive';
import { thumb } from '@/lib/thumb';
import { ContentSkeleton } from '@/components/ui/content-skeleton';
import { softNavigate } from '@/lib/page-transitions';
import { storeOrderStatusLabel } from '@shared/store-order-status';
import { STORE_PAYMENT_STATUS_LABEL } from '@shared/store-payment';
import { StoreWaAdminPicker, needsAdminChoice } from '@/components/toko/store-wa-admin-picker';
import { StoreCheckoutPayment, type StorePaymentPreview } from '@/components/toko/store-checkout-payment';
import { EMAIL_PATTERN, StoreEmailField, readSavedBuyerEmail, saveBuyerEmail } from '@/components/toko/store-email-field';
import { StoreBuyerPrompt } from '@/components/toko/store-buyer-prompt';
import { useBuyer, type BuyerAccount } from '@/hooks/use-buyer';
import type { StoreWaAdminPublic } from '@shared/store-wa';
import AIChat from '@/components/public/ai-chat-lazy';
import Footer from '@/components/public/footer';
import Navbar from '@/components/public/navbar';
import { StorePublicHeaderRow } from '@/components/public/store-public-header';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import { useApiUrl } from '@/lib/tenant-context';
import { apiRequest } from '@/lib/queryClient';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Minus, Plus, Trash2 } from 'lucide-react';
import { useTenant } from '@/lib/tenant-context';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'wouter';
import { useToast } from '@/hooks/use-toast';
import { formatStoreMoney, normalizeStoreCurrency } from '@shared/store-currency';

/** Teks status baris yang tidak bisa dibeli (draft / dihapus / varian hilang / pre-order tutup). */
const UNAVAILABLE_TEXT: Record<string, string> = {
	hidden: 'Sedang disembunyikan penjual',
	removed: 'Produk sudah tidak dijual',
	variant_gone: 'Varian ini tidak tersedia lagi — hapus lalu pilih ulang',
	closed: 'Pre-order sudah ditutup',
};

function lineKeyOfCartItem(it: { lineKey?: string; lineKind?: string; bundleId?: string; productId?: string }): string {
	if (it?.lineKey) return String(it.lineKey);
	if (it?.lineKind === 'bundle' || it?.bundleId) return `b:${it.bundleId}`;
	return (it as any).variantId ? `p:${it.productId}:v:${(it as any).variantId}` : `p:${it.productId}`;
}

function buildCheckoutItemsFromCart(items: any[]) {
	return items.map((it: any) =>
		it.lineKind === 'bundle' || it.bundleId
			? { bundleId: it.bundleId, qty: it.qty, selections: it.selections || [] }
			: { productId: it.productId, variantId: it.variantId || '', qty: it.qty },
	);
}


export default function TokoCartPage() {
	const { isNew } = useUiConfig();
	const { toast } = useToast();
	const queryClient = useQueryClient();
	const [location, navigate] = useLocation();
	const { basePath } = useTenant();
	const bp = basePath || '';
	const prefix = (path: string) => (bp ? `${bp}${path}` : path);

	const cartUrl = useApiUrl('/store/cart');
	const checkoutUrl = useApiUrl('/store/checkout');
	const shippingQuoteUrl = useApiUrl('/store/shipping/quote');
	const myOrdersUrl = useApiUrl('/store/my-orders');
	const paymentPreviewUrl = useApiUrl('/store/payment-preview');
	const settingsUrl = useApiUrl('/store/public/settings');
	const { data: storeSettings } = useQuery<{
		navbarPath?: string;
		navbarLabel?: string;
		defaultCurrency?: string;
		shipping?: { enabled: boolean; hasGlobalOrigin: boolean };
		waAdmins?: StoreWaAdminPublic[];
		storeOpen?: boolean;
		emailNotify?: boolean;
	}>({
		queryKey: [settingsUrl],
		queryFn: async () => {
			const r = await fetch(settingsUrl, { credentials: 'include' });
			if (!r.ok) return { navbarPath: '/toko' };
			return r.json();
		},
	});
	const storeBasePath = (() => {
		const raw = String(storeSettings?.navbarPath || '/toko').trim();
		if (!raw) return '/toko';
		const withSlash = raw.startsWith('/') ? raw : `/${raw}`;
		const compact = withSlash.replace(/\/{2,}/g, '/');
		if (compact === '/') return '/toko';
		return compact.endsWith('/') ? compact.slice(0, -1) : compact;
	})();
	const storeLabel = storeSettings?.navbarLabel || 'Toko';
	const [waAdminId, setWaAdminId] = useState('');
	// Default admin global; server bisa membalas daftar lain (override produk) lewat CHOOSE_ADMIN
	const [adminOptionsOverride, setAdminOptionsOverride] = useState<StoreWaAdminPublic[] | null>(null);
	const adminOptions = adminOptionsOverride ?? storeSettings?.waAdmins;
	const storeClosed = !adminOptionsOverride && storeSettings?.storeOpen === false;

	const { data: cart, isLoading } = useQuery({
		queryKey: [cartUrl],
		queryFn: async () => {
			const r = await fetch(cartUrl, { credentials: 'include' });
			if (!r.ok) throw new Error('cart');
			return r.json();
		},
	});

	const { data: myOrders = [] } = useQuery<any[]>({
		queryKey: [myOrdersUrl],
		queryFn: async () => {
			const r = await fetch(myOrdersUrl, { credentials: 'include' });
			if (!r.ok) return [];
			return r.json();
		},
	});

	useEffect(() => {
		if (typeof window === 'undefined') return;
		if (window.location.hash !== '#riwayat-pesanan') return;
		requestAnimationFrame(() => {
			document.getElementById('riwayat-pesanan')?.scrollIntoView({
				behavior: 'smooth',
				block: 'start',
			});
		});
	}, [location, myOrders.length]);

	const cartCurrency = normalizeStoreCurrency(
		(cart as { currency?: string } | undefined)?.currency ?? storeSettings?.defaultCurrency,
	);

	const [name, setName] = useState('');
	const [phone, setPhone] = useState('');
	const [email, setEmail] = useState(() => readSavedBuyerEmail());
	// Akun pembeli yang login: isi kolom yang masih kosong
	const prefillFromBuyer = useCallback((b: BuyerAccount) => {
		setName((v) => v || b.name || '');
		setPhone((v) => v || b.phone || '');
		setEmail((v) => v || b.email || '');
		const def = (b.addresses || []).find((a) => a.isDefault) || (b.addresses || [])[0];
		if (def) setAddress((v) => v || def.address);
	}, []);
	const { buyer: signedBuyer } = useBuyer();
	const [fulfillment, setFulfillment] = useState<'pickup' | 'delivery'>('pickup');
	const [address, setAddress] = useState('');
	const [destVillage, setDestVillage] = useState('');
	const [selectedCourier, setSelectedCourier] = useState('');
	const [quotedShipping, setQuotedShipping] = useState<{
		cost: number;
		etd: string;
		code: string;
	} | null>(null);
	const [selectedByKey, setSelectedByKey] = useState<Record<string, boolean>>({});

	useEffect(() => {
		const items = (cart as { items?: any[] } | undefined)?.items || [];
		setSelectedByKey((prev) => {
			const out: Record<string, boolean> = {};
			for (const it of items) {
				const k = lineKeyOfCartItem(it);
				out[k] = prev[k] !== false;
			}
			return out;
		});
	}, [cart]);

	const selectedItems = useMemo(() => {
		const items = (cart as { items?: any[] } | undefined)?.items || [];
		return items.filter((it: any) => !it.unavailable && selectedByKey[lineKeyOfCartItem(it)] !== false);
	}, [cart, selectedByKey]);

	const selectedSummary = useMemo(() => {
		let sub = 0;
		for (const it of selectedItems) {
			const line =
				typeof it.lineSubtotal === 'number'
					? it.lineSubtotal
					: (Number(it.price) || 0) * (Number(it.qty) || 1);
			sub += line;
		}
		const taxEnabled = !!(cart as { taxEnabled?: boolean } | undefined)?.taxEnabled;
		const taxPercent = Number((cart as { taxPercent?: number } | undefined)?.taxPercent || 0);
		const tax = taxEnabled ? Math.round((sub * taxPercent) / 100) : 0;
		const ship =
			fulfillment === 'delivery' && storeSettings?.shipping?.enabled && quotedShipping
				? quotedShipping.cost
				: 0;
		return { subtotal: sub, tax, total: sub + tax + ship, taxPercent, taxEnabled, shipping: ship };
	}, [selectedItems, cart, fulfillment, storeSettings, quotedShipping]);

	const [paymentPlan, setPaymentPlan] = useState<'full' | 'dp'>('dp');
	const [acceptPolicy, setAcceptPolicy] = useState(false);
	const previewItems = useMemo(() => buildCheckoutItemsFromCart(selectedItems), [selectedItems]);
	// Hitungan DP/sisa dari server (sama persis dengan checkout)
	const { data: payPreview } = useQuery<StorePaymentPreview>({
		queryKey: [paymentPreviewUrl, previewItems, selectedSummary.shipping],
		enabled: previewItems.length > 0,
		queryFn: async () => {
			const r = await fetch(paymentPreviewUrl, {
				method: 'POST',
				credentials: 'include',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ items: previewItems, shippingCost: selectedSummary.shipping }),
			});
			if (!r.ok) throw new Error('preview');
			return r.json();
		},
		staleTime: 15_000,
	});
	const effectivePlan: 'full' | 'dp' = payPreview?.dpAllowed ? paymentPlan : 'full';
	const payOnWeb = !!payPreview?.payOnWeb;

	const allSelected =
		(cart?.items?.length ?? 0) > 0 &&
		(cart?.items || []).filter((it: any) => !it.unavailable).length > 0 &&
		(cart?.items || []).filter((it: any) => !it.unavailable).every((it: any) => selectedByKey[lineKeyOfCartItem(it)] !== false);

	const toggleAll = useCallback(
		(checked: boolean) => {
			const items = (cart as { items?: any[] } | undefined)?.items || [];
			const out: Record<string, boolean> = {};
			for (const it of items) {
				out[lineKeyOfCartItem(it)] = it.unavailable ? false : checked;
			}
			setSelectedByKey(out);
		},
		[cart],
	);

	const scrollToSection = (id: string) => {
		softNavigate(bp ? `${bp}/#${id}` : `/#${id}`);
	};

	const checkoutMutation = useMutation({
		mutationFn: async () => {
			const res = await fetch(checkoutUrl, {
				method: 'POST',
				credentials: 'include',
				headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
				body: JSON.stringify({
				adminId: waAdminId,
				items: buildCheckoutItemsFromCart(selectedItems),
				customerName: name.trim(),
				customerPhone: phone.trim(),
				customerEmail: email.trim(),
				fulfillment,
				shippingAddress: fulfillment === 'delivery' ? address.trim() : '',
				destinationVillageCode: fulfillment === 'delivery' ? destVillage.trim() : '',
				shippingCourierCode: fulfillment === 'delivery' ? (selectedCourier || quotedShipping?.code || '') : '',
				paymentPlan: effectivePlan,
				acceptCancelPolicy: acceptPolicy,
				}),
			});
			const data = await res.json().catch(() => ({}));
			if (!res.ok) {
				if (data?.error?.code === 'CHOOSE_ADMIN' && Array.isArray(data.admins)) {
					setAdminOptionsOverride(data.admins);
					setWaAdminId('');
				}
				throw new Error(data?.message || 'Checkout gagal');
			}
			return data;
		},
		onSuccess: (data: { whatsappUrl?: string; invoiceUrl?: string; payOnWeb?: boolean; orders?: unknown[] }) => {
			saveBuyerEmail(email.trim());
			queryClient.invalidateQueries({ queryKey: [cartUrl] });
			queryClient.invalidateQueries({ queryKey: [myOrdersUrl] });
			if (data.payOnWeb && data.invoiceUrl) {
				// Alur bayar di web: ke invoice (QRIS / rekening + upload bukti)
				const u = new URL(data.invoiceUrl, window.location.origin);
				const n = Array.isArray(data.orders) ? data.orders.length : 1;
				toast({
					title: n > 1 ? `${n} pesanan dibuat` : 'Pesanan dibuat',
					description: 'Silakan bayar lalu upload bukti di halaman invoice.',
				});
				navigate(`${u.pathname}${u.search}`);
				return;
			}
			if (data.whatsappUrl) {
				window.open(data.whatsappUrl, '_blank', 'noopener,noreferrer');
			}
			toast({ title: 'Pesanan dibuat', description: 'WhatsApp dibuka untuk mengirim ke admin toko.' });
		},
		onError: (e: Error) => toast({ title: 'Checkout gagal', description: e.message, variant: 'destructive' }),
	});

	const cartItemsUrlBase = useApiUrl('/store/cart/items');
	const cartBundlesUrlBase = useApiUrl('/store/cart/bundles');

	const onRemove = (it: any) => {
		const isB = it.lineKind === 'bundle' || it.bundleId;
		const url = isB
			? `${cartBundlesUrlBase}/${it.bundleId}?lineKey=${encodeURIComponent(it.lineKey || '')}`
			: `${cartItemsUrlBase}/${it.productId}${it.variantId ? `?variantId=${encodeURIComponent(it.variantId)}` : ''}`;
		apiRequest('DELETE', url).then(() => {
			queryClient.invalidateQueries({ queryKey: [cartUrl] });
		});
	};

	const setItemQty = (it: any, nextQty: number) => {
		if (nextQty < 1) {
			onRemove(it);
			return;
		}
		const isB = it.lineKind === 'bundle' || it.bundleId;
		const url = isB
			? `${cartBundlesUrlBase}/${it.bundleId}?lineKey=${encodeURIComponent(it.lineKey || '')}`
			: `${cartItemsUrlBase}/${it.productId}${it.variantId ? `?variantId=${encodeURIComponent(it.variantId)}` : ''}`;
		apiRequest('PATCH', url, { qty: nextQty }).then(() => {
			queryClient.invalidateQueries({ queryKey: [cartUrl] });
		});
	};

	const fetchQuote = useCallback(() => {
		if (fulfillment !== 'delivery' || !storeSettings?.shipping?.enabled) {
			setQuotedShipping(null);
			return;
		}
		if (!/^\d{10}$/.test(destVillage.trim()) || selectedItems.length === 0) return;
		apiRequest('POST', shippingQuoteUrl, {
			destinationVillageCode: destVillage.trim(),
			items: buildCheckoutItemsFromCart(selectedItems),
		} as any)
			.then((r) => r.json())
			.then((j: any) => {
				const c = j?.cheapest;
				if (c) {
					setSelectedCourier(c.courierCode);
					setQuotedShipping({ cost: c.price, etd: c.etd, code: c.courierCode });
				} else {
					setQuotedShipping(null);
				}
			})
			.catch(() => setQuotedShipping(null));
	}, [fulfillment, storeSettings, destVillage, selectedItems, shippingQuoteUrl]);

	useEffect(() => {
		fetchQuote();
	}, [fetchQuote]);

	const lines = cart?.items?.map((it: any) => {
		const line =
			typeof it.lineSubtotal === 'number'
				? it.lineSubtotal
				: (Number(it.price) || 0) * (Number(it.qty) || 1);
		const unit = typeof it.unitPrice === 'number' ? it.unitPrice : Number(it.price) || 0;
		const cur = it.currency || cartCurrency;
		const maxQ = it.stockAvailable != null ? it.stockAvailable : 999999;
		const lkey = lineKeyOfCartItem(it);
		const checked = selectedByKey[lkey] !== false;
		return (
			<Card key={lkey} className={it.unavailable ? 'opacity-70' : undefined}>
				<CardContent className="p-4 flex flex-col sm:flex-row justify-between gap-4">
					<div className="flex gap-3 flex-1 min-w-0">
						<div className="pt-0.5">
							<Checkbox
								checked={checked && !it.unavailable}
								disabled={!!it.unavailable}
								onCheckedChange={(v) =>
									setSelectedByKey((prev) => ({
										...prev,
										[lkey]: v === true,
									}))
								}
								aria-label={`Pilih ${it.name}`}
							/>
						</div>
						{it.thumbnail ? (
							<img src={thumb(it.thumbnail, 320)} alt="" loading="lazy" className="h-16 w-16 shrink-0 rounded-md object-cover bg-muted" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
						) : null}
						<div className="flex-1 min-w-0">
						<div className="font-medium break-words">
							{it.lineKind === 'bundle' || it.bundleId ? (
								<span className="text-xs rounded bg-primary/10 text-primary px-1.5 py-0.5 mr-1">
									Bundel
								</span>
							) : null}
							<span className={it.unavailable ? 'line-through text-muted-foreground' : undefined}>{it.name}</span>
							{it.variantLabel && (
								<span className="ml-1 text-sm font-normal text-muted-foreground">({it.variantLabel})</span>
							)}
						</div>
						{Array.isArray(it.components) && it.components.length > 0 && (
							<ul className="mt-1 text-xs text-muted-foreground list-disc list-inside">
								{it.components.map((c: any, ci: number) => (
									<li key={ci}>
										{c.qty * it.qty}× {c.name}
										{c.variantLabel ? ` (${c.variantLabel})` : ''}
									</li>
								))}
							</ul>
						)}
						{it.unavailable ? (
							<p className="mt-1 inline-block rounded bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">
								{UNAVAILABLE_TEXT[it.unavailable] || 'Tidak tersedia'}
							</p>
						) : (
							<>
								<div className="text-sm text-muted-foreground mt-1">
									{formatStoreMoney(unit, cur)} × {it.qty}
								</div>
								<div className="font-semibold text-primary mt-1">
									{formatStoreMoney(line, cur)}
								</div>
							</>
						)}
						</div>
					</div>
					<div className="flex items-center gap-2 shrink-0">
						{!it.unavailable && (
						<div className="flex items-center gap-1 border rounded-md p-1">
							<Button
								variant="ghost"
								size="icon"
								className="h-8 w-8"
								aria-label={`Kurangi ${it.name}`}
												onClick={() => setItemQty(it, it.qty - 1)}>
								<Minus className="h-4 w-4" />
							</Button>
							<span className="w-8 text-center text-sm tabular-nums">{it.qty}</span>
							<Button
								variant="ghost"
								size="icon"
								className="h-8 w-8"
								disabled={it.qty >= maxQ}
								aria-label={`Tambah ${it.name}`}
												onClick={() => setItemQty(it, it.qty + 1)}>
								<Plus className="h-4 w-4" />
							</Button>
						</div>
						)}
						<Button variant="ghost" size="icon" aria-label={`Hapus ${it.name}`} onClick={() => onRemove(it)}>
							<Trash2 className="h-4 w-4 text-destructive" />
						</Button>
					</div>
				</CardContent>
			</Card>
		);
	});
	const summary = (
		<Card>
			<CardHeader>
				<CardTitle className="text-lg">Ringkasan</CardTitle>
			</CardHeader>
			<CardContent className="space-y-2 text-sm">
				<p className="text-xs text-muted-foreground mb-2">
					Ringkasan untuk baris yang dicentang saja.
				</p>
				<div className="flex justify-between">
					<span>Subtotal</span>
					<span>{formatStoreMoney(selectedSummary.subtotal, cartCurrency)}</span>
				</div>
				{selectedSummary.taxEnabled && (
					<div className="flex justify-between">
						<span>Pajak ({selectedSummary.taxPercent}%)</span>
						<span>{formatStoreMoney(selectedSummary.tax, cartCurrency)}</span>
					</div>
				)}
				{fulfillment === 'delivery' && storeSettings?.shipping?.enabled && (
					<div className="flex justify-between text-muted-foreground">
						<span>Ongkos kirim (estimasi)</span>
						<span>
							{quotedShipping
								? formatStoreMoney(quotedShipping.cost, cartCurrency)
								: '—'}
						</span>
					</div>
				)}
				<div className="flex justify-between font-bold text-base pt-2 border-t">
					<span>Total</span>
					<span>{formatStoreMoney(selectedSummary.total, cartCurrency)}</span>
				</div>
			</CardContent>
		</Card>
	);

	return (
		<div className="min-h-screen flex flex-col bg-background">
			<Navbar activeSection="" scrollToSection={scrollToSection} />
			<main className={isNew ? 'ui-store mx-auto w-full max-w-7xl flex-1 px-4 pb-14 pt-5 sm:px-6 lg:px-8' : 'flex-1 max-w-5xl mx-auto px-4 py-8 w-full'}>
				<StorePublicHeaderRow
					items={[
						{ label: 'Beranda', href: '/' },
						{ label: storeLabel, href: prefix(storeBasePath) },
						{ label: 'Keranjang' },
					]}
				/>

				<h1 className={isNew ? 'mb-5 mt-5 text-3xl font-bold sm:text-[40px] sm:leading-tight' : 'text-2xl font-bold mb-6'}>Keranjang</h1>

				{isLoading ? (
					<ContentSkeleton variant="list" />
				) : !cart?.items?.length && isNew ? (
					<EmptyState
						title="Keranjang kosong"
						action={
							<Button asChild className="h-11 rounded-[10px] px-5">
								<Link href={prefix(storeBasePath)}>Lihat produk</Link>
							</Button>
						}
					/>
				) : !cart?.items?.length ? (
					<p className="text-muted-foreground">Keranjang kosong.</p>
				) : (
					<div className={isNew ? 'ui-cart' : undefined}>
					<div className="min-w-0 space-y-6">
						<div className="flex items-center gap-2 text-sm">
							<Checkbox
								id="cart-select-all"
								checked={allSelected}
								onCheckedChange={(v) => toggleAll(v === true)}
							/>
							<label htmlFor="cart-select-all" className="cursor-pointer select-none">
								Pilih semua untuk checkout
							</label>
						</div>
						{isNew ? <div className="ui-cart-items">{lines}</div> : lines}

						{isNew ? <div className="lg:hidden">{summary}</div> : summary}

						<Card>
							<CardHeader>
								<CardTitle className="text-lg">Checkout</CardTitle>
							</CardHeader>
							<CardContent className="space-y-4">
								<StoreBuyerPrompt onPrefill={prefillFromBuyer} />
								<div className="space-y-2">
									<Label htmlFor="cart-name">Nama</Label>
									<Input id="cart-name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
								</div>
								<div className="space-y-2">
									<Label htmlFor="cart-phone">Nomor WhatsApp</Label>
									<Input id="cart-phone" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
								</div>
								<StoreEmailField value={email} onChange={setEmail} enabled={!!storeSettings?.emailNotify} />
								<div className="space-y-2">
									<Label>Pengiriman</Label>
									<RadioGroup
										value={fulfillment}
										onValueChange={(v) => setFulfillment(v as 'pickup' | 'delivery')}
										className="flex gap-4">
										<div className="flex items-center gap-2">
											<RadioGroupItem value="pickup" id="pickup" />
											<Label htmlFor="pickup">Ambil di tempat</Label>
										</div>
										<div className="flex items-center gap-2">
											<RadioGroupItem value="delivery" id="delivery" />
											<Label htmlFor="delivery">Diantar</Label>
										</div>
									</RadioGroup>
								</div>
								{fulfillment === 'delivery' && (
									<div className="space-y-2">
										<Label htmlFor="cart-address">Alamat lengkap</Label>
										<Textarea id="cart-address" value={address} onChange={(e) => setAddress(e.target.value)} rows={3} />
										{(signedBuyer?.addresses?.length || 0) > 0 && (
											<div className="flex flex-wrap gap-1.5">
												{signedBuyer!.addresses.map((a) => (
													<Button key={a.id} type="button" size="sm" variant={address === a.address ? 'secondary' : 'outline'} className="h-7 text-xs" onClick={() => setAddress(a.address)}>
														{a.label || 'Alamat'}
														{a.isDefault ? ' · utama' : ''}
													</Button>
												))}
											</div>
										)}
									</div>
								)}
								{fulfillment === 'delivery' && storeSettings?.shipping?.enabled && (
									<div className="space-y-2">
										<Label htmlFor="cart-village">Kode kelurahan tujuan (10 digit)</Label>
										<Input
											id="cart-village"
											inputMode="numeric"
											placeholder="Dari peta wilayah Indonesia / admin toko"
											value={destVillage}
											onChange={(e) => setDestVillage(e.target.value.replace(/\D/g, '').slice(0, 10))}
										/>
										<p className="text-xs text-muted-foreground">
									Ongkir dihitung otomatis. Isi 10 digit kode desa/kelurahan tujuan.
										</p>
										<Button type="button" variant="secondary" size="sm" onClick={fetchQuote}>
											Hitung ulang ongkir
										</Button>
									</div>
								)}
								<StoreWaAdminPicker admins={adminOptions} value={waAdminId} onChange={setWaAdminId} />
								<StoreCheckoutPayment
									preview={payPreview}
									currency={cartCurrency}
									plan={effectivePlan}
									onPlanChange={setPaymentPlan}
									accepted={acceptPolicy}
									onAcceptedChange={setAcceptPolicy}
								/>
								<Button
									className="w-full"
									size="lg"
									disabled={
										checkoutMutation.isPending ||
										storeClosed ||
										!name.trim() ||
										!phone.trim() ||
										(email.trim() !== '' && !EMAIL_PATTERN.test(email.trim())) ||
										selectedItems.length === 0 ||
										(payOnWeb && !acceptPolicy)
									}
									onClick={() => {
										if (selectedItems.length === 0) {
											toast({
												title: 'Pilih minimal satu item',
												variant: 'destructive',
											});
											return;
										}
										if (fulfillment === 'delivery' && !address.trim()) {
											toast({
												title: 'Alamat wajib diisi',
												variant: 'destructive',
											});
											return;
										}
										if (
											fulfillment === 'delivery' &&
											storeSettings?.shipping?.enabled &&
											!/^\d{10}$/.test(destVillage.trim())
										) {
											toast({ title: 'Kode kelurahan 10 digit wajib', variant: 'destructive' });
											return;
										}
										if (needsAdminChoice(adminOptions, waAdminId)) {
											toast({ title: 'Pilih admin tujuan dulu', variant: 'destructive' });
											return;
										}
										checkoutMutation.mutate();
									}}>
									{checkoutMutation.isPending ? (
										<Loader2 className="h-4 w-4 animate-spin" />
									) : (
										payOnWeb ? (effectivePlan === 'dp' ? 'Buat pesanan & bayar DP' : 'Buat pesanan & bayar') : 'Checkout & WhatsApp'
									)}
								</Button>
							</CardContent>
						</Card>

						{myOrders.length > 0 && (
							<Card id="riwayat-pesanan">
								<CardHeader>
									<CardTitle className="text-lg">Riwayat pesanan (perangkat ini)</CardTitle>
								</CardHeader>
								<CardContent className="space-y-3 text-sm">
									<div className="flex items-center justify-between gap-2">
										<p className="text-muted-foreground text-xs">
											Tersimpan lewat cookie sesi — tanpa login.
										</p>
										<Button variant="link" size="sm" className="text-xs px-0 h-auto" asChild>
											<Link href={prefix(`${storeBasePath}/orders`)}>
												Lihat semua riwayat →
											</Link>
										</Button>
									</div>
									{myOrders.map((o: any) => {
										const orderCur =
											(Array.isArray(o.items) && o.items[0]?.currency) || cartCurrency;
										const token = o.invoiceAccessToken
											? `?inv=${encodeURIComponent(String(o.invoiceAccessToken))}`
											: '';
										const invoiceHref = prefix(
											`${storeBasePath}/order/${encodeURIComponent(o.orderNo)}${token}`,
										);
										return (
											<Link
												key={o._id || o.orderNo}
												href={invoiceHref}
												className="block border rounded-lg p-3 space-y-1 text-left hover:bg-muted/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
												<div className="flex justify-between gap-2 flex-wrap">
													<span className="font-medium">{o.orderNo}</span>
													<span className="text-muted-foreground">
														{o.createdAt
															? new Date(o.createdAt).toLocaleString('id-ID')
															: ''}
													</span>
												</div>
												<div className="text-muted-foreground">
													{formatStoreMoney(o.total ?? o.subtotal ?? 0, orderCur)} ·{' '}
													{storeOrderStatusLabel(String(o.status || ''))}
													{o.paymentStatus && o.paymentStatus !== 'unpaid' ? ` · ${STORE_PAYMENT_STATUS_LABEL[o.paymentStatus] || ''}` : ''}
													{o.paymentPlan === 'dp' && Number(o.balanceDue) > 0 ? ` · sisa ${formatStoreMoney(o.balanceDue, orderCur)}` : ''}
												</div>
												{Array.isArray(o.items) && o.items.length > 0 && (
													<ul className="list-disc list-inside text-xs text-muted-foreground">
														{o.items.map((li: any, i: number) => (
															<li key={i}>
																{li.name} × {li.qty}
															</li>
														))}
													</ul>
												)}
												<p className="text-xs text-primary pt-1">Lihat detail invoice →</p>
											</Link>
										);
									})}
								</CardContent>
							</Card>
						)}
					</div>
					{isNew ? <aside className="ui-cart-side hidden lg:block">{summary}</aside> : null}
					</div>
				)}
			</main>
			<Footer />
			<AIChat pageContext={{ path: `${storeBasePath}/cart`, permissions: [] }} />
		</div>
	);
}
