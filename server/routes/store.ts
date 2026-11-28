import { getBuyer, getBuyerId } from '../services/buyer-auth';
import crypto from 'crypto';
import mongoose from 'mongoose';
import { smartSearch } from '../../shared/smart-search';
import type { Request, Response, NextFunction } from 'express';
import { Router } from 'express';
import {
	channelGroupKey,
	channelTitle,
	channelsForProduct,
	computeOrderPaymentPlan,
	derivePaymentState,
	amountForKind,
	effectiveDpRule,
	normalizeDpSettingsInput,
	normalizePaymentChannelsInput,
	readDpSettings,
	STORE_PAYMENT_STATUS_LABEL,
	STORE_PAYMENT_STATUSES,
	type DpRule,
	type StorePaymentChannel,
} from '../../shared/store-payment';
import { EMAIL_RE, isStoreEmailConfigured, normalizeEmail, sendStoreEmail, type StoreEmailCtx, type StoreEmailKind } from '../services/store-email';
import { authenticate } from '../auth';
import * as mainDbModels from '../../db/mongodb';
import { mongoStorage } from '../mongo-storage';
import {
	effectiveProductCurrency,
	formatStoreMoney,
	normalizeProductCurrencyOverride,
	normalizeStoreCurrency,
} from '../../shared/store-currency';
import {
	capQtyByStock,
	getStoreStockAvailable,
	isStoreStockUnlimited,
	lineSubtotalForProduct,
	normalizePriceTiersInput,
} from '../../shared/store-pricing';
import {
	activeVariants,
	findVariant,
	hasVariants,
	normalizeVariantsInput,
	productAsVariant,
	variantLineKey,
	orderLineVariantText,
} from '../../shared/store-variants';
import {
	STORE_CLOSED_MESSAGE,
	activeStoreWaAdmins,
	normalizeStoreWaAdmins,
	normalizeWaDigits,
	toPublicWaAdmins,
	waGreeting,
	type StoreWaAdmin,
} from '../../shared/store-wa';
import {
	createPublicRateLimiter,
	storeCartRateLimiter,
	storeChatRateLimiter,
	storeCheckoutRateLimiter,
	storeOrderActionRateLimiter,
	storeProofUploadRateLimiter,
	storeShippingQuoteRateLimiter,
} from '../middleware/public-rate-limit';
import { sanitizeRichHtml } from '../utils/input-sanitize';
import {
	computeDiscountedSubtotal,
	computeDiscountedBundleSubtotal,
	isPreOrderOrderable,
	isPreOrderInWindow,
	shouldSkipStockDecrementForPreOrder,
	parseCartLinesFromBody,
	normalizeBundleSelections,
	type CartLineInput,
	ensureCartLineKey,
	totalShippingWeightGrams,
	resolveOriginVillageForLines,
	resolveShippingForCheckout,
	type StoreCampaignLike,
} from './store-logic';
import {
	uploadMiddleware,
	uploadStoreProductImage,
	processStorePaymentProof,
	paymentProofUploadMiddleware,
	tenantCtxFromReq,
	deleteFile,
	reviewMediaMiddleware,
	uploadStoreReviewMedia,
	classifyReviewMedia,
	REVIEW_MEDIA_LIMITS,
} from '../upload';
import { fetchShippingCost, type ShippingCourierOption } from '../services/shipping-api-co-id';
import { regionalFetch } from '../services/regional-api-co-id';

const router = Router();

const COOKIE_NAME = 'hmps_store_session';
const SESSION_PEPPER = process.env.STORE_SESSION_PEPPER || 'hmps-store-session-pepper';
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function resolveModels(req: Request) {
	if ((req as any).tenantModels) return (req as any).tenantModels;
	// Import statis: `require` tidak ada di mode dev (tsx/ESM), hanya jalan di bundle esbuild
	return mainDbModels;
}

function hashSessionKey(secret: string): string {
	return crypto.createHmac('sha256', SESSION_PEPPER).update(secret).digest('hex');
}

/** Isi sortOrder dari createdAt untuk dokumen lama (idempoten). */
async function ensureProductSortOrderBackfill(StoreProduct: any) {
	try {
		await StoreProduct.updateMany(
			{ $or: [{ sortOrder: { $exists: false } }, { sortOrder: null }] },
			[{ $set: { sortOrder: { $toLong: '$createdAt' } } }],
		);
	} catch (e) {
		console.error('sortOrder backfill', e);
	}
}

function stripInvoiceTokenFromOrder(order: any) {
	if (!order || typeof order !== 'object') return order;
	const { invoiceAccessToken: _t, ...rest } = order;
	return rest;
}

async function getEffectivePermissions(req: Request): Promise<string[]> {
	if (!req.user) return [];
	if (req.isTenantRequest && req.tenantModels) {
		const { createTenantStorage } = await import('../tenant-storage');
		return createTenantStorage(req.tenantModels).getUserPermissions(String(req.user._id));
	}
	return mongoStorage.getUserPermissions(String(req.user._id));
}

// ── Notifikasi admin toko (in-app + web push) ──
// Penerima: user dengan permission toko.manage. Daftar di-cache 5 menit per situs/komunitas.
const storeAdminCache = new Map<string, { ids: string[]; at: number }>();

async function storeAdminUserIds(req: Request): Promise<string[]> {
	const key = String((req as any).tenantDbName || 'main');
	const hit = storeAdminCache.get(key);
	if (hit && Date.now() - hit.at < 5 * 60 * 1000) return hit.ids;
	const isTenant = !!(req.isTenantRequest && req.tenantModels);
	const UserModel: any = isTenant ? req.tenantModels!.User : resolveModels(req).User;
	const users: any[] = await UserModel.find({}).select('_id').limit(500).lean();
	const tenantStorage = isTenant ? (await import('../tenant-storage')).createTenantStorage(req.tenantModels!) : null;
	const ids: string[] = [];
	for (const u of users) {
		const uid = String(u._id);
		const perms: string[] = tenantStorage ? await tenantStorage.getUserPermissions(uid) : await mongoStorage.getUserPermissions(uid);
		if (perms.includes('toko.manage')) ids.push(uid);
	}
	storeAdminCache.set(key, { ids, at: Date.now() });
	return ids;
}

/** Kirim notifikasi ke semua admin toko. Tidak pernah melempar error (tidak menghambat pembeli). */
/** Hari batas bayar sebelum pesanan belum-dibayar dibatalkan otomatis (0 = nonaktif). */
function autoCancelDays(settings: any): number {
	const d = Number(settings?.unpaidAutoCancelDays);
	return Number.isFinite(d) ? Math.max(0, Math.min(30, Math.floor(d))) : 3;
}

/** Pesanan memakai alur bayar di web (kanal bayar tercatat saat checkout). */
const usesWebPayment = (o: any) => Array.isArray(o?.paymentChannelsSnapshot) && o.paymentChannelsSnapshot.length > 0;

/** Batas bayar (ISO) bila pesanan masih belum dibayar dan auto-batal aktif. */
function payBeforeFor(o: any, settings: any): string | null {
	const days = autoCancelDays(settings);
	if (!days || !usesWebPayment(o)) return null;
	if (!['unpaid', 'rejected'].includes(String(o.paymentStatus || 'unpaid'))) return null;
	if (['cancelled', 'completed', 'shipped'].includes(String(o.status))) return null;
	return new Date(new Date(o.createdAt).getTime() + days * 86_400_000).toISOString();
}

/** URL dasar situs (aman dipakai juga dari cron yang tidak punya request nyata). */
function safeBaseUrl(req: any): string {
	if (typeof req?.get === 'function') return publicBaseUrl(req as Request);
	const slug = String(req?.tenantSlug || '');
	return `https://himatif-encoder.com${slug ? `/${slug}` : ''}`;
}

/**
 * Kirim email ke pembeli (bila mengisi email & pengaturan aktif). Tidak pernah menghambat respons.
 * `dedupeKey` mencegah pengiriman ganda untuk pengingat otomatis.
 */
/** Kabar yang cukup dikirim SEKALI per pesanan (mis. status Dikonfirmasi) — tidak diulang bila status bolak-balik. */
const ONCE_EMAIL_KINDS = new Set<StoreEmailKind>(['order_created', 'status_confirmed', 'status_preorder', 'status_paid', 'status_shipped', 'status_completed', 'cancelled']);
const EMAIL_SEND_ATTEMPTS = 3;

/** Judul notifikasi web push pembeli per jenis kabar pesanan. */
const BUYER_PUSH_TITLE: Partial<Record<StoreEmailKind, string>> = {
	order_created: 'Pesanan diterima',
	proof_received: 'Bukti bayar diterima',
	payment_verified: 'Pembayaran terverifikasi',
	payment_rejected: 'Bukti bayar ditolak',
	status_confirmed: 'Pesanan dikonfirmasi',
	status_preorder: 'Pesanan masuk pre-order',
	status_paid: 'Pesanan lunas',
	status_shipped: 'Pesanan dikirim',
	status_completed: 'Pesanan selesai',
	cancelled: 'Pesanan dibatalkan',
	remind_cancel: 'Segera bayar pesananmu',
	remind_settle: 'Pengingat pelunasan',
	cancel_requested: 'Permintaan pembatalan dikirim',
};

/** Web push ke perangkat akun pembeli (selain email). Mengikuti preferensi perangkat & akun. */
function pushBuyerOrder(req: any, o: any, kind: StoreEmailKind) {
	const title = BUYER_PUSH_TITLE[kind];
	if (!title || !o?.buyerId) return;
	void (async () => {
		try {
			const acc: any = await (mainDbModels as any).Customer.findById(o.buyerId).select('notifyPrefs').lean();
			if (String(kind).startsWith('status_') && acc?.notifyPrefs?.orderStatus === false) return;
			if (String(kind).startsWith('remind_') && acc?.notifyPrefs?.paymentReminders === false) return;
			const settings: any = await ensureSettings(req);
			const storePath = normalizeStorePath(settings?.navbarPath);
			const { dispatchIdentityPush } = await import('../services/notification-orchestrator');
			await dispatchIdentityPush({ customerId: String(o.buyerId) }, 'store_order_buyer', {
				title: `${title} · ${o.orderNo}`,
				description: `Encoder Store — ketuk untuk melihat detail pesanan.`,
				actionUrl: `${storePath}/order/${encodeURIComponent(o.orderNo)}`,
				tag: `order-${o.orderNo}`,
			});
		} catch (err) {
			console.warn('[store] push pembeli gagal:', (err as Error)?.message);
		}
	})();
}

function sendBuyerEmail(req: any, orderNo: string, kind: StoreEmailKind, extra: Partial<StoreEmailCtx> = {}, dedupeKey?: string) {
	void (async () => {
		try {
			const { StoreOrder } = resolveModels(req);
			const o: any = await StoreOrder.findOne({ orderNo }).lean();
			// Web push ke akun pembeli tetap dikirim walau pesanan tanpa email
			if (o && !(dedupeKey && (o.emailLog || []).some((e: any) => e.key === dedupeKey))) pushBuyerOrder(req, o, kind);
			if (!o || !EMAIL_RE.test(normalizeEmail(o.customerEmail))) return;
			const settings: any = await ensureSettings(req);
			if (settings?.notifyBuyerEmail === false) return;
			// Preferensi akun pembeli: kabar status & pengingat bisa dimatikan (email transaksi inti tetap dikirim)
			if (o.buyerId && (String(kind).startsWith('status_') || String(kind).startsWith('remind_'))) {
				const acc: any = await (mainDbModels as any).Customer.findById(o.buyerId).select('notifyPrefs').lean();
				if (String(kind).startsWith('status_') && acc?.notifyPrefs?.orderStatus === false) return;
				if (String(kind).startsWith('remind_') && acc?.notifyPrefs?.paymentReminders === false) return;
			}
			// Kunci log: sekali-kirim untuk kabar status; pengingat memakai kunci yang diberikan pemanggil.
			const onceKey = dedupeKey || (ONCE_EMAIL_KINDS.has(kind) ? `once:${kind}` : '');
			if (onceKey && (o.emailLog || []).some((e: any) => e.key === onceKey)) return;
			const base = safeBaseUrl(req);
			const storePath = normalizeStorePath(settings?.navbarPath);
			const pre = (o.items || []).map((i: any) => i?.preOrderSnapshot?.estimatedReadyAt).filter(Boolean).sort();
			const ctx: StoreEmailCtx = {
				storeName: String(settings?.navbarLabel || 'Toko'),
				invoiceUrl: `${base}${storePath}/order/${encodeURIComponent(o.orderNo)}?inv=${encodeURIComponent(o.invoiceAccessToken || '')}`,
				storeUrl: `${base}${storePath}`,
				currency: normalizeStoreCurrency(settings?.defaultCurrency),
				payOnWeb: usesWebPayment(o),
				payBefore: payBeforeFor(o, settings),
				estimatedReadyAt: pre[0] ? new Date(pre[0]).toISOString() : null,
				...extra,
			};
			// Coba beberapa kali (SMTP kadang menolak sesaat); jangan tandai terkirim bila semuanya gagal.
			let ok = false;
			for (let attempt = 1; attempt <= EMAIL_SEND_ATTEMPTS && !ok; attempt++) {
				ok = await sendStoreEmail(kind, o, ctx);
				if (!ok && attempt < EMAIL_SEND_ATTEMPTS) await new Promise((r) => setTimeout(r, attempt * 4000));
			}
			// Catat hasilnya (terkirim / gagal) supaya bisa dilacak; kunci sukses = kunci dedupe.
			const logKey = ok ? onceKey || `sent:${kind}` : `failed:${kind}`;
			await StoreOrder.updateOne({ orderNo }, { $push: { emailLog: { key: logKey, at: new Date() } } });
		} catch (e) {
			console.error('sendBuyerEmail:', e);
		}
	})();
}

function notifyStoreAdmins(
	req: Request,
	eventType: 'store_order' | 'store_chat',
	payload: { title: string; description: string; actionUrl: string; tag: string },
) {
	void (async () => {
		try {
			const ids = await storeAdminUserIds(req);
			if (!ids.length) return;
			const { dispatchNotification } = await import('../services/notification-orchestrator');
			const tenantSlug = String((req as any).tenantSlug || '');
			const NotifModel = req.isTenantRequest && req.tenantModels ? (req.tenantModels as any).UserNotification : undefined;
			for (const userId of ids) {
				await dispatchNotification(
					eventType,
					{ userId: ids[0], name: 'Toko' },
					{ userId, tenantSlug },
					{ ...payload, actionUrl: tenantSlug ? `/${tenantSlug}${payload.actionUrl}` : payload.actionUrl, entityType: 'store' },
					{ NotifModel, skipEmail: true },
				);
			}
		} catch (e) {
			console.error('notifyStoreAdmins:', e);
		}
	})();
}

function hasPerm(perms: string[], p: string) {
	return perms.includes(p);
}

async function canAccessStoreDashboard(req: Request): Promise<boolean> {
	const perms = await getEffectivePermissions(req);
	if (hasPerm(perms, 'toko.view') || hasPerm(perms, 'toko.manage')) return true;
	const { StoreProductShare } = resolveModels(req);
	const n = await StoreProductShare.countDocuments({ targetUserId: req.user!._id });
	return n > 0;
}

async function requireStoreDashboard(req: Request, res: Response, next: NextFunction) {
	if (!req.user) return res.status(401).json({ message: 'Authentication required' });
	try {
		if (await canAccessStoreDashboard(req)) return next();
	} catch (e) {
		console.error(e);
	}
	return res.status(403).json({ message: 'Akses toko ditolak' });
}

/** Pelanggan: lihat = toko.customers.view atau toko.manage; kelola = toko.customers.manage. */
async function requireCustomersView(req: Request, res: Response, next: NextFunction) {
	if (!req.user) return res.status(401).json({ message: 'Authentication required' });
	const perms = await getEffectivePermissions(req);
	if (hasPerm(perms, 'toko.customers.view') || hasPerm(perms, 'toko.customers.manage') || hasPerm(perms, 'toko.manage')) return next();
	return res.status(403).json({ message: 'Perlu permission toko.customers.view' });
}

async function requireTokoManage(req: Request, res: Response, next: NextFunction) {
	if (!req.user) return res.status(401).json({ message: 'Authentication required' });
	const perms = await getEffectivePermissions(req);
	if (hasPerm(perms, 'toko.manage')) return next();
	return res.status(403).json({ message: 'Perlu permission toko.manage' });
}

async function canEditProduct(req: Request, product: any): Promise<boolean> {
	const perms = await getEffectivePermissions(req);
	if (hasPerm(perms, 'toko.manage')) return true;
	const uid = String(req.user!._id);
	if (String(product.authorId) === uid) {
		return hasPerm(perms, 'toko.view') || hasPerm(perms, 'toko.manage');
	}
	const { StoreProductShare } = resolveModels(req);
	const sh = await StoreProductShare.findOne({
		productId: product._id,
		targetUserId: req.user!._id,
		accessLevel: 'edit',
	}).lean();
	return !!sh;
}

async function canViewProductAdmin(req: Request, product: any): Promise<boolean> {
	if (await canEditProduct(req, product)) return true;
	const perms = await getEffectivePermissions(req);
	if (hasPerm(perms, 'toko.manage')) return true;
	if (hasPerm(perms, 'toko.view')) return true;
	const { StoreProductShare } = resolveModels(req);
	const sh = await StoreProductShare.findOne({
		productId: product._id,
		targetUserId: req.user!._id,
	}).lean();
	return !!sh;
}

function slugify(text: string): string {
	const s = String(text || '')
		.toLowerCase()
		.trim()
		.replace(/[^\w\s-]/g, '')
		.replace(/[\s_-]+/g, '-')
		.replace(/^-+|-+$/g, '');
	return s || 'produk';
}

/** Body API: angka ≥ 0 = stok terbatas; kosong / < 0 = tak terbatas */
function parseProductStock(body: any): number {
	if (body?.stock === undefined || body?.stock === null || body?.stock === '') return -1;
	const n = Number(body.stock);
	if (!Number.isFinite(n)) return -1;
	if (n < 0) return -1;
	return Math.floor(n);
}

/** undefined = jangan ubah; null = hapus kategori */
async function resolveCategoryIdForWrite(
	StoreProductCategory: any,
	raw: unknown,
): Promise<mongoose.Types.ObjectId | null | undefined> {
	if (raw === undefined) return undefined;
	if (raw === null || raw === '') return null;
	const id = String(raw).trim();
	if (!mongoose.Types.ObjectId.isValid(id)) return null;
	const doc = await StoreProductCategory.findById(id).select('_id').lean();
	if (!doc) return null;
	return doc._id as mongoose.Types.ObjectId;
}

/**
 * Pilih admin WA untuk pesanan. `adminId` dari pembeli hanya dipakai bila termasuk admin aktif.
 * Hasil: admin terpilih, atau error `STORE_CLOSED` (0 aktif) / `CHOOSE_ADMIN` (>1 aktif, belum pilih).
 */
function pickStoreWaAdmin(
	settings: any,
	product: any | undefined,
	adminId: unknown,
):
	| { ok: true; admin: StoreWaAdmin }
	| { ok: false; status: number; body: Record<string, unknown> } {
	const list = activeStoreWaAdmins(settings, product);
	if (!list.length) {
		return {
			ok: false,
			status: 409,
			body: { message: STORE_CLOSED_MESSAGE, error: { code: 'STORE_CLOSED' } },
		};
	}
	if (list.length === 1) return { ok: true, admin: list[0] };
	const chosen = list.find((a) => a.id === String(adminId || ''));
	if (chosen) return { ok: true, admin: chosen };
	return {
		ok: false,
		status: 409,
		body: {
			message: 'Pilih admin tujuan',
			error: { code: 'CHOOSE_ADMIN' },
			admins: toPublicWaAdmins(list),
		},
	};
}

function applyTemplate(tpl: string, vars: Record<string, string>): string {
	let out = tpl || '';
	for (const [k, v] of Object.entries(vars)) {
		out = out.split(`{{${k}}}`).join(v);
	}
	return out;
}

function publicBaseUrl(req: Request): string {
	const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'https';
	const host = req.get('host') || 'localhost';
	const tenant = (req as any).tenantSlug as string | undefined;
	const path = tenant ? `/${tenant}` : '';
	return `${proto}://${host}${path}`;
}

function defaultLayoutBlocks() {
	return [
		{
			id: 'hero',
			type: 'hero',
			visible: true,
			order: 0,
			props: { title: 'Toko', subtitle: 'Katalog produk kami' },
		},
		{
			id: 'grid',
			type: 'product_grid',
			visible: true,
			order: 1,
			props: {},
		},
	];
}

function normalizeStorePath(pathValue: unknown): string {
	const raw = String(pathValue || '/toko').trim();
	if (!raw) return '/toko';
	const withSlash = raw.startsWith('/') ? raw : `/${raw}`;
	const compact = withSlash.replace(/\/{2,}/g, '/');
	if (compact === '/') return '/toko';
	return compact.endsWith('/') ? compact.slice(0, -1) : compact;
}

async function ensureSettings(req: Request) {
	const { StoreSettings } = resolveModels(req);
	let doc = await StoreSettings.findOne({ key: 'default' }).lean();
	if (!doc) {
		await StoreSettings.create({
			key: 'default',
			layoutBlocks: defaultLayoutBlocks(),
		});
		doc = await StoreSettings.findOne({ key: 'default' }).lean();
	}
	return doc;
}

async function listActiveCampaigns(req: Request): Promise<StoreCampaignLike[]> {
	const { StoreDiscountCampaign } = resolveModels(req);
	return (await StoreDiscountCampaign.find({ isActive: true }).sort({ priority: -1 }).lean()) as StoreCampaignLike[];
}

function normalizeStoreShippingInDoc(s: any) {
	if (!s || typeof s !== 'object') {
		return {
			enabled: false,
			globalOriginVillageCode: '',
			defaultWeightGrams: 1000,
			defaultCouriers: [] as string[],
		};
	}
	const d = s.shipping;
	if (!d || typeof d !== 'object') {
		return {
			enabled: false,
			globalOriginVillageCode: '',
			defaultWeightGrams: 1000,
			defaultCouriers: [] as string[],
		};
	}
	return {
		enabled: !!d.enabled,
		globalOriginVillageCode: String(d.globalOriginVillageCode || '').trim(),
		defaultWeightGrams: Math.max(1, Math.floor(Number(d.defaultWeightGrams) || 1000)),
		defaultCouriers: Array.isArray(d.defaultCouriers) ? d.defaultCouriers.map((x: any) => String(x)) : [],
	};
}

function parseProductDiscountFromBody(body: any): any {
	if (!body || !body.discountOverride || typeof body.discountOverride !== 'object') return undefined;
	return body.discountOverride;
}

function maxProductOrderQty(p: any, now: Date): number {
	if (!isPreOrderOrderable(p, now)) return 0;
	const preWin =
		p.isPreOrder &&
		isPreOrderInWindow(
			{
				isPreOrder: true,
				preOrderOpenAt: p.preOrderOpenAt,
				preOrderCloseAt: p.preOrderCloseAt,
			},
			now,
		);
	if (preWin) {
		if (isStoreStockUnlimited(p.stock)) return 9999;
		const a = getStoreStockAvailable(p.stock);
		if (a === null) return 9999;
		if (a === 0) return 99;
		return a;
	}
	if (isStoreStockUnlimited(p.stock)) return 9999;
	return getStoreStockAvailable(p.stock) ?? 0;
}

/**
 * Mesin bundling.
 *
 * Isi paket punya 2 mode untuk produk bervarian:
 *  - tetap  : `variantId` dipilih admin (mis. Hoodie ukuran M);
 *  - pilih  : `variantChoice=true`, pembeli memilih varian saat menambah paket ("semua ukuran").
 * Harga paket tetap `bundlePrice`; bila `addVariantPriceDiff` aktif, varian pilihan yang lebih mahal dari
 * harga dasar produk menambah selisihnya (× qty isi) ke harga paket.
 * Pilihan pembeli disimpan di baris keranjang sebagai `selections: [{ itemIndex, variantId }]`.
 */
type BundleSelection = { itemIndex: number; variantId: string };

/** Kunci baris keranjang: paket tanpa pilihan `b:<id>`, dengan pilihan `b:<id>:0=vm|2=vs`. */
function bundleLineKey(bundleId: unknown, sels: BundleSelection[]): string {
	if (!sels.length) return `b:${bundleId}`;
	const k = [...sels]
		.sort((a, b) => a.itemIndex - b.itemIndex)
		.map((s) => `${s.itemIndex}=${s.variantId}`)
		.join('|');
	return `b:${bundleId}:${k}`;
}

function bundleItemProblem(p: any, variantId: string, choose = false): string | null {
	if (!p || !p.published) return 'Isi bundling tidak valid (produk hilang atau belum terbit)';
	if (choose) {
		if (!activeVariants(p).length) return `Isi bundling "${p.name}" belum punya varian untuk dipilih`;
		return null;
	}
	if (hasVariants(p)) {
		if (!variantId) return `Bundling belum lengkap: pilih varian untuk ${p.name}`;
		if (!findVariant(p, variantId)) return `Varian ${p.name} pada bundling sudah tidak tersedia`;
	}
	return null;
}

type ResolvedBundleComponent = { index: number; item: any; product: any; variant: any | null; qty: number; choose: boolean };

/**
 * Terapkan pilihan pembeli ke isi paket. Gagal dengan pesan jelas bila ada isi tidak valid atau
 * pilihan varian kurang/salah. `extra` = tambahan harga dari selisih varian (bila diaktifkan).
 */
async function resolveBundleComponents(
	StoreProduct: any,
	b: any,
	selections: BundleSelection[],
): Promise<{ ok: true; comps: ResolvedBundleComponent[]; extra: number } | { ok: false; message: string; code: string }> {
	const comps: ResolvedBundleComponent[] = [];
	let extra = 0;
	const items: any[] = b.items || [];
	for (let i = 0; i < items.length; i++) {
		const it = items[i];
		const p: any = await StoreProduct.findById(it.productId).lean();
		const choose = !!it.variantChoice;
		const problem = bundleItemProblem(p, String(it.variantId || ''), choose);
		if (problem) return { ok: false, message: problem, code: 'BUNDLE_INVALID' };
		const qty = Math.max(1, Math.floor(Number(it.qty) || 1));
		let variant: any = null;
		if (choose) {
			const sel = selections.find((s) => s.itemIndex === i);
			if (!sel) return { ok: false, message: `Pilih ${p.variantGroupName || 'varian'} untuk ${p.name}`, code: 'BUNDLE_SELECTION_REQUIRED' };
			variant = findVariant(p, sel.variantId);
			if (!variant) return { ok: false, message: `${p.variantGroupName || 'Varian'} ${p.name} yang dipilih tidak tersedia`, code: 'BUNDLE_SELECTION_INVALID' };
			if (b.addVariantPriceDiff) {
				const eff = Number(productAsVariant(p, variant).price) || 0;
				extra += Math.max(0, eff - (Number(p.price) || 0)) * qty;
			}
		} else {
			variant = findVariant(p, it.variantId);
		}
		comps.push({ index: i, item: it, product: p, variant, qty, choose });
	}
	return { ok: true, comps, extra };
}

/** Kapasitas paket dari stok; untuk isi "pilih" tanpa pilihan dipakai varian dengan kapasitas terbesar. */
async function maxBundleQty(req: Request, b: any, now: Date, selections: BundleSelection[] = []): Promise<number> {
	const { StoreProduct } = resolveModels(req);
	let m = 9999;
	const items: any[] = b.items || [];
	for (let i = 0; i < items.length; i++) {
		const it = items[i];
		const p0: any = await StoreProduct.findById(it.productId).lean();
		if (!p0 || !p0.published) return 0;
		const need = Math.max(1, Math.floor(Number(it.qty) || 1));
		const capOf = (v: any) => Math.floor(maxProductOrderQty(productAsVariant(p0 as any, v), now) / need);
		if (it.variantChoice) {
			const sel = selections.find((s) => s.itemIndex === i);
			const vs = sel ? [findVariant(p0, sel.variantId)].filter(Boolean) : activeVariants(p0);
			if (!vs.length) return 0;
			m = Math.min(m, Math.max(...vs.map((v: any) => capOf(v))));
		} else {
			m = Math.min(m, capOf(findVariant(p0, it.variantId)));
		}
	}
	return m;
}

/** Thumbnail bundling: kosong, hasil upload toko (/uploads/...), atau URL https. */
function safeBundleThumb(v: unknown): string {
	const s = String(v || '').trim().slice(0, 500);
	return s.startsWith('/uploads/') || s.startsWith('/attached_assets/') || /^https:\/\//i.test(s) ? s : '';
}

/**
 * Rincian isi bundling untuk tampilan publik: komponen (nama, varian/pilihan, qty, foto), harga normal bila
 * dibeli satuan, hemat, ketersediaan. Isi mode "pilih" membawa `choices` (varian + stok + selisih harga).
 */
async function describeBundle(req: Request, b: any, now: Date) {
	const { StoreProduct } = resolveModels(req);
	const components: any[] = [];
	let normalTotal = 0;
	let available = true;
	let needsChoice = false;
	const items: any[] = b.items || [];
	for (let i = 0; i < items.length; i++) {
		const it = items[i];
		const p0: any = await StoreProduct.findById(it.productId).lean();
		const choose = !!it.variantChoice;
		if (bundleItemProblem(p0, String(it.variantId || ''), choose)) {
			available = false;
			continue;
		}
		const qty = Math.max(1, Math.floor(Number(it.qty) || 1));
		const need = qty;
		const base = Number(p0.price) || 0;
		normalTotal += base * qty;
		if (choose) {
			needsChoice = true;
			const choices = activeVariants(p0).map((v: any) => {
				const eff = Number(productAsVariant(p0, v).price) || 0;
				const cap = Math.floor(maxProductOrderQty(productAsVariant(p0, v), now) / need);
				return {
					id: v.id,
					label: v.label,
					available: cap > 0,
					priceDiff: b.addVariantPriceDiff ? Math.max(0, eff - base) * qty : 0,
					thumbnail: v.thumbnail || '',
				};
			});
			if (!choices.some((c) => c.available)) available = false;
			components.push({
				itemIndex: i,
				productId: String(p0._id),
				slug: p0.slug,
				name: p0.name,
				variantLabel: '',
				qty,
				unitPrice: base,
				thumbnail: p0.thumbnail || '',
				choose: true,
				groupName: p0.variantGroupName || 'Varian',
				choices,
			});
		} else {
			const v = findVariant(p0, it.variantId);
			const p = productAsVariant(p0, v);
			normalTotal += (Number(p.price) || 0) * qty - base * qty;
			components.push({
				itemIndex: i,
				productId: String(p0._id),
				slug: p0.slug,
				name: p0.name,
				variantLabel: v?.label || '',
				qty,
				unitPrice: Number(p.price) || 0,
				thumbnail: v?.thumbnail || p0.thumbnail || '',
				choose: false,
			});
		}
	}
	const cap = available ? await maxBundleQty(req, b, now) : 0;
	const price = Number(b.bundlePrice) || 0;
	return {
		components,
		normalTotal,
		saving: Math.max(0, normalTotal - price),
		available: available && cap > 0,
		maxQty: cap,
		needsChoice,
		addVariantPriceDiff: !!b.addVariantPriceDiff,
	};
}

/**
 * Ambil / kembalikan stok produk atau varian. Stok -1 = tak terbatas (tidak diubah).
 * Varian disimpan di `variants[]` produk, jadi update memakai operator posisi `$`.
 */
async function takeStock(StoreProduct: any, productId: any, variantId: string, qty: number): Promise<'ok' | 'unlimited' | 'short'> {
	const pdoc: any = await StoreProduct.findById(productId).lean();
	if (!pdoc) return 'short';
	if (variantId) {
		const v = (pdoc.variants || []).find((x: any) => x.id === variantId);
		if (!v) return 'short';
		if (isStoreStockUnlimited(v.stock)) return 'unlimited';
		const r = await StoreProduct.updateOne(
			{ _id: productId, variants: { $elemMatch: { id: variantId, stock: { $gte: qty } } } },
			{ $inc: { 'variants.$.stock': -qty } },
		);
		return r.modifiedCount === 1 ? 'ok' : 'short';
	}
	if (isStoreStockUnlimited(pdoc.stock)) return 'unlimited';
	const r = await StoreProduct.updateOne({ _id: productId, stock: { $gte: qty } }, { $inc: { stock: -qty } });
	return r.modifiedCount === 1 ? 'ok' : 'short';
}

async function giveStock(StoreProduct: any, productId: any, variantId: string, qty: number) {
	if (variantId) {
		await StoreProduct.updateOne(
			{ _id: productId, variants: { $elemMatch: { id: variantId, stock: { $gte: 0 } } } },
			{ $inc: { 'variants.$.stock': qty } },
		);
		return;
	}
	await StoreProduct.updateOne({ _id: productId, stock: { $gte: 0 } }, { $inc: { stock: qty } });
}

function mergeStockOpsByProduct(ops: { id: any; variantId?: string; qty: number; skip: boolean }[]) {
	const m = new Map<string, { id: any; variantId?: string; qty: number; skip: boolean }>();
	for (const o of ops) {
		const k = `${o.id}:${o.variantId || ''}`;
		const ex = m.get(k);
		if (ex) {
			ex.qty += o.qty;
			ex.skip = ex.skip && o.skip;
		} else {
			m.set(k, { id: o.id, variantId: o.variantId || '', qty: o.qty, skip: o.skip });
		}
	}
	return Array.from(m.values());
}

/** Kanal bayar + DP per produk (shared/store-payment.ts) */
const PRODUCT_PAYMENT_KEYS = ['paymentChannelMode', 'paymentChannelIds', 'dpMode', 'dpPercent', 'dpAmount', 'dpSettleBy'];
function parseProductPaymentFromBody(body: any) {
	const dpMode = ['percent', 'amount', 'full'].includes(body.dpMode) ? body.dpMode : 'default';
	const settle = body.dpSettleBy ? new Date(String(body.dpSettleBy)) : null;
	return {
		paymentChannelMode: body.paymentChannelMode === 'custom' ? 'custom' : 'global',
		paymentChannelIds: Array.isArray(body.paymentChannelIds)
			? Array.from(new Set(body.paymentChannelIds.map((x: unknown) => String(x).slice(0, 40)))).slice(0, 20)
			: [],
		dpMode,
		dpPercent: dpMode === 'percent' ? Math.min(99, Math.max(1, Math.round(Number(body.dpPercent) || 30))) : 0,
		dpAmount: dpMode === 'amount' ? Math.max(0, Math.round(Number(body.dpAmount) || 0)) : 0,
		dpSettleBy: settle && !Number.isNaN(settle.getTime()) ? settle : null,
	};
}

function parsePreOrderFromBody(body: any) {
	return {
		isPreOrder: body.isPreOrder === true,
		preOrderOpenAt: body.preOrderOpenAt ? new Date(String(body.preOrderOpenAt)) : null,
		preOrderCloseAt: body.preOrderCloseAt ? new Date(String(body.preOrderCloseAt)) : null,
		estimatedReadyAt: body.estimatedReadyAt ? new Date(String(body.estimatedReadyAt)) : null,
		preOrderDiscountPercent: Math.min(100, Math.max(0, Number(body.preOrderDiscountPercent) || 0)),
		preOrderAllowAfterClose: body.preOrderAllowAfterClose === true,
		preOrderTimeline: Array.isArray(body.preOrderTimeline)
			? body.preOrderTimeline
					.filter((r: any) => r && typeof r === 'object')
					.map((r: any) => ({
						key: String(r.key || ''),
						label: String(r.label || ''),
						at: r.at ? new Date(String(r.at)) : null,
						note: String(r.note || ''),
					}))
					.slice(0, 20)
			: [],
	};
}

async function getOrCreateGuestSession(req: Request, res: Response) {
	const { GuestStoreSession } = resolveModels(req);
	let token = req.cookies?.[COOKIE_NAME] as string | undefined;
	let needSetCookie = false;
	if (!token || token.length < 16) {
		token = crypto.randomBytes(32).toString('hex');
		needSetCookie = true;
	}
	const sessionKeyHash = hashSessionKey(token);
	const now = new Date();
	const expireAt = new Date(now.getTime() + SEVEN_DAYS_MS);

	let doc = await GuestStoreSession.findOne({ sessionKeyHash }).exec();
	if (!doc) {
		doc = await GuestStoreSession.create({
			sessionKeyHash,
			cartItems: [],
			checkoutDraft: {},
			expireAt,
		});
	} else {
		doc.expireAt = expireAt;
		doc.updatedAt = now;
		await doc.save();
	}

	if (needSetCookie) {
		res.cookie(COOKIE_NAME, token, {
			httpOnly: true,
			sameSite: 'lax',
			maxAge: SEVEN_DAYS_MS,
			secure: process.env.NODE_ENV === 'production',
		});
	}

	return { doc, sessionKeyHash, rawToken: token };
}

function validateVideo(url: string): { ok: boolean; type: '' | 'youtube' | 'gdrive' | 'public' } {
	if (!url || !String(url).trim()) return { ok: true, type: '' };
	const u = url.trim();
	if (/youtube\.com|youtu\.be/i.test(u)) return { ok: true, type: 'youtube' };
	if (/drive\.google\.com/i.test(u)) return { ok: true, type: 'gdrive' };
	if (/^https?:\/\//i.test(u) && /\.(mp4|webm|ogg|mov)(?:$|[?#])/i.test(u)) {
		return { ok: true, type: 'public' };
	}
	return { ok: false, type: '' };
}

function stripHtml(s: string): string {
	return String(s || '')
		.replace(/<[^>]+>/g, ' ')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, 220);
}

function normalizeUrlString(v: unknown): string {
	return String(v || '').trim();
}

function sanitizeDriveFileId(v: unknown): string {
	const raw = String(v || '').trim();
	const m = raw.match(/^[a-zA-Z0-9_-]{10,}$/);
	return m ? m[0] : '';
}

function normalizeStoreGalleryInput(input: unknown) {
	if (!Array.isArray(input)) return [] as Array<{
		url: string;
		source: 'local' | 'gdrive';
		gdriveFileId: string;
	}>;
	return input
		.map((raw: any) => {
			const url = normalizeUrlString(typeof raw === 'string' ? raw : raw?.url);
			if (!url) return null;
			const source =
				raw?.source === 'gdrive' || url.includes('drive.google.com') ? 'gdrive' : 'local';
			return {
				url,
				source: source as 'local' | 'gdrive',
				gdriveFileId: normalizeUrlString(raw?.gdriveFileId),
			};
		})
		.filter((it) => !!it)
		.slice(0, 10);
}

function getProductMediaUrls(product: any): string[] {
	const urls: string[] = [];
	const thumb = normalizeUrlString(product?.thumbnail);
	if (thumb) urls.push(thumb);
	if (Array.isArray(product?.gallery)) {
		for (const g of product.gallery) {
			const u = normalizeUrlString(g?.url);
			if (u) urls.push(u);
		}
	}
	// Foto varian ikut dihitung agar tidak terhapus sebagai media yatim saat produk diedit
	if (Array.isArray(product?.variants)) {
		for (const v of product.variants) {
			const u = normalizeUrlString(v?.thumbnail);
			if (u) urls.push(u);
		}
	}
	return urls;
}

function sanitizeTenantSlug(raw: string): string {
	return String(raw || '')
		.trim()
		.toLowerCase()
		.replace(/[^a-z0-9_-]/g, '_');
}

function isStoreUploadUrlForRequest(req: Request, rawUrl: unknown): boolean {
	const url = normalizeUrlString(rawUrl);
	if (!url.startsWith('/uploads/')) return false;
	if (req.isTenantRequest) {
		const safe = sanitizeTenantSlug(String((req as any).tenantSlug || ''));
		if (!safe) return false;
		return url.startsWith(`/uploads/community/${safe}/store/`);
	}
	return url.startsWith('/uploads/store/');
}

async function cleanupRemovedStoreMedia(
	req: Request,
	beforeUrls: string[],
	afterUrls: string[],
): Promise<void> {
	const keep = new Set(afterUrls.map(normalizeUrlString).filter(Boolean));
	const removed = beforeUrls
		.map(normalizeUrlString)
		.filter((u) => !!u && !keep.has(u))
		.filter((u) => isStoreUploadUrlForRequest(req, u));
	for (const u of removed) {
		try {
			await deleteFile(u);
		} catch (e) {
			console.warn('[store] cleanupRemovedStoreMedia failed:', u, e);
		}
	}
}

// ── Public ──

router.get('/public/gdrive-image/:fileId', async (req, res) => {
	try {
		const fileId = sanitizeDriveFileId(req.params.fileId);
		if (!fileId) return res.status(400).json({ message: 'File ID tidak valid' });

		const candidateUrls = [
			`https://drive.google.com/thumbnail?id=${fileId}&sz=w2000`,
			`https://drive.google.com/uc?export=view&id=${fileId}`,
			`https://lh3.googleusercontent.com/d/${fileId}=s2000`,
		];

		for (const url of candidateUrls) {
			try {
				const r = await fetch(url, {
					headers: {
						'User-Agent':
							'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
					},
					// Jangan menggantung koneksi bila Google lambat.
					signal: AbortSignal.timeout(8000),
				});
				if (!r.ok) continue;
				const contentType = String(r.headers.get('content-type') || '').toLowerCase();
				if (!contentType.startsWith('image/')) continue;
				// Batasi memori: proxy ini publik, tolak gambar lebih dari 12 MB.
				const declared = Number(r.headers.get('content-length') || 0);
				if (declared > 12 * 1024 * 1024) continue;
				const arr = await r.arrayBuffer();
				if (!arr.byteLength || arr.byteLength > 12 * 1024 * 1024) continue;
				res.setHeader('Content-Type', contentType);
				res.setHeader('Cache-Control', 'public, max-age=3600');
				return res.send(Buffer.from(arr));
			} catch {
				// lanjut fallback berikutnya
			}
		}

		return res.status(404).json({ message: 'Gambar Google Drive tidak dapat dimuat' });
	} catch (e) {
		console.error(e);
		return res.status(500).json({ message: 'Gagal memuat gambar Google Drive' });
	}
});

router.get('/public/settings', async (req, res) => {
	try {
		const doc: any = await ensureSettings(req);
		const s = doc || {};
		const ship = normalizeStoreShippingInDoc(s);
		res.json({
			navbarLabel: s.navbarLabel || 'Toko',
			navbarPath: s.navbarPath || '/toko',
			taxPercent: typeof s.taxPercent === 'number' ? s.taxPercent : 0,
			taxEnabled: !!s.taxEnabled,
			whatsappContactName: s.whatsappContactName || '',
			// Hanya id + nama admin yang aktif (nomor tidak dikirim ke publik)
			waAdmins: toPublicWaAdmins(activeStoreWaAdmins(s)),
			storeOpen: activeStoreWaAdmins(s).length > 0,
			storeAddress: s.storeAddress || '',
			defaultCurrency: normalizeStoreCurrency(s.defaultCurrency),
			layoutBlocks: Array.isArray(s.layoutBlocks) ? s.layoutBlocks : defaultLayoutBlocks(),
			shipping: {
				enabled: ship.enabled,
				hasGlobalOrigin: !!ship.globalOriginVillageCode,
			},
			// Ringkasan kanal bayar (tanpa nomor rekening; detail lengkap ada di invoice pesanan)
			paymentChannels: ((s.paymentChannels || []) as StorePaymentChannel[])
				.filter((c) => c.active)
				.map((c) => ({ id: c.id, type: c.type, title: channelTitle(c) })),
			dp: (({ enabled, mode, percent, amount, cancelPolicyText }) => ({ enabled, mode, percent, amount, cancelPolicyText }))(
				readDpSettings(s),
			),
			unpaidAutoCancelDays: autoCancelDays(s),
			// Kolom email di checkout tampil hanya bila pengiriman email siap & aktif
			emailNotify: s.notifyBuyerEmail !== false && isStoreEmailConfigured(),
		});
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal memuat pengaturan toko' });
	}
});

router.get('/public/categories', async (req, res) => {
	try {
		const { StoreProductCategory } = resolveModels(req);
		const list = await StoreProductCategory.find({})
			.sort({ order: 1, name: 1 })
			.select('name slug order')
			.lean();
		res.json(list);
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal memuat kategori' });
	}
});

// Wilayah (proxy) — hanya panggil jika ONGKIR_API terset
router.get('/public/regional/provinces', async (_req, res) => {
	try {
		if (!(process.env.ONGKIR_API || '').trim()) {
			return res.json({ is_success: true, data: { provinces: [] } });
		}
		const j = await regionalFetch('/regional/indonesia/provinces');
		return res.json(j);
	} catch (e: any) {
		console.error(e);
		return res.status(500).json({ message: e?.message || 'Wilayah: gagal' });
	}
});
router.get('/public/regional/provinces/:code/regencies', async (req, res) => {
	try {
		if (!(process.env.ONGKIR_API || '').trim()) return res.json({ data: { regencies: [] } });
		const j = await regionalFetch(`/regional/indonesia/provinces/${encodeURIComponent(req.params.code)}/regencies`);
		return res.json(j);
	} catch (e: any) {
		console.error(e);
		return res.status(500).json({ message: e?.message || 'Gagal' });
	}
});
router.get('/public/regional/regencies/:code/districts', async (req, res) => {
	try {
		if (!(process.env.ONGKIR_API || '').trim()) return res.json({ data: { districts: [] } });
		const j = await regionalFetch(`/regional/indonesia/regencies/${encodeURIComponent(req.params.code)}/districts`);
		return res.json(j);
	} catch (e: any) {
		console.error(e);
		return res.status(500).json({ message: e?.message || 'Gagal' });
	}
});
router.get('/public/regional/districts/:code/villages', async (req, res) => {
	try {
		if (!(process.env.ONGKIR_API || '').trim()) return res.json({ data: { villages: [] } });
		const j = await regionalFetch(`/regional/indonesia/districts/${encodeURIComponent(req.params.code)}/villages`);
		return res.json(j);
	} catch (e: any) {
		console.error(e);
		return res.status(500).json({ message: e?.message || 'Gagal' });
	}
});

/** Estimasi ongkir: body destinationVillageCode + item lines (sama format checkout) */
/**
 * Pratinjau pembayaran keranjang (sebelum checkout): apakah boleh DP, nominal DP/sisa, tenggat,
 * jumlah pesanan hasil pemisahan kanal bayar, dan teks kebijakan batal. Hitungan sama dengan checkout.
 */
router.post('/payment-preview', storeCartRateLimiter, async (req, res) => {
	try {
		const { StoreProduct, StoreBundle } = resolveModels(req);
		const parsed = parseCartLinesFromBody(req.body?.items);
		if (!parsed.ok) return res.status(400).json({ message: parsed.message });
		const settings: any = await ensureSettings(req);
		const now = new Date();
		const campaigns = await listActiveCampaigns(req);
		const allChannels = (settings.paymentChannels || []) as StorePaymentChannel[];
		const active = allChannels.filter((c) => c.active);
		const shippingCost = Math.max(0, Math.round(Number(req.body?.shippingCost) || 0));
		const groups = new Map<string, { channels: StorePaymentChannel[]; lines: { lineSubtotal: number; qty: number; dpRule: DpRule | null }[] }>();
		const itemRules: { key: string; name: string; dp: DpRule }[] = [];
		for (const l of parsed.lines) {
			let lineSubtotal = 0;
			let rule: DpRule | null = null;
			let channels = active;
			if (l.lineKind === 'product') {
				const p0: any = await StoreProduct.findById(l.productId).lean();
				if (!p0 || !p0.published) continue;
				const p = productAsVariant(p0, findVariant(p0, (l as any).variantId));
				if (!isPreOrderOrderable(p, now)) continue;
				lineSubtotal = computeDiscountedSubtotal(p as any, l.qty, campaigns, now).lineSubtotal;
				rule = effectiveDpRule(p0, settings, isPreOrderInWindow(p as any, now));
				channels = channelsForProduct(p0, allChannels);
				itemRules.push({ key: ensureCartLineKey(l as any), name: p0.name, dp: rule });
			} else {
				const b: any = await StoreBundle.findById(l.bundleId).lean();
				if (!b || !b.published || !b.isActive) continue;
				const rc = await resolveBundleComponents(StoreProduct, b, (l as any).selections || []);
				if (!rc.ok) continue;
				lineSubtotal = computeDiscountedBundleSubtotal(String(b._id), (Number(b.bundlePrice) || 0) + rc.extra, l.qty, campaigns, now).lineSubtotal;
			}
			const key = channelGroupKey(channels);
			const g = groups.get(key) || { channels, lines: [] };
			g.lines.push({ lineSubtotal, qty: l.qty, dpRule: rule });
			groups.set(key, g);
		}
		const taxPercent = settings.taxEnabled ? Number(settings.taxPercent || 0) : 0;
		const plans = Array.from(groups.values()).map((g, i) => {
			const subtotal = g.lines.reduce((s, l) => s + l.lineSubtotal, 0);
			const taxAmount = settings.taxEnabled ? Math.round((subtotal * taxPercent) / 100) : 0;
			const ship = i === 0 ? shippingCost : 0;
			const total = subtotal + taxAmount + ship;
			const dp = computeOrderPaymentPlan(g.lines, { shippingCost: ship, taxAmount, total }, 'dp');
			return {
				channels: g.channels.map((c) => ({ id: c.id, type: c.type, title: channelTitle(c) })),
				total,
				dpAllowed: dp.plan === 'dp',
				dpAmount: dp.plan === 'dp' ? dp.dpAmount : total,
				balanceDue: dp.balanceDue,
				settleBy: dp.settleBy,
			};
		});
		const dpSettings = readDpSettings(settings);
		res.json({
			payOnWeb: active.length > 0,
			orderCount: plans.length,
			orders: plans,
			dpAllowed: plans.some((p) => p.dpAllowed),
			total: plans.reduce((s, p) => s + p.total, 0),
			dpTotal: plans.reduce((s, p) => s + p.dpAmount, 0),
			balanceTotal: plans.reduce((s, p) => s + p.balanceDue, 0),
			settleBy: plans.map((p) => p.settleBy).filter(Boolean).sort()[0] || null,
			items: itemRules,
			cancelPolicyText: dpSettings.cancelPolicyText,
		});
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal menghitung pembayaran' });
	}
});

router.post('/shipping/quote', storeShippingQuoteRateLimiter, async (req, res) => {
	try {
		const { StoreProduct, StoreBundle } = resolveModels(req);
		const settings: any = await ensureSettings(req);
		const sh = normalizeStoreShippingInDoc(settings);
		const b = req.body || {};
		const dest = String(b.destinationVillageCode || '').trim();
		const parsed = parseCartLinesFromBody(b.items);
		if (!parsed.ok) return res.status(400).json({ message: parsed.message });
		if (!/^\d{10}$/.test(dest)) {
			return res.status(400).json({ message: 'Kode kelurahan tujuan 10 digit wajib' });
		}
		const w = await totalShippingWeightGrams(parsed.lines, {
			StoreProduct,
			StoreBundle,
			defaultWeightGrams: sh.defaultWeightGrams,
		});
		if (w <= 0) {
			return res.json({ cost: 0, couriers: [], weightGrams: 0, etd: '' });
		}
		const pMap = new Map<string, any>();
		const bMap = new Map<string, any>();
		for (const l of parsed.lines) {
			if (l.lineKind === 'product') {
				const p = await StoreProduct.findById(l.productId).lean();
				if (p) pMap.set(String(p._id), p);
			} else {
				const u = await StoreBundle.findById(l.bundleId).lean();
				if (u) bMap.set(String(u._id), u);
			}
		}
		const origin = resolveOriginVillageForLines(parsed.lines, pMap, bMap, sh.globalOriginVillageCode);
		if (!/^\d{10}$/.test(origin)) {
			return res.status(400).json({ message: 'Kode kelurahan asal toko belum diatur' });
		}
		const r = await fetchShippingCost({
			originVillageCode: origin,
			destinationVillageCode: dest,
			weightGrams: w,
		});
		let list: ShippingCourierOption[] = r.couriers;
		if (sh.defaultCouriers.length) {
			const allow = sh.defaultCouriers.map((c: string) => c.toLowerCase());
			const f = list.filter((c) => allow.includes(c.courierCode.toLowerCase()));
			if (f.length) list = f;
		}
		return res.json({
			weightGrams: w,
			originVillageCode: origin,
			couriers: list,
			cheapest: list.length ? list.reduce((a, c) => (c.price < a.price ? c : a)) : null,
		});
	} catch (e) {
		console.error(e);
		return res.status(500).json({ message: 'Gagal estimasi ongkir' });
	}
});

/** Kampanye diskon aktif — dipakai storefront untuk tampilkan harga promo (tanpa usage sensitif) */
router.get('/public/campaigns', async (req, res) => {
	try {
		const { StoreDiscountCampaign } = resolveModels(req);
		const list = await StoreDiscountCampaign.find({ isActive: true })
			.sort({ priority: -1, createdAt: -1 })
			.select(
				'name scope productIds mode discountType discountValue startAt endAt dailyStart dailyEnd usageLimit usageCount oneTimeCompleted priority isActive',
			)
			.lean();
		return res.json(list);
	} catch (e) {
		console.error(e);
		return res.status(500).json({ message: 'Gagal memuat promo' });
	}
});

router.get('/public/bundles', async (req, res) => {
	try {
		const { StoreBundle } = resolveModels(req);
		const list = await StoreBundle.find({ published: true, isActive: true })
			.sort({ sortOrder: 1, createdAt: -1 })
			.limit(50)
			.select('slug name shortDescription bundlePrice thumbnail items sortOrder addVariantPriceDiff favoriteCount viewCount')
			.lean();
		const now = new Date();
		const items = await Promise.all(list.map(async (b: any) => ({ ...b, ...(await describeBundle(req, b, now)) })));
		return res.json({ items });
	} catch (e) {
		console.error(e);
		return res.status(500).json({ message: 'Gagal memuat bundling' });
	}
});
router.get('/public/bundles/:slug', async (req, res) => {
	try {
		const { StoreBundle, StoreProduct } = resolveModels(req);
		const b = await StoreBundle.findOne({ slug: req.params.slug, published: true, isActive: true })
			.lean();
		if (!b) return res.status(404).json({ message: 'Bundling tidak ditemukan' });
		return res.json({ ...b, ...(await describeBundle(req, b, new Date())) });
	} catch (e) {
		console.error(e);
		return res.status(500).json({ message: 'Gagal memuat bundling' });
	}
});

// ── Statistik tampil: favorit & dilihat (4.50.0) ──
const statsRateLimiter = createPublicRateLimiter('store-stats', [{ windowMs: 60_000, maxPerIp: 120, maxPerDevice: 60, label: '1 menit' }]);
const VIEW_DEDUPE_MS = 30 * 60_000;
const viewSeen = new Map<string, number>();

function statsTarget(req: Request): { kind: 'product' | 'bundle'; id: string; Model: any } | null {
	const kind = req.body?.kind === 'bundle' ? 'bundle' : 'product';
	const id = String(req.body?.id || '');
	if (!mongoose.isValidObjectId(id)) return null;
	const m = resolveModels(req);
	return { kind, id, Model: kind === 'bundle' ? m.StoreBundle : m.StoreProduct };
}

/** Pemilik favorit/tampilan: akun pembeli bila masuk, selain itu sesi tamu perangkat. */
async function statsOwnerKey(req: Request, res: Response): Promise<string> {
	const buyerId = await getBuyerId(req);
	if (buyerId) return `b:${buyerId}`;
	const { sessionKeyHash } = await getOrCreateGuestSession(req, res);
	return `g:${sessionKeyHash}`;
}

/** Favorit: on=true/false. Hitungan hanya berubah bila status benar-benar berubah (idempoten, 1 pemilik = 1). */
router.post('/public/favorite', statsRateLimiter, async (req, res) => {
	try {
		const t = statsTarget(req);
		if (!t) return res.status(400).json({ message: 'Target tidak valid' });
		const exists = await t.Model.exists({ _id: t.id, published: true });
		if (!exists) return res.status(404).json({ message: 'Produk tidak ditemukan' });
		const { StoreFavorite } = resolveModels(req);
		const ownerKey = await statsOwnerKey(req, res);
		const key = { kind: t.kind, targetId: t.id, ownerKey };
		let delta = 0;
		if (req.body?.on === false) {
			delta = -((await StoreFavorite.deleteOne(key)).deletedCount || 0);
		} else {
			const r = await StoreFavorite.updateOne(key, { $setOnInsert: { createdAt: new Date() } }, { upsert: true });
			delta = r.upsertedCount ? 1 : 0;
		}
		if (delta) await t.Model.updateOne({ _id: t.id }, { $inc: { favoriteCount: delta } });
		const row: any = await t.Model.findById(t.id).select('favoriteCount').lean();
		res.json({ success: true, favoriteCount: Math.max(0, row?.favoriteCount || 0) });
	} catch (e) {
		console.error('[store] favorite', e);
		res.status(500).json({ message: 'Gagal menyimpan favorit' });
	}
});

/** Dilihat: detail / lihat cepat / beli sekarang. Dedupe 1 pengunjung × 1 produk per 30 menit; bot (tanpa user-agent) dilewati. */
router.post('/public/view', statsRateLimiter, async (req, res) => {
	try {
		const t = statsTarget(req);
		if (!t) return res.status(400).json({ message: 'Target tidak valid' });
		const ua = String(req.headers['user-agent'] || '');
		if (ua.length < 8 || /bot|crawl|spider|slurp|preview/i.test(ua)) return res.json({ success: true, counted: false });
		const ownerKey = await statsOwnerKey(req, res);
		const k = `${resolveModels(req) === mainDbModels ? 'main' : String((req as any).tenantSlug || 't')}:${t.kind}:${t.id}:${ownerKey}`;
		const now = Date.now();
		const last = viewSeen.get(k) || 0;
		if (now - last < VIEW_DEDUPE_MS) return res.json({ success: true, counted: false });
		viewSeen.set(k, now);
		if (viewSeen.size > 20000) {
			for (const [kk, tt] of Array.from(viewSeen.entries())) if (now - tt > VIEW_DEDUPE_MS) viewSeen.delete(kk);
			if (viewSeen.size > 20000) viewSeen.clear();
		}
		const r = await t.Model.updateOne({ _id: t.id, published: true }, { $inc: { viewCount: 1 } });
		res.json({ success: true, counted: !!r.modifiedCount });
	} catch (e) {
		console.error('[store] view', e);
		res.status(500).json({ message: 'Gagal mencatat tampilan' });
	}
});

router.get('/public/products', async (req, res) => {
	try {
		const { StoreProduct, StoreProductCategory } = resolveModels(req);
		await ensureProductSortOrderBackfill(StoreProduct);

		const q = String(req.query.q || '').trim().slice(0, 80);
		const catParam = String(req.query.category || '').trim();
		const filter: any = { published: true };

		if (catParam === '__none') {
			filter.$or = [{ categoryId: null }, { categoryId: { $exists: false } }];
		} else if (catParam) {
			const cat = await StoreProductCategory.findOne({ slug: catParam }).select('_id').lean();
			if (!cat) {
				return res.json({ items: [], total: 0, page: 1, limit: 9 });
			}
			filter.categoryId = cat._id;
		}

		// Favorit (disimpan di browser): ?ids=a,b,c
		let favIds: string[] = [];
		const idsParam = String(req.query.ids || '').trim();
		if (idsParam) {
			const ids = idsParam
				.split(',')
				.map((x) => x.trim())
				.filter((x) => mongoose.Types.ObjectId.isValid(x))
				.slice(0, 200);
			filter._id = { $in: ids };
			favIds = ids;
		}
		const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
		const limit = Math.min(50, Math.max(1, parseInt(String(req.query.limit || '9'), 10) || 9));
		const skip = (page - 1) * limit;

		const sortMode = String(req.query.sort || '').trim().toLowerCase();
		const sortSpec: Record<string, 1 | -1> =
			sortMode === 'latest'
				? { createdAt: -1 }
				: { sortOrder: 1, createdAt: -1 };

		// Pencarian pintar (abaikan tanda baca, toleran typo): urutkan kandidat dulu, baru paginasi.
		let rankedIds: string[] | null = null;
		if (q) {
			const candidates: any[] = await StoreProduct.find(filter)
				.select('name shortDescription')
				.sort(sortSpec)
				.limit(2000)
				.lean();
			rankedIds = smartSearch(
				candidates,
				q,
				(c) => String(c.name || ''),
				(c) => String(c.shortDescription || ''),
			).map((c) => String(c._id));
			if (rankedIds.length === 0) {
				return res.json({ items: [], total: 0, page, limit });
			}
		}

		const total = rankedIds ? rankedIds.length : await StoreProduct.countDocuments(filter);
		const pageIds = rankedIds ? rankedIds.slice(skip, skip + limit) : null;
		const query = pageIds
			? StoreProduct.find({ _id: { $in: pageIds } })
			: StoreProduct.find(filter).sort(sortSpec).skip(skip).limit(limit);
		let list = await query
			.populate({ path: 'categoryId', select: 'name slug' })
			.select(
				'slug name shortDescription price priceTiers priceTierMultiples stock currency thumbnail variants variantGroupName favoriteCount viewCount published createdAt updatedAt categoryId isPreOrder preOrderOpenAt preOrderCloseAt estimatedReadyAt preOrderDiscountPercent preOrderAllowAfterClose isFreeShipping originVillageCodeOverride shippingWeightGrams disableGlobalDiscount discountOverride preOrderTimeline dpMode dpPercent dpAmount dpSettleBy paymentChannelMode paymentChannelIds',
			)
			.lean();
		if (pageIds) {
			const pos = new Map(pageIds.map((id, i) => [id, i]));
			list = (list as any[]).sort((a, b) => (pos.get(String(a._id)) ?? 0) - (pos.get(String(b._id)) ?? 0));
		}
		// Favorit yang tidak lagi dijual: tetap ditampilkan sebagai "tidak tersedia" (hapus manual oleh pemilik).
		// Hanya tanpa pencarian/kategori; jika tidak, favorit yang sekadar tidak cocok ikut salah dilabeli "disembunyikan".
		let unavailable: { _id: string; name: string; thumbnail: string; reason: 'hidden' | 'removed' }[] = [];
		if (favIds.length && page === 1 && !q && !catParam) {
			const live = new Set((list as any[]).map((x) => String(x._id)));
			const missing = favIds.map(String).filter((id) => !live.has(id));
			if (missing.length) {
				const rows: any[] = await StoreProduct.find({ _id: { $in: missing } }).select('name thumbnail published deletedAt').lean();
				const found = new Map(rows.map((r) => [String(r._id), r]));
				unavailable = missing.map((id) => {
					const r = found.get(id);
					return { _id: id, name: r?.name || 'Produk', thumbnail: r?.thumbnail || '', reason: r && !r.deletedAt ? 'hidden' : 'removed' };
				});
			}
		}
		res.json({ items: list, total, page, limit, ...(unavailable.length ? { unavailable } : {}) });
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal memuat produk' });
	}
});

router.get('/public/products/:slug', async (req, res) => {
	try {
		const { StoreProduct } = resolveModels(req);
		const p = await StoreProduct.findOne({
			slug: req.params.slug,
			published: true,
		})
			.populate({ path: 'categoryId', select: 'name slug' })
			.lean();
		if (!p) return res.status(404).json({ message: 'Produk tidak ditemukan' });
		const settings: any = await ensureSettings(req);
		const active = activeStoreWaAdmins(settings, p);
		// Nomor admin tidak dikirim ke publik; hanya id + nama admin yang aktif
		const { whatsappAdmins: _wa, whatsappPhoneOverride: _wp, ...rest } = p as any;
		const now = new Date();
		const { StoreBundle } = resolveModels(req);
		const inBundles: any[] = await StoreBundle.find({ published: true, isActive: true, 'items.productId': (p as any)._id })
			.sort({ sortOrder: 1, createdAt: -1 })
			.limit(6)
			.select('slug name shortDescription bundlePrice thumbnail items addVariantPriceDiff')
			.lean();
		const bundles = (await Promise.all(inBundles.map(async (b) => ({ ...b, ...(await describeBundle(req, b, now)) })))).filter(
			(b) => b.available,
		);
		const channels = channelsForProduct(p, (settings.paymentChannels || []) as StorePaymentChannel[]);
		res.json({
			...rest,
			bundles,
			waAdmins: toPublicWaAdmins(active),
			storeOpen: active.length > 0,
			// Ringkasan pembayaran untuk halaman produk (DP pre-order + kanal bayar tanpa nomor)
			paymentInfo: {
				dp: effectiveDpRule(p, settings, isPreOrderInWindow(p as any, now)),
				channels: channels.map((c) => ({ id: c.id, type: c.type, title: channelTitle(c) })),
			},
		});
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal memuat produk' });
	}
});

// ── Admin: akses ──

router.get('/admin/access-summary', authenticate, async (req, res) => {
	try {
		const perms = await getEffectivePermissions(req);
		const { StoreProductShare } = resolveModels(req);
		const shareCount = await StoreProductShare.countDocuments({ targetUserId: req.user!._id });
		res.json({
			hasTokoView: hasPerm(perms, 'toko.view'),
			hasTokoManage: hasPerm(perms, 'toko.manage'),
			hasProductShare: shareCount > 0,
			canOpenDashboard:
				hasPerm(perms, 'toko.view') ||
				hasPerm(perms, 'toko.manage') ||
				shareCount > 0,
		});
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal memuat ringkasan akses' });
	}
});

router.get('/admin/settings', authenticate, requireStoreDashboard, async (req, res) => {
	try {
		const doc: any = await ensureSettings(req);
		res.json(doc);
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal memuat pengaturan' });
	}
});

router.get('/admin/categories', authenticate, requireStoreDashboard, async (req, res) => {
	try {
		const { StoreProductCategory } = resolveModels(req);
		const list = await StoreProductCategory.find({}).sort({ order: 1, name: 1 }).lean();
		res.json(list);
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal memuat kategori' });
	}
});

router.post('/admin/categories', authenticate, requireTokoManage, async (req, res) => {
	try {
		const { StoreProductCategory } = resolveModels(req);
		const name = String(req.body?.name || '').trim();
		if (!name) return res.status(400).json({ message: 'Nama kategori wajib' });

		let baseSlug = slugify(String(req.body?.slug || name));
		let slug = baseSlug;
		let n = 0;
		while (await StoreProductCategory.findOne({ slug }).lean()) {
			n += 1;
			slug = `${baseSlug}-${n}`;
		}

		const order = Number(req.body?.order);
		const doc = await StoreProductCategory.create({
			name,
			slug,
			order: Number.isFinite(order) ? order : 0,
		});
		res.status(201).json(doc.toObject());
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal membuat kategori' });
	}
});

router.patch('/admin/categories/:id', authenticate, requireTokoManage, async (req, res) => {
	try {
		const { StoreProductCategory } = resolveModels(req);
		const cat = await StoreProductCategory.findById(req.params.id);
		if (!cat) return res.status(404).json({ message: 'Kategori tidak ditemukan' });
		const body = req.body || {};
		if (body.name !== undefined) {
			const name = String(body.name || '').trim();
			if (!name) return res.status(400).json({ message: 'Nama wajib' });
			cat.name = name;
		}
		if (body.slug !== undefined) {
			let ns = slugify(String(body.slug || ''));
			if (!ns) return res.status(400).json({ message: 'Slug tidak valid' });
			let slug = ns;
			let n = 0;
			while (await StoreProductCategory.findOne({ slug, _id: { $ne: cat._id } }).lean()) {
				n += 1;
				slug = `${ns}-${n}`;
			}
			cat.slug = slug;
		}
		if (body.order !== undefined) {
			const order = Number(body.order);
			if (Number.isFinite(order)) cat.order = order;
		}
		await cat.save();
		res.json(cat.toObject());
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal memperbarui kategori' });
	}
});

router.delete('/admin/categories/:id', authenticate, requireTokoManage, async (req, res) => {
	try {
		const { StoreProductCategory, StoreProduct } = resolveModels(req);
		const id = req.params.id;
		const cat = await StoreProductCategory.findById(id);
		if (!cat) return res.status(404).json({ message: 'Kategori tidak ditemukan' });
		await StoreProduct.updateMany({ categoryId: id }, { $set: { categoryId: null } });
		await StoreProductCategory.deleteOne({ _id: id });
		res.json({ ok: true });
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal menghapus kategori' });
	}
});

router.post(
	'/admin/upload-product-image',
	authenticate,
	requireStoreDashboard,
	uploadMiddleware.single('image'),
	async (req, res) => {
		try {
			if (!req.file) return res.status(400).json({ message: 'Gambar wajib' });
			const url = await uploadStoreProductImage(req.file, undefined, tenantCtxFromReq(req as any));
			res.json({ url });
		} catch (e) {
			console.error(e);
			res.status(500).json({ message: 'Gagal mengunggah gambar' });
		}
	},
);

router.post('/admin/uploads/cleanup', authenticate, requireStoreDashboard, async (req, res) => {
	try {
		const urlsIn = Array.isArray(req.body?.urls) ? req.body.urls : [];
		const urls = urlsIn
			.map((u: unknown) => normalizeUrlString(u))
			.filter(Boolean)
			.filter((u: string) => isStoreUploadUrlForRequest(req, u));
		let deleted = 0;
		for (const u of urls) {
			try {
				await deleteFile(u);
				deleted += 1;
			} catch (e) {
				console.warn('[store] cleanup upload failed:', u, e);
			}
		}
		res.json({ ok: true, deleted });
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal membersihkan upload toko' });
	}
});

router.put('/admin/settings', authenticate, requireTokoManage, async (req, res) => {
	try {
		const { StoreSettings } = resolveModels(req);
		const body = req.body || {};
		const layoutBlocks = Array.isArray(body.layoutBlocks)
			? body.layoutBlocks.map((b: any, i: number) => ({
					id: String(b.id || `blk-${i}`),
					type: String(b.type || 'block'),
					visible: b.visible !== false,
					order: typeof b.order === 'number' ? b.order : i,
					props: typeof b.props === 'object' && b.props ? b.props : {},
				}))
			: undefined;

		const update: any = {
			updatedAt: new Date(),
		};
		const allowed = [
			'navbarLabel',
			'navbarPath',
			'whatsappPhone',
			'whatsappContactName',
			'defaultBuyMessageTemplate',
			'checkoutMessageTemplate',
			'taxPercent',
			'taxEnabled',
			'storeAddress',
			'defaultCurrency',
		];
		if (body.googleSheetId !== undefined) {
			const { extractSpreadsheetId } = await import('../services/store-sheet-sync');
			const raw = String(body.googleSheetId || '').trim();
			const id = raw ? extractSpreadsheetId(raw) : '';
			if (raw && !id) return res.status(400).json({ message: 'Link Google Sheet tidak valid' });
			update.googleSheetId = id;
		}
		if (body.googleSheetSyncEnabled !== undefined) update.googleSheetSyncEnabled = !!body.googleSheetSyncEnabled;
		if (body.paymentChannels !== undefined) {
			const r = normalizePaymentChannelsInput(body.paymentChannels);
			if (!r.ok) return res.status(400).json({ message: r.message, error: { code: 'PAYMENT_CHANNEL_INVALID' } });
			for (const c of r.channels) {
				if (c.qrisImageUrl && !isStoreUploadUrlForRequest(req, c.qrisImageUrl)) {
					return res.status(400).json({ message: 'Gambar QRIS harus diupload lewat dashboard toko' });
				}
			}
			update.paymentChannels = r.channels;
		}
		if (body.dp !== undefined) update.dp = normalizeDpSettingsInput(body.dp);
		if (body.unpaidAutoCancelDays !== undefined) {
			update.unpaidAutoCancelDays = Math.max(0, Math.min(30, Math.floor(Number(body.unpaidAutoCancelDays) || 0)));
		}
		if (body.notifyBuyerEmail !== undefined) update.notifyBuyerEmail = !!body.notifyBuyerEmail;
		const legacyOnly =
			Array.isArray(body.whatsappAdmins) &&
			body.whatsappAdmins.length === 0 &&
			!!normalizeWaDigits(body.whatsappPhone);
		// Draft lama (daftar kosong tapi nomor lama ada) → jangan hapus nomor lama
		if (body.whatsappAdmins !== undefined && !legacyOnly) {
			const admins = normalizeStoreWaAdmins(body.whatsappAdmins);
			update.whatsappAdmins = admins;
			// Field lama tetap diisi admin pertama (kompatibel dengan kode/data lama)
			update.whatsappPhone = admins[0]?.phone || '';
			update.whatsappContactName = admins[0]?.name || '';
			delete body.whatsappPhone;
			delete body.whatsappContactName;
		}
		if (body.navbarPath !== undefined) {
			// Path toko = segmen pertama URL situs utama; jangan bentrok dengan route sistem/komunitas
			const p = normalizeStorePath(body.navbarPath);
			const seg = p.slice(1);
			if (!/^[A-Za-z0-9_-]{2,40}$/.test(seg)) {
				return res.status(400).json({
					message: 'Path toko harus satu segmen (huruf, angka, - atau _), mis. /toko',
					error: { code: 'STORE_PATH_INVALID' },
				});
			}
			const { isReservedTenantSlug } = await import('@shared/tenant-paths');
			if (seg.toLowerCase() !== 'toko' && isReservedTenantSlug(seg.toLowerCase())) {
				return res.status(400).json({
					message: `Path /${seg} sudah dipakai halaman sistem`,
					error: { code: 'STORE_PATH_RESERVED' },
				});
			}
			const { Community } = await import('../../db/mongodb');
			const clash = await Community.findOne({
				slug: new RegExp(`^${seg.replace(/[-]/g, '\\-')}$`, 'i'),
			}).lean();
			if (clash) {
				return res.status(400).json({
					message: `Path /${seg} sudah dipakai komunitas`,
					error: { code: 'STORE_PATH_TAKEN' },
				});
			}
			body.navbarPath = p;
		}
		for (const k of allowed) {
			if (body[k] !== undefined) {
				if (k === 'defaultCurrency') {
					update[k] = normalizeStoreCurrency(body[k]);
				} else {
					update[k] = body[k];
				}
			}
		}
		if (body.shipping !== undefined && typeof body.shipping === 'object') {
			const sh = body.shipping as Record<string, unknown>;
			update.shipping = {
				enabled: !!sh.enabled,
				globalOriginVillageCode: String(sh.globalOriginVillageCode || '').trim(),
				defaultWeightGrams: Math.max(1, Math.floor(Number(sh.defaultWeightGrams) || 1000)),
				defaultCouriers: Array.isArray(sh.defaultCouriers) ? sh.defaultCouriers.map((x) => String(x)) : [],
			};
		}
		if (layoutBlocks) update.layoutBlocks = layoutBlocks;

		const doc = await StoreSettings.findOneAndUpdate(
			{ key: 'default' },
			{
				$set: update,
				$setOnInsert: {
					key: 'default',
					...(layoutBlocks ? {} : { layoutBlocks: defaultLayoutBlocks() }),
				},
			},
			{ upsert: true, new: true },
		).lean();
		res.json(doc);
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal menyimpan pengaturan' });
	}
});

// ── Admin: diskon kampanye ──
router.get('/admin/campaigns', authenticate, requireTokoManage, async (req, res) => {
	try {
		const { StoreDiscountCampaign } = resolveModels(req);
		const list = await StoreDiscountCampaign.find({}).sort({ priority: -1, createdAt: -1 }).lean();
		return res.json(list);
	} catch (e) {
		console.error(e);
		return res.status(500).json({ message: 'Gagal memuat campaign' });
	}
});
router.post('/admin/campaigns', authenticate, requireTokoManage, async (req, res) => {
	try {
		const { StoreDiscountCampaign } = resolveModels(req);
		const b = req.body || {};
		const name = String(b.name || '').trim();
		if (!name) return res.status(400).json({ message: 'Nama wajib' });
		const mode = b.mode;
		if (!['recurring_daily_window', 'scheduled_range', 'one_time_flash'].includes(String(mode))) {
			return res.status(400).json({ message: 'Mode tidak valid' });
		}
		const scope = b.scope === 'product' ? 'product' : 'global';
		const pids = Array.isArray(b.productIds) ? b.productIds : [];
		const oids: mongoose.Types.ObjectId[] = [];
		for (const id of pids) {
			if (mongoose.Types.ObjectId.isValid(String(id))) oids.push(new mongoose.Types.ObjectId(String(id)));
		}
		if (scope === 'product' && !oids.length) {
			return res.status(400).json({ message: 'Pilih produk untuk scope produk' });
		}
		const doc = await StoreDiscountCampaign.create({
			name,
			scope,
			productIds: oids,
			mode,
			discountType: b.discountType === 'fixed' ? 'fixed' : 'percent',
			discountValue: Math.max(0, Number(b.discountValue) || 0),
			startAt: b.startAt ? new Date(String(b.startAt)) : null,
			endAt: b.endAt ? new Date(String(b.endAt)) : null,
			dailyStart: String(b.dailyStart || ''),
			dailyEnd: String(b.dailyEnd || ''),
			usageLimit: b.usageLimit != null && b.usageLimit !== '' ? Math.max(0, Math.floor(Number(b.usageLimit))) : null,
			usageCount: 0,
			oneTimeCompleted: false,
			priority: Math.floor(Number(b.priority) || 0),
			isActive: b.isActive !== false,
		});
		return res.status(201).json(doc.toObject());
	} catch (e) {
		console.error(e);
		return res.status(500).json({ message: 'Gagal membuat campaign' });
	}
});
router.patch('/admin/campaigns/:id', authenticate, requireTokoManage, async (req, res) => {
	try {
		const { StoreDiscountCampaign } = resolveModels(req);
		const c = await StoreDiscountCampaign.findById(req.params.id);
		if (!c) return res.status(404).json({ message: 'Tidak ditemukan' });
		const b = req.body || {};
		if (b.name !== undefined) c.name = String(b.name).trim();
		if (b.isActive !== undefined) c.isActive = !!b.isActive;
		if (b.mode !== undefined && ['recurring_daily_window', 'scheduled_range', 'one_time_flash'].includes(String(b.mode))) {
			c.mode = b.mode;
		}
		if (b.scope === 'product' || b.scope === 'global') c.scope = b.scope;
		if (b.productIds !== undefined) {
			const pids = Array.isArray(b.productIds) ? b.productIds : [];
			c.productIds = pids
				.map((x: any) => (mongoose.Types.ObjectId.isValid(String(x)) ? new mongoose.Types.ObjectId(String(x)) : null))
				.filter(Boolean) as any;
		}
		if (b.discountType !== undefined) c.discountType = b.discountType === 'fixed' ? 'fixed' : 'percent';
		if (b.discountValue !== undefined) c.discountValue = Math.max(0, Number(b.discountValue) || 0);
		if (b.startAt !== undefined) c.startAt = b.startAt ? new Date(String(b.startAt)) : null;
		if (b.endAt !== undefined) c.endAt = b.endAt ? new Date(String(b.endAt)) : null;
		if (b.dailyStart !== undefined) c.dailyStart = String(b.dailyStart);
		if (b.dailyEnd !== undefined) c.dailyEnd = String(b.dailyEnd);
		if (b.priority !== undefined) c.priority = Math.floor(Number(b.priority) || 0);
		if (b.usageLimit !== undefined) c.usageLimit = b.usageLimit != null && b.usageLimit !== '' ? Math.max(0, Math.floor(Number(b.usageLimit))) : null;
		if (b.oneTimeCompleted !== undefined) c.oneTimeCompleted = !!b.oneTimeCompleted;
		await c.save();
		return res.json(c.toObject());
	} catch (e) {
		console.error(e);
		return res.status(500).json({ message: 'Gagal memperbarui campaign' });
	}
});
router.delete('/admin/campaigns/:id', authenticate, requireTokoManage, async (req, res) => {
	try {
		const { StoreDiscountCampaign } = resolveModels(req);
		const r = await StoreDiscountCampaign.findByIdAndDelete(req.params.id);
		if (!r) return res.status(404).json({ message: 'Tidak ditemukan' });
		return res.json({ ok: true });
	} catch (e) {
		console.error(e);
		return res.status(500).json({ message: 'Gagal hapus' });
	}
});

// ── Admin: bundling ──
router.get('/admin/bundles', authenticate, requireStoreDashboard, async (req, res) => {
	try {
		const { StoreBundle } = resolveModels(req);
		const list = await StoreBundle.find(String(req.query.deleted || '') === '1' ? { deletedAt: { $ne: null } } : { deletedAt: null })
			.sort({ sortOrder: 1, createdAt: -1 })
			.populate('items.productId', 'name slug published stock')
			.lean();
		return res.json(list);
	} catch (e) {
		console.error(e);
		return res.status(500).json({ message: 'Gagal memuat bundling' });
	}
});
router.get('/admin/bundles/:id', authenticate, requireStoreDashboard, async (req, res) => {
	try {
		const { StoreBundle } = resolveModels(req);
		const b = await StoreBundle.findById(req.params.id).populate('items.productId').lean();
		if (!b) return res.status(404).json({ message: 'Tidak ditemukan' });
		return res.json(b);
	} catch (e) {
		console.error(e);
		return res.status(500).json({ message: 'Gagal' });
	}
});
router.post('/admin/bundles', authenticate, requireTokoManage, async (req, res) => {
	try {
		const { StoreBundle, StoreProduct } = resolveModels(req);
		const b = req.body || {};
		const name = String(b.name || '').trim();
		if (!name) return res.status(400).json({ message: 'Nama wajib' });
		let baseSlug = slugify(String(b.slug || name));
		let slug = baseSlug;
		let n = 0;
		while (await StoreBundle.findOne({ slug }).lean()) {
			n += 1;
			slug = `${baseSlug}-${n}`;
		}
		const bundlePrice = Number(b.bundlePrice);
		if (!Number.isFinite(bundlePrice) || bundlePrice < 0) {
			return res.status(400).json({ message: 'Harga bundle tidak valid' });
		}
		const itemsIn = Array.isArray(b.items) ? b.items : [];
		if (!itemsIn.length) return res.status(400).json({ message: 'Pilih isi bundling' });
		const items: { productId: mongoose.Types.ObjectId; qty: number; variantId: string; variantChoice: boolean }[] = [];
		for (const row of itemsIn) {
			if (!row || typeof row !== 'object') continue;
			const pid = (row as any).productId;
			const q = Math.max(1, Math.floor(Number((row as any).qty) || 1));
			if (!mongoose.Types.ObjectId.isValid(String(pid))) continue;
			const p = await StoreProduct.findById(pid).lean();
			if (!p) continue;
			if (!p.published) return res.status(400).json({ message: `Produk belum terbit: ${p.name}` });
			const variantId = String((row as any).variantId || '').slice(0, 40);
			const choose = variantId === '__choose' || (row as any).variantChoice === true;
			if (choose && !activeVariants(p).length) {
				return res.status(400).json({ message: `${p.name} tidak punya varian untuk dipilih pembeli` });
			}
			if (!choose && hasVariants(p) && !findVariant(p, variantId)) {
				return res.status(400).json({ message: `Pilih varian untuk ${p.name} di isi paket` });
			}
			items.push({ productId: p._id as any, qty: q, variantId: choose || !hasVariants(p) ? '' : variantId, variantChoice: choose });
		}
		if (!items.length) return res.status(400).json({ message: 'Tidak ada item valid' });
		const maxSort = (await StoreBundle.findOne().sort({ sortOrder: -1 }).select('sortOrder').lean()) as {
			sortOrder?: number;
		} | null;
		const nextSort = typeof maxSort?.sortOrder === 'number' ? maxSort.sortOrder + 1 : Date.now();
		const doc = await StoreBundle.create({
			slug,
			name,
			shortDescription: String(b.shortDescription || '').slice(0, 500),
			bundlePrice,
			items,
			weightGramsOverride: b.weightGramsOverride != null ? Math.max(1, Math.floor(Number(b.weightGramsOverride))) : null,
			isFreeShipping: !!b.isFreeShipping,
			addVariantPriceDiff: !!b.addVariantPriceDiff,
			published: !!b.published,
			isActive: b.isActive !== false,
			thumbnail: safeBundleThumb(b.thumbnail),
			sortOrder: nextSort,
			authorId: req.user!._id,
		});
		return res.status(201).json(doc.toObject());
	} catch (e) {
		console.error(e);
		return res.status(500).json({ message: 'Gagal membuat bundling' });
	}
});
router.patch('/admin/bundles/:id', authenticate, requireTokoManage, async (req, res) => {
	try {
		const { StoreBundle, StoreProduct } = resolveModels(req);
		const doc = await StoreBundle.findById(req.params.id);
		if (!doc) return res.status(404).json({ message: 'Tidak ditemukan' });
		const b = req.body || {};
		if (b.slug !== undefined) {
			let ns = slugify(String(b.slug));
			const clash = await StoreBundle.findOne({ slug: ns, _id: { $ne: doc._id } }).lean();
			if (clash) return res.status(400).json({ message: 'Slug terpakai' });
			doc.slug = ns;
		}
		if (b.name !== undefined) doc.name = String(b.name).trim();
		if (b.shortDescription !== undefined) doc.shortDescription = String(b.shortDescription).slice(0, 500);
		if (b.bundlePrice !== undefined) {
			const x = Number(b.bundlePrice);
			if (Number.isFinite(x) && x >= 0) doc.bundlePrice = x;
		}
		if (b.items !== undefined) {
			const itemsIn = Array.isArray(b.items) ? b.items : [];
			const items: { productId: mongoose.Types.ObjectId; qty: number; variantId: string; variantChoice: boolean }[] = [];
			for (const row of itemsIn) {
				if (!row || typeof row !== 'object') continue;
				const pid = (row as any).productId;
				const q = Math.max(1, Math.floor(Number((row as any).qty) || 1));
				if (!mongoose.Types.ObjectId.isValid(String(pid))) continue;
				const p = await StoreProduct.findById(pid).lean();
				if (!p) continue;
				if (!p.published) return res.status(400).json({ message: `Produk belum terbit: ${p.name}` });
				const variantId = String((row as any).variantId || '').slice(0, 40);
				const choose = variantId === '__choose' || (row as any).variantChoice === true;
				if (choose && !activeVariants(p).length) {
					return res.status(400).json({ message: `${p.name} tidak punya varian untuk dipilih pembeli` });
				}
				if (!choose && hasVariants(p) && !findVariant(p, variantId)) {
					return res.status(400).json({ message: `Pilih varian untuk ${p.name} di isi paket` });
				}
				items.push({ productId: p._id as any, qty: q, variantId: choose || !hasVariants(p) ? '' : variantId, variantChoice: choose });
			}
			if (items.length) doc.items = items as any;
		}
		if (b.thumbnail !== undefined) doc.thumbnail = safeBundleThumb(b.thumbnail);
		if (b.addVariantPriceDiff !== undefined) doc.addVariantPriceDiff = !!b.addVariantPriceDiff;
		if (b.published !== undefined) doc.published = !!b.published;
		if (b.isActive !== undefined) doc.isActive = !!b.isActive;
		if (b.isFreeShipping !== undefined) doc.isFreeShipping = !!b.isFreeShipping;
		if (b.weightGramsOverride !== undefined) {
			doc.weightGramsOverride =
				b.weightGramsOverride != null && b.weightGramsOverride !== ''
					? Math.max(1, Math.floor(Number(b.weightGramsOverride)))
					: null;
		}
		doc.updatedAt = new Date();
		await doc.save();
		return res.json(doc.toObject());
	} catch (e) {
		console.error(e);
		return res.status(500).json({ message: 'Gagal memperbarui bundling' });
	}
});
/** Pulihkan produk/bundling yang dihapus (tetap draft; slug lama dikembalikan bila masih bebas). */
async function restoreSoftDeleted(Model: any, id: string): Promise<'ok' | 'notfound'> {
	const doc: any = await Model.findById(id).lean();
	if (!doc || !doc.deletedAt) return 'notfound';
	const want = doc.deletedSlug || String(doc.slug).replace(/~del~.*$/, '');
	const taken = await Model.exists({ slug: want, _id: { $ne: doc._id } });
	await Model.updateOne({ _id: id }, { $set: { slug: taken ? `${want}-${Date.now().toString(36).slice(-4)}` : want, published: false }, $unset: { deletedAt: 1, deletedSlug: 1 } });
	return 'ok';
}
router.post('/admin/products/:id/restore', authenticate, requireTokoManage, async (req, res) => {
	try {
		const { StoreProduct } = resolveModels(req);
		if (!mongoose.isValidObjectId(req.params.id) || (await restoreSoftDeleted(StoreProduct, req.params.id)) === 'notfound') return res.status(404).json({ message: 'Produk tidak ditemukan' });
		res.json({ ok: true, message: 'Produk dipulihkan sebagai draft' });
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal memulihkan produk' });
	}
});
router.post('/admin/bundles/:id/restore', authenticate, requireTokoManage, async (req, res) => {
	try {
		const { StoreBundle } = resolveModels(req);
		if (!mongoose.isValidObjectId(req.params.id) || (await restoreSoftDeleted(StoreBundle, req.params.id)) === 'notfound') return res.status(404).json({ message: 'Bundling tidak ditemukan' });
		res.json({ ok: true, message: 'Bundling dipulihkan sebagai draft' });
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal memulihkan bundling' });
	}
});

router.delete('/admin/bundles/:id', authenticate, requireTokoManage, async (req, res) => {
	try {
		const { StoreBundle } = resolveModels(req);
		const old: any = await StoreBundle.findById(req.params.id).lean();
		if (!old || old.deletedAt) return res.status(404).json({ message: 'Tidak ditemukan' });
		await StoreBundle.updateOne(
			{ _id: req.params.id },
			{ $set: { deletedAt: new Date(), deletedSlug: old.slug, published: false, slug: `${old.slug}~del~${Date.now().toString(36)}` } },
		);
		return res.json({ ok: true, softDeleted: true });
	} catch (e) {
		console.error(e);
		return res.status(500).json({ message: 'Gagal hapus' });
	}
});

router.get('/admin/products', authenticate, requireStoreDashboard, async (req, res) => {
	try {
		const { StoreProduct, StoreProductShare } = resolveModels(req);
		await ensureProductSortOrderBackfill(StoreProduct);
		const perms = await getEffectivePermissions(req);
		const uid = req.user!._id;

		const showDeleted = String(req.query.deleted || '') === '1';
		let filter: any = {};
		if (hasPerm(perms, 'toko.manage') || hasPerm(perms, 'toko.view')) {
			filter = {};
		} else {
			const shares = await StoreProductShare.find({ targetUserId: uid }).select('productId').lean();
			const ids = shares.map((s: any) => s.productId);
			if (!ids.length) {
				return res.json({ items: [], total: 0, page: 1, limit: 9 });
			}
			filter = { _id: { $in: ids } };
		}
		filter = { ...filter, deletedAt: showDeleted ? { $ne: null } : null };

		const forReorder =
			String(req.query.forReorder || '') === '1' && hasPerm(perms, 'toko.manage');
		const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
		const limit = forReorder
			? 5000
			: Math.min(50, Math.max(1, parseInt(String(req.query.limit || '9'), 10) || 9));
		const skip = forReorder ? 0 : (page - 1) * limit;

		const total = await StoreProduct.countDocuments(filter);
		let q = StoreProduct.find(filter)
			.sort({ sortOrder: 1, createdAt: -1 })
			.populate({ path: 'categoryId', select: 'name slug' });
		if (!forReorder) q = q.skip(skip).limit(limit);
		else q = q.limit(5000);
		const list = await q.lean();
		res.json({
			items: list,
			total,
			page: forReorder ? 1 : page,
			limit: forReorder ? list.length : limit,
		});
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal memuat produk' });
	}
});

router.patch('/admin/products/reorder', authenticate, requireTokoManage, async (req, res) => {
	try {
		const { StoreProduct } = resolveModels(req);
		await ensureProductSortOrderBackfill(StoreProduct);
		const idsIn = Array.isArray(req.body?.orderedIds) ? req.body.orderedIds : [];
		const ids = idsIn.map((x: any) => String(x || '').trim()).filter(Boolean);
		if (!ids.length) return res.status(400).json({ message: 'orderedIds wajib' });
		if (!ids.every((id: string) => mongoose.Types.ObjectId.isValid(id))) {
			return res.status(400).json({ message: 'ID produk tidak valid' });
		}
		const found = await StoreProduct.find({ _id: { $in: ids } }).select('_id').lean();
		if (found.length !== ids.length) {
			return res.status(400).json({ message: 'Beberapa produk tidak ditemukan' });
		}
		const bulk = ids.map((id: string, i: number) => ({
			updateOne: {
				filter: { _id: id },
				update: { $set: { sortOrder: i } },
			},
		}));
		await StoreProduct.bulkWrite(bulk);
		res.json({ ok: true });
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal menyimpan urutan' });
	}
});

router.get('/admin/products/:id', authenticate, requireStoreDashboard, async (req, res) => {
	try {
		const { StoreProduct } = resolveModels(req);
		const p = await StoreProduct.findById(req.params.id).populate('categoryId', 'name slug').lean();
		if (!p) return res.status(404).json({ message: 'Produk tidak ditemukan' });
		if (!(await canViewProductAdmin(req, p))) {
			return res.status(403).json({ message: 'Tidak ada akses ke produk ini' });
		}
		res.json(p);
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal memuat produk' });
	}
});

router.post('/admin/products', authenticate, requireTokoManage, async (req, res) => {
	try {
		const { StoreProduct, StoreProductCategory } = resolveModels(req);
		const body = req.body || {};
		const name = String(body.name || '').trim();
		if (!name) return res.status(400).json({ message: 'Nama wajib diisi' });

		let baseSlug = slugify(body.slug || name);
		let slug = baseSlug;
		let n = 0;
		while (await StoreProduct.findOne({ slug }).lean()) {
			n += 1;
			slug = `${baseSlug}-${n}`;
		}

		const price = Number(body.price);
		if (!Number.isFinite(price) || price < 0) return res.status(400).json({ message: 'Harga tidak valid' });

		const thumbnail = String(body.thumbnail || '').trim();
		if (!thumbnail) return res.status(400).json({ message: 'Thumbnail wajib' });

		const gallery = normalizeStoreGalleryInput(body.gallery);
		const vid = validateVideo(String(body.videoUrl || ''));
		if (!vid.ok) return res.status(400).json({ message: 'Video harus link YouTube, Google Drive, atau URL video publik (.mp4/.webm/.mov)' });

		const priceTiers = normalizePriceTiersInput(body.priceTiers);
		const stock = parseProductStock(body);

		let categoryId: mongoose.Types.ObjectId | null = null;
		if (body.categoryId !== undefined && body.categoryId !== null && String(body.categoryId).trim() !== '') {
			const cid = await resolveCategoryIdForWrite(StoreProductCategory, body.categoryId);
			if (cid == null) return res.status(400).json({ message: 'Kategori tidak valid' });
			categoryId = cid;
		}

		const maxSort = (await StoreProduct.findOne().sort({ sortOrder: -1 }).select('sortOrder').lean()) as {
			sortOrder?: number;
		} | null;
		const nextSortOrder =
			typeof maxSort?.sortOrder === 'number' ? maxSort.sortOrder + 1 : Date.now();

		const po = parsePreOrderFromBody(body);
		const dOv = parseProductDiscountFromBody(body);
		const doc = await StoreProduct.create({
			slug,
			name,
			shortDescription: String(body.shortDescription || '').slice(0, 500),
			descriptionHtml: sanitizeRichHtml(String(body.descriptionHtml || '')),
			price,
			priceTiers,
			stock,
			categoryId,
			currency: normalizeProductCurrencyOverride(body.currency),
			shippingWeightGrams:
				body.shippingWeightGrams != null && body.shippingWeightGrams !== ''
					? Math.max(1, Math.floor(Number(body.shippingWeightGrams)))
					: null,
			originVillageCodeOverride: String(body.originVillageCodeOverride || '').trim(),
			isFreeShipping: !!body.isFreeShipping,
			disableGlobalDiscount: !!body.disableGlobalDiscount,
			discountOverride: dOv || null,
			isPreOrder: po.isPreOrder,
			preOrderOpenAt: po.preOrderOpenAt,
			preOrderCloseAt: po.preOrderCloseAt,
			estimatedReadyAt: po.estimatedReadyAt,
			preOrderDiscountPercent: po.preOrderDiscountPercent,
			preOrderAllowAfterClose: po.preOrderAllowAfterClose,
			preOrderTimeline: po.preOrderTimeline,
			...parseProductPaymentFromBody(body),
			thumbnail,
			thumbnailSource: body.thumbnailSource === 'gdrive' ? 'gdrive' : 'local',
			thumbnailGdriveFileId: String(body.thumbnailGdriveFileId || ''),
			gallery,
			videoUrl: String(body.videoUrl || ''),
			videoType: vid.type,
			whatsappPhoneOverride: String(body.whatsappPhoneOverride || ''),
			whatsappContactNameOverride: String(body.whatsappContactNameOverride || ''),
			whatsappAdmins: normalizeStoreWaAdmins(body.whatsappAdmins),
			variantGroupName: String(body.variantGroupName || '').trim().slice(0, 40),
			variants: normalizeVariantsInput(body.variants),
			buyMessageTemplateOverride: String(body.buyMessageTemplateOverride || ''),
			storeAddressOverride: String(body.storeAddressOverride || ''),
			published: !!body.published,
			sortOrder: nextSortOrder,
			authorId: req.user!._id,
		});
		res.status(201).json(doc.toObject());
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal membuat produk' });
	}
});

router.patch('/admin/products/:id', authenticate, requireStoreDashboard, async (req, res) => {
	try {
		const { StoreProduct, StoreProductCategory } = resolveModels(req);
		const p = await StoreProduct.findById(req.params.id);
		if (!p) return res.status(404).json({ message: 'Produk tidak ditemukan' });
		if (!(await canEditProduct(req, p))) {
			return res.status(403).json({ message: 'Tidak dapat mengedit produk ini' });
		}

		const body = req.body || {};
		const oldMediaUrls = getProductMediaUrls(p);
		const perms = await getEffectivePermissions(req);
		if (!hasPerm(perms, 'toko.manage')) {
			const allowedFields = new Set([
				'name',
				'shortDescription',
				'descriptionHtml',
				'price',
				'priceTiers',
				'priceTierMultiples',
				'stock',
				'currency',
				'thumbnail',
				'thumbnailSource',
				'thumbnailGdriveFileId',
				'gallery',
				'videoUrl',
				'videoType',
				'whatsappPhoneOverride',
				'whatsappContactNameOverride',
				'whatsappAdmins',
				'variantGroupName',
				'variants',
				'buyMessageTemplateOverride',
				'storeAddressOverride',
				'published',
				'categoryId',
				'shippingWeightGrams',
				'originVillageCodeOverride',
				'isFreeShipping',
				'isPreOrder',
				'preOrderOpenAt',
				'preOrderCloseAt',
				'estimatedReadyAt',
				'preOrderDiscountPercent',
				'preOrderAllowAfterClose',
				'preOrderTimeline',
				...PRODUCT_PAYMENT_KEYS,
			]);
			for (const k of Object.keys(body)) {
				if (!allowedFields.has(k)) delete (body as any)[k];
			}
		}

		if (body.slug !== undefined && hasPerm(perms, 'toko.manage')) {
			const ns = slugify(String(body.slug));
			const clash = await StoreProduct.findOne({ slug: ns, _id: { $ne: p._id } }).lean();
			if (clash) return res.status(400).json({ message: 'Slug sudah dipakai' });
			p.slug = ns;
		}
		if (body.name !== undefined) p.name = String(body.name).trim();
		if (body.shortDescription !== undefined) p.shortDescription = String(body.shortDescription).slice(0, 500);
		if (body.descriptionHtml !== undefined) p.descriptionHtml = sanitizeRichHtml(String(body.descriptionHtml));
		if (body.price !== undefined) {
			const price = Number(body.price);
			if (!Number.isFinite(price) || price < 0) return res.status(400).json({ message: 'Harga tidak valid' });
			p.price = price;
		}
		if (body.priceTiers !== undefined) {
			p.priceTiers = normalizePriceTiersInput(body.priceTiers);
		}
		if (body.priceTierMultiples !== undefined) {
			p.priceTierMultiples = !!body.priceTierMultiples;
		}
		if (body.stock !== undefined) {
			p.stock = parseProductStock(body);
		}
		if (body.categoryId !== undefined) {
			const cid = await resolveCategoryIdForWrite(StoreProductCategory, body.categoryId);
			const clearing =
				body.categoryId === null || String(body.categoryId ?? '').trim() === '';
			if (!clearing && cid === null) {
				return res.status(400).json({ message: 'Kategori tidak valid' });
			}
			p.categoryId = cid ?? null;
		}
		if (body.currency !== undefined) p.currency = normalizeProductCurrencyOverride(body.currency);
		if (body.thumbnail !== undefined) p.thumbnail = String(body.thumbnail).trim();
		if (body.thumbnailSource !== undefined) p.thumbnailSource = body.thumbnailSource === 'gdrive' ? 'gdrive' : 'local';
		if (body.thumbnailGdriveFileId !== undefined) p.thumbnailGdriveFileId = String(body.thumbnailGdriveFileId || '');
		if (body.gallery !== undefined) p.gallery = normalizeStoreGalleryInput(body.gallery);
		if (body.videoUrl !== undefined) {
			const vid = validateVideo(String(body.videoUrl));
			if (!vid.ok) return res.status(400).json({ message: 'Video harus link YouTube, Google Drive, atau URL video publik (.mp4/.webm/.mov)' });
			p.videoUrl = String(body.videoUrl);
			p.videoType = vid.type;
		}
		if (body.whatsappPhoneOverride !== undefined) p.whatsappPhoneOverride = String(body.whatsappPhoneOverride || '');
		if (body.whatsappContactNameOverride !== undefined) {
			p.whatsappContactNameOverride = String(body.whatsappContactNameOverride || '');
		}
		if (body.whatsappAdmins !== undefined) {
			p.whatsappAdmins = normalizeStoreWaAdmins(body.whatsappAdmins);
			// override lama digantikan daftar override baru
			p.whatsappPhoneOverride = '';
			p.whatsappContactNameOverride = '';
		}
		if (body.variantGroupName !== undefined) p.variantGroupName = String(body.variantGroupName || '').trim().slice(0, 40);
		if (body.variants !== undefined) p.variants = normalizeVariantsInput(body.variants);
		if (body.buyMessageTemplateOverride !== undefined) {
			p.buyMessageTemplateOverride = String(body.buyMessageTemplateOverride || '');
		}
		if (body.storeAddressOverride !== undefined) p.storeAddressOverride = String(body.storeAddressOverride || '');
		if (body.published !== undefined) p.published = !!body.published;
		if (body.shippingWeightGrams !== undefined) {
			p.shippingWeightGrams =
				body.shippingWeightGrams != null && body.shippingWeightGrams !== ''
					? Math.max(1, Math.floor(Number(body.shippingWeightGrams)))
					: null;
		}
		if (body.originVillageCodeOverride !== undefined) {
			p.originVillageCodeOverride = String(body.originVillageCodeOverride || '').trim();
		}
		if (body.isFreeShipping !== undefined) p.isFreeShipping = !!body.isFreeShipping;
		if (body.disableGlobalDiscount !== undefined) p.disableGlobalDiscount = !!body.disableGlobalDiscount;
		if (body.discountOverride !== undefined) {
			p.discountOverride = parseProductDiscountFromBody({ discountOverride: body.discountOverride });
		}
		const preKeys = new Set([
			'isPreOrder',
			'preOrderOpenAt',
			'preOrderCloseAt',
			'estimatedReadyAt',
			'preOrderDiscountPercent',
			'preOrderAllowAfterClose',
			'preOrderTimeline',
		]);
		if (Object.keys(body).some((k) => preKeys.has(k))) {
			const merged = { ...p.toObject(), ...body };
			const po = parsePreOrderFromBody(merged);
			p.isPreOrder = po.isPreOrder;
			p.preOrderOpenAt = po.preOrderOpenAt;
			p.preOrderCloseAt = po.preOrderCloseAt;
			p.estimatedReadyAt = po.estimatedReadyAt;
			p.preOrderDiscountPercent = po.preOrderDiscountPercent;
			p.preOrderAllowAfterClose = po.preOrderAllowAfterClose;
			p.preOrderTimeline = po.preOrderTimeline;
		}
		if (Object.keys(body).some((k) => PRODUCT_PAYMENT_KEYS.includes(k))) {
			Object.assign(p, parseProductPaymentFromBody({ ...p.toObject(), ...body }));
		}

		p.updatedAt = new Date();
		await p.save();
		await cleanupRemovedStoreMedia(req, oldMediaUrls, getProductMediaUrls(p));
		res.json(p.toObject());
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal memperbarui produk' });
	}
});

router.delete('/admin/products/:id', authenticate, requireTokoManage, async (req, res) => {
	try {
		const { StoreProduct, StoreProductShare } = resolveModels(req);
		// Soft delete: produk hilang dari katalog/keranjang baru, tetapi riwayat pesanan, keranjang lama, dan ulasan
		// tetap bisa menampilkan snapshot. Foto disimpan (dipakai thumbnail keranjang). Slug dibebaskan untuk produk baru.
		const old: any = await StoreProduct.findById(req.params.id).lean();
		if (!old || old.deletedAt) return res.status(404).json({ message: 'Produk tidak ditemukan' });
		await StoreProductShare.deleteMany({ productId: req.params.id });
		await StoreProduct.updateOne(
			{ _id: req.params.id },
			{ $set: { deletedAt: new Date(), deletedSlug: old.slug, published: false, slug: `${old.slug}~del~${Date.now().toString(36)}` } },
		);
		res.json({ ok: true, softDeleted: true });
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal menghapus produk' });
	}
});

router.get('/admin/products/:id/shares', authenticate, requireTokoManage, async (req, res) => {
	try {
		const { StoreProductShare, User } = resolveModels(req);
		const list = await StoreProductShare.find({ productId: req.params.id })
			.populate('targetUserId', 'name username email')
			.lean();
		res.json(list);
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal memuat sharing' });
	}
});

router.post('/admin/products/:id/shares', authenticate, requireTokoManage, async (req, res) => {
	try {
		const { StoreProduct, StoreProductShare, User } = resolveModels(req);
		const product = await StoreProduct.findById(req.params.id);
		if (!product) return res.status(404).json({ message: 'Produk tidak ditemukan' });

		const targetUsername = String(req.body?.username || '').trim().toLowerCase();
		const accessLevel = req.body?.accessLevel === 'edit' ? 'edit' : 'view';
		if (!targetUsername) return res.status(400).json({ message: 'Username wajib' });

		const user = await User.findOne({ username: targetUsername }).lean();
		if (!user) return res.status(404).json({ message: 'User tidak ditemukan' });

		const doc = await StoreProductShare.findOneAndUpdate(
			{ productId: product._id, targetUserId: user._id },
			{
				$set: {
					accessLevel,
					createdBy: req.user!._id,
					updatedAt: new Date(),
				},
			},
			{ upsert: true, new: true },
		).populate('targetUserId', 'name username email');

		res.status(201).json(doc);
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal menyimpan sharing' });
	}
});

router.delete('/admin/shares/:shareId', authenticate, requireTokoManage, async (req, res) => {
	try {
		const { StoreProductShare } = resolveModels(req);
		await StoreProductShare.findByIdAndDelete(req.params.shareId);
		res.json({ ok: true });
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal menghapus sharing' });
	}
});

router.get('/admin/orders', authenticate, requireTokoManage, async (req, res) => {
	try {
		const { StoreOrder } = resolveModels(req);
		const list = await StoreOrder.find({}).sort({ createdAt: -1 }).limit(200).lean();
		res.json(list);
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal memuat order' });
	}
});

/**
 * Admin menandai pesanan Dibayar (dst.) tanpa memverifikasi bukti satu per satu: bukti yang masih
 * menunggu dianggap terverifikasi, sisa tagihan dicatat sebagai pembayaran manual, sehingga
 * paymentStatus=paid, sisa=0, dan Excel/Sheet konsisten.
 */
function settleAsPaidByAdmin(order: any, who: string) {
	const now = new Date();
	const payments: any[] = (order.payments || []).map((p: any) => ({ ...p }));
	for (const p of payments) {
		if (p.status === 'submitted') {
			p.status = 'verified';
			p.verifiedBy = who;
			p.verifiedAt = now;
			p.rejectReason = 'otomatis: status pesanan ditandai Dibayar oleh admin';
		}
	}
	const st = derivePaymentState({ ...order, payments });
	if (st.balanceDue > 0) {
		payments.push({
			id: `pay_${crypto.randomBytes(6).toString('hex')}`,
			kind: st.amountPaid > 0 ? 'balance' : 'full',
			amount: st.balanceDue,
			proofUrl: '',
			method: 'manual',
			channelId: '',
			uploadedAt: now,
			status: 'verified',
			rejectReason: 'ditandai Dibayar oleh admin (tanpa bukti di web)',
			verifiedBy: who,
			verifiedAt: now,
		});
	}
	const fin = derivePaymentState({ ...order, payments });
	return { payments, amountPaid: fin.amountPaid, balanceDue: fin.balanceDue, paymentStatus: fin.paymentStatus };
}

async function restoreOrderStock(StoreProduct: any, order: any) {
	for (const d of order?.stockDecrements || []) {
		if (!d?.productId || !(Number(d.qty) > 0)) continue;
		await giveStock(StoreProduct, d.productId, String(d.variantId || ''), Number(d.qty));
	}
}

async function retakeOrderStock(StoreProduct: any, order: any): Promise<boolean> {
	const done: { productId: any; variantId: string; qty: number }[] = [];
	for (const d of order?.stockDecrements || []) {
		const qty = Number(d?.qty) || 0;
		if (!d?.productId || qty <= 0) continue;
		const vid = String(d.variantId || '');
		const r = await takeStock(StoreProduct, d.productId, vid, qty);
		if (r === 'short') {
			for (const x of done) await giveStock(StoreProduct, x.productId, x.variantId, x.qty);
			return false;
		}
		if (r === 'ok') done.push({ productId: d.productId, variantId: vid, qty });
	}
	return true;
}

const STORE_ORDER_STATUSES = ['pending', 'confirmed', 'preorder', 'paid', 'shipped', 'completed', 'cancelled'] as const;
const STORE_PAYMENT_METHODS = ['', 'transfer', 'qris', 'cash', 'ewallet'];

router.patch('/admin/orders/:orderNo', authenticate, requireTokoManage, async (req, res) => {
	try {
		const { StoreOrder } = resolveModels(req);
		const orderNo = String(req.params.orderNo || '').trim();
		const body = (req.body || {}) as Record<string, unknown>;
		if (!orderNo) return res.status(400).json({ message: 'Nomor pesanan wajib' });
		const { StoreProduct } = resolveModels(req);
		const current: any = await StoreOrder.findOne({ orderNo }).lean();
		if (!current) return res.status(404).json({ message: 'Pesanan tidak ditemukan' });
		// Status opsional: admin juga bisa hanya mengubah metode bayar / tanggal bayar / catatan
		const status = body.status === undefined ? current.status : String(body.status || '').trim();
		if (!STORE_ORDER_STATUSES.includes(status as any)) {
			return res.status(400).json({ message: 'Status tidak valid' });
		}
		const set: Record<string, unknown> = { status, updatedAt: new Date() };
		const who = String((req.user as any)?.name || (req.user as any)?.username || 'admin');
		// Lunas tidak boleh "mundur" ke Menunggu/Dikonfirmasi (untuk membatalkan pakai status Dibatalkan)
		if (current.paymentStatus === 'paid' && ['pending', 'confirmed'].includes(status) && current.status !== status) {
			return res.status(400).json({ message: 'Pesanan sudah lunas — tidak bisa dikembalikan ke Menunggu/Dikonfirmasi. Pakai "Dibatalkan" bila perlu.' });
		}
		// Admin menandai Dibayar/Dikirim/Selesai tanpa verifikasi bukti = sah; data pembayaran disinkronkan agar konsisten
		if (
			['paid', 'shipped', 'completed'].includes(status) &&
			(usesWebPayment(current) || (current.payments || []).length > 0) &&
			!['paid', 'refunded'].includes(String(current.paymentStatus || 'unpaid'))
		) {
			Object.assign(set, settleAsPaidByAdmin(current, who));
		}
		if (body.paymentMethod !== undefined) {
			const pm = String(body.paymentMethod || '');
			if (!STORE_PAYMENT_METHODS.includes(pm)) return res.status(400).json({ message: 'Metode bayar tidak valid' });
			set.paymentMethod = pm;
		}
		if (body.paidAt !== undefined) {
			const d = body.paidAt ? new Date(String(body.paidAt)) : null;
			if (d && Number.isNaN(d.getTime())) return res.status(400).json({ message: 'Tanggal bayar tidak valid' });
			set.paidAt = d;
		}
		if (body.adminNote !== undefined) set.adminNote = String(body.adminNote || '').slice(0, 1000);
		// Dana dikembalikan (kebijakan tim) / tandai permintaan batal sudah ditangani
		if (body.paymentStatus === 'refunded') set.paymentStatus = 'refunded';
		if (body.clearCancelRequest === true) {
			set.cancelRequestedAt = null;
			set.cancelRequestReason = '';
		}
		// Tanggal bayar otomatis saat pertama kali ditandai Dibayar
		if (['paid', 'shipped', 'completed'].includes(status) && !current.paidAt && set.paidAt === undefined) {
			set.paidAt = new Date();
		}
		if (status === 'cancelled' && current.status !== 'cancelled') {
			// Dibatalkan/ditolak → stok dikembalikan (sekali saja)
			if (!current.stockRestoredAt) {
				await restoreOrderStock(StoreProduct, current);
				set.stockRestoredAt = new Date();
			}
		} else if (status !== 'cancelled' && current.status === 'cancelled' && current.stockRestoredAt) {
			// Dibuka lagi → ambil stok lagi; gagal bila stok sudah tidak cukup
			const ok = await retakeOrderStock(StoreProduct, current);
			if (!ok) return res.status(400).json({ message: 'Stok tidak mencukupi untuk membuka kembali pesanan' });
			set.stockRestoredAt = null;
		}
		const order = await StoreOrder.findOneAndUpdate({ orderNo }, { $set: set }, { new: true }).lean();
		queueSheetSync(req, orderNo, { stock: status === 'cancelled' || current.status === 'cancelled' });
		if (status !== current.status) {
			const kindByStatus: Record<string, StoreEmailKind> = {
				confirmed: 'status_confirmed',
				preorder: 'status_preorder',
				paid: 'status_paid',
				shipped: 'status_shipped',
				completed: 'status_completed',
				cancelled: 'cancelled',
			};
			const k = kindByStatus[status];
			if (k) {
				// Tandai "kabar ini harus sampai": job per jam menyusul bila pengiriman gagal/terlewat.
				if (k !== 'cancelled') await StoreOrder.updateOne({ orderNo }, { $push: { emailLog: { key: `want:${k}`, at: new Date() } } });
				sendBuyerEmail(req, orderNo, k, k === 'cancelled' ? { cancelledBy: 'admin' } : {});
			}
		}
		res.json(order);
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal memperbarui pesanan' });
	}
});

// ── Pembayaran: bukti bayar, verifikasi admin, pembatalan (shared/store-payment.ts) ──

/** Pesanan milik pembeli: token invoice (?inv= / body.inv), akun pembeli yang login, atau cookie sesi yang sama. */
async function findOwnedOrder(req: Request, res: Response, orderNo: string): Promise<any | null> {
	const { StoreOrder } = resolveModels(req);
	const inv = String(req.query.inv || (req.body as any)?.inv || '').trim();
	if (inv.length >= 32) {
		const o = await StoreOrder.findOne({ orderNo, invoiceAccessToken: inv });
		if (o) return o;
	}
	const buyerId = await getBuyerId(req);
	if (buyerId) {
		const o = await StoreOrder.findOne({ orderNo, buyerId: { $in: await (await import('../services/account-link')).linkedBuyerIds(buyerId) } });
		if (o) return o;
	}
	const { sessionKeyHash } = await getOrCreateGuestSession(req, res);
	return StoreOrder.findOne({ orderNo, guestSessionKeyHash: sessionKeyHash });
}

/** Terapkan status bayar hasil hitung ulang + status pesanan otomatis (tidak pernah memundurkan status). */
function applyDerivedPayment(order: any) {
	const st = derivePaymentState(order);
	order.amountPaid = st.amountPaid;
	order.balanceDue = st.balanceDue;
	if (order.paymentStatus !== 'refunded') order.paymentStatus = st.paymentStatus;
	const early = ['pending', 'confirmed'].includes(order.status);
	if (st.paymentStatus === 'paid') {
		if (!order.paidAt) order.paidAt = new Date();
		if (early || (order.status === 'preorder' && !order.hasPreOrderItems)) {
			order.status = order.hasPreOrderItems ? 'preorder' : 'paid';
		}
	} else if (st.paymentStatus === 'dp_verified' || st.paymentStatus === 'balance_awaiting_verification') {
		if (early) order.status = 'preorder';
	}
	return st;
}

const PROOF_MAX_PER_KIND = 5;

router.post('/orders/:orderNo/payment-proof', storeProofUploadRateLimiter, (req, res) => {
	paymentProofUploadMiddleware.single('image')(req, res, async (err: any) => {
		try {
			if (err) {
				const tooBig = err?.code === 'LIMIT_FILE_SIZE';
				return res.status(400).json({ message: tooBig ? 'Ukuran gambar maksimal 5 MB' : 'Upload gagal' });
			}
			const orderNo = String(req.params.orderNo || '').trim();
			const order = await findOwnedOrder(req, res, orderNo);
			if (!order) return res.status(404).json({ message: 'Pesanan tidak ditemukan' });
			if (order.status === 'cancelled') return res.status(400).json({ message: 'Pesanan sudah dibatalkan' });
			if (!req.file) return res.status(400).json({ message: 'Pilih foto bukti bayar' });

			const st = derivePaymentState(order);
			if (!st.nextKind) {
				return res.status(409).json({
					message: st.paymentStatus === 'paid' ? 'Pesanan sudah lunas' : 'Bukti sebelumnya masih menunggu verifikasi admin',
				});
			}
			const sameKind = (order.payments || []).filter((p: any) => p.kind === st.nextKind).length;
			if (sameKind >= PROOF_MAX_PER_KIND) {
				return res.status(429).json({ message: 'Batas upload bukti tercapai. Hubungi admin lewat WhatsApp.' });
			}
			const snap: any[] = order.paymentChannelsSnapshot || [];
			const channelId = String((req.body as any)?.channelId || '');
			if (channelId && !snap.some((c) => c.id === channelId)) {
				return res.status(400).json({ message: 'Metode bayar tidak valid' });
			}

			let image: Buffer;
			try {
				image = await processStorePaymentProof(req.file);
			} catch {
				return res.status(400).json({ message: 'File harus berupa gambar (JPG/PNG/WebP/HEIC)' });
			}
			const paymentId = `pay_${crypto.randomBytes(6).toString('hex')}`;
			const { StorePaymentProof } = resolveModels(req);
			await StorePaymentProof.create({ orderNo, paymentId, mimeType: 'image/webp', size: image.length, data: image });
			order.payments.push({
				id: paymentId,
				kind: st.nextKind,
				amount: amountForKind(order, st.nextKind, st.amountPaid),
				proofUrl: `db:${paymentId}`,
				method: 'proof',
				channelId,
				uploadedAt: new Date(),
				status: 'submitted',
			});
			applyDerivedPayment(order);
			order.updatedAt = new Date();
			await order.save();
			queueSheetSync(req, orderNo);
			sendBuyerEmail(req, orderNo, 'proof_received');
			notifyStoreAdmins(req, 'store_order', {
				title: `Bukti bayar ${orderNo}`,
				description: `${order.customerName} mengirim bukti ${st.nextKind === 'dp' ? 'DP' : st.nextKind === 'balance' ? 'pelunasan' : 'pembayaran'} — cek & verifikasi`,
				actionUrl: '/dashboard/toko?tab=orders',
				tag: 'toko',
			});
			res.json(stripInvoiceTokenFromOrder(order.toObject()));
		} catch (e) {
			console.error(e);
			res.status(500).json({ message: 'Gagal mengirim bukti bayar' });
		}
	});
});

async function sendProofFile(req: Request, res: Response, order: any) {
	const paymentId = String(req.params.paymentId || '');
	const pay = (order?.payments || []).find((p: any) => p.id === paymentId);
	if (!pay?.proofUrl) return res.status(404).json({ message: 'Bukti tidak ditemukan' });
	const { StorePaymentProof } = resolveModels(req);
	const doc: any = await StorePaymentProof.findOne({ orderNo: order.orderNo, paymentId }).lean();
	if (!doc?.data) return res.status(404).json({ message: 'Bukti tidak ditemukan' });
	res.set('Cache-Control', 'private, no-store');
	res.set('X-Content-Type-Options', 'nosniff');
	res.set('Content-Disposition', `inline; filename="bukti-${order.orderNo}-${paymentId}.webp"`);
	const buf = Buffer.isBuffer(doc.data) ? doc.data : Buffer.from(doc.data.buffer || doc.data);
	return res.type('image/webp').send(buf);
}

router.get('/orders/:orderNo/payment-proof/:paymentId', async (req, res) => {
	try {
		const order = await findOwnedOrder(req, res, String(req.params.orderNo || '').trim());
		if (!order) return res.status(404).json({ message: 'Pesanan tidak ditemukan' });
		return sendProofFile(req, res, order);
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal memuat bukti' });
	}
});

router.get('/admin/orders/:orderNo/payment-proof/:paymentId', authenticate, requireStoreDashboard, async (req, res) => {
	try {
		const { StoreOrder } = resolveModels(req);
		const order = await StoreOrder.findOne({ orderNo: String(req.params.orderNo || '').trim() }).lean();
		if (!order) return res.status(404).json({ message: 'Pesanan tidak ditemukan' });
		return sendProofFile(req, res, order);
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal memuat bukti' });
	}
});

/**
 * Pembeli membatalkan: belum ada pembayaran → batal langsung (stok kembali).
 * Sudah ada bukti/pembayaran → hanya menjadi permintaan pembatalan ke admin (kebijakan tim).
 */
router.post('/orders/:orderNo/cancel', storeOrderActionRateLimiter, async (req, res) => {
	try {
		const { StoreProduct } = resolveModels(req);
		const orderNo = String(req.params.orderNo || '').trim();
		const order = await findOwnedOrder(req, res, orderNo);
		if (!order) return res.status(404).json({ message: 'Pesanan tidak ditemukan' });
		if (order.status === 'cancelled') return res.status(400).json({ message: 'Pesanan sudah dibatalkan' });
		const reason = String((req.body as any)?.reason || '').trim().slice(0, 300);
		const hasPayment = (order.payments || []).some((p: any) => p.status !== 'rejected');
		const canSelfCancel = !hasPayment && ['pending', 'confirmed'].includes(order.status);
		if (canSelfCancel) {
			// Klaim atomik: klik ganda/permintaan paralel tidak boleh mengembalikan stok dua kali.
			const { StoreOrder } = resolveModels(req);
			const restoredAt = new Date();
			const claim = await StoreOrder.updateOne(
				{
					_id: order._id,
					status: { $in: ['pending', 'confirmed'] },
					$or: [{ stockRestoredAt: null }, { stockRestoredAt: { $exists: false } }],
				},
				{ $set: { status: 'cancelled', stockRestoredAt: restoredAt } },
			);
			if (claim.modifiedCount === 1) {
				await restoreOrderStock(StoreProduct, order);
				order.stockRestoredAt = restoredAt;
			} else {
				// Stok sudah pernah dikembalikan sebelumnya: cukup ubah status, tanpa mengembalikan stok lagi.
				const flip = await StoreOrder.updateOne(
					{ _id: order._id, status: { $in: ['pending', 'confirmed'] } },
					{ $set: { status: 'cancelled' } },
				);
				if (flip.modifiedCount !== 1) {
					return res.status(409).json({ message: 'Pesanan sedang diproses atau sudah dibatalkan' });
				}
			}
			order.status = 'cancelled';
			order.adminNote = `${order.adminNote ? `${order.adminNote}\n` : ''}Dibatalkan pembeli${reason ? `: ${reason}` : ''}`.slice(0, 1000);
			await order.save();
			queueSheetSync(req, orderNo, { stock: true });
			sendBuyerEmail(req, orderNo, 'cancelled', { cancelledBy: 'buyer', reason });
			notifyStoreAdmins(req, 'store_order', {
				title: `Pesanan ${orderNo} dibatalkan pembeli`,
				description: reason || `${order.customerName} membatalkan sebelum membayar`,
				actionUrl: '/dashboard/toko?tab=orders',
				tag: 'toko',
			});
			return res.json({ cancelled: true, order: stripInvoiceTokenFromOrder(order.toObject()) });
		}
		if (order.cancelRequestedAt) return res.status(409).json({ message: 'Permintaan pembatalan sudah dikirim ke admin' });
		order.cancelRequestedAt = new Date();
		order.cancelRequestReason = reason;
		await order.save();
		sendBuyerEmail(req, orderNo, 'cancel_requested');
		notifyStoreAdmins(req, 'store_order', {
			title: `Permintaan batal ${orderNo}`,
			description: `${order.customerName} (${order.customerPhone}) minta pembatalan${reason ? `: ${reason}` : ''} — pesanan sudah ada pembayaran`,
			actionUrl: '/dashboard/toko?tab=orders',
			tag: 'toko',
		});
		return res.json({ cancelled: false, requested: true, order: stripInvoiceTokenFromOrder(order.toObject()) });
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal memproses pembatalan' });
	}
});

/** Pembeli menambahkan / mengganti email pesanannya agar kabar status dikirim ke sana. */
router.post('/orders/:orderNo/email', storeOrderActionRateLimiter, async (req, res) => {
	try {
		const orderNo = String(req.params.orderNo || '').trim();
		const order = await findOwnedOrder(req, res, orderNo);
		if (!order) return res.status(404).json({ message: 'Pesanan tidak ditemukan' });
		const email = normalizeEmail((req.body as any)?.email);
		if (!EMAIL_RE.test(email)) return res.status(400).json({ message: 'Format email tidak valid' });
		order.customerEmail = email;
		await order.save();
		sendBuyerEmail(req, orderNo, 'email_added');
		res.json(stripInvoiceTokenFromOrder(order.toObject()));
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal menyimpan email' });
	}
});

/** Admin: verifikasi / tolak bukti bayar. */
router.patch('/admin/orders/:orderNo/payments/:paymentId', authenticate, requireTokoManage, async (req, res) => {
	try {
		const { StoreOrder } = resolveModels(req);
		const orderNo = String(req.params.orderNo || '').trim();
		const order: any = await StoreOrder.findOne({ orderNo });
		if (!order) return res.status(404).json({ message: 'Pesanan tidak ditemukan' });
		const pay = (order.payments || []).find((p: any) => p.id === String(req.params.paymentId || ''));
		if (!pay) return res.status(404).json({ message: 'Pembayaran tidak ditemukan' });
		const action = String(req.body?.action || '');
		const who = String((req.user as any)?.name || (req.user as any)?.username || 'admin');
		// Pesanan yang sudah lunas tidak bisa "mundur" ke tahap verifikasi; bukti yang sudah diputuskan tidak diproses dua kali
		if (order.paymentStatus === 'paid' || order.paymentStatus === 'refunded') {
			return res.status(409).json({ message: 'Pesanan sudah lunas / selesai dibayar — verifikasi tidak bisa diubah lagi' });
		}
		if (pay.status !== 'submitted') return res.status(409).json({ message: 'Bukti ini sudah diproses' });
		if (action === 'verify') {
			// Admin boleh mengoreksi nominal sesuai uang yang benar-benar masuk
			if (req.body?.amount !== undefined) {
				const amt = Math.round(Number(req.body.amount));
				if (!Number.isFinite(amt) || amt <= 0) return res.status(400).json({ message: 'Nominal tidak valid' });
				pay.amount = amt;
			}
			pay.status = 'verified';
			pay.rejectReason = '';
		} else if (action === 'reject') {
			const reason = String(req.body?.reason || '').trim().slice(0, 300);
			if (!reason) return res.status(400).json({ message: 'Alasan penolakan wajib diisi' });
			pay.status = 'rejected';
			pay.rejectReason = reason;
		} else {
			return res.status(400).json({ message: 'Aksi tidak valid' });
		}
		pay.verifiedBy = who;
		pay.verifiedAt = new Date();
		const stamp = new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' });
		order.adminNote = `${order.adminNote ? `${order.adminNote}\n` : ''}[${stamp}] ${who}: ${action === 'verify' ? 'verifikasi' : 'tolak'} ${pay.kind} ${formatStoreMoney(pay.amount, 'IDR')}${pay.rejectReason ? ` — ${pay.rejectReason}` : ''}`.slice(-1000);
		order.markModified('payments');
		applyDerivedPayment(order);
		await order.save();
		queueSheetSync(req, orderNo);
		if (action === 'verify') sendBuyerEmail(req, orderNo, 'payment_verified', { verifiedKind: pay.kind, verifiedAmount: pay.amount });
		else sendBuyerEmail(req, orderNo, 'payment_rejected', { reason: pay.rejectReason });
		res.json(order.toObject());
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal memperbarui pembayaran' });
	}
});

/** Admin: catat pembayaran manual (tunai / transfer yang dikonfirmasi di luar web) — langsung terverifikasi. */
router.post('/admin/orders/:orderNo/payments', authenticate, requireTokoManage, async (req, res) => {
	try {
		const { StoreOrder } = resolveModels(req);
		const orderNo = String(req.params.orderNo || '').trim();
		const order: any = await StoreOrder.findOne({ orderNo });
		if (!order) return res.status(404).json({ message: 'Pesanan tidak ditemukan' });
		if (order.paymentStatus === 'paid') return res.status(409).json({ message: 'Pesanan sudah lunas' });
		const amount = Math.round(Number(req.body?.amount));
		if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ message: 'Nominal tidak valid' });
		const st = derivePaymentState(order);
		const kind = ['dp', 'full', 'balance'].includes(req.body?.kind) ? req.body.kind : st.nextKind || 'balance';
		const who = String((req.user as any)?.name || (req.user as any)?.username || 'admin');
		order.payments.push({
			id: `pay_${crypto.randomBytes(6).toString('hex')}`,
			kind,
			amount,
			proofUrl: '',
			method: 'manual',
			channelId: String(req.body?.channelId || '').slice(0, 40),
			uploadedAt: new Date(),
			status: 'verified',
			rejectReason: String(req.body?.note || '').slice(0, 300),
			verifiedBy: who,
			verifiedAt: new Date(),
		});
		applyDerivedPayment(order);
		await order.save();
		queueSheetSync(req, orderNo);
		sendBuyerEmail(req, orderNo, 'payment_verified', { verifiedKind: kind, verifiedAmount: amount });
		res.json(order.toObject());
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal mencatat pembayaran' });
	}
});

/** Admin: daftar pesanan berisi item pre-order (riwayat PO, status DP/lunas, kontak). */
router.get('/admin/preorders', authenticate, requireStoreDashboard, async (req, res) => {
	try {
		const { StoreOrder } = resolveModels(req);
		const filter: Record<string, unknown> = { hasPreOrderItems: true };
		const ps = String(req.query.paymentStatus || '');
		if (ps && (STORE_PAYMENT_STATUSES as readonly string[]).includes(ps)) filter.paymentStatus = ps;
		if (req.query.overdue === '1') {
			filter.settleBy = { $lt: new Date() };
			filter.paymentStatus = { $nin: ['paid', 'refunded'] };
		}
		if (req.query.includeCancelled !== '1') filter.status = { $ne: 'cancelled' };
		const list = await StoreOrder.find(filter).sort({ createdAt: -1 }).limit(500).lean();
		res.json(list.map((o: any) => stripInvoiceTokenFromOrder(o)));
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal memuat pre-order' });
	}
});

// ── Sinkron Google Sheet (cermin database) ──

/**
 * Kolom pembayaran untuk Excel/Sheet. Pesanan lama (sebelum fitur pembayaran) tidak punya
 * riwayat bayar: status Dibayar/Dikirim/Selesai dianggap lunas.
 */
function paymentExportFields(o: any) {
	const legacyPaid = !(o.payments || []).length && ['paid', 'shipped', 'completed'].includes(o.status);
	const total = Number(o.total) || 0;
	const snap: any[] = o.paymentChannelsSnapshot || [];
	const usedIds = new Set((o.payments || []).filter((p: any) => p.status === 'verified').map((p: any) => p.channelId));
	const used = snap.filter((c) => usedIds.has(c.id));
	return {
		paymentPlan: o.paymentPlan || 'full',
		channelTitle: (used.length ? used : snap).map((c) => channelTitle(c)).join(', '),
		dpAmount: Number(o.dpAmount) || 0,
		amountPaid: legacyPaid ? total : Number(o.amountPaid) || 0,
		balanceDue: legacyPaid ? 0 : o.balanceDue != null ? Number(o.balanceDue) : total,
		paymentStatus: legacyPaid ? 'paid' : o.paymentStatus || 'unpaid',
		settleBy: o.settleBy || null,
		hasPreOrderItems: !!o.hasPreOrderItems,
	};
}

function sheetOrderFrom(req: Request, o: any, settings: any) {
	const base = publicBaseUrl(req);
	const storePath = normalizeStorePath(settings?.navbarPath);
	return {
		orderNo: o.orderNo,
		createdAt: o.createdAt,
		customerName: o.customerName,
		customerPhone: o.customerPhone,
		fulfillment: o.fulfillment,
		shippingAddress: o.shippingAddress,
		whatsappAdminName: o.whatsappAdminName,
		shippingCost: o.shippingCost,
		taxAmount: o.taxAmount,
		status: o.status,
		paymentMethod: o.paymentMethod,
		paidAt: o.paidAt,
		adminNote: o.adminNote,
		invoiceUrl: `${base}${storePath}/order/${encodeURIComponent(o.orderNo)}?inv=${encodeURIComponent(o.invoiceAccessToken || '')}`,
		...paymentExportFields(o),
		items: (o.items || []).map((it: any) => ({
			name: it.name,
			variantLabel: orderLineVariantText(it),
			qty: it.qty,
			unitPrice: it.unitPrice,
		})),
	};
}

async function stockRowsFor(req: Request) {
	const { StoreProduct } = resolveModels(req);
	const products: any[] = await StoreProduct.find({}).select('name stock variants').sort({ name: 1 }).lean();
	return products.flatMap((p) => {
		const vs = activeVariants(p);
		if (vs.length) {
			return vs.map((v) => ({ product: `${p.name} (${v.label})`, stock: isStoreStockUnlimited(v.stock) ? null : Number(v.stock) }));
		}
		return [{ product: p.name, stock: isStoreStockUnlimited(p.stock) ? null : Number(p.stock) }];
	});
}

/** Kirim pesanan (+ stok terbaru) ke Google Sheet bila diatur. Tidak pernah menghambat respons. */
function queueSheetSync(req: Request, orderNo: string, opts: { stock?: boolean } = {}) {
	void (async () => {
		try {
			const settings: any = await ensureSettings(req);
			const sheetId = String(settings?.googleSheetId || '');
			if (!sheetId || settings?.googleSheetSyncEnabled === false) return;
			const { StoreOrder } = resolveModels(req);
			const o: any = await StoreOrder.findOne({ orderNo }).lean();
			const { syncOrderToSheet, syncStockToSheet, consumeGridExpanded } = await import('../services/store-sheet-sync');
			if (o) await syncOrderToSheet(sheetId, sheetOrderFrom(req, o, settings));
			if (opts.stock) await syncStockToSheet(sheetId, await stockRowsFor(req));
			// Kolom sheet baru saja diperluas → tulis ulang pesanan yang tertinggal selama sinkron gagal.
			if (consumeGridExpanded(sheetId)) await resyncStoreSheet(req);
		} catch (e) {
			console.error('queueSheetSync:', e);
		}
	})();
}

/** Tulis ulang semua pesanan + stok ke Google Sheet (route resync & skrip ops). count -1 = sheet belum diatur. */
async function resyncStoreSheet(req: any): Promise<{ ok: boolean; count: number; message?: string }> {
	const settings: any = await ensureSettings(req);
	const id = String(settings?.googleSheetId || '');
	if (!id) return { ok: false, count: -1, message: 'Google Sheet belum diatur' };
	const { StoreOrder } = resolveModels(req);
	const { syncOrderToSheet, syncStockToSheet, getSheetSyncStatus } = await import('../services/store-sheet-sync');
	const orders: any[] = await StoreOrder.find({}).sort({ createdAt: 1 }).limit(5000).lean();
	for (const o of orders) await syncOrderToSheet(id, sheetOrderFrom(req, o, settings));
	await syncStockToSheet(id, await stockRowsFor(req));
	const st = getSheetSyncStatus(id);
	if (st.lastError && (!st.lastOkAt || st.lastErrorAt! > st.lastOkAt)) return { ok: false, count: orders.length, message: st.lastError };
	return { ok: true, count: orders.length };
}

export async function resyncStoreSheetForSite(ctx: { tenantModels?: any; tenantDbName?: string; tenantSlug?: string; host?: string } = {}) {
	const req: any = {
		tenantModels: ctx.tenantModels,
		isTenantRequest: !!ctx.tenantModels,
		tenantDbName: ctx.tenantDbName,
		tenantSlug: ctx.tenantSlug || '',
		protocol: 'https',
		headers: { host: ctx.host || 'himatif-encoder.com' },
		get(h: string) { return h.toLowerCase() === 'host' ? ctx.host || 'himatif-encoder.com' : undefined; },
	};
	return resyncStoreSheet(req);
}

// ── Pelanggan (akun pembeli yang pernah memesan di toko INI) ──
// Akun pembeli global di DB utama; daftar per toko diambil dari StoreOrder.buyerId DB toko yang aktif,
// sehingga admin toko komunitas hanya melihat pembeli tokonya sendiri.
function maskEmail(e: string): string {
	const [u, d] = String(e || '').split('@');
	if (!d) return '***';
	const dm = d.split('.');
	return `${u.slice(0, 2)}***@${(dm[0] || '').slice(0, 2)}***.${dm.slice(1).join('.') || ''}`;
}
const maskPhone = (p: string) => (p ? `${String(p).slice(0, 4)}****${String(p).slice(-2)}` : '');

async function canManageCustomers(req: Request) {
	return hasPerm(await getEffectivePermissions(req), 'toko.customers.manage');
}

function customerRow(c: any, stats: any, full: boolean) {
	return {
		id: String(c._id),
		name: c.name || '',
		email: full ? c.email : maskEmail(c.email),
		phone: full ? c.phone || '' : maskPhone(c.phone || ''),
		status: c.status,
		loginMethods: [c.passwordHash ? 'email' : '', c.googleSub ? 'google' : ''].filter(Boolean),
		createdAt: c.createdAt,
		lastLoginAt: c.lastLoginAt,
		orders: stats?.orders || 0,
		totalSpent: stats?.totalSpent || 0,
		lastOrderAt: stats?.lastOrderAt || null,
	};
}

router.get('/admin/customers', authenticate, requireCustomersView, async (req, res) => {
	try {
		const { StoreOrder } = resolveModels(req);
		const full = await canManageCustomers(req);
		const stats: any[] = await StoreOrder.aggregate([
			{ $match: { buyerId: { $ne: null } } },
			{
				$group: {
					_id: '$buyerId',
					orders: { $sum: 1 },
					totalSpent: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 0, '$total'] } },
					lastOrderAt: { $max: '$createdAt' },
				},
			},
		]);
		const byId = new Map(stats.map((x) => [String(x._id), x]));
		const q = String(req.query.q || '').trim().slice(0, 80);
		const filter: any = { _id: { $in: stats.map((x) => x._id) }, status: { $ne: 'deleted' } };
		if (q) {
			const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
			filter.$or = [{ name: re }, { email: re }, { phone: re }];
		}
		const customers: any[] = await (mainDbModels as any).Customer.find(filter).lean();
		const rows = customers
			.map((c) => customerRow(c, byId.get(String(c._id)), full))
			.sort((a, b) => new Date(b.lastOrderAt || 0).getTime() - new Date(a.lastOrderAt || 0).getTime());
		const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
		const limit = 20;
		res.json({ items: rows.slice((page - 1) * limit, page * limit), total: rows.length, page, limit, canManage: full });
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal memuat pelanggan' });
	}
});

router.get('/admin/customers/:id', authenticate, requireCustomersView, async (req, res) => {
	try {
		const { StoreOrder } = resolveModels(req);
		if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(404).json({ message: 'Pelanggan tidak ditemukan' });
		const orders: any[] = await StoreOrder.find({ buyerId: req.params.id })
			.sort({ createdAt: -1 })
			.limit(50)
			.select('orderNo total status paymentStatus createdAt items.name items.qty')
			.lean();
		// Hanya pembeli yang pernah memesan di toko ini
		if (!orders.length) return res.status(404).json({ message: 'Pelanggan tidak ditemukan' });
		const c: any = await (mainDbModels as any).Customer.findById(req.params.id).lean();
		if (!c || c.status === 'deleted') return res.status(404).json({ message: 'Pelanggan tidak ditemukan' });
		const full = await canManageCustomers(req);
		const totalSpent = orders.filter((o) => o.status !== 'cancelled').reduce((n, o) => n + (Number(o.total) || 0), 0);
		res.json({ customer: customerRow(c, { orders: orders.length, totalSpent, lastOrderAt: orders[0]?.createdAt }, full), orders, canManage: full });
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal memuat pelanggan' });
	}
});

router.patch('/admin/customers/:id/status', authenticate, requireCustomersView, async (req, res) => {
	try {
		if (!(await canManageCustomers(req))) return res.status(403).json({ message: 'Perlu permission toko.customers.manage' });
		// Akun pembeli berlaku di semua toko → blokir hanya dari toko utama
		if ((req as any).isTenantRequest) return res.status(403).json({ message: 'Blokir akun pembeli hanya bisa dari dashboard toko utama' });
		const status = String(req.body?.status || '');
		if (!['active', 'blocked'].includes(status)) return res.status(400).json({ message: 'Status tidak valid' });
		if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(404).json({ message: 'Pelanggan tidak ditemukan' });
		const { StoreOrder } = resolveModels(req);
		if (!(await StoreOrder.exists({ buyerId: req.params.id }))) return res.status(404).json({ message: 'Pelanggan tidak ditemukan' });
		const M = mainDbModels as any;
		const c: any = await M.Customer.findById(req.params.id);
		if (!c || c.status === 'deleted' || c.status === 'pending') return res.status(404).json({ message: 'Pelanggan tidak ditemukan' });
		c.status = status;
		if (status === 'blocked') {
			c.tokenVersion = (c.tokenVersion || 0) + 1; // keluarkan dari semua perangkat
			await M.CustomerSession.updateMany({ customerId: c._id, revokedAt: null }, { $set: { revokedAt: new Date() } });
		}
		await c.save();
		console.log(`[store-customers] ${String((req.user as any)?.username || '')} → ${status} ${c._id}`);
		res.json({ ok: true, status });
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal mengubah status pelanggan' });
	}
});

router.get('/admin/sheet-sync', authenticate, requireTokoManage, async (req, res) => {
	const settings: any = await ensureSettings(req);
	const id = String(settings?.googleSheetId || '');
	const { getSheetSyncStatus } = await import('../services/store-sheet-sync');
	res.json({
		googleSheetId: id,
		enabled: !!id && settings?.googleSheetSyncEnabled !== false,
		status: id ? getSheetSyncStatus(id) : null,
	});
});

router.post('/admin/sheet-sync/test', authenticate, requireTokoManage, async (req, res) => {
	const { extractSpreadsheetId, testSheetAccess } = await import('../services/store-sheet-sync');
	const settings: any = await ensureSettings(req);
	const id = extractSpreadsheetId(req.body?.googleSheetId || settings?.googleSheetId);
	if (!id) return res.status(400).json({ message: 'Link / ID Google Sheet tidak valid' });
	const r = await testSheetAccess(id);
	res.status(r.ok ? 200 : 400).json(r);
});

/** Tulis ulang semua pesanan + stok ke sheet (dipakai pertama kali / bila sempat gagal). */
router.post('/admin/sheet-sync/resync', authenticate, requireTokoManage, async (req, res) => {
	try {
		const r = await resyncStoreSheet(req);
		if (!r.ok) return res.status(r.count < 0 ? 400 : 502).json({ message: r.message, count: Math.max(0, r.count) });
		res.json({ ok: true, count: r.count });
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Sinkron ulang gagal' });
	}
});

/**
 * Export rekap pesanan ke Excel (format template Rekap Toko).
 * Query: from, to (YYYY-MM-DD, WIB, inklusif), status (kode status, opsional).
 */
router.get('/admin/orders/export.xlsx', authenticate, requireTokoManage, async (req, res) => {
	try {
		const { StoreOrder, StoreProduct } = resolveModels(req);
		const settings: any = await ensureSettings(req);
		const filter: any = {};
		const from = String(req.query.from || '').trim();
		const to = String(req.query.to || '').trim();
		const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
		if (from || to) {
			filter.createdAt = {};
			if (isDate(from)) filter.createdAt.$gte = new Date(`${from}T00:00:00+07:00`);
			if (isDate(to)) filter.createdAt.$lte = new Date(`${to}T23:59:59.999+07:00`);
		}
		const status = String(req.query.status || '').trim();
		if (status && STORE_ORDER_STATUSES.includes(status as any)) filter.status = status;
		const orders: any[] = await StoreOrder.find(filter).sort({ createdAt: 1 }).limit(5000).lean();
		const base = publicBaseUrl(req);
		const storePath = normalizeStorePath(settings?.navbarPath);
		const products: any[] = await StoreProduct.find({}).select('name stock variants').sort({ name: 1 }).lean();
		const stock = products.flatMap((p) => {
			const vs = activeVariants(p);
			if (vs.length) {
				return vs.map((v) => ({ product: `${p.name} (${v.label})`, stock: isStoreStockUnlimited(v.stock) ? null : Number(v.stock) }));
			}
			return [{ product: p.name, stock: isStoreStockUnlimited(p.stock) ? null : Number(p.stock) }];
		});
		const { buildStoreRecapWorkbook } = await import('../services/store-order-export');
		const periodLabel =
			from || to ? `${from || 'awal'} s/d ${to || 'sekarang'}${status ? ` · status ${status}` : ''}` : `Semua pesanan${status ? ` · status ${status}` : ''}`;
		const buf = await buildStoreRecapWorkbook({
			storeName: String(settings?.navbarLabel || 'Toko'),
			periodLabel,
			orders: orders.map((o) => ({
				orderNo: o.orderNo,
				createdAt: o.createdAt,
				customerName: o.customerName,
				customerPhone: o.customerPhone,
				fulfillment: o.fulfillment,
				shippingAddress: o.shippingAddress,
				whatsappAdminName: o.whatsappAdminName,
				shippingCost: o.shippingCost,
				taxAmount: o.taxAmount,
				total: o.total,
				status: o.status,
				paymentMethod: o.paymentMethod,
				paidAt: o.paidAt,
				adminNote: o.adminNote,
				invoiceUrl: `${base}${storePath}/order/${encodeURIComponent(o.orderNo)}?inv=${encodeURIComponent(o.invoiceAccessToken || '')}`,
				...paymentExportFields(o),
				items: (o.items || []).map((it: any) => ({
					name: it.name,
					variantLabel: orderLineVariantText(it),
					qty: it.qty,
					unitPrice: it.unitPrice,
					lineSubtotal: it.lineSubtotal,
				})),
			})),
			stock,
		});
		const stamp = new Date().toISOString().slice(0, 10);
		res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
		res.setHeader('Content-Disposition', `attachment; filename="rekap-toko-${stamp}.xlsx"`);
		res.setHeader('Cache-Control', 'no-store');
		res.send(buf);
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal membuat file Excel' });
	}
});

router.delete('/admin/orders/:orderNo', authenticate, requireTokoManage, async (req, res) => {
	try {
		const { StoreOrder } = resolveModels(req);
		const orderNo = String(req.params.orderNo || '').trim();
		if (!orderNo) return res.status(400).json({ message: 'Nomor pesanan wajib' });
		const { StoreProduct } = resolveModels(req);
		const existing: any = await StoreOrder.findOne({ orderNo }).lean();
		if (!existing) return res.status(404).json({ message: 'Pesanan tidak ditemukan' });
		// Hapus pesanan yang belum selesai/dibatalkan → kembalikan stoknya
		if (!existing.stockRestoredAt && !['completed', 'cancelled'].includes(existing.status)) {
			await restoreOrderStock(StoreProduct, existing);
		}
		const r = await StoreOrder.deleteOne({ orderNo });
		await resolveModels(req).StorePaymentProof.deleteMany({ orderNo });
		if (r.deletedCount !== 1) return res.status(404).json({ message: 'Pesanan tidak ditemukan' });
		res.json({ ok: true });
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal menghapus pesanan' });
	}
});

router.delete('/admin/orders', authenticate, requireTokoManage, async (req, res) => {
	try {
		const confirm = (req.body as any)?.confirm === true || String(req.query.confirm) === 'true';
		if (!confirm) {
			return res.status(400).json({ message: 'Konfirmasi wajib: kirim { "confirm": true }' });
		}
		const { StoreOrder } = resolveModels(req);
		const r = await StoreOrder.deleteMany({});
		res.json({ ok: true, deletedCount: r.deletedCount ?? 0 });
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal menghapus semua pesanan' });
	}
});

// ── Cart (guest) ──

/** Alasan baris keranjang tidak bisa dibeli (null = bisa). Teks tampilan ada di klien. */
type CartUnavailable = 'hidden' | 'removed' | 'variant_gone' | 'closed';

router.get('/cart', async (req, res) => {
	try {
		const { GuestStoreSession, StoreProduct, StoreBundle } = resolveModels(req);
		const { doc } = await getOrCreateGuestSession(req, res);
		const settings: any = await ensureSettings(req);
		const defCur = normalizeStoreCurrency(settings?.defaultCurrency);
		const now = new Date();
		const campaigns = await listActiveCampaigns(req);
		const items: any[] = [];
		for (const row of doc.cartItems || []) {
			const qty = Math.max(1, Math.floor(Number(row.qty) || 1));
			const lineKind = row.lineKind === 'bundle' || row.bundleId ? 'bundle' : 'product';
			if (lineKind === 'bundle') {
				const b = await StoreBundle.findById(row.bundleId || null).lean();
				const sels = ((row as any).selections || []) as BundleSelection[];
				const gone = (reason: CartUnavailable) =>
					items.push({
						lineKind: 'bundle',
						lineKey: bundleLineKey(row.bundleId, sels),
						bundleId: String(row.bundleId || ''),
						selections: sels,
						slug: b?.slug || '',
						name: b?.name || 'Paket bundling',
						variantLabel: '',
						thumbnail: b?.thumbnail || '',
						qty,
						price: 0,
						unitPrice: 0,
						lineSubtotal: 0,
						currency: defCur,
						unavailable: reason,
					});
				if (!b || (b as any).deletedAt) { gone('removed'); continue; }
				if (!b.published || !b.isActive) { gone('hidden'); continue; }
				const cur = defCur;
				const rc = await resolveBundleComponents(StoreProduct, b, sels);
				if (!rc.ok) { gone('variant_gone'); continue; }
				const pr = computeDiscountedBundleSubtotal(String(b._id), (Number(b.bundlePrice) || 0) + rc.extra, qty, campaigns, now);
				const unitPrice = pr.lineSubtotal / qty;
				items.push({
					lineKind: 'bundle',
					selections: sels,
					lineKey: bundleLineKey(b._id, sels),
					bundleId: String(b._id),
					slug: b.slug,
					name: b.name,
					price: unitPrice,
					unitPrice,
					lineSubtotal: pr.lineSubtotal,
					compareSubtotal: pr.compareSubtotal,
					promoApplied: pr.applied,
					currency: cur,
					thumbnail: b.thumbnail || '',
					qty,
					stockAvailable: await maxBundleQty(req, b, now, sels),
					components: rc.comps.map((c) => ({
						productId: String(c.product._id),
						slug: c.product.slug,
						name: c.product.name,
						variantLabel: c.variant?.label || '',
						qty: c.qty,
						thumbnail: c.variant?.thumbnail || c.product.thumbnail || '',
					})),
				});
			} else {
				const p0 = await StoreProduct.findById(row.productId).lean();
				const goneP = (reason: CartUnavailable) =>
					items.push({
						lineKind: 'product',
						lineKey: variantLineKey(row.productId, row.variantId),
						productId: String(row.productId || ''),
						variantId: String(row.variantId || ''),
						variantLabel: '',
						slug: p0?.slug || '',
						name: p0?.name || 'Produk',
						thumbnail: p0?.thumbnail || '',
						qty,
						price: 0,
						unitPrice: 0,
						lineSubtotal: 0,
						currency: defCur,
						unavailable: reason,
					});
				if (!p0 || (p0 as any).deletedAt) { goneP('removed'); continue; }
				if (!p0.published) { goneP('hidden'); continue; }
				const variant = findVariant(p0, row.variantId);
				// Varian dihapus/nonaktif → baris ditandai (pembeli memilih ulang atau menghapus baris)
				if (hasVariants(p0) && !variant) { goneP('variant_gone'); continue; }
				const p = productAsVariant(p0 as any, variant);
				if (!isPreOrderOrderable(p, now)) { goneP('closed'); continue; }
				const cur = effectiveProductCurrency(p, defCur);
				const pr = computeDiscountedSubtotal(p as any, qty, campaigns, now);
				const unitPrice = pr.lineSubtotal / qty;
				items.push({
					lineKind: 'product',
					lineKey: variantLineKey(p._id, variant?.id),
					productId: String(p._id),
					variantId: variant?.id || '',
					variantLabel: variant?.label || '',
					slug: p.slug,
					name: p.name,
					price: unitPrice,
					unitPrice,
					lineSubtotal: pr.lineSubtotal,
					compareSubtotal: pr.compareSubtotal,
					promoApplied: pr.applied,
					currency: cur,
					thumbnail: variant?.thumbnail || p.thumbnail,
					qty,
					stockAvailable: maxProductOrderQty(p, now),
					isPreOrder: !!p.isPreOrder,
					preOrder: p.isPreOrder
						? { estimatedReadyAt: p.estimatedReadyAt, timeline: p.preOrderTimeline }
						: null,
				});
			}
		}
		const subtotal = items.reduce((s, it) => s + (it.lineSubtotal ?? 0), 0);
		const taxPercent = settings?.taxEnabled ? Number(settings.taxPercent || 0) : 0;
		const taxAmount = settings?.taxEnabled ? Math.round((subtotal * taxPercent) / 100) : 0;
		const firstLive = items.find((it) => !it.unavailable);
		const cartCurrency = firstLive ? firstLive.currency : defCur;
		res.json({
			items,
			subtotal,
			currency: cartCurrency,
			defaultCurrency: defCur,
			taxPercent,
			taxEnabled: !!settings?.taxEnabled,
			taxAmount,
			total: subtotal + taxAmount,
			checkoutDraft: doc.checkoutDraft || {},
		});
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal memuat keranjang' });
	}
});

router.post('/cart/items', storeCartRateLimiter, async (req, res) => {
	try {
		const { GuestStoreSession, StoreProduct } = resolveModels(req);
		const { doc } = await getOrCreateGuestSession(req, res);
		const productId = req.body?.productId;
		const qty = Math.min(9999, Math.max(1, parseInt(String(req.body?.qty || '1'), 10) || 1));
		const p0 = await StoreProduct.findById(productId).lean();
		if (!p0 || !p0.published) return res.status(400).json({ message: 'Produk tidak tersedia' });
		const variant = findVariant(p0, req.body?.variantId);
		if (hasVariants(p0) && !variant) {
			return res.status(400).json({ message: 'Pilih varian dulu', error: { code: 'VARIANT_REQUIRED' } });
		}
		const vid = variant?.id || '';
		const p = productAsVariant(p0 as any, variant);
		const now = new Date();
		if (!isPreOrderOrderable(p, now)) {
			return res.status(400).json({ message: 'Produk tidak tersedia untuk dipesan' });
		}

		const settings: any = await ensureSettings(req);
		const defCur = normalizeStoreCurrency(settings?.defaultCurrency);
		const newCur = effectiveProductCurrency(p, defCur);
		const cart = doc.cartItems || [];
		{
			// Produk satuan & bundling boleh dicampur; mata uang dicocokkan dengan produk satuan pertama
			const r0 = cart.find((c: any) => !(c.lineKind === 'bundle' || c.bundleId) && c.productId);
			const first = r0 ? await StoreProduct.findById(r0.productId).lean() : null;
			if (first) {
				const firstCur = effectiveProductCurrency(first, defCur);
				if (firstCur !== newCur) {
					return res.status(400).json({
						message:
							'Keranjang memakai mata uang lain. Kosongkan keranjang dulu atau selesaikan pesanan sebelum menambah produk ini.',
					});
				}
			}
		}

		const idx = cart.findIndex(
			(c: any) =>
				!c.bundleId &&
				c.lineKind !== 'bundle' &&
				String(c.productId) === String(productId) &&
				String(c.variantId || '') === vid,
		);
		const mergedQty = idx >= 0 ? cart[idx].qty + qty : qty;
		const cap = maxProductOrderQty(p, now);
		const nextQty = Math.max(1, Math.min(mergedQty, cap));
		if (nextQty < mergedQty) {
			return res.status(400).json({ message: `Jumlah maksimum yang bisa dipesan: ${cap}` });
		}
		if (idx >= 0) {
			cart[idx].lineKind = 'product';
			cart[idx].productId = p._id;
			(cart[idx] as any).bundleId = null;
			cart[idx].qty = nextQty;
			(cart[idx] as any).variantId = vid;
			(cart[idx] as any).lineKey = variantLineKey(p._id, vid);
		} else {
			cart.push({
				lineKind: 'product',
				productId: p._id,
				bundleId: null,
				variantId: vid,
				qty: nextQty,
				lineKey: variantLineKey(p._id, vid),
			} as any);
		}

		doc.cartItems = cart;
		await doc.save();
		res.json({ ok: true });
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal menambah ke keranjang' });
	}
});

router.post('/cart/bundles', storeCartRateLimiter, async (req, res) => {
	try {
		const { GuestStoreSession, StoreBundle, StoreProduct } = resolveModels(req);
		const { doc } = await getOrCreateGuestSession(req, res);
		const bid = req.body?.bundleId;
		const qty = Math.min(9999, Math.max(1, parseInt(String(req.body?.qty || '1'), 10) || 1));
		const b = await StoreBundle.findById(bid).lean();
		if (!b || !b.published || !b.isActive) {
			return res.status(400).json({ message: 'Bundling tidak tersedia' });
		}
		const now = new Date();
		const settings: any = await ensureSettings(req);
		const defCur = normalizeStoreCurrency(settings?.defaultCurrency);
		const cart = doc.cartItems || [];
		const selections = normalizeBundleSelections(req.body?.selections);
		const resolved = await resolveBundleComponents(StoreProduct, b, selections);
		if (!resolved.ok) return res.status(400).json({ message: resolved.message, error: { code: resolved.code } });
		const cap = await maxBundleQty(req, b, now, selections);
		if (cap < 1) {
			return res.status(400).json({ message: 'Stok isi bundling habis', error: { code: 'BUNDLE_OUT_OF_STOCK' } });
		}
		const lineKey = bundleLineKey(b._id, selections);
		const idx = cart.findIndex((c: any) => c.lineKind === 'bundle' && String(c.bundleId) === String(b._id) && String(c.lineKey || `b:${c.bundleId}`) === lineKey);
		const mergedQty = idx >= 0 ? cart[idx].qty + qty : qty;
		const nextQty = Math.max(1, Math.min(mergedQty, cap));
		if (nextQty < mergedQty) {
			return res.status(400).json({ message: `Jumlah maksimum bundling: ${cap}` });
		}
		if (idx >= 0) {
			cart[idx].lineKind = 'bundle';
			(cart[idx] as any).bundleId = b._id;
			(cart[idx] as any).productId = null;
			cart[idx].qty = nextQty;
			(cart[idx] as any).lineKey = lineKey;
			(cart[idx] as any).selections = selections;
		} else {
			cart.push({
				lineKind: 'bundle',
				bundleId: b._id,
				productId: null,
				qty: nextQty,
				lineKey,
				selections,
			} as any);
		}
		doc.cartItems = cart;
		await doc.save();
		res.json({ ok: true });
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal menambah bundling' });
	}
});

router.patch('/cart/items/:productId', storeCartRateLimiter, async (req, res) => {
	try {
		const { GuestStoreSession, StoreProduct } = resolveModels(req);
		const { doc } = await getOrCreateGuestSession(req, res);
		const qtyRaw = parseInt(String(req.body?.qty ?? '1'), 10);
		const vid = String(req.body?.variantId ?? req.query.variantId ?? '');
		const cart = doc.cartItems || [];
		const sameLine = (c: any) =>
			!c.bundleId &&
			c.lineKind !== 'bundle' &&
			String(c.productId) === req.params.productId &&
			String(c.variantId || '') === vid;
		const idx = cart.findIndex(sameLine);
		if (idx < 0) return res.status(404).json({ message: 'Item tidak ada di keranjang' });
		if (!Number.isFinite(qtyRaw) || qtyRaw < 1) {
			doc.cartItems = cart.filter((c: any) => !sameLine(c));
			await doc.save();
			return res.json({ ok: true });
		}
		const p0 = await StoreProduct.findById(req.params.productId).lean();
		if (!p0 || !p0.published) return res.status(400).json({ message: 'Produk tidak tersedia' });
		const p = productAsVariant(p0 as any, findVariant(p0, vid));
		const now = new Date();
		if (!isPreOrderOrderable(p, now)) {
			return res.status(400).json({ message: 'Produk tidak tersedia' });
		}
		const cap = maxProductOrderQty(p, now);
		const nextQty = Math.max(1, Math.min(qtyRaw, cap));
		if (nextQty < qtyRaw) {
			return res.status(400).json({ message: `Jumlah maksimum: ${cap}` });
		}
		cart[idx].qty = nextQty;
		doc.cartItems = cart;
		await doc.save();
		res.json({ ok: true });
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal memperbarui keranjang' });
	}
});

router.delete('/cart/items/:productId', storeCartRateLimiter, async (req, res) => {
	try {
		const { GuestStoreSession } = resolveModels(req);
		const { doc } = await getOrCreateGuestSession(req, res);
		const vid = String(req.query.variantId ?? req.body?.variantId ?? '');
		doc.cartItems = (doc.cartItems || []).filter(
			(c: any) =>
				c.lineKind === 'bundle' ||
				c.bundleId ||
				String(c.productId) !== req.params.productId ||
				String(c.variantId || '') !== vid,
		);
		await doc.save();
		res.json({ ok: true });
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal menghapus item' });
	}
});

router.patch('/cart/bundles/:bundleId', storeCartRateLimiter, async (req, res) => {
	try {
		const { GuestStoreSession, StoreBundle } = resolveModels(req);
		const { doc } = await getOrCreateGuestSession(req, res);
		const qtyRaw = parseInt(String(req.body?.qty ?? '1'), 10);
		const cart = doc.cartItems || [];
		const wantKey = String(req.query.lineKey || '');
		const isRow = (c: any) =>
			c.lineKind === 'bundle' && String(c.bundleId) === String(req.params.bundleId) && (!wantKey || String(c.lineKey || `b:${c.bundleId}`) === wantKey);
		const idx = cart.findIndex(isRow);
		if (idx < 0) return res.status(404).json({ message: 'Item tidak ada di keranjang' });
		if (!Number.isFinite(qtyRaw) || qtyRaw < 1) {
			doc.cartItems = cart.filter((c: any) => !isRow(c));
			await doc.save();
			return res.json({ ok: true });
		}
		const b = await StoreBundle.findById(req.params.bundleId).lean();
		if (!b || !b.published) return res.status(400).json({ message: 'Bundling tidak tersedia' });
		const now = new Date();
		const cap = await maxBundleQty(req, b, now, ((cart[idx] as any).selections || []) as BundleSelection[]);
		const nextQty = Math.max(1, Math.min(qtyRaw, cap));
		if (nextQty < qtyRaw) {
			return res.status(400).json({ message: `Jumlah maksimum: ${cap}` });
		}
		cart[idx].qty = nextQty;
		doc.cartItems = cart;
		await doc.save();
		res.json({ ok: true });
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal memperbarui bundling' });
	}
});

router.delete('/cart/bundles/:bundleId', storeCartRateLimiter, async (req, res) => {
	try {
		const { GuestStoreSession } = resolveModels(req);
		const { doc } = await getOrCreateGuestSession(req, res);
		const wantKey = String(req.query.lineKey || '');
		doc.cartItems = (doc.cartItems || []).filter(
			(c: any) =>
				!(c.lineKind === 'bundle' && String(c.bundleId) === String(req.params.bundleId) && (!wantKey || String(c.lineKey || `b:${c.bundleId}`) === wantKey)),
		);
		await doc.save();
		res.json({ ok: true });
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal menghapus' });
	}
});

router.post('/cart/draft', storeCartRateLimiter, async (req, res) => {
	try {
		const { GuestStoreSession } = resolveModels(req);
		const { doc } = await getOrCreateGuestSession(req, res);
		const b = req.body || {};
		doc.checkoutDraft = {
			customerName: String(b.customerName || ''),
			customerPhone: String(b.customerPhone || ''),
			customerEmail: normalizeEmail(b.customerEmail),
			fulfillment: b.fulfillment === 'delivery' ? 'delivery' : b.fulfillment === 'pickup' ? 'pickup' : '',
			shippingAddress: String(b.shippingAddress || ''),
			destinationVillageCode: String(b.destinationVillageCode || '').trim(),
			shippingCourierCode: String(b.shippingCourierCode || '').trim(),
			shippingServiceLabel: String(b.shippingServiceLabel || '').trim(),
		};
		await doc.save();
		res.json({ ok: true });
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal menyimpan draft' });
	}
});

router.get('/my-orders', async (req, res) => {
	try {
		const { StoreOrder } = resolveModels(req);
		const { sessionKeyHash } = await getOrCreateGuestSession(req, res);
		const buyerId = await getBuyerId(req);
		const list = await StoreOrder.find(buyerId ? { $or: [{ guestSessionKeyHash: sessionKeyHash }, { buyerId }] } : { guestSessionKeyHash: sessionKeyHash })
			.sort({ createdAt: -1 })
			.limit(50)
			.select(
				'orderNo invoiceAccessToken items subtotal total taxAmount taxPercent shippingCost fulfillment customerName customerPhone shippingAddress status createdAt paymentPlan dpAmount amountPaid balanceDue settleBy paymentStatus checkoutGroupId',
			)
			.lean();
		res.json(list);
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal memuat riwayat pesanan' });
	}
});

router.get('/orders/:orderNo', async (req, res) => {
	try {
		const { StoreOrder } = resolveModels(req);
		const orderNo = String(req.params.orderNo || '').trim();
		if (!orderNo) return res.status(400).json({ message: 'Nomor pesanan wajib' });
		const inv = String(req.query.inv || '').trim();

		let order: any = null;
		if (inv.length >= 32) {
			order = await StoreOrder.findOne({ orderNo, invoiceAccessToken: inv }).lean();
		}
		if (!order) {
			const buyerId = await getBuyerId(req);
			if (buyerId) order = await StoreOrder.findOne({ orderNo, buyerId: { $in: await (await import('../services/account-link')).linkedBuyerIds(buyerId) } }).lean();
		}
		if (!order) {
			const { sessionKeyHash } = await getOrCreateGuestSession(req, res);
			order = await StoreOrder.findOne({
				orderNo,
				guestSessionKeyHash: sessionKeyHash,
			}).lean();
		}
		if (!order) return res.status(404).json({ message: 'Pesanan tidak ditemukan' });
		res.json(stripInvoiceTokenFromOrder(order));
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal memuat pesanan' });
	}
});

// ── Checkout & WA ──

type CheckoutFail = { ok: false; status: number; body: Record<string, unknown> };
type CheckoutOk = {
	ok: true;
	order: any;
	orderCur: string;
	whatsappUrl: string;
	invoiceUrl: string;
	decremented: { id: any; variantId: string; qty: number }[];
	campaignIds: string[];
};
const checkoutFail = (status: number, body: Record<string, unknown>): CheckoutFail => ({ ok: false, status, body });

/**
 * Buat SATU pesanan dari sebagian baris keranjang (satu grup kanal bayar).
 * Ongkir dihitung dari `shippingLines` (seluruh keranjang) dan hanya dibebankan bila `chargeShipping`.
 * Tidak menyentuh keranjang / notifikasi / sheet — itu dilakukan pemanggil setelah semua grup sukses.
 */
async function createCheckoutOrder(
	req: Request,
	res: Response,
	body: Record<string, any>,
	ctx: {
		lines: CartLineInput[];
		shippingLines: CartLineInput[];
		chargeShipping: boolean;
		checkoutGroupId: string;
		channels: StorePaymentChannel[];
		settings: any;
		waAdmin: StoreWaAdmin;
		sessionKeyHash: string;
	},
): Promise<CheckoutOk | CheckoutFail> {
	const { StoreProduct, StoreOrder, StoreBundle } = resolveModels(req);
	const now = new Date();
	const settings = ctx.settings;
	const sh = normalizeStoreShippingInDoc(settings);
	const customerName = String(body.customerName || '').trim();
	const customerPhone = String(body.customerPhone || '').trim();
	const customerEmail = normalizeEmail(body.customerEmail);
	const fulfillment = body.fulfillment === 'delivery' ? 'delivery' : 'pickup';
	const shippingAddress = String(body.shippingAddress || '').trim();
	const destinationVillageCode = String(body.destinationVillageCode || '').trim();
	const shippingCourierCode = String(body.shippingCourierCode || '').trim();
	const requestedPlan: 'full' | 'dp' = body.paymentPlan === 'dp' ? 'dp' : 'full';

	const defCur = normalizeStoreCurrency(settings.defaultCurrency);
	const campaigns = await listActiveCampaigns(req);
	const campaignIds = new Set<string>();
	const orderLines: any[] = [];
	const planLines: { lineSubtotal: number; qty: number; dpRule: DpRule | null }[] = [];
	const stockOps: { id: any; variantId?: string; qty: number; skip: boolean }[] = [];
	let subtotal = 0;

	const pMap = new Map<string, any>();
	const bMap = new Map<string, any>();
	for (const l of ctx.shippingLines) {
		if (l.lineKind === 'product') {
			const p = await StoreProduct.findById(l.productId).lean();
			if (p) pMap.set(String(p._id), p);
		} else {
			const b = await StoreBundle.findById(l.bundleId).lean();
			if (b) bMap.set(String(b._id), b);
		}
	}

	for (const l of ctx.lines) {
		if (l.lineKind === 'product') {
			const p0 = await StoreProduct.findById(l.productId).lean();
			if (!p0 || !p0.published) continue;
			// Produk bervarian wajib memilih varian aktif
			const variant = findVariant(p0, (l as any).variantId);
			if (hasVariants(p0) && !variant) {
				return checkoutFail(400, { message: `Pilih varian untuk ${p0.name}` });
			}
			const p = productAsVariant(p0 as any, variant);
			if (!isPreOrderOrderable(p, now)) continue;
			const qty = l.qty;
			const pr = computeDiscountedSubtotal(p as any, qty, campaigns, now);
			for (const a of pr.applied) {
				if (a.id) campaignIds.add(a.id);
			}
			const unitPrice = pr.lineSubtotal / qty;
			const cur = effectiveProductCurrency(p, defCur);
			subtotal += pr.lineSubtotal;
			const inWindow = isPreOrderInWindow(
				{ isPreOrder: !!p.isPreOrder, preOrderOpenAt: p.preOrderOpenAt, preOrderCloseAt: p.preOrderCloseAt },
				now,
			);
			const preSnap = p.isPreOrder
				? { wasPreOrder: inWindow, estimatedReadyAt: p.estimatedReadyAt || null }
				: { wasPreOrder: false, estimatedReadyAt: null };
			planLines.push({ lineSubtotal: pr.lineSubtotal, qty, dpRule: effectiveDpRule(p0, settings, inWindow) });
			orderLines.push({
				lineKind: 'product',
				productId: p._id,
				bundleId: null,
				name: p.name,
				slug: p.slug,
				variantId: variant?.id || '',
				variantLabel: variant?.label || '',
				qty,
				unitPrice,
				lineSubtotal: pr.lineSubtotal,
				currency: cur,
				bundleComponentSnapshot: [],
				preOrderSnapshot: preSnap,
			});
			stockOps.push({
				id: p._id,
				variantId: variant?.id || '',
				qty,
				skip: shouldSkipStockDecrementForPreOrder(p, now),
			});
		} else {
			const b = await StoreBundle.findById(l.bundleId).lean();
			if (!b || !b.published || !b.isActive) continue;
			const qty = l.qty;
			const rc = await resolveBundleComponents(StoreProduct, b, (l as any).selections || []);
			if (!rc.ok) return checkoutFail(400, { message: `${b.name}: ${rc.message}`, error: { code: rc.code } });
			const pr = computeDiscountedBundleSubtotal(String(b._id), (Number(b.bundlePrice) || 0) + rc.extra, qty, campaigns, now);
			for (const a of pr.applied) {
				if (a.id) campaignIds.add(a.id);
			}
			const unitPrice = pr.lineSubtotal / qty;
			subtotal += pr.lineSubtotal;
			planLines.push({ lineSubtotal: pr.lineSubtotal, qty, dpRule: null });
			const comps: { name: string; slug: string; qty: number }[] = [];
			for (const c of rc.comps) {
				const need = c.qty * qty;
				comps.push({ name: `${c.product.name}${c.variant ? ` (${c.variant.label})` : ''}`, slug: c.product.slug, qty: need });
				stockOps.push({
					id: c.product._id,
					variantId: c.variant?.id || '',
					qty: need,
					skip: shouldSkipStockDecrementForPreOrder(c.product, now),
				});
			}
			orderLines.push({
				lineKind: 'bundle',
				productId: null,
				bundleId: b._id,
				name: b.name,
				slug: b.slug,
				qty,
				unitPrice,
				lineSubtotal: pr.lineSubtotal,
				currency: defCur,
				bundleComponentSnapshot: comps,
				preOrderSnapshot: { wasPreOrder: false, estimatedReadyAt: null },
			});
		}
	}
	if (!orderLines.length) return checkoutFail(400, { message: 'Tidak ada produk valid' });

	const orderCurrencies = new Set(orderLines.map((l) => l.currency));
	if (orderCurrencies.size > 1) {
		return checkoutFail(400, { message: 'Beberapa mata uang. Kosongkan keranjang dan coba lagi.' });
	}
	const orderCur = orderLines[0].currency || defCur;

	let shippingCost = 0;
	let shippingEtd = '';
	let shipCourier = '';
	let shipLabel = '';
	if (ctx.chargeShipping) {
		const wGrams = await totalShippingWeightGrams(ctx.shippingLines, {
			StoreProduct,
			StoreBundle,
			defaultWeightGrams: sh.defaultWeightGrams,
		});
		const origin = resolveOriginVillageForLines(ctx.shippingLines, pMap, bMap, sh.globalOriginVillageCode);
		const shipRes = await resolveShippingForCheckout({
			fulfillment,
			shippingSettings: {
				enabled: sh.enabled,
				globalOriginVillageCode: sh.globalOriginVillageCode,
				defaultWeightGrams: sh.defaultWeightGrams,
				defaultCouriers: sh.defaultCouriers,
			},
			destinationVillageCode,
			weightGrams: wGrams,
			originVillageCode: origin,
			selectedCourierCode: shippingCourierCode,
		});
		if (!shipRes.ok) return checkoutFail(400, { message: shipRes.message });
		shippingCost = shipRes.cost;
		shippingEtd = shipRes.courier?.etd || '';
		shipCourier = shipRes.courier?.courierCode || shippingCourierCode;
		shipLabel = shipRes.courier ? `${shipRes.courier.courierName}` : '';
	}

	const taxPercent = settings.taxEnabled ? Number(settings.taxPercent || 0) : 0;
	const taxAmount = settings.taxEnabled ? Math.round((subtotal * taxPercent) / 100) : 0;
	const total = subtotal + taxAmount + shippingCost;
	// Nominal DP dihitung di server (nilai dari client diabaikan); ongkir & pajak ikut DP
	const plan = computeOrderPaymentPlan(planLines, { shippingCost, taxAmount, total }, requestedPlan);
	const hasPreOrderItems = orderLines.some((l) => l.preOrderSnapshot?.wasPreOrder);

	const orderNo = `ORD-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex')}`;
	const invoiceAccessToken = crypto.randomBytes(24).toString('hex');

	const base = publicBaseUrl(req);
	const storePath = normalizeStorePath(settings?.navbarPath);
	const invoiceUrl = `${base}${storePath}/order/${encodeURIComponent(orderNo)}?inv=${encodeURIComponent(invoiceAccessToken)}`;
	const itemsText = orderLines
		.map(
			(l) =>
				`• ${l.name}${l.variantLabel ? ` (${l.variantLabel})` : ''} x${l.qty} — ${formatStoreMoney(l.lineSubtotal, l.currency)} (${base}${storePath}/${l.slug})${l.lineKind === 'bundle' && l.bundleComponentSnapshot?.length ? `
   Isi: ${orderLineVariantText(l)}` : ''}`,
		)
		.join('\n');

	const storeAddr = settings.storeAddress || '';
	const waAdmin = ctx.waAdmin;
	const waUsed = waAdmin.phone;

	const tplBase = String(settings.checkoutMessageTemplate || '');
	const tpl = tplBase.includes('{{invoiceUrl}}')
		? tplBase
		: `${tplBase}${tplBase.trim() ? '\n\n' : ''}Lihat invoice: {{invoiceUrl}}`;
	const msg = applyTemplate(tpl, {
		items: itemsText,
		subtotal: formatStoreMoney(subtotal, orderCur),
		taxPercent: String(taxPercent),
		tax: formatStoreMoney(taxAmount, orderCur),
		shippingCost: formatStoreMoney(shippingCost, orderCur),
		total: formatStoreMoney(total, orderCur),
		fulfillment: fulfillment === 'delivery' ? 'Diantar' : 'Ambil di tempat',
		address: fulfillment === 'delivery' ? shippingAddress : storeAddr || '(ambil di toko)',
		customerName,
		customerPhone,
		orderNo,
		invoiceUrl,
	});
	const planText =
		plan.plan === 'dp'
			? `\n\nPembayaran: DP ${formatStoreMoney(plan.dpAmount, orderCur)}, sisa ${formatStoreMoney(plan.balanceDue, orderCur)}${plan.settleBy ? ` (lunasi sebelum ${new Date(plan.settleBy).toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta' })})` : ''}`
			: '';
	const msgWithGreeting = `${waGreeting(waAdmin)}${msg}${planText}`;

	const decremented: { id: any; variantId: string; qty: number }[] = [];
	const stockMerged = mergeStockOpsByProduct(stockOps);
	try {
		for (const o of stockMerged) {
			if (o.skip) continue;
			const r = await takeStock(StoreProduct, o.id, o.variantId || '', o.qty);
			if (r === 'short') throw new Error('STOCK');
			if (r === 'ok') decremented.push({ id: o.id, variantId: o.variantId || '', qty: o.qty });
		}
	} catch (e) {
		for (const d of decremented.reverse()) {
			await giveStock(StoreProduct, d.id, d.variantId, d.qty);
		}
		if ((e as Error).message === 'STOCK') return checkoutFail(400, { message: 'Stok tidak mencukupi' });
		throw e;
	}

	const order = await StoreOrder.create({
		orderNo,
		invoiceAccessToken,
		guestSessionKeyHash: ctx.sessionKeyHash,
		// Pembeli yang login: pesanan langsung tersimpan di akunnya
		buyerId: await getBuyerId(req),
		items: orderLines,
		subtotal,
		taxPercent,
		taxAmount,
		shippingCost,
		shippingCourierCode: shipCourier,
		shippingServiceLabel: shipLabel,
		shippingEtd,
		destinationVillageCode: fulfillment === 'delivery' ? destinationVillageCode : '',
		total,
		fulfillment,
		customerName,
		customerPhone,
		customerEmail,
		shippingAddress: fulfillment === 'delivery' ? shippingAddress : '',
		storeAddressSnapshot: storeAddr,
		whatsappPhoneUsed: waUsed,
		whatsappMessageSnapshot: msgWithGreeting,
		whatsappAdminName: waAdmin.name,
		stockDecrements: decremented.map((d) => ({ productId: d.id, variantId: d.variantId, qty: d.qty })),
		status: 'pending',
		checkoutGroupId: ctx.checkoutGroupId,
		// Salinan kanal saat checkout: invoice lama tidak berubah bila pengaturan diubah
		paymentChannelIds: ctx.channels.map((c) => c.id),
		paymentChannelsSnapshot: ctx.channels,
		paymentPlan: plan.plan,
		dpAmount: plan.dpAmount,
		amountPaid: 0,
		balanceDue: total,
		settleBy: plan.settleBy ? new Date(plan.settleBy) : null,
		paymentStatus: 'unpaid',
		hasPreOrderItems,
		appliedCampaignIds: Array.from(campaignIds)
			.filter((x) => mongoose.Types.ObjectId.isValid(x))
			.map((x) => new mongoose.Types.ObjectId(x)),
	});

	return {
		ok: true,
		order,
		orderCur,
		whatsappUrl: `https://wa.me/${waUsed}?text=${encodeURIComponent(msgWithGreeting)}`,
		invoiceUrl,
		decremented,
		campaignIds: Array.from(campaignIds),
	};
}

/** Kurangi baris keranjang sesi sesuai yang sudah di-checkout. */
function removeCheckedOutFromCart(sessDoc: any, lines: CartLineInput[]) {
	const cart = sessDoc.cartItems || [];
	for (const l of lines) {
		const idx =
			l.lineKind === 'product'
				? cart.findIndex(
						(c: any) =>
							!c.bundleId &&
							c.lineKind !== 'bundle' &&
							String(c.productId) === String(l.productId) &&
							String(c.variantId || '') === String((l as any).variantId || ''),
					)
				: cart.findIndex((c: any) => c.lineKind === 'bundle' && c.bundleId && String(c.bundleId) === String(l.bundleId) && String(c.lineKey || `b:${c.bundleId}`) === bundleLineKey(l.bundleId, (l as any).selections || []));
		if (idx < 0) continue;
		cart[idx].qty = Math.max(0, Math.floor(Number(cart[idx].qty) || 0) - l.qty);
		if (cart[idx].qty <= 0) cart.splice(idx, 1);
	}
	sessDoc.cartItems = cart;
}

async function runStoreCheckoutFromBody(req: Request, res: Response, _body: Record<string, unknown>) {
	try {
		const { StoreProduct, StoreOrder, StoreDiscountCampaign } = resolveModels(req);
		const body = (_body || {}) as Record<string, any>;
		const parsed = parseCartLinesFromBody(Array.isArray(body.items) ? body.items : []);
		if (!parsed.ok) return res.status(400).json({ message: parsed.message });

		const customerName = String(body.customerName || '').trim();
		const customerPhone = String(body.customerPhone || '').trim();
		const fulfillment = body.fulfillment === 'delivery' ? 'delivery' : 'pickup';
		if (!customerName || !customerPhone) {
			return res.status(400).json({ message: 'Nama dan nomor WA wajib' });
		}
		// Email opsional, tapi bila diisi harus valid
		const emailIn = normalizeEmail(body.customerEmail);
		if (emailIn && !EMAIL_RE.test(emailIn)) {
			return res.status(400).json({ message: 'Format email tidak valid', error: { code: 'EMAIL_INVALID' } });
		}
		if (fulfillment === 'delivery' && !String(body.shippingAddress || '').trim()) {
			return res.status(400).json({ message: 'Alamat pengiriman wajib untuk pengiriman' });
		}

		const settings: any = await ensureSettings(req);
		const sh = normalizeStoreShippingInDoc(settings);
		const allChannels = (settings.paymentChannels || []) as StorePaymentChannel[];
		const activeChannels = allChannels.filter((c) => c.active);
		// Kebijakan batal wajib disetujui bila toko memakai kanal bayar (alur bayar di web)
		if (activeChannels.length && body.acceptCancelPolicy !== true) {
			return res.status(400).json({
				message: 'Setujui ketentuan pembatalan terlebih dahulu',
				error: { code: 'CANCEL_POLICY_REQUIRED' },
			});
		}
		// Admin WA: satu produk → admin produk (override) / global; keranjang campuran → global.
		// Ditentukan SEBELUM stok dikurangi agar toko tutup / pilih admin tidak membuat pesanan.
		const singleProductLine =
			parsed.lines.length === 1 && parsed.lines[0].lineKind === 'product'
				? await StoreProduct.findById(parsed.lines[0].productId).lean()
				: undefined;
		const pick = pickStoreWaAdmin(settings, singleProductLine || undefined, body.adminId);
		if (!pick.ok) return res.status(pick.status).json(pick.body);
		if (fulfillment === 'delivery' && sh.enabled) {
			if (!/^\d{10}$/.test(String(body.destinationVillageCode || '').trim())) {
				return res.status(400).json({ message: 'Kode kelurahan tujuan 10 digit wajib (ongkir)' });
			}
		}

		// Kelompokkan baris per himpunan kanal bayar → satu pesanan per kelompok
		const groups = new Map<string, { channels: StorePaymentChannel[]; lines: CartLineInput[] }>();
		for (const l of parsed.lines) {
			const p = l.lineKind === 'product' ? await StoreProduct.findById(l.productId).lean() : null;
			const channels = p ? channelsForProduct(p, allChannels) : activeChannels;
			if (activeChannels.length && !channels.length) {
				return res.status(400).json({ message: `Produk ${p?.name || ''} belum punya metode bayar aktif. Hubungi admin toko.` });
			}
			const key = channelGroupKey(channels);
			const g = groups.get(key) || { channels, lines: [] };
			g.lines.push(l);
			groups.set(key, g);
		}

		const { doc: sessDoc, sessionKeyHash } = await getOrCreateGuestSession(req, res);
		const checkoutGroupId = groups.size > 1 ? `CG-${crypto.randomBytes(6).toString('hex')}` : '';
		const created: CheckoutOk[] = [];
		let idx = 0;
		for (const g of Array.from(groups.values())) {
			const r = await createCheckoutOrder(req, res, body, {
				lines: g.lines,
				shippingLines: parsed.lines,
				// Satu pengiriman untuk seluruh keranjang → ongkir dibebankan ke pesanan pertama saja
				chargeShipping: idx === 0,
				checkoutGroupId,
				channels: g.channels,
				settings,
				waAdmin: pick.admin,
				sessionKeyHash,
			}).catch((e) => {
				console.error(e);
				return checkoutFail(500, { message: 'Checkout gagal' });
			});
			idx++;
			if (!r.ok) {
				// Batalkan pesanan grup sebelumnya agar checkout tetap all-or-nothing
				for (const c of created) {
					for (const d of c.decremented) await giveStock(StoreProduct, d.id, d.variantId, d.qty);
					await StoreOrder.deleteOne({ _id: c.order._id });
				}
				return res.status(r.status).json(r.body);
			}
			created.push(r);
		}

		const campaignIds = new Set(created.flatMap((c) => c.campaignIds));
		for (const id of Array.from(campaignIds)) {
			if (!mongoose.Types.ObjectId.isValid(id)) continue;
			await StoreDiscountCampaign.updateOne({ _id: id }, { $inc: { usageCount: 1 } });
			const c = await StoreDiscountCampaign.findById(id).lean();
			if (c && c.mode === 'one_time_flash' && c.usageLimit != null && c.usageCount >= c.usageLimit) {
				await StoreDiscountCampaign.updateOne({ _id: id }, { $set: { oneTimeCompleted: true, isActive: false } });
			}
		}

		removeCheckedOutFromCart(sessDoc, parsed.lines);
		await sessDoc.save();

		for (const c of created) {
			const o = c.order;
			sendBuyerEmail(req, o.orderNo, 'order_created');
			queueSheetSync(req, o.orderNo, { stock: true });
			notifyStoreAdmins(req, 'store_order', {
				title: `Pesanan baru ${o.orderNo}${o.paymentPlan === 'dp' ? ' (DP)' : ''}`,
				description: `${customerName} · ${o.items.map((l: any) => `${l.name}${orderLineVariantText(l) ? ` (${orderLineVariantText(l)})` : ''} x${l.qty}`).join(', ')} · ${formatStoreMoney(o.total, c.orderCur)}`,
				actionUrl: '/dashboard/toko?tab=orders',
				tag: 'toko',
			});
		}
		const orders = created.map((c) => ({
			...stripInvoiceTokenFromOrder(c.order.toObject()),
			invoiceUrl: c.invoiceUrl,
			whatsappUrl: c.whatsappUrl,
		}));
		res.json({
			order: orders[0],
			orders,
			whatsappUrl: created[0].whatsappUrl,
			invoiceUrl: created[0].invoiceUrl,
			// true → pembeli diarahkan ke invoice untuk bayar (QRIS/transfer) & upload bukti
			payOnWeb: activeChannels.length > 0,
		});
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Checkout gagal' });
	}
}

router.post('/checkout', storeCheckoutRateLimiter, (req, res) => {
	return runStoreCheckoutFromBody(req, res, (req.body || {}) as Record<string, unknown>);
});

/** Checkout satuan: body.productId atau body.bundleId + field sama seperti /checkout */
router.post('/direct-checkout', storeCheckoutRateLimiter, (req, res) => {
	const body = (req.body || {}) as Record<string, unknown> & { productId?: string; bundleId?: string; qty?: number };
	const qty = Math.min(9999, Math.max(1, parseInt(String(body.qty || 1), 10) || 1));
	if (body.bundleId) {
		return runStoreCheckoutFromBody(req, res, { ...body, items: [{ bundleId: String(body.bundleId), qty }] });
	}
	if (body.productId) {
		return runStoreCheckoutFromBody(req, res, {
			...body,
			items: [{ productId: String(body.productId), variantId: String((body as any).variantId || ''), qty }],
		});
	}
	return res.status(400).json({ message: 'Pilih productId atau bundleId' });
});

router.post('/buy-link', storeCheckoutRateLimiter, async (req, res) => {
	try {
		const { StoreProduct } = resolveModels(req);
		const productId = req.body?.productId;
		const qty = Math.min(9999, Math.max(1, parseInt(String(req.body?.qty || 1), 10) || 1));
		const p = await StoreProduct.findById(productId).lean();
		if (!p || !p.published) return res.status(400).json({ message: 'Produk tidak tersedia' });

		const settings: any = await ensureSettings(req);
		const pick = pickStoreWaAdmin(settings, p, req.body?.adminId);
		if (!pick.ok) return res.status(pick.status).json(pick.body);
		const wa = pick.admin.phone;

		const base = publicBaseUrl(req);
		const storePath = normalizeStorePath(settings?.navbarPath);
		const url = `${base}${storePath}/${p.slug}`;
		const tpl =
			p.buyMessageTemplateOverride?.trim() ||
			settings.defaultBuyMessageTemplate ||
			'Halo, saya tertarik membeli:\n\n{{productName}}\nHarga: {{price}}\nJumlah: {{qty}}\nLink: {{url}}';

		const defCur = normalizeStoreCurrency(settings.defaultCurrency);
		const itemCur = effectiveProductCurrency(p, defCur);
		const campaigns = await listActiveCampaigns(req);
		const pr = computeDiscountedSubtotal(p as any, qty, campaigns, new Date());
		const lineTotal = pr.lineSubtotal;
		const unitPrice = lineTotal / qty;
		const priceLabel =
			qty > 1
				? `${formatStoreMoney(unitPrice, itemCur)} × ${qty} = ${formatStoreMoney(lineTotal, itemCur)}`
				: formatStoreMoney(unitPrice, itemCur);

		const msg = applyTemplate(tpl, {
			productName: p.name,
			price: priceLabel,
			qty: String(qty),
			url,
			shortDescription: stripHtml(p.shortDescription || ''),
		});

		const text = `${waGreeting(pick.admin)}${msg}`;
		const waUrl = `https://wa.me/${wa}?text=${encodeURIComponent(text)}`;
		res.json({ whatsappUrl: waUrl, message: text });
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal membuat link WhatsApp' });
	}
});

// ── Chat penjual (pembeli tamu ↔ admin toko), model marketplace ──
// Satu percakapan per pembeli (cookie sesi toko). Tiap "Chat penjual" dari suatu produk menyisipkan
// pesan kartu produk (thumbnail, nama, harga, link) ke percakapan yang sama, jadi satu pembeli bisa
// menanyakan banyak barang. Percakapan dihapus otomatis 7 hari setelah pesan terakhir (TTL expireAt).

const CHAT_TEXT_MAX = 1000;
const CHAT_MESSAGES_MAX = 300;
/** Chat dihapus otomatis 7 hari setelah pesan terakhir (TTL index `expireAt`) */
const STORE_CHAT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function cleanChatText(raw: unknown): string {
	return String(raw || '')
		.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
		.trim()
		.slice(0, CHAT_TEXT_MAX);
}

type ChatProductCard = {
	productId: string;
	name: string;
	slug: string;
	thumbnail: string;
	price: number;
	currency: string;
};

function publicChatMessage(m: any) {
	return {
		from: m.from,
		kind: m.kind === 'product' ? 'product' : 'text',
		text: m.text || '',
		senderName: m.from === 'admin' ? m.senderName || 'Admin' : m.senderName || '',
		product: m.kind === 'product' && m.product ? { ...m.product, productId: String(m.product.productId || '') } : null,
		at: m.at,
	};
}

/** Daftar produk unik yang pernah ditanyakan (urut terbaru dulu). */
function askedProducts(chat: any): ChatProductCard[] {
	const seen = new Set<string>();
	const out: ChatProductCard[] = [];
	const msgs = [...(chat?.messages || [])].reverse();
	for (const m of msgs) {
		if (m.kind !== 'product' || !m.product) continue;
		const id = String(m.product.productId || m.product.slug);
		if (seen.has(id)) continue;
		seen.add(id);
		out.push({ ...m.product, productId: String(m.product.productId || '') });
	}
	// Data lama (satu utas per produk) → jadikan kartu juga
	if (!out.length && chat?.productName) {
		out.push({
			productId: chat.productId ? String(chat.productId) : '',
			name: chat.productName,
			slug: chat.productSlug,
			thumbnail: chat.productThumbnail || '',
			price: Number(chat.productPrice) || 0,
			currency: chat.productCurrency || '',
		});
	}
	return out;
}

function chatForBuyer(chat: any, storePath: string) {
	return {
		_id: String(chat._id),
		customerName: chat.customerName,
		status: chat.status,
		unreadForBuyer: chat.unreadForBuyer || 0,
		lastMessageAt: chat.lastMessageAt,
		expireAt: chat.expireAt,
		storePath,
		products: askedProducts(chat),
		messages: (chat.messages || []).map(publicChatMessage),
	};
}

async function productCardFor(req: Request, productId: string): Promise<ChatProductCard | null> {
	const { StoreProduct } = resolveModels(req);
	if (!mongoose.Types.ObjectId.isValid(productId)) return null;
	const p: any = await StoreProduct.findOne({ _id: productId, published: true })
		.select('name slug thumbnail price currency')
		.lean();
	if (!p) return null;
	const settings: any = await ensureSettings(req);
	return {
		productId: String(p._id),
		name: p.name,
		slug: p.slug,
		thumbnail: p.thumbnail || '',
		price: Number(p.price) || 0,
		currency: effectiveProductCurrency(p, normalizeStoreCurrency(settings?.defaultCurrency)),
	};
}

/** Percakapan pembeli: milik akun (bila login, lintas perangkat) atau cookie perangkat ini. */
async function findBuyerChat(req: Request, sessionKeyHash: string) {
	const { StoreChat } = resolveModels(req);
	const buyerId = await getBuyerId(req);
	if (buyerId) {
		const own = await StoreChat.findOne({ buyerId }).sort({ lastMessageAt: -1 });
		if (own) return own;
	}
	return StoreChat.findOne({ guestSessionKeyHash: sessionKeyHash }).sort({ lastMessageAt: -1 });
}

/** Link WA dari percakapan: admin produk terakhir yang ditanyakan (atau global). */
async function chatWaLink(req: Request, chat: any, adminId: unknown) {
	const { StoreProduct } = resolveModels(req);
	const settings: any = await ensureSettings(req);
	const lastProduct = askedProducts(chat)[0];
	const product = lastProduct?.productId ? await StoreProduct.findById(lastProduct.productId).lean() : null;
	const pick = pickStoreWaAdmin(settings, product || undefined, adminId);
	if (!pick.ok) return { waUrl: null as string | null, pick };
	const base = publicBaseUrl(req);
	const storePath = normalizeStorePath(settings?.navbarPath);
	const lastBuyer = [...(chat?.messages || [])].reverse().find((m: any) => m.from === 'buyer' && m.kind !== 'product');
	const productLine = lastProduct
		? `saya mau tanya tentang *${lastProduct.name}* (${base}${storePath}/${lastProduct.slug}).`
		: 'saya mau tanya tentang produk toko.';
	const text = `${waGreeting(pick.admin)}${productLine}${lastBuyer ? `\n\n${lastBuyer.text}` : ''}`;
	return { waUrl: `https://wa.me/${pick.admin.phone}?text=${encodeURIComponent(text)}`, pick };
}

/** Percakapan pembeli ini (null bila belum pernah chat). */
router.get('/chats/mine', async (req, res) => {
	try {
		const { sessionKeyHash } = await getOrCreateGuestSession(req, res);
		const settings: any = await ensureSettings(req);
		const chat = await findBuyerChat(req, sessionKeyHash);
		if (!chat) return res.json({ chat: null });
		if (req.query.markRead === '1' && chat.unreadForBuyer) {
			chat.unreadForBuyer = 0;
			await chat.save();
		}
		res.json({ chat: chatForBuyer(chat.toObject(), normalizeStorePath(settings?.navbarPath)) });
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal memuat chat' });
	}
});

/**
 * Kirim pesan. `productId` (opsional) menyisipkan kartu produk bila produk itu bukan yang terakhir
 * dibahas; `text` boleh kosong bila hanya melampirkan produk.
 */
router.post('/chats', storeChatRateLimiter, async (req, res) => {
	try {
		const { StoreChat } = resolveModels(req);
		const text = cleanChatText(req.body?.text);
		const productId = String(req.body?.productId || '').trim();
		const customerName = String(req.body?.customerName || '').trim().slice(0, 80);
		const card = productId ? await productCardFor(req, productId) : null;
		if (productId && !card) return res.status(404).json({ message: 'Produk tidak ditemukan' });
		if (!text && !card) return res.status(400).json({ message: 'Pesan wajib diisi' });

		const { sessionKeyHash } = await getOrCreateGuestSession(req, res);
		const settings: any = await ensureSettings(req);
		const now = new Date();
		let chat = await findBuyerChat(req, sessionKeyHash);
		if (!chat) {
			if (!customerName) return res.status(400).json({ message: 'Nama wajib diisi' });
			chat = new StoreChat({ guestSessionKeyHash: sessionKeyHash, buyerId: (await getBuyerId(req)) || null, customerName, messages: [] });
		}
		if (customerName) chat.customerName = customerName;
		// Percakapan tamu yang dilanjutkan setelah masuk akun → ikut tersimpan di akun
		const chatBuyerId = await getBuyerId(req);
		if (chatBuyerId && !chat.buyerId) chat.buyerId = chatBuyerId;

		const needCard = !!card && askedProducts(chat)[0]?.productId !== card.productId;
		const incoming = (needCard ? 1 : 0) + (text ? 1 : 0);
		if (chat.messages.length + incoming > CHAT_MESSAGES_MAX) {
			return res.status(400).json({ message: 'Percakapan terlalu panjang, lanjutkan lewat WhatsApp' });
		}
		if (needCard) {
			chat.messages.push({ from: 'buyer', kind: 'product', text: '', product: card, senderName: chat.customerName || '', at: now });
		}
		if (text) chat.messages.push({ from: 'buyer', kind: 'text', text, senderName: chat.customerName || '', at: now });
		const wasRead = !chat.unreadForAdmin;
		chat.unreadForAdmin = (chat.unreadForAdmin || 0) + incoming;
		chat.status = 'open';
		chat.lastMessageAt = now;
		chat.expireAt = new Date(now.getTime() + STORE_CHAT_TTL_MS);
		await chat.save();
		// Notifikasi hanya saat admin belum punya pesan belum-dibaca (hindari spam per pesan)
		if (wasRead) {
			notifyStoreAdmins(req, 'store_chat', {
				title: `Chat baru dari ${chat.customerName || 'pembeli'}`,
				description: text ? text.slice(0, 120) : `Menanyakan ${card?.name || 'produk'}`,
				actionUrl: '/dashboard/toko?tab=chat',
				tag: 'toko',
			});
		}
		res.status(201).json({ chat: chatForBuyer(chat.toObject(), normalizeStorePath(settings?.navbarPath)) });
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal mengirim pesan' });
	}
});

/** Lanjut ke WhatsApp dari percakapan (409 STORE_CLOSED / CHOOSE_ADMIN seperti checkout). */
router.post('/chats/mine/whatsapp', storeChatRateLimiter, async (req, res) => {
	try {
		const { sessionKeyHash } = await getOrCreateGuestSession(req, res);
		const chat: any = await findBuyerChat(req, sessionKeyHash);
		if (!chat) return res.status(404).json({ message: 'Chat tidak ditemukan' });
		const link = await chatWaLink(req, chat.toObject(), req.body?.adminId);
		if (!link.pick.ok) return res.status(link.pick.status).json(link.pick.body);
		res.json({ whatsappUrl: link.waUrl });
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal membuat link WhatsApp' });
	}
});

// Admin
function chatForAdmin(chat: any, storePath: string) {
	const { guestSessionKeyHash: _g, ...rest } = chat;
	return {
		...rest,
		_id: String(chat._id),
		storePath,
		products: askedProducts(chat),
		messages: (chat.messages || []).map(publicChatMessage),
	};
}

router.get('/admin/chats', authenticate, requireStoreDashboard, async (req, res) => {
	try {
		const { StoreChat } = resolveModels(req);
		// Chat lama (sebelum TTL) tanpa expireAt → isi dari pesan terakhir agar ikut terhapus 7 hari
		await StoreChat.updateMany({ expireAt: { $exists: false } }, [
			{ $set: { expireAt: { $add: [{ $ifNull: ['$lastMessageAt', '$$NOW'] }, STORE_CHAT_TTL_MS] } } },
		]).catch(() => undefined);
		const status = String(req.query.status || '').trim();
		const filter: any = {};
		if (status === 'open' || status === 'closed') filter.status = status;
		const list = await StoreChat.find(filter)
			.sort({ lastMessageAt: -1 })
			.limit(200)
			.select('-guestSessionKeyHash')
			.lean();
		res.json(
			list.map((c: any) => {
				const last = (c.messages || [])[c.messages.length - 1];
				return {
					_id: String(c._id),
					customerName: c.customerName || 'Pembeli',
					status: c.status,
					unreadForAdmin: c.unreadForAdmin || 0,
					lastMessageAt: c.lastMessageAt,
					expireAt: c.expireAt,
					products: askedProducts(c).map((p) => ({ name: p.name, thumbnail: p.thumbnail })),
					lastMessage: last
						? {
								from: last.from,
								text: last.kind === 'product' ? `🛍 ${last.product?.name || 'Produk'}` : String(last.text).slice(0, 140),
							}
						: null,
				};
			}),
		);
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal memuat chat' });
	}
});

router.get('/admin/chats/:id', authenticate, requireStoreDashboard, async (req, res) => {
	try {
		const { StoreChat } = resolveModels(req);
		if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(404).json({ message: 'Chat tidak ditemukan' });
		const chat = await StoreChat.findByIdAndUpdate(req.params.id, { $set: { unreadForAdmin: 0 } }, { new: true }).lean();
		if (!chat) return res.status(404).json({ message: 'Chat tidak ditemukan' });
		const settings: any = await ensureSettings(req);
		res.json(chatForAdmin(chat, normalizeStorePath(settings?.navbarPath)));
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal memuat chat' });
	}
});

router.post('/admin/chats/:id/messages', authenticate, requireStoreDashboard, async (req, res) => {
	try {
		const { StoreChat } = resolveModels(req);
		const text = cleanChatText(req.body?.text);
		if (!text) return res.status(400).json({ message: 'Pesan wajib diisi' });
		if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(404).json({ message: 'Chat tidak ditemukan' });
		const chat = await StoreChat.findById(req.params.id);
		if (!chat) return res.status(404).json({ message: 'Chat tidak ditemukan' });
		if (chat.messages.length >= CHAT_MESSAGES_MAX) {
			return res.status(400).json({ message: 'Percakapan terlalu panjang' });
		}
		const u: any = req.user || {};
		const now = new Date();
		chat.messages.push({ from: 'admin', kind: 'text', text, senderName: String(u.name || u.username || 'Admin'), at: now });
		chat.unreadForBuyer = (chat.unreadForBuyer || 0) + 1;
		chat.unreadForAdmin = 0;
		chat.lastMessageAt = now;
		chat.expireAt = new Date(now.getTime() + STORE_CHAT_TTL_MS);
		await chat.save();
		const settings: any = await ensureSettings(req);
		res.status(201).json(chatForAdmin(chat.toObject(), normalizeStorePath(settings?.navbarPath)));
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal mengirim balasan' });
	}
});

router.patch('/admin/chats/:id', authenticate, requireStoreDashboard, async (req, res) => {
	try {
		const { StoreChat } = resolveModels(req);
		const status = String(req.body?.status || '');
		if (!['open', 'closed'].includes(status)) return res.status(400).json({ message: 'Status tidak valid' });
		if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(404).json({ message: 'Chat tidak ditemukan' });
		const chat = await StoreChat.findByIdAndUpdate(req.params.id, { $set: { status } }, { new: true })
			.select('-guestSessionKeyHash')
			.lean();
		if (!chat) return res.status(404).json({ message: 'Chat tidak ditemukan' });
		res.json(chat);
	} catch (e) {
		console.error(e);
		res.status(500).json({ message: 'Gagal memperbarui chat' });
	}
});

/**
 * Pengingat harian (cron): pesanan berstatus Menunggu > 24 jam → notifikasi admin toko.
 * `ctx` meniru bagian `req` yang dipakai resolveModels/notifyStoreAdmins (main atau tenant).
 */
/**
 * Pemeliharaan pesanan belum dibayar (dijalankan tiap jam, main + komunitas):
 * 1) pengingat email 24 jam sebelum batas bayar; 2) batalkan otomatis setelah N hari & kembalikan stok;
 * 3) pengingat pelunasan DP (≤3 hari sebelum tenggat).
 * Hanya pesanan alur bayar-di-web yang belum ada bukti diproses; DP yang sudah masuk tidak dibatalkan otomatis
 * (kebijakan DP hangus ditentukan tim).
 */
export async function runStoreUnpaidMaintenance(ctx: { tenantModels?: any; tenantDbName?: string; tenantSlug?: string }): Promise<{ cancelled: number; reminded: number }> {
	const req: any = { tenantModels: ctx.tenantModels, isTenantRequest: !!ctx.tenantModels, tenantDbName: ctx.tenantDbName, tenantSlug: ctx.tenantSlug || '' };
	const { StoreOrder, StoreProduct } = resolveModels(req);
	const settings: any = await ensureSettings(req);
	const now = Date.now();
	let cancelled = 0;
	let reminded = 0;
	const days = autoCancelDays(settings);

	// Susulan: kabar status (Dikonfirmasi/Pre-order/Dibayar/Dikirim/Selesai) yang belum tercatat terkirim
	// untuk pesanan yang berubah dalam 3 hari terakhir. Sekali per pesanan+status (dijaga log emailLog).
	if (settings?.notifyBuyerEmail !== false) {
		const statusKind: Record<string, StoreEmailKind> = {
			confirmed: 'status_confirmed',
			preorder: 'status_preorder',
			paid: 'status_paid',
			shipped: 'status_shipped',
			completed: 'status_completed',
		};
		const pendingMail: any[] = await StoreOrder.find({
			customerEmail: { $nin: ['', null] },
			status: { $in: Object.keys(statusKind) },
			'emailLog.key': { $regex: '^want:' },
			updatedAt: { $gte: new Date(now - 3 * 86_400_000) },
		}).limit(200).lean();
		for (const o of pendingMail) {
			const kind = statusKind[o.status];
			const key = `once:${kind}`;
			if (!(o.emailLog || []).some((e: any) => e.key === `want:${kind}`)) continue; // status ini tidak diubah admin
			if ((o.emailLog || []).some((e: any) => e.key === key)) continue;
			// Jangan menyusul bila sudah pernah gagal 3x hari ini (hindari beban SMTP berulang tiap jam)
			const failedRecently = (o.emailLog || []).filter((e: any) => e.key === `failed:${kind}` && now - new Date(e.at).getTime() < 6 * 3_600_000).length;
			if (failedRecently >= 1) continue;
			sendBuyerEmail(req, o.orderNo, kind);
		}
	}

	if (days > 0) {
		const base = {
			status: { $in: ['pending', 'confirmed'] },
			paymentStatus: { $in: ['unpaid', 'rejected'] },
			cancelRequestedAt: null,
			'paymentChannelsSnapshot.0': { $exists: true },
		};
		const inFlight = (o: any) =>
			(o.payments || []).some((p: any) => p.status === 'submitted' || p.status === 'verified') ||
			(o.payments || []).some((p: any) => p.status === 'rejected' && p.verifiedAt && now - new Date(p.verifiedAt).getTime() < 86_400_000);

		// 1) pengingat 24 jam sebelum dibatalkan
		const remindFrom = new Date(now - days * 86_400_000);
		const remindTo = new Date(now - Math.max(0, days * 24 - 24) * 3_600_000);
		const toRemind: any[] = await StoreOrder.find({ ...base, createdAt: { $gt: remindFrom, $lte: remindTo } }).limit(500).lean();
		for (const o of toRemind) {
			if (inFlight(o)) continue;
			sendBuyerEmail(req, o.orderNo, 'remind_cancel', {}, 'remind_cancel');
			reminded++;
		}

		// 2) batalkan otomatis
		const stale: any[] = await StoreOrder.find({ ...base, createdAt: { $lte: remindFrom } }).limit(500).lean();
		for (const o of stale) {
			if (inFlight(o)) continue;
			const note = `${o.adminNote ? `${o.adminNote}
` : ''}[${new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })}] Dibatalkan otomatis: belum dibayar > ${days} hari`.slice(-1000);
			// atomik: hanya bila masih menunggu pembayaran (hindari balapan dengan upload bukti / admin)
			const before: any = await StoreOrder.findOneAndUpdate(
				{ _id: o._id, status: { $in: ['pending', 'confirmed'] }, paymentStatus: { $in: ['unpaid', 'rejected'] } },
				{ $set: { status: 'cancelled', adminNote: note, stockRestoredAt: o.stockRestoredAt || new Date(), updatedAt: new Date() } },
				{ new: false },
			).lean();
			if (!before) continue;
			if (!before.stockRestoredAt) await restoreOrderStock(StoreProduct, before);
			cancelled++;
			sendBuyerEmail(req, o.orderNo, 'cancelled', { cancelledBy: 'auto' });
			queueSheetSync(req, o.orderNo, { stock: true });
		}
	}

	// 3) pengingat pelunasan DP
	const soon = new Date(now + 3 * 86_400_000);
	const dpDue: any[] = await StoreOrder.find({
		status: { $nin: ['cancelled', 'completed'] },
		paymentPlan: 'dp',
		paymentStatus: 'dp_verified',
		settleBy: { $ne: null, $lte: soon },
	}).limit(500).lean();
	for (const o of dpDue) {
		sendBuyerEmail(req, o.orderNo, 'remind_settle', {}, 'remind_settle');
		reminded++;
	}

	if (cancelled > 0) {
		notifyStoreAdmins(req, 'store_order', {
			title: `${cancelled} pesanan dibatalkan otomatis`,
			description: `Belum dibayar lebih dari ${days} hari; stok sudah dikembalikan.`,
			actionUrl: '/dashboard/toko?tab=orders',
			tag: 'toko',
		});
	}
	return { cancelled, reminded };
}

export async function remindPendingStoreOrders(ctx: {
	tenantModels?: any;
	tenantDbName?: string;
	tenantSlug?: string;
}): Promise<number> {
	const req: any = {
		tenantModels: ctx.tenantModels,
		isTenantRequest: !!ctx.tenantModels,
		tenantDbName: ctx.tenantDbName,
		tenantSlug: ctx.tenantSlug || '',
	};
	const { StoreOrder } = resolveModels(req);
	const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
	const n = await StoreOrder.countDocuments({ status: 'pending', createdAt: { $lte: cutoff } });
	if (n > 0) {
		notifyStoreAdmins(req, 'store_order', {
			title: `${n} pesanan menunggu lebih dari 24 jam`,
			description: 'Cek pesanan, konfirmasi stok, lalu ubah statusnya di Dashboard → Toko → Pesanan.',
			actionUrl: '/dashboard/toko?tab=orders',
			tag: 'toko',
		});
	}
	// Bukti bayar belum diverifikasi, DP mendekati/lewat tenggat, permintaan batal belum ditangani
	const open = { status: { $ne: 'cancelled' } };
	const waiting = await StoreOrder.countDocuments({
		...open,
		paymentStatus: { $in: ['awaiting_verification', 'balance_awaiting_verification'] },
	});
	const soon = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
	const dueDp = await StoreOrder.countDocuments({
		...open,
		paymentPlan: 'dp',
		paymentStatus: { $nin: ['paid', 'refunded'] },
		settleBy: { $ne: null, $lte: soon },
	});
	const cancelReq = await StoreOrder.countDocuments({ ...open, cancelRequestedAt: { $ne: null } });
	const parts = [
		waiting ? `${waiting} bukti bayar menunggu verifikasi` : '',
		dueDp ? `${dueDp} pesanan DP mendekati/lewat tenggat pelunasan` : '',
		cancelReq ? `${cancelReq} permintaan pembatalan` : '',
	].filter(Boolean);
	if (parts.length) {
		notifyStoreAdmins(req, 'store_order', {
			title: 'Pembayaran toko perlu dicek',
			description: `${parts.join(' · ')}. Buka Dashboard → Toko → Pesanan / Pre-order.`,
			actionUrl: '/dashboard/toko?tab=preorders',
			tag: 'toko',
		});
	}
	return n;
}

// ───────────────────────────── Ulasan produk ─────────────────────────────
// Satu pesanan selesai × satu produk = satu ulasan, hanya untuk pembeli berakun. Foto/video memakai jalur upload
// yang sama dengan media lain (foto diproses ulang ke WebP, video divalidasi tipe + magic bytes, keduanya masuk
// antrean pemindai ClamAV). Model per toko (DB utama atau DB komunitas) lewat resolveModels.

const REVIEW_COMMENT_MAX = 1000;
const REVIEW_PAGE_MAX = 20;
const REVIEW_MEDIA_URL_RE = /^\/uploads\/(community\/[a-z0-9_-]+\/)?store\/reviews\/[\w.-]+$/i;
const REVIEW_REPORT_REASONS = ['spam', 'kasar', 'tidak_relevan', 'privasi', 'lainnya'] as const;

const reviewWriteRateLimiter = createPublicRateLimiter('store-review-write', [
	{ windowMs: 60 * 60_000, maxPerIp: 40, maxPerDevice: 20, label: '1 jam' },
]);
const reviewReportRateLimiter = createPublicRateLimiter('store-review-report', [
	{ windowMs: 60 * 60_000, maxPerIp: 20, maxPerDevice: 10, label: '1 jam' },
]);

/** Nama tampil: "Sulthan A." atau disamarkan "S*****n". Tidak pernah memakai email. */
function reviewAuthorLabel(name: string, anonymous: boolean): string {
	const clean = String(name || '').replace(/\s+/g, ' ').trim();
	if (!clean) return 'Pembeli';
	const chars = Array.from(clean.replace(/\s/g, ''));
	if (!anonymous) {
		const [first, second] = clean.split(' ');
		return second ? `${first} ${Array.from(second)[0].toUpperCase()}.` : first;
	}
	if (chars.length <= 2) return `${chars[0]}*`;
	return `${chars[0]}${'*'.repeat(Math.min(chars.length - 2, 5))}${chars[chars.length - 1]}`;
}

function cleanReviewComment(v: unknown): string {
	return String(v ?? '')
		.replace(/<[^>]*>/g, '')
		.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
		.replace(/\r\n/g, '\n')
		.replace(/\n{3,}/g, '\n\n')
		.trim()
		.slice(0, REVIEW_COMMENT_MAX);
}

const truthy = (v: unknown) => v === true || v === 'true' || v === '1' || v === 'on';

/** Buang media yang ditandai terinfeksi oleh pemindai antivirus. */
async function safeReviewMedia(list: { url: string; type: string }[]): Promise<{ url: string; type: string }[]> {
	if (!list?.length) return [];
	try {
		const bad: any[] = await (mainDbModels as any).FileUpload.find({ url: { $in: list.map((m) => m.url) }, scanStatus: 'infected' }).select('url').lean();
		if (!bad.length) return list;
		const blocked = new Set(bad.map((b) => b.url));
		return list.filter((m) => !blocked.has(m.url));
	} catch {
		return list;
	}
}

/** mine = pemilik pesanan (akun pembeli, cookie perangkat, atau token invoice) — bukan sekadar sedang login. */
async function shapeReview(r: any, ownedOrderNos: Set<string>) {
	const mine = ownedOrderNos.has(String(r.orderNo));
	return {
		id: String(r._id),
		productId: String(r.productId),
		orderNo: mine ? r.orderNo : undefined,
		rating: r.rating,
		comment: r.comment || '',
		media: await safeReviewMedia(r.media || []),
		author: r.authorLabel || 'Pembeli',
		anonymous: mine ? !!r.anonymous : undefined,
		variantLabel: r.variantLabel || '',
		createdAt: r.createdAt,
		editedAt: r.editedAt || null,
		mine,
		hidden: mine ? r.status === 'hidden' : undefined,
	};
}

/** Nomor pesanan SELESAI milik pengunjung ini (akun pembeli ATAU cookie perangkat) untuk produk tertentu. */
async function ownedCompletedOrders(req: Request, res: Response, productId?: any): Promise<any[]> {
	const { StoreOrder } = resolveModels(req);
	const buyerId = await getBuyerId(req);
	const { sessionKeyHash } = await getOrCreateGuestSession(req, res);
	const or: any[] = [{ guestSessionKeyHash: sessionKeyHash }];
	if (buyerId) or.push({ buyerId });
	const filter: any = { status: 'completed', $or: or };
	if (productId) filter['items.productId'] = productId;
	return StoreOrder.find(filter).select('orderNo items').limit(100).lean();
}

/** Nama untuk label ulasan: nama akun bila ada, selain itu nama pemesan di pesanan. */
async function reviewerName(req: Request, order: any): Promise<string> {
	const buyer = await getBuyer(req);
	return String((buyer && order.buyerId && String(order.buyerId) === String(buyer._id) ? buyer.name : '') || order.customerName || '');
}

async function deleteReviewFiles(urls: string[]) {
	for (const u of urls) {
		if (REVIEW_MEDIA_URL_RE.test(u)) await deleteFile(u).catch(() => {});
	}
}

/** Pisahkan & validasi file ulasan sebelum ada yang disimpan. Mengembalikan pesan error atau null. */
function validateReviewFiles(files: Express.Multer.File[], existingImages = 0, existingVideos = 0): string | null {
	let images = existingImages;
	let videos = existingVideos;
	for (const f of files) {
		const kind = classifyReviewMedia(f);
		if (!kind) return 'Hanya foto (JPG/PNG/WebP/HEIC) atau video (MP4/WebM/MOV) yang diizinkan';
		if (kind === 'image') {
			images++;
			if (f.size > REVIEW_MEDIA_LIMITS.maxImageBytes) return 'Ukuran foto maksimal 8 MB';
		} else {
			videos++;
			if (f.size > REVIEW_MEDIA_LIMITS.maxVideoBytes) return 'Ukuran video maksimal 30 MB';
		}
	}
	if (images > REVIEW_MEDIA_LIMITS.maxImages) return `Maksimal ${REVIEW_MEDIA_LIMITS.maxImages} foto`;
	if (videos > REVIEW_MEDIA_LIMITS.maxVideos) return `Maksimal ${REVIEW_MEDIA_LIMITS.maxVideos} video`;
	return null;
}

function reviewUploadError(err: any): string {
	if (err?.code === 'LIMIT_FILE_SIZE') return 'Ukuran file terlalu besar (foto maks 8 MB, video maks 30 MB)';
	if (err?.code === 'LIMIT_FILE_COUNT' || err?.code === 'LIMIT_UNEXPECTED_FILE') return `Maksimal ${REVIEW_MEDIA_LIMITS.maxImages} foto dan ${REVIEW_MEDIA_LIMITS.maxVideos} video`;
	return 'Upload gagal';
}

/** Daftar ulasan publik + ringkasan bintang (halaman produk). */
router.get('/public/products/:id/reviews', async (req, res) => {
	try {
		const id = String(req.params.id || '');
		if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: 'Produk tidak valid' });
		const { StoreReview } = resolveModels(req);
		const pid = new mongoose.Types.ObjectId(id);
		const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
		const limit = Math.min(REVIEW_PAGE_MAX, Math.max(1, parseInt(String(req.query.limit || '5'), 10) || 5));
		const sort = String(req.query.sort || 'new');
		const star = parseInt(String(req.query.star || ''), 10);
		const filter: any = { productId: pid, status: 'visible' };
		if (star >= 1 && star <= 5) filter.rating = star;
		if (sort === 'media') filter['media.0'] = { $exists: true };
		const sortSpec: any = sort === 'high' ? { rating: -1, createdAt: -1 } : sort === 'low' ? { rating: 1, createdAt: -1 } : { createdAt: -1 };

		const buyer = await getBuyer(req);
		const owned = await ownedCompletedOrders(req, res, pid);
		const ownedNos = new Set<string>(owned.map((o) => o.orderNo));
		const [rows, total, distRows] = await Promise.all([
			StoreReview.find(filter).sort(sortSpec).skip((page - 1) * limit).limit(limit).lean(),
			StoreReview.countDocuments(filter),
			StoreReview.aggregate([{ $match: { productId: pid, status: 'visible' } }, { $group: { _id: '$rating', n: { $sum: 1 } } }]),
		]);
		const dist: Record<string, number> = { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 };
		let count = 0;
		let sum = 0;
		for (const d of distRows) {
			dist[String(d._id)] = d.n;
			count += d.n;
			sum += d._id * d.n;
		}

		// Ulasan milik pengunjung ini (termasuk yang disembunyikan admin) + pesanan selesai yang belum diulas
		const mineDocs: any[] = ownedNos.size ? await StoreReview.find({ productId: pid, orderNo: { $in: Array.from(ownedNos) } }).sort({ createdAt: -1 }).lean() : [];
		const reviewed = new Set(mineDocs.map((d) => d.orderNo));
		const eligibleOrderNo = Array.from(ownedNos).find((n) => !reviewed.has(n)) || null;
		const viewer = {
			loggedIn: !!buyer,
			canReview: !!eligibleOrderNo,
			eligibleOrderNo,
			mine: mineDocs[0] ? await shapeReview(mineDocs[0], ownedNos) : null,
		};
		res.set('Cache-Control', 'private, no-cache');
		res.json({
			success: true,
			data: {
				summary: { average: count ? Math.round((sum / count) * 10) / 10 : 0, count, distribution: dist },
				items: await Promise.all(rows.map((r: any) => shapeReview(r, ownedNos))),
				page,
				total,
				hasMore: page * limit < total,
				viewer,
			},
		});
	} catch (e) {
		console.error('[store] reviews list', e);
		res.status(500).json({ message: 'Gagal memuat ulasan' });
	}
});

/** Ulasan untuk satu pesanan milik pengunjung (akun, cookie perangkat, atau ?inv=). */
router.get('/orders/:orderNo/reviews', async (req, res) => {
	try {
		const { StoreReview } = resolveModels(req);
		const orderNo = String(req.params.orderNo || '').trim();
		const order: any = await findOwnedOrder(req, res, orderNo);
		if (!order) return res.status(404).json({ message: 'Pesanan tidak ditemukan' });
		const reviews: any[] = await StoreReview.find({ orderNo }).lean();
		const byProduct = new Map(reviews.map((r) => [String(r.productId), r]));
		const owned = new Set<string>([orderNo]);
		const lines = [];
		for (const it of order.items || []) {
			if (!it.productId || it.lineKind === 'bundle') continue;
			const r = byProduct.get(String(it.productId));
			lines.push({
				productId: String(it.productId),
				name: it.name,
				slug: it.slug,
				variantLabel: it.variantLabel || '',
				review: r ? await shapeReview(r, owned) : null,
			});
		}
		res.json({ success: true, data: { orderNo, completed: order.status === 'completed', lines } });
	} catch (e) {
		console.error('[store] order reviews', e);
		res.status(500).json({ message: 'Gagal memuat ulasan pesanan' });
	}
});

/**
 * Penjaga upload ulasan — berjalan SEBELUM multer membaca body ke memori:
 *  - tolak Content-Length melebihi total batas (4 foto + 1 video + overhead),
 *  - wajib pemilik pesanan (akun / cookie perangkat / ?inv=) — 404 lebih dulu tanpa membaca file,
 *  - batasi jumlah upload ulasan yang diproses bersamaan di proses ini (hindari kehabisan RAM).
 */
const REVIEW_UPLOAD_MAX_BYTES = REVIEW_MEDIA_LIMITS.maxImages * REVIEW_MEDIA_LIMITS.maxImageBytes + REVIEW_MEDIA_LIMITS.maxVideoBytes + 2 * 1024 * 1024;
const REVIEW_UPLOAD_MAX_CONCURRENT = 4;
let reviewUploadsInFlight = 0;

async function reviewUploadGuard(req: Request, res: Response, next: NextFunction) {
	try {
		const len = parseInt(String(req.headers['content-length'] || '0'), 10);
		if (len > REVIEW_UPLOAD_MAX_BYTES) return res.status(413).json({ message: 'Total ukuran file terlalu besar (maks 4 foto 8 MB + 1 video 30 MB)' });
		const { StoreReview } = resolveModels(req);
		let orderNo = String(req.params.orderNo || '').trim();
		if (!orderNo && req.params.id) {
			const rv: any = mongoose.isValidObjectId(String(req.params.id)) ? await StoreReview.findById(req.params.id).select('orderNo').lean() : null;
			if (!rv) return res.status(404).json({ message: 'Ulasan tidak ditemukan' });
			orderNo = rv.orderNo;
		}
		const owned = orderNo ? await findOwnedOrder(req, res, orderNo) : null;
		if (!owned) return res.status(404).json({ message: 'Pesanan tidak ditemukan' });
		if (reviewUploadsInFlight >= REVIEW_UPLOAD_MAX_CONCURRENT) {
			res.set('Retry-After', '10');
			return res.status(429).json({ message: 'Server sedang memproses banyak upload. Coba lagi beberapa detik lagi.' });
		}
		reviewUploadsInFlight++;
		let released = false;
		const release = () => {
			if (!released) {
				released = true;
				reviewUploadsInFlight--;
			}
		};
		res.on('finish', release);
		res.on('close', release);
		next();
	} catch (e) {
		console.error('[store] review upload guard', e);
		res.status(500).json({ message: 'Gagal memproses upload' });
	}
}

/** Tulis ulasan (multipart: productId, rating, comment, anonymous, media[]). Pemilik pesanan selesai, login tidak wajib. */
router.post('/orders/:orderNo/reviews', reviewWriteRateLimiter, reviewUploadGuard, (req, res) => {
	reviewMediaMiddleware.array('media', REVIEW_MEDIA_LIMITS.maxImages + REVIEW_MEDIA_LIMITS.maxVideos)(req, res, async (err: any) => {
		const savedUrls: string[] = [];
		try {
			if (err) return res.status(400).json({ message: reviewUploadError(err) });
			const { StoreReview } = resolveModels(req);
			const orderNo = String(req.params.orderNo || '').trim();
			const order: any = await findOwnedOrder(req, res, orderNo);
			if (!order) return res.status(404).json({ message: 'Pesanan tidak ditemukan' });
			if (order.status !== 'completed') return res.status(409).json({ message: 'Ulasan bisa ditulis setelah pesanan selesai' });

			const body: any = req.body || {};
			const productId = String(body.productId || '');
			const line = (order.items || []).find((i: any) => i.lineKind !== 'bundle' && i.productId && String(i.productId) === productId);
			if (!line) return res.status(400).json({ message: 'Produk tidak ada di pesanan ini' });
			const rating = parseInt(String(body.rating || ''), 10);
			if (!(rating >= 1 && rating <= 5)) return res.status(400).json({ message: 'Pilih rating 1 sampai 5 bintang' });
			if (await StoreReview.exists({ orderNo, productId: line.productId })) {
				return res.status(409).json({ message: 'Kamu sudah mengulas produk ini dari pesanan ini. Edit ulasan yang ada.' });
			}
			const files = ((req.files as Express.Multer.File[]) || []).filter(Boolean);
			const bad = validateReviewFiles(files);
			if (bad) return res.status(400).json({ message: bad });

			const tenantCtx = tenantCtxFromReq(req as any);
			const media: { url: string; type: 'image' | 'video' }[] = [];
			for (const f of files) {
				try {
					const m = await uploadStoreReviewMedia(f, tenantCtx);
					savedUrls.push(m.url);
					media.push({ url: m.url, type: m.type });
				} catch (e) {
					await deleteReviewFiles(savedUrls);
					return res.status(400).json({ message: 'Salah satu file tidak valid atau gagal diproses' });
				}
			}
			const anonymous = truthy(body.anonymous);
			try {
				const doc: any = await StoreReview.create({
					productId: line.productId,
					orderNo,
					buyerId: order.buyerId || null,
					rating,
					comment: cleanReviewComment(body.comment),
					media,
					anonymous,
					authorLabel: reviewAuthorLabel(await reviewerName(req, order), anonymous),
					productName: line.name,
					variantLabel: line.variantLabel || '',
				});
				return res.status(201).json({ success: true, data: await shapeReview(doc.toObject(), new Set([orderNo])) });
			} catch (e: any) {
				await deleteReviewFiles(savedUrls);
				if (e?.code === 11000) return res.status(409).json({ message: 'Kamu sudah mengulas produk ini dari pesanan ini.' });
				throw e;
			}
		} catch (e) {
			await deleteReviewFiles(savedUrls);
			console.error('[store] review create', e);
			res.status(500).json({ message: 'Gagal menyimpan ulasan' });
		}
	});
});

/** Edit ulasan (multipart; keepMedia = JSON array URL yang dipertahankan, media[] = tambahan). Bukti: pemilik pesanan. */
router.patch('/reviews/:id', reviewWriteRateLimiter, reviewUploadGuard, (req, res) => {
	reviewMediaMiddleware.array('media', REVIEW_MEDIA_LIMITS.maxImages + REVIEW_MEDIA_LIMITS.maxVideos)(req, res, async (err: any) => {
		const savedUrls: string[] = [];
		try {
			if (err) return res.status(400).json({ message: reviewUploadError(err) });
			const id = String(req.params.id || '');
			if (!mongoose.isValidObjectId(id)) return res.status(404).json({ message: 'Ulasan tidak ditemukan' });
			const { StoreReview } = resolveModels(req);
			const review: any = await StoreReview.findById(id);
			if (!review) return res.status(404).json({ message: 'Ulasan tidak ditemukan' });
			const order: any = await findOwnedOrder(req, res, review.orderNo);
			if (!order) return res.status(404).json({ message: 'Ulasan tidak ditemukan' });

			const body: any = req.body || {};
			const set: any = { editedAt: new Date() };
			if (body.rating !== undefined) {
				const rating = parseInt(String(body.rating), 10);
				if (!(rating >= 1 && rating <= 5)) return res.status(400).json({ message: 'Rating 1 sampai 5 bintang' });
				set.rating = rating;
			}
			if (body.comment !== undefined) set.comment = cleanReviewComment(body.comment);
			if (body.anonymous !== undefined) {
				set.anonymous = truthy(body.anonymous);
				set.authorLabel = reviewAuthorLabel(await reviewerName(req, order), set.anonymous);
			}

			let keep: { url: string; type: 'image' | 'video' }[] = review.media.map((m: any) => ({ url: m.url, type: m.type }));
			if (body.keepMedia !== undefined) {
				let wanted: string[] = [];
				try {
					const parsed = JSON.parse(String(body.keepMedia));
					if (Array.isArray(parsed)) wanted = parsed.map(String);
				} catch {
					return res.status(400).json({ message: 'Daftar media tidak valid' });
				}
				keep = keep.filter((m) => wanted.includes(m.url));
			}
			const removed = review.media.map((m: any) => m.url).filter((u: string) => !keep.some((k) => k.url === u));
			const files = ((req.files as Express.Multer.File[]) || []).filter(Boolean);
			const bad = validateReviewFiles(files, keep.filter((m) => m.type === 'image').length, keep.filter((m) => m.type === 'video').length);
			if (bad) return res.status(400).json({ message: bad });

			const tenantCtx = tenantCtxFromReq(req as any);
			for (const f of files) {
				try {
					const m = await uploadStoreReviewMedia(f, tenantCtx);
					savedUrls.push(m.url);
					keep.push({ url: m.url, type: m.type });
				} catch {
					await deleteReviewFiles(savedUrls);
					return res.status(400).json({ message: 'Salah satu file tidak valid atau gagal diproses' });
				}
			}
			set.media = keep;
			const updated: any = await StoreReview.findOneAndUpdate({ _id: id }, { $set: set }, { new: true }).lean();
			await deleteReviewFiles(removed);
			res.json({ success: true, data: await shapeReview(updated, new Set([review.orderNo])) });
		} catch (e) {
			await deleteReviewFiles(savedUrls);
			console.error('[store] review edit', e);
			res.status(500).json({ message: 'Gagal mengubah ulasan' });
		}
	});
});

router.delete('/reviews/:id', reviewWriteRateLimiter, async (req, res) => {
	try {
		const id = String(req.params.id || '');
		if (!mongoose.isValidObjectId(id)) return res.status(404).json({ message: 'Ulasan tidak ditemukan' });
		const { StoreReview, StoreReviewReport } = resolveModels(req);
		const existing: any = await StoreReview.findById(id).select('orderNo').lean();
		if (!existing || !(await findOwnedOrder(req, res, existing.orderNo))) return res.status(404).json({ message: 'Ulasan tidak ditemukan' });
		const review: any = await StoreReview.findOneAndDelete({ _id: id }).lean();
		if (!review) return res.status(404).json({ message: 'Ulasan tidak ditemukan' });
		await StoreReviewReport.deleteMany({ reviewId: review._id }).catch(() => {});
		await deleteReviewFiles((review.media || []).map((m: any) => m.url));
		res.json({ success: true, message: 'Ulasan dihapus' });
	} catch (e) {
		console.error('[store] review delete', e);
		res.status(500).json({ message: 'Gagal menghapus ulasan' });
	}
});

/** Laporkan ulasan (siapa pun; satu laporan per pelapor per ulasan). */
router.post('/reviews/:id/report', reviewReportRateLimiter, async (req, res) => {
	try {
		const id = String(req.params.id || '');
		if (!mongoose.isValidObjectId(id)) return res.status(404).json({ message: 'Ulasan tidak ditemukan' });
		const { StoreReview, StoreReviewReport } = resolveModels(req);
		const review: any = await StoreReview.findOne({ _id: id, status: 'visible' }).select('buyerId orderNo productName').lean();
		if (!review) return res.status(404).json({ message: 'Ulasan tidak ditemukan' });
		const buyer = await getBuyer(req);
		if (buyer && review.buyerId && String(buyer._id) === String(review.buyerId)) return res.status(400).json({ message: 'Tidak bisa melaporkan ulasan sendiri' });
		const mineOrders = await ownedCompletedOrders(req, res);
		if (mineOrders.some((o: any) => o.orderNo === review.orderNo)) return res.status(400).json({ message: 'Tidak bisa melaporkan ulasan sendiri' });
		const reason = REVIEW_REPORT_REASONS.includes(String(req.body?.reason) as any) ? String(req.body.reason) : 'lainnya';
		const note = String(req.body?.note || '').replace(/<[^>]*>/g, '').trim().slice(0, 200);
		const rawKey = buyer ? `b:${buyer._id}` : `ip:${String((req as any).ip || '')}:${String(req.headers['user-agent'] || '').slice(0, 80)}`;
		const reporterKey = crypto.createHash('sha256').update(rawKey).digest('hex').slice(0, 32);
		try {
			await StoreReviewReport.create({ reviewId: review._id, reporterKey, reason, note });
		} catch (e: any) {
			if (e?.code === 11000) return res.json({ success: true, message: 'Laporanmu sudah kami terima' });
			throw e;
		}
		const updated: any = await StoreReview.findOneAndUpdate({ _id: review._id }, { $inc: { reportCount: 1 } }, { new: true }).select('reportCount').lean();
		if (updated?.reportCount === 1) {
			notifyStoreAdmins(req, 'store_order', {
				title: 'Ulasan dilaporkan',
				description: `Ulasan untuk ${review.productName || 'produk'} dilaporkan (${reason}) — cek dan moderasi`,
				actionUrl: '/dashboard/toko?tab=reviews',
				tag: 'toko',
			});
		}
		res.json({ success: true, message: 'Terima kasih, laporanmu kami terima' });
	} catch (e) {
		console.error('[store] review report', e);
		res.status(500).json({ message: 'Gagal mengirim laporan' });
	}
});

/** Moderasi ulasan: toko.reviews.manage atau toko.manage. */
async function requireReviewsManage(req: Request, res: Response, next: NextFunction) {
	if (!req.user) return res.status(401).json({ message: 'Authentication required' });
	const perms = await getEffectivePermissions(req);
	if (hasPerm(perms, 'toko.reviews.manage') || hasPerm(perms, 'toko.manage')) return next();
	return res.status(403).json({ message: 'Perlu permission toko.reviews.manage' });
}

router.get('/admin/reviews', authenticate, requireReviewsManage, async (req, res) => {
	try {
		const { StoreReview, StoreOrder } = resolveModels(req);
		const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
		const limit = Math.min(50, Math.max(1, parseInt(String(req.query.limit || '20'), 10) || 20));
		const f = String(req.query.filter || 'all');
		const filter: any = {};
		if (f === 'reported') filter.reportCount = { $gt: 0 };
		if (f === 'hidden') filter.status = 'hidden';
		const q = String(req.query.q || '').trim().slice(0, 80);
		if (q) filter.$or = [{ orderNo: { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } }, { productName: { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } }];
		const sort: any = f === 'reported' ? { reportCount: -1, createdAt: -1 } : { createdAt: -1 };
		const [rows, total] = await Promise.all([
			StoreReview.find(filter).sort(sort).skip((page - 1) * limit).limit(limit).lean(),
			StoreReview.countDocuments(filter),
		]);
		const orders: any[] = await StoreOrder.find({ orderNo: { $in: rows.map((r: any) => r.orderNo) } }).select('orderNo customerName').lean();
		const nameBy = new Map(orders.map((o) => [o.orderNo, o.customerName]));
		res.json({
			success: true,
			data: rows.map((r: any) => ({
				id: String(r._id),
				productId: String(r.productId),
				productName: r.productName,
				variantLabel: r.variantLabel || '',
				orderNo: r.orderNo,
				customerName: nameBy.get(r.orderNo) || '',
				author: r.authorLabel,
				rating: r.rating,
				comment: r.comment,
				media: r.media || [],
				status: r.status,
				hiddenReason: r.hiddenReason || '',
				reportCount: r.reportCount || 0,
				createdAt: r.createdAt,
				editedAt: r.editedAt || null,
			})),
			meta: { page, limit, total },
		});
	} catch (e) {
		console.error('[store] admin reviews', e);
		res.status(500).json({ message: 'Gagal memuat ulasan' });
	}
});

router.get('/admin/reviews/:id/reports', authenticate, requireReviewsManage, async (req, res) => {
	try {
		const id = String(req.params.id || '');
		if (!mongoose.isValidObjectId(id)) return res.status(404).json({ message: 'Ulasan tidak ditemukan' });
		const { StoreReviewReport } = resolveModels(req);
		const rows: any[] = await StoreReviewReport.find({ reviewId: id }).sort({ createdAt: -1 }).limit(50).select('reason note createdAt').lean();
		res.json({ success: true, data: rows });
	} catch (e) {
		res.status(500).json({ message: 'Gagal memuat laporan' });
	}
});

router.patch('/admin/reviews/:id', authenticate, requireReviewsManage, async (req, res) => {
	try {
		const id = String(req.params.id || '');
		if (!mongoose.isValidObjectId(id)) return res.status(404).json({ message: 'Ulasan tidak ditemukan' });
		const status = String(req.body?.status || '');
		if (!['visible', 'hidden'].includes(status)) return res.status(400).json({ message: 'Status tidak valid' });
		const { StoreReview } = resolveModels(req);
		const set: any =
			status === 'hidden'
				? { status, hiddenReason: String(req.body?.reason || '').replace(/<[^>]*>/g, '').trim().slice(0, 200), hiddenBy: String((req.user as any)?.username || ''), hiddenAt: new Date() }
				: { status, hiddenReason: '', hiddenBy: '', hiddenAt: null };
		const r = await StoreReview.findOneAndUpdate({ _id: id }, { $set: set }, { new: true }).lean();
		if (!r) return res.status(404).json({ message: 'Ulasan tidak ditemukan' });
		res.json({ success: true, message: status === 'hidden' ? 'Ulasan disembunyikan' : 'Ulasan ditampilkan' });
	} catch (e) {
		console.error('[store] admin review status', e);
		res.status(500).json({ message: 'Gagal mengubah status ulasan' });
	}
});

router.delete('/admin/reviews/:id', authenticate, requireReviewsManage, async (req, res) => {
	try {
		const id = String(req.params.id || '');
		if (!mongoose.isValidObjectId(id)) return res.status(404).json({ message: 'Ulasan tidak ditemukan' });
		const { StoreReview, StoreReviewReport } = resolveModels(req);
		const r: any = await StoreReview.findOneAndDelete({ _id: id }).lean();
		if (!r) return res.status(404).json({ message: 'Ulasan tidak ditemukan' });
		await StoreReviewReport.deleteMany({ reviewId: r._id }).catch(() => {});
		await deleteReviewFiles((r.media || []).map((m: any) => m.url));
		res.json({ success: true, message: 'Ulasan dihapus' });
	} catch (e) {
		console.error('[store] admin review delete', e);
		res.status(500).json({ message: 'Gagal menghapus ulasan' });
	}
});

export default router;
