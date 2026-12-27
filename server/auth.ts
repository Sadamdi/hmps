import { isCommonWeakPassword, WeakPasswordError } from './lib/weak-passwords';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { Session } from '../db/models';
import { mainStorage } from './main-storage';
import { getTrustedClientIp } from './lib/client-ip';
import { fingerprintMismatch, STAFF_IDLE_MS } from './lib/session-guard';

// Define user type for PostgreSQL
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

// Environment variables with fallbacks
import 'dotenv/config';

// Kunci bawaan hanya untuk development. Di produksi WAJIB JWT_SECRET kuat: kunci bawaan tercantum di
// repo publik sehingga siapa pun bisa memalsukan token.
if (process.env.NODE_ENV === 'production' && String(process.env.JWT_SECRET || '').length < 32) {
	throw new Error('JWT_SECRET wajib di-set (minimal 32 karakter) di produksi');
}
const JWT_SECRET_STRING =
	process.env.JWT_SECRET || 'hmti-secret-key-change-in-production';
const JWT_SECRET_KEY = JWT_SECRET_STRING; // Use string format instead of Buffer
const JWT_EXPIRY = process.env.JWT_EXPIRY || '24h';

export function buildAuthCookieOptions() {
	return {
		httpOnly: true,
		secure: process.env.NODE_ENV === 'production',
		sameSite: 'lax' as const,
		path: '/',
		maxAge: 24 * 60 * 60 * 1000,
	};
}

export function buildClearCookieOptions() {
	const { maxAge: _, ...opts } = buildAuthCookieOptions();
	return opts;
}

/**
 * Perangkat tepercaya untuk kembali ke Dashboard Admin tanpa password: cookie ditandatangani, terikat akun,
 * password, versi token, dan browser. Diterbitkan hanya setelah pengurus terbukti di perangkat itu; hilang saat logout.
 */
const STAFF_TRUST_COOKIE = 'hmps_staff_trust';
const STAFF_TRUST_MS = 7 * 24 * 60 * 60 * 1000;
const trustDigest = (req: Request, subject: string) =>
	crypto.createHash('sha256').update(`${subject}|${String(req.headers['user-agent'] || '')}`).digest('hex');

export function setStaffTrust(req: Request, res: Response, subject: string): void {
	const token = jwt.sign({ d: trustDigest(req, subject) }, `${JWT_SECRET_KEY}:staff-trust`, { algorithm: 'HS256', expiresIn: STAFF_TRUST_MS / 1000 });
	res.cookie(STAFF_TRUST_COOKIE, token, { ...buildAuthCookieOptions(), maxAge: STAFF_TRUST_MS });
}

export function hasStaffTrust(req: Request, subject: string): boolean {
	const token = req.cookies?.[STAFF_TRUST_COOKIE];
	if (!token || typeof token !== 'string') return false;
	try {
		const p: any = jwt.verify(token, `${JWT_SECRET_KEY}:staff-trust`, { algorithms: ['HS256'] });
		return p?.d === trustDigest(req, subject);
	} catch {
		return false;
	}
}

export function clearStaffTrust(res: Response): void {
	res.clearCookie(STAFF_TRUST_COOKIE, buildClearCookieOptions());
}

/**
 * Akhiri sesi pengurus: cabut catatan sesi (token curian jadi tidak berlaku) dan hapus cookie.
 * Dipakai logout pengurus maupun logout pembeli (satu identitas: keluar di satu sisi = keluar di keduanya).
 */
export async function endStaffSession(req: Request, res: Response): Promise<void> {
	const token = req.cookies?.authToken;
	if (token && typeof token === 'string') {
		try {
			const d: any = jwt.verify(token, JWT_SECRET_KEY, { algorithms: ['HS256'] });
			if (d?.sid) {
				let SessionModel: any = Session;
				if (d.tenant) {
					const { getTenantModels } = await import('../db/tenant');
					SessionModel = getTenantModels(d.tenant).Session;
				}
				await SessionModel.updateOne({ sessionId: d.sid }, { $set: { revokedAt: new Date() } });
			}
		} catch {
			/* token tidak valid/kedaluwarsa: cukup hapus cookie */
		}
	}
	res.clearCookie('authToken', buildClearCookieOptions());
}

// Generate JWT token (optionally tenant-scoped)
export function generateToken(user: UserWithRole, tenantDbName?: string): string {
	const payload: any = {
		id: user._id,
		username: user.username,
		role: user.role,
		tv: (user as any).tokenVersion || 0,
		sid: (user as any).sessionId,
	};
	if (tenantDbName) {
		payload.tenant = tenantDbName;
	}

	// @ts-ignore
	return jwt.sign(payload, JWT_SECRET_KEY, { expiresIn: JWT_EXPIRY });
}

// Verify password
export async function verifyPassword(
	plainPassword: string,
	hashedPassword: string
): Promise<boolean> {
	return await bcrypt.compare(plainPassword, hashedPassword);
}

// Hash password
export async function hashPassword(password: string, opts: { allowWeak?: boolean } = {}): Promise<string> {
	if (!opts.allowWeak && isCommonWeakPassword(password)) throw new WeakPasswordError();
	const saltRounds = 10;
	return await bcrypt.hash(password, saltRounds);
}

// Authentication middleware (tenant-aware)
export async function authenticate(
	req: Request,
	res: Response,
	next: NextFunction
) {
	try {
		const token = req.cookies?.authToken;

		if (!token) {
			return res.status(401).json({ message: 'Authentication required' });
		}

		// @ts-ignore
		const decoded = jwt.verify(token, JWT_SECRET_KEY, { algorithms: ['HS256'] }) as { id: string } & {
			sid?: string;
			tenant?: string;
		};

		// Semua token sah dibuat saat login bersama sesi (sid); token tanpa sid = palsu/lama
		if (!decoded?.sid) {
			return res.status(401).json({ message: 'Authentication required' });
		}

		let user: any;
		let SessionModel: any;
		(req as any)._authResolvedFromMainInTenant = false;
		if (req.isTenantRequest && req.tenantModels) {
			const tokenTenant = (decoded as any).tenant || null;
			if (tokenTenant && req.tenantDbName && tokenTenant !== req.tenantDbName) {
				return res.status(401).json({ message: 'Authentication required' });
			}
			user = await req.tenantModels.User.findById(decoded.id).lean();
			SessionModel = req.tenantModels.Session;
			if (!user) {
				return res.status(401).json({ message: 'Authentication required' });
			}
		} else if ((decoded as any).tenant) {
			try {
				const { getTenantModels } = await import('../db/tenant');
				const models = getTenantModels((decoded as any).tenant);
				user = await models.User.findById(decoded.id).lean();
				SessionModel = models.Session;
			} catch {
				return res.status(401).json({ message: 'Authentication required' });
			}
		} else {
			user = await mainStorage.getUserById(decoded.id);
			const { Session: MainSession } = await import('../db/models');
			SessionModel = MainSession;
		}

		if (!user) {
			return res.status(401).json({ message: 'User not found' });
		}

		const tokenVersionFromDb = (user as any).tokenVersion || 0;
		const tokenVersionFromToken = (decoded as any).tv || 0;
		if (tokenVersionFromDb !== tokenVersionFromToken) {
			return res.status(401).json({ message: 'Session revoked. Please login again.' });
		}

		try {
			if ((decoded as any).sid && SessionModel) {
				const sess: any = await SessionModel.findOne({
					sessionId: (decoded as any).sid,
					userId: (user as any)._id,
				}).lean();
				if (!sess || sess.revokedAt) {
					return res.status(401).json({ message: 'Session revoked. Please login again.' });
				}
				// Diam > 8 jam, atau browser/OS berubah di tengah sesi (indikasi token dicuri): cabut sesi ini saja
				const curUa = String(req.headers['user-agent'] || '');
				const idle = Date.now() - new Date(sess.lastActive || sess.createdAt || Date.now()).getTime() > STAFF_IDLE_MS;
				const stolen = fingerprintMismatch(sess.userAgent, curUa);
				if (idle || stolen) {
					await SessionModel.updateOne({ _id: sess._id }, { $set: { revokedAt: new Date() } });
					if (stolen) console.warn(`🔒 Sesi pengurus dicabut: perubahan browser/OS (user ${String((user as any).username)}, ip ${getTrustedClientIp(req as any)})`);
					return res.status(401).json({
						message: stolen ? 'Sesi dihentikan karena perangkat berubah. Silakan login lagi.' : 'Sesi berakhir karena tidak aktif. Silakan login lagi.',
						error: { code: stolen ? 'SESSION_DEVICE_CHANGED' : 'SESSION_IDLE' },
					});
				}
				await SessionModel.updateOne(
					{ _id: sess._id },
					{ $set: { lastActive: new Date() } }
				);
			}
		} catch (e) {
			// ignore session update errors
		}

		req.user = user as UserWithRole;
		(req as any)._authTokenTenant = (decoded as any).tenant || null;
		next();
	} catch (error) {
		// Hanya token rusak/kedaluwarsa = 401 (logout). Gangguan sementara (DB lambat/putus)
		// dijawab 503 agar client mencoba lagi, bukan menendang pengguna ke halaman login.
		const name = (error as any)?.name;
		if (name === 'JsonWebTokenError' || name === 'TokenExpiredError' || name === 'NotBeforeError') {
			return res.status(401).json({ message: 'Invalid or expired token' });
		}
		console.error('authenticate transient error:', (error as Error)?.message);
		return res.status(503).json({
			message: 'Layanan autentikasi sementara tidak tersedia, coba lagi',
			error: { code: 'AUTH_TEMPORARILY_UNAVAILABLE' },
		});
	}
}

/**
 * Optional authentication: populates req.user when valid token is present,
 * but does NOT fail when token is missing or invalid (continues without req.user).
 */
export async function authenticateOptional(
	req: Request,
	res: Response,
	next: NextFunction
) {
	try {
		const token = req.cookies?.authToken;
		if (!token) {
			return next();
		}
		// @ts-ignore
		const decoded = jwt.verify(token, JWT_SECRET_KEY, { algorithms: ['HS256'] }) as { id: string } & {
			sid?: string;
			tv?: number;
			tenant?: string;
		};

		if (!decoded?.sid) return next();
		let user: any;
		let SessionModel: any;
		if (req.isTenantRequest && req.tenantModels) {
			const tokenTenant = decoded.tenant || null;
			if (tokenTenant && req.tenantDbName && tokenTenant !== req.tenantDbName) {
				return next();
			}
			if (!tokenTenant) {
				return next();
			}
			user = await req.tenantModels.User.findById(decoded.id).lean();
			SessionModel = req.tenantModels.Session;
		} else if (decoded.tenant) {
			const { getTenantModels } = await import('../db/tenant');
			const models = getTenantModels(decoded.tenant);
			user = await models.User.findById(decoded.id).lean();
			SessionModel = models.Session;
		} else {
			user = await mainStorage.getUserById(decoded.id);
			const { Session: MainSession } = await import('../db/models');
			SessionModel = MainSession;
		}
		if (!user) return next();
		const tokenVersionFromDb = (user as any).tokenVersion || 0;
		const tokenVersionFromToken = decoded.tv || 0;
		if (tokenVersionFromDb !== tokenVersionFromToken) return next();
		try {
			if (decoded.sid && SessionModel) {
				const sess: any = await SessionModel.findOne({
					sessionId: decoded.sid,
					userId: (user as any)._id,
				}).lean();
				if (!sess || sess.revokedAt) return next();
			}
		} catch {
			/* ignore */
		}
		req.user = user as UserWithRole;
		(req as any)._staffTenantDb = (decoded as any).tenant || (req.isTenantRequest ? req.tenantDbName : undefined);
		next();
	} catch {
		next();
	}
}

/**
 * Guard middleware that blocks tenant requests from accessing main-only routes.
 */
export function mainOnly(req: Request, res: Response, next: NextFunction) {
	if (req.isTenantRequest) {
		return res.status(403).json({ message: 'Endpoint ini hanya tersedia untuk web utama' });
	}
	next();
}

async function resolveGeoLocation(ip: string): Promise<string> {
	try {
		if (!ip) return '';
		// Prefer ipapi.co; fall back to ipwho.is
		const controller = new AbortController();
		const timeout = setTimeout(() => controller.abort(), 2000);
		try {
			const res = await fetch(
				`https://ipapi.co/${encodeURIComponent(ip)}/json/`,
				{ signal: controller.signal }
			);
			clearTimeout(timeout);
			if (res.ok) {
				const data: any = await res.json();
				const city = data?.city || '';
				const region = data?.region || '';
				const country = data?.country_name || data?.country || '';
				const parts = [city, region, country].filter(Boolean);
				return parts.join(', ');
			}
		} catch {}
		// fallback
		const res2 = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`);
		if (res2.ok) {
			const data2: any = await res2.json();
			const city = data2?.city || '';
			const region = data2?.region || '';
			const country = data2?.country || '';
			const parts = [city, region, country].filter(Boolean);
			return parts.join(', ');
		}
	} catch {}
	return '';
}

// Helper to create a session record and return sessionId.
// Pass tenantSessionModel for tenant-scoped sessions.
export async function createSessionRecord(req: Request, userId: string, tenantSessionModel?: any) {
	const sessionId = crypto.randomUUID();
	try {
		const ua = (req.headers['user-agent'] as string) || '';
		let device = '';
		if (/Mobile|Android|iPhone|iPad/i.test(ua)) device = 'Mobile';
		else if (/Tablet|iPad/i.test(ua)) device = 'Tablet';
		else device = 'Desktop';
		let os = '';
		if (/Windows/i.test(ua)) os = 'Windows';
		else if (/Mac OS X/i.test(ua)) os = 'macOS';
		else if (/Android/i.test(ua)) os = 'Android';
		else if (/iPhone|iPad|iOS/i.test(ua)) os = 'iOS';
		else if (/Linux/i.test(ua)) os = 'Linux';
		let browser = '';
		if (/Chrome\//i.test(ua)) browser = 'Chrome';
		else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';
		else if (/Firefox\//i.test(ua)) browser = 'Firefox';
		else if (/Edg\//i.test(ua)) browser = 'Edge';

		const ip = getTrustedClientIp(req as any);

		const location = await resolveGeoLocation(ip);
		const Model = tenantSessionModel || Session;
		await new Model({
			userId,
			sessionId,
			userAgent: ua,
			ip,
			device,
			os,
			browser,
			location,
		}).save();
	} catch (e) {
		console.error('Failed to save session record:', e);
	}
	return sessionId;
}

// Authorization middleware for role-based access
export function authorize(allowedRoles: string[]) {
	return (req: Request, res: Response, next: NextFunction) => {
		if (!req.user) {
			return res.status(401).json({ message: 'Authentication required' });
		}

		if (allowedRoles.length > 0 && !allowedRoles.includes(req.user.role)) {
			return res.status(403).json({
				message: 'You do not have permission to access this resource',
			});
		}

		next();
	};
}

// Permission-based authorization middleware (tenant-aware)
/** Cukup punya salah satu izin yang disebut. */
export function requirePermission(...permissions: string[]) {
	return async (req: Request, res: Response, next: NextFunction) => {
		try {
			if (!req.user) {
				return res.status(401).json({ message: 'Authentication required' });
			}

			let effectivePermissions: string[];
			if (req.isTenantRequest && req.tenantModels) {
				const { createTenantStorage } = await import('./tenant-storage');
				const tenantStorage = createTenantStorage(req.tenantModels);
				effectivePermissions = await tenantStorage.getUserPermissions(String(req.user._id));
			} else {
				effectivePermissions = await mainStorage.getUserPermissions(String(req.user._id));
			}

			if (!permissions.some((p) => effectivePermissions.includes(p))) {
				return res.status(403).json({
					message: 'You do not have permission to perform this action',
				});
			}

			next();
		} catch (error) {
			console.error('Permission check error:', error);
			return res.status(500).json({ message: 'Internal server error' });
		}
	};
}

/**
 * Level jabatan bawaan (1 = paling atas). Role kustom memakai `level` dari
 * dokumen Role di database — peta ini hanya cadangan bila dokumen Role tidak
 * bisa dibaca (mis. nama role legacy).
 */
const BUILTIN_ROLE_LEVELS: { [key: string]: number } = {
	owner: 1,
	admin: 2,
	chair: 3,
	vice_chair: 4,
	bph: 5,
	division_head: 6,
	medinfo: 6,
};

/** Nama role paling atas (tidak boleh dipindahkan/diturunkan siapa pun). */
export const TOP_ROLE_NAME = 'owner';
/** Level tertinggi (angka terkecil) yang dianggap "paling atas". */
export const TOP_ROLE_LEVEL = 1;

/** Level efektif sebuah nama role. Dokumen Role diutamakan, peta bawaan sebagai cadangan. */
export function roleLevelOf(roleName: string, rolesByLevel?: Map<string, number>): number {
	if (rolesByLevel && rolesByLevel.has(roleName)) {
		const lv = rolesByLevel.get(roleName);
		if (typeof lv === 'number' && Number.isFinite(lv)) return lv;
	}
	const builtin = BUILTIN_ROLE_LEVELS[roleName];
	return typeof builtin === 'number' ? builtin : 999;
}

/** True bila role ini adalah role paling atas (owner / level 1). */
export function isTopRole(roleName: string, rolesByLevel?: Map<string, number>): boolean {
	return roleName === TOP_ROLE_NAME || roleLevelOf(roleName, rolesByLevel) <= TOP_ROLE_LEVEL;
}

/**
 * Check if user can manage roles (only higher level roles can manage lower level roles).
 * Owner kirim `rolesByLevel` (nama → level) agar role kustom ikut terhitung.
 */
export function canManageRole(
	userRole: string,
	targetRole: string,
	rolesByLevel?: Map<string, number>,
): boolean {
	// Hanya boleh bila level yang mengelola LEBIH TINGGI (angka lebih kecil)
	// daripada level target. Level sama tidak boleh saling mengubah.
	return roleLevelOf(userRole, rolesByLevel) < roleLevelOf(targetRole, rolesByLevel);
}

/**
 * Aturan keras: role paling atas (owner) tidak boleh diubah/diturunkan SIAPA PUN,
 * termasuk oleh dirinya sendiri. Berlaku untuk semua jalur tulis role.
 */
export function assertTopRoleImmutable(
	targetRole: string,
	nextRole?: string,
	rolesByLevel?: Map<string, number>,
): { ok: true } | { ok: false; message: string } {
	if (isTopRole(targetRole, rolesByLevel)) {
		return {
			ok: false,
			message:
				'Role pemilik (owner / level tertinggi) tidak dapat diubah atau diturunkan oleh siapa pun, termasuk oleh pemiliknya sendiri.',
		};
	}
	if (nextRole !== undefined && isTopRole(nextRole, rolesByLevel)) {
		return {
			ok: false,
			message:
				'Role pemilik (owner / level tertinggi) tidak dapat diberikan melalui perubahan role. Hanya boleh ada satu pemilik.',
		};
	}
	return { ok: true };
}

/**
 * Bangun peta nama→level dari dokumen Role yang aktif di storage (tenant-aware).
 * Gagal baca → peta kosong, pemanggil jatuh ke level bawaan.
 */
export async function buildRoleLevelMap(
	storage: { getAllRoles: () => Promise<any[]> },
): Promise<Map<string, number>> {
	const map = new Map<string, number>();
	try {
		const roles = (await storage.getAllRoles()) as any[];
		for (const r of roles || []) {
			if (typeof r?.name === 'string' && typeof r?.level === 'number') {
				map.set(r.name, r.level);
			}
		}
	} catch (error) {
		console.error('buildRoleLevelMap: gagal membaca roles, memakai level bawaan', error);
	}
	return map;
}

// Type augmentation for Express Request
declare global {
	namespace Express {
		interface Request {
			user?: UserWithRole;
		}
	}
}
