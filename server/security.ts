import crypto from 'crypto';
import type { RequestHandler } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import hpp from 'hpp';
import { z } from 'zod';
import { isProcessableImage } from './image-processor';
import { getTrustedClientIp } from './lib/client-ip';
import { getDefaultEmbedFrameSources } from '../shared/embed-default-hosts';

// ==================== RATE LIMITING ====================
function getClientIp(req: any): string {
	// Jangan pakai hop pertama X-Forwarded-For (bisa dipalsukan → bypass rate limit login)
	return getTrustedClientIp(req);
}

function getDeviceId(req: any): string {
	const userAgent = req.get?.('User-Agent') || '';
	const acceptLanguage = req.get?.('Accept-Language') || '';
	const acceptEncoding = req.get?.('Accept-Encoding') || '';
	const ip = getClientIp(req);
	const fingerprint = `${userAgent}|${acceptLanguage}|${acceptEncoding}|${ip}`;
	return crypto
		.createHash('sha256')
		.update(fingerprint)
		.digest('hex')
		.substring(0, 16);
}

export const apiLimiter = rateLimit({
	windowMs: 60 * 1000, // 1 menit
	max: 500, // Maksimal 500 request per IP per menit
	message: {
		error: 'Terlalu banyak request. Silakan coba lagi dalam 1 menit.',
		retryAfter: 60,
	},
	standardHeaders: true,
	legacyHeaders: false,
	keyGenerator: (req) => getClientIp(req),
});

const LOGIN_LIMIT_BODY = {
	success: false,
	message: 'Terlalu banyak percobaan login. Silakan coba lagi dalam 1 menit.',
	error: 'Terlalu banyak percobaan login. Silakan coba lagi dalam 1 menit.',
	retryAfter: 60,
};

export const loginLimiter = rateLimit({
	windowMs: 60 * 1000, // 1 menit
	max: 5, // Maksimal 5 percobaan login per IP per menit
	message: {
		// field `message` agar klien menampilkan pesan yang jelas (bukan teks cadangan "Login Google gagal")
		message: 'Terlalu banyak percobaan login. Silakan coba lagi dalam 1 menit.',
		error: 'Terlalu banyak percobaan login. Silakan coba lagi dalam 1 menit.',
		retryAfter: 60,
	},
	standardHeaders: true,
	legacyHeaders: false,
	// Gabungkan IP + device untuk pembatasan yang lebih akurat
	keyGenerator: (req) => `${getClientIp(req)}:${getDeviceId(req)}`,
});

/**
 * Batas login seragam untuk pembeli & mahasiswa, sama dengan login pengurus:
 * 10/menit per IP dan 5/menit per IP + perangkat. Penghitung terpisah per jenis akun.
 */
export const createLoginLimiter = (): RequestHandler => {
	const make = (max: number, keyGenerator: (req: any) => string) =>
		rateLimit({
			windowMs: 60 * 1000,
			max,
			message: LOGIN_LIMIT_BODY,
			standardHeaders: true,
			legacyHeaders: false,
			keyGenerator,
		});
	const perIp = make(10, (req) => getClientIp(req));
	const perDevice = make(5, (req) => `${getClientIp(req)}:${getDeviceId(req)}`);
	return (req, res, next) => {
		perIp(req, res, (err?: unknown) => (err ? next(err) : perDevice(req, res, next)));
	};
};

export const uploadLimiter = rateLimit({
	windowMs: 60 * 1000, // 1 menit
	max: 500, // Maksimal 500 upload per IP per menit
	message: {
		error: 'Terlalu banyak upload. Silakan coba lagi dalam 1 menit.',
		retryAfter: 60,
	},
	standardHeaders: true,
	legacyHeaders: false,
	keyGenerator: (req) => getClientIp(req),
});

export const chatLimiter = rateLimit({
	windowMs: 60 * 1000, // 1 menit
	max: 30, // Maksimal 30 pesan per IP per menit
	message: {
		error: 'Terlalu banyak pesan chat. Silakan tunggu sebentar.',
		retryAfter: 60,
	},
	standardHeaders: true,
	legacyHeaders: false,
	keyGenerator: (req) => `${getClientIp(req)}:${getDeviceId(req)}`,
});

// ==================== INPUT VALIDATION SCHEMAS ====================
export const loginSchema = z.object({
	username: z.string().min(1, 'Username diperlukan'),
	password: z.string().min(1, 'Password diperlukan'),
});

export const uploadSchema = z.object({
	category: z.string().optional(),
	oldFileUrl: z.string().optional(),
});

// ==================== SECURITY MIDDLEWARE ====================
// Dipakai pada SETIAP permintaan: hanya isian yang perlu (dokumen pengaturan penuh bisa ratusan KB) dan disimpan sementara.
const EMBED_HOSTS_TTL_MS = 30_000;
let embedHosts: { at: number; hosts: string[] } | null = null;
let embedHostsLoading: Promise<string[]> | null = null;

function loadEmbedHosts(): Promise<string[]> {
	embedHostsLoading ??= (async () => {
		try {
			const { Settings } = await import('../db/models');
			const s: any = await Settings.findOne().select('embedAllowedHosts').lean();
			embedHosts = { at: Date.now(), hosts: s?.embedAllowedHosts ?? [] };
			return embedHosts.hosts;
		} finally {
			embedHostsLoading = null;
		}
	})();
	return embedHostsLoading;
}

/** Setelah terisi, permintaan tidak pernah menunggu basis data: data lama dipakai sambil diperbarui di belakang. */
async function getEmbedHosts(): Promise<string[]> {
	if (!embedHosts) return loadEmbedHosts();
	if (Date.now() - embedHosts.at > EMBED_HOSTS_TTL_MS) void loadEmbedHosts().catch(() => {});
	return embedHosts.hosts;
}

export const securityMiddleware = {
	helmet: helmet({
		contentSecurityPolicy: {
			directives: {
				defaultSrc: ["'self'"],
				styleSrc: ["'self'", "'unsafe-inline'", 'https://cdn.tiny.cloud'],
				scriptSrc: [
					"'self'",
					"'unsafe-inline'",
					'https://cdn.tiny.cloud',
					'https://static.cloudflareinsights.com',
					// Masuk dengan Google (Firebase Auth popup)
					'https://apis.google.com',
				],
				imgSrc: ["'self'", 'data:', 'https:', 'blob:', 'https://*.google.com', 'https://*.googleapis.com', 'https://*.gstatic.com', 'https://*.ggpht.com'],
				connectSrc: [
					"'self'",
					// Pratinjau PDF yang baru dipilih pengguna dan belum diunggah
					'blob:',
					'https://cdn.tiny.cloud',
					'https://cloudflareinsights.com',
					'https://static.cloudflareinsights.com',
					'https://*.googleapis.com',
					'https://*.googleusercontent.com',
					'https://drive.google.com',
				],
				fontSrc: ["'self'", 'https://fonts.gstatic.com'],
				objectSrc: ["'none'"],
				mediaSrc: [
					"'self'",
					'data:',
					'blob:',
					'https://*.googleusercontent.com',
					'https://drive.google.com',
					'https://*.google.com',
					'https://*.googlevideo.com',
					// Video demo dari README repo (lampiran GitHub)
					'https://github.com',
					'https://*.githubusercontent.com',
				],
				frameSrc: [
					"'self'",
					// YouTube, Google, Photopea, dll: satu sumber di shared/embed-default-hosts.ts
					...getDefaultEmbedFrameSources(),
					// Firebase Auth helper iframe (authDomain)
					'https://*.firebaseapp.com',
					'https://accounts.google.com',
				],
			},
		},
		// signInWithPopup butuh window.opener tetap tersambung ke popup Google
		crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
		hsts: {
			maxAge: 31536000,
			includeSubDomains: true,
			preload: true,
		},
		noSniff: true,
		referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
	}),

	hpp: hpp(),

	/**
	 * Middleware yang menambahkan host dari Settings.embedAllowedHosts ke CSP frame-src
	 * agar admin bisa menambah domain embed tanpa deploy ulang.
	 */
	dynamicFrameSrc: async (req: any, res: any, next: any) => {
		try {
			const extraHosts = await getEmbedHosts();
			if (extraHosts.length === 0) return next();

			// Hanya hostname murni: nilai berisi spasi/; bisa menyisipkan directive CSP baru (header injection).
			const additional = extraHosts
				.map((h: string) => String(h || '').trim().toLowerCase())
				.filter((h: string) => /^(?:\*\.)?[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(h))
				.map((h: string) => `https://${h}`);

			const existing = res.getHeader('Content-Security-Policy') as string | undefined;
			if (existing) {
				const updated = existing.replace(
					/frame-src\s+([^;]+)/,
					(_, v: string) => `frame-src ${v} ${additional.join(' ')}`,
				);
				res.setHeader('Content-Security-Policy', updated);
			}
		} catch { /* continue without dynamic CSP */ }
		next();
	},

	securityErrorHandler: (err: any, req: any, res: any, next: any) => {
		if (err.type === 'entity.too.large') {
			return res.status(413).json({
				error: 'File terlalu besar',
				message: 'Ukuran file melebihi batas maksimal',
			});
		}
		next(err);
	},
};

// ==================== INPUT VALIDATION MIDDLEWARE ====================
export const validateInput = (schema: z.ZodSchema) => {
	return (req: any, res: any, next: any) => {
		try {
			// Skip validation for frontend files
			if (
				req.path.includes('/src/') ||
				req.path.includes('/@') ||
				req.path.includes('/node_modules/') ||
				req.path.endsWith('.tsx') ||
				req.path.endsWith('.ts') ||
				req.path.endsWith('.js') ||
				req.path.endsWith('.css') ||
				req.path.endsWith('.mjs')
			) {
				return next();
			}

			const result = schema.safeParse(req.body);
			if (!result.success) {
				return res.status(400).json({
					error: 'Invalid input',
					details: result.error.issues,
				});
			}
			req.body = result.data;
			next();
		} catch (error) {
			console.error('Validation error:', error);
			res.status(500).json({ error: 'Internal server error' });
		}
	};
};

// ==================== FILE UPLOAD VALIDATION ====================
export const validateFileUpload = (req: any, res: any, next: any) => {
	// Skip validation for frontend files
	if (
		req.path.includes('/src/') ||
		req.path.includes('/@') ||
		req.path.includes('/node_modules/') ||
		req.path.endsWith('.tsx') ||
		req.path.endsWith('.ts') ||
		req.path.endsWith('.js') ||
		req.path.endsWith('.css') ||
		req.path.endsWith('.mjs')
	) {
		return next();
	}

	if (!req.file) {
		return res.status(400).json({ error: 'No file uploaded' });
	}

	// Validate file type.
	// Dukung semua format image umum (JPEG, PNG, GIF, WebP, BMP, TIFF, AVIF, HEIC, HEIF)
	// termasuk fallback deteksi via ekstensi file (beberapa browser/OS kirim mimetype
	// generic application/octet-stream untuk HEIC/HEIF).
	if (!isProcessableImage(req.file.mimetype, req.file.originalname)) {
		return res.status(400).json({
			error: 'Invalid file type. Only images are allowed (JPEG, PNG, GIF, WebP, BMP, TIFF, AVIF, HEIC, HEIF).',
		});
	}

	// Validate file size (100MB max)
	const maxSize = 100 * 1024 * 1024; // 100MB (sesuai dengan Nginx, Express body parser dan Multer limit)
	if (req.file.size > maxSize) {
		return res.status(400).json({
			error: 'File too large. Maximum size is 100MB.',
		});
	}

	next();
};

// ==================== INPUT SANITIZATION ====================
export const sanitizeInput = (req: any, res: any, next: any) => {
	// Skip sanitization for frontend files
	if (
		req.path.includes('/src/') ||
		req.path.includes('/@') ||
		req.path.includes('/node_modules/') ||
		req.path.endsWith('.tsx') ||
		req.path.endsWith('.ts') ||
		req.path.endsWith('.js') ||
		req.path.endsWith('.css') ||
		req.path.endsWith('.mjs')
	) {
		return next();
	}

	// Sanitize body
	if (req.body) {
		Object.keys(req.body).forEach((key) => {
			if (typeof req.body[key] === 'string') {
				req.body[key] = req.body[key]
					.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
					.replace(/javascript:/gi, '')
					// Hanya atribut event (didahului spasi/kutip/slash), bukan teks seperti "font=" di URL README
					.replace(/([\s"'\/])on[a-z]+\s*=/gi, '$1');
			}
		});
	}

	// Sanitize query parameters
	if (req.query) {
		Object.keys(req.query).forEach((key) => {
			if (typeof req.query[key] === 'string') {
				req.query[key] = req.query[key]
					.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
					.replace(/javascript:/gi, '')
					.replace(/([\s"'\/])on[a-z]+\s*=/gi, '$1');
			}
		});
	}

	next();
};

// ==================== SECURITY LOGGING ====================
export const securityLogger = (req: any, res: any, next: any) => {
	// Skip logging for frontend files
	if (
		req.path.includes('/src/') ||
		req.path.includes('/@') ||
		req.path.includes('/node_modules/') ||
		req.path.endsWith('.tsx') ||
		req.path.endsWith('.ts') ||
		req.path.endsWith('.js') ||
		req.path.endsWith('.css') ||
		req.path.endsWith('.mjs')
	) {
		return next();
	}

	const start = Date.now();
	const ip = getTrustedClientIp(req);
	const userAgent = req.get('User-Agent') || 'Unknown';

	// Log request
	console.log(
		`✅ ${req.method} ${req.path} - ${res.statusCode} (${
			Date.now() - start
		}ms) - IP: ${ip}`,
	);

	// Log suspicious activity
	if (
		req.path.includes('admin') ||
		req.path.includes('login') ||
		req.path.includes('upload')
	) {
		console.log(
			`🔍 Security Check: ${req.method} ${req.path} from IP: ${ip}, User-Agent: ${userAgent}`,
		);
	}

	next();
};
