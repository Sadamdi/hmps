import { isCommonWeakPassword, WeakPasswordError } from '../lib/weak-passwords';
/**
 * API Karya Mahasiswa TI — /api/karya/*
 *
 * Tiga pintu, tiga lapis izin:
 *  - /auth/* dan /me/*   : akun mahasiswa (cookie `studentToken`, lihat services/karya-auth.ts)
 *  - /public/*           : siapa saja; HANYA karya publik + disetujui milik akun aktif
 *  - /admin/*            : pengurus dengan permission `karya.view` / `karya.manage`
 *
 * Semua kepemilikan diambil dari sesi server (studentId), tidak pernah dari input client.
 * Fitur ini hanya untuk situs utama (bukan tenant komunitas).
 */
import { classifyStaleProjects } from '../services/karya-classify';
import { karyaThumb } from '../services/karya-image-cache';
import crypto from 'crypto';
import { Router, type Request, type Response, type NextFunction } from 'express';
import odm from '../../db/pg';
import { z } from 'zod';
import { OtpChallenge } from '../../db/models';
import { authenticate, hashPassword, requirePermission, verifyPassword } from '../auth';
import { getRealClientIp } from '../lib/geoip';
import { logLoginAttempt } from '../models/login-attempt';
import { logActivity } from '../models/activity';
import { accountLockRemaining, recordAccountLoginFailure, resetAccountLoginFailures } from '../middleware/account-login-throttle';
import { createPublicRateLimiter } from '../middleware/public-rate-limit';
import { createLoginLimiter } from '../security';
import { isChallengeId, createOtpChallenge, verifyOtpChallenge, OtpError, RateLimitError } from '../services/otp';
import { getKaryaSettings, KaryaProject, KaryaSettings, KaryaShortlink, KaryaStudent, KaryaStudentSession } from '../models/karya';
import {
	authenticateStudent,
	checkStudentEmail,
	currentStudentSid,
	endStudentSession,
	getStudent,
	normalizeStudentEmail,
	ownStudent,
	warningOut,
	startStudentSession,
	studentAccessBlock,
	uniqueUsername,
	validUsername,
} from '../services/karya-auth';
import { fetchPublicRepo, isDrivePublic, RepoFetchError } from '../services/karya-repo';
import { fetchReadmeInsights, markdownToHtml, README_IMAGE_HOSTS } from '../services/karya-readme';
import { sendKaryaWarningEmail } from '../services/email';
import { cleanKaryaCategories, karyaCategoriesOf, normalizeCustomCategory } from '@shared/karya';
import { canonicalKaryaTag, inferKaryaStack } from '@shared/karya-tags';
import { preAnalyzeEmbedsInHtml } from '../services/embed-domain-analysis';
import { fetchLinkPreview, LinkPreviewError, verifyMediaUrl } from '../services/karya-link-preview';
import {
	buildContributorEntries,
	contributorCandidatesFromRepo,
	githubLoginFromUrl,
	linkStudentToContributions,
	publicContributors,
	resolveContributorInput,
	syncProjectContributors,
	syncStaleContributors,
} from '../services/karya-contributors';

// Backfill bertahap: karya lama/baru dengan repo GitHub disinkron kontributornya tiap 6 jam (15 karya per putaran).
if (process.env.NODE_ENV !== 'test') {
	setTimeout(() => void syncStaleContributors(15).catch(() => null), 60_000).unref?.();
	setInterval(() => void syncStaleContributors(15).catch(() => null), 6 * 3_600_000).unref?.();
	setTimeout(() => void classifyStaleProjects(15).catch(() => null), 120_000).unref?.();
	setInterval(() => void classifyStaleProjects(15).catch(() => null), 3 * 3_600_000).unref?.();
}

/** Deskripsi HTML disimpan apa adanya; domain embed di dalamnya dianalisis di background (sekali per domain). */
function preAnalyzed(html: string): string {
	preAnalyzeEmbedsInHtml(html);
	return html;
}
import { deleteKaryaMediaFile, karyaMediaMiddleware, uploadKaryaMedia } from '../upload';
import { sanitizeCmsHtml } from '../utils/cms-html';
import { renderKaryaCover } from '../services/karya-cover';
import {
	angkatanFromNim,
	classifyKaryaLink,
	cleanHttpsUrl,
	cleanKaryaTags,
	cleanSocialLinks,
	gdriveFileIdFromUrl,
	KARYA_CATEGORIES,
	KARYA_LIMITS,
	KARYA_NOT_ELIGIBLE_MESSAGE,
	karyaSlugify,
	parseRepoUrl,
	validShortlinkSlug,
	youtubeIdFromUrl,
	type KaryaProjectCard,
	type KaryaStudentPublic,
} from '../../shared/karya';

const router = Router();

const authLimiter = createPublicRateLimiter('karya-auth', [
	{ windowMs: 10 * 60_000, maxPerIp: 30, maxPerDevice: 15, label: '10 menit' },
	{ windowMs: 24 * 60 * 60_000, maxPerIp: 300, maxPerDevice: 100, label: '1 hari' },
]);
const loginGuard = createLoginLimiter();
const writeLimiter = createPublicRateLimiter('karya-write', [
	{ windowMs: 10 * 60_000, maxPerIp: 120, maxPerDevice: 80, label: '10 menit' },
]);
const repoLimiter = createPublicRateLimiter('karya-repo', [
	{ windowMs: 10 * 60_000, maxPerIp: 30, maxPerDevice: 20, label: '10 menit' },
]);
const publicLimiter = createPublicRateLimiter('karya-public', [
	{ windowMs: 60_000, maxPerIp: 120, maxPerDevice: 120, label: '1 menit' },
]);

const PASSWORD_MIN = 8;
/** Kode & link aktivasi akun berlaku 24 jam (kirim ulang dari dashboard bila lewat). */
const ACTIVATION_TTL_MINUTES = 24 * 60;

/** Browser & OS ringkas dari user-agent (untuk daftar perangkat). */
function describeUserAgent(ua: string): { browser: string; os: string } {
	const u = String(ua || '');
	const browser = /Edg\//.test(u) ? 'Edge' : /OPR\//.test(u) ? 'Opera' : /SamsungBrowser/.test(u) ? 'Samsung Internet' : /Firefox\//.test(u) ? 'Firefox' : /Chrome\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : 'Browser lain';
	const os = /Windows/.test(u) ? 'Windows' : /Android/.test(u) ? 'Android' : /iPhone|iPad|iOS/.test(u) ? 'iOS' : /Mac OS X/.test(u) ? 'macOS' : /Linux/.test(u) ? 'Linux' : 'OS lain';
	return { browser, os };
}

/** IP disamarkan sebagian (privasi): 36.72.x.x / 2001:db8:…. */
function maskIp(ip: string): string {
	const s = String(ip || '').replace(/^::ffff:/, '');
	if (/^\d+\.\d+\.\d+\.\d+$/.test(s)) return s.split('.').slice(0, 2).join('.') + '.x.x';
	if (s.includes(':')) return s.split(':').slice(0, 3).join(':') + ':…';
	return s ? 'tersamar' : '';
}
const fail = (res: Response, status: number, message: string, code: string, details?: unknown) =>
	res.status(status).json({ success: false, message, error: { code, ...(details ? { details } : {}) } });
const ok = (res: Response, data: unknown, message = 'OK', meta?: unknown) =>
	res.json({ success: true, message, data, ...(meta ? { meta } : {}) });
const reqIp = (req: Request) => String(getRealClientIp(req) || (req as any).ip || '').slice(0, 64);
const cleanText = (v: unknown, max: number) => String(v ?? '').replace(/\u0000/g, '').trim().slice(0, max);
const cleanName = (v: unknown) => cleanText(v, 80).replace(/\s+/g, ' ');
const isId = (v: unknown) => typeof v === 'string' && /^[a-f0-9]{24}$/.test(v);

function otpErrorResponse(res: Response, e: unknown) {
	if (e instanceof WeakPasswordError) return fail(res, 400, e.message, e.code);
	if (e instanceof RateLimitError) return res.status(429).json({ success: false, message: e.message, retryAfterSeconds: e.retryAfterSeconds, error: { code: 'RATE_LIMITED' } });
	if (e instanceof OtpError) return fail(res, 400, e.message, 'OTP_INVALID');
	console.error('[karya]', e);
	return fail(res, 500, 'Terjadi kesalahan. Coba lagi.', 'INTERNAL');
}

const notEligible = (res: Response) => fail(res, 403, KARYA_NOT_ELIGIBLE_MESSAGE, 'NOT_TI_STUDENT');

/** Fitur dimatikan admin → semua endpoint mahasiswa & publik ditutup (admin tetap bisa). */
async function requireEnabled(_req: Request, res: Response, next: NextFunction) {
	const s = await getKaryaSettings();
	if (!s.enabled) return fail(res, 503, 'Fitur Karya Mahasiswa sedang dinonaktifkan oleh administrator.', 'KARYA_DISABLED');
	next();
}

/** Mahasiswa TI dengan email terverifikasi → akun Encoder Store disiapkan sekaligus. */
async function ensureStoreAccount(req: Request, res: Response, student: any): Promise<boolean> {
	const { createBuyerFromStudent, quietly } = await import('../services/account-provision');
	return !!(await quietly('pembeli dari mahasiswa', () => createBuyerFromStudent(req, res, student)));
}

async function completeLogin(req: Request, res: Response, student: any, extra: Record<string, unknown> = {}) {
	await startStudentSession(req, res, student);
	const fresh: any = await KaryaStudent.findById(student._id).lean();
	if (await ensureStoreAccount(req, res, fresh)) extra = { ...extra, storeCreated: true };
	return ok(res, { student: ownStudent(fresh), ...extra }, 'Berhasil masuk');
}

// ═════════════════════════════ AUTH ═════════════════════════════

router.get('/auth/config', async (_req, res) => {
	const s = await getKaryaSettings();
	const { googleLoginEnabled } = await import('../services/google-login');
	ok(res, {
		enabled: s.enabled,
		registrationOpen: s.registrationOpen,
		reviewMode: s.reviewMode,
		uploadsEnabled: s.uploadsEnabled,
		shortlinkReview: s.shortlinkReview,
		tutorialYoutubeUrl: s.tutorialYoutubeUrl,
		tutorialGdriveUrl: s.tutorialGdriveUrl,
		googleEnabled: googleLoginEnabled(),
		limits: KARYA_LIMITS,
		categories: KARYA_CATEGORIES,
	});
});

const registerSchema = z.object({
	name: z.string().min(1).max(80),
	email: z.string().min(5).max(200),
	password: z.string().min(PASSWORD_MIN).max(200),
});

router.post('/auth/register', requireEnabled, authLimiter, async (req, res) => {
	const parsed = registerSchema.safeParse(req.body || {});
	if (!parsed.success) return fail(res, 400, `Lengkapi nama, email, dan password (minimal ${PASSWORD_MIN} karakter)`, 'VALIDATION_ERROR');
	if (isCommonWeakPassword(parsed.data.password)) return fail(res, 400, new WeakPasswordError().message, 'WEAK_PASSWORD');
	const settings = await getKaryaSettings();
	if (!settings.registrationOpen) return fail(res, 403, 'Pendaftaran akun mahasiswa sedang ditutup administrator.', 'REGISTRATION_CLOSED');
	const email = normalizeStudentEmail(parsed.data.email);
	const elig = checkStudentEmail(email);
	if (!elig.ok) return notEligible(res);
	try {
		let s: any = await KaryaStudent.findOne({ email });
		if (s && s.status !== 'pending') return fail(res, 409, 'Email ini sudah terdaftar. Silakan masuk, atau pakai "Lupa password".', 'EMAIL_REGISTERED');
		const fields = { name: cleanName(parsed.data.name), passwordHash: await hashPassword(parsed.data.password), nim: elig.nim, verifiedTi: true, status: 'active', emailVerified: false };
		if (s) {
			await KaryaStudent.updateOne({ _id: s._id }, { $set: fields, $inc: { tokenVersion: 1 } });
			s = await KaryaStudent.findById(s._id);
		} else s = await KaryaStudent.create({ email, username: await uniqueUsername(fields.name || 'mahasiswa'), ...fields });
		// Akun langsung bisa dipakai; publikasi karya terkunci sampai email diaktivasi (kode/link berlaku 24 jam)
		const otp = await createOtpChallenge({ purpose: 'karya_register', email, userId: String(s._id), ttlMinutes: ACTIVATION_TTL_MINUTES, requestIp: reqIp(req), username: s.name });
		return completeLogin(req, res, s.toObject ? s.toObject() : s, { created: true, activation: { challengeId: otp.challengeId, expiresAt: otp.expiresAt } });
	} catch (e) {
		otpErrorResponse(res, e);
	}
});

// Kode 6 digit dari email ATAU token link verifikasi (semua tujuan OTP punya link, lihat services/otp.ts)
const otpVerifySchema = z.object({ challengeId: z.string().min(10).max(64), code: z.string().regex(/^(\d{6}|[A-Za-z0-9_-]{43})$/) });

router.post('/auth/register/verify', requireEnabled, authLimiter, async (req, res) => {
	const parsed = otpVerifySchema.safeParse(req.body || {});
	if (!parsed.success) return fail(res, 400, 'Kode OTP 6 digit wajib diisi', 'VALIDATION_ERROR');
	try {
		const r = await verifyOtpChallenge({ challengeId: parsed.data.challengeId, code: parsed.data.code, purpose: 'karya_register' });
		const s: any = r.userId ? await KaryaStudent.findById(r.userId) : null;
		if (!s || s.email !== r.email) return fail(res, 400, 'Pendaftaran tidak ditemukan. Daftar ulang.', 'REGISTRATION_NOT_FOUND');
		const block = studentAccessBlock(s);
		if (block) return fail(res, block.status, block.message, block.code);
		s.emailVerified = true;
		if (s.status === 'pending') s.status = 'active';
		await s.save();
		const me = await getStudent(req);
		// Diaktivasi dari browser yang sama → tetap masuk; dari perangkat lain (link email) → masuk juga (pemilik email terbukti)
		if (me && String(me._id) === String(s._id)) {
			const storeCreated = await ensureStoreAccount(req, res, s.toObject());
			return ok(res, { student: ownStudent(s.toObject()), activated: true, storeCreated }, 'Email berhasil diaktivasi');
		}
		return completeLogin(req, res, s.toObject(), { activated: true });
	} catch (e) {
		otpErrorResponse(res, e);
	}
});

const loginSchema = z.object({ email: z.string().min(3).max(200), password: z.string().min(1).max(200) });

router.post('/auth/login', requireEnabled, loginGuard, async (req, res) => {
	const parsed = loginSchema.safeParse(req.body || {});
	if (!parsed.success) return fail(res, 400, 'Email dan password wajib diisi', 'VALIDATION_ERROR');
	const email = normalizeStudentEmail(parsed.data.email);
	const ip = getRealClientIp(req);
	// Kunci per AKUN, sama dengan login pengurus: 10 gagal / 15 menit dari IP mana pun
	const throttleKey = `student-all:${email}`;
	const lockedFor = accountLockRemaining(throttleKey);
	if (lockedFor > 0) {
		void logLoginAttempt({ ip, email, success: false, reason: 'locked', scope: 'student' });
		return res.status(429).json({ success: false, message: 'Terlalu banyak percobaan login. Coba lagi nanti.', retryAfter: lockedFor, error: { code: 'ACCOUNT_LOGIN_THROTTLED' } });
	}
	const s: any = await KaryaStudent.findOne({ email }).lean();
	const passOk = !!s?.passwordHash && (await verifyPassword(parsed.data.password, s.passwordHash));
	if (!s || !passOk) {
		recordAccountLoginFailure(throttleKey);
		void logLoginAttempt({ ip, email, success: false, reason: s ? 'invalid_password' : 'not_found', scope: 'student' });
		// Email di luar UIN/TI dan belum punya akun → beri tahu aturan aksesnya (bukan rahasia)
		if (!s && !checkStudentEmail(email).ok) return notEligible(res);
		return fail(res, 401, 'Email atau password salah', 'INVALID_CREDENTIALS');
	}
	resetAccountLoginFailures(throttleKey);
	const block = studentAccessBlock(s);
	if (block) return fail(res, block.status, block.message, block.code);
	if (s.status !== 'active') return fail(res, 403, 'Akun belum aktif. Daftar ulang untuk menerima email aktivasi.', 'EMAIL_UNVERIFIED');
	void logLoginAttempt({ ip, email, success: true, reason: 'success', userId: s._id, scope: 'student' });
	return completeLogin(req, res, s);
});

const googleSchema = z.object({ idToken: z.string().min(10).max(8192) });

async function verifyGoogle(res: Response, idToken: string) {
	const { verifyGoogleIdToken, GoogleLoginError } = await import('../services/google-login');
	try {
		return await verifyGoogleIdToken(idToken);
	} catch (err) {
		if (err instanceof GoogleLoginError) fail(res, err.code === 'GOOGLE_LOGIN_DISABLED' ? 503 : 401, err.message, err.code);
		else fail(res, 500, 'Gagal memverifikasi login Google', 'INTERNAL');
		return null;
	}
}

router.post('/auth/google', requireEnabled, loginGuard, async (req, res) => {
	const parsed = googleSchema.safeParse(req.body || {});
	if (!parsed.success) return fail(res, 400, 'Permintaan login Google tidak valid', 'VALIDATION_ERROR');
	const g = await verifyGoogle(res, parsed.data.idToken);
	if (!g) return;
	try {
		const email = normalizeStudentEmail(g.email);
		const lockedFor = accountLockRemaining(`student-all:${email}`);
		if (lockedFor > 0) return res.status(429).json({ success: false, message: 'Terlalu banyak percobaan login. Coba lagi nanti.', retryAfter: lockedFor, error: { code: 'ACCOUNT_LOGIN_THROTTLED' } });
		const s: any = (await KaryaStudent.findOne({ googleSub: g.uid })) || (await KaryaStudent.findOne({ email }));
		if (s && s.status !== 'pending' && s.status !== 'deleted') {
			const block = studentAccessBlock(s);
			if (block) return fail(res, block.status, block.message, block.code);
			if (!s.googleSub) s.googleSub = g.uid;
			if (!s.avatarUrl && g.picture) s.avatarUrl = g.picture;
			if (!s.emailVerified) {
				// Email terbukti milik pemilik Google: cabut semua sesi yang dibuat sebelum verifikasi
				s.tokenVersion = (s.tokenVersion || 0) + 1;
				await KaryaStudentSession.updateMany({ studentId: s._id, revokedAt: null }, { $set: { revokedAt: new Date() } });
			}
			s.emailVerified = true;
			await s.save();
			void logLoginAttempt({ ip: getRealClientIp(req), email, success: true, reason: 'success', userId: s._id, scope: 'student' });
			return completeLogin(req, res, s.toObject());
		}
		// Belum punya akun: hanya email mahasiswa TI yang boleh lanjut onboarding
		if (!checkStudentEmail(email).ok) return notEligible(res);
		const settings = await getKaryaSettings();
		if (!settings.registrationOpen) return fail(res, 403, 'Pendaftaran akun mahasiswa sedang ditutup administrator.', 'REGISTRATION_CLOSED');
		return ok(res, { needsOnboarding: true, email, name: cleanName(g.name) });
	} catch (e) {
		console.error('[karya] google', e);
		return fail(res, 500, 'Login Google gagal. Coba lagi.', 'INTERNAL');
	}
});

const googleCompleteSchema = z.object({
	idToken: z.string().min(10).max(8192),
	name: z.string().min(1).max(80),
	password: z.string().min(PASSWORD_MIN).max(200),
	confirmPassword: z.string().min(1).max(200),
});

router.post('/auth/google/complete', requireEnabled, authLimiter, async (req, res) => {
	const parsed = googleCompleteSchema.safeParse(req.body || {});
	if (!parsed.success) return fail(res, 400, `Lengkapi nama dan password (minimal ${PASSWORD_MIN} karakter)`, 'VALIDATION_ERROR');
	if (parsed.data.password !== parsed.data.confirmPassword) return fail(res, 400, 'Konfirmasi password tidak sama', 'PASSWORD_MISMATCH');
	const g = await verifyGoogle(res, parsed.data.idToken);
	if (!g) return;
	try {
		const email = normalizeStudentEmail(g.email); // selalu dari Google, bukan dari client
		const elig = checkStudentEmail(email);
		if (!elig.ok) return notEligible(res);
		const settings = await getKaryaSettings();
		if (!settings.registrationOpen) return fail(res, 403, 'Pendaftaran akun mahasiswa sedang ditutup administrator.', 'REGISTRATION_CLOSED');
		const existing: any = (await KaryaStudent.findOne({ googleSub: g.uid })) || (await KaryaStudent.findOne({ email }));
		if (existing && existing.status !== 'pending' && existing.status !== 'deleted') return fail(res, 409, 'Akun sudah ada. Silakan masuk.', 'EMAIL_REGISTERED');
		const fields = {
			email,
			emailVerified: true,
			status: 'active' as const,
			googleSub: g.uid,
			...(g.picture ? { avatarUrl: g.picture } : {}),
			nim: elig.nim,
			verifiedTi: true,
			name: cleanName(parsed.data.name),
			passwordHash: await hashPassword(parsed.data.password),
		};
		const s: any = existing
			? await KaryaStudent.findOneAndUpdate({ _id: existing._id }, { $set: fields }, { new: true })
			: await KaryaStudent.create({ ...fields, username: await uniqueUsername(fields.name || 'mahasiswa') });
		return completeLogin(req, res, s.toObject ? s.toObject() : s, { created: true });
	} catch (e) {
		if (e instanceof WeakPasswordError) return fail(res, 400, e.message, e.code);
		console.error('[karya] google complete', e);
		return fail(res, 500, 'Gagal membuat akun. Coba lagi.', 'INTERNAL');
	}
});

/** Pembeli yang membuka Karya TI: apa yang bisa/harus dilakukan (tanpa membuat apa pun). */
router.get('/auth/access', publicLimiter, async (req, res) => {
	const { getBuyer } = await import('../services/buyer-auth');
	const buyer = await getBuyer(req);
	const { sessionAccounts, groupOf } = await import('../services/account-link');
	/** Akun Karya yang sudah diintegrasikan dengan akun yang sedang masuk (bisa dibuka tanpa login ulang). */
	const linkedStudent = async (sessions: Awaited<ReturnType<typeof sessionAccounts>>) => {
		for (const s of sessions) {
			const m = (await groupOf(s.key))?.members.find((x) => x.account.type === 'student');
			if (m) return { key: m.account.key, email: m.account.email };
		}
		return undefined;
	};
	try {
		if (!buyer) {
			// Pengurus bukan tamu: jangan dilempar ke /login (di sana langsung dipantulkan ke dashboard pengurus)
			const sessions = await sessionAccounts(req);
			const staff = sessions.find((a) => a.type === 'staff');
			if (!staff) return ok(res, { state: 'guest' });
			return ok(res, { state: 'staff', email: staff.email, name: staff.name, linked: await linkedStudent(sessions) });
		}
		const { karyaAccessForBuyer } = await import('../services/account-provision');
		const { state } = await karyaAccessForBuyer(buyer);
		ok(res, { state, email: buyer.email, name: buyer.name || '', linked: state === 'ready' ? undefined : await linkedStudent(await sessionAccounts(req)) });
	} catch (e) {
		console.error('[karya] access', e);
		fail(res, 500, 'Terjadi kesalahan. Coba lagi.', 'INTERNAL');
	}
});

/** Aktifkan Karya TI dari sesi pembeli (email kampus TI terverifikasi). Akun yang sudah ada tidak disentuh. */
router.post('/auth/from-buyer', requireEnabled, authLimiter, async (req, res) => {
	const { getBuyer } = await import('../services/buyer-auth');
	const buyer = await getBuyer(req);
	if (!buyer) return fail(res, 401, 'Silakan masuk dulu', 'BUYER_AUTH_REQUIRED');
	try {
		const { activateStudentFromBuyer } = await import('../services/account-provision');
		const r = await activateStudentFromBuyer(req, res, buyer, req.body?.reactivate === true);
		if (!r.created) return fail(res, 409, 'Akun Karya TI tidak bisa diaktifkan otomatis untuk akun ini.', `KARYA_${r.state.toUpperCase()}`);
		ok(res, { activated: true }, 'Akun Karya TI aktif');
	} catch (e) {
		console.error('[karya] from-buyer', e);
		fail(res, 500, 'Gagal mengaktifkan akun Karya TI. Coba lagi.', 'INTERNAL');
	}
});

router.post('/auth/logout', async (req, res) => {
	const { logoutLinked } = await import('../services/account-link');
	await logoutLinked(req, res, 'student');
	ok(res, null, 'Berhasil keluar');
});

router.get('/auth/me', async (req, res) => {
	const s = await getStudent(req);
	ok(res, { student: s ? ownStudent(s) : null });
});

// ── Pintu masuk tunggal /login: cek akun mana (mahasiswa / pembeli) yang cocok dengan email+password TANPA membuat sesi ──
const targetsSchema = z.object({ email: z.string().min(3).max(200), password: z.string().min(1).max(200) });

router.post('/auth/password-targets', authLimiter, async (req, res) => {
	const parsed = targetsSchema.safeParse(req.body || {});
	if (!parsed.success) return fail(res, 400, 'Email dan password wajib diisi', 'VALIDATION_ERROR');
	const email = normalizeStudentEmail(parsed.data.email);
	const ip = getRealClientIp(req);
	const key = `targets:${email}:${ip}`;
	const lockedFor = accountLockRemaining(key);
	if (lockedFor > 0) return res.status(429).json({ success: false, message: 'Terlalu banyak percobaan login. Coba lagi nanti.', retryAfter: lockedFor, error: { code: 'ACCOUNT_LOGIN_THROTTLED' } });
	try {
		const { Customer } = await import('../../db/models');
		const [s, c]: any[] = await Promise.all([KaryaStudent.findOne({ email }).select('passwordHash status').lean(), Customer.findOne({ email }).select('passwordHash status').lean()]);
		const [student, buyer] = await Promise.all([
			s?.passwordHash && s.status !== 'deleted' ? verifyPassword(parsed.data.password, s.passwordHash) : Promise.resolve(false),
			c?.passwordHash && c.status === 'active' ? verifyPassword(parsed.data.password, c.passwordHash) : Promise.resolve(false),
		]);
		if (!student && !buyer) recordAccountLoginFailure(key);
		else resetAccountLoginFailures(key);
		// Hanya mengungkap akun yang password-nya BENAR (bukan keberadaan email); pengurus dicek lewat login pengurus
		ok(res, { student: !!student, buyer: !!buyer, studentEligible: checkStudentEmail(email).ok });
	} catch (e) {
		console.error('[karya] password-targets', e);
		fail(res, 500, 'Terjadi kesalahan. Coba lagi.', 'INTERNAL');
	}
});

// ── Password: lupa password (OTP) ──
const GENERIC_OTP_MSG = 'Jika email terdaftar, kode OTP sudah dikirim ke email tersebut.';

router.post('/auth/password/otp', requireEnabled, authLimiter, async (req, res) => {
	const me = await getStudent(req);
	const email = me ? me.email : normalizeStudentEmail(req.body?.email);
	if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return fail(res, 400, 'Format email tidak valid', 'EMAIL_INVALID');
	try {
		const s: any = me || (await KaryaStudent.findOne({ email, status: 'active' }).lean());
		if (!s || s.status !== 'active' || studentAccessBlock(s)) return ok(res, { challengeId: null }, GENERIC_OTP_MSG);
		const { challengeId } = await createOtpChallenge({ purpose: 'karya_password', email: s.email, userId: String(s._id), ttlMinutes: 10, requestIp: reqIp(req) });
		ok(res, { challengeId }, GENERIC_OTP_MSG);
	} catch (e) {
		otpErrorResponse(res, e);
	}
});

const resetSchema = otpVerifySchema.extend({ newPassword: z.string().min(PASSWORD_MIN).max(200) });

router.post('/auth/password/reset', requireEnabled, authLimiter, async (req, res) => {
	const parsed = resetSchema.safeParse(req.body || {});
	if (!parsed.success) return fail(res, 400, `Kode OTP dan password baru (minimal ${PASSWORD_MIN} karakter) wajib diisi`, 'VALIDATION_ERROR');
	if (isCommonWeakPassword(parsed.data.newPassword)) return fail(res, 400, new WeakPasswordError().message, 'WEAK_PASSWORD');
	try {
		const r = await verifyOtpChallenge({ challengeId: parsed.data.challengeId, code: parsed.data.code, purpose: 'karya_password' });
		const s: any = r.userId ? await KaryaStudent.findById(r.userId) : null;
		if (!s || s.email !== r.email || s.status !== 'active') return fail(res, 400, 'Akun tidak ditemukan', 'STUDENT_NOT_FOUND');
		const block = studentAccessBlock(s);
		if (block) return fail(res, block.status, block.message, block.code);
		s.passwordHash = await hashPassword(parsed.data.newPassword);
		s.emailVerified = true;
		s.tokenVersion = (s.tokenVersion || 0) + 1; // keluarkan semua sesi lama
		await s.save();
		await KaryaStudentSession.updateMany({ studentId: s._id, revokedAt: null }, { $set: { revokedAt: new Date() } });
		const { keyOf, propagatePassword } = await import('../services/account-link');
		await propagatePassword(keyOf('student', '', s._id));
		return completeLogin(req, res, s.toObject());
	} catch (e) {
		otpErrorResponse(res, e);
	}
});

// ── Ganti password saat login (pakai password lama) ──
const changePwSchema = z.object({ currentPassword: z.string().min(1).max(200), newPassword: z.string().min(PASSWORD_MIN).max(200) });

/**
 * Langkah 1 ganti password: cek password lama, simpan password baru (bcrypt) di challenge, kirim kode + link ke email.
 * Password belum berubah sampai dikonfirmasi lewat kode atau link (10 menit, sekali pakai).
 */
router.post('/auth/password/change', authenticateStudent, authLimiter, async (req, res) => {
	const parsed = changePwSchema.safeParse(req.body || {});
	if (!parsed.success) return fail(res, 400, `Password baru minimal ${PASSWORD_MIN} karakter`, 'VALIDATION_ERROR');
	const me: any = await getStudent(req);
	const s: any = await KaryaStudent.findById(me._id);
	if (!s?.passwordHash || !(await verifyPassword(parsed.data.currentPassword, s.passwordHash))) {
		return fail(res, 400, 'Password lama salah. Belum punya password? Pakai "Atur password lewat email".', 'INVALID_PASSWORD');
	}
	if (await verifyPassword(parsed.data.newPassword, s.passwordHash)) return fail(res, 400, 'Password baru tidak boleh sama dengan password lama', 'PASSWORD_SAME');
	try {
		const otp = await createOtpChallenge({
			purpose: 'karya_password_change',
			email: s.email,
			userId: String(s._id),
			ttlMinutes: 10,
			requestIp: reqIp(req),
			username: s.name,
			pendingPasswordHash: await hashPassword(parsed.data.newPassword),
		});
		ok(res, { challengeId: otp.challengeId, expiresAt: otp.expiresAt }, 'Kode dan link konfirmasi dikirim ke email. Password berubah setelah dikonfirmasi.');
	} catch (e) {
		otpErrorResponse(res, e);
	}
});

/** Langkah 2: konfirmasi dengan kode ATAU link email → pasang password baru, keluarkan semua perangkat. */
router.post('/auth/password/change/confirm', requireEnabled, authLimiter, async (req, res) => {
	const parsed = otpVerifySchema.safeParse(req.body || {});
	if (!parsed.success) return fail(res, 400, 'Kode OTP 6 digit wajib diisi', 'VALIDATION_ERROR');
	try {
		const r = await verifyOtpChallenge({ challengeId: parsed.data.challengeId, code: parsed.data.code, purpose: 'karya_password_change' });
		const s: any = r.userId ? await KaryaStudent.findById(r.userId) : null;
		if (!s || s.email !== r.email || !r.pendingPasswordHash) return fail(res, 400, 'Permintaan ganti password tidak ditemukan', 'NOT_FOUND');
		const block = studentAccessBlock(s);
		if (block) return fail(res, block.status, block.message, block.code);
		s.passwordHash = r.pendingPasswordHash;
		s.emailVerified = true;
		s.tokenVersion = (s.tokenVersion || 0) + 1;
		await s.save();
		await KaryaStudentSession.updateMany({ studentId: s._id, revokedAt: null }, { $set: { revokedAt: new Date() } });
		const { keyOf, propagatePassword } = await import('../services/account-link');
		await propagatePassword(keyOf('student', '', s._id));
		return completeLogin(req, res, s.toObject(), { passwordChanged: true });
	} catch (e) {
		otpErrorResponse(res, e);
	}
});

/**
 * Kirim ulang aktivasi TANPA login (link/kode lama kedaluwarsa atau hilang). Jawaban selalu sama agar email tidak
 * bisa ditebak; email hanya dikirim bila akun mahasiswa aktif & belum terverifikasi.
 */
router.post('/auth/activation/resend-public', requireEnabled, authLimiter, async (req, res) => {
	const email = normalizeStudentEmail(req.body?.email);
	const generic = 'Jika email terdaftar dan belum diaktivasi, kode & link aktivasi baru sudah dikirim (berlaku 24 jam).';
	if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return fail(res, 400, 'Format email tidak valid', 'EMAIL_INVALID');
	try {
		const s: any = await KaryaStudent.findOne({ email, status: 'active', emailVerified: false }).lean();
		if (!s || studentAccessBlock(s)) return ok(res, { sent: true }, generic);
		await createOtpChallenge({ purpose: 'karya_register', email, userId: String(s._id), ttlMinutes: ACTIVATION_TTL_MINUTES, requestIp: reqIp(req), username: s.name });
		ok(res, { sent: true }, generic);
	} catch (e) {
		otpErrorResponse(res, e);
	}
});

/** Kirim ulang email aktivasi (kode + link, 24 jam). */
router.post('/auth/activation/resend', requireEnabled, authenticateStudent, authLimiter, async (req, res) => {
	const me: any = await getStudent(req);
	if (me.emailVerified) return ok(res, { alreadyVerified: true }, 'Email sudah terverifikasi');
	try {
		const otp = await createOtpChallenge({ purpose: 'karya_register', email: me.email, userId: String(me._id), ttlMinutes: ACTIVATION_TTL_MINUTES, requestIp: reqIp(req), username: me.name });
		ok(res, { challengeId: otp.challengeId, expiresAt: otp.expiresAt }, 'Email aktivasi dikirim ulang');
	} catch (e) {
		otpErrorResponse(res, e);
	}
});

// ── Sesi aktif ──
router.get('/auth/sessions', authenticateStudent, async (req, res) => {
	const me = await getStudent(req);
	const sid = currentStudentSid(req);
	const rows: any[] = await KaryaStudentSession.find({ studentId: me._id, revokedAt: null }).sort({ lastActive: -1 }).limit(20).lean();
	ok(
		res,
		rows.map((s) => ({ id: String(s._id), device: s.device, ...describeUserAgent(s.userAgent), ip: maskIp(s.ip), location: s.location || '', lastActive: s.lastActive, createdAt: s.createdAt, current: s.sessionId === sid })),
	);
});

router.delete('/auth/sessions/:id', authenticateStudent, async (req, res) => {
	const me = await getStudent(req);
	if (!isId(req.params.id)) return fail(res, 400, 'ID sesi tidak valid', 'VALIDATION_ERROR');
	await KaryaStudentSession.updateOne({ _id: req.params.id, studentId: me._id }, { $set: { revokedAt: new Date() } });
	ok(res, null, 'Sesi dicabut');
});

router.post('/auth/sessions/revoke-others', authenticateStudent, async (req, res) => {
	const me = await getStudent(req);
	await KaryaStudentSession.updateMany({ studentId: me._id, revokedAt: null, sessionId: { $ne: currentStudentSid(req) } }, { $set: { revokedAt: new Date() } });
	ok(res, null, 'Semua perangkat lain dikeluarkan');
});

// ── Hapus akun (OTP) ──
router.post('/auth/delete/otp', authenticateStudent, authLimiter, async (req, res) => {
	const me = await getStudent(req);
	try {
		const { challengeId } = await createOtpChallenge({ purpose: 'karya_delete', email: me.email, userId: String(me._id), ttlMinutes: 10, requestIp: reqIp(req) });
		ok(res, { challengeId }, 'Kode konfirmasi dikirim ke email akun.');
	} catch (e) {
		otpErrorResponse(res, e);
	}
});

router.post('/auth/delete', authenticateStudent, authLimiter, async (req, res) => {
	const parsed = otpVerifySchema.safeParse(req.body || {});
	if (!parsed.success) return fail(res, 400, 'Kode OTP 6 digit wajib diisi', 'VALIDATION_ERROR');
	const me = await getStudent(req);
	try {
		const ch: any = isChallengeId(parsed.data.challengeId) ? await OtpChallenge.findById(parsed.data.challengeId).lean() : null;
		if (!ch || String(ch.userId) !== String(me._id)) return fail(res, 400, 'Kode OTP tidak valid', 'OTP_INVALID');
		await verifyOtpChallenge({ challengeId: parsed.data.challengeId, code: parsed.data.code, purpose: 'karya_delete' });
		await purgeStudent(me._id);
		await endStudentSession(req, res);
		ok(res, null, 'Akun dan semua karya dihapus');
	} catch (e) {
		otpErrorResponse(res, e);
	}
});

/** Hapus semua karya + file + shortlink, anonimkan akun. */
async function purgeStudent(studentId: any): Promise<void> {
	const id = String(studentId);
	const projects: any[] = await KaryaProject.find({ studentId }).select('media').lean();
	for (const p of projects) for (const m of p.media || []) await deleteKaryaMediaFile(m.url, id);
	const s: any = await KaryaStudent.findById(studentId).select('avatarUrl email').lean();
	// Akun Karya dihapus → login Store tidak membuatnya lagi
	if (s?.email) {
		const { Customer } = await import('../../db/models');
		await Customer.updateOne({ email: s.email }, { $set: { karyaOptOut: true } });
	}
	if (s?.avatarUrl) await deleteKaryaMediaFile(s.avatarUrl, id);
	await KaryaProject.deleteMany({ studentId });
	await KaryaShortlink.deleteMany({ studentId });
	await KaryaStudent.updateOne(
		{ _id: studentId },
		{
			$set: {
				email: `deleted-${id}@deleted.invalid`,
				username: `deleted-${id}`,
				emailVerified: false,
				passwordHash: '',
				name: '',
				headline: '',
				bio: '',
				avatarUrl: '',
				skills: [],
				social: {},
				nim: '',
				status: 'deleted',
				storageUsedBytes: 0,
			},
			$unset: { googleSub: 1 },
			$inc: { tokenVersion: 1 },
		},
	);
	await KaryaStudentSession.updateMany({ studentId, revokedAt: null }, { $set: { revokedAt: new Date() } });
}

// ═════════════════════════════ PROFIL MAHASISWA ═════════════════════════════

const profileSchema = z.object({
	name: z.string().max(80).optional(),
	username: z.string().max(30).optional(),
	headline: z.string().max(120).optional(),
	bio: z.string().max(1200).optional(),
	skills: z.array(z.string().max(30)).max(KARYA_LIMITS.maxSkills).optional(),
	social: z.record(z.string(), z.string().max(500)).optional(),
	profilePublic: z.boolean().optional(),
	/** Avatar eksternal hanya dari GitHub/Google (hasil impor) */
	avatarUrl: z.string().max(500).optional(),
	/** README profil HTML (dari editor) atau Markdown (unggah .md) */
	profileReadme: z.string().max(80000).optional(),
	profileReadmeMarkdown: z.string().max(60000).optional(),
	/** Username GitHub untuk sinkron otomatis README; '' mematikan */
	profileReadmeSync: z.string().max(39).regex(/^[A-Za-z0-9-]*$/).optional(),
});

router.patch('/me/profile', requireEnabled, authenticateStudent, writeLimiter, async (req, res) => {
	const parsed = profileSchema.safeParse(req.body || {});
	if (!parsed.success) return fail(res, 400, 'Data profil tidak valid', 'VALIDATION_ERROR');
	const me = await getStudent(req);
	const d = parsed.data;
	const set: Record<string, unknown> = {};
	if (d.name !== undefined) {
		const n = cleanName(d.name);
		if (!n) return fail(res, 400, 'Nama wajib diisi', 'VALIDATION_ERROR');
		set.name = n;
	}
	if (d.username !== undefined) {
		const u = String(d.username).trim().toLowerCase();
		if (!validUsername(u)) return fail(res, 400, 'Username 3–30 karakter: huruf kecil, angka, dan tanda minus.', 'USERNAME_INVALID');
		if (u !== me.username && (await KaryaStudent.exists({ $or: [{ username: u }, { previousUsernames: u }], _id: { $ne: me._id } }))) {
			return fail(res, 409, 'Username sudah dipakai', 'USERNAME_TAKEN');
		}
		set.usernameSet = true;
		if (u !== me.username) {
			set.username = u;
			// Username lama dialihkan ke yang baru (maks 5 riwayat), dan tidak bisa diambil akun lain
			set.previousUsernames = Array.from(new Set([me.username, ...(me.previousUsernames || [])])).filter((x) => x !== u).slice(0, 5);
		}
	}
	if (d.headline !== undefined) set.headline = cleanText(d.headline, 120);
	if (d.bio !== undefined) set.bio = cleanText(d.bio, 1200);
	if (d.skills !== undefined) set.skills = cleanKaryaTags(d.skills, KARYA_LIMITS.maxSkills);
	if (d.social !== undefined) set.social = cleanSocialLinks(d.social);
	if (d.profilePublic !== undefined) set.profilePublic = d.profilePublic;
	if (d.profileReadmeMarkdown !== undefined) set.profileReadme = sanitizeCmsHtml(await markdownToHtml(d.profileReadmeMarkdown, { keepBadges: true }), 60000);
	else if (d.profileReadme !== undefined) set.profileReadme = sanitizeCmsHtml(d.profileReadme, 60000);
	if (d.profileReadmeSync !== undefined) set.profileReadmeSync = d.profileReadmeSync;
	// Unggah .md = isi manual → sinkron GitHub dimatikan
	if (d.profileReadmeMarkdown !== undefined) set.profileReadmeSync = '';
	if (set.profileReadme) preAnalyzeEmbedsInHtml(String(set.profileReadme));
	if (d.avatarUrl !== undefined) {
		const url = cleanHttpsUrl(d.avatarUrl);
		const host = url ? new URL(url).hostname.toLowerCase() : '';
		if (!url || !EXTERNAL_AVATAR_HOST.test(host)) return fail(res, 400, 'Foto profil eksternal hanya dari GitHub, GitLab, Bitbucket, atau Google', 'AVATAR_INVALID');
		// Ganti dari foto unggahan → hapus file lama & kembalikan kuota
		if (me.avatarUrl && String(me.avatarUrl).startsWith('/uploads/')) {
			await deleteKaryaMediaFile(me.avatarUrl, String(me._id));
			if (me.avatarSize) await KaryaStudent.updateOne({ _id: me._id }, { $inc: { storageUsedBytes: -me.avatarSize } });
		}
		set.avatarUrl = url;
		set.avatarSize = 0;
	}
	const s = await KaryaStudent.findByIdAndUpdate(me._id, { $set: set }, { new: true }).lean();
	if (set.social) void linkStudentToContributions(s).catch(() => null);
	ok(res, { student: ownStudent(s) }, 'Profil disimpan');
});

/** Host foto profil eksternal yang diterima (hasil impor akun Git / Google). */
const EXTERNAL_AVATAR_HOST = /^(avatars\.githubusercontent\.com|[a-z0-9-]+\.googleusercontent\.com|secure\.gravatar\.com|gitlab\.com|[a-z0-9.-]+\.atl-paas\.net|bitbucket\.org)$/i;

type GitProvider = 'github' | 'gitlab' | 'bitbucket';

/** "https://gitlab.com/budi", "bitbucket.org/budi", "@budi" (+provider) → { provider, user }. */
export function parseGitProfileSource(source: string, providerHint?: string): { provider: GitProvider; user: string } | null {
	const raw = String(source || '').trim();
	const m = raw.match(/^(?:https?:\/\/)?(?:www\.)?(github\.com|gitlab\.com|bitbucket\.org)\/([^/?#\s]+)/i);
	if (m) {
		const provider = (m[1].toLowerCase().split('.')[0]) as GitProvider;
		return { provider, user: m[2] };
	}
	const user = raw.replace(/^@/, '');
	const provider = (['github', 'gitlab', 'bitbucket'].includes(String(providerHint)) ? providerHint : 'github') as GitProvider;
	if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,38}$/.test(user)) return null;
	return { provider, user };
}

/** Saran username Karya TI dari username akun Git (huruf kecil, angka, minus). */
export function suggestKaryaUsername(login: string): string {
	return String(login || '').toLowerCase().replace(/[._]+/g, '-').replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 30);
}

async function fetchJson(url: string, headers: Record<string, string> = {}) {
	const ctrl = new AbortController();
	const t = setTimeout(() => ctrl.abort(), 8000);
	try {
		const r = await fetch(url, { headers: { 'User-Agent': 'himatif-encoder-karya', ...headers }, signal: ctrl.signal });
		return { status: r.status, ok: r.ok, body: r.ok ? await r.json() : null };
	} finally {
		clearTimeout(t);
	}
}

/** Profil publik dari GitHub / GitLab / Bitbucket dalam satu bentuk. */
async function fetchGitProfile(provider: GitProvider, user: string) {
	if (provider === 'gitlab') {
		const list = await fetchJson(`https://gitlab.com/api/v4/users?username=${encodeURIComponent(user)}`);
		const first = Array.isArray(list.body) ? list.body[0] : null;
		if (!first) return { notFound: true as const };
		const full = await fetchJson(`https://gitlab.com/api/v4/users/${first.id}`);
		const g: any = full.body || first;
		const login = String(g.username || user);
		return {
			login,
			name: cleanName(g.name || ''),
			bio: cleanText(g.bio || '', 1200),
			website: cleanHttpsUrl(String(g.website_url || '').replace(/^http:/, 'https:')),
			location: cleanText(g.location || '', 80),
			avatarUrl: cleanHttpsUrl(g.avatar_url || ''),
			profileUrl: `https://gitlab.com/${login}`,
			publicRepos: 0,
			profileReadmeHtml: '',
		};
	}
	if (provider === 'bitbucket') {
		const r = await fetchJson(`https://api.bitbucket.org/2.0/users/${encodeURIComponent(user)}`);
		if (r.status === 404) return { notFound: true as const };
		if (!r.ok) return { limited: true as const };
		const g: any = r.body;
		const login = String(g.username || g.nickname || user);
		return {
			login,
			name: cleanName(g.display_name || ''),
			bio: '',
			website: cleanHttpsUrl(g.website || ''),
			location: cleanText(g.location || '', 80),
			avatarUrl: cleanHttpsUrl(g.links?.avatar?.href || ''),
			profileUrl: `https://bitbucket.org/${login}`,
			publicRepos: 0,
			profileReadmeHtml: '',
		};
	}
	const headers: Record<string, string> = { Accept: 'application/vnd.github+json' };
	if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
	const r = await fetchJson(`https://api.github.com/users/${encodeURIComponent(user)}`, headers);
	if (r.status === 404) return { notFound: true as const };
	if (!r.ok) return { limited: true as const };
	const g: any = r.body;
	const login = String(g.login || user);
	const readme = await fetchReadmeInsights(`https://github.com/${login}/${login}`, { keepBadges: true }).catch(() => null);
	return {
		login,
		name: cleanName(g.name || ''),
		bio: cleanText(g.bio || '', 1200),
		website: cleanHttpsUrl(/^https?:\/\//.test(String(g.blog || '')) ? String(g.blog).replace(/^http:/, 'https:') : g.blog ? `https://${g.blog}` : ''),
		location: cleanText(g.location || '', 80),
		avatarUrl: /^https:\/\/avatars\.githubusercontent\.com\//.test(String(g.avatar_url || '')) ? String(g.avatar_url) : '',
		profileUrl: `https://github.com/${login}`,
		publicRepos: Number(g.public_repos) || 0,
		profileReadmeHtml: readme?.descriptionHtml ? sanitizeCmsHtml(readme.descriptionHtml, 60000) : '',
	};
}

async function usernameAvailable(u: string, myId: any): Promise<boolean> {
	return !(await KaryaStudent.exists({ $or: [{ username: u }, { previousUsernames: u }], _id: { $ne: myId } }));
}

/** Cek ketersediaan username (onboarding & tab profil). */
router.get('/me/username-available', requireEnabled, authenticateStudent, async (req, res) => {
	const u = String(req.query.u || '').trim().toLowerCase();
	const me = await getStudent(req);
	if (!validUsername(u)) return ok(res, { username: u, valid: false, available: false });
	ok(res, { username: u, valid: true, available: await usernameAvailable(u, me._id) });
});

/**
 * Impor profil dari link atau username GitHub / GitLab / Bitbucket. Tidak menyimpan otomatis;
 * mengembalikan data + saran username Karya TI (sama dengan username akun Git bila tersedia).
 */
router.post('/me/profile/import', requireEnabled, authenticateStudent, repoLimiter, async (req, res) => {
	const src = parseGitProfileSource(String(req.body?.source || ''), String(req.body?.provider || ''));
	if (!src) return fail(res, 400, 'Masukkan link profil (github.com/…, gitlab.com/…, bitbucket.org/…) atau username yang valid', 'VALIDATION_ERROR');
	try {
		const p: any = await fetchGitProfile(src.provider, src.user);
		if (p.notFound) return fail(res, 404, `Akun ${src.provider} tidak ditemukan`, 'NOT_FOUND');
		if (p.limited) return fail(res, 429, `${src.provider} sedang membatasi akses. Coba lagi nanti.`, 'REPO_RATE_LIMITED');
		const me = await getStudent(req);
		const suggested = suggestKaryaUsername(p.login);
		const valid = validUsername(suggested);
		ok(res, {
			provider: src.provider,
			...p,
			username: p.login,
			githubUrl: src.provider === 'github' ? p.profileUrl : '',
			suggestedUsername: suggested,
			suggestedValid: valid,
			suggestedAvailable: valid ? await usernameAvailable(suggested, me._id) : false,
		});
	} catch {
		fail(res, 502, 'Gagal menghubungi layanan Git', 'UPSTREAM_ERROR');
	}
});

/** Ambil data profil publik GitHub (nama, bio, website, foto, lokasi) untuk diisi ke profil — tidak menyimpan otomatis. */
router.post('/me/profile/import-github', requireEnabled, authenticateStudent, repoLimiter, async (req, res) => {
	const raw = String(req.body?.username || '').trim().replace(/^https:\/\/github\.com\//i, '').replace(/\/.*$/, '');
	if (!/^[A-Za-z0-9-]{1,39}$/.test(raw)) return fail(res, 400, 'Username GitHub tidak valid', 'VALIDATION_ERROR');
	try {
		const headers: Record<string, string> = { 'User-Agent': 'himatif-encoder-karya', Accept: 'application/vnd.github+json' };
		if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
		const ctrl = new AbortController();
		const t = setTimeout(() => ctrl.abort(), 8000);
		const r = await fetch(`https://api.github.com/users/${encodeURIComponent(raw)}`, { headers, signal: ctrl.signal }).finally(() => clearTimeout(t));
		if (r.status === 404) return fail(res, 404, 'Akun GitHub tidak ditemukan', 'NOT_FOUND');
		if (!r.ok) return fail(res, 429, 'GitHub sedang membatasi akses. Coba lagi nanti.', 'REPO_RATE_LIMITED');
		const g: any = await r.json();
		const login = String(g.login || raw);
		// Tombol impor selalu ambil versi terbaru (tanpa cache)
		const readme = await fetchReadmeInsights(`https://github.com/${login}/${login}`, { keepBadges: true, maxAgeMs: 0 }).catch(() => null);
		const blog = cleanHttpsUrl(/^https?:\/\//.test(String(g.blog || '')) ? String(g.blog).replace(/^http:/, 'https:') : g.blog ? `https://${g.blog}` : '');
		ok(res, {
			username: String(g.login || raw),
			name: cleanName(g.name || ''),
			bio: cleanText(g.bio || '', 1200),
			website: blog,
			location: cleanText(g.location || '', 80),
			avatarUrl: /^https:\/\/avatars\.githubusercontent\.com\//.test(String(g.avatar_url || '')) ? String(g.avatar_url) : '',
			githubUrl: `https://github.com/${String(g.login || raw)}`,
			publicRepos: Number(g.public_repos) || 0,
			/** README profil GitHub (repo <user>/<user>), sudah disanitasi; kosong bila tidak ada */
			profileReadmeHtml: readme?.descriptionHtml ? sanitizeCmsHtml(readme.descriptionHtml, 60000) : '',
		});
	} catch {
		fail(res, 500, 'Gagal menghubungi GitHub', 'INTERNAL');
	}
});

/** Cari kontributor dari username/link profil Karya TI atau username/link GitHub. */
router.post('/me/contributors/resolve', requireEnabled, authenticateStudent, repoLimiter, async (req, res) => {
	const c = await resolveContributorInput(String(req.body?.input || ''));
	if (!c) return fail(res, 404, 'Tidak ditemukan. Pakai username/link profil Karya TI atau username/link GitHub.', 'NOT_FOUND');
	const me = await getStudent(req);
	if (c.studentId === String(me._id)) return fail(res, 400, 'Itu akunmu sendiri — pemilik karya otomatis tercantum.', 'SELF');
	ok(res, c);
});

/** Ambil ulang kontributor dari repo GitHub karya ini. */
router.post('/me/projects/:id/contributors/sync', requireEnabled, authenticateStudent, repoLimiter, async (req, res) => {
	if (!isId(req.params.id)) return fail(res, 404, 'Karya tidak ditemukan', 'NOT_FOUND');
	const me = await getStudent(req);
	const p: any = await KaryaProject.findOne({ _id: req.params.id, studentId: me._id }).select('_id').lean();
	if (!p) return fail(res, 404, 'Karya tidak ditemukan', 'NOT_FOUND');
	const added = await syncProjectContributors(p._id);
	const fresh = await KaryaProject.findById(p._id).lean();
	ok(res, ownProject(fresh), added ? `${added} kontributor baru dari repo` : 'Tidak ada kontributor baru di repo');
});

/** Karya orang lain tempat aku tercatat sebagai kontributor. */
router.get('/me/contributions', requireEnabled, authenticateStudent, async (req, res) => {
	const me = await getStudent(req);
	const rows: any[] = await KaryaProject.find({ 'contributors.studentId': me._id }).select('slug title status visibility studentId contributors updatedAt').sort({ updatedAt: -1 }).lean();
	const owners: any[] = await KaryaStudent.find({ _id: { $in: rows.map((r) => r.studentId) } }).select('name username').lean();
	const byId = new Map(owners.map((o) => [String(o._id), o]));
	ok(
		res,
		rows.map((p) => {
			const mine = (p.contributors || []).find((c: any) => String(c.studentId) === String(me._id));
			return {
				id: String(p._id),
				slug: p.slug,
				title: p.title,
				live: p.status === 'approved' && p.visibility === 'public',
				owner: byId.get(String(p.studentId))?.name || 'Mahasiswa',
				role: mine?.role || '',
				source: mine?.source || 'manual',
				hidden: !!mine?.hiddenByContributor,
			};
		}),
	);
});

router.post('/me/contributions/:id/visibility', requireEnabled, authenticateStudent, writeLimiter, async (req, res) => {
	if (!isId(req.params.id)) return fail(res, 404, 'Karya tidak ditemukan', 'NOT_FOUND');
	const me = await getStudent(req);
	const hidden = req.body?.hidden === true;
	const r = await KaryaProject.updateOne(
		{ _id: req.params.id, 'contributors.studentId': me._id },
		{ $set: { 'contributors.$.hiddenByContributor': hidden } },
	);
	if (!r.matchedCount) return fail(res, 404, 'Kamu tidak tercatat sebagai kontributor karya ini', 'NOT_FOUND');
	ok(res, { hidden }, hidden ? 'Karya disembunyikan dari profilmu' : 'Karya ditampilkan di profilmu');
});

/** Tandai peringatan (akun atau karya) sudah dibaca. */
router.post('/me/warnings/:id/ack', requireEnabled, authenticateStudent, writeLimiter, async (req, res) => {
	const wid = String(req.params.id || '').slice(0, 40);
	const me = await getStudent(req);
	const now = new Date();
	const a = await KaryaStudent.updateOne({ _id: me._id, 'warnings.id': wid }, { $set: { 'warnings.$.acknowledgedAt': now } });
	const b = a.matchedCount ? null : await KaryaProject.updateOne({ studentId: me._id, 'warnings.id': wid }, { $set: { 'warnings.$.acknowledgedAt': now } });
	if (!a.matchedCount && !b?.matchedCount) return fail(res, 404, 'Peringatan tidak ditemukan', 'NOT_FOUND');
	ok(res, null, 'Peringatan ditandai sudah dibaca');
});

/** Multer + tangkap error ukuran file dengan pesan yang jelas. */
function karyaUpload(req: Request, res: Response, next: NextFunction) {
	karyaMediaMiddleware.single('file')(req, res, (err: any) => {
		if (!err) return next();
		if (err?.code === 'LIMIT_FILE_SIZE') return fail(res, 413, 'File terlalu besar. Video maks 30 MB, gambar maks 5 MB.', 'FILE_TOO_LARGE');
		return fail(res, 400, 'Upload gagal', 'UPLOAD_FAILED');
	});
}

async function remainingQuota(studentId: any): Promise<number> {
	const s: any = await KaryaStudent.findById(studentId).select('storageUsedBytes').lean();
	return KARYA_LIMITS.quotaBytesPerStudent - (s?.storageUsedBytes || 0);
}

router.post('/me/avatar', requireEnabled, authenticateStudent, writeLimiter, karyaUpload, async (req, res) => {
	const me = await getStudent(req);
	const file = (req as any).file as Express.Multer.File | undefined;
	if (!file) return fail(res, 400, 'Pilih file gambar', 'VALIDATION_ERROR');
	if (file.size > KARYA_LIMITS.maxImageBytes) return fail(res, 413, 'Foto profil maks 5 MB', 'FILE_TOO_LARGE');
	try {
		const up = await uploadKaryaMedia(file, String(me._id), { avatar: true });
		const old = me.avatarUrl;
		const delta = up.size - (me.avatarSize || 0);
		await KaryaStudent.updateOne({ _id: me._id }, { $set: { avatarUrl: up.url, avatarSize: up.size }, $inc: { storageUsedBytes: delta } });
		if (old) await deleteKaryaMediaFile(old, String(me._id));
		const s = await KaryaStudent.findById(me._id).lean();
		ok(res, { student: ownStudent(s) }, 'Foto profil diperbarui');
	} catch (e) {
		fail(res, 400, (e as Error).message || 'Upload gagal', 'UPLOAD_FAILED');
	}
});

// ═════════════════════════════ KARYA MILIK SENDIRI ═════════════════════════════

function ownProject(p: any) {
	const cover = coverOf(p);
	return {
		coverUrl: cover.url,
		coverThumb: p.status === 'approved' && p.visibility === 'public' ? karyaThumb(p.slug, cover.url) : undefined,
		coverGenerated: cover.generated,
		id: String(p._id),
		slug: p.slug,
		title: p.title,
		summary: p.summary || '',
		description: p.description || '',
		descriptionFormat: p.descriptionFormat === 'html' ? 'html' : 'text',
		role: p.role || '',
		category: p.category || 'lainnya',
		categories: karyaCategoriesOf(p),
		tags: p.tags || [],
		year: p.year || null,
		repos: p.repos || [],
		links: p.links || [],
		media: p.media || [],
		coverMediaId: p.coverMediaId || '',
		related: p.related || [],
		visibility: p.visibility,
		status: p.status,
		reviewNote: p.reviewNote || '',
		warnings: (p.warnings || []).slice(-20).map(warningOut),
		contributors: (p.contributors || []).map((c: any) => ({ key: c.key, name: c.name, avatarUrl: c.avatarUrl, role: c.role || '', source: c.source, githubLogin: c.githubLogin || '', hasAccount: !!c.studentId })),
		featured: !!p.featured,
		viewCount: p.viewCount || 0,
		publishedAt: p.publishedAt,
		submittedAt: p.submittedAt,
		createdAt: p.createdAt,
		updatedAt: p.updatedAt,
	};
}

async function uniqueProjectSlug(title: string, excludeId?: unknown): Promise<string> {
	const base = karyaSlugify(title) || `karya-${crypto.randomBytes(3).toString('hex')}`;
	let slug = base;
	for (let i = 0; i < 20; i++) {
		const q: any = { slug };
		if (excludeId) q._id = { $ne: excludeId };
		if (!(await KaryaProject.exists(q))) return slug;
		slug = `${base}-${crypto.randomBytes(2).toString('hex')}`;
	}
	return `${base}-${Date.now().toString(36)}`;
}

const linkInput = z.object({ url: z.string().max(500), label: z.string().max(80).optional() });
const relatedInput = z.object({ projectSlug: z.string().max(100).optional(), url: z.string().max(500).optional(), label: z.string().max(100).optional() });
const projectSchema = z.object({
	title: z.string().min(3).max(120),
	summary: z.string().max(240).optional(),
	description: z.string().max(60000).optional(),
	descriptionFormat: z.enum(['text', 'html']).optional(),
	role: z.string().max(300).optional(),
	category: z.string().max(30).optional(),
	categories: z.array(z.string().max(30)).max(5).optional(),
	contributors: z.array(z.object({ key: z.string().max(60), role: z.string().max(60).optional(), source: z.enum(['manual', 'repo']).optional() })).max(20).optional(),
	tags: z.union([z.array(z.string().max(40)), z.string().max(400)]).optional(),
	year: z.number().int().min(2000).max(2100).nullable().optional(),
	repoUrls: z.array(z.string().max(300)).max(5).optional(),
	/** Gambar dari README repo (URL https host repo yang diizinkan) → media eksternal, tanpa kuota */
	externalMedia: z.array(z.string().max(500)).max(8).optional(),
	/** Gambar dari pratinjau link (Open Graph), ditandatangani server saat pratinjau */
	externalMediaSigned: z.array(z.object({ url: z.string().max(800), sig: z.string().max(64) })).max(4).optional(),
	links: z.array(linkInput).max(KARYA_LIMITS.maxLinksPerProject).optional(),
	related: z.array(relatedInput).max(KARYA_LIMITS.maxRelatedPerProject).optional(),
	coverMediaId: z.string().max(40).optional(),
	mediaCaptions: z.record(z.string(), z.string().max(160)).optional(),
	visibility: z.enum(['public', 'private']).optional(),
	/** draft = simpan saja; submit = terbitkan (publik → review/otomatis) */
	action: z.enum(['draft', 'submit']).optional(),
});

/** Validasi + normalisasi isi karya. Mengembalikan error string bila gagal. */
async function buildProjectFields(d: z.infer<typeof projectSchema>, studentId: any, existing: any | null): Promise<{ fields: Record<string, unknown> } | { error: string; code: string }> {
	const f: Record<string, unknown> = {
		title: cleanText(d.title, 120),
		summary: cleanText(d.summary, 240),
		description: d.descriptionFormat === 'html' ? preAnalyzed(sanitizeCmsHtml(String(d.description || ''), 60000)) : cleanText(d.description, 8000),
		descriptionFormat: d.descriptionFormat === 'html' ? 'html' : 'text',
		role: cleanText(d.role, 300),
		...(() => {
			const categories = cleanKaryaCategories(d.categories, KARYA_CATEGORIES.some((c) => c.id === d.category) ? d.category : undefined);
			return { categories, category: categories[0] };
		})(),
		tags: cleanKaryaTags((Array.isArray(d.tags) ? d.tags : String(d.tags || '').split(',')).map((t) => canonicalKaryaTag(String(t)))),
		year: d.year ?? null,
	};
	if (d.contributors) {
		const entries = await buildContributorEntries(d.contributors, studentId, existing?.contributors || []);
		if (entries) f.contributors = entries;
	}
	// Repo: wajib publik; info diambil server
	if (d.repoUrls) {
		const repos = [];
		for (const raw of d.repoUrls.map((u) => u.trim()).filter(Boolean)) {
			try {
				repos.push(await fetchPublicRepo(raw));
			} catch (e) {
				if (e instanceof RepoFetchError) {
					// Gagal sementara: pakai data lama bila repo yang sama sudah tersimpan
					const prev = (existing?.repos || []).find((r: any) => r.url?.toLowerCase() === raw.toLowerCase().replace(/\.git$/, '').replace(/\/$/, ''));
					if (prev && (e.code === 'REPO_RATE_LIMITED' || e.code === 'REPO_FETCH_FAILED')) {
						repos.push(prev);
						continue;
					}
					return { error: `${raw}: ${e.message}`, code: e.code };
				}
				throw e;
			}
		}
		f.repos = repos;
	}
	if (d.links) {
		const links = [];
		for (const l of d.links) {
			const url = cleanHttpsUrl(l.url);
			if (!url) return { error: `Link tidak valid (wajib https): ${String(l.url).slice(0, 80)}`, code: 'LINK_INVALID' };
			const kind = classifyKaryaLink(url);
			if (kind === 'youtube' && !youtubeIdFromUrl(url)) return { error: 'Link YouTube tidak dikenali. Pakai link video (youtu.be/… atau youtube.com/watch?v=…).', code: 'LINK_INVALID' };
			if (kind === 'gdrive') {
				const fid = gdriveFileIdFromUrl(url);
				const sameAsBefore = (existing?.links || []).some((x: any) => x.url === url);
				if (fid && !sameAsBefore && !(await isDrivePublic(fid))) {
					return { error: 'Link Google Drive belum bisa dibuka publik. Ubah akses ke "Siapa saja yang memiliki link".', code: 'DRIVE_NOT_PUBLIC' };
				}
			}
			links.push({ kind, url, label: cleanText(l.label, 80) });
		}
		f.links = links;
	}
	if (d.related) {
		const out = [];
		for (const r of d.related) {
			const slug = karyaSlugify(r.projectSlug || '', 100);
			const url = cleanHttpsUrl(r.url);
			if (slug) {
				const p: any = await KaryaProject.findOne({ slug }).select('title studentId status visibility').lean();
				// Hanya karya milik sendiri, atau karya orang lain yang sudah publik
				if (!p) continue;
				const mine = String(p.studentId) === String(studentId);
				if (!mine && !(p.status === 'approved' && p.visibility === 'public')) continue;
				out.push({ projectSlug: slug, url: '', label: cleanText(r.label || p.title, 100) });
			} else if (url) {
				out.push({ projectSlug: '', url, label: cleanText(r.label || url, 100) });
			}
		}
		f.related = out;
	}
	if (d.externalMediaSigned?.length) {
		const base = existing ? [...(existing.media || [])] : [];
		for (const x of d.externalMediaSigned) {
			const url = cleanHttpsUrl(x.url, null);
			if (!url || !verifyMediaUrl(url, x.sig) || base.some((m: any) => m.url === url)) continue;
			if (base.filter((m: any) => m.type === 'image').length >= KARYA_LIMITS.maxImagesPerProject) break;
			base.push({ id: crypto.randomBytes(6).toString('hex'), type: 'image', url, size: 0, caption: '', external: true });
		}
		f.media = base;
		existing = { ...(existing || {}), media: base };
		if (!existing?.coverMediaId && !d.coverMediaId) {
			const firstImg = base.find((m: any) => m.type === 'image');
			if (firstImg) f.coverMediaId = firstImg.id;
		}
	}
	if (d.externalMedia?.length) {
		const base = existing ? [...(existing.media || [])] : [];
		for (const raw of d.externalMedia) {
			const url = cleanHttpsUrl(raw);
			if (!url) continue;
			let host = '';
			try {
				host = new URL(url).hostname.toLowerCase();
			} catch {
				continue;
			}
			if (!README_IMAGE_HOSTS.includes(host) || base.some((m: any) => m.url === url)) continue;
			if (base.filter((m: any) => m.type === 'image').length >= KARYA_LIMITS.maxImagesPerProject) break;
			base.push({ id: crypto.randomBytes(6).toString('hex'), type: 'image', url, size: 0, caption: '', external: true });
		}
		f.media = base;
		if (!existing?.coverMediaId && !d.coverMediaId) {
			const firstImg = base.find((m: any) => m.type === 'image');
			if (firstImg) f.coverMediaId = firstImg.id;
		}
	}
	if (existing && d.mediaCaptions) {
		f.media = (existing.media || []).map((m: any) => ({ ...m, caption: d.mediaCaptions?.[m.id] !== undefined ? cleanText(d.mediaCaptions[m.id], 160) : m.caption }));
	}
	if (d.coverMediaId !== undefined) f.coverMediaId = cleanText(d.coverMediaId, 40);
	return { fields: f };
}

/** Karya publik minimal punya satu isi: ringkasan, deskripsi, media, repo, atau link. */
function publicContentMissing(fields: Record<string, any>, existing: any | null): boolean {
	const text = String(fields.summary || '').trim() || String(fields.description || '').replace(/<[^>]+>/g, '').trim();
	const repos = (fields.repos ?? existing?.repos ?? []).length;
	const links = (fields.links ?? existing?.links ?? []).length;
	const media = (existing?.media ?? []).length;
	return !text && !repos && !links && !media;
}

/** Status baru setelah mahasiswa menyimpan. Karya yang disembunyikan admin tetap tersembunyi. */
function nextStatus(prevStatus: string, visibility: 'public' | 'private', action: 'draft' | 'submit', reviewMode: 'manual' | 'auto'): string {
	if (prevStatus === 'hidden') return 'hidden';
	if (action === 'draft' || visibility === 'private') return 'draft';
	return reviewMode === 'auto' ? 'approved' : 'pending';
}

router.get('/me/projects', requireEnabled, authenticateStudent, async (req, res) => {
	const me = await getStudent(req);
	const rows: any[] = await KaryaProject.find({ studentId: me._id }).sort({ updatedAt: -1 }).lean();
	ok(res, rows.map(ownProject));
});

router.get('/me/projects/:id', requireEnabled, authenticateStudent, async (req, res) => {
	if (!isId(req.params.id)) return fail(res, 404, 'Karya tidak ditemukan', 'NOT_FOUND');
	const me = await getStudent(req);
	const p = await KaryaProject.findOne({ _id: req.params.id, studentId: me._id }).lean();
	if (!p) return fail(res, 404, 'Karya tidak ditemukan', 'NOT_FOUND');
	ok(res, ownProject(p));
});

router.post('/me/projects', requireEnabled, authenticateStudent, writeLimiter, async (req, res) => {
	const parsed = projectSchema.safeParse(req.body || {});
	if (!parsed.success) return fail(res, 400, 'Judul karya wajib (3–120 karakter) dan isian harus valid', 'VALIDATION_ERROR', parsed.error.issues.slice(0, 5));
	const me = await getStudent(req);
	if (parsed.data.visibility === 'public' && !me.emailVerified) {
		return fail(res, 403, 'Aktivasi email dulu untuk mempublikasikan karya. Karya bisa disimpan sebagai Privat.', 'EMAIL_NOT_VERIFIED');
	}
	if ((await KaryaProject.countDocuments({ studentId: me._id })) >= KARYA_LIMITS.maxProjectsPerStudent) {
		return fail(res, 400, `Maksimal ${KARYA_LIMITS.maxProjectsPerStudent} karya per mahasiswa.`, 'PROJECT_LIMIT');
	}
	try {
		const built = await buildProjectFields(parsed.data, me._id, null);
		if ('error' in built) return fail(res, 400, built.error, built.code);
		const settings = await getKaryaSettings();
		const visibility = parsed.data.visibility || 'private';
		const action = parsed.data.action || 'draft';
		const status = nextStatus('draft', visibility, action, settings.reviewMode);
		if (status !== 'draft' && publicContentMissing(built.fields, null)) {
			return fail(res, 400, 'Karya publik wajib punya minimal satu isi: ringkasan, deskripsi, media, repo, atau link.', 'CONTENT_REQUIRED');
		}
		const now = new Date();
		const p = await KaryaProject.create({
			...built.fields,
			studentId: me._id,
			slug: await uniqueProjectSlug(String(built.fields.title)),
			visibility,
			status,
			submittedAt: status === 'pending' || status === 'approved' ? now : null,
			publishedAt: status === 'approved' ? now : null,
			reviewLog: status === 'approved' ? [{ action: 'auto-approve', note: 'Review otomatis aktif', at: now }] : [],
		});
		if ((p.repos || []).some((x: any) => x.host === 'github')) void syncProjectContributors(p._id).catch(() => null);
		if (status === 'approved') void notifyKaryaPublished(p.toObject());
		ok(res, ownProject(p.toObject()), status === 'pending' ? 'Karya dikirim untuk direview pengurus' : 'Karya disimpan');
	} catch (e) {
		console.error('[karya] create', e);
		fail(res, 500, 'Gagal menyimpan karya', 'INTERNAL');
	}
});

router.patch('/me/projects/:id', requireEnabled, authenticateStudent, writeLimiter, async (req, res) => {
	if (!isId(req.params.id)) return fail(res, 404, 'Karya tidak ditemukan', 'NOT_FOUND');
	const parsed = projectSchema.safeParse(req.body || {});
	if (!parsed.success) return fail(res, 400, 'Isian karya tidak valid', 'VALIDATION_ERROR', parsed.error.issues.slice(0, 5));
	const me = await getStudent(req);
	const existing: any = await KaryaProject.findOne({ _id: req.params.id, studentId: me._id }).lean();
	if (!existing) return fail(res, 404, 'Karya tidak ditemukan', 'NOT_FOUND');
	if (parsed.data.visibility === 'public' && !me.emailVerified) {
		return fail(res, 403, 'Aktivasi email dulu untuk mempublikasikan karya. Karya bisa disimpan sebagai Privat.', 'EMAIL_NOT_VERIFIED');
	}
	try {
		const built = await buildProjectFields(parsed.data, me._id, existing);
		if ('error' in built) return fail(res, 400, built.error, built.code);
		const settings = await getKaryaSettings();
		const visibility = parsed.data.visibility || existing.visibility;
		const action = parsed.data.action || 'draft';
		const status = nextStatus(existing.status, visibility, action, settings.reviewMode);
		if ((status === 'pending' || status === 'approved') && publicContentMissing(built.fields, existing)) {
			return fail(res, 400, 'Karya publik wajib punya minimal satu isi: ringkasan, deskripsi, media, repo, atau link.', 'CONTENT_REQUIRED');
		}
		const now = new Date();
		const set: Record<string, unknown> = { ...built.fields, visibility, status };
		if (built.fields.title !== existing.title) set.slug = await uniqueProjectSlug(String(built.fields.title), existing._id);
		// Slug lama tetap dipakai bila sudah pernah tayang (link Google tidak putus)
		if (existing.publishedAt) delete set.slug;
		if (status === 'pending') set.submittedAt = now;
		if (status === 'approved' && existing.status !== 'approved') set.publishedAt = existing.publishedAt || now;
		if (status === 'pending' || status === 'approved') set.reviewNote = existing.status === 'revision' ? '' : existing.reviewNote;
		const p = await KaryaProject.findByIdAndUpdate(existing._id, { $set: set }, { new: true }).lean();
		if (p && (p as any).repos?.some((x: any) => x.host === 'github') && !(p as any).contributorsSyncedAt) void syncProjectContributors(existing._id).catch(() => null);
		if (status === 'approved' && !existing.publishedAt && p) void notifyKaryaPublished(p);
		const msg = status === 'pending' ? 'Karya dikirim untuk direview pengurus' : status === 'hidden' ? 'Disimpan. Karya ini sedang disembunyikan administrator.' : 'Karya disimpan';
		ok(res, ownProject(p), msg);
	} catch (e) {
		console.error('[karya] update', e);
		fail(res, 500, 'Gagal menyimpan karya', 'INTERNAL');
	}
});

router.delete('/me/projects/:id', requireEnabled, authenticateStudent, writeLimiter, async (req, res) => {
	if (!isId(req.params.id)) return fail(res, 404, 'Karya tidak ditemukan', 'NOT_FOUND');
	const me = await getStudent(req);
	const p: any = await KaryaProject.findOne({ _id: req.params.id, studentId: me._id }).lean();
	if (!p) return fail(res, 404, 'Karya tidak ditemukan', 'NOT_FOUND');
	await deleteProjectWithFiles(p);
	ok(res, null, 'Karya dihapus');
});

async function deleteProjectWithFiles(p: any): Promise<void> {
	const sid = String(p.studentId);
	let freed = 0;
	for (const m of p.media || []) {
		await deleteKaryaMediaFile(m.url, sid);
		freed += m.size || 0;
	}
	await KaryaProject.deleteOne({ _id: p._id });
	if (freed) await KaryaStudent.updateOne({ _id: p.studentId }, { $inc: { storageUsedBytes: -freed } });
	await KaryaProject.updateMany({ 'related.projectSlug': p.slug }, { $pull: { related: { projectSlug: p.slug } } });
}

router.post('/me/projects/:id/media', requireEnabled, authenticateStudent, writeLimiter, karyaUpload, async (req, res) => {
	if (!isId(req.params.id)) return fail(res, 404, 'Karya tidak ditemukan', 'NOT_FOUND');
	const settings = await getKaryaSettings();
	if (!settings.uploadsEnabled) return fail(res, 403, 'Upload file sedang dinonaktifkan. Pakai link YouTube / Google Drive.', 'UPLOADS_DISABLED');
	const me = await getStudent(req);
	const file = (req as any).file as Express.Multer.File | undefined;
	if (!file) return fail(res, 400, 'Pilih file', 'VALIDATION_ERROR');
	const p: any = await KaryaProject.findOne({ _id: req.params.id, studentId: me._id }).lean();
	if (!p) return fail(res, 404, 'Karya tidak ditemukan', 'NOT_FOUND');
	const isVideo = /^video\//.test(file.mimetype);
	const media = p.media || [];
	if (isVideo) {
		if (media.filter((m: any) => m.type === 'video').length >= KARYA_LIMITS.maxVideosPerProject) return fail(res, 400, 'Maksimal 1 video per karya. Untuk video panjang pakai link YouTube.', 'MEDIA_LIMIT');
		if (file.size > KARYA_LIMITS.maxVideoBytes) return fail(res, 413, 'Video maks 30 MB. Untuk video lebih besar pakai link YouTube.', 'FILE_TOO_LARGE');
	} else {
		if (media.filter((m: any) => m.type === 'image').length >= KARYA_LIMITS.maxImagesPerProject) return fail(res, 400, `Maksimal ${KARYA_LIMITS.maxImagesPerProject} gambar per karya.`, 'MEDIA_LIMIT');
		if (file.size > KARYA_LIMITS.maxImageBytes) return fail(res, 413, 'Gambar maks 5 MB per file.', 'FILE_TOO_LARGE');
	}
	// Video disimpan apa adanya → cek ukuran asli; gambar dicek setelah dikompres ke WebP (di bawah)
	const left = await remainingQuota(me._id);
	if (left <= 0 || (isVideo && file.size > left)) {
		return fail(res, 413, 'Kuota penyimpanan 100 MB sudah habis. Hapus media lama atau pakai link YouTube/Drive.', 'QUOTA_EXCEEDED');
	}
	try {
		const up = await uploadKaryaMedia(file, String(me._id));
		if (up.size > (await remainingQuota(me._id))) {
			await deleteKaryaMediaFile(up.url, String(me._id));
			return fail(res, 413, 'Kuota penyimpanan 100 MB tidak cukup untuk file ini.', 'QUOTA_EXCEEDED');
		}
		const item = { id: crypto.randomBytes(6).toString('hex'), type: up.type, url: up.url, size: up.size, caption: '' };
		const set: Record<string, unknown> = {};
		if (!p.coverMediaId && up.type === 'image') set.coverMediaId = item.id;
		await KaryaProject.updateOne({ _id: p._id }, { $push: { media: item }, ...(Object.keys(set).length ? { $set: set } : {}) });
		await KaryaStudent.updateOne({ _id: me._id }, { $inc: { storageUsedBytes: up.size } });
		const fresh = await KaryaProject.findById(p._id).lean();
		ok(res, ownProject(fresh), 'Media diunggah');
	} catch (e) {
		fail(res, 400, (e as Error).message || 'Upload gagal', 'UPLOAD_FAILED');
	}
});

router.delete('/me/projects/:id/media/:mediaId', requireEnabled, authenticateStudent, writeLimiter, async (req, res) => {
	if (!isId(req.params.id)) return fail(res, 404, 'Karya tidak ditemukan', 'NOT_FOUND');
	const me = await getStudent(req);
	const p: any = await KaryaProject.findOne({ _id: req.params.id, studentId: me._id }).lean();
	if (!p) return fail(res, 404, 'Karya tidak ditemukan', 'NOT_FOUND');
	const m = (p.media || []).find((x: any) => x.id === req.params.mediaId);
	if (!m) return fail(res, 404, 'Media tidak ditemukan', 'NOT_FOUND');
	if (!m.external) await deleteKaryaMediaFile(m.url, String(me._id));
	const set: Record<string, unknown> = {};
	if (p.coverMediaId === m.id) set.coverMediaId = (p.media.find((x: any) => x.id !== m.id && x.type === 'image') || {}).id || '';
	await KaryaProject.updateOne({ _id: p._id }, { $pull: { media: { id: m.id } }, ...(Object.keys(set).length ? { $set: set } : {}) });
	if (!m.external && m.size) await KaryaStudent.updateOne({ _id: me._id }, { $inc: { storageUsedBytes: -(m.size || 0) } });
	const fresh = await KaryaProject.findById(p._id).lean();
	ok(res, ownProject(fresh), 'Media dihapus');
});

/** Pratinjau link non-repo (Figma, Behance, itch.io, YouTube, situs apa pun) untuk mengisi karya. */
router.post('/me/link-preview', requireEnabled, authenticateStudent, repoLimiter, async (req, res) => {
	try {
		const data = await fetchLinkPreview(String(req.body?.url || '').slice(0, 800));
		ok(res, data);
	} catch (e) {
		if (e instanceof LinkPreviewError) return fail(res, 400, e.message, e.code);
		fail(res, 502, 'Gagal mengambil info link', 'UPSTREAM_ERROR');
	}
});

router.post('/me/repo-preview', requireEnabled, authenticateStudent, repoLimiter, async (req, res) => {
	const url = String(req.body?.url || '').slice(0, 300);
	try {
		const info = await fetchPublicRepo(url);
		// README pintar: ringkasan, deskripsi rich text, gambar & video di README
		const readme = await fetchReadmeInsights(info.url).catch(() => null);
		const detected = inferKaryaStack({
			languages: info.languages?.length ? info.languages : info.language ? [info.language] : [],
			languageShares: info.languageShares,
			files: info.files || [],
			topics: info.topics,
			text: `${info.description} ${readme?.summary || ''} ${String(readme?.descriptionHtml || '').replace(/<[^>]+>/g, ' ')}`,
			homepage: info.homepage,
		});
		const meP: any = await getStudent(req);
		const contributors = await contributorCandidatesFromRepo(info, meP._id, githubLoginFromUrl(meP.social?.github || '')).catch(() => []);
		ok(res, { ...info, files: undefined, detected, contributors, readme: readme ? { ...readme, descriptionHtml: sanitizeCmsHtml(readme.descriptionHtml, 60000) } : null });
	} catch (e) {
		if (e instanceof RepoFetchError) return fail(res, e.code === 'REPO_RATE_LIMITED' ? 429 : 400, e.message, e.code);
		fail(res, 500, 'Gagal mengambil info repo', 'INTERNAL');
	}
});

router.get('/me/stats', requireEnabled, authenticateStudent, async (req, res) => {
	const me = await getStudent(req);
	const [byStatus, views, links] = await Promise.all([
		KaryaProject.aggregate([{ $match: { studentId: me._id } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
		KaryaProject.aggregate([{ $match: { studentId: me._id } }, { $group: { _id: null, v: { $sum: '$viewCount' } } }]),
		KaryaShortlink.aggregate([{ $match: { studentId: me._id } }, { $group: { _id: null, c: { $sum: '$clicks' } } }]),
	]);
	const counts: Record<string, number> = {};
	for (const r of byStatus) counts[r._id] = r.n;
	ok(res, {
		counts,
		totalViews: views[0]?.v || 0,
		shortlinkClicks: links[0]?.c || 0,
		storageUsedBytes: me.storageUsedBytes || 0,
		quotaBytes: KARYA_LIMITS.quotaBytesPerStudent,
	});
});

// ── Shortlink pribadi ──
const shortlinkSchema = z.object({ slug: z.string().min(3).max(40), targetUrl: z.string().min(8).max(500) });

function ownShortlink(l: any) {
	return { id: String(l._id), slug: l.slug, targetUrl: l.targetUrl, status: l.status, clicks: l.clicks || 0, reviewNote: l.reviewNote || '', createdAt: l.createdAt };
}

function siteHosts(): string[] {
	return ['himatif-encoder.com', 'www.himatif-encoder.com'];
}

router.get('/me/shortlinks', requireEnabled, authenticateStudent, async (req, res) => {
	const me = await getStudent(req);
	const rows = await KaryaShortlink.find({ studentId: me._id }).sort({ createdAt: -1 }).lean();
	ok(res, rows.map(ownShortlink));
});

router.post('/me/shortlinks', requireEnabled, authenticateStudent, writeLimiter, async (req, res) => {
	const parsed = shortlinkSchema.safeParse(req.body || {});
	if (!parsed.success) return fail(res, 400, 'Slug dan URL tujuan wajib diisi', 'VALIDATION_ERROR');
	const me = await getStudent(req);
	const slug = parsed.data.slug.trim().toLowerCase();
	if (!me.emailVerified) return fail(res, 403, 'Aktivasi email dulu untuk membuat shortlink.', 'EMAIL_NOT_VERIFIED');
	if (!validShortlinkSlug(slug)) return fail(res, 400, 'Slug 3–40 karakter: huruf kecil, angka, tanda minus; bukan kata cadangan.', 'SLUG_INVALID');
	const targetUrl = cleanHttpsUrl(parsed.data.targetUrl);
	if (!targetUrl) return fail(res, 400, 'URL tujuan wajib https://', 'URL_INVALID');
	const host = new URL(targetUrl).hostname.toLowerCase();
	if (siteHosts().includes(host) && new URL(targetUrl).pathname.startsWith('/go/')) return fail(res, 400, 'Shortlink tidak boleh mengarah ke shortlink lain', 'URL_INVALID');
	if ((await KaryaShortlink.countDocuments({ studentId: me._id })) >= KARYA_LIMITS.maxShortlinksPerStudent) return fail(res, 400, `Maksimal ${KARYA_LIMITS.maxShortlinksPerStudent} shortlink.`, 'SHORTLINK_LIMIT');
	if (await KaryaShortlink.exists({ slug })) return fail(res, 409, 'Slug sudah dipakai', 'SLUG_TAKEN');
	const settings = await getKaryaSettings();
	const l = await KaryaShortlink.create({ studentId: me._id, slug, targetUrl, status: settings.shortlinkReview ? 'pending' : 'active' });
	ok(res, ownShortlink(l.toObject()), settings.shortlinkReview ? 'Shortlink dibuat, menunggu persetujuan pengurus' : 'Shortlink aktif');
});

router.delete('/me/shortlinks/:id', requireEnabled, authenticateStudent, async (req, res) => {
	if (!isId(req.params.id)) return fail(res, 404, 'Shortlink tidak ditemukan', 'NOT_FOUND');
	const me = await getStudent(req);
	await KaryaShortlink.deleteOne({ _id: req.params.id, studentId: me._id });
	ok(res, null, 'Shortlink dihapus');
});

// ═════════════════════════════ PUBLIK ═════════════════════════════

/** ID mahasiswa yang boleh tampil publik: aktif, tidak disuspend. */
async function visibleStudentFilter(): Promise<any> {
	const hidden: any[] = await KaryaStudent.find({
		$or: [{ status: { $ne: 'active' } }, { suspendedUntil: { $gt: new Date() } }],
	})
		.select('_id')
		.lean();
	return hidden.length ? { studentId: { $nin: hidden.map((h) => h._id) } } : {};
}

const PUBLIC_PROJECT_BASE = { status: 'approved', visibility: 'public' } as const;

/**
 * Sampul karya, prioritas: gambar unggahan yang dipilih/ pertama → gambar pratinjau repo → thumbnail YouTube
 * → sampul template otomatis (/api/karya/cover/:slug, tema terang/gelap).
 */
function coverOf(p: any): { url: string; label: string; generated: boolean } {
	const media = p.media || [];
	const cover = media.find((m: any) => m.id === p.coverMediaId && m.type === 'image') || media.find((m: any) => m.type === 'image');
	const yt = (p.links || []).find((l: any) => l.kind === 'youtube');
	const ytId = yt ? youtubeIdFromUrl(yt.url) : null;
	const repoOg = (p.repos || []).find((r: any) => r.ogImage && /^https:\/\//.test(r.ogImage))?.ogImage || '';
	const pick = cover?.url || repoOg || (ytId ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : '');
	const url = pick || `/api/karya/cover/${encodeURIComponent(p.slug)}`;
	let label = '';
	const hostLabel: Record<string, string> = { github: 'GitHub', gitlab: 'GitLab', bitbucket: 'Bitbucket', codeberg: 'Codeberg' };
	if (yt) label = 'Video YouTube';
	else if (media.some((m: any) => m.type === 'video')) label = 'Video';
	else if ((p.repos || []).length) label = 'Repo ' + (hostLabel[p.repos[0].host] || 'kode');
	else if ((p.links || []).some((l: any) => l.kind === 'gdrive')) label = 'Google Drive';
	else if ((p.links || []).some((l: any) => l.kind === 'demo')) label = 'Demo live';
	else if (media.length) label = `${media.length} foto`;
	return { url, label, generated: !pick };
}

/** Semua gambar satu karya yang boleh dilihat publik; kosong bila karyanya tidak tampil. */
export async function publicKaryaImages(slug: string): Promise<string[]> {
	if (!(await getKaryaSettings()).enabled) return [];
	const p: any = await KaryaProject.findOne({ slug, ...PUBLIC_PROJECT_BASE, ...(await visibleStudentFilter()) }).select('slug media coverMediaId repos links').lean();
	if (!p) return [];
	return [coverOf(p).url, ...(p.media || []).filter((m: any) => m.type === 'image').map((m: any) => m.url)];
}

function publicAuthor(s: any) {
	return { username: profileVisible(s) ? s?.username || '' : '', name: s?.name || 'Mahasiswa TI', angkatan: angkatanFromNim(s?.nim), avatarUrl: s?.avatarUrl || '' };
}

async function toCards(rows: any[]): Promise<KaryaProjectCard[]> {
	const ids = Array.from(new Set(rows.map((r) => String(r.studentId))));
	const students: any[] = await KaryaStudent.find({ _id: { $in: ids } }).select('username name nim avatarUrl status profilePublic emailVerified suspendedUntil').lean();
	const byId = new Map(students.map((s) => [String(s._id), s]));
	return rows.map((p) => {
		const c = coverOf(p);
		return {
			slug: p.slug,
			title: p.title,
			summary: p.summary || '',
			category: p.category || 'lainnya',
			categories: karyaCategoriesOf(p),
			tags: p.tags || [],
			coverUrl: c.url,
			coverThumb: karyaThumb(p.slug, c.url),
			coverGenerated: c.generated,
			mediaLabel: c.label,
			featured: !!p.featured,
			author: publicAuthor(byId.get(String(p.studentId))),
			publishedAt: p.publishedAt ? new Date(p.publishedAt).toISOString() : null,
			viewCount: p.viewCount || 0,
			activeAt: (() => {
				const ts = [p.updatedAt, ...(p.repos || []).map((x: any) => x.updatedAt)].filter(Boolean).map((d: any) => new Date(d).getTime()).filter((n: number) => Number.isFinite(n));
				return ts.length ? new Date(Math.max(...ts)).toISOString() : null;
			})(),
			contributorAvatars: (p.contributors || []).slice(0, 5).map((c: any) => ({ name: c.name, avatarUrl: c.avatarUrl || '' })),
		};
	});
}

function escapeRegex(s: string): string {
	return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

router.get('/public/projects', requireEnabled, publicLimiter, async (req, res) => {
	const q = cleanText(req.query.q, 80);
	const tag = cleanKaryaTags([String(req.query.tag || '')], 1)[0] || '';
	const category = String(req.query.category || '');
	const angkatan = Number(req.query.angkatan) || 0;
	const sort = req.query.sort === 'popular' ? 'popular' : 'latest';
	const page = Math.max(1, Math.min(200, Number(req.query.page) || 1));
	const limit = Math.max(1, Math.min(48, Number(req.query.limit) || 12));
	const filter: any = { ...PUBLIC_PROJECT_BASE, ...(await visibleStudentFilter()) };
	if (tag) filter.tags = tag;
	const catNorm = normalizeCustomCategory(category);
	if (catNorm) filter.$and = [{ $or: [{ category: catNorm }, { categories: catNorm }] }];
	if (q) {
		const rx = new RegExp(escapeRegex(q), 'i');
		const authorIds = (await KaryaStudent.find({ $or: [{ name: rx }, { username: rx }] }).select('_id').limit(200).lean()).map((s: any) => s._id);
		filter.$or = [{ title: rx }, { summary: rx }, { tags: rx }, { 'repos.language': rx }, ...(authorIds.length ? [{ studentId: { $in: authorIds } }] : [])];
	}
	if (angkatan >= 2000 && angkatan <= 2100) {
		const yy = String(angkatan).slice(2);
		const ids = (await KaryaStudent.find({ nim: new RegExp(`^${yy}`) }).select('_id').lean()).map((s: any) => s._id);
		filter.studentId = filter.studentId ? { ...filter.studentId, $in: ids } : { $in: ids };
	}
	const sortSpec: any = sort === 'popular' ? { featured: -1, viewCount: -1, publishedAt: -1 } : { featured: -1, publishedAt: -1 };
	const [rows, total] = await Promise.all([
		KaryaProject.find(filter).sort(sortSpec).skip((page - 1) * limit).limit(limit).lean(),
		KaryaProject.countDocuments(filter),
	]);
	res.set('Cache-Control', 'public, max-age=10, stale-while-revalidate=30');
	ok(res, await toCards(rows), 'OK', { page, limit, total });
});

/** Kategori yang dipakai karya tayang (bawaan + buatan mahasiswa) beserta jumlahnya. */
router.get('/public/categories', requireEnabled, publicLimiter, async (_req, res) => {
	const rows: any[] = await KaryaProject.aggregate([
		{ $match: { ...PUBLIC_PROJECT_BASE } },
		{ $project: { cats: { $cond: [{ $gt: [{ $size: { $ifNull: ['$categories', []] } }, 0] }, '$categories', ['$category']] } } },
		{ $unwind: '$cats' },
		{ $group: { _id: '$cats', count: { $sum: 1 } } },
		{ $sort: { count: -1 } },
		{ $limit: 60 },
	]);
	ok(res, rows.filter((r) => r._id).map((r) => ({ id: String(r._id), count: r.count })));
});

router.get('/public/tags', requireEnabled, publicLimiter, async (_req, res) => {
	const filter: any = { ...PUBLIC_PROJECT_BASE, ...(await visibleStudentFilter()) };
	const rows = await KaryaProject.aggregate([{ $match: filter }, { $unwind: '$tags' }, { $group: { _id: '$tags', n: { $sum: 1 } } }, { $sort: { n: -1, _id: 1 } }, { $limit: 40 }]);
	res.set('Cache-Control', 'public, max-age=60');
	ok(res, rows.map((r) => ({ tag: r._id, count: r.n })));
});

const viewedRecently = new Map<string, number>();
router.get('/public/projects/:slug', requireEnabled, publicLimiter, async (req, res) => {
	const slug = karyaSlugify(req.params.slug, 100);
	const p: any = await KaryaProject.findOne({ slug, ...PUBLIC_PROJECT_BASE }).lean();
	if (!p) return fail(res, 404, 'Karya tidak ditemukan', 'NOT_FOUND');
	const s: any = await KaryaStudent.findById(p.studentId).lean();
	if (!s || s.status !== 'active' || (s.suspendedUntil && new Date(s.suspendedUntil) > new Date())) return fail(res, 404, 'Karya tidak ditemukan', 'NOT_FOUND');
	// Hitung tayangan maks sekali per IP per karya per 6 jam
	const vk = `${reqIp(req)}:${p._id}`;
	if (!viewedRecently.has(vk) || Date.now() - (viewedRecently.get(vk) || 0) > 6 * 3600_000) {
		viewedRecently.set(vk, Date.now());
		if (viewedRecently.size > 20000) viewedRecently.clear();
		void KaryaProject.updateOne({ _id: p._id }, { $inc: { viewCount: 1 } }).catch(() => {});
	}
	if ((p.repos || []).some((x: any) => x.host === 'github') && (!p.contributorsSyncedAt || Date.now() - new Date(p.contributorsSyncedAt).getTime() > 86_400_000)) void syncProjectContributors(p._id).catch(() => null);
	ok(res, await buildProjectDetail(p, s));
});


// ── Detail karya + karya terkait otomatis ──

const relatedCache = new Map<string, { at: number; slugs: string[] }>();
const RELATED_TTL = 10 * 60_000;

/**
 * Karya terkait otomatis. Skor per kandidat (karya publik lain dari akun yang terlihat):
 * 3×tag sama + 2×kategori sama + 2×bahasa repo sama + 1×pembuat sama + 1×angkatan sama
 * + kesegaran (0–1, 1 tahun terakhir) + 0.5×unggulan. Maks 2 karya dari pembuat yang sama. Cache 10 menit.
 */
async function autoRelatedSlugs(p: any, author: any, exclude: string[]): Promise<string[]> {
	const key = String(p._id);
	const hit = relatedCache.get(key);
	if (hit && Date.now() - hit.at < RELATED_TTL) return hit.slugs;
	const langs = Array.from(new Set((p.repos || []).map((r: any) => r.language).filter(Boolean)));
	const or: any[] = [{ category: p.category }, { studentId: p.studentId }];
	if ((p.tags || []).length) or.push({ tags: { $in: p.tags } });
	if (langs.length) or.push({ 'repos.language': { $in: langs } });
	const candidates: any[] = await KaryaProject.find({ ...PUBLIC_PROJECT_BASE, ...(await visibleStudentFilter()), _id: { $ne: p._id }, $or: or })
		.select('slug tags category repos.language studentId publishedAt featured')
		.limit(300)
		.lean();
	const authorIds = Array.from(new Set(candidates.map((c) => String(c.studentId))));
	const authors: any[] = await KaryaStudent.find({ _id: { $in: authorIds } }).select('nim').lean();
	const yy = new Map(authors.map((a) => [String(a._id), String(a.nim || '').slice(0, 2)]));
	const myYy = String(author?.nim || '').slice(0, 2);
	const tagSet = new Set<string>(p.tags || []);
	const now = Date.now();
	const scored = candidates
		.filter((c) => !exclude.includes(c.slug))
		.map((c) => {
			const sameTags = (c.tags || []).filter((t: string) => tagSet.has(t)).length;
			const sameLang = (c.repos || []).some((r: any) => r.language && langs.includes(r.language));
			const age = c.publishedAt ? (now - new Date(c.publishedAt).getTime()) / (365 * 86400_000) : 1;
			const score =
				3 * sameTags +
				(c.category === p.category ? 2 : 0) +
				(sameLang ? 2 : 0) +
				(String(c.studentId) === String(p.studentId) ? 1 : 0) +
				(myYy && yy.get(String(c.studentId)) === myYy ? 1 : 0) +
				Math.max(0, 1 - age) +
				(c.featured ? 0.5 : 0);
			return { slug: c.slug, author: String(c.studentId), score };
		})
		.sort((a, b) => b.score - a.score);
	const perAuthor = new Map<string, number>();
	const out: string[] = [];
	for (const c of scored) {
		const n = perAuthor.get(c.author) || 0;
		if (n >= 2) continue;
		perAuthor.set(c.author, n + 1);
		out.push(c.slug);
		if (out.length >= 6) break;
	}
	relatedCache.set(key, { at: Date.now(), slugs: out });
	if (relatedCache.size > 2000) relatedCache.clear();
	return out;
}

/** Bentuk data detail karya (dipakai halaman publik dan pratinjau pemilik). */
async function buildProjectDetail(p: any, s: any, opts: { preview?: boolean } = {}) {
	// Karya terkait manual: hanya yang publik
	const relSlugs = (p.related || []).map((r: any) => r.projectSlug).filter(Boolean);
	const relPublic = relSlugs.length ? await KaryaProject.find({ slug: { $in: relSlugs }, ...PUBLIC_PROJECT_BASE }).lean() : [];
	const relCards = await toCards(relPublic);
	const autoSlugs = await autoRelatedSlugs(p, s, [p.slug, ...relSlugs]);
	const autoRows = autoSlugs.length ? await KaryaProject.find({ slug: { $in: autoSlugs }, ...PUBLIC_PROJECT_BASE }).lean() : [];
	const autoCards = (await toCards(autoRows)).sort((a, b) => autoSlugs.indexOf(a.slug) - autoSlugs.indexOf(b.slug));
	const more = await KaryaProject.find({ studentId: p.studentId, _id: { $ne: p._id }, ...PUBLIC_PROJECT_BASE }).sort({ publishedAt: -1 }).limit(4).lean();
	const c = coverOf(p);
	return {
		slug: p.slug,
		title: p.title,
		summary: p.summary || '',
		description: p.description || '',
		descriptionFormat: p.descriptionFormat === 'html' ? 'html' : 'text',
		role: p.role || '',
		category: p.category,
		categories: karyaCategoriesOf(p),
		tags: p.tags || [],
		year: p.year || null,
		repos: p.repos || [],
		links: p.links || [],
		media: (p.media || []).map((m: any) => (m.type === 'image' ? { ...m, thumb: karyaThumb(p.slug, m.url) } : m)),
		coverUrl: c.url,
		coverThumb: karyaThumb(p.slug, c.url),
		coverGenerated: c.generated,
		related: (p.related || [])
			.map((r: any) => (r.projectSlug ? (relCards.find((x) => x.slug === r.projectSlug) ? { projectSlug: r.projectSlug, label: r.label } : null) : { url: r.url, label: r.label }))
			.filter(Boolean),
		relatedCards: relCards,
		relatedAuto: autoCards,
		moreFromAuthor: await toCards(more),
		viewCount: p.viewCount || 0,
		publishedAt: p.publishedAt,
		updatedAt: p.updatedAt,
		author: publicStudent(s),
		contributors: await publicContributors(p),
		...(opts.preview ? { preview: true, status: p.status, visibility: p.visibility } : {}),
	};
}

/** Pratinjau karya sendiri (status apa pun) — tampilan sama dengan publik, hanya pemilik. */
router.get('/me/projects/:id/preview', requireEnabled, authenticateStudent, async (req, res) => {
	if (!isId(req.params.id)) return fail(res, 404, 'Karya tidak ditemukan', 'NOT_FOUND');
	const me = await getStudent(req);
	const p: any = await KaryaProject.findOne({ _id: req.params.id, studentId: me._id }).lean();
	if (!p) return fail(res, 404, 'Karya tidak ditemukan', 'NOT_FOUND');
	res.set('X-Robots-Tag', 'noindex');
	ok(res, await buildProjectDetail(p, me, { preview: true }));
});

/** Pratinjau profil sendiri (walau privat/belum verifikasi). */
router.get('/me/profile/preview', requireEnabled, authenticateStudent, async (req, res) => {
	const me = await getStudent(req);
	const rows = await KaryaProject.find({ studentId: me._id, ...PUBLIC_PROJECT_BASE }).sort({ featured: -1, publishedAt: -1 }).lean();
	res.set('X-Robots-Tag', 'noindex');
	ok(res, { student: { ...publicStudent(me), profileReadme: await syncedReadme(me) }, projects: await toCards(rows), preview: true, visible: profileVisible(me) });
});

function publicStudent(s: any): KaryaStudentPublic {
	return {
		username: s.username,
		name: s.name || 'Mahasiswa TI',
		angkatan: angkatanFromNim(s.nim),
		headline: s.headline || '',
		bio: s.bio || '',
		avatarUrl: s.avatarUrl || '',
		skills: s.skills || [],
		social: s.social || {},
		verifiedTi: !!s.verifiedTi,
		profileVisible: profileVisible(s),
		profileReadme: s.profileReadme || '',
	};
}

/**
 * README profil yang disinkronkan dari GitHub (repo <user>/<user>): diambil ulang maks tiap 10 menit,
 * salinan di DB ikut diperbarui. Gagal/kosong → pakai salinan tersimpan.
 */
async function syncedReadme(s: any): Promise<string> {
	const stored = String(s.profileReadme || '');
	const login = String(s.profileReadmeSync || '');
	if (!/^[A-Za-z0-9-]{1,39}$/.test(login)) return stored;
	const r = await fetchReadmeInsights(`https://github.com/${login}/${login}`, { keepBadges: true, maxAgeMs: 10 * 60_000 }).catch(() => null);
	if (!r?.descriptionHtml) return stored;
	const html = sanitizeCmsHtml(r.descriptionHtml, 60000);
	if (html && html !== stored) {
		KaryaStudent.updateOne({ _id: s._id }, { $set: { profileReadme: html } }).catch(() => {});
		preAnalyzeEmbedsInHtml(html);
	}
	return html || stored;
}

/** Profil boleh dilihat publik: aktif, tidak disuspend, email terverifikasi, profil diset publik. Tidak perlu punya karya. */
function profileVisible(s: any): boolean {
	if (!s || s.status !== 'active' || s.profilePublic === false || !s.emailVerified) return false;
	return !(s.suspendedUntil && new Date(s.suspendedUntil) > new Date());
}

/** Profil cukup terisi untuk diindeks Google walau belum ada karya tayang. */
function profileFilled(s: any): boolean {
	return !!(String(s?.name || '').trim() && (String(s?.headline || '').trim() || String(s?.bio || '').trim().length >= 40));
}

/** Cari mahasiswa by username sekarang atau username lama (untuk redirect). */
async function findByUsername(raw: string): Promise<{ student: any; redirectTo?: string } | null> {
	const username = String(raw || '').toLowerCase().slice(0, 40);
	const s: any = await KaryaStudent.findOne({ username, status: 'active' }).lean();
	if (s) return { student: s };
	const old: any = await KaryaStudent.findOne({ previousUsernames: username, status: 'active' }).lean();
	return old ? { student: old, redirectTo: old.username } : null;
}

/** Direktori profil mahasiswa publik: cari nama/username/headline/skill, filter angkatan. */
router.get('/public/students', requireEnabled, publicLimiter, async (req, res) => {
	const q = cleanText(req.query.q, 80);
	const angkatan = Number(req.query.angkatan) || 0;
	const page = Math.max(1, Math.min(200, Number(req.query.page) || 1));
	const limit = Math.max(1, Math.min(48, Number(req.query.limit) || 12));
	const filter: any = {
		status: 'active',
		emailVerified: true,
		profilePublic: { $ne: false },
		$and: [{ $or: [{ suspendedUntil: null }, { suspendedUntil: { $lte: new Date() } }] }],
	};
	if (q) {
		const rx = new RegExp(escapeRegex(q), 'i');
		filter.$and.push({ $or: [{ name: rx }, { username: rx }, { headline: rx }, { skills: rx }] });
	}
	if (angkatan >= 2000 && angkatan <= 2100) filter.nim = new RegExp(`^${String(angkatan).slice(2)}`);
	const [rows, total] = await Promise.all([
		KaryaStudent.find(filter).select('username name nim headline avatarUrl skills updatedAt').sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
		KaryaStudent.countDocuments(filter),
	]);
	const ids = rows.map((s: any) => s._id);
	const counts: any[] = ids.length
		? await KaryaProject.aggregate([{ $match: { ...PUBLIC_PROJECT_BASE, studentId: { $in: ids } } }, { $group: { _id: '$studentId', n: { $sum: 1 }, tags: { $push: '$tags' } } }])
		: [];
	const byId = new Map(counts.map((c) => [String(c._id), c]));
	res.json({
		success: true,
		message: 'OK',
		data: rows.map((s: any) => {
			const c = byId.get(String(s._id));
			const tagCount = new Map<string, number>();
			for (const t of ([] as string[]).concat(...((c?.tags || []) as string[][]))) tagCount.set(t, (tagCount.get(t) || 0) + 1);
			const topTags = Array.from(tagCount.entries()).sort((a, b) => b[1] - a[1]).map(([t]) => t).slice(0, 4);
			return {
				username: s.username,
				name: s.name || 'Mahasiswa TI',
				angkatan: angkatanFromNim(s.nim),
				headline: s.headline || '',
				avatarUrl: s.avatarUrl || '',
				skills: (s.skills || []).slice(0, 6),
				projectCount: c?.n || 0,
				topTags,
			};
		}),
		meta: { page, limit, total },
	});
});

router.get('/public/students/:username', requireEnabled, publicLimiter, async (req, res) => {
	const found = await findByUsername(req.params.username);
	if (!found || !profileVisible(found.student)) return fail(res, 404, 'Profil tidak ditemukan', 'NOT_FOUND');
	const s = found.student;
	const rows = await KaryaProject.find({
		...PUBLIC_PROJECT_BASE,
		$or: [{ studentId: s._id }, { contributors: { $elemMatch: { studentId: s._id, hiddenByContributor: { $ne: true } } } }],
	})
		.sort({ featured: -1, publishedAt: -1 })
		.lean();
	const link: any = await KaryaShortlink.findOne({ studentId: s._id, status: 'active' }).sort({ createdAt: 1 }).lean();
	ok(res, {
		student: { ...publicStudent(s), profileReadme: await syncedReadme(s), shortlink: link ? `/go/${link.slug}` : undefined },
		projects: (await toCards(rows)).map((c, i) => ({ ...c, asContributor: String(rows[i].studentId) !== String(s._id) })),
		redirectTo: found.redirectTo,
		indexable: rows.length > 0 || profileFilled(s),
	});
});


/** Upload gambar untuk deskripsi rich text karya (ikut kuota 100 MB). */
router.post('/me/content-image', requireEnabled, authenticateStudent, writeLimiter, karyaUpload, async (req, res) => {
	const settings = await getKaryaSettings();
	if (!settings.uploadsEnabled) return fail(res, 403, 'Upload file sedang dinonaktifkan. Tempel link gambar/YouTube.', 'UPLOADS_DISABLED');
	const me = await getStudent(req);
	const file = (req as any).file as Express.Multer.File | undefined;
	if (!file) return fail(res, 400, 'Pilih file gambar', 'VALIDATION_ERROR');
	if (!/^image\//.test(file.mimetype)) return fail(res, 400, 'Hanya gambar', 'UPLOAD_FAILED');
	if (file.size > KARYA_LIMITS.maxImageBytes) return fail(res, 413, 'Gambar maks 5 MB', 'FILE_TOO_LARGE');
	if ((await remainingQuota(me._id)) <= 0) return fail(res, 413, 'Kuota penyimpanan 100 MB sudah habis.', 'QUOTA_EXCEEDED');
	try {
		const up = await uploadKaryaMedia(file, String(me._id));
		await KaryaStudent.updateOne({ _id: me._id }, { $inc: { storageUsedBytes: up.size } });
		ok(res, { url: up.url, size: up.size }, 'Gambar diunggah');
	} catch (e) {
		fail(res, 400, (e as Error).message || 'Upload gagal', 'UPLOAD_FAILED');
	}
});

/** Sampul template otomatis (PNG, tema terang/gelap) untuk karya tanpa gambar — juga dipakai og:image. */
router.get('/cover/:slug', publicLimiter, async (req, res) => {
	const slug = karyaSlugify(req.params.slug, 100);
	const theme = req.query.theme === 'light' ? 'light' : 'dark';
	const p: any = await KaryaProject.findOne({ slug }).select('slug title category studentId status visibility updatedAt').lean();
	if (!p) return res.status(404).end();
	// Karya belum publik: hanya pemiliknya (pratinjau) — judul karya privat tidak bocor
	if (!(p.status === 'approved' && p.visibility === 'public')) {
		const me = await getStudent(req);
		if (!me || String(me._id) !== String(p.studentId)) return res.status(404).end();
	}
	const s: any = await KaryaStudent.findById(p.studentId).select('name nim').lean();
	try {
		const png = await renderKaryaCover({ key: `${p.slug}:${new Date(p.updatedAt).getTime()}:${theme}`, title: p.title, category: p.category, author: s?.name || 'Mahasiswa TI', angkatan: angkatanFromNim(s?.nim), theme });
		res.set('Content-Type', 'image/png');
		res.set('Cache-Control', 'public, max-age=86400');
		res.send(png);
	} catch (e) {
		console.warn('[karya-cover]', (e as Error)?.message);
		res.status(500).end();
	}
});

/** Halaman tag: jumlah karya + tag terkait (sering muncul bersama). */
router.get('/public/tags/:tag', requireEnabled, publicLimiter, async (req, res) => {
	const tag = cleanKaryaTags([String(req.params.tag || '')], 1)[0] || '';
	if (!tag) return fail(res, 404, 'Tag tidak ditemukan', 'NOT_FOUND');
	const filter: any = { ...PUBLIC_PROJECT_BASE, ...(await visibleStudentFilter()), tags: tag };
	const total = await KaryaProject.countDocuments(filter);
	const related = await KaryaProject.aggregate([{ $match: filter }, { $unwind: '$tags' }, { $match: { tags: { $ne: tag } } }, { $group: { _id: '$tags', n: { $sum: 1 } } }, { $sort: { n: -1, _id: 1 } }, { $limit: 12 }]);
	res.set('Cache-Control', 'public, max-age=30');
	ok(res, { tag, total, related: related.map((r: any) => ({ tag: r._id, count: r.n })) });
});

// ═════════════════════════════ ADMIN ═════════════════════════════

const adminView = [authenticate, requirePermission('karya.view')];
const adminManage = [authenticate, requirePermission('karya.manage')];
const adminName = (req: Request) => String((req as any).user?.name || (req as any).user?.username || 'admin').slice(0, 80);
const adminId = (req: Request) => String((req as any).user?._id || '');

function logKarya(req: Request, action: 'create' | 'update' | 'delete' | 'publish' | 'unpublish', title: string, entityId: string, metadata: Record<string, unknown> = {}) {
	const u: any = (req as any).user;
	if (!u?._id) return;
	void logActivity({ type: 'content', action, title, description: `Karya Mahasiswa: ${title}`, userId: u._id, userName: adminName(req), userRole: String(u.role || ''), entityId, entityTitle: title, metadata: { module: 'karya', ...metadata } }).catch(() => {});
}

function adminStudent(s: any) {
	return {
		...ownStudent(s),
		status: s.status,
		suspendedUntil: s.suspendedUntil || null,
		moderationReason: s.moderationReason || '',
		lastLoginAt: s.lastLoginAt || null,
		warnings: (s.warnings || []).map(warningOut),
	};
}

const warnSchema = z.object({ message: z.string().min(5).max(1000), notifyEmail: z.boolean().optional() });

async function pushWarning(req: Request, kind: 'student' | 'project', doc: any, student: any, message: string, notifyEmail: boolean) {
	const w = { id: crypto.randomBytes(8).toString('hex'), message, byUserId: adminId(req), byName: adminName(req), at: new Date(), acknowledgedAt: null };
	const Model: any = kind === 'student' ? KaryaStudent : KaryaProject;
	await Model.updateOne({ _id: doc._id }, { $push: { warnings: { $each: [w], $slice: -50 } } });
	if (kind === 'project') {
		await KaryaProject.updateOne({ _id: doc._id }, { $push: { reviewLog: { $each: [{ action: 'warn', note: message, byUserId: w.byUserId, byName: w.byName, at: w.at }], $slice: -50 } } });
	}
	if (notifyEmail && student?.email && student.status !== 'deleted') {
		sendKaryaWarningEmail({ to: student.email, name: student.name || 'Mahasiswa', target: kind === 'student' ? 'akunmu' : `karya "${doc.title}"`, message, adminName: w.byName || 'Pengurus' }).catch(() => null);
	}
	logKarya(req, 'update', kind === 'student' ? `Peringatan akun ${student?.email}` : `Peringatan karya ${doc.title}`, String(doc._id), { action: 'warn', message });
	return w;
}

/** Detail mahasiswa untuk admin: akun + semua karyanya (draft, menunggu, tayang, revisi, disembunyikan). */
router.get('/admin/students/:id', ...adminView, async (req, res) => {
	if (!isId(req.params.id)) return fail(res, 404, 'Akun tidak ditemukan', 'NOT_FOUND');
	const s: any = await KaryaStudent.findById(req.params.id).lean();
	if (!s || s.status === 'deleted') return fail(res, 404, 'Akun tidak ditemukan', 'NOT_FOUND');
	const [projects, shortlinks] = await Promise.all([
		KaryaProject.find({ studentId: s._id }).sort({ updatedAt: -1 }).lean(),
		KaryaShortlink.find({ studentId: s._id }).sort({ createdAt: -1 }).lean(),
	]);
	ok(res, {
		student: { ...adminStudent(s), profileVisible: profileVisible(s) },
		projects: projects.map((p: any) => ({ ...ownProject(p), cover: coverOf(p) })),
		shortlinks: shortlinks.map((l: any) => ({ id: String(l._id), slug: l.slug, targetUrl: l.targetUrl, status: l.status, clicks: l.clicks || 0 })),
	});
});

/** Sinkron kontributor repo untuk karya lama (bertahap). */
router.post('/admin/contributors/sync', ...adminManage, async (req, res) => {
	const limit = Math.max(1, Math.min(100, Number(req.body?.limit) || 30));
	const all = req.body?.force === true;
	const r = await syncStaleContributors(limit, all ? 0 : 7 * 86_400_000);
	logKarya(req, 'update', 'Sinkron kontributor karya', 'contributors', r);
	ok(res, r, `${r.checked} karya diperiksa, ${r.added} kontributor ditambahkan`);
});

/** Klasifikasi ulang kategori/tag karya dari bahasa & isi repo (bertahap). */
router.post('/admin/projects/reclassify', ...adminManage, async (req, res) => {
	const limit = Math.max(1, Math.min(100, Number(req.body?.limit) || 30));
	const r = await classifyStaleProjects(limit, req.body?.force === true ? 0 : 30 * 86_400_000);
	logKarya(req, 'update', 'Klasifikasi ulang karya', 'projects', r);
	ok(res, r, `${r.checked} karya diperiksa, ${r.changed} diperbarui`);
});

router.post('/admin/students/:id/warn', ...adminManage, async (req, res) => {
	if (!isId(req.params.id)) return fail(res, 404, 'Akun tidak ditemukan', 'NOT_FOUND');
	const parsed = warnSchema.safeParse(req.body || {});
	if (!parsed.success) return fail(res, 400, 'Tulis pesan peringatan (min. 5 karakter)', 'VALIDATION_ERROR');
	const s: any = await KaryaStudent.findById(req.params.id).lean();
	if (!s || s.status === 'deleted') return fail(res, 404, 'Akun tidak ditemukan', 'NOT_FOUND');
	const w = await pushWarning(req, 'student', s, s, cleanText(parsed.data.message, 1000), parsed.data.notifyEmail !== false);
	ok(res, warningOut(w), 'Peringatan dikirim');
});

router.post('/admin/projects/:id/warn', ...adminManage, async (req, res) => {
	if (!isId(req.params.id)) return fail(res, 404, 'Karya tidak ditemukan', 'NOT_FOUND');
	const parsed = warnSchema.safeParse(req.body || {});
	if (!parsed.success) return fail(res, 400, 'Tulis pesan peringatan (min. 5 karakter)', 'VALIDATION_ERROR');
	const p: any = await KaryaProject.findById(req.params.id).lean();
	if (!p) return fail(res, 404, 'Karya tidak ditemukan', 'NOT_FOUND');
	const s: any = await KaryaStudent.findById(p.studentId).lean();
	const w = await pushWarning(req, 'project', p, s, cleanText(parsed.data.message, 1000), parsed.data.notifyEmail !== false);
	ok(res, warningOut(w), 'Peringatan dikirim');
});

router.get('/admin/overview', ...adminView, async (_req, res) => {
	const [byStatus, students, shortPending, settings] = await Promise.all([
		KaryaProject.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
		KaryaStudent.aggregate([{ $match: { status: { $ne: 'deleted' } } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
		KaryaShortlink.countDocuments({ status: 'pending' }),
		getKaryaSettings(),
	]);
	const suspended = await KaryaStudent.countDocuments({ suspendedUntil: { $gt: new Date() } });
	ok(res, {
		projects: Object.fromEntries(byStatus.map((r: any) => [r._id, r.n])),
		students: Object.fromEntries(students.map((r: any) => [r._id, r.n])),
		suspendedStudents: suspended,
		pendingShortlinks: shortPending,
		settings,
	});
});

router.get('/admin/projects', ...adminView, async (req, res) => {
	const status = String(req.query.status || '');
	const q = cleanText(req.query.q, 80);
	const page = Math.max(1, Number(req.query.page) || 1);
	const limit = Math.max(1, Math.min(50, Number(req.query.limit) || 20));
	const filter: any = {};
	if (['draft', 'pending', 'approved', 'revision', 'hidden'].includes(status)) filter.status = status;
	if (q) {
		const rx = new RegExp(escapeRegex(q), 'i');
		const ids = (await KaryaStudent.find({ $or: [{ name: rx }, { email: rx }, { nim: rx }, { username: rx }] }).select('_id').limit(200).lean()).map((s: any) => s._id);
		filter.$or = [{ title: rx }, { tags: rx }, ...(ids.length ? [{ studentId: { $in: ids } }] : [])];
	}
	// Draf privat bukan urusan admin kecuali dicari khusus
	if (!filter.status && !q) filter.status = { $ne: 'draft' };
	const [rows, total] = await Promise.all([
		KaryaProject.find(filter).sort({ submittedAt: -1, updatedAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
		KaryaProject.countDocuments(filter),
	]);
	const students: any[] = await KaryaStudent.find({ _id: { $in: rows.map((r: any) => r.studentId) } }).lean();
	const byId = new Map(students.map((s) => [String(s._id), s]));
	ok(
		res,
		rows.map((p: any) => ({ ...ownProject(p), reviewLog: (p.reviewLog || []).slice(-10), student: byId.get(String(p.studentId)) ? adminStudent(byId.get(String(p.studentId))) : null })),
		'OK',
		{ page, limit, total },
	);
});

const reviewSchema = z.object({
	action: z.enum(['approve', 'revision', 'hide', 'unhide', 'feature', 'unfeature']),
	note: z.string().max(500).optional(),
});

/** Karya pertama kali tayang → broadcast "karya baru" (topik karyaNew). */
async function notifyKaryaPublished(p: any) {
	void import('../services/indexnow')
		.then((m) => m.pingIndexNowPaths([`/ruang-mahasiswa/karya/${p.slug}`, '/ruang-mahasiswa/karya']))
		.catch((err) => console.warn('[karya] IndexNow gagal:', (err as Error)?.message));
	try {
		const s: any = await KaryaStudent.findById(p.studentId).select('name').lean();
		const { broadcastNotification } = await import('../services/notification-orchestrator');
		const c = coverOf(p);
		await broadcastNotification('karya_published', { userId: null as any, name: 'Ruang Mahasiswa' } as any, {
			title: `Karya baru: ${p.title}`,
			description: `${s?.name || 'Mahasiswa TI'}${p.summary ? ` — ${String(p.summary).slice(0, 110)}` : ''}`,
			actionUrl: `/ruang-mahasiswa/karya/${p.slug}`,
			image: c.generated ? '' : c.url,
			tag: `karya-${p.slug}`,
		});
	} catch (err) {
		console.warn('[karya] notif karya baru gagal:', (err as Error)?.message);
	}
}

/** Status karya berubah → web push ke perangkat pemilik (topik karyaStatus). */
async function notifyKaryaStatus(p: any, status: string, note: string) {
	const titles: Record<string, string> = { approved: 'Karyamu sudah tayang 🎉', revision: 'Karyamu perlu revisi', hidden: 'Karyamu disembunyikan pengurus' };
	const title = titles[status];
	if (!title) return;
	try {
		const { dispatchIdentityPush } = await import('../services/notification-orchestrator');
		await dispatchIdentityPush({ studentId: String(p.studentId) }, 'karya_status', {
			title,
			description: note ? `"${p.title}" — ${note.slice(0, 140)}` : `"${p.title}"`,
			actionUrl: status === 'approved' ? `/ruang-mahasiswa/karya/${p.slug}` : `/ruang-mahasiswa/dashboard/karya/edit/${p._id}`,
			tag: `karya-status-${p._id}`,
		});
	} catch (err) {
		console.warn('[karya] notif status gagal:', (err as Error)?.message);
	}
}

router.post('/admin/projects/:id/review', ...adminManage, async (req, res) => {
	if (!isId(req.params.id)) return fail(res, 404, 'Karya tidak ditemukan', 'NOT_FOUND');
	const parsed = reviewSchema.safeParse(req.body || {});
	if (!parsed.success) return fail(res, 400, 'Aksi tidak valid', 'VALIDATION_ERROR');
	const p: any = await KaryaProject.findById(req.params.id).lean();
	if (!p) return fail(res, 404, 'Karya tidak ditemukan', 'NOT_FOUND');
	const { action } = parsed.data;
	const note = cleanText(parsed.data.note, 500);
	if ((action === 'revision' || action === 'hide') && !note) return fail(res, 400, 'Tulis catatan/alasan untuk mahasiswa', 'NOTE_REQUIRED');
	const set: Record<string, unknown> = {};
	const now = new Date();
	switch (action) {
		case 'approve':
			if (p.visibility !== 'public') return fail(res, 400, 'Karya privat tidak bisa disetujui untuk tayang', 'NOT_PUBLIC');
			set.status = 'approved';
			set.reviewNote = note;
			set.publishedAt = p.publishedAt || now;
			break;
		case 'revision':
			set.status = 'revision';
			set.reviewNote = note;
			break;
		case 'hide':
			set.status = 'hidden';
			set.reviewNote = note;
			set.featured = false;
			break;
		case 'unhide':
			if (p.status !== 'hidden') return fail(res, 400, 'Karya tidak sedang disembunyikan', 'NOT_HIDDEN');
			set.status = p.visibility === 'public' ? 'pending' : 'draft';
			set.reviewNote = note;
			break;
		case 'feature':
			if (p.status !== 'approved') return fail(res, 400, 'Hanya karya yang tayang yang bisa diunggulkan', 'NOT_APPROVED');
			set.featured = true;
			break;
		case 'unfeature':
			set.featured = false;
			break;
	}
	await KaryaProject.updateOne({ _id: p._id }, { $set: set, $push: { reviewLog: { $each: [{ action, note, byUserId: adminId(req), byName: adminName(req), at: now }], $slice: -50 } } });
	logKarya(req, action === 'approve' ? 'publish' : action === 'hide' ? 'unpublish' : 'update', p.title, String(p._id), { action, note });
	if (action === 'approve' || action === 'revision' || action === 'hide') void notifyKaryaStatus(p, String(set.status), note);
	if (action === 'approve' && !p.publishedAt) void notifyKaryaPublished({ ...p, ...set });
	ok(res, ownProject(await KaryaProject.findById(p._id).lean()), 'Karya diperbarui');
});

router.delete('/admin/projects/:id', ...adminManage, async (req, res) => {
	if (!isId(req.params.id)) return fail(res, 404, 'Karya tidak ditemukan', 'NOT_FOUND');
	const p: any = await KaryaProject.findById(req.params.id).lean();
	if (!p) return fail(res, 404, 'Karya tidak ditemukan', 'NOT_FOUND');
	await deleteProjectWithFiles(p);
	logKarya(req, 'delete', p.title, String(p._id), { reason: cleanText(req.body?.reason, 300) });
	ok(res, null, 'Karya dihapus permanen');
});

router.get('/admin/students', ...adminView, async (req, res) => {
	const q = cleanText(req.query.q, 80);
	const status = String(req.query.status || '');
	const page = Math.max(1, Number(req.query.page) || 1);
	const limit = Math.max(1, Math.min(50, Number(req.query.limit) || 20));
	const filter: any = { status: { $ne: 'deleted' } };
	if (status === 'suspended') filter.suspendedUntil = { $gt: new Date() };
	else if (['pending', 'active', 'blocked'].includes(status)) filter.status = status;
	if (q) {
		const rx = new RegExp(escapeRegex(q), 'i');
		filter.$or = [{ name: rx }, { email: rx }, { nim: rx }, { username: rx }];
	}
	const [rows, total] = await Promise.all([
		KaryaStudent.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
		KaryaStudent.countDocuments(filter),
	]);
	const counts = await KaryaProject.aggregate([{ $match: { studentId: { $in: rows.map((r: any) => r._id) } } }, { $group: { _id: '$studentId', n: { $sum: 1 } } }]);
	const byId = new Map(counts.map((c: any) => [String(c._id), c.n]));
	ok(res, rows.map((s: any) => ({ ...adminStudent(s), projectCount: byId.get(String(s._id)) || 0 })), 'OK', { page, limit, total });
});

const createStudentSchema = z.object({
	email: z.string().min(5).max(200),
	name: z.string().min(1).max(80),
	/** Izinkan email di luar aturan UIN TI (owner/admin, mis. alumni). */
	allowNonUin: z.boolean().optional(),
});

router.post('/admin/students', ...adminManage, async (req, res) => {
	const parsed = createStudentSchema.safeParse(req.body || {});
	if (!parsed.success) return fail(res, 400, 'Nama dan email wajib diisi', 'VALIDATION_ERROR');
	const email = normalizeStudentEmail(parsed.data.email);
	if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return fail(res, 400, 'Format email tidak valid', 'EMAIL_INVALID');
	const elig = checkStudentEmail(email);
	if (!elig.ok && !parsed.data.allowNonUin) {
		return fail(res, 400, 'Email bukan email mahasiswa TI (NIM@student.uin-malang.ac.id). Centang "Izinkan email non-UIN" bila memang disengaja.', 'NOT_TI_EMAIL');
	}
	const existing: any = await KaryaStudent.findOne({ email }).lean();
	if (existing && existing.status !== 'deleted') return fail(res, 409, 'Email sudah terdaftar', 'EMAIL_REGISTERED');
	const s = await KaryaStudent.create({
		email,
		name: cleanName(parsed.data.name),
		nim: elig.ok ? elig.nim : '',
		verifiedTi: elig.ok,
		username: await uniqueUsername(parsed.data.name),
		status: 'active',
		// Belum terverifikasi: pemilik email mengatur password lewat "Lupa password" (OTP ke email itu) atau Google
		emailVerified: false,
		createdByAdmin: true,
		createdByUserId: adminId(req),
	});
	logKarya(req, 'create', `Akun mahasiswa ${email}`, String(s._id), { nonUin: !elig.ok });
	ok(res, adminStudent(s.toObject()), 'Akun dibuat. Minta mahasiswa masuk dengan Google atau pakai "Lupa password" untuk mengatur password.');
});

const moderateSchema = z.object({
	action: z.enum(['suspend', 'unsuspend', 'block', 'unblock', 'logout']),
	days: z.number().int().min(1).max(365).optional(),
	reason: z.string().max(300).optional(),
});

router.post('/admin/students/:id/moderate', ...adminManage, async (req, res) => {
	if (!isId(req.params.id)) return fail(res, 404, 'Akun tidak ditemukan', 'NOT_FOUND');
	const parsed = moderateSchema.safeParse(req.body || {});
	if (!parsed.success) return fail(res, 400, 'Aksi tidak valid', 'VALIDATION_ERROR');
	const s: any = await KaryaStudent.findById(req.params.id);
	if (!s || s.status === 'deleted') return fail(res, 404, 'Akun tidak ditemukan', 'NOT_FOUND');
	const { action } = parsed.data;
	const reason = cleanText(parsed.data.reason, 300);
	const revoke = async () => {
		s.tokenVersion = (s.tokenVersion || 0) + 1;
		await KaryaStudentSession.updateMany({ studentId: s._id, revokedAt: null }, { $set: { revokedAt: new Date() } });
	};
	if (action === 'suspend') {
		if (!parsed.data.days) return fail(res, 400, 'Isi lama suspend (hari)', 'VALIDATION_ERROR');
		s.suspendedUntil = new Date(Date.now() + parsed.data.days * 86400_000);
		s.moderationReason = reason;
		await revoke();
	} else if (action === 'unsuspend') {
		s.suspendedUntil = null;
		s.moderationReason = '';
	} else if (action === 'block') {
		s.status = 'blocked';
		s.moderationReason = reason;
		await revoke();
	} else if (action === 'unblock') {
		if (s.status !== 'blocked') return fail(res, 400, 'Akun tidak sedang diblokir', 'NOT_BLOCKED');
		s.status = 'active';
		s.moderationReason = '';
	} else if (action === 'logout') {
		await revoke();
	}
	await s.save();
	logKarya(req, 'update', `Akun mahasiswa ${s.email}`, String(s._id), { action, days: parsed.data.days, reason });
	ok(res, adminStudent(s.toObject()), 'Akun diperbarui');
});

router.delete('/admin/students/:id', ...adminManage, async (req, res) => {
	if (!isId(req.params.id)) return fail(res, 404, 'Akun tidak ditemukan', 'NOT_FOUND');
	const s: any = await KaryaStudent.findById(req.params.id).lean();
	if (!s || s.status === 'deleted') return fail(res, 404, 'Akun tidak ditemukan', 'NOT_FOUND');
	await purgeStudent(s._id);
	logKarya(req, 'delete', `Akun mahasiswa ${s.email}`, String(s._id));
	ok(res, null, 'Akun dan semua karyanya dihapus');
});

router.get('/admin/shortlinks', ...adminView, async (req, res) => {
	const status = String(req.query.status || '');
	const filter: any = {};
	if (['pending', 'active', 'disabled'].includes(status)) filter.status = status;
	const rows: any[] = await KaryaShortlink.find(filter).sort({ createdAt: -1 }).limit(200).lean();
	const students: any[] = await KaryaStudent.find({ _id: { $in: rows.map((r) => r.studentId) } }).select('name email username').lean();
	const byId = new Map(students.map((s) => [String(s._id), s]));
	ok(res, rows.map((l) => ({ ...ownShortlink(l), student: byId.get(String(l.studentId)) ? { name: byId.get(String(l.studentId)).name, email: byId.get(String(l.studentId)).email, username: byId.get(String(l.studentId)).username } : null })));
});

router.post('/admin/shortlinks/:id', ...adminManage, async (req, res) => {
	if (!isId(req.params.id)) return fail(res, 404, 'Shortlink tidak ditemukan', 'NOT_FOUND');
	const action = String(req.body?.action || '');
	const map: Record<string, string> = { approve: 'active', enable: 'active', disable: 'disabled' };
	if (!map[action]) return fail(res, 400, 'Aksi tidak valid', 'VALIDATION_ERROR');
	const l: any = await KaryaShortlink.findByIdAndUpdate(req.params.id, { $set: { status: map[action], reviewNote: cleanText(req.body?.note, 300) } }, { new: true }).lean();
	if (!l) return fail(res, 404, 'Shortlink tidak ditemukan', 'NOT_FOUND');
	logKarya(req, 'update', `Shortlink /go/${l.slug}`, String(l._id), { action });
	ok(res, ownShortlink(l), 'Shortlink diperbarui');
});

router.delete('/admin/shortlinks/:id', ...adminManage, async (req, res) => {
	if (!isId(req.params.id)) return fail(res, 404, 'Shortlink tidak ditemukan', 'NOT_FOUND');
	const l: any = await KaryaShortlink.findByIdAndDelete(req.params.id).lean();
	if (l) logKarya(req, 'delete', `Shortlink /go/${l.slug}`, String(l._id));
	ok(res, null, 'Shortlink dihapus');
});

const settingsSchema = z.object({
	enabled: z.boolean().optional(),
	registrationOpen: z.boolean().optional(),
	reviewMode: z.enum(['manual', 'auto']).optional(),
	shortlinkReview: z.boolean().optional(),
	uploadsEnabled: z.boolean().optional(),
	tutorialYoutubeUrl: z
		.string()
		.max(300)
		.refine((v) => !v || /^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//i.test(v), 'Link YouTube tidak valid')
		.optional(),
	tutorialGdriveUrl: z
		.string()
		.max(300)
		.refine((v) => !v || /^https:\/\/drive\.google\.com\//i.test(v), 'Link Google Drive tidak valid')
		.optional(),
});

router.get('/admin/settings', ...adminView, async (_req, res) => ok(res, await getKaryaSettings()));

router.patch('/admin/settings', ...adminManage, async (req, res) => {
	const parsed = settingsSchema.safeParse(req.body || {});
	if (!parsed.success) return fail(res, 400, 'Pengaturan tidak valid', 'VALIDATION_ERROR');
	await KaryaSettings.updateOne({ key: 'main' }, { $set: { ...parsed.data, updatedBy: adminName(req) } }, { upsert: true });
	logKarya(req, 'update', 'Pengaturan Karya Mahasiswa', 'settings', parsed.data);
	ok(res, await getKaryaSettings(), 'Pengaturan disimpan');
});

/** Dipakai shortlink resolver & SEO di server/index.ts */
export async function resolveShortlink(slug: string): Promise<string | null> {
	const s = String(slug || '').toLowerCase();
	if (!/^[a-z0-9-]{3,40}$/.test(s)) return null;
	const l: any = await KaryaShortlink.findOne({ slug: s, status: 'active' }).lean();
	if (!l) return null;
	const owner: any = await KaryaStudent.findById(l.studentId).select('status suspendedUntil').lean();
	if (!owner || owner.status !== 'active' || (owner.suspendedUntil && new Date(owner.suspendedUntil) > new Date())) return null;
	const settings = await getKaryaSettings();
	if (!settings.enabled) return null;
	void KaryaShortlink.updateOne({ _id: l._id }, { $inc: { clicks: 1 } }).catch(() => {});
	return cleanHttpsUrl(l.targetUrl) || null;
}

/** Data SEO untuk prerender + sitemap. */
export async function karyaSeoProject(slug: string) {
	const settings = await getKaryaSettings();
	if (!settings.enabled) return null;
	const p: any = await KaryaProject.findOne({ slug: karyaSlugify(slug, 100), ...PUBLIC_PROJECT_BASE }).lean();
	if (!p) return null;
	const s: any = await KaryaStudent.findById(p.studentId).lean();
	if (!s || s.status !== 'active' || (s.suspendedUntil && new Date(s.suspendedUntil) > new Date())) return null;
	return { project: p, student: s, cover: coverOf(p).url };
}

export async function karyaSeoStudent(username: string) {
	const settings = await getKaryaSettings();
	if (!settings.enabled) return null;
	const found = await findByUsername(username);
	if (!found || !profileVisible(found.student)) return null;
	const s = found.student;
	const count = await KaryaProject.countDocuments({ studentId: s._id, ...PUBLIC_PROJECT_BASE });
	return { student: s, count, redirectTo: found.redirectTo, indexable: count > 0 || profileFilled(s) };
}

export async function karyaSeoTag(raw: string) {
	const settings = await getKaryaSettings();
	if (!settings.enabled) return null;
	const tag = cleanKaryaTags([String(raw || '')], 1)[0] || '';
	if (!tag) return null;
	const total = await KaryaProject.countDocuments({ ...PUBLIC_PROJECT_BASE, ...(await visibleStudentFilter()), tags: tag });
	return total ? { tag, total } : null;
}

export async function karyaSitemapEntries(): Promise<{ loc: string; lastmod: Date }[]> {
	const settings = await getKaryaSettings();
	if (!settings.enabled) return [];
	const filter: any = { ...PUBLIC_PROJECT_BASE, ...(await visibleStudentFilter()) };
	const rows: any[] = await KaryaProject.find(filter).select('slug updatedAt studentId tags').lean();
	const withWorks = new Set(rows.map((r) => String(r.studentId)));
	const candidates: any[] = await KaryaStudent.find({ status: 'active', profilePublic: { $ne: false }, emailVerified: true })
		.select('username updatedAt name headline bio suspendedUntil status profilePublic emailVerified')
		.lean();
	const students = candidates.filter((s) => profileVisible(s) && (withWorks.has(String(s._id)) || profileFilled(s)));
	// Halaman tag diindeks bila minimal 2 karya publik
	const tagRows = await KaryaProject.aggregate([{ $match: filter }, { $unwind: '$tags' }, { $group: { _id: '$tags', n: { $sum: 1 }, last: { $max: '$updatedAt' } } }, { $match: { n: { $gte: 2 } } }, { $limit: 500 }]);
	return [
		...tagRows.map((t: any) => ({ loc: `/ruang-mahasiswa/karya/tag/${encodeURIComponent(t._id)}`, lastmod: t.last })),
		...rows.map((r) => ({ loc: `/ruang-mahasiswa/karya/${r.slug}`, lastmod: r.updatedAt })),
		...students.map((s) => ({ loc: `/ruang-mahasiswa/mahasiswa/${s.username}`, lastmod: s.updatedAt })),
	];
}

export default router;
void odm;
