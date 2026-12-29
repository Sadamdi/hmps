import odm from '../db/pg';
import { z } from 'zod';
import cookieParser from 'cookie-parser';
import type { Express, Request } from 'express';
import fs from 'fs';
import { createServer, type Server } from 'http';
import path from 'path';
import { Readable } from 'stream';
import { withCampusDays } from './services/campus-days';
import { PostSharing, Comment } from '../db/models';
import { getDashboardTodo } from './services/dashboard-todo';
import * as mainDbModels from '../db/models';
import {
	authenticate,
	authenticateOptional,
	authorize,
	assertTopRoleImmutable,
	buildRoleLevelMap,
	canManageRole,
	isTopRole,
	roleLevelOf,
	TOP_ROLE_LEVEL,
	createSessionRecord,
	generateToken,
	mainOnly,
	requirePermission,
	verifyPassword,
} from './auth';
import { invokeBannerRender } from './banner-render-invoke';
import { DEFAULT_MEMBER_IMAGE_PATH } from './constants/default-image';
import { gdriveProxyRateLimiter } from './middleware/public-rate-limit';
import {
	isDriveFileIdReferencedByPublicContent,
	normalizeBeritaAttachmentArray,
	normalizeEventAttachmentArray,
} from './event-attachments';
import { isProcessableImage, processImage } from './image-processor';
import {
	readPublicJsonCache,
	writePublicJsonCache,
} from './lib/public-json-cache';
import { ShortJsonCache } from './lib/short-cache';
import { getMascotFacts } from './services/mascot-facts';
import { getMascotPicks, getMascotTips, refreshPicksOnWrite } from './services/mascot-picks';
import { getProdiDocument, getProdiLinkIssues, ProdiDocumentError, prodiDocumentErrorPage } from './services/prodi-documents';
import {
	attachLibraryDisplayFields,
	removeLibraryFromAllRelations,
	syncBeritaGalleryLinksOnSave,
	syncEventGalleryLinksOnSave,
	syncLibraryLinksOnSave,
} from './library-relations';
import {
	getMiddlewareSettings,
	updateMiddlewareSettings,
} from './models/middleware-settings';
import { mainStorage } from './main-storage';
import chatRouter from './routes/chat';
import { createPublicRateLimiter as createIdentifyRateLimiter } from './middleware/public-rate-limit';
import buyerRouter from './routes/buyer';
import karyaRouter from './routes/karya';
import mediaTrashRouter from './routes/media-trash';
import recycleRouter from './routes/recycle';
import { trackRecycle, type RecycleKind } from './services/recycle-bin';
import embedDomainsRouter from './routes/embed-domains';
import { setEmbedAllowlistChangeHook } from './services/embed-domain-analysis';
import verifyRouter from './routes/verify';
import aiEnhanceRouter from './routes/ai-enhance';
import commentRouter from './routes/comments';
import feedbackRouter from './routes/feedback';
import notificationRouter from './routes/notifications';
import sharingRouter, { expirePendingShares } from './routes/sharing';
import storeRouter from './routes/store';
import systemErrorRouter from './routes/system-errors';
import monitorRouter from './routes/monitor';
import socialFeedRouter from './routes/social-feed';
import {
	DEFAULT_THEME_COLOR,
	deriveBannerColorsFromTheme,
} from './services/banner-theme-derive';
import { registerUpload } from './services/file-scanner';
import { trashPath } from './lib/media-trash';
import { notifyPublicContent } from './services/public-content-notify';
import {
	applyOrganizationStructureAutoFill,
	previewOrganizationStructureAutoFill,
} from './services/organization-structure-auto-fill';
import {
	confirmWithResetToken,
	consumeResetTokenSession,
	createOtpChallenge,
	OtpError,
	RateLimitError,
	validateResetToken,
	verifyAndIssueResetToken,
	verifyOtpChallenge,
} from './services/otp';
import {
	cleanupBeritaImages,
	cleanupTempDir,
	DEFAULT_BERITA_IMAGE_PATH,
	deleteFile,
	extractImageUrlsFromContent,
	isProtectedDefaultImageUrl,
	PROJECT_ROOT,
	promoteTempFile,
	removeCommunityUploadDirectories,
	resolveTenantPaths,
	TEMP_UPLOAD_TTL_MS,
	tenantCtxFromReq,
	uploadBeritaAttachment,
	uploadBeritaImage,
	uploadFilosofiImage,
	uploadHandler,
	uploadMiddleware,
	uploadOrganizationMemberImage,
	uploadProdiLabPhoto,
	uploadProdiLecturerPhoto,
	uploadProdiOrganizationStructureImage,
	uploadTempOnboarding,
} from './upload';
import { enrichEventTreesWithAuthors } from './services/event-authors';
import { getPublisherDisplayName } from './user-display';
import rateLimit from 'express-rate-limit';
import { lookupGeo, getRealClientIp } from './lib/geoip';
import { sendRouteError } from './lib/http-error';
import { getSystemHealth, getStorageBreakdown } from './lib/system-health';
import { getProcessSnapshot, type ProcessRow } from './lib/process-monitor';
import {
	PageVisit,
	BOT_UA_REGEX,
	PUBLIC_SKIP_PREFIXES,
	detectDevice,
	maskIp,
	parseReferrer,
} from './models/page-visit';
import { VisitorStats } from './models/visitor-stats';
import { SecurityEvent, logSecurityEvent } from './models/security-event';
import { LoginAttempt, logLoginAttempt } from './models/login-attempt';
import {
	accountLockRemaining,
	recordAccountLoginFailure,
	resetAccountLoginFailures,
} from './middleware/account-login-throttle';

import { randomBytes } from 'node:crypto';
import { isCommonWeakPassword } from './lib/weak-passwords';
import { MAIN_STORE_PATH } from '@shared/store-path';
import { createUiConfigRouter } from './routes/ui-config';
import { authorizeSettingsUpdate } from './middleware/settings-fields';
/** Password acak 14 karakter (tanpa karakter mirip: 0/O, 1/l/I). */
function generateStrongPassword(): string {
	const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
	const bytes = randomBytes(14);
	return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

function envIntRoutes(name: string, fallback: number): number {
	const v = parseInt(process.env[name] || '', 10);
	return Number.isFinite(v) && v > 0 ? v : fallback;
}

const API_BERITA_LIST_CACHE_MS = envIntRoutes('API_BERITA_LIST_CACHE_MS', 6000);
/** Respons JSON daftar berita publik — kurangi puluhan kueri database per detik saat traffic tinggi. */
const beritaListPublicCache = new ShortJsonCache(API_BERITA_LIST_CACHE_MS, 48);

const API_SETTINGS_CACHE_MS = envIntRoutes('API_SETTINGS_CACHE_MS', 30000);
const settingsPublicCache = new ShortJsonCache(API_SETTINGS_CACHE_MS, 32);
setEmbedAllowlistChangeHook(() => settingsPublicCache.clear());

const API_HOME_IMAGES_ACTIVE_CACHE_MS = envIntRoutes(
	'API_HOME_IMAGES_ACTIVE_CACHE_MS',
	30000,
);
const homeImagesActivePublicCache = new ShortJsonCache(
	API_HOME_IMAGES_ACTIVE_CACHE_MS,
	16,
);

/**
 * Returns tenant storage for tenant requests, otherwise mainStorage.
 * Use this in route handlers to make them multi-tenant aware.
 */
function resolveStorage(req: Request): any {
	return req.tenantStorage || mainStorage;
}

function resolveModels(req: Request): any {
	if (req.tenantModels) return req.tenantModels;
	// Import statis (modul sudah di-import di atas); `require` tidak ada di mode dev ESM
	return mainDbModels;
}

/**
 * File lampiran lokal bisa dipakai bersama (mis. berita disalin ke event memakai URL yang sama).
 * Sebelum menghapus file dari disk, pastikan tidak ada berita/event lain yang masih merujuknya.
 */
async function isAttachmentUrlUsedElsewhere(
	req: Request,
	url: string,
	self: { kind: 'berita' | 'event'; id: string },
): Promise<boolean> {
	try {
		const { Berita, Event } = resolveModels(req);
		const notSelf = (kind: 'berita' | 'event') =>
			self.kind === kind && odm.Types.ObjectId.isValid(self.id) ? { _id: { $ne: self.id } } : {};
		const [b, e] = await Promise.all([
			Berita.exists({ ...notSelf('berita'), $or: [{ 'attachments.url': url }, { image: url }] }),
			Event.exists({ ...notSelf('event'), $or: [{ 'attachments.url': url }, { thumbnail: url }] }),
		]);
		return !!(b || e);
	} catch {
		return true; // ragu → jangan hapus file
	}
}

function tenantCacheKey(req: Request): string {
	const r = req as Request & { isTenantRequest?: boolean; tenantSlug?: string };
	return r.isTenantRequest && r.tenantSlug ? String(r.tenantSlug) : 'main';
}

function isValidPeriodRange(period: string): boolean {
	if (!/^\d{4}-\d{4}$/.test(period)) return false;
	const [start, end] = period.split('-').map((part) => parseInt(part, 10));
	return end === start + 1;
}

/** Pastikan role ada di koleksi Role dan aktif (untuk create/update user). */
async function assertActiveRoleForStorage(
	storage: any,
	roleName: unknown,
): Promise<void> {
	if (typeof roleName !== 'string' || !roleName.trim()) {
		const e: any = new Error('Role tidak valid');
		e.statusCode = 400;
		throw e;
	}
	const name = roleName.trim();
	const roleDoc = await storage.getRoleByName(name);
	if (!roleDoc || (roleDoc as any).isActive === false) {
		const e: any = new Error('Role tidak ditemukan atau tidak aktif');
		e.statusCode = 400;
		throw e;
	}
}

// Import security middleware
import {
	loginLimiter,
	loginSchema,
	uploadLimiter,
	validateFileUpload,
	validateInput,
} from './security';

// Define user type sesuai skema akun
interface UserWithRole {
	_id: string;
	username: string;
	name: string;
	email: string;
	role: string;
	division?: string;
	password?: string;
	createdAt?: Date;
	updatedAt?: Date;
	lastLogin?: Date;
}

function getPaginationParams(query: any) {
	const pageRaw = query?.page;
	const limitRaw = query?.limit;
	const page = Math.max(1, parseInt(String(pageRaw || '1'), 10));
	const limit = Math.min(
		100,
		Math.max(1, parseInt(String(limitRaw || '10'), 10)),
	);
	const isPaginated = pageRaw !== undefined || limitRaw !== undefined;
	return { page, limit, isPaginated };
}

function toUrlSlug(value: string): string {
	return (value || '')
		.toLowerCase()
		.trim()
		.replace(/[^\w\s-]/g, '')
		.replace(/[\s_]+/g, '-')
		.replace(/-+/g, '-')
		.replace(/^-+|-+$/g, '')
		.substring(0, 80);
}

/**
 * Konten yang aksesnya baru diminta atau undangannya belum diterima hanya boleh tampil sebagai judul.
 * Isi, gambar, dan lampirannya baru terbuka setelah disetujui.
 */
function pendingSharePreview(item: any): any {
	const src = typeof item?.toObject === 'function' ? item.toObject() : item;
	const keep = ['_id', 'title', 'published', 'authorId', 'createdBy', 'yearId', 'parentId', 'month', 'startDate', 'endDate', 'type', 'createdAt', 'updatedAt'];
	const out: any = { excerpt: '', content: '', description: '', fullDescription: '', tags: [], images: [], attachments: [] };
	for (const k of keep) if (src?.[k] !== undefined) out[k] = src[k];
	return out;
}

/** Izin baru yang diberikan ke orang atau peran lain tidak boleh melebihi izin pemberinya. */
async function permissionsBeyond(req: Request, storage: any, granted: unknown, already: string[] = []): Promise<string[]> {
	const user = req.user as UserWithRole;
	if (isTopRole(user?.role || '', await buildRoleLevelMap(storage))) return [];
	const allowed = new Set([...(await storage.getUserPermissions(String(user._id))), ...already]);
	return (Array.isArray(granted) ? granted : []).map(String).filter((p) => !allowed.has(p));
}

/** ID konten dipakai sebagai nama folder unggahan: hanya huruf, angka, `-`, dan `_`. */
const MEDIA_FOLDER_ID = /^[A-Za-z0-9_-]{1,80}$/;

/** Unggah gambar/lampiran isi konten: butuh izin menulis modul itu, atau akses edit yang sudah disetujui. */
function requireContentWriter(moduleName: 'berita' | 'events') {
	return async (req: Request, res: any, next: any) => {
		try {
			const userId = String((req.user as UserWithRole)?._id || '');
			const own: string[] = await resolveStorage(req).getUserPermissions(userId);
			if (['create', 'edit', 'edit_others'].some((a) => own.includes(`${moduleName}.${a}`))) return next();
			const SharingModel = (req as any).tenantModels?.PostSharing || PostSharing;
			const shared = await SharingModel.countDocuments({
				entityType: moduleName,
				targetId: userId,
				status: 'approved',
				permission: 'edit',
			});
			if (shared > 0) return next();
			return res.status(403).json({ message: 'Anda belum punya izin mengunggah berkas untuk konten ini' });
		} catch (error) {
			console.error('Content upload permission error:', error);
			return res.status(500).json({ message: 'Internal server error' });
		}
	};
}

async function hasApprovedSharing(
	entityType: string,
	entityId: string,
	userId: string,
	requiredPermission: 'view' | 'edit',
	req?: Request,
): Promise<boolean> {
	const SharingModel = (req as any)?.tenantModels?.PostSharing || PostSharing;
	const storage = req ? resolveStorage(req) : mainStorage;
	const filter: any = {
		entityType,
		entityId,
		targetId: userId,
		status: 'approved',
	};
	if (requiredPermission === 'edit') {
		filter.permission = 'edit';
	}
	const count = await SharingModel.countDocuments(filter);
	if (count > 0) return true;

	if (entityType === 'events') {
		let current = await storage.getEventById(entityId);
		while (current && (current as any).parentId) {
			const parentId = String((current as any).parentId);
			const parentFilter: any = {
				entityType: 'events',
				entityId: parentId,
				targetId: userId,
				status: 'approved',
			};
			if (requiredPermission === 'edit') {
				parentFilter.permission = 'edit';
			}
			const parentShareCount = await SharingModel.countDocuments(parentFilter);
			if (parentShareCount > 0) return true;
			current = await storage.getEventById(parentId);
		}
	}

	return false;
}

async function checkBeritaPermission(
	user: UserWithRole,
	berita: any,
	action: 'edit' | 'delete' | 'publish',
	req?: Request,
): Promise<boolean> {
	try {
		const storage = req ? resolveStorage(req) : mainStorage;
		const permissions = await storage.getUserPermissions(String(user._id));
		const isOwner = user._id.toString() === (berita.authorId || '').toString();
		const beritaId = String(berita._id || berita.id);

		switch (action) {
			case 'edit':
				if (
					(permissions.includes('berita.edit') && isOwner) ||
					permissions.includes('berita.edit_others')
				)
					return true;
				return hasApprovedSharing(
					'berita',
					beritaId,
					user._id.toString(),
					'edit',
					req,
				);
			case 'delete':
				if (
					(permissions.includes('berita.delete') && isOwner) ||
					permissions.includes('berita.delete_others')
				)
					return true;
				// Akses edit yang dibagikan hanya untuk mengubah, bukan menghapus
				return false;
			case 'publish':
				return permissions.includes('berita.publish');
			default:
				return false;
		}
	} catch (error) {
		console.error('Error checking berita permission:', error);
		return false;
	}
}

async function checkEventPermission(
	user: UserWithRole,
	event: any,
	action: 'view' | 'edit' | 'delete' | 'publish',
	req?: Request,
): Promise<boolean> {
	try {
		const storage = req ? resolveStorage(req) : mainStorage;
		const permissions = await storage.getUserPermissions(String(user._id));
		const isOwner = user._id.toString() === (event.createdBy || '').toString();
		const eventId = String(event._id || event.id);

		switch (action) {
			case 'view':
				if (
					(permissions.includes('events.view') && isOwner) ||
					permissions.includes('events.view_others')
				)
					return true;
				return hasApprovedSharing(
					'events',
					eventId,
					user._id.toString(),
					'view',
					req,
				);
			case 'edit':
				if (
					(permissions.includes('events.edit') && isOwner) ||
					permissions.includes('events.edit_others')
				)
					return true;
				return hasApprovedSharing(
					'events',
					eventId,
					user._id.toString(),
					'edit',
					req,
				);
			case 'delete':
				if (
					(permissions.includes('events.delete') && isOwner) ||
					permissions.includes('events.delete_others')
				)
					return true;
				// Akses edit yang dibagikan hanya untuk mengubah, bukan menghapus
				return false;
			case 'publish':
				return permissions.includes('events.publish');
			default:
				return false;
		}
	} catch (error) {
		console.error('Error checking event permission:', error);
		return false;
	}
}

async function canViewBerita(
	user: UserWithRole | undefined,
	berita: any,
	req?: Request,
): Promise<boolean> {
	if (!user) return false;
	if (berita.published) return true;
	const storage = req ? resolveStorage(req) : mainStorage;
	const permissions = await storage.getUserPermissions(String(user._id));
	const isOwner = user._id.toString() === (berita.authorId || '').toString();
	if (
		(permissions.includes('berita.view') && isOwner) ||
		permissions.includes('berita.view_others')
	)
		return true;
	const beritaId = String(berita._id || berita.id);
	return hasApprovedSharing(
		'berita',
		beritaId,
		user._id.toString(),
		'view',
		req,
	);
}

async function checkLibraryPermission(
	user: UserWithRole,
	libraryItem: any,
	action: 'edit' | 'delete',
	req?: Request,
): Promise<boolean> {
	try {
		const storage = req ? resolveStorage(req) : mainStorage;
		const permissions = await storage.getUserPermissions(String(user._id));
		const isOwner =
			user._id.toString() === (libraryItem.authorId || '').toString();
		const itemId = String(libraryItem._id || libraryItem.id);

		switch (action) {
			case 'edit':
				if (
					(permissions.includes('library.edit') && isOwner) ||
					permissions.includes('library.edit_others')
				)
					return true;
				return hasApprovedSharing(
					'library',
					itemId,
					user._id.toString(),
					'edit',
					req,
				);
			case 'delete':
				if (
					(permissions.includes('library.delete') && isOwner) ||
					permissions.includes('library.delete_others')
				)
					return true;
				// Akses edit yang dibagikan hanya untuk mengubah, bukan menghapus
				return false;
			default:
				return false;
		}
	} catch (error) {
		console.error('Error checking library permission:', error);
		return false;
	}
}

async function canViewLibraryItem(
	user: UserWithRole | undefined,
	libraryItem: any,
	req?: Request,
): Promise<boolean> {
	if (libraryItem.published !== false) return true;
	if (!user) return false;
	const storage = req ? resolveStorage(req) : mainStorage;
	const permissions = await storage.getUserPermissions(String(user._id));
	const isOwner =
		user._id.toString() === (libraryItem.authorId || '').toString();
	if (
		((permissions.includes('library.view') || permissions.includes('library.edit')) && isOwner) ||
		permissions.includes('library.view_others') ||
		permissions.includes('library.edit_others')
	)
		return true;
	const itemId = String(libraryItem._id || libraryItem.id);
	return hasApprovedSharing(
		'library',
		itemId,
		user._id.toString(),
		'view',
		req,
	);
}

async function getEffectiveAuthors(
	req: Request,
	entityType: string,
	entityId: string,
	originalAuthorName: string,
): Promise<string[]> {
	const authors = [originalAuthorName];
	try {
		const m = resolveModels(req);
		const shares = await m.PostSharing.find({
			entityType,
			entityId,
			status: 'approved',
			permission: 'edit',
		}).lean();
		if (shares.length > 0) {
			const targetIds = (shares as { targetId: unknown }[]).map(
				(s) => s.targetId,
			);
			const users = await m.User.find(
				{ _id: { $in: targetIds } },
				'name divisionLabel',
			).lean();
			for (const u of users) {
				const disp = getPublisherDisplayName(u as any);
				if (disp && disp !== 'Unknown' && !authors.includes(disp)) {
					authors.push(disp);
				}
			}
		}
	} catch {}
	return authors;
}

async function enrichBeritaWithAuthors(
	items: any[],
	req: Request,
): Promise<any[]> {
	for (const item of items) {
		const id = String(item._id || item.id);
		let authors: string[];
		if (item.authorId) {
			authors = await getEffectiveAuthorsByAuthorId(
				req,
				'berita',
				id,
				String(item.authorId),
			);
			if (authors.length === 0) {
				authors = await getEffectiveAuthors(
					req,
					'berita',
					id,
					item.author || 'Unknown',
				);
			}
		} else {
			authors = await getEffectiveAuthors(
				req,
				'berita',
				id,
				item.author || 'Unknown',
			);
		}
		item.authorsDisplay = authors.join(' + ');
		item.authors = authors;
	}
	return items;
}

async function getEffectiveAuthorsByAuthorId(
	req: Request,
	entityType: string,
	entityId: string,
	originalAuthorId?: string,
): Promise<string[]> {
	const authors: string[] = [];

	try {
		const m = resolveModels(req);
		if (originalAuthorId) {
			const originalAuthor = (await m.User.findById(
				originalAuthorId,
				'name divisionLabel',
			).lean()) as any;
			const disp = originalAuthor
				? getPublisherDisplayName(originalAuthor)
				: '';
			if (disp && disp !== 'Unknown' && !authors.includes(disp)) {
				authors.push(disp);
			}
		}

		const shares = await m.PostSharing.find({
			entityType,
			entityId,
			status: 'approved',
			permission: 'edit',
		}).lean();

		if (shares.length > 0) {
			const targetIds = (shares as { targetId: unknown }[]).map(
				(s) => s.targetId,
			);
			const users = (await m.User.find(
				{ _id: { $in: targetIds } },
				'name divisionLabel',
			).lean()) as any[];
			for (const u of users) {
				const disp = getPublisherDisplayName(u);
				if (disp && disp !== 'Unknown' && !authors.includes(disp))
					authors.push(disp);
			}
		}
	} catch {}

	return authors;
}

async function enrichEventsWithAuthors(
	items: any[],
	req: Request,
): Promise<any[]> {
	for (const item of items) {
		const id = String(item._id || item.id);
		const originalAuthorId = item.createdBy
			? String(item.createdBy)
			: undefined;
		const authors = await getEffectiveAuthorsByAuthorId(
			req,
			'events',
			id,
			originalAuthorId,
		);
		item.authorsDisplay = authors.join(' + ');
		item.authors = authors;
	}
	return items;
}

async function enrichLibraryWithAuthors(
	items: any[],
	req: Request,
): Promise<any[]> {
	for (const item of items) {
		const id = String(item._id || item.id);
		const originalAuthorId = item.authorId ? String(item.authorId) : undefined;
		const authors = await getEffectiveAuthorsByAuthorId(
			req,
			'library',
			id,
			originalAuthorId,
		);
		item.authorsDisplay = authors.join(' + ');
		item.authors = authors;
	}
	return items;
}

async function enrichLibraryRelations(item: any, req: Request): Promise<void> {
	try {
		const m = resolveModels(req);
		// Union both sides so legacy/partially-synced links remain visible.
		const [reverseEvents, reverseBerita] = await Promise.all([
			m.Event.find({ relatedGalleryIds: item._id }).select('_id').lean(),
			m.Berita.find({ relatedGalleryIds: item._id }).select('_id').lean(),
		]);
		const storedEids = (item.relatedEventIds || []).map(String);
		const storedBids = (item.relatedBeritaIds || []).map(String);
		const eids = Array.from(
			new Set([
				...storedEids,
				...(reverseEvents || []).map((e: any) => String(e._id)),
			]),
		);
		const bids = Array.from(
			new Set([
				...storedBids,
				...(reverseBerita || []).map((b: any) => String(b._id)),
			]),
		);
		const needsRepair =
			eids.length !== storedEids.length || bids.length !== storedBids.length;
		item.relatedEventIds = eids;
		item.relatedBeritaIds = bids;
		if (needsRepair) {
			await m.Library.updateOne(
				{ _id: item._id },
				{ $set: { relatedEventIds: eids, relatedBeritaIds: bids } },
			).catch(() => {});
		}
		if (eids?.length) {
			const evs = await m.Event.find({ _id: { $in: eids }, published: true })
				.select('title yearId')
				.populate('yearId', 'year')
				.lean();
			item.relatedEventsPreview = (evs || []).map((e: any) => ({
				_id: String(e._id),
				title: e.title,
				year:
					e.yearId && typeof e.yearId === 'object'
						? (e.yearId as { year?: number }).year
						: undefined,
			}));
		} else {
			item.relatedEventsPreview = [];
		}
		if (bids?.length) {
			const bs = await m.Berita.find({ _id: { $in: bids }, published: true })
				.select('title slug')
				.lean();
			item.relatedBeritaPreview = (bs || []).map((b: any) => ({
				_id: String(b._id),
				title: b.title,
				slug: b.slug,
			}));
		} else {
			item.relatedBeritaPreview = [];
		}
	} catch (e) {
		console.warn('enrichLibraryRelations:', e);
	}
}

async function enrichEventGalleryRelations(event: any, req: Request): Promise<void> {
	if (!event) return;
	try {
		const m = resolveModels(req);
		const reverseLibraries = await m.Library.find({
			relatedEventIds: event._id,
			published: true,
		})
			.select('_id title slug')
			.lean();
		const storedIds = (event.relatedGalleryIds || []).map(String);
		const galleryIds = Array.from(
			new Set([
				...storedIds,
				...(reverseLibraries || []).map((lib: any) => String(lib._id)),
			]),
		);
		const galleries = galleryIds.length
			? await m.Library.find({
					_id: { $in: galleryIds },
					published: true,
				})
					.select('_id title slug')
					.lean()
			: [];
		event.relatedGalleryIds = galleryIds;
		event.relatedGalleryPreview = (galleries || []).map((lib: any) => ({
			_id: String(lib._id),
			title: lib.title,
			slug: lib.slug,
		}));
		if (galleryIds.length !== storedIds.length) {
			await m.Event.updateOne(
				{ _id: event._id },
				{ $set: { relatedGalleryIds: galleryIds } },
			).catch(() => {});
		}
	} catch (e) {
		console.warn('enrichEventGalleryRelations:', e);
		event.relatedGalleryPreview = [];
	}
}

/** Preview galeri + event (batch) untuk daftar berita publik / home */
async function enrichBeritaListRelations(
	items: any[],
	req: Request,
): Promise<void> {
	if (!items?.length) return;
	try {
		const m = resolveModels(req);
		const safeItems = items.filter(Boolean);
		const allGalleryIds = new Set<string>();
		for (const it of safeItems) {
			const gids = it?.relatedGalleryIds;
			if (Array.isArray(gids)) {
				for (const g of gids) {
					if (g) allGalleryIds.add(String(g));
				}
			}
		}
		const galleryMap = new Map<string, { _id: string; title: string }>();
		if (allGalleryIds.size > 0) {
			const libs = await m.Library.find({
				_id: { $in: Array.from(allGalleryIds) },
				published: true,
			})
				.select('title')
				.lean();
			for (const lib of libs || []) {
				galleryMap.set(String(lib._id), {
					_id: String(lib._id),
					title: String(lib.title || ''),
				});
			}
		}

		const beritaIdSet = new Set(
			safeItems.map((it) => String(it._id || it.id)).filter(Boolean),
		);
		const beritaIds = Array.from(beritaIdSet);
		const eventsByBerita = new Map<
			string,
			{ _id: string; title: string; year?: number }[]
		>();
		if (beritaIds.length > 0) {
			const events = await m.Event.find({
				relatedBerita: { $in: beritaIds },
				published: true,
			})
				.select('title yearId relatedBerita')
				.populate('yearId', 'year')
				.lean();
			for (const ev of events || []) {
				const rb = (ev as any).relatedBerita || [];
				const bidList = Array.isArray(rb)
					? rb.filter((x: any) => x != null).map((x: any) => String(x._id ?? x))
					: [];
				const year =
					(ev as any).yearId && typeof (ev as any).yearId === 'object'
						? ((ev as any).yearId as { year?: number }).year
						: undefined;
				const preview = {
					_id: String((ev as any)._id),
					title: String((ev as any).title || ''),
					year,
				};
				for (const bid of bidList) {
					if (!beritaIdSet.has(bid)) continue;
					if (!eventsByBerita.has(bid)) eventsByBerita.set(bid, []);
					eventsByBerita.get(bid)!.push(preview);
				}
			}
		}

		for (const it of safeItems) {
			const id = String(it._id || it.id);
			const gids = (it.relatedGalleryIds || []) as unknown[];
			it.relatedGalleryPreview = gids
				.map((g) => galleryMap.get(String(g)))
				.filter(Boolean) as { _id: string; title: string }[];
			it.linkedEventsPreview = eventsByBerita.get(id) || [];
		}
	} catch (e) {
		console.warn('enrichBeritaListRelations:', e);
		for (const it of items) {
			if (!it) continue;
			it.relatedGalleryPreview = [];
			it.linkedEventsPreview = [];
		}
	}
}

async function cleanupSingleEventFiles(
	event: any,
	tCtx: { isTenant: boolean; tenantSlug?: string },
): Promise<void> {
	const { deleteFile: delFile, extractImageUrlsFromContent } =
		await import('./upload');
	if (event.thumbnail && event.thumbnailSource === 'local') {
		await delFile(event.thumbnail).catch(() => {});
	}
	for (const att of event.attachments || []) {
		if (att?.source === 'local' && att?.url) {
			await delFile(att.url).catch(() => {});
		}
	}
	if (event.description) {
		const urls = extractImageUrlsFromContent(event.description);
		for (const url of urls) {
			if (url.startsWith('/uploads/')) {
				await delFile(url).catch(() => {});
			}
		}
	}
}

async function enrichEventTreeWithAuthors(
	item: any,
	req: Request,
): Promise<void> {
	await enrichEventTreesWithAuthors([item], resolveModels(req));
}

const DIVISION_LABEL_MAX = 200;

export async function registerRoutes(app: Express): Promise<Server> {
	// Use cookie parser for handling JWT tokens
	app.use(cookieParser());
	app.use(refreshPicksOnWrite);

	// Yang dihapus atau dicopot dari isi berikut masuk Sampah (server/services/recycle-bin.ts)
	const recycled: [string, RecycleKind][] = [
		['/api/berita/:id', 'berita'],
		['/api/library/:id', 'galeri'],
		['/api/events/:id', 'event'],
		['/api/event-years/:id', 'tahun'],
		['/api/organization/members/:id', 'pengurus'],
		['/api/organization/periods/:period', 'periode'],
		['/api/karya/admin/projects/:id', 'karya'],
	];
	for (const [route, kind] of recycled) {
		app.put(route, authenticate, trackRecycle(kind));
		app.patch(route, authenticate, trackRecycle(kind));
		app.delete(route, authenticate, trackRecycle(kind));
	}

	// ==================== Visitor Tracking Middleware ====================
	// Track every public page visit. Fire-and-forget insert. Soft rate-limit per IP
	// (in-memory — never sends 429 / never blocks the page response).
	const visitorHitCounts = new Map<string, { count: number; resetAt: number }>();
	const allowVisitorHit = (ipHash: string): boolean => {
		const now = Date.now();
		let entry = visitorHitCounts.get(ipHash);
		if (!entry || now >= entry.resetAt) {
			entry = { count: 0, resetAt: now + 60_000 };
			visitorHitCounts.set(ipHash, entry);
		}
		entry.count += 1;
		return entry.count <= 100;
	};

	app.use((req, _res, next) => {
		try {
			if (req.method !== 'GET') return next();
			const reqPath = req.path;
			if (PUBLIC_SKIP_PREFIXES.some((p) => reqPath.startsWith(p))) return next();
			if (reqPath.includes('.')) return next();

			const ua = req.get('User-Agent') || '';
			if (BOT_UA_REGEX.test(ua)) return next();

			const ip = getRealClientIp(req);
			const ipHash = maskIp(ip);
			if (!allowVisitorHit(ipHash)) return next();

			const geo = lookupGeo(ip);
			const device = detectDevice(ua);

			PageVisit.create({
				path: reqPath.substring(0, 500),
				ipHash,
				userAgent: ua.substring(0, 300),
				referrer: (req.get('Referer') || '').substring(0, 500),
				timestamp: new Date(),
				isBot: false,
				country: geo.country,
				countryCode: geo.countryCode,
				device,
			}).catch(() => {
				// swallow — tracking must never break request
			});
		} catch {
			// swallow
		}
		next();
	});

	// Initialize default data
	try {
		await mainStorage.initializeDefaultPermissions();
		await mainStorage.initializeDefaultRoles();
		await mainStorage.initializeDefaultDivisions();
	} catch (error) {
		console.error('Failed to initialize default data:', error);
	}

	// Google Drive API routes
	app.post('/api/gdrive/check-access', gdriveProxyRateLimiter, async (req, res) => {
		try {
			const { url } = req.body;

			if (!url) {
				return res.status(400).json({ message: 'URL is required' });
			}

			const {
				extractFileId,
				checkAccessibility,
				isValidGoogleDriveUrl,
				isFolderUrl,
			} = await import('./googleDrive');

			if (!isValidGoogleDriveUrl(url)) {
				return res.status(400).json({
					accessible: false,
					message: 'Invalid Google Drive URL format',
				});
			}

			const fileId = extractFileId(url);
			if (!fileId) {
				return res.status(400).json({
					accessible: false,
					message: 'Could not extract file ID from URL',
				});
			}

			const accessible = await checkAccessibility(fileId);

			// Use the new folder detection function
			const isFolder = isFolderUrl(url);

			res.json({
				accessible,
				isFolder,
				fileId,
				authConfigured: true, // We have auth configured
			});
		} catch (error) {
			console.error('Check Google Drive access error:', error);
			res
				.status(500)
				.json({ accessible: false, message: 'Internal server error' });
		}
	});

	// Streams the actual video bytes for a Google Drive file through our own
	// server (authenticated via the service account) into a native <video> tag,
	// instead of trusting Google's `/preview` iframe player — which serves a
	// broken player template to real mobile browsers (confirmed: desktop windows
	// shrunk to phone size render fine, only real mobile UAs break). Falls back
	// to the iframe automatically on the client if this returns a non-2xx status
	// (e.g. file isn't actually shared "anyone with the link").
	app.get(
		'/api/gdrive/stream/:fileId',
		gdriveProxyRateLimiter,
		async (req, res) => {
			const { fileId } = req.params;
			if (!/^[a-zA-Z0-9_-]+$/.test(fileId)) {
				return res.status(400).end();
			}

			try {
				// Service account memakai kuota pemilik: hanya izinkan fileId yang
				// benar-benar direferensikan konten publik (tenant-aware).
				const driveModels: any = resolveModels(req);
				const referenced = await isDriveFileIdReferencedByPublicContent(
					{
						Berita: driveModels?.Berita,
						Event: driveModels?.Event,
						Library: driveModels?.Library,
					},
					fileId,
				);
				if (!referenced) {
					console.warn(
						`[gdrive-stream] fileId tidak direferensikan konten publik: ${fileId}`,
					);
					return res.status(404).end();
				}

				const { getDriveAccessToken } = await import('./googleDrive');
				const token = await getDriveAccessToken();

				const range = req.headers.range;
				const driveResponse = await fetch(
					`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`,
					{
						headers: {
							Authorization: `Bearer ${token}`,
							...(range ? { Range: range } : {}),
						},
					},
				);

				if (!driveResponse.ok || !driveResponse.body) {
					// File not accessible (private/deleted/quota) — client falls back to iframe.
					return res.status(404).end();
				}

				res.status(driveResponse.status);
				const contentType = driveResponse.headers.get('content-type');
				const contentLength = driveResponse.headers.get('content-length');
				const contentRange = driveResponse.headers.get('content-range');
				if (contentType) res.setHeader('Content-Type', contentType);
				if (contentLength) res.setHeader('Content-Length', contentLength);
				if (contentRange) res.setHeader('Content-Range', contentRange);
				res.setHeader('Accept-Ranges', 'bytes');
				res.setHeader('Cache-Control', 'private, max-age=3600');

				Readable.fromWeb(driveResponse.body as any).pipe(res);
			} catch (error) {
				console.error('Drive video stream proxy error:', error);
				if (!res.headersSent) {
					res.status(502).end();
				} else {
					res.end();
				}
			}
		},
	);

	app.post(
		'/api/gdrive/media-url',
		gdriveProxyRateLimiter,
		authenticateOptional,
		async (req, res) => {
		try {
			const { fileId, url, mediaType: userSpecifiedType } = req.body;

			if (!fileId && !url) {
				return res.status(400).json({ message: 'File ID or URL is required' });
			}

			const {
				getMediaUrl,
				getFileMetadata,
				getMediaFromFolder,
				extractFileId,
				isSupportedMediaType,
				getFileTypeFromExtension,
				isFolderUrl,
			} = await import('./googleDrive');

			let actualFileId = fileId;
			if (!actualFileId && url) {
				actualFileId = extractFileId(url);
			}

			if (!actualFileId) {
				return res.status(400).json({ message: 'Could not extract file ID' });
			}

			// Service account Drive dipakai untuk melayani konten publik, jadi
			// fileId yang boleh diproses hanya yang direferensikan konten publik
			// (tenant-aware), ATAU pemanggilnya staf yang sudah login.
			if (!(req as any).user) {
				const mediaModels: any = resolveModels(req);
				const allowed = await isDriveFileIdReferencedByPublicContent(
					{
						Berita: mediaModels?.Berita,
						Event: mediaModels?.Event,
						Library: mediaModels?.Library,
					},
					String(actualFileId),
				);
				if (!allowed) {
					console.warn(
						`[gdrive-media-url] fileId tidak direferensikan konten publik: ${actualFileId}`,
					);
					return res
						.status(404)
						.json({ message: 'File tidak ditemukan pada konten publik' });
				}
			}

			// Use the new folder detection function
			const isFolder = url && isFolderUrl(url);

			if (isFolder) {
				console.log('Processing folder:', actualFileId);

				type DriveMediaRow = {
					id: string;
					name: string;
					mimeType: string;
				};

				const mapFolderFileToResponse = (
					file: DriveMediaRow,
					index: number,
				) => {
					let mediaType: 'image' | 'video';
					if (userSpecifiedType === 'video') {
						mediaType = 'video';
					} else if (userSpecifiedType === 'image') {
						mediaType = 'image';
					} else {
						mediaType = file.mimeType.startsWith('video/') ? 'video' : 'image';
					}

					const mimeType =
						mediaType === 'video'
							? file.mimeType.startsWith('video/')
								? file.mimeType
								: 'video/mp4'
							: file.mimeType.startsWith('image/')
								? file.mimeType
								: 'image/jpeg';

					const mediaUrl =
						mediaType === 'video'
							? `https://drive.google.com/file/d/${file.id}/preview`
							: `https://lh3.googleusercontent.com/d/${file.id}=s2000`;

					return {
						id: file.id,
						name:
							file.name?.trim() ||
							`${mediaType === 'video' ? 'Video' : 'Image'} ${index + 1}`,
						url: mediaUrl,
						type: mediaType,
						mimeType,
					};
				};

				try {
					let mediaRows: DriveMediaRow[] = [];

					try {
						const fromApi = await getMediaFromFolder(actualFileId);
						mediaRows = fromApi.map((f) => ({
							id: f.id,
							name: f.name,
							mimeType: f.mimeType,
						}));
					} catch (folderListErr) {
						console.warn(
							'getMediaFromFolder failed, trying fallback:',
							folderListErr,
						);
					}

					if (mediaRows.length === 0) {
						const { getSimpleFolderContents } = await import('./googleDrive');
						const simple = await getSimpleFolderContents(actualFileId);
						for (const item of simple) {
							const meta = await getFileMetadata(item.id);
							if (!meta) continue;
							if (
								!isSupportedMediaType(meta.mimeType) &&
								getFileTypeFromExtension(meta.name) === 'unknown'
							) {
								continue;
							}
							mediaRows.push({
								id: meta.id,
								name: meta.name,
								mimeType: meta.mimeType,
							});
						}
					}

					if (mediaRows.length > 0) {
						const mediaWithUrls = mediaRows.map((file, index) =>
							mapFolderFileToResponse(file, index),
						);

						return res.json({
							type: 'folder',
							files: mediaWithUrls,
							count: mediaWithUrls.length,
							message: `Found ${mediaWithUrls.length} media files in folder`,
							metadata: {
								folderId: actualFileId,
								folderUrl: `https://drive.google.com/drive/folders/${actualFileId}`,
							},
						});
					}

					return res.json({
						type: 'folder',
						accessible: true,
						files: [],
						count: 0,
						message:
							'Folder is accessible but no media files were found. For best results, please copy individual file links.',
						instruction:
							'Open the folder → Right-click each file → Get link → Paste those links individually',
						folderUrl: `https://drive.google.com/drive/folders/${actualFileId}`,
						isFolder: true,
					});
				} catch (error) {
					console.log('Folder extraction failed:', error);
					return res.status(400).json({
						message:
							'Cannot extract folder contents. Please use individual file links instead.',
						type: 'folder',
						isFolder: true,
						suggestion:
							'Copy individual file share links instead of folder link',
						instruction:
							'Open the folder → Right-click each file → Get link → Paste those links individually',
						error: error instanceof Error ? error.message : 'Unknown error',
					});
				}
			} else {
				// Handle single file — use Drive API metadata for accurate MIME detection
				let mediaType: string = userSpecifiedType || 'image';
				let mimeType = 'image/jpeg';
				let fileName = `File ${actualFileId}`;

				try {
					const meta = await getFileMetadata(actualFileId);
					if (meta && meta.mimeType) {
						fileName = meta.name || fileName;
						mimeType = meta.mimeType;
						if (!userSpecifiedType) {
							mediaType = meta.mimeType.startsWith('video/')
								? 'video'
								: 'image';
						}
					}
				} catch {
					// Fallback: heuristic from URL
					if (!userSpecifiedType && url) {
						const lower = (url as string).toLowerCase();
						// Jangan pakai /view atau /preview — dipakai Drive untuk foto & video
						if (
							lower.includes('video') ||
							lower.includes('mp4') ||
							lower.includes('mov')
						) {
							mediaType = 'video';
							mimeType = 'video/mp4';
						}
					}
				}

				const mediaUrl =
					mediaType === 'video'
						? `https://drive.google.com/file/d/${actualFileId}/preview`
						: `https://lh3.googleusercontent.com/d/${actualFileId}=s2000`;

				const metadata = {
					id: actualFileId,
					name: fileName,
					mimeType,
					webViewLink: `https://drive.google.com/file/d/${actualFileId}/view`,
					webContentLink: mediaUrl,
				};

				res.json({
					type: mediaType,
					url: mediaUrl,
					metadata,
					files: [
						{
							id: actualFileId,
							name: fileName,
							url: mediaUrl,
							type: mediaType,
							mimeType,
						},
					],
				});
			}
		} catch (error) {
			console.error('Get Google Drive media URL error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	// Authentication routes (tenant-aware: works for both main and community logins)
	// Helper: finalize login after user+context is resolved
	async function finalizeLogin(
		req: any,
		res: any,
		user: any,
		storage: any,
		SessionModel: any,
		tenantDbName: string | undefined,
	) {
		// Akun yang masih memakai password bawaan/umum (mis. "admin123") tidak boleh masuk: password harus
		// diatur ulang oleh owner/admin (atau lewat Lupa Password) sebelum akun bisa dipakai.
		const suppliedPassword = typeof req.body?.password === 'string' ? req.body.password : '';
		if (suppliedPassword && isCommonWeakPassword(suppliedPassword)) {
			void logLoginAttempt({
				ip: getRealClientIp(req),
				email: String(user.username || user.email || ''),
				success: false,
				reason: 'invalid_password',
			});
			return res.status(403).json({
				message:
					'Password akun ini masih bawaan/umum sehingga tidak diizinkan untuk masuk. Minta owner/admin mengatur ulang password akun ini, atau gunakan Lupa Password.',
				error: { code: 'PASSWORD_RESET_REQUIRED' },
			});
		}
		await storage.updateUser(user._id, { lastLogin: new Date() });
		if (user.username) resetAccountLoginFailures(String(user.username));
		if (user.email) resetAccountLoginFailures(String(user.email));
		const sessionId = await createSessionRecord(
			req,
			String(user._id),
			SessionModel,
		);
		const token = generateToken(
			{ ...(user as any), sessionId } as any,
			tenantDbName,
		);
		const { buildAuthCookieOptions } = await import('./auth');
		res.cookie('authToken', token, buildAuthCookieOptions());

		const { password: _, ...userWithoutPassword } = user;
		let loginTenantSlug: string | undefined;
		if (tenantDbName) {
			try {
				const { Community } = await import('../db/models');
				const community: any = await Community.findOne({
					dbName: tenantDbName,
				}).lean();
				loginTenantSlug = community?.slug;
			} catch {}
		}
		res.json({
			...userWithoutPassword,
			authScope: tenantDbName ? 'tenant' : 'main',
			tenantSlug: loginTenantSlug,
		});

		void logLoginAttempt({
			ip: getRealClientIp(req),
			email: String(user.email || user.username || ''),
			success: true,
			reason: 'success',
			userId: user._id,
		});

		try {
			const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
			await SessionModel.deleteMany({
				userId: user._id,
				revokedAt: { $lte: sevenDaysAgo },
			});
			const activeSessions = await SessionModel.find({ userId: user._id })
				.sort({ createdAt: -1 })
				.lean();
			if (activeSessions.length > 10) {
				const ids = activeSessions.slice(10).map((s: any) => s._id);
				await SessionModel.updateMany(
					{ _id: { $in: ids }, revokedAt: null },
					{ $set: { revokedAt: new Date() } },
				);
			}
		} catch (e) {
			console.warn('Session retention maintenance (login) failed:', e);
		}
	}

	app.post(
		'/api/auth/login',
		loginLimiter,
		validateInput(loginSchema),
		async (req, res) => {
			try {
				const { username, password, loginTarget } = req.body;
				const clientIp = getRealClientIp(req);
				const failLogin = (
					reason: 'invalid_password' | 'not_found' | 'locked' | 'brute_force',
				) => {
					void logLoginAttempt({
						ip: clientIp,
						email: String(username || ''),
						success: false,
						reason,
					});
					if (reason === 'invalid_password' || reason === 'not_found') {
						recordAccountLoginFailure(String(username || ''));
					}
				};

				// Throttle per akun: tahan brute force terdistribusi (banyak IP) ke satu username
				const lockedFor = accountLockRemaining(String(username || ''));
				if (lockedFor > 0) {
					void logLoginAttempt({
						ip: clientIp,
						email: String(username || ''),
						success: false,
						reason: 'locked',
					});
					return res.status(429).json({
						message: 'Terlalu banyak percobaan login untuk akun ini. Coba lagi nanti.',
						retryAfter: lockedFor,
						error: { code: 'ACCOUNT_LOGIN_THROTTLED' },
					});
				}

				if (!username || !password) {
					return res
						.status(400)
						.json({ message: 'Username and password are required' });
				}

				// If request is from a tenant subdomain, use that context directly
				if (req.isTenantRequest && req.tenantModels) {
					const { createTenantStorage } = await import('./tenant-storage');
					const storage = createTenantStorage(req.tenantModels);
					const SessionModel = req.tenantModels.Session;
					const tenantDbName = req.tenantDbName;

					const user: any = await storage.getUserByUsernameOrEmail(username);
					if (!user) {
						failLogin('not_found');
						return res
							.status(401)
							.json({ message: 'Invalid username or password' });
					}
					const isValid = await verifyPassword(
						password,
						(user as any).password,
					);
					if (!isValid) {
						failLogin('invalid_password');
						return res
							.status(401)
							.json({ message: 'Invalid username or password' });
					}
					return await finalizeLogin(
						req,
						res,
						user,
						storage,
						SessionModel,
						tenantDbName,
					);
				}

				// --- Auto-detect login from main website ---
				if (loginTarget && loginTarget !== 'main') {
					const { Community } = await import('../db/models');
					const community: any = await Community.findOne({
						slug: loginTarget,
						status: 'active',
					}).lean();
					if (!community) {
						failLogin('not_found');
						return res
							.status(401)
							.json({ message: 'Komunitas tidak ditemukan atau tidak aktif' });
					}
					const { getTenantModels } = await import('../db/tenant');
					const models = getTenantModels(community.dbName);
					const { createTenantStorage } = await import('./tenant-storage');
					const storage = createTenantStorage(models);
					const user: any = await storage.getUserByUsernameOrEmail(username);
					if (!user) {
						failLogin('not_found');
						return res
							.status(401)
							.json({ message: 'Invalid username or password' });
					}
					const isValid = await verifyPassword(
						password,
						(user as any).password,
					);
					if (!isValid) {
						failLogin('invalid_password');
						return res
							.status(401)
							.json({ message: 'Invalid username or password' });
					}
					return await finalizeLogin(
						req,
						res,
						user,
						storage,
						models.Session,
						community.dbName,
					);
				}

				// Auto-detect: check main DB first
				const { Session, Community } = await import('../db/models');
				const mainUser = await mainStorage.getUserByUsernameOrEmail(username);
				const mainValid = mainUser
					? await verifyPassword(password, mainUser.password)
					: false;

				// Check all active tenant DBs
				interface MatchResult {
					user: any;
					dbName: string;
					slug: string;
					name: string;
				}
				const tenantMatches: MatchResult[] = [];
				const activeCommunities: any[] = await Community.find({
					status: 'active',
				}).lean();

				if (activeCommunities.length > 0) {
					const { getTenantModels } = await import('../db/tenant');
					const { createTenantStorage } = await import('./tenant-storage');

					const checks = activeCommunities.map(async (c: any) => {
						try {
							const models = getTenantModels(c.dbName);
							const tStorage = createTenantStorage(models);
							const tUser: any =
								await tStorage.getUserByUsernameOrEmail(username);
							if (tUser) {
								const tValid = await verifyPassword(
									password,
									(tUser as any).password,
								);
								if (tValid) {
									tenantMatches.push({
										user: tUser,
										dbName: c.dbName,
										slug: c.slug,
										name: c.name,
									});
								}
							}
						} catch (e) {
							console.warn(
								`Login auto-detect: failed checking tenant ${c.slug}:`,
								e,
							);
						}
					});
					await Promise.all(checks);
				}

				const totalMatches = (mainValid ? 1 : 0) + tenantMatches.length;

				if (totalMatches === 0) {
					failLogin(mainUser ? 'invalid_password' : 'not_found');
					return res
						.status(401)
						.json({ message: 'Invalid username or password' });
				}

				if (totalMatches === 1) {
					if (mainValid && mainUser) {
						return await finalizeLogin(
							req,
							res,
							mainUser,
							mainStorage,
							Session,
							undefined,
						);
					}
					const match = tenantMatches[0];
					const { getTenantModels } = await import('../db/tenant');
					const { createTenantStorage } = await import('./tenant-storage');
					const models = getTenantModels(match.dbName);
					const storage = createTenantStorage(models);
					return await finalizeLogin(
						req,
						res,
						match.user,
						storage,
						models.Session,
						match.dbName,
					);
				}

				// Multiple matches => ambiguous, let user choose
				const targets: {
					scope: 'main' | 'tenant';
					slug?: string;
					name: string;
				}[] = [];
				if (mainValid) {
					targets.push({ scope: 'main', name: 'Himatif (Web Utama)' });
				}
				for (const m of tenantMatches) {
					targets.push({ scope: 'tenant', slug: m.slug, name: m.name });
				}

				return res.status(409).json({
					ambiguous: true,
					targets,
					message: 'Akun ditemukan di beberapa konteks. Pilih tujuan login.',
				});
			} catch (error) {
				console.error('Login error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	/**
	 * Masuk dengan Google (Firebase Auth). Client mengirim Firebase ID token; server memverifikasi
	 * token (tanda tangan Google, project, email terverifikasi, provider google.com, auth_time baru)
	 * lalu mencocokkan EMAIL ke user yang sudah ada. Tidak pernah membuat akun baru.
	 * Konteks main/tenant sama dengan login password (tenant path, loginTarget, auto-detect, 409 pilih tujuan).
	 */
	const googleLoginSchema = z.object({
		idToken: z.string().min(100).max(8192),
		loginTarget: z.string().max(100).optional(),
	});
	// Limiter sendiri (tidak berbagi kuota dengan login pengurus): identify hanya membaca, tanpa sesi
	const googleIdentifyLimiter = createIdentifyRateLimiter('google-identify', [
		{ windowMs: 60_000, maxPerIp: 30, maxPerDevice: 15, label: '1 menit' },
		{ windowMs: 24 * 60 * 60 * 1000, maxPerIp: 500, maxPerDevice: 200, label: '1 hari' },
	]);
	/**
	 * Pintu login tunggal: setelah Google terverifikasi, beri tahu klien email ini milik pengurus dan/atau
	 * pembeli (tanpa membuat sesi). Klien lalu memilih alur: pengurus, pembeli, pilih salah satu, atau onboarding.
	 */
	app.post('/api/auth/google/identify', googleIdentifyLimiter, async (req, res) => {
		const parsed = googleLoginSchema.safeParse(req.body || {});
		if (!parsed.success) {
			return res.status(400).json({ success: false, message: 'Permintaan login Google tidak valid', error: { code: 'VALIDATION_ERROR' } });
		}
		const { verifyGoogleIdToken, GoogleLoginError } = await import('./services/google-login');
		try {
			const g = await verifyGoogleIdToken(parsed.data.idToken);
			const { staffExistsForEmail, buyerExistsForEmail } = await import('./services/unified-login');
			const { studentExistsForEmail } = await import('./services/karya-auth');
			const { checkStudentEmail } = await import('./services/karya-auth');
			const [isStaff, isBuyer, isStudent] = await Promise.all([staffExistsForEmail(g.email), buyerExistsForEmail(g.email), studentExistsForEmail(g.email)]);
			// studentEligible: email mahasiswa TI yang belum punya akun Karya → tawarkan daftar Mahasiswa TI
			return res.json({ success: true, data: { email: g.email, name: g.name, isStaff, isBuyer, isStudent, studentEligible: checkStudentEmail(g.email).ok } });
		} catch (err) {
			if (err instanceof GoogleLoginError) {
				return res.status(err.code === 'GOOGLE_LOGIN_DISABLED' ? 503 : 401).json({ success: false, message: err.message, error: { code: err.code } });
			}
			console.error('Google identify error:', err);
			return res.status(500).json({ success: false, message: 'Gagal memverifikasi login Google' });
		}
	});

	app.post('/api/auth/login/google', loginLimiter, async (req, res) => {
		const clientIp = getRealClientIp(req);
		const parsed = googleLoginSchema.safeParse(req.body || {});
		if (!parsed.success) {
			return res.status(400).json({
				success: false,
				message: 'Permintaan login Google tidak valid',
				error: { code: 'VALIDATION_ERROR' },
			});
		}
		const { verifyGoogleIdToken, GoogleLoginError } = await import('./services/google-login');
		let email: string;
		try {
			({ email } = await verifyGoogleIdToken(parsed.data.idToken));
		} catch (err) {
			if (err instanceof GoogleLoginError) {
				const status = err.code === 'GOOGLE_LOGIN_DISABLED' ? 503 : 401;
				return res.status(status).json({ success: false, message: err.message, error: { code: err.code } });
			}
			console.error('Google login verify error:', err);
			return res.status(500).json({ success: false, message: 'Gagal memverifikasi login Google' });
		}

		// Kunci akun sama seperti login password
		const lockedFor = accountLockRemaining(email);
		if (lockedFor > 0) {
			void logLoginAttempt({ ip: clientIp, email, success: false, reason: 'locked' });
			return res.status(429).json({
				success: false,
				message: 'Terlalu banyak percobaan login untuk akun ini. Coba lagi nanti.',
				retryAfter: lockedFor,
				error: { code: 'ACCOUNT_LOGIN_THROTTLED' },
			});
		}

		return staffLoginByVerifiedEmail(req, res, email, parsed.data.loginTarget);
	});

	/**
	 * Masuk sebagai pengurus untuk email yang SUDAH terbukti milik pemanggil (token Google terverifikasi atau
	 * sesi pembeli dengan email terverifikasi). Auto-detect web utama + komunitas; 409 bila perlu memilih.
	 */
	async function staffLoginByVerifiedEmail(req: any, res: any, email: string, loginTarget: string | undefined) {
		const clientIp = getRealClientIp(req);
		const notRegistered = () => {
			void logLoginAttempt({ ip: clientIp, email, success: false, reason: 'not_found' });
			return res.status(403).json({
				success: false,
				message: 'Email Google ini belum terdaftar sebagai pengurus. Hubungi admin atau masuk dengan username & password.',
				error: { code: 'GOOGLE_EMAIL_NOT_REGISTERED' },
			});
		};

		try {
			// Halaman login komunitas → hanya akun di komunitas itu
			if (req.isTenantRequest && req.tenantModels) {
				const { createTenantStorage } = await import('./tenant-storage');
				const storage = createTenantStorage(req.tenantModels);
				const user: any = await storage.getUniqueUserByEmail(email);
				if (!user) return notRegistered();
				return await finalizeLogin(req, res, user, storage, req.tenantModels.Session, req.tenantDbName);
			}

			const { Session, Community } = await import('../db/models');
			const { getTenantModels } = await import('../db/tenant');
			const { createTenantStorage } = await import('./tenant-storage');

			if (loginTarget && loginTarget !== 'main') {
				const community: any = await Community.findOne({ slug: loginTarget, status: 'active' }).lean();
				if (!community) return notRegistered();
				const models = getTenantModels(community.dbName);
				const storage = createTenantStorage(models);
				const user: any = await storage.getUniqueUserByEmail(email);
				if (!user) return notRegistered();
				return await finalizeLogin(req, res, user, storage, models.Session, community.dbName);
			}

			const mainUser: any = await mainStorage.getUniqueUserByEmail(email);
			if (loginTarget === 'main') {
				if (!mainUser) return notRegistered();
				return await finalizeLogin(req, res, mainUser, mainStorage, Session, undefined);
			}

			// Auto-detect: web utama + semua komunitas aktif
			const tenantMatches: { user: any; dbName: string; slug: string; name: string }[] = [];
			const activeCommunities: any[] = await Community.find({ status: 'active' }).lean();
			await Promise.all(
				activeCommunities.map(async (c: any) => {
					try {
						const tUser: any = await createTenantStorage(getTenantModels(c.dbName)).getUniqueUserByEmail(email);
						if (tUser) tenantMatches.push({ user: tUser, dbName: c.dbName, slug: c.slug, name: c.name });
					} catch (e) {
						console.warn(`Google login auto-detect: failed checking tenant ${c.slug}:`, e);
					}
				}),
			);

			const total = (mainUser ? 1 : 0) + tenantMatches.length;
			if (total === 0) return notRegistered();
			if (total === 1) {
				if (mainUser) return await finalizeLogin(req, res, mainUser, mainStorage, Session, undefined);
				const m = tenantMatches[0];
				const models = getTenantModels(m.dbName);
				return await finalizeLogin(req, res, m.user, createTenantStorage(models), models.Session, m.dbName);
			}

			const targets: { scope: 'main' | 'tenant'; slug?: string; name: string }[] = [];
			if (mainUser) targets.push({ scope: 'main', name: 'Himatif (Web Utama)' });
			for (const m of tenantMatches) targets.push({ scope: 'tenant', slug: m.slug, name: m.name });
			return res.status(409).json({
				ambiguous: true,
				targets,
				message: 'Akun ditemukan di beberapa konteks. Pilih tujuan login.',
			});
		} catch (error) {
			console.error('Google login error:', error);
			return res.status(500).json({ success: false, message: 'Internal server error' });
		}
	}

	/** Pembeli (email terverifikasi) yang emailnya juga pengurus → masuk dashboard langsung, tanpa login ulang. */
	// Hanya pembeli bersesi yang bisa memakainya; limiter sendiri agar tidak menghabiskan kuota login pengurus
	const switchToStaffLimiter = createIdentifyRateLimiter('switch-to-staff', [
		{ windowMs: 60_000, maxPerIp: 20, maxPerDevice: 10, label: '1 menit' },
		{ windowMs: 24 * 60 * 60 * 1000, maxPerIp: 300, maxPerDevice: 100, label: '1 hari' },
	]);
	app.post('/api/auth/switch-to-staff', switchToStaffLimiter, async (req, res) => {
		const { getBuyer } = await import('./services/buyer-auth');
		const buyer = await getBuyer(req);
		if (!buyer || !buyer.emailVerified) {
			return res.status(401).json({ success: false, message: 'Silakan masuk ke akun pembeli dulu', error: { code: 'BUYER_AUTH_REQUIRED' } });
		}
		const { resolveLinkedStaff } = await import('./services/unified-login');
		const linked = await resolveLinkedStaff(buyer);
		if (!linked) {
			return res.status(403).json({ success: false, message: 'Dashboard itu tidak tersedia untuk akun ini.', error: { code: 'NOT_LINKED' } });
		}
		const lt = linked.scope;
		// Satu identitas aktif: switch ke pengurus MENUTUP sesi pembeli (hanya bila login pengurus berhasil, status 200)
		const { dropBuyerSession } = await import('./services/buyer-auth');
		const origJson = res.json.bind(res);
		res.json = ((body: any) => {
			if (res.statusCode === 200) dropBuyerSession(req, res);
			return origJson(body);
		}) as typeof res.json;
		return staffLoginByVerifiedEmail(req, res, buyer.email, lt);
	});

	// ── Integrasi akun (pengurus ↔ pembeli ↔ mahasiswa) ──
	const accountLinkLimiter = createIdentifyRateLimiter('account-link', [
		{ windowMs: 60_000, maxPerIp: 30, maxPerDevice: 20, label: '1 menit' },
		{ windowMs: 24 * 60 * 60 * 1000, maxPerIp: 400, maxPerDevice: 150, label: '1 hari' },
	]);
	const proofSchema = z.object({ email: z.string().max(200).optional(), password: z.string().max(200).optional(), idToken: z.string().max(8192).optional() });
	const linkSchema = proofSchema.extend({ as: z.enum(['staff', 'buyer', 'student']), type: z.enum(['buyer', 'student']) });
	const keySchema = z.string().regex(/^(staff:[a-z0-9-]{1,80}|buyer:|student:):[a-f0-9]{24}$/);

	const linkRoute = (handler: (req: any, res: any, svc: typeof import('./services/account-link')) => Promise<unknown>) => async (req: any, res: any) => {
		const svc = await import('./services/account-link');
		res.set('Cache-Control', 'no-store');
		try {
			await handler(req, res, svc);
		} catch (e: any) {
			if (e instanceof svc.LinkError) {
				return res.status(e.status).json({ success: false, message: e.message, ...(e.retryAfter ? { retryAfter: e.retryAfter } : {}), error: { code: e.code } });
			}
			console.error('[account-link]', e);
			return res.status(500).json({ success: false, message: 'Terjadi kesalahan. Coba lagi.', error: { code: 'INTERNAL' } });
		}
	};
	const needSession = (res: any) => res.status(401).json({ success: false, message: 'Silakan masuk dulu', error: { code: 'AUTH_REQUIRED' } });

	/** Akun yang sedang masuk, grup integrasinya, dan akun aktif yang belum terintegrasi. */
	app.get('/api/account/integration', accountLinkLimiter, linkRoute(async (req, res, svc) => {
		const sessions = await svc.sessionAccounts(req);
		if (!sessions.length) return needSession(res);
		const view = (a: any) => ({ key: a.key, type: a.type, scope: a.scope, email: a.email, name: a.name, current: sessions.some((s) => s.key === a.key) });
		const groups = new Map<string, any>();
		const grouped = new Set<string>();
		for (const s of sessions) {
			if (grouped.has(s.key)) continue;
			const g = await svc.groupOf(s.key);
			if (!g) continue;
			g.members.forEach((m) => grouped.add(m.link.key));
			groups.set(g.id, { members: g.members.map((m) => view(m.account)) });
		}
		res.json({ success: true, data: { sessions: sessions.map(view), groups: Array.from(groups.values()), unlinked: sessions.filter((s) => !grouped.has(s.key)).map(view) } });
	}));

	app.post('/api/account/link', accountLinkLimiter, linkRoute(async (req, res, svc) => {
		const parsed = linkSchema.safeParse(req.body || {});
		if (!parsed.success) return res.status(400).json({ success: false, message: 'Permintaan integrasi tidak valid', error: { code: 'VALIDATION_ERROR' } });
		const { as, type, ...proof } = parsed.data;
		const initiator = (await svc.sessionAccounts(req)).find((a) => a.type === as);
		if (!initiator) return needSession(res);
		const { account, password } = await svc.proveAccount(type, proof);
		await svc.linkAccounts(req, initiator, account, password);
		res.json({ success: true, message: 'Akun terintegrasi' });
	}));

	app.post('/api/account/unlink', accountLinkLimiter, linkRoute(async (req, res, svc) => {
		const key = keySchema.safeParse(req.body?.key);
		if (!key.success) return res.status(400).json({ success: false, message: 'Akun tidak valid', error: { code: 'VALIDATION_ERROR' } });
		const sessions = await svc.sessionAccounts(req);
		if (!sessions.length) return needSession(res);
		await svc.unlinkAccount(req, sessions, key.data);
		res.json({ success: true, message: 'Integrasi dicopot' });
	}));

	/** Pindah ke akun lain dalam grup. Naik ke pengurus butuh bukti pengurus (lihat proveStaffStepUp). */
	app.post('/api/account/switch', accountLinkLimiter, linkRoute(async (req, res, svc) => {
		const key = keySchema.safeParse(req.body?.key);
		const proof = proofSchema.safeParse({ password: req.body?.password, idToken: req.body?.idToken });
		if (!key.success || !proof.success) return res.status(400).json({ success: false, message: 'Permintaan tidak valid', error: { code: 'VALIDATION_ERROR' } });
		const sessions = await svc.sessionAccounts(req);
		if (!sessions.length) return needSession(res);
		const group = await svc.groupOf(key.data);
		const target = group?.members.find((m) => m.link.key === key.data)?.account;
		const sources = group ? sessions.filter((s) => group.members.some((m) => m.link.key === s.key)) : [];
		if (!target || !sources.length) return res.status(404).json({ success: false, message: 'Akun itu tidak terintegrasi dengan akun Anda.', error: { code: 'NOT_LINKED' } });
		const done = { success: true, data: { type: target.type, scope: target.scope } };
		if (sessions.some((s) => s.key === target.key)) return res.json(done);

		if (target.type === 'buyer') {
			const { startBuyerSession } = await import('./services/buyer-auth');
			// Pengurus dan pembeli = satu identitas aktif
			const staff = sources.find((s) => s.type === 'staff');
			if (staff) {
				svc.trustStaffDevice(req, res, staff);
				await (await import('./auth')).endStaffSession(req, res);
			}
			await startBuyerSession(req, res, target.raw);
			return res.json(done);
		}
		if (target.type === 'student') {
			const { startStudentSession } = await import('./services/karya-auth');
			await startStudentSession(req, res, target.raw);
			const staff = sources.find((s) => s.type === 'staff');
			if (staff) svc.trustStaffDevice(req, res, staff);
			return res.json(done);
		}
		await svc.proveStaffStepUp(req, target, sources, proof.data);
		svc.trustStaffDevice(req, res, target);
		const { Session, Community } = await import('../db/models');
		let dbName: string | undefined;
		let storage: any = mainStorage;
		let SessionModel: any = Session;
		if (target.scope !== 'main') {
			const community: any = await Community.findOne({ slug: target.scope, status: 'active' }).lean();
			if (!community) return res.status(404).json({ success: false, message: 'Komunitas tidak aktif', error: { code: 'NOT_LINKED' } });
			const { getTenantModels } = await import('../db/tenant');
			const { createTenantStorage } = await import('./tenant-storage');
			const models = getTenantModels(community.dbName);
			dbName = community.dbName;
			storage = createTenantStorage(models);
			SessionModel = models.Session;
		}
		const user: any = await storage.getUserById(target.id);
		if (!user) return res.status(404).json({ success: false, message: 'Akun pengurus tidak ditemukan', error: { code: 'NOT_LINKED' } });
		const { dropBuyerSession } = await import('./services/buyer-auth');
		const origJson = res.json.bind(res);
		res.json = ((body: any) => {
			if (res.statusCode === 200) {
				dropBuyerSession(req, res);
				return origJson({ ...done, user: body });
			}
			return origJson(body);
		}) as typeof res.json;
		req.body = {}; // password step-up sudah diperiksa; jangan diperlakukan sebagai login password
		return finalizeLogin(req, res, user, storage, SessionModel, dbName);
	}));

	app.get('/api/auth/firebase-config', (_req, res) => {
		// Konfigurasi publik Firebase Web SDK (bukan secret) — dipakai tombol "Masuk dengan Google"
		const cfg = {
			apiKey: process.env.VITE_FIREBASE_API_KEY || process.env.FIREBASE_API_KEY || '',
			authDomain: process.env.VITE_FIREBASE_AUTH_DOMAIN || process.env.FIREBASE_AUTH_DOMAIN || '',
			projectId: process.env.VITE_FIREBASE_PROJECT_ID || process.env.FIREBASE_PROJECT_ID || '',
			appId: process.env.VITE_FIREBASE_APP_ID || process.env.FIREBASE_APP_ID || '',
		};
		const enabled = !!(cfg.apiKey && cfg.authDomain && cfg.projectId);
		res.set('Cache-Control', 'public, max-age=300');
		res.json({ success: true, data: { enabled, config: enabled ? cfg : null } });
	});

	app.get('/api/auth/login-targets', async (_req, res) => {
		try {
			const { Community } = await import('../db/models');
			const active: any[] = await Community.find({ status: 'active' })
				.select('slug name logoUrl')
				.sort({ name: 1 })
				.lean();
			const targets = [
				{ scope: 'main' as const, slug: 'main', name: 'Himatif (Web Utama)' },
				...active.map((c: any) => ({
					scope: 'tenant' as const,
					slug: c.slug,
					name: c.name,
				})),
			];
			res.json({ targets });
		} catch (error) {
			console.error('Error fetching login targets:', error);
			res.json({
				targets: [{ scope: 'main', slug: 'main', name: 'Himatif (Web Utama)' }],
			});
		}
	});

	app.post('/api/auth/logout', async (req, res) => {
		const { logoutLinked } = await import('./services/account-link');
		await logoutLinked(req, res, 'staff');
		res.json({ message: 'Logged out successfully' });
	});

	// Revoke all sessions for current user (tenant-aware)
	app.post('/api/auth/revoke-all-sessions', authenticate, async (req, res) => {
		try {
			const userId = (req.user as UserWithRole)?._id;

			if (!userId) {
				return res.status(401).json({ message: 'Authentication required' });
			}

			// Resolve models based on tenant context
			let UserModel: any;
			let SessionModel: any;
			if (req.isTenantRequest && req.tenantModels) {
				UserModel = req.tenantModels.User;
				SessionModel = req.tenantModels.Session;
			} else {
				const mainDb = await import('../db/models');
				UserModel = mainDb.User;
				SessionModel = mainDb.Session;
			}

			try {
				await UserModel.updateOne(
					{ _id: userId },
					{ $inc: { tokenVersion: 1 } },
				);
			} catch (e) {
				await resolveStorage(req).updateUser(userId, {
					tokenVersion: ((req.user as any)?.tokenVersion || 0) + 1,
				});
			}

			try {
				await SessionModel.updateMany(
					{ userId },
					{ $set: { revokedAt: new Date() } },
				);
			} catch (e) {
				console.warn('Failed to revoke session records:', e);
			}

			// Clear current session cookie
			const { buildClearCookieOptions } = await import('./auth');
			res.clearCookie('authToken', buildClearCookieOptions());

			// Log activity
			try {
				const { logActivity } = await import('./models/activity');
				const activityData = {
					type: 'user' as 'user',
					action: 'update' as 'update',
					title: 'Revoke All Sessions',
					description: `User ${
						(req.user as UserWithRole)?.username
					} revoked all sessions`,
					userId: (req.user as any)?._id,
					userName: (req.user as any)?.name || (req.user as any)?.username,
					userRole: (req.user as any)?.role,
				};
				await logActivity(activityData);
			} catch (error) {
				console.warn('Failed to log revoke sessions activity:', error);
			}

			res.json({
				message: 'All sessions revoked successfully. You have been logged out.',
			});
		} catch (error) {
			console.error('Error revoking sessions:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	app.get('/api/auth/me', authenticate, async (req, res) => {
		const { password, ...userWithoutPassword } = req.user as UserWithRole;
		let authScope: 'main' | 'tenant' = 'main';
		let tenantSlug: string | undefined;

		if (
			req.isTenantRequest &&
			req.tenantDbName &&
			!(req as any)._authResolvedFromMainInTenant
		) {
			authScope = 'tenant';
			try {
				const { Community } = await import('../db/models');
				const community: any = await Community.findOne({
					dbName: req.tenantDbName,
				}).lean();
				tenantSlug = community?.slug;
			} catch {}
		} else if ((req as any)._authTokenTenant) {
			authScope = 'tenant';
			try {
				const { Community } = await import('../db/models');
				const community: any = await Community.findOne({
					dbName: (req as any)._authTokenTenant,
				}).lean();
				tenantSlug = community?.slug;
			} catch {}
		}

		res.json({ ...userWithoutPassword, authScope, tenantSlug });
	});

	// Sessions: list active sessions for current user (tenant-aware)
	app.get('/api/auth/sessions', authenticate, async (req, res) => {
		try {
			let SessionModel: any;
			if (req.isTenantRequest && req.tenantModels) {
				SessionModel = req.tenantModels.Session;
			} else {
				const mainDb = await import('../db/models');
				SessionModel = mainDb.Session;
			}
			const userId = (req.user as any)?._id;
			const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
			await SessionModel.deleteMany({
				userId,
				revokedAt: { $lte: sevenDaysAgo },
			});
			const all = await SessionModel.find({ userId }).sort({ createdAt: -1 });
			if (all.length > 10) {
				const toRevoke = all.slice(10);
				const ids = toRevoke.map((s: any) => s._id);
				await SessionModel.updateMany(
					{ _id: { $in: ids }, revokedAt: null },
					{ $set: { revokedAt: new Date() } },
				);
			}
			const sessions = await SessionModel.find({ userId })
				.sort({ createdAt: -1 })
				.limit(10)
				.lean();
			res.json(sessions);
		} catch (e) {
			console.error('Failed to list sessions:', e);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	// Sessions: revoke single session by sessionId (tenant-aware)
	app.post('/api/auth/sessions/revoke', authenticate, async (req, res) => {
		try {
			const { sessionId } = req.body || {};
			if (!sessionId)
				return res.status(400).json({ message: 'sessionId required' });
			let SessionModel: any;
			if (req.isTenantRequest && req.tenantModels) {
				SessionModel = req.tenantModels.Session;
			} else {
				const mainDb = await import('../db/models');
				SessionModel = mainDb.Session;
			}
			const sess = await SessionModel.findOne({
				sessionId,
				userId: (req.user as any)?._id,
			});
			if (!sess) return res.status(404).json({ message: 'Session not found' });
			await SessionModel.updateOne(
				{ _id: sess._id },
				{ $set: { revokedAt: new Date() } },
			);
			res.json({ message: 'Session revoked' });
		} catch (e) {
			console.error('Failed to revoke session:', e);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	app.post('/api/auth/change-password', authenticate, async (req, res) => {
		try {
			const { currentPassword, newPassword } = req.body;
			const userId = (req.user as UserWithRole)?._id;

			if (!userId) {
				return res.status(401).json({ message: 'Authentication required' });
			}

			const storage = resolveStorage(req);
			const user = await storage.getUserById(userId);
			if (!user) {
				return res.status(404).json({ message: 'User not found' });
			}

			const isPasswordValid = await verifyPassword(
				currentPassword,
				user.password,
			);
			if (!isPasswordValid) {
				return res
					.status(400)
					.json({ message: 'Current password is incorrect' });
			}

			await storage.updateUser(userId, { password: newPassword });
			void (async () => { const m = await import('./services/unified-login'); await m.syncLinkedBuyerPassword(user, await m.staffScopeFromReq(req), newPassword); })();

			res.json({ message: 'Password updated successfully' });
		} catch (error) {
			console.error('Password change error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	// ══════════════════════════════════════════════════════════════
	// OTP-BASED PASSWORD FLOWS
	// ══════════════════════════════════════════════════════════════

	function getRequestIp(req: any): string {
		return getRealClientIp(req);
	}

	// --- Forgot password (no auth required) ---
	// Anti-enumerasi: SEMUA hasil (email tidak ada, email dipakai >1 akun, email valid,
	// kena rate limit per-email) dibalas dengan status + pesan yang sama. Tanpa ini,
	// penyerang bisa memetakan email mana yang terdaftar hanya dari kode status.
	const FORGOT_PASSWORD_GENERIC_MESSAGE =
		'Jika email tersebut terdaftar, kode OTP telah dikirim. Periksa kotak masuk Anda.';

	app.post('/api/auth/forgot-password/request-otp', async (req, res) => {
		try {
			const { email } = req.body;
			if (!email || typeof email !== 'string') {
				return res.status(400).json({ message: 'Email diperlukan' });
			}

			const models = resolveModels(req);
			const matches = (await models.User.find({
				email: email.trim().toLowerCase(),
			})
				.limit(2)
				.lean()) as any[];

			// Tidak ada akun ATAU email dipakai >1 akun: jangan kirim OTP,
			// tapi jawab tetap 200 generik supaya keberadaan akun tidak bocor.
			if (!matches.length || matches.length > 1) {
				return res.json({ message: FORGOT_PASSWORD_GENERIC_MESSAGE });
			}
			const user = matches[0];

			// Rate limit per email/IP tetap berlaku; jangan bocorkan lewat status berbeda.
			try {
				await createOtpChallenge({
					purpose: 'forgot_password',
					email: user.email,
					userId: user._id.toString(),
					ttlMinutes: 10,
					requestIp: getRequestIp(req),
					username: user.username,
				});
			} catch (otpError: any) {
				if (!(otpError instanceof RateLimitError)) throw otpError;
				// Rate limit → tetap 200 generik; klien tidak boleh tahu bedanya.
				console.warn(
					`[forgot-password] OTP rate limited untuk ${user.email}: ${otpError.message}`,
				);
			}

			res.json({ message: FORGOT_PASSWORD_GENERIC_MESSAGE });
		} catch (error: any) {
			if (error instanceof RateLimitError) {
				return res.status(429).json({
					message: error.message,
					retryAfterSeconds: error.retryAfterSeconds,
				});
			}
			console.error('Forgot password OTP error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	app.post('/api/auth/forgot-password/verify-otp', async (req, res) => {
		try {
			const { challengeId, otpCode } = req.body;
			if (!challengeId || !otpCode) {
				return res
					.status(400)
					.json({ message: 'challengeId dan otpCode diperlukan' });
			}

			const result = await verifyAndIssueResetToken({
				challengeId,
				code: otpCode,
				purpose: 'forgot_password',
				resetTokenTtlMinutes: 10,
			});

			res.json({
				message: 'Kode OTP valid.',
				resetToken: result.resetToken,
				resetTokenExpiresInSeconds: result.resetTokenExpiresInSeconds,
			});
		} catch (error: any) {
			if (error instanceof OtpError) {
				return res.status(400).json({ message: error.message });
			}
			console.error('Forgot password verify-otp error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	app.post('/api/auth/forgot-password/confirm', async (req, res) => {
		try {
			const { challengeId, resetToken, newPassword } = req.body;
			if (!challengeId || !resetToken || !newPassword) {
				return res.status(400).json({
					message: 'challengeId, resetToken, dan newPassword diperlukan',
				});
			}
			if (typeof newPassword !== 'string' || newPassword.length < 8) {
				return res.status(400).json({ message: 'Password minimal 8 karakter' });
			}

			const result = await confirmWithResetToken({
				challengeId,
				resetToken,
				purpose: 'forgot_password',
			});

			const storage = resolveStorage(req);
			const models = resolveModels(req);
			// Reset akun yang tercatat di challenge (userId), bukan sembarang akun dengan email sama
			const user = (await models.User.findOne(
				result.userId ? { _id: result.userId, email: result.email } : { email: result.email },
			).lean()) as any;
			if (!user) {
				return res.status(404).json({ message: 'User tidak ditemukan' });
			}

			await storage.updateUser(user._id.toString(), { password: newPassword });
			void (async () => { const m = await import('./services/unified-login'); await m.syncLinkedBuyerPassword(user, await m.staffScopeFromReq(req), newPassword); })();

			res.json({ message: 'Password berhasil direset' });
		} catch (error: any) {
			if (error instanceof OtpError) {
				return res.status(400).json({ message: error.message });
			}
			console.error('Forgot password confirm error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	// --- Change password with OTP (authenticated) ---
	app.post(
		'/api/auth/change-password/request-otp',
		authenticate,
		async (req, res) => {
			try {
				const userId = (req.user as UserWithRole)?._id;
				if (!userId) {
					return res.status(401).json({ message: 'Authentication required' });
				}

				const user = await resolveStorage(req).getUserById(userId);
				if (!user) {
					return res.status(404).json({ message: 'User tidak ditemukan' });
				}

				const { challengeId } = await createOtpChallenge({
					purpose: 'change_password',
					email: user.email,
					userId: userId.toString(),
					ttlMinutes: 10,
					requestIp: getRequestIp(req),
					username: (user as any).username,
				});

				res.json({ message: 'Kode OTP telah dikirim ke email.', challengeId });
			} catch (error: any) {
				if (error instanceof RateLimitError) {
					return res.status(429).json({
						message: error.message,
						retryAfterSeconds: error.retryAfterSeconds,
					});
				}
				console.error('Change password OTP error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	app.post(
		'/api/auth/change-password/confirm',
		authenticate,
		async (req, res) => {
			try {
				const { challengeId, otpCode, currentPassword, newPassword } = req.body;
				if (!challengeId || !otpCode || !newPassword) {
					return res.status(400).json({
						message: 'challengeId, otpCode, dan newPassword diperlukan',
					});
				}
				if (typeof newPassword !== 'string' || newPassword.length < 8) {
					return res
						.status(400)
						.json({ message: 'Password minimal 8 karakter' });
				}

				const userId = (req.user as UserWithRole)?._id;
				if (!userId) {
					return res.status(401).json({ message: 'Authentication required' });
				}

				const pwdStorage = resolveStorage(req);
				const user = await pwdStorage.getUserById(userId);
				if (!user) {
					return res.status(404).json({ message: 'User tidak ditemukan' });
				}

				if (currentPassword) {
					const isPasswordValid = await verifyPassword(
						currentPassword,
						user.password,
					);
					if (!isPasswordValid) {
						return res.status(400).json({ message: 'Password saat ini salah' });
					}
				}

				await verifyOtpChallenge({
					challengeId,
					code: otpCode,
					purpose: 'change_password',
				});

				await pwdStorage.updateUser(userId, { password: newPassword });
				void (async () => { const m = await import('./services/unified-login'); await m.syncLinkedBuyerPassword(user, await m.staffScopeFromReq(req), newPassword); })();

				res.json({ message: 'Password berhasil diubah' });
			} catch (error: any) {
				if (error instanceof OtpError) {
					return res.status(400).json({ message: error.message });
				}
				console.error('Change password confirm error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	// --- Admin edit password (no OTP, requires permission + hierarchy) ---
	app.post(
		'/api/users/:id/password',
		authenticate,
		requirePermission('users.edit_password'),
		async (req, res) => {
			try {
				const { id } = req.params;
				const { newPassword } = req.body;

				if (
					!newPassword ||
					typeof newPassword !== 'string' ||
					newPassword.length < 8
				) {
					return res
						.status(400)
						.json({ message: 'Password minimal 8 karakter' });
				}

				const storage = resolveStorage(req);
				const requester = req.user as UserWithRole;
				const targetUser = await storage.getUserById(id);
				if (!targetUser) {
					return res.status(404).json({ message: 'User tidak ditemukan' });
				}

				if (targetUser._id.toString() === requester._id.toString()) {
					return res.status(400).json({
						message: 'Gunakan fitur change password untuk akun sendiri',
					});
				}

				const allRoles = await storage.getAllRoles();
				const requesterRole = allRoles.find(
					(r: any) => r.name === requester.role,
				) as any;
				const targetRole = allRoles.find(
					(r: any) => r.name === targetUser.role,
				) as any;

				const requesterLevel = requesterRole?.level ?? 999;
				const targetLevel = targetRole?.level ?? 999;

				if (requesterLevel >= targetLevel) {
					return res.status(403).json({
						message:
							'Anda hanya bisa mengubah password user dengan role di bawah Anda',
					});
				}

				await storage.updateUser(id, { password: newPassword });
				void (async () => { const m = await import('./services/unified-login'); await m.syncLinkedBuyerPassword(targetUser, await m.staffScopeFromReq(req), newPassword); })();

				res.json({ message: 'Password user berhasil diubah' });
			} catch (error) {
				console.error('Admin edit password error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	// Edit user profile route (email change is handled separately via OTP)
	app.put('/api/auth/profile', authenticate, async (req, res) => {
		try {
			const storage = resolveStorage(req);
			const userId = (req.user as UserWithRole)?._id;
			const { username, name, divisionLabel } = req.body;

			if (!userId) {
				return res.status(401).json({ message: 'Authentication required' });
			}

			const currentUser = await storage.getUserById(userId);
			if (!currentUser) {
				return res.status(404).json({ message: 'User not found' });
			}

			if (username && username !== currentUser.username) {
				const userWithSameUsername = await storage.getUserByUsername(username);
				if (
					userWithSameUsername &&
					userWithSameUsername._id.toString() !== userId
				) {
					return res.status(400).json({ message: 'Username already exists' });
				}
			}

			if (divisionLabel !== undefined) {
				if (typeof divisionLabel !== 'string') {
					return res
						.status(400)
						.json({ message: 'divisionLabel harus berupa teks' });
				}
				if (divisionLabel.length > DIVISION_LABEL_MAX) {
					return res.status(400).json({
						message: `divisionLabel maksimal ${DIVISION_LABEL_MAX} karakter`,
					});
				}
			}

			const updateData: any = {};
			if (username) updateData.username = username;
			if (name) updateData.name = name;
			if (divisionLabel !== undefined) {
				updateData.divisionLabel = divisionLabel.trim();
			}

			const updatedUser = await storage.updateUser(userId, updateData);

			const { password: _, ...userWithoutPassword } = updatedUser;
			res.json(userWithoutPassword);
		} catch (error) {
			console.error('Profile update error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	// --- Change email with OTP (authenticated, self only) ---
	app.post(
		'/api/auth/change-email/request-otp',
		authenticate,
		async (req, res) => {
			try {
				const userId = (req.user as UserWithRole)?._id;
				if (!userId) {
					return res.status(401).json({ message: 'Authentication required' });
				}

				const user = await resolveStorage(req).getUserById(userId);
				if (!user) {
					return res.status(404).json({ message: 'User tidak ditemukan' });
				}

				const { challengeId } = await createOtpChallenge({
					purpose: 'change_email',
					email: user.email,
					userId: userId.toString(),
					ttlMinutes: 10,
					requestIp: getRequestIp(req),
					username: (user as any).username,
				});

				res.json({
					message: 'Kode OTP telah dikirim ke email saat ini.',
					challengeId,
				});
			} catch (error: any) {
				if (error instanceof RateLimitError) {
					return res.status(429).json({
						message: error.message,
						retryAfterSeconds: error.retryAfterSeconds,
					});
				}
				console.error('Change email OTP error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	app.post('/api/auth/change-email/confirm', authenticate, async (req, res) => {
		try {
			const { challengeId, otpCode, newEmail } = req.body;
			if (!challengeId || !otpCode || !newEmail) {
				return res
					.status(400)
					.json({ message: 'challengeId, otpCode, dan newEmail diperlukan' });
			}
			if (typeof newEmail !== 'string' || !newEmail.includes('@')) {
				return res.status(400).json({ message: 'Format email tidak valid' });
			}

			const userId = (req.user as UserWithRole)?._id;
			if (!userId) {
				return res.status(401).json({ message: 'Authentication required' });
			}

			await verifyOtpChallenge({
				challengeId,
				code: otpCode,
				purpose: 'change_email',
			});

			const changeStorage = resolveStorage(req);
			const emailTaken = await changeStorage.getUserByEmail(
				newEmail.trim().toLowerCase(),
			);
			if (emailTaken && emailTaken._id.toString() !== userId.toString()) {
				return res
					.status(400)
					.json({ message: 'Email sudah digunakan oleh user lain' });
			}

			await changeStorage.updateUser(userId, {
				email: newEmail.trim().toLowerCase(),
			});
			void import('./services/unified-login').then((m) => m.unlinkStaffUser(userId));

			res.json({ message: 'Email berhasil diubah' });
		} catch (error: any) {
			if (error instanceof OtpError) {
				return res.status(400).json({ message: error.message });
			}
			console.error('Change email confirm error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	// --- Admin edit email user lain (no OTP, requires permission + hierarchy) ---
	app.post(
		'/api/users/:id/email',
		authenticate,
		requirePermission('users.edit_email'),
		async (req, res) => {
			try {
				const { id } = req.params;
				const { newEmail } = req.body;

				if (
					!newEmail ||
					typeof newEmail !== 'string' ||
					!newEmail.includes('@')
				) {
					return res.status(400).json({ message: 'Format email tidak valid' });
				}

				const storage = resolveStorage(req);
				const requester = req.user as UserWithRole;
				const targetUser = await storage.getUserById(id);
				if (!targetUser) {
					return res.status(404).json({ message: 'User tidak ditemukan' });
				}

				if (targetUser._id.toString() === requester._id.toString()) {
					return res
						.status(400)
						.json({ message: 'Gunakan fitur change email untuk akun sendiri' });
				}

				const allRoles = await storage.getAllRoles();
				const requesterRole = allRoles.find(
					(r: any) => r.name === requester.role,
				) as any;
				const targetRole = allRoles.find(
					(r: any) => r.name === targetUser.role,
				) as any;

				const requesterLevel = requesterRole?.level ?? 999;
				const targetLevel = targetRole?.level ?? 999;

				if (requesterLevel >= targetLevel) {
					return res.status(403).json({
						message:
							'Anda hanya bisa mengubah email user dengan role di bawah Anda',
					});
				}

				const emailTaken = await storage.getUserByEmail(
					newEmail.trim().toLowerCase(),
				);
				if (
					emailTaken &&
					emailTaken._id.toString() !== targetUser._id.toString()
				) {
					return res
						.status(400)
						.json({ message: 'Email sudah digunakan oleh user lain' });
				}

				await storage.updateUser(id, { email: newEmail.trim().toLowerCase() });
				void import('./services/unified-login').then((m) => m.unlinkStaffUser(id));

				res.json({ message: 'Email user berhasil diubah' });
			} catch (error) {
				console.error('Admin edit email error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	// Edit user role and division (admin only)
	app.put(
		'/api/users/:id/role',
		authenticate,
		authorize(['owner', 'admin', 'ketua', 'wakil_ketua']),
		async (req, res) => {
			try {
				const userId = req.params.id;
				const { role, division } = req.body;

				if (!userId || userId === 'undefined') {
					return res.status(400).json({ message: 'Invalid user ID' });
				}

				const storage = resolveStorage(req);
				const existingUser = await storage.getUserById(userId);
				if (!existingUser) {
					return res.status(404).json({ message: 'User not found' });
				}

				// Divisi ikut dijaga: divisi tertentu membawa izin tambahan
				if (role || division !== undefined) {
					const rolesByLevel = await buildRoleLevelMap(storage);
					const requesterRole = (req.user as UserWithRole)?.role || '';

					// Role paling atas (owner) tidak boleh disentuh siapa pun,
					// termasuk oleh pemiliknya sendiri.
					const immutable = assertTopRoleImmutable(existingUser.role, role || undefined, rolesByLevel);
					if (!immutable.ok) {
						return res.status(403).json({ message: immutable.message });
					}

					// Hierarki: hanya boleh mengubah role yang lebih rendah dari
					// role pengubah. Level sama tidak boleh saling mengubah.
					if (!canManageRole(requesterRole, existingUser.role, rolesByLevel)) {
						return res.status(403).json({
							message: 'Anda tidak berwenang mengubah role pengguna ini',
						});
					}
					if (role && !canManageRole(requesterRole, role, rolesByLevel)) {
						return res.status(403).json({
							message: 'Anda tidak berwenang memberikan role tersebut',
						});
					}
				}

				const updateData: any = {};
				if (role) {
					try {
						await assertActiveRoleForStorage(storage, role);
					} catch (e: any) {
						return res
							.status(e.statusCode || 400)
							.json({ message: e.message || 'Role tidak valid' });
					}
					updateData.role = role;
				}
				if (division !== undefined) updateData.division = division;

				const updatedUser = await storage.updateUser(userId, updateData);

				const { password: _, ...userWithoutPassword } = updatedUser;
				res.json(userWithoutPassword);
			} catch (error) {
				console.error('Role update error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	// User management routes
	app.get('/api/users', authenticate, async (req, res) => {
		try {
			const storage = resolveStorage(req);
			const permissions = await storage.getUserPermissions(
				String((req.user as any)?._id),
			);

			if (
				!permissions.includes('users.view') &&
				!permissions.includes('users.view_others')
			) {
				return res
					.status(403)
					.json({ message: 'You do not have permission to view users' });
			}

			const { page, limit, isPaginated } = getPaginationParams(req.query);
			let users = await storage.getAllUsers(
				isPaginated ? { page, limit } : undefined,
			);
			if (
				permissions.includes('users.view') &&
				!permissions.includes('users.view_others')
			) {
				const myId = (req.user as any)?._id?.toString();
				users = users.filter((u: any) => u._id?.toString() === myId);
			}

			const usersWithoutPasswords = users.map((user: any) => {
				const { password, ...userWithoutPassword } = user;
				return userWithoutPassword;
			});

			if (isPaginated) {
				const total = await storage.getAllUsers();
				return res.json({
					data: usersWithoutPasswords,
					meta: {
						page,
						limit,
						total: total.length,
						totalPages: Math.ceil(total.length / limit),
					},
				});
			}

			res.json(usersWithoutPasswords);
		} catch (error) {
			console.error('Get users error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	app.post(
		'/api/users',
		authenticate,
		requirePermission('users.create'),
		async (req, res) => {
			try {
				const storage = resolveStorage(req);
				const {
					username,
					password,
					name,
					email,
					role,
					division,
					divisionLabel,
				} = req.body;
				if (!username || !name || !email || !role) {
					return res.status(400).json({
						message: 'Username, name, email, and role are required',
					});
				}
				// Password opsional: kosong = dibuat acak (kuat) dan ditampilkan SEKALI di respons.
				let plainPassword = typeof password === 'string' ? password : '';
				let generatedPassword: string | undefined;
				if (!plainPassword) {
					plainPassword = generateStrongPassword();
					generatedPassword = plainPassword;
				} else if (plainPassword.length < 8) {
					return res
						.status(400)
						.json({ message: 'Password minimal 8 karakter' });
				}
				if (divisionLabel !== undefined && divisionLabel !== null) {
					if (typeof divisionLabel !== 'string') {
						return res
							.status(400)
							.json({ message: 'divisionLabel harus berupa teks' });
					}
					if (divisionLabel.length > DIVISION_LABEL_MAX) {
						return res.status(400).json({
							message: `divisionLabel maksimal ${DIVISION_LABEL_MAX} karakter`,
						});
					}
				}
				const existingUser = await storage.getUserByUsername(username);
				if (existingUser) {
					return res.status(400).json({ message: 'Username already exists' });
				}
				try {
					await assertActiveRoleForStorage(storage, role);
				} catch (e: any) {
					return res
						.status(e.statusCode || 400)
						.json({ message: e.message || 'Role tidak valid' });
				}
				const creatorLevels = await buildRoleLevelMap(storage);
				if (!canManageRole((req.user as UserWithRole)?.role || '', role, creatorLevels)) {
					return res.status(403).json({
						message: 'Anda hanya bisa membuat akun dengan peran di bawah peran Anda',
					});
				}
				const newUser = await storage.createUser({
					username,
					password: plainPassword,
					name,
					email,
					role,
					division: division || undefined,
					divisionLabel:
						typeof divisionLabel === 'string' ? divisionLabel.trim() : '',
				});
				const { password: _, ...userWithoutPassword } = newUser;
				res
					.status(201)
					.json(generatedPassword ? { ...userWithoutPassword, generatedPassword } : userWithoutPassword);
			} catch (error) {
				console.error('Create user error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	app.put(
		'/api/users/:id',
		authenticate,
		requirePermission('users.edit'),
		async (req, res) => {
			try {
				const storage = resolveStorage(req);
				const userId = req.params.id;
				const {
					username,
					name,
					email,
					role,
					division,
					divisionLabel,
					password,
				} = req.body;
				if (!userId || userId === 'undefined') {
					return res.status(400).json({ message: 'Invalid user ID' });
				}
				const existingUser = await storage.getUserById(userId);
				if (!existingUser) {
					return res.status(404).json({ message: 'User not found' });
				}
				if (typeof password === 'string' && password && isCommonWeakPassword(password)) {
					return res.status(400).json({
						message: 'Password terlalu umum/mudah ditebak. Gunakan kombinasi unik minimal 8 karakter.',
						error: { code: 'WEAK_PASSWORD' },
					});
				}
				const requesterRoleName = (req.user as any)?.role || '';
				const allRoles = await storage.getAllRoles();
				const requesterRole = allRoles.find(
					(r: any) =>
						(r?.name || '').toString() === requesterRoleName.toString(),
				);
				const requesterLevel =
					typeof requesterRole?.level === 'number' ? requesterRole.level : 999;
				const targetRoleObj = allRoles.find(
					(r: any) =>
						(r?.name || '').toString() === (existingUser.role || '').toString(),
				);
				const targetLevel =
					typeof targetRoleObj?.level === 'number' ? targetRoleObj.level : 999;
				if (!(targetLevel > requesterLevel)) {
					return res.status(403).json({
						message: 'You cannot modify a user at the same or higher level',
					});
				}

				if (divisionLabel !== undefined && divisionLabel !== null) {
					if (typeof divisionLabel !== 'string') {
						return res
							.status(400)
							.json({ message: 'divisionLabel harus berupa teks' });
					}
					if (divisionLabel.length > DIVISION_LABEL_MAX) {
						return res.status(400).json({
							message: `divisionLabel maksimal ${DIVISION_LABEL_MAX} karakter`,
						});
					}
				}

				if (
					password !== undefined &&
					password !== null &&
					String(password).length > 0
				) {
					if (typeof password !== 'string' || password.length < 8) {
						return res
							.status(400)
							.json({ message: 'Password minimal 8 karakter' });
					}
				}

				if (
					role &&
					role !== existingUser.role &&
					!canManageRole(requesterRoleName, role, await buildRoleLevelMap(storage))
				) {
					return res.status(403).json({
						message: 'Anda hanya bisa memberikan peran di bawah peran Anda',
					});
				}

				const updates: any = {};
				if (username) updates.username = username;
				if (name) updates.name = name;
				if (email) updates.email = email;
				if (role) {
					try {
						await assertActiveRoleForStorage(storage, role);
					} catch (e: any) {
						return res
							.status(e.statusCode || 400)
							.json({ message: e.message || 'Role tidak valid' });
					}
					updates.role = role;
				}
				if (division !== undefined) updates.division = division;
				if (divisionLabel !== undefined) {
					updates.divisionLabel =
						typeof divisionLabel === 'string' ? divisionLabel.trim() : '';
				}
				if (typeof password === 'string' && password.length > 0) {
					updates.password = password;
				}
				const updatedUser = await storage.updateUser(userId, updates);
				const { password: _, ...userWithoutPassword } = updatedUser;
				res.json(userWithoutPassword);
			} catch (error) {
				console.error('Update user error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	app.delete(
		'/api/users/:id',
		authenticate,
		requirePermission('users.delete'),
		async (req, res) => {
			try {
				const storage = resolveStorage(req);
				const userId = req.params.id;
				if (!userId || userId === 'undefined') {
					return res.status(400).json({ message: 'Invalid user ID' });
				}
				const existingUser = await storage.getUserById(userId);
				if (!existingUser) {
					return res.status(404).json({ message: 'User not found' });
				}

				const requesterRoleName = (req.user as any)?.role || '';
				const allRoles = await storage.getAllRoles();
				const requesterRole = allRoles.find(
					(r: any) =>
						(r?.name || '').toString() === requesterRoleName.toString(),
				);
				const requesterLevel =
					typeof requesterRole?.level === 'number' ? requesterRole.level : 999;
				const targetRoleObj = allRoles.find(
					(r: any) =>
						(r?.name || '').toString() === (existingUser.role || '').toString(),
				);
				const targetLevel =
					typeof targetRoleObj?.level === 'number' ? targetRoleObj.level : 999;
				if (!(targetLevel > requesterLevel)) {
					return res.status(403).json({
						message: 'You cannot delete a user at the same or higher level',
					});
				}
				if (
					(req.user as any)?._id?.toString() === existingUser._id?.toString()
				) {
					return res
						.status(400)
						.json({ message: 'Cannot delete your own account' });
				}
				await storage.deleteUser(userId);
				res.json({ message: 'User deleted successfully' });
			} catch (error) {
				console.error('Delete user error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	// Upload images for berita content
	app.post(
		'/api/upload/content-image',
		authenticate,
		requireContentWriter('berita'),
		uploadMiddleware.single('image'),
		async (req, res) => {
			try {
				// Check if image was uploaded
				if (!req.file) {
					return res.status(400).json({ message: 'Image is required' });
				}

				const beritaId = req.body.beritaId || req.body.beritaId;

				if (!beritaId) {
					return res.status(400).json({ message: 'Berita ID is required' });
				}

				if (!MEDIA_FOLDER_ID.test(String(beritaId))) {
					return res.status(400).json({ message: 'ID konten tidak valid' });
				}

				const imageUrl = await uploadBeritaImage(
					req.file,
					undefined,
					String(beritaId),
					false,
					tenantCtxFromReq(req),
				);

				res.json({ url: imageUrl });
			} catch (error) {
				console.error('Upload content image error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	// Upload attachment file for berita (supports draft temp ID for reserve link)
	app.post(
		'/api/upload/berita-attachment',
		authenticate,
		requireContentWriter('berita'),
		uploadMiddleware.single('file'),
		async (req, res) => {
			try {
				if (!req.file) {
					return res.status(400).json({ message: 'File is required' });
				}
				const beritaId = String(req.body.beritaId || '').trim();
				if (!beritaId) {
					return res.status(400).json({ message: 'Berita ID is required' });
				}
				if (!MEDIA_FOLDER_ID.test(beritaId)) {
					return res.status(400).json({ message: 'ID konten tidak valid' });
				}
				const url = await uploadBeritaAttachment(
					req.file,
					beritaId,
					tenantCtxFromReq(req),
				);
				return res.json({ url });
			} catch (error) {
				console.error('Upload berita attachment error:', error);
				return res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	// Upload thumbnail for berita (supports draft mode without beritaId).
	// - Jika beritaId dikirim: simpan di uploads/berita/{beritaId}/thumbnail-{ts}.webp
	//   (existing behavior — used inline by berita POST handler).
	// - Jika tanpa beritaId: simpan di uploads/berita/_draft/{draftId}/thumbnail-{ts}.webp
	//   untuk preview di editor SEBELUM berita disimpan. Path ini bisa di-promote
	//   ke folder berita/{id} oleh handler POST /api/berita saat draft disimbolan.
	app.post(
		'/api/upload/berita-thumbnail',
		authenticate,
		requireContentWriter('berita'),
		uploadMiddleware.single('image'),
		async (req, res) => {
			try {
				if (!req.file) {
					return res
						.status(400)
						.json({ message: 'Image file is required (field name: image)' });
				}

				const beritaId = String(req.body.beritaId || '').trim();
				const draftId = String(req.body.draftId || '').trim();

				if ([beritaId, draftId].some((v) => v && !MEDIA_FOLDER_ID.test(v))) {
					return res.status(400).json({ message: 'ID konten tidak valid' });
				}

				// Tentukan sub-folder: existing berita (beritaId valid) atau draft.
				let subFolder: string;
				if (beritaId && beritaId !== '' && !beritaId.startsWith('temp-')) {
					subFolder = beritaId;
				} else if (draftId) {
					subFolder = `_draft/${draftId}`;
				} else {
					// fallback untuk client lama yang tidak kirim draftId — pakai timestamp.
					subFolder = `_draft/session-${Date.now()}`;
				}

				const imageUrl = await uploadBeritaImage(
					req.file,
					undefined,
					subFolder,
					false,
					tenantCtxFromReq(req),
				);

				return res.json({
					url: imageUrl,
					subFolder,
					draftId: draftId || null,
				});
			} catch (error) {
				console.error('Upload berita thumbnail error:', error);
				const msg =
					(error as Error)?.message ||
					'Gagal memproses gambar. Coba format lain (JPG/PNG/WebP).';
				return res.status(500).json({ message: msg });
			}
		},
	);

	// Upload images for event content (description rich-text)
	app.post(
		'/api/upload/event-content-image',
		authenticate,
		requireContentWriter('events'),
		uploadMiddleware.single('image'),
		async (req, res) => {
			try {
				if (!req.file) {
					return res.status(400).json({ message: 'Image is required' });
				}

				const eventId = req.body.eventId;
				const parentEventId = req.body.parentEventId || null;

				if (!eventId) {
					return res.status(400).json({ message: 'Event ID is required' });
				}

				if ([eventId, parentEventId].some((v) => v && !MEDIA_FOLDER_ID.test(String(v)))) {
					return res.status(400).json({ message: 'ID konten tidak valid' });
				}

				const { uploadEventContentImage } = await import('./upload');
				const imageUrl = await uploadEventContentImage(
					req.file,
					eventId,
					parentEventId,
					tenantCtxFromReq(req),
				);

				res.json({ url: imageUrl });
			} catch (error) {
				console.error('Upload event content image error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	// Berita routes
	app.get('/api/berita', async (req, res) => {
		const { page, limit, isPaginated } = getPaginationParams(req.query);
		const tenantKey = tenantCacheKey(req);
		// view=card: daftar untuk kartu publik, tanpa isi artikel dan lampiran.
		const cardView = req.query.view === 'card';
		const cacheKey = `berita|${tenantKey}|${isPaginated ? `p${page}l${limit}` : 'all'}${cardView ? '|card' : ''}`;
		try {
			const storage = resolveStorage(req);

			const cached = await readPublicJsonCache(beritaListPublicCache, cacheKey);
			if (cached) {
				res.setHeader('X-HMPS-Cache', 'hit');
				res.setHeader('Content-Type', 'application/json; charset=utf-8');
				return res.send(cached);
			}

			const allBerita = await storage.getPublishedBerita(
				isPaginated ? { page, limit } : undefined,
			);
			await enrichBeritaWithAuthors(allBerita, req);
			await enrichBeritaListRelations(allBerita, req);
			if (cardView) {
				for (const item of allBerita as any[]) {
					delete item.content;
					delete item.attachments;
				}
			}
			let payload: unknown;
			if (isPaginated) {
				const total = await storage.getBeritaCount();
				payload = {
					data: allBerita,
					meta: {
						page,
						limit,
						total,
						totalPages: Math.ceil(total / limit),
					},
				};
			} else {
				payload = allBerita;
			}
			const body = JSON.stringify(payload);
			await writePublicJsonCache(
				beritaListPublicCache,
				cacheKey,
				body,
				API_BERITA_LIST_CACHE_MS,
			);
			res.setHeader('X-HMPS-Cache', 'miss');
			res.setHeader('Content-Type', 'application/json; charset=utf-8');
			return res.send(body);
		} catch (error) {
			console.error('Get berita error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	// Events linked to a berita by ID (internal/dashboard use)
	app.get('/api/berita/:id/events', authenticateOptional, async (req, res) => {
		try {
			const { id } = req.params;
			let events = await resolveStorage(req).getEventsByBeritaId(id);
			if (!req.user || req.query.public === '1') {
				events = events.filter((e: any) => e.published);
			} else {
				const visible = await Promise.all(
					events.map((e: any) => e.published || checkEventPermission(req.user as UserWithRole, e, 'view', req)),
				);
				events = events.filter((_: any, i: number) => visible[i]);
			}
			res.json(events);
		} catch (error) {
			console.error('Get berita events error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	// Events linked to a berita by slug (public use)
	app.get(
		'/api/berita/slug/:slug/events',
		authenticateOptional,
		async (req, res) => {
			try {
				const storage = resolveStorage(req);
				const beritaItem = await storage.getBeritaBySlug(req.params.slug);
				if (!beritaItem) {
					return res.status(404).json({ message: 'Berita not found' });
				}
				let events = await storage.getEventsByBeritaId(String(beritaItem._id));
				// Endpoint halaman publik: draft tidak ditampilkan, termasuk untuk user login.
				{
					events = events.filter((e: any) => e.published);
				}
				res.json(events);
			} catch (error) {
				console.error('Get berita events by slug error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	// Related berita (PLACE BEFORE /api/berita/:id/:slug to avoid 302 redirect)
	app.get('/api/berita/:id/related', authenticateOptional, async (req, res) => {
		try {
			const beritaId = req.params.id;
			const limit = Math.max(
				1,
				Math.min(5, parseInt((req.query.limit as string) || '2')),
			);

			const base = await resolveStorage(req).getBeritaById(beritaId);
			if (!base || (!base.published && !(await canViewBerita(req.user as UserWithRole | undefined, base, req)))) {
				return res.status(404).json({ message: 'Berita not found' });
			}

			const { RecommendationService } =
				await import('./services/recommendation');
			const relatedDocs = await RecommendationService.getRelatedById(
				String(base._id),
				limit,
			);

			res.json(
				relatedDocs.map((r: any) => ({
					_id: r._id,
					title: r.title,
					excerpt: r.excerpt,
					image: r.image,
					author: r.author,
					createdAt: r.createdAt,
					slug: r.slug,
					tags: r.tags || [],
				})),
			);
		} catch (error) {
			console.error('Get related berita error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	app.get('/api/berita/manage', authenticate, async (req, res) => {
		try {
			const m = resolveModels(req);
			const storage = resolveStorage(req);
			await expirePendingShares(m.PostSharing, m.UserNotification, storage);

			const userId = (req.user as UserWithRole)?._id || '';
			const permissions = await storage.getUserPermissions(String(userId));

			let beritaList: any[];
			if (permissions.includes('berita.view_others')) {
				beritaList = await storage.getAllBerita();
			} else if (
				permissions.includes('berita.view') ||
				permissions.includes('berita.edit') ||
				permissions.includes('berita.create')
			) {
				beritaList = await storage.getBeritaByAuthorId(userId);
			} else {
				beritaList = [];
			}

			const now = new Date();
			const sharedAccess = await m.PostSharing.find({
				entityType: 'berita',
				targetId: userId,
				status: 'approved',
			}).lean();
			const pendingAccess = await m.PostSharing.find({
				entityType: 'berita',
				status: 'pending',
				expiresAt: { $gt: now },
				targetId: userId,
			}).lean();

			const mergeSharedBerita = async (accessList: typeof sharedAccess, preview = false) => {
				if (accessList.length === 0) return;
				const existingIds = new Set(beritaList.map((b: any) => String(b._id)));
				const sharedIds = (accessList as { entityId: unknown }[])
					.map((s) => String(s.entityId))
					.filter((id: string) => !existingIds.has(id));
				for (const sid of sharedIds) {
					const item = await resolveStorage(req).getBeritaById(sid);
					if (item) beritaList.push(preview ? pendingSharePreview(item) : item);
				}
			};
			await mergeSharedBerita(sharedAccess);
			await mergeSharedBerita(pendingAccess, true);

			const approvedPermissionMap = new Map<string, 'view' | 'edit'>();
			for (const s of sharedAccess) {
				const eid = String(s.entityId);
				const perm = s.permission === 'edit' ? 'edit' : 'view';
				if (!approvedPermissionMap.has(eid) || perm === 'edit') {
					approvedPermissionMap.set(eid, perm);
				}
			}
			const pendingIdSet = new Set(
				(pendingAccess as { entityId: unknown }[]).map((s) =>
					String(s.entityId),
				),
			);
			beritaList = beritaList.map((item: any) => {
				const eid = String(item._id);
				const sharingPermission = approvedPermissionMap.get(eid);
				const sharingStatus = pendingIdSet.has(eid)
					? 'pending'
					: sharingPermission
						? 'approved'
						: undefined;
				return {
					...item,
					_sharingPermission: sharingPermission,
					_sharingStatus: sharingStatus,
				};
			});

			if (
				beritaList.length === 0 &&
				sharedAccess.length === 0 &&
				pendingAccess.length === 0
			) {
				const hasAnyPerm =
					permissions.includes('berita.view') ||
					permissions.includes('berita.edit') ||
					permissions.includes('berita.create');
				if (!hasAnyPerm) {
					return res
						.status(403)
						.json({ message: 'You do not have permission to view berita' });
				}
			}

			try {
				await enrichBeritaWithAuthors(beritaList, req);
			} catch (e) {
				console.warn('enrichBeritaWithAuthors (manage):', e);
			}

			res.json(beritaList);
		} catch (error) {
			console.error('Get berita management error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	// Hybrid legacy route: /berita/:id/:slug (for backward compatibility)
	app.get(
		'/api/berita/:id([a-fA-F0-9]{24})/:slug',
		authenticateOptional,
		async (req, res) => {
			try {
				const beritaId = req.params.id;
				const slug = req.params.slug;

				const storage = resolveStorage(req);
				const beritaItem = await storage.getBeritaById(beritaId);

				if (!beritaItem) {
					return res.status(404).json({ message: 'Berita not found' });
				}

				if (beritaItem.published) {
				} else {
					const canView = await canViewBerita(
						req.user as UserWithRole | undefined,
						beritaItem,
						req,
					);
					if (!canView) {
						return res.status(403).json({
							message: 'You do not have permission to view this berita',
						});
					}
				}

				try {
					const currentViews =
						typeof (beritaItem as any).viewCount === 'number'
							? (beritaItem as any).viewCount
							: 0;
					const nextViews = currentViews + 1;
					await storage.updateBerita(String(beritaItem._id || beritaId), {
						viewCount: nextViews,
					});
					(beritaItem as any).viewCount = nextViews;
				} catch (incError) {
					console.warn('Failed to increment viewCount (id+slug):', incError);
				}

				await enrichBeritaWithAuthors([beritaItem], req);
				await enrichBeritaListRelations([beritaItem], req);
				res.json(beritaItem);
			} catch (error) {
				console.error('Get berita by ID and slug error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	// Get berita by slug for SEO-friendly URLs (MUST BE BEFORE /:id route)
	app.get('/api/berita/slug/:slug', authenticateOptional, async (req, res) => {
		try {
			const slug = req.params.slug;
			const storage = resolveStorage(req);
			const beritaItem = await storage.getBeritaBySlug(slug);

			if (!beritaItem) {
				return res.status(404).json({ message: 'Berita not found' });
			}

			if (!beritaItem.published) {
				const canView = await canViewBerita(
					req.user as UserWithRole | undefined,
					beritaItem,
					req,
				);
				if (!canView) {
					return res.status(403).json({
						message: 'You do not have permission to view this berita',
					});
				}
			}

			try {
				const currentViews =
					typeof (beritaItem as any).viewCount === 'number'
						? (beritaItem as any).viewCount
						: 0;
				const nextViews = currentViews + 1;
				await storage.updateBerita(String(beritaItem._id), {
					viewCount: nextViews,
				});
				(beritaItem as any).viewCount = nextViews;
			} catch (incError) {
				console.warn('Failed to increment viewCount (slug):', incError);
			}

			await enrichBeritaWithAuthors([beritaItem], req);
			await enrichBeritaListRelations([beritaItem], req);
			res.json(beritaItem);
		} catch (error) {
			console.error('Get berita by slug error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	app.get('/api/berita/:id', authenticateOptional, async (req, res) => {
		try {
			const beritaId = req.params.id;
			const beritaItem = await resolveStorage(req).getBeritaById(beritaId);

			if (!beritaItem) {
				return res.status(404).json({ message: 'Berita not found' });
			}

			if (!beritaItem.published) {
				const canView = await canViewBerita(
					req.user as UserWithRole | undefined,
					beritaItem,
					req,
				);
				if (!canView) {
					return res.status(403).json({
						message: 'You do not have permission to view this berita',
					});
				}
			}

			try {
				const currentViews =
					typeof (beritaItem as any).viewCount === 'number'
						? (beritaItem as any).viewCount
						: 0;
				const nextViews = currentViews + 1;
				await resolveStorage(req).updateBerita(
					String(beritaItem._id || beritaId),
					{
						viewCount: nextViews,
					},
				);
				(beritaItem as any).viewCount = nextViews;
			} catch (incError) {
				console.warn('Failed to increment viewCount (id):', incError);
			}

			await enrichBeritaWithAuthors([beritaItem], req);
			await enrichBeritaListRelations([beritaItem], req);
			res.json(beritaItem);
		} catch (error) {
			console.error('Get berita error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	// Related berita by similarity (tags + simple text overlap)
	app.get('/api/berita/:id/related', authenticateOptional, async (req, res) => {
		try {
			const beritaId = req.params.id;
			const limit = Math.max(
				1,
				Math.min(5, parseInt((req.query.limit as string) || '2')),
			);

			const base = await resolveStorage(req).getBeritaById(beritaId);
			if (!base || (!base.published && !(await canViewBerita(req.user as UserWithRole | undefined, base, req)))) {
				return res.status(404).json({ message: 'Berita not found' });
			}

			const { RecommendationService } =
				await import('./services/recommendation');
			const relatedDocs = await RecommendationService.getRelatedById(
				String(base._id),
				limit,
			);

			// Remove legacy in-route scoring; RecommendationService result is used

			res.json(
				relatedDocs.map((r: any) => ({
					_id: r._id,
					title: r.title,
					excerpt: r.excerpt,
					image: r.image,
					author: r.author,
					createdAt: r.createdAt,
					slug: r.slug,
					tags: r.tags || [],
				})),
			);
		} catch (error) {
			console.error('Get related berita error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	// Related by slug as convenience
	app.get('/api/berita/slug/:slug/related', authenticateOptional, async (req, res) => {
		try {
			const slug = req.params.slug;
			const beritaItem = await resolveStorage(req).getBeritaBySlug(slug);
			if (!beritaItem || (!beritaItem.published && !(await canViewBerita(req.user as UserWithRole | undefined, beritaItem, req))))
				return res.status(404).json({ message: 'Berita not found' });
			// Use RecommendationService as well
			const { RecommendationService } =
				await import('./services/recommendation');
			const limit = Math.max(
				1,
				Math.min(5, parseInt((req.query.limit as string) || '2')),
			);
			const relatedDocs = await RecommendationService.getRelatedById(
				String(beritaItem._id),
				limit,
			);
			res.json(
				relatedDocs.map((r: any) => ({
					_id: r._id,
					title: r.title,
					excerpt: r.excerpt,
					image: r.image,
					author: r.author,
					createdAt: r.createdAt,
					slug: r.slug,
					tags: r.tags || [],
				})),
			);
		} catch (error) {
			console.error('Get related berita by slug error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	app.post(
		'/api/berita',
		authenticate,
		uploadMiddleware.fields([
			{ name: 'image', maxCount: 1 },
			{ name: 'attachmentFiles', maxCount: 10 },
		]),
		async (req, res) => {
			try {
				// Extract form data with proper validation
				let title = req.body.title || '';
				let excerpt = req.body.excerpt || '';
				let content = req.body.content || '';
				let published = req.body.published;
				let gdriveUrl = req.body.gdriveUrl || '';
				let tags = [];
				const reqFiles = req.files as
					| { [fieldname: string]: Express.Multer.File[] }
					| undefined;
				const imageFile = reqFiles?.image?.[0];

				// Parse tags from JSON string
				if (req.body.tags) {
					try {
						tags = JSON.parse(req.body.tags);
					} catch {
						// Bukan JSON (mis. "STATIK 2025, lomba"): pakai pemisah koma.
						tags = String(req.body.tags).split(',').map((t) => t.trim()).filter(Boolean).slice(0, 30);
					}
				}

				let relatedGalleryIdsOnCreate: string[] = [];
				if (req.body.relatedGalleryIds) {
					try {
						const g = JSON.parse(req.body.relatedGalleryIds);
						if (Array.isArray(g)) relatedGalleryIdsOnCreate = g.map(String);
					} catch {
						relatedGalleryIdsOnCreate = [];
					}
				}

				let existingLinkAttachments: any[] = [];
				if (req.body.attachments) {
					try {
						const parsed = JSON.parse(req.body.attachments);
						const normalized = normalizeBeritaAttachmentArray(parsed);
						if (!normalized.ok) {
							return res.status(400).json({ message: normalized.message });
						}
						existingLinkAttachments = normalized.attachments;
					} catch {
						return res
							.status(400)
							.json({ message: 'Format attachments tidak valid.' });
					}
				}

				const incomingAttachmentFiles = reqFiles?.attachmentFiles || [];
				const totalAttachmentsBefore =
					existingLinkAttachments.length + incomingAttachmentFiles.length;
				if (totalAttachmentsBefore > 10) {
					return res.status(400).json({
						message: `Maksimal 10 lampiran per berita. Saat ini ada ${totalAttachmentsBefore} lampiran.`,
					});
				}

				// Check create permission
				const storage = resolveStorage(req);
				const createPerms = await storage.getUserPermissions(
					String((req.user as UserWithRole)?._id),
				);
				if (!createPerms.includes('berita.create')) {
					return res.status(403).json({
						message: 'You do not have permission to create berita',
					});
				}

				// Check publish permission if trying to publish
				if (published === 'true') {
					if (!createPerms.includes('berita.publish')) {
						return res.status(403).json({
							message: 'You do not have permission to publish berita',
						});
					}
				}

				// Validate required fields
				if (!title || title.trim() === '') {
					return res.status(400).json({ message: 'Title is required' });
				}

				if (!excerpt || excerpt.trim() === '') {
					return res.status(400).json({ message: 'Excerpt is required' });
				}

				if (!content || content.trim() === '') {
					return res.status(400).json({ message: 'Content is required' });
				}

				const authorId = (req.user as UserWithRole)?._id;
				const authorName =
					(req.user as UserWithRole)?.name ||
					(req.user as UserWithRole)?.username;

				if (!authorId || !authorName) {
					return res.status(401).json({ message: 'Authentication required' });
				}

				let imageUrl = DEFAULT_BERITA_IMAGE_PATH;
				let imageSource = 'local';
				let gdriveFileId = null;

				// Handle progressive-uploaded thumbnail (imageUrl field dari FE).
				// FE sudah upload file via /api/upload/berita-thumbnail dan dapat
				// URL final (WebP). Backend tinggal pakai URL itu — tidak perlu
				// decode HEIC/AVIF lagi di sini (sudah selesai saat progressive).
				const progressiveImageUrl = String(req.body.imageUrl || '').trim();
				if (
					progressiveImageUrl &&
					progressiveImageUrl.startsWith('/uploads/')
				) {
					imageUrl = progressiveImageUrl;
					imageSource = 'local';
				}

				// Handle Google Drive URL if provided
				if (gdriveUrl && gdriveUrl.trim() !== '') {
					const { extractFileId, checkAccessibility, isValidGoogleDriveUrl } =
						await import('./googleDrive');

					if (!isValidGoogleDriveUrl(gdriveUrl)) {
						return res
							.status(400)
							.json({ message: 'Invalid Google Drive URL format' });
					}

					const fileId = extractFileId(gdriveUrl);
					if (!fileId) {
						return res.status(400).json({
							message: 'Could not extract file ID from Google Drive URL',
						});
					}

					const accessible = await checkAccessibility(fileId);
					if (!accessible) {
						return res.status(400).json({
							message:
								'Google Drive file is private and cannot be accessed by the server',
						});
					}

					imageUrl = gdriveUrl;
					imageSource = 'gdrive';
					gdriveFileId = fileId;
				}

				// Generate unique slug from title (check ALL berita, not just published)
				const { generateUniqueSlug } = await import('../shared/utils');
				const m = resolveModels(req);
				const allSlugs = (await m.Berita.find({}).select('slug').lean()).map(
					(b: any) => b.slug || '',
				);
				const slug = generateUniqueSlug(title.trim(), allSlugs);

				const newBerita = await storage.createBerita({
					title: title.trim(),
					slug,
					excerpt: excerpt.trim(),
					content: content.trim(),
					image: imageUrl,
					imageSource,
					gdriveFileId,
					tags,
					published: published === 'true',
					authorId,
					author: authorName,
					attachments: existingLinkAttachments,
				});

				const beritaId = (newBerita._id || newBerita.id)?.toString();
				let finalBerita = newBerita;
				const rollbackUrls: string[] = [];
				const tCtxBerita = tenantCtxFromReq(req);

				try {
					// Prioritas 1: progressive-uploaded thumbnail (imageUrl dari FE).
					// File sudah ada di /uploads/berita/_draft/{draftId}/ — langkah
					// "Migrate temp draft assets" di bawah akan memindahkannya ke
					// /uploads/berita/{beritaId}/ agar file tidak nyangkut di _draft.
					const progressiveUrlWasUsed =
						progressiveImageUrl && progressiveImageUrl.startsWith('/uploads/');
					// Prioritas 2: jika FE kirim file langsung via form (non-progressive),
					// proses seperti biasa.
					if (
						!gdriveUrl &&
						!progressiveUrlWasUsed &&
						imageFile &&
						beritaId
					) {
						const processedThumbUrl = await uploadBeritaImage(
							imageFile,
							undefined,
							beritaId,
							false,
							tCtxBerita,
						);
						rollbackUrls.push(processedThumbUrl);
						finalBerita = await storage.updateBerita(beritaId, {
							image: processedThumbUrl,
							imageSource: 'local',
						});
						imageUrl = processedThumbUrl;
					}

					// Upload attachment files (any type) into uploads/.../berita/{beritaId}/attachments
					if (incomingAttachmentFiles.length > 0 && beritaId) {
						const merged = [...existingLinkAttachments];
						for (const f of incomingAttachmentFiles) {
							const url = await uploadBeritaAttachment(f, beritaId, tCtxBerita);
							rollbackUrls.push(url);
							merged.push({
								name: f.originalname,
								url,
								type: f.mimetype || 'file',
								source: 'local' as const,
							});
						}
						finalBerita = await storage.updateBerita(beritaId, {
							attachments: merged,
						});
					}

					// Migrate temp draft assets (content images + attachment reserve links +
// progressive thumbnail) into final berita folder, then rewrite URLs.
					if (beritaId) {
						try {
							const tempIds = new Set<string>();
							// (a) content images: /berita/temp-{id}/...
							for (const m of (content || '').matchAll(
								/\/berita\/(temp-[^/]+)\//g,
							)) {
								if (m[1]) tempIds.add(m[1]);
							}
							// (b) attachments: same temp-{id} pattern
							const currentAttachments: any[] = Array.isArray(
								(finalBerita as any)?.attachments,
							)
								? [...((finalBerita as any).attachments as any[])]
								: [...existingLinkAttachments];
							for (const att of currentAttachments) {
								const m = String(att?.url || '').match(
									/\/berita\/(temp-[^/]+)\//,
								);
								if (m?.[1]) tempIds.add(m[1]);
							}
							// (c) progressive thumbnail: /berita/_draft/{draftId}/...
							const progressiveUrl = String(
								(finalBerita as any)?.image || imageUrl || '',
							);
							const mProg = progressiveUrl.match(
								/\/berita\/_draft\/([^/]+)\//,
							);
							if (mProg?.[1]) tempIds.add(`_draft/${mProg[1]}`);
							if (tempIds.size > 0) {
								const esc = (s: string) =>
									s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
								let updatedContent = content || '';
								let updatedAttachments = currentAttachments.map((att) => ({
									...att,
									url: String(att?.url || ''),
								}));
								for (const tempId of Array.from(tempIds)) {
									const rTemp = resolveTenantPaths(
										`berita/${tempId}`,
										false,
										tCtxBerita,
									);
									const rTarget = resolveTenantPaths(
										`berita/${beritaId}`,
										false,
										tCtxBerita,
									);
									const tempDir = rTemp.dir;
									const targetDir = rTarget.dir;
									if (fs.existsSync(tempDir)) {
										if (!fs.existsSync(targetDir))
											fs.mkdirSync(targetDir, { recursive: true });
										for (const f of fs.readdirSync(tempDir)) {
											fs.renameSync(
												path.join(tempDir, f),
												path.join(targetDir, f),
											);
										}
										try {
											fs.rmdirSync(tempDir);
										} catch {}
									}
									updatedContent = updatedContent.replace(
										new RegExp(`${esc(rTemp.urlPrefix)}/`, 'g'),
										`${rTarget.urlPrefix}/`,
									);
									updatedAttachments = updatedAttachments.map((att: any) => ({
										...att,
										url: String(att.url || '').replace(
											new RegExp(`^${esc(rTemp.urlPrefix)}/`),
											`${rTarget.urlPrefix}/`,
										),
									}));
									// Rewrite image field di finalBerita kalau URL-nya ada
									// di temp folder (kasus progressive thumbnail).
									if (
										String((finalBerita as any)?.image || '').startsWith(
											`${rTemp.urlPrefix}/`,
										)
									) {
										(finalBerita as any).image = String(
											(finalBerita as any).image,
										).replace(
											new RegExp(`^${esc(rTemp.urlPrefix)}/`),
											`${rTarget.urlPrefix}/`,
										);
										imageUrl = (finalBerita as any).image;
									}
								}
								const patch: any = {};
								if (updatedContent !== content) {
									patch.content = updatedContent;
									content = updatedContent;
								}
								if (
									JSON.stringify(updatedAttachments) !==
									JSON.stringify(currentAttachments)
								) {
									patch.attachments = updatedAttachments;
								}
								if ((finalBerita as any)?.image) {
									patch.image = (finalBerita as any).image;
								}
								if (Object.keys(patch).length > 0) {
									finalBerita = await storage.updateBerita(beritaId, patch);
								}
							}
						} catch (migrateErr) {
							console.warn(
								'Optional migration from temp folder failed:',
								migrateErr,
							);
						}
					}

					// Cleanup unused images in berita folder
					if (beritaId) {
						const usedImageUrls = extractImageUrlsFromContent(content);
						if (imageUrl && imageUrl.startsWith('/uploads/')) {
							usedImageUrls.push(imageUrl);
						}
						await cleanupBeritaImages(
							beritaId.toString(),
							usedImageUrls,
							tCtxBerita,
						);
					}

					if (beritaId && relatedGalleryIdsOnCreate.length > 0) {
						await storage.updateBerita(beritaId, {
							relatedGalleryIds: relatedGalleryIdsOnCreate,
						});
						await syncBeritaGalleryLinksOnSave(
							resolveModels(req),
							beritaId,
							[],
							relatedGalleryIdsOnCreate,
						);
						const again = await storage.getBeritaById(beritaId);
						if (again) finalBerita = again;
					}

					res.status(201).json(finalBerita);

					if (published === 'true' && beritaId) {
						try {
							const { broadcastNotification } =
								await import('./services/notification-orchestrator');
							const tSlug = tenantCtxFromReq(req).tenantSlug;
							await broadcastNotification(
								'news_published',
								{ userId: authorId, name: authorName },
								{
									title: `Berita Baru: ${title.trim()}`,
									description: (excerpt || '').trim().slice(0, 200),
									actionUrl: `/berita/${slug}`,
									entityType: 'berita',
									entityId: beritaId,
									entityTitle: title.trim(),
									image:
										imageUrl && imageUrl !== DEFAULT_BERITA_IMAGE_PATH
											? imageUrl
											: '',
									tag: 'berita',
								},
								{ tenantSlug: tSlug !== 'main' ? tSlug : undefined },
							);
						} catch (notifErr) {
							console.error('News publish broadcast failed:', notifErr);
						}
						try {
							await notifyPublicContent({
								source: 'berita',
								slugOrPath: slug,
							});
						} catch (indexNowErr) {
							console.error(
								'Public notify (berita create) failed:',
								indexNowErr,
							);
						}
					}
				} catch (postErr) {
					console.error('Create berita post-processing failed:', postErr);
					if (beritaId) {
						try {
							await storage.deleteBerita(beritaId);
						} catch {}
						try {
							await cleanupBeritaImages(beritaId, [], tCtxBerita);
						} catch {}
						for (const u of rollbackUrls) {
							try {
								await deleteFile(u);
							} catch {}
						}
					}
					return res.status(500).json({ message: 'Internal server error' });
				}
			} catch (error) {
				console.error('Create berita error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	app.put(
		'/api/berita/:id',
		authenticate,
		uploadMiddleware.fields([
			{ name: 'image', maxCount: 1 },
			{ name: 'attachmentFiles', maxCount: 10 },
		]),
		async (req, res) => {
			try {
				const beritaId = req.params.id;

				// Validate beritaId - prevent 'undefined' issues
				if (!beritaId || beritaId === 'undefined') {
					return res.status(400).json({ message: 'Invalid berita ID' });
				}

				const { title, excerpt, content, published } = req.body;

				// Parse tags (optional) from JSON string, similar to create handler
				let tags: string[] | undefined = undefined;
				if (req.body.tags) {
					try {
						const parsed = JSON.parse(req.body.tags);
						if (Array.isArray(parsed)) {
							tags = parsed;
						}
					} catch {
						tags = String(req.body.tags).split(',').map((t) => t.trim()).filter(Boolean).slice(0, 30);
					}
				}

				// Get existing berita
				const storage = resolveStorage(req);
				const existingBerita = await storage.getBeritaById(beritaId);
				if (!existingBerita) {
					return res.status(404).json({ message: 'Berita not found' });
				}

				const canEdit = await checkBeritaPermission(
					req.user as UserWithRole,
					existingBerita,
					'edit',
					req,
				);

				if (!canEdit) {
					return res.status(403).json({
						message: 'You do not have permission to edit this berita',
					});
				}

				if (published === 'true') {
					const canPublish = await checkBeritaPermission(
						req.user as UserWithRole,
						existingBerita,
						'publish',
						req,
					);

					if (!canPublish) {
						return res.status(403).json({
							message: 'You do not have permission to publish berita',
						});
					}
				}

				// Process updates
				const updates: any = {
					title,
					excerpt,
					content,
					published: published === 'true',
					updatedAt: new Date(),
				};

				// Progressive-uploaded thumbnail (URL final WebP dari FE).
				// Hanya dipakai kalau FE tidak kirim file lokal — FE bisa kirim salah satu.
				const progressiveImageUrlEdit = String(req.body.imageUrl || '').trim();
				if (
					progressiveImageUrlEdit &&
					progressiveImageUrlEdit.startsWith('/uploads/')
				) {
					const oldImageUrl =
						existingBerita.image !== DEFAULT_BERITA_IMAGE_PATH
							? existingBerita.image
							: undefined;
					// Hapus thumbnail lama jika bukan default dan bukan URL yang sama
					if (oldImageUrl && oldImageUrl !== progressiveImageUrlEdit) {
						try {
							await deleteFile(oldImageUrl);
						} catch {
							/* ignore */
						}
					}
					updates.image = progressiveImageUrlEdit;
					updates.imageSource = 'local';
				}

				if (Array.isArray(tags)) {
					updates.tags = tags;
				}

				const prevGalleryBerita = (
					(existingBerita as any).relatedGalleryIds || []
				).map((x: any) => String(x));
				let nextGalleryBerita = prevGalleryBerita;
				if (req.body.relatedGalleryIds !== undefined) {
					try {
						const parsed = JSON.parse(req.body.relatedGalleryIds);
						nextGalleryBerita = Array.isArray(parsed)
							? parsed.map((x: any) => String(x))
							: [];
						updates.relatedGalleryIds = nextGalleryBerita;
					} catch {
						nextGalleryBerita = [];
						updates.relatedGalleryIds = [];
					}
				}

				const reqFilesEdit = req.files as
					| { [fieldname: string]: Express.Multer.File[] }
					| undefined;
				const imageFileEdit = reqFilesEdit?.image?.[0];
				const attachmentFilesEdit = reqFilesEdit?.attachmentFiles || [];
				const tCtxEdit = tenantCtxFromReq(req);

				// Process image if uploaded (store inside uploads/berita/{beritaId})
				if (imageFileEdit) {
					// Hapus gambar lama jika ada dan berbeda dari default
					const oldImageUrl =
						existingBerita.image !== DEFAULT_BERITA_IMAGE_PATH
							? existingBerita.image
							: undefined;

					const imageUrl = await uploadBeritaImage(
						imageFileEdit,
						oldImageUrl,
						beritaId,
						false,
						tCtxEdit,
					);
					updates.image = imageUrl;
					updates.imageSource = 'local';
				}

				// Process attachments JSON payload (existing + link entries)
				let nextAttachments: any[] | undefined;
				if (req.body.attachments !== undefined) {
					try {
						const parsed = JSON.parse(req.body.attachments);
						const normalized = normalizeBeritaAttachmentArray(parsed);
						if (!normalized.ok) {
							return res.status(400).json({ message: normalized.message });
						}
						nextAttachments = normalized.attachments;
					} catch {
						return res
							.status(400)
							.json({ message: 'Format attachments tidak valid.' });
					}
				}

				// Upload new attachment files
				if (attachmentFilesEdit.length > 0) {
					const { uploadBeritaAttachment } = await import('./upload');
					const atts: any[] =
						nextAttachments ??
						((existingBerita as any).attachments || []).map((a: any) => ({
							name: a.name,
							url: a.url,
							type: a.type || 'file',
							source: a.source || 'local',
						}));
					const totalAfterUpload = atts.length + attachmentFilesEdit.length;
					if (totalAfterUpload > 10) {
						return res.status(400).json({
							message: `Maksimal 10 lampiran per berita. Saat ini ada ${totalAfterUpload} lampiran.`,
						});
					}
					for (const f of attachmentFilesEdit) {
						const url = await uploadBeritaAttachment(f, beritaId, tCtxEdit);
						atts.push({
							name: f.originalname,
							url,
							type: f.mimetype || 'file',
							source: 'local' as const,
						});
					}
					nextAttachments = atts;
				}

				if (nextAttachments) {
					if (nextAttachments.length > 10) {
						return res.status(400).json({
							message: `Maksimal 10 lampiran per berita. Saat ini ada ${nextAttachments.length} lampiran.`,
						});
					}
					updates.attachments = nextAttachments;
				}

				// Hapus file local attachment yang tidak lagi direferensikan
				if (nextAttachments) {
					const keptUrls = new Set(
						nextAttachments
							.map((a: any) => String(a.url || ''))
							.filter(Boolean),
					);
					for (const att of (existingBerita as any).attachments || []) {
						if (
							att?.source === 'local' &&
							att?.url &&
							!keptUrls.has(String(att.url))
						) {
							try {
								if (!(await isAttachmentUrlUsedElsewhere(req, String(att.url), { kind: "berita", id: beritaId }))) await deleteFile(String(att.url));
							} catch {
								/* ignore */
							}
						}
					}
				}

				// Update berita
				const updatedBerita = await storage.updateBerita(beritaId, updates);

				if (req.body.relatedGalleryIds !== undefined) {
					await syncBeritaGalleryLinksOnSave(
						resolveModels(req),
						beritaId,
						prevGalleryBerita,
						nextGalleryBerita,
					);
				}

				// Cleanup unused images in berita folder after update
				if (typeof content === 'string') {
					const usedImageUrls = extractImageUrlsFromContent(content);
					const thumbnailUrl = (
						updates.image && updates.image.startsWith('/uploads/')
							? updates.image
							: existingBerita.image || ''
					).toString();
					if (thumbnailUrl && thumbnailUrl.startsWith('/uploads/')) {
						usedImageUrls.push(thumbnailUrl);
					}
					await cleanupBeritaImages(
						beritaId,
						usedImageUrls,
						tenantCtxFromReq(req),
					);
				}

				res.json(updatedBerita);

				// Broadcast notif saat transisi unpublished -> published
				const wasDraft = !(existingBerita as any).published;
				const isNowPublished = published === 'true';
				if (wasDraft && isNowPublished && beritaId) {
					try {
						const user = req.user as UserWithRole;
						const { broadcastNotification } =
							await import('./services/notification-orchestrator');
						const slug = (updatedBerita as any)?.slug || beritaId;
						const thumbImg =
							(updatedBerita as any)?.image ||
							(existingBerita as any)?.image ||
							'';
						const tSlug = tenantCtxFromReq(req).tenantSlug;
						await broadcastNotification(
							'news_published',
							{ userId: String(user._id), name: user.name || user.username },
							{
								title:
									`Berita Baru: ${title || (existingBerita as any).title || ''}`.trim(),
								description: (
									(excerpt || (existingBerita as any).excerpt || '') as string
								).slice(0, 200),
								actionUrl: `/berita/${slug}`,
								entityType: 'berita',
								entityId: beritaId,
								entityTitle: (
									title ||
									(existingBerita as any).title ||
									''
								).trim(),
								image:
									thumbImg && thumbImg !== DEFAULT_BERITA_IMAGE_PATH
										? thumbImg
										: '',
								tag: 'berita',
							},
							{ tenantSlug: tSlug !== 'main' ? tSlug : undefined },
						);
					} catch (notifErr) {
						console.error('News publish broadcast (update) failed:', notifErr);
					}
					try {
						const slugNow = String(
							(updatedBerita as any)?.slug ||
								(existingBerita as any)?.slug ||
								'',
						).trim();
						if (slugNow) {
							await notifyPublicContent({
								source: 'berita',
								slugOrPath: slugNow,
							});
						}
					} catch (indexNowErr) {
						console.error('Public notify (berita update) failed:', indexNowErr);
					}
				}
			} catch (error) {
				sendRouteError(res, error, 'Update berita error');
			}
		},
	);

	app.delete('/api/berita/:id', authenticate, async (req, res) => {
		try {
			const beritaId = req.params.id;

			// Validate beritaId - prevent 'undefined' issues
			if (!beritaId || beritaId === 'undefined') {
				return res.status(400).json({ message: 'Invalid berita ID' });
			}

			// Get existing berita
			const storage = resolveStorage(req);
			const existingBerita = await storage.getBeritaById(beritaId);
			if (!existingBerita) {
				return res.status(404).json({ message: 'Berita not found' });
			}

			const canDelete = await checkBeritaPermission(
				req.user as UserWithRole,
				existingBerita,
				'delete',
				req,
			);

			if (!canDelete) {
				return res.status(403).json({
					message: 'You do not have permission to delete this berita',
				});
			}

			// Delete berita
			await storage.deleteBerita(beritaId);

			// Cleanup entire berita folder (uploads/berita/{beritaId}) including attachments
			const tCtxDel = tenantCtxFromReq(req);
			await cleanupBeritaImages(beritaId, [], tCtxDel);
			try {
				const { deleteBeritaFileTree } = await import('./upload');
				await deleteBeritaFileTree(beritaId, tCtxDel);
			} catch (e) {
				console.warn('deleteBeritaFileTree failed:', e);
			}

			// Also cleanup attached_assets/berita/{beritaId} if exists (legacy/misplaced)
			try {
				const assetsDir = path.join(
					PROJECT_ROOT,
					'attached_assets',
					'berita',
					beritaId,
				);
				if (fs.existsSync(assetsDir)) {
					for (const f of fs.readdirSync(assetsDir)) {
						const p = path.join(assetsDir, f);
						try {
							trashPath(p);
						} catch {}
					}
					try {
						fs.rmdirSync(assetsDir);
					} catch {}
				}
			} catch (cleanupErr) {
				console.warn('Optional cleanup of attached_assets failed:', cleanupErr);
			}

			res.json({ message: 'Berita deleted successfully' });
		} catch (error) {
			console.error('Delete berita error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	// Library routes (publik: hanya published)
	app.get('/api/library', async (req, res) => {
		try {
			const { page, limit, isPaginated } = getPaginationParams(req.query);
			const pubOpts = isPaginated
				? { page, limit, publishedOnly: true as const }
				: { publishedOnly: true as const };
			const allItems = await resolveStorage(req).getAllLibraryItems(pubOpts);

			for (const item of allItems) {
				attachLibraryDisplayFields(item as Record<string, unknown>);
				await enrichLibraryRelations(item, req);
				// Normalisasi untuk item lama tanpa mediaKinds
				const a = item as any;
				if (
					(!a.mediaKinds || a.mediaKinds.length === 0) &&
					a.images?.length > 0
				) {
					a.mediaKinds = a.images.map(() =>
						a.type === 'video' ? 'video' : 'image',
					);
				}
			}

			// Enrich byline multi-owner untuk kartu library.
			try {
				await enrichLibraryWithAuthors(allItems, req);
			} catch (e) {
				console.warn('Failed to enrich library authors:', e);
			}

			if (isPaginated) {
				const total = await resolveStorage(req).getLibraryItemsCount({
					publishedOnly: true,
				});
				return res.json({
					data: allItems,
					meta: {
						page,
						limit,
						total,
						totalPages: Math.ceil(total / limit),
					},
				});
			}
			res.json(allItems);
		} catch (error) {
			console.error('Get library items error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	app.get('/api/library/manage', authenticate, async (req, res) => {
		try {
			const m = resolveModels(req);
			const storage = resolveStorage(req);
			await expirePendingShares(m.PostSharing, m.UserNotification, storage);

			const userId = (req.user as UserWithRole)?._id || '';
			const permissions = await storage.getUserPermissions(String(userId));

			let items: any[];
			if (permissions.includes('library.view_others')) {
				items = await storage.getAllLibraryItems();
			} else if (
				permissions.includes('library.view') ||
				permissions.includes('library.edit') ||
				permissions.includes('library.create')
			) {
				items = await storage.getLibraryItemsByAuthorId(userId);
			} else {
				items = [];
			}

			const now = new Date();
			const sharedAccess = await m.PostSharing.find({
				entityType: 'library',
				targetId: userId,
				status: 'approved',
			}).lean();
			const pendingAccess = await m.PostSharing.find({
				entityType: 'library',
				status: 'pending',
				expiresAt: { $gt: now },
				targetId: userId,
			}).lean();

			const mergeSharedLibrary = async (accessList: typeof sharedAccess, preview = false) => {
				if (accessList.length === 0) return;
				const existingIds = new Set(items.map((i: any) => String(i._id)));
				for (const s of accessList) {
					const eid = String(s.entityId);
					if (!existingIds.has(eid)) {
						const item = await storage.getLibraryItemById(eid);
						if (item) {
							items.push(preview ? pendingSharePreview(item) : item);
							existingIds.add(eid);
						}
					}
				}
			};
			await mergeSharedLibrary(sharedAccess);
			await mergeSharedLibrary(pendingAccess, true);

			const approvedPermissionMap = new Map<string, 'view' | 'edit'>();
			for (const s of sharedAccess) {
				const eid = String(s.entityId);
				const perm = s.permission === 'edit' ? 'edit' : 'view';
				if (!approvedPermissionMap.has(eid) || perm === 'edit') {
					approvedPermissionMap.set(eid, perm);
				}
			}
			const pendingIdSet = new Set(
				(pendingAccess as { entityId: unknown }[]).map((s) =>
					String(s.entityId),
				),
			);
			items = items.map((item: any) => {
				const eid = String(item._id || item.id);
				const sharingPermission = approvedPermissionMap.get(eid);
				const sharingStatus = pendingIdSet.has(eid)
					? 'pending'
					: sharingPermission
						? 'approved'
						: undefined;
				return {
					...item,
					_sharingPermission: sharingPermission,
					_sharingStatus: sharingStatus,
				};
			});

			if (
				items.length === 0 &&
				sharedAccess.length === 0 &&
				pendingAccess.length === 0
			) {
				const hasAnyPerm =
					permissions.includes('library.view') ||
					permissions.includes('library.edit') ||
					permissions.includes('library.create');
				if (!hasAnyPerm) {
					return res.status(403).json({
						message: 'You do not have permission to view library items',
					});
				}
			}

			for (const row of items) {
				attachLibraryDisplayFields(row as Record<string, unknown>);
				await enrichLibraryRelations(row, req);
			}

			try {
				await enrichLibraryWithAuthors(items, req);
			} catch (e) {
				console.warn('enrichLibraryWithAuthors (manage):', e);
			}

			res.json(items);
		} catch (error) {
			console.error('Get library management error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	// Galeri terkait (TF-IDF); hanya galeri published, judul + deskripsi + tag
	app.get('/api/library/:id/related', authenticateOptional, async (req, res) => {
		try {
			const id = String(req.params.id || '');
			if (!/^[a-f0-9]{24}$/i.test(id)) {
				return res.status(404).json({ message: 'Library item not found' });
			}
			const limit = Math.max(1, Math.min(6, parseInt(String(req.query.limit || '3'), 10) || 3));
			const m = resolveModels(req);
			const base: any = await m.Library.findById(id)
				.select('title description fullDescription tags published authorId')
				.lean();
			if (!base || !(await canViewLibraryItem(req.user as UserWithRole | undefined, base, req))) {
				return res.status(404).json({ message: 'Library item not found' });
			}
			const candidates: any[] = await m.Library.find({
				published: true,
				_id: { $ne: id },
			})
				.select('title description tags images mediaKinds type createdAt')
				.sort({ createdAt: -1 })
				.limit(300)
				.lean();
			const { rankRelated, makeExcerpt } = await import('./services/related-content');
			const ranked = rankRelated(
				{ title: base.title, body: `${base.description || ''} ${base.fullDescription || ''}`, tags: base.tags },
				candidates,
				(c) => ({ title: c.title, body: c.description, tags: c.tags }),
				limit,
			);
			res.json(
				ranked.map((c: any) => ({
					_id: String(c._id),
					title: c.title,
					excerpt: makeExcerpt(c.description || ''),
					slug: toUrlSlug(String(c.title || '')),
					type: c.type,
					tags: c.tags || [],
					image: (c.images && c.images[0]) || '',
					mediaKind: (c.mediaKinds && c.mediaKinds[0]) || undefined,
				})),
			);
		} catch (error) {
			console.error('Get related library error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	app.get('/api/library/slug/:slug', authenticateOptional, async (req, res) => {
		try {
			const slug = String(req.params.slug || '').trim();
			if (!slug)
				return res.status(400).json({ message: 'Invalid library slug' });
			const items = await resolveStorage(req).getPublishedLibraryItems();
			const item = (items || []).find(
				(it: any) => toUrlSlug(String(it?.title || '')) === slug,
			);
			if (!item)
				return res.status(404).json({ message: 'Library item not found' });
			attachLibraryDisplayFields(item as unknown as Record<string, unknown>);
			await enrichLibraryWithAuthors([item], req);
			await enrichLibraryRelations(item, req);
			res.json(item);
		} catch (error) {
			console.error('Get library by slug error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	app.get('/api/library/:id', authenticateOptional, async (req, res) => {
		try {
			const itemId = req.params.id;
			const item = await resolveStorage(req).getLibraryItemById(itemId);

			if (!item) {
				return res.status(404).json({ message: 'Library item not found' });
			}

			const user = req.user as UserWithRole | undefined;
			const canView = await canViewLibraryItem(user, item, req);
			if (!canView) {
				return res.status(404).json({ message: 'Library item not found' });
			}

			// Increment viewCount (fire-and-forget, like berita/event)
			try {
				const currentViews =
					typeof (item as any).viewCount === 'number'
						? (item as any).viewCount
						: 0;
				const nextViews = currentViews + 1;
				await resolveStorage(req).updateLibraryItem(itemId, {
					viewCount: nextViews,
				});
				(item as any).viewCount = nextViews;
			} catch (incError) {
				console.warn('Failed to increment library viewCount:', incError);
			}

			attachLibraryDisplayFields(item as Record<string, unknown>);
			await enrichLibraryRelations(item, req);
			// Normalisasi untuk item lama tanpa mediaKinds
			const a = item as any;
			if (
				(!a.mediaKinds || a.mediaKinds.length === 0) &&
				a.images?.length > 0
			) {
				a.mediaKinds = a.images.map(() =>
					a.type === 'video' ? 'video' : 'image',
				);
			}
			try {
				await enrichLibraryWithAuthors([item], req);
				await enrichLibraryRelations(item, req);
			} catch (e) {
				console.warn('Failed to enrich library relations:', e);
			}

			res.json(item);
		} catch (error) {
			console.error('Get library item error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	app.get(
		'/api/library/:libraryId/folder/:folderId/files',
		authenticateOptional,
		async (req, res) => {
			try {
				const { libraryId, folderId } = req.params;
				const storage = resolveStorage(req);
				const { Library } = resolveModels(req);
				const item = await Library.findById(libraryId).lean();
				if (!item)
					return res.status(404).json({ message: 'Library item not found' });

				if (!(await canViewLibraryItem(req.user as UserWithRole | undefined, item, req))) {
					return res.status(404).json({ message: 'Not found' });
				}

				const embeds: { folderId: string; url: string }[] =
					(item as any).gdriveEmbedFolders || [];
				if (!embeds.some((e) => e.folderId === folderId)) {
					return res
						.status(403)
						.json({ message: 'Folder not linked to this library item' });
				}

				const { getFolderContents } = await import('./googleDrive');
				let files;
				try {
					files = await getFolderContents(folderId);
				} catch (driveErr: any) {
					console.error('Get library folder files (Drive API):', driveErr);
					return res.status(503).json({
						message:
							'Layanan Google Drive tidak dapat diakses (kredensial atau kuota). Coba lagi nanti atau buka folder di Drive.',
						folderId,
					});
				}

				const mapped = files.map((f) => ({
					id: f.id,
					name: f.name,
					mimeType: f.mimeType,
					thumbnailLink:
						f.thumbnailLink ||
						`https://drive.google.com/thumbnail?id=${f.id}&sz=w400`,
				}));

				res.json({ files: mapped, folderId });
			} catch (error) {
				console.error('Get library folder files error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	app.post(
		'/api/library',
		authenticate,
		requirePermission('library.create'),
		uploadMiddleware.array('images', 50),
		async (req, res) => {
			try {
				const body = req.body;
				const title = (body.title || '').trim();
				const description = (body.description || '').trim();
				const fullDescription = (body.fullDescription || '').trim();
				let type = (body.type || 'photo') as 'photo' | 'video';
				const published =
					body.published === 'true' ||
					body.published === true ||
					body.published === undefined;
				let activityDate: Date | null = null;
				if (body.activityDate) {
					const d = new Date(body.activityDate);
					if (!Number.isNaN(d.getTime())) activityDate = d;
				}

				const parseGdriveUrlList = (): string[] => {
					const g = body.gdriveUrls;
					if (Array.isArray(g)) return g.map(String).filter((u) => u.trim());
					const out: string[] = [];
					for (const k of Object.keys(body)) {
						const m = k.match(/^gdriveUrls\[(\d+)\]$/);
						if (m) out[Number(m[1])] = body[k];
					}
					const compact = out.filter(Boolean);
					if (compact.length) return compact;
					if (typeof g === 'string' && g.trim()) return [g];
					return [];
				};

				const parseMediaTypeList = (): string[] => {
					const g = body.gdriveMediaTypes;
					if (Array.isArray(g)) return g.map(String);
					const out: string[] = [];
					for (const k of Object.keys(body)) {
						const m = k.match(/^gdriveMediaTypes\[(\d+)\]$/);
						if (m) out[Number(m[1])] = body[k];
					}
					return out.filter(Boolean);
				};

				const parseRelatedIds = (field: string): string[] => {
					const raw = body[field];
					if (!raw) return [];
					if (Array.isArray(raw)) return raw.map(String).filter(Boolean);
					if (typeof raw === 'string') {
						try {
							const j = JSON.parse(raw);
							return Array.isArray(j) ? j.map(String).filter(Boolean) : [];
						} catch {
							return raw
								.split(',')
								.map((s) => s.trim())
								.filter(Boolean);
						}
					}
					return [];
				};

				const relatedEventIds = parseRelatedIds('relatedEventIds');
				const relatedBeritaIds = parseRelatedIds('relatedBeritaIds');
				const embedFoldersOnly =
					body.embedFoldersOnly === 'true' || body.embedFoldersOnly === true;

				const parseTags = (): string[] => {
					const raw = body.tags;
					if (Array.isArray(raw)) return raw.map(String).filter(Boolean);
					if (typeof raw === 'string') {
						try {
							const j = JSON.parse(raw);
							if (Array.isArray(j)) return j.map(String).filter(Boolean);
						} catch {
							/* ignore */
						}
						return raw
							.split(',')
							.map((s: string) => s.trim())
							.filter(Boolean);
					}
					return [];
				};
				const tags = parseTags();

				if (!title) {
					return res.status(400).json({ message: 'Title is required' });
				}

				const authorId = (req.user as UserWithRole)?._id;

				if (!authorId) {
					return res.status(401).json({ message: 'Authentication required' });
				}

				const gdriveUrls = parseGdriveUrlList();
				const gdriveMediaTypes = parseMediaTypeList();

				let imageUrls: string[] = [];
				let imageSources: string[] = [];
				let gdriveFileIds: string[] = [];
				let mediaKinds: ('image' | 'video')[] = [];
				const gdriveEmbedFolders: { folderId: string; url: string }[] = [];
				const folderCardPlaceholder =
					'data:image/svg+xml,' +
					encodeURIComponent(
						'<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect fill="#e2e8f0" width="100%" height="100%"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#64748b" font-family="system-ui" font-size="14">Google Drive folder</text></svg>',
					);

				if (gdriveUrls.length > 0) {
					const {
						extractFileId,
						checkAccessibility,
						isValidGoogleDriveUrl,
						getFolderMediaForLibrary,
						isFolderUrl,
						resolveLibrarySlotMediaKindFromDrive,
					} = await import('./googleDrive');

					for (let i = 0; i < gdriveUrls.length; i++) {
						const url = gdriveUrls[i];
						if (!url || url.trim() === '') continue;

						if (!isValidGoogleDriveUrl(url)) {
							return res
								.status(400)
								.json({ message: `Invalid Google Drive URL format: ${url}` });
						}

						const fileId = extractFileId(url);
						if (!fileId) {
							return res.status(400).json({
								message: `Could not extract file ID from Google Drive URL: ${url}`,
							});
						}

						const accessible = await checkAccessibility(fileId);
						if (!accessible) {
							return res.status(400).json({
								message: `Google Drive file is private and cannot be accessed: ${url}`,
							});
						}

						const isFolder = isFolderUrl(url);
						if (isFolder) {
							if (embedFoldersOnly) {
								gdriveEmbedFolders.push({
									folderId: fileId,
									url: url.trim(),
								});
								imageUrls.push(folderCardPlaceholder);
								imageSources.push('gdrive');
								gdriveFileIds.push(fileId);
								mediaKinds.push('image');
							} else {
								try {
									const folderFiles = await getFolderMediaForLibrary(fileId);
									for (const file of folderFiles) {
										imageUrls.push(file.url);
										imageSources.push('gdrive');
										gdriveFileIds.push(file.id);
										mediaKinds.push(file.type);
									}
								} catch (folderError) {
									console.error('Error processing folder:', folderError);
									imageUrls.push(url);
									imageSources.push('gdrive');
									gdriveFileIds.push(fileId);
									mediaKinds.push('image');
								}
							}
						} else {
							imageUrls.push(url);
							imageSources.push('gdrive');
							gdriveFileIds.push(fileId);
							const hint = gdriveMediaTypes[i];
							const slotKind = await resolveLibrarySlotMediaKindFromDrive(
								fileId,
								hint,
								type,
							);
							mediaKinds.push(slotKind);
						}
					}
				}

				const files = req.files as Express.Multer.File[];
				if (files && files.length > 0) {
					const tCtx = tenantCtxFromReq(req);
					const uploadedUrls = await Promise.all(
						files.map((file) =>
							uploadHandler(file, true, 'general', undefined, undefined, tCtx),
						),
					);

					for (let i = 0; i < uploadedUrls.length; i++) {
						const file = files[i];
						imageUrls.push(uploadedUrls[i]);
						imageSources.push('local');
						gdriveFileIds.push('');
						const isVid = (file.mimetype || '').startsWith('video/');
						mediaKinds.push(isVid ? 'video' : 'image');
					}
				}

				if (imageUrls.length === 0) {
					return res.status(400).json({
						message:
							'At least one media item is required (upload or Google Drive link)',
					});
				}

				while (mediaKinds.length < imageUrls.length) {
					mediaKinds.push('image');
				}
				if (mediaKinds.length > imageUrls.length) {
					mediaKinds = mediaKinds.slice(0, imageUrls.length);
				}

				const anyVideo = mediaKinds.some((k) => k === 'video');
				const allVideo = mediaKinds.every((k) => k === 'video');
				type = allVideo ? 'video' : anyVideo ? 'photo' : type;

				const models = resolveModels(req);
				const newItem = await resolveStorage(req).createLibraryItem({
					title,
					description,
					fullDescription,
					images: imageUrls,
					imageSources,
					gdriveFileIds,
					mediaKinds,
					gdriveEmbedFolders,
					type,
					published,
					activityDate: activityDate || undefined,
					relatedEventIds,
					relatedBeritaIds,
					authorId,
					tags,
				});

				const nid = String((newItem as any)._id || (newItem as any).id);
				await syncLibraryLinksOnSave(
					models,
					nid,
					{ relatedEventIds: [], relatedBeritaIds: [] },
					{ relatedEventIds, relatedBeritaIds },
				);

				attachLibraryDisplayFields(newItem as Record<string, unknown>);
				res.status(201).json(newItem);

				if (published) {
					try {
						const libSlug = toUrlSlug(String(title || ''));
						if (libSlug) {
							await notifyPublicContent({
								source: 'library',
								slugOrPath: libSlug,
							});
						}
					} catch (indexNowErr) {
						console.error(
							'Public notify (library create) failed:',
							indexNowErr,
						);
					}
				}
			} catch (error) {
				sendRouteError(res, error, 'Create library item error');
			}
		},
	);

	app.put(
		'/api/library/:id',
		authenticate,
		uploadMiddleware.array('images', 50),
		async (req, res) => {
			try {
				const itemId = req.params.id;
				const body = req.body;

				const storage = resolveStorage(req);
				const existingItem = await storage.getLibraryItemById(itemId);
				if (!existingItem) {
					return res.status(404).json({ message: 'Library item not found' });
				}

				const canEdit = await checkLibraryPermission(
					req.user as UserWithRole,
					existingItem,
					'edit',
					req,
				);

				if (!canEdit) {
					return res
						.status(403)
						.json({ message: 'You do not have permission to edit this item' });
				}

				const parseGdriveUrlList = (): string[] => {
					const g = body.gdriveUrls;
					if (Array.isArray(g)) return g.map(String).filter((u) => u.trim());
					const out: string[] = [];
					for (const k of Object.keys(body)) {
						const m = k.match(/^gdriveUrls\[(\d+)\]$/);
						if (m) out[Number(m[1])] = body[k];
					}
					const compact = out.filter(Boolean);
					if (compact.length) return compact;
					if (typeof g === 'string' && g.trim()) return [g];
					return [];
				};

				const parseMediaTypeList = (): string[] => {
					const g = body.gdriveMediaTypes;
					if (Array.isArray(g)) return g.map(String);
					const out: string[] = [];
					for (const k of Object.keys(body)) {
						const m = k.match(/^gdriveMediaTypes\[(\d+)\]$/);
						if (m) out[Number(m[1])] = body[k];
					}
					return out.filter(Boolean);
				};

				const parseRelatedIds = (field: string): string[] => {
					const raw = body[field];
					if (raw === undefined) return [];
					if (Array.isArray(raw)) return raw.map(String).filter(Boolean);
					if (typeof raw === 'string') {
						try {
							const j = JSON.parse(raw);
							return Array.isArray(j) ? j.map(String).filter(Boolean) : [];
						} catch {
							return raw
								.split(',')
								.map((s) => s.trim())
								.filter(Boolean);
						}
					}
					return [];
				};

				const title = (body.title ?? (existingItem as any).title ?? '').trim();
				const description = (
					body.description ??
					(existingItem as any).description ??
					''
				).trim();
				const fullDescription = (
					body.fullDescription ??
					(existingItem as any).fullDescription ??
					''
				).trim();
				let type = (body.type || (existingItem as any).type || 'photo') as
					| 'photo'
					| 'video';
				const published =
					body.published !== undefined
						? body.published === 'true' || body.published === true
						: (existingItem as any).published !== false;
				let activityDate: Date | undefined | null =
					(existingItem as any).activityDate ?? null;
				if (body.activityDate !== undefined && body.activityDate !== '') {
					const d = new Date(body.activityDate);
					if (!Number.isNaN(d.getTime())) activityDate = d;
				}

				const relatedEventIds = parseRelatedIds('relatedEventIds');
				const relatedBeritaIds = parseRelatedIds('relatedBeritaIds');
				const hasRelE =
					body.relatedEventIds !== undefined && body.relatedEventIds !== '';
				const hasRelB =
					body.relatedBeritaIds !== undefined && body.relatedBeritaIds !== '';
				const embedFoldersOnly =
					body.embedFoldersOnly === 'true' || body.embedFoldersOnly === true;

				const parseTags = (): string[] => {
					const raw = body.tags;
					if (Array.isArray(raw)) return raw.map(String).filter(Boolean);
					if (typeof raw === 'string') {
						try {
							const j = JSON.parse(raw);
							if (Array.isArray(j)) return j.map(String).filter(Boolean);
						} catch {
							/* ignore */
						}
						return raw
							.split(',')
							.map((s: string) => s.trim())
							.filter(Boolean);
					}
					return [];
				};

				if (!title) {
					return res.status(400).json({ message: 'Title is required' });
				}

				const updates: any = {
					title,
					description,
					fullDescription,
					type,
					published,
					updatedAt: new Date(),
				};
				if (body.activityDate !== undefined) {
					updates.activityDate = activityDate;
				}
				if (hasRelE) updates.relatedEventIds = relatedEventIds;
				if (hasRelB) updates.relatedBeritaIds = relatedBeritaIds;
				if (body.tags !== undefined) {
					updates.tags = parseTags();
				}

				const gdriveUrls = parseGdriveUrlList();
				const gdriveMediaTypes = parseMediaTypeList();

				let imageUrls: string[] = [];
				let imageSources: string[] = [];
				let gdriveFileIds: string[] = [];
				let mediaKinds: ('image' | 'video')[] = [];
				const gdriveEmbedFolders: { folderId: string; url: string }[] = [];
				const folderCardPlaceholderPut =
					'data:image/svg+xml,' +
					encodeURIComponent(
						'<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect fill="#e2e8f0" width="100%" height="100%"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#64748b" font-family="system-ui" font-size="14">Google Drive folder</text></svg>',
					);

				if (gdriveUrls.length > 0) {
					const {
						extractFileId,
						checkAccessibility,
						isValidGoogleDriveUrl,
						getFolderMediaForLibrary,
						isFolderUrl,
						resolveLibrarySlotMediaKindFromDrive,
					} = await import('./googleDrive');

					for (let i = 0; i < gdriveUrls.length; i++) {
						const url = gdriveUrls[i];
						if (!url || url.trim() === '') continue;

						if (!isValidGoogleDriveUrl(url)) {
							return res
								.status(400)
								.json({ message: `Invalid Google Drive URL format: ${url}` });
						}

						const fileId = extractFileId(url);
						if (!fileId) {
							return res.status(400).json({
								message: `Could not extract file ID from Google Drive URL: ${url}`,
							});
						}

						try {
							const accessible = await checkAccessibility(fileId);
							if (!accessible) {
								console.warn(`File may be temporarily inaccessible: ${url}`);
							}
						} catch (error) {
							console.warn(
								'Accessibility check failed, continuing anyway:',
								error,
							);
						}

						const isFolder = isFolderUrl(url);
						if (isFolder) {
							if (embedFoldersOnly) {
								gdriveEmbedFolders.push({
									folderId: fileId,
									url: url.trim(),
								});
								imageUrls.push(folderCardPlaceholderPut);
								imageSources.push('gdrive');
								gdriveFileIds.push(fileId);
								mediaKinds.push('image');
							} else {
								try {
									const folderFiles = await getFolderMediaForLibrary(fileId);
									for (const file of folderFiles) {
										imageUrls.push(file.url);
										imageSources.push('gdrive');
										gdriveFileIds.push(file.id);
										mediaKinds.push(file.type);
									}
								} catch (folderError) {
									console.error('Error processing folder:', folderError);
									imageUrls.push(url);
									imageSources.push('gdrive');
									gdriveFileIds.push(fileId);
									mediaKinds.push('image');
								}
							}
						} else {
							imageUrls.push(url);
							imageSources.push('gdrive');
							gdriveFileIds.push(fileId);
							const hint = gdriveMediaTypes[i];
							const slotKind = await resolveLibrarySlotMediaKindFromDrive(
								fileId,
								hint,
								type,
							);
							mediaKinds.push(slotKind);
						}
					}
				}

				const files = req.files as Express.Multer.File[];
				if (files && files.length > 0) {
					const tCtx = tenantCtxFromReq(req);
					const uploadedUrls = await Promise.all(
						files.map((file) =>
							uploadHandler(file, true, 'general', undefined, undefined, tCtx),
						),
					);

					for (let i = 0; i < uploadedUrls.length; i++) {
						const file = files[i];
						imageUrls.push(uploadedUrls[i]);
						imageSources.push('local');
						gdriveFileIds.push('');
						const isVid = (file.mimetype || '').startsWith('video/');
						mediaKinds.push(isVid ? 'video' : 'image');
					}
				}

				if (imageUrls.length > 0) {
					while (mediaKinds.length < imageUrls.length) {
						mediaKinds.push('image');
					}
					if (mediaKinds.length > imageUrls.length) {
						mediaKinds = mediaKinds.slice(0, imageUrls.length);
					}
					const anyVideo = mediaKinds.some((k) => k === 'video');
					const allVideo = mediaKinds.every((k) => k === 'video');
					updates.type = allVideo ? 'video' : anyVideo ? 'photo' : type;
					updates.images = imageUrls;
					updates.imageSources = imageSources;
					updates.gdriveFileIds = gdriveFileIds;
					updates.mediaKinds = mediaKinds;
					updates.gdriveEmbedFolders = gdriveEmbedFolders;
				} else if (
					(existingItem as any).images &&
					(existingItem as any).images.length > 0
				) {
					updates.images = (existingItem as any).images;
					updates.imageSources =
						(existingItem as any).imageSources ||
						(existingItem as any).images.map(() => 'local');
					updates.gdriveFileIds =
						(existingItem as any).gdriveFileIds ||
						(existingItem as any).images.map(() => '');
					updates.mediaKinds =
						(existingItem as any).mediaKinds ||
						(existingItem as any).images.map(() => 'image');
					updates.gdriveEmbedFolders =
						(existingItem as any).gdriveEmbedFolders || [];
				} else {
					return res.status(400).json({
						message: 'At least one media item is required',
					});
				}

				const updatedItem = await storage.updateLibraryItem(itemId, updates);

				const models = resolveModels(req);
				const prevE = ((existingItem as any).relatedEventIds || []).map(
					(x: any) => String(x),
				);
				const prevB = ((existingItem as any).relatedBeritaIds || []).map(
					(x: any) => String(x),
				);
				const nextE = hasRelE ? relatedEventIds : prevE;
				const nextB = hasRelB ? relatedBeritaIds : prevB;
				await syncLibraryLinksOnSave(
					models,
					String(itemId),
					{ relatedEventIds: prevE, relatedBeritaIds: prevB },
					{ relatedEventIds: nextE, relatedBeritaIds: nextB },
				);

				attachLibraryDisplayFields(
					(updatedItem || {}) as Record<string, unknown>,
				);
				res.json(updatedItem);

				try {
					const isNowPublished = (updatedItem as any)?.published !== false;
					if (isNowPublished) {
						const libSlug = toUrlSlug(
							String((updatedItem as any)?.title || title || ''),
						);
						if (libSlug) {
							await notifyPublicContent({
								source: 'library',
								slugOrPath: libSlug,
							});
						}
					}
				} catch (indexNowErr) {
					console.error('Public notify (library update) failed:', indexNowErr);
				}
			} catch (error) {
				console.error('Update library item error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	app.delete('/api/library/:id', authenticate, async (req, res) => {
		try {
			const itemId = req.params.id;

			// Validate itemId - prevent 'undefined' issues
			if (!itemId || itemId === 'undefined') {
				return res.status(400).json({ message: 'Invalid library item ID' });
			}

			// Get existing item
			const storage = resolveStorage(req);
			const existingItem = await storage.getLibraryItemById(itemId);
			if (!existingItem) {
				return res.status(404).json({ message: 'Library item not found' });
			}

			const canDelete = await checkLibraryPermission(
				req.user as UserWithRole,
				existingItem,
				'delete',
				req,
			);

			if (!canDelete) {
				return res
					.status(403)
					.json({ message: 'You do not have permission to delete this item' });
			}

			const models = resolveModels(req);
			await removeLibraryFromAllRelations(models, itemId);
			await storage.deleteLibraryItem(itemId);

			res.json({ message: 'Library item deleted successfully' });
		} catch (error) {
			console.error('Delete library item error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	// Organization routes
	app.get('/api/organization/periods', async (req, res) => {
		try {
			const periods = await resolveStorage(req).getOrganizationPeriods();
			res.json(periods);
		} catch (error) {
			console.error('Get organization periods error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	app.post(
		'/api/organization/periods',
		authenticate,
		requirePermission('organization.manage_periods'),
		async (req, res) => {
			try {
				const storage = resolveStorage(req);
				const { period } = req.body;

				if (!period || !isValidPeriodRange(period)) {
					return res.status(400).json({
						message:
							'Invalid period format. Please use sequential YYYY-YYYY format (e.g., 2025-2026)',
					});
				}

				// Check if period already exists
				const existingPeriods = await storage.getOrganizationPeriods();
				if (existingPeriods.includes(period)) {
					return res.status(400).json({
						message: `Period "${period}" already exists`,
					});
				}

				// Create period in dedicated collection
				await storage.createOrganizationPeriod(period);

				res
					.status(201)
					.json({ message: `Period "${period}" created successfully` });
			} catch (error) {
				console.error('Create organization period error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	app.delete(
		'/api/organization/periods/:period',
		authenticate,
		requirePermission('organization.manage_periods'),
		async (req, res) => {
			try {
				const storage = resolveStorage(req);
				const period = decodeURIComponent(req.params.period);

				const membersInPeriod =
					await storage.getOrganizationMembersByPeriod(period);
				for (const m of membersInPeriod) {
					const url = (m as any).imageUrl;
					if (url && typeof url === 'string') {
						try {
							await deleteFile(url);
						} catch (e) {
							console.warn('delete period: hapus file anggota', url, e);
						}
					}
				}

				await storage.deleteOrganizationMembersByPeriod(period);
				await storage.deletePositionsForPeriod(period);
				await storage.deleteDivisionsForPeriod(period);
				await storage.deleteOrganizationPeriod(period);

				res.json({
					message: `Periode "${period}" beserta anggota, jabatan, divisi, dan berkas lokal terkait telah dihapus.`,
				});
			} catch (error) {
				console.error('Delete organization period error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	// Position management endpoints
	app.get('/api/organization/positions/:period', async (req, res) => {
		try {
			const { period } = req.params;
			const positions = await resolveStorage(req).getPositionsByPeriod(period);
			res.json(positions);
		} catch (error) {
			console.error('Get positions error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	app.get('/api/organization/positions', async (req, res) => {
		try {
			const positions = await resolveStorage(req).getAllPositions();
			res.json(positions);
		} catch (error) {
			console.error('Get all positions error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	app.post(
		'/api/organization/positions',
		authenticate,
		requirePermission('organization.manage_positions'),
		async (req, res) => {
			try {
				const storage = resolveStorage(req);
				const { period, positions } = req.body;
				if (!period || !isValidPeriodRange(String(period))) {
					return res.status(400).json({
						message: 'Periode tidak valid. Gunakan format YYYY-YYYY berurutan.',
					});
				}
				const periods = await storage.getOrganizationPeriods();
				if (!periods.includes(period)) {
					return res.status(400).json({
						message: 'Periode belum tersedia. Buat periode terlebih dahulu.',
					});
				}
				const divisions = await storage.getAllDivisions(period);
				if (!divisions.length) {
					return res.status(400).json({
						message:
							'Divisi belum tersedia di periode ini. Buat divisi terlebih dahulu.',
					});
				}
				const result = await storage.createPositionsForPeriod(
					period,
					positions,
				);
				res.status(201).json(result);
			} catch (error) {
				console.error('Create positions error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	app.post(
		'/api/organization/positions/copy',
		authenticate,
		requirePermission('organization.manage_positions'),
		async (req, res) => {
			try {
				const storage = resolveStorage(req);
				const { sourcePeriod, targetPeriod } = req.body || {};
				if (!isValidPeriodRange(String(sourcePeriod)) || !isValidPeriodRange(String(targetPeriod))) {
					return res.status(400).json({ message: 'sourcePeriod dan targetPeriod wajib format YYYY-YYYY berurutan.' });
				}
				const result = await storage.copyPositionsFromPeriod(
					sourcePeriod,
					targetPeriod,
				);
				res.status(201).json(result);
			} catch (error) {
				if (/No positions found/.test((error as Error)?.message || '')) return res.status(404).json({ message: 'Periode sumber belum punya jabatan.' });
				console.error('Copy positions error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	app.post(
		'/api/organization/structure/copy',
		authenticate,
		requirePermission('organization.manage_positions'),
		async (req, res) => {
			try {
				const storage = resolveStorage(req);
				const { sourcePeriod, targetPeriod, overwrite } = req.body || {};
				if (
					typeof sourcePeriod !== 'string' ||
					typeof targetPeriod !== 'string' ||
					!isValidPeriodRange(sourcePeriod) ||
					!isValidPeriodRange(targetPeriod)
				) {
					return res.status(400).json({
						message:
							'sourcePeriod dan targetPeriod wajib format YYYY-YYYY berurutan.',
					});
				}
				const periods = await storage.getOrganizationPeriods();
				if (
					!periods.includes(sourcePeriod) ||
					!periods.includes(targetPeriod)
				) {
					return res.status(400).json({
						message: 'Periode sumber/tujuan harus sudah tersedia.',
					});
				}

				const existingPositions =
					await storage.getPositionsByPeriod(targetPeriod);
				const existingDivisions = await storage.getAllDivisions(targetPeriod);
				const hasExistingStructure =
					(Array.isArray(existingPositions) && existingPositions.length > 0) ||
					(Array.isArray(existingDivisions) && existingDivisions.length > 0);

				if (hasExistingStructure && !overwrite) {
					return res.status(409).json({
						message:
							'STRUCTURE_EXISTS: Periode tujuan sudah punya divisi/jabatan. Konfirmasi overwrite untuk menggantinya.',
					});
				}

				if (hasExistingStructure && overwrite) {
					await storage.deletePositionsForPeriod(targetPeriod);
					await storage.deleteDivisionsForPeriod(targetPeriod);
				}

				await storage.copyPositionsFromPeriod(sourcePeriod, targetPeriod);
				await storage.copyDivisionsFromPeriod(sourcePeriod, targetPeriod);
				res.status(201).json({
					message: 'Divisi dan jabatan berhasil disalin ke periode tujuan.',
				});
			} catch (error: any) {
				console.error('Copy structure error:', error);
				const msg = String(error?.message || 'Internal server error');
				if (msg.includes('E11000') && msg.includes('name')) {
					return res.status(500).json({
						message:
							'Database masih memakai index unik lama untuk nama divisi sehingga nama yang sama tidak bisa dipakai lintas periode. Mohon hubungi admin untuk migrasi index database (drop index name_1).',
					});
				}
				res.status(500).json({ message: msg });
			}
		},
	);

	app.delete(
		'/api/organization/positions/:period',
		authenticate,
		requirePermission('organization.manage_positions'),
		async (req, res) => {
			try {
				const storage = resolveStorage(req);
				const { period } = req.params;
				await storage.deletePositionsForPeriod(period);
				res.status(204).send();
			} catch (error) {
				console.error('Delete positions error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	app.get('/api/organization/members', async (req, res) => {
		try {
			const storage = resolveStorage(req);
			const { period } = req.query;
			const { page, limit, isPaginated } = getPaginationParams(req.query);

			if (!period) {
				// Get latest period if not specified
				const periods = await resolveStorage(req).getOrganizationPeriods();
				const latestPeriod = periods.length > 0 ? periods[0] : null;

				if (!latestPeriod) {
					return res.json([]);
				}

				const members = await storage.getOrganizationMembersByPeriod(
					latestPeriod,
					isPaginated ? { page, limit } : undefined,
				);
				if (isPaginated) {
					const allMembers =
						await storage.getOrganizationMembersByPeriod(latestPeriod);
					return res.json({
						data: members,
						meta: {
							page,
							limit,
							total: allMembers.length,
							totalPages: Math.ceil(allMembers.length / limit),
						},
					});
				}
				return res.json(members);
			}

			const members = await storage.getOrganizationMembersByPeriod(
				period as string,
				isPaginated ? { page, limit } : undefined,
			);
			if (isPaginated) {
				const allMembers = await storage.getOrganizationMembersByPeriod(
					period as string,
				);
				return res.json({
					data: members,
					meta: {
						page,
						limit,
						total: allMembers.length,
						totalPages: Math.ceil(allMembers.length / limit),
					},
				});
			}
			res.json(members);
		} catch (error) {
			console.error('Get organization members error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	app.get('/api/organization/members/:id', async (req, res) => {
		try {
			const storage = resolveStorage(req);
			const memberId = req.params.id;
			const member = await storage.getOrganizationMemberById(memberId);

			if (!member) {
				return res
					.status(404)
					.json({ message: 'Organization member not found' });
			}

			res.json(member);
		} catch (error) {
			console.error('Get organization member error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	app.post(
		'/api/organization/structure-auto-fill',
		authenticate,
		requirePermission('organization.manage_members'),
		uploadMiddleware.single('document'),
		async (req, res) => {
			try {
				const storage = resolveStorage(req);
				if (!req.file?.buffer) {
					return res.status(400).json({
						message:
							'File dokumen diperlukan (gambar, PDF, atau Word .doc/.docx).',
					});
				}
				const periodHint = (req.body.period || '').toString().trim();
				let members: { id: string; name: string }[] | undefined;
				let positions: { name: string; order?: number }[] | undefined;
				const membersRaw = req.body.members;
				const positionsRaw = req.body.positions;
				if (membersRaw != null && String(membersRaw).trim() !== '') {
					try {
						members = JSON.parse(membersRaw as string) as {
							id: string;
							name: string;
						}[];
					} catch {
						return res.status(400).json({
							message: 'Field members harus berupa JSON array valid.',
						});
					}
					if (!Array.isArray(members)) {
						return res.status(400).json({
							message: 'members harus berupa array.',
						});
					}
				}
				if (positionsRaw != null && String(positionsRaw).trim() !== '') {
					try {
						positions = JSON.parse(positionsRaw as string) as {
							name: string;
							order?: number;
						}[];
					} catch {
						return res.status(400).json({
							message: 'Field positions harus berupa JSON array valid.',
						});
					}
					if (!Array.isArray(positions)) {
						return res.status(400).json({
							message: 'positions harus berupa array.',
						});
					}
				}

				const result = await previewOrganizationStructureAutoFill({
					file: req.file,
					periodHint: periodHint || undefined,
					members,
					positions,
					storage,
				});
				res.json(result);
			} catch (error: any) {
				console.error('Organization structure auto-fill error:', error);
				const msg =
					typeof error?.message === 'string'
						? error.message
						: 'Gagal memproses dokumen.';
				res.status(500).json({ message: msg });
			}
		},
	);

	app.post(
		'/api/organization/structure-auto-fill/apply',
		authenticate,
		requirePermission('organization.manage_members'),
		async (req, res) => {
			try {
				const storage = resolveStorage(req);
				const previewData = req.body?.previewData;
				const answers =
					req.body?.answers && typeof req.body.answers === 'object'
						? (req.body.answers as Record<string, unknown>)
						: {};
				if (!previewData || typeof previewData !== 'object' || previewData.version !== 1) {
					return res.status(400).json({
						message: 'Field previewData wajib (hasil pratinjau sebelumnya).',
					});
				}
				const result = await applyOrganizationStructureAutoFill({
					previewData,
					answers,
					storage,
				});
				res.json(result);
			} catch (error: any) {
				console.error('Organization structure auto-fill apply error:', error);
				const msg =
					typeof error?.message === 'string'
						? error.message
						: 'Gagal menerapkan struktur.';
				res.status(500).json({ message: msg });
			}
		},
	);

	app.post(
		'/api/organization/members',
		authenticate,
		requirePermission('organization.manage_members'),
		uploadMiddleware.single('image'),
		async (req, res) => {
			try {
				const storage = resolveStorage(req);
				const { name, position, period } = req.body;
				const gdriveUrl = (req.body.gdriveUrl || '').toString();
				if (!name || !position || !period) {
					return res.status(400).json({
						message: 'name, position, dan period wajib diisi.',
					});
				}
				if (!isValidPeriodRange(String(period))) {
					return res.status(400).json({
						message: 'Periode tidak valid. Gunakan format YYYY-YYYY berurutan.',
					});
				}
				const periods = await storage.getOrganizationPeriods();
				if (!periods.includes(period)) {
					return res.status(400).json({
						message: 'Periode belum ada. Buat periode terlebih dahulu.',
					});
				}
				const divisions = await storage.getAllDivisions(period);
				if (!divisions.length) {
					return res.status(400).json({
						message:
							'Divisi belum tersedia pada periode ini. Buat divisi terlebih dahulu.',
					});
				}
				const positions = await storage.getPositionsByPeriod(period);
				const allowed = Array.isArray(positions)
					? positions.map((p: any) => p.name)
					: [];
				if (!allowed.includes(position)) {
					return res.status(400).json({
						message:
							'Jabatan tidak valid untuk periode ini. Buat/pilih jabatan yang tersedia.',
					});
				}

				// Determine image source: prefer valid gdriveUrl, else uploaded file, else default
				let imageUrl = DEFAULT_MEMBER_IMAGE_PATH;

				if (gdriveUrl && gdriveUrl.trim() !== '') {
					const { extractFileId, checkAccessibility, isValidGoogleDriveUrl } =
						await import('./googleDrive');

					if (!isValidGoogleDriveUrl(gdriveUrl)) {
						return res
							.status(400)
							.json({ message: 'Invalid Google Drive URL format' });
					}

					const fileId = extractFileId(gdriveUrl);
					if (!fileId) {
						return res.status(400).json({
							message: 'Could not extract file ID from Google Drive URL',
						});
					}

					const accessible = await checkAccessibility(fileId);
					if (!accessible) {
						return res.status(400).json({
							message:
								'Google Drive file is private and cannot be accessed by the server',
						});
					}

					imageUrl = gdriveUrl;
				} else if (req.file) {
					// Process the uploaded image with WebP conversion and compression
					imageUrl = await uploadOrganizationMemberImage(
						req.file,
						undefined,
						tenantCtxFromReq(req),
					);
				}

				// Create organization member
				const newMember = await storage.createOrganizationMember({
					name,
					position,
					period,
					imageUrl,
				});

				res.status(201).json(newMember);
			} catch (error) {
				console.error('Create organization member error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	app.put(
		'/api/organization/members/:id',
		authenticate,
		requirePermission('organization.manage_members'),
		uploadMiddleware.single('image'),
		async (req, res) => {
			try {
				const storage = resolveStorage(req);
				const memberId = req.params.id;
				const { name, position, period } = req.body;
				const gdriveUrl = (req.body.gdriveUrl || '').toString();
				if (!name || !position || !period) {
					return res.status(400).json({
						message: 'name, position, dan period wajib diisi.',
					});
				}
				if (!isValidPeriodRange(String(period))) {
					return res.status(400).json({
						message: 'Periode tidak valid. Gunakan format YYYY-YYYY berurutan.',
					});
				}
				const periods = await storage.getOrganizationPeriods();
				if (!periods.includes(period)) {
					return res.status(400).json({
						message: 'Periode belum ada. Buat periode terlebih dahulu.',
					});
				}
				const divisions = await storage.getAllDivisions(period);
				if (!divisions.length) {
					return res.status(400).json({
						message:
							'Divisi belum tersedia pada periode ini. Buat divisi terlebih dahulu.',
					});
				}
				const positions = await storage.getPositionsByPeriod(period);
				const allowed = Array.isArray(positions)
					? positions.map((p: any) => p.name)
					: [];
				if (!allowed.includes(position)) {
					return res.status(400).json({
						message:
							'Jabatan tidak valid untuk periode ini. Buat/pilih jabatan yang tersedia.',
					});
				}

				// Get existing member
				const existingMember =
					await storage.getOrganizationMemberById(memberId);
				if (!existingMember) {
					return res
						.status(404)
						.json({ message: 'Organization member not found' });
				}

				// Process updates
				const updates: any = {
					name,
					position,
					period,
					updatedAt: new Date(),
				};

				// Track old image for cleanup
				let oldImageUrl: string | null = null;
				const currentImageUrl = existingMember.imageUrl;

				// Only cleanup if it's a local server file (not GDrive or default)
				if (
					currentImageUrl &&
					!currentImageUrl.includes('drive.google.com') &&
					!isProtectedDefaultImageUrl(currentImageUrl) &&
					(currentImageUrl.startsWith('/uploads/') ||
						currentImageUrl.startsWith('/attached_assets/'))
				) {
					oldImageUrl = currentImageUrl;
				}

				// Prefer Google Drive URL if provided and valid; otherwise process uploaded image
				if (gdriveUrl && gdriveUrl.trim() !== '') {
					const { extractFileId, checkAccessibility, isValidGoogleDriveUrl } =
						await import('./googleDrive');

					if (!isValidGoogleDriveUrl(gdriveUrl)) {
						return res
							.status(400)
							.json({ message: 'Invalid Google Drive URL format' });
					}

					const fileId = extractFileId(gdriveUrl);
					if (!fileId) {
						return res.status(400).json({
							message: 'Could not extract file ID from Google Drive URL',
						});
					}

					try {
						const accessible = await checkAccessibility(fileId);
						if (!accessible) {
							console.warn('GDrive file may be inaccessible during update');
						}
					} catch (e) {
						console.warn(
							'GDrive accessibility check failed, continuing update',
						);
					}

					updates.imageUrl = gdriveUrl;
				} else if (req.file) {
					// Process the uploaded image with WebP conversion, compression and cleanup of old file
					const imageUrl = await uploadOrganizationMemberImage(
						req.file,
						oldImageUrl || undefined,
						tenantCtxFromReq(req),
					);
					updates.imageUrl = imageUrl;
					oldImageUrl = null; // uploadOrganizationMemberImage already handled cleanup
				}

				// Manual cleanup of old image if switching to GDrive
				if (oldImageUrl && gdriveUrl && gdriveUrl.trim() !== '') {
					try {
						await deleteFile(oldImageUrl);
					} catch (cleanupError) {
						console.warn('Failed to cleanup old image file:', cleanupError);
					}
				}

				// Update organization member
				const updatedMember = await storage.updateOrganizationMember(
					memberId,
					updates,
				);

				res.json(updatedMember);
			} catch (error) {
				console.error('Update organization member error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	app.delete(
		'/api/organization/members/:id',
		authenticate,
		requirePermission('organization.manage_members'),
		async (req, res) => {
			try {
				const storage = resolveStorage(req);
				const memberId = req.params.id;

				// Validate memberId - prevent 'undefined' issues
				if (!memberId || memberId === 'undefined') {
					return res
						.status(400)
						.json({ message: 'Invalid organization member ID' });
				}

				// Check if member exists
				const existingMember =
					await storage.getOrganizationMemberById(memberId);
				if (!existingMember) {
					return res
						.status(404)
						.json({ message: 'Organization member not found' });
				}

				// Cleanup member's image file if it's a local server file
				if (
					existingMember.imageUrl &&
					!existingMember.imageUrl.includes('drive.google.com') &&
					!isProtectedDefaultImageUrl(existingMember.imageUrl) &&
					(existingMember.imageUrl.startsWith('/uploads/') ||
						existingMember.imageUrl.startsWith('/attached_assets/'))
				) {
					try {
						await deleteFile(existingMember.imageUrl);
					} catch (cleanupError) {
						console.warn('Failed to cleanup member image file:', cleanupError);
					}
				}

				// Delete organization member
				await storage.deleteOrganizationMember(memberId);

				res.json({ message: 'Organization member deleted successfully' });
			} catch (error) {
				console.error('Delete organization member error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	app.get('/api/info', async (req, res) => {
		if (!req.isTenantRequest || !req.tenantSlug) {
			return res.json({
				slug: null,
				name: 'Himatif Encoder',
				isTenant: false,
			});
		}
		return res.json({
			slug: req.tenantSlug,
			name: req.tenantName || req.tenantSlug,
			isTenant: true,
		});
	});

	// Settings routes (tenant-aware)
	app.get('/api/settings', async (req, res) => {
		const cacheKey = `settings|${tenantCacheKey(req)}`;
		try {
			const cached = await readPublicJsonCache(settingsPublicCache, cacheKey);
			if (cached) {
				res.setHeader('X-HMPS-Cache', 'hit');
				res.setHeader('Content-Type', 'application/json; charset=utf-8');
				return res.send(cached);
			}
			const storage = resolveStorage(req);
			const settings = await storage.getSettings();
			const lean =
				settings && typeof (settings as any).toObject === 'function'
					? (settings as any).toObject()
					: settings;
			// Scrape config/cache are managed via /api/social-feed — omit from public settings.
			const {
				socialFeedCache: _sfc,
				socialFeedConfig: _sfg,
				lastSocialFeedSyncAt: _lss,
				socialFeedLogs: _sfl,
				...publicSettings
			} = lean || {};
			publicSettings.uiConfig = await withCampusDays(publicSettings.uiConfig);
			const body = JSON.stringify(publicSettings);
			await writePublicJsonCache(
				settingsPublicCache,
				cacheKey,
				body,
				API_SETTINGS_CACHE_MS,
			);
			res.setHeader('X-HMPS-Cache', 'miss');
			res.setHeader('Content-Type', 'application/json; charset=utf-8');
			return res.send(body);
		} catch (error) {
			console.error('Get settings error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	app.put(
		'/api/settings',
		authenticate,
		authorizeSettingsUpdate,
		async (req, res) => {
			try {
				const body = { ...req.body };
				delete body.socialFeedCache;
				delete body.socialFeedConfig;
				delete body.lastSocialFeedSyncAt;
				delete body.socialFeedLogs;
				// Punya izin per bagian sendiri: hanya lewat PUT /api/settings/ui/:section
				delete body.uiConfig;

				// Allowlist embed pintar: domain yang diizinkan lewat analisis/panel admin tidak boleh hilang
				// hanya karena form Settings yang terbuka memakai daftar lama. Hapus domain lewat panel (Blokir).
				if (Array.isArray(body.embedAllowedHosts)) {
					const { EmbedDomain } = await import('./services/embed-domain-analysis');
					const kept: any[] = await EmbedDomain.find({ status: 'allowed' }).select('host').lean();
					const blocked: any[] = await EmbedDomain.find({ status: { $in: ['blocked', 'noframe'] } }).select('host').lean();
					const blockedSet = new Set(blocked.map((d) => d.host));
					const merged = new Set<string>();
					for (const h of [...body.embedAllowedHosts, ...kept.map((d) => d.host)]) {
						const v = String(h || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
						// Hostname murni saja (mencegah injeksi ke header CSP frame-src)
						if (v && !blockedSet.has(v) && /^(?:\*\.)?[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(v)) merged.add(v);
					}
					body.embedAllowedHosts = Array.from(merged).slice(0, 500);
				}

				// Auto-convert mapsLocationInput → mapsEmbedUrl
				if (typeof body.mapsLocationInput === 'string') {
					const input = body.mapsLocationInput.trim();

					if (!input) {
						body.mapsEmbedUrl = '';
					} else if (/^https?:\/\//i.test(input)) {
						let resolvedUrl = input;

						// Resolve shortlinks like maps.app.goo.gl via server-side follow
						try {
							const r = await fetch(input, {
								method: 'HEAD',
								redirect: 'follow',
							});
							resolvedUrl = r.url || input;
						} catch {
							resolvedUrl = input;
						}

						// Convert google maps share link to embed URL
						const isGoogleMaps =
							resolvedUrl.includes('google.com/maps') ||
							resolvedUrl.includes('maps.google.com');

						if (isGoogleMaps) {
							if (resolvedUrl.includes('/maps/embed')) {
								// Already embed format
								body.mapsEmbedUrl = resolvedUrl;
							} else {
								// Extract coordinates or query from link
								const placeMatch = resolvedUrl.match(
									/@(-?\d+\.\d+),(-?\d+\.\d+)/,
								);
								const queryMatch = resolvedUrl.match(/[?&]q=([^&]+)/);
								const placeNameMatch = resolvedUrl.match(
									/\/maps\/place\/([^/@?]+)/,
								);

								if (placeMatch) {
									const lat = placeMatch[1];
									const lng = placeMatch[2];
									body.mapsEmbedUrl = `https://www.google.com/maps?q=${lat},${lng}&output=embed`;
								} else if (queryMatch) {
									body.mapsEmbedUrl = `https://www.google.com/maps?q=${queryMatch[1]}&output=embed`;
								} else if (placeNameMatch) {
									const placeName = decodeURIComponent(
										placeNameMatch[1].replace(/\+/g, ' '),
									);
									body.mapsEmbedUrl = `https://www.google.com/maps?q=${encodeURIComponent(placeName)}&output=embed`;
								} else {
									body.mapsEmbedUrl = `https://www.google.com/maps?q=${encodeURIComponent(resolvedUrl)}&output=embed`;
								}
							}
						} else {
							// Non-Google Maps URL: use as-is (admin responsibility)
							body.mapsEmbedUrl = resolvedUrl;
						}
					} else {
						// Plain text address
						body.mapsEmbedUrl = `https://www.google.com/maps?q=${encodeURIComponent(input)}&output=embed`;
					}
				}

				const updatedSettings = await resolveStorage(req).updateSettings(body);
				// Sinkronkan cache settings agar GET sesudah save tidak mengembalikan data lama.
				try {
					const cacheKey = `settings|${tenantCacheKey(req)}`;
					const leanUpdated =
						updatedSettings &&
						typeof (updatedSettings as any).toObject === 'function'
							? (updatedSettings as any).toObject()
							: updatedSettings;
					const {
						socialFeedCache: _sfc,
						socialFeedConfig: _sfg,
						lastSocialFeedSyncAt: _lss,
						socialFeedLogs: _sfl,
						...publicSettings
					} = leanUpdated || {};
					await writePublicJsonCache(
						settingsPublicCache,
						cacheKey,
						JSON.stringify(publicSettings),
						API_SETTINGS_CACHE_MS,
					);
				} catch (cacheErr) {
					console.warn('settings cache update failed:', cacheErr);
				}
				res.json(updatedSettings);
			} catch (error) {
				console.error('Update settings error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	app.use(
		createUiConfigRouter({
			resolveStorage,
			refreshSettingsCache: async (req, updated) => {
				const lean =
					updated && typeof (updated as any).toObject === 'function'
						? (updated as any).toObject()
						: updated;
				const {
					socialFeedCache: _sfc,
					socialFeedConfig: _sfg,
					lastSocialFeedSyncAt: _lss,
					socialFeedLogs: _sfl,
					...publicSettings
				} = (lean || {}) as Record<string, unknown>;
				await writePublicJsonCache(
					settingsPublicCache,
					`settings|${tenantCacheKey(req)}`,
					JSON.stringify(publicSettings),
					API_SETTINGS_CACHE_MS,
				);
			},
		}),
	);

	app.put(
		'/api/settings/home-config',
		authenticate,
		requirePermission('home_settings.edit'),
		async (req, res) => {
			try {
				const { blocks, navbar, navbarGroups, showDashboardLink } = req.body;
				const updatePayload: Record<string, any> = {};

				if (Array.isArray(blocks)) {
					const validKinds = ['section', 'subItem'];
					const validModes = ['summary', 'full'];
					const sanitized = blocks
						.filter(
							(b: any) =>
								b && typeof b.id === 'string' && validKinds.includes(b.kind),
						)
						.map((b: any) => ({
							id: b.id,
							kind: b.kind,
							visible: typeof b.visible === 'boolean' ? b.visible : true,
							...(b.kind === 'subItem' && validModes.includes(b.renderMode)
								? { renderMode: b.renderMode }
								: { renderMode: 'summary' }),
						}));
					updatePayload['homeConfig.blocks'] = sanitized;
				}

				if (Array.isArray(navbar)) {
					const sanitized = navbar
						.filter((n: any) => n && typeof n.id === 'string')
						.map((n: any) => ({
							id: n.id,
							visible: typeof n.visible === 'boolean' ? n.visible : true,
						}));
					updatePayload['homeConfig.navbar'] = sanitized;
				}

				if (Array.isArray(navbarGroups)) {
					const knownNavbarIds = new Set(
						Array.isArray(navbar)
							? navbar
									.filter((n: any) => n && typeof n.id === 'string')
									.map((n: any) => String(n.id))
							: [],
					);
					const seenGroupIds = new Set<string>();
					const claimedMembers = new Set<string>();
					const sanitized = navbarGroups
						.filter(
							(g: any) =>
								g &&
								typeof g.id === 'string' &&
								g.id.trim().length > 0 &&
								typeof g.label === 'string' &&
								g.label.trim().length > 0 &&
								Array.isArray(g.members),
						)
						.map((g: any) => {
							const gid = String(g.id).trim();
							const label = String(g.label).trim().slice(0, 60);
							const visible = typeof g.visible === 'boolean' ? g.visible : true;
							const allowNestedChildren =
								typeof g.allowNestedChildren === 'boolean'
									? g.allowNestedChildren
									: true;
							const members: string[] = [];
							for (const raw of g.members) {
								if (typeof raw !== 'string') continue;
								const mid = raw.trim();
								if (!mid) continue;
								if (knownNavbarIds.size > 0 && !knownNavbarIds.has(mid))
									continue;
								if (claimedMembers.has(mid)) continue;
								if (members.includes(mid)) continue;
								claimedMembers.add(mid);
								members.push(mid);
							}
							return {
								id: gid,
								label,
								visible,
								allowNestedChildren,
								members,
							};
						})
						.filter((g) => {
							if (seenGroupIds.has(g.id)) return false;
							seenGroupIds.add(g.id);
							return true;
						});
					updatePayload['homeConfig.navbarGroups'] = sanitized;
				}

				if (typeof showDashboardLink === 'boolean') {
					updatePayload['homeConfig.showDashboardLink'] = showDashboardLink;
				}

				const updatedSettings =
					await resolveStorage(req).updateSettings(updatePayload);
				// Sinkronkan cache settings agar GET sesudah save tidak mengembalikan data lama.
				try {
					const cacheKey = `settings|${tenantCacheKey(req)}`;
					await writePublicJsonCache(
						settingsPublicCache,
						cacheKey,
						JSON.stringify(updatedSettings),
						API_SETTINGS_CACHE_MS,
					);
				} catch (cacheErr) {
					console.warn('home-config settings cache update failed:', cacheErr);
				}
				res.json(updatedSettings);
			} catch (error) {
				console.error('Update home config error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	app.post(
		'/api/settings/reset',
		authenticate,
		authorize(['owner']),
		async (req, res) => {
			try {
				const settings = await resolveStorage(req).resetSettings();
				res.json(settings);
			} catch (error) {
				console.error('Reset settings error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	// Manage home image banner slot definitions (order, label, add/remove)
	app.put(
		'/api/settings/home-image-slots',
		authenticate,
		requirePermission('settings.edit'),
		async (req, res) => {
			try {
				const { slots } = req.body;
				if (!Array.isArray(slots)) {
					return res.status(400).json({ message: 'slots must be an array' });
				}
				for (const s of slots) {
					if (!s.id || !s.label || typeof s.order !== 'number') {
						return res
							.status(400)
							.json({ message: 'Each slot must have id, label, and order' });
					}
				}
				const storage = resolveStorage(req);

				// Detect removed slots and cleanup their HomeImages data + files
				const oldSettings = await storage.getSettings();
				const oldSlotArr: string[] = (
					(oldSettings as any)?.homeImageBannerSlots || []
				).map((s: any) => s.id);
				const newSlotSet = new Set(slots.map((s: any) => s.id));
				const removedSlotIds = oldSlotArr.filter(
					(id: string) => !newSlotSet.has(id),
				);

				if (removedSlotIds.length > 0) {
					try {
						const fs = await import('fs');
						const path = await import('path');
						const allYears: any[] = await storage.getAllHomeImages();
						for (const hi of allYears) {
							const unsetFields: Record<string, 1> = {};
							const urlsToDelete: string[] = [];
							for (const slotId of removedSlotIds) {
								if (hi.banners?.[slotId]) {
									urlsToDelete.push(hi.banners[slotId]);
									unsetFields[`banners.${slotId}`] = 1;
								}
								if (hi.people?.[slotId]) {
									urlsToDelete.push(hi.people[slotId]);
									unsetFields[`people.${slotId}`] = 1;
								}
							}
							if (Object.keys(unsetFields).length > 0) {
								const models = resolveModels(req);
								await models.HomeImages.updateOne(
									{ _id: hi._id },
									{ $unset: unsetFields },
								);
								for (const url of urlsToDelete) {
									try {
										const abs = path.resolve(
											PROJECT_ROOT,
											url.replace(/^\//, ''),
										);
										trashPath(abs);
									} catch {}
								}
							}
						}
					} catch (e) {
						console.warn('Slot removal cleanup error (non-fatal):', e);
					}
				}

				const updated = await storage.updateSettings({
					homeImageBannerSlots: slots,
				});
				res.json(updated);
			} catch (error) {
				console.error('Update home image slots error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	// ── Prodi Content endpoints ──

	app.get('/api/prodi', async (req, res) => {
		try {
			if (req.isTenantRequest) {
				return res.status(404).json({ message: 'Prodi hanya tersedia di situs utama' });
			}
			const content = await resolveStorage(req).getProdiContentPublic();
			res.json(content);
		} catch (error) {
			console.error('Get prodi content error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	app.get('/api/prodi/preview', async (req, res) => {
		const rawUrl = String(req.query?.url || '').trim();
		// Di dalam bingkai pratinjau, kegagalan ditampilkan sebagai kalimat biasa, bukan JSON.
		const wantsPage = ['iframe', 'document', 'frame'].includes(String(req.headers['sec-fetch-dest'] || ''));
		const fail = (status: number, message: string) => {
			res.setHeader('Cache-Control', 'no-store');
			if (wantsPage) return res.status(status).type('html').send(prodiDocumentErrorPage(message, rawUrl));
			return res.status(status).json({ message });
		};
		if (!rawUrl) return fail(400, 'Parameter url wajib diisi');
		try {
			const doc = await getProdiDocument(rawUrl);
			const name = (new URL(rawUrl).pathname.split('/').pop() || 'dokumen').replace(/%20/g, ' ').replace(/[^\w. -]/g, '_');
			res.setHeader('Content-Type', doc.type);
			res.setHeader('Content-Disposition', `inline; filename="${name}"`);
			res.setHeader('X-Content-Type-Options', 'nosniff');
			return res.sendFile(doc.file, { maxAge: 24 * 60 * 60 * 1000, dotfiles: 'allow' }, (err) => {
				if (err && !res.headersSent) fail(502, 'Gagal memuat dokumen. Coba lagi sebentar.');
			});
		} catch (error) {
			if (error instanceof ProdiDocumentError) return fail(error.status, error.message);
			console.error('Prodi preview error:', error);
			return fail(502, 'Gagal memuat dokumen. Coba lagi sebentar.');
		}
	});

	app.get('/api/prodi/link-status', (_req, res) => {
		res.setHeader('Cache-Control', 'public, max-age=600');
		res.json({ success: true, message: 'Tautan prodi yang sedang tidak bisa dibuka', data: getProdiLinkIssues() });
	});

	app.get(
		'/api/prodi/manage',
		authenticate,
		requirePermission('prodi.view'),
		async (req, res) => {
			try {
				await mainStorage.ensureCurriculumByYearMigrated();
				const doc = await resolveStorage(req).getProdiContent();
				await mainStorage.restoreTeachingLabs(doc);
				const result = doc.toObject
					? doc.toObject()
					: JSON.parse(JSON.stringify(doc));
				const years = await mainStorage.getProdiCurriculumYears('s1');
				const yearsS2 = await mainStorage.getProdiCurriculumYears('s2');
				const activeYear = mainStorage.resolveAcademicYearByDate(new Date());
				result.curriculumYears = years;
				result.curriculumYearsByLevel = { s1: years, s2: yearsS2 };
				result.activeAcademicYear = activeYear;
				result.targetSyncYear = activeYear;
				res.json(result);
			} catch (error) {
				console.error('Get prodi manage error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	app.get(
		'/api/prodi/curriculum/:year',
		authenticate,
		requirePermission('prodi.view'),
		async (req, res) => {
			try {
				const year = parseInt(req.params.year, 10);
				if (!Number.isFinite(year))
					return res.status(400).json({ message: 'Tahun tidak valid' });
				const data = await mainStorage.getProdiCurriculumByYear(year);
				if (!data)
					return res
						.status(404)
						.json({ message: `Kurikulum tahun ${year} tidak ditemukan` });
				res.json(data);
			} catch (error) {
				console.error('Get prodi curriculum by year error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	app.put(
		'/api/prodi/manage',
		authenticate,
		requirePermission('prodi.edit'),
		async (req, res) => {
			try {
				const { curriculumYear, ...rest } = req.body;
				if (curriculumYear && rest.content?.curriculum) {
					const curPayload = rest.content.curriculum;
					await mainStorage.upsertProdiCurriculumByYear(
						curriculumYear,
						{ ...curPayload, source: 'manual' },
						{ overwrite: true },
					);
					delete rest.content.curriculum;
					const hasOtherContent = Object.keys(rest.content).length > 0;
					if (!hasOtherContent) delete rest.content;
				}
				const updated = await resolveStorage(req).updateProdiContent(rest);
				res.json(updated);
			} catch (error) {
				console.error('Update prodi manage error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	app.post(
		'/api/prodi/curriculum/year',
		authenticate,
		requirePermission('prodi.edit'),
		async (req, res) => {
			try {
				const { academicYear, copyFromYear, level: rawLevel } = req.body;
				const year = parseInt(String(academicYear), 10);
				const level = rawLevel === 's2' ? 's2' : 's1';
				if (!Number.isFinite(year) || year < 2000 || year > 2100) {
					return res
						.status(400)
						.json({ message: 'Tahun harus antara 2000–2100' });
				}
				let payload: any = {
					level,
					semesters: [],
					optionalSubjects: [],
					graduateProfile: [],
					knowledgeGroups: [],
					structureSummary: '',
					subjectRpsResources: [],
					source: 'manual',
				};
				if (copyFromYear) {
					const src = await mainStorage.getProdiCurriculumByYear(
						parseInt(String(copyFromYear), 10),
						level,
					);
					if (src) {
						payload = {
							level,
							semesters: JSON.parse(JSON.stringify(src.semesters ?? [])),
							optionalSubjects: JSON.parse(
								JSON.stringify(src.optionalSubjects ?? []),
							),
							graduateProfile: JSON.parse(
								JSON.stringify(src.graduateProfile ?? []),
							),
							knowledgeGroups: JSON.parse(
								JSON.stringify(src.knowledgeGroups ?? []),
							),
							structureSummary: src.structureSummary ?? '',
							subjectRpsResources: JSON.parse(
								JSON.stringify(src.subjectRpsResources ?? []),
							),
							source: 'manual',
						};
					}
				}
				const result = await mainStorage.upsertProdiCurriculumByYear(
					year,
					payload,
					{ overwrite: false, level },
				);
				if (result.action === 'needs_confirm') {
					return res
						.status(409)
						.json({ message: `Kurikulum tahun ${year} sudah ada` });
				}
				res.json({
					message: `Kurikulum tahun ${year} berhasil dibuat`,
					year: result.year,
					action: result.action,
				});
			} catch (error) {
				console.error('Create curriculum year error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	app.post(
		'/api/prodi/upload/photo/member',
		authenticate,
		requirePermission('prodi.edit'),
		uploadLimiter,
		uploadMiddleware.single('image'),
		validateFileUpload,
		async (req, res) => {
			try {
				let slug = String(req.body?.slug || '').trim();
				const oldPhotoUrl =
					String(req.body?.oldPhotoUrl || '').trim() || undefined;
				if (!slug) {
					const profileUrl = String(req.body?.profileUrl || '').trim();
					const last = profileUrl.replace(/\/+$/, '').split('/').pop() || '';
					slug = last;
				}
				if (!slug) {
					return res
						.status(400)
						.json({ message: 'slug atau profile URL wajib untuk unggah foto' });
				}
				const url = await uploadProdiLecturerPhoto(
					req.file!,
					slug,
					oldPhotoUrl,
					tenantCtxFromReq(req),
				);
				res.json({ url });
			} catch (error: any) {
				console.error('Prodi member photo upload error:', error);
				res.status(500).json({
					message: error?.message || 'Gagal mengunggah foto',
				});
			}
		},
	);

	app.post(
		'/api/prodi/upload/photo/lab',
		authenticate,
		requirePermission('prodi.edit'),
		uploadLimiter,
		uploadMiddleware.single('image'),
		validateFileUpload,
		async (req, res) => {
			try {
				const typeRaw = String(req.body?.type || '')
					.trim()
					.toLowerCase();
				const type = typeRaw === 'research' ? 'research' : 'teaching';
				const labIndex = parseInt(String(req.body?.labIndex ?? ''), 10);
				const imgIndex = parseInt(String(req.body?.imgIndex ?? ''), 10);
				const oldPhotoUrl =
					String(req.body?.oldPhotoUrl || '').trim() || undefined;
				if (!Number.isFinite(labIndex) || labIndex < 0) {
					return res.status(400).json({ message: 'labIndex tidak valid' });
				}
				if (!Number.isFinite(imgIndex) || imgIndex < 0) {
					return res.status(400).json({ message: 'imgIndex tidak valid' });
				}
				const url = await uploadProdiLabPhoto(
					req.file!,
					type,
					labIndex,
					imgIndex,
					oldPhotoUrl,
					tenantCtxFromReq(req),
				);
				res.json({ url });
			} catch (error: any) {
				console.error('Prodi lab photo upload error:', error);
				res.status(500).json({
					message: error?.message || 'Gagal mengunggah gambar lab',
				});
			}
		},
	);

	app.post(
		'/api/prodi/upload/photo/org-structure',
		authenticate,
		requirePermission('prodi.edit'),
		uploadLimiter,
		uploadMiddleware.single('image'),
		validateFileUpload,
		async (req, res) => {
			try {
				const oldPhotoUrl =
					String(req.body?.oldPhotoUrl || '').trim() || undefined;
				const url = await uploadProdiOrganizationStructureImage(
					req.file!,
					oldPhotoUrl,
					tenantCtxFromReq(req),
				);
				res.json({ url });
			} catch (error: any) {
				console.error('Prodi org structure photo upload error:', error);
				res.status(500).json({
					message: error?.message || 'Gagal mengunggah gambar struktur',
				});
			}
		},
	);

	app.post(
		'/api/prodi/calendar/upload',
		authenticate,
		requirePermission('prodi.sync'),
		uploadMiddleware.single('file'),
		async (req, res) => {
			try {
				const yearStart = parseInt(String(req.body?.yearStart || ''), 10);
				const yearEnd = parseInt(String(req.body?.yearEnd || yearStart + 1), 10);
				if (!Number.isFinite(yearStart) || yearStart < 2000 || yearStart > 2100) {
					return res.status(400).json({ message: 'yearStart tidak valid' });
				}
				const file = req.file;
				if (!file?.buffer?.length) {
					return res.status(400).json({ message: 'File PDF wajib' });
				}
				const head = file.buffer.subarray(0, 5).toString('utf8');
				if (!head.startsWith('%PDF')) {
					return res.status(400).json({ message: 'File harus PDF valid' });
				}
				const { uploadDir } = await import('./upload');
				const dir = path.join(uploadDir, 'prodi', 'calendar');
				fs.mkdirSync(dir, { recursive: true });
				const filename = `kalender-${yearStart}-${yearEnd}.pdf`;
				fs.writeFileSync(path.join(dir, filename), file.buffer);
				const pdfUrl = `/uploads/prodi/calendar/${filename}`;

				const doc = await resolveStorage(req).getProdiContent();
				if (!(doc as any).content) (doc as any).content = {};
				if (!(doc as any).content.studentHub) (doc as any).content.studentHub = {};
				const hub = (doc as any).content.studentHub;
				if (!hub.academicCalendars) hub.academicCalendars = {};
				const key = String(yearStart);
				const prev = hub.academicCalendars[key] || {};
				hub.academicCalendars[key] = {
					...prev,
					academicYear: prev.academicYear || `${yearStart}/${yearEnd}`,
					title: prev.title || `Kalender Akademik ${yearStart}/${yearEnd}`,
					pdfUrl,
					sourcePdfUrl: prev.sourcePdfUrl || pdfUrl,
					sourceKind: prev.sourceKind || 'manual_upload',
					syncedAt: new Date().toISOString(),
					highlights: prev.highlights || [],
				};
				doc.markModified('content');
				await doc.save();
				res.json({ ok: true, pdfUrl, yearStart, yearEnd });
			} catch (error: any) {
				console.error('Calendar PDF upload error:', error);
				res.status(500).json({ message: error?.message || 'Gagal upload PDF kalender' });
			}
		},
	);

	app.post(
		'/api/prodi/sync/run',
		authenticate,
		requirePermission('prodi.sync'),
		async (req, res) => {
			try {
				const doc = await resolveStorage(req).getProdiContent();
				if (doc.syncStatus === 'syncing') {
					return res.status(409).json({ message: 'Sync sedang berjalan' });
				}
				const scope = (req.body?.scope || 'all') as string;
				const validScopes = [
					'all',
					'profile',
					'lecturers',
					'curriculum',
					'labs',
					'accreditation',
					'academicCalendar',
					'studentResources',
				];
				if (!validScopes.includes(scope)) {
					return res.status(400).json({
						message: `Scope tidak valid. Pilih: ${validScopes.join(', ')}`,
					});
				}
				const overwrite = req.body?.overwrite === true;
				const { runProdiSyncScoped } = await import('./services/prodi-sync');
				const result = await runProdiSyncScoped(scope as any, { overwrite });

				if (result.curriculumYearAction === 'needs_confirm') {
					const years =
						result.curriculumNeedsConfirmYears ??
						(result.curriculumTargetYear ? [result.curriculumTargetYear] : []);
					return res.status(200).json({
						message:
							years.length > 1
								? `Data kurikulum tahun ${years.join(', ')} sudah ada. Konfirmasi overwrite?`
								: `Data kurikulum tahun ${years[0] ?? result.curriculumTargetYear} sudah ada. Konfirmasi overwrite?`,
						needsConfirm: true,
						curriculumTargetYear: result.curriculumTargetYear,
						curriculumNeedsConfirmYears: years,
						summary: result,
					});
				}

				if (!result.ok) {
					return res.status(500).json({
						message: result.error || 'Sinkronisasi gagal',
						summary: result,
					});
				}
				res.json({
					message: `Sinkronisasi (${scope}) selesai`,
					summary: result,
					curriculumTargetYear: result.curriculumTargetYear,
					curriculumYearAction: result.curriculumYearAction,
				});
			} catch (error) {
				console.error('Prodi sync trigger error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	// ── Backup & Restore (owner-only) ──
	const {
		listAvailableBackups,
		listAvailableTenantBackups,
		restoreFromSnapshot,
		restoreTenantFromSnapshot,
		runBackupNowMainOverride,
		runBackupNowTenantOverride,
	} = await import('./services/db-backup');

	app.get(
		'/api/backups/monthly',
		authenticate,
		authorize(['owner']),
		async (req, res) => {
			try {
				const tenantDbName = (req as any).tenantDbName as string | undefined;
				const list = tenantDbName
					? await listAvailableTenantBackups(tenantDbName)
					: await listAvailableBackups();
				res.json(list);
			} catch (error: any) {
				console.error('List backups error:', error);
				res
					.status(500)
					.json({ message: error?.message || 'Internal server error' });
			}
		},
	);

	app.post(
		'/api/backups/restore/request-otp',
		authenticate,
		authorize(['owner']),
		async (req, res) => {
			try {
				const user = req.user as UserWithRole;
				const models = resolveModels(req);
				const u = (await models.User.findById(user._id).lean()) as any;
				if (!u?.email) {
					return res.status(400).json({ message: 'Email tidak ditemukan' });
				}
				const { challengeId } = await createOtpChallenge({
					purpose: 'restore_backup',
					email: u.email,
					userId: (user._id as any)?.toString?.() || user._id,
					ttlMinutes: 10,
					requestIp: getRequestIp(req),
					username: user.username,
				});
				res.json({ challengeId });
			} catch (error: any) {
				if (error instanceof OtpError || error instanceof RateLimitError) {
					return res.status(400).json({ message: error.message });
				}
				console.error('Request OTP for restore error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	app.post(
		'/api/backups/restore/confirm',
		authenticate,
		authorize(['owner']),
		async (req, res) => {
			try {
				const { snapshotKey, challengeId, code } = req.body;
				if (!snapshotKey || !challengeId || !code) {
					return res.status(400).json({
						message: 'snapshotKey, challengeId, dan code wajib diisi',
					});
				}
				await verifyOtpChallenge({
					challengeId,
					code: String(code).trim(),
					purpose: 'restore_backup',
				});
				const tenantDbName = (req as any).tenantDbName as string | undefined;
				const result = tenantDbName
					? await restoreTenantFromSnapshot(tenantDbName, snapshotKey)
					: await restoreFromSnapshot(snapshotKey);
				if (!result.success) {
					return res
						.status(400)
						.json({ message: result.error || 'Restore gagal' });
				}
				res.json({
					message: tenantDbName
						? 'Database komunitas berhasil di-restore dari backup'
						: 'Database berhasil di-restore dari backup',
				});
			} catch (error: any) {
				if (error instanceof OtpError) {
					return res.status(400).json({ message: error.message });
				}
				console.error('Restore confirm error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	app.post(
		'/api/backups/now',
		authenticate,
		authorize(['owner']),
		async (req, res) => {
			try {
				const tenantDbName = (req as any).tenantDbName as string | undefined;
				let result;
				if (tenantDbName) {
					result = await runBackupNowTenantOverride(tenantDbName);
				} else {
					result = await runBackupNowMainOverride();
				}
				if (!result.success) {
					return res
						.status(500)
						.json({ message: result.error || 'Backup gagal' });
				}
				res.json({
					message: result.replaced
						? 'Backup berhasil (override bulan ini)'
						: 'Backup berhasil',
					scope: tenantDbName ? 'tenant' : 'main',
					snapshotKey: result.snapshotKey,
					replaced: result.replaced,
				});
			} catch (error: any) {
				console.error('Backup now error:', error);
				res
					.status(500)
					.json({ message: error?.message || 'Internal server error' });
			}
		},
	);

	// ── Home Images routes ──

	// Seed default data on startup
	mainStorage
		.seedDefaultHomeImages()
		.catch((err: any) => console.warn('HomeImages seed skipped:', err.message));

	// Public: get active year images
	app.get('/api/home-images/active', async (req, res) => {
		const cacheKey = `homeimg|${tenantCacheKey(req)}`;
		try {
			const cached = await readPublicJsonCache(
				homeImagesActivePublicCache,
				cacheKey,
			);
			if (cached) {
				res.setHeader('X-HMPS-Cache', 'hit');
				res.setHeader('Content-Type', 'application/json; charset=utf-8');
				return res.send(cached);
			}
			const data = await resolveStorage(req).getActiveHomeImages();
			const body = JSON.stringify(data || {});
			await writePublicJsonCache(
				homeImagesActivePublicCache,
				cacheKey,
				body,
				API_HOME_IMAGES_ACTIVE_CACHE_MS,
			);
			res.setHeader('X-HMPS-Cache', 'miss');
			res.setHeader('Content-Type', 'application/json; charset=utf-8');
			return res.send(body);
		} catch (error) {
			console.error('Get active home images error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	// Auth: list all years (auto-ensure current year exists)
	app.get('/api/home-images', authenticate, async (req, res) => {
		try {
			const storage = resolveStorage(req);
			const currentYear = new Date().getFullYear();
			const existing = await storage.getHomeImagesByYear(currentYear);
			if (!existing) {
				await storage.createHomeImages({
					year: currentYear,
					isActive: false,
					desktopMode: 'combined',
				});
			}
			const list = await storage.getAllHomeImages();
			res.json(list);
		} catch (error) {
			console.error('Get all home images error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	// Create a new year
	app.post(
		'/api/home-images',
		authenticate,
		requirePermission('settings.edit'),
		async (req, res) => {
			try {
				const storage = resolveStorage(req);
				const { year } = req.body;
				if (!year || typeof year !== 'number') {
					return res.status(400).json({ message: 'Valid year is required' });
				}
				const existing = await storage.getHomeImagesByYear(year);
				if (existing) {
					return res
						.status(409)
						.json({ message: `Year ${year} already exists` });
				}
				const doc = await storage.createHomeImages({
					year,
					isActive: false,
					desktopMode: 'combined',
				});
				res.status(201).json(doc);
			} catch (error) {
				console.error('Create home images error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	// Update year metadata (desktopMode etc.)
	app.put(
		'/api/home-images/:year',
		authenticate,
		requirePermission('settings.edit'),
		async (req, res) => {
			try {
				const year = parseInt(req.params.year, 10);
				const doc = await resolveStorage(req).updateHomeImages(year, req.body);
				if (!doc) return res.status(404).json({ message: 'Year not found' });
				res.json(doc);
			} catch (error) {
				console.error('Update home images error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	// Delete a year
	app.delete(
		'/api/home-images/:year',
		authenticate,
		requirePermission('settings.edit'),
		async (req, res) => {
			try {
				const storage = resolveStorage(req);
				const year = parseInt(req.params.year, 10);
				const doc = await storage.getHomeImagesByYear(year);
				if (!doc) return res.status(404).json({ message: 'Year not found' });
				if (doc.isActive) {
					return res
						.status(400)
						.json({ message: 'Cannot delete the active year' });
				}
				await storage.deleteHomeImages(year);
				res.json({ message: 'Deleted' });
			} catch (error) {
				console.error('Delete home images error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	// Set active year
	app.post(
		'/api/home-images/:year/set-active',
		authenticate,
		requirePermission('settings.edit'),
		async (req, res) => {
			try {
				const year = parseInt(req.params.year, 10);
				const doc = await resolveStorage(req).setActiveHomeImages(year);
				if (!doc) return res.status(404).json({ message: 'Year not found' });
				res.json(doc);
			} catch (error) {
				console.error('Set active home images error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	// Copy images from one year to another
	app.post(
		'/api/home-images/:year/copy',
		authenticate,
		requirePermission('settings.edit'),
		async (req, res) => {
			try {
				const sourceYear = parseInt(req.params.year, 10);
				const { targetYear, overwrite } = req.body;
				if (!targetYear || typeof targetYear !== 'number') {
					return res
						.status(400)
						.json({ message: 'Valid targetYear is required' });
				}
				const doc = await resolveStorage(req).copyHomeImages(
					sourceYear,
					targetYear,
					!!overwrite,
				);
				res.json(doc);
			} catch (error: any) {
				console.error('Copy home images error:', error);
				res.status(400).json({ message: error.message || 'Copy failed' });
			}
		},
	);

	/** Render banner WebP di server (ag-psd + canvas), tanpa Photopea */
	app.post(
		'/api/home-images/:year/banner-render',
		authenticate,
		requirePermission('settings.edit'),
		uploadLimiter,
		uploadMiddleware.fields([
			{ name: 'photo', maxCount: 1 },
			{ name: 'logo', maxCount: 1 },
		]),
		async (req, res) => {
			try {
				const year = parseInt(req.params.year, 10);
				const storage = resolveStorage(req);
				const existing = await storage.getHomeImagesByYear(year);
				if (!existing) {
					return res.status(404).json({ message: 'Year not found' });
				}

				const personName = String(req.body.personName ?? '').trim();
				const divisionText = String(req.body.divisionText ?? '').trim();

				let themeRaw = String(req.body.themeColor ?? '').trim();
				if (themeRaw && !themeRaw.startsWith('#')) themeRaw = `#${themeRaw}`;

				const palette =
					themeRaw.length === 7
						? deriveBannerColorsFromTheme(themeRaw)
						: deriveBannerColorsFromTheme(DEFAULT_THEME_COLOR);

				const showDivisionName =
					req.body.showDivisionName === 'true' ||
					req.body.showDivisionName === true;
				const showLogo =
					req.body.showLogo === 'true' || req.body.showLogo === true;

				const files = req.files as
					| Record<string, Express.Multer.File[]>
					| undefined;
				const photoBuffer = files?.photo?.[0]?.buffer ?? null;
				const logoBuffer =
					showLogo && files?.logo?.[0]?.buffer ? files.logo[0].buffer : null;

				const webp = await invokeBannerRender({
					personName: personName || 'Alfiya',
					divisionText: divisionText || 'Divisi',
					bgHex: palette.bgHex,
					accentHex: palette.accentHex,
					nameStripeHex: palette.nameStripeHex,
					fogHex: palette.fogHex,
					showNameDivision: showDivisionName,
					showLogo,
					photoBuffer,
					logoBuffer,
				});

				res.setHeader('Content-Type', 'image/webp');
				res.send(webp);
			} catch (error: any) {
				console.error('Banner render error:', error);
				res.status(500).json({
					message: error.message || 'Render banner gagal',
				});
			}
		},
	);

	// Upload image for a specific slot
	app.post(
		'/api/home-images/:year/upload/:slot',
		authenticate,
		requirePermission('settings.edit'),
		uploadLimiter,
		uploadMiddleware.single('image'),
		async (req, res) => {
			try {
				const year = parseInt(req.params.year, 10);
				const slot = req.params.slot;

				const fixedSlots = ['bennerfull', 'orang', 'desktopBackground'];
				const defaultBannerSlots = [
					'public_relation',
					'technopreneurship',
					'intelektual',
					'wakil_ketua',
					'ketua',
					'medinfo',
					'religius',
					'senor',
				];

				const storage = resolveStorage(req);

				let validSlots = [...fixedSlots, ...defaultBannerSlots];
				try {
					const currentSettings = await storage.getSettings();
					const dynSlots = (currentSettings as any)?.homeImageBannerSlots;
					if (Array.isArray(dynSlots) && dynSlots.length > 0) {
						validSlots = [...fixedSlots, ...dynSlots.map((s: any) => s.id)];
					}
				} catch {}

				if (!validSlots.includes(slot)) {
					return res.status(400).json({ message: `Invalid slot: ${slot}` });
				}

				const existing = await storage.getHomeImagesByYear(year);
				if (!existing) {
					return res.status(404).json({ message: 'Year not found' });
				}

				if (!req.file) {
					return res.status(400).json({ message: 'Image file is required' });
				}

				if (!isProcessableImage(req.file.mimetype, req.file.originalname)) {
					return res.status(400).json({ message: 'File type not supported' });
				}

				// Process image → webp (banner slot quality tuned for small-but-sharp output)
				const isFull =
					slot === 'bennerfull' ||
					slot === 'orang' ||
					slot === 'desktopBackground';
				const processedBuffer = await processImage(req.file.buffer, {
					quality: isFull ? 82 : 85,
					maxWidth: isFull ? 3840 : 1920,
					maxHeight: isFull ? 2160 : 2400,
					format: 'webp',
				});

				const { dir: slotDir, urlPrefix } = resolveTenantPaths(
					`benner/${year}`,
					true,
					tenantCtxFromReq(req),
				);
				const fileName = `${slot}.webp`;
				const filePath = path.join(slotDir, fileName);
				try {
					trashPath(filePath);
				} catch (e) {
					console.warn('Could not delete old home image file:', e);
				}
				fs.writeFileSync(filePath, processedBuffer);

				const url = `${urlPrefix}/${fileName}`;
				registerUpload({
					url,
					diskPath: filePath,
					originalName: req.file.originalname,
					mimeType: 'image/webp',
					size: processedBuffer.length,
					category: 'home-banner',
					uploadedBy: req.user?._id ? String(req.user._id) : undefined,
					tenantSlug: tenantCtxFromReq(req).tenantSlug,
				}).catch(() => {});
				const doc = await storage.updateHomeImageSlot(year, slot, url);
				res.json(doc);
			} catch (error) {
				console.error('Upload home image error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	// Delete image for a specific slot (clear DB + delete file if owned)
	app.delete(
		'/api/home-images/:year/slot/:slot',
		authenticate,
		requirePermission('settings.edit'),
		async (req, res) => {
			try {
				const year = parseInt(req.params.year, 10);
				const slot = req.params.slot;

				const fixedSlots = ['bennerfull', 'orang', 'desktopBackground'];
				const defaultBannerSlots = [
					'public_relation',
					'technopreneurship',
					'intelektual',
					'wakil_ketua',
					'ketua',
					'medinfo',
					'religius',
					'senor',
				];

				const storage = resolveStorage(req);

				let validSlots = [...fixedSlots, ...defaultBannerSlots];
				try {
					const currentSettings = await storage.getSettings();
					const dynSlots = (currentSettings as any)?.homeImageBannerSlots;
					if (Array.isArray(dynSlots) && dynSlots.length > 0) {
						validSlots = [...fixedSlots, ...dynSlots.map((s: any) => s.id)];
					}
				} catch {}

				if (!validSlots.includes(slot)) {
					return res.status(400).json({ message: `Invalid slot: ${slot}` });
				}

				const existing = await storage.getHomeImagesByYear(year);
				if (!existing)
					return res.status(404).json({ message: 'Year not found' });

				const { dir: slotDir } = resolveTenantPaths(
					`benner/${year}`,
					true,
					tenantCtxFromReq(req),
				);
				const fileName = `${slot}.webp`;
				const filePath = path.join(slotDir, fileName);
				try {
					trashPath(filePath);
				} catch (e) {
					console.warn('Could not delete home image file:', e);
				}

				const doc = await storage.updateHomeImageSlot(year, slot, '');
				res.json(doc);
			} catch (error) {
				console.error('Delete home image slot error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	// Upload person image for a specific slot (solo person per division)
	app.post(
		'/api/home-images/:year/upload-person/:slot',
		authenticate,
		requirePermission('settings.edit'),
		uploadLimiter,
		uploadMiddleware.single('image'),
		async (req, res) => {
			try {
				const year = parseInt(req.params.year, 10);
				const slot = req.params.slot;

				const fixedSlots = ['bennerfull', 'orang', 'desktopBackground'];
				const defaultBannerSlots = [
					'public_relation',
					'technopreneurship',
					'intelektual',
					'wakil_ketua',
					'ketua',
					'medinfo',
					'religius',
					'senor',
				];

				const storage = resolveStorage(req);

				let validSlots = [...fixedSlots, ...defaultBannerSlots];
				try {
					const currentSettings = await storage.getSettings();
					const dynSlots = (currentSettings as any)?.homeImageBannerSlots;
					if (Array.isArray(dynSlots) && dynSlots.length > 0) {
						validSlots = [...fixedSlots, ...dynSlots.map((s: any) => s.id)];
					}
				} catch {}

				if (!validSlots.includes(slot)) {
					return res.status(400).json({ message: `Invalid slot: ${slot}` });
				}

				const existing = await storage.getHomeImagesByYear(year);
				if (!existing) {
					return res.status(404).json({ message: 'Year not found' });
				}

				if (!req.file) {
					return res.status(400).json({ message: 'Image file is required' });
				}

				if (!isProcessableImage(req.file.mimetype, req.file.originalname)) {
					return res.status(400).json({ message: 'File type not supported' });
				}

				const processedBuffer = await processImage(req.file.buffer, {
					quality: 82,
					maxWidth: 3840,
					maxHeight: 2160,
					format: 'webp',
				});

				const { dir: personDir, urlPrefix } = resolveTenantPaths(
					`benner/${year}`,
					true,
					tenantCtxFromReq(req),
				);
				const fileName = `person__${slot}.webp`;
				const filePath = path.join(personDir, fileName);
				try {
					trashPath(filePath);
				} catch (e) {
					console.warn('Could not delete old person image file:', e);
				}
				fs.writeFileSync(filePath, processedBuffer);

				const url = `${urlPrefix}/${fileName}`;
				registerUpload({
					url,
					diskPath: filePath,
					originalName: req.file.originalname,
					mimeType: 'image/webp',
					size: processedBuffer.length,
					category: 'home-person',
					uploadedBy: req.user?._id ? String(req.user._id) : undefined,
					tenantSlug: tenantCtxFromReq(req).tenantSlug,
				}).catch(() => {});
				const doc = await storage.updateHomeImagePersonSlot(year, slot, url);
				res.json(doc);
			} catch (error) {
				console.error('Upload person image error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	// Delete person image for a specific slot
	app.delete(
		'/api/home-images/:year/person/:slot',
		authenticate,
		requirePermission('settings.edit'),
		async (req, res) => {
			try {
				const year = parseInt(req.params.year, 10);
				const slot = req.params.slot;

				const fixedSlots = ['bennerfull', 'orang', 'desktopBackground'];
				const defaultBannerSlots = [
					'public_relation',
					'technopreneurship',
					'intelektual',
					'wakil_ketua',
					'ketua',
					'medinfo',
					'religius',
					'senor',
				];

				const storage = resolveStorage(req);

				let validSlots = [...fixedSlots, ...defaultBannerSlots];
				try {
					const currentSettings = await storage.getSettings();
					const dynSlots = (currentSettings as any)?.homeImageBannerSlots;
					if (Array.isArray(dynSlots) && dynSlots.length > 0) {
						validSlots = [...fixedSlots, ...dynSlots.map((s: any) => s.id)];
					}
				} catch {}

				if (!validSlots.includes(slot)) {
					return res.status(400).json({ message: `Invalid slot: ${slot}` });
				}

				const existingDoc = await storage.getHomeImagesByYear(year);
				if (!existingDoc)
					return res.status(404).json({ message: 'Year not found' });

				const { dir: personDir } = resolveTenantPaths(
					`benner/${year}`,
					true,
					tenantCtxFromReq(req),
				);
				const fileName = `person__${slot}.webp`;
				const filePath = path.join(personDir, fileName);
				try {
					trashPath(filePath);
				} catch (e) {
					console.warn('Could not delete person image file:', e);
				}

				const doc = await storage.updateHomeImagePersonSlot(year, slot, '');
				res.json(doc);
			} catch (error) {
				console.error('Delete person image slot error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	// ── Migrate community media to tenant-scoped paths ──
	app.post(
		'/api/admin/migrate-community-media',
		authenticate,
		requirePermission('settings.edit'),
		async (req, res) => {
			try {
				const user = (req as any).user;
				if (user.role !== 'owner') {
					return res.status(403).json({ message: 'Owner only' });
				}

				const { Community } = await import('../db/models');
				const { getTenantModels } = await import('../db/tenant');
				const communities = (await Community.find({
					status: 'active',
				}).lean()) as any[];

				const MEDIA_PREFIXES = ['/attached_assets/', '/uploads/'];

				const needsMigration = (url: string | undefined): boolean => {
					if (!url) return false;
					const isMedia = MEDIA_PREFIXES.some((p) => url.startsWith(p));
					if (!isMedia) return false;
					for (const prefix of MEDIA_PREFIXES) {
						if (url.startsWith(prefix)) {
							const rest = url.slice(prefix.length);
							if (rest.startsWith('community/')) return false;
						}
					}
					return true;
				};

				const migrateUrl = (url: string, slug: string): string => {
					for (const prefix of MEDIA_PREFIXES) {
						if (url.startsWith(prefix)) {
							const rest = url.slice(prefix.length);
							return `${prefix}community/${slug}/${rest}`;
						}
					}
					return url;
				};

				const copyMediaFile = (oldUrl: string, newUrl: string) => {
					try {
						const oldP = path.join(PROJECT_ROOT, oldUrl);
						const newP = path.join(PROJECT_ROOT, newUrl);
						if (!fs.existsSync(oldP)) return;
						const dir = path.dirname(newP);
						if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
						if (!fs.existsSync(newP)) fs.copyFileSync(oldP, newP);
					} catch {}
				};

				const results: { slug: string; migrated: number; errors: string[] }[] =
					[];

				for (const community of communities) {
					const slug = community.slug as string;
					const dbName = community.dbName as string;
					if (!slug || !dbName) continue;

					let migrated = 0;
					const errors: string[] = [];

					try {
						const models = getTenantModels(dbName);

						// Migrate HomeImages
						const homeImagesDocs = (await models.HomeImages.find(
							{},
						).lean()) as any[];
						for (const doc of homeImagesDocs) {
							const updates: Record<string, string> = {};
							for (const field of [
								'bennerfull',
								'orang',
								'desktopBackground',
							] as const) {
								const val = doc[field];
								if (needsMigration(val)) {
									const newVal = migrateUrl(val, slug);
									copyMediaFile(val, newVal);
									updates[field] = newVal;
								}
							}
							if (doc.banners && typeof doc.banners === 'object') {
								for (const [k, v] of Object.entries(doc.banners)) {
									if (needsMigration(v as string)) {
										const nv = migrateUrl(v as string, slug);
										copyMediaFile(v as string, nv);
										updates[`banners.${k}`] = nv;
									}
								}
							}
							if (doc.people && typeof doc.people === 'object') {
								for (const [k, v] of Object.entries(doc.people)) {
									if (needsMigration(v as string)) {
										const nv = migrateUrl(v as string, slug);
										copyMediaFile(v as string, nv);
										updates[`people.${k}`] = nv;
									}
								}
							}
							if (Object.keys(updates).length > 0) {
								await models.HomeImages.updateOne(
									{ _id: doc._id },
									{ $set: updates },
								);
								migrated += Object.keys(updates).length;
							}
						}

						// Migrate Berita images
						const beritaDocs = (await models.Berita.find({}).lean()) as any[];
						for (const doc of beritaDocs) {
							const updates: Record<string, any> = {};
							if (needsMigration(doc.image)) {
								const nv = migrateUrl(doc.image, slug);
								copyMediaFile(doc.image, nv);
								updates.image = nv;
							}
							if (doc.images && Array.isArray(doc.images)) {
								const newImages = doc.images.map((img: string) => {
									if (needsMigration(img)) {
										const nv = migrateUrl(img, slug);
										copyMediaFile(img, nv);
										return nv;
									}
									return img;
								});
								if (
									newImages.some(
										(ni: string, i: number) => ni !== doc.images[i],
									)
								) {
									updates.images = newImages;
								}
							}
							if (Object.keys(updates).length > 0) {
								await models.Berita.updateOne(
									{ _id: doc._id },
									{ $set: updates },
								);
								migrated += Object.keys(updates).length;
							}
						}

						// Migrate Library images
						const libraryDocs = (await models.Library.find({}).lean()) as any[];
						for (const doc of libraryDocs) {
							if (doc.images && Array.isArray(doc.images)) {
								const newImages = doc.images.map((img: string) => {
									if (needsMigration(img)) {
										const nv = migrateUrl(img, slug);
										copyMediaFile(img, nv);
										return nv;
									}
									return img;
								});
								if (
									newImages.some(
										(ni: string, i: number) => ni !== doc.images[i],
									)
								) {
									await models.Library.updateOne(
										{ _id: doc._id },
										{ $set: { images: newImages } },
									);
									migrated++;
								}
							}
						}

						// Migrate Organization member images
						const orgDocs = (await models.Organization.find(
							{},
						).lean()) as any[];
						for (const doc of orgDocs) {
							if (needsMigration(doc.imageUrl)) {
								const nv = migrateUrl(doc.imageUrl, slug);
								copyMediaFile(doc.imageUrl, nv);
								await models.Organization.updateOne(
									{ _id: doc._id },
									{ $set: { imageUrl: nv } },
								);
								migrated++;
							}
						}

						// Migrate Settings logoUrl
						const settingsDoc = (await models.Settings.findOne(
							{},
						).lean()) as any;
						if (settingsDoc && needsMigration(settingsDoc.logoUrl)) {
							const nv = migrateUrl(settingsDoc.logoUrl, slug);
							copyMediaFile(settingsDoc.logoUrl, nv);
							await models.Settings.updateOne(
								{ _id: settingsDoc._id },
								{ $set: { logoUrl: nv } },
							);
							migrated++;
						}
					} catch (e: any) {
						errors.push(e.message || String(e));
					}

					results.push({ slug, migrated, errors });
				}

				res.json({ ok: true, communities: results });
			} catch (error: any) {
				console.error('Migrate community media error:', error);
				res.status(500).json({ message: error.message || 'Migration failed' });
			}
		},
	);

	// Middleware Settings endpoints
	app.get(
		'/api/settings/middleware',
		mainOnly,
		authenticate,
		async (req, res, next) => {
			try {
				const { user } = req as any;
				if (user.role !== 'owner') {
					return res.status(403).json({ message: 'Hanya owner yang dapat mengakses pengaturan middleware' });
				}
				if (user.role === 'owner') {
					const userRole = await mainStorage.getRoleByName('owner');
					const allPermissions = await mainStorage.getAllPermissions();

					if (!userRole?.permissions?.includes('middleware.manage')) {
						console.log(
							'🚨 Emergency: Owner missing middleware.manage permission, fixing...',
						);
						const allPermissionNames = allPermissions.map((p: any) => p.name);
						const { Role } = await import('../db/models');
						await Role.updateOne(
							{ name: 'owner' },
							{
								$set: {
									permissions: allPermissionNames,
									updatedAt: new Date(),
								},
							},
						);
						console.log('✅ Fixed owner permissions');
					}
				}

				// Now check permission normally
				return requirePermission('middleware.manage')(req, res, next);
			} catch (error) {
				console.error('Middleware settings permission check error:', error);
				return res.status(500).json({ message: 'Internal server error' });
			}
		},
		async (req, res) => {
			try {
				const settings = await getMiddlewareSettings();
				res.json(settings);
			} catch (error) {
				console.error('Get middleware settings error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	app.put(
		'/api/settings/middleware',
		mainOnly,
		authenticate,
		async (req, res, next) => {
			try {
				const { user } = req as any;
				if (user.role !== 'owner') {
					return res.status(403).json({ message: 'Hanya owner yang dapat mengubah pengaturan middleware' });
				}
				if (user.role === 'owner') {
					const userRole = await mainStorage.getRoleByName('owner');
					const allPermissions = await mainStorage.getAllPermissions();

					if (!userRole?.permissions?.includes('middleware.manage')) {
						console.log(
							'🚨 Emergency: Owner missing middleware.manage permission, fixing...',
						);
						const allPermissionNames = allPermissions.map((p: any) => p.name);
						const { Role } = await import('../db/models');
						await Role.updateOne(
							{ name: 'owner' },
							{
								$set: {
									permissions: allPermissionNames,
									updatedAt: new Date(),
								},
							},
						);
						console.log('✅ Fixed owner permissions');
					}
				}

				// Now check permission normally
				return requirePermission('middleware.manage')(req, res, next);
			} catch (error) {
				console.error('Middleware settings permission check error:', error);
				return res.status(500).json({ message: 'Internal server error' });
			}
		},
		async (req, res) => {
			try {
				const { user } = req as any;

				// Extract updatedBy from request body and use user._id instead
				const { updatedBy, ...settingsData } = req.body;
				const settings = await updateMiddlewareSettings(settingsData, user._id);
				res.json(settings);
			} catch (error) {
				console.error('Update middleware settings error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	// Public stats (no auth required for public home page)
	app.get('/api/stats', async (req, res) => {
		try {
			const storage = resolveStorage(req);
			const beritaCount = await storage.getBeritaCount();
			const libraryCount = await storage.getLibraryItemsCount();
			const activeMemberCount =
				await storage.getOrganizationActiveMembersCount();

			res.json({
				berita: beritaCount,
				libraryItems: libraryCount,
				organizationMembers: activeMemberCount,
			});
		} catch (error) {
			console.error('Get stats error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	// Real-time dashboard stats
	app.get('/api/dashboard/stats', authenticate, async (req, res) => {
		try {
			const storage = resolveStorage(req);
			// Check if user has dashboard stats permission
			const permissions = await storage.getUserPermissions(
				String((req.user as UserWithRole)?._id),
			);

			if (!permissions.includes('dashboard.stats')) {
				return res.status(403).json({
					message: 'You do not have permission to view dashboard statistics',
				});
			}

			const [beritaCount, libraryCount, activeMemberCount, alumniMemberCount] =
				await Promise.all([
					storage.getBeritaCount(),
					storage.getLibraryItemsCount(),
					storage.getOrganizationActiveMembersCount(),
					storage.getOrganizationAlumniMembersCount(),
				]);

			res.json({
				totalBerita: beritaCount,
				totalMediaItems: libraryCount,
				activeMemberCount,
				alumniMemberCount,
			});
		} catch (error) {
			console.error('Get dashboard stats error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	// Isi situs terbaru untuk kalimat Enco (publik, tenant-aware)
	app.get('/api/mascot/facts', async (req, res) => {
		try {
			const isTenant = !!(req as any).isTenantRequest;
			const data = await getMascotFacts(tenantCacheKey(req), resolveModels(req), isTenant);
			res.setHeader('Cache-Control', 'public, max-age=300');
			res.json({ success: true, message: 'OK', data });
		} catch (error) {
			console.error('Get mascot facts error:', error);
			res.status(500).json({ success: false, message: 'Gagal memuat isi terbaru', error: { code: 'INTERNAL_ERROR', details: [] } });
		}
	});

	// Bahan rekomendasi Enco (publik, tenant-aware). Pilihannya dibuat di perangkat pengunjung.
	app.get('/api/mascot/picks', async (req, res) => {
		try {
			const data = await getMascotPicks(tenantCacheKey(req), resolveModels(req), !!(req as any).isTenantRequest);
			res.setHeader('Cache-Control', 'public, max-age=120');
			res.json({ success: true, message: 'OK', data });
		} catch (error) {
			console.error('Get mascot picks error:', error);
			res.status(500).json({ success: false, message: 'Gagal memuat rekomendasi', error: { code: 'INTERNAL_ERROR', details: [] } });
		}
	});

	// Saran Enco di dashboard, hanya tentang menu yang boleh dikerjakan pengguna (tenant-aware)
	app.get('/api/mascot/tips', authenticate, async (req, res) => {
		try {
			const user = req.user as UserWithRole;
			const permissions = await resolveStorage(req).getUserPermissions(String(user._id));
			const data = await getMascotTips({ key: tenantCacheKey(req), models: resolveModels(req), permissions, isTenant: !!(req as any).isTenantRequest, userId: String(user._id), isOwner: user.role === 'owner' });
			res.setHeader('Cache-Control', 'private, no-store');
			res.json({ success: true, message: 'OK', data });
		} catch (error) {
			console.error('Get mascot tips error:', error);
			res.status(500).json({ success: false, message: 'Gagal memuat saran', error: { code: 'INTERNAL_ERROR', details: [] } });
		}
	});

	// Pekerjaan yang menunggu tindakan, sesuai izin pengguna (tenant-aware)
	app.get('/api/dashboard/todo', authenticate, async (req, res) => {
		try {
			const user = req.user as UserWithRole;
			const permissions = await resolveStorage(req).getUserPermissions(String(user?._id));
			if (!permissions.includes('dashboard.view')) {
				return res.status(403).json({
					success: false,
					message: 'Tidak ada akses ke dashboard',
					error: { code: 'FORBIDDEN', details: [] },
				});
			}
			const items = await getDashboardTodo({
				models: resolveModels(req),
				permissions,
				isTenant: !!(req as any).isTenantRequest,
				isOwner: user?.role === 'owner',
			});
			res.json({ success: true, message: 'OK', data: items });
		} catch (error) {
			console.error('Get dashboard todo error:', error);
			res.status(500).json({
				success: false,
				message: 'Gagal memuat daftar pekerjaan',
				error: { code: 'INTERNAL_ERROR', details: [] },
			});
		}
	});

	// Recent activities (tenant-aware)
	app.get('/api/dashboard/activities', authenticate, async (req, res) => {
		try {
			const limit = parseInt(req.query.limit as string) || 10;
			const type = req.query.type as string;

			if ((req as any).isTenantRequest) {
				const storage = resolveStorage(req);
				const activities = await storage.getRecentActivities(limit, type);
				return res.json(activities || []);
			}

			const { getRecentActivities } = await import('./models/activity');
			const activities = await getRecentActivities(limit, type);
			res.json(activities || []);
		} catch (error) {
			console.error('Get activities error:', error);
			res
				.status(500)
				.json({ message: 'Internal server error', error: String(error) });
		}
	});

	// ==================== Dashboard Overview Stats Suite ====================

	// Helper: check overview permission
	async function checkOverviewPermission(
		req: any,
		permission: string,
	): Promise<boolean> {
		try {
			const storage = resolveStorage(req);
			const permissions = await storage.getUserPermissions(
				String((req.user as UserWithRole)?._id),
			);
			return permissions.includes(permission);
		} catch {
			return false;
		}
	}

	// 1. Visitor stats (graph + top pages + referrer + device + geo + summary + growth)
	app.get('/api/dashboard/visitor-stats', authenticate, async (req, res) => {
		try {
			const userId = String((req.user as UserWithRole)?._id);
			const storage = resolveStorage(req);
			const permissions = await storage.getUserPermissions(userId);
			if (!permissions.includes('overview.visitor_graph')) {
				return res.status(403).json({ message: 'No permission' });
			}

			const range = (req.query.range as string) || '7d';
			const now = new Date();
			let startTime: Date;
			let bucket: 'hourly' | 'daily';
			let bucketMs: number;

			switch (range) {
				case '1d':
					startTime = new Date(now.getTime() - 24 * 60 * 60 * 1000);
					bucket = 'hourly';
					bucketMs = 60 * 60 * 1000;
					break;
				case '3d':
					startTime = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000);
					bucket = 'hourly';
					bucketMs = 60 * 60 * 1000;
					break;
				case '30d':
					startTime = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
					bucket = 'daily';
					bucketMs = 24 * 60 * 60 * 1000;
					break;
				case 'all':
					// Retained PageVisit window (TTL 90d) — "all" retained stats
					startTime = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
					bucket = 'daily';
					bucketMs = 24 * 60 * 60 * 1000;
					break;
				case '7d':
				default:
					startTime = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
					bucket = 'daily';
					bucketMs = 24 * 60 * 60 * 1000;
					break;
			}

			const matchStage = {
				timestamp: { $gte: startTime, $lte: now },
				isBot: false,
			};

			const buckets: number = Math.ceil((now.getTime() - startTime.getTime()) / bucketMs);
			const pipeline: any[] = [
				{ $match: matchStage },
				{
					$group: {
						_id: {
							bucket: {
								$toDate: {
									$subtract: [
										{ $toLong: '$timestamp' },
										{
											$mod: [
												{ $subtract: [{ $toLong: '$timestamp' }, { $toLong: startTime }] },
												bucketMs,
											],
										},
									],
								},
							},
						},
						pageviews: { $sum: 1 },
						uniqueVisitors: { $addToSet: '$ipHash' },
					},
				},
				{ $sort: { '_id.bucket': 1 } },
			];

			const results = (await PageVisit.aggregate(pipeline)) as any[];

			const labels: string[] = [];
			const pageviewsArr: number[] = [];
			const uniqueArr: number[] = [];
			for (let i = 0; i < buckets; i++) {
				const bucketStart = new Date(startTime.getTime() + i * bucketMs);
				const bucketEnd = new Date(bucketStart.getTime() + bucketMs);
				const found = results.find(
					(r) =>
						new Date(r._id.bucket).getTime() >= bucketStart.getTime() &&
						new Date(r._id.bucket).getTime() < bucketEnd.getTime(),
				);
				labels.push(
					bucket === 'hourly'
						? bucketStart.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
						: bucketStart.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' }),
				);
				pageviewsArr.push(found ? found.pageviews : 0);
				uniqueArr.push(found ? found.uniqueVisitors.length : 0);
			}

			const totalPageviews = pageviewsArr.reduce((a, b) => a + b, 0);
			const totalUnique = uniqueArr.reduce((a, b) => a + b, 0);

			// Previous period for growth calculation
			const prevStart = new Date(startTime.getTime() - (now.getTime() - startTime.getTime()));
			const prevResult = await PageVisit.aggregate([
				{ $match: { timestamp: { $gte: prevStart, $lt: startTime }, isBot: false } },
				{ $group: { _id: null, pageviews: { $sum: 1 }, unique: { $addToSet: '$ipHash' } } },
			]);
			const prevPageviews = prevResult[0]?.pageviews || 0;
			const growthPct =
				prevPageviews > 0
					? Math.round(((totalPageviews - prevPageviews) / prevPageviews) * 100)
					: 0;

			// Top pages
			let topPages: { path: string; count: number }[] = [];
			if (permissions.includes('overview.top_pages')) {
				const topPagesResult = await PageVisit.aggregate([
					{ $match: matchStage },
					{ $group: { _id: '$path', count: { $sum: 1 } } },
					{ $sort: { count: -1 } },
					{ $limit: 5 },
				]);
				topPages = topPagesResult.map((r) => ({ path: r._id, count: r.count }));
			}

			// Referrer breakdown
			let referrers: { source: string; count: number }[] = [];
			if (permissions.includes('overview.referrer_sources')) {
				const refResult = await PageVisit.aggregate([
					{ $match: matchStage },
					{ $group: { _id: '$referrer', count: { $sum: 1 } } },
					{ $sort: { count: -1 } },
				]);
				referrers = refResult
					.map((r) => ({ source: parseReferrer(r._id || ''), count: r.count }))
					.slice(0, 10);
			}

			// Device breakdown
			let deviceBreakdown = { mobile: 0, desktop: 0, tablet: 0 };
			if (permissions.includes('overview.device_breakdown')) {
				const devResult = await PageVisit.aggregate([
					{ $match: matchStage },
					{ $group: { _id: '$device', count: { $sum: 1 } } },
				]);
				for (const r of devResult) {
					if (r._id === 'mobile') deviceBreakdown.mobile = r.count;
					else if (r._id === 'desktop') deviceBreakdown.desktop = r.count;
					else if (r._id === 'tablet') deviceBreakdown.tablet = r.count;
				}
			}

			// Geo breakdown
			let geoBreakdown: { country: string; countryCode: string; count: number }[] = [];
			if (permissions.includes('overview.geo_breakdown')) {
				const geoResult = await PageVisit.aggregate([
					{ $match: matchStage },
					{ $group: { _id: { country: '$country', code: '$countryCode' }, count: { $sum: 1 } } },
					{ $sort: { count: -1 } },
					{ $limit: 10 },
				]);
				geoBreakdown = geoResult.map((r) => ({
					country: r._id.country,
					countryCode: r._id.code,
					count: r.count,
				}));
			}

			res.json({
				labels,
				pageviews: pageviewsArr,
				uniqueVisitors: uniqueArr,
				totalPageviews,
				totalUnique,
				growthPct,
				avgPerBucket:
					buckets > 0 ? Math.round(totalPageviews / buckets) : 0,
				bucketType: bucket,
				topPages,
				referrers,
				deviceBreakdown,
				geoBreakdown,
			});
		} catch (error) {
			console.error('Visitor stats error:', error);
			res
				.status(500)
				.json({ message: 'Internal server error', error: String(error) });
		}
	});

	// 2. Real-time active visitors (5 min window)
	app.get('/api/dashboard/active-visitors', authenticate, async (req, res) => {
		try {
			if (!(await checkOverviewPermission(req, 'overview.realtime_visitors'))) {
				return res.status(403).json({ message: 'No permission' });
			}
			const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000);
			const matchStage = { timestamp: { $gte: fiveMinAgo }, isBot: false };

			const [uniqueResult, pathResult] = await Promise.all([
				PageVisit.aggregate([
					{ $match: matchStage },
					{ $group: { _id: '$ipHash' } },
					{ $count: 'uniqueCount' },
				]),
				PageVisit.aggregate([
					{ $match: matchStage },
					{ $group: { _id: '$path', count: { $sum: 1 } } },
					{ $sort: { count: -1 } },
					{ $limit: 5 },
				]),
			]);

			res.json({
				count: uniqueResult[0]?.uniqueCount || 0,
				byPath: pathResult.map((r) => ({ path: r._id, count: r.count })),
			});
		} catch (error) {
			console.error('Active visitors error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	// 3. Engagement heatmap (24h x 7d matrix)
	app.get('/api/dashboard/engagement-heatmap', authenticate, async (req, res) => {
		try {
			if (!(await checkOverviewPermission(req, 'overview.heatmap'))) {
				return res.status(403).json({ message: 'No permission' });
			}
		const rangeDaysCount = Math.min(
			Math.max(
				parseInt(String(req.query.days), 10) || 30,
				1,
			),
			90,
		);
		const startDate = new Date(Date.now() - rangeDaysCount * 24 * 60 * 60 * 1000);
		const result = await PageVisit.aggregate([
			{ $match: { timestamp: { $gte: startDate }, isBot: false } },
				{
					$group: {
						_id: {
							dayOfWeek: { $dayOfWeek: '$timestamp' },
							hour: { $hour: '$timestamp' },
						},
						count: { $sum: 1 },
					},
				},
			]);

			const matrix: number[][] = [];
			for (let h = 0; h < 24; h++) {
				matrix[h] = new Array(7).fill(0);
			}
			let peakHour = 0;
			let peakDay = 0;
			let maxCount = 0;
			for (const r of result) {
				const hour = r._id.hour;
				const day = r._id.dayOfWeek - 1;
				if (hour >= 0 && hour < 24 && day >= 0 && day < 7) {
					matrix[hour][day] = r.count;
					if (r.count > maxCount) {
						maxCount = r.count;
						peakHour = hour;
						peakDay = day;
					}
				}
			}

			const days = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
			res.json({
				matrix,
				days,
				peakHour: `${String(peakHour).padStart(2, '0')}:00`,
				peakDay: days[peakDay],
				maxCount,
				rangeDays: rangeDaysCount,
			});
		} catch (error) {
			console.error('Heatmap error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	// 4. Berita leaderboard (top by views or comments)
	app.get('/api/dashboard/berita-leaderboard', authenticate, async (req, res) => {
		try {
			if (!(await checkOverviewPermission(req, 'overview.berita_leaderboard'))) {
				return res.status(403).json({ message: 'No permission' });
			}
			const range = (req.query.range as string) || '7d';
			const metricRaw = String(req.query.metric || 'views').toLowerCase();
			const metric = metricRaw === 'comments' ? 'comments' : 'views';
			const now = new Date();
			let startTime: Date | null = null;
			switch (range) {
				case '1d':
					startTime = new Date(now.getTime() - 24 * 60 * 60 * 1000);
					break;
				case '3d':
					startTime = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000);
					break;
				case '30d':
					startTime = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
					break;
				case 'all':
					startTime = null; // all retained data (PageVisit TTL / all comments)
					break;
				case '7d':
				default:
					startTime = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
					break;
			}

			const storage = resolveStorage(req);
			const leaderboard: any[] = [];

			if (metric === 'comments') {
				const match: Record<string, unknown> = { targetType: 'berita' };
				if (startTime) {
					match.createdAt = { $gte: startTime, $lte: now };
				}
				const topCommented = await Comment.aggregate([
					{ $match: match },
					{ $sort: { createdAt: -1 } },
					{
						$group: {
							_id: '$targetId',
							comments: { $sum: 1 },
							latestBody: { $first: '$body' },
							latestAuthor: { $first: '$displayName' },
						},
					},
					{ $sort: { comments: -1 } },
					{ $limit: 10 },
				]);

				for (const row of topCommented) {
					try {
						const berita = await storage.getBeritaById(String(row._id));
						if (!berita) continue;
						const preview = String(row.latestBody || '')
							.replace(/\s+/g, ' ')
							.trim()
							.slice(0, 80);
						leaderboard.push({
							beritaId: String(berita._id),
							title: berita.title,
							slug: berita.slug,
							comments: row.comments,
							publishDate: berita.publishedAt || berita.createdAt,
							latestCommentPreview: preview
								? `${row.latestAuthor || 'Anon'}: ${preview}`
								: '',
						});
					} catch {
						// skip missing
					}
				}
			} else {
				const match: Record<string, unknown> = {
					isBot: false,
					path: { $regex: /^\/berita\// },
				};
				if (startTime) {
					match.timestamp = { $gte: startTime, $lte: now };
				} else {
					match.timestamp = { $lte: now };
				}

				const topPaths = await PageVisit.aggregate([
					{ $match: match },
					{ $group: { _id: '$path', views: { $sum: 1 } } },
					{ $sort: { views: -1 } },
					{ $limit: 10 },
				]);

				for (const p of topPaths) {
					const slug = String(p._id).replace(/^\/berita\//, '');
					try {
						const berita = await storage.getBeritaBySlug(slug);
						if (berita) {
							leaderboard.push({
								beritaId: String(berita._id),
								title: berita.title,
								slug,
								views: p.views,
								publishDate: berita.publishedAt || berita.createdAt,
								path: p._id,
							});
						}
					} catch {
						// skip if not found
					}
				}
			}

			res.json({ leaderboard, range, metric });
		} catch (error) {
			console.error('Berita leaderboard error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	// 5. System health (CPU + RAM + disk + uptime + Node heap)
	app.get('/api/dashboard/system-health', authenticate, async (req, res) => {
		try {
			if (!(await checkOverviewPermission(req, 'overview.system_health'))) {
				return res.status(403).json({ message: 'No permission' });
			}
			const health = await getSystemHealth();
			const canSeeStorage = await checkOverviewPermission(req, 'overview.storage_usage');
			const storage = canSeeStorage ? await getStorageBreakdown() : null;
		res.json({ ...health, storage });
	} catch (error) {
		console.error('System health error:', error);
		res.status(500).json({ message: 'Internal server error' });
	}
});

	// 5a. Process monitor (Task Manager) — hanya situs utama; data proses server tidak untuk tenant
	const PROCESS_SORT_KEYS = ['cpu', 'memBytes', 'diskReadRate', 'diskWriteRate', 'diskPercent', 'sockets', 'threads', 'uptimeSec', 'pid', 'name'] as const;
	app.get('/api/dashboard/processes', authenticate, async (req, res) => {
		try {
			if ((req as any).isTenantRequest || (req as any).tenantStorage) {
				return res.status(404).json({ success: false, message: 'Not found' });
			}
			if (!(await checkOverviewPermission(req, 'overview.process_monitor'))) {
				return res.status(403).json({ success: false, message: 'No permission' });
			}
			const sort = (PROCESS_SORT_KEYS as readonly string[]).includes(String(req.query.sort))
				? (String(req.query.sort) as (typeof PROCESS_SORT_KEYS)[number])
				: 'cpu';
			const dir = req.query.dir === 'asc' ? 1 : -1;
			const limit = Math.min(100, Math.max(5, Number(req.query.limit) || 20));
			const snap = getProcessSnapshot();
			const key = (p: ProcessRow) => (sort === 'diskReadRate' || sort === 'diskWriteRate' ? p.diskReadRate + p.diskWriteRate : p[sort]);
			const sorted = [...snap.processes].sort((a, b) => {
				const x = key(a);
				const y = key(b);
				const c = typeof x === 'string' ? String(x).localeCompare(String(y)) : Number(x) - Number(y);
				// tie-breaker: memori terbesar dulu agar urutan stabil
				return c * dir || b.memBytes - a.memBytes;
			});
			res.setHeader('Cache-Control', 'no-store');
			res.json({ success: true, data: { ...snap, sort, dir: dir === 1 ? 'asc' : 'desc', processes: sorted.slice(0, limit) } });
		} catch (error) {
			console.error('Process monitor error:', error);
			res.status(500).json({ success: false, message: 'Internal server error' });
		}
	});

	// 5b. System health SSE stream — push tiap 2s (real-time, no poll)
	app.get('/api/dashboard/system-health/stream', authenticate, async (req, res) => {
		try {
			if (!(await checkOverviewPermission(req, 'overview.system_health'))) {
				return res.status(403).json({ message: 'No permission' });
			}
			const canSeeStorage = await checkOverviewPermission(req, 'overview.storage_usage');

			res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
			res.setHeader('Cache-Control', 'no-cache');
			res.setHeader('Connection', 'keep-alive');
			res.setHeader('X-Accel-Buffering', 'no');
			res.flushHeaders();

			let closed = false;
			const tick = async () => {
				if (closed) return;
				try {
					const [health, storage] = await Promise.all([
						getSystemHealth(),
						canSeeStorage ? getStorageBreakdown() : null,
					]);
					res.write(`event: health\ndata: ${JSON.stringify({ ...health, storage })}\n\n`);
				} catch {
					// swallow to keep stream alive
				}
			};
			await tick();
			const interval = setInterval(tick, 2000);
			const heartbeat = setInterval(() => {
				if (closed) return;
				try {
					res.write(`: keepalive ${Date.now()}\n\n`);
				} catch {
					// ignore
				}
			}, 25_000);

			req.on('close', () => {
				closed = true;
				clearInterval(interval);
				clearInterval(heartbeat);
			});
		} catch (error) {
			console.error('System health stream error:', error);
			if (!res.headersSent) {
				res.status(500).json({ message: 'Internal server error' });
			}
		}
	});

	// 6. Security monitor (blocked requests, suspicious IPs)
	app.get('/api/dashboard/security-monitor', authenticate, async (req, res) => {
		try {
			if (!(await checkOverviewPermission(req, 'overview.security_monitor'))) {
				return res.status(403).json({ message: 'No permission' });
			}
			const days = Math.min(Math.max(parseInt(String(req.query.days), 10) || 1, 1), 90);
			const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
			const matchStage = { timestamp: { $gte: startDate } };

			const [totalResult, breakdownResult, topIpsResult, timelineResult] = await Promise.all([
				SecurityEvent.aggregate([
					{ $match: matchStage },
					{ $count: 'total' },
				]),
				SecurityEvent.aggregate([
					{ $match: matchStage },
					{ $group: { _id: '$type', count: { $sum: 1 } } },
					{ $sort: { count: -1 } },
				]),
				SecurityEvent.aggregate([
					{ $match: matchStage },
					{
						$group: {
							_id: { ip: '$ip', type: '$type' },
							hits: { $sum: 1 },
						},
					},
					{
						$group: {
							_id: '$_id.ip',
							hits: { $sum: '$hits' },
							types: { $addToSet: '$_id.type' },
						},
					},
					{ $sort: { hits: -1 } },
					{ $limit: 10 },
				]),
				SecurityEvent.aggregate([
					{ $match: matchStage },
					{
						$group: {
							_id: {
								$dateToString: { format: '%H:00', date: '$timestamp' },
							},
							count: { $sum: 1 },
						},
					},
					{ $sort: { _id: 1 } },
				]),
			]);

			const total = totalResult[0]?.total || 0;
			let threatLevel: 'low' | 'medium' | 'high' = 'low';
			if (total > 500) threatLevel = 'high';
			else if (total > 100) threatLevel = 'medium';

			res.json({
				threatLevel,
				totalBlocked24h: total,
				days,
				breakdown: breakdownResult.map((r) => ({ type: r._id, count: r.count })),
				topSuspiciousIps: topIpsResult.map((r) => ({
					ip: r._id,
					hits: r.hits,
					types: r.types,
				})),
				timeline: timelineResult.map((r) => ({ hour: r._id, count: r.count })),
			});
		} catch (error) {
			console.error('Security monitor error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	// 7. Login attempts (failed logins 24h, brute-force, locked)
	app.get('/api/dashboard/login-attempts', authenticate, async (req, res) => {
		try {
			if (!(await checkOverviewPermission(req, 'overview.login_attempts'))) {
				return res.status(403).json({ message: 'No permission' });
			}
			const days = Math.min(Math.max(parseInt(String(req.query.days), 10) || 1, 1), 90);
			const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
			const matchStage = { timestamp: { $gte: startDate } };

			const [totalResult, failedResult, successResult, bruteForceResult, topIpsResult] = await Promise.all([
				LoginAttempt.aggregate([
					{ $match: matchStage },
					{ $count: 'total' },
				]),
				LoginAttempt.aggregate([
					{ $match: { ...matchStage, success: false } },
					{ $count: 'total' },
				]),
				LoginAttempt.aggregate([
					{ $match: { ...matchStage, success: true } },
					{ $count: 'total' },
				]),
				LoginAttempt.aggregate([
					{ $match: { ...matchStage, reason: 'brute_force' } },
					{ $group: { _id: '$ip', attempts: { $sum: 1 } } },
					{ $sort: { attempts: -1 } },
				]),
				LoginAttempt.aggregate([
					{ $match: { ...matchStage, success: false } },
					{ $group: { _id: '$ip', attempts: { $sum: 1 } } },
					{ $sort: { attempts: -1 } },
					{ $limit: 10 },
				]),
			]);

			res.json({
				total: totalResult[0]?.total || 0,
				failed: failedResult[0]?.total || 0,
				successful: successResult[0]?.total || 0,
				days,
				bruteForceIps: bruteForceResult.map((r) => ({
					ip: r._id,
					attempts: r.attempts,
				})),
				topFailedIps: topIpsResult.map((r) => ({
					ip: r._id,
					attempts: r.attempts,
				})),
			});
		} catch (error) {
			console.error('Login attempts error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	// 8. Content performance (published/draft/stale + engagement)
	app.get('/api/dashboard/content-performance', authenticate, async (req, res) => {
		try {
			if (!(await checkOverviewPermission(req, 'overview.content_performance'))) {
				return res.status(403).json({ message: 'No permission' });
			}
			const storage = resolveStorage(req);
			const beritaCount = await storage.getBeritaCount();
			const libraryCount = await storage.getLibraryItemsCount();

			const rangeParam = String(req.query.range || req.query.days || '7d');
			const rangeDaysMap: Record<string, number> = {
				'1d': 1,
				'3d': 3,
				'7d': 7,
				'30d': 30,
				all: 90,
			};
			const parsedDays = parseInt(rangeParam, 10);
			const days = Math.min(
				Math.max(
					rangeDaysMap[rangeParam] ??
						(Number.isFinite(parsedDays) ? parsedDays : 7),
					1,
				),
				90,
			);
			const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
			const totalPageviews = await PageVisit.countDocuments({
				timestamp: { $gte: startDate },
				isBot: false,
			});
			const uniqueVisitors = await PageVisit.distinct('ipHash', {
				timestamp: { $gte: startDate },
				isBot: false,
			});
			const engagementRate =
				uniqueVisitors.length > 0
					? Math.round((totalPageviews / uniqueVisitors.length) * 100) / 100
					: 0;

			res.json({
				berita: {
					total: beritaCount,
				},
				library: {
					total: libraryCount,
				},
				engagementRate,
				totalPageviews7d: totalPageviews,
				uniqueVisitors7d: uniqueVisitors.length,
				days,
			});
		} catch (error) {
			console.error('Content performance error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	// Activity logging endpoint (tenant-aware)
	app.post('/api/dashboard/log-activity', authenticate, async (req, res) => {
		try {
			const { type, action, title, description, entityId, entityTitle, metadata } = req.body || {};
			const activityData = {
				type,
				action,
				title: String(title || '').slice(0, 300),
				description: description ? String(description).slice(0, 1000) : undefined,
				entityId: entityId ? String(entityId).slice(0, 100) : undefined,
				entityTitle: entityTitle ? String(entityTitle).slice(0, 300) : undefined,
				metadata,
				userId: (req.user as any)?._id,
				userName: (req.user as any)?.name || (req.user as any)?.username,
				userRole: (req.user as any)?.role,
			};

			if ((req as any).isTenantRequest) {
				const storage = resolveStorage(req);
				const activity = await storage.logActivity(activityData);
				return res.json(activity);
			}

			const { logActivity } = await import('./models/activity');
			const activity = await logActivity(activityData);
			res.json(activity);
		} catch (error) {
			if ((error as Error)?.name === 'ValidationError') return res.status(400).json({ message: 'Data aktivitas tidak lengkap atau tidak dikenal' });
			console.error('Log activity error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	/** Unggah gambar halaman (logo, foto divisi, filosofi): butuh salah satu izin mengedit isi situs. */
	const requirePageMediaEditor = async (req: Request, res: any, next: any) => {
		const own: string[] = await resolveStorage(req).getUserPermissions(String((req.user as UserWithRole)?._id || ''));
		const accepted = ['profil.edit', 'kelembagaan.edit', 'organization.edit', 'organization.manage_members', 'divisions.create', 'divisions.edit', 'settings.edit', 'home_settings.edit', 'prodi.edit'];
		if (accepted.some((p) => own.includes(p))) return next();
		return res.status(403).json({ message: 'Anda belum punya izin mengunggah gambar halaman' });
	};
	const PAGE_MEDIA_CATEGORIES = ['organization', 'content', 'general'] as const;

	// Endpoint upload gambar filosofi (menggantikan file di attached_assets/filosofi)
	app.post(
		'/api/upload/filosofi',
		authenticate,
		requirePageMediaEditor,
		uploadLimiter,
		uploadMiddleware.single('file'),
		validateFileUpload,
		async (req, res) => {
			try {
				if (!req.file) {
					return res.status(400).json({ message: 'File is required' });
				}
				const key = (req.body.key || '').toString().trim();
				if (!key) {
					return res
						.status(400)
						.json({ message: 'Key is required (e.g. Lingkaran, Bidikan)' });
				}
				const url = await uploadFilosofiImage(
					req.file,
					key,
					tenantCtxFromReq(req),
				);
				res.json({ url });
			} catch (error) {
				console.error('Upload filosofi error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	// Endpoint upload logo himpunan & logo divisi
	app.post(
		'/api/upload',
		authenticate,
		requirePageMediaEditor,
		uploadLimiter,
		uploadMiddleware.single('file'),
		validateFileUpload,
		async (req, res) => {
			try {
				if (!req.file) {
					return res.status(400).json({ message: 'File is required' });
				}

				// Ambil URL file lama untuk dihapus jika ada
				// Nama folder datang dari klien: hanya yang dikenal, dan berkas lama hanya dihapus dari folder yang sama
				const category = PAGE_MEDIA_CATEGORIES.find((k) => k === (req.body.category || 'organization'));
				if (!category) {
					return res.status(400).json({ message: 'Kategori unggahan tidak dikenal' });
				}
				const oldFileUrl = String(req.body.oldFileUrl || '').includes(`/${category}/`) ? String(req.body.oldFileUrl) : undefined;

				// Simpan di attached_assets dengan kategori yang sesuai
				const imageUrl = await uploadHandler(
					req.file,
					true,
					category,
					oldFileUrl,
					undefined,
					tenantCtxFromReq(req),
				);
				res.json({ url: imageUrl });
			} catch (error) {
				console.error('Upload logo error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	// Folder contents endpoint - kept for potential future use
	app.post('/api/gdrive/folder-contents', gdriveProxyRateLimiter, async (req, res) => {
		try {
			const { folderId, url } = req.body;

			if (!folderId && !url) {
				return res.status(400).json({
					message: 'Either folderId or url is required',
				});
			}

			const {
				extractFileId,
				getFolderContents,
				isValidGoogleDriveUrl,
				isFolderUrl,
			} = await import('./googleDrive');

			let targetFolderId = folderId;

			if (url && !folderId) {
				if (!isValidGoogleDriveUrl(url)) {
					return res.status(400).json({
						message: 'Invalid Google Drive URL format',
					});
				}

				if (!isFolderUrl(url)) {
					return res.status(400).json({
						message: 'URL must be a folder URL',
					});
				}

				targetFolderId = extractFileId(url);
				if (!targetFolderId) {
					return res.status(400).json({
						message: 'Could not extract folder ID from URL',
					});
				}
			}

			// folderId yang dikirim langsung klien wajib berbentuk id Drive.
			// Tanpa validasi ini nilainya diteruskan apa adanya ke Google API.
			if (typeof targetFolderId === 'string' && targetFolderId.trim()) {
				const trimmed = targetFolderId.trim();
				if (!/^[A-Za-z0-9_-]{10,}$/.test(trimmed)) {
					console.warn(
						`[gdrive-folder] folderId tidak valid: ${trimmed.slice(0, 40)}`,
					);
					return res.status(400).json({ message: 'folderId tidak valid' });
				}
				targetFolderId = trimmed;
			}

			const contents = await getFolderContents(targetFolderId);

			res.json({
				contents,
				folderId: targetFolderId,
			});
		} catch (error) {
			console.error('Get folder contents error:', error);
			res.status(500).json({
				message: 'Internal server error',
			});
		}
	});

	// Test route untuk API protection — hanya di luar produksi (tidak boleh
	// memberi tahu klien aturan middleware internal; lihat SOP 12 §2).
	if (process.env.NODE_ENV !== 'production') {
		app.get('/api/test/protection', (req, res) => {
			res.json({
				message: 'This route should be protected by API protection middleware',
			});
		});
	}

	app.use('/api/chat', chatRouter);
	// Akun pembeli toko (terpisah dari akun staf)
	app.use('/api/buyer', buyerRouter);
	// Karya Mahasiswa TI (akun mahasiswa terpisah dari staf & pembeli; situs utama saja)
	app.use('/api/karya', karyaRouter);
	app.use('/api/assets/trash', mediaTrashRouter);
	app.use('/api/recycle', recycleRouter);
	app.use('/api/embed-domains', embedDomainsRouter);
	// Info link verifikasi email (kode + link sekali pakai)
	app.use('/api/verify', verifyRouter);
	// Shortlink mahasiswa /go/:slug → 302 (hanya yang aktif, pemilik aktif, fitur aktif). Tidak ada → lanjut ke SPA (404).
	app.get('/go/:slug', async (req, res, next) => {
		try {
			const { resolveShortlink } = await import('./routes/karya');
			const target = await resolveShortlink(req.params.slug);
			if (!target) return next();
			res.set('X-Robots-Tag', 'noindex');
			res.set('Cache-Control', 'no-store');
			return res.redirect(302, target);
		} catch {
			return next();
		}
	});
	app.use('/api/ai', aiEnhanceRouter);
	app.use('/api/comments', commentRouter);
	app.use('/api/feedback', feedbackRouter);
	app.use('/api/system-errors', systemErrorRouter);
	// Server Monitor API (read-only, API key). Docs: docs/api/monitor-api.md
	app.use('/api/monitor/v1', monitorRouter);
	app.use('/api/store', storeRouter);
	app.use('/api/notifications', notificationRouter);
	app.use('/api/sharing', sharingRouter);
	app.use('/api/social-feed', socialFeedRouter);

	// SPA Routing - Handle all frontend routes
	// This ensures that routes like /dashboard, /berita, etc. work correctly
	app.get('*', (req, res, next) => {
		// Skip API routes
		if (req.path.startsWith('/api/')) {
			return next();
		}

		// Skip static files
		if (req.path.includes('.')) {
			return next();
		}

		// For all other routes, serve the main app
		// This will be handled by Vite middleware in development
		// or static file serving in production
		next();
	});

	// Role Management API endpoints
	app.get(
		'/api/roles',
		authenticate,
		requirePermission('roles.view'),
		async (req, res) => {
			try {
				const roles = await resolveStorage(req).getAllRoles();
				res.json(roles);
			} catch (error) {
				console.error('Error getting roles:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	// Public (authenticated) role levels: expose minimal info for UI hierarchy and filtering
	app.get('/api/roles/levels', authenticate, async (req, res) => {
		try {
			const roles = await resolveStorage(req).getAllRoles();
			const minimal = roles
				.filter((r: any) => typeof r?.level === 'number')
				.map((r: any) => ({
					_id: r._id,
					name: r.name,
					displayName: r.displayName,
					level: r.level,
				}));
			res.json(minimal);
		} catch (error) {
			console.error('Error getting role levels:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	// Roles that current user is allowed to assign (no need roles.view)
	// Returned with requesterLevel to support consistent client-side logic
	app.get('/api/roles/assignable', authenticate, async (req, res) => {
		try {
			const storage = resolveStorage(req);
			const allRoles = await storage.getAllRoles();
			const requesterRoleName = ((req.user as any)?.role || '').toString();

			let requesterRole = allRoles.find(
				(r: any) =>
					(r?.name || '').toString().toLowerCase() ===
					requesterRoleName.toLowerCase(),
			);

			if (!requesterRole) {
				try {
					requesterRole = await storage.getRoleByName(requesterRoleName);
				} catch (_) {
					// ignore
				}
			}

			const requesterLevel =
				typeof (requesterRole as any)?.level === 'number'
					? (requesterRole as any).level
					: 999;

			const roles = allRoles
				.filter((r: any) => typeof r?.level === 'number')
				.filter((r: any) => r.level > requesterLevel)
				.sort((a: any, b: any) => a.level - b.level);

			res.json({ roles, requesterLevel });
		} catch (error) {
			console.error('Error getting assignable roles:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	app.post(
		'/api/roles',
		authenticate,
		requirePermission('roles.create'),
		async (req, res) => {
			try {
				const { name, displayName, description, level, permissions } = req.body;

				// Validate required fields
				if (!name || !displayName || !level) {
					return res
						.status(400)
						.json({ message: 'Name, displayName, and level are required' });
				}

				const creatorStorage = resolveStorage(req);
				const creatorLevel = roleLevelOf(
					(req.user as UserWithRole)?.role || '',
					await buildRoleLevelMap(creatorStorage),
				);
				if (!Number.isFinite(Number(level)) || Number(level) <= creatorLevel) {
					return res
						.status(403)
						.json({ message: 'Anda hanya bisa membuat peran di bawah level Anda' });
				}
				const beyondCreate = await permissionsBeyond(req, creatorStorage, permissions);
				if (beyondCreate.length > 0) {
					return res.status(403).json({ message: 'Peran baru tidak boleh berisi izin yang tidak Anda miliki', permissions: beyondCreate });
				}

				const roleData = {
					name,
					displayName,
					description: description || '',
					level,
					permissions: permissions || [],
					createdBy: (req.user as UserWithRole)?._id || '',
				};

				const role = await resolveStorage(req).createRole(roleData);
				res.status(201).json(role);
			} catch (error) {
				if ((error as { code?: number })?.code === 11000) return res.status(409).json({ message: 'Peran dengan nama itu sudah ada' });
				console.error('Error creating role:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	// Create role with automatic level shifting (requires only roles.create)
	app.post(
		'/api/roles/create-with-shift',
		authenticate,
		requirePermission('roles.create'),
		async (req, res) => {
			try {
				const { name, displayName, description, level, permissions } = req.body;

				if (!name || !displayName || !level) {
					return res
						.status(400)
						.json({ message: 'Name, displayName, and level are required' });
				}

				// Get current user level
				// Cari role user secara akurat berdasarkan nama role di user
				const roleStorage = resolveStorage(req);
				const currentUserRoleName = (req.user as any)?.role || '';
				const allRolesForLevel = await roleStorage.getAllRoles();
				const foundUserRole = allRolesForLevel.find(
					(r: any) =>
						(r?.name || '').toString() === currentUserRoleName.toString(),
				);
				const userLevel =
					typeof foundUserRole?.level === 'number' ? foundUserRole.level : 999;

				if (typeof level !== 'number' || level <= userLevel) {
					return res.status(403).json({
						message:
							'You can only create roles with a lower privilege (greater level number) than your own',
					});
				}

				const beyondShift = await permissionsBeyond(req, roleStorage, permissions);
				if (beyondShift.length > 0) {
					return res.status(403).json({ message: 'Peran baru tidak boleh berisi izin yang tidak Anda miliki', permissions: beyondShift });
				}

				const allRoles = await roleStorage.getAllRoles();
				const toShift = allRoles
					.filter((r: any) => typeof r.level === 'number' && r.level >= level)
					.sort((a: any, b: any) => (b.level || 0) - (a.level || 0));

				for (const r of toShift) {
					await roleStorage.updateRole(String(r._id), {
						level: (r.level as number) + 1,
					});
				}

				const roleData = {
					name,
					displayName,
					description: description || '',
					level,
					permissions: permissions || [],
					createdBy: (req.user as any)?._id || '',
				};

				const role = await roleStorage.createRole(roleData);
				res.status(201).json(role);
			} catch (error) {
				console.error('Create role with shift error:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	app.put(
		'/api/roles/:id',
		authenticate,
		requirePermission('roles.edit'),
		async (req, res) => {
			try {
				const { id } = req.params;
				const { displayName, description, permissions, level } = req.body;

				const roleStorage = resolveStorage(req);
				const currentRole = await roleStorage.getRoleByName(
					(req.user as UserWithRole)?.role || '',
				);
				if (!currentRole) {
					return res
						.status(404)
						.json({ message: 'Current user role not found' });
				}

				const rolesByLevel = await buildRoleLevelMap(roleStorage);
				const allRoles = (await roleStorage.getAllRoles()) as any[];
				const targetRoleDoc = allRoles.find(
					(r: any) => String(r?._id || r?.id) === String(id),
				);
				if (!targetRoleDoc) {
					return res.status(404).json({ message: 'Role not found' });
				}

				// Role paling atas (owner) tidak boleh diedit levelnya/diturunkan.
				if (isTopRole(targetRoleDoc.name, rolesByLevel)) {
					return res.status(403).json({
						message:
							'Role pemilik (owner / level tertinggi) tidak dapat diubah, termasuk oleh pemiliknya sendiri.',
					});
				}
				// Role kustom yang sedang mencapai level tertinggi juga dilindungi.
				if (
					typeof targetRoleDoc.level === 'number' &&
					targetRoleDoc.level <= TOP_ROLE_LEVEL
				) {
					return res.status(403).json({
						message:
							'Role pada level tertinggi tidak dapat diubah. Hanya boleh ada satu pemilik.',
					});
				}

				// Tidak boleh menaikkan level role ke level milik sendiri atau di atasnya,
				// dan tidak boleh mengedit role yang levelnya lebih tinggi/sama dengan milik sendiri.
				const requesterLevel = roleLevelOf((req.user as UserWithRole)?.role || '', rolesByLevel);
				if (typeof targetRoleDoc.level === 'number' && targetRoleDoc.level <= requesterLevel) {
					return res.status(403).json({
						message: 'Anda hanya dapat mengedit role di bawah level Anda',
					});
				}
				if (typeof level === 'number' && level <= requesterLevel) {
					return res.status(403).json({
						message: 'Anda tidak dapat menaikkan role ke level Anda atau di atasnya',
					});
				}

				// Izin yang sudah ada di peran itu boleh tetap; yang baru harus dimiliki pengubahnya
				const beyondEdit = await permissionsBeyond(req, roleStorage, permissions, targetRoleDoc.permissions || []);
				if (beyondEdit.length > 0) {
					return res.status(403).json({ message: 'Anda tidak bisa memberikan izin yang tidak Anda miliki', permissions: beyondEdit });
				}

				const updateData: any = {
					displayName,
					description,
					permissions,
					updatedAt: new Date(),
				};

				// Only update level if provided
				if (level !== undefined) {
					updateData.level = level;
				}

				const role = await roleStorage.updateRole(id, updateData);
				if (!role) {
					return res.status(404).json({ message: 'Role not found' });
				}

				res.json(role);
			} catch (error) {
				console.error('Error updating role:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	app.delete(
		'/api/roles/:id',
		authenticate,
		requirePermission('roles.delete'),
		async (req, res) => {
			try {
				const { id } = req.params;

				const deleteStorage = resolveStorage(req);
				const doomedRole = ((await deleteStorage.getAllRoles()) as any[]).find((r) => String(r?._id || r?.id) === String(id));
				if (!doomedRole) {
					return res.status(404).json({ message: 'Role not found' });
				}
				if (!canManageRole((req.user as UserWithRole)?.role || '', doomedRole.name, await buildRoleLevelMap(deleteStorage))) {
					return res.status(403).json({ message: 'Anda hanya bisa menghapus peran di bawah level Anda' });
				}

				const role = await deleteStorage.deleteRole(id);
				if (!role) {
					return res.status(404).json({ message: 'Role not found' });
				}

				res.json({ message: 'Role deleted successfully' });
			} catch (error) {
				console.error('Error deleting role:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	// Permission Management API endpoints
	app.get(
		'/api/permissions',
		authenticate,
		requirePermission('roles.view'),
		async (req, res) => {
			try {
				const permissions = await resolveStorage(req).getAllPermissions();
				res.json(permissions);
			} catch (error) {
				console.error('Error getting permissions:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	app.post(
		'/api/permissions',
		authenticate,
		requirePermission('roles.create'),
		async (req, res) => {
			try {
				const { name, displayName, description, category } = req.body;

				if (!name || !displayName || !category) {
					return res
						.status(400)
						.json({ message: 'Name, displayName, and category are required' });
				}

				const permissionData = {
					name,
					displayName,
					description: description || '',
					category,
				};

				const permission =
					await resolveStorage(req).createPermission(permissionData);
				res.status(201).json(permission);
			} catch (error) {
				console.error('Error creating permission:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	// Division Management API endpoints
	app.get(
		'/api/divisions',
		authenticate,
		async (req, res) => {
			try {
				const period =
					typeof req.query.period === 'string' ? req.query.period.trim() : '';
				const divisions = await resolveStorage(req).getAllDivisions(
					period || undefined,
				);
				res.json(divisions);
			} catch (error) {
				console.error('Error getting divisions:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	// Get available positions (positions that are not assigned to any division for this period)
	app.get(
		'/api/divisions/available-positions',
		authenticate,
		async (req, res) => {
			try {
				const storage = resolveStorage(req);
				const period =
					typeof req.query.period === 'string' ? req.query.period.trim() : '';
				if (!period) {
					return res.status(400).json({
						message:
							'Query period wajib diisi untuk mengambil jabatan tersedia.',
					});
				}
				const divisions = await storage.getAllDivisions(period || undefined);
				const allAssignedPositions = new Set();

				divisions.forEach((division: any) => {
					if (division.positions) {
						division.positions.forEach((position: string) => {
							allAssignedPositions.add(position);
						});
					}
				});

				const availablePositions: string[] = [];
				const posList = await storage.getPositionsByPeriod(period);
				for (const position of posList || []) {
					const nm = (position as any).name;
					if (nm && !allAssignedPositions.has(nm)) {
						availablePositions.push(nm);
					}
				}

				const uniqueAvailablePositions = Array.from(
					new Set(availablePositions),
				);

				res.json(uniqueAvailablePositions);
			} catch (error) {
				console.error('Error getting available positions:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	app.post('/api/divisions/copy', authenticate, requirePermission('divisions.create'), async (req, res) => {
		try {
			const { sourcePeriod, targetPeriod } = req.body || {};
			if (!sourcePeriod || !targetPeriod) {
				return res
					.status(400)
					.json({ message: 'sourcePeriod dan targetPeriod wajib diisi' });
			}
			await resolveStorage(req).copyDivisionsFromPeriod(
				String(sourcePeriod),
				String(targetPeriod),
			);
			res.json({ message: 'Divisi disalin ke periode tujuan' });
		} catch (error: any) {
			console.error('Error copying divisions:', error);
			res.status(500).json({
				message: error?.message || 'Internal server error',
			});
		}
	});

	app.post(
		'/api/divisions',
		authenticate,
		requirePermission('divisions.create', 'kelembagaan.edit'),
		async (req, res) => {
			try {
				const {
					name,
					displayName,
					description,
					positions,
					color,
					logo,
					period: bodyPeriod,
				} = req.body;

				if (!name || !displayName) {
					return res.status(400).json({
						message: 'Name and displayName are required',
					});
				}

				const divStorage = resolveStorage(req);
				const periods = await divStorage.getOrganizationPeriods();
				const period =
					(typeof bodyPeriod === 'string' && bodyPeriod.trim()) ||
					(periods[0] ?? '');
				if (
					!period ||
					!isValidPeriodRange(period) ||
					!periods.includes(period)
				) {
					return res.status(400).json({
						message:
							'Periode divisi tidak valid. Buat periode dulu sebelum menambah divisi.',
					});
				}

				const existingDivisions = await divStorage.getAllDivisions(period);
				if (existingDivisions.some((d: any) => d.name === name)) {
					return res.status(400).json({
						message: 'Divisi dengan nama ini sudah ada untuk periode tersebut',
					});
				}
				const periodPositions = await divStorage.getPositionsByPeriod(period);
				const allowedPositions = Array.isArray(periodPositions)
					? periodPositions.map((item: any) => item.name)
					: [];
				const invalidPositions = (positions || []).filter(
					(item: string) => !allowedPositions.includes(item),
				);
				if (invalidPositions.length > 0) {
					return res.status(400).json({
						message: `Ada jabatan yang belum terdaftar di periode ${period}: ${invalidPositions.join(', ')}`,
					});
				}

				const division = await divStorage.createDivision({
					name,
					period,
					displayName,
					description: description || '',
					positions: positions || [],
					sortOrder: Date.now(),
					color: color || '#3B82F6',
					logo: logo || '',
				});

				res.status(201).json(division);
			} catch (error) {
				console.error('Error creating division:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	app.put(
		'/api/divisions/:id([0-9a-fA-F]{24})', // hanya id, supaya `/order` sampai ke rutenya sendiri
		authenticate,
		requirePermission('divisions.edit', 'kelembagaan.edit'),
		async (req, res) => {
			try {
				const { id } = req.params;
				const { displayName, description, positions, color, logo } = req.body;
				const storage = resolveStorage(req);
				const existingDivision = await storage.getDivisionById(id);
				if (!existingDivision) {
					return res.status(404).json({ message: 'Division not found' });
				}
				const period = (existingDivision as any).period;
				const periodPositions = await storage.getPositionsByPeriod(period);
				const allowedPositions = Array.isArray(periodPositions)
					? periodPositions.map((item: any) => item.name)
					: [];
				const invalidPositions = (positions || []).filter(
					(item: string) => !allowedPositions.includes(item),
				);
				if (invalidPositions.length > 0) {
					return res.status(400).json({
						message: `Ada jabatan yang belum terdaftar di periode ${period}: ${invalidPositions.join(', ')}`,
					});
				}

				const updateData: any = {
					displayName,
					description,
					positions,
					color,
					logo,
					sortOrder: (existingDivision as any).sortOrder ?? Date.now(),
					updatedAt: new Date(),
				};

				const division = await storage.updateDivision(id, updateData);

				res.json(division);
			} catch (error) {
				console.error('Error updating division:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	app.put(
		'/api/divisions/order',
		authenticate,
		requirePermission('divisions.edit', 'kelembagaan.edit'),
		async (req, res) => {
			try {
				const storage = resolveStorage(req);
				const period =
					typeof req.body?.period === 'string' ? req.body.period.trim() : '';
				const orders = Array.isArray(req.body?.orders) ? req.body.orders : [];
				if (!period || !isValidPeriodRange(period)) {
					return res.status(400).json({ message: 'Periode tidak valid.' });
				}
				if (!orders.length) {
					return res
						.status(400)
						.json({ message: 'orders wajib berupa array.' });
				}
				const normalized = orders
					.filter(
						(item: any) => item?.id && Number.isFinite(Number(item.sortOrder)),
					)
					.map((item: any) => ({
						id: String(item.id),
						sortOrder: Number(item.sortOrder),
					}));
				const updated = await storage.updateDivisionOrders(period, normalized);
				res.json(updated);
			} catch (error) {
				console.error('Error updating division orders:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	app.delete(
		'/api/divisions/:id',
		authenticate,
		requirePermission('divisions.delete'),
		async (req, res) => {
			try {
				const { id } = req.params;

				const division = await resolveStorage(req).deleteDivision(id);
				if (!division) {
					return res.status(404).json({ message: 'Division not found' });
				}

				res.json({ message: 'Division deleted successfully' });
			} catch (error) {
				console.error('Error deleting division:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	// User Role Assignment API
	app.put(
		'/api/users/:id/role',
		authenticate,
		requirePermission('roles.assign'),
		async (req, res) => {
			try {
				const { id } = req.params;
				const { role } = req.body;

				if (!role) {
					return res.status(400).json({ message: 'Role is required' });
				}

				const storage = resolveStorage(req);
				const rolesByLevel = await buildRoleLevelMap(storage);
				const requesterRole = (req.user as UserWithRole)?.role || '';

				const targetUser = await storage.getUserById(id);
				if (!targetUser) {
					return res.status(404).json({ message: 'User not found' });
				}

				// Role paling atas (owner) tidak boleh diubah/diturunkan siapa pun,
				// termasuk oleh pemiliknya sendiri lewat halaman Profil.
				const immutable = assertTopRoleImmutable(targetUser.role, role, rolesByLevel);
				if (!immutable.ok) {
					return res.status(403).json({ message: immutable.message });
				}

				// Cek hierarki dua arah: boleh mengubah target, dan boleh memberikan role baru.
				if (!canManageRole(requesterRole, targetUser.role, rolesByLevel)) {
					return res.status(403).json({
						message: 'Anda tidak berwenang mengubah role pengguna ini',
					});
				}
				if (!canManageRole(requesterRole, role, rolesByLevel)) {
					return res
						.status(403)
						.json({ message: 'You cannot assign this role' });
				}

				const user = await storage.updateUser(id, { role });
				if (!user) {
					return res.status(404).json({ message: 'User not found' });
				}

				res.json(user);
			} catch (error) {
				console.error('Error assigning role:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	// ══════════════════════════════════════════════════════════════
	// PERMISSION OVERRIDES PER USER
	// ══════════════════════════════════════════════════════════════

	app.get(
		'/api/users/:id/permission-overrides',
		authenticate,
		requirePermission('roles.edit_other'),
		async (req, res) => {
			try {
				const { id } = req.params;
				const storage = resolveStorage(req);

				const targetUser = await storage.getUserById(id);
				if (!targetUser) {
					return res.status(404).json({ message: 'User not found' });
				}

				if (
					!canManageRole(
						(req.user as UserWithRole)?.role || '',
						targetUser.role,
						await buildRoleLevelMap(storage),
					)
				) {
					return res.status(403).json({
						message:
							'You can only manage overrides for users with a lower role',
					});
				}

				const overrides = await storage.getUserPermissionOverrides(id);
				const basePermissions = await storage.getUserBasePermissions(id);
				res.json({ overrides, basePermissions });
			} catch (error) {
				console.error('Error getting permission overrides:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	app.put(
		'/api/users/:id/permission-overrides',
		authenticate,
		requirePermission('roles.edit_other'),
		async (req, res) => {
			try {
				const { id } = req.params;
				const storage = resolveStorage(req);
				const { allow, deny } = req.body;

				if (!Array.isArray(allow) || !Array.isArray(deny)) {
					return res
						.status(400)
						.json({ message: 'allow and deny must be arrays of strings' });
				}

				const targetUser = await storage.getUserById(id);
				if (!targetUser) {
					return res.status(404).json({ message: 'User not found' });
				}

				if (
					!canManageRole(
						(req.user as UserWithRole)?.role || '',
						targetUser.role,
						await buildRoleLevelMap(storage),
					)
				) {
					return res.status(403).json({
						message:
							'You can only manage overrides for users with a lower role',
					});
				}

				const allPermissions = await storage.getAllPermissions();
				const validNames = new Set(allPermissions.map((p: any) => p.name));
				const invalidAllow = allow.filter((p: string) => !validNames.has(p));
				const invalidDeny = deny.filter((p: string) => !validNames.has(p));
				if (invalidAllow.length > 0 || invalidDeny.length > 0) {
					return res.status(400).json({
						message: 'Invalid permission names',
						invalidAllow,
						invalidDeny,
					});
				}

				const beyondAllow = await permissionsBeyond(req, storage, allow, (await storage.getUserPermissionOverrides(id)).allow);
				if (beyondAllow.length > 0) {
					return res.status(403).json({ message: 'Anda tidak bisa memberikan izin yang tidak Anda miliki', permissions: beyondAllow });
				}

				const denySet = new Set(deny);
				const cleanAllow = allow.filter((p: string) => !denySet.has(p));

				if (storage.updateUserPermissionOverrides) {
					await storage.updateUserPermissionOverrides(id, {
						allow: cleanAllow,
						deny,
					});
				} else {
					await storage.updateUser(id, {
						permissionOverrides: { allow: cleanAllow, deny },
					});
				}

				const effectivePermissions = await storage.getUserPermissions(id);

				res.json({
					message: 'Permission overrides updated',
					overrides: { allow: cleanAllow, deny },
					effectivePermissions,
				});
			} catch (error) {
				console.error('Error updating permission overrides:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	// Get current user permissions (tenant-aware)
	app.get('/api/auth/permissions', authenticate, async (req, res) => {
		try {
			const permissions = await resolveStorage(req).getUserPermissions(
				(req.user as UserWithRole)?._id || '',
			);
			res.json({ permissions });
		} catch (error) {
			console.error('Error getting user permissions:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	// Refresh user permissions (tenant-aware)
	app.post('/api/auth/refresh-permissions', authenticate, async (req, res) => {
		try {
			const permissions = await resolveStorage(req).getUserPermissions(
				(req.user as UserWithRole)?._id || '',
			);
			res.json({ permissions });
		} catch (error) {
			console.error('Error refreshing user permissions:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	// Owner-only: recompute owner role permissions
	app.post(
		'/api/admin/permissions/recompute-owner',
		authenticate,
		async (req, res) => {
			try {
				const user = req.user as UserWithRole;
				if (user.role !== 'owner') {
					return res
						.status(403)
						.json({ message: 'Only owner can run this action' });
				}
				const storage = resolveStorage(req);
				const allPerms = await storage.getAllPermissions();
				const allNames = allPerms.map((p: any) => p.name);
				const allRoles = await storage.getAllRoles();
				const ownerRole = allRoles.find((r: any) => r.name === 'owner');
				if (ownerRole) {
					await storage.updateRole(String(ownerRole._id), {
						permissions: allNames,
						updatedAt: new Date(),
					});
				}
				res.json({
					message: `Owner role updated with ${allNames.length} permissions`,
					permissions: allNames,
				});
			} catch (error) {
				console.error('Error recomputing owner permissions:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	// ══════════════════════════════════════════════════════════════
	// EVENT YEAR API
	// ══════════════════════════════════════════════════════════════

	app.get('/api/event-years', async (req, res) => {
		try {
			const years = await resolveStorage(req).getAllEventYears();
			res.json(years);
		} catch (error) {
			console.error('Error getting event years:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	app.post(
		'/api/event-years',
		authenticate,
		requirePermission('events.years_admin'),
		async (req, res) => {
			try {
				const { year } = req.body;
				if (!year || typeof year !== 'number') {
					return res.status(400).json({ message: 'Year (number) is required' });
				}
				const doc = await resolveStorage(req).createEventYear({
					year,
					isActiveOnHome: false,
				});
				res.status(201).json(doc);
			} catch (error: any) {
				if (error?.code === 11000) {
					return res.status(409).json({ message: 'Year already exists' });
				}
				console.error('Error creating event year:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	app.patch(
		'/api/event-years/:id',
		authenticate,
		requirePermission('events.years_admin'),
		async (req, res) => {
			try {
				const { id } = req.params;
				const doc = await resolveStorage(req).updateEventYear(id, req.body);
				if (!doc)
					return res.status(404).json({ message: 'Event year not found' });
				res.json(doc);
			} catch (error) {
				console.error('Error updating event year:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	app.patch(
		'/api/event-years/:id/activate',
		authenticate,
		requirePermission('events.years_admin'),
		async (req, res) => {
			try {
				const { id } = req.params;
				// Check multi-year mode from settings
				const storage = resolveStorage(req);
				const settings = await storage.getSettings();
				const multiYear = settings?.eventsAllowMultipleYearsOnHome === true;
				let doc;
				if (multiYear) {
					doc = await storage.toggleEventYearActive(id, true);
				} else {
					doc = await storage.setActiveEventYear(id);
				}
				if (!doc)
					return res.status(404).json({ message: 'Event year not found' });
				res.json(doc);
			} catch (error) {
				console.error('Error activating event year:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	app.patch(
		'/api/event-years/:id/deactivate',
		authenticate,
		requirePermission('events.years_admin'),
		async (req, res) => {
			try {
				const { id } = req.params;
				const doc = await resolveStorage(req).toggleEventYearActive(id, false);
				if (!doc)
					return res.status(404).json({ message: 'Event year not found' });
				res.json(doc);
			} catch (error) {
				console.error('Error deactivating event year:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	app.get(
		'/api/event-years/:id/events-count',
		authenticate,
		async (req, res) => {
			try {
				const { id } = req.params;
				const m = resolveModels(req);
				const total = await m.Event.countDocuments({ yearId: id });
				res.json({ count: total });
			} catch (error) {
				console.error('Error counting events for year:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	app.delete(
		'/api/event-years/:id',
		authenticate,
		requirePermission('events.years_admin'),
		async (req, res) => {
			try {
				const { id } = req.params;
				const storage = resolveStorage(req);
				const tCtx = tenantCtxFromReq(req);
				const { deleteEventFileTree } = await import('./upload');

				const m = resolveModels(req);
				const allEvents: any[] = await m.Event.find({ yearId: id }).lean();

				for (const ev of allEvents) {
					await cleanupSingleEventFiles(ev, tCtx);
					const parentId = ev.parentId ? String(ev.parentId) : null;
					await deleteEventFileTree(String(ev._id), parentId, tCtx).catch(
						() => {},
					);
				}

				await storage.deleteEventYear(id);
				res.json({ message: 'Event year deleted' });
			} catch (error) {
				console.error('Error deleting event year:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	// ══════════════════════════════════════════════════════════════
	// EVENT API
	// ══════════════════════════════════════════════════════════════

	app.get('/api/events/published', async (req, res) => {
		try {
			const events = await resolveStorage(req).getPublishedEventsAllYears();
			res.json(events);
		} catch (error) {
			console.error('Error getting published events:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	app.get('/api/events/active-home', async (req, res) => {
		try {
			const data = await resolveStorage(req).getEventsForHome();
			if (!data) return res.json({ year: null, events: [] });
			// Enrich byline multi-owner untuk event cards (satu batch untuk semua node).
			try {
				const home = data as any;
				const roots: any[] = Array.isArray(home.events) ? [...home.events] : [];
				if (Array.isArray(home.years)) {
					for (const y of home.years) {
						if (Array.isArray(y.events)) roots.push(...y.events);
					}
				}
				await enrichEventTreesWithAuthors(roots, resolveModels(req));
			} catch (e) {
				console.warn('Failed to enrich event authors:', e);
			}

			res.json(data);
		} catch (error) {
			console.error('Error getting active home events:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	app.get('/api/events/by-year/:year', async (req, res) => {
		try {
			const year = parseInt(req.params.year, 10);
			if (isNaN(year)) return res.status(400).json({ message: 'Invalid year' });
			const parentOnly = req.query.parentOnly === 'true';
			const data = await resolveStorage(req).getEventsByYear(year, parentOnly);
			if (!data) return res.status(404).json({ message: 'Year not found' });
			res.json(data);
		} catch (error) {
			console.error('Error getting events by year:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	app.get('/api/events', authenticate, async (req, res) => {
		try {
			const m = resolveModels(req);
			const storage = resolveStorage(req);
			await expirePendingShares(m.PostSharing, m.UserNotification, storage);

			const { yearId, parentId } = req.query;
			if (!yearId)
				return res.status(400).json({ message: 'yearId is required' });
			const pId =
				parentId === 'null' || parentId === ''
					? null
					: (parentId as string | undefined);

			const userId = (req.user as UserWithRole)._id;
			const SharingModel = m.PostSharing;
			const permissions = await storage.getUserPermissions(String(userId));

			let authorIdFilter: string | null = null;
			// Tanpa izin event sama sekali: hanya event yang dibagikan, bukan seluruh event tahun itu
			let sharedOnly = false;
			let includeSharedIds: string[] = [];
			const approvedPermissionMap = new Map<string, 'view' | 'edit'>();
			let pendingIdSet = new Set<string>();

			if (!permissions.includes('events.view_others')) {
				if (
					permissions.includes('events.view') ||
					permissions.includes('events.edit') ||
					permissions.includes('events.create')
				) {
					authorIdFilter = userId;
				} else {
					sharedOnly = true;
				}

				const now = new Date();
				const sharedApproved = await SharingModel.find({
					entityType: 'events',
					targetId: userId,
					status: 'approved',
				}).lean();
				const sharedPending = await SharingModel.find({
					entityType: 'events',
					status: 'pending',
					expiresAt: { $gt: now },
					targetId: userId,
				}).lean();
				includeSharedIds = Array.from(
					new Set([
						...(sharedApproved as { entityId: unknown }[]).map((s) =>
							String(s.entityId),
						),
						...(sharedPending as { entityId: unknown }[]).map((s) =>
							String(s.entityId),
						),
					]),
				);
				for (const s of sharedApproved) {
					const eid = String(s.entityId);
					const perm = s.permission === 'edit' ? 'edit' : 'view';
					if (!approvedPermissionMap.has(eid) || perm === 'edit') {
						approvedPermissionMap.set(eid, perm);
					}
				}
				pendingIdSet = new Set(
					(sharedPending as { entityId: unknown }[]).map((s) =>
						String(s.entityId),
					),
				);

				// If current parent (or any ancestor) is shared, sub-event list under it should be accessible too.
				if (
					pId &&
					(await hasApprovedSharing(
						'events',
						String(pId),
						userId.toString(),
						'view',
						req,
					))
				) {
					authorIdFilter = null;
					sharedOnly = false;
				}

				if (!authorIdFilter && includeSharedIds.length === 0) {
					return res.status(403).json({
						message: 'You do not have permission to view events',
					});
				}
			}

			const events = sharedOnly
				? []
				: await storage.getEventsByYearId(yearId as string, pId, authorIdFilter);

			if (includeSharedIds.length > 0) {
				const existingIds = new Set(events.map((e: any) => String(e._id)));
				for (const sid of includeSharedIds) {
					if (!existingIds.has(sid)) {
						const ev = await storage.getEventById(sid);
						if (ev && String((ev as any).yearId) === yearId) {
							const matchParent =
								pId === null
									? !(ev as any).parentId
									: String((ev as any).parentId) === pId;
							if (matchParent) events.push(approvedPermissionMap.has(sid) ? ev : pendingSharePreview(ev));
						}
					}
				}
			}

			const resolveEffectivePermission = async (
				eventItem: any,
			): Promise<'view' | 'edit' | undefined> => {
				let current: any = eventItem;
				while (current) {
					const id = String(current._id || current.id);
					const perm = approvedPermissionMap.get(id);
					if (perm) return perm;
					if (!(current as any).parentId) break;
					current = await storage.getEventById(
						String((current as any).parentId),
					);
				}
				return undefined;
			};

			const resolveHasPending = async (eventItem: any): Promise<boolean> => {
				let current: any = eventItem;
				while (current) {
					const id = String(current._id || current.id);
					if (pendingIdSet.has(id)) return true;
					if (!(current as any).parentId) break;
					current = await storage.getEventById(
						String((current as any).parentId),
					);
				}
				return false;
			};

			const enrichedEvents: any[] = [];
			for (const ev of events as any[]) {
				const sharingPermission = await resolveEffectivePermission(ev);
				const hasPending = await resolveHasPending(ev);
				enrichedEvents.push({
					...ev,
					_sharingPermission: sharingPermission,
					_sharingStatus: hasPending
						? 'pending'
						: sharingPermission
							? 'approved'
							: undefined,
				});
			}

			try {
				await enrichEventsWithAuthors(enrichedEvents, req);
			} catch (e) {
				console.warn('enrichEventsWithAuthors (/api/events):', e);
			}

			res.json(enrichedEvents);
		} catch (error) {
			console.error('Error getting events:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	app.get(
		'/api/events/year/:year/slug/:slug',
		authenticateOptional,
		async (req, res) => {
			try {
				const year = parseInt(req.params.year, 10);
				const slug = String(req.params.slug || '').trim();
				if (Number.isNaN(year) || !slug) {
					return res.status(400).json({ message: 'Invalid event year/slug' });
				}
				const withChildren = req.query.children === 'true';
				const storage = resolveStorage(req);
				const yearData = await storage.getEventsByYear(year, false, false);
				if (!yearData)
					return res.status(404).json({ message: 'Year not found' });
				const matched = (yearData.events || []).find(
					(ev: any) => toUrlSlug(String(ev?.title || '')) === slug,
				);
				if (!matched)
					return res.status(404).json({ message: 'Event not found' });
				const event = withChildren
					? await storage.getEventWithChildren(String((matched as any)._id))
					: await storage.getEventById(String((matched as any)._id));
				if (!event) return res.status(404).json({ message: 'Event not found' });

				if (!(event as any).published) {
					if (!req.user) {
						return res.status(403).json({
							message: 'You do not have permission to view this event',
						});
					}
					const canView = await checkEventPermission(
						req.user as UserWithRole,
						event,
						'view',
						req,
					);
					if (!canView) {
						return res.status(403).json({
							message: 'You do not have permission to view this event',
						});
					}
				}

				try {
					const currentViews =
						typeof (event as any).viewCount === 'number'
							? (event as any).viewCount
							: 0;
					const nextViews = currentViews + 1;
					await storage.updateEvent(String((event as any)._id), {
						viewCount: nextViews,
					});
					(event as any).viewCount = nextViews;
				} catch (incError) {
					console.warn('Failed to increment event viewCount (slug):', incError);
				}

				try {
					await enrichEventTreeWithAuthors(event, req);
					await enrichEventGalleryRelations(event, req);
				} catch (e) {
					console.warn('Failed to enrich event relations:', e);
				}

				res.json(event);
			} catch (error) {
				console.error('Error getting event by year/slug:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	// Event terkait (TF-IDF); hanya event induk published, fallback event se-tahun
	app.get('/api/events/:id/related', authenticateOptional, async (req, res) => {
		try {
			const id = String(req.params.id || '');
			if (!/^[a-f0-9]{24}$/i.test(id)) {
				return res.status(404).json({ message: 'Event not found' });
			}
			const limit = Math.max(1, Math.min(6, parseInt(String(req.query.limit || '3'), 10) || 3));
			const m = resolveModels(req);
			const base: any = await m.Event.findById(id)
				.select('title description published yearId parentId createdBy')
				.lean();
			if (!base || (!base.published && !(req.user && (await checkEventPermission(req.user as UserWithRole, base, 'view', req))))) {
				return res.status(404).json({ message: 'Event not found' });
			}
			const candidates: any[] = await m.Event.find({
				published: true,
				parentId: null,
				_id: { $ne: id },
			})
				.select('title description thumbnail yearId startDate')
				.populate('yearId', 'year')
				.sort({ startDate: -1 })
				.limit(300)
				.lean();
			const { rankRelated, makeExcerpt } = await import('./services/related-content');
			const ranked = rankRelated(
				{ title: base.title, body: base.description },
				candidates,
				(c) => ({ title: c.title, body: c.description }),
				limit,
			);
			const yearKey = (y: any) => String(y?._id ?? y ?? '');
			if (ranked.length < limit) {
				const taken = new Set(ranked.map((c: any) => String(c._id)));
				const sameYear = candidates.filter(
					(c) => !taken.has(String(c._id)) && yearKey(c.yearId) === yearKey(base.yearId),
				);
				ranked.push(...sameYear.slice(0, limit - ranked.length));
			}
			res.json(
				ranked.map((c: any) => ({
					_id: String(c._id),
					title: c.title,
					excerpt: makeExcerpt(c.description || ''),
					thumbnail: c.thumbnail || '',
					year: c.yearId && typeof c.yearId === 'object' ? c.yearId.year : undefined,
					slug: toUrlSlug(String(c.title || '')),
					startDate: c.startDate,
				})),
			);
		} catch (error) {
			console.error('Get related events error:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	app.get('/api/events/:id', authenticateOptional, async (req, res) => {
		try {
			const { id } = req.params;
			const withChildren = req.query.children === 'true';
			const storage = resolveStorage(req);
			const event = withChildren
				? await storage.getEventWithChildren(id)
				: await storage.getEventById(id);
			if (!event) return res.status(404).json({ message: 'Event not found' });

			if (!(event as any).published) {
				if (!req.user) {
					return res.status(403).json({
						message: 'You do not have permission to view this event',
					});
				}
				const canView = await checkEventPermission(
					req.user as UserWithRole,
					event,
					'view',
					req,
				);
				if (!canView) {
					return res.status(403).json({
						message: 'You do not have permission to view this event',
					});
				}
			}

			try {
				const currentViews =
					typeof (event as any).viewCount === 'number'
						? (event as any).viewCount
						: 0;
				const nextViews = currentViews + 1;
				await storage.updateEvent(id, { viewCount: nextViews });
				(event as any).viewCount = nextViews;
			} catch (incError) {
				console.warn('Failed to increment event viewCount:', incError);
			}

			try {
				await enrichEventTreeWithAuthors(event, req);
				await enrichEventGalleryRelations(event, req);
			} catch (e) {
				console.warn('Failed to enrich event relations:', e);
			}

			res.json(event);
		} catch (error) {
			console.error('Error getting event:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	app.post(
		'/api/events',
		authenticate,
		requirePermission('events.create'),
		uploadMiddleware.fields([
			{ name: 'thumbnail', maxCount: 1 },
			{ name: 'attachmentFiles', maxCount: 10 },
		]),
		async (req, res) => {
			const uploadedLocalUrls: string[] = [];
			let createdEventId: string | null = null;
			try {
				const user = req.user as UserWithRole;
				const files = req.files as
					| { [fieldname: string]: Express.Multer.File[] }
					| undefined;
				const body = req.body;
				const storage = resolveStorage(req);
				const tCtx = tenantCtxFromReq(req);
				const parentId = body.parentId || null;

				const startDate = new Date(body.startDate);
				const month = startDate.getMonth() + 1;

				let relatedBerita: string[] = [];
				if (body.relatedBeritaIds) {
					try {
						relatedBerita = JSON.parse(body.relatedBeritaIds);
					} catch {
						/* ignore */
					}
				}

				let relatedGalleryIds: string[] = [];
				if (body.relatedGalleryIds) {
					try {
						const g = JSON.parse(body.relatedGalleryIds);
						if (Array.isArray(g))
							relatedGalleryIds = g.map((x: any) => String(x));
					} catch {
						/* ignore */
					}
				}

				let existingLinkAtts: any[] = [];
				if (body.attachments) {
					try {
						const parsed = JSON.parse(body.attachments);
						const normalized = normalizeEventAttachmentArray(parsed);
						if (!normalized.ok) {
							return res.status(400).json({ message: normalized.message });
						}
						existingLinkAtts = normalized.attachments;
					} catch {
						return res
							.status(400)
							.json({ message: 'Format attachments tidak valid.' });
					}
				}

				let thumbnailSource: 'local' | 'gdrive' = 'local';
				let thumbnail = '';
				if (body.thumbnailGdrive) {
					thumbnail = body.thumbnailGdrive;
					thumbnailSource = 'gdrive';
				}

				const eventData: any = {
					yearId: body.yearId,
					parentId,
					title: body.title,
					description: body.description || '',
					thumbnail,
					thumbnailSource,
					gdriveFileId: body.gdriveFileId || '',
					startDate,
					endDate: new Date(body.endDate),
					month,
					attachments: existingLinkAtts,
					published: body.published === 'true' || body.published === true,
					createdBy: user._id,
					relatedBerita,
					relatedGalleryIds,
				};

				const event = await storage.createEvent(eventData);
				createdEventId = String((event as any)._id);

				if (relatedGalleryIds.length > 0) {
					const models = resolveModels(req);
					await syncEventGalleryLinksOnSave(
						models,
						createdEventId,
						[],
						relatedGalleryIds,
					);
				}

				if (files?.thumbnail?.[0]) {
					const { uploadEventThumbnail } = await import('./upload');
					thumbnail = await uploadEventThumbnail(
						files.thumbnail[0],
						createdEventId,
						parentId,
						undefined,
						tCtx,
					);
					uploadedLocalUrls.push(thumbnail);
					thumbnailSource = 'local';
					await storage.updateEvent(createdEventId, {
						thumbnail,
						thumbnailSource,
					});
				}

				if (files?.attachmentFiles) {
					const totalAfterUpload =
						existingLinkAtts.length + files.attachmentFiles.length;
					if (totalAfterUpload > 10) {
						return res.status(400).json({
							message: `Maksimal 10 lampiran per event. Saat ini ada ${totalAfterUpload} lampiran.`,
						});
					}
					const { uploadEventAttachment } = await import('./upload');
					const attachments = [...existingLinkAtts];
					for (const f of files.attachmentFiles) {
						const url = await uploadEventAttachment(
							f,
							createdEventId,
							parentId,
							tCtx,
						);
						uploadedLocalUrls.push(url);
						attachments.push({
							name: f.originalname,
							url,
							type: f.mimetype,
							source: 'local' as const,
						});
					}
					await storage.updateEvent(createdEventId, { attachments });
				} else if (existingLinkAtts.length > 10) {
					return res.status(400).json({
						message: `Maksimal 10 lampiran per event. Saat ini ada ${existingLinkAtts.length} lampiran.`,
					});
				}

				const savedEvent = await storage.getEventById(createdEventId);
				res.status(201).json(savedEvent || event);

				if (eventData.published && createdEventId) {
					try {
						const now = new Date();
						const start = new Date(eventData.startDate);
						const end = new Date(eventData.endDate);
						if (start <= now && now <= end) {
							const user = req.user as UserWithRole;
							const { broadcastNotification } =
								await import('./services/notification-orchestrator');
							const tSlug = tenantCtxFromReq(req).tenantSlug;
							await broadcastNotification(
								'event_ongoing',
								{ userId: String(user._id), name: user.name || user.username },
								{
									title: `Event Sedang Berlangsung: ${eventData.title}`,
									description: (eventData.description || '').slice(0, 200),
									actionUrl: `/events`,
									entityType: 'event',
									entityId: createdEventId,
									entityTitle: eventData.title,
									image: thumbnail || '',
									tag: 'event',
								},
								{ tenantSlug: tSlug !== 'main' ? tSlug : undefined },
							);
						}
					} catch (notifErr) {
						console.error('Event ongoing broadcast (create) failed:', notifErr);
					}
					try {
						const evtSlug = toUrlSlug(String(eventData.title || ''));
						const y = new Date(eventData.startDate).getFullYear();
						if (evtSlug && Number.isFinite(y)) {
							await notifyPublicContent({
								source: 'event',
								year: y,
								eventSlug: evtSlug,
							});
						}
					} catch (indexNowErr) {
						console.error('Public notify (event create) failed:', indexNowErr);
					}
				}
			} catch (error) {
				if (createdEventId) {
					try {
						await resolveStorage(req).deleteEvent(createdEventId);
					} catch {}
				}
				for (const u of uploadedLocalUrls) {
					try {
						await deleteFile(u);
					} catch {}
				}
				if (createdEventId) {
					try {
						const { deleteEventFileTree } = await import('./upload');
						await deleteEventFileTree(
							createdEventId,
							req.body.parentId || null,
							tenantCtxFromReq(req),
						);
					} catch {}
				}
				sendRouteError(res, error, 'Error creating event');
			}
		},
	);

	app.patch(
		'/api/events/:id',
		authenticate,
		uploadMiddleware.fields([
			{ name: 'thumbnail', maxCount: 1 },
			{ name: 'attachmentFiles', maxCount: 10 },
		]),
		async (req, res) => {
			try {
				const { id } = req.params;
				const storage = resolveStorage(req);
				const existingEvent = await storage.getEventById(id);
				if (!existingEvent)
					return res.status(404).json({ message: 'Event not found' });

				const body = req.body;
				const canEdit = await checkEventPermission(
					req.user as UserWithRole,
					existingEvent,
					'edit',
					req,
				);
				if (!canEdit) {
					return res.status(403).json({
						message: 'You do not have permission to edit this event',
					});
				}
				if (body.published === 'true' || body.published === true) {
					const canPublish = await checkEventPermission(
						req.user as UserWithRole,
						existingEvent,
						'publish',
						req,
					);
					if (!canPublish) {
						return res.status(403).json({
							message: 'You do not have permission to publish events',
						});
					}
				}

				const files = req.files as
					| { [fieldname: string]: Express.Multer.File[] }
					| undefined;

				const updateData: any = {};

				if (body.title !== undefined) updateData.title = body.title;
				if (body.description !== undefined)
					updateData.description = body.description;
				if (body.published !== undefined)
					updateData.published =
						body.published === 'true' || body.published === true;

				if (files?.thumbnail?.[0]) {
					const { uploadEventThumbnail } = await import('./upload');
					const parentId = (existingEvent as any).parentId
						? String((existingEvent as any).parentId)
						: null;
					const oldThumb =
						(existingEvent as any).thumbnailSource === 'local'
							? (existingEvent as any).thumbnail
							: undefined;
					updateData.thumbnail = await uploadEventThumbnail(
						files.thumbnail[0],
						id,
						parentId,
						oldThumb,
						tenantCtxFromReq(req),
					);
					updateData.thumbnailSource = 'local';
				} else if (body.thumbnailGdrive) {
					updateData.thumbnail = body.thumbnailGdrive;
					updateData.thumbnailSource = 'gdrive';
					if (
						(existingEvent as any).thumbnailSource === 'local' &&
						(existingEvent as any).thumbnail
					) {
						try {
							await deleteFile(String((existingEvent as any).thumbnail));
						} catch {
							/* ignore */
						}
					}
				}

				if (body.startDate) {
					updateData.startDate = new Date(body.startDate);
					updateData.month = updateData.startDate.getMonth() + 1;
				}
				if (body.endDate) updateData.endDate = new Date(body.endDate);

				if (body.attachments) {
					try {
						const parsed = JSON.parse(body.attachments);
						const normalized = normalizeEventAttachmentArray(parsed);
						if (!normalized.ok) {
							return res.status(400).json({ message: normalized.message });
						}
						updateData.attachments = normalized.attachments;
						if (Array.isArray(normalized.attachments)) {
							const newUrls = new Set(
								normalized.attachments
									.map((a: any) => String(a?.url || ''))
									.filter(Boolean),
							);
							for (const att of (existingEvent as any).attachments || []) {
								if (
									att?.source === 'local' &&
									att?.url &&
									!newUrls.has(String(att.url))
								) {
									try {
										if (!(await isAttachmentUrlUsedElsewhere(req, String(att.url), { kind: "event", id }))) await deleteFile(String(att.url));
									} catch {
										/* ignore */
									}
								}
							}
						}
					} catch {
						return res
							.status(400)
							.json({ message: 'Format attachments tidak valid.' });
					}
				}

				if (files?.attachmentFiles) {
					const { uploadEventAttachment } = await import('./upload');
					if (!updateData.attachments) {
						const existing = await storage.getEventById(id);
						updateData.attachments = existing?.attachments || [];
					}
					const totalAfterUpload =
						(updateData.attachments?.length || 0) +
						files.attachmentFiles.length;
					if (totalAfterUpload > 10) {
						return res.status(400).json({
							message: `Maksimal 10 lampiran per event. Saat ini ada ${totalAfterUpload} lampiran.`,
						});
					}
					const parentId = (existingEvent as any).parentId
						? String((existingEvent as any).parentId)
						: null;
					for (const f of files.attachmentFiles) {
						const url = await uploadEventAttachment(
							f,
							id,
							parentId,
							tenantCtxFromReq(req),
						);
						updateData.attachments.push({
							name: f.originalname,
							url,
							type: f.mimetype,
							source: 'local' as const,
						});
					}
				}

				if (updateData.attachments && updateData.attachments.length > 10) {
					return res.status(400).json({
						message: `Maksimal 10 lampiran per event. Saat ini ada ${updateData.attachments.length} lampiran.`,
					});
				}

				if (body.relatedBeritaIds !== undefined) {
					try {
						updateData.relatedBerita = JSON.parse(body.relatedBeritaIds);
					} catch {
						/* ignore */
					}
				}

				let prevGalleryIds: string[] = (
					(existingEvent as any).relatedGalleryIds || []
				).map((x: any) => String(x));
				let nextGalleryIds = prevGalleryIds;
				if (body.relatedGalleryIds !== undefined) {
					try {
						const parsed = JSON.parse(body.relatedGalleryIds);
						nextGalleryIds = Array.isArray(parsed)
							? parsed.map((x: any) => String(x))
							: [];
						updateData.relatedGalleryIds = nextGalleryIds;
					} catch {
						/* ignore */
					}
				}

				const event = await storage.updateEvent(id, updateData);
				if (body.relatedGalleryIds !== undefined) {
					const models = resolveModels(req);
					await syncEventGalleryLinksOnSave(
						models,
						id,
						prevGalleryIds,
						nextGalleryIds,
					);
				}
				if (!event) return res.status(404).json({ message: 'Event not found' });
				res.json(event);

				// Broadcast saat transisi unpublished -> published + sedang ongoing
				const wasDraft = !(existingEvent as any).published;
				const isNowPublished = updateData.published === true;
				if (wasDraft && isNowPublished) {
					try {
						const now = new Date();
						const start = new Date(
							(event as any).startDate || (existingEvent as any).startDate,
						);
						const end = new Date(
							(event as any).endDate || (existingEvent as any).endDate,
						);
						if (start <= now && now <= end) {
							const user = req.user as UserWithRole;
							const { broadcastNotification } =
								await import('./services/notification-orchestrator');
							const evtThumb =
								(event as any).thumbnail ||
								(existingEvent as any).thumbnail ||
								'';
							const tSlug = tenantCtxFromReq(req).tenantSlug;
							await broadcastNotification(
								'event_ongoing',
								{ userId: String(user._id), name: user.name || user.username },
								{
									title: `Event Sedang Berlangsung: ${(event as any).title || (existingEvent as any).title}`,
									description: ((event as any).description || '').slice(0, 200),
									actionUrl: `/events`,
									entityType: 'event',
									entityId: id,
									entityTitle:
										(event as any).title || (existingEvent as any).title,
									image: evtThumb,
									tag: 'event',
								},
								{ tenantSlug: tSlug !== 'main' ? tSlug : undefined },
							);
						}
					} catch (notifErr) {
						console.error('Event ongoing broadcast (update) failed:', notifErr);
					}
				}
				if ((event as any)?.published === true) {
					try {
						const eTitle = String(
							(event as any).title || (existingEvent as any).title || '',
						);
						const eStart = new Date(
							(event as any).startDate || (existingEvent as any).startDate,
						);
						const evtSlug = toUrlSlug(eTitle);
						const y = eStart.getFullYear();
						if (evtSlug && Number.isFinite(y)) {
							await notifyPublicContent({
								source: 'event',
								year: y,
								eventSlug: evtSlug,
							});
						}
					} catch (indexNowErr) {
						console.error('Public notify (event update) failed:', indexNowErr);
					}
				}
			} catch (error) {
				console.error('Error updating event:', error);
				res.status(500).json({ message: 'Internal server error' });
			}
		},
	);

	app.delete('/api/events/:id', authenticate, async (req, res) => {
		try {
			const { id } = req.params;
			const storage = resolveStorage(req);
			const event = await storage.getEventById(id);
			if (!event) return res.status(404).json({ message: 'Event not found' });

			const canDelete = await checkEventPermission(
				req.user as UserWithRole,
				event,
				'delete',
				req,
			);
			if (!canDelete) {
				return res.status(403).json({
					message: 'You do not have permission to delete this event',
				});
			}

			const tCtx = tenantCtxFromReq(req);
			const parentId = (event as any).parentId
				? String((event as any).parentId)
				: null;

			const eventWithChildren = await storage.getEventWithChildren(id);
			const children: any[] = (eventWithChildren as any)?.children || [];
			for (const child of children) {
				await cleanupSingleEventFiles(child, tCtx);
				const { deleteEventFileTree } = await import('./upload');
				await deleteEventFileTree(
					String(child._id),
					String(event._id),
					tCtx,
				).catch(() => {});
			}

			await cleanupSingleEventFiles(event, tCtx);
			const { deleteEventFileTree } = await import('./upload');
			await deleteEventFileTree(id, parentId, tCtx).catch(() => {});

			await storage.deleteEvent(id);
			res.json({ message: 'Event deleted' });
		} catch (error) {
			console.error('Error deleting event:', error);
			res.status(500).json({ message: 'Internal server error' });
		}
	});

	// ── Copy Event → Berita ──
	app.post('/api/events/:id/copy-to-berita', authenticate, async (req, res) => {
		try {
			const { id } = req.params;
			const user = req.user as UserWithRole;
			const storage = resolveStorage(req);
			const event = await storage.getEventById(id);
			if (!event) return res.status(404).json({ message: 'Event not found' });
			const canView = await checkEventPermission(user, event, 'view', req);
			if (!canView) {
				return res.status(403).json({
					message: 'You do not have permission to view this event',
				});
			}
			if (!(await storage.getUserPermissions(String(user._id))).includes('berita.create')) {
				return res.status(403).json({ message: 'Anda belum punya izin membuat berita' });
			}
			const { copyAttachments } = req.body;
			const beritaItem = await storage.copyEventToBerita(
				id,
				String(user._id),
				user.name || user.username,
				{
					copyAttachments:
						copyAttachments === true || copyAttachments === 'true',
				},
			);
			res.status(201).json(beritaItem);
		} catch (error: any) {
			console.error('Error copying event to berita:', error);
			res
				.status(500)
				.json({ message: error.message || 'Internal server error' });
		}
	});

	// ── Copy Berita → Event ──
	app.post(
		'/api/berita/:id/copy-to-event',
		authenticate,
		requirePermission('events.create'),
		async (req, res) => {
			try {
				const { id } = req.params;
				const user = req.user as UserWithRole;
				const { year, parentEventId, copyAttachments } = req.body;
				const sourceBerita = await resolveStorage(req).getBeritaById(id);
				if (!sourceBerita) return res.status(404).json({ message: 'Berita not found' });
				if (!(await canViewBerita(user, sourceBerita, req))) {
					return res.status(403).json({ message: 'Anda belum punya akses ke berita ini' });
				}
				const result = await resolveStorage(req).copyBeritaToEvent(
					id,
					String(user._id),
					{
						year: year ? parseInt(year, 10) : undefined,
						parentEventId: parentEventId || undefined,
						copyAttachments:
							copyAttachments === true || copyAttachments === 'true',
					},
				);
				res.status(201).json(result);
			} catch (error: any) {
				console.error('Error copying berita to event:', error);
				res
					.status(500)
					.json({ message: error.message || 'Internal server error' });
			}
		},
	);

	app.post('/api/events/:id/attach-berita', authenticate, async (req, res) => {
		try {
			const { id } = req.params;
			const user = req.user as UserWithRole;
			const storage = resolveStorage(req);
			const existingEvent = await storage.getEventById(id);
			if (!existingEvent)
				return res.status(404).json({ message: 'Event not found' });
			const canEdit = await checkEventPermission(
				user,
				existingEvent,
				'edit',
				req,
			);
			if (!canEdit) {
				return res.status(403).json({
					message: 'You do not have permission to edit this event',
				});
			}
			const { beritaId, copyFiles } = req.body;
			if (!beritaId)
				return res.status(400).json({ message: 'beritaId required' });
			const linkedBerita = await storage.getBeritaById(String(beritaId));
			if (!linkedBerita) return res.status(404).json({ message: 'Berita not found' });
			if (!(await canViewBerita(user, linkedBerita, req))) {
				return res.status(403).json({ message: 'Anda belum punya akses ke berita ini' });
			}
			const event = await storage.attachBeritaToEvent(id, beritaId, {
				copyFiles: copyFiles === true || copyFiles === 'true',
			});
			if (!event) return res.status(404).json({ message: 'Event not found' });
			res.json(event);
		} catch (error: any) {
			console.error('Error attaching berita to event:', error);
			res
				.status(500)
				.json({ message: error.message || 'Internal server error' });
		}
	});

	// ── Detach Berita from Event ──
	app.delete(
		'/api/events/:id/attach-berita/:beritaId',
		authenticate,
		async (req, res) => {
			try {
				const { id, beritaId } = req.params;
				const user = req.user as UserWithRole;
				const storage = resolveStorage(req);
				const existingEvent = await storage.getEventById(id);
				if (!existingEvent)
					return res.status(404).json({ message: 'Event not found' });
				const canEdit = await checkEventPermission(
					user,
					existingEvent,
					'edit',
					req,
				);
				if (!canEdit) {
					return res.status(403).json({
						message: 'You do not have permission to edit this event',
					});
				}
				const event = await storage.detachBeritaFromEvent(id, beritaId);
				if (!event) return res.status(404).json({ message: 'Event not found' });
				res.json(event);
			} catch (error: any) {
				console.error('Error detaching berita from event:', error);
				res
					.status(500)
					.json({ message: error.message || 'Internal server error' });
			}
		},
	);

	// ── Attach Event to Berita (same effect: update event.relatedBerita) ──
	app.post('/api/berita/:id/attach-event', authenticate, async (req, res) => {
		try {
			const { id: beritaId } = req.params;
			const user = req.user as UserWithRole;
			const { eventId, copyFiles } = req.body;
			if (!eventId)
				return res.status(400).json({ message: 'eventId required' });
			const storage = resolveStorage(req);
			const existingEvent = await storage.getEventById(eventId);
			if (!existingEvent)
				return res.status(404).json({ message: 'Event not found' });
			const canEdit = await checkEventPermission(
				user,
				existingEvent,
				'edit',
				req,
			);
			if (!canEdit) {
				return res.status(403).json({
					message: 'You do not have permission to edit this event',
				});
			}
			const linkedBerita = await storage.getBeritaById(String(beritaId));
			if (!linkedBerita) return res.status(404).json({ message: 'Berita not found' });
			if (!(await canViewBerita(user, linkedBerita, req))) {
				return res.status(403).json({ message: 'Anda belum punya akses ke berita ini' });
			}
			const event = await storage.attachBeritaToEvent(eventId, beritaId, {
				copyFiles: copyFiles === true || copyFiles === 'true',
			});
			if (!event) return res.status(404).json({ message: 'Event not found' });
			res.json(event);
		} catch (error: any) {
			console.error('Error attaching event to berita:', error);
			res
				.status(500)
				.json({ message: error.message || 'Internal server error' });
		}
	});

	// ── Detach Event from Berita ──
	app.delete(
		'/api/berita/:id/attach-event/:eventId',
		authenticate,
		async (req, res) => {
			try {
				const { id: beritaId, eventId } = req.params;
				const user = req.user as UserWithRole;
				const storage = resolveStorage(req);
				const existingEvent = await storage.getEventById(eventId);
				if (!existingEvent)
					return res.status(404).json({ message: 'Event not found' });
				const canEdit = await checkEventPermission(
					user,
					existingEvent,
					'edit',
					req,
				);
				if (!canEdit) {
					return res.status(403).json({
						message: 'You do not have permission to edit this event',
					});
				}
				const event = await storage.detachBeritaFromEvent(eventId, beritaId);
				if (!event) return res.status(404).json({ message: 'Event not found' });
				res.json(event);
			} catch (error: any) {
				console.error('Error detaching event from berita:', error);
				res
					.status(500)
					.json({ message: error.message || 'Internal server error' });
			}
		},
	);

	// ══════════════════════════════════════════════════════════════
	// ── Registration Management Routes (main dashboard) ──
	// ══════════════════════════════════════════════════════════════

	// List all registration codes
	app.get(
		'/api/registration/codes',
		mainOnly,
		authenticate,
		requirePermission('registration.view'),
		async (_req, res) => {
			try {
				const codes = await mainStorage.getAllRegistrationCodes();
				res.json(codes);
			} catch (error: any) {
				res
					.status(500)
					.json({ message: error.message || 'Internal server error' });
			}
		},
	);

	// Create a new registration code
	app.post(
		'/api/registration/codes',
		mainOnly,
		authenticate,
		requirePermission('registration.manage'),
		async (req, res) => {
			try {
				const user = req.user as UserWithRole;
				const { type, maxUses, expiresInHours, note } = req.body;
				if (!type || !['community', 'alumni'].includes(type)) {
					return res
						.status(400)
						.json({ message: 'Tipe registrasi harus community atau alumni' });
				}
				const hours = parseInt(expiresInHours) || 72;
				const code = Array.from({ length: 4 }, () =>
					Math.random().toString(36).substring(2, 6).toUpperCase(),
				).join('-');

				const regCode = await mainStorage.createRegistrationCode({
					code,
					type,
					createdBy: user._id,
					createdByName: user.name || user.username,
					maxUses: parseInt(maxUses) || 1,
					expiresAt: new Date(Date.now() + hours * 60 * 60 * 1000),
					status: 'active',
					note: note || '',
				});
				res.status(201).json(regCode);
			} catch (error: any) {
				res
					.status(500)
					.json({ message: error.message || 'Internal server error' });
			}
		},
	);

	// Permanently delete a registration code (must be before /codes/:id revoke)
	app.delete(
		'/api/registration/codes/:id/permanent',
		mainOnly,
		authenticate,
		requirePermission('registration.manage'),
		async (req, res) => {
			try {
				const code = await mainStorage.getRegistrationCodeById(req.params.id);
				if (!code)
					return res.status(404).json({ message: 'Kode tidak ditemukan' });
				const currentUses = (code as any).currentUses ?? 0;
				const confirmUsedDelete =
					req.body?.confirmUsedDelete === true ||
					String(req.query.confirmUsedDelete) === 'true';
				if (currentUses > 0 && !confirmUsedDelete) {
					return res.status(400).json({
						message:
							'Kode ini sudah pernah dipakai. Kirim confirmUsedDelete: true untuk menghapus permanen.',
						requiresConfirm: true,
					});
				}
				await mainStorage.deleteRegistrationCode(req.params.id);
				res.json({ message: 'Kode dihapus permanen' });
			} catch (error: any) {
				res
					.status(500)
					.json({ message: error.message || 'Internal server error' });
			}
		},
	);

	// Patch / edit registration code
	app.patch(
		'/api/registration/codes/:id',
		mainOnly,
		authenticate,
		requirePermission('registration.manage'),
		async (req, res) => {
			try {
				const { code, regenerateCode, maxUsesIncrement, extendHours, note } =
					req.body || {};
				const hasAny =
					(code !== undefined && String(code).trim() !== '') ||
					regenerateCode === true ||
					maxUsesIncrement !== undefined ||
					extendHours !== undefined ||
					note !== undefined;
				if (!hasAny) {
					return res
						.status(400)
						.json({ message: 'Tidak ada perubahan yang dikirim' });
				}
				const updated = await mainStorage.patchRegistrationCode(
					req.params.id,
					{
						code,
						regenerateCode: regenerateCode === true,
						maxUsesIncrement:
							maxUsesIncrement !== undefined
								? Number(maxUsesIncrement)
								: undefined,
						extendHours:
							extendHours !== undefined ? Number(extendHours) : undefined,
						note,
					},
				);
				if (!updated)
					return res.status(404).json({ message: 'Kode tidak ditemukan' });
				res.json(updated);
			} catch (error: any) {
				const msg = error.message || 'Internal server error';
				const client =
					/sudah|tidak valid|tidak boleh|Format|Gagal membuat/.test(msg);
				res.status(client ? 400 : 500).json({ message: msg });
			}
		},
	);

	// Revoke a registration code (soft — tidak bisa dipakai daftar lagi)
	app.delete(
		'/api/registration/codes/:id',
		mainOnly,
		authenticate,
		requirePermission('registration.manage'),
		async (req, res) => {
			try {
				const code = await mainStorage.getRegistrationCodeById(req.params.id);
				if (!code)
					return res.status(404).json({ message: 'Kode tidak ditemukan' });
				if ((code as any).status === 'revoked') {
					return res.status(400).json({ message: 'Kode sudah direvoke' });
				}
				await mainStorage.updateRegistrationCode(req.params.id, {
					status: 'revoked',
				});
				res.json({ message: 'Kode berhasil direvoke' });
			} catch (error: any) {
				res
					.status(500)
					.json({ message: error.message || 'Internal server error' });
			}
		},
	);

	// List all communities (dengan metadata kode registrasi)
	app.get(
		'/api/registration/communities',
		mainOnly,
		authenticate,
		requirePermission('registration.view'),
		async (_req, res) => {
			try {
				const communities =
					await mainStorage.getAllCommunitiesWithRegistrationMeta();
				res.json(communities);
			} catch (error: any) {
				res
					.status(500)
					.json({ message: error.message || 'Internal server error' });
			}
		},
	);

	// Update a community (owner info, name, etc.) from main dashboard
	app.put(
		'/api/registration/communities/:id',
		mainOnly,
		authenticate,
		requirePermission('registration.manage'),
		async (req, res) => {
			try {
				const community = await mainStorage.getCommunityById(req.params.id);
				if (!community)
					return res.status(404).json({ message: 'Komunitas tidak ditemukan' });
				const { name, description, ownerUsername, ownerEmail, status } =
					req.body;
				const updates: any = {};
				if (name !== undefined) updates.name = name;
				if (description !== undefined) updates.description = description;
				if (ownerUsername !== undefined) updates.ownerUsername = ownerUsername;
				if (ownerEmail !== undefined) updates.ownerEmail = ownerEmail;
				if (status !== undefined) updates.status = status;
				const updated = await mainStorage.updateCommunity(
					req.params.id,
					updates,
				);
				res.json(updated);
			} catch (error: any) {
				res
					.status(500)
					.json({ message: error.message || 'Internal server error' });
			}
		},
	);

	// Delete a community (requires OTP)
	app.delete(
		'/api/registration/communities/:id',
		mainOnly,
		authenticate,
		requirePermission('registration.manage'),
		async (req, res) => {
			try {
				const { challengeId, resetToken } = req.body || {};
				if (!challengeId || !resetToken) {
					return res.status(400).json({
						message: 'OTP konfirmasi diperlukan untuk menghapus komunitas',
					});
				}
				const community = await mainStorage.getCommunityById(req.params.id);
				if (!community)
					return res.status(404).json({ message: 'Komunitas tidak ditemukan' });

				try {
					await validateResetToken({
						challengeId,
						resetToken,
						purpose: 'delete_community',
					});
				} catch {
					return res
						.status(400)
						.json({ message: 'OTP tidak valid atau sudah expired' });
				}

				const odm = (await import('../db/pg')).default;
				if (odm.connection.readyState !== 1) {
					await odm.connection.asPromise();
				}

				const { getTenantConnection, clearTenantCache } =
					await import('../db/tenant');
				const tenantDbName = (community as any).dbName;
				const tenantConn = getTenantConnection(tenantDbName);

				const dropTimeoutMs = 45_000;
				const retryDelayMs = 1_500;
				const dropWithTimeout = async () => {
					return Promise.race([
						tenantConn.dropDatabase(),
						new Promise((_, reject) =>
							setTimeout(
								() => reject(new Error('DROP_DB_TIMEOUT')),
								dropTimeoutMs,
							),
						),
					]);
				};

				try {
					await dropWithTimeout();
				} catch (dropErr: any) {
					const msg = String(dropErr?.message || '');
					const isRetriable =
						msg.includes('buffering timed out') ||
						msg.includes('ECONNREFUSED') ||
						msg.includes('DROP_DB_TIMEOUT');
					if (!isRetriable) throw dropErr;
					await new Promise((r) => setTimeout(r, retryDelayMs));
					try {
						await dropWithTimeout();
					} catch (retryErr: any) {
						const retryMsg = String(retryErr?.message || '');
						if (
							retryMsg.includes('buffering timed out') ||
							retryMsg.includes('ECONNREFUSED') ||
							retryMsg.includes('DROP_DB_TIMEOUT')
						) {
							return res.status(503).json({
								message:
									'Penghapusan komunitas gagal karena koneksi database tenant timeout. Silakan coba lagi, OTP Anda masih bisa dipakai.',
							});
						}
						throw retryErr;
					}
				}
				clearTenantCache(tenantDbName);

				removeCommunityUploadDirectories(String((community as any).slug || ''));

				await mainStorage.deleteCommunity(req.params.id);
				const { invalidateCommunityCache } =
					await import('./middleware/tenant-resolver');
				invalidateCommunityCache((community as any).slug);
				await consumeResetTokenSession({ challengeId });

				res.json({ message: 'Komunitas dan semua datanya berhasil dihapus' });
			} catch (error: any) {
				if (error instanceof OtpError) {
					return res.status(400).json({ message: error.message });
				}
				res
					.status(500)
					.json({ message: error.message || 'Internal server error' });
			}
		},
	);

	// Tenant owner: hapus komunitas sendiri (OTP) — dipanggil sebagai /api/c/:slug/community/... (bukan mainOnly)
	app.post(
		'/api/community/request-delete-otp',
		authenticate,
		async (req, res) => {
			try {
				if (!req.isTenantRequest || !req.tenantSlug) {
					return res
						.status(403)
						.json({ message: 'Endpoint ini hanya untuk konteks komunitas' });
				}
				const u = req.user as any;
				if ((u?.role || '').toString() !== 'owner') {
					return res
						.status(403)
						.json({ message: 'Hanya owner yang dapat menghapus komunitas' });
				}
				const community = await mainStorage.getCommunityBySlug(req.tenantSlug);
				if (!community)
					return res.status(404).json({ message: 'Komunitas tidak ditemukan' });
				if (
					(community as any).ownerUsername &&
					(community as any).ownerUsername !== u.username
				) {
					return res
						.status(403)
						.json({ message: 'Akun tidak sesuai dengan owner komunitas' });
				}
				if (!u.email)
					return res
						.status(400)
						.json({ message: 'Email tidak tersedia untuk OTP' });
				const { challengeId } = await createOtpChallenge({
					purpose: 'delete_community',
					email: u.email,
					userId: u._id?.toString?.() || u._id,
					requestIp:
						getRealClientIp(req),
				});
				res.json({ challengeId, message: 'OTP telah dikirim ke email Anda' });
			} catch (error: any) {
				if (error instanceof RateLimitError) {
					return res.status(429).json({
						message: error.message,
						retryAfter: error.retryAfterSeconds,
					});
				}
				res
					.status(500)
					.json({ message: error.message || 'Internal server error' });
			}
		},
	);

	app.post(
		'/api/community/verify-delete-otp',
		authenticate,
		async (req, res) => {
			try {
				if (!req.isTenantRequest || !req.tenantSlug) {
					return res
						.status(403)
						.json({ message: 'Endpoint ini hanya untuk konteks komunitas' });
				}
				const u = req.user as any;
				if ((u?.role || '').toString() !== 'owner') {
					return res
						.status(403)
						.json({ message: 'Hanya owner yang dapat menghapus komunitas' });
				}
				const { challengeId, otp } = req.body || {};
				if (!challengeId || !otp)
					return res
						.status(400)
						.json({ message: 'challengeId dan otp diperlukan' });
				const { resetToken } = await verifyAndIssueResetToken({
					challengeId,
					code: otp,
					purpose: 'delete_community',
				});
				res.json({ resetToken });
			} catch (error: any) {
				if (error instanceof OtpError) {
					return res.status(400).json({ message: error.message });
				}
				res
					.status(500)
					.json({ message: error.message || 'Internal server error' });
			}
		},
	);

	app.delete('/api/community', authenticate, async (req, res) => {
		try {
			if (!req.isTenantRequest || !req.tenantSlug) {
				return res
					.status(403)
					.json({ message: 'Endpoint ini hanya untuk konteks komunitas' });
			}
			const u = req.user as any;
			if ((u?.role || '').toString() !== 'owner') {
				return res
					.status(403)
					.json({ message: 'Hanya owner yang dapat menghapus komunitas' });
			}
			const { challengeId, resetToken } = req.body || {};
			if (!challengeId || !resetToken) {
				return res.status(400).json({
					message: 'OTP konfirmasi diperlukan untuk menghapus komunitas',
				});
			}
			const community = await mainStorage.getCommunityBySlug(req.tenantSlug);
			if (!community)
				return res.status(404).json({ message: 'Komunitas tidak ditemukan' });
			if (
				(community as any).ownerUsername &&
				(community as any).ownerUsername !== u.username
			) {
				return res
					.status(403)
					.json({ message: 'Akun tidak sesuai dengan owner komunitas' });
			}
			try {
				await validateResetToken({
					challengeId,
					resetToken,
					purpose: 'delete_community',
				});
			} catch {
				return res
					.status(400)
					.json({ message: 'OTP tidak valid atau sudah expired' });
			}
			const odm = (await import('../db/pg')).default;
			if (odm.connection.readyState !== 1) {
				await odm.connection.asPromise();
			}

			const { getTenantConnection, clearTenantCache } =
				await import('../db/tenant');
			const tenantDbName = (community as any).dbName;
			const tenantConn = getTenantConnection(tenantDbName);

			const dropTimeoutMs = 45_000;
			const retryDelayMs = 1_500;
			const dropWithTimeout = async () => {
				return Promise.race([
					tenantConn.dropDatabase(),
					new Promise((_, reject) =>
						setTimeout(
							() => reject(new Error('DROP_DB_TIMEOUT')),
							dropTimeoutMs,
						),
					),
				]);
			};
			try {
				await dropWithTimeout();
			} catch (dropErr: any) {
				const msg = String(dropErr?.message || '');
				const isRetriable =
					msg.includes('buffering timed out') ||
					msg.includes('ECONNREFUSED') ||
					msg.includes('DROP_DB_TIMEOUT');
				if (!isRetriable) throw dropErr;
				await new Promise((r) => setTimeout(r, retryDelayMs));
				try {
					await dropWithTimeout();
				} catch (retryErr: any) {
					const retryMsg = String(retryErr?.message || '');
					if (
						retryMsg.includes('buffering timed out') ||
						retryMsg.includes('ECONNREFUSED') ||
						retryMsg.includes('DROP_DB_TIMEOUT')
					) {
						return res.status(503).json({
							message:
								'Penghapusan komunitas gagal karena koneksi database tenant timeout. Silakan coba lagi, OTP Anda masih bisa dipakai.',
						});
					}
					throw retryErr;
				}
			}
			clearTenantCache(tenantDbName);

			removeCommunityUploadDirectories(
				String((community as any).slug || req.tenantSlug || ''),
			);
			await mainStorage.deleteCommunity(String((community as any)._id));
			const { invalidateCommunityCache } =
				await import('./middleware/tenant-resolver');
			invalidateCommunityCache((community as any).slug);
			await consumeResetTokenSession({ challengeId });
			const { buildClearCookieOptions } = await import('./auth');
			res.clearCookie('authToken', buildClearCookieOptions());
			res.json({
				message:
					'Akun owner, database komunitas, dan data terkait telah dihapus. Anda akan keluar dari situs ini.',
			});
		} catch (error: any) {
			if (error instanceof OtpError) {
				return res.status(400).json({ message: error.message });
			}
			res
				.status(500)
				.json({ message: error.message || 'Internal server error' });
		}
	});

	// Public: list active communities (for navbar dropdown)
	app.get('/api/communities', async (_req, res) => {
		try {
			const communities = await mainStorage.getActiveCommunities();
			const safe = (communities as any[]).map((c: any) => ({
				_id: c._id,
				name: c.name,
				slug: c.slug,
				logoUrl: c.logoUrl,
				description: c.description,
			}));
			res.json(safe);
		} catch (error: any) {
			res
				.status(500)
				.json({ message: error.message || 'Internal server error' });
		}
	});

	// Request OTP for community deletion
	app.post(
		'/api/registration/communities/:id/request-delete-otp',
		authenticate,
		mainOnly,
		requirePermission('registration.manage'),
		async (req, res) => {
			try {
				const community = await mainStorage.getCommunityById(req.params.id);
				if (!community)
					return res.status(404).json({ message: 'Komunitas tidak ditemukan' });
				const user = req.user as UserWithRole;
				if (!user.email)
					return res.status(400).json({ message: 'Email tidak ditemukan' });

				const { challengeId } = await createOtpChallenge({
					purpose: 'delete_community',
					email: user.email,
					userId: (user._id as any)?.toString?.() || user._id,
					requestIp:
						getRealClientIp(req),
				});
				res.json({ challengeId, message: 'OTP telah dikirim ke email Anda' });
			} catch (error: any) {
				if (error instanceof RateLimitError) {
					return res.status(429).json({
						message: error.message,
						retryAfter: error.retryAfterSeconds,
					});
				}
				res
					.status(500)
					.json({ message: error.message || 'Internal server error' });
			}
		},
	);

	// Verify OTP for community deletion
	app.post(
		'/api/registration/communities/:id/verify-delete-otp',
		authenticate,
		mainOnly,
		requirePermission('registration.manage'),
		async (req, res) => {
			try {
				const { challengeId, otp } = req.body;
				if (!challengeId || !otp)
					return res
						.status(400)
						.json({ message: 'challengeId dan otp diperlukan' });
				const { resetToken } = await verifyAndIssueResetToken({
					challengeId,
					code: otp,
					purpose: 'delete_community',
				});
				res.json({ resetToken });
			} catch (error: any) {
				if (error instanceof OtpError) {
					return res.status(400).json({ message: error.message });
				}
				res
					.status(500)
					.json({ message: error.message || 'Internal server error' });
			}
		},
	);

	// Public: validate registration code
	app.post('/api/register/validate-code', async (req, res) => {
		try {
			const { checkRegistrationCodeLock, recordRegistrationCodeFailure } =
				await import('./middleware/registration-code-attempts');
			const lock = checkRegistrationCodeLock(req);
			if (lock.locked) {
				return res.status(429).json({
					valid: false,
					message: `Terlalu banyak percobaan kode salah. Coba lagi dalam ${Math.ceil(lock.retryAfter / 60)} menit.`,
					retryAfter: lock.retryAfter,
				});
			}

			const { code } = req.body;
			if (!code)
				return res
					.status(400)
					.json({ valid: false, message: 'Kode diperlukan' });
			const regCode = await mainStorage.getRegistrationCodeByCode(code);

			if (!regCode) {
				recordRegistrationCodeFailure(req);
				return res.json({ valid: false, message: 'Kode tidak ditemukan' });
			}
			if ((regCode as any).status !== 'active') {
				recordRegistrationCodeFailure(req);
				return res.json({ valid: false, message: 'Kode sudah tidak aktif' });
			}
			if ((regCode as any).expiresAt < new Date()) {
				recordRegistrationCodeFailure(req);
				return res.json({ valid: false, message: 'Kode sudah expired' });
			}
			if ((regCode as any).currentUses >= (regCode as any).maxUses) {
				recordRegistrationCodeFailure(req);
				return res.json({
					valid: false,
					message: 'Kode sudah mencapai batas pemakaian',
				});
			}

			res.json({ valid: true, type: (regCode as any).type });
		} catch (error: any) {
			res.status(500).json({
				valid: false,
				message: error.message || 'Internal server error',
			});
		}
	});

	// Public: upload file during onboarding (auth via registration code, no login)
	app.post(
		'/api/register/upload',
		uploadLimiter,
		uploadMiddleware.single('file'),
		validateFileUpload,
		async (req, res) => {
			try {
				if (!req.file)
					return res.status(400).json({ message: 'File is required' });
				const code = (req.body.code || '').trim();
				if (!code)
					return res
						.status(400)
						.json({ message: 'Registration code is required' });

				const regCode = await mainStorage.getRegistrationCodeByCode(code);
				if (
					!regCode ||
					(regCode as any).status !== 'active' ||
					(regCode as any).expiresAt < new Date()
				) {
					return res
						.status(403)
						.json({ message: 'Kode registrasi tidak valid atau expired' });
				}

				const category = (req.body.category || 'organization') as any;
				const { url, diskPath } = await uploadTempOnboarding(
					req.file,
					code,
					category,
				);

				const { TempUpload } = await import('../db/models');
				await TempUpload.create({
					code,
					url,
					diskPath,
					category,
					key: req.body.key || '',
					expiresAt: new Date(Date.now() + TEMP_UPLOAD_TTL_MS),
				});

				res.json({ url });
			} catch (error: any) {
				console.error('Register upload error:', error);
				res.status(500).json({ message: error.message || 'Upload gagal' });
			}
		},
	);

	// Public: register a new community (onboarding) — atomic with rollback
	app.post('/api/register/community', async (req, res) => {
		try {
			const { checkRegistrationCodeLock, recordRegistrationCodeFailure } =
				await import('./middleware/registration-code-attempts');
			const lock = checkRegistrationCodeLock(req);
			if (lock.locked) {
				return res.status(429).json({
					message: `Terlalu banyak percobaan kode salah. Coba lagi dalam ${Math.ceil(lock.retryAfter / 60)} menit.`,
					retryAfter: lock.retryAfter,
				});
			}

			const settings = await mainStorage.getSettings();
			if (!(settings as any).enableRegistration) {
				return res
					.status(403)
					.json({ message: 'Registrasi saat ini tidak diaktifkan' });
			}

			const {
				code,
				communityName,
				slug,
				ownerUsername,
				ownerPassword,
				ownerEmail,
				ownerName,
				description,
				contactEmail,
				address,
				socialLinks,
				initialDivisionCount: rawDivCount,
				// Extended onboarding fields
				divisions: customDivisions,
				bphPositions: customBph,
				autoCreateAccounts,
				accountEntries,
				// Optional profile content (structured)
				aboutUs: onboardAboutUs,
				aboutPageTrackRecord: onboardTrackRecord,
				aboutPageLambang: onboardLambang,
				logoUrl: onboardLogoUrl,
			} = req.body;
			const initialDivisionCount = Math.max(
				1,
				Math.min(20, parseInt(rawDivCount) || 3),
			);

			if (
				!code ||
				!communityName ||
				!slug ||
				!ownerUsername ||
				!ownerPassword
			) {
				return res.status(400).json({
					message:
						'Nama komunitas, slug, username, dan password owner wajib diisi',
				});
			}

			if (!/^[a-z0-9_-]+$/.test(slug)) {
				return res.status(400).json({
					message:
						'URL slug hanya boleh huruf kecil, angka, dash, dan underscore',
				});
			}
			if (slug.length > 20) {
				return res
					.status(400)
					.json({ message: 'URL slug maksimal 20 karakter' });
			}
			const { isReservedTenantSlug } = await import('@shared/tenant-paths');
			if (isReservedTenantSlug(slug)) {
				return res
					.status(400)
					.json({ message: 'URL slug ini sudah digunakan oleh sistem' });
			}
			// Path toko custom (mis. /EncoderStore) juga route situs utama
			try {
				const storeSeg = MAIN_STORE_PATH.slice(1).toLowerCase();
				if (storeSeg && storeSeg === slug.toLowerCase()) {
					return res.status(400).json({ message: 'URL slug ini sudah digunakan oleh toko' });
				}
			} catch {
				/* abaikan: validasi lain tetap berjalan */
			}

			const existingCommunity = await mainStorage.getCommunityBySlug(slug);
			if (existingCommunity) {
				return res
					.status(400)
					.json({ message: 'URL slug sudah digunakan komunitas lain' });
			}

			const regCode = await mainStorage.getRegistrationCodeByCode(code);
			if (!regCode || (regCode as any).status !== 'active') {
				recordRegistrationCodeFailure(req);
				return res.status(400).json({ message: 'Kode registrasi tidak valid' });
			}
			if ((regCode as any).expiresAt < new Date()) {
				recordRegistrationCodeFailure(req);
				return res
					.status(400)
					.json({ message: 'Kode registrasi sudah expired' });
			}

			const dbName = `community_${slug.replace(/-/g, '_')}`;

			const community = await mainStorage.createCommunity({
				name: communityName,
				slug,
				dbName,
				description: description || '',
				ownerUsername,
				ownerEmail: ownerEmail || '',
				registrationCodeId: (regCode as any)._id,
				status: 'active',
				initialDivisionCount,
				contactEmail: contactEmail || ownerEmail || '',
				address: address || '',
				socialLinks: socialLinks || {},
			});

			const communityId = String((community as any)._id);

			// Password akun awal yang DIBUAT server (bila dikosongkan) — ditampilkan sekali ke pendaftar
			const generatedCredentials: Array<{ username: string; password: string }> = [];
			// Provision tenant database — rollback community record if this fails
			try {
				await mainStorage.redeemRegistrationCode(
					code,
					communityId,
					communityName,
					ownerEmail || '',
				);

				const { createTenantStorage } = await import('./tenant-storage');
				const { getTenantModels } = await import('../db/tenant');
				const tenantModels = getTenantModels(dbName);
				const tenantStorage = createTenantStorage(tenantModels);

				await tenantStorage.initializeDefaultPermissions();

				const ownerUser = await tenantStorage.createUser({
					username: ownerUsername,
					password: ownerPassword,
					name: ownerName || ownerUsername,
					email:
						(ownerEmail || '').trim() ||
						`${ownerUsername.toLowerCase()}@no-email.local`,
					role: 'owner',
					division: '',
				});

				await tenantStorage.initializeDefaultRoles(
					String((ownerUser as any)._id),
				);
				await tenantStorage.initializeDefaultDivisions();

				// Build divisions from custom input or fallback to numbered divisions
				const divList: Array<{ id: string; label: string }> = [];
				if (Array.isArray(customDivisions) && customDivisions.length > 0) {
					for (const d of customDivisions) {
						const id = (d.id || d.name || '')
							.toLowerCase()
							.replace(/[^a-z0-9]+/g, '_')
							.replace(/^_|_$/g, '');
						const label = d.label || d.name || id;
						if (id) divList.push({ id, label });
					}
				} else {
					for (let i = 1; i <= initialDivisionCount; i++) {
						divList.push({ id: `divisi_${i}`, label: `Divisi ${i}` });
					}
				}

				// Build BPH positions from custom input or use defaults
				const bphList: string[] =
					Array.isArray(customBph) && customBph.length > 0
						? customBph
								.map((p: any) =>
									typeof p === 'string' ? p : p.name || p.label || '',
								)
								.filter(Boolean)
						: ['Ketua', 'Wakil Ketua', 'Sekretaris', 'Bendahara'];

				// Create divisions in DB
				const bannerSlots: { id: string; label: string; order: number }[] = [];
				for (let idx = 0; idx < divList.length; idx++) {
					const div = divList[idx];
					bannerSlots.push({ id: div.id, label: div.label, order: idx });
					try {
						await tenantStorage.createDivision({
							name: div.id,
							displayName: div.label,
							description: '',
							positions: [],
							isActive: true,
						});
					} catch {}
				}

				// Create a default organization period + BPH positions
				try {
					const year = new Date().getFullYear();
					const periodStr = `${year}-${year + 1}`;
					await tenantStorage.createPositionsForPeriod(
						periodStr,
						bphList.map((name: string, idx: number) => ({ name, order: idx })),
					);
				} catch (e) {
					console.warn('BPH position seeding error (non-fatal):', e);
				}

				// Auto-create user accounts for BPH/divisions if opted-in
				const createdAccounts: Array<{
					username: string;
					role: string;
					defaultPassword: boolean;
				}> = [];
				if (
					autoCreateAccounts &&
					Array.isArray(accountEntries) &&
					accountEntries.length > 0
				) {
					for (const entry of accountEntries) {
						const uname = (entry.username || '').trim();
						if (!uname) continue;
						// Tidak ada lagi password bawaan (dulu 'admin123' → bisa ditebak siapa pun).
						// Kosong = password acak kuat; diisi manual = minimal 8 karakter & bukan password umum.
						const manualPw = (entry.password || '').trim();
						const isDefault = !manualPw;
						if (manualPw && (manualPw.length < 8 || isCommonWeakPassword(manualPw))) {
							console.warn(`Registrasi: password lemah untuk ${uname} diganti password acak`);
						}
						const pw =
							manualPw && manualPw.length >= 8 && !isCommonWeakPassword(manualPw)
								? manualPw
								: generateStrongPassword();
						if (pw !== manualPw) generatedCredentials.push({ username: uname, password: pw });
						const email =
							(entry.email || '').trim() ||
							`${uname.toLowerCase()}@no-email.local`;
						const role = entry.role || 'bph';
						const division = entry.division || '';
						try {
							const existing = await tenantStorage.getUserByUsername(uname);
							if (existing) continue;
							await tenantStorage.createUser({
								username: uname,
								password: pw,
								name: entry.name || uname,
								email,
								role,
								division,
							});
							createdAccounts.push({
								username: uname,
								role,
								defaultPassword: isDefault,
							});
						} catch (accErr: any) {
							console.warn(
								`Account creation failed for ${uname}:`,
								accErr?.message || accErr,
							);
						}
					}
				}

				await tenantStorage.initializeTenantSettings({
					siteName: communityName,
					siteTagline: description || communityName,
					siteDescription: description || communityName,
					navbarBrand: communityName,
					contactEmail: contactEmail || ownerEmail || '',
					address: address || '',
					socialLinks: socialLinks || {},
					homeImageBannerSlots: bannerSlots,
				});

				// Promote temporary onboarding uploads to final tenant path
				{
					const { TempUpload } = await import('../db/models');
					const tempFiles = await TempUpload.find({
						code,
						consumedAt: null,
					}).lean();

					const urlMap = new Map<string, string>();
					for (const tf of tempFiles as any[]) {
						const newUrl = promoteTempFile(
							tf.diskPath,
							tf.url,
							slug,
							tf.category || 'organization',
						);
						if (newUrl !== tf.url) urlMap.set(tf.url, newUrl);
					}

					if (tempFiles.length > 0) {
						await TempUpload.updateMany(
							{ code, consumedAt: null },
							{ $set: { consumedAt: new Date() } },
						);
					}

					const resolveUrl = (u: string) => urlMap.get(u) || u;

					// Save profile content + logo from onboarding (with defaults when empty)
					const profileUpdate: Record<string, any> = {};

					profileUpdate.aboutUs =
						onboardAboutUs ||
						`<p>Selamat datang di <strong>${communityName}</strong>.</p><p>Deskripsi profil komunitas belum diisi. Silakan edit di Dashboard &gt; Profil &gt; Tentang Kami.</p>`;

					if (
						Array.isArray(onboardTrackRecord) &&
						onboardTrackRecord.length > 0
					) {
						profileUpdate.aboutPageTrackRecord = onboardTrackRecord;
					} else {
						profileUpdate.aboutPageTrackRecord = [];
					}

					if (Array.isArray(onboardLambang) && onboardLambang.length > 0) {
						profileUpdate.aboutPageLambang = onboardLambang.map(
							(item: any) => ({
								...item,
								imageUrl: item.imageUrl ? resolveUrl(item.imageUrl) : '',
							}),
						);
					} else {
						profileUpdate.aboutPageLambang = [];
					}

					const finalLogoUrl = onboardLogoUrl ? resolveUrl(onboardLogoUrl) : '';
					if (finalLogoUrl) profileUpdate.logoUrl = finalLogoUrl;
					await tenantStorage.updateSettings(profileUpdate);

					cleanupTempDir(code);
				}

				// Final validation: owner must exist in tenant DB
				const verifyOwner =
					await tenantStorage.getUserByUsername(ownerUsername);
				if (!verifyOwner) {
					throw new Error('Owner verification failed after provisioning');
				}
			} catch (provisionError: any) {
				console.error(
					'Tenant provisioning failed, rolling back community:',
					provisionError,
				);
				try {
					await mainStorage.deleteCommunity(communityId);
				} catch {}
				try {
					const { RegistrationCode: RegCodeModel } =
						await import('../db/models');
					await RegCodeModel.updateOne(
						{ code },
						{
							$set: { status: 'active' },
							$unset: { usedBy: 1, usedAt: 1 },
							$inc: { currentUses: -1 },
						},
					);
				} catch {}
				// Cleanup temporary onboarding uploads on rollback
				try {
					const { TempUpload } = await import('../db/models');
					const tempDocs = await TempUpload.find({
						code,
						consumedAt: null,
					}).lean();
					for (const tf of tempDocs as any[]) {
						if (tf.diskPath && fs.existsSync(tf.diskPath)) {
							try {
								fs.unlinkSync(tf.diskPath);
							} catch {}
						}
					}
					await TempUpload.deleteMany({ code });
					cleanupTempDir(code);
				} catch (cleanupErr) {
					console.warn(
						'[register] Temp file cleanup on rollback failed:',
						cleanupErr,
					);
				}
				return res.status(500).json({
					message: `Gagal provisioning komunitas: ${provisionError.message}`,
				});
			}

			res.status(201).json({
				message: 'Komunitas berhasil dibuat!',
				community: { name: communityName, slug, _id: communityId },
				// Hanya dikirim sekali ke pendaftar; tidak disimpan dalam bentuk plaintext
				generatedCredentials,
			});
		} catch (error: any) {
			console.error('Error registering community:', error);
			res
				.status(500)
				.json({ message: error.message || 'Gagal membuat komunitas' });
		}
	});

	// Admin: repair a broken community (re-provision tenant owner + roles)
	app.post(
		'/api/registration/communities/:id/repair',
		authenticate,
		mainOnly,
		requirePermission('registration.manage'),
		async (req, res) => {
			try {
				const community: any = await mainStorage.getCommunityById(
					req.params.id,
				);
				if (!community)
					return res.status(404).json({ message: 'Komunitas tidak ditemukan' });

				const { createTenantStorage } = await import('./tenant-storage');
				const { getTenantModels } = await import('../db/tenant');
				const tenantModels = getTenantModels(community.dbName);
				const tenantStorage = createTenantStorage(tenantModels);

				const existingOwner = await tenantStorage.getUserByUsername(
					community.ownerUsername,
				);
				if (existingOwner) {
					return res.json({
						message: 'Komunitas sudah valid, owner ditemukan',
						repaired: false,
					});
				}

				await tenantStorage.initializeDefaultPermissions();

				// Tidak ada password bawaan: bila tidak diisi (atau lemah), dibuat acak dan ditampilkan sekali.
				const suppliedPw = typeof req.body.newPassword === 'string' ? req.body.newPassword.trim() : '';
				const newPassword =
					suppliedPw.length >= 8 && !isCommonWeakPassword(suppliedPw) ? suppliedPw : generateStrongPassword();
				const ownerPasswordGenerated = newPassword !== suppliedPw;
				const ownerUser = await tenantStorage.createUser({
					username: community.ownerUsername,
					password: newPassword,
					name: community.ownerUsername,
					email:
						(community.ownerEmail || '').trim() ||
						`${community.ownerUsername.toLowerCase()}@no-email.local`,
					role: 'owner',
					division: '',
				});

				await tenantStorage.initializeDefaultRoles(String(ownerUser._id));
				await tenantStorage.initializeDefaultDivisions();

				const existingSettings = await tenantStorage.getSettings();
				if (!existingSettings?.siteName || existingSettings.siteName === '') {
					await tenantStorage.initializeTenantSettings({
						siteName: community.name,
						siteTagline: community.description || community.name,
						siteDescription: community.description || community.name,
						contactEmail: community.contactEmail || community.ownerEmail,
						address: community.address || '',
						socialLinks: community.socialLinks || {},
					});
				}

				res.json({
					message: `Komunitas ${community.slug} berhasil diperbaiki. Owner telah dibuat ulang.`,
					repaired: true,
					ownerUsername: community.ownerUsername,
					...(ownerPasswordGenerated ? { tempPassword: newPassword } : {}),
				});
			} catch (error: any) {
				console.error('Repair community error:', error);
				res
					.status(500)
					.json({ message: error.message || 'Gagal memperbaiki komunitas' });
			}
		},
	);

	// Admin: check health of all communities
	app.get(
		'/api/registration/communities/health',
		authenticate,
		mainOnly,
		requirePermission('registration.manage'),
		async (_req, res) => {
			try {
				const communities = await mainStorage.getActiveCommunities();
				const { getTenantModels } = await import('../db/tenant');
				const results: any[] = [];

				for (const community of communities as any[]) {
					try {
						const models = getTenantModels(community.dbName);
						const ownerCount = await models.User.countDocuments({
							role: 'owner',
						});
						const rolesCount = await models.Role.countDocuments();
						const permsCount = await models.Permission.countDocuments();
						const settingsDoc = await models.Settings.findOne().lean();
						results.push({
							slug: community.slug,
							name: community.name,
							dbName: community.dbName,
							healthy: ownerCount > 0 && rolesCount > 0 && permsCount > 0,
							ownerCount,
							rolesCount,
							permsCount,
							hasSettings: !!settingsDoc,
						});
					} catch (e: any) {
						results.push({
							slug: community.slug,
							name: community.name,
							healthy: false,
							error: e.message,
						});
					}
				}

				res.json(results);
			} catch (error: any) {
				res.status(500).json({ message: error.message });
			}
		},
	);

	const server = createServer(app);
	return server;
}
